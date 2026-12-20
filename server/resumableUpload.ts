/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import express from 'express';
import {
  ensureBrowserPlayableVideo,
  isValidUploadedMediaBuffer,
  streamMediaWithRange,
} from './mediaStreaming.js';

interface UploadSessionMeta {
  uploadId: string;
  filename: string;
  ext: string;
  mimeType: string;
  totalSize: number;
  totalChunks: number;
  chunkSize?: number;
  receivedChunks: number[];
  createdAt: number;
  assemblyState?: 'idle' | 'assembling' | 'completed' | 'error';
  assemblyProgress?: number;
  assemblyError?: string;
  assembledResult?: {
    url: string;
    cdnUrl: string;
    filename: string;
    size: number;
  };
}

const sessions = new Map<string, UploadSessionMeta>();
const receivedChunkSets = new Map<string, Set<number>>();
const assemblyJobs = new Map<string, Promise<void>>();

const MAX_CHUNKS_SUPPORTED = 100000;
const MAX_CHUNK_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB chunks for multi-hour 1h-4h+ films
const ASYNC_ASSEMBLY_THRESHOLD_CHUNKS = 24;

function sanitizeExt(filename: string, mimeType: string): string {
  const extMatch = path.basename(filename).match(/\.[a-zA-Z0-9]+$/);
  const rawExt = extMatch ? extMatch[0].toLowerCase() : '';
  const allowed = ['.mp4', '.webm', '.mov', '.mkv', '.avi', '.ogv', '.m4v', '.mp3', '.wav', '.m4a', '.aac', '.flac', '.ogg', '.png', '.jpg', '.jpeg', '.webp', '.gif'];
  if (rawExt && allowed.includes(rawExt)) return rawExt;
  const ct = mimeType.toLowerCase();
  if (ct.includes('video/webm')) return '.webm';
  if (ct.includes('video/quicktime')) return '.mov';
  if (ct.includes('video/')) return '.mp4';
  if (ct.includes('audio/aac')) return '.aac';
  if (ct.includes('audio/flac')) return '.flac';
  if (ct.includes('audio/')) return '.mp3';
  if (ct.includes('image/png')) return '.png';
  if (ct.includes('image/webp')) return '.webp';
  if (ct.includes('image/gif')) return '.gif';
  if (ct.includes('image/')) return '.jpg';
  return '.mp4';
}

function getReceivedSet(meta: UploadSessionMeta): Set<number> {
  let set = receivedChunkSets.get(meta.uploadId);
  if (!set) {
    set = new Set(meta.receivedChunks || []);
    receivedChunkSets.set(meta.uploadId, set);
  }
  return set;
}

async function saveSessionMetaDiskAsync(chunksRoot: string, meta: UploadSessionMeta): Promise<void> {
  try {
    const dir = path.join(chunksRoot, meta.uploadId);
    await fs.promises.mkdir(dir, { recursive: true });
    const set = receivedChunkSets.get(meta.uploadId);
    const snapshot: UploadSessionMeta = {
      ...meta,
      receivedChunks: set ? Array.from(set).sort((a, b) => a - b) : meta.receivedChunks,
    };
    const tmpPath = path.join(dir, 'meta.json.tmp');
    await fs.promises.writeFile(tmpPath, JSON.stringify(snapshot), 'utf-8');
    await fs.promises.rename(tmpPath, path.join(dir, 'meta.json'));
  } catch {
    // ignore disk metadata failure
  }
}

async function resolveSessionMetaAsync(chunksRoot: string, uploadId: string): Promise<UploadSessionMeta | null> {
  const cached = sessions.get(uploadId);
  if (cached) return cached;

  const sessionDir = path.resolve(chunksRoot, uploadId);
  if (!sessionDir.startsWith(path.resolve(chunksRoot) + path.sep)) return null;
  const metaPath = path.join(sessionDir, 'meta.json');

  try {
    const raw = await fs.promises.readFile(metaPath, 'utf-8');
    const parsed = JSON.parse(raw) as UploadSessionMeta;
    if (!parsed || !parsed.uploadId) return null;

    // Reconcile receivedChunks from disk so restarts never lose uploaded fragments
    const files = await fs.promises.readdir(sessionDir);
    const onDisk: number[] = [];
    for (const f of files) {
      const m = /^part_(\d+)$/.exec(f);
      if (m) onDisk.push(Number(m[1]));
    }
    const merged = Array.from(new Set([...(parsed.receivedChunks || []), ...onDisk])).sort((a, b) => a - b);
    parsed.receivedChunks = merged;
    if (parsed.assemblyState === 'assembling') {
      parsed.assemblyState = 'idle';
      parsed.assemblyProgress = 0;
    }
    sessions.set(uploadId, parsed);
    receivedChunkSets.set(uploadId, new Set(merged));
    return parsed;
  } catch {
    return null;
  }
}

async function pipePartIntoWriteStream(partPath: string, writeStream: fs.WriteStream): Promise<number> {
  return new Promise<number>((resolve, reject) => {
    let bytesWritten = 0;
    const rs = fs.createReadStream(partPath, { highWaterMark: 512 * 1024 });
    rs.on('data', (chunk) => {
      bytesWritten += chunk.length;
      if (!writeStream.write(chunk)) {
        rs.pause();
        writeStream.once('drain', () => {
          if (!rs.destroyed) rs.resume();
        });
      }
    });
    rs.on('error', (err) => reject(err));
    rs.on('end', () => resolve(bytesWritten));
  });
}

async function assembleUploadSession(
  chunksRoot: string,
  uploadsDir: string,
  meta: UploadSessionMeta
): Promise<{ url: string; cdnUrl: string; filename: string; size: number }> {
  const chunkDir = path.resolve(chunksRoot, meta.uploadId);
  const finalFilename = `upload_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${meta.ext}`;
  const finalPath = path.resolve(uploadsDir, finalFilename);
  if (!finalPath.startsWith(path.resolve(uploadsDir) + path.sep)) {
    throw new Error('Chemin cible invalide.');
  }

  meta.assemblyState = 'assembling';
  meta.assemblyProgress = 0;
  meta.assemblyError = undefined;

  const writeStream = fs.createWriteStream(finalPath, { highWaterMark: 512 * 1024 });
  let assembledSize = 0;

  try {
    for (let i = 0; i < meta.totalChunks; i++) {
      const partPath = path.join(chunkDir, `part_${String(i).padStart(6, '0')}`);
      try {
        await fs.promises.access(partPath, fs.constants.R_OK);
      } catch {
        writeStream.destroy();
        await fs.promises.rm(finalPath, { force: true }).catch(() => {});
        throw new Error(`Fragment ${i} manquant. Reprenez le transfert.`);
      }

      const partBytes = await pipePartIntoWriteStream(partPath, writeStream);
      assembledSize += partBytes;
      meta.assemblyProgress = Math.min(98, Math.round(((i + 1) / meta.totalChunks) * 98));
    }

    await new Promise<void>((resolve, reject) => {
      writeStream.once('error', reject);
      writeStream.end(() => resolve());
    });

    // Validate assembled file signature & minimum viable size
    try {
      const fh = await fs.promises.open(finalPath, 'r');
      const headLen = Math.min(assembledSize, 512);
      const headBuf = Buffer.alloc(headLen);
      await fh.read(headBuf, 0, headLen, 0);
      await fh.close();

      const isVid = ['.mp4', '.m4v', '.mov', '.webm', '.mkv', '.avi', '.ogv'].includes(meta.ext.toLowerCase());
      if (isVid && assembledSize < 256) {
        await fs.promises.rm(finalPath, { force: true }).catch(() => {});
        sessions.delete(meta.uploadId);
        receivedChunkSets.delete(meta.uploadId);
        await fs.promises.rm(chunkDir, { recursive: true, force: true }).catch(() => {});
        throw new Error('Fichier vidéo corrompu ou trop petit (< 256 octets).');
      }

      const checkBuf =
        assembledSize > 512
          ? Buffer.concat([headBuf, Buffer.alloc(Math.min(256, assembledSize - headBuf.length))])
          : headBuf;
      const sigCheck = isValidUploadedMediaBuffer(checkBuf, meta.ext);
      if (!sigCheck.valid) {
        await fs.promises.rm(finalPath, { force: true }).catch(() => {});
        sessions.delete(meta.uploadId);
        receivedChunkSets.delete(meta.uploadId);
        await fs.promises.rm(chunkDir, { recursive: true, force: true }).catch(() => {});
        throw new Error(sigCheck.reason || 'Fichier média invalide.');
      }
    } catch (sigErr: any) {
      if (sigErr && /corrompu|invalide|trop petit/i.test(String(sigErr.message || ''))) {
        throw sigErr;
      }
    }

    const normalized = await ensureBrowserPlayableVideo(finalPath);
    const result = {
      url: `/uploads/${normalized.filename}`,
      cdnUrl: `/cdn/media/${normalized.filename}`,
      filename: normalized.filename,
      size: normalized.bytes || assembledSize,
    };

    meta.assemblyState = 'completed';
    meta.assemblyProgress = 100;
    meta.assembledResult = result;
    await saveSessionMetaDiskAsync(chunksRoot, meta);

    // Clean up part files asynchronously while keeping short-lived completed metadata in memory for status polling
    setTimeout(() => {
      sessions.delete(meta.uploadId);
      receivedChunkSets.delete(meta.uploadId);
      fs.promises.rm(chunkDir, { recursive: true, force: true }).catch(() => {});
    }, 5 * 60 * 1000).unref();

    // Remove individual part_* files immediately to reclaim disk space for 1h+ multi-GB films
    fs.promises
      .readdir(chunkDir)
      .then((files) =>
        Promise.all(
          files
            .filter((f) => f.startsWith('part_'))
            .map((f) => fs.promises.rm(path.join(chunkDir, f), { force: true }).catch(() => {}))
        )
      )
      .catch(() => {});

    return result;
  } catch (err: any) {
    writeStream.destroy();
    meta.assemblyState = 'error';
    meta.assemblyError = String(err?.message || 'Erreur lors de la reconstruction du fichier vidéo.');
    throw err;
  }
}

export function registerResumableUploadAndCdnRoutes(app: Express, uploadsDir: string) {
  const chunksRoot = path.join(uploadsDir, '_chunks');
  if (!fs.existsSync(chunksRoot)) {
    fs.mkdirSync(chunksRoot, { recursive: true });
  }

  // Async cleanup of abandoned chunk folders > 24 hours old every 30 min
  setInterval(async () => {
    const cutoff = Date.now() - 24 * 3600 * 1000;
    for (const [id, s] of sessions.entries()) {
      if (s.createdAt < cutoff) {
        sessions.delete(id);
        receivedChunkSets.delete(id);
        await fs.promises.rm(path.join(chunksRoot, id), { recursive: true, force: true }).catch(() => {});
      }
    }
    try {
      const entries = await fs.promises.readdir(chunksRoot);
      for (const entry of entries) {
        const dir = path.join(chunksRoot, entry);
        const st = await fs.promises.stat(dir).catch(() => null);
        if (st && st.isDirectory() && st.mtimeMs < cutoff && !sessions.has(entry)) {
          await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {});
        }
      }
    } catch {
      // ignore cleanup error
    }
  }, 30 * 60 * 1000).unref();

  // CDN delivery endpoint with ETag, immutable caching, explicit Range 206, HEAD, and CORS/CORP headers
  const serveCdnMedia = async (req: Request, res: Response) => {
    const rawName = path.basename(String(req.params.filename || ''));
    if (!rawName || rawName === '_chunks') {
      return res.status(404).end();
    }
    const targetPath = path.resolve(uploadsDir, rawName);
    if (!targetPath.startsWith(path.resolve(uploadsDir) + path.sep)) {
      return res.status(404).json({ error: 'Média introuvable sur le CDN.' });
    }
    return streamMediaWithRange(req, res, targetPath, 'public, max-age=31536000, immutable');
  };
  app.head('/cdn/media/:filename', serveCdnMedia);
  app.get('/cdn/media/:filename', serveCdnMedia);

  // Init resumable upload (supports 1h-5h+ multi-GB films with preflight disk check)
  app.post('/api/upload/init', express.json(), async (req: Request, res: Response) => {
    const filename = path.basename(String(req.body?.filename || 'video.mp4'));
    const mimeType = String(req.body?.mimeType || 'video/mp4');
    const totalSize = Math.max(0, Number(req.body?.totalSize || 0));
    const totalChunks = Math.max(1, Math.min(MAX_CHUNKS_SUPPORTED, Number(req.body?.totalChunks || 1)));
    const chunkSize = Math.max(
      256 * 1024,
      Math.min(MAX_CHUNK_SIZE_BYTES, Number(req.body?.chunkSize || 768 * 1024))
    );

    if (
      /\.(svg|html?|xhtml|js|mjs|cjs|php|sh|exe|bat)$/i.test(filename) ||
      mimeType.toLowerCase().includes('svg') ||
      mimeType.toLowerCase().includes('javascript')
    ) {
      return res.status(400).json({ error: 'Type de fichier interdit pour des raisons de sécurité.' });
    }

    // Check available disk space when supported (requires ~1.1x while assembling parts -> final)
    if (totalSize > 10 * 1024 * 1024 && typeof fs.promises.statfs === 'function') {
      try {
        const fsStats = await fs.promises.statfs(uploadsDir);
        const freeBytes = Number(fsStats.bavail) * Number(fsStats.bsize);
        if (Number.isFinite(freeBytes) && freeBytes > 0 && freeBytes < totalSize * 1.15) {
          return res.status(507).json({
            error: 'Espace stockage serveur insuffisant pour héberger un film de cette taille.',
          });
        }
      } catch {
        // ignore statfs unsupported
      }
    }

    const uploadId = `up_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
    const ext = sanitizeExt(filename, mimeType);
    const sessionDir = path.join(chunksRoot, uploadId);
    await fs.promises.mkdir(sessionDir, { recursive: true });

    const meta: UploadSessionMeta = {
      uploadId,
      filename,
      ext,
      mimeType,
      totalSize,
      totalChunks,
      chunkSize,
      receivedChunks: [],
      createdAt: Date.now(),
      assemblyState: 'idle',
      assemblyProgress: 0,
    };
    sessions.set(uploadId, meta);
    receivedChunkSets.set(uploadId, new Set());
    await saveSessionMetaDiskAsync(chunksRoot, meta);
    return res.json({ success: true, uploadId, chunkSizeRecommended: chunkSize });
  });

  // Status check for resuming after drop/restart AND polling async multi-GB assembly
  app.get('/api/upload/status/:uploadId', async (req: Request, res: Response) => {
    const uploadId = path.basename(String(req.params.uploadId || ''));
    const meta = await resolveSessionMetaAsync(chunksRoot, uploadId);
    if (!meta) {
      return res.status(404).json({ error: 'Session de transfert expirée.' });
    }
    const receivedSet = getReceivedSet(meta);
    let nextChunkIndex = 0;
    while (receivedSet.has(nextChunkIndex) && nextChunkIndex < meta.totalChunks) {
      nextChunkIndex++;
    }
    return res.json({
      success: true,
      uploadId,
      status: meta.assemblyState || 'idle',
      assemblyProgress: meta.assemblyProgress || 0,
      error: meta.assemblyError,
      ...(meta.assembledResult ? meta.assembledResult : {}),
      totalChunks: meta.totalChunks,
      chunkSize: meta.chunkSize || 768 * 1024,
      receivedCount: receivedSet.size,
      nextChunkIndex,
    });
  });

  // Upload a single binary chunk asynchronously (non-blocking)
  app.put(
    '/api/upload/chunk/:uploadId',
    express.raw({ type: '*/*', limit: '12mb' }),
    async (req: Request, res: Response) => {
      const uploadId = path.basename(String(req.params.uploadId || ''));
      const meta = await resolveSessionMetaAsync(chunksRoot, uploadId);
      if (!meta) {
        return res.status(404).json({ error: 'Session introuvable.' });
      }
      const chunkIndex = Number(req.query.index);
      if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= meta.totalChunks) {
        return res.status(400).json({ error: 'Index de fragment invalide.' });
      }
      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (buf.length === 0) {
        return res.status(400).json({ error: 'Fragment vide.' });
      }

      const chunkDir = path.resolve(chunksRoot, uploadId);
      const chunkPath = path.resolve(chunkDir, `part_${String(chunkIndex).padStart(6, '0')}`);
      if (!chunkPath.startsWith(chunkDir + path.sep)) {
        return res.status(400).json({ error: 'Chemin invalide.' });
      }

      await fs.promises.writeFile(chunkPath, buf);
      const set = getReceivedSet(meta);
      set.add(chunkIndex);

      // Persist metadata snapshot every 16 chunks without blocking response
      if (set.size % 16 === 0 || set.size === meta.totalChunks) {
        void saveSessionMetaDiskAsync(chunksRoot, meta);
      }

      return res.json({ success: true, chunkIndex, bytes: buf.length });
    }
  );

  // Assemble final file permanently into uploadsDir (streaming + background async for large 1h+ films)
  app.post('/api/upload/complete/:uploadId', async (req: Request, res: Response) => {
    const uploadId = path.basename(String(req.params.uploadId || ''));
    const meta = await resolveSessionMetaAsync(chunksRoot, uploadId);
    if (!meta) {
      return res.status(404).json({ error: 'Session de transfert introuvable.' });
    }

    if (meta.assemblyState === 'completed' && meta.assembledResult) {
      return res.json({
        success: true,
        status: 'completed',
        ...meta.assembledResult,
      });
    }

    if (meta.assemblyState === 'assembling' || assemblyJobs.has(uploadId)) {
      return res.status(202).json({
        success: true,
        status: 'assembling',
        uploadId,
        assemblyProgress: meta.assemblyProgress || 0,
      });
    }

    if (meta.totalChunks > ASYNC_ASSEMBLY_THRESHOLD_CHUNKS) {
      const job = assembleUploadSession(chunksRoot, uploadsDir, meta)
        .then(() => {})
        .catch((err) => {
          console.error('Background chunk assembly error:', err);
        })
        .finally(() => {
          assemblyJobs.delete(uploadId);
        });
      assemblyJobs.set(uploadId, job);

      return res.status(202).json({
        success: true,
        status: 'assembling',
        uploadId,
        assemblyProgress: 0,
      });
    }

    try {
      const result = await assembleUploadSession(chunksRoot, uploadsDir, meta);
      return res.json({
        success: true,
        status: 'completed',
        ...result,
      });
    } catch (err: any) {
      const msg = String(err?.message || 'Erreur lors de la reconstruction du fichier vidéo.');
      const isClientErr = /manquant|corrompu|invalide|trop petit/i.test(msg);
      return res.status(isClientErr ? 400 : 500).json({ error: msg });
    }
  });
}
