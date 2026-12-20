/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import vm from 'node:vm';

export interface SandboxAuditResult {
  passed: boolean;
  warnings: string[];
  criticalError?: string;
  checksRun: number;
}

/**
 * Performs comprehensive pre-publish static & syntax verification on generated Games, Apps, and 3D Filters.
 */
export function auditCreationBeforePublish(params: {
  mode: 'game' | 'app' | 'filter';
  html?: string;
  filterConfig?: Record<string, any>;
}): SandboxAuditResult {
  const warnings: string[] = [];
  let checksRun = 0;

  if (params.mode === 'filter') {
    checksRun = 4;
    const cfg = params.filterConfig || {};
    if (!cfg.filterName || String(cfg.filterName).trim().length < 2) {
      warnings.push('Filter name missing or too short');
    }
    if (cfg.is3dBeta && !cfg.threeDFilterPreset) {
      warnings.push('3D preset normalized automatically');
    }
    return { passed: true, warnings, checksRun };
  }

  const html = String(params.html || '');
  checksRun++;
  if (html.trim().length < 150) {
    return { passed: false, warnings, criticalError: 'HTML output too small to be functional.', checksRun };
  }

  // Check balanced script tags & syntax
  const scriptMatches = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)];
  checksRun++;
  if (scriptMatches.length === 0) {
    return { passed: false, warnings, criticalError: 'No executable <script> block detected.', checksRun };
  }

  for (const m of scriptMatches) {
    const code = (m[1] || '').trim();
    if (!code) continue;
    checksRun++;
    try {
      new vm.Script(code);
    } catch (err: any) {
      return {
        passed: false,
        warnings,
        criticalError: `SyntaxError in <script>: ${err?.message || err}`,
        checksRun,
      };
    }
  }

  // Check interactive handlers exist
  checksRun++;
  const hasInteractivity =
    /addEventListener|onclick=|oninput=|onchange=|onpointerdown=|requestAnimationFrame|<button|<input|<select/i.test(
      html
    );
  if (!hasInteractivity) {
    return { passed: false, warnings, criticalError: 'No interactive event handlers or UI controls found.', checksRun };
  }

  // Cross-check getElementById references against declared id="..." attributes
  checksRun++;
  const declaredIds = new Set([...html.matchAll(/\bid=["']([^"']+)["']/gi)].map((m) => m[1]));
  const referencedIds = [...html.matchAll(/getElementById\(\s*["']([^"']+)["']\s*\)/gi)].map((m) => m[1]);
  const missingIds = referencedIds.filter((id) => !declaredIds.has(id) && id !== 'multiscroll-6ai-badge');
  if (missingIds.length > 2) {
    warnings.push(`Dynamically created or missing DOM IDs: ${missingIds.slice(0, 3).join(', ')}`);
  }

  // Check for unsafe external blocking script URLs (allow self-hosted /vendor/ scripts)
  checksRun++;
  const externalScripts = [...html.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)]
    .map((m) => m[1])
    .filter((src) => !src.startsWith('/vendor/') && !src.includes('/vendor/three.global.js'));
  if (externalScripts.some((src) => /^https?:\/\//i.test(src))) {
    warnings.push('External script reference detected (may be blocked in sandboxed iframe)');
  }

  return {
    passed: true,
    warnings,
    checksRun,
  };
}
