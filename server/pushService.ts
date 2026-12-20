/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'node:fs';
import path from 'node:path';
import * as webpush from 'web-push';
import { removePushSubFromSql, savePushSubToSql } from '../src/db/store.ts';

export interface StoredPushSubscription {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
  username: string;
  uid?: string;
  createdAt: string;
  userAgent?: string;
}

const PUSH_FILE_NAME = 'push_subscriptions.json';
let cachedSubs: StoredPushSubscription[] | null = null;
let vapidInitializedKey = '';

function normalizeHandle(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_.-]/g, '')
    .slice(0, 50);
}

function getVapidKeys(): { publicKey: string; privateKey: string; subject: string } | null {
  const publicKey = String(process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY || '').trim();
  const privateKey = String(process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = String(process.env.VAPID_SUBJECT || 'mailto:support@multiscroll.app').trim();
  if (!publicKey || !privateKey) return null;
  if (vapidInitializedKey !== `${publicKey}:${privateKey}`) {
    try {
      webpush.setVapidDetails(subject, publicKey, privateKey);
      vapidInitializedKey = `${publicKey}:${privateKey}`;
    } catch {
      return null;
    }
  }
  return { publicKey, privateKey, subject };
}

function loadSubscriptions(dataDir: string): StoredPushSubscription[] {
  if (cachedSubs) return cachedSubs;
  const filePath = path.join(dataDir, PUSH_FILE_NAME);
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        cachedSubs = parsed.filter(
          (s) => s && typeof s.endpoint === 'string' && s.keys?.p256dh && s.keys?.auth && s.username
        );
        return cachedSubs;
      }
    }
  } catch {
    // ignore corrupt push store
  }
  cachedSubs = [];
  return cachedSubs;
}

function saveSubscriptions(dataDir: string, list: StoredPushSubscription[]): void {
  cachedSubs = list;
  const filePath = path.join(dataDir, PUSH_FILE_NAME);
  const tmpPath = `${filePath}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(list, null, 2), 'utf-8');
    fs.renameSync(tmpPath, filePath);
  } catch {
    // ignore disk error
  }
}

export function getWebPushStatus(dataDir: string): {
  configured: boolean;
  publicKey: string | null;
  subscriptionCount: number;
} {
  const keys = getVapidKeys();
  const list = loadSubscriptions(dataDir);
  return {
    configured: Boolean(keys),
    publicKey: keys ? keys.publicKey : null,
    subscriptionCount: list.length,
  };
}

export function isValidPushEndpoint(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return false;
    return rawUrl.length <= 2048;
  } catch {
    return false;
  }
}

export function savePushSubscription(
  dataDir: string,
  params: {
    username: string;
    uid?: string;
    subscription: {
      endpoint?: string;
      expirationTime?: number | null;
      keys?: { p256dh?: string; auth?: string };
    };
    userAgent?: string;
  }
): { saved: boolean; totalForUser: number } {
  const cleanUser = normalizeHandle(params.username);
  const endpoint = String(params.subscription?.endpoint || '').trim();
  const p256dh = String(params.subscription?.keys?.p256dh || '').trim();
  const authKey = String(params.subscription?.keys?.auth || '').trim();

  if (!cleanUser || !isValidPushEndpoint(endpoint) || !p256dh || !authKey) {
    return { saved: false, totalForUser: 0 };
  }

  const list = loadSubscriptions(dataDir).filter((s) => s.endpoint !== endpoint);
  const nextRecord: StoredPushSubscription = {
    endpoint,
    expirationTime: params.subscription?.expirationTime ?? null,
    keys: { p256dh, auth: authKey },
    username: cleanUser,
    ...(params.uid ? { uid: String(params.uid).slice(0, 128) } : {}),
    createdAt: new Date().toISOString(),
    ...(params.userAgent ? { userAgent: String(params.userAgent).slice(0, 180) } : {}),
  };
  const nextList = [nextRecord, ...list].slice(0, 1000);
  saveSubscriptions(dataDir, nextList);
  void savePushSubToSql({
    endpoint,
    username: cleanUser,
    uid: nextRecord.uid,
    p256dh,
    authKey,
    expirationTime: nextRecord.expirationTime,
    userAgent: nextRecord.userAgent,
  });
  const totalForUser = nextList.filter((s) => s.username === cleanUser).length;
  return { saved: true, totalForUser };
}

export function removePushSubscriptionForUser(
  dataDir: string,
  username: string,
  endpoint?: string
): void {
  const cleanUser = normalizeHandle(username);
  const list = loadSubscriptions(dataDir);
  const filtered = list.filter((s) => {
    if (endpoint && s.endpoint === endpoint) return false;
    if (!endpoint && cleanUser && s.username === cleanUser) return false;
    return true;
  });
  if (filtered.length !== list.length) {
    saveSubscriptions(dataDir, filtered);
  }
  void removePushSubFromSql(cleanUser, endpoint);
}

export async function sendWebPushToUsername(
  dataDir: string,
  username: string,
  payload: {
    title: string;
    body: string;
    url?: string;
    tag?: string;
  }
): Promise<void> {
  const keys = getVapidKeys();
  if (!keys) return;
  const cleanUser = normalizeHandle(username);
  if (!cleanUser) return;

  const allSubs = loadSubscriptions(dataDir);
  const targets = allSubs.filter((s) => s.username === cleanUser);
  if (targets.length === 0) return;

  const jsonPayload = JSON.stringify({
    title: String(payload.title || 'MultiScroll').slice(0, 120),
    body: String(payload.body || '').slice(0, 260),
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    url: payload.url || '/',
    tag: payload.tag || `ms_${Date.now()}`,
  });

  const expiredEndpoints = new Set<string>();
  await Promise.allSettled(
    targets.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: sub.keys,
          },
          jsonPayload,
          { TTL: 86400 }
        );
      } catch (err: any) {
        const statusCode = Number(err?.statusCode || 0);
        if (statusCode === 404 || statusCode === 410) {
          expiredEndpoints.add(sub.endpoint);
        }
      }
    })
  );

  if (expiredEndpoints.size > 0) {
    const cleaned = loadSubscriptions(dataDir).filter((s) => !expiredEndpoints.has(s.endpoint));
    saveSubscriptions(dataDir, cleaned);
  }
}
