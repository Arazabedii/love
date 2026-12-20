import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { CalendarClock, CloudRain, Heart, Image as ImageIcon, MapPin, Mic, Sparkles, Square, X } from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { getPreferredAudioMimeType } from '../services/audio';
import { uploadMediaAsset } from '../services/firebase';
import { draftRichContent, translateText } from '../services/gemini';
import { formatDateKey } from '../utils/dates';
import type { ComposerKind, MoodKey } from '../types';
import { SPATIAL_EASE } from './GlassUI';

export const RichComposerModal: React.FC = () => {
  const {
    lang,
    t,
    fmt,
    partner,
    space,
    composerKind,
    addEnvelope,
    addMemory,
    addCoupon,
    addMixtapeTrack,
    setActiveModal,
    showToast
  } = useLove();

  const [kind, setKind] = useState<ComposerKind>(composerKind);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [body, setBody] = useState('');
  const [place, setPlace] = useState('');
  const [dateIso, setDateIso] = useState(formatDateKey());
  const [unlockDate, setUnlockDate] = useState('');
  const [unlockOnRain, setUnlockOnRain] = useState(false);
  const [capsuleLockMode, setCapsuleLockMode] = useState<'date' | 'rain' | 'mood' | 'place'>('date');
  const [unlockMood, setUnlockMood] = useState<MoodKey>('missingYou');
  const [unlockPlaceLabel, setUnlockPlaceLabel] = useState('');
  const [url, setUrl] = useState('');
  const [imageUrl, setImageUrl] = useState<string | undefined>();
  const [shareInChat, setShareInChat] = useState(true);
  const [autoTranslate, setAutoTranslate] = useState(true);
  const [busy, setBusy] = useState(false);
  const [aiTopic, setAiTopic] = useState('');
  const [aiDrafting, setAiDrafting] = useState(false);

  const [recording, setRecording] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | undefined>();
  const [audioSec, setAudioSec] = useState(0);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const handleImg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !space) return;
    setImageUrl(await uploadMediaAsset(space.config.spaceId, 'photos', file, file.name));
  };

  const toggleRec = async () => {
    if (recording && recRef.current) {
      recRef.current.stop();
      setRecording(false);
      if (timerRef.current) window.clearInterval(timerRef.current);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = getPreferredAudioMimeType();
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      chunksRef.current = [];
      setAudioSec(0);
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/mp4' });
        stream.getTracks().forEach((tr) => tr.stop());
        if (space) {
          setAudioUrl(await uploadMediaAsset(space.config.spaceId, 'audio', blob, 'letter.m4a'));
        }
      };
      rec.start();
      recRef.current = rec;
      setRecording(true);
      timerRef.current = window.setInterval(() => setAudioSec((s) => s + 1), 1000);
    } catch {
      showToast('Microphone unavailable');
    }
  };

  const handleAiDraft = async () => {
    setAiDrafting(true);
    try {
      const res = await draftRichContent(
        kind,
        aiTopic,
        partner?.displayName || 'Partner',
        place,
        lang,
        kind === 'memory' ? imageUrl : undefined
      );
      setTitle(res.title);
      setSubtitle(res.subtitle);
      setBody(res.body);
      showToast(res.source === 'gemini' ? `✦ ${t.home.aiLive}` : t.modals.saved);
    } finally {
      setAiDrafting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      let translations: Record<string, Record<string, string>> | undefined;
      if (autoTranslate && (kind === 'letter' || kind === 'capsule' || kind === 'memory')) {
        const [tT, tB] = await Promise.all([
          translateText(title.trim(), ['en', 'fa', 'it', 'tr']),
          body.trim() ? translateText(body.trim(), ['en', 'fa', 'it', 'tr']) : Promise.resolve({} as Partial<Record<'en' | 'fa' | 'it' | 'tr', string>>)
        ]);
        translations = {};
        (['en', 'fa', 'it', 'tr'] as const).forEach((l) => {
          translations![l] = {
            title: tT[l] || title.trim(),
            body: tB[l] || body.trim(),
            story: tB[l] || body.trim()
          };
        });
      }

      if (kind === 'letter' || kind === 'capsule') {
        const myPres = space?.presence && Object.values(space.presence).find((p) => typeof p.lat === 'number' && typeof p.lng === 'number');
        const placeLat = myPres?.lat ?? space?.config.weatherLocation.lat ?? 41.0082;
        const placeLng = myPres?.lng ?? space?.config.weatherLocation.lng ?? 28.9784;
        const useRain = kind === 'capsule' && (capsuleLockMode === 'rain' || unlockOnRain);
        const useMood = kind === 'capsule' && capsuleLockMode === 'mood';
        const usePlace = kind === 'capsule' && capsuleLockMode === 'place';
        addEnvelope(
          {
            type: kind === 'capsule' ? 'capsule' : 'openWhen',
            title: title.trim(),
            subtitle: subtitle.trim() || undefined,
            body: body.trim() || title.trim(),
            unlockDate: kind === 'capsule' && capsuleLockMode === 'date' && unlockDate ? unlockDate : undefined,
            unlockOnRain: useRain || undefined,
            unlockMood: useMood ? unlockMood : undefined,
            unlockPlace: usePlace
              ? {
                  label: unlockPlaceLabel.trim() || space?.config.weatherLocation.city || 'Our Spot',
                  lat: placeLat,
                  lng: placeLng,
                  radiusKm: 5
                }
              : undefined,
            audioUrl,
            audioDurationSec: audioUrl ? Math.max(1, audioSec) : undefined,
            translations
          },
          shareInChat
        );
      } else if (kind === 'memory') {
        addMemory(
          {
            title: title.trim(),
            dateIso: dateIso || formatDateKey(),
            place: place.trim() || undefined,
            story: body.trim() || title.trim(),
            imageUrl: imageUrl || './photos/cafe-morning.webp',
            translations
          },
          shareInChat
        );
      } else if (kind === 'coupon') {
        addCoupon(
          {
            title: title.trim(),
            subtitle: subtitle.trim() || body.trim() || 'Redeem anytime.',
            iconKey: 'tea'
          },
          shareInChat
        );
      } else {
        addMixtapeTrack(
          {
            title: title.trim(),
            artist: subtitle.trim() || 'Shared',
            url: url.trim() || undefined,
            dedication: body.trim() || title.trim(),
            vinylColor: 'rose'
          },
          shareInChat
        );
      }

      setActiveModal(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={() => setActiveModal(null)}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 backdrop-blur-md sm:items-center sm:p-4"
    >
      <motion.form
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 16 }}
        transition={{ duration: 0.35, ease: SPATIAL_EASE }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="glass-strong max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-[32px] p-6 sm:rounded-[32px]"
      >
        <div className="flex items-center justify-between border-b theme-divider pb-3">
          <h2 className="font-display text-2xl font-semibold text-ink">
            {fmt(t.modals.composerTitle, { name: partner?.displayName || 'Partner' })}
          </h2>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            aria-label={t.common.close}
            className="surface-chip flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="surface-inset mt-4 grid grid-cols-5 gap-1 rounded-2xl p-1 text-[10px] font-semibold">
          {([
            { id: 'letter', label: t.modals.kindLetter },
            { id: 'capsule', label: t.modals.kindCapsule },
            { id: 'memory', label: t.modals.kindMemory },
            { id: 'coupon', label: t.modals.kindCoupon },
            { id: 'song', label: t.modals.kindSong }
          ] as { id: ComposerKind; label: string }[]).map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => setKind(k.id)}
              className={`rounded-xl py-1.5 transition ${
                kind === k.id ? 'bg-gradient-to-r from-rosefx to-violetfx text-white' : 'text-muted'
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>

        <div className="surface-inset mt-3 flex items-center gap-2 rounded-2xl p-2">
          <Sparkles className="ms-1.5 h-4 w-4 shrink-0 text-rosefx" />
          <input
            value={aiTopic}
            onChange={(e) => setAiTopic(e.target.value)}
            placeholder={t.modals.composerAiPlaceholder}
            className="min-w-0 flex-1 bg-transparent text-xs text-ink outline-none placeholder:text-muted/80"
          />
          <button
            type="button"
            onClick={() => void handleAiDraft()}
            disabled={aiDrafting}
            className="btn-aurora shrink-0 rounded-xl px-3 py-1.5 text-[10px] font-semibold"
          >
            {aiDrafting ? '…' : t.modals.composerAiBtn}
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t.modals.fieldTitle}
            className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
          />

          <input
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder={kind === 'song' ? t.modals.fieldArtist : t.modals.fieldSubtitle}
            className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
          />

          {kind === 'song' && (
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="Spotify / YouTube URL (optional)"
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          )}

          {kind === 'memory' && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={dateIso}
                onChange={(e) => setDateIso(e.target.value)}
                className="glass-input rounded-xl px-3 py-2 text-sm"
              />
              <input
                value={place}
                onChange={(e) => setPlace(e.target.value)}
                placeholder={t.modals.fieldPlace}
                className="glass-input rounded-xl px-3 py-2 text-sm"
              />
            </div>
          )}

          {kind === 'capsule' && (
            <div className="surface-inset space-y-2.5 rounded-2xl p-3">
              <div className="grid grid-cols-4 gap-1 text-[10px] font-semibold">
                {([
                  { id: 'date' as const, icon: CalendarClock, label: t.halo.lockDate },
                  { id: 'rain' as const, icon: CloudRain, label: t.halo.lockRain },
                  { id: 'mood' as const, icon: Heart, label: t.halo.lockMood },
                  { id: 'place' as const, icon: MapPin, label: t.halo.lockPlace }
                ]).map(({ id, icon: Icon, label }) => (
                  <button
                    key={id}
                    type="button"
                    data-testid={`capsule-lock-${id}`}
                    onClick={() => {
                      setCapsuleLockMode(id);
                      setUnlockOnRain(id === 'rain');
                    }}
                    className={`flex flex-col items-center gap-1 rounded-xl py-1.5 transition ${
                      capsuleLockMode === id
                        ? 'bg-gradient-to-br from-rosefx to-violetfx text-white'
                        : 'surface-chip text-muted hover:text-ink'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="truncate max-w-full px-1">{label}</span>
                  </button>
                ))}
              </div>

              {capsuleLockMode === 'date' && (
                <input
                  type="date"
                  value={unlockDate}
                  onChange={(e) => setUnlockDate(e.target.value)}
                  className="glass-input w-full rounded-xl px-3 py-2 text-sm"
                />
              )}
              {capsuleLockMode === 'rain' && (
                <p className="text-[11px] text-muted">{t.modals.unlockOnRain}</p>
              )}
              {capsuleLockMode === 'mood' && (
                <div className="grid grid-cols-3 gap-1.5">
                  {(['inLove', 'missingYou', 'cozy', 'playful', 'hug', 'calm'] as MoodKey[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setUnlockMood(m)}
                      className={`rounded-xl py-1.5 text-[10px] font-semibold transition ${
                        unlockMood === m ? 'pill-active text-ink' : 'surface-chip text-muted'
                      }`}
                    >
                      {t.moods[m]}
                    </button>
                  ))}
                </div>
              )}
              {capsuleLockMode === 'place' && (
                <input
                  value={unlockPlaceLabel}
                  onChange={(e) => setUnlockPlaceLabel(e.target.value)}
                  placeholder={space?.config.weatherLocation.city || t.modals.fieldPlace}
                  className="glass-input w-full rounded-xl px-3 py-2 text-xs"
                />
              )}
            </div>
          )}

          <textarea
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={t.modals.fieldBody}
            className="glass-input w-full resize-none rounded-2xl p-3.5 text-sm"
          />

          <div className="flex flex-wrap items-center gap-2">
            {(kind === 'letter' || kind === 'capsule') && (
              <button
                type="button"
                onClick={() => void toggleRec()}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium ${
                  recording ? 'bg-rosefx text-white' : 'glass-panel text-ink'
                }`}
              >
                {recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                <span>{recording ? `${audioSec}s` : audioUrl ? `Voice (${audioSec}s)` : t.chat.voice}</span>
              </button>
            )}

            {kind === 'memory' && (
              <div className="w-full space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="glass-panel inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs text-ink">
                    <ImageIcon className="h-3.5 w-3.5 text-rosefx" />
                    <span>{t.modals.addPhoto}</span>
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => void handleImg(e)} />
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  {['./photos/cafe-morning.webp', './photos/rainy-walk.webp', './photos/sunday-tea.webp', './photos/balcony-dusk.webp'].map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setImageUrl(p)}
                      className={`h-12 w-12 overflow-hidden rounded-xl border-2 transition ${
                        imageUrl === p ? 'border-rosefx scale-105' : 'border-transparent opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img src={p} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <label className="surface-inset flex cursor-pointer items-center justify-between rounded-xl px-3.5 py-2 text-xs text-ink">
            <span>{t.modals.shareInChat}</span>
            <input type="checkbox" checked={shareInChat} onChange={(e) => setShareInChat(e.target.checked)} className="accent-rosefx" />
          </label>

          <label className="surface-inset flex cursor-pointer items-center justify-between rounded-xl px-3.5 py-2 text-xs text-ink">
            <span>{t.modals.autoTranslate}</span>
            <input type="checkbox" checked={autoTranslate} onChange={(e) => setAutoTranslate(e.target.checked)} className="accent-violetfx" />
          </label>

          <button type="submit" disabled={busy || !title.trim()} className="btn-aurora w-full rounded-full py-3 text-sm font-semibold">
            {busy ? t.common.loading : t.modals.sendBtn}
          </button>
        </div>
      </motion.form>
    </motion.div>
  );
};
