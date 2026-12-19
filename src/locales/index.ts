import type { Lang } from '../types';
import en, { type LocaleDict } from './en';
import fa from './fa';
import it from './it';
import tr from './tr';

export const LOCALES: Record<Lang, LocaleDict> = { en, fa, it, tr };

export const LANG_ORDER: Lang[] = ['en', 'fa', 'it', 'tr'];

export const LANG_META: Record<Lang, { label: string; dir: 'ltr' | 'rtl'; name: string }> = {
  en: { label: 'EN', dir: 'ltr', name: 'English' },
  fa: { label: 'FA', dir: 'rtl', name: 'فارسی' },
  it: { label: 'IT', dir: 'ltr', name: 'Italiano' },
  tr: { label: 'TR', dir: 'ltr', name: 'Türkçe' }
};

export function fmt(template: string, vars: Record<string, string | number>): string {
  return Object.entries(vars).reduce(
    (acc, [key, value]) => acc.replace(new RegExp(`\\{${key}\\}`, 'g'), String(value)),
    template
  );
}
