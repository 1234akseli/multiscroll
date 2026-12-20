/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { desc, eq } from 'drizzle-orm';
import { db, isSqlConfigured } from './index.ts';
import {
  creatorPayouts,
  errorEvents,
  kvDocuments,
  paymentTransactions,
  posts,
  pushSubscriptions,
  stories,
  users,
} from './schema.ts';

export async function loadKvDocFromSql<T = unknown>(docKey: string): Promise<T | null> {
  if (!isSqlConfigured()) return null;
  try {
    const rows = await db
      .select({ payload: kvDocuments.payload })
      .from(kvDocuments)
      .where(eq(kvDocuments.docKey, docKey))
      .limit(1);
    return rows.length > 0 ? (rows[0].payload as T) : null;
  } catch (error) {
    console.error(`Failed loading SQL document ${docKey}:`, error);
    return null;
  }
}

export async function saveKvDocToSql(docKey: string, payload: unknown): Promise<boolean> {
  if (!isSqlConfigured()) return false;
  try {
    await db
      .insert(kvDocuments)
      .values({ docKey, payload, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: kvDocuments.docKey,
        set: { payload, updatedAt: new Date() },
      });
    return true;
  } catch (error) {
    console.error(`Failed saving SQL document ${docKey}:`, error);
    return false;
  }
}

export async function loadAllKvDocsFromSql(): Promise<Record<string, unknown>> {
  if (!isSqlConfigured()) return {};
  try {
    const rows = await db
      .select({ docKey: kvDocuments.docKey, payload: kvDocuments.payload })
      .from(kvDocuments);
    const result: Record<string, unknown> = {};
    for (const row of rows) {
      result[row.docKey] = row.payload;
    }
    return result;
  } catch (error) {
    console.error('Failed loading SQL documents:', error);
    return {};
  }
}

export async function upsertSqlUser(params: {
  uid: string;
  username: string;
  email: string;
  displayName?: string;
  avatar?: string;
  bio?: string;
  verified?: boolean;
  planId?: string;
}): Promise<void> {
  if (!isSqlConfigured() || !params.uid || !params.username) return;
  try {
    await db
      .insert(users)
      .values({
        uid: params.uid,
        username: params.username,
        email: params.email,
        displayName: params.displayName || params.username,
        avatar: params.avatar || '/logo.png',
        bio: params.bio || '',
        verified: Boolean(params.verified),
        planId: params.planId || 'free',
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          username: params.username,
          email: params.email,
          displayName: params.displayName || params.username,
          avatar: params.avatar || '/logo.png',
          bio: params.bio || '',
          verified: Boolean(params.verified),
          planId: params.planId || 'free',
          updatedAt: new Date(),
        },
      });
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function updateUserStripeConnectInSql(params: {
  username: string;
  stripeConnectAccountId: string;
  onboarded: boolean;
}): Promise<void> {
  if (!isSqlConfigured() || !params.username) return;
  try {
    await db
      .update(users)
      .set({
        stripeConnectAccountId: params.stripeConnectAccountId,
        stripeConnectOnboarded: params.onboarded,
        updatedAt: new Date(),
      })
      .where(eq(users.username, params.username));
  } catch (error) {
    console.error('Failed updating Stripe Connect state in SQL:', error);
  }
}

export async function deleteSqlUser(uid: string, username?: string): Promise<void> {
  if (!isSqlConfigured()) return;
  try {
    if (uid) {
      await db.delete(users).where(eq(users.uid, uid));
      await db.delete(posts).where(eq(posts.authorUid, uid));
    }
    if (username) {
      await db.delete(posts).where(eq(posts.authorUsername, username));
      await db.delete(stories).where(eq(stories.authorUsername, username));
      await db.delete(pushSubscriptions).where(eq(pushSubscriptions.username, username));
    }
  } catch (error) {
    console.error('Failed deleting user records from SQL:', error);
  }
}

export async function syncPostToSql(post: Record<string, any>): Promise<void> {
  if (!isSqlConfigured() || !post?.id) return;
  try {
    const authorUsername = String(post.author?.username || 'creator').slice(0, 80);
    await db
      .insert(posts)
      .values({
        id: String(post.id),
        authorUid: post.author?.authorId ? String(post.author.authorId) : null,
        authorUsername,
        type: String(post.type || 'video'),
        category: String(post.category || 'videos'),
        title: String(post.title || '').slice(0, 300),
        caption: String(post.caption || '').slice(0, 2000),
        mediaUrl: typeof post.mediaUrl === 'string' ? post.mediaUrl : null,
        posterUrl: typeof post.posterUrl === 'string' ? post.posterUrl : null,
        visibility: String(post.visibility || 'public'),
        likesCount: Number(post.likes || 0),
        commentsCount: Number(post.commentsCount || 0),
        bookmarksCount: Number(post.bookmarksCount || 0),
        sharesCount: Number(post.sharesCount || 0),
        payload: post,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: posts.id,
        set: {
          title: String(post.title || '').slice(0, 300),
          caption: String(post.caption || '').slice(0, 2000),
          mediaUrl: typeof post.mediaUrl === 'string' ? post.mediaUrl : null,
          posterUrl: typeof post.posterUrl === 'string' ? post.posterUrl : null,
          visibility: String(post.visibility || 'public'),
          likesCount: Number(post.likes || 0),
          commentsCount: Number(post.commentsCount || 0),
          bookmarksCount: Number(post.bookmarksCount || 0),
          sharesCount: Number(post.sharesCount || 0),
          payload: post,
          updatedAt: new Date(),
        },
      });
  } catch (error) {
    console.error('Failed syncing post to SQL:', error);
  }
}

export async function deletePostFromSql(postId: string): Promise<void> {
  if (!isSqlConfigured() || !postId) return;
  try {
    await db.delete(posts).where(eq(posts.id, postId));
  } catch (error) {
    console.error('Failed deleting post from SQL:', error);
  }
}

export async function syncStoryToSql(story: Record<string, any>): Promise<void> {
  if (!isSqlConfigured() || !story?.id) return;
  try {
    const expiresAt = story.expiresAt ? new Date(story.expiresAt) : new Date(Date.now() + 24 * 3600 * 1000);
    await db
      .insert(stories)
      .values({
        id: String(story.id),
        authorUsername: String(story.author?.username || story.username || 'creator'),
        mediaUrl: String(story.mediaUrl || ''),
        mediaType: String(story.mediaType || 'image'),
        caption: String(story.caption || '').slice(0, 400),
        payload: story,
        expiresAt,
      })
      .onConflictDoUpdate({
        target: stories.id,
        set: { payload: story, expiresAt },
      });
  } catch (error) {
    console.error('Failed syncing story to SQL:', error);
  }
}

export async function savePaymentTxToSql(tx: Record<string, any>): Promise<void> {
  if (!isSqlConfigured() || !tx?.id) return;
  try {
    await db
      .insert(paymentTransactions)
      .values({
        id: String(tx.id),
        payerUid: tx.payerUid ? String(tx.payerUid) : null,
        payerUsername: String(tx.payerUsername || 'guest'),
        purpose: String(tx.purpose || 'subscription'),
        amountEur: Number(tx.amountEur || 0),
        currency: String(tx.currency || 'EUR'),
        stripeSessionId: tx.stripeSessionId ? String(tx.stripeSessionId) : null,
        status: String(tx.status || 'succeeded'),
        payload: tx,
      })
      .onConflictDoUpdate({
        target: paymentTransactions.id,
        set: { status: String(tx.status || 'succeeded'), payload: tx },
      });
  } catch (error) {
    console.error('Failed saving payment transaction to SQL:', error);
  }
}

export async function saveCreatorPayoutToSql(payout: {
  id: string;
  creatorUsername: string;
  amountEur: number;
  method: string;
  destinationMasked?: string;
  stripeTransferId?: string;
  status: string;
}): Promise<void> {
  if (!isSqlConfigured() || !payout.id) return;
  try {
    await db
      .insert(creatorPayouts)
      .values({
        id: payout.id,
        creatorUsername: payout.creatorUsername,
        amountEur: payout.amountEur,
        method: payout.method,
        destinationMasked: payout.destinationMasked || '',
        stripeTransferId: payout.stripeTransferId || null,
        status: payout.status,
      })
      .onConflictDoUpdate({
        target: creatorPayouts.id,
        set: {
          status: payout.status,
          stripeTransferId: payout.stripeTransferId || null,
        },
      });
  } catch (error) {
    console.error('Failed saving creator payout to SQL:', error);
  }
}

export async function savePushSubToSql(sub: {
  endpoint: string;
  username: string;
  uid?: string;
  p256dh: string;
  authKey: string;
  expirationTime?: number | null;
  userAgent?: string;
}): Promise<void> {
  if (!isSqlConfigured() || !sub.endpoint) return;
  try {
    await db
      .insert(pushSubscriptions)
      .values({
        endpoint: sub.endpoint,
        username: sub.username,
        uid: sub.uid || null,
        p256dh: sub.p256dh,
        authKey: sub.authKey,
        expirationTime: sub.expirationTime ?? null,
        userAgent: sub.userAgent || null,
      })
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: {
          username: sub.username,
          uid: sub.uid || null,
          p256dh: sub.p256dh,
          authKey: sub.authKey,
          expirationTime: sub.expirationTime ?? null,
          userAgent: sub.userAgent || null,
        },
      });
  } catch (error) {
    console.error('Failed saving push subscription to SQL:', error);
  }
}

export async function removePushSubFromSql(username: string, endpoint?: string): Promise<void> {
  if (!isSqlConfigured()) return;
  try {
    if (endpoint) {
      await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));
    } else if (username) {
      await db.delete(pushSubscriptions).where(eq(pushSubscriptions.username, username));
    }
  } catch (error) {
    console.error('Failed removing push subscription from SQL:', error);
  }
}

export async function saveErrorEventToSql(evt: {
  source: string;
  level: string;
  message: string;
  stack?: string;
  route?: string;
  userUid?: string;
  userAgent?: string;
}): Promise<void> {
  if (!isSqlConfigured()) return;
  try {
    await db.insert(errorEvents).values({
      source: String(evt.source || 'client').slice(0, 32),
      level: String(evt.level || 'error').slice(0, 16),
      message: String(evt.message || 'Unknown error').slice(0, 1000),
      stack: evt.stack ? String(evt.stack).slice(0, 4000) : null,
      route: evt.route ? String(evt.route).slice(0, 240) : null,
      userUid: evt.userUid ? String(evt.userUid).slice(0, 128) : null,
      userAgent: evt.userAgent ? String(evt.userAgent).slice(0, 240) : null,
    });
  } catch {
    // Avoid recursive error logging loops if telemetry write fails
  }
}

export async function getRecentErrorsFromSql(limit = 40) {
  if (!isSqlConfigured()) return [];
  try {
    return await db
      .select({
        id: errorEvents.id,
        source: errorEvents.source,
        level: errorEvents.level,
        message: errorEvents.message,
        route: errorEvents.route,
        createdAt: errorEvents.createdAt,
      })
      .from(errorEvents)
      .orderBy(desc(errorEvents.id))
      .limit(Math.max(1, Math.min(100, limit)));
  } catch (error) {
    console.error('Failed fetching error telemetry from SQL:', error);
    return [];
  }
}
