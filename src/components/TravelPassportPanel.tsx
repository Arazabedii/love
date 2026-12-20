import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Compass, Globe, Pencil, Plane, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { generateTripItinerary } from '../services/gemini';
import { formatDateKey, formatGregorianDate } from '../utils/dates';
import type { PassportStamp } from '../types';
import { groupByGregorianDate, partitionByRecent7Days, RecentArchiveBar } from './RecentArchiveBar';

export const TravelPassportPanel: React.FC = () => {
  const {
    lang,
    user,
    partner,
    space,
    addPassportStamp,
    editPassportStamp,
    deletePassportStamp,
    showToast
  } = useLove();

  const isFa = lang === 'fa';
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [dateIso, setDateIso] = useState(formatDateKey());
  const [status, setStatus] = useState<'visited' | 'dream'>('dream');
  const [note, setNote] = useState('');
  const [viewMode, setViewMode] = useState<'recent' | 'archive'>('recent');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCity, setEditCity] = useState('');
  const [editCountry, setEditCountry] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editDate, setEditDate] = useState('');
  const [planBusyId, setPlanBusyId] = useState<string | null>(null);
  const [plans, setPlans] = useState<
    Record<string, { headline: string; days: Array<{ day: string; plan: string }>; foodTip: string }>
  >({});

  const stamps = space?.passportStamps || [];
  const { recent, archived } = useMemo(
    () => partitionByRecent7Days(stamps, (s) => s.createdAt),
    [stamps]
  );
  const archivedGroups = useMemo(
    () => groupByGregorianDate(archived, (s) => s.createdAt, lang),
    [archived, lang]
  );

  if (!user || !space) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!city.trim()) return;
    addPassportStamp({
      city: city.trim(),
      country: country.trim(),
      dateIso,
      status,
      note: note.trim() || undefined
    });
    setCity('');
    setCountry('');
    setNote('');
    showToast(isFa ? 'مهر سفر ثبت شد ✈️' : 'Passport stamp added ✈️');
  };

  const handlePlan = async (stamp: PassportStamp) => {
    setPlanBusyId(stamp.id);
    try {
      const coupleNames = `${user.displayName} & ${partner?.displayName || 'Partner'}`;
      const res = await generateTripItinerary(stamp.city, stamp.country, coupleNames, lang);
      setPlans((prev) => ({ ...prev, [stamp.id]: res }));
    } finally {
      setPlanBusyId(null);
    }
  };

  const renderCard = (s: PassportStamp) => {
    const isEditing = editingId === s.id;
    const plan = plans[s.id];

    return (
      <motion.div
        key={s.id}
        layout
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel rounded-3xl p-4"
      >
        {isEditing ? (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <input
                value={editCity}
                onChange={(e) => setEditCity(e.target.value)}
                className="surface-inset rounded-xl px-3 py-2 text-xs text-ink outline-none"
                placeholder={isFa ? 'شهر' : 'City'}
              />
              <input
                value={editCountry}
                onChange={(e) => setEditCountry(e.target.value)}
                className="surface-inset rounded-xl px-3 py-2 text-xs text-ink outline-none"
                placeholder={isFa ? 'کشور' : 'Country'}
              />
            </div>
            <input
              type="date"
              value={editDate}
              onChange={(e) => setEditDate(e.target.value)}
              dir="ltr"
              className="surface-inset w-full rounded-xl px-3 py-2 text-xs text-ink outline-none"
            />
            <textarea
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              rows={2}
              className="surface-inset w-full rounded-xl px-3 py-2 text-xs text-ink outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="surface-chip inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs text-muted"
              >
                <X className="h-3 w-3" /> {isFa ? 'لغو' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!editCity.trim()) return;
                  editPassportStamp(s.id, {
                    city: editCity.trim(),
                    country: editCountry.trim(),
                    dateIso: editDate,
                    note: editNote.trim() || undefined
                  });
                  setEditingId(null);
                }}
                className="btn-aurora inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold"
              >
                <Check className="h-3 w-3" /> {isFa ? 'ذخیره' : 'Save'}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-dashed ${
                    s.status === 'visited'
                      ? 'border-mintfx/60 bg-mintfx/10 text-mintfx'
                      : 'border-rosefx/60 bg-rosefx/10 text-rosefx'
                  }`}
                >
                  {s.status === 'visited' ? <Compass className="h-5 w-5" /> : <Plane className="h-5 w-5" />}
                </div>
                <div>
                  <h4 className="font-display text-lg font-semibold text-ink">
                    {s.city}
                    {s.country ? `, ${s.country}` : ''}
                  </h4>
                  <p className="text-[11px] text-muted">
                    {s.status === 'visited'
                      ? isFa
                        ? 'رفته‌ایم ✓'
                        : 'Visited ✓'
                      : isFa
                      ? 'آرزوی سفر بعدی'
                      : 'Dream Destination'}{' '}
                    · {s.dateIso ? formatGregorianDate(s.dateIso, lang, 'short') : formatGregorianDate(s.createdAt, lang, 'short')}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => editPassportStamp(s.id, { status: s.status === 'visited' ? 'dream' : 'visited' })}
                  className="surface-chip rounded-full px-2.5 py-1 text-[10px] font-semibold text-ink hover:border-mintfx/45"
                >
                  {s.status === 'visited' ? (isFa ? 'رویایی' : 'Dream') : isFa ? 'رفتیم' : 'Visited'}
                </button>
                <button
                  type="button"
                  aria-label="Edit"
                  onClick={() => {
                    setEditingId(s.id);
                    setEditCity(s.city);
                    setEditCountry(s.country);
                    setEditDate(s.dateIso || formatDateKey());
                    setEditNote(s.note || '');
                  }}
                  className="surface-chip flex h-7 w-7 items-center justify-center rounded-full text-muted hover:text-ink"
                >
                  <Pencil className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  aria-label="Delete"
                  onClick={() => deletePassportStamp(s.id)}
                  className="surface-chip flex h-7 w-7 items-center justify-center rounded-full text-muted hover:text-rosefx"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>

            {s.note && <p className="mt-2 text-xs leading-relaxed text-muted">{s.note}</p>}

            <div className="mt-3 flex justify-end">
              <button
                type="button"
                disabled={planBusyId === s.id}
                onClick={() => void handlePlan(s)}
                className="surface-chip inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold text-violetfx hover:border-violetfx/45"
              >
                <Sparkles className="h-3 w-3" />
                {planBusyId === s.id
                  ? isFa
                    ? 'در حال برنامه‌ریزی…'
                    : 'Planning…'
                  : isFa
                  ? 'برنامه ۳ روزه با AI'
                  : 'AI 3-Day Trip Plan'}
              </button>
            </div>

            {plan && (
              <div className="surface-inset mt-3 space-y-2 rounded-2xl p-3.5 text-xs">
                <p className="font-semibold text-ink">{plan.headline}</p>
                {plan.days.map((d) => (
                  <p key={d.day} className="leading-relaxed text-muted">
                    <span className="font-semibold text-rosefx">{d.day}:</span> {d.plan}
                  </p>
                ))}
                {plan.foodTip && (
                  <p className="border-t border-line pt-2 text-[11px] text-ink/85">🍽 {plan.foodTip}</p>
                )}
              </div>
            )}
          </>
        )}
      </motion.div>
    );
  };

  return (
    <div className="space-y-4" data-testid="travel-passport-panel">
      <form onSubmit={handleAdd} className="glass-panel rounded-3xl p-4">
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-ink">
          <Globe className="h-4 w-4 text-rosefx" />
          {isFa ? 'پاسپورت سفر دونفره Halo' : 'Halo Couple Travel Passport'}
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder={isFa ? 'شهر (مثلاً رم)' : 'City (e.g. Rome)'}
            className="surface-inset rounded-xl px-3 py-2 text-xs text-ink outline-none"
          />
          <input
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            placeholder={isFa ? 'کشور' : 'Country'}
            className="surface-inset rounded-xl px-3 py-2 text-xs text-ink outline-none"
          />
          <input
            type="date"
            value={dateIso}
            onChange={(e) => setDateIso(e.target.value)}
            dir="ltr"
            className="surface-inset rounded-xl px-3 py-2 text-xs text-ink outline-none"
          />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={isFa ? 'یادداشت کوتاه یا رؤیای سفر…' : 'Short note or travel wish…'}
            className="surface-inset min-w-0 flex-1 rounded-xl px-3 py-2 text-xs text-ink outline-none"
          />
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as 'visited' | 'dream')}
            className="surface-inset rounded-xl px-3 py-2 text-xs text-ink outline-none"
          >
            <option value="dream">{isFa ? 'آرزو' : 'Dream'}</option>
            <option value="visited">{isFa ? 'رفته‌ایم' : 'Visited'}</option>
          </select>
          <button
            type="submit"
            className="btn-aurora inline-flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-semibold"
          >
            <Plus className="h-3.5 w-3.5" />
            {isFa ? 'ثبت مهر' : 'Add Stamp'}
          </button>
        </div>
      </form>

      <RecentArchiveBar
        mode={viewMode}
        onChange={setViewMode}
        recentCount={recent.length}
        archivedCount={archived.length}
        lang={lang}
        layoutId="passport-archive-pill"
      />

      {viewMode === 'recent' ? (
        <div className="grid gap-3 md:grid-cols-2">
          {recent.length > 0 ? (
            recent.map(renderCard)
          ) : (
            <p className="col-span-full py-6 text-center text-xs text-muted">
              {isFa ? 'هنوز مهر سفری در ۷ روز اخیر ثبت نشده.' : 'No passport stamps in the last 7 days yet.'}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {archivedGroups.map((g) => (
            <div key={g.dateKey}>
              <p className="mb-2 text-[11px] font-semibold text-muted">{g.label}</p>
              <div className="grid gap-3 md:grid-cols-2">{g.items.map(renderCard)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
