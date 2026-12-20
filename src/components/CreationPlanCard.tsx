import React, { useState } from 'react';
import {
  Rocket,
  Edit3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Box,
  Bot
} from 'lucide-react';
import { AICreationPlan } from '../types/ai';
import { SupportedLang, translate, translateVars } from '../utils/i18n';

interface CreationPlanCardProps {
  plan: AICreationPlan;
  onValidatePlan: (plan: AICreationPlan) => void;
  onModifyPlan?: (plan: AICreationPlan) => void;
  currentLang?: SupportedLang;
  isBuilding?: boolean;
}

export const CreationPlanCard: React.FC<CreationPlanCardProps> = ({
  plan,
  onValidatePlan,
  onModifyPlan,
  currentLang = 'fr',
  isBuilding = false,
}) => {
  const [showSteps, setShowSteps] = useState<boolean>(true);

  const modeBadge =
    plan.mode === 'game'
      ? translate(currentLang, 'planModeGame')
      : plan.mode === 'app'
      ? translate(currentLang, 'planModeApp')
      : translate(currentLang, 'planModeFilter');
  const modeColor =
    plan.mode === 'game'
      ? 'from-orange-500/20 to-amber-500/20 border-orange-500/40 text-orange-200'
      : plan.mode === 'app'
      ? 'from-cyan-500/20 to-blue-500/20 border-cyan-500/40 text-cyan-200'
      : 'from-fuchsia-500/20 to-pink-500/20 border-fuchsia-500/40 text-fuchsia-200';

  const btnGradient =
    plan.mode === 'game'
      ? 'from-emerald-500 via-teal-500 to-emerald-600 hover:from-emerald-400 hover:to-teal-500 shadow-emerald-500/25'
      : plan.mode === 'app'
      ? 'from-cyan-500 via-blue-600 to-indigo-600 hover:from-cyan-400 hover:to-blue-500 shadow-cyan-500/25'
      : 'from-fuchsia-500 via-rose-500 to-orange-500 hover:from-fuchsia-400 hover:to-rose-500 shadow-fuchsia-500/25';

  return (
    <div className="mt-3 p-3.5 sm:p-4 rounded-2xl bg-neutral-900/95 border border-white/15 shadow-xl text-left space-y-3">
      {/* Header with Title & Badges */}
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide uppercase border bg-gradient-to-r ${modeColor}`}
            >
              {translateVars(currentLang, 'planBadgePrefix', { mode: modeBadge })}
            </span>
            {plan.is3dBeta && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide uppercase border bg-gradient-to-r from-purple-500/20 to-pink-500/20 border-purple-400 text-purple-200 flex items-center gap-1">
                <Box className="w-3 h-3 text-purple-300" />
                <span>{translate(currentLang, 'plan3dRenderBadge')}</span>
              </span>
            )}
          </div>
          <h4 className="text-sm sm:text-base font-bold text-white truncate drop-shadow">
            {plan.title}
          </h4>
        </div>
      </div>

      {/* Concept Summary */}
      <p className="text-xs text-slate-300 leading-relaxed bg-black/40 p-2.5 rounded-xl border border-white/5">
        {plan.conceptSummary}
      </p>

      {/* Features preview */}
      {plan.features && plan.features.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-amber-400" />
            <span>{translate(currentLang, 'planFeaturesTitle')}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {plan.features.map((feat, idx) => (
              <div
                key={idx}
                className="flex items-center gap-1.5 text-[11px] text-slate-200 bg-white/5 px-2 py-1 rounded-lg border border-white/5"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">{feat}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Collapsible 6-AI Steps */}
      {plan.steps && plan.steps.length > 0 && (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowSteps((v) => !v)}
            className="w-full min-h-[44px] py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-1.5">
              <Bot className="w-3.5 h-3.5 text-cyan-400" />
              <span>{translateVars(currentLang, 'planArchDetailsBtn', { n: plan.steps.length })}</span>
            </div>
            {showSteps ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </button>

          {showSteps && (
            <div className="mt-2 space-y-1.5 animate-fadeIn">
              {plan.steps.map((st, sIdx) => (
                <div
                  key={sIdx}
                  className="p-2 rounded-xl bg-black/60 border border-white/10 text-[11px] flex items-start gap-2"
                >
                  <span
                    className="w-2 h-2 rounded-full mt-1.5 shrink-0"
                    style={{ backgroundColor: st.color }}
                  />
                  <div className="min-w-0">
                    <span className="font-bold text-white">
                      {st.ai}{' '}
                      <span className="text-[10px] text-slate-400 font-normal">· {st.role}</span>
                    </span>
                    <p className="text-slate-300 text-[11px] mt-0.5 leading-tight">
                      {st.contribution}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Action Buttons: Validate & Build OR Modify */}
      <div className="pt-2 flex flex-col sm:flex-row items-center gap-2">
        <button
          type="button"
          disabled={isBuilding}
          onClick={() => onValidatePlan(plan)}
          className={`w-full sm:flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-gradient-to-r ${btnGradient} text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all cursor-pointer disabled:opacity-50`}
        >
          <Rocket className="w-4 h-4" />
          <span>{translate(currentLang, 'planValidateLaunchBtn')}</span>
        </button>

        {onModifyPlan && (
          <button
            type="button"
            disabled={isBuilding}
            onClick={() => onModifyPlan(plan)}
            className="w-full sm:w-auto min-h-[44px] py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors active:scale-95"
          >
            <Edit3 className="w-3.5 h-3.5 text-slate-400" />
            <span>{translate(currentLang, 'planAdjustBtn')}</span>
          </button>
        )}
      </div>
    </div>
  );
};
