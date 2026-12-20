/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { X, ChevronLeft, ChevronRight, Eye, Trash2, RefreshCw } from 'lucide-react';
import { StoryItem } from '../types/feed';
import { StoryAuthorGroup } from './StoryBar';
import { ThreeDFilterOverlay } from './ThreeDFilterOverlay';
import { SupportedLang, translate } from '../utils/i18n';
import { AutoTranslatedText } from './AutoTranslatedText';
import { formatUserSignature, getSignaturePreset, sanitizeAvatar } from '../utils/avatars';
import { UserAccount } from '../utils/storage';
import { isOwnerAccount } from '../utils/postClassification';
import { getFirebaseIdToken } from '../firebase';

interface StoryViewerModalProps {
  isOpen: boolean;
  groups: StoryAuthorGroup[];
  initialGroupUsername: string | null;
  onClose: () => void;
  currentUser: UserAccount;
  currentLang: SupportedLang;
  onStoryDeleted: (storyId: string) => void;
  onStoryViewed?: (storyId: string, viewsCount: number) => void;
}

export const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  isOpen,
  groups,
  initialGroupUsername,
  onClose,
  currentUser,
  currentLang,
  onStoryDeleted,
  onStoryViewed,
}) => {
  const [groupIdx, setGroupIdx] = useState(0);
  const [storyIdx, setStoryIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const viewedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!isOpen || !initialGroupUsername) return;
    const foundIdx = groups.findIndex(
      (g) => g.username.toLowerCase() === initialGroupUsername.toLowerCase()
    );
    setGroupIdx(foundIdx >= 0 ? foundIdx : 0);
    setStoryIdx(0);
    setProgress(0);
  }, [isOpen, initialGroupUsername, groups]);

  const activeGroup = groups[groupIdx];
  const activeStory: StoryItem | undefined = activeGroup?.stories[storyIdx];
  const [storyVideoSrc, setStoryVideoSrc] = useState<string>('');
  const [storyVideoBuffering, setStoryVideoBuffering] = useState<boolean>(false);
  const [storyVideoError, setStoryVideoError] = useState<boolean>(false);
  const [storyVideoRetry, setStoryVideoRetry] = useState<number>(0);
  const triedStoryVideoUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    triedStoryVideoUrlsRef.current.clear();
    setStoryVideoSrc(activeStory?.mediaUrl || '');
    setStoryVideoBuffering(activeStory?.mediaType === 'video');
    setStoryVideoError(false);
    setStoryVideoRetry(0);
  }, [activeStory?.id, activeStory?.mediaUrl, activeStory?.mediaType]);

  const goNext = () => {
    if (!activeGroup) {
      onClose();
      return;
    }
    if (storyIdx + 1 < activeGroup.stories.length) {
      setStoryIdx((s) => s + 1);
      setProgress(0);
    } else if (groupIdx + 1 < groups.length) {
      setGroupIdx((g) => g + 1);
      setStoryIdx(0);
      setProgress(0);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    if (storyIdx > 0) {
      setStoryIdx((s) => s - 1);
      setProgress(0);
    } else if (groupIdx > 0) {
      const prevGroup = groups[groupIdx - 1];
      setGroupIdx((g) => g - 1);
      setStoryIdx(Math.max(0, prevGroup.stories.length - 1));
      setProgress(0);
    }
  };

  // Mark story view on open
  useEffect(() => {
    if (!isOpen || !activeStory) return;
    if (viewedIdsRef.current.has(activeStory.id)) return;
    viewedIdsRef.current.add(activeStory.id);
    fetch(`/api/stories/${encodeURIComponent(activeStory.id)}/view`, {
      method: 'POST',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.viewsCount !== undefined) {
          onStoryViewed?.(activeStory.id, data.viewsCount);
        }
      })
      .catch(() => {});
  }, [isOpen, activeStory, onStoryViewed]);

  const goNextRef = useRef(goNext);
  goNextRef.current = goNext;
  const goPrevRef = useRef(goPrev);
  goPrevRef.current = goPrev;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Auto-advance timer for photo/text/filter_3d
  useEffect(() => {
    if (!isOpen || !activeStory || isPaused || activeStory.mediaType === 'video') return;
    const stepMs = 50;
    const totalMs = 5500;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + (stepMs / totalMs) * 100;
        if (next >= 100) {
          goNextRef.current();
          return 0;
        }
        return next;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [isOpen, activeStory?.id, activeStory?.mediaType, isPaused]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
      else if (e.key === 'ArrowRight') goNextRef.current();
      else if (e.key === 'ArrowLeft') goPrevRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);

  if (!isOpen || !activeGroup || !activeStory) return null;

  const canDelete =
    isOwnerAccount(currentUser) ||
    (currentUser.username &&
      activeStory.author?.username?.toLowerCase() === currentUser.username.toLowerCase());

  const sigPreset = getSignaturePreset(activeStory.author?.signatureStyle);
  const sigFormatted = formatUserSignature({
    signature: activeStory.author?.signature,
    username: activeStory.author?.username,
    name: activeStory.author?.name,
  });

  const handleDelete = async () => {
    try {
      const token = await getFirebaseIdToken();
      const resp = await fetch(`/api/stories/${encodeURIComponent(activeStory.id)}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (resp.ok) {
        onStoryDeleted(activeStory.id);
        onClose();
      }
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-[65] bg-black flex flex-col p-0 select-none overflow-hidden">
      <div
        onPointerDown={() => setIsPaused(true)}
        onPointerUp={() => setIsPaused(false)}
        onPointerCancel={() => setIsPaused(false)}
        className="relative w-full h-[100dvh] max-w-none max-h-none rounded-none overflow-hidden bg-neutral-950 border-0 flex flex-col"
      >
        {/* Top Progress Bars */}
        <div className="absolute top-0 left-0 right-0 z-20 p-3 bg-gradient-to-b from-black/80 via-black/40 to-transparent">
          <div className="flex items-center gap-1 mb-2.5">
            {activeGroup.stories.map((s, idx) => {
              const width =
                idx < storyIdx ? '100%' : idx === storyIdx ? `${Math.min(100, progress)}%` : '0%';
              return (
                <div key={s.id} className="flex-1 h-1 bg-white/25 rounded-full overflow-hidden">
                  <div style={{ width }} className="h-full bg-white transition-all duration-75" />
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={sanitizeAvatar(activeStory.author?.avatar)}
                alt={activeStory.author?.name}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-orange-400/60 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-sm font-bold text-white truncate">
                  {activeStory.author?.name || activeStory.author?.username}
                </div>
                <div className="text-[11px] text-neutral-300 flex items-center gap-1.5 tabular-nums">
                  <span>@{activeStory.author?.username}</span>
                  <span aria-hidden="true">·</span>
                  <span className="flex items-center gap-1">
                    <Eye className="w-3 h-3" />
                    {activeStory.viewsCount} {translate(currentLang, 'storyViewsLabel')}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {canDelete && (
                <button
                  type="button"
                  onClick={handleDelete}
                  aria-label={translate(currentLang, 'delete')}
                  className="w-9 h-9 rounded-full bg-black/50 hover:bg-rose-500/30 text-rose-300 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label={translate(currentLang, 'close')}
                className="w-9 h-9 rounded-full bg-black/50 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Story Media Body */}
        <div className="relative flex-1 bg-black flex items-center justify-center overflow-hidden">
          {activeStory.mediaType === 'text' ? (
            <div
              style={{ background: activeStory.textGradient || 'linear-gradient(135deg,#f97316,#db2777)' }}
              className="w-full h-full flex items-center justify-center p-8 text-center"
            >
              <p className="text-white font-display font-bold text-2xl leading-snug break-words">
                <AutoTranslatedText text={activeStory.caption || ''} targetLang={currentLang} />
              </p>
            </div>
          ) : activeStory.mediaType === 'video' ? (
            <div className="relative w-full h-full flex items-center justify-center bg-black">
              {!storyVideoError ? (
                <video
                  key={`${activeStory.id}_${storyVideoRetry}`}
                  src={storyVideoSrc || activeStory.mediaUrl}
                  autoPlay
                  playsInline
                  preload="auto"
                  onLoadStart={() => setStoryVideoBuffering(true)}
                  onWaiting={() => setStoryVideoBuffering(true)}
                  onCanPlay={(e) => {
                    setStoryVideoBuffering(false);
                    e.currentTarget.play().catch(() => {
                      e.currentTarget.muted = true;
                      e.currentTarget.play().catch(() => {});
                    });
                  }}
                  onLoadedData={() => setStoryVideoBuffering(false)}
                  onPlaying={() => setStoryVideoBuffering(false)}
                  onTimeUpdate={(e) => {
                    const v = e.currentTarget;
                    if (v.readyState >= 2) setStoryVideoBuffering(false);
                    if (v.duration > 0) {
                      setProgress((v.currentTime / v.duration) * 100);
                    }
                  }}
                  onError={(e) => {
                    const errCode = e.currentTarget?.error?.code;
                    if (errCode === 1) return;
                    const srcNow = storyVideoSrc || activeStory.mediaUrl || '';
                    if (srcNow) {
                      triedStoryVideoUrlsRef.current.add(srcNow);
                      const candidates: string[] = [];
                      if (/^https?:\/\//i.test(srcNow) && !srcNow.includes('/api/media-proxy')) {
                        candidates.push(`/api/media-proxy?url=${encodeURIComponent(srcNow)}`);
                      }
                      if (srcNow.startsWith('/uploads/')) {
                        candidates.push(srcNow.replace(/^\/uploads\//, '/cdn/media/'));
                      } else if (srcNow.startsWith('/cdn/media/')) {
                        candidates.push(srcNow.replace(/^\/cdn\/media\//, '/uploads/'));
                      }
                      const nextCandidate = candidates.find(
                        (c) => c && !triedStoryVideoUrlsRef.current.has(c)
                      );
                      if (nextCandidate) {
                        triedStoryVideoUrlsRef.current.add(nextCandidate);
                        setStoryVideoRetry((r) => r + 1);
                        setStoryVideoBuffering(true);
                        setStoryVideoSrc(nextCandidate);
                        return;
                      }
                    }
                    setStoryVideoBuffering(false);
                    setStoryVideoError(true);
                  }}
                  onEnded={goNext}
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="flex flex-col items-center justify-center gap-3 p-6 text-center z-20">
                  <p className="text-sm font-bold text-rose-300">{translate(currentLang, 'storyVideoUnavailable')}</p>
                  <button
                    type="button"
                    onClick={() => {
                      triedStoryVideoUrlsRef.current.clear();
                      setStoryVideoError(false);
                      setStoryVideoBuffering(true);
                      setStoryVideoRetry((r) => r + 1);
                    }}
                    className="px-4 py-2 rounded-full bg-orange-500 text-black text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{translate(currentLang, 'retryBtn')}</span>
                  </button>
                </div>
              )}
              {storyVideoBuffering && !storyVideoError && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/40 pointer-events-none">
                  <div className="w-9 h-9 rounded-full border-2 border-orange-400 border-t-transparent animate-spin" />
                </div>
              )}
            </div>
          ) : (
            <>
              <img
                key={`${activeStory.id}_${activeStory.mediaUrl}`}
                src={activeStory.mediaUrl || '/logo.png'}
                alt={activeStory.caption || 'Story'}
                loading="eager"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const el = e.currentTarget;
                  const cur = el.getAttribute('src') || '';
                  if (/^https?:\/\//i.test(cur) && !cur.includes('/api/media-proxy') && el.dataset.proxyTried !== '1') {
                    el.dataset.proxyTried = '1';
                    el.src = `/api/media-proxy?url=${encodeURIComponent(cur)}`;
                    return;
                  }
                  el.onerror = null;
                  el.src = '/logo.png';
                }}
                className="w-full h-full object-cover"
              />
              {activeStory.mediaType === 'filter_3d' && activeStory.threeDFilterConfig && (
                <ThreeDFilterOverlay
                  config={activeStory.threeDFilterConfig}
                  interactive={false}
                />
              )}
            </>
          )}

          {/* Tap Left / Right Navigation */}
          <button
            type="button"
            aria-label={translate(currentLang, 'prevPostAria')}
            onClick={goPrev}
            className="absolute inset-y-16 left-0 w-1/3 z-10 cursor-pointer flex items-center justify-start pl-2 opacity-0 hover:opacity-100 transition-opacity"
          >
            <span className="w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center">
              <ChevronLeft className="w-5 h-5" />
            </span>
          </button>
          <button
            type="button"
            aria-label={translate(currentLang, 'nextPostAria')}
            onClick={goNext}
            className="absolute inset-y-16 right-0 w-1/3 z-10 cursor-pointer flex items-center justify-end pr-2 opacity-0 hover:opacity-100 transition-opacity"
          >
            <span className="w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center">
              <ChevronRight className="w-5 h-5" />
            </span>
          </button>
        </div>

        {/* Bottom Caption & Signature Scrim */}
        <div className="absolute bottom-0 left-0 right-0 z-20 p-4 bg-gradient-to-t from-black/85 via-black/50 to-transparent pointer-events-none">
          {activeStory.caption && activeStory.mediaType !== 'text' && (
            <p className="text-sm text-white font-medium mb-1.5">
              <AutoTranslatedText text={activeStory.caption} targetLang={currentLang} />
            </p>
          )}
          <div
            style={{ color: activeStory.author?.signatureAccent || sigPreset.accentDefault }}
            className={`text-xs ${sigPreset.fontClass} opacity-95`}
          >
            {sigPreset.prefix} {sigFormatted}
          </div>
        </div>
      </div>
    </div>
  );
};
