/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Resolves relative `/vendor/three.global.js` URLs to absolute same-origin URLs
 * so Three.js loads reliably inside `srcDoc` sandbox="allow-scripts" iframes.
 */
export function resolveSandboxVendorScripts(rawHtml: string): string {
  if (!rawHtml) return rawHtml;
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin.replace(/\/+$/, '')
      : '';
  if (!origin) return rawHtml;
  return rawHtml.replace(
    /(<script[^>]+src=["'])\/vendor\/([^"']+)(["'])/gi,
    `$1${origin}/vendor/$2$3`
  );
}
