/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { INITIAL_FEED } from './data/initialFeed';
import { MediaItem, FeedTab, CommentItem, StoryItem } from './types/feed';
import { useDeviceProfile } from './hooks/useDeviceProfile';
import { useModalSound } from './hooks/useModalSound';
import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { Feed } from './components/Feed';
import { StoryAuthorGroup } from './components/StoryBar';
import { StoryCreatorModal } from './components/StoryCreatorModal';
import { StoryViewerModal } from './components/StoryViewerModal';
import { CameraStudio } from './components/CameraStudio';
import { CreationHubModal, CreationHubOption } from './components/CreationHubModal';
import { GameCreatorModal } from './components/GameCreatorModal';
import { AppCreatorModal } from './components/AppCreatorModal';
import { AIFilterStudioModal } from './components/AIFilterStudioModal';
import { ImportMediaModal, ImportType } from './components/ImportMediaModal';
import { PowerPointModal } from './components/PowerPointModal';
import { CommentDrawer } from './components/CommentDrawer';
import { ShareModal } from './components/ShareModal';
import { SoundboardModal } from './components/SoundboardModal';
import { ChatFriendsModal } from './components/ChatFriendsModal';
import { ExploreModal } from './components/ExploreModal';
import { ProfileModal } from './components/ProfileModal';
import { AuthModal } from './components/AuthModal';
import { PublishVideoModal } from './components/PublishVideoModal';
import { CreateTextPostModal } from './components/CreateTextPostModal';
import { NotificationsModal } from './components/NotificationsModal';
import { LiveStreamModal } from './components/LiveStreamModal';
import { PrivacyPolicyModal } from './components/PrivacyPolicyModal';
import { SubscriptionQuotaModal } from './components/SubscriptionQuotaModal';
import { CreateAdModal } from './components/CreateAdModal';
import { SoundPickerModal, AppliedAudioMeta } from './components/SoundPickerModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SeriesWidget } from './components/SeriesWidget';
import { GrowthRewardsModal, GrowthEngagementSummary } from './components/GrowthRewardsModal';
import {
  SeriesStatus,
  SeriesWatchReason,
  loadCachedSeriesStatus,
  saveCachedSeriesStatus,
  loadSeriesWidgetExpanded,
  saveSeriesWidgetExpanded,
  fetchServerSeriesStatus,
  completeServerSeriesToday,
  createOptimisticCompletedSeriesStatus,
  setPendingSeriesComplete,
  flushSeriesOnUnload,
  clearRememberedSeriesUid,
  subscribeCrossTabSeriesSync,
  dispatchSeriesReminderNotification,
  dispatchSeriesCompletedNotification,
} from './utils/seriesClient';
import { UserAdCampaign, adStorage } from './types/ads';
import { rankFeedByAlgorithm, AiFeedRecommendationOverride } from './utils/algorithmEngine';
import { mergeGlobalPostAdjustments } from './utils/algoTrainer';
import { recordVisitStart, loadRetentionState } from './utils/retentionEngine';
import { sound } from './utils/audioEngine';
import { shuffleArray } from './utils/infiniteFeedGenerator';
import {
  UserAccount,
  UserAppSettings,
  storage,
  DEFAULT_GUEST,
  doesPostBelongToAccount,
  getActiveAccountScopeKey,
  getScopedStorageKey,
} from './utils/storage';
import { offlineFavoritesDb, isVideoFavoriteItem } from './utils/offlineFavoritesDb';
import { saveAndApplyTheme, setFollowSystemDarkMode, ThemeId } from './utils/theme';
import { friendsService } from './utils/friendsStorage';
import {
  AutoLocationLanguageInfo,
  LanguageSelectionMode,
  SUPPORTED_LANGUAGES,
  SupportedLang,
  autoUpdateLangFromBrowserLocale,
  ensureUiLanguagePack,
  fetchAutoLocationLanguage,
  getCachedAutoLocationInfo,
  getLanguageMode,
  getSavedLanguage,
  hasManualLanguagePreference,
  isRtlLang,
  saveLanguage,
  translate,
  translateVars,
} from './utils/i18n';
import { subscribeUiTranslationUpdates } from './utils/uiAutoTranslator';
import { notificationService } from './utils/notifications';
import { sanitizeAvatar } from './utils/avatars';
import { resolvePostTitle } from './utils/postDefaults';
import { realtimeClient } from './utils/realtimeClient';
import {
  ALL_CONTENT_VISIBILITY_TYPES,
  ContentVisibilityType,
  classifyPostContentType,
  isOwnerAccount,
  isUnseenSubscriptionVideo,
  normalizeAuthorHandle,
} from './utils/postClassification';
import {
  moderateContent,
  normalizeGender,
  safetyControls,
  sanitizeInappropriateWords,
  validateMediaAttachment,
  validateUniqueHandle,
} from './utils/accountValidation';
import {
  auth,
  mapFirebaseUserToAccount,
  fetchUserProfileFromFirestore,
  syncGoogleUserToFirestore,
  fetchFollowingFromFirestore,
  syncFollowToFirestore,
  fetchSubscriptionFromFirestore,
  syncSubscriptionToFirestore,
  getFirebaseIdToken,
  syncPostToFirestore,
  fetchPostsFromFirestore,
  updatePostEngagementInFirestore,
  deletePostFromFirestore,
  deleteCommentFromFirestore,
  addCommentToFirestore,
  fetchCommentsFromFirestore,
  fetchAdsFromFirestore,
  syncAdToFirestore,
  signOutFromFirebase,
} from './firebase';
import { authFetch } from './utils/authFetch';
import {
  SUBSCRIPTION_PLANS,
  SubscriptionPlanId,
  UserSubscriptionState,
  QuotaKind,
  subscriptionStorage,
  normalizeSubscriptionState,
  mergeSubscriptionStates,
  createResetSubscriptionState,
  getOrCreateVisitorId,
  checkPublishQuota,
  consumeQuota,
  getQuotaStats,
  hasFeatureUnlocked,
} from './utils/subscriptionEngine';
import { loadStripe, type Stripe, type StripeEmbeddedCheckout } from '@stripe/stripe-js';
import { X, ShieldCheck, Loader2 } from 'lucide-react';
import {
  PLATFORM_RECIPIENT_LABEL,
  type StripeCheckoutLaunchParams,
  type StripeCheckoutLaunchResult,
} from './components/BankCardForm';
import { detectLocalCurrencyClient, formatLocalMoney, fromEur } from './utils/currency';

export default function App() {
  const deviceProfile = useDeviceProfile();
  const [currentUser, setCurrentUser] = useState<UserAccount>(() => storage.getUserAccount());
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [userPosts, setUserPosts] = useState<MediaItem[]>(() => storage.getUserPosts());
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [isStoryCreatorOpen, setIsStoryCreatorOpen] = useState<boolean>(false);
  const [storyViewerGroups, setStoryViewerGroups] = useState<StoryAuthorGroup[]>([]);
  const [storyViewerUsername, setStoryViewerUsername] = useState<string | null>(null);
  const [currentLang, setCurrentLang] = useState<SupportedLang>(() => getSavedLanguage());
  const currentLangRef = useRef<SupportedLang>(currentLang);
  currentLangRef.current = currentLang;
  const [langMode, setLangMode] = useState<LanguageSelectionMode>(() => getLanguageMode());
  const [autoLocationInfo, setAutoLocationInfo] = useState<AutoLocationLanguageInfo | null>(() =>
    getCachedAutoLocationInfo()
  );
  const [uiTranslationRevision, setUiTranslationRevision] = useState<number>(0);
  const [followingList, setFollowingList] = useState<string[]>(() => storage.getFollowing());
  const [hiddenContentTypes, setHiddenContentTypes] = useState<ContentVisibilityType[]>(() =>
    storage
      .getHiddenContentTypes()
      .filter((t): t is ContentVisibilityType => ALL_CONTENT_VISIBILITY_TYPES.includes(t as ContentVisibilityType))
  );
  const [bannedUsernames, setBannedUsernames] = useState<string[]>([]);
  const [personalizationRevision, setPersonalizationRevision] = useState<number>(0);
  const [appSettings, setAppSettings] = useState<UserAppSettings>(() => storage.getAppSettings());
  const [manualSaveData, setManualSaveData] = useState<boolean>(() => {
    try {
      return storage.getAppSettings().ecoDataMode || localStorage.getItem('multiscroll_save_data_v1') === '1';
    } catch {
      return false;
    }
  });
  const effectiveSaveData = manualSaveData || deviceProfile.saveData;
  const effectiveSaveDataRef = useRef<boolean>(effectiveSaveData);
  useEffect(() => {
    effectiveSaveDataRef.current = effectiveSaveData;
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-eco-mode', effectiveSaveData ? 'true' : 'false');
    }
  }, [effectiveSaveData]);

  const toggleSaveDataMode = (explicitNext?: boolean) => {
    setManualSaveData((prev) => {
      const next = typeof explicitNext === 'boolean' ? explicitNext : !prev;
      const updated = storage.saveAppSettings({ ecoDataMode: next });
      setAppSettings(updated);
      setGuestToast(
        next
          ? translate(currentLang, 'ecoActivatedToast')
          : translate(currentLang, 'hdActivatedToast')
      );
      if (currentUser.isLoggedIn && currentUser.provider !== 'guest' && (currentUser.firebaseUid || currentUser.username)) {
        authFetch('/api/users/preferences', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uid: currentUser.firebaseUid || currentUser.id,
            username: currentUser.username,
            appSettings: updated,
          }),
        }).catch(() => {});
      }
      return next;
    });
  };

  const isGuest = !currentUser.isLoggedIn || currentUser.provider === 'guest';
  const accountScopeKey = getActiveAccountScopeKey(currentUser);
  const subStorageKey = currentUser.firebaseUid || (isGuest ? 'guest' : currentUser.username) || 'guest';

  const [subscriptionState, setSubscriptionState] = useState<UserSubscriptionState>(() =>
    subscriptionStorage.load(subStorageKey)
  );
  const subscriptionStateRef = useRef<UserSubscriptionState>(subscriptionState);
  useEffect(() => {
    subscriptionStateRef.current = subscriptionState;
  }, [subscriptionState]);
  const [aiFeedOverrides, setAiFeedOverrides] = useState<Record<string, AiFeedRecommendationOverride>>({});
  const aiRecommendInFlightRef = useRef<boolean>(false);
  const aiSignalCounterRef = useRef<number>(0);
  const [isSubscriptionModalOpen, setIsSubscriptionModalOpen] = useState<boolean>(false);
  const [isCreateAdModalOpen, setIsCreateAdModalOpen] = useState<boolean>(false);
  const [userAds, setUserAds] = useState<UserAdCampaign[]>(() => adStorage.loadAds());
  const [quotaAlertMessage, setQuotaAlertMessage] = useState<string | null>(null);
  const [guestToast, setGuestToast] = useState<string | null>(null);
  const [stripeStatus, setStripeStatus] = useState<{
    configured: boolean;
    mode: 'live' | 'sandbox';
    publishableKey: string | null;
  }>(() => {
    const rawVitePk = String(import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || '').trim();
    return {
      configured: false,
      mode: 'sandbox',
      publishableKey: rawVitePk.startsWith('pk_') ? rawVitePk : null,
    };
  });
  const stripePromiseRef = useRef<Promise<Stripe | null> | null>(null);
  const stripeLoadedPkRef = useRef<string | null>(null);
  const [embeddedCheckoutSession, setEmbeddedCheckoutSession] = useState<{
    sessionId: string;
    clientSecret: string;
    purpose: 'creator_tip' | 'ad_campaign' | 'subscription';
    description: string;
    amountEur: number;
    localCurrency?: string;
  } | null>(null);
  const [embeddedCheckoutError, setEmbeddedCheckoutError] = useState<string>('');
  const embeddedCheckoutMountRef = useRef<HTMLDivElement | null>(null);
  const currentUserRef = React.useRef<UserAccount>(currentUser);
  currentUserRef.current = currentUser;
  useState(() => recordVisitStart());
  const [seriesStatus, setSeriesStatus] = useState<SeriesStatus | null>(() =>
    loadCachedSeriesStatus(currentUser.firebaseUid || undefined)
  );
  const seriesStatusRef = useRef<SeriesStatus | null>(seriesStatus);
  seriesStatusRef.current = seriesStatus;
  const seriesCompletingRef = useRef<boolean>(false);
  const [isSeriesWidgetExpanded, setIsSeriesWidgetExpanded] = useState<boolean>(() =>
    loadSeriesWidgetExpanded()
  );
  const [isGrowthRewardsOpen, setIsGrowthRewardsOpen] = useState<boolean>(false);
  const [growthSummary, setGrowthSummary] = useState<GrowthEngagementSummary | null>(null);
  const growthSummaryRef = useRef<GrowthEngagementSummary | null>(null);
  useEffect(() => {
    growthSummaryRef.current = growthSummary;
  }, [growthSummary]);
  const [pendingReferralCode, setPendingReferralCode] = useState<string>(() => {
    try {
      return localStorage.getItem('multiscroll_pending_ref') || '';
    } catch {
      return '';
    }
  });
  const [initialMultiplayerCode, setInitialMultiplayerCode] = useState<string | null>(null);
  const [studioPrefillState, setStudioPrefillState] = useState<{
    kind: 'game' | 'app' | 'filter';
    prompt: string;
    is3d: boolean;
    nonce: number;
  } | null>(null);

  const applyAuthoritativeQuotaState = (
    serverQuota: Partial<UserSubscriptionState>,
    explicitUid?: string
  ): UserSubscriptionState => {
    const key = explicitUid || currentUserRef.current?.firebaseUid || subStorageKey;
    const normalized = subscriptionStorage.save(key, serverQuota);
    subscriptionStateRef.current = normalized;
    setSubscriptionState(normalized);
    const uidToSync = explicitUid || currentUserRef.current?.firebaseUid;
    if (uidToSync) {
      syncSubscriptionToFirestore(uidToSync, normalized).catch((err) =>
        console.warn('Firestore quota sync error:', err)
      );
    }
    return normalized;
  };

  const applyEngagementUpdate = (
    summary: GrowthEngagementSummary | null | undefined,
    serverQuota?: Partial<UserSubscriptionState> | null
  ) => {
    if (summary) {
      growthSummaryRef.current = summary;
      setGrowthSummary(summary);
      if (summary.claimedByCode) {
        setPendingReferralCode('');
        try {
          localStorage.removeItem('multiscroll_pending_ref');
        } catch {}
      }
    }
    if (serverQuota) {
      applyAuthoritativeQuotaState(serverQuota);
    }
  };

  const getEngagementUserPayload = () => {
    const u = currentUserRef.current;
    const uid = u?.firebaseUid || '';
    const uname = u?.username || '';
    const userKey = uid || uname || u?.id || '';
    return { uid, uname, userKey, displayName: u?.name || uname || '' };
  };

  const claimReferralCode = async (rawCode: string): Promise<{ ok: boolean; message: string }> => {
    const lang = currentLangRef.current;
    const u = currentUserRef.current;
    if (!u?.isLoggedIn || u.provider === 'guest') {
      requireGoogleAuth(translate(lang, 'appReferralLoginReq'));
      return { ok: false, message: translate(lang, 'appReferralLoginShortErr') };
    }
    const code = rawCode.trim().toUpperCase();
    if (!code) return { ok: false, message: translate(lang, 'appReferralEnterValidErr') };
    const { uid, uname, userKey } = getEngagementUserPayload();
    try {
      const token = await getFirebaseIdToken().catch(() => null);
      const res = await fetch('/api/engagement/referral/claim', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          uid: uid || undefined,
          userKey,
          username: uname || undefined,
          code,
        }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok) {
        setPendingReferralCode('');
        try {
          localStorage.removeItem('multiscroll_pending_ref');
        } catch {}
        applyEngagementUpdate(json?.summary || json?.engagement, json?.quotaState);
        sound.playSFX('coin');
        return {
          ok: true,
          message: translate(lang, 'appReferralActivatedMsg'),
        };
      }
      return { ok: false, message: json?.error || translate(lang, 'appReferralInvalidErr') };
    } catch {
      return { ok: false, message: translate(lang, 'appReferralNetErr') };
    }
  };

  // Passive creator level & referral summary fetch when logged in (no daily streaks)
  useEffect(() => {
    if (isGuest || !currentUser.isLoggedIn) {
      growthSummaryRef.current = null;
      setGrowthSummary(null);
      return;
    }
    let active = true;
    const uid = currentUser.firebaseUid || '';
    const uname = currentUser.username || '';
    const userKey = uid || uname || currentUser.id;
    if (!userKey) return;
    (async () => {
      try {
        const token = await getFirebaseIdToken().catch(() => null);
        const params = new URLSearchParams();
        if (uid) params.set('uid', uid);
        if (userKey) params.set('userKey', userKey);
        if (uname) params.set('username', uname);
        const res = await fetch(`/api/engagement/summary?${params.toString()}`, {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(uname ? { 'x-username': uname } : {}),
          },
        });
        const json = await res.json().catch(() => null);
        const nextSummary = json?.summary || json?.engagement;
        if (!active || !res.ok || !nextSummary) return;
        applyEngagementUpdate(nextSummary, json.quotaState);
      } catch {
        // silent offline summary fetch
      }
    })();
    return () => {
      active = false;
    };
  }, [isGuest, currentUser.isLoggedIn, currentUser.firebaseUid, currentUser.username]);

  // Persistent daily series ("Séries") synced to authoritative server clock & user timezone
  const refreshSeriesFromServer = React.useCallback(async (isMidnightRollover = false) => {
    const u = currentUserRef.current;
    const uid = u?.firebaseUid || '';
    const username = u?.provider !== 'guest' ? u?.username || '' : '';
    const next = await fetchServerSeriesStatus({ uid, username }).catch(() => null);
    if (!next) return;
    const prevS = seriesStatusRef.current;
    seriesStatusRef.current = next;
    const seriesChanged =
      !prevS ||
      prevS.streakCount !== next.streakCount ||
      prevS.completedToday !== next.completedToday ||
      prevS.status !== next.status ||
      prevS.todayLocal !== next.todayLocal ||
      prevS.frozenDays !== next.frozenDays;
    if (seriesChanged) {
      setSeriesStatus(next);
    }
    try {
      window.dispatchEvent(new CustomEvent('multiscroll_series_synced', { detail: next }));
    } catch {}

    const isRealLoggedAccount = Boolean(u?.isLoggedIn && u?.provider !== 'guest');
    const settings = storage.getAppSettings();
    const shouldNotifySeries =
      isRealLoggedAccount &&
      settings.notifySeriesReminders &&
      !next.completedToday &&
      (next.status === 'frozen' || (isMidnightRollover && next.streakCount > 0));

    if (shouldNotifySeries) {
      const fired = dispatchSeriesReminderNotification({
        todayLocal: next.todayLocal,
        streakCount: next.streakCount,
        status: next.status,
        frozenDays: next.frozenDays,
        maxFreezeDays: next.maxFreezeDays,
        deadReason: next.deadReason,
        isMidnightRollover,
      });
      if (fired && (isMidnightRollover || next.status === 'frozen')) {
        const lang = currentLangRef.current;
        setGuestToast(
          next.status === 'frozen'
            ? translateVars(lang, 'appSeriesFrozenToast', {
                n: next.streakCount,
                next: next.streakCount + 1,
              })
            : translateVars(lang, 'appSeriesMidnightToast', {
                next: next.streakCount + 1,
              })
        );
        setIsSeriesWidgetExpanded(true);
        saveSeriesWidgetExpanded(true);
      }
    }
  }, []);

  useEffect(() => {
    refreshSeriesFromServer(false);
  }, [accountScopeKey, refreshSeriesFromServer]);

  // Automatic periodic & page-exit streak backup sync so loading/reloading never loses progress
  useEffect(() => {
    const flushSeriesExit = () => {
      const u = currentUserRef.current;
      flushSeriesOnUnload({
        uid: u?.firebaseUid || undefined,
        username: u?.provider !== 'guest' ? u?.username || undefined : undefined,
        status: seriesStatusRef.current,
      });
    };
    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'hidden') {
        flushSeriesExit();
        return;
      }
      refreshSeriesFromServer(false);
    };
    const autoBackupTimer = window.setInterval(() => {
      if (seriesStatusRef.current) {
        saveCachedSeriesStatus(
          seriesStatusRef.current,
          currentUserRef.current?.firebaseUid || undefined
        );
      }
      if (document.visibilityState === 'visible') {
        refreshSeriesFromServer(false);
      }
    }, effectiveSaveData ? 120_000 : 60_000);

    window.addEventListener('focus', onVisibilityOrFocus);
    window.addEventListener('online', onVisibilityOrFocus);
    window.addEventListener('pagehide', flushSeriesExit);
    window.addEventListener('beforeunload', flushSeriesExit);
    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    return () => {
      window.clearInterval(autoBackupTimer);
      window.removeEventListener('focus', onVisibilityOrFocus);
      window.removeEventListener('online', onVisibilityOrFocus);
      window.removeEventListener('pagehide', flushSeriesExit);
      window.removeEventListener('beforeunload', flushSeriesExit);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
    };
  }, [refreshSeriesFromServer, effectiveSaveData]);

  // Exact server-synced local midnight rollover trigger + drift guard for sleep/wake
  useEffect(() => {
    if (!seriesStatus?.nextMidnightMs) return;
    const syncedNowMs = Date.now() + seriesStatus.clockOffsetMs;
    const msUntilMidnight = seriesStatus.nextMidnightMs - syncedNowMs;

    if (msUntilMidnight <= 0) {
      refreshSeriesFromServer(true);
      return;
    }

    const timeoutDelay = Math.min(msUntilMidnight + 250, 2147483647);
    const midnightTimer = window.setTimeout(() => {
      refreshSeriesFromServer(true);
    }, timeoutDelay);

    const driftInterval = window.setInterval(() => {
      const latest = seriesStatusRef.current;
      if (!latest) return;
      const nowSynced = Date.now() + latest.clockOffsetMs;
      if (nowSynced >= latest.nextMidnightMs) {
        refreshSeriesFromServer(true);
      }
    }, effectiveSaveData ? 45_000 : 15_000);

    return () => {
      window.clearTimeout(midnightTimer);
      window.clearInterval(driftInterval);
    };
  }, [seriesStatus?.nextMidnightMs, seriesStatus?.clockOffsetMs, refreshSeriesFromServer, effectiveSaveData]);

  // Live cross-tab & cross-device Séries synchronization (BroadcastChannel + storage + WebSocket)
  useEffect(() => {
    const uid = currentUser.provider !== 'guest' ? currentUser.firebaseUid || undefined : undefined;
    const applyIncomingSeries = (incoming: SeriesStatus) => {
      if (!incoming) return;
      const cur = seriesStatusRef.current;
      const isNewerOrHigher =
        !cur ||
        incoming.lastCompletedLocalDate > (cur.lastCompletedLocalDate || '') ||
        (incoming.completedToday && !cur.completedToday && incoming.todayLocal >= (cur.todayLocal || '')) ||
        (incoming.streakCount > cur.streakCount && incoming.status !== 'dead') ||
        incoming.bestStreak > cur.bestStreak ||
        incoming.status !== cur.status;
      if (!isNewerOrHigher) return;
      seriesStatusRef.current = incoming;
      setSeriesStatus(incoming);
      saveCachedSeriesStatus(incoming, uid, { skipBroadcast: true });
      try {
        window.dispatchEvent(new CustomEvent('multiscroll_series_synced', { detail: incoming }));
      } catch {}
    };

    const unsubTab = subscribeCrossTabSeriesSync(uid, applyIncomingSeries);
    const unsubWs = realtimeClient.on('series:update', (payload) => {
      if (!payload?.series) return;
      const next = payload.series as SeriesStatus;
      applyIncomingSeries(next);
    });
    return () => {
      unsubTab();
      unsubWs();
    };
  }, [accountScopeKey, currentUser.firebaseUid, currentUser.provider]);

  // Watching/playing any feed content (videos, films, music, photos, GIFs, games, apps, slides, filters) lights today's flame
  useEffect(() => {
    const validReasons = new Set<SeriesWatchReason>([
      'watch_video',
      'watch_film',
      'watch_content',
      'watch_music',
      'watch_photo',
      'watch_game',
      'watch_app',
    ]);
    const onVideoWatched = async (ev: Event) => {
      const detail = (ev as CustomEvent<{ reason?: SeriesWatchReason }>).detail;
      const rawReason = detail?.reason;
      const reason: SeriesWatchReason =
        rawReason && validReasons.has(rawReason) ? rawReason : 'watch_video';
      const cur = seriesStatusRef.current;
      const completedWithinCurrentDay = Boolean(
        cur?.completedToday && Date.now() + cur.clockOffsetMs < cur.nextMidnightMs
      );
      if (completedWithinCurrentDay || seriesCompletingRef.current) return;
      seriesCompletingRef.current = true;
      const u = currentUserRef.current;
      const uid = u?.firebaseUid || '';
      const username = u?.provider !== 'guest' ? u?.username || '' : '';

      // Optimistic completion + durable local backup BEFORE network call so leaving immediately never loses today's flame
      const optimistic = createOptimisticCompletedSeriesStatus(cur);
      setPendingSeriesComplete(optimistic.todayLocal, reason, uid || undefined);
      saveCachedSeriesStatus(optimistic, uid || undefined);
      setSeriesStatus(optimistic);
      seriesStatusRef.current = optimistic;
      try {
        window.dispatchEvent(new CustomEvent('multiscroll_series_synced', { detail: optimistic }));
      } catch {}

      try {
        const result = await completeServerSeriesToday({ uid, username, reason });
        if (result?.status) {
          setSeriesStatus(result.status);
          seriesStatusRef.current = result.status;
          try {
            window.dispatchEvent(
              new CustomEvent('multiscroll_series_synced', { detail: result.status })
            );
          } catch {}
          if (result.incrementedNow) {
            sound.playSFX('coin');
            dispatchSeriesCompletedNotification(result.status.streakCount, result.unfrozenNow);
            const lang = currentLangRef.current;
            setGuestToast(
              result.unfrozenNow
                ? translateVars(lang, 'appSeriesSavedToast', { n: result.status.streakCount })
                : translateVars(lang, 'appSeriesUpToast', { n: result.status.streakCount })
            );
          }
        }
      } finally {
        seriesCompletingRef.current = false;
      }
    };
    window.addEventListener('multiscroll_video_watched_for_series', onVideoWatched);
    return () => window.removeEventListener('multiscroll_video_watched_for_series', onVideoWatched);
  }, []);

  const handleToggleSeriesWidget = () => {
    setIsSeriesWidgetExpanded((prev) => {
      const next = !prev;
      saveSeriesWidgetExpanded(next);
      return next;
    });
  };

  const consumeCreationQuota = (kind: QuotaKind): UserSubscriptionState => {
    const latestSub = mergeSubscriptionStates(
      subscriptionStorage.load(subStorageKey),
      subscriptionStateRef.current
    );
    const updated = subscriptionStorage.save(subStorageKey, consumeQuota(latestSub, kind));
    subscriptionStateRef.current = updated;
    setSubscriptionState(updated);
    const uid = currentUserRef.current?.firebaseUid || '';
    const uname = currentUserRef.current?.username || '';
    const visitorId = getOrCreateVisitorId();
    if (uid) {
      syncSubscriptionToFirestore(uid, updated).catch((err) =>
        console.warn('Firestore quota sync error:', err)
      );
    }
    void (async () => {
      try {
        const token = await getFirebaseIdToken().catch(() => null);
        const res = await fetch('/api/quotas/consume', {
          method: 'POST',
          keepalive: true,
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(uid ? { 'x-user-uid': uid } : {}),
            ...(uname ? { 'x-username': uname } : {}),
            'x-visitor-id': visitorId,
          },
          body: JSON.stringify({
            kind,
            skipCooldown: true,
            updatePublishCooldown: kind === 'post',
            uid: uid || undefined,
            username: uname || undefined,
            visitorId,
            quotaDate: updated.quotaDate,
            quotaState: updated,
          }),
        });
        const json = await res.json().catch(() => null);
        if (res.status === 429 || json?.quotaExceeded) {
          if (json?.quotaState) {
            applyAuthoritativeQuotaState(json.quotaState, uid || undefined);
          }
          const qMsg = json?.error || translate(currentLangRef.current, 'appDailyQuotaReachedShort');
          setQuotaAlertMessage(qMsg);
          setGuestToast(qMsg);
          setIsSubscriptionModalOpen(true);
          return;
        }
        if (res.ok && json?.quotaState) {
          applyAuthoritativeQuotaState(json.quotaState, uid || undefined);
        }
      } catch {
        // Offline local consumption remains cached until next sync
      }
    })();
    return updated;
  };

  const handleSaveQuotas = async (): Promise<boolean> => {
    const visitorId = getOrCreateVisitorId();
    const uid = currentUserRef.current?.firebaseUid || '';
    const uname = currentUserRef.current?.username || '';
    const latest = mergeSubscriptionStates(
      subscriptionStorage.load(subStorageKey),
      subscriptionStateRef.current
    );
    const savedLocal = subscriptionStorage.save(subStorageKey, latest);
    subscriptionStateRef.current = savedLocal;
    setSubscriptionState(savedLocal);
    if (uid) {
      syncSubscriptionToFirestore(uid, savedLocal).catch((err) =>
        console.warn('Firestore quota save error:', err)
      );
    }
    try {
      const token = await getFirebaseIdToken().catch(() => null);
      const res = await fetch('/api/quotas/sync', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(uid ? { 'x-user-uid': uid } : {}),
          ...(uname ? { 'x-username': uname } : {}),
          'x-visitor-id': visitorId,
        },
        body: JSON.stringify({
          uid: uid || undefined,
          username: uname || undefined,
          visitorId,
          quotaDate: savedLocal.quotaDate,
          quotaState: savedLocal,
        }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.quotaState) {
        applyAuthoritativeQuotaState(json.quotaState, uid || undefined);
        return true;
      }
    } catch {
      // local save still succeeded
    }
    return true;
  };

  const handleResetQuotas = async (scope: 'self' | 'all' = 'self'): Promise<boolean> => {
    const visitorId = getOrCreateVisitorId();
    const uid = currentUserRef.current?.firebaseUid || '';
    const uname = currentUserRef.current?.username || '';
    const optimisticReset = createResetSubscriptionState(subscriptionStateRef.current);
    applyAuthoritativeQuotaState(optimisticReset, uid || undefined);
    setQuotaAlertMessage(null);
    try {
      const token = await getFirebaseIdToken().catch(() => null);
      const res = await fetch('/api/quotas/reset', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(uid ? { 'x-user-uid': uid } : {}),
          ...(uname ? { 'x-username': uname } : {}),
          'x-visitor-id': visitorId,
        },
        body: JSON.stringify({
          scope,
          uid: uid || undefined,
          username: uname || undefined,
          visitorId,
          quotaDate: optimisticReset.quotaDate,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        if (json?.error) setGuestToast(json.error);
        return false;
      }
      if (json?.quotaState) {
        applyAuthoritativeQuotaState(json.quotaState, uid || undefined);
      }
      sound.playSFX('coin');
      return true;
    } catch {
      sound.playSFX('coin');
      return true;
    }
  };
  const [draftSoundPickerState, setDraftSoundPickerState] = useState<{
    title: string;
    currentAudio: AppliedAudioMeta | null;
    onSelect: (audio: AppliedAudioMeta) => void;
  } | null>(null);

  const handleOpenDraftSoundPicker = (
    title: string,
    currentAudio: AppliedAudioMeta | null,
    onSelect: (audio: AppliedAudioMeta) => void
  ) => {
    setDraftSoundPickerState({ title, currentAudio, onSelect });
  };

  // Sync persisted advertiser campaigns with /api/ads + Firestore + real-time refresh
  useEffect(() => {
    let mounted = true;
    const syncAds = async () => {
      try {
        const [serverRes, firestoreAds] = await Promise.all([
          fetch('/api/ads').then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetchAdsFromFirestore(40).catch(() => [] as UserAdCampaign[]),
        ]);
        const serverAds: UserAdCampaign[] = Array.isArray(serverRes?.ads) ? serverRes.ads : [];
        if (!mounted) return;
        const localAds = adStorage.loadAds();
        const nowMs = Date.now();
        const mergedMap = new Map<string, UserAdCampaign>();
        [...serverAds, ...firestoreAds, ...localAds].forEach((ad) => {
          if (
            ad &&
            ad.id &&
            ad.videoUrl &&
            (!ad.expiresAt || new Date(ad.expiresAt).getTime() > nowMs) &&
            !mergedMap.has(ad.id)
          ) {
            mergedMap.set(ad.id, ad as UserAdCampaign);
          }
        });
        const mergedList = Array.from(mergedMap.values());
        setUserAds((prevAds) => {
          if (
            prevAds.length === mergedList.length &&
            prevAds.every(
              (a, idx) =>
                a.id === mergedList[idx]?.id &&
                a.videoUrl === mergedList[idx]?.videoUrl &&
                a.expiresAt === mergedList[idx]?.expiresAt
            )
          ) {
            return prevAds;
          }
          adStorage.saveAds(mergedList);
          return mergedList;
        });
      } catch (err) {
        console.warn('Could not sync /api/ads:', err);
      }
    };
    syncAds();
    const adIntervalId = setInterval(() => {
      if (effectiveSaveDataRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      syncAds();
    }, 60000);
    const unsubWsAdConn = realtimeClient.on('ws:connected', syncAds);
    return () => {
      mounted = false;
      clearInterval(adIntervalId);
      unsubWsAdConn();
    };
  }, []);

  const getStripeInstance = React.useCallback(
    async (pkOverride?: string | null): Promise<Stripe | null> => {
      const rawCandidate = String(
        pkOverride || stripeStatus.publishableKey || import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || ''
      ).trim();
      if (!rawCandidate.startsWith('pk_')) return null;
      if (!stripePromiseRef.current || stripeLoadedPkRef.current !== rawCandidate) {
        stripeLoadedPkRef.current = rawCandidate;
        stripePromiseRef.current = loadStripe(rawCandidate);
      }
      try {
        return await stripePromiseRef.current;
      } catch {
        return null;
      }
    },
    [stripeStatus.publishableKey]
  );

  // Hydrate Stripe readiness & public pk_ key on boot
  useEffect(() => {
    let mounted = true;
    fetch('/api/payments/stripe-status')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!mounted || !json) return;
        const pk =
          typeof json.publishableKey === 'string' && json.publishableKey.trim().startsWith('pk_')
            ? json.publishableKey.trim()
            : stripeStatus.publishableKey;
        setStripeStatus({
          configured: Boolean(json.configured),
          mode: json.mode === 'live' ? 'live' : 'sandbox',
          publishableKey: pk || null,
        });
        if (json.configured && pk) {
          void getStripeInstance(pk);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const verifyStripeSessionAndApply = React.useCallback(async (sessionId: string): Promise<boolean> => {
    try {
      const visitorId = getOrCreateVisitorId();
      const token = await getFirebaseIdToken().catch(() => null);
      const activeUser = currentUserRef.current;
      const res = await fetch('/api/payments/verify-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(activeUser?.firebaseUid ? { 'x-user-uid': activeUser.firebaseUid } : {}),
          ...(activeUser?.username ? { 'x-username': activeUser.username } : {}),
          'x-visitor-id': visitorId,
        },
        body: JSON.stringify({
          sessionId,
          uid: activeUser?.firebaseUid || activeUser?.id,
          username: activeUser?.username,
          visitorId,
        }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        if (json.quotaState) {
          applyAuthoritativeQuotaState(json.quotaState);
        }
        const tx = json.transaction;
        if (tx?.purpose === 'creator_tip') {
          const tipAmt = Number(tx.amountEur || 0);
          if (tx.postId) {
            const postId = String(tx.postId);
            setFeedItems((prev) =>
              prev.map((p) =>
                p.id === postId
                  ? { ...p, tipTotalEur: Math.round(((p.tipTotalEur || 0) + tipAmt) * 100) / 100 }
                  : p
              )
            );
            setUserPosts((prev) =>
              prev.map((p) =>
                p.id === postId
                  ? { ...p, tipTotalEur: Math.round(((p.tipTotalEur || 0) + tipAmt) * 100) / 100 }
                  : p
              )
            );
          }
          sound.playSFX('levelup');
          setGuestToast(translate(currentLangRef.current, 'appCheckoutConfirmedToast'));
          return true;
        }
        if (tx?.purpose === 'ad_campaign') {
          let activatedAd: UserAdCampaign | null = null;
          try {
            const rawDraft =
              sessionStorage.getItem('multiscroll_pending_ad_draft') ||
              localStorage.getItem('multiscroll_pending_ad_draft');
            if (rawDraft) {
              const draft = JSON.parse(rawDraft);
              const adRes = await authFetch('/api/ads', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  ...draft,
                  payment: {
                    transactionId: tx.id,
                    cardBrand: tx.cardBrand || 'Stripe Checkout',
                    cardLast4: tx.cardLast4 || '4242',
                    recipientEmail: tx.recipientEmail || PLATFORM_RECIPIENT_LABEL,
                  },
                }),
              });
              const adJson = await adRes.json().catch(() => null);
              if (adRes.ok && adJson?.ad) {
                activatedAd = adJson.ad as UserAdCampaign;
                await syncAdToFirestore({
                  ...activatedAd,
                  transactionId: tx.id,
                }).catch(() => {});
                const mergedAds = [activatedAd, ...adStorage.loadAds().filter((a) => a.id !== activatedAd!.id)];
                adStorage.saveAds(mergedAds);
                setUserAds(mergedAds);
              }
              sessionStorage.removeItem('multiscroll_pending_ad_draft');
              localStorage.removeItem('multiscroll_pending_ad_draft');
            }
          } catch {
            // ignore malformed draft
          }
          sound.playSFX('levelup');
          if (activatedAd) {
            setGuestToast(
              translateVars(currentLangRef.current, 'adActivatedToast', {
                brand: activatedAd.brandName,
                days: activatedAd.durationDays,
                players: activatedAd.estimatedPlayers.toLocaleString(currentLangRef.current),
              })
            );
          } else {
            setGuestToast(translate(currentLangRef.current, 'appCheckoutConfirmedToast'));
          }
          return true;
        }
        sound.playSFX('levelup');
        setGuestToast(translate(currentLangRef.current, 'appCheckoutConfirmedToast'));
        return true;
      }
      if (json?.error) {
        setGuestToast(json.error);
      }
      return false;
    } catch {
      setGuestToast(translate(currentLangRef.current, 'appCheckoutVerifyingToast'));
      return false;
    }
  }, []);

  // Mount Stripe Embedded Checkout via @stripe/stripe-js when active
  useEffect(() => {
    if (!embeddedCheckoutSession) return;
    let cancelled = false;
    let instance: StripeEmbeddedCheckout | null = null;
    setEmbeddedCheckoutError('');

    (async () => {
      const stripe = await getStripeInstance();
      if (cancelled) return;
      if (!stripe) {
        setEmbeddedCheckoutError(translate(currentLangRef.current, 'stripeLaunchErr'));
        return;
      }
      if (!embeddedCheckoutMountRef.current) return;
      try {
        const createdInstance = await stripe.createEmbeddedCheckoutPage({
          clientSecret: embeddedCheckoutSession.clientSecret,
          onComplete: async () => {
            const completedId = embeddedCheckoutSession.sessionId;
            setEmbeddedCheckoutSession(null);
            await verifyStripeSessionAndApply(completedId);
          },
        });
        if (cancelled) {
          createdInstance.destroy();
          return;
        }
        instance = createdInstance;
        if (embeddedCheckoutMountRef.current) {
          createdInstance.mount(embeddedCheckoutMountRef.current);
        }
      } catch (err: any) {
        if (!cancelled) {
          setEmbeddedCheckoutError(err?.message || translate(currentLangRef.current, 'stripeLaunchErr'));
        }
      }
    })();

    return () => {
      cancelled = true;
      try {
        instance?.destroy();
      } catch {
        // ignore unmount cleanup error
      }
    };
  }, [embeddedCheckoutSession, getStripeInstance, verifyStripeSessionAndApply]);

  const launchStripeCheckout = React.useCallback(
    async (params: StripeCheckoutLaunchParams): Promise<StripeCheckoutLaunchResult> => {
      try {
        if (params.pendingAdDraft) {
          try {
            const serialized = JSON.stringify(params.pendingAdDraft);
            sessionStorage.setItem('multiscroll_pending_ad_draft', serialized);
            localStorage.setItem('multiscroll_pending_ad_draft', serialized);
          } catch {}
        }

        const activeUser = currentUserRef.current;
        const visitorId = getOrCreateVisitorId();
        const detected = detectLocalCurrencyClient();
        const activeCurrency = params.localCurrency || detected.currency;
        const activeLocalAmount =
          typeof params.localAmount === 'number' && params.localAmount > 0
            ? params.localAmount
            : fromEur(params.amountEur, activeCurrency);
        const canAttemptEmbedded = Boolean(
          stripeStatus.publishableKey || String(import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || '').trim().startsWith('pk_')
        );

        const res = await authFetch('/api/payments/create-checkout-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            purpose: params.purpose,
            planId: params.planId,
            uid: activeUser?.firebaseUid || activeUser?.id,
            username: activeUser?.username,
            visitorId,
            amountEur: params.amountEur,
            localCurrency: activeCurrency,
            localAmount: activeLocalAmount,
            countryCode: params.countryCode || detected.countryCode,
            payerEmail: params.payerEmail || activeUser?.email || 'client@multiscroll.app',
            description: params.description,
            creatorUsername: params.creatorUsername,
            postId: params.postId,
            directToOwner: Boolean(params.directToOwner),
            message: params.message,
            uiMode: canAttemptEmbedded ? 'embedded' : 'hosted',
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          return {
            ok: false,
            mode: 'error',
            error: json?.error || translate(currentLangRef.current, 'stripeLaunchErr'),
          };
        }
        if (json?.mode === 'sandbox') {
          return {
            ok: false,
            mode: 'sandbox',
            error: json?.message || translate(currentLangRef.current, 'stripeLaunchErr'),
          };
        }

        if (json?.uiMode === 'embedded' && json?.clientSecret && json?.sessionId) {
          const stripe = await getStripeInstance(json.publishableKey);
          if (stripe) {
            setEmbeddedCheckoutSession({
              sessionId: String(json.sessionId),
              clientSecret: String(json.clientSecret),
              purpose: params.purpose,
              description: params.description,
              amountEur: params.amountEur,
              localCurrency: activeCurrency,
            });
            return { ok: true, mode: 'live', uiMode: 'embedded' };
          }
        }

        if (json?.url) {
          await getStripeInstance(json.publishableKey);
          try {
            if (window.top && window.top !== window.self) {
              window.top.location.assign(json.url);
              return { ok: true, mode: 'live', uiMode: 'hosted' };
            }
          } catch {
            // cross-origin iframe fallback
          }
          window.location.assign(json.url);
          return { ok: true, mode: 'live', uiMode: 'hosted' };
        }

        return {
          ok: false,
          mode: 'sandbox',
          error: json?.message || translate(currentLangRef.current, 'stripeLaunchErr'),
        };
      } catch {
        return {
          ok: false,
          mode: 'error',
          error: translate(currentLangRef.current, 'stripeLaunchErr'),
        };
      }
    },
    [getStripeInstance, stripeStatus.publishableKey]
  );

  // Verify Stripe Checkout return (?checkout=success&session_id=...)
  const stripeVerifiedRef = useRef<boolean>(false);
  useEffect(() => {
    if (stripeVerifiedRef.current) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const checkoutStatus = params.get('checkout');
      const sessionId = params.get('session_id');
      if (!checkoutStatus) return;
      stripeVerifiedRef.current = true;

      if (checkoutStatus === 'cancel') {
        setGuestToast(translate(currentLangRef.current, 'appCheckoutCanceledToast'));
        params.delete('checkout');
        params.delete('session_id');
        const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
        window.history.replaceState({}, '', nextUrl);
        return;
      }

      if (checkoutStatus === 'success' && sessionId) {
        (async () => {
          try {
            await verifyStripeSessionAndApply(sessionId);
          } finally {
            params.delete('checkout');
            params.delete('session_id');
            const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
            window.history.replaceState({}, '', nextUrl);
          }
        })();
      }
    } catch {
      // ignore query param errors
    }
  }, [verifyStripeSessionAndApply]);

  // Hydrate public banned accounts list + active 24h Stories + live personalization listener
  useEffect(() => {
    let mounted = true;
    fetch('/api/bans/public')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!mounted || !Array.isArray(d?.bannedUsernames)) return;
        const clean = d.bannedUsernames
          .map((u: unknown) => String(u || '').trim().toLowerCase().replace(/^@+/, ''))
          .filter(Boolean);
        setBannedUsernames(clean);
      })
      .catch(() => {});

    fetch('/api/stories')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!mounted || !Array.isArray(d?.stories)) return;
        setStories(d.stories as StoryItem[]);
      })
      .catch(() => {});

    const onPersonalizationChanged = () => {
      setPersonalizationRevision((r) => r + 1);
    };
    window.addEventListener('multiscroll_personalization_changed', onPersonalizationChanged);

    return () => {
      mounted = false;
      window.removeEventListener('multiscroll_personalization_changed', onPersonalizationChanged);
    };
  }, []);

  useEffect(() => {
    const loaded = subscriptionStorage.load(subStorageKey);
    subscriptionStateRef.current = loaded;
    setSubscriptionState(loaded);

    if (subStorageKey === 'guest') {
      let active = true;
      const visitorId = getOrCreateVisitorId();
      const clientDate = loaded.quotaDate;
      fetch(`/api/quotas?visitorId=${encodeURIComponent(visitorId)}&quotaDate=${encodeURIComponent(clientDate)}`, {
        credentials: 'include',
        headers: { 'x-visitor-id': visitorId, 'x-quota-date': clientDate },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!active || !d?.quotaState) return;
          const serverNorm = normalizeSubscriptionState(d.quotaState);
          const merged = mergeSubscriptionStates(subscriptionStorage.load('guest'), serverNorm, serverNorm.plan);
          const saved = subscriptionStorage.save('guest', merged);
          subscriptionStateRef.current = saved;
          setSubscriptionState(saved);
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }
  }, [subStorageKey]);

  useEffect(() => {
    if (!guestToast) return;
    const timer = setTimeout(() => setGuestToast(null), 4000);
    return () => clearTimeout(timer);
  }, [guestToast]);

  // Listen to Firebase Google Auth state & hydrate profile / follows / subscriptions
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        const saved = storage.getUserAccount();
        let remoteProfile = await fetchUserProfileFromFirestore(fbUser.uid).catch(() => null);
        if (!remoteProfile) {
          try {
            const srvUserRes = await fetch(`/api/users/by-uid?uid=${encodeURIComponent(fbUser.uid)}`, {
              cache: 'no-store',
            });
            const srvUserJson = srvUserRes.ok ? await srvUserRes.json().catch(() => null) : null;
            if (srvUserJson?.user) {
              remoteProfile = srvUserJson.user;
            }
          } catch {
            // ignore offline user fallback
          }
        }
        const baseExisting =
          saved.firebaseUid === fbUser.uid
            ? {
                ...saved,
                ...(remoteProfile?.name ? { name: remoteProfile.name } : {}),
                ...(remoteProfile?.username ? { username: remoteProfile.username } : {}),
                ...(remoteProfile?.avatar ? { avatar: remoteProfile.avatar } : {}),
                ...(remoteProfile?.bannerUrl !== undefined ? { bannerUrl: remoteProfile.bannerUrl } : {}),
                ...(remoteProfile?.bio !== undefined ? { bio: remoteProfile.bio } : {}),
                ...(remoteProfile?.gender ? { gender: remoteProfile.gender } : {}),
                ...(remoteProfile?.handleLocked ? { handleLocked: remoteProfile.handleLocked } : {}),
                ...(remoteProfile?.displayNameUpdatedAt
                  ? { displayNameUpdatedAt: remoteProfile.displayNameUpdatedAt }
                  : {}),
              }
            : remoteProfile || undefined;

        const mapped = mapFirebaseUserToAccount(fbUser, baseExisting);
        // Hydrate cross-device signature, keywords & settings preferences from server
        let hydratedAccount = mapped;
        try {
          const prefKey = mapped.firebaseUid || mapped.username || mapped.id;
          const prefRes = await fetch(`/api/users/preferences?uid=${encodeURIComponent(prefKey)}`);
          if (prefRes.ok) {
            const prefData = await prefRes.json();
            const p = prefData?.preferences;
            if (p) {
              hydratedAccount = {
                ...mapped,
                ...(typeof p.signature === 'string' && p.signature ? { signature: p.signature } : {}),
                ...(p.signatureStyle ? { signatureStyle: p.signatureStyle } : {}),
                ...(p.signatureAccent ? { signatureAccent: p.signatureAccent } : {}),
                ...(typeof p.personalizationEnabled === 'boolean'
                  ? { personalizationEnabled: p.personalizationEnabled }
                  : {}),
              };
              if (Array.isArray(p.preferredKeywords)) {
                storage.setPreferredKeywords(p.preferredKeywords);
              }
              if (Array.isArray(p.blockedKeywords)) {
                storage.setBlockedKeywords(p.blockedKeywords);
              }
              if (Array.isArray(p.hiddenContentTypes)) {
                const cleanHidden = storage
                  .saveHiddenContentTypes(p.hiddenContentTypes, ALL_CONTENT_VISIBILITY_TYPES.length - 1)
                  .filter((t): t is ContentVisibilityType =>
                    ALL_CONTENT_VISIBILITY_TYPES.includes(t as ContentVisibilityType)
                  );
                setHiddenContentTypes(cleanHidden);
              }
              if (p.appSettings && typeof p.appSettings === 'object') {
                const syncedSettings = storage.saveAppSettings(p.appSettings);
                setAppSettings(syncedSettings);
                setManualSaveData(Boolean(syncedSettings.ecoDataMode));
                setIsMuted(Boolean(syncedSettings.defaultMuted));
                sound.setMuted(Boolean(syncedSettings.defaultMuted));
                if (typeof syncedSettings.followSystemDarkMode === 'boolean') {
                  setFollowSystemDarkMode(syncedSettings.followSystemDarkMode);
                }
              }
              if (typeof p.theme === 'string' && p.theme && !p.appSettings?.followSystemDarkMode) {
                saveAndApplyTheme(p.theme as ThemeId, { disableSystemFollow: false });
              }
            }
          }
        } catch {
          // ignore offline preference fetch
        }
        try {
          const fbToken = await fbUser.getIdToken().catch(() => null);
          if (fbToken) {
            const roleRes = await fetch('/api/auth/role', {
              headers: { Authorization: `Bearer ${fbToken}` },
            });
            if (roleRes.ok) {
              const roleJson = await roleRes.json();
              hydratedAccount = { ...hydratedAccount, isOwner: Boolean(roleJson?.isOwner) };
            }
          }
        } catch {
          // ignore offline role lookup
        }
        storage.saveUserAccount(hydratedAccount);
        setCurrentUser((prev) => {
          if (
            prev.id === hydratedAccount.id &&
            prev.firebaseUid === hydratedAccount.firebaseUid &&
            prev.username === hydratedAccount.username &&
            prev.name === hydratedAccount.name &&
            prev.avatar === hydratedAccount.avatar &&
            prev.bannerUrl === hydratedAccount.bannerUrl &&
            prev.bio === hydratedAccount.bio &&
            prev.signature === hydratedAccount.signature &&
            prev.signatureStyle === hydratedAccount.signatureStyle &&
            prev.signatureAccent === hydratedAccount.signatureAccent &&
            prev.personalizationEnabled === hydratedAccount.personalizationEnabled &&
            prev.provider === hydratedAccount.provider &&
            prev.isLoggedIn === hydratedAccount.isLoggedIn &&
            prev.gender === hydratedAccount.gender &&
            prev.handleLocked === hydratedAccount.handleLocked &&
            prev.isOwner === hydratedAccount.isOwner
          ) {
            return prev;
          }
          return hydratedAccount;
        });

        const isSetupIncomplete =
          !hydratedAccount.handleLocked ||
          !normalizeGender(hydratedAccount.gender) ||
          !validateUniqueHandle(hydratedAccount.username).valid;

        if (isSetupIncomplete) {
          setIsAuthModalOpen(true);
        } else {
          // Silently ensure server user directory stays synced for cross-device friend search
          fetch('/api/users/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              uid: hydratedAccount.firebaseUid || hydratedAccount.id,
              id: hydratedAccount.id,
              name: hydratedAccount.name,
              username: hydratedAccount.username,
              avatar: sanitizeAvatar(hydratedAccount.avatar, hydratedAccount.provider),
              bannerUrl: hydratedAccount.bannerUrl || '',
              bio: hydratedAccount.bio || '',
              gender: hydratedAccount.gender,
            }),
          }).catch(() => {});
        }

        try {
          await syncGoogleUserToFirestore(hydratedAccount);
        } catch (err) {
          console.warn('Firestore user sync error:', err);
        }

        try {
          const remoteFollowing = await fetchFollowingFromFirestore(fbUser.uid);
          if (remoteFollowing.length > 0) {
            const localFollowing = storage.getFollowing();
            const merged = Array.from(new Set([...localFollowing, ...remoteFollowing]));
            storage.saveFollowing(merged);
            setFollowingList(merged);
          }
        } catch (err) {
          console.warn('Firestore following hydration error:', err);
        }

        try {
          const visitorId = getOrCreateVisitorId();
          const localSubBefore = subscriptionStorage.load(fbUser.uid);
          const token = await getFirebaseIdToken().catch(() => null);
          const [remoteSub, serverQuotaResp, remoteProfileResp] = await Promise.all([
            fetchSubscriptionFromFirestore(fbUser.uid).catch(() => null),
            fetch(`/api/quotas?uid=${encodeURIComponent(fbUser.uid)}&username=${encodeURIComponent(hydratedAccount.username || '')}&visitorId=${encodeURIComponent(visitorId)}&quotaDate=${encodeURIComponent(localSubBefore.quotaDate)}`, {
              credentials: 'include',
              headers: {
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                'x-user-uid': fbUser.uid,
                ...(hydratedAccount.username ? { 'x-username': hydratedAccount.username } : {}),
                'x-visitor-id': visitorId,
                'x-quota-date': localSubBefore.quotaDate,
              },
            })
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null),
            fetch(`/api/users/interest-profile?uid=${encodeURIComponent(fbUser.uid)}&username=${encodeURIComponent(hydratedAccount.username || '')}`, {
              headers: token ? { Authorization: `Bearer ${token}` } : {},
            })
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null),
          ]);

          const localSub = subscriptionStorage.load(fbUser.uid);
          const serverQuota = serverQuotaResp?.quotaState ? normalizeSubscriptionState(serverQuotaResp.quotaState) : null;
          let mergedSub = localSub;
          if (remoteSub) {
            mergedSub = mergeSubscriptionStates(mergedSub, normalizeSubscriptionState(remoteSub));
          }
          if (serverQuota) {
            mergedSub = mergeSubscriptionStates(mergedSub, serverQuota, serverQuota.plan);
          }
          const savedSub = subscriptionStorage.save(fbUser.uid, mergedSub);
          subscriptionStateRef.current = savedSub;
          setSubscriptionState(savedSub);

          if (!serverQuota || savedSub.gamesUsedToday !== serverQuota.gamesUsedToday || savedSub.appsUsedToday !== serverQuota.appsUsedToday || savedSub.filtersUsedToday !== serverQuota.filtersUsedToday || savedSub.postsUsedToday !== serverQuota.postsUsedToday || savedSub.plan !== serverQuota.plan || (savedSub.resetEpoch || 0) !== (serverQuota.resetEpoch || 0)) {
            fetch('/api/quotas/sync', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                'x-user-uid': fbUser.uid,
                ...(hydratedAccount.username ? { 'x-username': hydratedAccount.username } : {}),
                'x-visitor-id': visitorId,
              },
              body: JSON.stringify({
                uid: fbUser.uid,
                username: hydratedAccount.username,
                visitorId,
                quotaState: savedSub,
              }),
            }).catch(() => {});
          }

          if (remoteProfileResp?.profile && typeof remoteProfileResp.profile === 'object') {
            const localProfile = storage.getInterestProfile();
            const rp = remoteProfileResp.profile;
            const mergeWeightMaps = (a: Record<string, number> = {}, b: Record<string, number> = {}) => {
              const out: Record<string, number> = { ...a };
              for (const [k, v] of Object.entries(b)) {
                const num = Number(v) || 0;
                out[k] = typeof out[k] === 'number' ? Math.max(out[k], num) : num;
              }
              return out;
            };
            const mergedInterest = {
              categories: mergeWeightMaps(localProfile.categories, rp.categories),
              tags: mergeWeightMaps(localProfile.tags, rp.tags),
              topics: mergeWeightMaps(localProfile.topics, rp.topics),
              creators: mergeWeightMaps(localProfile.creators, rp.creators),
              mediaTypes: mergeWeightMaps(localProfile.mediaTypes, rp.mediaTypes),
              totalWatchMs: mergeWeightMaps(localProfile.totalWatchMs, rp.totalWatchMs),
              completionRatios: mergeWeightMaps(localProfile.completionRatios, rp.completionRatios),
              quickSkips: mergeWeightMaps(localProfile.quickSkips, rp.quickSkips),
              lastWatchPrecisionMs: mergeWeightMaps(localProfile.lastWatchPrecisionMs, rp.lastWatchPrecisionMs),
              watchSamples: mergeWeightMaps(localProfile.watchSamples, rp.watchSamples),
              replayCounts: mergeWeightMaps(localProfile.replayCounts, rp.replayCounts),
            };
            try {
              storage.saveInterestProfile(mergedInterest);
              setPersonalizationRevision((r) => r + 1);
            } catch {
              // ignore storage quota errors
            }
          }
        } catch (err) {
          console.warn('Firestore/server quota hydration error:', err);
        }
      } else {
        const saved = storage.getUserAccount();
        if (saved.provider === 'google' || !saved.isLoggedIn) {
          storage.saveUserAccount(DEFAULT_GUEST);
          setCurrentUser((prev) => (prev.provider === 'guest' && !prev.isLoggedIn ? prev : DEFAULT_GUEST));
        }
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    return subscribeUiTranslationUpdates(() => {
      setUiTranslationRevision((rev) => rev + 1);
    });
  }, []);

  useEffect(() => {
    document.documentElement.lang = currentLang;
    document.documentElement.dir = isRtlLang(currentLang) ? 'rtl' : 'ltr';
    ensureUiLanguagePack(currentLang).catch(() => {});
  }, [currentLang]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.title = translate(currentLang, 'appDocTitle');
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute('content', translate(currentLang, 'appDocDesc'));
    }
  }, [currentLang, uiTranslationRevision]);

  useEffect(() => {
    let active = true;
    const syncFromLocationOrDevice = () => {
      autoUpdateLangFromBrowserLocale(setCurrentLang);
      if (hasManualLanguagePreference()) return;

      const savedMode = getLanguageMode();
      fetchAutoLocationLanguage({ preferDevice: savedMode === 'device' })
        .then((info) => {
          if (!active || hasManualLanguagePreference()) return;
          setAutoLocationInfo(info);
          if (savedMode === 'auto' || savedMode === 'device') {
            setCurrentLang(info.lang);
            saveLanguage(info.lang, savedMode);
          }
        })
        .catch(() => {});
    };

    syncFromLocationOrDevice();
    window.addEventListener('languagechange', syncFromLocationOrDevice);
    return () => {
      active = false;
      window.removeEventListener('languagechange', syncFromLocationOrDevice);
    };
  }, []);

  const handleSelectLang = (lang: SupportedLang) => {
    setLangMode('manual');
    setCurrentLang(lang);
    saveLanguage(lang, 'manual');
  };

  const handleEnableAutoLocationLang = async (useGps = false) => {
    setLangMode('auto');
    const info = await fetchAutoLocationLanguage({ useGps });
    setAutoLocationInfo(info);
    setCurrentLang(info.lang);
    saveLanguage(info.lang, 'auto');
    const langMeta = SUPPORTED_LANGUAGES.find((l) => l.code === info.lang);
    setGuestToast(
      `${translate(info.lang, 'autoTranslateOnToast')} (${info.countryName || info.countryCode || info.timeZone} · ${
        langMeta?.label || info.lang.toUpperCase()
      })`
    );
  };

  const handleEnableDeviceLang = async () => {
    setLangMode('device');
    const info = await fetchAutoLocationLanguage({ preferDevice: true });
    setAutoLocationInfo(info);
    setCurrentLang(info.lang);
    saveLanguage(info.lang, 'device');
    const langMeta = SUPPORTED_LANGUAGES.find((l) => l.code === info.lang);
    setGuestToast(
      translateVars(info.lang, 'deviceLangActivatedToast', {
        label: langMeta?.label || info.lang.toUpperCase(),
      })
    );
  };

  const requireGoogleAuth = (message?: string) => {
    sound.playSFX('laser');
    setGuestToast(message || translate(currentLang, 'guestReadOnlyToast'));
    setIsAuthModalOpen(true);
  };

  const handleChangePlan = async (
    plan: SubscriptionPlanId,
    transactionId?: string,
    serverQuotaState?: UserSubscriptionState
  ) => {
    if (serverQuotaState) {
      applyAuthoritativeQuotaState(serverQuotaState);
      setQuotaAlertMessage(null);
      return;
    }
    try {
      const visitorId = getOrCreateVisitorId();
      const token = await getFirebaseIdToken().catch(() => null);
      const res = await fetch('/api/quotas/plan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(currentUser.firebaseUid ? { 'x-user-uid': currentUser.firebaseUid } : {}),
          ...(currentUser.username ? { 'x-username': currentUser.username } : {}),
          'x-visitor-id': visitorId,
        },
        body: JSON.stringify({
          plan,
          ...(transactionId ? { transactionId } : {}),
          uid: currentUser.firebaseUid || currentUser.id,
          username: currentUser.username,
          visitorId,
        }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.quotaState) {
        applyAuthoritativeQuotaState(json.quotaState);
        setQuotaAlertMessage(null);
      } else {
        const errMsg = json?.error || translate(currentLang, 'planChangeDeniedErr');
        sound.playSFX('laser');
        setQuotaAlertMessage(errMsg);
        setGuestToast(errMsg);
      }
    } catch {
      sound.playSFX('laser');
      setGuestToast(translate(currentLang, 'planChangeNetErr'));
    }
  };

  const [repostedIds, setRepostedIds] = useState<string[]>(() => storage.getReposts());
  const [isFeedLoading, setIsFeedLoading] = useState<boolean>(true);

  // Initial feed randomized automatically with persisted user creations (excluding stale seed/gen/deleted items)
  const [feedItems, setFeedItems] = useState<MediaItem[]>(() => {
    const deletedSet = new Set(storage.getDeletedPostIds());
    const saved = storage
      .getUserPosts()
      .filter((p) => p && p.id && !deletedSet.has(p.id) && !p.id.startsWith('seed_') && !p.id.startsWith('gen_'));
    const likedIds = new Set(storage.getLikes());
    const meedlikedIds = new Set(storage.getMeedlikes());
    const dislikedIds = new Set(storage.getDislikes());
    const bookmarkedIds = new Set(storage.getBookmarks());
    const repostSet = new Set(storage.getReposts());

    const baseItems = [...saved, ...INITIAL_FEED]
      .filter((p) => p && p.id && !deletedSet.has(p.id) && !p.id.startsWith('seed_') && !p.id.startsWith('gen_'))
      .map((item) => {
        const userLiked = Boolean(item.userLiked || likedIds.has(item.id));
        const userMeedliked = !userLiked && Boolean(item.userMeedliked || meedlikedIds.has(item.id));
        const userDisliked = !userLiked && !userMeedliked && Boolean(item.userDisliked || dislikedIds.has(item.id));
        return {
          ...item,
          userLiked,
          userMeedliked,
          userDisliked,
          meedlikes: Math.max(0, Number(item.meedlikes) || 0),
          dislikes: Math.max(0, Number(item.dislikes) || 0),
          userBookmarked: item.userBookmarked || bookmarkedIds.has(item.id),
          userReposted: item.userReposted || repostSet.has(item.id),
        };
      });

    return shuffleArray(baseItems);
  });

  const feedItemsRef = React.useRef<MediaItem[]>(feedItems);
  useEffect(() => {
    feedItemsRef.current = feedItems;
  }, [feedItems]);

  // Hydrate offline bookmarked videos stored in IndexedDB (makes favorites available even offline on cold start)
  useEffect(() => {
    let cancelled = false;
    void offlineFavoritesDb.getOfflineFavoriteItems(accountScopeKey).then((offlineFavs) => {
      if (cancelled || offlineFavs.length === 0) return;
      const currentBookmarks = new Set(storage.getBookmarks());
      const offlineMap = new Map(offlineFavs.map((it) => [it.id, it]));
      setFeedItems((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const missing = offlineFavs.filter((it) => !existingIds.has(it.id));
        let changed = missing.length > 0;
        const updatedPrev = prev.map((p) => {
          if (offlineMap.has(p.id) && !p.userBookmarked && (currentBookmarks.has(p.id) || navigator.onLine === false)) {
            changed = true;
            return { ...p, userBookmarked: true };
          }
          return p;
        });
        if (!changed) return prev;
        return [
          ...updatedPrev,
          ...missing.map((m) => ({
            ...m,
            userBookmarked: true,
          })),
        ];
      });
    });
    return () => {
      cancelled = true;
    };
  }, [accountScopeKey]);

  // Auto-sync bookmarked videos into IndexedDB whenever offlineFavoritesEnabled is active & online
  const savedVideoFavsKey = React.useMemo(
    () =>
      feedItems
        .filter((i) => i.userBookmarked && isVideoFavoriteItem(i))
        .map((i) => i.id)
        .sort()
        .join('|'),
    [feedItems]
  );

  useEffect(() => {
    if (!appSettings.offlineFavoritesEnabled) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    const runSync = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const toCache = feedItemsRef.current.filter((i) => i.userBookmarked && isVideoFavoriteItem(i));
      if (toCache.length === 0) return;
      void offlineFavoritesDb.syncFavorites(toCache, {
        removeUnbookmarked: false,
        scopeOverride: accountScopeKey,
      });
    };

    const timer = window.setTimeout(runSync, 450);
    window.addEventListener('online', runSync);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('online', runSync);
    };
  }, [appSettings.offlineFavoritesEnabled, accountScopeKey, savedVideoFavsKey]);
  useEffect(() => {
    if (currentUser.isLoggedIn && currentUser.provider !== 'guest' && currentUser.username) {
      realtimeClient.identify({
        uid: currentUser.firebaseUid || currentUser.id,
        username: currentUser.username,
        displayName: currentUser.name,
        avatar: sanitizeAvatar(currentUser.avatar, currentUser.provider),
      });
    } else {
      realtimeClient.connect();
    }
  }, [
    currentUser.isLoggedIn,
    currentUser.provider,
    currentUser.firebaseUid,
    currentUser.id,
    currentUser.username,
    currentUser.name,
    currentUser.avatar,
  ]);

  const refreshAiFeedRecommendations = React.useCallback(
    async (itemsSnapshot: MediaItem[], langOverride?: SupportedLang) => {
      if (
        effectiveSaveDataRef.current ||
        !storage.isPersonalizationEnabled() ||
        itemsSnapshot.length === 0 ||
        aiRecommendInFlightRef.current
      ) {
        return;
      }
      aiRecommendInFlightRef.current = true;
      try {
        const seenIds = loadRetentionState().seenPostIds;
        const seenSet = new Set(seenIds);
        const unseenFirst = [
          ...itemsSnapshot.filter((p) => !seenSet.has(p.id)),
          ...itemsSnapshot.filter((p) => seenSet.has(p.id)),
        ];
        const res = await fetch('/api/ai/recommend-feed', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lang: langOverride || currentLang,
            personalizationEnabled: storage.isPersonalizationEnabled(),
            interestProfile: storage.getInterestProfile(),
            seenIds: seenIds.slice(-300),
            candidates: unseenFirst.slice(0, 40).map((p) => ({
              id: p.id,
              title: p.title,
              category: p.category,
              type: p.type,
              tags: p.tags,
              authorUsername: p.author?.username,
              duration: p.filmDurationMinutes ? p.filmDurationMinutes * 60 : p.duration,
              is3d: Boolean(p.customGameConfig?.is3dBeta || p.customAppConfig?.is3dBeta || p.customFilterConfig?.is3dBeta),
              likes: p.likes,
              bookmarksCount: p.bookmarksCount || 0,
              sharesCount: p.sharesCount || 0,
              commentsCount: p.commentsCount,
            })),
          }),
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.postAdjustments && typeof data.postAdjustments === 'object') {
          mergeGlobalPostAdjustments(data.postAdjustments);
        }
        if (res.ok && Array.isArray(data?.rankings) && data.rankings.length > 0) {
          const nextOverrides: Record<string, AiFeedRecommendationOverride> = {};
          data.rankings.forEach((r: any) => {
            if (r?.id && typeof r.aiScore === 'number') {
              nextOverrides[String(r.id)] = {
                aiScore: r.aiScore,
                aiReason: typeof r.aiReason === 'string' ? r.aiReason : undefined,
              };
            }
          });
          setAiFeedOverrides((prev) => {
            const nextKeys = Object.keys(nextOverrides);
            const prevKeys = Object.keys(prev);
            if (
              nextKeys.length === prevKeys.length &&
              nextKeys.every(
                (k) =>
                  prev[k]?.aiScore === nextOverrides[k]?.aiScore &&
                  prev[k]?.aiReason === nextOverrides[k]?.aiReason
              )
            ) {
              return prev;
            }
            return nextOverrides;
          });
        }
      } catch {
        // local mathematical algorithm stays active offline
      } finally {
        aiRecommendInFlightRef.current = false;
      }
    },
    [currentLang]
  );

  const lastAiRecFeedLenRef = useRef<number>(0);
  useEffect(() => {
    if (feedItems.length > 0 && feedItems.length !== lastAiRecFeedLenRef.current) {
      lastAiRecFeedLenRef.current = feedItems.length;
      const timer = window.setTimeout(() => {
        refreshAiFeedRecommendations(feedItemsRef.current);
      }, 650);
      return () => window.clearTimeout(timer);
    }
  }, [feedItems.length, refreshAiFeedRecommendations]);

  useEffect(() => {
    let profileSyncTimer: number | undefined;
    let recommendTimer: number | undefined;
    const onInterestSignal = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      const sig = detail?.signal as string | undefined;
      if (sig !== 'dwell_heartbeat') {
        aiSignalCounterRef.current += 1;
      }
      // Only re-rank live when user takes explicit preference/engagement actions, never during passive watch heartbeats
      if (sig === 'like' || sig === 'unlike' || sig === 'bookmark' || sig === 'unbookmark' || sig === 'follow') {
        setPersonalizationRevision((r) => r + 1);
      }

      const u = currentUserRef.current;
      if (u?.isLoggedIn && u.provider !== 'guest' && (u.firebaseUid || u.username)) {
        window.clearTimeout(profileSyncTimer);
        profileSyncTimer = window.setTimeout(async () => {
          try {
            const token = await getFirebaseIdToken().catch(() => null);
            await fetch('/api/users/interest-profile', {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
              },
              body: JSON.stringify({
                uid: u.firebaseUid || u.id,
                username: u.username,
                profile: storage.getInterestProfile(),
              }),
            });
          } catch {
            // ignore offline sync error
          }
        }, 1200);
      }

      if (
        sig === 'like' ||
        sig === 'bookmark' ||
        sig === 'follow' ||
        sig === 'watch_complete' ||
        sig === 'watch_replay' ||
        (sig !== 'dwell_heartbeat' && aiSignalCounterRef.current % 3 === 0)
      ) {
        window.clearTimeout(recommendTimer);
        recommendTimer = window.setTimeout(() => {
          refreshAiFeedRecommendations(feedItemsRef.current);
        }, 1400);
      }
    };
    window.addEventListener('multiscroll_interest_signal', onInterestSignal);
    return () => {
      window.removeEventListener('multiscroll_interest_signal', onInterestSignal);
      window.clearTimeout(profileSyncTimer);
      window.clearTimeout(recommendTimer);
    };
  }, [refreshAiFeedRecommendations]);

  const PLACEHOLDER_ACCOUNT_HANDLES = new Set([
    'creator',
    'invite',
    'guest',
    'guest_user',
    'utilisateur',
    'user',
    'multiscroll',
    'createur',
  ]);

  const matchesAccountAuthor = (
    authObj: { authorUid?: string; authorId?: string; username?: string } | undefined,
    acc: UserAccount,
    oldUsername?: string
  ): boolean => {
    if (!authObj) return false;
    if (acc.firebaseUid && authObj.authorUid) {
      return authObj.authorUid === acc.firebaseUid;
    }
    if (acc.id && authObj.authorId && authObj.authorId === acc.id) return true;
    const uname = String(authObj.username || '').trim().replace(/^@+/, '').toLowerCase();
    if (!uname || PLACEHOLDER_ACCOUNT_HANDLES.has(uname)) return false;
    const oldClean = String(oldUsername || '').trim().replace(/^@+/, '').toLowerCase();
    if (oldClean && !PLACEHOLDER_ACCOUNT_HANDLES.has(oldClean) && uname === oldClean) return true;
    const curClean = String(acc.username || '').trim().replace(/^@+/, '').toLowerCase();
    if (curClean && !PLACEHOLDER_ACCOUNT_HANDLES.has(curClean) && uname === curClean) return true;
    return false;
  };

  const applyAccountToPost = (item: MediaItem, acc: UserAccount, oldUsername?: string): MediaItem => {
    const cleanAvatar = sanitizeAvatar(acc.avatar, acc.provider);
    const authorOwned = matchesAccountAuthor(item.author, acc, oldUsername);
    let nextItem = item;
    if (authorOwned) {
      nextItem = {
        ...item,
        author: {
          ...item.author,
          authorId: acc.id,
          authorUid: acc.firebaseUid,
          name: acc.name,
          username: acc.username,
          avatar: cleanAvatar,
          bannerUrl: acc.bannerUrl || '',
          bio: acc.bio || '',
          signature: acc.signature,
          signatureStyle: acc.signatureStyle,
          signatureAccent: acc.signatureAccent,
          gender: acc.gender,
          handleLocked: acc.handleLocked,
        },
        ...(item.presentationMeta
          ? { presentationMeta: { ...item.presentationMeta, authorName: acc.name } }
          : {}),
      };
    }
    if (Array.isArray(nextItem.comments) && nextItem.comments.length > 0) {
      let commentChanged = false;
      const updatedComments = nextItem.comments.map((c) => {
        if (matchesAccountAuthor(c.author as any, acc, oldUsername)) {
          commentChanged = true;
          return {
            ...c,
            author: {
              ...c.author,
              name: acc.name,
              username: acc.username,
              avatar: cleanAvatar,
            },
          };
        }
        return c;
      });
      if (commentChanged) {
        nextItem = { ...nextItem, comments: updatedComments };
      }
    }
    return nextItem;
  };

  const handleUpdateUserAccount = (nextUser: UserAccount) => {
    const prevUser = currentUserRef.current;
    const oldUsername = prevUser?.username;
    const cleanAvatar = sanitizeAvatar(nextUser.avatar, nextUser.provider);
    const normalizedUser: UserAccount = {
      ...nextUser,
      avatar: cleanAvatar,
      bannerUrl: (nextUser.bannerUrl || '').trim().slice(0, 1000),
    };

    storage.saveUserAccount(normalizedUser);
    setCurrentUser(normalizedUser);

    if (normalizedUser.isLoggedIn && normalizedUser.provider !== 'guest') {
      setFeedItems((prev) => prev.map((item) => applyAccountToPost(item, normalizedUser, oldUsername)));
      setUserPosts((prev) => {
        const nextPosts = prev.map((item) => applyAccountToPost(item, normalizedUser, oldUsername));
        storage.saveUserPosts(nextPosts);
        return nextPosts;
      });
      setSelectedCreator((prev) => {
        if (!prev) return prev;
        if (matchesAccountAuthor(prev as any, normalizedUser, oldUsername)) {
          return {
            ...prev,
            authorId: normalizedUser.id,
            authorUid: normalizedUser.firebaseUid,
            name: normalizedUser.name,
            username: normalizedUser.username,
            avatar: cleanAvatar,
            bannerUrl: normalizedUser.bannerUrl || '',
            bio: normalizedUser.bio || '',
            signature: normalizedUser.signature,
            signatureStyle: normalizedUser.signatureStyle,
            signatureAccent: normalizedUser.signatureAccent,
            gender: normalizedUser.gender,
            handleLocked: normalizedUser.handleLocked,
          };
        }
        return prev;
      });

      fetch('/api/posts/author', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          authorUid: normalizedUser.firebaseUid || prevUser?.firebaseUid || '',
          authorId: normalizedUser.id || prevUser?.id || '',
          oldUsername: oldUsername || '',
          name: normalizedUser.name,
          username: normalizedUser.username,
          avatar: cleanAvatar,
          bannerUrl: normalizedUser.bannerUrl || '',
          bio: normalizedUser.bio || '',
          signature: normalizedUser.signature || '',
          signatureStyle: normalizedUser.signatureStyle || 'neon_amber',
          signatureAccent: normalizedUser.signatureAccent || '#f59e0b',
          gender: normalizedUser.gender,
          handleLocked: normalizedUser.handleLocked,
        }),
      }).catch(() => {});

      authFetch('/api/users/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: normalizedUser.firebaseUid || normalizedUser.id,
          username: normalizedUser.username,
          signature: normalizedUser.signature || '',
          signatureStyle: normalizedUser.signatureStyle || 'neon_amber',
          signatureAccent: normalizedUser.signatureAccent || '#f59e0b',
          personalizationEnabled:
            typeof normalizedUser.personalizationEnabled === 'boolean'
              ? normalizedUser.personalizationEnabled
              : storage.isPersonalizationEnabled(),
        }),
      }).catch(() => {});
    }
  };

  const handleLogoutFromProfile = async () => {
    try {
      await signOutFromFirebase();
    } catch {
      // Proceed cleanly even if Firebase session was already cleared
    }
    clearRememberedSeriesUid();
    storage.saveUserAccount(DEFAULT_GUEST);
    currentUserRef.current = DEFAULT_GUEST;
    setCurrentUser(DEFAULT_GUEST);
    setSeriesStatus(loadCachedSeriesStatus(undefined));
    setFeedItems((prev) => prev.filter((p) => (p.visibility || 'public') === 'public'));
    setIsProfileOpen(false);
    setSelectedCreator(null);
    setGuestToast(translate(currentLang, 'appLoggedOutGuestToast'));
  };

  const NOTIFIED_VIDEO_IDS_BASE_KEY = 'multiscroll_notified_video_ids_v1';
  const notifyFollowedCreatorPosts = React.useCallback((incomingList: MediaItem[], allowNotify = true) => {
    if (!Array.isArray(incomingList) || incomingList.length === 0) return;
    const curUser = currentUserRef.current;
    const isRealAccount = Boolean(curUser?.isLoggedIn && curUser?.provider !== 'guest');
    const notifyEnabled = storage.getAppSettings().notifyFollowedCreators;
    const scopedNotifKey = getScopedStorageKey(
      NOTIFIED_VIDEO_IDS_BASE_KEY,
      getActiveAccountScopeKey(curUser)
    );
    let storedIds: string[] = [];
    let hadStorageBefore = false;
    try {
      const raw = localStorage.getItem(scopedNotifKey);
      if (raw !== null) {
        hadStorageBefore = true;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) storedIds = parsed.map(String);
      }
    } catch {
      // ignore storage errors
    }

    const seenSet = new Set<string>(storedIds);
    const curHandle = normalizeAuthorHandle(curUser?.username || '');
    const followedSet = new Set(
      storage.getFollowing().map((h) => normalizeAuthorHandle(h)).filter(Boolean)
    );
    const nowMs = Date.now();
    let changed = false;

    if (!isRealAccount || !hadStorageBefore || !allowNotify || !notifyEnabled) {
      for (const p of incomingList) {
        if (p?.id && !seenSet.has(p.id)) {
          seenSet.add(p.id);
          changed = true;
        }
      }
      if (changed) {
        try {
          localStorage.setItem(scopedNotifKey, JSON.stringify(Array.from(seenSet).slice(-350)));
        } catch {}
      }
      return;
    }

    for (const post of incomingList) {
      if (!post?.id || post.id.startsWith('seed_') || post.id.startsWith('gen_')) continue;
      if (seenSet.has(post.id)) continue;
      seenSet.add(post.id);
      changed = true;

      const authorHandle = normalizeAuthorHandle(post.author?.username || '');
      if (!authorHandle || !followedSet.has(authorHandle)) continue;
      if (curHandle && authorHandle === curHandle) continue;
      if (curUser?.firebaseUid && post.author?.authorUid === curUser.firebaseUid) continue;
      if (post.visibility === 'private') continue;

      const contentKind = classifyPostContentType(post);
      const isVideoContent =
        post.type === 'video' ||
        post.isLive === true ||
        contentKind === 'videos' ||
        contentKind === 'films';
      if (!isVideoContent) continue;

      const createdMs = post.createdAt ? Date.parse(post.createdAt) : nowMs;
      if (Number.isFinite(createdMs) && nowMs - createdMs > 48 * 3600_000) continue;

      const lang = currentLangRef.current;
      const authorDisplay = post.author?.name || `@${post.author?.username || authorHandle}`;
      const title = translateVars(lang, 'appNewVideoTitle', {
        username: post.author?.username || authorHandle,
      });
      const message = post.title?.trim()
        ? translateVars(lang, 'appNewVideoBodyTitle', {
            author: authorDisplay,
            title: post.title.trim().slice(0, 90),
          })
        : translateVars(lang, 'appNewVideoBodyGeneric', { author: authorDisplay });

      notificationService.addNotification({
        type: 'new_video',
        title,
        message,
        postId: post.id,
        friendUsername: post.author?.username || authorHandle,
        friendName: authorDisplay,
        friendAvatar: post.author?.avatar,
        dedupeKey: `new_video_${post.id}`,
      });

      setGuestToast(`${title} · ${post.title?.trim() || translate(lang, 'appWatchNowSuffix')}`);

      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(title, {
            body: message,
            icon: '/logo.png',
            tag: `multiscroll-new-video-${post.id}`,
          });
        } catch {
          // ignore desktop notification failure
        }
      }
    }

    if (changed) {
      try {
        localStorage.setItem(scopedNotifKey, JSON.stringify(Array.from(seenSet).slice(-350)));
      } catch {}
    }
  }, []);

  // Cross-device synchronization with backend server /api/posts & Firestore (continuous creator feed)
  const fetchServerPostsRef = React.useRef<(() => Promise<void>) | null>(null);
  const lastInfiniteSyncAtRef = React.useRef<number>(0);

  useEffect(() => {
    let isMounted = true;

    const mergeCommentsLists = (primary: CommentItem[], secondary: CommentItem[]): CommentItem[] => {
      const seen = new Set<string>();
      const out: CommentItem[] = [];
      [...primary, ...secondary].forEach((c) => {
        if (!c || !c.id || seen.has(c.id)) return;
        seen.add(c.id);
        out.push(c);
      });
      return out;
    };

    let lastPostsFetchAt = 0;

    const fetchFirestoreBounded = async (isEco: boolean): Promise<MediaItem[]> => {
      try {
        return await Promise.race([
          fetchPostsFromFirestore(isEco ? 60 : 300).catch(() => [] as MediaItem[]),
          new Promise<MediaItem[]>((resolve) => setTimeout(() => resolve([]), 4500)),
        ]);
      } catch {
        return [];
      }
    };

    const applyMergedFeed = (
      serverRes: any,
      firestorePosts: MediaItem[],
      isEco: boolean,
      activeUser: UserAccount
    ) => {
      if (!isMounted) return;

      const serverDeletedIds: string[] = Array.isArray(serverRes?.deletedPostIds)
        ? serverRes.deletedPostIds.filter((id: unknown): id is string => typeof id === 'string' && Boolean(id.trim()))
        : [];
      if (serverDeletedIds.length > 0) {
        storage.addDeletedPostIds(serverDeletedIds);
      }
      const deletedSet = new Set(storage.getDeletedPostIds());
      const rawServerPosts: MediaItem[] = Array.isArray(serverRes?.posts)
        ? serverRes.posts
        : Array.isArray(serverRes)
        ? serverRes
        : [];
      const serverSucceeded = Boolean(serverRes && (serverRes.success || Array.isArray(serverRes?.posts)));
      const likedIds = new Set(storage.getLikes());
      const meedlikedIds = new Set(storage.getMeedlikes());
      const dislikedIds = new Set(storage.getDislikes());
      const bookmarkedIds = new Set(storage.getBookmarks());
      const repostIds = new Set(storage.getReposts());
      const localSaved = storage
        .getUserPosts()
        .filter((p) => p && p.id && !deletedSet.has(p.id) && !p.id.startsWith('seed_') && !p.id.startsWith('gen_'));
      const cleanServerPosts = rawServerPosts.filter(
        (p) => p && p.id && !deletedSet.has(p.id) && !p.id.startsWith('seed_') && !p.id.startsWith('gen_')
      );
      const cleanFirestorePosts = firestorePosts.filter(
        (p) => p && p.id && !deletedSet.has(p.id) && !p.id.startsWith('seed_') && !p.id.startsWith('gen_')
      );

      const serverById = new Map<string, MediaItem>();
      cleanServerPosts.forEach((p) => serverById.set(p.id, p));
      const firestoreById = new Map<string, MediaItem>();
      cleanFirestorePosts.forEach((p) => firestoreById.set(p.id, p));

      // Auto-heal: if an owned public post exists locally but is missing on the server or Firestore, queue & sync it globally
      if (serverSucceeded && activeUser?.isLoggedIn && activeUser.provider !== 'guest') {
        for (const lp of localSaved) {
          const vis = (lp.visibility || 'public') as string;
          if (vis === 'public' && doesPostBelongToAccount(lp, activeUser) && !deletedSet.has(lp.id)) {
            if (!serverById.has(lp.id)) {
              storage.addPendingSyncPostId(lp.id);
            }
            if (!firestoreById.has(lp.id)) {
              void syncPostToFirestore(lp).catch(() => {});
            }
          }
        }
      }

      notifyFollowedCreatorPosts([...cleanServerPosts, ...cleanFirestorePosts], true);

      let mergedGlobalList: MediaItem[] = [];

      setFeedItems((prev) => {
        const prevById = new Map<string, MediaItem>();
        const cleanPrev = prev.filter((p) => {
          if (!p || !p.id || deletedSet.has(p.id) || p.id.startsWith('seed_') || p.id.startsWith('gen_')) return false;
          const vis = p.visibility || 'public';
          if (vis !== 'public' && !doesPostBelongToAccount(p, activeUser)) return false;
          return true;
        });
        cleanPrev.forEach((p) => prevById.set(p.id, p));

        const map = new Map<string, MediaItem>();
        const candidatePool = [
          ...cleanServerPosts,
          ...cleanFirestorePosts,
          ...localSaved,
          ...(serverSucceeded && !isEco ? [] : cleanPrev),
        ];
        candidatePool.forEach((candidate) => {
          if (map.has(candidate.id)) return;
          const srv = serverById.get(candidate.id);
          const fs = firestoreById.get(candidate.id);
          const existing = prevById.get(candidate.id);

          const mergedComments = mergeCommentsLists(
            Array.isArray(srv?.comments) ? srv!.comments : [],
            mergeCommentsLists(
              Array.isArray(fs?.comments) ? fs!.comments : [],
              Array.isArray(existing?.comments) ? existing!.comments : Array.isArray(candidate.comments) ? candidate.comments : []
            )
          );

          const authoritativeLikes =
            srv && typeof srv.likes === 'number'
              ? Math.max(0, srv.likes)
              : fs && typeof fs.likes === 'number'
              ? Math.max(0, fs.likes)
              : Math.max(0, Number(candidate.likes) || 0);

          const authoritativeLiked =
            srv && typeof srv.userLiked === 'boolean'
              ? srv.userLiked
              : likedIds.has(candidate.id);

          const authoritativeMeedlikes =
            srv && typeof srv.meedlikes === 'number'
              ? Math.max(0, srv.meedlikes)
              : Math.max(0, Number(candidate.meedlikes) || 0);

          const authoritativeMeedliked =
            !authoritativeLiked &&
            (srv && typeof srv.userMeedliked === 'boolean'
              ? srv.userMeedliked
              : meedlikedIds.has(candidate.id));

          const authoritativeDislikes =
            srv && typeof srv.dislikes === 'number'
              ? Math.max(0, srv.dislikes)
              : Math.max(0, Number(candidate.dislikes) || 0);

          const authoritativeDisliked =
            !authoritativeLiked &&
            !authoritativeMeedliked &&
            (srv && typeof srv.userDisliked === 'boolean'
              ? srv.userDisliked
              : dislikedIds.has(candidate.id));

          const authoritativeCommentsCount = Math.max(
            mergedComments.length,
            srv ? Number(srv.commentsCount) || 0 : 0,
            fs ? Number(fs.commentsCount) || 0 : 0,
            Number(candidate.commentsCount) || 0
          );

          const authoritativeBookmarksCount =
            srv && typeof srv.bookmarksCount === 'number'
              ? Math.max(0, srv.bookmarksCount)
              : fs && typeof fs.bookmarksCount === 'number'
              ? Math.max(0, fs.bookmarksCount)
              : Math.max(0, Number(candidate.bookmarksCount) || 0);

          const authoritativeBookmarked = Boolean(
            srv?.userBookmarked || bookmarkedIds.has(candidate.id)
          );

          const authoritativeSharesCount = Math.max(
            0,
            srv ? Number(srv.sharesCount) || 0 : 0,
            fs ? Number(fs.sharesCount) || 0 : 0,
            Number(candidate.sharesCount) || 0,
            existing ? Number(existing.sharesCount) || 0 : 0
          );

          const authoritativeReposted = Boolean(
            srv?.userReposted || repostIds.has(candidate.id)
          );

          const authoritativeRepostsCount = Math.max(
            authoritativeReposted ? 1 : 0,
            srv ? Number(srv.repostsCount) || 0 : 0,
            fs ? Number(fs.repostsCount) || 0 : 0,
            Number(candidate.repostsCount) || 0,
            existing ? Number(existing.repostsCount) || 0 : 0
          );

          const baseItem: MediaItem = {
            ...(fs || {}),
            ...candidate,
            ...(srv || {}),
            ...(candidate.customAppConfig || fs?.customAppConfig || srv?.customAppConfig
              ? {
                  customAppConfig:
                    srv?.customAppConfig || fs?.customAppConfig || candidate.customAppConfig,
                }
              : {}),
            likes: authoritativeLikes,
            userLiked: authoritativeLiked,
            meedlikes: authoritativeMeedlikes,
            userMeedliked: authoritativeMeedliked,
            dislikes: authoritativeDislikes,
            userDisliked: authoritativeDisliked,
            bookmarksCount: authoritativeBookmarksCount,
            userBookmarked: authoritativeBookmarked,
            userReposted: authoritativeReposted,
            repostsCount: authoritativeRepostsCount,
            sharesCount: authoritativeSharesCount,
            comments: mergedComments,
            commentsCount: authoritativeCommentsCount,
          };

          const hydratedItem =
            activeUser && activeUser.isLoggedIn && activeUser.provider !== 'guest'
              ? applyAccountToPost(baseItem, activeUser)
              : baseItem;
          map.set(candidate.id, hydratedItem);
        });

        const isSameItemContent = (a: MediaItem, b: MediaItem | undefined): boolean =>
          Boolean(
            b &&
              a.id === b.id &&
              a.title === b.title &&
              a.caption === b.caption &&
              a.visibility === b.visibility &&
              a.mediaUrl === b.mediaUrl &&
              a.posterUrl === b.posterUrl &&
              a.likes === b.likes &&
              a.userLiked === b.userLiked &&
              a.meedlikes === b.meedlikes &&
              a.userMeedliked === b.userMeedliked &&
              a.dislikes === b.dislikes &&
              a.userDisliked === b.userDisliked &&
              a.commentsCount === b.commentsCount &&
              (a.comments?.length || 0) === (b.comments?.length || 0) &&
              a.bookmarksCount === b.bookmarksCount &&
              a.userBookmarked === b.userBookmarked &&
              a.userReposted === b.userReposted &&
              a.repostsCount === b.repostsCount &&
              a.sharesCount === b.sharesCount &&
              a.allowComments === b.allowComments &&
              a.allowRemix === b.allowRemix &&
              a.tipTotalEur === b.tipTotalEur &&
              a.moderationStatus === b.moderationStatus &&
              a.updatedAt === b.updatedAt &&
              a.presentationMeta?.slidesCount === b.presentationMeta?.slidesCount &&
              a.author?.name === b.author?.name &&
              a.author?.username === b.author?.username &&
              a.author?.avatar === b.author?.avatar &&
              a.author?.bannerUrl === b.author?.bannerUrl
          );

        // Preserve cleanPrev order & object identity for existing posts; prepend only genuinely new posts
        const newOnlyItems: MediaItem[] = [];
        map.forEach((hydratedItem, id) => {
          if (!prevById.has(id)) {
            newOnlyItems.push(hydratedItem);
          }
        });
        const preservedExistingItems: MediaItem[] = [];
        for (const oldItem of cleanPrev) {
          const updated = map.get(oldItem.id);
          if (!updated) continue;
          preservedExistingItems.push(isSameItemContent(updated, oldItem) ? oldItem : updated);
        }

        const nextArr = [...newOnlyItems, ...preservedExistingItems];
        mergedGlobalList = nextArr;
        if (
          nextArr.length === prev.length &&
          nextArr.every((item, idx) => item === prev[idx])
        ) {
          return prev;
        }
        return nextArr;
      });

      if (activeUser && activeUser.isLoggedIn && activeUser.provider !== 'guest') {
        const remoteOwned = mergedGlobalList.filter((p) => doesPostBelongToAccount(p, activeUser));
        setUserPosts((prevOwned) => {
          const ownedById = new Map<string, MediaItem>();
          remoteOwned.forEach((p) => {
            if (!deletedSet.has(p.id)) ownedById.set(p.id, p);
          });
          prevOwned.forEach((p) => {
            if (p?.id && !deletedSet.has(p.id) && !ownedById.has(p.id) && doesPostBelongToAccount(p, activeUser)) {
              ownedById.set(p.id, p);
            }
          });
          const nextOwned = Array.from(ownedById.values());
          if (
            nextOwned.length === prevOwned.length &&
            nextOwned.every(
              (it, i) =>
                it.id === prevOwned[i]?.id &&
                it.likes === prevOwned[i]?.likes &&
                it.commentsCount === prevOwned[i]?.commentsCount &&
                it.bookmarksCount === prevOwned[i]?.bookmarksCount &&
                it.sharesCount === prevOwned[i]?.sharesCount &&
                it.updatedAt === prevOwned[i]?.updatedAt
            )
          ) {
            return prevOwned;
          }
          storage.saveUserPosts(nextOwned);
          return nextOwned;
        });
      }
      setIsFeedLoading(false);
    };

    const fetchServerPosts = async () => {
      try {
        lastPostsFetchAt = Date.now();
        const isEco = effectiveSaveDataRef.current;
        const activeUser = currentUserRef.current;
        const token = await getFirebaseIdToken();
        const params = new URLSearchParams();
        params.set('fresh', '1');
        if (isEco) {
          params.set('limit', '24');
        }
        if (activeUser?.username && activeUser.provider !== 'guest') {
          params.set('requester', activeUser.username);
        }
        if (activeUser?.firebaseUid) {
          params.set('uid', activeUser.firebaseUid);
        }
        params.set('visitorId', getOrCreateVisitorId());
        const following = storage.getFollowing();
        if (following.length > 0) {
          params.set('following', following.join(','));
        }

        const retryPendingPostUploads = async () => {
          if (!activeUser?.isLoggedIn || activeUser.provider === 'guest') return;
          const pendingIds = storage.getPendingSyncPostIds();
          if (pendingIds.length === 0) return;
          const deletedSet = new Set(storage.getDeletedPostIds());
          const localList = storage.getUserPosts();
          const tokenRetry = await getFirebaseIdToken().catch(() => null);
          for (const pid of pendingIds) {
            if (deletedSet.has(pid)) {
              storage.removePendingSyncPostId(pid);
              continue;
            }
            const localPost = localList.find((p) => p.id === pid);
            if (!localPost) {
              storage.removePendingSyncPostId(pid);
              continue;
            }
            try {
              const r = await fetch('/api/posts', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  ...(tokenRetry ? { Authorization: `Bearer ${tokenRetry}` } : {}),
                  ...(activeUser.firebaseUid ? { 'x-user-uid': activeUser.firebaseUid } : {}),
                  ...(activeUser.username ? { 'x-username': activeUser.username } : {}),
                  'x-visitor-id': getOrCreateVisitorId(),
                },
                body: JSON.stringify(localPost),
              });
              if (r.status === 410) {
                storage.deleteUserPost(pid);
                storage.removePendingSyncPostId(pid);
              } else if (r.ok || (r.status >= 400 && r.status < 500 && r.status !== 429)) {
                storage.removePendingSyncPostId(pid);
              }
            } catch {
              // keep in queue for next retry
            }
          }
        };

        await retryPendingPostUploads();

        const fetchServerApiBounded = async () => {
          const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
          const timer = ctrl ? setTimeout(() => ctrl.abort(), 8000) : null;
          try {
            const r = await fetch(`/api/posts?${params.toString()}`, {
              cache: 'no-store',
              headers: token ? { Authorization: `Bearer ${token}` } : {},
              signal: ctrl?.signal,
            });
            return r.ok ? await r.json() : null;
          } catch {
            return null;
          } finally {
            if (timer) clearTimeout(timer);
          }
        };

        let latestServerRes: any = null;
        let latestFirestorePosts: MediaItem[] = [];

        const serverPromise = fetchServerApiBounded().then((res) => {
          latestServerRes = res;
          if (res) {
            applyMergedFeed(latestServerRes, latestFirestorePosts, isEco, activeUser);
          }
        });
        const firestorePromise = fetchFirestoreBounded(isEco).then((fsList) => {
          latestFirestorePosts = fsList;
          if (fsList.length > 0 || !latestServerRes) {
            applyMergedFeed(latestServerRes, latestFirestorePosts, isEco, activeUser);
          }
        });
        await Promise.all([serverPromise, firestorePromise]);
      } catch (err) {
        console.warn('Could not sync posts:', err);
      } finally {
        if (isMounted) setIsFeedLoading(false);
      }
    };

    fetchServerPostsRef.current = fetchServerPosts;
    fetchServerPosts();
    const syncInterval = setInterval(() => {
      if (effectiveSaveDataRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      fetchServerPosts();
    }, 30000);
    const unsubWsOpen = realtimeClient.on('ws:connected', () => {
      if (Date.now() - lastPostsFetchAt < 10000) return;
      fetchServerPosts();
    });
    const onFocusSync = () => {
      const minCooldown = effectiveSaveDataRef.current ? 45000 : 15000;
      if (Date.now() - lastPostsFetchAt < minCooldown) return;
      fetchServerPosts();
    };
    const onVisibilitySync = () => {
      if (document.visibilityState === 'visible') {
        const minCooldown = effectiveSaveDataRef.current ? 45000 : 15000;
        if (Date.now() - lastPostsFetchAt < minCooldown) return;
        fetchServerPosts();
      }
    };
    window.addEventListener('focus', onFocusSync);
    document.addEventListener('visibilitychange', onVisibilitySync);
    return () => {
      isMounted = false;
      fetchServerPostsRef.current = null;
      clearInterval(syncInterval);
      unsubWsOpen();
      window.removeEventListener('focus', onFocusSync);
      document.removeEventListener('visibilitychange', onVisibilitySync);
    };
  }, [accountScopeKey]);

  // Live WebSocket feed synchronization across devices
  useEffect(() => {
    const unsubUpdate = realtimeClient.on('feed:update', (payload) => {
      const incoming = payload?.post as MediaItem | undefined;
      if (!incoming || !incoming.id || incoming.id.startsWith('seed_') || incoming.id.startsWith('gen_')) return;
      if (storage.getDeletedPostIds().includes(incoming.id)) return;
      const curUser = currentUserRef.current;
      const isAuthorOrOwner =
        isOwnerAccount(curUser) ||
        Boolean(
          curUser?.isLoggedIn &&
            curUser.provider !== 'guest' &&
            ((curUser.firebaseUid && incoming.author?.authorUid === curUser.firebaseUid) ||
              (curUser.username &&
                incoming.author?.username?.toLowerCase() === curUser.username.toLowerCase()))
        );
      const vis = incoming.visibility || 'public';
      const incomingAuthorNorm = normalizeAuthorHandle(incoming.author?.username || '');
      const isAcceptedFriend =
        vis === 'friends' &&
        Boolean(
          incomingAuthorNorm &&
            friendsService
              .getAcceptedFriends()
              .some((f) => normalizeAuthorHandle(f.username) === incomingAuthorNorm)
        );
      const isFollowedCreator =
        vis === 'subscribers' &&
        Boolean(
          incomingAuthorNorm &&
            storage
              .getFollowing()
              .some((u) => normalizeAuthorHandle(u) === incomingAuthorNorm)
        );
      if (vis !== 'public' && !isAuthorOrOwner && !isAcceptedFriend && !isFollowedCreator) {
        return;
      }
      const likedIds = new Set(storage.getLikes());
      const meedlikedIds = new Set(storage.getMeedlikes());
      const dislikedIds = new Set(storage.getDislikes());
      const bookmarkedIds = new Set(storage.getBookmarks());
      const repostIds = new Set(storage.getReposts());
      const baseHydrated: MediaItem = {
        ...incoming,
        likes: Math.max(0, Number(incoming.likes) || 0),
        meedlikes: Math.max(0, Number(incoming.meedlikes) || 0),
        dislikes: Math.max(0, Number(incoming.dislikes) || 0),
        userLiked: likedIds.has(incoming.id),
        userMeedliked: !likedIds.has(incoming.id) && meedlikedIds.has(incoming.id),
        userDisliked: !likedIds.has(incoming.id) && !meedlikedIds.has(incoming.id) && dislikedIds.has(incoming.id),
        userBookmarked: bookmarkedIds.has(incoming.id),
        userReposted: repostIds.has(incoming.id),
        repostsCount: Math.max(repostIds.has(incoming.id) ? 1 : 0, Number(incoming.repostsCount) || 0),
      };
      const hydrated =
        curUser?.isLoggedIn && curUser.provider !== 'guest' && doesPostBelongToAccount(baseHydrated, curUser)
          ? applyAccountToPost(baseHydrated, curUser)
          : baseHydrated;
      setFeedItems((prev) => [hydrated, ...prev.filter((p) => p.id !== hydrated.id)]);
      if (curUser?.isLoggedIn && curUser.provider !== 'guest' && doesPostBelongToAccount(hydrated, curUser)) {
        setUserPosts((prev) => [hydrated, ...prev.filter((p) => p.id !== hydrated.id)]);
      }
      notifyFollowedCreatorPosts([hydrated], true);
    });

    const unsubVisibility = realtimeClient.on('feed:visibility', (payload) => {
      const postId = String(payload?.postId || '').trim();
      const vis = payload?.visibility as MediaItem['visibility'] | undefined;
      const incoming = payload?.post as MediaItem | undefined;
      if (!postId || !vis) return;
      if (storage.getDeletedPostIds().includes(postId)) return;
      const curUser = currentUserRef.current;
      const isAuthorOrOwner =
        isOwnerAccount(curUser) ||
        Boolean(
          curUser?.isLoggedIn &&
            curUser.provider !== 'guest' &&
            ((curUser.firebaseUid && incoming?.author?.authorUid === curUser.firebaseUid) ||
              (curUser.username &&
                incoming?.author?.username?.toLowerCase() === curUser.username.toLowerCase()))
        );
      if (vis !== 'public' && !isAuthorOrOwner) {
        setFeedItems((prev) => prev.filter((p) => p.id !== postId));
      } else if (incoming) {
        const likedIds = new Set(storage.getLikes());
        const meedlikedIds = new Set(storage.getMeedlikes());
        const dislikedIds = new Set(storage.getDislikes());
        const bookmarkedIds = new Set(storage.getBookmarks());
        const repostIds = new Set(storage.getReposts());
        const hydratedIncoming: MediaItem = {
          ...incoming,
          visibility: vis,
          likes: Math.max(0, Number(incoming.likes) || 0),
          meedlikes: Math.max(0, Number(incoming.meedlikes) || 0),
          dislikes: Math.max(0, Number(incoming.dislikes) || 0),
          userLiked: likedIds.has(postId),
          userMeedliked: !likedIds.has(postId) && meedlikedIds.has(postId),
          userDisliked: !likedIds.has(postId) && !meedlikedIds.has(postId) && dislikedIds.has(postId),
          userBookmarked: bookmarkedIds.has(postId),
          userReposted: repostIds.has(postId),
          repostsCount: Math.max(repostIds.has(postId) ? 1 : 0, Number(incoming.repostsCount) || 0),
        };
        setFeedItems((prev) => {
          const exists = prev.some((p) => p.id === postId);
          return exists
            ? prev.map((p) =>
                p.id === postId
                  ? { ...p, ...hydratedIncoming, visibility: vis, tags: incoming.tags || p.tags }
                  : p
              )
            : [hydratedIncoming, ...prev];
        });
      } else if (vis === 'public') {
        void fetchServerPostsRef.current?.();
      }
      setUserPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, visibility: vis, tags: incoming?.tags || p.tags } : p))
      );
    });

    const unsubAdCreated = realtimeClient.on('ad:created', (payload) => {
      const incomingAd = payload?.ad as UserAdCampaign | undefined;
      if (!incomingAd?.id || !incomingAd?.videoUrl) return;
      if (incomingAd.expiresAt && new Date(incomingAd.expiresAt).getTime() <= Date.now()) return;
      setUserAds((prev) => {
        const next = [incomingAd, ...prev.filter((a) => a.id !== incomingAd.id)];
        adStorage.saveAds(next);
        return next;
      });
    });

    const unsubDelete = realtimeClient.on('feed:delete', (payload) => {
      const postId = String(payload?.postId || '').trim();
      if (!postId) return;
      storage.deleteUserPost(postId);
      setFeedItems((prev) => prev.filter((p) => p.id !== postId));
      setUserPosts((prev) => prev.filter((p) => p.id !== postId));
      setRepostedIds(storage.getReposts());
      setFocusedPostId((prev) => (prev === postId ? null : prev));
      setActiveCommentItem((prev) => (prev?.id === postId ? null : prev));
      setActiveShareItem((prev) => (prev?.id === postId ? null : prev));
    });

    const unsubEngagement = realtimeClient.on('post:engagement', (payload) => {
      const postId = String(payload?.postId || '').trim();
      if (!postId) return;
      const patchEngagement = (item: MediaItem): MediaItem => ({
        ...item,
        ...(typeof payload.likes === 'number' ? { likes: Math.max(0, payload.likes) } : {}),
        ...(typeof payload.meedlikes === 'number' ? { meedlikes: Math.max(0, payload.meedlikes) } : {}),
        ...(typeof payload.dislikes === 'number' ? { dislikes: Math.max(0, payload.dislikes) } : {}),
        ...(typeof payload.commentsCount === 'number'
          ? { commentsCount: Math.max(item.comments?.length || 0, payload.commentsCount) }
          : {}),
        ...(typeof payload.bookmarksCount === 'number'
          ? { bookmarksCount: Math.max(0, payload.bookmarksCount) }
          : {}),
        ...(typeof payload.sharesCount === 'number'
          ? { sharesCount: Math.max(Number(item.sharesCount) || 0, payload.sharesCount) }
          : {}),
        ...(typeof payload.repostsCount === 'number'
          ? { repostsCount: Math.max(0, payload.repostsCount) }
          : {}),
        ...(typeof payload.views === 'number'
          ? { views: Math.max(0, payload.views), viewsCount: Math.max(0, payload.views) }
          : {}),
      });
      setFeedItems((prev) => prev.map((p) => (p.id === postId ? patchEngagement(p) : p)));
      setUserPosts((prev) => prev.map((p) => (p.id === postId ? patchEngagement(p) : p)));
      setActiveCommentItem((prev) => (prev && prev.id === postId ? patchEngagement(prev) : prev));
      setActiveShareItem((prev) => (prev && prev.id === postId ? patchEngagement(prev) : prev));
    });

    const unsubComment = realtimeClient.on('post:comment', (payload) => {
      const postId = String(payload?.postId || '').trim();
      const incoming = payload?.comment as CommentItem | undefined;
      if (!postId || !incoming?.id) return;

      const patchComments = (item: MediaItem): MediaItem => {
        const current = Array.isArray(item.comments) ? item.comments : [];
        if (current.some((c) => c.id === incoming.id)) return item;
        const nextComments = [incoming, ...current];
        const nextCount = Math.max(
          nextComments.length,
          typeof payload.commentsCount === 'number' ? payload.commentsCount : item.commentsCount + 1
        );
        return {
          ...item,
          comments: nextComments,
          commentsCount: nextCount,
        };
      };

      setFeedItems((prev) => prev.map((p) => (p.id === postId ? patchComments(p) : p)));
      setUserPosts((prev) => prev.map((p) => (p.id === postId ? patchComments(p) : p)));
      setActiveCommentItem((prev) => (prev && prev.id === postId ? patchComments(prev) : prev));
    });

    const unsubCleared = realtimeClient.on('feed:cleared', () => {
      storage.clearAllPosts();
      setFeedItems([]);
      setUserPosts([]);
    });

    const unsubCommentDeleted = realtimeClient.on('comment:deleted', (payload) => {
      const postId = String(payload?.postId || '').trim();
      const commentId = String(payload?.commentId || '').trim();
      if (!postId || !commentId) return;
      const stripComment = (item: MediaItem): MediaItem => {
        const nextComments = (item.comments || []).filter((c) => c.id !== commentId);
        const nextCount =
          typeof payload?.commentsCount === 'number'
            ? Math.max(0, payload.commentsCount)
            : Math.max(0, nextComments.length);
        return { ...item, comments: nextComments, commentsCount: nextCount };
      };
      setFeedItems((prev) => prev.map((p) => (p.id === postId ? stripComment(p) : p)));
      setUserPosts((prev) => prev.map((p) => (p.id === postId ? stripComment(p) : p)));
      setActiveCommentItem((prev) => (prev && prev.id === postId ? stripComment(prev) : prev));
    });

    const unsubAccountBanned = realtimeClient.on('account:banned', (payload) => {
      const target = String(payload?.username || '').trim().toLowerCase().replace(/^@+/, '');
      if (!target) return;
      setBannedUsernames((prev) => (prev.includes(target) ? prev : [...prev, target]));
      const cleanItem = (p: MediaItem): MediaItem => ({
        ...p,
        comments: (p.comments || []).filter(
          (c) => (c.author?.username || '').trim().toLowerCase().replace(/^@+/, '') !== target
        ),
      });
      setFeedItems((prev) =>
        prev
          .filter((p) => (p.author?.username || '').trim().toLowerCase().replace(/^@+/, '') !== target)
          .map(cleanItem)
      );
      setUserPosts((prev) =>
        prev
          .filter((p) => (p.author?.username || '').trim().toLowerCase().replace(/^@+/, '') !== target)
          .map(cleanItem)
      );
      setActiveCommentItem((prev) => (prev ? cleanItem(prev) : null));
    });

    const unsubAccountUnbanned = realtimeClient.on('account:unbanned', (payload) => {
      const target = String(payload?.username || '').trim().toLowerCase().replace(/^@+/, '');
      if (!target) return;
      setBannedUsernames((prev) => prev.filter((u) => u !== target));
    });

    const unsubStoryCreated = realtimeClient.on('story:created', (payload) => {
      const incoming = payload?.story as StoryItem | undefined;
      if (!incoming?.id) return;
      setStories((prev) => [incoming, ...prev.filter((s) => s.id !== incoming.id)]);
    });

    const unsubStoryDeleted = realtimeClient.on('story:deleted', (payload) => {
      const storyId = String(payload?.storyId || '').trim();
      if (!storyId) return;
      setStories((prev) => prev.filter((s) => s.id !== storyId));
    });

    const unsubQuarantine = realtimeClient.on('feed:quarantine', (payload) => {
      const postId = String(payload?.postId || '').trim();
      if (!postId) return;
      setFeedItems((prev) => prev.filter((p) => p.id !== postId));
      setUserPosts((prev) => prev.filter((p) => p.id !== postId));
      setActiveCommentItem((prev) => (prev?.id === postId ? null : prev));
    });

    const unsubTip = realtimeClient.on('post:tip', (payload) => {
      const postId = String(payload?.postId || '').trim();
      const total = typeof payload?.tipTotalEur === 'number' ? payload.tipTotalEur : undefined;
      if (!postId || total === undefined) return;
      setFeedItems((prev) => prev.map((p) => (p.id === postId ? { ...p, tipTotalEur: total } : p)));
      setUserPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, tipTotalEur: total } : p)));
    });

    return () => {
      unsubUpdate();
      unsubVisibility();
      unsubAdCreated();
      unsubDelete();
      unsubEngagement();
      unsubComment();
      unsubCleared();
      unsubCommentDeleted();
      unsubAccountBanned();
      unsubAccountUnbanned();
      unsubStoryCreated();
      unsubStoryDeleted();
      unsubQuarantine();
      unsubTip();
    };
  }, []);

  const [currentTab, setCurrentTab] = useState<FeedTab>('foryou');
  const [feedFilterMode, setFeedFilterMode] = useState<'foryou' | 'trending' | 'unseen'>('foryou');
  const [seenIdsSnapshot, setSeenIdsSnapshot] = useState<string[]>(() => loadRetentionState().seenPostIds);
  const [rankingSeenIdsSnapshot, setRankingSeenIdsSnapshot] = useState<string[]>(() => loadRetentionState().seenPostIds);
  const [activeTagFilter, setActiveTagFilter] = useState<string | null>(null);
  const [activeSearchQuery, setActiveSearchQuery] = useState<string>('');
  const [focusedPostId, setFocusedPostId] = useState<string | null>(null);
  const [activeSoundFilter, setActiveSoundFilter] = useState<{ label: string; postIds: string[] } | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(() => {
    const muted = storage.getAppSettings().defaultMuted;
    sound.setMuted(muted);
    return muted;
  });

  useEffect(() => {
    const onRetentionUpdated = (e: Event) => {
      const detail = (e as CustomEvent<{ seenPostIds?: string[] }>).detail;
      const nextIds =
        detail && Array.isArray(detail.seenPostIds)
          ? detail.seenPostIds
          : loadRetentionState().seenPostIds;
      setSeenIdsSnapshot(nextIds);
      if (nextIds.length === 0) {
        setRankingSeenIdsSnapshot([]);
      }
    };
    const onSettingsChanged = (e: Event) => {
      const next = (e as CustomEvent<UserAppSettings>).detail || storage.getAppSettings();
      setAppSettings(next);
    };
    window.addEventListener('multiscroll_retention_updated', onRetentionUpdated);
    window.addEventListener('multiscroll_settings_changed', onSettingsChanged);
    return () => {
      window.removeEventListener('multiscroll_retention_updated', onRetentionUpdated);
      window.removeEventListener('multiscroll_settings_changed', onSettingsChanged);
    };
  }, []);

  useEffect(() => {
    const nextSeen = loadRetentionState().seenPostIds;
    setRankingSeenIdsSnapshot((prev) => {
      if (
        prev.length === nextSeen.length &&
        prev.every((id, idx) => id === nextSeen[idx])
      ) {
        return prev;
      }
      return nextSeen;
    });
  }, [accountScopeKey, currentTab, feedFilterMode, personalizationRevision]);

  // Capture growth deep-links (?ref=CODE and ?mp=1234) once on mount
  const appliedGrowthParamsRef = React.useRef<boolean>(false);
  useEffect(() => {
    if (appliedGrowthParamsRef.current) return;
    appliedGrowthParamsRef.current = true;
    try {
      const params = new URLSearchParams(window.location.search);
      const refParam = params.get('ref')?.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      const mpParam = params.get('mp')?.trim().replace(/\D/g, '').slice(0, 4);
      if (refParam && refParam.length >= 3) {
        setPendingReferralCode(refParam);
        try {
          localStorage.setItem('multiscroll_pending_ref', refParam);
        } catch {}
        setGuestToast(
          translateVars(currentLangRef.current, 'appReferralParamDetected', { code: refParam })
        );
      }
      if (mpParam && /^\d{4}$/.test(mpParam)) {
        setInitialMultiplayerCode(mpParam);
        const postParam = params.get('post')?.trim();
        if (!postParam) {
          fetch(`/api/multiplayer/room/${mpParam}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
              if (d?.room?.postId) {
                setCurrentTab('foryou');
                setActiveTagFilter(null);
                setActiveSearchQuery('');
                setFocusedPostId(String(d.room.postId));
              }
            })
            .catch(() => {});
        }
      }
    } catch {
      // ignore URL parsing errors
    }
  }, []);

  // Handle share deep-links (?post=ID or ?creator=USERNAME)
  const appliedDeepLinkRef = React.useRef<boolean>(false);
  useEffect(() => {
    if (appliedDeepLinkRef.current) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const postParam = params.get('post')?.trim();
      const creatorParam = params.get('creator')?.trim();
      if (!postParam && !creatorParam) {
        appliedDeepLinkRef.current = true;
        return;
      }
      if (postParam) {
        appliedDeepLinkRef.current = true;
        setCurrentTab('foryou');
        setActiveTagFilter(null);
        setActiveSearchQuery('');
        setFocusedPostId(postParam);
      } else if (creatorParam) {
        const cleanCreator = creatorParam.replace(/^@+/, '').trim();
        if (!cleanCreator) {
          appliedDeepLinkRef.current = true;
          return;
        }
        const matched = feedItems.find(
          (p) => p.author?.username?.toLowerCase() === cleanCreator.toLowerCase()
        );
        if (matched) {
          appliedDeepLinkRef.current = true;
          setSelectedCreator(matched.author);
          setIsProfileOpen(true);
        } else {
          // Show fallback immediately without locking until feedItems hydrates with matched profile
          setSelectedCreator((prev) =>
            prev?.username?.toLowerCase() === cleanCreator.toLowerCase()
              ? prev
              : { name: cleanCreator, username: cleanCreator, avatar: '' }
          );
          setIsProfileOpen(true);
        }
      }
    } catch {
      // ignore invalid URLSearchParams
    }
  }, [feedItems]);

  // Creation Hub & AI Modals
  const [isCreationHubOpen, setIsCreationHubOpen] = useState<boolean>(false);
  const [isGameCreatorOpen, setIsGameCreatorOpen] = useState<boolean>(false);
  const [isAppCreatorOpen, setIsAppCreatorOpen] = useState<boolean>(false);
  const [isAIFilterOpen, setIsAIFilterOpen] = useState<boolean>(false);
  const [isPowerPointModalOpen, setIsPowerPointModalOpen] = useState<boolean>(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState<boolean>(false);
  const [isPublishVideoOpen, setIsPublishVideoOpen] = useState<boolean>(false);
  const [publishVideoTab, setPublishVideoTab] = useState<'video' | 'gif' | 'game' | 'app' | 'filter'>('video');
  const [isCreateTextPostOpen, setIsCreateTextPostOpen] = useState<boolean>(false);
  const [isLiveStreamOpen, setIsLiveStreamOpen] = useState<boolean>(false);
  const [importType, setImportType] = useState<ImportType>('video');
  const [remixSeed, setRemixSeed] = useState<MediaItem | null>(null);
  const [textReplySeed, setTextReplySeed] = useState<MediaItem | null>(null);
  const [reportedUndoPost, setReportedUndoPost] = useState<{ id: string; title: string } | null>(null);
  const [editPostTarget, setEditPostTarget] = useState<MediaItem | null>(null);
  const [is3dFilterStudioMode, setIs3dFilterStudioMode] = useState<boolean>(false);

  // MultiScroll Algorithm Engine: computes personalized affinity + self-trained ranking + unseen-first discovery
  // Uses rankingSeenIdsSnapshot so the feed list never shuffles mid-scroll every 260ms
  const rankedFeedItems = React.useMemo(() => {
    void personalizationRevision;
    const bannedSet = new Set(bannedUsernames.map((u) => u.trim().toLowerCase().replace(/^@+/, '')));
    const unbanned = feedItems.filter((p) => {
      if (p.moderationStatus === 'quarantined') return false;
      const u = (p.author?.username || '').trim().toLowerCase().replace(/^@+/, '');
      if (u && bannedSet.has(u)) return false;
      return true;
    });
    const seenIds = rankingSeenIdsSnapshot;
    return rankFeedByAlgorithm(unbanned, currentUserRef.current, undefined, currentLang, aiFeedOverrides, seenIds);
  }, [feedItems, bannedUsernames, accountScopeKey, currentLang, personalizationRevision, aiFeedOverrides, rankingSeenIdsSnapshot]);

  // Secondary Tools
  const [isStudioOpen, setIsStudioOpen] = useState<boolean>(false);
  const [isSoundboardOpen, setIsSoundboardOpen] = useState<boolean>(false);
  const [soundboardTargetItem, setSoundboardTargetItem] = useState<MediaItem | null>(null);
  const [isChatFriendsOpen, setIsChatFriendsOpen] = useState<boolean>(false);
  const [isExploreOpen, setIsExploreOpen] = useState<boolean>(false);
  const [isProfileOpen, setIsProfileOpen] = useState<boolean>(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState<boolean>(false);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState<number>(() =>
    notificationService.getUnreadCount()
  );
  const [selectedCreator, setSelectedCreator] = useState<MediaItem['author'] | null>(null);
  const [chatFriendTarget, setChatFriendTarget] = useState<string | undefined>(undefined);
  const [activeCommentItem, setActiveCommentItem] = useState<MediaItem | null>(null);
  const [activeShareItem, setActiveShareItem] = useState<MediaItem | null>(null);
  const [isGlobalPrivacyOpen, setIsGlobalPrivacyOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return /^\/(privacy|confidentialite|legal|mentions-legales)\/?$/i.test(window.location.pathname);
  });

  const isChatFriendsOpenRef = useRef<boolean>(isChatFriendsOpen);
  isChatFriendsOpenRef.current = isChatFriendsOpen;
  const isNotificationsOpenRef = useRef<boolean>(isNotificationsOpen);
  isNotificationsOpenRef.current = isNotificationsOpen;

  useModalSound(isCreationHubOpen);
  useModalSound(isGameCreatorOpen);
  useModalSound(isAppCreatorOpen);
  useModalSound(isAIFilterOpen);
  useModalSound(isPowerPointModalOpen);
  useModalSound(isImportModalOpen);
  useModalSound(isStudioOpen);
  useModalSound(Boolean(activeCommentItem));
  useModalSound(Boolean(activeShareItem));
  useModalSound(isChatFriendsOpen);
  useModalSound(isNotificationsOpen);
  useModalSound(isExploreOpen);
  useModalSound(isProfileOpen);
  useModalSound(isAuthModalOpen);
  useModalSound(isPublishVideoOpen);
  useModalSound(isCreateTextPostOpen);
  useModalSound(isLiveStreamOpen);
  useModalSound(isSubscriptionModalOpen);
  useModalSound(isCreateAdModalOpen);
  useModalSound(isStoryCreatorOpen);
  useModalSound(Boolean(storyViewerUsername));
  useModalSound(isGlobalPrivacyOpen);
  useModalSound(isGrowthRewardsOpen);

  const prevTabAudioRef = useRef<{ tab: FeedTab; mode: 'foryou' | 'trending' | 'unseen' } | null>(null);
  useEffect(() => {
    if (!prevTabAudioRef.current) {
      prevTabAudioRef.current = { tab: currentTab, mode: feedFilterMode };
      return;
    }
    if (prevTabAudioRef.current.tab !== currentTab || prevTabAudioRef.current.mode !== feedFilterMode) {
      prevTabAudioRef.current = { tab: currentTab, mode: feedFilterMode };
      sound.playUiSound('tab');
    }
  }, [currentTab, feedFilterMode]);

  useEffect(() => {
    const handleNotifUpdate = () => {
      setUnreadNotificationsCount(notificationService.getUnreadCount());
    };
    window.addEventListener('multiscroll_notification_added', handleNotifUpdate);
    window.addEventListener('multiscroll_account_updated', handleNotifUpdate);
    return () => {
      window.removeEventListener('multiscroll_notification_added', handleNotifUpdate);
      window.removeEventListener('multiscroll_account_updated', handleNotifUpdate);
    };
  }, []);

  // Isolate per-account client state ONLY on real login / logout / account switch (never reset feedItems mid-session)
  const prevIsolatedScopeRef = useRef<string>(accountScopeKey);
  useEffect(() => {
    const acc = currentUserRef.current;
    const isReal = Boolean(acc?.isLoggedIn && acc?.provider !== 'guest');
    const scopeChanged = prevIsolatedScopeRef.current !== accountScopeKey;
    prevIsolatedScopeRef.current = accountScopeKey;

    if (scopeChanged) {
      setUserPosts(isReal ? storage.getUserPosts() : []);
      setFollowingList(isReal ? storage.getFollowing() : []);
      const initialRetention = loadRetentionState().seenPostIds;
      setSeenIdsSnapshot(initialRetention);
      setRankingSeenIdsSnapshot((prev) =>
        prev.length === initialRetention.length && prev.every((id, i) => id === initialRetention[i])
          ? prev
          : initialRetention
      );
      const loadedSettings = storage.getAppSettings();
      setAppSettings(loadedSettings);
      setManualSaveData(loadedSettings.ecoDataMode);
      setIsMuted(loadedSettings.defaultMuted);
      sound.setMuted(loadedSettings.defaultMuted);
      setFollowSystemDarkMode(Boolean(loadedSettings.followSystemDarkMode));
      setHiddenContentTypes(
        storage
          .getHiddenContentTypes()
          .filter((t): t is ContentVisibilityType => ALL_CONTENT_VISIBILITY_TYPES.includes(t as ContentVisibilityType))
      );
      setUnreadNotificationsCount(notificationService.getUnreadCount());
      setPersonalizationRevision((r) => r + 1);

      const likedSet = new Set(storage.getLikes());
      const meedlikedSet = new Set(storage.getMeedlikes());
      const dislikedSet = new Set(storage.getDislikes());
      const bookmarkedSet = new Set(storage.getBookmarks());
      const nextReposts = isReal ? storage.getReposts() : [];
      setRepostedIds(nextReposts);
      const repostSet = new Set(nextReposts);
      setFeedItems((prev) => {
        let changed = false;
        const nextList: MediaItem[] = [];
        for (const p of prev) {
          const vis = p.visibility || 'public';
          if (vis !== 'public' && !(isReal && doesPostBelongToAccount(p, acc))) {
            changed = true;
            continue;
          }
          const nextLiked = likedSet.has(p.id);
          const nextMeedliked = !nextLiked && meedlikedSet.has(p.id);
          const nextDisliked = !nextLiked && !nextMeedliked && dislikedSet.has(p.id);
          const nextBookmarked = bookmarkedSet.has(p.id);
          const nextReposted = repostSet.has(p.id);
          if (
            Boolean(p.userLiked) !== nextLiked ||
            Boolean(p.userMeedliked) !== nextMeedliked ||
            Boolean(p.userDisliked) !== nextDisliked ||
            Boolean(p.userBookmarked) !== nextBookmarked ||
            Boolean(p.userReposted) !== nextReposted
          ) {
            changed = true;
            nextList.push({
              ...p,
              userLiked: nextLiked,
              userMeedliked: nextMeedliked,
              userDisliked: nextDisliked,
              userBookmarked: nextBookmarked,
              userReposted: nextReposted,
            });
          } else {
            nextList.push(p);
          }
        }
        return changed ? nextList : prev;
      });

      try {
        window.dispatchEvent(new CustomEvent('multiscroll_account_updated'));
      } catch {}
    }

    if (isReal && acc.username) {
      authFetch(`/api/friends?username=${encodeURIComponent(acc.username)}`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!Array.isArray(data?.friends)) return;
          const merged = friendsService.mergeFromServer(data.friends);
          merged
            .filter((f) => f.status === 'pending_incoming')
            .forEach((f) => {
              notificationService.addNotification({
                type: 'friend_request',
                title: 'Nouvelle demande d’ami',
                message: `${f.name || f.username} (@${f.username}) souhaite devenir ami(e) sur MultiScroll.`,
                friendUsername: f.username,
                friendName: f.name,
                friendAvatar: f.avatar,
                actionRequired: true,
                dedupeKey: `fr_${f.username.toLowerCase()}`,
              });
            });
          setUnreadNotificationsCount(notificationService.getUnreadCount());
        })
        .catch(() => {});

      authFetch(`/api/follows?username=${encodeURIComponent(acc.username)}`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!Array.isArray(data?.following)) return;
          const localSet = new Set(
            storage.getFollowing().map((u) => normalizeAuthorHandle(u)).filter(Boolean)
          );
          const mergedSet = new Set(localSet);
          for (const target of data.following) {
            const clean = normalizeAuthorHandle(String(target || ''));
            if (clean) mergedSet.add(clean);
          }
          const mergedList = Array.from(mergedSet);
          storage.saveFollowing(mergedList);
          setFollowingList((prev) =>
            prev.length === mergedList.length && prev.every((u, i) => u === mergedList[i])
              ? prev
              : mergedList
          );
        })
        .catch(() => {});

      authFetch(`/api/notifications?username=${encodeURIComponent(acc.username)}`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!Array.isArray(data?.notifications)) return;
          notificationService.syncFromServer(data.notifications);
          setUnreadNotificationsCount(notificationService.getUnreadCount());
        })
        .catch(() => {});
    }
  }, [accountScopeKey]);

  // Persistent real-time WS listeners for notifications, friend updates & incoming DMs (always active)
  useEffect(() => {
    const syncFriendsSilent = async () => {
      const acc = currentUserRef.current;
      if (!acc?.isLoggedIn || acc.provider === 'guest' || !acc.username) return;
      try {
        const res = await authFetch(`/api/friends?username=${encodeURIComponent(acc.username)}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        if (Array.isArray(data?.friends)) {
          friendsService.mergeFromServer(data.friends);
        }
      } catch {
        // ignore offline friend sync
      }
    };

    const offNotif = realtimeClient.on('notification:new', (data) => {
      const acc = currentUserRef.current;
      if (!acc?.isLoggedIn || acc.provider === 'guest') return;
      if (!data?.title || !data?.message) return;

      const notifType = data.notifType || 'system';
      const dedupeKey =
        notifType === 'friend_request' && data.friendUsername
          ? `fr_${String(data.friendUsername).toLowerCase()}`
          : notifType === 'friend_accepted' && data.friendUsername
          ? `fa_${String(data.friendUsername).toLowerCase()}_${Math.floor(Date.now() / 60000)}`
          : notifType === 'new_video' && data.postId
          ? `new_video_${data.postId}`
          : undefined;

      notificationService.addNotification({
        type: notifType,
        title: String(data.title),
        message: String(data.message),
        friendUsername: data.friendUsername ? String(data.friendUsername) : undefined,
        friendName: data.friendName ? String(data.friendName) : undefined,
        postId: data.postId ? String(data.postId) : undefined,
        actionRequired: Boolean(data.actionRequired ?? notifType === 'friend_request'),
        dedupeKey,
      });
      setUnreadNotificationsCount(notificationService.getUnreadCount());

      if (!isNotificationsOpenRef.current) {
        setGuestToast(`🔔 ${data.title} · ${data.message}`);
      }
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification(String(data.title), { body: String(data.message), icon: '/logo.png' });
        } catch {
          // ignore desktop notification failure
        }
      }
    });

    const offFriends = realtimeClient.on('friends:update', () => {
      syncFriendsSilent();
    });

    const offDm = realtimeClient.on('dm:message', (payload) => {
      const acc = currentUserRef.current;
      if (!acc?.isLoggedIn || acc.provider === 'guest' || !acc.username) return;
      const m = payload?.message;
      if (!m?.text || !m?.senderUsername) return;
      const myHandle = normalizeAuthorHandle(acc.username);
      const senderHandle = normalizeAuthorHandle(String(m.senderUsername));
      if (!senderHandle || senderHandle === myHandle) return;
      if (!isChatFriendsOpenRef.current) {
        sound.playSFX('coin');
        const preview = String(m.text).slice(0, 70);
        const friendMatch = friendsService
          .getFriends()
          .find((f) => normalizeAuthorHandle(f.username) === senderHandle);
        const senderLabel =
          (m.senderName && String(m.senderName).trim()) ||
          friendMatch?.name ||
          `@${senderHandle}`;
        const formattedSender =
          senderLabel.toLowerCase() === senderHandle || senderLabel.startsWith('@')
            ? `@${senderHandle}`
            : `${senderLabel} (@${senderHandle})`;
        setGuestToast(`💬 ${formattedSender} : ${preview}${String(m.text).length > 70 ? '…' : ''}`);
      }
    });

    return () => {
      offNotif();
      offFriends();
      offDm();
    };
  }, [subStorageKey]);

  const handleOpenCreatorProfile = (author: MediaItem['author']) => {
    const rawUsername = String(author?.username || '').trim().replace(/^@+/, '');
    const lowerTarget = rawUsername.toLowerCase();
    const targetUid = String(author?.authorUid || '').trim();
    const isUsableHandle = Boolean(lowerTarget && !PLACEHOLDER_ACCOUNT_HANDLES.has(lowerTarget));

    const matchPostAuthor = (p: MediaItem) => {
      if (targetUid && p.author?.authorUid) return p.author.authorUid === targetUid;
      if (!isUsableHandle) return false;
      const u = p.author?.username?.trim().replace(/^@+/, '').toLowerCase();
      return Boolean(u && u === lowerTarget && (!targetUid || !p.author?.authorUid));
    };

    const matchedAuthor =
      feedItemsRef.current.find(matchPostAuthor)?.author ||
      userPosts.find(matchPostAuthor)?.author;

    const incomingName = String(author?.name || '').trim();
    const hasDistinctIncomingName =
      Boolean(incomingName) && incomingName.toLowerCase() !== lowerTarget && incomingName !== `@${rawUsername}`;
    const resolvedName = hasDistinctIncomingName
      ? incomingName
      : matchedAuthor?.name || incomingName || rawUsername;

    const mergedAuthor: MediaItem['author'] = matchedAuthor
      ? {
          ...matchedAuthor,
          ...author,
          name: resolvedName,
          username: matchedAuthor.username || rawUsername,
          avatar: author.avatar || matchedAuthor.avatar || '',
          bannerUrl: author.bannerUrl || matchedAuthor.bannerUrl,
          bio: author.bio || matchedAuthor.bio,
          signature: author.signature || matchedAuthor.signature,
          signatureStyle: author.signatureStyle || matchedAuthor.signatureStyle,
          signatureAccent: author.signatureAccent || matchedAuthor.signatureAccent,
          authorUid: author.authorUid || matchedAuthor.authorUid,
          authorId: author.authorId || matchedAuthor.authorId,
        }
      : {
          ...author,
          username: rawUsername || author.username,
          name: resolvedName,
        };

    setSelectedCreator(mergedAuthor);
    setIsProfileOpen(true);

    const needsNameResolution =
      !mergedAuthor.name || mergedAuthor.name.trim().toLowerCase() === lowerTarget;
    if (isUsableHandle && (needsNameResolution || !mergedAuthor.avatar || !mergedAuthor.bio || !mergedAuthor.authorUid)) {
      fetch(`/api/users/search?q=${encodeURIComponent(rawUsername)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!Array.isArray(data?.users)) return;
          const exact = data.users.find(
            (u: any) =>
              u &&
              typeof u.username === 'string' &&
              u.username.trim().replace(/^@+/, '').toLowerCase() === lowerTarget &&
              (!targetUid || !u.uid || u.uid === targetUid)
          );
          if (!exact) return;
          setSelectedCreator((prev) => {
            if (!prev || prev.username.trim().replace(/^@+/, '').toLowerCase() !== lowerTarget) {
              return prev;
            }
            return {
              ...prev,
              name: (exact.name && String(exact.name).trim()) || prev.name,
              username: exact.username || prev.username,
              avatar: prev.avatar || exact.avatar || '',
              bannerUrl: prev.bannerUrl || exact.bannerUrl || '',
              bio: prev.bio || exact.bio || '',
              authorUid: prev.authorUid || exact.uid || undefined,
            };
          });
        })
        .catch(() => {});
    }
  };

  const handleOpenChatWithFriend = (username: string) => {
    setChatFriendTarget(username);
    setIsChatFriendsOpen(true);
  };

  // Unlock AudioContext on first user gesture while honoring saved defaultMuted setting
  useEffect(() => {
    sound.setMuted(storage.getAppSettings().defaultMuted);
    const unlockAudio = () => {
      sound.resumeContext();
      window.dispatchEvent(new CustomEvent('multiscroll_user_gesture_unlock'));
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
      window.removeEventListener('wheel', unlockAudio);
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true, passive: true });
    window.addEventListener('keydown', unlockAudio, { once: true, passive: true });
    window.addEventListener('touchstart', unlockAudio, { once: true, passive: true });
    window.addEventListener('wheel', unlockAudio, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
      window.removeEventListener('wheel', unlockAudio);
    };
  }, []);

  // Sync mute state with sound engine
  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    sound.setMuted(nextMuted);
    if (!nextMuted) {
      sound.resumeContext();
      sound.playLikeSound();
    }
  };

  // Keyboard shortcut 'm' for mute
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase() || '';
      if (['input', 'textarea', 'select'].includes(tag) || target?.isContentEditable) {
        return;
      }
      if (e.key === 'm' || e.key === 'M') {
        handleToggleMute();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isMuted]);

  // Toggle Follow creator (Google account required) + server follow graph persistence
  const handleToggleFollow = (targetUsername: string) => {
    if (isGuest) {
      requireGoogleAuth(translate(currentLang, 'appAuthFollowReq'));
      return;
    }
    const cleanTarget = targetUsername.trim();
    if (!cleanTarget) return;
    sound.playSFX('coin');
    const isNowFollowing = storage.toggleFollow(cleanTarget);
    setFollowingList(storage.getFollowing());
    if (currentUser.firebaseUid) {
      syncFollowToFirestore(currentUser.firebaseUid, cleanTarget, isNowFollowing).catch((err) =>
        console.warn('Firestore follow sync error:', err)
      );
    }
    if (currentUser.username) {
      getFirebaseIdToken()
        .catch(() => null)
        .then((token) =>
          fetch('/api/follows/toggle', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
              username: currentUser.username,
              name: currentUser.name,
              targetUsername: cleanTarget,
              following: isNowFollowing,
            }),
          })
        )
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (Array.isArray(data?.followingList)) {
            storage.saveFollowing(data.followingList);
            setFollowingList(data.followingList);
          }
        })
        .catch(() => {});
    }
  };

  // Toggle Like with real per-user server & Firestore persistence (mutually exclusive with Meedlike & Dislike)
  const handleToggleLike = async (id: string) => {
    if (isGuest) {
      requireGoogleAuth(translate(currentLang, 'appAuthLikeReq'));
      return;
    }
    sound.playLikeSound();
    let optimisticLikes = 0;
    setFeedItems((prev) => {
      const updated = prev.map((item) => {
        if (item.id === id) {
          const nextLiked = !item.userLiked;
          storage.recordInterestSignal(item, nextLiked ? 'like' : 'unlike');
          optimisticLikes = Math.max(0, (Number(item.likes) || 0) + (nextLiked ? 1 : -1));
          const clearedMeedliked = nextLiked ? false : Boolean(item.userMeedliked);
          const clearedDisliked = nextLiked ? false : Boolean(item.userDisliked);
          const nextMeedlikes =
            nextLiked && item.userMeedliked
              ? Math.max(0, (Number(item.meedlikes) || 0) - 1)
              : Math.max(0, Number(item.meedlikes) || 0);
          const nextDislikes =
            nextLiked && item.userDisliked
              ? Math.max(0, (Number(item.dislikes) || 0) - 1)
              : Math.max(0, Number(item.dislikes) || 0);
          return {
            ...item,
            userLiked: nextLiked,
            likes: optimisticLikes,
            userMeedliked: clearedMeedliked,
            meedlikes: nextMeedlikes,
            userDisliked: clearedDisliked,
            dislikes: nextDislikes,
          };
        }
        return item;
      });
      storage.saveLikes(updated.filter((i) => i.userLiked).map((i) => i.id));
      storage.saveMeedlikes(updated.filter((i) => i.userMeedliked).map((i) => i.id));
      storage.saveDislikes(updated.filter((i) => i.userDisliked).map((i) => i.id));
      return updated;
    });

    try {
      const token = await getFirebaseIdToken();
      const res = await fetch(`/api/posts/${encodeURIComponent(id)}/like`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ username: currentUser.username }),
      });
      if (res.ok) {
        const data = await res.json();
        const serverLikes = Math.max(0, Number(data?.likes) || 0);
        const serverLiked = Boolean(data?.userLiked);
        const serverMeedlikes = Math.max(0, Number(data?.meedlikes) || 0);
        const serverMeedliked = Boolean(data?.userMeedliked);
        const serverDislikes = Math.max(0, Number(data?.dislikes) || 0);
        const serverDisliked = Boolean(data?.userDisliked);
        setFeedItems((prev) => {
          const next = prev.map((item) =>
            item.id === id
              ? {
                  ...item,
                  likes: serverLikes,
                  userLiked: serverLiked,
                  meedlikes: serverMeedlikes,
                  userMeedliked: serverMeedliked,
                  dislikes: serverDislikes,
                  userDisliked: serverDisliked,
                }
              : item
          );
          storage.saveLikes(next.filter((i) => i.userLiked).map((i) => i.id));
          storage.saveMeedlikes(next.filter((i) => i.userMeedliked).map((i) => i.id));
          storage.saveDislikes(next.filter((i) => i.userDisliked).map((i) => i.id));
          return next;
        });
        updatePostEngagementInFirestore(id, { likes: serverLikes }).catch(() => {});
        return;
      }
    } catch {
      // fallback to optimistic Firestore count update
    }
    updatePostEngagementInFirestore(id, { likes: optimisticLikes }).catch(() => {});
  };

  // Toggle Meedlike (between Like & Dislike, mutually exclusive with Like & Dislike)
  const handleToggleMeedlike = async (id: string) => {
    if (isGuest) {
      requireGoogleAuth(translate(currentLang, 'appAuthLikeReq'));
      return;
    }
    sound.playUiSound('toggle');
    let likesAdjusted = false;
    let optimisticLikes = 0;
    setFeedItems((prev) => {
      const updated = prev.map((item) => {
        if (item.id === id) {
          const nextMeedliked = !item.userMeedliked;
          storage.recordInterestSignal(item, nextMeedliked ? 'meedlike' : 'unmeedlike');
          const nextMeedlikes = Math.max(0, (Number(item.meedlikes) || 0) + (nextMeedliked ? 1 : -1));
          const wasLiked = Boolean(item.userLiked);
          const wasDisliked = Boolean(item.userDisliked);
          if (nextMeedliked && wasLiked) {
            likesAdjusted = true;
            optimisticLikes = Math.max(0, (Number(item.likes) || 0) - 1);
          } else {
            optimisticLikes = Math.max(0, Number(item.likes) || 0);
          }
          const nextDislikes =
            nextMeedliked && wasDisliked
              ? Math.max(0, (Number(item.dislikes) || 0) - 1)
              : Math.max(0, Number(item.dislikes) || 0);
          return {
            ...item,
            userMeedliked: nextMeedliked,
            meedlikes: nextMeedlikes,
            userLiked: nextMeedliked ? false : wasLiked,
            likes: optimisticLikes,
            userDisliked: nextMeedliked ? false : wasDisliked,
            dislikes: nextDislikes,
          };
        }
        return item;
      });
      storage.saveLikes(updated.filter((i) => i.userLiked).map((i) => i.id));
      storage.saveMeedlikes(updated.filter((i) => i.userMeedliked).map((i) => i.id));
      storage.saveDislikes(updated.filter((i) => i.userDisliked).map((i) => i.id));
      return updated;
    });

    try {
      const token = await getFirebaseIdToken();
      const res = await fetch(`/api/posts/${encodeURIComponent(id)}/meedlike`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ username: currentUser.username }),
      });
      if (res.ok) {
        const data = await res.json();
        const serverLikes = Math.max(0, Number(data?.likes) || 0);
        const serverLiked = Boolean(data?.userLiked);
        const serverMeedlikes = Math.max(0, Number(data?.meedlikes) || 0);
        const serverMeedliked = Boolean(data?.userMeedliked);
        const serverDislikes = Math.max(0, Number(data?.dislikes) || 0);
        const serverDisliked = Boolean(data?.userDisliked);
        setFeedItems((prev) => {
          const next = prev.map((item) =>
            item.id === id
              ? {
                  ...item,
                  likes: serverLikes,
                  userLiked: serverLiked,
                  meedlikes: serverMeedlikes,
                  userMeedliked: serverMeedliked,
                  dislikes: serverDislikes,
                  userDisliked: serverDisliked,
                }
              : item
          );
          storage.saveLikes(next.filter((i) => i.userLiked).map((i) => i.id));
          storage.saveMeedlikes(next.filter((i) => i.userMeedliked).map((i) => i.id));
          storage.saveDislikes(next.filter((i) => i.userDisliked).map((i) => i.id));
          return next;
        });
        if (likesAdjusted) {
          updatePostEngagementInFirestore(id, { likes: serverLikes }).catch(() => {});
        }
        return;
      }
    } catch {
      // fallback to local persisted state
    }
    if (likesAdjusted) {
      updatePostEngagementInFirestore(id, { likes: optimisticLikes }).catch(() => {});
    }
  };

  // Toggle Dislike (mutually exclusive with Like & Meedlike)
  const handleToggleDislike = async (id: string) => {
    if (isGuest) {
      requireGoogleAuth(translate(currentLang, 'appAuthLikeReq'));
      return;
    }
    sound.playUiSound('toggle');
    let likesAdjusted = false;
    let optimisticLikes = 0;
    setFeedItems((prev) => {
      const updated = prev.map((item) => {
        if (item.id === id) {
          const nextDisliked = !item.userDisliked;
          storage.recordInterestSignal(item, nextDisliked ? 'dislike' : 'undislike');
          const nextDislikes = Math.max(0, (Number(item.dislikes) || 0) + (nextDisliked ? 1 : -1));
          const wasLiked = Boolean(item.userLiked);
          const wasMeedliked = Boolean(item.userMeedliked);
          if (nextDisliked && wasLiked) {
            likesAdjusted = true;
            optimisticLikes = Math.max(0, (Number(item.likes) || 0) - 1);
          } else {
            optimisticLikes = Math.max(0, Number(item.likes) || 0);
          }
          const nextMeedlikes =
            nextDisliked && wasMeedliked
              ? Math.max(0, (Number(item.meedlikes) || 0) - 1)
              : Math.max(0, Number(item.meedlikes) || 0);
          return {
            ...item,
            userDisliked: nextDisliked,
            dislikes: nextDislikes,
            userLiked: nextDisliked ? false : wasLiked,
            likes: optimisticLikes,
            userMeedliked: nextDisliked ? false : wasMeedliked,
            meedlikes: nextMeedlikes,
          };
        }
        return item;
      });
      storage.saveLikes(updated.filter((i) => i.userLiked).map((i) => i.id));
      storage.saveMeedlikes(updated.filter((i) => i.userMeedliked).map((i) => i.id));
      storage.saveDislikes(updated.filter((i) => i.userDisliked).map((i) => i.id));
      return updated;
    });

    try {
      const token = await getFirebaseIdToken();
      const res = await fetch(`/api/posts/${encodeURIComponent(id)}/dislike`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ username: currentUser.username }),
      });
      if (res.ok) {
        const data = await res.json();
        const serverLikes = Math.max(0, Number(data?.likes) || 0);
        const serverLiked = Boolean(data?.userLiked);
        const serverMeedlikes = Math.max(0, Number(data?.meedlikes) || 0);
        const serverMeedliked = Boolean(data?.userMeedliked);
        const serverDislikes = Math.max(0, Number(data?.dislikes) || 0);
        const serverDisliked = Boolean(data?.userDisliked);
        setFeedItems((prev) => {
          const next = prev.map((item) =>
            item.id === id
              ? {
                  ...item,
                  likes: serverLikes,
                  userLiked: serverLiked,
                  meedlikes: serverMeedlikes,
                  userMeedliked: serverMeedliked,
                  dislikes: serverDislikes,
                  userDisliked: serverDisliked,
                }
              : item
          );
          storage.saveLikes(next.filter((i) => i.userLiked).map((i) => i.id));
          storage.saveMeedlikes(next.filter((i) => i.userMeedliked).map((i) => i.id));
          storage.saveDislikes(next.filter((i) => i.userDisliked).map((i) => i.id));
          return next;
        });
        if (likesAdjusted) {
          updatePostEngagementInFirestore(id, { likes: serverLikes }).catch(() => {});
        }
        return;
      }
    } catch {
      // fallback to local persisted state
    }
    if (likesAdjusted) {
      updatePostEngagementInFirestore(id, { likes: optimisticLikes }).catch(() => {});
    }
  };

  // Toggle Bookmark with sound, Express + Firestore + localStorage persistence & Explorer sync
  const handleToggleBookmark = async (id: string) => {
    sound.playSFX('coin');
    let nextBookmarksCount = 0;
    let nextBookmarkedState = false;

    const currentSavedSet = new Set(storage.getBookmarks());
    const targetInFeed = feedItems.find((i) => i.id === id) || userPosts.find((i) => i.id === id);
    const wasBookmarked = Boolean(targetInFeed?.userBookmarked ?? currentSavedSet.has(id));
    nextBookmarkedState = !wasBookmarked;
    nextBookmarksCount = Math.max(0, (targetInFeed?.bookmarksCount || 0) + (nextBookmarkedState ? 1 : -1));

    if (nextBookmarkedState) {
      currentSavedSet.add(id);
      setGuestToast(translate(currentLang, 'appSavedFavToast'));
      if (appSettings.offlineFavoritesEnabled && targetInFeed && isVideoFavoriteItem(targetInFeed)) {
        void offlineFavoritesDb.cacheFavoriteItem(targetInFeed, accountScopeKey);
      }
    } else {
      currentSavedSet.delete(id);
      setGuestToast(translate(currentLang, 'appRemovedFavToast'));
      void offlineFavoritesDb.removeFavoriteItem(id, accountScopeKey);
    }
    storage.saveBookmarks(Array.from(currentSavedSet));

    setFeedItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        storage.recordInterestSignal(item, nextBookmarkedState ? 'bookmark' : 'unbookmark');
        return {
          ...item,
          userBookmarked: nextBookmarkedState,
          bookmarksCount: nextBookmarksCount,
        };
      })
    );
    setUserPosts((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              userBookmarked: nextBookmarkedState,
              bookmarksCount: nextBookmarksCount,
            }
          : item
      )
    );

    try {
      const token = await getFirebaseIdToken().catch(() => null);
      const visitorId = getOrCreateVisitorId();
      const res = await fetch(`/api/posts/${encodeURIComponent(id)}/bookmark`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'x-visitor-id': visitorId,
        },
        body: JSON.stringify({
          username: currentUser.provider !== 'guest' ? currentUser.username : '',
          visitorId,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const serverCount = Math.max(0, Number(data?.bookmarksCount) || 0);
        const serverBookmarked = Boolean(data?.userBookmarked);
        const syncedSet = new Set(storage.getBookmarks());
        if (serverBookmarked) syncedSet.add(id);
        else syncedSet.delete(id);
        storage.saveBookmarks(Array.from(syncedSet));

        if (serverBookmarked && appSettings.offlineFavoritesEnabled && targetInFeed && isVideoFavoriteItem(targetInFeed)) {
          void offlineFavoritesDb.cacheFavoriteItem(targetInFeed, accountScopeKey);
        } else if (!serverBookmarked) {
          void offlineFavoritesDb.removeFavoriteItem(id, accountScopeKey);
        }

        setFeedItems((prev) =>
          prev.map((item) =>
            item.id === id
              ? { ...item, bookmarksCount: serverCount, userBookmarked: serverBookmarked }
              : item
          )
        );
        setUserPosts((prev) =>
          prev.map((item) =>
            item.id === id
              ? { ...item, bookmarksCount: serverCount, userBookmarked: serverBookmarked }
              : item
          )
        );
        setActiveCommentItem((prev) =>
          prev && prev.id === id
            ? { ...prev, bookmarksCount: serverCount, userBookmarked: serverBookmarked }
            : prev
        );
        setActiveShareItem((prev) =>
          prev && prev.id === id
            ? { ...prev, bookmarksCount: serverCount, userBookmarked: serverBookmarked }
            : prev
        );
        if (!isGuest) {
          updatePostEngagementInFirestore(id, { bookmarksCount: serverCount }).catch(() => {});
        }
        return;
      }
    } catch {
      // keep optimistic local state
    }

    if (!isGuest) {
      updatePostEngagementInFirestore(id, { bookmarksCount: nextBookmarksCount }).catch(() => {});
    }
  };

  // Increment Share counter immediately on every share action + persist on Express & Firestore
  const handleRecordShare = async (id: string) => {
    let optimisticShares = 1;
    setFeedItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        storage.recordInterestSignal(item, 'share');
        optimisticShares = Math.max(0, Number(item.sharesCount) || 0) + 1;
        return { ...item, sharesCount: optimisticShares };
      })
    );
    setUserPosts((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextShares = Math.max(optimisticShares, (Number(item.sharesCount) || 0) + 1);
        const updated = { ...item, sharesCount: nextShares };
        if (item.isUserUploaded) storage.saveUserPost(updated);
        return updated;
      })
    );
    setActiveShareItem((prev) =>
      prev && prev.id === id
        ? { ...prev, sharesCount: Math.max(optimisticShares, (Number(prev.sharesCount) || 0) + 1) }
        : prev
    );

    try {
      const token = await getFirebaseIdToken().catch(() => null);
      const res = await fetch(`/api/posts/${encodeURIComponent(id)}/share`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (res.ok) {
        const data = await res.json();
        const serverShares = Math.max(optimisticShares, Number(data?.sharesCount) || 0);
        setFeedItems((prev) =>
          prev.map((item) => (item.id === id ? { ...item, sharesCount: serverShares } : item))
        );
        setUserPosts((prev) =>
          prev.map((item) => (item.id === id ? { ...item, sharesCount: serverShares } : item))
        );
        setActiveShareItem((prev) =>
          prev && prev.id === id ? { ...prev, sharesCount: serverShares } : prev
        );
        if (!isGuest) {
          updatePostEngagementInFirestore(id, { sharesCount: serverShares }).catch(() => {});
        }
        return;
      }
    } catch {
      // keep optimistic share increment
    }

    if (!isGuest) {
      updatePostEngagementInFirestore(id, { sharesCount: optimisticShares }).catch(() => {});
    }
  };

  const handleToggleRepost = async (item: MediaItem) => {
    if (!item?.id) return;
    if (isGuest) {
      requireGoogleAuth(translate(currentLang, 'appAuthFollowReq'));
      return;
    }
    const { reposted, ids } = storage.toggleRepost(item);
    setRepostedIds(ids);
    setFeedItems((prev) =>
      prev.map((p) =>
        p.id === item.id
          ? {
              ...p,
              userReposted: reposted,
              repostsCount: Math.max(0, (Number(p.repostsCount) || 0) + (reposted ? 1 : -1)),
            }
          : p
      )
    );
    setUserPosts((prev) =>
      prev.map((p) =>
        p.id === item.id
          ? {
              ...p,
              userReposted: reposted,
              repostsCount: Math.max(0, (Number(p.repostsCount) || 0) + (reposted ? 1 : -1)),
            }
          : p
      )
    );
    setActiveShareItem((prev) =>
      prev && prev.id === item.id ? { ...prev, userReposted: reposted } : prev
    );
    if (reposted) {
      setGuestToast(translate(currentLang, 'repostAddedToast'));
    } else {
      setGuestToast(translate(currentLang, 'repostRemovedToast'));
    }

    try {
      const token = await getFirebaseIdToken().catch(() => null);
      const res = await fetch(`/api/posts/${encodeURIComponent(item.id)}/repost`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          username: currentUser.username,
          name: currentUser.name,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const srvCount = Math.max(0, Number(data?.repostsCount) || 0);
        const srvReposted = Boolean(data?.userReposted);
        setFeedItems((prev) =>
          prev.map((p) =>
            p.id === item.id ? { ...p, repostsCount: srvCount, userReposted: srvReposted } : p
          )
        );
        setUserPosts((prev) =>
          prev.map((p) =>
            p.id === item.id ? { ...p, repostsCount: srvCount, userReposted: srvReposted } : p
          )
        );
      }
    } catch {
      // keep optimistic state offline
    }
  };

  // 1-Tap Remix / Répondre launcher from any Feed card
  const handleRemixPost = (item: MediaItem) => {
    if (!item?.id) return;
    if (isGuest) {
      requireGoogleAuth(translate(currentLang, 'appAuthRemixReq'));
      return;
    }
    const isGameItem =
      item.type === 'playable_game' || (item.category === 'games' && Boolean(item.customGameConfig)) || Boolean(item.customGameConfig);
    const isAppItem =
      item.type === 'playable_app' || (item.category === 'apps' && Boolean(item.customAppConfig)) || Boolean(item.customAppConfig);
    const isFilterItem = Boolean(item.customFilterConfig) || item.category === 'camera';

    setEditPostTarget(null);
    if (isGameItem) {
      setRemixSeed(item);
      setIsGameCreatorOpen(true);
    } else if (isAppItem) {
      setRemixSeed(item);
      setIsAppCreatorOpen(true);
    } else if (isFilterItem) {
      setRemixSeed(item);
      setIs3dFilterStudioMode(Boolean(item.customFilterConfig?.threeDFilter?.enabled));
      setIsAIFilterOpen(true);
    } else {
      setTextReplySeed(item);
      setIsCreateTextPostOpen(true);
    }
  };

  // Instant Hide-on-Report handler with Undo recovery
  const handleReportAndHidePost = (item: MediaItem, _reason: string) => {
    if (!item?.id) return;
    safetyControls.hidePost(item.id);
    setReportedUndoPost({ id: item.id, title: item.title });
    setGuestToast(translate(currentLang, 'fiReportHiddenToast'));
    window.setTimeout(() => {
      setReportedUndoPost((prev) => (prev?.id === item.id ? null : prev));
    }, 6000);
  };

  // Open comments drawer & hydrate all public comments from Express + Firestore
  const handleOpenComments = async (item: MediaItem) => {
    setActiveCommentItem(item);
    try {
      const [srvComments, fsComments] = await Promise.all([
        fetch(`/api/posts/${encodeURIComponent(item.id)}/comments`)
          .then((r) => (r.ok ? r.json() : { comments: [] }))
          .then((d) => (Array.isArray(d?.comments) ? (d.comments as CommentItem[]) : []))
          .catch(() => [] as CommentItem[]),
        fetchCommentsFromFirestore(item.id).catch(() => [] as CommentItem[]),
      ]);
      const seen = new Set<string>();
      const merged: CommentItem[] = [];
      [...srvComments, ...fsComments, ...(Array.isArray(item.comments) ? item.comments : [])].forEach((c) => {
        if (!c || !c.id || seen.has(c.id)) return;
        seen.add(c.id);
        merged.push(c);
      });
      const nextCount = Math.max(merged.length, Number(item.commentsCount) || 0);
      setFeedItems((prev) =>
        prev.map((p) => (p.id === item.id ? { ...p, comments: merged, commentsCount: nextCount } : p))
      );
      setUserPosts((prev) =>
        prev.map((p) => (p.id === item.id ? { ...p, comments: merged, commentsCount: nextCount } : p))
      );
      setActiveCommentItem((prev) =>
        prev && prev.id === item.id ? { ...prev, comments: merged, commentsCount: nextCount } : prev
      );
    } catch {
      // retain already loaded comments
    }
  };

  // Add Comment (text + optional image/GIF) with word-masking AI moderation (never drops safe text) + server & Firestore sync
  const handleAddComment = async (itemId: string, comment: CommentItem) => {
    if (isGuest) {
      requireGoogleAuth(translate(currentLang, 'appAuthCommentReq'));
      return;
    }

    const targetItem =
      feedItems.find((p) => p.id === itemId) ||
      userPosts.find((p) => p.id === itemId) ||
      (activeCommentItem?.id === itemId ? activeCommentItem : undefined);
    if (targetItem?.allowComments === false) {
      sound.playSFX('laser');
      setGuestToast(translate(currentLang, 'commentsDisabledNotice'));
      return;
    }

    const sanCheck = sanitizeInappropriateWords(comment.text || '');
    if (sanCheck.blockedDangerous) {
      setGuestToast(sanCheck.reason || translate(currentLang, 'appCommentBlockedSafety'));
      return;
    }

    if (comment.mediaUrl) {
      const mediaCheck = validateMediaAttachment(
        comment.mediaUrl,
        comment.mediaType === 'gif' ? 'image/gif' : 'image/png'
      );
      if (!mediaCheck.valid) {
        setGuestToast(mediaCheck.error || translate(currentLang, 'appCommentInvalidMedia'));
        return;
      }
    }

    let workingComment: CommentItem = {
      ...comment,
      text: sanCheck.sanitized.trim(),
    };
    if (sanCheck.hadChanges) {
      setGuestToast(translate(currentLang, 'appCommentWordMasked'));
    }

    const applyCommentToState = (targetComment: CommentItem, forcedCount?: number) => {
      let nextCount = 1;
      setFeedItems((prev) =>
        prev.map((item) => {
          if (item.id === itemId) {
            storage.recordInterestSignal(item, 'comment');
            const alreadyHad = item.comments.some((c) => c.id === targetComment.id);
            const nextComments = [targetComment, ...item.comments.filter((c) => c.id !== targetComment.id)];
            nextCount = Math.max(
              nextComments.length,
              (Number(item.commentsCount) || 0) + (alreadyHad ? 0 : 1),
              typeof forcedCount === 'number' ? forcedCount : 0
            );
            const updatedItem: MediaItem = {
              ...item,
              commentsCount: nextCount,
              comments: nextComments,
            };
            if (item.isUserUploaded) {
              storage.saveUserPost(updatedItem);
            }
            return updatedItem;
          }
          return item;
        })
      );
      setUserPosts((prev) =>
        prev.map((item) => {
          if (item.id === itemId) {
            const alreadyHad = item.comments.some((c) => c.id === targetComment.id);
            const nextComments = [targetComment, ...item.comments.filter((c) => c.id !== targetComment.id)];
            const updatedItem: MediaItem = {
              ...item,
              commentsCount: Math.max(
                nextComments.length,
                (Number(item.commentsCount) || 0) + (alreadyHad ? 0 : 1),
                typeof forcedCount === 'number' ? forcedCount : 0
              ),
              comments: nextComments,
            };
            storage.saveUserPost(updatedItem);
            return updatedItem;
          }
          return item;
        })
      );
      if (activeCommentItem && activeCommentItem.id === itemId) {
        setActiveCommentItem((prev) => {
          if (!prev) return null;
          const alreadyHad = prev.comments.some((c) => c.id === targetComment.id);
          const nextComments = [targetComment, ...prev.comments.filter((c) => c.id !== targetComment.id)];
          return {
            ...prev,
            commentsCount: Math.max(
              nextComments.length,
              (Number(prev.commentsCount) || 0) + (alreadyHad ? 0 : 1),
              typeof forcedCount === 'number' ? forcedCount : 0
            ),
            comments: nextComments,
          };
        });
      }
      return nextCount;
    };

    const removeCommentFromState = (commentId: string) => {
      setFeedItems((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? {
                ...item,
                comments: item.comments.filter((c) => c.id !== commentId),
                commentsCount: Math.max(0, (Number(item.commentsCount) || 1) - 1),
              }
            : item
        )
      );
      setActiveCommentItem((prev) =>
        prev && prev.id === itemId
          ? {
              ...prev,
              comments: prev.comments.filter((c) => c.id !== commentId),
              commentsCount: Math.max(0, (Number(prev.commentsCount) || 1) - 1),
            }
          : prev
      );
    };

    let nextCommentsCount = applyCommentToState(workingComment);

    try {
      const token = await getFirebaseIdToken();
      const resp = await fetch(`/api/posts/${encodeURIComponent(itemId)}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(currentUser.firebaseUid ? { 'x-user-uid': currentUser.firebaseUid } : {}),
          ...(currentUser.username ? { 'x-username': currentUser.username } : {}),
          'x-visitor-id': getOrCreateVisitorId(),
        },
        body: JSON.stringify({ comment: workingComment }),
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok && (data?.moderationBlocked || data?.accountBanned)) {
        removeCommentFromState(workingComment.id);
        setGuestToast(data.error || translate(currentLang, 'appCommentBlockedMod'));
        return;
      }
      if (resp.ok && data?.comment) {
        workingComment = data.comment;
        const srvCount = typeof data.commentsCount === 'number' ? data.commentsCount : undefined;
        nextCommentsCount = Math.max(
          applyCommentToState(workingComment, srvCount),
          srvCount || 0
        );
        if (data.moderationNotice) {
          setGuestToast(data.moderationNotice);
        }
      }
    } catch {
      // resilient local & Firestore fallback
    }

    addCommentToFirestore(itemId, workingComment).catch(() => {});
    updatePostEngagementInFirestore(itemId, { commentsCount: nextCommentsCount }).catch(() => {});
  };

  // Delete a specific post (Author or Owner Admin) across local cache, Express & Firestore
  const handleDeletePost = async (postId: string) => {
    if (!postId) return;
    const removedFeedItem = feedItemsRef.current.find((p) => p.id === postId) || null;
    const removedOwnedItem = userPosts.find((p) => p.id === postId) || null;
    storage.deleteUserPost(postId);
    setFeedItems((prev) => prev.filter((p) => p.id !== postId));
    setUserPosts((prev) => prev.filter((p) => p.id !== postId));
    setRepostedIds(storage.getReposts());
    setFocusedPostId((prev) => (prev === postId ? null : prev));
    setActiveCommentItem((prev) => (prev?.id === postId ? null : prev));
    setActiveShareItem((prev) => (prev?.id === postId ? null : prev));

    void deletePostFromFirestore(postId).catch(() => false);
    try {
      const token = await getFirebaseIdToken();
      const params = new URLSearchParams();
      if (currentUser.username) params.set('username', currentUser.username);
      if (currentUser.firebaseUid) params.set('uid', currentUser.firebaseUid);
      if (currentUser.id) params.set('accountId', currentUser.id);
      const resp = await fetch(
        `/api/posts/${encodeURIComponent(postId)}?${params.toString()}`,
        {
          method: 'DELETE',
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(currentUser.firebaseUid ? { 'x-user-uid': currentUser.firebaseUid } : {}),
            ...(currentUser.id ? { 'x-account-id': currentUser.id } : {}),
            ...(currentUser.username ? { 'x-username': currentUser.username } : {}),
          },
        }
      );
      if (resp.status === 403) {
        storage.removeDeletedPostId(postId);
        if (removedFeedItem) {
          setFeedItems((prev) => (prev.some((p) => p.id === postId) ? prev : [removedFeedItem, ...prev]));
        }
        if (removedOwnedItem) {
          setUserPosts((prev) => {
            const restored = prev.some((p) => p.id === postId) ? prev : [removedOwnedItem, ...prev];
            storage.saveUserPosts(restored);
            return restored;
          });
        }
        const errBody = await resp.json().catch(() => null);
        sound.playSFX('laser');
        setGuestToast(errBody?.error || translate(currentLang, 'appPostDeletedLocalToast'));
        return;
      }
      sound.playUiSound('modalClose');
      setGuestToast(translate(currentLang, 'appPostDeletedToast'));
    } catch {
      setGuestToast(translate(currentLang, 'appPostDeletedLocalToast'));
    }
  };

  // Visibility checkboxes for "Pour toi" (min 1 visible required; clicking hidden item re-enables it)
  const handleToggleHiddenContentType = (
    type: ContentVisibilityType
  ): { blocked?: boolean; reason?: string } => {
    const isCurrentlyHidden = hiddenContentTypes.includes(type);
    if (!isCurrentlyHidden && hiddenContentTypes.length >= ALL_CONTENT_VISIBILITY_TYPES.length - 1) {
      return {
        blocked: true,
        reason: translate(currentLang, 'appMinOneCategoryErr'),
      };
    }
    const next = isCurrentlyHidden
      ? hiddenContentTypes.filter((t) => t !== type)
      : [...hiddenContentTypes, type];
    const saved = storage
      .saveHiddenContentTypes(next, ALL_CONTENT_VISIBILITY_TYPES.length - 1)
      .filter((t): t is ContentVisibilityType => ALL_CONTENT_VISIBILITY_TYPES.includes(t as ContentVisibilityType));
    setHiddenContentTypes(saved);
    return { blocked: false };
  };

  const handleRestoreAllContentTypes = () => {
    storage.saveHiddenContentTypes([], ALL_CONTENT_VISIBILITY_TYPES.length - 1);
    setHiddenContentTypes([]);
    setGuestToast(translate(currentLang, 'appAllCategoriesRestoredToast'));
  };

  // Delete / Ban a comment (Owner akseliX on any comment, or author on own comment)
  const handleDeleteComment = async (postId: string, commentId: string) => {
    if (!postId || !commentId) return;
    const removeCmt = (p: MediaItem): MediaItem => {
      const nextComments = (p.comments || []).filter((c) => c.id !== commentId);
      return {
        ...p,
        comments: nextComments,
        commentsCount: Math.max(nextComments.length, Math.max(0, (p.commentsCount || 0) - 1)),
      };
    };
    setFeedItems((prev) => prev.map((p) => (p.id === postId ? removeCmt(p) : p)));
    setUserPosts((prev) => prev.map((p) => (p.id === postId ? removeCmt(p) : p)));
    setActiveCommentItem((prev) => (prev && prev.id === postId ? removeCmt(prev) : prev));
    deleteCommentFromFirestore(postId, commentId).catch(() => {});
    try {
      const token = await getFirebaseIdToken();
      const resp = await fetch(
        `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}?username=${encodeURIComponent(currentUser.username || '')}`,
        {
          method: 'DELETE',
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(currentUser.username ? { 'x-username': currentUser.username } : {}),
          },
        }
      );
      const data = await resp.json().catch(() => null);
      if (resp.ok && typeof data?.commentsCount === 'number') {
        const reconciledCount = Math.max(0, data.commentsCount);
        setFeedItems((prev) => prev.map((p) => (p.id === postId ? { ...p, commentsCount: reconciledCount } : p)));
        setUserPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, commentsCount: reconciledCount } : p)));
        setActiveCommentItem((prev) =>
          prev && prev.id === postId ? { ...prev, commentsCount: reconciledCount } : prev
        );
      }
      if (resp.ok) {
        setGuestToast(translate(currentLang, 'appCommentDeletedToast'));
      }
    } catch {
      // fallback already applied locally
    }
  };

  // Owner-only (akseliX): Ban an account + remove its posts & comments
  const handleBanAccount = async (username: string, uid?: string, reason?: string) => {
    if (!isOwnerAccount(currentUser)) return;
    const clean = username.trim().toLowerCase().replace(/^@+/, '');
    if (!clean) return;
    try {
      const token = await getFirebaseIdToken();
      const resp = await fetch('/api/admin/ban-user', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          username: clean,
          uid,
          reason: reason || translate(currentLang, 'appBanModReason'),
        }),
      });
      if (!resp.ok) {
        setGuestToast(translate(currentLang, 'appModAuthRequired'));
        return;
      }
      setBannedUsernames((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
      const stripUserComments = (p: MediaItem): MediaItem => ({
        ...p,
        comments: (p.comments || []).filter(
          (c) => (c.author?.username || '').trim().toLowerCase().replace(/^@+/, '') !== clean
        ),
      });
      setFeedItems((prev) =>
        prev
          .filter((p) => (p.author?.username || '').trim().toLowerCase().replace(/^@+/, '') !== clean)
          .map(stripUserComments)
      );
      setUserPosts((prev) =>
        prev
          .filter((p) => (p.author?.username || '').trim().toLowerCase().replace(/^@+/, '') !== clean)
          .map(stripUserComments)
      );
      setActiveCommentItem((prev) => (prev ? stripUserComments(prev) : null));
      setGuestToast(translateVars(currentLang, 'appAccountBannedToast', { username: clean }));
    } catch {
      setGuestToast(translate(currentLang, 'appBanNetErr'));
    }
  };

  // Owner-only (akseliX): Unban an account
  const handleUnbanAccount = async (username: string) => {
    if (!isOwnerAccount(currentUser)) return;
    const clean = username.trim().toLowerCase().replace(/^@+/, '');
    if (!clean) return;
    try {
      const token = await getFirebaseIdToken();
      const resp = await fetch('/api/admin/unban-user', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ username: clean }),
      });
      if (resp.ok) {
        setBannedUsernames((prev) => prev.filter((u) => u !== clean));
        setGuestToast(translateVars(currentLang, 'appAccountUnbannedToast', { username: clean }));
      }
    } catch {
      // ignore
    }
  };

  // Owner-only: Purge entire feed
  const handlePurgeAllPosts = async () => {
    if (!isOwnerAccount(currentUser)) {
      setGuestToast(translate(currentLang, 'appAdminOnlyErr'));
      return;
    }
    try {
      const token = await getFirebaseIdToken();
      const resp = await fetch('/api/posts', {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!resp.ok) {
        setGuestToast(translate(currentLang, 'appAdminRightsErr'));
        return;
      }
      storage.clearAllPosts();
      setFeedItems([]);
      setUserPosts([]);
      setGuestToast(translate(currentLang, 'appFeedPurgedToast'));
    } catch {
      setGuestToast(translate(currentLang, 'appFeedPurgeNetErr'));
    }
  };

  // Update ONLY the title of an already-published post via Profile
  const handleUpdatePostTitle = async (postId: string, newTitle: string) => {
    const existingPost = userPosts.find((p) => p.id === postId) || feedItems.find((p) => p.id === postId);
    const cleanTitle = resolvePostTitle(newTitle, currentLang, existingPost?.createdAt).slice(0, 140);

    let updatedPostForStorage: MediaItem | null = null;
    const patchPostTitle = (item: MediaItem): MediaItem => ({
      ...item,
      title: cleanTitle,
      ...(item.customGameConfig
        ? { customGameConfig: { ...item.customGameConfig, title: cleanTitle } }
        : {}),
      ...(item.customAppConfig
        ? { customAppConfig: { ...item.customAppConfig, title: cleanTitle } }
        : {}),
      ...(item.presentationMeta
        ? { presentationMeta: { ...item.presentationMeta, deckTitle: cleanTitle } }
        : {}),
      ...(item.musicAlbumMeta
        ? { musicAlbumMeta: { ...item.musicAlbumMeta, albumName: cleanTitle } }
        : {}),
    });

    setFeedItems((prev) =>
      prev.map((item) => {
        if (item.id === postId) {
          const next = patchPostTitle(item);
          updatedPostForStorage = next;
          return next;
        }
        return item;
      })
    );

    setUserPosts((prev) =>
      prev.map((item) => {
        if (item.id === postId) {
          const next = patchPostTitle(item);
          updatedPostForStorage = next;
          return next;
        }
        return item;
      })
    );

    if (updatedPostForStorage) {
      storage.saveUserPost(updatedPostForStorage);
      syncPostToFirestore(updatedPostForStorage).catch(() => {});
    }

    try {
      const token = await getFirebaseIdToken().catch(() => null);
      await fetch(`/api/posts/${encodeURIComponent(postId)}/title`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(currentUser.firebaseUid ? { 'x-user-uid': currentUser.firebaseUid } : {}),
          ...(currentUser.username ? { 'x-username': currentUser.username } : {}),
        },
        body: JSON.stringify({
          title: cleanTitle,
          username: currentUser.username,
          uid: currentUser.firebaseUid || currentUser.id,
        }),
      });
    } catch {
      // keep local title edit even offline
    }
  };

  // Update publication visibility ("public" -> visible everywhere for everyone)
  const handleUpdatePostVisibility = async (
    postId: string,
    nextVisibility: 'public' | 'private' | 'friends' | 'subscribers'
  ) => {
    const existingPost = userPosts.find((p) => p.id === postId) || feedItems.find((p) => p.id === postId);
    const visTag =
      nextVisibility === 'public'
        ? 'Public'
        : nextVisibility === 'private'
        ? 'Privé'
        : nextVisibility === 'friends'
        ? 'AmisSeulement'
        : 'AbonnésSeulement';
    const visTagSet = new Set(['Public', 'Privé', 'AmisSeulement', 'AbonnésSeulement', 'public', 'privé']);

    let updatedPostForStorage: MediaItem | null = existingPost ? { ...existingPost, visibility: nextVisibility } : null;
    const patchPostVisibility = (item: MediaItem): MediaItem => {
      const baseTags = Array.isArray(item.tags) ? item.tags.filter((t) => !visTagSet.has(t)) : [];
      return {
        ...item,
        visibility: nextVisibility,
        tags: [...baseTags, visTag],
      };
    };

    setFeedItems((prev) =>
      prev.map((item) => {
        if (item.id === postId) {
          const next = patchPostVisibility(item);
          updatedPostForStorage = next;
          return next;
        }
        return item;
      })
    );
    setUserPosts((prev) =>
      prev.map((item) => {
        if (item.id === postId) {
          const next = patchPostVisibility(item);
          updatedPostForStorage = next;
          return next;
        }
        return item;
      })
    );

    if (updatedPostForStorage) {
      storage.saveUserPost(updatedPostForStorage);
      syncPostToFirestore(updatedPostForStorage).catch(() => {});
    }

    try {
      const token = await getFirebaseIdToken().catch(() => null);
      const resp = await fetch(`/api/posts/${encodeURIComponent(postId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(currentUser.firebaseUid ? { 'x-user-uid': currentUser.firebaseUid } : {}),
          ...(currentUser.username ? { 'x-username': currentUser.username } : {}),
        },
        body: JSON.stringify({
          visibility: nextVisibility,
          username: currentUser.username,
          uid: currentUser.firebaseUid,
        }),
      });
      let syncedOk = resp.ok;
      if (resp.status === 404 && updatedPostForStorage) {
        const createResp = await fetch('/api/posts', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(currentUser.firebaseUid ? { 'x-user-uid': currentUser.firebaseUid } : {}),
            ...(currentUser.username ? { 'x-username': currentUser.username } : {}),
          },
          body: JSON.stringify(updatedPostForStorage),
        }).catch(() => null);
        syncedOk = Boolean(createResp && createResp.ok);
      }
      if (syncedOk) {
        storage.removePendingSyncPostId(postId);
      } else {
        storage.addPendingSyncPostId(postId);
      }
      setGuestToast(
        nextVisibility === 'public'
          ? translate(currentLang, 'appVisPublicToast')
          : nextVisibility === 'private'
          ? translate(currentLang, 'appVisPrivateToast')
          : translate(currentLang, 'appVisUpdatedToast')
      );
    } catch {
      storage.addPendingSyncPostId(postId);
      setGuestToast(translate(currentLang, 'appVisUpdatedLocalToast'));
    }
  };

  const getQuotaKindForPost = (post: MediaItem): QuotaKind => {
    const isFilterPost =
      post.id.startsWith('filt_cam_') ||
      (post.category === 'camera' && Boolean(post.customFilterConfig));
    if (post.type === 'playable_app' || (post.category === 'apps' && Boolean(post.customAppConfig))) return 'app';
    if (post.type === 'playable_game' || (post.category === 'games' && Boolean(post.customGameConfig))) return 'game';
    if (isFilterPost) return 'filter';
    return 'post';
  };

  const getFreshSubscriptionState = (): UserSubscriptionState => {
    return mergeSubscriptionStates(
      subscriptionStorage.load(subStorageKey),
      subscriptionStateRef.current
    );
  };

  const ensureQuotaOrOpenModal = (kind: QuotaKind, skipCooldown = false): boolean => {
    const latestSub = getFreshSubscriptionState();
    if (latestSub !== subscriptionStateRef.current) {
      subscriptionStateRef.current = latestSub;
      setSubscriptionState(latestSub);
    }
    const check = checkPublishQuota(latestSub, kind, { skipCooldown });
    if (!check.allowed) {
      const label =
        kind === 'app'
          ? translate(currentLang, 'appQuotaLabelApp')
          : kind === 'game'
          ? translate(currentLang, 'appQuotaLabelGame')
          : kind === 'filter'
          ? translate(currentLang, 'appQuotaLabelFilter')
          : translate(currentLang, 'appQuotaLabelPost');
      const msg =
        check.reason === 'spam_cooldown'
          ? translateVars(currentLang, 'appSpamCooldownMsg', { s: check.waitSeconds ?? 0 })
          : translateVars(currentLang, 'appDailyQuotaReachedMsg', {
              label,
              limit: check.limit,
              plan: SUBSCRIPTION_PLANS[latestSub.plan].name,
            });
      sound.playSFX('laser');
      setQuotaAlertMessage(msg);
      setGuestToast(msg);
      setIsSubscriptionModalOpen(true);
      return false;
    }
    return true;
  };

  const ensureAccountSetupComplete = (actionLabel: string): boolean => {
    if (
      !currentUser.handleLocked ||
      !normalizeGender(currentUser.gender) ||
      !validateUniqueHandle(currentUser.username).valid
    ) {
      sound.playSFX('laser');
      setGuestToast(translateVars(currentLang, 'appFinishAccountToast', { action: actionLabel }));
      setIsAuthModalOpen(true);
      return false;
    }
    return true;
  };

  const openCreationHubSafe = () => {
    if (isGuest) {
      requireGoogleAuth(translate(currentLang, 'appAuthCreateAll'));
      return;
    }
    if (!ensureAccountSetupComplete(translate(currentLang, 'appActionCreatePublish'))) return;
    setIsCreationHubOpen(true);
  };

  const openGameCreatorSafe = () => {
    if (isGuest) {
      requireGoogleAuth(translate(currentLang, 'appAuthCreateGames'));
      return;
    }
    if (!ensureAccountSetupComplete(translate(currentLang, 'appActionCreateGames'))) return;
    if (!ensureQuotaOrOpenModal('game', true)) return;
    setStudioPrefillState(null);
    setRemixSeed(null);
    setEditPostTarget(null);
    setIsGameCreatorOpen(true);
  };

  const openAppCreatorSafe = () => {
    if (isGuest) {
      requireGoogleAuth(translate(currentLang, 'appAuthCreateApps'));
      return;
    }
    if (!ensureAccountSetupComplete(translate(currentLang, 'appActionCreateApps'))) return;
    if (!ensureQuotaOrOpenModal('app', true)) return;
    setStudioPrefillState(null);
    setRemixSeed(null);
    setEditPostTarget(null);
    setIsAppCreatorOpen(true);
  };

  const openAIFilterSafe = () => {
    if (isGuest) {
      requireGoogleAuth(translate(currentLang, 'appAuthCreateFilters'));
      return;
    }
    if (!ensureAccountSetupComplete(translate(currentLang, 'appActionCreateFilters'))) return;
    if (!ensureQuotaOrOpenModal('filter', true)) return;
    setStudioPrefillState(null);
    setRemixSeed(null);
    setEditPostTarget(null);
    setIs3dFilterStudioMode(false);
    setIsAIFilterOpen(true);
  };

  const open3dFilterStudio = () => {
    if (isGuest) {
      requireGoogleAuth(translate(currentLang, 'appAuthCreate3dFilters'));
      return;
    }
    if (!ensureAccountSetupComplete(translate(currentLang, 'appActionCreate3dFilters'))) return;
    if (!ensureQuotaOrOpenModal('filter', true)) return;
    setStudioPrefillState(null);
    setRemixSeed(null);
    setEditPostTarget(null);
    setIs3dFilterStudioMode(true);
    setIsAIFilterOpen(true);
  };

  const handleSwitchCreatorStudio = (target: 'game' | 'app' | 'filter', prompt: string) => {
    setIsGameCreatorOpen(false);
    setIsAppCreatorOpen(false);
    setIsAIFilterOpen(false);
    if (!isGuest && !ensureQuotaOrOpenModal(target, true)) return;
    setRemixSeed(null);
    setEditPostTarget(null);
    setStudioPrefillState({
      kind: target,
      prompt,
      is3d: /\b3d\b/i.test(prompt),
      nonce: Date.now(),
    });
    if (target === 'game') {
      setIsGameCreatorOpen(true);
    } else if (target === 'app') {
      setIsAppCreatorOpen(true);
    } else {
      setIs3dFilterStudioMode(/\b3d\b/i.test(prompt));
      setIsAIFilterOpen(true);
    }
  };

  const handleStartEditPost = (item: MediaItem) => {
    if (isGuest) {
      requireGoogleAuth(translate(currentLang, 'appAuthEditCreation'));
      return;
    }
    setRemixSeed(null);
    setEditPostTarget(item);
    if (item.type === 'playable_app' || item.category === 'apps' || Boolean(item.customAppConfig)) {
      setIsAppCreatorOpen(true);
      return;
    }
    if (item.type === 'playable_game' || item.category === 'games' || Boolean(item.customGameConfig)) {
      setIsGameCreatorOpen(true);
      return;
    }
    setIs3dFilterStudioMode(
      Boolean(item.customFilterConfig?.is3dBeta || item.customFilterConfig?.threeDFilterPreset)
    );
    setIsAIFilterOpen(true);
  };

  const handleUpdatePublishedPost = async (updatedPost: MediaItem) => {
    let finalPost: MediaItem = {
      ...updatedPost,
      updatedAt: new Date().toISOString(),
    };
    try {
      const token = await getFirebaseIdToken();
      const resp = await fetch(`/api/posts/${encodeURIComponent(updatedPost.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          username: currentUser.username,
          title: updatedPost.title,
          caption: updatedPost.caption,
          visibility: updatedPost.visibility,
          allowComments: updatedPost.allowComments,
          allowRemix: updatedPost.allowRemix,
          customGameConfig: updatedPost.customGameConfig,
          customAppConfig: updatedPost.customAppConfig,
          customFilterConfig: updatedPost.customFilterConfig,
        }),
      });
      const json = await resp.json().catch(() => null);
      if (resp.ok && json?.post) {
        finalPost = json.post as MediaItem;
      }
    } catch {
      // preserve local & Firestore fallback
    }
    storage.saveUserPost(finalPost);
    setFeedItems((prev) => prev.map((p) => (p.id === finalPost.id ? { ...p, ...finalPost } : p)));
    setUserPosts((prev) => prev.map((p) => (p.id === finalPost.id ? { ...p, ...finalPost } : p)));
    syncPostToFirestore(finalPost).catch(() => {});
    setEditPostTarget(null);
    setFocusedPostId(finalPost.id);
    setGuestToast(translate(currentLang, 'appCreationSyncedToast'));
  };

  const openPublishVideoSafe = () => {
    if (isGuest) {
      requireGoogleAuth(translate(currentLang, 'appAuthPublish'));
      return;
    }
    if (!ensureAccountSetupComplete(translate(currentLang, 'appActionPublish'))) return;
    if (!ensureQuotaOrOpenModal('post', true)) return;
    setIsPublishVideoOpen(true);
  };

  const openChatFriendsSafe = () => {
    if (isGuest) {
      requireGoogleAuth(translate(currentLang, 'appAuthFindFriends'));
      return;
    }
    if (!ensureAccountSetupComplete(translate(currentLang, 'appActionFindFriends'))) return;
    setIsChatFriendsOpen(true);
  };

  // Handle Selection from Creation Hub Modal
  const handleSelectCreationOption = (option: CreationHubOption) => {
    setIsCreationHubOpen(false);
    if (isGuest) {
      requireGoogleAuth(translate(currentLang, 'appAuthGuestCreatePublish'));
      return;
    }

    if (option === 'live') {
      // Strictly checks 10,000 followers inside LiveStreamModal (no subscription bypass)
      setIsLiveStreamOpen(true);
      return;
    }

    const quotaKind: QuotaKind =
      option === 'app'
        ? 'app'
        : option === 'game'
          ? 'game'
          : option === 'filter' || option === 'filter3d'
            ? 'filter'
            : 'post';
    if (!ensureQuotaOrOpenModal(quotaKind, true)) return;

    if (option === 'post') {
      setIsCreateTextPostOpen(true);
    } else if (option === 'gif') {
      setPublishVideoTab('gif');
      setIsPublishVideoOpen(true);
    } else if (option === 'app') {
      setRemixSeed(null);
      setEditPostTarget(null);
      setIsAppCreatorOpen(true);
    } else if (option === 'game') {
      setRemixSeed(null);
      setEditPostTarget(null);
      setIsGameCreatorOpen(true);
    } else if (option === 'filter' || option === 'filter3d') {
      setRemixSeed(null);
      setEditPostTarget(null);
      setIs3dFilterStudioMode(option === 'filter3d');
      setIsAIFilterOpen(true);
    } else if (option === 'powerpoint') {
      setIsPowerPointModalOpen(true);
    } else {
      setPublishVideoTab('video');
      setImportType(option);
      setIsImportModalOpen(true);
    }
  };

  // Continuous real creator catalogue refresh when scrolling toward the end (zero fake mock items)
  const handleLoadMoreInfinite = () => {
    const now = Date.now();
    if (now - lastInfiniteSyncAtRef.current < 2500) return;
    lastInfiniteSyncAtRef.current = now;
    void fetchServerPostsRef.current?.();
  };

  // Publish new item created anywhere - enforces daily quota + AI word-masking & Vision image moderation
  const handlePublishPost = async (newPost: MediaItem): Promise<boolean> => {
    if (isGuest) {
      requireGoogleAuth(translate(currentLang, 'appAuthGuestPublish'));
      return false;
    }

    const quotaKind = getQuotaKindForPost(newPost);
    const alreadyChargedInStudio = Boolean(
      newPost.studioQuotaConsumed &&
        (newPost.customGameConfig?.builtBySixAIs ||
          newPost.customAppConfig?.builtBySixAIs ||
          newPost.customFilterConfig?.builtBySixAIs)
    );
    if (alreadyChargedInStudio) {
      const latestSub = getFreshSubscriptionState();
      const cooldownCheck = checkPublishQuota(latestSub, quotaKind, { skipCooldown: false });
      if (!cooldownCheck.allowed && cooldownCheck.reason === 'spam_cooldown') {
        const msg = translateVars(currentLang, 'appSpamCooldownMsg', {
          s: cooldownCheck.waitSeconds ?? 0,
        });
        sound.playSFX('laser');
        setQuotaAlertMessage(msg);
        setGuestToast(msg);
        setIsSubscriptionModalOpen(true);
        return false;
      }
    } else if (!ensureQuotaOrOpenModal(quotaKind)) {
      return false;
    }

    const titleSan = sanitizeInappropriateWords(newPost.title || '');
    const capSan = sanitizeInappropriateWords(newPost.caption || '');
    const txtSan = sanitizeInappropriateWords(newPost.textContent || '');
    if (titleSan.blockedDangerous || capSan.blockedDangerous || txtSan.blockedDangerous) {
      setGuestToast(
        titleSan.reason ||
          capSan.reason ||
          txtSan.reason ||
          translate(currentLang, 'appPostBlockedSafety')
      );
      return false;
    }

    const rawCreated = typeof newPost.createdAt === 'string' ? newPost.createdAt.trim() : '';
    const parsedCreated = rawCreated ? Date.parse(rawCreated) : NaN;
    const validCreatedIso = Number.isFinite(parsedCreated)
      ? new Date(parsedCreated).toISOString()
      : new Date().toISOString();

    const normalizedTitle = resolvePostTitle(titleSan.sanitized, currentLang, validCreatedIso);
    const normalizedCaption = capSan.sanitized.replace(/#+/g, '').trim();
    const normalizedTags = Array.isArray(newPost.tags)
      ? newPost.tags
          .map((t) => sanitizeInappropriateWords(t.replace(/^#+/, '').trim()).sanitized.trim())
          .filter((t) => Boolean(t && t !== '***'))
      : [];
    const safeVisibility: MediaItem['visibility'] =
      newPost.visibility === 'private' ||
      newPost.visibility === 'friends' ||
      newPost.visibility === 'subscribers'
        ? newPost.visibility
        : 'public';
    let enrichedPost: MediaItem = {
      ...newPost,
      visibility: safeVisibility,
      createdAt: validCreatedIso,
      likes: 0,
      userLiked: false,
      commentsCount: Array.isArray(newPost.comments) ? newPost.comments.length : 0,
      bookmarksCount: 0,
      sharesCount: 0,
      title: normalizedTitle,
      caption: normalizedCaption,
      ...(newPost.textContent !== undefined ? { textContent: txtSan.sanitized } : {}),
      tags: normalizedTags,
      ...(newPost.customGameConfig
        ? {
            customGameConfig: {
              ...newPost.customGameConfig,
              title: normalizedTitle,
              taskDescription: '',
            },
          }
        : {}),
      ...(newPost.customAppConfig
        ? {
            customAppConfig: {
              ...newPost.customAppConfig,
              title: normalizedTitle,
              taskDescription: '',
            },
          }
        : {}),
      ...(newPost.customFilterConfig
        ? {
            customFilterConfig: {
              ...newPost.customFilterConfig,
              description: '',
            },
          }
        : {}),
      author: {
        ...newPost.author,
        authorId: currentUser.id,
        authorUid: currentUser.firebaseUid,
        name: currentUser.name,
        username: currentUser.username,
        avatar: sanitizeAvatar(currentUser.avatar, currentUser.provider),
        bannerUrl: currentUser.bannerUrl || '',
        bio: currentUser.bio || '',
        gender: currentUser.gender,
        handleLocked: currentUser.handleLocked,
      },
    };

    // Strip legacy local asset or SVG placeholders so server moderation & global devices always receive clean URLs
    const sanitizePublishAssetUrl = (u?: string) => {
      if (!u) return u;
      if (u.startsWith('data:image/svg+xml') || u.includes('/assets/images/')) return '/logo.png';
      return u;
    };
    const sanitizedImageUrls = Array.isArray(enrichedPost.imageUrls)
      ? enrichedPost.imageUrls.map((u) => sanitizePublishAssetUrl(u) || '').filter(Boolean)
      : undefined;
    const { imageUrls: _omitImageUrls, ...postWithoutImageUrls } = enrichedPost;
    enrichedPost = {
      ...postWithoutImageUrls,
      mediaUrl: sanitizePublishAssetUrl(enrichedPost.mediaUrl) || '',
      ...(enrichedPost.posterUrl ? { posterUrl: sanitizePublishAssetUrl(enrichedPost.posterUrl) } : {}),
      ...(sanitizedImageUrls && sanitizedImageUrls.length > 1 ? { imageUrls: sanitizedImageUrls } : {}),
    };

    // Validate with backend server AI Moderator (word masking + AI Vision image safety) & server Quota Guard BEFORE committing
    let serverPersisted = false;
    let serverSyncedQuota: UserSubscriptionState | null = null;
    try {
      const token = await getFirebaseIdToken();
      const postToServer = async () =>
        fetch('/api/posts', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(currentUser.firebaseUid ? { 'x-user-uid': currentUser.firebaseUid } : {}),
            ...(currentUser.username ? { 'x-username': currentUser.username } : {}),
            'x-visitor-id': getOrCreateVisitorId(),
          },
          body: JSON.stringify(enrichedPost),
        });
      let resp = await postToServer();
      if (!resp.ok && resp.status >= 500) {
        await new Promise((r) => setTimeout(r, 500));
        resp = await postToServer();
      }
      const srvJson = await resp.json().catch(() => null);
      if (resp.status === 429 || srvJson?.quotaExceeded) {
        sound.playSFX('laser');
        if (srvJson?.quotaState) {
          applyAuthoritativeQuotaState(srvJson.quotaState);
        }
        const qMsg = srvJson?.error || translate(currentLang, 'appDailyQuotaReachedShort');
        setQuotaAlertMessage(qMsg);
        setGuestToast(qMsg);
        setIsSubscriptionModalOpen(true);
        return false;
      }
      if (!resp.ok && (srvJson?.moderationBlocked || srvJson?.strictFilmRule || srvJson?.accountBanned || (resp.status >= 400 && resp.status < 500))) {
        sound.playSFX('laser');
        setGuestToast(srvJson?.error || translate(currentLang, 'appPostRejectedServer'));
        return false;
      }
      if (resp.ok && srvJson?.post) {
        serverPersisted = true;
        enrichedPost = srvJson.post as MediaItem;
        storage.removePendingSyncPostId(enrichedPost.id);
        if (srvJson.quotaState) {
          serverSyncedQuota = applyAuthoritativeQuotaState(srvJson.quotaState);
        }
        if (srvJson.moderationNotice) {
          setGuestToast(srvJson.moderationNotice);
        } else if (titleSan.hadChanges || capSan.hadChanges || txtSan.hadChanges) {
          setGuestToast(translate(currentLang, 'appPostWordsMasked'));
        }
      }
    } catch (err) {
      console.warn('Network sync error:', err);
      if (titleSan.hadChanges || capSan.hadChanges || txtSan.hadChanges) {
        setGuestToast(translate(currentLang, 'appPostWordsMasked'));
      }
    }

    if (!serverPersisted) {
      storage.addPendingSyncPostId(enrichedPost.id);
      setGuestToast(translate(currentLang, 'appOfflineLocalQueueToast'));
      if (!alreadyChargedInStudio) {
        consumeCreationQuota(quotaKind);
      }
    } else if (!serverSyncedQuota && !alreadyChargedInStudio) {
      consumeCreationQuota(quotaKind);
    }

    storage.saveUserPost(enrichedPost);
    setFeedItems((prev) => [enrichedPost, ...prev.filter((p) => p.id !== enrichedPost.id)]);
    setUserPosts((prev) => [enrichedPost, ...prev.filter((p) => p.id !== enrichedPost.id)]);
    syncPostToFirestore(enrichedPost).catch((err) => console.warn('Firestore post sync warning:', err));

    const strictType = classifyPostContentType(enrichedPost);
    if (strictType === 'apps') setCurrentTab('apps');
    else if (strictType === 'games') setCurrentTab('games');
    else if (strictType === 'camera') setCurrentTab('camera');
    else if (strictType === 'films') setCurrentTab('films');
    else if (strictType === 'videos') setCurrentTab('videos');
    else if (strictType === 'images') setCurrentTab('images');
    else if (strictType === 'gifs') setCurrentTab('gifs');
    else if (strictType === 'music') setCurrentTab('music');
    else if (strictType === 'powerpoint') setCurrentTab('powerpoint');
    else setCurrentTab('foryou');
    setActiveTagFilter(null);
    setFocusedPostId(enrichedPost.id);
    return true;
  };

  const handleSelectTag = (tag: string) => {
    setActiveTagFilter(tag.replace(/^#+/, '').trim());
    setCurrentTab('foryou');
  };

  const handleClearTagFilter = () => {
    setActiveTagFilter(null);
  };

  const activePlanSpec = SUBSCRIPTION_PLANS[subscriptionState.plan] || SUBSCRIPTION_PLANS.free;
  const adsEnabled = !activePlanSpec.adsDisabled;
  const canExportGameHtml = hasFeatureUnlocked(subscriptionState, 'export_html');
  const gameQuota = getQuotaStats(subscriptionState, 'game');
  const appQuota = getQuotaStats(subscriptionState, 'app');
  const filterQuota = getQuotaStats(subscriptionState, 'filter');
  const subscriptionBadge = activePlanSpec.badgeLabel;

  const handlePublishLiveToFeed = async (livePost: MediaItem) => {
    const rawCreated = typeof livePost.createdAt === 'string' ? livePost.createdAt.trim() : '';
    const parsedCreated = rawCreated ? Date.parse(rawCreated) : NaN;
    const validCreatedIso = Number.isFinite(parsedCreated)
      ? new Date(parsedCreated).toISOString()
      : new Date().toISOString();

    const enrichedLivePost: MediaItem = {
      ...livePost,
      createdAt: validCreatedIso,
      title: resolvePostTitle(livePost.title, currentLang, validCreatedIso),
      caption: (livePost.caption || '').replace(/#+/g, '').trim(),
      tags: Array.isArray(livePost.tags)
        ? livePost.tags.map((t) => t.replace(/^#+/, '').trim()).filter(Boolean)
        : [],
      author: {
        ...livePost.author,
        authorId: currentUser.id,
        authorUid: currentUser.firebaseUid,
        name: currentUser.name,
        username: currentUser.username,
        avatar: sanitizeAvatar(currentUser.avatar, currentUser.provider),
        bannerUrl: currentUser.bannerUrl || '',
        bio: currentUser.bio || '',
        gender: currentUser.gender,
        handleLocked: currentUser.handleLocked,
      },
    };
    storage.saveUserPost(enrichedLivePost);
    setFeedItems((prev) => [enrichedLivePost, ...prev.filter((p) => p.id !== enrichedLivePost.id)]);
    setUserPosts((prev) => [enrichedLivePost, ...prev.filter((p) => p.id !== enrichedLivePost.id)]);
    setCurrentTab('foryou');
    setActiveTagFilter(null);
    setActiveSearchQuery('');
    setFocusedPostId(enrichedLivePost.id);
    setGuestToast(translate(currentLang, 'appLivePublishedToast'));
    try {
      const token = await getFirebaseIdToken();
      const liveResp = await fetch('/api/posts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(currentUser.firebaseUid ? { 'x-user-uid': currentUser.firebaseUid } : {}),
          ...(currentUser.username ? { 'x-username': currentUser.username } : {}),
        },
        body: JSON.stringify(enrichedLivePost),
      });
      if (!liveResp.ok) {
        storage.addPendingSyncPostId(enrichedLivePost.id);
      }
    } catch {
      storage.addPendingSyncPostId(enrichedLivePost.id);
    }
    syncPostToFirestore(enrichedLivePost).catch((err) => console.warn('Firestore live sync warning:', err));
  };

  const handleEndLiveInFeed = (postId: string) => {
    setFeedItems((prev) =>
      prev.map((p) =>
        p.id === postId && p.liveMeta
          ? { ...p, liveMeta: { ...p.liveMeta, status: 'ended' } }
          : p
      )
    );
    setUserPosts((prev) =>
      prev.map((p) =>
        p.id === postId && p.liveMeta
          ? { ...p, liveMeta: { ...p.liveMeta, status: 'ended' } }
          : p
      )
    );
    setGuestToast(translate(currentLang, 'appLiveEndedToast'));
  };

  const savedItems = feedItems.filter((i) => i.userBookmarked);
  const repostedItems = React.useMemo(
    () => storage.getRepostedItems(feedItems),
    [feedItems, repostedIds]
  );

  return (
    <div className="flex flex-col h-[100dvh] w-full aero-mica-bg text-slate-100 overflow-hidden font-sans select-none relative">
      
      {/* Guest / Quota Floating Notice Toast */}
      {guestToast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[60] max-w-md w-[92%] px-4 py-2.5 rounded-2xl bg-neutral-950/95 border border-orange-500/50 text-orange-200 text-xs font-semibold shadow-2xl shadow-orange-500/20 flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2">
          <span>{guestToast}</span>
          <div className="flex items-center gap-2 shrink-0">
            {reportedUndoPost && (
              <button
                type="button"
                onClick={() => {
                  safetyControls.unhidePost(reportedUndoPost.id);
                  setReportedUndoPost(null);
                  setGuestToast(null);
                }}
                className="px-2 py-0.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-200 font-bold cursor-pointer"
              >
                {translate(currentLang, 'fiUndoHideBtn')}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setGuestToast(null);
                setReportedUndoPost(null);
              }}
              className="text-orange-400 hover:text-white font-bold shrink-0 cursor-pointer"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* Top Bar Navigation */}
      <Header
        currentTab={currentTab}
        onSelectTab={(tab) => {
          setCurrentTab(tab);
          setActiveTagFilter(null);
          setActiveSoundFilter(null);
          setFocusedPostId(null);
        }}
        feedFilterMode={feedFilterMode}
        onSelectFeedFilterMode={(mode) => {
          setFeedFilterMode(mode);
          setActiveTagFilter(null);
          setFocusedPostId(null);
        }}
        unseenCount={(() => {
          const seenSet = new Set(seenIdsSnapshot);
          const followingSet = new Set(
            followingList.map((u) => normalizeAuthorHandle(u)).filter(Boolean)
          );
          if (followingSet.size === 0) return 0;
          return rankedFeedItems.reduce(
            (acc, p) => (isUnseenSubscriptionVideo(p, followingSet, seenSet) ? acc + 1 : acc),
            0
          );
        })()}
        isMuted={isMuted}
        onToggleMute={handleToggleMute}
        activeTagFilter={activeTagFilter}
        onClearTagFilter={handleClearTagFilter}
        activeSearchQuery={activeSearchQuery}
        onClearSearch={() => setActiveSearchQuery('')}
        currentUser={currentUser}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        currentLang={currentLang}
        onSelectLang={handleSelectLang}
        langMode={langMode}
        autoLocationInfo={autoLocationInfo}
        onEnableAutoLang={handleEnableAutoLocationLang}
        onEnableDeviceLang={handleEnableDeviceLang}
        onOpenPublishVideo={openPublishVideoSafe}
        onOpenNotifications={() => setIsNotificationsOpen(true)}
        unreadNotificationsCount={unreadNotificationsCount}
        onOpenPrivacy={() => setIsGlobalPrivacyOpen(true)}
        onOpenExplore={() => setIsExploreOpen(true)}
        onOpenSubscriptions={() => {
          setQuotaAlertMessage(null);
          setIsSubscriptionModalOpen(true);
        }}
        onOpenCreateAd={() => setIsCreateAdModalOpen(true)}
        onOpen3dFilters={open3dFilterStudio}
        subscriptionBadge={subscriptionBadge}
        deviceProfile={deviceProfile}
        saveDataMode={effectiveSaveData}
        onToggleSaveData={toggleSaveDataMode}
        seriesStreakCount={seriesStatus?.streakCount ?? 0}
        seriesCompletedToday={Boolean(seriesStatus?.completedToday)}
        seriesState={seriesStatus?.status ?? 'new'}
        onToggleSeriesWidget={handleToggleSeriesWidget}
      />

      {/* Automatic Multi-Device Workspace with Horizontal Bottom Bar across Desktop, Tablet & Mobile */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <main className="flex-1 min-h-0 relative flex items-center justify-center overflow-hidden pb-[74px] sm:pb-[80px] pt-0.5">
          <Feed
            items={rankedFeedItems}
            isLoading={isFeedLoading}
            currentTab={currentTab}
            feedFilterMode={feedFilterMode}
            onResetFeedFilterMode={() => setFeedFilterMode('foryou')}
            autoAdvanceMedia={appSettings.autoAdvanceMedia}
            activeTagFilter={activeTagFilter}
            activeSearchQuery={activeSearchQuery}
            focusedPostId={focusedPostId}
            onClearFocusedPost={() => setFocusedPostId(null)}
            onClearSearch={() => setActiveSearchQuery('')}
            isMuted={isMuted}
            onToggleMute={handleToggleMute}
            onToggleLike={handleToggleLike}
            onToggleMeedlike={handleToggleMeedlike}
            onToggleDislike={handleToggleDislike}
            onToggleBookmark={handleToggleBookmark}
            onOpenComments={handleOpenComments}
            onOpenShare={(item) => {
              storage.recordInterestSignal(item, 'share');
              setActiveShareItem(item);
            }}
            onSelectTag={handleSelectTag}
            onOpenSoundboard={(item) => {
              setSoundboardTargetItem(item || null);
              setIsSoundboardOpen(true);
            }}
            onOpenStudio={openCreationHubSafe}
            onOpenGameCreator={openGameCreatorSafe}
            onOpenAppCreator={openAppCreatorSafe}
            onOpenAIFilter={openAIFilterSafe}
            onOpen3dFilters={open3dFilterStudio}
            onOpenCreationHub={openCreationHubSafe}
            onOpenPublishVideo={openPublishVideoSafe}
            onOpenAuth={() => setIsAuthModalOpen(true)}
            onClearTagFilter={handleClearTagFilter}
            onLoadMoreInfinite={handleLoadMoreInfinite}
            onOpenCreatorProfile={handleOpenCreatorProfile}
            currentUser={currentUser}
            currentLang={currentLang}
            adsEnabled={adsEnabled}
            adInterval={activePlanSpec.adInterval}
            currentPlan={subscriptionState.plan}
            userAds={userAds}
            onOpenSubscriptions={() => {
              setQuotaAlertMessage(null);
              setIsSubscriptionModalOpen(true);
            }}
            onOpenCreateAd={() => setIsCreateAdModalOpen(true)}
            isGuest={isGuest}
            onRequireAuth={() => requireGoogleAuth()}
            followingList={followingList}
            onToggleFollow={handleToggleFollow}
            canExportGameHtml={canExportGameHtml}
            onEndLiveInFeed={handleEndLiveInFeed}
            onEditPost={handleStartEditPost}
            onDeletePost={handleDeletePost}
            hiddenContentTypes={hiddenContentTypes}
            activeSoundFilter={activeSoundFilter}
            onClearSoundFilter={() => setActiveSoundFilter(null)}
            bannedUsernames={bannedUsernames}
            onBanUser={isOwnerAccount(currentUser) ? handleBanAccount : undefined}
            onRestoreHiddenTypes={handleRestoreAllContentTypes}
            initialMultiplayerCode={initialMultiplayerCode}
            onConsumeMultiplayerCode={() => setInitialMultiplayerCode(null)}
            allFeedItems={rankedFeedItems}
            onSelectTab={(tab) => {
              setCurrentTab(tab);
              setActiveTagFilter(null);
              setActiveSoundFilter(null);
              setFocusedPostId(null);
            }}
            growthSummary={growthSummary}
            onOpenGrowthRewards={() => setIsGrowthRewardsOpen(true)}
            unreadNotificationsCount={unreadNotificationsCount}
            onOpenNotifications={() => setIsNotificationsOpen(true)}
            stories={stories}
            stripeConfigured={stripeStatus.configured}
            onStripeCheckoutTip={launchStripeCheckout}
            onAddStory={() => {
              if (isGuest) {
                requireGoogleAuth(translate(currentLang, 'requireAuthStory'));
                return;
              }
              setIsStoryCreatorOpen(true);
            }}
            onOpenStoryGroup={(grp, allGroups) => {
              setStoryViewerGroups(allGroups);
              setStoryViewerUsername(grp.username);
            }}
            saveData={effectiveSaveData}
            deviceProfile={deviceProfile}
            onCreatorTipSuccess={(postId, newTipTotalEur) => {
              setFeedItems((prev) => prev.map((p) => (p.id === postId ? { ...p, tipTotalEur: newTipTotalEur } : p)));
              setUserPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, tipTotalEur: newTipTotalEur } : p)));
            }}
            onUpdatePostVisibility={handleUpdatePostVisibility}
            onToggleRepost={handleToggleRepost}
            onRemixPost={handleRemixPost}
            onReportAndHidePost={handleReportAndHidePost}
            onAddComment={handleAddComment}
            onShareCounted={(postId) => handleRecordShare(postId)}
            repostedIds={repostedIds}
            referralCode={growthSummary?.referralCode || ''}
          />
        </main>
      </div>

      <SeriesWidget
        status={seriesStatus}
        isExpanded={isSeriesWidgetExpanded}
        onToggleExpanded={handleToggleSeriesWidget}
        saveDataMode={effectiveSaveData}
        currentLang={currentLang}
        onWatchVideo={() => {
          const hasVideosTabContent = rankedFeedItems.some(
            (p) =>
              classifyPostContentType(p) === 'videos' ||
              (p.type === 'video' && p.category !== 'films' && !p.customGameConfig && !p.customAppConfig)
          );
          setFeedFilterMode('foryou');
          setCurrentTab(hasVideosTabContent ? 'videos' : 'foryou');
          setActiveTagFilter(null);
          setActiveSoundFilter(null);
          setFocusedPostId(null);
          setIsSeriesWidgetExpanded(false);
          saveSeriesWidgetExpanded(false);
        }}
      />

      {/* Horizontal Bottom Navigation Bar across all devices (Mobile, Tablet, Desktop) */}
      <BottomNav
        currentTab={currentTab}
        onSelectTab={(tab) => {
          setCurrentTab(tab);
          setActiveTagFilter(null);
          setActiveSoundFilter(null);
          setFocusedPostId(null);
        }}
        onOpenCreationHub={openCreationHubSafe}
        onOpenChatFriends={openChatFriendsSafe}
        onOpenExplore={() => setIsExploreOpen(true)}
        onOpenProfile={() => {
          setSelectedCreator(null);
          setIsProfileOpen(true);
        }}
        currentLang={currentLang}
        deviceProfile={deviceProfile}
      />

      {/* Creation Hub Modal: "Que veux-tu créer sur MultiScroll ?" */}
      <CreationHubModal
        isOpen={isCreationHubOpen}
        onClose={() => setIsCreationHubOpen(false)}
        onSelectOption={handleSelectCreationOption}
        currentLang={currentLang}
        currentUser={currentUser}
        isGuest={isGuest}
        subscriptionState={subscriptionState}
        onOpenSubscriptions={() => {
          setIsCreationHubOpen(false);
          setQuotaAlertMessage(null);
          setIsSubscriptionModalOpen(true);
        }}
      />

      {/* Game Creator with AI (Grok, Claude, Midjourney, ChatGPT, Perplexity, Copilot) */}
      <GameCreatorModal
        isOpen={isGameCreatorOpen}
        onClose={() => {
          setIsGameCreatorOpen(false);
          setRemixSeed(null);
          setEditPostTarget(null);
          setStudioPrefillState(null);
        }}
        onPublishGame={handlePublishPost}
        onUpdatePost={handleUpdatePublishedPost}
        editPostTarget={editPostTarget}
        currentUser={currentUser}
        currentLang={currentLang}
        isGuest={isGuest}
        onRequireAuth={() => requireGoogleAuth(translate(currentLang, 'requireAuthGame'))}
        quotaRemaining={gameQuota.remaining}
        quotaLimit={gameQuota.limit}
        canExportGameHtml={canExportGameHtml}
        onOpenSubscriptions={() => {
          setQuotaAlertMessage(null);
          setIsSubscriptionModalOpen(true);
        }}
        onQuotaStateSync={(serverQuota) => applyAuthoritativeQuotaState(serverQuota)}
        onConsumeQuotaLocal={(kind) => consumeCreationQuota(kind)}
        onOpenDraftSoundPicker={handleOpenDraftSoundPicker}
        remixSeed={remixSeed}
        prefillPrompt={studioPrefillState?.kind === 'game' ? studioPrefillState : null}
        onSwitchToStudio={handleSwitchCreatorStudio}
      />

      {/* App Creator with 6 AIs (Grok 3, Claude 3.7, DeepSeek V3, ChatGPT 4o, Perplexity, Copilot) */}
      <AppCreatorModal
        isOpen={isAppCreatorOpen}
        onClose={() => {
          setIsAppCreatorOpen(false);
          setRemixSeed(null);
          setEditPostTarget(null);
          setStudioPrefillState(null);
        }}
        onPublishApp={handlePublishPost}
        onUpdatePost={handleUpdatePublishedPost}
        editPostTarget={editPostTarget}
        currentUser={currentUser}
        currentLang={currentLang}
        isGuest={isGuest}
        onRequireAuth={() => requireGoogleAuth(translate(currentLang, 'requireAuthApp'))}
        quotaRemaining={appQuota.remaining}
        quotaLimit={appQuota.limit}
        canExportGameHtml={canExportGameHtml}
        onOpenSubscriptions={() => {
          setQuotaAlertMessage(null);
          setIsSubscriptionModalOpen(true);
        }}
        onQuotaStateSync={(serverQuota) => applyAuthoritativeQuotaState(serverQuota)}
        onConsumeQuotaLocal={(kind) => consumeCreationQuota(kind)}
        onOpenDraftSoundPicker={handleOpenDraftSoundPicker}
        remixSeed={remixSeed}
        prefillPrompt={studioPrefillState?.kind === 'app' ? studioPrefillState : null}
        onSwitchToStudio={handleSwitchCreatorStudio}
      />

      {/* AI Filter & 3D WebGL Filter Studio (Grok, Claude, Canva, ChatGPT, Perplexity, Copilot) */}
      <AIFilterStudioModal
        isOpen={isAIFilterOpen}
        onClose={() => {
          setIsAIFilterOpen(false);
          setRemixSeed(null);
          setEditPostTarget(null);
          setIs3dFilterStudioMode(false);
          setStudioPrefillState(null);
        }}
        onPublishFilteredPost={handlePublishPost}
        onUpdatePost={handleUpdatePublishedPost}
        editPostTarget={editPostTarget}
        initial3dMode={is3dFilterStudioMode}
        currentUser={currentUser}
        currentLang={currentLang}
        isGuest={isGuest}
        onRequireAuth={() => requireGoogleAuth(translate(currentLang, 'requireAuthFilter'))}
        quotaRemaining={filterQuota.remaining}
        quotaLimit={filterQuota.limit}
        onOpenSubscriptions={() => {
          setQuotaAlertMessage(null);
          setIsSubscriptionModalOpen(true);
        }}
        onQuotaStateSync={(serverQuota) => applyAuthoritativeQuotaState(serverQuota)}
        onConsumeQuotaLocal={(kind) => consumeCreationQuota(kind)}
        onOpenDraftSoundPicker={handleOpenDraftSoundPicker}
        remixSeed={remixSeed}
        prefillPrompt={studioPrefillState?.kind === 'filter' ? studioPrefillState : null}
        onSwitchToStudio={handleSwitchCreatorStudio}
      />

      {/* PowerPoint Presentation & Slide Deck Creator / Importer */}
      <PowerPointModal
        isOpen={isPowerPointModalOpen}
        onClose={() => setIsPowerPointModalOpen(false)}
        onPublishPresentation={handlePublishPost}
        currentUser={currentUser}
        currentLang={currentLang}
        isGuest={isGuest}
        onRequireAuth={() => requireGoogleAuth(translate(currentLang, 'requireAuthPowerPoint'))}
        onOpenDraftSoundPicker={handleOpenDraftSoundPicker}
      />

      {/* Import Modal for Videos, Films, Photos and Music */}
      <ImportMediaModal
        isOpen={isImportModalOpen}
        initialType={importType}
        onClose={() => setIsImportModalOpen(false)}
        onPublishMedia={handlePublishPost}
        currentUser={currentUser}
        currentLang={currentLang}
        isGuest={isGuest}
        onRequireAuth={() => requireGoogleAuth(translate(currentLang, 'requireAuthImport'))}
        onOpenDraftSoundPicker={handleOpenDraftSoundPicker}
      />

      {/* Direct Camera Filter Studio */}
      <CameraStudio
        isOpen={isStudioOpen}
        onClose={() => setIsStudioOpen(false)}
        onPublishPost={handlePublishPost}
        currentUser={currentUser}
        currentLang={currentLang}
        isGuest={isGuest}
        onRequireAuth={() => requireGoogleAuth(translate(currentLang, 'requireAuthCamera'))}
        onOpenDraftSoundPicker={handleOpenDraftSoundPicker}
      />

      {/* Comments Drawer */}
      <CommentDrawer
        item={activeCommentItem}
        isOpen={Boolean(activeCommentItem)}
        onClose={() => setActiveCommentItem(null)}
        onAddComment={handleAddComment}
        onDeleteComment={handleDeleteComment}
        onBanUser={isOwnerAccount(currentUser) ? handleBanAccount : undefined}
        bannedUsernames={bannedUsernames}
        currentLang={currentLang}
        currentUser={currentUser}
        isGuest={isGuest}
        onRequireAuth={() => requireGoogleAuth(translate(currentLang, 'requireAuthComment'))}
        onOpenCreatorProfile={handleOpenCreatorProfile}
      />

      {/* Share Modal */}
      <ShareModal
        item={activeShareItem}
        isOpen={Boolean(activeShareItem)}
        onClose={() => setActiveShareItem(null)}
        currentLang={currentLang}
        referralCode={growthSummary?.referralCode || ''}
        onShareCounted={(postId) => handleRecordShare(postId)}
        isReposted={Boolean(activeShareItem && repostedIds.includes(activeShareItem.id))}
        onToggleRepost={handleToggleRepost}
      />

      {/* Soundboard & Sound Remixers Modal */}
      <SoundboardModal
        isOpen={isSoundboardOpen}
        onClose={() => {
          setIsSoundboardOpen(false);
          setSoundboardTargetItem(null);
        }}
        currentLang={currentLang}
        currentItem={soundboardTargetItem}
        allItems={rankedFeedItems}
        onSelectPost={(postId, matchingPostIds, soundLabel) => {
          setCurrentTab('foryou');
          setActiveTagFilter(null);
          setActiveSearchQuery('');
          if (matchingPostIds && matchingPostIds.length > 0) {
            setActiveSoundFilter({
              label: soundLabel || translate(currentLang, 'appSoundThisLabel'),
              postIds: matchingPostIds,
            });
          } else {
            setActiveSoundFilter(null);
          }
          setFocusedPostId(postId);
          setIsSoundboardOpen(false);
          setSoundboardTargetItem(null);
        }}
        onOpenCreatorProfile={handleOpenCreatorProfile}
      />

      {/* Chat & Friends Modal with Handle Search, Friend Requests & Video Calling */}
      <ChatFriendsModal
        isOpen={isChatFriendsOpen}
        onClose={() => {
          setIsChatFriendsOpen(false);
          setChatFriendTarget(undefined);
        }}
        currentUser={currentUser}
        initialSelectedFriendUsername={chatFriendTarget}
        currentLang={currentLang}
        onOpenAuth={() => setIsAuthModalOpen(true)}
      />

      {/* Notifications Drawer */}
      <NotificationsModal
        isOpen={isNotificationsOpen}
        onClose={() => {
          setIsNotificationsOpen(false);
          setUnreadNotificationsCount(notificationService.getUnreadCount());
        }}
        onOpenChatWithFriend={handleOpenChatWithFriend}
        onOpenCreatorProfile={handleOpenCreatorProfile}
        onOpenPost={(postId) => {
          setActiveSearchQuery('');
          setActiveTagFilter(null);
          setCurrentTab('foryou');
          setFocusedPostId(postId);
        }}
        currentLang={currentLang}
      />

      {/* Explore Tags, Search & Categories Modal */}
      <ExploreModal
        isOpen={isExploreOpen}
        onClose={() => setIsExploreOpen(false)}
        onSelectTag={(tag) => {
          setActiveSearchQuery('');
          setFocusedPostId(null);
          handleSelectTag(tag);
        }}
        onSelectTab={(tab) => {
          setCurrentTab(tab);
          setActiveTagFilter(null);
          setActiveSearchQuery('');
          setFocusedPostId(null);
        }}
        feedItems={feedItems}
        activeSearchQuery={activeSearchQuery}
        onApplySearchQuery={(query) => {
          const modCheck = moderateContent(query.trim(), 'search');
          if (!modCheck.allowed) {
            setGuestToast(modCheck.reason || translate(currentLang, 'appSearchBlockedToast'));
            return;
          }
          setActiveSearchQuery(query);
          setCurrentTab('foryou');
          setActiveTagFilter(null);
          setFocusedPostId(null);
        }}
        onSelectPost={(postId) => {
          setActiveSearchQuery('');
          setActiveTagFilter(null);
          setCurrentTab('foryou');
          setFocusedPostId(postId);
        }}
        currentTab={currentTab}
        currentLang={currentLang}
        hiddenContentTypes={hiddenContentTypes}
        onToggleHiddenContentType={handleToggleHiddenContentType}
        onRestoreAllContentTypes={handleRestoreAllContentTypes}
        bannedUsernames={bannedUsernames}
        onOpen3dFilters={open3dFilterStudio}
        onOpenCreatorProfile={handleOpenCreatorProfile}
        onToggleBookmark={handleToggleBookmark}
        followingList={followingList}
        onToggleFollow={handleToggleFollow}
        currentUserUsername={currentUser.username}
      />

      {/* Profile & Saved Favorites Modal (Supports Creator Profile view, Signature & Full Studio Editing) */}
      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => {
          setIsProfileOpen(false);
          setSelectedCreator(null);
        }}
        savedItems={savedItems}
        repostedItems={repostedItems}
        onOpenCreatorProfile={handleOpenCreatorProfile}
        userPosts={userPosts}
        currentUser={currentUser}
        onUpdateUser={handleUpdateUserAccount}
        onUpdatePostTitle={handleUpdatePostTitle}
        onUpdatePostVisibility={handleUpdatePostVisibility}
        onEditPost={handleStartEditPost}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onOpenFeedItem={(item) => {
          setCurrentTab('foryou');
          setActiveTagFilter(null);
          setActiveSearchQuery('');
          setFocusedPostId(item.id);
        }}
        selectedCreator={selectedCreator}
        allFeedItems={feedItems}
        onOpenChatWithCreator={handleOpenChatWithFriend}
        currentLang={currentLang}
        isGuest={isGuest}
        followingList={followingList}
        onToggleFollow={handleToggleFollow}
        subscriptionState={subscriptionState}
        onOpenSubscriptions={() => {
          setQuotaAlertMessage(null);
          setIsSubscriptionModalOpen(true);
        }}
        onDeletePost={handleDeletePost}
        onPurgePosts={isOwnerAccount(currentUser) ? handlePurgeAllPosts : undefined}
        bannedUsernames={bannedUsernames}
        onBanUser={isOwnerAccount(currentUser) ? handleBanAccount : undefined}
        onUnbanUser={isOwnerAccount(currentUser) ? handleUnbanAccount : undefined}
        onQuotaStateSync={(serverQuota) => applyAuthoritativeQuotaState(serverQuota)}
        onPostRestored={(restored) => {
          setFeedItems((prev) => [restored, ...prev.filter((p) => p.id !== restored.id)]);
        }}
        onLogout={handleLogoutFromProfile}
        onSelectLang={handleSelectLang}
        langMode={langMode}
        autoLocationInfo={autoLocationInfo}
        onEnableAutoLang={handleEnableAutoLocationLang}
        onEnableDeviceLang={handleEnableDeviceLang}
        saveDataMode={effectiveSaveData}
        onToggleSaveData={toggleSaveDataMode}
        isMuted={isMuted}
        onToggleMute={handleToggleMute}
        autoAdvanceMedia={appSettings.autoAdvanceMedia}
        onToggleAutoAdvanceMedia={(explicitNext?: boolean) => {
          setAppSettings((prev) => {
            const nextAuto = typeof explicitNext === 'boolean' ? explicitNext : !prev.autoAdvanceMedia;
            const updated = storage.saveAppSettings({
              autoAdvanceMedia: nextAuto,
            });
            if (currentUser.isLoggedIn && currentUser.provider !== 'guest' && (currentUser.firebaseUid || currentUser.username)) {
              authFetch('/api/users/preferences', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  uid: currentUser.firebaseUid || currentUser.id,
                  username: currentUser.username,
                  appSettings: updated,
                }),
              }).catch(() => {});
            }
            return updated;
          });
        }}
        offlineFavoritesEnabled={Boolean(appSettings.offlineFavoritesEnabled)}
        onToggleOfflineFavorites={(explicitNext?: boolean) => {
          setAppSettings((prev) => {
            const nextOffline =
              typeof explicitNext === 'boolean' ? explicitNext : !prev.offlineFavoritesEnabled;
            const updated = storage.saveAppSettings({
              offlineFavoritesEnabled: nextOffline,
            });
            if (currentUser.isLoggedIn && currentUser.provider !== 'guest' && (currentUser.firebaseUid || currentUser.username)) {
              authFetch('/api/users/preferences', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  uid: currentUser.firebaseUid || currentUser.id,
                  username: currentUser.username,
                  appSettings: updated,
                }),
              }).catch(() => {});
            }
            return updated;
          });
        }}
        hiddenContentTypes={hiddenContentTypes}
        onToggleHiddenContentType={handleToggleHiddenContentType}
        onRestoreHiddenTypes={handleRestoreAllContentTypes}
        onPreferencesChanged={() => setPersonalizationRevision((r) => r + 1)}
        onToggleRepost={handleToggleRepost}
        onRunSearchFromHistory={(query) => {
          const modCheck = moderateContent(query.trim(), 'search');
          if (!modCheck.allowed) {
            setGuestToast(modCheck.reason || translate(currentLang, 'appSearchBlockedToast'));
            return;
          }
          setActiveSearchQuery(query);
          setCurrentTab('foryou');
          setActiveTagFilter(null);
          setFocusedPostId(null);
        }}
        stripeConfigured={stripeStatus.configured}
        onStripeCheckoutTip={launchStripeCheckout}
      />

      {/* Google Auth Modal & Guest Notice */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        currentUser={currentUser}
        onUpdateUser={handleUpdateUserAccount}
        onPurgePosts={isOwnerAccount(currentUser) ? handlePurgeAllPosts : undefined}
        currentLang={currentLang}
      />

      {/* Unified Publishing Modal: Videos, AI Games, AI Apps & Camera Filters */}
      <PublishVideoModal
        isOpen={isPublishVideoOpen}
        initialTab={publishVideoTab}
        onClose={() => setIsPublishVideoOpen(false)}
        onPublishVideo={handlePublishPost}
        onOpenGameCreator={() => {
          setIsPublishVideoOpen(false);
          openGameCreatorSafe();
        }}
        onOpenAppCreator={() => {
          setIsPublishVideoOpen(false);
          openAppCreatorSafe();
        }}
        onOpenAIFilter={() => {
          setIsPublishVideoOpen(false);
          openAIFilterSafe();
        }}
        onOpenTextPost={() => {
          setIsPublishVideoOpen(false);
          if (isGuest) {
            requireGoogleAuth(translate(currentLang, 'requireAuthPublish'));
            return;
          }
          if (!ensureQuotaOrOpenModal('post', true)) return;
          setIsCreateTextPostOpen(true);
        }}
        currentUser={currentUser}
        currentLang={currentLang}
        isGuest={isGuest}
        onRequireAuth={() => requireGoogleAuth(translate(currentLang, 'requireAuthPublish'))}
        onOpenDraftSoundPicker={handleOpenDraftSoundPicker}
        onQuotaStateSync={(serverQuota) => applyAuthoritativeQuotaState(serverQuota)}
        onOpenSubscriptions={() => {
          setQuotaAlertMessage(null);
          setIsSubscriptionModalOpen(true);
        }}
      />

      {/* Text Post Creation Modal */}
      <CreateTextPostModal
        isOpen={isCreateTextPostOpen}
        onClose={() => {
          setIsCreateTextPostOpen(false);
          setTextReplySeed(null);
        }}
        onPublishPost={handlePublishPost}
        currentUser={currentUser}
        currentLang={currentLang}
        isGuest={isGuest}
        onRequireAuth={() => requireGoogleAuth(translate(currentLang, 'requireAuthPublish'))}
        onOpenDraftSoundPicker={handleOpenDraftSoundPicker}
        replySeed={textReplySeed}
      />

      {/* Real-Time Live Streaming Broadcast Studio (Strictly >= 10,000 followers, broadcasts in Scroll) */}
      <LiveStreamModal
        isOpen={isLiveStreamOpen}
        onClose={() => setIsLiveStreamOpen(false)}
        currentUser={currentUser}
        currentLang={currentLang}
        isGuest={isGuest}
        onRequireAuth={() => requireGoogleAuth(translate(currentLang, 'requireAuthLive'))}
        onPublishLiveToFeed={handlePublishLiveToFeed}
        onEndLiveInFeed={handleEndLiveInFeed}
        onOpenDraftSoundPicker={handleOpenDraftSoundPicker}
      />

      {/* Subscriptions & Daily Quotas Modal (Strictement Abonnements — aucune option Pubs) */}
      <SubscriptionQuotaModal
        isOpen={isSubscriptionModalOpen}
        onClose={() => {
          setIsSubscriptionModalOpen(false);
          setQuotaAlertMessage(null);
        }}
        subscriptionState={subscriptionState}
        onChangePlan={handleChangePlan}
        onSaveQuotas={handleSaveQuotas}
        onResetQuotas={handleResetQuotas}
        currentUser={currentUser}
        currentLang={currentLang}
        isGuest={isGuest}
        onRequireAuth={() => {
          setIsSubscriptionModalOpen(false);
          requireGoogleAuth(translate(currentLang, 'requireAuthPremium'));
        }}
        quotaAlertMessage={quotaAlertMessage}
        stripeConfigured={stripeStatus.configured}
        onStripeCheckout={launchStripeCheckout}
      />

      {/* Advertiser Video Ad Creation Modal ("Créer des pubs") */}
      <CreateAdModal
        isOpen={isCreateAdModalOpen}
        onClose={() => setIsCreateAdModalOpen(false)}
        currentUser={currentUser}
        currentLang={currentLang}
        stripeConfigured={stripeStatus.configured}
        onStripeCheckoutAd={launchStripeCheckout}
        onAdCreated={(newAd) => {
          setUserAds((prev) => [newAd, ...prev.filter((a) => a.id !== newAd.id)]);
          setGuestToast(
            translateVars(currentLang, 'adActivatedToast', {
              brand: newAd.brandName,
              days: newAd.durationDays,
              players: newAd.estimatedPlayers.toLocaleString(currentLang),
            })
          );
        }}
      />

      {/* Universal Sound / Music Picker ("Sons" inside + Creation Windows only) */}
      <SoundPickerModal
        isOpen={Boolean(draftSoundPickerState)}
        onClose={() => {
          setDraftSoundPickerState(null);
        }}
        targetItem={null}
        draftTitle={draftSoundPickerState?.title}
        currentDraftAudio={draftSoundPickerState?.currentAudio || null}
        onSelectDraftAudio={(audioMeta) => {
          draftSoundPickerState?.onSelect(audioMeta);
          setDraftSoundPickerState(null);
          setGuestToast(
            translateVars(currentLang, 'soundAppliedToast', { title: audioMeta.audio.title })
          );
        }}
        allItems={feedItems}
        currentLang={currentLang}
      />

      {/* Ephemeral 24h Story Creator & Viewer */}
      <StoryCreatorModal
        isOpen={isStoryCreatorOpen}
        onClose={() => setIsStoryCreatorOpen(false)}
        onStoryCreated={(newStory) => {
          setStories((prev) => [newStory, ...prev.filter((s) => s.id !== newStory.id)]);
          setGuestToast(translate(currentLang, 'storyPublishedToast'));
        }}
        currentUser={currentUser}
        currentLang={currentLang}
        onQuotaStateSync={(serverQuota) => applyAuthoritativeQuotaState(serverQuota)}
        onOpenSubscriptions={(msg?: string) => {
          setQuotaAlertMessage(msg || null);
          if (msg) setGuestToast(msg);
          setIsSubscriptionModalOpen(true);
        }}
      />

      <StoryViewerModal
        isOpen={Boolean(storyViewerUsername)}
        groups={storyViewerGroups}
        initialGroupUsername={storyViewerUsername}
        onClose={() => setStoryViewerUsername(null)}
        currentUser={currentUser}
        currentLang={currentLang}
        onStoryDeleted={(storyId) => {
          setStories((prev) => prev.filter((s) => s.id !== storyId));
        }}
        onStoryViewed={(storyId, viewsCount) => {
          setStories((prev) =>
            prev.map((s) => (s.id === storyId ? { ...s, viewsCount } : s))
          );
        }}
      />

      {/* Real Legal Privacy Policy Modal (RGPD & CCPA) */}
      <PrivacyPolicyModal
        isOpen={isGlobalPrivacyOpen}
        onClose={() => setIsGlobalPrivacyOpen(false)}
        currentLang={currentLang}
      />

      {/* Referral & Rewards Modal */}
      <GrowthRewardsModal
        isOpen={isGrowthRewardsOpen}
        onClose={() => setIsGrowthRewardsOpen(false)}
        currentUser={currentUser}
        currentLang={currentLang}
        isGuest={isGuest}
        onRequireAuth={() => {
          setIsGrowthRewardsOpen(false);
          requireGoogleAuth(translate(currentLang, 'requireAuthReferral'));
        }}
        summary={growthSummary}
        pendingReferralCode={pendingReferralCode}
        onClearPendingReferral={() => {
          setPendingReferralCode('');
          try {
            localStorage.removeItem('multiscroll_pending_ref');
          } catch {}
        }}
        onSyncSummary={(nextSummary, serverQuota) => applyEngagementUpdate(nextSummary, serverQuota)}
        onClaimReferralCode={claimReferralCode}
      />

      <OfflineIndicator currentLang={currentLang} />

      {/* Stripe Embedded Checkout Modal (@stripe/stripe-js) */}
      {embeddedCheckoutSession && (
        <div
          role="dialog"
          aria-modal="true"
          data-prevent-swipe="true"
          className="fixed inset-0 z-[90] bg-black/95 backdrop-blur-md flex flex-col p-0 overflow-hidden"
          onClick={() => setEmbeddedCheckoutSession(null)}
        >
          <div
            className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-950 border-0 rounded-none overflow-y-auto flex flex-col text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 bg-gradient-to-r from-indigo-500/20 via-neutral-950 to-neutral-950 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="truncate">{embeddedCheckoutSession.description}</span>
                </div>
                <p className="text-[11px] text-slate-300 mt-0.5 truncate">
                  {formatLocalMoney(
                    embeddedCheckoutSession.amountEur,
                    (embeddedCheckoutSession.localCurrency as any) || 'EUR',
                    { includeEurHint: true }
                  )}{' '}
                  → {PLATFORM_RECIPIENT_LABEL}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEmbeddedCheckoutSession(null)}
                aria-label={translate(currentLang, 'closeBtn')}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 max-h-[80dvh] overflow-y-auto bg-white text-slate-900">
              {embeddedCheckoutError ? (
                <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  {embeddedCheckoutError}
                </div>
              ) : (
                <div ref={embeddedCheckoutMountRef} className="min-h-[320px] flex flex-col justify-center">
                  <div className="flex items-center justify-center gap-2 text-xs text-slate-500 py-8">
                    <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                    <span>Stripe Checkout...</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
