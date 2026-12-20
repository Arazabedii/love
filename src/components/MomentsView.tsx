import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  LocateFixed,
  MapPin,
  Pencil,
  Plane,
  Play,
  Plus,
  Printer,
  Search,
  Send,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { isLightTheme } from '../data/themes';
import { decryptIfEncrypted, isEncryptedText } from '../services/e2ee';
import { compileMonthlyIssue, inspireGratitudeNote, suggestAtlasSpot, translateText } from '../services/gemini';
import { formatDistance, haversineKm, searchPlaces, type PlaceSearchResult } from '../services/location';
import { formatDateKey, formatGregorianDate } from '../utils/dates';
import type { Memory } from '../types';
import { FlipPhotoCard3D, SPATIAL_EASE } from './GlassUI';
import { MotionSticker } from './MotionStickers';
import { PhysicsJarCanvas } from './PhysicsJarCanvas';
import { groupByGregorianDate, partitionByRecent7Days, RecentArchiveBar } from './RecentArchiveBar';
import { TravelPassportPanel } from './TravelPassportPanel';

type SubTab = 'gallery' | 'atlas' | 'magazine' | 'jar' | 'passport';

const WorldAtlas: React.FC<{
  memories: Memory[];
  onPin: (lat: number, lng: number, label?: string) => void;
}> = ({ memories, onPin }) => {
  const {
    lang,
    t,
    fmt,
    theme,
    user,
    partner,
    space,
    locating,
    updateMyLiveLocation,
    stopSharingLocation,
    focusedMapCoords,
    clearFocusedMapCoords,
    sendChatMessage,
    showToast
  } = useLove();

  const ref = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileGroupRef = useRef<L.LayerGroup | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const [pinMode, setPinMode] = useState(false);
  const pinRef = useRef(false);
  const [selected, setSelected] = useState<Memory | null>(null);
  const [placeQuery, setPlaceQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PlaceSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [activeSearchPlace, setActiveSearchPlace] = useState<PlaceSearchResult | null>(null);

  useEffect(() => {
    pinRef.current = pinMode;
  }, [pinMode]);

  const myPres = user && space ? space.presence[user.uid] : undefined;
  const partnerPres = partner && space ? space.presence[partner.uid] : undefined;
  const myCoords =
    typeof myPres?.lat === 'number' && typeof myPres?.lng === 'number'
      ? { lat: myPres.lat, lng: myPres.lng }
      : null;
  const partnerCoords =
    partnerPres?.shareLocation && typeof partnerPres.lat === 'number' && typeof partnerPres.lng === 'number'
      ? { lat: partnerPres.lat, lng: partnerPres.lng }
      : null;
  const distanceKm = myCoords && partnerCoords ? haversineKm(myCoords, partnerCoords) : null;

  const addBasemapTiles = (map: L.Map, isLight: boolean) => {
    if (tileGroupRef.current) {
      map.removeLayer(tileGroupRef.current);
      tileGroupRef.current = null;
    }
    const group = L.layerGroup();
    if (isLight) {
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Tiles &copy; Esri',
          maxZoom: 19
        }
      ).addTo(group);
    } else {
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Tiles &copy; Esri',
          maxZoom: 16
        }
      ).addTo(group);
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 16,
          opacity: 0.92
        }
      ).addTo(group);
    }
    group.addTo(map);
    group.eachLayer((l) => (l as L.TileLayer).bringToBack?.());
    tileGroupRef.current = group;
  };

  useEffect(() => {
    if (!ref.current || mapRef.current) return;
    const center: [number, number] = focusedMapCoords
      ? [focusedMapCoords.lat, focusedMapCoords.lng]
      : myCoords
      ? [myCoords.lat, myCoords.lng]
      : memories[0]?.coords
      ? [memories[0].coords.lat, memories[0].coords.lng]
      : [space?.config.weatherLocation.lat || 41.0082, space?.config.weatherLocation.lng || 28.9784];

    const map = L.map(ref.current, { center, zoom: focusedMapCoords ? 14 : 12, zoomControl: true });
    addBasemapTiles(map, isLightTheme(theme));
    layerRef.current = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (pinRef.current) {
        onPin(e.latlng.lat, e.latlng.lng);
        setPinMode(false);
      }
    });
    mapRef.current = map;
    const invalidate = () => map.invalidateSize({ animate: false });
    const t1 = window.setTimeout(invalidate, 80);
    const t2 = window.setTimeout(invalidate, 420);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(invalidate) : null;
    if (ro && ref.current) ro.observe(ref.current);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      ro?.disconnect();
      map.remove();
      mapRef.current = null;
      tileGroupRef.current = null;
      layerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Swap crisp keyless Esri ArcGIS Dark Gray / World Street tiles cleanly when theme changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    addBasemapTiles(map, isLightTheme(theme));
  }, [theme]);

  // React to focusedMapCoords from Chat, Home or LOVE AI
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusedMapCoords) return;
    map.flyTo([focusedMapCoords.lat, focusedMapCoords.lng], 14, { duration: 0.9 });
    setActiveSearchPlace({
      name: focusedMapCoords.label || `${focusedMapCoords.lat.toFixed(3)}, ${focusedMapCoords.lng.toFixed(3)}`,
      displayName: focusedMapCoords.label || '',
      lat: focusedMapCoords.lat,
      lng: focusedMapCoords.lng
    });
    clearFocusedMapCoords();
  }, [focusedMapCoords, clearFocusedMapCoords]);

  // Render memories, live GPS pins & connecting geodesic line
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.clearLayers();

    memories
      .filter((m) => m.coords)
      .forEach((m) => {
        const icon = L.divIcon({
          className: 'love-glow-pin',
          html: `<div style="width:24px;height:24px;border-radius:9999px;background:linear-gradient(135deg,#e86a8d,#8a6be8);border:2px solid #fff;box-shadow:0 0 18px rgba(232,106,141,0.85);cursor:pointer;"></div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12]
        });
        const marker = L.marker([m.coords!.lat, m.coords!.lng], { icon }).addTo(layer);
        marker.on('click', () => setSelected(m));
      });

    if (myCoords) {
      const meInitial = (user?.displayName || 'Y').charAt(0).toUpperCase();
      const meIcon = L.divIcon({
        className: 'love-live-pin',
        html: `<div style="width:36px;height:36px;border-radius:9999px;background:linear-gradient(135deg,#34d399,#0ea5e9);border:2.5px solid #fff;color:#fff;font-weight:700;font-size:13px;display:flex;align-items:center;justify-content:center;box-shadow:0 0 22px rgba(52,211,153,0.85);">${meInitial}</div>`,
        iconSize: [36, 36],
        iconAnchor: [18, 18]
      });
      L.marker([myCoords.lat, myCoords.lng], { icon: meIcon })
        .addTo(layer)
        .bindTooltip(myPres?.locationLabel || t.location.yourLocation, { direction: 'top', offset: [0, -18] });
    }

    if (partnerCoords) {
      const pInitial = (partner?.displayName || 'P').charAt(0).toUpperCase();
      const pIcon = L.divIcon({
        className: 'love-live-pin',
        html: `<div style="width:36px;height:36px;border-radius:9999px;background:linear-gradient(135deg,#f472b6,#8b5cf6);border:2.5px solid #fff;color:#fff;font-weight:700;font-size:13px;display:flex;align-items:center;justify-content:center;box-shadow:0 0 22px rgba(244,114,182,0.85);">${pInitial}</div>`,
        iconSize: [36, 36],
        iconAnchor: [18, 18]
      });
      L.marker([partnerCoords.lat, partnerCoords.lng], { icon: pIcon })
        .addTo(layer)
        .bindTooltip(partnerPres?.locationLabel || partner?.displayName || 'Partner', { direction: 'top', offset: [0, -18] });
    }

    if (myCoords && partnerCoords) {
      L.polyline(
        [
          [myCoords.lat, myCoords.lng],
          [partnerCoords.lat, partnerCoords.lng]
        ],
        {
          color: '#e86a8d',
          weight: 2.5,
          opacity: 0.85,
          dashArray: '6 8'
        }
      ).addTo(layer);
    }

    if (activeSearchPlace) {
      const sIcon = L.divIcon({
        className: 'love-search-pin',
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:linear-gradient(135deg,#fb923c,#e86a8d);border:2.5px solid #fff;box-shadow:0 0 20px rgba(251,146,60,0.85);"></div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      });
      L.marker([activeSearchPlace.lat, activeSearchPlace.lng], { icon: sIcon }).addTo(layer);
    }
  }, [memories, myCoords, partnerCoords, activeSearchPlace, user, partner, myPres, partnerPres, t.location.yourLocation]);

  const handlePlaceSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!placeQuery.trim()) return;
    setSearching(true);
    try {
      const found = await searchPlaces(placeQuery, lang);
      setSearchResults(found);
    } finally {
      setSearching(false);
    }
  };

  const handleSelectSearch = (res: PlaceSearchResult) => {
    setSearchResults([]);
    setPlaceQuery(res.name);
    setActiveSearchPlace(res);
    mapRef.current?.flyTo([res.lat, res.lng], 14, { duration: 0.9 });
  };

  const handleLocateAndFly = async () => {
    const ok = await updateMyLiveLocation(true);
    if (ok) {
      window.setTimeout(() => {
        const updated = user && space ? space.presence[user.uid] : undefined;
        if (updated?.lat && updated?.lng) {
          mapRef.current?.flyTo([updated.lat, updated.lng], 14, { duration: 0.9 });
        }
      }, 250);
    }
  };

  return (
    <div className="space-y-3">
      {/* Search Bar & GPS Controls */}
      <div className="relative z-20 flex flex-wrap items-center gap-2">
        <form onSubmit={handlePlaceSearch} className="relative flex flex-1 min-w-[200px] gap-1.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <input
              type="text"
              data-testid="atlas-search-input"
              value={placeQuery}
              onChange={(e) => setPlaceQuery(e.target.value)}
              placeholder={t.location.searchPlacePlaceholder}
              className="glass-input w-full rounded-full pe-3 ps-9 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="surface-chip shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold text-ink hover:border-rosefx/45"
          >
            {searching ? '…' : t.connect.searchBtn}
          </button>

          {searchResults.length > 0 && (
            <div className="glass-strong absolute inset-x-0 top-full z-40 mt-1.5 overflow-hidden rounded-2xl p-1.5 shadow-elevated">
              {searchResults.map((res, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleSelectSearch(res)}
                  className="flex w-full items-start gap-2 rounded-xl px-3 py-2 text-start text-xs text-ink hover:bg-rosefx/10"
                >
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rosefx" />
                  <span className="line-clamp-2">{res.displayName}</span>
                </button>
              ))}
            </div>
          )}
        </form>

        <button
          type="button"
          onClick={() => void handleLocateAndFly()}
          disabled={locating}
          className="btn-aurora inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold"
        >
          <LocateFixed className={`h-3.5 w-3.5 ${locating ? 'animate-spin' : ''}`} />
          <span>{locating ? t.location.locating : t.location.locateMe}</span>
        </button>

        {myPres?.shareLocation && (
          <button
            type="button"
            onClick={stopSharingLocation}
            className="surface-chip rounded-full px-3 py-2 text-[11px] font-medium text-muted hover:text-rosefx"
          >
            {t.location.shareOff}
          </button>
        )}

        <button
          type="button"
          onClick={() => setPinMode((p) => !p)}
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
            pinMode ? 'bg-rosefx text-white' : 'glass-panel text-ink'
          }`}
        >
          <MapPin className="h-3.5 w-3.5" />
          <span>{pinMode ? t.moments.cancelPin : t.moments.pinPlace}</span>
        </button>
      </div>

      {/* Distance / Live Status Bar */}
      {(distanceKm !== null || myPres?.locationLabel || pinMode) && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {distanceKm !== null && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rosefx/35 bg-rosefx/15 px-3 py-1 font-semibold text-rosefx">
              <span>{fmt(t.location.distanceApart, { distance: formatDistance(distanceKm, lang) })}</span>
            </span>
          )}
          {myPres?.locationLabel && (
            <span className="surface-chip rounded-full px-3 py-1 text-[11px] text-ink">
              📍 {myPres.locationLabel}
            </span>
          )}
          {pinMode && <span className="text-[11px] text-rosefx">{t.moments.pinActive}</span>}
        </div>
      )}

      <div className="relative z-10 overflow-hidden rounded-[28px] border theme-divider shadow-glass">
        <div ref={ref} className={`love-atlas-map h-[440px] w-full ${pinMode ? 'cursor-crosshair' : ''}`} />

        {activeSearchPlace && (
          <div className="glass-strong absolute start-4 end-4 top-4 z-[450] flex max-w-md flex-wrap items-center justify-between gap-2 rounded-2xl p-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-sm font-semibold text-ink">{activeSearchPlace.name}</p>
              <p className="truncate text-[10px] text-muted">{activeSearchPlace.displayName}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onPin(activeSearchPlace.lat, activeSearchPlace.lng, activeSearchPlace.name);
                  setActiveSearchPlace(null);
                }}
                className="btn-aurora rounded-full px-3 py-1 text-[10px] font-semibold"
              >
                {t.moments.pinPlace}
              </button>
              <button
                type="button"
                onClick={() => {
                  sendChatMessage({
                    type: 'memory',
                    text: activeSearchPlace.name,
                    refTitle: activeSearchPlace.name,
                    refSubtitle: `${activeSearchPlace.lat.toFixed(5)},${activeSearchPlace.lng.toFixed(5)}`,
                    refId: 'loc'
                  });
                  showToast(t.location.locationSent);
                }}
                className="surface-chip inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold text-ink"
              >
                <Send className="h-3 w-3 text-rosefx rtl:scale-x-[-1]" />
              </button>
              <button
                type="button"
                onClick={() => setActiveSearchPlace(null)}
                aria-label={t.common.close}
                className="text-muted hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {selected && (
          <div className="glass-strong absolute bottom-4 start-4 end-4 z-[450] flex max-w-md items-center gap-3 rounded-2xl p-3">
            {selected.imageUrl && (
              <img src={selected.imageUrl} alt={selected.title} className="h-16 w-16 rounded-xl object-cover" />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-medium text-rosefx">
                {formatGregorianDate(selected.dateIso, lang, 'medium')}
              </p>
              <p className="truncate font-display text-base font-semibold text-ink">{selected.title}</p>
              <p className="line-clamp-1 text-xs text-muted">{selected.story}</p>
            </div>
            <button type="button" onClick={() => setSelected(null)} className="text-muted">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export const MomentsView: React.FC = () => {
  const {
    lang,
    t,
    fmt,
    user,
    partner,
    space,
    momentsSubTab: tab,
    setMomentsSubTab: setTab,
    setActiveModal,
    openComposer,
    addMemory,
    editMemory,
    deleteMemory,
    addMonthlyIssue,
    addGratitudeNote,
    editGratitudeNote,
    deleteGratitudeNote,
    saveItemTranslations,
    e2eeVersion,
    showToast
  } = useLove();

  const [decryptedStories, setDecryptedStories] = useState<Record<string, string>>({});

  const [showTrans, setShowTrans] = useState<Record<string, boolean>>({});
  const [pinCoords, setPinCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [pinTitle, setPinTitle] = useState('');
  const [pinPlace, setPinPlace] = useState('');
  const [pinStory, setPinStory] = useState('');

  // Magazine
  const [compiling, setCompiling] = useState(false);
  const [issueIdx, setIssueIdx] = useState(0);
  const [spread, setSpread] = useState(0);

  // Jar
  const [jarDraft, setJarDraft] = useState('');
  const [galleryMode, setGalleryMode] = useState<'recent' | 'archive'>('recent');
  const [jarMode, setJarMode] = useState<'recent' | 'archive'>('recent');
  const [editingMemId, setEditingMemId] = useState<string | null>(null);
  const [editMemTitle, setEditMemTitle] = useState('');
  const [editMemStory, setEditMemStory] = useState('');
  const [editingJarId, setEditingJarId] = useState<string | null>(null);
  const [editJarText, setEditJarText] = useState('');
  const [drawnNote, setDrawnNote] = useState<string | null>(null);
  const [jarAiBusy, setJarAiBusy] = useState(false);
  const [atlasAiBusy, setAtlasAiBusy] = useState(false);
  const [zoomMemory, setZoomMemory] = useState<Memory | null>(null);

  useEffect(() => {
    const spaceId = space?.config.spaceId;
    if (!spaceId || !space?.memories) return;
    const encMems = space.memories.filter((m) => isEncryptedText(m.story));
    if (encMems.length === 0) return;
    let alive = true;
    void Promise.all(
      encMems.map(async (m) => [m.id, await decryptIfEncrypted(spaceId, m.story)] as const)
    ).then((pairs) => {
      if (!alive) return;
      const next: Record<string, string> = {};
      for (const [id, text] of pairs) next[id] = text;
      setDecryptedStories(next);
    });
    return () => {
      alive = false;
    };
  }, [space?.config.spaceId, space?.memories, e2eeVersion]);

  if (!user || !space) return null;

  const handleTranslateMem = async (m: Memory) => {
    if (showTrans[m.id]) {
      setShowTrans((p) => ({ ...p, [m.id]: false }));
      return;
    }
    const [tTitle, tStory] = await Promise.all([
      translateText(m.title, [lang], 'memory title'),
      translateText(m.story, [lang], 'memory story')
    ]);
    saveItemTranslations('memories', m.id, {
      [lang]: { title: tTitle[lang] || m.title, story: tStory[lang] || m.story }
    });
    setShowTrans((p) => ({ ...p, [m.id]: true }));
  };

  const handleSavePin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinCoords || !pinTitle.trim()) return;
    addMemory({
      title: pinTitle.trim(),
      place: pinPlace.trim() || 'Pinned Place',
      story: pinStory.trim() || 'Saved on our atlas.',
      dateIso: formatDateKey(),
      coords: pinCoords,
      imageUrl: './photos/balcony-dusk.webp'
    });
    setPinCoords(null);
    setPinTitle('');
    setPinPlace('');
    setPinStory('');
    showToast('Pinned');
  };

  const handleCompileIssue = async () => {
    setCompiling(true);
    try {
      const monthLabel = formatGregorianDate(new Date(), lang, 'monthYear');
      const res = await compileMonthlyIssue(
        monthLabel,
        space.memories.map((m) => m.title),
        space.dailyQuestions.flatMap((q) => Object.values(q.answers)),
        space.messages.slice(-8).map((m) => m.text),
        lang
      );
      addMonthlyIssue({
        id: `issue-${Date.now().toString(36)}`,
        issueNumber: space.issues.length + 1,
        monthLabel,
        lang,
        editorialTitle: res.editorialTitle,
        editorialSummary: res.editorialSummary,
        highlights: res.highlights,
        stats: {
          memoriesCount: space.memories.length,
          lettersCount: space.envelopes.length,
          messagesCount: space.messages.length,
          questionsCount: space.dailyQuestions.length
        },
        createdAt: Date.now()
      });
      setIssueIdx(0);
      setSpread(0);
    } finally {
      setCompiling(false);
    }
  };

  const currentIssue = space.issues[issueIdx];

  const handleDrawJar = () => {
    if (space.gratitudeJar.length === 0) return;
    const pick = space.gratitudeJar[Math.floor(Math.random() * space.gratitudeJar.length)];
    setDrawnNote(pick.text);
  };

  const handleAiAtlasSpot = async () => {
    setAtlasAiBusy(true);
    try {
      const city = space.config.weatherLocation.city || 'Istanbul';
      const spot = await suggestAtlasSpot(
        city,
        space.memories.map((m) => m.place || m.title),
        lang
      );
      addMemory({
        title: spot.title,
        place: spot.place,
        story: spot.story,
        dateIso: formatDateKey(),
        coords: { lat: spot.lat, lng: spot.lng },
        imageUrl: './photos/balcony-dusk.webp'
      });
      showToast(spot.source === 'gemini' ? `✦ Pinned ${spot.place}` : `Pinned ${spot.place}`);
    } finally {
      setAtlasAiBusy(false);
    }
  };

  const handleAiJar = async () => {
    setJarAiBusy(true);
    try {
      const res = await inspireGratitudeNote(
        partner?.displayName || 'Partner',
        space.memories.map((m) => m.title),
        lang
      );
      setJarDraft(res.note);
    } finally {
      setJarAiBusy(false);
    }
  };

  const tabs: { id: SubTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'gallery', label: t.moments.gallery, icon: ImageIcon },
    { id: 'atlas', label: t.moments.atlas, icon: MapPin },
    { id: 'passport', label: lang === 'fa' ? 'پاسپورت' : 'Passport', icon: Plane },
    { id: 'magazine', label: t.moments.magazine, icon: BookOpen },
    { id: 'jar', label: t.moments.jar, icon: Sparkles }
  ];

  return (
    <main className="mx-auto w-full max-w-6xl px-3.5 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-12">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <MotionSticker name="camera" size={34} />
            <h1 className="font-display text-3xl font-semibold text-ink sm:text-4xl">{t.moments.title}</h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="glass-panel inline-flex rounded-full p-1 text-xs font-semibold">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 transition ${
                  tab === id ? 'bg-gradient-to-r from-rosefx to-violetfx text-white' : 'text-muted hover:text-ink'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => openComposer('memory')}
            className="btn-aurora inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.moments.addMemory}</span>
          </button>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {tab === 'gallery' && (() => {
          const { recent, archived } = partitionByRecent7Days(space.memories, (m) => m.createdAt);
          const archivedGroups = groupByGregorianDate(archived, (m) => m.createdAt, lang);
          const renderMem = (m: Memory) => (
            <motion.div
              key={m.id}
              layoutId={`memory-card-${m.id}`}
              className="cv-auto group relative cursor-zoom-in"
              onDoubleClick={() => setZoomMemory(m)}
            >
              {editingMemId === m.id ? (
                <div className="glass-strong space-y-2 rounded-3xl p-4" onClick={(e) => e.stopPropagation()}>
                  <input
                    value={editMemTitle}
                    onChange={(e) => setEditMemTitle(e.target.value)}
                    className="glass-input w-full rounded-xl px-3 py-2 text-xs"
                  />
                  <textarea
                    rows={3}
                    value={editMemStory}
                    onChange={(e) => setEditMemStory(e.target.value)}
                    className="glass-input w-full rounded-xl px-3 py-2 text-xs"
                  />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setEditingMemId(null)} className="surface-chip rounded-full px-3 py-1 text-xs text-muted">
                      <X className="inline h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!editMemTitle.trim()) return;
                        editMemory(m.id, { title: editMemTitle.trim(), story: editMemStory.trim() });
                        setEditingMemId(null);
                      }}
                      className="btn-aurora rounded-full px-3 py-1 text-xs font-semibold"
                    >
                      <Check className="inline h-3 w-3" />
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <FlipPhotoCard3D
                    imageUrl={m.imageUrl}
                    title={(showTrans[m.id] && m.translations?.[lang]?.title) || m.title}
                    dateText={formatGregorianDate(m.dateIso, lang, 'medium')}
                    place={m.place}
                    story={
                      (showTrans[m.id] && m.translations?.[lang]?.story) ||
                      (isEncryptedText(m.story)
                        ? decryptedStories[m.id] || '🔒 Encrypted memory'
                        : m.story)
                    }
                    authorName={m.authorUid === user.uid ? user.displayName : partner?.displayName || 'Partner'}
                    flipBackLabel={t.moments.flipBack}
                    flipFrontLabel={t.moments.flipFront}
                    onTranslate={() => void handleTranslateMem(m)}
                    translateLabel={showTrans[m.id] ? t.chat.showOriginal : t.chat.translate}
                  />
                  {m.authorUid === user.uid && (
                    <div className="absolute end-3 top-3 z-20 flex gap-1 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                      <button
                        type="button"
                        aria-label="Edit"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingMemId(m.id);
                          setEditMemTitle(m.title);
                          setEditMemStory(m.story);
                        }}
                        className="glass-strong flex h-7 w-7 items-center justify-center rounded-full text-ink hover:text-rosefx"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        aria-label="Delete"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteMemory(m.id);
                        }}
                        className="glass-strong flex h-7 w-7 items-center justify-center rounded-full text-ink hover:text-rosefx"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </>
              )}
            </motion.div>
          );

          return (
            <motion.section
              key="gallery"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3, ease: SPATIAL_EASE }}
            >
              {space.memories.length === 0 ? (
                <div className="glass-panel flex flex-col items-center gap-3 rounded-3xl p-10 text-center">
                  <MotionSticker name="camera" size={68} />
                  <p className="text-sm text-muted">{t.moments.addMemory}</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <RecentArchiveBar
                      mode={galleryMode}
                      onChange={setGalleryMode}
                      recentCount={recent.length}
                      archivedCount={archived.length}
                      lang={lang}
                      layoutId="gallery-archive-pill"
                    />
                    <button
                      type="button"
                      data-testid="play-memory-reel-btn"
                      onClick={() => setActiveModal('memoryReel')}
                      className="glass-panel ms-auto inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-ink hover:border-rosefx/45"
                    >
                      <Play className="h-3.5 w-3.5 text-rosefx" />
                      <span>{t.halo.reelPlayBtn}</span>
                    </button>
                  </div>
                  {galleryMode === 'recent' ? (
                    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                      {recent.map(renderMem)}
                    </div>
                  ) : (
                    <div className="space-y-6">
                      {archivedGroups.map((g) => (
                        <div key={g.dateKey}>
                          <p className="mb-2 text-xs font-semibold text-muted">{g.label}</p>
                          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                            {g.items.map(renderMem)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <AnimatePresence>
                {zoomMemory && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setZoomMemory(null)}
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
                  >
                    <motion.div
                      layoutId={`memory-card-${zoomMemory.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="glass-strong max-w-md overflow-hidden rounded-[28px] p-3 text-center"
                    >
                      {zoomMemory.imageUrl && (
                        <img src={zoomMemory.imageUrl} alt={zoomMemory.title} className="max-h-[64dvh] w-full rounded-2xl object-cover" />
                      )}
                      <h3 className="mt-3 font-display text-xl font-semibold text-ink">{zoomMemory.title}</h3>
                      <p className="mt-1 text-xs text-muted">{zoomMemory.story}</p>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.section>
          );
        })()}

        {tab === 'passport' && (
          <motion.section key="passport" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <TravelPassportPanel />
          </motion.section>
        )}

        {tab === 'atlas' && (
          <motion.section key="atlas" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="space-y-3">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void handleAiAtlasSpot()}
                disabled={atlasAiBusy}
                className="btn-aurora inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{atlasAiBusy ? '…' : t.moments.aiSuggestPlace}</span>
              </button>
            </div>
            <WorldAtlas
              memories={space.memories}
              onPin={(lat, lng, label) => {
                setPinCoords({ lat, lng });
                if (label) {
                  setPinTitle(label);
                  setPinPlace(label);
                }
              }}
            />
          </motion.section>
        )}

        {tab === 'magazine' && (
          <motion.section key="magazine" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
            <div className="no-print flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCompileIssue()}
                  disabled={compiling}
                  className="btn-aurora inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{compiling ? t.moments.compiling : t.moments.compileIssue}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal('memoryReel')}
                  className="glass-panel inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-ink hover:border-rosefx/45"
                >
                  <Play className="h-3.5 w-3.5 text-rosefx" />
                  <span>{t.halo.reelPlayBtn}</span>
                </button>
              </div>
              {currentIssue && (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="glass-panel inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs text-ink"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>{t.moments.printIssue}</span>
                </button>
              )}
            </div>

            {!currentIssue ? (
              <div className="glass-panel rounded-3xl p-10 text-center text-sm text-muted">
                {t.moments.emptyIssues}
              </div>
            ) : (
              <div className="perspective-1200 mx-auto max-w-2xl">
                <motion.article
                  key={`${currentIssue.id}-${spread}`}
                  initial={{ opacity: 0, rotateY: -15 }}
                  animate={{ opacity: 1, rotateY: 0 }}
                  transition={{ duration: 0.45, ease: SPATIAL_EASE }}
                  className="print-magazine-root glass-strong flex min-h-[380px] flex-col justify-between rounded-[32px] p-8"
                >
                  {spread === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center text-center">
                      <p className="text-xs font-semibold uppercase tracking-[0.26em] text-rosefx">
                        ISSUE {String(currentIssue.issueNumber).padStart(2, '0')} · {currentIssue.monthLabel}
                      </p>
                      <h2 className="mt-3 font-display text-6xl font-bold tracking-[0.14em] text-aurora">
                        LOVE
                      </h2>
                      <p className="mt-3 font-display text-xl text-ink">{currentIssue.editorialTitle}</p>
                      <p className="mt-6 text-xs text-muted">
                        {currentIssue.stats.memoriesCount} moments · {currentIssue.stats.messagesCount} messages · {currentIssue.stats.lettersCount} letters
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-1 flex-col justify-center">
                      <h3 className="font-display text-3xl font-semibold text-ink">
                        {currentIssue.editorialTitle}
                      </h3>
                      <p className="mt-3 text-sm leading-relaxed text-ink/90">{currentIssue.editorialSummary}</p>
                      <ul className="mt-5 space-y-2">
                        {currentIssue.highlights.map((h, i) => (
                          <li key={i} className="flex items-start gap-2 text-sm text-muted">
                            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-rosefx" />
                            <span>{h}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="no-print mt-6 flex items-center justify-between border-t theme-divider pt-4">
                    <button
                      type="button"
                      onClick={() => setSpread(0)}
                      disabled={spread === 0}
                      className="surface-chip inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium text-ink disabled:opacity-35"
                    >
                      <ChevronLeft className="h-3.5 w-3.5 rtl:scale-x-[-1]" />
                      {t.moments.prev}
                    </button>
                    {space.issues.length > 1 && (
                      <div className="flex items-center gap-1.5">
                        {space.issues.map((iss, i) => (
                          <button
                            key={iss.id}
                            type="button"
                            onClick={() => { setIssueIdx(i); setSpread(0); }}
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              i === issueIdx ? 'bg-rosefx text-white' : 'surface-chip text-muted'
                            }`}
                          >
                            #{iss.issueNumber}
                          </button>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setSpread(1)}
                      disabled={spread === 1}
                      className="surface-chip inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium text-ink disabled:opacity-35"
                    >
                      {t.moments.next}
                      <ChevronRight className="h-3.5 w-3.5 rtl:scale-x-[-1]" />
                    </button>
                  </div>
                </motion.article>
              </div>
            )}
          </motion.section>
        )}

        {tab === 'jar' && (() => {
          const { recent, archived } = partitionByRecent7Days(space.gratitudeJar, (n) => n.createdAt);
          const shown = jarMode === 'recent' ? recent : archived;
          return (
            <motion.section
              key="jar"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mx-auto max-w-2xl space-y-4"
            >
              <PhysicsJarCanvas notes={space.gratitudeJar} />

              <div className="glass-strong rounded-[32px] p-6 text-center">
                <p className="text-xs text-muted">
                  {space.gratitudeJar.length === 1
                    ? t.moments.jarCountOne
                    : fmt(t.moments.jarCount, { count: space.gratitudeJar.length })}
                </p>

                {drawnNote && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="my-4 rounded-2xl border border-rosefx/30 bg-rosefx/10 p-4 text-sm text-ink"
                  >
                    “{drawnNote}”
                  </motion.div>
                )}

                <button
                  type="button"
                  onClick={handleDrawJar}
                  disabled={space.gratitudeJar.length === 0}
                  className="btn-aurora mt-3 rounded-full px-6 py-2.5 text-xs font-semibold"
                >
                  {t.moments.drawNote}
                </button>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!jarDraft.trim()) return;
                    addGratitudeNote(jarDraft.trim());
                    setJarDraft('');
                  }}
                  className="mt-5 space-y-2.5 border-t theme-divider pt-5"
                >
                  <textarea
                    rows={2}
                    value={jarDraft}
                    onChange={(e) => setJarDraft(e.target.value)}
                    placeholder={t.moments.jarPlaceholder}
                    className="glass-input w-full resize-none rounded-2xl p-3 text-sm"
                  />
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => void handleAiJar()}
                      disabled={jarAiBusy}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-rosefx/35 bg-rosefx/15 py-2.5 text-xs font-semibold text-rosefx disabled:opacity-40"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {jarAiBusy ? '…' : t.moments.inspireAi}
                    </button>
                    <button
                      type="submit"
                      disabled={!jarDraft.trim()}
                      className="surface-chip flex-1 rounded-2xl py-2.5 text-xs font-semibold text-ink disabled:opacity-40"
                    >
                      {t.moments.addJarNote}
                    </button>
                  </div>
                </form>
              </div>

              {space.gratitudeJar.length > 0 && (
                <div className="glass-panel rounded-3xl p-4">
                  <RecentArchiveBar
                    mode={jarMode}
                    onChange={setJarMode}
                    recentCount={recent.length}
                    archivedCount={archived.length}
                    lang={lang}
                    layoutId="jar-archive-pill"
                  />
                  <div className="space-y-2">
                    {shown.map((n) => (
                      <div key={n.id} className="surface-inset flex items-start justify-between gap-2 rounded-2xl p-3 text-xs">
                        {editingJarId === n.id ? (
                          <div className="flex w-full gap-2">
                            <input
                              value={editJarText}
                              onChange={(e) => setEditJarText(e.target.value)}
                              className="glass-input flex-1 rounded-xl px-2.5 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (!editJarText.trim()) return;
                                editGratitudeNote(n.id, editJarText);
                                setEditingJarId(null);
                              }}
                              className="btn-aurora rounded-xl px-3 py-1.5 text-xs font-semibold"
                            >
                              <Check className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="min-w-0">
                              <p className="text-ink">{n.text}</p>
                              <p className="mt-0.5 text-[10px] text-muted">{formatGregorianDate(n.createdAt, lang, 'short')}</p>
                            </div>
                            {n.authorUid === user.uid && (
                              <div className="flex shrink-0 gap-1">
                                <button
                                  type="button"
                                  aria-label="Edit"
                                  onClick={() => {
                                    setEditingJarId(n.id);
                                    setEditJarText(n.text);
                                  }}
                                  className="surface-chip flex h-7 w-7 items-center justify-center rounded-full text-muted hover:text-ink"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Delete"
                                  onClick={() => deleteGratitudeNote(n.id)}
                                  className="surface-chip flex h-7 w-7 items-center justify-center rounded-full text-muted hover:text-rosefx"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.section>
          );
        })()}
      </AnimatePresence>

      {/* Map Pin Dialog */}
      {pinCoords && (
        <div
          onClick={() => setPinCoords(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-md"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSavePin}
            className="glass-strong w-full max-w-sm space-y-3 rounded-3xl p-6"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold text-ink">{t.moments.pinPlace}</h3>
              <button
                type="button"
                onClick={() => setPinCoords(null)}
                aria-label={t.common.close}
                className="surface-chip flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              required
              value={pinTitle}
              onChange={(e) => setPinTitle(e.target.value)}
              placeholder={t.modals.fieldTitle}
              className="glass-input w-full rounded-xl px-3.5 py-2 text-sm"
            />
            <input
              value={pinPlace}
              onChange={(e) => setPinPlace(e.target.value)}
              placeholder={t.modals.fieldPlace}
              className="glass-input w-full rounded-xl px-3.5 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={pinStory}
              onChange={(e) => setPinStory(e.target.value)}
              placeholder={t.modals.fieldBody}
              className="glass-input w-full rounded-xl px-3.5 py-2 text-sm"
            />
            <button type="submit" className="btn-aurora w-full rounded-xl py-2.5 text-sm font-semibold">
              {t.common.save}
            </button>
          </form>
        </div>
      )}
    </main>
  );
};
