/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const reportedKeys = new Set<string>();
let sessionReportCount = 0;
const MAX_REPORTS_PER_SESSION = 8;

function sanitizeErrorString(raw: unknown, maxLen: number): string {
  const txt = String(raw || '')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[EMAIL]')
    .trim();
  return txt.slice(0, maxLen);
}

export function reportClientError(params: {
  message: string;
  stack?: string;
  level?: 'error' | 'warn';
  route?: string;
}): void {
  if (typeof window === 'undefined' || sessionReportCount >= MAX_REPORTS_PER_SESSION) {
    return;
  }

  const message = sanitizeErrorString(params.message, 600);
  if (!message) return;
  const dedupeKey = message.slice(0, 140);
  if (reportedKeys.has(dedupeKey)) return;

  reportedKeys.add(dedupeKey);
  sessionReportCount += 1;

  const payload = {
    source: 'client',
    level: params.level || 'error',
    message,
    stack: params.stack ? sanitizeErrorString(params.stack, 2000) : undefined,
    route: params.route || `${window.location.pathname}${window.location.search}`.slice(0, 200),
  };

  try {
    const body = JSON.stringify(payload);
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: 'application/json' });
      navigator.sendBeacon('/api/telemetry/error', blob);
      return;
    }
    void fetch('/api/telemetry/error', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // never throw from error telemetry
  }
}

export function installGlobalErrorTelemetry(): void {
  if (typeof window === 'undefined') return;
  if ((window as { __msErrorTelemetryInstalled?: boolean }).__msErrorTelemetryInstalled) return;
  (window as { __msErrorTelemetryInstalled?: boolean }).__msErrorTelemetryInstalled = true;

  window.addEventListener('error', (event) => {
    const msg = event.error?.message || event.message || 'Unhandled window error';
    reportClientError({
      message: msg,
      stack: event.error?.stack || `${event.filename || ''}:${event.lineno || 0}`,
      level: 'error',
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const msg =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
        ? reason
        : 'Unhandled Promise rejection';
    reportClientError({
      message: msg,
      stack: reason instanceof Error ? reason.stack : undefined,
      level: 'error',
    });
  });
}
