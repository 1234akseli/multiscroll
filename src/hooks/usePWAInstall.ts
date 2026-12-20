/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let deferredPromptGlobal: BeforeInstallPromptEvent | null = null;
const promptSubscribers = new Set<() => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPromptGlobal = e as BeforeInstallPromptEvent;
    promptSubscribers.forEach((cb) => cb());
  });
  window.addEventListener('appinstalled', () => {
    deferredPromptGlobal = null;
    promptSubscribers.forEach((cb) => cb());
  });
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function detectIOSSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIOSDevice =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return isIOSDevice && !(window as Window & { MSStream?: unknown }).MSStream;
}

function detectDeviceKind(): 'ios' | 'android' | 'desktop' {
  if (typeof navigator === 'undefined') return 'desktop';
  if (detectIOSSafari()) return 'ios';
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

function detectMacSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /Macintosh|Mac OS X/i.test(ua) &&
    !detectIOSSafari() &&
    /Safari/i.test(ua) &&
    !/(Chrome|Chromium|Edg|Firefox|OPR)/i.test(ua)
  );
}

export function usePWAInstall() {
  const [hasDeferredPrompt, setHasDeferredPrompt] = useState<boolean>(() =>
    Boolean(deferredPromptGlobal)
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectStandalone());
  const [isIOS] = useState<boolean>(() => detectIOSSafari());
  const [deviceKind] = useState<'ios' | 'android' | 'desktop'>(() => detectDeviceKind());
  const [isMacSafari] = useState<boolean>(() => detectMacSafari());
  const [isInIframe] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const sync = () => {
      setHasDeferredPrompt(Boolean(deferredPromptGlobal));
      setIsInstalled(detectStandalone());
    };
    promptSubscribers.add(sync);
    const mq = window.matchMedia?.('(display-mode: standalone)');
    const onMqChange = () => sync();
    mq?.addEventListener?.('change', onMqChange);
    const onInstalled = () => {
      deferredPromptGlobal = null;
      setHasDeferredPrompt(false);
      setIsInstalled(true);
    };
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      promptSubscribers.delete(sync);
      mq?.removeEventListener?.('change', onMqChange);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPromptGlobal) return 'unavailable';
    try {
      await deferredPromptGlobal.prompt();
      const { outcome } = await deferredPromptGlobal.userChoice;
      deferredPromptGlobal = null;
      setHasDeferredPrompt(false);
      if (outcome === 'accepted') setIsInstalled(true);
      return outcome;
    } catch {
      return 'unavailable';
    }
  }, []);

  return {
    canInstall: hasDeferredPrompt && !isInstalled,
    isInstalled,
    isIOS: isIOS && !isInstalled,
    deviceKind,
    isMacSafari,
    isInIframe,
    promptInstall,
  };
}
