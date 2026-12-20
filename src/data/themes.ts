import type { Lang, SceneModelKey, ThemeMode } from '../types';

export interface ThemeMeta {
  id: ThemeMode;
  isLight: boolean;
  metaColor: string;
  swatches: [string, string, string];
  labels: Record<Lang, string>;
  accentPrimary: string;
  accentSecondary: string;
  gemA: string;
  gemB: string;
}

export const THEME_LIST: ThemeMeta[] = [
  {
    id: 'aurora',
    isLight: false,
    metaColor: '#0A0A0F',
    swatches: ['#0A0A0F', '#E86A8D', '#8A6BE8'],
    labels: { en: 'Obsidian Rose', fa: 'ابسیدین رز', it: 'Ossidiana Rosa', tr: 'Obsidyen Gül' },
    accentPrimary: '#e86a8d',
    accentSecondary: '#8a6be8',
    gemA: '#f4a2b8',
    gemB: '#e6b980'
  },
  {
    id: 'pearl',
    isLight: true,
    metaColor: '#F6F3F0',
    swatches: ['#F6F3F0', '#D94873', '#7451D8'],
    labels: { en: 'Silk Alabaster', fa: 'ابریشم روشن', it: 'Alabastro', tr: 'İpek Beyaz' },
    accentPrimary: '#be185d',
    accentSecondary: '#7451d8',
    gemA: '#f472b6',
    gemB: '#cc8634'
  },
  {
    id: 'sapphire',
    isLight: false,
    metaColor: '#070D19',
    swatches: ['#070D19', '#4F9CF9', '#A78BFA'],
    labels: { en: 'Midnight Sapphire', fa: 'یاقوت شبانه', it: 'Zaffiro Notte', tr: 'Gece Safiri' },
    accentPrimary: '#4f9cf9',
    accentSecondary: '#a78bfa',
    gemA: '#7dd3fc',
    gemB: '#e2c5ff'
  },
  {
    id: 'emerald',
    isLight: false,
    metaColor: '#06120E',
    swatches: ['#06120E', '#34D399', '#E6B980'],
    labels: { en: 'Velvet Emerald', fa: 'زمرد مخملی', it: 'Smeraldo', tr: 'Kadife Zümrüt' },
    accentPrimary: '#34d399',
    accentSecondary: '#e6b980',
    gemA: '#6ee7b7',
    gemB: '#fde68a'
  },
  {
    id: 'sunset',
    isLight: true,
    metaColor: '#FDF4EC',
    swatches: ['#FDF4EC', '#E06D44', '#D94873'],
    labels: { en: 'Amalfi Sunset', fa: 'غروب آمالفی', it: 'Tramonto Amalfi', tr: 'Amalfi Günbatımı' },
    accentPrimary: '#c2410c',
    accentSecondary: '#d94873',
    gemA: '#fb923c',
    gemB: '#f472b6'
  },
  {
    id: 'sakura',
    isLight: true,
    metaColor: '#FCF2F6',
    swatches: ['#FCF2F6', '#DF5B8C', '#9D6BE8'],
    labels: { en: 'Sakura Mist', fa: 'شکوفه ساکورا', it: 'Nebbia Sakura', tr: 'Sakura Esintisi' },
    accentPrimary: '#db2777',
    accentSecondary: '#9333ea',
    gemA: '#f9a8d4',
    gemB: '#c4b5fd'
  },
  {
    id: 'champagne',
    isLight: true,
    metaColor: '#FAF5EE',
    swatches: ['#FAF5EE', '#C48B5A', '#A67C52'],
    labels: { en: 'Champagne Cream', fa: 'کرم شامپاینی', it: 'Crema Champagne', tr: 'Şampanya Krem' },
    accentPrimary: '#b57b4a',
    accentSecondary: '#8f6948',
    gemA: '#f2d3b3',
    gemB: '#d9a97c'
  },
  {
    id: 'cashmere',
    isLight: true,
    metaColor: '#EFE6DA',
    swatches: ['#EFE6DA', '#B56B45', '#8D6E63'],
    labels: { en: 'Warm Cashmere', fa: 'کشمیر گرم', it: 'Cashmere Caldo', tr: 'Sıcak Kaşmir' },
    accentPrimary: '#a65d38',
    accentSecondary: '#7c5d52',
    gemA: '#e8bfa6',
    gemB: '#c9a693'
  },
  {
    id: 'espresso',
    isLight: false,
    metaColor: '#130E0B',
    swatches: ['#130E0B', '#E2A45A', '#D47D6A'],
    labels: { en: 'Roasted Espresso', fa: 'اسپرسو کهربایی', it: 'Espresso Ambra', tr: 'Kavrulmuş Espresso' },
    accentPrimary: '#e2a45a',
    accentSecondary: '#d47d6a',
    gemA: '#f5cfa0',
    gemB: '#ebb1a2'
  }
];

export const SCENE_MODELS: { id: SceneModelKey; labels: Record<Lang, string> }[] = [
  { id: 'crystal', labels: { en: 'Crystal', fa: 'کریستال', it: 'Cristallo', tr: 'Kristal' } },
  { id: 'heart', labels: { en: 'Heart', fa: 'قلب', it: 'Cuore', tr: 'Kalp' } },
  { id: 'galaxy', labels: { en: 'Galaxy', fa: 'کهکشان', it: 'Galassia', tr: 'Galaksi' } },
  { id: 'planet', labels: { en: 'Saturn', fa: 'زحل', it: 'Saturno', tr: 'Satürn' } },
  { id: 'lotus', labels: { en: 'Lotus', fa: 'لوتوس', it: 'Loto', tr: 'Lotus' } },
  { id: 'prism', labels: { en: 'Infinity', fa: 'بی‌نهایت', it: 'Infinito', tr: 'Sonsuz' } },
  { id: 'sanctuary', labels: { en: 'Sanctuary', fa: 'باغ ما', it: 'Santuario', tr: 'Bahçemiz' } }
];

export const VALID_SCENE_MODELS: SceneModelKey[] = SCENE_MODELS.map((m) => m.id);

export const VALID_THEMES: ThemeMode[] = THEME_LIST.map((t) => t.id);

export function getThemeMeta(mode: ThemeMode): ThemeMeta {
  return THEME_LIST.find((t) => t.id === mode) || THEME_LIST[0];
}

export function isLightTheme(mode: ThemeMode): boolean {
  return getThemeMeta(mode).isLight;
}
