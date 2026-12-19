import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Camera, Send, Trash2, Undo2, X } from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { playDropShutter } from '../services/audio';
import { saveLiveCanvas, subscribeLiveCanvas } from '../services/firebase';
import type { CanvasStroke } from '../types';
import { SPATIAL_EASE } from './GlassUI';
import { emitSpark } from './MotionPrimitives';

const INK_COLORS = [
  '#f472b6', // Rose
  '#a78bfa', // Violet
  '#f5c16c', // Halo Gold
  '#34d399', // Mint
  '#fb7185', // Coral
  '#ffffff'  // Pure Light
];

export const HaloCanvasModal: React.FC = () => {
  const {
    t,
    user,
    space,
    sendChatMessage,
    dropInstantPhoto,
    setActiveModal,
    setActiveTab,
    showToast
  } = useLove();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [strokes, setStrokes] = useState<CanvasStroke[]>([]);
  const [color, setColor] = useState(INK_COLORS[0]);
  const [brushWidth, setBrushWidth] = useState(4);
  const [busy, setBusy] = useState(false);

  const drawingRef = useRef(false);
  const currentStrokeRef = useRef<CanvasStroke | null>(null);
  const strokesRef = useRef<CanvasStroke[]>([]);
  const skipNextRemoteRef = useRef(false);

  useEffect(() => {
    strokesRef.current = strokes;
  }, [strokes]);

  // Subscribe to real-time collaborative strokes in spaces/{spaceId}/live/canvas
  useEffect(() => {
    if (!space) return;
    return subscribeLiveCanvas(space.config.spaceId, (remote) => {
      if (drawingRef.current || skipNextRemoteRef.current) {
        skipNextRemoteRef.current = false;
        return;
      }
      setStrokes(remote);
    });
  }, [space]);

  const redraw = (list: CanvasStroke[], live?: CanvasStroke | null) => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const w = c.width;
    const h = c.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle dark velvet backing for crisp glowing strokes
    ctx.fillStyle = '#0f1018';
    ctx.fillRect(0, 0, w, h);

    const all = live ? [...list, live] : list;
    for (const s of all) {
      if (s.points.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width * (w / 380);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = s.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(s.points[0] * w, s.points[1] * h);
      for (let i = 2; i < s.points.length; i += 2) {
        const px = s.points[i - 2] * w;
        const py = s.points[i - 1] * h;
        const x = s.points[i] * w;
        const y = s.points[i + 1] * h;
        const mx = (px + x) / 2;
        const my = (py + y) / 2;
        ctx.quadraticCurveTo(px, py, mx, my);
      }
      ctx.lineTo(s.points[s.points.length - 2] * w, s.points[s.points.length - 1] * h);
      ctx.stroke();
      ctx.restore();
    }
  };

  useEffect(() => {
    redraw(strokes, currentStrokeRef.current);
  }, [strokes]);

  const getNormPoint = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
    const y = Math.max(0, Math.min(1, (e.clientY - r.top) / Math.max(1, r.height)));
    return [Number(x.toFixed(4)), Number(y.toFixed(4))];
  };

  const persist = (next: CanvasStroke[]) => {
    if (!space || !user) return;
    skipNextRemoteRef.current = true;
    void saveLiveCanvas(space.config.spaceId, user.uid, next.slice(-120));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const [x, y] = getNormPoint(e);
    currentStrokeRef.current = { color, width: brushWidth, points: [x, y, x, y] };
    redraw(strokesRef.current, currentStrokeRef.current);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !currentStrokeRef.current) return;
    const [x, y] = getNormPoint(e);
    const pts = currentStrokeRef.current.points;
    // Cap points per stroke to stay lightweight in Firestore
    if (pts.length > 260) return;
    const lx = pts[pts.length - 2];
    const ly = pts[pts.length - 1];
    if (Math.hypot(x - lx, y - ly) < 0.008) return;
    pts.push(x, y);
    redraw(strokesRef.current, currentStrokeRef.current);
  };

  const handlePointerUp = () => {
    if (!drawingRef.current || !currentStrokeRef.current) return;
    drawingRef.current = false;
    const finished = currentStrokeRef.current;
    currentStrokeRef.current = null;
    const next = [...strokesRef.current, finished].slice(-120);
    setStrokes(next);
    persist(next);
  };

  const handleUndo = () => {
    const next = strokes.slice(0, -1);
    setStrokes(next);
    persist(next);
  };

  const handleClear = () => {
    setStrokes([]);
    persist([]);
  };

  const exportCanvasDataUrl = (): string | null => {
    const c = canvasRef.current;
    if (!c) return null;
    return c.toDataURL('image/webp', 0.85);
  };

  const handleSendToChat = () => {
    const url = exportCanvasDataUrl();
    if (!url || strokes.length === 0) return;
    setBusy(true);
    try {
      sendChatMessage({
        type: 'photo',
        mediaUrl: url,
        text: t.halo.canvasTitle
      });
      playDropShutter();
      emitSpark();
      setActiveModal(null);
      setActiveTab('chat');
    } finally {
      setBusy(false);
    }
  };

  const handleSetDrop = async () => {
    const url = exportCanvasDataUrl();
    if (!url || strokes.length === 0) return;
    setBusy(true);
    try {
      await dropInstantPhoto(url, t.halo.canvasTitle);
      showToast(t.halo.droppedToast);
      emitSpark();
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
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16 }}
        transition={{ duration: 0.3, ease: SPATIAL_EASE }}
        onClick={(e) => e.stopPropagation()}
        className="glass-strong w-full max-w-lg rounded-t-[32px] p-5 sm:rounded-[32px]"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-semibold text-ink">{t.halo.canvasTitle}</h2>
            <p className="text-[11px] text-muted">{t.halo.canvasSub}</p>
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

        {/* High-DPI Luminous Drawing Pad */}
        <div className="overflow-hidden rounded-3xl border border-white/15 shadow-card">
          <canvas
            ref={canvasRef}
            width={760}
            height={520}
            data-testid="halo-canvas-pad"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ touchAction: 'none' }}
            className="block aspect-[76/52] w-full cursor-crosshair bg-[#0f1018]"
          />
        </div>

        {/* Color & Tool Strip */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {INK_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setColor(hex)}
                aria-label={hex}
                className={`h-6 w-6 rounded-full transition ${
                  color === hex ? 'scale-110 ring-2 ring-rosefx ring-offset-2 ring-offset-surface' : 'opacity-80 hover:opacity-100'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setBrushWidth((w) => (w === 4 ? 8 : 4))}
              className="surface-chip flex h-8 items-center gap-1 rounded-full px-3 text-[11px] font-semibold text-ink"
            >
              <span
                className="rounded-full bg-current"
                style={{ width: brushWidth + 2, height: brushWidth + 2 }}
              />
            </button>
            <button
              type="button"
              onClick={handleUndo}
              disabled={strokes.length === 0}
              aria-label={t.halo.undo}
              className="surface-chip flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-ink disabled:opacity-40"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleClear}
              disabled={strokes.length === 0}
              aria-label={t.halo.clear}
              className="surface-chip flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-rosefx disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleSetDrop()}
            disabled={strokes.length === 0 || busy}
            className="surface-chip inline-flex flex-1 items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-semibold text-ink hover:border-rosefx/45 disabled:opacity-40"
          >
            <Camera className="h-3.5 w-3.5 text-rosefx" />
            <span>{t.halo.setDrop}</span>
          </button>
          <button
            type="button"
            onClick={handleSendToChat}
            disabled={strokes.length === 0 || busy}
            className="btn-aurora inline-flex flex-1 items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-semibold disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5 rtl:scale-x-[-1]" />
            <span>{t.halo.sendChat}</span>
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};
