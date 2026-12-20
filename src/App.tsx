import React, { Suspense, lazy, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { LoveProvider, useLove } from './context/LoveContext';
import { AuroraBackdrop, SPATIAL_EASE } from './components/GlassUI';
import { ClickSparkLayer } from './components/MotionPrimitives';
import { PrivacyLockOverlay } from './components/PrivacyLockOverlay';
import { AppShell } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineBanner } from './components/OfflineBanner';
import { ToastStack } from './components/ToastStack';
import type { NavTab } from './types';

const loadAuthView = () => import('./components/AuthView').then((m) => ({ default: m.AuthView }));
const loadUsernameSetupView = () =>
  import('./components/UsernameSetupView').then((m) => ({ default: m.UsernameSetupView }));
const loadConnectPartnerView = () =>
  import('./components/ConnectPartnerView').then((m) => ({ default: m.ConnectPartnerView }));
const loadHomeView = () => import('./components/HomeView').then((m) => ({ default: m.HomeView }));
const loadChatView = () => import('./components/ChatView').then((m) => ({ default: m.ChatView }));
const loadLettersView = () => import('./components/LettersView').then((m) => ({ default: m.LettersView }));
const loadMomentsView = () => import('./components/MomentsView').then((m) => ({ default: m.MomentsView }));
const loadTogetherView = () => import('./components/TogetherView').then((m) => ({ default: m.TogetherView }));
const loadDashboardView = () => import('./components/DashboardView').then((m) => ({ default: m.DashboardView }));

const AuthView = lazy(loadAuthView);
const UsernameSetupView = lazy(loadUsernameSetupView);
const ConnectPartnerView = lazy(loadConnectPartnerView);
const HomeView = lazy(loadHomeView);
const ChatView = lazy(loadChatView);
const LettersView = lazy(loadLettersView);
const MomentsView = lazy(loadMomentsView);
const TogetherView = lazy(loadTogetherView);
const DashboardView = lazy(loadDashboardView);

const SkyLanternsModal = lazy(() =>
  import('./components/SkyLanternsModal').then((m) => ({ default: m.SkyLanternsModal }))
);
const HaloCanvasModal = lazy(() =>
  import('./components/HaloCanvasModal').then((m) => ({ default: m.HaloCanvasModal }))
);
const DualMomentModal = lazy(() =>
  import('./components/DualMomentModal').then((m) => ({ default: m.DualMomentModal }))
);
const MemoryReelModal = lazy(() =>
  import('./components/MemoryReelModal').then((m) => ({ default: m.MemoryReelModal }))
);
const DaySummaryModal = lazy(() =>
  import('./components/DaySummaryModal').then((m) => ({ default: m.DaySummaryModal }))
);
const DualSkyBackdrop = lazy(() =>
  import('./components/DualSkyBackdrop').then((m) => ({ default: m.DualSkyBackdrop }))
);
const SoftLandingModal = lazy(() =>
  import('./components/SoftLandingModal').then((m) => ({ default: m.SoftLandingModal }))
);
const EveningCuratorModal = lazy(() =>
  import('./components/EveningCuratorModal').then((m) => ({ default: m.EveningCuratorModal }))
);
const RichComposerModal = lazy(() =>
  import('./components/RichComposerModal').then((m) => ({ default: m.RichComposerModal }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const LoveAICompanionModal = lazy(() =>
  import('./components/LoveAICompanionModal').then((m) => ({ default: m.LoveAICompanionModal }))
);
const CommandPaletteModal = lazy(() =>
  import('./components/CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal }))
);
const PrivateCallModal = lazy(() =>
  import('./components/PrivateCallModal').then((m) => ({ default: m.PrivateCallModal }))
);
const WatchPartyModal = lazy(() =>
  import('./components/WatchPartyModal').then((m) => ({ default: m.WatchPartyModal }))
);
const NightstandModal = lazy(() =>
  import('./components/NightstandModal').then((m) => ({ default: m.NightstandModal }))
);

export function prefetchTab(tab: NavTab): void {
  if (tab === 'home') void loadHomeView();
  else if (tab === 'chat') void loadChatView();
  else if (tab === 'letters') void loadLettersView();
  else if (tab === 'moments') void loadMomentsView();
  else if (tab === 'together') void loadTogetherView();
  else if (tab === 'dashboard') void loadDashboardView();
}

const MinimalLoader: React.FC = () => (
  <div className="flex min-h-[55dvh] items-center justify-center">
    <div className="h-8 w-8 animate-spin rounded-full border-2 border-rosefx/30 border-t-rosefx" />
  </div>
);

const LoveRouter: React.FC = () => {
  const { authReady, user, partner, space, theme, weather, activeTab, activeModal, toasts, dismissToast } = useLove();
  const [skyReady, setSkyReady] = useState(false);

  useEffect(() => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(() => setSkyReady(true), { timeout: 600 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(() => setSkyReady(true), 350);
    return () => window.clearTimeout(timer);
  }, []);

  const myPres = user && space ? space.presence[user.uid] : undefined;
  const partnerPres = partner && space ? space.presence[partner.uid] : undefined;
  const isRainCode = (code?: number) => typeof code === 'number' && code >= 51;

  return (
    <MotionConfig reducedMotion="user">
    <div className="relative min-h-[100dvh] bg-canvas text-ink">
      <AuroraBackdrop />
      {skyReady && (
        <Suspense fallback={null}>
          <DualSkyBackdrop
            theme={theme}
            myTimezone={myPres?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone}
            partnerTimezone={partnerPres?.timezone}
            myRainy={Boolean(weather?.isRainy || isRainCode(myPres?.weatherCode))}
            partnerRainy={isRainCode(partnerPres?.weatherCode)}
          />
        </Suspense>
      )}
      <ClickSparkLayer />
      <OfflineBanner />
      <PrivacyLockOverlay />

      {/* Subtle SVG Liquid Glass Refraction Lens filter (Chromium desktop progressive enhancement) */}
      <svg aria-hidden="true" width="0" height="0" className="pointer-events-none fixed">
        <defs>
          <filter id="halo-liquid-lens" x="0%" y="0%" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.012 0.018" numOctaves="2" seed="7" result="noise" />
            <feGaussianBlur in="noise" stdDeviation="2.4" result="smooth" />
            <feDisplacementMap in="SourceGraphic" in2="smooth" scale="6" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
      </svg>

      {!authReady ? (
        <div className="relative z-10 flex min-h-[100dvh] items-center justify-center">
          <div className="h-12 w-12 animate-pulse rounded-full bg-gradient-to-br from-rosefx to-violetfx shadow-glow" />
        </div>
      ) : !user ? (
        <Suspense fallback={<MinimalLoader />}>
          <AuthView />
        </Suspense>
      ) : !user.username ? (
        <Suspense fallback={<MinimalLoader />}>
          <UsernameSetupView />
        </Suspense>
      ) : !user.spaceId || !space ? (
        <Suspense fallback={<MinimalLoader />}>
          <ConnectPartnerView />
        </Suspense>
      ) : (
        <AppShell>
          <Suspense fallback={<MinimalLoader />}>
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: SPATIAL_EASE }}
              >
                {activeTab === 'home' && <HomeView />}
                {activeTab === 'chat' && <ChatView />}
                {activeTab === 'letters' && <LettersView />}
                {activeTab === 'moments' && <MomentsView />}
                {activeTab === 'together' && <TogetherView />}
                {activeTab === 'dashboard' && (
                  <div className="mx-auto w-full max-w-6xl px-3 pb-28 pt-4 sm:px-6 lg:px-8 lg:pb-10">
                    <DashboardView />
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </Suspense>
        </AppShell>
      )}

      <Suspense fallback={null}>
        <AnimatePresence>
          {activeModal === 'skyLanterns' && <SkyLanternsModal key="skyLanterns" />}
          {activeModal === 'canvas' && <HaloCanvasModal key="canvas" />}
          {activeModal === 'dualMoment' && <DualMomentModal key="dualMoment" />}
          {activeModal === 'memoryReel' && <MemoryReelModal key="memoryReel" />}
          {activeModal === 'daySummary' && <DaySummaryModal key="daySummary" />}
          {activeModal === 'softLanding' && <SoftLandingModal key="softLanding" />}
          {activeModal === 'eveningCurator' && <EveningCuratorModal key="eveningCurator" />}
          {activeModal === 'composer' && <RichComposerModal key="composer" />}
          {activeModal === 'aiCompanion' && <LoveAICompanionModal key="aiCompanion" />}
          {activeModal === 'commandPalette' && <CommandPaletteModal key="commandPalette" />}
          {activeModal === 'privateCall' && <PrivateCallModal key="privateCall" />}
          {activeModal === 'watchParty' && <WatchPartyModal key="watchParty" />}
          {activeModal === 'nightstand' && <NightstandModal key="nightstand" />}
          {activeModal === 'settings' && <SettingsModal key="settings" />}
        </AnimatePresence>
      </Suspense>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
    </MotionConfig>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <LoveProvider>
        <LoveRouter />
      </LoveProvider>
    </ErrorBoundary>
  );
}
