/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { MediaItem } from '../types/feed';
import {
  UserAccount,
  UserInterestProfile,
  extractSemanticTopics,
  storage,
} from './storage';
import {
  SelfTrainingAlgoState,
  computeSelfTrainedAdjustments,
  loadSelfTrainingModel,
} from './algoTrainer';

export interface AlgorithmScoreResult {
  score: number; // 0 to 100
  isEligible: boolean;
  reason: string;
  badgeLabel: string;
}

const REASON_STRINGS: Record<
  string,
  {
    priv: string;
    subs: string;
    friends: string;
    stalled: string;
    follow: string;
    taste: string;
    topic: string;
    cold: string;
    viral: string;
    fresh: string;
    discover: string;
    chronological: string;
  }
> = {
  fr: {
    priv: 'Contenu privé (visible uniquement par son auteur)',
    subs: 'Réservé aux abonnés du créateur',
    friends: 'Réservé aux amis mutuels',
    stalled: 'Diffusion ralentie après les premiers retours',
    follow: 'Créateur suivi · forte affinité',
    taste: 'Adapté à vos goûts et à votre temps d’attention',
    topic: 'Sélectionné selon vos thèmes favoris',
    cold: 'Nouveau contenu en phase de découverte',
    viral: 'Fort taux d’engagement et de partages',
    fresh: 'Publication récente mise en avant',
    discover: 'Découverte algorithmique auto-apprenante',
    chronological: 'Personnalisation désactivée · ordre chronologique',
  },
  en: {
    priv: 'Private content (visible only to the author)',
    subs: 'Subscribers only',
    friends: 'Mutual friends only',
    stalled: 'Reduced reach after low early engagement',
    follow: 'Followed creator · high affinity',
    taste: 'Matched to your likes, saves & watch completion',
    topic: 'Matched to your favorite topics & formats',
    cold: 'Fresh upload in discovery testing',
    viral: 'High engagement & share velocity',
    fresh: 'Recently published · freshness boost',
    discover: 'Self-trained algorithmic discovery',
    chronological: 'Personalization paused · chronological order',
  },
  es: {
    priv: 'Contenido privado (solo visible para el autor)',
    subs: 'Solo para suscriptores',
    friends: 'Solo para amigos mutuos',
    stalled: 'Alcance reducido tras bajo interés inicial',
    follow: 'Creador seguido · alta afinidad',
    taste: 'Recomendado por tus gustos y tiempo de atención',
    topic: 'Seleccionado según tus temas favoritos',
    cold: 'Nuevo contenido en fase de prueba',
    viral: 'Alta tasa de interacción',
    fresh: 'Publicación reciente destacada',
    discover: 'Descubrimiento algorítmico',
    chronological: 'Personalización desactivada · orden cronológico',
  },
  de: {
    priv: 'Privater Inhalt (nur für den Autor sichtbar)',
    subs: 'Nur für Abonnenten',
    friends: 'Nur für gegenseitige Freunde',
    stalled: 'Geringere Reichweite nach erstem Test',
    follow: 'Gefolgter Creator · hohe Affinität',
    taste: 'Passend zu deinen Likes & deiner Wiedergabezeit',
    topic: 'Basierend auf deinen Lieblingsthemen',
    cold: 'Neuer Beitrag in der Entdeckungsphase',
    viral: 'Hohe Interaktionsrate',
    fresh: 'Aktueller Beitrag im Trend',
    discover: 'Algorithmische Empfehlung',
    chronological: 'Personalisierung pausiert · chronologische Reihenfolge',
  },
  ja: {
    priv: '非公開コンテンツ（作成者のみ）',
    subs: '登録者限定コンテンツ',
    friends: '相互フレンド限定',
    stalled: '初期反応が低いため表示抑制中',
    follow: 'フォロー中のクリエイター',
    taste: '視聴時間と「いいね」履歴に基づくおすすめ',
    topic: 'あなたの興味テーマに基づくおすすめ',
    cold: '新着テスト配信中',
    viral: '高いエンゲージメント率',
    fresh: '最新トレンド投稿',
    discover: 'アルゴリズムによる発見',
    chronological: 'パーソナライズ停止中 · 新着順',
  },
  ar: {
    priv: 'محتوى خاص (مرئي للمؤلف فقط)',
    subs: 'للمشتركين فقط',
    friends: 'للأصدقاء المتبادلين فقط',
    stalled: 'تفاعل أولي منخفض',
    follow: 'منشئ تتابعه · تطابق عالٍ',
    taste: 'مختار حسب تفضيلاتك ومدة المشاهدة',
    topic: 'مختار حسب اهتماماتك المفضلة',
    cold: 'محتوى جديد قيد الاختبار',
    viral: 'نسبة تفاعل ومشاركة مرتفعة',
    fresh: 'منشور حديث الظهور',
    discover: 'اكتشاف خوارزمي متوازن',
    chronological: 'التخصيص متوقف · الترتيب الزمني',
  },
  zh: {
    priv: '私密内容（仅作者可见）',
    subs: '仅限订阅者可见',
    friends: '仅限互相关注好友',
    stalled: '初期互动较低，推荐降权',
    follow: '已关注创作者 · 高匹配度',
    taste: '根据你的点赞与观看时长精准推荐',
    topic: '根据你的兴趣主题智能推荐',
    cold: '新发布内容 · 冷启动探索中',
    viral: '高互动与高分享热度',
    fresh: '近期最新发布内容',
    discover: '智能探索推荐',
    chronological: '个性化已暂停 · 按时间排序',
  },
};

export function normalizeAlgoText(input: string): string {
  return String(input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const CATEGORY_SYNONYMS: Record<string, string> = {
  videos: 'video videos clip court reel',
  images: 'image images photo photographie illustration art',
  games: 'game games jeu jeux gaming arcade puzzle action',
  apps: 'app apps appli application logiciel outil utilitaire',
  films: 'film films cinema movie long metrage serie documentaire',
  music: 'music musique chanson audio son beat album',
  gifs: 'gif gifs animation boucle meme',
  powerpoint: 'powerpoint presentation diaporama slide deck cours',
  camera: 'camera filtre ar effet visage masque 3d',
  text: 'texte article citation histoire thread',
};

function getItemSearchCorpus(item: Partial<MediaItem>): string {
  const semanticTopics = extractSemanticTopics(item as MediaItem);
  const catKey = String(item.category || '').toLowerCase();
  const categorySynonyms = CATEGORY_SYNONYMS[catKey] || '';
  return normalizeAlgoText(
    [
      item.title || '',
      item.caption || '',
      item.category || '',
      categorySynonyms,
      Array.isArray(item.tags) ? item.tags.join(' ') : '',
      semanticTopics.join(' '),
      item.textContent || '',
      item.author?.name || '',
      item.author?.username || '',
      item.gameOrFilmMeta?.genre || '',
      item.filmDirector || '',
      item.filterApplied || '',
      item.customGameConfig?.genre || '',
      item.customGameConfig?.playerPrompt || '',
      item.customAppConfig?.categoryLabel || '',
      item.customAppConfig?.playerPrompt || '',
      item.audio?.title || '',
      item.presentationMeta?.deckTitle || '',
      item.presentationMeta?.topic || '',
      item.musicAlbumMeta?.albumName || '',
      item.musicAlbumMeta?.artist || '',
    ].join(' ')
  );
}

function doesKeywordMatchCorpus(corpus: string, rawKeyword: string): boolean {
  const kw = normalizeAlgoText(rawKeyword);
  if (kw.length < 2 || !corpus) return false;
  if (kw.length <= 3 && !kw.includes(' ')) {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`).test(corpus);
  }
  return corpus.includes(kw);
}

export function matchItemKeywords(
  item: Partial<MediaItem>,
  preferredKeywords: string[] = storage.getPreferredKeywords(),
  blockedKeywords: string[] = storage.getBlockedKeywords()
): { matchedPreferred: string[]; matchedBlocked: string[] } {
  if (preferredKeywords.length === 0 && blockedKeywords.length === 0) {
    return { matchedPreferred: [], matchedBlocked: [] };
  }
  const corpus = getItemSearchCorpus(item);
  const matchedPreferred = preferredKeywords.filter((kw) => doesKeywordMatchCorpus(corpus, kw));
  const matchedBlocked = blockedKeywords.filter((kw) => doesKeywordMatchCorpus(corpus, kw));
  return { matchedPreferred, matchedBlocked };
}

function computeTasteMatchScore(
  item: MediaItem,
  profile: UserInterestProfile,
  trainedModel?: SelfTrainingAlgoState
): { tasteDelta: number; topicBoost: number } {
  const model = trainedModel || loadSelfTrainingModel();
  const w = model.weights;
  let taste = 0;
  let topicBoost = 0;
  const cat = (item.category || '').toLowerCase();
  const formatKey =
    item.category === 'films' && ((item.filmDurationMinutes || 0) >= 20 || (item.duration || 0) >= 1200)
      ? 'film'
      : (item.type || '').toLowerCase();
  const creator = (item.author?.username || '').toLowerCase();

  if (cat && profile.categories[cat]) {
    taste += Math.max(-20, Math.min(28, profile.categories[cat] * 0.52 * w.category));
  }
  if (formatKey && profile.mediaTypes[formatKey]) {
    taste += Math.max(-14, Math.min(20, profile.mediaTypes[formatKey] * 0.45 * w.format));
  }
  if (creator && profile.creators[creator]) {
    taste += Math.max(-24, Math.min(26, profile.creators[creator] * 0.5 * w.creator));
  }
  if (Array.isArray(item.tags) && item.tags.length > 0) {
    let tagSum = 0;
    item.tags.forEach((tag) => {
      const val = profile.tags[tag.toLowerCase()];
      if (val) tagSum += val;
    });
    taste += Math.max(-14, Math.min(20, tagSum * 0.3 * w.tags));
  }

  // Semantic topic match weighted by self-trained topic sensitivity
  const itemTopics = extractSemanticTopics(item);
  if (itemTopics.length > 0 && profile.topics) {
    let sum = 0;
    itemTopics.forEach((t) => {
      if (profile.topics[t]) sum += profile.topics[t];
    });
    topicBoost = Math.max(-18, Math.min(32, sum * 0.45 * w.topics));
    taste += topicBoost;
  }

  // Self-trained session fatigue + optimal duration + global post momentum
  const adj = computeSelfTrainedAdjustments(item, itemTopics, model);
  taste -= adj.sessionFatiguePenalty;
  taste += adj.durationBonus + adj.globalBoost;

  const skips = profile.quickSkips[item.id] || 0;
  if (skips > 0) {
    taste -= Math.min(56, skips * 26);
  }

  const watchMs = profile.totalWatchMs[item.id] || 0;
  if (watchMs >= 1800) {
    const secondsWatched = watchMs / 1000;
    taste += Math.min(28, secondsWatched * 1.45 + (watchMs >= 15000 ? 6 : 0));
  }

  const watchSamples = profile.watchSamples?.[item.id] || 0;
  if (watchSamples >= 4) {
    taste += 7;
  } else if (watchSamples >= 2) {
    taste += 3.5;
  }

  const compRatio = profile.completionRatios?.[item.id] || 0;
  if (compRatio >= 0.95) {
    taste += 11;
  } else if (compRatio >= 0.7) {
    taste += 7;
  } else if (compRatio >= 0.45) {
    taste += 3;
  }

  const replays = profile.replayCounts?.[item.id] || 0;
  if (replays > 0) {
    taste += Math.min(16, replays * 6.5);
  }

  return { tasteDelta: taste, topicBoost };
}

export interface AiFeedRecommendationOverride {
  aiScore: number;
  aiReason?: string;
}

export interface RecommendationKeysConfig {
  preferred?: string[];
  blocked?: string[];
}

export function calculateAlgorithmScore(
  item: MediaItem,
  currentUser?: UserAccount,
  followedUsernames?: string[],
  lang: string = 'fr',
  cachedProfile?: UserInterestProfile,
  personalizationEnabled: boolean = storage.isPersonalizationEnabled(),
  aiOverrides?: Record<string, AiFeedRecommendationOverride>,
  trainedModel?: SelfTrainingAlgoState,
  recommendationKeys?: RecommendationKeysConfig
): AlgorithmScoreResult {
  const L = REASON_STRINGS[lang] ? lang : 'fr';
  const copy = REASON_STRINGS[L];
  const currentUsername = String(currentUser?.username || 'invite').trim().toLowerCase().replace(/^@+/, '');
  const following = (followedUsernames || storage.getFollowing()).map((u) =>
    String(u).trim().toLowerCase().replace(/^@+/, '')
  );
  const authorHandle = String(item.author?.username || '').trim().toLowerCase().replace(/^@+/, '');
  const isAuthor =
    Boolean(currentUser?.isLoggedIn && currentUser?.provider !== 'guest') &&
    ((Boolean(currentUser?.firebaseUid) && item.author?.authorUid === currentUser?.firebaseUid) ||
      (Boolean(authorHandle) && authorHandle === currentUsername));
  const isFollowingAuthor = Boolean(authorHandle && following.includes(authorHandle));

  const vis = item.visibility || 'public';
  if (vis === 'private' && !isAuthor) {
    return { score: 0, isEligible: false, reason: copy.priv, badgeLabel: 'Privé' };
  }
  if (vis === 'subscribers' && !isFollowingAuthor && !isAuthor) {
    return { score: 0, isEligible: false, reason: copy.subs, badgeLabel: 'Abonnés' };
  }
  if (vis === 'friends' && !isFollowingAuthor && !isAuthor) {
    return { score: 0, isEligible: false, reason: copy.friends, badgeLabel: 'Amis' };
  }

  const preferredKeywords =
    recommendationKeys?.preferred ?? cachedProfile?.preferredKeywords ?? storage.getPreferredKeywords();
  const blockedKeywords =
    recommendationKeys?.blocked ?? cachedProfile?.blockedKeywords ?? storage.getBlockedKeywords();
  const { matchedPreferred, matchedBlocked } = matchItemKeywords(
    item,
    preferredKeywords,
    blockedKeywords
  );

  if (matchedBlocked.length > 0) {
    return {
      score: 0,
      isEligible: false,
      reason: `Clé exclue : ${matchedBlocked[0]}`,
      badgeLabel: 'Masqué',
    };
  }

  if (!personalizationEnabled) {
    if (matchedPreferred.length > 0) {
      const kwScore = Math.min(96, 74 + (matchedPreferred.length - 1) * 8);
      return {
        score: kwScore,
        isEligible: true,
        reason: `Mot-clé recommandé : ${matchedPreferred.slice(0, 2).join(', ')}`,
        badgeLabel: `${kwScore}%`,
      };
    }
    return {
      score: 50,
      isEligible: true,
      reason: copy.chronological,
      badgeLabel: 'Chrono',
    };
  }

  const model = trainedModel || loadSelfTrainingModel();
  const profile = cachedProfile || storage.getInterestProfile();
  const metrics = storage.getPostMetrics(item.id, item.likes, Boolean(item.isUserUploaded));

  let score = 40;
  let dominantSignal: 'follow' | 'taste' | 'topic' | 'cold' | 'viral' | 'fresh' | 'discover' = 'discover';

  const { tasteDelta, topicBoost } = computeTasteMatchScore(item, profile, model);
  score += tasteDelta;
  if (matchedPreferred.length > 0) {
    score += 28 + Math.min(20, (matchedPreferred.length - 1) * 10);
    dominantSignal = 'topic';
  }
  if (topicBoost >= 10) dominantSignal = 'topic';
  else if (tasteDelta >= 12) dominantSignal = 'taste';

  if (isFollowingAuthor) {
    score += Math.round(24 * model.weights.follow);
    dominantSignal = 'follow';
  } else if (isAuthor || item.isUserUploaded) {
    score += 10;
  }

  if (item.isUserUploaded) {
    if (metrics.tier === 'stalled_low_interest') {
      return {
        score: 20,
        isEligible: true,
        reason: copy.stalled,
        badgeLabel: '20%',
      };
    }
    if (metrics.tier === 'cold_testing') {
      score += 12;
      if (dominantSignal === 'discover') dominantSignal = 'cold';
    } else if (metrics.tier === 'viral_boosted') {
      score += 20;
      dominantSignal = 'viral';
    }
  }

  const weightedEng =
    (item.likes || 0) * 1.2 +
    (item.bookmarksCount || 0) * 2.4 +
    (item.commentsCount || 0) * 1.8 +
    (item.sharesCount || 0) * 2.8;
  const engRate = weightedEng / Math.max(8, metrics.views || 1);
  const qualityPoints = Math.min(
    24,
    Math.round((Math.log1p(weightedEng) * 2.1 + engRate * 8) * model.weights.viral)
  );
  score += qualityPoints;
  if (qualityPoints >= 14 && dominantSignal === 'discover') dominantSignal = 'viral';

  const createdMs = new Date(item.createdAt || 0).getTime();
  if (Number.isFinite(createdMs) && createdMs > 0) {
    const ageHours = Math.max(0, (Date.now() - createdMs) / 3600000);
    const ultraFreshBonus = ageHours < 6 ? 8 : ageHours < 24 ? 4 : 0;
    const freshnessBoost = Math.round(
      (24 * Math.exp(-ageHours / 30) + ultraFreshBonus) * Math.max(1.0, model.weights.freshness)
    );
    score += freshnessBoost;
    if (freshnessBoost >= 14 && dominantSignal === 'discover') dominantSignal = 'fresh';
  }

  const aiOverride = aiOverrides?.[item.id];
  if (aiOverride && typeof aiOverride.aiScore === 'number' && Number.isFinite(aiOverride.aiScore)) {
    score = score * 0.62 + aiOverride.aiScore * 0.38;
  }

  const finalScore = Math.min(99, Math.max(3, Math.round(score)));
  const finalReason =
    matchedPreferred.length > 0
      ? `Mot-clé recommandé : ${matchedPreferred.slice(0, 2).join(', ')}`
      : aiOverride?.aiReason && aiOverride.aiScore >= 72
        ? aiOverride.aiReason
        : copy[dominantSignal];
  return {
    score: finalScore,
    isEligible: true,
    reason: finalReason,
    badgeLabel: `${finalScore}%`,
  };
}

const sessionRandomWeights = new Map<string, number>();

function getSessionRandomWeight(id: string): number {
  let w = sessionRandomWeights.get(id);
  if (w === undefined) {
    w = Math.random() * 100;
    sessionRandomWeights.set(id, w);
  }
  return w;
}

function interleaveDiversified<T extends MediaItem>(sortedPool: T[]): T[] {
  if (sortedPool.length <= 3) return sortedPool;
  const diversified: T[] = [];
  const pool = [...sortedPool];
  while (pool.length > 0) {
    const prev1 = diversified[diversified.length - 1];
    const prev2 = diversified[diversified.length - 2];
    if (diversified.length === 0) {
      diversified.push(pool.shift()!);
      continue;
    }
    const pickIdx = pool.findIndex((cand) => {
      const sameAuthor =
        prev1 &&
        (cand.author?.username || '').toLowerCase() === (prev1.author?.username || '').toLowerCase();
      const sameTwoCats =
        prev1 && prev2 && cand.category === prev1.category && prev1.category === prev2.category;
      return !sameAuthor && !sameTwoCats;
    });
    if (pickIdx >= 0 && pickIdx <= 5) {
      diversified.push(pool.splice(pickIdx, 1)[0]);
    } else {
      diversified.push(pool.shift()!);
    }
  }
  return diversified;
}

/**
 * Ranks feed items:
 * - Strictly partitions UNSEEN items ahead of already-seen items so users encounter minimal repeat content.
 * - Uses self-trained feature weights + session skip-fatigue adaptation + exploration balance.
 */
export function rankFeedByAlgorithm(
  items: MediaItem[],
  currentUser?: UserAccount,
  followedUsernames?: string[],
  lang: string = 'fr',
  aiOverrides?: Record<string, AiFeedRecommendationOverride>,
  seenPostIds: string[] = [],
  recommendationKeys?: RecommendationKeysConfig
): MediaItem[] {
  const following = followedUsernames || storage.getFollowing();
  const personalizationEnabled = storage.isPersonalizationEnabled();
  const profile = storage.getInterestProfile();
  const preferredKeywords =
    recommendationKeys?.preferred ?? profile.preferredKeywords ?? storage.getPreferredKeywords();
  const blockedKeywords =
    recommendationKeys?.blocked ?? profile.blockedKeywords ?? storage.getBlockedKeywords();
  const model = loadSelfTrainingModel();
  const seenSet = new Set(seenPostIds);
  const seenOrderIndex = new Map<string, number>();
  seenPostIds.forEach((id, idx) => {
    seenOrderIndex.set(id, idx);
  });
  const totalSeenCount = Math.max(1, seenPostIds.length);
  const now = Date.now();

  const scoredItems = items
    .map((item) => {
      const algo = calculateAlgorithmScore(
        item,
        currentUser,
        following,
        lang,
        profile,
        personalizationEnabled,
        aiOverrides,
        model,
        { preferred: preferredKeywords, blocked: blockedKeywords }
      );
      const { matchedPreferred, matchedBlocked } = matchItemKeywords(
        item,
        preferredKeywords,
        blockedKeywords
      );
      const keywordRankBoost = matchedPreferred.length * 55;
      const isFollowed = following.includes(item.author?.username);
      const baseFollowers =
        item.author?.followersCount ||
        (item.author?.followers ? parseInt(item.author.followers) : 12400) ||
        12400;
      const followersCount = storage.getFollowerCount(item.author?.username, baseFollowers);
      const metrics = storage.getPostMetrics(item.id, item.likes, Boolean(item.isUserUploaded));

      const createdMs = new Date(item.createdAt || 0).getTime();
      const validCreated = Number.isFinite(createdMs) ? createdMs : 0;
      const isAlreadySeen = seenSet.has(item.id);
      const skips = profile.quickSkips[item.id] || 0;
      const isBrandNewOwn = Boolean(item.isUserUploaded) && validCreated > 0 && now - validCreated < 15000;
      const seenIdx = seenOrderIndex.get(item.id);
      // Items seen most recently receive the strongest recency penalty so oldest-seen items surface last-resort first
      const seenRecencyPenalty =
        typeof seenIdx === 'number'
          ? Math.round(((seenIdx + 1) / totalSeenCount) * 600) +
            (totalSeenCount - 1 - seenIdx < 10 ? 1000 : 0)
          : 0;

      if (!personalizationEnabled) {
        const unseenTierWeight = isBrandNewOwn ? 1e16 : !isAlreadySeen ? 1e14 : 0;
        return {
          ...item,
          views: metrics.views,
          viewsCount: metrics.views,
          engagementTier: metrics.tier,
          algorithmAffinity: algo.score,
          algorithmReason: algo.reason,
          _algoWeight:
            unseenTierWeight +
            matchedPreferred.length * 1e12 +
            validCreated -
            seenRecencyPenalty * 1e7,
          _isUnseenTier: isBrandNewOwn || !isAlreadySeen,
          author: {
            ...item.author,
            isFollowed,
            followersCount,
            followers: storage.formatFollowers(followersCount),
          },
          _isEligible: algo.isEligible,
        };
      }

      const ageHours =
        validCreated > 0 ? Math.max(0, (now - validCreated) / 3600000) : 120;
      const rawFreshnessRank =
        Math.exp(-ageHours / 24) * 58 +
        (ageHours < 3 ? 26 : ageHours < 12 ? 15 : ageHours < 48 ? 7 : 0);
      const freshnessRankBoost = Math.round(rawFreshnessRank * Math.max(1.0, model.weights.freshness));

      const sessionEntropy = getSessionRandomWeight(item.id);
      const skipPenalty = skips > 0 ? Math.min(260, skips * 85) : 0;
      // Ultra-decisive tier gap: unseen content ALWAYS stays far ahead of already-seen content
      const tierBoost = isBrandNewOwn ? 50000 : !isAlreadySeen ? 10000 : -5000;
      const hybridRank =
        tierBoost +
        keywordRankBoost +
        algo.score * 0.85 +
        freshnessRankBoost +
        (skips > 0 ? sessionEntropy * 0.03 : sessionEntropy * 0.16) -
        skipPenalty -
        seenRecencyPenalty;

      return {
        ...item,
        views: metrics.views,
        viewsCount: metrics.views,
        engagementTier: metrics.tier,
        algorithmAffinity: algo.score,
        algorithmReason: algo.reason,
        _algoWeight: hybridRank,
        _isUnseenTier: isBrandNewOwn || !isAlreadySeen,
        author: {
          ...item.author,
          isFollowed,
          followersCount,
          followers: storage.formatFollowers(followersCount),
        },
        _isEligible: algo.isEligible && matchedBlocked.length === 0,
      };
    })
    .filter((item) => item._isEligible);

  const unseenPartition = scoredItems
    .filter((it) => it._isUnseenTier)
    .sort((a, b) => b._algoWeight - a._algoWeight);
  const seenPartition = scoredItems
    .filter((it) => !it._isUnseenTier)
    .sort((a, b) => b._algoWeight - a._algoWeight);

  if (!personalizationEnabled) {
    return [...unseenPartition, ...seenPartition];
  }

  return [
    ...interleaveDiversified(unseenPartition),
    ...interleaveDiversified(seenPartition),
  ];
}

export interface AlgorithmNextStepResult {
  nextIndex: number;
  allSeenWrapped: boolean;
}

export function selectAlgorithmNextStep(
  items: MediaItem[],
  currentIndex: number,
  historyIds: Array<number | string> = [],
  persistedSeenIds: string[] = []
): AlgorithmNextStepResult {
  if (items.length === 0) return { nextIndex: 0, allSeenWrapped: false };
  if (items.length === 1) return { nextIndex: 0, allSeenWrapped: true };

  const currentItem = items[currentIndex];
  const sessionSeenPostIds = new Set<string>();
  const sessionSeenIdxSet = new Set<number>([currentIndex]);
  if (currentItem?.id) sessionSeenPostIds.add(currentItem.id);
  for (const h of historyIds) {
    if (typeof h === 'string') {
      sessionSeenPostIds.add(h);
    } else if (typeof h === 'number' && items[h]?.id) {
      sessionSeenIdxSet.add(h);
      sessionSeenPostIds.add(items[h].id);
    }
  }

  const persistedSeenSet = new Set<string>(persistedSeenIds);
  if (currentItem?.id) persistedSeenSet.add(currentItem.id);

  if (!storage.isPersonalizationEnabled()) {
    // Even without personalization, pick the first unseen post before looping
    const firstUnseen = items.findIndex(
      (it, idx) =>
        idx !== currentIndex &&
        !sessionSeenIdxSet.has(idx) &&
        !sessionSeenPostIds.has(it.id) &&
        !persistedSeenSet.has(it.id)
    );
    if (firstUnseen !== -1) {
      return { nextIndex: firstUnseen, allSeenWrapped: false };
    }
    const nextIndex = (currentIndex + 1) % items.length;
    return {
      nextIndex,
      allSeenWrapped: true,
    };
  }

  if (items.length === 2) {
    const nextIndex = currentIndex === 0 ? 1 : 0;
    const bothSeen = items.every(
      (it, idx) =>
        sessionSeenIdxSet.has(idx) ||
        sessionSeenPostIds.has(it.id) ||
        persistedSeenSet.has(it.id)
    );
    return { nextIndex, allSeenWrapped: bothSeen };
  }

  const currentAuthor = (currentItem?.author?.username || '').toLowerCase();
  const prevHistoryId =
    historyIds.length > 0 ? historyIds[historyIds.length - 1] : undefined;
  const prevItem =
    typeof prevHistoryId === 'string'
      ? items.find((i) => i.id === prevHistoryId)
      : typeof prevHistoryId === 'number'
      ? items[prevHistoryId]
      : undefined;
  const twoSameCat = Boolean(
    currentItem?.category &&
      prevItem?.category &&
      currentItem.category === prevItem.category
  );

  const allOther = items.map((_, idx) => idx).filter((idx) => idx !== currentIndex);
  // Priority 1: never seen in this session AND not in persistedSeenIds
  const strictlyUnseen = allOther.filter((idx) => {
    const id = items[idx].id;
    return !sessionSeenIdxSet.has(idx) && !sessionSeenPostIds.has(id) && !persistedSeenSet.has(id);
  });
  // Priority 2: not seen yet in this scroll session
  const sessionUnseen = allOther.filter(
    (idx) => !sessionSeenIdxSet.has(idx) && !sessionSeenPostIds.has(items[idx].id)
  );

  const allSeenWrapped = strictlyUnseen.length === 0 && sessionUnseen.length === 0;
  const pool =
    strictlyUnseen.length > 0
      ? strictlyUnseen
      : sessionUnseen.length > 0
        ? sessionUnseen
        : allOther;

  // Real-time live behavioral adaptation + self-trained weights on every scroll
  const liveProfile = storage.getInterestProfile();
  const preferredKeywords = liveProfile.preferredKeywords ?? storage.getPreferredKeywords();
  const blockedKeywords = liveProfile.blockedKeywords ?? storage.getBlockedKeywords();
  const model = loadSelfTrainingModel();

  // Filter out blocked keywords & quick-skipped posts when clean candidates remain
  const nonBlockedPool =
    blockedKeywords.length > 0
      ? pool.filter((idx) => {
          const candidate = items[idx];
          if (!candidate) return false;
          return matchItemKeywords(candidate, [], blockedKeywords).matchedBlocked.length === 0;
        })
      : pool;
  const keywordSafePool = nonBlockedPool.length > 0 ? nonBlockedPool : pool;

  const nonSkippedPool = keywordSafePool.filter((idx) => {
    const candidate = items[idx];
    if (!candidate) return false;
    const skips = liveProfile.quickSkips[candidate.id] || 0;
    const creatorScore = liveProfile.creators[(candidate.author?.username || '').toLowerCase()] || 0;
    return skips === 0 && creatorScore > -8;
  });
  const effectivePool = nonSkippedPool.length > 0 ? nonSkippedPool : keywordSafePool;

  // Dynamic self-trained exploration rate across unskipped unseen items
  if (Math.random() < model.explorationRate) {
    const diversePool = effectivePool.filter((idx) => {
      const candidate = items[idx];
      return (candidate?.author?.username || '').toLowerCase() !== currentAuthor;
    });
    const exploreSource = diversePool.length > 0 ? diversePool : effectivePool;
    return {
      nextIndex: exploreSource[Math.floor(Math.random() * exploreSource.length)],
      allSeenWrapped,
    };
  }

  const weights = effectivePool.map((idx) => {
    const candidate = items[idx];
    const { matchedPreferred } = matchItemKeywords(candidate, preferredKeywords, blockedKeywords);
    const baseAffinity = Math.max(5, candidate?.algorithmAffinity || 50);
    const { tasteDelta } = computeTasteMatchScore(candidate, liveProfile, model);
    const skips = liveProfile.quickSkips[candidate?.id || ''] || 0;
    const momentum =
      (candidate?.likes || 0) * 0.8 +
      (candidate?.bookmarksCount || 0) * 1.8 +
      (candidate?.sharesCount || 0) * 2.2 +
      (candidate?.commentsCount || 0) * 1.2;
    const momentumBoost = Math.min(12, Math.log1p(momentum) * 1.7 * model.weights.viral);
    const candCreated = new Date(candidate?.createdAt || 0).getTime();
    const candAgeHours =
      Number.isFinite(candCreated) && candCreated > 0
        ? Math.max(0, (Date.now() - candCreated) / 3600000)
        : 120;
    const freshnessBonus = Math.round(14 * Math.exp(-candAgeHours / 28) * Math.max(1.0, model.weights.freshness));
    const dynamicAffinity = Math.max(
      3,
      Math.min(
        99,
        baseAffinity * 0.5 +
          (48 + tasteDelta + matchedPreferred.length * 22 + momentumBoost + freshnessBonus) * 0.5
      )
    );
    let w = Math.pow(dynamicAffinity, 2.3);
    if (matchedPreferred.length > 0) {
      w *= 1 + matchedPreferred.length * 2.4;
    }
    if (skips > 0) {
      w *= Math.max(0.02, 0.1 / skips);
    }
    if (currentAuthor && (candidate?.author?.username || '').toLowerCase() === currentAuthor) {
      w *= 0.18;
    }
    if (twoSameCat && candidate?.category === currentItem?.category) {
      w *= 0.35;
    }
    return Math.max(0.25, w);
  });

  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  let r = Math.random() * totalWeight;
  for (let i = 0; i < effectivePool.length; i++) {
    r -= weights[i];
    if (r <= 0) return { nextIndex: effectivePool[i], allSeenWrapped };
  }
  return { nextIndex: effectivePool[0], allSeenWrapped };
}

export function selectAlgorithmNextIndex(
  items: MediaItem[],
  currentIndex: number,
  history: Array<number | string> = [],
  persistedSeenIds: string[] = []
): number {
  return selectAlgorithmNextStep(items, currentIndex, history, persistedSeenIds).nextIndex;
}

