import React from 'react';
import { motion } from 'framer-motion';
import {
  Camera,
  Heart,
  Mail,
  MessageCircleHeart,
  Plus,
  Settings2,
  Sparkles,
  User
} from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { prefetchTab } from '../App';
import type { NavTab } from '../types';
import { AvatarOrb, HaloMark, SPATIAL_EASE } from './GlassUI';
import { ThemeLangControls } from './ThemeLangControls';

const NAV_ITEMS: { id: NavTab; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', icon: Sparkles },
  { id: 'chat', icon: MessageCircleHeart },
  { id: 'letters', icon: Mail },
  { id: 'moments', icon: Camera },
  { id: 'together', icon: Heart },
  { id: 'dashboard', icon: User }
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    t,
    activeTab,
    setActiveTab,
    user,
    partner,
    space,
    openComposer,
    setActiveModal,
    sendHeartbeatPulse
  } = useLove();

  const unreadLetters =
    space && user
      ? space.envelopes.filter((e) => e.recipientUid === user.uid && !e.readAt).length
      : 0;
  const partnerPresence = partner && space ? space.presence[partner.uid] : undefined;

  return (
    <div className="relative z-10 flex min-h-[100dvh] w-full">
      {/* Desktop Spatial Glass Sidebar */}
      <aside className="no-print hidden lg:fixed lg:inset-y-4 lg:start-4 lg:z-30 lg:flex lg:w-60 lg:flex-col lg:justify-between glass-strong rounded-[28px] p-5">
        <div>
          <div className="flex items-center gap-2.5 px-2">
            <HaloMark size={34} />
            <div>
              <p className="font-display text-lg font-semibold tracking-[0.12em] text-ink">
                {t.appName}
              </p>
              <p dir="ltr" className="text-[10px] text-muted text-start">
                @{user?.username}
              </p>
            </div>
          </div>

          <nav className="mt-8 space-y-1.5" aria-label="Main navigation">
            {NAV_ITEMS.map(({ id, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <motion.button
                  key={id}
                  type="button"
                  whileHover={{ x: 2 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setActiveTab(id)}
                  onMouseEnter={() => prefetchTab(id)}
                  onPointerDown={() => prefetchTab(id)}
                  className={`relative flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition ${
                    active ? 'text-white' : 'text-muted hover:bg-rosefx/10 hover:text-ink'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="desktop-spatial-nav"
                      transition={{ duration: 0.32, ease: SPATIAL_EASE }}
                      className="absolute inset-0 -z-10 rounded-2xl shadow-glow"
                      style={{ background: 'var(--btn-grad)' }}
                    />
                  )}
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  <span>{t.nav[id]}</span>
                  {id === 'letters' && unreadLetters > 0 && (
                    <span className="ms-auto rounded-full bg-rosefx px-2 py-0.5 text-[10px] font-bold text-white">
                      {unreadLetters}
                    </span>
                  )}
                </motion.button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => openComposer('letter')}
            className="surface-chip mt-6 flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-semibold text-ink"
          >
            <Plus className="h-4 w-4 text-rosefx" />
            <span>{t.letters.newBtn}</span>
          </button>
        </div>

        <div className="space-y-3">
          <div className="surface-inset flex items-center justify-between gap-2 rounded-2xl px-3 py-2">
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className="flex min-w-0 flex-1 items-center gap-2 text-start transition hover:opacity-85"
            >
              <AvatarOrb
                name={user?.displayName || 'U'}
                photoUrl={user?.photoUrl}
                gradient={user?.avatarGradient}
                size="sm"
                online
              />
              <span className="truncate text-xs font-medium text-ink">{user?.displayName}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('settings')}
              aria-label={t.modals.settingsTitle}
              className="surface-chip flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink"
            >
              <Settings2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-h-[100dvh] w-full min-w-0 flex-1 flex-col overflow-x-clip lg:ps-[17rem]">
        {/* Single Unified Floating Top Bar — ONE Language Switcher for the whole app */}
        <header className="no-print sticky top-0 z-40 px-3 pt-safe sm:px-6 lg:px-8">
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 rounded-full glass-strong px-3 py-1.5 sm:px-5 sm:py-2">
            {/* Partner Live Presence Pill */}
            <button
              type="button"
              onClick={sendHeartbeatPulse}
              className="group flex min-w-0 items-center gap-2.5 text-start"
            >
              <AvatarOrb
                name={partner?.displayName || 'Partner'}
                photoUrl={partner?.photoUrl}
                gradient={partner?.avatarGradient}
                size="sm"
                online={Boolean(partnerPresence?.online)}
              />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-ink">
                  {partner?.displayName || 'LOVE'}
                </p>
                <p className="truncate text-[10px] text-muted">
                  {partnerPresence?.typing
                    ? t.chat.typing
                    : partnerPresence?.mood
                    ? t.moods[partnerPresence.mood]
                    : t.chat.online}
                </p>
              </div>
            </button>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                data-testid="topbar-ai-btn"
                onClick={() => setActiveModal('aiCompanion')}
                className="btn-aurora inline-flex h-8 items-center gap-1 rounded-full px-3 text-[11px] font-semibold"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>AI</span>
              </button>

              <ThemeLangControls compact align="end" />

              <button
                type="button"
                onClick={() => setActiveModal('settings')}
                aria-label={t.modals.settingsTitle}
                className="icon-glass flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-ink lg:hidden"
              >
                <Settings2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </header>

        {/* Active View */}
        <div className="flex-1">{children}</div>
      </div>

      {/* Floating VisionOS Liquid-Glass Bottom Dock (Mobile) */}
      <nav
        aria-label="Mobile navigation"
        className="no-print fixed inset-x-3 bottom-0 z-30 pb-safe lg:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-6 gap-0.5 rounded-[26px] glass-strong p-1.5 shadow-glass">
          {NAV_ITEMS.map(({ id, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <motion.button
                key={id}
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.92 }}
                onClick={() => setActiveTab(id)}
                onPointerDown={() => prefetchTab(id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-[20px] py-2 text-[10px] font-medium transition ${
                  active ? 'text-white' : 'text-muted'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-spatial-dock"
                    transition={{ duration: 0.3, ease: SPATIAL_EASE }}
                    className="absolute inset-0 -z-10 rounded-[20px] shadow-glow"
                    style={{ background: 'var(--btn-grad)' }}
                  />
                )}
                <div className="relative">
                  <Icon className="h-4 w-4" />
                  {id === 'letters' && unreadLetters > 0 && (
                    <span className="absolute -end-1 -top-1 h-2 w-2 rounded-full bg-rosefx ring-2 ring-surface" />
                  )}
                </div>
                <span className="truncate max-w-full px-0.5">{t.nav[id]}</span>
              </motion.button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
