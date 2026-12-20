import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Flower2,
  Gem,
  Globe,
  Heart,
  Infinity as InfinityIcon,
  Orbit,
  Palette,
  Trees
} from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { SCENE_MODELS, THEME_LIST } from '../data/themes';
import { LANG_META, LANG_ORDER } from '../locales';
import type { Lang, SceneModelKey } from '../types';

const GLASS_LABELS: Record<Lang, { heading: string; liquid: string; frosted: string }> = {
  en: { heading: 'Glass Style', liquid: 'Liquid Glass', frosted: 'Frosted' },
  fa: { heading: 'حالت شیشه‌ای', liquid: 'شیشه‌ای مایع', frosted: 'مات کلاسیک' },
  it: { heading: 'Stile vetro', liquid: 'Vetro liquido', frosted: 'Satinato' },
  tr: { heading: 'Cam stili', liquid: 'Sıvı cam', frosted: 'Buzlu cam' }
};

function readGlassMode(): 'liquid' | 'frosted' {
  try {
    return localStorage.getItem('halo_glass_mode') === 'frosted' ? 'frosted' : 'liquid';
  } catch {
    return 'liquid';
  }
}
import { SPATIAL_EASE } from './GlassUI';
import { emitSpark } from './MotionPrimitives';

const SCENE_ICONS: Record<SceneModelKey, React.ComponentType<{ className?: string }>> = {
  crystal: Gem,
  heart: Heart,
  galaxy: Orbit,
  planet: Globe,
  lotus: Flower2,
  prism: InfinityIcon,
  sanctuary: Trees
};

interface ThemeLangControlsProps {
  compact?: boolean;
  showLabels?: boolean;
  showScene?: boolean;
  align?: 'start' | 'end';
}

/**
 * Always-visible unified TopBar Controls: Language + 9-Theme Palette + 6-Model 3D Sculpture.
 * Keeps every global preference in one clean row across mobile (360px+) & desktop.
 */
export const ThemeLangControls: React.FC<ThemeLangControlsProps> = ({
  compact = false,
  showLabels = false,
  showScene = true,
  align = 'end'
}) => {
  const { lang, setLang, theme, setTheme, sceneModel, setSceneModel, t } = useLove();
  const [openMenu, setOpenMenu] = useState<'lang' | 'theme' | 'scene' | null>(null);
  const [glassMode, setGlassMode] = useState<'liquid' | 'frosted'>(() => readGlassMode());
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    document.documentElement.dataset.glass = glassMode;
    try {
      localStorage.setItem('halo_glass_mode', glassMode);
    } catch {
      // ignore storage quota errors
    }
  }, [glassMode]);

  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu]);

  const currentTheme = THEME_LIST.find((item) => item.id === theme) || THEME_LIST[0];
  const ActiveSceneIcon = SCENE_ICONS[sceneModel] || Gem;
  const popoverPos = align === 'start' ? 'start-0' : 'end-0';

  return (
    <div ref={rootRef} className="relative flex shrink-0 items-center gap-1.5">
      {/* Language Switcher */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpenMenu((m) => (m === 'lang' ? null : 'lang'))}
          aria-label={t.modals.language}
          aria-expanded={openMenu === 'lang'}
          data-testid="lang-switcher-btn"
          className={`surface-chip inline-flex items-center gap-1 rounded-full text-ink transition hover:border-rosefx/45 ${
            compact ? 'h-8 px-2 text-[11px] font-semibold' : 'h-9 px-2.5 text-xs font-semibold'
          }`}
        >
          <Globe className="h-3.5 w-3.5 text-violetfx" />
          <span className="uppercase">{LANG_META[lang].label}</span>
        </button>

        <AnimatePresence>
          {openMenu === 'lang' && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.96 }}
              transition={{ duration: 0.18, ease: SPATIAL_EASE }}
              className={`glass-modal absolute top-full ${popoverPos} z-[70] mt-2 w-40 overflow-hidden rounded-2xl p-1.5 shadow-elevated`}
            >
              {LANG_ORDER.map((code) => {
                const active = lang === code;
                return (
                  <button
                    key={code}
                    type="button"
                    data-testid={`lang-opt-${code}`}
                    onClick={() => {
                      setLang(code);
                      setOpenMenu(null);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                      active ? 'pill-active' : 'text-ink hover:bg-rosefx/10'
                    }`}
                  >
                    <span>{LANG_META[code].name}</span>
                    {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 9-Theme Palette Switcher */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpenMenu((m) => (m === 'theme' ? null : 'theme'))}
          aria-label={t.modals.theme}
          aria-expanded={openMenu === 'theme'}
          data-testid="theme-switcher-btn"
          className={`surface-chip inline-flex items-center gap-1.5 rounded-full text-ink transition hover:border-rosefx/45 ${
            compact ? 'h-8 px-2' : 'h-9 px-2.5'
          }`}
        >
          <span
            className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-white/30"
            style={{
              background: `linear-gradient(135deg, ${currentTheme.swatches[1]}, ${currentTheme.swatches[2]})`
            }}
          />
          {showLabels && (
            <span className="hidden text-xs font-medium sm:inline">
              {currentTheme.labels[lang]}
            </span>
          )}
          <Palette className="h-3.5 w-3.5 text-rosefx" />
        </button>

        <AnimatePresence>
          {openMenu === 'theme' && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.96 }}
              transition={{ duration: 0.18, ease: SPATIAL_EASE }}
              className={`glass-modal absolute top-full ${popoverPos} z-[70] mt-2 w-[310px] sm:w-[348px] rounded-2xl p-2 shadow-elevated`}
            >
              <p className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                {t.dashboard.themesHeading}
              </p>
              <div className="grid grid-cols-2 gap-1">
                {THEME_LIST.map((item) => {
                  const active = theme === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`theme-opt-${item.id}`}
                      onClick={() => {
                        setTheme(item.id);
                        setOpenMenu(null);
                      }}
                      className={`flex w-full items-center justify-between gap-1.5 rounded-xl px-2 py-2 text-start text-[11px] font-semibold transition ${
                        active ? 'pill-active' : 'text-ink hover:bg-rosefx/10'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="flex shrink-0 -space-x-1 rtl:space-x-reverse">
                          {item.swatches.map((hex, i) => (
                            <span
                              key={i}
                              className="h-3 w-3 rounded-full ring-1 ring-white/30"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </span>
                        <span className="truncate">{item.labels[lang]}</span>
                      </span>
                      {active && <Check className="h-3 w-3 shrink-0 text-rosefx" />}
                    </button>
                  );
                })}
              </div>

              <div className="mt-2 border-t theme-divider pt-2">
                <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                  {GLASS_LABELS[lang].heading}
                </p>
                <div className="surface-inset grid grid-cols-2 gap-1 rounded-xl p-1">
                  {(['liquid', 'frosted'] as const).map((mode) => {
                    const active = glassMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        data-testid={`glass-opt-${mode}`}
                        onClick={() => setGlassMode(mode)}
                        className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                          active ? 'pill-active' : 'text-muted hover:text-ink'
                        }`}
                      >
                        {GLASS_LABELS[lang][mode]}
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 6-Model 3D Sculpture Switcher (Unified beside Theme & Language) */}
      {showScene && (
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'scene' ? null : 'scene'))}
            aria-label={t.scenes.heading}
            title={t.scenes.heading}
            aria-expanded={openMenu === 'scene'}
            data-testid="scene-switcher-btn"
            className={`surface-chip inline-flex items-center justify-center rounded-full text-ink transition hover:border-rosefx/45 ${
              compact ? 'h-8 w-8' : 'h-9 w-9'
            }`}
          >
            <ActiveSceneIcon className="h-3.5 w-3.5 text-peachfx" />
          </button>

          <AnimatePresence>
            {openMenu === 'scene' && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.96 }}
                transition={{ duration: 0.18, ease: SPATIAL_EASE }}
                className={`glass-modal absolute top-full ${popoverPos} z-[70] mt-2 w-56 rounded-2xl p-2 shadow-elevated`}
              >
                <p className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                  {t.scenes.heading}
                </p>
                <div className="grid grid-cols-2 gap-1">
                  {SCENE_MODELS.map((item) => {
                    const Icon = SCENE_ICONS[item.id];
                    const active = sceneModel === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-testid={`scene-opt-${item.id}`}
                        onClick={(e) => {
                          setSceneModel(item.id);
                          emitSpark(e.clientX, e.clientY);
                          setOpenMenu(null);
                        }}
                        className={`flex w-full items-center justify-between gap-1.5 rounded-xl px-2.5 py-2 text-start text-[11px] font-semibold transition ${
                          active ? 'pill-active' : 'text-ink hover:bg-rosefx/10'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <Icon className="h-3.5 w-3.5 shrink-0 text-rosefx" />
                          <span className="truncate">{item.labels[lang]}</span>
                        </span>
                        {active && <Check className="h-3 w-3 shrink-0 text-rosefx" />}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
};
