import React, { useMemo, useState } from 'react';
import { CalendarDays, Check, Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { suggestEventSurprise } from '../services/gemini';
import { formatDateKey, formatGregorianDate } from '../utils/dates';
import type { RhythmCategory, RhythmEvent } from '../types';
import { RecentArchiveBar } from './RecentArchiveBar';

function daysUntilIso(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T12:00:00Z`);
  const b = Date.parse(`${toIso}T12:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

const CATEGORIES: RhythmCategory[] = ['reunion', 'trip', 'milestone', 'date', 'life'];

export const RhythmPanel: React.FC = () => {
  const { lang, user, partner, space, addRhythmEvent, editRhythmEvent, deleteRhythmEvent, sendChatMessage, showToast } =
    useLove();
  const isFa = lang === 'fa';

  const [title, setTitle] = useState('');
  const [dateIso, setDateIso] = useState(formatDateKey());
  const [category, setCategory] = useState<RhythmCategory>('reunion');
  const [note, setNote] = useState('');
  const [viewMode, setViewMode] = useState<'recent' | 'archive'>('recent');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editNote, setEditNote] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [ideas, setIdeas] = useState<Record<string, { ideas: string[]; noteTemplate: string }>>({});

  const events = space?.rhythmEvents || [];
  const today = formatDateKey();

  const { upcoming, past } = useMemo(() => {
    const up: RhythmEvent[] = [];
    const old: RhythmEvent[] = [];
    for (const ev of events) {
      if (ev.dateIso >= today) up.push(ev);
      else old.push(ev);
    }
    up.sort((a, b) => a.dateIso.localeCompare(b.dateIso));
    old.sort((a, b) => b.dateIso.localeCompare(a.dateIso));
    return { upcoming: up, past: old };
  }, [events, today]);

  if (!user || !space) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !dateIso) return;
    addRhythmEvent({
      title: title.trim(),
      dateIso,
      category,
      note: note.trim() || undefined
    });
    setTitle('');
    setNote('');
    showToast(isFa ? 'رویداد مشترک اضافه شد' : 'Shared event added');
  };

  const handleSurprise = async (ev: RhythmEvent) => {
    setBusyId(ev.id);
    try {
      const daysLeft = daysUntilIso(today, ev.dateIso);
      const res = await suggestEventSurprise(ev.title, ev.category, daysLeft, partner?.displayName || 'Partner', lang);
      setIdeas((prev) => ({ ...prev, [ev.id]: res }));
    } finally {
      setBusyId(null);
    }
  };

  const renderEvent = (ev: RhythmEvent) => {
    const daysLeft = daysUntilIso(today, ev.dateIso);
    const isPast = ev.dateIso < today;
    const isEditing = editingId === ev.id;
    const surprise = ideas[ev.id];

    return (
      <div key={ev.id} className="surface-inset rounded-2xl p-3.5">
        {isEditing ? (
          <div className="space-y-2">
            <input
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="surface-chip w-full rounded-xl px-3 py-2 text-xs text-ink outline-none"
            />
            <input
              type="date"
              value={editDate}
              onChange={(e) => setEditDate(e.target.value)}
              dir="ltr"
              className="surface-chip w-full rounded-xl px-3 py-2 text-xs text-ink outline-none"
            />
            <input
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              className="surface-chip w-full rounded-xl px-3 py-2 text-xs text-ink outline-none"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingId(null)} className="surface-chip rounded-full px-3 py-1 text-xs text-muted">
                <X className="inline h-3 w-3" /> {isFa ? 'لغو' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!editTitle.trim()) return;
                  editRhythmEvent(ev.id, {
                    title: editTitle.trim(),
                    dateIso: editDate,
                    note: editNote.trim() || undefined
                  });
                  setEditingId(null);
                }}
                className="btn-aurora rounded-full px-3 py-1 text-xs font-semibold"
              >
                <Check className="inline h-3 w-3" /> {isFa ? 'ذخیره' : 'Save'}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-semibold text-sm text-ink">{ev.title}</h4>
                  <span className="rounded-full bg-rosefx/15 px-2 py-0.5 text-[10px] font-semibold text-rosefx">
                    {isPast
                      ? isFa
                        ? 'گذشته'
                        : 'Passed'
                      : daysLeft === 0
                      ? isFa
                        ? 'امروز ✨'
                        : 'Today ✨'
                      : isFa
                      ? `${daysLeft} روز مانده`
                      : `${daysLeft}d left`}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-muted">
                  {formatGregorianDate(ev.dateIso, lang, 'full')} · {ev.category}
                </p>
                {ev.note && <p className="mt-1 text-xs text-muted">{ev.note}</p>}
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {!isPast && (
                  <button
                    type="button"
                    disabled={busyId === ev.id}
                    onClick={() => void handleSurprise(ev)}
                    className="surface-chip inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold text-violetfx"
                  >
                    <Sparkles className="h-3 w-3" />
                    {busyId === ev.id ? '…' : isFa ? 'سورپرایز' : 'AI Idea'}
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Edit"
                  onClick={() => {
                    setEditingId(ev.id);
                    setEditTitle(ev.title);
                    setEditDate(ev.dateIso);
                    setEditNote(ev.note || '');
                  }}
                  className="surface-chip flex h-7 w-7 items-center justify-center rounded-full text-muted hover:text-ink"
                >
                  <Pencil className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  aria-label="Delete"
                  onClick={() => deleteRhythmEvent(ev.id)}
                  className="surface-chip flex h-7 w-7 items-center justify-center rounded-full text-muted hover:text-rosefx"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>

            {surprise && (
              <div className="mt-2.5 space-y-1.5 rounded-xl border border-violetfx/25 bg-violetfx/5 p-3 text-xs">
                {surprise.ideas.map((idea, idx) => (
                  <p key={idx} className="text-ink/90">• {idea}</p>
                ))}
                {surprise.noteTemplate && (
                  <button
                    type="button"
                    onClick={() => {
                      sendChatMessage({ type: 'text', text: surprise.noteTemplate });
                      showToast(isFa ? 'در چت ارسال شد' : 'Sent to chat');
                    }}
                    className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-rosefx hover:underline"
                  >
                    {isFa ? 'ارسال پیام شمارش‌معکوس در چت →' : 'Send countdown note to chat →'}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  return (
    <section className="glass-panel rounded-[28px] p-5" data-testid="rhythm-calendar-panel">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-rosefx" />
          <h3 className="font-display text-lg font-semibold text-ink">
            {isFa ? 'تقویم مشترک و شمارش معکوس (میلادی)' : 'Shared Rhythm Calendar'}
          </h3>
        </div>
      </div>

      <form onSubmit={handleAdd} className="mb-4 grid gap-2 sm:grid-cols-[1.4fr_1fr_auto_auto]">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={isFa ? 'مثلاً دیدار بعدی در استانبول' : 'e.g. Next reunion in Istanbul'}
          className="surface-inset rounded-xl px-3 py-2 text-xs text-ink outline-none"
        />
        <input
          type="date"
          value={dateIso}
          onChange={(e) => setDateIso(e.target.value)}
          dir="ltr"
          className="surface-inset rounded-xl px-3 py-2 text-xs text-ink outline-none"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as RhythmCategory)}
          className="surface-inset rounded-xl px-2.5 py-2 text-xs text-ink outline-none"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <button type="submit" className="btn-aurora inline-flex items-center justify-center gap-1 rounded-xl px-4 py-2 text-xs font-semibold">
          <Plus className="h-3.5 w-3.5" />
          {isFa ? 'افزودن' : 'Add'}
        </button>
      </form>

      <RecentArchiveBar
        mode={viewMode}
        onChange={setViewMode}
        recentCount={upcoming.length}
        archivedCount={past.length}
        lang={lang}
        layoutId="rhythm-archive-pill"
        recentLabel={isFa ? 'پیش‌رو' : 'Upcoming'}
        archiveLabel={isFa ? 'گذشته' : 'Past'}
      />

      <div className="space-y-2.5">
        {(viewMode === 'recent' ? upcoming : past).map(renderEvent)}
        {(viewMode === 'recent' ? upcoming : past).length === 0 && (
          <p className="py-4 text-center text-xs text-muted">
            {viewMode === 'recent'
              ? isFa
                ? 'اولین رویداد مهم پیش‌رو را اضافه کنید.'
                : 'Add your next reunion, trip, or milestone.'
              : isFa
              ? 'رویداد گذشته‌ای ثبت نشده.'
              : 'No past events yet.'}
          </p>
        )}
      </div>
    </section>
  );
};
