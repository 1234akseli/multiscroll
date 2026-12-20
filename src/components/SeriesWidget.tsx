import React, { useEffect, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  Clock,
  Flame,
  Minus,
  Play,
  ShieldCheck,
  Skull,
  Snowflake,
} from 'lucide-react';
import {
  SeriesStatus,
  formatCountdownUntilMidnight,
  formatLocalTimeForZone,
  requestSeriesNotificationPermission,
} from '../utils/seriesClient';
import { sound } from '../utils/audioEngine';
import { SupportedLang, translate, translateVars } from '../utils/i18n';

interface SeriesWidgetProps {
  status: SeriesStatus | null;
  isExpanded: boolean;
  onToggleExpanded: () => void;
  onWatchVideo: () => void;
  saveDataMode?: boolean;
  currentLang?: SupportedLang;
}

export const SeriesWidget: React.FC<SeriesWidgetProps> = ({
  status,
  isExpanded,
  onToggleExpanded,
  onWatchVideo,
  saveDataMode = false,
  currentLang = 'fr',
}) => {
  const [tickNow, setTickNow] = useState<number>(() => Date.now());
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  const syncedNowForInterval = tickNow + (status?.clockOffsetMs || 0);
  const nearMidnight = Boolean(
    status && status.nextMidnightMs - syncedNowForInterval > 0 && status.nextMidnightMs - syncedNowForInterval <= 120_000
  );

  useEffect(() => {
    const intervalMs = saveDataMode ? 60_000 : nearMidnight ? 1_000 : 10_000;
    const id = window.setInterval(() => {
      setTickNow(Date.now());
      if (typeof window !== 'undefined' && 'Notification' in window) {
        setNotifPerm(Notification.permission);
      }
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [saveDataMode, nearMidnight]);

  if (!status) return null;

  const syncedNowMs = tickNow + status.clockOffsetMs;
  const midnightCrossed = syncedNowMs >= status.nextMidnightMs;
  const effectiveCompletedToday = status.completedToday && !midnightCrossed;
  const msRemaining = Math.max(
    0,
    midnightCrossed ? status.nextMidnightMs + 86_400_000 - syncedNowMs : status.nextMidnightMs - syncedNowMs
  );
  const countdownLabel = formatCountdownUntilMidnight(msRemaining);
  const localClockLabel = formatLocalTimeForZone(syncedNowMs, status.timeZone);
  const streak = status.streakCount;
  const isDead = status.status === 'dead';
  const isFrozen = status.status === 'frozen' && !effectiveCompletedToday;

  const handleEnableNotifs = async () => {
    sound.playSFX('coin');
    const res = await requestSeriesNotificationPermission();
    setNotifPerm(res);
  };

  const dayUnit = translate(currentLang, 'seriesDayUnit');
  const nextStreakLabel = `${streak + 1}${dayUnit}`;

  if (!isExpanded) {
    return (
      <button
        type="button"
        onClick={() => {
          sound.playSFX('coin');
          onToggleExpanded();
        }}
        title={
          isDead
            ? translate(currentLang, 'seriesCompactDeadTooltip')
            : isFrozen
              ? translateVars(currentLang, 'seriesCompactFrozenTooltip', {
                  time: countdownLabel,
                  next: streak + 1,
                })
              : effectiveCompletedToday
                ? translateVars(currentLang, 'seriesCompactCompletedTooltip', {
                    n: streak,
                    time: countdownLabel,
                  })
                : translateVars(currentLang, 'seriesCompactActiveTooltip', {
                    time: countdownLabel,
                    next: streak + 1,
                  })
        }
        className={`fixed bottom-[66px] left-3 sm:left-4 z-30 px-3 py-1.5 rounded-full border backdrop-blur-xl shadow-lg flex items-center gap-1.5 text-xs font-bold cursor-pointer transition-all active:scale-95 ${
          isDead
            ? 'bg-rose-950/90 border-rose-400/60 text-rose-100 hover:border-rose-300'
            : isFrozen
              ? 'bg-sky-950/90 border-sky-400/65 text-sky-100 hover:border-sky-300 shadow-sky-500/15'
              : effectiveCompletedToday
                ? 'bg-neutral-950/90 border-emerald-500/45 text-emerald-200 hover:border-emerald-400'
                : 'bg-neutral-950/95 border-amber-400/60 text-amber-200 hover:border-amber-300 shadow-amber-500/15'
        }`}
      >
        {isDead ? (
          <Skull className="w-3.5 h-3.5 shrink-0 text-rose-400" />
        ) : isFrozen ? (
          <Snowflake className="w-3.5 h-3.5 shrink-0 text-sky-400" />
        ) : (
          <Flame
            className={`w-3.5 h-3.5 shrink-0 ${
              effectiveCompletedToday ? 'text-emerald-400' : 'text-orange-400'
            }`}
          />
        )}
        <span className="tabular-nums">
          {streak}
          {dayUnit}
        </span>
        <span className="text-[10px] font-mono opacity-80">
          ·{' '}
          {isDead
            ? translate(currentLang, 'seriesStatusLost')
            : isFrozen
              ? translateVars(currentLang, 'seriesStatusLastDay', { time: countdownLabel })
              : effectiveCompletedToday
                ? translate(currentLang, 'seriesStatusOk')
                : countdownLabel}
        </span>
      </button>
    );
  }

  return (
    <aside
      aria-label={translate(currentLang, 'seriesWidgetAria')}
      className={`fixed bottom-[66px] left-3 sm:left-4 z-30 w-[min(324px,calc(100vw-24px))] rounded-2xl border backdrop-blur-xl shadow-2xl p-3 text-xs transition-all ${
        isDead
          ? 'bg-neutral-950/95 border-rose-500/50 shadow-rose-500/15'
          : isFrozen
            ? 'bg-neutral-950/95 border-sky-400/55 shadow-sky-500/15'
            : effectiveCompletedToday
              ? 'bg-neutral-950/92 border-emerald-500/40 shadow-black/70'
              : 'bg-neutral-950/95 border-orange-500/50 shadow-orange-500/15'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 border ${
              isDead
                ? 'bg-rose-500/20 border-rose-400/55 text-rose-300'
                : isFrozen
                  ? 'bg-sky-500/20 border-sky-400/55 text-sky-300'
                  : effectiveCompletedToday
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                    : 'bg-orange-500/20 border-orange-400/50 text-orange-300'
            }`}
          >
            {isDead ? (
              <Skull className="w-4 h-4" />
            ) : isFrozen ? (
              <Snowflake className="w-4 h-4" />
            ) : (
              <Flame className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0">
            <div className="font-extrabold text-white flex items-center gap-1.5 leading-tight flex-wrap">
              <span className="tabular-nums">
                {translateVars(currentLang, 'seriesFlameTitle', { n: streak })}
              </span>
              {status.bestStreak > 0 && (
                <span className="text-[10px] font-mono text-orange-300/80 font-semibold">
                  {translateVars(currentLang, 'seriesRecordBadge', { n: status.bestStreak })}
                </span>
              )}
            </div>
            <div className="text-[10px] text-neutral-400 flex items-center gap-1 truncate mt-0.5">
              <Clock className="w-3 h-3 text-orange-400 shrink-0" />
              <span className="truncate">
                {localClockLabel} ({status.timeZone}) · {translate(currentLang, 'seriesMidnightIn')}{' '}
                <strong className="text-neutral-200 tabular-nums">{countdownLabel}</strong>
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            sound.playSFX('laser');
            onToggleExpanded();
          }}
          aria-label={translate(currentLang, 'seriesMinimizeAria')}
          title={translate(currentLang, 'seriesMinimizeTitle')}
          className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-neutral-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
      </div>

      {effectiveCompletedToday ? (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/35 px-2.5 py-2 flex items-center gap-2 text-emerald-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-[11px] font-semibold leading-snug">
            {translateVars(currentLang, 'seriesCompletedBanner', { next: streak + 1 })}
          </span>
        </div>
      ) : isFrozen ? (
        <div className="rounded-xl bg-sky-500/15 border border-sky-400/45 px-2.5 py-2 space-y-2">
          <p className="text-[11px] font-semibold text-sky-100 leading-snug">
            {translateVars(currentLang, 'seriesFrozenBanner', { next: streak + 1 })}
          </p>
          <button
            type="button"
            onClick={() => {
              sound.playSFX('coin');
              onWatchVideo();
            }}
            className="w-full py-1.5 px-3 rounded-lg bg-gradient-to-r from-sky-400 to-cyan-400 hover:opacity-95 text-black font-extrabold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
          >
            <Play className="w-3.5 h-3.5 fill-black" />
            <span>{translateVars(currentLang, 'seriesSaveFlameBtn', { next: nextStreakLabel.replace(dayUnit, '') })}</span>
          </button>
        </div>
      ) : isDead ? (
        <div className="rounded-xl bg-rose-500/15 border border-rose-400/45 px-2.5 py-2 space-y-2">
          <p className="text-[11px] font-semibold text-rose-100 leading-snug">
            {translate(currentLang, 'seriesDeadBanner')}
          </p>
          <button
            type="button"
            onClick={() => {
              sound.playSFX('coin');
              onWatchVideo();
            }}
            className="w-full py-1.5 px-3 rounded-lg bg-gradient-to-r from-orange-500 to-amber-500 hover:opacity-95 text-black font-extrabold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
          >
            <Play className="w-3.5 h-3.5 fill-black" />
            <span>{translate(currentLang, 'seriesWatchOneDayBtn')}</span>
          </button>
        </div>
      ) : (
        <div className="rounded-xl bg-orange-500/15 border border-orange-400/40 px-2.5 py-2 space-y-2">
          <p className="text-[11px] font-semibold text-orange-100 leading-snug">
            {streak > 0
              ? translateVars(currentLang, 'seriesExtendBanner', { next: streak + 1 })
              : translate(currentLang, 'seriesStartBanner')}
          </p>
          <button
            type="button"
            onClick={() => {
              sound.playSFX('coin');
              onWatchVideo();
            }}
            className="w-full py-1.5 px-3 rounded-lg bg-gradient-to-r from-orange-500 to-amber-500 hover:opacity-95 text-black font-extrabold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
          >
            <Play className="w-3.5 h-3.5 fill-black" />
            <span>{translate(currentLang, 'seriesWatchFlameBtn')}</span>
          </button>
        </div>
      )}

      <div className="mt-2 flex items-center justify-between gap-2 flex-wrap">
        <div className="text-[10px] text-emerald-300/90 font-semibold flex items-center gap-1">
          <ShieldCheck className="w-3 h-3 text-emerald-400 shrink-0" />
          <span>{translate(currentLang, 'seriesAutoSaveOn')}</span>
        </div>

        {notifPerm === 'granted' ? (
          <div className="text-[10px] text-emerald-300 font-semibold flex items-center gap-1">
            <BellRing className="w-3 h-3 text-emerald-400 shrink-0" />
            <span>{translate(currentLang, 'seriesRemindersOn')}</span>
          </div>
        ) : notifPerm === 'denied' ? (
          <div className="text-[10px] text-neutral-400 flex items-center gap-1">
            <Bell className="w-3 h-3 text-neutral-500 shrink-0" />
            <span>{translate(currentLang, 'seriesNotifsBlocked')}</span>
          </div>
        ) : notifPerm === 'unsupported' ? (
          <div className="text-[10px] text-neutral-400 flex items-center gap-1">
            <Bell className="w-3 h-3 text-orange-400 shrink-0" />
            <span>{translate(currentLang, 'seriesBellActive')}</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleEnableNotifs}
            className="py-1 px-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-[10px] font-semibold text-orange-200 flex items-center gap-1 cursor-pointer"
          >
            <Bell className="w-3 h-3 text-orange-400 shrink-0" />
            <span>{translate(currentLang, 'seriesEnableReminders')}</span>
          </button>
        )}
      </div>
    </aside>
  );
};
