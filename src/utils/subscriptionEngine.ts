/**
 * Subscription Tiers & Anti-Spam Quotas Engine
 * Strictly dedicated to Subscriptions & Daily Quotas (separated cleanly from Ads & Live follower checks).
 */

export type SubscriptionPlanId = 'free' | 'plus' | 'studio';
export type QuotaKind = 'game' | 'app' | 'filter' | 'post';

export interface SubscriptionPlanSpec {
  id: SubscriptionPlanId;
  name: string;
  tagline: string;
  priceMonthly: string;
  badgeLabel: string;
  accentHex: string;
  gamesPerDay: number;
  appsPerDay: number;
  filtersPerDay: number;
  postsPerDay: number;
  cooldownSeconds: number;
  maxClipSeconds: number;
  canExportGameHtml: boolean;
  canPriority6AI: boolean;
  canVerifiedBadge: boolean;
  canPlaybackControls: boolean;
  canWatermarkFreeClip: boolean;
  canDirectDownloadMedia: boolean;
  canCustomProfilePro: boolean;
  canProBadge: boolean;
  canOfflineFavorites: boolean;
  canAiDiagnostics: boolean;
  adsDisabled: boolean;
  adInterval: number;
  highlights: string[];
}

export const CURRENT_QUOTA_SCHEMA_VERSION = 3;

export interface UserSubscriptionState {
  schemaVersion?: number;
  plan: SubscriptionPlanId;
  quotaDate: string;
  gamesUsedToday: number;
  appsUsedToday: number;
  filtersUsedToday: number;
  postsUsedToday: number;
  referralBonusCreations?: number;
  lastPublishTimestamp?: number;
  resetEpoch?: number;
}

export const SUBSCRIPTION_PLANS: Record<SubscriptionPlanId, SubscriptionPlanSpec> = {
  free: {
    id: 'free',
    name: 'Gratuit',
    tagline: '10 créations par catégorie / jour',
    priceMonthly: '0 €/mois',
    badgeLabel: 'Gratuit',
    accentHex: '#94a3b8',
    gamesPerDay: 10,
    appsPerDay: 10,
    filtersPerDay: 10,
    postsPerDay: 10,
    cooldownSeconds: 12,
    maxClipSeconds: 15,
    canExportGameHtml: false,
    canPriority6AI: false,
    canVerifiedBadge: false,
    canPlaybackControls: false,
    canWatermarkFreeClip: false,
    canDirectDownloadMedia: false,
    canCustomProfilePro: false,
    canProBadge: false,
    canOfflineFavorites: false,
    canAiDiagnostics: true,
    adsDisabled: false,
    adInterval: 3,
    highlights: [
      '10 créations de jeux 6-IA sur-mesure / jour',
      '10 applis interactives & 10 filtres AR / jour',
      '10 publications médias (vidéo, photo, son, PPT) / jour',
      'Clips 15s avec filigrane @MultiScroll',
      'Console de test des IA & fil communautaire complet',
      'Publicités standard dans le flux (toutes les 3 publications)',
    ],
  },
  plus: {
    id: 'plus',
    name: 'MultiScroll Plus',
    tagline: 'Badge Pro doré, Quotas x5 (50+/jour), vitesse 0.5x–2x, PiP & Clips 30s',
    priceMonthly: '4,99 €/mois',
    badgeLabel: 'Pro Plus',
    accentHex: '#f97316',
    gamesPerDay: 50,
    appsPerDay: 50,
    filtersPerDay: 50,
    postsPerDay: 80,
    cooldownSeconds: 3,
    maxClipSeconds: 30,
    canExportGameHtml: true,
    canPriority6AI: true,
    canVerifiedBadge: true,
    canPlaybackControls: true,
    canWatermarkFreeClip: false,
    canDirectDownloadMedia: false,
    canCustomProfilePro: true,
    canProBadge: true,
    canOfflineFavorites: true,
    canAiDiagnostics: true,
    adsDisabled: false,
    adInterval: 15,
    highlights: [
      'Badge Pro doré animé à côté de votre nom & badge vérifié',
      '50 jeux, 50 applis & 50 filtres AR 6-IA / jour + 80 médias',
      'Favoris vidéo hors-ligne (IndexedDB) + Export Web HTML5',
      'Vitesse vidéo & film (0.5x à 2x), Picture-in-Picture & Clip 30s HD',
      'Thèmes, bannières & signatures Pro personnalisées',
      'Publicités très allégées (-80 %) & délai réduit à 3s',
    ],
  },
  studio: {
    id: 'studio',
    name: 'Studio VIP',
    tagline: 'Badge Pro doré VIP, 200+ créations/j, 0 pub, Clips 60s sans logo & download',
    priceMonthly: '12,99 €/mois',
    badgeLabel: 'Pro VIP',
    accentHex: '#f59e0b',
    gamesPerDay: 200,
    appsPerDay: 200,
    filtersPerDay: 200,
    postsPerDay: 500,
    cooldownSeconds: 0,
    maxClipSeconds: 60,
    canExportGameHtml: true,
    canPriority6AI: true,
    canVerifiedBadge: true,
    canPlaybackControls: true,
    canWatermarkFreeClip: true,
    canDirectDownloadMedia: true,
    canCustomProfilePro: true,
    canProBadge: true,
    canOfflineFavorites: true,
    canAiDiagnostics: true,
    adsDisabled: true,
    adInterval: 0,
    highlights: [
      'Badge Pro doré animé Studio VIP + mise en avant prioritaire',
      '200 jeux, 200 applis, 200 filtres AR & 500 médias / jour',
      'Zéro publicité dans tout le flux + 0s délai anti-spam instantané',
      'Clips 60s HD sans filigrane + téléchargement direct & Favoris hors-ligne',
      'Vitesse 0.5x–2x, PiP, Export HTML5 illimité & Diagnostic Live des IA',
      'Personnalisation Pro complète (bannière, signature & thèmes)',
    ],
  },
};

const STORAGE_KEY_PREFIX = 'multiscroll_sub_state_v1_';

const VISITOR_ID_STORAGE_KEY = 'multiscroll_visitor_id_v1';
const VISITOR_ID_COOKIE_NAME = 'ms_visitor_client_v1';
let memoryVisitorIdFallback = '';

function readCookieValue(name: string): string {
  try {
    if (typeof document === 'undefined' || !document.cookie) return '';
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]+)`));
    return m ? decodeURIComponent(m[1]).trim() : '';
  } catch {
    return '';
  }
}

function writeDurableClientCookie(name: string, val: string): void {
  try {
    if (typeof document === 'undefined') return;
    const isHttps = typeof location !== 'undefined' && location.protocol === 'https:';
    const flags = isHttps
      ? '; Max-Age=31536000; Path=/; SameSite=None; Secure; Partitioned'
      : '; Max-Age=31536000; Path=/; SameSite=Lax';
    document.cookie = `${name}=${encodeURIComponent(val)}${flags}`;
  } catch {
    // ignore cookie errors in restricted contexts
  }
}

export function getOrCreateVisitorId(): string {
  try {
    const lsVal = localStorage.getItem(VISITOR_ID_STORAGE_KEY) || '';
    const ckVal = readCookieValue(VISITOR_ID_COOKIE_NAME);
    const existing = /^[a-zA-Z0-9._:-]{6,64}$/.test(lsVal)
      ? lsVal
      : /^[a-zA-Z0-9._:-]{6,64}$/.test(ckVal)
      ? ckVal
      : '';
    if (existing) {
      if (lsVal !== existing) localStorage.setItem(VISITOR_ID_STORAGE_KEY, existing);
      if (ckVal !== existing) writeDurableClientCookie(VISITOR_ID_COOKIE_NAME, existing);
      return existing;
    }
    const generated = `ms_v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(VISITOR_ID_STORAGE_KEY, generated);
    writeDurableClientCookie(VISITOR_ID_COOKIE_NAME, generated);
    return generated;
  } catch {
    if (!memoryVisitorIdFallback) {
      const ckVal = readCookieValue(VISITOR_ID_COOKIE_NAME);
      memoryVisitorIdFallback = /^[a-zA-Z0-9._:-]{6,64}$/.test(ckVal)
        ? ckVal
        : `ms_v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    }
    return memoryVisitorIdFallback;
  }
}

export function getTodayDateKey(): string {
  try {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function normalizeSubscriptionState(
  raw?: Partial<UserSubscriptionState> | null
): UserSubscriptionState {
  const today = getTodayDateKey();
  const plan: SubscriptionPlanId =
    raw?.plan === 'plus' || raw?.plan === 'studio' ? raw.plan : 'free';
  const keepTodayCounts = raw?.quotaDate === today;
  const referralBonus = Math.max(0, Math.min(300, Math.floor(Number(raw?.referralBonusCreations) || 0)));
  const resetEpoch = Math.max(0, Math.floor(Number(raw?.resetEpoch) || 0));

  return {
    schemaVersion: CURRENT_QUOTA_SCHEMA_VERSION,
    plan,
    quotaDate: today,
    gamesUsedToday: keepTodayCounts
      ? Math.max(0, Math.min(1000, Math.floor(Number(raw?.gamesUsedToday) || 0)))
      : 0,
    appsUsedToday: keepTodayCounts
      ? Math.max(0, Math.min(1000, Math.floor(Number(raw?.appsUsedToday) || 0)))
      : 0,
    filtersUsedToday: keepTodayCounts
      ? Math.max(0, Math.min(1000, Math.floor(Number(raw?.filtersUsedToday) || 0)))
      : 0,
    postsUsedToday: keepTodayCounts
      ? Math.max(0, Math.min(1000, Math.floor(Number(raw?.postsUsedToday) || 0)))
      : 0,
    referralBonusCreations: referralBonus,
    lastPublishTimestamp:
      keepTodayCounts && typeof raw?.lastPublishTimestamp === 'number' && raw.lastPublishTimestamp <= Date.now()
        ? raw.lastPublishTimestamp
        : undefined,
    ...(resetEpoch > 0 ? { resetEpoch } : {}),
  };
}

export function mergeSubscriptionStates(
  a?: Partial<UserSubscriptionState> | null,
  b?: Partial<UserSubscriptionState> | null,
  authoritativePlan?: SubscriptionPlanId
): UserSubscriptionState {
  const normA = normalizeSubscriptionState(a);
  const normB = normalizeSubscriptionState(b);
  const planRank = (p: SubscriptionPlanId) => (p === 'studio' ? 2 : p === 'plus' ? 1 : 0);
  const mergedPlan =
    authoritativePlan ||
    (planRank(normB.plan) >= planRank(normA.plan) ? normB.plan : normA.plan);
  const epochA = Number(normA.resetEpoch || 0);
  const epochB = Number(normB.resetEpoch || 0);

  if (epochB > epochA) {
    return normalizeSubscriptionState({
      ...normB,
      plan: mergedPlan,
      resetEpoch: epochB,
      referralBonusCreations: Math.max(normA.referralBonusCreations || 0, normB.referralBonusCreations || 0),
    });
  }
  if (epochA > epochB) {
    return normalizeSubscriptionState({
      ...normA,
      plan: mergedPlan,
      resetEpoch: epochA,
      referralBonusCreations: Math.max(normA.referralBonusCreations || 0, normB.referralBonusCreations || 0),
    });
  }

  return normalizeSubscriptionState({
    schemaVersion: CURRENT_QUOTA_SCHEMA_VERSION,
    plan: mergedPlan,
    quotaDate: getTodayDateKey(),
    gamesUsedToday: Math.max(normA.gamesUsedToday, normB.gamesUsedToday),
    appsUsedToday: Math.max(normA.appsUsedToday, normB.appsUsedToday),
    filtersUsedToday: Math.max(normA.filtersUsedToday, normB.filtersUsedToday),
    postsUsedToday: Math.max(normA.postsUsedToday, normB.postsUsedToday),
    referralBonusCreations: Math.max(normA.referralBonusCreations || 0, normB.referralBonusCreations || 0),
    lastPublishTimestamp: Math.max(normA.lastPublishTimestamp || 0, normB.lastPublishTimestamp || 0) || undefined,
    ...(epochA > 0 ? { resetEpoch: epochA } : {}),
  });
}

export function createResetSubscriptionState(
  current?: Partial<UserSubscriptionState> | null
): UserSubscriptionState {
  const norm = normalizeSubscriptionState(current);
  return {
    schemaVersion: CURRENT_QUOTA_SCHEMA_VERSION,
    plan: norm.plan,
    quotaDate: getTodayDateKey(),
    gamesUsedToday: 0,
    appsUsedToday: 0,
    filtersUsedToday: 0,
    postsUsedToday: 0,
    referralBonusCreations: norm.referralBonusCreations || 0,
    lastPublishTimestamp: undefined,
    resetEpoch: Math.max(Date.now(), (norm.resetEpoch || 0) + 1),
  };
}

export const subscriptionStorage = {
  load(userKey: string = 'guest'): UserSubscriptionState {
    try {
      const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${userKey}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        const normalized = normalizeSubscriptionState(parsed);
        if (parsed?.schemaVersion !== CURRENT_QUOTA_SCHEMA_VERSION || typeof parsed?.appsUsedToday !== 'number') {
          localStorage.setItem(`${STORAGE_KEY_PREFIX}${userKey}`, JSON.stringify(normalized));
        }
        return normalized;
      }
    } catch {
      // ignore storage errors
    }
    return normalizeSubscriptionState();
  },

  save(userKey: string = 'guest', state: Partial<UserSubscriptionState>): UserSubscriptionState {
    const normalized = normalizeSubscriptionState({
      ...state,
      schemaVersion: CURRENT_QUOTA_SCHEMA_VERSION,
    });
    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}${userKey}`, JSON.stringify(normalized));
    } catch {
      // ignore storage errors
    }
    return normalized;
  },
};

export function getQuotaStats(state: UserSubscriptionState, kind: QuotaKind): {
  used: number;
  limit: number;
  remaining: number;
  pct: number;
} {
  const norm = normalizeSubscriptionState(state);
  const spec = SUBSCRIPTION_PLANS[norm.plan];
  const bonus = Math.max(0, Math.floor(Number(norm.referralBonusCreations) || 0));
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
      ? norm.gamesUsedToday
      : kind === 'app'
      ? norm.appsUsedToday
      : kind === 'filter'
      ? norm.filtersUsedToday
      : norm.postsUsedToday;
  const remaining = Math.max(0, limit - used);
  const pct = Math.min(100, Math.round((used / Math.max(1, limit)) * 100));
  return { used, limit, remaining, pct };
}

export function checkPublishQuota(
  state: UserSubscriptionState,
  kind: QuotaKind,
  options?: { skipCooldown?: boolean }
): {
  allowed: boolean;
  reason?: 'quota_exceeded' | 'spam_cooldown';
  waitSeconds?: number;
  remaining: number;
  limit: number;
} {
  const norm = normalizeSubscriptionState(state);
  const spec = SUBSCRIPTION_PLANS[norm.plan];
  const { remaining, limit } = getQuotaStats(norm, kind);

  if (remaining <= 0) {
    return {
      allowed: false,
      reason: 'quota_exceeded',
      remaining: 0,
      limit,
    };
  }

  if (
    !options?.skipCooldown &&
    spec.cooldownSeconds > 0 &&
    norm.lastPublishTimestamp &&
    norm.lastPublishTimestamp <= Date.now()
  ) {
    const elapsedSec = (Date.now() - norm.lastPublishTimestamp) / 1000;
    if (elapsedSec >= 0 && elapsedSec < spec.cooldownSeconds) {
      return {
        allowed: false,
        reason: 'spam_cooldown',
        waitSeconds: Math.ceil(spec.cooldownSeconds - elapsedSec),
        remaining,
        limit,
      };
    }
  }

  return {
    allowed: true,
    remaining,
    limit,
  };
}

export function consumeQuota(
  state: UserSubscriptionState,
  kind: QuotaKind
): UserSubscriptionState {
  const norm = normalizeSubscriptionState(state);
  return {
    ...norm,
    schemaVersion: CURRENT_QUOTA_SCHEMA_VERSION,
    gamesUsedToday: kind === 'game' ? norm.gamesUsedToday + 1 : norm.gamesUsedToday,
    appsUsedToday: kind === 'app' ? norm.appsUsedToday + 1 : norm.appsUsedToday,
    filtersUsedToday: kind === 'filter' ? norm.filtersUsedToday + 1 : norm.filtersUsedToday,
    postsUsedToday: kind === 'post' ? norm.postsUsedToday + 1 : norm.postsUsedToday,
    lastPublishTimestamp: Date.now(),
  };
}

export type SubscriptionFeatureKey =
  | 'export_html'
  | 'priority_6ai'
  | 'verified_badge'
  | 'playback_controls'
  | 'long_clip_hd'
  | 'watermark_free_clip'
  | 'ad_free_vip'
  | 'custom_profile_pro'
  | 'direct_download'
  | 'pro_badge'
  | 'offline_favorites'
  | 'ai_diagnostics';

export function hasFeatureUnlocked(
  state: UserSubscriptionState,
  feature: SubscriptionFeatureKey
): boolean {
  const norm = normalizeSubscriptionState(state);
  const spec = SUBSCRIPTION_PLANS[norm.plan];
  switch (feature) {
    case 'export_html':
      return spec.canExportGameHtml;
    case 'priority_6ai':
      return spec.canPriority6AI;
    case 'verified_badge':
      return spec.canVerifiedBadge;
    case 'playback_controls':
      return spec.canPlaybackControls;
    case 'long_clip_hd':
      return spec.maxClipSeconds >= 30;
    case 'watermark_free_clip':
      return spec.canWatermarkFreeClip;
    case 'ad_free_vip':
      return spec.adsDisabled;
    case 'custom_profile_pro':
      return spec.canCustomProfilePro;
    case 'direct_download':
      return spec.canDirectDownloadMedia;
    case 'pro_badge':
      return spec.canProBadge;
    case 'offline_favorites':
      return spec.canOfflineFavorites;
    case 'ai_diagnostics':
      return spec.canAiDiagnostics;
    default:
      return false;
  }
}
