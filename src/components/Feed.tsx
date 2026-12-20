import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronUp,
  ChevronDown,
  Gamepad2,
  AppWindow,
  Upload,
  Camera,
  UserCheck,
  Sparkles,
  Flame,
  X,
  Compass,
  User,
  UserPlus,
  Music2,
  MessageCircle,
  Share2,
} from 'lucide-react';
import { MediaItem, FeedTab, StoryItem, CommentItem } from '../types/feed';
import { UserAdCampaign } from '../types/ads';
import { FeedItem } from './FeedItem';
import type { StripeCheckoutLaunchParams, StripeCheckoutLaunchResult } from './BankCardForm';
import { AdFeedCard } from './AdFeedCard';
import { QuickSwipeDrawer, QuickDrawerMode } from './QuickSwipeDrawer';
import { StoryAuthorGroup } from './StoryBar';
import { sound } from '../utils/audioEngine';
import { SupportedLang, translate, translateVars, localizeTitleAndText } from '../utils/i18n';
import { matchItemKeywords, selectAlgorithmNextStep } from '../utils/algorithmEngine';
import {
  loadRetentionState,
  markPostSeen,
  dismissReturnBanner,
  computeReturnDigest,
  findAlternativeTabsWithUnseen,
  SessionRetentionState,
} from '../utils/retentionEngine';
import type { GrowthEngagementSummary } from './GrowthRewardsModal';
import { UserAccount, storage } from '../utils/storage';
import { safetyControls } from '../utils/accountValidation';
import {
  ContentVisibilityType,
  classifyPostContentType,
  matchesStrictFeedTab,
  isUnseenSubscriptionVideo,
  sortTrendingItems,
  normalizeAuthorHandle,
  scorePostSearchMatch,
  scoreCreatorSearchMatch,
} from '../utils/postClassification';
import { DeviceProfile, useDeviceProfile, computeFeedStageMetrics } from '../hooks/useDeviceProfile';

type FeedTimelineSlot =
  | { kind: 'post'; id: string; item: MediaItem }
  | { kind: 'ad'; id: string; adSlotIndex: number };

interface FeedProps {
  items: MediaItem[];
  isLoading?: boolean;
  currentTab: FeedTab;
  activeTagFilter: string | null;
  activeSearchQuery?: string;
  focusedPostId?: string | null;
  onClearFocusedPost?: () => void;
  onClearSearch?: () => void;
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
  onOpenStudio: () => void;
  onOpenGameCreator?: () => void;
  onOpenAppCreator?: () => void;
  onOpenAIFilter?: () => void;
  onOpen3dFilters?: () => void;
  onOpenCreationHub?: () => void;
  onOpenPublishVideo?: () => void;
  onOpenAuth?: () => void;
  onClearTagFilter: () => void;
  onLoadMoreInfinite: () => void;
  onOpenCreatorProfile?: (author: MediaItem['author']) => void;
  currentLang?: SupportedLang;
  adsEnabled?: boolean;
  adInterval?: number;
  currentPlan?: 'free' | 'plus' | 'studio';
  userAds?: UserAdCampaign[];
  onOpenSubscriptions?: () => void;
  onOpenCreateAd?: () => void;
  isGuest?: boolean;
  onRequireAuth?: () => void;
  followingList?: string[];
  onToggleFollow?: (username: string) => void;
  canExportGameHtml?: boolean;
  onEndLiveInFeed?: (postId: string) => void;
  currentUser?: UserAccount;
  onEditPost?: (item: MediaItem) => void;
  onDeletePost?: (postId: string) => void;
  hiddenContentTypes?: ContentVisibilityType[];
  bannedUsernames?: string[];
  onBanUser?: (username: string, uid?: string, reason?: string) => void;
  onRestoreHiddenTypes?: () => void;
  activeSoundFilter?: { label: string; postIds: string[] } | null;
  onClearSoundFilter?: () => void;
  stories?: StoryItem[];
  onAddStory?: () => void;
  onOpenStoryGroup?: (group: StoryAuthorGroup, allGroups: StoryAuthorGroup[]) => void;
  saveData?: boolean;
  deviceProfile?: DeviceProfile;
  onCreatorTipSuccess?: (postId: string, newTipTotalEur: number) => void;
  onUpdatePostVisibility?: (postId: string, nextVisibility: 'public' | 'private' | 'friends' | 'subscribers') => Promise<void> | void;
  initialMultiplayerCode?: string | null;
  onConsumeMultiplayerCode?: () => void;
  allFeedItems?: MediaItem[];
  onSelectTab?: (tab: FeedTab) => void;
  growthSummary?: GrowthEngagementSummary | null;
  onOpenGrowthRewards?: () => void;
  unreadNotificationsCount?: number;
  onOpenNotifications?: () => void;
  feedFilterMode?: 'foryou' | 'trending' | 'unseen';
  onResetFeedFilterMode?: () => void;
  autoAdvanceMedia?: boolean;
  onToggleRepost?: (item: MediaItem) => void;
  onRemixPost?: (item: MediaItem) => void;
  onReportAndHidePost?: (item: MediaItem, reason: string) => void;
  onAddComment?: (itemId: string, comment: CommentItem) => void;
  onShareCounted?: (postId: string, channel: string) => void;
  repostedIds?: string[];
  referralCode?: string;
  stripeConfigured?: boolean;
  onStripeCheckoutTip?: (params: StripeCheckoutLaunchParams) => Promise<StripeCheckoutLaunchResult>;
}

export const Feed: React.FC<FeedProps> = ({
  items,
  isLoading = false,
  currentTab,
  activeTagFilter,
  activeSearchQuery = '',
  focusedPostId = null,
  onClearFocusedPost,
  onClearSearch,
  isMuted,
  onToggleMute,
  onToggleLike,
  onToggleMeedlike,
  onToggleDislike,
  onToggleBookmark,
  onOpenComments,
  onOpenShare,
  onToggleRepost,
  onRemixPost,
  onReportAndHidePost,
  onSelectTag,
  onOpenSoundboard,
  onOpenStudio,
  onOpenGameCreator,
  onOpenAppCreator,
  onOpenAIFilter,
  onOpen3dFilters,
  onOpenCreationHub,
  onOpenPublishVideo,
  onOpenAuth,
  onClearTagFilter,
  onLoadMoreInfinite,
  onOpenCreatorProfile,
  currentLang = 'fr',
  adsEnabled = true,
  adInterval = 3,
  currentPlan = 'free',
  userAds = [],
  onOpenSubscriptions,
  onOpenCreateAd,
  isGuest = false,
  onRequireAuth,
  followingList,
  onToggleFollow,
  canExportGameHtml = true,
  onEndLiveInFeed,
  currentUser,
  onEditPost,
  onDeletePost,
  hiddenContentTypes = [],
  bannedUsernames = [],
  onBanUser,
  onRestoreHiddenTypes,
  activeSoundFilter = null,
  onClearSoundFilter,
  stories = [],
  onAddStory,
  onOpenStoryGroup,
  saveData = false,
  deviceProfile,
  onCreatorTipSuccess,
  onUpdatePostVisibility,
  initialMultiplayerCode = null,
  onConsumeMultiplayerCode,
  allFeedItems,
  onSelectTab,
  growthSummary: _growthSummary = null,
  onOpenGrowthRewards: _onOpenGrowthRewards,
  unreadNotificationsCount = 0,
  onOpenNotifications,
  feedFilterMode = 'foryou',
  onResetFeedFilterMode,
  autoAdvanceMedia = true,
  onAddComment,
  onShareCounted,
  repostedIds = [],
  referralCode = '',
  stripeConfigured,
  onStripeCheckoutTip,
}) => {
  const autoDevice = useDeviceProfile();
  const activeDevice = deviceProfile || autoDevice;
  const stageMetrics = computeFeedStageMetrics(activeDevice);
  const [retentionSnapshot, setRetentionSnapshot] = useState<SessionRetentionState>(() =>
    loadRetentionState()
  );
  const retentionRef = useRef<SessionRetentionState>(retentionSnapshot);
  const [modeSeenBaselineIds, setModeSeenBaselineIds] = useState<string[]>(
    () => retentionSnapshot.seenPostIds
  );
  const initialRetentionRef = useRef<SessionRetentionState>(retentionSnapshot);
  const [returnBannerDismissed, setReturnBannerDismissed] = useState<boolean>(false);
  const [dismissedEmptyFeedAd, setDismissedEmptyFeedAd] = useState<boolean>(false);
  const [forceViewEmptyFeedAd, setForceViewEmptyFeedAd] = useState<boolean>(false);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [navEpoch, setNavEpoch] = useState<number>(0);
  const [blockedKeywords, setBlockedKeywords] = useState<string[]>(() =>
    storage.getBlockedKeywords()
  );
  const [hiddenPostIds, setHiddenPostIds] = useState<string[]>(() =>
    safetyControls.getHiddenPostIds()
  );
  const [blockedLocalUsernames, setBlockedLocalUsernames] = useState<string[]>(() =>
    safetyControls.getBlockedUsernames()
  );
  useEffect(() => {
    const syncSafety = () => {
      setHiddenPostIds(safetyControls.getHiddenPostIds());
      setBlockedLocalUsernames(safetyControls.getBlockedUsernames());
    };
    window.addEventListener('multiscroll_safety_updated', syncSafety);
    return () => window.removeEventListener('multiscroll_safety_updated', syncSafety);
  }, []);
  const isSlowNetwork =
    saveData ||
    activeDevice.connectionType === '2g' ||
    activeDevice.connectionType === 'slow-2g' ||
    activeDevice.connectionType === '3g';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const stageTrackRef = useRef<HTMLDivElement | null>(null);
  const singleNeighborElRef = useRef<HTMLDivElement | null>(null);
  const activeVerticalDragYRef = useRef<number>(0);
  const pendingSlideAnimRef = useRef<{
    dir: 'next' | 'prev';
    dragOffsetY: number;
    fromSlotId?: string;
  } | null>(null);
  const slideSettleTimerRef = useRef<number | null>(null);
  const [outgoingTransitionSlot, setOutgoingTransitionSlot] = useState<{
    slot: FeedTimelineSlot;
    dir: 'next' | 'prev';
  } | null>(null);
  const touchStartYRef = useRef<number>(0);
  const touchEndYRef = useRef<number>(0);
  const touchStartXRef = useRef<number>(0);
  const touchEndXRef = useRef<number>(0);
  const touchStartTimeRef = useRef<number>(0);
  const touchActiveRef = useRef<boolean>(false);
  const touchAxisRef = useRef<'undecided' | 'vertical' | 'horizontal'>('undecided');
  const isScrollingRef = useRef<boolean>(false);
  const lastWheelTimeRef = useRef<number>(0);
  const wheelCooldownUntilRef = useRef<number>(0);
  const wheelTailExpiresAtRef = useRef<number>(0);
  const wheelDeltaAccumRef = useRef<number>(0);
  const lastWheelDirRef = useRef<number>(0);
  const lastWheelAbsDeltaRef = useRef<number>(0);
  const wheelPostFireTrackpadTailRef = useRef<boolean>(false);
  const wheelReleaseTimerRef = useRef<number | null>(null);
  const touchScrollableElRef = useRef<HTMLElement | null>(null);
  const touchMoveStartTimeRef = useRef<number>(0);
  const lastTouchEndAtRef = useRef<number>(0);
  const mouseDragActiveRef = useRef<boolean>(false);
  const mouseDragAxisRef = useRef<'undecided' | 'vertical' | 'horizontal'>('undecided');
  const mouseScrollableElRef = useRef<HTMLElement | null>(null);
  const mouseStartYRef = useRef<number>(0);
  const mouseEndYRef = useRef<number>(0);
  const mouseStartXRef = useRef<number>(0);
  const mouseEndXRef = useRef<number>(0);
  const mouseStartTimeRef = useRef<number>(0);
  const mouseMoveStartTimeRef = useRef<number>(0);
  const touchTargetRef = useRef<HTMLElement | null>(null);
  const mouseTargetRef = useRef<HTMLElement | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);
  const activeSlotIdRef = useRef<string | null>(null);
  const [quickPanelMode, setQuickPanelMode] = useState<QuickDrawerMode | null>(null);
  const quickPanelModeRef = useRef<QuickDrawerMode | null>(null);
  quickPanelModeRef.current = quickPanelMode;
  const [horizontalPeekDir, setHorizontalPeekDir] = useState<'left' | 'right' | null>(null);
  const horizontalWheelCooldownRef = useRef<number>(0);
  const getPreciseNow = () =>
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  const postEnteredAtRef = useRef<number>(getPreciseNow());
  const lastReportedDwellMsRef = useRef<number>(0);
  const historyIdsRef = useRef<string[]>([]);
  const sessionSeenPostIdsRef = useRef<Set<string>>(new Set());
  const postsViewedSinceAdRef = useRef<number>(0);
  const gamesViewedSinceAdRef = useRef<number>(0);

  useEffect(() => {
    const syncKeywords = () => {
      setBlockedKeywords(storage.getBlockedKeywords());
    };
    window.addEventListener('multiscroll_personalization_changed', syncKeywords);
    window.addEventListener('multiscroll_account_updated', syncKeywords);
    return () => {
      if (wheelReleaseTimerRef.current) {
        window.clearTimeout(wheelReleaseTimerRef.current);
      }
      if (slideSettleTimerRef.current) {
        window.clearTimeout(slideSettleTimerRef.current);
      }
      window.removeEventListener('multiscroll_personalization_changed', syncKeywords);
      window.removeEventListener('multiscroll_account_updated', syncKeywords);
    };
  }, []);

  useEffect(() => {
    sessionSeenPostIdsRef.current.clear();
    historyIdsRef.current = [];
    const latest = loadRetentionState();
    retentionRef.current = latest;
    setRetentionSnapshot(latest);
    setModeSeenBaselineIds(latest.seenPostIds);
    pendingSlideAnimRef.current = null;
    setOutgoingTransitionSlot(null);
    setCurrentIndex(0);
    setNavEpoch((n) => n + 1);
  }, [currentUser?.firebaseUid, currentUser?.username, currentUser?.provider]);

  useEffect(() => {
    const latest = loadRetentionState();
    retentionRef.current = latest;
    setModeSeenBaselineIds(latest.seenPostIds);
  }, [currentTab, feedFilterMode]);

  // Filter items strictly based on banned accounts, hidden content types, selected tab, hashtag, and search query
  const trimmedSearch = activeSearchQuery.trim();
  const searchLower = trimmedSearch.toLowerCase();
  const [searchedServerCreators, setSearchedServerCreators] = useState<MediaItem['author'][]>([]);

  useEffect(() => {
    if (!trimmedSearch) {
      setSearchedServerCreators([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/users/search?q=${encodeURIComponent(trimmedSearch)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled || !Array.isArray(data?.users)) return;
        const mapped: MediaItem['author'][] = data.users
          .filter((u: any) => u && u.username)
          .map((u: any) => ({
            authorUid: u.uid,
            name: u.name || u.username,
            username: u.username,
            avatar: u.avatar || '/logo.png',
            bannerUrl: u.bannerUrl || '',
            bio: u.bio || '',
          }));
        setSearchedServerCreators(mapped);
      } catch {
        // Offline / fallback to local authors
      }
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [trimmedSearch]);

  const bannedSet = useMemo(
    () => new Set(bannedUsernames.map((u) => u.trim().toLowerCase().replace(/^@+/, ''))),
    [bannedUsernames]
  );
  const blockedLocalSet = useMemo(
    () => new Set(blockedLocalUsernames.map((u) => u.trim().toLowerCase())),
    [blockedLocalUsernames]
  );
  const hiddenTypeSet = useMemo(() => new Set(hiddenContentTypes), [hiddenContentTypes]);
  const followingSet = useMemo(
    () => new Set((followingList || []).map((u) => normalizeAuthorHandle(u)).filter(Boolean)),
    [followingList]
  );

  const matchingSearchCreators = useMemo(() => {
    if (!trimmedSearch) return [];
    const poolMap = new Map<string, MediaItem['author']>();
    for (const cr of searchedServerCreators) {
      if (!cr?.username) continue;
      const key = normalizeAuthorHandle(cr.username);
      if (!key || bannedSet.has(key)) continue;
      poolMap.set(key, cr);
    }
    for (const item of allFeedItems || items) {
      const a = item.author;
      if (!a?.username) continue;
      const key = normalizeAuthorHandle(a.username);
      if (!key || bannedSet.has(key) || poolMap.has(key)) continue;
      poolMap.set(key, a);
    }
    const scored: { creator: MediaItem['author']; score: number }[] = [];
    for (const creator of poolMap.values()) {
      const score = scoreCreatorSearchMatch(creator, trimmedSearch);
      if (score > 0) scored.push({ creator, score });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.map((s) => s.creator);
  }, [trimmedSearch, searchedServerCreators, allFeedItems, items, bannedSet]);

  const hiddenPostSet = useMemo(() => new Set(hiddenPostIds), [hiddenPostIds]);
  const baseFilteredItems = items.filter((item) => {
    if (hiddenPostSet.has(item.id)) {
      return false;
    }
    const authorUser = (item.author?.username || '').trim().toLowerCase().replace(/^@+/, '');
    if (authorUser && bannedSet.has(authorUser)) {
      return false;
    }

    if (activeSoundFilter && activeSoundFilter.postIds.length > 0) {
      if (!activeSoundFilter.postIds.includes(item.id)) {
        return false;
      }
    }
    if (activeTagFilter) {
      const cleanActiveTag = activeTagFilter.replace(/^#+/, '').toLowerCase();
      if (!item.tags.some((t) => t.replace(/^#+/, '').toLowerCase() === cleanActiveTag)) {
        return false;
      }
    }
    if (trimmedSearch) {
      const s = scorePostSearchMatch(item, trimmedSearch, localizeTitleAndText(item.title, currentLang));
      if (s <= 0) return false;
    }

    if (currentTab === 'favorites') return Boolean(item.userBookmarked);
    if (!trimmedSearch && blockedKeywords.length > 0) {
      if (matchItemKeywords(item, [], blockedKeywords).matchedBlocked.length > 0) {
        return false;
      }
    }
    if (currentTab === 'following') {
      return Boolean(authorUser && followingSet.has(authorUser));
    }
    if (currentTab === 'foryou') {
      if (!activeTagFilter && !searchLower) {
        if (authorUser && blockedLocalSet.has(authorUser)) return false;
        const kind = classifyPostContentType(item);
        if (hiddenTypeSet.has(kind)) return false;
      }
      return true;
    }

    return matchesStrictFeedTab(item, currentTab);
  });

  const modeBaselineSeenSet = useMemo(
    () => new Set(modeSeenBaselineIds),
    [modeSeenBaselineIds]
  );
  const filteredItems = useMemo(() => {
    let list = baseFilteredItems;
    if (feedFilterMode === 'unseen') {
      list = list
        .filter((p) => isUnseenSubscriptionVideo(p, followingSet, modeBaselineSeenSet))
        .sort(
          (a, b) =>
            new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
        );
    } else if (feedFilterMode === 'trending') {
      const sortedTrending = sortTrendingItems(list);
      if (currentTab !== 'favorites') {
        const unseenT = sortedTrending.filter((p) => !modeBaselineSeenSet.has(p.id));
        const seenT = sortedTrending.filter((p) => modeBaselineSeenSet.has(p.id));
        list = [...unseenT, ...seenT];
      } else {
        list = sortedTrending;
      }
    }
    if (trimmedSearch) {
      list = [...list].sort(
        (a, b) =>
          scorePostSearchMatch(b, trimmedSearch, localizeTitleAndText(b.title, currentLang)) -
          scorePostSearchMatch(a, trimmedSearch, localizeTitleAndText(a.title, currentLang))
      );
    }
    return list;
  }, [baseFilteredItems, feedFilterMode, followingSet, modeBaselineSeenSet, trimmedSearch, currentLang, currentTab]);
  const filteredItemsLengthRef = useRef<number>(filteredItems.length);
  filteredItemsLengthRef.current = filteredItems.length;

  const effectiveAdInterval = adsEnabled && adInterval > 0 ? Math.max(1, adInterval) : 0;
  const activeUserAds = useMemo(
    () =>
      userAds.filter(
        (ad) =>
          ad &&
          ad.videoUrl &&
          (!ad.expiresAt || new Date(ad.expiresAt).getTime() > Date.now())
      ),
    [userAds]
  );

  // Build combined timeline inserting an integrated Ad card only when feed has enough content (>= 3 items)
  const timeline: FeedTimelineSlot[] = useMemo(() => {
    const slots: FeedTimelineSlot[] = [];
    let adCounter = 0;
    let gameCountInBatch = 0;
    const minCadence = effectiveAdInterval > 0 ? Math.max(3, effectiveAdInterval) : 0;
    for (let i = 0; i < filteredItems.length; i++) {
      const item = filteredItems[i];
      slots.push({ kind: 'post', id: item.id, item });
      const isApp = item.type === 'playable_app' || item.category === 'apps' || Boolean(item.customAppConfig);
      const isGame = !isApp && (item.type === 'playable_game' || item.category === 'games' || Boolean(item.customGameConfig));
      if (isGame) gameCountInBatch += 1;
      if (
        minCadence > 0 &&
        filteredItems.length >= minCadence &&
        ((i + 1) % minCadence === 0 ||
          (isGame && gameCountInBatch > 0 && gameCountInBatch % minCadence === 0))
      ) {
        slots.push({
          kind: 'ad',
          id: `ad_slot_${adCounter}`,
          adSlotIndex: adCounter,
        });
        adCounter += 1;
      }
    }
    return slots;
  }, [filteredItems, effectiveAdInterval]);

  // Jump straight to a specific post when selected from Search, Profile, or QR/Share deep link
  useEffect(() => {
    if (!focusedPostId) return;
    if (timeline.length > 0) {
      const idx = timeline.findIndex((s) => s.kind === 'post' && s.id === focusedPostId);
      if (idx !== -1) {
        window.dispatchEvent(new CustomEvent('multiscroll_stop_all_cameras'));
        activeSlotIdRef.current = focusedPostId;
        setCurrentIndex(idx);
        if (onClearFocusedPost) onClearFocusedPost();
        return;
      }
    }
    const expireTimer = window.setTimeout(() => {
      if (onClearFocusedPost) onClearFocusedPost();
    }, 7000);
    return () => window.clearTimeout(expireTimer);
  }, [focusedPostId, timeline, onClearFocusedPost]);

  // Only pick initial item on explicit tab/tag/search change (prioritize unseen posts when returning)
  useEffect(() => {
    if (focusedPostId) return;
    window.dispatchEvent(new CustomEvent('multiscroll_stop_all_cameras'));
    historyIdsRef.current = [];
    postsViewedSinceAdRef.current = 0;
    gamesViewedSinceAdRef.current = 0;
    if (filteredItems.length === 0 || timeline.length === 0) {
      activeSlotIdRef.current = null;
      setCurrentIndex(0);
      return;
    }
    const seenSet = new Set(loadRetentionState().seenPostIds);
    const firstCreatedMs = new Date(filteredItems[0].createdAt || 0).getTime();
    const isFreshlyPublished = Number.isFinite(firstCreatedMs) && Date.now() - firstCreatedMs < 6000;
    let postIdx = 0;
    if (!isFreshlyPublished && !searchLower && currentTab !== 'favorites') {
      const firstUnseenIdx = filteredItems.findIndex(
        (p) => !seenSet.has(p.id) && !sessionSeenPostIdsRef.current.has(p.id)
      );
      if (firstUnseenIdx !== -1) {
        postIdx = firstUnseenIdx;
      }
    }
    const targetId = filteredItems[postIdx]?.id || timeline[0].id;
    const slotIdx = Math.max(0, timeline.findIndex((s) => s.id === targetId));
    activeSlotIdRef.current = timeline[slotIdx]?.id || null;
    setCurrentIndex(slotIdx);
  }, [currentTab, activeTagFilter, searchLower, feedFilterMode, activeSoundFilter?.label]);

  // Keep user anchored on the EXACT slot they are viewing even when background sync or ad toggle updates items
  useEffect(() => {
    if (timeline.length === 0) {
      activeSlotIdRef.current = null;
      return;
    }
    if (activeSlotIdRef.current) {
      const anchoredIdx = timeline.findIndex((s) => s.id === activeSlotIdRef.current);
      if (anchoredIdx !== -1) {
        if (anchoredIdx !== currentIndex) {
          setCurrentIndex(anchoredIdx);
        }
        return;
      }
    }
    const bounded = Math.max(0, Math.min(currentIndex, timeline.length - 1));
    activeSlotIdRef.current = timeline[bounded]?.id || null;
    if (bounded !== currentIndex) {
      setCurrentIndex(bounded);
    }
  }, [timeline]);

  const dispatchStopAllCameras = useCallback(() => {
    window.dispatchEvent(new CustomEvent('multiscroll_stop_all_cameras'));
  }, []);

  // Track sub-millisecond dwell start time & silent real-time passive heartbeats (no likes required)
  const safeIndex = Math.max(0, Math.min(currentIndex, Math.max(0, timeline.length - 1)));
  const currentSlot = timeline[safeIndex];
  const curIdForDwell = currentSlot?.id;
  const curPostIdForRetention = currentSlot?.kind === 'post' ? currentSlot.item.id : null;
  const curPostRef = useRef<MediaItem | undefined>(
    currentSlot?.kind === 'post' ? currentSlot.item : undefined
  );
  curPostRef.current = currentSlot?.kind === 'post' ? currentSlot.item : undefined;

  useEffect(() => {
    postEnteredAtRef.current = getPreciseNow();
    lastReportedDwellMsRef.current = 0;
    if (!curPostIdForRetention) return;

    sessionSeenPostIdsRef.current.add(curPostIdForRetention);
    const seenTimer = window.setTimeout(() => {
      const updated = markPostSeen(curPostIdForRetention, currentTab);
      retentionRef.current = updated;
      if (filteredItemsLengthRef.current === 0) {
        setRetentionSnapshot(updated);
      }
    }, 260);

    // Silent sub-millisecond passive watch-time checkpoints up to 60s
    const checkpointsMs = [1800, 4200, 8500, 15000, 30000, 60000];
    const hbTimers = checkpointsMs.map((delayMs) =>
      window.setTimeout(() => {
        const activeItem = curPostRef.current;
        if (!activeItem || activeItem.id !== curPostIdForRetention) return;
        const totalExactMs = Math.max(
          0.001,
          Math.round((getPreciseNow() - postEnteredAtRef.current) * 1000) / 1000
        );
        const deltaMs = Math.max(
          0.001,
          Math.round((totalExactMs - lastReportedDwellMsRef.current) * 1000) / 1000
        );
        lastReportedDwellMsRef.current = totalExactMs;
        const estRatio =
          activeItem.duration && activeItem.duration > 0
            ? Math.min(1, totalExactMs / (activeItem.duration * 1000))
            : undefined;
        storage.recordInterestSignal(activeItem, 'dwell_heartbeat', deltaMs, estRatio);
      }, delayMs)
    );

    return () => {
      window.clearTimeout(seenTimer);
      hbTimers.forEach((t) => window.clearTimeout(t));
    };
  }, [curIdForDwell, curPostIdForRetention, currentTab]);

  // Pre-compute deterministic next & prev timeline indices so buffered neighbor cards match swipe targets 1:1
  const plannedNextDecision = useMemo(() => {
    if (timeline.length <= 1 || filteredItems.length === 0) {
      return { nextTimelineIdx: 0, isAdStep: false, allSeenWrapped: false };
    }
    const curSlot = timeline[safeIndex];
    const adTriggerThreshold = effectiveAdInterval > 0 ? Math.max(3, effectiveAdInterval) : 0;
    const projectedPostsSinceAd =
      curSlot?.kind === 'post' ? postsViewedSinceAdRef.current + 1 : 0;
    const isCurGame =
      curSlot?.kind === 'post' &&
      !(
        curSlot.item.type === 'playable_app' ||
        curSlot.item.category === 'apps' ||
        Boolean(curSlot.item.customAppConfig)
      ) &&
      (curSlot.item.type === 'playable_game' ||
        curSlot.item.category === 'games' ||
        Boolean(curSlot.item.customGameConfig));
    const projectedGamesSinceAd =
      curSlot?.kind === 'post'
        ? gamesViewedSinceAdRef.current + (isCurGame ? 1 : 0)
        : 0;

    if (
      adTriggerThreshold > 0 &&
      filteredItems.length >= adTriggerThreshold &&
      curSlot?.kind === 'post' &&
      (projectedGamesSinceAd >= adTriggerThreshold ||
        projectedPostsSinceAd >= adTriggerThreshold)
    ) {
      const adSlots = timeline
        .map((s, idx) => ({ s, idx }))
        .filter((entry) => entry.s.kind === 'ad');
      if (adSlots.length > 0) {
        const nextAd = adSlots.find((entry) => entry.idx > safeIndex) || adSlots[0];
        if (nextAd.idx !== safeIndex) {
          return { nextTimelineIdx: nextAd.idx, isAdStep: true, allSeenWrapped: false };
        }
      }
    }

    const curFilteredIdx =
      curSlot?.kind === 'post'
        ? Math.max(0, filteredItems.findIndex((i) => i.id === curSlot.item.id))
        : Math.max(
            0,
            filteredItems.findIndex((i) => i.id === timeline[Math.max(0, safeIndex - 1)]?.id)
          );
    const seenCombinedSet = new Set<string>([
      ...retentionRef.current.seenPostIds,
      ...sessionSeenPostIdsRef.current,
      ...(curSlot?.kind === 'post' ? [curSlot.item.id] : []),
    ]);
    const combinedHistoryIds = Array.from(
      new Set<string>([
        ...historyIdsRef.current,
        ...sessionSeenPostIdsRef.current,
        ...(curSlot?.kind === 'post' ? [curSlot.item.id] : []),
      ])
    );

    let nextFilteredIdx: number;
    let allSeenWrapped: boolean;
    if (feedFilterMode === 'trending' || feedFilterMode === 'unseen') {
      const nextUnseenForward = filteredItems.findIndex(
        (it, idx) => idx > curFilteredIdx && !seenCombinedSet.has(it.id)
      );
      const nextUnseenWrap =
        nextUnseenForward !== -1
          ? nextUnseenForward
          : filteredItems.findIndex(
              (it, idx) => idx !== curFilteredIdx && !seenCombinedSet.has(it.id)
            );
      if (nextUnseenWrap !== -1) {
        nextFilteredIdx = nextUnseenWrap;
        allSeenWrapped = false;
      } else {
        allSeenWrapped = true;
        nextFilteredIdx = curFilteredIdx >= filteredItems.length - 1 ? 0 : curFilteredIdx + 1;
      }
    } else {
      const step = selectAlgorithmNextStep(
        filteredItems,
        curFilteredIdx,
        combinedHistoryIds,
        Array.from(seenCombinedSet)
      );
      nextFilteredIdx = step.nextIndex;
      allSeenWrapped = step.allSeenWrapped;
    }

    const nextItemId = filteredItems[nextFilteredIdx]?.id;
    let nextTimelineIdx = timeline.findIndex((s) => s.kind === 'post' && s.id === nextItemId);
    if (nextTimelineIdx === -1 || (timeline.length > 1 && nextTimelineIdx === safeIndex)) {
      let fallbackIdx = (safeIndex + 1) % timeline.length;
      for (let stepOffset = 1; stepOffset < timeline.length; stepOffset++) {
        const candIdx = (safeIndex + stepOffset) % timeline.length;
        const candSlot = timeline[candIdx];
        if (candSlot && candSlot.id !== curSlot?.id && candSlot.kind === 'post') {
          fallbackIdx = candIdx;
          break;
        }
      }
      nextTimelineIdx = fallbackIdx;
    }

    return { nextTimelineIdx, isAdStep: false, allSeenWrapped };
  }, [safeIndex, timeline, filteredItems, effectiveAdInterval, feedFilterMode, navEpoch]);

  const plannedPrevTimelineIdx = useMemo(() => {
    if (timeline.length <= 1) return -1;
    const hist = historyIdsRef.current;
    for (let i = hist.length - 1; i >= 0; i--) {
      const found = timeline.findIndex((s) => s.id === hist[i]);
      if (found !== -1 && found !== safeIndex) return found;
    }
    return safeIndex > 0 ? safeIndex - 1 : timeline.length - 1;
  }, [safeIndex, timeline, navEpoch]);

  // Preload exact planned next + prev + lookahead visuals/media aggressively when NOT in Eco Data or slow cellular mode
  useEffect(() => {
    if (timeline.length === 0 || isSlowNetwork) return;
    const realNextSlot =
      timeline.length > 1 ? timeline[plannedNextDecision.nextTimelineIdx] : undefined;
    const realPrevSlot =
      plannedPrevTimelineIdx >= 0 ? timeline[plannedPrevTimelineIdx] : undefined;
    const candidates = [
      realNextSlot,
      realPrevSlot,
      timeline[(safeIndex + 1) % timeline.length],
      timeline[(safeIndex + 2) % timeline.length],
    ];
    const seenUrls = new Set<string>();
    candidates.forEach((slot) => {
      if (slot?.kind !== 'post') return;
      const firstPptImg =
        slot.item.presentationMeta?.slides?.[0]?.canvas?.renderedImageUrl ||
        slot.item.presentationMeta?.slides?.[0]?.imageUrl ||
        '';
      const coverSrc =
        slot.item.musicAlbumMeta?.coverUrl ||
        slot.item.posterUrl ||
        firstPptImg ||
        slot.item.mediaUrl ||
        '';
      if (
        !coverSrc ||
        coverSrc.startsWith('blob:') ||
        coverSrc.startsWith('data:video') ||
        (coverSrc.startsWith('data:') && coverSrc.length === 2000) ||
        seenUrls.has(coverSrc)
      ) {
        return;
      }
      if (
        slot.item.type === 'photo' ||
        slot.item.type === 'gif' ||
        slot.item.type === 'audio_track' ||
        slot.item.type === 'presentation' ||
        Boolean(slot.item.posterUrl) ||
        Boolean(firstPptImg) ||
        /\.(jpg|jpeg|png|webp|gif|svg)(\?.*)?$/i.test(coverSrc)
      ) {
        seenUrls.add(coverSrc);
        const img = new Image();
        img.referrerPolicy = 'no-referrer';
        img.src = coverSrc;
      }
    });

    const tempVideos: HTMLVideoElement[] = [];
    const tempAudios: HTMLAudioElement[] = [];
    if (realNextSlot?.kind === 'post') {
      const nextItem = realNextSlot.item;
      const isVideoLike =
        (nextItem.type === 'video' || nextItem.category === 'films') &&
        !nextItem.customGameConfig &&
        !nextItem.customAppConfig;
      const vUrl = nextItem.mediaUrl || '';
      if (isVideoLike && vUrl && !vUrl.startsWith('blob:') && !vUrl.startsWith('data:')) {
        const vid = document.createElement('video');
        vid.preload = 'metadata';
        vid.muted = true;
        vid.playsInline = true;
        vid.src = vUrl;
        tempVideos.push(vid);
      }
      const aUrl =
        nextItem.audioUrl ||
        (nextItem.type === 'audio_track' || nextItem.category === 'music' ? nextItem.mediaUrl : '');
      if (
        aUrl &&
        !aUrl.startsWith('blob:') &&
        !aUrl.startsWith('data:') &&
        /\.(mp3|wav|ogg|m4a|aac|flac|webm)(\?.*)?$/i.test(aUrl)
      ) {
        const aud = new Audio();
        aud.preload = 'metadata';
        aud.src = aUrl;
        tempAudios.push(aud);
      }
    }

    return () => {
      tempVideos.forEach((v) => {
        try {
          v.pause();
          v.removeAttribute('src');
          v.load();
        } catch {
          // ignore cleanup failure
        }
      });
      tempAudios.forEach((a) => {
        try {
          a.pause();
          a.removeAttribute('src');
          a.load();
        } catch {
          // ignore cleanup failure
        }
      });
    };
  }, [safeIndex, timeline, isSlowNetwork, plannedNextDecision.nextTimelineIdx, plannedPrevTimelineIdx]);

  // Algorithmic Navigation with sub-millisecond real-time watch-duration capture (0.001ms precision)
  const recordDwellAndImpression = useCallback((active?: MediaItem) => {
    if (!active) return;
    storage.recordPostImpression(active.id, active.likes, Boolean(active.isUserUploaded));
    const totalExactMs = Math.max(
      0.001,
      Math.round((getPreciseNow() - postEnteredAtRef.current) * 1000) / 1000
    );
    const deltaMs = Math.max(
      0.001,
      Math.round((totalExactMs - lastReportedDwellMsRef.current) * 1000) / 1000
    );
    lastReportedDwellMsRef.current = totalExactMs;
    const estRatio =
      active.duration && active.duration > 0
        ? Math.min(1, totalExactMs / (active.duration * 1000))
        : undefined;

    if (totalExactMs < 1800) {
      storage.recordInterestSignal(active, 'dwell_skip', deltaMs, estRatio);
    } else if (totalExactMs >= 2600) {
      storage.recordInterestSignal(active, 'dwell_engaged', deltaMs, estRatio);
    } else if (deltaMs > 0) {
      storage.recordInterestSignal(active, 'dwell_heartbeat', deltaMs, estRatio);
    }
  }, []);

  const goToNext = useCallback((dragOffsetY = 0) => {
    dispatchStopAllCameras();
    if (timeline.length <= 1 || filteredItems.length === 0) return;

    const activeSlot = timeline[safeIndex];
    if (activeSlot?.kind === 'post') {
      recordDwellAndImpression(activeSlot.item);
      sessionSeenPostIdsRef.current.add(activeSlot.item.id);
      postsViewedSinceAdRef.current += 1;
      const isApp =
        activeSlot.item.type === 'playable_app' ||
        activeSlot.item.category === 'apps' ||
        Boolean(activeSlot.item.customAppConfig);
      const isGame =
        !isApp &&
        (activeSlot.item.type === 'playable_game' ||
          activeSlot.item.category === 'games' ||
          Boolean(activeSlot.item.customGameConfig));
      if (isGame) {
        gamesViewedSinceAdRef.current += 1;
      }
    } else if (activeSlot?.kind === 'ad') {
      postsViewedSinceAdRef.current = 0;
      gamesViewedSinceAdRef.current = 0;
    }

    if (activeSlot?.id) {
      historyIdsRef.current.push(activeSlot.id);
      if (historyIdsRef.current.length > 120) historyIdsRef.current.shift();
    }

    const updatedRetention =
      activeSlot?.kind === 'post' ? markPostSeen(activeSlot.item.id, currentTab) : retentionRef.current;
    if (activeSlot?.kind === 'post') {
      retentionRef.current = updatedRetention;
    }

    // Proactively pull fresh posts from server whenever remaining unseen count runs low
    const seenCombinedSet = new Set<string>([
      ...updatedRetention.seenPostIds,
      ...sessionSeenPostIdsRef.current,
    ]);
    let remainingUnseenCount = 0;
    for (const candidate of filteredItems) {
      if (!seenCombinedSet.has(candidate.id)) remainingUnseenCount += 1;
    }
    if (currentIndex >= timeline.length - 4 || remainingUnseenCount <= 5) {
      onLoadMoreInfinite();
    }

    if (plannedNextDecision.allSeenWrapped) {
      setRetentionSnapshot(updatedRetention);
      onLoadMoreInfinite();
    }
    if (plannedNextDecision.isAdStep) {
      postsViewedSinceAdRef.current = 0;
      gamesViewedSinceAdRef.current = 0;
    }

    const nextTimelineIdx = plannedNextDecision.nextTimelineIdx;
    activeSlotIdRef.current = timeline[nextTimelineIdx]?.id || null;
    if (!saveData && typeof navigator !== 'undefined' && navigator.vibrate) {
      try { navigator.vibrate(8); } catch {}
    }

    activeVerticalDragYRef.current = 0;
    if (stageWrapperRef.current) {
      stageWrapperRef.current.style.transition = '';
      stageWrapperRef.current.style.transform = '';
      stageWrapperRef.current.style.opacity = '';
    }
    pendingSlideAnimRef.current = {
      dir: 'next',
      dragOffsetY: Number.isFinite(dragOffsetY) ? dragOffsetY : 0,
      fromSlotId: activeSlot?.id,
    };
    if (activeSlot) {
      setOutgoingTransitionSlot({ slot: activeSlot, dir: 'next' });
    }
    setCurrentIndex(nextTimelineIdx);
    setNavEpoch((n) => n + 1);
  }, [currentIndex, safeIndex, timeline, filteredItems, plannedNextDecision, currentTab, saveData, onLoadMoreInfinite, dispatchStopAllCameras, recordDwellAndImpression]);

  const goToPrev = useCallback((dragOffsetY = 0) => {
    dispatchStopAllCameras();
    if (timeline.length <= 1) return;
    const activeSlot = timeline[safeIndex];
    if (activeSlot?.kind === 'post') {
      recordDwellAndImpression(activeSlot.item);
      sessionSeenPostIdsRef.current.add(activeSlot.item.id);
      retentionRef.current = markPostSeen(activeSlot.item.id, currentTab);
    }
    let prevIdx = -1;
    while (historyIdsRef.current.length > 0 && prevIdx === -1) {
      const prevSlotId = historyIdsRef.current.pop()!;
      const found = timeline.findIndex((s) => s.id === prevSlotId);
      if (found !== -1 && found !== safeIndex) {
        prevIdx = found;
      }
    }
    if (prevIdx === -1) {
      prevIdx = safeIndex > 0 ? safeIndex - 1 : timeline.length - 1;
    }
    activeSlotIdRef.current = timeline[prevIdx]?.id || null;
    if (!saveData && typeof navigator !== 'undefined' && navigator.vibrate) {
      try { navigator.vibrate(8); } catch {}
    }
    activeVerticalDragYRef.current = 0;
    if (stageWrapperRef.current) {
      stageWrapperRef.current.style.transition = '';
      stageWrapperRef.current.style.transform = '';
      stageWrapperRef.current.style.opacity = '';
    }
    pendingSlideAnimRef.current = {
      dir: 'prev',
      dragOffsetY: Number.isFinite(dragOffsetY) ? dragOffsetY : 0,
      fromSlotId: activeSlot?.id,
    };
    if (activeSlot) {
      setOutgoingTransitionSlot({ slot: activeSlot, dir: 'prev' });
    }
    setCurrentIndex(prevIdx);
    setNavEpoch((n) => n + 1);
  }, [safeIndex, timeline, currentTab, saveData, dispatchStopAllCameras, recordDwellAndImpression]);

  const curItem = currentSlot?.kind === 'post' ? currentSlot.item : undefined;
  const curItemRef = useRef<MediaItem | undefined>(curItem);
  curItemRef.current = curItem;

  useEffect(() => {
    setQuickPanelMode(null);
    setHorizontalPeekDir(null);
  }, [currentSlot?.id, currentTab]);

  // Manual Keyboard navigation (ArrowUp/ArrowDown only when NOT playing an interactive game or inside QuickSwipeDrawer)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      const targetTag = el?.tagName?.toLowerCase() || '';
      if (['input', 'textarea', 'select'].includes(targetTag) || el?.isContentEditable) {
        return;
      }

      if (quickPanelModeRef.current !== null) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setQuickPanelMode((prev) => (prev === 'comments' ? 'share' : null));
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          setQuickPanelMode((prev) => (prev === 'share' ? 'comments' : null));
        }
        return;
      }

      const isPlayingGame =
        curItem?.type === 'playable_game' ||
        curItem?.type === 'playable_app' ||
        Boolean(el?.closest('[data-interactive-game="true"], [data-interactive-app="true"]'));

      if (!isPlayingGame && (e.key === 'ArrowUp' || e.key === 'k')) {
        e.preventDefault();
        goToPrev();
      } else if (!isPlayingGame && (e.key === 'ArrowDown' || e.key === 'j')) {
        e.preventDefault();
        goToNext();
      } else if (e.key === 'l' && !isPlayingGame && curItem) {
        e.preventDefault();
        if (isGuest) {
          onRequireAuth?.();
          return;
        }
        onToggleLike(curItem.id);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goToNext, goToPrev, curItem, onToggleLike, isGuest, onRequireAuth]);

  const goToNextRef = useRef(goToNext);
  goToNextRef.current = goToNext;
  const goToPrevRef = useRef(goToPrev);
  goToPrevRef.current = goToPrev;
  const timelineLengthRef = useRef<number>(timeline.length);
  timelineLengthRef.current = timeline.length;

  const localizeFeedTab = useCallback(
    (tab: FeedTab): string => {
      const labels: Record<FeedTab, string> = {
        foryou: translate(currentLang, 'tabForYou'),
        following: translate(currentLang, 'tabFollowing'),
        videos: translate(currentLang, 'tabVideos'),
        images: translate(currentLang, 'tabImages'),
        games: translate(currentLang, 'tabGames'),
        apps: translate(currentLang, 'tabApps'),
        films: translate(currentLang, 'tabFilms'),
        music: translate(currentLang, 'tabMusic'),
        powerpoint: translate(currentLang, 'tabPowerPoint'),
        camera: translate(currentLang, 'tabCamera'),
        gifs: translate(currentLang, 'tabGifs'),
        favorites: translate(currentLang, 'tabFavorites'),
      };
      return labels[tab] || tab;
    },
    [currentLang]
  );

  const canScrollElementY = useCallback((el: HTMLElement, dir: 1 | -1): boolean => {
    if (el.scrollHeight <= el.clientHeight + 8) return false;
    if (dir > 0) {
      return el.scrollTop + el.clientHeight < el.scrollHeight - 2;
    }
    return el.scrollTop > 2;
  }, []);

  const findScrollableYAncestor = useCallback(
    (target: HTMLElement | null, root: HTMLElement | null, dir?: 1 | -1): HTMLElement | null => {
      let walker: HTMLElement | null = target;
      while (walker && walker !== root) {
        if (walker.scrollHeight > walker.clientHeight + 8) {
          const overflowY = window.getComputedStyle(walker).overflowY;
          if (overflowY === 'auto' || overflowY === 'scroll') {
            if (!dir || canScrollElementY(walker, dir)) {
              return walker;
            }
          }
        }
        walker = walker.parentElement;
      }
      return null;
    },
    [canScrollElementY]
  );

  const findScrollableXAncestor = useCallback(
    (target: HTMLElement | null, root: HTMLElement | null): HTMLElement | null => {
      let walker: HTMLElement | null = target;
      while (walker && walker !== root) {
        if (walker.scrollWidth > walker.clientWidth + 8) {
          const overflowX = window.getComputedStyle(walker).overflowX;
          if (overflowX === 'auto' || overflowX === 'scroll') {
            return walker;
          }
        }
        walker = walker.parentElement;
      }
      return null;
    },
    []
  );

  const canHorizontalSwipeOnTarget = useCallback(
    (target: HTMLElement | null): boolean => {
      const activePost = curItemRef.current;
      if (!activePost || quickPanelModeRef.current !== null) return false;
      if (
        activePost.type === 'playable_game' ||
        activePost.type === 'playable_app' ||
        activePost.type === 'presentation' ||
        Boolean(activePost.customGameConfig) ||
        Boolean(activePost.customAppConfig)
      ) {
        return false;
      }
      if (
        target?.closest(
          'button, a, input, textarea, select, [role="dialog"], [data-scrollable-modal="true"], [data-swipe-lock="true"], [data-prevent-swipe="true"], [data-quick-swipe-drawer="true"], [data-interactive-game="true"], [data-interactive-app="true"], iframe'
        )
      ) {
        return false;
      }
      if (findScrollableXAncestor(target, containerRef.current)) {
        return false;
      }
      return true;
    },
    [findScrollableXAncestor]
  );

  // GPU-composited continuous vertical track animation (zero flash / zero jump on drag release & wheel)
  React.useLayoutEffect(() => {
    const anim = pendingSlideAnimRef.current;
    if (!anim) return;
    pendingSlideAnimRef.current = null;
    const track = stageTrackRef.current;
    const stageH = containerRef.current?.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 700);
    if (!track || saveData) {
      if (track) {
        track.style.transition = 'none';
        track.style.transform = 'translate3d(0, 0, 0)';
      }
      setOutgoingTransitionSlot(null);
      return;
    }

    const startY = anim.dir === 'next' ? stageH + anim.dragOffsetY : -stageH + anim.dragOffsetY;
    track.style.transition = 'none';
    track.style.transform = `translate3d(0, ${startY.toFixed(1)}px, 0)`;
    // Flush layout before triggering smooth settle transition
    void track.offsetHeight;
    track.style.transition = 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)';
    track.style.transform = 'translate3d(0, 0, 0)';

    if (slideSettleTimerRef.current) {
      window.clearTimeout(slideSettleTimerRef.current);
    }
    slideSettleTimerRef.current = window.setTimeout(() => {
      slideSettleTimerRef.current = null;
      setOutgoingTransitionSlot(null);
      if (track) {
        track.style.transition = '';
        track.style.transform = 'translate3d(0, 0, 0)';
      }
    }, 280);
  }, [currentIndex, navEpoch, saveData]);

  const springBackStage = useCallback(() => {
    activeVerticalDragYRef.current = 0;
    const hEl = stageWrapperRef.current;
    if (hEl && hEl.style.transform) {
      hEl.style.transition = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)';
      hEl.style.transform = 'translate3d(0, 0, 0) scale(1)';
    }
    const track = stageTrackRef.current;
    if (track && track.style.transform && track.style.transform !== 'translate3d(0, 0, 0)') {
      track.style.transition = 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)';
      track.style.transform = 'translate3d(0, 0, 0)';
    }
  }, []);

  const hasTimelineItems = filteredItems.length > 0;

  // Fluid Mouse Wheel / Trackpad navigation (native non-passive listener prevents outer rubber-band bounce)
  useEffect(() => {
    if (!hasTimelineItems) return;
    const containerEl = containerRef.current;
    if (!containerEl) return;

    const onNativeWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest('[role="dialog"], [data-scrollable-modal="true"], [data-quick-swipe-drawer="true"], input, textarea, select')
      ) {
        return;
      }

      let dy = e.deltaY;
      let dx = e.deltaX;
      if (e.deltaMode === 1) {
        dy *= 32;
        dx *= 32;
      } else if (e.deltaMode === 2) {
        dy *= containerEl.clientHeight || 600;
        dx *= containerEl.clientWidth || 600;
      }

      if (Math.abs(dx) > Math.abs(dy) * 1.25) {
        if (Math.abs(dx) >= 34 && canHorizontalSwipeOnTarget(target)) {
          const nowH = getPreciseNow();
          if (nowH >= horizontalWheelCooldownRef.current) {
            e.preventDefault();
            horizontalWheelCooldownRef.current = nowH + 500;
            sound.playSFX('coin');
            setQuickPanelMode(dx > 0 ? 'comments' : 'share');
          }
        }
        return;
      }
      const absY = Math.abs(dy);
      if (absY < 1) return;

      const wheelDir: 1 | -1 = dy > 0 ? 1 : -1;
      if (findScrollableYAncestor(target, containerEl, wheelDir)) {
        return;
      }
      if (timelineLengthRef.current <= 1) return;

      e.preventDefault();

      const now = getPreciseNow();
      const gapSinceLastEvent = now - lastWheelTimeRef.current;
      lastWheelTimeRef.current = now;

      if (gapSinceLastEvent > 400 || wheelDir !== lastWheelDirRef.current) {
        wheelDeltaAccumRef.current = 0;
        wheelPostFireTrackpadTailRef.current = false;
      }
      lastWheelDirRef.current = wheelDir;

      if (now < wheelCooldownUntilRef.current || isScrollingRef.current) {
        lastWheelAbsDeltaRef.current = absY;
        wheelDeltaAccumRef.current = 0;
        return;
      }

      // Suppress ONLY brief strictly-decaying trackpad inertia tail right after cooldown (never steady/deliberate scrolls)
      if (wheelPostFireTrackpadTailRef.current) {
        const withinTailWindow = now <= wheelTailExpiresAtRef.current;
        const isTinyShrinkingTail =
          withinTailWindow &&
          absY <= 10 &&
          (absY < lastWheelAbsDeltaRef.current || absY <= 4) &&
          gapSinceLastEvent < 70;
        if (isTinyShrinkingTail) {
          lastWheelAbsDeltaRef.current = absY;
          return;
        }
        wheelPostFireTrackpadTailRef.current = false;
      }

      lastWheelAbsDeltaRef.current = absY;
      wheelDeltaAccumRef.current += dy;

      const isDiscreteStep = absY >= 12 && gapSinceLastEvent >= 28;
      if (!isDiscreteStep && Math.abs(wheelDeltaAccumRef.current) < 14 && absY < 16) {
        return;
      }

      isScrollingRef.current = true;
      wheelCooldownUntilRef.current = now + 165;
      wheelTailExpiresAtRef.current = now + 320;
      wheelPostFireTrackpadTailRef.current = true;
      const direction = wheelDeltaAccumRef.current !== 0 ? (wheelDeltaAccumRef.current > 0 ? 1 : -1) : wheelDir;
      wheelDeltaAccumRef.current = 0;

      if (direction > 0) {
        goToNextRef.current(0);
      } else {
        goToPrevRef.current(0);
      }

      if (wheelReleaseTimerRef.current) {
        window.clearTimeout(wheelReleaseTimerRef.current);
      }
      wheelReleaseTimerRef.current = window.setTimeout(() => {
        isScrollingRef.current = false;
      }, 165);
    };

    containerEl.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => {
      if (wheelReleaseTimerRef.current) {
        window.clearTimeout(wheelReleaseTimerRef.current);
        wheelReleaseTimerRef.current = null;
      }
      isScrollingRef.current = false;
      containerEl.removeEventListener('wheel', onNativeWheel);
    };
  }, [hasTimelineItems, findScrollableYAncestor, canHorizontalSwipeOnTarget]);

  // Fluid Touch swipe navigation (1:1 GPU-composited vertical feed sliding + horizontal quick Comments/Share navigation)
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1 || quickPanelModeRef.current !== null) {
      touchActiveRef.current = false;
      touchAxisRef.current = 'undecided';
      touchScrollableElRef.current = null;
      touchTargetRef.current = null;
      setHorizontalPeekDir(null);
      springBackStage();
      return;
    }

    const target = e.target as HTMLElement | null;
    const isSwipeLockedControl = Boolean(
      target?.closest('input, textarea, select, [role="dialog"], [data-scrollable-modal="true"], [data-swipe-lock="true"], [data-quick-swipe-drawer="true"], iframe')
    );

    if (isSwipeLockedControl) {
      touchActiveRef.current = false;
      touchAxisRef.current = 'undecided';
      touchScrollableElRef.current = null;
      touchTargetRef.current = null;
      return;
    }

    suppressNextClickRef.current = false;
    touchTargetRef.current = target;
    touchScrollableElRef.current = findScrollableYAncestor(target, containerRef.current);
    touchActiveRef.current = true;
    touchAxisRef.current = 'undecided';
    touchStartTimeRef.current = getPreciseNow();
    touchMoveStartTimeRef.current = 0;
    touchStartYRef.current = e.touches[0].clientY;
    touchEndYRef.current = e.touches[0].clientY;
    touchStartXRef.current = e.touches[0].clientX;
    touchEndXRef.current = e.touches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchActiveRef.current) return;
    if (e.touches.length !== 1) {
      touchActiveRef.current = false;
      touchAxisRef.current = 'undecided';
      touchScrollableElRef.current = null;
      touchTargetRef.current = null;
      setHorizontalPeekDir(null);
      springBackStage();
      return;
    }

    touchEndYRef.current = e.touches[0].clientY;
    touchEndXRef.current = e.touches[0].clientX;
    const deltaY = touchEndYRef.current - touchStartYRef.current;
    const deltaX = touchEndXRef.current - touchStartXRef.current;
    const dist = Math.hypot(deltaX, deltaY);

    if (touchMoveStartTimeRef.current === 0 && dist >= 4) {
      touchMoveStartTimeRef.current = getPreciseNow();
    }

    if (touchAxisRef.current === 'undecided') {
      if (dist < 10) return;
      if (Math.abs(deltaX) > Math.abs(deltaY) * 1.35) {
        if (!canHorizontalSwipeOnTarget(touchTargetRef.current)) {
          touchAxisRef.current = 'horizontal';
          touchActiveRef.current = false;
          touchScrollableElRef.current = null;
          setHorizontalPeekDir(null);
          springBackStage();
          return;
        }
        touchAxisRef.current = 'horizontal';
      } else {
        // If inside an inner scrollable element that can still scroll in this gesture direction, let it scroll
        const swipeFeedDir: 1 | -1 = deltaY < 0 ? 1 : -1;
        if (touchScrollableElRef.current && canScrollElementY(touchScrollableElRef.current, swipeFeedDir)) {
          touchActiveRef.current = false;
          touchAxisRef.current = 'undecided';
          touchScrollableElRef.current = null;
          return;
        }
        touchAxisRef.current = 'vertical';
      }
    }

    if (touchAxisRef.current === 'horizontal') {
      const nextPeek: 'left' | 'right' = deltaX < 0 ? 'left' : 'right';
      setHorizontalPeekDir((prev) => (prev === nextPeek ? prev : nextPeek));
      if (stageWrapperRef.current) {
        const dampedX = Math.max(-130, Math.min(130, deltaX * 0.56));
        const scale = (1 - Math.min(0.022, Math.abs(dampedX) * 0.00018)).toFixed(4);
        stageWrapperRef.current.style.transition = 'none';
        stageWrapperRef.current.style.transform = `translate3d(${dampedX.toFixed(1)}px, 0, 0) scale(${scale})`;
      }
      return;
    }

    if (touchAxisRef.current === 'vertical' && stageTrackRef.current) {
      const maxH = containerRef.current?.clientHeight || 700;
      const trackDelta =
        timeline.length <= 1
          ? Math.max(-120, Math.min(120, deltaY * 0.25))
          : Math.max(-maxH, Math.min(maxH, deltaY * 0.94));
      activeVerticalDragYRef.current = trackDelta;
      if (singleNeighborElRef.current) {
        singleNeighborElRef.current.style.transform =
          trackDelta > 0 ? 'translate3d(0, -100%, 0)' : 'translate3d(0, 100%, 0)';
      }
      stageTrackRef.current.style.transition = 'none';
      stageTrackRef.current.style.transform = `translate3d(0, ${trackDelta.toFixed(1)}px, 0)`;
    }
  };

  const handleTouchEnd = () => {
    lastTouchEndAtRef.current = getPreciseNow();
    touchScrollableElRef.current = null;
    touchTargetRef.current = null;
    setHorizontalPeekDir(null);
    if (!touchActiveRef.current) return;
    const axis = touchAxisRef.current;
    touchActiveRef.current = false;
    touchAxisRef.current = 'undecided';

    if (axis === 'horizontal') {
      const diffX = touchEndXRef.current - touchStartXRef.current;
      const absX = Math.abs(diffX);
      const activeStart = touchMoveStartTimeRef.current || touchStartTimeRef.current;
      const elapsedMs = Math.max(16, getPreciseNow() - activeStart);
      const velocityX = absX / elapsedMs;
      springBackStage();

      if (absX >= 48 || (velocityX >= 0.24 && absX >= 22)) {
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 320);
        if (!saveData && typeof navigator !== 'undefined' && navigator.vibrate) {
          try { navigator.vibrate(10); } catch {}
        }
        sound.playSFX('coin');
        setQuickPanelMode(diffX < 0 ? 'comments' : 'share');
      }
      return;
    }

    if (axis !== 'vertical') {
      return;
    }

    const diffY = touchStartYRef.current - touchEndYRef.current;
    const absY = Math.abs(diffY);
    if (absY >= 10) {
      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 320);
    }

    const activeStart = touchMoveStartTimeRef.current || touchStartTimeRef.current;
    const elapsedMs = Math.max(16, getPreciseNow() - activeStart);
    const velocity = absY / elapsedMs;
    const distThreshold = Math.min(28, stageMetrics.swipeThresholdPx);
    const currentDragOffsetY = activeVerticalDragYRef.current;

    if (
      timeline.length > 1 &&
      (absY >= distThreshold || (velocity >= 0.20 && absY >= 16))
    ) {
      if (diffY > 0) {
        goToNext(currentDragOffsetY);
      } else {
        goToPrev(currentDragOffsetY);
      }
    } else {
      springBackStage();
    }
  };

  const handleTouchCancel = () => {
    lastTouchEndAtRef.current = getPreciseNow();
    touchScrollableElRef.current = null;
    touchTargetRef.current = null;
    touchActiveRef.current = false;
    touchAxisRef.current = 'undecided';
    setHorizontalPeekDir(null);
    springBackStage();
  };

  // Desktop Mouse Drag fallback (supports 1:1 vertical feed slide & horizontal quick Comments/Share swipe)
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0 || touchActiveRef.current || quickPanelModeRef.current !== null) return;
    if (getPreciseNow() - lastTouchEndAtRef.current < 700) return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest('button, a, input, textarea, select, [role="dialog"], [data-scrollable-modal="true"], [data-swipe-lock="true"], [data-quick-swipe-drawer="true"], iframe')
    ) {
      return;
    }
    suppressNextClickRef.current = false;
    mouseTargetRef.current = target;
    mouseScrollableElRef.current = findScrollableYAncestor(target, containerRef.current);
    mouseDragActiveRef.current = true;
    mouseDragAxisRef.current = 'undecided';
    mouseStartTimeRef.current = getPreciseNow();
    mouseStartYRef.current = e.clientY;
    mouseEndYRef.current = e.clientY;
    mouseStartXRef.current = e.clientX;
    mouseEndXRef.current = e.clientX;
    mouseMoveStartTimeRef.current = 0;
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!mouseDragActiveRef.current) return;
    mouseEndYRef.current = e.clientY;
    mouseEndXRef.current = e.clientX;
    const deltaY = mouseEndYRef.current - mouseStartYRef.current;
    const deltaX = mouseEndXRef.current - mouseStartXRef.current;
    const dist = Math.hypot(deltaX, deltaY);

    if (mouseMoveStartTimeRef.current === 0 && dist >= 4) {
      mouseMoveStartTimeRef.current = getPreciseNow();
    }

    if (mouseDragAxisRef.current === 'undecided') {
      if (dist < 10) return;
      if (Math.abs(deltaX) > Math.abs(deltaY) * 1.35) {
        if (!canHorizontalSwipeOnTarget(mouseTargetRef.current)) {
          mouseDragAxisRef.current = 'horizontal';
          mouseDragActiveRef.current = false;
          mouseScrollableElRef.current = null;
          setHorizontalPeekDir(null);
          springBackStage();
          return;
        }
        mouseDragAxisRef.current = 'horizontal';
      } else {
        const dragFeedDir: 1 | -1 = deltaY < 0 ? 1 : -1;
        if (mouseScrollableElRef.current && canScrollElementY(mouseScrollableElRef.current, dragFeedDir)) {
          mouseDragActiveRef.current = false;
          mouseDragAxisRef.current = 'undecided';
          mouseScrollableElRef.current = null;
          return;
        }
        mouseDragAxisRef.current = 'vertical';
      }
    }

    if (mouseDragAxisRef.current === 'horizontal') {
      const nextPeek: 'left' | 'right' = deltaX < 0 ? 'left' : 'right';
      setHorizontalPeekDir((prev) => (prev === nextPeek ? prev : nextPeek));
      if (stageWrapperRef.current) {
        const dampedX = Math.max(-120, Math.min(120, deltaX * 0.52));
        const scale = (1 - Math.min(0.022, Math.abs(dampedX) * 0.00018)).toFixed(4);
        stageWrapperRef.current.style.transition = 'none';
        stageWrapperRef.current.style.transform = `translate3d(${dampedX.toFixed(1)}px, 0, 0) scale(${scale})`;
      }
      return;
    }

    if (mouseDragAxisRef.current === 'vertical' && stageTrackRef.current) {
      const maxH = containerRef.current?.clientHeight || 700;
      const trackDelta =
        timeline.length <= 1
          ? Math.max(-120, Math.min(120, deltaY * 0.25))
          : Math.max(-maxH, Math.min(maxH, deltaY * 0.92));
      activeVerticalDragYRef.current = trackDelta;
      if (singleNeighborElRef.current) {
        singleNeighborElRef.current.style.transform =
          trackDelta > 0 ? 'translate3d(0, -100%, 0)' : 'translate3d(0, 100%, 0)';
      }
      stageTrackRef.current.style.transition = 'none';
      stageTrackRef.current.style.transform = `translate3d(0, ${trackDelta.toFixed(1)}px, 0)`;
    }
  };

  const handleMouseUpOrLeave = () => {
    mouseScrollableElRef.current = null;
    mouseTargetRef.current = null;
    setHorizontalPeekDir(null);
    if (!mouseDragActiveRef.current) return;
    const axis = mouseDragAxisRef.current;
    mouseDragActiveRef.current = false;
    mouseDragAxisRef.current = 'undecided';

    if (axis === 'horizontal') {
      const diffX = mouseEndXRef.current - mouseStartXRef.current;
      const absX = Math.abs(diffX);
      const activeStart = mouseMoveStartTimeRef.current || mouseStartTimeRef.current;
      const elapsedMs = Math.max(16, getPreciseNow() - activeStart);
      const velocityX = absX / elapsedMs;
      springBackStage();

      if (absX >= 52 || (velocityX >= 0.26 && absX >= 24)) {
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 320);
        sound.playSFX('coin');
        setQuickPanelMode(diffX < 0 ? 'comments' : 'share');
      }
      return;
    }

    if (axis !== 'vertical') {
      return;
    }

    const diffY = mouseStartYRef.current - mouseEndYRef.current;
    const absY = Math.abs(diffY);
    if (absY >= 10) {
      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 320);
    }

    const activeStart = mouseMoveStartTimeRef.current || mouseStartTimeRef.current;
    const elapsedMs = Math.max(16, getPreciseNow() - activeStart);
    const velocity = absY / elapsedMs;
    const currentDragOffsetY = activeVerticalDragYRef.current;

    if (timeline.length > 1 && (absY >= 26 || (velocity >= 0.25 && absY >= 18))) {
      if (diffY > 0) {
        goToNext(currentDragOffsetY);
      } else {
        goToPrev(currentDragOffsetY);
      }
    } else {
      springBackStage();
    }
  };

  const feedViewKey = `${currentTab}:${feedFilterMode}:${activeTagFilter || ''}:${activeSoundFilter?.label || ''}:${trimmedSearch ? 'search' : 'feed'}`;

  if (filteredItems.length === 0 && isLoading && !activeSearchQuery && !activeTagFilter && !activeSoundFilter) {
    return (
      <div className="flex-1 w-full h-full min-h-0 flex flex-col items-center justify-center p-6 text-center text-slate-300">
        <div className="relative mb-4">
          <img
            src="/logo.png"
            alt="MultiScroll"
            className="w-16 h-16 rounded-2xl object-contain shadow-2xl shadow-orange-500/25 border border-orange-500/35 multiscroll-logo-adaptive p-1"
          />
          <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-neutral-950 border border-orange-400/60 flex items-center justify-center">
            <span className="w-3.5 h-3.5 rounded-full border-2 border-orange-400 border-t-transparent animate-spin" />
          </span>
        </div>
        <p className="text-sm font-bold text-white">
          {currentLang === 'fr' ? 'Chargement du flux...' : 'Loading feed...'}
        </p>
        <p className="text-xs text-slate-400 mt-1">
          {currentLang === 'fr'
            ? 'Préparation des vidéos, sons et présentations...'
            : 'Preparing videos, audio tracks and slides...'}
        </p>
      </div>
    );
  }

  if (filteredItems.length === 0) {
    const shouldShowAdOnEmpty =
      adsEnabled &&
      effectiveAdInterval > 0 &&
      !activeSearchQuery &&
      !activeTagFilter &&
      (forceViewEmptyFeedAd || (activeUserAds.length > 0 && !dismissedEmptyFeedAd));

    if (shouldShowAdOnEmpty) {
      return (
        <div className="flex-1 w-full h-full min-h-0 flex items-center justify-center overflow-hidden p-2">
          <AdFeedCard
            adSlotIndex={0}
            userAds={userAds}
            isMuted={isMuted}
            onToggleMute={onToggleMute}
            onOpenCreateAd={onOpenCreateAd}
            onOpenSubscriptions={onOpenSubscriptions}
            currentPlan={currentPlan}
            adInterval={effectiveAdInterval}
            onContinueFeed={() => {
              setForceViewEmptyFeedAd(false);
              setDismissedEmptyFeedAd(true);
            }}
            deviceProfile={activeDevice}
            saveData={saveData}
            currentLang={currentLang}
          />
        </div>
      );
    }

    const primaryEmptyAction =
      currentTab === 'apps' && onOpenAppCreator
        ? {
            label: translate(currentLang, 'btnCreateApp'),
            icon: <AppWindow className="w-4 h-4" />,
            onClick: () => {
              sound.playUiSound('modalOpen');
              onOpenAppCreator();
            },
          }
        : currentTab === 'games' && onOpenGameCreator
          ? {
              label: translate(currentLang, 'btnCreateGame'),
              icon: <Gamepad2 className="w-4 h-4" />,
              onClick: () => {
                sound.playUiSound('modalOpen');
                onOpenGameCreator();
              },
            }
          : currentTab === 'camera' && onOpenAIFilter
            ? {
                label: translate(currentLang, 'btnCreateFilter'),
                icon: <Camera className="w-4 h-4" />,
                onClick: () => {
                  sound.playUiSound('modalOpen');
                  onOpenAIFilter();
                },
              }
            : onOpenCreationHub
              ? {
                  label: translate(currentLang, 'btnPublishAny'),
                  icon: <Sparkles className="w-4 h-4" />,
                  onClick: () => {
                    sound.playUiSound('modalOpen');
                    onOpenCreationHub();
                  },
                }
              : null;

    const altTabsForEmpty = findAlternativeTabsWithUnseen(
      allFeedItems || items,
      currentTab,
      retentionSnapshot.seenPostIds
    );

    const selfHandle = normalizeAuthorHandle(currentUser?.username);
    const suggestedCreatorMap = new Map<string, { author: MediaItem['author']; score: number }>();
    for (const candidate of allFeedItems || items) {
      const a = candidate?.author;
      if (!a?.username) continue;
      const key = normalizeAuthorHandle(a.username);
      if (!key || bannedSet.has(key) || (selfHandle && key === selfHandle)) continue;
      const existing = suggestedCreatorMap.get(key);
      const bump = 1 + Math.min(4, (candidate.likes || 0) / 10);
      if (existing) {
        existing.score += bump;
      } else {
        suggestedCreatorMap.set(key, { author: a, score: bump });
      }
    }
    const suggestedCreatorsForEmpty = Array.from(suggestedCreatorMap.values())
      .sort((a, b) => {
        const aF = followingSet.has(normalizeAuthorHandle(a.author.username)) ? 1 : 0;
        const bF = followingSet.has(normalizeAuthorHandle(b.author.username)) ? 1 : 0;
        if (aF !== bF) return aF - bF;
        return b.score - a.score;
      })
      .slice(0, 6)
      .map((e) => e.author);

    return (
      <div className="relative flex-1 w-full h-full min-h-0 flex flex-col overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`empty_${feedViewKey}`}
            initial={saveData ? false : { opacity: 0, y: 12, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={saveData ? undefined : { opacity: 0, y: -10, scale: 0.985 }}
            transition={saveData ? { duration: 0.01 } : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="flex-1 flex flex-col items-center justify-center p-6 text-center text-slate-300 max-w-md mx-auto overflow-y-auto no-scrollbar"
          >
          <img
            src="/logo.png"
            alt="MultiScroll"
            className="w-16 h-16 rounded-2xl object-contain shadow-2xl shadow-orange-500/20 border border-orange-500/25 mb-4 multiscroll-logo-adaptive p-1"
          />
          <h3 className="text-xl font-bold text-white mb-2">
            {activeSearchQuery
              ? matchingSearchCreators.length > 0
                ? translateVars(currentLang, 'feedCreatorsFound', { n: matchingSearchCreators.length })
                : translate(currentLang, 'searchNoResults')
              : currentTab === 'following'
              ? translate(currentLang, 'feedFollowingEmptyTitle')
              : feedFilterMode === 'unseen'
              ? followingSet.size === 0
                ? translate(currentLang, 'feedNoActiveSubs')
                : translate(currentLang, 'feedNoUnseenVideos')
              : translate(currentLang, 'emptyTitle')}
          </h3>
          <p className="text-xs text-neutral-300 max-w-sm mb-4 leading-relaxed">
            {activeSearchQuery
              ? `${translate(currentLang, 'searchActiveLabel')} "${activeSearchQuery}"`
              : activeTagFilter
              ? activeTagFilter.replace(/^#+/, '')
              : currentTab === 'following'
              ? followingSet.size === 0
                ? translate(currentLang, 'feedFollowingEmptyNoSubsHint')
                : translate(currentLang, 'feedFollowingEmptyHasSubsHint')
              : feedFilterMode === 'unseen'
              ? followingSet.size === 0
                ? translate(currentLang, 'feedFollowCreatorsHint')
                : translate(currentLang, 'feedAllWatchedSubsHint')
              : translate(currentLang, 'emptyDesc')}
          </p>

          {!activeSearchQuery &&
            !activeTagFilter &&
            (currentTab === 'following' || feedFilterMode === 'unseen' || currentTab === 'foryou') &&
            suggestedCreatorsForEmpty.length > 0 && (
              <div className="w-full max-w-sm mb-4 p-3 rounded-2xl bg-neutral-900/90 border border-cyan-500/30 text-left space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                  {translate(currentLang, 'feedDiscoverCreatorsTitle')}
                </div>
                <div className="space-y-1.5">
                  {suggestedCreatorsForEmpty.map((cr) => {
                    const isFollowed = followingSet.has(normalizeAuthorHandle(cr.username));
                    return (
                      <div
                        key={`empty_cr_${cr.username}`}
                        className="p-2 rounded-xl bg-black/60 border border-white/10 flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            sound.playSFX('coin');
                            onOpenCreatorProfile?.(cr);
                          }}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          {cr.avatar ? (
                            <img
                              src={cr.avatar}
                              alt={cr.name}
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src = '/logo.png';
                              }}
                              className="w-7 h-7 rounded-full object-cover shrink-0"
                            />
                          ) : (
                            <User className="w-4 h-4 text-orange-400 shrink-0" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-white truncate">{cr.name}</div>
                            <div className="text-[10px] text-orange-300 font-mono truncate">@{cr.username}</div>
                          </div>
                        </button>
                        {onToggleFollow && (
                          <button
                            type="button"
                            onClick={() => onToggleFollow(cr.username)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer ${
                              isFollowed
                                ? 'bg-white/10 text-slate-200 border border-white/15'
                                : 'bg-orange-500 hover:bg-orange-400 text-black'
                            }`}
                          >
                            {isFollowed ? (
                              <>
                                <UserCheck className="w-3 h-3" />
                                <span>{translate(currentLang, 'exploreFollowingBtn')}</span>
                              </>
                            ) : (
                              <>
                                <UserPlus className="w-3 h-3" />
                                <span>{translate(currentLang, 'exploreFollowBtn')}</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

          {trimmedSearch && matchingSearchCreators.length > 0 && (
            <div className="w-full max-w-sm mb-4 p-3 rounded-2xl bg-neutral-900/90 border border-cyan-500/30 text-left space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                {translateVars(currentLang, 'feedMatchingCreators', { n: matchingSearchCreators.length })}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {matchingSearchCreators.slice(0, 8).map((cr) => (
                  <button
                    key={cr.username}
                    type="button"
                    onClick={() => {
                      sound.playSFX('coin');
                      onOpenCreatorProfile?.(cr);
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-black/70 hover:bg-neutral-800 border border-white/10 hover:border-orange-400/50 text-xs text-white flex items-center gap-2 cursor-pointer"
                  >
                    {cr.avatar ? (
                      <img
                        src={cr.avatar}
                        alt={cr.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = '/logo.png';
                        }}
                        className="w-5 h-5 rounded-full object-cover"
                      />
                    ) : (
                      <User className="w-3.5 h-3.5 text-orange-400" />
                    )}
                    <span className="font-bold">{cr.name}</span>
                    <span className="text-[10px] text-orange-300 font-mono">@{cr.username}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {trimmedSearch && onClearSearch && (
            <button
              type="button"
              onClick={onClearSearch}
              className="mb-4 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>{translate(currentLang, 'clearSearch')}</span>
            </button>
          )}

          <div className="flex flex-col gap-2.5 w-full max-w-xs">

            {(feedFilterMode === 'unseen' && onResetFeedFilterMode) && (
              <button
                type="button"
                onClick={onResetFeedFilterMode}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white text-xs font-bold cursor-pointer"
              >
                {translate(currentLang, 'feedBackToForYou')}
              </button>
            )}

            {currentTab === 'following' && onSelectTab && (
              <button
                type="button"
                onClick={() => {
                  sound.playUiSound('tab');
                  onSelectTab('foryou');
                }}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white text-xs font-bold cursor-pointer"
              >
                {translate(currentLang, 'feedBackToForYou')}
              </button>
            )}

            {activeSearchQuery && onClearSearch && (
              <button
                type="button"
                onClick={onClearSearch}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-black text-xs font-bold cursor-pointer"
              >
                {translate(currentLang, 'clearSearch')}
              </button>
            )}

            {altTabsForEmpty.length > 0 && onSelectTab && (
              <button
                type="button"
                onClick={() => {
                  sound.playUiSound('tab');
                  onSelectTab(altTabsForEmpty[0].tab);
                }}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-orange-400/40 text-orange-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Compass className="w-4 h-4 text-orange-400" />
                <span>{translateVars(currentLang, 'feedExploreAltTab', { tab: localizeFeedTab(altTabsForEmpty[0].tab), n: altTabsForEmpty[0].count })}</span>
              </button>
            )}

            {primaryEmptyAction && (
              <button
                type="button"
                onClick={primaryEmptyAction.onClick}
                className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:opacity-95 text-black text-xs font-extrabold shadow-lg shadow-orange-500/25 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {primaryEmptyAction.icon}
                <span>{primaryEmptyAction.label}</span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              {onOpenGameCreator && currentTab !== 'games' && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playUiSound('modalOpen');
                    onOpenGameCreator();
                  }}
                  className="min-h-[44px] py-2 px-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-orange-300 text-[11px] font-bold border border-orange-500/30 active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{translate(currentLang, 'feedGame6AiShort')}</span>
                </button>
              )}

              {onOpenAppCreator && currentTab !== 'apps' && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playUiSound('modalOpen');
                    onOpenAppCreator();
                  }}
                  className="min-h-[44px] py-2 px-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-cyan-300 text-[11px] font-bold border border-cyan-500/30 active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <AppWindow className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{translate(currentLang, 'feedApp6AiShort')}</span>
                </button>
              )}

              {onOpenAIFilter && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playUiSound('modalOpen');
                    onOpenAIFilter();
                  }}
                  className="min-h-[44px] py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-white text-[11px] font-semibold border border-white/15 active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                  <span className="truncate">{translate(currentLang, 'feedAiFilterShort')}</span>
                </button>
              )}

              {onOpenPublishVideo && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playUiSound('modalOpen');
                    onOpenPublishVideo();
                  }}
                  className="min-h-[44px] py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-white text-[11px] font-semibold border border-white/15 active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="truncate">{translate(currentLang, 'feedMediaVideoShort')}</span>
                </button>
              )}
            </div>

            {isGuest && onOpenAuth && (
              <button
                type="button"
                onClick={() => {
                  sound.playUiSound('modalOpen');
                  onOpenAuth();
                }}
                className="w-full min-h-[44px] py-2 px-4 rounded-xl bg-orange-500/15 hover:bg-orange-500/25 text-orange-300 text-xs font-semibold border border-orange-400/30 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <UserCheck className="w-4 h-4" />
                <span>{translate(currentLang, 'btnAccountProviders')}</span>
              </button>
            )}

            {currentTab === 'foryou' && hiddenContentTypes.length > 0 && onRestoreHiddenTypes && (
              <button
                type="button"
                onClick={onRestoreHiddenTypes}
                className="w-full min-h-[44px] py-2 px-4 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 border border-orange-400/45 text-orange-200 text-xs font-bold cursor-pointer"
              >
                {translateVars(currentLang, 'feedRestoreHiddenCats', { n: hiddenContentTypes.length })}
              </button>
            )}

            {adsEnabled && activeUserAds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  sound.playSFX('coin');
                  setDismissedEmptyFeedAd(false);
                  setForceViewEmptyFeedAd(true);
                }}
                className="w-full min-h-[44px] py-2 px-4 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 text-orange-200 text-xs font-bold border border-orange-500/40 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{translateVars(currentLang, 'feedSeeAdsCount', { n: activeUserAds.length })}</span>
              </button>
            )}

            {activeTagFilter && (
              <button
                type="button"
                onClick={onClearTagFilter}
                className="w-full min-h-[44px] py-2 px-4 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-medium cursor-pointer"
              >
                {translate(currentLang, 'clearFilter')}
              </button>
            )}
          </div>
          </motion.div>
        </AnimatePresence>
      </div>
    );
  }

  const activeSlot = timeline[safeIndex] || timeline[0];
  const nextPreloadSlot =
    timeline.length > 1 ? timeline[plannedNextDecision.nextTimelineIdx] || timeline[(safeIndex + 1) % timeline.length] : null;
  const prevPreloadSlot =
    timeline.length > 1 && plannedPrevTimelineIdx >= 0 ? timeline[plannedPrevTimelineIdx] : null;
  const isSingleNeighborMode =
    Boolean(nextPreloadSlot && prevPreloadSlot && nextPreloadSlot.id === prevPreloadSlot.id);

  type PositionedFeedSlot = {
    slot: FeedTimelineSlot;
    role: 'prev' | 'active' | 'next';
    offsetPct: number;
    isSingleNeighbor: boolean;
  };
  const bufferedSlots: PositionedFeedSlot[] = [];
  const seenBufferedIds = new Set<string>();
  const pushPositionedSlot = (
    candidate: FeedTimelineSlot | null | undefined,
    role: 'prev' | 'active' | 'next',
    offsetPct: number
  ) => {
    if (!candidate || seenBufferedIds.has(candidate.id)) return;
    seenBufferedIds.add(candidate.id);
    bufferedSlots.push({
      slot: candidate,
      role,
      offsetPct,
      isSingleNeighbor: isSingleNeighborMode && role !== 'active',
    });
  };
  pushPositionedSlot(activeSlot, 'active', 0);
  pushPositionedSlot(nextPreloadSlot, 'next', 100);
  pushPositionedSlot(prevPreloadSlot, 'prev', -100);
  if (
    outgoingTransitionSlot &&
    outgoingTransitionSlot.slot.id !== activeSlot?.id &&
    !seenBufferedIds.has(outgoingTransitionSlot.slot.id)
  ) {
    pushPositionedSlot(
      outgoingTransitionSlot.slot,
      outgoingTransitionSlot.dir === 'next' ? 'prev' : 'next',
      outgoingTransitionSlot.dir === 'next' ? -100 : 100
    );
  }
  const returnDigest = computeReturnDigest(filteredItems, initialRetentionRef.current);

  const hasReturnSignal =
    !returnBannerDismissed &&
    returnDigest.isReturningSession &&
    (returnDigest.newPostsSinceLastVisit > 0 ||
      unreadNotificationsCount > 0 ||
      Boolean(returnDigest.resumePostId && activeSlot?.id !== returnDigest.resumePostId));

  return (
    <div className="flex-1 w-full h-full min-h-0 flex flex-col overflow-hidden">
      <div
        ref={containerRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUpOrLeave}
        onMouseLeave={handleMouseUpOrLeave}
        onDragStart={(e) => e.preventDefault()}
        onClickCapture={(e) => {
          if (suppressNextClickRef.current) {
            e.preventDefault();
            e.stopPropagation();
            suppressNextClickRef.current = false;
          }
        }}
        className="relative flex-1 w-full min-h-0 flex items-center justify-center overflow-hidden overscroll-y-contain touch-none p-0 bg-black"
      >

        {/* Active Sound Filter Strip (from clicking Music / Remix disc) */}
        {activeSoundFilter && !trimmedSearch && (
          <div
            data-prevent-swipe="true"
            onClick={(e) => e.stopPropagation()}
            className="absolute top-2.5 left-1/2 -translate-x-1/2 z-30 w-[94%] max-w-lg px-3 py-2 rounded-2xl bg-neutral-950/92 border border-orange-500/45 shadow-xl backdrop-blur-xl flex items-center justify-between gap-2 text-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Music2 className="w-4 h-4 text-orange-400 shrink-0" />
              <span className="text-[11px] font-bold text-orange-200 truncate">
                {translateVars(currentLang, 'feedSoundFilterLabel', {
                  label: activeSoundFilter.label,
                  n: filteredItems.length,
                })}
              </span>
            </div>
            {onClearSoundFilter && (
              <button
                type="button"
                onClick={onClearSoundFilter}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span>{translate(currentLang, 'feedShowAllBtn')}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Active Search Results Strip (Shows BOTH Matching Creators AND Content) */}
        {trimmedSearch && (
          <div
            data-prevent-swipe="true"
            onClick={(e) => e.stopPropagation()}
            className="absolute top-2.5 left-1/2 -translate-x-1/2 z-30 w-[94%] max-w-lg px-3 py-2 rounded-2xl bg-neutral-950/92 border border-orange-500/35 shadow-xl backdrop-blur-xl space-y-1.5 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[11px] font-bold text-orange-300 truncate">
                  {translateVars(currentLang, 'feedSearchSummary', { q: trimmedSearch, n: filteredItems.length })}
                  {matchingSearchCreators.length > 0
                    ? translateVars(currentLang, 'feedSearchCreatorsSuffix', { n: matchingSearchCreators.length })
                    : ''}
                </span>
              </div>
              {onClearSearch && (
                <button
                  type="button"
                  aria-label={translate(currentLang, 'clearSearch')}
                  onClick={onClearSearch}
                  className="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {matchingSearchCreators.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {matchingSearchCreators.slice(0, 8).map((cr) => (
                  <button
                    key={cr.username}
                    type="button"
                    onClick={() => {
                      sound.playSFX('coin');
                      onOpenCreatorProfile?.(cr);
                    }}
                    className="px-2.5 py-1 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-cyan-500/35 text-[11px] text-white flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    {cr.avatar ? (
                      <img
                        src={cr.avatar}
                        alt={cr.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = '/logo.png';
                        }}
                        className="w-4 h-4 rounded-full object-cover"
                      />
                    ) : (
                      <User className="w-3 h-3 text-cyan-300" />
                    )}
                    <span className="font-semibold">{cr.name}</span>
                    <span className="text-[10px] text-orange-300 font-mono">@{cr.username}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Subtle Returning User Hook (New Posts / Notifications / Resume) */}
        {hasReturnSignal && !trimmedSearch && (
          <div
            data-prevent-swipe="true"
            onClick={(e) => e.stopPropagation()}
            className="absolute top-2.5 left-1/2 -translate-x-1/2 z-30 w-[92%] max-w-md px-3 py-2 rounded-2xl bg-neutral-950/92 border border-orange-500/35 shadow-xl backdrop-blur-xl flex items-center justify-between gap-2 text-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Flame className="w-4 h-4 text-orange-400 shrink-0" />
              <span className="text-slate-100 font-semibold truncate">
                {returnDigest.newPostsSinceLastVisit > 0
                  ? translateVars(currentLang, 'feedNewPostsSinceVisit', { n: returnDigest.newPostsSinceLastVisit })
                  : unreadNotificationsCount > 0
                    ? translateVars(currentLang, 'feedUnreadNotifWait', { n: unreadNotificationsCount })
                    : translate(currentLang, 'feedWelcomeBack')}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {returnDigest.resumePostId && activeSlot?.id !== returnDigest.resumePostId ? (
                <button
                  type="button"
                  onClick={() => {
                    const idx = timeline.findIndex((s) => s.id === returnDigest.resumePostId);
                    if (idx !== -1) {
                      activeSlotIdRef.current = timeline[idx].id;
                      setCurrentIndex(idx);
                    }
                    setReturnBannerDismissed(true);
                    dismissReturnBanner();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-orange-500 hover:bg-orange-400 text-black font-bold text-[11px] whitespace-nowrap cursor-pointer"
                >
                  {translate(currentLang, 'feedResumeBtn')}
                </button>
              ) : unreadNotificationsCount > 0 && onOpenNotifications ? (
                <button
                  type="button"
                  onClick={() => {
                    onOpenNotifications();
                    setReturnBannerDismissed(true);
                    dismissReturnBanner();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-orange-500 hover:bg-orange-400 text-black font-bold text-[11px] whitespace-nowrap cursor-pointer"
                >
                  {translate(currentLang, 'feedViewBtn')}
                </button>
              ) : null}

              <button
                type="button"
                aria-label={translate(currentLang, 'close')}
                onClick={() => {
                  setReturnBannerDismissed(true);
                  dismissReturnBanner();
                }}
                className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* GPU-Composited Continuous Sliding Feed Viewport */}
        <div
          key={feedViewKey}
          ref={stageWrapperRef}
          className="relative w-full h-full flex items-center justify-center overflow-hidden will-change-transform"
        >
          <div
            ref={stageTrackRef}
            className="relative w-full h-full will-change-transform"
            style={{ transform: 'translate3d(0, 0, 0)' }}
          >
            {bufferedSlots.map(({ slot, role, offsetPct, isSingleNeighbor }) => {
              const isSlotActive = role === 'active';
              return (
                <div
                  key={slot.id}
                  ref={isSingleNeighbor ? singleNeighborElRef : undefined}
                  aria-hidden={!isSlotActive}
                  style={{
                    transform: `translate3d(0, ${offsetPct}%, 0)`,
                  }}
                  className={
                    isSlotActive
                      ? 'absolute inset-0 z-10 w-full h-full flex items-center justify-center bg-black'
                      : 'absolute inset-0 z-0 w-full h-full flex items-center justify-center bg-black pointer-events-none'
                  }
                >
                  <div className="w-full h-full flex items-center justify-center bg-black">
                    {slot.kind === 'ad' ? (
                      <AdFeedCard
                        key={slot.id}
                        adSlotIndex={slot.adSlotIndex}
                        userAds={userAds}
                        isActive={isSlotActive}
                        observerRootRef={containerRef}
                        isMuted={isMuted}
                        onToggleMute={onToggleMute}
                        onOpenCreateAd={onOpenCreateAd}
                        onOpenSubscriptions={onOpenSubscriptions}
                        currentPlan={currentPlan}
                        adInterval={effectiveAdInterval}
                        onContinueFeed={() => goToNext(0)}
                        deviceProfile={activeDevice}
                        saveData={saveData}
                        currentLang={currentLang}
                      />
                    ) : slot.kind === 'post' ? (
                      <FeedItem
                        key={slot.item.id}
                        item={slot.item}
                        isActive={isSlotActive}
                        isPreloaded={!isSlotActive}
                        observerRootRef={containerRef}
                        isMuted={isMuted}
                        onToggleMute={onToggleMute}
                        onToggleLike={onToggleLike}
                        onToggleMeedlike={onToggleMeedlike}
                        onToggleDislike={onToggleDislike}
                        onToggleBookmark={onToggleBookmark}
                        onOpenComments={onOpenComments}
                        onOpenShare={onOpenShare}
                        onSelectTag={onSelectTag}
                        onOpenSoundboard={onOpenSoundboard}
                        onOpenStudio={onOpenStudio}
                        onOpenCreatorProfile={onOpenCreatorProfile}
                        currentLang={currentLang}
                        isGuest={isGuest}
                        onRequireAuth={onRequireAuth}
                        followingList={followingList}
                        onToggleFollow={onToggleFollow}
                        canExportGameHtml={canExportGameHtml}
                        onOpenSubscriptions={onOpenSubscriptions}
                        onEndLiveInFeed={onEndLiveInFeed}
                        currentUser={currentUser}
                        subscriptionPlan={currentPlan}
                        onEditPost={onEditPost}
                        onDeletePost={onDeletePost}
                        onBanUser={onBanUser}
                        bannedUsernames={bannedUsernames}
                        saveData={saveData}
                        deviceProfile={activeDevice}
                        onCreatorTipSuccess={onCreatorTipSuccess}
                        onUpdatePostVisibility={onUpdatePostVisibility}
                        initialMultiplayerCode={
                          initialMultiplayerCode &&
                          isSlotActive &&
                          (!focusedPostId || slot.item.id === focusedPostId)
                            ? initialMultiplayerCode
                            : null
                        }
                        onConsumeMultiplayerCode={onConsumeMultiplayerCode}
                        onMediaAutoAdvance={autoAdvanceMedia && isSlotActive ? () => goToNext(0) : undefined}
                        hasNextFeedItem={timeline.length > 1}
                        onToggleRepost={onToggleRepost}
                        onRemixPost={onRemixPost}
                        onReportAndHidePost={onReportAndHidePost}
                        onShareCounted={onShareCounted}
                        referralCode={referralCode}
                        stripeConfigured={stripeConfigured}
                        onStripeCheckoutTip={onStripeCheckoutTip}
                      />
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Vertical Navigation Arrows: top-right horizontal pair on mobile (never collides with external bottom-right rail), classic right lane on tablet/desktop */}
        <div
          data-prevent-swipe="true"
          className={
            activeDevice.isMobile
              ? 'flex flex-row items-center gap-1.5 absolute top-2 right-2 z-40'
              : 'flex flex-col items-center gap-3 absolute right-4 md:right-7 top-1/2 -translate-y-1/2 z-40'
          }
        >
          <button
            type="button"
            onClick={() => goToPrev(0)}
            aria-label={translate(currentLang, 'prevPostAria')}
            className="min-w-[44px] min-h-[44px] w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-neutral-950/95 hover:bg-neutral-900 border-2 border-white/30 hover:border-orange-400 text-white flex items-center justify-center shadow-2xl backdrop-blur-md transition-all active:scale-95 cursor-pointer"
          >
            <ChevronUp className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>

          <button
            type="button"
            onClick={() => goToNext(0)}
            aria-label={translate(currentLang, 'nextPostAria')}
            className="min-w-[44px] min-h-[44px] w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 border-2 border-orange-200/80 text-black flex items-center justify-center shadow-2xl shadow-orange-500/30 backdrop-blur-md transition-all active:scale-95 cursor-pointer"
          >
            <ChevronDown className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
        </div>

        {/* Live Horizontal Drag Edge Peek Indicators */}
        <AnimatePresence>
          {horizontalPeekDir && curItem && !quickPanelMode && (
            <motion.div
              key={`peek_${horizontalPeekDir}`}
              initial={saveData ? false : { opacity: 0, x: horizontalPeekDir === 'left' ? 24 : -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={saveData ? undefined : { opacity: 0, x: horizontalPeekDir === 'left' ? 20 : -20 }}
              transition={{ duration: 0.14 }}
              className={`pointer-events-none absolute top-1/2 -translate-y-1/2 z-30 px-3.5 py-2.5 rounded-2xl bg-neutral-950/92 border border-orange-400/50 text-white shadow-2xl backdrop-blur-xl flex items-center gap-2 text-xs font-bold ${
                horizontalPeekDir === 'left' ? 'right-3' : 'left-3'
              }`}
            >
              {horizontalPeekDir === 'left' ? (
                <>
                  <MessageCircle className="w-4 h-4 text-orange-400 shrink-0" />
                  <span className="whitespace-nowrap">
                    {currentLang === 'fr' ? 'Commentaires' : 'Comments'}
                  </span>
                  <span className="text-orange-300 tabular-nums">
                    {Math.max(curItem.comments?.length || 0, Number(curItem.commentsCount) || 0)}
                  </span>
                </>
              ) : (
                <>
                  <Share2 className="w-4 h-4 text-orange-400 shrink-0" />
                  <span className="whitespace-nowrap">
                    {currentLang === 'fr' ? 'Partager' : 'Share'}
                  </span>
                  <span className="text-orange-300 tabular-nums">
                    {Math.max(0, Number(curItem.sharesCount) || 0)}
                  </span>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Inline Horizontal-Swipe Quick Drawer for Comments & Share (no full modal takeover) */}
        <QuickSwipeDrawer
          mode={quickPanelMode}
          item={curItem || null}
          onChangeMode={setQuickPanelMode}
          onClose={() => setQuickPanelMode(null)}
          onAddComment={onAddComment}
          onOpenFullComments={onOpenComments}
          onOpenFullShare={onOpenShare}
          onShareCounted={onShareCounted}
          onToggleRepost={onToggleRepost}
          isReposted={Boolean(curItem && repostedIds.includes(curItem.id))}
          referralCode={referralCode}
          onOpenCreatorProfile={onOpenCreatorProfile}
          currentLang={currentLang}
          currentUser={currentUser}
          isGuest={isGuest}
          onRequireAuth={onRequireAuth}
          bannedUsernames={bannedUsernames}
          saveData={saveData}
        />

        {/* Keyboard Shortcuts Hint in corner on desktop */}
        <div className="hidden xl:flex items-center gap-3 absolute bottom-3 left-6 z-20 text-xs text-slate-300 bg-black/70 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-white/15">
          <span>{translate(currentLang, 'keysHint')}</span>
          <span className="text-white font-mono bg-white/10 px-1 rounded">↑</span>
          <span className="text-white font-mono bg-white/10 px-1 rounded">↓</span>
          <span>{translate(currentLang, 'keyNextRandom')}</span>
          <span>·</span>
          <span className="text-white font-mono bg-white/10 px-1 rounded">L</span>
          <span>{translate(currentLang, 'keyLike')}</span>
          <span>·</span>
          <span className="text-white font-mono bg-white/10 px-1 rounded">Space</span>
          <span>{translate(currentLang, 'keyPause')}</span>
        </div>
      </div>
    </div>
  );
};
