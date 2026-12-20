# Security Specification — MultiScroll Firebase Integration

## 1. Data Invariants
1. **Identity & Email Verification**: All writes (`create`, `update`, `delete`) require a verified Google Firebase Auth user (`request.auth != null && request.auth.token.email_verified == true`). Guests have zero write access.
2. **PII Isolation**: `/users/{userId}` contains `email` and is readable/writable strictly by `request.auth.uid == userId`. Collection listing (`allow list`) on `/users` is permanently denied. Public profile info resides separately in `/public_profiles/{userId}` without `email`.
3. **Permanent Unique Handles (`/handles/{handle}`)**:
   - Every handle reservation document ID must match `^[a-z0-9][a-z0-9_-]{3,28}[a-z0-9]$` (minimum 5 characters, strictly > 4).
   - Once created (`create` only), `/handles/{handle}` cannot be updated or deleted (`allow update, delete: if false`).
   - Once `handleLocked == true` on `/users/{userId}` or `/public_profiles/{userId}`, `username` and `handleLocked` are strictly immutable forever.
4. **14-Day Display Name Cooldown**: Once `handleLocked == true`, modifying `displayName` requires `request.time >= existing().displayNameUpdatedAt + duration.value(14, 'd')` (when `displayNameUpdatedAt` already exists) and `incoming().displayNameUpdatedAt == request.time`.
5. **Gender Integrity**: Optional `gender` must strictly belong to `['male', 'female', 'unspecified']`.
6. **Immutable Ownership & Timestamps**: `uid`, `followerUid`, `provider`, `authorUid`, `reporterUid`, `senderUid`, and `createdAt` cannot be modified after creation. `createdAt` on create and `updatedAt` on update must strictly equal `request.time`.
7. **Strict Field Allowlisting & Sizes**: Every entity validates `hasAll` and `hasOnly`, rejects shadow/extra fields, enforces `isValidId(id)` (`^[a-zA-Z0-9_-]+$`, `<= 128`), and bounds all string lengths.
8. **Follow & Subscription Ownership**: Only `followerUid == request.auth.uid` can create, read, list, or delete follow documents in `/follows/{followId}`. Only owner UID can read/write `/subscriptions/{userId}`.
9. **Posts Visibility & Safe Engagement (`/posts/{postId}`)**:
   - Public posts (`visibility == 'public'`) are readable by any visitor; private/friends/subscribers posts are readable only by `authorUid == request.auth.uid` or `isAdmin()` (or `subscribers`/`friends` via server-verified delivery).
   - Post creation enforces `authorUid == request.auth.uid`. Non-owners cannot mutate `title`, `mediaUrl`, `visibility`, or `authorUid` — they may only update numeric engagement counters (`likes`, `commentsCount`, `bookmarksCount`, `sharesCount`, `views`, `updatedAt`).
   - Post deletion is restricted strictly to `authorUid == request.auth.uid` or `isAdmin()`.
10. **Chats & Notifications Participant Isolation (`/chats/{chatId}`, `/notifications/{notificationId}`)**:
    - Direct message rooms and messages are accessible and writable strictly when `request.auth.uid in participantUids` (`size == 2`).
    - Notifications are readable, updatable, and deletable strictly by `recipientUid == request.auth.uid`.
11. **Game Leaderboards (`/game_scores/{scoreId}`)**:
    - Scores are bounded integers (`0..10000000`), writable only for `uid == request.auth.uid`, and never regress below an already-recorded personal best (`incoming().score >= existing().score`).
12. **Owner-Only Moderation Queue (`/reports/{reportId}`)**:
    - Verified users can create open safety reports with `reporterUid == request.auth.uid` and `status == 'open'`.
    - Reading, listing, resolving, dismissing, or deleting reports is strictly restricted to `isAdmin()` (`email_verified == true && email == 'akselibessaten1@gmail.com'`).
13. **Global Paid Ads (`/ads/{adId}`)**:
    - Active ads (`status == 'active'`) are readable by all visitors so everyone receives paid ads according to their subscription plan cadence.
    - Ad creation requires `isEmailVerified()`, `advertiserUid == request.auth.uid`, valid `transactionId`, `budgetEur >= 5`, and `durationDays` (`1..90`). Only the advertiser or `isAdmin()` can delete an ad.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Write**: Guest creates `/users/guest_123`, `/posts/post_1`, or `/reports/rep_1` (`request.auth == null`).
2. **Unverified Email Write**: Auth user with `token.email_verified == false` writes any document.
3. **Identity Spoofing on Create**: User `alice` creates `/users/bob`, `/posts/p1` with `authorUid: "bob"`, or `/reports/r1` with `reporterUid: "bob"`.
4. **Short / Invalid Handle Reservation**: Creating `/handles/alex` (<= 4 chars) -> rejected by `isValidLockedHandle`.
5. **Chat Room Eavesdropping / Hijack**: User `eve` reads `/chats/alice__bob/messages/m1` where `eve` is not in `participantUids`.
6. **Non-Admin Moderation Queue Read / Status Forgery**: Regular user `bob` tries to list `/reports` or update `status: 'dismissed'` on `/reports/r1`.
7. **Post Content Tampering by Non-Author**: User `bob` updates `title` or `mediaUrl` on `alice`'s post `/posts/p1`.
8. **Score Manipulation / Negative Score**: User `bob` sets `/game_scores/g1__bob` with `uid: "alice"`, `score: -50`, or `score: 999999999`.
9. **PII Cross-User Read / Collection Scrape**: User `alice` reads `/users/bob` or lists `/users` -> denied.
10. **Shadow Field Injection**: User `alice` adds `{ "isAdmin": true }` to `/users/alice` or `/posts/p1` -> rejected by `hasOnly`.
11. **Spoofed Client Timestamp**: User `alice` passes a custom past `createdAt` or `updatedAt` instead of `request.time`.
12. **Resource Exhaustion**: Sending oversized strings (>160 chars title, >1000 chars comment, >120k payloadJson) -> rejected by `.size()` upper bounds.
