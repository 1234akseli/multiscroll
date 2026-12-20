/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import {
  X,
  Upload,
  Video,
  Globe,
  Lock,
  Users,
  Star,
  Check,
  Play,
  Volume2,
  VolumeX,
  Film,
  Sparkles,
  Gamepad2,
  Camera,
  Share2,
  Flame,
  ShieldCheck,
  AlertCircle,
  ArrowRight,
  FileText,
  Music2,
  Image as ImageIcon,
  AppWindow,
  Box,
  ArrowLeft,
  Trash2,
  Plus,
  Link as LinkIcon,
  RefreshCw
} from 'lucide-react';
import { MediaItem } from '../types/feed';
import { PlayableGameConfig, PlayableAppConfig } from '../types/ai';
import { UserAccount } from '../utils/storage';
import { sound } from '../utils/audioEngine';
import { SupportedLang, translate, translateVars } from '../utils/i18n';
import { sanitizeAvatar } from '../utils/avatars';
import { parseFilterPrompt, renderARFilterCanvas } from '../utils/arFilterEngine';
import { buildCustomGameHtml } from '../utils/customHtmlGameBuilder';
import { buildCustomAppHtml, detectCustomAppArchetype, getAppCategoryLabel } from '../utils/customHtmlAppBuilder';
import { AppliedAudioMeta } from './SoundPickerModal';
import { resolvePostTitle } from '../utils/postDefaults';
import { moderateContent, sanitizeInappropriateWords } from '../utils/accountValidation';
import { uploadMediaWithResume } from '../utils/resumableUploadClient';
import { PublishInteractionToggles } from './PublishInteractionToggles';
import { getFirebaseIdToken } from '../firebase';
import { UserSubscriptionState } from '../utils/subscriptionEngine';
import { MAX_VIDEO_SECONDS, probeLocalVideoDuration } from '../utils/postClassification';
import { ThumbnailSelector } from './ThumbnailSelector';
import {
  captureBestVideoFrameAI,
  captureVideoStartFrame,
  captureVideoFrameAtTime,
  captureBestGameOrAppFrameAI,
  captureFilterPosterAI,
} from '../utils/smartThumbnailEngine';
import { detectCrossStudioMismatch } from '../utils/aiConversationalEngine';

interface PublishPhotoSlide {
  id: string;
  previewUrl: string;
  uploadedUrl: string;
  fileName: string;
  uploading: boolean;
  progress: number;
}

interface PublishVideoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPublishVideo: (item: MediaItem) => Promise<boolean> | boolean | void;
  onOpenGameCreator?: () => void;
  onOpenAppCreator?: () => void;
  onOpenAIFilter?: () => void;
  onOpenTextPost?: () => void;
  currentUser?: UserAccount;
  currentLang?: SupportedLang;
  initialTab?: PublishTab;
  isGuest?: boolean;
  onRequireAuth?: () => void;
  onOpenDraftSoundPicker?: (
    draftTitle: string,
    currentAudio: AppliedAudioMeta | null,
    onSelect: (audio: AppliedAudioMeta) => void
  ) => void;
  onQuotaStateSync?: (serverQuota: UserSubscriptionState) => void;
  onOpenSubscriptions?: () => void;
}

export type VideoVisibility = 'public' | 'private' | 'friends' | 'subscribers';
export type PublishTab = 'video' | 'photo' | 'gif' | 'game' | 'app' | 'filter';

export const PublishVideoModal: React.FC<PublishVideoModalProps> = ({
  isOpen,
  onClose,
  onPublishVideo,
  onOpenGameCreator,
  onOpenAppCreator,
  onOpenAIFilter,
  onOpenTextPost,
  currentUser,
  currentLang = 'fr',
  initialTab = 'video',
  isGuest = false,
  onRequireAuth,
  onOpenDraftSoundPicker,
  onQuotaStateSync,
  onOpenSubscriptions,
}) => {
  const [activeTab, setActiveTab] = useState<PublishTab>(initialTab);
  const [selectedAudio, setSelectedAudio] = useState<AppliedAudioMeta | null>(null);

  React.useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
    if (!isOpen) {
      uploadAbortRef.current?.abort();
      uploadAbortRef.current = null;
      uploadGenRef.current += 1;
      if (activeObjectUrlRef.current) {
        try { URL.revokeObjectURL(activeObjectUrlRef.current); } catch {}
        activeObjectUrlRef.current = null;
      }
      setSelectedAudio(null);
      setVideoTitle('');
      setVideoCaption('');
      setVideoUrl('');
      setVideoFileName('');
      setPhotoTitle('');
      setPhotoUrl('');
      setPhotoFileName('');
      setPhotoItems((prev) => {
        prev.forEach((p) => {
          if (p.previewUrl.startsWith('blob:')) {
            try { URL.revokeObjectURL(p.previewUrl); } catch {}
          }
        });
        return [];
      });
      setCustomPosterUrl('');
      setPosterSource(null);
      setPosterLabel(null);
      setIsCapturingThumb(false);
      setGifTitle('');
      setGifUrl('');
      setGifFileName('');
      setGameTitle('');
      setGamePrompt('');
      setAppTitle('');
      setAppPrompt('');
      setFilterName('');
      setFilterPrompt('');
      setVideoDurationSeconds(0);
      setUploadProgress(null);
      setUploadStatusText(null);
      setIs3dBeta(false);
      setAllowComments(true);
      setAllowRemix(true);
      setErrorMessage(null);
      setRemoteVideoUrlInput('');
      setIsLoadingRemoteVideoUrl(false);
    }
  }, [isOpen, initialTab]);

  // Video State (strictly video only)
  const [videoTitle, setVideoTitle] = useState<string>('');
  const [videoCaption, setVideoCaption] = useState<string>('');
  const [videoTagsInput, setVideoTagsInput] = useState<string>('');
  const [visibility, setVisibility] = useState<VideoVisibility>('public');
  const [videoUrl, setVideoUrl] = useState<string>('');
  const [videoFileName, setVideoFileName] = useState<string>('');
  const [videoDurationSeconds, setVideoDurationSeconds] = useState<number>(0);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadStatusText, setUploadStatusText] = useState<string | null>(null);
  const [audioVibe] = useState<'cinematic' | 'synth' | 'lofi' | 'ambient'>('cinematic');
  const [isPreviewMuted, setIsPreviewMuted] = useState<boolean>(true);
  const [remoteVideoUrlInput, setRemoteVideoUrlInput] = useState<string>('');
  const [isLoadingRemoteVideoUrl, setIsLoadingRemoteVideoUrl] = useState<boolean>(false);

  // Photo State (1 static image OR multiple images = PPT d'images)
  const [photoTitle, setPhotoTitle] = useState<string>('');
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [photoFileName, setPhotoFileName] = useState<string>('');
  const [photoItems, setPhotoItems] = useState<PublishPhotoSlide[]>([]);
  const [photoTagsInput, setPhotoTagsInput] = useState<string>('');

  // Smart Thumbnail State (editable or AI best-moment)
  const [customPosterUrl, setCustomPosterUrl] = useState<string>('');
  const [posterSource, setPosterSource] = useState<'ai' | 'custom' | null>(null);
  const [posterLabel, setPosterLabel] = useState<string | null>(null);
  const [isCapturingThumb, setIsCapturingThumb] = useState<boolean>(false);

  // GIF State (strictly .gif only)
  const [gifTitle, setGifTitle] = useState<string>('');
  const [gifUrl, setGifUrl] = useState<string>('');
  const [gifFileName, setGifFileName] = useState<string>('');
  const [gifTagsInput, setGifTagsInput] = useState<string>('');

  // Game State
  const [gamePrompt, setGamePrompt] = useState<string>('');
  const [gameTitle, setGameTitle] = useState<string>('');
  const [gameGenre] = useState<string>('');

  // App State
  const [appPrompt, setAppPrompt] = useState<string>('');
  const [appTitle, setAppTitle] = useState<string>('');

  // Filter State
  const [filterPrompt, setFilterPrompt] = useState<string>('');
  const [filterName, setFilterName] = useState<string>('');
  const [is3dBeta, setIs3dBeta] = useState<boolean>(false);
  const [allowComments, setAllowComments] = useState<boolean>(true);
  const [allowRemix, setAllowRemix] = useState<boolean>(true);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const photoFileInputRef = useRef<HTMLInputElement | null>(null);
  const gifFileInputRef = useRef<HTMLInputElement | null>(null);
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const uploadGenRef = useRef<number>(0);

  React.useEffect(() => {
    return () => {
      uploadAbortRef.current?.abort();
      uploadAbortRef.current = null;
      if (activeObjectUrlRef.current) {
        try { URL.revokeObjectURL(activeObjectUrlRef.current); } catch {}
        activeObjectUrlRef.current = null;
      }
    };
  }, []);

  if (!isOpen) return null;

  const uploadMediaFile = (
    file: File,
    onPreview: (url: string) => void,
    onReset: () => void
  ) => {
    uploadAbortRef.current?.abort();
    const ctrl = new AbortController();
    uploadAbortRef.current = ctrl;
    const gen = ++uploadGenRef.current;

    if (activeObjectUrlRef.current) {
      try { URL.revokeObjectURL(activeObjectUrlRef.current); } catch {}
      activeObjectUrlRef.current = null;
    }

    const objectPreviewUrl = URL.createObjectURL(file);
    activeObjectUrlRef.current = objectPreviewUrl;
    onPreview(objectPreviewUrl);
    setUploadProgress(0);
    setUploadStatusText(null);

    uploadMediaWithResume({
      file,
      signal: ctrl.signal,
      onProgress: (pct, statusText) => {
        if (uploadGenRef.current !== gen || ctrl.signal.aborted) return;
        setUploadProgress(pct);
        if (statusText) setUploadStatusText(statusText);
      },
    })
      .then((result) => {
        if (uploadGenRef.current !== gen || ctrl.signal.aborted) return;
        setUploadProgress(null);
        setUploadStatusText(null);
        if (result?.url) {
          onPreview(result.url);
          if (activeObjectUrlRef.current === objectPreviewUrl) {
            try { URL.revokeObjectURL(objectPreviewUrl); } catch {}
            activeObjectUrlRef.current = null;
          }
        }
      })
      .catch((err) => {
        if (
          uploadGenRef.current !== gen ||
          ctrl.signal.aborted ||
          (err instanceof Error && err.name === 'AbortError')
        ) {
          return;
        }
        setUploadProgress(null);
        setUploadStatusText(null);
        setErrorMessage(
          (err instanceof Error && err.message) || translate(currentLang, 'errUploadFailedRetry')
        );
        sound.playSFX('wasted');
        if (activeObjectUrlRef.current === objectPreviewUrl) {
          try { URL.revokeObjectURL(objectPreviewUrl); } catch {}
          activeObjectUrlRef.current = null;
        }
        onReset();
      });
  };

  const handleLoadRemoteVideoUrl = async () => {
    setErrorMessage(null);
    const raw = remoteVideoUrlInput.trim();
    if (!raw) return;
    if (!(/^https?:\/\//i.test(raw) || raw.startsWith('/')) || /\.svg(\?.*)?$/i.test(raw)) {
      setErrorMessage(translate(currentLang, 'errMediaLinkNotAllowed'));
      sound.playSFX('wasted');
      return;
    }
    if (/\.(jpg|jpeg|png|webp|gif|mp3|wav|ogg|aac|flac|m4a)(\?.*)?$/i.test(raw)) {
      setErrorMessage(translate(currentLang, 'errBadMedia'));
      sound.playSFX('wasted');
      return;
    }

    const probeUrl = (candidate: string): Promise<{ ok: boolean; duration: number | null; resolvedUrl: string }> =>
      new Promise((resolve) => {
        const el = document.createElement('video');
        el.preload = 'metadata';
        el.muted = true;
        if (/^https?:\/\//i.test(candidate) && !candidate.includes('/api/media-proxy')) {
          el.crossOrigin = 'anonymous';
        }
        let settled = false;
        const finish = (ok: boolean, duration: number | null) => {
          if (settled) return;
          settled = true;
          try { el.removeAttribute('src'); el.load(); } catch {}
          resolve({ ok, duration, resolvedUrl: candidate });
        };
        const timer = window.setTimeout(() => finish(true, null), 7500);
        el.onloadedmetadata = () => {
          window.clearTimeout(timer);
          const d = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : null;
          finish(true, d);
        };
        el.onerror = () => {
          window.clearTimeout(timer);
          finish(false, null);
        };
        el.src = candidate;
      });

    setIsLoadingRemoteVideoUrl(true);
    try {
      let res = await probeUrl(raw);
      if (!res.ok && /^https?:\/\//i.test(raw) && !raw.includes('/api/media-proxy')) {
        res = await probeUrl(`/api/media-proxy?url=${encodeURIComponent(raw)}`);
      }
      if (!res.ok) {
        setErrorMessage('Impossible de charger cette vidéo distante. Vérifiez le lien direct (MP4, WebM, MOV).');
        sound.playSFX('wasted');
        return;
      }
      if (res.duration && Math.round(res.duration) >= MAX_VIDEO_SECONDS) {
        const rounded = Math.round(res.duration);
        const mins = Math.floor(rounded / 60);
        const secs = rounded % 60;
        setErrorMessage(
          translateVars(currentLang, 'errVideoMustBeUnder10mDetected', {
            dur: `${mins}m${String(secs).padStart(2, '0')}s`,
          }) + translate(currentLang, 'errUseFilmsTabHint')
        );
        sound.playSFX('wasted');
        return;
      }
      const rounded = res.duration ? Math.round(res.duration) : 0;
      setVideoDurationSeconds(rounded);
      setCustomPosterUrl('');
      setPosterSource(null);
      setPosterLabel(null);
      setVideoFileName(raw.split('?')[0].split('/').pop() || raw);
      setVideoUrl(res.resolvedUrl);
      sound.playSFX('coin');
      setIsCapturingThumb(true);
      void captureVideoStartFrame(res.resolvedUrl, { upload: true })
        .then((thumb) => {
          if (thumb?.url) {
            setCustomPosterUrl((prev) => prev || thumb.url);
            setPosterSource((prev) => prev || 'ai');
            setPosterLabel((prev) => prev || thumb.label);
          }
        })
        .finally(() => setIsCapturingThumb(false));
    } finally {
      setIsLoadingRemoteVideoUrl(false);
    }
  };

  // Strictly handles 1 VIDEO file upload only (no photos, no GIFs, no SVG)
  const handleSingleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    const isVideo =
      (file.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|avi|m4v)$/i.test(file.name)) &&
      !/\.(jpg|jpeg|png|webp|gif|bmp|svg|mp3|wav|ogg)$/i.test(file.name);

    if (!isVideo) {
      setErrorMessage(translate(currentLang, 'errBadMedia'));
      sound.playSFX('wasted');
      e.target.value = '';
      return;
    }

    setVideoDurationSeconds(0);
    setUploadProgress(0);
    setUploadStatusText(translate(currentLang, 'errCheckingUnder10m'));
    void probeLocalVideoDuration(file).then((probedSec) => {
      if (probedSec !== null && Math.round(probedSec) >= MAX_VIDEO_SECONDS) {
        const mins = Math.floor(Math.round(probedSec) / 60);
        const secs = Math.round(probedSec) % 60;
        setUploadProgress(null);
        setUploadStatusText(null);
        setVideoUrl('');
        setVideoFileName('');
        e.target.value = '';
        setErrorMessage(
          translateVars(currentLang, 'errVideoMustBeUnder10mDetected', {
            dur: `${mins}m${String(secs).padStart(2, '0')}s`,
          }) + translate(currentLang, 'errUseFilmsTabHint')
        );
        sound.playSFX('wasted');
        return;
      }
      setCustomPosterUrl('');
      setPosterSource(null);
      setPosterLabel(null);
      setVideoFileName(file.name);
      uploadMediaFile(
        file,
        (url) => {
          setVideoUrl(url);
          if (url && !url.startsWith('blob:')) {
            setIsCapturingThumb(true);
            void captureVideoStartFrame(url, { upload: true })
              .then((res) => {
                if (res?.url) {
                  setCustomPosterUrl((prev) => prev || res.url);
                  setPosterSource((prev) => prev || 'ai');
                  setPosterLabel((prev) => prev || res.label);
                }
              })
              .finally(() => setIsCapturingThumb(false));
          }
        },
        () => {
          setVideoUrl('');
          setVideoFileName('');
        }
      );
      sound.playSFX('coin');
    });
  };

  // Supports 1 static image (normal photo) OR multiple images ("PPT d'images")
  const handlePhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length === 0) return;

    const validFiles: File[] = [];
    for (const file of files) {
      const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
      const isGif = file.type === 'image/gif' || /\.gif$/i.test(file.name);
      const isStaticImage =
        !isSvg &&
        !isGif &&
        ((file.type === 'image/png' || file.type === 'image/jpeg' || file.type === 'image/webp') ||
          /\.(png|jpg|jpeg|webp)$/i.test(file.name));

      if (!isStaticImage) {
        setErrorMessage(
          isGif
            ? translate(currentLang, 'errBadGif')
            : translate(currentLang, 'errBadPhoto')
        );
        sound.playSFX('wasted');
        e.target.value = '';
        return;
      }
      validFiles.push(file);
    }

    sound.playSFX('coin');
    const ctrl = uploadAbortRef.current || new AbortController();
    uploadAbortRef.current = ctrl;
    const gen = uploadGenRef.current;

    const newEntries: PublishPhotoSlide[] = validFiles.map((f, idx) => ({
      id: `pub_photo_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      previewUrl: URL.createObjectURL(f),
      uploadedUrl: '',
      fileName: f.name,
      uploading: true,
      progress: 0,
    }));

    setPhotoItems((prev) => {
      const combined = [...prev, ...newEntries];
      setPhotoFileName(
        combined.length > 1
          ? translateVars(currentLang, 'pptImagesCountParens', { n: combined.length })
          : combined[0]?.fileName || ''
      );
      return combined;
    });

    newEntries.forEach((entry, idx) => {
      const f = validFiles[idx];
      uploadMediaWithResume({
        file: f,
        signal: ctrl.signal,
        onProgress: (pct) => {
          if (uploadGenRef.current !== gen || ctrl.signal.aborted) return;
          setPhotoItems((prev) =>
            prev.map((item) => (item.id === entry.id ? { ...item, progress: pct } : item))
          );
        },
      })
        .then((result) => {
          if (uploadGenRef.current !== gen || ctrl.signal.aborted) return;
          if (result?.url) {
            setPhotoItems((prev) => {
              const updated = prev.map((item) =>
                item.id === entry.id
                  ? { ...item, uploadedUrl: result.url, uploading: false, progress: 100 }
                  : item
              );
              const firstUrl = updated.find((u) => u.uploadedUrl)?.uploadedUrl || '';
              if (firstUrl) setPhotoUrl(firstUrl);
              return updated;
            });
          }
        })
        .catch((err) => {
          if (uploadGenRef.current !== gen || ctrl.signal.aborted) return;
          setErrorMessage((err instanceof Error && err.message) || translate(currentLang, 'errImageUploadFail'));
          setPhotoItems((prev) => prev.filter((item) => item.id !== entry.id));
          sound.playSFX('wasted');
        });
    });
    e.target.value = '';
  };

  const movePublishPhotoSlide = (index: number, delta: -1 | 1) => {
    setPhotoItems((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
    sound.playSFX('coin');
  };

  const removePublishPhotoSlide = (id: string) => {
    setPhotoItems((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target?.previewUrl.startsWith('blob:')) {
        try { URL.revokeObjectURL(target.previewUrl); } catch {}
      }
      const next = prev.filter((p) => p.id !== id);
      setPhotoFileName(
        next.length > 1
          ? translateVars(currentLang, 'pptImagesCountParens', { n: next.length })
          : next[0]?.fileName || ''
      );
      setPhotoUrl(next.find((p) => p.uploadedUrl)?.uploadedUrl || '');
      return next;
    });
  };

  // Handles animated GIF file upload strictly (.gif only)
  const handleGifFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    const isGif = file.type === 'image/gif' || /\.gif$/i.test(file.name);

    if (!isGif) {
      setErrorMessage(translate(currentLang, 'errBadGif'));
      sound.playSFX('wasted');
      e.target.value = '';
      return;
    }

    setGifFileName(file.name);
    uploadMediaFile(
      file,
      (url) => setGifUrl(url),
      () => {
        setGifUrl('');
        setGifFileName('');
      }
    );
    sound.playSFX('coin');
  };

  // Helper for visibility tag (without #)
  const getVisibilityTag = (v: VideoVisibility) => {
    switch (v) {
      case 'public': return 'Public';
      case 'private': return 'Privé';
      case 'friends': return 'AmisSeulement';
      case 'subscribers': return 'AbonnésSeulement';
    }
  };

  // 1. Publish GIF
  const handlePublishGif = async () => {
    if (uploadProgress !== null || gifUrl.startsWith('blob:')) {
      setErrorMessage(translate(currentLang, 'errFileStillUploadingWait'));
      return;
    }
    if (!gifUrl.trim()) {
      setErrorMessage(translate(currentLang, 'errNeedFile'));
      sound.playSFX('wasted');
      return;
    }

    if (isGuest || !currentUser?.isLoggedIn || currentUser?.provider === 'guest') {
      onRequireAuth?.();
      return;
    }

    const gifTitleMod = sanitizeInappropriateWords(gifTitle);
    const gifTagsMod = sanitizeInappropriateWords(gifTagsInput);
    if (gifTitleMod.blockedDangerous || gifTagsMod.blockedDangerous) {
      setErrorMessage(gifTitleMod.reason || gifTagsMod.reason || translate(currentLang, 'errDangerousContentBlocked'));
      sound.playSFX('laser');
      return;
    }

    setIsPublishing(true);
    sound.playSFX('levelup');

    const rawTags = gifTagsMod.sanitized
      .split(/[\s,]+/)
      .map((t) => t.replace(/^#+/, '').trim())
      .filter(Boolean);

    const finalTags = Array.from(new Set([...rawTags, getVisibilityTag(visibility), 'GIF', '60FPS', 'AeroModern']));
    const authorName = currentUser?.name || translate(currentLang, 'creatorLabel');
    const cleanGifTitle = resolvePostTitle(gifTitleMod.sanitized, currentLang);

    const newGifPost: MediaItem = {
      id: `gif_post_${Date.now()}`,
      type: 'gif',
      category: 'gifs',
      title: cleanGifTitle,
      caption: '',
      tags: finalTags,
      visibility,
      allowComments,
      author: {
        name: authorName,
        username: currentUser?.username || 'creator',
        avatar: sanitizeAvatar(currentUser?.avatar, currentUser?.provider),
        verified: true,
      },
      mediaUrl: gifUrl,
      duration: 12,
      isUserUploaded: true,
      likes: 0,
      commentsCount: 0,
      bookmarksCount: 0,
      sharesCount: 0,
      userLiked: false,
      comments: [],
      createdAt: new Date().toISOString(),
      audio: {
        id: `aud_gif_${Date.now()}`,
        title: cleanGifTitle,
        artist: authorName,
        soundType: 'synth',
      },
      gifMeta: {
        fps: 60,
        source: 'MultiScroll 60 FPS',
      },
      ...(selectedAudio ? { audioUrl: selectedAudio.audioUrl, audio: selectedAudio.audio } : {}),
    };

    const ok = await onPublishVideo(newGifPost);
    setIsPublishing(false);
    if (ok !== false) {
      setSelectedAudio(null);
      onClose();
    }
  };

  // 2. Publish Video (strictly video <= 20min or film > 20min)
  const handlePublishVideo = async () => {
    if (uploadProgress !== null || videoUrl.startsWith('blob:')) {
      setErrorMessage(translate(currentLang, 'errFileStillUploadingWait'));
      return;
    }
    if (!videoUrl.trim()) {
      setErrorMessage(translate(currentLang, 'errNeedFile'));
      sound.playSFX('wasted');
      return;
    }

    if (isGuest || !currentUser?.isLoggedIn || currentUser?.provider === 'guest') {
      onRequireAuth?.();
      return;
    }

    const vidTitleMod = sanitizeInappropriateWords(videoTitle);
    const vidCaptionMod = sanitizeInappropriateWords(videoCaption);
    const vidTagsMod = sanitizeInappropriateWords(videoTagsInput);
    if (vidTitleMod.blockedDangerous || vidCaptionMod.blockedDangerous || vidTagsMod.blockedDangerous) {
      setErrorMessage(
        vidTitleMod.reason || vidCaptionMod.reason || vidTagsMod.reason || translate(currentLang, 'errDangerousContentBlocked')
      );
      sound.playSFX('laser');
      return;
    }

    setIsPublishing(true);
    sound.playSFX('levelup');

    const rawTags = vidTagsMod.sanitized
      .split(/[\s,]+/)
      .map((t) => t.replace(/^#+/, '').trim())
      .filter(Boolean);

    const finalTags = Array.from(new Set([...rawTags, getVisibilityTag(visibility), 'Video60FPS']));
    const authorName = currentUser?.name || translate(currentLang, 'creatorLabel');
    const cleanVideoTitle = resolvePostTitle(vidTitleMod.sanitized, currentLang);

    const resolvedDur = Math.max(1, Math.round(videoDurationSeconds || 18));
    if (resolvedDur >= MAX_VIDEO_SECONDS) {
      setIsPublishing(false);
      setErrorMessage(translate(currentLang, 'errVideoMustBeUnder10m'));
      sound.playSFX('wasted');
      return;
    }

    const newMediaPost: MediaItem = {
      id: `vid_post_${Date.now()}`,
      type: 'video',
      category: 'videos',
      title: cleanVideoTitle,
      caption: vidCaptionMod.sanitized.trim(),
      tags: finalTags,
      visibility,
      allowComments,
      author: {
        name: authorName,
        username: currentUser?.username || 'creator',
        avatar: sanitizeAvatar(currentUser?.avatar, currentUser?.provider),
        verified: true,
      },
      mediaUrl: videoUrl,
      posterUrl:
        customPosterUrl.trim() ||
        (await captureBestVideoFrameAI(videoUrl, resolvedDur))?.url ||
        undefined,
      duration: resolvedDur,
      isUserUploaded: true,
      likes: 0,
      commentsCount: 0,
      bookmarksCount: 0,
      sharesCount: 0,
      userLiked: false,
      comments: [],
      createdAt: new Date().toISOString(),
      audio: selectedAudio?.audio || {
        id: `aud_vid_${Date.now()}`,
        title: cleanVideoTitle,
        artist: authorName,
        soundType: audioVibe === 'synth' ? 'synth' : 'chiptune',
      },
      ...(selectedAudio?.audioUrl ? { audioUrl: selectedAudio.audioUrl } : {}),
    };

    const ok = await onPublishVideo(newMediaPost);
    setIsPublishing(false);
    if (ok !== false) {
      setSelectedAudio(null);
      onClose();
    }
  };

  // 2b. Publish Photo (1 normal image OR multiple images = PPT d'images)
  const handlePublishPhoto = async () => {
    if (photoItems.some((p) => p.uploading) || uploadProgress !== null) {
      setErrorMessage(translate(currentLang, 'errImagesUploadWait'));
      return;
    }
    const readyUrls = photoItems
      .map((p) => p.uploadedUrl.trim())
      .filter((u) => Boolean(u) && !u.startsWith('blob:'));
    const primaryUrl = readyUrls[0] || (photoUrl && !photoUrl.startsWith('blob:') ? photoUrl.trim() : '');
    if (!primaryUrl) {
      setErrorMessage(translate(currentLang, 'errNeedFile'));
      sound.playSFX('wasted');
      return;
    }

    if (isGuest || !currentUser?.isLoggedIn || currentUser?.provider === 'guest') {
      onRequireAuth?.();
      return;
    }

    const photoTitleMod = sanitizeInappropriateWords(photoTitle);
    const photoTagsMod = sanitizeInappropriateWords(photoTagsInput);
    if (photoTitleMod.blockedDangerous || photoTagsMod.blockedDangerous) {
      setErrorMessage(photoTitleMod.reason || photoTagsMod.reason || translate(currentLang, 'errDangerousContentBlocked'));
      sound.playSFX('laser');
      return;
    }

    setIsPublishing(true);
    sound.playSFX('levelup');

    const rawTags = photoTagsMod.sanitized
      .split(/[\s,]+/)
      .map((t) => t.replace(/^#+/, '').trim())
      .filter(Boolean);

    const finalTags = Array.from(new Set([...rawTags, getVisibilityTag(visibility), 'Photo']));
    const authorName = currentUser?.name || translate(currentLang, 'creatorLabel');
    const cleanPhotoTitle = resolvePostTitle(photoTitleMod.sanitized, currentLang);

    const newPhotoPost: MediaItem = {
      id: `photo_post_${Date.now()}`,
      type: 'photo',
      category: 'images',
      title: cleanPhotoTitle,
      caption: '',
      tags: finalTags,
      visibility,
      allowComments,
      author: {
        name: authorName,
        username: currentUser?.username || 'creator',
        avatar: sanitizeAvatar(currentUser?.avatar, currentUser?.provider),
        verified: true,
      },
      mediaUrl: primaryUrl,
      posterUrl: primaryUrl,
      ...(readyUrls.length > 1 ? { imageUrls: readyUrls } : {}),
      duration: readyUrls.length > 1 ? readyUrls.length * 6 : 10,
      isUserUploaded: true,
      likes: 0,
      commentsCount: 0,
      bookmarksCount: 0,
      sharesCount: 0,
      userLiked: false,
      comments: [],
      createdAt: new Date().toISOString(),
      audio: selectedAudio?.audio || {
        id: `aud_img_${Date.now()}`,
        title: cleanPhotoTitle,
        artist: authorName,
        soundType: 'ambient',
      },
      ...(selectedAudio?.audioUrl ? { audioUrl: selectedAudio.audioUrl } : {}),
    };

    const ok = await onPublishVideo(newPhotoPost);
    setIsPublishing(false);
    if (ok !== false) {
      setSelectedAudio(null);
      onClose();
    }
  };

  // 2. Publish Game (synthesized uniquely with customHtml via 6 AIs — zero racing/runner default)
  const handlePublishGameDirect = async () => {
    if (isGuest || !currentUser?.isLoggedIn || currentUser?.provider === 'guest') {
      onRequireAuth?.();
      return;
    }

    const mismatch = detectCrossStudioMismatch(`${gameTitle} ${gamePrompt}`.trim(), 'game', currentLang);
    if (mismatch) {
      setErrorMessage(mismatch.message);
      sound.playSFX('laser');
      return;
    }

    const promptCheck = moderateContent(`${gameTitle} ${gamePrompt}`, 'ai_prompt');
    if (!promptCheck.allowed) {
      setErrorMessage(promptCheck.reason || translate(currentLang, 'errPromptBlockedMod'));
      sound.playSFX('laser');
      return;
    }

    setErrorMessage(null);
    setIsPublishing(true);
    sound.playSFX('levelup');

    const cleanGameTitle = resolvePostTitle(gameTitle, currentLang);
    const promptText = gamePrompt.trim() || 'Arcade';
    const resolvedGenre = gameGenre.trim() || translate(currentLang, 'tabGame6AI');
    const directGameSeed = Date.now() + Math.floor(Math.random() * 99991);
    const localHtml = buildCustomGameHtml({
      userPrompt: promptText,
      title: cleanGameTitle,
      genre: resolvedGenre,
      lang: currentLang,
      is3dBeta,
      seed: directGameSeed,
    });

    let finalConfig: PlayableGameConfig = {
      gameType: 'custom_procedural',
      title: cleanGameTitle,
      genre: resolvedGenre,
      playerColor: '#06b6d4',
      speed: 1.1,
      difficulty: 'normal',
      aiCreator: 'syndicate_6_ai',
      taskDescription: '',
      playerPrompt: promptText,
      is3dBeta,
      customHtml: localHtml,
    };

    let studioQuotaCharged = false;
    try {
      const token = await getFirebaseIdToken().catch(() => null);
      const res = await fetch('/api/ai/collaborate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(currentUser?.firebaseUid ? { 'x-user-uid': currentUser.firebaseUid } : {}),
          ...(currentUser?.username ? { 'x-username': currentUser.username } : {}),
        },
        body: JSON.stringify({
          mode: 'game',
          userPrompt: promptText,
          lang: currentLang,
          is3dBeta,
          gameSeed: directGameSeed,
          userUid: currentUser?.firebaseUid || currentUser?.id,
          username: currentUser?.username,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 429 || data?.quotaExceeded) {
        if (data?.quotaState) onQuotaStateSync?.(data.quotaState);
        setErrorMessage(data?.error || translate(currentLang, 'errQuotaGamesDaily'));
        sound.playSFX('laser');
        setIsPublishing(false);
        onOpenSubscriptions?.();
        return;
      }
      if (data?.moderationBlocked) {
        setErrorMessage(data.error || translate(currentLang, 'errPromptBlockedAiMod'));
        sound.playSFX('laser');
        setIsPublishing(false);
        return;
      }
      if (data?.quotaState) {
        onQuotaStateSync?.(data.quotaState);
        studioQuotaCharged = true;
      }
      if (res.ok && data?.gameConfig?.customHtml) {
        finalConfig = {
          ...finalConfig,
          ...data.gameConfig,
          builtBySixAIs: true,
          title: cleanGameTitle,
          taskDescription: '',
          playerPrompt: promptText,
          is3dBeta: Boolean(is3dBeta || data.gameConfig.is3dBeta),
        };
      }
    } catch {
      // Fallback already has tailored localHtml for the detected archetype
    }

    const authorName = currentUser?.name || translate(currentLang, 'creatorLabel');

    const newGamePost: MediaItem = {
      id: `game_player_${Date.now()}`,
      type: 'playable_game',
      category: 'games',
      gameType: 'custom_procedural',
      aiCreator: 'syndicate_6_ai',
      studioQuotaConsumed: studioQuotaCharged,
      title: cleanGameTitle,
      caption: '',
      tags: ['CrééAvecLes6IA', 'JeuJoueur', 'MultiScroll', 'Jeux60FPS', getVisibilityTag(visibility)],
      visibility,
      allowComments,
      allowRemix,
      author: {
        authorId: currentUser?.id,
        authorUid: currentUser?.firebaseUid,
        name: authorName,
        username: currentUser?.username || 'creator',
        avatar: sanitizeAvatar(currentUser?.avatar, currentUser?.provider),
        verified: true,
        signature: currentUser?.signature,
        signatureStyle: currentUser?.signatureStyle,
        signatureAccent: currentUser?.signatureAccent,
      },
      mediaUrl: '/logo.png',
      posterUrl:
        customPosterUrl.trim() ||
        (await captureBestGameOrAppFrameAI({
          title: cleanGameTitle,
          subtitle: resolvedGenre,
          accentColor: '#f59e0b',
          kind: 'game',
        }))?.url ||
        '/logo.png',
      duration: 60,
      isUserUploaded: true,
      customGameConfig: finalConfig,
      audio: selectedAudio?.audio || {
        id: `aud_game_${Date.now()}`,
        title: cleanGameTitle,
        artist: authorName,
        soundType: 'synth',
      },
      ...(selectedAudio?.audioUrl ? { audioUrl: selectedAudio.audioUrl } : {}),
      likes: 0,
      commentsCount: 0,
      bookmarksCount: 0,
      sharesCount: 0,
      userLiked: false,
      comments: [],
      createdAt: new Date().toISOString(),
    };

    const ok = await onPublishVideo(newGamePost);
    setIsPublishing(false);
    if (ok !== false) {
      setSelectedAudio(null);
      onClose();
    }
  };

  // 2b. Publish Interactive Web App (synthesized uniquely with customHtml via 6 AIs)
  const handlePublishAppDirect = async () => {
    if (isGuest || !currentUser?.isLoggedIn || currentUser?.provider === 'guest') {
      onRequireAuth?.();
      return;
    }

    const mismatch = detectCrossStudioMismatch(`${appTitle} ${appPrompt}`.trim(), 'app', currentLang);
    if (mismatch) {
      setErrorMessage(mismatch.message);
      sound.playSFX('laser');
      return;
    }

    const promptCheck = moderateContent(`${appTitle} ${appPrompt}`, 'ai_prompt');
    if (!promptCheck.allowed) {
      setErrorMessage(promptCheck.reason || translate(currentLang, 'errPromptBlockedMod'));
      sound.playSFX('laser');
      return;
    }

    setErrorMessage(null);
    setIsPublishing(true);
    sound.playSFX('levelup');

    const cleanAppTitle = resolvePostTitle(appTitle, currentLang);
    const promptText = appPrompt.trim() || 'Interactive app';
    const archetype = detectCustomAppArchetype(promptText);
    const resolvedCategory = getAppCategoryLabel(archetype, currentLang);
    const directAppSeed = Date.now() + Math.floor(Math.random() * 99991);
    const localHtml = buildCustomAppHtml({
      userPrompt: promptText,
      title: cleanAppTitle,
      categoryLabel: resolvedCategory,
      accentColor: '#06b6d4',
      lang: currentLang,
      is3dBeta,
      seed: directAppSeed,
    });

    let finalAppConfig: PlayableAppConfig = {
      appType: archetype,
      title: cleanAppTitle,
      categoryLabel: resolvedCategory,
      accentColor: '#06b6d4',
      aiCreator: 'syndicate_6_ai',
      taskDescription: '',
      features: [translate(currentLang, 'pubInteractiveTouchFeat'), translate(currentLang, 'pubSmoothExecFeat')],
      playerPrompt: promptText,
      is3dBeta,
      customHtml: localHtml,
    };

    let studioQuotaCharged = false;
    try {
      const token = await getFirebaseIdToken().catch(() => null);
      const res = await fetch('/api/ai/collaborate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(currentUser?.firebaseUid ? { 'x-user-uid': currentUser.firebaseUid } : {}),
          ...(currentUser?.username ? { 'x-username': currentUser.username } : {}),
        },
        body: JSON.stringify({
          mode: 'app',
          userPrompt: promptText,
          lang: currentLang,
          is3dBeta,
          gameSeed: directAppSeed,
          userUid: currentUser?.firebaseUid || currentUser?.id,
          username: currentUser?.username,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 429 || data?.quotaExceeded) {
        if (data?.quotaState) onQuotaStateSync?.(data.quotaState);
        setErrorMessage(data?.error || translate(currentLang, 'errQuotaAppsDaily'));
        sound.playSFX('laser');
        setIsPublishing(false);
        onOpenSubscriptions?.();
        return;
      }
      if (data?.moderationBlocked) {
        setErrorMessage(data.error || translate(currentLang, 'errPromptBlockedAiMod'));
        sound.playSFX('laser');
        setIsPublishing(false);
        return;
      }
      if (data?.quotaState) {
        onQuotaStateSync?.(data.quotaState);
        studioQuotaCharged = true;
      }
      if (res.ok && data?.appConfig?.customHtml) {
        finalAppConfig = {
          ...finalAppConfig,
          ...data.appConfig,
          builtBySixAIs: true,
          title: cleanAppTitle,
          taskDescription: '',
          playerPrompt: promptText,
          is3dBeta: Boolean(is3dBeta || data.appConfig.is3dBeta),
        };
      }
    } catch {
      // Fallback already has tailored localHtml for the detected app archetype
    }

    const authorName = currentUser?.name || translate(currentLang, 'creatorLabel');

    const newAppPost: MediaItem = {
      id: `app_player_${Date.now()}`,
      type: 'playable_app',
      category: 'apps',
      aiCreator: 'syndicate_6_ai',
      studioQuotaConsumed: studioQuotaCharged,
      title: cleanAppTitle,
      caption: '',
      tags: ['CrééAvecLes6IA', 'Appli', 'MultiScroll', getVisibilityTag(visibility)],
      visibility,
      allowComments,
      allowRemix,
      author: {
        name: authorName,
        username: currentUser?.username || 'creator',
        avatar: sanitizeAvatar(currentUser?.avatar, currentUser?.provider),
        verified: true,
      },
      mediaUrl: '/logo.png',
      posterUrl:
        customPosterUrl.trim() ||
        (await captureBestGameOrAppFrameAI({
          title: cleanAppTitle,
          subtitle: resolvedCategory,
          accentColor: '#06b6d4',
          kind: 'app',
        }))?.url ||
        '/logo.png',
      duration: 60,
      isUserUploaded: true,
      customAppConfig: finalAppConfig,
      audio: selectedAudio?.audio || {
        id: `aud_app_${Date.now()}`,
        title: cleanAppTitle,
        artist: authorName,
        soundType: 'ambient',
      },
      ...(selectedAudio?.audioUrl ? { audioUrl: selectedAudio.audioUrl } : {}),
      likes: 0,
      commentsCount: 0,
      bookmarksCount: 0,
      sharesCount: 0,
      userLiked: false,
      comments: [],
      createdAt: new Date().toISOString(),
    };

    const ok = await onPublishVideo(newAppPost);
    setIsPublishing(false);
    if (ok !== false) {
      setSelectedAudio(null);
      onClose();
    }
  };

  // 3. Publish Filter — Genuine 6-AI Sequential Collaborative Pipeline
  const handlePublishFilterDirect = async () => {
    if (isGuest || !currentUser?.isLoggedIn || currentUser?.provider === 'guest') {
      onRequireAuth?.();
      return;
    }
    const mismatch = detectCrossStudioMismatch(`${filterName} ${filterPrompt}`.trim(), 'filter', currentLang);
    if (mismatch) {
      setErrorMessage(mismatch.message);
      sound.playSFX('laser');
      return;
    }
    const promptCheck = moderateContent(`${filterName} ${filterPrompt}`, 'ai_prompt');
    if (!promptCheck.allowed) {
      setErrorMessage(promptCheck.reason || translate(currentLang, 'errPromptBlockedMod'));
      sound.playSFX('laser');
      return;
    }
    setErrorMessage(null);
    setIsPublishing(true);
    sound.playSFX('laser');

    const cleanFilterTitle = resolvePostTitle(filterName, currentLang);
    const promptText = filterPrompt.trim() || 'AR Filter';
    const directFilterSeed = Date.now() + Math.floor(Math.random() * 99991);
    let finalFilterConfig = parseFilterPrompt(promptText, is3dBeta, { seed: directFilterSeed });

    let studioQuotaCharged = false;
    try {
      const token = await getFirebaseIdToken().catch(() => null);
      const res = await fetch('/api/ai/collaborate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(currentUser?.firebaseUid ? { 'x-user-uid': currentUser.firebaseUid } : {}),
          ...(currentUser?.username ? { 'x-username': currentUser.username } : {}),
        },
        body: JSON.stringify({
          mode: 'filter',
          userPrompt: promptText,
          lang: currentLang,
          is3dBeta,
          gameSeed: directFilterSeed,
          userUid: currentUser?.firebaseUid || currentUser?.id,
          username: currentUser?.username,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 429 || data?.quotaExceeded) {
        if (data?.quotaState) onQuotaStateSync?.(data.quotaState);
        setErrorMessage(data?.error || translate(currentLang, 'errQuotaFiltersDaily'));
        sound.playSFX('laser');
        setIsPublishing(false);
        onOpenSubscriptions?.();
        return;
      }
      if (data?.moderationBlocked) {
        setErrorMessage(data.error || translate(currentLang, 'errPromptBlockedAiMod'));
        sound.playSFX('laser');
        setIsPublishing(false);
        return;
      }
      if (data?.quotaState) {
        onQuotaStateSync?.(data.quotaState);
        studioQuotaCharged = true;
      }
      if (res.ok && data?.filterConfig) {
        finalFilterConfig = {
          ...finalFilterConfig,
          ...data.filterConfig,
          builtBySixAIs: true,
          description: '',
          playerPrompt: promptText,
          is3dBeta: Boolean(is3dBeta || data.filterConfig.is3dBeta),
        };
      }
    } catch {
      // Fallback already has parsed AR filter config
    }

    sound.playSFX((finalFilterConfig.soundCue as any) || 'levelup');
    const authorName = currentUser?.name || translate(currentLang, 'creatorLabel');

    let filterPreviewUrl = '/logo.png';
    try {
      const snapCanvas = document.createElement('canvas');
      snapCanvas.width = 360;
      snapCanvas.height = 480;
      const sctx = snapCanvas.getContext('2d');
      if (sctx) {
        const bgGrad = sctx.createRadialGradient(180, 190, 20, 180, 240, 290);
        bgGrad.addColorStop(0, '#0e7490');
        bgGrad.addColorStop(0.6, '#1e293b');
        bgGrad.addColorStop(1, '#09090b');
        sctx.fillStyle = bgGrad;
        sctx.fillRect(0, 0, snapCanvas.width, snapCanvas.height);
        renderARFilterCanvas(sctx, snapCanvas.width, snapCanvas.height, finalFilterConfig, 12);
        const blob = await new Promise<Blob | null>((resolve) =>
          snapCanvas.toBlob((b) => resolve(b), 'image/jpeg', 0.85)
        );
        if (blob) {
          const upRes = await fetch('/api/upload/raw', {
            method: 'POST',
            headers: {
              'Content-Type': 'image/jpeg',
              'x-filename': encodeURIComponent(`filter_${Date.now()}.jpg`),
              'x-upload-context': 'ar_filter_preview',
            },
            body: blob,
          }).catch(() => null);
          const upData = upRes?.ok ? await upRes.json().catch(() => null) : null;
          filterPreviewUrl = upData?.url || snapCanvas.toDataURL('image/jpeg', 0.85);
        }
      }
    } catch {
      filterPreviewUrl = '/logo.png';
    }

    const newFilterPost: MediaItem = {
      id: `filt_cam_${Date.now()}`,
      type: 'photo',
      category: 'camera',
      aiCreator: 'syndicate_6_ai',
      studioQuotaConsumed: studioQuotaCharged,
      title: cleanFilterTitle,
      caption: '',
      tags: ['Filtres', 'CrééAvecLes6IA', 'FiltreJoueur', 'MultiScroll', getVisibilityTag(visibility)],
      visibility,
      allowComments,
      allowRemix,
      author: {
        name: authorName,
        username: currentUser?.username || 'creator',
        avatar: sanitizeAvatar(currentUser?.avatar, currentUser?.provider),
        verified: true,
      },
      mediaUrl: customPosterUrl.trim() || filterPreviewUrl,
      posterUrl: customPosterUrl.trim() || filterPreviewUrl,
      duration: 15,
      isUserUploaded: true,
      audio: selectedAudio?.audio || {
        id: `aud_filt_${Date.now()}`,
        title: cleanFilterTitle,
        artist: authorName,
        soundType: 'synth',
      },
      ...(selectedAudio?.audioUrl ? { audioUrl: selectedAudio.audioUrl } : {}),
      likes: 0,
      commentsCount: 0,
      bookmarksCount: 0,
      sharesCount: 0,
      userLiked: false,
      comments: [],
      createdAt: new Date().toISOString(),
      filterApplied: finalFilterConfig.filterName || undefined,
      customFilterConfig: { ...finalFilterConfig, builtBySixAIs: true, description: '' },
    };

    const ok = await onPublishVideo(newFilterPost);
    setIsPublishing(false);
    if (ok !== false) {
      setSelectedAudio(null);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none overflow-hidden animate-fadeIn">
      <div
        className="w-full h-[100dvh] max-w-none max-h-none aero-window rounded-none border-0 p-5 sm:p-8 text-left flex flex-col overflow-hidden relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Aero Specular Sheen */}
        <div className="aero-glare" />

        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            {/* Aero Window Traffic Dots */}
            <div className="hidden sm:flex items-center gap-1.5 mr-1">
              <span className="w-3 h-3 rounded-full bg-rose-500/80 border border-rose-300/50 shadow-sm" />
              <span className="w-3 h-3 rounded-full bg-amber-500/80 border border-amber-300/50 shadow-sm" />
              <span className="w-3 h-3 rounded-full bg-emerald-500/80 border border-emerald-300/50 shadow-sm" />
            </div>

            <span className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-cyan-400 via-indigo-600 to-rose-500 flex items-center justify-center text-white shadow-lg shadow-cyan-500/25 border border-white/20">
              {activeTab === 'video' ? (
                <Video className="w-5 h-5" />
              ) : activeTab === 'photo' ? (
                <ImageIcon className="w-5 h-5 text-rose-200" />
              ) : activeTab === 'gif' ? (
                <Sparkles className="w-5 h-5 text-cyan-200" />
              ) : activeTab === 'game' ? (
                <Gamepad2 className="w-5 h-5" />
              ) : activeTab === 'app' ? (
                <AppWindow className="w-5 h-5 text-cyan-200" />
              ) : (
                <Camera className="w-5 h-5" />
              )}
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-white text-base font-display">
                  {translate(currentLang, 'publishCenterTitle')}
                </h3>
              </div>
              <p className="text-xs text-slate-300">
                {translate(currentLang, 'publishCenterSubtitle')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onOpenDraftSoundPicker && (
              <button
                type="button"
                onClick={() => {
                  sound.playSFX('coin');
                  const titleForDraft =
                    (activeTab === 'video' ? videoTitle : activeTab === 'photo' ? photoTitle : activeTab === 'gif' ? gifTitle : activeTab === 'game' ? gameTitle : activeTab === 'app' ? appTitle : filterName).trim() ||
                    translate(currentLang, 'publishCenterTitle');
                  onOpenDraftSoundPicker(titleForDraft, selectedAudio, (audio) => setSelectedAudio(audio));
                }}
                title={translate(currentLang, 'soundPickerBtnTitle')}
                className="h-8 px-3 rounded-full bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-black font-extrabold text-[11px] flex items-center gap-1.5 shadow-md shadow-orange-500/20 border border-orange-300/60 cursor-pointer transition-all active:scale-95 max-w-[170px]"
              >
                <Music2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{selectedAudio?.audio?.title ? `🎵 ${selectedAudio.audio.title}` : translate(currentLang, 'soundsShortBtn')}</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Format Selector Tabs (Strict separation: Vidéo | Photo | GIF | Post | Jeu 6 IA | Appli 6 IA | Filtre) */}
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-1 mt-3.5 p-1 rounded-2xl aero-glass border border-white/15 shrink-0">
          <button
            type="button"
            onClick={() => {
              sound.playUiSound('tab');
              setActiveTab('video');
              setErrorMessage(null);
            }}
            className={`py-2 px-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
              activeTab === 'video'
                ? 'bg-gradient-to-r from-rose-500 to-indigo-600 text-white shadow-md'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <Video className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{translate(currentLang, 'tabVideo')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playUiSound('tab');
              setActiveTab('photo');
              setErrorMessage(null);
            }}
            className={`py-2 px-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
              activeTab === 'photo'
                ? 'bg-gradient-to-r from-pink-500 to-rose-600 text-white shadow-md'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{translate(currentLang, 'tabPhoto')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playUiSound('tab');
              setActiveTab('gif');
              setErrorMessage(null);
            }}
            className={`py-2 px-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
              activeTab === 'gif'
                ? 'bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 text-white shadow-md shadow-cyan-500/25'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
            <span className="truncate">{translate(currentLang, 'tabGif')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playUiSound('tab');
              onOpenTextPost?.();
            }}
            className="py-2 px-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 text-emerald-300 hover:text-white hover:bg-emerald-500/20 transition-all cursor-pointer border border-emerald-500/30"
          >
            <FileText className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate">{translate(currentLang, 'tabPost')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playUiSound('tab');
              setActiveTab('game');
              setErrorMessage(null);
            }}
            className={`py-2 px-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
              activeTab === 'game'
                ? 'bg-gradient-to-r from-amber-500 to-emerald-500 text-white shadow-md'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{translate(currentLang, 'tabGame6AI')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playUiSound('tab');
              setActiveTab('app');
              setErrorMessage(null);
            }}
            className={`py-2 px-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
              activeTab === 'app'
                ? 'bg-gradient-to-r from-teal-500 to-cyan-500 text-black shadow-md'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <AppWindow className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{translate(currentLang, 'tabApp6AI')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playUiSound('tab');
              setActiveTab('filter');
              setErrorMessage(null);
            }}
            className={`py-2 px-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
              activeTab === 'filter'
                ? 'bg-gradient-to-r from-cyan-500 to-fuchsia-600 text-white shadow-md'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <Camera className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{translate(currentLang, 'tabFilter')}</span>
          </button>
        </div>

        {/* Error Notification */}
        {errorMessage && (
          <div className="mt-3 p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs flex items-center gap-2 shrink-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* TAB 1: PUBLISH VIDEO (STRICTLY VIDEO ONLY) */}
        {activeTab === 'video' && (
          <div className="mt-3.5 space-y-3.5 overflow-y-auto smooth-scroll-panel pr-1 flex-1">
            {/* Title */}
            <div>
              <label className="block text-xs font-bold text-slate-200 uppercase tracking-wider mb-1">
                {translate(currentLang, 'videoTitleLabel')}
              </label>
              <input
                type="text"
                value={videoTitle}
                onChange={(e) => setVideoTitle(e.target.value)}
                placeholder={translate(currentLang, 'importTitleLabel')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-white placeholder-slate-500 text-xs focus:outline-none focus:border-cyan-400 font-medium"
              />
            </div>

            {/* File Upload (Video ONLY) */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                  {translate(currentLang, 'mediaFileLabel')}
                </label>
                <span className="text-[11px] text-cyan-300 font-mono truncate max-w-[180px]">
                  {videoFileName || translate(currentLang, 'noFileImported')}
                </span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.mkv,.m4v"
                onChange={handleSingleFileChange}
                className="hidden"
              />

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 py-2.5 px-3 rounded-xl border border-dashed border-cyan-400/50 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>{translate(currentLang, 'importMediaBtn')}</span>
                </button>
              </div>

              <div className="mt-2 flex items-center gap-2">
                <div className="relative flex-1">
                  <LinkIcon className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="url"
                    value={remoteVideoUrlInput}
                    onChange={(e) => setRemoteVideoUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleLoadRemoteVideoUrl();
                      }
                    }}
                    placeholder="Ou collez un lien vidéo direct (https://...mp4, webm, mov)"
                    className="w-full bg-neutral-900/90 border border-white/15 focus:border-cyan-400 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder-slate-400 outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={!remoteVideoUrlInput.trim() || isLoadingRemoteVideoUrl}
                  onClick={() => void handleLoadRemoteVideoUrl()}
                  className="px-3 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/35 disabled:opacity-40 text-cyan-200 border border-cyan-400/40 text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  {isLoadingRemoteVideoUrl ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <LinkIcon className="w-3.5 h-3.5" />
                  )}
                  <span>{isLoadingRemoteVideoUrl ? 'Chargement...' : 'Charger'}</span>
                </button>
              </div>
            </div>

            {/* Upload Progress Bar with resumable status feedback */}
            {uploadProgress !== null && (
              <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-400/30 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-cyan-200">
                  <span>{uploadStatusText || translate(currentLang, 'uploadChunkProgress')}...</span>
                  <span className="font-mono">{uploadProgress}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-400 to-indigo-500 transition-all duration-150"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Video Preview + Smart Thumbnail Selector */}
            {videoUrl ? (
              <div className="space-y-2.5">
                <div className="relative rounded-2xl overflow-hidden bg-black/60 border border-white/10 aspect-video flex items-center justify-center max-h-[140px]">
                  <video
                    ref={videoPreviewRef}
                    src={videoUrl}
                    poster={customPosterUrl || undefined}
                    crossOrigin={
                      videoUrl.startsWith('/') ||
                      videoUrl.startsWith('blob:') ||
                      videoUrl.startsWith('data:')
                        ? 'anonymous'
                        : undefined
                    }
                    autoPlay
                    loop
                    muted={isPreviewMuted}
                    playsInline
                    onLoadedMetadata={(e) => {
                      const d = e.currentTarget.duration;
                      if (Number.isFinite(d) && d > 0) {
                        const rounded = Math.round(d);
                        setVideoDurationSeconds(rounded);
                        if (rounded >= MAX_VIDEO_SECONDS) {
                          setErrorMessage(translate(currentLang, 'errVideoMustBeUnder10m'));
                        }
                      }
                    }}
                    onError={() => {
                      if (
                        videoUrl &&
                        /^https?:\/\//i.test(videoUrl) &&
                        !videoUrl.includes('/api/media-proxy')
                      ) {
                        setVideoUrl(`/api/media-proxy?url=${encodeURIComponent(videoUrl)}`);
                      } else if (videoUrl && videoUrl.startsWith('/uploads/')) {
                        setVideoUrl(videoUrl.replace(/^\/uploads\//, '/cdn/media/'));
                      }
                    }}
                    className="w-full h-full object-cover"
                  />
                  {videoDurationSeconds > 0 && (
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/75 border border-white/20 text-[10px] font-mono font-bold text-cyan-200">
                      {Math.floor(videoDurationSeconds / 60)}:{String(videoDurationSeconds % 60).padStart(2, '0')}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsPreviewMuted(!isPreviewMuted)}
                    className="absolute bottom-2 right-2 p-1.5 rounded-full bg-black/70 text-white hover:bg-black transition-colors cursor-pointer"
                  >
                    {isPreviewMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
                  </button>
                </div>

                {!videoUrl.startsWith('blob:') && (
                  <ThumbnailSelector
                    thumbnailUrl={customPosterUrl}
                    thumbnailSource={posterSource}
                    thumbnailLabel={posterLabel}
                    onChangeThumbnail={(url, src, label) => {
                      setCustomPosterUrl(url);
                      setPosterSource(src);
                      setPosterLabel(label || null);
                    }}
                    onClearThumbnail={() => {
                      setCustomPosterUrl('');
                      setPosterSource(null);
                      setPosterLabel(null);
                    }}
                    onAutoPickAI={async () => {
                      setIsCapturingThumb(true);
                      try {
                        const res = await captureBestVideoFrameAI(videoUrl, videoDurationSeconds || undefined);
                        if (res?.url) {
                          setCustomPosterUrl(res.url);
                          setPosterSource('ai');
                          setPosterLabel(res.label);
                          sound.playSFX('coin');
                        }
                      } finally {
                        setIsCapturingThumb(false);
                      }
                    }}
                    onCaptureCurrentVideoFrame={async () => {
                      if (!videoPreviewRef.current) return;
                      setIsCapturingThumb(true);
                      try {
                        const res = await captureVideoFrameAtTime(videoPreviewRef.current);
                        if (res?.url) {
                          setCustomPosterUrl(res.url);
                          setPosterSource('custom');
                          setPosterLabel(res.label);
                          sound.playSFX('coin');
                        }
                      } finally {
                        setIsCapturingThumb(false);
                      }
                    }}
                    isGeneratingAI={isCapturingThumb}
                    compact
                    accentTone="cyan"
                    currentLang={currentLang}
                  />
                )}
              </div>
            ) : (
              <div className="rounded-2xl bg-black/40 border border-dashed border-white/15 py-6 text-center text-xs text-slate-400">
                {translate(currentLang, 'noMediaImported')}
              </div>
            )}

            {/* Visibility Selector */}
            <div>
              <label className="block text-xs font-bold text-slate-200 uppercase tracking-wider mb-1">
                {translate(currentLang, 'privacyBroadcastLabel')}
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {(['public', 'private', 'friends', 'subscribers'] as VideoVisibility[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setVisibility(mode)}
                    className={`py-2 px-1.5 rounded-xl border text-center transition-all cursor-pointer ${
                      visibility === mode
                        ? 'bg-cyan-500/20 border-cyan-400 text-white font-bold'
                        : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    <span className="text-[11px] block capitalize font-medium">
                      {mode === 'public' ? translate(currentLang, 'visibilityPublic') : mode === 'private' ? translate(currentLang, 'visibilityPrivate') : mode === 'friends' ? translate(currentLang, 'visibilityFriendsShort') : translate(currentLang, 'visibilitySubscribersShort')}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 1b: PUBLISH PHOTO (1 NORMAL IMAGE OR MULTIPLE = PPT D'IMAGES) */}
        {activeTab === 'photo' && (
          <div className="mt-3.5 space-y-3.5 overflow-y-auto smooth-scroll-panel pr-1 flex-1">
            <div>
              <label className="block text-xs font-bold text-slate-200 uppercase tracking-wider mb-1">
                {translate(currentLang, 'photoTitleLabel')}
              </label>
              <input
                type="text"
                value={photoTitle}
                onChange={(e) => setPhotoTitle(e.target.value)}
                placeholder={translate(currentLang, 'importTitleLabel')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-white placeholder-slate-500 text-xs focus:outline-none focus:border-pink-400 font-medium"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1 gap-2">
                <label className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                  {translate(currentLang, 'importDropPhotoLabel')}
                </label>
                <span className="text-[11px] text-pink-300 font-mono truncate max-w-[190px]">
                  {photoItems.length > 1
                    ? translateVars(currentLang, 'pptImagesBadgeCount', { n: photoItems.length })
                    : photoFileName || translate(currentLang, 'noFileImported')}
                </span>
              </div>

              <input
                ref={photoFileInputRef}
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                onChange={handlePhotoFileChange}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => photoFileInputRef.current?.click()}
                className="w-full py-2.5 px-3 rounded-xl border border-dashed border-pink-400/50 bg-pink-500/10 hover:bg-pink-500/20 text-pink-300 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>{translate(currentLang, 'pubImportPhotosBtn')}</span>
              </button>
            </div>

            {photoItems.length > 0 ? (
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                {photoItems.map((p, idx) => (
                  <div
                    key={p.id}
                    className="relative shrink-0 w-24 h-28 rounded-xl overflow-hidden bg-black/70 border border-white/15 flex flex-col"
                  >
                    <img
                      src={p.uploadedUrl || p.previewUrl}
                      alt={p.fileName}
                      className="w-full h-20 object-cover"
                    />
                    <div className="px-1 py-0.5 bg-neutral-900 flex items-center justify-between text-[9px] text-slate-200 flex-1">
                      <span className="font-mono font-bold">#{idx + 1}</span>
                      <div className="flex items-center gap-0.5">
                        {photoItems.length > 1 && idx > 0 && (
                          <button
                            type="button"
                            onClick={() => movePublishPhotoSlide(idx, -1)}
                            className="p-0.5 rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                          >
                            <ArrowLeft className="w-2.5 h-2.5" />
                          </button>
                        )}
                        {photoItems.length > 1 && idx < photoItems.length - 1 && (
                          <button
                            type="button"
                            onClick={() => movePublishPhotoSlide(idx, 1)}
                            className="p-0.5 rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                          >
                            <ArrowRight className="w-2.5 h-2.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removePublishPhotoSlide(p.id)}
                          className="p-0.5 rounded bg-rose-500/30 hover:bg-rose-500/60 text-rose-100 cursor-pointer"
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    </div>
                    {p.uploading && (
                      <div className="absolute inset-0 bg-black/70 flex items-center justify-center text-[10px] font-mono font-bold text-pink-300">
                        {p.progress}%
                      </div>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => photoFileInputRef.current?.click()}
                  className="shrink-0 w-20 h-28 rounded-xl border border-dashed border-pink-400/50 bg-pink-500/10 hover:bg-pink-500/20 text-pink-200 flex flex-col items-center justify-center gap-1 text-[10px] font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{translate(currentLang, 'addShortBtn')}</span>
                </button>
              </div>
            ) : (
              <div className="rounded-2xl bg-black/40 border border-dashed border-white/15 py-6 text-center text-xs text-slate-400">
                {translate(currentLang, 'noPhotoImported')}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-200 uppercase tracking-wider mb-1">
                {translate(currentLang, 'privacyBroadcastLabel')}
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {(['public', 'private', 'friends', 'subscribers'] as VideoVisibility[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setVisibility(mode)}
                    className={`py-2 px-1.5 rounded-xl border text-center transition-all cursor-pointer ${
                      visibility === mode
                        ? 'bg-pink-500/20 border-pink-400 text-white font-bold shadow-sm'
                        : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    <span className="text-[11px] block capitalize font-medium">
                      {mode === 'public' ? translate(currentLang, 'visibilityPublic') : mode === 'private' ? translate(currentLang, 'visibilityPrivate') : mode === 'friends' ? translate(currentLang, 'visibilityFriendsShort') : translate(currentLang, 'visibilitySubscribersShort')}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB: PUBLISH ANIMATED GIF (60 FPS) */}
        {activeTab === 'gif' && (
          <div className="mt-3.5 space-y-3.5 overflow-y-auto pr-1 flex-1">
            {/* Title */}
            <div>
              <label className="block text-xs font-bold text-slate-200 uppercase tracking-wider mb-1">
                {translate(currentLang, 'gifTitleLabel')}
              </label>
              <input
                type="text"
                value={gifTitle}
                onChange={(e) => setGifTitle(e.target.value)}
                placeholder={translate(currentLang, 'importTitleLabel')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-white placeholder-slate-500 text-xs focus:outline-none focus:border-cyan-400 font-medium"
              />
            </div>

            {/* Custom GIF File Upload */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                  {translate(currentLang, 'importGifLabel')}
                </label>
                <span className="text-[11px] text-cyan-300 font-mono">
                  {gifFileName || translate(currentLang, 'noGifFileImported')}
                </span>
              </div>

              <input
                ref={gifFileInputRef}
                type="file"
                accept="image/gif,.gif"
                onChange={handleGifFileChange}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => gifFileInputRef.current?.click()}
                className="w-full py-2.5 px-3 rounded-xl border border-dashed border-cyan-400/50 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>{translate(currentLang, 'importGifBtn')}</span>
              </button>
            </div>

            {/* Live GIF Preview */}
            {gifUrl ? (
              <div className="relative rounded-2xl overflow-hidden bg-black/60 border border-white/15 flex items-center justify-center p-2 min-h-[140px] max-h-[180px]">
                <img
                  src={gifUrl}
                  alt={gifTitle || 'GIF'}
                  className="max-h-[160px] object-contain rounded-xl shadow-lg"
                />
                <div className="absolute top-2 left-2 aero-glass-azure px-2 py-0.5 rounded-full text-[9px] font-mono font-bold text-cyan-200 border border-cyan-400/40">
                  ✨ {translate(currentLang, 'gifLoopBadge')}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-black/40 border border-dashed border-white/15 py-6 text-center text-xs text-slate-400">
                {translate(currentLang, 'noGifImported')}
              </div>
            )}

            {/* Visibility Selector */}
            <div>
              <label className="block text-xs font-bold text-slate-200 uppercase tracking-wider mb-1">
                {translate(currentLang, 'privacyBroadcastLabel')}
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {(['public', 'private', 'friends', 'subscribers'] as VideoVisibility[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setVisibility(mode)}
                    className={`py-2 px-1.5 rounded-xl border text-center transition-all cursor-pointer ${
                      visibility === mode
                        ? 'bg-cyan-500/20 border-cyan-400 text-white font-bold shadow-sm'
                        : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    <span className="text-[11px] block capitalize font-medium">
                      {mode === 'public' ? translate(currentLang, 'visibilityPublic') : mode === 'private' ? translate(currentLang, 'visibilityPrivate') : mode === 'friends' ? translate(currentLang, 'visibilityFriendsShort') : translate(currentLang, 'visibilitySubscribersShort')}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: PUBLISH GAME (LES 6 IA) */}
        {activeTab === 'game' && (
          <div className="mt-3.5 space-y-3.5 overflow-y-auto pr-1 flex-1">
            <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-center gap-2">
              <Gamepad2 className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{translate(currentLang, 'gamePublishBanner')}</span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-200 uppercase tracking-wider mb-1">
                {translate(currentLang, 'yourGameTitleLabel')}
              </label>
              <input
                type="text"
                value={gameTitle}
                onChange={(e) => setGameTitle(e.target.value)}
                placeholder={translate(currentLang, 'gameTitlePlaceholder')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-white placeholder-slate-500 text-xs focus:outline-none focus:border-amber-400 font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-200 uppercase tracking-wider mb-1">
                {translate(currentLang, 'yourGamePromptLabel')}
              </label>
              <textarea
                value={gamePrompt}
                onChange={(e) => setGamePrompt(e.target.value)}
                placeholder={translate(currentLang, 'gameCreatorPromptPlaceholder')}
                rows={3}
                className="w-full px-3.5 py-2 rounded-xl bg-white/5 border border-white/15 text-white placeholder-slate-500 text-xs focus:outline-none focus:border-amber-400 resize-none"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                sound.playSFX('coin');
                setIs3dBeta((v) => !v);
              }}
              className={`w-full py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-between cursor-pointer transition-all ${
                is3dBeta
                  ? 'bg-gradient-to-r from-cyan-500/25 to-purple-500/25 border-cyan-400 text-cyan-200'
                  : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
              }`}
            >
              <span className="flex items-center gap-2">
                <Box className="w-4 h-4 text-cyan-300" />
                <span>{translate(currentLang, 'pub3dModeGame')}</span>
              </span>
              <span className="px-2 py-0.5 rounded bg-black/40 font-mono text-[10px]">
                {is3dBeta ? translate(currentLang, 'activeAllCaps') : translate(currentLang, 'offAllCaps')}
              </span>
            </button>

            {/* Cross-studio mismatch banner (e.g. OS in Jeux -> Applis) */}
            {(() => {
              const mm = detectCrossStudioMismatch(`${gameTitle} ${gamePrompt}`.trim(), 'game', currentLang);
              if (!mm) return null;
              return (
                <div className="p-3 rounded-2xl bg-cyan-500/15 border border-cyan-400/45 text-xs text-cyan-100 space-y-2">
                  <p className="font-semibold leading-snug">{mm.message}</p>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playSFX('coin');
                      if (mm.targetStudio === 'app') {
                        setAppPrompt(gamePrompt);
                        setAppTitle(gameTitle);
                      } else if (mm.targetStudio === 'filter') {
                        setFilterPrompt(gamePrompt);
                        setFilterName(gameTitle);
                      }
                      setErrorMessage(null);
                      setActiveTab(mm.targetStudio);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold text-[11px] cursor-pointer"
                  >
                    {mm.ctaLabel}
                  </button>
                </div>
              );
            })()}

            <ThumbnailSelector
              thumbnailUrl={customPosterUrl}
              thumbnailSource={posterSource}
              thumbnailLabel={posterLabel}
              onChangeThumbnail={(url, src, label) => {
                setCustomPosterUrl(url);
                setPosterSource(src);
                setPosterLabel(label || null);
              }}
              onClearThumbnail={() => {
                setCustomPosterUrl('');
                setPosterSource(null);
                setPosterLabel(null);
              }}
              onAutoPickAI={async () => {
                setIsCapturingThumb(true);
                try {
                  const res = await captureBestGameOrAppFrameAI({
                    title: gameTitle || 'Jeu 6 IA',
                    subtitle: gamePrompt || 'Jeu interactif',
                    accentColor: '#f59e0b',
                    kind: 'game',
                  });
                  if (res?.url) {
                    setCustomPosterUrl(res.url);
                    setPosterSource('ai');
                    setPosterLabel(res.label);
                    sound.playSFX('coin');
                  }
                } finally {
                  setIsCapturingThumb(false);
                }
              }}
              isGeneratingAI={isCapturingThumb}
              compact
              accentTone="amber"
              currentLang={currentLang}
            />

            {/* Visibility Selector */}
            <div>
              <label className="block text-xs font-bold text-slate-200 uppercase tracking-wider mb-1">
                {translate(currentLang, 'gamePrivacyLabel')}
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {(['public', 'private', 'friends', 'subscribers'] as VideoVisibility[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setVisibility(mode)}
                    className={`py-2 px-1.5 rounded-xl border text-center transition-all cursor-pointer ${
                      visibility === mode
                        ? 'bg-amber-500/20 border-amber-400 text-white font-bold'
                        : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    <span className="text-[11px] block capitalize font-medium">
                      {mode === 'public' ? translate(currentLang, 'visibilityPublic') : mode === 'private' ? translate(currentLang, 'visibilityPrivate') : mode === 'friends' ? translate(currentLang, 'visibilityFriendsShort') : translate(currentLang, 'visibilitySubscribersShort')}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Jump to Studio */}
            {onOpenGameCreator && (
              <button
                type="button"
                onClick={onOpenGameCreator}
                className="w-full py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-amber-300 font-semibold flex items-center justify-between cursor-pointer"
              >
                <span>{translate(currentLang, 'openGameStudioFirst')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* TAB 2b: PUBLISH INTERACTIVE APP (LES 6 IA) */}
        {activeTab === 'app' && (
          <div className="mt-3.5 space-y-3.5 overflow-y-auto pr-1 flex-1">
            <div className="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-200 text-xs flex items-center gap-2">
              <AppWindow className="w-4 h-4 text-cyan-400 shrink-0" />
              <span>{translate(currentLang, 'appPublishBanner')}</span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-200 uppercase tracking-wider mb-1">
                {translate(currentLang, 'yourAppTitleLabel')}
              </label>
              <input
                type="text"
                value={appTitle}
                onChange={(e) => setAppTitle(e.target.value)}
                placeholder={translate(currentLang, 'appTitlePlaceholder')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-white placeholder-slate-500 text-xs focus:outline-none focus:border-cyan-400 font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-200 uppercase tracking-wider mb-1">
                {translate(currentLang, 'yourAppPromptLabel')}
              </label>
              <textarea
                value={appPrompt}
                onChange={(e) => setAppPrompt(e.target.value)}
                placeholder={translate(currentLang, 'appCreatorPromptPlaceholder')}
                rows={3}
                className="w-full px-3.5 py-2 rounded-xl bg-white/5 border border-white/15 text-white placeholder-slate-500 text-xs focus:outline-none focus:border-cyan-400 resize-none"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                sound.playSFX('coin');
                setIs3dBeta((v) => !v);
              }}
              className={`w-full py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-between cursor-pointer transition-all ${
                is3dBeta
                  ? 'bg-gradient-to-r from-cyan-500/25 to-purple-500/25 border-cyan-400 text-cyan-200'
                  : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
              }`}
            >
              <span className="flex items-center gap-2">
                <Box className="w-4 h-4 text-cyan-300" />
                <span>{translate(currentLang, 'pub3dModeApp')}</span>
              </span>
              <span className="px-2 py-0.5 rounded bg-black/40 font-mono text-[10px]">
                {is3dBeta ? translate(currentLang, 'activeAllCaps') : translate(currentLang, 'offAllCaps')}
              </span>
            </button>

            {(() => {
              const mm = detectCrossStudioMismatch(`${appTitle} ${appPrompt}`.trim(), 'app', currentLang);
              if (!mm) return null;
              return (
                <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-400/45 text-xs text-amber-100 space-y-2">
                  <p className="font-semibold leading-snug">{mm.message}</p>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playSFX('coin');
                      if (mm.targetStudio === 'game') {
                        setGamePrompt(appPrompt);
                        setGameTitle(appTitle);
                      } else if (mm.targetStudio === 'filter') {
                        setFilterPrompt(appPrompt);
                        setFilterName(appTitle);
                      }
                      setErrorMessage(null);
                      setActiveTab(mm.targetStudio);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-[11px] cursor-pointer"
                  >
                    {mm.ctaLabel}
                  </button>
                </div>
              );
            })()}

            <ThumbnailSelector
              thumbnailUrl={customPosterUrl}
              thumbnailSource={posterSource}
              thumbnailLabel={posterLabel}
              onChangeThumbnail={(url, src, label) => {
                setCustomPosterUrl(url);
                setPosterSource(src);
                setPosterLabel(label || null);
              }}
              onClearThumbnail={() => {
                setCustomPosterUrl('');
                setPosterSource(null);
                setPosterLabel(null);
              }}
              onAutoPickAI={async () => {
                setIsCapturingThumb(true);
                try {
                  const res = await captureBestGameOrAppFrameAI({
                    title: appTitle || 'Appli 6 IA',
                    subtitle: appPrompt || 'Application web',
                    accentColor: '#06b6d4',
                    kind: 'app',
                  });
                  if (res?.url) {
                    setCustomPosterUrl(res.url);
                    setPosterSource('ai');
                    setPosterLabel(res.label);
                    sound.playSFX('coin');
                  }
                } finally {
                  setIsCapturingThumb(false);
                }
              }}
              isGeneratingAI={isCapturingThumb}
              compact
              accentTone="cyan"
              currentLang={currentLang}
            />

            <div>
              <label className="block text-xs font-bold text-slate-200 uppercase tracking-wider mb-1">
                {translate(currentLang, 'appPrivacyLabel')}
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {(['public', 'private', 'friends', 'subscribers'] as VideoVisibility[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setVisibility(mode)}
                    className={`py-2 px-1.5 rounded-xl border text-center transition-all cursor-pointer ${
                      visibility === mode
                        ? 'bg-cyan-500/20 border-cyan-400 text-white font-bold'
                        : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    <span className="text-[11px] block capitalize font-medium">
                      {mode === 'public' ? translate(currentLang, 'visibilityPublic') : mode === 'private' ? translate(currentLang, 'visibilityPrivate') : mode === 'friends' ? translate(currentLang, 'visibilityFriendsShort') : translate(currentLang, 'visibilitySubscribersShort')}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {onOpenAppCreator && (
              <button
                type="button"
                onClick={onOpenAppCreator}
                className="w-full py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-cyan-300 font-semibold flex items-center justify-between cursor-pointer"
              >
                <span>{translate(currentLang, 'openAppStudioFirst')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* TAB 3: PUBLISH FILTER (LES 6 IA SEQUENTIELLEMENT) */}
        {activeTab === 'filter' && (
          <div className="mt-3.5 space-y-3.5 overflow-y-auto pr-1 flex-1">
            <div className="p-3 rounded-2xl bg-fuchsia-500/10 border border-fuchsia-500/30 text-fuchsia-200 text-xs flex items-center gap-2">
              <Camera className="w-4 h-4 text-fuchsia-400 shrink-0" />
              <span>{translate(currentLang, 'filterPublishBanner')}</span>
            </div>

            {/* 6 AI Sequential Pipeline Grid (1 task each) */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 p-2 rounded-xl bg-white/5 border border-white/10">
              <div className="text-center p-1 rounded-lg bg-rose-500/10 border border-rose-500/20 text-[9px] font-mono text-rose-300">
                <div className="font-bold">1. Grok</div>
                <div className="text-[8px] text-slate-400">🔍 {translate(currentLang, 'searchBtnLabel')}</div>
              </div>
              <div className="text-center p-1 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[9px] font-mono text-amber-300">
                <div className="font-bold">2. Claude</div>
                <div className="text-[8px] text-slate-400">🎭 {translate(currentLang, 'tabFilter')}</div>
              </div>
              <div className="text-center p-1 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-[9px] font-mono text-cyan-300">
                <div className="font-bold">3. Canva</div>
                <div className="text-[8px] text-slate-400">🎨 Canva AR</div>
              </div>
              <div className="text-center p-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[9px] font-mono text-emerald-300">
                <div className="font-bold">4. ChatGPT</div>
                <div className="text-[8px] text-slate-400">🛡️ {translate(currentLang, 'confirm')}</div>
              </div>
              <div className="text-center p-1 rounded-lg bg-purple-500/10 border border-purple-500/20 text-[9px] font-mono text-purple-300">
                <div className="font-bold">5. Perplexity</div>
                <div className="text-[8px] text-slate-400">✨ VFX</div>
              </div>
              <div className="text-center p-1 rounded-lg bg-blue-500/10 border border-blue-500/20 text-[9px] font-mono text-blue-300">
                <div className="font-bold">6. Copilot</div>
                <div className="text-[8px] text-slate-400">🔊 Audio</div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-200 uppercase tracking-wider mb-1">
                {translate(currentLang, 'filterNameLabel')}
              </label>
              <input
                type="text"
                value={filterName}
                onChange={(e) => setFilterName(e.target.value)}
                placeholder={translate(currentLang, 'postTitlePlaceholder')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-white placeholder-slate-500 text-xs focus:outline-none focus:border-fuchsia-400 font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-200 uppercase tracking-wider mb-1">
                {translate(currentLang, 'filterPromptLabel')}
              </label>
              <textarea
                value={filterPrompt}
                onChange={(e) => setFilterPrompt(e.target.value)}
                placeholder={translate(currentLang, 'filterPromptInputPlaceholder')}
                rows={3}
                className="w-full px-3.5 py-2 rounded-xl bg-white/5 border border-white/15 text-white placeholder-slate-500 text-xs focus:outline-none focus:border-fuchsia-400 resize-none"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                sound.playSFX('coin');
                setIs3dBeta((v) => !v);
              }}
              className={`w-full py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-between cursor-pointer transition-all ${
                is3dBeta
                  ? 'bg-gradient-to-r from-fuchsia-500/25 to-cyan-500/25 border-fuchsia-400 text-fuchsia-100'
                  : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
              }`}
            >
              <span className="flex items-center gap-2">
                <Box className="w-4 h-4 text-fuchsia-300" />
                <span>{translate(currentLang, 'pub3dModeFilter')}</span>
              </span>
              <span className="px-2 py-0.5 rounded bg-black/40 font-mono text-[10px]">
                {is3dBeta ? translate(currentLang, 'activeAllCaps') : translate(currentLang, 'offAllCaps')}
              </span>
            </button>

            {/* Cross-studio mismatch banner (e.g. football game in Filtres -> Jeux) */}
            {(() => {
              const mm = detectCrossStudioMismatch(`${filterName} ${filterPrompt}`.trim(), 'filter', currentLang);
              if (!mm) return null;
              return (
                <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-400/45 text-xs text-amber-100 space-y-2">
                  <p className="font-semibold leading-snug">{mm.message}</p>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playSFX('coin');
                      if (mm.targetStudio === 'game') {
                        setGamePrompt(filterPrompt);
                        setGameTitle(filterName);
                      } else if (mm.targetStudio === 'app') {
                        setAppPrompt(filterPrompt);
                        setAppTitle(filterName);
                      }
                      setErrorMessage(null);
                      setActiveTab(mm.targetStudio);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-[11px] cursor-pointer"
                  >
                    {mm.ctaLabel}
                  </button>
                </div>
              );
            })()}

            <ThumbnailSelector
              thumbnailUrl={customPosterUrl}
              thumbnailSource={posterSource}
              thumbnailLabel={posterLabel}
              onChangeThumbnail={(url, src, label) => {
                setCustomPosterUrl(url);
                setPosterSource(src);
                setPosterLabel(label || null);
              }}
              onClearThumbnail={() => {
                setCustomPosterUrl('');
                setPosterSource(null);
                setPosterLabel(null);
              }}
              onAutoPickAI={async () => {
                setIsCapturingThumb(true);
                try {
                  const cfg = parseFilterPrompt(filterPrompt.trim() || 'AR Filter', is3dBeta, { seed: Date.now() });
                  const res = await captureFilterPosterAI(cfg);
                  if (res?.url) {
                    setCustomPosterUrl(res.url);
                    setPosterSource('ai');
                    setPosterLabel(res.label);
                    sound.playSFX('coin');
                  }
                } finally {
                  setIsCapturingThumb(false);
                }
              }}
              isGeneratingAI={isCapturingThumb}
              compact
              accentTone="fuchsia"
              currentLang={currentLang}
            />

            {/* Visibility Selector */}
            <div>
              <label className="block text-xs font-bold text-slate-200 uppercase tracking-wider mb-1">
                {translate(currentLang, 'filterPrivacyLabel')}
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {(['public', 'private', 'friends', 'subscribers'] as VideoVisibility[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setVisibility(mode)}
                    className={`py-2 px-1.5 rounded-xl border text-center transition-all cursor-pointer ${
                      visibility === mode
                        ? 'bg-fuchsia-500/20 border-fuchsia-400 text-white font-bold'
                        : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    <span className="text-[11px] block capitalize font-medium">
                      {mode === 'public' ? translate(currentLang, 'visibilityPublic') : mode === 'private' ? translate(currentLang, 'visibilityPrivate') : mode === 'friends' ? translate(currentLang, 'visibilityFriendsShort') : translate(currentLang, 'visibilitySubscribersShort')}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Jump to Camera Studio */}
            {onOpenAIFilter && (
              <button
                type="button"
                onClick={onOpenAIFilter}
                className="w-full py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-fuchsia-300 font-semibold flex items-center justify-between cursor-pointer"
              >
                <span>{translate(currentLang, 'openARCameraFirst')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Interaction Controls (Comments ON/OFF & Remix ON/OFF) */}
        <div className="mt-3 pt-2.5 border-t border-white/10 shrink-0">
          <PublishInteractionToggles
            allowComments={allowComments}
            onChangeAllowComments={setAllowComments}
            allowRemix={allowRemix}
            onChangeAllowRemix={setAllowRemix}
            showRemixToggle={activeTab === 'game' || activeTab === 'app' || activeTab === 'filter'}
            currentLang={currentLang}
          />
        </div>

        {/* Footer Actions */}
        <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
          >
            {translate(currentLang, 'cancel')}
          </button>

          {activeTab === 'video' ? (
            <button
              type="button"
              onClick={handlePublishVideo}
              disabled={isPublishing || uploadProgress !== null || !videoUrl.trim()}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-rose-500 via-indigo-600 to-cyan-500 hover:opacity-95 text-white text-xs font-bold shadow-lg shadow-indigo-500/25 active:scale-95 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {uploadProgress !== null ? (
                <>
                  <Sparkles className="w-4 h-4 animate-spin" />
                  <span>{translateVars(currentLang, 'pubSendingVideoPct', { pct: uploadProgress })}</span>
                </>
              ) : isPublishing ? (
                <>
                  <Sparkles className="w-4 h-4 animate-spin" />
                  <span>{translate(currentLang, 'publishingInProgress')}</span>
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  <span>{translate(currentLang, 'publishVideoBtn')} ({visibility === 'public' ? translate(currentLang, 'visibilityPublic') : visibility === 'private' ? translate(currentLang, 'visibilityPrivate') : visibility === 'friends' ? translate(currentLang, 'visibilityFriendsShort') : translate(currentLang, 'visibilitySubscribersShort')})</span>
                </>
              )}
            </button>
          ) : activeTab === 'photo' ? (
            <button
              type="button"
              onClick={handlePublishPhoto}
              disabled={
                isPublishing ||
                uploadProgress !== null ||
                photoItems.some((p) => p.uploading) ||
                (!photoItems.some((p) => p.uploadedUrl && !p.uploadedUrl.startsWith('blob:')) && !photoUrl.trim())
              }
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-pink-500 via-rose-500 to-orange-500 hover:opacity-95 text-white text-xs font-bold shadow-lg shadow-pink-500/25 active:scale-95 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPublishing ? (
                <>
                  <Sparkles className="w-4 h-4 animate-spin" />
                  <span>{translate(currentLang, 'publishingInProgress')}</span>
                </>
              ) : (
                <>
                  <ImageIcon className="w-4 h-4" />
                  <span>{translate(currentLang, 'publishPhotoBtn')} ({visibility === 'public' ? translate(currentLang, 'visibilityPublic') : visibility === 'private' ? translate(currentLang, 'visibilityPrivate') : visibility === 'friends' ? translate(currentLang, 'visibilityFriendsShort') : translate(currentLang, 'visibilitySubscribersShort')})</span>
                </>
              )}
            </button>
          ) : activeTab === 'gif' ? (
            <button
              type="button"
              onClick={handlePublishGif}
              disabled={isPublishing || uploadProgress !== null || !gifUrl.trim()}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 hover:opacity-95 text-white text-xs font-bold shadow-lg shadow-cyan-500/25 active:scale-95 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPublishing ? (
                <>
                  <Sparkles className="w-4 h-4 animate-spin" />
                  <span>{translate(currentLang, 'publishingInProgress')}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-cyan-200" />
                  <span>{translate(currentLang, 'publishGifBtn')} ({visibility === 'public' ? translate(currentLang, 'visibilityPublic') : visibility === 'private' ? translate(currentLang, 'visibilityPrivate') : visibility === 'friends' ? translate(currentLang, 'visibilityFriendsShort') : translate(currentLang, 'visibilitySubscribersShort')})</span>
                </>
              )}
            </button>
          ) : activeTab === 'game' ? (
            <button
              type="button"
              onClick={handlePublishGameDirect}
              disabled={isPublishing || (!gameTitle.trim() && !gamePrompt.trim())}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-rose-500 to-emerald-500 hover:opacity-95 text-white text-xs font-bold shadow-lg shadow-amber-500/25 active:scale-95 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPublishing ? (
                <>
                  <Sparkles className="w-4 h-4 animate-spin" />
                  <span>{translate(currentLang, 'compilingPublishing')}</span>
                </>
              ) : (
                <>
                  <Share2 className="w-4 h-4" />
                  <span>{translate(currentLang, 'publishGameBtn')}</span>
                </>
              )}
            </button>
          ) : activeTab === 'app' ? (
            <button
              type="button"
              onClick={handlePublishAppDirect}
              disabled={isPublishing || (!appTitle.trim() && !appPrompt.trim())}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 via-cyan-500 to-blue-600 hover:opacity-95 text-white text-xs font-bold shadow-lg shadow-cyan-500/25 active:scale-95 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPublishing ? (
                <>
                  <Sparkles className="w-4 h-4 animate-spin" />
                  <span>{translate(currentLang, 'compilingPublishing')}</span>
                </>
              ) : (
                <>
                  <AppWindow className="w-4 h-4" />
                  <span>{translate(currentLang, 'publishAppBtn')}</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePublishFilterDirect}
              disabled={isPublishing || (!filterName.trim() && !filterPrompt.trim())}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 via-fuchsia-600 to-rose-500 hover:opacity-95 text-white text-xs font-bold shadow-lg shadow-fuchsia-500/25 active:scale-95 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPublishing ? (
                <>
                  <Sparkles className="w-4 h-4 animate-spin" />
                  <span>{translate(currentLang, 'creatingFilter6AI')}</span>
                </>
              ) : (
                <>
                  <Share2 className="w-4 h-4" />
                  <span>{translate(currentLang, 'publishFilterBtn')}</span>
                </>
              )}
            </button>
          )}
        </div>

      </div>
    </div>
  );
};
