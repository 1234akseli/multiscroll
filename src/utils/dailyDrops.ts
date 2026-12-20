/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const PERSONAL_BESTS_KEY = 'multiscroll_game_personal_bests_v1';

export interface GameTierProgress {
  currentRankLabel: string;
  nextRankLabel: string | null;
  nextThreshold: number | null;
  pointsNeeded: number;
}

const SCORE_TIERS = [
  { min: 1500, label: 'Diamant' },
  { min: 800, label: 'Or' },
  { min: 350, label: 'Argent' },
  { min: 100, label: 'Bronze' },
];

export function getScoreTierProgress(bestScore: number): GameTierProgress {
  const clean = Math.max(0, Math.floor(bestScore || 0));
  const achieved = SCORE_TIERS.find((t) => clean >= t.min);
  const ascending = [...SCORE_TIERS].reverse();
  const nextTier = ascending.find((t) => clean < t.min) || null;
  return {
    currentRankLabel: achieved ? achieved.label : 'Départ',
    nextRankLabel: nextTier ? nextTier.label : null,
    nextThreshold: nextTier ? nextTier.min : null,
    pointsNeeded: nextTier ? Math.max(0, nextTier.min - clean) : 0,
  };
}

export function getGamePersonalBest(gameId: string): number {
  if (typeof localStorage === 'undefined' || !gameId) return 0;
  try {
    const raw = localStorage.getItem(PERSONAL_BESTS_KEY);
    if (!raw) return 0;
    const map = JSON.parse(raw) as Record<string, number>;
    return Math.max(0, Number(map[gameId]) || 0);
  } catch {
    return 0;
  }
}

export function recordGamePersonalBest(
  gameId: string,
  score: number
): { bestScore: number; isNewRecord: boolean; unlockedTierLabel: string | null } {
  const cleanScore = Math.max(0, Math.floor(score || 0));
  if (!gameId || cleanScore <= 0) {
    return { bestScore: 0, isNewRecord: false, unlockedTierLabel: null };
  }
  const prevBest = getGamePersonalBest(gameId);
  if (cleanScore <= prevBest) {
    return { bestScore: prevBest, isNewRecord: false, unlockedTierLabel: null };
  }
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(PERSONAL_BESTS_KEY);
      const map: Record<string, number> = raw ? JSON.parse(raw) : {};
      map[gameId] = cleanScore;
      localStorage.setItem(PERSONAL_BESTS_KEY, JSON.stringify(map));
    } catch {
      // ignore storage errors
    }
  }
  const prevTier = getScoreTierProgress(prevBest).currentRankLabel;
  const newTier = getScoreTierProgress(cleanScore).currentRankLabel;
  const unlockedTierLabel = newTier !== prevTier && newTier !== 'Départ' ? newTier : null;
  return {
    bestScore: cleanScore,
    isNewRecord: true,
    unlockedTierLabel,
  };
}
