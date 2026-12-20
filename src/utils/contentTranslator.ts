/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { SupportedLang } from './i18n';

const STORAGE_CACHE_KEY = 'multiscroll_tr_cache_v1';
const MAX_PERSISTED_CACHE_ENTRIES = 400;

const translationCache = new Map<string, string>();
const inFlightRequests = new Map<string, Promise<string>>();

let persistedLoaded = false;
let persistTimer: number | null = null;

function ensurePersistedCacheLoaded(): void {
  if (persistedLoaded || typeof localStorage === 'undefined') return;
  persistedLoaded = true;
  try {
    const raw = localStorage.getItem(STORAGE_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const pair of parsed) {
        if (Array.isArray(pair) && typeof pair[0] === 'string' && typeof pair[1] === 'string') {
          translationCache.set(pair[0], pair[1]);
        }
      }
    }
  } catch {
    // ignore corrupt cache
  }
}

function schedulePersistCache(): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  if (persistTimer !== null) return;
  persistTimer = window.setTimeout(() => {
    persistTimer = null;
    try {
      const entries = Array.from(translationCache.entries()).slice(-MAX_PERSISTED_CACHE_ENTRIES);
      localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(entries));
    } catch {
      // ignore storage quota failure
    }
  }, 600);
}

function normalizeCacheKey(text: string, targetLang: SupportedLang): string {
  return `${targetLang}::${text.trim().slice(0, 600)}`;
}

/**
 * Lightweight client-side script & language detector so texts already written
 * in targetLang skip translation while any foreign language triggers translation.
 */
export function detectLikelyLang(text: string): SupportedLang | null {
  const s = (text || '').trim();
  if (s.length < 2) return null;

  // Non-Latin scripts (unambiguous)
  if (/[\u3040-\u30ff]/.test(s)) return 'ja';
  if (/[\uac00-\ud7af]/.test(s)) return 'ko';
  if (/[\u4e00-\u9fff]/.test(s)) return 'zh';
  if (/[\u0590-\u05ff]/.test(s)) return /[ײױ]/u.test(s) ? 'yi' : 'he';
  if (/[\u0600-\u06ff]/.test(s)) {
    if (/[ځڅډږښګڼ]/u.test(s)) return 'ps';
    if (/[ھۆۇۈېە]/u.test(s)) return 'ug';
    if (/[ڵڕڤێۆ]/u.test(s)) return 'ckb';
    if (/[پچژگک]/u.test(s)) return 'fa';
    return 'ar';
  }
  if (/[\u0780-\u07bf]/.test(s)) return 'dv';
  if (/[\u0f00-\u0fff]/.test(s)) return 'dz';
  if (/[\u0b00-\u0b7f]/.test(s)) return 'or';
  if (/[\u0e00-\u0e7f]/.test(s)) return 'th';
  if (/[\u0980-\u09ff]/.test(s)) return 'bn';
  if (/[\u0a00-\u0a7f]/.test(s)) return 'pa';
  if (/[\u0a80-\u0aff]/.test(s)) return 'gu';
  if (/[\u0b80-\u0bff]/.test(s)) return 'ta';
  if (/[\u0c00-\u0c7f]/.test(s)) return 'te';
  if (/[\u0c80-\u0cff]/.test(s)) return 'kn';
  if (/[\u0d00-\u0d7f]/.test(s)) return 'ml';
  if (/[\u0d80-\u0dff]/.test(s)) return 'si';
  if (/[\u0e80-\u0eff]/.test(s)) return 'lo';
  if (/[\u1000-\u109f]/.test(s)) return 'my';
  if (/[\u10a0-\u10ff]/.test(s)) return 'ka';
  if (/[\u0530-\u058f]/.test(s)) return 'hy';
  if (/[\u1200-\u137f]/.test(s)) return 'am';
  if (/[\u1780-\u17ff]/.test(s)) return 'km';
  if (/[\u0370-\u03ff]/.test(s)) return 'el';
  if (/[\u0900-\u097f]/.test(s)) return 'hi';
  if (/[\u0400-\u04ff]/.test(s)) {
    if (/[іїєґ]/i.test(s)) return 'uk';
    if (/[ў]/i.test(s)) return 'be';
    if (/[әғқңөұүһ]/i.test(s)) return 'kk';
    if (/[ҷҳқӯ]/i.test(s)) return 'tg';
    if (/[өүң]/i.test(s)) return 'ky';
    return 'ru';
  }

  // Distinct Latin diacritics unique to a language
  if (/[ăđơưạệốộảẩẫắằẳẵặẹẻẽếềểễịỉĩọỏốồổỗớờởỡợụủứừửữựỳýỵỷỹ]/i.test(s) && /[ăđơưạệốộ]/i.test(s)) {
    return 'vi';
  }
  if (/[şğıİ]/i.test(s)) return 'tr';
  if (/[ąćęłńśźż]/i.test(s)) return 'pl';
  if (/ß/.test(s)) return 'de';
  if (/[ñ¿¡]/i.test(s)) return 'es';
  if (/[ãõ]/i.test(s)) return 'pt';
  if (/œ/i.test(s)) return 'fr';

  const words = s.toLowerCase().match(/[a-zàáâäãåçèéêëìíîïñòóôöõùúûüýÿ']+/g) || [];
  if (words.length === 0) return null;

  const MARKERS: Record<'fr' | 'en' | 'es' | 'pt' | 'de' | 'it' | 'nl' | 'id' | 'tr', Set<string>> = {
    fr: new Set(['le', 'les', 'un', 'une', 'des', 'avec', 'pour', 'dans', 'sur', 'mon', 'ton', 'son', 'cette', 'ces', 'est', 'sont', 'jeu', 'vidéo', 'video', 'c\'est', 'très', 'trop', 'je', 'tu', 'nous', 'vous', 'mais', 'pas', 'regarde', 'fait', 'faire', 'merci', 'bonjour', 'salut', 'bien', 'incroyable', 'musique', 'cuisine']),
    en: new Set(['the', 'and', 'with', 'for', 'this', 'that', 'you', 'your', 'play', 'game', 'app', 'create', 'watch', 'welcome', 'from', 'what', 'best', 'new', 'amazing', 'cool', 'very', 'good', 'great', 'how', 'make', 'look', 'here', 'is', 'are']),
    es: new Set(['el', 'los', 'las', 'para', 'juego', 'pero', 'muy', 'gracias', 'hola', 'bueno', 'increíble', 'esto', 'ese', 'como', 'qué', 'mas', 'más', 'mira', 'tienes', 'hacer']),
    pt: new Set(['você', 'não', 'jogo', 'muito', 'obrigado', 'obrigada', 'olá', 'ola', 'bom', 'pela', 'pelo', 'ótimo', 'otimo', 'isso', 'aqui', 'fazer', 'vídeo', 'incrível', 'incrivel', 'mais', 'seu', 'sua']),
    de: new Set(['und', 'der', 'die', 'das', 'mit', 'für', 'ein', 'eine', 'spiel', 'nicht', 'ist', 'sehr', 'gut', 'hallo', 'danke', 'wie', 'was', 'schön', 'toll', 'hier', 'machen']),
    it: new Set(['che', 'non', 'il', 'della', 'ciao', 'gioco', 'bello', 'bellissimo', 'molto', 'perché', 'perche', 'questo', 'questa', 'guarda', 'grazie', 'bene', 'fare', 'video', 'cucina', 'città', 'sono', 'è']),
    nl: new Set(['het', 'een', 'van', 'voor', 'met', 'niet', 'dit', 'dat', 'mijn', 'spel', 'leuk', 'heel', 'goed', 'hallo', 'dank', 'wat', 'hoe', 'kijk', 'maken', 'erg']),
    id: new Set(['yang', 'dan', 'untuk', 'dengan', 'ini', 'itu', 'saya', 'kamu', 'tidak', 'bagus', 'main', 'lihat', 'keren', 'sangat', 'buat', 'selamat']),
    tr: new Set(['ve', 'bir', 'bu', 'için', 'çok', 'güzel', 'merhaba', 'teşekkürler', 'oyun', 'harika', 'nasıl', 'var', 'yok', 'ben', 'sen']),
  };

  let bestLang: SupportedLang | null = null;
  let bestScore = 0;
  let secondScore = 0;

  for (const [lang, set] of Object.entries(MARKERS) as Array<[keyof typeof MARKERS, Set<string>]>) {
    let score = 0;
    for (const w of words) {
      if (set.has(w)) score += 1;
    }
    if (score > bestScore) {
      secondScore = bestScore;
      bestScore = score;
      bestLang = lang;
    } else if (score > secondScore) {
      secondScore = score;
    }
  }

  // Require at least 2 matching markers or a decisive clear lead so short ambiguous strings still get translated cleanly
  if (bestLang && bestScore >= 2 && bestScore > secondScore) {
    return bestLang;
  }
  return null;
}

export function shouldAutoTranslate(text: string | undefined, targetLang: SupportedLang): boolean {
  const clean = (text || '').trim();
  if (clean.length < 2) return false;
  // Ignore pure emojis, numbers, handles, or URLs
  const stripped = clean
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/[@#][a-zA-Z0-9_.-]+/g, '')
    .replace(/[\d\s.,!?;:()[\]{}"'«»/\\\-_+*=]+/g, '');
  if (stripped.length < 2) return false;

  const detected = detectLikelyLang(clean);
  if (detected && detected === targetLang) {
    return false;
  }
  return true;
}

// Micro-batch queue to coalesce concurrent translations into /api/translate/batch
interface BatchQueueItem {
  text: string;
  targetLang: SupportedLang;
  key: string;
  resolve: (val: string) => void;
}
const batchQueues = new Map<SupportedLang, BatchQueueItem[]>();
const batchTimers = new Map<SupportedLang, number>();

async function flushTranslationBatch(targetLang: SupportedLang): Promise<void> {
  batchTimers.delete(targetLang);
  const queue = batchQueues.get(targetLang) || [];
  batchQueues.delete(targetLang);
  if (queue.length === 0) return;

  // Deduplicate identical keys within the batch
  const uniqueTexts: string[] = [];
  const keyToIdx = new Map<string, number>();
  for (const item of queue) {
    if (!keyToIdx.has(item.key)) {
      keyToIdx.set(item.key, uniqueTexts.length);
      uniqueTexts.push(item.text.slice(0, 1000));
    }
  }

  try {
    let results: string[] = [];
    if (uniqueTexts.length === 1) {
      const resp = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: uniqueTexts[0], targetLang }),
      });
      if (resp.ok) {
        const data = await resp.json();
        results = [typeof data?.translated === 'string' && data.translated.trim() ? data.translated.trim() : uniqueTexts[0]];
      }
    } else {
      const resp = await fetch('/api/translate/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: uniqueTexts, targetLang }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (Array.isArray(data?.translations)) {
          results = data.translations.map((t: any, i: number) =>
            typeof t === 'string' && t.trim() ? t.trim() : uniqueTexts[i]
          );
        }
      }
    }

    for (const item of queue) {
      const idx = keyToIdx.get(item.key) ?? 0;
      const out = results[idx] || item.text;
      if (out && out !== item.text) {
        translationCache.set(item.key, out);
        schedulePersistCache();
      }
      inFlightRequests.delete(item.key);
      item.resolve(out);
    }
  } catch {
    for (const item of queue) {
      inFlightRequests.delete(item.key);
      item.resolve(item.text);
    }
  }
}

export async function translateDynamicText(
  text: string,
  targetLang: SupportedLang
): Promise<string> {
  ensurePersistedCacheLoaded();
  const clean = (text || '').trim();
  if (!clean) return clean;
  const key = normalizeCacheKey(clean, targetLang);
  const cached = translationCache.get(key);
  if (cached) return cached;

  const existing = inFlightRequests.get(key);
  if (existing) return existing;

  const task = new Promise<string>((resolve) => {
    const queue = batchQueues.get(targetLang) || [];
    queue.push({ text: clean, targetLang, key, resolve });
    batchQueues.set(targetLang, queue);

    if (queue.length >= 16) {
      const existingTimer = batchTimers.get(targetLang);
      if (existingTimer !== undefined && typeof window !== 'undefined') {
        window.clearTimeout(existingTimer);
      }
      void flushTranslationBatch(targetLang);
    } else if (!batchTimers.has(targetLang) && typeof window !== 'undefined') {
      const t = window.setTimeout(() => {
        void flushTranslationBatch(targetLang);
      }, 45);
      batchTimers.set(targetLang, t);
    } else if (typeof window === 'undefined') {
      void flushTranslationBatch(targetLang);
    }
  });

  inFlightRequests.set(key, task);
  return task;
}

export function useAutoTranslatedText(
  originalText: string,
  targetLang: SupportedLang,
  enabled: boolean = true
): {
  text: string;
  isTranslated: boolean;
  isTranslating: boolean;
  showOriginal: boolean;
  toggleOriginal: () => void;
} {
  ensurePersistedCacheLoaded();
  const [translated, setTranslated] = useState<string>(() => {
    if (!enabled || !originalText) return originalText;
    const cached = translationCache.get(normalizeCacheKey(originalText, targetLang));
    return cached || originalText;
  });
  const [showOriginal, setShowOriginal] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);

  useEffect(() => {
    setShowOriginal(false);
    if (!enabled || !shouldAutoTranslate(originalText, targetLang)) {
      setTranslated(originalText);
      setIsTranslating(false);
      return;
    }

    const key = normalizeCacheKey(originalText, targetLang);
    const cached = translationCache.get(key);
    if (cached) {
      setTranslated(cached);
      setIsTranslating(false);
      return;
    }

    let cancelled = false;
    setIsTranslating(true);
    translateDynamicText(originalText, targetLang).then((res) => {
      if (!cancelled) {
        setTranslated(res || originalText);
        setIsTranslating(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [originalText, targetLang, enabled]);

  const isTranslated = Boolean(translated && translated.trim() !== originalText.trim());
  return {
    text: showOriginal ? originalText : translated || originalText,
    isTranslated,
    isTranslating,
    showOriginal,
    toggleOriginal: () => setShowOriginal((v) => !v),
  };
}
