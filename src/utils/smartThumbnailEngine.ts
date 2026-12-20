/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SlideItem } from '../types/feed';
import { renderARFilterCanvas } from './arFilterEngine';

export interface SmartThumbnailResult {
  url: string;
  source: 'ai' | 'custom';
  label: string;
  timestampSec?: number;
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob | null> {
  try {
    const res = await fetch(dataUrl);
    return await res.blob();
  } catch {
    return null;
  }
}

export async function uploadThumbnailBlob(
  blob: Blob,
  filename = `thumb_${Date.now()}.jpg`
): Promise<string | null> {
  try {
    const res = await fetch('/api/upload/raw', {
      method: 'POST',
      headers: {
        'Content-Type': blob.type || 'image/jpeg',
        'x-filename': encodeURIComponent(filename),
        'x-upload-context': 'thumbnail',
      },
      body: blob,
    });
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    return typeof json?.url === 'string' && json.url ? json.url : null;
  } catch {
    return null;
  }
}

export async function uploadCustomThumbnailFile(file: File): Promise<string> {
  const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
  const isValid =
    !isSvg &&
    (file.type === 'image/png' ||
      file.type === 'image/jpeg' ||
      file.type === 'image/webp' ||
      /\.(png|jpg|jpeg|webp)$/i.test(file.name));
  if (!isValid) {
    throw new Error('Format miniature invalide : utilisez JPG, PNG ou WEBP.');
  }

  const res = await fetch('/api/upload/raw', {
    method: 'POST',
    headers: {
      'Content-Type': file.type || 'image/jpeg',
      'x-filename': encodeURIComponent(file.name),
      'x-upload-context': 'thumbnail_custom',
    },
    body: file,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.url) {
    throw new Error(json?.error || 'Impossible d’enregistrer la miniature.');
  }
  return String(json.url);
}

async function persistCanvasThumbnail(canvas: HTMLCanvasElement, filename: string): Promise<string | null> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.86)
  );
  if (blob) {
    const uploaded = await uploadThumbnailBlob(blob, filename);
    if (uploaded) return uploaded;
  }
  try {
    return canvas.toDataURL('image/jpeg', 0.84);
  } catch {
    return null;
  }
}

/**
 * Checks whether a posterUrl is empty, a blob URL, a video file URL, or a generic MultiScroll logo placeholder.
 */
export function isPlaceholderPosterUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return true;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('blob:')) return true;
  if (trimmed === '/logo.png' || /\/logo\.png(\?.*)?$/i.test(trimmed)) return true;
  if (
    /^data:video\//i.test(trimmed) ||
    /\.(mp4|webm|mov|mkv|avi|m4v)(\?.*)?$/i.test(trimmed)
  ) {
    return true;
  }
  return false;
}

export function isVideoMediaUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  return (
    /^data:video\//i.test(trimmed) ||
    /\.(mp4|webm|mov|mkv|avi|m4v)(\?.*)?$/i.test(trimmed)
  );
}

/**
 * Computes average luminance of a canvas frame to detect pure-black fade-in frames.
 */
function measureFrameMeanLuminance(ctx: CanvasRenderingContext2D, w: number, h: number): number {
  const data = ctx.getImageData(0, 0, w, h).data;
  let lumSum = 0;
  let samples = 0;
  const step = 4;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const idx = (y * w + x) * 4;
      lumSum += 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      samples++;
    }
  }
  return samples > 0 ? lumSum / samples : 0;
}

/**
 * Scores a canvas frame by visual vibrancy, balanced exposure, and edge detail energy
 * so the AI picks a crisp, non-black frame.
 */
function scoreFrameVisualQuality(ctx: CanvasRenderingContext2D, w: number, h: number): number {
  const data = ctx.getImageData(0, 0, w, h).data;
  let lumSum = 0;
  let lumSqSum = 0;
  let satSum = 0;
  let edgeSum = 0;
  const totalPixels = w * h;
  const step = 2;
  let samples = 0;

  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;

      lumSum += lum;
      lumSqSum += lum * lum;
      satSum += sat;
      samples++;

      if (x + step < w) {
        const idxR = (y * w + (x + step)) * 4;
        const lumR = 0.299 * data[idxR] + 0.587 * data[idxR + 1] + 0.114 * data[idxR + 2];
        edgeSum += Math.abs(lum - lumR);
      }
      if (y + step < h) {
        const idxD = ((y + step) * w + x) * 4;
        const lumD = 0.299 * data[idxD] + 0.587 * data[idxD + 1] + 0.114 * data[idxD + 2];
        edgeSum += Math.abs(lum - lumD);
      }
    }
  }

  if (samples === 0 || totalPixels === 0) return 0;
  const meanLum = lumSum / samples;
  const contrastStd = Math.sqrt(Math.max(0, lumSqSum / samples - meanLum * meanLum));
  const meanSat = satSum / samples;
  const meanEdge = edgeSum / samples;

  // Penalize near-black (< 22) or blown-out white (> 235) frames
  const exposureScore =
    meanLum < 22 ? meanLum / 22 : meanLum > 235 ? (255 - meanLum) / 20 : 1 - Math.abs(meanLum - 128) / 220;

  return Math.max(0, exposureScore) * (contrastStd * 0.9 + meanEdge * 1.4 + meanSat * 65);
}

/**
 * Captures an authentic thumbnail from the BEGINNING of a Video/Film (0.15s, advancing slightly only if frame 0 is pure black).
 */
export async function captureVideoStartFrame(
  videoUrl: string,
  options?: { fallbackDurationSec?: number; targetWidth?: number; upload?: boolean }
): Promise<SmartThumbnailResult | null> {
  if (!videoUrl || typeof document === 'undefined') return null;
  const shouldUpload = options?.upload !== false;
  const targetW = options?.targetWidth ?? 480;

  const attemptCapture = (srcUrl: string): Promise<SmartThumbnailResult | null> =>
    new Promise((resolve) => {
      const vid = document.createElement('video');
      if (!/^(blob:|data:|\/)/i.test(srcUrl)) {
        vid.crossOrigin = 'anonymous';
      }
      vid.muted = true;
      vid.playsInline = true;
      vid.preload = 'auto';

      let finished = false;
      const cleanup = () => {
        try {
          vid.pause();
          vid.removeAttribute('src');
          vid.load();
        } catch {}
      };

      const failTimer = window.setTimeout(() => {
        if (!finished) {
          finished = true;
          cleanup();
          resolve(null);
        }
      }, 10000);

      const finishWith = (res: SmartThumbnailResult | null) => {
        if (finished) return;
        finished = true;
        window.clearTimeout(failTimer);
        cleanup();
        resolve(res);
      };

      vid.onerror = () => finishWith(null);

      vid.onloadedmetadata = async () => {
        try {
          const rawDur =
            Number.isFinite(vid.duration) && vid.duration > 0
              ? vid.duration
              : options?.fallbackDurationSec || 12;

          // Strictly prioritize the very beginning of the video (0.15s -> 0.5s -> 1.0s)
          const baseCandidates = [0.15, 0.5, 1.0, 1.6];
          const sampleTimes = Array.from(
            new Set(
              baseCandidates.map((t) =>
                Number(Math.max(0.08, Math.min(Math.max(0.12, rawDur * 0.65), t)).toFixed(2))
              )
            )
          );

          const aspect = vid.videoWidth > 0 && vid.videoHeight > 0 ? vid.videoHeight / vid.videoWidth : 9 / 16;
          const targetH = Math.max(160, Math.min(640, Math.round(targetW * aspect)));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            finishWith(null);
            return;
          }

          let bestScore = -1;
          let bestDataUrl: string | null = null;
          let bestTs = sampleTimes[0];

          for (const t of sampleTimes) {
            await new Promise<void>((resSeek) => {
              let doneSeek = false;
              const tOut = window.setTimeout(() => {
                if (!doneSeek) {
                  doneSeek = true;
                  resSeek();
                }
              }, 1800);
              vid.onseeked = () => {
                if (!doneSeek) {
                  doneSeek = true;
                  window.clearTimeout(tOut);
                  resSeek();
                }
              };
              try {
                vid.currentTime = t;
              } catch {
                doneSeek = true;
                window.clearTimeout(tOut);
                resSeek();
              }
            });

            try {
              ctx.drawImage(vid, 0, 0, targetW, targetH);
              const meanLum = measureFrameMeanLuminance(ctx, targetW, targetH);
              const score = scoreFrameVisualQuality(ctx, targetW, targetH);
              const dataUrl = canvas.toDataURL('image/jpeg', 0.85);

              if (score > bestScore || !bestDataUrl) {
                bestScore = score;
                bestDataUrl = dataUrl;
                bestTs = t;
              }

              // If the very beginning frame is already clearly lit and not a black fade-in, use it immediately
              if (meanLum >= 16 && score > 12) {
                bestDataUrl = dataUrl;
                bestTs = t;
                break;
              }
            } catch {
              // CORS tainted frame fallback
            }
          }

          if (!bestDataUrl) {
            finishWith(null);
            return;
          }

          let finalUrl = bestDataUrl;
          if (shouldUpload) {
            const blob = await dataUrlToBlob(bestDataUrl);
            const uploadedUrl = blob ? await uploadThumbnailBlob(blob, `video_start_thumb_${Date.now()}.jpg`) : null;
            if (uploadedUrl) finalUrl = uploadedUrl;
          }

          const mins = Math.floor(bestTs / 60);
          const secs = Math.floor(bestTs % 60);
          finishWith({
            url: finalUrl,
            source: 'ai',
            timestampSec: Math.round(bestTs),
            label: `Début de la vidéo (${mins}:${String(secs).padStart(2, '0')})`,
          });
        } catch {
          finishWith(null);
        }
      };

      vid.src = srcUrl;
    });

  const directResult = await attemptCapture(videoUrl);
  if (directResult) return directResult;

  const isExternalHttp = /^https?:\/\//i.test(videoUrl);
  const isSameOrigin =
    typeof window !== 'undefined' && videoUrl.startsWith(window.location.origin);
  if (isExternalHttp && !isSameOrigin && !videoUrl.includes('/api/media-proxy')) {
    return attemptCapture(`/api/media-proxy?url=${encodeURIComponent(videoUrl)}`);
  }

  return null;
}

const RUNTIME_START_FRAME_CACHE = new Map<string, string | null>();
const RUNTIME_START_FRAME_INFLIGHT = new Map<string, Promise<string | null>>();
const SESSION_THUMB_PREFIX = 'ms_vthumb_v1:';

const thumbQueue: Array<() => void> = [];
let activeThumbWorkers = 0;
const MAX_CONCURRENT_THUMB_WORKERS = 2;

function scheduleThumbTask<T>(task: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const run = () => {
      activeThumbWorkers++;
      task()
        .then(resolve, reject)
        .finally(() => {
          activeThumbWorkers = Math.max(0, activeThumbWorkers - 1);
          const next = thumbQueue.shift();
          if (next) next();
        });
    };
    if (activeThumbWorkers < MAX_CONCURRENT_THUMB_WORKERS) {
      run();
    } else {
      thumbQueue.push(run);
    }
  });
}

/**
 * Cached client-side helper to extract a real JPEG frame from the start of any video URL.
 */
export async function getOrCaptureVideoStartFrame(videoUrl?: string | null): Promise<string | null> {
  if (!videoUrl || typeof window === 'undefined') return null;
  const clean = videoUrl.trim();
  if (!clean) return null;
  const isBlobUrl = clean.startsWith('blob:');

  if (RUNTIME_START_FRAME_CACHE.has(clean)) {
    return RUNTIME_START_FRAME_CACHE.get(clean) ?? null;
  }

  if (!isBlobUrl) {
    try {
      const cached = window.sessionStorage.getItem(`${SESSION_THUMB_PREFIX}${clean}`);
      if (cached && cached.startsWith('data:image/')) {
        RUNTIME_START_FRAME_CACHE.set(clean, cached);
        return cached;
      }
    } catch {
      // ignore storage quota
    }
  }

  const existing = RUNTIME_START_FRAME_INFLIGHT.get(clean);
  if (existing) return existing;

  const promise = scheduleThumbTask(async () => {
    try {
      const res = await captureVideoStartFrame(clean, { upload: false, targetWidth: 320 });
      const dataUrl = res?.url && res.url.startsWith('data:image/') ? res.url : null;
      RUNTIME_START_FRAME_CACHE.set(clean, dataUrl);
      if (dataUrl && !isBlobUrl) {
        try {
          window.sessionStorage.setItem(`${SESSION_THUMB_PREFIX}${clean}`, dataUrl);
        } catch {
          // ignore sessionStorage quota full
        }
      }
      return dataUrl;
    } catch {
      RUNTIME_START_FRAME_CACHE.set(clean, null);
      return null;
    } finally {
      RUNTIME_START_FRAME_INFLIGHT.delete(clean);
    }
  });

  RUNTIME_START_FRAME_INFLIGHT.set(clean, promise);
  return promise;
}

/**
 * Captures the start frame of a Video or Film (with start-of-video priority).
 */
export async function captureBestVideoFrameAI(
  videoUrl: string,
  fallbackDurationSec?: number
): Promise<SmartThumbnailResult | null> {
  return captureVideoStartFrame(videoUrl, {
    upload: true,
    fallbackDurationSec,
  });
}

/**
 * Captures a single exact timestamp frame chosen by the user on a video preview.
 */
export async function captureVideoFrameAtTime(videoEl: HTMLVideoElement): Promise<SmartThumbnailResult | null> {
  if (!videoEl || videoEl.videoWidth <= 0 || videoEl.videoHeight <= 0) return null;
  try {
    const targetW = 480;
    const targetH = Math.max(180, Math.min(640, Math.round(targetW * (videoEl.videoHeight / videoEl.videoWidth))));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(videoEl, 0, 0, targetW, targetH);
    const url = await persistCanvasThumbnail(canvas, `custom_moment_${Date.now()}.jpg`);
    if (!url) return null;
    const t = Math.round(videoEl.currentTime || 0);
    return {
      url,
      source: 'custom',
      timestampSec: t,
      label: `Capture à ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`,
    };
  } catch {
    return null;
  }
}

/**
 * Captures the live canvas inside a Game/App iframe via postMessage, or generates a crisp visual preview poster if no WebGL/2D canvas exists.
 */
export async function captureBestGameOrAppFrameAI(params: {
  iframeEl?: HTMLIFrameElement | null;
  title: string;
  subtitle?: string;
  accentColor?: string;
  kind: 'game' | 'app';
}): Promise<SmartThumbnailResult | null> {
  const { iframeEl, title, subtitle = '', accentColor = '#06b6d4', kind } = params;

  // 1. Try capturing live canvas pixels from the active sandboxed game/app iframe
  if (iframeEl?.contentWindow) {
    const capturedDataUrl = await new Promise<string | null>((resolve) => {
      let settled = false;
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          window.removeEventListener('message', onMsg);
          resolve(null);
        }
      }, 650);
      const onMsg = (ev: MessageEvent) => {
        if (ev?.data?.type === 'multiscroll_frame_data' && typeof ev.data.dataUrl === 'string' && ev.data.dataUrl.startsWith('data:image/')) {
          if (!settled) {
            settled = true;
            window.clearTimeout(timer);
            window.removeEventListener('message', onMsg);
            resolve(ev.data.dataUrl);
          }
        }
      };
      window.addEventListener('message', onMsg);
      try {
        iframeEl.contentWindow?.postMessage({ type: 'multiscroll_capture_frame' }, '*');
      } catch {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          window.removeEventListener('message', onMsg);
          resolve(null);
        }
      }
    });

    if (capturedDataUrl) {
      const blob = await dataUrlToBlob(capturedDataUrl);
      const uploaded = blob ? await uploadThumbnailBlob(blob, `ai_${kind}_thumb_${Date.now()}.jpg`) : null;
      return {
        url: uploaded || capturedDataUrl,
        source: 'ai',
        label: kind === 'game' ? 'IA · Capture écran du jeu' : 'IA · Capture écran de l’appli',
      };
    }
  }

  // 2. Fallback: synthesize a crisp 480x480 branded cover miniature on canvas (for HTML/DOM apps or off-screen builds)
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 480, 480);
  grad.addColorStop(0, '#090d1a');
  grad.addColorStop(0.55, '#111827');
  grad.addColorStop(1, '#020617');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 480, 480);

  // Glowing radial accent orb
  const orb = ctx.createRadialGradient(240, 190, 20, 240, 210, 220);
  orb.addColorStop(0, `${accentColor}66`);
  orb.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = orb;
  ctx.fillRect(0, 0, 480, 480);

  // Subtle decorative grid
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let i = 40; i < 480; i += 40) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 480);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(480, i);
    ctx.stroke();
  }

  // Center badge
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(44, 130, 392, 220, 24);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = accentColor;
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(kind === 'game' ? 'JEU INTERACTIF' : 'APPLICATION WEB', 240, 178);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px sans-serif';
  const cleanTitle = (title || (kind === 'game' ? 'Jeu Arcade' : 'Appli Interactive')).slice(0, 28);
  ctx.fillText(cleanTitle, 240, 238);

  if (subtitle) {
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '15px sans-serif';
    ctx.fillText(subtitle.slice(0, 42), 240, 282);
  }

  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('MULTISCROLL STUDIO', 240, 326);

  const url = await persistCanvasThumbnail(canvas, `ai_${kind}_card_${Date.now()}.jpg`);
  if (!url) return null;
  return {
    url,
    source: 'ai',
    label: kind === 'game' ? 'IA · Aperçu jeu généré' : 'IA · Aperçu appli généré',
  };
}

/**
 * Picks the visually richest PPT slide (authentic image or rendered canvas) or synthesizes a clean 16:9 miniature slide card.
 */
export async function renderBestPptSlideThumbnailAI(
  slides: SlideItem[],
  deckTitle: string
): Promise<SmartThumbnailResult | null> {
  if (!Array.isArray(slides) || slides.length === 0) return null;

  // Score slides: prefer slides with rendered canvas image > direct slide image > section image > rich bullets
  let bestSlide: SlideItem = slides[0];
  let bestScore = -1;
  let bestIndex = 0;

  slides.forEach((s, idx) => {
    let sc = 0;
    if (s.canvas?.renderedImageUrl) sc += 100;
    if (s.imageUrl && !s.imageUrl.startsWith('/logo.png')) sc += 80;
    const secImg = (s.sections || []).find((sec) => Boolean(sec.imageUrl))?.imageUrl;
    if (secImg) sc += 70;
    if (s.title) sc += 15;
    if ((s.bulletPoints?.length || 0) > 0) sc += 10;
    if ((s.sections?.length || 0) > 0) sc += 12;
    if (idx === 0 && sc > 0) sc += 5; // slight tie-breaker for title slide if equally rich
    if (sc > bestScore) {
      bestScore = sc;
      bestSlide = s;
      bestIndex = idx;
    }
  });

  const existingVisual =
    bestSlide.canvas?.renderedImageUrl ||
    bestSlide.imageUrl ||
    (bestSlide.sections || []).find((sec) => Boolean(sec.imageUrl))?.imageUrl;

  if (existingVisual && !existingVisual.startsWith('/logo.png')) {
    return {
      url: existingVisual,
      source: 'ai',
      label: `IA · Meilleure diapo (${bestIndex + 1}/${slides.length})`,
    };
  }

  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 270;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const accent = bestSlide.themeColor || '#f97316';
  const grad = ctx.createLinearGradient(0, 0, 480, 270);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, '#1e1b4b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 480, 270);

  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 10, 270);

  ctx.fillStyle = accent;
  ctx.font = 'bold 12px monospace';
  ctx.fillText(`DIAPORAMA · SLIDE ${bestIndex + 1}/${slides.length}`, 28, 38);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText((bestSlide.title || deckTitle || 'Présentation').slice(0, 34), 28, 84);

  if (bestSlide.subtitle) {
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '14px sans-serif';
    ctx.fillText(bestSlide.subtitle.slice(0, 52), 28, 114);
  }

  const lines = [
    ...(bestSlide.bulletPoints || []),
    ...(bestSlide.sections || []).map((sec) => sec.heading).filter(Boolean),
    bestSlide.bodyText || '',
  ]
    .filter(Boolean)
    .slice(0, 3);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '13px sans-serif';
  lines.forEach((ln, i) => {
    ctx.fillText(`• ${String(ln).slice(0, 56)}`, 32, 154 + i * 28);
  });

  const url = await persistCanvasThumbnail(canvas, `ai_ppt_thumb_${Date.now()}.jpg`);
  if (!url) return null;
  return {
    url,
    source: 'ai',
    label: `IA · Diapo ${bestIndex + 1}/${slides.length}`,
  };
}

/**
 * Renders a crisp AR Filter thumbnail preview on canvas and uploads it permanently.
 */
export async function captureFilterPosterAI(filterConfig: any): Promise<SmartThumbnailResult | null> {
  if (typeof document === 'undefined' || !filterConfig) return null;
  try {
    const snapCanvas = document.createElement('canvas');
    snapCanvas.width = 360;
    snapCanvas.height = 480;
    const sctx = snapCanvas.getContext('2d');
    if (!sctx) return null;
    const bgGrad = sctx.createRadialGradient(180, 190, 20, 180, 240, 290);
    bgGrad.addColorStop(0, '#0e7490');
    bgGrad.addColorStop(0.6, '#1e293b');
    bgGrad.addColorStop(1, '#09090b');
    sctx.fillStyle = bgGrad;
    sctx.fillRect(0, 0, snapCanvas.width, snapCanvas.height);
    renderARFilterCanvas(sctx, snapCanvas.width, snapCanvas.height, filterConfig, 14);
    const url = await persistCanvasThumbnail(snapCanvas, `ai_filter_thumb_${Date.now()}.jpg`);
    if (!url) return null;
    return {
      url,
      source: 'ai',
      label: 'IA · Aperçu filtre AR',
    };
  } catch {
    return null;
  }
}
