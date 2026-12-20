/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { optimizeImageBeforeUpload } from './mediaOptimizer';
import { isFirebaseStorageReady, uploadFileToFirebaseStorage } from '../firebase';

export interface ChunkUploadOptions {
  file: File;
  onProgress?: (percent: number, statusText?: string) => void;
  signal?: AbortSignal;
  preferServerCdn?: boolean;
}

export interface ChunkUploadResult {
  url: string;
  size: number;
  filename: string;
  resumed: boolean;
  provider?: 'firebase_storage' | 'multiscroll_cdn';
}

const SESSION_MAP_KEY = 'multiscroll_resumable_uploads_v2';
const DEFAULT_CHUNK_SIZE = 768 * 1024;
const MEDIUM_FILE_CHUNK_SIZE = 2560 * 1024; // 2.5 MB chunks for >= 60 MB
const MULTI_HOUR_CHUNK_SIZE = 6 * 1024 * 1024; // 6 MB chunks for >= 400 MB (1h-4h+ films)

function pickChunkSize(fileSize: number): number {
  if (fileSize >= 400 * 1024 * 1024) return MULTI_HOUR_CHUNK_SIZE;
  if (fileSize >= 60 * 1024 * 1024) return MEDIUM_FILE_CHUNK_SIZE;
  return DEFAULT_CHUNK_SIZE;
}

function buildFileFingerprint(file: File): string {
  return `${file.name}__${file.size}__${file.lastModified}`;
}

interface StoredUploadSession {
  uploadId: string;
  chunkSize: number;
}

function getStoredUploadSession(fingerprint: string): StoredUploadSession | null {
  try {
    const raw = localStorage.getItem(SESSION_MAP_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, StoredUploadSession>;
    return map[fingerprint] || null;
  } catch {
    return null;
  }
}

function saveStoredUploadSession(fingerprint: string, session: StoredUploadSession): void {
  try {
    const raw = localStorage.getItem(SESSION_MAP_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, StoredUploadSession>) : {};
    map[fingerprint] = session;
    localStorage.setItem(SESSION_MAP_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function clearStoredUploadSession(fingerprint: string): void {
  try {
    const raw = localStorage.getItem(SESSION_MAP_KEY);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, StoredUploadSession>;
    delete map[fingerprint];
    localStorage.setItem(SESSION_MAP_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

async function waitForNetworkOnline(
  signal: AbortSignal | undefined,
  onWaiting?: () => void
): Promise<void> {
  if (typeof navigator === 'undefined' || navigator.onLine !== false) return;
  onWaiting?.();
  await new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const onOnline = () => {
      cleanup();
      resolve();
    };
    const onAbort = () => {
      cleanup();
      reject(new DOMException('Aborted', 'AbortError'));
    };
    const poll = window.setInterval(() => {
      if (navigator.onLine !== false) {
        cleanup();
        resolve();
      }
    }, 1500);
    const cleanup = () => {
      window.clearInterval(poll);
      window.removeEventListener('online', onOnline);
      signal?.removeEventListener('abort', onAbort);
    };
    window.addEventListener('online', onOnline);
    signal?.addEventListener('abort', onAbort);
  });
}

async function fetchWithChunkTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 60000,
  outerSignal?: AbortSignal
): Promise<Response> {
  const ctrl = new AbortController();
  const onOuterAbort = () => ctrl.abort();
  if (outerSignal) {
    if (outerSignal.aborted) ctrl.abort();
    else outerSignal.addEventListener('abort', onOuterAbort);
  }
  const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    window.clearTimeout(timer);
    outerSignal?.removeEventListener('abort', onOuterAbort);
  }
}

/**
 * Uploads any video (<10 min), multi-hour film (1h-4h+), photo, or audio file permanently to the MultiScroll Cloud CDN.
 * Images are compressed client-side when beneficial, verified users try Firebase Storage first (up to 40 MB)
 * and automatically fall back to disk-backed chunked resumable CDN upload with network drop recovery.
 */
export async function uploadMediaWithResume({
  file: rawFile,
  onProgress,
  signal,
  preferServerCdn = false,
}: ChunkUploadOptions): Promise<ChunkUploadResult> {
  let file = rawFile;
  if (String(rawFile.type || '').toLowerCase().startsWith('image/')) {
    const opt = await optimizeImageBeforeUpload(rawFile);
    if (opt.compressed) {
      file = opt.file;
      onProgress?.(6, 'Image optimisée pour un chargement rapide...');
    }
  }

  // Try direct Firebase Cloud Storage for verified users on files <= 100 MB (unless caller forces local CDN)
  if (!preferServerCdn && file.size <= 100 * 1024 * 1024 && isFirebaseStorageReady()) {
    const folder = String(file.type || '').startsWith('audio/')
      ? 'audio'
      : String(file.type || '').startsWith('video/')
      ? 'videos'
      : String(file.type || '').startsWith('image/')
      ? 'uploads'
      : 'uploads';
    const cloudRes = await uploadFileToFirebaseStorage(
      file,
      folder,
      file.name,
      (pct) => onProgress?.(pct, 'Envoi vers le stockage Cloud...'),
      signal
    );
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    if (cloudRes?.url) {
      return {
        url: cloudRes.url,
        size: cloudRes.size,
        filename: file.name,
        resumed: false,
        provider: 'firebase_storage',
      };
    }
  }

  // Fast raw upload path with automatic retry for small files <= 2 MB
  if (file.size <= 2 * 1024 * 1024) {
    onProgress?.(15);
    let lastErr: unknown = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await waitForNetworkOnline(signal, () =>
          onProgress?.(15, 'Connexion perdue — en attente du réseau...')
        );
        const resp = await fetchWithChunkTimeout(
          '/api/upload/raw',
          {
            method: 'POST',
            headers: {
              'Content-Type': file.type || 'application/octet-stream',
              'X-Filename': encodeURIComponent(file.name),
            },
            body: file,
          },
          30000,
          signal
        );
        if (!resp.ok) {
          const errText = await resp.text().catch(() => '');
          if (resp.status >= 400 && resp.status < 500) {
            throw new Error(errText || `Upload refusé (${resp.status})`);
          }
          throw new Error(errText || `Upload failed (${resp.status})`);
        }
        const data = await resp.json();
        onProgress?.(100);
        return {
          url: data.url,
          size: data.size || file.size,
          filename: data.filename || file.name,
          resumed: false,
          provider: 'multiscroll_cdn',
        };
      } catch (err) {
        if ((err as any)?.name === 'AbortError' && signal?.aborted) throw err;
        lastErr = err;
        if (attempt < 2) {
          onProgress?.(15, `Nouvelle tentative d'envoi (${attempt + 2}/3)...`);
          await new Promise((r) => setTimeout(r, (attempt + 1) * 700));
        }
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error('Échec du téléversement.');
  }

  const fingerprint = buildFileFingerprint(file);
  const stored = getStoredUploadSession(fingerprint);
  let chunkSize = stored?.chunkSize || pickChunkSize(file.size);
  let totalChunks = Math.ceil(file.size / chunkSize);
  let uploadId: string | null = stored?.uploadId || null;
  let startChunk = 0;
  let resumed = false;

  if (uploadId) {
    try {
      const statusResp = await fetchWithChunkTimeout(
        `/api/upload/status/${encodeURIComponent(uploadId)}`,
        { method: 'GET' },
        12000,
        signal
      );
      if (statusResp.ok) {
        const statusData = await statusResp.json();
        if (statusData.status === 'completed' && statusData.url) {
          clearStoredUploadSession(fingerprint);
          onProgress?.(100);
          return {
            url: statusData.url,
            size: statusData.size || file.size,
            filename: statusData.filename || file.name,
            resumed: true,
          };
        }
        if (typeof statusData.chunkSize === 'number' && statusData.chunkSize > 0) {
          chunkSize = statusData.chunkSize;
          totalChunks = Math.ceil(file.size / chunkSize);
        }
        if (typeof statusData.nextChunkIndex === 'number' && statusData.nextChunkIndex > 0) {
          startChunk = Math.min(totalChunks, statusData.nextChunkIndex);
          resumed = true;
          onProgress?.(
            Math.round((startChunk / totalChunks) * 95),
            `Reprise automatique au fragment ${startChunk}/${totalChunks}...`
          );
        }
      } else {
        uploadId = null;
        clearStoredUploadSession(fingerprint);
      }
    } catch {
      uploadId = null;
    }
  }

  if (!uploadId) {
    chunkSize = pickChunkSize(file.size);
    totalChunks = Math.ceil(file.size / chunkSize);
    const initResp = await fetchWithChunkTimeout(
      '/api/upload/init',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type || 'application/octet-stream',
          totalSize: file.size,
          totalChunks,
          chunkSize,
        }),
      },
      15000,
      signal
    );
    if (!initResp.ok) {
      const errBody = await initResp.json().catch(() => null);
      throw new Error(errBody?.error || `Impossible d'initialiser le transfert (${initResp.status})`);
    }
    const initData = await initResp.json();
    uploadId = String(initData.uploadId);
    if (typeof initData.chunkSizeRecommended === 'number' && initData.chunkSizeRecommended > 0) {
      chunkSize = initData.chunkSizeRecommended;
      totalChunks = Math.ceil(file.size / chunkSize);
    }
    saveStoredUploadSession(fingerprint, { uploadId, chunkSize });
  }

  const backoffSchedule = [800, 1600, 3000, 5000, 8000];
  const activeUploadId = uploadId;
  let completedChunksCount = startChunk;
  let highestPctReported = Math.min(95, Math.round((startChunk / totalChunks) * 95));
  let nextIdx = startChunk;

  const uploadSingleChunk = async (idx: number) => {
    const startByte = idx * chunkSize;
    const endByte = Math.min(file.size, startByte + chunkSize);
    const slice = file.slice(startByte, endByte);

    let attempt = 0;
    let uploaded = false;
    while (attempt < 6 && !uploaded) {
      try {
        await waitForNetworkOnline(signal, () =>
          onProgress?.(
            highestPctReported,
            'Connexion perdue — en attente du réseau...'
          )
        );
        const chunkResp = await fetchWithChunkTimeout(
          `/api/upload/chunk/${encodeURIComponent(activeUploadId)}?index=${idx}`,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: slice,
          },
          60000,
          signal
        );
        if (!chunkResp.ok) {
          throw new Error(`Chunk ${idx} failed (${chunkResp.status})`);
        }
        uploaded = true;
      } catch (err) {
        if ((err as any)?.name === 'AbortError' && signal?.aborted) throw err;
        attempt++;
        if (attempt >= 6) throw err;
        onProgress?.(
          highestPctReported,
          `Micro-coupure réseau — reprise fragment ${idx + 1}/${totalChunks} (${attempt}/5)...`
        );
        await new Promise((r) =>
          setTimeout(r, backoffSchedule[Math.min(attempt - 1, backoffSchedule.length - 1)])
        );
      }
    }

    completedChunksCount++;
    const pct = Math.min(96, Math.round((completedChunksCount / totalChunks) * 96));
    if (pct > highestPctReported) highestPctReported = pct;
    onProgress?.(
      highestPctReported,
      totalChunks > 8 ? `Transfert résilient (${completedChunksCount}/${totalChunks} fragments)` : undefined
    );
  };

  // Use 2 parallel chunk workers for large multi-hour files (> 12 chunks) to cut upload time in half
  const concurrency = totalChunks - startChunk > 12 ? 2 : 1;
  const workers = Array.from({ length: concurrency }, async () => {
    while (true) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const idx = nextIdx++;
      if (idx >= totalChunks) break;
      await uploadSingleChunk(idx);
    }
  });
  await Promise.all(workers);

  onProgress?.(97, 'Assemblage et vérification du fichier...');
  let done: any = null;
  let lastCompleteErr: unknown = null;
  for (let cAttempt = 0; cAttempt < 3; cAttempt++) {
    try {
      const completeResp = await fetchWithChunkTimeout(
        `/api/upload/complete/${encodeURIComponent(activeUploadId)}`,
        { method: 'POST' },
        90000,
        signal
      );
      if (!completeResp.ok && completeResp.status !== 202) {
        const errJson = await completeResp.json().catch(() => null);
        throw new Error(errJson?.error || `Finalisation upload échouée (${completeResp.status})`);
      }
      const completeJson = await completeResp.json();
      if (completeResp.status === 202 || completeJson?.status === 'assembling') {
        // Poll async streaming assembly for multi-hour films without hitting request timeouts
        const maxPollMs = 15 * 60 * 1000;
        const pollStartedAt = Date.now();
        while (Date.now() - pollStartedAt < maxPollMs) {
          if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
          await new Promise((r) => setTimeout(r, 850));
          const stResp = await fetchWithChunkTimeout(
            `/api/upload/status/${encodeURIComponent(activeUploadId)}`,
            { method: 'GET' },
            15000,
            signal
          );
          if (!stResp.ok) {
            throw new Error(`Suivi assemblage impossible (${stResp.status})`);
          }
          const stJson = await stResp.json();
          if (stJson?.status === 'completed' && stJson?.url) {
            done = stJson;
            break;
          }
          if (stJson?.status === 'error') {
            throw new Error(stJson?.error || 'Erreur assemblage serveur.');
          }
          const asmPct = Number(stJson?.assemblyProgress || 0);
          onProgress?.(
            asmPct >= 50 ? 99 : 98,
            `Assemblage serveur du film (${asmPct}%)...`
          );
        }
        if (!done) throw new Error('Délai d’assemblage dépassé.');
      } else {
        done = completeJson;
      }
      break;
    } catch (err) {
      if ((err as any)?.name === 'AbortError' && signal?.aborted) throw err;
      lastCompleteErr = err;
      if (cAttempt < 2) {
        await new Promise((r) => setTimeout(r, (cAttempt + 1) * 1200));
      }
    }
  }
  if (!done) {
    throw lastCompleteErr instanceof Error ? lastCompleteErr : new Error('Finalisation upload échouée.');
  }

  clearStoredUploadSession(fingerprint);
  onProgress?.(100);

  return {
    url: done.url,
    size: done.size || file.size,
    filename: done.filename || file.name,
    resumed,
  };
}
