/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { MediaItem } from '../types/feed';
import type { UserInterestProfile } from './storage';

const SELF_TRAIN_STORAGE_KEY = 'multiscroll_algo_self_train_v1';

export type AlgoSignalType =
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
  | 'watch_replay';

export interface AlgoWeightsVector {
  category: number;
  format: number;
  creator: number;
  tags: number;
  topics: number;
  freshness: number;
  viral: number;
  follow: number;
  durationMatch: number;
}

export interface AlgoOutcomeSample {
  id: string;
  category: string;
  creator: string;
  topics: string[];
  reward: number;
  predictedScore: number;
  ts: number;
}

export interface SelfTrainingAlgoState {
  version: number;
  weights: AlgoWeightsVector;
  preferredDurationSec: number;
  explorationRate: number;
  trainingSamples: number;
  accuracyEma: number;
  generationEpoch: number;
  lastTrainedAt: number;
  recentOutcomes: AlgoOutcomeSample[];
  globalPostAdjustments: Record<string, number>;
}

const DEFAULT_WEIGHTS: AlgoWeightsVector = {
  category: 1.0,
  format: 1.0,
  creator: 1.05,
  tags: 1.0,
  topics: 1.15,
  freshness: 1.0,
  viral: 1.0,
  follow: 1.1,
  durationMatch: 1.0,
};

function getDefaultAlgoState(now: number = Date.now()): SelfTrainingAlgoState {
  return {
    version: 1,
    weights: { ...DEFAULT_WEIGHTS },
    preferredDurationSec: 25,
    explorationRate: 0.1,
    trainingSamples: 0,
    accuracyEma: 0.68,
    generationEpoch: 1,
    lastTrainedAt: now,
    recentOutcomes: [],
    globalPostAdjustments: {},
  };
}

function clampWeight(val: number, min = 0.35, max = 2.8): number {
  if (!Number.isFinite(val)) return 1.0;
  return Math.round(Math.max(min, Math.min(max, val)) * 1000) / 1000;
}

export function loadSelfTrainingModel(): SelfTrainingAlgoState {
  if (typeof localStorage === 'undefined') return getDefaultAlgoState();
  try {
    const raw = localStorage.getItem(SELF_TRAIN_STORAGE_KEY);
    if (!raw) return getDefaultAlgoState();
    const parsed = JSON.parse(raw) as Partial<SelfTrainingAlgoState>;
    const w = parsed.weights || ({} as Partial<AlgoWeightsVector>);
    return {
      version: 1,
      weights: {
        category: clampWeight(w.category ?? DEFAULT_WEIGHTS.category),
        format: clampWeight(w.format ?? DEFAULT_WEIGHTS.format),
        creator: clampWeight(w.creator ?? DEFAULT_WEIGHTS.creator),
        tags: clampWeight(w.tags ?? DEFAULT_WEIGHTS.tags),
        topics: clampWeight(w.topics ?? DEFAULT_WEIGHTS.topics),
        freshness: clampWeight(w.freshness ?? DEFAULT_WEIGHTS.freshness),
        viral: clampWeight(w.viral ?? DEFAULT_WEIGHTS.viral),
        follow: clampWeight(w.follow ?? DEFAULT_WEIGHTS.follow),
        durationMatch: clampWeight(w.durationMatch ?? DEFAULT_WEIGHTS.durationMatch),
      },
      preferredDurationSec:
        typeof parsed.preferredDurationSec === 'number' && parsed.preferredDurationSec > 2
          ? Math.min(3600, parsed.preferredDurationSec)
          : 25,
      explorationRate:
        typeof parsed.explorationRate === 'number'
          ? Math.max(0.06, Math.min(0.24, parsed.explorationRate))
          : 0.1,
      trainingSamples: Math.max(0, Math.floor(Number(parsed.trainingSamples) || 0)),
      accuracyEma:
        typeof parsed.accuracyEma === 'number'
          ? Math.max(0.1, Math.min(0.99, parsed.accuracyEma))
          : 0.68,
      generationEpoch: Math.max(1, Math.floor(Number(parsed.generationEpoch) || 1)),
      lastTrainedAt: typeof parsed.lastTrainedAt === 'number' ? parsed.lastTrainedAt : Date.now(),
      recentOutcomes: Array.isArray(parsed.recentOutcomes)
        ? parsed.recentOutcomes.slice(-28)
        : [],
      globalPostAdjustments:
        parsed.globalPostAdjustments && typeof parsed.globalPostAdjustments === 'object'
          ? parsed.globalPostAdjustments
          : {},
    };
  } catch {
    return getDefaultAlgoState();
  }
}

export function saveSelfTrainingModel(state: SelfTrainingAlgoState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SELF_TRAIN_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function computeSignalReward(
  signal: AlgoSignalType,
  dwellMs: number = 0,
  completionRatio?: number
): number {
  switch (signal) {
    case 'dwell_skip':
      if (dwellMs > 0 && dwellMs < 700) return -1.35;
      if (dwellMs > 0 && dwellMs < 1300) return -1.05;
      return -0.85;
    case 'unlike':
      return -0.75;
    case 'meedlike':
      return 0.25;
    case 'unmeedlike':
      return -0.15;
    case 'dislike':
      return -1.1;
    case 'undislike':
      return 0.35;
    case 'unbookmark':
      return -0.85;
    case 'dwell_heartbeat':
      return Math.min(0.55, Math.max(0.15, (dwellMs || 1800) / 7000));
    case 'dwell_engaged': {
      const ratioBoost = typeof completionRatio === 'number' ? completionRatio * 0.45 : 0;
      return Math.min(1.0, Math.max(0.42, (dwellMs || 3000) / 9000 + ratioBoost));
    }
    case 'watch_complete':
      return 1.15;
    case 'watch_replay':
      return 1.3;
    case 'like':
      return 0.95;
    case 'comment':
      return 1.05;
    case 'share':
      return 1.15;
    case 'bookmark':
      return 1.2;
    case 'follow':
      return 1.25;
    default:
      return 0;
  }
}

export interface AlgoTrainPayload {
  item: MediaItem;
  topics: string[];
  profile: UserInterestProfile;
  signal: AlgoSignalType;
  dwellMs?: number;
  completionRatio?: number;
  isFollowedAuthor?: boolean;
  predictedScore?: number;
}

const pendingServerTrainingEvents: Array<{
  postId: string;
  category: string;
  type: string;
  authorUsername: string;
  topics: string[];
  reward: number;
  signal: string;
  dwellMs: number;
  completionRatio?: number;
  predictedScore: number;
  durationSec: number;
  builtBySixAIs: boolean;
  studioMode?: 'game' | 'app' | 'filter';
}> = [];
let flushTrainTimer: number | undefined;

export function flushPendingAlgoTrainingToServer(userIdentity?: { uid?: string; username?: string }): void {
  if (typeof fetch === 'undefined' || pendingServerTrainingEvents.length === 0) return;
  const batch = pendingServerTrainingEvents.splice(0, 20);
  const model = loadSelfTrainingModel();
  fetch('/api/algo/train', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      uid: userIdentity?.uid || '',
      username: userIdentity?.username || '',
      clientWeights: model.weights,
      preferredDurationSec: model.preferredDurationSec,
      events: batch,
    }),
  })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (data?.success && data.postAdjustments && typeof data.postAdjustments === 'object') {
        mergeGlobalPostAdjustments(data.postAdjustments);
      }
    })
    .catch(() => {
      // keep local training intact offline
    });
}

export function mergeGlobalPostAdjustments(adjustments: Record<string, number>): void {
  if (!adjustments || typeof adjustments !== 'object') return;
  const entries = Object.entries(adjustments).filter(
    ([k, v]) => Boolean(k) && typeof v === 'number' && Number.isFinite(v)
  );
  if (entries.length === 0) return;
  const current = loadSelfTrainingModel();
  const next: Record<string, number> = { ...current.globalPostAdjustments };
  for (const [k, v] of entries) {
    next[k] = Math.round(Math.max(-18, Math.min(18, v)) * 100) / 100;
  }
  const keys = Object.keys(next);
  if (keys.length > 400) {
    const trimmed: Record<string, number> = {};
    for (const k of keys.slice(-400)) {
      trimmed[k] = next[k];
    }
    current.globalPostAdjustments = trimmed;
  } else {
    current.globalPostAdjustments = next;
  }
  saveSelfTrainingModel(current);
}

export function trainAlgorithmOnline(
  payload: AlgoTrainPayload,
  userIdentity?: { uid?: string; username?: string }
): SelfTrainingAlgoState {
  const {
    item,
    topics,
    profile,
    signal,
    dwellMs = 0,
    completionRatio,
    isFollowedAuthor = false,
    predictedScore = item.algorithmAffinity ?? 55,
  } = payload;

  const reward = computeSignalReward(signal, dwellMs, completionRatio);
  const state = loadSelfTrainingModel();
  if (reward === 0) return state;

  const cat = (item.category || '').toLowerCase();
  const formatKey =
    item.category === 'films' && ((item.filmDurationMinutes || 0) >= 20 || (item.duration || 0) >= 1200)
      ? 'film'
      : (item.type || '').toLowerCase();
  const creator = (item.author?.username || '').toLowerCase();

  // Feature activations [0..1] indicating which signals drove showing this post
  const catAct = cat && (profile.categories[cat] || 0) > 0 ? Math.min(1, (profile.categories[cat] || 0) / 20) : 0.2;
  const formatAct = formatKey && (profile.mediaTypes[formatKey] || 0) > 0 ? Math.min(1, (profile.mediaTypes[formatKey] || 0) / 18) : 0.2;
  const creatorAct = creator && (profile.creators[creator] || 0) > 0 ? Math.min(1, (profile.creators[creator] || 0) / 22) : 0.15;
  const topicSum = topics.reduce((s, t) => s + Math.max(0, profile.topics?.[t] || 0), 0);
  const topicAct = topicSum > 0 ? Math.min(1, topicSum / 24) : 0.25;
  const tagSum = Array.isArray(item.tags)
    ? item.tags.reduce((s, t) => s + Math.max(0, profile.tags[t.toLowerCase()] || 0), 0)
    : 0;
  const tagAct = tagSum > 0 ? Math.min(1, tagSum / 16) : 0.15;

  const createdMs = new Date(item.createdAt || 0).getTime();
  const ageHours = Number.isFinite(createdMs) && createdMs > 0 ? Math.max(0, (Date.now() - createdMs) / 3600000) : 72;
  const freshAct = Math.exp(-ageHours / 48);

  const engTotal = (item.likes || 0) + (item.bookmarksCount || 0) * 2 + (item.sharesCount || 0) * 2 + (item.commentsCount || 0);
  const viralAct = Math.min(1, Math.log1p(engTotal) / 6);
  const followAct = isFollowedAuthor ? 1.0 : 0.0;

  const durSec = Math.max(4, Number(item.filmDurationMinutes ? item.filmDurationMinutes * 60 : item.duration) || 22);
  const durDiffRatio = Math.abs(durSec - state.preferredDurationSec) / Math.max(15, state.preferredDurationSec);
  const durationAct = Math.max(0, 1 - Math.min(1, durDiffRatio));

  // Prediction [-1..1] vs actual behavioral reward
  const pNorm = Math.tanh((predictedScore - 52) / 22);
  const target = Math.max(-1, Math.min(1, reward));
  const alignment = (pNorm * target + 1) / 2; // 0 = completely wrong prediction, 1 = spot on
  const errorMag = Math.max(0.25, Math.min(1.5, Math.abs(target - pNorm) + 0.25));
  const lr = signal === 'dwell_heartbeat' ? 0.022 : 0.055;
  const reg = 0.008; // L2 pull toward 1.0 to avoid runaway weights

  const updateW = (current: number, act: number, baseline = 1.0) => {
    const grad = reward * errorMag * act - reg * (current - baseline);
    return clampWeight(current + lr * grad);
  };

  state.weights.category = updateW(state.weights.category, catAct, DEFAULT_WEIGHTS.category);
  state.weights.format = updateW(state.weights.format, formatAct, DEFAULT_WEIGHTS.format);
  state.weights.creator = updateW(state.weights.creator, creatorAct, DEFAULT_WEIGHTS.creator);
  state.weights.topics = updateW(state.weights.topics, topicAct, DEFAULT_WEIGHTS.topics);
  state.weights.tags = updateW(state.weights.tags, tagAct, DEFAULT_WEIGHTS.tags);
  state.weights.freshness = updateW(state.weights.freshness, freshAct, DEFAULT_WEIGHTS.freshness);
  state.weights.viral = updateW(state.weights.viral, viralAct, DEFAULT_WEIGHTS.viral);
  if (followAct > 0) {
    state.weights.follow = updateW(state.weights.follow, followAct, DEFAULT_WEIGHTS.follow);
  }
  state.weights.durationMatch = updateW(state.weights.durationMatch, durationAct, DEFAULT_WEIGHTS.durationMatch);

  // Adapt optimal duration preference on positive engagement
  if (reward > 0.35 && durSec > 0) {
    const observedDur = dwellMs > 1800 ? Math.max(dwellMs / 1000, Math.min(durSec, 120)) : durSec;
    state.preferredDurationSec = Math.round(state.preferredDurationSec * 0.88 + observedDur * 0.12);
  }

  // Record outcome for session fatigue & dynamic exploration
  if (signal !== 'dwell_heartbeat') {
    state.trainingSamples += 1;
    state.accuracyEma = Math.round((state.accuracyEma * 0.92 + alignment * 0.08) * 1000) / 1000;
    state.generationEpoch = Math.max(1, Math.floor(state.trainingSamples / 8) + 1);
    state.recentOutcomes = [
      ...state.recentOutcomes.filter((o) => !(o.id === item.id && Date.now() - o.ts < 8000)),
      {
        id: item.id,
        category: cat,
        creator,
        topics: topics.slice(0, 4),
        reward,
        predictedScore,
        ts: Date.now(),
      },
    ].slice(-28);

    const last3 = state.recentOutcomes.slice(-3);
    const recentSkips = last3.filter((o) => o.reward < -0.5).length;
    const recentHits = last3.filter((o) => o.reward > 0.5).length;
    if (recentSkips >= 2) {
      state.explorationRate = Math.min(0.24, Math.round((state.explorationRate + 0.025) * 1000) / 1000);
    } else if (recentHits >= 2) {
      state.explorationRate = Math.max(0.06, Math.round((state.explorationRate - 0.015) * 1000) / 1000);
    }
  }
  state.lastTrainedAt = Date.now();
  saveSelfTrainingModel(state);

  // Queue background server sync on substantive signals
  if (signal !== 'dwell_heartbeat') {
    const studioMode: 'game' | 'app' | 'filter' | undefined = item.customGameConfig
      ? 'game'
      : item.customAppConfig
      ? 'app'
      : item.customFilterConfig
      ? 'filter'
      : undefined;
    const builtBySixAIs = Boolean(
      item.customGameConfig?.builtBySixAIs ||
        item.customAppConfig?.builtBySixAIs ||
        item.customFilterConfig?.builtBySixAIs ||
        studioMode
    );
    pendingServerTrainingEvents.push({
      postId: item.id,
      category: cat,
      type: (item.type || '').toLowerCase(),
      authorUsername: creator,
      topics: topics.slice(0, 5),
      reward: Math.round(reward * 100) / 100,
      signal,
      dwellMs: Math.round(dwellMs),
      completionRatio,
      predictedScore: Math.round(predictedScore),
      durationSec: durSec,
      builtBySixAIs,
      ...(studioMode ? { studioMode } : {}),
    });

    if (typeof window !== 'undefined') {
      window.clearTimeout(flushTrainTimer);
      flushTrainTimer = window.setTimeout(() => {
        flushPendingAlgoTrainingToServer(userIdentity);
      }, pendingServerTrainingEvents.length >= 3 ? 250 : 2200);
    }
  }

  return state;
}

/**
 * Computes real-time session fatigue penalties (when user skips consecutive items from same topic/category/creator)
 * + duration affinity match using self-trained weights.
 */
export function computeSelfTrainedAdjustments(
  item: MediaItem,
  topics: string[],
  model: SelfTrainingAlgoState
): { sessionFatiguePenalty: number; durationBonus: number; globalBoost: number } {
  const now = Date.now();
  const recentWindow = model.recentOutcomes.filter((o) => now - o.ts < 5 * 60 * 1000);
  const cat = (item.category || '').toLowerCase();
  const creator = (item.author?.username || '').toLowerCase();

  let catSkipStreak = 0;
  let creatorSkipStreak = 0;
  let topicSkipStreak = 0;
  let recentEngagedOverlap = 0;

  for (let i = recentWindow.length - 1; i >= 0; i--) {
    const o = recentWindow[i];
    if (o.reward < -0.5) {
      if (cat && o.category === cat) catSkipStreak += 1;
      if (creator && o.creator === creator) creatorSkipStreak += 1;
      if (topics.some((t) => o.topics.includes(t))) topicSkipStreak += 1;
    } else if (o.reward > 0.55) {
      if (topics.some((t) => o.topics.includes(t))) recentEngagedOverlap += 1;
    }
  }

  let sessionFatiguePenalty = 0;
  if (catSkipStreak >= 2) sessionFatiguePenalty += Math.min(26, (catSkipStreak - 1) * 11);
  if (creatorSkipStreak >= 1) sessionFatiguePenalty += Math.min(28, creatorSkipStreak * 14);
  if (topicSkipStreak >= 2) sessionFatiguePenalty += Math.min(22, (topicSkipStreak - 1) * 9);

  // Positive momentum when recent deep watch matches this post's topic
  sessionFatiguePenalty -= Math.min(10, recentEngagedOverlap * 4);

  const durSec = Math.max(4, Number(item.filmDurationMinutes ? item.filmDurationMinutes * 60 : item.duration) || 22);
  const relDiff = Math.abs(durSec - model.preferredDurationSec) / Math.max(15, model.preferredDurationSec);
  const rawDurBonus = Math.max(-5, Math.min(8, (1 - relDiff * 1.4) * 7));
  const durationBonus = Math.round(rawDurBonus * model.weights.durationMatch * 10) / 10;

  const globalBoost = Math.max(-18, Math.min(18, Number(model.globalPostAdjustments?.[item.id] || 0)));

  return {
    sessionFatiguePenalty,
    durationBonus,
    globalBoost,
  };
}
