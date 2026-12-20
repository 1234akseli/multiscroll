import { MediaItem } from '../types/feed';
import { SupportedLang } from './i18n';
import { getActiveAccountScopeKey, storage } from './storage';
import { isPlaceholderPosterUrl } from './smartThumbnailEngine';

const IDB_NAME = 'multiscroll_offline_favorites_v1';
const IDB_VERSION = 1;
const STORE_ITEMS = 'items';
const STORE_BLOBS = 'blobs';
const MAX_CACHED_VIDEO_BYTES = 180 * 1024 * 1024;
const MAX_CACHED_POSTER_BYTES = 8 * 1024 * 1024;

export const OFFLINE_FAVORITES_UPDATED_EVENT = 'multiscroll_offline_favorites_updated';

export interface OfflineFavoriteRecord {
  storageKey: string;
  scope: string;
  postId: string;
  item: MediaItem;
  videoMime: string;
  posterMime: string;
  videoBytes: number;
  posterBytes: number;
  totalBytes: number;
  cachedAt: number;
}

export interface OfflineFavoritesStats {
  count: number;
  totalBytes: number;
  postIds: string[];
  records: OfflineFavoriteRecord[];
}

export interface SyncFavoritesOptions {
  removeUnbookmarked?: boolean;
  scopeOverride?: string;
  onProgress?: (done: number, total: number) => void;
}

interface BlobEntry {
  blobKey: string;
  blob: Blob;
  mimeType: string;
  size: number;
  updatedAt: number;
}

interface CachedObjectUrlEntry {
  videoUrl: string | null;
  posterUrl: string | null;
  cachedAt: number;
}

const activeObjectUrlCache = new Map<string, CachedObjectUrlEntry>();
let dbPromise: Promise<IDBDatabase> | null = null;

export function isIndexedDbSupported(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
  } catch {
    return false;
  }
}

export function isVideoFavoriteItem(item?: Partial<MediaItem> | null): boolean {
  if (!item) return false;
  if (item.type === 'video' || item.category === 'films') return true;
  const mediaUrl = String(item.mediaUrl || '').trim().toLowerCase();
  if (/\.(mp4|webm|mov|m4v|ogv)(\?.*)?$/.test(mediaUrl)) return true;
  if (mediaUrl.startsWith('data:video/')) return true;
  return false;
}

export function formatStorageBytes(bytes: number, lang: SupportedLang = 'fr'): string {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe === 0) return lang === 'fr' ? '0 Mo' : '0 MB';
  const mbLabel = lang === 'fr' ? 'Mo' : 'MB';
  const gbLabel = lang === 'fr' ? 'Go' : 'GB';
  const kbLabel = lang === 'fr' ? 'Ko' : 'KB';
  if (safe < 1024) return `${safe} o`;
  if (safe < 1024 * 1024) return `${Math.max(1, Math.round(safe / 1024))} ${kbLabel}`;
  if (safe < 1024 * 1024 * 1024) {
    const mb = safe / (1024 * 1024);
    return `${mb >= 10 ? mb.toFixed(0) : mb.toFixed(1)} ${mbLabel}`;
  }
  return `${(safe / (1024 * 1024 * 1024)).toFixed(2)} ${gbLabel}`;
}

function emitOfflineFavoritesUpdated(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(OFFLINE_FAVORITES_UPDATED_EVENT));
  } catch {
    // ignore event dispatch errors
  }
}

function resolveScope(scopeOverride?: string): string {
  const cleaned = String(scopeOverride || '').trim();
  return cleaned || getActiveAccountScopeKey();
}

function makeStorageKey(scope: string, postId: string): string {
  return `${scope}::${postId}`;
}

function makeBlobKey(storageKey: string, kind: 'video' | 'poster'): string {
  return `${storageKey}::${kind}`;
}

function revokeCachedObjectUrls(storageKey: string): void {
  const existing = activeObjectUrlCache.get(storageKey);
  if (!existing) return;
  try {
    if (existing.videoUrl && existing.videoUrl.startsWith('blob:')) {
      URL.revokeObjectURL(existing.videoUrl);
    }
    if (existing.posterUrl && existing.posterUrl.startsWith('blob:')) {
      URL.revokeObjectURL(existing.posterUrl);
    }
  } catch {
    // ignore revoke errors
  }
  activeObjectUrlCache.delete(storageKey);
}

function openDatabase(): Promise<IDBDatabase> {
  if (!isIndexedDbSupported()) {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    try {
      const request = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_ITEMS)) {
          const itemsStore = db.createObjectStore(STORE_ITEMS, { keyPath: 'storageKey' });
          itemsStore.createIndex('scope', 'scope', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_BLOBS)) {
          db.createObjectStore(STORE_BLOBS, { keyPath: 'blobKey' });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        dbPromise = null;
        reject(request.error || new Error('Failed to open IndexedDB'));
      };
    } catch (err) {
      dbPromise = null;
      reject(err);
    }
  });

  return dbPromise;
}

function runIdbRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB request error'));
  });
}

function buildFetchCandidates(rawUrl: string): string[] {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:') || trimmed.startsWith('/')) {
    return [trimmed];
  }
  if (/^https?:\/\//i.test(trimmed)) {
    const isSameOrigin =
      typeof window !== 'undefined' && trimmed.startsWith(window.location.origin);
    if (isSameOrigin || trimmed.includes('/api/media-proxy')) {
      return [trimmed];
    }
    return [`/api/media-proxy?url=${encodeURIComponent(trimmed)}`, trimmed];
  }
  return [trimmed];
}

async function fetchMediaBlob(rawUrl: string, maxBytes: number): Promise<Blob | null> {
  const candidates = buildFetchCandidates(rawUrl);
  for (const url of candidates) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const contentLen = Number(res.headers.get('content-length') || '0');
      if (contentLen > maxBytes) continue;
      const blob = await res.blob();
      if (!blob || blob.size <= 0 || blob.size > maxBytes) continue;
      return blob;
    } catch {
      // try next candidate
    }
  }
  return null;
}

export const offlineFavoritesDb = {
  isSupported(): boolean {
    return isIndexedDbSupported();
  },

  isEnabled(): boolean {
    try {
      return Boolean(storage.getAppSettings().offlineFavoritesEnabled);
    } catch {
      return false;
    }
  },

  setEnabled(enabled: boolean): void {
    try {
      storage.saveAppSettings({ offlineFavoritesEnabled: Boolean(enabled) });
      emitOfflineFavoritesUpdated();
    } catch {
      // ignore
    }
  },

  async listRecords(scopeOverride?: string): Promise<OfflineFavoriteRecord[]> {
    if (!isIndexedDbSupported()) return [];
    const scope = resolveScope(scopeOverride);
    try {
      const db = await openDatabase();
      const tx = db.transaction(STORE_ITEMS, 'readonly');
      const store = tx.objectStore(STORE_ITEMS);
      const index = store.index('scope');
      const records = await runIdbRequest<OfflineFavoriteRecord[]>(
        index.getAll(IDBKeyRange.only(scope))
      );
      return (records || []).sort((a, b) => (b.cachedAt || 0) - (a.cachedAt || 0));
    } catch {
      return [];
    }
  },

  async getStats(scopeOverride?: string): Promise<OfflineFavoritesStats> {
    const records = await this.listRecords(scopeOverride);
    const totalBytes = records.reduce((sum, rec) => sum + (Number(rec.totalBytes) || 0), 0);
    return {
      count: records.length,
      totalBytes,
      postIds: records.map((rec) => rec.postId),
      records,
    };
  },

  async getOfflineFavoriteItems(scopeOverride?: string): Promise<MediaItem[]> {
    const records = await this.listRecords(scopeOverride);
    return records.map((rec) => ({
      ...rec.item,
      userBookmarked: true,
    }));
  },

  async hasCachedVideo(postId: string, scopeOverride?: string): Promise<boolean> {
    if (!isIndexedDbSupported() || !postId) return false;
    const scope = resolveScope(scopeOverride);
    const storageKey = makeStorageKey(scope, postId);
    try {
      const db = await openDatabase();
      const tx = db.transaction(STORE_ITEMS, 'readonly');
      const rec = await runIdbRequest<OfflineFavoriteRecord | undefined>(
        tx.objectStore(STORE_ITEMS).get(storageKey)
      );
      return Boolean(rec && rec.videoBytes > 0);
    } catch {
      return false;
    }
  },

  async getCachedMediaUrls(
    postId: string,
    scopeOverride?: string
  ): Promise<{ videoUrl: string | null; posterUrl: string | null }> {
    if (!isIndexedDbSupported() || !postId) {
      return { videoUrl: null, posterUrl: null };
    }
    const scope = resolveScope(scopeOverride);
    const storageKey = makeStorageKey(scope, postId);
    const cachedMem = activeObjectUrlCache.get(storageKey);
    if (cachedMem && (cachedMem.videoUrl || cachedMem.posterUrl)) {
      return { videoUrl: cachedMem.videoUrl, posterUrl: cachedMem.posterUrl };
    }

    try {
      const db = await openDatabase();
      const tx = db.transaction([STORE_ITEMS, STORE_BLOBS], 'readonly');
      const itemReq = tx.objectStore(STORE_ITEMS).get(storageKey);
      const videoBlobReq = tx.objectStore(STORE_BLOBS).get(makeBlobKey(storageKey, 'video'));
      const posterBlobReq = tx.objectStore(STORE_BLOBS).get(makeBlobKey(storageKey, 'poster'));

      const [rec, videoEntry, posterEntry] = await Promise.all([
        runIdbRequest<OfflineFavoriteRecord | undefined>(itemReq),
        runIdbRequest<BlobEntry | undefined>(videoBlobReq),
        runIdbRequest<BlobEntry | undefined>(posterBlobReq),
      ]);

      if (!rec && !videoEntry && !posterEntry) {
        return { videoUrl: null, posterUrl: null };
      }

      const videoUrl = videoEntry?.blob ? URL.createObjectURL(videoEntry.blob) : null;
      const posterUrl = posterEntry?.blob ? URL.createObjectURL(posterEntry.blob) : null;
      activeObjectUrlCache.set(storageKey, {
        videoUrl,
        posterUrl,
        cachedAt: rec?.cachedAt || Date.now(),
      });
      return { videoUrl, posterUrl };
    } catch {
      return { videoUrl: null, posterUrl: null };
    }
  },

  async cacheFavoriteItem(
    item: MediaItem,
    scopeOverride?: string
  ): Promise<OfflineFavoriteRecord | null> {
    if (!isIndexedDbSupported() || !item?.id || !isVideoFavoriteItem(item)) {
      return null;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return null;
    }
    const rawVideoUrl = String(item.mediaUrl || '').trim();
    if (!rawVideoUrl) return null;

    const scope = resolveScope(scopeOverride);
    const storageKey = makeStorageKey(scope, item.id);

    try {
      const db = await openDatabase();
      // Return existing record if already cached with matching mediaUrl
      const readTx = db.transaction(STORE_ITEMS, 'readonly');
      const existing = await runIdbRequest<OfflineFavoriteRecord | undefined>(
        readTx.objectStore(STORE_ITEMS).get(storageKey)
      );
      if (existing && existing.videoBytes > 0 && existing.item?.mediaUrl === item.mediaUrl) {
        return existing;
      }

      const videoBlob = await fetchMediaBlob(rawVideoUrl, MAX_CACHED_VIDEO_BYTES);
      if (!videoBlob) return null;

      let posterBlob: Blob | null = null;
      const rawPosterUrl = String(item.posterUrl || '').trim();
      if (rawPosterUrl && !isPlaceholderPosterUrl(rawPosterUrl)) {
        posterBlob = await fetchMediaBlob(rawPosterUrl, MAX_CACHED_POSTER_BYTES);
      }

      const now = Date.now();
      const record: OfflineFavoriteRecord = {
        storageKey,
        scope,
        postId: item.id,
        item: { ...item, userBookmarked: true },
        videoMime: videoBlob.type || 'video/mp4',
        posterMime: posterBlob?.type || '',
        videoBytes: videoBlob.size,
        posterBytes: posterBlob?.size || 0,
        totalBytes: videoBlob.size + (posterBlob?.size || 0),
        cachedAt: now,
      };

      const writeTx = db.transaction([STORE_ITEMS, STORE_BLOBS], 'readwrite');
      const itemsStore = writeTx.objectStore(STORE_ITEMS);
      const blobsStore = writeTx.objectStore(STORE_BLOBS);

      itemsStore.put(record);
      blobsStore.put({
        blobKey: makeBlobKey(storageKey, 'video'),
        blob: videoBlob,
        mimeType: record.videoMime,
        size: videoBlob.size,
        updatedAt: now,
      } satisfies BlobEntry);

      if (posterBlob) {
        blobsStore.put({
          blobKey: makeBlobKey(storageKey, 'poster'),
          blob: posterBlob,
          mimeType: record.posterMime || 'image/jpeg',
          size: posterBlob.size,
          updatedAt: now,
        } satisfies BlobEntry);
      }

      await new Promise<void>((resolve, reject) => {
        writeTx.oncomplete = () => resolve();
        writeTx.onerror = () => reject(writeTx.error || new Error('IndexedDB write failed'));
        writeTx.onabort = () => reject(writeTx.error || new Error('IndexedDB write aborted'));
      });

      revokeCachedObjectUrls(storageKey);
      emitOfflineFavoritesUpdated();
      return record;
    } catch {
      return null;
    }
  },

  async removeFavoriteItem(postId: string, scopeOverride?: string): Promise<void> {
    if (!isIndexedDbSupported() || !postId) return;
    const scope = resolveScope(scopeOverride);
    const storageKey = makeStorageKey(scope, postId);
    try {
      const db = await openDatabase();
      const tx = db.transaction([STORE_ITEMS, STORE_BLOBS], 'readwrite');
      tx.objectStore(STORE_ITEMS).delete(storageKey);
      tx.objectStore(STORE_BLOBS).delete(makeBlobKey(storageKey, 'video'));
      tx.objectStore(STORE_BLOBS).delete(makeBlobKey(storageKey, 'poster'));
      await new Promise<void>((resolve) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // ignore
    } finally {
      revokeCachedObjectUrls(storageKey);
      emitOfflineFavoritesUpdated();
    }
  },

  async clearAll(scopeOverride?: string): Promise<void> {
    if (!isIndexedDbSupported()) return;
    const scope = resolveScope(scopeOverride);
    try {
      const records = await this.listRecords(scope);
      if (records.length === 0) return;
      const db = await openDatabase();
      const tx = db.transaction([STORE_ITEMS, STORE_BLOBS], 'readwrite');
      const itemsStore = tx.objectStore(STORE_ITEMS);
      const blobsStore = tx.objectStore(STORE_BLOBS);
      for (const rec of records) {
        itemsStore.delete(rec.storageKey);
        blobsStore.delete(makeBlobKey(rec.storageKey, 'video'));
        blobsStore.delete(makeBlobKey(rec.storageKey, 'poster'));
        revokeCachedObjectUrls(rec.storageKey);
      }
      await new Promise<void>((resolve) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // ignore
    } finally {
      emitOfflineFavoritesUpdated();
    }
  },

  async syncFavorites(
    items: MediaItem[],
    options: SyncFavoritesOptions = {}
  ): Promise<{ synced: number; failed: number; totalBytes: number }> {
    if (!isIndexedDbSupported()) {
      return { synced: 0, failed: 0, totalBytes: 0 };
    }
    const scope = resolveScope(options.scopeOverride);
    const uniqueMap = new Map<string, MediaItem>();
    for (const item of items) {
      if (item?.id && isVideoFavoriteItem(item)) {
        uniqueMap.set(item.id, item);
      }
    }
    const videoItems = Array.from(uniqueMap.values());
    const total = videoItems.length;

    if (options.removeUnbookmarked) {
      const existing = await this.listRecords(scope);
      for (const rec of existing) {
        if (!uniqueMap.has(rec.postId)) {
          await this.removeFavoriteItem(rec.postId, scope);
        }
      }
    }

    let synced = 0;
    let failed = 0;
    let done = 0;

    for (const item of videoItems) {
      const record = await this.cacheFavoriteItem(item, scope);
      done += 1;
      if (record) {
        synced += 1;
      } else {
        failed += 1;
      }
      options.onProgress?.(done, total);
    }

    const stats = await this.getStats(scope);
    return {
      synced,
      failed,
      totalBytes: stats.totalBytes,
    };
  },
};
