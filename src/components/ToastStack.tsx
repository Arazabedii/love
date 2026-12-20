import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles, X } from 'lucide-react';

export interface ToastItem {
  id: string;
  message: string;
}

/** Sonner-inspired stacked, swipe/click-dismissable Liquid Glass toasts */
export const ToastStack: React.FC<{
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  return (
    <div
      aria-live="polite"
      className="no-print pointer-events-none fixed bottom-24 start-1/2 z-[75] flex w-full max-w-sm -translate-x-1/2 flex-col-reverse items-center gap-2 px-4 rtl:translate-x-1/2 lg:bottom-6"
    >
      <AnimatePresence mode="popLayout">
        {toasts.slice(-3).map((item, idx, arr) => {
          const depth = arr.length - 1 - idx;
          return (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, y: 20, scale: 0.92 }}
              animate={{
                opacity: 1 - depth * 0.16,
                y: 0,
                scale: 1 - depth * 0.04
              }}
              exit={{ opacity: 0, y: 12, scale: 0.92 }}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.35}
              onDragEnd={(_, info) => {
                if (Math.abs(info.offset.x) > 70) onDismiss(item.id);
              }}
              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              className="pointer-events-auto glass-modal flex items-center gap-2.5 rounded-full px-4 py-2.5 text-xs font-semibold text-ink shadow-glow"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-rosefx" />
              <span className="max-w-[230px] truncate">{item.message}</span>
              <button
                type="button"
                onClick={() => onDismiss(item.id)}
                aria-label="Dismiss"
                className="ms-0.5 rounded-full p-0.5 text-muted hover:text-ink transition"
              >
                <X className="h-3 w-3" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
