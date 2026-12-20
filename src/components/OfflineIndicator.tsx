import React, { useEffect, useState } from 'react';
import { WifiOff, Wifi } from 'lucide-react';
import { SupportedLang, translate } from '../utils/i18n';

export const OfflineIndicator: React.FC<{ currentLang?: SupportedLang }> = ({
  currentLang = 'fr',
}) => {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [justReconnected, setJustReconnected] = useState<boolean>(false);

  useEffect(() => {
    const onOffline = () => {
      setIsOnline(false);
      setJustReconnected(false);
    };
    const onOnline = () => {
      setIsOnline(true);
      setJustReconnected(true);
      setTimeout(() => setJustReconnected(false), 3000);
    };

    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  if (isOnline && !justReconnected) return null;

  return (
    <div
      className={`fixed bottom-20 left-1/2 -translate-x-1/2 z-[120] px-3.5 py-2 rounded-full border shadow-xl text-xs font-semibold flex items-center gap-2 pointer-events-none transition-all ${
        isOnline
          ? 'bg-emerald-950/90 border-emerald-400/40 text-emerald-200'
          : 'bg-neutral-950/95 border-amber-400/40 text-amber-200'
      }`}
    >
      {isOnline ? (
        <>
          <Wifi className="w-3.5 h-3.5 text-emerald-400" />
          <span>{translate(currentLang, 'connectionRestored')}</span>
        </>
      ) : (
        <>
          <WifiOff className="w-3.5 h-3.5 text-amber-400" />
          <span>{translate(currentLang, 'offlineLocalCache')}</span>
        </>
      )}
    </div>
  );
};
