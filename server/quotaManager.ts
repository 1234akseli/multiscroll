/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'node:fs';
import path from 'node:path';

export type ServerPlanId = 'free' | 'plus' | 'studio';
export type ServerQuotaKind = 'game' | 'app' | 'filter' | 'post';

export interface ServerQuotaState {
  schemaVersion: number;
  plan: ServerPlanId;
  quotaDate: string;
  gamesUsedToday: number;
  appsUsedToday: number;
  filtersUsedToday: number;
  postsUsedToday: number;
  referralBonusCreations?: number;
  lastPublishTimestamp?: number;
  resetEpoch?: number;
  updatedAt: string;
}

export const SERVER_PLAN_LIMITS: Record<
  ServerPlanId,
  {
    name: string;
    gamesPerDay: number;
    appsPerDay: number;
    filtersPerDay: number;
    postsPerDay: number;
    cooldownSeconds: number;
  }
> = {
  free: {
    name: 'Gratuit',
    gamesPerDay: 10,
    appsPerDay: 10,
    filtersPerDay: 10,
    postsPerDay: 10,
    cooldownSeconds: 12,
  },
  plus: {
    name: 'MultiScroll Plus',
    gamesPerDay: 50,
    appsPerDay: 50,
    filtersPerDay: 50,
    postsPerDay: 80,
    cooldownSeconds: 3,
  },
  studio: {
    name: 'Studio VIP',
    gamesPerDay: 200,
    appsPerDay: 200,
    filtersPerDay: 200,
    postsPerDay: 500,
    cooldownSeconds: 0,
  },
};

export function getServerTodayDateKey(preferredClientDate?: string): string {
  const tz = process.env.MULTISCROLL_QUOTA_TZ || 'Europe/Paris';
  let serverLocalDate = new Date().toISOString().slice(0, 10);
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) serverLocalDate = `${y}-${m}-${d}`;
  } catch {
    const now = new Date();
    serverLocalDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  const cleanPref = String(preferredClientDate || '').trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleanPref)) {
    const prefMs = Date.parse(`${cleanPref}T12:00:00Z`);
    const srvMs = Date.parse(`${serverLocalDate}T12:00:00Z`);
    if (Number.isFinite(prefMs) && Number.isFinite(srvMs) && Math.abs(prefMs - srvMs) <= 86400000) {
      return cleanPref;
    }
  }
  return serverLocalDate;
}

export function resolveQuotaUserKey(params: {
  verifiedUid?: string;
  clientUid?: string;
  username?: string;
  visitorId?: string;
  ip?: string;
}): string {
  const vUid = String(params.verifiedUid || '').trim();
  if (vUid) return `uid:${vUid}`;
  const cUid = String(params.clientUid || '').trim();
  if (cUid && cUid !== 'guest' && cUid !== 'invite') return `uid:${cUid}`;
  const uname = String(params.username || '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '');
  if (uname && uname !== 'guest' && uname !== 'invite' && uname !== 'invité') {
    return `user:${uname}`;
  }
  const cleanVisitor = String(params.visitorId || '')
    .trim()
    .replace(/[^a-zA-Z0-9._:-]/g, '')
    .slice(0, 64);
  if (cleanVisitor && cleanVisitor !== 'guest') {
    return `visitor:${cleanVisitor}`;
  }
  const cleanIp = String(params.ip || 'local').replace(/[^a-zA-Z0-9._:-]/g, '').slice(0, 64) || 'local';
  return `guest:${cleanIp}`;
}

function getQuotasFile(dataDir: string): string {
  return path.join(dataDir, 'quotas.json');
}

function loadQuotasMap(dataDir: string): Record<string, ServerQuotaState> {
  const file = getQuotasFile(dataDir);
  try {
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf-8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, ServerQuotaState>;
      }
    }
  } catch {
    // ignore corrupt read
  }
  return {};
}

function saveQuotasMap(dataDir: string, map: Record<string, ServerQuotaState>): void {
  const file = getQuotasFile(dataDir);
  const tmpFile = `${file}.tmp.${process.pid}.${Date.now()}`;
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(tmpFile, JSON.stringify(map, null, 2), 'utf-8');
    fs.renameSync(tmpFile, file);
  } catch (err) {
    console.error('Erreur sauvegarde quotas.json:', err);
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // ignore cleanup error
    }
  }
}

export function normalizeServerQuotaState(
  raw?: Partial<ServerQuotaState> | null,
  preferredDate?: string
): ServerQuotaState {
  const today = getServerTodayDateKey(preferredDate || raw?.quotaDate);
  const plan: ServerPlanId =
    raw?.plan === 'plus' || raw?.plan === 'studio' ? raw.plan : 'free';
  const sameDay = raw?.quotaDate === today;
  const referralBonus = Math.max(0, Math.min(300, Math.floor(Number(raw?.referralBonusCreations) || 0)));
  const resetEpoch = Math.max(0, Math.floor(Number(raw?.resetEpoch) || 0));

  return {
    schemaVersion: 3,
    plan,
    quotaDate: today,
    gamesUsedToday: sameDay ? Math.max(0, Math.min(1000, Math.floor(Number(raw?.gamesUsedToday) || 0))) : 0,
    appsUsedToday: sameDay ? Math.max(0, Math.min(1000, Math.floor(Number(raw?.appsUsedToday) || 0))) : 0,
    filtersUsedToday: sameDay ? Math.max(0, Math.min(1000, Math.floor(Number(raw?.filtersUsedToday) || 0))) : 0,
    postsUsedToday: sameDay ? Math.max(0, Math.min(1000, Math.floor(Number(raw?.postsUsedToday) || 0))) : 0,
    referralBonusCreations: referralBonus,
    lastPublishTimestamp:
      sameDay && typeof raw?.lastPublishTimestamp === 'number' && raw.lastPublishTimestamp <= Date.now()
        ? raw.lastPublishTimestamp
        : undefined,
    ...(resetEpoch > 0 ? { resetEpoch } : {}),
    updatedAt: new Date().toISOString(),
  };
}

export function getQuotaStateForUser(
  dataDir: string,
  userKey: string,
  preferredDate?: string
): ServerQuotaState {
  const map = loadQuotasMap(dataDir);
  const existing = map[userKey];
  const normalized = normalizeServerQuotaState(existing, preferredDate);
  if (!existing || existing.quotaDate !== normalized.quotaDate) {
    map[userKey] = normalized;
    saveQuotasMap(dataDir, map);
  }
  return normalized;
}

export function setPlanForUser(
  dataDir: string,
  userKey: string,
  plan: ServerPlanId,
  preferredDate?: string
): ServerQuotaState {
  const map = loadQuotasMap(dataDir);
  const current = normalizeServerQuotaState(map[userKey], preferredDate);
  const updated: ServerQuotaState = {
    ...current,
    plan,
    updatedAt: new Date().toISOString(),
  };
  map[userKey] = updated;
  saveQuotasMap(dataDir, map);
  return updated;
}

export function syncQuotaStateFromClient(
  dataDir: string,
  userKey: string,
  clientState: Partial<ServerQuotaState>,
  preferredDate?: string
): ServerQuotaState {
  const effectiveDate = getServerTodayDateKey(preferredDate || clientState?.quotaDate);
  const map = loadQuotasMap(dataDir);
  const serverCurrent = normalizeServerQuotaState(map[userKey], effectiveDate);
  const clientNorm = normalizeServerQuotaState(clientState, effectiveDate);
  const srvEpoch = Number(serverCurrent.resetEpoch || 0);
  const cliEpoch = Number(clientNorm.resetEpoch || 0);

  let merged: ServerQuotaState;
  if (srvEpoch > cliEpoch) {
    // Authoritative server reset is newer than stale client state — do not resurrect old usage
    merged = {
      ...serverCurrent,
      updatedAt: new Date().toISOString(),
    };
  } else if (cliEpoch > srvEpoch) {
    merged = {
      ...clientNorm,
      plan: serverCurrent.plan,
      quotaDate: effectiveDate,
      resetEpoch: cliEpoch,
      referralBonusCreations: Math.max(
        serverCurrent.referralBonusCreations || 0,
        clientNorm.referralBonusCreations || 0
      ),
      updatedAt: new Date().toISOString(),
    };
  } else {
    merged = {
      schemaVersion: 3,
      plan: serverCurrent.plan,
      quotaDate: effectiveDate,
      gamesUsedToday: Math.max(serverCurrent.gamesUsedToday, clientNorm.gamesUsedToday),
      appsUsedToday: Math.max(serverCurrent.appsUsedToday, clientNorm.appsUsedToday),
      filtersUsedToday: Math.max(serverCurrent.filtersUsedToday, clientNorm.filtersUsedToday),
      postsUsedToday: Math.max(serverCurrent.postsUsedToday, clientNorm.postsUsedToday),
      referralBonusCreations: Math.max(
        serverCurrent.referralBonusCreations || 0,
        clientNorm.referralBonusCreations || 0
      ),
      lastPublishTimestamp:
        Math.max(serverCurrent.lastPublishTimestamp || 0, clientNorm.lastPublishTimestamp || 0) || undefined,
      ...(srvEpoch > 0 ? { resetEpoch: srvEpoch } : {}),
      updatedAt: new Date().toISOString(),
    };
  }
  map[userKey] = merged;
  saveQuotasMap(dataDir, map);
  return merged;
}

export function resetQuotasForUser(
  dataDir: string,
  userKey: string,
  preferredDate?: string
): ServerQuotaState {
  const map = loadQuotasMap(dataDir);
  const effectiveDate = getServerTodayDateKey(preferredDate);
  const current = normalizeServerQuotaState(map[userKey], effectiveDate);
  const nextEpoch = Math.max(Date.now(), (current.resetEpoch || 0) + 1);
  const resetState: ServerQuotaState = {
    schemaVersion: 3,
    plan: current.plan,
    quotaDate: effectiveDate,
    gamesUsedToday: 0,
    appsUsedToday: 0,
    filtersUsedToday: 0,
    postsUsedToday: 0,
    referralBonusCreations: current.referralBonusCreations || 0,
    lastPublishTimestamp: undefined,
    resetEpoch: nextEpoch,
    updatedAt: new Date().toISOString(),
  };
  map[userKey] = resetState;
  saveQuotasMap(dataDir, map);
  return resetState;
}

export function resetAllQuotas(dataDir: string): { resetCount: number } {
  const map = loadQuotasMap(dataDir);
  const keys = Object.keys(map);
  const today = getServerTodayDateKey();
  const now = Date.now();
  keys.forEach((k) => {
    const cur = normalizeServerQuotaState(map[k]);
    map[k] = {
      schemaVersion: 3,
      plan: cur.plan,
      quotaDate: today,
      gamesUsedToday: 0,
      appsUsedToday: 0,
      filtersUsedToday: 0,
      postsUsedToday: 0,
      referralBonusCreations: cur.referralBonusCreations || 0,
      lastPublishTimestamp: undefined,
      resetEpoch: Math.max(now, (cur.resetEpoch || 0) + 1),
      updatedAt: new Date().toISOString(),
    };
  });
  saveQuotasMap(dataDir, map);
  return { resetCount: keys.length };
}

export function grantReferralBonusForUser(
  dataDir: string,
  userKey: string,
  bonusAmount: number = 3
): ServerQuotaState {
  const map = loadQuotasMap(dataDir);
  const current = normalizeServerQuotaState(map[userKey]);
  const updated: ServerQuotaState = {
    ...current,
    referralBonusCreations: Math.min(
      300,
      (current.referralBonusCreations || 0) + Math.max(1, Math.floor(bonusAmount))
    ),
    updatedAt: new Date().toISOString(),
  };
  map[userKey] = updated;
  saveQuotasMap(dataDir, map);
  return updated;
}

export function getQuotaStatsForKind(
  state: ServerQuotaState,
  kind: ServerQuotaKind
): { used: number; limit: number; remaining: number } {
  const spec = SERVER_PLAN_LIMITS[state.plan];
  const bonus = Math.max(0, Math.floor(Number(state.referralBonusCreations) || 0));
  const limit =
    (kind === 'game'
      ? spec.gamesPerDay
      : kind === 'app'
      ? spec.appsPerDay
      : kind === 'filter'
      ? spec.filtersPerDay
      : spec.postsPerDay) + bonus;
  const used =
    kind === 'game'
      ? state.gamesUsedToday
      : kind === 'app'
      ? state.appsUsedToday
      : kind === 'filter'
      ? state.filtersUsedToday
      : state.postsUsedToday;
  return {
    used,
    limit,
    remaining: Math.max(0, limit - used),
  };
}

export function checkAndConsumeQuota(
  dataDir: string,
  userKey: string,
  kind: ServerQuotaKind,
  options?: { skipCooldown?: boolean; checkOnly?: boolean; updatePublishCooldown?: boolean }
): {
  allowed: boolean;
  reason?: 'quota_exceeded' | 'spam_cooldown';
  waitSeconds?: number;
  remaining: number;
  limit: number;
  state: ServerQuotaState;
} {
  const map = loadQuotasMap(dataDir);
  const current = normalizeServerQuotaState(map[userKey]);
  const spec = SERVER_PLAN_LIMITS[current.plan];
  const stats = getQuotaStatsForKind(current, kind);

  const isVerifiedCheckOnly = Boolean(options?.checkOnly) && (options?.updatePublishCooldown ? stats.used > 0 : true);

  if (!isVerifiedCheckOnly && stats.remaining <= 0) {
    return {
      allowed: false,
      reason: 'quota_exceeded',
      remaining: 0,
      limit: stats.limit,
      state: current,
    };
  }

  if (
    !options?.skipCooldown &&
    spec.cooldownSeconds > 0 &&
    current.lastPublishTimestamp &&
    current.lastPublishTimestamp <= Date.now()
  ) {
    const elapsedSec = (Date.now() - current.lastPublishTimestamp) / 1000;
    if (elapsedSec >= 0 && elapsedSec < spec.cooldownSeconds) {
      return {
        allowed: false,
        reason: 'spam_cooldown',
        waitSeconds: Math.ceil(spec.cooldownSeconds - elapsedSec),
        remaining: stats.remaining,
        limit: stats.limit,
        state: current,
      };
    }
  }

  if (isVerifiedCheckOnly) {
    const updatedOnlyCooldown: ServerQuotaState = options?.updatePublishCooldown
      ? { ...current, lastPublishTimestamp: Date.now(), updatedAt: new Date().toISOString() }
      : current;
    if (options?.updatePublishCooldown) {
      map[userKey] = updatedOnlyCooldown;
      saveQuotasMap(dataDir, map);
    }
    return {
      allowed: true,
      remaining: stats.remaining,
      limit: stats.limit,
      state: updatedOnlyCooldown,
    };
  }

  const nextState: ServerQuotaState = {
    ...current,
    gamesUsedToday: kind === 'game' ? current.gamesUsedToday + 1 : current.gamesUsedToday,
    appsUsedToday: kind === 'app' ? current.appsUsedToday + 1 : current.appsUsedToday,
    filtersUsedToday: kind === 'filter' ? current.filtersUsedToday + 1 : current.filtersUsedToday,
    postsUsedToday: kind === 'post' ? current.postsUsedToday + 1 : current.postsUsedToday,
    lastPublishTimestamp: options?.updatePublishCooldown ? Date.now() : current.lastPublishTimestamp,
    updatedAt: new Date().toISOString(),
  };

  map[userKey] = nextState;
  saveQuotasMap(dataDir, map);

  const nextStats = getQuotaStatsForKind(nextState, kind);
  return {
    allowed: true,
    remaining: nextStats.remaining,
    limit: nextStats.limit,
    state: nextState,
  };
}
