/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  Bell,
  Check,
  UserPlus,
  Users,
  ShieldCheck,
  Heart,
  Mail,
  Copy,
  Trash2,
  CheckCheck,
  Video,
  MessageCircle,
  AtSign,
  Radio,
  Repeat2,
  ExternalLink,
} from 'lucide-react';
import { AppNotification, isValidRealNotification, notificationService } from '../utils/notifications';
import { friendsService } from '../utils/friendsStorage';
import { sound } from '../utils/audioEngine';
import { SupportedLang, translate } from '../utils/i18n';
import { AutoTranslatedText } from './AutoTranslatedText';
import { fetchNotificationsFromFirestore } from '../firebase';
import { storage } from '../utils/storage';
import { authFetch } from '../utils/authFetch';
import { subscribeBrowserToWebPush } from '../utils/webPushClient';
import { MediaItem } from '../types/feed';

interface NotificationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenChatWithFriend?: (friendUsername: string) => void;
  onOpenPost?: (postId: string) => void;
  onOpenCreatorProfile?: (author: MediaItem['author']) => void;
  currentLang?: SupportedLang;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  isOpen,
  onClose,
  onOpenChatWithFriend,
  onOpenPost,
  onOpenCreatorProfile,
  currentLang = 'fr',
}) => {
  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    notificationService.getNotifications()
  );
  const [activeFilter, setActiveFilter] = useState<'all' | 'social' | 'friends' | 'codes'>('all');
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [pushPerm, setPushPerm] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  useEffect(() => {
    const syncFromAccount = () => {
      setNotifications(notificationService.getNotifications());
    };
    window.addEventListener('multiscroll_account_updated', syncFromAccount);
    window.addEventListener('multiscroll_notification_added', syncFromAccount);
    return () => {
      window.removeEventListener('multiscroll_account_updated', syncFromAccount);
      window.removeEventListener('multiscroll_notification_added', syncFromAccount);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setNotifications(notificationService.getNotifications());

    const acc = storage.getUserAccount();
    if (acc?.isLoggedIn && acc.provider !== 'guest' && acc.username) {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        void subscribeBrowserToWebPush().catch(() => {});
      }
      authFetch(`/api/notifications?username=${encodeURIComponent(acc.username)}`, {
        cache: 'no-store',
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!active || !Array.isArray(data?.notifications)) return;
          const merged = notificationService.syncFromServer(data.notifications);
          if (active) setNotifications(merged);
        })
        .catch(() => {});
    }

    if (acc?.firebaseUid && acc.provider !== 'guest') {
      fetchNotificationsFromFirestore(acc.firebaseUid).then((cloudList) => {
        if (!active || cloudList.length === 0) return;
        const local = notificationService.getNotifications();
        const existingIds = new Set(local.map((n) => n.id));
        const dismissedAllBefore = notificationService.getDismissedAllBeforeMs();
        const resolvedFriendHandles = new Set(
          friendsService
            .getFriends()
            .filter((f) => f.status !== 'pending_incoming')
            .map((f) => f.username.trim().toLowerCase().replace(/^@+/, ''))
        );
        const missing = cloudList.filter((c) => {
          if (!isValidRealNotification(c)) return false;
          if (existingIds.has(c.id) || notificationService.isDismissed(c.id)) return false;
          if (dismissedAllBefore > 0) {
            const tsMs = Date.parse(String(c.timestamp || ''));
            if (Number.isFinite(tsMs) && tsMs <= dismissedAllBefore) return false;
          }
          if (c.type === 'friend_request' && c.friendUsername) {
            const h = c.friendUsername.trim().toLowerCase().replace(/^@+/, '');
            if (resolvedFriendHandles.has(h)) return false;
          }
          return true;
        });
        if (missing.length > 0) {
          setNotifications([...missing, ...local]);
        }
      });
    }

    const handleUpdate = () => {
      if (active) setNotifications(notificationService.getNotifications());
    };

    window.addEventListener('multiscroll_notification_added', handleUpdate);
    window.addEventListener('multiscroll_friends_updated', handleUpdate);

    return () => {
      window.removeEventListener('multiscroll_notification_added', handleUpdate);
      window.removeEventListener('multiscroll_friends_updated', handleUpdate);
    };
  }, [isOpen]);

  const handleEnableBrowserPush = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const result = await Notification.requestPermission();
      setPushPerm(result);
      if (result === 'granted') {
        sound.playSFX('coin');
        await subscribeBrowserToWebPush().catch(() => {});
        try {
          new Notification('MultiScroll', {
            body: translate(currentLang, 'notifPushActivatedBody'),
            icon: '/logo.png',
          });
        } catch {
          // ignore if Notification constructor restricted on mobile PWA
        }
      }
    } catch {
      // ignore denied prompt
    }
  };

  if (!isOpen) return null;

  const handleMarkAllRead = () => {
    sound.playSFX('laser');
    notificationService.markAllAsRead();
    setNotifications(notificationService.getNotifications());
    const acc = storage.getUserAccount();
    if (acc?.isLoggedIn && acc.provider !== 'guest' && acc.username) {
      authFetch('/api/notifications/read', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: acc.username }),
      }).catch(() => {});
    }
  };

  const handleClearAll = () => {
    sound.playSFX('laser');
    notificationService.clearAll();
    setNotifications([]);
    const acc = storage.getUserAccount();
    if (acc?.isLoggedIn && acc.provider !== 'guest' && acc.username) {
      authFetch(`/api/notifications?username=${encodeURIComponent(acc.username)}`, {
        method: 'DELETE',
      }).catch(() => {});
    }
  };

  const handleAcceptFriend = (notif: AppNotification) => {
    sound.playSFX('levelup');
    const acc = storage.getUserAccount();
    if (notif.friendUsername) {
      friendsService.acceptFriendRequest(notif.friendUsername, {
        name: notif.friendName,
      });
      if (acc?.isLoggedIn && acc.provider !== 'guest' && acc.username) {
        authFetch('/api/friends/respond', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: acc.username,
            targetUsername: notif.friendUsername,
            action: 'accept',
          }),
        }).catch(() => {});
      }
    }
    notificationService.removeNotification(notif.id);
    setNotifications(notificationService.getNotifications());
  };

  const handleRejectFriend = (notif: AppNotification) => {
    sound.playSFX('laser');
    const acc = storage.getUserAccount();
    if (notif.friendUsername) {
      friendsService.rejectFriendRequest(notif.friendUsername);
      if (acc?.isLoggedIn && acc.provider !== 'guest' && acc.username) {
        authFetch('/api/friends/respond', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: acc.username,
            targetUsername: notif.friendUsername,
            action: 'reject',
          }),
        }).catch(() => {});
      }
    }
    notificationService.removeNotification(notif.id);
    setNotifications(notificationService.getNotifications());
  };

  const handleCopyCode = (code: string, id: string) => {
    sound.playSFX('coin');
    navigator.clipboard?.writeText(code);
    setCopiedCodeId(id);
    setTimeout(() => setCopiedCodeId(null), 2500);
  };

  const filteredList = notifications.filter((n) => {
    if (activeFilter === 'social') {
      return (
        n.type === 'like' ||
        n.type === 'comment' ||
        n.type === 'mention' ||
        n.type === 'follower' ||
        n.type === 'repost' ||
        n.type === 'new_video' ||
        n.type === 'live_started'
      );
    }
    if (activeFilter === 'friends') return n.type === 'friend_request' || n.type === 'friend_accepted';
    if (activeFilter === 'codes') return n.type === 'email_code';
    return true;
  });

  return (
    <div 
      className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none animate-fadeIn overflow-hidden"
      onClick={onClose}
    >
      <div
        className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-950 border-0 rounded-none p-5 sm:p-8 text-left flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-orange-500 to-amber-500 flex items-center justify-center text-black shadow-lg shadow-orange-500/20">
              <Bell className="w-4 h-4" />
            </span>
            <div>
              <h3 className="font-bold text-white text-base">{translate(currentLang, 'notificationsTitle')}</h3>
              <p className="text-[11px] text-slate-400">
                {translate(currentLang, 'notifFriendReq')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {typeof Notification !== 'undefined' && pushPerm !== 'granted' && pushPerm !== 'denied' && (
              <button
                type="button"
                onClick={handleEnableBrowserPush}
                className="px-2.5 py-1 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 border border-orange-400/35 text-orange-200 text-[11px] font-bold cursor-pointer"
              >
                {translate(currentLang, 'notifEnableAlertsBtn')}
              </button>
            )}
            <button
              onClick={handleMarkAllRead}
              title={translate(currentLang, 'notifMarkAllRead')}
              className="px-2.5 py-1 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5 text-orange-400" />
              <span className="hidden sm:inline">{translate(currentLang, 'notifMarkAllRead')}</span>
            </button>

            <button
              onClick={onClose}
              aria-label={translate(currentLang, 'close')}
              className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filters Tabs */}
        <div className="flex items-center gap-1.5 pt-3 pb-2 shrink-0 overflow-x-auto no-scrollbar">
          <button
            onClick={() => setActiveFilter('all')}
            className={`px-3 py-1 rounded-xl text-xs font-semibold transition-all cursor-pointer shrink-0 ${
              activeFilter === 'all'
                ? 'bg-orange-500 text-black font-bold shadow-md shadow-orange-500/20'
                : 'bg-white/5 text-slate-400 hover:text-white'
            }`}
          >
            {translate(currentLang, 'notificationsTitle')} ({notifications.length})
          </button>
          <button
            onClick={() => setActiveFilter('social')}
            className={`px-3 py-1 rounded-xl text-xs font-semibold transition-all cursor-pointer shrink-0 ${
              activeFilter === 'social'
                ? 'bg-orange-500 text-black font-bold shadow-md shadow-orange-500/20'
                : 'bg-white/5 text-slate-400 hover:text-white'
            }`}
          >
            {translate(currentLang, 'notifSocialTab')}
          </button>
          <button
            onClick={() => setActiveFilter('friends')}
            className={`px-3 py-1 rounded-xl text-xs font-semibold transition-all cursor-pointer shrink-0 ${
              activeFilter === 'friends'
                ? 'bg-orange-500 text-black font-bold shadow-md shadow-orange-500/20'
                : 'bg-white/5 text-slate-400 hover:text-white'
            }`}
          >
            {translate(currentLang, 'navFriends')} 👥
          </button>
          <button
            onClick={() => setActiveFilter('codes')}
            className={`px-3 py-1 rounded-xl text-xs font-semibold transition-all cursor-pointer shrink-0 ${
              activeFilter === 'codes'
                ? 'bg-orange-500 text-black font-bold shadow-md shadow-orange-500/20'
                : 'bg-white/5 text-slate-400 hover:text-white'
            }`}
          >
            {translate(currentLang, 'notifCodesTab')}
          </button>
        </div>

        {/* Notifications List */}
        <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 mt-1 no-scrollbar">
          {filteredList.length === 0 ? (
            <div className="text-center py-14 text-xs text-slate-400 flex flex-col items-center gap-2">
              <Bell className="w-7 h-7 text-slate-600" />
              <span>{translate(currentLang, 'notifEmpty')}</span>
            </div>
          ) : (
            filteredList.map((notif) => (
              <div
                key={notif.id}
                className={`p-3.5 rounded-2xl border transition-all ${
                  notif.read
                    ? 'bg-white/5 border-white/5 text-slate-300'
                    : 'bg-gradient-to-r from-orange-950/35 via-neutral-900 to-black border-orange-500/30 shadow-md'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <span className="w-8 h-8 rounded-xl bg-white/10 shrink-0 flex items-center justify-center mt-0.5">
                      {notif.type === 'friend_request' || notif.type === 'friend_accepted' ? (
                        <Users className="w-4 h-4 text-orange-400" />
                      ) : notif.type === 'email_code' ? (
                        <Mail className="w-4 h-4 text-amber-400" />
                      ) : notif.type === 'follower' ? (
                        <UserPlus className="w-4 h-4 text-emerald-400" />
                      ) : notif.type === 'like' ? (
                        <Heart className="w-4 h-4 text-rose-400" />
                      ) : notif.type === 'comment' ? (
                        <MessageCircle className="w-4 h-4 text-sky-400" />
                      ) : notif.type === 'mention' ? (
                        <AtSign className="w-4 h-4 text-amber-400" />
                      ) : notif.type === 'live_started' ? (
                        <Radio className="w-4 h-4 text-rose-500 animate-pulse" />
                      ) : notif.type === 'repost' ? (
                        <Repeat2 className="w-4 h-4 text-emerald-400" />
                      ) : notif.type === 'new_video' ? (
                        <Video className="w-4 h-4 text-cyan-400" />
                      ) : (
                        <ShieldCheck className="w-4 h-4 text-purple-400" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-bold text-white truncate">
                          <AutoTranslatedText text={notif.title} targetLang={currentLang} />
                        </h4>
                        <span className="text-[10px] text-slate-500 shrink-0">{notif.timestamp}</span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                        <AutoTranslatedText text={notif.message} targetLang={currentLang} />
                      </p>

                      {/* EMAIL CODE BOX WITH ONE-CLICK COPY */}
                      {notif.code && (
                        <div className="mt-2.5 p-2 rounded-xl bg-black/60 border border-amber-500/40 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] text-amber-300 font-mono uppercase">{translate(currentLang, 'notifVerifyCodePrefix')}</span>
                            <span className="text-base font-extrabold tracking-widest text-white font-mono">
                              {notif.code}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyCode(notif.code!, notif.id)}
                            className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer"
                          >
                            {copiedCodeId === notif.id ? (
                              <>
                                <Check className="w-3 h-3 text-black" />
                                <span>{translate(currentLang, 'copiedText')}</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3 text-black" />
                                <span>{translate(currentLang, 'copyLinkBtn')}</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}

                      {/* FRIEND REQUEST ACCEPT / REJECT BUTTONS */}
                      {notif.type === 'friend_request' && notif.actionRequired && (
                        <div className="mt-3 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleAcceptFriend(notif)}
                            className="px-3.5 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-black text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer shadow-md shadow-orange-500/20"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{translate(currentLang, 'notifAccept')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRejectFriend(notif)}
                            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 text-xs font-semibold transition-all cursor-pointer"
                          >
                            {translate(currentLang, 'notifDecline')}
                          </button>
                        </div>
                      )}

                      {/* FRIEND ACCEPTED - QUICK CHAT BUTTON */}
                      {notif.type === 'friend_accepted' && onOpenChatWithFriend && notif.friendUsername && (
                        <div className="mt-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              onOpenChatWithFriend(notif.friendUsername!);
                              onClose();
                            }}
                            className="px-3 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-orange-300 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <span>{translate(currentLang, 'notifChatBtn')} →</span>
                          </button>
                        </div>
                      )}

                      {/* FOLLOWED CREATOR NEW VIDEO / LIVE / COMMENT / MENTION / LIKE / REPOST - QUICK OPEN */}
                      {notif.postId &&
                        onOpenPost &&
                        (notif.type === 'new_video' ||
                          notif.type === 'live_started' ||
                          notif.type === 'comment' ||
                          notif.type === 'mention' ||
                          notif.type === 'like' ||
                          notif.type === 'repost') && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                sound.playSFX('coin');
                                notificationService.markAsRead(notif.id);
                                const acc = storage.getUserAccount();
                                if (acc?.isLoggedIn && acc.provider !== 'guest' && acc.username) {
                                  authFetch('/api/notifications/read', {
                                    method: 'PATCH',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ username: acc.username, id: notif.id }),
                                  }).catch(() => {});
                                }
                                onOpenPost(notif.postId!);
                                onClose();
                              }}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer border ${
                                notif.type === 'live_started'
                                  ? 'bg-rose-500/20 hover:bg-rose-500/30 border-rose-400/40 text-rose-200'
                                  : 'bg-cyan-500/20 hover:bg-cyan-500/30 border-cyan-400/35 text-cyan-200'
                              }`}
                            >
                              {notif.type === 'live_started' ? (
                                <Radio className="w-3.5 h-3.5" />
                              ) : notif.type === 'new_video' ? (
                                <Video className="w-3.5 h-3.5" />
                              ) : (
                                <ExternalLink className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {notif.type === 'live_started'
                                  ? translate(currentLang, 'notifJoinLiveBtn')
                                  : notif.type === 'new_video'
                                  ? translate(currentLang, 'notifWatchVideoBtn')
                                  : translate(currentLang, 'notifOpenPostBtn')}
                              </span>
                            </button>
                          </div>
                        )}

                      {/* FOLLOWER OR SOCIAL PROFILE QUICK OPEN */}
                      {notif.friendUsername &&
                        onOpenCreatorProfile &&
                        (notif.type === 'follower' || !notif.postId) &&
                        notif.type !== 'friend_request' &&
                        notif.type !== 'email_code' && (
                          <div className="mt-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                sound.playSFX('coin');
                                notificationService.markAsRead(notif.id);
                                onOpenCreatorProfile({
                                  name: notif.friendName || notif.friendUsername!,
                                  username: notif.friendUsername!,
                                  avatar: notif.friendAvatar || '',
                                  followersCount: 0,
                                });
                                onClose();
                              }}
                              className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>{translate(currentLang, 'notifViewProfileBtn')}</span>
                            </button>
                          </div>
                        )}
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      sound.playSFX('laser');
                      notificationService.removeNotification(notif.id);
                      setNotifications(notificationService.getNotifications());
                      const acc = storage.getUserAccount();
                      if (acc?.isLoggedIn && acc.provider !== 'guest' && acc.username) {
                        authFetch(
                          `/api/notifications/${encodeURIComponent(notif.id)}?username=${encodeURIComponent(acc.username)}`,
                          { method: 'DELETE' }
                        ).catch(() => {});
                      }
                    }}
                    title={translate(currentLang, 'notifRemoveTitle')}
                    className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        {notifications.length > 0 && (
          <div className="pt-3 border-t border-white/10 flex items-center justify-between shrink-0">
            <button
              onClick={handleClearAll}
              className="text-xs text-slate-400 hover:text-rose-400 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{translate(currentLang, 'delete')}</span>
            </button>

            <button
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              {translate(currentLang, 'close')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
