import React, { useState, useEffect, useRef } from 'react';
import {
  Camera,
  RefreshCw,
  X,
  Sparkles,
  Zap,
  ShieldAlert,
  Gamepad2,
  Box,
  Clapperboard,
  Video,
  Terminal,
  Circle,
  Square,
  Send,
  Download,
  AlertCircle,
  Music2
} from 'lucide-react';
import { CAMERA_FILTERS } from '../data/cameraFilters';
import { CameraFilter, MediaItem } from '../types/feed';
import { sound } from '../utils/audioEngine';
import { sanitizeAvatar } from '../utils/avatars';
import { UserAccount } from '../utils/storage';
import { SupportedLang, translate, translateVars } from '../utils/i18n';
import { AppliedAudioMeta } from './SoundPickerModal';
import { resolvePostTitle } from '../utils/postDefaults';
import { sanitizeInappropriateWords } from '../utils/accountValidation';
import { captureVideoStartFrame, isVideoMediaUrl } from '../utils/smartThumbnailEngine';

interface CameraStudioProps {
  isOpen: boolean;
  onClose: () => void;
  onPublishPost: (post: MediaItem) => Promise<boolean> | boolean | void;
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

export const CameraStudio: React.FC<CameraStudioProps> = ({
  isOpen,
  onClose,
  onPublishPost,
  currentUser,
  currentLang = 'fr',
  isGuest = false,
  onRequireAuth,
  onOpenDraftSoundPicker,
}) => {
  const [selectedAudio, setSelectedAudio] = useState<AppliedAudioMeta | null>(null);
  const [activeFilter, setActiveFilter] = useState<CameraFilter>(CAMERA_FILTERS[0]);

  const videoObjectUrlRef = useRef<string | null>(null);
  const revokeVideoBlobUrl = () => {
    if (videoObjectUrlRef.current) {
      try { URL.revokeObjectURL(videoObjectUrlRef.current); } catch {}
      videoObjectUrlRef.current = null;
    }
  };

  useEffect(() => {
    if (!isOpen) {
      setSelectedAudio(null);
      setPostTitle('');
      setPostCaption('');
      setCapturedMedia(null);
      revokeVideoBlobUrl();
      setPostVisibility('public');
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      revokeVideoBlobUrl();
    };
  }, []);
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('user');
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [isSimulationMode, setIsSimulationMode] = useState<boolean>(false);
  const [isWastedEffect, setIsWastedEffect] = useState<boolean>(false);

  // Capture & Recording states
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordDuration, setRecordDuration] = useState<number>(0);
  const [capturedMedia, setCapturedMedia] = useState<{
    type: 'photo' | 'video';
    url: string;
    posterUrl?: string;
    blob?: Blob;
  } | null>(null);

  // Post form states
  const [postTitle, setPostTitle] = useState<string>('');
  const [postCaption, setPostCaption] = useState<string>('');
  const [postCategory, setPostCategory] = useState<'games' | 'films' | 'camera'>('camera');
  const [postSound, setPostSound] = useState<'cyberpunk' | 'cinematic' | 'chiptune' | 'noir' | 'ambient'>('cinematic');
  const [postVisibility, setPostVisibility] = useState<'public' | 'private' | 'friends' | 'subscribers'>('public');
  const [shutterFlash, setShutterFlash] = useState<boolean>(false);
  const [postError, setPostError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const simulationImgRef = useRef<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const matrixAnimRef = useRef<number | null>(null);

  // Initialize or restart camera
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }

    startCamera();

    return () => {
      stopCamera();
    };
  }, [isOpen, cameraFacing, isSimulationMode]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (matrixAnimRef.current) {
      cancelAnimationFrame(matrixAnimRef.current);
      matrixAnimRef.current = null;
    }
  };

  const startCamera = async () => {
    stopCamera();
    if (isSimulationMode) {
      setHasPermission(true);
      setPermissionError(null);
      return;
    }

    try {
      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: cameraFacing,
          width: { ideal: 1080 },
          height: { ideal: 1920 },
        },
        audio: true,
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
      setHasPermission(true);
      setPermissionError(null);
    } catch (err: unknown) {
      console.warn('Camera access unavailable, fallback to interactive simulation:', err);
      setHasPermission(false);
      setPermissionError(translate(currentLang, 'camDeniedErr'));
      setIsSimulationMode(true);
    }
  };

  const toggleCameraFacing = () => {
    sound.playSFX('coin');
    setCameraFacing((prev) => (prev === 'user' ? 'environment' : 'user'));
  };

  // Matrix code rain animation loop on canvas
  useEffect(() => {
    if (!isOpen || activeFilter.overlayType !== 'matrix_code') return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = 360;
    canvas.height = 640;
    const characters = '0123456789ABCDEFｦｱｳｴｵｶｷｹｺｻｼｽｾｿﾀﾂﾃﾅﾆﾇﾈﾊﾋﾎﾏﾐﾑﾒﾓﾔﾕﾗﾘﾜ';
    const fontSize = 14;
    const columns = Math.floor(canvas.width / fontSize);
    const drops = Array(columns).fill(1);

    const drawMatrix = () => {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#00ff66';
      ctx.font = `${fontSize}px monospace`;

      for (let i = 0; i < drops.length; i++) {
        const text = characters.charAt(Math.floor(Math.random() * characters.length));
        ctx.fillText(text, i * fontSize, drops[i] * fontSize);

        if (drops[i] * fontSize > canvas.height && Math.random() > 0.975) {
          drops[i] = 0;
        }
        drops[i]++;
      }

      matrixAnimRef.current = requestAnimationFrame(drawMatrix);
    };

    drawMatrix();

    return () => {
      if (matrixAnimRef.current) cancelAnimationFrame(matrixAnimRef.current);
    };
  }, [isOpen, activeFilter]);

  // Capture Filtered Photo
  const handleCapturePhoto = () => {
    sound.playShutterSound();
    setShutterFlash(true);
    setTimeout(() => setShutterFlash(false), 350);

    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Draw video feed or simulation background with authentic human face
    if (videoRef.current && !isSimulationMode) {
      // Mirror if user facing
      if (cameraFacing === 'user') {
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    } else if (simulationImgRef.current) {
      try {
        ctx.drawImage(simulationImgRef.current, 0, 0, canvas.width, canvas.height);
      } catch {
        const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
        grad.addColorStop(0, '#0f172a');
        grad.addColorStop(0.5, '#1e1b4b');
        grad.addColorStop(1, '#020617');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
    } else {
      const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(0.5, '#1e1b4b');
      grad.addColorStop(1, '#020617');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    // Apply Filter Color & Style in Canvas
    if (activeFilter.overlayType === 'noir_grain') {
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        const avg = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const contrast = (avg - 128) * 1.4 + 128;
        d[i] = contrast;
        d[i + 1] = contrast;
        d[i + 2] = contrast;
      }
      ctx.putImageData(imgData, 0, 0);
      // Letterbox
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, canvas.width, 220);
      ctx.fillRect(0, canvas.height - 220, canvas.width, 220);
    }

    // Convert to Image URL & upload to /api/upload/raw for cross-device / Firestore persistence
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    setCapturedMedia({
      type: 'photo',
      url: dataUrl,
    });
    setPostCategory(activeFilter.category === 'special' ? 'camera' : activeFilter.category);
    canvas.toBlob(
      async (blob) => {
        if (!blob) return;
        try {
          const res = await fetch('/api/upload/raw', {
            method: 'POST',
            headers: {
              'Content-Type': 'image/jpeg',
              'x-filename': encodeURIComponent(`camera_${Date.now()}.jpg`),
              'x-upload-context': 'camera_photo',
            },
            body: blob,
          });
          const data = await res.json().catch(() => null);
          if (res.ok && data?.url) {
            setCapturedMedia((prev) =>
              prev && prev.type === 'photo' ? { ...prev, url: data.url } : prev
            );
          }
        } catch {
          // Keep local dataUrl fallback if offline
        }
      },
      'image/jpeg',
      0.92
    );
  };

  // Start Video Recording
  const handleStartRecording = () => {
    if (isRecording) return;
    sound.playSFX('headshot');
    recordedChunksRef.current = [];
    setIsRecording(true);
    setRecordDuration(0);

    recordTimerRef.current = window.setInterval(() => {
      setRecordDuration((prev) => {
        if (prev >= 60) {
          handleStopRecording();
          return 60;
        }
        return prev + 1;
      });
    }, 1000);

    if (streamRef.current && typeof MediaRecorder !== 'undefined') {
      try {
        const recorder = new MediaRecorder(streamRef.current, { mimeType: 'video/webm' });
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            recordedChunksRef.current.push(e.data);
          }
        };
        recorder.onstop = () => {
          const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
          revokeVideoBlobUrl();
          const videoUrl = URL.createObjectURL(blob);
          videoObjectUrlRef.current = videoUrl;
          setCapturedMedia({
            type: 'video',
            url: videoUrl,
            blob,
          });
          setPostCategory(activeFilter.category === 'special' ? 'camera' : activeFilter.category);
          fetch('/api/upload/raw', {
            method: 'POST',
            headers: {
              'Content-Type': 'video/webm',
              'x-filename': encodeURIComponent(`camera_${Date.now()}.webm`),
              'x-upload-context': 'camera_video',
            },
            body: blob,
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((data) => {
              if (data?.url) {
                setCapturedMedia((prev) => {
                  if (prev && prev.type === 'video' && prev.url === videoUrl) {
                    revokeVideoBlobUrl();
                    return { ...prev, url: data.url };
                  }
                  return prev;
                });
                void captureVideoStartFrame(data.url, { upload: true }).then((thumb) => {
                  if (thumb?.url) {
                    setCapturedMedia((prev) =>
                      prev && prev.type === 'video' && prev.url === data.url
                        ? { ...prev, posterUrl: thumb.url }
                        : prev
                    );
                  }
                });
              }
            })
            .catch(() => {});
        };
        recorder.start();
        mediaRecorderRef.current = recorder;
      } catch (err) {
        console.warn('MediaRecorder error:', err);
      }
    }
  };

  // Stop Video Recording
  const handleStopRecording = () => {
    if (!isRecording) return;
    setIsRecording(false);
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    sound.playSFX('levelup');

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      // No active webcam recorder (simulation mode): capture filtered snapshot cleanly instead of fake stock video
      handleCapturePhoto();
    }
  };

  // Submit Post to Feed
  const handleSubmitPost = async () => {
    if (isGuest || !currentUser?.isLoggedIn || currentUser?.provider === 'guest') {
      onRequireAuth?.();
      return;
    }
    if (!capturedMedia) return;
    if (capturedMedia.url.startsWith('blob:')) {
      setPostError(translate(currentLang, 'camUploadingWaitErr'));
      return;
    }

    const titleMod = sanitizeInappropriateWords(postTitle);
    const captionMod = sanitizeInappropriateWords(postCaption);
    if (titleMod.blockedDangerous || captionMod.blockedDangerous) {
      setPostError(titleMod.reason || captionMod.reason || translate(currentLang, 'errDangerousContentBlocked'));
      sound.playSFX('laser');
      return;
    }
    setPostError(null);
    sound.playSFX('coin');

    const authorName = currentUser?.name || translate(currentLang, 'creatorLabel');
    const cleanTitle = resolvePostTitle(titleMod.sanitized, currentLang);
    const cleanCaption = captionMod.sanitized.replace(/#+/g, '').replace(/\s{2,}/g, ' ').trim();

    const visibilityTag =
      postVisibility === 'public'
        ? 'Public'
        : postVisibility === 'private'
        ? 'Privé'
        : postVisibility === 'friends'
        ? 'AmisSeulement'
        : 'AbonnésSeulement';

    let resolvedPosterUrl = capturedMedia.posterUrl;
    if (capturedMedia.type === 'video' && (!resolvedPosterUrl || isVideoMediaUrl(resolvedPosterUrl))) {
      const capturedStart = await captureVideoStartFrame(capturedMedia.url, { upload: true });
      resolvedPosterUrl = capturedStart?.url || undefined;
    }

    const newMediaItem: MediaItem = {
      id: `user_post_${Date.now()}`,
      type: capturedMedia.type,
      category: postCategory,
      title: cleanTitle,
      caption: cleanCaption,
      tags: [
        activeFilter.name.replace(/\s+/g, ''),
        postCategory === 'games' ? 'JeuxVideo' : postCategory === 'films' ? 'Cinema' : 'CameraFX',
        'FiltreStudio',
        visibilityTag,
      ],
      visibility: postVisibility,
      author: {
        name: authorName,
        username: currentUser?.username || 'creator',
        avatar: sanitizeAvatar(currentUser?.avatar, currentUser?.provider),
        verified: true,
      },
      mediaUrl: capturedMedia.url,
      posterUrl: capturedMedia.type === 'video' ? resolvedPosterUrl : capturedMedia.url,
      duration: 15,
      audio: selectedAudio?.audio || {
        id: `user_sound_${Date.now()}`,
        title: cleanTitle,
        artist: authorName,
        soundType: postSound,
      },
      ...(selectedAudio?.audioUrl ? { audioUrl: selectedAudio.audioUrl } : {}),
      likes: 0,
      commentsCount: 0,
      bookmarksCount: 0,
      sharesCount: 0,
      userLiked: false,
      userBookmarked: false,
      comments: [],
      createdAt: new Date().toISOString(),
      filterApplied: activeFilter.name,
      gameOrFilmMeta: {
        gameName: postCategory === 'games' && titleMod.sanitized.trim() ? titleMod.sanitized.trim() : undefined,
        filmTitle: postCategory === 'films' && titleMod.sanitized.trim() ? titleMod.sanitized.trim() : undefined,
        platformOrFormat: 'Caméra Studio HD',
      },
    };

    const ok = await onPublishPost(newMediaItem);
    if (ok !== false) {
      setCapturedMedia(null);
      setPostTitle('');
      setPostCaption('');
      setSelectedAudio(null);
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black flex items-center justify-center select-none overflow-hidden">
      
      {/* Shutter flash animation */}
      {shutterFlash && (
        <div className="absolute inset-0 bg-white z-50 pointer-events-none shutter-flash" />
      )}

      {/* Main Studio Viewport (9:16 vertical ratio) */}
      <div className="relative w-full max-w-[430px] h-full max-h-[890px] aspect-[9/16] bg-neutral-950 flex flex-col justify-between overflow-hidden shadow-2xl border md:border-white/10 md:rounded-3xl">
        
        {/* Camera Feed or Live Simulation Canvas */}
        <div className="absolute inset-0 w-full h-full bg-black overflow-hidden">
          {!isSimulationMode ? (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover transition-all duration-300 ${
                cameraFacing === 'user' ? 'scale-x-[-1]' : ''
              } ${
                activeFilter.overlayType === 'noir_grain' ? 'grayscale contrast-150 brightness-95' :
                activeFilter.overlayType === 'cinema_portra' ? 'sepia-25 saturate-125 contrast-110' :
                activeFilter.overlayType === 'gameboy_pixel' ? 'sepia hue-rotate-[65deg] saturate-200 contrast-150' :
                activeFilter.overlayType === 'hud_cyber' ? 'saturate-150 contrast-125 hue-rotate-15' :
                ''
              }`}
            />
          ) : (
            /* Interactive Studio Backdrop when hardware camera is unavailable */
            <div className="w-full h-full relative flex items-center justify-center bg-gradient-to-br from-slate-900 via-indigo-950 to-black">
              <div
                className={`w-full h-full bg-[radial-gradient(circle_at_50%_40%,rgba(56,189,248,0.22),rgba(15,23,42,0.92)_65%,rgba(2,6,23,1)_100%)] ${
                  activeFilter.overlayType === 'noir_grain' ? 'grayscale contrast-150' :
                  activeFilter.overlayType === 'gameboy_pixel' ? 'sepia hue-rotate-[65deg] contrast-200' :
                  activeFilter.overlayType === 'vhs_glitch' ? 'sepia-25 saturate-150 contrast-125' :
                  activeFilter.overlayType === 'cinema_portra' ? 'sepia-25 saturate-125 contrast-110' :
                  activeFilter.overlayType === 'hud_cyber' ? 'saturate-150 contrast-125 hue-rotate-15' : ''
                }`}
              />
              <div className="absolute top-14 left-4 right-4 bg-black/80 backdrop-blur-md p-2 rounded-xl border border-white/10 text-xs text-amber-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
                <span>{translate(currentLang, 'camSimActiveDesc')}</span>
              </div>
            </div>
          )}

          {/* Canvas for Matrix filter overlay */}
          {activeFilter.overlayType === 'matrix_code' && (
            <canvas
              ref={canvasRef}
              className="absolute inset-0 w-full h-full pointer-events-none mix-blend-screen opacity-70"
            />
          )}

          {/* FILTER OVERLAY: Holo HUD */}
          {activeFilter.overlayType === 'hud_cyber' && (
            <div className="absolute inset-0 pointer-events-none scanlines-overlay">
              {/* Corner targeting reticles */}
              <div className="absolute top-16 left-6 w-8 h-8 border-t-2 border-l-2 border-cyan-400" />
              <div className="absolute top-16 right-6 w-8 h-8 border-t-2 border-r-2 border-cyan-400" />
              <div className="absolute bottom-24 left-6 w-8 h-8 border-b-2 border-l-2 border-cyan-400" />
              <div className="absolute bottom-24 right-6 w-8 h-8 border-b-2 border-r-2 border-cyan-400" />
              {/* Center reticle */}
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-24 border border-cyan-400/50 rounded-full flex items-center justify-center">
                <div className="w-12 h-0.5 bg-cyan-400/60" />
                <div className="h-12 w-0.5 bg-cyan-400/60 absolute" />
              </div>
              <div className="absolute top-20 right-6 text-right font-mono text-[10px] text-cyan-300 bg-black/60 px-2 py-1 rounded border border-cyan-500/30">
                <div>HOLOGRAPHIC VISION 2.4</div>
                <div className="text-rose-400 font-bold">TARGET LOCK: 98%</div>
              </div>
            </div>
          )}

          {/* FILTER OVERLAY: GTA Wanted Stars */}
          {activeFilter.overlayType === 'hud_wanted' && (
            <div className="absolute inset-0 pointer-events-none">
              {/* Wanted Stars in top right */}
              <div className="absolute top-16 right-6 flex items-center gap-1 drop-shadow-lg">
                {[1, 2, 3, 4, 5].map((star) => (
                  <span
                    key={star}
                    className="text-2xl text-amber-400 animate-pulse drop-shadow-[0_0_8px_rgba(251,191,36,0.8)]"
                  >
                    ★
                  </span>
                ))}
              </div>
              {/* Radar mini-map in bottom left */}
              <div className="absolute bottom-28 left-6 w-20 h-20 rounded-full border-2 border-slate-400/60 bg-black/70 backdrop-blur-sm overflow-hidden flex items-center justify-center">
                <div className="w-1.5 h-1.5 bg-cyan-400 rounded-full" />
                <div className="absolute top-3 right-5 w-2 h-2 bg-rose-500 rounded-full animate-ping" />
              </div>
              {/* Dramatic arcade overlay trigger */}
              {isWastedEffect && (
                <div className="absolute inset-0 bg-red-950/60 backdrop-grayscale flex items-center justify-center">
                  <h1 className="text-4xl sm:text-5xl font-black text-rose-500 tracking-wider drop-shadow-[0_5px_15px_rgba(0,0,0,0.9)] animate-bounce font-display text-center px-4">
                    {translate(currentLang, 'camGameOverBanner')}
                  </h1>
                </div>
              )}
            </div>
          )}

          {/* FILTER OVERLAY: Minecraft Adventure */}
          {activeFilter.overlayType === 'hud_minecraft' && (
            <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-6">
              <div className="mt-14 flex items-center gap-1">
                {[...Array(10)].map((_, i) => (
                  <span key={i} className="text-rose-500 text-sm filter drop-shadow">❤️</span>
                ))}
              </div>
              {/* Bottom Hotbar with Diamond Sword */}
              <div className="mb-20 mx-auto bg-stone-900/90 border-2 border-stone-600 rounded-lg p-1.5 flex items-center gap-2 shadow-2xl">
                <div className="w-9 h-9 bg-stone-800 border border-amber-400 rounded flex items-center justify-center text-lg">
                  🗡️
                </div>
                <div className="w-9 h-9 bg-stone-800/60 border border-stone-700 rounded flex items-center justify-center text-lg">
                  🛡️
                </div>
                <div className="w-9 h-9 bg-stone-800/60 border border-stone-700 rounded flex items-center justify-center text-lg">
                  🥩
                </div>
                <div className="w-9 h-9 bg-stone-800/60 border border-stone-700 rounded flex items-center justify-center text-lg">
                  🏹
                </div>
              </div>
            </div>
          )}

          {/* FILTER OVERLAY: Film Noir 1947 (Cinemascope bars & grain) */}
          {activeFilter.overlayType === 'noir_grain' && (
            <div className="absolute inset-0 pointer-events-none film-grain-overlay">
              <div className="h-[12%] bg-black w-full" />
              <div className="absolute inset-0 vignette-heavy" />
              <div className="absolute bottom-0 h-[12%] bg-black w-full" />
            </div>
          )}

          {/* FILTER OVERLAY: Kodak Portra 400 (Warm date stamp) */}
          {activeFilter.overlayType === 'cinema_portra' && (
            <div className="absolute inset-0 pointer-events-none">
              <div className="absolute bottom-24 right-6 font-mono text-amber-500 text-xs font-bold tracking-widest drop-shadow-[0_0_6px_rgba(245,158,11,0.8)]">
                '26 10 27 16:42
              </div>
            </div>
          )}

          {/* FILTER OVERLAY: VHS 1994 Camcorder */}
          {activeFilter.overlayType === 'vhs_glitch' && (
            <div className="absolute inset-0 pointer-events-none scanlines-overlay">
              <div className="absolute top-16 left-6 font-mono text-sm font-bold text-white flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-rose-500 animate-pulse" />
                <span>REC</span>
              </div>
              <div className="absolute top-16 right-6 font-mono text-xs text-white">
                SP · 0:14:26
              </div>
              <div className="absolute bottom-24 left-6 font-mono text-xs text-emerald-400 font-bold">
                AUTO FOCUS [OK]
              </div>
            </div>
          )}

          {/* Dark gradient for top & bottom controls */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/60 pointer-events-none" />
        </div>

        {/* Top Studio Bar */}
        <div className="relative z-20 pt-4 px-4 flex items-center justify-between text-white">
          <button
            onClick={onClose}
            aria-label={translate(currentLang, 'close')}
            className="w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 backdrop-blur-md flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Recording Timer Badge */}
          {isRecording ? (
            <div className="flex items-center gap-2 bg-rose-600/90 px-3 py-1 rounded-full text-xs font-bold tracking-wider animate-pulse shadow-lg">
              <span className="w-2 h-2 rounded-full bg-white" />
              <span>00:{recordDuration.toString().padStart(2, '0')}</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/60 backdrop-blur-md text-xs font-medium text-slate-300 border border-white/10">
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              <span>{translate(currentLang, 'cameraFilterLabel')} : {activeFilter.name}</span>
            </div>
          )}

          <div className="flex items-center gap-1.5">
            {onOpenDraftSoundPicker && (
              <button
                type="button"
                onClick={() => {
                  sound.playSFX('coin');
                  onOpenDraftSoundPicker(
                    postTitle.trim() || translateVars(currentLang, 'camDraftTitlePrefix', { filter: activeFilter.name }),
                    selectedAudio,
                    (audio) => setSelectedAudio(audio)
                  );
                }}
                title={translate(currentLang, 'soundPickerBtnTitle')}
                className="h-9 px-3 rounded-full bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-black font-extrabold text-[11px] flex items-center gap-1.5 shadow-md shadow-orange-500/25 border border-orange-300/60 cursor-pointer transition-all active:scale-95 max-w-[130px]"
              >
                <Music2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{selectedAudio?.audio?.title ? `🎵 ${selectedAudio.audio.title}` : translate(currentLang, 'soundsShortBtn')}</span>
              </button>
            )}
            {/* Flip Camera Button */}
            <button
              onClick={toggleCameraFacing}
              aria-label={translate(currentLang, 'switchCameraTitle')}
              className="w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 backdrop-blur-md flex items-center justify-center transition-transform active:scale-90 cursor-pointer"
            >
              <RefreshCw className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Bottom Studio Controls */}
        <div className="relative z-20 pb-6 px-4 flex flex-col gap-4">
          
          {/* Quick effect triggers (e.g. WASTED for GTA) */}
          {activeFilter.overlayType === 'hud_wanted' && (
            <div className="flex justify-center">
              <button
                onClick={() => {
                  sound.playSFX('wasted');
                  setIsWastedEffect(true);
                  setTimeout(() => setIsWastedEffect(false), 2400);
                }}
                className="px-4 py-1.5 bg-rose-600/90 hover:bg-rose-500 rounded-full text-xs font-bold text-white shadow-lg shadow-rose-600/40 uppercase tracking-wider active:scale-95 transition-all"
              >
                <span>{translate(currentLang, 'triggerWastedBtn')}</span>
              </button>
            </div>
          )}

          {/* Horizontal Filters Carousel */}
          <div className="w-full overflow-x-auto no-scrollbar flex items-center gap-3 py-1 px-1">
            {CAMERA_FILTERS.map((filter) => {
              const isSelected = filter.id === activeFilter.id;
              return (
                <button
                  key={filter.id}
                  onClick={() => {
                    setActiveFilter(filter);
                    sound.playSFX('coin');
                  }}
                  className={`min-h-[44px] flex flex-col items-center gap-1 shrink-0 px-3 py-1.5 rounded-2xl transition-all ${
                    isSelected
                      ? 'bg-white/25 border-2 border-cyan-400 scale-105 shadow-lg shadow-cyan-500/20'
                      : 'bg-black/50 border border-white/10 hover:bg-black/70 opacity-80'
                  }`}
                >
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center text-white"
                    style={{ backgroundColor: filter.color }}
                  >
                    {filter.category === 'games' && <Gamepad2 className="w-4 h-4" />}
                    {filter.category === 'films' && <Clapperboard className="w-4 h-4" />}
                    {filter.category === 'special' && <Sparkles className="w-4 h-4" />}
                  </div>
                  <span className="text-[10px] font-semibold text-white whitespace-nowrap">
                    {filter.name}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Capture Actions Bar */}
          <div className="flex items-center justify-around pt-2">
            
            {/* Take Photo Button */}
            <button
              onClick={handleCapturePhoto}
              disabled={isRecording}
              className="flex flex-col items-center gap-1 text-slate-300 hover:text-white disabled:opacity-30 min-h-[44px]"
            >
              <div className="w-12 h-12 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 flex items-center justify-center active:scale-90 transition-transform">
                <Camera className="w-6 h-6 text-white" />
              </div>
              <span className="text-[11px] font-medium">{translate(currentLang, 'cameraSnapshotBtn')}</span>
            </button>

            {/* Central Big Shutter / Video Record Button */}
            {!isRecording ? (
              <button
                onClick={handleStartRecording}
                aria-label={translate(currentLang, 'cameraStudioTitle')}
                className="w-20 h-20 rounded-full border-4 border-white flex items-center justify-center p-1.5 shadow-2xl active:scale-95 transition-transform"
              >
                <div className="w-full h-full rounded-full bg-rose-600 hover:bg-rose-500 transition-colors shadow-inner" />
              </button>
            ) : (
              <button
                onClick={handleStopRecording}
                aria-label={translate(currentLang, 'stopCameraBtn')}
                className="w-20 h-20 rounded-full border-4 border-rose-500 flex items-center justify-center p-1.5 shadow-2xl active:scale-95 transition-transform"
              >
                <div className="w-8 h-8 rounded-md bg-white animate-pulse" />
              </button>
            )}

            {/* Switch Simulation / Real camera mode */}
            <button
              onClick={() => {
                setIsSimulationMode(!isSimulationMode);
                sound.playSFX('laser');
              }}
              className="flex flex-col items-center gap-1 text-slate-300 hover:text-white min-h-[44px]"
            >
              <div className="w-12 h-12 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 flex items-center justify-center active:scale-90 transition-transform">
                <Sparkles className="w-5 h-5 text-cyan-400" />
              </div>
              <span className="text-[11px] font-medium">
                {isSimulationMode ? translate(currentLang, 'sampleFaceLabel') : translate(currentLang, 'webcamLabel')}
              </span>
            </button>

          </div>

        </div>

        {/* Modal: Preview & Publish to CineGame Tok Feed */}
        {capturedMedia && (
          <div className="absolute inset-0 z-40 bg-black/95 backdrop-blur-xl p-6 flex flex-col justify-between overflow-y-auto text-left">
            <div>
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-cyan-400" />
                  <span>{translate(currentLang, 'publishCaptureBtn')}</span>
                </h3>
                <button
                  onClick={() => setCapturedMedia(null)}
                  aria-label={translate(currentLang, 'close')}
                  className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20"
                >
                  ✕
                </button>
              </div>

              {/* Preview Thumbnail */}
              <div className="mt-4 relative w-36 h-56 mx-auto rounded-2xl overflow-hidden border-2 border-cyan-400 shadow-xl">
                {capturedMedia.type === 'video' ? (
                  <video
                    src={capturedMedia.url}
                    autoPlay
                    loop
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={capturedMedia.url}
                    alt="Captured preview"
                    className="w-full h-full object-cover"
                  />
                )}
                <div className="absolute bottom-2 left-2 bg-black/60 px-2 py-0.5 rounded text-[10px] text-cyan-300 font-medium">
                  {activeFilter.name}
                </div>
              </div>

              {/* Title & Caption inputs */}
              <div className="mt-4 space-y-3">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    {translate(currentLang, 'importTitleLabel')}
                  </label>
                  <input
                    type="text"
                    value={postTitle}
                    onChange={(e) => setPostTitle(e.target.value)}
                    placeholder={translate(currentLang, 'postTitlePlaceholder')}
                    className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    {translate(currentLang, 'importCaptionLabel')}
                  </label>
                  <textarea
                    rows={2}
                    value={postCaption}
                    onChange={(e) => setPostCaption(e.target.value)}
                    placeholder={translate(currentLang, 'importCaptionLabel')}
                    className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-cyan-400 resize-none"
                  />
                </div>

                {/* Category selector */}
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    {translate(currentLang, 'categoriesTitle')}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setPostCategory('games')}
                      className={`py-1.5 px-2 rounded-xl text-xs font-medium border transition-colors ${
                        postCategory === 'games'
                          ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400'
                          : 'bg-white/5 text-slate-400 border-white/10'
                      }`}
                    >
                      🎮 {translate(currentLang, 'tabGames')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPostCategory('films')}
                      className={`py-1.5 px-2 rounded-xl text-xs font-medium border transition-colors ${
                        postCategory === 'films'
                          ? 'bg-amber-500/20 text-amber-300 border-amber-400'
                          : 'bg-white/5 text-slate-400 border-white/10'
                      }`}
                    >
                      🎬 {translate(currentLang, 'tabFilms')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPostCategory('camera')}
                      className={`py-1.5 px-2 rounded-xl text-xs font-medium border transition-colors ${
                        postCategory === 'camera'
                          ? 'bg-rose-500/20 text-rose-300 border-rose-400'
                          : 'bg-white/5 text-slate-400 border-white/10'
                      }`}
                    >
                      📸 {translate(currentLang, 'tabCamera')}
                    </button>
                  </div>
                </div>

                {/* Soundtrack selector */}
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    {translate(currentLang, 'audioTrackLabel')}
                  </label>
                  <select
                    value={postSound}
                    onChange={(e) => setPostSound(e.target.value as any)}
                    className="w-full bg-neutral-900 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value="cyberpunk">{translate(currentLang, 'camTrackCyberOpt')}</option>
                    <option value="cinematic">{translate(currentLang, 'camTrackCineOpt')}</option>
                    <option value="chiptune">{translate(currentLang, 'camTrackChipOpt')}</option>
                    <option value="noir">{translate(currentLang, 'camTrackNoirOpt')}</option>
                    <option value="ambient">{translate(currentLang, 'camTrackAmbientOpt')}</option>
                  </select>
                </div>

                {/* Visibility selector */}
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    {translate(currentLang, 'camVisibilityLabel')}
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['public', 'private', 'friends', 'subscribers'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setPostVisibility(mode)}
                        className={`py-1.5 px-1 rounded-xl text-[11px] font-medium border transition-colors cursor-pointer ${
                          postVisibility === mode
                            ? 'bg-emerald-500/20 text-white border-emerald-400 font-bold'
                            : 'bg-white/5 text-slate-400 border-white/10 hover:text-white'
                        }`}
                      >
                        {mode === 'public'
                          ? `🌐 ${translate(currentLang, 'visibilityPublic')}`
                          : mode === 'private'
                          ? `🔒 ${translate(currentLang, 'visibilityPrivate')}`
                          : mode === 'friends'
                          ? `👥 ${translate(currentLang, 'visibilityFriendsShort')}`
                          : `⭐ ${translate(currentLang, 'visibilitySubscribersShort')}`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {postError && (
              <div className="mt-3 p-2.5 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 text-xs font-semibold">
                {postError}
              </div>
            )}

            {/* Submit CTA */}
            <div className="pt-4 flex gap-3">
              <button
                type="button"
                onClick={() => setCapturedMedia(null)}
                className="w-1/3 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 text-xs font-semibold text-center transition-colors"
              >
                {translate(currentLang, 'retakePhoto')}
              </button>
              <button
                type="button"
                onClick={handleSubmitPost}
                className="w-2/3 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white text-xs font-bold text-center shadow-lg shadow-cyan-500/30 flex items-center justify-center gap-2 active:scale-95 transition-all"
              >
                <Send className="w-4 h-4" />
                <span>{translate(currentLang, 'publishNowBtn')}</span>
              </button>
            </div>
          </div>
        )}

      </div>

    </div>
  );
};
