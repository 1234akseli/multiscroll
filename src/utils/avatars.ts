/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Clean, modern vector avatar badges & customizable creator signatures for MultiScroll accounts.
 * Completely removes all weird/cartoon human face SVGs and replaces them with crisp, retina-ready assets.
 */

export const GOOGLE_AVATAR = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="gg" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="%234285F4"/><stop offset="35%" stop-color="%23EA4335"/><stop offset="70%" stop-color="%23FBBC05"/><stop offset="100%" stop-color="%2334A853"/></linearGradient></defs><circle cx="50" cy="50" r="48" fill="%230f172a" stroke="url(%23gg)" stroke-width="4"/><circle cx="50" cy="50" r="42" fill="url(%23gg)"/><text x="50" y="65" font-size="44" font-weight="900" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif" fill="%23ffffff" text-anchor="middle">M</text></svg>`;

export const APPLE_AVATAR = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="%2309090b" stroke="%2338bdf8" stroke-width="3"/><path d="M62 61c-2.3 3.5-4.8 6.9-8.6 7-3.8.1-5-2.2-9.3-2.2-4.3 0-5.6 2.1-9.3 2.3-3.7.1-6.5-3.7-8.9-7.1-4.8-6.9-8.5-19.6-3.5-28.1 2.4-4.3 6.8-7 11.5-7.1 3.6-.1 7 2.4 9.2 2.4 2.2 0 6.3-3 10.7-2.5 1.8.1 7 .8 10.3 5.6-8.7 5.2-7.3 16.7 1.6 20-1.5 4-3.5 7.9-5.8 11.3zm-7.8-37c1.7-2.1 3-5.2 2.6-8.2-2.6.1-5.8 1.7-7.7 3.9-1.6 1.8-3.1 5-2.7 7.9 2.9.2 6-1.4 7.8-3.6z" fill="%23ffffff"/></svg>`;

export const MICROSOFT_AVATAR = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="%230f172a" stroke="%2338bdf8" stroke-width="3"/><rect x="25" y="25" width="22" height="22" rx="4" fill="%23f25022"/><rect x="53" y="25" width="22" height="22" rx="4" fill="%237fba00"/><rect x="25" y="53" width="22" height="22" rx="4" fill="%2300a4ef"/><rect x="53" y="53" width="22" height="22" rx="4" fill="%23ffb900"/></svg>`;

export const GUEST_AVATAR = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="guestG" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="%2306b6d4"/><stop offset="100%" stop-color="%233b82f6"/></linearGradient></defs><circle cx="50" cy="50" r="48" fill="%230f172a" stroke="url(%23guestG)" stroke-width="3"/><circle cx="50" cy="38" r="17" fill="url(%23guestG)"/><path d="M22 82c0-15 12-24 28-24s28 9 28 24" fill="url(%23guestG)"/></svg>`;

export const AVATAR_PRESETS = [
  `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="av1" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="%2306b6d4"/><stop offset="100%" stop-color="%236366f1"/></linearGradient></defs><circle cx="50" cy="50" r="50" fill="url(%23av1)"/><path d="M54 22L32 52h16l-6 26 26-34H52l6-22z" fill="%23ffffff"/></svg>`,
  `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="av2" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="%23f59e0b"/><stop offset="100%" stop-color="%23ef4444"/></linearGradient></defs><circle cx="50" cy="50" r="50" fill="url(%23av2)"/><path d="M50 20s6 12 1 20c8-4 12 4 12 10 0 12-10 22-22 22s-22-10-22-22c0-10 8-18 15-20 0 6 6 8 8 4 4-8 8-14 8-14z" fill="%23ffffff"/></svg>`,
  `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="av3" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="%23fbbf24"/><stop offset="100%" stop-color="%23d97706"/></linearGradient></defs><circle cx="50" cy="50" r="50" fill="url(%23av3)"/><path d="M24 72h52l-5-38-13 14-8-22-8 22-13-14z" fill="%23ffffff"/></svg>`,
  `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="av4" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="%2310b981"/><stop offset="100%" stop-color="%2306b6d4"/></linearGradient></defs><circle cx="50" cy="50" r="50" fill="url(%23av4)"/><path d="M32 36c-9 0-16 7-14 17l4 17c1 4 5 7 9 7 4 0 7-3 9-6l4-6h12l4 6c2 3 5 6 9 6 4 0 8-3 9-7l4-17c2-10-5-17-14-17H32zm6 12h-4v4h-4v4h4v4h4v-4h4v-4h-4v-4zm24 4a3 3 0 110 6 3 3 0 010-6zm8 6a3 3 0 110 6 3 3 0 010-6z" fill="%23ffffff"/></svg>`,
  `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="av5" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="%238b5cf6"/><stop offset="100%" stop-color="%23ec4899"/></linearGradient></defs><circle cx="50" cy="50" r="50" fill="url(%23av5)"/><path d="M50 20l9 21 23 2-17 15 5 22-20-12-20 12 5-22-17-15 23-2z" fill="%23ffffff"/></svg>`,
  `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="av6" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="%23ec4899"/><stop offset="100%" stop-color="%23f43f5e"/></linearGradient></defs><circle cx="50" cy="50" r="50" fill="url(%23av6)"/><path d="M30 30h40l14 18-34 32-34-32z" fill="%23ffffff"/></svg>`,
];

/**
 * Clean high-resolution studio portrait backdrop for AR / 3D Filter Studio preview when camera is unavailable.
 */
export const SAMPLE_FACE_PORTRAIT = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 1280"><defs><linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="%2309090b"/><stop offset="50%" stop-color="%23111827"/><stop offset="100%" stop-color="%230f172a"/></linearGradient><radialGradient id="glow" cx="50%" cy="42%" r="45%"><stop offset="0%" stop-color="%2306b6d4" stop-opacity="0.24"/><stop offset="100%" stop-color="%2309090b" stop-opacity="0"/></radialGradient></defs><rect width="720" height="1280" fill="url(%23bg)"/><rect width="720" height="1280" fill="url(%23glow)"/><circle cx="360" cy="490" r="140" fill="none" stroke="%2338bdf8" stroke-opacity="0.35" stroke-width="3"/><circle cx="360" cy="460" r="72" fill="%231e293b" stroke="%2338bdf8" stroke-opacity="0.6" stroke-width="3"/><path d="M210 770c0-82 67-140 150-140s150 58 150 140" fill="%231e293b" stroke="%23f97316" stroke-opacity="0.55" stroke-width="3"/></svg>`;

/**
 * Professional MultiScroll Creator Signature Presets
 */
export type SignatureStyleId = 'minimal' | 'neon_amber' | 'editorial' | 'studio_pro';

export interface SignatureStylePreset {
  id: SignatureStyleId;
  label: string;
  accentDefault: string;
  fontClass: string;
  prefix: string;
}

export const SIGNATURE_STYLES: SignatureStylePreset[] = [
  {
    id: 'minimal',
    label: 'Minimal',
    accentDefault: '#e2e8f0',
    fontClass: 'tracking-[0.18em] uppercase font-bold',
    prefix: '—',
  },
  {
    id: 'neon_amber',
    label: 'Studio Amber',
    accentDefault: '#f59e0b',
    fontClass: 'tracking-wider font-black',
    prefix: '✦',
  },
  {
    id: 'editorial',
    label: 'Éditorial',
    accentDefault: '#38bdf8',
    fontClass: 'italic font-serif font-semibold tracking-wide',
    prefix: '✍',
  },
  {
    id: 'studio_pro',
    label: 'Director Cut',
    accentDefault: '#34d399',
    fontClass: 'font-mono font-bold tracking-widest uppercase',
    prefix: '◆',
  },
];

export function formatUserSignature(input: {
  signature?: string;
  username?: string;
  name?: string;
}): string {
  const custom = (input.signature || '').trim();
  if (custom) return custom.slice(0, 64);
  const displayName = (input.name || '').trim();
  const handle = (input.username || '').trim();
  if (displayName) return `${displayName} · MultiScroll`;
  if (handle) return `@${handle} · MultiScroll`;
  return 'Creator · MultiScroll';
}

export function getSignaturePreset(styleId?: string): SignatureStylePreset {
  return SIGNATURE_STYLES.find((s) => s.id === styleId) || SIGNATURE_STYLES[1];
}

/**
 * Returns a guaranteed clean vector avatar string.
 * Strips out any legacy Unsplash human face URLs or broken SVGs.
 */
export function sanitizeAvatar(avatarUrl?: string, provider?: string): string {
  if (!avatarUrl || avatarUrl.includes('images.unsplash.com') || avatarUrl.includes('photo-15')) {
    if (provider === 'google') return GOOGLE_AVATAR;
    if (provider === 'apple') return APPLE_AVATAR;
    if (provider === 'microsoft') return MICROSOFT_AVATAR;
    return GUEST_AVATAR;
  }
  return avatarUrl;
}
