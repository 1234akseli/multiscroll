import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Radio,
  Camera,
  CameraOff,
  Mic,
  MicOff,
  Monitor,
  Image as ImageIcon,
  Users,
  Heart,
  Send,
  Lock,
  Tv,
  Music2,
  ShieldAlert,
} from 'lucide-react';
import { UserAccount, storage } from '../utils/storage';
import { sound } from '../utils/audioEngine';
import { SupportedLang, translate, translateVars } from '../utils/i18n';
import { AutoTranslatedText } from './AutoTranslatedText';
import { MediaItem } from '../types/feed';
import { GUEST_AVATAR } from '../utils/avatars';
import { setLiveStream, stopLiveStream as stopLiveStreamBus } from '../utils/liveStreamBus';
import { AppliedAudioMeta } from './SoundPickerModal';
import { resolvePostTitle } from '../utils/postDefaults';
import { checkClientRateLimit, sanitizeInappropriateWords } from '../utils/accountValidation';
import { realtimeClient } from '../utils/realtimeClient';
import { uploadMediaWithResume } from '../utils/resumableUploadClient';

interface LiveStreamModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser?: UserAccount;
  currentLang?: SupportedLang;
  isGuest?: boolean;
  onRequireAuth?: () => void;
  onPublishLiveToFeed?: (post: MediaItem, stream: MediaStream | null) => void;
  onEndLiveInFeed?: (postId: string) => void;
  onOpenDraftSoundPicker?: (
    draftTitle: string,
    currentAudio: AppliedAudioMeta | null,
    onSelect: (audio: AppliedAudioMeta) => void
  ) => void;
}

interface LiveChatMessage {
  id: string;
  user: string;
  text: string;
  badge?: string;
  isAI?: boolean;
}

export type BroadcastMode = 'face' | 'screen' | 'image';

export const LiveStreamModal: React.FC<LiveStreamModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  currentLang = 'fr',
  isGuest = false,
  onRequireAuth,
  onPublishLiveToFeed,
  onEndLiveInFeed,
  onOpenDraftSoundPicker,
}) => {
  const [selectedAudio, setSelectedAudio] = useState<AppliedAudioMeta | null>(null);
  const [isLiveActive, setIsLiveActive] = useState<boolean>(false);
  const [activeLivePostId, setActiveLivePostId] = useState<string | null>(null);
  const [liveTitle, setLiveTitle] = useState<string>('');
  const [broadcastMode, setBroadcastMode] = useState<BroadcastMode>('face');
  const [isMicMuted, setIsMicMuted] = useState<boolean>(false);
  const [isCameraOff, setIsCameraOff] = useState<boolean>(false);
  const [activeFilter] = useState<string>('normal');
  const [streamSeconds, setStreamSeconds] = useState<number>(0);
  const [viewerCount, setViewerCount] = useState<number>(1);
  const [chatInput, setChatInput] = useState<string>('');
  const [liveModerationError, setLiveModerationError] = useState<string | null>(null);
  const [hearts, setHearts] = useState<{ id: number; x: number; y: number; color: string }[]>([]);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const activeAccount = currentUser || storage.getUserAccount();
  const currentUsername = activeAccount?.username || 'creator';
  const [followersCount, setFollowersCount] = useState<number>(() => {
    return storage.getFollowerCount(currentUsername, activeAccount?.followersCount || 0);
  });

  useEffect(() => {
    const handleSync = () => {
      setFollowersCount(storage.getFollowerCount(currentUsername, activeAccount?.followersCount || 0));
    };
    window.addEventListener('multiscroll_followers_updated', handleSync);
    return () => window.removeEventListener('multiscroll_followers_updated', handleSync);
  }, [currentUsername, activeAccount?.followersCount]);

  // Strict 10,000 followers gate (zero subscription bypass)
  const isLiveUnlocked = !isGuest && followersCount >= 10000;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);
  const keepStreamAliveInScrollRef = useRef<boolean>(false);

  const liveImageFileRef = useRef<HTMLInputElement | null>(null);
  const [selectedLiveImage, setSelectedLiveImage] = useState<string>('/logo.png');
  const [isUploadingLiveImage, setIsUploadingLiveImage] = useState<boolean>(false);

  const [messages, setMessages] = useState<LiveChatMessage[]>([]);

  const stopLiveStream = (notifyFeed = true) => {
    keepStreamAliveInScrollRef.current = false;
    if (activeLivePostId) {
      stopLiveStreamBus(activeLivePostId);
      if (notifyFeed) onEndLiveInFeed?.(activeLivePostId);
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setActiveLivePostId(null);
    setIsLiveActive(false);
  };

  const switchModeToFace = async (): Promise<MediaStream | null> => {
    setBroadcastMode('face');
    sound.playSFX('laser');
    setCameraError(null);
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: !isMicMuted,
      });
      streamRef.current = stream;
      if (activeLivePostId) {
        setLiveStream(activeLivePostId, stream);
      }
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
      return stream;
    } catch (err) {
      console.warn('Erreur caméra face:', err);
      setCameraError(translate(currentLang, 'camDeniedErr'));
      return null;
    }
  };

  const switchModeToScreen = async (): Promise<MediaStream | null> => {
    setBroadcastMode('screen');
    sound.playSFX('laser');
    setCameraError(null);
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
      streamRef.current = displayStream;
      if (activeLivePostId) {
        setLiveStream(activeLivePostId, displayStream);
      }
      if (videoRef.current) {
        videoRef.current.srcObject = displayStream;
        videoRef.current.play().catch(() => {});
      }
      displayStream.getVideoTracks()[0].onended = () => {
        if (!isMountedRef.current) return;
        if (!isOpenRef.current && !keepStreamAliveInScrollRef.current) return;
        switchModeToFace();
      };
      return displayStream;
    } catch (err) {
      console.warn('Erreur partage écran:', err);
      setCameraError(translate(currentLang, 'liveScreenCancelErr'));
      setBroadcastMode('face');
      return null;
    }
  };

  const switchModeToImage = (imgUrl: string) => {
    setBroadcastMode('image');
    sound.playSFX('laser');
    setSelectedLiveImage(imgUrl);
    if (streamRef.current) {
      streamRef.current.getVideoTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (activeLivePostId) {
      setLiveStream(activeLivePostId, null);
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  // Start a genuine Live broadcast AND publish it directly into the Scroll feed
  const startLiveStream = async () => {
    if (!isLiveUnlocked) return;
    let maskedLiveTitle = liveTitle.trim();
    if (maskedLiveTitle) {
      const titleCheck = sanitizeInappropriateWords(maskedLiveTitle);
      if (titleCheck.blockedDangerous) {
        sound.playSFX('laser');
        setLiveModerationError(
          titleCheck.reason || translate(currentLang, 'errDangerousContentBlocked')
        );
        return;
      }
      maskedLiveTitle = titleCheck.sanitized;
    }
    setLiveModerationError(null);
    sound.playSFX('levelup');
    const initialViewers = 1;
    setViewerCount(initialViewers);
    setStreamSeconds(0);
    setIsLiveActive(true);

    let acquiredStream: MediaStream | null = null;
    if (broadcastMode === 'face') {
      acquiredStream = await switchModeToFace();
    } else if (broadcastMode === 'screen') {
      acquiredStream = await switchModeToScreen();
    }

    const postId = `live_${Date.now()}`;
    setActiveLivePostId(postId);
    if (acquiredStream) {
      setLiveStream(postId, acquiredStream);
    }

    const creatorAccount = currentUser || storage.getUserAccount();
    const authorName =
      creatorAccount?.name && creatorAccount.name !== 'Invité'
        ? creatorAccount.name
        : translate(currentLang, 'creatorLabel');
    const cleanTitle = resolvePostTitle(maskedLiveTitle, currentLang);

    const liveFeedPost: MediaItem = {
      id: postId,
      type: broadcastMode === 'image' ? 'photo' : 'video',
      category: 'camera',
      isLive: true,
      liveMeta: {
        broadcastMode,
        viewers: initialViewers,
        liveImageUrl: selectedLiveImage,
        status: 'live',
        startedAt: new Date().toISOString(),
        messages: messages.slice(-6),
      },
      title: cleanTitle,
      caption: '',
      tags: ['Live', 'EnDirect', 'MultiScroll'],
      visibility: 'public',
      author: {
        name: authorName,
        username: creatorAccount?.username || 'creator',
        avatar: creatorAccount?.avatar || GUEST_AVATAR,
        verified: true,
        followersCount,
      },
      mediaUrl: selectedLiveImage,
      posterUrl: selectedLiveImage,
      audio: selectedAudio?.audio || {
        id: 'snd_live',
        title: cleanTitle,
        artist: authorName,
        soundType: 'ambient',
      },
      ...(selectedAudio?.audioUrl ? { audioUrl: selectedAudio.audioUrl } : {}),
      likes: 0,
      commentsCount: 0,
      bookmarksCount: 0,
      sharesCount: 0,
      views: initialViewers,
      userLiked: false,
      userBookmarked: false,
      comments: [],
      createdAt: new Date().toISOString(),
    };

    keepStreamAliveInScrollRef.current = true;
    onPublishLiveToFeed?.(liveFeedPost, acquiredStream);
  };

  const isMountedRef = useRef<boolean>(true);
  const isOpenRef = useRef<boolean>(isOpen);
  isOpenRef.current = isOpen;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isOpen && !keepStreamAliveInScrollRef.current) {
      stopLiveStream(false);
      setCameraError(null);
      setLiveModerationError(null);
      setLiveTitle('');
      setSelectedAudio(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isLiveActive) return;
    const timer = setInterval(() => {
      setStreamSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isLiveActive]);

  useEffect(() => {
    if (!isLiveActive || !activeLivePostId) return;
    const room = `live:${activeLivePostId}`;
    realtimeClient.joinRoom(room);

    const offViewers = realtimeClient.on('live:viewers', (data) => {
      if (data?.postId === activeLivePostId && typeof data.viewers === 'number') {
        setViewerCount(Math.max(1, data.viewers));
      }
    });
    const offChat = realtimeClient.on('live:chat', (data) => {
      if (data?.postId === activeLivePostId && data.message) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === data.message.id)) return prev;
          return [...prev.slice(-24), data.message];
        });
      }
    });
    const offHeart = realtimeClient.on('live:heart', (data) => {
      if (data?.postId === activeLivePostId) {
        triggerHeart();
      }
    });

    return () => {
      offViewers();
      offChat();
      offHeart();
      if (!keepStreamAliveInScrollRef.current) {
        realtimeClient.leaveRoom(room);
      }
    };
  }, [isLiveActive, activeLivePostId]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const triggerHeart = () => {
    const newHeart = {
      id: Date.now() + Math.random(),
      x: 60 + Math.random() * 50,
      y: 80,
      color: ['#ef4444', '#f43f5e', '#ec4899', '#f97316', '#f59e0b'][Math.floor(Math.random() * 5)],
    };
    setHearts((prev) => [...prev.slice(-8), newHeart]);
    setTimeout(() => {
      setHearts((prev) => prev.filter((h) => h.id !== newHeart.id));
    }, 1800);
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest) {
      onRequireAuth?.();
      return;
    }
    const rawMsg = chatInput.trim();
    if (!rawMsg) return;
    const modCheck = sanitizeInappropriateWords(rawMsg);
    if (modCheck.blockedDangerous) {
      sound.playSFX('laser');
      setLiveModerationError(
        modCheck.reason || translate(currentLang, 'liveChatDangerErr')
      );
      return;
    }
    const cleanMsg = modCheck.sanitized;
    const rate = checkClientRateLimit('live_studio_chat', 1200);
    if (!rate.allowed) {
      setLiveModerationError(translateVars(currentLang, 'liveRateLimitErr', { s: rate.waitSeconds }));
      return;
    }
    setLiveModerationError(
      modCheck.hadChanges ? translate(currentLang, 'liveAiFilteredMsg') : null
    );
    sound.playSFX('laser');
    const hostBadgeLabel = translate(currentLang, 'liveHostBadge');
    const newMsg: LiveChatMessage = {
      id: `my_msg_${Date.now()}`,
      user: currentUser?.name || translate(currentLang, 'creatorLabel'),
      text: cleanMsg,
      badge: hostBadgeLabel,
    };
    setMessages((prev) => [...prev, newMsg]);
    if (activeLivePostId) {
      realtimeClient.sendSignal('live:chat', {
        room: `live:${activeLivePostId}`,
        user: currentUser?.name || currentUser?.username || 'host',
        displayName: currentUser?.name || currentUser?.username || 'host',
        text: cleanMsg,
        badge: hostBadgeLabel,
      });
    }
    setChatInput('');
  };

  const formatTime = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    return `${pad(mins)}:${pad(secs)}`;
  };

  const toggleMic = () => {
    sound.playSFX('laser');
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !track.enabled;
      });
    }
    setIsMicMuted((prev) => !prev);
  };

  const toggleCamera = () => {
    sound.playSFX('laser');
    if (streamRef.current) {
      streamRef.current.getVideoTracks().forEach((track) => {
        track.enabled = !track.enabled;
      });
    }
    setIsCameraOff((prev) => !prev);
  };

  const handleWatchInScroll = () => {
    keepStreamAliveInScrollRef.current = true;
    sound.playSFX('coin');
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none overflow-hidden animate-fadeIn">
      <div
        className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-950 rounded-none border-0 overflow-hidden flex flex-col relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative z-20 px-4 py-3 border-b border-white/10 flex items-center justify-between bg-black/60 backdrop-blur-md shrink-0">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
            <span className="px-2.5 py-0.5 rounded-full bg-rose-600/85 border border-rose-400/60 text-white font-mono font-bold text-[10px] tracking-wider uppercase">
              {isLiveActive ? translate(currentLang, 'liveOnAirPill') : translate(currentLang, 'liveTitle')}
            </span>
            {isLiveActive && (
              <span className="text-[11px] font-mono text-orange-300 font-bold ml-1">
                {formatTime(streamSeconds)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {onOpenDraftSoundPicker && isLiveUnlocked && (
              <button
                type="button"
                onClick={() => {
                  sound.playSFX('coin');
                  onOpenDraftSoundPicker(
                    liveTitle.trim() || translate(currentLang, 'liveDefaultDraftTitle'),
                    selectedAudio,
                    (audio) => setSelectedAudio(audio)
                  );
                }}
                title={translate(currentLang, 'soundPickerBtnTitle')}
                className="h-8 px-2.5 rounded-full bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-black font-extrabold text-[11px] flex items-center gap-1 shadow-md shadow-orange-500/20 border border-orange-300/60 cursor-pointer transition-all active:scale-95 max-w-[130px]"
              >
                <Music2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{selectedAudio?.audio?.title ? `🎵 ${selectedAudio.audio.title}` : translate(currentLang, 'soundsShortBtn')}</span>
              </button>
            )}
            {isLiveActive && (
              <div
                title={`${viewerCount.toLocaleString(currentLang)} ${translate(currentLang, 'liveViewers')}`}
                className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-600/30 border border-rose-500/50 text-rose-200 text-xs font-mono shadow-lg backdrop-blur-md"
              >
                <Users className="w-3.5 h-3.5 text-rose-400 animate-pulse" />
                <span className="font-bold text-white">
                  {viewerCount >= 1000 ? `${(viewerCount / 1000).toFixed(1)}k` : viewerCount}
                </span>
              </div>
            )}
            <button
              onClick={() => {
                if (isLiveActive) {
                  handleWatchInScroll();
                } else {
                  stopLiveStream(false);
                  onClose();
                }
              }}
              aria-label={translate(currentLang, 'close')}
              className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Strict 10,000 followers gate */}
        {!isLiveUnlocked ? (
          <div className="relative z-20 flex-1 flex flex-col justify-between p-6 text-center select-none bg-gradient-to-b from-neutral-900/90 via-black to-neutral-950 overflow-y-auto">
            <div className="flex-1 flex flex-col items-center justify-center my-auto space-y-4">
              <div className="relative">
                <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-rose-500/20 via-orange-600/25 to-neutral-900 border border-rose-400/50 flex items-center justify-center shadow-2xl shadow-rose-950/60">
                  <Lock className="w-10 h-10 text-rose-400" />
                </div>
                <div className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-black/85 border border-white/20 flex items-center justify-center">
                  <Radio className="w-3.5 h-3.5 text-rose-400" />
                </div>
              </div>

              <span className="px-3 py-1 rounded-full bg-rose-500/20 text-rose-300 border border-rose-400/40 text-[11px] font-mono uppercase tracking-wider font-bold">
                {translate(currentLang, 'liveReqFollowersPill')}
              </span>

              <h3 className="text-xl font-extrabold text-white font-display">
                {translate(currentLang, 'liveReqFollowersHeading')}
              </h3>

              <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
                {isGuest
                  ? translate(currentLang, 'liveReqGuestDesc')
                  : translate(currentLang, 'liveReqUserDesc')}
              </p>

              {/* Follower progress bar */}
              <div className="w-full max-w-xs p-4 rounded-2xl bg-white/5 border border-white/10 text-left">
                <div className="flex items-center justify-between text-xs font-mono mb-2">
                  <span className="text-slate-400">{translate(currentLang, 'liveYourFollowersLabel')}</span>
                  <span className="text-rose-300 font-bold">
                    {followersCount.toLocaleString(currentLang)} / {(10000).toLocaleString(currentLang)}
                  </span>
                </div>
                <div className="w-full h-3 rounded-full bg-black/60 border border-white/10 overflow-hidden p-0.5">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-rose-500 via-orange-500 to-amber-500 transition-all duration-500"
                    style={{ width: `${Math.min(100, Math.round((followersCount / 10000) * 100))}%` }}
                  />
                </div>
                <div className="flex justify-between items-center text-[10px] text-slate-400 font-mono mt-1.5">
                  <span>{Math.min(100, Math.round((followersCount / 10000) * 100))}%</span>
                  <span>
                    {translateVars(currentLang, 'liveMissingFollowers', {
                      n: Math.max(0, 10000 - followersCount).toLocaleString(currentLang),
                    })}
                  </span>
                </div>
              </div>

              {isGuest && onRequireAuth && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequireAuth();
                  }}
                  className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 text-black font-extrabold text-xs shadow-lg cursor-pointer"
                >
                  {translate(currentLang, 'googleSignInBtn')}
                </button>
              )}
            </div>

            <div className="pt-4 border-t border-white/10 flex items-center justify-center">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold cursor-pointer transition-colors"
              >
                {translate(currentLang, 'close')}
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* 3 Live Modes Switcher Bar: Face, Screen, Image */}
            <div className="relative z-20 px-3 py-2 bg-neutral-900/90 border-b border-white/10 flex items-center justify-between gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => { switchModeToFace(); }}
                className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  broadcastMode === 'face'
                    ? 'bg-orange-500/25 text-orange-200 border border-orange-400/50'
                    : 'text-slate-400 hover:text-white bg-white/5 border border-white/10'
                }`}
              >
                <Camera className="w-3.5 h-3.5 text-orange-400" />
                <span>{translate(currentLang, 'webcamLabel')}</span>
              </button>

              <button
                type="button"
                onClick={() => { switchModeToScreen(); }}
                className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  broadcastMode === 'screen'
                    ? 'bg-orange-500/25 text-orange-200 border border-orange-400/50'
                    : 'text-slate-400 hover:text-white bg-white/5 border border-white/10'
                }`}
              >
                <Monitor className="w-3.5 h-3.5 text-orange-400" />
                <span>{translate(currentLang, 'liveScreenTab')}</span>
              </button>

              <button
                type="button"
                onClick={() => switchModeToImage(selectedLiveImage)}
                className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  broadcastMode === 'image'
                    ? 'bg-rose-500/25 text-rose-200 border border-rose-400/50'
                    : 'text-slate-400 hover:text-white bg-white/5 border border-white/10'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5 text-rose-400" />
                <span>{translate(currentLang, 'tabImages')}</span>
              </button>
            </div>

            {!isLiveActive && (
              <div className="px-3 py-2 bg-neutral-900/60 border-b border-white/10 shrink-0 space-y-1.5">
                <input
                  type="text"
                  value={liveTitle}
                  onChange={(e) => {
                    setLiveTitle(e.target.value);
                    if (liveModerationError) setLiveModerationError(null);
                  }}
                  placeholder={translate(currentLang, 'liveTitlePlaceholder')}
                  className="w-full px-3 py-2 rounded-xl bg-black/70 border border-white/15 focus:border-orange-500 outline-none text-xs text-white placeholder:text-slate-500"
                />
                {liveModerationError && (
                  <div className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/45 text-rose-200 text-[11px] flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    <span>{liveModerationError}</span>
                  </div>
                )}
              </div>
            )}

            {/* Live Video Viewport */}
            <div className="relative flex-1 w-full bg-neutral-950 overflow-hidden flex items-center justify-center">
              {(broadcastMode === 'face' || broadcastMode === 'screen') && (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
                      broadcastMode === 'face' ? 'scale-x-[-1]' : 'scale-100'
                    } ${isLiveActive && !isCameraOff ? 'opacity-100' : 'opacity-0'}`}
                    style={{
                      filter:
                        activeFilter === 'cyberpunk'
                          ? 'contrast(1.4) saturate(1.8) hue-rotate(15deg)'
                          : 'none',
                    }}
                  />
                  {cameraError && (
                    <div className="relative z-20 m-4 p-3 rounded-xl bg-rose-950/90 border border-rose-500/50 text-xs text-rose-200 text-center">
                      {cameraError}
                    </div>
                  )}
                </>
              )}

              {broadcastMode === 'image' && (
                <div className="absolute inset-0 w-full h-full flex flex-col justify-between items-center p-4 bg-gradient-to-b from-slate-950 via-neutral-900 to-black select-none">
                  <img
                    src={selectedLiveImage}
                    alt={translate(currentLang, 'liveModeImage')}
                    className="absolute inset-0 w-full h-full object-cover filter brightness-90"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-black/60 pointer-events-none" />

                  <div className="relative z-20 w-full flex items-center justify-center gap-2 py-1">
                    <input
                      ref={liveImageFileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setIsUploadingLiveImage(true);
                        try {
                          const uploaded = await uploadMediaWithResume({ file });
                          if (uploaded?.url) setSelectedLiveImage(uploaded.url);
                        } catch {
                          setCameraError(translate(currentLang, 'liveImageUploadErr'));
                        } finally {
                          setIsUploadingLiveImage(false);
                          e.target.value = '';
                        }
                      }}
                    />
                    <button
                      type="button"
                      disabled={isUploadingLiveImage}
                      onClick={() => liveImageFileRef.current?.click()}
                      className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-rose-500/80 hover:bg-rose-500 text-white border border-rose-300/50 shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>{isUploadingLiveImage ? translate(currentLang, 'loadingShort') : translate(currentLang, 'livePickImageDeviceBtn')}</span>
                    </button>
                    {selectedLiveImage !== '/logo.png' && (
                      <button
                        type="button"
                        onClick={() => setSelectedLiveImage('/logo.png')}
                        className="px-2.5 py-1.5 rounded-xl text-[10px] font-bold bg-black/60 border border-white/15 text-slate-300 hover:text-white cursor-pointer"
                      >
                        {translate(currentLang, 'resetBtn')}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Standby / Start Button */}
              {(!isLiveActive || (isCameraOff && broadcastMode !== 'image')) && (
                <div className="relative z-10 flex flex-col items-center justify-center p-6 text-center">
                  <div className="w-20 h-20 rounded-full bg-rose-500/20 border-2 border-rose-400/50 flex items-center justify-center text-rose-300 mb-3 shadow-xl animate-pulse">
                    <Radio className="w-10 h-10 text-rose-400" />
                  </div>
                  <h3 className="text-lg font-bold text-white mb-1 font-display">
                    {isLiveActive ? translate(currentLang, 'stopCameraBtn') : translate(currentLang, 'liveReadyScrollTitle')}
                  </h3>
                  <p className="text-xs text-slate-300 max-w-xs mb-4">
                    {translateVars(currentLang, 'liveReadyScrollDesc', {
                      count: followersCount.toLocaleString(currentLang),
                    })}
                  </p>

                  {!isLiveActive && (
                    <button
                      type="button"
                      onClick={startLiveStream}
                      className="px-6 py-3 rounded-2xl bg-gradient-to-r from-rose-500 via-orange-500 to-amber-500 hover:opacity-95 text-black font-extrabold text-sm shadow-xl shadow-rose-500/30 flex items-center gap-2 active:scale-95 transition-all cursor-pointer"
                    >
                      <Radio className="w-4 h-4 animate-ping" />
                      <span>{translate(currentLang, 'liveGoLiveInScrollBtn')}</span>
                    </button>
                  )}
                </div>
              )}

              {/* Floating Live Hearts */}
              <div className="absolute right-4 bottom-24 z-30 pointer-events-none flex flex-col items-center h-48">
                {hearts.map((h) => (
                  <div
                    key={h.id}
                    className="animate-bounce"
                    style={{ color: h.color, transform: `translateY(-${h.y}px)` }}
                  >
                    <Heart className="w-6 h-6 fill-current drop-shadow-lg" />
                  </div>
                ))}
              </div>

              {/* Live Chat Overlay */}
              {isLiveActive && (
                <div className="absolute inset-x-0 bottom-0 z-20 p-3 bg-gradient-to-t from-black via-black/85 to-transparent flex flex-col justify-end max-h-[50%]">
                  <div className="overflow-y-auto space-y-1.5 pr-1 max-h-36 no-scrollbar mb-2 text-left">
                    {messages.map((m) => (
                      <div
                        key={m.id}
                        className="p-1.5 px-2.5 rounded-xl bg-black/60 backdrop-blur-md border border-white/10 text-xs flex items-start gap-1.5"
                      >
                        <span className="font-bold text-orange-300 shrink-0 font-mono text-[11px]">
                          {m.user}:
                        </span>
                        <span className="text-slate-200 text-[11px] leading-tight flex-1">
                          <AutoTranslatedText text={m.text} targetLang={currentLang} />
                        </span>
                        {m.badge && (
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-orange-500/20 text-orange-200 border border-orange-400/30 font-mono shrink-0">
                            {m.badge}
                          </span>
                        )}
                      </div>
                    ))}
                    <div ref={chatBottomRef} />
                  </div>

                  {liveModerationError && (
                    <div className="mb-1.5 px-2.5 py-1.5 rounded-xl bg-rose-500/20 border border-rose-500/45 text-rose-200 text-[11px] flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      <span>{liveModerationError}</span>
                    </div>
                  )}

                  <form onSubmit={handleSendMessage} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => {
                        setChatInput(e.target.value);
                        if (liveModerationError) setLiveModerationError(null);
                      }}
                      placeholder={translate(currentLang, 'liveChatPlaceholder')}
                      className="flex-1 px-3 py-1.5 rounded-xl bg-white/10 border border-white/20 text-white placeholder-slate-400 text-xs focus:outline-none focus:border-orange-400"
                    />
                    <button
                      type="submit"
                      aria-label={translate(currentLang, 'send')}
                      className="p-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-black cursor-pointer active:scale-95 transition-all"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sound.playSFX('laser');
                        triggerHeart();
                      }}
                      className="p-2 rounded-xl bg-rose-600/80 hover:bg-rose-500 text-white cursor-pointer active:scale-90 transition-all shadow-md"
                    >
                      <Heart className="w-3.5 h-3.5 fill-white" />
                    </button>
                  </form>
                </div>
              )}
            </div>

            {/* Live Controls Footer Bar */}
            {isLiveActive && (
              <div className="relative z-20 px-3 py-2.5 border-t border-white/10 bg-black/80 backdrop-blur-md flex items-center justify-between gap-2 shrink-0 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleMic}
                    className={`p-2 rounded-xl border flex items-center gap-1 text-xs font-bold transition-all cursor-pointer ${
                      isMicMuted
                        ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                        : 'bg-white/10 border-white/15 text-slate-200 hover:text-white'
                    }`}
                  >
                    {isMicMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-orange-300" />}
                  </button>

                  <button
                    type="button"
                    onClick={toggleCamera}
                    className={`p-2 rounded-xl border flex items-center gap-1 text-xs font-bold transition-all cursor-pointer ${
                      isCameraOff
                        ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                        : 'bg-white/10 border-white/15 text-slate-200 hover:text-white'
                    }`}
                  >
                    {isCameraOff ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5 text-orange-300" />}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleWatchInScroll}
                    className="px-3 py-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-black font-extrabold text-xs flex items-center gap-1.5 shadow-md cursor-pointer"
                  >
                    <Tv className="w-3.5 h-3.5" />
                    <span>{translate(currentLang, 'liveViewInScrollBtn')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      sound.playSFX('laser');
                      stopLiveStream(true);
                    }}
                    className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-lg shadow-rose-600/30 active:scale-95 transition-all cursor-pointer"
                  >
                    {translate(currentLang, 'liveStopBtn')}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
