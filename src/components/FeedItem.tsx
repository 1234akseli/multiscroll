import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Heart,
  MessageCircle,
  Bookmark,
  Share2,
  MoreVertical,
  Edit3,
  RefreshCw,
  Languages,
  Play,
  Pause,
  Music2,
  CheckCircle2,
  Sparkles,
  Gamepad2,
  Film,
  Disc,
  Volume2,
  VolumeX,
  Presentation,
  ChevronLeft,
  ChevronRight,
  FileText,
  RotateCcw,
  FastForward,
  Rewind,
  Clapperboard,
  Flame,
  Zap,
  Sword,
  Shield,
  Camera,
  Globe,
  Lock,
  Users,
  Star,
  Radio,
  Tv,
  Send,
  ShieldAlert,
  Wand2,
  Trophy,
  Flag,
  Trash2,
  AppWindow,
  ShieldBan,
  Box,
  Gift,
  X,
  Video,
  Download,
  Maximize2,
  Minimize2,
  Repeat2,
  ThumbsUp,
  ThumbsDown,
} from 'lucide-react';
import { MediaItem, PresentationMeta } from '../types/feed';
import { AuthenticSlideCanvas } from './AuthenticSlideCanvas';
import { MultiplayerRoomModal, MultiplayerRoomState } from './MultiplayerRoomModal';
import {
  startWatermarkedClipRecording,
  ClipRecorderHandle,
  ClipExportResult,
} from '../utils/videoClipExporter';
import { sound } from '../utils/audioEngine';
import { UserAccount, storage } from '../utils/storage';
import {
  getGamePersonalBest,
  recordGamePersonalBest,
  getScoreTierProgress,
} from '../utils/dailyDrops';
import { getLiveStream, stopLiveStream, subscribeLiveStreams } from '../utils/liveStreamBus';
import { realtimeClient } from '../utils/realtimeClient';
import {
  submitGameScoreToFirestore,
  fetchGameLeaderboardFromFirestore,
  submitSafetyReportToFirestore,
  GameScoreEntry,
} from '../firebase';
import {
  initProceduralGameState,
  updateAndRenderProceduralGame,
  handleProceduralAction,
  resolveCustomGameTheme,
  resolveEngineType,
  ProceduralGameState,
} from '../utils/proceduralGameEngine';
import { buildCustomAppHtml } from '../utils/customHtmlAppBuilder';
import { PublishWebModal } from './PublishWebModal';
import { isPlaceholderPosterUrl } from '../utils/smartThumbnailEngine';
import { offlineFavoritesDb } from '../utils/offlineFavoritesDb';
import { sanitizeAvatar, GUEST_AVATAR, formatUserSignature, getSignaturePreset } from '../utils/avatars';
import {
  FaceAnchor,
  applyOpticalLensShader,
  detectFaceAnchor,
  parseFilterPrompt,
  renderARFilterCanvas,
  getFilterCss as getEngineFilterCss,
} from '../utils/arFilterEngine';
import { SupportedLang, translate, translateVars, localizeTitleAndText, localizeGameGenre, localizeActionLabel } from '../utils/i18n';
import { formatDateTitle } from '../utils/postDefaults';
import { checkClientRateLimit, safetyControls, sanitizeInappropriateWords } from '../utils/accountValidation';
import { isOwnerAccount, isStrictFilmPost } from '../utils/postClassification';
import { ThreeDFilterOverlay } from './ThreeDFilterOverlay';
import { useAutoTranslatedText } from '../utils/contentTranslator';
import { AutoTranslatedText } from './AutoTranslatedText';
import { resolveSandboxVendorScripts } from '../utils/sandboxHtmlHelper';
import { DeviceProfile, useDeviceProfile, computeFeedStageMetrics } from '../hooks/useDeviceProfile';
import { useIntersectionLazyLoad } from '../hooks/useIntersectionLazyLoad';
import {
  BankCardCheckoutBox,
  StripeCheckoutLaunchParams,
  StripeCheckoutLaunchResult,
} from './BankCardForm';
import {
  SupportedCurrencyCode,
  detectLocalCurrencyClient,
  fetchGeoCurrency,
  formatLocalMoney,
} from '../utils/currency';
import {
  SUBSCRIPTION_PLANS,
  SubscriptionPlanId,
} from '../utils/subscriptionEngine';

const isAudioMediaUrl = (url?: string): boolean => {
  const raw = String(url || '').trim();
  return /\.(mp3|wav|ogg|m4a|aac|flac)(\?.*)?$/i.test(raw) || raw.startsWith('data:audio/');
};

const resolveCardAudioSrc = (item: MediaItem): string => {
  if (item.audioUrl && item.audioUrl.trim()) return item.audioUrl.trim();
  if ((item.category === 'music' || item.type === 'audio_track') && isAudioMediaUrl(item.mediaUrl)) {
    return item.mediaUrl.trim();
  }
  return '';
};

const HEART_BURST_PARTICLES = [
  { tx: '-56px', ty: '-46px', rot: '-26deg', delay: '15ms', kind: 'heart' as const },
  { tx: '56px', ty: '-46px', rot: '26deg', delay: '25ms', kind: 'heart' as const },
  { tx: '-66px', ty: '8px', rot: '-36deg', delay: '35ms', kind: 'spark' as const },
  { tx: '66px', ty: '8px', rot: '36deg', delay: '40ms', kind: 'spark' as const },
  { tx: '0px', ty: '-74px', rot: '10deg', delay: '10ms', kind: 'heart' as const },
  { tx: '-38px', ty: '48px', rot: '-20deg', delay: '50ms', kind: 'heart' as const },
  { tx: '38px', ty: '48px', rot: '20deg', delay: '55ms', kind: 'heart' as const },
  { tx: '0px', ty: '60px', rot: '-12deg', delay: '45ms', kind: 'spark' as const },
];

const LIKE_BTN_PARTICLES = [
  { tx: '-26px', ty: '-22px' },
  { tx: '26px', ty: '-22px' },
  { tx: '-32px', ty: '4px' },
  { tx: '32px', ty: '4px' },
  { tx: '0px', ty: '-32px' },
  { tx: '0px', ty: '28px' },
];

const isInvalidOrTruncatedDataUrl = (url?: string): boolean => {
  const s = String(url || '').trim();
  if (!s.startsWith('data:')) return false;
  if (s.length === 2000) return true;
  const comma = s.indexOf(',');
  return comma === -1 || s.slice(comma + 1).trim().length < 16;
};

const resolveCategoryCuratedPoster = (item: MediaItem): string => {
  const cat = String(item.category || '').toLowerCase();
  const typ = String(item.type || '').toLowerCase();
  if (cat === 'camera' || Boolean(item.customFilterConfig)) {
    return '/assets/images/curated_ar_backdrop_1795040103707.jpg';
  }
  if (cat === 'music' || typ === 'audio_track') {
    return '/assets/images/curated_vinyl_cover_1795040103205.jpg';
  }
  if (cat === 'films' || cat === 'videos' || typ === 'video') {
    return '/assets/images/curated_cinema_still_1795040102954.jpg';
  }
  return '/assets/images/curated_urban_photo_1795040104006.jpg';
};

interface FeedItemProps {
  item: MediaItem;
  isActive: boolean;
  isPreloaded?: boolean;
  observerRootRef?: React.RefObject<HTMLDivElement | null>;
  isMuted: boolean;
  onToggleMute?: () => void;
  onToggleLike: (id: string) => void;
  onToggleMeedlike?: (id: string) => void;
  onToggleDislike?: (id: string) => void;
  onToggleBookmark: (id: string) => void;
  onOpenComments: (item: MediaItem) => void;
  onOpenShare: (item: MediaItem) => void;
  onSelectTag: (tag: string) => void;
  onOpenSoundboard: (item?: MediaItem) => void;
  onOpenStudio?: () => void;
  onOpenCreatorProfile?: (author: MediaItem['author']) => void;
  currentLang?: SupportedLang;
  isGuest?: boolean;
  onRequireAuth?: () => void;
  followingList?: string[];
  onToggleFollow?: (username: string) => void;
  canExportGameHtml?: boolean;
  onOpenSubscriptions?: () => void;
  onEndLiveInFeed?: (postId: string) => void;
  currentUser?: UserAccount;
  subscriptionPlan?: SubscriptionPlanId;
  onDeletePost?: (postId: string) => void;
  bannedUsernames?: string[];
  onBanUser?: (username: string, uid?: string, reason?: string) => void;
  onEditPost?: (item: MediaItem) => void;
  saveData?: boolean;
  deviceProfile?: DeviceProfile;
  onCreatorTipSuccess?: (postId: string, newTipTotalEur: number) => void;
  onUpdatePostVisibility?: (postId: string, nextVisibility: 'public' | 'private' | 'friends' | 'subscribers') => Promise<void> | void;
  initialMultiplayerCode?: string | null;
  onConsumeMultiplayerCode?: () => void;
  onMediaAutoAdvance?: () => void;
  hasNextFeedItem?: boolean;
  onToggleRepost?: (item: MediaItem) => void;
  onRemixPost?: (item: MediaItem) => void;
  onReportAndHidePost?: (item: MediaItem, reason: string) => void;
  onShareCounted?: (postId: string, channel: string) => void;
  referralCode?: string;
  stripeConfigured?: boolean;
  onStripeCheckoutTip?: (params: StripeCheckoutLaunchParams) => Promise<StripeCheckoutLaunchResult>;
}

const FeedItemComponent: React.FC<FeedItemProps> = ({
  item,
  isActive,
  isPreloaded = false,
  observerRootRef,
  isMuted,
  onToggleMute,
  onToggleLike,
  onToggleMeedlike,
  onToggleDislike,
  onToggleBookmark,
  onOpenComments,
  onOpenShare,
  onSelectTag,
  onOpenSoundboard,
  onOpenStudio,
  onOpenCreatorProfile,
  currentLang = 'fr',
  isGuest = false,
  onRequireAuth,
  followingList,
  onToggleFollow,
  canExportGameHtml = true,
  onOpenSubscriptions,
  onEndLiveInFeed,
  currentUser,
  subscriptionPlan = 'free',
  onDeletePost,
  bannedUsernames: _bannedUsernames,
  onBanUser,
  onEditPost,
  saveData = false,
  deviceProfile,
  onCreatorTipSuccess,
  onUpdatePostVisibility,
  initialMultiplayerCode = null,
  onConsumeMultiplayerCode,
  onMediaAutoAdvance,
  hasNextFeedItem = true,
  onToggleRepost,
  onRemixPost: _onRemixPost,
  onReportAndHidePost,
  onShareCounted,
  referralCode = '',
  stripeConfigured,
  onStripeCheckoutTip,
}) => {
  const planSpec = SUBSCRIPTION_PLANS[subscriptionPlan] || SUBSCRIPTION_PLANS.free;
  const autoDevice = useDeviceProfile();
  const activeDevice = deviceProfile || autoDevice;
  const isSlowNetwork =
    saveData ||
    activeDevice.connectionType === '2g' ||
    activeDevice.connectionType === 'slow-2g' ||
    activeDevice.connectionType === '3g';
  const isPresentation = item.category === 'powerpoint' || item.type === 'presentation';
  const stageMetrics = computeFeedStageMetrics(activeDevice, { isWidescreen: isPresentation });
  const cardRootRef = useRef<HTMLDivElement | null>(null);
  const { isIntersecting: isViewportVisible, hasIntersected: hasEnteredViewport } =
    useIntersectionLazyLoad({
      elementRef: cardRootRef,
      rootRef: observerRootRef,
      rootMargin: '220px 0px',
      threshold: 0.01,
      initialIntersecting: isActive,
      resetKey: item.id,
    });
  const shouldLoadMedia = isActive || Boolean(isPreloaded) || hasEnteredViewport;
  const shouldActivelyStream = isActive && (isViewportVisible || hasEnteredViewport);
  const categoryFallbackPoster = resolveCategoryCuratedPoster(item);
  const isOwner = isOwnerAccount(currentUser);
  const placeholderHandles = new Set(['', 'creator', 'invite', 'guest', 'guest_user', 'utilisateur', 'user', 'multiscroll']);
  const curHandleClean = String(currentUser?.username || '').trim().toLowerCase().replace(/^@+/, '');
  const itemHandleClean = String(item.author?.username || '').trim().toLowerCase().replace(/^@+/, '');
  const uidMismatch = Boolean(
    currentUser?.firebaseUid &&
      item.author?.authorUid &&
      String(item.author.authorUid) !== String(currentUser.firebaseUid)
  );
  const isAuthoredByCurrentUser = Boolean(
    !uidMismatch &&
      currentUser &&
      currentUser.isLoggedIn &&
      currentUser.provider !== 'guest' &&
      ((currentUser.firebaseUid && item.author?.authorUid === currentUser.firebaseUid) ||
        (currentUser.id && item.author?.authorId === currentUser.id) ||
        (!item.author?.authorUid &&
          itemHandleClean &&
          !placeholderHandles.has(itemHandleClean) &&
          itemHandleClean === curHandleClean))
  );

  const displayAuthor: MediaItem['author'] = isAuthoredByCurrentUser && currentUser
    ? {
        ...item.author,
        authorId: currentUser.id,
        authorUid: currentUser.firebaseUid,
        name: currentUser.name,
        username: currentUser.username,
        avatar: sanitizeAvatar(currentUser.avatar, currentUser.provider),
        bio: currentUser.bio || '',
        bannerUrl: currentUser.bannerUrl || '',
        gender: currentUser.gender,
        handleLocked: currentUser.handleLocked,
        signature: currentUser.signature,
        signatureStyle: currentUser.signatureStyle,
        signatureAccent: currentUser.signatureAccent,
      }
    : {
        ...item.author,
        avatar: sanitizeAvatar(item.author?.avatar),
      };

  const resolvedDisplayHandle = String(displayAuthor?.username || '').trim().replace(/^@+/, '');
  const resolvedDisplayName =
    String(displayAuthor?.name || '').trim() ||
    (resolvedDisplayHandle ? `@${resolvedDisplayHandle}` : translate(currentLang, 'creatorLabel'));


  const [isPlaying, setIsPlaying] = useState<boolean>(() => !saveData);
  const [heartBursts, setHeartBursts] = useState<
    Array<{ id: number; x: number; y: number; tiltDeg: number }>
  >([]);
  const [tapRipples, setTapRipples] = useState<Array<{ id: number; x: number; y: number }>>([]);
  const burstSeqRef = useRef<number>(0);
  const burstTimersRef = useRef<number[]>([]);
  const [popLikes, setPopLikes] = useState<boolean>(false);
  const [popMeedlikes, setPopMeedlikes] = useState<boolean>(false);
  const [popDislikes, setPopDislikes] = useState<boolean>(false);
  const [popComments, setPopComments] = useState<boolean>(false);
  const [popBookmarks, setPopBookmarks] = useState<boolean>(false);
  const [popShares, setPopShares] = useState<boolean>(false);
  const prevCountsRef = useRef({
    id: item.id,
    likes: Number(item.likes) || 0,
    meedlikes: Number(item.meedlikes) || 0,
    dislikes: Number(item.dislikes) || 0,
    comments: Number(item.commentsCount) || 0,
    bookmarks: Number(item.bookmarksCount) || 0,
    shares: Number(item.sharesCount) || 0,
  });

  useEffect(() => {
    const prev = prevCountsRef.current;
    const curLikes = Number(item.likes) || 0;
    const curMeedlikes = Number(item.meedlikes) || 0;
    const curDislikes = Number(item.dislikes) || 0;
    const curComments = Number(item.commentsCount) || 0;
    const curBookmarks = Number(item.bookmarksCount) || 0;
    const curShares = Number(item.sharesCount) || 0;

    if (prev.id !== item.id) {
      prevCountsRef.current = {
        id: item.id,
        likes: curLikes,
        meedlikes: curMeedlikes,
        dislikes: curDislikes,
        comments: curComments,
        bookmarks: curBookmarks,
        shares: curShares,
      };
      setPopLikes(false);
      setPopMeedlikes(false);
      setPopDislikes(false);
      setPopComments(false);
      setPopBookmarks(false);
      setPopShares(false);
      return;
    }

    const timers: number[] = [];
    if (curLikes > prev.likes) {
      setPopLikes(true);
      timers.push(window.setTimeout(() => setPopLikes(false), 360));
    }
    if (curMeedlikes > prev.meedlikes) {
      setPopMeedlikes(true);
      timers.push(window.setTimeout(() => setPopMeedlikes(false), 360));
    }
    if (curDislikes > prev.dislikes) {
      setPopDislikes(true);
      timers.push(window.setTimeout(() => setPopDislikes(false), 360));
    }
    if (curComments > prev.comments) {
      setPopComments(true);
      timers.push(window.setTimeout(() => setPopComments(false), 360));
    }
    if (curBookmarks > prev.bookmarks) {
      setPopBookmarks(true);
      timers.push(window.setTimeout(() => setPopBookmarks(false), 360));
    }
    if (curShares > prev.shares) {
      setPopShares(true);
      timers.push(window.setTimeout(() => setPopShares(false), 360));
    }
    prevCountsRef.current = {
      id: item.id,
      likes: curLikes,
      meedlikes: curMeedlikes,
      dislikes: curDislikes,
      comments: curComments,
      bookmarks: curBookmarks,
      shares: curShares,
    };
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [item.id, item.likes, item.meedlikes, item.dislikes, item.commentsCount, item.bookmarksCount, item.sharesCount]);

  const [scalePopState, setScalePopState] = useState<{
    key: string;
    nonce: number;
    liked?: boolean;
  } | null>(null);
  const scaleTimerRef = useRef<number | null>(null);
  const triggerScalePop = (key: string, liked?: boolean) => {
    if (saveData) return;
    if (scaleTimerRef.current) {
      window.clearTimeout(scaleTimerRef.current);
    }
    setScalePopState((prev) => ({ key, liked, nonce: (prev?.nonce || 0) + 1 }));
    scaleTimerRef.current = window.setTimeout(() => {
      setScalePopState((prev) => (prev?.key === key ? null : prev));
    }, 520);
  };

  useEffect(() => {
    return () => {
      if (scaleTimerRef.current) {
        window.clearTimeout(scaleTimerRef.current);
      }
      if (retryTimerRef.current) {
        window.clearTimeout(retryTimerRef.current);
      }
      burstTimersRef.current.forEach((t) => window.clearTimeout(t));
      burstTimersRef.current = [];
    };
  }, []);

  const triggerHaptic = (ms: number = 10) => {
    if (saveData || typeof navigator === 'undefined' || !navigator.vibrate) return;
    try {
      navigator.vibrate(ms);
    } catch {
      // ignore unsupported vibration
    }
  };
  const [isSharingNative, setIsSharingNative] = useState<boolean>(false);
  const [shareConfirmBadge, setShareConfirmBadge] = useState<boolean>(false);
  const shareConfirmTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (shareConfirmTimerRef.current) {
        window.clearTimeout(shareConfirmTimerRef.current);
      }
    };
  }, []);

  const buildPostShareUrl = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const postQuery = `/?post=${encodeURIComponent(item.id)}`;
    const base = origin ? `${origin}${postQuery}` : postQuery;
    return referralCode ? `${base}&ref=${encodeURIComponent(referralCode)}` : base;
  };

  const handleDirectCardShare = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    triggerHaptic(8);
    triggerScalePop('share');

    const canNativeShare =
      typeof navigator !== 'undefined' && typeof navigator.share === 'function';

    if (!canNativeShare) {
      onOpenShare(item);
      return;
    }

    if (isSharingNative) return;

    const postTitle = item.title?.trim() || 'MultiScroll';
    const authorTag = resolvedDisplayHandle
      ? `${resolvedDisplayName} (@${resolvedDisplayHandle})`
      : resolvedDisplayName;
    const captionBody = item.caption?.trim() || postTitle;
    const shareUrl = buildPostShareUrl();

    setIsSharingNative(true);
    try {
      await navigator.share({
        title: postTitle,
        text: `${captionBody} · ${authorTag}`,
        url: shareUrl,
      });
      storage.recordInterestSignal(item, 'share');
      onShareCounted?.(item.id, 'native');
      sound.playSFX('coin');
      setShareConfirmBadge(true);
      if (shareConfirmTimerRef.current) {
        window.clearTimeout(shareConfirmTimerRef.current);
      }
      shareConfirmTimerRef.current = window.setTimeout(() => {
        setShareConfirmBadge(false);
      }, 1800);
    } catch (err) {
      const errName = (err as DOMException | undefined)?.name || '';
      if (errName === 'AbortError') {
        return;
      }
      onOpenShare(item);
    } finally {
      setIsSharingNative(false);
    }
  };

  const [showActionsMenu, setShowActionsMenu] = useState<boolean>(false);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [localFollowed, setLocalFollowed] = useState<boolean>(() => storage.isFollowing(displayAuthor.username));
  const isFollowed = followingList ? followingList.includes(displayAuthor.username) : localFollowed;
  const [followerCount, setFollowerCount] = useState<number>(() => {
    const base = displayAuthor?.followersCount || 0;
    return storage.getFollowerCount(displayAuthor.username, base);
  });

  const handleToggleFollow = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isGuest) {
      onRequireAuth?.();
      return;
    }
    triggerHaptic(10);
    triggerScalePop('follow');
    if (onToggleFollow) {
      const next = !isFollowed;
      if (next) storage.recordInterestSignal(item, 'follow');
      onToggleFollow(item.author.username);
      setFollowerCount((prev) => (next ? prev + 1 : Math.max(0, prev - 1)));
      sound.playSFX(next ? 'levelup' : 'laser');
      return;
    }
    const next = storage.toggleFollow(item.author.username);
    if (next) {
      storage.recordInterestSignal(item, 'follow');
    }
    setLocalFollowed(next);
    setFollowerCount((prev) => next ? prev + 1 : Math.max(0, prev - 1));
    sound.playSFX(next ? 'levelup' : 'laser');
  };
  const [cinemaScopeMode, setCinemaScopeMode] = useState<boolean>(false);
  const [gamingHudActive, setGamingHudActive] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [videoHasError, setVideoHasError] = useState<boolean>(false);
  const [videoSrc, setVideoSrc] = useState<string>(item.mediaUrl);
  const [offlinePosterOverride, setOfflinePosterOverride] = useState<string | null>(null);
  const [videoRetryNonce, setVideoRetryNonce] = useState<number>(0);
  const [resumedFromSec, setResumedFromSec] = useState<number | null>(null);
  const [videoCurrentTime, setVideoCurrentTime] = useState<number>(0);
  const [videoDurationSec, setVideoDurationSec] = useState<number>(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const externalAudioVideoRef = useRef<HTMLVideoElement | null>(null);
  const gifImgRef = useRef<HTMLImageElement | null>(null);
  const gifFrozenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gifFreezeReady, setGifFreezeReady] = useState<boolean>(false);
  const gameIframeRef = useRef<HTMLIFrameElement | null>(null);
  const lastTapRef = useRef<number>(0);
  const lastTapPosRef = useRef<{ x: number; y: number } | null>(null);
  const touchTapCandidateRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const lastTouchTapHandledAtRef = useRef<number>(0);
  const singleTapTimerRef = useRef<number | null>(null);
  const progressElapsedMsRef = useRef<number>(0);
  const togglePlayPauseRef = useRef<() => void>(() => {});
  const watchCompleteFiredRef = useRef<boolean>(false);
  const hasAppliedResumeRef = useRef<boolean>(false);
  const seriesVideoWatchedFiredRef = useRef<boolean>(false);
  const seriesLastVideoTimeRef = useRef<number>(0);
  const seriesAccumulatedPlaySecRef = useRef<number>(0);

  const [isVideoBuffering, setIsVideoBuffering] = useState<boolean>(false);
  const [showVideoBufferingSpinner, setShowVideoBufferingSpinner] = useState<boolean>(false);
  const [bufferedPercent, setBufferedPercent] = useState<number>(0);
  const [autoRetryCount, setAutoRetryCount] = useState<number>(0);
  const [autoplayMutedFallback, setAutoplayMutedFallback] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [externalAudioSrc, setExternalAudioSrc] = useState<string>(() => resolveCardAudioSrc(item));
  const [audioSynthFallbackActive, setAudioSynthFallbackActive] = useState<boolean>(false);
  const hasResolvedExternalAudio = Boolean(externalAudioSrc || resolveCardAudioSrc(item));
  const isAppliedAudioTrack = Boolean(item.audio?.id?.startsWith('applied_'));
  const resolvedExtAudioUrl = externalAudioSrc || resolveCardAudioSrc(item);
  const isVideoAudioSource = Boolean(
    resolvedExtAudioUrl && /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(resolvedExtAudioUrl)
  );
  const getActiveExternalAudioEl = (): HTMLMediaElement | null =>
    isVideoAudioSource ? externalAudioVideoRef.current : audioRef.current;
  const lastStableTimeRef = useRef<number>(0);
  const triedVideoUrlsRef = useRef<Set<string>>(new Set());
  const stallTimerRef = useRef<number | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const videoWatchPerfStartRef = useRef<number>(
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now()
  );

  const imageSlides = useMemo(() => {
    if (!Array.isArray(item.imageUrls)) return null;
    const clean = item.imageUrls.filter((u): u is string => typeof u === 'string' && Boolean(u.trim()));
    return clean.length > 1 ? clean : null;
  }, [item.imageUrls]);
  const [activeImageSlideIdx, setActiveImageSlideIdx] = useState<number>(0);
  const safeImageIdx = imageSlides
    ? Math.min(Math.max(0, activeImageSlideIdx), imageSlides.length - 1)
    : 0;
  const activePhotoSrc = (() => {
    const candidate = imageSlides ? imageSlides[safeImageIdx] : item.mediaUrl || '';
    if (!candidate || isInvalidOrTruncatedDataUrl(candidate)) {
      return categoryFallbackPoster;
    }
    return candidate;
  })();

  const isImageFile =
    item.type === 'photo' ||
    (item.type as string) === 'image' ||
    Boolean(imageSlides) ||
    /\.(jpg|jpeg|png|webp|gif|bmp|svg|avif|heic)(\?.*)?$/i.test(item.mediaUrl) ||
    item.mediaUrl.startsWith('data:image/');
  const isMediaVideo = (item.type === 'video' || item.category === 'films') && !isImageFile;

  useEffect(() => {
    setActiveImageSlideIdx(0);
  }, [item.id]);

  useEffect(() => {
    if (!isActive || !imageSlides) return;
    const handleImageCarouselKeys = (e: KeyboardEvent) => {
      if (['input', 'textarea'].includes(((e.target as HTMLElement)?.tagName || '').toLowerCase())) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setActiveImageSlideIdx((i) => Math.min(imageSlides.length - 1, i + 1));
        sound.playSFX('laser');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActiveImageSlideIdx((i) => Math.max(0, i - 1));
        sound.playSFX('laser');
      }
    };
    window.addEventListener('keydown', handleImageCarouselKeys);
    return () => window.removeEventListener('keydown', handleImageCarouselKeys);
  }, [isActive, imageSlides]);

  const seriesLastAttemptMsRef = useRef<number>(0);
  const seriesDayCompletedAckRef = useRef<boolean>(false);

  useEffect(() => {
    const onSeriesSynced = (ev: Event) => {
      const detail = (ev as CustomEvent<{ completedToday?: boolean; nextMidnightMs?: number; clockOffsetMs?: number }>).detail;
      if (!detail) return;
      const syncedNow = Date.now() + (Number(detail.clockOffsetMs) || 0);
      const isStillSameDay = typeof detail.nextMidnightMs === 'number' ? syncedNow < detail.nextMidnightMs : true;
      seriesDayCompletedAckRef.current = Boolean(detail.completedToday) && isStillSameDay;
      if (!seriesDayCompletedAckRef.current) {
        seriesVideoWatchedFiredRef.current = false;
        seriesLastAttemptMsRef.current = 0;
      }
    };
    window.addEventListener('multiscroll_series_synced', onSeriesSynced);
    return () => window.removeEventListener('multiscroll_series_synced', onSeriesSynced);
  }, []);

  useEffect(() => {
    setVideoHasError(false);
    setIsVideoBuffering(isMediaVideo && !saveData && shouldLoadMedia);
    setShowVideoBufferingSpinner(false);
    setBufferedPercent(0);
    setAutoRetryCount(0);
    setAutoplayMutedFallback(false);
    setPlaybackRate(1);
    setVideoSrc(item.mediaUrl);
    setOfflinePosterOverride(null);
    setExternalAudioSrc(resolveCardAudioSrc(item));
    setAudioSynthFallbackActive(false);
    setVideoRetryNonce(0);
    triedVideoUrlsRef.current.clear();
    setResumedFromSec(null);
    setVideoCurrentTime(0);
    setVideoDurationSec(0);
    lastStableTimeRef.current = 0;
    if (stallTimerRef.current) {
      window.clearTimeout(stallTimerRef.current);
      stallTimerRef.current = null;
    }
    if (retryTimerRef.current) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    setShowActionsMenu(false);
    setConfirmDelete(false);
    watchCompleteFiredRef.current = false;
    hasAppliedResumeRef.current = false;
    seriesVideoWatchedFiredRef.current = false;
    seriesLastVideoTimeRef.current = 0;
    seriesAccumulatedPlaySecRef.current = 0;
    seriesLastAttemptMsRef.current = 0;
    videoWatchPerfStartRef.current =
      typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now();
  }, [item.id, item.mediaUrl, item.audioUrl, item.type, item.category, isMediaVideo, shouldLoadMedia]);

  // Prefer persistent IndexedDB cached Blob for bookmarked videos when offline or offline-favorites mode is active
  useEffect(() => {
    if (!isMediaVideo || !item.id) return;
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    const shouldCheckCache = isOffline || Boolean(item.userBookmarked);
    if (!shouldCheckCache) return;

    let cancelled = false;
    void offlineFavoritesDb.getCachedMediaUrls(item.id).then(({ videoUrl, posterUrl }) => {
      if (cancelled) return;
      if (posterUrl && (isOffline || isPlaceholderPosterUrl(item.posterUrl))) {
        setOfflinePosterOverride(posterUrl);
      }
      if (videoUrl && (isOffline || offlineFavoritesDb.isEnabled())) {
        setVideoHasError(false);
        setVideoSrc((prev) => (prev === videoUrl ? prev : videoUrl));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [item.id, item.userBookmarked, item.posterUrl, isMediaVideo]);

  const dispatchSeriesWatchedSignal = (reason: 'watch_video' | 'watch_film' | 'watch_content') => {
    if (seriesDayCompletedAckRef.current) return;
    const now = Date.now();
    if (seriesVideoWatchedFiredRef.current && now - seriesLastAttemptMsRef.current < 5000) {
      return;
    }
    seriesVideoWatchedFiredRef.current = true;
    seriesLastAttemptMsRef.current = now;
    window.dispatchEvent(
      new CustomEvent('multiscroll_video_watched_for_series', {
        detail: {
          postId: item.id,
          reason,
        },
      })
    );
  };

  const reportSeriesVideoPlayback = (v: HTMLVideoElement, ended = false) => {
    if (!isActive || seriesDayCompletedAckRef.current) return;
    if (!ended && (v.paused || v.readyState < 2)) {
      seriesLastVideoTimeRef.current = v.currentTime || 0;
      return;
    }
    const cur = v.currentTime || 0;
    const prev = seriesLastVideoTimeRef.current;
    const delta = cur - prev;
    if (delta > 0 && delta < 15.0) {
      seriesAccumulatedPlaySecRef.current += delta;
    } else if (delta < 0 && prev > 0.15 && cur >= 0 && cur < 5.0) {
      // Short looping video wrapped back to 0: count elapsed head time
      seriesAccumulatedPlaySecRef.current += cur;
    }
    seriesLastVideoTimeRef.current = cur;
    const dur = Number.isFinite(v.duration) ? v.duration : 0;
    const enoughWatch =
      seriesAccumulatedPlaySecRef.current >= 1.5 ||
      (dur > 0 && cur / dur >= 0.45) ||
      (ended && cur >= 0.3);
    if (enoughWatch) {
      dispatchSeriesWatchedSignal(item.category === 'films' ? 'watch_film' : 'watch_video');
    }
  };

  useEffect(() => {
    setAutoplayMutedFallback(false);
  }, [isMuted]);

  // Immediately unlock full sound on the very first user gesture if browser forced muted autoplay
  useEffect(() => {
    if (!isActive || isMuted) return;
    const unlockVideoAudioNow = () => {
      sound.resumeContext();
      setAutoplayMutedFallback(false);
      const vid = videoRef.current;
      if (vid && isMediaVideo) {
        const hasReplaced = Boolean(
          item.audio?.id?.startsWith('applied_') &&
            (Boolean(item.audioUrl) || Boolean(item.audio?.soundType))
        );
        vid.muted = hasReplaced;
        vid.volume = hasReplaced ? 0 : 1.0;
        if (vid.paused && isPlaying) {
          vid.play().catch(() => {});
        }
      }
      const extEl = isVideoAudioSource ? externalAudioVideoRef.current : audioRef.current;
      if (extEl) {
        extEl.muted = false;
        extEl.volume = 1.0;
        if (extEl.paused && isPlaying) {
          extEl.play().catch(() => {});
        }
      }
    };
    window.addEventListener('multiscroll_user_gesture_unlock', unlockVideoAudioNow);
    if (autoplayMutedFallback) {
      window.addEventListener('pointerdown', unlockVideoAudioNow, { passive: true });
      window.addEventListener('touchstart', unlockVideoAudioNow, { passive: true });
      window.addEventListener('keydown', unlockVideoAudioNow, { passive: true });
    }
    return () => {
      window.removeEventListener('multiscroll_user_gesture_unlock', unlockVideoAudioNow);
      window.removeEventListener('pointerdown', unlockVideoAudioNow);
      window.removeEventListener('touchstart', unlockVideoAudioNow);
      window.removeEventListener('keydown', unlockVideoAudioNow);
    };
  }, [isActive, isMuted, autoplayMutedFallback, isMediaVideo, isPlaying, item.audio?.id, item.audio?.soundType, item.audioUrl, isVideoAudioSource, externalAudioSrc]);

  // Resilient stall recovery watchdog & automatic network-reconnect resume
  useEffect(() => {
    if (!isActive || !isMediaVideo || !videoSrc) return;
    const handleOnline = () => {
      if (videoHasError || isVideoBuffering) {
        setVideoHasError(false);
        setAutoRetryCount(0);
        setVideoRetryNonce((n) => n + 1);
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [isActive, isMediaVideo, videoSrc, videoHasError, isVideoBuffering]);

  useEffect(() => {
    if (!isActive || !isMediaVideo || !isVideoBuffering || videoHasError) {
      setShowVideoBufferingSpinner(false);
      return;
    }
    if (videoRef.current && videoRef.current.readyState >= 2) {
      setIsVideoBuffering(false);
      setShowVideoBufferingSpinner(false);
      return;
    }
    const spinnerDelayTimer = window.setTimeout(() => {
      if (videoRef.current && videoRef.current.readyState < 2) {
        setShowVideoBufferingSpinner(true);
      }
    }, 320);
    const softTimer = window.setTimeout(() => {
      if (videoRef.current && videoRef.current.readyState >= 1) {
        setIsVideoBuffering(false);
        setShowVideoBufferingSpinner(false);
      }
    }, 1500);
    const stallRecoveryTimer = window.setTimeout(() => {
      if (!videoRef.current || videoRef.current.readyState >= 2) return;
      if (
        videoSrc &&
        /^https?:\/\//i.test(videoSrc) &&
        !videoSrc.includes('/api/media-proxy')
      ) {
        const proxied = buildMediaProxyUrl(videoSrc);
        if (proxied && proxied !== videoSrc) {
          setVideoSrc(proxied);
          setAutoRetryCount((c) => c + 1);
          setVideoRetryNonce((n) => n + 1);
          return;
        }
      }
      if (autoRetryCount < 3) {
        const delayMs = 700 * Math.pow(2, autoRetryCount);
        setAutoRetryCount((c) => c + 1);
        if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = window.setTimeout(() => {
          retryTimerRef.current = null;
          setVideoRetryNonce((n) => n + 1);
        }, delayMs);
      } else {
        setIsVideoBuffering(false);
        setShowVideoBufferingSpinner(false);
      }
    }, 4500);
    return () => {
      window.clearTimeout(spinnerDelayTimer);
      window.clearTimeout(softTimer);
      window.clearTimeout(stallRecoveryTimer);
    };
  }, [isActive, isMediaVideo, isVideoBuffering, videoHasError, videoSrc, autoRetryCount]);

  const updateBufferedPercent = (v: HTMLVideoElement) => {
    try {
      const dur = v.duration;
      if (!Number.isFinite(dur) || dur <= 0 || v.buffered.length === 0) return;
      const t = v.currentTime || 0;
      let end = v.buffered.end(v.buffered.length - 1);
      for (let i = 0; i < v.buffered.length; i++) {
        if (t >= v.buffered.start(i) && t <= v.buffered.end(i)) {
          end = v.buffered.end(i);
          break;
        }
      }
      setBufferedPercent(Math.min(100, Math.round((end / dur) * 100)));
    } catch {}
  };

  const safePlayVideoEl = (el: HTMLVideoElement | null) => {
    if (!el) return;
    const p = el.play();
    if (p && typeof p.catch === 'function') {
      p.catch((err: any) => {
        const name = String(err?.name || '');
        const msg = String(err?.message || '').toLowerCase();
        if (name === 'AbortError' || msg.includes('aborted') || msg.includes('interrupted')) {
          return;
        }
        if ((name === 'NotAllowedError' || msg.includes('interact') || msg.includes('allowed')) && !el.muted) {
          el.muted = true;
          setAutoplayMutedFallback(true);
          el.play().catch(() => {});
        }
      });
    }
  };

  const buildMediaProxyUrl = (rawUrl?: string): string => {
    const raw = String(rawUrl || '').trim();
    if (!raw || raw.startsWith('blob:') || raw.startsWith('data:') || raw.includes('/api/media-proxy')) {
      return raw;
    }
    if (/^https?:\/\//i.test(raw)) {
      if (typeof window !== 'undefined' && raw.startsWith(window.location.origin)) {
        return raw;
      }
      return `/api/media-proxy?url=${encodeURIComponent(raw)}`;
    }
    return raw;
  };

  const handleImageFallback = (el: HTMLImageElement, finalFallback = categoryFallbackPoster) => {
    const currentSrc = el.getAttribute('src') || '';
    const step = Number(el.dataset.fallbackStep || '0');

    if (
      step < 1 &&
      /^https?:\/\//i.test(currentSrc) &&
      !currentSrc.includes('/api/media-proxy')
    ) {
      el.dataset.fallbackStep = '1';
      el.src = buildMediaProxyUrl(currentSrc);
      return;
    }

    if (step < 2 && currentSrc.startsWith('/uploads/')) {
      el.dataset.fallbackStep = '2';
      el.src = currentSrc.replace(/^\/uploads\//, '/cdn/media/');
      return;
    }

    if (step < 2 && currentSrc.startsWith('/cdn/media/')) {
      el.dataset.fallbackStep = '2';
      el.src = currentSrc.replace(/^\/cdn\/media\//, '/uploads/');
      return;
    }

    const cleanFinal =
      finalFallback && !isInvalidOrTruncatedDataUrl(finalFallback) && !isPlaceholderPosterUrl(finalFallback)
        ? finalFallback.trim()
        : categoryFallbackPoster;
    if (
      step < 3 &&
      cleanFinal &&
      cleanFinal !== '/logo.png' &&
      currentSrc !== cleanFinal
    ) {
      el.dataset.fallbackStep = '3';
      el.src = cleanFinal;
      return;
    }

    if (step < 4 && categoryFallbackPoster && currentSrc !== categoryFallbackPoster) {
      el.dataset.fallbackStep = '4';
      el.src = categoryFallbackPoster;
      return;
    }

    el.onerror = null;
    if (currentSrc !== '/logo.png') {
      el.src = '/logo.png';
    }
  };

  const handleDirectDownloadMedia = (rawUrl?: string, fileStem?: string) => {
    if (!planSpec.canDirectDownloadMedia) {
      onOpenSubscriptions?.();
      return;
    }
    const cleanUrl = String(rawUrl || '').trim();
    if (!cleanUrl) return;
    const href = /^https?:\/\//i.test(cleanUrl) && !cleanUrl.includes('/api/media-proxy')
      ? buildMediaProxyUrl(cleanUrl)
      : cleanUrl;
    const safeStem = (fileStem || item.title || 'multiscroll_media')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .slice(0, 32) || 'multiscroll_media';
    try {
      const a = document.createElement('a');
      a.href = href;
      a.download = safeStem;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      sound.playSFX('coin');
    } catch {
      // ignore download error in sandbox
    }
  };

  const cyclePlaybackRate = () => {
    if (!planSpec.canPlaybackControls) {
      onOpenSubscriptions?.();
      return;
    }
    const rates = [1, 1.25, 1.5, 2, 0.5];
    const idx = rates.indexOf(playbackRate);
    const next = rates[(idx + 1) % rates.length];
    setPlaybackRate(next);
    if (videoRef.current) videoRef.current.playbackRate = next;
    if (audioRef.current) audioRef.current.playbackRate = next;
    if (externalAudioVideoRef.current) externalAudioVideoRef.current.playbackRate = next;
    sound.playSFX('laser');
  };

  const toggleVideoPip = async () => {
    if (!planSpec.canPlaybackControls) {
      onOpenSubscriptions?.();
      return;
    }
    const v = videoRef.current;
    if (!v || typeof document === 'undefined') return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (typeof (v as any).requestPictureInPicture === 'function') {
        await (v as any).requestPictureInPicture();
      }
      sound.playSFX('coin');
    } catch {
      // ignore PiP denial
    }
  };

  const handleVideoStalled = (el: HTMLVideoElement | null) => {
    if (!el || !isActive || !isPlaying || videoHasError) return;
    setIsVideoBuffering(true);
    if (stallTimerRef.current) window.clearTimeout(stallTimerRef.current);
    stallTimerRef.current = window.setTimeout(() => {
      if (!el || !isActive || !isPlaying) return;
      if (el.readyState < 3 && autoRetryCount < 3) {
        if (el.currentTime > 0.5) lastStableTimeRef.current = el.currentTime;
        const proxied = buildMediaProxyUrl(videoSrc);
        if (proxied !== videoSrc) {
          setVideoSrc(proxied);
        }
        setAutoRetryCount((c) => c + 1);
        setVideoRetryNonce((n) => n + 1);
      } else {
        safePlayVideoEl(el);
      }
    }, 3200);
  };

  const handleVideoError = (e?: React.SyntheticEvent<HTMLVideoElement>) => {
    const el = e?.currentTarget;
    const errCode = el?.error?.code;
    // MEDIA_ERR_ABORTED (code 1) occurs during source changes or rapid feed swipes — never flag an error
    if (errCode === 1) {
      return;
    }
    if (el && el.currentTime > 0.5) {
      lastStableTimeRef.current = el.currentTime;
    }
    if (videoSrc && videoSrc.startsWith('blob:')) {
      if (
        typeof navigator !== 'undefined' &&
        navigator.onLine !== false &&
        item.mediaUrl &&
        !item.mediaUrl.startsWith('blob:') &&
        videoSrc !== item.mediaUrl
      ) {
        setIsVideoBuffering(true);
        setVideoSrc(item.mediaUrl);
        setVideoRetryNonce((n) => n + 1);
        return;
      }
      // Expired blob URL from a previous session cannot be recovered via retries
      setIsVideoBuffering(false);
      setVideoHasError(true);
      return;
    }
    if (item.id && (item.userBookmarked || (typeof navigator !== 'undefined' && navigator.onLine === false))) {
      offlineFavoritesDb
        .getCachedMediaUrls(item.id)
        .then(({ videoUrl, posterUrl }) => {
          if (posterUrl) setOfflinePosterOverride(posterUrl);
          if (videoUrl && videoUrl !== videoSrc) {
            setVideoHasError(false);
            setIsVideoBuffering(false);
            setVideoSrc(videoUrl);
            setVideoRetryNonce((n) => n + 1);
          }
        })
        .catch(() => {});
    }
    if (videoSrc) {
      triedVideoUrlsRef.current.add(videoSrc);
      const candidates: string[] = [];
      if (/^https?:\/\//i.test(videoSrc) && !videoSrc.includes('/api/media-proxy')) {
        const proxied = buildMediaProxyUrl(videoSrc);
        if (proxied && proxied !== videoSrc) candidates.push(proxied);
      }
      if (videoSrc.startsWith('/uploads/')) {
        candidates.push(videoSrc.replace(/^\/uploads\//, '/cdn/media/'));
      } else if (videoSrc.startsWith('/cdn/media/')) {
        candidates.push(videoSrc.replace(/^\/cdn\/media\//, '/uploads/'));
      }
      if (item.mediaUrl && item.mediaUrl !== videoSrc && !item.mediaUrl.startsWith('blob:')) {
        candidates.push(item.mediaUrl);
      }
      const nextCandidate = candidates.find((c) => c && !triedVideoUrlsRef.current.has(c));
      if (nextCandidate) {
        triedVideoUrlsRef.current.add(nextCandidate);
        setIsVideoBuffering(true);
        setVideoSrc(nextCandidate);
        setVideoRetryNonce((n) => n + 1);
        return;
      }
    }
    if (autoRetryCount < 3 && videoSrc) {
      const nextAttempt = autoRetryCount + 1;
      setAutoRetryCount(nextAttempt);
      setIsVideoBuffering(true);
      if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = window.setTimeout(() => {
        retryTimerRef.current = null;
        setVideoRetryNonce((n) => n + 1);
      }, 900 * Math.pow(2, nextAttempt - 1));
      return;
    }
    setIsVideoBuffering(false);
    setVideoHasError(true);
  };

  const formatMMSS = (sec: number) => {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m < 10 ? '0' : ''}${m}:${r < 10 ? '0' : ''}${r}`;
  };

  const isMusic = item.category === 'music' || item.type === 'audio_track';
  const isApp = item.type === 'playable_app' || item.category === 'apps' || Boolean(item.customAppConfig);
  const isGame = !isApp && item.type === 'playable_game';
  const isTextPost = item.type === 'text_post';
  const isGif = item.type === 'gif' || item.category === 'gifs' || /\.gif(\?.*)?$/i.test(item.mediaUrl);
  const isLiveStream = Boolean(item.isLive);
  const liveFeedVideoRef = useRef<HTMLVideoElement | null>(null);
  const [liveMediaStream, setLiveMediaStream] = useState<MediaStream | null>(() =>
    item.isLive ? getLiveStream(item.id) : null
  );
  const [liveFeedMessages, setLiveFeedMessages] = useState<
    Array<{ id: string; user: string; text: string; badge?: string; isAI?: boolean }>
  >(() => (item.liveMeta?.messages && item.liveMeta.messages.length > 0 ? item.liveMeta.messages : []));
  const [liveChatInput, setLiveChatInput] = useState<string>('');
  const [liveChatSafetyError, setLiveChatSafetyError] = useState<string | null>(null);
  const [liveFloatingHearts, setLiveFloatingHearts] = useState<Array<{ id: number; color: string; y: number }>>([]);
  const [liveViewersDisplay, setLiveViewersDisplay] = useState<number>(() => item.liveMeta?.viewers || 1);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState<boolean>(false);
  const [leaderboardEntries, setLeaderboardEntries] = useState<GameScoreEntry[]>([]);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState<boolean>(false);
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  useEffect(() => {
    if (!confirmDelete) return;
    const t = window.setTimeout(() => setConfirmDelete(false), 4000);
    return () => window.clearTimeout(t);
  }, [confirmDelete]);
  const [confirmBanAuthor, setConfirmBanAuthor] = useState<boolean>(false);
  const [reportFeedbackToast, setReportFeedbackToast] = useState<string | null>(null);
  const submittedScoreRef = useRef<number>(-1);
  const [isTipModalOpen, setIsTipModalOpen] = useState<boolean>(false);
  const [tipAmountEur, setTipAmountEur] = useState<number>(2);
  const [tipMessage, setTipMessage] = useState<string>('');
  const [tipGeoCurrency, setTipGeoCurrency] = useState<SupportedCurrencyCode>(
    () => detectLocalCurrencyClient().currency
  );
  const [tipCountryCode, setTipCountryCode] = useState<string>(
    () => detectLocalCurrencyClient().countryCode
  );
  const [postTipTotalEur, setPostTipTotalEur] = useState<number>(() => Number(item.tipTotalEur) || 0);
  const [tipSuccessFeedback, setTipSuccessFeedback] = useState<string | null>(null);

  useEffect(() => {
    setPostTipTotalEur(Number(item.tipTotalEur) || 0);
    setTipSuccessFeedback(null);
  }, [item.id, item.tipTotalEur]);

  useEffect(() => {
    let mounted = true;
    fetchGeoCurrency()
      .then((geo) => {
        if (!mounted) return;
        setTipGeoCurrency(geo.currency);
        setTipCountryCode(geo.countryCode);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const localizedBaseTitle = item.title && item.title.trim() ? localizeTitleAndText(item.title, currentLang) : '';
  const cleanedRawCaption = (() => {
    const c = (item.caption || '').replace(/#+/g, '').replace(/\s{2,}/g, ' ').trim();
    const t = (item.title || '').replace(/#+/g, '').replace(/\s{2,}/g, ' ').trim();
    return c && c !== t ? c : '';
  })();
  const titleTrans = useAutoTranslatedText(localizedBaseTitle, currentLang, Boolean(localizedBaseTitle));
  const captionTrans = useAutoTranslatedText(cleanedRawCaption, currentLang, Boolean(cleanedRawCaption));
  const sigPreset = getSignaturePreset(displayAuthor.signatureStyle);
  const formattedSignature = formatUserSignature({
    signature: displayAuthor.signature,
    username: displayAuthor.username,
    name: displayAuthor.name,
  });

  useEffect(() => {
    if (!isLiveStream) return;
    const syncStream = () => {
      setLiveMediaStream(getLiveStream(item.id));
    };
    syncStream();
    const unsub = subscribeLiveStreams(syncStream);
    return unsub;
  }, [isLiveStream, item.id]);

  useEffect(() => {
    const vid = liveFeedVideoRef.current;
    if (!vid) return;
    if (liveMediaStream && isActive) {
      if (vid.srcObject !== liveMediaStream) {
        vid.srcObject = liveMediaStream;
      }
      vid.muted = isMuted;
      vid.play().catch(() => {});
    } else {
      vid.srcObject = null;
    }
  }, [liveMediaStream, isActive, isMuted]);

  const spawnVisualHeart = () => {
    const colors = ['#f43f5e', '#f97316', '#facc15', '#38bdf8', '#a855f7'];
    const id = Date.now() + Math.random();
    setLiveFloatingHearts((prev) => [
      ...prev.slice(-10),
      { id, color: colors[Math.floor(Math.random() * colors.length)], y: Math.floor(Math.random() * 55) },
    ]);
    setTimeout(() => {
      setLiveFloatingHearts((prev) => prev.filter((h) => h.id !== id));
    }, 1500);
  };

  useEffect(() => {
    if (!isLiveStream || !isActive || item.liveMeta?.status === 'ended') return;
    const room = `live:${item.id}`;
    realtimeClient.joinRoom(room);

    const unsubViewers = realtimeClient.on('live:viewers', (payload) => {
      if (payload?.postId === item.id && typeof payload.viewers === 'number') {
        setLiveViewersDisplay(Math.max(1, payload.viewers));
      }
    });
    const unsubChat = realtimeClient.on('live:chat', (payload) => {
      if (payload?.postId !== item.id || !payload?.message) return;
      const m = payload.message;
      setLiveFeedMessages((prev) => {
        if (prev.some((x) => x.id === m.id)) return prev;
        return [
          ...prev.slice(-24),
          {
            id: String(m.id || Date.now()),
            user: String(m.user || 'Spectateur'),
            text: String(m.text || ''),
            badge: m.badge,
          },
        ];
      });
    });
    const unsubHeart = realtimeClient.on('live:heart', (payload) => {
      if (payload?.postId === item.id) {
        spawnVisualHeart();
      }
    });
    const unsubMod = realtimeClient.on('moderation:blocked', (payload) => {
      if (payload?.reason) setLiveChatSafetyError(String(payload.reason));
    });

    return () => {
      realtimeClient.leaveRoom(room);
      unsubViewers();
      unsubChat();
      unsubHeart();
      unsubMod();
    };
  }, [isLiveStream, isActive, item.id, item.liveMeta?.status]);

  const spawnLiveHeart = () => {
    sound.playSFX('laser');
    spawnVisualHeart();
    realtimeClient.sendSignal('live:heart', {
      room: `live:${item.id}`,
      user: currentUser?.username || 'viewer',
    });
  };

  const handleSendLiveFeedChat = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const txt = liveChatInput.trim();
    if (!txt) return;
    if (isGuest) {
      onRequireAuth?.();
      return;
    }
    const modCheck = sanitizeInappropriateWords(txt);
    if (modCheck.blockedDangerous) {
      sound.playSFX('laser');
      setLiveChatSafetyError(
        modCheck.reason || translate(currentLang, 'fiLiveSafetyBlocked')
      );
      return;
    }
    const rate = checkClientRateLimit(`live_feed_chat_${item.id}`, 1200);
    if (!rate.allowed) {
      setLiveChatSafetyError(
        translateVars(currentLang, 'fiWaitSecondsResend', { s: rate.waitSeconds })
      );
      return;
    }
    setLiveChatSafetyError(
      modCheck.hadChanges ? translate(currentLang, 'fiWordMaskedNotice') : null
    );
    const me = currentUser || storage.getUserAccount();
    const senderChosenName =
      (me?.name && me.name.trim()) || me?.username || translate(currentLang, 'fiSpectatorFallback');
    realtimeClient.sendSignal('live:chat', {
      room: `live:${item.id}`,
      user: senderChosenName,
      displayName: senderChosenName,
      text: modCheck.sanitized,
      badge: translate(currentLang, 'fiLiveBadgeShort'),
    });
    setLiveChatInput('');
    sound.playSFX('coin');
  };

  const [gifSpeed, setGifSpeed] = useState<number>(1);
  const [activeSlideIdx, setActiveSlideIdx] = useState<number>(0);
  const [showSpeakerNotes, setShowSpeakerNotes] = useState<boolean>(false);
  const [isPresentationFullscreen, setIsPresentationFullscreen] = useState<boolean>(false);
  const [isWebExportOpen, setIsWebExportOpen] = useState<boolean>(false);

  // Use the real presentation slides from item.presentationMeta (no fake pre-installed 4-slide fallback)
  const resolvedPresentation: PresentationMeta | null = isPresentation
    ? item.presentationMeta && Array.isArray(item.presentationMeta.slides) && item.presentationMeta.slides.length > 0
      ? item.presentationMeta
      : {
          deckTitle: item.title || formatDateTitle(currentLang, item.createdAt),
          authorName: item.author?.name || translate(currentLang, 'creatorLabel'),
          slidesCount: 1,
          topic: '',
          slides: [
            {
              id: `${item.id}_s1`,
              slideNumber: 1,
              title: item.title || formatDateTitle(currentLang, item.createdAt),
              bodyText: item.caption || undefined,
              imageUrl: item.mediaUrl && item.mediaUrl !== '/logo.png' ? item.mediaUrl : undefined,
              sections: [],
            },
          ],
        }
    : null;

  // Reset slide index on item change
  useEffect(() => {
    setActiveSlideIdx(0);
    setShowSpeakerNotes(false);
    setIsPresentationFullscreen(false);
  }, [item.id]);

  // Keyboard navigation for presentation slides & fullscreen diaporama
  useEffect(() => {
    if (!isActive || !isPresentation || !resolvedPresentation) return;
    const handlePresentationKeys = (e: KeyboardEvent) => {
      if (['input', 'textarea'].includes((e.target as HTMLElement).tagName.toLowerCase())) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        setActiveSlideIdx((prev) => Math.min(resolvedPresentation.slides.length - 1, prev + 1));
        sound.playSFX('laser');
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setActiveSlideIdx((prev) => Math.max(0, prev - 1));
        sound.playSFX('laser');
      } else if (e.key === 'Escape' && isPresentationFullscreen) {
        e.preventDefault();
        setIsPresentationFullscreen(false);
      }
    };
    window.addEventListener('keydown', handlePresentationKeys);
    return () => window.removeEventListener('keydown', handlePresentationKeys);
  }, [isActive, isPresentation, resolvedPresentation, isPresentationFullscreen]);

  // Spacebar toggles Play/Pause in place on non-game/non-app media items (never advances or restarts)
  useEffect(() => {
    if (!isActive || isGame || isApp) return;
    const handleMediaSpace = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const tag = target.tagName.toLowerCase();
      if (['input', 'textarea', 'select', 'button'].includes(tag) || target.isContentEditable) return;
      if (e.key === ' ') {
        e.preventDefault();
        togglePlayPauseRef.current();
      }
    };
    window.addEventListener('keydown', handleMediaSpace);
    return () => window.removeEventListener('keydown', handleMediaSpace);
  }, [isActive, isGame, isApp]);

  // Playable In-Feed Game State
  const [gameLane, setGameLane] = useState<number>(1);
  const [gameScore, setGameScore] = useState<number>(0);
  const [personalBest, setPersonalBest] = useState<number>(() =>
    isGame ? getGamePersonalBest(item.id) : 0
  );
  const [recordToast, setRecordToast] = useState<string | null>(null);
  const notifiedRecordThisRunRef = useRef<boolean>(false);
  const [gameIsOver, setGameIsOver] = useState<boolean>(false);
  const [gameRestartNonce, setGameRestartNonce] = useState<number>(0);
  const [gravityState, setGravityState] = useState<'floor' | 'ceiling'>('floor');
  const [paddleX, setPaddleX] = useState<number>(140);
  const [flappyJumpTrigger, setFlappyJumpTrigger] = useState<number>(0);
  const [slashTrigger, setSlashTrigger] = useState<{ track: number; time: number } | null>(null);

  const gameCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameLaneRef = useRef<number>(1);
  const gameIsOverRef = useRef<boolean>(false);
  const gravityStateRef = useRef<'floor' | 'ceiling'>('floor');
  const paddleXRef = useRef<number>(140);
  const shootLaserTriggerRef = useRef<number>(0);
  const proceduralGameStateRef = useRef<ProceduralGameState | null>(null);

  // In-Feed Live Camera Filter Testing with Explicit Authorization & 6 AI Publishing
  const [isInFeedCamActive, setIsInFeedCamActive] = useState<boolean>(false);
  const [inFeedCamError, setInFeedCamError] = useState<string | null>(null);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean>(false);
  const [cameraPromptDecision, setCameraPromptDecision] = useState<'pending' | 'accepted' | 'declined'>('pending');
  const [publishedSuccessToast, setPublishedSuccessToast] = useState<string | null>(null);
  const [isPublishingWith6AI, setIsPublishingWith6AI] = useState<boolean>(false);
  const inFeedVideoRef = useRef<HTMLVideoElement | null>(null);
  const inFeedStreamRef = useRef<MediaStream | null>(null);
  const inFeedOpticalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const inFeedFilterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const inFeedWebglCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const inFeedFaceAnchorRef = useRef<FaceAnchor>({ x: 0.5, y: 0.44, scale: 1 });

  const isFilterItem = (Boolean(item.filterApplied) || Boolean(item.customFilterConfig)) && (
    item.id.startsWith('filt_cam_') ||
    item.id.startsWith('gen_filt_') ||
    (item.category === 'camera' && Boolean(item.customFilterConfig) && !item.id.startsWith('filt_6ai_')) ||
    (item.type !== 'photo' && (item.category as string) !== 'images')
  );

  const requestCameraPermissionAndStart = async () => {
    try {
      if (inFeedStreamRef.current) {
        inFeedStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 1280 } },
        audio: false,
      });
      inFeedStreamRef.current = stream;
      setHasCameraPermission(true);
      setCameraPromptDecision('accepted');
      setIsInFeedCamActive(true);
      setInFeedCamError(null);
      sound.playSFX('laser');
      if (inFeedVideoRef.current) {
        inFeedVideoRef.current.srcObject = stream;
        inFeedVideoRef.current.play().catch(() => {});
      }
    } catch {
      setInFeedCamError(translate(currentLang, 'camDeniedErr'));
      setCameraPromptDecision('declined');
    }
  };

  const stopInFeedCamera = () => {
    if (inFeedStreamRef.current) {
      inFeedStreamRef.current.getTracks().forEach((t) => t.stop());
      inFeedStreamRef.current = null;
    }
    if (inFeedVideoRef.current) {
      inFeedVideoRef.current.srcObject = null;
    }
    setIsInFeedCamActive(false);
    setCameraPromptDecision('declined');
  };

  // Capture frame, download to user device, and publish directly with 6 AI collective
  const handleCaptureAndPublishWith6AI = async () => {
    if (isGuest) {
      onRequireAuth?.();
      return;
    }
    if (isPublishingWith6AI) return;
    setIsPublishingWith6AI(true);
    sound.playShutterSound();
    if (!saveData) {
      const burstId = ++burstSeqRef.current;
      const cx = Math.round((stageMetrics.stageWidth || 320) / 2);
      const cy = Math.round((stageMetrics.stageHeight || 540) / 2);
      setHeartBursts((prev) => [...prev.slice(-4), { id: burstId, x: cx, y: cy, tiltDeg: -10 }]);
      const bt = window.setTimeout(() => {
        setHeartBursts((prev) => prev.filter((b) => b.id !== burstId));
      }, 920);
      burstTimersRef.current.push(bt);
    }

    let capturedDataUrl = item.mediaUrl;
    if (inFeedVideoRef.current) {
      try {
        const v = inFeedVideoRef.current;
        const c = document.createElement('canvas');
        c.width = v.videoWidth || 720;
        c.height = v.videoHeight || 1280;
        const ctx = c.getContext('2d');
        if (ctx) {
          const filterConfig = item.customFilterConfig || parseFilterPrompt(item.filterApplied || item.title);
          if (filterConfig.lensShader && filterConfig.lensShader !== 'normal') {
            applyOpticalLensShader(v, ctx, c.width, c.height, filterConfig, inFeedFaceAnchorRef.current, true, 1);
          } else {
            ctx.translate(c.width, 0);
            ctx.scale(-1, 1);
            ctx.filter = getFilterCss(item.filterApplied) || 'none';
            ctx.drawImage(v, 0, 0, c.width, c.height);
          }

          // Reset transform for drawing procedural AR filter overlays
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.filter = 'none';
          renderARFilterCanvas(ctx, c.width, c.height, filterConfig, 1, inFeedFaceAnchorRef.current);
          if (inFeedWebglCanvasRef.current) {
            try {
              ctx.drawImage(inFeedWebglCanvasRef.current, 0, 0, c.width, c.height);
            } catch {}
          }
          // MultiScroll Aero Watermark
          ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.font = 'bold 20px monospace';
          ctx.shadowBlur = 4;
          ctx.shadowColor = '#000000';
          ctx.fillText(
            `MultiScroll · ${item.filterApplied || translate(currentLang, 'fiBadgeArFilter')} · 6 IA`,
            24,
            c.height - 30
          );

          capturedDataUrl = c.toDataURL('image/jpeg', 0.92);
        }
      } catch (err) {
        console.warn('Erreur capture frame canvas:', err);
      }
    }

    // Direct automatic download of the captured photo to user's device/gallery
    try {
      const safeTitle = (item.filterApplied || item.title || 'filtre').toLowerCase().replace(/[^a-z0-9]/gi, '_');
      const dlLink = document.createElement('a');
      dlLink.download = `multiscroll_photo_${safeTitle}_${Date.now()}.jpg`;
      dlLink.href = capturedDataUrl;
      document.body.appendChild(dlLink);
      dlLink.click();
      document.body.removeChild(dlLink);
    } catch (e) {
      console.warn('Auto download error:', e);
    }

    let finalMediaUrl = capturedDataUrl;
    try {
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: `filter_capture_${Date.now()}.jpg`,
          fileData: capturedDataUrl,
        }),
      });
      if (res.ok) {
        const resData = await res.json();
        if (resData.url) finalMediaUrl = resData.url;
      }
    } catch (err) {
      console.warn('Upload fallback to dataUrl:', err);
    }

    const curAcc = storage.getUserAccount();
    const authorName = currentUser?.name || curAcc?.name || translate(currentLang, 'creatorLabel');
    const filterLabel = item.filterApplied || localizeTitleAndText(item.title, currentLang) || '';
    const dateTitle = formatDateTitle(currentLang);

    const newFilterPost: MediaItem = {
      id: `filt_6ai_${Date.now()}`,
      type: 'photo',
      category: 'camera',
      title: dateTitle,
      caption: '',
      tags: ['AR', '6AI', 'MultiScroll', 'Public'],
      visibility: 'public',
      author: {
        name: authorName,
        username: currentUser?.username || curAcc?.username || 'creator',
        avatar: sanitizeAvatar(currentUser?.avatar || curAcc?.avatar, currentUser?.provider || curAcc?.provider),
        authorId: currentUser?.id || curAcc?.id,
        authorUid: currentUser?.firebaseUid || curAcc?.firebaseUid,
        verified: true,
      },
      mediaUrl: finalMediaUrl,
      posterUrl: finalMediaUrl,
      duration: 15,
      isUserUploaded: true,
      filterApplied: filterLabel || undefined,
      likes: 0,
      commentsCount: 0,
      bookmarksCount: 0,
      sharesCount: 0,
      userLiked: false,
      comments: [],
      createdAt: new Date().toISOString(),
      audio: {
        id: `aud_filt_${Date.now()}`,
        title: dateTitle,
        artist: authorName,
        soundType: 'synth',
      },
    };

    // Save locally and persist to server
    storage.saveUserPost(newFilterPost);
    try {
      fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newFilterPost),
      }).catch(() => {});
    } catch {}

    setIsPublishingWith6AI(false);
    setPublishedSuccessToast(`📸 ${translate(currentLang, 'arCapturedToast')}`);
    setTimeout(() => {
      setPublishedSuccessToast(null);
    }, 4500);
  };

  // Immediately deactivate webcam hardware on scroll, navigation, unmount, or when inactive
  useEffect(() => {
    const handleStopAll = () => {
      if (inFeedStreamRef.current) {
        inFeedStreamRef.current.getTracks().forEach((t) => t.stop());
        inFeedStreamRef.current = null;
      }
      if (inFeedVideoRef.current) {
        inFeedVideoRef.current.srcObject = null;
      }
      setIsInFeedCamActive(false);
      setCameraPromptDecision('declined');
    };
    window.addEventListener('multiscroll_stop_all_cameras', handleStopAll);
    return () => {
      window.removeEventListener('multiscroll_stop_all_cameras', handleStopAll);
      if (inFeedStreamRef.current) {
        inFeedStreamRef.current.getTracks().forEach((t) => t.stop());
        inFeedStreamRef.current = null;
      }
      if (inFeedVideoRef.current) {
        inFeedVideoRef.current.srcObject = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!isActive) {
      if (isInFeedCamActive) {
        stopInFeedCamera();
      }
      setCameraPromptDecision('pending');
    }
  }, [isActive, isInFeedCamActive]);

  useEffect(() => {
    if (isInFeedCamActive && inFeedStreamRef.current && inFeedVideoRef.current) {
      inFeedVideoRef.current.srcObject = inFeedStreamRef.current;
      inFeedVideoRef.current.play().catch(() => {});
    }
  }, [isInFeedCamActive]);

  // Cinema Feature Film State (strictly enforced > 20 min rule)
  const isFilm = isStrictFilmPost(item);
  const filmMinutes = Math.max(
    21,
    item.filmDurationMinutes ||
      (videoDurationSec > 1200 ? Math.round(videoDurationSec / 60) : 0) ||
      ((item.duration || 0) > 1200 ? Math.round((item.duration || 0) / 60) : 0) ||
      (item.gameOrFilmMeta?.triviaOrQuote?.includes('166') ? 166 : 124)
  );
  const totalFilmSeconds =
    isMediaVideo && Number.isFinite(videoDurationSec) && videoDurationSec > 1200
      ? Math.round(videoDurationSec)
      : filmMinutes * 60;
  const [filmCurrentSeconds, setFilmCurrentSeconds] = useState<number>(0);

  const formatFilmTimestamp = (totalSec: number) => {
    const s = Math.floor(Math.max(0, totalSec));
    const hours = Math.floor(s / 3600);
    const minutes = Math.floor((s % 3600) / 60);
    const seconds = s % 60;
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  };

  useEffect(() => {
    gameLaneRef.current = gameLane;
  }, [gameLane]);
  useEffect(() => {
    gameIsOverRef.current = gameIsOver;
  }, [gameIsOver]);
  useEffect(() => {
    gravityStateRef.current = gravityState;
  }, [gravityState]);
  useEffect(() => {
    paddleXRef.current = paddleX;
  }, [paddleX]);

  // Fallback Cinema timer ticker only when Film doesn't have an active video duration
  useEffect(() => {
    if (!isActive || !isPlaying || !isFilm || (isMediaVideo && videoDurationSec > 10)) return;
    let cinemaWatchedSec = 0;
    const interval = setInterval(() => {
      cinemaWatchedSec += 1;
      setFilmCurrentSeconds((prev) => (prev >= totalFilmSeconds ? 0 : prev + 1));
      if (cinemaWatchedSec >= 2) {
        dispatchSeriesWatchedSignal('watch_film');
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [isActive, isPlaying, isFilm, isMediaVideo, videoDurationSec, totalFilmSeconds]);

  // Active viewing/playback monitor for ALL feed content (videos, films, music, photos, GIFs, games, apps, filters, slides) so series sync equally everywhere
  useEffect(() => {
    if (!isActive) return;
    if ((isMediaVideo || isFilm) && videoHasError) return;
    const watchReason: 'watch_video' | 'watch_film' | 'watch_content' =
      isFilm || item.category === 'films'
        ? 'watch_film'
        : isMediaVideo
          ? 'watch_video'
          : 'watch_content';

    let activePlaySeconds = 0;
    const monitorId = window.setInterval(() => {
      if (seriesDayCompletedAckRef.current) return;
      const vid = videoRef.current;
      if (isMediaVideo && vid && !isFilm) {
        if ((!vid.paused && !vid.ended && vid.readyState >= 2) || isPlaying) {
          activePlaySeconds += 1;
        }
      } else {
        activePlaySeconds += 1;
      }
      if (activePlaySeconds >= 2) {
        dispatchSeriesWatchedSignal(watchReason);
      }
    }, 900);
    return () => window.clearInterval(monitorId);
  }, [isActive, isPlaying, isMediaVideo, isFilm, isLiveStream, isGame, isApp, videoHasError, item.id, item.category]);

  const restartCurrentGame = () => {
    sound.playSFX('levelup');
    setGameIsOver(false);
    gameIsOverRef.current = false;
    setGameScore(0);
    setGameLane(1);
    setGravityState('floor');
    setPaddleX(140);
    proceduralGameStateRef.current = null;
    setGameRestartNonce((n) => n + 1);
  };

  // Keyboard controls for game
  useEffect(() => {
    if (!isActive || !isGame) return;
    const handleGameKeys = (e: KeyboardEvent) => {
      if (['input', 'textarea'].includes((e.target as HTMLElement).tagName.toLowerCase())) return;
      const gType = item.gameType || 'cyber_runner';

      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'z') {
        e.preventDefault();
        sound.playSFX('laser');
        if (gType === 'custom_procedural' && proceduralGameStateRef.current) {
          handleProceduralAction(
            proceduralGameStateRef.current,
            item.customGameConfig || { title: item.title, genre: translate(currentLang, 'gameLabel'), playerColor: '#f59e0b', speed: 1, difficulty: 'normal', gameType: 'custom_procedural' },
            'up',
            (pts) => setGameScore((s) => s + pts)
          );
        }
      } else if (e.key === 'ArrowDown' || e.key === 's') {
        e.preventDefault();
        sound.playSFX('laser');
        if (gType === 'custom_procedural' && proceduralGameStateRef.current) {
          handleProceduralAction(
            proceduralGameStateRef.current,
            item.customGameConfig || { title: item.title, genre: translate(currentLang, 'gameLabel'), playerColor: '#f59e0b', speed: 1, difficulty: 'normal', gameType: 'custom_procedural' },
            'down',
            (pts) => setGameScore((s) => s + pts)
          );
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'q') {
        e.preventDefault();
        sound.playSFX('laser');
        setGameLane((prev) => Math.max(0, prev - 1));
        setPaddleX((prev) => Math.max(20, prev - 35));
        setSlashTrigger({ track: 0, time: Date.now() });
        if (gType === 'custom_procedural' && proceduralGameStateRef.current) {
          handleProceduralAction(
            proceduralGameStateRef.current,
            item.customGameConfig || { title: item.title, genre: translate(currentLang, 'gameLabel'), playerColor: '#f59e0b', speed: 1, difficulty: 'normal', gameType: 'custom_procedural' },
            'left',
            (pts) => setGameScore((s) => s + pts)
          );
        }
      } else if (e.key === 'ArrowRight' || e.key === 'd') {
        e.preventDefault();
        sound.playSFX('laser');
        setGameLane((prev) => Math.min(2, prev + 1));
        setPaddleX((prev) => Math.min(340 - 75, prev + 35));
        setSlashTrigger({ track: 2, time: Date.now() });
        if (gType === 'custom_procedural' && proceduralGameStateRef.current) {
          handleProceduralAction(
            proceduralGameStateRef.current,
            item.customGameConfig || { title: item.title, genre: translate(currentLang, 'gameLabel'), playerColor: '#f59e0b', speed: 1, difficulty: 'normal', gameType: 'custom_procedural' },
            'right',
            (pts) => setGameScore((s) => s + pts)
          );
        }
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (gType === 'custom_procedural' && proceduralGameStateRef.current) {
          handleProceduralAction(
            proceduralGameStateRef.current,
            item.customGameConfig || { title: item.title, genre: translate(currentLang, 'gameLabel'), playerColor: '#f59e0b', speed: 1, difficulty: 'normal', gameType: 'custom_procedural' },
            'action',
            (pts) => setGameScore((s) => s + pts)
          );
        } else if (gType === 'graviton_runner') {
          sound.playSFX('laser');
          setGravityState((prev) => (prev === 'floor' ? 'ceiling' : 'floor'));
        } else if (gType === 'flappy_cosmic') {
          sound.playSFX('laser');
          setFlappyJumpTrigger((t) => t + 1);
        } else if (gType === 'space_shooter') {
          sound.playSFX('laser');
          shootLaserTriggerRef.current = Date.now();
        } else if (gType === 'ninja_slash') {
          sound.playSFX('laser');
          setSlashTrigger({ track: 1, time: Date.now() });
        } else {
          sound.playSFX('coin');
          setGameScore((s) => s + 10);
        }
      }
    };
    window.addEventListener('keydown', handleGameKeys);
    return () => window.removeEventListener('keydown', handleGameKeys);
  }, [isActive, isGame, item.gameType, item.customGameConfig]);

  // Universal procedural filter CSS
  const getFilterCss = (filterName?: string) => {
    return getEngineFilterCss(item.customFilterConfig || filterName);
  };

  // Dedicated In-Feed Procedural AR Face Filter Engine with FaceDetector tracking & optical lens shaders
  useEffect(() => {
    if (!isInFeedCamActive) {
      inFeedFaceAnchorRef.current = { x: 0.5, y: 0.44, scale: 1 };
      return;
    }
    let cancelled = false;
    const pollId = window.setInterval(async () => {
      if (cancelled || !inFeedVideoRef.current) return;
      const detected = await detectFaceAnchor(inFeedVideoRef.current, true);
      if (cancelled) return;
      const target = detected || { x: 0.5, y: 0.44, scale: 1 };
      const cur = inFeedFaceAnchorRef.current;
      inFeedFaceAnchorRef.current = {
        x: cur.x + (target.x - cur.x) * 0.35,
        y: cur.y + (target.y - cur.y) * 0.35,
        scale: cur.scale + (target.scale - cur.scale) * 0.3,
      };
    }, 120);
    return () => {
      cancelled = true;
      window.clearInterval(pollId);
    };
  }, [isInFeedCamActive]);

  useEffect(() => {
    if (!isInFeedCamActive && !isFilterItem) return;
    const canvas = inFeedFilterCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let animId: number;
    let frame = 0;
    const filterConfig = item.customFilterConfig || parseFilterPrompt(item.filterApplied || item.title);

    const renderLoop = () => {
      frame++;
      if (saveData && frame % 4 !== 0) {
        animId = requestAnimationFrame(renderLoop);
        return;
      }
      const targetW = canvas.clientWidth || 360;
      const targetH = canvas.clientHeight || 480;
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      const optCanvas = inFeedOpticalCanvasRef.current;
      if (
        optCanvas &&
        isInFeedCamActive &&
        inFeedVideoRef.current &&
        inFeedVideoRef.current.readyState >= 2 &&
        filterConfig.lensShader &&
        filterConfig.lensShader !== 'normal'
      ) {
        const octx = optCanvas.getContext('2d');
        if (octx) {
          if (optCanvas.width !== targetW || optCanvas.height !== targetH) {
            optCanvas.width = targetW;
            optCanvas.height = targetH;
          }
          applyOpticalLensShader(
            inFeedVideoRef.current,
            octx,
            optCanvas.width,
            optCanvas.height,
            filterConfig,
            inFeedFaceAnchorRef.current,
            true,
            frame
          );
        }
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      renderARFilterCanvas(ctx, canvas.width, canvas.height, filterConfig, frame, inFeedFaceAnchorRef.current);
      animId = requestAnimationFrame(renderLoop);
    };
    animId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(animId);
  }, [isInFeedCamActive, isFilterItem, cameraPromptDecision, item.customFilterConfig, item.filterApplied, item.title, saveData]);

  const hasCustomHtmlGame = Boolean(item.customGameConfig?.customHtml);

  const withMuteBridgeHtml = (rawHtml: string): string => {
    const resolvedHtml = resolveSandboxVendorScripts(rawHtml);
    if (!resolvedHtml || resolvedHtml.includes('multiscroll-mute-bridge')) return resolvedHtml;
    const bridge = `<script id="multiscroll-mute-bridge">(function(){window.__msMuted=${isMuted ? 'true' : 'false'};var ctxs=[];var OrigAC=window.AudioContext||window.webkitAudioContext;if(OrigAC&&!OrigAC.__msWrapped){var WrappedAC=function(){var inst=new OrigAC();ctxs.push(inst);if(window.__msMuted&&inst.state==='running'){try{inst.suspend();}catch(e){}}return inst;};WrappedAC.prototype=OrigAC.prototype;WrappedAC.__msWrapped=true;try{window.AudioContext=WrappedAC;}catch(e){}try{window.webkitAudioContext=WrappedAC;}catch(e){}}window.addEventListener('message',function(ev){if(ev&&ev.data&&ev.data.type==='multiscroll_mute'){window.__msMuted=Boolean(ev.data.muted);ctxs.forEach(function(c){try{if(window.__msMuted&&c.state==='running')c.suspend();else if(!window.__msMuted&&c.state==='suspended')c.resume();}catch(e){}});try{document.querySelectorAll('audio,video').forEach(function(m){m.muted=window.__msMuted;});}catch(e){}}});})();</script>`;
    if (/<head[^>]*>/i.test(resolvedHtml)) {
      return resolvedHtml.replace(/<head([^>]*)>/i, `<head$1>${bridge}`);
    }
    return bridge + resolvedHtml;
  };

  // Forward mute state in real time to 6-AI HTML5 game & app iframes
  useEffect(() => {
    if (!isActive || (!isGame && !isApp) || (!hasCustomHtmlGame && !isApp)) return;
    const sendMute = () => {
      try {
        gameIframeRef.current?.contentWindow?.postMessage(
          { type: 'multiscroll_mute', muted: isMuted },
          '*'
        );
      } catch {
        // ignore sandbox frame timing
      }
    };
    sendMute();
    const timer = window.setTimeout(sendMute, 180);
    return () => window.clearTimeout(timer);
  }, [isActive, isGame, isApp, hasCustomHtmlGame, isMuted, gameRestartNonce]);

  const submitCurrentGameScore = async (finalScore: number) => {
    if (!isGame || finalScore <= 0 || isGuest || submittedScoreRef.current >= finalScore) return;
    submittedScoreRef.current = finalScore;
    const acc = currentUser || storage.getUserAccount();
    try {
      await fetch(`/api/games/${encodeURIComponent(item.id)}/score`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          score: finalScore,
          uid: acc.firebaseUid || acc.id,
          username: acc.username,
          displayName: acc.name,
          avatar: sanitizeAvatar(acc.avatar, acc.provider),
        }),
      });
    } catch {
      // ignore network score error
    }
    submitGameScoreToFirestore(item.id, acc, finalScore).catch(() => {});
    setTimeout(() => {
      loadLeaderboard();
    }, 350);
  };

  const loadLeaderboard = async () => {
    setLoadingLeaderboard(true);
    try {
      const [srvList, fsList] = await Promise.all([
        fetch(`/api/games/${encodeURIComponent(item.id)}/leaderboard`)
          .then((r) => (r.ok ? r.json() : { leaderboard: [] }))
          .then((d) => (Array.isArray(d?.leaderboard) ? (d.leaderboard as GameScoreEntry[]) : []))
          .catch(() => []),
        fetchGameLeaderboardFromFirestore(item.id, 15).catch(() => []),
      ]);
      const byUser = new Map<string, GameScoreEntry>();
      for (const entry of [...srvList, ...fsList]) {
        const key = (entry.username || entry.uid || '').toLowerCase();
        if (!key) continue;
        const prev = byUser.get(key);
        if (!prev || entry.score > prev.score) {
          byUser.set(key, entry);
        }
      }
      setLeaderboardEntries(
        Array.from(byUser.values())
          .sort((a, b) => b.score - a.score)
          .slice(0, 15)
      );
    } finally {
      setLoadingLeaderboard(false);
    }
  };

  const [isMultiplayerOpen, setIsMultiplayerOpen] = useState<boolean>(false);
  const [mpRoom, setMpRoom] = useState<MultiplayerRoomState | null>(null);
  const mpRoomRef = useRef<MultiplayerRoomState | null>(null);
  useEffect(() => {
    mpRoomRef.current = mpRoom;
  }, [mpRoom]);
  const [mpAutoJoinCode, setMpAutoJoinCode] = useState<string | null>(null);
  const [mpErrorMsg, setMpErrorMsg] = useState<string | null>(null);
  const lastMpScoreSentRef = useRef<number>(0);

  const getStableMpUsername = () => {
    if (currentUser?.username && currentUser.username !== 'invite') {
      return currentUser.username;
    }
    try {
      const existing = sessionStorage.getItem('multiscroll_mp_guest_handle');
      if (existing) return existing;
      const created = `joueur_${Math.floor(100 + Math.random() * 899)}`;
      sessionStorage.setItem('multiscroll_mp_guest_handle', created);
      return created;
    } catch {
      return 'joueur';
    }
  };

  const [isRecordingClip, setIsRecordingClip] = useState<boolean>(false);
  const [clipElapsedSec, setClipElapsedSec] = useState<number>(0);
  const [exportedClip, setExportedClip] = useState<ClipExportResult | null>(null);
  const exportedClipUrlRef = useRef<string | null>(null);
  const [clipErrorMsg, setClipErrorMsg] = useState<string | null>(null);
  const clipRecorderRef = useRef<ClipRecorderHandle | null>(null);

  const revokePreviousClipUrl = () => {
    if (exportedClipUrlRef.current) {
      try {
        URL.revokeObjectURL(exportedClipUrlRef.current);
      } catch {
        // ignore
      }
      exportedClipUrlRef.current = null;
    }
  };

  const toggleWatermarkedClipRecord = () => {
    if (isRecordingClip) {
      clipRecorderRef.current?.stop();
      return;
    }
    revokePreviousClipUrl();
    setExportedClip(null);
    setClipErrorMsg(null);
    setClipElapsedSec(0);
    setIsRecordingClip(true);
    sound.playSFX('coin');

    const activeFilterConf = isFilterItem
      ? item.customFilterConfig || parseFilterPrompt(item.filterApplied || item.title)
      : null;
    const usesOpticalCanvas = Boolean(
      isFilterItem && isInFeedCamActive && activeFilterConf?.lensShader && activeFilterConf.lensShader !== 'normal'
    );

    const activeCanvas = isFilterItem
      ? usesOpticalCanvas
        ? inFeedOpticalCanvasRef.current
        : null
      : gameCanvasRef.current || null;
    const overlayCanvases = isFilterItem
      ? [inFeedFilterCanvasRef.current, inFeedWebglCanvasRef.current]
      : [];
    const activeVideo = isInFeedCamActive ? inFeedVideoRef.current : videoRef.current;
    const activeIframe = hasCustomHtmlGame ? gameIframeRef.current : null;

    clipRecorderRef.current = startWatermarkedClipRecording({
      title: localizeTitleAndText(item.title, currentLang),
      authorUsername: displayAuthor?.username || 'creator',
      sourceCanvas: activeCanvas,
      sourceOverlayCanvases: overlayCanvases,
      sourceVideo: activeVideo,
      mirrorVideo: Boolean(isInFeedCamActive),
      videoFilterCss: isFilterItem ? getFilterCss(item.filterApplied) : 'none',
      sourceIframe: activeIframe,
      sourceImageUrl: item.posterUrl || item.mediaUrl || undefined,
      maxDurationSec: planSpec.maxClipSeconds,
      hideWatermark: planSpec.canWatermarkFreeClip,
      onTick: (sec) => setClipElapsedSec(sec),
      onComplete: (res) => {
        exportedClipUrlRef.current = res.url;
        setIsRecordingClip(false);
        setClipElapsedSec(0);
        setExportedClip(res);
        sound.playSFX('levelup');
      },
      onError: (msg) => {
        setIsRecordingClip(false);
        setClipElapsedSec(0);
        setClipErrorMsg(msg);
      },
    });
  };

  useEffect(() => {
    return () => {
      clipRecorderRef.current?.cancel();
      revokePreviousClipUrl();
      if (mpRoomRef.current?.code) {
        realtimeClient.sendSignal('mp:leave', {
          code: mpRoomRef.current.code,
          username: getStableMpUsername(),
        });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id]);

  // Open 4-digit multiplayer modal automatically when arriving via ?post=ID&mp=CODE
  useEffect(() => {
    if (isActive && isGame && initialMultiplayerCode && /^\d{4}$/.test(initialMultiplayerCode)) {
      setMpAutoJoinCode(initialMultiplayerCode);
      setMpErrorMsg(null);
      setIsMultiplayerOpen(true);
      onConsumeMultiplayerCode?.();
    }
  }, [isActive, isGame, initialMultiplayerCode, onConsumeMultiplayerCode]);

  // Subscribe to real-time 4-digit multiplayer room updates
  useEffect(() => {
    if (!mpRoom?.code) return;
    const code = mpRoom.code;
    const unsubState = realtimeClient.on('mp:state', (payload) => {
      if (payload?.room?.code === code) {
        setMpRoom(payload.room);
      }
    });
    const unsubErr = realtimeClient.on('mp:error', (payload) => {
      if (payload?.code === code && payload?.error) {
        setMpErrorMsg(String(payload.error));
      }
    });
    return () => {
      unsubState();
      unsubErr();
    };
  }, [mpRoom?.code]);

  useEffect(() => {
    setPersonalBest(isGame ? getGamePersonalBest(item.id) : 0);
    setRecordToast(null);
    notifiedRecordThisRunRef.current = false;
  }, [item.id, isGame]);

  // Track personal best progression and sync live score to active 4-digit multiplayer room
  useEffect(() => {
    if (!isActive || !isGame) return;
    if (gameScore > personalBest) {
      const hadPreviousRecord = personalBest > 0;
      const result = recordGamePersonalBest(item.id, gameScore);
      setPersonalBest(result.bestScore);
      if (result.unlockedTierLabel) {
        sound.playSFX('levelup');
        setRecordToast(
          translateVars(currentLang, 'fiRecordTierUnlocked', {
            tier: result.unlockedTierLabel,
            score: result.bestScore,
          })
        );
        window.setTimeout(() => setRecordToast(null), 2600);
      } else if (hadPreviousRecord && !notifiedRecordThisRunRef.current) {
        notifiedRecordThisRunRef.current = true;
        sound.playSFX('coin');
        setRecordToast(
          translateVars(currentLang, 'fiNewPersonalBest', { score: result.bestScore })
        );
        window.setTimeout(() => setRecordToast(null), 2400);
      }
    }
    if (mpRoom?.code) {
      const now = Date.now();
      if (now - lastMpScoreSentRef.current >= 350 || gameIsOver) {
        lastMpScoreSentRef.current = now;
        const uname = getStableMpUsername();
        realtimeClient.sendSignal('mp:score', {
          code: mpRoom.code,
          username: uname,
          displayName: currentUser?.name && currentUser.provider !== 'guest' ? currentUser.name : uname,
          score: gameScore,
        });
      }
    }
  }, [isActive, isGame, item.id, gameScore, personalBest, gameIsOver, mpRoom?.code, currentUser]);

  useEffect(() => {
    if (isActive && isGame) {
      loadLeaderboard();
    }
  }, [isActive, isGame, item.id]);

  useEffect(() => {
    if (isGame && gameIsOver && gameScore > 0) {
      submitCurrentGameScore(gameScore);
    }
  }, [isGame, gameIsOver, gameScore]);

  // Listen for score / game-over messages from AI-synthesized 1:1 HTML5 game iframes
  useEffect(() => {
    if (!isActive || !isGame || !hasCustomHtmlGame) return;
    const onMsg = (e: MessageEvent) => {
      const d = e.data;
      if (!d || typeof d !== 'object') return;
      if (d.type === 'multiscroll_game_score' && typeof d.score === 'number') {
        setGameScore(d.score);
      } else if (d.type === 'multiscroll_game_over' && typeof d.score === 'number') {
        setGameScore(d.score);
        submitCurrentGameScore(d.score);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [isActive, isGame, hasCustomHtmlGame, item.id]);

  // Dedicated In-Feed 60FPS Game Engine for the 6 AI Tasks (skipped when customHtml iframe is active)
  useEffect(() => {
    if (!isActive || !isGame || hasCustomHtmlGame) return;

    const canvas = gameCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = 380;
    canvas.height = 380;

    const gType = item.gameType || 'cyber_runner';
    let animId: number;
    let localScore = 0;
    let frameCount = 0;

    // Game Specific States
    let runnerObstacles: { lane: number; y: number; color: string }[] = [];
    let gravitonObstacles: { x: number; surface: 'floor' | 'ceiling'; w: number; h: number }[] = [];
    let gravitonPlayerY = 280;
    let ninjaOrbs: { track: number; y: number; color: string; alive: boolean }[] = [];
    let spaceShooterPlayerX = 190;
    let spaceLasers: { x: number; y: number }[] = [];
    let spaceAliens: { x: number; y: number; hp: number; color: string }[] = [];
    let pongBall = { x: 190, y: 220, vx: 3.5, vy: -3.8 };
    let pongBricks: { x: number; y: number; w: number; h: number; alive: boolean; color: string }[] = [
      { x: 35, y: 45, w: 70, h: 16, alive: true, color: '#f43f5e' },
      { x: 115, y: 45, w: 70, h: 16, alive: true, color: '#06b6d4' },
      { x: 195, y: 45, w: 70, h: 16, alive: true, color: '#a855f7' },
      { x: 275, y: 45, w: 70, h: 16, alive: true, color: '#eab308' },
      { x: 35, y: 68, w: 70, h: 16, alive: true, color: '#10b981' },
      { x: 115, y: 68, w: 70, h: 16, alive: true, color: '#38bdf8' },
      { x: 195, y: 68, w: 70, h: 16, alive: true, color: '#f43f5e' },
      { x: 275, y: 68, w: 70, h: 16, alive: true, color: '#a855f7' },
      { x: 75, y: 91, w: 70, h: 16, alive: true, color: '#eab308' },
      { x: 155, y: 91, w: 70, h: 16, alive: true, color: '#06b6d4' },
      { x: 235, y: 91, w: 70, h: 16, alive: true, color: '#10b981' },
    ];
    let flappyY = 180;
    let flappyVy = 0;
    let flappyGates: { x: number; gapY: number; passed: boolean }[] = [];

    const render = () => {
      if (gameIsOverRef.current) return;
      frameCount++;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (gType === 'ninja_slash') {
        // Claude 3.7: Neon Ninja Slash
        ctx.fillStyle = '#0a0918';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // 3 neon slice tracks
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
        ctx.lineWidth = 2;
        [100, 180, 260].forEach((tx) => {
          ctx.beginPath();
          ctx.moveTo(tx, 0);
          ctx.lineTo(tx, canvas.height);
          ctx.stroke();
        });

        // Slice line at bottom (strike zone)
        const strikeY = canvas.height - 75;
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(20, strikeY);
        ctx.lineTo(340, strikeY);
        ctx.stroke();

        // Spawn orbs
        if (frameCount % 45 === 0) {
          const track = Math.floor(Math.random() * 3);
          ninjaOrbs.push({
            track,
            y: -20,
            color: Math.random() > 0.5 ? '#f59e0b' : '#06b6d4',
            alive: true,
          });
        }

        // Handle slash triggers
        if (slashTrigger && Date.now() - slashTrigger.time < 120) {
          const sTrack = slashTrigger.track;
          const sX = sTrack === 0 ? 100 : sTrack === 1 ? 180 : 260;
          ctx.strokeStyle = '#ffffff';
          ctx.shadowColor = '#f59e0b';
          ctx.shadowBlur = 20;
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(sX - 35, strikeY - 25);
          ctx.lineTo(sX + 35, strikeY + 25);
          ctx.stroke();
          ctx.shadowBlur = 0;

          ninjaOrbs.forEach((orb) => {
            if (orb.alive && orb.track === sTrack && Math.abs(orb.y - strikeY) < 55) {
              orb.alive = false;
              localScore += 25;
              setGameScore(localScore);
              sound.playSFX('coin');
            }
          });
        }

        // Update and draw orbs
        for (let i = ninjaOrbs.length - 1; i >= 0; i--) {
          const orb = ninjaOrbs[i];
          orb.y += 4.5;
          const ox = orb.track === 0 ? 100 : orb.track === 1 ? 180 : 260;

          if (orb.alive) {
            ctx.fillStyle = orb.color;
            ctx.shadowColor = orb.color;
            ctx.shadowBlur = 15;
            ctx.beginPath();
            ctx.arc(ox, orb.y, 18, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;

            // Missed orb reaches bottom base
            if (orb.y > canvas.height - 40) {
              sound.playSFX('wasted');
              setGameIsOver(true);
              gameIsOverRef.current = true;
              return;
            }
          }
          if (orb.y > canvas.height + 30) ninjaOrbs.splice(i, 1);
        }

        // Ninja stance at bottom
        ctx.fillStyle = '#f59e0b';
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 10;
        ctx.fillRect(160, canvas.height - 70, 40, 24);
        ctx.shadowBlur = 0;

      } else if (gType === 'graviton_runner') {
        // Midjourney v6: Cosmic Graviton Runner
        ctx.fillStyle = '#040b14';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Floor and ceiling tracks
        ctx.fillStyle = '#083344';
        ctx.fillRect(0, 0, canvas.width, 50); // Ceiling
        ctx.fillRect(0, canvas.height - 50, canvas.width, 50); // Floor

        ctx.strokeStyle = '#06b6d4';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 50); ctx.lineTo(canvas.width, 50);
        ctx.moveTo(0, canvas.height - 50); ctx.lineTo(canvas.width, canvas.height - 50);
        ctx.stroke();

        // Runner smooth movement
        const targetY = gravityStateRef.current === 'ceiling' ? 60 : canvas.height - 85;
        gravitonPlayerY += (targetY - gravitonPlayerY) * 0.25;

        // Runner body
        ctx.fillStyle = '#06b6d4';
        ctx.shadowColor = '#06b6d4';
        ctx.shadowBlur = 14;
        ctx.fillRect(55, gravitonPlayerY, 32, 32);
        ctx.shadowBlur = 0;

        // Spawn obstacles on floor or ceiling
        if (frameCount % 60 === 0) {
          const surf = Math.random() > 0.5 ? 'ceiling' : 'floor';
          gravitonObstacles.push({
            x: canvas.width + 20,
            surface: surf,
            w: 24,
            h: 55,
          });
        }

        // Update obstacles
        for (let i = gravitonObstacles.length - 1; i >= 0; i--) {
          const obs = gravitonObstacles[i];
          obs.x -= 5.0;
          const obsY = obs.surface === 'ceiling' ? 50 : canvas.height - 50 - obs.h;

          ctx.fillStyle = '#f43f5e';
          ctx.shadowColor = '#f43f5e';
          ctx.shadowBlur = 10;
          ctx.fillRect(obs.x, obsY, obs.w, obs.h);
          ctx.shadowBlur = 0;

          // Collision
          if (
            obs.x < 55 + 32 &&
            obs.x + obs.w > 55 &&
            ((obs.surface === 'ceiling' && gravitonPlayerY < 50 + obs.h) ||
             (obs.surface === 'floor' && gravitonPlayerY + 32 > canvas.height - 50 - obs.h))
          ) {
            sound.playSFX('wasted');
            setGameIsOver(true);
            gameIsOverRef.current = true;
            return;
          }

          if (obs.x < -30) {
            gravitonObstacles.splice(i, 1);
            localScore += 15;
            setGameScore(localScore);
          }
        }

      } else if (gType === 'space_shooter') {
        // Grok 3: Alien Annihilator
        ctx.fillStyle = '#080511';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Space stars
        for (let s = 0; s < 25; s++) {
          const starY = ((frameCount * 3 + s * 28) % canvas.height);
          const starX = (s * 39) % canvas.width;
          ctx.fillStyle = s % 2 === 0 ? '#38bdf8' : '#a855f7';
          ctx.fillRect(starX, starY, 2, 2);
        }

        // Player ship position follows lane
        const pLane = gameLaneRef.current;
        spaceShooterPlayerX = pLane === 0 ? 80 : pLane === 1 ? 180 : 280;
        const playerY = canvas.height - 90;

        // Auto or triggered fire
        if (frameCount % 18 === 0 || shootLaserTriggerRef.current > 0) {
          shootLaserTriggerRef.current = 0;
          spaceLasers.push({ x: spaceShooterPlayerX - 10, y: playerY });
          spaceLasers.push({ x: spaceShooterPlayerX + 10, y: playerY });
        }

        // Spawn aliens
        if (frameCount % 40 === 0) {
          const alienX = 50 + Math.random() * (canvas.width - 100);
          spaceAliens.push({
            x: alienX,
            y: -30,
            hp: 2,
            color: Math.random() > 0.5 ? '#f43f5e' : '#ec4899',
          });
        }

        // Update lasers
        for (let l = spaceLasers.length - 1; l >= 0; l--) {
          const laser = spaceLasers[l];
          laser.y -= 8;
          ctx.fillStyle = '#06b6d4';
          ctx.fillRect(laser.x - 2, laser.y, 4, 14);

          // Laser-alien collision
          spaceAliens.forEach((alien) => {
            if (Math.abs(alien.x - laser.x) < 22 && Math.abs(alien.y - laser.y) < 18) {
              alien.hp -= 1;
              laser.y = -999;
              if (alien.hp <= 0) {
                localScore += 20;
                setGameScore(localScore);
                sound.playSFX('coin');
              }
            }
          });

          if (laser.y < -20) spaceLasers.splice(l, 1);
        }

        // Update aliens
        for (let a = spaceAliens.length - 1; a >= 0; a--) {
          const alien = spaceAliens[a];
          alien.y += 3.2;

          if (alien.hp > 0) {
            ctx.fillStyle = alien.color;
            ctx.shadowColor = alien.color;
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.arc(alien.x, alien.y, 16, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;

            // Collision with ship
            if (Math.abs(alien.x - spaceShooterPlayerX) < 25 && Math.abs(alien.y - playerY) < 30) {
              sound.playSFX('wasted');
              setGameIsOver(true);
              gameIsOverRef.current = true;
              return;
            }
          }

          if (alien.hp <= 0 || alien.y > canvas.height + 20) {
            spaceAliens.splice(a, 1);
          }
        }

        // Draw Player Ship
        ctx.fillStyle = '#f43f5e';
        ctx.shadowColor = '#f43f5e';
        ctx.shadowBlur = 15;
        ctx.beginPath();
        ctx.moveTo(spaceShooterPlayerX, playerY - 20);
        ctx.lineTo(spaceShooterPlayerX - 22, playerY + 20);
        ctx.lineTo(spaceShooterPlayerX + 22, playerY + 20);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;

      } else if (gType === 'retro_pong') {
        // Copilot: Neon Breakout Arcade-Pong
        ctx.fillStyle = '#060714';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Bricks
        pongBricks.forEach((b) => {
          if (!b.alive) return;
          ctx.fillStyle = b.color;
          ctx.shadowColor = b.color;
          ctx.shadowBlur = 8;
          ctx.fillRect(b.x, b.y, b.w, b.h);
          ctx.shadowBlur = 0;
        });

        // Ball movement
        pongBall.x += pongBall.vx;
        pongBall.y += pongBall.vy;

        if (pongBall.x < 10 || pongBall.x > canvas.width - 10) pongBall.vx = -pongBall.vx;
        if (pongBall.y < 10) pongBall.vy = -pongBall.vy;

        // Paddle collision
        const pX = paddleXRef.current;
        const pW = 80;
        const pY = canvas.height - 80;

        if (
          pongBall.y >= pY - 8 &&
          pongBall.y <= pY + 8 &&
          pongBall.x >= pX &&
          pongBall.x <= pX + pW
        ) {
          pongBall.vy = -Math.abs(pongBall.vy);
          pongBall.vx = ((pongBall.x - (pX + pW / 2)) / (pW / 2)) * 4.5;
          sound.playSFX('laser');
        }

        // Brick collision
        pongBricks.forEach((b) => {
          if (!b.alive) return;
          if (
            pongBall.x >= b.x &&
            pongBall.x <= b.x + b.w &&
            pongBall.y >= b.y &&
            pongBall.y <= b.y + b.h
          ) {
            b.alive = false;
            pongBall.vy = -pongBall.vy;
            localScore += 25;
            setGameScore(localScore);
            sound.playSFX('coin');
          }
        });

        // Ball fall out
        if (pongBall.y > canvas.height) {
          sound.playSFX('wasted');
          setGameIsOver(true);
          gameIsOverRef.current = true;
          return;
        }

        // Draw Ball
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(pongBall.x, pongBall.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Draw Paddle
        ctx.fillStyle = '#38bdf8';
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 14;
        ctx.fillRect(pX, pY, pW, 12);
        ctx.shadowBlur = 0;

      } else if (gType === 'flappy_cosmic') {
        // Perplexi: Flappy Orbital Jumper
        ctx.fillStyle = '#060515';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Flappy physics
        flappyVy += 0.35;
        flappyY += flappyVy;

        // Spawn orbital gates
        if (frameCount % 75 === 0) {
          flappyGates.push({
            x: canvas.width + 20,
            gapY: 140 + Math.random() * (canvas.height - 320),
            passed: false,
          });
        }

        // Update gates
        for (let g = flappyGates.length - 1; g >= 0; g--) {
          const gate = flappyGates[g];
          gate.x -= 3.8;
          const gapSize = 135;

          // Upper gate
          ctx.fillStyle = '#a855f7';
          ctx.shadowColor = '#a855f7';
          ctx.shadowBlur = 8;
          ctx.fillRect(gate.x, 0, 36, gate.gapY);
          // Lower gate
          ctx.fillRect(gate.x, gate.gapY + gapSize, 36, canvas.height - (gate.gapY + gapSize));
          ctx.shadowBlur = 0;

          // Collision
          if (
            gate.x < 90 + 20 &&
            gate.x + 36 > 90 &&
            (flappyY - 14 < gate.gapY || flappyY + 14 > gate.gapY + gapSize)
          ) {
            sound.playSFX('wasted');
            setGameIsOver(true);
            gameIsOverRef.current = true;
            return;
          }

          // Pass gate
          if (!gate.passed && gate.x + 36 < 90) {
            gate.passed = true;
            localScore += 20;
            setGameScore(localScore);
            sound.playSFX('coin');
          }

          if (gate.x < -50) flappyGates.splice(g, 1);
        }

        // Bounds check
        if (flappyY > canvas.height - 40 || flappyY < 20) {
          sound.playSFX('wasted');
          setGameIsOver(true);
          gameIsOverRef.current = true;
          return;
        }

        // Draw Player Drone
        ctx.fillStyle = '#a855f7';
        ctx.shadowColor = '#a855f7';
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(90, flappyY, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

      } else if (gType === 'custom_procedural') {
        // Player & 6 AI Collaborative Procedural Game (Cuisine, Football, Basketball, Boxe, F1, Espace...)
        const cfg = item.customGameConfig || {
          gameType: 'custom_procedural',
          title: item.title,
          genre: translate(currentLang, 'gameLabel'),
          playerColor: '#f59e0b',
          speed: 1,
          difficulty: 'normal',
          playerType: 'chef',
        };

        if (!proceduralGameStateRef.current) {
          proceduralGameStateRef.current = initProceduralGameState(cfg, canvas.width, canvas.height);
        }

        updateAndRenderProceduralGame(
          ctx,
          canvas.width,
          canvas.height,
          proceduralGameStateRef.current,
          cfg,
          (newScore) => {
            setGameScore(newScore);
          },
          () => {
            sound.playSFX('wasted');
            setGameIsOver(true);
            gameIsOverRef.current = true;
          }
        );

      } else {
        // ChatGPT 4o: Supersonic Highway (340 km/h runner)
        ctx.fillStyle = '#060714';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Neon grid lines
        ctx.strokeStyle = 'rgba(6, 182, 212, 0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(120, 0); ctx.lineTo(120, canvas.height);
        ctx.moveTo(240, 0); ctx.lineTo(240, canvas.height);
        ctx.stroke();

        // Road borders
        ctx.strokeStyle = 'rgba(236, 72, 153, 0.5)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(20, 0); ctx.lineTo(20, canvas.height);
        ctx.moveTo(340, 0); ctx.lineTo(340, canvas.height);
        ctx.stroke();

        // Moving road dashes
        const now = Date.now();
        const offset = (now * 0.35) % 40;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 2;
        ctx.setLineDash([20, 20]);
        ctx.lineDashOffset = -offset;
        ctx.beginPath();
        ctx.moveTo(120, 0); ctx.lineTo(120, canvas.height);
        ctx.moveTo(240, 0); ctx.lineTo(240, canvas.height);
        ctx.stroke();
        ctx.setLineDash([]);

        // Spawn obstacles
        if (frameCount % 42 === 0) {
          const freeLane = Math.floor(Math.random() * 3);
          runnerObstacles.push({
            lane: freeLane,
            y: -50,
            color: Math.random() > 0.5 ? '#f43f5e' : '#a855f7',
          });
        }

        const playerLane = gameLaneRef.current;
        const playerX = playerLane === 0 ? 70 : playerLane === 1 ? 180 : 290;
        const playerY = canvas.height - 95;

        for (let i = runnerObstacles.length - 1; i >= 0; i--) {
          const obs = runnerObstacles[i];
          obs.y += 5.2;
          const obsX = obs.lane === 0 ? 70 : obs.lane === 1 ? 180 : 290;

          ctx.fillStyle = obs.color;
          ctx.shadowColor = obs.color;
          ctx.shadowBlur = 14;
          ctx.fillRect(obsX - 22, obs.y, 44, 40);
          ctx.shadowBlur = 0;

          if (
            obs.lane === playerLane &&
            obs.y + 35 >= playerY &&
            obs.y <= playerY + 45
          ) {
            sound.playSFX('wasted');
            setGameIsOver(true);
            gameIsOverRef.current = true;
            return;
          }

          if (obs.y > canvas.height) {
            runnerObstacles.splice(i, 1);
            localScore += 10;
            setGameScore(localScore);
          }
        }

        // Draw Player Car
        ctx.fillStyle = '#06b6d4';
        ctx.shadowColor = '#06b6d4';
        ctx.shadowBlur = 18;
        ctx.fillRect(playerX - 22, playerY, 44, 55);
        ctx.shadowBlur = 0;

        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(playerX - 16, playerY + 10, 32, 16);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(playerX - 18, playerY + 48, 10, 6);
        ctx.fillRect(playerX + 8, playerY + 48, 10, 6);
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [isActive, isGame, hasCustomHtmlGame, item.id, item.gameType, gameRestartNonce, slashTrigger, flappyJumpTrigger]);

  const captureFrozenGifFrame = () => {
    const img = gifImgRef.current;
    const canvas = gifFrozenCanvasRef.current;
    if (!img || !canvas) return;
    try {
      const rect = img.getBoundingClientRect();
      const cw = Math.max(1, Math.round(rect.width || img.clientWidth || 360));
      const ch = Math.max(1, Math.round(rect.height || img.clientHeight || 640));
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, cw, ch);
      const nw = img.naturalWidth || cw;
      const nh = img.naturalHeight || ch;
      const scale = Math.min(cw / nw, ch / nh);
      const dw = nw * scale;
      const dh = nh * scale;
      const dx = (cw - dw) / 2;
      const dy = (ch - dh) / 2;
      ctx.drawImage(img, dx, dy, dw, dh);
      setGifFreezeReady(true);
    } catch {
      setGifFreezeReady(false);
    }
  };

  // Synchronize playback & mute state WITHOUT resetting timestamps or advancing
  useEffect(() => {
    const hasReplacedVideoSound = isAppliedAudioTrack && (hasResolvedExternalAudio || Boolean(item.audio?.soundType));
    if (videoRef.current) {
      videoRef.current.muted = isMuted || autoplayMutedFallback || hasReplacedVideoSound;
      videoRef.current.volume = hasReplacedVideoSound ? 0 : 1.0;
      videoRef.current.playbackRate = playbackRate;
      if (videoRef.current.readyState >= 2) {
        setIsVideoBuffering(false);
      }
      if (isActive && isPlaying) {
        safePlayVideoEl(videoRef.current);
      } else {
        videoRef.current.pause();
      }
    }

    const extEl = getActiveExternalAudioEl();
    if (extEl) {
      extEl.muted = isMuted;
      extEl.volume = 1.0;
      extEl.playbackRate = playbackRate;
      if (isActive && isPlaying && !audioSynthFallbackActive) {
        const p = extEl.play();
        if (p && typeof p.catch === 'function') {
          p.catch((err: any) => {
            const name = String(err?.name || '');
            const msg = String(err?.message || '').toLowerCase();
            if (name === 'AbortError' || msg.includes('aborted')) return;
            if (name === 'NotAllowedError' || msg.includes('interact') || msg.includes('allowed')) {
              setAutoplayMutedFallback(true);
            }
          });
        }
      } else {
        extEl.pause();
      }
    }

    const shouldPlaySynth =
      (!hasResolvedExternalAudio || audioSynthFallbackActive) &&
      Boolean(item.category === 'music' || item.type === 'audio_track' || isAppliedAudioTrack);

    if (!isMuted && isActive && isPlaying && shouldPlaySynth) {
      sound.resumeContext();
      sound.playTrack(item.audio?.soundType || 'synth');
    } else {
      sound.stopCurrentTrack();
    }
  }, [isMuted, autoplayMutedFallback, isActive, isPlaying, playbackRate, item.id, item.type, item.category, item.audio?.id, item.audio?.soundType, item.audioUrl, hasResolvedExternalAudio, audioSynthFallbackActive, isAppliedAudioTrack, isVideoAudioSource, videoSrc, externalAudioSrc, shouldLoadMedia]);

  // Reset and start playback ONLY when item becomes active or item changes (never seek before metadata loads)
  useEffect(() => {
    const extEl = getActiveExternalAudioEl();
    if (isActive) {
      progressElapsedMsRef.current = 0;
      setProgress(0);
      setGifFreezeReady(false);
      hasAppliedResumeRef.current = false;
      if (hasResolvedExternalAudio && extEl) {
        extEl.currentTime = 0;
      }
      setIsPlaying(!(saveData && isMediaVideo));
    } else {
      if (videoRef.current && (item.type === 'video' || item.category === 'films')) {
        storage.saveWatchProgress(item.id, videoRef.current.currentTime, videoRef.current.duration || 0);
      }
      setIsPlaying(false);
      progressElapsedMsRef.current = 0;
      setProgress(0);
      setGifFreezeReady(false);
      if (videoRef.current) {
        videoRef.current.pause();
      }
      if (audioRef.current) audioRef.current.pause();
      if (externalAudioVideoRef.current) externalAudioVideoRef.current.pause();
      sound.stopCurrentTrack();
    }

    return () => {
      if (videoRef.current && (item.type === 'video' || item.category === 'films')) {
        storage.saveWatchProgress(item.id, videoRef.current.currentTime, videoRef.current.duration || 0);
      }
      sound.stopCurrentTrack();
      if (audioRef.current) audioRef.current.pause();
      if (externalAudioVideoRef.current) externalAudioVideoRef.current.pause();
    };
  }, [isActive, item.id]);

  // Accurate progress ticker throttled to ~120ms so UI stays smooth without 60fps full-card re-renders
  useEffect(() => {
    if (!isActive || !isPlaying || isGame || isApp) return;
    let animId: number;
    let lastTick = performance.now();
    let lastUiCommit = lastTick;
    const durationMs = Math.max(1000, (item.duration || 15) * 1000);
    const minCommitIntervalMs = saveData ? 250 : 120;

    const tick = (now: number) => {
      const dt = Math.max(0, now - lastTick);
      lastTick = now;

      const vid = videoRef.current;
      const extEl = getActiveExternalAudioEl();

      const isTimedMedia =
        ((item.type === 'video' || item.category === 'films') && vid && Number.isFinite(vid.duration) && vid.duration > 0) ||
        (hasResolvedExternalAudio && !audioSynthFallbackActive && extEl && Number.isFinite(extEl.duration) && extEl.duration > 0);

      if (!isTimedMedia) {
        progressElapsedMsRef.current = (progressElapsedMsRef.current + dt) % durationMs;
      }

      if (now - lastUiCommit >= minCommitIntervalMs) {
        lastUiCommit = now;
        if ((item.type === 'video' || item.category === 'films') && vid && Number.isFinite(vid.duration) && vid.duration > 0) {
          setProgress(Math.min(100, Math.max(0, (vid.currentTime / vid.duration) * 100)));
          setVideoCurrentTime(vid.currentTime);
          setVideoDurationSec(vid.duration);
        } else if (hasResolvedExternalAudio && !audioSynthFallbackActive && extEl && Number.isFinite(extEl.duration) && extEl.duration > 0) {
          setProgress(Math.min(100, Math.max(0, (extEl.currentTime / extEl.duration) * 100)));
          setVideoCurrentTime(extEl.currentTime);
          setVideoDurationSec(extEl.duration);
        } else {
          setProgress((progressElapsedMsRef.current / durationMs) * 100);
        }
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(animId);
    };
  }, [isActive, isPlaying, isGame, isApp, item.id, item.duration, item.type, item.category, item.audioUrl, hasResolvedExternalAudio, audioSynthFallbackActive, isVideoAudioSource, saveData]);

  const togglePlayPause = () => {
    const extEl = getActiveExternalAudioEl();
    const hasReplacedVideoSound = isAppliedAudioTrack && (hasResolvedExternalAudio || Boolean(item.audio?.soundType));
    const hasGenuineAudio = Boolean(hasResolvedExternalAudio || item.category === 'music' || item.type === 'audio_track' || isAppliedAudioTrack);

    if (isPlaying) {
      if (isGif) {
        captureFrozenGifFrame();
      }
      if (videoRef.current) videoRef.current.pause();
      if (extEl) extEl.pause();
      sound.stopCurrentTrack();
      setIsPlaying(false);
      return;
    }

    setGifFreezeReady(false);
    if (!isMuted) {
      sound.resumeContext();
      setAutoplayMutedFallback(false);
    }
    if (videoRef.current) {
      videoRef.current.muted = isMuted || autoplayMutedFallback || hasReplacedVideoSound;
      videoRef.current.volume = hasReplacedVideoSound ? 0 : 1.0;
      safePlayVideoEl(videoRef.current);
    }
    if (hasResolvedExternalAudio && !audioSynthFallbackActive && extEl) {
      extEl.muted = isMuted;
      extEl.volume = 1.0;
      extEl.play().catch((err: any) => {
        const name = String(err?.name || '');
        if (name === 'NotAllowedError') {
          setAutoplayMutedFallback(true);
        }
      });
    } else if (!isMuted && hasGenuineAudio) {
      sound.playTrack(item.audio?.soundType || 'synth');
    }
    setIsPlaying(true);
  };

  togglePlayPauseRef.current = togglePlayPause;

  // Unified Stage Tap Handler: single tap toggles Pause/Play, double tap immediately likes + spawns heart burst
  const processStageTap = (
    clientX: number,
    clientY: number,
    target: HTMLElement | null,
    currentTarget: HTMLDivElement
  ) => {
    if (isGame || isApp) return;
    if (target && target.closest('button, input, textarea, select, a, [data-prevent-swipe="true"]')) {
      return;
    }

    const now = Date.now();
    const rect = currentTarget.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    const spawnTapRipple = () => {
      if (saveData) return;
      const rid = ++burstSeqRef.current;
      setTapRipples((prev) => [...prev.slice(-3), { id: rid, x, y }]);
      const rt = window.setTimeout(() => {
        setTapRipples((prev) => prev.filter((r) => r.id !== rid));
      }, 460);
      burstTimersRef.current.push(rt);
    };

    const prevTapPos = lastTapPosRef.current;
    const withinDoubleWindow = now - lastTapRef.current < 340;
    const withinDoubleRadius = !prevTapPos || Math.hypot(x - prevTapPos.x, y - prevTapPos.y) < 130;

    if (withinDoubleWindow && withinDoubleRadius) {
      if (singleTapTimerRef.current !== null) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = 0;
      lastTapPosRef.current = null;

      if (isGuest) {
        onRequireAuth?.();
        return;
      }

      const burstId = ++burstSeqRef.current;
      const tiltDeg = burstId % 2 === 0 ? -12 : 12;
      setHeartBursts((prev) => [...prev.slice(-4), { id: burstId, x, y, tiltDeg }]);
      const bt = window.setTimeout(() => {
        setHeartBursts((prev) => prev.filter((b) => b.id !== burstId));
      }, 920);
      burstTimersRef.current.push(bt);
      triggerHaptic(16);
      triggerScalePop('like', true);
      if (!item.userLiked) {
        onToggleLike(item.id);
      } else {
        sound.playLikeSound();
      }
      return;
    }

    lastTapRef.current = now;
    lastTapPosRef.current = { x, y };
    spawnTapRipple();
    if (!isPresentation) {
      if (singleTapTimerRef.current !== null) {
        window.clearTimeout(singleTapTimerRef.current);
      }
      const st = window.setTimeout(() => {
        if (lastTapRef.current === now) {
          togglePlayPauseRef.current();
        }
        if (singleTapTimerRef.current === st) {
          singleTapTimerRef.current = null;
        }
      }, 320);
      singleTapTimerRef.current = st;
      burstTimersRef.current.push(st);
    }
  };

  const handleStageTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isGame || isApp || e.touches.length !== 1) {
      touchTapCandidateRef.current = null;
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target && target.closest('button, input, textarea, select, a, [data-prevent-swipe="true"]')) {
      touchTapCandidateRef.current = null;
      return;
    }
    const t = e.touches[0];
    touchTapCandidateRef.current = { x: t.clientX, y: t.clientY, time: Date.now() };
  };

  const handleStageTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const cand = touchTapCandidateRef.current;
    if (!cand) return;
    if (e.touches.length !== 1) {
      touchTapCandidateRef.current = null;
      return;
    }
    const t = e.touches[0];
    if (Math.hypot(t.clientX - cand.x, t.clientY - cand.y) > 14) {
      touchTapCandidateRef.current = null;
    }
  };

  const handleStageTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const cand = touchTapCandidateRef.current;
    touchTapCandidateRef.current = null;
    if (!cand || e.changedTouches.length === 0) return;
    const t = e.changedTouches[0];
    const dist = Math.hypot(t.clientX - cand.x, t.clientY - cand.y);
    const elapsed = Date.now() - cand.time;
    if (dist <= 14 && elapsed <= 280) {
      lastTouchTapHandledAtRef.current = Date.now();
      processStageTap(t.clientX, t.clientY, e.target as HTMLElement | null, e.currentTarget);
    }
  };

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (Date.now() - lastTouchTapHandledAtRef.current < 420) {
      return;
    }
    processStageTap(e.clientX, e.clientY, e.target as HTMLElement | null, e.currentTarget);
  };

  return (
    <div
      ref={cardRootRef}
      className="relative w-full h-full flex items-center justify-center overflow-hidden bg-black select-none"
    >
      
      {/* Blurred ambient background on desktop for full visual immersion (disabled in Eco mode or before viewport intersection) */}
      {!saveData && shouldLoadMedia && (
        <div 
          className="hidden md:block absolute inset-0 bg-cover bg-center filter blur-3xl opacity-20 scale-125"
          style={{
            backgroundImage: `url(${
              isAudioMediaUrl(item.posterUrl || item.mediaUrl)
                ? item.musicAlbumMeta?.coverUrl || '/logo.png'
                : item.posterUrl || item.mediaUrl || '/logo.png'
            })`,
          }}
        />
      )}

      {/* Hidden real audio or video-audio element if user uploaded/applied custom audio (lazy-loaded on viewport intersection) */}
      {shouldLoadMedia && externalAudioSrc && (
        isVideoAudioSource ? (
          <video
            ref={externalAudioVideoRef}
            src={externalAudioSrc}
            preload={saveData ? 'none' : isActive ? 'auto' : isPreloaded && !isSlowNetwork ? 'auto' : 'metadata'}
            loop
            playsInline
            onLoadedMetadata={(e) => {
              const dur = e.currentTarget.duration;
              if (!isMediaVideo && Number.isFinite(dur) && dur > 0) {
                setVideoDurationSec(dur);
              }
              if (isActive && isPlaying && !audioSynthFallbackActive) {
                e.currentTarget.muted = isMuted;
                e.currentTarget.play().catch(() => setAutoplayMutedFallback(true));
              }
            }}
            onTimeUpdate={(e) => {
              if (isMediaVideo) return;
              const a = e.currentTarget;
              if (Number.isFinite(a.duration) && a.duration > 0) {
                setVideoDurationSec(a.duration);
                setVideoCurrentTime(a.currentTime);
                setProgress(Math.min(100, (a.currentTime / a.duration) * 100));
              }
            }}
            onError={() => {
              if (externalAudioSrc.startsWith('/uploads/')) {
                setExternalAudioSrc(externalAudioSrc.replace(/^\/uploads\//, '/cdn/media/'));
                return;
              }
              const proxied = buildMediaProxyUrl(externalAudioSrc);
              if (proxied && proxied !== externalAudioSrc) {
                setExternalAudioSrc(proxied);
                return;
              }
              setAudioSynthFallbackActive(true);
            }}
            className="hidden"
          />
        ) : (
          <audio
            ref={audioRef}
            src={externalAudioSrc}
            preload={saveData ? 'none' : isActive ? 'auto' : isPreloaded && !isSlowNetwork ? 'auto' : 'metadata'}
            loop
            playsInline
            onLoadedMetadata={(e) => {
              const dur = e.currentTarget.duration;
              if (!isMediaVideo && Number.isFinite(dur) && dur > 0) {
                setVideoDurationSec(dur);
              }
              if (isActive && isPlaying && !audioSynthFallbackActive && e.currentTarget.paused) {
                e.currentTarget.muted = isMuted;
                e.currentTarget.play().catch(() => {});
              }
            }}
            onCanPlay={(e) => {
              if (isActive && isPlaying && !audioSynthFallbackActive && e.currentTarget.paused) {
                e.currentTarget.muted = isMuted;
                e.currentTarget.play().catch((err: any) => {
                  const name = String(err?.name || '');
                  if (name === 'NotAllowedError') {
                    setAutoplayMutedFallback(true);
                  }
                });
              }
            }}
            onTimeUpdate={(e) => {
              if (isMediaVideo) return;
              const a = e.currentTarget;
              if (Number.isFinite(a.duration) && a.duration > 0) {
                setVideoDurationSec(a.duration);
                setVideoCurrentTime(a.currentTime);
                setProgress(Math.min(100, (a.currentTime / a.duration) * 100));
              }
            }}
            onError={() => {
              if (externalAudioSrc.startsWith('/uploads/')) {
                setExternalAudioSrc(externalAudioSrc.replace(/^\/uploads\//, '/cdn/media/'));
                return;
              }
              if (externalAudioSrc.startsWith('/cdn/media/')) {
                setExternalAudioSrc(externalAudioSrc.replace(/^\/cdn\/media\//, '/uploads/'));
                return;
              }
              const proxied = buildMediaProxyUrl(externalAudioSrc);
              if (proxied && proxied !== externalAudioSrc) {
                setExternalAudioSrc(proxied);
                return;
              }
              setAudioSynthFallbackActive(true);
            }}
          />
        )
      )}

      {/* Adaptive Fullscreen (mobile passive media) or Left Secondary Rail + 9:16 Stage + Right Action Rail */}
      <div
        className={`relative z-10 flex items-end justify-center ${
          stageMetrics.isCompactMobile && !isGame && !isApp
            ? 'w-full h-full'
            : 'max-w-full max-h-full'
        }`}
        style={{
          gap: stageMetrics.isCompactMobile && !isGame && !isApp ? 0 : `${stageMetrics.railGap}px`,
        }}
      >
      {/* Left Action Rail: Share, Soutenir (Support) & Audio Vinyl Disc */}
      <aside
        aria-label={translate(currentLang, 'fiSecondaryActionsAria')}
        style={{
          width: `${stageMetrics.railWidth}px`,
          gap: stageMetrics.isCompactMobile ? '5px' : '8px',
        }}
        className={
          stageMetrics.isCompactMobile && !isGame && !isApp
            ? 'absolute left-1.5 bottom-[76px] max-h-[75%] overflow-y-auto overscroll-y-contain touch-pan-y no-scrollbar flex flex-col items-center justify-end py-1 z-30'
            : 'shrink-0 max-h-full overflow-y-auto overscroll-y-contain touch-pan-y no-scrollbar flex flex-col items-center justify-end py-1 sm:pb-2 z-20'
        }
      >
        {/* Direct Web Share Button */}
        <button
          type="button"
          onClick={(e) => {
            void handleDirectCardShare(e);
          }}
          aria-label={translate(currentLang, 'fiShareBtn')}
          title={translate(currentLang, 'fiShareBtn')}
          className="flex flex-col items-center group min-w-[36px] min-h-[36px] justify-center cursor-pointer"
        >
          <div
            key={scalePopState?.key === 'share' ? `pop-share-${scalePopState.nonce}` : 'pop-share'}
            className={`w-[34px] h-[34px] sm:w-[37px] sm:h-[37px] rounded-full flex items-center justify-center backdrop-blur-md transition-transform duration-200 group-hover:scale-110 active:scale-90 border shadow-lg ${
              shareConfirmBadge
                ? 'bg-emerald-500/30 text-emerald-300 border-emerald-400/75 shadow-emerald-500/25'
                : 'bg-neutral-900/90 group-hover:bg-neutral-800 text-white border-white/15'
            } ${scalePopState?.key === 'share' ? 'action-scale-pop' : ''}`}
          >
            <Share2 className="w-4 h-4 sm:w-[18px] sm:h-[18px] transition-transform group-hover:scale-110" />
          </div>
          <span className={`text-[9.5px] sm:text-[10.5px] font-bold text-white drop-shadow-md mt-0.5 tabular-nums leading-none ${popShares ? 'counter-pop' : ''}`}>
            {item.sharesCount}
          </span>
        </button>

        {/* Creator Tip ("Soutenir") Action Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (isGuest) {
              onRequireAuth?.();
              return;
            }
            triggerHaptic(10);
            triggerScalePop('gift');
            sound.playSFX('coin');
            setTipSuccessFeedback(null);
            setIsTipModalOpen(true);
          }}
          title={translateVars(currentLang, 'fiTipCreatorTitle', {
            username: displayAuthor.name || displayAuthor.username,
          })}
          className="flex flex-col items-center group min-w-[36px] min-h-[36px] justify-center cursor-pointer"
        >
          <div
            key={scalePopState?.key === 'gift' ? `pop-gift-${scalePopState.nonce}` : 'pop-gift'}
            className={`w-[34px] h-[34px] sm:w-[37px] sm:h-[37px] rounded-full bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 flex items-center justify-center backdrop-blur-md transition-transform duration-200 group-hover:scale-110 active:scale-90 border border-emerald-400/50 shadow-lg ${
              scalePopState?.key === 'gift' ? 'action-scale-pop' : ''
            }`}
          >
            <Gift className="w-4 h-4 sm:w-[18px] sm:h-[18px] transition-transform group-hover:scale-110" />
          </div>
          <span className="text-[9px] font-bold text-emerald-200 drop-shadow-md mt-0.5 tabular-nums leading-none">
            {postTipTotalEur > 0
              ? formatLocalMoney(postTipTotalEur, tipGeoCurrency)
              : translate(currentLang, 'fiTipBtnLabel')}
          </span>
        </button>

        {/* Rotating Vinyl Record / Audio disc */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            triggerHaptic(8);
            triggerScalePop('music');
            onOpenSoundboard(item);
          }}
          aria-label={translate(currentLang, 'openAudioAria')}
          className="relative mt-0.5 group min-w-[36px] min-h-[36px] flex items-center justify-center cursor-pointer"
        >
          <div
            key={scalePopState?.key === 'music' ? `pop-music-${scalePopState.nonce}` : 'pop-music'}
            className={`transition-transform duration-200 group-hover:scale-110 active:scale-90 ${
              scalePopState?.key === 'music' ? 'action-scale-pop' : ''
            }`}
          >
            <div
              className={`w-[32px] h-[32px] sm:w-[35px] sm:h-[35px] rounded-full border-2 border-white/50 bg-zinc-950 flex items-center justify-center shadow-lg ${
                isPlaying && !isMuted ? 'spin-vinyl' : ''
              }`}
            >
              <div
                className="w-3 h-3 rounded-full border border-black"
                style={{ backgroundColor: item.musicAlbumMeta?.vinylColor || '#f97316' }}
              />
            </div>
          </div>
          <div className="absolute top-0 right-0 text-orange-400">
            <Music2 className="w-3 h-3" />
          </div>
        </button>
      </aside>

      <div
        style={
          stageMetrics.isCompactMobile && !isGame && !isApp
            ? undefined
            : { width: `${stageMetrics.stageWidth}px`, height: `${stageMetrics.stageHeight}px` }
        }
        className={`relative shrink-0 bg-black overflow-hidden shadow-[0_0_55px_rgba(0,0,0,0.9)] flex flex-col justify-between ${
          stageMetrics.isCompactMobile && !isGame && !isApp
            ? 'w-full h-full rounded-none border-0'
            : `rounded-2xl sm:rounded-3xl border-2 border-orange-400/40 transition-[transform,box-shadow,border-color] duration-200 ease-out transform-gpu ${
                !saveData
                  ? 'feed-item-card-hover hover:scale-[1.015] hover:shadow-[0_24px_75px_rgba(249,115,22,0.28),0_0_65px_rgba(0,0,0,0.95)] hover:border-orange-400/75'
                  : ''
              }`
        }`}
        onTouchStart={handleStageTouchStart}
        onTouchMove={handleStageTouchMove}
        onTouchEnd={handleStageTouchEnd}
        onTouchCancel={() => {
          touchTapCandidateRef.current = null;
        }}
        onClick={handleStageClick}
      >
        {/* Top Aero Specular Reflection Sheen (disabled in Eco mode) */}
        {!saveData && <div className="aero-glare" />}
        
        {/* Media Surface: IntersectionObserver Lazy-Loaded Stage (zero heavy fetch until intersecting) */}
        <div className="absolute inset-0 w-full h-full">
          {!shouldLoadMedia ? (
            <div className="w-full h-full relative overflow-hidden bg-neutral-950 flex items-center justify-center">
              {item.posterUrl && !isPlaceholderPosterUrl(item.posterUrl) ? (
                <img
                  key={`${item.id}_poster_${item.posterUrl}`}
                  src={item.posterUrl}
                  alt={item.title || ''}
                  loading="eager"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={(e) => handleImageFallback(e.currentTarget, '/logo.png')}
                  className="w-full h-full object-cover opacity-85"
                />
              ) : (
                <div className="flex flex-col items-center justify-center gap-2 text-slate-400">
                  {isGame ? (
                    <Gamepad2 className="w-10 h-10 text-orange-400/70" />
                  ) : isApp ? (
                    <AppWindow className="w-10 h-10 text-cyan-400/70" />
                  ) : isMusic ? (
                    <Music2 className="w-10 h-10 text-purple-400/70" />
                  ) : isPresentation ? (
                    <Presentation className="w-10 h-10 text-amber-400/70" />
                  ) : isLiveStream ? (
                    <Radio className="w-10 h-10 text-rose-400/70" />
                  ) : (
                    <Film className="w-10 h-10 text-cyan-300/70" />
                  )}
                </div>
              )}
            </div>
          ) : isLiveStream ? (
            /* True In-Scroll Live Broadcast Stage (Webcam / Screen Share / Live Image) */
            <div className="w-full h-full relative bg-neutral-950 overflow-hidden flex flex-col justify-between select-none">
              {liveMediaStream && item.liveMeta?.broadcastMode !== 'image' ? (
                <video
                  ref={liveFeedVideoRef}
                  autoPlay={isActive}
                  playsInline
                  muted={isMuted}
                  className={`absolute inset-0 w-full h-full object-cover ${
                    item.liveMeta?.broadcastMode === 'face' ? 'scale-x-[-1]' : 'scale-100'
                  }`}
                />
              ) : (
                <img
                  key={`${item.id}_live_${item.liveMeta?.liveImageUrl || item.posterUrl || item.mediaUrl}`}
                  src={item.liveMeta?.liveImageUrl || item.posterUrl || item.mediaUrl || '/logo.png'}
                  alt={item.title}
                  loading="eager"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={(e) => handleImageFallback(e.currentTarget, '/logo.png')}
                  className="absolute inset-0 w-full h-full object-cover brightness-90"
                />
              )}

              <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-transparent to-black/90 pointer-events-none" />

              {/* Top Live Broadcast Sub-Bar (positioned cleanly below Top Son ON/OFF header) */}
              <div className="relative z-20 pt-14 px-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="px-3 py-1 rounded-full bg-rose-600 text-white text-xs font-black tracking-wider uppercase flex items-center gap-1.5 shadow-lg animate-pulse">
                    <Radio className="w-3.5 h-3.5" />
                    <span>
                      {item.liveMeta?.status === 'ended'
                        ? translate(currentLang, 'fiLiveEnded')
                        : translate(currentLang, 'fiLiveNow')}
                    </span>
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-black/75 border border-white/20 text-slate-100 text-xs font-mono font-bold flex items-center gap-1 backdrop-blur-md">
                    <Users className="w-3.5 h-3.5 text-rose-400" />
                    <span>{liveViewersDisplay.toLocaleString(currentLang)}</span>
                  </span>
                </div>

                {item.liveMeta?.status !== 'ended' && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      sound.playSFX('laser');
                      stopLiveStream(item.id);
                      onEndLiveInFeed?.(item.id);
                    }}
                    className="px-3 py-1.5 rounded-full bg-rose-600/95 hover:bg-rose-500 text-white text-xs font-bold border border-rose-300/50 shadow-md cursor-pointer transition-colors"
                  >
                    {translate(currentLang, 'fiStopLiveBtn')}
                  </button>
                )}
              </div>

              {/* Floating Live Hearts */}
              <div className="absolute right-14 bottom-40 z-20 pointer-events-none flex flex-col items-center gap-1">
                {liveFloatingHearts.map((h) => (
                  <Heart
                    key={h.id}
                    className="w-6 h-6 fill-current animate-bounce drop-shadow-lg"
                    style={{ color: h.color, transform: `translateY(-${h.y}px)` }}
                  />
                ))}
              </div>

              {/* Interactive Live Chat inside the 9:16 Scroll card */}
              <div
                data-prevent-swipe="true"
                onClick={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                onTouchMove={(e) => e.stopPropagation()}
                onTouchEnd={(e) => e.stopPropagation()}
                className="relative z-20 px-3 pb-28 pt-4 flex flex-col gap-2 max-w-[82%]"
              >
                <div className="max-h-36 overflow-y-auto overscroll-y-contain touch-pan-y space-y-1 no-scrollbar pr-1">
                  {liveFeedMessages.map((m) => (
                    <div
                      key={m.id}
                      className="px-2.5 py-1 rounded-xl bg-black/60 backdrop-blur-md border border-white/10 text-[11px] flex items-start gap-1.5"
                    >
                      <span className="font-bold text-orange-300 shrink-0">{m.user}:</span>
                      <span className="text-slate-100 leading-tight">
                        <AutoTranslatedText text={m.text} targetLang={currentLang} />
                      </span>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleSendLiveFeedChat} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={liveChatInput}
                    onChange={(e) => {
                      setLiveChatInput(e.target.value);
                      if (liveChatSafetyError) setLiveChatSafetyError(null);
                    }}
                    placeholder={translate(currentLang, 'fiLiveCommentPh')}
                    className="flex-1 min-w-0 px-3 py-1.5 rounded-full bg-black/70 border border-white/20 text-white placeholder-slate-400 text-[11px] focus:outline-none focus:border-orange-400"
                  />
                  <button
                    type="submit"
                    aria-label={translate(currentLang, 'fiLiveSendAria')}
                    className="w-8 h-8 rounded-full bg-orange-500 hover:bg-orange-400 text-black flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={spawnLiveHeart}
                    aria-label={translate(currentLang, 'fiLiveHeartAria')}
                    className="w-8 h-8 rounded-full bg-rose-600/85 hover:bg-rose-500 text-white flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Heart className="w-3.5 h-3.5 fill-white" />
                  </button>
                </form>

                {liveChatSafetyError && (
                  <div className="px-2.5 py-1.5 rounded-xl bg-rose-950/90 border border-rose-500/50 text-rose-200 text-[10px] flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    <span>{liveChatSafetyError}</span>
                  </div>
                )}
              </div>
            </div>
          ) : isMusic ? (
            /* Dedicated Vinyl Record & Album Sleeve Stage */
            (() => {
              const rawMusicCover = item.musicAlbumMeta?.coverUrl || item.posterUrl || item.mediaUrl || '';
              const safeMusicCover =
                !rawMusicCover || isAudioMediaUrl(rawMusicCover) || isInvalidOrTruncatedDataUrl(rawMusicCover)
                  ? categoryFallbackPoster
                  : rawMusicCover;
              const musicDurSec = videoDurationSec > 0 ? videoDurationSec : Math.max(1, item.duration || 42);
              const currentAudioSec =
                videoDurationSec > 0 ? videoCurrentTime : (Math.min(100, Math.max(0, progress)) / 100) * musicDurSec;

              return (
                <div className="w-full h-full relative flex flex-col items-center justify-center p-6 bg-gradient-to-b from-purple-950/40 via-neutral-950 to-black overflow-hidden">
                  {/* Blurred Background Glow (disabled in Eco mode) */}
                  {!saveData && (
                    <div
                      className="absolute inset-0 bg-cover bg-center filter blur-2xl opacity-30 scale-125 pointer-events-none"
                      style={{ backgroundImage: `url(${safeMusicCover})` }}
                    />
                  )}

                  {autoplayMutedFallback && !isMuted && (
                    <button
                      type="button"
                      data-prevent-swipe="true"
                      onClick={(e) => {
                        e.stopPropagation();
                        setAutoplayMutedFallback(false);
                        sound.resumeContext();
                        const extEl = getActiveExternalAudioEl();
                        if (extEl && !audioSynthFallbackActive) {
                          extEl.muted = false;
                          extEl.volume = 1.0;
                          extEl.play().catch(() => {});
                        } else {
                          sound.playTrack(item.audio?.soundType || 'synth');
                        }
                      }}
                      className="absolute top-14 right-4 z-30 px-3 py-1.5 rounded-full bg-black/80 hover:bg-black border border-purple-400/60 text-purple-200 text-xs font-bold flex items-center gap-1.5 shadow-lg cursor-pointer"
                    >
                      <VolumeX className="w-3.5 h-3.5 text-purple-400" />
                      <span>{translate(currentLang, 'fiEnableSoundBtn')}</span>
                    </button>
                  )}

                  {/* 3D Vinyl Emerging from Sleeve */}
                  <div className="relative w-64 h-64 my-auto flex items-center justify-center">
                    {/* Spinning Vinyl Record */}
                    <div
                      className={`absolute right-0 w-56 h-56 rounded-full bg-zinc-950 border-4 border-zinc-900 shadow-2xl flex items-center justify-center transition-transform duration-700 ${
                        isPlaying ? 'translate-x-12 spin-vinyl' : 'translate-x-4'
                      }`}
                      style={{
                        boxShadow: `0 0 30px ${item.musicAlbumMeta?.vinylColor || '#a855f7'}40`,
                      }}
                    >
                      {/* Vinyl Grooves */}
                      <div className="w-48 h-48 rounded-full border border-white/5 flex items-center justify-center">
                        <div className="w-40 h-40 rounded-full border border-white/5 flex items-center justify-center">
                          <div className="w-32 h-32 rounded-full border border-white/5 flex items-center justify-center">
                            {/* Center Label */}
                            <div
                              className="w-20 h-20 rounded-full flex flex-col items-center justify-center p-1 text-center shadow-inner"
                              style={{ backgroundColor: item.musicAlbumMeta?.vinylColor || '#a855f7' }}
                            >
                              <Disc className="w-4 h-4 text-black mb-0.5 animate-pulse" />
                              <span className="text-[8px] font-black text-black uppercase tracking-tighter truncate max-w-[70px]">
                                {displayAuthor.name || item.musicAlbumMeta?.artist || translate(currentLang, 'creatorLabel')}
                              </span>
                              <span className="text-[7px] text-black/80 font-mono">SIDE A</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Album Cover Art Sleeve */}
                    <div className="relative z-10 w-56 h-56 rounded-2xl overflow-hidden shadow-2xl border-2 border-white/15 bg-neutral-900">
                      <img
                        key={`${item.id}_album_${safeMusicCover}`}
                        src={safeMusicCover}
                        alt={item.title || displayAuthor.name}
                        loading="eager"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={(e) => handleImageFallback(e.currentTarget, categoryFallbackPoster)}
                        className="w-full h-full object-contain bg-black"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end p-3">
                        <div className="text-left">
                          <span className="text-[10px] text-cyan-300 font-mono uppercase tracking-wider block">
                            {item.musicAlbumMeta?.genre || translate(currentLang, 'vinylAlbumFallback')}
                          </span>
                          {(item.musicAlbumMeta?.albumName || item.title) ? (
                            <h4 className="text-xs font-bold text-white truncate max-w-[190px]">
                              {item.musicAlbumMeta?.albumName || item.title}
                            </h4>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Animated Soundwave Spectrum Bars + Interactive Timeline Scrubber */}
                  <div className="relative z-20 w-full px-5 mb-24 flex flex-col items-center gap-2">
                    <div className="w-full flex items-center justify-center gap-1.5 h-10 pointer-events-none">
                      {[40, 75, 55, 95, 60, 85, 45, 90, 70, 100, 50, 80, 65, 90, 40].map((h, i) => (
                        <div
                          key={i}
                          className="w-1.5 rounded-full transition-all duration-150"
                          style={{
                            height: isPlaying ? `${Math.max(15, (h * (progress % 100 + 20)) / 100)}%` : '20%',
                            backgroundColor: i % 2 === 0 ? (item.musicAlbumMeta?.vinylColor || '#a855f7') : '#06b6d4',
                            opacity: isPlaying ? 0.9 : 0.4,
                          }}
                        />
                      ))}
                    </div>

                    {hasResolvedExternalAudio && !audioSynthFallbackActive && (
                      <div
                        data-prevent-swipe="true"
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-xs flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/65 border border-white/15 backdrop-blur-md"
                      >
                        <span className="text-[10px] font-mono text-purple-200 tabular-nums shrink-0">
                          {formatMMSS(currentAudioSec)}
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={0.5}
                          value={Math.min(100, Math.max(0, progress))}
                          onChange={(e) => {
                            e.stopPropagation();
                            const pct = Number(e.target.value);
                            setProgress(pct);
                            const extEl = getActiveExternalAudioEl();
                            if (extEl && Number.isFinite(extEl.duration) && extEl.duration > 0) {
                              const nextT = (pct / 100) * extEl.duration;
                              extEl.currentTime = nextT;
                              setVideoCurrentTime(nextT);
                            }
                          }}
                          aria-label={translate(currentLang, 'fiMediaProgressAria')}
                          className="flex-1 h-1.5 accent-purple-400 cursor-pointer bg-white/20 rounded-full"
                        />
                        <span className="text-[10px] font-mono text-slate-300 tabular-nums shrink-0">
                          {formatMMSS(musicDurSec)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()
          ) : isPresentation && resolvedPresentation ? (
            /* Authentic PowerPoint Slide Deck Stage & Fullscreen Diaporama */
            (() => {
              const presentation = resolvedPresentation;
              const safeSlideIdx = Math.max(0, Math.min(activeSlideIdx, Math.max(0, presentation.slides.length - 1)));
              const activeSlide = presentation.slides[safeSlideIdx] || presentation.slides[0];
              const accent = activeSlide?.themeColor || '#f97316';
              const slideSections = activeSlide?.sections || [];
              const hasAuthenticCanvas = Boolean(activeSlide?.canvas);

              return (
                <div className="w-full h-full relative flex flex-col justify-between pt-12 px-1 sm:px-2.5 pb-[96px] sm:pb-[92px] bg-neutral-950 overflow-hidden text-left">
                  {hasAuthenticCanvas ? (
                    /* True WYSIWYG PowerPoint / PDF / ODP Slide Stage */
                    <div className="relative z-10 w-full flex-1 min-h-0 flex flex-col justify-between gap-1.5 overflow-hidden">
                      {/* Real Proportional Slide Canvas (maximized viewport) */}
                      <div className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden rounded-xl bg-black/50 p-0.5 sm:p-1">
                        <AuthenticSlideCanvas slide={activeSlide} />

                        {presentation.slides.length > 1 && (
                          <>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (safeSlideIdx > 0) {
                                  setActiveSlideIdx(safeSlideIdx - 1);
                                  sound.playSFX('laser');
                                }
                              }}
                              disabled={safeSlideIdx === 0}
                              aria-label={translate(currentLang, 'pptPrevSlideAria')}
                              className="absolute left-1.5 sm:left-2 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/70 hover:bg-black/90 disabled:opacity-20 text-white border border-white/20 flex items-center justify-center cursor-pointer transition-opacity z-20"
                            >
                              <ChevronLeft className="w-5 h-5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (safeSlideIdx < presentation.slides.length - 1) {
                                  setActiveSlideIdx(safeSlideIdx + 1);
                                  sound.playSFX('laser');
                                }
                              }}
                              disabled={safeSlideIdx === presentation.slides.length - 1}
                              aria-label={translate(currentLang, 'pptNextSlideAria')}
                              className="absolute right-1.5 sm:right-2 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/70 hover:bg-black/90 disabled:opacity-20 text-white border border-white/20 flex items-center justify-center cursor-pointer transition-opacity z-20"
                            >
                              <ChevronRight className="w-5 h-5" />
                            </button>
                          </>
                        )}
                      </div>

                      {/* Optional Speaker Notes */}
                      {activeSlide?.speakerNotes && showSpeakerNotes && (
                        <div
                          className="px-2.5 py-2 rounded-xl bg-neutral-900 border border-white/15 text-[11px] text-slate-200 max-h-20 overflow-y-auto overscroll-y-contain touch-pan-y shrink-0"
                        >
                          <span className="font-bold text-orange-400 mr-1.5">
                            {translate(currentLang, 'slideNotes')} :
                          </span>
                          {activeSlide.speakerNotes}
                        </div>
                      )}

                      {/* Compact Bottom Controls Bar */}
                      <div className="flex items-center justify-between gap-2 px-1 shrink-0">
                        <div className="flex items-center gap-1.5">
                          <span className="h-9 px-2.5 rounded-lg bg-white/10 text-slate-200 font-mono text-[11px] tabular-nums flex items-center whitespace-nowrap">
                            {safeSlideIdx + 1} / {presentation.slides.length}
                          </span>
                          {activeSlide?.speakerNotes && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setShowSpeakerNotes(!showSpeakerNotes);
                                sound.playSFX('laser');
                              }}
                              className="h-9 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                            >
                              <FileText className="w-3.5 h-3.5 text-orange-400" />
                              <span>
                                {showSpeakerNotes
                                  ? translate(currentLang, 'slideHideNotes')
                                  : translate(currentLang, 'slideNotes')}
                              </span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              togglePlayPause();
                            }}
                            aria-label={
                              isPlaying
                                ? translate(currentLang, 'fiSlidePauseAria')
                                : translate(currentLang, 'fiSlideResumeAria')
                            }
                            className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                          >
                            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsPresentationFullscreen(true);
                            sound.playSFX('coin');
                          }}
                          className="h-9 px-3 rounded-lg bg-orange-500 hover:bg-orange-400 text-black font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>{translate(currentLang, 'pptModeSlideshow')}</span>
                        </button>
                      </div>

                      {/* Compact Proportional Slide Filmstrip */}
                      {presentation.slides.length > 1 && (
                        <div
                          className="flex items-center gap-1.5 overflow-x-auto touch-pan-x no-scrollbar pb-0.5 shrink-0"
                        >
                          {presentation.slides.map((s, sIdx) => (
                            <button
                              key={s.id || sIdx}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveSlideIdx(sIdx);
                                sound.playSFX('laser');
                              }}
                              className={`relative shrink-0 w-16 h-9 rounded-md overflow-hidden border-2 transition-all cursor-pointer bg-black ${
                                safeSlideIdx === sIdx
                                  ? 'border-orange-500 opacity-100'
                                  : 'border-white/15 opacity-60 hover:opacity-100'
                              }`}
                            >
                              <AuthenticSlideCanvas slide={s} maxHeightPx={36} />
                              <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/80 text-[8px] font-mono text-white tabular-nums">
                                {sIdx + 1}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Structured Manual Presentation Card (created manually in editor) */
                    <>
                      <div
                        className="relative z-10 w-full flex-1 min-h-0 bg-neutral-900/90 border border-white/15 rounded-2xl p-4 md:p-5 shadow-2xl flex flex-col justify-between overflow-hidden"
                        style={{ borderTop: `3px solid ${accent}` }}
                      >
                        <div className="flex items-center justify-between pb-2.5 border-b border-white/10 text-xs shrink-0 gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <Presentation className="w-4 h-4 text-orange-400 shrink-0" />
                            <span className="font-bold text-white text-xs truncate">
                              {presentation.deckTitle}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                              {safeSlideIdx + 1} / {presentation.slides.length}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setIsPresentationFullscreen(true);
                                sound.playSFX('coin');
                              }}
                              aria-label={translate(currentLang, 'fiFullscreenSlidesAria')}
                              className="px-2 py-1 rounded-lg bg-orange-500 hover:bg-orange-400 text-black font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                            >
                              <Maximize2 className="w-3 h-3" />
                              <span>{translate(currentLang, 'pptFullscreenBtn')}</span>
                            </button>
                          </div>
                        </div>

                        <div
                          className="flex-1 overflow-y-auto overscroll-y-contain touch-pan-y no-scrollbar py-3 pr-0.5 space-y-3"
                        >
                          {activeSlide?.imageUrl && (
                            <figure className="rounded-xl overflow-hidden border border-white/15 bg-black/60">
                              <img
                                src={activeSlide.imageUrl}
                                alt={activeSlide.imageCaption || activeSlide.title}
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  const parent = e.currentTarget.closest('figure');
                                  if (parent) (parent as HTMLElement).style.display = 'none';
                                  else e.currentTarget.style.display = 'none';
                                }}
                                className="w-full max-h-56 object-contain"
                              />
                              {activeSlide.imageCaption && (
                                <figcaption className="px-3 py-1 text-[10px] text-slate-300 bg-black/75 border-t border-white/10">
                                  {activeSlide.imageCaption}
                                </figcaption>
                              )}
                            </figure>
                          )}

                          <div>
                            <h3 className="text-lg md:text-2xl font-black text-white leading-tight font-display">
                              {activeSlide?.title}
                            </h3>
                            {activeSlide?.subtitle && (
                              <p className="text-xs sm:text-sm text-orange-300/90 font-medium mt-1">
                                {activeSlide.subtitle}
                              </p>
                            )}
                          </div>

                          {activeSlide?.bodyText && (
                            <p className="text-xs md:text-sm text-slate-100 leading-relaxed whitespace-pre-line">
                              {activeSlide.bodyText}
                            </p>
                          )}

                          {slideSections.length > 0 && (
                            <div className="space-y-2.5">
                              {slideSections.map((sec, sIdx) => (
                                <div
                                  key={sec.id || sIdx}
                                  className="p-3 rounded-xl bg-white/[0.04] border border-white/10 space-y-2"
                                >
                                  <h4 className="text-xs md:text-sm font-bold text-white leading-snug">
                                    {sec.heading}
                                  </h4>
                                  {sec.body && (
                                    <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-line">
                                      {sec.body}
                                    </p>
                                  )}
                                  {sec.imageUrl && (
                                    <img
                                      src={sec.imageUrl}
                                      alt={sec.imageCaption || sec.heading}
                                      referrerPolicy="no-referrer"
                                      onError={(e) => {
                                        e.currentTarget.style.display = 'none';
                                      }}
                                      className="w-full max-h-40 object-contain rounded-lg bg-black/60"
                                    />
                                  )}
                                </div>
                              ))}
                            </div>
                          )}

                          {activeSlide?.bulletPoints && activeSlide.bulletPoints.length > 0 && (
                            <ul className="space-y-1.5 pt-1 list-disc list-inside text-xs md:text-sm text-slate-200">
                              {activeSlide.bulletPoints.map((bp, i) => (
                                <li key={i} className="leading-relaxed">
                                  {bp}
                                </li>
                              ))}
                            </ul>
                          )}

                          {activeSlide?.speakerNotes && showSpeakerNotes && (
                            <div className="p-2.5 rounded-xl bg-orange-500/10 border border-orange-500/20 text-[11px] text-orange-200 italic">
                              <span className="font-bold not-italic text-orange-400 block mb-0.5">
                                {translate(currentLang, 'slideNotes')} :
                              </span>
                              {activeSlide.speakerNotes}
                            </div>
                          )}
                        </div>

                        <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs shrink-0">
                          {activeSlide?.speakerNotes ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setShowSpeakerNotes(!showSpeakerNotes);
                                sound.playSFX('laser');
                              }}
                              className="h-9 px-2 text-[11px] text-slate-300 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5 text-orange-400" />
                              <span>
                                {showSpeakerNotes
                                  ? translate(currentLang, 'slideHideNotes')
                                  : translate(currentLang, 'slideNotes')}
                              </span>
                            </button>
                          ) : (
                            <span />
                          )}

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (safeSlideIdx > 0) {
                                  setActiveSlideIdx(safeSlideIdx - 1);
                                  sound.playSFX('laser');
                                }
                              }}
                              disabled={safeSlideIdx === 0}
                              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-20 text-white flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <ChevronLeft className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                togglePlayPause();
                              }}
                              aria-label={
                                isPlaying
                                  ? translate(currentLang, 'fiSlidePauseAria')
                                  : translate(currentLang, 'fiSlideResumeAria')
                              }
                              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
                            >
                              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (safeSlideIdx < presentation.slides.length - 1) {
                                  setActiveSlideIdx(safeSlideIdx + 1);
                                  sound.playSFX('laser');
                                }
                              }}
                              disabled={safeSlideIdx === presentation.slides.length - 1}
                              className="w-9 h-9 rounded-full bg-orange-500 hover:bg-orange-400 disabled:opacity-20 text-black flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {presentation.slides.length > 1 && (
                        <div className="relative z-10 flex items-center justify-center flex-wrap gap-1.5 pt-1.5 px-4 shrink-0">
                          {presentation.slides.map((_, sIdx) => (
                            <button
                              key={sIdx}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveSlideIdx(sIdx);
                                sound.playSFX('laser');
                              }}
                              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                                safeSlideIdx === sIdx
                                  ? 'w-5 bg-orange-400'
                                  : 'w-1.5 bg-white/25 hover:bg-white/50'
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </>
                  )}

                  {/* Fullscreen Diaporama Portal (maximized edge-to-edge slide viewport) */}
                  {isPresentationFullscreen &&
                    createPortal(
                      <div
                        className="fixed inset-0 z-[120] bg-black/95 backdrop-blur-md flex flex-col justify-between p-2 sm:p-3 select-none"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-between gap-3 text-white shrink-0 px-1">
                          <div className="flex items-center gap-2 min-w-0 text-xs">
                            <Presentation className="w-4 h-4 text-orange-400 shrink-0" />
                            <span className="font-bold truncate">{presentation.deckTitle}</span>
                            <span className="text-slate-400 font-mono tabular-nums shrink-0">
                              · {safeSlideIdx + 1} / {presentation.slides.length}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsPresentationFullscreen(false)}
                            className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Minimize2 className="w-4 h-4" />
                            <span>{translate(currentLang, 'closeBtn')}</span>
                          </button>
                        </div>

                        <div className="relative flex-1 min-h-0 flex items-center justify-center my-1.5 overflow-hidden">
                          <div className="w-full h-full flex items-center justify-center overflow-hidden">
                            {activeSlide?.canvas ? (
                              <AuthenticSlideCanvas slide={activeSlide} />
                            ) : (
                              <div className="max-w-3xl w-full bg-neutral-900 border border-white/15 rounded-2xl p-6 text-white space-y-3">
                                <h3 className="text-2xl font-bold">{activeSlide?.title}</h3>
                                {activeSlide?.bodyText && (
                                  <p className="text-base text-slate-200 whitespace-pre-line">
                                    {activeSlide.bodyText}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>

                          {presentation.slides.length > 1 && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  if (safeSlideIdx > 0) {
                                    setActiveSlideIdx(safeSlideIdx - 1);
                                    sound.playSFX('laser');
                                  }
                                }}
                                disabled={safeSlideIdx === 0}
                                aria-label={translate(currentLang, 'pptPrevSlideAria')}
                                className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/70 hover:bg-black/90 disabled:opacity-20 text-white border border-white/20 flex items-center justify-center cursor-pointer z-20"
                              >
                                <ChevronLeft className="w-6 h-6" />
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  if (safeSlideIdx < presentation.slides.length - 1) {
                                    setActiveSlideIdx(safeSlideIdx + 1);
                                    sound.playSFX('laser');
                                  }
                                }}
                                disabled={safeSlideIdx === presentation.slides.length - 1}
                                aria-label={translate(currentLang, 'pptNextSlideAria')}
                                className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/70 hover:bg-black/90 disabled:opacity-20 text-white border border-white/20 flex items-center justify-center cursor-pointer z-20"
                              >
                                <ChevronRight className="w-6 h-6" />
                              </button>
                            </>
                          )}
                        </div>

                        {activeSlide?.speakerNotes && (
                          <div className="max-w-3xl mx-auto w-full px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-300 text-center shrink-0 mb-1">
                            {activeSlide.speakerNotes}
                          </div>
                        )}

                        {presentation.slides.length > 1 && (
                          <div className="flex items-center justify-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 shrink-0">
                            {presentation.slides.map((s, sIdx) => (
                              <button
                                key={s.id || sIdx}
                                type="button"
                                onClick={() => {
                                  setActiveSlideIdx(sIdx);
                                  sound.playSFX('laser');
                                }}
                                className={`relative shrink-0 w-20 h-11 rounded-md overflow-hidden border-2 cursor-pointer bg-black ${
                                  safeSlideIdx === sIdx
                                    ? 'border-orange-500 opacity-100'
                                    : 'border-white/20 opacity-60 hover:opacity-100'
                                }`}
                              >
                                {s.canvas ? (
                                  <AuthenticSlideCanvas slide={s} maxHeightPx={44} />
                                ) : (
                                  <div className="w-full h-full p-1 text-[9px] text-white font-semibold truncate bg-neutral-900">
                                    {s.title}
                                  </div>
                                )}
                                <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/80 text-[8px] font-mono text-white tabular-nums">
                                  {sIdx + 1}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>,
                      document.body
                    )}
                </div>
              );
            })()
          ) : isTextPost ? (
            /* Typographic Fullscreen Text Post */
            <div
              className={`w-full h-full relative flex flex-col justify-center items-center px-6 py-12 select-none overflow-hidden ${
                item.textGradient || 'bg-gradient-to-br from-[#120b05] via-neutral-950 to-black'
              }`}
            >
              {/* Subtle ambient lighting */}
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-white/10 via-transparent to-transparent pointer-events-none" />
              <div className="absolute top-16 left-6 text-white/10 font-serif text-8xl font-black select-none pointer-events-none">
                “
              </div>
              <div className="absolute bottom-24 right-6 text-white/10 font-serif text-8xl font-black select-none pointer-events-none">
                ”
              </div>

              {/* Main Content Card */}
              <div className="relative z-10 max-w-md w-full my-auto flex flex-col items-center text-center">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/20 backdrop-blur-md text-[11px] font-semibold text-white/90 mb-6 shadow-sm">
                  <FileText className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{translate(currentLang, 'textPostBadge')}</span>
                </div>

                {item.textContent && (
                  <p className="text-xl sm:text-2xl font-bold text-white tracking-wide leading-relaxed font-display drop-shadow-md">
                    {item.textContent}
                  </p>
                )}

                {item.title && item.title.trim() && item.title !== item.textContent && (
                  <h4 className="mt-4 text-xs font-semibold text-white/70 uppercase tracking-widest font-mono">
                    — {item.title} —
                  </h4>
                )}

                {/* Tag Pills */}
                {item.tags && item.tags.length > 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-1.5 mt-6">
                    {item.tags
                      .map((t) => t.replace(/^#+/, '').trim())
                      .filter(Boolean)
                      .map((cleanTag, tIdx) => (
                        <span
                          key={`${cleanTag}_${tIdx}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectTag(cleanTag);
                          }}
                          className="text-xs px-2.5 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-cyan-300 font-medium cursor-pointer transition-colors"
                        >
                          {cleanTag}
                        </span>
                      ))}
                  </div>
                )}
              </div>
            </div>
          ) : isGame ? (
            /* Playable 60FPS In-Feed HTML5 Game Stage (pt-14 keeps top Son ON/OFF bar clear, no bottom clutter) */
            <div 
              data-interactive-game="true"
              className="w-full h-full relative flex flex-col justify-between overflow-hidden bg-neutral-950 select-none px-1.5 pt-14 pb-10 pointer-events-auto"
            >
              {/* Compact Game Top HUD */}
              <div className="relative z-10 px-1.5 pb-1.5 flex items-center justify-between gap-1.5 pointer-events-none shrink-0">
                <div className="flex items-center gap-1.5 pointer-events-auto min-w-0">
                  <div className="px-3 py-1 rounded-full bg-orange-500/20 text-orange-200 border border-orange-400/50 font-mono font-bold flex items-center gap-1.5 shadow-lg backdrop-blur-md">
                    <Gamepad2 className="w-4 h-4 text-orange-400" />
                    <span className="text-xs sm:text-sm uppercase">{translate(currentLang, 'score')}: {gameScore}</span>
                  </div>
                  {recordToast && (
                    <span className="px-2.5 py-1 rounded-full bg-emerald-500/90 text-black text-[11px] font-extrabold shadow-lg truncate max-w-[200px]">
                      {recordToast}
                    </span>
                  )}
                  {item.customGameConfig?.is3dBeta && (
                    <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/50 text-[10px] font-mono font-bold text-cyan-200 flex items-center gap-1 shrink-0">
                      <Box className="w-3 h-3" />
                      <span>3D</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 pointer-events-auto">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      sound.playSFX('coin');
                      setIsMultiplayerOpen(true);
                    }}
                    title={translate(currentLang, 'fiMpHudTitle')}
                    className={`h-8 px-2.5 rounded-full border text-xs font-bold flex items-center gap-1 shadow-lg backdrop-blur-md cursor-pointer transition-all active:scale-95 ${
                      mpRoom
                        ? 'bg-cyan-500/30 border-cyan-300 text-cyan-100 animate-pulse'
                        : 'bg-neutral-900/90 hover:bg-cyan-500/20 text-cyan-200 border-cyan-400/45'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5 text-cyan-300" />
                    <span className="hidden sm:inline">
                      {mpRoom ? `#${mpRoom.code}` : translate(currentLang, 'fiMpBtnLabel')}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleWatermarkedClipRecord();
                    }}
                    title={translate(currentLang, 'fiClipExportTitle')}
                    className={`h-8 px-2.5 rounded-full border text-xs font-bold flex items-center gap-1 shadow-lg backdrop-blur-md cursor-pointer transition-all active:scale-95 ${
                      isRecordingClip
                        ? 'bg-rose-600 text-white border-rose-300 animate-pulse'
                        : 'bg-neutral-900/90 hover:bg-rose-500/20 text-rose-200 border-rose-400/40'
                    }`}
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">
                      {isRecordingClip ? `REC ${clipElapsedSec}s` : translate(currentLang, 'fiClipExportBtn')}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsLeaderboardOpen(true);
                      loadLeaderboard();
                      sound.playSFX('coin');
                    }}
                    title={translate(currentLang, 'fiLeaderboardBtnTitle')}
                    className="h-8 px-2.5 rounded-full bg-neutral-900/90 hover:bg-amber-500/20 text-amber-300 border border-amber-400/45 text-xs font-bold flex items-center gap-1 shadow-lg backdrop-blur-md cursor-pointer transition-all active:scale-95"
                  >
                    <Trophy className="w-3.5 h-3.5 text-amber-400" />
                    <span className="hidden sm:inline">Top</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      restartCurrentGame();
                    }}
                    title={translate(currentLang, 'restartTitle')}
                    aria-label={translate(currentLang, 'btnPlayAgain')}
                    className="h-8 px-2.5 rounded-full bg-neutral-900/90 hover:bg-orange-500/20 text-orange-200 border border-orange-400/40 text-xs font-bold flex items-center gap-1 shadow-lg backdrop-blur-md cursor-pointer transition-all active:scale-95"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-orange-400" />
                    <span className="hidden sm:inline">{translate(currentLang, 'btnPlayAgain')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!canExportGameHtml) {
                        onOpenSubscriptions?.();
                        return;
                      }
                      setIsWebExportOpen(true);
                    }}
                    title={translate(currentLang, 'webPublishTitle')}
                    className="h-8 px-2.5 rounded-full bg-neutral-900/90 hover:bg-orange-500/20 text-orange-200 border border-orange-400/40 text-xs font-mono font-bold flex items-center gap-1 shadow-lg backdrop-blur-md cursor-pointer transition-all active:scale-95"
                  >
                    {canExportGameHtml ? (
                      <Globe className="w-3.5 h-3.5 text-orange-400" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-orange-400" />
                    )}
                    <span>{translate(currentLang, 'websiteBtn')}</span>
                  </button>
                </div>
              </div>

              {/* Active 4-digit Multiplayer Room Mini HUD */}
              {(mpRoom || mpErrorMsg) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMpErrorMsg(null);
                    setIsMultiplayerOpen(true);
                  }}
                  className={`relative z-10 mx-1.5 mb-1 px-2.5 py-1 rounded-xl border flex items-center justify-between gap-2 text-[10px] cursor-pointer shrink-0 ${
                    mpErrorMsg
                      ? 'bg-rose-500/20 border-rose-400/50 text-rose-100'
                      : 'bg-cyan-500/20 border-cyan-400/50 text-cyan-100'
                  }`}
                >
                  <span className="font-mono font-black truncate">
                    {mpErrorMsg
                      ? mpErrorMsg
                      : translateVars(currentLang, 'fiMpRoomPlayersHud', {
                          code: mpRoom?.code || '',
                          n: mpRoom?.players.length || 0,
                        })}
                  </span>
                  {mpRoom && !mpErrorMsg && (
                    <span className="truncate font-semibold">
                      {mpRoom.players[0]
                        ? translateVars(currentLang, 'fiMpFirstRank', {
                            name: mpRoom.players[0].displayName,
                            score: mpRoom.players[0].score,
                          })
                        : translate(currentLang, 'fiMpOpenRoom')}
                    </span>
                  )}
                </button>
              )}

              {/* Compact Inline Top-3 Scoreboard (auto-refreshes after game over) */}
              {(() => {
                const myHandleLower = (currentUser?.username || '').toLowerCase();
                const myRankIdx = myHandleLower
                  ? leaderboardEntries.findIndex((e) => e.username.toLowerCase() === myHandleLower)
                  : -1;
                return (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsLeaderboardOpen(true);
                      loadLeaderboard();
                    }}
                    className="relative z-10 mx-1.5 mb-1.5 px-2.5 py-1 rounded-xl bg-black/75 hover:bg-neutral-900/90 border border-amber-400/25 flex items-center justify-between gap-2 text-[10px] text-slate-200 cursor-pointer shrink-0 overflow-hidden"
                  >
                    <div className="flex items-center gap-2 min-w-0 overflow-hidden">
                      <Trophy className="w-3 h-3 text-amber-400 shrink-0" />
                      {leaderboardEntries.length === 0 ? (
                        <span className="text-slate-400 truncate">
                          {loadingLeaderboard
                            ? translate(currentLang, 'fiLeaderboardLoadingShort')
                            : translate(currentLang, 'fiLeaderboardOpenTop3')}
                        </span>
                      ) : (
                        <div className="flex items-center gap-2 min-w-0 truncate">
                          {leaderboardEntries.slice(0, 3).map((entry, idx) => (
                            <span key={`${entry.username}_${idx}`} className="truncate font-mono">
                              <strong className={idx === 0 ? 'text-amber-300' : idx === 1 ? 'text-slate-200' : 'text-orange-300'}>
                                #{idx + 1}
                              </strong>{' '}
                              @{entry.username} · {entry.score}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    {myRankIdx >= 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-orange-500/20 border border-orange-400/40 text-orange-200 font-mono font-bold shrink-0">
                        {translateVars(currentLang, 'fiLeaderboardYouRank', {
                          rank: myRankIdx + 1,
                          score: leaderboardEntries[myRankIdx].score,
                        })}
                      </span>
                    )}
                  </button>
                );
              })()}

              {/* Full-Height 9:16 Vertical Game Arena (Direct Canvas / Iframe Interaction) */}
              {hasCustomHtmlGame && item.customGameConfig?.customHtml ? (
                <div
                  data-interactive-game="true"
                  data-swipe-lock="true"
                  onClick={(e) => e.stopPropagation()}
                  className="relative flex-1 w-full min-h-0 rounded-2xl overflow-hidden border-2 border-orange-500/45 shadow-[0_0_32px_rgba(249,115,22,0.22)] bg-[#060506] select-none"
                >
                  {isActive ? (
                    <iframe
                      ref={gameIframeRef}
                      key={`${item.id}_${gameRestartNonce}`}
                      srcDoc={withMuteBridgeHtml(item.customGameConfig.customHtml)}
                      sandbox="allow-scripts"
                      title={item.title}
                      onLoad={() => {
                        try {
                          gameIframeRef.current?.contentWindow?.postMessage(
                            { type: 'multiscroll_mute', muted: isMuted },
                            '*'
                          );
                        } catch {
                          // ignore
                        }
                      }}
                      className="absolute inset-0 w-full h-full border-0 bg-[#060506] block"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-[#060506]">
                      <Gamepad2 className="w-10 h-10 text-orange-400/70" />
                    </div>
                  )}
                </div>
              ) : (
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  if (gameIsOver) {
                    restartCurrentGame();
                    return;
                  }
                  const rect = e.currentTarget.getBoundingClientRect();
                  const clickX = e.clientX - rect.left;
                  const clickY = e.clientY - rect.top;
                  const gType = item.gameType || 'cyber_runner';

                  if (gType === 'graviton_runner') {
                    sound.playSFX('laser');
                    setGravityState((prev) => (prev === 'floor' ? 'ceiling' : 'floor'));
                  } else if (gType === 'flappy_cosmic') {
                    sound.playSFX('laser');
                    setFlappyJumpTrigger((t) => t + 1);
                  } else if (gType === 'ninja_slash') {
                    sound.playSFX('laser');
                    const track = clickX < rect.width / 3 ? 0 : clickX < (rect.width * 2) / 3 ? 1 : 2;
                    setSlashTrigger({ track, time: Date.now() });
                  } else if (gType === 'space_shooter') {
                    sound.playSFX('laser');
                    shootLaserTriggerRef.current = Date.now();
                    if (clickX < rect.width / 2) setGameLane((prev) => Math.max(0, prev - 1));
                    else setGameLane((prev) => Math.min(2, prev + 1));
                  } else if (gType === 'retro_pong') {
                    sound.playSFX('laser');
                    if (clickX < rect.width / 2) setPaddleX((prev) => Math.max(20, prev - 40));
                    else setPaddleX((prev) => Math.min(340 - 75, prev + 40));
                  } else if (gType === 'custom_procedural') {
                    const cfg = item.customGameConfig || { title: localizeTitleAndText(item.title, currentLang), genre: translate(currentLang, 'gameLabel'), playerColor: '#f59e0b', speed: 1, difficulty: 'normal', gameType: 'custom_procedural' };
                    const curEngine = resolveEngineType(cfg);
                    const scaleX = 380 / rect.width;
                    const scaleY = 380 / rect.height;
                    const tapCanvasX = clickX * scaleX;
                    const tapCanvasY = clickY * scaleY;
                    if (proceduralGameStateRef.current) {
                      let tapAction: 'left' | 'right' | 'up' | 'down' | 'action' | 'jump' | 'guard' | 'tap' = 'tap';
                      if (curEngine === 'platformer') {
                        tapAction = clickY < rect.height * 0.45 ? 'jump' : clickX < rect.width * 0.45 ? 'left' : clickX > rect.width * 0.55 ? 'right' : 'jump';
                      } else if (curEngine === 'racing') {
                        tapAction = clickX < rect.width * 0.35 ? 'left' : clickX > rect.width * 0.65 ? 'right' : 'action';
                      } else if (curEngine === 'boxing') {
                        tapAction = clickY > rect.height * 0.68 ? 'guard' : clickX < rect.width * 0.38 ? 'left' : 'action';
                      }
                      handleProceduralAction(
                        proceduralGameStateRef.current,
                        cfg,
                        tapAction,
                        (pts) => setGameScore((s) => s + pts),
                        { x: tapCanvasX, y: tapCanvasY }
                      );
                    }
                  } else {
                    sound.playSFX('laser');
                    if (clickX < rect.width / 2) setGameLane((prev) => Math.max(0, prev - 1));
                    else setGameLane((prev) => Math.min(2, prev + 1));
                  }
                }}
                className="relative flex-1 w-full min-h-0 rounded-2xl overflow-hidden border-2 border-orange-500/45 shadow-[0_0_32px_rgba(249,115,22,0.22)] bg-black cursor-pointer flex items-center justify-center select-none"
              >
                {/* Game Canvas rendered inside full 9:16 portrait stage */}
                <canvas
                  ref={gameCanvasRef}
                  className="w-full h-full block object-contain"
                />

                {/* Game Over Screen inside the arena */}
                {gameIsOver && (
                  <div className="absolute inset-0 z-20 bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center pointer-events-auto">
                    <div className="w-16 h-16 rounded-full bg-rose-500/20 border-2 border-rose-500 flex items-center justify-center text-rose-400 mb-3 animate-pulse">
                      <Gamepad2 className="w-8 h-8" />
                    </div>
                    <h3 className="text-2xl font-black text-white font-display">
                      {translate(currentLang, 'gameOver')}
                    </h3>
                    <p className="text-lg text-orange-300 font-mono mt-1 font-bold">
                      {translate(currentLang, 'score')} : {gameScore}
                    </p>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        restartCurrentGame();
                      }}
                      className="mt-5 px-6 py-3 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-black text-sm font-extrabold shadow-lg shadow-orange-500/30 active:scale-95 transition-all cursor-pointer flex items-center gap-2"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>{translate(currentLang, 'btnPlayAgain')}</span>
                    </button>
                  </div>
                )}
              </div>
              )}
            </div>
          ) : isApp ? (
            /* Interactive 6-AI HTML5 Mini-App Stage (pt-14 keeps top Son ON/OFF bar clear) */
            <div
              data-interactive-app="true"
              className="w-full h-full relative flex flex-col justify-between overflow-hidden bg-neutral-950 select-none px-1.5 pt-14 pb-10 pointer-events-auto"
            >
              {/* Compact App Top Bar */}
              <div className="relative z-10 px-1.5 pb-1.5 flex items-center justify-between gap-1.5 pointer-events-none shrink-0">
                <div className="flex items-center gap-1.5 pointer-events-auto min-w-0">
                  <div className="px-3 py-1 rounded-full bg-cyan-500/20 text-cyan-200 border border-cyan-400/50 font-mono font-bold flex items-center gap-1.5 shadow-lg backdrop-blur-md min-w-0">
                    <AppWindow className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span className="text-xs truncate">
                      {item.customAppConfig?.categoryLabel || translate(currentLang, 'appLabel')}
                    </span>
                  </div>
                  {item.customAppConfig?.is3dBeta && (
                    <span className="px-2 py-0.5 rounded-full bg-purple-500/20 border border-purple-400/50 text-[10px] font-mono font-bold text-purple-200 flex items-center gap-1 shrink-0">
                      <Box className="w-3 h-3" />
                      <span>3D</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 pointer-events-auto shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      sound.playSFX('coin');
                      setGameRestartNonce((n) => n + 1);
                    }}
                    title={translate(currentLang, 'btnResetApp')}
                    aria-label={translate(currentLang, 'btnResetApp')}
                    className="h-8 px-2.5 rounded-full bg-neutral-900/90 hover:bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 text-xs font-bold flex items-center gap-1 shadow-lg backdrop-blur-md cursor-pointer transition-all active:scale-95"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-cyan-400" />
                    <span className="hidden sm:inline">{translate(currentLang, 'btnResetApp')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!canExportGameHtml) {
                        onOpenSubscriptions?.();
                        return;
                      }
                      setIsWebExportOpen(true);
                    }}
                    title={translate(currentLang, 'webPublishTitle')}
                    className="h-8 px-2.5 rounded-full bg-neutral-900/90 hover:bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 text-xs font-mono font-bold flex items-center gap-1 shadow-lg backdrop-blur-md cursor-pointer transition-all active:scale-95"
                  >
                    {canExportGameHtml ? (
                      <Globe className="w-3.5 h-3.5 text-cyan-400" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-orange-400" />
                    )}
                    <span>{translate(currentLang, 'websiteBtn')}</span>
                  </button>
                </div>
              </div>

              {/* Full-Height 9:16 Interactive Application Sandbox */}
              <div
                data-interactive-app="true"
                data-swipe-lock="true"
                onClick={(e) => e.stopPropagation()}
                className="relative flex-1 w-full min-h-0 rounded-2xl overflow-hidden border-2 border-cyan-500/45 shadow-[0_0_32px_rgba(6,182,212,0.22)] bg-[#060506] select-none"
              >
                {isActive ? (
                  <iframe
                    ref={gameIframeRef}
                    key={`${item.id}_${gameRestartNonce}`}
                    srcDoc={withMuteBridgeHtml(
                      item.customAppConfig?.customHtml ||
                        buildCustomAppHtml({
                          userPrompt:
                            item.customAppConfig?.playerPrompt ||
                            item.title ||
                            translate(currentLang, 'fiAppFallbackPrompt'),
                          title: item.title || translate(currentLang, 'studioFallbackAppTitle'),
                          categoryLabel: item.customAppConfig?.categoryLabel,
                          accentColor: item.customAppConfig?.accentColor,
                          lang: currentLang,
                        })
                    )}
                    sandbox="allow-scripts"
                    title={item.title || translate(currentLang, 'fiAppFallbackWindowTitle')}
                    onLoad={() => {
                      try {
                        gameIframeRef.current?.contentWindow?.postMessage(
                          { type: 'multiscroll_mute', muted: isMuted },
                          '*'
                        );
                      } catch {
                        // ignore
                      }
                    }}
                    className="absolute inset-0 w-full h-full border-0 bg-[#060506] block"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-[#060506]">
                    <AppWindow className="w-10 h-10 text-cyan-400/70" />
                  </div>
                )}
              </div>
            </div>
          ) : isFilm ? (
            /* Dedicated Panavision 2.39:1 Cinema Player (> 20 min rule strictly enforced) */
            <div className="w-full h-full relative flex flex-col justify-between overflow-hidden bg-black text-left">
              
              {/* Top 2.39:1 Letterbox Matte (pt-14 stays clear of Top Son ON/OFF Bar) */}
              <div className="relative z-10 w-full pt-14 pb-2.5 bg-black border-b border-amber-500/20 flex items-center justify-between px-4">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                  <span className="text-xs font-mono text-amber-300 uppercase tracking-wider font-bold">
                    {translate(currentLang, 'fiCinemaBanner')}
                  </span>
                </div>
                <div className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-xs font-mono text-amber-300 font-bold">
                  {Math.floor(filmMinutes / 60)}h {filmMinutes % 60}m ({filmMinutes} min)
                </div>
              </div>

              {/* Full 9:16 Vertical Cinema Presentation */}
              <div className="relative flex-1 w-full h-full bg-black flex items-center justify-center overflow-hidden">
                <video
                  key={`${item.id}_film_${videoRetryNonce}`}
                  ref={videoRef}
                  src={videoSrc}
                  poster={
                    offlinePosterOverride ||
                    (isPlaceholderPosterUrl(item.posterUrl) ? undefined : item.posterUrl)
                  }
                  autoPlay={isActive && !(saveData && isMediaVideo)}
                  loop={!saveData && !Boolean(onMediaAutoAdvance && hasNextFeedItem)}
                  playsInline
                  muted={isMuted || autoplayMutedFallback || (isAppliedAudioTrack && (Boolean(item.audioUrl) || Boolean(item.audio?.soundType)))}
                  preload={
                  saveData
                    ? 'none'
                    : isActive
                    ? isSlowNetwork
                      ? 'metadata'
                      : 'auto'
                    : isPreloaded && !isSlowNetwork
                    ? 'auto'
                    : 'metadata'
                }
                  style={{ filter: getFilterCss(item.filterApplied) }}
                  onLoadStart={() => { if (!saveData || isPlaying) setIsVideoBuffering(true); }}
                  onWaiting={() => { if (!saveData || isPlaying) setIsVideoBuffering(true); }}
                  onProgress={(e) => {
                    updateBufferedPercent(e.currentTarget);
                    if (e.currentTarget.readyState >= 2) setIsVideoBuffering(false);
                  }}
                  onCanPlay={() => {
                    setIsVideoBuffering(false);
                    if (isActive && isPlaying) safePlayVideoEl(videoRef.current);
                  }}
                  onCanPlayThrough={() => setIsVideoBuffering(false)}
                  onLoadedData={() => setIsVideoBuffering(false)}
                  onPlaying={() => setIsVideoBuffering(false)}
                  onStalled={(e) => handleVideoStalled(e.currentTarget)}
                  onLoadedMetadata={(e) => {
                    setIsVideoBuffering(false);
                    const v = e.currentTarget;
                    v.playbackRate = playbackRate;
                    const dur = v.duration || 0;
                    setVideoDurationSec(dur);
                    updateBufferedPercent(v);
                    if (videoRetryNonce > 0 && lastStableTimeRef.current > 2 && Number.isFinite(dur) && lastStableTimeRef.current < dur - 1) {
                      v.currentTime = lastStableTimeRef.current;
                    } else if (!hasAppliedResumeRef.current) {
                      hasAppliedResumeRef.current = true;
                      const saved = storage.getWatchProgress(item.id);
                      if (saved && saved.seconds > 2 && Number.isFinite(dur) && dur > 3 && saved.seconds < dur - 2) {
                        v.currentTime = saved.seconds;
                        setFilmCurrentSeconds(Math.floor(saved.seconds));
                        setResumedFromSec(saved.seconds);
                      } else {
                        setResumedFromSec(null);
                      }
                    }
                    if (isActive && isPlaying) safePlayVideoEl(v);
                  }}
                  onTimeUpdate={(e) => {
                    const v = e.currentTarget;
                    if (v.readyState >= 2) setIsVideoBuffering(false);
                    updateBufferedPercent(v);
                    reportSeriesVideoPlayback(v, false);
                    const dur = v.duration || 0;
                    setVideoCurrentTime(v.currentTime);
                    setVideoDurationSec(dur);
                    setFilmCurrentSeconds(Math.floor(v.currentTime));
                    if (v.currentTime > 0.5) lastStableTimeRef.current = v.currentTime;
                    if (dur > 0) {
                      setProgress(Math.min(100, (v.currentTime / dur) * 100));
                      if (Math.floor(v.currentTime) % 2 === 0) {
                        storage.saveWatchProgress(item.id, v.currentTime, dur);
                      }
                      if (!watchCompleteFiredRef.current && v.currentTime / dur >= 0.85) {
                        watchCompleteFiredRef.current = true;
                        const nowPerf =
                          typeof performance !== 'undefined' && typeof performance.now === 'function'
                            ? performance.now()
                            : Date.now();
                        const exactMs = Math.max(
                          v.currentTime * 1000,
                          Math.round((nowPerf - videoWatchPerfStartRef.current) * 1000) / 1000
                        );
                        storage.recordInterestSignal(
                          item,
                          'watch_complete',
                          exactMs,
                          v.currentTime / dur
                        );
                      }
                    }
                  }}
                  onEnded={(e) => {
                    const v = e.currentTarget;
                    reportSeriesVideoPlayback(v, true);
                    const dur = v.duration || 0;
                    storage.saveWatchProgress(item.id, 0, dur);
                    const nowPerf =
                      typeof performance !== 'undefined' && typeof performance.now === 'function'
                        ? performance.now()
                        : Date.now();
                    const exactMs = Math.max(
                      dur * 1000,
                      Math.round((nowPerf - videoWatchPerfStartRef.current) * 1000) / 1000
                    );
                    if (!watchCompleteFiredRef.current) {
                      watchCompleteFiredRef.current = true;
                      storage.recordInterestSignal(item, 'watch_complete', exactMs, 1);
                    }
                    if (isActive && !saveData && onMediaAutoAdvance && hasNextFeedItem) {
                      onMediaAutoAdvance();
                    } else if (saveData) {
                      setIsPlaying(false);
                    } else {
                      storage.recordInterestSignal(item, 'watch_replay', exactMs, 1);
                    }
                  }}
                  onPause={(e) => {
                    const v = e.currentTarget;
                    if (v.currentTime > 1) storage.saveWatchProgress(item.id, v.currentTime, v.duration || 0);
                  }}
                  onError={handleVideoError}
                  className={`w-full h-full object-cover shadow-2xl transition-transform duration-300 ${
                    cinemaScopeMode ? 'scale-y-[0.78]' : 'scale-100'
                  }`}
                />

                {autoplayMutedFallback && !isMuted && !videoHasError && (
                  <button
                    type="button"
                    data-prevent-swipe="true"
                    onClick={(e) => {
                      e.stopPropagation();
                      setAutoplayMutedFallback(false);
                      sound.resumeContext();
                      if (videoRef.current) {
                        videoRef.current.muted = false;
                        videoRef.current.play().catch(() => {});
                      }
                    }}
                    className="absolute top-14 right-4 z-30 px-3 py-1.5 rounded-full bg-black/80 hover:bg-black border border-amber-400/60 text-amber-200 text-xs font-bold flex items-center gap-1.5 shadow-lg cursor-pointer"
                  >
                    <VolumeX className="w-3.5 h-3.5 text-amber-400" />
                    <span>{translate(currentLang, 'fiEnableSoundBtn')}</span>
                  </button>
                )}

                {showVideoBufferingSpinner && isVideoBuffering && !videoHasError && (
                  <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/45 pointer-events-none gap-2">
                    <div className="w-9 h-9 rounded-full border-2 border-amber-400 border-t-transparent animate-spin" />
                    <span className="text-[11px] font-semibold text-white/85 bg-black/60 px-2.5 py-0.5 rounded-full">
                      {autoRetryCount > 0
                        ? translateVars(currentLang, 'fiCinemaReconnect', { n: autoRetryCount })
                        : bufferedPercent > 0
                        ? translateVars(currentLang, 'fiFilmLoadingPct', { pct: bufferedPercent })
                        : translate(currentLang, 'fiFilmLoading')}
                    </span>
                  </div>
                )}

                {videoHasError && (
                  <div
                    data-prevent-swipe="true"
                    onClick={(e) => e.stopPropagation()}
                    className="absolute inset-0 z-30 bg-black/85 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center gap-3"
                  >
                    <p className="text-sm font-bold text-rose-300">{translate(currentLang, 'videoErrorTitle')}</p>
                    <p className="text-xs text-neutral-300 max-w-xs">{translate(currentLang, 'videoErrorDesc')}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setVideoHasError(false);
                        setAutoRetryCount(0);
                        setVideoRetryNonce((n) => n + 1);
                      }}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{translate(currentLang, 'videoRetryBtn')}</span>
                    </button>
                  </div>
                )}

                {resumedFromSec !== null && !videoHasError && (
                  <div className="absolute top-3 right-4 z-20 px-2.5 py-1 rounded-full bg-black/75 border border-amber-400/50 text-[10px] font-mono text-amber-200 pointer-events-none">
                    {translate(currentLang, 'videoResumeAt')} {formatMMSS(resumedFromSec)}
                  </div>
                )}

                {/* Film Watermark Stamp */}
                <div className="absolute top-3 left-4 text-[10px] font-mono text-white/60 pointer-events-none">
                  MASTER 4K THEATRICAL CUT · &gt; 20 MIN
                </div>
              </div>

              {/* Bottom 2.39:1 Letterbox Matte with Interactive Cinema Timeline */}
              <div className="relative z-10 w-full p-4 pt-2 bg-gradient-to-t from-black via-black/95 to-black/80 border-t border-amber-500/20 flex flex-col gap-2">
                
                {/* Film Timeline Scrubber */}
                <div className="flex items-center justify-between text-[11px] font-mono text-amber-300 font-bold">
                  <span>{formatFilmTimestamp(filmCurrentSeconds)}</span>
                  <span className="text-[9px] text-slate-400 font-sans uppercase">{translate(currentLang, 'filmCertified')}</span>
                  <span>{formatFilmTimestamp(totalFilmSeconds)}</span>
                </div>

                <div className="relative flex items-center">
                  {bufferedPercent > 0 && (
                    <div
                      className="absolute left-0 top-1/2 -translate-y-1/2 h-1.5 bg-amber-400/25 rounded-lg pointer-events-none"
                      style={{ width: `${bufferedPercent}%` }}
                    />
                  )}
                  <input
                    type="range"
                    min={0}
                    max={totalFilmSeconds}
                    value={Math.min(totalFilmSeconds, filmCurrentSeconds)}
                    onChange={(e) => {
                      e.stopPropagation();
                      const nextSec = Number(e.target.value);
                      setFilmCurrentSeconds(nextSec);
                      if (videoRef.current && Number.isFinite(videoRef.current.duration) && videoRef.current.duration > 0) {
                        videoRef.current.currentTime = Math.min(videoRef.current.duration, nextSec);
                      }
                    }}
                    className="relative z-10 w-full h-1.5 bg-white/20 rounded-lg appearance-none cursor-pointer accent-amber-400"
                  />
                </div>

                {/* Cinema Transport Controls */}
                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        sound.playSFX('laser');
                        setFilmCurrentSeconds((s) => {
                          const nextSec = Math.max(0, s - 10);
                          if (videoRef.current && Number.isFinite(videoRef.current.duration) && videoRef.current.duration > 0) {
                            videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 10);
                          }
                          return nextSec;
                        });
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[10px] font-mono flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Rewind className="w-3.5 h-3.5" />
                      <span>-10s</span>
                    </button>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        togglePlayPause();
                      }}
                      className="w-8 h-8 rounded-full bg-amber-500 hover:bg-amber-400 text-black flex items-center justify-center transition-transform active:scale-90 cursor-pointer shadow-lg shadow-amber-500/30"
                    >
                      {isPlaying ? <Pause className="w-4 h-4 fill-black" /> : <Play className="w-4 h-4 fill-black ml-0.5" />}
                    </button>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        sound.playSFX('laser');
                        setFilmCurrentSeconds((s) => {
                          const nextSec = Math.min(totalFilmSeconds, s + 10);
                          if (videoRef.current && Number.isFinite(videoRef.current.duration) && videoRef.current.duration > 0) {
                            videoRef.current.currentTime = (videoRef.current.currentTime + 10) % videoRef.current.duration;
                          }
                          return nextSec;
                        });
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[10px] font-mono flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <span>+10s</span>
                      <FastForward className="w-3.5 h-3.5" />
                    </button>

                    {planSpec.canPlaybackControls && (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            cyclePlaybackRate();
                          }}
                          title={translate(currentLang, 'fiVidSpeedTitleOn')}
                          className="px-2 py-1 rounded-lg bg-white/10 hover:bg-amber-500/25 text-amber-200 border border-amber-400/35 text-[10px] font-mono font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <span>{playbackRate}x</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void toggleVideoPip();
                          }}
                          title={translate(currentLang, 'fiVidPipTitleOn')}
                          className="px-2 py-1 rounded-lg bg-white/10 hover:bg-amber-500/25 text-amber-200 border border-amber-400/35 text-[10px] font-mono font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Maximize2 className="w-3 h-3" />
                          <span>PiP</span>
                        </button>
                      </>
                    )}

                    {planSpec.canDirectDownloadMedia && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDirectDownloadMedia(videoSrc, `${item.title}_film`);
                        }}
                        title={translate(currentLang, 'fiVidDownloadFilmOn')}
                        className="px-2 py-1 rounded-lg bg-white/10 hover:bg-amber-500/25 text-amber-200 border border-amber-400/35 text-[10px] font-mono font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  {/* Director & Year Credits */}
                  <div className="text-right text-[10px] text-slate-300">
                    <span className="text-amber-400 font-semibold block truncate max-w-[150px]">
                      {item.filmDirector || item.gameOrFilmMeta?.developerOrDirector || resolvedDisplayName} ({item.filmYear || item.gameOrFilmMeta?.year || '2026'})
                    </span>
                    <span className="text-slate-400 text-[9px]">{translate(currentLang, 'filmDurationLabel')} : {filmMinutes} min</span>
                  </div>
                </div>

              </div>

            </div>
          ) : isGif ? (
            /* Dedicated Animated 60 FPS GIF Player with Aero Modern 50/50 Glass Aesthetic */
            <div className="w-full h-full relative overflow-hidden flex flex-col items-center justify-center bg-gradient-to-b from-neutral-950 via-slate-950 to-black select-none">
              
              {/* Blurred Ambient Glow (disabled in Eco mode) */}
              {!saveData && (
                <div 
                  className="absolute inset-0 bg-cover bg-center filter blur-3xl opacity-35 scale-125 pointer-events-none"
                  style={{ backgroundImage: `url(${item.mediaUrl})` }}
                />
              )}

              {/* Top Aero Glass Badge */}
              <div className="absolute top-14 left-4 z-20 flex items-center gap-2">
                <div className="aero-glass-azure px-3 py-1 rounded-full text-[10px] font-mono font-bold text-cyan-200 border border-cyan-400/50 flex items-center gap-1.5 shadow-lg shadow-cyan-500/20">
                  <span className={`w-2 h-2 rounded-full bg-cyan-400 ${isPlaying ? 'animate-ping' : ''}`} />
                  <span>
                    {isPlaying ? `✨ ${translate(currentLang, 'gifBadge')}` : translate(currentLang, 'fiGifPausedBadge')}
                  </span>
                </div>
                {item.gifMeta?.source && (
                  <span className="px-2 py-0.5 rounded-full bg-white/10 text-slate-300 text-[9px] font-mono border border-white/20">
                    {item.gifMeta.source}
                  </span>
                )}
              </div>

              {/* Full 9:16 Animated GIF Stage with Pause Frame Freeze Canvas */}
              <div className="relative z-10 w-full h-full flex items-center justify-center">
                <img
                  key={`${item.id}_gif_${item.mediaUrl}`}
                  ref={gifImgRef}
                  src={item.mediaUrl || '/logo.png'}
                  alt={item.title}
                  loading="eager"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={(e) => handleImageFallback(e.currentTarget, '/logo.png')}
                  className={`w-full h-full object-contain transition-opacity ${
                    !isPlaying && gifFreezeReady ? 'opacity-0' : 'opacity-100'
                  }`}
                />
                <canvas
                  ref={gifFrozenCanvasRef}
                  className={`absolute inset-0 w-full h-full pointer-events-none ${
                    !isPlaying && gifFreezeReady ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              </div>

              {/* Bottom Speed & Vibe Bar */}
              <div className="absolute bottom-20 z-20 flex items-center gap-2 aero-glass px-3 py-1.5 rounded-full border border-white/20 shadow-xl">
                <span className="text-[10px] text-slate-300 font-mono">{translate(currentLang, 'gifSpeed')} :</span>
                {[0.5, 1, 2].map((spd) => (
                  <button
                    key={spd}
                    onClick={(e) => {
                      e.stopPropagation();
                      setGifSpeed(spd);
                      sound.playSFX('laser');
                    }}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold font-mono transition-all ${
                      gifSpeed === spd
                        ? 'bg-cyan-500 text-black shadow-sm'
                        : 'text-slate-300 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>
          ) : isMediaVideo ? (
            <div className="w-full h-full relative overflow-hidden bg-black flex items-center justify-center">
              <video
                key={`${item.id}_vid_${videoRetryNonce}`}
                ref={videoRef}
                src={videoSrc}
                poster={
                  offlinePosterOverride ||
                  (isPlaceholderPosterUrl(item.posterUrl) ? undefined : item.posterUrl)
                }
                autoPlay={isActive && !(saveData && isMediaVideo)}
                loop={!saveData && !Boolean(onMediaAutoAdvance && hasNextFeedItem)}
                playsInline
                muted={isMuted || autoplayMutedFallback || (isAppliedAudioTrack && (Boolean(item.audioUrl) || Boolean(item.audio?.soundType)))}
                preload={saveData ? 'none' : !shouldActivelyStream ? 'metadata' : isSlowNetwork ? 'metadata' : 'auto'}
                style={{ filter: getFilterCss(item.filterApplied) }}
                onLoadStart={() => { if (!saveData || isPlaying) setIsVideoBuffering(true); }}
                onWaiting={() => { if (!saveData || isPlaying) setIsVideoBuffering(true); }}
                onProgress={(e) => {
                  updateBufferedPercent(e.currentTarget);
                  if (e.currentTarget.readyState >= 2) setIsVideoBuffering(false);
                }}
                onCanPlay={() => {
                  setIsVideoBuffering(false);
                  if (isActive && isPlaying) safePlayVideoEl(videoRef.current);
                }}
                onCanPlayThrough={() => setIsVideoBuffering(false)}
                onLoadedData={() => setIsVideoBuffering(false)}
                onPlaying={() => setIsVideoBuffering(false)}
                onStalled={(e) => handleVideoStalled(e.currentTarget)}
                onLoadedMetadata={(e) => {
                  setIsVideoBuffering(false);
                  const v = e.currentTarget;
                  v.playbackRate = playbackRate;
                  const dur = v.duration || 0;
                  setVideoDurationSec(dur);
                  updateBufferedPercent(v);
                  if (videoRetryNonce > 0 && lastStableTimeRef.current > 2 && Number.isFinite(dur) && lastStableTimeRef.current < dur - 1) {
                    v.currentTime = lastStableTimeRef.current;
                  } else if (!hasAppliedResumeRef.current) {
                    hasAppliedResumeRef.current = true;
                    const saved = storage.getWatchProgress(item.id);
                    if (saved && saved.seconds > 2 && Number.isFinite(dur) && dur > 3 && saved.seconds < dur - 2) {
                      v.currentTime = saved.seconds;
                      setResumedFromSec(saved.seconds);
                    } else {
                      setResumedFromSec(null);
                    }
                  }
                  if (isActive && isPlaying) safePlayVideoEl(v);
                }}
                onTimeUpdate={(e) => {
                  const v = e.currentTarget;
                  if (v.readyState >= 2) setIsVideoBuffering(false);
                  updateBufferedPercent(v);
                  reportSeriesVideoPlayback(v, false);
                  const dur = v.duration || 0;
                  setVideoCurrentTime(v.currentTime);
                  setVideoDurationSec(dur);
                  if (v.currentTime > 0.5) lastStableTimeRef.current = v.currentTime;
                  if (dur > 0) {
                    setProgress(Math.min(100, (v.currentTime / dur) * 100));
                    if (Math.floor(v.currentTime) % 2 === 0) {
                      storage.saveWatchProgress(item.id, v.currentTime, dur);
                    }
                    if (!watchCompleteFiredRef.current && v.currentTime / dur >= 0.85) {
                      watchCompleteFiredRef.current = true;
                      const nowPerf =
                        typeof performance !== 'undefined' && typeof performance.now === 'function'
                          ? performance.now()
                          : Date.now();
                      const exactMs = Math.max(
                        v.currentTime * 1000,
                        Math.round((nowPerf - videoWatchPerfStartRef.current) * 1000) / 1000
                      );
                      storage.recordInterestSignal(
                        item,
                        'watch_complete',
                        exactMs,
                        v.currentTime / dur
                      );
                    }
                  }
                }}
                onEnded={(e) => {
                  const v = e.currentTarget;
                  reportSeriesVideoPlayback(v, true);
                  const dur = v.duration || 0;
                  storage.saveWatchProgress(item.id, 0, dur);
                  const nowPerf =
                    typeof performance !== 'undefined' && typeof performance.now === 'function'
                      ? performance.now()
                      : Date.now();
                  const exactMs = Math.max(
                    dur * 1000,
                    Math.round((nowPerf - videoWatchPerfStartRef.current) * 1000) / 1000
                  );
                  if (!watchCompleteFiredRef.current) {
                    watchCompleteFiredRef.current = true;
                    storage.recordInterestSignal(item, 'watch_complete', exactMs, 1);
                  }
                  if (isActive && !saveData && onMediaAutoAdvance && hasNextFeedItem) {
                    onMediaAutoAdvance();
                  } else if (saveData) {
                    setIsPlaying(false);
                  } else {
                    storage.recordInterestSignal(item, 'watch_replay', exactMs, 1);
                  }
                }}
                onPause={(e) => {
                  const v = e.currentTarget;
                  if (v.currentTime > 1) storage.saveWatchProgress(item.id, v.currentTime, v.duration || 0);
                }}
                onError={handleVideoError}
                className={`relative z-10 w-full h-full object-cover transition-transform duration-200 ${
                  cinemaScopeMode ? 'scale-y-[0.78]' : 'scale-100'
                }`}
              />
              {autoplayMutedFallback && !isMuted && !videoHasError && (
                <button
                  type="button"
                  data-prevent-swipe="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    setAutoplayMutedFallback(false);
                    sound.resumeContext();
                    if (videoRef.current) {
                      videoRef.current.muted = false;
                      videoRef.current.play().catch(() => {});
                    }
                  }}
                  className="absolute top-14 right-4 z-30 px-3 py-1.5 rounded-full bg-black/80 hover:bg-black border border-cyan-400/60 text-cyan-200 text-xs font-bold flex items-center gap-1.5 shadow-lg cursor-pointer"
                >
                  <VolumeX className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{translate(currentLang, 'fiEnableSoundBtn')}</span>
                </button>
              )}
              {showVideoBufferingSpinner && isVideoBuffering && !videoHasError && (
                <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/45 pointer-events-none gap-2">
                  <div className="w-9 h-9 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin" />
                  <span className="text-[11px] font-semibold text-white/85 bg-black/60 px-2.5 py-0.5 rounded-full">
                    {autoRetryCount > 0
                      ? translateVars(currentLang, 'fiVidReconnect', { n: autoRetryCount })
                      : bufferedPercent > 0
                      ? translateVars(currentLang, 'fiVidLoadingPct', { pct: bufferedPercent })
                      : translate(currentLang, 'fiVidLoading')}
                  </span>
                </div>
              )}
              {resumedFromSec !== null && !videoHasError && (
                <div className="absolute top-14 left-4 z-20 px-2.5 py-1 rounded-full bg-black/75 border border-orange-400/50 text-[10px] font-mono text-orange-200 pointer-events-none">
                  {translate(currentLang, 'videoResumeAt')} {formatMMSS(resumedFromSec)}
                </div>
              )}
              {!videoHasError && (planSpec.canPlaybackControls || planSpec.canDirectDownloadMedia) && (
                <div
                  data-prevent-swipe="true"
                  onClick={(e) => e.stopPropagation()}
                  className="absolute top-14 right-3 z-25 flex items-center gap-1.5"
                >
                  {planSpec.canPlaybackControls && (
                    <>
                      <button
                        type="button"
                        onClick={cyclePlaybackRate}
                        title={translate(currentLang, 'fiVidSpeedShortOn')}
                        className="h-7 px-2 rounded-full bg-black/70 hover:bg-black/90 border border-white/20 text-white text-[10px] font-mono font-bold flex items-center gap-1 backdrop-blur-md cursor-pointer"
                      >
                        <span>{playbackRate}x</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleVideoPip()}
                        title={translate(currentLang, 'fiVidPipShortOn')}
                        className="h-7 px-2 rounded-full bg-black/70 hover:bg-black/90 border border-white/20 text-white text-[10px] font-mono font-bold flex items-center gap-1 backdrop-blur-md cursor-pointer"
                      >
                        <Maximize2 className="w-3 h-3" />
                        <span>PiP</span>
                      </button>
                    </>
                  )}
                  {planSpec.canDirectDownloadMedia && (
                    <button
                      type="button"
                      onClick={() => handleDirectDownloadMedia(videoSrc, item.title)}
                      title={translate(currentLang, 'fiVidDownloadVideoOn')}
                      className="h-7 w-7 rounded-full bg-black/70 hover:bg-black/90 border border-white/20 text-amber-300 flex items-center justify-center backdrop-blur-md cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
              {videoHasError && (
                <div
                  data-prevent-swipe="true"
                  onClick={(e) => e.stopPropagation()}
                  className="absolute inset-0 z-30 bg-black/85 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center gap-3"
                >
                  <p className="text-sm font-bold text-rose-300">{translate(currentLang, 'videoErrorTitle')}</p>
                  <p className="text-xs text-neutral-300 max-w-xs">{translate(currentLang, 'videoErrorDesc')}</p>
                  <button
                    type="button"
                    onClick={() => {
                      triedVideoUrlsRef.current.clear();
                      setVideoHasError(false);
                      setAutoRetryCount(0);
                      setVideoRetryNonce((n) => n + 1);
                    }}
                    className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-black text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{translate(currentLang, 'videoRetryBtn')}</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="w-full h-full relative overflow-hidden flex items-center justify-center bg-neutral-950">
              {/* Blurred Ambient Backdrop so wide/tall photos adapt naturally into 9:16 (disabled in Eco mode) */}
              {!saveData && shouldLoadMedia && (
                <div
                  className="absolute inset-0 bg-cover bg-center filter blur-3xl opacity-50 scale-125 pointer-events-none"
                  style={{ backgroundImage: `url(${activePhotoSrc || categoryFallbackPoster})` }}
                />
              )}

              {/* Authentic Photo Image or Multi-Image PPT Slide adapted with object-contain */}
              <img
                key={`${item.id}_img_${safeImageIdx}_${activePhotoSrc}`}
                src={activePhotoSrc || categoryFallbackPoster}
                alt={item.title || displayAuthor.name}
                loading="eager"
                decoding="async"
                referrerPolicy="no-referrer"
                style={{
                  filter: isFilterItem && !isInFeedCamActive
                    ? getFilterCss(item.customFilterConfig || item.filterApplied)
                    : undefined,
                }}
                onError={(e) => handleImageFallback(e.currentTarget, item.posterUrl || categoryFallbackPoster)}
                className={`relative z-10 w-full h-full object-contain transition-opacity duration-300 ${
                  isInFeedCamActive ? 'opacity-0 pointer-events-none' : 'opacity-100'
                } ${cinemaScopeMode ? 'scale-y-[0.78]' : ''}`}
              />

              {imageSlides && !isInFeedCamActive && (
                <>
                  <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 px-3 py-1 rounded-full bg-black/75 border border-cyan-400/50 text-cyan-100 text-[11px] font-bold flex items-center gap-1.5 backdrop-blur-md pointer-events-none">
                    <Presentation className="w-3.5 h-3.5 text-cyan-300" />
                    <span>
                      {translateVars(currentLang, 'fiImagePptCounter', {
                        cur: safeImageIdx + 1,
                        total: imageSlides.length,
                      })}
                    </span>
                  </div>

                  {safeImageIdx > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        sound.playUiSound('swipe');
                        setActiveImageSlideIdx((prev) => Math.max(0, prev - 1));
                      }}
                      aria-label={translate(currentLang, 'fiPreviousImageAria')}
                      className="absolute left-3 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/70 hover:bg-black/90 border border-white/25 text-white flex items-center justify-center shadow-lg cursor-pointer"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                  )}

                  {safeImageIdx < imageSlides.length - 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        sound.playUiSound('swipe');
                        setActiveImageSlideIdx((prev) => Math.min(imageSlides.length - 1, prev + 1));
                      }}
                      aria-label={translate(currentLang, 'fiNextImageAria')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/70 hover:bg-black/90 border border-white/25 text-white flex items-center justify-center shadow-lg cursor-pointer"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  )}

                  <div
                    className="absolute bottom-24 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/65 border border-white/15 backdrop-blur-md"
                  >
                    {imageSlides.map((_, slideIdx) => (
                      <button
                        key={slideIdx}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          sound.playUiSound('swipe');
                          setActiveImageSlideIdx(slideIdx);
                        }}
                        aria-label={translateVars(currentLang, 'fiImageSlideDotAria', {
                          n: slideIdx + 1,
                        })}
                        className={`h-2 rounded-full transition-all cursor-pointer ${
                          slideIdx === safeImageIdx
                            ? 'w-5 bg-cyan-400'
                            : 'w-2 bg-white/40 hover:bg-white/70'
                        }`}
                      />
                    ))}
                  </div>
                </>
              )}

              {isInFeedCamActive ? (
                <>
                  <video
                    ref={inFeedVideoRef}
                    autoPlay
                    playsInline
                    muted
                    style={{ filter: getFilterCss(item.customFilterConfig || item.filterApplied) }}
                    className={`absolute inset-0 z-20 w-full h-full object-cover scale-x-[-1] ${
                      item.customFilterConfig?.lensShader && item.customFilterConfig.lensShader !== 'normal'
                        ? 'opacity-0 pointer-events-none'
                        : 'opacity-100'
                    }`}
                  />
                  <canvas
                    ref={inFeedOpticalCanvasRef}
                    className={`absolute inset-0 z-[22] w-full h-full object-cover pointer-events-none ${
                      item.customFilterConfig?.lensShader && item.customFilterConfig.lensShader !== 'normal'
                        ? 'opacity-100'
                        : 'opacity-0'
                    }`}
                  />
                </>
              ) : null}

              {/* Toast Notification when post is published with 6 IA */}
              {publishedSuccessToast && (
                <div className="absolute top-14 left-4 right-4 z-40 p-3 rounded-2xl aero-glass-azure border border-cyan-400/60 text-white text-xs font-bold flex items-center gap-2.5 shadow-2xl animate-bounce">
                  <Sparkles className="w-5 h-5 text-amber-300 shrink-0" />
                  <span className="flex-1">{publishedSuccessToast}</span>
                </div>
              )}

              {/* Universal Procedural AR Filter Canvas (renders during live camera OR interactive filter preview) */}
              {(isInFeedCamActive || isFilterItem) && (
                <canvas
                  ref={inFeedFilterCanvasRef}
                  className="absolute inset-0 w-full h-full object-cover pointer-events-none z-30"
                />
              )}

              {/* Real Interactive WebGL 3D Filter Overlay (suspended in Eco Mode or while inactive to prevent GPU/compositor flicker) */}
              {isActive && (item.customFilterConfig?.is3dBeta || item.customFilterConfig?.threeDFilterPreset) && !saveData && (
                <ThreeDFilterOverlay
                  config={item.customFilterConfig}
                  interactive={false}
                  onCanvasReady={(c) => {
                    inFeedWebglCanvasRef.current = c;
                  }}
                  className="z-30"
                />
              )}

              {isFilterItem && item.customFilterConfig?.is3dBeta && (
                <div className="absolute top-14 left-4 z-30 px-2.5 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/50 text-[10px] font-mono font-bold text-cyan-200 flex items-center gap-1 backdrop-blur-md pointer-events-none">
                  <Box className="w-3 h-3" />
                  <span>{saveData ? translate(currentLang, 'fi3dEcoBadge') : '3D'}</span>
                </div>
              )}

              {/* Clean 'Tester ce filtre' pill for photos created with filters */}
              {!isFilterItem && (item.filterApplied || item.customFilterConfig) && !isInFeedCamActive && (
                <div className="absolute top-16 left-4 z-30 pointer-events-auto">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      requestCameraPermissionAndStart();
                    }}
                    className="px-3.5 py-1.5 rounded-full bg-black/60 hover:bg-black/80 border border-cyan-400/50 text-cyan-200 text-xs font-bold flex items-center gap-1.5 backdrop-blur-md shadow-lg active:scale-95 transition-all cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
                    <span>{translate(currentLang, 'openMyCamera')} ({item.filterApplied || translate(currentLang, 'aiSyndicate6')})</span>
                  </button>
                </div>
              )}

              {/* Bottom Controls when live camera is active */}
              {isInFeedCamActive && (
                <div
                  data-prevent-swipe="true"
                  onTouchStart={(e) => e.stopPropagation()}
                  onTouchMove={(e) => e.stopPropagation()}
                  onTouchEnd={(e) => e.stopPropagation()}
                  className="absolute bottom-28 left-4 right-4 z-40 pointer-events-auto flex items-center gap-2 flex-wrap"
                >
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCaptureAndPublishWith6AI();
                    }}
                    disabled={isPublishingWith6AI}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-600 to-cyan-500 hover:opacity-95 text-white font-bold text-xs shadow-xl shadow-emerald-500/30 flex items-center gap-2 active:scale-95 transition-all cursor-pointer border border-emerald-400/50"
                  >
                    <Camera className={`w-4 h-4 text-amber-300 ${isPublishingWith6AI ? 'animate-spin' : ''}`} />
                    <span>{isPublishingWith6AI ? translate(currentLang, 'publishingInProgress') : `📸 ${translate(currentLang, 'takePhotoBtn')}`}</span>
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleWatermarkedClipRecord();
                    }}
                    className={`px-3 py-2 rounded-xl font-bold text-xs shadow-lg flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer border ${
                      isRecordingClip
                        ? 'bg-rose-600 text-white border-rose-300 animate-pulse'
                        : 'bg-neutral-900/90 hover:bg-neutral-800 text-rose-200 border-rose-400/50'
                    }`}
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>{isRecordingClip ? `REC ${clipElapsedSec}s` : 'Clip @MultiScroll'}</span>
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      stopInFeedCamera();
                    }}
                    className="px-3 py-2 rounded-xl bg-rose-600/80 hover:bg-rose-500 text-white font-bold text-xs shadow-lg flex items-center gap-1 active:scale-95 transition-all cursor-pointer border border-rose-400/50"
                  >
                    <span>{translate(currentLang, 'stopCameraBtn')}</span>
                  </button>
                </div>
              )}

              {/* Camera Error Toast when denied or unavailable */}
              {inFeedCamError && !isInFeedCamActive && (
                <div className="absolute top-16 left-4 right-4 z-40 p-2.5 rounded-xl bg-rose-950/90 border border-rose-500/50 text-rose-200 text-[11px] font-medium text-center backdrop-blur-md">
                  {translate(currentLang, 'cameraDeniedToast')}
                </div>
              )}

              {/* Interactive In-Feed Filter Experience */}
              {isFilterItem && (
                <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-4 pt-16 z-30">

                  {/* 1. Camera Prompt Dialog (asks user politely before opening camera) */}
                  {!isInFeedCamActive && cameraPromptDecision === 'pending' && (
                    <div
                      className="absolute inset-0 z-40 flex items-center justify-center p-6 bg-black/70 backdrop-blur-md pointer-events-auto"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="w-full max-w-xs p-5 rounded-3xl aero-glass-deep border border-cyan-400/50 shadow-2xl text-center flex flex-col items-center animate-in fade-in zoom-in duration-200">
                        <div className="w-14 h-14 rounded-2xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300 mb-3 shadow-lg">
                          <Camera className="w-7 h-7 text-cyan-300" />
                        </div>
                        <h3 className="text-base font-bold text-white mb-1.5">{translate(currentLang, 'openCameraPromptTitle')}</h3>
                        <p className="text-xs text-slate-300 mb-4 leading-relaxed">
                          {translate(currentLang, 'openCameraPromptDesc')}
                        </p>
                        <div className="flex flex-col gap-2 w-full">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              requestCameraPermissionAndStart();
                            }}
                            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white font-bold text-xs shadow-lg shadow-cyan-500/30 flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                          >
                            <Camera className="w-4 h-4 text-cyan-200" />
                            <span>{translate(currentLang, 'allowCameraBtn')}</span>
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              sound.playSFX('laser');
                              setCameraPromptDecision('declined');
                            }}
                            className="w-full py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 font-semibold text-xs border border-white/10 active:scale-95 transition-all cursor-pointer"
                          >
                            <span>{translate(currentLang, 'cancel')}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 2. If user declined: show button in place of filter stream */}
                  {!isInFeedCamActive && cameraPromptDecision === 'declined' && (
                    <div
                      className="absolute inset-0 z-30 flex flex-col items-center justify-center p-6 bg-black/40 pointer-events-auto"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="p-5 rounded-2xl aero-glass-deep border border-cyan-500/30 text-center flex flex-col items-center max-w-xs shadow-2xl backdrop-blur-md">
                        <div className="w-12 h-12 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-300 mb-2.5">
                          <Camera className="w-6 h-6 text-cyan-300" />
                        </div>
                        <p className="text-xs text-slate-300 mb-3.5 leading-relaxed">
                          {translate(currentLang, 'openCameraPromptDesc')}
                        </p>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            requestCameraPermissionAndStart();
                          }}
                          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-rose-500 via-indigo-600 to-cyan-500 hover:opacity-95 text-white font-bold text-xs shadow-xl shadow-cyan-500/30 flex items-center gap-2 active:scale-95 transition-all cursor-pointer border border-white/20"
                        >
                          <Camera className="w-4 h-4 text-cyan-200" />
                          <span>📸 {translate(currentLang, 'openMyCamera')}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Interactive Gaming HUD layer - Strictly pinned at TOP of content (never in the middle) */}
          {gamingHudActive && (
            <div className={`absolute ${isGame ? 'top-24' : 'top-12'} left-3 right-3 z-30 pointer-events-none flex items-center justify-between gap-2 font-mono text-[11px]`}>
              <span className="bg-black/80 border border-cyan-400/50 text-cyan-300 px-2.5 py-1 rounded-full shadow-md backdrop-blur-md">
                FPS: 60 // PING: 14ms
              </span>
              <span className="bg-black/80 border border-emerald-400/50 text-emerald-300 px-2.5 py-1 rounded-full shadow-md backdrop-blur-md font-bold">
                OVERDRIVE ON
              </span>
            </div>
          )}

          {/* Cinemascope 2.39:1 Letterbox Bar */}
          {cinemaScopeMode && !isFilm && (
            <div className="absolute inset-0 pointer-events-none flex flex-col justify-between">
              <div className="h-[11%] bg-black w-full border-b border-amber-500/20 shadow-md" />
              <div className="h-[11%] bg-black w-full border-t border-amber-500/20 shadow-md" />
            </div>
          )}

          {/* Dynamic AI Filter Overlays */}
          {item.filterApplied && (
            <>
              {(item.filterApplied.toLowerCase().includes('vampire') || item.filterApplied.toLowerCase().includes('sang') || item.filterApplied.toLowerCase().includes('crimson')) && (
                <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-4 font-mono text-[10px] text-rose-400">
                  <div className="pt-12 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse" />
                    <span className="font-bold tracking-widest uppercase">CRIMSON VAMPIRE · {translate(currentLang, 'aiSyndicate6')}</span>
                  </div>
                  <div className="text-right pb-14 text-rose-500/80">SHADOW VISOR // BLOODLINE</div>
                </div>
              )}

              {(item.filterApplied.toLowerCase().includes('saiyan') || item.filterApplied.toLowerCase().includes('shonen')) && (
                <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-4 font-mono text-[10px] text-amber-300">
                  <div className="pt-12 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
                    <span className="font-bold tracking-widest uppercase text-amber-300">⚡ SUPER SAIYAN GOLD · {translate(currentLang, 'aiSyndicate6')}</span>
                  </div>
                  <div className="text-right pb-14 text-amber-400/80">AURA OVERDRIVE 100%</div>
                </div>
              )}

              {(item.filterApplied.toLowerCase().includes('cyber') || item.filterApplied.toLowerCase().includes('hud')) && (
                <div className="absolute inset-0 pointer-events-none scanlines-overlay">
                  <div className="absolute top-14 left-4 w-8 h-8 border-t-2 border-l-2 border-cyan-400" />
                  <div className="absolute top-14 right-4 w-8 h-8 border-t-2 border-r-2 border-cyan-400" />
                  <div className="absolute bottom-20 left-4 w-8 h-8 border-b-2 border-l-2 border-cyan-400" />
                  <div className="absolute bottom-20 right-4 w-8 h-8 border-b-2 border-r-2 border-cyan-400" />
                </div>
              )}

              {(item.filterApplied.toLowerCase().includes('vhs') || item.filterApplied.toLowerCase().includes('1994')) && (
                <div className="absolute inset-0 pointer-events-none scanlines-overlay flex flex-col justify-between p-6 font-mono text-xs text-white">
                  <div className="flex items-center gap-2 pt-12">
                    <span className="w-3 h-3 rounded-full bg-rose-500 animate-pulse" />
                    <span>REC · VHS SP 1994</span>
                  </div>
                  <div className="text-right pb-14 text-slate-300">PLAY · TAPE A</div>
                </div>
              )}

              {(item.filterApplied.toLowerCase().includes('manga') || item.filterApplied.toLowerCase().includes('anime')) && (
                <div className="absolute inset-0 pointer-events-none border-4 border-black/80 flex items-end p-4">
                  <span className="bg-white text-black font-black text-xs px-3 py-1 rounded uppercase tracking-wider shadow-xl mb-14">
                    ⚡ MANGA SHONEN · {translate(currentLang, 'aiSyndicate6')}
                  </span>
                </div>
              )}

              {(item.filterApplied.toLowerCase().includes('thermal') || item.filterApplied.toLowerCase().includes('thermique')) && (
                <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-4 font-mono text-[11px] text-amber-300">
                  <div className="flex items-center justify-between pt-12">
                    <span>FLIR THERMAL SCAN</span>
                    <span className="text-rose-400 font-bold">37.2°C TARGET</span>
                  </div>
                </div>
              )}

              {(item.filterApplied.toLowerCase().includes('matrix') || item.filterApplied.toLowerCase().includes('code')) && (
                <div className="absolute inset-0 pointer-events-none scanlines-overlay p-4 font-mono text-[10px] text-emerald-400 flex flex-col justify-between">
                  <div className="pt-12">01001100 01101111 01100001 01100100</div>
                  <div className="text-right pb-14">MATRIX NEURAL CORE // ONLINE</div>
                </div>
              )}

              {(item.filterApplied.toLowerCase().includes('35mm') || item.filterApplied.toLowerCase().includes('argentique')) && (
                <div className="absolute inset-0 pointer-events-none border-t-8 border-b-8 border-black/95 flex items-between justify-between p-3 font-mono text-[10px] text-amber-300/80">
                  <span className="pt-10">EASTMAN KODAK 5219</span>
                  <span className="pt-10">ISO 500T · 35MM</span>
                </div>
              )}
            </>
          )}

          {/* Contrast Scrim Overlay (lighter on photos so full photo stays clearly visible) */}
          <div
            className={`absolute inset-0 bg-gradient-to-b pointer-events-none ${
              isImageFile && !isFilterItem
                ? 'from-black/25 via-transparent to-black/55'
                : 'from-black/40 via-transparent to-black/90'
            }`}
          />
        </div>

        {/* Single-tap click ripple feedback */}
        {tapRipples.map((ripple) => (
          <div
            key={ripple.id}
            className="absolute z-20 pointer-events-none w-14 h-14 -ml-7 -mt-7 rounded-full border-2 border-white/55 bg-white/15 stage-tap-ripple"
            style={{ left: `${ripple.x}px`, top: `${ripple.y}px` }}
          />
        ))}

        {/* Double-tap dynamic exploding heart-burst */}
        {heartBursts.map((burst) => (
          <div
            key={burst.id}
            className="absolute z-30 pointer-events-none"
            style={{ left: `${burst.x - 44}px`, top: `${burst.y - 44}px` }}
          >
            <div className="relative w-[88px] h-[88px] flex items-center justify-center">
              <div className="absolute inset-0 rounded-full bg-rose-500/35 blur-md heart-burst-glow" />
              <div className="absolute inset-1 rounded-full border-2 border-rose-400/85 heart-sparkle-ring" />
              <div className="absolute inset-1 rounded-full border border-pink-300/75 heart-sparkle-ring-outer" />
              {HEART_BURST_PARTICLES.map((p, idx) => (
                <span
                  key={idx}
                  className="absolute left-1/2 top-1/2 -ml-2 -mt-2 pointer-events-none heart-burst-particle"
                  style={
                    {
                      '--tx': p.tx,
                      '--ty': p.ty,
                      '--rot': p.rot,
                      '--p-delay': p.delay,
                    } as React.CSSProperties
                  }
                >
                  {p.kind === 'heart' ? (
                    <Heart className="w-4 h-4 text-rose-400 fill-rose-400 drop-shadow-[0_0_8px_rgba(244,63,94,0.8)]" />
                  ) : (
                    <span className="block w-2 h-2 rounded-full bg-amber-300 shadow-[0_0_10px_rgba(253,224,71,0.95)]" />
                  )}
                </span>
              ))}
              <div
                className="heart-burst"
                style={{ '--burst-tilt': `${burst.tiltDeg}deg` } as React.CSSProperties}
              >
                <Heart className="w-20 h-20 text-rose-500 fill-rose-500 drop-shadow-[0_10px_28px_rgba(244,63,94,0.7)]" />
              </div>
            </div>
          </div>
        ))}

        {/* Play/Pause center indicator when paused (clickable directly without advancing or double-tapping) */}
        {!isPlaying && !isGame && !isApp && !isPresentation && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 z-20 pointer-events-none">
            <button
              type="button"
              data-prevent-swipe="true"
              onClick={(e) => {
                e.stopPropagation();
                togglePlayPause();
              }}
              aria-label={translate(currentLang, 'fiResumePlaybackAria')}
              className="pointer-events-auto w-16 h-16 rounded-full bg-black/75 hover:bg-black/90 flex items-center justify-center text-white border border-white/25 shadow-xl cursor-pointer transition-transform active:scale-95"
            >
              <Play className="w-8 h-8 fill-white ml-1" />
            </button>
            {saveData && isMediaVideo && (
              <span className="px-3 py-1 rounded-full bg-emerald-500/25 border border-emerald-400/50 text-[11px] font-bold text-emerald-100">
                {translate(currentLang, 'fiEcoTapToPlay')}
              </span>
            )}
          </div>
        )}

        {/* Top Content Control Strip: Strictly pinned at TOP of content — Badge (Left) + HUD / Ratio / Son ON-OFF / Info (Right) */}
        <div
          data-prevent-swipe="true"
          onClick={(e) => e.stopPropagation()}
          className={`absolute top-0 left-0 right-0 z-30 pt-3 pb-2 pl-3.5 sm:px-4 bg-gradient-to-b from-black/90 via-black/55 to-transparent flex items-center justify-between gap-2 text-xs pointer-events-none ${
            stageMetrics.isCompactMobile && !isGame && !isApp ? 'pr-[106px]' : 'pr-3.5'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0 pointer-events-auto">
            {isLiveStream ? (
              <span className="px-3 py-1 rounded-full bg-rose-600/90 border border-rose-300/50 text-white text-xs font-extrabold tracking-wide shadow">
                {translate(currentLang, 'fiBadgeLive')}
              </span>
            ) : isGame ? (
              <span className="px-3 py-1 rounded-full bg-orange-500/25 border border-orange-400/50 text-orange-200 text-xs font-extrabold flex items-center gap-1 backdrop-blur-md">
                <Gamepad2 className="w-3.5 h-3.5 text-orange-400" />
                <span>{translate(currentLang, 'fiBadgeGame6Ai')}</span>
              </span>
            ) : isApp ? (
              <span className="px-3 py-1 rounded-full bg-cyan-500/25 border border-cyan-400/50 text-cyan-200 text-xs font-extrabold flex items-center gap-1 backdrop-blur-md">
                <AppWindow className="w-3.5 h-3.5 text-cyan-400" />
                <span>{translate(currentLang, 'fiBadgeApp6Ai')}</span>
              </span>
            ) : isFilm ? (
              <span className="px-3 py-1 rounded-full bg-amber-500/25 border border-amber-400/50 text-amber-200 text-xs font-extrabold flex items-center gap-1 backdrop-blur-md">
                <Film className="w-3.5 h-3.5 text-amber-400" />
                <span>{translate(currentLang, 'fiBadgeCinema')}</span>
              </span>
            ) : isPresentation ? (
              <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-950/85 border border-orange-500/50 text-orange-200 text-xs font-bold backdrop-blur-md">
                <Presentation className="w-3.5 h-3.5 text-orange-400" />
                <span className="truncate max-w-[130px]">{item.presentationMeta?.deckTitle || 'PowerPoint'}</span>
              </span>
            ) : isMusic ? (
              <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-950/85 border border-purple-400/50 text-purple-200 text-xs font-bold backdrop-blur-md">
                <Disc className="w-3.5 h-3.5 animate-spin-slow text-purple-300" />
                <span>{translate(currentLang, 'fiBadgeMusic')}</span>
              </span>
            ) : isFilterItem ? (
              <span className="px-3 py-1 rounded-full bg-cyan-500/25 border border-cyan-400/50 text-cyan-200 text-xs font-bold flex items-center gap-1 backdrop-blur-md">
                <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
                <span>{translate(currentLang, 'fiBadgeArFilter')}</span>
              </span>
            ) : isGif ? (
              <span className="px-3 py-1 rounded-full bg-fuchsia-500/25 border border-fuchsia-400/50 text-fuchsia-200 text-xs font-bold backdrop-blur-md">
                ✨ GIF
              </span>
            ) : isImageFile ? (
              <span className="px-3 py-1 rounded-full bg-white/15 border border-white/25 text-white text-xs font-bold backdrop-blur-md">
                📸 Photo
              </span>
            ) : isTextPost ? (
              <span className="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-xs font-bold backdrop-blur-md">
                📝 Post
              </span>
            ) : (
              <span className="px-3 py-1 rounded-full bg-white/15 border border-white/25 text-white text-xs font-bold backdrop-blur-md">
                {translate(currentLang, 'fiBadgeVideo')}
              </span>
            )}
          </div>

          {/* Functional Sound ON/OFF + HUD / Ratio + Info */}
          <div className="flex items-center gap-1.5 shrink-0 pointer-events-auto">
            {item.category === 'games' && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setGamingHudActive(!gamingHudActive);
                  sound.playSFX('laser');
                }}
                className={`h-9 px-2.5 rounded-full text-xs font-mono border backdrop-blur-md transition-all cursor-pointer ${
                  gamingHudActive 
                    ? 'bg-orange-500 text-black border-orange-400 font-bold' 
                    : 'bg-black/70 text-orange-200 border-orange-500/40 hover:bg-black/90'
                }`}
              >
                HUD
              </button>
            )}

            {item.category === 'films' && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCinemaScopeMode(!cinemaScopeMode);
                  sound.playSFX('projector');
                }}
                className={`h-9 px-2.5 rounded-full text-xs font-mono border backdrop-blur-md transition-all cursor-pointer ${
                  cinemaScopeMode 
                    ? 'bg-amber-500 text-black border-amber-400 font-bold' 
                    : 'bg-black/70 text-amber-200 border-amber-500/40 hover:bg-black/90'
                }`}
              >
                2.39:1
              </button>
            )}

            {onToggleMute && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleMute();
                }}
                aria-label={
                  isMuted
                    ? translate(currentLang, 'fiEnableSoundBtn')
                    : translate(currentLang, 'fiMuteSoundAria')
                }
                title={
                  isMuted
                    ? translate(currentLang, 'fiEnableSoundBtn')
                    : translate(currentLang, 'fiMuteSoundAria')
                }
                className={`h-9 px-3.5 rounded-full flex items-center gap-1.5 border-2 backdrop-blur-md transition-all cursor-pointer shadow-lg active:scale-95 ${
                  !isMuted
                    ? 'bg-emerald-500 border-emerald-200 text-black shadow-emerald-500/35'
                    : 'bg-neutral-950/95 border-rose-400/70 text-rose-300 hover:bg-neutral-900'
                }`}
              >
                {isMuted ? (
                  <>
                    <VolumeX className="w-4 h-4 text-rose-400 shrink-0" />
                    <span className="text-xs sm:text-sm font-extrabold tracking-wide">
                      {translate(currentLang, 'fiSoundOffLabel')}
                    </span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-4 h-4 text-black shrink-0" />
                    <span className="text-xs sm:text-sm font-extrabold tracking-wide">
                      {translate(currentLang, 'fiSoundOnLabel')}
                    </span>
                  </>
                )}
              </button>
            )}

            {(isAuthoredByCurrentUser || isOwner) && onDeletePost && (
              <button
                type="button"
                data-prevent-swipe="true"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!confirmDelete) {
                    sound.playUiSound('confirm');
                    setConfirmDelete(true);
                    return;
                  }
                  setConfirmDelete(false);
                  setShowActionsMenu(false);
                  onDeletePost(item.id);
                }}
                aria-label={
                  confirmDelete
                    ? translate(currentLang, 'confirm')
                    : translate(currentLang, 'delete')
                }
                title={
                  confirmDelete
                    ? translate(currentLang, 'confirm')
                    : isOwner && !isAuthoredByCurrentUser
                    ? translate(currentLang, 'ownerDeleteBtn')
                    : translate(currentLang, 'delete')
                }
                className={`h-9 rounded-full flex items-center justify-center gap-1.5 border backdrop-blur-md transition-all cursor-pointer shadow-lg active:scale-95 ${
                  confirmDelete
                    ? 'px-3 bg-rose-600 hover:bg-rose-500 border-rose-300 text-white text-xs font-extrabold animate-pulse'
                    : 'w-9 bg-black/75 hover:bg-rose-600/85 border-rose-400/45 text-rose-200 hover:text-white'
                }`}
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                {confirmDelete && <span>{translate(currentLang, 'confirm')}</span>}
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowActionsMenu((prev) => !prev);
                }}
                aria-label={translate(currentLang, 'moreActionsLabel')}
                title={translate(currentLang, 'moreActionsLabel')}
                className="w-9 h-9 rounded-full bg-black/75 hover:bg-black border border-white/30 text-white flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {showActionsMenu && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 top-11 w-56 rounded-2xl bg-neutral-950/95 border border-white/20 shadow-2xl backdrop-blur-xl p-1.5 z-50 flex flex-col gap-1 text-left"
                >
                  {reportFeedbackToast && (
                    <div className="px-2.5 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold">
                      {reportFeedbackToast}
                    </div>
                  )}

                  {isAuthoredByCurrentUser &&
                    onEditPost &&
                    (isGame || isApp || isFilterItem || Boolean(item.customFilterConfig)) && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowActionsMenu(false);
                          onEditPost(item);
                        }}
                        className="w-full px-3 py-2 rounded-xl hover:bg-white/10 text-cyan-200 text-xs font-semibold flex items-center gap-2 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5 shrink-0" />
                        <span>{translate(currentLang, 'editCreationBtn')}</span>
                      </button>
                    )}

                  {(titleTrans.isTranslated || captionTrans.isTranslated) && (
                    <button
                      type="button"
                      onClick={() => {
                        titleTrans.toggleOriginal();
                        captionTrans.toggleOriginal();
                      }}
                      className="w-full px-3 py-2 rounded-xl hover:bg-white/10 text-orange-200 text-xs font-semibold flex items-center gap-2 cursor-pointer"
                    >
                      <Languages className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {titleTrans.showOriginal || captionTrans.showOriginal
                          ? translate(currentLang, 'showTranslatedBtn')
                          : translate(currentLang, 'showOriginalBtn')}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setShowActionsMenu(false);
                      onOpenShare(item);
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-white/10 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5 shrink-0 text-orange-300" />
                    <span>
                      {currentLang === 'fr'
                        ? 'Options de partage & QR'
                        : 'Share options & QR'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      sound.playSFX('laser');
                      const me = currentUser || storage.getUserAccount();
                      const reason = translate(currentLang, 'fiReportFeedReason');
                      fetch('/api/moderation/report', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          reporterUid: me?.firebaseUid || me?.id || 'anon',
                          reporterUsername: me?.username || 'utilisateur',
                          targetType: 'post',
                          targetId: item.id,
                          reason,
                        }),
                      }).catch(() => {});
                      submitSafetyReportToFirestore({
                        reporterUsername: me?.username || 'utilisateur',
                        targetType: 'post',
                        targetId: item.id,
                        reason,
                      }).catch(() => {});
                      safetyControls.recordReport({
                        targetType: 'post',
                        targetId: item.id,
                        reason,
                      });
                      safetyControls.hidePost(item.id);
                      onReportAndHidePost?.(item, reason);
                      setShowActionsMenu(false);
                      setReportFeedbackToast(translate(currentLang, 'fiReportSentToast'));
                      setTimeout(() => setReportFeedbackToast(null), 3000);
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-amber-500/15 text-amber-200 text-xs font-semibold flex items-center gap-2 cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5 shrink-0" />
                    <span>{translate(currentLang, 'reportPostBtn')}</span>
                  </button>

                  {(isAuthoredByCurrentUser || isOwner) && onDeletePost && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!confirmDelete) {
                          setConfirmDelete(true);
                          return;
                        }
                        setConfirmDelete(false);
                        setShowActionsMenu(false);
                        onDeletePost(item.id);
                      }}
                      className={`w-full px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer ${
                        confirmDelete ? 'bg-rose-600 text-white' : 'hover:bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {confirmDelete
                          ? translate(currentLang, 'confirm')
                          : isOwner && !isAuthoredByCurrentUser
                          ? translate(currentLang, 'ownerDeleteBtn')
                          : translate(currentLang, 'delete')}
                      </span>
                    </button>
                  )}

                  {isOwner && !isAuthoredByCurrentUser && onBanUser && displayAuthor?.username && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!confirmBanAuthor) {
                          setConfirmBanAuthor(true);
                          return;
                        }
                        setConfirmBanAuthor(false);
                        setShowActionsMenu(false);
                        onBanUser(
                          displayAuthor.username,
                          item.author?.authorUid || item.author?.authorId,
                          translate(currentLang, 'fiBanFromFeedReason')
                        );
                      }}
                      className={`w-full px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer ${
                        confirmBanAuthor ? 'bg-amber-500 text-black' : 'hover:bg-amber-500/20 text-amber-200'
                      }`}
                    >
                      <ShieldBan className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {confirmBanAuthor
                          ? `${translate(currentLang, 'confirm')} @${displayAuthor.username}`
                          : translate(currentLang, 'ownerBanBtn')}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Metadata & Info Area */}
        {!isGame && !isApp ? (
          <div
            className={`relative z-20 mt-auto text-left flex flex-col bg-gradient-to-t from-black/85 via-black/45 to-transparent ${
              isPresentation ? 'pb-2.5 pt-3 gap-1' : 'pb-4 pt-6 gap-2'
            } ${stageMetrics.isCompactMobile ? 'pl-[54px] pr-[54px]' : 'px-4'}`}
          >
            
            {/* Author Name, Handle, Visible Subscribers & Follow Button */}
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onOpenCreatorProfile) onOpenCreatorProfile(displayAuthor);
                }}
                title={`${translate(currentLang, 'viewProfileOf')} ${resolvedDisplayName}`}
                className="flex items-center gap-1.5 hover:opacity-85 transition-opacity cursor-pointer text-left"
              >
                <span className="font-extrabold text-white text-base sm:text-lg drop-shadow-md hover:underline flex items-center gap-1">
                  <span>{resolvedDisplayName}</span>
                  {(displayAuthor.verified || displayAuthor.handleLocked) && (
                    <CheckCircle2
                      aria-label={translate(currentLang, 'fiVerifiedBadgeAria')}
                      className="w-4 h-4 text-sky-400 shrink-0 drop-shadow"
                    />
                  )}
                </span>
                {resolvedDisplayHandle && (
                  <span className="text-xs sm:text-sm text-slate-200 font-medium">
                    @{resolvedDisplayHandle}
                  </span>
                )}
              </button>

              {/* Prominent Follow Button */}
              <button
                onClick={handleToggleFollow}
                className={`px-3 py-1 rounded-full text-xs font-extrabold transition-all flex items-center gap-1 active:scale-95 cursor-pointer shadow-sm ${
                  isFollowed
                    ? 'bg-white/15 text-slate-200 hover:bg-white/25 border border-white/25'
                    : 'bg-rose-500 hover:bg-rose-400 text-white shadow-rose-500/30'
                }`}
              >
                {isFollowed
                  ? `${translate(currentLang, 'fiSubscribedRole')} ✓`
                  : `+ ${translate(currentLang, 'follow')}`}
              </button>

              {/* Interactive Visibility Badge & 1-Click Publique Toggle */}
              {(() => {
                const vis = item.visibility || 'public';
                const canChangeVisibility = (isAuthoredByCurrentUser || isOwner) && Boolean(onUpdatePostVisibility);
                const nextCycleVisibility =
                  vis === 'public'
                    ? 'private'
                    : vis === 'private'
                    ? 'public'
                    : 'public';
                const visLabel =
                  vis === 'public'
                    ? `🌐 ${translate(currentLang, 'visibilityPublic')}`
                    : vis === 'private'
                    ? `🔒 ${translate(currentLang, 'visibilityPrivate')}`
                    : vis === 'friends'
                    ? `👥 ${translate(currentLang, 'visibilityFriendsShort')}`
                    : `⭐ ${translate(currentLang, 'visibilitySubscribersShort')}`;
                const visStyle =
                  vis === 'public'
                    ? 'bg-emerald-500/20 text-emerald-200 border-emerald-500/35'
                    : vis === 'private'
                    ? 'bg-rose-500/20 text-rose-200 border-rose-500/35'
                    : vis === 'friends'
                    ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/35'
                    : 'bg-amber-500/20 text-amber-200 border-amber-500/35';

                return (
                  <>
                    {canChangeVisibility ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          sound.playSFX('coin');
                          onUpdatePostVisibility?.(item.id, nextCycleVisibility);
                        }}
                        title={
                          vis === 'public'
                            ? translate(currentLang, 'fiClickMakePrivate')
                            : translate(currentLang, 'fiClickMakePublic')
                        }
                        className={`text-xs px-2.5 py-0.5 rounded-full font-bold flex items-center gap-1 border backdrop-blur-md cursor-pointer hover:brightness-110 transition-all ${visStyle}`}
                      >
                        {visLabel}
                      </button>
                    ) : (
                      <span className={`text-xs px-2.5 py-0.5 rounded-full font-bold flex items-center gap-1 border backdrop-blur-md ${visStyle}`}>
                        {visLabel}
                      </span>
                    )}
                    {canChangeVisibility && vis !== 'public' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          sound.playSFX('levelup');
                          onUpdatePostVisibility?.(item.id, 'public');
                        }}
                        className="text-xs px-2.5 py-0.5 rounded-full font-extrabold bg-emerald-500 hover:bg-emerald-400 text-black border border-emerald-300 shadow-md flex items-center gap-1 cursor-pointer transition-all"
                      >
                        <Globe className="w-3 h-3" />
                        <span>{translate(currentLang, 'fiPublicBtn')}</span>
                      </button>
                    )}
                  </>
                );
              })()}

              {/* Live Views Counter Badge */}
              <span className="text-xs px-2.5 py-0.5 rounded-full border font-mono flex items-center gap-1 bg-white/10 text-slate-100 border-white/20 backdrop-blur-md font-bold">
                👁️ {storage.formatViews(typeof item.views === 'number' ? item.views : 1)}
              </span>

              {/* 1-Tap Remix Attribution */}
              {item.remixedFrom?.authorUsername && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onOpenCreatorProfile) {
                      onOpenCreatorProfile({
                        name: item.remixedFrom!.authorUsername,
                        username: item.remixedFrom!.authorUsername,
                        avatar: '',
                      });
                    }
                  }}
                  className="text-[11px] px-2.5 py-0.5 rounded-full bg-orange-500/20 border border-orange-400/40 text-orange-200 font-bold flex items-center gap-1 hover:bg-orange-500/30 cursor-pointer"
                >
                  <Wand2 className="w-3 h-3 text-orange-400" />
                  <span>
                    {translateVars(currentLang, 'fiRemixedFrom', {
                      username: item.remixedFrom.authorUsername,
                    })}
                  </span>
                </button>
              )}
            </div>

            {/* Title - Auto-translated when viewing in another language */}
            {titleTrans.text ? (
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-extrabold text-white leading-snug drop-shadow-md">
                  {titleTrans.text.split(/(@[a-zA-Z0-9_.-]{2,32})/g).map((part, idx) =>
                    /^@[a-zA-Z0-9_.-]{2,32}$/.test(part) && onOpenCreatorProfile ? (
                      <button
                        key={`t_m_${idx}`}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const handle = part.slice(1);
                          onOpenCreatorProfile({ name: handle, username: handle, avatar: '' });
                        }}
                        className="text-orange-300 hover:text-orange-200 hover:underline cursor-pointer"
                      >
                        {part}
                      </button>
                    ) : (
                      <React.Fragment key={idx}>{part}</React.Fragment>
                    )
                  )}
                </h2>
                {titleTrans.isTranslated && !titleTrans.showOriginal && (
                  <span className="text-[10px] font-mono text-orange-300/90">
                    · {translate(currentLang, 'translatedBadge')}
                  </span>
                )}
              </div>
            ) : null}

            {/* Optional Creator Caption (auto-translated, with clickable @mentions) */}
            {captionTrans.text ? (
              <p className="text-xs sm:text-sm text-slate-200 leading-snug drop-shadow line-clamp-2">
                {captionTrans.text.split(/(@[a-zA-Z0-9_.-]{2,32})/g).map((part, idx) =>
                  /^@[a-zA-Z0-9_.-]{2,32}$/.test(part) && onOpenCreatorProfile ? (
                    <button
                      key={`c_m_${idx}`}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const handle = part.slice(1);
                        onOpenCreatorProfile({ name: handle, username: handle, avatar: '' });
                      }}
                      className="text-orange-300 hover:text-orange-200 font-semibold hover:underline cursor-pointer"
                    >
                      {part}
                    </button>
                  ) : (
                    <React.Fragment key={idx}>{part}</React.Fragment>
                  )
                )}
              </p>
            ) : null}

            {/* Clean Editable Creator Signature */}
            <div
              style={{ color: displayAuthor.signatureAccent || sigPreset.accentDefault }}
              className={`text-[11px] ${sigPreset.fontClass} opacity-90 truncate drop-shadow`}
            >
              {sigPreset.prefix} {formattedSignature}
            </div>

            {/* Tags list (without #) */}
            {(() => {
              const cleanTags = (item.tags || [])
                .map((tag) => tag.replace(/^#+/, '').trim())
                .filter(Boolean);
              if (cleanTags.length === 0) return null;
              return (
                <div className="flex items-center flex-wrap gap-x-2.5 gap-y-1 text-xs sm:text-sm text-orange-300 font-semibold">
                  {cleanTags.map((cleanTag, idx) => (
                    <button
                      key={`${cleanTag}_${idx}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectTag(cleanTag);
                      }}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      {cleanTag}
                    </button>
                  ))}
                </div>
              );
            })()}

            {/* Audio marquee - Only visible if genuine audio or music exists */}
            {(item.audioUrl || item.category === 'music' || item.type === 'audio_track') && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenSoundboard(item);
                }}
                className="flex items-center gap-2 text-xs sm:text-sm text-white hover:text-orange-200 bg-black/65 backdrop-blur-md px-3.5 py-1.5 rounded-full w-fit max-w-[290px] border border-orange-500/35 transition-colors font-semibold"
              >
                <Music2 className="w-4 h-4 shrink-0 text-orange-400" />
                <span className="truncate">
                  {item.audio?.title ? `${item.audio.title} · ` : ''}{displayAuthor.name}
                </span>
              </button>
            )}

            {/* Playback Bar with Interactive Scrubbing on Video/Audio (NEVER rendered on games or apps) */}
            <div
              data-prevent-swipe="true"
              onClick={(e) => e.stopPropagation()}
              className="flex items-center gap-2.5 mt-1"
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  togglePlayPause();
                }}
                aria-label={isPlaying ? translate(currentLang, 'pauseTitle') : translate(currentLang, 'playTitle')}
                className="px-2.5 py-1 rounded-full bg-black/75 hover:bg-black/90 border border-white/25 text-white text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer transition-all active:scale-95"
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-3 h-3" />
                    <span>{translate(currentLang, 'pauseTitle')}</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3 fill-white" />
                    <span>{translate(currentLang, 'playTitle')}</span>
                  </>
                )}
              </button>
              {isMediaVideo || hasResolvedExternalAudio ? (
                <>
                  <div className="relative flex-1 flex items-center">
                    {bufferedPercent > 0 && (
                      <div
                        className="absolute left-0 top-1/2 -translate-y-1/2 h-1.5 bg-cyan-400/25 rounded-full pointer-events-none"
                        style={{ width: `${bufferedPercent}%` }}
                      />
                    )}
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={0.5}
                      value={progress}
                      onChange={(e) => {
                        e.stopPropagation();
                        const pct = Number(e.target.value);
                        setProgress(pct);
                        const vid = videoRef.current;
                        const extEl = getActiveExternalAudioEl();
                        if (isMediaVideo && vid && Number.isFinite(vid.duration) && vid.duration > 0) {
                          const targetTime = (pct / 100) * vid.duration;
                          vid.currentTime = targetTime;
                          setVideoCurrentTime(targetTime);
                          storage.saveWatchProgress(item.id, targetTime, vid.duration);
                        } else if (extEl && Number.isFinite(extEl.duration) && extEl.duration > 0) {
                          const targetTime = (pct / 100) * extEl.duration;
                          extEl.currentTime = targetTime;
                          setVideoCurrentTime(targetTime);
                        }
                      }}
                      aria-label={translate(currentLang, 'fiMediaProgressAria')}
                      className="relative z-10 w-full h-1.5 accent-orange-500 cursor-pointer bg-white/25 rounded-full"
                    />
                  </div>
                  {videoDurationSec > 0 && (
                    <span className="text-[10px] font-mono text-neutral-300 tabular-nums shrink-0">
                      {formatMMSS(videoCurrentTime)} / {formatMMSS(videoDurationSec)}
                    </span>
                  )}
                </>
              ) : (
                <div className="flex-1 bg-white/20 h-1.5 rounded-full overflow-hidden">
                  <div
                    className="bg-gradient-to-r from-orange-500 to-amber-400 h-full rounded-full transition-all duration-100"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              )}
            </div>

          </div>
        ) : (
          /* Compact, readable single-line game footer without extra button clutter */
          <div
            className="relative z-20 px-4 pb-2.5 text-left flex items-center justify-between pointer-events-auto bg-gradient-to-t from-black/95 to-transparent pt-1.5"
          >
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onOpenCreatorProfile) onOpenCreatorProfile(displayAuthor);
                }}
                className="flex items-center gap-1.5 hover:opacity-85 transition-opacity cursor-pointer min-w-0"
              >
                <img
                  src={displayAuthor.avatar || GUEST_AVATAR}
                  alt={resolvedDisplayName}
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded-full object-cover border border-orange-400/60 shrink-0"
                />
                <span className="font-extrabold text-white text-sm drop-shadow-md truncate">
                  {resolvedDisplayName}
                </span>
                {resolvedDisplayHandle && (
                  <span className="text-[11px] text-slate-300 font-medium truncate">
                    @{resolvedDisplayHandle}
                  </span>
                )}
              </button>
              <button
                onClick={handleToggleFollow}
                className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold transition-all shrink-0 cursor-pointer ${
                  isFollowed ? 'bg-white/15 text-slate-200' : 'bg-orange-500 text-black'
                }`}
              >
                {isFollowed
                  ? translate(currentLang, 'fiSubscribedRole')
                  : `+ ${translate(currentLang, 'follow')}`}
              </button>
              {item.remixedFrom?.authorUsername && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-orange-500/20 border border-orange-400/35 text-orange-200 font-semibold truncate max-w-[160px]">
                  {translateVars(currentLang, 'fiRemixedFrom', {
                    username: item.remixedFrom.authorUsername,
                  })}
                </span>
              )}
            </div>
            <div className="flex flex-col items-end min-w-0 shrink-0">
              {item.title && item.title.trim() ? (
                <span className={`text-xs font-mono font-bold truncate max-w-[175px] ${isApp ? 'text-cyan-300' : 'text-orange-300'}`}>
                  {isApp ? '📱' : '🎮'} {localizeTitleAndText(item.title, currentLang)}
                </span>
              ) : null}
              {isGame && (() => {
                const best = Math.max(personalBest, gameScore);
                const tier = getScoreTierProgress(best);
                return (
                  <span className="text-[10px] font-mono text-slate-300 tabular-nums truncate max-w-[195px]">
                    {tier.nextRankLabel && tier.nextThreshold
                      ? translateVars(currentLang, 'fiRecordTierProgress', {
                          best,
                          next: tier.nextRankLabel,
                          target: tier.nextThreshold,
                        })
                      : translateVars(currentLang, 'fiRecordRankProgress', {
                          best,
                          rank: tier.currentRankLabel,
                        })}
                  </span>
                );
              })()}
            </div>
          </div>
        )}


        {/* Per-Game Leaderboard Overlay */}
        {isGame && isLeaderboardOpen && (
          <div
            className="absolute inset-0 z-30 bg-black/90 backdrop-blur-xl p-5 flex flex-col justify-between text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col min-h-0 flex-1">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-400" />
                  <h3 className="font-bold text-white text-base">
                    {translate(currentLang, 'fiLeaderboardHeading')}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsLeaderboardOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="mt-4 flex-1 overflow-y-auto no-scrollbar space-y-2">
                {loadingLeaderboard ? (
                  <p className="text-xs text-slate-400 text-center py-8">
                    {translate(currentLang, 'fiLeaderboardLoading')}
                  </p>
                ) : leaderboardEntries.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-8">
                    {translate(currentLang, 'fiLeaderboardEmpty')}
                  </p>
                ) : (
                  leaderboardEntries.map((entry, idx) => (
                    <div
                      key={`${entry.username}_${idx}`}
                      className="p-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className={`w-6 h-6 rounded-full flex items-center justify-center font-black text-[11px] shrink-0 ${
                          idx === 0
                            ? 'bg-amber-400 text-black'
                            : idx === 1
                            ? 'bg-slate-300 text-black'
                            : idx === 2
                            ? 'bg-orange-600 text-white'
                            : 'bg-white/10 text-slate-300'
                        }`}>
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">{entry.displayName}</div>
                          <div className="text-[10px] text-cyan-300 font-mono truncate">@{entry.username}</div>
                        </div>
                      </div>
                      <span className="font-mono font-black text-orange-300 text-sm shrink-0">
                        {translateVars(currentLang, 'fiScorePts', {
                          score: entry.score.toLocaleString(currentLang),
                        })}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsLeaderboardOpen(false)}
              className="mt-3 w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs text-center cursor-pointer"
            >
              {translate(currentLang, 'closeBtn')}
            </button>
          </div>
        )}



      </div>

      {/* Action Rail: 1.3x more compact buttons to house Like, Meedlike, Dislike, Comments, Save & Support cleanly above the floating dock */}
      <aside
        aria-label={translate(currentLang, 'fiPostActionsAria')}
        style={{
          width: `${stageMetrics.railWidth}px`,
          gap: stageMetrics.isCompactMobile ? '5px' : '8px',
        }}
        className={
          stageMetrics.isCompactMobile && !isGame && !isApp
            ? 'absolute right-1.5 bottom-[76px] max-h-[75%] overflow-y-auto overscroll-y-contain touch-pan-y no-scrollbar flex flex-col items-center justify-end py-1 z-30'
            : 'shrink-0 max-h-full overflow-y-auto overscroll-y-contain touch-pan-y no-scrollbar flex flex-col items-center justify-end py-1 sm:pb-2 z-20'
        }
      >
        {/* Creator Avatar with Follow button */}
        <div
          onClick={(e) => {
            e.stopPropagation();
            triggerScalePop('avatar');
            if (onOpenCreatorProfile) onOpenCreatorProfile(displayAuthor);
          }}
          title={`${translate(currentLang, 'viewProfileOf')} ${displayAuthor.name}`}
          className="relative group cursor-pointer mb-0.5"
        >
          <div
            key={scalePopState?.key === 'avatar' ? `pop-avatar-${scalePopState.nonce}` : 'pop-avatar'}
            className={`w-[34px] h-[34px] sm:w-[37px] sm:h-[37px] rounded-full p-0.5 bg-gradient-to-tr from-orange-500 via-amber-400 to-neutral-800 overflow-hidden shadow-lg group-hover:scale-110 active:scale-95 transition-transform duration-200 ${
              scalePopState?.key === 'avatar' ? 'action-scale-pop' : ''
            }`}
          >
            <img
              src={displayAuthor.avatar}
              alt={displayAuthor.name}
              className="w-full h-full rounded-full object-cover bg-neutral-950"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          </div>
          {!isFollowed ? (
            <button
              type="button"
              onClick={handleToggleFollow}
              aria-label={translate(currentLang, 'subscribeAria')}
              title={translate(currentLang, 'follow')}
              className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-rose-500 hover:bg-rose-400 text-white flex items-center justify-center text-[10px] font-bold shadow-md hover:scale-125 active:scale-90 transition-transform cursor-pointer"
            >
              <span
                key={scalePopState?.key === 'follow' ? `pop-follow-${scalePopState.nonce}` : 'pop-follow'}
                className={scalePopState?.key === 'follow' ? 'action-scale-pop inline-block' : 'inline-block'}
              >
                +
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleToggleFollow}
              aria-label={translate(currentLang, 'unsubscribeAria')}
              title={translate(currentLang, 'unsubscribeTitle')}
              className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-emerald-500 hover:bg-rose-500 text-white flex items-center justify-center text-[10px] font-bold cursor-pointer hover:scale-125 active:scale-90 transition-all"
            >
              <span
                key={scalePopState?.key === 'follow' ? `pop-follow-${scalePopState.nonce}` : 'pop-follow'}
                className={scalePopState?.key === 'follow' ? 'action-scale-pop inline-block' : 'inline-block'}
              >
                ✓
              </span>
            </button>
          )}
        </div>

        {/* Like Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (isGuest) {
              onRequireAuth?.();
              return;
            }
            const willLike = !item.userLiked;
            triggerHaptic(willLike ? 14 : 8);
            triggerScalePop('like', willLike);
            onToggleLike(item.id);
          }}
          className="flex flex-col items-center group min-w-[36px] min-h-[36px] justify-center cursor-pointer"
        >
          <div
            key={scalePopState?.key === 'like' ? `pop-like-${scalePopState.nonce}` : 'pop-like'}
            className={`relative w-[34px] h-[34px] sm:w-[37px] sm:h-[37px] rounded-full flex items-center justify-center backdrop-blur-md transition-transform duration-200 group-hover:scale-110 active:scale-75 border shadow-lg ${
              item.userLiked
                ? 'bg-rose-500/25 text-rose-400 scale-105 border-rose-400/65 shadow-rose-500/25'
                : 'bg-neutral-900/90 text-white border-white/15 group-hover:bg-neutral-800 group-hover:border-rose-400/40'
            } ${
              scalePopState?.key === 'like'
                ? scalePopState.liked === false
                  ? 'action-scale-pop'
                  : 'like-scale-pop'
                : ''
            }`}
          >
            {scalePopState?.key === 'like' && scalePopState.liked !== false && (
              <>
                <span className="absolute inset-0 rounded-full border-2 border-rose-400/90 pointer-events-none like-ring-pulse" />
                {LIKE_BTN_PARTICLES.map((p, idx) => (
                  <span
                    key={idx}
                    className="absolute left-1/2 top-1/2 -ml-1 -mt-1 w-1.5 h-1.5 rounded-full bg-rose-400 shadow-[0_0_8px_rgba(244,63,94,0.9)] pointer-events-none like-btn-particle"
                    style={{ '--tx': p.tx, '--ty': p.ty } as React.CSSProperties}
                  />
                ))}
              </>
            )}
            <Heart
              className={`w-4 h-4 sm:w-[18px] sm:h-[18px] transition-transform duration-200 ${
                item.userLiked ? 'fill-rose-500 text-rose-500 scale-110' : 'group-hover:scale-110'
              }`}
            />
          </div>
          <span className={`text-[9.5px] sm:text-[10.5px] font-bold text-white drop-shadow-md mt-0.5 tabular-nums leading-none ${popLikes ? 'counter-pop' : ''}`}>
            {item.likes.toLocaleString()}
          </span>
        </button>

        {/* Meedlike Button (between Like and Dislike — rotated 90° thumb for mid / neutral+) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (isGuest) {
              onRequireAuth?.();
              return;
            }
            const willMeed = !item.userMeedliked;
            triggerHaptic(willMeed ? 10 : 6);
            triggerScalePop('meedlike');
            onToggleMeedlike?.(item.id);
          }}
          aria-label={translate(currentLang, 'fiMeedlikeAria')}
          title={translate(currentLang, 'fiMeedlikeTitle')}
          className="flex flex-col items-center group min-w-[36px] min-h-[36px] justify-center cursor-pointer"
        >
          <div
            key={scalePopState?.key === 'meedlike' ? `pop-meedlike-${scalePopState.nonce}` : 'pop-meedlike'}
            className={`relative w-[34px] h-[34px] sm:w-[37px] sm:h-[37px] rounded-full flex items-center justify-center backdrop-blur-md transition-transform duration-200 group-hover:scale-110 active:scale-75 border shadow-lg ${
              item.userMeedliked
                ? 'bg-amber-500/25 text-amber-300 scale-105 border-amber-400/65 shadow-amber-500/25'
                : 'bg-neutral-900/90 text-white border-white/15 group-hover:bg-neutral-800 group-hover:border-amber-400/40'
            } ${scalePopState?.key === 'meedlike' ? 'action-scale-pop' : ''}`}
          >
            <ThumbsUp
              className={`w-4 h-4 sm:w-[18px] sm:h-[18px] rotate-90 transition-transform duration-200 ${
                item.userMeedliked ? 'fill-amber-400 text-amber-300 scale-110' : 'group-hover:scale-110'
              }`}
            />
          </div>
          <span className={`text-[9.5px] sm:text-[10.5px] font-bold text-white drop-shadow-md mt-0.5 tabular-nums leading-none ${popMeedlikes ? 'counter-pop' : ''}`}>
            {(item.meedlikes || 0).toLocaleString()}
          </span>
        </button>

        {/* Dislike Button (directly below Meedlike) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (isGuest) {
              onRequireAuth?.();
              return;
            }
            const willDislike = !item.userDisliked;
            triggerHaptic(willDislike ? 12 : 6);
            triggerScalePop('dislike');
            onToggleDislike?.(item.id);
          }}
          aria-label={translate(currentLang, 'fiDislikeAria')}
          title={translate(currentLang, 'fiDislikeTitle')}
          className="flex flex-col items-center group min-w-[36px] min-h-[36px] justify-center cursor-pointer"
        >
          <div
            key={scalePopState?.key === 'dislike' ? `pop-dislike-${scalePopState.nonce}` : 'pop-dislike'}
            className={`relative w-[34px] h-[34px] sm:w-[37px] sm:h-[37px] rounded-full flex items-center justify-center backdrop-blur-md transition-transform duration-200 group-hover:scale-110 active:scale-75 border shadow-lg ${
              item.userDisliked
                ? 'bg-indigo-500/25 text-indigo-300 scale-105 border-indigo-400/65 shadow-indigo-500/25'
                : 'bg-neutral-900/90 text-white border-white/15 group-hover:bg-neutral-800 group-hover:border-indigo-400/40'
            } ${scalePopState?.key === 'dislike' ? 'action-scale-pop' : ''}`}
          >
            <ThumbsDown
              className={`w-4 h-4 sm:w-[18px] sm:h-[18px] transition-transform duration-200 ${
                item.userDisliked ? 'fill-indigo-400 text-indigo-300 scale-110' : 'group-hover:scale-110'
              }`}
            />
          </div>
          <span className={`text-[9.5px] sm:text-[10.5px] font-bold text-white drop-shadow-md mt-0.5 tabular-nums leading-none ${popDislikes ? 'counter-pop' : ''}`}>
            {(item.dislikes || 0).toLocaleString()}
          </span>
        </button>

        {/* Comment Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            triggerHaptic(8);
            triggerScalePop('comment');
            onOpenComments(item);
          }}
          title={item.allowComments === false ? translate(currentLang, 'commentsDisabledNotice') : undefined}
          className="flex flex-col items-center group min-w-[36px] min-h-[36px] justify-center cursor-pointer"
        >
          <div
            key={scalePopState?.key === 'comment' ? `pop-comment-${scalePopState.nonce}` : 'pop-comment'}
            className={`relative w-[34px] h-[34px] sm:w-[37px] sm:h-[37px] rounded-full flex items-center justify-center backdrop-blur-md transition-transform duration-200 group-hover:scale-110 active:scale-90 border shadow-lg ${
              item.allowComments === false
                ? 'bg-neutral-900/75 border-white/10 text-slate-400'
                : 'bg-neutral-900/90 group-hover:bg-neutral-800 border-white/15 text-white'
            } ${scalePopState?.key === 'comment' ? 'action-scale-pop' : ''}`}
          >
            <MessageCircle className="w-4 h-4 sm:w-[18px] sm:h-[18px] transition-transform group-hover:scale-110" />
            {item.allowComments === false && (
              <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-rose-600 text-white flex items-center justify-center border border-black">
                <Lock className="w-2 h-2" />
              </span>
            )}
          </div>
          <span className={`text-[9.5px] sm:text-[10.5px] font-bold text-white drop-shadow-md mt-0.5 tabular-nums leading-none ${popComments ? 'counter-pop' : ''}`}>
            {item.commentsCount}
          </span>
        </button>

        {/* Bookmark Button (directly below Comments) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            triggerHaptic(10);
            triggerScalePop('bookmark');
            onToggleBookmark(item.id);
          }}
          aria-label={
            item.userBookmarked
              ? translate(currentLang, 'fiBookmarkRemoveAria')
              : translate(currentLang, 'fiBookmarkAddAria')
          }
          title={
            item.userBookmarked
              ? translate(currentLang, 'fiBookmarkRemoveTitle')
              : translate(currentLang, 'fiBookmarkAddTitle')
          }
          className="flex flex-col items-center group min-w-[36px] min-h-[36px] justify-center cursor-pointer"
        >
          <div
            key={scalePopState?.key === 'bookmark' ? `pop-bookmark-${scalePopState.nonce}` : 'pop-bookmark'}
            className={`w-[34px] h-[34px] sm:w-[37px] sm:h-[37px] rounded-full flex items-center justify-center backdrop-blur-md transition-transform duration-200 group-hover:scale-110 active:scale-90 border shadow-lg ${
              item.userBookmarked
                ? 'bg-amber-500/30 text-amber-300 scale-105 border-amber-400/75 shadow-amber-500/25'
                : 'bg-neutral-900/90 text-white border-white/15 group-hover:bg-neutral-800 group-hover:border-amber-400/40'
            } ${scalePopState?.key === 'bookmark' ? 'action-scale-pop' : ''}`}
          >
            <Bookmark className={`w-4 h-4 sm:w-[18px] sm:h-[18px] transition-transform ${item.userBookmarked ? 'fill-amber-400 text-amber-400 scale-110' : 'group-hover:scale-110'}`} />
          </div>
          <span className={`text-[9.5px] sm:text-[10.5px] font-bold text-white drop-shadow-md mt-0.5 tabular-nums leading-none ${popBookmarks ? 'counter-pop' : ''}`}>
            {item.bookmarksCount || 0}
          </span>
        </button>

        {/* Direct 1-Tap Repost Button */}
        {onToggleRepost && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              triggerHaptic(8);
              triggerScalePop('repost');
              onToggleRepost(item);
            }}
            aria-label={
              item.userReposted
                ? translate(currentLang, 'fiRepostedBtnLabel')
                : translate(currentLang, 'fiRepostBtnLabel')
            }
            title={
              item.userReposted
                ? translate(currentLang, 'repostedBtnLabel')
                : translate(currentLang, 'repostBtnLabel')
            }
            className="flex flex-col items-center group min-w-[36px] min-h-[36px] justify-center cursor-pointer"
          >
            <div
              key={scalePopState?.key === 'repost' ? `pop-repost-${scalePopState.nonce}` : 'pop-repost'}
              className={`w-[34px] h-[34px] sm:w-[37px] sm:h-[37px] rounded-full flex items-center justify-center backdrop-blur-md transition-transform duration-200 group-hover:scale-110 active:scale-90 border shadow-lg ${
                item.userReposted
                  ? 'bg-emerald-500/30 text-emerald-300 scale-105 border-emerald-400/75 shadow-emerald-500/25'
                  : 'bg-neutral-900/90 text-white border-white/15 group-hover:bg-neutral-800 group-hover:border-emerald-400/40'
              } ${scalePopState?.key === 'repost' ? 'action-scale-pop' : ''}`}
            >
              <Repeat2 className={`w-4 h-4 sm:w-[18px] sm:h-[18px] transition-transform ${item.userReposted ? 'text-emerald-300 scale-110' : 'group-hover:scale-110'}`} />
            </div>
            <span className="text-[9.5px] sm:text-[10.5px] font-bold text-white drop-shadow-md mt-0.5 tabular-nums leading-none">
              {item.repostsCount || (item.userReposted ? 1 : 0)}
            </span>
          </button>
        )}

        {/* Export TikTok / Reels Video Clip button on Videos, Games & Filters */}
        {(isMediaVideo || isGame || isFilterItem) && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              triggerHaptic(10);
              triggerScalePop('clip');
              toggleWatermarkedClipRecord();
            }}
            title={translateVars(currentLang, 'fiClipExportDynamicTitle', {
              sec: planSpec.maxClipSeconds,
              wm: planSpec.canWatermarkFreeClip
                ? translate(currentLang, 'fiClipNoLogo')
                : translate(currentLang, 'fiClipWithLogo'),
            })}
            className="flex flex-col items-center group min-w-[36px] min-h-[36px] justify-center cursor-pointer"
          >
            <div
              key={scalePopState?.key === 'clip' ? `pop-clip-${scalePopState.nonce}` : 'pop-clip'}
              className={`w-[34px] h-[34px] sm:w-[37px] sm:h-[37px] rounded-full flex items-center justify-center backdrop-blur-md transition-transform duration-200 group-hover:scale-110 active:scale-90 border shadow-lg ${
                isRecordingClip
                  ? 'bg-rose-600 text-white border-rose-300 animate-pulse'
                  : 'bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 border-rose-400/50'
              } ${scalePopState?.key === 'clip' ? 'action-scale-pop' : ''}`}
            >
              <Video className="w-4 h-4 sm:w-[18px] sm:h-[18px] transition-transform group-hover:scale-110" />
            </div>
            <span className="text-[9px] font-bold text-rose-200 drop-shadow-md mt-0.5 tabular-nums leading-none">
              {isRecordingClip
                ? `${clipElapsedSec}s/${planSpec.maxClipSeconds}`
                : `Clip ${planSpec.maxClipSeconds}s`}
            </span>
          </button>
        )}

        {/* Direct Download Media Button for Music, Photos & GIFs when unlocked */}
        {!isGame && !isApp && !isMediaVideo && !isTextPost && planSpec.canDirectDownloadMedia && (isMusic || isGif || isImageFile) && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              triggerHaptic(8);
              handleDirectDownloadMedia(
                isMusic ? item.audioUrl || item.mediaUrl : activePhotoSrc || item.mediaUrl,
                item.title
              );
            }}
            title={translate(currentLang, 'fiVidDownloadMediaOn')}
            className="flex flex-col items-center group min-w-[36px] min-h-[36px] justify-center cursor-pointer"
          >
            <div className="w-[34px] h-[34px] sm:w-[37px] sm:h-[37px] rounded-full bg-amber-500/15 hover:bg-amber-500/30 text-amber-200 flex items-center justify-center backdrop-blur-md transition-transform duration-200 group-hover:scale-110 active:scale-90 border border-amber-400/45 shadow-lg">
              <Download className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            </div>
            <span className="text-[9px] font-bold text-amber-200 drop-shadow-md mt-0.5 leading-none">
              {translate(currentLang, 'fiDownloadShort')}
            </span>
          </button>
        )}
      </aside>
      </div>

      {/* Creator Tip Modal in Local Currency (Portaled out of Feed transforms for free scrolling) */}
      {isTipModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={translateVars(currentLang, 'fiTipCreatorTitle', {
              username: displayAuthor.name || displayAuthor.username,
            })}
            data-prevent-swipe="true"
            data-scrollable-modal="true"
            className="fixed inset-0 z-[90] bg-black/95 backdrop-blur-md flex flex-col p-0 select-text overflow-hidden"
            onWheel={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setIsTipModalOpen(false);
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              onWheel={(e) => e.stopPropagation()}
              onTouchMove={(e) => e.stopPropagation()}
              style={{ scrollbarWidth: 'thin', scrollbarColor: 'rgba(16,185,129,0.55) transparent' }}
              className="w-full h-[100dvh] max-w-none max-h-none overflow-y-auto overscroll-y-contain touch-pan-y smooth-scroll-panel rounded-none bg-neutral-950 border-0 p-5 sm:p-8 text-left space-y-4"
            >
              <div className="sticky top-0 z-10 -mx-5 sm:-mx-8 -mt-5 sm:-mt-8 px-5 sm:px-8 pt-5 sm:pt-8 pb-3 bg-neutral-950/95 backdrop-blur-md flex items-center justify-between gap-2 border-b border-white/10">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
                    <Gift className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-extrabold text-white truncate">
                      {translateVars(currentLang, 'fiTipCreatorTitle', {
                        username: displayAuthor.name || displayAuthor.username,
                      })}
                    </h4>
                    <p className="text-[11px] text-slate-400 truncate">
                      {translateVars(currentLang, 'fiTipSplitSub', { email: 'MultiScroll Officiel' })}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsTipModalOpen(false)}
                  aria-label={translate(currentLang, 'closeBtn')}
                  className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {tipSuccessFeedback ? (
                <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-xs font-bold space-y-3 text-center">
                  <p>{tipSuccessFeedback}</p>
                  <button
                    type="button"
                    onClick={() => setIsTipModalOpen(false)}
                    className="w-full min-h-[44px] rounded-2xl bg-emerald-500 text-black font-extrabold cursor-pointer"
                  >
                    {translate(currentLang, 'closeBtn')}
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-4 gap-2">
                    {[1, 2, 5, 10].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setTipAmountEur(amt)}
                        className={`min-h-[44px] rounded-2xl border text-xs font-extrabold cursor-pointer transition-all ${
                          tipAmountEur === amt
                            ? 'bg-emerald-500 text-black border-emerald-300 shadow-lg'
                            : 'bg-neutral-900 text-slate-200 border-white/15 hover:border-emerald-400/50'
                        }`}
                      >
                        {formatLocalMoney(amt, tipGeoCurrency)}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="text-[11px] text-slate-300 font-semibold shrink-0">
                      {translate(currentLang, 'fiTipCustomAmountLabel')}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={5000}
                      step="1"
                      value={tipAmountEur}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v)) {
                          setTipAmountEur(Math.max(1, Math.min(5000, Math.round(v * 100) / 100)));
                        }
                      }}
                      className="w-28 px-2.5 py-1.5 rounded-xl bg-neutral-900 border border-white/15 text-xs text-white font-mono focus:outline-none focus:border-emerald-400 select-text"
                    />
                  </div>

                  <input
                    type="text"
                    maxLength={140}
                    value={tipMessage}
                    onChange={(e) => setTipMessage(e.target.value)}
                    placeholder={translate(currentLang, 'tipOptionalMessagePlaceholder')}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-900 border border-white/15 text-sm sm:text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400 select-text"
                  />

                  <BankCardCheckoutBox
                    title={translateVars(currentLang, 'tipToCreatorTitle', {
                      username: displayAuthor.name || displayAuthor.username,
                    })}
                    subtitle={translate(currentLang, 'localSecurePaymentSub')}
                    amountEur={tipAmountEur}
                    purpose="creator_tip"
                    uid={currentUser?.firebaseUid || currentUser?.id}
                    username={currentUser?.username}
                    payerEmail={currentUser?.email || 'client@multiscroll.app'}
                    description={translateVars(currentLang, 'tipDesc', {
                      username: displayAuthor.name || displayAuthor.username,
                      postId: item.id,
                    })}
                    defaultHolderName={currentUser?.name || ''}
                    currencyCode={tipGeoCurrency}
                    countryCode={tipCountryCode}
                    recipientEmail={`${
                      displayAuthor.name && displayAuthor.name.trim()
                        ? `${displayAuthor.name} (@${displayAuthor.username})`
                        : `@${displayAuthor.username}`
                    } · MultiScroll Officiel`}
                    customEndpoint="/api/tips"
                    extraBody={{
                      creatorUsername: displayAuthor.username,
                      postId: item.id,
                      message: tipMessage.trim(),
                    }}
                    submitLabel={translateVars(currentLang, 'sendTipBtn', {
                      amount: formatLocalMoney(tipAmountEur, tipGeoCurrency),
                    })}
                    currentLang={currentLang}
                    stripeConfigured={stripeConfigured}
                    onStripeCheckout={onStripeCheckoutTip}
                    onSuccess={(receipt) => {
                      const nextTotal = Math.round((postTipTotalEur + (receipt.amountEur || tipAmountEur)) * 100) / 100;
                      setPostTipTotalEur(nextTotal);
                      setTipSuccessFeedback(
                        translateVars(currentLang, 'tipThanksToast', {
                          amount: formatLocalMoney(receipt.amountEur || tipAmountEur, tipGeoCurrency),
                          username: displayAuthor.name || displayAuthor.username,
                        })
                      );
                      sound.playSFX('levelup');
                      onCreatorTipSuccess?.(item.id, nextTotal);
                    }}
                  />
                </>
              )}
            </div>
          </div>,
          document.body
        )}

      {/* Standalone Website Publishing & Embed Modal */}
      {(isGame || isApp) && (
        <PublishWebModal
          isOpen={isWebExportOpen}
          onClose={() => setIsWebExportOpen(false)}
          currentLang={currentLang}
          gameConfig={
            isApp
              ? item.customAppConfig || {
                  appType: 'custom_utility',
                  title: localizeTitleAndText(item.title, currentLang),
                  categoryLabel: translate(currentLang, 'appLabel'),
                  accentColor: '#06b6d4',
                }
              : item.customGameConfig || {
                  gameType: 'custom_procedural',
                  title: localizeTitleAndText(item.title, currentLang),
                  genre: localizeGameGenre(translate(currentLang, 'gameLabel'), currentLang),
                  playerColor: '#f97316',
                  speed: 1,
                  difficulty: 'normal',
                  playerType: 'chef',
                  actionLabel: translate(currentLang, 'actionPowerDefault'),
                }
          }
          authorName={displayAuthor?.name}
        />
      )}

      {/* 4-Digit Live Multiplayer Room Modal for Games */}
      {isGame && currentUser && (
        <MultiplayerRoomModal
          isOpen={isMultiplayerOpen}
          onClose={() => {
            setIsMultiplayerOpen(false);
            setMpAutoJoinCode(null);
          }}
          onMinimizeToPlay={() => {
            setIsMultiplayerOpen(false);
            setMpAutoJoinCode(null);
          }}
          postId={item.id}
          gameTitle={localizeTitleAndText(item.title, currentLang)}
          currentUser={currentUser}
          currentLang={currentLang}
          activeRoom={mpRoom}
          onRoomChange={(nextRoom) => {
            setMpRoom(nextRoom);
            if (!nextRoom) setMpAutoJoinCode(null);
          }}
          initialJoinCode={mpAutoJoinCode}
        />
      )}

      {/* TikTok / Reels Watermarked @MultiScroll Clip Ready Dialog */}
      {(exportedClip || clipErrorMsg) &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none overflow-hidden"
            onClick={() => {
              revokePreviousClipUrl();
              setExportedClip(null);
              setClipErrorMsg(null);
            }}
          >
            <div
              className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-900 border-0 rounded-none p-5 sm:p-8 flex flex-col overflow-y-auto space-y-4 text-left"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <Video className="w-4 h-4 text-orange-400" />
                  <span>
                    {exportedClip
                      ? translate(currentLang, 'fiClipReadyTitle')
                      : translate(currentLang, 'fiClipInfoTitle')}
                  </span>
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    revokePreviousClipUrl();
                    setExportedClip(null);
                    setClipErrorMsg(null);
                  }}
                  className="w-7 h-7 rounded-full bg-white/10 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {clipErrorMsg ? (
                <p className="text-xs text-rose-200">{clipErrorMsg}</p>
              ) : exportedClip ? (
                <>
                  <video
                    src={exportedClip.url}
                    controls
                    playsInline
                    className="w-full max-h-64 rounded-2xl bg-black border border-white/10"
                  />
                  <p className="text-[11px] text-slate-300">
                    {translateVars(currentLang, 'fiClipReadyDescPrefix', {
                      sec: exportedClip.durationSec,
                    })}
                    <strong className="text-orange-300">@MultiScroll</strong>
                    {translate(currentLang, 'fiClipReadyDescSuffix')}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={exportedClip.url}
                      download={exportedClip.filename}
                      className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-black text-xs font-extrabold flex items-center justify-center gap-1.5 no-underline"
                    >
                      <Download className="w-4 h-4" />
                      <span>{translate(currentLang, 'fiClipDownloadBtn')}</span>
                    </a>
                    <button
                      type="button"
                      onClick={async () => {
                        const postTitle = item.title?.trim() || 'MultiScroll';
                        const shareUrl = buildPostShareUrl();
                        const shareText = translateVars(currentLang, 'fiCreatedOnMsShare', {
                          title: postTitle,
                        });
                        if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
                          onOpenShare(item);
                          return;
                        }
                        try {
                          const file = new File([exportedClip.blob], exportedClip.filename, {
                            type: exportedClip.mimeType,
                          });
                          const withFilePayload: ShareData = {
                            title: postTitle,
                            text: shareText,
                            url: shareUrl,
                            files: [file],
                          };
                          if (
                            typeof navigator.canShare === 'function' &&
                            navigator.canShare(withFilePayload)
                          ) {
                            await navigator.share(withFilePayload);
                          } else {
                            await navigator.share({
                              title: postTitle,
                              text: shareText,
                              url: shareUrl,
                            });
                          }
                          storage.recordInterestSignal(item, 'share');
                          onShareCounted?.(item.id, 'clip_native');
                        } catch (err) {
                          if ((err as DOMException | undefined)?.name === 'AbortError') {
                            return;
                          }
                          onOpenShare(item);
                        }
                      }}
                      className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                      <span>{translate(currentLang, 'fiShareBtn')}</span>
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export const FeedItem = React.memo(FeedItemComponent);
