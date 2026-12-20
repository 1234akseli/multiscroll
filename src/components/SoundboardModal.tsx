import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Volume2, Gamepad2, Film, Music2, Disc3, Play, Square, Repeat, Sparkles, ArrowUpRight, Users } from 'lucide-react';
import { MediaItem } from '../types/feed';
import { SfxSoundType, sound } from '../utils/audioEngine';
import { useModalSound } from '../hooks/useModalSound';
import { SupportedLang, translate, translateVars } from '../utils/i18n';
import { MediaThumbnail } from './MediaThumbnail';

interface SoundboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentLang?: SupportedLang;
  currentItem?: MediaItem | null;
  allItems?: MediaItem[];
  onSelectPost?: (postId: string, matchingPostIds?: string[], soundLabel?: string) => void;
  onOpenCreatorProfile?: (author: MediaItem['author']) => void;
}

interface SoundUsageEntry {
  post: MediaItem;
  role: 'original' | 'remix' | 'used';
}

const GENERIC_AUDIO_TITLES = new Set([
  '',
  'son original',
  'original sound',
  'audio original',
  'son multiscroll',
  'musique',
  'music',
  'sound',
]);

function isGenericOrDateTitle(value?: string): boolean {
  const norm = normalizeSoundTitle(value);
  if (!norm || GENERIC_AUDIO_TITLES.has(norm)) return true;
  if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(norm)) return true;
  if (/^(son|sound|audio)\s+(de|by|of)\b/.test(norm)) return true;
  return false;
}

function normalizeSoundTitle(value?: string): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function normalizeAudioUrlKey(value?: string): string {
  const raw = String(value || '').trim();
  if (!raw) return '';
  return raw.split('?')[0].toLowerCase();
}

function resolveSoundLabel(
  item: MediaItem,
  lang: SupportedLang
): { title: string; artist: string; soundType: MediaItem['audio']['soundType']; playUrl?: string } {
  const title =
    (item.audio?.title || '').trim() ||
    (item.musicAlbumMeta?.albumName || '').trim() ||
    (item.title || '').trim() ||
    translate(lang, 'soundOriginalFallback');
  const artist =
    (item.audio?.artist || '').trim() ||
    (item.musicAlbumMeta?.artist || '').trim() ||
    item.author?.name ||
    item.author?.username ||
    translate(lang, 'creatorLabel');
  const soundType = item.audio?.soundType || 'synth';
  const playUrl =
    item.audioUrl ||
    ((item.type === 'audio_track' || item.category === 'music' || item.type === 'video') && item.mediaUrl
      ? item.mediaUrl
      : undefined);
  return { title, artist, soundType, playUrl };
}

export const SoundboardModal: React.FC<SoundboardModalProps> = ({
  isOpen,
  onClose,
  currentLang = 'fr',
  currentItem = null,
  allItems = [],
  onSelectPost,
  onOpenCreatorProfile: _onOpenCreatorProfile,
}) => {
  useModalSound(isOpen);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [activeTrackType, setActiveTrackType] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current.src = '';
        previewAudioRef.current = null;
      }
      sound.stopCurrentTrack();
      setIsPreviewPlaying(false);
      setActiveTrackType(null);
    }
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current.src = '';
        previewAudioRef.current = null;
      }
    };
  }, [isOpen, currentItem?.id]);

  const currentSound = useMemo(
    () => (currentItem ? resolveSoundLabel(currentItem, currentLang) : null),
    [currentItem, currentLang]
  );

  const soundUsages = useMemo<{ entries: SoundUsageEntry[]; uniqueCreatorsCount: number; remixCount: number }>(() => {
    if (!currentItem) return { entries: [], uniqueCreatorsCount: 0, remixCount: 0 };

    const curAudioUrl = normalizeAudioUrlKey(currentItem.audioUrl);
    const curMediaUrl = normalizeAudioUrlKey(
      currentItem.type === 'audio_track' || currentItem.category === 'music' || currentItem.type === 'video'
        ? currentItem.mediaUrl
        : ''
    );
    const curAudioId = String(currentItem.audio?.id || '').trim().toLowerCase();
    const hasSpecificAudioId = Boolean(
      curAudioId &&
        !['default', 'none', 'original', 'sfx'].includes(curAudioId) &&
        !curAudioId.startsWith('default_')
    );
    const curTitleNorm = normalizeSoundTitle(currentItem.audio?.title || currentItem.musicAlbumMeta?.albumName);
    const hasSpecificTitle = !isGenericOrDateTitle(currentItem.audio?.title || currentItem.musicAlbumMeta?.albumName);
    const rootPostId = currentItem.remixedFrom?.postId || currentItem.id;

    const poolMap = new Map<string, MediaItem>();
    poolMap.set(currentItem.id, currentItem);
    for (const p of allItems) {
      if (p?.id && !poolMap.has(p.id)) {
        poolMap.set(p.id, p);
      }
    }

    const matched: MediaItem[] = [];
    for (const candidate of poolMap.values()) {
      if (!candidate?.id) continue;
      if (candidate.id === currentItem.id) {
        matched.push(candidate);
        continue;
      }

      const candAudioUrl = normalizeAudioUrlKey(candidate.audioUrl);
      const candMediaUrl = normalizeAudioUrlKey(
        candidate.type === 'audio_track' || candidate.category === 'music' || candidate.type === 'video'
          ? candidate.mediaUrl
          : ''
      );
      const candAudioId = String(candidate.audio?.id || '').trim().toLowerCase();
      const candTitleNorm = normalizeSoundTitle(candidate.audio?.title || candidate.musicAlbumMeta?.albumName);

      const urlMatch = Boolean(
        (curAudioUrl && (candAudioUrl === curAudioUrl || candMediaUrl === curAudioUrl)) ||
          (curMediaUrl && (candAudioUrl === curMediaUrl || candMediaUrl === curMediaUrl))
      );
      const idMatch = Boolean(hasSpecificAudioId && candAudioId && candAudioId === curAudioId);
      const titleMatch = Boolean(hasSpecificTitle && candTitleNorm && candTitleNorm === curTitleNorm);
      const isSoundMediaCandidate =
        candidate.type === 'audio_track' ||
        candidate.category === 'music' ||
        candidate.type === 'video' ||
        candidate.category === 'films' ||
        Boolean(candidate.audioUrl);
      const remixChainMatch = Boolean(
        isSoundMediaCandidate &&
          ((candidate.remixedFrom?.postId === currentItem.id ||
            (currentItem.remixedFrom?.postId && candidate.remixedFrom?.postId === currentItem.remixedFrom.postId) ||
            (currentItem.remixedFrom?.postId && candidate.id === currentItem.remixedFrom.postId)) &&
            (!curTitleNorm || !candTitleNorm || candTitleNorm === curTitleNorm || urlMatch || idMatch))
      );

      if (urlMatch || idMatch || titleMatch || remixChainMatch) {
        matched.push(candidate);
      }
    }

    // Sort with Original first, then Remixes / newer creations
    matched.sort((a, b) => {
      if (a.id === rootPostId && b.id !== rootPostId) return -1;
      if (b.id === rootPostId && a.id !== rootPostId) return 1;
      const aTime = new Date(a.createdAt || 0).getTime() || 0;
      const bTime = new Date(b.createdAt || 0).getTime() || 0;
      return bTime - aTime;
    });

    const entries: SoundUsageEntry[] = matched.map((post) => {
      const isOrig =
        (post.id === rootPostId && !post.remixedFrom) ||
        (post.id === currentItem.id && !currentItem.remixedFrom && matched.length === 1) ||
        (curMediaUrl && normalizeAudioUrlKey(post.mediaUrl) === curMediaUrl && !post.remixedFrom && post.id === rootPostId);
      const isRemix =
        !isOrig &&
        (Boolean(post.remixedFrom) ||
          /remix/i.test(post.title || '') ||
          /remix/i.test(post.audio?.title || '') ||
          Boolean(curAudioUrl && normalizeAudioUrlKey(post.audioUrl) === curAudioUrl && post.id !== rootPostId));
      return {
        post,
        role: isOrig ? 'original' : isRemix ? 'remix' : 'used',
      };
    });

    const uniqueCreators = new Set(
      entries
        .map((e) => (e.post.author?.username || e.post.author?.name || e.post.id).trim().toLowerCase())
        .filter(Boolean)
    );
    const remixCount = entries.filter((e) => e.role === 'remix').length;

    return {
      entries,
      uniqueCreatorsCount: uniqueCreators.size,
      remixCount,
    };
  }, [currentItem, allItems]);

  if (!isOpen) return null;

  const matchedPostIds = soundUsages.entries.map((e) => e.post.id);

  const toggleSoundPreview = () => {
    if (!currentSound) return;
    if (isPreviewPlaying) {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
      sound.stopCurrentTrack();
      setIsPreviewPlaying(false);
      return;
    }

    if (currentSound.playUrl) {
      try {
        sound.stopCurrentTrack();
        const el = previewAudioRef.current || new Audio();
        previewAudioRef.current = el;
        el.src = currentSound.playUrl;
        el.loop = true;
        el.volume = 0.85;
        el.play().then(() => setIsPreviewPlaying(true)).catch(() => {
          sound.playTrack(currentSound.soundType);
          setIsPreviewPlaying(true);
        });
        return;
      } catch {
        // fallback to WebAudio
      }
    }
    sound.playTrack(currentSound.soundType);
    setIsPreviewPlaying(true);
  };

  const gameSounds: Array<{ name: string; icon: string; type: SfxSoundType; color: string }> = [
    { name: translate(currentLang, 'sfxCoinName'), icon: '🪙', type: 'coin', color: 'from-amber-500 to-yellow-600' },
    { name: translate(currentLang, 'sfxLevelupName'), icon: '⭐', type: 'levelup', color: 'from-emerald-500 to-teal-600' },
    { name: translate(currentLang, 'sfxHeadshotName'), icon: '🎯', type: 'headshot', color: 'from-rose-500 to-red-600' },
    { name: translate(currentLang, 'sfxWastedName'), icon: '🎮', type: 'wasted', color: 'from-purple-600 to-indigo-700' },
    { name: translate(currentLang, 'sfxLaserName'), icon: '⚡', type: 'laser', color: 'from-cyan-500 to-blue-600' },
    { name: translate(currentLang, 'sfxProjectorName'), icon: '📽️', type: 'projector', color: 'from-stone-600 to-stone-800' },
    { name: translate(currentLang, 'sfxChimeName'), icon: '✨', type: 'chime', color: 'from-sky-400 to-indigo-500' },
    { name: translate(currentLang, 'sfxPopName'), icon: '🫧', type: 'pop', color: 'from-pink-500 to-rose-500' },
    { name: translate(currentLang, 'sfxPowerupName'), icon: '🚀', type: 'powerup', color: 'from-lime-500 to-emerald-600' },
    { name: translate(currentLang, 'sfxWhooshName'), icon: '💨', type: 'whoosh', color: 'from-teal-500 to-cyan-600' },
    { name: translate(currentLang, 'sfxGlitchName'), icon: '👾', type: 'glitch', color: 'from-fuchsia-600 to-purple-700' },
    { name: translate(currentLang, 'sfxBellName'), icon: '🔔', type: 'bell', color: 'from-orange-500 to-amber-600' },
  ];

  const ambientTracks: Array<{ title: string; subtitle: string; type: MediaItem['audio']['soundType']; color: string }> = [
    { title: translate(currentLang, 'trackCyberTitle'), subtitle: translate(currentLang, 'trackCyberSub'), type: 'cyberpunk', color: 'border-cyan-500/40 text-cyan-400' },
    { title: translate(currentLang, 'trackTrapTitle'), subtitle: translate(currentLang, 'trackTrapSub'), type: 'trap', color: 'border-rose-500/40 text-rose-400' },
    { title: translate(currentLang, 'trackAfroTitle'), subtitle: translate(currentLang, 'trackAfroSub'), type: 'afrobeat', color: 'border-amber-400/40 text-amber-300' },
    { title: translate(currentLang, 'trackPhonkTitle'), subtitle: translate(currentLang, 'trackPhonkSub'), type: 'phonk', color: 'border-purple-500/40 text-purple-400' },
    { title: translate(currentLang, 'trackElectroTitle'), subtitle: translate(currentLang, 'trackElectroSub'), type: 'electro', color: 'border-sky-500/40 text-sky-400' },
    { title: translate(currentLang, 'trackDiscoTitle'), subtitle: translate(currentLang, 'trackDiscoSub'), type: 'disco', color: 'border-fuchsia-500/40 text-fuchsia-400' },
    { title: translate(currentLang, 'trackJazzTitle'), subtitle: translate(currentLang, 'trackJazzSub'), type: 'jazz', color: 'border-orange-400/40 text-orange-300' },
    { title: translate(currentLang, 'trackLofiTitle'), subtitle: translate(currentLang, 'trackLofiSub'), type: 'lofi', color: 'border-teal-500/40 text-teal-300' },
    { title: translate(currentLang, 'trackOrchTitle'), subtitle: translate(currentLang, 'trackOrchSub'), type: 'orchestral', color: 'border-yellow-500/40 text-yellow-300' },
    { title: translate(currentLang, 'trackCineTitle'), subtitle: translate(currentLang, 'trackCineSub'), type: 'cinematic', color: 'border-amber-500/40 text-amber-400' },
    { title: translate(currentLang, 'trackSynthTitle'), subtitle: translate(currentLang, 'trackSynthSub'), type: 'synth', color: 'border-indigo-500/40 text-indigo-300' },
    { title: translate(currentLang, 'trackAmbientTitle'), subtitle: translate(currentLang, 'trackAmbientSub'), type: 'ambient', color: 'border-emerald-400/40 text-emerald-300' },
    { title: translate(currentLang, 'trackChipTitle'), subtitle: translate(currentLang, 'trackChipSub'), type: 'chiptune', color: 'border-emerald-500/40 text-emerald-400' },
    { title: translate(currentLang, 'trackNoirTitle'), subtitle: translate(currentLang, 'trackNoirSub'), type: 'noir', color: 'border-slate-500/40 text-slate-300' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none overflow-hidden"
      onClick={onClose}
    >
      <div
        className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-900 border-0 rounded-none p-5 sm:p-8 text-left flex flex-col overflow-y-auto no-scrollbar"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2 min-w-0">
            <Volume2 className="w-5 h-5 text-orange-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="font-bold text-white text-base truncate">
                {currentItem ? translate(currentLang, 'soundCreationsTitle') : translate(currentLang, 'soundboardTitle')}
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                {currentItem
                  ? translateVars(currentLang, 'soundUsageCountSub', { n: soundUsages.entries.length })
                  : translate(currentLang, 'soundboardSubtitle')}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label={translate(currentLang, 'close')}
            className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Post Sound + Strictly Content Created / Remixed With This Sound */}
        {currentItem && currentSound && (
          <div className="mt-4 space-y-3">
            <div className="p-3.5 rounded-2xl bg-gradient-to-br from-orange-500/15 via-neutral-800/80 to-neutral-900 border border-orange-500/35 flex items-center gap-3">
              <div
                className={`w-12 h-12 rounded-full border-2 border-white/40 bg-zinc-950 flex items-center justify-center shrink-0 shadow-lg ${
                  isPreviewPlaying ? 'spin-vinyl' : ''
                }`}
              >
                <div
                  className="w-4 h-4 rounded-full border border-black"
                  style={{ backgroundColor: currentItem.musicAlbumMeta?.vinylColor || '#f97316' }}
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <Music2 className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                  <h4 className="text-sm font-bold text-white truncate">{currentSound.title}</h4>
                </div>
                <p className="text-[11px] text-slate-300 truncate mt-0.5">{currentSound.artist}</p>
                <div className="flex items-center gap-2 mt-1 text-[10px] text-orange-200/90 font-semibold">
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3 h-3" />
                    {translateVars(currentLang, 'soundCreatorsCount', { n: soundUsages.uniqueCreatorsCount })}
                  </span>
                  {soundUsages.remixCount > 0 && (
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <Repeat className="w-3 h-3" />
                      {translateVars(currentLang, 'soundRemixesCount', { n: soundUsages.remixCount })}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={toggleSoundPreview}
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-all active:scale-95 ${
                  isPreviewPlaying
                    ? 'bg-rose-500 text-white shadow-md shadow-rose-500/30'
                    : 'bg-orange-500 hover:bg-orange-400 text-black'
                }`}
              >
                {isPreviewPlaying ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                <span>{isPreviewPlaying ? translate(currentLang, 'stopBtn') : translate(currentLang, 'listenBtn')}</span>
              </button>
            </div>

            {onSelectPost && soundUsages.entries.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSelectPost(soundUsages.entries[0].post.id, matchedPostIds, currentSound.title);
                }}
                className="w-full py-2.5 px-3.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:opacity-95 text-black text-xs font-extrabold flex items-center justify-center gap-2 shadow-lg shadow-orange-500/20 cursor-pointer active:scale-[0.98]"
              >
                <Disc3 className="w-4 h-4" />
                <span>
                  {translateVars(currentLang, 'soundFilterOnlyBtn', { n: soundUsages.entries.length })}
                </span>
              </button>
            )}

            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-slate-300 mb-2">
                <span className="flex items-center gap-1.5">
                  <Disc3 className="w-4 h-4 text-orange-400" />
                  {translate(currentLang, 'soundOnlyCreatedHeader')}
                </span>
                <span className="text-[10px] text-slate-400 tabular-nums">
                  {soundUsages.entries.length}
                </span>
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto no-scrollbar pr-0.5">
                {soundUsages.entries.map(({ post, role }) => {
                  const avatarSrc = post.author?.avatar && !post.author.avatar.includes('undefined')
                    ? post.author.avatar
                    : '/logo.png';
                  const roleBadge =
                    role === 'original'
                      ? { label: translate(currentLang, 'soundRoleOriginal'), cls: 'bg-amber-500/20 text-amber-300 border-amber-400/40' }
                      : role === 'remix'
                      ? { label: translate(currentLang, 'soundRoleRemix'), cls: 'bg-purple-500/20 text-purple-200 border-purple-400/40' }
                      : { label: translate(currentLang, 'soundRoleUsed'), cls: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40' };

                  return (
                    <button
                      type="button"
                      key={post.id}
                      onClick={() => {
                        if (onSelectPost) {
                          onClose();
                          onSelectPost(post.id, matchedPostIds, currentSound.title);
                        }
                      }}
                      className={`w-full text-left p-2.5 rounded-2xl border flex items-center gap-2.5 transition-colors cursor-pointer ${
                        post.id === currentItem.id
                          ? 'bg-orange-500/10 border-orange-400/40'
                          : 'bg-white/5 hover:bg-white/10 border-white/10'
                      }`}
                    >
                      <div className="relative shrink-0">
                        <div className="w-11 h-11 rounded-xl overflow-hidden bg-black border border-white/25">
                          <MediaThumbnail
                            item={post}
                            alt={post.title || translate(currentLang, 'soundContentAlt')}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <img
                          src={avatarSrc}
                          alt={post.author?.name || translate(currentLang, 'creatorLabel')}
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src = '/logo.png';
                          }}
                          className="w-5 h-5 rounded-full object-cover border border-black absolute -bottom-1 -right-1 shadow"
                        />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-bold text-white truncate">
                            {post.title || post.caption || translate(currentLang, 'soundCreationDefault')}
                          </span>
                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md border shrink-0 ${roleBadge.cls}`}>
                            {roleBadge.label}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 truncate mt-0.5">
                          @{post.author?.username || 'creator'} · {post.author?.name || translate(currentLang, 'creatorLabel')}
                        </div>
                      </div>

                      <span className="px-2.5 py-1.5 rounded-xl bg-white/10 text-white text-[11px] font-bold flex items-center gap-1 shrink-0">
                        <span>{post.id === currentItem.id ? translate(currentLang, 'soundCurrentBadge') : translate(currentLang, 'soundViewBadge')}</span>
                        {post.id !== currentItem.id && <ArrowUpRight className="w-3 h-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Section 1 & 2: Only shown when opened globally without a target post */}
        {!currentItem && (
          <>
            <div className="mt-5 pt-4 border-t border-white/10">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-2.5">
                <Gamepad2 className="w-4 h-4 text-cyan-400" />
                <span>{translate(currentLang, 'soundboardSubtitle')}</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {gameSounds.map((snd) => (
                  <button
                    key={snd.type}
                    onClick={() => sound.playSFX(snd.type as any)}
                    className="p-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center gap-3 active:scale-95 transition-all text-left group cursor-pointer"
                  >
                    <div className={`w-10 h-10 rounded-xl bg-gradient-to-tr ${snd.color} flex items-center justify-center text-lg shadow-md group-hover:scale-105 transition-transform`}>
                      {snd.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">
                        {snd.name}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {translate(currentLang, 'soundSynthWebAudioSub')}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-2.5">
                <Film className="w-4 h-4 text-amber-400" />
                <span>{translate(currentLang, 'audioTrackLabel')}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ambientTracks.map((track) => {
                  const isThisPlaying = isPreviewPlaying && activeTrackType === track.type;
                  return (
                    <button
                      key={track.type}
                      onClick={() => {
                        if (isThisPlaying) {
                          sound.stopCurrentTrack();
                          setIsPreviewPlaying(false);
                          setActiveTrackType(null);
                          sound.playUiSound('toggle');
                          return;
                        }
                        sound.playTrack(track.type);
                        setActiveTrackType(track.type);
                        setIsPreviewPlaying(true);
                      }}
                      className={`w-full p-3 rounded-2xl border ${track.color} flex items-center justify-between active:scale-[0.98] transition-all cursor-pointer ${
                        isThisPlaying ? 'bg-orange-500/15 ring-1 ring-orange-400/50' : 'bg-white/5 hover:bg-white/10'
                      }`}
                    >
                      <div className="text-left min-w-0 pr-2">
                        <div className="text-xs font-bold text-white flex items-center gap-1.5 truncate">
                          <Sparkles className="w-3 h-3 opacity-80 shrink-0" />
                          <span className="truncate">{track.title}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {track.subtitle}
                        </div>
                      </div>
                      <span className={`text-xs px-2.5 py-1 rounded-full font-medium shrink-0 ${
                        isThisPlaying ? 'bg-orange-500 text-black font-bold' : 'bg-white/10 text-white'
                      }`}>
                        {isThisPlaying ? '■' : '▶'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* Stop sound button */}
        <div className="mt-5 pt-3 border-t border-white/10 flex justify-end gap-2">
          <button
            onClick={() => {
              if (previewAudioRef.current) previewAudioRef.current.pause();
              sound.stopCurrentTrack();
              setIsPreviewPlaying(false);
              setActiveTrackType(null);
              sound.playUiSound('toggle');
            }}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
          >
            {translate(currentLang, 'mute')}
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            {translate(currentLang, 'close')}
          </button>
        </div>
      </div>
    </div>
  );
};
