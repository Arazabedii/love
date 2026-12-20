import React from 'react';
import { motion, type PanInfo } from 'framer-motion';
import { SPATIAL_EASE } from './GlassUI';

export interface SpringSheetProps {
  children: React.ReactNode;
  onClose: () => void;
  className?: string;
  maxWidthClass?: string;
  showHandle?: boolean;
}

/**
 * Spatial spring modal that behaves as a swipe-to-dismiss iOS-style bottom sheet
 * on mobile and a sleek centered liquid-glass dialog on desktop.
 */
export const SpringSheet: React.FC<SpringSheetProps> = ({
  children,
  onClose,
  className = '',
  maxWidthClass = 'max-w-lg',
  showHandle = true
}) => {
  const handleDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 105 || info.velocity.y > 520) {
      onClose();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 backdrop-blur-md sm:items-center sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, y: 42, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 36, scale: 0.97 }}
        transition={{ duration: 0.34, ease: SPATIAL_EASE }}
        drag="y"
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0.04, bottom: 0.38 }}
        onDragEnd={handleDragEnd}
        onClick={(e) => e.stopPropagation()}
        className={`glass-strong max-h-[90dvh] w-full ${maxWidthClass} overflow-y-auto rounded-t-[32px] px-5 pb-6 pt-3 sm:rounded-[32px] sm:p-6 ${className}`}
      >
        {showHandle && (
          <div
            aria-hidden="true"
            className="mx-auto mb-3 h-1.5 w-11 cursor-grab rounded-full bg-ink/20 active:cursor-grabbing sm:hidden"
          />
        )}
        {children}
      </motion.div>
    </motion.div>
  );
};
