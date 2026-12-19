import React, { Suspense, lazy } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { LoveProvider, useLove } from './context/LoveContext';
import { AuroraBackdrop, SPATIAL_EASE } from './components/GlassUI';
import { ClickSparkLayer } from './components/MotionPrimitives';
import { PrivacyLockOverlay } from './components/PrivacyLockOverlay';
import { AppShell } from './components/AppShell';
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

const HoldHandsModal = lazy(() =>
  import('./components/HoldHandsModal').then((m) => ({ default: m.HoldHandsModal }))
);
const HaloCanvasModal = lazy(() =>
  import('./components/HaloCanvasModal').then((m) => ({ default: m.HaloCanvasModal }))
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
  const { authReady, user, space, activeTab, activeModal, toast } = useLove();

  return (
    <div className="relative min-h-[100dvh] bg-canvas text-ink">
      <AuroraBackdrop />
      <ClickSparkLayer />
      <PrivacyLockOverlay />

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
          {activeModal === 'holdHands' && <HoldHandsModal key="holdHands" />}
          {activeModal === 'canvas' && <HaloCanvasModal key="canvas" />}
          {activeModal === 'softLanding' && <SoftLandingModal key="softLanding" />}
          {activeModal === 'eveningCurator' && <EveningCuratorModal key="eveningCurator" />}
          {activeModal === 'composer' && <RichComposerModal key="composer" />}
          {activeModal === 'aiCompanion' && <LoveAICompanionModal key="aiCompanion" />}
          {activeModal === 'commandPalette' && <CommandPaletteModal key="commandPalette" />}
          {activeModal === 'settings' && <SettingsModal key="settings" />}
        </AnimatePresence>
      </Suspense>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            className="no-print fixed bottom-24 start-1/2 z-[60] inline-flex -translate-x-1/2 items-center gap-2 rounded-full glass-strong px-5 py-2.5 text-xs font-semibold text-ink shadow-glow rtl:translate-x-1/2 lg:bottom-6"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-rosefx" />
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default function App() {
  return (
    <LoveProvider>
      <LoveRouter />
    </LoveProvider>
  );
}
