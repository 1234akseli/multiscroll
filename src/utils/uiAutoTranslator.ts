/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Runtime UI Auto-Translator & Persistent Pack Cache for all world languages.
 */

import type { SupportedLang } from './i18n';

const UI_PACK_STORAGE_PREFIX = 'multiscroll_ui_pack_v2_';

const runtimeUiPacks = new Map<string, Record<string, string>>();
const loadedStorageLangs = new Set<string>();
const inFlightKeysByLang = new Map<string, Set<string>>();
const activeLangJobs = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();

// High-priority micro-batch queue for visible keys rendered right now on screen
const priorityQueuesByLang = new Map<string, Map<string, string>>();
const priorityTimersByLang = new Map<string, number>();

let notifyTimer: number | null = null;
function scheduleNotifyListeners(): void {
  if (typeof window === 'undefined') {
    listeners.forEach((cb) => cb());
    return;
  }
  if (notifyTimer !== null) return;
  notifyTimer = window.setTimeout(() => {
    notifyTimer = null;
    listeners.forEach((cb) => {
      try {
        cb();
      } catch {
        // ignore listener failure
      }
    });
  }, 35);
}

export function subscribeUiTranslationUpdates(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function ensureStoragePackLoaded(lang: string): Record<string, string> {
  if (!loadedStorageLangs.has(lang)) {
    loadedStorageLangs.add(lang);
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(`${UI_PACK_STORAGE_PREFIX}${lang}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            runtimeUiPacks.set(lang, parsed as Record<string, string>);
          }
        }
      }
    } catch {
      // ignore corrupt storage
    }
  }
  let pack = runtimeUiPacks.get(lang);
  if (!pack) {
    pack = {};
    runtimeUiPacks.set(lang, pack);
  }
  return pack;
}

function persistStoragePack(lang: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const pack = runtimeUiPacks.get(lang);
    if (!pack) return;
    localStorage.setItem(`${UI_PACK_STORAGE_PREFIX}${lang}`, JSON.stringify(pack));
  } catch {
    // ignore storage quota errors
  }
}

export function getRuntimeUiTranslation(lang: SupportedLang, key: string): string | undefined {
  if (lang === 'fr' || lang === 'en') return undefined;
  const pack = ensureStoragePackLoaded(lang);
  const val = pack[key];
  return typeof val === 'string' && val.trim().length > 0 ? val : undefined;
}

function preservePlaceholders(source: string, translated: string): string {
  const placeholders = source.match(/\{[a-zA-Z0-9_]+\}/g);
  if (!placeholders || placeholders.length === 0) return translated;
  let out = translated;
  for (const ph of placeholders) {
    if (!out.includes(ph)) {
      const bare = ph.slice(1, -1);
      const fuzzyRx = new RegExp(`\\{\\s*${bare}\\s*\\}`, 'i');
      if (fuzzyRx.test(out)) {
        out = out.replace(fuzzyRx, ph);
      } else {
        out = `${out} ${ph}`.trim();
      }
    }
  }
  return out;
}

async function fetchAndStoreChunk(
  lang: SupportedLang,
  chunk: Array<{ key: string; sourceText: string }>,
  pack: Record<string, string>,
  pendingSet: Set<string>
): Promise<void> {
  try {
    const resp = await fetch('/api/translate/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: chunk.map((c) => c.sourceText),
        targetLang: lang,
      }),
    });
    if (resp.ok) {
      const data = await resp.json().catch(() => null);
      const translations: unknown[] = Array.isArray(data?.translations) ? data.translations : [];
      let updatedAny = false;
      chunk.forEach((entry, idx) => {
        const rawOut = typeof translations[idx] === 'string' ? translations[idx].trim() : '';
        if (rawOut) {
          pack[entry.key] = preservePlaceholders(entry.sourceText, rawOut);
          updatedAny = true;
        }
      });
      if (updatedAny) {
        persistStoragePack(lang);
        scheduleNotifyListeners();
      }
    }
  } catch {
    // ignore network errors silently so fallback keeps UI usable
  } finally {
    chunk.forEach((c) => pendingSet.delete(c.key));
  }
}

async function flushPriorityUiQueue(lang: SupportedLang): Promise<void> {
  priorityTimersByLang.delete(lang);
  const queueMap = priorityQueuesByLang.get(lang);
  priorityQueuesByLang.delete(lang);
  if (!queueMap || queueMap.size === 0 || typeof fetch === 'undefined') return;

  const pack = ensureStoragePackLoaded(lang);
  let pendingSet = inFlightKeysByLang.get(lang);
  if (!pendingSet) {
    pendingSet = new Set<string>();
    inFlightKeysByLang.set(lang, pendingSet);
  }

  const entries: Array<{ key: string; sourceText: string }> = [];
  for (const [key, sourceText] of queueMap.entries()) {
    if (!pack[key] && !pendingSet.has(key) && sourceText.trim().length > 0) {
      pendingSet.add(key);
      entries.push({ key, sourceText });
    }
  }
  if (entries.length === 0) return;

  const CHUNK_SIZE = 25;
  const tasks: Promise<void>[] = [];
  for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
    tasks.push(fetchAndStoreChunk(lang, entries.slice(i, i + CHUNK_SIZE), pack, pendingSet));
  }
  await Promise.all(tasks);
}

/**
 * Queues a currently rendered UI key with high priority so visible elements
 * translate within ~250ms instead of waiting behind background full-pack warming.
 */
export function queuePriorityUiTranslation(
  lang: SupportedLang,
  key: string,
  sourceText: string
): void {
  if (lang === 'fr' || lang === 'en' || typeof window === 'undefined') return;
  if (!sourceText || !sourceText.trim()) return;
  const pack = ensureStoragePackLoaded(lang);
  if (pack[key]) return;
  const pendingSet = inFlightKeysByLang.get(lang);
  if (pendingSet?.has(key)) return;

  let queueMap = priorityQueuesByLang.get(lang);
  if (!queueMap) {
    queueMap = new Map<string, string>();
    priorityQueuesByLang.set(lang, queueMap);
  }
  if (queueMap.has(key)) return;
  queueMap.set(key, sourceText);

  if (queueMap.size >= 25) {
    const existingTimer = priorityTimersByLang.get(lang);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
    }
    void flushPriorityUiQueue(lang);
  } else if (!priorityTimersByLang.has(lang)) {
    const timer = window.setTimeout(() => {
      void flushPriorityUiQueue(lang);
    }, 25);
    priorityTimersByLang.set(lang, timer);
  }
}

export function ensureUiLanguageTranslations(
  lang: SupportedLang,
  missingEntries: Array<{ key: string; sourceText: string }>
): Promise<void> {
  if (lang === 'fr' || lang === 'en' || missingEntries.length === 0) {
    return Promise.resolve();
  }
  if (typeof fetch === 'undefined') {
    return Promise.resolve();
  }

  const pack = ensureStoragePackLoaded(lang);
  let pendingSet = inFlightKeysByLang.get(lang);
  if (!pendingSet) {
    pendingSet = new Set<string>();
    inFlightKeysByLang.set(lang, pendingSet);
  }

  const toFetch = missingEntries.filter(
    (entry) =>
      entry.sourceText &&
      entry.sourceText.trim().length > 0 &&
      !pack[entry.key] &&
      !pendingSet!.has(entry.key)
  );

  if (toFetch.length === 0) {
    return activeLangJobs.get(lang) || Promise.resolve();
  }

  for (const item of toFetch) {
    pendingSet.add(item.key);
  }

  const job = (async () => {
    const CHUNK_SIZE = 28;
    const chunks: Array<Array<{ key: string; sourceText: string }>> = [];
    for (let i = 0; i < toFetch.length; i += CHUNK_SIZE) {
      chunks.push(toFetch.slice(i, i + CHUNK_SIZE));
    }

    const CONCURRENCY = 3;
    let cursor = 0;

    const worker = async () => {
      while (cursor < chunks.length) {
        const chunkIdx = cursor++;
        const chunk = chunks[chunkIdx];
        if (!chunk || chunk.length === 0) continue;
        await fetchAndStoreChunk(lang, chunk, pack, pendingSet!);
      }
    };

    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, chunks.length) }, () => worker()));
  })();

  const prev = activeLangJobs.get(lang);
  const chained = prev ? prev.then(() => job) : job;
  activeLangJobs.set(lang, chained);
  chained.finally(() => {
    if (activeLangJobs.get(lang) === chained) {
      activeLangJobs.delete(lang);
    }
  });
  return chained;
}
