/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type ThemeId =
  | 'obsidian_orange'
  | 'midnight_cyan'
  | 'royal_violet'
  | 'emerald_matrix'
  | 'crimson_cinema'
  | 'daylight_slate';

export interface ThemeOption {
  id: ThemeId;
  label: string;
  description: string;
  swatchClass: string;
  accentHex: string;
}

const THEME_STORAGE_KEY = 'multiscroll_theme_v1';
const LAST_DARK_THEME_KEY = 'multiscroll_last_dark_theme_v1';
const FOLLOW_SYSTEM_DARK_KEY = 'multiscroll_follow_system_dark_v1';

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'obsidian_orange',
    label: 'Obsidienne Orange',
    description: 'Thème signature sombre & ambre',
    swatchClass: 'bg-gradient-to-br from-neutral-950 via-orange-600/70 to-amber-500/80',
    accentHex: '#f97316',
  },
  {
    id: 'midnight_cyan',
    label: 'Nuit Cyan',
    description: 'Néon futuriste bleu électrique',
    swatchClass: 'bg-gradient-to-br from-slate-950 via-cyan-500/70 to-sky-400/80',
    accentHex: '#06b6d4',
  },
  {
    id: 'royal_violet',
    label: 'Nébuleuse Violette',
    description: 'Ambiance studio indigo & magenta',
    swatchClass: 'bg-gradient-to-br from-slate-950 via-violet-600/75 to-fuchsia-500/75',
    accentHex: '#8b5cf6',
  },
  {
    id: 'emerald_matrix',
    label: 'Émeraude Gaming',
    description: 'Contraste vert cyber haute précision',
    swatchClass: 'bg-gradient-to-br from-zinc-950 via-emerald-600/70 to-teal-400/75',
    accentHex: '#10b981',
  },
  {
    id: 'crimson_cinema',
    label: 'Cinéma Carmin',
    description: 'Salle obscure rouge & or',
    swatchClass: 'bg-gradient-to-br from-neutral-950 via-rose-600/75 to-red-500/75',
    accentHex: '#f43f5e',
  },
  {
    id: 'daylight_slate',
    label: 'Ardoise Lumineuse',
    description: 'Gris acier clair & reflets givrés',
    swatchClass: 'bg-gradient-to-br from-slate-700 via-sky-500/60 to-slate-300/80',
    accentHex: '#38bdf8',
  },
];

export function isValidThemeId(val: unknown): val is ThemeId {
  return typeof val === 'string' && THEME_OPTIONS.some((opt) => opt.id === val);
}

export function isDarkThemeId(themeId: ThemeId): boolean {
  return themeId !== 'daylight_slate';
}

export function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return true;
  }
}

export function getFollowSystemDarkMode(): boolean {
  try {
    return localStorage.getItem(FOLLOW_SYSTEM_DARK_KEY) === '1';
  } catch {
    return false;
  }
}

export function getSavedDarkTheme(): ThemeId {
  try {
    const raw = localStorage.getItem(LAST_DARK_THEME_KEY);
    if (isValidThemeId(raw) && isDarkThemeId(raw)) return raw;
  } catch {
    // ignore storage restriction
  }
  const current = getSavedTheme();
  return isDarkThemeId(current) ? current : 'obsidian_orange';
}

export function getSavedTheme(): ThemeId {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (isValidThemeId(raw)) return raw;
  } catch {
    // ignore storage restriction
  }
  return 'obsidian_orange';
}

export function applyTheme(themeId: ThemeId): void {
  if (typeof document === 'undefined') return;
  const safeTheme: ThemeId = isValidThemeId(themeId) ? themeId : 'obsidian_orange';
  const dark = isDarkThemeId(safeTheme);
  document.documentElement.setAttribute('data-theme', safeTheme);
  document.documentElement.setAttribute('data-color-scheme', dark ? 'dark' : 'light');
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
}

export function resolveEffectiveTheme(followOverride?: boolean): {
  theme: ThemeId;
  isDark: boolean;
  systemPrefersDark: boolean;
  followSystemDark: boolean;
} {
  const followSystemDark =
    typeof followOverride === 'boolean' ? followOverride : getFollowSystemDarkMode();
  const systemPrefersDark = getSystemPrefersDark();

  if (followSystemDark) {
    const theme: ThemeId = systemPrefersDark ? getSavedDarkTheme() : 'daylight_slate';
    return {
      theme,
      isDark: systemPrefersDark,
      systemPrefersDark,
      followSystemDark,
    };
  }

  const saved = getSavedTheme();
  return {
    theme: saved,
    isDark: isDarkThemeId(saved),
    systemPrefersDark,
    followSystemDark: false,
  };
}

function dispatchSystemThemeEvent(): void {
  if (typeof window === 'undefined') return;
  const effective = resolveEffectiveTheme();
  window.dispatchEvent(
    new CustomEvent('multiscroll_system_theme_changed', {
      detail: effective,
    })
  );
}

export function setFollowSystemDarkMode(enabled: boolean): {
  theme: ThemeId;
  isDark: boolean;
  systemPrefersDark: boolean;
  followSystemDark: boolean;
} {
  try {
    localStorage.setItem(FOLLOW_SYSTEM_DARK_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage restriction
  }
  const effective = resolveEffectiveTheme(enabled);
  applyTheme(effective.theme);
  dispatchSystemThemeEvent();
  return effective;
}

export function saveAndApplyTheme(
  themeId: ThemeId,
  options?: { disableSystemFollow?: boolean }
): ThemeId {
  const safeTheme: ThemeId = isValidThemeId(themeId) ? themeId : 'obsidian_orange';
  try {
    localStorage.setItem(THEME_STORAGE_KEY, safeTheme);
    if (isDarkThemeId(safeTheme)) {
      localStorage.setItem(LAST_DARK_THEME_KEY, safeTheme);
    }
    if (options?.disableSystemFollow !== false) {
      localStorage.setItem(FOLLOW_SYSTEM_DARK_KEY, '0');
    }
  } catch {
    // ignore storage restriction
  }
  applyTheme(safeTheme);
  dispatchSystemThemeEvent();
  return safeTheme;
}

let systemSchemeListenerRegistered = false;

export function initSavedTheme(): ThemeId {
  const effective = resolveEffectiveTheme();
  applyTheme(effective.theme);

  if (
    !systemSchemeListenerRegistered &&
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function'
  ) {
    systemSchemeListenerRegistered = true;
    try {
      const mql = window.matchMedia('(prefers-color-scheme: dark)');
      const handleChange = () => {
        if (getFollowSystemDarkMode()) {
          const next = resolveEffectiveTheme(true);
          applyTheme(next.theme);
          dispatchSystemThemeEvent();
        } else {
          dispatchSystemThemeEvent();
        }
      };
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', handleChange);
      } else if (typeof mql.addListener === 'function') {
        mql.addListener(handleChange);
      }
    } catch {
      // ignore matchMedia errors
    }
  }

  return effective.theme;
}
