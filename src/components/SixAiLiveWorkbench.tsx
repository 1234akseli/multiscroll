import React, { useState } from 'react';
import { Bot, CheckCircle2, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import { SupportedLang, translate, translateVars } from '../utils/i18n';

export interface SixAiContributionItem {
  modelId: string;
  name: string;
  role: string;
  color: string;
  text: string;
  providerBackend?: string;
}

interface SixAiLiveWorkbenchProps {
  mode: 'live' | 'summary';
  contributions: SixAiContributionItem[];
  activeAIIndex?: number;
  progress?: number;
  liveTexts?: Record<number, string>;
  doneIndices?: number[];
  accentTheme?: 'orange' | 'cyan' | 'rose';
  groundingSources?: { title: string; uri: string }[];
  sourcesLabel?: string;
  defaultOpen?: boolean;
  currentLang?: SupportedLang;
}

export const SixAiLiveWorkbench: React.FC<SixAiLiveWorkbenchProps> = ({
  mode,
  contributions,
  activeAIIndex = 0,
  progress = 0,
  liveTexts = {},
  doneIndices = [],
  accentTheme = 'cyan',
  groundingSources = [],
  sourcesLabel = 'Sources',
  defaultOpen = false,
  currentLang = 'fr',
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(defaultOpen);

  const themeColors =
    accentTheme === 'orange'
      ? {
          bar: 'from-orange-400 to-amber-400',
          badgeBg: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
          icon: 'text-orange-400',
          runningBorder: 'border-orange-400/70 bg-orange-500/15',
          roleText: 'text-orange-300',
        }
      : accentTheme === 'rose'
      ? {
          bar: 'from-orange-400 to-rose-400',
          badgeBg: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
          icon: 'text-rose-400',
          runningBorder: 'border-rose-400/70 bg-rose-500/15',
          roleText: 'text-rose-300',
        }
      : {
          bar: 'from-cyan-400 to-blue-400',
          badgeBg: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
          icon: 'text-cyan-400',
          runningBorder: 'border-cyan-400/70 bg-cyan-500/15',
          roleText: 'text-cyan-300',
        };

  if (mode === 'live') {
    const completedCount = doneIndices.length;
    return (
      <div className="w-full max-w-xl bg-neutral-800/95 border border-white/15 rounded-2xl p-3.5 sm:p-4 text-xs text-slate-200 space-y-3 shadow-xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Loader2 className={`w-4 h-4 animate-spin shrink-0 ${themeColors.icon}`} />
            <span className="font-bold text-white truncate">
              {translateVars(currentLang, 'sixAiLiveCollabLabel', { done: completedCount })}
            </span>
          </div>
          <span className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-full border tabular-nums shrink-0 ${themeColors.badgeBg}`}>
            {Math.min(100, Math.max(0, Math.round(progress)))}%
          </span>
        </div>

        <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
          <div
            className={`h-full bg-gradient-to-r ${themeColors.bar} transition-all duration-200`}
            style={{ width: `${Math.min(100, Math.max(4, progress))}%` }}
          />
        </div>

        <div className="space-y-1.5">
          {contributions.slice(0, 6).map((c, idx) => {
            const isDone = doneIndices.includes(idx) || idx < activeAIIndex;
            const isRunning = !isDone && idx === activeAIIndex;
            const stageOutput =
              liveTexts[idx] ||
              (isDone
                ? c.text
                : isRunning
                ? translateVars(currentLang, 'sixAiWorkingOn', { role: c.role.toLowerCase() })
                : translate(currentLang, 'sixAiWaitingQueue'));

            return (
              <div
                key={c.modelId || idx}
                className={`px-2.5 py-2 rounded-xl border transition-all flex items-start gap-2.5 ${
                  isRunning
                    ? themeColors.runningBorder
                    : isDone
                    ? 'bg-emerald-500/10 border-emerald-500/30'
                    : 'bg-white/[0.02] border-white/10 opacity-60'
                }`}
              >
                <span
                  className="w-4 h-4 rounded-full mt-0.5 shrink-0 flex items-center justify-center text-[9px] font-bold text-black"
                  style={{ backgroundColor: c.color }}
                >
                  {isDone ? '✓' : idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-bold text-white text-[11px] truncate">
                      {c.name} · <span className={themeColors.roleText}>{c.role}</span>
                    </span>
                    <span className={`text-[9px] font-mono shrink-0 ${isDone ? 'text-emerald-300' : isRunning ? 'text-amber-300' : 'text-slate-500'}`}>
                      {isDone
                        ? translate(currentLang, 'sixAiStatusDone')
                        : isRunning
                        ? translate(currentLang, 'sixAiStatusRunning')
                        : translate(currentLang, 'sixAiStatusQueue')}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-300 leading-snug mt-0.5 line-clamp-2">
                    {stageOutput}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-white/[0.03] border border-white/10 overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="w-full px-3 py-2 text-[11px] font-bold text-slate-200 flex items-center justify-between gap-2 hover:bg-white/[0.04] transition-colors cursor-pointer min-h-[40px]"
      >
        <span className="flex items-center gap-1.5 min-w-0">
          <Bot className={`w-3.5 h-3.5 shrink-0 ${themeColors.icon}`} />
          <span className="truncate">{translate(currentLang, 'sixAiSummaryHeader')}</span>
        </span>
        <span className="flex items-center gap-1.5 shrink-0">
          <span className="hidden sm:flex items-center gap-1">
            {contributions.slice(0, 6).map((c) => (
              <span
                key={c.modelId}
                title={`${c.name} — ${c.role}`}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/25 text-[9px] font-semibold text-emerald-200"
              >
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: c.color }} />
                <span>{c.name.split(' ')[0]}</span>
              </span>
            ))}
          </span>
          {isOpen ? <ChevronUp className="w-3.5 h-3.5 text-slate-400" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-400" />}
        </span>
      </button>

      {isOpen && (
        <div className="px-3 pb-3 pt-2 space-y-2 border-t border-white/10">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {contributions.map((c, idx) => (
              <div
                key={c.modelId || idx}
                className="p-2 rounded-lg bg-white/5 border border-white/10 text-[10px] text-slate-300 flex items-start gap-2"
              >
                <span
                  className="w-4 h-4 rounded-full mt-0.5 shrink-0 flex items-center justify-center text-[9px] font-bold text-black"
                  style={{ backgroundColor: c.color }}
                >
                  {idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-white truncate">
                      {c.name} · <span className={themeColors.roleText}>{c.role}</span>
                    </span>
                    <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                  </div>
                  <span className="text-slate-300 text-[9px] leading-snug block mt-0.5">
                    {c.text}
                  </span>
                  {c.providerBackend && (
                    <span className="text-[8px] font-mono text-emerald-300/80 block mt-0.5 truncate">
                      {c.providerBackend}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {groundingSources && groundingSources.length > 0 && (
            <div className="pt-1 flex flex-wrap gap-1.5 items-center text-[9px] text-slate-400">
              <span className={`font-semibold ${themeColors.roleText}`}>{sourcesLabel}</span>
              {groundingSources.slice(0, 3).map((src, sIdx) => (
                <a
                  key={sIdx}
                  href={src.uri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 text-cyan-200 underline truncate max-w-[180px]"
                >
                  {src.title}
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
