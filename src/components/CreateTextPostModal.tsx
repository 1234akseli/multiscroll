import React, { useState } from 'react';
import {
  X,
  Send,
  Sparkles,
  Globe,
  Lock,
  Users,
  Star,
  Palette,
  FileText,
  Check,
  Music2
} from 'lucide-react';
import { MediaItem } from '../types/feed';
import { UserAccount } from '../utils/storage';
import { sound } from '../utils/audioEngine';
import { SupportedLang, translate } from '../utils/i18n';
import { sanitizeAvatar } from '../utils/avatars';
import { AppliedAudioMeta } from './SoundPickerModal';
import { resolvePostTitle } from '../utils/postDefaults';
import { sanitizeInappropriateWords } from '../utils/accountValidation';
import { PublishInteractionToggles } from './PublishInteractionToggles';

interface CreateTextPostModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPublishPost: (post: MediaItem) => Promise<boolean> | boolean | void;
  currentUser?: UserAccount;
  currentLang?: SupportedLang;
  isGuest?: boolean;
  onRequireAuth?: () => void;
  onOpenDraftSoundPicker?: (
    draftTitle: string,
    currentAudio: AppliedAudioMeta | null,
    onSelect: (audio: AppliedAudioMeta) => void
  ) => void;
  replySeed?: MediaItem | null;
}

interface GradientOption {
  id: string;
  nameKey: string;
  bgGradient: string;
  borderClass: string;
  textColor: string;
  accentBadge: string;
}

const GRADIENT_PRESETS: GradientOption[] = [
  {
    id: 'cyber',
    nameKey: 'gradCyber',
    bgGradient: 'bg-gradient-to-br from-cyan-950 via-slate-900 to-indigo-950',
    borderClass: 'border-cyan-500/40',
    textColor: 'text-cyan-200',
    accentBadge: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
  },
  {
    id: 'sunset',
    nameKey: 'gradSunset',
    bgGradient: 'bg-gradient-to-br from-amber-950 via-orange-950 to-rose-950',
    borderClass: 'border-amber-500/40',
    textColor: 'text-amber-100',
    accentBadge: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  },
  {
    id: 'emerald',
    nameKey: 'gradEmerald',
    bgGradient: 'bg-gradient-to-br from-emerald-950 via-teal-950 to-slate-950',
    borderClass: 'border-emerald-500/40',
    textColor: 'text-emerald-200',
    accentBadge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  },
  {
    id: 'violet',
    nameKey: 'gradViolet',
    bgGradient: 'bg-gradient-to-br from-purple-950 via-slate-900 to-fuchsia-950',
    borderClass: 'border-purple-500/40',
    textColor: 'text-purple-100',
    accentBadge: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
  },
  {
    id: 'crimson',
    nameKey: 'gradCrimson',
    bgGradient: 'bg-gradient-to-br from-red-950 via-rose-950 to-slate-950',
    borderClass: 'border-rose-500/40',
    textColor: 'text-rose-100',
    accentBadge: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
  },
  {
    id: 'minimal',
    nameKey: 'gradMinimal',
    bgGradient: 'bg-gradient-to-br from-neutral-900 via-neutral-950 to-black',
    borderClass: 'border-white/20',
    textColor: 'text-neutral-100',
    accentBadge: 'bg-white/10 text-white border-white/20',
  },
];

export const CreateTextPostModal: React.FC<CreateTextPostModalProps> = ({
  isOpen,
  onClose,
  onPublishPost,
  currentUser,
  currentLang = 'fr',
  isGuest = false,
  onRequireAuth,
  onOpenDraftSoundPicker,
  replySeed = null,
}) => {
  const [content, setContent] = useState<string>('');
  const [title, setTitle] = useState<string>('');
  const [tagsInput, setTagsInput] = useState<string>('');
  const [selectedGradient, setSelectedGradient] = useState<GradientOption>(GRADIENT_PRESETS[0]);
  const [visibility, setVisibility] = useState<'public' | 'private' | 'friends' | 'subscribers'>('public');
  const [allowComments, setAllowComments] = useState<boolean>(true);
  const [selectedAudio, setSelectedAudio] = useState<AppliedAudioMeta | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  React.useEffect(() => {
    if (!isOpen) {
      setSelectedAudio(null);
      setTitle('');
      setContent('');
      setTagsInput('');
      setAllowComments(true);
      setErrorMessage(null);
    } else if (replySeed) {
      const cleanAuthor = String(replySeed.author?.username || '').replace(/^@+/, '');
      setTitle(`Remix · ${replySeed.title}`.slice(0, 80));
      setTagsInput(cleanAuthor ? `Remix, ${cleanAuthor}` : 'Remix');
    }
  }, [isOpen, replySeed]);

  if (!isOpen) return null;

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest || !currentUser?.isLoggedIn || currentUser?.provider === 'guest') {
      onRequireAuth?.();
      return;
    }
    const cleanContent = content.trim();
    if (!cleanContent) return;

    const titleSan = sanitizeInappropriateWords(title);
    const bodySan = sanitizeInappropriateWords(cleanContent);
    const tagsSan = sanitizeInappropriateWords(tagsInput);
    if (titleSan.blockedDangerous || bodySan.blockedDangerous || tagsSan.blockedDangerous) {
      setErrorMessage(
        titleSan.reason || bodySan.reason || tagsSan.reason || translate(currentLang, 'errDangerousContentBlocked')
      );
      sound.playSFX('laser');
      return;
    }
    setErrorMessage(null);

    sound.playSFX('levelup');

    const cleanTitle = resolvePostTitle(titleSan.sanitized, currentLang);
    const cleanTags = tagsSan.sanitized
      .split(',')
      .map((t) => t.replace(/^#+/, '').trim())
      .filter((t) => Boolean(t && t !== '***'));

    const authorName = currentUser?.name || translate(currentLang, 'creatorLabel');
    const authorAvatar = sanitizeAvatar(currentUser?.avatar);

    const newPost: MediaItem = {
      id: `post_txt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      type: 'text_post',
      category: 'games',
      title: cleanTitle,
      caption: '',
      textContent: bodySan.sanitized,
      textGradient: selectedGradient.bgGradient,
      textVibe: selectedGradient.id,
      tags: cleanTags.length > 0 ? cleanTags : ['MultiScroll', 'Post'],
      visibility: visibility,
      allowComments,
      author: {
        name: authorName,
        username: currentUser?.username || 'creator',
        avatar: authorAvatar,
        verified: true,
        followersCount: 0,
      },
      mediaUrl: '',
      likes: 0,
      commentsCount: 0,
      bookmarksCount: 0,
      sharesCount: 0,
      userLiked: false,
      comments: [],
      createdAt: new Date().toISOString(),
      audio: selectedAudio?.audio || {
        id: 'synth_post',
        title: cleanTitle,
        artist: authorName,
        soundType: 'synth',
      },
      ...(selectedAudio?.audioUrl ? { audioUrl: selectedAudio.audioUrl } : {}),
      ...(replySeed
        ? {
            remixedFrom: {
              postId: replySeed.id,
              title: replySeed.title,
              authorUsername: replySeed.author.username,
            },
          }
        : {}),
      isUserUploaded: true,
    };

    const ok = await onPublishPost(newPost);
    if (ok !== false) {
      setContent('');
      setTitle('');
      setSelectedAudio(null);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none overflow-hidden">
      <div
        className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-900 border-0 rounded-none p-5 sm:p-8 flex flex-col overflow-y-auto text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-500 text-white flex items-center justify-center shadow-md">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white font-display">
                {translate(currentLang, 'textPostTitle')}
              </h3>
              <p className="text-xs text-slate-400">
                {translate(currentLang, 'textPostSubtitle')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onOpenDraftSoundPicker && (
              <button
                type="button"
                onClick={() => {
                  sound.playSFX('coin');
                  onOpenDraftSoundPicker(title.trim() || content.trim().slice(0, 32) || translate(currentLang, 'textPostDraftDefault'), selectedAudio, (audio) => setSelectedAudio(audio));
                }}
                title={translate(currentLang, 'soundPickerBtnTitle')}
                className="h-8 px-3 rounded-full bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-black font-extrabold text-[11px] flex items-center gap-1.5 shadow-md shadow-orange-500/20 border border-orange-300/60 cursor-pointer transition-all active:scale-95 max-w-[170px]"
              >
                <Music2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{selectedAudio?.audio?.title ? `🎵 ${selectedAudio.audio.title}` : translate(currentLang, 'soundsShortBtn')}</span>
              </button>
            )}
            <button
              onClick={onClose}
              aria-label={translate(currentLang, 'close')}
              className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form onSubmit={handlePublish} className="mt-4 space-y-4">
          {replySeed && (
            <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-200 text-xs flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="truncate">
                Remix / Réponse à <strong className="text-white">@{replySeed.author.username}</strong> · {replySeed.title}
              </span>
            </div>
          )}
          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 text-xs font-semibold">
              {errorMessage}
            </div>
          )}
          {/* Live Preview & Text Area Card */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center justify-between">
              <span>{translate(currentLang, 'textPostBodyLabel')}</span>
              <span className="text-[11px] text-slate-500">{content.length}</span>
            </label>
            <div
              className={`w-full min-h-[160px] p-4 rounded-2xl border ${selectedGradient.borderClass} ${selectedGradient.bgGradient} transition-all relative flex flex-col justify-between shadow-inner`}
            >
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={translate(currentLang, 'textPostSubtitle')}
                rows={4}
                className={`w-full bg-transparent resize-none border-none outline-none font-medium text-base sm:text-lg leading-relaxed placeholder:text-white/40 ${selectedGradient.textColor}`}
                required
              />
              <div className="flex items-center justify-between pt-2 border-t border-white/10 text-xs">
                <span className={`px-2 py-0.5 rounded-full border text-[10px] font-mono ${selectedGradient.accentBadge}`}>
                  {translate(currentLang, selectedGradient.nameKey)}
                </span>
                <span className="text-[11px] text-white/50">MultiScroll</span>
              </div>
            </div>
          </div>

          {/* Theme Gradient Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-2 flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-cyan-400" />
              <span>{translate(currentLang, 'textPostColorLabel')}</span>
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {GRADIENT_PRESETS.map((grad) => (
                <button
                  key={grad.id}
                  type="button"
                  onClick={() => {
                    sound.playSFX('laser');
                    setSelectedGradient(grad);
                  }}
                  className={`p-2 rounded-xl border flex flex-col items-center gap-1 transition-all ${
                    selectedGradient.id === grad.id
                      ? 'border-cyan-400 ring-2 ring-cyan-500/40 bg-white/10'
                      : 'border-white/10 bg-white/5 hover:bg-white/10'
                  }`}
                >
                  <div className={`w-full h-7 rounded-lg ${grad.bgGradient} border border-white/10 flex items-center justify-center`}>
                    {selectedGradient.id === grad.id && <Check className="w-3.5 h-3.5 text-white" />}
                  </div>
                  <span className="text-[10px] text-slate-300 truncate w-full text-center">
                    {translate(currentLang, grad.nameKey).split(' ')[0]}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Optional Title & Tags */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {translate(currentLang, 'textPostHeadingLabel')}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={translate(currentLang, 'textPostHeadingLabel')}
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {translate(currentLang, 'textPostTagsLabel')}
              </label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="Gaming, News, MultiScroll"
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          {/* Visibility Options */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-2">
              {translate(currentLang, 'visibilityLabel')}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => setVisibility('public')}
                className={`p-2.5 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-semibold transition-all ${
                  visibility === 'public'
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                    : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{translate(currentLang, 'visibilityPublic')}</span>
              </button>
              <button
                type="button"
                onClick={() => setVisibility('private')}
                className={`p-2.5 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-semibold transition-all ${
                  visibility === 'private'
                    ? 'bg-rose-500/20 border-rose-400 text-rose-300'
                    : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{translate(currentLang, 'visibilityPrivate')}</span>
              </button>
              <button
                type="button"
                onClick={() => setVisibility('friends')}
                className={`p-2.5 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-semibold transition-all ${
                  visibility === 'friends'
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>{translate(currentLang, 'visibilityFriendsShort')}</span>
              </button>
              <button
                type="button"
                onClick={() => setVisibility('subscribers')}
                className={`p-2.5 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-semibold transition-all ${
                  visibility === 'subscribers'
                    ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                    : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                <Star className="w-3.5 h-3.5" />
                <span>{translate(currentLang, 'visibilitySubscribersShort')}</span>
              </button>
            </div>
          </div>

          <PublishInteractionToggles
            allowComments={allowComments}
            onChangeAllowComments={setAllowComments}
            currentLang={currentLang}
          />

          {/* Submit Button */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={!content.trim()}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50 shadow-lg shadow-emerald-500/20"
            >
              <Send className="w-4 h-4" />
              <span>{translate(currentLang, 'publishPostBtn')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
