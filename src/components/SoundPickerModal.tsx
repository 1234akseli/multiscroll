import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X,
  Search,
  Music2,
  Video,
  Sparkles,
  Play,
  Square,
  Check,
  Upload,
  Loader2,
  Volume2,
  ShieldAlert,
} from 'lucide-react';
import { MediaItem } from '../types/feed';
import { sound } from '../utils/audioEngine';
import { useModalSound } from '../hooks/useModalSound';
import { SupportedLang, translate, translateVars } from '../utils/i18n';
import { moderateContent } from '../utils/accountValidation';

export type SoundSourceFilter = 'all' | 'music' | 'video' | 'gif' | 'upload';
export type SynthSoundType = MediaItem['audio']['soundType'];

export interface AppliedAudioMeta {
  audioUrl?: string;
  audio: MediaItem['audio'];
}

export interface SoundCatalogEntry {
  id: string;
  sourceKind: 'music' | 'video' | 'gif' | 'builtin';
  title: string;
  artist: string;
  soundType: SynthSoundType;
  audioUrl?: string;
  keywords: string;
  thumbnailUrl?: string;
}

// Strictly music tracks ONLY (zero game music / arcade / chiptune / filter / presentation presets)
const BUILTIN_MUSIC_TRACKS: SoundCatalogEntry[] = [
  {
    id: 'builtin_cyberpunk',
    sourceKind: 'builtin',
    title: 'Neon Electro Drive 128 BPM',
    artist: 'MultiScroll Synthwave',
    soundType: 'cyberpunk',
    keywords: 'electro synthwave neon course rap beat musique',
  },
  {
    id: 'builtin_disco',
    sourceKind: 'builtin',
    title: 'French Touch Disco Funk',
    artist: 'Club Horizon',
    soundType: 'disco',
    keywords: 'disco funk dance pop daft fete soiree rythme joyeux musique',
  },
  {
    id: 'builtin_lofi',
    sourceKind: 'builtin',
    title: 'Lo-Fi Midnight Chill',
    artist: 'Studio Calme',
    soundType: 'lofi',
    keywords: 'lofi chill calme detente nuit jazz hiphop doux musique',
  },
  {
    id: 'builtin_cinematic',
    sourceKind: 'builtin',
    title: 'Interstellar Epic Cinema',
    artist: 'Hans Horizon',
    soundType: 'cinematic',
    keywords: 'cinema epique film dramatique orchestrale musique video',
  },
  {
    id: 'builtin_noir',
    sourceKind: 'builtin',
    title: 'Film Noir Detective Groove',
    artist: 'Ombre & Mystère',
    soundType: 'noir',
    keywords: 'noir mystere sombre jazz nuit ambiance musique',
  },
  {
    id: 'builtin_synth',
    sourceKind: 'builtin',
    title: 'Retro Synthwave Horizon',
    artist: 'MultiScroll Audio Lab',
    soundType: 'synth',
    keywords: 'synthwave retro electro 80s musique vibe',
  },
  {
    id: 'builtin_ambient',
    sourceKind: 'builtin',
    title: 'Solar Horizon Ambient',
    artist: 'Aurora Waves',
    soundType: 'ambient',
    keywords: 'ambient relax meditation zen soleil nature doux musique',
  },
  {
    id: 'builtin_trap',
    sourceKind: 'builtin',
    title: 'Trap 808 Bassline',
    artist: 'MultiScroll Urban Lab',
    soundType: 'trap',
    keywords: 'trap 808 rap hiphop bass beat urban musique',
  },
  {
    id: 'builtin_afrobeat',
    sourceKind: 'builtin',
    title: 'Afrobeat Soleil Groove',
    artist: 'Lagos Rhythm',
    soundType: 'afrobeat',
    keywords: 'afrobeat afro groove dance soleil kalimba logdrum musique',
  },
  {
    id: 'builtin_phonk',
    sourceKind: 'builtin',
    title: 'Drift Phonk Midnight',
    artist: 'Night Drift 99',
    soundType: 'phonk',
    keywords: 'phonk drift cowbell voiture course bass boost musique',
  },
  {
    id: 'builtin_electro',
    sourceKind: 'builtin',
    title: 'Electro House Pulse 126 BPM',
    artist: 'Club Horizon',
    soundType: 'electro',
    keywords: 'electro house club edm party dance musique',
  },
  {
    id: 'builtin_jazz',
    sourceKind: 'builtin',
    title: 'Velvet Jazz Club',
    artist: 'Quartet Minuit',
    soundType: 'jazz',
    keywords: 'jazz rhodes piano lounge chill cafe musique',
  },
  {
    id: 'builtin_orchestral',
    sourceKind: 'builtin',
    title: 'Odyssée Orchestrale',
    artist: 'Philharmonie Horizon',
    soundType: 'orchestral',
    keywords: 'orchestral cinema strings epique film symphony musique',
  },
];

interface SoundPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetItem: MediaItem | null;
  draftTitle?: string;
  currentDraftAudio?: AppliedAudioMeta | null;
  allItems: MediaItem[];
  currentLang?: SupportedLang;
  onApplyAudio?: (itemId: string, audioMeta: AppliedAudioMeta) => void;
  onSelectDraftAudio?: (audioMeta: AppliedAudioMeta) => void;
}

export const SoundPickerModal: React.FC<SoundPickerModalProps> = ({
  isOpen,
  onClose,
  targetItem,
  draftTitle,
  currentDraftAudio,
  allItems,
  currentLang = 'fr',
  onApplyAudio,
  onSelectDraftAudio,
}) => {
  useModalSound(isOpen);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sourceTab, setSourceTab] = useState<SoundSourceFilter>('all');
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [appliedId, setAppliedId] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string>('');
  const [customTracks, setCustomTracks] = useState<SoundCatalogEntry[]>([]);

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopPreview = () => {
    sound.stopCurrentTrack();
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.src = '';
    }
    if (previewVideoRef.current) {
      previewVideoRef.current.pause();
      previewVideoRef.current.src = '';
    }
    setPreviewId(null);
  };

  useEffect(() => {
    if (!isOpen) {
      stopPreview();
      setAppliedId(null);
      setUploadError('');
    }
    return () => {
      stopPreview();
    };
  }, [isOpen]);

  // Strictly extract sounds ONLY from Videos, GIFs, and Music posts (exclude games, AR filters, PowerPoints, text posts, lives)
  const catalogEntries: SoundCatalogEntry[] = useMemo(() => {
    const entries: SoundCatalogEntry[] = [...customTracks];
    const seenKeys = new Set<string>();

    for (const feedItem of allItems) {
      if (!feedItem) continue;

      // Hard exclusion: NEVER include game audio, AR filter audio, PowerPoint, text post, or live stream items
      const isExcludedOther =
        feedItem.type === 'playable_game' ||
        feedItem.category === 'games' ||
        Boolean(feedItem.customGameConfig) ||
        Boolean(feedItem.gameType) ||
        Boolean(feedItem.customFilterConfig) ||
        Boolean(feedItem.filterApplied) ||
        feedItem.id.startsWith('filt_') ||
        feedItem.type === 'presentation' ||
        feedItem.category === 'powerpoint' ||
        feedItem.type === 'text_post' ||
        Boolean(feedItem.isLive);

      if (isExcludedOther) continue;

      const isGif =
        feedItem.type === 'gif' ||
        feedItem.category === 'gifs' ||
        /\.gif(\?.*)?$/i.test(feedItem.mediaUrl || '');
      const isVideo =
        !isGif &&
        (feedItem.type === 'video' || feedItem.category === 'films') &&
        Boolean(feedItem.mediaUrl) &&
        !/\.(jpg|jpeg|png|webp|bmp|svg)(\?.*)?$/i.test(feedItem.mediaUrl);
      const isPureMusic =
        feedItem.type === 'audio_track' ||
        feedItem.category === 'music';

      if (!isGif && !isVideo && !isPureMusic) continue;

      if (isPureMusic) {
        const key = `music_${feedItem.audioUrl || ''}_${feedItem.title}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          entries.push({
            id: `feed_music_${feedItem.id}`,
            sourceKind: 'music',
            title: feedItem.audio?.title || feedItem.title,
            artist: feedItem.audio?.artist || feedItem.author?.name || translate(currentLang, 'soundBadgeMusic'),
            soundType: feedItem.audio?.soundType === 'chiptune' ? 'synth' : (feedItem.audio?.soundType || 'disco'),
            audioUrl: feedItem.audioUrl,
            thumbnailUrl: feedItem.posterUrl || feedItem.mediaUrl,
            keywords: `${feedItem.title} ${feedItem.audio?.title || ''} ${feedItem.author?.name || ''} ${(feedItem.tags || []).join(' ')} musique audio`,
          });
        }
      }

      if (isVideo) {
        const key = `vid_${feedItem.mediaUrl}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          entries.push({
            id: `feed_video_${feedItem.id}`,
            sourceKind: 'video',
            title: translateVars(currentLang, 'soundVideoTitlePrefix', { title: feedItem.title }),
            artist: feedItem.author?.name || translate(currentLang, 'soundVideoDefaultArtist'),
            soundType: feedItem.audio?.soundType === 'chiptune' ? 'cinematic' : (feedItem.audio?.soundType || 'cinematic'),
            audioUrl: feedItem.mediaUrl,
            thumbnailUrl: feedItem.posterUrl,
            keywords: `${feedItem.title} ${feedItem.author?.name || ''} ${(feedItem.tags || []).join(' ')} video film son`,
          });
        }
      }

      if (isGif) {
        const key = `gif_${feedItem.id}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          entries.push({
            id: `feed_gif_${feedItem.id}`,
            sourceKind: 'gif',
            title: translateVars(currentLang, 'soundGifTitlePrefix', { title: feedItem.title }),
            artist: feedItem.author?.name || translate(currentLang, 'soundGifDefaultArtist'),
            soundType: feedItem.audio?.soundType === 'chiptune' ? 'synth' : (feedItem.audio?.soundType || 'synth'),
            audioUrl: feedItem.audioUrl,
            thumbnailUrl: feedItem.mediaUrl,
            keywords: `${feedItem.title} ${feedItem.author?.name || ''} ${(feedItem.tags || []).join(' ')} gif animation son`,
          });
        }
      }
    }

    return [...entries, ...BUILTIN_MUSIC_TRACKS];
  }, [allItems, customTracks, currentLang]);

  const soundSearchModeration = useMemo(
    () => moderateContent(searchQuery.trim(), 'search'),
    [searchQuery]
  );
  const isSoundSearchBlocked = !soundSearchModeration.allowed;

  const filteredEntries = useMemo(() => {
    if (isSoundSearchBlocked) return [];
    const q = searchQuery.trim().toLowerCase();
    return catalogEntries.filter((entry) => {
      if (sourceTab === 'music' && entry.sourceKind !== 'music' && entry.sourceKind !== 'builtin') {
        return false;
      }
      if (sourceTab === 'video' && entry.sourceKind !== 'video') {
        return false;
      }
      if (sourceTab === 'gif' && entry.sourceKind !== 'gif') {
        return false;
      }
      if (!q) return true;
      const hay = `${entry.title} ${entry.artist} ${entry.soundType} ${entry.sourceKind} ${entry.keywords}`.toLowerCase();
      return hay.includes(q);
    });
  }, [catalogEntries, searchQuery, sourceTab, isSoundSearchBlocked]);

  if (!isOpen || (!targetItem && !onSelectDraftAudio)) return null;

  const isVideoFileUrl = (url?: string) =>
    Boolean(url && /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(url));

  const handleTogglePreview = (entry: SoundCatalogEntry) => {
    if (previewId === entry.id) {
      stopPreview();
      return;
    }
    stopPreview();
    sound.setMuted(false);
    sound.resumeContext();
    setPreviewId(entry.id);

    if (entry.audioUrl) {
      if (isVideoFileUrl(entry.audioUrl) && previewVideoRef.current) {
        previewVideoRef.current.src = entry.audioUrl;
        previewVideoRef.current.muted = false;
        previewVideoRef.current.volume = 1.0;
        previewVideoRef.current.play().catch(() => {
          sound.playTrack(entry.soundType);
        });
      } else if (previewAudioRef.current) {
        previewAudioRef.current.src = entry.audioUrl;
        previewAudioRef.current.muted = false;
        previewAudioRef.current.volume = 1.0;
        previewAudioRef.current.play().catch(() => {
          sound.playTrack(entry.soundType);
        });
      }
    } else {
      sound.playTrack(entry.soundType);
    }
  };

  const handleApplyEntry = (entry: SoundCatalogEntry) => {
    stopPreview();
    sound.setMuted(false);
    sound.resumeContext();
    sound.playUiSound('confirm');

    const sourceTag =
      entry.sourceKind === 'video'
        ? translate(currentLang, 'soundSourceTagVideo')
        : entry.sourceKind === 'gif'
        ? translate(currentLang, 'soundSourceTagGif')
        : entry.artist;

    const payload: AppliedAudioMeta = {
      audioUrl: entry.audioUrl,
      audio: {
        id: `applied_${Date.now()}`,
        title: entry.title,
        artist: sourceTag,
        soundType: entry.soundType,
      },
    };

    if (targetItem && onApplyAudio) {
      onApplyAudio(targetItem.id, payload);
    } else if (onSelectDraftAudio) {
      onSelectDraftAudio(payload);
    }

    setAppliedId(entry.id);
    setTimeout(() => {
      onClose();
    }, 350);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');

    const isImageOrDoc = /\.(jpg|jpeg|png|webp|gif|bmp|svg|pdf|pptx?)$/i.test(file.name) || file.type.startsWith('image/');
    const isAudioOrVideo =
      !isImageOrDoc &&
      (file.type.startsWith('audio/') ||
        file.type.startsWith('video/') ||
        /\.(mp3|wav|m4a|ogg|flac|aac|mp4|webm|mov)$/i.test(file.name));

    if (!isAudioOrVideo) {
      setUploadError(translate(currentLang, 'soundErrFileType'));
      e.target.value = '';
      return;
    }
    if (file.size > 35 * 1024 * 1024) {
      setUploadError(translate(currentLang, 'soundErrFileSize'));
      e.target.value = '';
      return;
    }

    setIsUploading(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const dataUrl = String(reader.result || '');
        let finalUrl = dataUrl;
        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: dataUrl, filename: file.name }),
        });
        if (res.ok) {
          const json = await res.json();
          if (json?.url) finalUrl = json.url;
        } else {
          const errJson = await res.json().catch(() => ({}));
          if (errJson?.error) {
            setUploadError(errJson.error);
            setIsUploading(false);
            return;
          }
        }
        const newEntry: SoundCatalogEntry = {
          id: `custom_snd_${Date.now()}`,
          sourceKind: file.type.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(file.name) ? 'video' : 'music',
          title: file.name.replace(/\.[^.]+$/, ''),
          artist: translate(currentLang, 'soundPersonalImportArtist'),
          soundType: 'synth',
          audioUrl: finalUrl,
          keywords: `${file.name} import audio video musique`,
        };
        setCustomTracks((prev) => [newEntry, ...prev]);
        setSourceTab('all');
        sound.playSFX('coin');
      } catch {
        setUploadError(translate(currentLang, 'soundErrUploadFail'));
      } finally {
        setIsUploading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const badgeLabel = (kind: SoundCatalogEntry['sourceKind']) => {
    if (kind === 'video') return { text: translate(currentLang, 'soundBadgeVideo'), cls: 'bg-sky-500/20 text-sky-300 border-sky-400/40' };
    if (kind === 'gif') return { text: translate(currentLang, 'soundBadgeGif'), cls: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-400/40' };
    if (kind === 'music') return { text: translate(currentLang, 'soundBadgeMusic'), cls: 'bg-orange-500/20 text-orange-300 border-orange-400/40' };
    return { text: translate(currentLang, 'soundBadgeMusic'), cls: 'bg-amber-500/20 text-amber-300 border-amber-400/40' };
  };

  const targetTitleLabel = targetItem?.title || draftTitle || translate(currentLang, 'soundNewCreationLabel');
  const activeAudioTitle = targetItem?.audio?.title || currentDraftAudio?.audio?.title;
  const activeAudioType = targetItem?.audio?.soundType || currentDraftAudio?.audio?.soundType;

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/95 backdrop-blur-md flex flex-col p-0 select-none animate-fadeIn overflow-hidden"
      onClick={() => {
        stopPreview();
        onClose();
      }}
    >
      <audio ref={previewAudioRef} loop playsInline className="hidden" />
      <video ref={previewVideoRef} loop playsInline className="hidden" />

      <div
        className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-950 border-0 rounded-none flex flex-col overflow-hidden text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 bg-gradient-to-r from-orange-500/20 via-neutral-950 to-neutral-950 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-black flex items-center justify-center shadow-lg shadow-orange-500/25 shrink-0">
              <Music2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-white truncate">
                {translate(currentLang, 'soundPickerHeader')}
              </h2>
              <p className="text-[11px] text-orange-300 truncate">
                {translate(currentLang, 'soundPickerForLabel')} <span className="font-bold text-white">{targetTitleLabel}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopPreview();
              onClose();
            }}
            aria-label={translate(currentLang, 'closeBtn')}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search Bar + Filter Tabs */}
        <div className="p-3.5 sm:px-5 border-b border-white/10 bg-neutral-900/70 space-y-3 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-orange-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={translate(currentLang, 'soundSearchPlaceholder')}
              className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-black/70 border border-white/15 focus:border-orange-500 outline-none text-xs sm:text-sm text-white placeholder:text-slate-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: translate(currentLang, 'soundTabAll'), icon: Volume2 },
                { id: 'music', label: translate(currentLang, 'soundTabMusic'), icon: Music2 },
                { id: 'video', label: translate(currentLang, 'soundTabVideos'), icon: Video },
                { id: 'gif', label: translate(currentLang, 'soundTabGifs'), icon: Sparkles },
                { id: 'upload', label: translate(currentLang, 'soundTabUpload'), icon: Upload },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = sourceTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (sourceTab !== tab.id) {
                      sound.playUiSound('tab');
                    }
                    setSourceTab(tab.id);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer ${
                    active
                      ? 'bg-orange-500 text-black shadow-md shadow-orange-500/20'
                      : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white border border-white/10'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="p-3.5 sm:p-5 overflow-y-auto space-y-2.5 flex-1 no-scrollbar">
          {activeAudioTitle && (
            <div className="p-2.5 rounded-2xl bg-orange-500/10 border border-orange-500/30 flex items-center justify-between gap-2 text-xs">
              <span className="text-orange-200 truncate">
                {translate(currentLang, 'soundSelectedLabel')} <strong className="text-white">{activeAudioTitle}</strong>
              </span>
              {activeAudioType && (
                <span className="text-[10px] font-mono text-orange-300 shrink-0 uppercase">
                  {activeAudioType}
                </span>
              )}
            </div>
          )}

          {isSoundSearchBlocked ? (
            <div className="p-4 rounded-2xl bg-rose-500/15 border border-rose-500/45 text-rose-200 text-xs flex items-center gap-2.5">
              <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
              <div className="text-left">
                <div className="font-extrabold text-rose-300">{translate(currentLang, 'soundBlockedTitle')}</div>
                <p className="text-[11px] mt-0.5">{soundSearchModeration.reason}</p>
              </div>
            </div>
          ) : sourceTab === 'upload' ? (
            <div className="py-6 space-y-3 text-center">
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,video/*,.mp3,.wav,.m4a,.ogg,.mp4,.webm"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-8 px-4 rounded-2xl border-2 border-dashed border-orange-500/45 bg-neutral-900/70 hover:bg-neutral-900 hover:border-orange-400 transition-all flex flex-col items-center justify-center gap-2 cursor-pointer"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="w-7 h-7 text-orange-400 animate-spin" />
                    <span className="text-xs font-bold text-orange-200">{translate(currentLang, 'soundUploadingLabel')}</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-7 h-7 text-orange-400" />
                    <span className="text-sm font-extrabold text-white">
                      {translate(currentLang, 'soundUploadPrompt')}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {translate(currentLang, 'soundUploadFormats')}
                    </span>
                  </>
                )}
              </button>
              {uploadError && (
                <div className="text-xs text-rose-400 font-semibold">{uploadError}</div>
              )}
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-bold text-slate-300">
                {translateVars(currentLang, 'soundNoneFoundTitle', { q: searchQuery })}
              </p>
              <p className="text-xs text-slate-500">
                {translate(currentLang, 'soundNoneFoundHint')}
              </p>
            </div>
          ) : (
            filteredEntries.map((entry) => {
              const badge = badgeLabel(entry.sourceKind);
              const isPlayingPreview = previewId === entry.id;
              const isJustApplied = appliedId === entry.id;

              return (
                <div
                  key={entry.id}
                  className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-2.5 ${
                    isJustApplied
                      ? 'bg-emerald-500/15 border-emerald-400/50'
                      : isPlayingPreview
                      ? 'bg-orange-500/15 border-orange-400/50'
                      : 'bg-neutral-900/85 border-white/10 hover:border-orange-500/35'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => handleTogglePreview(entry)}
                      aria-label={
                        isPlayingPreview
                          ? translate(currentLang, 'soundStopAria')
                          : translate(currentLang, 'soundPlayAria')
                      }
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                        isPlayingPreview
                          ? 'bg-orange-500 text-black shadow-md shadow-orange-500/25'
                          : 'bg-white/10 hover:bg-white/20 text-white'
                      }`}
                    >
                      {isPlayingPreview ? (
                        <Square className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold border shrink-0 ${badge.cls}`}>
                          {badge.text}
                        </span>
                        <span className="text-xs sm:text-sm font-bold text-white truncate">
                          {entry.title}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {entry.artist} · <span className="font-mono text-orange-300/80 uppercase">{entry.soundType}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleApplyEntry(entry)}
                    className={`px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer active:scale-95 ${
                      isJustApplied
                        ? 'bg-emerald-500 text-black'
                        : 'bg-gradient-to-r from-orange-500 to-amber-500 hover:opacity-95 text-black shadow-md shadow-orange-500/20'
                    }`}
                  >
                    {isJustApplied ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>{translate(currentLang, 'soundAppliedBtn')}</span>
                      </>
                    ) : (
                      <>
                        <Music2 className="w-3.5 h-3.5" />
                        <span>{translate(currentLang, 'soundApplyBtn')}</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
