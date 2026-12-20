import React from 'react';
import { motion, type TargetAndTransition, type Transition } from 'framer-motion';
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
  { key: 'coffee', labels: { en: 'Tea', fa: 'چای', it: 'Tè', tr: 'Çay' } },
  { key: 'bouquet', labels: { en: 'Bouquet', fa: 'گل', it: 'Fiori', tr: 'Çiçek' } },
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

function getStickerMotion(name: StickerKey): {
  animate: TargetAndTransition;
  transition: Transition;
} {
  switch (name) {
    case 'inLove':
    case 'hugSend':
      return {
        animate: { scale: [1, 1.09, 1, 1.05, 1] },
        transition: { duration: 1.9, repeat: Infinity, ease: 'easeInOut' }
      };
    case 'letter':
    case 'missingYou':
    case 'calm':
    case 'night':
      return {
        animate: { y: [0, -3.5, 0], rotate: [-2, 2, -2] },
        transition: { duration: 3.4, repeat: Infinity, ease: 'easeInOut' }
      };
    case 'aiSpark':
    case 'playful':
      return {
        animate: { scale: [0.95, 1.08, 0.95], rotate: [-4, 4, -4] },
        transition: { duration: 2.6, repeat: Infinity, ease: 'easeInOut' }
      };
    case 'cozy':
    case 'coffee':
      return {
        animate: { y: [0, -2, 0], rotate: [-3, 3, -3] },
        transition: { duration: 3.0, repeat: Infinity, ease: 'easeInOut' }
      };
    case 'fire':
      return {
        animate: { scaleY: [0.96, 1.08, 0.98, 1.05, 0.96], scaleX: [1.02, 0.96, 1.02] },
        transition: { duration: 1.5, repeat: Infinity, ease: 'easeInOut' }
      };
    case 'gift':
      return {
        animate: { rotate: [0, -5, 5, -3, 0], y: [0, -2.5, 0] },
        transition: { duration: 2.8, repeat: Infinity, ease: 'easeInOut' }
      };
    case 'vinyl':
      return {
        animate: { rotate: [-6, 6, -6], y: [0, -2.5, 0] },
        transition: { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }
      };
    case 'kiss':
    case 'bouquet':
    case 'hug':
      return {
        animate: { scale: [1, 1.07, 1], rotate: [-2, 2, -2] },
        transition: { duration: 2.5, repeat: Infinity, ease: 'easeInOut' }
      };
    case 'capsule':
      return {
        animate: { rotate: [-3, 3, -3], y: [0, -1.5, 0] },
        transition: { duration: 3.6, repeat: Infinity, ease: 'easeInOut' }
      };
    case 'camera':
    default:
      return {
        animate: { y: [0, -2, 0], scale: [1, 1.04, 1] },
        transition: { duration: 2.9, repeat: Infinity, ease: 'easeInOut' }
      };
  }
}

/**
 * Ultra-detailed 3D Stickers powered by locally optimized Microsoft Fluent UI Emoji 3D (MIT)
 * with bespoke GPU Framer Motion choreography and theme-synced ambient shadow.
 */
export const MotionSticker: React.FC<MotionStickerProps> = ({
  name,
  size = 40,
  className = '',
  active = false
}) => {
  const { animate, transition } = getStickerMotion(name);
  const wrapperScale = active ? 1.1 : 1;

  return (
    <motion.span
      className={`inline-flex shrink-0 select-none items-center justify-center ${className}`}
      style={{ width: size, height: size }}
      animate={{ scale: wrapperScale }}
      whileHover={{ scale: wrapperScale * 1.14, rotate: name === 'gift' ? 6 : -3 }}
      whileTap={{ scale: wrapperScale * 0.94 }}
      transition={{ type: 'spring', stiffness: 380, damping: 20 }}
      aria-hidden="true"
    >
      <motion.img
        src={`./stickers/${name}.png`}
        alt=""
        width={size}
        height={size}
        draggable={false}
        decoding="async"
        loading="eager"
        animate={animate}
        transition={transition}
        className="h-full w-full object-contain will-change-transform drop-shadow-[0_6px_14px_rgb(var(--c-rose)/0.28)]"
      />
    </motion.span>
  );
};
