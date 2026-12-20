/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState } from 'react';
import { Sparkles, ImagePlus, Camera, Check, Loader2, Trash2 } from 'lucide-react';
import { uploadCustomThumbnailFile } from '../utils/smartThumbnailEngine';
import { sound } from '../utils/audioEngine';
import { SupportedLang, translate } from '../utils/i18n';

interface ThumbnailSelectorProps {
  thumbnailUrl: string;
  thumbnailSource: 'ai' | 'custom' | null;
  thumbnailLabel?: string | null;
  onChangeThumbnail: (url: string, source: 'ai' | 'custom', label?: string) => void;
  onClearThumbnail?: () => void;
  onAutoPickAI: () => Promise<void>;
  onCaptureCurrentVideoFrame?: () => Promise<void>;
  isGeneratingAI?: boolean;
  compact?: boolean;
  accentTone?: 'cyan' | 'amber' | 'orange' | 'fuchsia';
  currentLang?: SupportedLang;
}

export const ThumbnailSelector: React.FC<ThumbnailSelectorProps> = ({
  thumbnailUrl,
  thumbnailSource,
  thumbnailLabel,
  onChangeThumbnail,
  onClearThumbnail,
  onAutoPickAI,
  onCaptureCurrentVideoFrame,
  isGeneratingAI = false,
  compact = false,
  accentTone = 'cyan',
  currentLang = 'fr',
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploadingCustom, setIsUploadingCustom] = useState(false);
  const [thumbError, setThumbError] = useState<string | null>(null);

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setThumbError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingCustom(true);
    try {
      const url = await uploadCustomThumbnailFile(file);
      sound.playSFX('coin');
      onChangeThumbnail(url, 'custom', translate(currentLang, 'thumbCustomEditedLabel'));
    } catch (err) {
      sound.playSFX('wasted');
      setThumbError(err instanceof Error ? err.message : translate(currentLang, 'thumbErrGeneric'));
    } finally {
      setIsUploadingCustom(false);
      e.target.value = '';
    }
  };

  const borderClass =
    accentTone === 'amber'
      ? 'border-amber-400/30 bg-amber-500/5'
      : accentTone === 'orange'
      ? 'border-orange-400/30 bg-orange-500/5'
      : accentTone === 'fuchsia'
      ? 'border-fuchsia-400/30 bg-fuchsia-500/5'
      : 'border-cyan-400/30 bg-cyan-500/5';

  return (
    <div className={`rounded-2xl border ${borderClass} ${compact ? 'p-2.5' : 'p-3'} space-y-2 text-left`}>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="text-[11px] font-bold text-white flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span>{translate(currentLang, 'thumbHeaderTitle')}</span>
        </div>
        {thumbnailSource && (
          <span
            className={`px-2 py-0.5 rounded-full text-[9px] font-bold flex items-center gap-1 ${
              thumbnailSource === 'custom'
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                : 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
            }`}
          >
            <Check className="w-2.5 h-2.5" />
            <span>
              {thumbnailLabel ||
                (thumbnailSource === 'custom'
                  ? translate(currentLang, 'thumbEditedBadge')
                  : translate(currentLang, 'thumbAutoAiBadge'))}
            </span>
          </span>
        )}
      </div>

      <div className="flex items-center gap-3">
        <div className="w-24 h-14 rounded-xl overflow-hidden bg-black/70 border border-white/15 shrink-0 flex items-center justify-center relative">
          {thumbnailUrl ? (
            <>
              <img
                src={thumbnailUrl}
                alt={translate(currentLang, 'thumbImgAlt')}
                className="w-full h-full object-cover"
              />
              {onClearThumbnail && (
                <button
                  type="button"
                  onClick={onClearThumbnail}
                  title={translate(currentLang, 'thumbResetTitle')}
                  className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-2.5 h-2.5" />
                </button>
              )}
            </>
          ) : (
            <span className="text-[9px] text-slate-400 text-center px-1">{translate(currentLang, 'thumbAutoAiShort')}</span>
          )}
        </div>

        <div className="flex-1 flex flex-wrap gap-1.5 min-w-0">
          <button
            type="button"
            disabled={isGeneratingAI || isUploadingCustom}
            onClick={() => {
              setThumbError(null);
              void onAutoPickAI();
            }}
            className="px-2.5 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-100 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isGeneratingAI ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            )}
            <span>{isGeneratingAI ? translate(currentLang, 'thumbAnalyzingBtn') : translate(currentLang, 'thumbAiBestBtn')}</span>
          </button>

          <button
            type="button"
            disabled={isUploadingCustom || isGeneratingAI}
            onClick={() => fileInputRef.current?.click()}
            className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isUploadingCustom ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ImagePlus className="w-3.5 h-3.5 text-emerald-300" />
            )}
            <span>{translate(currentLang, 'thumbEditImportBtn')}</span>
          </button>

          {onCaptureCurrentVideoFrame && (
            <button
              type="button"
              disabled={isGeneratingAI || isUploadingCustom}
              onClick={() => {
                setThumbError(null);
                void onCaptureCurrentVideoFrame();
              }}
              className="px-2.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-amber-200 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{translate(currentLang, 'thumbCaptureFrameBtn')}</span>
            </button>
          )}
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        onChange={handleFilePicked}
        className="hidden"
      />

      {thumbError && (
        <p className="text-[10px] text-rose-300 font-medium">{thumbError}</p>
      )}
    </div>
  );
};
