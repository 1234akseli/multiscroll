import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { getSavedLanguage, translate } from '../utils/i18n';
import { reportClientError } from '../utils/errorReporter';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const lang = getSavedLanguage();
    const msg =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
        ? error
        : translate(lang, 'errUnexpectedDefault');
    return { hasError: true, errorMessage: msg };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('MultiScroll ErrorBoundary:', error, info);
    reportClientError({
      message: error instanceof Error ? error.message : String(error || 'React ErrorBoundary'),
      stack: error instanceof Error ? error.stack : info?.componentStack || undefined,
      level: 'error',
    });
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleSoftReset = () => {
    try {
      const keysToClear = [
        'multiscroll_feed_cache_v1',
        'multiscroll_scroll_anchor_v1',
      ];
      keysToClear.forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore storage failure
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const lang = getSavedLanguage();

    return (
      <div className="min-h-dvh w-full bg-[#050506] text-white flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-3xl bg-neutral-950 border border-orange-500/35 p-6 shadow-2xl space-y-4 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-orange-500/15 border border-orange-400/40 flex items-center justify-center text-orange-400">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-extrabold text-white">
              {translate(lang, 'errBoundaryTitle')}
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              {translate(lang, 'errBoundaryDesc')}
            </p>
            {this.state.errorMessage && (
              <p className="text-[11px] font-mono text-orange-300/80 bg-black/50 border border-white/10 rounded-xl px-3 py-2 break-words">
                {this.state.errorMessage.slice(0, 180)}
              </p>
            )}
          </div>
          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 text-black text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{translate(lang, 'errBoundaryReloadBtn')}</span>
            </button>
            <button
              type="button"
              onClick={this.handleSoftReset}
              className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-slate-200 cursor-pointer"
            >
              {translate(lang, 'errBoundaryRepairBtn')}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
