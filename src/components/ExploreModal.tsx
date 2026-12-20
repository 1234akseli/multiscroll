import React, { useState, useMemo, useEffect } from 'react';
import { X, Search, Sparkles, Gamepad2, AppWindow, Film, Music, Presentation, Video, Camera, Compass, Star, Play, User, ShieldAlert, Check, EyeOff, RotateCcw, Bookmark, Clock, Users, UserPlus, UserCheck, ArrowUpRight, Trash2 } from 'lucide-react';
import { FeedTab, MediaItem } from '../types/feed';
import { sound } from '../utils/audioEngine';
import { SupportedLang, translate, translateVars, localizeTitleAndText, localizeGameGenre } from '../utils/i18n';
import { moderateContent, safetyControls } from '../utils/accountValidation';
import { useRecentSearches } from '../hooks/useRecentSearches';
import { MediaThumbnail } from './MediaThumbnail';
import {
  ALL_CONTENT_VISIBILITY_TYPES,
  CONTENT_VISIBILITY_OPTIONS,
  ContentVisibilityType,
  classifyPostContentType,
  matchesStrictFeedTab,
  normalizeAuthorHandle,
  scorePostSearchMatch,
  scoreCreatorSearchMatch,
} from '../utils/postClassification';

interface ExploreModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTag: (tag: string) => void;
  onSelectTab: (tab: FeedTab) => void;
  feedItems?: MediaItem[];
  onSelectPost?: (postId: string) => void;
  onApplySearchQuery?: (query: string) => void;
  activeSearchQuery?: string;
  currentTab?: FeedTab;
  currentLang?: SupportedLang;
  hiddenContentTypes?: ContentVisibilityType[];
  onToggleHiddenContentType?: (type: ContentVisibilityType) => { blocked?: boolean; reason?: string } | void;
  onRestoreAllContentTypes?: () => void;
  bannedUsernames?: string[];
  onOpen3dFilters?: () => void;
  onOpenCreatorProfile?: (author: MediaItem['author']) => void;
  onToggleBookmark?: (id: string) => void;
  followingList?: string[];
  onToggleFollow?: (username: string) => void;
  currentUserUsername?: string;
}

export const ExploreModal: React.FC<ExploreModalProps> = ({
  isOpen,
  onClose,
  onSelectTag,
  onSelectTab,
  feedItems = [],
  onSelectPost,
  onApplySearchQuery,
  activeSearchQuery = '',
  currentTab = 'foryou',
  currentLang = 'fr',
  hiddenContentTypes = [],
  onToggleHiddenContentType,
  onRestoreAllContentTypes,
  bannedUsernames = [],
  onOpen3dFilters,
  onOpenCreatorProfile,
  onToggleBookmark,
  followingList = [],
  onToggleFollow,
  currentUserUsername = '',
}) => {
  const [searchQuery, setSearchQuery] = useState(activeSearchQuery || '');
  const [searchCategoryFilter, setSearchCategoryFilter] = useState<FeedTab>('foryou');
  const [visibilityNotice, setVisibilityNotice] = useState<string>('');
  const [safetyRevision, setSafetyRevision] = useState<number>(0);
  const [serverCreators, setServerCreators] = useState<MediaItem['author'][]>([]);
  const [discoverServerCreators, setDiscoverServerCreators] = useState<MediaItem['author'][]>([]);
  const [showRecentWithQuery, setShowRecentWithQuery] = useState<boolean>(false);
  const { recentSearches, addSearch, removeSearch, clearSearches } = useRecentSearches();

  useEffect(() => {
    if (isOpen) {
      setSearchQuery(activeSearchQuery || '');
      setShowRecentWithQuery(false);
      setVisibilityNotice('');
      setSafetyRevision((r) => r + 1);
      if (activeSearchQuery && activeSearchQuery.trim().length >= 2 && moderateContent(activeSearchQuery.trim(), 'search').allowed) {
        addSearch(activeSearchQuery.trim());
      }
    }
  }, [isOpen, activeSearchQuery, addSearch]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    fetch('/api/users/search')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !Array.isArray(data?.users)) return;
        const mapped: MediaItem['author'][] = data.users
          .filter((u: any) => u && u.username)
          .map((u: any) => ({
            authorUid: u.uid,
            name: u.name || u.username,
            username: u.username,
            avatar: u.avatar || '/logo.png',
            bannerUrl: u.bannerUrl || '',
            bio: u.bio || '',
          }));
        setDiscoverServerCreators(mapped);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const bannedSet = useMemo(
    () => new Set(bannedUsernames.map((u) => u.trim().toLowerCase().replace(/^@+/, ''))),
    [bannedUsernames]
  );

  const visibleFeedItems = useMemo(
    () =>
      feedItems.filter((item) => {
        const u = (item.author?.username || '').trim().toLowerCase().replace(/^@+/, '');
        return !u || !bannedSet.has(u);
      }),
    [feedItems, bannedSet]
  );

  const blockedUsersList = useMemo(() => {
    void safetyRevision;
    return safetyControls.getBlockedUsernames();
  }, [safetyRevision]);

  const hiddenCommentsList = useMemo(() => {
    void safetyRevision;
    return safetyControls.getHiddenCommentIds();
  }, [safetyRevision]);

  const followingSet = useMemo(
    () => new Set((followingList || []).map((u) => normalizeAuthorHandle(u)).filter(Boolean)),
    [followingList]
  );

  const suggestedCreators = useMemo(() => {
    const selfNorm = normalizeAuthorHandle(currentUserUsername);
    const map = new Map<string, { author: MediaItem['author']; score: number }>();
    const addCandidate = (author: MediaItem['author'] | undefined, boost: number) => {
      if (!author?.username) return;
      const key = normalizeAuthorHandle(author.username);
      if (!key || bannedSet.has(key) || (selfNorm && key === selfNorm)) return;
      const existing = map.get(key);
      if (existing) {
        existing.score += boost;
      } else {
        map.set(key, { author, score: boost });
      }
    };
    for (const cr of discoverServerCreators) {
      addCandidate(cr, 3);
    }
    for (const item of visibleFeedItems) {
      addCandidate(item.author, 1 + Math.min(4, (item.likes || 0) / 10));
    }
    return Array.from(map.values())
      .sort((a, b) => {
        const aFollowed = followingSet.has(normalizeAuthorHandle(a.author.username)) ? 1 : 0;
        const bFollowed = followingSet.has(normalizeAuthorHandle(b.author.username)) ? 1 : 0;
        if (aFollowed !== bFollowed) return aFollowed - bFollowed;
        return b.score - a.score;
      })
      .slice(0, 10)
      .map((entry) => entry.author);
  }, [discoverServerCreators, visibleFeedItems, bannedSet, currentUserUsername, followingSet]);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of visibleFeedItems) {
      const kind = classifyPostContentType(item);
      map[kind] = (map[kind] || 0) + 1;
      if (item.userBookmarked) {
        map.favorites = (map.favorites || 0) + 1;
      }
      const authorNorm = normalizeAuthorHandle(item.author?.username);
      if (authorNorm && followingSet.has(authorNorm)) {
        map.following = (map.following || 0) + 1;
      }
    }
    return map;
  }, [visibleFeedItems, followingSet]);

  const savedPosts = useMemo(
    () => visibleFeedItems.filter((item) => Boolean(item.userBookmarked)),
    [visibleFeedItems]
  );

  const trimmedQuery = searchQuery.trim();
  const q = trimmedQuery.toLowerCase();
  const searchModeration = useMemo(() => moderateContent(trimmedQuery, 'search'), [trimmedQuery]);
  const isSearchBlocked = !searchModeration.allowed;

  useEffect(() => {
    if (!isOpen || !trimmedQuery || isSearchBlocked) {
      setServerCreators([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/users/search?q=${encodeURIComponent(trimmedQuery)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled || !Array.isArray(data?.users)) return;
        const mapped: MediaItem['author'][] = data.users
          .filter((u: any) => u && u.username)
          .map((u: any) => ({
            authorUid: u.uid,
            name: u.name || u.username,
            username: u.username,
            avatar: u.avatar || '/logo.png',
            bannerUrl: u.bannerUrl || '',
            bio: u.bio || '',
          }));
        setServerCreators(mapped);
      } catch {
        // Offline / fallback to local feed authors
      }
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, trimmedQuery, isSearchBlocked]);

  const matchingPosts = useMemo(() => {
    if (!trimmedQuery || isSearchBlocked) return [];
    const scored: { item: MediaItem; score: number }[] = [];
    for (const item of visibleFeedItems) {
      if (searchCategoryFilter !== 'foryou' && !matchesStrictFeedTab(item, searchCategoryFilter)) {
        continue;
      }
      const score = scorePostSearchMatch(
        item,
        trimmedQuery,
        localizeTitleAndText(item.title, currentLang)
      );
      if (score > 0) {
        scored.push({ item, score });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.map((s) => s.item);
  }, [visibleFeedItems, trimmedQuery, currentLang, isSearchBlocked, searchCategoryFilter]);

  const matchingCreators = useMemo(() => {
    if (!trimmedQuery || isSearchBlocked) return [];
    const poolMap = new Map<string, MediaItem['author']>();
    for (const cr of serverCreators) {
      if (!cr?.username) continue;
      const key = cr.username.trim().toLowerCase().replace(/^@+/, '');
      if (!key || bannedSet.has(key)) continue;
      poolMap.set(key, cr);
    }
    for (const item of visibleFeedItems) {
      const a = item.author;
      if (!a || !a.username) continue;
      const key = a.username.trim().toLowerCase().replace(/^@+/, '');
      if (!key || bannedSet.has(key) || poolMap.has(key)) continue;
      poolMap.set(key, a);
    }
    const scored: { creator: MediaItem['author']; score: number }[] = [];
    for (const creator of poolMap.values()) {
      const score = scoreCreatorSearchMatch(creator, trimmedQuery);
      if (score > 0) scored.push({ creator, score });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.map((s) => s.creator);
  }, [visibleFeedItems, serverCreators, bannedSet, trimmedQuery, isSearchBlocked]);

  const dynamicTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of feedItems) {
      for (const rawTag of item.tags || []) {
        const tag = rawTag.replace(/^#+/, '').trim();
        if (!tag) continue;
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
    const defaults = [
      { name: 'Arcade60FPS', count: '60 FPS' },
      { name: 'PhotosHD', count: '35mm' },
      { name: 'Dune', count: '2.39:1' },
      { name: 'AlbumVinyle', count: '33 RPM' },
      { name: 'RetroGaming', count: '1:1' },
      { name: 'Interstellar', count: '70mm' },
      { name: 'PowerPoint', count: 'PPT' },
      { name: 'AR', count: '6 AI AR' },
    ];
    const fromFeed = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, c]) => ({ name, count: `${c}` }));
    const merged = new Map<string, { name: string; count: string }>();
    [...fromFeed, ...defaults].forEach((t) => {
      if (!merged.has(t.name.toLowerCase())) {
        merged.set(t.name.toLowerCase(), t);
      }
    });
    return Array.from(merged.values());
  }, [feedItems]);

  if (!isOpen) return null;

  // Primary category sections moved from top header into Explorer
  const categorySections: {
    tab: FeedTab;
    name: string;
    description: string;
    icon: React.ReactNode;
    color: string;
    badge: string;
  }[] = [
    {
      tab: 'following',
      name: translate(currentLang, 'tabFollowing'),
      description: translate(currentLang, 'exploreFollowingCatDesc'),
      icon: <Users className="w-5 h-5 text-cyan-300" />,
      color: 'from-cyan-500/20 to-teal-600/10 border-cyan-500/30 hover:border-cyan-400',
      badge: `${followingSet.size}`,
    },
    {
      tab: 'videos',
      name: translate(currentLang, 'tabVideos'),
      description: translate(currentLang, 'optionVideoDesc'),
      icon: <Video className="w-5 h-5 text-rose-400" />,
      color: 'from-rose-500/20 to-red-600/10 border-rose-500/30 hover:border-rose-400',
      badge: translate(currentLang, 'tabVideos'),
    },
    {
      tab: 'images',
      name: translate(currentLang, 'tabImages'),
      description: translate(currentLang, 'optionPhotoDesc'),
      icon: <Camera className="w-5 h-5 text-cyan-400" />,
      color: 'from-cyan-500/20 to-blue-600/10 border-cyan-500/30 hover:border-cyan-400',
      badge: translate(currentLang, 'tabImages'),
    },
    {
      tab: 'camera',
      name: translate(currentLang, 'tabCamera'),
      description: translate(currentLang, 'optionFilterDesc'),
      icon: <Sparkles className="w-5 h-5 text-pink-400" />,
      color: 'from-pink-500/20 to-rose-600/10 border-pink-500/30 hover:border-pink-400',
      badge: 'AR',
    },
    {
      tab: 'games',
      name: translate(currentLang, 'tabGames'),
      description: translate(currentLang, 'optionGameDesc'),
      icon: <Gamepad2 className="w-5 h-5 text-emerald-400" />,
      color: 'from-emerald-500/20 to-teal-600/10 border-emerald-500/30 hover:border-emerald-400',
      badge: '1:1',
    },
    {
      tab: 'apps',
      name: translate(currentLang, 'tabApps'),
      description: translate(currentLang, 'optionAppDesc'),
      icon: <AppWindow className="w-5 h-5 text-cyan-400" />,
      color: 'from-cyan-500/20 to-sky-600/10 border-cyan-500/30 hover:border-cyan-400',
      badge: 'HTML5',
    },
    {
      tab: 'films',
      name: translate(currentLang, 'tabFilms'),
      description: translate(currentLang, 'optionFilmDesc'),
      icon: <Film className="w-5 h-5 text-amber-400" />,
      color: 'from-amber-500/20 to-orange-600/10 border-amber-500/30 hover:border-amber-400',
      badge: '2.39:1',
    },
    {
      tab: 'gifs',
      name: translate(currentLang, 'tabGifs'),
      description: translate(currentLang, 'optionGifDesc'),
      icon: <Sparkles className="w-5 h-5 text-fuchsia-400" />,
      color: 'from-fuchsia-500/20 to-purple-600/10 border-fuchsia-500/30 hover:border-fuchsia-400',
      badge: '60 FPS',
    },
    {
      tab: 'music',
      name: translate(currentLang, 'tabMusic'),
      description: translate(currentLang, 'optionMusicDesc'),
      icon: <Music className="w-5 h-5 text-purple-400" />,
      color: 'from-purple-500/20 to-indigo-600/10 border-purple-500/30 hover:border-purple-400',
      badge: '33 RPM',
    },
    {
      tab: 'powerpoint',
      name: translate(currentLang, 'tabPowerPoint'),
      description: translate(currentLang, 'optionPptDesc'),
      icon: <Presentation className="w-5 h-5 text-orange-400" />,
      color: 'from-orange-500/20 to-amber-600/10 border-orange-500/30 hover:border-orange-400',
      badge: 'PPT',
    },
    {
      tab: 'favorites',
      name: translate(currentLang, 'tabFavorites'),
      description: translate(currentLang, 'profileSavedTab'),
      icon: <Star className="w-5 h-5 text-yellow-300 fill-yellow-400/20" />,
      color: 'from-yellow-500/20 to-amber-600/10 border-yellow-500/30 hover:border-yellow-400',
      badge: '★',
    },
  ];

  const filteredCategories = categorySections.filter(
    (c) =>
      !isSearchBlocked &&
      (!q ||
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.tab.toLowerCase().includes(q))
  );

  const filteredTags = dynamicTags.filter((t) => !isSearchBlocked && (!q || t.name.toLowerCase().includes(q)));

  const submitFeedSearch = (overrideQuery?: string) => {
    if (!onApplySearchQuery) return;
    const queryToUse = typeof overrideQuery === 'string' ? overrideQuery.trim() : trimmedQuery;
    if (!queryToUse) return;
    if (!moderateContent(queryToUse, 'search').allowed) {
      sound.playSFX('laser');
      return;
    }
    sound.playSFX('laser');
    addSearch(queryToUse);
    onApplySearchQuery(queryToUse);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none animate-fadeIn overflow-hidden"
      onClick={onClose}
    >
      <div
        className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-950 border-0 rounded-none p-5 md:p-8 text-left flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-orange-500/15 border border-orange-400/35 flex items-center justify-center text-orange-400 shadow-lg">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-base">{translate(currentLang, 'exploreTitle')}</h3>
              <p className="text-[11px] text-neutral-400">{translate(currentLang, 'exploreSubtitle')}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-orange-500/20 hover:text-orange-300 transition-colors cursor-pointer"
            title={translate(currentLang, 'close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search Input with Clear & Apply-to-Feed button */}
        <div className="mt-4 flex items-center gap-2 shrink-0">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-orange-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && trimmedQuery) {
                  submitFeedSearch();
                }
              }}
              placeholder={translate(currentLang, 'searchPlaceholder')}
              className="w-full bg-neutral-900 border border-white/15 rounded-2xl pl-10 pr-9 py-2.5 text-xs sm:text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-orange-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  if (onApplySearchQuery && activeSearchQuery) onApplySearchQuery('');
                }}
                aria-label={translate(currentLang, 'clearSearch')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white/10 hover:bg-white/20 text-neutral-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          {q && recentSearches.length > 0 && (
            <button
              type="button"
              onClick={() => {
                sound.playUiSound('toggle');
                setShowRecentWithQuery((v) => !v);
              }}
              title={translate(currentLang, 'exploreToggleHistoryTitle')}
              aria-label={translate(currentLang, 'exploreToggleHistoryTitle')}
              className={`p-2.5 rounded-2xl border transition-colors cursor-pointer shrink-0 ${
                showRecentWithQuery
                  ? 'bg-orange-500/20 border-orange-400 text-orange-300'
                  : 'bg-neutral-900 hover:bg-neutral-800 border-white/15 text-neutral-300'
              }`}
            >
              <Clock className="w-4 h-4" />
            </button>
          )}
          {trimmedQuery && !isSearchBlocked && onApplySearchQuery && (
            <button
              type="button"
              onClick={() => submitFeedSearch()}
              className="px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 hover:opacity-95 text-black font-bold text-xs whitespace-nowrap cursor-pointer shrink-0 shadow-md shadow-orange-500/20 active:scale-95 transition-all"
            >
              {translate(currentLang, 'searchApplyFeed')}
            </button>
          )}
        </div>

        {/* Recent Search Queries (localStorage hook) */}
        {recentSearches.length > 0 && (!q || showRecentWithQuery) && (
          <div className="mt-3 p-3 rounded-2xl bg-neutral-900/80 border border-white/10 shrink-0 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold text-neutral-300 uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-orange-400" />
                <span>{translate(currentLang, 'exploreRecentSearchesTitle')}</span>
                <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] font-mono text-orange-300">
                  {recentSearches.length}/10
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  sound.playUiSound('toggle');
                  clearSearches();
                  setShowRecentWithQuery(false);
                }}
                className="px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-[10px] font-bold text-rose-200 flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>{translate(currentLang, 'exploreClearHistoryBtn')}</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {recentSearches.map((term) => (
                <div
                  key={term}
                  className="inline-flex items-center rounded-xl bg-black/60 hover:bg-neutral-800 border border-white/10 hover:border-orange-400/45 transition-colors overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => {
                      sound.playUiSound('tab');
                      setSearchQuery(term);
                      setShowRecentWithQuery(false);
                      addSearch(term);
                    }}
                    className="px-2.5 py-1.5 text-xs text-slate-200 hover:text-orange-300 flex items-center gap-1.5 cursor-pointer max-w-[180px]"
                  >
                    <Search className="w-3 h-3 text-orange-400/80 shrink-0" />
                    <span className="truncate">{term}</span>
                  </button>
                  {onApplySearchQuery && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        submitFeedSearch(term);
                      }}
                      title={translateVars(currentLang, 'exploreQuickApplySearchAria', { q: term })}
                      aria-label={translateVars(currentLang, 'exploreQuickApplySearchAria', { q: term })}
                      className="px-1.5 py-1.5 text-orange-300/80 hover:text-orange-200 hover:bg-orange-500/15 transition-colors cursor-pointer"
                    >
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeSearch(term);
                    }}
                    aria-label={translateVars(currentLang, 'exploreRemoveRecentSearchAria', { q: term })}
                    className="px-1.5 py-1.5 text-neutral-500 hover:text-rose-300 hover:bg-rose-500/15 transition-colors cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Security Block Banner when inappropriate query typed */}
        {isSearchBlocked && (
          <div className="mt-3 p-3 rounded-2xl bg-rose-500/15 border border-rose-500/45 text-rose-200 text-xs flex items-center gap-2.5 shrink-0">
            <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
            <div className="flex-1 text-left">
              <div className="font-extrabold text-rose-300">{translate(currentLang, 'exploreSafetyBlockedTitle')}</div>
              <p className="text-[11px] text-rose-200/90 mt-0.5">
                {searchModeration.reason}
              </p>
            </div>
          </div>
        )}

        {/* Scrollable Explorer Content */}
        <div className="mt-4 flex-1 overflow-y-auto space-y-5 no-scrollbar smooth-scroll-panel pr-1">

          {/* Live Matching Publications Section when typing a search query */}
          {q && !isSearchBlocked && (
            <div>
              <div className="text-[10px] font-bold text-orange-400 uppercase tracking-wider mb-2 flex items-center justify-between gap-2 flex-wrap">
                <span>{translate(currentLang, 'searchResultsTitle')} ({matchingPosts.length})</span>
                {matchingPosts.length > 0 && onApplySearchQuery && (
                  <button
                    type="button"
                    onClick={() => submitFeedSearch()}
                    className="text-[10px] text-orange-300 hover:underline cursor-pointer"
                  >
                    {translate(currentLang, 'searchApplyFeed')}
                  </button>
                )}
              </div>

              {/* Strict Type Filter Chips inside Search Results */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2 mb-1">
                {[
                  { tab: 'foryou' as FeedTab, label: translate(currentLang, 'tabForYou') },
                  { tab: 'images' as FeedTab, label: translate(currentLang, 'tabImages') },
                  { tab: 'videos' as FeedTab, label: translate(currentLang, 'tabVideos') },
                  { tab: 'games' as FeedTab, label: translate(currentLang, 'tabGames') },
                  { tab: 'apps' as FeedTab, label: translate(currentLang, 'tabApps') },
                  { tab: 'films' as FeedTab, label: translate(currentLang, 'tabFilms') },
                  { tab: 'music' as FeedTab, label: translate(currentLang, 'tabMusic') },
                  { tab: 'gifs' as FeedTab, label: translate(currentLang, 'tabGifs') },
                  { tab: 'powerpoint' as FeedTab, label: translate(currentLang, 'tabPowerPoint') },
                  { tab: 'camera' as FeedTab, label: translate(currentLang, 'tabCamera') },
                ].map((chip) => (
                  <button
                    key={chip.tab}
                    type="button"
                    onClick={() => {
                      sound.playUiSound('tab');
                      setSearchCategoryFilter(chip.tab);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      searchCategoryFilter === chip.tab
                        ? 'bg-orange-500 text-black font-bold'
                        : 'bg-neutral-900 text-slate-300 hover:bg-neutral-800 border border-white/10'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              {matchingPosts.length === 0 && matchingCreators.length === 0 && filteredCategories.length === 0 && filteredTags.length === 0 ? (
                <div className="p-4 rounded-2xl bg-neutral-900/70 border border-white/10 text-xs text-neutral-400 text-center">
                  {translate(currentLang, 'searchNoResults')}
                </div>
              ) : (
                <div className="space-y-4">
                  {matchingCreators.length > 0 && (
                    <div>
                      <div className="text-[10px] font-bold text-cyan-300 uppercase tracking-wider mb-1.5">
                        {translate(currentLang, 'exploreCreatorsTitle')} ({matchingCreators.length})
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {matchingCreators.slice(0, 10).map((cr) => (
                          <button
                            key={cr.username}
                            type="button"
                            onClick={() => {
                              sound.playSFX('coin');
                              if (trimmedQuery) addSearch(trimmedQuery);
                              if (onOpenCreatorProfile) {
                                onOpenCreatorProfile(cr);
                              } else if (onApplySearchQuery) {
                                onApplySearchQuery(cr.username);
                              }
                              onClose();
                            }}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 hover:border-orange-400/40 text-xs text-white flex items-center gap-2 cursor-pointer"
                          >
                            {cr.avatar ? (
                              <img
                                src={cr.avatar}
                                alt={cr.name}
                                referrerPolicy="no-referrer"
                                className="w-6 h-6 rounded-full object-cover border border-orange-400/40 shrink-0"
                                onError={(e) => {
                                  e.currentTarget.onerror = null;
                                  e.currentTarget.src = '/logo.png';
                                }}
                              />
                            ) : (
                              <User className="w-4 h-4 text-orange-400 shrink-0" />
                            )}
                            <span className="font-bold">{cr.name}</span>
                            <span className="text-[10px] text-orange-300 font-mono">@{cr.username}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {(() => {
                    const gamesList = matchingPosts.filter((p) => classifyPostContentType(p) === 'games');
                    const appsList = matchingPosts.filter((p) => classifyPostContentType(p) === 'apps');
                    const filtersList = matchingPosts.filter((p) => classifyPostContentType(p) === 'camera');
                    const musicList = matchingPosts.filter((p) => classifyPostContentType(p) === 'music');
                    const otherList = matchingPosts.filter((p) => {
                      const k = classifyPostContentType(p);
                      return k !== 'games' && k !== 'apps' && k !== 'camera' && k !== 'music';
                    });
                    const groups = [
                      { id: 'games', label: translateVars(currentLang, 'exploreGrpGames', { n: gamesList.length }), items: gamesList },
                      { id: 'apps', label: translateVars(currentLang, 'exploreGrpApps', { n: appsList.length }), items: appsList },
                      { id: 'camera', label: translateVars(currentLang, 'exploreGrpFilters', { n: filtersList.length }), items: filtersList },
                      { id: 'music', label: translateVars(currentLang, 'exploreGrpMusic', { n: musicList.length }), items: musicList },
                      { id: 'other', label: translateVars(currentLang, 'exploreGrpOther', { n: otherList.length }), items: otherList },
                    ].filter((g) => g.items.length > 0);

                    return groups.map((grp) => (
                      <div key={grp.id} className="space-y-1.5">
                        <div className="text-[10px] font-bold text-orange-300 uppercase tracking-wider">
                          {grp.label}
                        </div>
                        <div className="space-y-2">
                          {grp.items.slice(0, 5).map((post) => (
                            <button
                              key={post.id}
                              type="button"
                              onClick={() => {
                                sound.playSFX('coin');
                                if (trimmedQuery) addSearch(trimmedQuery);
                                if (onSelectPost) {
                                  onSelectPost(post.id);
                                } else if (onApplySearchQuery) {
                                  onApplySearchQuery(post.title);
                                }
                                onClose();
                              }}
                              className="feed-item-card-hover w-full p-2.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 hover:border-orange-500/45 flex items-center gap-3 text-left transition-[transform,box-shadow,border-color,background-color] duration-200 ease-out transform-gpu hover:scale-[1.015] hover:shadow-xl hover:shadow-orange-500/15 cursor-pointer group"
                            >
                              <div className="w-12 h-12 rounded-xl overflow-hidden bg-black border border-white/10 shrink-0 relative">
                                <MediaThumbnail
                                  item={post}
                                  alt={post.title}
                                  className="w-full h-full object-cover"
                                />
                                <div className="absolute inset-0 bg-black/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                  <Play className="w-4 h-4 text-orange-400 fill-orange-400" />
                                </div>
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold text-white group-hover:text-orange-300 truncate">
                                  {localizeTitleAndText(post.title, currentLang)}
                                </div>
                                <div className="text-[10px] text-neutral-400 truncate mt-0.5">
                                  {post.author?.name && post.author.name.trim()
                                    ? `${post.author.name} (@${post.author.username || 'creator'})`
                                    : `@${post.author?.username || 'creator'}`}
                                  {post.customGameConfig?.genre ? ` · ${localizeGameGenre(post.customGameConfig.genre, currentLang)}` : ''}
                                  {post.customAppConfig?.categoryLabel ? ` · ${post.customAppConfig.categoryLabel}` : ''}
                                  {post.filterApplied ? ` · ${post.filterApplied}` : ''}
                                </div>
                              </div>
                              <span className="px-2.5 py-1 rounded-xl bg-orange-500/15 text-orange-300 border border-orange-500/30 text-[10px] font-bold shrink-0">
                                {translate(currentLang, 'openInFeedBtn')}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              )}
            </div>
          )}

          {/* Suggested Creators to Follow (Social Discovery) */}
          {!q && suggestedCreators.length > 0 && (
            <div className="p-4 rounded-2xl bg-neutral-900/80 border border-white/10 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-cyan-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{translate(currentLang, 'exploreSuggestedCreatorsTitle')} ({suggestedCreators.length})</span>
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {suggestedCreators.map((creator) => {
                  const isFollowed = followingSet.has(normalizeAuthorHandle(creator.username));
                  return (
                    <div
                      key={`discover_${creator.username}`}
                      className="p-2.5 rounded-2xl bg-black/55 hover:bg-neutral-900 border border-white/10 hover:border-cyan-400/40 flex items-center justify-between gap-2.5 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          sound.playSFX('coin');
                          if (onOpenCreatorProfile) {
                            onOpenCreatorProfile(creator);
                          } else if (onApplySearchQuery) {
                            onApplySearchQuery(creator.username);
                          }
                          onClose();
                        }}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <img
                          src={creator.avatar || '/logo.png'}
                          alt={creator.name}
                          onError={(e) => {
                            e.currentTarget.src = '/logo.png';
                          }}
                          className="w-9 h-9 rounded-full object-cover border border-orange-400/40 shrink-0 bg-neutral-950"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-white truncate">{creator.name}</div>
                          <div className="text-[10px] text-orange-300 font-mono truncate">@{creator.username}</div>
                        </div>
                      </button>

                      {onToggleFollow && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFollow(creator.username);
                          }}
                          className={`min-h-[36px] px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors cursor-pointer ${
                            isFollowed
                              ? 'bg-white/10 hover:bg-rose-500/20 text-slate-200 border border-white/15'
                              : 'bg-gradient-to-r from-orange-500 to-amber-500 hover:opacity-95 text-black'
                          }`}
                        >
                          {isFollowed ? (
                            <>
                              <UserCheck className="w-3.5 h-3.5 shrink-0" />
                              <span>{translate(currentLang, 'exploreFollowingBtn')}</span>
                            </>
                          ) : (
                            <>
                              <UserPlus className="w-3.5 h-3.5 shrink-0" />
                              <span>{translate(currentLang, 'exploreFollowBtn')}</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Dedicated Bookmarks / Favoris Section (Synced with Bookmark button below Comments) */}
          {!q && (
            <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-500/12 via-neutral-900/95 to-orange-500/10 border border-amber-400/35 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-400/45 flex items-center justify-center text-amber-300 shrink-0">
                    <Bookmark className="w-4 h-4 fill-amber-400 text-amber-400" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                      <span>{translate(currentLang, 'profileSavedTab')} · {translate(currentLang, 'exploreSavedTitle')}</span>
                      <span className="px-1.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-[10px] font-mono text-amber-300 tabular-nums">
                        {savedPosts.length}
                      </span>
                    </div>
                    <p className="text-[10px] text-neutral-400 truncate">
                      {translate(currentLang, 'exploreSavedSubtitle')}
                    </p>
                  </div>
                </div>

                {savedPosts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playSFX('coin');
                      onSelectTab('favorites');
                      onClose();
                    }}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-[11px] shrink-0 cursor-pointer active:scale-95 transition-all"
                  >
                    {translateVars(currentLang, 'exploreOpenFavFeedBtn', { n: savedPosts.length })}
                  </button>
                )}
              </div>

              {savedPosts.length === 0 ? (
                <div className="p-3 rounded-xl bg-black/45 border border-white/10 text-[11px] text-neutral-300 flex items-center gap-2.5">
                  <Bookmark className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    {translate(currentLang, 'exploreSavedEmptyHint')}
                  </span>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto no-scrollbar pr-0.5">
                  {savedPosts.map((post) => {
                    const kind = classifyPostContentType(post);
                    return (
                      <div
                        key={`saved_exp_${post.id}`}
                        className="feed-item-card-hover p-2 rounded-xl bg-black/55 hover:bg-neutral-900 border border-white/10 hover:border-amber-400/50 flex items-center gap-2.5 transition-[transform,box-shadow,border-color,background-color] duration-200 ease-out transform-gpu hover:scale-[1.015] hover:shadow-xl hover:shadow-amber-500/15 group"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            sound.playSFX('coin');
                            if (onSelectPost) {
                              onSelectPost(post.id);
                            } else {
                              onSelectTab('favorites');
                            }
                            onClose();
                          }}
                          className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <div className="w-11 h-11 rounded-lg overflow-hidden bg-black border border-white/10 shrink-0 relative">
                            <MediaThumbnail
                              item={post}
                              alt={post.title}
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-0 bg-black/35 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                              <Play className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
                            </div>
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-white group-hover:text-amber-300 truncate">
                              {localizeTitleAndText(post.title, currentLang) || translate(currentLang, 'exploreDefaultTitle')}
                            </div>
                            <div className="text-[10px] text-neutral-400 truncate mt-0.5">
                              {post.author?.name && post.author.name.trim()
                                ? `${post.author.name} (@${post.author.username || 'creator'})`
                                : `@${post.author?.username || 'creator'}`}{' '}
                              · {translate(currentLang, `fmt_${kind}`)}
                            </div>
                          </div>
                        </button>

                        {onToggleBookmark && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleBookmark(post.id);
                            }}
                            title={translate(currentLang, 'exploreRemoveFavTitle')}
                            aria-label={translate(currentLang, 'exploreRemoveFavTitle')}
                            className="w-8 h-8 rounded-lg bg-amber-500/15 hover:bg-rose-500/20 border border-amber-400/35 hover:border-rose-400/50 text-amber-300 hover:text-rose-300 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                          >
                            <Bookmark className="w-3.5 h-3.5 fill-current" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Main Categories Grid */}
          {filteredCategories.length > 0 && (
            <div>
              <div className="text-[10px] font-bold text-orange-400 uppercase tracking-wider mb-2.5 flex items-center justify-between">
                <span>{translate(currentLang, 'categoriesTitle')} ({filteredCategories.length})</span>
                <button
                  onClick={() => {
                    sound.playUiSound('tab');
                    onSelectTab('foryou');
                    onClose();
                  }}
                  className="text-[10px] text-neutral-400 hover:text-orange-300 underline cursor-pointer"
                >
                  {translate(currentLang, 'tabForYou')}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {filteredCategories.map((cat) => {
                  const isActive = currentTab === cat.tab;
                  const itemCount =
                    cat.tab === 'favorites'
                      ? categoryCounts.favorites || 0
                      : categoryCounts[cat.tab] || 0;
                  return (
                    <button
                      key={cat.tab}
                      onClick={() => {
                        sound.playUiSound('tab');
                        onSelectTab(cat.tab);
                        onClose();
                      }}
                      className={`p-3.5 rounded-2xl bg-gradient-to-br ${cat.color} border transition-all text-left flex items-start justify-between gap-3 group cursor-pointer active:scale-95 ${
                        isActive ? 'ring-2 ring-orange-400 shadow-lg shadow-orange-500/20' : ''
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-black/60 border border-white/10 flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                          {cat.icon}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-white group-hover:text-orange-300 truncate">
                              {cat.name}
                            </span>
                            {isActive && (
                              <span className="text-[10px] font-bold text-orange-400">●</span>
                            )}
                          </div>
                          <p className="text-[10px] text-neutral-300/80 line-clamp-2 mt-0.5 leading-snug">
                            {cat.description}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-black/50 border border-white/10 text-neutral-300">
                          {cat.badge}
                        </span>
                        <span className="text-[10px] font-mono text-neutral-400 tabular-nums">
                          {itemCount}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Content Visibility Checkboxes ("cases") for Pour toi Feed + Re-enable by clicking again */}
          {onToggleHiddenContentType && !q && (
            <div className="p-4 rounded-2xl bg-neutral-900/80 border border-white/10 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <EyeOff className="w-4 h-4 text-orange-400" />
                    <span>{translate(currentLang, 'exploreFilterForYouTitle')}</span>
                  </div>
                  <p className="text-[11px] text-neutral-400 mt-0.5">
                    {translate(currentLang, 'exploreFilterForYouSub')}
                  </p>
                </div>
                {hiddenContentTypes.length > 0 && onRestoreAllContentTypes && (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playUiSound('toggle');
                      setVisibilityNotice('');
                      onRestoreAllContentTypes();
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-orange-500/15 hover:bg-orange-500/25 border border-orange-400/35 text-orange-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{translateVars(currentLang, 'exploreReenableAllBtn', { n: hiddenContentTypes.length })}</span>
                  </button>
                )}
              </div>

              {visibilityNotice && (
                <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[11px] font-semibold">
                  {visibilityNotice}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {CONTENT_VISIBILITY_OPTIONS.map((opt) => {
                  const isHidden = hiddenContentTypes.includes(opt.id);
                  const visibleCount = ALL_CONTENT_VISIBILITY_TYPES.length - hiddenContentTypes.length;
                  const isLastActive = !isHidden && visibleCount <= 1;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        const res = onToggleHiddenContentType(opt.id);
                        if (res && res.blocked) {
                          sound.playUiSound('toggle');
                          setVisibilityNotice(
                            res.reason || translate(currentLang, 'exploreMinOneTypeErr')
                          );
                        } else {
                          sound.playUiSound('toggle');
                          setVisibilityNotice('');
                        }
                      }}
                      className={`px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                        isHidden
                          ? 'bg-black/60 border-white/10 text-neutral-400 hover:border-orange-400/40 hover:text-white'
                          : isLastActive
                          ? 'bg-orange-500/20 border-orange-400/60 text-white'
                          : 'bg-neutral-800/80 border-white/15 text-white hover:border-orange-400/50'
                      }`}
                    >
                      <span className="text-xs font-semibold truncate">
                        {opt.emoji} {translate(currentLang, `fmt_${opt.id}`, opt.label)}
                      </span>
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                          isHidden
                            ? 'border-neutral-600 bg-transparent'
                            : 'border-orange-400 bg-orange-500 text-black'
                        }`}
                      >
                        {!isHidden && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                    </button>
                  );
                })}
              </div>

              {(blockedUsersList.length > 0 || hiddenCommentsList.length > 0) && (
                <div className="pt-2.5 border-t border-white/10 space-y-2">
                  <div className="text-[11px] font-bold text-slate-300">
                    {translate(currentLang, 'exploreHiddenAccidentTitle')}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {blockedUsersList.map((uname) => (
                      <button
                        key={uname}
                        type="button"
                        onClick={() => {
                          safetyControls.unblockUser(uname);
                          sound.playSFX('coin');
                          setSafetyRevision((r) => r + 1);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-emerald-500/20 border border-rose-400/35 hover:border-emerald-400/50 text-xs text-rose-200 hover:text-emerald-200 transition-colors cursor-pointer"
                      >
                        {translateVars(currentLang, 'exploreUnblockUserBtn', { username: uname })}
                      </button>
                    ))}
                    {hiddenCommentsList.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          safetyControls.clearHiddenComments();
                          sound.playSFX('coin');
                          setSafetyRevision((r) => r + 1);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-emerald-500/20 border border-white/15 hover:border-emerald-400/50 text-xs text-slate-200 hover:text-emerald-200 transition-colors cursor-pointer"
                      >
                        {translateVars(currentLang, 'exploreUnhideCommentsBtn', { n: hiddenCommentsList.length })}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Popular / Dynamic Hashtags */}
          {filteredTags.length > 0 && (
            <div>
              <div className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-2">
                {translate(currentLang, 'trendingTagsTitle')}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {filteredTags.map((t) => (
                  <button
                    key={t.name}
                    onClick={() => {
                      sound.playSFX('coin');
                      addSearch(t.name);
                      onSelectTag(t.name);
                      onClose();
                    }}
                    className="p-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 hover:border-orange-500/40 text-left transition-all active:scale-95 cursor-pointer group"
                  >
                    <div className="text-xs font-bold text-white group-hover:text-orange-300 truncate">
                      {t.name}
                    </div>
                    <div className="text-[10px] text-neutral-400 mt-0.5 truncate">
                      {t.count}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};
