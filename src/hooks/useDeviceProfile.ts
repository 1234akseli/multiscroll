/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';

export type DeviceFormFactor = 'mobile' | 'tablet' | 'desktop';
export type DeviceOS = 'ios' | 'android' | 'windows' | 'macos' | 'linux' | 'unknown';
export type DeviceOrientation = 'portrait' | 'landscape';
export type DeviceInputMode = 'touch' | 'mouse' | 'hybrid';

export interface DeviceProfile {
  formFactor: DeviceFormFactor;
  os: DeviceOS;
  orientation: DeviceOrientation;
  inputMode: DeviceInputMode;
  devicePixelRatio: number;
  deviceLabel: string;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isTouch: boolean;
  viewportWidth: number;
  viewportHeight: number;
  connectionType: '4g' | '3g' | '2g' | 'slow-2g' | 'wifi' | 'unknown';
  saveData: boolean;
}

export interface FeedStageMetrics {
  stageWidth: number;
  stageHeight: number;
  railWidth: number;
  railGap: number;
  totalWidth: number;
  buttonSizePx: number;
  swipeThresholdPx: number;
  isCompactMobile: boolean;
}

function detectProfile(): DeviceProfile {
  if (typeof window === 'undefined') {
    return {
      formFactor: 'desktop',
      os: 'unknown',
      orientation: 'landscape',
      inputMode: 'mouse',
      devicePixelRatio: 1,
      deviceLabel: 'Ordinateur',
      isMobile: false,
      isTablet: false,
      isDesktop: true,
      isTouch: false,
      viewportWidth: 1280,
      viewportHeight: 800,
      connectionType: '4g',
      saveData: false,
    };
  }

  const vv = window.visualViewport;
  const w = Math.round(vv?.width || window.innerWidth || document.documentElement.clientWidth || 1280);
  const h = Math.round(vv?.height || window.innerHeight || document.documentElement.clientHeight || 800);
  const hasCoarsePointer = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  const hasAnyFinePointer = Boolean(window.matchMedia?.('(any-pointer: fine)').matches);
  const hasTouch =
    hasCoarsePointer ||
    'ontouchstart' in window ||
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const platform = typeof navigator !== 'undefined' ? (navigator as any).userAgentData?.platform || navigator.platform || '' : '';
  const isIPadOsDesktopUa = /Macintosh/i.test(ua) && hasTouch && (navigator?.maxTouchPoints || 0) > 1;
  const isTabletUa = /iPad|Tablet|PlayBook|Silk|(android(?!.*mobile))/i.test(ua) || isIPadOsDesktopUa;
  const isPhoneUa = /iPhone|iPod|Android.*Mobile|Windows Phone|BlackBerry/i.test(ua);

  let os: DeviceOS = 'unknown';
  if (/iPhone|iPad|iPod/i.test(ua) || isIPadOsDesktopUa) os = 'ios';
  else if (/Android/i.test(ua)) os = 'android';
  else if (/Win/i.test(platform) || /Windows/i.test(ua)) os = 'windows';
  else if (/Mac/i.test(platform) || /Macintosh/i.test(ua)) os = 'macos';
  else if (/Linux/i.test(platform) || /Linux/i.test(ua)) os = 'linux';

  let formFactor: DeviceFormFactor = 'desktop';
  if (w < 680 || (isPhoneUa && w < 768)) {
    formFactor = 'mobile';
  } else if (w < 1080 || isTabletUa || (hasTouch && w <= 1180 && h > 560)) {
    formFactor = 'tablet';
  } else {
    formFactor = 'desktop';
  }

  const orientation: DeviceOrientation = w >= h ? 'landscape' : 'portrait';
  const inputMode: DeviceInputMode =
    hasTouch && hasAnyFinePointer ? 'hybrid' : hasTouch ? 'touch' : 'mouse';

  const deviceLabel =
    formFactor === 'mobile'
      ? os === 'ios'
        ? 'iPhone · Mobile'
        : os === 'android'
        ? 'Android · Mobile'
        : 'Mobile Tactile'
      : formFactor === 'tablet'
      ? os === 'ios'
        ? 'iPad · Tablette'
        : 'Tablette Tactile'
      : os === 'macos'
      ? 'Mac · Ordinateur'
      : 'PC · Ordinateur';

  const navConn = (navigator as any)?.connection || (navigator as any)?.mozConnection || (navigator as any)?.webkitConnection;
  const effective = (navConn?.effectiveType || '4g') as DeviceProfile['connectionType'];
  const saveData = Boolean(navConn?.saveData);

  return {
    formFactor,
    os,
    orientation,
    inputMode,
    devicePixelRatio: Math.min(3, Math.max(1, Number(window.devicePixelRatio) || 1)),
    deviceLabel,
    isMobile: formFactor === 'mobile',
    isTablet: formFactor === 'tablet',
    isDesktop: formFactor === 'desktop',
    isTouch: hasTouch,
    viewportWidth: w,
    viewportHeight: h,
    connectionType: effective,
    saveData,
  };
}

/**
 * Computes exact responsive geometry for the 9:16 stage + external right action rail
 * so controls sit cleanly BESIDE the feed card without overlapping or clipping on any screen.
 */
export function computeFeedStageMetrics(
  profile: DeviceProfile,
  options?: { isWidescreen?: boolean }
): FeedStageMetrics {
  const vw = Math.max(300, profile.viewportWidth || 390);
  const vh = Math.max(420, profile.viewportHeight || 720);

  const isCompactMobile = profile.isMobile || vw < 680;
  const isTablet = !isCompactMobile && (profile.isTablet || vw < 1080);
  const isWidescreen = Boolean(options?.isWidescreen);

  const railWidth = isCompactMobile ? 42 : isTablet ? 50 : 56;
  const railGap = isCompactMobile ? 7 : isTablet ? 10 : 14;
  const buttonSizePx = isCompactMobile ? 34 : 37;

  // Reserve room for Header (~48-56px), Floating Bottom Dock (~68-74px), and vertical breathing room
  const chromeReservedH = isCompactMobile ? 126 : isTablet ? 136 : 136;
  // On tablet/desktop reserve right clearance for feed Prev/Next arrows while leaving comfortable margins around widescreen slides
  const horizontalReservedW = isCompactMobile
    ? 12
    : isWidescreen
    ? isTablet
      ? 120
      : 240
    : isTablet
    ? 96
    : 168;

  const availableH = Math.max(300, vh - chromeReservedH);
  const availableW = Math.max(240, vw - horizontalReservedW);
  const maxStageW = Math.max(190, availableW - (railWidth + railGap) * 2);

  let stageW: number;
  let stageH: number;

  if (isWidescreen && !isCompactMobile) {
    // Enlarged landscape presentation frame (~1.7x-2x wider than 9:16 portrait),
    // intentionally bounded so surrounding backdrop, header, nav and arrows keep clear breathing room.
    const portraitW = Math.floor((availableH * 9) / 16);
    const desiredWideW = isTablet
      ? Math.min(640, Math.round(vw * 0.68))
      : Math.min(820, Math.round(vw * 0.56));
    stageW = Math.min(maxStageW, Math.max(portraitW, desiredWideW));
    const preferredWideH = Math.max(460, Math.round(stageW * 0.8));
    stageH = Math.min(Math.floor(availableH * 0.88), preferredWideH);
  } else {
    // Ideal 9:16 portrait stage bounded by both height and remaining width beside left & right rails
    stageW = Math.floor(Math.min(maxStageW, (availableH * 9) / 16));
    stageH = Math.floor((stageW * 16) / 9);

    if (stageH > availableH) {
      stageH = Math.floor(availableH);
      stageW = Math.min(maxStageW, Math.floor((stageH * 9) / 16));
    }

    // Handle short mobile landscape screens cleanly while staying beside the external rails
    if (isCompactMobile && profile.orientation === 'landscape' && vh < 520) {
      stageH = Math.floor(availableH);
      stageW = Math.min(maxStageW, Math.max(stageW, Math.floor(stageH * 0.72)));
    }
  }

  return {
    stageWidth: Math.max(190, stageW),
    stageHeight: Math.max(300, stageH),
    railWidth,
    railGap,
    totalWidth: Math.max(190, stageW) + (railGap + railWidth) * 2,
    buttonSizePx,
    swipeThresholdPx: profile.isTouch ? 26 : 36,
    isCompactMobile,
  };
}

/**
 * Real-time automatic device, viewport, orientation & input detector for MultiScroll.
 */
export function useDeviceProfile(): DeviceProfile {
  const [profile, setProfile] = useState<DeviceProfile>(() => detectProfile());

  useEffect(() => {
    let rafId = 0;
    const handleUpdate = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        setProfile(detectProfile());
      });
    };

    window.addEventListener('resize', handleUpdate, { passive: true });
    window.addEventListener('orientationchange', handleUpdate, { passive: true });
    window.visualViewport?.addEventListener('resize', handleUpdate);
    const navConn = (navigator as any)?.connection;
    navConn?.addEventListener?.('change', handleUpdate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleUpdate);
      window.removeEventListener('orientationchange', handleUpdate);
      window.visualViewport?.removeEventListener('resize', handleUpdate);
      navConn?.removeEventListener?.('change', handleUpdate);
    };
  }, []);

  return profile;
}
