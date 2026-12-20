import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Cake,
  Camera,
  Check,
  Coffee,
  Copy,
  Download,
  Edit3,
  Flower2,
  Heart,
  Image as ImageIcon,
  Mail,
  MapPin,
  MessageCircle,
  Music,
  RefreshCw,
  Send,
  Settings2,
  Share2,
  Sparkles,
  Trophy
} from 'lucide-react';
import { useLove } from '../context/LoveContext';
import { generateCoupleStory } from '../services/gemini';
import { getConnectedAuthProvider, uploadMediaAsset } from '../services/firebase';
import {
  daysUntilNextBirthday,
  formatGregorianDate,
  relationshipBreakdown
} from '../utils/dates';
import { compressImageToDataUrl, renderRelationshipShareCard } from '../utils/media';
import type { LoveLanguageKey } from '../types';
import { AvatarOrb, SPATIAL_EASE } from './GlassUI';
import { BlurFade, BorderBeam, NumberTicker, SpotlightCard } from './MotionPrimitives';
import { MotionSticker } from './MotionStickers';
import { RhythmPanel } from './RhythmPanel';

const MILESTONES = [30, 100, 180, 365, 500, 1000] as const;
const LOVE_LANGUAGE_KEYS: LoveLanguageKey[] = ['words', 'time', 'touch', 'acts', 'gifts'];

export const DashboardView: React.FC = () => {
  const {
    lang,
    t,
    fmt,
    theme,
    user,
    partner,
    space,
    daysTogether,
    updateMyProfile,
    syncFromGoogleAccount,
    updateSpaceSettings,
    sendChatMessage,
    openSettings,
    setActiveTab,
    showToast
  } = useLove();

  const authProvider = getConnectedAuthProvider();
  const [syncingGoogle, setSyncingGoogle] = useState(false);
  const [copiedUser, setCopiedUser] = useState(false);

  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  // Live ticking hours/days breakdown
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const breakdown = useMemo(
    () => relationshipBreakdown(space?.config.anniversaryDate || ''),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [space?.config.anniversaryDate, tick]
  );

  // Couple editor state
  const [editingCouple, setEditingCouple] = useState(false);
  const [coupleTitle, setCoupleTitle] = useState(space?.config.coupleTitle || '');
  const [coupleMotto, setCoupleMotto] = useState(space?.config.coupleMotto || '');
  const [anniversaryDate, setAnniversaryDate] = useState(space?.config.anniversaryDate || '');

  useEffect(() => {
    setCoupleTitle(space?.config.coupleTitle || '');
    setCoupleMotto(space?.config.coupleMotto || '');
    setAnniversaryDate(space?.config.anniversaryDate || '');
  }, [space?.config.coupleTitle, space?.config.coupleMotto, space?.config.anniversaryDate]);

  // My Personal Profile state
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [statusQuote, setStatusQuote] = useState(user?.statusQuote || '');
  const [birthday, setBirthday] = useState(user?.birthday || '');
  const [city, setCity] = useState(user?.city || '');
  const [loveLanguage, setLoveLanguage] = useState<LoveLanguageKey | undefined>(user?.loveLanguage);
  const [favoriteSong, setFavoriteSong] = useState(user?.favoriteSong || '');
  const [favoriteDrink, setFavoriteDrink] = useState(user?.favoriteDrink || '');
  const [favoriteFlower, setFavoriteFlower] = useState(user?.favoriteFlower || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState<'avatar' | 'cover' | null>(null);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName || '');
    setBio(user.bio || '');
    setStatusQuote(user.statusQuote || '');
    setBirthday(user.birthday || '');
    setCity(user.city || '');
    setLoveLanguage(user.loveLanguage);
    setFavoriteSong(user.favoriteSong || '');
    setFavoriteDrink(user.favoriteDrink || '');
    setFavoriteFlower(user.favoriteFlower || '');
  }, [user]);

  // Share Card state
  const [cardBusy, setCardBusy] = useState(false);
  const [cardPreviewUrl, setCardPreviewUrl] = useState<string | null>(null);
  const [cardBlob, setCardBlob] = useState<Blob | null>(null);

  useEffect(() => {
    return () => {
      if (cardPreviewUrl) URL.revokeObjectURL(cardPreviewUrl);
    };
  }, [cardPreviewUrl]);

  // AI Couple Story state
  const [storyLoading, setStoryLoading] = useState(false);
  const [aiStory, setAiStory] = useState<{
    title: string;
    story: string;
    loveTips: string[];
    source: 'gemini' | 'offline';
  } | null>(null);

  const effectiveTitle =
    space?.config.coupleTitle?.trim() ||
    `${user?.displayName || ''} & ${partner?.displayName || ''}`.trim() ||
    'LOVE';

  const startDateFormatted = space?.config.anniversaryDate
    ? formatGregorianDate(space.config.anniversaryDate, lang, 'medium')
    : '—';

  const nextMilestone = useMemo(
    () => MILESTONES.find((m) => m > daysTogether) || 1000,
    [daysTogether]
  );
  const prevMilestone = useMemo(() => {
    const passed = MILESTONES.filter((m) => m <= daysTogether);
    return passed.length ? passed[passed.length - 1] : 0;
  }, [daysTogether]);
  const milestoneProgress = Math.min(
    100,
    Math.max(4, Math.round(((daysTogether - prevMilestone) / Math.max(1, nextMilestone - prevMilestone)) * 100))
  );

  const myBdayDays = daysUntilNextBirthday(user?.birthday);
  const partnerBdayDays = daysUntilNextBirthday(partner?.birthday);
  const partnerPresence = partner ? space?.presence[partner.uid] : undefined;

  const hasPartnerDetails = Boolean(
    partner &&
      (partner.bio ||
        partner.statusQuote ||
        partner.birthday ||
        partner.city ||
        partner.loveLanguage ||
        partner.favoriteSong ||
        partner.favoriteDrink ||
        partner.favoriteFlower)
  );

  const handleUploadAvatar = async (file: File) => {
    if (!user) return;
    setUploadingPhoto('avatar');
    try {
      const dataUrl = await compressImageToDataUrl(file, 360, 0.84);
      await updateMyProfile({ photoUrl: dataUrl });
      showToast(t.dashboard.photoUpdated);
    } catch {
      showToast('Could not process image');
    } finally {
      setUploadingPhoto(null);
    }
  };

  const handleUploadCover = async (file: File) => {
    if (!space) return;
    setUploadingPhoto('cover');
    try {
      const dataUrl = await compressImageToDataUrl(file, 960, 0.78);
      updateSpaceSettings({ coverPhotoUrl: dataUrl });
      showToast(t.dashboard.photoUpdated);
    } catch {
      showToast('Could not process image');
    } finally {
      setUploadingPhoto(null);
    }
  };

  const handleSaveCouple = () => {
    updateSpaceSettings({
      coupleTitle: coupleTitle.trim(),
      coupleMotto: coupleMotto.trim(),
      anniversaryDate: anniversaryDate || space?.config.anniversaryDate
    });
    setEditingCouple(false);
    showToast(t.dashboard.savedToast);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingProfile(true);
    try {
      await updateMyProfile({
        displayName: displayName.trim() || user.displayName,
        bio: bio.trim(),
        statusQuote: statusQuote.trim(),
        birthday: birthday.trim(),
        city: city.trim(),
        loveLanguage,
        favoriteSong: favoriteSong.trim(),
        favoriteDrink: favoriteDrink.trim(),
        favoriteFlower: favoriteFlower.trim()
      });
      showToast(t.dashboard.savedToast);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleGenerateShareCard = async () => {
    if (!space || !user) return;
    setCardBusy(true);
    try {
      const blob = await renderRelationshipShareCard({
        theme,
        coupleTitle: effectiveTitle,
        motto: space.config.coupleMotto || '',
        nameA: user.displayName,
        nameB: partner?.displayName || '',
        startDateFormatted,
        daysTogether,
        coverPhotoUrl: space.config.coverPhotoUrl
      });
      if (cardPreviewUrl) URL.revokeObjectURL(cardPreviewUrl);
      const url = URL.createObjectURL(blob);
      setCardBlob(blob);
      setCardPreviewUrl(url);
      showToast(t.dashboard.cardSaved);
    } catch {
      showToast('Could not render card');
    } finally {
      setCardBusy(false);
    }
  };

  const handleDownloadCard = () => {
    if (!cardPreviewUrl) return;
    const a = document.createElement('a');
    a.href = cardPreviewUrl;
    a.download = `love-${daysTogether}-days.png`;
    a.click();
  };

  const handleShareNativeOrChat = async () => {
    if (!cardBlob || !space) return;
    try {
      const uploaded = await uploadMediaAsset(space.config.spaceId, 'photos', cardBlob, `milestone-${daysTogether}.png`);
      sendChatMessage({
        type: 'photo',
        mediaUrl: uploaded,
        text: `${effectiveTitle} · ${daysTogether === 1 ? t.home.dayTogetherOne : fmt(t.home.daysTogether, { days: daysTogether })} (${startDateFormatted})`
      });
      showToast(t.dashboard.cardSent);
    } catch {
      sendChatMessage({
        type: 'pulse',
        text: `${effectiveTitle} · ${daysTogether === 1 ? t.home.dayTogetherOne : fmt(t.home.daysTogether, { days: daysTogether })}`
      });
      showToast(t.dashboard.cardSent);
    }
  };

  const handleNativeShare = async () => {
    if (!cardBlob) return;
    try {
      const file = new File([cardBlob], `love-${daysTogether}-days.png`, { type: 'image/png' });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: effectiveTitle,
          text: `${effectiveTitle} · ${daysTogether} days`
        });
      } else {
        handleDownloadCard();
      }
    } catch {
      // user cancelled share
    }
  };

  const handleAiStory = async () => {
    if (!user || !partner) return;
    setStoryLoading(true);
    try {
      const res = await generateCoupleStory(
        {
          name: user.displayName,
          bio: user.bio,
          loveLanguage: user.loveLanguage ? t.loveLanguages[user.loveLanguage] : undefined,
          favoriteSong: user.favoriteSong,
          city: user.city
        },
        {
          name: partner.displayName,
          bio: partner.bio,
          loveLanguage: partner.loveLanguage ? t.loveLanguages[partner.loveLanguage] : undefined,
          favoriteSong: partner.favoriteSong,
          city: partner.city
        },
        daysTogether,
        space?.config.coupleMotto || '',
        lang
      );
      setAiStory(res);
    } finally {
      setStoryLoading(false);
    }
  };

  if (!user) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: SPATIAL_EASE }}
      className="space-y-5 pb-8"
    >
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <MotionSticker name="inLove" size={34} />
          <h1 className="font-display text-2xl font-semibold text-ink sm:text-3xl">
            {t.dashboard.title}
          </h1>
        </div>
      </div>

      {/* 1. Shared Couple Hero Banner */}
      <div className="border-beam-wrap rounded-[32px]">
        <BorderBeam />
        <SpotlightCard className="glass-strong rounded-[32px]">
        <div className="relative overflow-hidden">
          {space?.config.coverPhotoUrl ? (
            <img
              src={space.config.coverPhotoUrl}
              alt={effectiveTitle}
              className="h-44 w-full object-cover sm:h-52"
            />
          ) : (
            <div className="h-44 w-full bg-gradient-to-br from-rosefx/35 via-violetfx/30 to-peachfx/25 sm:h-52" />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />

          {/* Cover Upload & Edit buttons */}
          <div className="absolute end-3 top-3 flex items-center gap-2">
            <input
              ref={coverInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUploadCover(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => coverInputRef.current?.click()}
              disabled={uploadingPhoto === 'cover'}
              className="inline-flex items-center gap-1.5 rounded-full bg-black/50 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-md transition hover:bg-black/70"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span>{uploadingPhoto === 'cover' ? '…' : t.dashboard.uploadCover}</span>
            </button>
            {space && (
              <button
                type="button"
                onClick={() => setEditingCouple((v) => !v)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition hover:bg-black/70"
                aria-label={t.dashboard.coupleCard}
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Dual Avatars + Title Overlay */}
          <div className="absolute inset-x-4 bottom-4 flex flex-wrap items-end justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex -space-x-3 rtl:space-x-reverse">
                <AvatarOrb
                  name={user.displayName}
                  photoUrl={user.photoUrl}
                  gradient={user.avatarGradient}
                  size="lg"
                  online
                />
                {partner && (
                  <AvatarOrb
                    name={partner.displayName}
                    photoUrl={partner.photoUrl}
                    gradient={partner.avatarGradient}
                    size="lg"
                    online={Boolean(partnerPresence?.online)}
                  />
                )}
              </div>
              <div className="min-w-0 text-white">
                <h2 className="truncate font-display text-xl font-semibold drop-shadow sm:text-2xl">
                  {effectiveTitle}
                </h2>
                {space?.config.coupleMotto && (
                  <p className="truncate text-xs text-white/85 drop-shadow">
                    “{space.config.coupleMotto}”
                  </p>
                )}
                <p className="mt-0.5 text-[11px] text-white/75">
                  {startDateFormatted}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Live Relationship Counter & Share Actions */}
        <div className="p-4 sm:p-5">
          <div className="grid grid-cols-4 gap-2 sm:gap-3">
            {[
              { value: breakdown.years, label: t.dashboard.years },
              { value: breakdown.months, label: t.dashboard.months },
              { value: breakdown.days, label: t.dashboard.days },
              { value: breakdown.hours, label: t.dashboard.hours }
            ].map((cell) => (
              <div
                key={cell.label}
                className="surface-inset rounded-2xl px-2 py-3 text-center"
              >
                <p className="text-aurora font-display text-xl font-bold sm:text-2xl">
                  <NumberTicker value={cell.value} />
                </p>
                <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted sm:text-[11px]">
                  {cell.label}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleGenerateShareCard()}
              disabled={cardBusy}
              className="btn-aurora inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>{cardBusy ? '…' : t.dashboard.shareCard}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleAiStory()}
              disabled={storyLoading || !partner}
              className="surface-chip inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-ink hover:border-violetfx/45 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-violetfx" />
              <span>{storyLoading ? '…' : t.dashboard.aiStoryBtn}</span>
            </button>
          </div>

          {/* Inline Couple Editor */}
          {editingCouple && (
            <div className="surface-inset mt-4 space-y-3 rounded-2xl p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted">
                    {t.dashboard.coupleTitle}
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={coupleTitle}
                    onChange={(e) => setCoupleTitle(e.target.value)}
                    placeholder={t.dashboard.coupleTitlePlaceholder}
                    className="glass-input w-full rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted">
                    {t.dashboard.relationshipStart}
                  </label>
                  <input
                    type="date"
                    value={anniversaryDate}
                    onChange={(e) => setAnniversaryDate(e.target.value)}
                    className="glass-input w-full rounded-xl px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted">
                  {t.dashboard.coupleMotto}
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={coupleMotto}
                  onChange={(e) => setCoupleMotto(e.target.value)}
                  placeholder={t.dashboard.coupleMottoPlaceholder}
                  className="glass-input w-full rounded-xl px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingCouple(false)}
                  className="surface-chip rounded-full px-4 py-1.5 text-xs text-muted"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="button"
                  onClick={handleSaveCouple}
                  className="btn-aurora rounded-full px-4 py-1.5 text-xs font-semibold"
                >
                  {t.dashboard.saveCouple}
                </button>
              </div>
            </div>
          )}

          {/* Share Card Preview */}
          {cardPreviewUrl && (
            <div className="surface-inset mt-4 flex flex-col items-center gap-3 rounded-2xl p-4 sm:flex-row sm:items-start">
              <img
                src={cardPreviewUrl}
                alt={t.dashboard.shareCard}
                className="h-52 w-auto rounded-2xl border border-white/15 object-cover shadow-card"
              />
              <div className="flex w-full flex-1 flex-col gap-2">
                <p className="font-display text-base font-semibold text-ink">
                  {effectiveTitle}
                </p>
                <p className="text-xs text-muted">
                  {daysTogether === 1 ? t.home.dayTogetherOne : fmt(t.home.daysTogether, { days: daysTogether })} · {startDateFormatted}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadCard}
                    className="btn-aurora inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t.dashboard.downloadCard}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShareNativeOrChat()}
                    className="surface-chip inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-ink"
                  >
                    <Send className="h-3.5 w-3.5 text-rosefx" />
                    <span>{t.dashboard.shareToChat}</span>
                  </button>
                  {typeof navigator !== 'undefined' && 'share' in navigator && (
                    <button
                      type="button"
                      onClick={() => void handleNativeShare()}
                      className="surface-chip inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-ink"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      <span>{t.dashboard.shareCard}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* AI Relationship Story Result */}
          {aiStory && (
            <div className="mt-4 rounded-2xl border border-violetfx/30 bg-violetfx/10 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 font-display text-base font-semibold text-ink">
                  <Sparkles className="h-4 w-4 text-rosefx" />
                  <span>{aiStory.title || t.dashboard.aiStoryTitle}</span>
                </p>
                <span className="surface-chip rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-muted">
                  {aiStory.source === 'gemini' ? t.home.aiLive : t.home.aiOffline}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-ink/90 sm:text-sm">
                {aiStory.story}
              </p>
              {aiStory.loveTips.length > 0 && (
                <ul className="mt-3 space-y-1.5 border-t theme-divider pt-2.5">
                  {aiStory.loveTips.map((tip, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-muted">
                      <Heart className="mt-0.5 h-3 w-3 shrink-0 text-rosefx" />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </SpotlightCard>
      </div>

      {/* 2. Stats & Milestones Row */}
      <BlurFade delay={0.05} className="grid gap-4 lg:grid-cols-12">
        <SpotlightCard className="glass-panel rounded-3xl p-4 lg:col-span-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            {t.dashboard.statsHeading}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            {[
              { label: t.dashboard.statDays, val: daysTogether },
              { label: t.dashboard.statMessages, val: space?.messages.length || 0 },
              { label: t.dashboard.statLetters, val: space?.envelopes.length || 0 },
              { label: t.dashboard.statMemories, val: space?.memories.length || 0 }
            ].map((s) => (
              <div key={s.label} className="surface-inset rounded-2xl p-3 text-center">
                <p className="text-aurora font-display text-2xl font-bold">
                  <NumberTicker value={s.val} />
                </p>
                <p className="text-[11px] text-muted">{s.label}</p>
              </div>
            ))}
          </div>
        </SpotlightCard>

        <div className="glass-panel rounded-3xl p-4 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              <Trophy className="h-3.5 w-3.5 text-peachfx" />
              <span>{t.dashboard.milestonesHeading}</span>
            </p>
            <span className="text-xs font-semibold text-rosefx">
              {fmt(t.home.nextMilestone, {
                days: Math.max(0, nextMilestone - daysTogether),
                target: nextMilestone
              })}
            </span>
          </div>

          <div className="surface-inset mt-3 h-2.5 w-full overflow-hidden rounded-full">
            <div
              className="h-full rounded-full bg-gradient-to-r from-rosefx via-violetfx to-peachfx transition-all duration-700"
              style={{ width: `${milestoneProgress}%` }}
            />
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {MILESTONES.map((m) => {
              const reached = daysTogether >= m;
              return (
                <span
                  key={m}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold ${
                    reached
                      ? 'bg-gradient-to-r from-rosefx/25 to-violetfx/25 text-ink ring-1 ring-rosefx/40'
                      : 'surface-inset text-muted'
                  }`}
                >
                  {reached && <Check className="h-3 w-3 text-mintfx" />}
                  {m}d
                </span>
              );
            })}
          </div>
        </div>
      </BlurFade>
      <div className="grid gap-5 lg:grid-cols-12">
        {/* My Personal Dashboard */}
        <form
          onSubmit={handleSaveProfile}
          className="glass-panel rounded-[28px] p-5 space-y-4 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative">
                <AvatarOrb
                  name={displayName || user.displayName}
                  photoUrl={user.photoUrl}
                  gradient={user.avatarGradient}
                  size="lg"
                  online
                />
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleUploadAvatar(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={uploadingPhoto === 'avatar'}
                  aria-label={t.dashboard.uploadPhoto}
                  className="btn-aurora absolute -bottom-1 -end-1 flex h-7 w-7 items-center justify-center rounded-full shadow-card"
                >
                  <Camera className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="min-w-0">
                <h3 className="font-display text-lg font-semibold text-ink">
                  {t.dashboard.myProfile}
                </h3>
                <p dir="ltr" className="truncate text-xs text-muted">
                  @{user.username}
                </p>
              </div>
            </div>

            {myBdayDays !== null && (
              <span className="inline-flex items-center gap-1 rounded-full border border-peachfx/35 bg-peachfx/15 px-3 py-1 text-[11px] font-semibold text-ink">
                <Cake className="h-3.5 w-3.5 text-peachfx" />
                <span>
                  {myBdayDays === 0
                    ? t.dashboard.birthdayToday
                    : fmt(t.dashboard.birthdayIn, { days: myBdayDays })}
                </span>
              </span>
            )}
          </div>

          {/* Connected Google / Email Account Identity Strip */}
          <div className="surface-inset flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs">
            <div className="flex min-w-0 items-center gap-2.5">
              {authProvider === 'google' ? (
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white shadow-sm">
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.96H1.26v3.1A12 12 0 0 0 12 24z" />
                    <path fill="#FBBC05" d="M5.27 14.29a7.2 7.2 0 0 1 0-4.58v-3.1H1.26a12 12 0 0 0 0 10.78l4.01-3.1z" />
                    <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.26 6.61l4.01 3.1C6.22 6.86 8.87 4.75 12 4.75z" />
                  </svg>
                </span>
              ) : (
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violetfx/20 text-violetfx">
                  <Mail className="h-3.5 w-3.5" />
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate text-[11px] font-semibold text-ink">
                  {authProvider === 'google' ? t.dashboard.connectedGoogle : t.dashboard.connectedEmail}
                </p>
                {user.email && (
                  <p dir="ltr" className="truncate text-[10px] text-muted text-start">
                    {user.email}
                  </p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {user.username && (
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(`@${user.username}`);
                    setCopiedUser(true);
                    window.setTimeout(() => setCopiedUser(false), 1500);
                  }}
                  aria-label={t.common.copy}
                  className="surface-chip inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold text-ink"
                >
                  {copiedUser ? <Check className="h-3 w-3 text-mintfx" /> : <Copy className="h-3 w-3" />}
                  <span dir="ltr">@{user.username}</span>
                </button>
              )}
              {authProvider === 'google' && (
                <button
                  type="button"
                  data-testid="sync-google-btn"
                  disabled={syncingGoogle}
                  onClick={() => {
                    setSyncingGoogle(true);
                    void syncFromGoogleAccount().finally(() => setSyncingGoogle(false));
                  }}
                  className="surface-chip inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold text-rosefx hover:border-rosefx/45 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3 w-3 ${syncingGoogle ? 'animate-spin' : ''}`} />
                  <span>{t.dashboard.syncGoogle}</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted">
                {t.username.nameLabel}
              </label>
              <input
                type="text"
                maxLength={60}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="glass-input w-full rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted">
                {t.dashboard.birthday}
              </label>
              <input
                type="date"
                value={birthday}
                onChange={(e) => setBirthday(e.target.value)}
                className="glass-input w-full rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-muted">
              {t.dashboard.statusQuote}
            </label>
            <input
              type="text"
              maxLength={140}
              value={statusQuote}
              onChange={(e) => setStatusQuote(e.target.value)}
              placeholder={t.dashboard.statusQuotePlaceholder}
              className="glass-input w-full rounded-xl px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-muted">
              {t.dashboard.bio}
            </label>
            <textarea
              rows={2}
              maxLength={220}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder={t.dashboard.bioPlaceholder}
              className="glass-input w-full rounded-xl px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[11px] font-semibold text-muted">
              {t.dashboard.loveLanguage}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {LOVE_LANGUAGE_KEYS.map((key) => {
                const active = loveLanguage === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setLoveLanguage(active ? undefined : key)}
                    className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                      active ? 'btn-aurora' : 'surface-chip text-muted hover:text-ink'
                    }`}
                  >
                    {t.loveLanguages[key]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-muted">
                <MapPin className="h-3 w-3 text-rosefx" />
                {t.dashboard.city}
              </label>
              <input
                type="text"
                maxLength={60}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="glass-input w-full rounded-xl px-3.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-muted">
                <Music className="h-3 w-3 text-violetfx" />
                {t.dashboard.favoriteSong}
              </label>
              <input
                type="text"
                maxLength={100}
                value={favoriteSong}
                onChange={(e) => setFavoriteSong(e.target.value)}
                className="glass-input w-full rounded-xl px-3.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-muted">
                <Coffee className="h-3 w-3 text-peachfx" />
                {t.dashboard.favoriteDrink}
              </label>
              <input
                type="text"
                maxLength={60}
                value={favoriteDrink}
                onChange={(e) => setFavoriteDrink(e.target.value)}
                className="glass-input w-full rounded-xl px-3.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-muted">
                <Flower2 className="h-3 w-3 text-rosefx" />
                {t.dashboard.favoriteFlower}
              </label>
              <input
                type="text"
                maxLength={60}
                value={favoriteFlower}
                onChange={(e) => setFavoriteFlower(e.target.value)}
                className="glass-input w-full rounded-xl px-3.5 py-2 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={savingProfile}
              className="btn-aurora flex-1 rounded-full py-2.5 text-sm font-semibold disabled:opacity-60"
            >
              {savingProfile ? t.common.loading : t.dashboard.saveProfile}
            </button>
            <button
              type="button"
              onClick={() => openSettings('account')}
              className="surface-chip inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold text-ink hover:border-rosefx/45"
            >
              <Settings2 className="h-3.5 w-3.5 text-muted" />
              <span>{t.dashboard.openSettings}</span>
            </button>
          </div>
        </form>

        {/* Partner Live Dashboard Card */}
        <div className="glass-panel flex flex-col justify-between rounded-[28px] p-5 space-y-4 lg:col-span-5">
          {partner ? (
            <>
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <AvatarOrb
                      name={partner.displayName}
                      photoUrl={partner.photoUrl}
                      gradient={partner.avatarGradient}
                      size="lg"
                      online={Boolean(partnerPresence?.online)}
                    />
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-rosefx">
                        {fmt(t.dashboard.partnerAbout, { name: partner.displayName })}
                      </p>
                      <h3 className="truncate font-display text-lg font-semibold text-ink">
                        {partner.displayName}
                      </h3>
                      <p dir="ltr" className="truncate text-xs text-muted">
                        @{partner.username}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Live Mood + Energy */}
                {partnerPresence && (
                  <div className="surface-inset rounded-2xl p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-ink">
                        {fmt(t.home.partnerMood, {
                          name: partner.displayName,
                          mood: t.moods[partnerPresence.mood]
                        })}
                      </span>
                      <span className="text-[11px] font-semibold text-rosefx tabular-nums">
                        {partnerPresence.energy}%
                      </span>
                    </div>
                    <div className="surface-inset h-1.5 w-full overflow-hidden rounded-full">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-rosefx to-violetfx"
                        style={{ width: `${partnerPresence.energy}%` }}
                      />
                    </div>
                  </div>
                )}

                {partnerBdayDays !== null && (
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-peachfx/35 bg-peachfx/15 px-3 py-1 text-[11px] font-semibold text-ink">
                    <Cake className="h-3.5 w-3.5 text-peachfx" />
                    <span>
                      {partnerBdayDays === 0
                        ? t.dashboard.birthdayToday
                        : fmt(t.dashboard.birthdayIn, { days: partnerBdayDays })}
                    </span>
                  </div>
                )}

                {partner.statusQuote && (
                  <p className="rounded-2xl border border-rosefx/20 bg-rosefx/10 px-3.5 py-2.5 text-xs italic text-ink">
                    “{partner.statusQuote}”
                  </p>
                )}

                {partner.bio && (
                  <p className="text-xs leading-relaxed text-ink/90">{partner.bio}</p>
                )}

                {hasPartnerDetails ? (
                  <div className="grid gap-2 text-xs">
                    {partner.loveLanguage && (
                      <div className="surface-inset flex items-center justify-between gap-2 rounded-xl px-3 py-2">
                        <span className="text-muted">{t.dashboard.loveLanguage}</span>
                        <span className="font-semibold text-ink">
                          {t.loveLanguages[partner.loveLanguage]}
                        </span>
                      </div>
                    )}
                    {partner.city && (
                      <div className="surface-inset flex items-center justify-between gap-2 rounded-xl px-3 py-2">
                        <span className="flex items-center gap-1 text-muted">
                          <MapPin className="h-3 w-3 text-rosefx" />
                          {t.dashboard.city}
                        </span>
                        <span className="font-semibold text-ink">{partner.city}</span>
                      </div>
                    )}
                    {partner.favoriteSong && (
                      <div className="surface-inset flex items-center justify-between gap-2 rounded-xl px-3 py-2">
                        <span className="flex items-center gap-1 text-muted">
                          <Music className="h-3 w-3 text-violetfx" />
                          {t.dashboard.favoriteSong}
                        </span>
                        <span className="truncate font-semibold text-ink">{partner.favoriteSong}</span>
                      </div>
                    )}
                    {partner.favoriteDrink && (
                      <div className="surface-inset flex items-center justify-between gap-2 rounded-xl px-3 py-2">
                        <span className="flex items-center gap-1 text-muted">
                          <Coffee className="h-3 w-3 text-peachfx" />
                          {t.dashboard.favoriteDrink}
                        </span>
                        <span className="truncate font-semibold text-ink">{partner.favoriteDrink}</span>
                      </div>
                    )}
                    {partner.favoriteFlower && (
                      <div className="surface-inset flex items-center justify-between gap-2 rounded-xl px-3 py-2">
                        <span className="flex items-center gap-1 text-muted">
                          <Flower2 className="h-3 w-3 text-rosefx" />
                          {t.dashboard.favoriteFlower}
                        </span>
                        <span className="truncate font-semibold text-ink">{partner.favoriteFlower}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="surface-inset flex flex-col items-center justify-center gap-2 rounded-2xl p-5 text-center">
                    <MotionSticker name="hug" size={52} />
                    <p className="text-xs font-medium text-muted">{partner.displayName}</p>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('chat')}
                className="btn-aurora flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-sm font-semibold"
              >
                <MessageCircle className="h-4 w-4" />
                <span>{fmt(t.dashboard.sendSweetNote, { name: partner.displayName })}</span>
              </button>
            </>
          ) : (
            <p className="text-sm text-muted">{t.connect.sub}</p>
          )}
        </div>
      </div>

      {/* Shared Rhythm Calendar & Smart Countdowns (Wave-2 #8) */}
      <RhythmPanel />
    </motion.div>
  );
};
