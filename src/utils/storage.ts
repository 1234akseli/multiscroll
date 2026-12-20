/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { MediaItem } from '../types/feed';
import { GOOGLE_AVATAR, GUEST_AVATAR, sanitizeAvatar } from './avatars';
import type { AccountGender } from './accountValidation';
import { trainAlgorithmOnline } from './algoTrainer';

export type AuthProvider = 'google' | 'apple' | 'microsoft' | 'pseudo' | 'guest';

export interface UserAccount {
  id: string;
  firebaseUid?: string;
  name: string;
  username: string;
  email?: string;
  avatar: string;
  bannerUrl?: string;
  bio: string;
  signature?: string;
  signatureStyle?: 'minimal' | 'neon_amber' | 'editorial' | 'studio_pro';
  signatureAccent?: string;
  personalizationEnabled?: boolean;
  provider: AuthProvider;
  isLoggedIn: boolean;
  createdAt: string;
  followersCount?: number;
  gender?: AccountGender;
  handleLocked?: boolean;
  displayNameUpdatedAt?: string;
  isOwner?: boolean;
}

export interface UserInterestProfile {
  categories: Record<string, number>;
  tags: Record<string, number>;
  topics: Record<string, number>;
  creators: Record<string, number>;
  mediaTypes: Record<string, number>;
  totalWatchMs: Record<string, number>;
  completionRatios: Record<string, number>;
  quickSkips: Record<string, number>;
  lastWatchPrecisionMs?: Record<string, number>;
  watchSamples?: Record<string, number>;
  replayCounts?: Record<string, number>;
  preferredKeywords?: string[];
  blockedKeywords?: string[];
}

export interface UserAppSettings {
  defaultMuted: boolean;
  autoAdvanceMedia: boolean;
  ecoDataMode: boolean;
  notifyFollowedCreators: boolean;
  notifySeriesReminders: boolean;
  followSystemDarkMode?: boolean;
  offlineFavoritesEnabled?: boolean;
}

export const DEFAULT_APP_SETTINGS: UserAppSettings = {
  defaultMuted: false,
  autoAdvanceMedia: true,
  ecoDataMode: false,
  notifyFollowedCreators: true,
  notifySeriesReminders: true,
  followSystemDarkMode: false,
  offlineFavoritesEnabled: false,
};

export interface WatchProgressEntry {
  seconds: number;
  duration: number;
  updatedAt: number;
}

export interface DailyWatchDayEntry {
  dateKey: string;
  totalMs: number;
  samples: number;
  byPost: Record<string, { ms: number; samples: number }>;
}

export interface WeeklyWatchStatPoint {
  dateKey: string;
  dayLabel: string;
  fullDateLabel: string;
  watchMs: number;
  watchSeconds: number;
  samples: number;
  isToday: boolean;
}

function toLocalDateKey(input: Date | number = new Date()): string {
  const d = typeof input === 'number' ? new Date(input) : input;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const STORAGE_KEYS = {
  USER_ACCOUNT: 'multiscroll_user_account_v3',
  USER_POSTS: 'multiscroll_user_posts_v3',
  BOOKMARKS: 'multiscroll_bookmarks_v1',
  LIKES: 'multiscroll_likes_v1',
  MEEDLIKES: 'multiscroll_meedlikes_v1',
  DISLIKES: 'multiscroll_dislikes_v1',
  REPOSTS: 'multiscroll_reposts_v1',
  REPOST_SNAPSHOTS: 'multiscroll_repost_snapshots_v1',
  COMMENT_LIKES: 'multiscroll_comment_likes_v1',
  FOLLOWING: 'multiscroll_following_v1',
  FOLLOWER_COUNTS: 'multiscroll_follower_counts_v1',
  POST_METRICS: 'multiscroll_post_metrics_v1',
  INTEREST_PROFILE: 'multiscroll_interest_profile_v2',
  PERSONALIZATION_ENABLED: 'multiscroll_personalization_enabled_v1',
  PREFERRED_KEYWORDS: 'multiscroll_preferred_keywords_v1',
  BLOCKED_KEYWORDS: 'multiscroll_blocked_keywords_v1',
  APP_SETTINGS: 'multiscroll_app_settings_v1',
  WATCH_PROGRESS: 'multiscroll_watch_progress_v1',
  DAILY_WATCH_LOG: 'multiscroll_daily_watch_log_v1',
  PENDING_SYNC_IDS: 'multiscroll_pending_sync_post_ids_v1',
  DELETED_POST_IDS: 'multiscroll_deleted_post_ids_v1',
  FEED_PURGED_V4: 'multiscroll_feed_purged_v4_clean',
};

export function getActiveAccountScopeKey(accOverride?: {
  firebaseUid?: string;
  username?: string;
  provider?: string;
  isLoggedIn?: boolean;
  id?: string;
} | null): string {
  try {
    let acc = accOverride;
    if (acc === undefined && typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(STORAGE_KEYS.USER_ACCOUNT);
      acc = raw ? (JSON.parse(raw) as UserAccount) : null;
    }
    if (!acc || !acc.isLoggedIn || acc.provider === 'guest') {
      return 'guest';
    }
    if (acc.firebaseUid && String(acc.firebaseUid).trim()) {
      return `uid_${String(acc.firebaseUid).trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)}`;
    }
    const cleanUname = String(acc.username || '')
      .trim()
      .toLowerCase()
      .replace(/^@+/, '')
      .replace(/[^a-z0-9_-]/g, '');
    if (cleanUname) return `u_${cleanUname.slice(0, 48)}`;
    const cleanId = String(acc.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    return cleanId ? `id_${cleanId.slice(0, 48)}` : 'guest';
  } catch {
    return 'guest';
  }
}

export function getScopedStorageKey(baseKey: string, scopeOverride?: string): string {
  const scope = scopeOverride || getActiveAccountScopeKey();
  return `${baseKey}__${scope}`;
}

function readActiveAccountSafe(): UserAccount | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STORAGE_KEYS.USER_ACCOUNT);
    return raw ? (JSON.parse(raw) as UserAccount) : null;
  } catch {
    return null;
  }
}

export function doesPostBelongToAccount(post: MediaItem, acc: UserAccount | null): boolean {
  if (!post || !acc || !acc.isLoggedIn || acc.provider === 'guest') return false;
  const authObj = post.author;
  if (!authObj) return false;
  if (acc.firebaseUid && authObj.authorUid && String(authObj.authorUid) !== String(acc.firebaseUid)) {
    return false;
  }
  if (acc.firebaseUid && authObj.authorUid && String(authObj.authorUid) === String(acc.firebaseUid)) return true;
  if (acc.id && authObj.authorId && String(authObj.authorId) === String(acc.id)) return true;
  if (authObj.authorUid) return false;
  const placeholderHandles = new Set(['', 'creator', 'invite', 'guest', 'guest_user', 'utilisateur', 'user', 'multiscroll']);
  const postUname = String(authObj.username || '').trim().toLowerCase().replace(/^@+/, '');
  const accUname = String(acc.username || '').trim().toLowerCase().replace(/^@+/, '');
  return Boolean(postUname && accUname && !placeholderHandles.has(postUname) && postUname === accUname);
}

const TOPIC_KEYWORDS: Array<[string, RegExp]> = [
  ['football', /\b(foot|football|soccer|but|goal|mbappe|messi|ronaldo|ligue|fifa|penalty|stade|ballon)\b/i],
  ['sport', /\b(sport|basket|nba|boxe|tennis|f1|course|racing|drift|match|athlete|training|fitness)\b/i],
  ['gaming', /\b(jeu|jeux|game|gaming|arcade|rpg|fps|minecraft|mario|tetris|snake|boss|score|niveau|3d)\b/i],
  ['cinema', /\b(film|cinema|cinéma|movie|thriller|sci-fi|drame|director|réalisateur|oscar|bande-annonce)\b/i],
  ['music', /\b(musique|music|album|vinyle|vinyl|son|song|dj|rap|rock|electro|piano|synth|beat)\b/i],
  ['apps', /\b(appli|app|application|outil|tool|calcul|agenda|note|kanban|productivité|dashboard)\b/i],
  ['3d_ar', /\b(3d|webgl|ar|filtre|filter|caméra|camera|selfie|masque|couronne|visor|hologram)\b/i],
  ['tech', /\b(ia|ai|code|tech|robot|cyber|futur|science|data|serveur|cloud)\b/i],
  ['cooking', /\b(cuisine|chef|recette|cook|kitchen|pizza|burger|restaurant|food)\b/i],
  ['presentation', /\b(ppt|powerpoint|diapo|slide|présentation|deck|cours)\b/i],
];

export function extractSemanticTopics(item: Partial<MediaItem>): string[] {
  const hay = [
    item.title || '',
    item.caption || '',
    item.category || '',
    Array.isArray(item.tags) ? item.tags.join(' ') : '',
    item.gameOrFilmMeta?.genre || '',
    item.customGameConfig?.genre || '',
    item.customAppConfig?.categoryLabel || '',
  ]
    .join(' ')
    .toLowerCase();

  const found = new Set<string>();
  for (const [topic, rx] of TOPIC_KEYWORDS) {
    if (rx.test(hay)) found.add(topic);
  }
  if (item.category === 'films' && ((item.filmDurationMinutes || 0) >= 20 || (item.duration || 0) >= 1200)) {
    found.add('cinema');
  } else if (item.type === 'video') {
    found.add('short_video');
  }
  if (item.customFilterConfig?.threeDFilterPreset || item.customFilterConfig?.is3dBeta || item.customGameConfig?.is3dBeta) {
    found.add('3d_ar');
  }
  return Array.from(found);
}

function ensureFeedCleanPurgeOnce(): void {
  try {
    if (localStorage.getItem(STORAGE_KEYS.FEED_PURGED_V4) === 'done') return;
    localStorage.removeItem(STORAGE_KEYS.USER_POSTS);
    localStorage.removeItem('multiscroll_user_posts_v1');
    localStorage.removeItem('multiscroll_user_posts_clean_v2');
    localStorage.removeItem('multiscroll_user_feed_items_v1');
    localStorage.removeItem(STORAGE_KEYS.BOOKMARKS);
    localStorage.removeItem(STORAGE_KEYS.LIKES);
    localStorage.removeItem(STORAGE_KEYS.POST_METRICS);
    localStorage.removeItem(STORAGE_KEYS.INTEREST_PROFILE);
    localStorage.setItem(STORAGE_KEYS.FEED_PURGED_V4, 'done');
  } catch {
    // ignore storage errors
  }
}
ensureFeedCleanPurgeOnce();

export const DEFAULT_GUEST: UserAccount = {
  id: 'guest_user',
  name: 'Invité',
  username: 'invite',
  avatar: GUEST_AVATAR,
  bio: 'Mode Invité (lecture seule) · Connectez-vous avec Google pour liker, commenter, créer et vous abonner',
  signature: 'Invité · MultiScroll',
  signatureStyle: 'minimal',
  signatureAccent: '#38bdf8',
  personalizationEnabled: true,
  provider: 'guest',
  isLoggedIn: false,
  createdAt: new Date().toISOString(),
  gender: 'unspecified',
  handleLocked: false,
};

export const GOOGLE_PRESET_USER: UserAccount = DEFAULT_GUEST;
export const DEFAULT_USER = DEFAULT_GUEST;

export const storage = {
  getActiveScopeKey(): string {
    return getActiveAccountScopeKey();
  },

  getUserAccount(): UserAccount {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.USER_ACCOUNT);
      if (data) {
        const parsed: UserAccount = JSON.parse(data);
        parsed.avatar = sanitizeAvatar(parsed.avatar, parsed.provider);
        if (parsed.personalizationEnabled === undefined) {
          parsed.personalizationEnabled = this.isPersonalizationEnabled();
        }
        return parsed;
      }
    } catch (e) {
      console.warn('Erreur lecture compte localStorage:', e);
    }
    return DEFAULT_GUEST;
  },

  saveUserAccount(account: UserAccount): void {
    try {
      account.avatar = sanitizeAvatar(account.avatar, account.provider);
      localStorage.setItem(STORAGE_KEYS.USER_ACCOUNT, JSON.stringify(account));
      if (typeof account.personalizationEnabled === 'boolean') {
        this.setPersonalizationEnabled(account.personalizationEnabled);
      }
    } catch (e) {
      console.warn('Erreur sauvegarde compte localStorage:', e);
    }
  },

  clearUserAccount(): void {
    try {
      localStorage.removeItem(STORAGE_KEYS.USER_ACCOUNT);
    } catch (e) {
      console.warn('Erreur suppression compte localStorage:', e);
    }
  },

  isPersonalizationEnabled(): boolean {
    try {
      const key = getScopedStorageKey(STORAGE_KEYS.PERSONALIZATION_ENABLED);
      const raw =
        localStorage.getItem(key) ??
        localStorage.getItem(STORAGE_KEYS.PERSONALIZATION_ENABLED);
      if (raw === 'false') return false;
      return true;
    } catch {
      return true;
    }
  },

  setPersonalizationEnabled(enabled: boolean): void {
    try {
      const key = getScopedStorageKey(STORAGE_KEYS.PERSONALIZATION_ENABLED);
      localStorage.setItem(key, enabled ? 'true' : 'false');
      const acc = this.getUserAccount();
      if (acc && acc.isLoggedIn) {
        localStorage.setItem(
          STORAGE_KEYS.USER_ACCOUNT,
          JSON.stringify({ ...acc, personalizationEnabled: enabled })
        );
      }
      window.dispatchEvent(new CustomEvent('multiscroll_personalization_changed', { detail: { enabled } }));
    } catch {
      // ignore
    }
  },

  resetInterestProfile(): void {
    try {
      localStorage.removeItem(getScopedStorageKey(STORAGE_KEYS.INTEREST_PROFILE));
      localStorage.removeItem(STORAGE_KEYS.INTEREST_PROFILE);
      localStorage.removeItem('multiscroll_interest_profile_v1');
      window.dispatchEvent(new CustomEvent('multiscroll_personalization_changed', { detail: { reset: true } }));
    } catch {
      // ignore
    }
  },

  getWatchProgress(postId: string): WatchProgressEntry | null {
    try {
      const raw =
        localStorage.getItem(getScopedStorageKey(STORAGE_KEYS.WATCH_PROGRESS)) ||
        localStorage.getItem(STORAGE_KEYS.WATCH_PROGRESS);
      if (!raw) return null;
      const map = JSON.parse(raw) as Record<string, WatchProgressEntry>;
      const entry = map[postId];
      if (!entry || typeof entry.seconds !== 'number' || entry.seconds < 2) return null;
      return entry;
    } catch {
      return null;
    }
  },

  saveWatchProgress(postId: string, seconds: number, duration: number): void {
    if (!postId || !Number.isFinite(seconds) || seconds < 0) return;
    try {
      const key = getScopedStorageKey(STORAGE_KEYS.WATCH_PROGRESS);
      const raw = localStorage.getItem(key);
      const map: Record<string, WatchProgressEntry> = raw ? JSON.parse(raw) : {};
      // Clear if within last 3 seconds of video completion
      if (duration > 10 && seconds >= duration - 3) {
        delete map[postId];
      } else {
        map[postId] = { seconds: Math.floor(seconds), duration: Math.floor(duration || 0), updatedAt: Date.now() };
      }
      // Keep most recent 200 entries
      const keys = Object.keys(map);
      if (keys.length > 200) {
        keys
          .sort((a, b) => (map[a]?.updatedAt || 0) - (map[b]?.updatedAt || 0))
          .slice(0, keys.length - 200)
          .forEach((k) => delete map[k]);
      }
      localStorage.setItem(key, JSON.stringify(map));
    } catch {
      // ignore
    }
  },

  getAllWatchProgress(): Record<string, WatchProgressEntry> {
    try {
      const raw = localStorage.getItem(getScopedStorageKey(STORAGE_KEYS.WATCH_PROGRESS));
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  },

  clearWatchProgress(): void {
    try {
      localStorage.removeItem(getScopedStorageKey(STORAGE_KEYS.WATCH_PROGRESS));
    } catch {
      // ignore
    }
  },

  exportUserDataSnapshot(): Record<string, unknown> {
    return {
      exportedAt: new Date().toISOString(),
      account: this.getUserAccount(),
      personalizationEnabled: this.isPersonalizationEnabled(),
      preferredKeywords: this.getPreferredKeywords(),
      blockedKeywords: this.getBlockedKeywords(),
      appSettings: this.getAppSettings(),
      interestProfile: this.getInterestProfile(),
      following: this.getFollowing(),
      bookmarks: this.getBookmarks(),
      likes: this.getLikes(),
      watchProgress: this.getAllWatchProgress(),
      hiddenContentTypes: this.getHiddenContentTypes(),
      offlineFavoritesEnabled: Boolean(this.getAppSettings().offlineFavoritesEnabled),
    };
  },

  getPendingSyncPostIds(): string[] {
    try {
      const raw = localStorage.getItem(getScopedStorageKey(STORAGE_KEYS.PENDING_SYNC_IDS));
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  },

  addPendingSyncPostId(postId: string): void {
    if (!postId) return;
    try {
      const key = getScopedStorageKey(STORAGE_KEYS.PENDING_SYNC_IDS);
      const next = Array.from(new Set([...this.getPendingSyncPostIds(), postId])).slice(-50);
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // ignore
    }
  },

  removePendingSyncPostId(postId: string): void {
    if (!postId) return;
    try {
      const key = getScopedStorageKey(STORAGE_KEYS.PENDING_SYNC_IDS);
      const next = this.getPendingSyncPostIds().filter((id) => id !== postId);
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // ignore
    }
  },

  getDeletedPostIds(): string[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.DELETED_POST_IDS);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.map((x) => String(x || '').trim()).filter(Boolean)
        : [];
    } catch {
      return [];
    }
  },

  addDeletedPostIds(ids: string[]): void {
    if (!Array.isArray(ids) || ids.length === 0) return;
    try {
      const clean = ids.map((id) => String(id || '').trim()).filter(Boolean);
      if (clean.length === 0) return;
      const merged = Array.from(new Set([...this.getDeletedPostIds(), ...clean])).slice(-800);
      localStorage.setItem(STORAGE_KEYS.DELETED_POST_IDS, JSON.stringify(merged));
    } catch {
      // ignore
    }
  },

  removeDeletedPostId(postId: string): void {
    const clean = String(postId || '').trim();
    if (!clean) return;
    try {
      const next = this.getDeletedPostIds().filter((id) => id !== clean);
      localStorage.setItem(STORAGE_KEYS.DELETED_POST_IDS, JSON.stringify(next));
    } catch {
      // ignore
    }
  },

  getUserPosts(): MediaItem[] {
    ensureFeedCleanPurgeOnce();
    const activeAcc = readActiveAccountSafe();
    const scopeKey = getActiveAccountScopeKey(activeAcc);
    if (scopeKey === 'guest') {
      return [];
    }
    const scopedPostsKey = getScopedStorageKey(STORAGE_KEYS.USER_POSTS, scopeKey);
    try {
      let data = localStorage.getItem(scopedPostsKey);
      if (!data) {
        const legacyRaw = localStorage.getItem(STORAGE_KEYS.USER_POSTS);
        if (legacyRaw) {
          const legacyParsed: MediaItem[] = JSON.parse(legacyRaw);
          if (Array.isArray(legacyParsed)) {
            const matching = legacyParsed.filter((p) => doesPostBelongToAccount(p, activeAcc));
            const remaining = legacyParsed.filter((p) => !doesPostBelongToAccount(p, activeAcc));
            localStorage.setItem(scopedPostsKey, JSON.stringify(matching));
            if (remaining.length > 0) {
              localStorage.setItem(STORAGE_KEYS.USER_POSTS, JSON.stringify(remaining));
            } else {
              localStorage.removeItem(STORAGE_KEYS.USER_POSTS);
            }
            data = JSON.stringify(matching);
          }
        }
      }
      if (data) {
        const deletedSet = new Set(this.getDeletedPostIds());
        const posts: MediaItem[] = JSON.parse(data);
        return posts
          .filter((p) => p && p.id && !p.id.startsWith('seed_') && !p.id.startsWith('gen_') && !deletedSet.has(p.id))
          .map((p) => {
            let safeMediaUrl = p.mediaUrl;
            if (!safeMediaUrl || safeMediaUrl.startsWith('blob:')) {
              if (p.posterUrl && !p.posterUrl.startsWith('blob:')) {
                safeMediaUrl = p.posterUrl;
              } else {
                safeMediaUrl = '';
              }
            }
            return {
              ...p,
              mediaUrl: safeMediaUrl,
              posterUrl: p.posterUrl && !p.posterUrl.startsWith('blob:') ? p.posterUrl : undefined,
              author: {
                ...p.author,
                avatar: sanitizeAvatar(p.author?.avatar),
              },
            };
          })
          .filter((p) =>
            Boolean(
              p.mediaUrl ||
                p.type === 'playable_game' ||
                p.type === 'playable_app' ||
                p.type === 'text_post' ||
                p.type === 'presentation' ||
                p.isLive
            )
          );
      }
    } catch (e) {
      console.warn('Erreur lecture posts utilisateur:', e);
    }
    return [];
  },

  clearAllPosts(): void {
    try {
      const scopeKey = getActiveAccountScopeKey();
      localStorage.removeItem(getScopedStorageKey(STORAGE_KEYS.USER_POSTS, scopeKey));
      localStorage.removeItem(getScopedStorageKey(STORAGE_KEYS.BOOKMARKS, scopeKey));
      localStorage.removeItem(getScopedStorageKey(STORAGE_KEYS.LIKES, scopeKey));
      localStorage.removeItem(STORAGE_KEYS.USER_POSTS);
      localStorage.removeItem('multiscroll_user_posts_v1');
      localStorage.removeItem('multiscroll_user_posts_clean_v2');
      localStorage.removeItem('multiscroll_user_feed_items_v1');
      localStorage.removeItem(STORAGE_KEYS.BOOKMARKS);
      localStorage.removeItem(STORAGE_KEYS.LIKES);
      localStorage.removeItem(STORAGE_KEYS.POST_METRICS);
      localStorage.setItem(STORAGE_KEYS.FEED_PURGED_V4, 'done');
    } catch (e) {
      console.warn('Erreur purge posts:', e);
    }
  },

  isLoggedIn(): boolean {
    const acc = this.getUserAccount();
    return Boolean(acc && acc.isLoggedIn && acc.provider !== 'guest');
  },

  saveUserPost(post: MediaItem): void {
    if (getActiveAccountScopeKey() === 'guest') return;
    const existing = this.getUserPosts();
    const updated = [post, ...existing.filter((p) => p.id !== post.id)];
    this.saveUserPosts(updated);
  },

  saveUserPosts(posts: MediaItem[]): void {
    const scopeKey = getActiveAccountScopeKey();
    if (scopeKey === 'guest') return;
    const scopedPostsKey = getScopedStorageKey(STORAGE_KEYS.USER_POSTS, scopeKey);
    const clean = posts.filter((p) => p && p.id && !p.id.startsWith('seed_') && !p.id.startsWith('gen_'));
    const tryWrite = (list: MediaItem[]): boolean => {
      try {
        localStorage.setItem(scopedPostsKey, JSON.stringify(list));
        return true;
      } catch {
        return false;
      }
    };
    if (tryWrite(clean)) return;

    // Quota fallback: strip bulky inline HTML/slides from older entries (keep newest 5 full)
    const compacted = clean.slice(0, 60).map((p, idx) => {
      if (idx < 5) return p;
      const slim: any = { ...p };
      if (slim.customGameConfig?.html && slim.customGameConfig.html.length > 4000) {
        slim.customGameConfig = { ...slim.customGameConfig, html: '' };
      }
      if (slim.customAppConfig?.html && slim.customAppConfig.html.length > 4000) {
        slim.customAppConfig = { ...slim.customAppConfig, html: '' };
      }
      if (typeof slim.posterUrl === 'string' && slim.posterUrl.startsWith('data:') && slim.posterUrl.length > 15000) {
        delete slim.posterUrl;
      }
      return slim as MediaItem;
    });
    for (const cap of [40, 20, 10, 4, 1]) {
      if (tryWrite(compacted.slice(0, cap))) return;
    }
    console.warn('Impossible de sauvegarder les posts localStorage (quota saturé).');
  },

  deleteUserPost(postId: string): void {
    const cleanId = String(postId || '').trim();
    if (!cleanId) return;
    try {
      this.addDeletedPostIds([cleanId]);
      this.removePendingSyncPostId(cleanId);

      const scopeKey = getActiveAccountScopeKey();
      if (scopeKey !== 'guest') {
        const existing = this.getUserPosts();
        const filtered = existing.filter((p) => p.id !== cleanId);
        localStorage.setItem(getScopedStorageKey(STORAGE_KEYS.USER_POSTS, scopeKey), JSON.stringify(filtered));
      }

      const likes = this.getLikes();
      if (likes.includes(cleanId)) {
        this.saveLikes(likes.filter((id) => id !== cleanId));
      }
      const bookmarks = this.getBookmarks();
      if (bookmarks.includes(cleanId)) {
        this.saveBookmarks(bookmarks.filter((id) => id !== cleanId));
      }
      const reposts = this.getReposts();
      if (reposts.includes(cleanId)) {
        this.saveReposts(reposts.filter((id) => id !== cleanId));
      }
      const snapshots = this.getRepostSnapshots();
      if (snapshots[cleanId]) {
        delete snapshots[cleanId];
        localStorage.setItem(getScopedStorageKey(STORAGE_KEYS.REPOST_SNAPSHOTS), JSON.stringify(snapshots));
      }
    } catch (e) {
      console.warn('Erreur suppression post localStorage:', e);
    }
  },

  getBookmarks(): string[] {
    try {
      const data = localStorage.getItem(getScopedStorageKey(STORAGE_KEYS.BOOKMARKS));
      if (data) return JSON.parse(data);
    } catch (e) {
      console.warn('Erreur lecture favoris:', e);
    }
    return [];
  },

  saveBookmarks(ids: string[]): void {
    try {
      localStorage.setItem(getScopedStorageKey(STORAGE_KEYS.BOOKMARKS), JSON.stringify(ids));
    } catch (e) {
      console.warn('Erreur sauvegarde favoris:', e);
    }
  },

  getLikes(): string[] {
    try {
      const data = localStorage.getItem(getScopedStorageKey(STORAGE_KEYS.LIKES));
      if (data) return JSON.parse(data);
    } catch (e) {
      console.warn('Erreur lecture likes:', e);
    }
    return [];
  },

  saveLikes(ids: string[]): void {
    try {
      localStorage.setItem(getScopedStorageKey(STORAGE_KEYS.LIKES), JSON.stringify(ids));
    } catch (e) {
      console.warn('Erreur sauvegarde likes:', e);
    }
  },

  getMeedlikes(): string[] {
    try {
      const data = localStorage.getItem(getScopedStorageKey(STORAGE_KEYS.MEEDLIKES));
      if (data) return JSON.parse(data);
    } catch (e) {
      console.warn('Erreur lecture meedlikes:', e);
    }
    return [];
  },

  saveMeedlikes(ids: string[]): void {
    try {
      localStorage.setItem(getScopedStorageKey(STORAGE_KEYS.MEEDLIKES), JSON.stringify(ids));
    } catch (e) {
      console.warn('Erreur sauvegarde meedlikes:', e);
    }
  },

  getDislikes(): string[] {
    try {
      const data = localStorage.getItem(getScopedStorageKey(STORAGE_KEYS.DISLIKES));
      if (data) return JSON.parse(data);
    } catch (e) {
      console.warn('Erreur lecture dislikes:', e);
    }
    return [];
  },

  saveDislikes(ids: string[]): void {
    try {
      localStorage.setItem(getScopedStorageKey(STORAGE_KEYS.DISLIKES), JSON.stringify(ids));
    } catch (e) {
      console.warn('Erreur sauvegarde dislikes:', e);
    }
  },

  getReposts(): string[] {
    try {
      const data = localStorage.getItem(getScopedStorageKey(STORAGE_KEYS.REPOSTS));
      if (data) {
        const parsed = JSON.parse(data);
        return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
      }
    } catch (e) {
      console.warn('Erreur lecture reposts:', e);
    }
    return [];
  },

  saveReposts(ids: string[]): void {
    try {
      const unique = Array.from(new Set(ids.filter((id) => typeof id === 'string' && id.trim())));
      localStorage.setItem(getScopedStorageKey(STORAGE_KEYS.REPOSTS), JSON.stringify(unique));
    } catch (e) {
      console.warn('Erreur sauvegarde reposts:', e);
    }
  },

  getRepostSnapshots(): Record<string, MediaItem> {
    try {
      const data = localStorage.getItem(getScopedStorageKey(STORAGE_KEYS.REPOST_SNAPSHOTS));
      if (data) {
        const parsed = JSON.parse(data);
        return parsed && typeof parsed === 'object' ? parsed : {};
      }
    } catch {}
    return {};
  },

  getRepostedItems(allFeedItems: MediaItem[] = []): MediaItem[] {
    const deletedSet = new Set(this.getDeletedPostIds());
    const ids = this.getReposts().filter((id) => !deletedSet.has(id));
    if (ids.length === 0) return [];
    const liveById = new Map<string, MediaItem>();
    for (const item of allFeedItems) {
      if (item?.id && !deletedSet.has(item.id)) liveById.set(item.id, item);
    }
    const snapshots = this.getRepostSnapshots();
    const out: MediaItem[] = [];
    for (const id of ids) {
      const found = liveById.get(id) || snapshots[id];
      if (found && !deletedSet.has(found.id)) {
        out.push({ ...found, userReposted: true });
      }
    }
    return out;
  },

  toggleRepost(item: MediaItem): { reposted: boolean; ids: string[] } {
    if (!item?.id) return { reposted: false, ids: this.getReposts() };
    const current = this.getReposts();
    const exists = current.includes(item.id);
    const nextIds = exists
      ? current.filter((id) => id !== item.id)
      : [item.id, ...current.filter((id) => id !== item.id)].slice(0, 200);
    this.saveReposts(nextIds);
    try {
      const snapshots = this.getRepostSnapshots();
      if (exists) {
        delete snapshots[item.id];
      } else {
        snapshots[item.id] = {
          ...item,
          comments: Array.isArray(item.comments) ? item.comments.slice(0, 3) : [],
          userReposted: true,
        };
      }
      localStorage.setItem(getScopedStorageKey(STORAGE_KEYS.REPOST_SNAPSHOTS), JSON.stringify(snapshots));
    } catch {
      // ignore snapshot quota errors
    }
    return { reposted: !exists, ids: nextIds };
  },

  getCommentLikesMap(): Record<string, boolean> {
    try {
      const raw = localStorage.getItem(getScopedStorageKey(STORAGE_KEYS.COMMENT_LIKES));
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  },

  toggleCommentLike(commentId: string): { liked: boolean; map: Record<string, boolean> } {
    const cleanId = String(commentId || '').trim();
    if (!cleanId) return { liked: false, map: this.getCommentLikesMap() };
    const map = { ...this.getCommentLikesMap() };
    const nextLiked = !map[cleanId];
    if (nextLiked) {
      map[cleanId] = true;
    } else {
      delete map[cleanId];
    }
    try {
      localStorage.setItem(getScopedStorageKey(STORAGE_KEYS.COMMENT_LIKES), JSON.stringify(map));
    } catch {}
    return { liked: nextLiked, map };
  },

  getFollowing(): string[] {
    try {
      const data = localStorage.getItem(getScopedStorageKey(STORAGE_KEYS.FOLLOWING));
      if (data) return JSON.parse(data);
    } catch (e) {
      console.warn('Erreur lecture following:', e);
    }
    return [];
  },

  saveFollowing(list: string[]): void {
    try {
      const clean = Array.from(new Set(list.map((u) => String(u || '').trim()).filter(Boolean)));
      localStorage.setItem(getScopedStorageKey(STORAGE_KEYS.FOLLOWING), JSON.stringify(clean));
    } catch (e) {
      console.warn('Erreur sauvegarde following:', e);
    }
  },

  isFollowing(username: string): boolean {
    const list = this.getFollowing();
    const target = String(username || '').trim().toLowerCase().replace(/^@+/, '');
    return list.some((u) => String(u).trim().toLowerCase().replace(/^@+/, '') === target);
  },

  toggleFollow(username: string): boolean {
    try {
      const list = this.getFollowing();
      const targetNorm = String(username || '').trim().toLowerCase().replace(/^@+/, '');
      const isAlreadyFollowing = list.some((u) => String(u).trim().toLowerCase().replace(/^@+/, '') === targetNorm);
      let updated: string[];
      let isNowFollowing: boolean;

      if (isAlreadyFollowing) {
        updated = list.filter((u) => String(u).trim().toLowerCase().replace(/^@+/, '') !== targetNorm);
        isNowFollowing = false;
        this.updateFollowerCount(username, -1);
      } else {
        updated = [...list, username];
        isNowFollowing = true;
        this.updateFollowerCount(username, 1);
      }

      localStorage.setItem(getScopedStorageKey(STORAGE_KEYS.FOLLOWING), JSON.stringify(updated));
      return isNowFollowing;
    } catch (e) {
      console.warn('Erreur toggle follow:', e);
      return false;
    }
  },

  getFollowerCount(username: string, baseNumber: number = 0): number {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.FOLLOWER_COUNTS);
      if (raw) {
        const counts = JSON.parse(raw);
        if (typeof counts[username] === 'number') {
          return counts[username];
        }
      }
    } catch {}
    return baseNumber;
  },

  setFollowerCount(username: string, count: number): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.FOLLOWER_COUNTS);
      const counts = raw ? JSON.parse(raw) : {};
      counts[username] = Math.max(0, count);
      localStorage.setItem(STORAGE_KEYS.FOLLOWER_COUNTS, JSON.stringify(counts));
      window.dispatchEvent(new CustomEvent('multiscroll_followers_updated', { detail: { username, count } }));
    } catch {}
  },

  updateFollowerCount(username: string, delta: number): number {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.FOLLOWER_COUNTS);
      const counts = raw ? JSON.parse(raw) : {};
      const current = typeof counts[username] === 'number' ? counts[username] : 0;
      const updated = Math.max(0, current + delta);
      counts[username] = updated;
      localStorage.setItem(STORAGE_KEYS.FOLLOWER_COUNTS, JSON.stringify(counts));
      return updated;
    } catch {
      return 0;
    }
  },

  formatFollowers(count: number): string {
    if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
    if (count >= 1_000) return `${(count / 1_000).toFixed(1)}k`;
    return count.toString();
  },

  getPostMetrics(
    id: string,
    _baseLikes: number = 0,
    _isUserUploaded: boolean = false
  ): { views: number; impressions: number; tier: 'cold_testing' | 'stalled_low_interest' | 'viral_boosted' | 'evergreen' } {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.POST_METRICS);
      const metrics = raw ? JSON.parse(raw) : {};
      if (metrics[id]) {
        return metrics[id];
      }
    } catch {}
    return {
      views: 0,
      impressions: 0,
      tier: 'cold_testing' as const,
    };
  },

  recordPostImpression(
    id: string,
    currentLikes: number,
    isUserUploaded: boolean = false
  ): { views: number; impressions: number; tier: 'cold_testing' | 'stalled_low_interest' | 'viral_boosted' | 'evergreen' } {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.POST_METRICS);
      const metrics = raw ? JSON.parse(raw) : {};
      const current = metrics[id] || this.getPostMetrics(id, currentLikes, isUserUploaded);

      const nextImpressions = (current.impressions || 0) + 1;
      const nextViews = (current.views || 0) + 1;

      let nextTier: 'cold_testing' | 'stalled_low_interest' | 'viral_boosted' | 'evergreen' = 'cold_testing';
      if (currentLikes > 0 && nextViews > 5) {
        nextTier = 'viral_boosted';
      } else if (nextImpressions >= 3 && currentLikes === 0) {
        nextTier = 'stalled_low_interest';
      }

      const updated = {
        views: nextViews,
        impressions: nextImpressions,
        tier: nextTier,
      };

      metrics[id] = updated;
      localStorage.setItem(STORAGE_KEYS.POST_METRICS, JSON.stringify(metrics));
      return updated;
    } catch {
      return { views: 1, impressions: 1, tier: 'cold_testing' };
    }
  },

  formatViews(count: number): string {
    if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
    if (count >= 1_000) return `${(count / 1_000).toFixed(1)}k`;
    return count.toString();
  },

  getInterestProfile(): UserInterestProfile {
    const empty: UserInterestProfile = {
      categories: {},
      tags: {},
      topics: {},
      creators: {},
      mediaTypes: {},
      totalWatchMs: {},
      completionRatios: {},
      quickSkips: {},
      lastWatchPrecisionMs: {},
      watchSamples: {},
      replayCounts: {},
      preferredKeywords: this.getPreferredKeywords(),
      blockedKeywords: this.getBlockedKeywords(),
    };
    try {
      const raw = localStorage.getItem(getScopedStorageKey(STORAGE_KEYS.INTEREST_PROFILE));
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          categories: parsed.categories || {},
          tags: parsed.tags || {},
          topics: parsed.topics || {},
          creators: parsed.creators || {},
          mediaTypes: parsed.mediaTypes || {},
          totalWatchMs: parsed.totalWatchMs || {},
          completionRatios: parsed.completionRatios || {},
          quickSkips: parsed.quickSkips || {},
          lastWatchPrecisionMs: parsed.lastWatchPrecisionMs || {},
          watchSamples: parsed.watchSamples || {},
          replayCounts: parsed.replayCounts || {},
          preferredKeywords: this.getPreferredKeywords(),
          blockedKeywords: this.getBlockedKeywords(),
        };
      }
    } catch {}
    return empty;
  },

  saveInterestProfile(profile: UserInterestProfile): void {
    try {
      localStorage.setItem(getScopedStorageKey(STORAGE_KEYS.INTEREST_PROFILE), JSON.stringify(profile));
    } catch {
      // ignore quota errors
    }
  },

  recordInterestSignal(
    item: MediaItem,
    signal:
      | 'like'
      | 'unlike'
      | 'meedlike'
      | 'unmeedlike'
      | 'dislike'
      | 'undislike'
      | 'bookmark'
      | 'unbookmark'
      | 'comment'
      | 'share'
      | 'follow'
      | 'dwell_engaged'
      | 'dwell_heartbeat'
      | 'dwell_skip'
      | 'watch_complete'
      | 'watch_replay',
    dwellMs: number = 0,
    completionRatio?: number
  ): void {
    // Preserve 0.001ms (sub-millisecond) timing precision and always record daily watch time
    const exactMs =
      typeof dwellMs === 'number' && Number.isFinite(dwellMs) && dwellMs > 0
        ? Math.min(300000, Math.round(dwellMs * 1000) / 1000)
        : 0;

    if (exactMs > 0 && item?.id) {
      this.recordDailyWatchMs(item.id, exactMs);
    }

    if (!this.isPersonalizationEnabled()) return;
    try {
      const profile = this.getInterestProfile();
      if (!profile.lastWatchPrecisionMs) profile.lastWatchPrecisionMs = {};
      if (!profile.watchSamples) profile.watchSamples = {};
      if (!profile.replayCounts) profile.replayCounts = {};

      const clamp = (val: number) => Math.max(-45, Math.min(140, Math.round(val * 1000) / 1000));
      const bump = (map: Record<string, number>, key: string | undefined, delta: number) => {
        if (!key) return;
        const norm = key.toLowerCase();
        map[norm] = clamp((map[norm] || 0) + delta);
      };

      const weightMap: Record<string, { cat: number; tag: number; topic: number; creator: number; type: number }> = {
        like: { cat: 8.5, tag: 6.5, topic: 10.5, creator: 10.5, type: 5.5 },
        unlike: { cat: -6, tag: -4, topic: -7, creator: -8, type: -2 },
        meedlike: { cat: 2.5, tag: 1.5, topic: 2.5, creator: 2.0, type: 1.5 },
        unmeedlike: { cat: -1.5, tag: -1, topic: -1.5, creator: -1.5, type: -0.5 },
        dislike: { cat: -10, tag: -7, topic: -11, creator: -12, type: -5 },
        undislike: { cat: 5, tag: 3.5, topic: 5.5, creator: 6, type: 2.5 },
        bookmark: { cat: 12.5, tag: 8.5, topic: 14.5, creator: 12.5, type: 7.5 },
        unbookmark: { cat: -8, tag: -5, topic: -9, creator: -8, type: -3 },
        comment: { cat: 10.5, tag: 7.5, topic: 11.5, creator: 9.5, type: 5.5 },
        share: { cat: 11.5, tag: 7.5, topic: 12.5, creator: 10.5, type: 6.5 },
        follow: { cat: 6.5, tag: 4.5, topic: 8.5, creator: 26, type: 3.5 },
        dwell_heartbeat: { cat: 2.1, tag: 1.5, topic: 2.6, creator: 2.4, type: 1.7 },
        dwell_engaged: { cat: 7.2, tag: 5.0, topic: 8.8, creator: 8.4, type: 5.8 },
        watch_complete: { cat: 12.0, tag: 8.0, topic: 14.0, creator: 12.0, type: 10.5 },
        watch_replay: { cat: 14.0, tag: 9.5, topic: 16.5, creator: 14.5, type: 12.0 },
        dwell_skip: { cat: -5.2, tag: -3.6, topic: -6.5, creator: -7.2, type: -3.6 },
      };

      const w = weightMap[signal];
      if (!w) return;

      // Dynamic continuous intensity multiplier driven by sub-millisecond dwell & completion even without likes
      let multiplier = 1;
      if (signal === 'dwell_skip') {
        multiplier = exactMs > 0 && exactMs < 650 ? 1.75 : exactMs < 1200 ? 1.3 : 1.0;
      } else if (signal === 'dwell_heartbeat') {
        multiplier = exactMs > 0 ? Math.min(2.0, Math.max(0.5, exactMs / 3000)) : 0.65;
      } else if (signal === 'dwell_engaged') {
        multiplier = exactMs > 0 ? Math.min(2.8, Math.max(0.9, exactMs / 3600)) : 1;
      } else if (signal === 'watch_complete') {
        multiplier = typeof completionRatio === 'number' && completionRatio >= 0.98 ? 1.3 : 1;
      }

      bump(profile.categories, item.category, w.cat * multiplier);
      bump(profile.creators, item.author?.username, w.creator * multiplier);
      const formatKey =
        item.category === 'films' && ((item.filmDurationMinutes || 0) >= 20 || (item.duration || 0) >= 1200)
          ? 'film'
          : item.type;
      bump(profile.mediaTypes, formatKey, w.type * multiplier);

      if (Array.isArray(item.tags)) {
        item.tags.slice(0, 6).forEach((t) => bump(profile.tags, t, w.tag * multiplier));
      }

      const semanticTopics = extractSemanticTopics(item);
      semanticTopics.forEach((topic) => bump(profile.topics, topic, w.topic * multiplier));

      if (exactMs > 0) {
        const prevTotal = profile.totalWatchMs[item.id] || 0;
        profile.totalWatchMs[item.id] = Math.min(
          600000,
          Math.round((prevTotal + exactMs) * 1000) / 1000
        );
        profile.lastWatchPrecisionMs[item.id] = exactMs;
        profile.watchSamples[item.id] = (profile.watchSamples[item.id] || 0) + 1;
      }
      if (typeof completionRatio === 'number' && Number.isFinite(completionRatio)) {
        const clampedRatio = Math.max(0, Math.min(1, Math.round(completionRatio * 10000) / 10000));
        profile.completionRatios[item.id] = Math.max(profile.completionRatios[item.id] || 0, clampedRatio);
      }
      if (signal === 'dwell_skip') {
        profile.quickSkips[item.id] = (profile.quickSkips[item.id] || 0) + 1;
      }
      if (signal === 'watch_replay') {
        profile.replayCounts[item.id] = (profile.replayCounts[item.id] || 0) + 1;
      }

      localStorage.setItem(getScopedStorageKey(STORAGE_KEYS.INTEREST_PROFILE), JSON.stringify(profile));
      const userAccount = this.getUserAccount();
      const following = this.getFollowing();
      const authorUsername = (item.author?.username || '').trim();
      trainAlgorithmOnline(
        {
          item,
          topics: semanticTopics,
          profile,
          signal,
          dwellMs: exactMs,
          completionRatio,
          isFollowedAuthor: Boolean(authorUsername && following.includes(authorUsername)),
          predictedScore: item.algorithmAffinity,
        },
        userAccount?.isLoggedIn && userAccount.provider !== 'guest'
          ? { uid: userAccount.firebaseUid || userAccount.id, username: userAccount.username }
          : undefined
      );
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('multiscroll_interest_signal', {
            detail: { signal, itemId: item.id, exactWatchMs: exactMs, profile },
          })
        );
      }
    } catch {}
  },

  getHiddenContentTypes(): string[] {
    try {
      const raw = localStorage.getItem(getScopedStorageKey('multiscroll_hidden_content_types_v1'));
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  },

  saveHiddenContentTypes(types: string[], maxHideAllowed: number = 9): string[] {
    const unique = Array.from(new Set(types.filter((t) => typeof t === 'string')));
    const clamped = unique.slice(0, Math.max(0, maxHideAllowed));
    try {
      localStorage.setItem(getScopedStorageKey('multiscroll_hidden_content_types_v1'), JSON.stringify(clamped));
    } catch {
      // ignore
    }
    return clamped;
  },

  normalizeKeywordList(list: string[]): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of list) {
      const cleaned = String(raw || '')
        .replace(/^#+/, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 40);
      if (cleaned.length < 2) continue;
      const fold = cleaned
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      if (seen.has(fold)) continue;
      seen.add(fold);
      out.push(cleaned);
      if (out.length >= 40) break;
    }
    return out;
  },

  getPreferredKeywords(): string[] {
    try {
      const raw = localStorage.getItem(getScopedStorageKey(STORAGE_KEYS.PREFERRED_KEYWORDS));
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? this.normalizeKeywordList(parsed) : [];
    } catch {
      return [];
    }
  },

  setPreferredKeywords(keywords: string[]): string[] {
    const normalized = this.normalizeKeywordList(keywords);
    try {
      localStorage.setItem(
        getScopedStorageKey(STORAGE_KEYS.PREFERRED_KEYWORDS),
        JSON.stringify(normalized)
      );
      window.dispatchEvent(
        new CustomEvent('multiscroll_personalization_changed', {
          detail: { preferredKeywords: normalized },
        })
      );
    } catch {
      // ignore
    }
    return normalized;
  },

  addPreferredKeyword(keyword: string): string[] {
    const clean = this.normalizeKeywordList([keyword]);
    if (clean.length === 0) return this.getPreferredKeywords();
    const fold = clean[0].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const blocked = this.getBlockedKeywords();
    const filteredBlocked = blocked.filter(
      (b) => b.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') !== fold
    );
    if (filteredBlocked.length !== blocked.length) {
      this.setBlockedKeywords(filteredBlocked);
    }
    return this.setPreferredKeywords([...this.getPreferredKeywords(), clean[0]]);
  },

  removePreferredKeyword(keyword: string): string[] {
    const fold = String(keyword || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return this.setPreferredKeywords(
      this.getPreferredKeywords().filter(
        (k) => k.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') !== fold
      )
    );
  },

  getBlockedKeywords(): string[] {
    try {
      const raw = localStorage.getItem(getScopedStorageKey(STORAGE_KEYS.BLOCKED_KEYWORDS));
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? this.normalizeKeywordList(parsed) : [];
    } catch {
      return [];
    }
  },

  setBlockedKeywords(keywords: string[]): string[] {
    const normalized = this.normalizeKeywordList(keywords);
    try {
      localStorage.setItem(
        getScopedStorageKey(STORAGE_KEYS.BLOCKED_KEYWORDS),
        JSON.stringify(normalized)
      );
      window.dispatchEvent(
        new CustomEvent('multiscroll_personalization_changed', {
          detail: { blockedKeywords: normalized },
        })
      );
    } catch {
      // ignore
    }
    return normalized;
  },

  addBlockedKeyword(keyword: string): string[] {
    const clean = this.normalizeKeywordList([keyword]);
    if (clean.length === 0) return this.getBlockedKeywords();
    const fold = clean[0].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const preferred = this.getPreferredKeywords();
    const filteredPreferred = preferred.filter(
      (p) => p.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') !== fold
    );
    if (filteredPreferred.length !== preferred.length) {
      this.setPreferredKeywords(filteredPreferred);
    }
    return this.setBlockedKeywords([...this.getBlockedKeywords(), clean[0]]);
  },

  removeBlockedKeyword(keyword: string): string[] {
    const fold = String(keyword || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return this.setBlockedKeywords(
      this.getBlockedKeywords().filter(
        (k) => k.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') !== fold
      )
    );
  },

  getAppSettings(): UserAppSettings {
    let ecoFallback = false;
    let followSysFallback = false;
    try {
      ecoFallback = localStorage.getItem('multiscroll_save_data_v1') === '1';
      followSysFallback = localStorage.getItem('multiscroll_follow_system_dark_v1') === '1';
    } catch {}
    try {
      const raw = localStorage.getItem(getScopedStorageKey(STORAGE_KEYS.APP_SETTINGS));
      if (!raw) {
        return {
          ...DEFAULT_APP_SETTINGS,
          ecoDataMode: ecoFallback,
          followSystemDarkMode: followSysFallback,
        };
      }
      const parsed = JSON.parse(raw);
      return {
        defaultMuted: Boolean(parsed?.defaultMuted),
        autoAdvanceMedia: parsed?.autoAdvanceMedia !== false,
        ecoDataMode: typeof parsed?.ecoDataMode === 'boolean' ? parsed.ecoDataMode : ecoFallback,
        notifyFollowedCreators: parsed?.notifyFollowedCreators !== false,
        notifySeriesReminders: parsed?.notifySeriesReminders !== false,
        followSystemDarkMode:
          typeof parsed?.followSystemDarkMode === 'boolean'
            ? parsed.followSystemDarkMode
            : followSysFallback,
        offlineFavoritesEnabled: Boolean(parsed?.offlineFavoritesEnabled),
      };
    } catch {
      return {
        ...DEFAULT_APP_SETTINGS,
        ecoDataMode: ecoFallback,
        followSystemDarkMode: followSysFallback,
        offlineFavoritesEnabled: false,
      };
    }
  },

  saveAppSettings(partial: Partial<UserAppSettings>): UserAppSettings {
    const merged: UserAppSettings = {
      ...this.getAppSettings(),
      ...partial,
    };
    try {
      localStorage.setItem(getScopedStorageKey(STORAGE_KEYS.APP_SETTINGS), JSON.stringify(merged));
      if (typeof partial.ecoDataMode === 'boolean') {
        localStorage.setItem('multiscroll_save_data_v1', merged.ecoDataMode ? '1' : '0');
      }
      window.dispatchEvent(new CustomEvent('multiscroll_settings_changed', { detail: merged }));
    } catch {
      // ignore
    }
    return merged;
  },

  getDailyWatchLog(): Record<string, DailyWatchDayEntry> {
    try {
      const raw = localStorage.getItem(getScopedStorageKey(STORAGE_KEYS.DAILY_WATCH_LOG));
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, DailyWatchDayEntry>) : {};
    } catch {
      return {};
    }
  },

  recordDailyWatchMs(postId: string, ms: number): void {
    if (!postId || typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return;
    const clampedMs = Math.min(300000, Math.round(ms * 1000) / 1000);
    if (clampedMs <= 0) return;
    try {
      const dateKey = toLocalDateKey(new Date());
      const log = { ...this.getDailyWatchLog() };
      const existingDay: DailyWatchDayEntry = log[dateKey] || {
        dateKey,
        totalMs: 0,
        samples: 0,
        byPost: {},
      };
      const existingPost = existingDay.byPost?.[postId] || { ms: 0, samples: 0 };
      const nextByPost = {
        ...(existingDay.byPost || {}),
        [postId]: {
          ms: Math.round((existingPost.ms + clampedMs) * 1000) / 1000,
          samples: existingPost.samples + 1,
        },
      };
      log[dateKey] = {
        dateKey,
        totalMs: Math.round((existingDay.totalMs + clampedMs) * 1000) / 1000,
        samples: (existingDay.samples || 0) + 1,
        byPost: nextByPost,
      };

      // Keep only the most recent 35 days
      const sortedDates = Object.keys(log).sort();
      if (sortedDates.length > 35) {
        sortedDates.slice(0, sortedDates.length - 35).forEach((oldKey) => {
          delete log[oldKey];
        });
      }

      localStorage.setItem(getScopedStorageKey(STORAGE_KEYS.DAILY_WATCH_LOG), JSON.stringify(log));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('multiscroll_watch_stats_updated', {
            detail: { postId, dateKey, ms: clampedMs },
          })
        );
      }
    } catch {
      // ignore quota errors
    }
  },

  getWeeklyWatchStats(options?: { postId?: string; days?: number; locale?: string }): WeeklyWatchStatPoint[] {
    const days = Math.max(1, Math.min(30, options?.days ?? 7));
    const postId = options?.postId;
    const locale = options?.locale || 'fr';

    const log = this.getDailyWatchLog();
    const profile = this.getInterestProfile();
    const watchProgress = this.getAllWatchProgress();

    const now = new Date();
    const todayKey = toLocalDateKey(now);

    let shortDayFmt: Intl.DateTimeFormat;
    let fullDateFmt: Intl.DateTimeFormat;
    try {
      shortDayFmt = new Intl.DateTimeFormat(locale, { weekday: 'short' });
      fullDateFmt = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' });
    } catch {
      shortDayFmt = new Intl.DateTimeFormat('fr', { weekday: 'short' });
      fullDateFmt = new Intl.DateTimeFormat('fr', { weekday: 'short', day: 'numeric', month: 'short' });
    }

    const points: WeeklyWatchStatPoint[] = [];
    const indexByDate = new Map<string, number>();

    for (let offset = days - 1; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const dateKey = toLocalDateKey(d);
      const dayEntry = log[dateKey];

      let watchMs = 0;
      let samples = 0;
      if (postId) {
        const postEntry = dayEntry?.byPost?.[postId];
        watchMs = postEntry?.ms || 0;
        samples = postEntry?.samples || 0;
      } else {
        watchMs = dayEntry?.totalMs || 0;
        samples = dayEntry?.samples || 0;
      }

      const rawShort = shortDayFmt.format(d).replace(/\.$/, '');
      const dayLabel = rawShort.charAt(0).toUpperCase() + rawShort.slice(1);
      const fullDateLabel = fullDateFmt.format(d);

      indexByDate.set(dateKey, points.length);
      points.push({
        dateKey,
        dayLabel,
        fullDateLabel,
        watchMs,
        watchSeconds: Math.round((watchMs / 1000) * 10) / 10,
        samples,
        isToday: dateKey === todayKey,
      });
    }

    // Real fallback from previously recorded watchProgress / totalWatchMs if daily log has no entries yet
    const totalDailyMs = points.reduce((sum, p) => sum + p.watchMs, 0);
    if (totalDailyMs === 0) {
      if (postId) {
        const wp = watchProgress[postId];
        const recordedProfileMs = profile.totalWatchMs?.[postId] || 0;
        const wpMs = wp && wp.seconds > 0 ? wp.seconds * 1000 : 0;
        const bestMs = Math.max(recordedProfileMs, wpMs);
        if (bestMs > 0) {
          const wpKey = wp?.updatedAt ? toLocalDateKey(wp.updatedAt) : todayKey;
          const targetIdx = indexByDate.has(wpKey) ? indexByDate.get(wpKey)! : points.length - 1;
          points[targetIdx].watchMs = Math.round(bestMs * 1000) / 1000;
          points[targetIdx].watchSeconds = Math.round((bestMs / 1000) * 10) / 10;
          points[targetIdx].samples = Math.max(1, profile.watchSamples?.[postId] || 1);
        }
      } else {
        let attributedAny = false;
        for (const [wpId, wp] of Object.entries(watchProgress)) {
          if (!wp || wp.seconds <= 0 || !wp.updatedAt) continue;
          const wpKey = toLocalDateKey(wp.updatedAt);
          const targetIdx = indexByDate.get(wpKey);
          if (targetIdx !== undefined) {
            const ms = Math.max(profile.totalWatchMs?.[wpId] || 0, wp.seconds * 1000);
            points[targetIdx].watchMs += ms;
            points[targetIdx].watchSeconds = Math.round((points[targetIdx].watchMs / 1000) * 10) / 10;
            points[targetIdx].samples += Math.max(1, profile.watchSamples?.[wpId] || 1);
            attributedAny = true;
          }
        }
        if (!attributedAny) {
          const totalProfileMs = Object.values(profile.totalWatchMs || {}).reduce(
            (sum, v) => sum + (typeof v === 'number' && Number.isFinite(v) ? v : 0),
            0
          );
          if (totalProfileMs > 0 && points.length > 0) {
            const last = points[points.length - 1];
            last.watchMs = Math.round(totalProfileMs * 1000) / 1000;
            last.watchSeconds = Math.round((totalProfileMs / 1000) * 10) / 10;
            last.samples = Math.max(
              1,
              Object.values(profile.watchSamples || {}).reduce((s, v) => s + (v || 0), 0)
            );
          }
        }
      }
    }

    return points;
  },
};
