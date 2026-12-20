/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Download,
  Smartphone,
  Monitor,
  Tablet,
  CheckCircle2,
  Share,
  PlusSquare,
  X,
  Copy,
  Check,
  ExternalLink,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { SupportedLang, translate } from '../utils/i18n';
import { sound } from '../utils/audioEngine';

interface PWAInstallButtonProps {
  variant?: 'header' | 'settings';
  currentLang?: SupportedLang;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  currentLang = 'fr',
}) => {
  const {
    canInstall,
    isInstalled,
    isIOS,
    deviceKind,
    isMacSafari,
    isInIframe,
    promptInstall,
  } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showShortcutGuide, setShowShortcutGuide] = useState(false);
  const [copiedAppLink, setCopiedAppLink] = useState(false);

  const handleCopyAppLink = async () => {
    sound.playSFX('coin');
    try {
      const targetUrl = typeof window !== 'undefined' ? window.location.origin : '';
      if (targetUrl && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(targetUrl);
        setCopiedAppLink(true);
        window.setTimeout(() => setCopiedAppLink(false), 2500);
      }
    } catch {
      // ignore clipboard errors
    }
  };

  if (variant === 'header') {
    if (isInstalled || (!canInstall && !isIOS)) return null;

    return (
      <>
        <button
          type="button"
          onClick={async () => {
            sound.playSFX('coin');
            if (canInstall) {
              await promptInstall();
            } else {
              setShowIOSGuide(true);
            }
          }}
          title={translate(currentLang, 'pwaInstallBtnTitle')}
          aria-label={translate(currentLang, 'pwaInstallBtnTitle')}
          className="min-h-[40px] px-2.5 rounded-full bg-gradient-to-r from-orange-500/20 to-amber-500/20 hover:from-orange-500/35 hover:to-amber-500/35 border border-orange-400/45 text-orange-200 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors active:scale-95"
        >
          <Download className="w-3.5 h-3.5 text-orange-400 shrink-0" />
          <span className="hidden sm:inline">{translate(currentLang, 'pwaInstallShort')}</span>
        </button>

        {showIOSGuide && (
          <div
            onClick={() => setShowIOSGuide(false)}
            className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-md flex flex-col p-0 overflow-hidden"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full h-[100dvh] max-w-none max-h-none rounded-none bg-neutral-950 border-0 p-6 sm:p-8 flex flex-col overflow-y-auto space-y-4 text-left"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-extrabold text-white">
                  <Smartphone className="w-4 h-4 text-orange-400" />
                  <span>{translate(currentLang, 'pwaIosGuideTitle')}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={translate(currentLang, 'close')}
                  className="w-7 h-7 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed flex items-center gap-2">
                <Share className="w-4 h-4 text-sky-400 shrink-0" />
                <span>{translate(currentLang, 'pwaIosStep1')}</span>
              </p>
              <p className="text-xs text-slate-300 leading-relaxed flex items-center gap-2">
                <PlusSquare className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{translate(currentLang, 'pwaIosStep2')}</span>
              </p>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="p-3.5 rounded-2xl bg-gradient-to-r from-orange-950/45 via-neutral-900 to-neutral-950 border border-orange-500/35 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <span className="w-10 h-10 rounded-xl bg-orange-500/20 border border-orange-400/40 text-orange-300 flex items-center justify-center shrink-0">
            {isInstalled ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            ) : deviceKind === 'desktop' ? (
              <Monitor className="w-5 h-5" />
            ) : (
              <Smartphone className="w-5 h-5" />
            )}
          </span>
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-white">
              {translate(currentLang, 'pwaSettingsTitle')}
            </div>
            <div className="text-[11px] text-slate-300 leading-snug">
              {isInstalled
                ? translate(currentLang, 'pwaAlreadyInstalledDesc')
                : translate(currentLang, 'pwaInstallSettingsDesc')}
            </div>
            <div className="flex items-center gap-2 mt-1 text-[10px] text-orange-300/90 font-semibold">
              <span className="inline-flex items-center gap-1">
                <Monitor className="w-3 h-3" />
                <Smartphone className="w-3 h-3" />
                <Tablet className="w-3 h-3" />
              </span>
              <span>{translate(currentLang, 'pwaDevicesSupported')}</span>
            </div>
          </div>
        </div>

        {isInstalled ? (
          <span className="px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold shrink-0">
            {translate(currentLang, 'pwaInstalledBadge')}
          </span>
        ) : canInstall ? (
          <button
            type="button"
            onClick={async () => {
              sound.playSFX('coin');
              const outcome = await promptInstall();
              if (outcome !== 'accepted') {
                setShowShortcutGuide(true);
              }
            }}
            className="px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-black text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-md shadow-orange-500/25 shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{translate(currentLang, 'pwaInstallBtnLabel')}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              sound.playSFX('coin');
              setShowShortcutGuide((v) => !v);
            }}
            className="px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-black text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-md shadow-orange-500/25 shrink-0"
          >
            <PlusSquare className="w-3.5 h-3.5" />
            <span>
              {isIOS
                ? translate(currentLang, 'pwaIosGuideBtn')
                : translate(currentLang, 'pwaShortcutSetupBtn')}
            </span>
          </button>
        )}
      </div>

      {!isInstalled && showShortcutGuide && (
        <div className="pt-2.5 border-t border-white/10 text-[11px] text-slate-200 space-y-2">
          {isIOS ? (
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Share className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>1. {translate(currentLang, 'pwaIosStep1')}</span>
              </div>
              <div className="flex items-center gap-2">
                <PlusSquare className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>2. {translate(currentLang, 'pwaIosStep2')}</span>
              </div>
            </div>
          ) : deviceKind === 'android' ? (
            <p className="text-slate-300 leading-relaxed">
              {translate(currentLang, 'pwaGuideAndroid')}
            </p>
          ) : isMacSafari ? (
            <p className="text-slate-300 leading-relaxed">
              {translate(currentLang, 'pwaGuideDesktopMacSafari')}
            </p>
          ) : (
            <p className="text-slate-300 leading-relaxed">
              {translate(currentLang, 'pwaGuideDesktopChrome')}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {isInIframe && (
              <span className="inline-flex items-center gap-1 text-[10px] text-amber-300">
                <ExternalLink className="w-3 h-3 shrink-0" />
                <span>{translate(currentLang, 'pwaIframeHint')}</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => void handleCopyAppLink()}
              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ml-auto"
            >
              {copiedAppLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300">
                    {translate(currentLang, 'pwaLinkCopiedLabel')}
                  </span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-orange-300" />
                  <span>{translate(currentLang, 'pwaCopyAppLinkBtn')}</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
