/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AVATAR_PRESETS, sanitizeAvatar } from './avatars';
import { getActiveAccountScopeKey, getScopedStorageKey } from './storage';
import type { AccountGender } from './accountValidation';

export interface FriendUser {
  id: string;
  username: string;
  name: string;
  avatar: string;
  status: 'accepted' | 'pending_outgoing' | 'pending_incoming';
  addedAt: string;
  isOnline: boolean;
  bio?: string;
  gender?: AccountGender;
}

const FRIENDS_STORAGE_KEY = 'multiscroll_friends_list_v2';
const LEGACY_FAKE_HANDLES = new Set(['thomas_gamer', 'lucas_pro', 'sarah_cine']);

function cleanLegacyFakeFriends(): void {
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(FRIENDS_STORAGE_KEY) !== null) {
      localStorage.removeItem(FRIENDS_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

export const friendsService = {
  getFriends(): FriendUser[] {
    cleanLegacyFakeFriends();
    const scopeKey = getActiveAccountScopeKey();
    if (scopeKey === 'guest') return [];
    const scopedKey = getScopedStorageKey(FRIENDS_STORAGE_KEY, scopeKey);
    try {
      const saved = localStorage.getItem(scopedKey);
      if (!saved) {
        return [];
      }
      const parsed: FriendUser[] = JSON.parse(saved);
      if (!Array.isArray(parsed)) return [];
      const clean = parsed.filter(
        (f) =>
          f &&
          f.username &&
          !LEGACY_FAKE_HANDLES.has(f.username.toLowerCase()) &&
          !f.id.startsWith('f_thomas') &&
          !f.id.startsWith('f_lucas') &&
          !f.id.startsWith('f_sarah')
      );
      if (clean.length !== parsed.length) {
        localStorage.setItem(scopedKey, JSON.stringify(clean));
      }
      return clean;
    } catch {
      return [];
    }
  },

  saveFriends(list: FriendUser[]): void {
    const scopeKey = getActiveAccountScopeKey();
    if (scopeKey === 'guest') return;
    const scopedKey = getScopedStorageKey(FRIENDS_STORAGE_KEY, scopeKey);
    try {
      localStorage.setItem(scopedKey, JSON.stringify(list));
      window.dispatchEvent(new CustomEvent('multiscroll_friends_updated'));
    } catch {
      // ignore storage quota errors
    }
  },

  getAcceptedFriends(): FriendUser[] {
    return this.getFriends().filter((f) => f.status === 'accepted');
  },

  getPendingIncoming(): FriendUser[] {
    return this.getFriends().filter((f) => f.status === 'pending_incoming');
  },

  getPendingOutgoing(): FriendUser[] {
    return this.getFriends().filter((f) => f.status === 'pending_outgoing');
  },

  sendFriendRequest(
    rawUsername: string,
    displayName?: string,
    avatar?: string,
    gender?: AccountGender,
    bio?: string
  ): { success: boolean; message: string; friend: FriendUser } {
    const username = rawUsername
      .trim()
      .toLowerCase()
      .replace(/^@+/, '')
      .replace(/[^a-z0-9_-]/g, '');
    if (!username) {
      throw new Error('Identifiant utilisateur invalide');
    }

    const currentList = this.getFriends();
    const existing = currentList.find((f) => f.username.toLowerCase() === username);

    if (existing) {
      if (existing.status === 'accepted') {
        return { success: false, message: `@${username} est déjà dans votre liste d'amis !`, friend: existing };
      }
      if (existing.status === 'pending_outgoing') {
        return { success: false, message: `Une demande est déjà en attente pour @${username}.`, friend: existing };
      }
      if (existing.status === 'pending_incoming') {
        return this.acceptFriendRequest(existing.id);
      }
    }

    const newFriend: FriendUser = {
      id: `f_${Date.now()}_${username}`,
      username,
      name: displayName?.trim() || username,
      avatar: sanitizeAvatar(avatar) || AVATAR_PRESETS[0],
      status: 'pending_outgoing',
      addedAt: 'À l’instant',
      isOnline: true,
      bio: bio || '',
      gender: gender || 'unspecified',
    };

    const updated = [newFriend, ...currentList];
    this.saveFriends(updated);

    return {
      success: true,
      message: `Demande envoyée à ${newFriend.name} (@${username}) !`,
      friend: newFriend,
    };
  },

  mergeFromServer(
    serverItems: Array<{
      username: string;
      name: string;
      avatar: string;
      gender?: AccountGender;
      bio?: string;
      status: 'accepted' | 'pending_outgoing' | 'pending_incoming';
    }>
  ): FriendUser[] {
    if (getActiveAccountScopeKey() === 'guest') return [];
    const current = this.getFriends();
    const prevByHandle = new Map<string, FriendUser>();
    for (const f of current) {
      prevByHandle.set(f.username.toLowerCase(), f);
    }

    const nextMap = new Map<string, FriendUser>();
    for (const srv of serverItems) {
      if (!srv || !srv.username) continue;
      const key = srv.username.toLowerCase();
      if (LEGACY_FAKE_HANDLES.has(key)) continue;
      const prev = prevByHandle.get(key);
      nextMap.set(key, {
        id: prev?.id || `f_${key}`,
        username: srv.username,
        name: srv.name || prev?.name || srv.username,
        avatar: sanitizeAvatar(srv.avatar || prev?.avatar),
        status: srv.status,
        addedAt: prev?.addedAt || 'À l’instant',
        isOnline: true,
        bio: srv.bio ?? prev?.bio ?? '',
        gender: srv.gender || prev?.gender || 'unspecified',
      });
    }

    // Preserve only brand-new (<15s) optimistic outgoing requests not yet returned by server
    const now = Date.now();
    for (const [key, prev] of prevByHandle.entries()) {
      if (nextMap.has(key) || prev.status !== 'pending_outgoing') continue;
      const parts = prev.id.split('_');
      const createdTs = parts.length >= 2 ? Number(parts[1]) : 0;
      if (Number.isFinite(createdTs) && now - createdTs < 15000) {
        nextMap.set(key, prev);
      }
    }

    const merged = Array.from(nextMap.values());
    this.saveFriends(merged);
    return merged;
  },

  acceptFriendRequest(
    friendId: string,
    fallbackProfile?: { name?: string; avatar?: string; gender?: AccountGender }
  ): { success: boolean; message: string; friend: FriendUser } {
    const cleanTarget = friendId.toLowerCase().replace(/^@+/, '');
    const list = this.getFriends();
    let acceptedFriend: FriendUser | undefined;

    const updated = list.map((f) => {
      if (f.id === friendId || f.username.toLowerCase() === cleanTarget) {
        acceptedFriend = { ...f, status: 'accepted' as const, addedAt: 'Aujourd’hui' };
        return acceptedFriend;
      }
      return f;
    });

    if (!acceptedFriend) {
      // Allow accepting from a real-time notification before friendsService sync completes
      const safeUsername = cleanTarget.replace(/[^a-z0-9_-]/g, '');
      if (!safeUsername) {
        throw new Error('Demande introuvable');
      }
      acceptedFriend = {
        id: `f_${safeUsername}`,
        username: safeUsername,
        name: fallbackProfile?.name?.trim() || safeUsername,
        avatar: sanitizeAvatar(fallbackProfile?.avatar) || AVATAR_PRESETS[0],
        status: 'accepted',
        addedAt: 'Aujourd’hui',
        isOnline: true,
        gender: fallbackProfile?.gender || 'unspecified',
      };
      updated.unshift(acceptedFriend);
    }

    this.saveFriends(updated);

    return {
      success: true,
      message: `Demande acceptée ! @${acceptedFriend.username} ajouté.`,
      friend: acceptedFriend,
    };
  },

  rejectFriendRequest(friendId: string): void {
    const cleanTarget = friendId.toLowerCase().replace(/^@+/, '');
    const list = this.getFriends().filter(
      (f) => f.id !== friendId && f.username.toLowerCase() !== cleanTarget
    );
    this.saveFriends(list);
  },

  removeFriend(friendId: string): void {
    this.rejectFriendRequest(friendId);
  },
};
