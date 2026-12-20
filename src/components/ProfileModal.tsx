/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Heart,
  Bookmark,
  Camera,
  ShieldCheck,
  UserCheck,
  Edit3,
  UserPlus,
  Video,
  Check,
  Users,
  Eye,
  LogIn,
  Play,
  Crown,
  Gamepad2,
  Music2,
  Sparkles,
  Presentation,
  FileText,
  Radio,
  Save,
  Loader2,
  Settings,
  Lock,
  Clock,
  AlertCircle,
  Image as ImageIcon,
  Upload,
  Trash2,
  BarChart3,
  ShieldAlert,
  RefreshCw,
  AppWindow,
  Ban,
  RotateCcw,
  Sliders,
  Server,
  Download,
  HardDrive,
  Gift,
  Copy,
  Award,
  Globe,
  Palette,
  LogOut,
  Plus,
  ThumbsUp,
  ThumbsDown,
  Volume2,
  VolumeX,
  Zap,
  Bell,
  BellOff,
  Filter,
  SkipForward,
  Shield,
  History,
  Repeat2,
  Search,
  ArrowUpRight,
  LayoutGrid,
  List,
  MessageCircle,
  Moon,
  Sun,
  Monitor,
  WifiOff,
  CheckCircle2,
  Mail,
  ExternalLink,
  Cpu,
  AlertTriangle,
  Activity,
} from 'lucide-react';
import { MediaItem } from '../types/feed';
import { authFetch } from '../utils/authFetch';
import { useRecentSearches } from '../hooks/useRecentSearches';
import { UserAccount, UserAppSettings, storage } from '../utils/storage';
import {
  AVATAR_PRESETS,
  SIGNATURE_STYLES,
  SignatureStyleId,
  formatUserSignature,
  getSignaturePreset,
  sanitizeAvatar,
} from '../utils/avatars';
import {
  BANNER_PRESETS,
  DEFAULT_BANNER_ID,
  resolveBannerPresentation,
  sanitizeBannerUrl,
} from '../utils/profileBanner';
import { sound } from '../utils/audioEngine';
import { friendsService } from '../utils/friendsStorage';
import { PrivacyPolicyModal } from './PrivacyPolicyModal';
import { MediaThumbnail } from './MediaThumbnail';
import { WeeklyWatchStatsD3 } from './WeeklyWatchStatsD3';
import {
  SupportedLang,
  SUPPORTED_LANGUAGES,
  LanguageSelectionMode,
  AutoLocationLanguageInfo,
  detectBrowserLanguage,
  translate,
  translateVars,
  localizeTitleAndText,
} from '../utils/i18n';
import { AutoTranslatedText } from './AutoTranslatedText';
import { SUBSCRIPTION_PLANS, UserSubscriptionState, getQuotaStats } from '../utils/subscriptionEngine';
import {
  auth,
  syncGoogleUserToFirestore,
  getFirebaseIdToken,
  fetchSafetyReportsAdminFromFirestore,
  resolveSafetyReportAdminFromFirestore,
  deleteUserCloudAccountData,
  SafetyReportItem,
} from '../firebase';
import { resolvePostTitle } from '../utils/postDefaults';
import {
  classifyPostContentType,
  isOwnerAccount,
  CONTENT_VISIBILITY_OPTIONS,
  ContentVisibilityType,
} from '../utils/postClassification';
import {
  clearSeenPosts,
  clearSeenPostsForIds,
  loadRetentionState,
} from '../utils/retentionEngine';
import {
  AccountGender,
  getDisplayNameCooldownStatus,
  getGenderCopyMeta,
  normalizeGender,
  safetyControls,
  sanitizeInappropriateWords,
  validateDisplayName,
} from '../utils/accountValidation';
import { PWAInstallButton } from './PWAInstallButton';
import {
  BankCardCheckoutBox,
  PLATFORM_RECIPIENT_LABEL,
  StripeCheckoutLaunchParams,
  StripeCheckoutLaunchResult,
} from './BankCardForm';
import {
  CreatorEscrowPayoutPanel,
  CreatorWalletEscrowSummary,
} from './CreatorEscrowPayoutPanel';
import {
  SupportedCurrencyCode,
  detectLocalCurrencyClient,
  fetchGeoCurrency,
  formatLocalMoney,
} from '../utils/currency';
import {
  THEME_OPTIONS,
  ThemeId,
  getFollowSystemDarkMode,
  getSystemPrefersDark,
  resolveEffectiveTheme,
  saveAndApplyTheme,
  setFollowSystemDarkMode,
} from '../utils/theme';
import {
  formatStorageBytes,
  isVideoFavoriteItem,
  offlineFavoritesDb,
} from '../utils/offlineFavoritesDb';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  savedItems: MediaItem[];
  userPosts: MediaItem[];
  currentUser: UserAccount;
  onUpdateUser?: (account: UserAccount) => void;
  onUpdatePostTitle?: (postId: string, newTitle: string) => Promise<void> | void;
  onUpdatePostVisibility?: (postId: string, nextVisibility: 'public' | 'private' | 'friends' | 'subscribers') => Promise<void> | void;
  onEditPost?: (item: MediaItem) => void;
  onOpenAuth: () => void;
  onOpenFeedItem: (item: MediaItem) => void;
  selectedCreator?: {
    name: string;
    username: string;
    avatar: string;
    bannerUrl?: string;
    verified?: boolean;
    bio?: string;
    signature?: string;
    signatureStyle?: SignatureStyleId | string;
    signatureAccent?: string;
    gender?: AccountGender;
    handleLocked?: boolean;
    authorUid?: string;
    authorId?: string;
    subscriptionPlan?: 'free' | 'plus' | 'studio';
  } | null;
  allFeedItems?: MediaItem[];
  onOpenChatWithCreator?: (username: string) => void;
  currentLang?: SupportedLang;
  isGuest?: boolean;
  followingList?: string[];
  onToggleFollow?: (username: string) => void;
  subscriptionState?: UserSubscriptionState;
  onOpenSubscriptions?: () => void;
  onDeletePost?: (postId: string) => Promise<void> | void;
  onPurgePosts?: () => Promise<void> | void;
  bannedUsernames?: string[];
  onBanUser?: (username: string, uid?: string, reason?: string) => Promise<void> | void;
  onUnbanUser?: (username: string) => Promise<void> | void;
  onQuotaStateSync?: (serverQuota: Partial<UserSubscriptionState>) => void;
  onPostRestored?: (restoredPost: MediaItem) => void;
  onLogout?: () => Promise<void> | void;
  onSelectLang?: (lang: SupportedLang) => void;
  langMode?: LanguageSelectionMode;
  autoLocationInfo?: AutoLocationLanguageInfo | null;
  onEnableAutoLang?: (useGps?: boolean) => void | Promise<void>;
  onEnableDeviceLang?: () => void | Promise<void>;
  saveDataMode?: boolean;
  onToggleSaveData?: (explicitNext?: boolean) => void;
  isMuted?: boolean;
  onToggleMute?: () => void;
  autoAdvanceMedia?: boolean;
  onToggleAutoAdvanceMedia?: (explicitNext?: boolean) => void;
  offlineFavoritesEnabled?: boolean;
  onToggleOfflineFavorites?: (explicitNext?: boolean) => void;
  hiddenContentTypes?: ContentVisibilityType[];
  onToggleHiddenContentType?: (type: ContentVisibilityType) => { blocked?: boolean; reason?: string } | void;
  onRestoreHiddenTypes?: () => void;
  onPreferencesChanged?: () => void;
  repostedItems?: MediaItem[];
  onOpenCreatorProfile?: (author: MediaItem['author']) => void;
  onToggleRepost?: (item: MediaItem) => void;
  onRunSearchFromHistory?: (query: string) => void;
  stripeConfigured?: boolean;
  onStripeCheckoutTip?: (params: StripeCheckoutLaunchParams) => Promise<StripeCheckoutLaunchResult>;
}

type PostFilterKind = 'all' | 'games' | 'apps' | 'filters' | 'videos' | 'images' | 'gifs' | 'music' | 'live';

function classifyPostKind(item: MediaItem): PostFilterKind {
  if (item.isLive) return 'live';
  const kind = classifyPostContentType(item);
  if (kind === 'apps') return 'apps';
  if (kind === 'games') return 'games';
  if (kind === 'camera') return 'filters';
  if (kind === 'music') return 'music';
  if (kind === 'images') return 'images';
  if (kind === 'gifs') return 'gifs';
  return 'videos';
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  isOpen,
  onClose,
  savedItems,
  userPosts,
  currentUser,
  onUpdateUser,
  onUpdatePostTitle,
  onUpdatePostVisibility,
  onOpenAuth,
  onOpenFeedItem,
  selectedCreator,
  allFeedItems = [],
  onOpenChatWithCreator,
  currentLang = 'fr',
  isGuest = false,
  followingList,
  onToggleFollow,
  subscriptionState,
  onOpenSubscriptions,
  onEditPost,
  onDeletePost,
  onPurgePosts,
  bannedUsernames = [],
  onBanUser,
  onUnbanUser,
  onQuotaStateSync,
  onPostRestored,
  onLogout,
  onSelectLang,
  langMode = 'auto',
  autoLocationInfo,
  onEnableAutoLang,
  onEnableDeviceLang,
  saveDataMode = false,
  onToggleSaveData,
  isMuted = false,
  onToggleMute,
  autoAdvanceMedia = true,
  onToggleAutoAdvanceMedia,
  offlineFavoritesEnabled,
  onToggleOfflineFavorites,
  hiddenContentTypes = [],
  onToggleHiddenContentType,
  onRestoreHiddenTypes,
  onPreferencesChanged,
  repostedItems,
  onOpenCreatorProfile,
  onToggleRepost,
  onRunSearchFromHistory,
  stripeConfigured,
  onStripeCheckoutTip,
}) => {
  const [confirmDeletePostId, setConfirmDeletePostId] = useState<string | null>(null);
  const [confirmPurgeFeed, setConfirmPurgeFeed] = useState<boolean>(false);
  const [confirmBanCreator, setConfirmBanCreator] = useState<boolean>(false);
  const [banInputUsername, setBanInputUsername] = useState<string>('');
  const [banInputReason, setBanInputReason] = useState<string>('');
  const [ownerBannedList, setOwnerBannedList] = useState<Array<{ username: string; reason?: string; bannedAt?: string }>>([]);
  const [ownerReports, setOwnerReports] = useState<SafetyReportItem[]>([]);
  const [loadingReports, setLoadingReports] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'posts' | 'reposts' | 'favorites' | 'following'>('posts');
  const [postFilter, setPostFilter] = useState<PostFilterKind>('all');
  const [friendReqSent, setFriendReqSent] = useState<boolean>(false);
  const [isPrivacyOpen, setIsPrivacyOpen] = useState<boolean>(false);

  // Title-only editing state for published items
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editingTitleValue, setEditingTitleValue] = useState<string>('');
  const [savingPostId, setSavingPostId] = useState<string | null>(null);
  const [profileFeedback, setProfileFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Published content watch + D3.js weekly statistics inspector state
  const [selectedStatsPost, setSelectedStatsPost] = useState<MediaItem | null>(null);
  const statsPanelRef = useRef<HTMLDivElement | null>(null);
  const statsVideoRef = useRef<HTMLVideoElement | null>(null);
  const lastStatsWatchTickRef = useRef<number>(0);
  const wasModalOpenRef = useRef<boolean>(false);
  const lastModalAccountKeyRef = useRef<string>('');

  // Inline Profile Editing & Settings state (own account)
  const [isEditingProfile, setIsEditingProfile] = useState<boolean>(false);
  const [isEditingBanner, setIsEditingBanner] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [followSystemDark, setFollowSystemDark] = useState<boolean>(() => getFollowSystemDarkMode());
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => getSystemPrefersDark());
  const [selectedTheme, setSelectedTheme] = useState<ThemeId>(() => resolveEffectiveTheme().theme);

  useEffect(() => {
    const syncSystemThemeState = () => {
      const eff = resolveEffectiveTheme();
      setFollowSystemDark(eff.followSystemDark);
      setSystemPrefersDark(eff.systemPrefersDark);
      setSelectedTheme(eff.theme);
    };
    window.addEventListener('multiscroll_system_theme_changed', syncSystemThemeState);
    return () => {
      window.removeEventListener('multiscroll_system_theme_changed', syncSystemThemeState);
    };
  }, []);
  const [draftName, setDraftName] = useState<string>(currentUser.name || '');
  const [draftBio, setDraftBio] = useState<string>(currentUser.bio === 'MultiScroll · Google' ? '' : (currentUser.bio || ''));
  const [draftSignature, setDraftSignature] = useState<string>(currentUser.signature || '');
  const [draftSignatureStyle, setDraftSignatureStyle] = useState<SignatureStyleId>(
    currentUser.signatureStyle || 'neon_amber'
  );
  const [draftSignatureAccent, setDraftSignatureAccent] = useState<string>(
    currentUser.signatureAccent || '#f59e0b'
  );
  const [draftGender, setDraftGender] = useState<AccountGender>(normalizeGender(currentUser.gender) || 'unspecified');
  const [draftAvatar, setDraftAvatar] = useState<string>(sanitizeAvatar(currentUser.avatar, currentUser.provider));
  const [draftBannerUrl, setDraftBannerUrl] = useState<string>(
    sanitizeBannerUrl(currentUser.bannerUrl) || DEFAULT_BANNER_ID
  );
  const [isUploadingBanner, setIsUploadingBanner] = useState<boolean>(false);
  const [isSavingProfile, setIsSavingProfile] = useState<boolean>(false);
  const bannerFileInputRef = useRef<HTMLInputElement | null>(null);
  const creatorTipSectionRef = useRef<HTMLDivElement | null>(null);
  const settingsDrawerRef = useRef<HTMLDivElement | null>(null);

  // Personalization, Algorithm Keywords & App Settings state
  const [personalizationEnabled, setPersonalizationEnabled] = useState<boolean>(() =>
    storage.isPersonalizationEnabled()
  );
  const [preferredKeywords, setPreferredKeywords] = useState<string[]>(() =>
    storage.getPreferredKeywords()
  );
  const [blockedKeywords, setBlockedKeywords] = useState<string[]>(() =>
    storage.getBlockedKeywords()
  );
  const [prefKwInput, setPrefKwInput] = useState<string>('');
  const [blockedKwInput, setBlockedKwInput] = useState<string>('');
  const [appSettings, setAppSettings] = useState<UserAppSettings>(() =>
    storage.getAppSettings()
  );
  const effectiveOfflineFavEnabled =
    typeof offlineFavoritesEnabled === 'boolean'
      ? offlineFavoritesEnabled
      : Boolean(appSettings.offlineFavoritesEnabled);
  const [offlineCachedIds, setOfflineCachedIds] = useState<Set<string>>(() => new Set());
  const [offlineCacheBytes, setOfflineCacheBytes] = useState<number>(0);
  const [offlineSyncing, setOfflineSyncing] = useState<boolean>(false);
  const [offlineSyncProgress, setOfflineSyncProgress] = useState<{ done: number; total: number } | null>(null);
  const [offlinePreviewItem, setOfflinePreviewItem] = useState<{
    item: MediaItem;
    videoUrl: string;
    posterUrl: string | null;
  } | null>(null);
  const offlinePreviewRef = useRef<HTMLDivElement | null>(null);
  const [interestRevision, setInterestRevision] = useState<number>(0);
  const [historyRevision, setHistoryRevision] = useState<number>(0);
  const [settingsHistoryTab, setSettingsHistoryTab] = useState<'watch' | 'searches' | 'interactions'>('watch');
  const { recentSearches, removeSearch, clearSearches } = useRecentSearches();

  // Universal Email Verification, Outbox & Support state (available for all users globally)
  const [emailVerifyCodeInput, setEmailVerifyCodeInput] = useState<string>('');
  const [sendingVerifyCode, setSendingVerifyCode] = useState<boolean>(false);
  const [verifyingCode, setVerifyingCode] = useState<boolean>(false);
  const [emailVerifyFeedback, setEmailVerifyFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
    previewUrl?: string | null;
  } | null>(null);
  const [emailVerifiedState, setEmailVerifiedState] = useState<boolean>(() =>
    Boolean(auth.currentUser?.emailVerified)
  );
  const [outboxEmails, setOutboxEmails] = useState<
    Array<{
      id: string;
      toEmail: string;
      subject: string;
      category: string;
      deliveryMode: string;
      previewUrl: string | null;
      sentAt: string;
    }>
  >([]);
  const [outboxEmailMode, setOutboxEmailMode] = useState<string>('preview');
  const [loadingOutbox, setLoadingOutbox] = useState<boolean>(false);
  const [supportEmailInput, setSupportEmailInput] = useState<string>(() => currentUser.email || '');
  const [supportSubject, setSupportSubject] = useState<string>('');
  const [supportMessage, setSupportMessage] = useState<string>('');
  const [sendingSupport, setSendingSupport] = useState<boolean>(false);
  const [supportFeedback, setSupportFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
    previewUrl?: string | null;
  } | null>(null);

  const loadPersonalOutbox = async () => {
    if (isGuest) return;
    setLoadingOutbox(true);
    try {
      const res = await authFetch('/api/emails/outbox', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (json?.success) {
          setOutboxEmails(Array.isArray(json.emails) ? json.emails : []);
          if (json.mode) setOutboxEmailMode(String(json.mode));
        }
      }
    } catch {
      // ignore offline
    } finally {
      setLoadingOutbox(false);
    }
  };

  useEffect(() => {
    if (currentUser.email && !supportEmailInput) {
      setSupportEmailInput(currentUser.email);
    }
    setEmailVerifiedState(Boolean(auth.currentUser?.emailVerified));
  }, [currentUser.email, currentUser.firebaseUid]);

  useEffect(() => {
    if (isOpen && isSettingsOpen && !isGuest) {
      loadPersonalOutbox();
    }
  }, [isOpen, isSettingsOpen, isGuest]);

  // Real-time AI models connectivity & availability diagnostics in Settings
  const [aiDiagReport, setAiDiagReport] = useState<{
    checkedAt: string;
    mode: 'live_checked' | 'status_snapshot';
    totalCount: number;
    activeCount: number;
    maintenanceCount: number;
    liveApiCount: number;
    studioEngineCount: number;
    errorCount: number;
    items: Array<{
      id: string;
      name: string;
      role: string;
      category: '6ai' | 'core';
      color: string;
      backend: string;
      model: string;
      status: 'live_api' | 'studio_engine' | 'error';
      availability: 'active' | 'maintenance';
      statusLabel: 'Actif' | 'Maintenance';
      latencyMs: number;
      detail: string;
    }>;
  } | null>(null);
  const [aiDiagLoading, setAiDiagLoading] = useState<boolean>(false);
  const [aiDiagTestingAll, setAiDiagTestingAll] = useState<boolean>(false);
  const [aiDiagTestingModelId, setAiDiagTestingModelId] = useState<string | null>(null);
  const [aiDiagFilter, setAiDiagFilter] = useState<'all' | '6ai' | 'maintenance'>('all');
  const [aiDiagError, setAiDiagError] = useState<string | null>(null);

  const fetchSettingsAiDiagnostics = async (runLive: boolean, singleModelId?: string) => {
    setAiDiagError(null);
    if (singleModelId) {
      setAiDiagTestingModelId(singleModelId);
    } else if (runLive) {
      setAiDiagTestingAll(true);
      if (!aiDiagReport) setAiDiagLoading(true);
    } else if (!aiDiagReport) {
      setAiDiagLoading(true);
    }

    try {
      const res = runLive
        ? await fetch('/api/ai/health-check', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(singleModelId ? { modelId: singleModelId } : {}),
            cache: 'no-store',
          })
        : await fetch(
            singleModelId
              ? `/api/ai/status?modelId=${encodeURIComponent(singleModelId)}`
              : '/api/ai/status',
            { cache: 'no-store' }
          );

      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success || !Array.isArray(json.items)) {
        setAiDiagError(translate(currentLang, 'settingsAiDiagEmptyError'));
        return;
      }

      if (singleModelId) {
        const refreshedItem = json.items[0];
        if (refreshedItem) {
          setAiDiagReport((prev) => {
            if (!prev) return json;
            const updatedItems = prev.items.map((item) =>
              item.id === refreshedItem.id ? refreshedItem : item
            );
            const activeCount = updatedItems.filter(
              (item) => item.availability !== 'maintenance' && item.status !== 'error'
            ).length;
            const maintenanceCount = updatedItems.length - activeCount;
            const liveApiCount = updatedItems.filter((item) => item.status === 'live_api').length;
            const studioEngineCount = updatedItems.filter(
              (item) => item.status === 'studio_engine'
            ).length;
            const errorCount = updatedItems.filter((item) => item.status === 'error').length;
            return {
              ...prev,
              checkedAt: json.checkedAt || new Date().toISOString(),
              mode: json.mode || prev.mode,
              totalCount: updatedItems.length,
              activeCount,
              maintenanceCount,
              liveApiCount,
              studioEngineCount,
              errorCount,
              items: updatedItems,
            };
          });
        }
        sound.playSFX(refreshedItem?.availability === 'maintenance' ? 'coin' : 'levelup');
      } else {
        setAiDiagReport(json);
        if (runLive) {
          const maint = Number(json.maintenanceCount ?? json.errorCount ?? 0);
          sound.playSFX(maint > 0 ? 'coin' : 'levelup');
        }
      }
    } catch {
      setAiDiagError(translate(currentLang, 'settingsAiDiagEmptyError'));
      if (runLive) sound.playSFX('laser');
    } finally {
      setAiDiagLoading(false);
      setAiDiagTestingAll(false);
      setAiDiagTestingModelId(null);
    }
  };

  useEffect(() => {
    if (isOpen && isSettingsOpen) {
      void fetchSettingsAiDiagnostics(true);
    }
  }, [isOpen, isSettingsOpen]);
  const [profileViewMode, setProfileViewMode] = useState<'grid' | 'list'>(() => {
    try {
      return localStorage.getItem('multiscroll_profile_view_mode_v1') === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });
  const handleToggleProfileViewMode = (nextMode: 'grid' | 'list') => {
    sound.playUiSound('tab');
    setProfileViewMode(nextMode);
    try {
      localStorage.setItem('multiscroll_profile_view_mode_v1', nextMode);
    } catch {
      // ignore storage errors
    }
  };
  const showInlineAlgoAndInfraCards: boolean = false;
  const [infraStatus, setInfraStatus] = useState<{
    infra?: {
      clusterId?: string;
      healthyNodes?: number;
      totalNodes?: number;
      activeConnections?: number;
      hotCacheEntries?: number;
      cdnCacheEntries?: number;
      uptimeSeconds?: number;
      nodes?: Array<{ id: string; region: string; status: string; loadPercent: number }>;
      scalableClusterNodes?: Array<{ nodeId: string; region: string; role: string; status: string; loadFactor: number }>;
    };
    storage?: {
      totalBytes?: number;
      uploadsMb?: number;
      uploadsCount?: number;
      backupsCount?: number;
      backupCount?: number;
    };
    storiesActive?: number;
    postsStored?: number;
  } | null>(null);
  const [backupsList, setBackupsList] = useState<Array<{ id: string; createdAt: string; sizeBytes?: number; filesCount?: number }>>([]);
  const [runningBackup, setRunningBackup] = useState<boolean>(false);
  const [restoringBackupId, setRestoringBackupId] = useState<string | null>(null);
  const [prodReadiness, setProdReadiness] = useState<{
    stripeLive: boolean;
    stripeWebhook: boolean;
    stripeConnectReady?: boolean;
    smtpLive: boolean;
    webPushVapid: boolean;
    webPushSubscribers: number;
    webrtcTurnRelay: boolean;
    firebaseConfigured: boolean;
    storageCdnReady: boolean;
    storageRulesReady?: boolean;
    postgresCloudSql?: boolean;
    errorTelemetryReady?: boolean;
    recentErrorCount?: number;
    mobilePackagingReady?: boolean;
    configuredAiProviders: number;
  } | null>(null);
  const [showErrorsPanel, setShowErrorsPanel] = useState<boolean>(false);
  const [loadingErrors, setLoadingErrors] = useState<boolean>(false);
  const [recentErrors, setRecentErrors] = useState<Array<{
    id: string;
    source: string;
    level: string;
    message: string;
    route?: string | null;
    createdAt: string;
  }>>([]);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState<boolean>(false);
  const [deletingAccount, setDeletingAccount] = useState<boolean>(false);

  // Creator Level & Parrainage state
  const [engagementData, setEngagementData] = useState<{
    streakCount?: number;
    creatorLevel: { key: string; label: string; minXp: number; nextXp: number | null; nextLabel: string | null };
    xp: number;
    referralCode: string;
    referredCount: number;
    referralBonusCreations: number;
    claimedByCode: string | null;
  } | null>(null);
  const [referralInputCode, setReferralInputCode] = useState<string>('');
  const [claimingReferral, setClaimingReferral] = useState<boolean>(false);
  const [copiedReferral, setCopiedReferral] = useState<boolean>(false);

  // Owner Quarantined Posts Queue
  const [quarantinedPosts, setQuarantinedPosts] = useState<MediaItem[]>([]);

  // Creator Tip modal when viewing another creator
  const [isCreatorTipOpen, setIsCreatorTipOpen] = useState<boolean>(false);
  const [creatorTipEur, setCreatorTipEur] = useState<number>(2);
  const [creatorTipMsg, setCreatorTipMsg] = useState<string>('');
  const [tipGeoCurrency, setTipGeoCurrency] = useState<SupportedCurrencyCode>(
    () => detectLocalCurrencyClient().currency
  );
  const [tipCountryCode, setTipCountryCode] = useState<string>(
    () => detectLocalCurrencyClient().countryCode
  );
  const [creatorWalletStats, setCreatorWalletStats] = useState<CreatorWalletEscrowSummary | null>(null);

  const effectiveFollowing = followingList ?? storage.getFollowing();
  const isViewingOtherCreator = Boolean(
    selectedCreator &&
      selectedCreator.username.toLowerCase() !== currentUser.username.toLowerCase() &&
      !(currentUser.firebaseUid && selectedCreator.authorUid === currentUser.firebaseUid) &&
      !(currentUser.id && selectedCreator.authorId === currentUser.id)
  );

  const targetFollowNorm = selectedCreator?.username
    ? selectedCreator.username.trim().toLowerCase().replace(/^@+/, '')
    : '';
  const isCreatorFollowed =
    isViewingOtherCreator && targetFollowNorm
      ? effectiveFollowing.some(
          (u) => String(u || '').trim().toLowerCase().replace(/^@+/, '') === targetFollowNorm
        )
      : false;

  const [followState, setFollowState] = useState<boolean>(isCreatorFollowed);

  useEffect(() => {
    setFollowState(isCreatorFollowed);
  }, [isCreatorFollowed, isOpen, selectedCreator]);

  useEffect(() => {
    const accountKey = `${currentUser.firebaseUid || currentUser.id}:${currentUser.username}:${currentUser.provider}`;
    if (!isOpen) {
      wasModalOpenRef.current = false;
      setSelectedStatsPost(null);
      return;
    }
    const justOpened = !wasModalOpenRef.current;
    const accountChanged = lastModalAccountKeyRef.current !== accountKey;
    wasModalOpenRef.current = true;
    lastModalAccountKeyRef.current = accountKey;

    if (!justOpened && !accountChanged) {
      return;
    }

    setEditingPostId(null);
    setEditingTitleValue('');
    setConfirmDeletePostId(null);
    setIsEditingProfile(false);
    setIsEditingBanner(false);
    setIsSettingsOpen(false);
    const eff = resolveEffectiveTheme();
    setSelectedTheme(eff.theme);
    setFollowSystemDark(eff.followSystemDark);
    setSystemPrefersDark(eff.systemPrefersDark);
    setIsUploadingBanner(false);
    setProfileFeedback(null);
    setDraftName(currentUser.name || '');
    setDraftBio(currentUser.bio === 'MultiScroll · Google' ? '' : (currentUser.bio || ''));
    setDraftSignature(currentUser.signature || '');
    setDraftSignatureStyle(currentUser.signatureStyle || 'neon_amber');
    setDraftSignatureAccent(currentUser.signatureAccent || '#f59e0b');
    setDraftGender(normalizeGender(currentUser.gender) || 'unspecified');
    setDraftAvatar(sanitizeAvatar(currentUser.avatar, currentUser.provider));
    setDraftBannerUrl(sanitizeBannerUrl(currentUser.bannerUrl) || DEFAULT_BANNER_ID);
    setPersonalizationEnabled(storage.isPersonalizationEnabled());
    setPreferredKeywords(storage.getPreferredKeywords());
    setBlockedKeywords(storage.getBlockedKeywords());
    setAppSettings(storage.getAppSettings());
    setPrefKwInput('');
    setBlockedKwInput('');
    setInterestRevision((r) => r + 1);
  }, [isOpen, currentUser]);

  useEffect(() => {
    if (activeTab !== 'posts' && !isViewingOtherCreator) {
      setSelectedStatsPost(null);
    }
    if (activeTab !== 'favorites' || isViewingOtherCreator) {
      setOfflinePreviewItem(null);
    }
  }, [activeTab, isViewingOtherCreator]);

  const refreshOfflineFavStats = async () => {
    const stats = await offlineFavoritesDb.getStats();
    setOfflineCachedIds(new Set(stats.postIds));
    setOfflineCacheBytes(stats.totalBytes);
  };

  const loadCreatorWalletStats = async () => {
    if (isGuest || !currentUser.username || isOwnerAccount(currentUser)) return;
    try {
      const qs = new URLSearchParams({
        username: currentUser.username,
        ...(currentUser.email ? { email: currentUser.email } : {}),
      });
      const res = await authFetch(`/api/wallet/summary?${qs.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (json?.success) {
          setCreatorWalletStats({
            receivedTotalEur: Number(json.receivedTotalEur || 0),
            tipDonationsCount: Number(json.tipDonationsCount || 0),
            withdrawnCreatorEur: Number(json.withdrawnCreatorEur || 0),
            availableCreatorBalanceEur: Number(json.availableCreatorBalanceEur || 0),
            pendingActivationEur: Number(json.pendingActivationEur ?? json.availableCreatorBalanceEur ?? 0),
            cardActivated: Boolean(json.cardActivated),
            payoutConfig: json.payoutConfig || null,
            fundedBySupportersOnly: Boolean(json.fundedBySupportersOnly ?? true),
            sentTotalEur: Number(json.sentTotalEur || 0),
          });
        }
      }
    } catch {
      // ignore offline
    }
  };

  useEffect(() => {
    if (!isOpen || isViewingOtherCreator) return;
    void refreshOfflineFavStats();
    void loadCreatorWalletStats();
    const onOfflineFavUpdated = () => {
      void refreshOfflineFavStats();
    };
    window.addEventListener('multiscroll_offline_favorites_updated', onOfflineFavUpdated);
    return () => {
      window.removeEventListener('multiscroll_offline_favorites_updated', onOfflineFavUpdated);
    };
  }, [isOpen, isViewingOtherCreator, isGuest, currentUser.firebaseUid, currentUser.username, currentUser.id]);

  const handleSyncOfflineFavorites = async (itemsToSync: MediaItem[] = savedItems) => {
    if (!offlineFavoritesDb.isSupported()) {
      setProfileFeedback({
        type: 'error',
        text: translate(currentLang, 'offlineFavUnsupported'),
      });
      return;
    }
    const videoFavs = itemsToSync.filter((it) => isVideoFavoriteItem(it));
    if (videoFavs.length === 0) {
      await refreshOfflineFavStats();
      return;
    }
    setOfflineSyncing(true);
    setOfflineSyncProgress({ done: 0, total: videoFavs.length });
    try {
      const res = await offlineFavoritesDb.syncFavorites(videoFavs, {
        removeUnbookmarked: false,
        onProgress: (done, total) => setOfflineSyncProgress({ done, total }),
      });
      await refreshOfflineFavStats();
      sound.playSFX('coin');
      setProfileFeedback({
        type: 'success',
        text: translateVars(currentLang, 'offlineFavSyncedToast', { n: res.synced }),
      });
    } finally {
      setOfflineSyncing(false);
      setOfflineSyncProgress(null);
    }
  };

  const handleToggleOfflineFavoritesSetting = async () => {
    if (!offlineFavoritesDb.isSupported()) {
      setProfileFeedback({
        type: 'error',
        text: translate(currentLang, 'offlineFavUnsupported'),
      });
      return;
    }
    const nextEnabled = !effectiveOfflineFavEnabled;
    const updated = storage.saveAppSettings({ offlineFavoritesEnabled: nextEnabled });
    setAppSettings(updated);
    if (onToggleOfflineFavorites) {
      onToggleOfflineFavorites(nextEnabled);
    } else {
      syncPreferencesToServer({ appSettings: updated });
    }
    sound.playSFX(nextEnabled ? 'coin' : 'laser');
    if (nextEnabled) {
      await handleSyncOfflineFavorites(savedItems);
    } else {
      await refreshOfflineFavStats();
    }
  };

  const handleClearOfflineFavoritesCache = async () => {
    await offlineFavoritesDb.clearAll();
    setOfflinePreviewItem(null);
    await refreshOfflineFavStats();
    sound.playSFX('laser');
    setProfileFeedback({
      type: 'success',
      text: translate(currentLang, 'offlineFavClearedToast'),
    });
  };

  const handleOpenOfflineFavoritePlayer = async (item: MediaItem): Promise<boolean> => {
    const cached = await offlineFavoritesDb.getCachedMediaUrls(item.id);
    const resolvedVideoUrl =
      cached.videoUrl || (typeof navigator !== 'undefined' && navigator.onLine !== false ? item.mediaUrl : '');
    if (!resolvedVideoUrl) return false;
    sound.playSFX('coin');
    setSelectedStatsPost(null);
    setOfflinePreviewItem({
      item,
      videoUrl: resolvedVideoUrl,
      posterUrl: cached.posterUrl || item.posterUrl || null,
    });
    window.setTimeout(() => {
      offlinePreviewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
    return true;
  };

  useEffect(() => {
    if (!selectedStatsPost) return;
    const latest = [...userPosts, ...allFeedItems].find((p) => p.id === selectedStatsPost.id);
    if (latest && latest !== selectedStatsPost) {
      setSelectedStatsPost(latest);
    }
  }, [userPosts, allFeedItems, selectedStatsPost]);

  // Live watch-time heartbeat when inspecting/watching a published video inside ProfileModal
  // Uses recordDailyWatchMs so only the D3 chart updates locally without re-ranking/re-rendering the feed
  useEffect(() => {
    if (!isOpen || !selectedStatsPost) return;
    lastStatsWatchTickRef.current = performance.now();

    const flushWatchDelta = () => {
      const now = performance.now();
      const deltaMs = now - lastStatsWatchTickRef.current;
      lastStatsWatchTickRef.current = now;
      if (deltaMs < 200) return;

      const videoEl = statsVideoRef.current;
      if (selectedStatsPost.type === 'video' && videoEl && (videoEl.paused || videoEl.ended)) {
        return;
      }
      storage.recordDailyWatchMs(selectedStatsPost.id, deltaMs);
    };

    const timer = window.setInterval(flushWatchDelta, 1500);

    return () => {
      window.clearInterval(timer);
      flushWatchDelta();
    };
  }, [isOpen, selectedStatsPost?.id]);

  const handleInspectPostStats = (item: MediaItem) => {
    sound.playSFX('coin');
    setOfflinePreviewItem(null);
    setSelectedStatsPost(item);
    lastStatsWatchTickRef.current = performance.now();
    window.setTimeout(() => {
      statsPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
  };

  const isOwnerAdmin = !isGuest && isOwnerAccount(currentUser);

  const syncPreferencesToServer = (patch: Record<string, unknown>) => {
    if (isGuest || (!currentUser.firebaseUid && !currentUser.username)) return;
    authFetch('/api/users/preferences', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        uid: currentUser.firebaseUid || currentUser.id,
        username: currentUser.username,
        ...patch,
      }),
    }).catch(() => {});
  };

  const handleAddPreferredKeywords = (rawInput?: string) => {
    const raw = (rawInput ?? prefKwInput).trim();
    if (!raw) return;
    const parts = raw
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);
    if (parts.length === 0) {
      setProfileFeedback({ type: 'error', text: translate(currentLang, 'errShortTopic') });
      return;
    }
    let nextPref = storage.getPreferredKeywords();
    for (const part of parts) {
      nextPref = storage.addPreferredKeyword(part);
    }
    const nextBlocked = storage.getBlockedKeywords();
    setPreferredKeywords(nextPref);
    setBlockedKeywords(nextBlocked);
    if (rawInput === undefined) setPrefKwInput('');
    setInterestRevision((r) => r + 1);
    onPreferencesChanged?.();
    sound.playSFX('coin');
    syncPreferencesToServer({ preferredKeywords: nextPref, blockedKeywords: nextBlocked });
  };

  const handleRemovePreferredKeyword = (kw: string) => {
    const nextPref = storage.removePreferredKeyword(kw);
    setPreferredKeywords(nextPref);
    setInterestRevision((r) => r + 1);
    onPreferencesChanged?.();
    sound.playSFX('laser');
    syncPreferencesToServer({ preferredKeywords: nextPref });
  };

  const handleAddBlockedKeywords = (rawInput?: string) => {
    const raw = (rawInput ?? blockedKwInput).trim();
    if (!raw) return;
    const parts = raw
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);
    if (parts.length === 0) {
      setProfileFeedback({ type: 'error', text: translate(currentLang, 'errShortBlockedKw') });
      return;
    }
    let nextBlocked = storage.getBlockedKeywords();
    for (const part of parts) {
      nextBlocked = storage.addBlockedKeyword(part);
    }
    const nextPref = storage.getPreferredKeywords();
    setBlockedKeywords(nextBlocked);
    setPreferredKeywords(nextPref);
    if (rawInput === undefined) setBlockedKwInput('');
    setInterestRevision((r) => r + 1);
    onPreferencesChanged?.();
    sound.playSFX('laser');
    syncPreferencesToServer({ preferredKeywords: nextPref, blockedKeywords: nextBlocked });
  };

  const handleRemoveBlockedKeyword = (kw: string) => {
    const nextBlocked = storage.removeBlockedKeyword(kw);
    setBlockedKeywords(nextBlocked);
    setInterestRevision((r) => r + 1);
    onPreferencesChanged?.();
    sound.playSFX('coin');
    syncPreferencesToServer({ blockedKeywords: nextBlocked });
  };

  const loadInfraAndBackups = async () => {
    try {
      const resp = await fetch('/api/infra/status');
      if (resp.ok) {
        const data = await resp.json();
        setInfraStatus(data);
      }
      if (isOwnerAdmin) {
        const token = await getFirebaseIdToken();
        const [bRes, rRes] = await Promise.all([
          fetch('/api/admin/backups', {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          }).catch(() => null),
          fetch('/api/admin/production-readiness', {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          }).catch(() => null),
        ]);
        if (bRes && bRes.ok) {
          const bJson = await bRes.json();
          setBackupsList(Array.isArray(bJson?.backups) ? bJson.backups : []);
        }
        if (rRes && rRes.ok) {
          const rJson = await rRes.json();
          if (rJson?.readiness) setProdReadiness(rJson.readiness);
        }
      }
    } catch {
      // ignore offline
    }
  };

  const loadOwnerErrors = async () => {
    if (!isOwnerAdmin) return;
    setLoadingErrors(true);
    try {
      const token = await getFirebaseIdToken();
      const res = await fetch('/api/admin/errors', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const json = await res.json().catch(() => ({}));
        setRecentErrors(Array.isArray(json?.errors) ? json.errors : []);
      }
    } catch {
      // ignore offline
    } finally {
      setLoadingErrors(false);
    }
  };

  const loadOwnerReports = async () => {
    if (!isOwnerAdmin) return;
    setLoadingReports(true);
    try {
      const token = await getFirebaseIdToken();
      const [srvReports, fsReports, bansRes, qRes] = await Promise.all([
        fetch('/api/moderation/reports', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
          .then((r) => (r.ok ? r.json() : { reports: [] }))
          .then((d) => (Array.isArray(d?.reports) ? (d.reports as SafetyReportItem[]) : []))
          .catch(() => []),
        fetchSafetyReportsAdminFromFirestore().catch(() => []),
        fetch('/api/admin/bans', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
          .then((r) => (r.ok ? r.json() : { bans: [] }))
          .then((d) => (Array.isArray(d?.bans) ? d.bans : []))
          .catch(() => []),
        fetch('/api/moderation/quarantined', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
          .then((r) => (r.ok ? r.json() : { posts: [] }))
          .then((d) => (Array.isArray(d?.posts) ? (d.posts as MediaItem[]) : []))
          .catch(() => []),
      ]);
      const byId = new Map<string, SafetyReportItem>();
      for (const rep of [...fsReports, ...srvReports]) {
        if (rep?.id) byId.set(rep.id, rep);
      }
      setOwnerReports(Array.from(byId.values()));
      setOwnerBannedList(bansRes);
      setQuarantinedPosts(qRes);
    } finally {
      setLoadingReports(false);
    }
  };

  useEffect(() => {
    if (isOpen && !isViewingOtherCreator) {
      loadInfraAndBackups();
      if (!isGuest && currentUser.username) {
        const userKey = currentUser.firebaseUid || currentUser.username;
        getFirebaseIdToken()
          .catch(() => null)
          .then((token) =>
            fetch('/api/engagement/checkin', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                ...(currentUser.firebaseUid ? { 'x-user-uid': currentUser.firebaseUid } : {}),
                ...(currentUser.username ? { 'x-username': currentUser.username } : {}),
              },
              body: JSON.stringify({
                uid: currentUser.firebaseUid || '',
                userKey,
                username: currentUser.username,
              }),
            })
          )
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.summary) {
              setEngagementData(d.summary);
            }
            if (d?.quotaState && onQuotaStateSync) {
              onQuotaStateSync(d.quotaState);
            }
          })
          .catch(() => {});
      }
    }
    if (isOpen && isOwnerAdmin && !isViewingOtherCreator) {
      loadOwnerReports();
    }
    if (isOpen) {
      fetchGeoCurrency()
        .then((geo) => {
          setTipGeoCurrency(geo.currency);
          setTipCountryCode(geo.countryCode);
        })
        .catch(() => {});
    }
  }, [isOpen, isOwnerAdmin, isViewingOtherCreator, isGuest, currentUser.username, currentUser.firebaseUid, currentUser.id]);

  const handleResolveOwnerReport = async (
    rep: SafetyReportItem,
    action: 'dismissed' | 'resolved',
    deleteTargetPost = false
  ) => {
    try {
      const token = await getFirebaseIdToken();
      await fetch(`/api/moderation/reports/${encodeURIComponent(rep.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ status: action, deleteTargetPost }),
      }).catch(() => {});
      await resolveSafetyReportAdminFromFirestore(rep.id, action).catch(() => {});
      if (deleteTargetPost && rep.targetType === 'post') {
        await onDeletePost?.(rep.targetId);
      }
      setOwnerReports((prev) =>
        prev.map((r) => (r.id === rep.id ? { ...r, status: action } : r))
      );
      setProfileFeedback({
        type: 'success',
        text: deleteTargetPost
          ? translate(currentLang, 'reportResolvedDeletedToast')
          : translate(currentLang, 'reportResolvedToast'),
      });
    } catch {
      setProfileFeedback({
        type: 'error',
        text: translate(currentLang, 'errResolveReport'),
      });
    }
  };

  useEffect(() => {
    if (!profileFeedback) return;
    const t = setTimeout(() => setProfileFeedback(null), 4200);
    return () => clearTimeout(t);
  }, [profileFeedback]);

  if (!isOpen) return null;

  const creatorPosts = isViewingOtherCreator
    ? allFeedItems.filter(
        (item) => item.author?.username?.toLowerCase() === selectedCreator!.username.toLowerCase()
      )
    : userPosts;

  const displayedPosts = isViewingOtherCreator ? creatorPosts : userPosts;
  const totalLikesCount = displayedPosts.reduce((sum, item) => sum + (item.likes || 0), 0);
  const totalViewsCount = displayedPosts.reduce((sum, item) => sum + (typeof item.views === 'number' ? item.views : 1), 0);

  const effectiveRepostedItems = repostedItems ?? storage.getRepostedItems(allFeedItems);

  const rawList = isViewingOtherCreator
    ? creatorPosts
    : activeTab === 'posts'
    ? userPosts
    : activeTab === 'reposts'
    ? effectiveRepostedItems
    : savedItems;

  const currentDisplayList =
    activeTab === 'posts' || isViewingOtherCreator
      ? postFilter === 'all'
        ? rawList
        : rawList.filter((item) => classifyPostKind(item) === postFilter)
      : rawList;

  const cooldownStatus = getDisplayNameCooldownStatus(currentUser.displayNameUpdatedAt);
  const activeGender = isViewingOtherCreator ? selectedCreator?.gender : currentUser.gender;
  const genderMeta = getGenderCopyMeta(activeGender);

  const handleToggleCreatorFollow = () => {
    if (!selectedCreator) return;
    if (isGuest) {
      onClose();
      onOpenAuth();
      return;
    }
    sound.playSFX('laser');
    if (onToggleFollow) {
      onToggleFollow(selectedCreator.username);
      setFollowState((prev) => !prev);
    } else {
      const newState = storage.toggleFollow(selectedCreator.username);
      setFollowState(newState);
    }
  };

  const handleUnfollowFromTab = (username: string) => {
    if (isGuest) {
      onClose();
      onOpenAuth();
      return;
    }
    sound.playSFX('laser');
    if (onToggleFollow) {
      onToggleFollow(username);
    } else {
      storage.toggleFollow(username);
    }
  };

  const handleSendFriendRequest = async () => {
    if (!selectedCreator) return;
    if (isGuest) {
      onClose();
      onOpenAuth();
      return;
    }
    sound.playSFX('levelup');
    const reqResult = friendsService.sendFriendRequest(
      selectedCreator.username,
      selectedCreator.name,
      selectedCreator.avatar,
      selectedCreator.gender,
      selectedCreator.bio
    );
    if (currentUser.isLoggedIn && currentUser.provider !== 'guest' && currentUser.username) {
      try {
        const srvRes = await authFetch('/api/friends/request', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fromUsername: currentUser.username,
            toUsername: selectedCreator.username,
          }),
        });
        const srvData = await srvRes.json().catch(() => null);
        if (srvRes.ok && srvData?.status === 'accepted') {
          friendsService.acceptFriendRequest(reqResult.friend.id);
        }
      } catch {
        // offline fallback handled in friendsService
      }
    }
    setFriendReqSent(true);
    setTimeout(() => setFriendReqSent(false), 3000);
  };

  const handleMessageCreator = () => {
    if (isGuest) {
      onClose();
      onOpenAuth();
      return;
    }
    if (onOpenChatWithCreator && selectedCreator) {
      onOpenChatWithCreator(selectedCreator.username);
      onClose();
    }
  };

  const persistBannerChange = async (nextBannerValue: string) => {
    if (isGuest) return;
    const safeBanner = sanitizeBannerUrl(nextBannerValue) || DEFAULT_BANNER_ID;
    setIsSavingProfile(true);
    setProfileFeedback(null);

    if (currentUser.handleLocked) {
      try {
        const resp = await authFetch('/api/users/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uid: currentUser.firebaseUid || currentUser.id,
            id: currentUser.id,
            name: currentUser.name,
            username: currentUser.username,
            avatar: sanitizeAvatar(currentUser.avatar, currentUser.provider),
            bannerUrl: safeBanner,
            bio: currentUser.bio === 'MultiScroll · Google' ? '' : (currentUser.bio || ''),
            gender: normalizeGender(currentUser.gender) || 'unspecified',
          }),
        });
        const data = await resp.json().catch(() => null);
        if (!resp.ok || !data?.success) {
          setProfileFeedback({
            type: 'error',
            text: data?.error || translate(currentLang, 'errBannerSave'),
          });
          setIsSavingProfile(false);
          return;
        }
      } catch {
        // tolerate offline fallback
      }
    }

    const updated: UserAccount = {
      ...currentUser,
      bannerUrl: safeBanner,
    };

    try {
      await syncGoogleUserToFirestore(updated);
    } catch {
      // resilient local sync
    }

    storage.saveUserAccount(updated);
    onUpdateUser?.(updated);
    sound.playSFX('coin');
    setIsSavingProfile(false);
    setIsEditingBanner(false);
    setProfileFeedback({
      type: 'success',
      text: translate(currentLang, 'bannerUpdatedToast'),
    });
  };

  const handleBannerFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isGuest) return;

    const lowerName = file.name.toLowerCase();
    const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(lowerName);
    const isRasterImage =
      /^image\/(png|jpeg|jpg|webp)$/i.test(file.type) ||
      /\.(png|jpg|jpeg|webp)$/i.test(lowerName);

    if (isSvg || !isRasterImage) {
      sound.playSFX('laser');
      setProfileFeedback({
        type: 'error',
        text: translate(currentLang, 'errBannerFormat'),
      });
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      setProfileFeedback({
        type: 'error',
        text: translate(currentLang, 'errBannerSize'),
      });
      return;
    }

    setIsUploadingBanner(true);
    setProfileFeedback(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Read error'));
        reader.readAsDataURL(file);
      });

      const uploadResp = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: `banner_${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
          fileData: dataUrl,
          context: 'banner',
        }),
      });
      const uploadJson = await uploadResp.json().catch(() => null);
      if (!uploadResp.ok || !uploadJson?.url) {
        sound.playSFX('wasted');
        setProfileFeedback({
          type: 'error',
          text: uploadJson?.error || translate(currentLang, 'errBannerRejected'),
        });
        setIsUploadingBanner(false);
        return;
      }

      const uploadedUrl = sanitizeBannerUrl(uploadJson.url);
      if (!uploadedUrl) {
        setProfileFeedback({ type: 'error', text: translate(currentLang, 'errBannerInvalid') });
        setIsUploadingBanner(false);
        return;
      }

      setDraftBannerUrl(uploadedUrl);
      sound.playSFX('coin');
      if (!isEditingProfile) {
        await persistBannerChange(uploadedUrl);
      }
    } catch {
      setProfileFeedback({
        type: 'error',
        text: translate(currentLang, 'errBannerLoad'),
      });
    } finally {
      setIsUploadingBanner(false);
    }
  };

  const handleSaveInlineProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest) return;

    if (!currentUser.handleLocked) {
      onClose();
      onOpenAuth();
      return;
    }

    const nameCheck = validateDisplayName(draftName);
    if (!nameCheck.valid) {
      setProfileFeedback({ type: 'error', text: nameCheck.error || translate(currentLang, 'errDisplayNameInvalid') });
      return;
    }

    const nameChanged = nameCheck.clean !== (currentUser.name || '').trim();
    if (nameChanged && !cooldownStatus.allowed) {
      const dateStr = cooldownStatus.nextAllowedDate
        ? cooldownStatus.nextAllowedDate.toLocaleDateString(currentLang)
        : '';
      setProfileFeedback({
        type: 'error',
        text: translateVars(currentLang, 'errDisplayNameCooldown', {
          days: cooldownStatus.daysRemaining,
          datePart: dateStr ? `, ${dateStr}` : '',
        }),
      });
      return;
    }

    const bioMod = sanitizeInappropriateWords(draftBio.trim().slice(0, 240));
    if (bioMod.blockedDangerous) {
      setProfileFeedback({ type: 'error', text: bioMod.reason || translate(currentLang, 'errDangerousBlocked') });
      return;
    }
    const cleanBio = bioMod.sanitized;

    const sigMod = sanitizeInappropriateWords(draftSignature.trim().slice(0, 64));
    const cleanSignature = sigMod.blockedDangerous ? '' : sigMod.sanitized;

    setIsSavingProfile(true);
    setProfileFeedback(null);

    const nextDisplayNameUpdatedAt = nameChanged
      ? new Date().toISOString()
      : currentUser.displayNameUpdatedAt;
    const safeBanner = sanitizeBannerUrl(draftBannerUrl) || DEFAULT_BANNER_ID;

    // Verify & persist via backend registry first (enforces immutable handle + 14-day cooldown)
    try {
      const resp = await fetch('/api/users/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: currentUser.firebaseUid || currentUser.id,
          id: currentUser.id,
          name: nameCheck.clean,
          username: currentUser.username,
          avatar: draftAvatar || sanitizeAvatar(currentUser.avatar, currentUser.provider),
          bannerUrl: safeBanner,
          bio: cleanBio,
          gender: draftGender,
        }),
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.success) {
        setProfileFeedback({
          type: 'error',
          text: data?.error || translate(currentLang, 'errProfileUpdate'),
        });
        setIsSavingProfile(false);
        return;
      }
      await authFetch('/api/users/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: currentUser.firebaseUid || currentUser.id,
          username: currentUser.username,
          signature: cleanSignature,
          signatureStyle: draftSignatureStyle,
          signatureAccent: draftSignatureAccent,
          personalizationEnabled,
        }),
      }).catch(() => {});
    } catch {
      // Allow local/Firestore save if server unreachable
    }

    const updated: UserAccount = {
      ...currentUser,
      name: nameCheck.clean,
      username: currentUser.username, // permanent unique @handle never changes
      bio: cleanBio,
      signature: cleanSignature || undefined,
      signatureStyle: draftSignatureStyle,
      signatureAccent: draftSignatureAccent,
      personalizationEnabled,
      gender: draftGender,
      handleLocked: true,
      displayNameUpdatedAt: nextDisplayNameUpdatedAt,
      avatar: draftAvatar || sanitizeAvatar(currentUser.avatar, currentUser.provider),
      bannerUrl: safeBanner,
    };

    try {
      await syncGoogleUserToFirestore(updated);
    } catch {
      // keep local save resilient
    }

    storage.saveUserAccount(updated);
    onUpdateUser?.(updated);
    sound.playSFX('coin');
    setIsSavingProfile(false);
    setIsEditingProfile(false);
    setIsEditingBanner(false);
    setProfileFeedback({
      type: 'success',
      text: bioMod.hadChanges
        ? translate(currentLang, 'profileUpdatedFilteredToast')
        : translate(currentLang, 'profileUpdatedToast'),
    });
  };

  const handleStartEditTitle = (e: React.MouseEvent, item: MediaItem) => {
    e.stopPropagation();
    sound.playSFX('laser');
    setEditingPostId(item.id);
    setEditingTitleValue(item.title || '');
  };

  const handleSaveEditedTitle = async (e: React.SyntheticEvent, postId: string) => {
    e.preventDefault();
    e.stopPropagation();
    const targetPost = displayedPosts.find((p) => p.id === postId);
    const titleMod = sanitizeInappropriateWords(editingTitleValue);
    if (titleMod.blockedDangerous) {
      setProfileFeedback({ type: 'error', text: titleMod.reason || translate(currentLang, 'errTitleBlocked') });
      return;
    }
    const resolved = resolvePostTitle(titleMod.sanitized, currentLang, targetPost?.createdAt).slice(0, 140);
    setSavingPostId(postId);
    try {
      await onUpdatePostTitle?.(postId, resolved);
      sound.playSFX('coin');
      setEditingPostId(null);
      setEditingTitleValue('');
      setProfileFeedback({
        type: 'success',
        text: titleMod.hadChanges
          ? translate(currentLang, 'titleUpdatedFilteredToast')
          : translate(currentLang, 'titleUpdatedToast'),
      });
    } finally {
      setSavingPostId(null);
    }
  };

  const profileName = isViewingOtherCreator ? selectedCreator!.name : currentUser.name;
  const profileUsername = isViewingOtherCreator ? selectedCreator!.username : currentUser.username;
  const profileAvatar = sanitizeAvatar(
    isViewingOtherCreator ? selectedCreator!.avatar : currentUser.avatar,
    isViewingOtherCreator ? undefined : currentUser.provider
  );
  const effectiveBannerRaw = isViewingOtherCreator
    ? selectedCreator?.bannerUrl
    : (isEditingBanner || isEditingProfile ? draftBannerUrl : currentUser.bannerUrl);
  const bannerPresentation = resolveBannerPresentation(effectiveBannerRaw);
  const rawProfileBio = isViewingOtherCreator ? selectedCreator!.bio || '' : currentUser.bio || '';
  const profileBio = rawProfileBio === 'MultiScroll · Google' ? '' : rawProfileBio;

  const followersCount = storage.getFollowerCount(
    profileUsername,
    isViewingOtherCreator ? (followState ? 1 : currentUser.followersCount || 0) : (currentUser.followersCount || 0)
  );
  const liveMilestonePct = Math.min(100, Math.round((followersCount / 10000) * 100));

  const avatarChoices = Array.from(
    new Set([currentUser.avatar, ...AVATAR_PRESETS].filter(Boolean))
  ).slice(0, 6);

  const filterChips: Array<{ id: PostFilterKind; label: string }> = [
    { id: 'all', label: translate(currentLang, 'tabForYou') },
    { id: 'games', label: translate(currentLang, 'tabGames') },
    { id: 'apps', label: translate(currentLang, 'tabApps') },
    { id: 'filters', label: translate(currentLang, 'tabCamera') },
    { id: 'videos', label: translate(currentLang, 'tabVideos') },
    { id: 'images', label: translate(currentLang, 'tabImages') },
    { id: 'gifs', label: translate(currentLang, 'tabGifs') },
    { id: 'music', label: translate(currentLang, 'tabMusic') },
    { id: 'live', label: translate(currentLang, 'liveFilterChip') },
  ];

  const resolvedGenderKey = activeGender === 'male' ? 'male' : activeGender === 'female' ? 'female' : 'unspec';
  const locCreatorRole = translate(currentLang, `genderCreator_${resolvedGenderKey}`);
  const locFollowerRole = translate(currentLang, `genderFollower_${resolvedGenderKey}`);
  const locAddFriendLabel = translate(currentLang, `genderAddFriend_${resolvedGenderKey}`);
  const locShortBadge = translate(currentLang, `genderBadge_${resolvedGenderKey}`);
  const locPronoun = translate(currentLang, `genderPronoun_${resolvedGenderKey}`);
  const detectedDeviceLang = detectBrowserLanguage();
  const detectedDeviceLangLabel =
    SUPPORTED_LANGUAGES.find((l) => l.code === detectedDeviceLang)?.label || detectedDeviceLang.toUpperCase();

  const profileSigPreset = getSignaturePreset(
    isViewingOtherCreator ? selectedCreator?.signatureStyle : currentUser.signatureStyle
  );
  const profileSigText = formatUserSignature({
    signature: isViewingOtherCreator ? selectedCreator?.signature : currentUser.signature,
    username: profileUsername,
    name: profileName,
  });
  const profileSigAccent =
    (isViewingOtherCreator ? selectedCreator?.signatureAccent : currentUser.signatureAccent) ||
    profileSigPreset.accentDefault;

  const interestSnapshot = (() => {
    void interestRevision;
    const p = storage.getInterestProfile();
    const topTopics = Object.entries(p.topics || {})
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
    const topCats = Object.entries(p.categories || {})
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    return { topTopics, topCats };
  })();

  const genderChoices: Array<{ id: AccountGender; label: string; sub: string }> = [
    { id: 'male', label: translate(currentLang, 'genderMaleLabel'), sub: translate(currentLang, 'genderMaleSub') },
    { id: 'female', label: translate(currentLang, 'genderFemaleLabel'), sub: translate(currentLang, 'genderFemaleSub') },
    { id: 'unspecified', label: translate(currentLang, 'genderUnspecLabel'), sub: translate(currentLang, 'genderUnspecSub') },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-prevent-swipe="true"
      data-scrollable-modal="true"
      className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none animate-fadeIn overflow-hidden"
      onClick={onClose}
    >
      <div
        className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-950 border-0 rounded-none text-left flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Fixed Sticky Top Bar */}
        <div className="shrink-0 h-14 px-5 sm:px-7 bg-neutral-950/95 border-b border-white/10 flex items-center justify-between gap-3 z-20">
          <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-200 min-w-0">
            <span className="font-extrabold text-white truncate">{translate(currentLang, 'navProfile')}</span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span className="text-orange-300 font-semibold truncate">
              {isViewingOtherCreator
                ? locCreatorRole
                : !isGuest && currentUser.provider === 'google'
                ? `${locCreatorRole} (${locPronoun})`
                : translate(currentLang, 'guestModeLabel')}
            </span>
          </div>

          <button
            onClick={onClose}
            aria-label={translate(currentLang, 'close')}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center border border-white/15 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Unified Smooth Vertical Scrollable Profile Container */}
        <div
          className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain touch-pan-y smooth-scroll-panel pb-8"
          style={{ scrollbarWidth: 'thin', scrollbarColor: 'rgba(249,115,22,0.5) transparent' }}
        >
          {/* Customizable Cover Banner */}
          <div className="relative h-28 sm:h-36 border-b border-orange-500/20 overflow-hidden bg-neutral-900">
            {bannerPresentation.isImage && bannerPresentation.imageUrl ? (
              <>
                <img
                  src={bannerPresentation.imageUrl}
                  alt={translateVars(currentLang, 'bannerAlt', { name: profileName })}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/25 pointer-events-none" />
              </>
            ) : (
              <div className={`w-full h-full ${bannerPresentation.gradientClass}`} />
            )}

            {!isViewingOtherCreator && !isGuest && (
              <>
                <input
                  ref={bannerFileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleBannerFileSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => {
                    sound.playSFX('laser');
                    setIsEditingBanner((v) => !v);
                  }}
                  className={`absolute top-3 right-3 z-20 px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 border backdrop-blur-md shadow-lg transition-all cursor-pointer ${
                    isEditingBanner
                      ? 'bg-orange-500 text-black border-orange-300'
                      : 'bg-black/70 hover:bg-black/90 text-white border-white/25'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>{isEditingBanner ? translate(currentLang, 'closeBannerBtn') : translate(currentLang, 'changeBannerBtn')}</span>
                </button>
              </>
            )}
          </div>

          {/* Identity & Profile Details */}
          <div className="px-5 sm:px-8 pb-5 border-b border-white/10">
            <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 sm:-mt-14">
              <div className="flex items-end gap-4 min-w-0">
                <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full p-1 bg-gradient-to-tr from-orange-500 via-amber-400 to-neutral-800 shadow-2xl shrink-0">
                  <img
                    src={profileAvatar}
                    alt={profileName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full rounded-full object-cover bg-neutral-950 border-2 border-neutral-950"
                  />
                </div>
                <div className="min-w-0 pb-1">
                  {/* Nom d'affichage en haut */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h2 className="text-xl sm:text-2xl font-extrabold text-white truncate font-display">
                      {profileName}
                    </h2>
                    {(!isViewingOtherCreator ? !isGuest : selectedCreator?.verified !== false) && (
                      <ShieldCheck className="w-5 h-5 text-orange-400 shrink-0" />
                    )}
                    {(!isViewingOtherCreator ? !isGuest : true) && (
                      <span className="px-2 py-0.5 rounded-full bg-white/10 border border-white/15 text-[10px] font-bold text-orange-200">
                        {locShortBadge} · {locCreatorRole}
                      </span>
                    )}
                    {((!isViewingOtherCreator && !isGuest && subscriptionState && subscriptionState.plan !== 'free') ||
                      (isViewingOtherCreator && selectedCreator?.subscriptionPlan && selectedCreator.subscriptionPlan !== 'free')) && (
                      <span
                        title={
                          SUBSCRIPTION_PLANS[
                            isViewingOtherCreator
                              ? selectedCreator!.subscriptionPlan!
                              : subscriptionState!.plan
                          ].name
                        }
                        className="pro-badge-golden inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black tracking-wide uppercase shrink-0"
                      >
                        <Crown className="w-3.5 h-3.5 shrink-0" />
                        <span>Pro</span>
                        {(isViewingOtherCreator
                          ? selectedCreator?.subscriptionPlan === 'studio'
                          : subscriptionState?.plan === 'studio') && (
                          <span className="text-[9px] font-extrabold opacity-85">VIP</span>
                        )}
                      </span>
                    )}
                  </div>

                  {/* Identifiant unique définitif juste en dessous du nom d'affichage */}
                  <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                    <p className="text-xs sm:text-sm text-orange-300 font-mono font-semibold">
                      @{profileUsername}
                    </p>
                    {(!isViewingOtherCreator ? currentUser.handleLocked : selectedCreator?.handleLocked !== false) && (
                      <span
                        title={translate(currentLang, 'definiteIdTitle')}
                        className="inline-flex items-center gap-1 text-[10px] text-slate-400 bg-white/5 px-1.5 py-0.5 rounded border border-white/10"
                      >
                        <Lock className="w-2.5 h-2.5 text-orange-400" />
                        <span>{translate(currentLang, 'definiteBadge')}</span>
                      </span>
                    )}
                  </div>

                  {!isViewingOtherCreator && !isGuest && (
                    <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                      <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded border bg-white/5 border-white/10 text-slate-300">
                        <Lock className="w-2.5 h-2.5 text-slate-400" />
                        <span>{currentLang === 'fr' ? 'E-mail protégé' : 'Protected email'}</span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded border ${
                          emailVerifiedState
                            ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                            : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                        }`}
                      >
                        {emailVerifiedState ? (
                          <CheckCircle2 className="w-2.5 h-2.5" />
                        ) : (
                          <AlertCircle className="w-2.5 h-2.5" />
                        )}
                        <span>
                          {emailVerifiedState
                            ? translate(currentLang, 'emailVerifiedBadge')
                            : translate(currentLang, 'emailNotVerifiedBadge')}
                        </span>
                      </span>
                    </div>
                  )}

                  {/* Styled Professional Creator Signature */}
                  <div
                    style={{ color: profileSigAccent }}
                    className={`mt-1 text-xs ${profileSigPreset.fontClass} opacity-95 truncate`}
                  >
                    {profileSigPreset.prefix} {profileSigText}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap shrink-0">
                {!isViewingOtherCreator ? (
                  isGuest ? (
                    <>
                      <button
                        onClick={() => {
                          onClose();
                          onOpenAuth();
                        }}
                        className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-black text-xs font-extrabold flex items-center gap-1.5 shadow-lg shadow-orange-500/25 cursor-pointer"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>{translate(currentLang, 'googleSignInBtn')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          sound.playSFX('laser');
                          setIsSettingsOpen((v) => !v);
                        }}
                        title={translate(currentLang, 'settingsBtnTitle')}
                        className={`px-3 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all ${
                          isSettingsOpen
                            ? 'bg-orange-500 text-black border-orange-400 font-bold'
                            : 'bg-neutral-900 hover:bg-neutral-800 text-slate-200 border-white/15'
                        }`}
                      >
                        <Settings className={`w-3.5 h-3.5 ${isSettingsOpen ? 'text-black' : 'text-orange-400'}`} />
                        <span>{translate(currentLang, 'settingsBtnLabel')}</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          sound.playSFX('laser');
                          setIsSettingsOpen(false);
                          setIsEditingProfile((v) => !v);
                        }}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border ${
                          isEditingProfile
                            ? 'bg-orange-500 text-black border-orange-400'
                            : 'bg-white/10 hover:bg-white/15 text-white border-white/15'
                        }`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{isEditingProfile ? translate(currentLang, 'closeEditingBtn') : translate(currentLang, 'editProfileBtn')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          sound.playSFX('laser');
                          setIsEditingProfile(false);
                          setIsEditingBanner(false);
                          setIsSettingsOpen((v) => !v);
                        }}
                        title={translate(currentLang, 'settingsLogoutTooltip')}
                        className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all ${
                          isSettingsOpen
                            ? 'bg-orange-500 text-black border-orange-400 font-bold'
                            : 'bg-neutral-900 hover:bg-neutral-800 text-slate-200 border-white/15'
                        }`}
                      >
                        <Settings className={`w-3.5 h-3.5 ${isSettingsOpen ? 'text-black' : 'text-orange-400'}`} />
                        <span>{translate(currentLang, 'settingsBtnLabel')}</span>
                      </button>
                    </>
                  )
                ) : (
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      onClick={handleToggleCreatorFollow}
                      className={`px-4 py-2 rounded-xl text-xs font-bold transition-all active:scale-95 cursor-pointer shadow-md ${
                        followState
                          ? 'bg-white/15 text-slate-100 border border-white/25'
                          : 'bg-gradient-to-r from-orange-500 to-amber-500 hover:opacity-95 text-black shadow-orange-500/25'
                      }`}
                    >
                      {followState
                        ? `${locFollowerRole} ✓`
                        : `+ ${translate(currentLang, 'follow')}`}
                    </button>

                    {isOwnerAdmin && selectedCreator && onBanUser && (
                      bannedUsernames.includes(selectedCreator.username.toLowerCase()) ? (
                        onUnbanUser && (
                          <button
                            type="button"
                            onClick={async () => {
                              await onUnbanUser(selectedCreator.username);
                              setProfileFeedback({
                                type: 'success',
                                text: translateVars(currentLang, 'userUnbannedToast', { username: selectedCreator.username }),
                              });
                            }}
                            className="px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>{translate(currentLang, 'unbanAccountBtn')}</span>
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!confirmBanCreator) {
                              setConfirmBanCreator(true);
                              return;
                            }
                            setConfirmBanCreator(false);
                            await onBanUser(
                              selectedCreator.username,
                              selectedCreator.authorUid,
                              translate(currentLang, 'bannedByModReason')
                            );
                            setProfileFeedback({
                              type: 'success',
                              text: translateVars(currentLang, 'userBannedToast', { username: selectedCreator.username }),
                            });
                          }}
                          className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                            confirmBanCreator
                              ? 'bg-rose-600 text-white border-rose-300'
                              : 'bg-rose-500/20 hover:bg-rose-600 text-rose-200 hover:text-white border-rose-500/40'
                          }`}
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>
                            {confirmBanCreator
                              ? translateVars(currentLang, 'confirmBanUserBtn', { username: selectedCreator.username })
                              : translate(currentLang, 'banAccountBtn')}
                          </span>
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>
            </div>

            {profileBio.trim().length > 0 && (
              <p className="text-xs sm:text-sm text-slate-300 mt-3 leading-relaxed max-w-2xl">
                {isViewingOtherCreator ? (
                  <AutoTranslatedText text={profileBio} targetLang={currentLang} showToggle />
                ) : (
                  profileBio
                )}
              </p>
            )}

            {/* Account setup warning if handle not locked yet */}
            {!isViewingOtherCreator && !isGuest && !currentUser.handleLocked && (
              <div className="mt-3 p-3 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-amber-200">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    {translate(currentLang, 'finalizeAccountBanner')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAuth();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs shrink-0 cursor-pointer"
                >
                  {translate(currentLang, 'finalizeAccountBtn')}
                </button>
              </div>
            )}

            {profileFeedback && (
              <div
                className={`mt-2.5 px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
                  profileFeedback.type === 'error'
                    ? 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                    : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                }`}
              >
                {profileFeedback.type === 'error' ? (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Check className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{profileFeedback.text}</span>
              </div>
            )}

            {/* Quick Inline Banner Customization Panel */}
            {!isViewingOtherCreator && !isGuest && isEditingBanner && (
              <div className="mt-3.5 p-4 rounded-2xl bg-neutral-900/95 border border-orange-500/35 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-xs font-bold text-white">
                    <ImageIcon className="w-4 h-4 text-orange-400" />
                    <span>{translate(currentLang, 'customizeBannerTitle')}</span>
                  </div>
                  <button
                    type="button"
                    disabled={isUploadingBanner}
                    onClick={() => bannerFileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/15 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isUploadingBanner ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-orange-400" />
                    ) : (
                      <Upload className="w-3.5 h-3.5 text-orange-400" />
                    )}
                    <span>{isUploadingBanner ? translate(currentLang, 'sendingShortLabel') : translate(currentLang, 'importBannerImgBtn')}</span>
                  </button>
                </div>

                <div>
                  <div className="text-[11px] font-semibold text-slate-400 mb-2">
                    {translate(currentLang, 'orGradientThemeLabel')}
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {BANNER_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          sound.playSFX('laser');
                          setDraftBannerUrl(preset.id);
                        }}
                        title={preset.label}
                        className={`h-10 rounded-xl border-2 transition-all cursor-pointer overflow-hidden relative ${
                          draftBannerUrl === preset.id
                            ? 'border-orange-400 scale-[1.03] shadow-lg shadow-orange-500/25'
                            : 'border-white/15 opacity-80 hover:opacity-100'
                        } ${preset.swatchClass}`}
                      >
                        <span className="sr-only">{preset.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftBannerUrl(sanitizeBannerUrl(currentUser.bannerUrl) || DEFAULT_BANNER_ID);
                      setIsEditingBanner(false);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs text-slate-300 font-semibold cursor-pointer"
                  >
                    {translate(currentLang, 'cancel')}
                  </button>
                  <button
                    type="button"
                    disabled={isSavingProfile || isUploadingBanner}
                    onClick={() => persistBannerChange(draftBannerUrl)}
                    className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-black text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isSavingProfile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>{translate(currentLang, 'applyBannerBtn')}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Direct Inline Profile Edit Form (Own Google Account) */}
            {!isViewingOtherCreator && !isGuest && isEditingProfile && (
              <form
                onSubmit={handleSaveInlineProfile}
                className="mt-3.5 p-4 rounded-2xl bg-neutral-900/95 border border-orange-500/30 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block text-[11px] font-semibold text-slate-300">
                        {translate(currentLang, 'displayNameTopLabel')}
                      </label>
                      <span className="text-[10px] text-slate-400 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-orange-400" />
                        {cooldownStatus.allowed
                          ? translate(currentLang, 'editable14dLabel')
                          : translateVars(currentLang, 'lockedDaysLabel', { n: cooldownStatus.daysRemaining })}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={draftName}
                      disabled={!cooldownStatus.allowed}
                      onChange={(e) => setDraftName(e.target.value)}
                      maxLength={80}
                      placeholder={translate(currentLang, 'creatorNamePlaceholder')}
                      className="w-full px-3 py-2 rounded-xl bg-black border border-white/15 text-xs text-white focus:outline-none focus:border-orange-400 disabled:opacity-60 disabled:cursor-not-allowed"
                    />
                    {!cooldownStatus.allowed && cooldownStatus.nextAllowedDate && (
                      <p className="text-[10px] text-amber-300 mt-1">
                        {translateVars(currentLang, 'nextChangeDateLabel', {
                          date: cooldownStatus.nextAllowedDate.toLocaleDateString(currentLang),
                        })}
                      </p>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block text-[11px] font-semibold text-slate-300">
                        {translate(currentLang, 'uniqueIdBottomLabel')}
                      </label>
                      <span className="text-[10px] text-orange-300 flex items-center gap-1 font-semibold">
                        <Lock className="w-3 h-3" />
                        <span>{translate(currentLang, 'definiteBadge')}</span>
                      </span>
                    </div>
                    <div className="w-full px-3 py-2 rounded-xl bg-black/70 border border-white/10 text-xs text-orange-300 font-mono flex items-center justify-between">
                      <span>@{currentUser.username}</span>
                      {!currentUser.handleLocked && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenAuth();
                          }}
                          className="text-[10px] text-amber-300 underline font-sans cursor-pointer"
                        >
                          {translate(currentLang, 'chooseBtn')}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    {translate(currentLang, 'bioOptionalLabel')}
                  </label>
                  <input
                    type="text"
                    value={draftBio}
                    onChange={(e) => setDraftBio(e.target.value)}
                    maxLength={240}
                    placeholder={translate(currentLang, 'bioOptionalPlaceholder')}
                    className="w-full px-3 py-2 rounded-xl bg-black border border-white/15 text-xs text-white focus:outline-none focus:border-orange-400"
                  />
                </div>

                {/* Custom Creator Signature Editor */}
                <div className="p-3 rounded-xl bg-black/50 border border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="text-[11px] font-bold text-white">
                      {translate(currentLang, 'signatureTitle')}
                    </label>
                    <span
                      style={{ color: draftSignatureAccent }}
                      className={`text-xs ${getSignaturePreset(draftSignatureStyle).fontClass}`}
                    >
                      {getSignaturePreset(draftSignatureStyle).prefix}{' '}
                      {formatUserSignature({
                        signature: draftSignature,
                        username: currentUser.username,
                        name: draftName || currentUser.name,
                      })}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={draftSignature}
                    onChange={(e) => setDraftSignature(e.target.value)}
                    maxLength={64}
                    placeholder={translate(currentLang, 'signaturePlaceholder')}
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-white/15 text-xs text-white focus:outline-none focus:border-orange-400"
                  />
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {SIGNATURE_STYLES.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            setDraftSignatureStyle(st.id);
                            setDraftSignatureAccent(st.accentDefault);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                            draftSignatureStyle === st.id
                              ? 'bg-orange-500/20 border-orange-400 text-orange-200'
                              : 'bg-neutral-900 border-white/10 text-slate-300 hover:text-white'
                          }`}
                        >
                          {st.prefix} {st.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {['#f59e0b', '#38bdf8', '#34d399', '#f472b6', '#e2e8f0'].map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          aria-label={hex}
                          onClick={() => setDraftSignatureAccent(hex)}
                          style={{ backgroundColor: hex }}
                          className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                            draftSignatureAccent === hex ? 'border-white scale-110' : 'border-transparent opacity-75'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">
                    {translate(currentLang, 'genderLabel')}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {genderChoices.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setDraftGender(g.id)}
                        className={`px-3 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                          draftGender === g.id
                            ? 'bg-orange-500/20 border-orange-400 text-white'
                            : 'bg-black/60 border-white/10 text-slate-300 hover:bg-white/5'
                        }`}
                      >
                        <div className="text-xs font-bold">{g.label}</div>
                        <div className="text-[10px] text-slate-400">{g.sub}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="block text-[11px] font-semibold text-slate-300">
                      {translate(currentLang, 'profileBannerLabel')}
                    </label>
                    <button
                      type="button"
                      disabled={isUploadingBanner}
                      onClick={() => bannerFileInputRef.current?.click()}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold text-orange-300 border border-white/15 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Upload className="w-3 h-3" />
                      <span>{isUploadingBanner ? translate(currentLang, 'sendingShortLabel') : translate(currentLang, 'importImageShortBtn')}</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {BANNER_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setDraftBannerUrl(preset.id)}
                        title={preset.label}
                        className={`h-8 rounded-xl border-2 transition-all cursor-pointer ${
                          draftBannerUrl === preset.id
                            ? 'border-orange-400 scale-[1.03]'
                            : 'border-white/15 opacity-75 hover:opacity-100'
                        } ${preset.swatchClass}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-400">{translate(currentLang, 'avatarFieldLabel')}</span>
                    {avatarChoices.map((av) => (
                      <button
                        key={av}
                        type="button"
                        onClick={() => setDraftAvatar(av)}
                        className={`w-8 h-8 rounded-full overflow-hidden border-2 transition-all cursor-pointer ${
                          draftAvatar === av ? 'border-orange-400 scale-110' : 'border-white/15 opacity-70 hover:opacity-100'
                        }`}
                      >
                        <img src={av} alt="" className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsEditingProfile(false)}
                      className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs text-slate-300 font-semibold cursor-pointer"
                    >
                      {translate(currentLang, 'cancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingProfile}
                      className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-black text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isSavingProfile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      <span>{translate(currentLang, 'save')}</span>
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* Paramètres Complets (Mots-clés Algo, Lecture, Notifications, Catégories, Thème, Langue, Données & Compte) */}
            {!isViewingOtherCreator && isSettingsOpen && (
              <div
                ref={settingsDrawerRef}
                className="mt-3.5 p-4 sm:p-5 rounded-2xl bg-neutral-900/95 border border-orange-500/35 space-y-5"
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-white">
                    <Settings className="w-4 h-4 text-orange-400" />
                    <span>{translate(currentLang, 'settingsMultiScrollTitle')}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsSettingsOpen(false)}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white cursor-pointer"
                    aria-label={translate(currentLang, 'closeSettingsAria')}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* 0. Raccourci App 1 clic (Ordinateur · Téléphone · Tablette) */}
                <PWAInstallButton variant="settings" currentLang={currentLang} />

                {/* 1. Clés de recommandation (Thèmes à prioriser / Mots-clés interdits à exclure) */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Sliders className="w-4 h-4 text-orange-400" />
                      <div>
                        <div className="text-xs font-extrabold text-white">
                          {translate(currentLang, 'recKeysTitle')}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {translate(currentLang, 'recKeysSubtitle')}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !personalizationEnabled;
                        storage.setPersonalizationEnabled(next);
                        setPersonalizationEnabled(next);
                        onPreferencesChanged?.();
                        sound.playSFX('coin');
                        syncPreferencesToServer({ personalizationEnabled: next });
                        setProfileFeedback({
                          type: 'success',
                          text: next
                            ? translate(currentLang, 'algoEnabledLabel')
                            : translate(currentLang, 'algoPausedLabel'),
                        });
                      }}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                        personalizationEnabled
                          ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                          : 'bg-white/10 border-white/15 text-slate-300'
                      }`}
                    >
                      {personalizationEnabled
                        ? translate(currentLang, 'algoEnabledLabel')
                        : translate(currentLang, 'algoPausedLabel')}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {/* Thèmes à prioriser */}
                    <div className="p-3 rounded-xl bg-black/50 border border-emerald-500/25 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                          <ThumbsUp className="w-3.5 h-3.5" />
                          <span>{translateVars(currentLang, 'recKeysPrioritizeHeader', { n: preferredKeywords.length })}</span>
                        </span>
                        <span className="text-[10px] text-slate-400">{translate(currentLang, 'recKeysPrioritizedBadge')}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={prefKwInput}
                          onChange={(e) => setPrefKwInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddPreferredKeywords();
                            }
                          }}
                          maxLength={60}
                          placeholder={translate(currentLang, 'recKeysPrioritizePlaceholder')}
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400 select-text"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddPreferredKeywords()}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-extrabold flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{translate(currentLang, 'recKeysAddBtn')}</span>
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { raw: 'Gaming', key: 'kwPresetGaming' },
                          { raw: 'Cinéma', key: 'kwPresetCinema' },
                          { raw: 'Musique', key: 'kwPresetMusic' },
                          { raw: 'Sport', key: 'kwPresetSport' },
                          { raw: 'IA', key: 'kwPresetAI' },
                          { raw: 'Tech', key: 'kwPresetTech' },
                          { raw: 'Cuisine', key: 'kwPresetCooking' },
                          { raw: 'Humour', key: 'kwPresetHumor' },
                          { raw: 'Manga', key: 'kwPresetManga' },
                          { raw: 'Voyage', key: 'kwPresetTravel' },
                        ].map((presetObj) => {
                          const presetLabel = translate(currentLang, presetObj.key);
                          const exists = preferredKeywords.some(
                            (k) =>
                              k.toLowerCase() === presetLabel.toLowerCase() ||
                              k.toLowerCase() === presetObj.raw.toLowerCase()
                          );
                          return (
                            <button
                              key={`pre_pos_${presetObj.key}`}
                              type="button"
                              onClick={() =>
                                exists
                                  ? handleRemovePreferredKeyword(presetLabel)
                                  : handleAddPreferredKeywords(presetLabel)
                              }
                              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer transition-colors ${
                                exists
                                  ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                                  : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300'
                              }`}
                            >
                              {exists ? `✓ ${presetLabel}` : `+ ${presetLabel}`}
                            </button>
                          );
                        })}
                      </div>
                      {preferredKeywords.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-white/10">
                          {preferredKeywords.map((kw) => (
                            <span
                              key={`pref_${kw}`}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-[11px] font-bold text-emerald-100"
                            >
                              <span>{kw}</span>
                              <button
                                type="button"
                                onClick={() => handleRemovePreferredKeyword(kw)}
                                aria-label={translateVars(currentLang, 'removeKwAria', { kw })}
                                className="hover:text-white text-emerald-300 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500">
                          {translate(currentLang, 'recKeysEmptyPreferred')}
                        </p>
                      )}
                    </div>

                    {/* Mots-clés interdits & thèmes à exclure */}
                    <div className="p-3 rounded-xl bg-black/50 border border-rose-500/25 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-rose-300 flex items-center gap-1.5">
                          <ThumbsDown className="w-3.5 h-3.5" />
                          <span>{translateVars(currentLang, 'recKeysBlockedHeader', { n: blockedKeywords.length })}</span>
                        </span>
                        {blockedKeywords.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => {
                              const cleared = storage.setBlockedKeywords([]);
                              setBlockedKeywords(cleared);
                              setInterestRevision((r) => r + 1);
                              onPreferencesChanged?.();
                              syncPreferencesToServer({ blockedKeywords: [] });
                            }}
                            className="text-[10px] font-bold text-rose-300 hover:text-white cursor-pointer"
                          >
                            {translate(currentLang, 'recKeysAllowAllBtn')}
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-400">{translate(currentLang, 'recKeysHiddenBadge')}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={blockedKwInput}
                          onChange={(e) => setBlockedKwInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddBlockedKeywords();
                            }
                          }}
                          maxLength={60}
                          placeholder={translate(currentLang, 'recKeysBlockedPlaceholder')}
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-rose-400 select-text"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddBlockedKeywords()}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>{translate(currentLang, 'recKeysBlockBtn')}</span>
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { raw: 'Spoiler', key: 'kwBlockSpoiler' },
                          { raw: 'Politique', key: 'kwBlockPolitics' },
                          { raw: 'Horreur', key: 'kwBlockHorror' },
                          { raw: 'ASMR', key: 'kwBlockAsmr' },
                          { raw: 'Crypto', key: 'kwBlockCrypto' },
                          { raw: 'Pub', key: 'kwBlockAds' },
                          { raw: 'Drame', key: 'kwBlockDrama' },
                        ].map((presetObj) => {
                          const presetLabel = translate(currentLang, presetObj.key);
                          const exists = blockedKeywords.some(
                            (k) =>
                              k.toLowerCase() === presetLabel.toLowerCase() ||
                              k.toLowerCase() === presetObj.raw.toLowerCase()
                          );
                          return (
                            <button
                              key={`pre_neg_${presetObj.key}`}
                              type="button"
                              onClick={() =>
                                exists
                                  ? handleRemoveBlockedKeyword(presetLabel)
                                  : handleAddBlockedKeywords(presetLabel)
                              }
                              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer transition-colors ${
                                exists
                                  ? 'bg-rose-500/25 border-rose-400/50 text-rose-200'
                                  : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300'
                              }`}
                            >
                              {exists ? `✕ ${presetLabel}` : `- ${presetLabel}`}
                            </button>
                          );
                        })}
                      </div>
                      {blockedKeywords.length > 0 ? (
                        <div className="space-y-1.5 pt-1 border-t border-white/10 max-h-28 overflow-y-auto no-scrollbar">
                          {blockedKeywords.map((kw) => (
                            <div
                              key={`blk_${kw}`}
                              className="px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-400/35 text-[11px] font-bold text-rose-100 flex items-center justify-between gap-2"
                            >
                              <span className="truncate">🚫 {kw}</span>
                              <button
                                type="button"
                                onClick={() => handleRemoveBlockedKeyword(kw)}
                                aria-label={translateVars(currentLang, 'allowKwAria', { kw })}
                                className="hover:text-white text-rose-300 cursor-pointer shrink-0 flex items-center gap-1 text-[10px]"
                              >
                                <span>{translate(currentLang, 'recKeysRemoveBtn')}</span>
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500">
                          {translate(currentLang, 'recKeysEmptyBlocked')}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* 2. Lecture & Performances */}
                <div className="pt-3 border-t border-white/10 space-y-2.5">
                  <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-amber-400" />
                    <span>{translate(currentLang, 'playbackPerfTitle')}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const nextEco = !saveDataMode;
                        const updated = storage.saveAppSettings({ ecoDataMode: nextEco });
                        setAppSettings(updated);
                        if (onToggleSaveData) {
                          onToggleSaveData(nextEco);
                        } else {
                          syncPreferencesToServer({ appSettings: updated });
                        }
                        sound.playSFX('coin');
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        saveDataMode
                          ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-100'
                          : 'bg-black/45 border-white/10 text-slate-200 hover:border-white/25'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{translate(currentLang, 'ecoSettingTitle')}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {saveDataMode ? translate(currentLang, 'ecoSettingOnSub') : translate(currentLang, 'ecoSettingOffSub')}
                        </div>
                      </div>
                      <Zap className={`w-4 h-4 shrink-0 ${saveDataMode ? 'text-emerald-400' : 'text-slate-500'}`} />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const nextMuted = !appSettings.defaultMuted;
                        const updated = storage.saveAppSettings({ defaultMuted: nextMuted });
                        setAppSettings(updated);
                        if (isMuted !== nextMuted) {
                          onToggleMute?.();
                        }
                        sound.playSFX('laser');
                        syncPreferencesToServer({ appSettings: updated });
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        appSettings.defaultMuted
                          ? 'bg-orange-500/15 border-orange-400/50 text-orange-100'
                          : 'bg-black/45 border-white/10 text-slate-200 hover:border-white/25'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{translate(currentLang, 'defaultMutedTitle')}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {appSettings.defaultMuted ? translate(currentLang, 'defaultMutedOnSub') : translate(currentLang, 'defaultMutedOffSub')}
                        </div>
                      </div>
                      {appSettings.defaultMuted ? (
                        <VolumeX className="w-4 h-4 shrink-0 text-orange-400" />
                      ) : (
                        <Volume2 className="w-4 h-4 shrink-0 text-cyan-400" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const nextAuto = !autoAdvanceMedia;
                        const updated = storage.saveAppSettings({ autoAdvanceMedia: nextAuto });
                        setAppSettings(updated);
                        if (onToggleAutoAdvanceMedia) {
                          onToggleAutoAdvanceMedia(nextAuto);
                        } else {
                          syncPreferencesToServer({ appSettings: updated });
                        }
                        sound.playSFX('coin');
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        autoAdvanceMedia
                          ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-100'
                          : 'bg-black/45 border-white/10 text-slate-200 hover:border-white/25'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{translate(currentLang, 'autoAdvanceTitle')}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {autoAdvanceMedia ? translate(currentLang, 'autoAdvanceOnSub') : translate(currentLang, 'autoAdvanceOffSub')}
                        </div>
                      </div>
                      <SkipForward className={`w-4 h-4 shrink-0 ${autoAdvanceMedia ? 'text-cyan-400' : 'text-slate-500'}`} />
                    </button>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={effectiveOfflineFavEnabled}
                      onClick={() => void handleToggleOfflineFavoritesSetting()}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        effectiveOfflineFavEnabled
                          ? 'bg-amber-500/15 border-amber-400/50 text-amber-100'
                          : 'bg-black/45 border-white/10 text-slate-200 hover:border-white/25'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{translate(currentLang, 'offlineFavTitle')}</div>
                        <div className="text-[10px] text-slate-400 truncate tabular-nums">
                          {effectiveOfflineFavEnabled
                            ? `${translate(currentLang, 'offlineFavOnSub')} · ${formatStorageBytes(offlineCacheBytes, currentLang)}`
                            : translate(currentLang, 'offlineFavOffSub')}
                        </div>
                      </div>
                      <HardDrive className={`w-4 h-4 shrink-0 ${effectiveOfflineFavEnabled ? 'text-amber-400' : 'text-slate-500'}`} />
                    </button>
                  </div>
                </div>

                {/* 2b. Diagnostic & Connectivité des Modèles IA en Temps Réel */}
                <div className="pt-3 border-t border-white/10 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                        <Cpu className="w-4 h-4 text-cyan-400 shrink-0" />
                        <span>{translate(currentLang, 'settingsAiDiagTitle')}</span>
                        {aiDiagReport && (
                          <span className="ml-1 inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-slate-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                            <span>
                              {aiDiagReport.activeCount}/{aiDiagReport.totalCount}
                            </span>
                            {Number(aiDiagReport.maintenanceCount ?? aiDiagReport.errorCount ?? 0) > 0 && (
                              <span className="text-amber-300">
                                · {aiDiagReport.maintenanceCount ?? aiDiagReport.errorCount}{' '}
                                {translate(currentLang, 'settingsAiDiagMaintenanceLabel')}
                              </span>
                            )}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 leading-snug">
                        {translate(currentLang, 'settingsAiDiagSubtitle')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void fetchSettingsAiDiagnostics(true)}
                      disabled={aiDiagTestingAll}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-black font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                    >
                      <Activity className={`w-3.5 h-3.5 ${aiDiagTestingAll ? 'animate-spin' : ''}`} />
                      <span>
                        {aiDiagTestingAll
                          ? translate(currentLang, 'settingsAiDiagTestingBtn')
                          : translate(currentLang, 'settingsAiDiagTestBtn')}
                      </span>
                    </button>
                  </div>

                  {/* Filter tabs + timestamp */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="inline-flex items-center rounded-xl bg-black/55 border border-white/10 p-0.5 text-[11px] font-bold">
                      {(['all', '6ai', 'maintenance'] as const).map((tab) => {
                        const isActiveTab = aiDiagFilter === tab;
                        const label =
                          tab === 'all'
                            ? translate(currentLang, 'settingsAiDiagFilterAll')
                            : tab === '6ai'
                            ? translate(currentLang, 'settingsAiDiagFilterSixAi')
                            : translate(currentLang, 'settingsAiDiagFilterMaintenance');
                        const countBadge =
                          aiDiagReport && tab === 'all'
                            ? aiDiagReport.totalCount
                            : aiDiagReport && tab === '6ai'
                            ? aiDiagReport.items.filter((i) => i.category === '6ai').length
                            : aiDiagReport
                            ? aiDiagReport.items.filter(
                                (i) => i.availability === 'maintenance' || i.status === 'error'
                              ).length
                            : null;
                        return (
                          <button
                            key={tab}
                            type="button"
                            onClick={() => setAiDiagFilter(tab)}
                            className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1 ${
                              isActiveTab
                                ? 'bg-white/15 text-white'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            <span>{label}</span>
                            {countBadge !== null && (
                              <span className="font-mono tabular-nums text-[10px] opacity-80">
                                {countBadge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {aiDiagReport?.checkedAt && (
                      <span className="text-[10px] font-mono tabular-nums text-slate-400">
                        {translateVars(currentLang, 'settingsAiDiagLastCheck', {
                          time: new Date(aiDiagReport.checkedAt).toLocaleTimeString(
                            currentLang === 'fr' ? 'fr-FR' : 'en-US',
                            { hour: '2-digit', minute: '2-digit', second: '2-digit' }
                          ),
                        })}
                      </span>
                    )}
                  </div>

                  {aiDiagError && (
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/35 flex items-center justify-between gap-2 text-xs text-amber-200">
                      <span className="flex items-center gap-1.5 min-w-0">
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                        <span className="truncate">{aiDiagError}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => void fetchSettingsAiDiagnostics(true)}
                        className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 font-bold text-[11px] cursor-pointer shrink-0"
                      >
                        {translate(currentLang, 'settingsAiDiagSingleTestBtn')}
                      </button>
                    </div>
                  )}

                  {aiDiagLoading && !aiDiagReport ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                      {Array.from({ length: 6 }).map((_, idx) => (
                        <div
                          key={idx}
                          className="h-12 rounded-xl bg-black/45 border border-white/10 animate-pulse"
                        />
                      ))}
                    </div>
                  ) : aiDiagReport ? (
                    (() => {
                      const visibleModels = aiDiagReport.items.filter((item) => {
                        if (aiDiagFilter === '6ai') return item.category === '6ai';
                        if (aiDiagFilter === 'maintenance') {
                          return item.availability === 'maintenance' || item.status === 'error';
                        }
                        return true;
                      });
                      if (visibleModels.length === 0) {
                        return (
                          <div className="px-3 py-3 rounded-xl bg-black/40 border border-white/10 text-xs text-slate-400 flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                            <span>
                              {aiDiagReport.activeCount}/{aiDiagReport.totalCount}{' '}
                              {translate(currentLang, 'settingsAiDiagActiveLabel')}
                            </span>
                          </div>
                        );
                      }
                      return (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                          {visibleModels.map((item) => {
                            const isMaintenance =
                              item.availability === 'maintenance' || item.status === 'error';
                            const isProbingThis = aiDiagTestingModelId === item.id;
                            const statusText = isMaintenance
                              ? translate(currentLang, 'settingsAiDiagMaintenanceLabel')
                              : translate(currentLang, 'settingsAiDiagActiveLabel');
                            return (
                              <div
                                key={item.id}
                                className="px-3 py-2 rounded-xl bg-black/45 border border-white/10 flex items-center justify-between gap-2.5 min-w-0"
                              >
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="text-xs font-bold text-white truncate">
                                      {item.name}
                                    </span>
                                    <span className="text-[10px] font-mono text-slate-400 truncate">
                                      · {item.model}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-slate-400 truncate">
                                    {item.role} · {item.detail}
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  {item.latencyMs > 0 && (
                                    <span className="text-[10px] font-mono tabular-nums text-slate-400 hidden sm:inline">
                                      {item.latencyMs}ms
                                    </span>
                                  )}
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                                      isMaintenance
                                        ? 'bg-amber-500/15 border-amber-500/35 text-amber-200'
                                        : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                                    }`}
                                  >
                                    {isMaintenance ? (
                                      <AlertTriangle className="w-3 h-3 shrink-0" />
                                    ) : (
                                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                                    )}
                                    <span>{statusText}</span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => void fetchSettingsAiDiagnostics(true, item.id)}
                                    disabled={isProbingThis || aiDiagTestingAll}
                                    aria-label={`${translate(currentLang, 'settingsAiDiagSingleTestBtn')} ${item.name}`}
                                    title={translate(currentLang, 'settingsAiDiagSingleTestBtn')}
                                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-slate-300 hover:text-white disabled:opacity-50 cursor-pointer transition-colors"
                                  >
                                    <RefreshCw
                                      className={`w-3 h-3 ${isProbingThis ? 'animate-spin' : ''}`}
                                    />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()
                  ) : null}
                </div>

                {/* 3. Notifications (100% réelles) */}
                <div className="pt-3 border-t border-white/10 space-y-2.5">
                  <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                    <Bell className="w-4 h-4 text-orange-400" />
                    <span>{translate(currentLang, 'notifAlertsTitle')}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const updated = storage.saveAppSettings({
                          notifyFollowedCreators: !appSettings.notifyFollowedCreators,
                        });
                        setAppSettings(updated);
                        sound.playSFX('coin');
                        syncPreferencesToServer({ appSettings: updated });
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        appSettings.notifyFollowedCreators
                          ? 'bg-orange-500/15 border-orange-400/45 text-white'
                          : 'bg-black/45 border-white/10 text-slate-400'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{translate(currentLang, 'notifFollowedTitle')}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {appSettings.notifyFollowedCreators ? translate(currentLang, 'statusEnabled') : translate(currentLang, 'statusDisabled')}
                        </div>
                      </div>
                      {appSettings.notifyFollowedCreators ? (
                        <Bell className="w-4 h-4 shrink-0 text-orange-400" />
                      ) : (
                        <BellOff className="w-4 h-4 shrink-0 text-slate-500" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const updated = storage.saveAppSettings({
                          notifySeriesReminders: !appSettings.notifySeriesReminders,
                        });
                        setAppSettings(updated);
                        sound.playSFX('coin');
                        syncPreferencesToServer({ appSettings: updated });
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        appSettings.notifySeriesReminders
                          ? 'bg-orange-500/15 border-orange-400/45 text-white'
                          : 'bg-black/45 border-white/10 text-slate-400'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{translate(currentLang, 'notifSeriesTitle')}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {appSettings.notifySeriesReminders ? translate(currentLang, 'notifSeriesOnlySub') : translate(currentLang, 'statusDisabled')}
                        </div>
                      </div>
                      {appSettings.notifySeriesReminders ? (
                        <Bell className="w-4 h-4 shrink-0 text-amber-400" />
                      ) : (
                        <BellOff className="w-4 h-4 shrink-0 text-slate-500" />
                      )}
                    </button>
                  </div>
                </div>

                {/* 4. Catégories affichées dans Pour toi */}
                {onToggleHiddenContentType && (
                  <div className="pt-3 border-t border-white/10 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                        <Filter className="w-4 h-4 text-cyan-400" />
                        <span>{translate(currentLang, 'visibleFormatsTitle')}</span>
                      </div>
                      {hiddenContentTypes.length > 0 && onRestoreHiddenTypes && (
                        <button
                          type="button"
                          onClick={() => {
                            onRestoreHiddenTypes();
                            sound.playSFX('coin');
                            syncPreferencesToServer({ hiddenContentTypes: [] });
                          }}
                          className="text-[11px] font-bold text-cyan-300 hover:underline cursor-pointer"
                        >
                          {translate(currentLang, 'showAllBtn')}
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {CONTENT_VISIBILITY_OPTIONS.map((opt) => {
                        const isHidden = hiddenContentTypes.includes(opt.id);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              const res = onToggleHiddenContentType(opt.id);
                              if (res && res.blocked) {
                                setProfileFeedback({
                                  type: 'error',
                                  text: res.reason || translate(currentLang, 'minOneFormatErr'),
                                });
                                return;
                              }
                              const nextHidden = isHidden
                                ? hiddenContentTypes.filter((x) => x !== opt.id)
                                : [...hiddenContentTypes, opt.id];
                              sound.playSFX('laser');
                              syncPreferencesToServer({ hiddenContentTypes: nextHidden });
                            }}
                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                              isHidden
                                ? 'bg-black/60 border-white/10 text-slate-500 line-through'
                                : 'bg-white/10 hover:bg-white/15 border-white/20 text-white'
                            }`}
                          >
                            <span>{opt.emoji}</span>
                            <span>{translate(currentLang, `fmt_${opt.id}`, opt.label)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 5. Thème & Langue (76 langues + Détection Auto Position/Appareil) */}
                <div className="pt-3 border-t border-white/10 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                      <Palette className="w-4 h-4 text-orange-400" />
                      <span>{translate(currentLang, 'themeAndLangTitle')}</span>
                    </div>
                    {onSelectLang && (
                      <div className="flex items-center gap-2 flex-wrap">
                        {onEnableAutoLang && (
                          <button
                            type="button"
                            onClick={() => {
                              sound.playSFX('coin');
                              void onEnableAutoLang(false);
                            }}
                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                              langMode === 'auto'
                                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                                : 'bg-black/60 border-white/15 text-slate-300 hover:text-white'
                            }`}
                          >
                            {translate(currentLang, 'syncAutoLangOpt')}
                            {autoLocationInfo?.countryName ? ` (${autoLocationInfo.countryName})` : ''}
                          </button>
                        )}
                        {onEnableDeviceLang && (
                          <button
                            type="button"
                            onClick={() => {
                              sound.playSFX('coin');
                              void onEnableDeviceLang();
                            }}
                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                              langMode === 'device'
                                ? 'bg-orange-500/20 border-orange-400 text-orange-200'
                                : 'bg-black/60 border-white/15 text-slate-300 hover:text-white'
                            }`}
                          >
                            {translateVars(currentLang, 'syncDeviceLangOpt', { lang: detectedDeviceLangLabel })}
                          </button>
                        )}
                        <div className="flex items-center gap-1.5">
                          <Globe className="w-3.5 h-3.5 text-cyan-400" />
                          <select
                            aria-label={translate(currentLang, 'chooseLangAria')}
                            value={currentLang}
                            onChange={(e) => {
                              const nextLang = e.target.value as SupportedLang;
                              onSelectLang(nextLang);
                              sound.playSFX('coin');
                              syncPreferencesToServer({ lang: nextLang });
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-black/70 border border-white/20 text-xs font-bold text-white focus:outline-none focus:border-orange-400 cursor-pointer"
                          >
                            {SUPPORTED_LANGUAGES.map((l) => (
                              <option key={l.code} value={l.code} className="bg-neutral-950 text-white">
                                {l.flag} {l.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* System Dark Mode Auto-Sync Toggle */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={followSystemDark}
                    onClick={() => {
                      const next = !followSystemDark;
                      sound.playSFX('coin');
                      const eff = setFollowSystemDarkMode(next);
                      setFollowSystemDark(next);
                      setSystemPrefersDark(eff.systemPrefersDark);
                      setSelectedTheme(eff.theme);
                      const updated = storage.saveAppSettings({ followSystemDarkMode: next });
                      setAppSettings(updated);
                      syncPreferencesToServer({ appSettings: updated, theme: eff.theme });
                      const modeLabel = translate(
                        currentLang,
                        eff.systemPrefersDark ? 'systemModeDarkLabel' : 'systemModeLightLabel'
                      );
                      setProfileFeedback({
                        type: 'success',
                        text: next
                          ? translateVars(currentLang, 'systemDarkModeOnSub', { mode: modeLabel })
                          : translate(currentLang, 'systemDarkModeOffSub'),
                      });
                    }}
                    className={`w-full p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      followSystemDark
                        ? 'bg-orange-500/15 border-orange-400/50 text-white shadow-md shadow-orange-500/10'
                        : 'bg-black/45 border-white/10 text-slate-300 hover:border-white/25 hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
                          followSystemDark
                            ? 'bg-orange-500/20 border-orange-400/50 text-orange-300'
                            : 'bg-white/5 border-white/15 text-slate-400'
                        }`}
                      >
                        {followSystemDark ? (
                          systemPrefersDark ? (
                            <Moon className="w-4 h-4 text-indigo-300" />
                          ) : (
                            <Sun className="w-4 h-4 text-amber-300" />
                          )
                        ) : (
                          <Monitor className="w-4 h-4 text-slate-300" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {translate(currentLang, 'systemDarkModeTitle')}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {followSystemDark
                            ? translateVars(currentLang, 'systemDarkModeOnSub', {
                                mode: translate(
                                  currentLang,
                                  systemPrefersDark ? 'systemModeDarkLabel' : 'systemModeLightLabel'
                                ),
                              })
                            : translate(currentLang, 'systemDarkModeOffSub')}
                        </div>
                      </div>
                    </div>

                    <div
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                        followSystemDark ? 'bg-orange-500 justify-end' : 'bg-white/15 justify-start'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-white shadow transition-transform" />
                    </div>
                  </button>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {THEME_OPTIONS.map((opt) => {
                      const active = selectedTheme === opt.id;
                      const optLabel = translate(currentLang, `theme_${opt.id}_label`, opt.label);
                      const optDesc = translate(currentLang, `theme_${opt.id}_desc`, opt.description);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            sound.playSFX('coin');
                            const applied = saveAndApplyTheme(opt.id);
                            setSelectedTheme(applied);
                            if (followSystemDark) {
                              setFollowSystemDark(false);
                              const updated = storage.saveAppSettings({ followSystemDarkMode: false });
                              setAppSettings(updated);
                              syncPreferencesToServer({ theme: applied, appSettings: updated });
                            } else {
                              syncPreferencesToServer({ theme: applied });
                            }
                            setProfileFeedback({
                              type: 'success',
                              text: translateVars(currentLang, 'themeAppliedToast', { label: optLabel }),
                            });
                          }}
                          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                            active
                              ? 'border-orange-400 bg-orange-500/15 shadow-lg shadow-orange-500/15'
                              : 'border-white/10 bg-black/45 hover:border-white/25 hover:bg-white/5'
                          }`}
                        >
                          <div
                            className={`w-8 h-8 rounded-lg shrink-0 border border-white/20 ${opt.swatchClass} flex items-center justify-center`}
                          >
                            {active && <Check className="w-4 h-4 text-white drop-shadow" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-white truncate">
                              {optLabel}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {optDesc}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 6. Historique complet (Visionnage · Recherches · Interactions) */}
                {(() => {
                  void historyRevision;
                  const retention = loadRetentionState();
                  const watchProgressMap = storage.getAllWatchProgress();
                  const itemLookup = new Map<string, MediaItem>();
                  allFeedItems.forEach((it) => { if (it?.id) itemLookup.set(it.id, it); });
                  userPosts.forEach((it) => { if (it?.id && !itemLookup.has(it.id)) itemLookup.set(it.id, it); });
                  savedItems.forEach((it) => { if (it?.id && !itemLookup.has(it.id)) itemLookup.set(it.id, it); });
                  effectiveRepostedItems.forEach((it) => { if (it?.id && !itemLookup.has(it.id)) itemLookup.set(it.id, it); });
                  const repostSnapshots = storage.getRepostSnapshots();
                  Object.values(repostSnapshots).forEach((it) => { if (it?.id && !itemLookup.has(it.id)) itemLookup.set(it.id, it); });

                  const seenOrder = [...retention.seenPostIds].reverse();
                  const progressExtraIds = Object.keys(watchProgressMap)
                    .sort((a, b) => (watchProgressMap[b]?.updatedAt || 0) - (watchProgressMap[a]?.updatedAt || 0))
                    .filter((id) => !seenOrder.includes(id));
                  const historyIds = [...seenOrder, ...progressExtraIds];
                  const historyEntries = historyIds
                    .map((id) => ({
                      id,
                      item: itemLookup.get(id) || null,
                      progress: watchProgressMap[id] || null,
                    }))
                    .slice(0, 30);

                  const repostIdsList = storage.getReposts();
                  const bookmarkIdsList = storage.getBookmarks();
                  const likeIdsList = storage.getLikes();
                  const interactionEntries: Array<{
                    key: string;
                    kind: 'repost' | 'favorite' | 'like';
                    id: string;
                    item: MediaItem | null;
                  }> = [];
                  const seenInteractionKeys = new Set<string>();
                  const pushInteraction = (kind: 'repost' | 'favorite' | 'like', id: string) => {
                    const key = `${kind}:${id}`;
                    if (!id || seenInteractionKeys.has(key)) return;
                    seenInteractionKeys.add(key);
                    interactionEntries.push({
                      key,
                      kind,
                      id,
                      item: itemLookup.get(id) || null,
                    });
                  };
                  repostIdsList.forEach((id) => pushInteraction('repost', id));
                  [...bookmarkIdsList].reverse().forEach((id) => pushInteraction('favorite', id));
                  [...likeIdsList].reverse().forEach((id) => pushInteraction('like', id));

                  const totalHistoryCount =
                    historyIds.length + recentSearches.length + interactionEntries.length;

                  return (
                    <div className="pt-3 border-t border-white/10 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
                          <History className="w-4 h-4 text-cyan-400" />
                          <span>{translateVars(currentLang, 'settingsHistoryCenterTitle', { n: totalHistoryCount })}</span>
                        </div>
                        {settingsHistoryTab === 'watch' && historyIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              clearSeenPosts();
                              storage.clearWatchProgress();
                              setHistoryRevision((r) => r + 1);
                              onPreferencesChanged?.();
                              sound.playSFX('laser');
                              setProfileFeedback({
                                type: 'success',
                                text: translate(currentLang, 'historyClearedToast'),
                              });
                            }}
                            className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-[10px] font-bold text-rose-200 flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>{translate(currentLang, 'clearHistoryBtn')}</span>
                          </button>
                        )}
                        {settingsHistoryTab === 'searches' && recentSearches.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              clearSearches();
                              sound.playSFX('laser');
                              setProfileFeedback({
                                type: 'success',
                                text: translate(currentLang, 'historyClearedToast'),
                              });
                            }}
                            className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-[10px] font-bold text-rose-200 flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>{translate(currentLang, 'settingsHistoryClearSearchesBtn')}</span>
                          </button>
                        )}
                      </div>

                      {/* History Sub-tabs */}
                      <div className="flex items-center gap-1.5 bg-black/50 p-1 rounded-xl border border-white/10">
                        <button
                          type="button"
                          onClick={() => setSettingsHistoryTab('watch')}
                          className={`flex-1 py-1.5 px-2 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                            settingsHistoryTab === 'watch'
                              ? 'bg-cyan-500 text-black'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          <Eye className="w-3 h-3" />
                          <span>{translate(currentLang, 'settingsHistoryTabWatch')} ({historyIds.length})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSettingsHistoryTab('searches')}
                          className={`flex-1 py-1.5 px-2 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                            settingsHistoryTab === 'searches'
                              ? 'bg-orange-500 text-black'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          <Search className="w-3 h-3" />
                          <span>{translate(currentLang, 'settingsHistoryTabSearches')} ({recentSearches.length}/10)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSettingsHistoryTab('interactions')}
                          className={`flex-1 py-1.5 px-2 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                            settingsHistoryTab === 'interactions'
                              ? 'bg-emerald-500 text-black'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          <Heart className="w-3 h-3" />
                          <span>{translate(currentLang, 'settingsHistoryTabInteractions')} ({interactionEntries.length})</span>
                        </button>
                      </div>

                      {settingsHistoryTab === 'watch' ? (
                        historyEntries.length === 0 ? (
                          <p className="text-[11px] text-slate-400">
                            {translate(currentLang, 'watchHistoryEmpty')}
                          </p>
                        ) : (
                          <div className="space-y-1.5 max-h-48 overflow-y-auto no-scrollbar">
                            {historyEntries.map(({ id, item, progress }) => {
                              const pct =
                                progress && progress.duration > 0
                                  ? Math.min(100, Math.round((progress.seconds / progress.duration) * 100))
                                  : null;
                              const label = item?.title?.trim()
                                ? localizeTitleAndText(item.title, currentLang)
                                : item?.caption?.trim() || translateVars(currentLang, 'contentItemFallback', { id: id.slice(-8) });
                              const rawHName = item?.author?.name?.trim();
                              const rawHHandle = item?.author?.username?.trim().replace(/^@+/, '');
                              const authorName =
                                rawHName && rawHHandle
                                  ? `${rawHName} (@${rawHHandle})`
                                  : rawHName || (rawHHandle ? `@${rawHHandle}` : translate(currentLang, 'creatorLabel'));
                              return (
                                <div
                                  key={`hist_${id}`}
                                  className="px-2.5 py-2 rounded-xl bg-black/45 border border-white/10 flex items-center justify-between gap-2 text-[11px]"
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="font-bold text-white truncate">{label}</div>
                                    <div className="text-[10px] text-slate-400 truncate flex items-center gap-2">
                                      <span>{authorName}</span>
                                      {pct !== null && (
                                        <span className="text-cyan-300 font-mono">
                                          {Math.round(progress!.seconds)}s ({pct}%)
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {item && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onClose();
                                          onOpenFeedItem(item);
                                        }}
                                        className="px-2 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/35 text-[10px] font-bold text-cyan-200 flex items-center gap-1 cursor-pointer"
                                      >
                                        <Play className="w-2.5 h-2.5" />
                                        <span>{translate(currentLang, 'rewatchBtn')}</span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        clearSeenPostsForIds([id]);
                                        setHistoryRevision((r) => r + 1);
                                        onPreferencesChanged?.();
                                        sound.playSFX('laser');
                                      }}
                                      aria-label={translate(currentLang, 'removeHistoryAria')}
                                      className="p-1 rounded-lg bg-white/5 hover:bg-white/15 text-slate-400 hover:text-white cursor-pointer"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )
                      ) : settingsHistoryTab === 'searches' ? (
                        recentSearches.length === 0 ? (
                          <p className="text-[11px] text-slate-400">
                            {translate(currentLang, 'settingsHistorySearchesEmpty')}
                          </p>
                        ) : (
                          <div className="space-y-1.5 max-h-48 overflow-y-auto no-scrollbar">
                            {recentSearches.map((term) => (
                              <div
                                key={`hist_search_${term}`}
                                className="px-2.5 py-2 rounded-xl bg-black/45 border border-white/10 flex items-center justify-between gap-2 text-[11px]"
                              >
                                <div className="min-w-0 flex-1 flex items-center gap-2">
                                  <Search className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                                  <span className="font-semibold text-white truncate">{term}</span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {onRunSearchFromHistory && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        sound.playSFX('coin');
                                        onClose();
                                        onRunSearchFromHistory(term);
                                      }}
                                      className="px-2 py-1 rounded-lg bg-orange-500/20 hover:bg-orange-500/30 border border-orange-400/35 text-[10px] font-bold text-orange-200 flex items-center gap-1 cursor-pointer"
                                    >
                                      <ArrowUpRight className="w-2.5 h-2.5" />
                                      <span>{translate(currentLang, 'settingsHistoryRunSearch')}</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      removeSearch(term);
                                      sound.playSFX('laser');
                                    }}
                                    aria-label={translate(currentLang, 'removeHistoryAria')}
                                    className="p-1 rounded-lg bg-white/5 hover:bg-white/15 text-slate-400 hover:text-white cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )
                      ) : interactionEntries.length === 0 ? (
                        <p className="text-[11px] text-slate-400">
                          {translate(currentLang, 'settingsHistoryInteractionsEmpty')}
                        </p>
                      ) : (
                        <div className="space-y-1.5 max-h-48 overflow-y-auto no-scrollbar">
                          {interactionEntries.slice(0, 40).map((entry) => {
                            const label = entry.item?.title?.trim()
                              ? localizeTitleAndText(entry.item.title, currentLang)
                              : entry.item?.caption?.trim() ||
                                translateVars(currentLang, 'contentItemFallback', { id: entry.id.slice(-8) });
                            const rawIName = entry.item?.author?.name?.trim();
                            const rawIHandle = entry.item?.author?.username?.trim().replace(/^@+/, '');
                            const authorName =
                              rawIName && rawIHandle
                                ? `${rawIName} (@${rawIHandle})`
                                : rawIName || (rawIHandle ? `@${rawIHandle}` : translate(currentLang, 'creatorLabel'));
                            return (
                              <div
                                key={entry.key}
                                className="px-2.5 py-2 rounded-xl bg-black/45 border border-white/10 flex items-center justify-between gap-2 text-[11px]"
                              >
                                <div className="min-w-0 flex-1 flex items-center gap-2">
                                  <span
                                    className={`px-1.5 py-0.5 rounded-md text-[9px] font-bold shrink-0 flex items-center gap-1 ${
                                      entry.kind === 'repost'
                                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                                        : entry.kind === 'favorite'
                                        ? 'bg-amber-500/20 text-amber-300 border border-amber-400/35'
                                        : 'bg-rose-500/20 text-rose-300 border border-rose-400/35'
                                    }`}
                                  >
                                    {entry.kind === 'repost' ? (
                                      <Repeat2 className="w-2.5 h-2.5" />
                                    ) : entry.kind === 'favorite' ? (
                                      <Bookmark className="w-2.5 h-2.5" />
                                    ) : (
                                      <Heart className="w-2.5 h-2.5" />
                                    )}
                                    <span>
                                      {entry.kind === 'repost'
                                        ? translate(currentLang, 'settingsHistoryBadgeRepost')
                                        : entry.kind === 'favorite'
                                        ? translate(currentLang, 'settingsHistoryBadgeFav')
                                        : translate(currentLang, 'settingsHistoryBadgeLike')}
                                    </span>
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="font-bold text-white truncate">{label}</div>
                                    <div className="text-[10px] text-slate-400 truncate">{authorName}</div>
                                  </div>
                                </div>
                                {entry.item && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onClose();
                                      onOpenFeedItem(entry.item!);
                                    }}
                                    className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[10px] font-bold text-white flex items-center gap-1 cursor-pointer shrink-0"
                                  >
                                    <Play className="w-2.5 h-2.5" />
                                    <span>{translate(currentLang, 'settingsHistoryOpenPostBtn')}</span>
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* 7. Données, Confidentialité & Compte */}
                <div className="pt-3 border-t border-white/10 space-y-2.5">
                  <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-emerald-400" />
                    <span>{translate(currentLang, 'dataPrivacyAccountTitle')}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        storage.resetInterestProfile();
                        setInterestRevision((r) => r + 1);
                        onPreferencesChanged?.();
                        sound.playUiSound('toggle');
                        setProfileFeedback({
                          type: 'success',
                          text: translate(currentLang, 'algoResetSuccessToast'),
                        });
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-orange-400" />
                      <span>{translate(currentLang, 'resetAlgoBtn')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clearSeenPosts();
                        setHistoryRevision((r) => r + 1);
                        onPreferencesChanged?.();
                        sound.playUiSound('toggle');
                        setProfileFeedback({
                          type: 'success',
                          text: translate(currentLang, 'seenResetToast'),
                        });
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-amber-400" />
                      <span>{translate(currentLang, 'resetSeenBtn')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clearSearches();
                        setHistoryRevision((r) => r + 1);
                        sound.playUiSound('toggle');
                        setProfileFeedback({
                          type: 'success',
                          text: translate(currentLang, 'searchHistoryClearedToast'),
                        });
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-rose-500/20 border border-white/15 hover:border-rose-400/40 text-[11px] font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                      <span>
                        {translate(currentLang, 'clearSearchHistoryBtn')} ({recentSearches.length})
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        storage.clearWatchProgress();
                        setHistoryRevision((r) => r + 1);
                        sound.playUiSound('toggle');
                        setProfileFeedback({
                          type: 'success',
                          text: translate(currentLang, 'watchResumeClearedToast'),
                        });
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5 text-cyan-400" />
                      <span>{translate(currentLang, 'clearWatchResumeBtn')}</span>
                    </button>
                    {(() => {
                      void historyRevision;
                      const hiddenCount = safetyControls.getHiddenPostIds().length;
                      if (hiddenCount === 0) return null;
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            safetyControls.clearHiddenPosts();
                            setHistoryRevision((r) => r + 1);
                            onPreferencesChanged?.();
                            sound.playUiSound('confirm');
                            setProfileFeedback({
                              type: 'success',
                              text: translate(currentLang, 'hiddenPostsRestoredToast'),
                            });
                          }}
                          className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-[11px] font-semibold text-amber-200 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-amber-400" />
                          <span>
                            {translate(currentLang, 'restoreHiddenPostsBtn')} ({hiddenCount})
                          </span>
                        </button>
                      );
                    })()}
                    <button
                      type="button"
                      onClick={() => {
                        sound.playUiSound('confirm');
                        const snap = storage.exportUserDataSnapshot();
                        const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `multiscroll_data_${currentUser.username || 'user'}.json`;
                        a.click();
                        setTimeout(() => URL.revokeObjectURL(url), 1000);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-[11px] font-bold text-cyan-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{translate(currentLang, 'exportDataBtn')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sound.playUiSound('modalOpen');
                        setIsPrivacyOpen(true);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{translate(currentLang, 'privacyRgpdBtn')}</span>
                    </button>
                    <a
                      href="/terms.html"
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-semibold text-slate-200 flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-orange-400" />
                      <span>CGU</span>
                    </a>
                    {!isGuest && !isOwnerAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          sound.playUiSound('tab');
                          setConfirmDeleteAccount((v) => !v);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-[11px] font-bold text-rose-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Supprimer mon compte</span>
                      </button>
                    )}
                  </div>

                  {!isGuest && !isOwnerAdmin && confirmDeleteAccount && (
                    <div className="p-3 rounded-xl bg-rose-950/35 border border-rose-500/45 space-y-2 text-[11px]">
                      <div className="font-bold text-rose-200">
                        Confirmer la suppression définitive de votre compte (RGPD Art. 17) ?
                      </div>
                      <p className="text-slate-300 leading-relaxed">
                        Vos publications, préférences, notifications et données de compte seront définitivement effacées des serveurs et du Cloud. Cette action est irréversible.
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={deletingAccount}
                          onClick={async () => {
                            setDeletingAccount(true);
                            try {
                              await authFetch('/api/account/me', { method: 'DELETE' }).catch(() => {});
                              if (currentUser.firebaseUid) {
                                await deleteUserCloudAccountData(currentUser.firebaseUid).catch(() => {});
                              }
                              setConfirmDeleteAccount(false);
                              sound.playSFX('wasted');
                              if (onLogout) {
                                await onLogout();
                              }
                              onClose();
                            } finally {
                              setDeletingAccount(false);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer disabled:opacity-50"
                        >
                          {deletingAccount ? 'Suppression...' : 'Oui, supprimer définitivement'}
                        </button>
                        <button
                          type="button"
                          disabled={deletingAccount}
                          onClick={() => setConfirmDeleteAccount(false)}
                          className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 font-semibold cursor-pointer"
                        >
                          Annuler
                        </button>
                      </div>
                    </div>
                  )}

                  {/* 7. Sécurité E-mail, Boîte d’envoi & Support (accessible à tous les utilisateurs) */}
                  <div className="pt-3 border-t border-white/10 space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                        <Mail className="w-4 h-4 text-orange-400" />
                        <span>{translate(currentLang, 'settingsEmailSupportTitle')}</span>
                      </div>
                      {!isGuest && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            outboxEmailMode === 'smtp'
                              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                              : 'bg-cyan-500/15 border-cyan-500/35 text-cyan-300'
                          }`}
                        >
                          {outboxEmailMode === 'smtp'
                            ? translate(currentLang, 'emailModeLiveBadge')
                            : translate(currentLang, 'emailModePreviewBadge')}
                        </span>
                      )}
                    </div>

                    {!isGuest && currentUser.email && (
                      <div className="p-3 rounded-xl bg-black/45 border border-white/10 space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div>
                            <div className="text-[11px] font-bold text-white">
                              {translate(currentLang, 'settingsEmailVerifyTitle')}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {translate(currentLang, 'settingsEmailVerifyDesc')}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={sendingVerifyCode}
                            onClick={async () => {
                              setEmailVerifyFeedback(null);
                              setSendingVerifyCode(true);
                              try {
                                const res = await authFetch('/api/auth/send-code', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({
                                    email: currentUser.email,
                                    name: currentUser.name,
                                  }),
                                });
                                const json = await res.json().catch(() => ({}));
                                if (!res.ok) {
                                  setEmailVerifyFeedback({
                                    type: 'error',
                                    text: json?.error || 'Impossible d’envoyer le code.',
                                  });
                                  return;
                                }
                                sound.playSFX('coin');
                                setEmailVerifyFeedback({
                                  type: 'success',
                                  text: translate(currentLang, 'codeSentToast'),
                                  previewUrl: json?.previewUrl || null,
                                });
                                loadPersonalOutbox();
                              } catch {
                                setEmailVerifyFeedback({ type: 'error', text: 'Erreur réseau.' });
                              } finally {
                                setSendingVerifyCode(false);
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-black text-[11px] font-extrabold cursor-pointer shrink-0"
                          >
                            {sendingVerifyCode ? '...' : translate(currentLang, 'sendVerificationCodeBtn')}
                          </button>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={emailVerifyCodeInput}
                            onChange={(e) => setEmailVerifyCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder={translate(currentLang, 'enterCodePlaceholder')}
                            className="w-36 px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-white/15 focus:border-orange-500 outline-none text-xs text-white font-mono tracking-widest"
                          />
                          <button
                            type="button"
                            disabled={verifyingCode || emailVerifyCodeInput.length < 6}
                            onClick={async () => {
                              setEmailVerifyFeedback(null);
                              setVerifyingCode(true);
                              try {
                                const res = await authFetch('/api/auth/verify-code', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({
                                    email: currentUser.email,
                                    code: emailVerifyCodeInput,
                                  }),
                                });
                                const json = await res.json().catch(() => ({}));
                                if (!res.ok) {
                                  setEmailVerifyFeedback({
                                    type: 'error',
                                    text: json?.error || 'Code invalide.',
                                  });
                                  return;
                                }
                                sound.playSFX('levelup');
                                setEmailVerifiedState(true);
                                setEmailVerifyCodeInput('');
                                setEmailVerifyFeedback({
                                  type: 'success',
                                  text: translate(currentLang, 'emailVerifiedSuccessToast'),
                                });
                              } catch {
                                setEmailVerifyFeedback({ type: 'error', text: 'Erreur réseau.' });
                              } finally {
                                setVerifyingCode(false);
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-black text-[11px] font-extrabold cursor-pointer"
                          >
                            {verifyingCode ? '...' : translate(currentLang, 'verifyCodeBtn')}
                          </button>
                        </div>

                        {emailVerifyFeedback && (
                          <div
                            className={`p-2 rounded-lg text-[11px] flex items-center justify-between gap-2 flex-wrap ${
                              emailVerifyFeedback.type === 'success'
                                ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-500/30'
                                : 'bg-rose-500/15 text-rose-200 border border-rose-500/30'
                            }`}
                          >
                            <span>{emailVerifyFeedback.text}</span>
                            {emailVerifyFeedback.previewUrl && (
                              <a
                                href={emailVerifyFeedback.previewUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-bold text-orange-300 underline"
                              >
                                <span>{translate(currentLang, 'openEmailPreviewBtn')}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {!isGuest && (
                      <div className="p-3 rounded-xl bg-black/45 border border-white/10 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-white">
                            {translate(currentLang, 'settingsOutboxTitle')} ({outboxEmails.length})
                          </span>
                          <button
                            type="button"
                            onClick={loadPersonalOutbox}
                            disabled={loadingOutbox}
                            className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-white flex items-center gap-1 cursor-pointer"
                          >
                            <RefreshCw className={`w-3 h-3 ${loadingOutbox ? 'animate-spin' : ''}`} />
                            <span>{translate(currentLang, 'refreshOutboxBtn')}</span>
                          </button>
                        </div>
                        {outboxEmails.length === 0 ? (
                          <p className="text-[10px] text-slate-400">{translate(currentLang, 'settingsOutboxEmpty')}</p>
                        ) : (
                          <div className="space-y-1.5 max-h-32 overflow-y-auto no-scrollbar">
                            {outboxEmails.slice(0, 8).map((em) => (
                              <div
                                key={em.id}
                                className="px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-white/10 flex items-center justify-between gap-2 text-[10px]"
                              >
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-200 truncate">{em.subject}</div>
                                  <div className="text-slate-400 truncate">
                                    {em.toEmail} · {new Date(em.sentAt).toLocaleDateString(currentLang)}
                                  </div>
                                </div>
                                {em.previewUrl && (
                                  <a
                                    href={em.previewUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-orange-300 font-bold underline shrink-0 inline-flex items-center gap-0.5"
                                  >
                                    <span>{translate(currentLang, 'openEmailPreviewBtn')}</span>
                                    <ExternalLink className="w-2.5 h-2.5" />
                                  </a>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Universal Support Email Form */}
                    <div className="p-3 rounded-xl bg-black/45 border border-white/10 space-y-2">
                      <div>
                        <div className="text-[11px] font-bold text-white">
                          {translate(currentLang, 'settingsSupportTitle')}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {translate(currentLang, 'settingsSupportDesc')}
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="email"
                          value={supportEmailInput}
                          onChange={(e) => setSupportEmailInput(e.target.value)}
                          placeholder={translate(currentLang, 'supportEmailPlaceholder')}
                          className="px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-white/15 focus:border-orange-500 outline-none text-xs text-white"
                        />
                        <input
                          type="text"
                          maxLength={120}
                          value={supportSubject}
                          onChange={(e) => setSupportSubject(e.target.value)}
                          placeholder={translate(currentLang, 'supportSubjectPlaceholder')}
                          className="px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-white/15 focus:border-orange-500 outline-none text-xs text-white"
                        />
                      </div>
                      <textarea
                        rows={2}
                        maxLength={1200}
                        value={supportMessage}
                        onChange={(e) => setSupportMessage(e.target.value)}
                        placeholder={translate(currentLang, 'supportMsgPlaceholder')}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-white/15 focus:border-orange-500 outline-none text-xs text-white resize-none"
                      />
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <button
                          type="button"
                          disabled={sendingSupport}
                          onClick={async () => {
                            setSupportFeedback(null);
                            setSendingSupport(true);
                            try {
                              const res = await authFetch('/api/emails/support', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  email: supportEmailInput.trim() || currentUser.email,
                                  username: currentUser.username,
                                  subject: supportSubject.trim(),
                                  message: supportMessage.trim(),
                                }),
                              });
                              const json = await res.json().catch(() => ({}));
                              if (!res.ok) {
                                setSupportFeedback({
                                  type: 'error',
                                  text: json?.error || 'Impossible d’envoyer le message.',
                                });
                                return;
                              }
                              sound.playSFX('levelup');
                              setSupportSubject('');
                              setSupportMessage('');
                              setSupportFeedback({
                                type: 'success',
                                text: translate(currentLang, 'supportSentToast'),
                                previewUrl: json?.previewUrl || null,
                              });
                              if (!isGuest) loadPersonalOutbox();
                            } catch {
                              setSupportFeedback({ type: 'error', text: 'Erreur réseau.' });
                            } finally {
                              setSendingSupport(false);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-black text-[11px] font-extrabold cursor-pointer flex items-center gap-1.5"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          <span>{sendingSupport ? '...' : translate(currentLang, 'sendSupportBtn')}</span>
                        </button>
                      </div>
                      {supportFeedback && (
                        <div
                          className={`p-2 rounded-lg text-[11px] flex items-center justify-between gap-2 flex-wrap ${
                            supportFeedback.type === 'success'
                              ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-500/30'
                              : 'bg-rose-500/15 text-rose-200 border border-rose-500/30'
                          }`}
                        >
                          <span>{supportFeedback.text}</span>
                          {supportFeedback.previewUrl && (
                            <a
                              href={supportFeedback.previewUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-bold text-orange-300 underline"
                            >
                              <span>{translate(currentLang, 'openEmailPreviewBtn')}</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2.5">
                    {!isGuest ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenAuth();
                          }}
                          className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                        >
                          <Settings className="w-3.5 h-3.5 text-orange-400" />
                          <span>{translate(currentLang, 'googleAccountHandleBtn')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            sound.playSFX('laser');
                            if (onLogout) {
                              await onLogout();
                            }
                            onClose();
                          }}
                          className="px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-600 border border-rose-500/40 text-rose-200 hover:text-white text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>{translate(currentLang, 'authLogoutBtn')}</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAuth();
                        }}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-black text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>{translate(currentLang, 'googleSignInBtn')}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Stats Row + Live 10k Milestone */}
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="py-2.5 px-3 bg-neutral-900 rounded-2xl border border-white/10">
                <div className="text-lg font-extrabold text-white tabular-nums">{displayedPosts.length}</div>
                <div className="text-[11px] text-slate-400">{translate(currentLang, 'profilePostsTab')}</div>
              </div>
              <div className="py-2.5 px-3 bg-neutral-900 rounded-2xl border border-orange-500/25">
                <div className="text-lg font-extrabold text-orange-400 tabular-nums">
                  {followersCount.toLocaleString(currentLang)}
                </div>
                <div className="text-[11px] text-slate-400">{translate(currentLang, 'profileFollowersLabel')}</div>
              </div>
              <div className="py-2.5 px-3 bg-neutral-900 rounded-2xl border border-white/10">
                <div className="text-lg font-extrabold text-amber-300 tabular-nums">
                  {isViewingOtherCreator ? 1 : effectiveFollowing.length}
                </div>
                <div className="text-[11px] text-slate-400">{translate(currentLang, 'profileFollowingLabel')}</div>
              </div>
              <div className="py-2.5 px-3 bg-neutral-900 rounded-2xl border border-white/10">
                <div className="text-lg font-extrabold text-rose-400 tabular-nums">
                  {totalLikesCount.toLocaleString(currentLang)}
                </div>
                <div className="text-[11px] text-slate-400">{translate(currentLang, 'likesReceivedLabel')}</div>
              </div>
              <div className="col-span-2 sm:col-span-1 py-2.5 px-3 bg-neutral-900 rounded-2xl border border-white/10">
                <div className="text-lg font-extrabold text-cyan-300 tabular-nums">
                  {storage.formatViews(totalViewsCount)}
                </div>
                <div className="text-[11px] text-slate-400">{translate(currentLang, 'totalViewsLabel')}</div>
              </div>
            </div>

            {/* Live 10 000 Followers Progress + Strictly Subscription Strip (never mixed with Ads) */}
            {!isViewingOtherCreator && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="p-3 rounded-2xl bg-neutral-900/90 border border-white/10 flex flex-col justify-center gap-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white flex items-center gap-1.5">
                      <Radio className="w-3.5 h-3.5 text-rose-400" />
                      <span>{translate(currentLang, 'liveAccessTitle')}</span>
                    </span>
                    <span className="font-mono text-[11px] text-orange-300 tabular-nums">
                      {translateVars(currentLang, 'followersProgressLabel', { count: followersCount.toLocaleString(currentLang) })}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-rose-500 to-orange-400 rounded-full transition-all"
                      style={{ width: `${liveMilestonePct}%` }}
                    />
                  </div>
                </div>

                {subscriptionState && onOpenSubscriptions && (
                  <div className="p-3 rounded-2xl bg-gradient-to-r from-orange-500/15 via-neutral-900 to-neutral-900 border border-orange-500/30 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <Crown className="w-4 h-4 text-amber-400 shrink-0" />
                      <div className="text-xs min-w-0">
                        <span className="font-bold text-white block truncate">
                          {SUBSCRIPTION_PLANS[subscriptionState.plan].name}
                        </span>
                        <span className="text-[11px] text-slate-400 block truncate">
                          {translateVars(currentLang, 'gamesShortCount', {
                            rem: getQuotaStats(subscriptionState, 'game').remaining,
                            lim: getQuotaStats(subscriptionState, 'game').limit,
                          })}{' '}
                          ·{' '}
                          {translateVars(currentLang, 'filtersShortCount', {
                            rem: getQuotaStats(subscriptionState, 'filter').remaining,
                            lim: getQuotaStats(subscriptionState, 'filter').limit,
                          })}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSubscriptions();
                      }}
                      className="px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-black text-xs font-extrabold cursor-pointer transition-colors shrink-0"
                    >
                      {translate(currentLang, 'mySubscriptionBtn')}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Creator Level Badge & Referral (+3 Bonus Creations) */}
            {!isViewingOtherCreator && !isGuest && engagementData && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="p-3 rounded-2xl bg-neutral-900/90 border border-amber-500/25 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
                      <Award className="w-4 h-4 text-amber-400" />
                      <span>{translate(currentLang, 'creatorRankTitle')}</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-[10px] font-extrabold text-amber-200 flex items-center gap-1">
                      <span>{engagementData.creatorLevel.label}</span>
                    </span>
                  </div>
                  {engagementData.creatorLevel.nextXp ? (
                    <>
                      <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-amber-400 to-orange-500 rounded-full transition-all"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(
                                8,
                                Math.round(
                                  ((engagementData.xp - engagementData.creatorLevel.minXp) /
                                    Math.max(1, engagementData.creatorLevel.nextXp - engagementData.creatorLevel.minXp)) *
                                    100
                                )
                              )
                            )}%`,
                          }}
                        />
                      </div>
                      <p className="text-[10px] text-slate-400">
                        {translateVars(currentLang, 'xpNextRankLine', {
                          xp: engagementData.xp,
                          next: engagementData.creatorLevel.nextLabel || '',
                          nextXp: engagementData.creatorLevel.nextXp,
                        })}
                      </p>
                    </>
                  ) : (
                    <p className="text-[10px] text-amber-300 font-semibold">
                      {translateVars(currentLang, 'xpMaxRankLine', { xp: engagementData.xp })}
                    </p>
                  )}
                </div>

                <div className="p-3 rounded-2xl bg-neutral-900/90 border border-emerald-500/25 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
                      <Gift className="w-4 h-4 text-emerald-400" />
                      <span>{translate(currentLang, 'referralBonusTitle')}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(engagementData.referralCode).catch(() => {});
                        setCopiedReferral(true);
                        sound.playSFX('coin');
                        setTimeout(() => setCopiedReferral(false), 2000);
                      }}
                      className="px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-[10px] font-mono font-bold text-emerald-200 flex items-center gap-1 cursor-pointer"
                    >
                      {copiedReferral ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedReferral ? translate(currentLang, 'copiedShort') : engagementData.referralCode}</span>
                    </button>
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {translateVars(currentLang, 'referralSummaryLine', {
                      count: engagementData.referredCount,
                      bonus: engagementData.referralBonusCreations,
                    })}
                  </div>
                  {!engagementData.claimedByCode && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={referralInputCode}
                        onChange={(e) => setReferralInputCode(e.target.value.toUpperCase())}
                        placeholder={translate(currentLang, 'friendCodePlaceholder')}
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-black/60 border border-white/15 text-[11px] text-white font-mono placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                      />
                      <button
                        type="button"
                        disabled={claimingReferral || !referralInputCode.trim()}
                        onClick={async () => {
                          setClaimingReferral(true);
                          try {
                            const token = await getFirebaseIdToken().catch(() => null);
                            const userKey = currentUser.firebaseUid || currentUser.username;
                            const res = await fetch('/api/engagement/referral/claim', {
                              method: 'POST',
                              headers: {
                                'Content-Type': 'application/json',
                                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                                ...(currentUser.firebaseUid ? { 'x-user-uid': currentUser.firebaseUid } : {}),
                                ...(currentUser.username ? { 'x-username': currentUser.username } : {}),
                              },
                              body: JSON.stringify({
                                uid: currentUser.firebaseUid || '',
                                userKey,
                                username: currentUser.username,
                                code: referralInputCode.trim(),
                              }),
                            });
                            const data = await res.json();
                            if (!res.ok) {
                              setProfileFeedback({ type: 'error', text: data?.error || translate(currentLang, 'errInvalidCode') });
                              return;
                            }
                            if (data?.summary) setEngagementData(data.summary);
                            if (data?.quotaState && onQuotaStateSync) {
                              onQuotaStateSync(data.quotaState);
                            }
                            setReferralInputCode('');
                            sound.playSFX('levelup');
                            setProfileFeedback({
                              type: 'success',
                              text: translate(currentLang, 'referralActivatedToast'),
                            });
                          } finally {
                            setClaimingReferral(false);
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-black text-[11px] font-extrabold cursor-pointer shrink-0"
                      >
                        {claimingReferral ? '...' : translate(currentLang, 'validateBtn')}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Creator Analytics Card & Supporter Donations Escrow (Own Profile) */}
            {!isViewingOtherCreator && !isGuest && (userPosts.length > 0 || (creatorWalletStats !== null && !isOwnerAccount(currentUser))) && (() => {
              const totalComments = userPosts.reduce((s, p) => s + (p.commentsCount || 0), 0);
              const totalShares = userPosts.reduce((s, p) => s + (p.sharesCount || 0), 0);
              const engRate = totalViewsCount > 0
                ? (((totalLikesCount + totalComments + totalShares) / totalViewsCount) * 100).toFixed(1)
                : '0.0';
              const topPost = [...userPosts].sort((a, b) => (b.likes + (b.views || 0)) - (a.likes + (a.views || 0)))[0];
              return (
                <div className="mt-3 p-3.5 rounded-2xl bg-neutral-900/90 border border-cyan-500/25 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
                      <BarChart3 className="w-4 h-4 text-cyan-400" />
                      <span>{translate(currentLang, 'creatorAnalyticsTitle')}</span>
                    </span>
                    {userPosts.length > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/35 text-[10px] font-bold text-cyan-300">
                        {translateVars(currentLang, 'engagementRateLabel', { rate: engRate })}
                      </span>
                    )}
                  </div>
                  {userPosts.length > 0 && (
                    <>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="p-2 rounded-xl bg-black/50 border border-white/10">
                          <div className="text-sm font-black text-white tabular-nums">{totalLikesCount}</div>
                          <div className="text-[10px] text-slate-400">{translate(currentLang, 'likesStatLabel')}</div>
                        </div>
                        <div className="p-2 rounded-xl bg-black/50 border border-white/10">
                          <div className="text-sm font-black text-white tabular-nums">{totalComments}</div>
                          <div className="text-[10px] text-slate-400">{translate(currentLang, 'commentsStatLabel')}</div>
                        </div>
                        <div className="p-2 rounded-xl bg-black/50 border border-white/10">
                          <div className="text-sm font-black text-white tabular-nums">{totalShares}</div>
                          <div className="text-[10px] text-slate-400">{translate(currentLang, 'sharesStatLabel')}</div>
                        </div>
                      </div>
                      {topPost && (
                        <div className="px-2.5 py-2 rounded-xl bg-black/45 border border-white/10 flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-slate-300 truncate">
                            🏆 {translate(currentLang, 'topPostLabel')}{' '}
                            <strong className="text-white">
                              {topPost.title ? localizeTitleAndText(topPost.title, currentLang) : translate(currentLang, 'creationFallbackTitle')}
                            </strong>
                          </span>
                          <span className="text-orange-300 font-mono shrink-0">
                            {topPost.likes} ❤️ · {storage.formatViews(topPost.views || 1)} 👁️
                          </span>
                        </div>
                      )}
                      <WeeklyWatchStatsD3
                        currentLang={currentLang}
                        currentUser={currentUser}
                        compact
                      />
                    </>
                  )}
                  {!isOwnerAccount(currentUser) && creatorWalletStats && currentUser.username && (
                    <CreatorEscrowPayoutPanel
                      username={currentUser.username}
                      userEmail={currentUser.email}
                      defaultHolderName={currentUser.name && currentUser.provider !== 'guest' ? currentUser.name : ''}
                      walletSummary={creatorWalletStats}
                      currencyCode={tipGeoCurrency}
                      currentLang={currentLang}
                      compact
                      onUpdated={(nextSummary, toastMessage) => {
                        setCreatorWalletStats((prev) => (prev ? { ...prev, ...nextSummary } : prev));
                        if (toastMessage) {
                          setProfileFeedback({ type: 'success', text: toastMessage });
                        }
                        void loadCreatorWalletStats();
                      }}
                    />
                  )}
                </div>
              );
            })()}

            {/* Algorithm & Personalization Controls + Detected Interests (Hidden from inline Profile view, preserved in Settings & engine) */}
            {showInlineAlgoAndInfraCards && !isViewingOtherCreator && (
              <div className="mt-3 p-3.5 rounded-2xl bg-neutral-900/90 border border-white/10 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
                    <Sliders className="w-4 h-4 text-orange-400" />
                    <span>{translate(currentLang, 'algoSectionTitle')}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !personalizationEnabled;
                      storage.setPersonalizationEnabled(next);
                      setPersonalizationEnabled(next);
                      sound.playSFX('coin');
                      if (currentUser.username) {
                        authFetch('/api/users/preferences', {
                          method: 'PUT',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            uid: currentUser.firebaseUid || currentUser.id,
                            username: currentUser.username,
                            personalizationEnabled: next,
                          }),
                        }).catch(() => {});
                      }
                      setProfileFeedback({
                        type: 'success',
                        text: next
                          ? translate(currentLang, 'algoEnabledLabel')
                          : translate(currentLang, 'algoPausedLabel'),
                      });
                    }}
                    className={`px-3 py-1 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
                      personalizationEnabled
                        ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                        : 'bg-white/10 border-white/15 text-slate-300'
                    }`}
                  >
                    {personalizationEnabled
                      ? translate(currentLang, 'algoEnabledLabel')
                      : translate(currentLang, 'algoPausedLabel')}
                  </button>
                </div>

                {(interestSnapshot.topTopics.length > 0 || interestSnapshot.topCats.length > 0) && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] text-slate-400">
                      {translate(currentLang, 'algoTopInterests')} :
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {interestSnapshot.topTopics.map(([topic, score]) => (
                        <span
                          key={`t_${topic}`}
                          className="px-2 py-0.5 rounded-lg bg-orange-500/15 border border-orange-400/35 text-[11px] font-semibold text-orange-200 tabular-nums"
                        >
                          {topic} · {Math.round(score)}
                        </span>
                      ))}
                      {interestSnapshot.topCats.map(([cat, score]) => (
                        <span
                          key={`c_${cat}`}
                          className="px-2 py-0.5 rounded-lg bg-cyan-500/15 border border-cyan-400/35 text-[11px] font-semibold text-cyan-200 tabular-nums"
                        >
                          {cat} · {Math.round(score)}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {(preferredKeywords.length > 0 || blockedKeywords.length > 0) && (
                  <div className="space-y-1.5 pt-1 border-t border-white/10">
                    {preferredKeywords.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-emerald-300 flex items-center gap-1">
                          <ThumbsUp className="w-3 h-3" />
                          <span>{translate(currentLang, 'kwToRecommendColon')}</span>
                        </span>
                        {preferredKeywords.map((kw) => (
                          <span
                            key={`card_pref_${kw}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-[11px] font-semibold text-emerald-200"
                          >
                            <span>{kw}</span>
                            <button
                              type="button"
                              onClick={() => handleRemovePreferredKeyword(kw)}
                              className="hover:text-white cursor-pointer"
                              aria-label={translateVars(currentLang, 'kwRemoveAria', { kw })}
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                    {blockedKeywords.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-rose-300 flex items-center gap-1">
                          <ThumbsDown className="w-3 h-3" />
                          <span>{translate(currentLang, 'kwHiddenColon')}</span>
                        </span>
                        {blockedKeywords.map((kw) => (
                          <span
                            key={`card_blk_${kw}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-500/15 border border-rose-400/35 text-[11px] font-semibold text-rose-200"
                          >
                            <span>{kw}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveBlockedKeyword(kw)}
                              className="hover:text-white cursor-pointer"
                              aria-label={translateVars(currentLang, 'kwReallowAria', { kw })}
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      sound.playSFX('laser');
                      setIsEditingProfile(false);
                      setIsEditingBanner(false);
                      setIsSettingsOpen(true);
                      setTimeout(() => {
                        settingsDrawerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 60);
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 border border-orange-400/40 text-[11px] font-bold text-orange-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sliders className="w-3 h-3" />
                    <span>{translate(currentLang, 'manageKeywordsSettingsBtn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      storage.resetInterestProfile();
                      setInterestRevision((r) => r + 1);
                      sound.playSFX('laser');
                      setProfileFeedback({
                        type: 'success',
                        text: translate(currentLang, 'algoResetBtn') + ' ✓',
                      });
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3 text-orange-400" />
                    <span>{translate(currentLang, 'algoResetBtn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      storage.clearWatchProgress();
                      sound.playSFX('laser');
                      setProfileFeedback({
                        type: 'success',
                        text: translate(currentLang, 'algoClearWatchBtn') + ' ✓',
                      });
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3 text-cyan-400" />
                    <span>{translate(currentLang, 'algoClearWatchBtn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playSFX('coin');
                      const snap = storage.exportUserDataSnapshot();
                      const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `multiscroll_data_${currentUser.username || 'user'}.json`;
                      a.click();
                      setTimeout(() => URL.revokeObjectURL(url), 1000);
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-[11px] font-bold text-cyan-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>{translate(currentLang, 'algoExportDataBtn')}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Server Cluster, CDN & Cloud Backups Monitor (Hidden from inline Profile view, preserved in backend/state) */}
            {showInlineAlgoAndInfraCards && !isViewingOtherCreator && infraStatus && (
              <div className="mt-3 p-3.5 rounded-2xl bg-neutral-900/90 border border-white/10 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
                    <Server className="w-4 h-4 text-emerald-400" />
                    <span>{translate(currentLang, 'infraHealthTitle')}</span>
                  </span>
                  <span className="text-[11px] font-mono text-emerald-300 tabular-nums">
                    {translateVars(currentLang, 'infraNodesStatus', {
                      healthy: Array.isArray(infraStatus.infra?.scalableClusterNodes)
                        ? infraStatus.infra.scalableClusterNodes.filter((n: any) => n.status === 'healthy').length
                        : infraStatus.infra?.healthyNodes ?? 4,
                      total: Array.isArray(infraStatus.infra?.scalableClusterNodes)
                        ? infraStatus.infra.scalableClusterNodes.length
                        : infraStatus.infra?.totalNodes ?? 4,
                      cdn: infraStatus.infra?.cdnCacheEntries ?? infraStatus.infra?.hotCacheEntries ?? 0,
                    })}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  <div className="p-2 rounded-xl bg-black/50 border border-white/10">
                    <div className="text-slate-400">{translate(currentLang, 'infraCloudPostsLabel')}</div>
                    <div className="text-sm font-bold text-white tabular-nums">{infraStatus.postsStored ?? 0}</div>
                  </div>
                  <div className="p-2 rounded-xl bg-black/50 border border-white/10">
                    <div className="text-slate-400">{translate(currentLang, 'storiesTitle')}</div>
                    <div className="text-sm font-bold text-cyan-300 tabular-nums">{infraStatus.storiesActive ?? 0}</div>
                  </div>
                  <div className="p-2 rounded-xl bg-black/50 border border-white/10">
                    <div className="text-slate-400">{translate(currentLang, 'infraCdnMediaLabel')}</div>
                    <div className="text-sm font-bold text-orange-300 tabular-nums">
                      {infraStatus.storage?.uploadsCount ?? 0}
                    </div>
                  </div>
                  <div className="p-2 rounded-xl bg-black/50 border border-white/10 flex items-center justify-between gap-1">
                    <div>
                      <div className="text-slate-400">{translate(currentLang, 'infraStorageLabel')}</div>
                      <div className="text-sm font-bold text-emerald-300 tabular-nums">
                        {typeof infraStatus.storage?.uploadsMb === 'number'
                          ? `${infraStatus.storage.uploadsMb} MB`
                          : `${Math.round(((infraStatus.storage?.totalBytes || 0) / (1024 * 1024)) * 10) / 10} MB`}
                      </div>
                    </div>
                    <HardDrive className="w-4 h-4 text-emerald-400 shrink-0" />
                  </div>
                </div>

                {isOwnerAdmin && (
                  <div className="pt-2 border-t border-white/10 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[11px] font-bold text-slate-300">
                        {translateVars(currentLang, 'infraBackupsCount', { n: backupsList.length })}
                      </span>
                      <button
                        type="button"
                        disabled={runningBackup}
                        onClick={async () => {
                          setRunningBackup(true);
                          try {
                            const token = await getFirebaseIdToken();
                            const r = await fetch('/api/admin/backups/run', {
                              method: 'POST',
                              headers: token ? { Authorization: `Bearer ${token}` } : {},
                            });
                            if (r.ok) {
                              await loadInfraAndBackups();
                              sound.playSFX('coin');
                              setProfileFeedback({
                                type: 'success',
                                text: translate(currentLang, 'infraBackupCreatedToast'),
                              });
                            }
                          } finally {
                            setRunningBackup(false);
                          }
                        }}
                        className="px-3 py-1 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        {runningBackup ? '...' : translate(currentLang, 'infraTriggerBackupBtn')}
                      </button>
                    </div>
                    {backupsList.length > 0 && (
                      <div className="space-y-1 max-h-28 overflow-y-auto no-scrollbar">
                        {backupsList.slice(0, 5).map((bk) => (
                          <div
                            key={bk.id}
                            className="px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 flex items-center justify-between gap-2 text-[11px]"
                          >
                            <span className="font-mono text-slate-300 truncate">{bk.id}</span>
                            <button
                              type="button"
                              disabled={restoringBackupId === bk.id}
                              onClick={async () => {
                                setRestoringBackupId(bk.id);
                                try {
                                  const token = await getFirebaseIdToken();
                                  const r = await fetch('/api/admin/backups/restore', {
                                    method: 'POST',
                                    headers: {
                                      'Content-Type': 'application/json',
                                      ...(token ? { Authorization: `Bearer ${token}` } : {}),
                                    },
                                    body: JSON.stringify({ backupId: bk.id }),
                                  });
                                  if (r.ok) {
                                    sound.playSFX('coin');
                                    setProfileFeedback({
                                      type: 'success',
                                      text: translateVars(currentLang, 'infraSnapshotRestoredToast', { id: bk.id }),
                                    });
                                  }
                                } finally {
                                  setRestoringBackupId(null);
                                }
                              }}
                              className="px-2 py-0.5 rounded bg-white/10 hover:bg-orange-500 hover:text-black text-orange-200 font-semibold cursor-pointer shrink-0"
                            >
                              {restoringBackupId === bk.id ? '...' : translate(currentLang, 'infraRestoreBtn')}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Owner Moderation Queue & Exclusive Admin Controls */}
            {isOwnerAdmin && !isViewingOtherCreator && (
              <div className="mt-3 p-3.5 rounded-2xl bg-rose-950/25 border border-rose-500/35 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-rose-400" />
                    <span className="text-xs font-extrabold text-white">
                      {translateVars(currentLang, 'moderationSectionTitle', {
                        n: ownerReports.filter((r) => r.status === 'open').length,
                      })}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {onPurgePosts && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!confirmPurgeFeed) {
                            setConfirmPurgeFeed(true);
                            return;
                          }
                          setConfirmPurgeFeed(false);
                          await onPurgePosts();
                          setProfileFeedback({
                            type: 'success',
                            text: translate(currentLang, 'feedPurgedToast'),
                          });
                        }}
                        className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                          confirmPurgeFeed
                            ? 'bg-rose-600 text-white border-rose-300'
                            : 'bg-rose-500/20 hover:bg-rose-600 text-rose-200 hover:text-white border-rose-400/40'
                        }`}
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>
                          {confirmPurgeFeed
                            ? translate(currentLang, 'confirmClearFeedBtn')
                            : translate(currentLang, 'clearFeedBtn')}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={loadOwnerReports}
                      disabled={loadingReports}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-white flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${loadingReports ? 'animate-spin' : ''}`} />
                      <span>{translate(currentLang, 'refreshBtn')}</span>
                    </button>
                  </div>
                </div>

                {/* Owner Ban / Unban Accounts Box */}
                {(onBanUser || onUnbanUser) && (
                  <div className="p-2.5 rounded-xl bg-black/45 border border-white/10 space-y-2">
                    <div className="text-[11px] font-bold text-rose-200 flex items-center gap-1.5">
                      <Ban className="w-3.5 h-3.5 text-rose-400" />
                      <span>{translate(currentLang, 'banUnbanSectionTitle')}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <input
                        type="text"
                        value={banInputUsername}
                        onChange={(e) => setBanInputUsername(e.target.value)}
                        placeholder={translate(currentLang, 'banPlaceholderHandle')}
                        className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-white/15 text-xs text-white focus:outline-none focus:border-rose-400"
                      />
                      <input
                        type="text"
                        value={banInputReason}
                        onChange={(e) => setBanInputReason(e.target.value)}
                        placeholder={translate(currentLang, 'banPlaceholderReason')}
                        className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-white/15 text-xs text-white focus:outline-none focus:border-rose-400"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const target = banInputUsername.trim().replace(/^@+/, '');
                          if (!target || !onBanUser) return;
                          await onBanUser(target, undefined, banInputReason.trim() || translate(currentLang, 'bannedByModReason'));
                          setBanInputUsername('');
                          setBanInputReason('');
                          await loadOwnerReports();
                          setProfileFeedback({
                            type: 'success',
                            text: translateVars(currentLang, 'userBannedWithPostsToast', { username: target }),
                          });
                        }}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                      >
                        {translate(currentLang, 'banBtn')}
                      </button>
                    </div>

                    {(() => {
                      const mergedBans = new Map<string, { username: string; reason?: string }>();
                      ownerBannedList.forEach((b) => {
                        if (b?.username) mergedBans.set(b.username.toLowerCase(), b);
                      });
                      bannedUsernames.forEach((u) => {
                        const k = u.trim().toLowerCase().replace(/^@+/, '');
                        if (k && !mergedBans.has(k)) mergedBans.set(k, { username: k });
                      });
                      const list = Array.from(mergedBans.values());
                      if (list.length === 0) return null;
                      return (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {list.map((b) => (
                            <button
                              key={b.username}
                              type="button"
                              onClick={async () => {
                                await onUnbanUser?.(b.username);
                                await loadOwnerReports();
                                setProfileFeedback({
                                  type: 'success',
                                  text: translateVars(currentLang, 'userUnbannedToast', { username: b.username }),
                                });
                              }}
                              title={b.reason || translate(currentLang, 'unbanTooltip')}
                              className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-emerald-500/20 border border-rose-400/35 hover:border-emerald-400/45 text-[11px] font-semibold text-rose-200 hover:text-emerald-200 flex items-center gap-1 cursor-pointer"
                            >
                              <span>@{b.username}</span>
                              <span className="text-[10px] opacity-80">{translate(currentLang, 'unbanChipHint')}</span>
                            </button>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                )}

                {ownerReports.length === 0 ? (
                  <p className="text-[11px] text-slate-400">
                    {translate(currentLang, 'noReportsMsg')}
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-44 overflow-y-auto no-scrollbar">
                    {ownerReports.slice(0, 15).map((rep) => (
                      <div
                        key={rep.id}
                        className="p-2.5 rounded-xl bg-black/55 border border-white/10 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">
                            [{rep.targetType}] {rep.targetId}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {translateVars(currentLang, 'reportedByLine', {
                              username: rep.reporterUsername,
                              reason: rep.reason,
                            })}
                          </div>
                        </div>
                        {rep.status === 'open' ? (
                          <div className="flex items-center gap-1 shrink-0">
                            {rep.targetType === 'post' && (
                              <button
                                type="button"
                                onClick={() => handleResolveOwnerReport(rep, 'resolved', true)}
                                className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer"
                              >
                                {translate(currentLang, 'deletePostBtn')}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleResolveOwnerReport(rep, 'dismissed', false)}
                              className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 text-[10px] font-bold cursor-pointer"
                            >
                              {translate(currentLang, 'ignoreBtn')}
                            </button>
                          </div>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] text-slate-400 shrink-0">
                            {rep.status === 'resolved'
                              ? translate(currentLang, 'statusResolved')
                              : translate(currentLang, 'statusIgnored')}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {quarantinedPosts.length > 0 && (
                  <div className="pt-2 border-t border-rose-500/25 space-y-2">
                    <div className="text-[11px] font-bold text-amber-200 flex items-center justify-between">
                      <span>{translateVars(currentLang, 'quarantinedPostsTitle', { n: quarantinedPosts.length })}</span>
                      <span className="text-[10px] text-slate-400 font-normal">{translate(currentLang, 'managedByOwnerLabel')}</span>
                    </div>
                    <div className="space-y-1.5 max-h-36 overflow-y-auto no-scrollbar">
                      {quarantinedPosts.map((qp) => (
                        <div
                          key={qp.id}
                          className="p-2 rounded-xl bg-black/55 border border-amber-500/30 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate">
                              {(qp.title ? localizeTitleAndText(qp.title, currentLang) : qp.id)} (@{qp.author?.username || 'creator'})
                            </div>
                            <div className="text-[10px] text-amber-300 truncate">
                              {qp.quarantineReason || translate(currentLang, 'communityQuarantineFallback')}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              const token = await getFirebaseIdToken();
                              const res = await fetch(`/api/moderation/posts/${encodeURIComponent(qp.id)}/restore`, {
                                method: 'POST',
                                headers: token ? { Authorization: `Bearer ${token}` } : {},
                              });
                              if (res.ok) {
                                const data = await res.json();
                                setQuarantinedPosts((prev) => prev.filter((x) => x.id !== qp.id));
                                if (data?.post) onPostRestored?.(data.post as MediaItem);
                                sound.playSFX('coin');
                                setProfileFeedback({ type: 'success', text: translate(currentLang, 'postRestoredToast') });
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-200 hover:text-black border border-emerald-400/40 text-[10px] font-bold cursor-pointer shrink-0"
                          >
                            {translate(currentLang, 'restoreBtn')}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {prodReadiness && (
                  <div className="pt-2.5 border-t border-white/10 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="text-[11px] font-extrabold text-white flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400" />
                        <span>État de mise en production (Variables &amp; Services)</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !showErrorsPanel;
                          setShowErrorsPanel(next);
                          if (next) void loadOwnerErrors();
                        }}
                        className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[10px] font-bold text-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <Activity className="w-3 h-3 text-cyan-400" />
                        <span>Erreurs prod ({prodReadiness.recentErrorCount ?? recentErrors.length})</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[10px]">
                      {[
                        { label: 'Base Cloud SQL', ok: Boolean(prodReadiness.postgresCloudSql), opt: prodReadiness.postgresCloudSql ? 'PostgreSQL' : 'Local' },
                        { label: 'Règles Storage', ok: Boolean(prodReadiness.storageRulesReady), opt: prodReadiness.storageRulesReady ? '100 Mo KYC' : 'À configurer' },
                        { label: 'Stripe Paiements', ok: prodReadiness.stripeLive, opt: !prodReadiness.stripeLive ? 'Sandbox' : 'Live' },
                        { label: 'Stripe Connect', ok: Boolean(prodReadiness.stripeConnectReady), opt: prodReadiness.stripeConnectReady ? 'Express KYC' : 'Sandbox' },
                        { label: 'Webhooks Stripe', ok: prodReadiness.stripeWebhook, opt: !prodReadiness.stripeWebhook ? 'À configurer' : 'Signé' },
                        { label: 'E-mails SMTP', ok: prodReadiness.smtpLive, opt: !prodReadiness.smtpLive ? 'Aperçu' : 'Live' },
                        { label: 'Web Push VAPID', ok: prodReadiness.webPushVapid, opt: !prodReadiness.webPushVapid ? 'Clés requises' : `${prodReadiness.webPushSubscribers} ab.` },
                        { label: 'Appels TURN NAT', ok: prodReadiness.webrtcTurnRelay, opt: !prodReadiness.webrtcTurnRelay ? 'STUN seul' : 'TURN actif' },
                        { label: 'App Mobile / TWA', ok: Boolean(prodReadiness.mobilePackagingReady), opt: prodReadiness.mobilePackagingReady ? 'Capacitor' : 'PWA' },
                      ].map((row) => (
                        <div
                          key={row.label}
                          className={`px-2 py-1.5 rounded-lg border flex items-center justify-between gap-1 ${
                            row.ok
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                          }`}
                        >
                          <span className="truncate font-semibold">{row.label}</span>
                          <span className="font-mono shrink-0">{row.opt}</span>
                        </div>
                      ))}
                    </div>

                    {showErrorsPanel && (
                      <div className="p-2.5 rounded-xl bg-black/60 border border-white/10 space-y-1.5 max-h-44 overflow-y-auto no-scrollbar">
                        <div className="flex items-center justify-between text-[10px] text-slate-300 font-bold">
                          <span>Journal télémétrie temps réel</span>
                          <button
                            type="button"
                            onClick={() => void loadOwnerErrors()}
                            className="text-cyan-300 hover:text-cyan-200 flex items-center gap-1 cursor-pointer"
                          >
                            <RefreshCw className={`w-3 h-3 ${loadingErrors ? 'animate-spin' : ''}`} />
                            <span>Actualiser</span>
                          </button>
                        </div>
                        {recentErrors.length === 0 ? (
                          <div className="text-[10px] text-emerald-300 py-1">
                            Aucune erreur enregistrée récemment.
                          </div>
                        ) : (
                          recentErrors.slice(0, 15).map((errItem) => (
                            <div
                              key={errItem.id}
                              className="p-1.5 rounded-lg bg-neutral-950/90 border border-white/10 text-[10px] space-y-0.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono font-bold text-amber-300">
                                  [{errItem.source}/{errItem.level}] {errItem.route || '/'}
                                </span>
                                <span className="text-[9px] text-slate-400">
                                  {new Date(errItem.createdAt).toLocaleString()}
                                </span>
                              </div>
                              <div className="text-slate-200 break-words">{errItem.message}</div>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Guest Read-Only Notice */}
            {!isViewingOtherCreator && isGuest && (
              <div className="mt-3 p-3 rounded-2xl bg-orange-500/10 border border-orange-500/30 flex items-center gap-2.5 text-xs text-orange-200">
                <Eye className="w-4 h-4 text-orange-400 shrink-0" />
                <span>
                  {translate(currentLang, 'guestReadOnlyBanner')}
                </span>
              </div>
            )}

            {/* Creator Connect Actions */}
            {isViewingOtherCreator && (
              <div className="mt-3.5 space-y-2.5">
                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={handleSendFriendRequest}
                    disabled={friendReqSent}
                    className={`min-h-[44px] py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      friendReqSent
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                        : 'bg-white/10 hover:bg-white/15 text-white border-white/15'
                    }`}
                  >
                    {friendReqSent ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>{translate(currentLang, 'friendReqSentBtn')}</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5 text-orange-400" />
                        <span>{locAddFriendLabel}</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={handleMessageCreator}
                    className="min-h-[44px] py-2 px-3 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:opacity-95 text-black text-xs font-bold flex items-center justify-center gap-1.5 shadow-md shadow-orange-500/20 cursor-pointer active:scale-95 transition-all"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>{translate(currentLang, 'creatorMessageBtn')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (isGuest) {
                        onOpenAuth();
                        return;
                      }
                      sound.playSFX('coin');
                      setIsCreatorTipOpen((prev) => {
                        const next = !prev;
                        if (next) {
                          setTimeout(() => {
                            creatorTipSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                          }, 80);
                        }
                        return next;
                      });
                    }}
                    className="min-h-[44px] py-2 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                  >
                    <Gift className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{translate(currentLang, 'supportCreatorBtn')}</span>
                  </button>
                </div>

                {isCreatorTipOpen && selectedCreator && (
                  <div
                    ref={creatorTipSectionRef}
                    className="p-3.5 rounded-2xl bg-neutral-900 border border-emerald-500/35 space-y-3 text-left max-h-[70dvh] overflow-y-auto overscroll-y-contain touch-pan-y smooth-scroll-panel select-text"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-white">
                        {translateVars(currentLang, 'supportCreatorSplitTitle', { username: selectedCreator.username })}
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsCreatorTipOpen(false)}
                        className="text-xs text-slate-400 hover:text-white cursor-pointer"
                      >
                        {translate(currentLang, 'closeLabel')}
                      </button>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {[1, 2, 5, 10].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setCreatorTipEur(amt)}
                          className={`min-h-[40px] rounded-xl border text-xs font-bold cursor-pointer ${
                            creatorTipEur === amt
                              ? 'bg-emerald-500 text-black border-emerald-300'
                              : 'bg-black/50 text-slate-200 border-white/15'
                          }`}
                        >
                          {formatLocalMoney(amt, tipGeoCurrency)}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-[11px] text-slate-300 font-semibold shrink-0">
                        {translate(currentLang, 'freeAmountEurLabel')}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={5000}
                        step="1"
                        value={creatorTipEur}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v)) {
                            setCreatorTipEur(Math.max(1, Math.min(5000, Math.round(v * 100) / 100)));
                          }
                        }}
                        className="w-28 px-2.5 py-1.5 rounded-xl bg-black/50 border border-white/15 text-xs text-white font-mono focus:outline-none focus:border-emerald-400 select-text"
                      />
                    </div>
                    <input
                      type="text"
                      maxLength={140}
                      value={creatorTipMsg}
                      onChange={(e) => setCreatorTipMsg(e.target.value)}
                      placeholder={translate(currentLang, 'messageOptionalPlaceholder')}
                      className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-sm sm:text-xs text-white focus:outline-none focus:border-emerald-400 select-text"
                    />
                    <BankCardCheckoutBox
                      title={translateVars(currentLang, 'tipToCreatorTitle', { username: selectedCreator.username })}
                      subtitle={translate(currentLang, 'localSecurePaymentSub')}
                      amountEur={creatorTipEur}
                      purpose="creator_tip"
                      uid={currentUser.firebaseUid || currentUser.id}
                      username={currentUser.username}
                      payerEmail={currentUser.email || 'client@multiscroll.app'}
                      description={translateVars(currentLang, 'creatorTransferDesc', { username: selectedCreator.username })}
                      defaultHolderName={currentUser.name || ''}
                      currencyCode={tipGeoCurrency}
                      countryCode={tipCountryCode}
                      recipientEmail={`@${selectedCreator.username} · ${PLATFORM_RECIPIENT_LABEL}`}
                      customEndpoint="/api/tips"
                      extraBody={{
                        creatorUsername: selectedCreator.username,
                        message: creatorTipMsg.trim(),
                      }}
                      submitLabel={translateVars(currentLang, 'sendTipBtn', {
                        amount: formatLocalMoney(creatorTipEur, tipGeoCurrency),
                      })}
                      currentLang={currentLang}
                      stripeConfigured={stripeConfigured}
                      onStripeCheckout={onStripeCheckoutTip}
                      onSuccess={() => {
                        setIsCreatorTipOpen(false);
                        setCreatorTipMsg('');
                        sound.playSFX('levelup');
                        setProfileFeedback({
                          type: 'success',
                          text: translateVars(currentLang, 'tipSentToast', {
                            amount: formatLocalMoney(creatorTipEur, tipGeoCurrency),
                            username: selectedCreator.username,
                          }),
                        });
                      }}
                    />
                  </div>
                )}
              </div>
            )}

            {/* Segmented Control Tabs for Own Profile */}
            {!isViewingOtherCreator && (
              <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-1.5 p-1 bg-neutral-900 rounded-2xl border border-white/10 flex-1 overflow-x-auto no-scrollbar">
                  <button
                    onClick={() => {
                      sound.playUiSound('tab');
                      setActiveTab('posts');
                    }}
                    className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      activeTab === 'posts'
                        ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-black shadow-sm font-bold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>
                      {translate(currentLang, 'profilePostsTab')} ({userPosts.length})
                    </span>
                  </button>
                  <button
                    onClick={() => {
                      sound.playUiSound('tab');
                      setActiveTab('reposts');
                    }}
                    className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      activeTab === 'reposts'
                        ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-black shadow-sm font-bold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Repeat2 className="w-3.5 h-3.5" />
                    <span>
                      {translate(currentLang, 'profileRepostsTab')} ({effectiveRepostedItems.length})
                    </span>
                  </button>
                  <button
                    onClick={() => {
                      sound.playUiSound('tab');
                      setActiveTab('favorites');
                    }}
                    className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      activeTab === 'favorites'
                        ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-black shadow-sm font-bold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>
                      {translate(currentLang, 'profileSavedTab')} ({savedItems.length})
                    </span>
                  </button>
                  <button
                    onClick={() => {
                      sound.playUiSound('tab');
                      setActiveTab('following');
                    }}
                    className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      activeTab === 'following'
                        ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-black shadow-sm font-bold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>
                      {translate(currentLang, 'profileFollowingLabel')} ({effectiveFollowing.length})
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* Category Filter Row + Grid/List View Toggle */}
            {(isViewingOtherCreator || activeTab !== 'following') && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                {(activeTab === 'posts' || isViewingOtherCreator) && rawList.length > 0 ? (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 flex-1 min-w-0">
                    {filterChips.map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => {
                          sound.playUiSound('tab');
                          setPostFilter(chip.id);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          postFilter === chip.id
                            ? 'bg-white text-black font-bold'
                            : 'bg-neutral-900 text-slate-300 hover:bg-neutral-800 border border-white/10'
                        }`}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-400 truncate">
                    {profileViewMode === 'grid'
                      ? translate(currentLang, 'profilePhotoGridHint')
                      : !isViewingOtherCreator
                      ? translate(currentLang, 'editTitleOnlyTip')
                      : ''}
                  </div>
                )}

                <div className="flex items-center gap-2 ml-auto shrink-0">
                  {!isViewingOtherCreator && (activeTab === 'posts') && rawList.length > 0 && (
                    <span className="hidden lg:inline text-[11px] text-slate-400 whitespace-nowrap">
                      {translate(currentLang, 'editTitleOnlyTip')}
                    </span>
                  )}
                  <div
                    role="group"
                    aria-label={translate(currentLang, 'profileViewToggleAria')}
                    className="inline-flex items-center p-0.5 rounded-xl bg-neutral-900 border border-white/15"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleProfileViewMode('grid')}
                      aria-pressed={profileViewMode === 'grid'}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                        profileViewMode === 'grid'
                          ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-black shadow-sm'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span>{translate(currentLang, 'profileViewGridBtn')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleProfileViewMode('list')}
                      aria-pressed={profileViewMode === 'list'}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                        profileViewMode === 'list'
                          ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-black shadow-sm'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <List className="w-3.5 h-3.5" />
                      <span>{translate(currentLang, 'profileViewListBtn')}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Posts / Reposts / Favorites / Following Content */}
          <div className="px-5 sm:px-8 py-5 space-y-4">
            {!isViewingOtherCreator && activeTab === 'favorites' && (() => {
              const videoFavoritesCount = savedItems.filter((it) => isVideoFavoriteItem(it)).length;
              const cachedVideoFavCount = savedItems.filter(
                (it) => isVideoFavoriteItem(it) && offlineCachedIds.has(it.id)
              ).length;
              return (
                <div className="rounded-2xl bg-neutral-900/95 border border-white/10 p-3.5 sm:p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                          effectiveOfflineFavEnabled
                            ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                            : 'bg-white/5 border-white/10 text-slate-400'
                        }`}
                      >
                        <HardDrive className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-white">
                          {translate(currentLang, 'offlineFavPanelTitle')}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                          {effectiveOfflineFavEnabled ? (
                            <>
                              <span>
                                {cachedVideoFavCount} / {videoFavoritesCount}{' '}
                                {currentLang === 'fr' ? 'vidéo(s) en cache' : 'video(s) cached'}
                              </span>
                              <span aria-hidden="true" className="mx-1.5">·</span>
                              <span>{formatStorageBytes(offlineCacheBytes, currentLang)}</span>
                              <span aria-hidden="true" className="mx-1.5">·</span>
                              <span>IndexedDB</span>
                            </>
                          ) : (
                            <span>{translate(currentLang, 'offlineFavPanelDescOff')}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      {effectiveOfflineFavEnabled && videoFavoritesCount > 0 && (
                        <button
                          type="button"
                          disabled={offlineSyncing}
                          onClick={() => void handleSyncOfflineFavorites(savedItems)}
                          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-50 border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                        >
                          {offlineSyncing ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-300" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5 text-amber-300" />
                          )}
                          <span className="tabular-nums">
                            {offlineSyncing && offlineSyncProgress
                              ? `${offlineSyncProgress.done}/${offlineSyncProgress.total}`
                              : translate(currentLang, 'offlineFavSyncBtn')}
                          </span>
                        </button>
                      )}
                      {offlineCachedIds.size > 0 && (
                        <button
                          type="button"
                          disabled={offlineSyncing}
                          onClick={() => void handleClearOfflineFavoritesCache()}
                          className="min-h-[40px] px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-50 border border-rose-400/35 text-xs font-semibold text-rose-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{translate(currentLang, 'offlineFavClearBtn')}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        role="switch"
                        aria-checked={effectiveOfflineFavEnabled}
                        onClick={() => void handleToggleOfflineFavoritesSetting()}
                        className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          effectiveOfflineFavEnabled
                            ? 'bg-orange-500 hover:bg-orange-400 text-black border-orange-400'
                            : 'bg-white/10 hover:bg-white/15 text-white border-white/15'
                        }`}
                      >
                        {effectiveOfflineFavEnabled ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                        ) : (
                          <WifiOff className="w-4 h-4 shrink-0 text-slate-300" />
                        )}
                        <span>
                          {effectiveOfflineFavEnabled
                            ? translate(currentLang, 'statusEnabled')
                            : translate(currentLang, 'statusDisabled')}
                        </span>
                      </button>
                    </div>
                  </div>

                  {offlinePreviewItem && (
                    <div
                      ref={offlinePreviewRef}
                      className="pt-3 border-t border-white/10 grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
                    >
                      <div className="md:col-span-6 rounded-xl overflow-hidden bg-black border border-white/10">
                        <video
                          key={`offline_preview_${offlinePreviewItem.item.id}_${offlinePreviewItem.videoUrl}`}
                          src={offlinePreviewItem.videoUrl}
                          poster={offlinePreviewItem.posterUrl || undefined}
                          controls
                          autoPlay
                          playsInline
                          onError={(e) => {
                            const v = e.currentTarget;
                            const cur = v.getAttribute('src') || '';
                            if (v.dataset.fallbackDone) return;
                            if (/^https?:\/\//i.test(cur) && !cur.includes('/api/media-proxy')) {
                              v.dataset.fallbackDone = '1';
                              v.src = `/api/media-proxy?url=${encodeURIComponent(cur)}`;
                            } else if (cur.startsWith('/uploads/')) {
                              v.dataset.fallbackDone = '1';
                              v.src = cur.replace(/^\/uploads\//, '/cdn/media/');
                            } else if (cur.startsWith('/cdn/media/')) {
                              v.dataset.fallbackDone = '1';
                              v.src = cur.replace(/^\/cdn\/media\//, '/uploads/');
                            }
                          }}
                          className="w-full max-h-[260px] object-contain bg-black"
                        />
                      </div>
                      <div className="md:col-span-6 min-w-0 space-y-2.5">
                        <div className="text-sm font-bold text-white truncate">
                          {localizeTitleAndText(offlinePreviewItem.item.title || '', currentLang) ||
                            translate(currentLang, 'exploreDefaultTitle')}
                        </div>
                        <div className="text-xs text-slate-400 flex items-center gap-2 flex-wrap">
                          <span>
                            {offlinePreviewItem.item.author?.name && offlinePreviewItem.item.author.name.trim()
                              ? `${offlinePreviewItem.item.author.name} (@${offlinePreviewItem.item.author.username || 'MultiScroll'})`
                              : `@${offlinePreviewItem.item.author?.username || 'MultiScroll'}`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-300 font-semibold">
                            {translate(currentLang, 'offlineFavReadyLabel')} · IndexedDB
                          </span>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              const target = offlinePreviewItem.item;
                              setOfflinePreviewItem(null);
                              onOpenFeedItem(target);
                              onClose();
                            }}
                            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-black text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>{translate(currentLang, 'offlineFavOpenFeedBtn')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setOfflinePreviewItem(null)}
                            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
                          >
                            {translate(currentLang, 'close')}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
            {selectedStatsPost && (isViewingOtherCreator || activeTab !== 'following') && (
              <div
                ref={statsPanelRef}
                className="rounded-2xl bg-gradient-to-br from-neutral-900 via-neutral-950 to-black border border-orange-500/40 p-3.5 sm:p-4 shadow-2xl space-y-3"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
                  {/* Embedded Published Media Player / Preview */}
                  <div className="lg:col-span-5 rounded-xl overflow-hidden bg-black border border-white/10 relative">
                    {(selectedStatsPost.type === 'video' || selectedStatsPost.category === 'films' || selectedStatsPost.category === 'videos') && selectedStatsPost.mediaUrl ? (
                      <video
                        ref={statsVideoRef}
                        key={selectedStatsPost.id}
                        src={selectedStatsPost.mediaUrl}
                        poster={selectedStatsPost.posterUrl}
                        controls
                        autoPlay
                        playsInline
                        onError={(e) => {
                          const v = e.currentTarget;
                          const cur = v.getAttribute('src') || '';
                          const step = Number(v.dataset.fallbackStep || '0');
                          if (step < 1 && /^https?:\/\//i.test(cur) && !cur.includes('/api/media-proxy')) {
                            v.dataset.fallbackStep = '1';
                            v.src = `/api/media-proxy?url=${encodeURIComponent(cur)}`;
                          } else if (step < 2 && cur.startsWith('/uploads/')) {
                            v.dataset.fallbackStep = '2';
                            v.src = cur.replace(/^\/uploads\//, '/cdn/media/');
                          } else if (step < 2 && cur.startsWith('/cdn/media/')) {
                            v.dataset.fallbackStep = '2';
                            v.src = cur.replace(/^\/cdn\/media\//, '/uploads/');
                          }
                        }}
                        onPlay={() => {
                          lastStatsWatchTickRef.current = performance.now();
                        }}
                        onEnded={() => {
                          const now = performance.now();
                          const deltaMs = Math.max(500, now - lastStatsWatchTickRef.current);
                          lastStatsWatchTickRef.current = now;
                          storage.recordInterestSignal(selectedStatsPost, 'watch_complete', deltaMs, 1);
                        }}
                        className="w-full max-h-[290px] object-contain bg-black"
                      />
                    ) : (
                      <div className="relative aspect-video bg-neutral-950 flex items-center justify-center">
                        <MediaThumbnail
                          item={selectedStatsPost}
                          alt={localizeTitleAndText(selectedStatsPost.title, currentLang)}
                          className="w-full h-full object-contain"
                        />
                        {selectedStatsPost.type === 'audio_track' &&
                          (selectedStatsPost.audioUrl || selectedStatsPost.mediaUrl) && (
                            <div className="absolute inset-x-2 bottom-2 bg-black/80 rounded-lg p-1.5 backdrop-blur-md border border-white/15">
                              <audio
                                controls
                                autoPlay
                                src={selectedStatsPost.audioUrl || selectedStatsPost.mediaUrl}
                                className="w-full h-8"
                              />
                            </div>
                          )}
                      </div>
                    )}
                  </div>

                  {/* D3.js Weekly Watch Time Stats + Publisher Attribution */}
                  <div className="lg:col-span-7 min-w-0">
                    <WeeklyWatchStatsD3
                      post={selectedStatsPost}
                      currentLang={currentLang}
                      currentUser={currentUser}
                      onOpenInFeed={(post) => {
                        onOpenFeedItem(post);
                        onClose();
                      }}
                      onOpenPublisherProfile={(author) => {
                        if (onOpenCreatorProfile) {
                          onOpenCreatorProfile(author);
                        }
                      }}
                      onClose={() => setSelectedStatsPost(null)}
                    />
                  </div>
                </div>
              </div>
            )}

            {!isViewingOtherCreator && activeTab === 'following' ? (
              effectiveFollowing.length === 0 ? (
                <div className="text-center py-12 text-xs text-slate-400 flex flex-col items-center gap-2">
                  <Users className="w-7 h-7 text-slate-500" />
                  <span>{translate(currentLang, 'followingEmptyMsg')}</span>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {effectiveFollowing.map((followedUser) => {
                    const matchedCreator = allFeedItems.find(
                      (p) => p.author?.username?.toLowerCase() === followedUser.toLowerCase()
                    )?.author;
                    return (
                      <div
                        key={followedUser}
                        className="p-3 rounded-2xl bg-neutral-900 border border-white/10 hover:border-orange-400/40 flex items-center justify-between gap-3 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (onOpenCreatorProfile) {
                              sound.playSFX('coin');
                              onOpenCreatorProfile(
                                matchedCreator || {
                                  name: followedUser,
                                  username: followedUser,
                                  avatar: '',
                                }
                              );
                            }
                          }}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          {matchedCreator?.avatar ? (
                            <img
                              src={matchedCreator.avatar}
                              alt={matchedCreator.name || followedUser}
                              className="w-10 h-10 rounded-full object-cover border border-orange-500/35 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-orange-500/20 border border-orange-500/35 flex items-center justify-center text-orange-300 font-bold text-sm shrink-0">
                              {followedUser.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">
                              {matchedCreator?.name || `@${followedUser}`}
                            </div>
                            <div className="text-[10px] text-orange-300/90 font-mono truncate">
                              @{followedUser} · {translate(currentLang, 'activeFollowLabel')}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUnfollowFromTab(followedUser)}
                          className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-rose-500/20 border border-white/15 hover:border-rose-400/40 text-xs font-semibold text-slate-200 hover:text-rose-200 transition-colors cursor-pointer shrink-0"
                        >
                          {translate(currentLang, 'unfollowBtn')}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )
            ) : currentDisplayList.length === 0 ? (
              <div className="text-center py-12 text-xs text-slate-400 flex flex-col items-center gap-2">
                {activeTab === 'reposts' ? (
                  <Repeat2 className="w-7 h-7 text-slate-500" />
                ) : (
                  <UserCheck className="w-7 h-7 text-slate-500" />
                )}
                <span>
                  {!isViewingOtherCreator && activeTab === 'posts'
                    ? translate(currentLang, 'noPostsYet')
                    : !isViewingOtherCreator && activeTab === 'reposts'
                    ? translate(currentLang, 'noRepostsYet')
                    : !isViewingOtherCreator
                    ? translate(currentLang, 'noSavedYet')
                    : translate(currentLang, 'emptyDesc')}
                </span>
              </div>
            ) : profileViewMode === 'list' ? (
              <div className="flex flex-col gap-2.5">
                {currentDisplayList.map((item) => {
                  const isOwnEditable = !isViewingOtherCreator && activeTab === 'posts' && Boolean(onUpdatePostTitle);
                  const canDeleteCard = Boolean(onDeletePost) && ((!isViewingOtherCreator && activeTab === 'posts') || isOwnerAdmin);
                  const isEditingThisTitle = editingPostId === item.id;
                  const kind = classifyPostKind(item);
                  const isGifItem =
                    item.type === 'gif' ||
                    item.category === 'gifs' ||
                    /\.gif(\?.*)?$/i.test(item.mediaUrl || '') ||
                    /^data:image\/gif/i.test(item.mediaUrl || '');

                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        if (isEditingThisTitle) return;
                        if (!isViewingOtherCreator && activeTab === 'posts') {
                          handleInspectPostStats(item);
                          return;
                        }
                        if (
                          !isViewingOtherCreator &&
                          activeTab === 'favorites' &&
                          offlineCachedIds.has(item.id) &&
                          typeof navigator !== 'undefined' &&
                          navigator.onLine === false
                        ) {
                          void handleOpenOfflineFavoritePlayer(item);
                          return;
                        }
                        onOpenFeedItem(item);
                        onClose();
                      }}
                      className={`feed-item-card-hover rounded-2xl bg-neutral-900/90 hover:bg-neutral-900 border p-2.5 sm:p-3 flex items-center gap-3 sm:gap-4 cursor-pointer group transition-[transform,box-shadow,border-color,background-color] duration-200 ease-out transform-gpu hover:scale-[1.015] shadow-md hover:shadow-xl hover:shadow-orange-500/15 ${
                        selectedStatsPost?.id === item.id || offlinePreviewItem?.item.id === item.id
                          ? 'border-cyan-400 ring-1 ring-cyan-400/50'
                          : 'border-white/10 hover:border-orange-500/45'
                      }`}
                    >
                      {/* Thumbnail (real start-frame image for videos, animated GIFs, never generic logo) */}
                      <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-black border border-white/10 shrink-0 relative">
                        <MediaThumbnail
                          item={item}
                          alt={localizeTitleAndText(item.title, currentLang)}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          fallback={
                            <div className="w-full h-full bg-gradient-to-b from-neutral-800 via-neutral-900 to-black flex items-center justify-center">
                              {kind === 'games' ? (
                                <Gamepad2 className="w-7 h-7 text-orange-400" />
                              ) : kind === 'apps' ? (
                                <AppWindow className="w-7 h-7 text-cyan-400" />
                              ) : kind === 'filters' ? (
                                <Sparkles className="w-7 h-7 text-cyan-400" />
                              ) : kind === 'music' ? (
                                <Music2 className="w-7 h-7 text-purple-400" />
                              ) : kind === 'live' ? (
                                <Radio className="w-7 h-7 text-rose-400" />
                              ) : item.type === 'presentation' ? (
                                <Presentation className="w-7 h-7 text-amber-400" />
                              ) : (
                                <FileText className="w-7 h-7 text-slate-300" />
                              )}
                            </div>
                          }
                        />
                        {isGifItem && (
                          <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-fuchsia-600/90 text-white text-[9px] font-mono font-extrabold shadow">
                            GIF
                          </span>
                        )}
                      </div>

                      {/* Details */}
                      <div
                        className="flex-1 min-w-0 text-left space-y-1"
                        onClick={(e) => {
                          if (isEditingThisTitle) e.stopPropagation();
                        }}
                      >
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md bg-black/70 text-[10px] font-semibold text-slate-200 border border-white/10">
                            {item.type === 'presentation'
                              ? `📊 PPT • ${item.presentationMeta?.slides?.length || item.presentationMeta?.slidesCount || 1} slides`
                              : isGifItem
                              ? 'GIF'
                              : kind === 'games'
                              ? translate(currentLang, 'chipGame')
                              : kind === 'apps'
                              ? translate(currentLang, 'chipApp')
                              : kind === 'filters'
                              ? translate(currentLang, 'chipFilter')
                              : kind === 'music'
                              ? translate(currentLang, 'chipSound')
                              : kind === 'live'
                              ? '🔴 Live'
                              : kind === 'images'
                              ? translate(currentLang, 'chipPhoto')
                              : translate(currentLang, 'chipVideo')}
                          </span>
                          {!isViewingOtherCreator && activeTab === 'reposts' && (
                            <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold flex items-center gap-0.5">
                              <Repeat2 className="w-2.5 h-2.5" />
                              <span>{translate(currentLang, 'profileRepostedBadge')}</span>
                            </span>
                          )}
                          {item.author?.username && (
                            <span className="text-[10px] font-mono text-slate-400 truncate">
                              {item.author.name && item.author.name.trim()
                                ? `${item.author.name} (@${item.author.username})`
                                : `@${item.author.username}`}
                            </span>
                          )}
                        </div>

                        {isEditingThisTitle ? (
                          <form
                            onSubmit={(e) => handleSaveEditedTitle(e, item.id)}
                            className="flex flex-wrap items-center gap-1.5 pt-1"
                          >
                            <input
                              type="text"
                              autoFocus
                              value={editingTitleValue}
                              maxLength={140}
                              placeholder={translate(currentLang, 'customTitleOptionalPlaceholder')}
                              onChange={(e) => setEditingTitleValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  e.stopPropagation();
                                  setEditingPostId(null);
                                }
                              }}
                              className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-orange-400 text-xs text-white placeholder:text-slate-500 focus:outline-none"
                            />
                            <button
                              type="submit"
                              disabled={savingPostId === item.id}
                              className="px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-black text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                            >
                              {savingPostId === item.id ? '...' : 'OK'}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingPostId(null);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              {translate(currentLang, 'cancel')}
                            </button>
                          </form>
                        ) : (
                          <>
                            <div className="text-xs sm:text-sm font-bold text-white group-hover:text-orange-300 truncate">
                              {item.title && item.title.trim()
                                ? localizeTitleAndText(item.title, currentLang)
                                : translate(currentLang, 'exploreDefaultTitle')}
                            </div>
                            {item.caption && item.caption.trim() && (
                              <p className="text-[11px] text-slate-400 line-clamp-1">
                                {item.caption}
                              </p>
                            )}
                            <div className="flex items-center gap-3.5 text-[10px] text-slate-300 tabular-nums pt-0.5">
                              <span className="flex items-center gap-1 font-semibold">
                                <Heart className="w-3 h-3 text-orange-400 fill-orange-400 shrink-0" />
                                <span>{item.likes}</span>
                              </span>
                              <span className="flex items-center gap-1">
                                <MessageCircle className="w-3 h-3 text-slate-400 shrink-0" />
                                <span>{item.commentsCount || 0}</span>
                              </span>
                              <span className="flex items-center gap-1">
                                <Play className="w-3 h-3 fill-slate-300 shrink-0" />
                                <span>{storage.formatViews(typeof item.views === 'number' ? item.views : 1)}</span>
                              </span>
                            </div>
                          </>
                        )}
                      </div>

                      {/* Inline Action Controls */}
                      {!isEditingThisTitle && (
                        <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1.5 shrink-0">
                          {!isViewingOtherCreator && activeTab === 'favorites' && offlineCachedIds.has(item.id) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleOpenOfflineFavoritePlayer(item);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-black border border-emerald-400/40 text-[10px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
                            >
                              <Play className="w-3 h-3" />
                              <span>{translate(currentLang, 'offlineFavPlayOfflineBtn')}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleInspectPostStats(item);
                            }}
                            title={currentLang === 'fr' ? 'Voir les statistiques hebdomadaires (D3.js)' : 'View weekly watch statistics'}
                            className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                              selectedStatsPost?.id === item.id
                                ? 'bg-cyan-500 text-black border-cyan-300'
                                : 'bg-cyan-500/15 hover:bg-cyan-500 text-cyan-300 hover:text-black border-cyan-400/35'
                            }`}
                          >
                            <BarChart3 className="w-3 h-3" />
                            <span>Stats</span>
                          </button>
                          {!isViewingOtherCreator && activeTab === 'reposts' && onToggleRepost && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                sound.playSFX('laser');
                                onToggleRepost(item);
                              }}
                              title={translate(currentLang, 'profileUnrepostBtn')}
                              className="px-2.5 py-1.5 rounded-lg bg-black/80 hover:bg-rose-600 text-emerald-300 hover:text-white border border-emerald-400/40 hover:border-rose-400 text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <Repeat2 className="w-3 h-3" />
                              <span>{translate(currentLang, 'profileUnrepostBtn')}</span>
                            </button>
                          )}
                          {(isOwnEditable || canDeleteCard) && (
                            <div className="flex items-center gap-1 flex-wrap justify-end">
                              {(isOwnEditable || isOwnerAdmin) && onUpdatePostVisibility && (
                                <button
                                  type="button"
                                  onClick={async (e) => {
                                    e.stopPropagation();
                                    sound.playSFX('levelup');
                                    const nextVis = (item.visibility || 'public') === 'public' ? 'private' : 'public';
                                    await onUpdatePostVisibility(item.id, nextVis);
                                    setProfileFeedback({
                                      type: 'success',
                                      text:
                                        nextVis === 'public'
                                          ? translate(currentLang, 'postMadePublicToast')
                                          : translate(currentLang, 'postMadePrivateToast'),
                                    });
                                  }}
                                  className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                                    (item.visibility || 'public') === 'public'
                                      ? 'bg-emerald-500/85 hover:bg-emerald-400 text-black border-emerald-300'
                                      : 'bg-rose-500/85 hover:bg-emerald-500 text-white hover:text-black border-rose-300'
                                  }`}
                                >
                                  <Globe className="w-3 h-3" />
                                  <span>
                                    {(item.visibility || 'public') === 'public'
                                      ? translate(currentLang, 'publicChipLabel')
                                      : translate(currentLang, 'publishChipLabel')}
                                  </span>
                                </button>
                              )}
                              {isOwnEditable && onEditPost && (kind === 'games' || kind === 'apps' || kind === 'filters') && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onClose();
                                    onEditPost(item);
                                  }}
                                  className="px-2 py-1 rounded-lg bg-cyan-500/85 hover:bg-cyan-400 text-black border border-cyan-300 text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>Studio</span>
                                </button>
                              )}
                              {isOwnEditable && (
                                <button
                                  type="button"
                                  onClick={(e) => handleStartEditTitle(e, item)}
                                  className="px-2 py-1 rounded-lg bg-black/80 hover:bg-orange-500 text-white hover:text-black border border-white/20 hover:border-orange-400 text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>{translate(currentLang, 'titleChipLabel')}</span>
                                </button>
                              )}
                              {canDeleteCard && onDeletePost && (
                                <button
                                  type="button"
                                  onClick={async (e) => {
                                    e.stopPropagation();
                                    if (confirmDeletePostId !== item.id) {
                                      setConfirmDeletePostId(item.id);
                                      return;
                                    }
                                    setConfirmDeletePostId(null);
                                    await onDeletePost(item.id);
                                    setProfileFeedback({
                                      type: 'success',
                                      text: translate(currentLang, 'postDeletedForeverToast'),
                                    });
                                  }}
                                  className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                                    confirmDeletePostId === item.id
                                      ? 'bg-rose-600 text-white border-rose-300'
                                      : 'bg-black/80 hover:bg-rose-600 text-rose-300 hover:text-white border-white/20'
                                  }`}
                                >
                                  <Trash2 className="w-3 h-3" />
                                  {confirmDeletePostId === item.id && <span>OK?</span>}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {currentDisplayList.map((item) => {
                  const isOwnEditable = !isViewingOtherCreator && activeTab === 'posts' && Boolean(onUpdatePostTitle);
                  const canDeleteCard = Boolean(onDeletePost) && ((!isViewingOtherCreator && activeTab === 'posts') || isOwnerAdmin);
                  const isEditingThisTitle = editingPostId === item.id;
                  const kind = classifyPostKind(item);
                  const isGifItem =
                    item.type === 'gif' ||
                    item.category === 'gifs' ||
                    /\.gif(\?.*)?$/i.test(item.mediaUrl || '') ||
                    /^data:image\/gif/i.test(item.mediaUrl || '');

                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        if (isEditingThisTitle) return;
                        if (!isViewingOtherCreator && activeTab === 'posts') {
                          handleInspectPostStats(item);
                          return;
                        }
                        if (
                          !isViewingOtherCreator &&
                          activeTab === 'favorites' &&
                          offlineCachedIds.has(item.id) &&
                          typeof navigator !== 'undefined' &&
                          navigator.onLine === false
                        ) {
                          void handleOpenOfflineFavoritePlayer(item);
                          return;
                        }
                        onOpenFeedItem(item);
                        onClose();
                      }}
                      className={`feed-item-card-hover aspect-square rounded-2xl overflow-hidden relative cursor-pointer group border bg-neutral-900 transition-[transform,box-shadow,border-color] duration-200 ease-out transform-gpu hover:scale-[1.02] shadow-lg hover:shadow-xl hover:shadow-orange-500/20 ${
                        selectedStatsPost?.id === item.id || offlinePreviewItem?.item.id === item.id
                          ? 'border-cyan-400 ring-2 ring-cyan-400/50'
                          : 'border-white/10 hover:border-orange-500/60'
                      }`}
                    >
                      <MediaThumbnail
                        item={item}
                        alt={localizeTitleAndText(item.title, currentLang)}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        fallback={
                          <div className="w-full h-full bg-gradient-to-b from-neutral-800 via-neutral-900 to-black flex flex-col items-center justify-center p-4 text-center">
                            {kind === 'games' ? (
                              <Gamepad2 className="w-10 h-10 text-orange-400 mb-2" />
                            ) : kind === 'apps' ? (
                              <AppWindow className="w-10 h-10 text-cyan-400 mb-2" />
                            ) : kind === 'filters' ? (
                              <Sparkles className="w-10 h-10 text-cyan-400 mb-2" />
                            ) : kind === 'music' ? (
                              <Music2 className="w-10 h-10 text-purple-400 mb-2" />
                            ) : kind === 'live' ? (
                              <Radio className="w-10 h-10 text-rose-400 mb-2" />
                            ) : item.type === 'presentation' ? (
                              <Presentation className="w-10 h-10 text-amber-400 mb-2" />
                            ) : (
                              <FileText className="w-10 h-10 text-slate-300 mb-2" />
                            )}
                            <span className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider">
                              {item.type === 'presentation'
                                ? `PPT · ${item.presentationMeta?.slides?.length || item.presentationMeta?.slidesCount || 1} slides`
                                : kind === 'games'
                                ? translate(currentLang, 'badgeAiGame')
                                : kind === 'apps'
                                ? translate(currentLang, 'badgeAiApp')
                                : kind === 'filters'
                                ? translate(currentLang, 'badgeArFilter')
                                : kind === 'music'
                                ? translate(currentLang, 'badgeMusic')
                                : kind === 'live'
                                ? 'Live 9:16'
                                : translate(currentLang, 'badgePost')}
                            </span>
                          </div>
                        }
                      />

                      {/* Top type label & Title-only Edit / Stats / Un-repost Action */}
                      <div className="absolute top-2 left-2 right-2 z-20 flex items-start justify-between gap-1 flex-wrap">
                        <div className="flex items-center gap-1 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md text-[10px] font-semibold text-slate-100 border border-white/15 shadow">
                            {item.type === 'presentation'
                              ? `📊 PPT • ${item.presentationMeta?.slides?.length || item.presentationMeta?.slidesCount || 1} slides`
                              : isGifItem
                              ? 'GIF'
                              : kind === 'games'
                              ? translate(currentLang, 'chipGame')
                              : kind === 'apps'
                              ? translate(currentLang, 'chipApp')
                              : kind === 'filters'
                              ? translate(currentLang, 'chipFilter')
                              : kind === 'music'
                              ? translate(currentLang, 'chipSound')
                              : kind === 'live'
                              ? '🔴 Live'
                              : kind === 'images'
                              ? translate(currentLang, 'chipPhoto')
                              : translate(currentLang, 'chipVideo')}
                          </span>
                          {!isViewingOtherCreator && activeTab === 'reposts' && (
                            <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/90 text-black text-[10px] font-bold flex items-center gap-0.5 shadow">
                              <Repeat2 className="w-2.5 h-2.5" />
                              <span>{translate(currentLang, 'profileRepostedBadge')}</span>
                            </span>
                          )}
                        </div>

                        {!isEditingThisTitle && (
                          <div className="flex items-center gap-1 flex-wrap justify-end ml-auto">
                            {!isViewingOtherCreator && activeTab === 'favorites' && offlineCachedIds.has(item.id) && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleOpenOfflineFavoritePlayer(item);
                                }}
                                title={translate(currentLang, 'offlineFavPlayOfflineBtn')}
                                className="px-2 py-1 rounded-lg bg-black/80 hover:bg-emerald-500 text-emerald-300 hover:text-black border border-emerald-400/45 text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer shadow-md"
                              >
                                <HardDrive className="w-3 h-3" />
                                <span>{currentLang === 'fr' ? 'Hors-ligne' : 'Offline'}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleInspectPostStats(item);
                              }}
                              title={currentLang === 'fr' ? 'Statistiques & auteur (D3.js)' : 'Watch stats & publisher'}
                              className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer shadow-md ${
                                selectedStatsPost?.id === item.id
                                  ? 'bg-cyan-500 text-black border-cyan-300'
                                  : 'bg-black/80 hover:bg-cyan-500 text-cyan-300 hover:text-black border-cyan-400/40'
                              }`}
                            >
                              <BarChart3 className="w-3 h-3" />
                              <span>Stats</span>
                            </button>

                            {!isViewingOtherCreator && activeTab === 'reposts' && onToggleRepost && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  sound.playSFX('laser');
                                  onToggleRepost(item);
                                }}
                                title={translate(currentLang, 'profileUnrepostBtn')}
                                className="px-2 py-1 rounded-lg bg-black/80 hover:bg-rose-600 text-emerald-300 hover:text-white border border-emerald-400/40 hover:border-rose-400 text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer shadow-md"
                              >
                                <Repeat2 className="w-3 h-3" />
                                <span>{translate(currentLang, 'profileUnrepostBtn')}</span>
                              </button>
                            )}

                            {(isOwnEditable || canDeleteCard) && (
                              <div className="flex items-center gap-1 flex-wrap justify-end">
                            {(isOwnEditable || isOwnerAdmin) && onUpdatePostVisibility && (
                              <button
                                type="button"
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  sound.playSFX('levelup');
                                  const nextVis = (item.visibility || 'public') === 'public' ? 'private' : 'public';
                                  await onUpdatePostVisibility(item.id, nextVis);
                                  setProfileFeedback({
                                    type: 'success',
                                    text:
                                      nextVis === 'public'
                                        ? translate(currentLang, 'postMadePublicToast')
                                        : translate(currentLang, 'postMadePrivateToast'),
                                  });
                                }}
                                title={
                                  (item.visibility || 'public') === 'public'
                                    ? translate(currentLang, 'publicToggleTitle')
                                    : translate(currentLang, 'privateToggleTitle')
                                }
                                className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer shadow-md ${
                                  (item.visibility || 'public') === 'public'
                                    ? 'bg-emerald-500/85 hover:bg-emerald-400 text-black border-emerald-300'
                                    : 'bg-rose-500/85 hover:bg-emerald-500 text-white hover:text-black border-rose-300'
                                }`}
                              >
                                <Globe className="w-3 h-3" />
                                <span>
                                  {(item.visibility || 'public') === 'public'
                                    ? translate(currentLang, 'publicChipLabel')
                                    : translate(currentLang, 'publishChipLabel')}
                                </span>
                              </button>
                            )}
                            {isOwnEditable && onEditPost && (kind === 'games' || kind === 'apps' || kind === 'filters') && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onClose();
                                  onEditPost(item);
                                }}
                                title={translate(currentLang, 'editCreationBtn')}
                                className="px-2 py-1 rounded-lg bg-cyan-500/85 hover:bg-cyan-400 text-black border border-cyan-300 text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer shadow-md"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Studio</span>
                              </button>
                            )}
                            {isOwnEditable && (
                              <button
                                type="button"
                                onClick={(e) => handleStartEditTitle(e, item)}
                                title={translate(currentLang, 'editTitleOnlyBtnTitle')}
                                className="px-2 py-1 rounded-lg bg-black/80 hover:bg-orange-500 text-white hover:text-black border border-white/20 hover:border-orange-400 text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer shadow-md"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>{translate(currentLang, 'titleChipLabel')}</span>
                              </button>
                            )}
                            {canDeleteCard && onDeletePost && (
                              <button
                                type="button"
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  if (confirmDeletePostId !== item.id) {
                                    setConfirmDeletePostId(item.id);
                                    return;
                                  }
                                  setConfirmDeletePostId(null);
                                  await onDeletePost(item.id);
                                  setProfileFeedback({
                                    type: 'success',
                                    text: translate(currentLang, 'postDeletedForeverToast'),
                                  });
                                }}
                                title={
                                  confirmDeletePostId === item.id
                                    ? translate(currentLang, 'confirmDeletePostTitle')
                                    : translate(currentLang, 'deletePostTitle')
                                }
                                className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer shadow-md ${
                                  confirmDeletePostId === item.id
                                    ? 'bg-rose-600 text-white border-rose-300'
                                    : 'bg-black/80 hover:bg-rose-600 text-rose-300 hover:text-white border-white/20'
                                }`}
                              >
                                <Trash2 className="w-3 h-3" />
                                {confirmDeletePostId === item.id && <span>OK?</span>}
                              </button>
                            )}
                          </div>
                        )}
                          </div>
                        )}
                      </div>

                      {/* Contrast scrim + Title (or Inline Title-Only Editor) */}
                      <div
                        onClick={(e) => {
                          if (isEditingThisTitle) e.stopPropagation();
                        }}
                        className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/95 via-black/75 to-transparent p-2.5 pt-6"
                      >
                        {isEditingThisTitle ? (
                          <form
                            onSubmit={(e) => handleSaveEditedTitle(e, item.id)}
                            className="space-y-1.5"
                          >
                            <label className="block text-[10px] font-semibold text-orange-300">
                              {translate(currentLang, 'newTitlePromptLabel')}
                            </label>
                            <input
                              type="text"
                              autoFocus
                              value={editingTitleValue}
                              maxLength={140}
                              placeholder={translate(currentLang, 'customTitleOptionalPlaceholder')}
                              onChange={(e) => setEditingTitleValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  e.stopPropagation();
                                  setEditingPostId(null);
                                }
                              }}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-orange-400 text-xs text-white placeholder:text-slate-500 focus:outline-none"
                            />
                            <div className="flex items-center gap-1.5">
                              <button
                                type="submit"
                                disabled={savingPostId === item.id}
                                className="flex-1 py-1 rounded-lg bg-orange-500 hover:bg-orange-400 text-black text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                              >
                                {savingPostId === item.id ? '...' : 'OK'}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingPostId(null);
                                }}
                                className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                {translate(currentLang, 'cancel')}
                              </button>
                            </div>
                          </form>
                        ) : (
                          <>
                            {item.title && item.title.trim() ? (
                              <div className="text-xs font-bold text-white line-clamp-1 leading-snug mb-1">
                                {localizeTitleAndText(item.title, currentLang)}
                              </div>
                            ) : null}
                            <div className="flex items-center justify-between text-[10px] text-slate-300 tabular-nums">
                              <span className="flex items-center gap-1 font-semibold">
                                <Heart className="w-3 h-3 text-orange-400 fill-orange-400 shrink-0" />
                                <span>{item.likes}</span>
                              </span>
                              <span className="flex items-center gap-1">
                                <Play className="w-3 h-3 fill-slate-300 shrink-0" />
                                <span>{storage.formatViews(typeof item.views === 'number' ? item.views : 1)}</span>
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="px-5 py-3 border-t border-white/10 text-center shrink-0 bg-neutral-950 flex items-center justify-center gap-4 flex-wrap">
          <button
            type="button"
            onClick={() => {
              sound.playSFX('laser');
              setIsPrivacyOpen(true);
            }}
            className="text-[11px] text-slate-400 hover:text-orange-300 hover:underline transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-orange-400" />
            <span>{translate(currentLang, 'privacyPolicyShort')}</span>
          </button>
          <a
            href="/terms.html"
            target="_blank"
            rel="noreferrer"
            className="text-[11px] text-slate-400 hover:text-orange-300 hover:underline transition-colors inline-flex items-center gap-1"
          >
            <span>Conditions d’utilisation (CGU)</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      <PrivacyPolicyModal
        isOpen={isPrivacyOpen}
        onClose={() => setIsPrivacyOpen(false)}
        currentLang={currentLang}
      />
    </div>
  );
};
