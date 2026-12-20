import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, Sparkles, X } from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { playDropShutter } from '../services/audio';
import { saveLiveDoc, subscribeLiveDoc } from '../services/firebase';
import { formatDateKey, formatGregorianDate } from '../utils/dates';
import { compressImageToDataUrl } from '../utils/media';
import type { DualMomentState } from '../types';
import { SpringSheet } from './SpringSheet';

const DEFAULT_PROMPTS = [
  'What are you seeing right now?',
  'Show me your sky & view',
  'One tiny thing making you smile',
  'Your desk, coffee, or walk right now'
];

async function stitchDualPostcard(
  leftUrl: string,
  rightUrl: string,
  leftName: string,
  rightName: string,
  dateLabel: string
): Promise<string> {
  const load = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  const [imgA, imgB] = await Promise.all([load(leftUrl), load(rightUrl)]);
  const c = document.createElement('canvas');
  c.width = 920;
  c.height = 560;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, c.width, c.height);
  grad.addColorStop(0, '#12101d');
  grad.addColorStop(0.5, '#1f1630');
  grad.addColorStop(1, '#12121f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);

  const drawCover = (img: HTMLImageElement, x: number, y: number, w: number, h: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 24);
    ctx.clip();
    const scale = Math.max(w / img.width, h / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    ctx.restore();
  };

  drawCover(imgA, 28, 28, 420, 448);
  drawCover(imgB, 472, 28, 420, 448);

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(leftName, 44, 520);
  ctx.textAlign = 'right';
  ctx.fillText(rightName, 876, 520);
  ctx.fillStyle = 'rgba(249,184,200,0.88)';
  ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`HALO · ${dateLabel}`, 460, 520);

  return c.toDataURL('image/jpeg', 0.82);
}

export const DualMomentModal: React.FC = () => {
  const { lang, t, user, partner, space, addMemory, setActiveModal, showToast } = useLove();
  const [state, setState] = useState<DualMomentState | null>(null);
  const [promptDraft, setPromptDraft] = useState(DEFAULT_PROMPTS[0]);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!space) return;
    return subscribeLiveDoc<DualMomentState>(space.config.spaceId, 'dualMoment', setState);
  }, [space?.config.spaceId]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  if (!user || !space) return null;

  const myPhoto = state?.photos?.[user.uid];
  const partnerPhoto = partner ? state?.photos?.[partner.uid] : undefined;
  const bothReady = Boolean(myPhoto?.imageUrl && partnerPhoto?.imageUrl);
  const secsLeft = state ? Math.max(0, Math.floor((state.expiresAt - nowMs) / 1000)) : 0;

  const handleStart = async () => {
    const cleanPrompt = promptDraft.trim() || DEFAULT_PROMPTS[0];
    const now = Date.now();
    const next: DualMomentState = {
      id: `dm_${now.toString(36)}`,
      prompt: cleanPrompt,
      requestedBy: user.uid,
      requestedAt: now,
      expiresAt: now + 15 * 60 * 1000,
      photos: {},
      savedToMemories: false,
      updatedAt: now
    };
    setState(next);
    await saveLiveDoc(space.config.spaceId, 'dualMoment', next as unknown as Record<string, unknown>);
    showToast(t.halo.dualStarted);
  };

  const handleSnapFile = async (file: File) => {
    setBusy(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 640, 0.8);
      playDropShutter();
      const now = Date.now();
      const base: DualMomentState = state || {
        id: `dm_${now.toString(36)}`,
        prompt: promptDraft.trim() || DEFAULT_PROMPTS[0],
        requestedBy: user.uid,
        requestedAt: now,
        expiresAt: now + 15 * 60 * 1000,
        photos: {},
        updatedAt: now
      };
      const next: DualMomentState = {
        ...base,
        photos: {
          ...(base.photos || {}),
          [user.uid]: { imageUrl: dataUrl, takenAt: now }
        },
        updatedAt: now
      };
      setState(next);
      await saveLiveDoc(space.config.spaceId, 'dualMoment', next as unknown as Record<string, unknown>);
      showToast(t.halo.dualCaptured);
    } finally {
      setBusy(false);
    }
  };

  const handleSavePostcard = async () => {
    if (!state || !myPhoto || !partnerPhoto) return;
    setSaving(true);
    try {
      const dateStr = formatGregorianDate(state.requestedAt, lang, 'medium');
      const stitched = await stitchDualPostcard(
        myPhoto.imageUrl,
        partnerPhoto.imageUrl,
        user.displayName,
        partner?.displayName || 'Partner',
        dateStr
      );
      addMemory(
        {
          title: state.prompt,
          dateIso: formatDateKey(new Date(state.requestedAt)),
          place: space.config.weatherLocation.city,
          story: `${user.displayName} & ${partner?.displayName || 'Partner'} · Dual Moment`,
          imageUrl: stitched
        },
        true
      );
      const next = { ...state, savedToMemories: true, updatedAt: Date.now() };
      setState(next);
      await saveLiveDoc(space.config.spaceId, 'dualMoment', next as unknown as Record<string, unknown>);
      showToast(t.halo.dualSaved);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SpringSheet onClose={() => setActiveModal(null)} maxWidthClass="max-w-xl">
      <div className="flex items-center justify-between border-b theme-divider pb-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-ink">{t.halo.dualTitle}</h2>
          <p className="text-[11px] text-muted">{t.halo.dualSub}</p>
        </div>
        <button
          type="button"
          onClick={() => setActiveModal(null)}
          aria-label={t.common.close}
          className="surface-chip flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-4 space-y-4">
        {/* Prompt + Start */}
        <div className="surface-inset flex flex-wrap items-center gap-2 rounded-2xl p-2.5">
          <input
            value={promptDraft}
            onChange={(e) => setPromptDraft(e.target.value)}
            placeholder={t.halo.dualPromptPlaceholder}
            className="min-w-0 flex-1 bg-transparent px-2 text-xs text-ink outline-none placeholder:text-muted"
          />
          <button
            type="button"
            onClick={() => void handleStart()}
            className="btn-aurora inline-flex shrink-0 items-center gap-1 rounded-full px-3.5 py-1.5 text-[11px] font-semibold"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t.halo.dualStart}</span>
          </button>
        </div>

        {/* Active Dual Postcard */}
        {state && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-ink">{state.prompt}</span>
              {secsLeft > 0 && !bothReady && (
                <span className="rounded-full bg-rosefx/15 px-2.5 py-0.5 text-[10px] font-semibold tabular-nums text-rosefx">
                  {Math.floor(secsLeft / 60)}:{String(secsLeft % 60).padStart(2, '0')}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              {/* My slot */}
              <div className="surface-inset relative aspect-[3/4] overflow-hidden rounded-3xl">
                {myPhoto ? (
                  <img src={myPhoto.imageUrl} alt={user.displayName} className="h-full w-full object-cover" />
                ) : (
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="flex h-full w-full flex-col items-center justify-center gap-2 text-muted hover:text-ink"
                  >
                    <Camera className="h-7 w-7 text-rosefx" />
                    <span className="text-xs font-semibold">{t.halo.dualSnap}</span>
                  </button>
                )}
                <span className="absolute bottom-2 start-2 rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                  {user.displayName}
                </span>
              </div>

              {/* Partner slot */}
              <div className="surface-inset relative aspect-[3/4] overflow-hidden rounded-3xl">
                {partnerPhoto ? (
                  <img
                    src={partnerPhoto.imageUrl}
                    alt={partner?.displayName || 'Partner'}
                    className={`h-full w-full object-cover transition duration-500 ${myPhoto ? '' : 'blur-xl scale-105'}`}
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-3 text-center text-muted">
                    <div className="h-9 w-9 animate-pulse rounded-full bg-rosefx/25" />
                    <span className="text-[11px]">
                      {t.halo.dualWaiting.replace('{name}', partner?.displayName || 'Partner')}
                    </span>
                  </div>
                )}
                <span className="absolute bottom-2 start-2 rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                  {partner?.displayName || 'Partner'}
                </span>
              </div>
            </div>
          </div>
        )}

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleSnapFile(f);
            e.target.value = '';
          }}
        />

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className="btn-aurora inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold disabled:opacity-50"
          >
            <Camera className="h-4 w-4" />
            <span>{busy ? '…' : myPhoto ? t.halo.dualRetake : t.halo.dualSnap}</span>
          </button>

          {bothReady && (
            <button
              type="button"
              disabled={saving || state?.savedToMemories}
              onClick={() => void handleSavePostcard()}
              className="glass-panel inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold text-ink hover:border-rosefx/50 disabled:opacity-60"
            >
              <Check className="h-4 w-4 text-mintfx" />
              <span>{state?.savedToMemories ? t.halo.dualSaved : t.halo.dualSavePostcard}</span>
            </button>
          )}
        </div>
      </div>
    </SpringSheet>
  );
};
