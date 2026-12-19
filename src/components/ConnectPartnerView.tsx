import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Copy, LogOut, Search, Send, Settings2, UserPlus, X } from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { searchUsersByUsername, sendConnectionRequest } from '../services/firebase';
import type { PublicUserCard } from '../types';
import { AvatarOrb, SPATIAL_EASE } from './GlassUI';
import { BorderBeam } from './MotionPrimitives';
import { MotionSticker } from './MotionStickers';
import { ThemeLangControls } from './ThemeLangControls';

export const ConnectPartnerView: React.FC = () => {
  const {
    t,
    fmt,
    user,
    incomingRequests,
    outgoingRequests,
    acceptOrDeclineRequest,
    cancelOutgoingRequest,
    signOut,
    setActiveModal,
    showToast
  } = useLove();

  const [queryText, setQueryText] = useState('');
  const [results, setResults] = useState<PublicUserCard[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!user) return null;

  const pendingIncoming = incomingRequests.filter((r) => r.status === 'pending');
  const pendingOutgoing = outgoingRequests.filter((r) => r.status === 'pending');

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!queryText.trim()) return;
    setSearching(true);
    setSearched(true);
    try {
      const list = await searchUsersByUsername(queryText, user.uid);
      setResults(list);
    } finally {
      setSearching(false);
    }
  };

  const handleSend = async (target: PublicUserCard) => {
    const res = await sendConnectionRequest(user, target);
    if (res.error === 'alreadyRequested') {
      showToast(t.connect.alreadyRequested);
    } else {
      showToast(fmt(t.connect.requestSentToast, { username: target.username }));
    }
  };

  const copyMyHandle = () => {
    void navigator.clipboard?.writeText(`@${user.username}`);
    setCopied(true);
    showToast(t.connect.copied);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="relative z-10 flex min-h-[100dvh] flex-col items-center justify-center px-4 py-8 pt-safe pb-safe">
      <div className="fixed end-4 top-4 z-30 pt-safe">
        <ThemeLangControls compact align="end" />
      </div>
      <div className="border-beam-wrap w-full max-w-lg rounded-[28px]">
        <BorderBeam />
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: SPATIAL_EASE }}
          className="glass-strong w-full rounded-[28px] p-6 sm:p-8"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <MotionSticker name="hug" size={44} />
              <h1 className="truncate font-display text-2xl font-semibold text-ink sm:text-3xl">{t.connect.title}</h1>
            </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveModal('settings')}
              aria-label={t.modals.settingsTitle}
              className="glass-panel flex h-9 w-9 items-center justify-center rounded-full text-muted hover:text-ink"
            >
              <Settings2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              aria-label={t.modals.signOut}
              className="glass-panel flex h-9 w-9 items-center justify-center rounded-full text-muted hover:text-rosefx"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* My @username card */}
        <div className="surface-inset mt-5 flex items-center justify-between gap-3 rounded-2xl px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <AvatarOrb name={user.displayName} photoUrl={user.photoUrl} gradient={user.avatarGradient} size="sm" online />
            <div className="min-w-0">
              <p className="text-[11px] text-muted">{t.connect.yourHandle}</p>
              <p dir="ltr" className="truncate font-display text-sm font-semibold text-ink">
                @{user.username}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={copyMyHandle}
            className="surface-chip inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-ink"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-mintfx" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? t.connect.copied : t.connect.copyHandle}</span>
          </button>
        </div>

        {/* Search Partner by @username */}
        <form onSubmit={handleSearch} className="mt-5 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="text"
              dir="ltr"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder={t.connect.searchPlaceholder}
              autoCapitalize="none"
              autoCorrect="off"
              className="glass-input w-full rounded-2xl pe-3 ps-10 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="btn-aurora shrink-0 rounded-2xl px-5 py-2.5 text-xs font-semibold"
          >
            {searching ? t.connect.searching : t.connect.searchBtn}
          </button>
        </form>

        {/* Search Results */}
        {searched && (
          <div className="mt-4 space-y-2">
            {results.length === 0 && !searching && (
              <p className="surface-inset rounded-2xl p-3.5 text-center text-xs text-muted">
                {t.connect.noResults}
              </p>
            )}
            {results.map((card) => {
              const alreadySent = pendingOutgoing.some((r) => r.toUid === card.uid);
              return (
                <div
                  key={card.uid}
                  className="surface-inset flex items-center justify-between gap-3 rounded-2xl p-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <AvatarOrb name={card.displayName} photoUrl={card.photoUrl} gradient={card.avatarGradient} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{card.displayName}</p>
                      <p dir="ltr" className="truncate text-xs text-muted">
                        @{card.username}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={alreadySent}
                    onClick={() => void handleSend(card)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      alreadySent ? 'surface-chip text-muted' : 'btn-aurora'
                    }`}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>{alreadySent ? t.connect.requestSent : t.connect.sendRequest}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Incoming Requests */}
        {pendingIncoming.length > 0 && (
          <div className="mt-6 space-y-2.5 border-t theme-divider pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-rosefx">
              {t.connect.incomingTitle}
            </p>
            {pendingIncoming.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rosefx/30 bg-rosefx/10 p-3.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <AvatarOrb
                    name={req.fromDisplayName}
                    photoUrl={req.fromPhotoUrl}
                    gradient={req.fromGradient}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{req.fromDisplayName}</p>
                    <p dir="ltr" className="truncate text-xs text-muted">
                      @{req.fromUsername}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void acceptOrDeclineRequest(req, true)}
                    className="btn-aurora inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{t.connect.accept}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void acceptOrDeclineRequest(req, false)}
                    aria-label={t.connect.decline}
                    className="surface-chip flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-ink"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Outgoing Requests */}
        {pendingOutgoing.length > 0 && (
          <div className="mt-5 space-y-2 border-t theme-divider pt-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              {t.connect.outgoingTitle}
            </p>
            {pendingOutgoing.map((req) => (
              <div
                key={req.id}
                className="surface-inset flex items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-xs"
              >
                <span className="truncate text-ink">
                  {req.toDisplayName} <span dir="ltr" className="text-muted">(@{req.toUsername})</span>
                </span>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="inline-flex items-center gap-1 font-medium text-peachfx">
                    <Send className="h-3 w-3" />
                    {t.connect.requestSent}
                  </span>
                  <button
                    type="button"
                    onClick={() => void cancelOutgoingRequest(req.id)}
                    aria-label={t.common.cancel}
                    className="surface-chip flex h-6 w-6 items-center justify-center rounded-full text-muted hover:text-rosefx"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </motion.div>
      </div>
    </div>
  );
};
