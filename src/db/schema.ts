/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  username: text('username').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  avatar: text('avatar').notNull().default('/logo.png'),
  bio: text('bio').notNull().default(''),
  verified: boolean('verified').notNull().default(false),
  planId: text('plan_id').notNull().default('free'),
  stripeConnectAccountId: text('stripe_connect_account_id'),
  stripeConnectOnboarded: boolean('stripe_connect_onboarded').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const posts = pgTable('posts', {
  id: text('id').primaryKey(),
  authorUid: text('author_uid'),
  authorUsername: text('author_username').notNull(),
  type: text('type').notNull(),
  category: text('category').notNull(),
  title: text('title').notNull().default(''),
  caption: text('caption').notNull().default(''),
  mediaUrl: text('media_url'),
  posterUrl: text('poster_url'),
  visibility: text('visibility').notNull().default('public'),
  likesCount: integer('likes_count').notNull().default(0),
  commentsCount: integer('comments_count').notNull().default(0),
  bookmarksCount: integer('bookmarks_count').notNull().default(0),
  sharesCount: integer('shares_count').notNull().default(0),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const stories = pgTable('stories', {
  id: text('id').primaryKey(),
  authorUsername: text('author_username').notNull(),
  mediaUrl: text('media_url').notNull(),
  mediaType: text('media_type').notNull().default('image'),
  caption: text('caption').notNull().default(''),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const paymentTransactions = pgTable('payment_transactions', {
  id: text('id').primaryKey(),
  payerUid: text('payer_uid'),
  payerUsername: text('payer_username').notNull(),
  purpose: text('purpose').notNull(),
  amountEur: doublePrecision('amount_eur').notNull(),
  currency: text('currency').notNull().default('EUR'),
  stripeSessionId: text('stripe_session_id'),
  status: text('status').notNull().default('succeeded'),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const creatorPayouts = pgTable('creator_payouts', {
  id: text('id').primaryKey(),
  creatorUsername: text('creator_username').notNull(),
  amountEur: doublePrecision('amount_eur').notNull(),
  method: text('method').notNull(),
  destinationMasked: text('destination_masked').notNull().default(''),
  stripeTransferId: text('stripe_transfer_id'),
  status: text('status').notNull().default('pending'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const pushSubscriptions = pgTable('push_subscriptions', {
  endpoint: text('endpoint').primaryKey(),
  username: text('username').notNull(),
  uid: text('uid'),
  p256dh: text('p256dh').notNull(),
  authKey: text('auth_key').notNull(),
  expirationTime: doublePrecision('expiration_time'),
  userAgent: text('user_agent'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const errorEvents = pgTable('error_events', {
  id: serial('id').primaryKey(),
  source: text('source').notNull().default('client'),
  level: text('level').notNull().default('error'),
  message: text('message').notNull(),
  stack: text('stack'),
  route: text('route'),
  userUid: text('user_uid'),
  userAgent: text('user_agent'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const kvDocuments = pgTable('kv_documents', {
  docKey: text('doc_key').primaryKey(),
  payload: jsonb('payload').$type<unknown>().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  posts: many(posts),
}));

export const postsRelations = relations(posts, ({ one }) => ({
  author: one(users, {
    fields: [posts.authorUsername],
    references: [users.username],
  }),
}));
