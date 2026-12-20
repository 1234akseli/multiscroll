import { getFirebaseIdToken } from '../firebase';
import { storage } from './storage';
import { getOrCreateVisitorId } from './subscriptionEngine';

export async function getMultiScrollAuthHeaders(extraHeaders?: Record<string, string>): Promise<Record<string, string>> {
  const token = await getFirebaseIdToken().catch(() => null);
  const acc = storage.getUserAccount();
  const visitorId = getOrCreateVisitorId();
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(acc?.firebaseUid ? { 'x-user-uid': acc.firebaseUid } : {}),
    ...(acc?.username ? { 'x-username': acc.username } : {}),
    ...(visitorId ? { 'x-visitor-id': visitorId } : {}),
    ...(extraHeaders || {}),
  };
}

export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const authHeaders = await getMultiScrollAuthHeaders();
  const existingHeaders =
    init.headers instanceof Headers
      ? Object.fromEntries(init.headers.entries())
      : Array.isArray(init.headers)
      ? Object.fromEntries(init.headers)
      : (init.headers as Record<string, string> | undefined) || {};
  return fetch(input, {
    ...init,
    headers: {
      ...authHeaders,
      ...existingHeaders,
    },
  });
}
