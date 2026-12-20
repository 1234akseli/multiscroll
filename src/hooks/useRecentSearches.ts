import { useState, useCallback, useEffect } from 'react';
import { moderateContent } from '../utils/accountValidation';
import { getScopedStorageKey } from '../utils/storage';

const RECENT_SEARCHES_KEY = 'multiscroll_recent_searches_v1';
const RECENT_SEARCHES_EVENT = 'multiscroll_recent_searches_updated';
const MAX_RECENT_SEARCHES = 10;

function parseRecentSearchesRaw(raw: string | null): string[] {
  if (!raw) return [];
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const item of parsed) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, 80);
    if (trimmed.length < 2) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    if (!moderateContent(trimmed, 'search').allowed) continue;
    seen.add(key);
    clean.push(trimmed);
    if (clean.length >= MAX_RECENT_SEARCHES) break;
  }
  return clean;
}

function readRecentSearchesFromStorage(): string[] {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
      return [];
    }
    const scopedKey = getScopedStorageKey(RECENT_SEARCHES_KEY);
    const scopedRaw = window.localStorage.getItem(scopedKey);
    if (scopedRaw !== null) {
      return parseRecentSearchesRaw(scopedRaw);
    }
    const legacyRaw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    return parseRecentSearchesRaw(legacyRaw);
  } catch {
    return [];
  }
}

function writeRecentSearchesToStorage(list: string[]): void {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
      return;
    }
    const scopedKey = getScopedStorageKey(RECENT_SEARCHES_KEY);
    window.localStorage.setItem(scopedKey, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent(RECENT_SEARCHES_EVENT, { detail: { list } }));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function useRecentSearches() {
  const [recentSearches, setRecentSearches] = useState<string[]>(() =>
    readRecentSearchesFromStorage()
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleSync = () => {
      setRecentSearches(readRecentSearchesFromStorage());
    };
    window.addEventListener('storage', handleSync);
    window.addEventListener(RECENT_SEARCHES_EVENT, handleSync);
    window.addEventListener('multiscroll_account_updated', handleSync);
    return () => {
      window.removeEventListener('storage', handleSync);
      window.removeEventListener(RECENT_SEARCHES_EVENT, handleSync);
      window.removeEventListener('multiscroll_account_updated', handleSync);
    };
  }, []);

  const addSearch = useCallback((rawQuery: string) => {
    const trimmed = String(rawQuery || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (trimmed.length < 2) return;
    if (!moderateContent(trimmed, 'search').allowed) return;

    setRecentSearches((prev) => {
      const lower = trimmed.toLowerCase();
      const filtered = prev.filter((item) => item.toLowerCase() !== lower);
      const next = [trimmed, ...filtered].slice(0, MAX_RECENT_SEARCHES);
      writeRecentSearchesToStorage(next);
      return next;
    });
  }, []);

  const removeSearch = useCallback((targetQuery: string) => {
    const lower = String(targetQuery || '').trim().toLowerCase();
    setRecentSearches((prev) => {
      const next = prev.filter((item) => item.toLowerCase() !== lower);
      writeRecentSearchesToStorage(next);
      return next;
    });
  }, []);

  const clearSearches = useCallback(() => {
    setRecentSearches([]);
    writeRecentSearchesToStorage([]);
  }, []);

  return {
    recentSearches,
    addSearch,
    removeSearch,
    clearSearches,
  };
}
