/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  Flame,
  Globe,
  Heart,
  Lock,
  MessageCircle,
  Play,
  Repeat2,
  Share2,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { MediaItem } from '../types/feed';
import {
  UserAccount,
  WeeklyWatchStatPoint,
  doesPostBelongToAccount,
  storage,
} from '../utils/storage';
import { sanitizeAvatar } from '../utils/avatars';
import { SupportedLang, localizeTitleAndText } from '../utils/i18n';

interface WeeklyWatchStatsD3Props {
  post?: MediaItem | null;
  currentLang?: SupportedLang;
  refreshNonce?: number;
  currentUser?: UserAccount | null;
  compact?: boolean;
  onOpenInFeed?: (post: MediaItem) => void;
  onOpenPublisherProfile?: (author: MediaItem['author']) => void;
  onClose?: () => void;
}

function formatWatchDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '0s';
  const rounded = Math.round(totalSeconds);
  if (rounded < 60) {
    return totalSeconds < 10 ? `${totalSeconds.toFixed(1)}s` : `${rounded}s`;
  }
  const hours = Math.floor(rounded / 3600);
  const mins = Math.floor((rounded % 3600) / 60);
  const secs = rounded % 60;
  if (hours > 0) {
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  return secs > 0 ? `${mins}m ${String(secs).padStart(2, '0')}s` : `${mins}m`;
}

function formatAxisDuration(seconds: number): string {
  if (seconds <= 0) return '0s';
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const mins = Math.floor(seconds / 60);
  const rem = Math.round(seconds % 60);
  return rem === 0 ? `${mins}m` : `${mins}m${rem}`;
}

function formatPublishedDate(createdAt: string | undefined, locale: string): string {
  if (!createdAt) return 'Date inconnue';
  const parsed = new Date(createdAt);
  if (Number.isNaN(parsed.getTime())) return createdAt;
  try {
    return new Intl.DateTimeFormat(locale || 'fr', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(parsed);
  } catch {
    return parsed.toLocaleDateString();
  }
}

export const WeeklyWatchStatsD3: React.FC<WeeklyWatchStatsD3Props> = ({
  post = null,
  currentLang = 'fr',
  refreshNonce = 0,
  currentUser = null,
  compact = false,
  onOpenInFeed,
  onOpenPublisherProfile,
  onClose,
}) => {
  const isFr = currentLang === 'fr';
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(460);
  const [hoveredPoint, setHoveredPoint] = useState<{
    point: WeeklyWatchStatPoint;
    x: number;
    y: number;
  } | null>(null);

  const [liveTick, setLiveTick] = useState<number>(0);

  useEffect(() => {
    const bump = () => setLiveTick((n) => n + 1);
    window.addEventListener('multiscroll_interest_signal', bump);
    window.addEventListener('multiscroll_watch_stats_updated', bump);
    return () => {
      window.removeEventListener('multiscroll_interest_signal', bump);
      window.removeEventListener('multiscroll_watch_stats_updated', bump);
    };
  }, []);

  useEffect(() => {
    const el = chartContainerRef.current;
    if (!el) return;
    const updateWidth = () => {
      const next = Math.max(240, Math.floor(el.clientWidth || 460));
      setContainerWidth((prev) => (Math.abs(prev - next) >= 4 ? next : prev));
    };
    updateWidth();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  const statsBundle = useMemo(() => {
    const points = storage.getWeeklyWatchStats({
      postId: post?.id,
      days: 7,
      locale: currentLang || 'fr',
    });
    const totalSeconds = points.reduce((sum, p) => sum + p.watchSeconds, 0);
    const totalSamples = points.reduce((sum, p) => sum + p.samples, 0);
    const avgPerDaySeconds = points.length > 0 ? totalSeconds / points.length : 0;
    const peakPoint = points.reduce<WeeklyWatchStatPoint | null>(
      (best, p) => (!best || p.watchSeconds > best.watchSeconds ? p : best),
      null
    );

    const profile = storage.getInterestProfile();
    const postMetrics = post
      ? storage.getPostMetrics(post.id, post.likes || 0, Boolean(post.isUserUploaded))
      : null;

    const viewsCount = post
      ? Math.max(
          typeof post.views === 'number' ? post.views : 0,
          post.viewsCount || 0,
          postMetrics?.views || 0
        )
      : 0;
    const completionPct = post
      ? Math.round((profile.completionRatios?.[post.id] || 0) * 100)
      : 0;
    const sessionsCount = post
      ? Math.max(profile.watchSamples?.[post.id] || 0, totalSamples)
      : totalSamples;
    const replaysCount = post ? profile.replayCounts?.[post.id] || 0 : 0;

    return {
      points,
      totalSeconds,
      totalSamples,
      avgPerDaySeconds,
      peakPoint,
      viewsCount,
      completionPct,
      sessionsCount,
      replaysCount,
    };
  }, [post?.id, post?.views, post?.viewsCount, post?.likes, post?.isUserUploaded, currentLang, refreshNonce, liveTick]);

  // Render interactive D3.js weekly watch time chart
  useEffect(() => {
    const svgNode = svgRef.current;
    if (!svgNode) return;

    const { points } = statsBundle;
    const width = Math.max(240, containerWidth);
    const height = compact ? 156 : 194;
    const margin = {
      top: 16,
      right: 14,
      bottom: 28,
      left: 40,
    };
    const innerWidth = Math.max(120, width - margin.left - margin.right);
    const innerHeight = Math.max(60, height - margin.top - margin.bottom);

    const svg = d3.select(svgNode);
    svg.selectAll('*').remove();
    svg
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('width', width)
      .attr('height', height)
      .attr('role', 'img')
      .attr(
        'aria-label',
        isFr
          ? 'Graphique D3.js du temps de visionnage hebdomadaire sur 7 jours'
          : 'D3.js 7-day weekly watch time chart'
      );

    const defs = svg.append('defs');

    const barGradDefault = defs
      .append('linearGradient')
      .attr('id', `ms-d3-bar-cyan-${post?.id || 'all'}`)
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');
    barGradDefault.append('stop').attr('offset', '0%').attr('stop-color', '#22d3ee');
    barGradDefault.append('stop').attr('offset', '100%').attr('stop-color', '#0284c7').attr('stop-opacity', 0.72);

    const barGradHighlight = defs
      .append('linearGradient')
      .attr('id', `ms-d3-bar-amber-${post?.id || 'all'}`)
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');
    barGradHighlight.append('stop').attr('offset', '0%').attr('stop-color', '#fbbf24');
    barGradHighlight.append('stop').attr('offset', '100%').attr('stop-color', '#ea580c').attr('stop-opacity', 0.85);

    const areaGrad = defs
      .append('linearGradient')
      .attr('id', `ms-d3-area-${post?.id || 'all'}`)
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');
    areaGrad.append('stop').attr('offset', '0%').attr('stop-color', '#f97316').attr('stop-opacity', 0.28);
    areaGrad.append('stop').attr('offset', '100%').attr('stop-color', '#f97316').attr('stop-opacity', 0.0);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const maxSec = d3.max(points, (d) => d.watchSeconds) || 0;
    const yMax = Math.max(10, Math.ceil(maxSec * 1.2));

    const xScale = d3
      .scaleBand<string>()
      .domain(points.map((d) => d.dateKey))
      .range([0, innerWidth])
      .padding(0.32);

    const yScale = d3.scaleLinear().domain([0, yMax]).nice(4).range([innerHeight, 0]);

    // Horizontal gridlines
    const yTicks = yScale.ticks(4);
    g.append('g')
      .attr('class', 'd3-grid')
      .selectAll('line')
      .data(yTicks)
      .enter()
      .append('line')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', (d) => yScale(d))
      .attr('y2', (d) => yScale(d))
      .attr('stroke', 'rgba(255,255,255,0.08)')
      .attr('stroke-dasharray', (d) => (d === 0 ? 'none' : '3,3'));

    // Y axis labels
    const yAxis = d3
      .axisLeft(yScale)
      .ticks(4)
      .tickSize(0)
      .tickFormat((v) => formatAxisDuration(Number(v)));

    const yAxisGroup = g.append('g').call(yAxis);
    yAxisGroup.select('.domain').remove();
    yAxisGroup
      .selectAll('text')
      .attr('fill', '#94a3b8')
      .attr('font-size', '10px')
      .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
      .attr('dx', '-4');

    // X axis labels
    const xAxis = d3
      .axisBottom(xScale)
      .tickSize(0)
      .tickFormat((dateKey) => {
        const match = points.find((p) => p.dateKey === dateKey);
        return match ? match.dayLabel : dateKey;
      });

    const xAxisGroup = g.append('g').attr('transform', `translate(0,${innerHeight})`).call(xAxis);
    xAxisGroup.select('.domain').attr('stroke', 'rgba(255,255,255,0.14)');
    xAxisGroup
      .selectAll('text')
      .attr('fill', (dateKey) => {
        const match = points.find((p) => p.dateKey === String(dateKey));
        return match?.isToday ? '#fbbf24' : '#cbd5e1';
      })
      .attr('font-weight', (dateKey) => {
        const match = points.find((p) => p.dateKey === String(dateKey));
        return match?.isToday ? '700' : '500';
      })
      .attr('font-size', '10.5px')
      .attr('dy', '10');

    // Smooth D3 area & trend line
    const areaGen = d3
      .area<WeeklyWatchStatPoint>()
      .x((d) => (xScale(d.dateKey) || 0) + xScale.bandwidth() / 2)
      .y0(innerHeight)
      .y1((d) => yScale(d.watchSeconds))
      .curve(d3.curveMonotoneX);

    const lineGen = d3
      .line<WeeklyWatchStatPoint>()
      .x((d) => (xScale(d.dateKey) || 0) + xScale.bandwidth() / 2)
      .y((d) => yScale(d.watchSeconds))
      .curve(d3.curveMonotoneX);

    if (maxSec > 0) {
      g.append('path')
        .datum(points)
        .attr('fill', `url(#ms-d3-area-${post?.id || 'all'})`)
        .attr('d', areaGen);

      g.append('path')
        .datum(points)
        .attr('fill', 'none')
        .attr('stroke', '#fb923c')
        .attr('stroke-width', 1.75)
        .attr('stroke-opacity', 0.85)
        .attr('d', lineGen);
    }

    const peakDateKey = statsBundle.peakPoint && statsBundle.peakPoint.watchSeconds > 0
      ? statsBundle.peakPoint.dateKey
      : null;

    // Bars with smooth D3 transition
    const bars = g
      .selectAll<SVGRectElement, WeeklyWatchStatPoint>('rect.watch-bar')
      .data(points, (d) => d.dateKey)
      .enter()
      .append('rect')
      .attr('class', 'watch-bar')
      .attr('x', (d) => xScale(d.dateKey) || 0)
      .attr('width', xScale.bandwidth())
      .attr('y', innerHeight)
      .attr('height', 0)
      .attr('rx', 5)
      .attr('ry', 5)
      .attr('fill', (d) => {
        if (d.watchSeconds <= 0) return 'rgba(255,255,255,0.08)';
        if (d.isToday || d.dateKey === peakDateKey) {
          return `url(#ms-d3-bar-amber-${post?.id || 'all'})`;
        }
        return `url(#ms-d3-bar-cyan-${post?.id || 'all'})`;
      });

    bars
      .transition()
      .duration(420)
      .ease(d3.easeCubicOut)
      .attr('y', (d) => (d.watchSeconds > 0 ? Math.min(innerHeight - 4, yScale(d.watchSeconds)) : innerHeight - 3))
      .attr('height', (d) =>
        d.watchSeconds > 0 ? Math.max(4, innerHeight - yScale(d.watchSeconds)) : 3
      );

    // Trend nodes on active days
    g.selectAll('circle.watch-node')
      .data(points.filter((d) => d.watchSeconds > 0))
      .enter()
      .append('circle')
      .attr('class', 'watch-node')
      .attr('cx', (d) => (xScale(d.dateKey) || 0) + xScale.bandwidth() / 2)
      .attr('cy', (d) => yScale(d.watchSeconds))
      .attr('r', 3.5)
      .attr('fill', (d) => (d.isToday || d.dateKey === peakDateKey ? '#fde68a' : '#a5f3fc'))
      .attr('stroke', '#09090b')
      .attr('stroke-width', 1.5);

    // Interactive invisible hit targets for tooltips
    g.selectAll<SVGRectElement, WeeklyWatchStatPoint>('rect.watch-hit')
      .data(points, (d) => d.dateKey)
      .enter()
      .append('rect')
      .attr('class', 'watch-hit')
      .attr('x', (d) => (xScale(d.dateKey) || 0) - 4)
      .attr('width', xScale.bandwidth() + 8)
      .attr('y', 0)
      .attr('height', innerHeight)
      .attr('fill', 'transparent')
      .style('cursor', 'pointer')
      .on('mouseenter', (_event, d) => {
        const cx = margin.left + (xScale(d.dateKey) || 0) + xScale.bandwidth() / 2;
        const cy = margin.top + Math.max(12, yScale(d.watchSeconds));
        setHoveredPoint({ point: d, x: cx, y: cy });
      })
      .on('click', (_event, d) => {
        const cx = margin.left + (xScale(d.dateKey) || 0) + xScale.bandwidth() / 2;
        const cy = margin.top + Math.max(12, yScale(d.watchSeconds));
        setHoveredPoint({ point: d, x: cx, y: cy });
      })
      .on('mouseleave', () => {
        setHoveredPoint(null);
      });
  }, [statsBundle, containerWidth, compact, isFr, post?.id]);

  const isOwnContent = post ? doesPostBelongToAccount(post, currentUser) : false;
  const publisherAvatar = post ? sanitizeAvatar(post.author?.avatar) : '';
  const publisherName = post?.author?.name || (isFr ? 'Créateur' : 'Creator');
  const publisherUsername = post?.author?.username || '';
  const visibility = post?.visibility || 'public';

  return (
    <div className="rounded-2xl bg-neutral-950/90 border border-cyan-500/25 p-3.5 sm:p-4 space-y-3 shadow-lg">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-gradient-to-br from-orange-500/25 to-cyan-500/25 border border-orange-400/35 text-orange-300 shrink-0">
              <BarChart3 className="w-3.5 h-3.5" />
            </span>
            <h4 className="text-xs sm:text-sm font-extrabold text-white tracking-tight">
              {post
                ? isFr
                  ? 'Statistiques hebdomadaires du contenu'
                  : 'Weekly Content Watch Statistics'
                : isFr
                ? 'Temps de visionnage hebdomadaire (7 jours)'
                : 'Weekly Watch Time (7 days)'}
            </h4>
            <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/30 text-[10px] font-mono font-bold text-cyan-300">
              D3.js · 7j
            </span>
          </div>
          {post && (
            <p className="text-[11px] text-slate-300 mt-1 truncate">
              {post.title?.trim()
                ? localizeTitleAndText(post.title, currentLang)
                : isFr
                ? 'Publication vidéo / média'
                : 'Published media'}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {post && onOpenInFeed && (
            <button
              type="button"
              onClick={() => onOpenInFeed(post)}
              className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-black text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-all shadow-sm"
            >
              <Play className="w-3 h-3 fill-black" />
              <span>{isFr ? 'Ouvrir dans le feed' : 'Open in feed'}</span>
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={isFr ? 'Fermer les statistiques' : 'Close statistics'}
              className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Who Published This Content ("Qui a publié son contenu") */}
      {post && (
        <div className="p-3 rounded-xl bg-neutral-900/90 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => onOpenPublisherProfile && post.author && onOpenPublisherProfile(post.author)}
              className="relative shrink-0 cursor-pointer group"
              title={publisherUsername ? `@${publisherUsername}` : publisherName}
            >
              <img
                src={publisherAvatar}
                alt={publisherName}
                className="w-10 h-10 rounded-full object-cover border border-orange-400/50 group-hover:border-orange-300 transition-colors"
              />
              {post.author?.verified && (
                <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-cyan-500 text-black flex items-center justify-center border border-neutral-950">
                  <CheckCircle2 className="w-2.5 h-2.5" />
                </span>
              )}
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
                  {isFr ? 'Publié par :' : 'Published by:'}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenPublisherProfile && post.author && onOpenPublisherProfile(post.author)}
                  className="text-xs font-extrabold text-white hover:text-orange-300 transition-colors truncate cursor-pointer"
                >
                  {publisherName}
                </button>
                {publisherUsername && (
                  <span className="text-[11px] font-mono text-orange-300/90 truncate">
                    @{publisherUsername}
                  </span>
                )}
                {isOwnContent && (
                  <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 text-[10px] font-bold inline-flex items-center gap-1">
                    <UserCheck className="w-2.5 h-2.5" />
                    <span>{isFr ? 'Votre compte' : 'Your account'}</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2.5 flex-wrap text-[10px] text-slate-400 mt-1">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-cyan-400" />
                  <span>{formatPublishedDate(post.createdAt, currentLang)}</span>
                </span>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/50 border border-white/10 text-slate-200">
                  {visibility === 'public' ? (
                    <Globe className="w-2.5 h-2.5 text-emerald-400" />
                  ) : visibility === 'friends' ? (
                    <Users className="w-2.5 h-2.5 text-cyan-400" />
                  ) : visibility === 'subscribers' ? (
                    <ShieldCheck className="w-2.5 h-2.5 text-amber-400" />
                  ) : (
                    <Lock className="w-2.5 h-2.5 text-rose-400" />
                  )}
                  <span className="capitalize">
                    {visibility === 'public'
                      ? isFr
                        ? 'Public'
                        : 'Public'
                      : visibility === 'friends'
                      ? isFr
                        ? 'Amis'
                        : 'Friends'
                      : visibility === 'subscribers'
                      ? isFr
                        ? 'Abonnés'
                        : 'Subscribers'
                      : isFr
                      ? 'Privé'
                      : 'Private'}
                  </span>
                </span>
                {post.author?.authorUid && (
                  <span className="text-[9px] font-mono text-slate-500">
                    ID {post.author.authorUid.slice(0, 8)}
                  </span>
                )}
              </div>
            </div>
          </div>

          {post.remixedFrom && (
            <div className="text-[10px] text-amber-300 bg-amber-500/10 border border-amber-400/25 rounded-lg px-2 py-1 shrink-0">
              {isFr ? 'Remix de' : 'Remix of'} @{post.remixedFrom.authorUsername}
            </div>
          )}
        </div>
      )}

      {/* Weekly KPI Strip */}
      <div className="grid grid-cols-3 gap-2">
        <div className="p-2.5 rounded-xl bg-black/50 border border-white/10">
          <div className="flex items-center gap-1 text-[10px] text-slate-400">
            <Clock className="w-3 h-3 text-orange-400" />
            <span>{isFr ? 'Visionnage 7j' : '7d Watch Time'}</span>
          </div>
          <div className="text-sm sm:text-base font-black text-white tabular-nums mt-0.5">
            {formatWatchDuration(statsBundle.totalSeconds)}
          </div>
        </div>
        <div className="p-2.5 rounded-xl bg-black/50 border border-white/10">
          <div className="flex items-center gap-1 text-[10px] text-slate-400">
            <BarChart3 className="w-3 h-3 text-cyan-400" />
            <span>{isFr ? 'Moyenne / jour' : 'Avg / day'}</span>
          </div>
          <div className="text-sm sm:text-base font-black text-white tabular-nums mt-0.5">
            {formatWatchDuration(statsBundle.avgPerDaySeconds)}
          </div>
        </div>
        <div className="p-2.5 rounded-xl bg-black/50 border border-white/10">
          <div className="flex items-center gap-1 text-[10px] text-slate-400">
            <Flame className="w-3 h-3 text-amber-400" />
            <span>{isFr ? 'Pic hebdo' : 'Weekly Peak'}</span>
          </div>
          <div className="text-sm sm:text-base font-black text-amber-300 tabular-nums mt-0.5 truncate">
            {statsBundle.peakPoint && statsBundle.peakPoint.watchSeconds > 0
              ? `${formatWatchDuration(statsBundle.peakPoint.watchSeconds)} (${statsBundle.peakPoint.dayLabel})`
              : '0s'}
          </div>
        </div>
      </div>

      {/* D3.js SVG Chart Container */}
      <div
        ref={chartContainerRef}
        className="relative w-full rounded-xl bg-black/55 border border-white/10 pt-2 pb-1 px-1 overflow-hidden"
      >
        <svg ref={svgRef} className="block w-full select-none" />

        {hoveredPoint && (
          <div
            style={{
              left: `${Math.min(Math.max(hoveredPoint.x, 76), Math.max(76, containerWidth - 76))}px`,
              top: `${Math.max(8, hoveredPoint.y - 46)}px`,
            }}
            className="pointer-events-none absolute -translate-x-1/2 z-20 px-2.5 py-1.5 rounded-lg bg-neutral-900/95 border border-orange-400/45 shadow-xl text-center whitespace-nowrap"
          >
            <div className="text-[10px] text-slate-300 font-semibold capitalize">
              {hoveredPoint.point.fullDateLabel}
            </div>
            <div className="text-xs font-extrabold text-orange-300 tabular-nums">
              {formatWatchDuration(hoveredPoint.point.watchSeconds)}
              {hoveredPoint.point.samples > 0 && (
                <span className="text-[10px] font-normal text-slate-400 ml-1.5">
                  · {hoveredPoint.point.samples}{' '}
                  {hoveredPoint.point.samples > 1 ? 'sessions' : 'session'}
                </span>
              )}
            </div>
          </div>
        )}

        {statsBundle.totalSeconds === 0 && (
          <div className="px-3 pb-2 text-center text-[11px] text-slate-400">
            {post
              ? isFr
                ? 'Regardez ce contenu pour enregistrer son temps de visionnage en temps réel.'
                : 'Watch this content to record real-time watch duration.'
              : isFr
              ? 'Visionnez des vidéos dans le feed ou vos publications pour alimenter la courbe.'
              : 'Watch videos in the feed or your posts to populate this weekly chart.'}
          </div>
        )}
      </div>

      {/* Per-Post Real Engagement Breakdown */}
      {post && (
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-center">
          <div className="p-2 rounded-xl bg-neutral-900/80 border border-white/10">
            <div className="text-xs font-black text-white tabular-nums flex items-center justify-center gap-1">
              <Eye className="w-3 h-3 text-cyan-400" />
              <span>{storage.formatViews(statsBundle.viewsCount)}</span>
            </div>
            <div className="text-[10px] text-slate-400">{isFr ? 'Vues' : 'Views'}</div>
          </div>
          <div className="p-2 rounded-xl bg-neutral-900/80 border border-white/10">
            <div className="text-xs font-black text-emerald-300 tabular-nums">
              {statsBundle.completionPct}%
            </div>
            <div className="text-[10px] text-slate-400">{isFr ? 'Complétion' : 'Completion'}</div>
          </div>
          <div className="p-2 rounded-xl bg-neutral-900/80 border border-white/10">
            <div className="text-xs font-black text-white tabular-nums flex items-center justify-center gap-1">
              <Heart className="w-3 h-3 text-orange-400 fill-orange-400" />
              <span>{post.likes || 0}</span>
            </div>
            <div className="text-[10px] text-slate-400">{isFr ? "J'aime" : 'Likes'}</div>
          </div>
          <div className="p-2 rounded-xl bg-neutral-900/80 border border-white/10">
            <div className="text-xs font-black text-white tabular-nums flex items-center justify-center gap-1">
              <MessageCircle className="w-3 h-3 text-slate-300" />
              <span>{post.commentsCount || 0}</span>
            </div>
            <div className="text-[10px] text-slate-400">{isFr ? 'Coms' : 'Comments'}</div>
          </div>
          <div className="p-2 rounded-xl bg-neutral-900/80 border border-white/10">
            <div className="text-xs font-black text-white tabular-nums flex items-center justify-center gap-1">
              <Share2 className="w-3 h-3 text-sky-400" />
              <span>{post.sharesCount || 0}</span>
            </div>
            <div className="text-[10px] text-slate-400">{isFr ? 'Partages' : 'Shares'}</div>
          </div>
          <div className="p-2 rounded-xl bg-neutral-900/80 border border-white/10">
            <div className="text-xs font-black text-amber-300 tabular-nums flex items-center justify-center gap-1">
              <Repeat2 className="w-3 h-3 text-amber-400" />
              <span>{statsBundle.sessionsCount}</span>
            </div>
            <div className="text-[10px] text-slate-400">
              {statsBundle.replaysCount > 0
                ? `${isFr ? 'Relectures' : 'Replays'}: ${statsBundle.replaysCount}`
                : isFr
                ? 'Vues temps'
                : 'Sessions'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
