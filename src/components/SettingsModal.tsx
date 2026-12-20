import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  Fingerprint,
  KeyRound,
  LocateFixed,
  Lock,
  LogOut,
  Bell,
  Shield,
  Sparkles,
  User,
  Volume2,
  X
} from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { PRESET_CITIES } from '../data/defaults';
import { isMicroSoundEnabled, setMicroSoundEnabled } from '../services/audio';
import {
  disableBiometricLock,
  enableBiometricLock,
  hasBiometricEnabled,
  isBiometricSupported
} from '../services/biometrics';
import {
  isLiveAlertsEnabled,
  isNotificationSupported,
  requestLiveAlertsPermission,
  setLiveAlertsEnabled
} from '../services/notifications';
import { savePrivateAiKey } from '../services/firebase';
import {
  clearE2eePassphrase,
  isE2eeEnabled,
  setE2eePassphrase
} from '../services/e2ee';
import {
  getSavedGeminiKey,
  hasPersonalGeminiKey,
  saveGeminiKey,
  testLiveGemini
} from '../services/gemini';
import {
  hashPin,
  hasPrivacyPin,
  isPrivacyBlurEnabled,
  PIN_HASH_KEY,
  PRIVACY_BLUR_KEY
} from './PrivacyLockOverlay';
import { AvatarOrb } from './GlassUI';
import { SpringSheet } from './SpringSheet';

export const SettingsModal: React.FC = () => {
  const {
    t,
    user,
    partner,
    space,
    locating,
    updateMyLiveLocation,
    updateSpaceSettings,
    unpairPartner,
    signOut,
    setActiveTab,
    setActiveModal,
    settingsInitialTab,
    bumpE2eeVersion,
    showToast
  } = useLove();

  const [tab, setTab] = useState<'account' | 'prefs'>(
    settingsInitialTab === 'prefs' ? 'prefs' : 'account'
  );
  const [anniversary, setAnniversary] = useState(space?.config.anniversaryDate || '');
  const [city, setCity] = useState(space?.config.weatherLocation.city || PRESET_CITIES[0].city);
  const [copied, setCopied] = useState(false);

  // Discreet collapsed optional Personal AI Key accordion
  const [aiOpen, setAiOpen] = useState(false);
  const [geminiKey, setGeminiKey] = useState(getSavedGeminiKey());
  const [testingAi, setTestingAi] = useState(false);
  const [aiTestMsg, setAiTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const aiActive = hasPersonalGeminiKey();

  // Zero-Knowledge E2EE Chat Vault
  const spaceId = user?.spaceId || '';
  const [e2eeActive, setE2eeActive] = useState<boolean>(() => isE2eeEnabled(spaceId));
  const [e2eeDraft, setE2eeDraft] = useState('');

  const handleSaveE2ee = () => {
    if (!spaceId) return;
    if (e2eeDraft.trim().length < 4) {
      showToast('Passphrase must be at least 4 characters');
      return;
    }
    setE2eePassphrase(spaceId, e2eeDraft.trim());
    setE2eeActive(true);
    setE2eeDraft('');
    bumpE2eeVersion();
    showToast('🔐 E2EE Vault Enabled');
  };

  const handleClearE2ee = () => {
    if (!spaceId) return;
    clearE2eePassphrase(spaceId);
    setE2eeActive(false);
    setE2eeDraft('');
    bumpE2eeVersion();
    showToast('E2EE Vault Disabled');
  };

  // Halo Micro-Sounds, Privacy PIN, Biometric FaceID/Fingerprint & Live Push Alerts
  const [soundOn, setSoundOn] = useState<boolean>(() => isMicroSoundEnabled());
  const [blurOn, setBlurOn] = useState<boolean>(() => isPrivacyBlurEnabled());
  const [pinEnabled, setPinEnabled] = useState<boolean>(() => hasPrivacyPin());
  const [pinDraft, setPinDraft] = useState('');
  const [bioOn, setBioOn] = useState<boolean>(() => hasBiometricEnabled());
  const [alertsOn, setAlertsOn] = useState<boolean>(() => isLiveAlertsEnabled());
  const bioSupported = isBiometricSupported();
  const alertsSupported = isNotificationSupported();

  const handleToggleBio = async () => {
    if (bioOn) {
      disableBiometricLock();
      setBioOn(false);
      showToast(t.halo.bioRemoved);
      return;
    }
    const ok = await enableBiometricLock(user?.uid || 'halo', user?.displayName || 'Halo');
    if (ok) {
      setBioOn(true);
      showToast(t.halo.bioSaved);
    }
  };

  const handleToggleAlerts = async () => {
    if (alertsOn) {
      setLiveAlertsEnabled(false);
      setAlertsOn(false);
      return;
    }
    const ok = await requestLiveAlertsPermission();
    setAlertsOn(ok);
    showToast(ok ? t.halo.alertsEnabled : t.halo.alertsDenied);
  };

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setMicroSoundEnabled(next);
  };

  const handleToggleBlur = () => {
    const next = !blurOn;
    setBlurOn(next);
    localStorage.setItem(PRIVACY_BLUR_KEY, next ? '1' : '0');
  };

  const handleSavePin = async () => {
    if (!/^\d{4}$/.test(pinDraft)) return;
    const h = await hashPin(pinDraft);
    localStorage.setItem(PIN_HASH_KEY, h);
    setPinEnabled(true);
    setPinDraft('');
    window.dispatchEvent(new Event('halo-privacy-changed'));
    showToast(t.halo.pinSaved);
  };

  const handleRemovePin = () => {
    localStorage.removeItem(PIN_HASH_KEY);
    setPinEnabled(false);
    window.dispatchEvent(new Event('halo-privacy-changed'));
    showToast(t.halo.pinRemoved);
  };

  const handleSavePrefs = () => {
    if (space) {
      const cityObj = PRESET_CITIES.find((c) => c.city === city) || space.config.weatherLocation;
      updateSpaceSettings({ anniversaryDate: anniversary, weatherLocation: cityObj });
    }
    setActiveModal(null);
  };

  const handleSaveAiKey = async () => {
    const clean = geminiKey.trim();
    saveGeminiKey(clean);
    if (user?.uid) {
      await savePrivateAiKey(user.uid, user.spaceId, clean);
    }
    setAiTestMsg(null);
    showToast(t.modals.saved);
  };

  const handleRemoveAiKey = async () => {
    setGeminiKey('');
    saveGeminiKey('');
    if (user?.uid) {
      await savePrivateAiKey(user.uid, user.spaceId, '');
    }
    setAiTestMsg(null);
    showToast(t.modals.saved);
  };

  const handleTestAi = async () => {
    const clean = geminiKey.trim();
    if (!clean) return;
    saveGeminiKey(clean);
    setTestingAi(true);
    setAiTestMsg(null);
    try {
      const res = await testLiveGemini();
      if (res.ok) {
        setAiTestMsg({ ok: true, text: `✦ ${t.modals.aiKeyActive}` });
        showToast(t.modals.aiKeyActive);
      } else {
        setAiTestMsg({ ok: false, text: res.error || 'Could not reach AI' });
      }
    } finally {
      setTestingAi(false);
    }
  };

  const handleExport = () => {
    if (!space) return;
    const blob = new Blob([JSON.stringify(space, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `love-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openDashboard = () => {
    setActiveModal(null);
    setActiveTab('dashboard');
  };

  return (
    <SpringSheet onClose={() => setActiveModal(null)} maxWidthClass="max-w-lg">
        <div className="flex items-center justify-between border-b theme-divider pb-3">
          <h2 className="font-display text-2xl font-semibold text-ink">
            {t.modals.settingsTitle}
          </h2>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            aria-label={t.common.close}
            className="surface-chip flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 2 clean consumer-private tabs (Theme & Language live exclusively in TopBar) */}
        <div className="surface-inset mt-4 grid grid-cols-2 gap-1 rounded-2xl p-1 text-xs font-semibold">
          {(['account', 'prefs'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`rounded-xl py-2 transition ${
                tab === k ? 'bg-gradient-to-r from-rosefx to-violetfx text-white' : 'text-muted hover:text-ink'
              }`}
            >
              {k === 'account' ? t.modals.tabAccount : t.modals.tabPrefs}
            </button>
          ))}
        </div>

        {tab === 'account' && (
          <div className="mt-5 space-y-3.5">
            {user && (
              <div className="surface-inset flex items-center justify-between gap-3 rounded-2xl p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <AvatarOrb
                    name={user.displayName}
                    photoUrl={user.photoUrl}
                    gradient={user.avatarGradient}
                    online
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{user.displayName}</p>
                    <p dir="ltr" className="truncate text-xs text-muted">
                      @{user.username || '—'}
                    </p>
                  </div>
                </div>
                {user.username && (
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(`@${user.username}`);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1600);
                    }}
                    aria-label={t.common.copy}
                    className="surface-chip rounded-full px-3 py-1.5 text-xs text-ink"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-mintfx" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                )}
              </div>
            )}

            {space && (
              <button
                type="button"
                onClick={openDashboard}
                className="btn-aurora flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-semibold"
              >
                <User className="h-4 w-4" />
                <span>{t.dashboard.openDashboard}</span>
              </button>
            )}

            {partner && (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-rosefx/25 bg-rosefx/10 p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <AvatarOrb
                    name={partner.displayName}
                    photoUrl={partner.photoUrl}
                    gradient={partner.avatarGradient}
                    online
                  />
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-rosefx">
                      {t.modals.pairedPartner}
                    </p>
                    <p className="truncate text-sm font-semibold text-ink">{partner.displayName}</p>
                    <p dir="ltr" className="truncate text-xs text-muted">
                      @{partner.username}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void unpairPartner()}
                  className="surface-chip shrink-0 rounded-full px-3 py-1 text-[11px] font-medium text-muted hover:text-rosefx"
                >
                  {t.modals.unpair}
                </button>
              </div>
            )}

            {space && (
              <button
                type="button"
                onClick={handleExport}
                className="glass-panel flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-semibold text-ink"
              >
                <Download className="h-4 w-4 text-violetfx" />
                {t.modals.exportJson}
              </button>
            )}

            {user && (
              <button
                type="button"
                onClick={() => void signOut()}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rosefx/35 bg-rosefx/10 py-2.5 text-xs font-semibold text-rosefx"
              >
                <LogOut className="h-4 w-4" />
                {t.modals.signOut}
              </button>
            )}
          </div>
        )}

        {tab === 'prefs' && (
          <div className="mt-5 space-y-4">
            {space && (
              <>
                <button
                  type="button"
                  onClick={() => void updateMyLiveLocation(true)}
                  disabled={locating}
                  className="glass-panel flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-semibold text-ink hover:border-rosefx/45 disabled:opacity-50"
                >
                  <LocateFixed className={`h-4 w-4 text-rosefx ${locating ? 'animate-spin' : ''}`} />
                  <span>{locating ? t.location.locating : t.location.locateMe}</span>
                </button>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">
                    {t.modals.anniversary}
                  </label>
                  <input
                    type="date"
                    value={anniversary}
                    onChange={(e) => setAnniversary(e.target.value)}
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">
                    {t.modals.city}
                  </label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  >
                    {PRESET_CITIES.map((c) => (
                      <option key={c.city} value={c.city} className="bg-surface text-ink">
                        {c.city}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handleSavePrefs}
                  className="btn-aurora w-full rounded-full py-2.5 text-sm font-semibold"
                >
                  {t.modals.save}
                </button>
              </>
            )}

            {/* Halo Micro-Sounds & Privacy Shield Controls */}
            <div className="surface-inset space-y-3 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-semibold text-ink">
                  <Volume2 className="h-4 w-4 text-peachfx" />
                  <span>{t.halo.microSounds}</span>
                </span>
                <button
                  type="button"
                  onClick={handleToggleSound}
                  className={`h-6 w-11 rounded-full p-0.5 transition ${
                    soundOn ? 'bg-gradient-to-r from-rosefx to-violetfx' : 'bg-muted/30'
                  }`}
                >
                  <span
                    className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      soundOn ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 border-t theme-divider pt-3">
                <span className="flex items-center gap-2 text-xs font-semibold text-ink">
                  <Shield className="h-4 w-4 text-violetfx" />
                  <span>{t.halo.privacyBlur}</span>
                </span>
                <button
                  type="button"
                  onClick={handleToggleBlur}
                  className={`h-6 w-11 rounded-full p-0.5 transition ${
                    blurOn ? 'bg-gradient-to-r from-rosefx to-violetfx' : 'bg-muted/30'
                  }`}
                >
                  <span
                    className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      blurOn ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {alertsSupported && (
                <div className="flex items-center justify-between gap-2 border-t theme-divider pt-3">
                  <span className="flex items-center gap-2 text-xs font-semibold text-ink">
                    <Bell className="h-4 w-4 text-rosefx" />
                    <span>{t.halo.liveAlerts}</span>
                  </span>
                  <button
                    type="button"
                    data-testid="toggle-live-alerts"
                    onClick={() => void handleToggleAlerts()}
                    className={`h-6 w-11 rounded-full p-0.5 transition ${
                      alertsOn ? 'bg-gradient-to-r from-rosefx to-violetfx' : 'bg-muted/30'
                    }`}
                  >
                    <span
                      className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                        alertsOn ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              )}

              {bioSupported && (
                <div className="flex items-center justify-between gap-2 border-t theme-divider pt-3">
                  <span className="flex items-center gap-2 text-xs font-semibold text-ink">
                    <Fingerprint className="h-4 w-4 text-mintfx" />
                    <span>{t.halo.bioLockLabel}</span>
                  </span>
                  <button
                    type="button"
                    data-testid="toggle-bio-lock"
                    onClick={() => void handleToggleBio()}
                    className={`h-6 w-11 rounded-full p-0.5 transition ${
                      bioOn ? 'bg-gradient-to-r from-rosefx to-violetfx' : 'bg-muted/30'
                    }`}
                  >
                    <span
                      className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                        bioOn ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              )}

              <div className="space-y-2 border-t theme-divider pt-3">
                <span className="flex items-center gap-2 text-xs font-semibold text-ink">
                  <Lock className="h-4 w-4 text-rosefx" />
                  <span>{t.halo.privacyPin}</span>
                </span>
                {pinEnabled ? (
                  <button
                    type="button"
                    onClick={handleRemovePin}
                    className="surface-chip rounded-full px-4 py-1.5 text-[11px] font-semibold text-rosefx"
                  >
                    {t.halo.removePin}
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      dir="ltr"
                      value={pinDraft}
                      onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder={t.halo.pinPlaceholder}
                      className="glass-input w-28 rounded-xl px-3 py-1.5 text-center text-xs font-mono tracking-widest"
                    />
                    <button
                      type="button"
                      disabled={!/^\d{4}$/.test(pinDraft)}
                      onClick={() => void handleSavePin()}
                      className="btn-aurora rounded-full px-4 py-1.5 text-[11px] font-semibold disabled:opacity-40"
                    >
                      {t.halo.setPin}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Zero-Knowledge End-to-End Encrypted Chat Vault (Wave-2 #9) */}
            <div className="surface-inset space-y-2.5 rounded-2xl p-4" data-testid="e2ee-settings-card">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-ink">
                  <Shield className={`h-4 w-4 ${e2eeActive ? 'text-mintfx' : 'text-violetfx'}`} />
                  <span>End-to-End Encrypted Chat Vault</span>
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                    e2eeActive ? 'bg-mintfx/15 text-mintfx' : 'surface-chip text-muted'
                  }`}
                >
                  {e2eeActive ? 'AES-256 Active' : 'Optional'}
                </span>
              </div>
              <p className="text-[11px] leading-relaxed text-muted">
                Enter a shared secret phrase known only to you two. New chat messages are encrypted in-browser with AES-GCM before leaving your device. The phrase is never uploaded.
              </p>
              <div className="flex gap-2">
                <input
                  type="password"
                  dir="ltr"
                  value={e2eeDraft}
                  onChange={(e) => setE2eeDraft(e.target.value)}
                  placeholder="Shared secret phrase (min 4 chars)…"
                  className="glass-input min-w-0 flex-1 rounded-xl px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={handleSaveE2ee}
                  className="btn-aurora shrink-0 rounded-xl px-3.5 py-2 text-[11px] font-semibold"
                >
                  Save
                </button>
                {e2eeActive && (
                  <button
                    type="button"
                    onClick={handleClearE2ee}
                    className="surface-chip shrink-0 rounded-xl px-3 py-2 text-[11px] text-muted hover:text-rosefx"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {/* Discreet collapsed optional Personal AI Key accordion */}
            <div className="surface-inset overflow-hidden rounded-2xl">
              <button
                type="button"
                onClick={() => setAiOpen((v) => !v)}
                className="flex w-full items-center justify-between gap-2 px-4 py-3 text-start text-xs font-semibold text-ink"
              >
                <span className="flex items-center gap-2 min-w-0">
                  {aiActive ? (
                    <Sparkles className="h-4 w-4 shrink-0 text-mintfx" />
                  ) : (
                    <KeyRound className="h-4 w-4 shrink-0 text-violetfx" />
                  )}
                  <span className="truncate">
                    {aiActive ? t.modals.aiKeyActive : t.modals.aiKeySection}
                  </span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-muted transition-transform ${
                    aiOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {aiOpen && (
                <div className="space-y-2.5 border-t theme-divider px-4 pb-4 pt-3">
                  <p className="text-[11px] leading-relaxed text-muted">{t.modals.aiKeyIdle}</p>
                  <input
                    type="password"
                    dir="ltr"
                    value={geminiKey}
                    onChange={(e) => setGeminiKey(e.target.value)}
                    placeholder={t.modals.aiKeyPlaceholder}
                    className="glass-input w-full rounded-xl px-3.5 py-2 text-xs font-mono"
                  />
                  {aiTestMsg && (
                    <p
                      className={`text-[11px] font-medium ${
                        aiTestMsg.ok ? 'text-mintfx' : 'text-rosefx'
                      }`}
                    >
                      {aiTestMsg.text}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSaveAiKey()}
                      className="btn-aurora rounded-full px-4 py-1.5 text-[11px] font-semibold"
                    >
                      {t.modals.aiSaveBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleTestAi()}
                      disabled={testingAi || !geminiKey.trim()}
                      className="surface-chip rounded-full px-4 py-1.5 text-[11px] font-semibold text-ink disabled:opacity-40"
                    >
                      {testingAi ? '…' : t.modals.aiTestBtn}
                    </button>
                    {(geminiKey || aiActive) && (
                      <button
                        type="button"
                        onClick={() => void handleRemoveAiKey()}
                        className="surface-chip ms-auto rounded-full px-3.5 py-1.5 text-[11px] text-muted hover:text-rosefx"
                      >
                        {t.modals.aiRemoveBtn}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
    </SpringSheet>
  );
};
