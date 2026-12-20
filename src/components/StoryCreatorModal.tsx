/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Camera,
  Video,
  Type,
  Box,
  Upload,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { StoryItem } from '../types/feed';
import { CustomAIFilter, ThreeDFilterPreset } from '../types/ai';
import { UserAccount } from '../utils/storage';
import { SupportedLang, translate } from '../utils/i18n';
import {
  formatUserSignature,
  sanitizeAvatar,
} from '../utils/avatars';
import { THREE_D_FILTER_PRESETS } from '../utils/threeDFilterEngine';
import { ThreeDFilterOverlay } from './ThreeDFilterOverlay';
import { uploadMediaWithResume } from '../utils/resumableUploadClient';
import { getFirebaseIdToken } from '../firebase';
import { sound } from '../utils/audioEngine';
import { UserSubscriptionState, getOrCreateVisitorId } from '../utils/subscriptionEngine';

interface StoryCreatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStoryCreated: (story: StoryItem) => void;
  currentUser: UserAccount;
  currentLang: SupportedLang;
  onQuotaStateSync?: (serverQuota: UserSubscriptionState) => void;
  onOpenSubscriptions?: (message?: string) => void;
}

const STORY_GRADIENTS = [
  'linear-gradient(135deg, #f97316, #db2777)',
  'linear-gradient(135deg, #06b6d4, #4f46e5)',
  'linear-gradient(135deg, #10b981, #0ea5e9)',
  'linear-gradient(135deg, #1e293b, #0f172a)',
];

export const StoryCreatorModal: React.FC<StoryCreatorModalProps> = ({
  isOpen,
  onClose,
  onStoryCreated,
  currentUser,
  currentLang,
  onQuotaStateSync,
  onOpenSubscriptions,
}) => {
  const [mode, setMode] = useState<'photo' | 'video' | 'text' | 'filter_3d'>('filter_3d');
  const [caption, setCaption] = useState('');
  const [gradientIdx, setGradientIdx] = useState(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [uploadPercent, setUploadPercent] = useState<number>(0);
  const [isPublishing, setIsPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // 3D WebGL Story state
  const [preset3d, setPreset3d] = useState<ThreeDFilterPreset>('cyber_visor_3d');
  const [intensity3d, setIntensity3d] = useState<number>(85);
  const [particles3d, setParticles3d] = useState<boolean>(true);
  const [useLiveCam, setUseLiveCam] = useState<boolean>(false);
  const [camActive, setCamActive] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const webglCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedMeta =
    THREE_D_FILTER_PRESETS.find((p) => p.id === preset3d) || THREE_D_FILTER_PRESETS[0];

  const active3dConfig: Partial<CustomAIFilter> = {
    filterName: translate(currentLang, selectedMeta.labelKey),
    is3dBeta: true,
    threeDFilterPreset: preset3d,
    threeDIntensity: intensity3d,
    threeDParticles: particles3d,
    threeDMetallic: 0.78,
    threeDPrimaryColor: selectedMeta.primaryColor,
    threeDSecondaryColor: selectedMeta.secondaryColor,
    accentColor: selectedMeta.accentHex,
  };

  useEffect(() => {
    if (!isOpen) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setCamActive(false);
      setUseLiveCam(false);
      setErrorMsg(null);
      setUploadPercent(0);
    }
  }, [isOpen]);

  useEffect(() => {
    let active = true;
    if (!isOpen || mode !== 'filter_3d' || !useLiveCam) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setCamActive(false);
      return;
    }
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'user' }, audio: false })
      .then((stream) => {
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        setCamActive(true);
      })
      .catch(() => {
        setCamActive(false);
        setUseLiveCam(false);
        setErrorMsg(translate(currentLang, 'cameraDeniedToast'));
      });
    return () => {
      active = false;
    };
  }, [isOpen, mode, useLiveCam, currentLang]);

  useEffect(() => {
    return () => {
      if (previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  if (!isOpen) return null;

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setErrorMsg(null);
    setSelectedFile(f);
    if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(f));
  };

  const capture3dSnapshotBlob = async (): Promise<Blob | null> => {
    const outCanvas = document.createElement('canvas');
    outCanvas.width = 720;
    outCanvas.height = 1280;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);

    // Draw background camera or clean portrait backdrop
    if (camActive && videoRef.current && videoRef.current.readyState >= 2) {
      const vw = videoRef.current.videoWidth || 720;
      const vh = videoRef.current.videoHeight || 1280;
      const scale = Math.max(outCanvas.width / vw, outCanvas.height / vh);
      const dw = vw * scale;
      const dh = vh * scale;
      ctx.save();
      ctx.translate(outCanvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(videoRef.current, (outCanvas.width - dw) / 2, (outCanvas.height - dh) / 2, dw, dh);
      ctx.restore();
    } else {
      const grad = ctx.createRadialGradient(
        outCanvas.width * 0.5,
        outCanvas.height * 0.4,
        40,
        outCanvas.width * 0.5,
        outCanvas.height * 0.5,
        outCanvas.height * 0.72
      );
      grad.addColorStop(0, '#0e7490');
      grad.addColorStop(0.55, '#111827');
      grad.addColorStop(1, '#09090b');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);
    }

    // Composite WebGL 3D canvas
    if (webglCanvasRef.current) {
      ctx.drawImage(webglCanvasRef.current, 0, 0, outCanvas.width, outCanvas.height);
    }

    // Draw custom professional creator signature watermark
    const sigText = formatUserSignature({
      signature: currentUser.signature,
      username: currentUser.username,
      name: currentUser.name,
    });
    ctx.fillStyle = 'rgba(0,0,0,0.52)';
    ctx.fillRect(0, outCanvas.height - 72, outCanvas.width, 72);
    ctx.fillStyle = currentUser.signatureAccent || '#38bdf8';
    ctx.font = 'bold 24px Outfit, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(sigText, outCanvas.width - 28, outCanvas.height - 28);

    return await new Promise<Blob | null>((resolve) =>
      outCanvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.9)
    );
  };

  const handlePublish = async () => {
    setErrorMsg(null);
    setIsPublishing(true);
    try {
      let mediaUrl = '';

      if (mode === 'photo' || mode === 'video') {
        if (!selectedFile) {
          setErrorMsg(translate(currentLang, 'errNeedFile'));
          setIsPublishing(false);
          return;
        }
        const uploaded = await uploadMediaWithResume({
          file: selectedFile,
          onProgress: (pct) => setUploadPercent(pct),
        });
        mediaUrl = uploaded.url;
      } else if (mode === 'filter_3d') {
        const snapBlob = await capture3dSnapshotBlob();
        if (snapBlob) {
          const snapFile = new File([snapBlob], `story_3d_${Date.now()}.jpg`, { type: 'image/jpeg' });
          const uploaded = await uploadMediaWithResume({
            file: snapFile,
            onProgress: (pct) => setUploadPercent(pct),
          });
          mediaUrl = uploaded.url;
        } else {
          mediaUrl = '/logo.png';
        }
      }

      const visitorId = getOrCreateVisitorId();
      const payload = {
        mediaType: mode,
        mediaUrl,
        caption: caption.trim(),
        textGradient: mode === 'text' ? STORY_GRADIENTS[gradientIdx] : undefined,
        threeDFilterConfig: mode === 'filter_3d' ? active3dConfig : undefined,
        visitorId,
        author: {
          authorUid: currentUser.firebaseUid,
          name: currentUser.name,
          username: currentUser.username,
          avatar: sanitizeAvatar(currentUser.avatar, currentUser.provider),
          signature: currentUser.signature,
          signatureStyle: currentUser.signatureStyle,
          signatureAccent: currentUser.signatureAccent,
        },
      };

      const token = await getFirebaseIdToken();
      const resp = await fetch('/api/stories', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(currentUser.firebaseUid ? { 'x-user-uid': currentUser.firebaseUid } : {}),
          ...(currentUser.username ? { 'x-username': currentUser.username } : {}),
          'x-visitor-id': visitorId,
        },
        body: JSON.stringify(payload),
      });
      const data = await resp.json().catch(() => null);
      if (resp.status === 429 || data?.quotaExceeded) {
        if (data?.quotaState) onQuotaStateSync?.(data.quotaState);
        sound.playSFX('laser');
        onOpenSubscriptions?.(data?.error || translate(currentLang, 'storyQuotaReachedErr'));
        throw new Error(data?.error || translate(currentLang, 'storyQuotaReachedErr'));
      }
      if (!resp.ok || !data?.story) {
        throw new Error(data?.error || translate(currentLang, 'storyPublishErr'));
      }
      if (data?.quotaState) {
        onQuotaStateSync?.(data.quotaState);
      }
      sound.playSFX('coin');
      onStoryCreated(data.story as StoryItem);
      setCaption('');
      setSelectedFile(null);
      setPreviewUrl('');
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || translate(currentLang, 'errAdNetwork'));
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none overflow-hidden">
      <div
        className="w-full h-[100dvh] max-w-none max-h-none aero-window rounded-none border-0 p-5 sm:p-8 flex flex-col overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-white/10 shrink-0">
          <h3 className="text-base sm:text-lg font-bold text-white font-display">
            {translate(currentLang, 'storyCreateTitle')}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={translate(currentLang, 'close')}
            className="w-9 h-9 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-orange-500/20 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Selector Tabs */}
        <div className="grid grid-cols-4 gap-1.5 mt-3 p-1 bg-neutral-900 rounded-2xl border border-white/10 shrink-0">
          {(
            [
              { id: 'filter_3d', icon: Box, label: translate(currentLang, 'storyFilter3d') },
              { id: 'photo', icon: Camera, label: translate(currentLang, 'storyPhoto') },
              { id: 'video', icon: Video, label: translate(currentLang, 'storyVideo') },
              { id: 'text', icon: Type, label: translate(currentLang, 'storyText') },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                sound.playUiSound('tab');
                setMode(tab.id);
                setErrorMsg(null);
              }}
              className={`py-2 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                mode === tab.id
                  ? 'bg-orange-500 text-black'
                  : 'text-neutral-300 hover:text-white hover:bg-white/5'
              }`}
            >
              <tab.icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Preview & Controls */}
        <div className="mt-3 flex-1 overflow-y-auto no-scrollbar space-y-3">
          {mode === 'filter_3d' && (
            <>
              <div className="relative w-full aspect-[9/14] max-h-72 mx-auto rounded-2xl overflow-hidden bg-neutral-950 border border-cyan-500/30">
                {useLiveCam ? (
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className="w-full h-full object-cover -scale-x-100"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-slate-900 via-cyan-950/70 to-neutral-950 flex items-center justify-center">
                    <Sparkles className="w-10 h-10 text-cyan-400/50" />
                  </div>
                )}
                <ThreeDFilterOverlay
                  config={active3dConfig}
                  onCanvasReady={(c) => {
                    webglCanvasRef.current = c;
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    sound.playUiSound('toggle');
                    setUseLiveCam((prev) => !prev);
                  }}
                  className="absolute top-2.5 right-2.5 px-3 py-1.5 rounded-full bg-black/70 hover:bg-black text-white text-xs font-semibold border border-white/20 cursor-pointer"
                >
                  {useLiveCam ? translate(currentLang, 'sampleFaceLabel') : translate(currentLang, 'webcamLabel')}
                </button>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
                {THREE_D_FILTER_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      sound.playUiSound('tab');
                      setPreset3d(p.id);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer border ${
                      preset3d === p.id
                        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400'
                        : 'bg-neutral-900 text-neutral-300 border-white/10 hover:text-white'
                    }`}
                  >
                    {translate(currentLang, p.labelKey)}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between gap-3 text-xs text-neutral-300 px-1">
                <label className="flex items-center gap-2 flex-1">
                  <span>3D</span>
                  <input
                    type="range"
                    min={30}
                    max={100}
                    value={intensity3d}
                    onChange={(e) => setIntensity3d(Number(e.target.value))}
                    className="flex-1 accent-cyan-400"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    sound.playUiSound('toggle');
                    setParticles3d((p) => !p);
                  }}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer flex items-center gap-1 ${
                    particles3d ? 'border-cyan-400 text-cyan-200 bg-cyan-500/15' : 'border-white/15 text-neutral-400'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Particules</span>
                </button>
              </div>
            </>
          )}

          {(mode === 'photo' || mode === 'video') && (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept={mode === 'photo' ? 'image/*' : 'video/*'}
                onChange={handleFilePick}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-4 rounded-2xl border-2 border-dashed border-orange-500/40 bg-neutral-900/70 hover:bg-neutral-900 text-orange-200 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>
                  {mode === 'photo'
                    ? translate(currentLang, 'storyPickImage')
                    : translate(currentLang, 'storyPickVideo')}
                </span>
              </button>

              {previewUrl && (
                <div className="w-full max-h-64 rounded-2xl overflow-hidden bg-black border border-white/10 flex items-center justify-center">
                  {mode === 'photo' ? (
                    <img src={previewUrl} alt="Story Preview" className="max-h-64 w-full object-contain" />
                  ) : (
                    <video
                      src={previewUrl}
                      controls
                      playsInline
                      onError={(e) => {
                        const v = e.currentTarget;
                        const cur = v.getAttribute('src') || '';
                        if (v.dataset.fallbackDone) return;
                        if (cur.startsWith('/uploads/')) {
                          v.dataset.fallbackDone = '1';
                          v.src = cur.replace(/^\/uploads\//, '/cdn/media/');
                        } else if (/^https?:\/\//i.test(cur) && !cur.includes('/api/media-proxy')) {
                          v.dataset.fallbackDone = '1';
                          v.src = `/api/media-proxy?url=${encodeURIComponent(cur)}`;
                        }
                      }}
                      className="max-h-64 w-full object-contain"
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {mode === 'text' && (
            <div className="space-y-3">
              <div
                style={{ background: STORY_GRADIENTS[gradientIdx] }}
                className="w-full h-48 rounded-2xl p-6 flex items-center justify-center text-center shadow-inner"
              >
                <p className="text-white font-display font-bold text-lg sm:text-xl break-words">
                  {caption.trim() || translate(currentLang, 'storyTextPlaceholder')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {STORY_GRADIENTS.map((g, idx) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGradientIdx(idx)}
                    style={{ background: g }}
                    className={`w-8 h-8 rounded-full cursor-pointer border-2 ${
                      gradientIdx === idx ? 'border-white scale-110' : 'border-transparent'
                    }`}
                  />
                ))}
              </div>
            </div>
          )}

          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            maxLength={240}
            placeholder={translate(currentLang, 'storyTextPlaceholder')}
            className="w-full px-3.5 py-2.5 rounded-2xl bg-neutral-900 border border-white/15 text-sm text-white placeholder-neutral-400 focus:outline-none focus:border-orange-400"
          />

          {isPublishing && uploadPercent > 0 && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-orange-300 tabular-nums">
                <span>{translate(currentLang, 'uploadChunkProgress')}</span>
                <span>{uploadPercent}%</span>
              </div>
              <div className="w-full h-1.5 bg-neutral-800 rounded-full overflow-hidden">
                <div
                  style={{ width: `${uploadPercent}%` }}
                  className="h-full bg-gradient-to-r from-orange-500 to-amber-400 transition-all"
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs">
              {errorMsg}
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={isPublishing}
          onClick={handlePublish}
          className="mt-4 w-full py-3 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 hover:opacity-95 disabled:opacity-50 text-black font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer shrink-0 shadow-lg shadow-orange-500/20"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>
            {isPublishing
              ? translate(currentLang, 'publishingStory')
              : translate(currentLang, 'storyPublish')}
          </span>
        </button>
      </div>
    </div>
  );
};
