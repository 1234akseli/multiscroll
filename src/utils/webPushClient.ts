/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { authFetch } from './authFetch';
import { storage } from './storage';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function subscribeBrowserToWebPush(): Promise<{
  subscribed: boolean;
  vapidConfigured: boolean;
}> {
  if (
    typeof window === 'undefined' ||
    typeof Notification === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    return { subscribed: false, vapidConfigured: false };
  }

  if (Notification.permission !== 'granted') {
    return { subscribed: false, vapidConfigured: false };
  }

  try {
    const keyRes = await fetch('/api/push/vapid-public-key', { cache: 'no-store' });
    const keyJson = keyRes.ok ? await keyRes.json().catch(() => null) : null;
    if (!keyJson?.configured || !keyJson?.publicKey) {
      return { subscribed: false, vapidConfigured: false };
    }

    const reg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 4000)),
    ]);
    if (!reg || !reg.pushManager) {
      return { subscribed: false, vapidConfigured: true };
    }

    let subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(String(keyJson.publicKey)) as BufferSource,
      });
    }

    const acc = storage.getUserAccount();
    if (acc?.username && subscription) {
      await authFetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: acc.username,
          uid: acc.firebaseUid || acc.id,
          subscription: subscription.toJSON(),
        }),
      });
      return { subscribed: true, vapidConfigured: true };
    }
    return { subscribed: false, vapidConfigured: true };
  } catch {
    return { subscribed: false, vapidConfigured: false };
  }
}
