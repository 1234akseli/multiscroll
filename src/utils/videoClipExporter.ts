export interface ClipExportResult {
  blob: Blob;
  url: string;
  filename: string;
  durationSec: number;
  mimeType: string;
}

export interface ClipExportOptions {
  title: string;
  authorUsername: string;
  sourceCanvas?: HTMLCanvasElement | null;
  sourceOverlayCanvases?: Array<HTMLCanvasElement | null | undefined>;
  sourceVideo?: HTMLVideoElement | null;
  mirrorVideo?: boolean;
  videoFilterCss?: string;
  sourceIframe?: HTMLIFrameElement | null;
  sourceImageUrl?: string;
  maxDurationSec?: number;
  hideWatermark?: boolean;
  onTick?: (elapsedSec: number, maxSec: number) => void;
  onComplete: (result: ClipExportResult) => void;
  onError: (message: string) => void;
}

export interface ClipRecorderHandle {
  stop: () => void;
  cancel: () => void;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function startWatermarkedClipRecording(
  options: ClipExportOptions
): ClipRecorderHandle {
  const {
    title,
    authorUsername,
    sourceCanvas,
    sourceOverlayCanvases = [],
    sourceVideo,
    mirrorVideo = false,
    videoFilterCss = 'none',
    sourceIframe,
    sourceImageUrl,
    maxDurationSec = 15,
    hideWatermark = false,
    onTick,
    onComplete,
    onError,
  } = options;

  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    onError('Votre navigateur ne supporte pas l’enregistrement vidéo en direct.');
    return { stop: () => {}, cancel: () => {} };
  }

  const W = 540;
  const H = 960;
  const recordCanvas = document.createElement('canvas');
  recordCanvas.width = W;
  recordCanvas.height = H;
  const ctx = recordCanvas.getContext('2d');
  if (!ctx) {
    onError('Impossible d’initialiser le canvas vidéo.');
    return { stop: () => {}, cancel: () => {} };
  }

  const preferredMimes = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
  ];
  const selectedMime =
    preferredMimes.find((m) => {
      try {
        return MediaRecorder.isTypeSupported(m);
      } catch {
        return false;
      }
    }) || '';

  let stream: MediaStream;
  try {
    stream = recordCanvas.captureStream(24);
  } catch {
    onError('Capture de flux impossible sur cet appareil.');
    return { stop: () => {}, cancel: () => {} };
  }

  let recorder: MediaRecorder;
  try {
    recorder = selectedMime
      ? new MediaRecorder(stream, { mimeType: selectedMime, videoBitsPerSecond: 2_200_000 })
      : new MediaRecorder(stream);
  } catch {
    onError('Enregistreur vidéo indisponible.');
    return { stop: () => {}, cancel: () => {} };
  }

  const chunks: BlobPart[] = [];
  const startedAt = Date.now();
  let stopped = false;
  let cancelled = false;
  let rafId = 0;
  let frameReqTimer: number | null = null;
  let tickTimer: number | null = null;
  let autoStopTimer: number | null = null;
  let latestIframeImg: HTMLImageElement | null = null;
  let fallbackImg: HTMLImageElement | null = null;

  if (sourceImageUrl) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      fallbackImg = img;
    };
    img.src = sourceImageUrl;
  }

  const handleIframeFrameMessage = (ev: MessageEvent) => {
    if (stopped || cancelled) return;
    if (ev?.data?.type === 'multiscroll_frame_data' && typeof ev.data.dataUrl === 'string') {
      const img = new Image();
      img.onload = () => {
        latestIframeImg = img;
      };
      img.src = ev.data.dataUrl;
    }
  };

  if (sourceIframe) {
    window.addEventListener('message', handleIframeFrameMessage);
    frameReqTimer = window.setInterval(() => {
      try {
        sourceIframe.contentWindow?.postMessage({ type: 'multiscroll_capture_frame' }, '*');
      } catch {
        // ignore
      }
    }, 55);
  }

  const drawFrame = () => {
    if (stopped || cancelled) return;
    const elapsedSec = Math.min(maxDurationSec, (Date.now() - startedAt) / 1000);

    // Background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#09090b');
    bgGrad.addColorStop(0.5, '#111827');
    bgGrad.addColorStop(1, '#050507');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Render live media frame (aspect-contain centered in 9:16 frame)
    let drewMedia = false;
    let targetBox: { dx: number; dy: number; dw: number; dh: number } | null = null;

    const computeBox = (sw: number, sh: number) => {
      if (sw <= 0 || sh <= 0) return null;
      const scale = Math.min(W / sw, (H - 130) / sh);
      const dw = sw * scale;
      const dh = sh * scale;
      const dx = (W - dw) / 2;
      const dy = Math.max(40, (H - dh) / 2);
      return { dx, dy, dw, dh };
    };

    const drawElementContained = (
      el: HTMLCanvasElement | HTMLVideoElement | HTMLImageElement,
      sw: number,
      sh: number,
      mirror = false,
      filterCss = 'none'
    ) => {
      const box = computeBox(sw, sh);
      if (!box) return false;
      ctx.save();
      if (filterCss && filterCss !== 'none') {
        ctx.filter = filterCss;
      }
      if (mirror) {
        ctx.translate(box.dx + box.dw, box.dy);
        ctx.scale(-1, 1);
        ctx.drawImage(el, 0, 0, box.dw, box.dh);
      } else {
        ctx.drawImage(el, box.dx, box.dy, box.dw, box.dh);
      }
      ctx.restore();
      targetBox = box;
      return true;
    };

    try {
      // Base visual layer priority:
      // 1) primary opaque canvas (game canvas / optical shader canvas)
      // 2) live video (camera or feed video, optionally mirrored/filtered)
      // 3) iframe canvas snapshot
      // 4) static poster/image preview
      if (sourceCanvas && sourceCanvas.width > 0 && sourceCanvas.height > 0) {
        drewMedia = drawElementContained(sourceCanvas, sourceCanvas.width, sourceCanvas.height);
      } else if (
        sourceVideo &&
        sourceVideo.readyState >= 2 &&
        sourceVideo.videoWidth > 0 &&
        sourceVideo.videoHeight > 0
      ) {
        drewMedia = drawElementContained(
          sourceVideo,
          sourceVideo.videoWidth,
          sourceVideo.videoHeight,
          mirrorVideo,
          videoFilterCss
        );
      } else if (latestIframeImg && latestIframeImg.naturalWidth > 0) {
        drewMedia = drawElementContained(
          latestIframeImg,
          latestIframeImg.naturalWidth,
          latestIframeImg.naturalHeight
        );
      } else if (fallbackImg && fallbackImg.naturalWidth > 0) {
        drewMedia = drawElementContained(
          fallbackImg,
          fallbackImg.naturalWidth,
          fallbackImg.naturalHeight,
          false,
          videoFilterCss
        );
      }

      // Draw any overlay layers (e.g. 2D AR stickers + 3D WebGL filter canvas) aligned with base box
      if (Array.isArray(sourceOverlayCanvases) && sourceOverlayCanvases.length > 0) {
        for (const overlay of sourceOverlayCanvases) {
          if (!overlay || overlay.width <= 0 || overlay.height <= 0) continue;
          const box = targetBox || computeBox(overlay.width, overlay.height);
          if (!box) continue;
          ctx.drawImage(overlay, box.dx, box.dy, box.dw, box.dh);
          drewMedia = true;
        }
      }
    } catch {
      drewMedia = false;
    }

    if (!drewMedia) {
      // Stylized animated backdrop card if cross-origin video restricts pixel draw
      ctx.fillStyle = 'rgba(249, 115, 22, 0.14)';
      ctx.beginPath();
      ctx.arc(W / 2, H / 2 - 20, 140 + Math.sin(elapsedSec * 3) * 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText((title || 'MultiScroll').slice(0, 28), W / 2, H / 2);
      ctx.fillStyle = '#fdba74';
      ctx.font = 'bold 16px monospace';
      ctx.fillText(`@${authorUsername || 'creator'}`, W / 2, H / 2 + 34);
    }

    ctx.save();
    if (!hideWatermark) {
      // Top-left animated @MultiScroll TikTok/Reels watermark pill
      ctx.textAlign = 'left';
      drawRoundedRect(ctx, 20, 24, 212, 44, 22);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.9)';
      ctx.stroke();

      // Pulsing orange dot
      ctx.beginPath();
      ctx.arc(44, 46, 6 + Math.sin(elapsedSec * 6) * 1.5, 0, Math.PI * 2);
      ctx.fillStyle = '#f97316';
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 17px system-ui, sans-serif';
      ctx.fillText('@MultiScroll', 60, 52);

      // Bottom creator + title + CTA watermark bar
      drawRoundedRect(ctx, 18, H - 102, W - 36, 78, 18);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.76)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.stroke();

      ctx.fillStyle = '#fb923c';
      ctx.font = 'bold 14px monospace';
      ctx.fillText(`CRÉÉ SUR MULTISCROLL · @${(authorUsername || 'creator').slice(0, 18)}`, 34, H - 72);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.fillText((title || 'Création Interactive').slice(0, 34), 34, H - 44);
    }

    // Bottom progress strip
    const pct = Math.min(1, elapsedSec / maxDurationSec);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(0, H - 6, W, 6);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(0, H - 6, W * pct, 6);
    ctx.restore();

    rafId = requestAnimationFrame(drawFrame);
  };

  const cleanup = () => {
    if (rafId) cancelAnimationFrame(rafId);
    if (frameReqTimer !== null) clearInterval(frameReqTimer);
    if (tickTimer !== null) clearInterval(tickTimer);
    if (autoStopTimer !== null) clearTimeout(autoStopTimer);
    if (sourceIframe) window.removeEventListener('message', handleIframeFrameMessage);
    stream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // ignore
      }
    });
  };

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  recorder.onstop = () => {
    cleanup();
    if (cancelled) return;
    const durationSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    const finalMime = recorder.mimeType || selectedMime || 'video/webm';
    const blob = new Blob(chunks, { type: finalMime });
    if (blob.size < 256) {
      onError('Le clip enregistré est vide.');
      return;
    }
    const ext = finalMime.includes('mp4') ? 'mp4' : 'webm';
    const safeName = (title || 'multiscroll_clip')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .slice(0, 32);
    const url = URL.createObjectURL(blob);
    onComplete({
      blob,
      url,
      filename: `${safeName || 'clip'}_multiscroll.${ext}`,
      durationSec,
      mimeType: finalMime,
    });
  };

  recorder.onerror = () => {
    stopped = true;
    cleanup();
    if (!cancelled) {
      onError('Erreur pendant l’enregistrement du clip vidéo.');
    }
  };

  try {
    recorder.start(250);
  } catch {
    cleanup();
    onError('Impossible de démarrer l’enregistrement vidéo.');
    return { stop: () => {}, cancel: () => {} };
  }

  rafId = requestAnimationFrame(drawFrame);
  tickTimer = window.setInterval(() => {
    const sec = Math.min(maxDurationSec, Math.floor((Date.now() - startedAt) / 1000));
    onTick?.(sec, maxDurationSec);
  }, 400);

  const stop = () => {
    if (stopped) return;
    stopped = true;
    try {
      if (recorder.state !== 'inactive') {
        recorder.stop();
      } else {
        cleanup();
      }
    } catch {
      cleanup();
    }
  };

  const cancel = () => {
    cancelled = true;
    stop();
  };

  autoStopTimer = window.setTimeout(stop, maxDurationSec * 1000);

  return { stop, cancel };
}
