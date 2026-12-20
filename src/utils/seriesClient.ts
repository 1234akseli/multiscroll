import {
  fetchSeriesBackupFromFirestore,
  getFirebaseIdToken,
  syncSeriesBackupToFirestore,
} from '../firebase';
import { getOrCreateVisitorId } from './subscriptionEngine';
import { notificationService } from './notifications';

export type SeriesLifecycleStatus = 'new' | 'active' | 'frozen' | 'dead';

export interface SeriesStatus {
  streakCount: number;
  bestStreak: number;
  completedToday: boolean;
  lastCompletedLocalDate: string;
  status: SeriesLifecycleStatus;
  frozenDays: number;
  maxFreezeDays: number;
  edge5FreezeCount: number;
  consecutiveFreezeRecoveries: number;
  cleanActiveStreak: number;
  deadReason: 'missed_day' | 'missed_over_5_days' | 'repeated_5d_freeze' | null;
  backupToken: string;
  lastBackupAt: string;
  restoredFromBackup?: boolean;
  serverNowMs: number;
  serverNowIso: string;
  timeZone: string;
  todayLocal: string;
  yesterdayLocal: string;
  localTimeStr: string;
  nextMidnightMs: number;
  msUntilMidnight: number;
  clockOffsetMs: number;
}

export type SeriesWatchReason =
  | 'watch_video'
  | 'watch_film'
  | 'watch_content'
  | 'watch_music'
  | 'watch_photo'
  | 'watch_game'
  | 'watch_app';

const SERIES_CACHE_KEY = 'multiscroll_series_cache_v1';
const SERIES_AUTOSAVE_KEY = 'multiscroll_series_autosave_backup_v1';
const SERIES_NOTIFIED_DAY_KEY = 'multiscroll_series_notified_day_v1';
const SERIES_WIDGET_OPEN_KEY = 'multiscroll_series_widget_open_v1';
const SERIES_LAST_UID_KEY = 'multiscroll_series_last_uid_v1';
const SERIES_PENDING_COMPLETE_KEY = 'multiscroll_series_pending_complete_v1';
const SERIES_IDB_NAME = 'multiscroll_series_db';
const SERIES_IDB_STORE = 'backups';
const SERIES_BROADCAST_CHANNEL = 'multiscroll_series_sync';

export function getBrowserTimeZoneInfo(): { timeZone: string; tzOffsetMinutes: number } {
  let timeZone = 'Europe/Paris';
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (resolved && typeof resolved === 'string') {
      timeZone = resolved;
    }
  } catch {
    // keep default
  }
  return {
    timeZone,
    tzOffsetMinutes: new Date().getTimezoneOffset(),
  };
}

function openSeriesBackupDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(SERIES_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(SERIES_IDB_STORE)) {
          db.createObjectStore(SERIES_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function getSeriesScopeSuffix(uid?: string): string {
  const clean = String(uid || '').trim().replace(/[^a-zA-Z0-9._:-]/g, '').slice(0, 64);
  return clean ? `uid_${clean}` : 'guest';
}

function getScopedSeriesKeys(uid?: string) {
  const suffix = getSeriesScopeSuffix(uid);
  return {
    cacheKey: `${SERIES_CACHE_KEY}_${suffix}`,
    autosaveKey: `${SERIES_AUTOSAVE_KEY}_${suffix}`,
    idbKey: `latest_${suffix}`,
  };
}

async function writeSeriesBackupToIndexedDb(status: SeriesStatus, uid?: string): Promise<void> {
  // Never overwrite an active/frozen IndexedDB backup with an empty 0-streak 'new' state
  if (status.streakCount <= 0 && status.status !== 'dead') return;
  const db = await openSeriesBackupDb();
  if (!db) return;
  const { idbKey } = getScopedSeriesKeys(uid);
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(SERIES_IDB_STORE, 'readwrite');
      const store = tx.objectStore(SERIES_IDB_STORE);
      store.put(status, idbKey);
      if (!uid) {
        store.put(status, 'latest');
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore IDB write error
  } finally {
    try {
      db.close();
    } catch {}
  }
}

async function readSeriesBackupFromIndexedDb(uid?: string): Promise<SeriesStatus | null> {
  const db = await openSeriesBackupDb();
  if (!db) return null;
  const { idbKey } = getScopedSeriesKeys(uid);
  try {
    return await new Promise<SeriesStatus | null>((resolve) => {
      const tx = db.transaction(SERIES_IDB_STORE, 'readonly');
      const store = tx.objectStore(SERIES_IDB_STORE);
      const req = store.get(idbKey);
      req.onsuccess = () => {
        if (req.result) {
          resolve(req.result as SeriesStatus);
          return;
        }
        if (!uid) {
          const legacyReq = store.get('latest');
          legacyReq.onsuccess = () => resolve((legacyReq.result as SeriesStatus) || null);
          legacyReq.onerror = () => resolve(null);
          return;
        }
        resolve(null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  } finally {
    try {
      db.close();
    } catch {}
  }
}

function hydrateCachedCandidate(parsed: any): SeriesStatus | null {
  if (!parsed || typeof parsed !== 'object') return null;
  const { timeZone } = getBrowserTimeZoneInfo();
  const resolvedTz = String(parsed.timeZone || timeZone);
  const clockOffsetMs = Number(parsed.clockOffsetMs) || 0;
  const syncedNowMs = Date.now() + clockOffsetMs;
  const cachedToday = String(parsed.todayLocal || '');
  const nowLocalDate = formatLocalDateForZone(syncedNowMs, resolvedTz);
  const lastDate = String(parsed.lastCompletedLocalDate || '');
  const completedToday =
    (Boolean(parsed.completedToday) && cachedToday === nowLocalDate) ||
    (Boolean(lastDate) && lastDate === nowLocalDate);
  let dayDiff = 0;
  if (/^\d{4}-\d{2}-\d{2}$/.test(lastDate) && /^\d{4}-\d{2}-\d{2}$/.test(nowLocalDate)) {
    dayDiff = Math.round(
      (Date.parse(`${nowLocalDate}T12:00:00Z`) - Date.parse(`${lastDate}T12:00:00Z`)) / 86_400_000
    );
  }
  const maxFreezeDays = 5;
  const rawStreak = Math.max(0, Number(parsed.streakCount) || 0);
  const rawBest = Math.max(rawStreak, Number(parsed.bestStreak) || 0);
  const missedOver5DaysLocally = !completedToday && Boolean(lastDate) && dayDiff >= 7;
  const inFreezeWindow =
    !completedToday &&
    Boolean(lastDate) &&
    dayDiff >= 2 &&
    dayDiff <= 6 &&
    (rawStreak > 0 || rawBest > 0);
  const frozenDays = completedToday ? 0 : inFreezeWindow ? Math.min(maxFreezeDays, Math.max(1, dayDiff - 1)) : 0;
  const healedStreak = missedOver5DaysLocally
    ? 0
    : inFreezeWindow
      ? Math.max(1, rawStreak || rawBest || 1)
      : completedToday
        ? Math.max(1, rawStreak)
        : rawStreak;
  const statusVal: SeriesLifecycleStatus = missedOver5DaysLocally
    ? 'dead'
    : completedToday
      ? 'active'
      : inFreezeWindow
        ? 'frozen'
        : parsed.status === 'dead' || parsed.status === 'active' || parsed.status === 'frozen'
          ? parsed.status
          : healedStreak > 0
            ? 'active'
            : 'new';
  let nextMidnightMs = Number(parsed.nextMidnightMs) || syncedNowMs + 3600_000;
  while (nextMidnightMs <= syncedNowMs) {
    nextMidnightMs += 86_400_000;
  }
  return {
    streakCount: healedStreak,
    bestStreak: Math.max(rawBest, healedStreak),
    completedToday: missedOver5DaysLocally ? false : completedToday,
    lastCompletedLocalDate: lastDate,
    status: statusVal,
    frozenDays,
    maxFreezeDays,
    edge5FreezeCount: Math.max(0, Number(parsed.edge5FreezeCount) || 0),
    consecutiveFreezeRecoveries: Math.max(0, Number(parsed.consecutiveFreezeRecoveries) || 0),
    cleanActiveStreak: missedOver5DaysLocally ? 0 : Math.max(0, Number(parsed.cleanActiveStreak) || 0),
    deadReason: missedOver5DaysLocally
      ? 'missed_over_5_days'
      : inFreezeWindow || completedToday
        ? null
        : parsed.deadReason === 'missed_day' ||
            parsed.deadReason === 'missed_over_5_days' ||
            parsed.deadReason === 'repeated_5d_freeze'
          ? parsed.deadReason
          : null,
    backupToken: String(parsed.backupToken || ''),
    lastBackupAt: String(parsed.lastBackupAt || ''),
    serverNowMs: Number(parsed.serverNowMs) || Date.now(),
    serverNowIso: String(parsed.serverNowIso || new Date().toISOString()),
    timeZone: resolvedTz,
    todayLocal: nowLocalDate || cachedToday,
    yesterdayLocal: String(parsed.yesterdayLocal || ''),
    localTimeStr: formatLocalTimeForZone(syncedNowMs, resolvedTz),
    nextMidnightMs,
    msUntilMidnight: Math.max(1000, nextMidnightMs - syncedNowMs),
    clockOffsetMs,
  };
}

function getEffectiveUidForCache(uid?: string): string | undefined {
  if (typeof uid === 'string') {
    const clean = uid.trim();
    return clean || undefined;
  }
  try {
    const remembered = localStorage.getItem(SERIES_LAST_UID_KEY)?.trim();
    return remembered || undefined;
  } catch {
    return undefined;
  }
}

export function clearRememberedSeriesUid(): void {
  try {
    localStorage.removeItem(SERIES_LAST_UID_KEY);
  } catch {
    // ignore storage errors
  }
}

export function broadcastCrossTabSeriesStatus(status: SeriesStatus, uid?: string): void {
  if (typeof window === 'undefined') return;
  const scope = getSeriesScopeSuffix(getEffectiveUidForCache(uid));
  try {
    if ('BroadcastChannel' in window) {
      const bc = new BroadcastChannel(SERIES_BROADCAST_CHANNEL);
      bc.postMessage({ scope, status, ts: Date.now() });
      bc.close();
    }
  } catch {
    // ignore BroadcastChannel failures
  }
}

export function subscribeCrossTabSeriesSync(
  uid: string | undefined,
  onStatus: (status: SeriesStatus) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const expectedScope = getSeriesScopeSuffix(uid);
  const { cacheKey } = getScopedSeriesKeys(uid);

  let bc: BroadcastChannel | null = null;
  try {
    if ('BroadcastChannel' in window) {
      bc = new BroadcastChannel(SERIES_BROADCAST_CHANNEL);
      bc.onmessage = (ev) => {
        const msg = ev?.data;
        if (!msg || msg.scope !== expectedScope || !msg.status) return;
        const normalized = normalizeServerSeriesPayload(msg.status);
        if (normalized) onStatus(normalized);
      };
    }
  } catch {
    bc = null;
  }

  const onStorage = (ev: StorageEvent) => {
    if (ev.key !== cacheKey || !ev.newValue) return;
    try {
      const parsed = JSON.parse(ev.newValue);
      const hydrated = hydrateCachedCandidate(parsed);
      if (hydrated) onStatus(hydrated);
    } catch {
      // ignore malformed storage sync
    }
  };
  window.addEventListener('storage', onStorage);

  return () => {
    window.removeEventListener('storage', onStorage);
    try {
      bc?.close();
    } catch {}
  };
}

export function loadCachedSeriesStatus(uid?: string): SeriesStatus | null {
  try {
    const resolvedUid = getEffectiveUidForCache(uid);
    const { cacheKey, autosaveKey } = getScopedSeriesKeys(resolvedUid);
    const raw = resolvedUid
      ? localStorage.getItem(cacheKey)
      : localStorage.getItem(cacheKey) || localStorage.getItem(SERIES_CACHE_KEY);
    const autosaveRaw = resolvedUid
      ? localStorage.getItem(autosaveKey)
      : localStorage.getItem(autosaveKey) || localStorage.getItem(SERIES_AUTOSAVE_KEY);
    const primary = raw ? hydrateCachedCandidate(JSON.parse(raw)) : null;
    const secondary = autosaveRaw ? hydrateCachedCandidate(JSON.parse(autosaveRaw)) : null;
    if (primary && secondary) {
      if (secondary.completedToday && !primary.completedToday) return secondary;
      if (secondary.streakCount > primary.streakCount && secondary.status !== 'dead') {
        return secondary;
      }
      return primary;
    }
    return primary || secondary;
  } catch {
    return null;
  }
}

export async function loadBestLocalSeriesBackup(uid?: string): Promise<SeriesStatus | null> {
  const resolvedUid = getEffectiveUidForCache(uid);
  const fromLocal = loadCachedSeriesStatus(resolvedUid);
  const [fromIdbRaw, fromFirestore] = await Promise.all([
    readSeriesBackupFromIndexedDb(resolvedUid).catch(() => null),
    resolvedUid ? fetchSeriesBackupFromFirestore(resolvedUid).catch(() => null) : Promise.resolve(null),
  ]);
  const fromIdb = fromIdbRaw ? hydrateCachedCandidate(fromIdbRaw) : null;
  const fromCloud = fromFirestore ? hydrateCachedCandidate(fromFirestore) : null;

  const candidates = [fromLocal, fromIdb, fromCloud].filter(
    (c): c is SeriesStatus => Boolean(c && c.lastCompletedLocalDate && c.streakCount > 0 && c.status !== 'dead')
  );
  if (candidates.length === 0) return fromLocal || fromIdb || fromCloud;

  candidates.sort((a, b) => {
    if (b.lastCompletedLocalDate !== a.lastCompletedLocalDate) {
      return b.lastCompletedLocalDate.localeCompare(a.lastCompletedLocalDate);
    }
    if (b.streakCount !== a.streakCount) return b.streakCount - a.streakCount;
    return (b.backupToken ? 1 : 0) - (a.backupToken ? 1 : 0);
  });
  return candidates[0];
}

export function saveCachedSeriesStatus(
  status: SeriesStatus,
  uid?: string,
  options?: { skipBroadcast?: boolean }
): void {
  try {
    const cleanUid = uid?.trim();
    if (cleanUid) {
      localStorage.setItem(SERIES_LAST_UID_KEY, cleanUid);
    }
    const { cacheKey, autosaveKey } = getScopedSeriesKeys(cleanUid);
    // Do not wipe an existing saved non-dead streak in localStorage with an empty 0-streak 'new' response
    if (status.streakCount <= 0 && status.status === 'new') {
      const existing = loadCachedSeriesStatus(cleanUid);
      if (existing && existing.streakCount > 0 && existing.status !== 'dead') {
        return;
      }
    }
    const serialized = JSON.stringify(status);
    localStorage.setItem(cacheKey, serialized);
    if (!cleanUid) {
      localStorage.setItem(SERIES_CACHE_KEY, serialized);
    }
    if (status.streakCount > 0 || status.status === 'dead') {
      localStorage.setItem(autosaveKey, serialized);
      if (!cleanUid) {
        localStorage.setItem(SERIES_AUTOSAVE_KEY, serialized);
      }
    }
    if (!options?.skipBroadcast && (status.streakCount > 0 || status.completedToday || status.status === 'dead')) {
      broadcastCrossTabSeriesStatus(status, cleanUid);
    }
  } catch {
    // ignore storage quota failure
  }
  void writeSeriesBackupToIndexedDb(status, uid);
}

function getPendingCompleteKey(uid?: string): string {
  return `${SERIES_PENDING_COMPLETE_KEY}_${getSeriesScopeSuffix(uid)}`;
}

const VALID_SERIES_REASONS = new Set<SeriesWatchReason>([
  'watch_video',
  'watch_film',
  'watch_content',
  'watch_music',
  'watch_photo',
  'watch_game',
  'watch_app',
]);

export function setPendingSeriesComplete(localDate: string, reason: SeriesWatchReason, uid?: string): void {
  try {
    localStorage.setItem(
      getPendingCompleteKey(uid),
      JSON.stringify({ localDate, reason, ts: Date.now() })
    );
  } catch {
    // ignore storage failure
  }
}

export function getPendingSeriesComplete(
  expectedLocalDate?: string,
  uid?: string
): { localDate: string; reason: SeriesWatchReason } | null {
  try {
    const raw =
      localStorage.getItem(getPendingCompleteKey(uid)) ||
      (!uid ? localStorage.getItem(SERIES_PENDING_COMPLETE_KEY) : null);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const localDate = String(parsed?.localDate || '');
    if (!localDate) return null;
    if (expectedLocalDate && localDate !== expectedLocalDate) return null;
    const rawReason = String(parsed?.reason || 'watch_video') as SeriesWatchReason;
    const reason: SeriesWatchReason = VALID_SERIES_REASONS.has(rawReason) ? rawReason : 'watch_video';
    return { localDate, reason };
  } catch {
    return null;
  }
}

export function clearPendingSeriesComplete(uid?: string): void {
  try {
    localStorage.removeItem(getPendingCompleteKey(uid));
    if (!uid) {
      localStorage.removeItem(SERIES_PENDING_COMPLETE_KEY);
    }
  } catch {
    // ignore
  }
}

export function createOptimisticCompletedSeriesStatus(prev: SeriesStatus | null): SeriesStatus {
  const { timeZone } = getBrowserTimeZoneInfo();
  const resolvedTz = prev?.timeZone || timeZone;
  const clockOffsetMs = prev?.clockOffsetMs || 0;
  const syncedNowMs = Date.now() + clockOffsetMs;
  const todayLocal = formatLocalDateForZone(syncedNowMs, resolvedTz);
  const alreadyCompletedToday = Boolean(
    prev && (prev.completedToday || prev.lastCompletedLocalDate === todayLocal) && prev.status !== 'dead'
  );
  const nextStreak = alreadyCompletedToday
    ? Math.max(1, prev?.streakCount || 1)
    : prev && prev.status !== 'dead' && prev.streakCount > 0
      ? prev.streakCount + 1
      : 1;
  const bestStreak = Math.max(prev?.bestStreak || 0, nextStreak);
  let nextMidnightMs = prev?.nextMidnightMs || syncedNowMs + 3600_000;
  while (nextMidnightMs <= syncedNowMs) {
    nextMidnightMs += 86_400_000;
  }
  return {
    streakCount: nextStreak,
    bestStreak,
    completedToday: true,
    lastCompletedLocalDate: todayLocal,
    status: 'active',
    frozenDays: 0,
    maxFreezeDays: 5,
    edge5FreezeCount: 0,
    consecutiveFreezeRecoveries: 0,
    cleanActiveStreak: alreadyCompletedToday
      ? Math.max(1, prev?.cleanActiveStreak || nextStreak)
      : Math.max(1, (prev?.cleanActiveStreak || 0) + 1),
    deadReason: null,
    backupToken: prev?.backupToken || '',
    lastBackupAt: new Date(syncedNowMs).toISOString(),
    serverNowMs: prev?.serverNowMs || Date.now(),
    serverNowIso: new Date(syncedNowMs).toISOString(),
    timeZone: resolvedTz,
    todayLocal,
    yesterdayLocal: prev?.yesterdayLocal || '',
    localTimeStr: formatLocalTimeForZone(syncedNowMs, resolvedTz),
    nextMidnightMs,
    msUntilMidnight: Math.max(1000, nextMidnightMs - syncedNowMs),
    clockOffsetMs,
  };
}

export function loadSeriesWidgetExpanded(): boolean {
  try {
    const raw = localStorage.getItem(SERIES_WIDGET_OPEN_KEY);
    if (raw === null) return true;
    return raw === '1';
  } catch {
    return true;
  }
}

export function saveSeriesWidgetExpanded(expanded: boolean): void {
  try {
    localStorage.setItem(SERIES_WIDGET_OPEN_KEY, expanded ? '1' : '0');
  } catch {
    // ignore storage error
  }
}

export function formatLocalDateForZone(epochMs: number, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(epochMs));
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback
  }
  const dt = new Date(epochMs);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function formatLocalTimeForZone(epochMs: number, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(epochMs));
  } catch {
    const dt = new Date(epochMs);
    return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
  }
}

export function formatCountdownUntilMidnight(msRemaining: number): string {
  const clamped = Math.max(0, msRemaining);
  const totalMinutes = Math.floor(clamped / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0 && minutes <= 0) {
    const secs = Math.max(1, Math.ceil(clamped / 1000));
    return `${secs}s`;
  }
  if (hours <= 0) {
    return `${minutes} min`;
  }
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m`;
}

function normalizeServerSeriesPayload(raw: any): SeriesStatus | null {
  if (!raw || typeof raw !== 'object') return null;
  const serverNowMs = Number(raw.serverNowMs) || Date.now();
  const clockOffsetMs = serverNowMs - Date.now();
  const statusVal: SeriesLifecycleStatus =
    raw.status === 'frozen' || raw.status === 'dead' || raw.status === 'active'
      ? raw.status
      : (Number(raw.streakCount) || 0) > 0
        ? 'active'
        : 'new';
  return {
    streakCount: Math.max(0, Number(raw.streakCount) || 0),
    bestStreak: Math.max(0, Number(raw.bestStreak) || 0),
    completedToday: Boolean(raw.completedToday),
    lastCompletedLocalDate: String(raw.lastCompletedLocalDate || ''),
    status: statusVal,
    frozenDays: Math.max(0, Number(raw.frozenDays) || 0),
    maxFreezeDays: Math.max(1, Number(raw.maxFreezeDays) || 5),
    edge5FreezeCount: Math.max(0, Number(raw.edge5FreezeCount) || 0),
    consecutiveFreezeRecoveries: Math.max(0, Number(raw.consecutiveFreezeRecoveries) || 0),
    cleanActiveStreak: Math.max(0, Number(raw.cleanActiveStreak) || 0),
    deadReason:
      raw.deadReason === 'missed_day' ||
      raw.deadReason === 'missed_over_5_days' ||
      raw.deadReason === 'repeated_5d_freeze'
        ? raw.deadReason
        : null,
    backupToken: String(raw.backupToken || ''),
    lastBackupAt: String(raw.lastBackupAt || raw.serverNowIso || new Date().toISOString()),
    restoredFromBackup: Boolean(raw.restoredFromBackup),
    serverNowMs,
    serverNowIso: String(raw.serverNowIso || new Date(serverNowMs).toISOString()),
    timeZone: String(raw.timeZone || getBrowserTimeZoneInfo().timeZone),
    todayLocal: String(raw.todayLocal || ''),
    yesterdayLocal: String(raw.yesterdayLocal || ''),
    localTimeStr: String(raw.localTimeStr || ''),
    nextMidnightMs: Number(raw.nextMidnightMs) || serverNowMs + 3600_000,
    msUntilMidnight: Math.max(1000, Number(raw.msUntilMidnight) || 3600_000),
    clockOffsetMs,
  };
}

function mirrorSeriesToCloudIfSignedIn(uid: string | undefined, status: SeriesStatus): void {
  if (!uid || status.streakCount <= 0 || !status.lastCompletedLocalDate) return;
  void syncSeriesBackupToFirestore(uid, {
    streakCount: status.streakCount,
    bestStreak: status.bestStreak,
    lastCompletedLocalDate: status.lastCompletedLocalDate,
    edge5FreezeCount: status.edge5FreezeCount,
    consecutiveFreezeRecoveries: status.consecutiveFreezeRecoveries,
    cleanActiveStreak: status.cleanActiveStreak,
    backupToken: status.backupToken,
  });
}

export async function fetchServerSeriesStatus(identity: {
  uid?: string;
  username?: string;
}): Promise<SeriesStatus | null> {
  const visitorId = getOrCreateVisitorId();
  const { timeZone, tzOffsetMinutes } = getBrowserTimeZoneInfo();
  const token = await getFirebaseIdToken().catch(() => null);
  const localBackup = await loadBestLocalSeriesBackup(identity.uid).catch(() => null);

  // Send local/cloud backup whenever streakCount > 0 (signed OR legacy unsigned) so reloads/restarts never drop to 0
  const clientBackupPayload =
    localBackup && localBackup.streakCount > 0 && localBackup.lastCompletedLocalDate
      ? {
          streakCount: localBackup.streakCount,
          bestStreak: localBackup.bestStreak,
          lastCompletedLocalDate: localBackup.lastCompletedLocalDate,
          edge5FreezeCount: localBackup.edge5FreezeCount,
          consecutiveFreezeRecoveries: localBackup.consecutiveFreezeRecoveries,
          cleanActiveStreak: localBackup.cleanActiveStreak,
          backupToken: localBackup.backupToken || '',
        }
      : undefined;

  const cachedClockOffset = loadCachedSeriesStatus(identity.uid)?.clockOffsetMs || 0;
  const pendingComplete = getPendingSeriesComplete(
    formatLocalDateForZone(Date.now() + cachedClockOffset, timeZone),
    identity.uid
  );
  if (pendingComplete) {
    try {
      const compRes = await fetch('/api/series/complete', {
        method: 'POST',
        keepalive: true,
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(identity.uid ? { 'x-user-uid': identity.uid } : {}),
          ...(identity.username ? { 'x-username': identity.username } : {}),
          'x-visitor-id': visitorId,
          'x-timezone': timeZone,
        },
        body: JSON.stringify({
          uid: identity.uid || undefined,
          username: identity.username || undefined,
          visitorId,
          timeZone,
          tzOffsetMinutes,
          reason: pendingComplete.reason,
          clientBackup: clientBackupPayload,
        }),
      });
      const compJson = await compRes.json().catch(() => null);
      if (compRes.ok && compJson?.series) {
        clearPendingSeriesComplete(identity.uid);
        const normalizedComp = normalizeServerSeriesPayload(compJson.series);
        if (normalizedComp) {
          saveCachedSeriesStatus(normalizedComp, identity.uid);
          mirrorSeriesToCloudIfSignedIn(identity.uid, normalizedComp);
          return normalizedComp;
        }
      }
    } catch {
      // fall through to sync
    }
  }

  const res = await fetch('/api/series/sync', {
    method: 'POST',
    keepalive: true,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(identity.uid ? { 'x-user-uid': identity.uid } : {}),
      ...(identity.username ? { 'x-username': identity.username } : {}),
      'x-visitor-id': visitorId,
      'x-timezone': timeZone,
    },
    body: JSON.stringify({
      uid: identity.uid || undefined,
      username: identity.username || undefined,
      visitorId,
      timeZone,
      tzOffsetMinutes,
      clientBackup: clientBackupPayload,
    }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.series) return null;
  const normalized = normalizeServerSeriesPayload(json.series);
  if (normalized) {
    if (normalized.completedToday) {
      clearPendingSeriesComplete(identity.uid);
    }
    saveCachedSeriesStatus(normalized, identity.uid);
    mirrorSeriesToCloudIfSignedIn(identity.uid, normalized);
  }
  return normalized;
}

export async function completeServerSeriesToday(identity: {
  uid?: string;
  username?: string;
  reason?: SeriesWatchReason;
}): Promise<{ status: SeriesStatus; incrementedNow: boolean; unfrozenNow: boolean } | null> {
  const visitorId = getOrCreateVisitorId();
  const { timeZone, tzOffsetMinutes } = getBrowserTimeZoneInfo();
  const [token, localBackup] = await Promise.all([
    getFirebaseIdToken().catch(() => null),
    loadBestLocalSeriesBackup(identity.uid).catch(() => null),
  ]);
  const clientBackupPayload =
    localBackup && localBackup.streakCount > 0 && localBackup.lastCompletedLocalDate
      ? {
          streakCount: localBackup.streakCount,
          bestStreak: localBackup.bestStreak,
          lastCompletedLocalDate: localBackup.lastCompletedLocalDate,
          edge5FreezeCount: localBackup.edge5FreezeCount,
          consecutiveFreezeRecoveries: localBackup.consecutiveFreezeRecoveries,
          cleanActiveStreak: localBackup.cleanActiveStreak,
          backupToken: localBackup.backupToken || '',
        }
      : undefined;

  const res = await fetch('/api/series/complete', {
    method: 'POST',
    keepalive: true,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(identity.uid ? { 'x-user-uid': identity.uid } : {}),
      ...(identity.username ? { 'x-username': identity.username } : {}),
      'x-visitor-id': visitorId,
      'x-timezone': timeZone,
    },
    body: JSON.stringify({
      uid: identity.uid || undefined,
      username: identity.username || undefined,
      visitorId,
      timeZone,
      tzOffsetMinutes,
      reason: identity.reason || 'watch_video',
      clientBackup: clientBackupPayload,
    }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.series) return null;
  const normalized = normalizeServerSeriesPayload(json.series);
  if (!normalized) return null;
  clearPendingSeriesComplete(identity.uid);
  saveCachedSeriesStatus(normalized, identity.uid);
  mirrorSeriesToCloudIfSignedIn(identity.uid, normalized);
  return {
    status: normalized,
    incrementedNow: Boolean(json.incrementedNow),
    unfrozenNow: Boolean(json.unfrozenNow),
  };
}

export function flushSeriesOnUnload(identity: {
  uid?: string;
  username?: string;
  status?: SeriesStatus | null;
}): void {
  if (typeof window === 'undefined') return;
  const resolvedUid = getEffectiveUidForCache(identity.uid);
  if (identity.status) {
    saveCachedSeriesStatus(identity.status, resolvedUid, { skipBroadcast: true });
  }
  const visitorId = getOrCreateVisitorId();
  const { timeZone, tzOffsetMinutes } = getBrowserTimeZoneInfo();
  const todayLocal = formatLocalDateForZone(Date.now() + (identity.status?.clockOffsetMs || 0), timeZone);
  const pending = getPendingSeriesComplete(todayLocal, resolvedUid);
  const backupSrc = identity.status || loadCachedSeriesStatus(resolvedUid);
  const clientBackup =
    backupSrc && backupSrc.streakCount > 0 && backupSrc.lastCompletedLocalDate
      ? {
          streakCount: backupSrc.streakCount,
          bestStreak: backupSrc.bestStreak,
          lastCompletedLocalDate: backupSrc.lastCompletedLocalDate,
          edge5FreezeCount: backupSrc.edge5FreezeCount,
          consecutiveFreezeRecoveries: backupSrc.consecutiveFreezeRecoveries,
          cleanActiveStreak: backupSrc.cleanActiveStreak,
          backupToken: backupSrc.backupToken || '',
        }
      : undefined;

  const endpoint = pending ? '/api/series/complete' : '/api/series/sync';
  const payload = JSON.stringify({
    uid: resolvedUid || undefined,
    username: identity.username || undefined,
    visitorId,
    timeZone,
    tzOffsetMinutes,
    ...(pending ? { reason: pending.reason } : {}),
    clientBackup,
  });

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      const sent = navigator.sendBeacon(endpoint, blob);
      if (sent) return;
    }
  } catch {
    // fallback to keepalive fetch
  }

  try {
    fetch(endpoint, {
      method: 'POST',
      keepalive: true,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(resolvedUid ? { 'x-user-uid': resolvedUid } : {}),
        ...(identity.username ? { 'x-username': identity.username } : {}),
        'x-visitor-id': visitorId,
        'x-timezone': timeZone,
      },
      body: payload,
    }).catch(() => {});
  } catch {
    // ignore unload errors
  }
}

export function getNotifiedSeriesDay(): string {
  try {
    return localStorage.getItem(`${SERIES_NOTIFIED_DAY_KEY}__${storageScope()}`) || '';
  } catch {
    return '';
  }
}

export function markSeriesDayNotified(localDate: string): void {
  try {
    localStorage.setItem(`${SERIES_NOTIFIED_DAY_KEY}__${storageScope()}`, localDate);
  } catch {
    // ignore
  }
}

function storageScope(): string {
  try {
    const raw = localStorage.getItem('multiscroll_user_account_v3');
    const acc = raw ? JSON.parse(raw) : null;
    if (!acc || !acc.isLoggedIn || acc.provider === 'guest') return 'guest';
    if (acc.firebaseUid) return `uid_${String(acc.firebaseUid).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)}`;
    if (acc.username) return `u_${String(acc.username).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 48)}`;
    return 'guest';
  } catch {
    return 'guest';
  }
}

export function dispatchSeriesReminderNotification(params: {
  todayLocal: string;
  streakCount: number;
  status?: SeriesLifecycleStatus;
  frozenDays?: number;
  maxFreezeDays?: number;
  deadReason?: 'missed_day' | 'missed_over_5_days' | 'repeated_5d_freeze' | null;
  isMidnightRollover?: boolean;
}): boolean {
  if (!params.todayLocal) return false;
  if (getNotifiedSeriesDay() === params.todayLocal) return false;
  markSeriesDayNotified(params.todayLocal);

  let title = params.isMidnightRollover
    ? '🕛 Minuit ! Monte ta flamme 🔥'
    : 'Rappel Flamme MultiScroll 🔥';
  let body =
    params.streakCount > 0
      ? params.isMidnightRollover
        ? `Minuit est passé ! Regarde du contenu aujourd’hui pour monter ta flamme à ${params.streakCount + 1}j (gel protecteur jusqu’à 5 jours).`
        : `Flamme à ${params.streakCount}j ! Regarde du contenu aujourd’hui pour monter ta flamme à ${params.streakCount + 1}j.`
      : 'Regarde du contenu aujourd’hui sur MultiScroll pour allumer ta flamme (1j) 🔥';

  if (params.status === 'frozen') {
    const fDays = Math.max(1, params.frozenDays || 1);
    const maxF = Math.max(1, params.maxFreezeDays || 5);
    title = fDays >= maxF ? '❄️ Dernier jour pour sauver ta flamme !' : `❄️ Flamme gelée (${fDays}j/${maxF}j) !`;
    body = `Tu as manqué ${fDays} jour${fDays > 1 ? 's' : ''} (flamme à ${params.streakCount}j). Regarde du contenu avant minuit pour passer à ${params.streakCount + 1}j (expire après ${maxF} jours manqués).`;
  } else if (params.status === 'dead') {
    title = '💀 Série perdue !';
    body =
      'Tu as manqué plus de 5 jours sans activité et ta flamme s’est éteinte. Regarde du contenu aujourd’hui pour repartir à 1j 🔥';
  }

  notificationService.addNotification({
    type: 'system',
    title,
    message: body,
  });

  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        icon: '/logo.png',
        tag: `multiscroll-series-${params.todayLocal}`,
      });
    } catch {
      // ignore desktop notification failure
    }
  }
  return true;
}

export function dispatchSeriesCompletedNotification(streakCount: number, unfrozenNow = false): void {
  const title = unfrozenNow
    ? `🔥 Série dégelée & montée à ${streakCount} jour${streakCount > 1 ? 's' : ''} !`
    : `Série validée : ${streakCount} jour${streakCount > 1 ? 's' : ''} 🔥`;
  const body = unfrozenNow
    ? 'Sauvegarde automatique enregistrée ! Ta série est sauvée et montée pour aujourd’hui.'
    : 'Bravo ! Sauvegarde automatique effectuée jusqu’à minuit.';
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        icon: '/logo.png',
        tag: 'multiscroll-series-completed',
      });
    } catch {
      // ignore
    }
  }
}

export async function requestSeriesNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  try {
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      new Notification('Rappels Série activés 🔥', {
        body: 'Chaque jour à minuit (selon ton fuseau horaire), tu recevras un rappel pour continuer ta série.',
        icon: '/logo.png',
      });
    }
    return result;
  } catch {
    return Notification.permission;
  }
}
