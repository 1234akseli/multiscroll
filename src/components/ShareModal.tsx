import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { X, Copy, Check, MessageSquare, Send, Share2, Gift, Repeat2, QrCode, Download, Mail, ExternalLink, Loader2 } from 'lucide-react';
import { MediaItem } from '../types/feed';
import { sound } from '../utils/audioEngine';
import { SupportedLang, translate, translateVars } from '../utils/i18n';
import { MediaThumbnail } from './MediaThumbnail';
import { authFetch } from '../utils/authFetch';
import { storage } from '../utils/storage';

interface ShareModalProps {
  item: MediaItem | null;
  isOpen: boolean;
  onClose: () => void;
  currentLang?: SupportedLang;
  referralCode?: string;
  onShareCounted?: (postId: string, channel: string) => void;
  isReposted?: boolean;
  onToggleRepost?: (item: MediaItem) => void;
}

const MAX_PRELOAD_CLIP_BYTES = 16 * 1024 * 1024;

function inferShareFileDetails(item: MediaItem): { filename: string; mime: string } | null {
  const url = String(item.mediaUrl || '').trim();
  if (!url) return null;
  const stem =
    (item.title || `multiscroll-${item.id}`)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 32) || `clip_${item.id}`;
  const lower = url.toLowerCase();
  if (item.type === 'gif' || /\.gif(\?.*)?$/.test(lower)) {
    return { filename: `${stem}.gif`, mime: 'image/gif' };
  }
  if (item.type === 'photo' || /\.(png|jpe?g|webp|avif)(\?.*)?$/.test(lower)) {
    const ext = lower.includes('.png')
      ? 'png'
      : lower.includes('.webp')
        ? 'webp'
        : 'jpg';
    const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
    return { filename: `${stem}.${ext}`, mime };
  }
  if (item.type === 'video' || item.category === 'films' || /\.(mp4|webm|mov|m4v)(\?.*)?$/.test(lower)) {
    const isWebm = /\.webm(\?.*)?$/.test(lower);
    return {
      filename: `${stem}.${isWebm ? 'webm' : 'mp4'}`,
      mime: isWebm ? 'video/webm' : 'video/mp4',
    };
  }
  if (item.type === 'audio_track' || /\.(mp3|wav|m4a|ogg)(\?.*)?$/.test(lower)) {
    return { filename: `${stem}.mp3`, mime: 'audio/mpeg' };
  }
  return null;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  item,
  isOpen,
  onClose,
  currentLang = 'fr',
  referralCode = '',
  onShareCounted,
  isReposted = false,
  onToggleRepost,
}) => {
  const [copied, setCopied] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);
  const [showQrPanel, setShowQrPanel] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [preloadedClipFile, setPreloadedClipFile] = useState<File | null>(null);
  const [isNativeSharing, setIsNativeSharing] = useState(false);
  const [nativeShareNotice, setNativeShareNotice] = useState<string | null>(null);

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const baseOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const shareUrl = item
    ? referralCode
      ? `${baseOrigin}/?post=${encodeURIComponent(item.id)}&ref=${encodeURIComponent(referralCode)}`
      : `${baseOrigin}/?post=${encodeURIComponent(item.id)}`
    : '';
  const inviteOnlyUrl = referralCode
    ? `${baseOrigin}/?ref=${encodeURIComponent(referralCode)}`
    : baseOrigin;

  useEffect(() => {
    if (!isOpen) {
      setShowQrPanel(false);
      setQrDataUrl('');
      setPreloadedClipFile(null);
      setIsNativeSharing(false);
      setNativeShareNotice(null);
    }
  }, [isOpen, item?.id]);

  // Pre-buffer clip File in background when browser supports Web Share file sharing (keeps user gesture synchronous on click)
  useEffect(() => {
    if (!isOpen || !item || !canNativeShare || typeof navigator.canShare !== 'function') {
      setPreloadedClipFile(null);
      return;
    }
    const details = inferShareFileDetails(item);
    const rawUrl = String(item.mediaUrl || '').trim();
    if (!details || !rawUrl) {
      setPreloadedClipFile(null);
      return;
    }

    const fetchUrl =
      /^https?:\/\//i.test(rawUrl) &&
      typeof window !== 'undefined' &&
      !rawUrl.startsWith(window.location.origin) &&
      !rawUrl.includes('/api/media-proxy')
        ? `/api/media-proxy?url=${encodeURIComponent(rawUrl)}`
        : rawUrl;

    const controller = new AbortController();
    let cancelled = false;

    fetch(fetchUrl, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok || cancelled) return;
        const lenHeader = Number(res.headers.get('content-length') || '0');
        if (lenHeader > MAX_PRELOAD_CLIP_BYTES) return;
        const blob = await res.blob();
        if (cancelled || !blob.size || blob.size > MAX_PRELOAD_CLIP_BYTES) return;
        const mime = blob.type && blob.type !== 'application/octet-stream' ? blob.type : details.mime;
        const file = new File([blob], details.filename, { type: mime });
        if (!cancelled && navigator.canShare?.({ files: [file] })) {
          setPreloadedClipFile(file);
        }
      })
      .catch(() => {
        // Silent fallback to URL + text sharing
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [isOpen, item?.id, item?.mediaUrl, item?.type, item?.category, canNativeShare]);

  useEffect(() => {
    if (!isOpen || !showQrPanel || !shareUrl) return;
    let cancelled = false;
    QRCode.toDataURL(shareUrl, {
      width: 260,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#09090b',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, showQrPanel, shareUrl]);

  if (!isOpen || !item) return null;

  const recordShare = (channel: string) => {
    onShareCounted?.(item.id, channel);
  };

  const handleCopy = () => {
    sound.playSFX('coin');
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    recordShare('copy');
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleNativeWebShare = async () => {
    if (!canNativeShare) {
      handleCopy();
      setNativeShareNotice(
        currentLang === 'fr'
          ? 'Partage système indisponible sur ce navigateur : lien copié.'
          : 'System share unavailable in this browser: link copied.'
      );
      setTimeout(() => setNativeShareNotice(null), 2600);
      return;
    }

    const shareTitle = item.title?.trim() || 'MultiScroll';
    const authorTag = item.author?.username ? `@${item.author.username}` : 'MultiScroll';
    const captionBody = item.caption?.trim() || shareTitle;
    const shareText = `${captionBody} · ${authorTag}`;

    const linkPayload: ShareData = {
      title: shareTitle,
      text: shareText,
      url: shareUrl,
    };

    let payloadToSend: ShareData = linkPayload;
    if (preloadedClipFile && typeof navigator.canShare === 'function') {
      const fileAndUrlPayload: ShareData = {
        title: shareTitle,
        text: shareText,
        url: shareUrl,
        files: [preloadedClipFile],
      };
      const fileOnlyPayload: ShareData = {
        title: shareTitle,
        text: `${shareText}\n${shareUrl}`,
        files: [preloadedClipFile],
      };
      if (navigator.canShare(fileAndUrlPayload)) {
        payloadToSend = fileAndUrlPayload;
      } else if (navigator.canShare(fileOnlyPayload)) {
        payloadToSend = fileOnlyPayload;
      }
    }

    setIsNativeSharing(true);
    setNativeShareNotice(null);
    sound.playSFX('coin');

    try {
      await navigator.share(payloadToSend);
      recordShare('native');
      setNativeShareNotice(
        currentLang === 'fr' ? 'Clip partagé !' : 'Clip shared!'
      );
      setTimeout(() => setNativeShareNotice(null), 2400);
    } catch (err) {
      const errName = (err as DOMException | undefined)?.name || '';
      if (errName === 'AbortError') {
        // User dismissed the native share sheet
        return;
      }
      if (payloadToSend.files) {
        try {
          await navigator.share(linkPayload);
          recordShare('native');
          setNativeShareNotice(
            currentLang === 'fr' ? 'Lien du clip partagé !' : 'Clip link shared!'
          );
          setTimeout(() => setNativeShareNotice(null), 2400);
          return;
        } catch (retryErr) {
          if ((retryErr as DOMException | undefined)?.name === 'AbortError') {
            return;
          }
        }
      }
      handleCopy();
      setNativeShareNotice(
        currentLang === 'fr'
          ? 'Partage direct bloqué ici : lien copié dans le presse-papiers.'
          : 'Direct share blocked here: link copied to clipboard.'
      );
      setTimeout(() => setNativeShareNotice(null), 2600);
    } finally {
      setIsNativeSharing(false);
    }
  };

  const handleToggleQr = () => {
    sound.playSFX('coin');
    setShowQrPanel((prev) => {
      const next = !prev;
      if (next) recordShare('qr');
      return next;
    });
  };

  const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(item.title + ' - ' + shareUrl)}`;
  const telegramUrl = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(item.title)}`;

  return (
    <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none overflow-hidden" onClick={onClose}>
      <div
        className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-900 border-0 rounded-none p-5 sm:p-8 flex flex-col overflow-y-auto text-left"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <h3 className="font-bold text-white text-sm">{translate(currentLang, 'shareTitle')}</h3>
          <button
            onClick={onClose}
            aria-label={translate(currentLang, 'close')}
            className="w-7 h-7 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Media Preview Card (real start-frame thumbnail, never logo fallback for videos) */}
        <div className="mt-4 p-3 bg-white/5 rounded-2xl flex items-center gap-3">
          <div className="w-12 h-16 rounded-lg overflow-hidden bg-black border border-white/10 shrink-0">
            <MediaThumbnail
              item={item}
              alt={item.title}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex-1 min-w-0 text-xs">
            <h4 className="font-semibold text-white truncate">{item.title}</h4>
            <p className="text-slate-400 truncate">@{item.author.username}</p>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-[10px] text-cyan-400">MultiScroll</span>
              <span className="text-[10px] font-bold text-orange-300 tabular-nums">
                · {translateVars(currentLang, 'sharesCountLabel', { n: Math.max(0, Number(item.sharesCount) || 0) })}
              </span>
            </div>
          </div>
        </div>

        {/* Repost to Profile CTA */}
        {onToggleRepost && (
          <button
            type="button"
            onClick={() => {
              sound.playSFX('coin');
              onToggleRepost(item);
            }}
            className={`mt-4 w-full p-3 rounded-2xl border flex items-center justify-between gap-3 text-left transition-all cursor-pointer active:scale-[0.99] ${
              isReposted
                ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/20'
                : 'bg-gradient-to-r from-orange-500/15 to-amber-500/10 border-orange-400/40 text-white hover:border-orange-400'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isReposted ? 'bg-emerald-500 text-black' : 'bg-orange-500 text-black'
                }`}
              >
                <Repeat2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-extrabold truncate">
                  {isReposted
                    ? translate(currentLang, 'repostedBtnLabel')
                    : translate(currentLang, 'repostBtnLabel')}
                </div>
                <div className="text-[10px] text-slate-300/90 truncate">
                  {translate(currentLang, 'repostShareHint')}
                </div>
              </div>
            </div>
            {isReposted && <Check className="w-4 h-4 text-emerald-300 shrink-0" />}
          </button>
        )}

        {/* Primary Native Web Share CTA (opens device share sheet for installed apps) */}
        <button
          type="button"
          disabled={isNativeSharing}
          onClick={() => {
            void handleNativeWebShare();
          }}
          className="mt-3 w-full p-3 rounded-2xl bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-600 hover:brightness-110 disabled:opacity-60 text-white flex items-center justify-between gap-3 text-left shadow-lg shadow-indigo-500/20 transition-all cursor-pointer active:scale-[0.99]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Share2 className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold truncate">
                {translate(currentLang, 'shareNativeBtn')}
              </div>
              <div className="text-[10px] text-white/85 truncate">
                {canNativeShare
                  ? preloadedClipFile
                    ? currentLang === 'fr'
                      ? 'Fichier clip prêt pour vos applications installées'
                      : 'Clip file ready for your installed apps'
                    : currentLang === 'fr'
                      ? 'WhatsApp, Messages, Instagram, AirDrop…'
                      : 'WhatsApp, Messages, Instagram, AirDrop…'
                  : currentLang === 'fr'
                    ? 'Copier le lien (partage natif indisponible)'
                    : 'Copy link (native share unavailable)'}
              </div>
            </div>
          </div>
          <span className="px-2 py-1 rounded-lg bg-black/25 text-[10px] font-bold uppercase tracking-wide shrink-0">
            {canNativeShare ? 'Share' : translate(currentLang, 'copyLinkBtn')}
          </span>
        </button>

        {nativeShareNotice && (
          <div className="mt-2.5 p-2 bg-indigo-500/20 border border-indigo-400/40 rounded-xl flex items-center justify-center gap-1.5 text-[11px] text-indigo-200 font-semibold text-center">
            <Check className="w-3.5 h-3.5 shrink-0 text-emerald-300" />
            <span>{nativeShareNotice}</span>
          </div>
        )}

        {/* Share buttons grid (including Partager via QR code) */}
        <div className="mt-4 grid grid-cols-5 gap-2 text-center">
          <button
            onClick={handleCopy}
            className="flex flex-col items-center gap-1.5 group min-h-[44px] cursor-pointer"
          >
            <div className="w-11 h-11 rounded-2xl bg-slate-700 text-white flex items-center justify-center shadow-md group-hover:scale-105 active:scale-95 transition-transform">
              <Copy className="w-4.5 h-4.5" />
            </div>
            <span className="text-[10px] font-medium text-slate-300 truncate max-w-full">
              {translate(currentLang, 'copyLinkBtn')}
            </span>
          </button>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              sound.playSFX('coin');
              recordShare('whatsapp');
            }}
            className="flex flex-col items-center gap-1.5 group min-h-[44px] no-underline"
          >
            <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md group-hover:scale-105 active:scale-95 transition-transform">
              <MessageSquare className="w-4.5 h-4.5" />
            </div>
            <span className="text-[10px] font-medium text-slate-300 truncate max-w-full">
              WhatsApp
            </span>
          </a>

          <a
            href={telegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              sound.playSFX('coin');
              recordShare('telegram');
            }}
            className="flex flex-col items-center gap-1.5 group min-h-[44px] no-underline"
          >
            <div className="w-11 h-11 rounded-2xl bg-sky-500 text-white flex items-center justify-center shadow-md group-hover:scale-105 active:scale-95 transition-transform">
              <Send className="w-4.5 h-4.5" />
            </div>
            <span className="text-[10px] font-medium text-slate-300 truncate max-w-full">
              Telegram
            </span>
          </a>

          <button
            type="button"
            onClick={handleToggleQr}
            aria-expanded={showQrPanel}
            aria-label={translate(currentLang, 'shareQrModalTitle')}
            className="flex flex-col items-center gap-1.5 group min-h-[44px] cursor-pointer"
          >
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-md group-hover:scale-105 active:scale-95 transition-all ${
                showQrPanel
                  ? 'bg-orange-500 text-black ring-2 ring-orange-300'
                  : 'bg-zinc-800 border border-white/15 text-orange-300'
              }`}
            >
              <QrCode className="w-4.5 h-4.5" />
            </div>
            <span className={`text-[10px] font-medium truncate max-w-full ${showQrPanel ? 'text-orange-300 font-bold' : 'text-slate-300'}`}>
              {translate(currentLang, 'shareQrCodeBtn')}
            </span>
          </button>

          <button
            type="button"
            disabled={isNativeSharing}
            onClick={() => {
              void handleNativeWebShare();
            }}
            className="flex flex-col items-center gap-1.5 group min-h-[44px] cursor-pointer disabled:opacity-60"
          >
            <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-md group-hover:scale-105 active:scale-95 transition-transform">
              <Share2 className="w-4.5 h-4.5" />
            </div>
            <span className="text-[10px] font-medium text-slate-300 truncate max-w-full">
              {translate(currentLang, 'shareNativeBtn')}
            </span>
          </button>
        </div>

        {/* Scannable QR Code Share Panel */}
        {showQrPanel && (
          <div className="mt-4 p-3.5 rounded-2xl bg-neutral-950 border border-orange-500/35 flex flex-col items-center text-center gap-2.5">
            <div className="w-full flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
                <QrCode className="w-3.5 h-3.5 text-orange-400" />
                <span>{translate(currentLang, 'shareQrModalTitle')}</span>
              </span>
              <button
                type="button"
                onClick={() => setShowQrPanel(false)}
                className="text-[10px] font-semibold text-slate-400 hover:text-white cursor-pointer"
              >
                {translate(currentLang, 'shareQrHideBtn')}
              </button>
            </div>

            {qrDataUrl && (
              <div className="p-2.5 rounded-2xl bg-white shadow-inner">
                <img
                  src={qrDataUrl}
                  alt={translate(currentLang, 'shareQrModalTitle')}
                  className="w-40 h-40 block"
                />
              </div>
            )}

            <p className="text-[11px] text-slate-300 leading-snug max-w-[240px]">
              {translate(currentLang, 'shareQrScanHint')}
            </p>

            <div className="w-full flex items-center gap-2">
              {qrDataUrl && (
                <a
                  href={qrDataUrl}
                  download={`multiscroll-qr-${item.id}.png`}
                  onClick={() => sound.playSFX('coin')}
                  className="flex-1 py-2 px-3 rounded-xl bg-orange-500 hover:bg-orange-400 text-black text-xs font-extrabold flex items-center justify-center gap-1.5 no-underline transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{translate(currentLang, 'shareQrDownloadBtn')}</span>
                </a>
              )}
              <button
                type="button"
                onClick={handleCopy}
                className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{translate(currentLang, 'copyLinkBtn')}</span>
              </button>
            </div>
          </div>
        )}

        {/* Copy Link Input Bar */}
        <div className="mt-4 flex items-center gap-2 bg-neutral-950 border border-white/10 rounded-xl p-1.5">
          <input
            type="text"
            readOnly
            value={shareUrl}
            className="flex-1 bg-transparent text-slate-400 text-xs px-2 truncate focus:outline-none"
          />
          <button
            onClick={handleCopy}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400">{translate(currentLang, 'copiedText')}</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>{translate(currentLang, 'copyLinkBtn')}</span>
              </>
            )}
          </button>
        </div>

        {referralCode && (
          <div className="mt-4 p-3 rounded-2xl bg-emerald-500/10 border border-emerald-400/30 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Gift className="w-4 h-4 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <span className="text-[11px] font-bold text-emerald-200 block truncate">
                  {translate(currentLang, 'referralIncludedTitle')}
                </span>
                <span className="text-[10px] font-mono text-emerald-300/80 truncate block">
                  {translateVars(currentLang, 'codeColonLabel', { code: referralCode })}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(inviteOnlyUrl).catch(() => {});
                sound.playSFX('coin');
                recordShare('referral');
                setCopiedRef(true);
                setTimeout(() => setCopiedRef(false), 2000);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-[10px] font-extrabold shrink-0 cursor-pointer"
            >
              {copiedRef ? translate(currentLang, 'copiedExclBtn') : translate(currentLang, 'friendLinkBtn')}
            </button>
          </div>
        )}

        <EmailInviteBox item={item} currentLang={currentLang} onSent={() => recordShare('email_invite')} />

        {copied && (
          <div className="mt-3 p-2 bg-emerald-500/20 border border-emerald-500/40 rounded-xl flex items-center justify-center gap-1.5 text-xs text-emerald-300 font-medium animate-pulse">
            <Check className="w-4 h-4" />
            <span>{translate(currentLang, 'linkCopied')}</span>
          </div>
        )}
      </div>
    </div>
  );
};

const EmailInviteBox: React.FC<{
  item: MediaItem;
  currentLang: SupportedLang;
  onSent: () => void;
}> = ({ item, currentLang, onSent }) => {
  const [open, setOpen] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [personalNote, setPersonalNote] = useState('');
  const [sending, setSending] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string; previewUrl?: string | null } | null>(null);

  const acc = storage.getUserAccount();
  const isSignedIn = Boolean(acc?.isLoggedIn && acc.provider !== 'guest');

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    const cleanEmail = recipientEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setStatusMsg({ type: 'err', text: translate(currentLang, 'shareInviteLoginHint').includes('Sign') ? 'Please enter a valid email address.' : 'Veuillez entrer une adresse e-mail valide.' });
      return;
    }
    setSending(true);
    try {
      const res = await authFetch('/api/emails/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientEmail: cleanEmail,
          message: personalNote.trim() || `${item.title || 'Découvre ce post sur MultiScroll !'}`,
          senderUsername: acc.username,
          senderName: acc.name,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusMsg({ type: 'err', text: json?.error || 'Envoi impossible.' });
        return;
      }
      sound.playSFX('levelup');
      onSent();
      setRecipientEmail('');
      setPersonalNote('');
      setStatusMsg({
        type: 'ok',
        text: translateVars(currentLang, 'shareInviteSentToast', { email: cleanEmail }),
        previewUrl: json?.previewUrl || null,
      });
    } catch {
      setStatusMsg({ type: 'err', text: 'Erreur réseau lors de l’envoi.' });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          setStatusMsg(null);
        }}
        className="w-full py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 flex items-center justify-center gap-2 cursor-pointer transition-colors"
      >
        <Mail className="w-3.5 h-3.5 text-orange-400" />
        <span>{translate(currentLang, 'shareInviteByEmailBtn')}</span>
      </button>

      {open && (
        <form onSubmit={handleInviteSubmit} className="mt-2 p-3 rounded-xl bg-neutral-950 border border-orange-500/25 space-y-2 text-left">
          {!isSignedIn ? (
            <p className="text-[11px] text-amber-300">{translate(currentLang, 'shareInviteLoginHint')}</p>
          ) : (
            <>
              <input
                type="email"
                required
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder={translate(currentLang, 'shareInviteEmailPlaceholder')}
                className="w-full px-3 py-1.5 rounded-lg bg-black/60 border border-white/15 focus:border-orange-500 outline-none text-xs text-white"
              />
              <input
                type="text"
                maxLength={160}
                value={personalNote}
                onChange={(e) => setPersonalNote(e.target.value)}
                placeholder={translate(currentLang, 'shareInviteMsgPlaceholder')}
                className="w-full px-3 py-1.5 rounded-lg bg-black/60 border border-white/15 focus:border-orange-500 outline-none text-xs text-white"
              />
              <button
                type="submit"
                disabled={sending}
                className="w-full py-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-black text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                <span>{translate(currentLang, 'shareInviteSendBtn')}</span>
              </button>
            </>
          )}

          {statusMsg && (
            <div className={`p-2 rounded-lg text-[11px] flex items-center justify-between gap-2 flex-wrap ${statusMsg.type === 'ok' ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-500/30' : 'bg-rose-500/15 text-rose-200 border border-rose-500/30'}`}>
              <span>{statusMsg.text}</span>
              {statusMsg.previewUrl && (
                <a
                  href={statusMsg.previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-orange-300 underline"
                >
                  <span>{translate(currentLang, 'openEmailPreviewBtn')}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}
        </form>
      )}
    </div>
  );
};
