import React, { useState, useRef } from 'react';
import {
  X,
  Upload,
  Video,
  Film,
  Camera,
  Music,
  Check,
  Disc,
  Volume2,
  Music2,
  Image as ImageIcon,
  ArrowLeft,
  ArrowRight,
  Trash2,
  Plus,
  Link as LinkIcon,
  RefreshCw
} from 'lucide-react';
import { MediaItem } from '../types/feed';
import { sound } from '../utils/audioEngine';
import { sanitizeAvatar } from '../utils/avatars';
import { UserAccount } from '../utils/storage';
import { SupportedLang, translate, translateVars } from '../utils/i18n';
import { AppliedAudioMeta } from './SoundPickerModal';
import { resolvePostTitle } from '../utils/postDefaults';
import { sanitizeInappropriateWords } from '../utils/accountValidation';
import { uploadMediaWithResume } from '../utils/resumableUploadClient';
import { PublishInteractionToggles } from './PublishInteractionToggles';
import { MAX_VIDEO_SECONDS, probeLocalVideoDuration } from '../utils/postClassification';
import { ThumbnailSelector } from './ThumbnailSelector';
import { captureBestVideoFrameAI, captureVideoFrameAtTime } from '../utils/smartThumbnailEngine';

export type ImportType = 'video' | 'film' | 'photo' | 'music';
export type VideoVisibility = 'public' | 'private' | 'friends' | 'subscribers';

interface ImportMediaModalProps {
  isOpen: boolean;
  initialType: ImportType;
  onClose: () => void;
  onPublishMedia: (item: MediaItem) => Promise<boolean> | boolean | void;
  currentUser?: UserAccount;
  currentLang?: SupportedLang;
  isGuest?: boolean;
  onRequireAuth?: () => void;
  onOpenDraftSoundPicker?: (
    draftTitle: string,
    currentAudio: AppliedAudioMeta | null,
    onSelect: (audio: AppliedAudioMeta) => void
  ) => void;
}

interface ImportedPhotoSlide {
  id: string;
  previewUrl: string;
  uploadedUrl: string;
  fileName: string;
  uploading: boolean;
  progress: number;
}

export const ImportMediaModal: React.FC<ImportMediaModalProps> = ({
  isOpen,
  initialType,
  onClose,
  onPublishMedia,
  currentUser,
  currentLang = 'fr',
  isGuest = false,
  onRequireAuth,
  onOpenDraftSoundPicker,
}) => {
  const [importType, setImportType] = useState<ImportType>(initialType);
  const [selectedAudio, setSelectedAudio] = useState<AppliedAudioMeta | null>(null);
  const [mediaUrl, setMediaUrl] = useState<string>('');
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [photoItems, setPhotoItems] = useState<ImportedPhotoSlide[]>([]);
  const [customPosterUrl, setCustomPosterUrl] = useState<string>('');
  const [posterSource, setPosterSource] = useState<'ai' | 'custom' | null>(null);
  const [posterLabel, setPosterLabel] = useState<string | null>(null);
  const [isCapturingThumb, setIsCapturingThumb] = useState<boolean>(false);

  React.useEffect(() => {
    if (isOpen) {
      setImportType(initialType);
      setErrorMessage(null);
      setTitle('');
      setCaption('');
      setFilmDirector('');
      setFilmQuote('');
      setUploadProgress(null);
      setUploadStatusText(null);
      setDetectedVideoDurationSec(null);
      setIsCustomOrLocalMedia(false);
      setMediaUrl('');
      setSelectedFileName('');
      setPhotoItems([]);
      setCustomPosterUrl('');
      setPosterSource(null);
      setPosterLabel(null);
      setIsCapturingThumb(false);
      setAudioBlobUrl('');
      setMusicCoverUrl('/logo.png');
      setAllowComments(true);
      setVisibility('public');
      setRemoteUrlInput('');
      setIsLoadingRemoteUrl(false);
    } else {
      uploadAbortRef.current?.abort();
      uploadAbortRef.current = null;
      if (activeObjectUrlRef.current) {
        try { URL.revokeObjectURL(activeObjectUrlRef.current); } catch {}
        activeObjectUrlRef.current = null;
      }
      setSelectedAudio(null);
      setUploadProgress(null);
      setUploadStatusText(null);
      setDetectedVideoDurationSec(null);
      setIsCustomOrLocalMedia(false);
      setMediaUrl('');
      setSelectedFileName('');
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
      setAudioBlobUrl('');
      setAllowComments(true);
      setRemoteUrlInput('');
      setIsLoadingRemoteUrl(false);
    }
  }, [isOpen, initialType]);
  const [title, setTitle] = useState<string>('');
  const [caption, setCaption] = useState<string>('');
  const [tagsInput, setTagsInput] = useState<string>('');
  const [audioChoice, setAudioChoice] = useState<'cyberpunk' | 'cinematic' | 'chiptune' | 'noir' | 'ambient'>('cyberpunk');
  
  // Film specific metadata (> 20 min rule)
  const [filmDirector, setFilmDirector] = useState<string>('');
  const [filmYear, setFilmYear] = useState<string>('2026');
  const [filmFormat, setFilmFormat] = useState<string>('Panavision 2.39:1');
  const [filmQuote, setFilmQuote] = useState<string>('');
  const [filmDurationMinutes, setFilmDurationMinutes] = useState<number>(125);

  // Music & Album specific metadata
  const [musicArtist, setMusicArtist] = useState<string>('');
  const [musicAlbum, setMusicAlbum] = useState<string>('');
  const [musicCoverUrl, setMusicCoverUrl] = useState<string>('/logo.png');
  const [vinylColor, setVinylColor] = useState<string>('#06b6d4');
  const [audioBlobUrl, setAudioBlobUrl] = useState<string>('');
  const [isUploadingCover, setIsUploadingCover] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadStatusText, setUploadStatusText] = useState<string | null>(null);
  const [detectedVideoDurationSec, setDetectedVideoDurationSec] = useState<number | null>(null);
  const [isCustomOrLocalMedia, setIsCustomOrLocalMedia] = useState<boolean>(false);
  const [allowComments, setAllowComments] = useState<boolean>(true);
  const [visibility, setVisibility] = useState<VideoVisibility>('public');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [remoteUrlInput, setRemoteUrlInput] = useState<string>('');
  const [isLoadingRemoteUrl, setIsLoadingRemoteUrl] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const videoMetadataRef = useRef<HTMLVideoElement | null>(null);
  const videoPreviewElRef = useRef<HTMLVideoElement | null>(null);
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

  // Strictly enforce the active tab's file format (no cross-type mixing)
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    const pickedFiles = e.target.files ? Array.from(e.target.files) : [];
    if (pickedFiles.length === 0) return;

    if (importType === 'photo') {
      const validPhotos: File[] = [];
      for (const f of pickedFiles) {
        const isSvg = f.type === 'image/svg+xml' || /\.svg$/i.test(f.name);
        const isGif = f.type === 'image/gif' || /\.gif$/i.test(f.name);
        const isStaticImageFile =
          !isSvg &&
          !isGif &&
          ((f.type === 'image/png' || f.type === 'image/jpeg' || f.type === 'image/webp') ||
            /\.(jpg|jpeg|png|webp)$/i.test(f.name));
        if (isSvg) {
          setErrorMessage(translate(currentLang, 'errSvgNotAllowed'));
          sound.playSFX('wasted');
          e.target.value = '';
          return;
        }
        if (isGif) {
          setErrorMessage(translate(currentLang, 'errBadGif'));
          sound.playSFX('wasted');
          e.target.value = '';
          return;
        }
        if (!isStaticImageFile) {
          setErrorMessage(translate(currentLang, 'errBadPhoto'));
          sound.playSFX('wasted');
          e.target.value = '';
          return;
        }
        validPhotos.push(f);
      }

      sound.playSFX('coin');
      const ctrl = uploadAbortRef.current || new AbortController();
      uploadAbortRef.current = ctrl;
      const gen = uploadGenRef.current;

      const entries: ImportedPhotoSlide[] = validPhotos.map((f, idx) => ({
        id: `imp_photo_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        previewUrl: URL.createObjectURL(f),
        uploadedUrl: '',
        fileName: f.name,
        uploading: true,
        progress: 0,
      }));

      setPhotoItems((prev) => {
        const combined = [...prev, ...entries];
        setSelectedFileName(
          combined.length > 1
            ? translateVars(currentLang, 'photosSelectedPptCount', { n: combined.length })
            : combined[0]?.fileName || ''
        );
        return combined;
      });
      setIsCustomOrLocalMedia(true);

      entries.forEach((entry, idx) => {
        const f = validPhotos[idx];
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
                const firstUploaded = updated.find((u) => u.uploadedUrl)?.uploadedUrl;
                if (firstUploaded) setMediaUrl(firstUploaded);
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
      return;
    }

    const file = pickedFiles[0];
    const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
    const isVideoFile =
      (file.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|avi|m4v)$/i.test(file.name)) &&
      !/\.(jpg|jpeg|png|webp|gif|bmp|svg|mp3|wav|ogg)$/i.test(file.name);
    const isAudioFile =
      file.type.startsWith('audio/') || /\.(mp3|wav|ogg|flac|aac|m4a)$/i.test(file.name);

    if (isSvg) {
      setErrorMessage(translate(currentLang, 'errSvgNotAllowed'));
      sound.playSFX('wasted');
      e.target.value = '';
      return;
    }

    if (importType === 'video' || importType === 'film') {
      if (!isVideoFile) {
        setErrorMessage(translate(currentLang, 'errBadMedia'));
        sound.playSFX('wasted');
        e.target.value = '';
        return;
      }
    } else if (importType === 'music') {
      if (!isAudioFile) {
        setErrorMessage(translate(currentLang, 'errBadAudio'));
        sound.playSFX('wasted');
        e.target.value = '';
        return;
      }
    }

    setCustomPosterUrl('');
    setPosterSource(null);
    setPosterLabel(null);
    sound.playSFX('coin');

    uploadAbortRef.current?.abort();
    const ctrl = new AbortController();
    uploadAbortRef.current = ctrl;
    const gen = ++uploadGenRef.current;

    if (activeObjectUrlRef.current) {
      try { URL.revokeObjectURL(activeObjectUrlRef.current); } catch {}
      activeObjectUrlRef.current = null;
    }

    const startResumableTransfer = () => {
      if (uploadGenRef.current !== gen || ctrl.signal.aborted) return;
      const objectPreviewUrl = URL.createObjectURL(file);
      activeObjectUrlRef.current = objectPreviewUrl;
      setSelectedFileName(file.name);
      setIsCustomOrLocalMedia(true);

      if (isAudioFile) {
        setAudioBlobUrl(objectPreviewUrl);
        setMediaUrl(musicCoverUrl);
        if (!musicArtist) setMusicArtist(currentUser?.name || translate(currentLang, 'creatorLabel'));
      } else {
        setMediaUrl(objectPreviewUrl);
      }

      setUploadProgress(0);
      setUploadStatusText(importType === 'film' ? translate(currentLang, 'importPrepFilmTransfer') : null);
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
            if (isAudioFile) {
              setAudioBlobUrl(result.url);
            } else {
              setMediaUrl(result.url);
              if (importType === 'video' || importType === 'film') {
                setIsCapturingThumb(true);
                void captureBestVideoFrameAI(result.url, detectedVideoDurationSec || undefined)
                  .then((thumb) => {
                    if (uploadGenRef.current !== gen) return;
                    if (thumb?.url) {
                      setCustomPosterUrl((prev) => prev || thumb.url);
                      setPosterSource((prev) => prev || 'ai');
                      setPosterLabel((prev) => prev || thumb.label);
                    }
                  })
                  .finally(() => {
                    if (uploadGenRef.current === gen) setIsCapturingThumb(false);
                  });
              }
            }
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
          if (isAudioFile) setAudioBlobUrl('');
          else setMediaUrl('');
        });
    };

    if (importType === 'video' || importType === 'film') {
      setDetectedVideoDurationSec(null);
      setUploadProgress(0);
      setUploadStatusText(translate(currentLang, 'errCheckingMediaDur'));
      void probeLocalVideoDuration(file).then((probedSec) => {
        if (uploadGenRef.current !== gen || ctrl.signal.aborted) return;
        if (probedSec !== null && probedSec > 0) {
          const rounded = Math.round(probedSec);
          setDetectedVideoDurationSec(rounded);
          const mins = Math.floor(rounded / 60);
          const secs = rounded % 60;
          const formatted = `${mins}m${String(secs).padStart(2, '0')}s`;
          if (importType === 'video' && rounded >= MAX_VIDEO_SECONDS) {
            setUploadProgress(null);
            setUploadStatusText(null);
            setSelectedFileName('');
            setMediaUrl('');
            e.target.value = '';
            setErrorMessage(
              translateVars(currentLang, 'errVideoMustBeUnder10mDetected', { dur: formatted }) +
                (rounded > 1200 ? translate(currentLang, 'errUseFilmsTabHint') : '')
            );
            sound.playSFX('wasted');
            return;
          }
          if (importType === 'film' && rounded <= 1200) {
            setUploadProgress(null);
            setUploadStatusText(null);
            setSelectedFileName('');
            setMediaUrl('');
            e.target.value = '';
            setErrorMessage(
              translateVars(currentLang, 'errFilmMustBeOver20mDetected', { dur: formatted }) +
                (rounded < MAX_VIDEO_SECONDS ? translate(currentLang, 'errUseVideoTabHint') : '')
            );
            sound.playSFX('wasted');
            return;
          }
          if (importType === 'film' && rounded > 1200) {
            setFilmDurationMinutes(Math.max(21, Math.round(rounded / 60)));
          }
        }
        startResumableTransfer();
      });
      return;
    }

    startResumableTransfer();
  };

  const probeRemoteMediaDuration = (url: string, kind: 'video' | 'audio'): Promise<{ ok: boolean; duration: number | null; resolvedUrl: string }> => {
    const attemptLoad = (candidateUrl: string): Promise<{ ok: boolean; duration: number | null }> =>
      new Promise((resolve) => {
        const el = document.createElement(kind);
        el.preload = 'metadata';
        el.muted = true;
        if (/^https?:\/\//i.test(candidateUrl) && !candidateUrl.includes('/api/media-proxy')) {
          el.crossOrigin = 'anonymous';
        }
        let settled = false;
        const finish = (ok: boolean, duration: number | null) => {
          if (settled) return;
          settled = true;
          try {
            el.removeAttribute('src');
            el.load();
          } catch {}
          resolve({ ok, duration });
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
        el.src = candidateUrl;
      });

    return attemptLoad(url).then((res) => {
      if (res.ok) return { ...res, resolvedUrl: url };
      if (/^https?:\/\//i.test(url) && !url.includes('/api/media-proxy')) {
        const proxied = `/api/media-proxy?url=${encodeURIComponent(url)}`;
        return attemptLoad(proxied).then((pRes) => ({
          ...pRes,
          resolvedUrl: pRes.ok ? proxied : url,
        }));
      }
      return { ...res, resolvedUrl: url };
    });
  };

  const handleLoadRemoteUrl = async () => {
    setErrorMessage(null);
    const raw = remoteUrlInput.trim();
    if (!raw) return;
    const isValidScheme = /^https?:\/\//i.test(raw) || raw.startsWith('/');
    if (!isValidScheme || /\.svg(\?.*)?$/i.test(raw)) {
      setErrorMessage(translate(currentLang, 'errMediaLinkNotAllowed'));
      sound.playSFX('wasted');
      return;
    }

    if (importType === 'music') {
      if (/\.(jpg|jpeg|png|webp|gif|mp4|webm|mov|mkv|m4v)(\?.*)?$/i.test(raw)) {
        setErrorMessage(translate(currentLang, 'errBadAudio'));
        sound.playSFX('wasted');
        return;
      }
    } else if (importType === 'video' || importType === 'film') {
      if (/\.(jpg|jpeg|png|webp|gif|mp3|wav|ogg|aac|flac|m4a)(\?.*)?$/i.test(raw)) {
        setErrorMessage(translate(currentLang, 'errBadMedia'));
        sound.playSFX('wasted');
        return;
      }
    }

    setIsLoadingRemoteUrl(true);
    try {
      const probeKind: 'video' | 'audio' = importType === 'music' ? 'audio' : 'video';
      const probed = await probeRemoteMediaDuration(raw, probeKind);
      if (!probed.ok) {
        setErrorMessage(
          importType === 'music'
            ? 'Impossible de charger cette piste audio distante. Vérifiez le lien direct (MP3, WAV, M4A, AAC, FLAC).'
            : 'Impossible de charger cette vidéo distante. Vérifiez le lien direct (MP4, WebM, MOV).'
        );
        sound.playSFX('wasted');
        return;
      }

      const finalUrl = probed.resolvedUrl;
      const rounded = probed.duration ? Math.round(probed.duration) : null;
      if (rounded !== null && rounded > 0) {
        const mins = Math.floor(rounded / 60);
        const secs = rounded % 60;
        const formatted = `${mins}m${String(secs).padStart(2, '0')}s`;
        if (importType === 'video' && rounded >= MAX_VIDEO_SECONDS) {
          setErrorMessage(
            translateVars(currentLang, 'errVideoMustBeUnder10mDetected', { dur: formatted }) +
              (rounded > 1200 ? translate(currentLang, 'errUseFilmsTabHint') : '')
          );
          sound.playSFX('wasted');
          return;
        }
        if (importType === 'film' && rounded <= 1200) {
          setErrorMessage(
            translateVars(currentLang, 'errFilmMustBeOver20mDetected', { dur: formatted }) +
              (rounded < MAX_VIDEO_SECONDS ? translate(currentLang, 'errUseVideoTabHint') : '')
          );
          sound.playSFX('wasted');
          return;
        }
        setDetectedVideoDurationSec(rounded);
        if (importType === 'film' && rounded > 1200) {
          setFilmDurationMinutes(Math.max(21, Math.round(rounded / 60)));
        }
      } else {
        setDetectedVideoDurationSec(null);
      }

      const fileLabel = raw.split('?')[0].split('/').pop() || raw;
      setSelectedFileName(fileLabel);
      setIsCustomOrLocalMedia(true);
      setCustomPosterUrl('');
      setPosterSource(null);
      setPosterLabel(null);
      sound.playSFX('coin');

      if (importType === 'music') {
        setAudioBlobUrl(finalUrl);
        setMediaUrl(musicCoverUrl);
        if (!musicArtist) setMusicArtist(currentUser?.name || translate(currentLang, 'creatorLabel'));
      } else {
        setMediaUrl(finalUrl);
        setIsCapturingThumb(true);
        void captureBestVideoFrameAI(finalUrl, rounded || undefined)
          .then((thumb) => {
            if (thumb?.url) {
              setCustomPosterUrl((prev) => prev || thumb.url);
              setPosterSource((prev) => prev || 'ai');
              setPosterLabel((prev) => prev || thumb.label);
            }
          })
          .finally(() => setIsCapturingThumb(false));
      }
    } finally {
      setIsLoadingRemoteUrl(false);
    }
  };

  // Handle cover upload for music albums (PNG/JPG/WEBP only, independent of audio)
  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
    const isGif = file.type === 'image/gif' || /\.gif$/i.test(file.name);
    const isStaticImage =
      !isSvg &&
      !isGif &&
      ((file.type === 'image/png' || file.type === 'image/jpeg' || file.type === 'image/webp') ||
        /\.(png|jpg|jpeg|webp)$/i.test(file.name));

    if (!isStaticImage) {
      setErrorMessage(translate(currentLang, 'errBadPhoto'));
      sound.playSFX('wasted');
      e.target.value = '';
      return;
    }

    const previousCoverUrl = musicCoverUrl;
    setIsUploadingCover(true);
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      setMusicCoverUrl(dataUrl);
      try {
        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename: file.name, fileData: dataUrl, context: 'music_cover' }),
        });
        if (res.ok) {
          const resData = await res.json();
          if (resData?.url) {
            setMusicCoverUrl(resData.url);
          }
        } else {
          const errJson = await res.json().catch(() => ({}));
          setErrorMessage(errJson?.error || translate(currentLang, 'errCoverRejectedAi'));
          setMusicCoverUrl(previousCoverUrl);
          sound.playSFX('wasted');
        }
      } catch {
        // Keep dataUrl preview
      } finally {
        setIsUploadingCover(false);
      }
    };
    reader.onerror = () => {
      setIsUploadingCover(false);
    };
    reader.readAsDataURL(file);
    sound.playSFX('coin');
  };

  const movePhotoSlide = (index: number, delta: -1 | 1) => {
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

  const removePhotoSlide = (id: string) => {
    setPhotoItems((prev) => {
      const removed = prev.find((p) => p.id === id);
      if (removed?.previewUrl.startsWith('blob:')) {
        try { URL.revokeObjectURL(removed.previewUrl); } catch {}
      }
      const next = prev.filter((p) => p.id !== id);
      setSelectedFileName(
        next.length > 1
          ? translateVars(currentLang, 'photosSelectedPptCount', { n: next.length })
          : next[0]?.fileName || ''
      );
      setMediaUrl(next.find((p) => p.uploadedUrl)?.uploadedUrl || '');
      return next;
    });
  };

  const handleAutoPickVideoThumbnail = async () => {
    if (!mediaUrl || mediaUrl.startsWith('blob:')) return;
    setIsCapturingThumb(true);
    try {
      const res = await captureBestVideoFrameAI(mediaUrl, detectedVideoDurationSec || undefined);
      if (res?.url) {
        setCustomPosterUrl(res.url);
        setPosterSource('ai');
        setPosterLabel(res.label);
        sound.playSFX('coin');
      } else {
        setErrorMessage(translate(currentLang, 'errAutoThumbFail'));
      }
    } finally {
      setIsCapturingThumb(false);
    }
  };

  const handleCaptureCurrentVideoMoment = async () => {
    const vidEl =
      (videoPreviewElRef.current && videoPreviewElRef.current.videoWidth > 0 && videoPreviewElRef.current) ||
      (videoMetadataRef.current && videoMetadataRef.current.videoWidth > 0 && videoMetadataRef.current) ||
      null;
    if (!vidEl) return;
    setIsCapturingThumb(true);
    try {
      const res = await captureVideoFrameAtTime(vidEl);
      if (res?.url) {
        setCustomPosterUrl(res.url);
        setPosterSource('custom');
        setPosterLabel(res.label);
        sound.playSFX('coin');
      }
    } finally {
      setIsCapturingThumb(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest || !currentUser?.isLoggedIn || currentUser?.provider === 'guest') {
      onRequireAuth?.();
      return;
    }
    if (isUploadingCover || uploadProgress !== null) {
      setErrorMessage(
        uploadProgress !== null
          ? translateVars(currentLang, 'errUploadInProgressPct', { pct: uploadProgress })
          : translate(currentLang, 'errCoverUploadWait')
      );
      return;
    }
    if (importType === 'photo') {
      if (photoItems.some((p) => p.uploading)) {
        setErrorMessage(translate(currentLang, 'errImagesUploadWait'));
        return;
      }
      const readyUrls = photoItems.map((p) => p.uploadedUrl.trim()).filter(Boolean);
      if (readyUrls.length === 0) {
        setErrorMessage(translate(currentLang, 'errNeedFile'));
        sound.playSFX('wasted');
        return;
      }
    }
    setErrorMessage(null);
    const resolvedPhotoUrls =
      importType === 'photo'
        ? photoItems.map((p) => p.uploadedUrl.trim()).filter((u) => Boolean(u) && !u.startsWith('blob:'))
        : [];
    const activeUploadedUrl =
      importType === 'music'
        ? audioBlobUrl
        : importType === 'photo'
        ? resolvedPhotoUrls[0] || ''
        : mediaUrl;
    if (!activeUploadedUrl) {
      setErrorMessage(translate(currentLang, 'errNeedFile'));
      sound.playSFX('wasted');
      return;
    }
    if (activeUploadedUrl.startsWith('blob:')) {
      setErrorMessage(translate(currentLang, 'errFileStillUploadingWait'));
      sound.playSFX('wasted');
      return;
    }

    // Strict Film > 20 min rule & Video < 10 min rule
    if (importType === 'film') {
      const measuredShort = detectedVideoDurationSec !== null && detectedVideoDurationSec > 0 && detectedVideoDurationSec <= 1200;
      if (measuredShort || filmDurationMinutes <= 20) {
        setErrorMessage(translate(currentLang, 'errFilmMustBeOver20m'));
        sound.playSFX('wasted');
        return;
      }
    } else if (importType === 'video') {
      if (detectedVideoDurationSec !== null && detectedVideoDurationSec >= MAX_VIDEO_SECONDS) {
        setErrorMessage(translate(currentLang, 'errVideoMustBeUnder10m'));
        sound.playSFX('wasted');
        return;
      }
    }

    const cleanCoverUrl = (musicCoverUrl || '').trim();
    if (
      importType === 'music' &&
      cleanCoverUrl &&
      (/^(javascript|vbscript):/i.test(cleanCoverUrl) ||
        /\.svg(\?.*)?$/i.test(cleanCoverUrl) ||
        cleanCoverUrl.startsWith('data:image/svg+xml'))
    ) {
      setErrorMessage(translate(currentLang, 'errCoverFormatNotAllowed'));
      sound.playSFX('wasted');
      return;
    }

    const titleMod = sanitizeInappropriateWords(title);
    const captionMod = sanitizeInappropriateWords(caption);
    const tagsMod = sanitizeInappropriateWords(tagsInput);
    const directorMod = sanitizeInappropriateWords(filmDirector);
    const quoteMod = sanitizeInappropriateWords(filmQuote);
    const artistMod = sanitizeInappropriateWords(musicArtist);
    const albumMod = sanitizeInappropriateWords(musicAlbum);

    const dangerousReason =
      [titleMod, captionMod, tagsMod, directorMod, quoteMod, artistMod, albumMod].find(
        (m) => m.blockedDangerous
      )?.reason;
    if (dangerousReason) {
      setErrorMessage(dangerousReason);
      sound.playSFX('laser');
      return;
    }

    const cleanMediaUrl = (importType === 'photo' ? resolvedPhotoUrls[0] || '' : mediaUrl).trim();
    if (/^(javascript|vbscript):/i.test(cleanMediaUrl) || /\.svg(\?.*)?$/i.test(cleanMediaUrl) || cleanMediaUrl.startsWith('data:image/svg+xml')) {
      setErrorMessage(translate(currentLang, 'errMediaLinkNotAllowed'));
      sound.playSFX('wasted');
      return;
    }

    const looksLikeImageUrl =
      /\.(jpg|jpeg|png|webp|bmp)(\?.*)?$/i.test(cleanMediaUrl) ||
      cleanMediaUrl.startsWith('data:image/');
    const looksLikeGifUrl = /\.gif(\?.*)?$/i.test(cleanMediaUrl) || cleanMediaUrl.startsWith('data:image/gif');
    const looksLikeVideoUrl =
      /\.(mp4|webm|mov|mkv|avi|m4v)(\?.*)?$/i.test(cleanMediaUrl) ||
      cleanMediaUrl.startsWith('data:video/');
    const looksLikeAudioUrl =
      /\.(mp3|wav|ogg|flac|aac|m4a)(\?.*)?$/i.test(cleanMediaUrl) ||
      cleanMediaUrl.startsWith('data:audio/');

    if ((importType === 'video' || importType === 'film') && (looksLikeImageUrl || looksLikeGifUrl || looksLikeAudioUrl)) {
      setErrorMessage(translate(currentLang, 'errBadMedia'));
      sound.playSFX('wasted');
      return;
    }

    if (importType === 'photo') {
      if (looksLikeGifUrl) {
        setErrorMessage(translate(currentLang, 'errBadGif'));
        sound.playSFX('wasted');
        return;
      }
      if (looksLikeVideoUrl || looksLikeAudioUrl) {
        setErrorMessage(translate(currentLang, 'errBadPhoto'));
        sound.playSFX('wasted');
        return;
      }
    }

    const effectiveType = importType;
    const isVideo = effectiveType === 'video' || effectiveType === 'film';
    const isPhoto = effectiveType === 'photo';

    // Automatic AI best-moment thumbnail capture for Video/Film if user did not pick one
    let resolvedPosterUrl = customPosterUrl.trim();
    if (isVideo && !resolvedPosterUrl) {
      setIsCapturingThumb(true);
      try {
        const aiThumb = await captureBestVideoFrameAI(cleanMediaUrl, detectedVideoDurationSec || undefined);
        if (aiThumb?.url) resolvedPosterUrl = aiThumb.url;
      } finally {
        setIsCapturingThumb(false);
      }
    }

    sound.playSFX('levelup');

    const parsedTags = tagsMod.sanitized
      .split(/[\s,]+/)
      .map((t) => t.replace(/^#+/, '').trim())
      .filter(Boolean);

    const authorName = artistMod.sanitized.trim() || currentUser?.name || translate(currentLang, 'creatorLabel');
    const cleanTitle = resolvePostTitle(titleMod.sanitized, currentLang);
    const cleanCaption = captionMod.sanitized.replace(/#+/g, '').replace(/\s{2,}/g, ' ').trim();
    const cleanDirector = directorMod.sanitized.trim();
    const cleanQuote = quoteMod.sanitized.trim();
    const cleanAlbum = albumMod.sanitized.trim();

    const visibilityTag =
      visibility === 'public'
        ? 'Public'
        : visibility === 'private'
        ? 'Privé'
        : visibility === 'friends'
        ? 'AmisSeulement'
        : 'AbonnésSeulement';

    const newPost: MediaItem = {
      id: `uploaded_${Date.now()}`,
      type: importType === 'music' ? 'audio_track' : isVideo ? 'video' : 'photo',
      category: importType === 'music' ? 'music' : isPhoto ? 'images' : importType === 'film' ? 'films' : 'videos',
      title: cleanTitle,
      caption: cleanCaption,
      tags: Array.from(new Set([...(parsedTags.length > 0 ? parsedTags : ['MultiScroll', effectiveType]), visibilityTag])),
      visibility,
      allowComments,
      author: {
        authorId: currentUser?.id,
        authorUid: currentUser?.firebaseUid,
        name: currentUser?.name || translate(currentLang, 'creatorLabel'),
        username: currentUser?.username || 'creator',
        avatar: sanitizeAvatar(currentUser?.avatar, currentUser?.provider),
        verified: true,
        signature: currentUser?.signature,
        signatureStyle: currentUser?.signatureStyle,
        signatureAccent: currentUser?.signatureAccent,
      },
      mediaUrl: importType === 'music' ? musicCoverUrl : cleanMediaUrl,
      posterUrl: isVideo ? (resolvedPosterUrl || undefined) : (importType === 'music' ? musicCoverUrl : cleanMediaUrl),
      ...(isPhoto && resolvedPhotoUrls.length > 1 ? { imageUrls: resolvedPhotoUrls } : {}),
      duration: Math.round(
        detectedVideoDurationSec ||
          (isPhoto && resolvedPhotoUrls.length > 1
            ? resolvedPhotoUrls.length * 6
            : importType === 'film'
            ? Math.max(21, filmDurationMinutes) * 60
            : importType === 'music'
            ? 30
            : 15)
      ),
      audioUrl: selectedAudio?.audioUrl || audioBlobUrl || undefined,
      isUserUploaded: true,
      audio: selectedAudio?.audio || {
        id: `aud_imp_${Date.now()}`,
        title: cleanTitle || '',
        artist: authorName,
        soundType: audioChoice,
      },
      musicAlbumMeta: importType === 'music' ? {
        albumName: cleanAlbum,
        artist: authorName,
        genre: 'Musique',
        year: '2026',
        coverUrl: musicCoverUrl,
        vinylColor: vinylColor,
        trackNumber: 1,
      } : undefined,
      likes: 0,
      commentsCount: 0,
      bookmarksCount: 0,
      sharesCount: 0,
      userLiked: false,
      comments: [],
      createdAt: new Date().toISOString(),
      filmDurationMinutes: importType === 'film' ? Math.max(21, filmDurationMinutes) : undefined,
      filmDirector: importType === 'film' ? (cleanDirector || authorName) : undefined,
      filmYear: importType === 'film' ? (filmYear || '2026') : undefined,
      filmSynopsis: importType === 'film' ? (cleanQuote || cleanCaption || undefined) : undefined,
      gameOrFilmMeta: importType === 'film' ? {
        filmTitle: cleanTitle || undefined,
        developerOrDirector: cleanDirector || authorName,
        year: filmYear,
        platformOrFormat: filmFormat,
        triviaOrQuote: cleanQuote || undefined,
      } : {
        gameName: importType === 'video' && cleanTitle ? cleanTitle : undefined,
        platformOrFormat: 'Fichier HD Téléversé',
      },
    };

    const ok = await onPublishMedia(newPost);
    if (ok !== false) {
      setSelectedAudio(null);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none overflow-hidden">
      <div 
        className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-900 border-0 rounded-none overflow-hidden flex flex-col text-left"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Header */}
        <div className="p-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-cyan-500 to-indigo-600 flex items-center justify-center text-white">
              <Upload className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                {importType === 'film'
                  ? translate(currentLang, 'importFilmTitle')
                  : importType === 'photo'
                  ? translate(currentLang, 'importPhotoTitle')
                  : importType === 'music'
                  ? translate(currentLang, 'tabMusic')
                  : translate(currentLang, 'importVideoTitle')}
              </h3>
              <p className="text-[10px] text-slate-400">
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
                  onOpenDraftSoundPicker(
                    title.trim() || translate(currentLang, 'importDraftSoundTitle'),
                    selectedAudio,
                    (audio) => setSelectedAudio(audio)
                  );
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
              aria-label={translate(currentLang, 'close')}
              className="w-7 h-7 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab Selection: Video / Film / Music / Photo */}
        <div className="px-5 pt-3 flex items-center gap-2 border-b border-white/5 pb-3 overflow-x-auto no-scrollbar">
          {(['video', 'music', 'film', 'photo'] as ImportType[]).map((tabType) => {
            const isSelected = importType === tabType;
            const tabCfg =
              tabType === 'video'
                ? {
                    activeCls: 'bg-cyan-500/20 text-cyan-300 border border-cyan-400 shadow-sm',
                    icon: <Video className="w-4 h-4" />,
                    label: `${translate(currentLang, 'tabVideo')} (<10m)`,
                  }
                : tabType === 'music'
                ? {
                    activeCls: 'bg-purple-500/20 text-purple-300 border border-purple-400 shadow-sm',
                    icon: <Music className="w-4 h-4" />,
                    label: translate(currentLang, 'tabMusic'),
                  }
                : tabType === 'film'
                ? {
                    activeCls: 'bg-amber-500/20 text-amber-300 border border-amber-400 shadow-sm',
                    icon: <Film className="w-4 h-4" />,
                    label: `${translate(currentLang, 'tabFilms')} (>20m)`,
                  }
                : {
                    activeCls: 'bg-rose-500/20 text-rose-300 border border-rose-400 shadow-sm',
                    icon: <Camera className="w-4 h-4" />,
                    label: translate(currentLang, 'tabImages'),
                  };

            return (
              <button
                key={tabType}
                type="button"
                onClick={() => {
                  sound.playUiSound('tab');
                  uploadAbortRef.current?.abort();
                  uploadAbortRef.current = null;
                  uploadGenRef.current += 1;
                  if (activeObjectUrlRef.current) {
                    try { URL.revokeObjectURL(activeObjectUrlRef.current); } catch {}
                    activeObjectUrlRef.current = null;
                  }
                  setImportType(tabType);
                  setUploadProgress(null);
                  setUploadStatusText(null);
                  setDetectedVideoDurationSec(null);
                  setMediaUrl('');
                  setSelectedFileName('');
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
                  setAudioBlobUrl('');
                  setTitle('');
                  setErrorMessage(null);
                }}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                  isSelected ? tabCfg.activeCls : 'bg-white/5 text-slate-400 hover:text-white'
                }`}
              >
                {tabCfg.icon}
                <span>{tabCfg.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Form Content */}
        <form onSubmit={handlePublish} className="flex-1 overflow-y-auto p-5 space-y-4 no-scrollbar">
          
          {/* Format / Duration Error Banner + 1-click Film <-> Vidéo switch */}
          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-base font-bold">⛔</span>
                <span className="font-medium">{errorMessage}</span>
              </div>
              {importType === 'film' && (detectedVideoDurationSec === null || detectedVideoDurationSec < MAX_VIDEO_SECONDS) && (
                <button
                  type="button"
                  onClick={() => {
                    setImportType('video');
                    setErrorMessage(null);
                    sound.playSFX('coin');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-[11px] shrink-0 cursor-pointer"
                >
                  {translate(currentLang, 'switchToVideoBtn')}
                </button>
              )}
              {importType === 'video' && detectedVideoDurationSec !== null && detectedVideoDurationSec > 1200 && (
                <button
                  type="button"
                  onClick={() => {
                    setImportType('film');
                    setErrorMessage(null);
                    sound.playSFX('coin');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-[11px] shrink-0 cursor-pointer"
                >
                  {translate(currentLang, 'switchToFilmBtn')}
                </button>
              )}
            </div>
          )}

          {/* Upload Progress Bar with automatic resumable chunk feedback */}
          {uploadProgress !== null && (
            <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-400/30 space-y-1.5">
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

          {/* Hidden video duration detector for real files */}
          {(importType === 'video' || importType === 'film') && mediaUrl && (
            <video
              ref={videoMetadataRef}
              src={mediaUrl}
              preload="metadata"
              muted
              className="hidden"
              onLoadedMetadata={(e) => {
                const dur = e.currentTarget.duration;
                if (Number.isFinite(dur) && dur > 0) {
                  const rounded = Math.round(dur);
                  setDetectedVideoDurationSec(rounded);
                  if (importType === 'film' && rounded <= 1200) {
                    setErrorMessage(translate(currentLang, 'errFilmMustBeOver20m'));
                  } else if (importType === 'film' && rounded > 1200) {
                    setFilmDurationMinutes(Math.max(21, Math.round(rounded / 60)));
                  } else if (importType === 'video' && rounded >= MAX_VIDEO_SECONDS) {
                    setErrorMessage(translate(currentLang, 'errVideoMustBeUnder10m'));
                  }
                }
              }}
            />
          )}

          {/* Main Upload Drop Area */}
          <div>
            <div className="flex items-center justify-between mb-1.5 gap-2">
              <label className="text-xs font-semibold text-slate-300 block">
                {importType === 'music'
                  ? translate(currentLang, 'importDropAudioLabel')
                  : importType === 'photo'
                  ? translate(currentLang, 'importDropPhotoLabel')
                  : importType === 'film'
                  ? translate(currentLang, 'importDropFilmLabel')
                  : translate(currentLang, 'importDropVideoLabel')}
              </label>
              {importType === 'photo' && photoItems.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-200 border border-rose-400/40">
                  {photoItems.length > 1
                    ? translateVars(currentLang, 'pptImagesBadgeCount', { n: photoItems.length })
                    : translate(currentLang, 'singlePhotoBadge')}
                </span>
              )}
            </div>

            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-white/20 hover:border-cyan-400 rounded-2xl p-6 text-center cursor-pointer bg-white/5 hover:bg-white/10 transition-colors flex flex-col items-center justify-center gap-2"
            >
              {importType === 'music' ? (
                <Music className="w-8 h-8 text-purple-400" />
              ) : importType === 'photo' ? (
                <Camera className="w-8 h-8 text-rose-400" />
              ) : (
                <Upload className="w-8 h-8 text-cyan-400" />
              )}
              <div className="text-xs text-white font-medium">
                {selectedFileName
                  ? `✅ ${selectedFileName}`
                  : translate(currentLang, 'importSelectFile')}
              </div>
              <div className="text-[10px] text-slate-400">
                {importType === 'music'
                  ? translate(currentLang, 'importHintAudioFormats')
                  : importType === 'photo'
                  ? translate(currentLang, 'importHintPhotoFormats')
                  : importType === 'film'
                  ? translate(currentLang, 'importHintFilmFormats')
                  : translate(currentLang, 'importHintVideoFormats')}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                multiple={importType === 'photo'}
                accept={
                  importType === 'music'
                    ? 'audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/aac,audio/flac,.mp3,.wav,.ogg,.flac,.aac,.m4a'
                    : importType === 'photo'
                    ? 'image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp'
                    : 'video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.mkv,.m4v'
                }
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            {(importType === 'video' || importType === 'film' || importType === 'music') && (
              <div className="mt-2.5 flex items-center gap-2">
                <div className="relative flex-1">
                  <LinkIcon className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="url"
                    value={remoteUrlInput}
                    onChange={(e) => setRemoteUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleLoadRemoteUrl();
                      }
                    }}
                    placeholder={
                      importType === 'music'
                        ? 'Ou collez un lien audio direct (https://...mp3, m4a, aac, flac)'
                        : 'Ou collez un lien vidéo direct (https://...mp4, webm, mov)'
                    }
                    className="w-full bg-neutral-900/90 border border-white/15 focus:border-cyan-400 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder-slate-400 outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={!remoteUrlInput.trim() || isLoadingRemoteUrl}
                  onClick={() => void handleLoadRemoteUrl()}
                  className="px-3 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/35 disabled:opacity-40 text-cyan-200 border border-cyan-400/40 text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  {isLoadingRemoteUrl ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <LinkIcon className="w-3.5 h-3.5" />
                  )}
                  <span>{isLoadingRemoteUrl ? 'Chargement...' : 'Charger'}</span>
                </button>
              </div>
            )}

            {/* Multi-Image Carousel Strip (or single Photo preview) */}
            {importType === 'photo' && photoItems.length > 0 && (
              <div className="mt-3 space-y-2">
                <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {photoItems.map((p, idx) => (
                    <div
                      key={p.id}
                      className="relative shrink-0 w-24 h-28 rounded-xl overflow-hidden bg-black border border-white/15 flex flex-col"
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
                              onClick={() => movePhotoSlide(idx, -1)}
                              className="p-0.5 rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                            >
                              <ArrowLeft className="w-2.5 h-2.5" />
                            </button>
                          )}
                          {photoItems.length > 1 && idx < photoItems.length - 1 && (
                            <button
                              type="button"
                              onClick={() => movePhotoSlide(idx, 1)}
                              className="p-0.5 rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                            >
                              <ArrowRight className="w-2.5 h-2.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => removePhotoSlide(p.id)}
                            className="p-0.5 rounded bg-rose-500/30 hover:bg-rose-500/60 text-rose-100 cursor-pointer"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      </div>
                      {p.uploading && (
                        <div className="absolute inset-0 bg-black/70 flex items-center justify-center text-[10px] font-mono font-bold text-cyan-300">
                          {p.progress}%
                        </div>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="shrink-0 w-20 h-28 rounded-xl border border-dashed border-rose-400/50 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200 flex flex-col items-center justify-center gap-1 text-[10px] font-bold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{translate(currentLang, 'addShortBtn')}</span>
                  </button>
                </div>
              </div>
            )}

            {mediaUrl && !mediaUrl.startsWith('blob:') && (importType === 'video' || importType === 'film') && (
              <div className="mt-2.5 space-y-2.5">
                <div className="rounded-xl overflow-hidden border border-white/10 bg-black flex items-center justify-center max-h-40">
                  <video
                    ref={videoPreviewElRef}
                    src={mediaUrl}
                    poster={customPosterUrl || undefined}
                    crossOrigin={
                      mediaUrl.startsWith('/') ||
                      mediaUrl.startsWith('blob:') ||
                      mediaUrl.startsWith('data:')
                        ? 'anonymous'
                        : undefined
                    }
                    controls
                    muted
                    playsInline
                    preload="metadata"
                    onError={() => {
                      if (
                        mediaUrl &&
                        /^https?:\/\//i.test(mediaUrl) &&
                        !mediaUrl.includes('/api/media-proxy')
                      ) {
                        setMediaUrl(`/api/media-proxy?url=${encodeURIComponent(mediaUrl)}`);
                      } else if (mediaUrl && mediaUrl.startsWith('/uploads/')) {
                        setMediaUrl(mediaUrl.replace(/^\/uploads\//, '/cdn/media/'));
                      }
                    }}
                    className="max-h-40 w-full object-contain"
                  />
                </div>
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
                  onAutoPickAI={handleAutoPickVideoThumbnail}
                  onCaptureCurrentVideoFrame={handleCaptureCurrentVideoMoment}
                  isGeneratingAI={isCapturingThumb}
                  compact
                  accentTone={importType === 'film' ? 'amber' : 'cyan'}
                  currentLang={currentLang}
                />
              </div>
            )}
          </div>

          {/* Music Album Customization Section */}
          {importType === 'music' && (
            <div className="p-4 bg-purple-500/10 border border-purple-500/20 rounded-2xl space-y-3">
              <h4 className="text-xs font-bold text-purple-300 flex items-center gap-1.5">
                <Disc className="w-4 h-4 text-purple-400" />
                <span>{translate(currentLang, 'musicConfigTitle')}</span>
              </h4>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-[10px] text-slate-300 block mb-1">{translate(currentLang, 'musicArtistLabel')}</label>
                  <input
                    type="text"
                    value={musicArtist}
                    onChange={(e) => setMusicArtist(e.target.value)}
                    placeholder={currentUser?.name || translate(currentLang, 'creatorLabel')}
                    className="w-full bg-neutral-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="text-[10px] text-slate-300 block mb-1">{translate(currentLang, 'musicAlbumLabel')}</label>
                  <input
                    type="text"
                    value={musicAlbum}
                    onChange={(e) => setMusicAlbum(e.target.value)}
                    placeholder={translate(currentLang, 'musicAlbumLabel')}
                    className="w-full bg-neutral-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              {/* Cover Art Selector */}
              <div className="space-y-3 pt-1">
                <div className="flex items-start gap-4">
                  <div
                    onClick={() => coverInputRef.current?.click()}
                    className="w-20 h-20 rounded-xl overflow-hidden border border-white/25 bg-black cursor-pointer hover:opacity-85 transition-opacity shrink-0 relative group"
                  >
                    <img
                      src={musicCoverUrl || '/logo.png'}
                      alt="Cover"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex items-center justify-center text-[10px] text-white font-bold text-center px-1">
                      {translate(currentLang, 'changeLabel')}
                    </div>
                  </div>

                  <div className="flex-1 text-xs space-y-2 min-w-0">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-slate-200 font-semibold">{translate(currentLang, 'musicCoverLabel')}</span>
                      <button
                        type="button"
                        onClick={() => coverInputRef.current?.click()}
                        disabled={isUploadingCover}
                        className="px-3 py-1.5 rounded-xl bg-purple-500/25 hover:bg-purple-500/40 text-purple-100 border border-purple-400/45 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-purple-300" />
                        <span>{isUploadingCover ? translate(currentLang, 'sendingImageShort') : translate(currentLang, 'chooseCoverDeviceBtn')}</span>
                      </button>
                    </div>

                    {/* Vinyl Color Pickers */}
                    <div className="flex items-center gap-2 pt-0.5">
                      <span className="text-[10px] text-slate-400">{translate(currentLang, 'vinylColorLabel')} :</span>
                      {['#f97316', '#06b6d4', '#a855f7', '#eab308', '#f43f5e', '#10b981'].map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setVinylColor(c)}
                          className={`w-5 h-5 rounded-full border-2 transition-transform cursor-pointer ${
                            vinylColor === c ? 'scale-125 border-white' : 'border-transparent'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>

                    <input
                      ref={coverInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                      onChange={handleCoverChange}
                      className="hidden"
                    />
                  </div>
                </div>
              </div>

              {/* Audio Playback Test Preview if local audio selected */}
              {audioBlobUrl && (
                <div className="pt-2">
                  <audio controls src={audioBlobUrl} className="w-full h-8" />
                </div>
              )}
            </div>
          )}

          {/* Film Specific Metadata fields */}
          {importType === 'film' && (
            <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-2xl space-y-3">
              <h4 className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                <Film className="w-3.5 h-3.5" />
                <span>{translate(currentLang, 'filmSheetTitle')}</span>
              </h4>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <label className="text-[10px] text-slate-300 block mb-0.5">{translate(currentLang, 'filmDirectorLabel')}</label>
                  <input
                    type="text"
                    value={filmDirector}
                    onChange={(e) => setFilmDirector(e.target.value)}
                    placeholder="Nolan, Denis Villeneuve"
                    className="w-full bg-neutral-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-300 block mb-0.5">{translate(currentLang, 'filmYearLabel')}</label>
                  <input
                    type="text"
                    value={filmYear}
                    onChange={(e) => setFilmYear(e.target.value)}
                    className="w-full bg-neutral-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-300 block mb-0.5">{translate(currentLang, 'filmFormatLabel')}</label>
                  <select
                    value={filmFormat}
                    onChange={(e) => setFilmFormat(e.target.value)}
                    className="w-full bg-neutral-900 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white"
                  >
                    <option value="Panavision 2.39:1">2.39:1 Panavision</option>
                    <option value="70mm IMAX 1.43:1">70mm IMAX</option>
                    <option value="Vertical 9:16">Vertical 9:16</option>
                  </select>
                </div>
              </div>

              {/* Duration > 20 min rule */}
              <div className="p-2.5 rounded-xl bg-amber-500/20 border border-amber-500/30 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-amber-200">{translate(currentLang, 'filmDurationLabel')} :</span>
                  <span className="font-mono font-bold text-amber-300">{filmDurationMinutes} min ({Math.floor(filmDurationMinutes / 60)}h {filmDurationMinutes % 60}m)</span>
                </div>
                <input
                  type="range"
                  min={21}
                  max={240}
                  value={filmDurationMinutes}
                  onChange={(e) => setFilmDurationMinutes(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
                <p className="text-[10px] text-amber-200/90 font-mono">
                  🎬 {translate(currentLang, 'optionFilmDesc')}
                </p>
              </div>
            </div>
          )}

          {/* Title & Tags */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">
                {translate(currentLang, 'importTitleLabel')}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={translate(currentLang, 'importTitleLabel')}
                className="w-full bg-white/10 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">
                {translate(currentLang, 'textPostTagsLabel')}
              </label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="MultiScroll Musique OST"
                className="w-full bg-white/10 border border-white/10 rounded-xl px-3 py-2 text-xs text-cyan-300 placeholder-slate-400 focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-300 block mb-1">
              {translate(currentLang, 'importCaptionLabel')}
            </label>
            <textarea
              rows={2}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder={translate(currentLang, 'importCaptionLabel')}
              className="w-full bg-white/10 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-cyan-400 resize-none"
            />
          </div>

          {/* Soundtrack Style if not custom audio */}
          {importType !== 'music' && (
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">
                {translate(currentLang, 'audioTrackLabel')}
              </label>
              <select
                value={audioChoice}
                onChange={(e) => setAudioChoice(e.target.value as any)}
                className="w-full bg-neutral-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
              >
                <option value="cyberpunk">⚡ Synthwave</option>
                <option value="cinematic">🎻 Symphonic Cinema</option>
                <option value="chiptune">👾 Chiptune 8-Bit</option>
                <option value="noir">🎷 Film Noir Jazz</option>
                <option value="ambient">🌌 Ambient Drone</option>
              </select>
            </div>
          )}

          {/* Visibility Selector */}
          <div>
            <label className="text-xs font-semibold text-slate-300 block mb-1.5">
              {translate(currentLang, 'postVisibilityLabel')}
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {(['public', 'private', 'friends', 'subscribers'] as VideoVisibility[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setVisibility(mode)}
                  className={`py-2 px-1.5 rounded-xl border text-center transition-all cursor-pointer ${
                    visibility === mode
                      ? 'bg-emerald-500/20 border-emerald-400 text-white font-bold'
                      : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  <span className="text-[11px] block font-medium">
                    {mode === 'public'
                      ? `🌐 ${translate(currentLang, 'visibilityPublic')}`
                      : mode === 'private'
                      ? `🔒 ${translate(currentLang, 'visibilityPrivate')}`
                      : mode === 'friends'
                      ? `👥 ${translate(currentLang, 'visibilityFriendsShort')}`
                      : `⭐ ${translate(currentLang, 'visibilitySubscribersShort')}`}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <PublishInteractionToggles
            allowComments={allowComments}
            onChangeAllowComments={setAllowComments}
            currentLang={currentLang}
          />

          {/* Submit CTA */}
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-slate-300 transition-colors"
            >
              {translate(currentLang, 'cancel')}
            </button>
            <button
              type="submit"
              disabled={
                (importType === 'photo'
                  ? !photoItems.some((p) => !p.uploading && p.uploadedUrl && !p.uploadedUrl.startsWith('blob:')) ||
                    photoItems.some((p) => p.uploading)
                  : !mediaUrl && !audioBlobUrl) ||
                isUploadingCover ||
                isCapturingThumb ||
                uploadProgress !== null
              }
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-500 via-indigo-600 to-cyan-500 hover:opacity-90 disabled:opacity-40 text-white text-xs font-bold shadow-lg shadow-purple-500/20 flex items-center gap-2 active:scale-95 transition-all cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>
                {uploadProgress !== null
                  ? translateVars(currentLang, 'sendingPctBtn', { pct: uploadProgress })
                  : isCapturingThumb
                  ? translate(currentLang, 'capturingThumbAiBtn')
                  : isUploadingCover
                  ? translate(currentLang, 'sendingCoverBtn')
                  : translate(currentLang, 'publishNowBtn')}
              </span>
            </button>
          </div>

        </form>

      </div>
    </div>
  );
};
