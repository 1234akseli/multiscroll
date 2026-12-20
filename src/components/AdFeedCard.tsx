import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  ChevronDown,
  Zap,
  ExternalLink,
  Volume2,
  VolumeX,
  Users,
  Calendar,
  Megaphone,
  Globe,
  Video,
  RefreshCw,
} from 'lucide-react';
import { sound } from '../utils/audioEngine';
import {
  UserAdCampaign,
  normalizeWebsiteUrl,
  extractDomainLabel,
} from '../types/ads';
import { DeviceProfile, useDeviceProfile, computeFeedStageMetrics } from '../hooks/useDeviceProfile';
import { useIntersectionLazyLoad } from '../hooks/useIntersectionLazyLoad';
import { SupportedLang, translate, translateVars } from '../utils/i18n';
import { AutoTranslatedText } from './AutoTranslatedText';

interface AdFeedCardProps {
  adSlotIndex: number;
  userAds?: UserAdCampaign[];
  isActive?: boolean;
  observerRootRef?: React.RefObject<HTMLDivElement | null>;
  isMuted?: boolean;
  onToggleMute?: () => void;
  onOpenCreateAd?: () => void;
  onOpenSubscriptions?: () => void;
  currentPlan?: 'free' | 'plus' | 'studio';
  adInterval?: number;
  onContinueFeed: () => void;
  deviceProfile?: DeviceProfile;
  saveData?: boolean;
  currentLang?: SupportedLang;
}

const getLocalizedAdCampaigns = (lang: SupportedLang) => [
  {
    id: 'ad_promo_video',
    sponsor: 'MultiScroll Ads',
    badge: translate(lang, 'adBadgeEvery3'),
    headline: translate(lang, 'ad1Headline'),
    body: translate(lang, 'ad1Body'),
    cta: translate(lang, 'ad1Cta'),
    accent: 'from-orange-500 to-amber-500',
    icon: 'megaphone',
  },
  {
    id: 'ad_brand_reach',
    sponsor: translate(lang, 'ad2Sponsor'),
    badge: translate(lang, 'ad2Badge'),
    headline: translate(lang, 'ad2Headline'),
    body: translate(lang, 'ad2Body'),
    cta: translate(lang, 'ad2Cta'),
    accent: 'from-amber-500 to-orange-600',
    icon: 'globe',
  },
  {
    id: 'ad_video_spotlight',
    sponsor: translate(lang, 'ad3Sponsor'),
    badge: translate(lang, 'ad3Badge'),
    headline: translate(lang, 'ad3Headline'),
    body: translate(lang, 'ad3Body'),
    cta: translate(lang, 'ad3Cta'),
    accent: 'from-orange-600 to-rose-500',
    icon: 'video',
  },
] as const;

export const AdFeedCard: React.FC<AdFeedCardProps> = ({
  adSlotIndex,
  userAds = [],
  isActive = true,
  observerRootRef,
  isMuted,
  onToggleMute,
  onOpenCreateAd,
  onOpenSubscriptions,
  currentPlan = 'free',
  adInterval = 3,
  onContinueFeed,
  deviceProfile,
  saveData = false,
  currentLang = 'fr',
}) => {
  const autoDevice = useDeviceProfile();
  const stageMetrics = computeFeedStageMetrics(deviceProfile || autoDevice);
  const effectiveInterval = Math.max(1, adInterval || 3);
  const cadenceLabel =
    currentPlan === 'plus'
      ? translateVars(currentLang, 'adLightCadence', { n: effectiveInterval })
      : translateVars(currentLang, 'adStandardCadence', { n: effectiveInterval });
  const [localAdMuted, setLocalAdMuted] = useState<boolean>(true);
  const effectiveMuted = typeof isMuted === 'boolean' ? isMuted : localAdMuted;
  const handleMuteClick = () => {
    if (onToggleMute) onToggleMute();
    else setLocalAdMuted((m) => !m);
  };

  const activeUserAds = userAds.filter(
    (ad) =>
      ad &&
      ad.videoUrl &&
      (!ad.expiresAt || new Date(ad.expiresAt).getTime() > Date.now())
  );

  const selectedUserAd =
    activeUserAds.length > 0
      ? activeUserAds[Math.abs(adSlotIndex) % activeUserAds.length]
      : undefined;

  const [adVideoSrc, setAdVideoSrc] = useState<string>(selectedUserAd?.videoUrl || '');
  const [adVideoBuffering, setAdVideoBuffering] = useState<boolean>(false);
  const [showAdBufferingSpinner, setShowAdBufferingSpinner] = useState<boolean>(false);
  const [adVideoError, setAdVideoError] = useState<boolean>(false);
  const [adRetryNonce, setAdRetryNonce] = useState<number>(0);
  const [autoplayMutedFallback, setAutoplayMutedFallback] = useState<boolean>(false);
  const adVideoRef = useRef<HTMLVideoElement | null>(null);
  const cardRootRef = useRef<HTMLDivElement | null>(null);
  const triedAdVideoUrlsRef = useRef<Set<string>>(new Set());

  const { isIntersecting: isAdViewportVisible, hasIntersected: hasAdEnteredViewport } =
    useIntersectionLazyLoad({
      elementRef: cardRootRef,
      rootRef: observerRootRef,
      rootMargin: '220px 0px',
      threshold: 0.05,
      initialIntersecting: isActive,
      resetKey: selectedUserAd?.id || `ad_slot_${adSlotIndex}`,
    });
  const shouldLoadAdMedia = isActive || hasAdEnteredViewport;

  useEffect(() => {
    triedAdVideoUrlsRef.current.clear();
    setAdVideoSrc(selectedUserAd?.videoUrl || '');
    setAdVideoBuffering(Boolean(selectedUserAd?.videoUrl) && !saveData && shouldLoadAdMedia);
    setShowAdBufferingSpinner(false);
    setAdVideoError(false);
    setAdRetryNonce(0);
    setAutoplayMutedFallback(false);
  }, [selectedUserAd?.id, selectedUserAd?.videoUrl, saveData, shouldLoadAdMedia]);

  useEffect(() => {
    if (!isActive && adVideoRef.current) {
      adVideoRef.current.pause();
    }
  }, [isActive]);

  useEffect(() => {
    setAutoplayMutedFallback(false);
  }, [effectiveMuted]);

  useEffect(() => {
    if (!isActive || !shouldLoadAdMedia || !adVideoBuffering || adVideoError) {
      setShowAdBufferingSpinner(false);
      return;
    }
    if (adVideoRef.current && adVideoRef.current.readyState >= 2) {
      setAdVideoBuffering(false);
      setShowAdBufferingSpinner(false);
      return;
    }
    const showTimer = window.setTimeout(() => {
      if (adVideoRef.current && adVideoRef.current.readyState < 2) {
        setShowAdBufferingSpinner(true);
      }
    }, 320);
    const softTimer = window.setTimeout(() => {
      if (adVideoRef.current && adVideoRef.current.readyState >= 1) {
        setAdVideoBuffering(false);
        setShowAdBufferingSpinner(false);
      }
    }, 1800);
    const hardTimer = window.setTimeout(() => {
      setAdVideoBuffering(false);
      setShowAdBufferingSpinner(false);
    }, 5000);
    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(softTimer);
      window.clearTimeout(hardTimer);
    };
  }, [isActive, shouldLoadAdMedia, adVideoBuffering, adVideoError, adVideoSrc]);

  // Display advertiser video campaigns every 3 games/contents
  if (selectedUserAd) {
    const userAd = selectedUserAd;
    const safeUrl = normalizeWebsiteUrl(userAd.websiteUrl);
    const domain = extractDomainLabel(safeUrl);

    const handleAdVideoError = (e: React.SyntheticEvent<HTMLVideoElement>) => {
      const errCode = e.currentTarget?.error?.code;
      if (errCode === 1) return;
      if (adVideoSrc) {
        triedAdVideoUrlsRef.current.add(adVideoSrc);
        const candidates: string[] = [];
        if (/^https?:\/\//i.test(adVideoSrc) && !adVideoSrc.includes('/api/media-proxy')) {
          candidates.push(`/api/media-proxy?url=${encodeURIComponent(adVideoSrc)}`);
        }
        if (adVideoSrc.startsWith('/uploads/')) {
          candidates.push(adVideoSrc.replace(/^\/uploads\//, '/cdn/media/'));
        } else if (adVideoSrc.startsWith('/cdn/media/')) {
          candidates.push(adVideoSrc.replace(/^\/cdn\/media\//, '/uploads/'));
        }
        const nextCandidate = candidates.find(
          (c) => c && !triedAdVideoUrlsRef.current.has(c)
        );
        if (nextCandidate) {
          triedAdVideoUrlsRef.current.add(nextCandidate);
          setAdRetryNonce((n) => n + 1);
          setAdVideoBuffering(true);
          setAdVideoSrc(nextCandidate);
          return;
        }
      }
      setAdVideoBuffering(false);
      setAdVideoError(true);
    };

    return (
      <div
        ref={cardRootRef}
        style={{ width: `${stageMetrics.stageWidth}px`, height: `${stageMetrics.stageHeight}px` }}
        className={`relative shrink-0 bg-neutral-950 rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl shadow-orange-500/20 border-2 border-orange-500/45 flex flex-col justify-between select-none transition-[transform,box-shadow,border-color] duration-200 ease-out transform-gpu ${
          !saveData
            ? 'feed-item-card-hover hover:scale-[1.015] hover:shadow-[0_24px_75px_rgba(249,115,22,0.28),0_0_65px_rgba(0,0,0,0.95)] hover:border-orange-400/75'
            : ''
        }`}
      >
        {!shouldLoadAdMedia ? (
          <div className="absolute inset-0 bg-gradient-to-br from-neutral-900 via-neutral-950 to-black flex items-center justify-center">
            <Megaphone className="w-10 h-10 text-orange-400/70" />
          </div>
        ) : !adVideoError ? (
          <video
            ref={adVideoRef}
            key={`${userAd.id}_${adRetryNonce}`}
            src={adVideoSrc}
            autoPlay={isActive && !saveData}
            loop={!saveData}
            playsInline
            muted={effectiveMuted || autoplayMutedFallback}
            preload={saveData ? 'none' : isActive || isAdViewportVisible ? 'auto' : 'metadata'}
            onLoadStart={() => { if (!saveData && shouldLoadAdMedia) setAdVideoBuffering(true); }}
            onWaiting={() => { if (!saveData && shouldLoadAdMedia) setAdVideoBuffering(true); }}
            onProgress={(e) => {
              if (e.currentTarget.readyState >= 2) setAdVideoBuffering(false);
            }}
            onCanPlay={(e) => {
              setAdVideoBuffering(false);
              if (isActive && !saveData) {
                e.currentTarget.play().catch(() => {
                  setAutoplayMutedFallback(true);
                  e.currentTarget.muted = true;
                  e.currentTarget.play().catch(() => {});
                });
              }
            }}
            onCanPlayThrough={() => setAdVideoBuffering(false)}
            onLoadedMetadata={() => setAdVideoBuffering(false)}
            onLoadedData={() => setAdVideoBuffering(false)}
            onPlaying={() => setAdVideoBuffering(false)}
            onError={handleAdVideoError}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-orange-950/90 via-neutral-950 to-amber-950/80 flex flex-col items-center justify-center p-6 text-center gap-3">
            <Megaphone className="w-12 h-12 text-orange-400 opacity-85" />
            <p className="text-xs text-orange-200 font-semibold">{translate(currentLang, 'adVideoUnavailable')}</p>
            <button
              type="button"
              onClick={() => {
                setAdVideoError(false);
                setAdVideoBuffering(true);
                setAdRetryNonce((n) => n + 1);
              }}
              className="px-3.5 py-1.5 rounded-full bg-orange-500/20 border border-orange-400/50 text-orange-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{translate(currentLang, 'adReloadVideoBtn')}</span>
            </button>
          </div>
        )}

        {showAdBufferingSpinner && adVideoBuffering && !adVideoError && (
          <div className="absolute inset-0 z-[5] flex items-center justify-center bg-black/35 pointer-events-none">
            <div className="w-8 h-8 rounded-full border-2 border-orange-400 border-t-transparent animate-spin" />
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-transparent to-black/95 pointer-events-none" />

        {/* Top Sponsored Info Bar with Prominent Son ON / Son OFF */}
        <div className="relative z-10 p-3.5 sm:p-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="px-3 py-1 rounded-full bg-orange-500 text-black text-xs font-extrabold tracking-wide flex items-center gap-1 shadow-lg">
              <Megaphone className="w-3.5 h-3.5" />
              <span>{translate(currentLang, 'adPrefix')} · {userAd.brandName}</span>
            </span>
            <span className="px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/20 text-orange-200 text-xs font-bold flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-emerald-400" />
              <span>{translateVars(currentLang, 'adPlayersReached', { n: userAd.estimatedPlayers.toLocaleString(currentLang) })}</span>
            </span>
          </div>

          <button
            type="button"
            onClick={handleMuteClick}
            aria-label={effectiveMuted ? translate(currentLang, 'unmuteAudioAria') : translate(currentLang, 'muteAudioAria')}
            className={`h-9 px-3.5 rounded-full flex items-center gap-1.5 border font-extrabold text-xs cursor-pointer shrink-0 shadow-lg transition-all ${
              effectiveMuted
                ? 'bg-neutral-950/90 border-rose-400/60 text-rose-300'
                : 'bg-emerald-500 border-emerald-300 text-black'
            }`}
          >
            {effectiveMuted ? (
              <>
                <VolumeX className="w-4 h-4 text-rose-400" />
                <span>{translate(currentLang, 'soundOffBtn')}</span>
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4 text-black" />
                <span>{translate(currentLang, 'soundOnBtn')}</span>
              </>
            )}
          </button>
        </div>

        {/* Bottom Ad CTA & Site Link */}
        <div className="relative z-10 p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs text-orange-300 font-semibold flex-wrap">
            <span className="px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-orange-400" />
              {translateVars(currentLang, 'activeDaysBadge', { n: userAd.durationDays })}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 truncate max-w-[200px]">
              🌐 {domain}
            </span>
          </div>

          <div>
            <h3 className="text-xl sm:text-2xl font-extrabold text-white leading-snug drop-shadow">
              <AutoTranslatedText text={userAd.title} targetLang={currentLang} />
            </h3>
            {userAd.description && (
              <p className="text-sm text-slate-200 mt-1 line-clamp-2">
                <AutoTranslatedText text={userAd.description} targetLang={currentLang} />
              </p>
            )}
          </div>

          <a
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => sound.playSFX('coin')}
            className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 hover:opacity-95 text-black font-extrabold text-base shadow-xl shadow-orange-500/30 flex items-center justify-center gap-2 transition-all active:scale-98"
          >
            <span>
              {userAd.ctaLabel ? (
                <AutoTranslatedText text={userAd.ctaLabel} targetLang={currentLang} />
              ) : (
                translate(currentLang, 'adVisitSiteDefault')
              )}
            </span>
            <ExternalLink className="w-4 h-4" />
          </a>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/15 flex-wrap">
            <div className="flex items-center gap-3">
              {onOpenCreateAd ? (
                <button
                  type="button"
                  onClick={() => {
                    sound.playSFX('laser');
                    onOpenCreateAd();
                  }}
                  className="text-xs text-orange-300 hover:text-orange-200 font-bold underline underline-offset-2 cursor-pointer"
                >
                  {translate(currentLang, 'createMyAdLink')}
                </button>
              ) : (
                <span className="text-xs text-slate-300">{cadenceLabel}</span>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                sound.playSFX('laser');
                onContinueFeed();
              }}
              className="px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white text-sm font-bold flex items-center gap-1 transition-colors cursor-pointer shrink-0"
            >
              <span>{translate(currentLang, 'continueShortBtn')}</span>
              <ChevronDown className="w-4 h-4 text-orange-400" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  const localizedCampaigns = getLocalizedAdCampaigns(currentLang);
  const campaign = localizedCampaigns[Math.abs(adSlotIndex) % localizedCampaigns.length];

  return (
    <div
      style={{ width: `${stageMetrics.stageWidth}px`, height: `${stageMetrics.stageHeight}px` }}
      className={`relative shrink-0 bg-neutral-950 rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl shadow-orange-500/15 border-2 border-orange-500/40 flex flex-col justify-between p-4 sm:p-6 select-none transition-[transform,box-shadow,border-color] duration-200 ease-out transform-gpu ${
        !saveData
          ? 'feed-item-card-hover hover:scale-[1.015] hover:shadow-[0_24px_75px_rgba(249,115,22,0.24),0_0_65px_rgba(0,0,0,0.95)] hover:border-orange-400/75'
          : ''
      }`}
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(249,115,22,0.22),transparent_55%),radial-gradient(circle_at_bottom_left,rgba(245,158,11,0.14),transparent_50%)] pointer-events-none" />

      {/* Top Sponsored Bar with Son ON / Son OFF */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <span className="px-3 py-1 rounded-full bg-orange-500/20 border border-orange-400/45 text-orange-200 text-xs font-bold tracking-wide flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-orange-400" />
          <span>{campaign.badge}</span>
        </span>
        <button
          type="button"
          onClick={handleMuteClick}
          aria-label={effectiveMuted ? translate(currentLang, 'unmuteAudioAria') : translate(currentLang, 'muteAudioAria')}
          className={`h-9 px-3 rounded-full flex items-center gap-1.5 border font-extrabold text-xs cursor-pointer shrink-0 transition-all ${
            effectiveMuted
              ? 'bg-neutral-900 border-rose-400/60 text-rose-300'
              : 'bg-emerald-500 border-emerald-300 text-black'
          }`}
        >
          {effectiveMuted ? (
            <>
              <VolumeX className="w-4 h-4 text-rose-400" />
              <span>{translate(currentLang, 'soundOffBtn')}</span>
            </>
          ) : (
            <>
              <Volume2 className="w-4 h-4 text-black" />
              <span>{translate(currentLang, 'soundOnBtn')}</span>
            </>
          )}
        </button>
      </div>

      {/* Main Sponsored Visual Card (100% Ads ONLY) */}
      <div className="relative z-10 my-auto flex flex-col items-center text-center space-y-4">
        <div
          className={`w-20 h-20 rounded-3xl bg-gradient-to-br ${campaign.accent} flex items-center justify-center text-black shadow-2xl shadow-orange-500/30`}
        >
          {campaign.icon === 'megaphone' ? (
            <Megaphone className="w-10 h-10" />
          ) : campaign.icon === 'globe' ? (
            <Globe className="w-10 h-10" />
          ) : (
            <Video className="w-10 h-10" />
          )}
        </div>

        <div className="space-y-2 max-w-sm">
          <p className="text-xs font-mono uppercase tracking-widest text-orange-400 font-bold">
            {campaign.sponsor}
          </p>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-white leading-tight font-display">
            {campaign.headline}
          </h3>
          <p className="text-sm text-slate-200 leading-relaxed">
            {campaign.body}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 w-full text-left">
          <div className="p-3 rounded-2xl bg-neutral-900/90 border border-white/15 flex items-center gap-2 text-xs sm:text-sm text-slate-100 font-medium">
            <Users className="w-4 h-4 text-orange-400 shrink-0" />
            <span>{translate(currentLang, 'playersPerDayChip')}</span>
          </div>
          <div className="p-3 rounded-2xl bg-neutral-900/90 border border-white/15 flex items-center gap-2 text-xs sm:text-sm text-slate-100 font-medium">
            <Zap className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{translate(currentLang, 'directWebsiteChip')}</span>
          </div>
        </div>

        {onOpenCreateAd && (
          <button
            type="button"
            onClick={() => {
              sound.playSFX('coin');
              onOpenCreateAd();
            }}
            className={`w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r ${campaign.accent} text-black font-extrabold text-base shadow-xl shadow-orange-500/25 hover:opacity-95 active:scale-98 transition-all cursor-pointer flex items-center justify-center gap-2`}
          >
            <Megaphone className="w-5 h-5" />
            <span>{campaign.cta}</span>
          </button>
        )}
      </div>

      {/* Bottom Manual Continue Control */}
      <div className="relative z-10 flex items-center justify-between gap-3 pt-3 border-t border-white/15">
        <div className="flex flex-col">
          <span className="text-xs text-slate-300">{cadenceLabel}</span>
        </div>
        <button
          type="button"
          onClick={() => {
            sound.playSFX('laser');
            onContinueFeed();
          }}
          className="px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-sm font-bold flex items-center gap-1 transition-colors cursor-pointer shrink-0"
        >
          <span>{translate(currentLang, 'continueShortBtn')}</span>
          <ChevronDown className="w-4 h-4 text-orange-400" />
        </button>
      </div>
    </div>
  );
};
