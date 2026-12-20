/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { getActiveAccountScopeKey, getScopedStorageKey } from './storage';

export interface AppNotification {
  id: string;
  type:
    | 'email_code'
    | 'friend_request'
    | 'friend_accepted'
    | 'follower'
    | 'like'
    | 'comment'
    | 'mention'
    | 'new_video'
    | 'live_started'
    | 'repost'
    | 'system';
  title: string;
  message: string;
  code?: string;
  postId?: string;
  friendUsername?: string;
  friendName?: string;
  friendAvatar?: string;
  dedupeKey?: string;
  timestamp: string;
  read: boolean;
  actionRequired?: boolean;
}

const STORAGE_KEY = 'multiscroll_notifications_v2';
const LEGACY_STORAGE_KEY = 'multiscroll_notifications_v1';
const DISMISSED_KEY = 'multiscroll_dismissed_notifications_v2';
const DISMISSED_ALL_AT_KEY = 'multiscroll_dismissed_all_at_v2';

const FAKE_NOTIFICATION_IDS = new Set([
  'notif_welcome',
  'notif_req_thomas',
  'notif_sub_sarah',
]);

const FAKE_USERNAMES = new Set([
  'thomas_gamer',
  'sarah_cine',
  'lucas_pro',
  'alex_demo',
  'demo_user',
]);

export const isValidRealNotification = (n: any): n is AppNotification => {
  if (!n || typeof n !== 'object' || !n.id) return false;
  const idStr = String(n.id);
  if (
    FAKE_NOTIFICATION_IDS.has(idStr) ||
    idStr.startsWith('seed_') ||
    idStr.startsWith('fake_') ||
    idStr.startsWith('demo_')
  ) {
    return false;
  }
  const fUser = String(n.friendUsername || '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '');
  if (fUser && FAKE_USERNAMES.has(fUser)) return false;
  const titleStr = String(n.title || '');
  const msgStr = String(n.message || '');
  if (
    titleStr.startsWith('Bienvenue sur MultiScroll') ||
    msgStr.includes('thomas_gamer') ||
    msgStr.includes('sarah_cine') ||
    msgStr.includes('lucas_pro')
  ) {
    return false;
  }
  return true;
};

const getDismissedIdsSet = (): Set<string> => {
  try {
    const raw = localStorage.getItem(getScopedStorageKey(DISMISSED_KEY));
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
};

export const notificationService = {
  getNotifications(): AppNotification[] {
    try {
      // Remove legacy global unscoped notification cache if present so it never leaks fake or cross-account entries
      try {
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      } catch {}

      const scope = getActiveAccountScopeKey();
      const key = getScopedStorageKey(STORAGE_KEY, scope);
      const data = localStorage.getItem(key);
      if (!data) {
        return [];
      }
      const list = JSON.parse(data);
      if (!Array.isArray(list)) return [];
      const clean = list.filter(isValidRealNotification);
      if (clean.length !== list.length) {
        localStorage.setItem(key, JSON.stringify(clean));
      }
      return clean;
    } catch {
      return [];
    }
  },

  isDismissed(id: string): boolean {
    if (!id) return false;
    return getDismissedIdsSet().has(id);
  },

  addNotification(notif: Omit<AppNotification, 'id' | 'timestamp' | 'read'>): AppNotification | null {
    if (!isValidRealNotification({ ...notif, id: `probe_${Date.now()}` })) {
      return null;
    }
    const list = this.getNotifications();
    if (notif.dedupeKey && list.some((n) => n.dedupeKey === notif.dedupeKey)) {
      return null;
    }
    if (
      notif.type === 'friend_request' &&
      notif.friendUsername &&
      list.some(
        (n) =>
          n.type === 'friend_request' &&
          n.friendUsername?.toLowerCase() === notif.friendUsername?.toLowerCase()
      )
    ) {
      return null;
    }
    if (
      notif.type === 'new_video' &&
      notif.postId &&
      list.some((n) => n.type === 'new_video' && n.postId === notif.postId)
    ) {
      return null;
    }

    const newNotif: AppNotification = {
      ...notif,
      id: `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: 'À l’instant',
      read: false,
    };
    const updated = [newNotif, ...list].slice(0, 120);
    try {
      localStorage.setItem(getScopedStorageKey(STORAGE_KEY), JSON.stringify(updated));
    } catch {}
    window.dispatchEvent(new CustomEvent('multiscroll_notification_added', { detail: newNotif }));
    return newNotif;
  },

  syncFromServer(serverItems: any[]): AppNotification[] {
    if (!Array.isArray(serverItems) || serverItems.length === 0) {
      return this.getNotifications();
    }
    const existing = this.getNotifications();
    const byId = new Set(existing.map((n) => n.id));
    const byDedupe = new Set(existing.map((n) => n.dedupeKey).filter(Boolean));
    const dismissedAllBefore = this.getDismissedAllBeforeMs();

    const formatServerTs = (rawTs: unknown): string => {
      const ms = typeof rawTs === 'number' ? rawTs : Date.parse(String(rawTs || ''));
      if (!Number.isFinite(ms)) return String(rawTs || 'À l’instant');
      const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
      if (diffSec < 60) return 'À l’instant';
      if (diffSec < 3600) return `${Math.floor(diffSec / 60)} min`;
      if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} h`;
      try {
        return new Date(ms).toLocaleDateString(undefined, { day: '2-digit', month: '2-digit' });
      } catch {
        return `${Math.floor(diffSec / 86400)} j`;
      }
    };

    const additions: AppNotification[] = [];
    for (const raw of serverItems) {
      if (!raw || typeof raw !== 'object' || !raw.id) continue;
      const id = String(raw.id);
      if (byId.has(id) || this.isDismissed(id)) continue;
      if (raw.dedupeKey && byDedupe.has(String(raw.dedupeKey))) continue;
      const rawMs = typeof raw.timestamp === 'number' ? raw.timestamp : Date.parse(String(raw.timestamp || ''));
      if (dismissedAllBefore > 0 && Number.isFinite(rawMs) && rawMs <= dismissedAllBefore) continue;

      const candidate: AppNotification = {
        id,
        type: raw.type || 'system',
        title: String(raw.title || 'Notification'),
        message: String(raw.message || ''),
        ...(raw.code ? { code: String(raw.code) } : {}),
        ...(raw.postId ? { postId: String(raw.postId) } : {}),
        ...(raw.friendUsername ? { friendUsername: String(raw.friendUsername) } : {}),
        ...(raw.friendName ? { friendName: String(raw.friendName) } : {}),
        ...(raw.friendAvatar ? { friendAvatar: String(raw.friendAvatar) } : {}),
        ...(raw.dedupeKey ? { dedupeKey: String(raw.dedupeKey) } : {}),
        timestamp: formatServerTs(raw.timestamp),
        read: Boolean(raw.read),
        ...(raw.actionRequired ? { actionRequired: true } : {}),
      };
      if (!isValidRealNotification(candidate)) continue;
      byId.add(id);
      if (candidate.dedupeKey) byDedupe.add(candidate.dedupeKey);
      additions.push(candidate);
    }

    if (additions.length === 0) return existing;
    const merged = [...additions, ...existing].slice(0, 120);
    try {
      localStorage.setItem(getScopedStorageKey(STORAGE_KEY), JSON.stringify(merged));
    } catch {}
    window.dispatchEvent(new CustomEvent('multiscroll_notification_added'));
    return merged;
  },

  markAllAsRead(): void {
    const list = this.getNotifications().map((n) => ({ ...n, read: true }));
    try {
      localStorage.setItem(getScopedStorageKey(STORAGE_KEY), JSON.stringify(list));
    } catch {}
    window.dispatchEvent(new CustomEvent('multiscroll_notification_added'));
  },

  markAsRead(id: string): void {
    const list = this.getNotifications().map((n) => (n.id === id ? { ...n, read: true } : n));
    try {
      localStorage.setItem(getScopedStorageKey(STORAGE_KEY), JSON.stringify(list));
    } catch {}
    window.dispatchEvent(new CustomEvent('multiscroll_notification_added'));
  },

  removeNotification(id: string): void {
    const list = this.getNotifications().filter((n) => n.id !== id);
    try {
      localStorage.setItem(getScopedStorageKey(STORAGE_KEY), JSON.stringify(list));
      const dismissed = getDismissedIdsSet();
      dismissed.add(id);
      localStorage.setItem(
        getScopedStorageKey(DISMISSED_KEY),
        JSON.stringify(Array.from(dismissed).slice(-250))
      );
    } catch {}
    window.dispatchEvent(new CustomEvent('multiscroll_notification_added'));
  },

  clearAll(): void {
    try {
      const existingIds = this.getNotifications().map((n) => n.id);
      const dismissed = getDismissedIdsSet();
      existingIds.forEach((id) => dismissed.add(id));
      localStorage.setItem(
        getScopedStorageKey(DISMISSED_KEY),
        JSON.stringify(Array.from(dismissed).slice(-250))
      );
      localStorage.setItem(getScopedStorageKey(DISMISSED_ALL_AT_KEY), String(Date.now()));
      localStorage.setItem(getScopedStorageKey(STORAGE_KEY), JSON.stringify([]));
    } catch {}
    window.dispatchEvent(new CustomEvent('multiscroll_notification_added'));
  },

  getDismissedAllBeforeMs(): number {
    try {
      return Number(localStorage.getItem(getScopedStorageKey(DISMISSED_ALL_AT_KEY)) || 0) || 0;
    } catch {
      return 0;
    }
  },

  getUnreadCount(): number {
    return this.getNotifications().filter((n) => !n.read).length;
  },
};
