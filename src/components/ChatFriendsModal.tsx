/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Send,
  Users,
  UserPlus,
  Copy,
  Check,
  MessageSquare,
  Sparkles,
  Video,
  Clock,
  CheckCircle2,
  ChevronLeft,
  Search,
  Lock,
  Loader2,
  AlertCircle,
  ShieldAlert,
  Flag,
  Ban,
} from 'lucide-react';
import { sound } from '../utils/audioEngine';
import { FriendUser, friendsService } from '../utils/friendsStorage';
import { GroupVideoCallModal } from './GroupVideoCallModal';
import { UserAccount, getActiveAccountScopeKey, getScopedStorageKey } from '../utils/storage';
import { sanitizeAvatar } from '../utils/avatars';
import { SupportedLang, translate, translateVars } from '../utils/i18n';
import { AutoTranslatedText } from './AutoTranslatedText';
import {
  AccountGender,
  checkClientRateLimit,
  moderateContent,
  normalizeGender,
  normalizeHandleInput,
  safetyControls,
  sanitizeInappropriateWords,
} from '../utils/accountValidation';
import {
  searchPublicProfilesByHandle,
  buildCanonicalChatId,
  subscribeChatMessagesFirestore,
  sendChatMessageFirestore,
  submitSafetyReportToFirestore,
} from '../firebase';
import { realtimeClient } from '../utils/realtimeClient';
import { authFetch } from '../utils/authFetch';

interface ChatMessage {
  id: string;
  sender: 'me' | 'friend';
  text: string;
  time: string;
  createdAtMs?: number;
}

const CHAT_MESSAGES_BASE_KEY = 'multiscroll_chat_messages_v2';

function loadScopedChatMessages(): Record<string, ChatMessage[]> {
  try {
    if (getActiveAccountScopeKey() === 'guest') return {};
    // Remove legacy unscoped cache so other accounts' DMs never leak on shared device
    localStorage.removeItem('multiscroll_chat_messages');
    const saved = localStorage.getItem(getScopedStorageKey(CHAT_MESSAGES_BASE_KEY));
    if (!saved) return {};
    const parsed = JSON.parse(saved);
    if (!parsed || typeof parsed !== 'object') return {};
    delete parsed.f_lucas;
    delete parsed.f_sarah;
    delete parsed.thomas_gamer;
    return parsed;
  } catch {
    return {};
  }
}

interface DiscoveredUser {
  uid?: string;
  name: string;
  username: string;
  avatar: string;
  bio?: string;
  gender?: AccountGender;
  handleLocked?: boolean;
}

interface ChatFriendsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserAccount;
  initialSelectedFriendUsername?: string;
  currentLang?: SupportedLang;
  onOpenAuth?: () => void;
}

export const ChatFriendsModal: React.FC<ChatFriendsModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  initialSelectedFriendUsername,
  currentLang = 'fr',
  onOpenAuth,
}) => {
  const [friends, setFriends] = useState<FriendUser[]>(() => friendsService.getFriends());
  const [activeFriendId, setActiveFriendId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<DiscoveredUser[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [hasSearched, setHasSearched] = useState<boolean>(false);
  const [copiedHandle, setCopiedHandle] = useState<boolean>(false);

  const [inputMessage, setInputMessage] = useState<string>('');
  const [statusNotice, setStatusNotice] = useState<string>('');
  const [searchModerationError, setSearchModerationError] = useState<string | null>(null);
  const [chatModerationError, setChatModerationError] = useState<string | null>(null);
  const [blockedUsers, setBlockedUsers] = useState<string[]>(() => safetyControls.getBlockedUsernames());
  const [isVideoCallActive, setIsVideoCallActive] = useState<boolean>(false);
  const [peerTyping, setPeerTyping] = useState<boolean>(false);
  const [presenceTick, setPresenceTick] = useState<number>(0);
  const [discoveredUids, setDiscoveredUids] = useState<Record<string, string>>({});
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [chatMessages, setChatMessages] = useState<Record<string, ChatMessage[]>>(() =>
    loadScopedChatMessages()
  );

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const accountScopeKey = getActiveAccountScopeKey(currentUser);

  const isAccountSetupComplete = Boolean(
    currentUser.isLoggedIn &&
      currentUser.provider !== 'guest' &&
      currentUser.handleLocked &&
      normalizeGender(currentUser.gender)
  );
  const getLocalizedGenderMeta = (gender?: AccountGender | null) => {
    const g = normalizeGender(gender);
    const suffix = g === 'male' ? 'male' : g === 'female' ? 'female' : 'unspec';
    return {
      shortBadge: translate(currentLang, `genderBadge_${suffix}`),
      friendRole: translate(currentLang, `genderFriend_${suffix}`),
      connectedLabel: translate(currentLang, `genderConnected_${suffix}`),
    };
  };
  const ownGenderMeta = getLocalizedGenderMeta(currentUser.gender);

  // Reset modal conversation state & reload scoped caches whenever the active account changes
  useEffect(() => {
    setFriends(friendsService.getFriends());
    setChatMessages(loadScopedChatMessages());
    setActiveFriendId(null);
    setSearchQuery('');
    setSearchResults([]);
    setHasSearched(false);
    setPeerTyping(false);
    setStatusNotice('');
    setChatModerationError(null);
  }, [accountScopeKey, currentUser.firebaseUid, currentUser.username]);

  // Sync friends locally & from server registry when opened and on live friends:update WS events
  useEffect(() => {
    if (!isOpen) return;
    setFriends(friendsService.getFriends());

    const syncServerFriends = async () => {
      if (!currentUser.isLoggedIn || currentUser.provider === 'guest' || !currentUser.username) return;
      try {
        const res = await authFetch(
          `/api/friends?username=${encodeURIComponent(currentUser.username)}`,
          { cache: 'no-store' }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data?.friends)) {
          const merged = friendsService.mergeFromServer(data.friends);
          setFriends(merged);
        }
      } catch {
        // tolerate offline cache
      }
    };
    syncServerFriends();

    const handleUpdate = () => {
      setFriends(friendsService.getFriends());
    };
    const offWsFriends = realtimeClient.on('friends:update', () => {
      syncServerFriends();
    });

    window.addEventListener('multiscroll_friends_updated', handleUpdate);
    return () => {
      offWsFriends();
      window.removeEventListener('multiscroll_friends_updated', handleUpdate);
    };
  }, [isOpen, currentUser.isLoggedIn, currentUser.provider, currentUser.username, accountScopeKey]);

  // Debounced real user search by unique @handle (server registry + Firestore public_profiles)
  useEffect(() => {
    if (!isOpen) return;
    const rawTrimmed = searchQuery.trim();
    if (rawTrimmed) {
      const searchMod = moderateContent(rawTrimmed, 'search');
      if (!searchMod.allowed) {
        setSearchModerationError(
          searchMod.reason || translate(currentLang, 'chatErrSearchMod')
        );
        setSearchResults([]);
        setHasSearched(false);
        setIsSearching(false);
        return;
      }
    }
    setSearchModerationError(null);

    const cleanQ = normalizeHandleInput(searchQuery);

    if (!cleanQ) {
      setSearchResults([]);
      setHasSearched(false);
      setIsSearching(false);
      return;
    }

    let cancelled = false;
    setIsSearching(true);

    const timer = setTimeout(async () => {
      try {
        const myHandle = normalizeHandleInput(currentUser.username || '');
        const myUid = currentUser.firebaseUid || currentUser.id || '';

        const [serverUsers, firestoreUsers] = await Promise.all([
          fetch(
            `/api/users/search?q=${encodeURIComponent(cleanQ)}&excludeUid=${encodeURIComponent(
              myUid
            )}&excludeUsername=${encodeURIComponent(myHandle)}`
          )
            .then((r) => (r.ok ? r.json() : { users: [] }))
            .then((d) => (Array.isArray(d?.users) ? d.users : []))
            .catch(() => []),
          searchPublicProfilesByHandle(cleanQ).catch(() => []),
        ]);

        if (cancelled) return;

        const byHandle = new Map<string, DiscoveredUser>();
        for (const u of [...firestoreUsers, ...serverUsers]) {
          if (!u || !u.username) continue;
          const handleKey = u.username.toLowerCase();
          if (myHandle && handleKey === myHandle) continue;
          const prev = byHandle.get(handleKey);
          byHandle.set(handleKey, {
            uid: u.uid || prev?.uid,
            name: u.name || prev?.name || u.username,
            username: u.username,
            avatar: sanitizeAvatar(u.avatar || prev?.avatar),
            bio: u.bio ?? prev?.bio ?? '',
            gender: normalizeGender(u.gender) || prev?.gender || 'unspecified',
            handleLocked: Boolean(u.handleLocked ?? prev?.handleLocked ?? true),
          });
        }

        setSearchResults(Array.from(byHandle.values()));
        setDiscoveredUids((prev) => {
          const next = { ...prev };
          byHandle.forEach((u, k) => {
            if (u.uid) next[k] = u.uid;
          });
          return next;
        });
        setHasSearched(true);
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    }, 260);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, isOpen, currentUser.username, currentUser.firebaseUid, currentUser.id]);

  // Subscribe to real-time WS presence updates
  useEffect(() => {
    if (!isOpen) return;
    realtimeClient.connect();
    const unsubSnap = realtimeClient.on('presence:snapshot', () => setPresenceTick((t) => t + 1));
    const unsubUpd = realtimeClient.on('presence:update', () => setPresenceTick((t) => t + 1));
    return () => {
      unsubSnap();
      unsubUpd();
    };
  }, [isOpen]);

  // Join canonical DM room via WS, hydrate REST + Firestore history, and listen for typing/messages
  useEffect(() => {
    const activeTarget = friends.find((f) => f.id === activeFriendId && f.status === 'accepted');
    if (!isOpen || !activeTarget || !currentUser.username) return;

    const myHandle = normalizeHandleInput(currentUser.username);
    const peerHandle = normalizeHandleInput(activeTarget.username);
    const roomId = `dm:${buildCanonicalChatId(myHandle, peerHandle)}`;

    setPeerTyping(false);
    realtimeClient.joinRoom(roomId);

    const mergeMessages = (incoming: ChatMessage[]) => {
      if (!incoming.length) return;
      setChatMessages((prev) => {
        const existing = prev[peerHandle] || [];
        const byKey = new Map<string, ChatMessage>();
        for (const m of [...existing, ...incoming]) {
          byKey.set(m.id, m);
        }
        const sorted = Array.from(byKey.values()).sort(
          (a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0)
        );
        return {
          ...prev,
          [peerHandle]: sorted,
        };
      });
    };

    // Hydrate from REST /api/chats/:roomId
    authFetch(`/api/chats/${encodeURIComponent(roomId)}?username=${encodeURIComponent(myHandle)}`, {
      cache: 'no-store',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.messages)) {
          const mapped: ChatMessage[] = data.messages.map((m: any) => {
            const ts = m.createdAt ? Date.parse(m.createdAt) : 0;
            return {
              id: String(m.id),
              sender:
                normalizeHandleInput(String(m.senderUsername || '')) === myHandle ? 'me' : 'friend',
              text: String(m.text || ''),
              time: m.createdAt
                ? new Date(m.createdAt).toLocaleTimeString(currentLang, { hour: '2-digit', minute: '2-digit' })
                : '',
              createdAtMs: Number.isFinite(ts) && ts > 0 ? ts : 0,
            };
          });
          mergeMessages(mapped);
        }
      })
      .catch(() => {});

    // Optional Firestore listener if both UIDs are resolved
    const peerUid = discoveredUids[peerHandle] || (activeTarget as any).uid || '';
    const unsubFirestore =
      currentUser.firebaseUid && peerUid
        ? subscribeChatMessagesFirestore(
            buildCanonicalChatId(currentUser.firebaseUid, peerUid),
            [currentUser.firebaseUid, peerUid],
            [myHandle, peerHandle],
            (fsMsgs) => {
              const mapped: ChatMessage[] = fsMsgs.map((m) => {
                const ts = m.createdAt ? Date.parse(m.createdAt) : 0;
                return {
                  id: m.id,
                  sender: m.senderUid === currentUser.firebaseUid ? 'me' : 'friend',
                  text: m.text,
                  time: m.createdAt
                    ? new Date(m.createdAt).toLocaleTimeString(currentLang, { hour: '2-digit', minute: '2-digit' })
                    : '',
                  createdAtMs: Number.isFinite(ts) && ts > 0 ? ts : 0,
                };
              });
              mergeMessages(mapped);
            }
          )
        : () => {};

    const unsubMsg = realtimeClient.on('dm:message', (payload) => {
      if (payload?.roomId !== roomId && payload?.room !== roomId) return;
      const m = payload?.message;
      if (!m || !m.text) return;
      const isMe = normalizeHandleInput(String(m.senderUsername || '')) === myHandle;
      const ts = m.createdAt ? Date.parse(m.createdAt) : Date.now();
      mergeMessages([
        {
          id: String(m.id || `ws_${Date.now()}`),
          sender: isMe ? 'me' : 'friend',
          text: String(m.text),
          time: m.createdAt
            ? new Date(m.createdAt).toLocaleTimeString(currentLang, { hour: '2-digit', minute: '2-digit' })
            : new Date().toLocaleTimeString(currentLang, { hour: '2-digit', minute: '2-digit' }),
          createdAtMs: Number.isFinite(ts) && ts > 0 ? ts : Date.now(),
        },
      ]);
      if (!isMe) setPeerTyping(false);
    });

    const unsubTyping = realtimeClient.on('dm:typing', (payload) => {
      if (payload?.room && payload.room !== roomId) return;
      if (normalizeHandleInput(String(payload?.username || '')) === peerHandle) {
        setPeerTyping(Boolean(payload?.isTyping));
      }
    });

    const unsubMod = realtimeClient.on('moderation:blocked', (payload) => {
      if (payload?.reason) {
        setChatModerationError(String(payload.reason));
      }
    });

    return () => {
      realtimeClient.leaveRoom(roomId);
      unsubFirestore();
      unsubMsg();
      unsubTyping();
      unsubMod();
    };
  }, [isOpen, activeFriendId, currentUser.username, currentUser.firebaseUid, discoveredUids, friends]);

  // Handle initial friend selection if opened from profile or notification
  useEffect(() => {
    if (!isOpen || !initialSelectedFriendUsername) return;
    const targetNorm = normalizeHandleInput(initialSelectedFriendUsername);
    const found = friends.find(
      (f) => normalizeHandleInput(f.username) === targetNorm
    );
    if (found) {
      setActiveFriendId(found.id);
    }
  }, [isOpen, initialSelectedFriendUsername, friends]);

  // Persist scoped messages per active account
  useEffect(() => {
    if (accountScopeKey === 'guest') return;
    try {
      localStorage.setItem(
        getScopedStorageKey(CHAT_MESSAGES_BASE_KEY, accountScopeKey),
        JSON.stringify(chatMessages)
      );
    } catch {
      // ignore storage errors
    }
  }, [chatMessages, accountScopeKey]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, activeFriendId, peerTyping]);

  if (!isOpen) return null;

  const acceptedFriends = friends.filter((f) => f.status === 'accepted');
  const pendingIncoming = friends.filter((f) => f.status === 'pending_incoming');
  const pendingOutgoing = friends.filter((f) => f.status === 'pending_outgoing');

  const handleCopyOwnHandle = () => {
    if (!currentUser.username) return;
    navigator.clipboard?.writeText(`@${currentUser.username}`).catch(() => {});
    setCopiedHandle(true);
    sound.playSFX('coin');
    setTimeout(() => setCopiedHandle(false), 2000);
  };

  const handleRequestUser = async (target: DiscoveredUser) => {
    if (!isAccountSetupComplete) {
      setStatusNotice(translate(currentLang, 'chatNeedSetupNotice'));
      return;
    }
    sound.playSFX('levelup');
    try {
      const res = friendsService.sendFriendRequest(
        target.username,
        target.name,
        target.avatar,
        target.gender,
        target.bio
      );

      // Persist friend edge on server for cross-account sync
      try {
        const srvRes = await authFetch('/api/friends/request', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fromUsername: currentUser.username,
            toUsername: target.username,
          }),
        });
        const srvData = await srvRes.json().catch(() => null);
        if (srvRes.ok && srvData?.status === 'accepted') {
          friendsService.acceptFriendRequest(res.friend.id);
        }
      } catch {
        // local state already updated
      }

      setStatusNotice(res.message);
      setFriends(friendsService.getFriends());
      setTimeout(() => setStatusNotice(''), 4000);
    } catch (err: any) {
      setStatusNotice(err.message || translate(currentLang, 'chatErrSendReq'));
    }
  };

  const handleAccept = async (friendId: string, username: string) => {
    sound.playSFX('levelup');
    const res = friendsService.acceptFriendRequest(friendId);
    setFriends(friendsService.getFriends());
    setActiveFriendId(res.friend.id);
    const targetMeta = getLocalizedGenderMeta(res.friend.gender);
    setStatusNotice(
      translateVars(currentLang, 'chatReqAcceptedToast', {
        name: res.friend.name,
        username: res.friend.username,
        role: targetMeta.friendRole.toLowerCase(),
      })
    );
    setTimeout(() => setStatusNotice(''), 3500);

    if (currentUser.username) {
      authFetch('/api/friends/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: currentUser.username,
          targetUsername: username,
          action: 'accept',
        }),
      }).catch(() => {});
    }
  };

  const handleReject = async (friendId: string, username: string) => {
    sound.playSFX('laser');
    friendsService.rejectFriendRequest(friendId);
    setFriends(friendsService.getFriends());
    if (activeFriendId === friendId) setActiveFriendId(null);

    if (currentUser.username) {
      authFetch('/api/friends/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: currentUser.username,
          targetUsername: username,
          action: 'reject',
        }),
      }).catch(() => {});
    }
  };

  const handleSendMessage = () => {
    if (!activeFriendId || !inputMessage.trim()) return;
    const targetFriend = friends.find((f) => f.id === activeFriendId);
    if (targetFriend && blockedUsers.includes(targetFriend.username.toLowerCase())) {
      sound.playSFX('laser');
      setChatModerationError(
        translateVars(currentLang, 'chatBlockedWriteErr', { username: targetFriend.username })
      );
      return;
    }

    const msgText = inputMessage.trim();
    const sanCheck = sanitizeInappropriateWords(msgText);
    if (sanCheck.blockedDangerous) {
      sound.playSFX('laser');
      setChatModerationError(
        sanCheck.reason || translate(currentLang, 'chatErrSafeBlocked')
      );
      return;
    }
    const cleanMsgText = sanCheck.sanitized.trim();

    const rateCheck = checkClientRateLimit(`chat_${activeFriendId}`, 800);
    if (!rateCheck.allowed) {
      setChatModerationError(translateVars(currentLang, 'chatRateLimitErr', { s: rateCheck.waitSeconds }));
      return;
    }

    setChatModerationError(
      sanCheck.hadChanges
        ? translate(currentLang, 'chatAiFilteredNotice')
        : null
    );
    sound.playSFX('laser');
    const msgId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nowMs = Date.now();
    const peerHandle = targetFriend ? normalizeHandleInput(targetFriend.username) : activeFriendId;
    const newMsg: ChatMessage = {
      id: msgId,
      sender: 'me',
      text: cleanMsgText,
      time: new Date(nowMs).toLocaleTimeString(currentLang, { hour: '2-digit', minute: '2-digit' }),
      createdAtMs: nowMs,
    };

    setChatMessages((prev) => ({
      ...prev,
      [peerHandle]: [...(prev[peerHandle] || []), newMsg],
    }));
    setInputMessage('');

    if (targetFriend && currentUser.username) {
      const myHandle = normalizeHandleInput(currentUser.username);
      const roomId = `dm:${buildCanonicalChatId(myHandle, peerHandle)}`;
      realtimeClient.sendSignal('dm:typing', { room: roomId, username: myHandle, isTyping: false });
      realtimeClient.sendSignal('dm:send', {
        id: msgId,
        room: roomId,
        senderUsername: myHandle,
        senderName: currentUser.name,
        text: cleanMsgText,
      });
      authFetch(`/api/chats/${encodeURIComponent(roomId)}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: msgId,
          senderUsername: myHandle,
          senderName: currentUser.name,
          text: cleanMsgText,
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.message?.text && data.message.text !== cleanMsgText) {
            setChatMessages((prev) => ({
              ...prev,
              [peerHandle]: (prev[peerHandle] || []).map((m) =>
                m.id === msgId ? { ...m, text: String(data.message.text) } : m
              ),
            }));
          }
          if (data?.moderationNotice) {
            setChatModerationError(String(data.moderationNotice));
          }
        })
        .catch(() => {});

      const peerUid = discoveredUids[peerHandle] || (targetFriend as any).uid || '';
      if (currentUser.firebaseUid && peerUid) {
        sendChatMessageFirestore(
          buildCanonicalChatId(currentUser.firebaseUid, peerUid),
          [currentUser.firebaseUid, peerUid],
          [myHandle, peerHandle],
          myHandle,
          cleanMsgText
        ).catch(() => {});
      }
    }
  };

  const handleToggleBlockFriend = (username: string) => {
    sound.playSFX('laser');
    const res = safetyControls.toggleBlockUser(username);
    setBlockedUsers(res.list);
    setChatModerationError(null);
    setStatusNotice(
      res.blocked
        ? translateVars(currentLang, 'chatUserBlockedNotice', { username })
        : translateVars(currentLang, 'chatUserUnblockedNotice', { username })
    );
    setTimeout(() => setStatusNotice(''), 3500);
  };

  const handleReportFriend = (username: string) => {
    sound.playSFX('laser');
    const reason = translate(currentLang, 'chatReportDefaultReason');
    safetyControls.recordReport({
      targetType: 'chat_user',
      targetId: username,
      reason,
    });
    fetch('/api/moderation/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reporterUid: currentUser.firebaseUid || currentUser.id,
        reporterUsername: currentUser.username || 'utilisateur',
        targetType: 'chat_user',
        targetId: username,
        reason,
      }),
    }).catch(() => {});
    submitSafetyReportToFirestore({
      reporterUsername: currentUser.username || 'utilisateur',
      targetType: 'chat_user',
      targetId: username,
      reason,
    }).catch(() => {});
    setStatusNotice(translateVars(currentLang, 'chatUserReportedNotice', { username }));
    setTimeout(() => setStatusNotice(''), 3500);
  };

  const activeFriend = friends.find((f) => f.id === activeFriendId);
  const activePeerHandle = activeFriend ? normalizeHandleInput(activeFriend.username) : '';
  const currentMessages = activePeerHandle ? chatMessages[activePeerHandle] || [] : [];
  const isActiveFriendBlocked = activeFriend
    ? blockedUsers.includes(activeFriend.username.toLowerCase())
    : false;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none overflow-hidden animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-900 border-0 rounded-none flex flex-col md:flex-row overflow-hidden text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left Column: Own Identity, Handle Search & Friends List */}
        <div className="w-full md:w-96 border-b md:border-b-0 md:border-r border-white/10 flex flex-col bg-neutral-950/90 shrink-0 overflow-hidden max-h-[55vh] md:max-h-full">
          {/* Header */}
          <div className="p-4 border-b border-white/10 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-cyan-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-cyan-500/25">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">{translate(currentLang, 'friendsTitle')}</h3>
                <p className="text-[10px] text-slate-400">
                  {acceptedFriends.length} {translate(currentLang, 'friendsTabList')}
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-colors cursor-pointer shrink-0"
              title={translate(currentLang, 'close')}
              aria-label={translate(currentLang, 'close')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Own Identity Card (Display Name above, Unique @handle below) */}
          <div className="px-3.5 py-2.5 border-b border-white/10 bg-neutral-900/70 shrink-0">
            {isAccountSetupComplete ? (
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={sanitizeAvatar(currentUser.avatar, currentUser.provider)}
                    alt={currentUser.name}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-full object-cover border border-orange-400/50 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-extrabold text-white truncate">
                        {currentUser.name}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] font-bold text-orange-300 shrink-0">
                        {ownGenderMeta.shortBadge}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-cyan-300 flex items-center gap-1 truncate">
                      <span>@{currentUser.username}</span>
                      <Lock className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyOwnHandle}
                  title={translate(currentLang, 'chatCopyHandleTitle')}
                  className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-[10px] font-bold text-slate-200 flex items-center gap-1 cursor-pointer shrink-0"
                >
                  {copiedHandle ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span>{translate(currentLang, 'copiedShort')}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3 text-cyan-300" />
                      <span>{translate(currentLang, 'chatCopyAtBtn')}</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 text-[11px] text-amber-200">
                <div className="flex items-center gap-1.5 min-w-0">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="truncate">
                    {translate(currentLang, 'chatSetupToBeFound')}
                  </span>
                </div>
                {onOpenAuth && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAuth();
                    }}
                    className="px-2.5 py-1 rounded-lg bg-amber-400 text-black font-extrabold text-[10px] shrink-0 cursor-pointer"
                  >
                    {translate(currentLang, 'chatCreateBtn')}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Search Friends by Unique @handle */}
          <div className="p-3 border-b border-white/10 bg-neutral-900/40 shrink-0">
            <label className="block text-[10px] font-bold text-slate-300 uppercase tracking-wider mb-1.5">
              {translate(currentLang, 'chatSearchHandleLabel')}
            </label>
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={translate(currentLang, 'chatSearchHandlePh')}
                className={`w-full bg-black/60 border rounded-xl pl-8 pr-8 py-2 text-xs text-white placeholder-slate-500 focus:outline-none font-mono ${
                  searchModerationError
                    ? 'border-rose-500/80 focus:border-rose-400'
                    : 'border-white/15 focus:border-cyan-400'
                }`}
              />
              {isSearching ? (
                <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin absolute right-3" />
              ) : searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : null}
            </div>

            {searchModerationError && (
              <div className="mt-2 p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/45 text-rose-200 text-[11px] flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block text-rose-300">
                    {translate(currentLang, 'exploreSafetyBlockedTitle')}
                  </span>
                  <span>{searchModerationError}</span>
                </div>
              </div>
            )}
          </div>

          {/* Status Feedback Notice */}
          {statusNotice && (
            <div className="mx-3 my-2 p-2.5 rounded-xl bg-cyan-500/20 border border-cyan-500/30 text-cyan-300 text-[11px] flex items-center gap-1.5 animate-fadeIn shrink-0">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{statusNotice}</span>
            </div>
          )}

          {/* Scrollable Results, Requests & Friends List */}
          <div
            className="flex-1 min-h-0 overflow-y-auto p-3 space-y-4 overscroll-contain smooth-scroll-panel"
            style={{ scrollbarWidth: 'thin', scrollbarColor: 'rgba(6,182,212,0.4) transparent' }}
          >
            {/* SEARCH RESULTS */}
            {searchQuery.trim().length > 0 && !searchModerationError && (
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold text-cyan-300 uppercase tracking-wider block">
                  {translateVars(currentLang, 'chatResultsFor', { q: normalizeHandleInput(searchQuery) || searchQuery })}
                </span>

                {!isSearching && hasSearched && searchResults.length === 0 ? (
                  <div className="p-3 rounded-2xl bg-white/5 border border-white/10 text-xs text-slate-400 text-center">
                    {translateVars(currentLang, 'chatNoResultsFor', { q: normalizeHandleInput(searchQuery) || searchQuery })}
                  </div>
                ) : (
                  searchResults.map((user) => {
                    const userGenderMeta = getLocalizedGenderMeta(user.gender);
                    const existingRel = friends.find(
                      (f) => f.username.toLowerCase() === user.username.toLowerCase()
                    );
                    return (
                      <div
                        key={user.username}
                        className="p-2.5 rounded-2xl bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={sanitizeAvatar(user.avatar)}
                            alt={user.name}
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-full object-cover border border-white/15 shrink-0"
                          />
                          <div className="min-w-0">
                            {/* Nom d'affichage en haut */}
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-white truncate">
                                {user.name}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-black/50 text-[9px] text-orange-300 font-semibold shrink-0">
                                {userGenderMeta.shortBadge}
                              </span>
                            </div>
                            {/* Pseudo en bas du nom d'affichage */}
                            <div className="text-[11px] font-mono text-cyan-300 truncate">
                              @{user.username}
                            </div>
                          </div>
                        </div>

                        {existingRel?.status === 'accepted' ? (
                          <button
                            type="button"
                            onClick={() => setActiveFriendId(existingRel.id)}
                            className="px-2.5 py-1.5 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold shrink-0 cursor-pointer"
                          >
                            {userGenderMeta.friendRole} ✓
                          </button>
                        ) : existingRel?.status === 'pending_outgoing' ? (
                          <span className="px-2.5 py-1.5 rounded-xl bg-white/10 text-slate-300 text-[10px] font-semibold shrink-0">
                            {translate(currentLang, 'chatSentBadge')}
                          </span>
                        ) : existingRel?.status === 'pending_incoming' ? (
                          <button
                            type="button"
                            onClick={() => handleAccept(existingRel.id, existingRel.username)}
                            className="px-2.5 py-1.5 rounded-xl bg-emerald-500 text-black text-[11px] font-bold shrink-0 cursor-pointer"
                          >
                            {translate(currentLang, 'chatAcceptBtn')}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleRequestUser(user)}
                            className="px-2.5 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-[11px] font-extrabold flex items-center gap-1 shrink-0 cursor-pointer"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>{translate(currentLang, 'chatAddBtn')}</span>
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* INCOMING REQUESTS */}
            {pendingIncoming.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold text-amber-300 uppercase tracking-wider block">
                  {translate(currentLang, 'friendsTabRequests')} ({pendingIncoming.length})
                </span>
                {pendingIncoming.map((f) => (
                  <div
                    key={f.id}
                    className="p-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={f.avatar}
                        alt={f.name}
                        className="w-8 h-8 rounded-full object-cover border border-amber-400/40"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{f.name}</div>
                        <div className="text-[10px] text-amber-300 font-mono">@{f.username}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleAccept(f.id, f.username)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold transition-all active:scale-95 cursor-pointer"
                        title={translate(currentLang, 'notifAccept')}
                      >
                        {translate(currentLang, 'notifAccept')} ✓
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReject(f.id, f.username)}
                        className="p-1 rounded-lg bg-white/10 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition-colors cursor-pointer"
                        title={translate(currentLang, 'notifDecline')}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* OUTGOING REQUESTS */}
            {pendingOutgoing.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  {translateVars(currentLang, 'chatOutgoingHeader', { n: pendingOutgoing.length })}
                </span>
                {pendingOutgoing.map((f) => (
                  <div
                    key={f.id}
                    className="p-2.5 rounded-2xl bg-white/5 border border-white/5 flex items-center justify-between opacity-85"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={f.avatar}
                        alt={f.name}
                        className="w-7 h-7 rounded-full object-cover"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{f.name}</div>
                        <div className="text-[10px] text-slate-400 font-mono">@{f.username}</div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono text-cyan-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>{translate(currentLang, 'chatPendingBadge')}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* ACCEPTED FRIENDS LIST */}
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                {translate(currentLang, 'friendsTabList')} ({acceptedFriends.length}) :
              </span>
              {acceptedFriends.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-500 flex flex-col items-center gap-1.5">
                  <UserPlus className="w-6 h-6 text-slate-600" />
                  <span>{translate(currentLang, 'noFriendsYet')}</span>
                </div>
              ) : (
                acceptedFriends.map((f) => {
                  const isSelected = activeFriendId === f.id;
                  const fGenderMeta = getLocalizedGenderMeta(f.gender);
                  return (
                    <div
                      key={f.id}
                      onClick={() => setActiveFriendId(f.id)}
                      className={`p-3 rounded-2xl flex items-center justify-between cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-cyan-500/20 border border-cyan-400/40 text-white shadow-md'
                          : 'bg-white/5 hover:bg-white/10 border border-white/5 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative">
                          <img
                            src={f.avatar}
                            alt={f.name}
                            className="w-10 h-10 rounded-full object-cover border border-white/10"
                          />
                          {(() => {
                            void presenceTick;
                            const isOnline = realtimeClient.isUserOnline(f.username);
                            return (
                              <span
                                title={isOnline ? translate(currentLang, 'chatOnlineStatus') : translate(currentLang, 'chatOfflineStatus')}
                                className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-black ${
                                  isOnline ? 'bg-emerald-500' : 'bg-slate-600'
                                }`}
                              />
                            );
                          })()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-white truncate">{f.name}</span>
                            <span className="text-[9px] text-orange-300 bg-white/10 px-1.5 py-0.5 rounded font-semibold shrink-0">
                              {fGenderMeta.friendRole}
                            </span>
                          </div>
                          <div className="text-[10px] text-cyan-300 font-mono truncate">@{f.username}</div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveFriendId(f.id);
                            setIsVideoCallActive(true);
                          }}
                          title={translate(currentLang, 'chatStartVideoTitle')}
                          className="w-8 h-8 rounded-full bg-cyan-500/20 hover:bg-cyan-500 text-cyan-300 hover:text-black flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Video className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Active Chat & Video Call Trigger */}
        <div className="flex-1 flex flex-col bg-neutral-900/60 overflow-hidden min-h-0">
          {activeFriend && activeFriend.status === 'accepted' ? (
            <>
              {/* Chat Header with Video Call Action */}
              <div className="p-3.5 border-b border-white/10 flex items-center justify-between bg-neutral-950/60 shrink-0">
                <div className="flex items-center gap-2.5">
                  <button
                    onClick={() => setActiveFriendId(null)}
                    className="md:hidden w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-colors cursor-pointer shrink-0"
                    title={translate(currentLang, 'chatBackFriendsTitle')}
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>

                  <div className="relative">
                    <img
                      src={activeFriend.avatar}
                      alt={activeFriend.name}
                      className="w-10 h-10 rounded-full object-cover border border-cyan-400/40"
                    />
                    {(() => {
                      void presenceTick;
                      const isOnline = realtimeClient.isUserOnline(activeFriend.username);
                      return (
                        <span
                          className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-black ${
                            isOnline ? 'bg-emerald-500' : 'bg-slate-600'
                          }`}
                        />
                      );
                    })()}
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                      <span>{activeFriend.name}</span>
                      <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400" />
                    </h4>
                    <p className="text-[11px] text-slate-400 font-mono">
                      @{activeFriend.username} ·{' '}
                      {peerTyping
                        ? translate(currentLang, 'chatTypingIndicator')
                        : realtimeClient.isUserOnline(activeFriend.username)
                        ? getLocalizedGenderMeta(activeFriend.gender).connectedLabel
                        : translate(currentLang, 'chatOfflineStatus')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleReportFriend(activeFriend.username)}
                    title={translate(currentLang, 'chatReportUserTitle')}
                    className="w-8 h-8 rounded-full bg-white/10 hover:bg-amber-500/20 text-slate-300 hover:text-amber-300 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <Flag className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleBlockFriend(activeFriend.username)}
                    title={isActiveFriendBlocked ? translate(currentLang, 'chatUnblockTitle') : translate(currentLang, 'chatBlockTitle')}
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      isActiveFriendBlocked
                        ? 'bg-rose-500 text-white'
                        : 'bg-white/10 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300'
                    }`}
                  >
                    <Ban className="w-3.5 h-3.5" />
                  </button>

                  <button
                    onClick={() => {
                      if (isActiveFriendBlocked) return;
                      sound.playSFX('levelup');
                      setIsVideoCallActive(true);
                    }}
                    disabled={isActiveFriendBlocked}
                    className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:opacity-95 disabled:opacity-40 text-white font-bold text-xs flex items-center gap-1.5 shadow-lg shadow-cyan-500/20 active:scale-95 transition-all cursor-pointer"
                  >
                    <Video className="w-4 h-4" />
                    <span className="hidden sm:inline">{translate(currentLang, 'videoCallBtn')}</span>
                  </button>

                  <button
                    onClick={onClose}
                    className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-colors cursor-pointer shrink-0"
                    title={translate(currentLang, 'close')}
                    aria-label={translate(currentLang, 'close')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Messages Area */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 no-scrollbar smooth-scroll-panel">
                {isActiveFriendBlocked && (
                  <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Ban className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>{translateVars(currentLang, 'chatBlockedBanner', { username: activeFriend.username })}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleBlockFriend(activeFriend.username)}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold text-[11px] cursor-pointer"
                    >
                      {translate(currentLang, 'chatUnblockBtn')}
                    </button>
                  </div>
                )}

                {currentMessages.length === 0 ? (
                  <div className="text-center py-16 text-xs text-slate-400 flex flex-col items-center gap-2">
                    <MessageSquare className="w-8 h-8 text-slate-600" />
                    <span>
                      {activeFriend.name && activeFriend.name.trim()
                        ? `${activeFriend.name} (@${activeFriend.username})`
                        : `@${activeFriend.username}`}{' '}
                      · {translate(currentLang, 'friendsTabChats')}
                    </span>
                  </div>
                ) : (
                  currentMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${msg.sender === 'me' ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[75%] px-4 py-2.5 rounded-2xl text-xs leading-relaxed shadow-sm ${
                          msg.sender === 'me'
                            ? 'bg-gradient-to-r from-cyan-600 to-indigo-600 text-white rounded-br-none'
                            : 'bg-white/10 text-slate-200 rounded-bl-none border border-white/10'
                        }`}
                      >
                        {msg.sender === 'friend' ? (
                          <AutoTranslatedText
                            text={msg.text}
                            targetLang={currentLang}
                            showToggle
                          />
                        ) : (
                          msg.text
                        )}
                      </div>
                      <span className="text-[10px] text-slate-500 mt-1 px-1 font-mono">{msg.time}</span>
                    </div>
                  ))
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Chat Safety Warning + Input */}
              <div className="border-t border-white/10 bg-neutral-950/80 shrink-0">
                {chatModerationError && (
                  <div className="mx-3 mt-2.5 px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/45 text-rose-200 text-[11px] flex items-center gap-2">
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    <span>{chatModerationError}</span>
                  </div>
                )}
                <div className="p-3 flex items-center gap-2">
                  <input
                    type="text"
                    value={inputMessage}
                    onChange={(e) => {
                      const val = e.target.value;
                      setInputMessage(val);
                      if (chatModerationError) setChatModerationError(null);
                      if (activeFriend && currentUser.username) {
                        const myHandle = normalizeHandleInput(currentUser.username);
                        const peerHandle = normalizeHandleInput(activeFriend.username);
                        const roomId = `dm:${buildCanonicalChatId(myHandle, peerHandle)}`;
                        realtimeClient.sendSignal('dm:typing', {
                          room: roomId,
                          username: myHandle,
                          isTyping: Boolean(val.trim()),
                        });
                        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
                        if (val.trim()) {
                          typingTimeoutRef.current = setTimeout(() => {
                            realtimeClient.sendSignal('dm:typing', {
                              room: roomId,
                              username: myHandle,
                              isTyping: false,
                            });
                          }, 2200);
                        }
                      }
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                    disabled={isActiveFriendBlocked}
                    placeholder={
                      isActiveFriendBlocked
                        ? translate(currentLang, 'chatBlockedInputPh')
                        : translate(currentLang, 'typeMessagePlaceholder')
                    }
                    className="flex-1 bg-white/5 border border-white/10 rounded-2xl px-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 disabled:opacity-50"
                  />
                  <button
                    onClick={handleSendMessage}
                    disabled={!inputMessage.trim() || isActiveFriendBlocked}
                    className="w-10 h-10 rounded-2xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-black flex items-center justify-center font-bold transition-all cursor-pointer shadow-md shadow-cyan-500/20 active:scale-95"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="relative flex-1 flex flex-col items-center justify-center p-6 text-center text-slate-400 gap-3">
              <div className="absolute top-4 right-4 hidden md:block">
                <button
                  onClick={onClose}
                  className="w-9 h-9 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-colors cursor-pointer shadow-lg"
                  title={translate(currentLang, 'close')}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="w-16 h-16 rounded-3xl bg-white/5 flex items-center justify-center text-cyan-400 shadow-inner">
                <Users className="w-8 h-8" />
              </div>
              <div>
                <h4 className="text-base font-bold text-white mb-1">{translate(currentLang, 'friendsTitle')}</h4>
                <p className="text-xs max-w-sm text-slate-400 leading-relaxed">
                  {translate(currentLang, 'chatEmptySelectHint')}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* GROUP VIDEO CALL MODAL */}
      {isVideoCallActive && activeFriend && (
        <GroupVideoCallModal
          isOpen={isVideoCallActive}
          onClose={() => setIsVideoCallActive(false)}
          primaryFriend={activeFriend}
          currentUser={currentUser}
          currentLang={currentLang}
        />
      )}
    </div>
  );
};
