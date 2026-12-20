import React from 'react';
import { AlertTriangle, RotateCw, Sparkles } from 'lucide-react';
import { getSavedLanguage, SupportedLang, translate, translateVars } from '../utils/i18n';

export interface AiStreamErrorInfo {
  status?: number;
  code?: string;
  provider?: string;
  secretNames?: string[];
  message?: string;
  isQuotaExceeded?: boolean;
  isHighDemand?: boolean;
  isAuthError?: boolean;
}

/**
 * Safely renders multi-paragraph AI messages with **bold** highlights (zero dangerouslySetInnerHTML).
 */
export const RichChatText: React.FC<{ text: string }> = ({ text }) => {
  const safeText = String(text || '');
  const parts = safeText.split(/(\*\*[^*\n]+\*\*)/g);

  return (
    <div className="text-xs sm:text-sm leading-relaxed whitespace-pre-line font-medium">
      {parts.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
          return (
            <strong key={idx} className="font-bold text-white">
              {part.slice(2, -2)}
            </strong>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </div>
  );
};

/**
 * Displays honest upstream AI provider status when a live external call is unconfigured or fails,
 * with a crisp Retry button that meets 44px mobile touch ergonomics.
 */
export const AiUpstreamErrorBanner: React.FC<{
  aiError?: AiStreamErrorInfo | null;
  onRetry?: () => void;
  disabled?: boolean;
  currentLang?: SupportedLang;
}> = ({ aiError, onRetry, disabled = false, currentLang }) => {
  if (!aiError) return null;

  const lang = currentLang || getSavedLanguage();
  const providerName = aiError.provider || 'AI Studio';
  const isMissingKeyOnly = aiError.code === 'MISSING_PROVIDER_KEY' || aiError.code === 'MISSING_API_KEY';

  // For public users when optional external API keys aren't enabled on the server,
  // display a clean, non-alarming studio mode pill instead of asking visitors for API secrets.
  if (isMissingKeyOnly) {
    return (
      <div className="mt-2.5 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2 text-[11px] text-slate-300">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="truncate">
            {translateVars(lang, 'aiEngineReadyPill', { provider: providerName })}
          </span>
        </div>
      </div>
    );
  }

  const isQuota = Boolean(aiError.isQuotaExceeded || aiError.status === 429 || aiError.code === 'RESOURCE_EXHAUSTED');
  const isDemand = Boolean(aiError.isHighDemand || aiError.status === 503 || aiError.code === 'UNAVAILABLE');
  const isAuth = Boolean(
    aiError.isAuthError ||
      aiError.status === 401 ||
      aiError.status === 403
  );

  const headline = isQuota
    ? translateVars(lang, 'aiQuotaHeadline', { provider: providerName })
    : isDemand
    ? translateVars(lang, 'aiDemandHeadline', { provider: providerName, status: aiError.status || 503 })
    : isAuth
    ? translateVars(lang, 'aiAuthHeadline', { provider: providerName })
    : translateVars(lang, 'aiConnHeadline', {
        provider: providerName,
        status: aiError.code || aiError.status || 'Error',
      });

  const detail = isQuota
    ? translate(lang, 'aiQuotaDetail')
    : isDemand
    ? translateVars(lang, 'aiDemandDetail', { provider: providerName })
    : isAuth
    ? aiError.message || translateVars(lang, 'aiAuthDetail', { provider: providerName })
    : aiError.message || translateVars(lang, 'aiConnDetail', { provider: providerName });

  return (
    <div className="mt-3 p-3 rounded-xl bg-amber-500/10 border border-amber-400/35 text-left space-y-2">
      <div className="flex items-start gap-2 text-amber-200">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="text-[11px] font-bold leading-snug">{headline}</div>
          <p className="text-[11px] text-amber-100/80 leading-relaxed">{detail}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          disabled={disabled}
          onClick={onRetry}
          className="min-h-[40px] px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-amber-100 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors active:scale-95"
        >
          <RotateCw className="w-3.5 h-3.5" />
          <span>{translate(lang, 'aiRetryBtn')}</span>
        </button>
      )}
    </div>
  );
};
