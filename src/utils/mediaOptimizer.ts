/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface AdaptiveMediaProfile {
  saveData: boolean;
  isSlowNetwork: boolean;
  effectiveType: string;
  preloadMode: 'none' | 'metadata' | 'auto';
  recommendedMaxImagePx: number;
}

export function getAdaptiveMediaProfile(userEcoMode = false): AdaptiveMediaProfile {
  const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
  const conn = nav?.connection || nav?.mozConnection || nav?.webkitConnection;
  const effectiveType = String(conn?.effectiveType || '4g').toLowerCase();
  const downlink = typeof conn?.downlink === 'number' ? conn.downlink : 10;
  const browserSaveData = Boolean(conn?.saveData);
  const saveData = Boolean(userEcoMode || browserSaveData);
  const isSlowNetwork =
    saveData || effectiveType === 'slow-2g' || effectiveType === '2g' || effectiveType === '3g' || downlink < 1.8;

  return {
    saveData,
    isSlowNetwork,
    effectiveType,
    preloadMode: saveData ? 'metadata' : isSlowNetwork ? 'metadata' : 'auto',
    recommendedMaxImagePx: saveData ? 1080 : isSlowNetwork ? 1440 : 1920,
  };
}

const OPTIMIZABLE_IMAGE_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

/**
 * Optimizes large raster photos/thumbnails client-side (resize + WebP/JPEG compression)
 * while preserving animated GIFs, videos, audio, small files, and SVG restrictions.
 */
export async function optimizeImageBeforeUpload(
  file: File,
  opts?: { maxDimension?: number; quality?: number; minBytesThreshold?: number }
): Promise<{ file: File; compressed: boolean; originalBytes: number; finalBytes: number }> {
  const originalBytes = file.size || 0;
  const mime = String(file.type || '').toLowerCase();
  const maxDim = Math.max(480, Math.min(3840, opts?.maxDimension ?? 1920));
  const quality = Math.max(0.55, Math.min(0.95, opts?.quality ?? 0.84));
  const minThreshold = opts?.minBytesThreshold ?? 180 * 1024;

  // Never alter animated GIFs, non-images, or already tiny files
  if (
    typeof document === 'undefined' ||
    !OPTIMIZABLE_IMAGE_MIME.has(mime) ||
    originalBytes <= minThreshold
  ) {
    return { file, compressed: false, originalBytes, finalBytes: originalBytes };
  }

  let objectUrl = '';
  try {
    objectUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width || 0;
    const srcH = img.naturalHeight || img.height || 0;
    if (!srcW || !srcH) {
      return { file, compressed: false, originalBytes, finalBytes: originalBytes };
    }

    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    // Skip if dimensions unchanged and size already modest
    if (scale === 1 && originalBytes < 450 * 1024 && mime === 'image/webp') {
      return { file, compressed: false, originalBytes, finalBytes: originalBytes };
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { file, compressed: false, originalBytes, finalBytes: originalBytes };
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const targetMime = mime === 'image/png' ? 'image/webp' : mime === 'image/webp' ? 'image/webp' : 'image/jpeg';
    const targetExt = targetMime === 'image/webp' ? '.webp' : '.jpg';

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), targetMime, quality);
    });

    if (!blob || blob.size >= originalBytes * 0.94) {
      return { file, compressed: false, originalBytes, finalBytes: originalBytes };
    }

    const baseName = file.name.replace(/\.[a-zA-Z0-9]+$/, '') || 'image';
    const optimizedFile = new File([blob], `${baseName}${targetExt}`, {
      type: targetMime,
      lastModified: file.lastModified || Date.now(),
    });

    return {
      file: optimizedFile,
      compressed: true,
      originalBytes,
      finalBytes: optimizedFile.size,
    };
  } catch {
    return { file, compressed: false, originalBytes, finalBytes: originalBytes };
  } finally {
    if (objectUrl) {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // ignore
      }
    }
  }
}
