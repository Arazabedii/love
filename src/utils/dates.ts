import type { Lang } from '../types';

/**
 * Strictly Gregorian (میلادی) date formatting across ALL 4 languages,
 * including Persian (fa-IR-u-ca-gregory-nu-latn) — never Jalali/Solar Hijri.
 */
function toGregorianLocale(lang: Lang): string {
  switch (lang) {
    case 'fa':
      return 'fa-IR-u-ca-gregory-nu-latn';
    case 'it':
      return 'it-IT-u-ca-gregory';
    case 'tr':
      return 'tr-TR-u-ca-gregory';
    default:
      return 'en-US-u-ca-gregory';
  }
}

function normalizeDateInput(input: number | string | Date): Date {
  if (input instanceof Date) return input;
  if (typeof input === 'string') {
    const isoPrefix = input.match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoPrefix) {
      return new Date(`${isoPrefix[1]}T12:00:00Z`);
    }
  }
  return new Date(input);
}

export function formatGregorianDate(
  input: number | string | Date,
  lang: Lang,
  style: 'short' | 'medium' | 'full' | 'monthYear' = 'medium'
): string {
  const date = normalizeDateInput(input);
  if (Number.isNaN(date.getTime())) return String(input);

  const opts: Intl.DateTimeFormatOptions =
    style === 'short'
      ? { month: 'short', day: 'numeric', calendar: 'gregory' }
      : style === 'full'
      ? { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric', calendar: 'gregory' }
      : style === 'monthYear'
      ? { month: 'long', year: 'numeric', calendar: 'gregory' }
      : { month: 'short', day: 'numeric', year: 'numeric', calendar: 'gregory' };

  return new Intl.DateTimeFormat(toGregorianLocale(lang), opts).format(date);
}

export function formatGregorianTime(input: number | string | Date): string {
  const date = normalizeDateInput(input);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(date);
}

export function formatDateKey(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysBetween(isoStart: string): number {
  const start = normalizeDateInput(isoStart).getTime();
  if (Number.isNaN(start)) return 1;
  return Math.max(1, Math.floor((Date.now() - start) / 86_400_000));
}

export function relationshipBreakdown(isoStart: string): {
  years: number;
  months: number;
  days: number;
  totalDays: number;
  hours: number;
} {
  const start = normalizeDateInput(isoStart);
  const now = new Date();
  if (Number.isNaN(start.getTime()) || start.getTime() > now.getTime()) {
    return { years: 0, months: 0, days: 1, totalDays: 1, hours: 0 };
  }
  const diffMs = Math.max(0, now.getTime() - start.getTime());
  const totalDays = Math.max(1, Math.floor(diffMs / 86_400_000));
  const hours = Math.floor((diffMs % 86_400_000) / 3_600_000);

  let years = now.getUTCFullYear() - start.getUTCFullYear();
  let months = now.getUTCMonth() - start.getUTCMonth();
  let days = now.getUTCDate() - start.getUTCDate();
  if (days < 0) {
    months -= 1;
    const prevMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
    days += prevMonth.getUTCDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return { years: Math.max(0, years), months: Math.max(0, months), days: Math.max(0, days), totalDays, hours };
}

export function daysUntilNextBirthday(isoBirthday?: string): number | null {
  if (!isoBirthday) return null;
  const match = isoBirthday.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const m = Number(match[2]) - 1;
  const d = Number(match[3]);
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  let target = Date.UTC(now.getUTCFullYear(), m, d);
  if (target < todayUtc) {
    target = Date.UTC(now.getUTCFullYear() + 1, m, d);
  }
  return Math.round((target - todayUtc) / 86_400_000);
}

export function isoDaysFromNow(offsetDays: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return formatDateKey(d);
}
