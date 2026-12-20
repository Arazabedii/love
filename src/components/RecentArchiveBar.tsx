import React from 'react';
import { motion } from 'framer-motion';
import { Archive, Clock } from 'lucide-react';
import { formatDateKey, formatGregorianDate } from '../utils/dates';
import type { Lang } from '../types';

export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function partitionByRecent7Days<T>(
  items: T[],
  getTs: (item: T) => number
): { recent: T[]; archived: T[] } {
  const cutoff = Date.now() - SEVEN_DAYS_MS;
  const recent: T[] = [];
  const archived: T[] = [];
  for (const item of items) {
    const ts = getTs(item);
    if (!ts || ts >= cutoff) recent.push(item);
    else archived.push(item);
  }
  return { recent, archived };
}

export function groupByGregorianDate<T>(
  items: T[],
  getTs: (item: T) => number,
  lang: Lang
): Array<{ dateKey: string; label: string; items: T[] }> {
  const map = new Map<string, { label: string; items: T[]; maxTs: number }>();
  for (const item of items) {
    const ts = getTs(item) || Date.now();
    const key = formatDateKey(new Date(ts));
    const existing = map.get(key);
    if (existing) {
      existing.items.push(item);
      if (ts > existing.maxTs) existing.maxTs = ts;
    } else {
      map.set(key, {
        label: formatGregorianDate(ts, lang, 'full'),
        items: [item],
        maxTs: ts
      });
    }
  }
  return Array.from(map.entries())
    .sort((a, b) => b[1].maxTs - a[1].maxTs)
    .map(([dateKey, group]) => ({
      dateKey,
      label: group.label,
      items: group.items
    }));
}

interface RecentArchiveBarProps {
  mode: 'recent' | 'archive';
  onChange: (mode: 'recent' | 'archive') => void;
  recentCount: number;
  archivedCount: number;
  lang: Lang;
  layoutId?: string;
  recentLabel?: string;
  archiveLabel?: string;
}

const DEFAULT_LABELS: Record<Lang, { recent: string; archive: string }> = {
  en: { recent: 'Recent · 7d', archive: 'Archive' },
  fa: { recent: '۷ روز اخیر', archive: 'آرشیو' },
  it: { recent: 'Ultimi 7g', archive: 'Archivio' },
  tr: { recent: 'Son 7g', archive: 'Arşiv' }
};

export const RecentArchiveBar: React.FC<RecentArchiveBarProps> = ({
  mode,
  onChange,
  recentCount,
  archivedCount,
  lang,
  layoutId = 'recent-archive-pill',
  recentLabel,
  archiveLabel
}) => {
  if (archivedCount === 0 && mode === 'recent') return null;
  const labels = DEFAULT_LABELS[lang] || DEFAULT_LABELS.en;
  const rText = recentLabel || labels.recent;
  const aText = archiveLabel || labels.archive;

  return (
    <div className="mb-3 flex items-center justify-end">
      <div className="surface-inset inline-flex items-center gap-0.5 rounded-full p-0.5 text-[11px] font-semibold backdrop-blur-md">
        <button
          type="button"
          data-testid={`${layoutId}-recent`}
          onClick={() => onChange('recent')}
          className={`relative inline-flex items-center gap-1 rounded-full px-3 py-1.5 transition ${
            mode === 'recent' ? 'text-white' : 'text-muted hover:text-ink'
          }`}
        >
          {mode === 'recent' && (
            <motion.span
              layoutId={layoutId}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              className="absolute inset-0 rounded-full bg-gradient-to-r from-rosefx to-violetfx shadow-glow"
            />
          )}
          <Clock className="relative z-10 h-3 w-3" />
          <span className="relative z-10">{rText}</span>
          <span className="relative z-10 opacity-85">({recentCount})</span>
        </button>

        <button
          type="button"
          data-testid={`${layoutId}-archive`}
          onClick={() => onChange('archive')}
          className={`relative inline-flex items-center gap-1 rounded-full px-3 py-1.5 transition ${
            mode === 'archive' ? 'text-white' : 'text-muted hover:text-ink'
          }`}
        >
          {mode === 'archive' && (
            <motion.span
              layoutId={layoutId}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              className="absolute inset-0 rounded-full bg-gradient-to-r from-rosefx to-violetfx shadow-glow"
            />
          )}
          <Archive className="relative z-10 h-3 w-3" />
          <span className="relative z-10">{aText}</span>
          <span className="relative z-10 opacity-85">({archivedCount})</span>
        </button>
      </div>
    </div>
  );
};
