import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Pause, Play, Radio, Tv, X } from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { saveLiveDoc, subscribeLiveDoc } from '../services/firebase';
import type { WatchPartyState } from '../types';
import { SpringSheet } from './SpringSheet';

const REACTIONS = ['❤️', '🥹', '🔥', '😂', '✨'];

export function parseEmbedUrl(raw: string): { kind: 'iframe' | 'video' | 'none'; provider?: 'youtube' | 'vimeo'; src: string } {
  const url = raw.trim();
  // Security: strictly HTTPS only (blocks http:// mixed content & javascript:/data: injection)
  if (!url || !/^https:\/\//i.test(url)) return { kind: 'none', src: '' };
  const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{6,})/);
  if (ytMatch) {
    return {
      kind: 'iframe',
      provider: 'youtube',
      src: `https://www.youtube.com/embed/${ytMatch[1]}?enablejsapi=1&rel=0`
    };
  }
  const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeoMatch) {
    return {
      kind: 'iframe',
      provider: 'vimeo',
      src: `https://player.vimeo.com/video/${vimeoMatch[1]}?api=1`
    };
  }
  if (/\.(mp4|webm|ogg)(\?|$)/i.test(url)) {
    return { kind: 'video', src: url };
  }
  return { kind: 'none', src: url };
}

export const WatchPartyModal: React.FC = () => {
  const { user, space, watchPartyTarget, setActiveModal, lang } = useLove();
  const [party, setParty] = useState<WatchPartyState | null>(null);
  const [urlInput, setUrlInput] = useState(watchPartyTarget?.url || '');
  const [titleInput, setTitleInput] = useState(watchPartyTarget?.title || '');
  const [floatingEmoji, setFloatingEmoji] = useState<{ emoji: string; key: number } | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const isFa = lang === 'fa';

  const sendIframeCommand = (url: string, playing: boolean, currentTimeSec = 0) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    const parsed = parseEmbedUrl(url);
    if (parsed.provider === 'youtube') {
      if (currentTimeSec > 0) {
        win.postMessage(
          JSON.stringify({ event: 'command', func: 'seekTo', args: [Math.floor(currentTimeSec), true] }),
          'https://www.youtube.com'
        );
      }
      win.postMessage(
        JSON.stringify({ event: 'command', func: playing ? 'playVideo' : 'pauseVideo', args: [] }),
        'https://www.youtube.com'
      );
    } else if (parsed.provider === 'vimeo') {
      if (currentTimeSec > 0) {
        win.postMessage(
          JSON.stringify({ method: 'setCurrentTime', value: currentTimeSec }),
          'https://player.vimeo.com'
        );
      }
      win.postMessage(JSON.stringify({ method: playing ? 'play' : 'pause' }), 'https://player.vimeo.com');
    }
  };

  useEffect(() => {
    if (!user?.spaceId) return;
    return subscribeLiveDoc<WatchPartyState>(user.spaceId, 'watchParty', (docData) => {
      if (!docData) return;
      setParty(docData);
      if (docData.lastReaction && Date.now() - docData.lastReaction.at < 4500) {
        setFloatingEmoji({ emoji: docData.lastReaction.emoji, key: docData.lastReaction.at });
      }
      if (docData.updatedBy !== user.uid) {
        if (videoRef.current) {
          const diff = Math.abs(videoRef.current.currentTime - (docData.currentTimeSec || 0));
          if (diff > 2.5) videoRef.current.currentTime = docData.currentTimeSec || 0;
          if (docData.playing && videoRef.current.paused) void videoRef.current.play().catch(() => undefined);
          else if (!docData.playing && !videoRef.current.paused) videoRef.current.pause();
        }
        sendIframeCommand(docData.url, docData.playing, docData.currentTimeSec || 0);
      }
    });
  }, [user?.spaceId, user?.uid]);

  if (!user || !space) return null;

  const pushState = async (patch: Partial<WatchPartyState>) => {
    const next: WatchPartyState = {
      itemId: party?.itemId || watchPartyTarget?.itemId,
      title: patch.title ?? party?.title ?? titleInput ?? 'Watch Together',
      url: patch.url ?? party?.url ?? urlInput,
      playing: patch.playing ?? party?.playing ?? false,
      currentTimeSec: patch.currentTimeSec ?? party?.currentTimeSec ?? 0,
      updatedBy: user.uid,
      lastReaction: patch.lastReaction !== undefined ? patch.lastReaction : party?.lastReaction,
      updatedAt: Date.now()
    };
    setParty(next);
    await saveLiveDoc(user.spaceId!, 'watchParty', next as unknown as Record<string, unknown>);
  };

  const activeUrl = party?.url || watchPartyTarget?.url || '';
  const embed = parseEmbedUrl(activeUrl);

  return (
    <SpringSheet onClose={() => setActiveModal(null)} className="max-w-2xl p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-rosefx">
            <Radio className="h-3 w-3" />
            {isFa ? 'تماشای هم‌زمان زنده' : 'Real-Time Synced Watch Party'}
          </p>
          <h2 className="mt-0.5 font-display text-2xl font-semibold text-ink">
            {party?.title || watchPartyTarget?.title || (isFa ? 'سینمای دونفره Halo' : 'Halo Watch Party')}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setActiveModal(null)}
          aria-label="Close"
          className="surface-chip flex h-9 w-9 items-center justify-center rounded-full text-muted hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Stage */}
      <div className="relative mb-4 aspect-video w-full overflow-hidden rounded-3xl bg-black/80">
        {embed.kind === 'iframe' ? (
          <iframe
            ref={iframeRef}
            src={embed.src}
            title={party?.title || 'Watch Party'}
            className="h-full w-full"
            referrerPolicy="no-referrer"
            sandbox="allow-scripts allow-same-origin allow-presentation"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        ) : embed.kind === 'video' ? (
          <video
            ref={videoRef}
            src={embed.src}
            controls
            onPlay={() => void pushState({ playing: true, currentTimeSec: videoRef.current?.currentTime || 0 })}
            onPause={() => void pushState({ playing: false, currentTimeSec: videoRef.current?.currentTime || 0 })}
            onSeeked={() => void pushState({ currentTimeSec: videoRef.current?.currentTime || 0 })}
            className="h-full w-full object-contain"
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-white/75">
            <Tv className="h-10 w-10 text-rosefx" />
            <p className="max-w-xs text-xs">
              {isFa
                ? 'لینک YouTube، Vimeo یا MP4 را پایین وارد کنید تا هم‌زمان تماشا کنید.'
                : 'Paste any YouTube, Vimeo, or direct MP4 link below to watch together.'}
            </p>
          </div>
        )}

        <AnimatePresence>
          {floatingEmoji && (
            <motion.div
              key={floatingEmoji.key}
              initial={{ opacity: 0, y: 16, scale: 0.7 }}
              animate={{ opacity: 1, y: -42, scale: 1.3 }}
              exit={{ opacity: 0, y: -90, scale: 1 }}
              transition={{ duration: 1.6, ease: 'easeOut' }}
              className="pointer-events-none absolute bottom-10 end-6 text-4xl drop-shadow-lg"
            >
              {floatingEmoji.emoji}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Sync Controls + Reactions */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            const nextPlay = !(party?.playing ?? false);
            sendIframeCommand(activeUrl, nextPlay, party?.currentTimeSec || 0);
            void pushState({ playing: nextPlay });
          }}
          className="btn-aurora inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
        >
          {party?.playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {party?.playing ? (isFa ? 'توقف هم‌زمان' : 'Sync Pause') : isFa ? 'پخش هم‌زمان' : 'Sync Play'}
        </button>

        <div className="flex items-center gap-1.5">
          {REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                setFloatingEmoji({ emoji, key: Date.now() });
                void pushState({ lastReaction: { emoji, byUid: user.uid, at: Date.now() } });
              }}
              className="surface-chip flex h-9 w-9 items-center justify-center rounded-full text-base transition hover:scale-110"
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>

      {/* URL Loader + Watch Queue Quick Picks */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!urlInput.trim()) return;
          void pushState({ title: titleInput.trim() || 'Watch Together', url: urlInput.trim(), playing: false, currentTimeSec: 0 });
        }}
        className="grid gap-2 sm:grid-cols-[1fr_1.4fr_auto]"
      >
        <input
          value={titleInput}
          onChange={(e) => setTitleInput(e.target.value)}
          placeholder={isFa ? 'عنوان فیلم' : 'Title'}
          className="surface-inset rounded-xl px-3 py-2 text-xs text-ink outline-none"
        />
        <input
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder="https://youtu.be/... or .mp4"
          dir="ltr"
          className="surface-inset rounded-xl px-3 py-2 text-xs text-ink outline-none"
        />
        <button type="submit" className="surface-chip rounded-xl px-4 py-2 text-xs font-semibold text-rosefx hover:border-rosefx/45">
          {isFa ? 'بارگذاری' : 'Load'}
        </button>
      </form>

      {space.watchList.some((w) => w.url) && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {space.watchList
            .filter((w) => w.url)
            .slice(0, 6)
            .map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => {
                  setTitleInput(w.title);
                  setUrlInput(w.url || '');
                  void pushState({ itemId: w.id, title: w.title, url: w.url || '', playing: false, currentTimeSec: 0 });
                }}
                className="surface-chip rounded-full px-3 py-1 text-[11px] text-ink hover:border-rosefx/45"
              >
                {w.title}
              </button>
            ))}
        </div>
      )}
    </SpringSheet>
  );
};
