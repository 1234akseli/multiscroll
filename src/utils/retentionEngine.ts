/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { MediaItem, FeedTab } from '../types/feed';
import { classifyPostContentType } from './postClassification';
import { getScopedStorageKey } from './storage';

const RETENTION_STORAGE_KEY = 'multiscroll_session_retention_v1';
const MAX_SEEN_IDS = 3000;
const RETURN_GAP_MS = 10 * 1000; // 10 seconds away marks a fresh returning session

export interface SessionRetentionState {
  lastVisitAt: number;
  previousVisitAt: number | null;
  seenPostIds: string[];
  lastPostId: string | null;
  lastTab: FeedTab | null;
  totalScrollsCount: number;
  dismissedReturnBannerAt: number;
}

export interface ReturnDigest {
  isReturningSession: boolean;
  awayDurationMs: number;
  newPostsSinceLastVisit: number;
  unseenPostsCount: number;
  resumePostId: string | null;
  resumePostTitle: string | null;
}

function getDefaultState(now: number = Date.now()): SessionRetentionState {
  return {
    lastVisitAt: now,
    previousVisitAt: null,
    seenPostIds: [],
    lastPostId: null,
    lastTab: null,
    totalScrollsCount: 0,
    dismissedReturnBannerAt: 0,
  };
}

export function loadRetentionState(): SessionRetentionState {
  if (typeof localStorage === 'undefined') return getDefaultState();
  try {
    const raw = localStorage.getItem(getScopedStorageKey(RETENTION_STORAGE_KEY));
    if (!raw) return getDefaultState();
    const parsed = JSON.parse(raw) as Partial<SessionRetentionState>;
    const now = Date.now();
    return {
      lastVisitAt: typeof parsed.lastVisitAt === 'number' ? parsed.lastVisitAt : now,
      previousVisitAt: typeof parsed.previousVisitAt === 'number' ? parsed.previousVisitAt : null,
      seenPostIds: Array.isArray(parsed.seenPostIds)
        ? parsed.seenPostIds.filter((id): id is string => typeof id === 'string' && id.length > 0).slice(-MAX_SEEN_IDS)
        : [],
      lastPostId: typeof parsed.lastPostId === 'string' ? parsed.lastPostId : null,
      lastTab: typeof parsed.lastTab === 'string' ? (parsed.lastTab as FeedTab) : null,
      totalScrollsCount: typeof parsed.totalScrollsCount === 'number' ? Math.max(0, parsed.totalScrollsCount) : 0,
      dismissedReturnBannerAt:
        typeof parsed.dismissedReturnBannerAt === 'number' ? parsed.dismissedReturnBannerAt : 0,
    };
  } catch {
    return getDefaultState();
  }
}

export function saveRetentionState(state: SessionRetentionState): SessionRetentionState {
  if (typeof localStorage === 'undefined') return state;
  try {
    const normalized: SessionRetentionState = {
      ...state,
      seenPostIds: state.seenPostIds.slice(-MAX_SEEN_IDS),
    };
    localStorage.setItem(getScopedStorageKey(RETENTION_STORAGE_KEY), JSON.stringify(normalized));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('multiscroll_retention_updated', { detail: normalized }));
    }
    return normalized;
  } catch {
    return state;
  }
}

/**
 * Call once per app boot to shift `lastVisitAt` into `previousVisitAt` if the user was away >= 10s.
 */
export function recordVisitStart(now: number = Date.now()): SessionRetentionState {
  const current = loadRetentionState();
  const gap = now - current.lastVisitAt;
  if (gap >= RETURN_GAP_MS) {
    return saveRetentionState({
      ...current,
      previousVisitAt: current.lastVisitAt,
      lastVisitAt: now,
    });
  }
  return saveRetentionState({
    ...current,
    lastVisitAt: now,
  });
}

export function markPostSeen(postId: string, tab?: FeedTab): SessionRetentionState {
  const current = loadRetentionState();
  if (!postId) return current;
  const alreadyLast = current.seenPostIds[current.seenPostIds.length - 1] === postId;
  const deduped = alreadyLast ? current.seenPostIds : [...current.seenPostIds.filter((id) => id !== postId), postId];
  return saveRetentionState({
    ...current,
    seenPostIds: deduped.slice(-MAX_SEEN_IDS),
    lastPostId: postId,
    lastTab: tab ?? current.lastTab,
    totalScrollsCount: alreadyLast ? current.totalScrollsCount : current.totalScrollsCount + 1,
    lastVisitAt: Date.now(),
  });
}

export function countUnseenInList(items: MediaItem[], seenIds: string[]): number {
  if (!items || items.length === 0) return 0;
  const seenSet = new Set(seenIds);
  let count = 0;
  for (const item of items) {
    if (!seenSet.has(item.id)) count += 1;
  }
  return count;
}

export function clearSeenPosts(): SessionRetentionState {
  const current = loadRetentionState();
  return saveRetentionState({
    ...current,
    seenPostIds: [],
  });
}

export function clearSeenPostsForIds(postIds: string[]): SessionRetentionState {
  const current = loadRetentionState();
  if (!Array.isArray(postIds) || postIds.length === 0) return current;
  const targetSet = new Set(
    postIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
  );
  if (targetSet.size === 0) return current;
  const nextSeen = current.seenPostIds.filter((id) => !targetSet.has(id));
  if (nextSeen.length === current.seenPostIds.length) return current;
  return saveRetentionState({
    ...current,
    seenPostIds: nextSeen,
  });
}

export function dismissReturnBanner(now: number = Date.now()): SessionRetentionState {
  const current = loadRetentionState();
  return saveRetentionState({
    ...current,
    dismissedReturnBannerAt: now,
  });
}

export function computeReturnDigest(
  items: MediaItem[],
  state: SessionRetentionState,
  now: number = Date.now()
): ReturnDigest {
  const seenSet = new Set(state.seenPostIds);
  const unseenPostsCount = items.reduce((acc, item) => (seenSet.has(item.id) ? acc : acc + 1), 0);

  const prevVisit = state.previousVisitAt;
  const awayDurationMs = prevVisit ? Math.max(0, state.lastVisitAt - prevVisit) : 0;
  const isReturningSession = Boolean(
    prevVisit &&
      awayDurationMs >= RETURN_GAP_MS &&
      state.dismissedReturnBannerAt < state.lastVisitAt - 1000
  );

  let newPostsSinceLastVisit = 0;
  if (prevVisit) {
    newPostsSinceLastVisit = items.filter((item) => {
      const createdMs = new Date(item.createdAt || 0).getTime();
      return Number.isFinite(createdMs) && createdMs > prevVisit && !seenSet.has(item.id);
    }).length;
  }

  const resumeCandidate = state.lastPostId
    ? items.find((item) => item.id === state.lastPostId) || null
    : null;

  return {
    isReturningSession,
    awayDurationMs,
    newPostsSinceLastVisit,
    unseenPostsCount,
    resumePostId: resumeCandidate ? resumeCandidate.id : null,
    resumePostTitle: resumeCandidate ? resumeCandidate.title || null : null,
  };
}

export function findAlternativeTabsWithUnseen(
  allItems: MediaItem[],
  currentTab: FeedTab,
  seenPostIds: string[]
): Array<{ tab: FeedTab; count: number }> {
  const seenSet = new Set(seenPostIds);
  const counts = new Map<FeedTab, number>();
  for (const item of allItems) {
    if (seenSet.has(item.id)) continue;
    const kind = classifyPostContentType(item);
    const targetTab: FeedTab =
      kind === 'games'
        ? 'games'
        : kind === 'apps'
          ? 'apps'
          : kind === 'camera'
            ? 'camera'
            : kind === 'films'
              ? 'films'
              : kind === 'videos'
                ? 'videos'
                : kind === 'images'
                  ? 'images'
                  : kind === 'gifs'
                    ? 'gifs'
                    : kind === 'music'
                      ? 'music'
                      : kind === 'powerpoint'
                        ? 'powerpoint'
                        : 'foryou';
    if (targetTab === currentTab) continue;
    counts.set(targetTab, (counts.get(targetTab) || 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([tab, count]) => ({ tab, count }))
    .sort((a, b) => b.count - a.count);
}
