/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { Request, Response } from 'express';

const execFileAsync = promisify(execFile);

const VIDEO_EXTS_FOR_NORMALIZE = new Set([
  '.mp4',
  '.m4v',
  '.mov',
  '.mkv',
  '.avi',
  '.ogv',
  '.webm',
]);

const BROWSER_SAFE_VIDEO_CODECS = new Set(['h264', 'vp8', 'vp9', 'av1']);
const BROWSER_SAFE_AUDIO_CODECS = new Set(['aac', 'mp3', 'opus', 'vorbis', 'flac', 'mp4a']);

/**
 * Ensures any uploaded video is browser-playable with `moov` atom at the start (`+faststart`)
 * and H.264/AAC encoding when source codec/container (.mov, .mkv, .avi, HEVC, etc.) isn't natively streamable.
 */
export async function ensureBrowserPlayableVideo(filePath: string): Promise<{
  finalPath: string;
  filename: string;
  bytes: number;
  transcoded: boolean;
}> {
  const dir = path.dirname(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const baseName = path.basename(filePath);
  const stat = await fs.promises.stat(filePath).catch(() => null);
  const origBytes = stat?.size || 0;

  if (!stat || !stat.isFile() || !VIDEO_EXTS_FOR_NORMALIZE.has(ext) || origBytes < 256) {
    return { finalPath: filePath, filename: baseName, bytes: origBytes, transcoded: false };
  }

  let videoCodec = '';
  let audioCodec = '';
  try {
    const { stdout } = await execFileAsync(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'stream=codec_type,codec_name',
        '-of',
        'json',
        filePath,
      ],
      { timeout: 8000, maxBuffer: 512 * 1024 }
    );
    const parsed = JSON.parse(stdout || '{}');
    const streams = Array.isArray(parsed?.streams) ? parsed.streams : [];
    for (const s of streams) {
      if (s?.codec_type === 'video' && !videoCodec) {
        videoCodec = String(s.codec_name || '').toLowerCase();
      } else if (s?.codec_type === 'audio' && !audioCodec) {
        audioCodec = String(s.codec_name || '').toLowerCase();
      }
    }
  } catch {
    return { finalPath: filePath, filename: baseName, bytes: origBytes, transcoded: false };
  }

  if (!videoCodec) {
    return { finalPath: filePath, filename: baseName, bytes: origBytes, transcoded: false };
  }

  const isVideoSafe = BROWSER_SAFE_VIDEO_CODECS.has(videoCodec);
  const isAudioSafe = !audioCodec || BROWSER_SAFE_AUDIO_CODECS.has(audioCodec);

  // Native WebM (VP8/VP9/AV1 + Opus/Vorbis) plays natively across modern browsers
  if (ext === '.webm' && ['vp8', 'vp9', 'av1'].includes(videoCodec) && isAudioSafe) {
    return { finalPath: filePath, filename: baseName, bytes: origBytes, transcoded: false };
  }

  // Huge (>150MB) already H.264 MP4 streams directly via 8MB HTTP 206 chunks without blocking assembly
  if ((ext === '.mp4' || ext === '.m4v') && videoCodec === 'h264' && isAudioSafe && origBytes > 150 * 1024 * 1024) {
    return { finalPath: filePath, filename: baseName, bytes: origBytes, transcoded: false };
  }

  const stem = path.basename(filePath, ext);
  const targetFilename = `${stem}_web.mp4`;
  const targetPath = path.join(dir, targetFilename);

  const canFastRemux = videoCodec === 'h264' && isAudioSafe;
  const ffmpegArgs = canFastRemux
    ? [
        '-y',
        '-i',
        filePath,
        '-map',
        '0:v:0',
        '-map',
        '0:a?',
        '-c',
        'copy',
        '-movflags',
        '+faststart',
        targetPath,
      ]
    : [
        '-y',
        '-i',
        filePath,
        '-map',
        '0:v:0',
        '-map',
        '0:a?',
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '22',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        targetPath,
      ];

  // Skip slow full re-encoding for very large non-H264 files >180MB during upload request
  if (!canFastRemux && origBytes > 180 * 1024 * 1024) {
    return { finalPath: filePath, filename: baseName, bytes: origBytes, transcoded: false };
  }

  try {
    await execFileAsync('ffmpeg', ffmpegArgs, {
      timeout: 45_000,
      maxBuffer: 2 * 1024 * 1024,
    });
    const outStat = await fs.promises.stat(targetPath).catch(() => null);
    if (outStat && outStat.isFile() && outStat.size >= 256) {
      await fs.promises.rm(filePath, { force: true }).catch(() => {});
      return {
        finalPath: targetPath,
        filename: targetFilename,
        bytes: outStat.size,
        transcoded: !canFastRemux || !isVideoSafe || ext !== '.mp4',
      };
    }
    await fs.promises.rm(targetPath, { force: true }).catch(() => {});
  } catch {
    await fs.promises.rm(targetPath, { force: true }).catch(() => {});
  }

  return { finalPath: filePath, filename: baseName, bytes: origBytes, transcoded: false };
}

const MEDIA_MIME_MAP: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.ogv': 'video/ogg',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
};

// Bounded 8 MB HTTP 206 streaming window for open-ended Range requests on multi-hour videos
const MAX_OPEN_RANGE_WINDOW_BYTES = 8 * 1024 * 1024;
const LARGE_MEDIA_THRESHOLD_BYTES = 16 * 1024 * 1024;
const STREAM_HIGH_WATER_MARK = 256 * 1024;

export function getMediaMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return MEDIA_MIME_MAP[ext] || 'application/octet-stream';
}

export function isValidUploadedMediaBuffer(
  buffer: Buffer,
  ext: string
): { valid: boolean; reason?: string } {
  const normalizedExt = ext.toLowerCase();
  const isVideo = ['.mp4', '.m4v', '.mov', '.webm', '.mkv', '.avi', '.ogv'].includes(normalizedExt);

  if (!buffer || buffer.length === 0) {
    return { valid: false, reason: 'Fichier binaire vide.' };
  }
  if (isVideo && buffer.length < 256) {
    return {
      valid: false,
      reason: 'Fichier vidéo corrompu ou tronqué (taille insuffisante pour un flux vidéo valide).',
    };
  }
  if (!isVideo && buffer.length < 32) {
    return { valid: false, reason: 'Fichier média trop petit ou corrompu.' };
  }

  // ISO BMFF (.mp4, .m4v, .mov, .m4a): check ftyp/moov/mdat/wide/free box tags
  if (['.mp4', '.m4v', '.mov', '.m4a'].includes(normalizedExt)) {
    const headAscii = buffer.subarray(0, Math.min(buffer.length, 64)).toString('ascii');
    const hasBmffBox =
      headAscii.includes('ftyp') ||
      headAscii.includes('moov') ||
      headAscii.includes('mdat') ||
      headAscii.includes('wide') ||
      headAscii.includes('free');
    if (!hasBmffBox) {
      return {
        valid: false,
        reason: 'En-tête vidéo MP4/MOV invalide ou fichier corrompu (signature ftyp/moov manquante).',
      };
    }
    return { valid: true };
  }

  // EBML (.webm, .mkv): 0x1A 0x45 0xDF 0xA3
  if (normalizedExt === '.webm' || normalizedExt === '.mkv') {
    const isEbml =
      buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3;
    if (!isEbml) {
      return {
        valid: false,
        reason: 'En-tête vidéo WebM/MKV invalide (signature EBML manquante).',
      };
    }
    return { valid: true };
  }

  // AVI: RIFF....AVI
  if (normalizedExt === '.avi') {
    const riff = buffer.subarray(0, 4).toString('ascii') === 'RIFF';
    if (!riff) {
      return { valid: false, reason: 'En-tête AVI invalide.' };
    }
    return { valid: true };
  }

  // Ogg: OggS
  if (normalizedExt === '.ogg' || normalizedExt === '.ogv') {
    if (buffer.subarray(0, 4).toString('ascii') !== 'OggS') {
      return { valid: false, reason: 'En-tête Ogg invalide.' };
    }
    return { valid: true };
  }

  return { valid: true };
}

function attachSafePipe(stream: fs.ReadStream, res: Response) {
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (!stream.destroyed) {
      stream.destroy();
    }
  };

  res.on('close', cleanup);
  stream.on('error', () => {
    cleanup();
    if (!res.headersSent) res.status(500).end();
    else if (!res.writableEnded) res.end();
  });

  stream.pipe(res);
}

export async function streamMediaWithRange(
  req: Request,
  res: Response,
  targetPath: string,
  cacheControl = 'public, max-age=2592000'
) {
  let stat: fs.Stats;
  try {
    stat = await fs.promises.stat(targetPath);
  } catch {
    if (!res.headersSent) return res.status(404).json({ error: 'Média introuvable.' });
    return;
  }

  if (!stat.isFile()) {
    return res.status(404).end();
  }

  // Prevent socket timeout during multi-hour (1h-4h+) film playback or scrubbing
  if (typeof res.setTimeout === 'function') {
    res.setTimeout(0);
  }

  const totalSize = stat.size;
  const mimeType = getMediaMimeType(targetPath);
  const etag = `W/"${totalSize}-${Math.floor(stat.mtimeMs)}"`;

  res.setHeader('Content-Type', mimeType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('ETag', etag);
  res.setHeader('Last-Modified', stat.mtime.toUTCString());
  res.setHeader('Cache-Control', cacheControl);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('X-MultiScroll-CDN', 'edge-range-v3-longform');

  if (req.headers['if-none-match'] === etag) {
    return res.status(304).end();
  }

  const rangeHeader = req.headers.range;
  if (rangeHeader && typeof rangeHeader === 'string' && rangeHeader.startsWith('bytes=')) {
    const rawRange = rangeHeader.replace(/^bytes=/, '').split(',')[0].trim();
    const parts = rawRange.split('-');
    let start = parts[0] ? parseInt(parts[0], 10) : NaN;
    let end = parts[1] ? parseInt(parts[1], 10) : NaN;
    const isOpenEnded = !Number.isNaN(start) && Number.isNaN(end);

    if (Number.isNaN(start) && !Number.isNaN(end)) {
      start = Math.max(0, totalSize - end);
      end = totalSize - 1;
    } else if (isOpenEnded) {
      if (totalSize > LARGE_MEDIA_THRESHOLD_BYTES) {
        end = Math.min(totalSize - 1, start + MAX_OPEN_RANGE_WINDOW_BYTES - 1);
      } else {
        end = totalSize - 1;
      }
    }

    if (
      Number.isNaN(start) ||
      Number.isNaN(end) ||
      start < 0 ||
      end < start ||
      start >= totalSize
    ) {
      res.setHeader('Content-Range', `bytes */${totalSize}`);
      return res.status(416).end();
    }

    end = Math.min(end, totalSize - 1);
    const chunkSize = end - start + 1;

    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
    res.setHeader('Content-Length', String(chunkSize));

    if (req.method === 'HEAD') {
      return res.end();
    }

    const stream = fs.createReadStream(targetPath, {
      start,
      end,
      highWaterMark: STREAM_HIGH_WATER_MARK,
    });
    attachSafePipe(stream, res);
    return;
  }

  res.status(200);
  res.setHeader('Content-Length', String(totalSize));
  if (req.method === 'HEAD') {
    return res.end();
  }

  const stream = fs.createReadStream(targetPath, {
    highWaterMark: STREAM_HIGH_WATER_MARK,
  });
  attachSafePipe(stream, res);
}
