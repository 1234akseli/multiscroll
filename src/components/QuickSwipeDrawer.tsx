import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  X,
  MessageCircle,
  Share2,
  Send,
  Copy,
  Check,
  Repeat2,
  Maximize2,
  Lock,
  LogIn,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
} from 'lucide-react';
import { CommentItem, MediaItem } from '../types/feed';
import { UserAccount } from '../utils/storage';
import { SupportedLang, translate, translateVars } from '../utils/i18n';
import { sanitizeAvatar, GUEST_AVATAR } from '../utils/avatars';
import { sound } from '../utils/audioEngine';
import {
  checkClientRateLimit,
  safetyControls,
  sanitizeInappropriateWords,
} from '../utils/accountValidation';
import { MediaThumbnail } from './MediaThumbnail';

export type QuickDrawerMode = 'comments' | 'share';

interface QuickSwipeDrawerProps {
  mode: QuickDrawerMode | null;
  item: MediaItem | null;
  onChangeMode: (nextMode: QuickDrawerMode | null) => void;
  onClose: () => void;
  onAddComment?: (itemId: string, comment: CommentItem) => void;
  onOpenFullComments: (item: MediaItem) => void;
  onOpenFullShare: (item: MediaItem) => void;
  onShareCounted?: (postId: string, channel: string) => void;
  onToggleRepost?: (item: MediaItem) => void;
  isReposted?: boolean;
  referralCode?: string;
  onOpenCreatorProfile?: (author: MediaItem['author']) => void;
  currentLang?: SupportedLang;
  currentUser?: UserAccount;
  isGuest?: boolean;
  onRequireAuth?: () => void;
  bannedUsernames?: string[];
  saveData?: boolean;
}

export const QuickSwipeDrawer: React.FC<QuickSwipeDrawerProps> = ({
  mode,
  item,
  onChangeMode,
  onClose,
  onAddComment,
  onOpenFullComments,
  onOpenFullShare,
  onShareCounted,
  onToggleRepost,
  isReposted = false,
  referralCode = '',
  onOpenCreatorProfile,
  currentLang = 'fr',
  currentUser,
  isGuest = false,
  onRequireAuth,
  bannedUsernames = [],
  saveData = false,
}) => {
  const [commentText, setCommentText] = useState('');
  const [commentNotice, setCommentNotice] = useState<string | null>(null);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [remoteComments, setRemoteComments] = useState<CommentItem[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);
  const [shareStatusMsg, setShareStatusMsg] = useState<string | null>(null);
  const [isNativeSharing, setIsNativeSharing] = useState(false);

  const sheetRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; time: number; active: boolean; axis: 'none' | 'x' | 'y' }>({
    x: 0,
    y: 0,
    time: 0,
    active: false,
    axis: 'none',
  });
  const suppressTapRef = useRef(false);
  const wasDragGestureRef = useRef(false);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const statusTimerRef = useRef<number | null>(null);
  const dragTimerRef = useRef<number | null>(null);

  const isOpen = Boolean(mode && item);
  const isGuestUser = isGuest || !currentUser?.isLoggedIn || currentUser?.provider === 'guest';
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    setCommentText('');
    setCommentError(null);
    setCommentNotice(null);
    setRemoteComments([]);
    setCopiedLink(false);
    setShareStatusMsg(null);
  }, [item?.id]);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
      if (dragTimerRef.current) window.clearTimeout(dragTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || mode !== 'comments' || !item?.id) return;
    let cancelled = false;
    fetch(`/api/posts/${encodeURIComponent(item.id)}/comments`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.comments)) {
          setRemoteComments(data.comments as CommentItem[]);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, mode, item?.id]);

  const visibleComments = useMemo(() => {
    if (!item) return [];
    const hiddenIds = new Set(safetyControls.getHiddenCommentIds());
    const blockedSet = new Set(safetyControls.getBlockedUsernames().map((u) => u.toLowerCase()));
    const bannedSet = new Set(bannedUsernames.map((u) => u.trim().toLowerCase().replace(/^@+/, '')));
    const byId = new Map<string, CommentItem>();
    [...(item.comments || []), ...remoteComments].forEach((c) => {
      if (c?.id) byId.set(c.id, c);
    });
    return Array.from(byId.values()).filter((c) => {
      const uname = (c.author?.username || '').trim().toLowerCase().replace(/^@+/, '');
      if (hiddenIds.has(c.id)) return false;
      if (uname && (bannedSet.has(uname) || blockedSet.has(uname) || safetyControls.isUserBlocked(uname))) {
        return false;
      }
      return true;
    });
  }, [item, remoteComments, bannedUsernames]);

  const baseOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const shareUrl = item
    ? referralCode
      ? `${baseOrigin}/?post=${encodeURIComponent(item.id)}&ref=${encodeURIComponent(referralCode)}`
      : `${baseOrigin}/?post=${encodeURIComponent(item.id)}`
    : '';

  const commentsTotal = item
    ? Math.max(visibleComments.length, Number(item.commentsCount) || 0)
    : 0;
  const sharesTotal = item ? Math.max(0, Number(item.sharesCount) || 0) : 0;

  const resetSheetTransform = (immediate = false) => {
    const el = sheetRef.current;
    if (!el) return;
    el.style.transition = immediate ? 'none' : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)';
    el.style.transform = 'translate3d(0, 0, 0)';
  };

  const beginDrag = (clientX: number, clientY: number, target: HTMLElement | null) => {
    if (target?.closest('input, textarea, select')) return;
    suppressTapRef.current = false;
    dragStartRef.current = {
      x: clientX,
      y: clientY,
      time: Date.now(),
      active: true,
      axis: 'none',
    };
  };

  const moveDrag = (clientX: number, clientY: number) => {
    const st = dragStartRef.current;
    if (!st.active) return;
    const dx = clientX - st.x;
    const dy = clientY - st.y;
    const dist = Math.hypot(dx, dy);

    if (st.axis === 'none') {
      if (dist < 10) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.25) {
        st.axis = 'x';
      } else if (dy > 0 && (!scrollBodyRef.current || scrollBodyRef.current.scrollTop <= 2)) {
        st.axis = 'y';
      } else {
        st.active = false;
        return;
      }
    }

    const el = sheetRef.current;
    if (!el) return;
    el.style.transition = 'none';
    if (st.axis === 'x') {
      const dampedX = Math.max(-140, Math.min(140, dx * 0.62));
      el.style.transform = `translate3d(${dampedX.toFixed(1)}px, 0, 0)`;
    } else if (st.axis === 'y') {
      const dampedY = Math.max(0, Math.min(180, dy * 0.72));
      el.style.transform = `translate3d(0, ${dampedY.toFixed(1)}px, 0)`;
    }
  };

  const endDrag = (clientX: number, clientY: number) => {
    const st = dragStartRef.current;
    if (!st.active) return;
    const axis = st.axis;
    const dx = clientX - st.x;
    const dy = clientY - st.y;
    const elapsed = Math.max(16, Date.now() - st.time);
    st.active = false;
    st.axis = 'none';

    if (axis === 'x') {
      const absX = Math.abs(dx);
      const vx = absX / elapsed;
      if (absX >= 42 || (vx >= 0.28 && absX >= 22)) {
        suppressTapRef.current = true;
        wasDragGestureRef.current = true;
        if (dragTimerRef.current) window.clearTimeout(dragTimerRef.current);
        dragTimerRef.current = window.setTimeout(() => {
          suppressTapRef.current = false;
          wasDragGestureRef.current = false;
        }, 280);
        resetSheetTransform(true);
        if (mode === 'comments') {
          if (dx < 0) {
            sound.playSFX('coin');
            onChangeMode('share');
          } else {
            onClose();
          }
        } else if (mode === 'share') {
          if (dx > 0) {
            sound.playSFX('coin');
            onChangeMode('comments');
          } else {
            onClose();
          }
        }
        return;
      }
      resetSheetTransform(false);
      return;
    }

    if (axis === 'y') {
      const vy = dy / elapsed;
      if (dy >= 56 || (vy >= 0.3 && dy >= 28)) {
        suppressTapRef.current = true;
        wasDragGestureRef.current = true;
        if (dragTimerRef.current) window.clearTimeout(dragTimerRef.current);
        dragTimerRef.current = window.setTimeout(() => {
          suppressTapRef.current = false;
          wasDragGestureRef.current = false;
        }, 280);
        resetSheetTransform(true);
        onClose();
        return;
      }
      resetSheetTransform(false);
    }
  };

  const handleSubmitQuickComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!item) return;
    setCommentError(null);
    setCommentNotice(null);

    if (item.allowComments === false) {
      sound.playSFX('laser');
      setCommentError(translate(currentLang, 'commentsDisabledNotice'));
      return;
    }

    if (isGuestUser) {
      onRequireAuth?.();
      return;
    }

    const raw = commentText.trim();
    if (!raw) return;

    const san = sanitizeInappropriateWords(raw);
    if (san.blockedDangerous) {
      sound.playSFX('laser');
      setCommentError(san.reason || translate(currentLang, 'cmtErrBlockedSafety'));
      return;
    }

    const rate = checkClientRateLimit(`comment_${item.id}`, 2000);
    if (!rate.allowed) {
      setCommentError(translateVars(currentLang, 'cmtRateLimitErr', { s: rate.waitSeconds }));
      return;
    }

    if (san.hadChanges) {
      setCommentNotice(translate(currentLang, 'cmtAiWordMaskedNotice'));
    }

    const newComment: CommentItem = {
      id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      author: {
        name: currentUser?.name || translate(currentLang, 'meLabel'),
        username: currentUser?.username || 'user',
        avatar: sanitizeAvatar(currentUser?.avatar || GUEST_AVATAR, currentUser?.provider),
      },
      text: san.sanitized.trim(),
      timestamp: translate(currentLang, 'justNow'),
      likes: 0,
    };

    sound.playLikeSound();
    onAddComment?.(item.id, newComment);
    setCommentText('');
  };

  const handleCopyShare = () => {
    if (!item) return;
    sound.playSFX('coin');
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    onShareCounted?.(item.id, 'copy');
    setCopiedLink(true);
    setShareStatusMsg(currentLang === 'fr' ? 'Lien copié !' : 'Link copied!');
    if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => {
      setCopiedLink(false);
      setShareStatusMsg(null);
    }, 2200);
  };

  const handleQuickNativeShare = async () => {
    if (!item) return;
    if (!canNativeShare) {
      handleCopyShare();
      return;
    }
    const shareTitle = item.title?.trim() || 'MultiScroll';
    const authorTag = item.author?.username ? `@${item.author.username}` : 'MultiScroll';
    const shareText = `${item.caption?.trim() || shareTitle} · ${authorTag}`;
    setIsNativeSharing(true);
    sound.playSFX('coin');
    try {
      await navigator.share({
        title: shareTitle,
        text: shareText,
        url: shareUrl,
      });
      onShareCounted?.(item.id, 'native');
      setShareStatusMsg(currentLang === 'fr' ? 'Clip partagé !' : 'Clip shared!');
      if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
      statusTimerRef.current = window.setTimeout(() => setShareStatusMsg(null), 2200);
    } catch (err) {
      const name = (err as DOMException | undefined)?.name || '';
      if (name !== 'AbortError') {
        handleCopyShare();
      }
    } finally {
      setIsNativeSharing(false);
    }
  };

  const whatsappUrl = item
    ? `https://api.whatsapp.com/send?text=${encodeURIComponent(`${item.title} - ${shareUrl}`)}`
    : '#';
  const telegramUrl = item
    ? `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(item.title)}`
    : '#';

  return (
    <AnimatePresence>
      {isOpen && item && mode && (
        <motion.div
          key="quick-swipe-backdrop"
          data-quick-swipe-drawer="true"
          data-swipe-lock="true"
          data-prevent-swipe="true"
          initial={saveData ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={saveData ? undefined : { opacity: 0 }}
          transition={saveData ? { duration: 0.01 } : { duration: 0.16 }}
          onClick={() => {
            if (wasDragGestureRef.current) {
              wasDragGestureRef.current = false;
              return;
            }
            onClose();
          }}
          className="absolute inset-0 z-40 bg-black/45 backdrop-blur-[2px] flex items-end md:items-center justify-center md:justify-end md:p-5 select-none"
        >
          <motion.div
            ref={sheetRef}
            key="quick-swipe-sheet"
            initial={
              saveData
                ? false
                : {
                    opacity: 0,
                    x: mode === 'comments' ? 32 : -32,
                    y: 12,
                  }
            }
            animate={{ opacity: 1, x: 0, y: 0 }}
            exit={
              saveData
                ? undefined
                : {
                    opacity: 0,
                    y: 18,
                  }
            }
            transition={
              saveData
                ? { duration: 0.01 }
                : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
            }
            onClick={(e) => e.stopPropagation()}
            onClickCapture={(e) => {
              if (suppressTapRef.current) {
                e.preventDefault();
                e.stopPropagation();
                suppressTapRef.current = false;
              }
            }}
            onTouchStart={(e) => {
              if (e.touches.length === 1) {
                beginDrag(e.touches[0].clientX, e.touches[0].clientY, e.target as HTMLElement | null);
              }
            }}
            onTouchMove={(e) => {
              if (e.touches.length === 1) {
                moveDrag(e.touches[0].clientX, e.touches[0].clientY);
              }
            }}
            onTouchEnd={(e) => {
              const t = e.changedTouches[0];
              if (t) endDrag(t.clientX, t.clientY);
            }}
            onTouchCancel={() => {
              dragStartRef.current.active = false;
              resetSheetTransform(false);
            }}
            onMouseDown={(e) => {
              if (e.button === 0) beginDrag(e.clientX, e.clientY, e.target as HTMLElement | null);
            }}
            onMouseMove={(e) => moveDrag(e.clientX, e.clientY)}
            onMouseUp={(e) => endDrag(e.clientX, e.clientY)}
            onMouseLeave={(e) => {
              if (dragStartRef.current.active) {
                endDrag(e.clientX, e.clientY);
              }
            }}
            className="w-full md:max-w-md max-h-[60dvh] md:max-h-[78dvh] bg-neutral-950/95 border-t md:border border-white/15 rounded-t-3xl md:rounded-3xl shadow-2xl backdrop-blur-xl flex flex-col overflow-hidden text-white will-change-transform"
          >
            {/* Compact Drag Bar & Horizontal Segmented Switcher */}
            <div className="px-4 pt-2.5 pb-2.5 border-b border-white/10 shrink-0">
              <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-2.5" />
              <div className="flex items-center justify-between gap-2">
                <div
                  role="tablist"
                  aria-label={currentLang === 'fr' ? 'Navigation rapide' : 'Quick navigation'}
                  className="flex items-center gap-1 p-1 rounded-xl bg-white/8 border border-white/10"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'comments'}
                    onClick={() => {
                      sound.playSFX('coin');
                      onChangeMode('comments');
                    }}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      mode === 'comments'
                        ? 'bg-orange-500 text-black shadow-sm'
                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{currentLang === 'fr' ? 'Commentaires' : 'Comments'}</span>
                    <span className="tabular-nums opacity-80">{commentsTotal}</span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'share'}
                    onClick={() => {
                      sound.playSFX('coin');
                      onChangeMode('share');
                    }}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      mode === 'share'
                        ? 'bg-orange-500 text-black shadow-sm'
                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Share2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{currentLang === 'fr' ? 'Partager' : 'Share'}</span>
                    <span className="tabular-nums opacity-80">{sharesTotal}</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    title={currentLang === 'fr' ? 'Ouvrir le menu complet' : 'Open full menu'}
                    aria-label={currentLang === 'fr' ? 'Ouvrir le menu complet' : 'Open full menu'}
                    onClick={() => {
                      const targetItem = item;
                      const currentMode = mode;
                      onClose();
                      if (currentMode === 'comments') {
                        onOpenFullComments(targetItem);
                      } else {
                        onOpenFullShare(targetItem);
                      }
                    }}
                    className="min-w-[40px] min-h-[40px] rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={translate(currentLang, 'close')}
                    onClick={onClose}
                    className="min-w-[40px] min-h-[40px] rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Subtle Horizontal Gesture Guidance */}
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                <span className="flex items-center gap-1">
                  <ChevronLeft className="w-3.5 h-3.5 text-orange-400" />
                  <span>
                    {mode === 'comments'
                      ? currentLang === 'fr'
                        ? 'Glisser à gauche : Partager'
                        : 'Swipe left: Share'
                      : currentLang === 'fr'
                        ? 'Glisser à gauche : Fermer'
                        : 'Swipe left: Close'}
                  </span>
                </span>
                <span className="flex items-center gap-1">
                  <span>
                    {mode === 'comments'
                      ? currentLang === 'fr'
                        ? 'Glisser à droite : Vidéo'
                        : 'Swipe right: Video'
                      : currentLang === 'fr'
                        ? 'Glisser à droite : Commentaires'
                        : 'Swipe right: Comments'}
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-orange-400" />
                </span>
              </div>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              {mode === 'comments' ? (
                <motion.div
                  key="quick-comments-body"
                  initial={saveData ? false : { opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={saveData ? undefined : { opacity: 0, x: -16 }}
                  transition={saveData ? { duration: 0.01 } : { duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                  className="flex-1 min-h-0 flex flex-col"
                >
                  <div
                    ref={scrollBodyRef}
                    data-scrollable-modal="true"
                    className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3"
                  >
                  {item.allowComments === false && (
                    <div className="p-3 rounded-2xl bg-white/5 border border-white/10 text-xs text-slate-300 flex items-center gap-2">
                      <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>{translate(currentLang, 'commentsDisabledNotice')}</span>
                    </div>
                  )}

                  {visibleComments.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400">
                      {currentLang === 'fr'
                        ? 'Aucun commentaire pour le moment. Soyez le premier !'
                        : 'No comments yet. Be the first!'}
                    </div>
                  ) : (
                    visibleComments.slice(0, 20).map((cmt) => (
                      <div key={cmt.id} className="flex items-start gap-2.5 text-xs">
                        <button
                          type="button"
                          onClick={() => onOpenCreatorProfile?.({
                            name: cmt.author.name,
                            username: cmt.author.username,
                            avatar: cmt.author.avatar,
                          })}
                          className="shrink-0 cursor-pointer"
                        >
                          <img
                            src={sanitizeAvatar(cmt.author.avatar || GUEST_AVATAR)}
                            alt={cmt.author.username}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = '/logo.png';
                            }}
                            className="w-8 h-8 rounded-full object-cover border border-white/15"
                          />
                        </button>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                            <span className="font-semibold text-white truncate">
                              {cmt.author.name && cmt.author.name.trim()
                                ? cmt.author.name
                                : `@${cmt.author.username}`}
                            </span>
                            {cmt.author.name &&
                              cmt.author.name.trim().toLowerCase() !== cmt.author.username.toLowerCase() && (
                                <span className="text-slate-500 font-mono truncate">
                                  @{cmt.author.username}
                                </span>
                              )}
                            <span aria-hidden="true">·</span>
                            <span className="shrink-0">{cmt.timestamp}</span>
                          </div>
                          {cmt.text && (
                            <p className="mt-0.5 text-slate-200 leading-snug break-words">
                              {cmt.text}
                            </p>
                          )}
                          {cmt.mediaUrl && (
                            <img
                              src={cmt.mediaUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="mt-1.5 max-h-24 rounded-xl border border-white/10 object-cover"
                            />
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {item.allowComments !== false && (
                  <form
                    onSubmit={handleSubmitQuickComment}
                    className="p-3 border-t border-white/10 bg-black/50 shrink-0 space-y-1.5"
                  >
                    {commentError && (
                      <p className="text-[11px] text-rose-300 font-medium px-1">{commentError}</p>
                    )}
                    {commentNotice && (
                      <p className="text-[11px] text-amber-300 font-medium px-1">{commentNotice}</p>
                    )}
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        onFocus={() => {
                          if (isGuestUser) onRequireAuth?.();
                        }}
                        placeholder={
                          isGuestUser
                            ? translate(currentLang, 'cmtLoginPlaceholder')
                            : currentLang === 'fr'
                              ? 'Ajouter un commentaire rapide…'
                              : 'Add a quick comment…'
                        }
                        maxLength={300}
                        className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-white/8 border border-white/12 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-orange-400"
                      />
                      <button
                        type="submit"
                        aria-label={translate(currentLang, 'sendCommentAria')}
                        disabled={!isGuestUser && !commentText.trim()}
                        className="min-w-[44px] min-h-[44px] px-3 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-45 text-black font-bold flex items-center justify-center cursor-pointer transition-colors shrink-0"
                      >
                        {isGuestUser ? (
                          <LogIn className="w-4 h-4" />
                        ) : (
                          <Send className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </form>
                )}
                </motion.div>
              ) : (
                <motion.div
                  key="quick-share-body"
                  initial={saveData ? false : { opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={saveData ? undefined : { opacity: 0, x: 16 }}
                  transition={saveData ? { duration: 0.01 } : { duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                  ref={scrollBodyRef}
                  data-scrollable-modal="true"
                  className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3"
                >
                {/* Compact Clip Summary */}
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center gap-3">
                  <div className="w-11 h-14 rounded-lg overflow-hidden bg-black border border-white/10 shrink-0">
                    <MediaThumbnail
                      item={item}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0 text-xs">
                    <div className="font-bold text-white truncate">{item.title}</div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                      {item.author.name && item.author.name.trim()
                        ? `${item.author.name} (@${item.author.username})`
                        : `@${item.author.username}`}{' '}
                      ·{' '}
                      <span className="tabular-nums text-orange-300 font-semibold">
                        {translateVars(currentLang, 'sharesCountLabel', { n: sharesTotal })}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 1-Tap Native Web Share */}
                <button
                  type="button"
                  disabled={isNativeSharing}
                  onClick={() => void handleQuickNativeShare()}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-600 hover:brightness-110 disabled:opacity-60 text-white flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition-all"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Share2 className="w-4 h-4 shrink-0" />
                    <span className="text-xs font-extrabold truncate">
                      {translate(currentLang, 'shareNativeBtn')}
                    </span>
                  </div>
                  <span className="text-[11px] font-bold opacity-90 shrink-0">
                    {canNativeShare
                      ? currentLang === 'fr'
                        ? 'Ouvrir'
                        : 'Open'
                      : translate(currentLang, 'copyLinkBtn')}
                  </span>
                </button>

                {shareStatusMsg && (
                  <div className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-[11px] text-emerald-200 font-semibold flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>{shareStatusMsg}</span>
                  </div>
                )}

                {/* Quick Actions Grid */}
                <div className="grid grid-cols-4 gap-2 text-center">
                  <button
                    type="button"
                    onClick={handleCopyShare}
                    className="min-h-[64px] p-2 rounded-2xl bg-white/6 hover:bg-white/12 border border-white/10 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {copiedLink ? (
                      <Check className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Copy className="w-4 h-4 text-slate-200" />
                    )}
                    <span className="text-[11px] font-medium text-slate-200 whitespace-nowrap truncate max-w-full">
                      {copiedLink
                        ? currentLang === 'fr'
                          ? 'Copié'
                          : 'Copied'
                        : translate(currentLang, 'copyLinkBtn')}
                    </span>
                  </button>

                  {onToggleRepost && (
                    <button
                      type="button"
                      onClick={() => {
                        sound.playSFX('coin');
                        onToggleRepost(item);
                      }}
                      className={`min-h-[64px] p-2 rounded-2xl border flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        isReposted
                          ? 'bg-emerald-500/18 border-emerald-400/45 text-emerald-200'
                          : 'bg-white/6 hover:bg-white/12 border-white/10 text-slate-200'
                      }`}
                    >
                      <Repeat2 className="w-4 h-4" />
                      <span className="text-[11px] font-medium whitespace-nowrap truncate max-w-full">
                        {isReposted
                          ? translate(currentLang, 'repostedBtnLabel')
                          : translate(currentLang, 'repostBtnLabel')}
                      </span>
                    </button>
                  )}

                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      sound.playSFX('coin');
                      onShareCounted?.(item.id, 'whatsapp');
                    }}
                    className="min-h-[64px] p-2 rounded-2xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/35 flex flex-col items-center justify-center gap-1.5 text-emerald-200 no-underline transition-colors"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span className="text-[11px] font-medium whitespace-nowrap">WhatsApp</span>
                  </a>

                  <a
                    href={telegramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      sound.playSFX('coin');
                      onShareCounted?.(item.id, 'telegram');
                    }}
                    className="min-h-[64px] p-2 rounded-2xl bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/35 flex flex-col items-center justify-center gap-1.5 text-sky-200 no-underline transition-colors"
                  >
                    <Send className="w-4 h-4" />
                    <span className="text-[11px] font-medium whitespace-nowrap">Telegram</span>
                  </a>
                </div>

                {/* Escalate to Full Share Modal (QR Code, etc.) */}
                <button
                  type="button"
                  onClick={() => {
                    const targetItem = item;
                    onClose();
                    onOpenFullShare(targetItem);
                  }}
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-white/6 hover:bg-white/12 border border-white/10 text-xs font-semibold text-slate-200 flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-orange-400" />
                  <span>
                    {currentLang === 'fr'
                      ? 'Plus d’options (QR Code, détails)'
                      : 'More options (QR Code, details)'}
                  </span>
                </button>
              </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
