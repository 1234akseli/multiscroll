/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  AppWindow,
  FileText,
  Film,
  Gamepad2,
  Image as ImageIcon,
  Music2,
  Presentation,
  Radio,
  Sparkles,
} from 'lucide-react';
import { MediaItem } from '../types/feed';
import {
  getOrCaptureVideoStartFrame,
  isPlaceholderPosterUrl,
  isVideoMediaUrl,
} from '../utils/smartThumbnailEngine';
import { offlineFavoritesDb } from '../utils/offlineFavoritesDb';

interface MediaThumbnailProps {
  item: Partial<MediaItem>;
  className?: string;
  alt?: string;
  fallback?: React.ReactNode;
  preferVideoStartFrame?: boolean;
}

function getPresentationSlideThumb(item: Partial<MediaItem>): string {
  const slides = item.presentationMeta?.slides;
  if (!Array.isArray(slides)) return '';
  for (const s of slides) {
    if (s?.canvas?.renderedImageUrl && !isPlaceholderPosterUrl(s.canvas.renderedImageUrl)) {
      return s.canvas.renderedImageUrl;
    }
    if (s?.imageUrl && !isPlaceholderPosterUrl(s.imageUrl)) {
      return s.imageUrl;
    }
    const secImg = (s?.sections || []).find((sec) => sec?.imageUrl && !isPlaceholderPosterUrl(sec.imageUrl))?.imageUrl;
    if (secImg) return secImg;
  }
  return '';
}

export const MediaThumbnail: React.FC<MediaThumbnailProps> = ({
  item,
  className = 'w-full h-full object-cover',
  alt = '',
  fallback,
  preferVideoStartFrame = false,
}) => {
  const isGif =
    item.type === 'gif' ||
    item.category === 'gifs' ||
    /\.gif(\?.*)?$/i.test(item.mediaUrl || '') ||
    /^data:image\/gif/i.test(item.mediaUrl || '');

  const isVideoLike =
    !isGif &&
    (item.type === 'video' ||
      item.category === 'films' ||
      item.category === 'videos' ||
      isVideoMediaUrl(item.mediaUrl)) &&
    !item.customGameConfig &&
    !item.customAppConfig;

  const videoSrc = useMemo(() => {
    if (!isVideoLike) return '';
    const candidate = item.mediaUrl || '';
    return candidate.trim();
  }, [isVideoLike, item.mediaUrl]);

  const directPoster = useMemo(() => {
    if (isGif && item.mediaUrl && !isPlaceholderPosterUrl(item.mediaUrl)) {
      return item.mediaUrl;
    }
    if (!preferVideoStartFrame && item.posterUrl && !isPlaceholderPosterUrl(item.posterUrl)) {
      return item.posterUrl;
    }
    if (item.type === 'presentation') {
      const slideImg = getPresentationSlideThumb(item);
      if (slideImg) return slideImg;
    }
    if (
      item.type === 'audio_track' &&
      item.musicAlbumMeta?.coverUrl &&
      !isPlaceholderPosterUrl(item.musicAlbumMeta.coverUrl)
    ) {
      return item.musicAlbumMeta.coverUrl;
    }
    if (
      item.liveMeta?.liveImageUrl &&
      !isPlaceholderPosterUrl(item.liveMeta.liveImageUrl)
    ) {
      return item.liveMeta.liveImageUrl;
    }
    if (
      !isVideoLike &&
      item.mediaUrl &&
      !isPlaceholderPosterUrl(item.mediaUrl) &&
      !isVideoMediaUrl(item.mediaUrl)
    ) {
      return item.mediaUrl;
    }
    if (
      Array.isArray(item.imageUrls) &&
      item.imageUrls.length > 0 &&
      !isPlaceholderPosterUrl(item.imageUrls[0])
    ) {
      return item.imageUrls[0];
    }
    return '';
  }, [isGif, isVideoLike, item, preferVideoStartFrame]);

  const [imgProxyTried, setImgProxyTried] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [startFrameUrl, setStartFrameUrl] = useState<string | null>(null);
  const [videoProxyTried, setVideoProxyTried] = useState(false);
  const [videoElementFailed, setVideoElementFailed] = useState(false);
  const [offlineMediaUrls, setOfflineMediaUrls] = useState<{
    videoUrl: string | null;
    posterUrl: string | null;
  }>({ videoUrl: null, posterUrl: null });

  useEffect(() => {
    setImgProxyTried(false);
    setImgFailed(false);
    setStartFrameUrl(null);
    setVideoProxyTried(false);
    setVideoElementFailed(false);
    setOfflineMediaUrls({ videoUrl: null, posterUrl: null });
  }, [item.id, item.posterUrl, item.mediaUrl]);

  useEffect(() => {
    const postId = item.id;
    if (!postId) return;
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (!isOffline && !imgFailed && !videoElementFailed && !item.userBookmarked) return;
    let cancelled = false;
    void offlineFavoritesDb.getCachedMediaUrls(postId).then((res) => {
      if (!cancelled && (res.videoUrl || res.posterUrl)) {
        setOfflineMediaUrls(res);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [item.id, item.userBookmarked, imgFailed, videoElementFailed]);

  const needsStartFrameExtraction =
    isVideoLike && Boolean(videoSrc) && (!directPoster || imgFailed);

  useEffect(() => {
    if (!needsStartFrameExtraction || !videoSrc) return;
    let cancelled = false;
    void getOrCaptureVideoStartFrame(videoSrc).then((url) => {
      if (!cancelled && url) {
        setStartFrameUrl(url);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [needsStartFrameExtraction, videoSrc]);

  const effectivePosterSrc =
    offlineMediaUrls.posterUrl && (imgFailed || (typeof navigator !== 'undefined' && navigator.onLine === false))
      ? offlineMediaUrls.posterUrl
      : directPoster;

  if (effectivePosterSrc && (!imgFailed || Boolean(offlineMediaUrls.posterUrl))) {
    const resolvedPosterSrc =
      imgProxyTried &&
      effectivePosterSrc === directPoster &&
      /^https?:\/\//i.test(directPoster) &&
      !directPoster.includes('/api/media-proxy')
        ? `/api/media-proxy?url=${encodeURIComponent(directPoster)}`
        : effectivePosterSrc;
    return (
      <img
        key={`${item.id || ''}_${resolvedPosterSrc}`}
        src={resolvedPosterSrc}
        alt={alt || item.title || ''}
        loading="eager"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => {
          if (
            !imgProxyTried &&
            effectivePosterSrc === directPoster &&
            /^https?:\/\//i.test(directPoster) &&
            !directPoster.includes('/api/media-proxy')
          ) {
            setImgProxyTried(true);
            return;
          }
          setImgFailed(true);
        }}
        className={className}
      />
    );
  }

  if (startFrameUrl) {
    return (
      <img
        src={startFrameUrl}
        alt={alt || item.title || ''}
        onError={() => setStartFrameUrl(null)}
        className={className}
      />
    );
  }

  const effectiveVideoSrc =
    offlineMediaUrls.videoUrl &&
    (videoElementFailed || (typeof navigator !== 'undefined' && navigator.onLine === false))
      ? offlineMediaUrls.videoUrl
      : videoSrc;

  if (isVideoLike && effectiveVideoSrc && (!videoElementFailed || Boolean(offlineMediaUrls.videoUrl))) {
    const baseVideoSrc =
      videoProxyTried &&
      effectiveVideoSrc === videoSrc &&
      /^https?:\/\//i.test(videoSrc) &&
      !videoSrc.includes('/api/media-proxy')
        ? `/api/media-proxy?url=${encodeURIComponent(videoSrc)}`
        : effectiveVideoSrc;
    const startSeekSrc = baseVideoSrc.startsWith('blob:') || baseVideoSrc.includes('#')
      ? baseVideoSrc
      : `${baseVideoSrc}#t=0.25`;
    return (
      <video
        key={`${item.id || ''}_${startSeekSrc}`}
        src={startSeekSrc}
        muted
        playsInline
        preload="metadata"
        onLoadedMetadata={(e) => {
          try {
            const v = e.currentTarget;
            if (Number.isFinite(v.duration) && v.duration > 0.3 && v.currentTime < 0.05) {
              v.currentTime = Math.min(0.25, v.duration * 0.2);
            }
          } catch {}
        }}
        onError={() => {
          if (
            !videoProxyTried &&
            /^https?:\/\//i.test(videoSrc) &&
            !videoSrc.includes('/api/media-proxy')
          ) {
            setVideoProxyTried(true);
            return;
          }
          setVideoElementFailed(true);
        }}
        className={className}
      />
    );
  }

  if (fallback) {
    return <>{fallback}</>;
  }

  return (
    <div className="w-full h-full bg-gradient-to-b from-neutral-800 via-neutral-900 to-black flex items-center justify-center">
      {item.customGameConfig || item.category === 'games' ? (
        <Gamepad2 className="w-6 h-6 text-orange-400" />
      ) : item.customAppConfig || item.category === 'apps' ? (
        <AppWindow className="w-6 h-6 text-cyan-400" />
      ) : item.filterApplied || item.category === 'camera' ? (
        <Sparkles className="w-6 h-6 text-cyan-400" />
      ) : item.type === 'audio_track' || item.category === 'music' ? (
        <Music2 className="w-6 h-6 text-purple-400" />
      ) : Boolean(item.liveMeta) || String(item.category || '') === 'live' ? (
        <Radio className="w-6 h-6 text-rose-400" />
      ) : item.type === 'presentation' ? (
        <Presentation className="w-6 h-6 text-amber-400" />
      ) : isVideoLike ? (
        <Film className="w-6 h-6 text-cyan-300" />
      ) : item.type === 'photo' || item.category === 'images' ? (
        <ImageIcon className="w-6 h-6 text-emerald-300" />
      ) : (
        <FileText className="w-6 h-6 text-slate-300" />
      )}
    </div>
  );
};
