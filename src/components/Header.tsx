import React, { useState, useRef, useEffect } from 'react';
import { LayoutGroup, motion } from 'motion/react';
import {
  Volume2,
  VolumeX,
  Crown,
  User,
  Globe,
  Check,
  Bell,
  ShieldCheck,
  Compass,
  X,
  Search,
  Megaphone,
  Zap,
  TrendingUp,
  Flame,
  Snowflake,
  Skull,
  MapPin,
  RefreshCw,
  Smartphone,
} from 'lucide-react';
import { FeedTab } from '../types/feed';
import { UserAccount } from '../utils/storage';
import {
  AutoLocationLanguageInfo,
  LanguageSelectionMode,
  SupportedLang,
  SUPPORTED_LANGUAGES,
  detectBrowserLanguage,
  translate,
  translateVars,
} from '../utils/i18n';
import { sound } from '../utils/audioEngine';
import { DeviceProfile, useDeviceProfile } from '../hooks/useDeviceProfile';
import { sanitizeAvatar } from '../utils/avatars';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  currentTab: FeedTab;
  onSelectTab: (tab: FeedTab) => void;
  isMuted: boolean;
  onToggleMute: () => void;
  activeTagFilter: string | null;
  onClearTagFilter: () => void;
  activeSearchQuery?: string;
  onClearSearch?: () => void;
  currentUser?: UserAccount;
  onOpenAuth: () => void;
  currentLang: SupportedLang;
  onSelectLang: (lang: SupportedLang) => void;
  langMode?: LanguageSelectionMode;
  autoLocationInfo?: AutoLocationLanguageInfo | null;
  onEnableAutoLang?: (useGps?: boolean) => void | Promise<void>;
  onEnableDeviceLang?: () => void | Promise<void>;
  onOpenPublishVideo?: () => void;
  onOpenNotifications?: () => void;
  unreadNotificationsCount?: number;
  onOpenPrivacy?: () => void;
  onOpenExplore?: () => void;
  onOpenSubscriptions?: () => void;
  onOpenCreateAd?: () => void;
  onOpen3dFilters?: () => void;
  subscriptionBadge?: string;
  deviceProfile?: DeviceProfile;
  saveDataMode?: boolean;
  onToggleSaveData?: () => void;
  feedFilterMode?: 'foryou' | 'trending' | 'unseen';
  onSelectFeedFilterMode?: (mode: 'foryou' | 'trending' | 'unseen') => void;
  unseenCount?: number;
  seriesStreakCount?: number;
  seriesCompletedToday?: boolean;
  seriesState?: 'new' | 'active' | 'frozen' | 'dead';
  onToggleSeriesWidget?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  onSelectTab,
  isMuted,
  onToggleMute,
  activeTagFilter,
  onClearTagFilter,
  activeSearchQuery,
  onClearSearch,
  currentUser,
  onOpenAuth,
  currentLang,
  onSelectLang,
  langMode = 'auto',
  autoLocationInfo,
  onEnableAutoLang,
  onEnableDeviceLang,
  onOpenNotifications,
  unreadNotificationsCount = 0,
  onOpenPrivacy,
  onOpenExplore,
  onOpenSubscriptions,
  onOpenCreateAd,
  onOpen3dFilters,
  subscriptionBadge,
  deviceProfile,
  saveDataMode = false,
  onToggleSaveData,
  feedFilterMode = 'foryou',
  onSelectFeedFilterMode,
  unseenCount = 0,
  seriesStreakCount,
  seriesCompletedToday = false,
  seriesState = 'new',
  onToggleSeriesWidget,
}) => {
  const autoDevice = useDeviceProfile();
  const device = deviceProfile || autoDevice;
  const [isLangMenuOpen, setIsLangMenuOpen] = useState<boolean>(false);
  const [langSearch, setLangSearch] = useState<string>('');
  const [isRefreshingGeo, setIsRefreshingGeo] = useState<boolean>(false);
  const langMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setIsLangMenuOpen(false);
      }
    };
    if (isLangMenuOpen) {
      document.addEventListener('pointerdown', handleOutsideClick);
    }
    return () => document.removeEventListener('pointerdown', handleOutsideClick);
  }, [isLangMenuOpen]);

  const activeLangInfo = SUPPORTED_LANGUAGES.find((l) => l.code === currentLang) || SUPPORTED_LANGUAGES[0];
  const resolvedBadge = subscriptionBadge && subscriptionBadge !== 'Gratuit'
    ? subscriptionBadge
    : translate(currentLang, 'freePlanLabel');

  const tabDisplayName = () => {
    if (currentTab === 'following') return translate(currentLang, 'tabFollowing');
    if (currentTab === 'videos') return translate(currentLang, 'tabVideos');
    if (currentTab === 'images') return translate(currentLang, 'tabImages');
    if (currentTab === 'camera') return translate(currentLang, 'tabCamera');
    if (currentTab === 'games') return translate(currentLang, 'tabGames');
    if (currentTab === 'apps') return translate(currentLang, 'tabApps');
    if (currentTab === 'films') return translate(currentLang, 'tabFilms');
    if (currentTab === 'gifs') return translate(currentLang, 'tabGifs');
    if (currentTab === 'music') return translate(currentLang, 'tabMusic');
    if (currentTab === 'powerpoint') return translate(currentLang, 'tabPowerPoint');
    if (currentTab === 'favorites') return translate(currentLang, 'tabFavorites');
    return translate(currentLang, 'navExplore');
  };

  return (
    <header className="sticky top-0 z-40 w-full aero-glass backdrop-blur-2xl border-b border-orange-500/15 px-3 md:px-6 py-1.5 transition-colors relative shadow-lg shadow-black/60 shrink-0">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 md:gap-4 overflow-x-auto no-scrollbar">
        {/* Zone 1: Brand */}
        <div className="flex items-center gap-2 shrink-0">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              sound.playUiSound('tab');
              onSelectFeedFilterMode?.('foryou');
              onSelectTab('foryou');
              if (activeTagFilter) onClearTagFilter();
            }}
            className="text-base md:text-xl font-bold tracking-tight text-white flex items-center gap-2 group whitespace-nowrap shrink-0"
          >
            <img
              src="/logo.png"
              alt="MultiScroll"
              className="w-8 h-8 md:w-9 md:h-9 object-contain rounded-xl shadow-lg shadow-orange-500/20 group-hover:scale-105 transition-transform border border-orange-500/30 multiscroll-logo-adaptive p-0.5"
            />
            <span className="font-display">
              Multi<span className="text-orange-400">Scroll</span>
            </span>
          </a>
        </div>

        {/* Zone 2: Feed Tabs (Pour toi, Tendance, Non vus) + Explore */}
        <LayoutGroup id="header-feed-tabs">
          <nav className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-medium">
            {(() => {
              const isForYouActive =
                currentTab === 'foryou' && feedFilterMode === 'foryou' && !activeTagFilter;
              const isFollowingActive = currentTab === 'following' && !activeTagFilter;
              const isTrendingActive =
                currentTab === 'foryou' && feedFilterMode === 'trending' && !activeTagFilter;
              const isUnseenActive =
                currentTab === 'foryou' && feedFilterMode === 'unseen' && !activeTagFilter;
              const isExploreTabActive = currentTab !== 'foryou' && currentTab !== 'following' || Boolean(activeTagFilter);
              const pillTransition = saveDataMode
                ? { duration: 0.01 }
                : { type: 'spring' as const, stiffness: 460, damping: 34 };

              return (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playUiSound('tab');
                      onSelectFeedFilterMode?.('foryou');
                      onSelectTab('foryou');
                    }}
                    className={`relative px-3 sm:px-3.5 py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isForYouActive
                        ? 'text-black font-bold'
                        : 'text-neutral-300 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {isForYouActive && (
                      <motion.span
                        layoutId="headerActiveTabPill"
                        transition={pillTransition}
                        className="absolute inset-0 rounded-full bg-gradient-to-r from-orange-500 to-amber-500 shadow-md shadow-orange-500/25"
                      />
                    )}
                    <span className="relative z-10">{translate(currentLang, 'tabForYou')}</span>
                  </button>

                  <button
                    type="button"
                    title={translate(currentLang, 'followingFeedTooltip')}
                    onClick={() => {
                      sound.playUiSound('tab');
                      onSelectFeedFilterMode?.('foryou');
                      onSelectTab(currentTab === 'following' ? 'foryou' : 'following');
                    }}
                    className={`relative px-3 py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                      isFollowingActive
                        ? 'text-black font-bold border-cyan-200'
                        : 'bg-neutral-900/80 hover:bg-neutral-800 text-neutral-300 hover:text-white border-white/10 hover:border-cyan-400/40'
                    }`}
                  >
                    {isFollowingActive && (
                      <motion.span
                        layoutId="headerActiveTabPill"
                        transition={pillTransition}
                        className="absolute inset-0 rounded-full bg-gradient-to-r from-cyan-400 to-sky-400 shadow-md shadow-cyan-500/25"
                      />
                    )}
                    <span className="relative z-10">{translate(currentLang, 'tabFollowing')}</span>
                  </button>

                  {onSelectFeedFilterMode && (
                    <>
                      <button
                        type="button"
                        title={translate(currentLang, 'trendingTooltip')}
                        onClick={() => {
                          sound.playUiSound('tab');
                          onSelectFeedFilterMode(feedFilterMode === 'trending' ? 'foryou' : 'trending');
                          onSelectTab('foryou');
                        }}
                        className={`relative px-3 py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer border ${
                          isTrendingActive
                            ? 'text-black font-bold border-amber-300'
                            : 'bg-neutral-900/80 hover:bg-neutral-800 text-neutral-300 hover:text-white border-white/10 hover:border-orange-500/30'
                        }`}
                      >
                        {isTrendingActive && (
                          <motion.span
                            layoutId="headerActiveTabPill"
                            transition={pillTransition}
                            className="absolute inset-0 rounded-full bg-gradient-to-r from-orange-500 to-amber-500 shadow-md shadow-orange-500/25"
                          />
                        )}
                        <TrendingUp className="relative z-10 w-3.5 h-3.5 shrink-0" />
                        <span className="relative z-10">{translate(currentLang, 'trendingTab')}</span>
                      </button>

                      <button
                        type="button"
                        title={translate(currentLang, 'unseenTooltip')}
                        onClick={() => {
                          sound.playUiSound('tab');
                          onSelectFeedFilterMode(feedFilterMode === 'unseen' ? 'foryou' : 'unseen');
                          onSelectTab('foryou');
                        }}
                        className={`relative px-3 py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer border ${
                          isUnseenActive
                            ? 'text-black font-bold border-cyan-200'
                            : 'bg-neutral-900/80 hover:bg-neutral-800 text-neutral-300 hover:text-white border-white/10 hover:border-cyan-400/40'
                        }`}
                      >
                        {isUnseenActive && (
                          <motion.span
                            layoutId="headerActiveTabPill"
                            transition={pillTransition}
                            className="absolute inset-0 rounded-full bg-cyan-400 shadow-md shadow-cyan-500/25"
                          />
                        )}
                        <span className="relative z-10">{translate(currentLang, 'unseenTab')}</span>
                        {unseenCount > 0 && (
                          <span className="relative z-10 text-[10px] font-mono opacity-85 tabular-nums">
                            ({unseenCount})
                          </span>
                        )}
                      </button>
                    </>
                  )}

                  {onOpenExplore && (
                    <button
                      type="button"
                      onClick={() => {
                        sound.playUiSound('tab');
                        onOpenExplore();
                      }}
                      className={`relative px-3 py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 border cursor-pointer ${
                        isExploreTabActive
                          ? 'text-orange-200 border-orange-400/50 font-bold'
                          : 'bg-neutral-900/80 hover:bg-neutral-800 text-neutral-300 hover:text-white border-white/10 hover:border-orange-500/30'
                      }`}
                    >
                      {isExploreTabActive && (
                        <motion.span
                          layoutId="headerActiveTabPill"
                          transition={pillTransition}
                          className="absolute inset-0 rounded-full bg-orange-500/20 shadow-md shadow-orange-500/15"
                        />
                      )}
                      <Compass className="relative z-10 w-3.5 h-3.5 text-orange-400" />
                      <span className="relative z-10">{tabDisplayName()}</span>
                    </button>
                  )}
                </>
              );
            })()}

          {onOpenExplore && !device.isDesktop && (
            <button
              onClick={() => {
                sound.playUiSound('modalOpen');
                onOpenExplore();
              }}
              title={translate(currentLang, 'searchBtnLabel')}
              className={`px-2.5 py-1.5 rounded-full transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 border cursor-pointer ${
                activeSearchQuery
                  ? 'bg-orange-500/20 text-orange-300 border-orange-400/55 font-bold'
                  : 'bg-neutral-900/80 hover:bg-neutral-800 text-neutral-300 hover:text-white border-white/10 hover:border-orange-500/30'
              }`}
            >
              <Search className="w-3.5 h-3.5 text-orange-400" />
              <span className="hidden sm:inline">{translate(currentLang, 'searchBtnLabel')}</span>
            </button>
          )}

          {(currentTab !== 'foryou' || feedFilterMode !== 'foryou' || activeSearchQuery) && (
            <button
              onClick={() => {
                sound.playUiSound('tab');
                onSelectFeedFilterMode?.('foryou');
                onSelectTab('foryou');
                if (onClearSearch) onClearSearch();
              }}
              className="p-1.5 rounded-full bg-white/10 hover:bg-orange-500/20 text-neutral-300 hover:text-orange-200 transition-colors cursor-pointer shrink-0"
              title={translate(currentLang, 'tabForYou')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          </nav>
        </LayoutGroup>

        {/* Zone 3: Ads, Premium, Auth, Audio, Notifications, Language, Privacy */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {onOpenCreateAd && !device.isMobile && (
            <button
              type="button"
              onClick={() => {
                sound.playUiSound('modalOpen');
                onOpenCreateAd();
              }}
              title={translate(currentLang, 'createAdsBtn')}
              className="h-9 px-3 rounded-full bg-gradient-to-r from-orange-500 to-amber-500 hover:opacity-95 text-black flex items-center gap-1.5 text-xs font-extrabold transition-all cursor-pointer active:scale-95 shrink-0 whitespace-nowrap shadow-md shadow-orange-500/25"
            >
              <Megaphone className="w-3.5 h-3.5 shrink-0" />
              <span>{translate(currentLang, 'createAdsBtn')}</span>
            </button>
          )}

          {onOpenSubscriptions && (
            <button
              type="button"
              onClick={() => {
                sound.playUiSound('modalOpen');
                onOpenSubscriptions();
              }}
              title={translate(currentLang, 'quotasAndPlans')}
              className="h-9 px-2.5 sm:px-3 rounded-full bg-gradient-to-r from-orange-500/20 to-amber-500/15 hover:from-orange-500/30 hover:to-amber-500/25 border border-orange-400/45 text-orange-200 flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer active:scale-95 shrink-0 whitespace-nowrap"
            >
              <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="hidden md:inline">{translate(currentLang, 'premiumLabel')}</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-orange-500 text-black font-extrabold">
                {resolvedBadge}
              </span>
            </button>
          )}

          <button
            onClick={onOpenAuth}
            title={
              currentUser?.isLoggedIn && currentUser.provider !== 'guest'
                ? `${currentUser.name} (@${currentUser.username})`
                : translate(currentLang, 'authSubtitle')
            }
            className={`h-9 px-2.5 sm:px-3.5 rounded-full border flex items-center gap-1.5 sm:gap-2 text-xs font-semibold transition-all cursor-pointer active:scale-95 shrink-0 whitespace-nowrap ${
              currentUser?.isLoggedIn && currentUser.provider !== 'guest'
                ? 'bg-neutral-900/90 hover:bg-neutral-800 text-white border-orange-500/35'
                : 'bg-gradient-to-r from-orange-500/20 to-amber-500/15 hover:from-orange-500/30 hover:to-amber-500/25 text-orange-200 border-orange-400/50'
            }`}
          >
            {currentUser?.avatar ? (
              <img
                src={sanitizeAvatar(currentUser.avatar, currentUser.provider)}
                alt={currentUser.name}
                className="w-5 h-5 rounded-full object-cover border border-orange-400/60"
              />
            ) : (
              <User className="w-4 h-4 text-orange-400" />
            )}
            <span className="max-w-[90px] sm:max-w-[130px] truncate font-bold">
              {currentUser?.isLoggedIn && currentUser.provider !== 'guest'
                ? currentUser.name
                : translate(currentLang, 'googleSignInLabel')}
            </span>
            <span className="hidden lg:inline-block px-1.5 py-0.5 rounded-full text-[10px] font-mono uppercase bg-orange-500/20 text-orange-300 font-bold border border-orange-500/30">
              {currentUser?.isLoggedIn && currentUser.provider !== 'guest'
                ? 'Google'
                : translate(currentLang, 'guestLabel')}
            </span>
          </button>

          {onToggleSeriesWidget && typeof seriesStreakCount === 'number' && (
            <button
              type="button"
              onClick={() => {
                sound.playUiSound('toggle');
                onToggleSeriesWidget();
              }}
              title={
                seriesState === 'frozen'
                  ? translateVars(currentLang, 'seriesTooltipFrozen', { n: seriesStreakCount })
                  : seriesState === 'dead'
                    ? translate(currentLang, 'seriesTooltipDead')
                    : seriesCompletedToday
                      ? translateVars(currentLang, 'seriesTooltipCompleted', { n: seriesStreakCount })
                      : translateVars(currentLang, 'seriesTooltipActive', { n: seriesStreakCount })
              }
              className={`min-h-[40px] px-2.5 rounded-full border text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-colors shrink-0 ${
                seriesState === 'frozen'
                  ? 'bg-cyan-500/20 border-cyan-400/65 text-cyan-200 hover:bg-cyan-500/30'
                  : seriesState === 'dead'
                    ? 'bg-rose-500/20 border-rose-400/60 text-rose-200 hover:bg-rose-500/30'
                    : seriesCompletedToday
                      ? 'bg-emerald-500/20 border-emerald-400/55 text-emerald-200 hover:bg-emerald-500/30'
                      : 'bg-orange-500/20 border-amber-400/60 text-amber-200 hover:bg-orange-500/30'
              }`}
            >
              {seriesState === 'frozen' ? (
                <Snowflake className="w-3.5 h-3.5 text-cyan-300" />
              ) : seriesState === 'dead' ? (
                <Skull className="w-3.5 h-3.5 text-rose-300" />
              ) : (
                <Flame
                  className={`w-3.5 h-3.5 ${
                    seriesCompletedToday ? 'text-emerald-300' : 'text-orange-400'
                  }`}
                />
              )}
              <span className="tabular-nums">
                {seriesStreakCount}
                {translate(currentLang, 'seriesDayUnit')}
              </span>
            </button>
          )}

          {onToggleSaveData && (
            <button
              type="button"
              onClick={() => {
                sound.playUiSound('toggle');
                onToggleSaveData();
              }}
              title={
                saveDataMode
                  ? translate(currentLang, 'ecoTooltipOn')
                  : translate(currentLang, 'ecoTooltipOff')
              }
              aria-pressed={saveDataMode}
              className={`min-h-[40px] px-2.5 rounded-full border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors shrink-0 ${
                saveDataMode
                  ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-200 shadow-sm shadow-emerald-500/20'
                  : 'bg-neutral-900/80 hover:bg-neutral-800 border-white/15 text-slate-300'
              }`}
            >
              <Zap className={`w-3.5 h-3.5 ${saveDataMode ? 'text-emerald-300' : 'text-slate-400'}`} />
              <span>
                {saveDataMode ? translate(currentLang, 'ecoModeOn') : translate(currentLang, 'ecoModeShort')}
              </span>
            </button>
          )}

          <button
            onClick={onToggleMute}
            aria-label={isMuted ? translate(currentLang, 'unmute') : translate(currentLang, 'mute')}
            className="min-w-[44px] min-h-[44px] w-10 h-10 rounded-full bg-neutral-900/80 hover:bg-neutral-800 text-neutral-300 hover:text-white flex items-center justify-center border border-white/10 hover:border-orange-500/30 transition-colors cursor-pointer shrink-0 active:scale-95"
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-orange-400" />}
          </button>

          <PWAInstallButton variant="header" currentLang={currentLang} />

          {onOpenNotifications && (
            <button
              onClick={() => {
                sound.playUiSound('modalOpen');
                onOpenNotifications();
              }}
              title={translate(currentLang, 'notificationsTitle')}
              className="relative min-w-[44px] min-h-[44px] w-10 h-10 text-xs font-bold text-white bg-neutral-900/90 hover:bg-neutral-800 rounded-full border border-white/15 flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
            >
              <Bell className="w-4 h-4 text-orange-400" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-orange-500 text-black text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadNotificationsCount}
                </span>
              )}
            </button>
          )}

          {/* Global Language Selector (All World Languages + Auto by Location & Device) */}
          <div className="relative" ref={langMenuRef}>
            <button
              onClick={() => {
                sound.playUiSound(isLangMenuOpen ? 'modalClose' : 'modalOpen');
                setIsLangMenuOpen((prev) => !prev);
              }}
              title={
                langMode === 'auto' && autoLocationInfo?.countryName
                  ? `${translate(currentLang, 'autoLocationDetected')}: ${autoLocationInfo.countryName}`
                  : langMode === 'device'
                    ? translate(currentLang, 'autoDeviceOnlyMode')
                    : translate(currentLang, 'selectLanguage')
              }
              className="px-2.5 sm:px-3 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-full shadow-md shadow-black/40 active:scale-95 transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 border border-orange-500/40 cursor-pointer"
            >
              <Globe className="w-4 h-4 text-orange-400" />
              <span>{activeLangInfo.flag}</span>
              <span className="font-mono uppercase tracking-wider text-orange-300">{activeLangInfo.code}</span>
              {(langMode === 'auto' || langMode === 'device') && (
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    langMode === 'device' ? 'bg-cyan-400' : 'bg-emerald-400'
                  }`}
                  aria-label={translate(currentLang, 'autoLocationShort')}
                />
              )}
            </button>

            {isLangMenuOpen && (
              <div className="fixed top-14 right-3 sm:right-6 w-[300px] sm:w-[360px] max-h-[78vh] bg-neutral-950/95 border border-orange-500/25 rounded-2xl shadow-2xl backdrop-blur-xl p-2.5 z-[90] flex flex-col gap-2 animate-in fade-in slide-in-from-top-2 duration-150">
                <div className="flex items-center justify-between px-1.5 pb-1.5 border-b border-white/10">
                  <span className="text-[11px] font-semibold text-orange-300">
                    {translate(currentLang, 'selectLanguage')} · {SUPPORTED_LANGUAGES.length} {translate(currentLang, 'langCountSuffix')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsLangMenuOpen(false)}
                    aria-label={translate(currentLang, 'close')}
                    className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Automatic by location & device */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        if (onEnableAutoLang) {
                          setIsRefreshingGeo(true);
                          try {
                            await onEnableAutoLang(false);
                          } finally {
                            setIsRefreshingGeo(false);
                          }
                        }
                        setIsLangMenuOpen(false);
                      }}
                      className={`flex-1 px-2.5 py-2 rounded-xl text-left text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                        langMode === 'auto'
                          ? 'bg-emerald-500/15 text-emerald-300 font-semibold border border-emerald-400/40'
                          : 'bg-white/5 text-neutral-200 hover:bg-white/10 border border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="truncate">{translate(currentLang, 'autoSmartMode')}</div>
                          {autoLocationInfo?.countryName && (
                            <div className="text-[10px] text-neutral-400 truncate">
                              {autoLocationInfo.countryName} · {activeLangInfo.label}
                            </div>
                          )}
                        </div>
                      </div>
                      {langMode === 'auto' && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                    </button>

                    {onEnableAutoLang && (
                      <button
                        type="button"
                        disabled={isRefreshingGeo}
                        onClick={async () => {
                          setIsRefreshingGeo(true);
                          try {
                            await onEnableAutoLang(true);
                          } finally {
                            setIsRefreshingGeo(false);
                          }
                        }}
                        title={translate(currentLang, 'refreshLocationBtn')}
                        className="p-2.5 rounded-xl bg-white/5 hover:bg-white/15 text-neutral-300 hover:text-emerald-300 border border-white/10 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingGeo ? 'animate-spin' : ''}`} />
                      </button>
                    )}
                  </div>

                  {onEnableDeviceLang && (
                    <button
                      type="button"
                      onClick={async () => {
                        setIsRefreshingGeo(true);
                        try {
                          await onEnableDeviceLang();
                        } finally {
                          setIsRefreshingGeo(false);
                        }
                        setIsLangMenuOpen(false);
                      }}
                      className={`w-full px-2.5 py-2 rounded-xl text-left text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                        langMode === 'device'
                          ? 'bg-cyan-500/15 text-cyan-200 font-semibold border border-cyan-400/40'
                          : 'bg-white/5 text-neutral-200 hover:bg-white/10 border border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Smartphone className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="truncate">{translate(currentLang, 'autoDeviceOnlyMode')}</div>
                          <div className="text-[10px] text-neutral-400 truncate">
                            {(
                              SUPPORTED_LANGUAGES.find((l) => l.code === detectBrowserLanguage()) ||
                              SUPPORTED_LANGUAGES[0]
                            ).flag}{' '}
                            {(
                              SUPPORTED_LANGUAGES.find((l) => l.code === detectBrowserLanguage()) ||
                              SUPPORTED_LANGUAGES[0]
                            ).label}
                          </div>
                        </div>
                      </div>
                      {langMode === 'device' && <Check className="w-3.5 h-3.5 text-cyan-400 shrink-0" />}
                    </button>
                  )}
                </div>

                {/* Search box */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={langSearch}
                    onChange={(e) => setLangSearch(e.target.value)}
                    placeholder={translate(currentLang, 'searchLanguagePlaceholder')}
                    className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-neutral-900 border border-white/10 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-orange-400/60"
                  />
                </div>

                {/* Scrollable 2-column grid of all 76 languages */}
                <div className="grid grid-cols-2 gap-1.5 overflow-y-auto pr-0.5 max-h-[42vh] no-scrollbar">
                  {SUPPORTED_LANGUAGES.filter((l) => {
                    const q = langSearch.trim().toLowerCase();
                    if (!q) return true;
                    return l.label.toLowerCase().includes(q) || l.code.toLowerCase().includes(q);
                  }).map((lang) => {
                    const isSelected = lang.code === currentLang;
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => {
                          sound.playUiSound('tab');
                          onSelectLang(lang.code);
                          setIsLangMenuOpen(false);
                          setLangSearch('');
                        }}
                        className={`px-2.5 py-2 rounded-xl text-xs font-medium flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-orange-500/20 text-orange-300 font-bold border border-orange-400/40'
                            : 'text-neutral-200 hover:bg-white/10 border border-transparent'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-sm shrink-0">{lang.flag}</span>
                          <span className="truncate">{lang.label}</span>
                        </div>
                        {isSelected && <Check className="w-3 h-3 text-orange-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {onOpenPrivacy && (
            <button
              onClick={() => {
                sound.playUiSound('modalOpen');
                onOpenPrivacy();
              }}
              title={translate(currentLang, 'privacyTitle')}
              className="min-w-[44px] min-h-[44px] w-10 h-10 rounded-full bg-neutral-900/80 hover:bg-neutral-800 text-neutral-300 hover:text-orange-300 border border-white/15 flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
            >
              <ShieldCheck className="w-4 h-4 text-orange-400" />
            </button>
          )}
        </div>
      </div>

      {(activeTagFilter || activeSearchQuery) && (
        <div className="max-w-7xl mx-auto pt-1.5 flex items-center justify-between text-xs text-neutral-300 gap-2 flex-wrap">
          <div className="flex items-center gap-3 flex-wrap">
            {activeTagFilter && (
              <div className="flex items-center gap-1.5">
                <span>{translate(currentLang, 'filterActiveTag')}</span>
                <span className="text-orange-400 font-semibold">{activeTagFilter.replace(/^#+/, '')}</span>
              </div>
            )}
            {activeSearchQuery && (
              <div className="flex items-center gap-1.5">
                <span>{translate(currentLang, 'searchActiveLabel')}</span>
                <span className="text-orange-400 font-semibold">“{activeSearchQuery}”</span>
              </div>
            )}
          </div>
          <div className="flex items-center gap-3">
            {activeTagFilter && (
              <button onClick={onClearTagFilter} className="text-orange-400 hover:underline cursor-pointer">
                {translate(currentLang, 'clearFilter')}
              </button>
            )}
            {activeSearchQuery && onClearSearch && (
              <button onClick={onClearSearch} className="text-orange-400 hover:underline cursor-pointer">
                {translate(currentLang, 'clearSearch')}
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
