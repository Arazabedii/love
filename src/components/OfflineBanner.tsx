import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { WifiOff } from 'lucide-react';
import { useLove } from '../context/LoveContext';

const OFFLINE_TEXT = {
  en: 'Offline · changes sync automatically when back online',
  fa: 'آفلاین · تغییرات پس از اتصال خودکار همگام می‌شوند',
  it: 'Offline · sincronizzazione automatica al ritorno',
  tr: 'Çevrimdışı · bağlantı gelince otomatik eşitlenir'
};

export const OfflineBanner: React.FC = () => {
  const { lang } = useLove();
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  return (
    <AnimatePresence>
      {!online && (
        <motion.div
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          className="no-print fixed start-1/2 top-16 z-[65] inline-flex -translate-x-1/2 items-center gap-2 rounded-full glass-modal px-4 py-1.5 text-[11px] font-semibold text-amber-400 shadow-elevated rtl:translate-x-1/2"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span className="whitespace-nowrap">{OFFLINE_TEXT[lang] || OFFLINE_TEXT.en}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
