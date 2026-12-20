import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Heart,
  Send,
  LogIn,
  Image as ImageIcon,
  ShieldAlert,
  Flag,
  EyeOff,
  Loader2,
  CheckCircle2,
  Trash2,
  ShieldBan,
  RotateCcw,
  Lock,
  Reply,
  CornerDownRight,
  ArrowUpDown,
  ChevronDown,
} from 'lucide-react';
import { CommentItem, MediaItem } from '../types/feed';
import { UserAccount, storage } from '../utils/storage';
import { sound } from '../utils/audioEngine';
import { sanitizeAvatar, GUEST_AVATAR } from '../utils/avatars';
import { SupportedLang, translate, translateVars } from '../utils/i18n';
import { useAutoTranslatedText } from '../utils/contentTranslator';
import {
  moderateContent,
  sanitizeInappropriateWords,
  validateMediaAttachment,
  checkClientRateLimit,
  safetyControls,
} from '../utils/accountValidation';
import { subscribeCommentsFromFirestore, fetchCommentsFromFirestore } from '../firebase';
import { realtimeClient } from '../utils/realtimeClient';
import { isOwnerAccount } from '../utils/postClassification';

interface CommentDrawerProps {
  item: MediaItem | null;
  isOpen: boolean;
  onClose: () => void;
  onAddComment: (itemId: string, comment: CommentItem) => void;
  currentLang?: SupportedLang;
  currentUser?: UserAccount;
  isGuest?: boolean;
  onRequireAuth?: () => void;
  onDeleteComment?: (postId: string, commentId: string) => void | Promise<void>;
  onBanUser?: (username: string, uid?: string, reason?: string) => void | Promise<void>;
  bannedUsernames?: string[];
  onOpenCreatorProfile?: (author: MediaItem['author']) => void;
}

const MAX_STATIC_PHOTO_SIDE = 960;

const MENTION_SPLIT_RE = /(@[a-zA-Z0-9_.-]{2,32})/g;

const TranslatedCommentText: React.FC<{
  text: string;
  currentLang: SupportedLang;
  onClickMention?: (username: string) => void;
}> = ({ text, currentLang, onClickMention }) => {
  const tr = useAutoTranslatedText(text, currentLang, Boolean(text));
  const parts = tr.text.split(MENTION_SPLIT_RE);
  return (
    <div className="mt-0.5">
      <p className="text-slate-200 leading-relaxed break-words">
        {parts.map((part, idx) => {
          if (/^@[a-zA-Z0-9_.-]{2,32}$/.test(part) && onClickMention) {
            const handle = part.slice(1);
            return (
              <button
                key={`${handle}_${idx}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClickMention(handle);
                }}
                className="text-orange-300 hover:text-orange-200 font-semibold hover:underline cursor-pointer"
              >
                {part}
              </button>
            );
          }
          return <React.Fragment key={idx}>{part}</React.Fragment>;
        })}
      </p>
      {tr.isTranslated && (
        <button
          type="button"
          onClick={tr.toggleOriginal}
          className="mt-0.5 text-[10px] text-orange-400/90 hover:text-orange-300 underline decoration-dotted cursor-pointer"
        >
          {tr.showOriginal
            ? translate(currentLang, 'showTranslatedBtn')
            : `${translate(currentLang, 'translatedBadge')} · ${translate(currentLang, 'showOriginalBtn')}`}
        </button>
      )}
    </div>
  );
};

async function compressStaticImageDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, MAX_STATIC_PHOTO_SIDE / Math.max(img.width, img.height, 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = () => resolve(src);
      img.src = src;
    };
    reader.onerror = () => reject(new Error('FILE_READ_FAILED'));
    reader.readAsDataURL(file);
  });
}

async function readRawFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('FILE_READ_FAILED'));
    reader.readAsDataURL(file);
  });
}

export const CommentDrawer: React.FC<CommentDrawerProps> = ({
  item,
  isOpen,
  onClose,
  onAddComment,
  currentLang = 'fr',
  currentUser,
  isGuest = false,
  onRequireAuth,
  onDeleteComment,
  onBanUser,
  bannedUsernames = [],
  onOpenCreatorProfile,
}) => {
  const [commentText, setCommentText] = useState('');
  const [likedComments, setLikedComments] = useState<Record<string, boolean>>(() =>
    storage.getCommentLikesMap()
  );
  const [replyTo, setReplyTo] = useState<{ id: string; username: string } | null>(null);
  const [pendingMedia, setPendingMedia] = useState<{ url: string; type: 'image' | 'gif' } | null>(null);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [safetyError, setSafetyError] = useState<string>('');
  const [safetyNotice, setSafetyNotice] = useState<string>('');
  const [hiddenCommentIds, setHiddenCommentIds] = useState<string[]>(() =>
    safetyControls.getHiddenCommentIds()
  );
  const [blockedUsers, setBlockedUsers] = useState<string[]>(() =>
    safetyControls.getBlockedUsernames()
  );
  const [showSafetyRecovery, setShowSafetyRecovery] = useState(false);
  const [confirmDeleteCommentId, setConfirmDeleteCommentId] = useState<string | null>(null);
  const [confirmBanCommentId, setConfirmBanCommentId] = useState<string | null>(null);
  const [expandedMediaUrl, setExpandedMediaUrl] = useState<string | null>(null);
  const [remoteComments, setRemoteComments] = useState<CommentItem[]>([]);
  const [sortBy, setSortBy] = useState<'newest' | 'most_liked'>('newest');
  const [mentionMatches, setMentionMatches] = useState<
    Array<{ username: string; name: string; avatar: string }>
  >([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const commentInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setSafetyError('');
      setSafetyNotice('');
      setExpandedMediaUrl(null);
      setRemoteComments([]);
      setShowSafetyRecovery(false);
      setConfirmDeleteCommentId(null);
      setConfirmBanCommentId(null);
      setReplyTo(null);
      setMentionMatches([]);
    } else {
      setHiddenCommentIds(safetyControls.getHiddenCommentIds());
      setBlockedUsers(safetyControls.getBlockedUsernames());
      setLikedComments(storage.getCommentLikesMap());
    }
  }, [isOpen]);

  // Live @mention autocomplete suggestions while typing in the comment box
  useEffect(() => {
    if (!isOpen) return;
    const match = /(?:^|\s)@([a-zA-Z0-9_.-]{0,24})$/.exec(commentText);
    if (!match) {
      if (mentionMatches.length > 0) setMentionMatches([]);
      return;
    }
    const q = match[1].toLowerCase();
    const myHandle = String(currentUser?.username || '').trim().toLowerCase().replace(/^@+/, '');
    const candidates = new Map<string, { username: string; name: string; avatar: string }>();
    const addCandidate = (u?: { username?: string; name?: string; avatar?: string }) => {
      const h = String(u?.username || '').trim().replace(/^@+/, '');
      if (!h || h.toLowerCase() === myHandle || h.toLowerCase() === 'utilisateur') return;
      const key = h.toLowerCase();
      if (!candidates.has(key)) {
        candidates.set(key, {
          username: h,
          name: String(u?.name || h),
          avatar: sanitizeAvatar(u?.avatar || GUEST_AVATAR),
        });
      }
    };
    addCandidate(item?.author);
    for (const c of [...remoteComments, ...(item?.comments || [])]) {
      addCandidate(c?.author);
    }
    const localFiltered = Array.from(candidates.values())
      .filter(
        (c) =>
          !q ||
          c.username.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q)
      )
      .slice(0, 5);
    setMentionMatches(localFiltered);

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/users/search?q=${encodeURIComponent(q)}&excludeUsername=${encodeURIComponent(myHandle)}`
        );
        if (!res.ok || cancelled) return;
        const data = await res.json().catch(() => null);
        if (cancelled || !Array.isArray(data?.users)) return;
        for (const u of data.users) addCandidate(u);
        const merged = Array.from(candidates.values())
          .filter(
            (c) =>
              !q ||
              c.username.toLowerCase().includes(q) ||
              c.name.toLowerCase().includes(q)
          )
          .slice(0, 6);
        if (!cancelled) setMentionMatches(merged);
      } catch {
        // ignore offline mention search
      }
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [commentText, isOpen, item?.id]);

  // Real-time public comment sync (Server REST + WebSocket + Firestore live listener)
  useEffect(() => {
    if (!isOpen || !item?.id) return;
    let cancelled = false;
    const postId = item.id;
    let srvCommentsSlice: CommentItem[] = [];
    let fsCommentsSlice: CommentItem[] = [];
    const deletedCommentIds = new Set<string>();
    const syncCombinedRemoteComments = () => {
      const merged = new Map<string, CommentItem>();
      [...srvCommentsSlice, ...fsCommentsSlice].forEach((c) => {
        if (c?.id && !deletedCommentIds.has(c.id)) {
          merged.set(c.id, c);
        }
      });
      setRemoteComments(Array.from(merged.values()));
    };
    setRemoteComments([]);

    const loadInitial = async () => {
      const [srvList, fsList] = await Promise.all([
        fetch(`/api/posts/${encodeURIComponent(postId)}/comments`)
          .then((r) => (r.ok ? r.json() : { comments: [] }))
          .then((d) => (Array.isArray(d?.comments) ? (d.comments as CommentItem[]) : []))
          .catch(() => [] as CommentItem[]),
        fetchCommentsFromFirestore(postId).catch(() => [] as CommentItem[]),
      ]);
      if (cancelled) return;
      srvCommentsSlice = srvList;
      fsCommentsSlice = fsList;
      syncCombinedRemoteComments();
    };

    loadInitial();

    const unsubFirestore = subscribeCommentsFromFirestore(postId, (fsComments) => {
      if (cancelled) return;
      fsCommentsSlice = fsComments;
      syncCombinedRemoteComments();
    });

    const unsubWs = realtimeClient.on('post:comment', (payload) => {
      if (cancelled || !payload || payload.postId !== postId || !payload.comment?.id) return;
      deletedCommentIds.delete(payload.comment.id);
      if (!srvCommentsSlice.some((c) => c.id === payload.comment.id)) {
        srvCommentsSlice = [payload.comment, ...srvCommentsSlice];
        syncCombinedRemoteComments();
      }
    });

    const unsubWsDelete = realtimeClient.on('comment:deleted', (payload) => {
      if (cancelled || !payload || payload.postId !== postId || !payload.commentId) return;
      deletedCommentIds.add(payload.commentId);
      srvCommentsSlice = srvCommentsSlice.filter((c) => c.id !== payload.commentId);
      fsCommentsSlice = fsCommentsSlice.filter((c) => c.id !== payload.commentId);
      syncCombinedRemoteComments();
    });

    const unsubWsBan = realtimeClient.on('account:banned', (payload) => {
      if (cancelled || !payload?.username) return;
      const bannedHandle = String(payload.username).trim().toLowerCase().replace(/^@/, '');
      srvCommentsSlice = srvCommentsSlice.filter(
        (c) => (c.author?.username || '').trim().toLowerCase().replace(/^@/, '') !== bannedHandle
      );
      fsCommentsSlice = fsCommentsSlice.filter(
        (c) => (c.author?.username || '').trim().toLowerCase().replace(/^@/, '') !== bannedHandle
      );
      syncCombinedRemoteComments();
    });

    return () => {
      cancelled = true;
      unsubFirestore();
      unsubWs();
      unsubWsDelete();
      unsubWsBan();
    };
  }, [isOpen, item?.id]);

  if (!isOpen || !item) return null;

  const isGuestUser =
    isGuest || !currentUser?.isLoggedIn || currentUser?.provider === 'guest';
  const isOwner = isOwnerAccount(currentUser);
  const normalizedBanned = (bannedUsernames || []).map((u) => u.trim().toLowerCase().replace(/^@/, ''));

  const mergedById = new Map<string, CommentItem>();
  [...remoteComments, ...(item.comments || [])].forEach((c) => {
    if (c?.id) mergedById.set(c.id, c);
  });
  const allPublicComments = Array.from(mergedById.values());

  const visibleComments = allPublicComments.filter((c) => {
    const uname = (c.author?.username || '').trim().toLowerCase().replace(/^@/, '');
    if (hiddenCommentIds.includes(c.id)) return false;
    if (uname && normalizedBanned.includes(uname)) return false;
    if (uname && (blockedUsers.includes(uname) || safetyControls.isUserBlocked(uname))) return false;
    return true;
  });

  const getCommentTimestampMs = (c: CommentItem): number => {
    const rawCreated = (c as CommentItem & { createdAt?: unknown }).createdAt;
    if (typeof rawCreated === 'number' && Number.isFinite(rawCreated)) return rawCreated;
    if (typeof rawCreated === 'string') {
      const parsed = Date.parse(rawCreated);
      if (Number.isFinite(parsed)) return parsed;
    }
    if (
      rawCreated &&
      typeof rawCreated === 'object' &&
      'toMillis' in rawCreated &&
      typeof (rawCreated as { toMillis?: unknown }).toMillis === 'function'
    ) {
      try {
        return (rawCreated as { toMillis: () => number }).toMillis();
      } catch {
        // ignore invalid timestamp object
      }
    }
    const idMatch = /^(?:[a-z]+_)?(\d{10,13})(?:_|$)/.exec(String(c.id || ''));
    if (idMatch) {
      const ts = Number(idMatch[1]);
      return ts < 1e12 ? ts * 1000 : ts;
    }
    return 0;
  };

  const getCommentLikesCount = (c: CommentItem): number =>
    (Number(c.likes) || 0) + (likedComments[c.id] ? 1 : 0);

  const sortedVisibleComments = visibleComments
    .map((comment, idx) => ({ comment, idx }))
    .sort((a, b) => {
      if (sortBy === 'most_liked') {
        const diffLikes = getCommentLikesCount(b.comment) - getCommentLikesCount(a.comment);
        if (diffLikes !== 0) return diffLikes;
      }
      const bTs = getCommentTimestampMs(b.comment);
      const aTs = getCommentTimestampMs(a.comment);
      if (bTs !== aTs) return bTs - aTs;
      return a.idx - b.idx;
    })
    .map((entry) => entry.comment);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSafetyError('');

    if (isGuestUser) {
      onRequireAuth?.();
      return;
    }

    const mimeCheck = validateMediaAttachment('data:image/png;base64,ok', file.type);
    if (!mimeCheck.valid) {
      setSafetyError(mimeCheck.error || translate(currentLang, 'cmtErrFormatNotAllowed'));
      return;
    }

    if (file.size > 12 * 1024 * 1024) {
      setSafetyError(translate(currentLang, 'cmtErrFileTooLarge'));
      return;
    }

    setIsUploadingMedia(true);
    try {
      const isGif = file.type === 'image/gif' || /\.gif$/i.test(file.name);
      const dataUrl = isGif
        ? await readRawFileAsDataUrl(file)
        : await compressStaticImageDataUrl(file);

      let finalUrl = dataUrl;
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: dataUrl, filename: file.name, context: 'comment' }),
      }).catch(() => null);

      if (res) {
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          sound.playSFX('laser');
          setSafetyError(json?.error || translate(currentLang, 'cmtErrAiImageBlocked'));
          return;
        }
        if (json?.url) finalUrl = json.url;
      }

      const finalCheck = validateMediaAttachment(finalUrl, file.type);
      if (!finalCheck.valid) {
        setSafetyError(finalCheck.error || translate(currentLang, 'cmtErrMediaSecurityBlocked'));
        return;
      }

      setPendingMedia({ url: finalUrl, type: isGif ? 'gif' : 'image' });
      sound.playSFX('coin');
    } catch (err: any) {
      setSafetyError(
        err?.message && err.message !== 'FILE_READ_FAILED'
          ? err.message
          : translate(currentLang, 'cmtErrLoadMediaFail')
      );
    } finally {
      setIsUploadingMedia(false);
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    setSafetyError('');
    setSafetyNotice('');

    if (item.allowComments === false) {
      sound.playSFX('laser');
      setSafetyError(translate(currentLang, 'commentsDisabledNotice'));
      return;
    }

    if (isGuestUser) {
      onRequireAuth?.();
      return;
    }

    const cleanText = commentText.trim();
    if (!cleanText && !pendingMedia) return;

    const san = sanitizeInappropriateWords(cleanText);
    if (san.blockedDangerous) {
      sound.playSFX('laser');
      setSafetyError(san.reason || translate(currentLang, 'cmtErrBlockedSafety'));
      return;
    }

    if (pendingMedia) {
      const mediaCheck = validateMediaAttachment(pendingMedia.url);
      if (!mediaCheck.valid) {
        setSafetyError(mediaCheck.error || translate(currentLang, 'cmtErrMediaSecurityBlocked'));
        return;
      }
    }

    const rate = checkClientRateLimit(`comment_${item.id}`, 2000);
    if (!rate.allowed) {
      setSafetyError(translateVars(currentLang, 'cmtRateLimitErr', { s: rate.waitSeconds }));
      return;
    }

    if (san.hadChanges) {
      setSafetyNotice(translate(currentLang, 'cmtAiWordMaskedNotice'));
    }

    sound.playLikeSound();
    const cleanedBody = san.sanitized.trim();
    const replyHandle = replyTo?.username?.trim().replace(/^@+/, '') || '';
    const finalCommentText =
      replyHandle && cleanedBody && !cleanedBody.toLowerCase().startsWith(`@${replyHandle.toLowerCase()}`)
        ? `@${replyHandle} ${cleanedBody}`
        : replyHandle && !cleanedBody && pendingMedia
          ? `@${replyHandle}`
          : cleanedBody;

    const newComment: CommentItem = {
      id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      author: {
        name: currentUser?.name || translate(currentLang, 'meLabel'),
        username: currentUser?.username || 'user',
        avatar: sanitizeAvatar(currentUser?.avatar || GUEST_AVATAR, currentUser?.provider),
      },
      text: finalCommentText,
      ...(replyTo ? { replyToId: replyTo.id, replyToUsername: replyHandle } : {}),
      ...(pendingMedia ? { mediaUrl: pendingMedia.url, mediaType: pendingMedia.type } : {}),
      timestamp: translate(currentLang, 'justNow'),
      likes: 0,
    };

    onAddComment(item.id, newComment);
    setCommentText('');
    setPendingMedia(null);
    setReplyTo(null);
  };

  const toggleCommentLike = (commentId: string) => {
    if (isGuestUser) {
      onRequireAuth?.();
      return;
    }
    sound.playLikeSound();
    const { map } = storage.toggleCommentLike(commentId);
    setLikedComments(map);
  };

  const handleHideAndReportComment = (comment: CommentItem) => {
    sound.playSFX('laser');
    const updatedHidden = safetyControls.hideComment(comment.id);
    setHiddenCommentIds(updatedHidden);
    safetyControls.recordReport({
      targetType: 'comment',
      targetId: comment.id,
      reason: translateVars(currentLang, 'cmtReportReason', { username: comment.author.username }),
    });
    setSafetyNotice(
      translateVars(currentLang, 'cmtReportedHiddenNotice', { username: comment.author.username })
    );
    setTimeout(() => setSafetyNotice(''), 3500);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none overflow-hidden"
      onClick={onClose}
    >
      <div
        className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-900 border-0 rounded-none flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Grab Handle */}
        <div className="w-10 h-1 bg-white/20 rounded-full mx-auto my-2.5 shrink-0" />

        {/* Header */}
        <div className="px-5 pb-3 flex items-center justify-between border-b border-white/10 shrink-0 gap-2">
          <div className="text-sm font-bold text-white flex items-center gap-2">
            <span>{translate(currentLang, 'commentsTitle')}</span>
            <span className="text-xs text-slate-400 font-normal tabular-nums">
              ({visibleComments.length})
            </span>
          </div>
          <div className="flex items-center gap-2">
            <label className="relative flex items-center">
              <span className="sr-only">{translate(currentLang, 'cmtSortLabel')}</span>
              <ArrowUpDown className="w-3 h-3 text-orange-300 pointer-events-none absolute left-2.5" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'newest' | 'most_liked')}
                aria-label={translate(currentLang, 'cmtSortLabel')}
                className="pl-7 pr-6 py-1 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-semibold text-white cursor-pointer focus:outline-none focus:border-orange-400 appearance-none transition-colors"
              >
                <option value="newest" className="bg-neutral-900 text-white">
                  {translate(currentLang, 'cmtSortNewest')}
                </option>
                <option value="most_liked" className="bg-neutral-900 text-white">
                  {translate(currentLang, 'cmtSortMostLiked')}
                </option>
              </select>
              <ChevronDown className="w-3 h-3 text-slate-300 pointer-events-none absolute right-2" />
            </label>
            {(hiddenCommentIds.length > 0 || blockedUsers.length > 0) && (
              <button
                type="button"
                onClick={() => setShowSafetyRecovery((v) => !v)}
                className="px-2.5 py-1 rounded-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-[11px] font-semibold text-amber-200 flex items-center gap-1 cursor-pointer transition-colors"
                title={translate(currentLang, 'cmtHiddenRecoverTitle')}
              >
                <RotateCcw className="w-3 h-3" />
                <span>
                  {translateVars(currentLang, 'cmtHiddenCountLabel', {
                    n: hiddenCommentIds.length + blockedUsers.length,
                  })}
                </span>
              </button>
            )}
            <button
              onClick={onClose}
              aria-label={translate(currentLang, 'close')}
              className="w-7 h-7 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Undoable Hidden Comments & Blocked Users Recovery Panel */}
        {showSafetyRecovery && (hiddenCommentIds.length > 0 || blockedUsers.length > 0) && (
          <div className="mx-4 mt-3 p-3 rounded-2xl bg-neutral-800/90 border border-amber-400/30 text-xs space-y-2 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-amber-200 flex items-center gap-1.5">
                <EyeOff className="w-3.5 h-3.5" />
                <span>{translate(currentLang, 'cmtHiddenPanelTitle')}</span>
              </span>
              {hiddenCommentIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    safetyControls.clearHiddenComments();
                    setHiddenCommentIds([]);
                    setSafetyNotice(translate(currentLang, 'cmtAllUnhiddenNotice'));
                  }}
                  className="px-2 py-0.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 font-semibold text-[11px] cursor-pointer"
                >
                  {translateVars(currentLang, 'cmtShowAllCountBtn', { n: hiddenCommentIds.length })}
                </button>
              )}
            </div>

            {hiddenCommentIds.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {hiddenCommentIds.map((hid) => {
                  const found = allPublicComments.find((c) => c.id === hid);
                  return (
                    <button
                      key={hid}
                      type="button"
                      onClick={() => setHiddenCommentIds(safetyControls.unhideComment(hid))}
                      className="px-2 py-1 rounded-lg bg-white/10 hover:bg-emerald-500/25 text-slate-200 hover:text-white text-[10px] flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-2.5 h-2.5 text-emerald-300" />
                      <span>
                        {found
                          ? translateVars(currentLang, 'cmtUnhideUserBtn', { username: found.author.username })
                          : translate(currentLang, 'cmtUnhideCommentBtn')}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {blockedUsers.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1 border-t border-white/10">
                {blockedUsers.map((uname) => (
                  <button
                    key={uname}
                    type="button"
                    onClick={() => setBlockedUsers(safetyControls.unblockUser(uname))}
                    className="px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-emerald-500/25 border border-rose-400/30 text-rose-200 hover:text-emerald-200 text-[10px] flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    <span>{translateVars(currentLang, 'cmtUnblockUserBtn', { username: uname })}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Security & Safety Feedback */}
        {safetyError && (
          <div className="mx-4 mt-3 p-2.5 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2 shrink-0">
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
            <span className="flex-1 text-left leading-snug">{safetyError}</span>
          </div>
        )}
        {safetyNotice && (
          <div className="mx-4 mt-3 p-2.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-200 text-xs flex items-center gap-2 shrink-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="flex-1 text-left leading-snug">{safetyNotice}</span>
          </div>
        )}

        {/* Comment list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar smooth-scroll-panel">
          {sortedVisibleComments.length === 0 ? (
            <div className="text-center py-10 text-xs text-slate-400">
              {translate(currentLang, 'noCommentsYet')}
            </div>
          ) : (
            sortedVisibleComments.map((comment) => {
              const isLiked = likedComments[comment.id];
              const isOwn =
                currentUser?.username &&
                comment.author?.username &&
                currentUser.username.toLowerCase() === comment.author.username.toLowerCase();

              const replyMatch = !comment.replyToUsername && comment.text?.match(/^@([a-zA-Z0-9_.-]{2,32})\s+/);
              const displayReplyTarget = comment.replyToUsername || (replyMatch ? replyMatch[1] : undefined);
              const displayCommentText = (() => {
                if (!comment.text) return '';
                if (!displayReplyTarget) return comment.text;
                const escapedTarget = displayReplyTarget.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                const stripped = comment.text
                  .replace(new RegExp(`^@${escapedTarget}(?:\\s+|$)`, 'i'), '')
                  .trim();
                return stripped || (comment.mediaUrl ? '' : comment.text);
              })();
              const openCommentAuthor = () => {
                if (!onOpenCreatorProfile || !comment.author?.username) return;
                onClose();
                onOpenCreatorProfile({
                  name: comment.author.name,
                  username: comment.author.username,
                  avatar: comment.author.avatar,
                });
              };

              return (
                <div key={comment.id} className="flex gap-3 text-left group">
                  <button
                    type="button"
                    onClick={openCommentAuthor}
                    className="shrink-0 cursor-pointer self-start"
                    aria-label={comment.author.name}
                  >
                    <img
                      src={sanitizeAvatar(comment.author.avatar)}
                      alt={comment.author.name}
                      className="w-8 h-8 rounded-full object-cover bg-neutral-950 border border-white/10 hover:border-orange-400/50 transition-colors"
                    />
                  </button>
                  <div className="flex-1 text-xs min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={openCommentAuthor}
                        className="font-semibold text-white hover:text-orange-300 transition-colors cursor-pointer"
                      >
                        {comment.author.name}
                      </button>
                      <button
                        type="button"
                        onClick={openCommentAuthor}
                        className="text-[10px] font-mono text-slate-400 hover:text-orange-300 transition-colors cursor-pointer"
                      >
                        @{comment.author.username}
                      </button>
                      <span className="text-[10px] text-slate-500">
                        {comment.timestamp}
                      </span>
                    </div>

                    {displayReplyTarget && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!onOpenCreatorProfile) return;
                          onClose();
                          onOpenCreatorProfile({
                            name: displayReplyTarget,
                            username: displayReplyTarget,
                            avatar: '',
                          });
                        }}
                        className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-cyan-300 hover:text-cyan-200 hover:underline font-semibold cursor-pointer"
                      >
                        <CornerDownRight className="w-3 h-3 shrink-0" />
                        <span>@{displayReplyTarget}</span>
                      </button>
                    )}

                    {displayCommentText && (
                      <TranslatedCommentText
                        text={displayCommentText}
                        currentLang={currentLang}
                        onClickMention={
                          onOpenCreatorProfile
                            ? (handle) => {
                                onClose();
                                onOpenCreatorProfile({ name: handle, username: handle, avatar: '' });
                              }
                            : undefined
                        }
                      />
                    )}

                    {comment.mediaUrl && (
                      <div className="mt-2 relative inline-block max-w-[230px] rounded-2xl overflow-hidden border border-white/15 bg-black shadow-md">
                        <img
                          src={comment.mediaUrl}
                          alt={
                            comment.mediaType === 'gif'
                              ? translate(currentLang, 'cmtGifAlt')
                              : translate(currentLang, 'cmtPhotoAlt')
                          }
                          onClick={() => setExpandedMediaUrl(comment.mediaUrl || null)}
                          className="max-h-48 w-auto max-w-full object-cover cursor-zoom-in block"
                        />
                        {comment.mediaType === 'gif' && (
                          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/80 border border-fuchsia-400/50 text-[9px] font-mono font-bold text-fuchsia-300">
                            GIF
                          </span>
                        )}
                      </div>
                    )}

                    {item.allowComments !== false && comment.author?.username && (
                      <div className="mt-1 flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            if (isGuestUser) {
                              onRequireAuth?.();
                              return;
                            }
                            sound.playSFX('laser');
                            setReplyTo({ id: comment.id, username: comment.author.username });
                            setTimeout(() => commentInputRef.current?.focus(), 40);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-orange-300 transition-colors cursor-pointer"
                        >
                          <Reply className="w-3 h-3" />
                          <span>{translate(currentLang, 'cmtReplyBtn')}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => toggleCommentLike(comment.id)}
                      className="flex flex-col items-center justify-center text-slate-400 hover:text-orange-400 transition-colors cursor-pointer"
                    >
                      <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-orange-500 text-orange-500' : ''}`} />
                      <span className="text-[10px] tabular-nums mt-0.5">
                        {(Number(comment.likes) || 0) + (isLiked ? 1 : 0)}
                      </span>
                    </button>

                    {!isOwn && (
                      <button
                        type="button"
                        onClick={() => handleHideAndReportComment(comment)}
                        title={translate(currentLang, 'cmtReportHideTitle')}
                        className="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <Flag className="w-3 h-3" />
                      </button>
                    )}

                    {(isOwn || isOwner) && onDeleteComment && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (confirmDeleteCommentId !== comment.id) {
                            setConfirmDeleteCommentId(comment.id);
                            return;
                          }
                          setConfirmDeleteCommentId(null);
                          setRemoteComments((prev) => prev.filter((c) => c.id !== comment.id));
                          await onDeleteComment(item.id, comment.id);
                          setSafetyNotice(translate(currentLang, 'cmtDeletedNotice'));
                        }}
                        title={
                          isOwner && !isOwn
                            ? translate(currentLang, 'cmtDeleteModTitle')
                            : translate(currentLang, 'cmtDeleteOwnTitle')
                        }
                        className={`px-1.5 py-0.5 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                          confirmDeleteCommentId === comment.id
                            ? 'bg-rose-600 text-white'
                            : 'text-slate-400 hover:text-rose-400 hover:bg-rose-500/10'
                        }`}
                      >
                        <Trash2 className="w-3 h-3" />
                        {confirmDeleteCommentId === comment.id && <span>{translate(currentLang, 'cmtConfirmBtn')}</span>}
                      </button>
                    )}

                    {isOwner && !isOwn && onBanUser && comment.author?.username && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (confirmBanCommentId !== comment.id) {
                            setConfirmBanCommentId(comment.id);
                            return;
                          }
                          setConfirmBanCommentId(null);
                          await onBanUser(
                            comment.author.username,
                            undefined,
                            translate(currentLang, 'cmtBanModReason')
                          );
                          setSafetyNotice(
                            translateVars(currentLang, 'cmtAccountBannedNotice', {
                              username: comment.author.username,
                            })
                          );
                        }}
                        title={translateVars(currentLang, 'cmtBanAccountModTitle', {
                          username: comment.author.username,
                        })}
                        className={`px-1.5 py-0.5 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                          confirmBanCommentId === comment.id
                            ? 'bg-amber-600 text-black'
                            : 'text-slate-400 hover:text-amber-300 hover:bg-amber-500/15'
                        }`}
                      >
                        <ShieldBan className="w-3 h-3" />
                        {confirmBanCommentId === comment.id && <span>{translate(currentLang, 'cmtBanBtn')}</span>}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Lightbox zoom for clicked comment Image / GIF */}
        {expandedMediaUrl && (
          <div
            onClick={() => setExpandedMediaUrl(null)}
            className="fixed inset-0 z-[70] bg-black/90 flex items-center justify-center p-4 cursor-zoom-out"
          >
            <img
              src={expandedMediaUrl}
              alt={translate(currentLang, 'cmtPreviewAlt')}
              className="max-w-full max-h-[85vh] rounded-2xl object-contain border border-white/20 shadow-2xl"
            />
          </div>
        )}

        {/* Comment Input, Disabled Notice, or Read-Only Guest CTA */}
        {item.allowComments === false ? (
          <div className="p-3.5 bg-neutral-950 border-t border-rose-500/25 flex items-center justify-center gap-2 text-xs text-rose-200 font-semibold shrink-0">
            <Lock className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <span>{translate(currentLang, 'commentsDisabledNotice')}</span>
          </div>
        ) : isGuestUser ? (
          <div className="p-3.5 bg-neutral-950 border-t border-orange-500/20 flex items-center justify-between gap-3 shrink-0">
            <span className="text-[11px] text-slate-300">
              {translate(currentLang, 'cmtGuestReadOnly')}
            </span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onRequireAuth?.();
              }}
              className="px-4 py-2 rounded-full bg-gradient-to-r from-orange-500 to-amber-500 text-black text-xs font-extrabold flex items-center gap-1.5 shadow-md shadow-orange-500/20 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{translate(currentLang, 'cmtSignInToComment')}</span>
            </button>
          </div>
        ) : (
          <div className="bg-neutral-950 border-t border-white/10 shrink-0">
            {/* Pending Image / GIF Preview */}
            {pendingMedia && (
              <div className="px-3 pt-2.5 pb-1 flex items-center gap-3">
                <div className="relative rounded-xl overflow-hidden border border-orange-500/40 bg-black">
                  <img
                    src={pendingMedia.url}
                    alt={translate(currentLang, 'cmtMediaPreviewAlt')}
                    className="h-16 w-auto max-w-[140px] object-cover block"
                  />
                  <span className="absolute bottom-1 left-1 px-1.5 py-0.2 rounded bg-black/80 text-[9px] font-mono font-bold text-orange-300 uppercase">
                    {pendingMedia.type === 'gif' ? 'GIF' : translate(currentLang, 'cmtPhotoBadge')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingMedia(null)}
                  className="px-2.5 py-1 rounded-xl bg-white/10 hover:bg-rose-500/20 text-xs text-slate-200 hover:text-rose-200 flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>{translate(currentLang, 'pptRemoveBtn')}</span>
                </button>
              </div>
            )}

            {/* Active Reply Target Indicator */}
            {replyTo && (
              <div className="px-3.5 pt-2 pb-1 flex items-center justify-between gap-2 text-[11px] text-cyan-200 bg-cyan-500/10 border-b border-cyan-500/20">
                <span className="flex items-center gap-1.5 truncate font-semibold">
                  <CornerDownRight className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                  <span className="truncate">
                    {translateVars(currentLang, 'cmtReplyingToLabel', { username: replyTo.username })}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setReplyTo(null)}
                  aria-label={translate(currentLang, 'cmtCancelReplyAria')}
                  className="p-1 rounded-full hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Live @mention autocomplete picker */}
            {mentionMatches.length > 0 && (
              <div className="px-3 pt-2 pb-1 flex flex-wrap items-center gap-1.5 bg-neutral-900/95 border-b border-white/10">
                {mentionMatches.map((u) => (
                  <button
                    key={u.username}
                    type="button"
                    onClick={() => {
                      sound.playSFX('laser');
                      setCommentText((prev) =>
                        prev.replace(/(^|\s)@[a-zA-Z0-9_.-]{0,24}$/, `$1@${u.username} `)
                      );
                      setMentionMatches([]);
                      commentInputRef.current?.focus();
                    }}
                    className="px-2 py-1 rounded-xl bg-white/10 hover:bg-orange-500/25 border border-white/10 hover:border-orange-400/40 flex items-center gap-1.5 text-[11px] text-white cursor-pointer transition-colors"
                  >
                    <img
                      src={u.avatar || GUEST_AVATAR}
                      alt={u.username}
                      className="w-4 h-4 rounded-full object-cover"
                    />
                    <span className="font-bold text-orange-300">@{u.username}</span>
                  </button>
                ))}
              </div>
            )}

            <form onSubmit={handleSend} className="p-3 flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={isUploadingMedia}
                onClick={() => fileInputRef.current?.click()}
                title={translate(currentLang, 'cmtAttachMediaTitle')}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-orange-500/20 border border-white/10 hover:border-orange-400/50 text-orange-300 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                {isUploadingMedia ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ImageIcon className="w-4 h-4" />
                )}
              </button>

              <input
                ref={commentInputRef}
                type="text"
                value={commentText}
                onChange={(e) => {
                  setCommentText(e.target.value);
                  if (safetyError) setSafetyError('');
                }}
                placeholder={translate(currentLang, 'cmtInputPlaceholder')}
                className="flex-1 bg-white/10 border border-white/10 rounded-full px-4 py-2 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-orange-400"
              />
              <button
                type="submit"
                disabled={(!commentText.trim() && !pendingMedia) || isUploadingMedia}
                className="w-9 h-9 rounded-full bg-orange-500 disabled:opacity-40 text-black flex items-center justify-center font-bold hover:bg-orange-400 transition-colors cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
