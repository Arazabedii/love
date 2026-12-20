import React, { useMemo } from 'react';
import { Pause, Play } from 'lucide-react';

const BAR_COUNT = 26;

function seedBars(seed: string): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < BAR_COUNT; i++) {
    h = Math.imul(h ^ (i * 31 + 17), 16777619);
    const n = ((h >>> 0) % 1000) / 1000;
    const envelope = Math.sin((i / (BAR_COUNT - 1)) * Math.PI);
    bars.push(0.24 + (0.3 + envelope * 0.46) * (0.45 + 0.55 * n));
  }
  return bars;
}

export const VoiceWaveformPlayer: React.FC<{
  id: string;
  playing: boolean;
  progress: number; // 0..1
  durationSec: number;
  mine?: boolean;
  onTogglePlay: () => void;
  onSeek: (ratio: number) => void;
}> = ({ id, playing, progress, durationSec, mine = false, onTogglePlay, onSeek }) => {
  const bars = useMemo(() => seedBars(id), [id]);
  const safeDur = Math.max(1, Math.round(durationSec || 5));

  const handleTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(ratio);
  };

  return (
    <div className="flex items-center gap-2.5 py-1">
      <button
        type="button"
        onClick={onTogglePlay}
        aria-label={playing ? 'Pause voice message' : 'Play voice message'}
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${
          mine ? 'bg-white/25 text-white hover:bg-white/35' : 'bg-rosefx/20 text-rosefx hover:bg-rosefx/30'
        }`}
      >
        {playing ? <Pause className="h-4 w-4" /> : <Play className="ms-0.5 h-4 w-4" />}
      </button>

      <div
        role="slider"
        aria-valuemin={0}
        aria-valuemax={safeDur}
        aria-valuenow={Math.round(progress * safeDur)}
        tabIndex={0}
        onClick={handleTrackClick}
        className="flex h-7 flex-1 cursor-pointer items-center gap-[2.5px] min-w-[116px]"
      >
        {bars.map((amp, i) => {
          const ratio = i / BAR_COUNT;
          const active = ratio <= progress;
          return (
            <span
              key={i}
              className={`w-[3px] rounded-full transition-all duration-150 ${
                mine
                  ? active
                    ? 'bg-white'
                    : 'bg-white/35'
                  : active
                  ? 'bg-rosefx'
                  : 'bg-ink/25'
              } ${playing && Math.abs(ratio - progress) < 0.08 ? 'scale-y-110' : ''}`}
              style={{ height: `${Math.round(amp * 100)}%` }}
            />
          );
        })}
      </div>

      <span className="w-9 shrink-0 text-end font-mono text-[10px] tabular-nums opacity-80">
        {Math.floor(safeDur / 60)}:{String(safeDur % 60).padStart(2, '0')}
      </span>
    </div>
  );
};
