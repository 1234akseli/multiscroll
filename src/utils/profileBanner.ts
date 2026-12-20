/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface BannerPreset {
  id: string;
  label: string;
  gradientClass: string;
  swatchClass: string;
}

export const BANNER_PRESETS: BannerPreset[] = [
  {
    id: 'preset:sunset',
    label: 'MultiScroll Orange',
    gradientClass: 'bg-gradient-to-r from-orange-600/45 via-amber-500/25 to-neutral-900',
    swatchClass: 'bg-gradient-to-r from-orange-500 via-amber-500 to-neutral-800',
  },
  {
    id: 'preset:cyber',
    label: 'Cyber Néon',
    gradientClass: 'bg-gradient-to-r from-cyan-600/50 via-blue-700/35 to-neutral-950',
    swatchClass: 'bg-gradient-to-r from-cyan-500 via-blue-600 to-slate-900',
  },
  {
    id: 'preset:emerald',
    label: 'Émeraude',
    gradientClass: 'bg-gradient-to-r from-emerald-600/50 via-teal-600/30 to-neutral-950',
    swatchClass: 'bg-gradient-to-r from-emerald-500 via-teal-500 to-slate-900',
  },
  {
    id: 'preset:violet',
    label: 'Ultra Violet',
    gradientClass: 'bg-gradient-to-r from-fuchsia-600/50 via-purple-700/35 to-neutral-950',
    swatchClass: 'bg-gradient-to-r from-fuchsia-500 via-purple-600 to-slate-900',
  },
  {
    id: 'preset:crimson',
    label: 'Cinéma Rouge',
    gradientClass: 'bg-gradient-to-r from-rose-600/55 via-red-700/30 to-neutral-950',
    swatchClass: 'bg-gradient-to-r from-rose-500 via-red-600 to-neutral-900',
  },
  {
    id: 'preset:gold',
    label: 'Studio Or',
    gradientClass: 'bg-gradient-to-r from-amber-500/55 via-yellow-600/25 to-neutral-950',
    swatchClass: 'bg-gradient-to-r from-amber-400 via-yellow-500 to-neutral-900',
  },
];

export const DEFAULT_BANNER_ID = BANNER_PRESETS[0].id;

export function sanitizeBannerUrl(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (
    lower.includes('.svg') ||
    lower.includes('image/svg') ||
    lower.includes('text/html') ||
    lower.includes('javascript:')
  ) {
    return '';
  }
  return trimmed.slice(0, 1000);
}

export function resolveBannerPresentation(raw?: string): {
  isImage: boolean;
  imageUrl?: string;
  gradientClass: string;
} {
  const safe = sanitizeBannerUrl(raw);
  if (!safe) {
    return {
      isImage: false,
      gradientClass: BANNER_PRESETS[0].gradientClass,
    };
  }
  const preset = BANNER_PRESETS.find((p) => p.id === safe);
  if (preset) {
    return {
      isImage: false,
      gradientClass: preset.gradientClass,
    };
  }
  if (
    safe.startsWith('/uploads/') ||
    safe.startsWith('https://') ||
    safe.startsWith('http://') ||
    safe.startsWith('/src/') ||
    safe.startsWith('data:image/png') ||
    safe.startsWith('data:image/jpeg') ||
    safe.startsWith('data:image/jpg') ||
    safe.startsWith('data:image/webp')
  ) {
    return {
      isImage: true,
      imageUrl: safe,
      gradientClass: BANNER_PRESETS[0].gradientClass,
    };
  }
  return {
    isImage: false,
    gradientClass: BANNER_PRESETS[0].gradientClass,
  };
}
