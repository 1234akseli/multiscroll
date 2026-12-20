/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  X,
  Download,
  Code2,
  Share2,
  Globe,
  Check,
  Copy,
  ExternalLink,
  Sparkles,
  Rocket
} from 'lucide-react';
import { PlayableGameConfig, PlayableAppConfig } from '../types/ai';
import { sound } from '../utils/audioEngine';
import { downloadGameHTML, generateEmbedIframeSnippet } from '../utils/gameWebExporter';
import { SupportedLang, translate } from '../utils/i18n';

interface PublishWebModalProps {
  isOpen: boolean;
  onClose: () => void;
  gameConfig: PlayableGameConfig | PlayableAppConfig;
  onPublishToFeed?: () => void;
  authorName?: string;
  currentLang?: SupportedLang;
}

export const PublishWebModal: React.FC<PublishWebModalProps> = ({
  isOpen,
  onClose,
  gameConfig,
  onPublishToFeed,
  authorName = 'MultiScroll',
  currentLang = 'fr',
}) => {
  const [copiedType, setCopiedType] = useState<'iframe' | 'link' | null>(null);
  const [downloadSuccess, setDownloadSuccess] = useState<boolean>(false);

  if (!isOpen) return null;

  const isAppConfig = 'appType' in gameConfig;
  const itemId = `${isAppConfig ? 'app' : 'game'}_${Date.now()}`;
  const iframeCode = generateEmbedIframeSnippet(itemId, gameConfig.title, isAppConfig);
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://multiscroll.app';
  const directLink = `${currentOrigin}/?${isAppConfig ? 'appId' : 'gameId'}=${encodeURIComponent(itemId)}`;

  const handleCopyIframe = () => {
    sound.playSFX('coin');
    navigator.clipboard.writeText(iframeCode);
    setCopiedType('iframe');
    setTimeout(() => setCopiedType(null), 2500);
  };

  const handleCopyLink = () => {
    sound.playSFX('coin');
    navigator.clipboard.writeText(directLink);
    setCopiedType('link');
    setTimeout(() => setCopiedType(null), 2500);
  };

  const handleDownload = () => {
    sound.playSFX('levelup');
    downloadGameHTML(gameConfig, authorName);
    setDownloadSuccess(true);
    setTimeout(() => setDownloadSuccess(false), 3000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none animate-fadeIn overflow-hidden">
      <div 
        className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-900 border-0 rounded-none p-5 sm:p-8 overflow-hidden flex flex-col text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center text-white shadow-lg shadow-cyan-500/20">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white font-display">
                {translate(currentLang, 'webPublishTitle')}
              </h3>
              <p className="text-xs text-slate-400">
                {gameConfig.title} • {translate(currentLang, 'webPublishSubtitle')}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label={translate(currentLang, 'close')}
            className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="mt-4 flex-1 overflow-y-auto space-y-4 no-scrollbar py-1">
          
          {/* Option 1: Download Standalone HTML File */}
          <div className="p-4 rounded-2xl bg-white/5 border border-white/10 hover:border-cyan-400/50 transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Download className="w-4 h-4 text-cyan-400" />
                <h4 className="text-sm font-bold text-white">
                  {translate(currentLang, 'downloadHtmlBtn')}
                </h4>
              </div>
              <p className="text-xs text-slate-300 mt-1 max-w-sm">
                {translate(currentLang, 'webPublishSubtitle')}
              </p>
            </div>

            <button
              onClick={handleDownload}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-bold shadow-lg shadow-cyan-500/20 flex items-center gap-2 cursor-pointer transition-all active:scale-95 shrink-0"
            >
              {downloadSuccess ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>{translate(currentLang, 'copiedText')}</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>{translate(currentLang, 'downloadHtmlBtn')}</span>
                </>
              )}
            </button>
          </div>

          {/* Option 2: Embed Code (Iframe) */}
          <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-amber-400" />
                <h4 className="text-sm font-bold text-white">
                  {translate(currentLang, 'copyEmbedBtn')}
                </h4>
              </div>

              <button
                onClick={handleCopyIframe}
                className="px-3 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
              >
                {copiedType === 'iframe' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{translate(currentLang, 'copiedText')}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>{translate(currentLang, 'copyEmbedBtn')}</span>
                  </>
                )}
              </button>
            </div>
            <div className="p-2.5 rounded-xl bg-black/60 border border-white/10 font-mono text-[11px] text-emerald-400 break-all select-all">
              {iframeCode}
            </div>
          </div>

          {/* Option 3: Direct Web Link */}
          <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Share2 className="w-4 h-4 text-purple-400" />
                <h4 className="text-sm font-bold text-white">
                  {translate(currentLang, 'copyLinkBtn')}
                </h4>
              </div>
              <p className="text-xs text-slate-400 mt-1 max-w-sm truncate">
                {directLink}
              </p>
            </div>

            <button
              onClick={handleCopyLink}
              className="px-3.5 py-2 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
            >
              {copiedType === 'link' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{translate(currentLang, 'linkCopied')}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>{translate(currentLang, 'copyLinkBtn')}</span>
                </>
              )}
            </button>
          </div>

          {/* Option 4: Publish to MultiScroll Feed */}
          {onPublishToFeed && (
            <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-950/40 via-teal-950/40 to-slate-900 border border-emerald-500/30 flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Rocket className="w-4 h-4 text-emerald-400" />
                  <h4 className="text-sm font-bold text-white">
                    {translate(currentLang, isAppConfig ? 'publishAppBtn' : 'btnPublishGame')}
                  </h4>
                </div>
              </div>

              <button
                onClick={() => {
                  onPublishToFeed();
                  onClose();
                }}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white text-xs font-bold shadow-lg shadow-emerald-500/20 flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all shrink-0"
              >
                <Sparkles className="w-4 h-4" />
                <span>{translate(currentLang, 'publishAction')}</span>
              </button>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="mt-4 pt-3 border-t border-white/10 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            {translate(currentLang, 'close')}
          </button>
        </div>
      </div>
    </div>
  );
};
