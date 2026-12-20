import React, { useEffect, useState } from 'react';
import {
  X,
  Gamepad2,
  Video,
  Film,
  Camera,
  Sparkles,
  Music,
  Presentation,
  Bot,
  ChevronRight,
  FileText,
  Radio,
  Crown,
  AppWindow,
  Lock,
} from 'lucide-react';
import { sound } from '../utils/audioEngine';
import { UserAccount, storage } from '../utils/storage';
import { SupportedLang, translate, translateVars } from '../utils/i18n';
import { UserSubscriptionState, SUBSCRIPTION_PLANS, getQuotaStats } from '../utils/subscriptionEngine';

export type CreationHubOption =
  | 'game'
  | 'app'
  | 'filter3d'
  | 'filter'
  | 'video'
  | 'film'
  | 'photo'
  | 'music'
  | 'powerpoint'
  | 'post'
  | 'gif'
  | 'live';

interface CreationHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectOption: (option: CreationHubOption) => void;
  currentLang?: SupportedLang;
  currentUser?: UserAccount;
  isGuest?: boolean;
  subscriptionState?: UserSubscriptionState;
  onOpenSubscriptions?: () => void;
}

export const LIVE_QUALIFICATION_FOLLOWERS = 10000;

export const CreationHubModal: React.FC<CreationHubModalProps> = ({
  isOpen,
  onClose,
  onSelectOption,
  currentLang = 'fr',
  currentUser,
  isGuest = false,
  subscriptionState,
  onOpenSubscriptions,
}) => {
  const account = currentUser || storage.getUserAccount();
  const username = account?.username || 'creator';
  const [followers, setFollowers] = useState<number>(() =>
    storage.getFollowerCount(username, account?.followersCount || 0)
  );

  useEffect(() => {
    setFollowers(storage.getFollowerCount(username, account?.followersCount || 0));
    const handleSync = () => {
      setFollowers(storage.getFollowerCount(username, account?.followersCount || 0));
    };
    window.addEventListener('multiscroll_followers_updated', handleSync);
    return () => window.removeEventListener('multiscroll_followers_updated', handleSync);
  }, [username, account?.followersCount, isOpen]);

  if (!isOpen) return null;

  const isEffectiveGuest = isGuest || !account?.isLoggedIn || account?.provider === 'guest';
  const isLiveUnlocked = !isEffectiveGuest && followers >= LIVE_QUALIFICATION_FOLLOWERS;
  const liveProgressPct = Math.min(100, Math.round((followers / LIVE_QUALIFICATION_FOLLOWERS) * 100));

  const gameQuota = subscriptionState ? getQuotaStats(subscriptionState, 'game') : null;
  const appQuota = subscriptionState ? getQuotaStats(subscriptionState, 'app') : null;
  const filterQuota = subscriptionState ? getQuotaStats(subscriptionState, 'filter') : null;
  const postQuota = subscriptionState ? getQuotaStats(subscriptionState, 'post') : null;
  const remLabel = translate(currentLang, 'remainingShort');

  const creationOptions = [
    {
      id: 'game' as const,
      title: translate(currentLang, 'optionGameTitle'),
      tag: 'Midjourney · Claude · ChatGPT · Grok · Copilot · Perplexity',
      icon: Gamepad2,
      gradient: 'from-cyan-500 to-blue-600',
      borderHover: 'hover:border-cyan-400',
      badge: translate(currentLang, 'aiSyndicate6'),
    },
    {
      id: 'app' as const,
      title: translate(currentLang, 'optionAppTitle'),
      tag: 'DeepSeek · Claude · ChatGPT · Grok · Copilot · Perplexity',
      icon: AppWindow,
      gradient: 'from-teal-500 via-cyan-500 to-sky-600',
      borderHover: 'hover:border-cyan-400',
      badge: translate(currentLang, 'appLabel'),
    },
    {
      id: 'filter' as const,
      title: translate(currentLang, 'optionFilterTitle'),
      tag: `Canva · ${translate(currentLang, 'liveCameraLabel')} · 2D AR & 3D WebGL`,
      icon: Sparkles,
      gradient: 'from-fuchsia-500 via-pink-500 to-rose-500',
      borderHover: 'hover:border-pink-400',
      badge: `2D & 3D · ${translate(currentLang, 'filterLiveBadge')}`,
    },
    {
      id: 'gif' as const,
      title: translate(currentLang, 'optionGifTitle'),
      tag: translate(currentLang, 'gifLoopBadge'),
      icon: Sparkles,
      gradient: 'from-cyan-400 via-blue-500 to-indigo-600',
      borderHover: 'hover:border-cyan-400',
      badge: '60 FPS',
    },
    {
      id: 'post' as const,
      title: translate(currentLang, 'optionPostTitle'),
      tag: translate(currentLang, 'textPostTitle'),
      icon: FileText,
      gradient: 'from-emerald-500 to-teal-600',
      borderHover: 'hover:border-emerald-400',
      badge: translate(currentLang, 'tabPost'),
    },
    {
      id: 'powerpoint' as const,
      title: translate(currentLang, 'optionPptTitle'),
      tag: '.pptx · .ppt · .pdf',
      icon: Presentation,
      gradient: 'from-amber-500 via-orange-500 to-red-600',
      borderHover: 'hover:border-orange-400',
      badge: translate(currentLang, 'tabPowerPoint'),
    },
    {
      id: 'music' as const,
      title: translate(currentLang, 'optionMusicTitle'),
      tag: 'MP3 · WAV · 33 RPM',
      icon: Music,
      gradient: 'from-purple-500 via-violet-500 to-indigo-600',
      borderHover: 'hover:border-purple-400',
      badge: translate(currentLang, 'tabMusic'),
    },
    {
      id: 'video' as const,
      title: translate(currentLang, 'optionVideoTitle'),
      tag: 'MP4 · WebM · HD',
      icon: Video,
      gradient: 'from-indigo-500 to-purple-600',
      borderHover: 'hover:border-indigo-400',
      badge: translate(currentLang, 'tabVideo'),
    },
    {
      id: 'film' as const,
      title: translate(currentLang, 'optionFilmTitle'),
      tag: 'Panavision 2.39:1',
      icon: Film,
      gradient: 'from-amber-500 to-yellow-600',
      borderHover: 'hover:border-amber-400',
      badge: translate(currentLang, 'tabFilms'),
    },
    {
      id: 'photo' as const,
      title: translate(currentLang, 'optionPhotoTitle'),
      tag: '35mm · HD',
      icon: Camera,
      gradient: 'from-rose-500 to-red-600',
      borderHover: 'hover:border-rose-400',
      badge: translate(currentLang, 'tabImages'),
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none overflow-hidden animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="w-full h-[100dvh] max-w-none max-h-none aero-window rounded-none border-0 p-5 sm:p-8 overflow-y-auto flex flex-col text-left relative"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="aero-glare" />

        <div className="flex items-center justify-between pb-4 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            <img
              src="/logo.png"
              alt="MultiScroll"
              className="w-8 h-8 object-contain rounded-xl shadow-md border border-orange-500/30 multiscroll-logo-adaptive p-0.5"
            />
            <div>
              <h3 className="text-lg font-bold text-white font-display">
                {translate(currentLang, 'createHubTitle')}
              </h3>
              <p className="text-xs text-neutral-300 mt-0.5">
                {translate(currentLang, 'createHubSubtitle')}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label={translate(currentLang, 'close')}
            className="w-9 h-9 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-orange-500/20 hover:text-orange-300 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Dedicated Featured 'Passer en direct' Action for Qualified Creators */}
        <button
          type="button"
          onClick={() => {
            sound.playUiSound('modalOpen');
            onSelectOption('live');
          }}
          className={`mt-3 p-3.5 rounded-2xl border transition-all flex items-center gap-3.5 text-left group active:scale-[0.98] cursor-pointer shrink-0 ${
            isLiveUnlocked
              ? 'bg-gradient-to-r from-rose-600/25 via-pink-600/15 to-orange-500/20 border-rose-400/60 hover:border-rose-300 shadow-lg shadow-rose-950/40'
              : 'bg-neutral-900/90 hover:bg-neutral-900 border-rose-500/25 hover:border-rose-400/50'
          }`}
        >
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-rose-600 via-pink-600 to-orange-500 text-white flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform shrink-0 relative">
            <Radio className="w-5 h-5 stroke-[2.3]" />
            {isLiveUnlocked ? (
              <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-rose-400 border-2 border-neutral-950 animate-pulse" />
            ) : (
              <span className="absolute -bottom-1 -right-1 w-4.5 h-4.5 rounded-full bg-neutral-950 border border-white/25 flex items-center justify-center">
                <Lock className="w-2.5 h-2.5 text-rose-300" />
              </span>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs sm:text-sm font-extrabold text-white group-hover:text-rose-200 transition-colors truncate flex items-center gap-1.5">
                <span>{translate(currentLang, 'optionGoLiveTitle')}</span>
                {isLiveUnlocked && (
                  <span className="px-1.5 py-0.5 rounded-md bg-rose-500 text-white text-[9px] font-black uppercase tracking-wider">
                    LIVE
                  </span>
                )}
              </h4>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 border ${
                  isLiveUnlocked
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                    : 'bg-rose-500/15 border-rose-400/35 text-rose-200 tabular-nums'
                }`}
              >
                {isLiveUnlocked
                  ? translate(currentLang, 'goLiveQualifiedBadge')
                  : translateVars(currentLang, 'goLiveLockedProgress', {
                      count: followers.toLocaleString(currentLang),
                    })}
              </span>
            </div>
            <div className="text-[11px] text-rose-200/85 font-medium mt-0.5 truncate">
              {translate(currentLang, 'goLiveSubtitle')}
            </div>
            {!isLiveUnlocked && (
              <div className="mt-1.5 w-full h-1.5 rounded-full bg-black/60 border border-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-rose-500 to-orange-400 transition-all"
                  style={{ width: `${liveProgressPct}%` }}
                />
              </div>
            )}
          </div>

          <ChevronRight className="w-5 h-5 text-rose-300/80 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
        </button>

        {subscriptionState && gameQuota && appQuota && filterQuota && postQuota && (
          <div className="mt-2.5 p-2.5 rounded-2xl bg-neutral-900/90 border border-orange-500/25 flex items-center justify-between gap-2 text-[11px] flex-wrap shrink-0">
            <div className="flex items-center gap-3 text-slate-300 tabular-nums flex-wrap">
              <span className="font-bold text-orange-300">
                {SUBSCRIPTION_PLANS[subscriptionState.plan].badgeLabel}
              </span>
              <span>
                {translate(currentLang, 'tabApps')}: {appQuota.used}/{appQuota.limit} ({appQuota.remaining} {remLabel})
              </span>
              <span>
                {translate(currentLang, 'tabGames')}: {gameQuota.used}/{gameQuota.limit} ({gameQuota.remaining} {remLabel})
              </span>
              <span>
                {translate(currentLang, 'tabFilter')}: {filterQuota.used}/{filterQuota.limit} ({filterQuota.remaining} {remLabel})
              </span>
              <span>
                {translate(currentLang, 'tabPost')}: {postQuota.used}/{postQuota.limit} ({postQuota.remaining} {remLabel})
              </span>
            </div>
            {onOpenSubscriptions && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSubscriptions();
                }}
                className="px-2.5 py-1 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 border border-orange-400/40 text-orange-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Crown className="w-3 h-3 text-amber-400" />
                <span>{translate(currentLang, 'quotasAndPlans')}</span>
              </button>
            )}
          </div>
        )}

        <div className="mt-2.5 flex-1 overflow-y-auto space-y-2.5 no-scrollbar py-1">
          {creationOptions.map((opt) => (
            <button
              key={opt.id}
              onClick={() => {
                sound.playUiSound('modalOpen');
                onSelectOption(opt.id);
              }}
              className={`w-full p-3 rounded-2xl bg-neutral-900/80 hover:bg-neutral-900 border border-white/10 ${opt.borderHover} transition-all flex items-center gap-3.5 text-left group active:scale-[0.98] cursor-pointer`}
            >
              <div
                className={`w-11 h-11 rounded-2xl bg-gradient-to-tr ${opt.gradient} text-white flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform shrink-0`}
              >
                <opt.icon className="w-5 h-5 stroke-[2.2]" />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs sm:text-sm font-bold text-white group-hover:text-orange-300 transition-colors truncate">
                    {opt.title}
                  </h4>
                  <span className="text-[11px] text-neutral-400 font-medium whitespace-nowrap shrink-0">
                    {opt.badge}
                  </span>
                </div>
                <div className="text-[11px] text-orange-400/90 font-medium mt-0.5 truncate">
                  {opt.tag}
                </div>
              </div>

              <ChevronRight className="w-5 h-5 text-neutral-500 group-hover:text-orange-300 group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>
          ))}
        </div>

        <div className="mt-2.5 pt-2 border-t border-white/10 flex items-center justify-between text-[11px] text-neutral-400 shrink-0">
          <div className="flex items-center gap-1.5 truncate">
            <Bot className="w-3.5 h-3.5 text-orange-400 shrink-0" />
            <span className="truncate">
              {translate(currentLang, 'sixAIsActiveBadge')} · Midjourney, DeepSeek, Canva, Claude, ChatGPT, Grok, Copilot, Perplexity
            </span>
          </div>
          <span className="font-semibold text-white shrink-0">
            Multi<span className="text-orange-400">Scroll</span>
          </span>
        </div>
      </div>
    </div>
  );
};
