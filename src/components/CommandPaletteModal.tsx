import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Camera,
  Heart,
  LocateFixed,
  Mail,
  MessageCircleHeart,
  Palette,
  Search,
  Sparkles,
  User,
  X
} from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { SCENE_MODELS, THEME_LIST } from '../data/themes';
import { SPATIAL_EASE } from './GlassUI';

interface CommandItem {
  id: string;
  section: string;
  label: string;
  icon?: React.ReactNode;
  swatches?: [string, string, string];
  run: () => void;
}

export const CommandPaletteModal: React.FC = () => {
  const {
    lang,
    t,
    setActiveTab,
    setActiveModal,
    setTheme,
    setSceneModel,
    sendHeartbeatPulse,
    updateMyLiveLocation
  } = useLove();
  const [query, setQuery] = useState('');

  const items = useMemo<CommandItem[]>(() => {
    const close = () => setActiveModal(null);
    return [
      // Navigation
      { id: 'nav-home', section: t.cmdk.sectionNav, label: t.nav.home, icon: <Sparkles className="h-4 w-4 text-rosefx" />, run: () => { setActiveTab('home'); close(); } },
      { id: 'nav-chat', section: t.cmdk.sectionNav, label: t.nav.chat, icon: <MessageCircleHeart className="h-4 w-4 text-rosefx" />, run: () => { setActiveTab('chat'); close(); } },
      { id: 'nav-letters', section: t.cmdk.sectionNav, label: t.nav.letters, icon: <Mail className="h-4 w-4 text-violetfx" />, run: () => { setActiveTab('letters'); close(); } },
      { id: 'nav-moments', section: t.cmdk.sectionNav, label: t.nav.moments, icon: <Camera className="h-4 w-4 text-peachfx" />, run: () => { setActiveTab('moments'); close(); } },
      { id: 'nav-together', section: t.cmdk.sectionNav, label: t.nav.together, icon: <Heart className="h-4 w-4 text-rosefx" />, run: () => { setActiveTab('together'); close(); } },
      { id: 'nav-dashboard', section: t.cmdk.sectionNav, label: t.nav.dashboard, icon: <User className="h-4 w-4 text-violetfx" />, run: () => { setActiveTab('dashboard'); close(); } },
      // Quick Actions
      { id: 'act-ai', section: t.cmdk.sectionActions, label: t.ai.title, icon: <Sparkles className="h-4 w-4 text-rosefx" />, run: () => setActiveModal('aiCompanion') },
      { id: 'act-pulse', section: t.cmdk.sectionActions, label: t.home.sendPulse, icon: <Heart className="h-4 w-4 text-rosefx" />, run: () => { sendHeartbeatPulse(); close(); } },
      { id: 'act-gps', section: t.cmdk.sectionActions, label: t.location.locateMe, icon: <LocateFixed className="h-4 w-4 text-mintfx" />, run: () => { void updateMyLiveLocation(true); close(); } },
      // All 9 Themes
      ...THEME_LIST.map((tm) => ({
        id: `theme-${tm.id}`,
        section: t.cmdk.sectionThemes,
        label: tm.labels[lang],
        swatches: tm.swatches,
        run: () => {
          setTheme(tm.id);
          close();
        }
      })),
      // All 6 3D Sculptures
      ...SCENE_MODELS.map((sm) => ({
        id: `scene-${sm.id}`,
        section: t.cmdk.sectionScenes,
        label: `${t.scenes.heading}: ${sm.labels[lang]}`,
        icon: <Palette className="h-4 w-4 text-peachfx" />,
        run: () => {
          setSceneModel(sm.id);
          setActiveTab('home');
          close();
        }
      }))
    ];
  }, [lang, t, setActiveTab, setActiveModal, setTheme, setSceneModel, sendHeartbeatPulse, updateMyLiveLocation]);

  const filtered = query.trim()
    ? items.filter((it) => `${it.label} ${it.section}`.toLowerCase().includes(query.toLowerCase()))
    : items;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={() => setActiveModal(null)}
      className="fixed inset-0 z-[70] flex items-start justify-center bg-black/60 p-4 pt-16 backdrop-blur-md sm:pt-24"
    >
      <motion.div
        initial={{ opacity: 0, y: -14, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -8, scale: 0.97 }}
        transition={{ duration: 0.2, ease: SPATIAL_EASE }}
        onClick={(e) => e.stopPropagation()}
        className="glass-strong w-full max-w-lg overflow-hidden rounded-[26px] shadow-elevated"
      >
        <div className="flex items-center gap-2.5 border-b theme-divider px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-muted" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.cmdk.placeholder}
            className="flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted"
          />
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            aria-label={t.common.close}
            className="surface-chip flex h-7 w-7 items-center justify-center rounded-full text-muted hover:text-ink"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="max-h-[55dvh] overflow-y-auto p-2 space-y-1">
          {filtered.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={item.run}
              className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-start text-xs font-medium text-ink transition hover:bg-rosefx/10"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                {item.swatches ? (
                  <span className="flex shrink-0 -space-x-1 rtl:space-x-reverse">
                    {item.swatches.map((hex, i) => (
                      <span
                        key={i}
                        className="h-3.5 w-3.5 rounded-full ring-1 ring-white/30"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </span>
                ) : (
                  item.icon
                )}
                <span className="truncate">{item.label}</span>
              </span>
              <span className="shrink-0 text-[10px] text-muted">{item.section}</span>
            </button>
          ))}
        </div>
      </motion.div>
    </motion.div>
  );
};
