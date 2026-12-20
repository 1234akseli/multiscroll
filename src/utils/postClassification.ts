import { FeedTab, MediaItem } from '../types/feed';
import { UserAccount } from './storage';

export function isOwnerAccount(user?: UserAccount | null): boolean {
  if (!user || !user.isLoggedIn || user.provider === 'guest') return false;
  return user.isOwner === true;
}

export type ContentVisibilityType =
  | 'videos'
  | 'images'
  | 'games'
  | 'apps'
  | 'films'
  | 'music'
  | 'gifs'
  | 'powerpoint'
  | 'camera'
  | 'text';

export interface ContentVisibilityOption {
  id: ContentVisibilityType;
  label: string;
  emoji: string;
  tab: FeedTab;
}

export const CONTENT_VISIBILITY_OPTIONS: ContentVisibilityOption[] = [
  { id: 'videos', label: 'Vidéos', emoji: '🎬', tab: 'videos' },
  { id: 'images', label: 'Images', emoji: '🖼️', tab: 'images' },
  { id: 'games', label: 'Jeux', emoji: '🎮', tab: 'games' },
  { id: 'apps', label: 'Applis', emoji: '📱', tab: 'apps' },
  { id: 'films', label: 'Films (+20 min)', emoji: '🎞️', tab: 'films' },
  { id: 'music', label: 'Musique', emoji: '🎵', tab: 'music' },
  { id: 'gifs', label: 'GIFs', emoji: '✨', tab: 'gifs' },
  { id: 'powerpoint', label: 'PowerPoint', emoji: '📊', tab: 'powerpoint' },
  { id: 'camera', label: 'Filtres AR', emoji: '🎭', tab: 'camera' },
  { id: 'text', label: 'Textes', emoji: '📝', tab: 'foryou' },
];

export const ALL_CONTENT_VISIBILITY_TYPES: ContentVisibilityType[] = CONTENT_VISIBILITY_OPTIONS.map((o) => o.id);

export const MAX_VIDEO_SECONDS = 600; // Vidéos obligatoirement < 10 minutes (< 600s)
export const MIN_FILM_SECONDS = 20 * 60 + 1; // Films obligatoirement > 20 minutes (1201s+)
export const MIN_FILM_MINUTES = 21; // Strictly > 20 minutes (21+ min)

/**
 * Probes the real duration (in seconds) of a local File before uploading,
 * using a temporary <video preload="metadata"> element with a safe timeout.
 */
export function probeLocalVideoDuration(file: File, timeoutMs = 4500): Promise<number | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined' || !file) {
      resolve(null);
      return;
    }
    const url = URL.createObjectURL(file);
    const vid = document.createElement('video');
    vid.preload = 'metadata';
    vid.muted = true;
    let settled = false;
    const finish = (val: number | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      try {
        vid.removeAttribute('src');
        vid.load();
      } catch {}
      try {
        URL.revokeObjectURL(url);
      } catch {}
      resolve(val);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    vid.onloadedmetadata = () => {
      const d = vid.duration;
      finish(Number.isFinite(d) && d > 0 ? d : null);
    };
    vid.onerror = () => finish(null);
    vid.src = url;
  });
}

/**
 * Enforces strictly that a Film MUST be > 20 minutes (> 1200s / filmDurationMinutes > 20).
 * Anything <= 20 min is classified as a regular Video, NEVER a Film.
 */
export function isStrictFilmPost(item: MediaItem): boolean {
  if (!item) return false;
  const isFilmCategoryOrMeta =
    item.category === 'films' ||
    (typeof item.filmDurationMinutes === 'number' && item.filmDurationMinutes > 20) ||
    Boolean(item.filmDirector && item.filmDirector.trim().length > 0);

  if (!isFilmCategoryOrMeta) return false;

  const durationSec = typeof item.duration === 'number' ? item.duration : 0;
  const filmMins = typeof item.filmDurationMinutes === 'number' ? item.filmDurationMinutes : 0;

  // If explicit short video duration is known (<= 1200s = 20 min), reject from Films unless filmDurationMinutes > 20 overrides metadata-less seed
  if (durationSec > 0 && durationSec <= 1200 && filmMins <= 20) {
    return false;
  }
  if (filmMins > 0 && filmMins <= 20) {
    return false;
  }
  return durationSec > 1200 || filmMins > 20;
}

/**
 * Strictly classifies every MediaItem into ONE mutually-exclusive content category
 * so Images never leak camera filters/GIFs/videos, Videos never leak Games/Apps,
 * and Films only contain > 20 min features.
 */
export function classifyPostContentType(item: MediaItem): ContentVisibilityType {
  if (!item) return 'videos';

  if (item.type === 'playable_app' || item.category === 'apps' || Boolean(item.customAppConfig)) {
    return 'apps';
  }
  if (item.type === 'playable_game' || item.category === 'games' || Boolean(item.customGameConfig)) {
    return 'games';
  }
  if (item.type === 'audio_track' || item.category === 'music') {
    return 'music';
  }
  if (item.type === 'presentation' || item.category === 'powerpoint') {
    return 'powerpoint';
  }

  const mediaUrlLower = (item.mediaUrl || '').toLowerCase();
  if (
    item.type === 'gif' ||
    item.category === 'gifs' ||
    /\.gif(\?.*)?$/i.test(mediaUrlLower) ||
    mediaUrlLower.startsWith('data:image/gif')
  ) {
    return 'gifs';
  }

  const isExplicitArFilter =
    Boolean(item.customFilterConfig) ||
    (Boolean(item.filterApplied) && !item.id?.startsWith('filt_6ai_')) ||
    item.id?.startsWith('filt_cam_') ||
    item.id?.startsWith('gen_filt_') ||
    (item.category === 'camera' && item.type !== 'photo');
  if (isExplicitArFilter) {
    return 'camera';
  }

  if (item.type === 'text_post' || (item.category as string) === 'text') {
    return 'text';
  }

  if (isStrictFilmPost(item)) {
    return 'films';
  }

  const looksLikeVideoUrl =
    /\.(mp4|webm|mov|mkv|m4v|avi)(\?.*)?$/i.test(mediaUrlLower) ||
    mediaUrlLower.startsWith('data:video/');
  const looksLikeImageUrl =
    /\.(jpg|jpeg|png|webp|bmp)(\?.*)?$/i.test(mediaUrlLower) ||
    mediaUrlLower.startsWith('data:image/');

  if ((item.type === 'photo' || (item.type as string) === 'image') && !looksLikeVideoUrl) {
    return 'images';
  }
  if ((item.category as string) === 'images' && !looksLikeVideoUrl) {
    return 'images';
  }
  if (looksLikeImageUrl && item.type !== 'video' && (item.category as string) !== 'videos' && item.category !== 'films') {
    return 'images';
  }

  return 'videos';
}

export function matchesStrictFeedTab(item: MediaItem, tab: FeedTab): boolean {
  if (tab === 'foryou' || tab === 'following' || tab === 'favorites') {
    return true;
  }
  const kind = classifyPostContentType(item);
  if (tab === 'images') return kind === 'images';
  if (tab === 'videos') return kind === 'videos';
  if (tab === 'games') return kind === 'games';
  if (tab === 'apps') return kind === 'apps';
  if (tab === 'films') return kind === 'films';
  if (tab === 'music') return kind === 'music';
  if (tab === 'gifs') return kind === 'gifs';
  if (tab === 'powerpoint') return kind === 'powerpoint';
  if (tab === 'camera') return kind === 'camera';
  return true;
}

export function normalizeAuthorHandle(username?: string | null): string {
  return String(username || '').trim().toLowerCase().replace(/^@+/, '');
}

/**
 * Matches ONLY unseen videos (or long-form video films) published by creators the user follows.
 */
export function isUnseenSubscriptionVideo(
  item: MediaItem,
  followingSet: Set<string>,
  seenIdsSet: Set<string>
): boolean {
  if (!item || !item.id) return false;
  if (seenIdsSet.has(item.id)) return false;
  const authorHandle = normalizeAuthorHandle(item.author?.username);
  if (!authorHandle || !followingSet.has(authorHandle)) return false;
  const kind = classifyPostContentType(item);
  return kind === 'videos' || kind === 'films';
}

/**
 * Computes real-time trending score combining multi-signal engagement
 * (likes, comments, bookmarks, shares, views, tips, viral boost) with recency velocity decay.
 */
export function computeTrendingScore(item: MediaItem, nowMs = Date.now()): number {
  if (!item) return 0;
  const likes = Math.max(0, Number(item.likes) || 0);
  const comments = Math.max(
    0,
    Number(item.commentsCount) || (Array.isArray(item.comments) ? item.comments.length : 0)
  );
  const bookmarks = Math.max(0, Number(item.bookmarksCount) || 0);
  const shares = Math.max(0, Number(item.sharesCount) || 0);
  const views = Math.max(0, Number(item.views) || 0);
  const tips = Math.max(0, Number(item.tipTotalEur) || 0);
  const viralBoost = item.engagementTier === 'viral_boosted' ? 35 : 0;

  const rawEngagement =
    likes * 4 +
    comments * 5 +
    bookmarks * 6 +
    shares * 7 +
    views * 0.15 +
    tips * 10 +
    viralBoost;

  const createdMs = new Date(item.createdAt || 0).getTime();
  const ageHours =
    Number.isFinite(createdMs) && createdMs > 0
      ? Math.max(0, (nowMs - createdMs) / 3600000)
      : 96;
  const velocityDecay = Math.exp(-ageHours / 96);

  return rawEngagement * (0.45 + 0.55 * velocityDecay) + velocityDecay * 0.5;
}

export function sortTrendingItems(items: MediaItem[], nowMs = Date.now()): MediaItem[] {
  return [...items].sort((a, b) => {
    const scoreDiff = computeTrendingScore(b, nowMs) - computeTrendingScore(a, nowMs);
    if (Math.abs(scoreDiff) > 0.0001) return scoreDiff;
    return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
  });
}

export function normalizeSearchText(input?: string | null): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[@#]/g, ' ')
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const SEARCH_STOPWORDS = new Set([
  'le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'au', 'aux', 'et', 'ou',
  'a', 'en', 'sur', 'dans', 'par', 'pour', 'the', 'of', 'in', 'on', 'to', 'and',
]);

export function tokenizeSearchQuery(query: string): string[] {
  const normalized = normalizeSearchText(query);
  if (!normalized) return [];
  const rawTokens = normalized.split(' ').filter(Boolean);
  if (rawTokens.length <= 1) return rawTokens;
  const meaningful = rawTokens.filter((t) => !(t.length <= 2 && SEARCH_STOPWORDS.has(t)));
  return meaningful.length > 0 ? meaningful : rawTokens;
}

export function scorePostSearchMatch(
  item: MediaItem,
  query: string,
  localizedTitle?: string
): number {
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) return 0;

  const titleNorm = normalizeSearchText(`${item.title || ''} ${localizedTitle || ''}`);
  const authorNorm = normalizeSearchText(`${item.author?.name || ''} ${item.author?.username || ''}`);
  const tagsNorm = normalizeSearchText((item.tags || []).join(' '));
  const corpus = normalizeSearchText(
    [
      item.title,
      localizedTitle,
      item.caption,
      item.category,
      item.filterApplied,
      item.filmDirector,
      item.customGameConfig?.genre,
      item.customGameConfig?.playerPrompt,
      item.customAppConfig?.categoryLabel,
      item.customAppConfig?.playerPrompt,
      item.presentationMeta?.deckTitle,
      item.presentationMeta?.topic,
      item.musicAlbumMeta?.albumName,
      item.musicAlbumMeta?.artist,
      item.textContent,
      item.author?.name,
      item.author?.username,
      ...(item.tags || []),
    ]
      .filter(Boolean)
      .join(' ')
  );

  if (!corpus) return 0;
  for (const tok of tokens) {
    if (!corpus.includes(tok)) return 0;
  }

  const fullQueryNorm = normalizeSearchText(query);
  let score = 20;
  if (titleNorm === fullQueryNorm) score += 200;
  else if (titleNorm.includes(fullQueryNorm)) score += 90;
  if (authorNorm === fullQueryNorm) score += 120;
  else if (authorNorm.includes(fullQueryNorm)) score += 60;
  if (tagsNorm.includes(fullQueryNorm)) score += 45;

  for (const tok of tokens) {
    if (titleNorm.includes(tok)) score += 28;
    if (authorNorm.includes(tok)) score += 18;
    if (tagsNorm.includes(tok)) score += 14;
  }
  return score;
}

export function scoreCreatorSearchMatch(
  creator: { name?: string | null; username?: string | null; bio?: string | null },
  query: string
): number {
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) return 0;

  const nameNorm = normalizeSearchText(creator.name);
  const usernameNorm = normalizeSearchText(creator.username);
  const bioNorm = normalizeSearchText(creator.bio);
  const corpus = `${nameNorm} ${usernameNorm} ${bioNorm}`.trim();
  if (!corpus) return 0;

  for (const tok of tokens) {
    if (!corpus.includes(tok)) return 0;
  }

  const fullNorm = normalizeSearchText(query);
  let score = 25;
  if (usernameNorm === fullNorm || nameNorm === fullNorm) score += 220;
  else if (usernameNorm.startsWith(fullNorm) || nameNorm.startsWith(fullNorm)) score += 120;
  else if (usernameNorm.includes(fullNorm) || nameNorm.includes(fullNorm)) score += 70;

  for (const tok of tokens) {
    if (usernameNorm.includes(tok)) score += 30;
    if (nameNorm.includes(tok)) score += 25;
  }
  return score;
}


