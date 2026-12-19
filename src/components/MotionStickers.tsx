import React, { useId } from 'react';
import { motion } from 'framer-motion';
import type { Lang } from '../types';

export type StickerKey =
  | 'inLove'
  | 'missingYou'
  | 'cozy'
  | 'playful'
  | 'hug'
  | 'calm'
  | 'letter'
  | 'capsule'
  | 'gift'
  | 'vinyl'
  | 'camera'
  | 'aiSpark'
  | 'kiss'
  | 'coffee'
  | 'bouquet'
  | 'night'
  | 'hugSend'
  | 'fire';

export const CHAT_STICKERS: { key: StickerKey; labels: Record<Lang, string> }[] = [
  { key: 'inLove', labels: { en: 'Love', fa: 'عشق', it: 'Amore', tr: 'Aşk' } },
  { key: 'kiss', labels: { en: 'Kiss', fa: 'بوسه', it: 'Bacio', tr: 'Öpücük' } },
  { key: 'hugSend', labels: { en: 'Hug', fa: 'بغل', it: 'Abbraccio', tr: 'Sarıl' } },
  { key: 'cozy', labels: { en: 'Cozy', fa: 'آرام', it: 'Caldo', tr: 'Huzur' } },
  { key: 'coffee', labels: { en: 'Coffee', fa: 'قهوه', it: 'Caffè', tr: 'Kahve' } },
  { key: 'bouquet', labels: { en: 'Rose', fa: 'گل', it: 'Rosa', tr: 'Gül' } },
  { key: 'night', labels: { en: 'Night', fa: 'شب', it: 'Notte', tr: 'Gece' } },
  { key: 'fire', labels: { en: 'Spark', fa: 'شرر', it: 'Fuoco', tr: 'Ateş' } },
  { key: 'missingYou', labels: { en: 'Miss', fa: 'دلتنگی', it: 'Manchi', tr: 'Özledim' } },
  { key: 'playful', labels: { en: 'Joy', fa: 'شادی', it: 'Gioia', tr: 'Neşe' } },
  { key: 'calm', labels: { en: 'Calm', fa: 'ملایم', it: 'Calma', tr: 'Sakin' } },
  { key: 'gift', labels: { en: 'Gift', fa: 'هدیه', it: 'Regalo', tr: 'Hediye' } }
];

export const STICKER_KEYS: StickerKey[] = [
  'inLove',
  'missingYou',
  'cozy',
  'playful',
  'hug',
  'calm',
  'letter',
  'capsule',
  'gift',
  'vinyl',
  'camera',
  'aiSpark',
  'kiss',
  'coffee',
  'bouquet',
  'night',
  'hugSend',
  'fire'
];

export interface MotionStickerProps {
  name: StickerKey;
  size?: number;
  className?: string;
  active?: boolean;
}

/**
 * Bespoke animated glossy SVG + Framer Motion glass stickers inspired by pqoqubbw/icons.
 * Pure inline SVG with unique per-instance gradient IDs (zero collisions, 60fps, ~6 KB gzip).
 */
export const MotionSticker: React.FC<MotionStickerProps> = ({
  name,
  size = 40,
  className = '',
  active = false
}) => {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const g1 = `${uid}_g1`;
  const g2 = `${uid}_g2`;
  const g3 = `${uid}_g3`;

  const wrapperScale = active ? 1.08 : 1;

  return (
    <motion.span
      className={`inline-flex shrink-0 select-none items-center justify-center ${className}`}
      style={{ width: size, height: size }}
      animate={{ scale: wrapperScale }}
      whileHover={{ scale: wrapperScale * 1.12, rotate: name === 'gift' ? 5 : name === 'cozy' ? -3 : 0 }}
      transition={{ type: 'spring', stiffness: 360, damping: 20 }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 64 64"
        width={size}
        height={size}
        fill="none"
        className="overflow-visible drop-shadow-[0_4px_12px_rgba(232,106,141,0.22)]"
      >
        {name === 'inLove' && (
          <>
            <defs>
              <radialGradient id={g1} cx="35%" cy="28%" r="72%">
                <stop offset="0%" stopColor="#ffc4d6" />
                <stop offset="48%" stopColor="#f45d8f" />
                <stop offset="100%" stopColor="#8b5cf6" />
              </radialGradient>
              <linearGradient id={g2} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
              </linearGradient>
            </defs>
            <motion.g
              style={{ transformOrigin: '32px 34px' }}
              animate={{ scale: [1, 1.12, 1, 1.07, 1] }}
              transition={{ duration: 1.7, repeat: Infinity, ease: 'easeInOut' }}
            >
              <path
                d="M32 54C32 54 10 40.5 10 24.5C10 17.6 15.4 12 22.2 12C26.3 12 29.9 14.1 32 17.4C34.1 14.1 37.7 12 41.8 12C48.6 12 54 17.6 54 24.5C54 40.5 32 54 32 54Z"
                fill={`url(#${g1})`}
              />
              <ellipse cx="22" cy="21" rx="6" ry="3.2" transform="rotate(-24 22 21)" fill={`url(#${g2})`} />
            </motion.g>
            <motion.path
              d="M52 10L53.5 14L57.5 15.5L53.5 17L52 21L50.5 17L46.5 15.5L50.5 14L52 10Z"
              fill="#fde68a"
              animate={{ scale: [0.5, 1.15, 0.5], opacity: [0.3, 1, 0.3], rotate: [0, 45, 90] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '52px 15.5px' }}
            />
            <motion.circle
              cx="11"
              cy="17"
              r="2.4"
              fill="#fbcfe8"
              animate={{ opacity: [0.2, 0.95, 0.2], y: [1, -2, 1] }}
              transition={{ duration: 2.6, repeat: Infinity }}
            />
          </>
        )}

        {name === 'missingYou' && (
          <>
            <defs>
              <linearGradient id={g1} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#e0e7ff" />
                <stop offset="55%" stopColor="#93c5fd" />
                <stop offset="100%" stopColor="#8b5cf6" />
              </linearGradient>
              <linearGradient id={g2} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f8fafc" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#c4b5fd" stopOpacity="0.7" />
              </linearGradient>
            </defs>
            <motion.path
              d="M40 12A18 18 0 1 0 51 42A14 14 0 1 1 40 12Z"
              fill={`url(#${g1})`}
              style={{ transformOrigin: '32px 30px' }}
              animate={{ rotate: [-5, 5, -5] }}
              transition={{ duration: 4.4, repeat: Infinity, ease: 'easeInOut' }}
            />
            <motion.path
              d="M17 44C14 44 12 41.8 12 39C12 36.4 14 34.3 16.5 34C17.4 30.5 20.6 28 24.4 28C28.8 28 32.4 31.5 32.5 35.8C34.5 36.2 36 38 36 40.2C36 42.3 34.2 44 32 44H17Z"
              fill={`url(#${g2})`}
              animate={{ x: [-2, 3, -2] }}
              transition={{ duration: 5.2, repeat: Infinity, ease: 'easeInOut' }}
            />
            <motion.circle
              cx="49"
              cy="17"
              r="2.4"
              fill="#fde68a"
              animate={{ opacity: [0.3, 1, 0.3], scale: [0.7, 1.2, 0.7] }}
              transition={{ duration: 1.9, repeat: Infinity }}
              style={{ transformOrigin: '49px 17px' }}
            />
            <motion.circle
              cx="14"
              cy="20"
              r="1.7"
              fill="#f9a8d4"
              animate={{ opacity: [0.9, 0.25, 0.9] }}
              transition={{ duration: 2.5, repeat: Infinity }}
            />
          </>
        )}

        {name === 'cozy' && (
          <>
            <defs>
              <linearGradient id={g1} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fde68a" />
                <stop offset="55%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#f472b6" />
              </linearGradient>
              <linearGradient id={g2} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fff7ed" />
                <stop offset="100%" stopColor="#fdba74" />
              </linearGradient>
            </defs>
            <ellipse cx="30" cy="51" rx="20" ry="4.5" fill={`url(#${g1})`} fillOpacity="0.45" />
            <motion.path
              d="M23 19C21 15 25 13 23 9"
              stroke="#fde68a"
              strokeWidth="2.4"
              strokeLinecap="round"
              animate={{ y: [0, -5, 0], opacity: [0.25, 0.95, 0.25] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
            />
            <motion.path
              d="M32 18C30 14 34 11 32 7"
              stroke="#fbcfe8"
              strokeWidth="2.4"
              strokeLinecap="round"
              animate={{ y: [0, -6, 0], opacity: [0.3, 1, 0.3] }}
              transition={{ duration: 2.8, delay: 0.4, repeat: Infinity, ease: 'easeInOut' }}
            />
            <motion.path
              d="M40 20C38 16 42 14 40 10"
              stroke="#fde68a"
              strokeWidth="2.1"
              strokeLinecap="round"
              animate={{ y: [0, -4, 0], opacity: [0.2, 0.85, 0.2] }}
              transition={{ duration: 2.2, delay: 0.8, repeat: Infinity, ease: 'easeInOut' }}
            />
            <path d="M44 30H48C51.5 30 53.5 32.5 53.5 35.5C53.5 38.5 51.5 41 48 41H44" stroke={`url(#${g1})`} strokeWidth="4" strokeLinecap="round" />
            <path d="M15 27H45V38C45 45.2 38.7 51 30 51C21.3 51 15 45.2 15 38V27Z" fill={`url(#${g1})`} />
            <ellipse cx="30" cy="27" rx="15" ry="3.8" fill={`url(#${g2})`} />
          </>
        )}

        {name === 'playful' && (
          <>
            <defs>
              <radialGradient id={g1} cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="50%" stopColor="#34d399" />
                <stop offset="100%" stopColor="#8b5cf6" />
              </radialGradient>
            </defs>
            <motion.path
              d="M32 9L38.2 23.2L53.5 24.6L41.8 34.8L45.4 50L32 41.8L18.6 50L22.2 34.8L10.5 24.6L25.8 23.2L32 9Z"
              fill={`url(#${g1})`}
              style={{ transformOrigin: '32px 32px' }}
              animate={{ rotate: [-6, 6, -6], scale: [0.96, 1.07, 0.96] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
            />
            <motion.circle cx="14" cy="14" r="3" fill="#f472b6" animate={{ scale: [0.6, 1.2, 0.6], y: [0, -3, 0] }} transition={{ duration: 1.8, repeat: Infinity }} />
            <motion.circle cx="52" cy="46" r="2.6" fill="#fde68a" animate={{ scale: [0.7, 1.25, 0.7], x: [0, 2, 0] }} transition={{ duration: 1.6, delay: 0.3, repeat: Infinity }} />
          </>
        )}

        {name === 'hug' && (
          <>
            <defs>
              <radialGradient id={g1} cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#fecdd3" />
                <stop offset="100%" stopColor="#e86a8d" />
              </radialGradient>
              <radialGradient id={g2} cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#fef3c7" />
                <stop offset="100%" stopColor="#f59e0b" />
              </radialGradient>
            </defs>
            <motion.circle
              cx="32"
              cy="32"
              r="22"
              stroke="#f9a8d4"
              strokeWidth="2"
              animate={{ scale: [0.85, 1.15, 0.85], opacity: [0.55, 0.12, 0.55] }}
              transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '32px 32px' }}
            />
            <motion.circle
              cx="24"
              cy="33"
              r="14"
              fill={`url(#${g1})`}
              animate={{ x: [0, 3.5, 0] }}
              transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
            />
            <motion.circle
              cx="40"
              cy="33"
              r="14"
              fill={`url(#${g2})`}
              fillOpacity="0.88"
              animate={{ x: [0, -3.5, 0] }}
              transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
            />
          </>
        )}

        {name === 'calm' && (
          <>
            <defs>
              <radialGradient id={g1} cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="#e0f2fe" />
                <stop offset="55%" stopColor="#7dd3fc" />
                <stop offset="100%" stopColor="#818cf8" />
              </radialGradient>
            </defs>
            {[11, 18, 25].map((r, i) => (
              <motion.circle
                key={r}
                cx="32"
                cy="32"
                r={r}
                stroke="#7dd3fc"
                strokeWidth={i === 0 ? 0 : 1.8}
                fill={i === 0 ? `url(#${g1})` : 'none'}
                style={{ transformOrigin: '32px 32px' }}
                animate={{
                  scale: i === 0 ? [0.92, 1.1, 0.92] : [0.88, 1.14, 0.88],
                  opacity: i === 0 ? [0.9, 1, 0.9] : [0.7, 0.16, 0.7]
                }}
                transition={{ duration: 3.4, delay: i * 0.45, repeat: Infinity, ease: 'easeInOut' }}
              />
            ))}
          </>
        )}

        {name === 'letter' && (
          <>
            <defs>
              <linearGradient id={g1} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fdf2f8" />
                <stop offset="100%" stopColor="#f5d0fe" />
              </linearGradient>
              <radialGradient id={g2} cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="100%" stopColor="#d97706" />
              </radialGradient>
            </defs>
            <motion.g
              style={{ transformOrigin: '32px 34px' }}
              animate={{ y: [0, -3.5, 0], rotate: [-1.5, 1.5, -1.5] }}
              transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
            >
              <rect x="9" y="18" width="46" height="31" rx="7" fill={`url(#${g1})`} />
              <path d="M11 21L32 37L53 21" stroke="#c084fc" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              <motion.circle
                cx="32"
                cy="35"
                r="6.5"
                fill={`url(#${g2})`}
                animate={{ scale: [1, 1.12, 1] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                style={{ transformOrigin: '32px 35px' }}
              />
              <path d="M32 38C32 38 28.5 35.8 28.5 33.7C28.5 32.6 29.4 31.8 30.4 31.8C31.1 31.8 31.7 32.2 32 32.7C32.3 32.2 32.9 31.8 33.6 31.8C34.6 31.8 35.5 32.6 35.5 33.7C35.5 35.8 32 38 32 38Z" fill="#fff7ed" />
            </motion.g>
          </>
        )}

        {name === 'capsule' && (
          <>
            <defs>
              <linearGradient id={g1} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#c4b5fd" />
                <stop offset="100%" stopColor="#38bdf8" />
              </linearGradient>
              <linearGradient id={g2} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fde68a" />
                <stop offset="100%" stopColor="#f472b6" />
              </linearGradient>
            </defs>
            <rect x="18" y="9" width="28" height="4" rx="2" fill={`url(#${g1})`} />
            <rect x="18" y="51" width="28" height="4" rx="2" fill={`url(#${g1})`} />
            <path d="M21 13C21 24 30 28 32 32C30 36 21 40 21 51H43C43 40 34 36 32 32C34 28 43 24 43 13H21Z" fill="#e0e7ff" fillOpacity="0.22" stroke={`url(#${g1})`} strokeWidth="2.4" />
            <motion.circle cx="32" cy="30" r="2.2" fill={`url(#${g2})`} animate={{ y: [0, 14, 0], opacity: [1, 0.25, 1] }} transition={{ duration: 2.2, repeat: Infinity }} />
            <path d="M25 48H39C38 43.5 35 41.5 32 41.5C29 41.5 26 43.5 25 48Z" fill={`url(#${g2})`} />
          </>
        )}

        {name === 'gift' && (
          <>
            <defs>
              <linearGradient id={g1} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#f472b6" />
                <stop offset="100%" stopColor="#8b5cf6" />
              </linearGradient>
              <linearGradient id={g2} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="100%" stopColor="#f59e0b" />
              </linearGradient>
            </defs>
            <rect x="13" y="28" width="38" height="25" rx="6" fill={`url(#${g1})`} />
            <rect x="29" y="28" width="6" height="25" fill={`url(#${g2})`} />
            <motion.g
              animate={{ y: [0, -3.5, 0], rotate: [0, -2.5, 2.5, 0] }}
              transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '32px 24px' }}
            >
              <rect x="10" y="20" width="44" height="9" rx="4" fill="#fb7185" />
              <path d="M32 20C27 12 20 12 21 17C22 20 28 20 32 20ZM32 20C37 12 44 12 43 17C42 20 36 20 32 20Z" fill={`url(#${g2})`} />
            </motion.g>
          </>
        )}

        {name === 'vinyl' && (
          <>
            <defs>
              <radialGradient id={g1} cx="35%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#f472b6" />
                <stop offset="50%" stopColor="#8b5cf6" />
                <stop offset="100%" stopColor="#38bdf8" />
              </radialGradient>
            </defs>
            <motion.g
              style={{ transformOrigin: '32px 32px' }}
              animate={{ rotate: 360 }}
              transition={{ duration: 5.5, repeat: Infinity, ease: 'linear' }}
            >
              <circle cx="32" cy="32" r="22" fill="#181825" stroke={`url(#${g1})`} strokeWidth="2.5" />
              <circle cx="32" cy="32" r="16" stroke="rgba(255,255,255,0.16)" strokeWidth="1.2" />
              <circle cx="32" cy="32" r="11" stroke="rgba(255,255,255,0.12)" strokeWidth="1.2" />
              <circle cx="32" cy="32" r="8" fill={`url(#${g1})`} />
              <circle cx="32" cy="32" r="2.8" fill="#0a0a0f" />
            </motion.g>
            <motion.path
              d="M49 12V22M49 12L56 10V19"
              stroke="#fde68a"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              animate={{ y: [2, -3, 2], opacity: [0.5, 1, 0.5] }}
              transition={{ duration: 2.1, repeat: Infinity }}
            />
          </>
        )}

        {name === 'camera' && (
          <>
            <defs>
              <linearGradient id={g1} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fda4af" />
                <stop offset="100%" stopColor="#8b5cf6" />
              </linearGradient>
              <radialGradient id={g2} cx="35%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#e0f2fe" />
                <stop offset="60%" stopColor="#6366f1" />
                <stop offset="100%" stopColor="#1e1b4b" />
              </radialGradient>
            </defs>
            <rect x="9" y="18" width="46" height="32" rx="9" fill={`url(#${g1})`} />
            <rect x="21" y="12" width="16" height="7" rx="3" fill="#f9a8d4" />
            <circle cx="32" cy="34" r="10.5" fill="#fff" fillOpacity="0.88" />
            <circle cx="32" cy="34" r="7.5" fill={`url(#${g2})`} />
            <motion.circle
              cx="46"
              cy="25"
              r="3"
              fill="#fef08a"
              animate={{ opacity: [0.35, 1, 0.35], scale: [0.8, 1.35, 0.8] }}
              transition={{ duration: 2, repeat: Infinity }}
              style={{ transformOrigin: '46px 25px' }}
            />
          </>
        )}

        {name === 'aiSpark' && (
          <>
            <defs>
              <linearGradient id={g1} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fde68a" />
                <stop offset="46%" stopColor="#f472b6" />
                <stop offset="100%" stopColor="#8b5cf6" />
              </linearGradient>
              <radialGradient id={g2} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#f472b6" stopOpacity="0.6" />
                <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
              </radialGradient>
            </defs>
            <circle cx="32" cy="32" r="24" fill={`url(#${g2})`} />
            <motion.path
              d="M32 7C33.8 22 42 30.2 57 32C42 33.8 33.8 42 32 57C30.2 42 22 33.8 7 32C22 30.2 30.2 22 32 7Z"
              fill={`url(#${g1})`}
              style={{ transformOrigin: '32px 32px' }}
              animate={{ scale: [0.92, 1.07, 0.92], rotate: [0, 8, 0, -8, 0] }}
              transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
            />
            <motion.circle cx="50" cy="14" r="3" fill="#fde68a" animate={{ scale: [0.4, 1.15, 0.4], opacity: [0.25, 1, 0.25] }} transition={{ duration: 1.9, repeat: Infinity }} style={{ transformOrigin: '50px 14px' }} />
            <motion.circle cx="15" cy="49" r="2.4" fill="#c4b5fd" animate={{ scale: [0.5, 1.2, 0.5], opacity: [0.3, 1, 0.3] }} transition={{ duration: 2.3, delay: 0.5, repeat: Infinity }} style={{ transformOrigin: '15px 49px' }} />
          </>
        )}

        {name === 'kiss' && (
          <>
            <defs>
              <linearGradient id={g1} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fda4af" />
                <stop offset="100%" stopColor="#e11d48" />
              </linearGradient>
            </defs>
            <motion.path
              d="M12 34C17 24 26 24 32 29C38 24 47 24 52 34C46 43 38 45 32 45C26 45 18 43 12 34Z"
              fill={`url(#${g1})`}
              style={{ transformOrigin: '32px 35px' }}
              animate={{ scale: [1, 1.1, 1] }}
              transition={{ duration: 1.9, repeat: Infinity, ease: 'easeInOut' }}
            />
            <motion.path
              d="M44 21C44 21 39 17.6 39 14.3C39 12.6 40.4 11.4 42 11.4C42.9 11.4 43.6 11.9 44 12.5C44.4 11.9 45.1 11.4 46 11.4C47.6 11.4 49 12.6 49 14.3C49 17.6 44 21 44 21Z"
              fill="#f472b6"
              animate={{ y: [0, -8, -12], opacity: [0, 1, 0], scale: [0.6, 1.1, 0.7] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeOut' }}
              style={{ transformOrigin: '44px 16px' }}
            />
          </>
        )}

        {name === 'coffee' && (
          <>
            <defs>
              <linearGradient id={g1} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fde68a" />
                <stop offset="100%" stopColor="#b45309" />
              </linearGradient>
              <linearGradient id={g2} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fbcfe8" />
                <stop offset="100%" stopColor="#e11d48" />
              </linearGradient>
            </defs>
            <motion.path d="M12 29H31V41C31 46 27 49 21.5 49C16 49 12 46 12 41V29Z" fill={`url(#${g1})`} animate={{ rotate: [-4, 2, -4] }} transition={{ duration: 2.4, repeat: Infinity }} style={{ transformOrigin: '21px 40px' }} />
            <motion.path d="M33 29H52V41C52 46 48 49 42.5 49C37 49 33 46 33 41V29Z" fill={`url(#${g2})`} animate={{ rotate: [4, -2, 4] }} transition={{ duration: 2.4, repeat: Infinity }} style={{ transformOrigin: '43px 40px' }} />
            <motion.path d="M32 24C32 24 27 20.4 27 17.2C27 15.6 28.3 14.5 29.8 14.5C30.7 14.5 31.5 15 32 15.6C32.5 15 33.3 14.5 34.2 14.5C35.7 14.5 37 15.6 37 17.2C37 20.4 32 24 32 24Z" fill="#f9a8d4" animate={{ y: [2, -6, 2], opacity: [0.25, 1, 0.25] }} transition={{ duration: 2.3, repeat: Infinity }} />
          </>
        )}

        {name === 'bouquet' && (
          <>
            <defs>
              <radialGradient id={g1} cx="40%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#fecdd3" />
                <stop offset="60%" stopColor="#e86a8d" />
                <stop offset="100%" stopColor="#9d174d" />
              </radialGradient>
              <linearGradient id={g2} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6ee7b7" />
                <stop offset="100%" stopColor="#047857" />
              </linearGradient>
            </defs>
            <motion.g style={{ transformOrigin: '32px 54px' }} animate={{ rotate: [-5, 5, -5] }} transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}>
              <path d="M32 30V54" stroke={`url(#${g2})`} strokeWidth="4" strokeLinecap="round" />
              <path d="M32 41C25 38 22 41 21 44C26 46 30 44 32 41Z" fill={`url(#${g2})`} />
              <path d="M32 37C39 34 42 37 43 40C38 42 34 40 32 37Z" fill={`url(#${g2})`} />
              <circle cx="32" cy="23" r="11" fill={`url(#${g1})`} />
              <path d="M27 21C29 17 35 17 37 21C35 25 29 25 27 21Z" fill="#ffe4e6" fillOpacity="0.65" />
            </motion.g>
          </>
        )}

        {name === 'night' && (
          <>
            <defs>
              <linearGradient id={g1} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="100%" stopColor="#a78bfa" />
              </linearGradient>
            </defs>
            <motion.path d="M38 14A17 17 0 1 0 50 43A13 13 0 1 1 38 14Z" fill={`url(#${g1})`} animate={{ rotate: [-6, 6, -6] }} transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }} style={{ transformOrigin: '30px 32px' }} />
            <motion.text x="41" y="24" fill="#c4b5fd" fontSize="11" fontWeight="700" animate={{ y: [0, -4, 0], opacity: [0.3, 1, 0.3] }} transition={{ duration: 2.2, repeat: Infinity }}>z</motion.text>
            <motion.text x="48" y="16" fill="#fde68a" fontSize="9" fontWeight="700" animate={{ y: [0, -4, 0], opacity: [0.25, 0.95, 0.25] }} transition={{ duration: 2.2, delay: 0.4, repeat: Infinity }}>z</motion.text>
          </>
        )}

        {name === 'hugSend' && (
          <>
            <defs>
              <radialGradient id={g1} cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#fde68a" />
                <stop offset="55%" stopColor="#fb7185" />
                <stop offset="100%" stopColor="#8b5cf6" />
              </radialGradient>
            </defs>
            {[16, 24].map((r, i) => (
              <motion.circle key={r} cx="32" cy="32" r={r} stroke={i === 0 ? '#fda4af' : '#c4b5fd'} strokeWidth="2.5" animate={{ scale: [0.85, 1.18, 0.85], opacity: [0.8, 0.12, 0.8] }} transition={{ duration: 2.1, delay: i * 0.35, repeat: Infinity }} style={{ transformOrigin: '32px 32px' }} />
            ))}
            <motion.circle cx="32" cy="32" r="11" fill={`url(#${g1})`} animate={{ scale: [0.94, 1.1, 0.94] }} transition={{ duration: 2.1, repeat: Infinity }} style={{ transformOrigin: '32px 32px' }} />
          </>
        )}

        {name === 'fire' && (
          <>
            <defs>
              <linearGradient id={g1} x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#e11d48" />
                <stop offset="55%" stopColor="#fb923c" />
                <stop offset="100%" stopColor="#fef08a" />
              </linearGradient>
              <linearGradient id={g3} x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#fff7ed" />
                <stop offset="100%" stopColor="#fde68a" />
              </linearGradient>
            </defs>
            <motion.path
              d="M32 7C32 7 49 21 49 36C49 46.5 41.4 54 32 54C22.6 54 15 46.5 15 36C15 28 21 21 24 18C24 23 27 25 27 25C27 17 32 7 32 7Z"
              fill={`url(#${g1})`}
              style={{ transformOrigin: '32px 50px' }}
              animate={{ scaleY: [0.96, 1.07, 0.98, 1.05, 0.96], scaleX: [1.02, 0.96, 1.02] }}
              transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
            />
            <motion.path
              d="M32 29C32 29 40 36 40 42.5C40 47 36.4 50 32 50C27.6 50 24 47 24 42.5C24 36 32 29 32 29Z"
              fill={`url(#${g3})`}
              style={{ transformOrigin: '32px 48px' }}
              animate={{ scaleY: [0.92, 1.1, 0.92] }}
              transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
            />
          </>
        )}
      </svg>
    </motion.span>
  );
};
