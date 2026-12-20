import React, { useRef, useState } from 'react';
import { Mic, Send, Sparkles, Square, X } from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { getPreferredAudioMimeType } from '../services/audio';
import { generateDailySummaryCard } from '../services/gemini';
import { SpringSheet } from './SpringSheet';

export const DaySummaryModal: React.FC = () => {
  const { lang, t, user, partner, space, sendChatMessage, setActiveModal, setActiveTab, showToast } = useLove();
  const [note, setNote] = useState('');
  const [recording, setRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const [busy, setBusy] = useState(false);
  const [card, setCard] = useState<{
    headline: string;
    emoji: string;
    summary: string;
    sweetQuestion: string;
  } | null>(null);

  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  if (!user || !space) return null;

  const generate = async (audioDataUrl?: string) => {
    if (!note.trim() && !audioDataUrl) return;
    setBusy(true);
    try {
      const mood = space.presence[user.uid]?.mood || 'cozy';
      const res = await generateDailySummaryCard(
        note.trim(),
        audioDataUrl,
        user.displayName,
        partner?.displayName || 'Partner',
        mood,
        lang
      );
      setCard(res);
    } finally {
      setBusy(false);
    }
  };

  const toggleVoice = async () => {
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
      setRecSec(0);
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const r = new FileReader();
          r.onloadend = () => resolve(String(r.result || ''));
          r.onerror = reject;
          r.readAsDataURL(blob);
        });
        void generate(dataUrl);
      };
      rec.start();
      recRef.current = rec;
      setRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecSec((s) => {
          if (s >= 19 && recRef.current?.state !== 'inactive') {
            recRef.current?.stop();
            setRecording(false);
            if (timerRef.current) window.clearInterval(timerRef.current);
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      showToast(t.ai.micError);
    }
  };

  const shareCard = () => {
    if (!card) return;
    const msg = `${card.emoji} **${card.headline}**\n${card.summary}${card.sweetQuestion ? `\n\n${card.sweetQuestion}` : ''}`;
    sendChatMessage({ type: 'text', text: msg });
    showToast(t.ai.actionSendChat);
    setActiveModal(null);
    setActiveTab('chat');
  };

  return (
    <SpringSheet onClose={() => setActiveModal(null)} maxWidthClass="max-w-md">
      <div className="flex items-center justify-between border-b theme-divider pb-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-ink">{t.halo.daySummaryTitle}</h2>
          <p className="text-[11px] text-muted">{t.halo.daySummarySub}</p>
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
        <textarea
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t.halo.daySummaryPlaceholder}
          className="glass-input w-full resize-none rounded-2xl p-3.5 text-sm"
        />

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void toggleVoice()}
            disabled={busy}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold transition ${
              recording ? 'bg-red-500 text-white' : 'glass-panel text-ink hover:border-rosefx/45'
            }`}
          >
            {recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-4 w-4 text-rosefx" />}
            <span>{recording ? `0:${String(recSec).padStart(2, '0')}` : t.halo.dayVoiceBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => void generate()}
            disabled={busy || !note.trim()}
            className="btn-aurora inline-flex flex-1 items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-semibold disabled:opacity-45"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{busy ? '…' : t.halo.dayCreateBtn}</span>
          </button>
        </div>

        {card && (
          <div className="rounded-3xl border border-rosefx/35 bg-gradient-to-br from-rosefx/15 via-violetfx/12 to-peachfx/10 p-5 text-center">
            <span className="text-4xl">{card.emoji}</span>
            <h3 className="mt-2 font-display text-xl font-semibold text-ink">{card.headline}</h3>
            <p className="mt-2 text-xs leading-relaxed text-ink/90">{card.summary}</p>
            {card.sweetQuestion && (
              <p className="mt-3 rounded-2xl bg-black/15 px-3 py-2 text-xs italic text-rosefx">
                “{card.sweetQuestion}”
              </p>
            )}
            <button
              type="button"
              onClick={shareCard}
              className="btn-aurora mt-4 inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold"
            >
              <Send className="h-3.5 w-3.5 rtl:scale-x-[-1]" />
              <span>{t.halo.sendChat}</span>
            </button>
          </div>
        )}
      </div>
    </SpringSheet>
  );
};
