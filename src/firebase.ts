import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  runTransaction,
  Timestamp,
  onSnapshot,
} from 'firebase/firestore';
import {
  getStorage,
  ref as storageRef,
  uploadBytesResumable,
  getDownloadURL,
} from 'firebase/storage';
import firebaseConfig from '../firebase-applet-config.json';
import { UserAccount } from './utils/storage';
import { MediaItem, CommentItem } from './types/feed';
import { GOOGLE_AVATAR } from './utils/avatars';
import {
  AccountGender,
  normalizeGender,
  normalizeHandleInput,
  validateUniqueHandle,
} from './utils/accountValidation';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const cloudStorage = firebaseConfig.storageBucket ? getStorage(app) : null;

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Validate Firestore connection on initial boot
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

function buildSafeTempUsername(displayName: string, email: string | null, uid: string): string {
  const seed = (displayName || email?.split('@')[0] || `user_${uid.slice(0, 6)}`)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '');
  return (seed || `user_${uid.slice(0, 6)}`).slice(0, 30);
}

function timestampToIso(raw: unknown): string | undefined {
  if (!raw) return undefined;
  if (raw instanceof Timestamp) return raw.toDate().toISOString();
  if (typeof (raw as any)?.toDate === 'function') {
    try {
      return (raw as any).toDate().toISOString();
    } catch {
      return undefined;
    }
  }
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  return undefined;
}

export function mapFirebaseUserToAccount(fbUser: User, existing?: Partial<UserAccount>): UserAccount {
  const realName = (existing?.name || fbUser.displayName || fbUser.email?.split('@')[0] || 'Utilisateur').slice(0, 80);
  const username = existing?.username || buildSafeTempUsername(realName, fbUser.email, fbUser.uid);
  const avatar = existing?.avatar || fbUser.photoURL || GOOGLE_AVATAR;

  return {
    id: `google_${fbUser.uid}`,
    firebaseUid: fbUser.uid,
    name: realName,
    username,
    email: fbUser.email || existing?.email || undefined,
    avatar,
    bannerUrl: existing?.bannerUrl || '',
    bio: existing?.bio || '',
    signature: existing?.signature,
    signatureStyle: existing?.signatureStyle || 'neon_amber',
    signatureAccent: existing?.signatureAccent || '#f59e0b',
    personalizationEnabled: existing?.personalizationEnabled ?? true,
    provider: 'google',
    isLoggedIn: true,
    createdAt: existing?.createdAt || new Date().toISOString(),
    followersCount: existing?.followersCount ?? 0,
    gender: normalizeGender(existing?.gender),
    handleLocked: Boolean(existing?.handleLocked),
    displayNameUpdatedAt: existing?.displayNameUpdatedAt,
  };
}

export async function fetchUserProfileFromFirestore(uid: string): Promise<Partial<UserAccount> | null> {
  const fbUser = auth.currentUser;
  if (!fbUser || fbUser.uid !== uid) return null;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      name: typeof d?.displayName === 'string' && d.displayName.trim() ? d.displayName.trim() : undefined,
      username: typeof d?.username === 'string' && d.username.trim() ? d.username.trim() : undefined,
      avatar: typeof d?.avatar === 'string' && d.avatar.trim() ? d.avatar.trim() : undefined,
      bannerUrl: typeof d?.bannerUrl === 'string' ? d.bannerUrl.slice(0, 1000) : '',
      bio: typeof d?.bio === 'string' ? d.bio : '',
      signature: typeof d?.signature === 'string' ? d.signature.slice(0, 64) : undefined,
      signatureStyle: typeof d?.signatureStyle === 'string' ? (d.signatureStyle as any) : undefined,
      signatureAccent: typeof d?.signatureAccent === 'string' ? d.signatureAccent.slice(0, 16) : undefined,
      personalizationEnabled: typeof d?.personalizationEnabled === 'boolean' ? d.personalizationEnabled : true,
      gender: normalizeGender(d?.gender),
      handleLocked: Boolean(d?.handleLocked),
      displayNameUpdatedAt: timestampToIso(d?.displayNameUpdatedAt),
    };
  } catch {
    return null;
  }
}

export async function checkHandleAvailabilityInFirestore(rawHandle: string, currentUid?: string): Promise<boolean> {
  const check = validateUniqueHandle(rawHandle);
  if (!check.valid) return false;
  const clean = check.clean;

  try {
    const handleSnap = await getDoc(doc(db, 'handles', clean));
    if (handleSnap.exists()) {
      const ownerUid = handleSnap.data()?.uid;
      if (!currentUid || ownerUid !== currentUid) {
        return false;
      }
    }
  } catch {
    // fallback to public_profiles query check below
  }

  try {
    const q = query(collection(db, 'public_profiles'), where('username', '==', clean), limit(2));
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      const ownerUid = d.data()?.uid;
      if (!currentUid || ownerUid !== currentUid) {
        return false;
      }
    }
  } catch {
    // tolerate offline/unauthenticated check
  }

  return true;
}

export interface SearchableUserProfile {
  uid: string;
  name: string;
  username: string;
  avatar: string;
  bannerUrl?: string;
  bio: string;
  gender?: AccountGender;
  handleLocked?: boolean;
}

export async function searchPublicProfilesByHandle(rawQuery: string): Promise<SearchableUserProfile[]> {
  const clean = normalizeHandleInput(rawQuery);
  if (!clean) return [];

  try {
    const q = query(
      collection(db, 'public_profiles'),
      where('username', '>=', clean),
      where('username', '<=', `${clean}\uf8ff`),
      orderBy('username'),
      limit(15)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data?.uid || d.id),
        name: String(data?.displayName || data?.username || 'Utilisateur'),
        username: String(data?.username || ''),
        avatar: String(data?.avatar || ''),
        bannerUrl: typeof data?.bannerUrl === 'string' ? data.bannerUrl.slice(0, 1000) : '',
        bio: String(data?.bio || ''),
        gender: normalizeGender(data?.gender),
        handleLocked: Boolean(data?.handleLocked),
      };
    }).filter((u) => Boolean(u.username));
  } catch {
    return [];
  }
}

export async function claimPermanentHandleInFirestore(account: UserAccount): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !account.firebaseUid || fbUser.uid !== account.firebaseUid || !fbUser.emailVerified) {
    return;
  }
  const uid = fbUser.uid;
  const check = validateUniqueHandle(account.username);
  if (!check.valid) {
    throw new Error(check.error || 'Identifiant unique invalide.');
  }
  const cleanHandle = check.clean;
  const handleRef = doc(db, 'handles', cleanHandle);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(handleRef);
      if (snap.exists()) {
        const owner = snap.data()?.uid;
        if (owner !== uid) {
          throw new Error(`L’identifiant @${cleanHandle} est déjà pris.`);
        }
        return;
      }
      tx.set(handleRef, {
        uid,
        handle: cleanHandle,
        createdAt: serverTimestamp(),
      });
    });
  } catch (err: any) {
    if (String(err?.message || '').includes('déjà pris')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `handles/${cleanHandle}`);
  }
}

const inFlightUserSync = new Map<string, Promise<void>>();

export async function syncGoogleUserToFirestore(account: UserAccount): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !account.firebaseUid || fbUser.uid !== account.firebaseUid) return;

  const uid = fbUser.uid;
  const existingTask = inFlightUserSync.get(uid);
  if (existingTask) {
    return existingTask;
  }

  const runSync = async () => {
    try {
      await fbUser.getIdToken();
    } catch {
      // ignore token prefetch errors
    }

    if (!fbUser.emailVerified) return;

    const userRef = doc(db, 'users', uid);
    const pubRef = doc(db, 'public_profiles', uid);
    const displayName = (account.name || fbUser.displayName || 'Utilisateur').trim().slice(0, 80) || 'Utilisateur';
    const rawEmail = (account.email || fbUser.email || '').trim().slice(0, 160);
    if (!rawEmail || rawEmail.length < 3) return;
    const avatar = (account.avatar || fbUser.photoURL || '').slice(0, 1000);
    const bannerUrl = (account.bannerUrl || '').trim().slice(0, 1000);
    const bio = (account.bio || '').slice(0, 240);
    const signature = (account.signature || '').trim().slice(0, 64);
    const signatureStyle =
      account.signatureStyle === 'minimal' ||
      account.signatureStyle === 'neon_amber' ||
      account.signatureStyle === 'editorial' ||
      account.signatureStyle === 'studio_pro'
        ? account.signatureStyle
        : 'neon_amber';
    const signatureAccent = (account.signatureAccent || '#f59e0b').slice(0, 16);
    const personalizationEnabled = account.personalizationEnabled !== false;
    const gender = normalizeGender(account.gender);

    if (account.handleLocked) {
      await claimPermanentHandleInFirestore(account);
    }

    let existingSnapData: Record<string, any> | null = null;
    try {
      const existingSnap = await getDoc(userRef);
      if (!existingSnap.exists()) {
        const cleanUser = account.handleLocked
          ? validateUniqueHandle(account.username).clean
          : buildSafeTempUsername(account.username || displayName, fbUser.email, uid);
        const createPayload: Record<string, any> = {
          uid,
          displayName,
          username: cleanUser,
          handleLocked: Boolean(account.handleLocked),
          email: rawEmail,
          avatar,
          bannerUrl,
          bio,
          signature,
          signatureStyle,
          signatureAccent,
          personalizationEnabled,
          provider: 'google',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (gender) createPayload.gender = gender;
        await setDoc(userRef, createPayload);
      } else {
        existingSnapData = existingSnap.data();
        const wasLocked = Boolean(existingSnapData?.handleLocked);
        const finalUsername = wasLocked
          ? String(existingSnapData?.username)
          : account.handleLocked
          ? validateUniqueHandle(account.username).clean
          : buildSafeTempUsername(account.username || displayName, fbUser.email, uid);
        const finalLocked = wasLocked || Boolean(account.handleLocked);
        const nameChangedAfterLock =
          wasLocked &&
          typeof existingSnapData?.displayName === 'string' &&
          existingSnapData.displayName !== displayName;

        const updatePayload: Record<string, any> = {
          displayName,
          username: finalUsername,
          handleLocked: finalLocked,
          email: rawEmail,
          avatar,
          bannerUrl,
          bio,
          signature,
          signatureStyle,
          signatureAccent,
          personalizationEnabled,
          updatedAt: serverTimestamp(),
        };
        if (gender) {
          updatePayload.gender = gender;
        }
        if (nameChangedAfterLock) {
          updatePayload.displayNameUpdatedAt = serverTimestamp();
        }
        await updateDoc(userRef, updatePayload);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    }

    try {
      const existingPub = await getDoc(pubRef);
      if (!existingPub.exists()) {
        const cleanUser = account.handleLocked
          ? validateUniqueHandle(account.username).clean
          : buildSafeTempUsername(account.username || displayName, fbUser.email, uid);
        const createPub: Record<string, any> = {
          uid,
          displayName,
          username: cleanUser,
          handleLocked: Boolean(account.handleLocked),
          avatar,
          bannerUrl,
          bio,
          signature,
          signatureStyle,
          signatureAccent,
          followersCount: 0,
          followingCount: 0,
          updatedAt: serverTimestamp(),
        };
        if (gender) createPub.gender = gender;
        await setDoc(pubRef, createPub);
      } else {
        const pubPrev = existingPub.data();
        const wasLocked = Boolean(pubPrev?.handleLocked);
        const finalUsername = wasLocked
          ? String(pubPrev?.username)
          : account.handleLocked
          ? validateUniqueHandle(account.username).clean
          : buildSafeTempUsername(account.username || displayName, fbUser.email, uid);
        const finalLocked = wasLocked || Boolean(account.handleLocked);
        const nameChangedAfterLock =
          wasLocked &&
          typeof pubPrev?.displayName === 'string' &&
          pubPrev.displayName !== displayName;

        const updatePub: Record<string, any> = {
          displayName,
          username: finalUsername,
          handleLocked: finalLocked,
          avatar,
          bannerUrl,
          bio,
          signature,
          signatureStyle,
          signatureAccent,
          updatedAt: serverTimestamp(),
        };
        if (gender) {
          updatePub.gender = gender;
        }
        if (nameChangedAfterLock) {
          updatePub.displayNameUpdatedAt = serverTimestamp();
        }
        await updateDoc(pubRef, updatePub);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `public_profiles/${uid}`);
    }
  };

  const task = runSync().finally(() => {
    inFlightUserSync.delete(uid);
  });
  inFlightUserSync.set(uid, task);
  return task;
}

export async function signInWithGoogle(): Promise<UserAccount> {
  const credential = await signInWithPopup(auth, googleProvider);
  const fbUser = credential.user;
  try {
    await fbUser.getIdToken(true);
  } catch {
    // continue with existing token
  }
  const existingProfile = await fetchUserProfileFromFirestore(fbUser.uid);
  const account = mapFirebaseUserToAccount(fbUser, existingProfile || undefined);
  await syncGoogleUserToFirestore(account);
  return account;
}

export async function signOutFromFirebase(): Promise<void> {
  await signOut(auth);
}

export async function syncFollowToFirestore(
  followerUid: string,
  targetUsername: string,
  shouldFollow: boolean
): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || fbUser.uid !== followerUid || !fbUser.emailVerified) return;

  const cleanTarget = targetUsername.trim().replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 50);
  if (!cleanTarget) return;
  const safeFollowSuffix = cleanTarget.replace(/[^a-zA-Z0-9_-]/g, '_');
  const followId = `${followerUid}__${safeFollowSuffix}`.slice(0, 128);
  const followRef = doc(db, 'follows', followId);

  try {
    if (shouldFollow) {
      await setDoc(followRef, {
        followerUid,
        targetUsername: cleanTarget,
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(followRef);
    }
  } catch (error) {
    handleFirestoreError(
      error,
      shouldFollow ? OperationType.CREATE : OperationType.DELETE,
      `follows/${followId}`
    );
  }
}

export async function fetchFollowingFromFirestore(followerUid: string): Promise<string[]> {
  const fbUser = auth.currentUser;
  if (!fbUser || fbUser.uid !== followerUid) return [];

  try {
    await fbUser.getIdToken();
  } catch {
    // ignore
  }

  const path = 'follows';
  try {
    const q = query(collection(db, path), where('followerUid', '==', followerUid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => String(d.data()?.targetUsername || '').trim())
      .filter(Boolean);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchSubscriptionFromFirestore(
  uid: string
): Promise<{
  schemaVersion: number;
  plan: 'free' | 'plus' | 'studio';
  quotaDate: string;
  gamesUsedToday: number;
  appsUsedToday: number;
  filtersUsedToday: number;
  postsUsedToday: number;
  referralBonusCreations?: number;
  resetEpoch?: number;
} | null> {
  const fbUser = auth.currentUser;
  if (!fbUser || fbUser.uid !== uid) return null;

  try {
    await fbUser.getIdToken();
  } catch {
    // ignore
  }

  const path = `subscriptions/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'subscriptions', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    const plan = d?.plan === 'plus' || d?.plan === 'studio' ? d.plan : 'free';
    const resetEpoch = typeof d?.resetEpoch === 'number' && Number.isFinite(d.resetEpoch) ? Math.max(0, Math.floor(d.resetEpoch)) : 0;
    const referralBonusCreations = typeof d?.referralBonusCreations === 'number' && Number.isFinite(d.referralBonusCreations)
      ? Math.max(0, Math.min(300, Math.floor(d.referralBonusCreations)))
      : 0;
    return {
      schemaVersion: 3,
      plan,
      quotaDate: String(d?.quotaDate || ''),
      gamesUsedToday: Number(d?.gamesUsedToday) || 0,
      appsUsedToday: Number(d?.appsUsedToday) || 0,
      filtersUsedToday: Number(d?.filtersUsedToday) || 0,
      postsUsedToday: Number(d?.postsUsedToday) || 0,
      referralBonusCreations,
      ...(resetEpoch > 0 ? { resetEpoch } : {}),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function syncSubscriptionToFirestore(
  uid: string,
  state: {
    plan: 'free' | 'plus' | 'studio';
    quotaDate: string;
    gamesUsedToday: number;
    appsUsedToday?: number;
    filtersUsedToday: number;
    postsUsedToday: number;
    referralBonusCreations?: number;
    resetEpoch?: number;
  }
): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || fbUser.uid !== uid || !fbUser.emailVerified) return;

  try {
    await fbUser.getIdToken();
  } catch {
    // ignore
  }

  const now = new Date();
  const fallbackDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const rawDate = String(state.quotaDate || '').slice(0, 10);
  const safeQuotaDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(rawDate) ? rawDate : fallbackDate;

  const path = `subscriptions/${uid}`;
  const plan = state.plan === 'plus' || state.plan === 'studio' ? state.plan : 'free';
  const resetEpoch = Math.max(0, Math.floor(Number(state.resetEpoch) || 0));
  const referralBonusCreations = Math.max(0, Math.min(300, Math.floor(Number(state.referralBonusCreations) || 0)));
  const payload = {
    uid,
    plan,
    adsDisabled: plan === 'studio',
    quotaDate: safeQuotaDate,
    gamesUsedToday: Math.max(0, Math.min(1000, Math.floor(state.gamesUsedToday || 0))),
    appsUsedToday: Math.max(0, Math.min(1000, Math.floor(state.appsUsedToday || 0))),
    filtersUsedToday: Math.max(0, Math.min(1000, Math.floor(state.filtersUsedToday || 0))),
    postsUsedToday: Math.max(0, Math.min(1000, Math.floor(state.postsUsedToday || 0))),
    referralBonusCreations,
    resetEpoch,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'subscriptions', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function sanitizeFirestoreId(raw: string, fallbackPrefix = 'id'): string {
  const clean = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return clean || `${fallbackPrefix}_${Date.now()}`;
}

export async function getFirebaseIdToken(): Promise<string | null> {
  const fbUser = auth.currentUser;
  if (!fbUser) return null;
  try {
    return await fbUser.getIdToken();
  } catch {
    return null;
  }
}

export function buildCanonicalChatId(uidOrHandleA: string, uidOrHandleB: string): string {
  const a = sanitizeFirestoreId(uidOrHandleA, 'u').slice(0, 56);
  const b = sanitizeFirestoreId(uidOrHandleB, 'u').slice(0, 56);
  return [a, b].sort().join('__').slice(0, 120);
}

function buildCompactPayloadJson(post: MediaItem): string | undefined {
  const extra: Record<string, any> = {
    tags: Array.isArray(post.tags) ? post.tags.slice(0, 12) : [],
    audio: post.audio,
    gameType: post.gameType,
    aiCreator: post.aiCreator,
    filmDurationMinutes: post.filmDurationMinutes,
    filmDirector: post.filmDirector,
    filmYear: post.filmYear,
    filmSynopsis: post.filmSynopsis,
    customGameConfig: post.customGameConfig,
    customAppConfig: post.customAppConfig,
    customFilterConfig: post.customFilterConfig,
    gameOrFilmMeta: post.gameOrFilmMeta,
    musicAlbumMeta: post.musicAlbumMeta,
    presentationMeta: post.presentationMeta,
    gifMeta: post.gifMeta,
    filterApplied: post.filterApplied,
    textContent: post.textContent,
    textGradient: post.textGradient,
    textVibe: post.textVibe,
    audioUrl: post.audioUrl,
    duration: post.duration,
    ...(Array.isArray(post.imageUrls) && post.imageUrls.length > 0 ? { imageUrls: post.imageUrls.slice(0, 20) } : {}),
    allowComments: post.allowComments !== false,
    allowRemix: post.allowRemix !== false,
    ...(post.remixedFrom ? { remixedFrom: post.remixedFrom } : {}),
  };
  try {
    const serialized = JSON.stringify(extra);
    if (serialized.length <= 115000) return serialized;
    // Strip large customHtml if customGameConfig or customAppConfig pushes payload over 115 KB
    if (extra.customGameConfig && typeof extra.customGameConfig === 'object') {
      const { customHtml: _omitHtml, proceduralHtml: _omit, ...restGame } = extra.customGameConfig;
      extra.customGameConfig = restGame;
    }
    if (extra.customAppConfig && typeof extra.customAppConfig === 'object') {
      const { customHtml: _omitAppHtml, proceduralHtml: _omitApp, ...restApp } = extra.customAppConfig;
      extra.customAppConfig = restApp;
    }
    const lighter = JSON.stringify(extra);
    if (lighter.length <= 115000) return lighter;
    if (extra.presentationMeta && Array.isArray(extra.presentationMeta.slides)) {
      extra.presentationMeta = {
        ...extra.presentationMeta,
        slides: extra.presentationMeta.slides.map((s: any) => {
          if (!s?.canvas) return s;
          if (s.canvas.renderedImageUrl) {
            return {
              ...s,
              canvas: {
                widthPt: s.canvas.widthPt,
                heightPt: s.canvas.heightPt,
                renderedImageUrl: s.canvas.renderedImageUrl,
                sourceFormat: s.canvas.sourceFormat,
                elements: [],
              },
            };
          }
          return {
            ...s,
            canvas: {
              ...s.canvas,
              elements: Array.isArray(s.canvas.elements)
                ? s.canvas.elements.slice(0, 24).map((el: any) => ({
                    id: el.id,
                    kind: el.kind,
                    x: Math.round(el.x),
                    y: Math.round(el.y),
                    w: Math.round(el.w),
                    h: Math.round(el.h),
                    shapeType: el.shapeType,
                    ...(el.fillColor ? { fillColor: el.fillColor } : {}),
                    ...(el.borderColor ? { borderColor: el.borderColor } : {}),
                    ...(el.imageUrl ? { imageUrl: el.imageUrl } : {}),
                    ...(el.paragraphs ? { paragraphs: el.paragraphs.slice(0, 12) } : {}),
                    ...(el.tableRows ? { tableRows: el.tableRows.slice(0, 8) } : {}),
                  }))
                : [],
            },
          };
        }),
      };
      const compactPpt = JSON.stringify(extra);
      if (compactPpt.length <= 115000) return compactPpt;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export async function syncPostToFirestore(post: MediaItem): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const postId = sanitizeFirestoreId(post.id, 'post');
  const postRef = doc(db, 'posts', postId);
  const cleanUsername =
    String(post.author?.username || 'creator')
      .replace(/[^a-zA-Z0-9_.-]/g, '_')
      .slice(0, 50) || 'creator';

  const visibility =
    post.visibility === 'private' ||
    post.visibility === 'friends' ||
    post.visibility === 'subscribers'
      ? post.visibility
      : 'public';

  const validFirestoreTypes = new Set([
    'video',
    'photo',
    'audio_track',
    'presentation',
    'playable_game',
    'playable_app',
    'text_post',
    'gif',
  ]);
  const validFirestoreCategories = new Set([
    'films',
    'videos',
    'images',
    'gifs',
    'music',
    'games',
    'apps',
    'camera',
    'powerpoint',
    'ads',
  ]);
  const rawType = String(post.type || '') === 'text' ? 'text_post' : String(post.type || 'photo');
  const safeType = validFirestoreTypes.has(rawType) ? rawType : 'photo';
  const rawCategory = String(post.category || 'videos');
  const safeCategory = validFirestoreCategories.has(rawCategory) ? rawCategory : 'videos';

  const incomingAuthorUid = String(post.author?.authorUid || '').trim();
  const isDifferentAuthorUid = Boolean(incomingAuthorUid && incomingAuthorUid !== fbUser.uid);

  const basePayload: Record<string, any> = {
    id: postId,
    type: safeType,
    category: safeCategory,
    visibility,
    title: String(post.title || '').slice(0, 160),
    caption: String(post.caption || '').slice(0, 500),
    authorUid: incomingAuthorUid || fbUser.uid,
    authorUsername: cleanUsername,
    authorName: String(post.author?.name || cleanUsername || 'Créateur').slice(0, 80),
    authorAvatar: String(post.author?.avatar || '').slice(0, 1000),
    mediaUrl: (() => {
      const m = String(post.mediaUrl || '').trim();
      const p = String(post.posterUrl || '').trim();
      if (m && !m.startsWith('blob:') && !(m.startsWith('data:') && m.length > 2000)) {
        return m.slice(0, 2000);
      }
      if (p && !p.startsWith('blob:') && !(p.startsWith('data:') && p.length > 2000)) {
        return p.slice(0, 2000);
      }
      return '';
    })(),
    likes: Math.max(0, Math.floor(Number(post.likes) || 0)),
    commentsCount: Math.max(0, Math.floor(Number(post.commentsCount) || 0)),
    bookmarksCount: Math.max(0, Math.floor(Number(post.bookmarksCount) || 0)),
    sharesCount: Math.max(0, Math.floor(Number(post.sharesCount) || 0)),
    views: Math.max(0, Math.floor(Number(post.views) || 0)),
    updatedAt: serverTimestamp(),
  };

  if (
    post.posterUrl &&
    !post.posterUrl.startsWith('blob:') &&
    !(post.posterUrl.startsWith('data:') && post.posterUrl.length > 2000)
  ) {
    basePayload.posterUrl = post.posterUrl.slice(0, 2000);
  }
  const payloadJson = buildCompactPayloadJson(post);
  if (payloadJson) {
    basePayload.payloadJson = payloadJson;
  }

  try {
    const existing = await getDoc(postRef);
    if (!existing.exists()) {
      // Never create a Firestore document claiming ownership of another user's post
      if (isDifferentAuthorUid) return;
      await setDoc(postRef, {
        ...basePayload,
        createdAt: serverTimestamp(),
      });
    } else if (existing.data()?.authorUid === fbUser.uid) {
      await updateDoc(postRef, {
        title: basePayload.title,
        visibility: basePayload.visibility,
        authorName: basePayload.authorName,
        authorUsername: basePayload.authorUsername,
        authorAvatar: basePayload.authorAvatar,
        likes: basePayload.likes,
        commentsCount: basePayload.commentsCount,
        bookmarksCount: basePayload.bookmarksCount,
        sharesCount: basePayload.sharesCount,
        views: basePayload.views,
        ...(payloadJson ? { payloadJson } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // tolerant cloud sync (offline / rules / guest)
  }
}

export async function fetchPostsFromFirestore(maxCount = 300): Promise<MediaItem[]> {
  try {
    const q = query(
      collection(db, 'posts'),
      where('visibility', '==', 'public'),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    const cleanMediaStr = (val: unknown): string => {
      const s = String(val || '').trim();
      if (!s) return '';
      if (s.startsWith('data:') && s.length === 2000) return '';
      return s;
    };
    const items = snap.docs.map((d) => {
      const data = d.data() || {};
      let parsedExtra: Record<string, any> = {};
      if (typeof data.payloadJson === 'string' && data.payloadJson.trim()) {
        try {
          parsedExtra = JSON.parse(data.payloadJson);
        } catch {
          parsedExtra = {};
        }
      }
      return {
        id: String(data.id || d.id),
        type: data.type || 'photo',
        category: data.category || 'films',
        visibility: data.visibility || 'public',
        title: String(data.title || ''),
        caption: String(data.caption || ''),
        tags: Array.isArray(parsedExtra.tags) ? parsedExtra.tags : [],
        author: {
          authorUid: String(data.authorUid || ''),
          name: String(data.authorName || data.authorUsername || 'Créateur'),
          username: String(data.authorUsername || 'creator'),
          avatar: String(data.authorAvatar || ''),
          verified: true,
        },
        mediaUrl: cleanMediaStr(data.mediaUrl),
        posterUrl: typeof data.posterUrl === 'string' ? cleanMediaStr(data.posterUrl) || undefined : undefined,
        audio: parsedExtra.audio || {
          id: `aud_${d.id}`,
          title: String(data.title || 'Audio original'),
          artist: String(data.authorName || data.authorUsername || 'Créateur'),
          soundType: 'ambient',
        },
        gameType: parsedExtra.gameType,
        aiCreator: parsedExtra.aiCreator,
        filmDurationMinutes: parsedExtra.filmDurationMinutes,
        filmDirector: parsedExtra.filmDirector,
        filmYear: parsedExtra.filmYear,
        filmSynopsis: parsedExtra.filmSynopsis,
        customGameConfig: parsedExtra.customGameConfig,
        customAppConfig: parsedExtra.customAppConfig,
        customFilterConfig: parsedExtra.customFilterConfig,
        gameOrFilmMeta: parsedExtra.gameOrFilmMeta,
        musicAlbumMeta: parsedExtra.musicAlbumMeta,
        presentationMeta: parsedExtra.presentationMeta,
        gifMeta: parsedExtra.gifMeta,
        filterApplied: parsedExtra.filterApplied,
        textContent: parsedExtra.textContent,
        textGradient: parsedExtra.textGradient,
        textVibe: parsedExtra.textVibe,
        audioUrl: parsedExtra.audioUrl,
        duration: parsedExtra.duration,
        ...(Array.isArray(parsedExtra.imageUrls) && parsedExtra.imageUrls.length > 0 ? { imageUrls: parsedExtra.imageUrls } : {}),
        allowComments: parsedExtra.allowComments !== false,
        allowRemix: parsedExtra.allowRemix !== false,
        isUserUploaded: true,
        likes: Math.max(0, Number(data.likes) || 0),
        commentsCount: Math.max(0, Number(data.commentsCount) || 0),
        bookmarksCount: Math.max(0, Number(data.bookmarksCount) || 0),
        sharesCount: Math.max(0, Number(data.sharesCount) || 0),
        views: Math.max(0, Number(data.views) || 0),
        comments: [],
        createdAt: timestampToIso(data.createdAt) || new Date().toISOString(),
      } as MediaItem;
    });
    return items.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  } catch (err) {
    console.warn('Firestore fetchPostsFromFirestore fallback:', err);
    return [];
  }
}

export async function updatePostEngagementInFirestore(
  postId: string,
  counts: {
    likes?: number;
    commentsCount?: number;
    bookmarksCount?: number;
    sharesCount?: number;
    views?: number;
  }
): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;
  const cleanId = sanitizeFirestoreId(postId, 'post');
  try {
    const payload: Record<string, any> = { updatedAt: serverTimestamp() };
    if (typeof counts.likes === 'number') payload.likes = Math.max(0, Math.floor(counts.likes));
    if (typeof counts.commentsCount === 'number') {
      payload.commentsCount = Math.max(0, Math.floor(counts.commentsCount));
    }
    if (typeof counts.bookmarksCount === 'number') {
      payload.bookmarksCount = Math.max(0, Math.floor(counts.bookmarksCount));
    }
    if (typeof counts.sharesCount === 'number') {
      payload.sharesCount = Math.max(0, Math.floor(counts.sharesCount));
    }
    if (typeof counts.views === 'number') payload.views = Math.max(0, Math.floor(counts.views));
    await updateDoc(doc(db, 'posts', cleanId), payload);
  } catch {
    // ignore if post only exists locally or not yet synced
  }
}

export async function deletePostFromFirestore(postId: string): Promise<boolean> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return false;
  const cleanId = sanitizeFirestoreId(postId, 'post');
  try {
    await deleteDoc(doc(db, 'posts', cleanId));
    return true;
  } catch {
    return false;
  }
}

export async function deleteCommentFromFirestore(postId: string, commentId: string): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;
  const cleanPostId = sanitizeFirestoreId(postId, 'post');
  const cleanCommentId = sanitizeFirestoreId(commentId, 'cmt');
  try {
    await deleteDoc(doc(db, 'posts', cleanPostId, 'comments', cleanCommentId));
  } catch {
    // ignore
  }
}

export async function addCommentToFirestore(
  postId: string,
  comment: CommentItem
): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;
  const cleanPostId = sanitizeFirestoreId(postId, 'post');
  const cleanCommentId = sanitizeFirestoreId(comment.id, 'cmt');
  const cleanUsername =
    String(comment.author?.username || 'user')
      .replace(/[^a-zA-Z0-9_.-]/g, '_')
      .slice(0, 50) || 'user';

  const payload: Record<string, any> = {
    id: cleanCommentId,
    postId: cleanPostId,
    authorUid: fbUser.uid,
    authorUsername: cleanUsername,
    authorName: String(comment.author?.name || cleanUsername || 'Utilisateur').slice(0, 80),
    authorAvatar: String(comment.author?.avatar || '').slice(0, 1000),
    text: String(comment.text || '').slice(0, 1000),
    createdAt: serverTimestamp(),
  };

  if (comment.mediaUrl && comment.mediaUrl.length <= 2000 && !comment.mediaUrl.startsWith('blob:')) {
    payload.mediaUrl = comment.mediaUrl;
    if (comment.mediaType === 'gif' || comment.mediaType === 'image') {
      payload.mediaType = comment.mediaType;
    }
  }

  if (!payload.text && !payload.mediaUrl) return;

  try {
    await setDoc(doc(db, 'posts', cleanPostId, 'comments', cleanCommentId), payload);
  } catch {
    // resilient local fallback
  }
}

export async function fetchCommentsFromFirestore(postId: string): Promise<CommentItem[]> {
  const cleanPostId = sanitizeFirestoreId(postId, 'post');
  try {
    const q = query(
      collection(db, 'posts', cleanPostId, 'comments'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() || {};
      return {
        id: String(data.id || d.id),
        author: {
          name: String(data.authorName || data.authorUsername || 'Utilisateur'),
          username: String(data.authorUsername || 'user'),
          avatar: String(data.authorAvatar || ''),
        },
        text: String(data.text || ''),
        mediaUrl: typeof data.mediaUrl === 'string' ? data.mediaUrl : undefined,
        mediaType: data.mediaType === 'gif' || data.mediaType === 'image' ? data.mediaType : undefined,
        timestamp: timestampToIso(data.createdAt) || 'Récemment',
        likes: 0,
      };
    });
  } catch {
    return [];
  }
}

export function subscribeCommentsFromFirestore(
  postId: string,
  onComments: (comments: CommentItem[]) => void
): () => void {
  const cleanPostId = sanitizeFirestoreId(postId, 'post');
  const path = `posts/${cleanPostId}/comments`;
  const q = query(
    collection(db, 'posts', cleanPostId, 'comments'),
    orderBy('createdAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: CommentItem[] = snap.docs.map((d) => {
        const data = d.data() || {};
        return {
          id: String(data.id || d.id),
          author: {
            name: String(data.authorName || data.authorUsername || 'Utilisateur'),
            username: String(data.authorUsername || 'user'),
            avatar: String(data.authorAvatar || ''),
          },
          text: String(data.text || ''),
          mediaUrl: typeof data.mediaUrl === 'string' ? data.mediaUrl : undefined,
          mediaType: data.mediaType === 'gif' || data.mediaType === 'image' ? data.mediaType : undefined,
          timestamp: timestampToIso(data.createdAt) || 'Récemment',
          likes: 0,
        };
      });
      onComments(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // tolerant fallback to Express API + WS comments
      }
    }
  );
}

export interface FirestoreChatMessage {
  id: string;
  senderUid: string;
  senderUsername: string;
  text: string;
  createdAt: string;
}

export function subscribeChatMessagesFirestore(
  chatId: string,
  participantUids: [string, string],
  _participantUsernames: [string, string],
  onMessages: (messages: FirestoreChatMessage[]) => void
): () => void {
  const fbUser = auth.currentUser;
  if (!fbUser || !participantUids.includes(fbUser.uid)) {
    return () => {};
  }
  const cleanChatId = sanitizeFirestoreId(chatId, 'chat');
  const q = query(
    collection(db, 'chats', cleanChatId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data() || {};
        return {
          id: String(data.id || d.id),
          senderUid: String(data.senderUid || ''),
          senderUsername: String(data.senderUsername || ''),
          text: String(data.text || ''),
          createdAt: timestampToIso(data.createdAt) || new Date().toISOString(),
        };
      });
      onMessages(list);
    },
    () => {
      // suppress permission errors when chat room does not exist yet
    }
  );
}

export async function sendChatMessageFirestore(
  chatId: string,
  participantUids: [string, string],
  participantUsernames: [string, string],
  senderUsername: string,
  text: string
): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;
  if (!participantUids.includes(fbUser.uid)) return;

  const cleanChatId = sanitizeFirestoreId(chatId, 'chat');
  const cleanText = String(text || '').trim().slice(0, 2000);
  if (!cleanText) return;

  const cleanSender =
    String(senderUsername || 'user')
      .replace(/[^a-zA-Z0-9_.-]/g, '_')
      .slice(0, 50) || 'user';

  const chatRef = doc(db, 'chats', cleanChatId);
  try {
    const existing = await getDoc(chatRef);
    if (!existing.exists()) {
      await setDoc(chatRef, {
        chatId: cleanChatId,
        participantUids,
        participantUsernames,
        lastMessageText: cleanText.slice(0, 500),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(chatRef, {
        lastMessageText: cleanText.slice(0, 500),
        updatedAt: serverTimestamp(),
      });
    }

    const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    await setDoc(doc(db, 'chats', cleanChatId, 'messages', msgId), {
      id: msgId,
      senderUid: fbUser.uid,
      senderUsername: cleanSender,
      text: cleanText,
      createdAt: serverTimestamp(),
    });
  } catch {
    // resilient fallback via WS & REST
  }
}

export interface GameScoreEntry {
  postId: string;
  uid: string;
  username: string;
  displayName: string;
  avatar?: string;
  score: number;
  updatedAt: string;
}

export async function submitGameScoreToFirestore(
  postId: string,
  account: UserAccount,
  score: number
): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const cleanPostId = sanitizeFirestoreId(postId, 'game');
  const scoreId = `${cleanPostId}__${fbUser.uid}`.slice(0, 128);
  const cleanScore = Math.max(0, Math.min(10000000, Math.floor(score)));
  const cleanUsername =
    String(account.username || 'player')
      .replace(/[^a-zA-Z0-9_.-]/g, '_')
      .slice(0, 50) || 'player';
  const cleanDisplayName = String(account.name || cleanUsername || 'Joueur').slice(0, 80);

  const scoreRef = doc(db, 'game_scores', scoreId);
  try {
    const existing = await getDoc(scoreRef);
    if (!existing.exists()) {
      await setDoc(scoreRef, {
        postId: cleanPostId,
        uid: fbUser.uid,
        username: cleanUsername,
        displayName: cleanDisplayName,
        avatar: String(account.avatar || '').slice(0, 1000),
        score: cleanScore,
        updatedAt: serverTimestamp(),
      });
    } else {
      const prevScore = Number(existing.data()?.score) || 0;
      if (cleanScore >= prevScore) {
        await updateDoc(scoreRef, {
          score: cleanScore,
          displayName: cleanDisplayName,
          avatar: String(account.avatar || '').slice(0, 1000),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch {
    // ignore score sync errors
  }
}

export async function fetchGameLeaderboardFromFirestore(
  postId: string,
  topN = 15
): Promise<GameScoreEntry[]> {
  const cleanPostId = sanitizeFirestoreId(postId, 'game');
  try {
    const q = query(
      collection(db, 'game_scores'),
      where('postId', '==', cleanPostId),
      orderBy('score', 'desc'),
      limit(topN)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() || {};
      return {
        postId: String(data.postId || cleanPostId),
        uid: String(data.uid || ''),
        username: String(data.username || 'joueur'),
        displayName: String(data.displayName || data.username || 'Joueur'),
        avatar: typeof data.avatar === 'string' ? data.avatar : undefined,
        score: Math.max(0, Number(data.score) || 0),
        updatedAt: timestampToIso(data.updatedAt) || new Date().toISOString(),
      };
    });
  } catch {
    return [];
  }
}

export interface SafetyReportItem {
  id: string;
  reporterUid: string;
  reporterUsername: string;
  targetType: 'post' | 'comment' | 'chat_user';
  targetId: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
}

export async function submitSafetyReportToFirestore(input: {
  reporterUsername: string;
  targetType: 'post' | 'comment' | 'chat_user';
  targetId: string;
  reason: string;
}): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;

  const reportId = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const cleanReporter =
    String(input.reporterUsername || 'user')
      .replace(/[^a-zA-Z0-9_.-]/g, '_')
      .slice(0, 50) || 'user';
  const cleanReason = String(input.reason || 'Signalement').trim().slice(0, 400);
  if (cleanReason.length < 3) return;

  try {
    await setDoc(doc(db, 'reports', reportId), {
      id: reportId,
      reporterUid: fbUser.uid,
      reporterUsername: cleanReporter,
      targetType: input.targetType,
      targetId: String(input.targetId || '').slice(0, 128),
      reason: cleanReason,
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch {
    // REST moderation endpoint remains fallback
  }
}

export async function fetchSafetyReportsAdminFromFirestore(): Promise<SafetyReportItem[]> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return [];
  try {
    const q = query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() || {};
      return {
        id: String(data.id || d.id),
        reporterUid: String(data.reporterUid || ''),
        reporterUsername: String(data.reporterUsername || ''),
        targetType: data.targetType || 'post',
        targetId: String(data.targetId || ''),
        reason: String(data.reason || ''),
        status: data.status || 'open',
        createdAt: timestampToIso(data.createdAt) || new Date().toISOString(),
      };
    });
  } catch {
    return [];
  }
}

export async function resolveSafetyReportAdminFromFirestore(
  reportId: string,
  status: 'resolved' | 'dismissed'
): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;
  try {
    await updateDoc(doc(db, 'reports', sanitizeFirestoreId(reportId, 'rep')), { status });
  } catch {
    // ignore
  }
}

export async function syncNotificationToFirestore(
  recipientUid: string,
  notif: {
    id?: string;
    type: 'email_code' | 'friend_request' | 'friend_accepted' | 'follower' | 'like' | 'comment' | 'system';
    title: string;
    message: string;
    friendUsername?: string;
  }
): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;
  const cleanRecipient = sanitizeFirestoreId(recipientUid, 'u');
  const notifId = sanitizeFirestoreId(
    notif.id || `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    'notif'
  );
  const payload: Record<string, any> = {
    id: notifId,
    recipientUid: cleanRecipient,
    senderUid: fbUser.uid,
    type: notif.type,
    title: String(notif.title || 'Notification').slice(0, 120),
    message: String(notif.message || '').slice(0, 400) || 'Nouvelle activité',
    read: false,
    createdAt: serverTimestamp(),
  };
  if (notif.friendUsername) {
    const cleanFriend = notif.friendUsername.replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 50);
    if (cleanFriend) payload.friendUsername = cleanFriend;
  }
  try {
    await setDoc(doc(db, 'notifications', notifId), payload);
  } catch {
    // ignore
  }
}

export async function fetchNotificationsFromFirestore(uid: string): Promise<
  Array<{
    id: string;
    type: 'email_code' | 'friend_request' | 'friend_accepted' | 'follower' | 'like' | 'system';
    title: string;
    message: string;
    friendUsername?: string;
    timestamp: string;
    read: boolean;
  }>
> {
  const fbUser = auth.currentUser;
  if (!fbUser || fbUser.uid !== uid) return [];
  try {
    const q = query(
      collection(db, 'notifications'),
      where('recipientUid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() || {};
      const rawType = String(data.type || 'system');
      const mappedType =
        rawType === 'comment'
          ? 'like'
          : (rawType as 'email_code' | 'friend_request' | 'friend_accepted' | 'follower' | 'like' | 'system');
      return {
        id: String(data.id || d.id),
        type: mappedType,
        title: String(data.title || 'MultiScroll'),
        message: String(data.message || ''),
        friendUsername: typeof data.friendUsername === 'string' ? data.friendUsername : undefined,
        timestamp: timestampToIso(data.createdAt) || 'Récemment',
        read: Boolean(data.read),
      };
    });
  } catch {
    return [];
  }
}

export async function syncUserPreferencesToFirestore(
  uid: string,
  prefs: {
    personalizationEnabled: boolean;
    lang?: string;
    signature?: string;
    signatureStyle?: string;
    signatureAccent?: string;
    watchProgressJson?: string;
  }
): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || fbUser.uid !== uid || !fbUser.emailVerified) return;
  try {
    const ref = doc(db, 'user_preferences', uid);
    const prevSnap = await getDoc(ref).catch(() => null);
    const prevData = prevSnap && prevSnap.exists() ? prevSnap.data() || {} : {};

    let prevSeriesBackup: Record<string, any> | null = null;
    if (typeof prevData.watchProgressJson === 'string' && prevData.watchProgressJson.trim()) {
      try {
        const prevParsed = JSON.parse(prevData.watchProgressJson);
        if (prevParsed && typeof prevParsed.__seriesBackup === 'object' && prevParsed.__seriesBackup) {
          prevSeriesBackup = prevParsed.__seriesBackup;
        }
      } catch {
        prevSeriesBackup = null;
      }
    }

    const payload: Record<string, any> = {
      uid,
      personalizationEnabled: Boolean(prefs.personalizationEnabled),
      updatedAt: serverTimestamp(),
    };
    if (prefs.lang) payload.lang = prefs.lang.slice(0, 8);
    if (typeof prefs.signature === 'string') payload.signature = prefs.signature.slice(0, 64);
    if (
      prefs.signatureStyle === 'minimal' ||
      prefs.signatureStyle === 'neon_amber' ||
      prefs.signatureStyle === 'editorial' ||
      prefs.signatureStyle === 'studio_pro'
    ) {
      payload.signatureStyle = prefs.signatureStyle;
    }
    if (prefs.signatureAccent) payload.signatureAccent = prefs.signatureAccent.slice(0, 16);
    if (prefs.watchProgressJson && prefs.watchProgressJson.length <= 63000) {
      let mergedWatchJson = prefs.watchProgressJson;
      if (prevSeriesBackup) {
        try {
          const nextParsed = JSON.parse(prefs.watchProgressJson);
          if (nextParsed && typeof nextParsed === 'object' && !Array.isArray(nextParsed)) {
            const nextSb = nextParsed.__seriesBackup;
            const prevDate = String(prevSeriesBackup.lastCompletedLocalDate || '');
            const nextDate = String(nextSb?.lastCompletedLocalDate || '');
            const keepPrev =
              !nextSb ||
              prevDate > nextDate ||
              (prevDate === nextDate &&
                (Number(prevSeriesBackup.streakCount) || 0) > (Number(nextSb.streakCount) || 0));
            if (keepPrev) {
              nextParsed.__seriesBackup = prevSeriesBackup;
              const reserialized = JSON.stringify(nextParsed);
              if (reserialized.length <= 63000) {
                mergedWatchJson = reserialized;
              }
            }
          }
        } catch {
          // keep provided JSON if unparseable
        }
      }
      payload.watchProgressJson = mergedWatchJson;
    } else if (typeof prevData.watchProgressJson === 'string' && prevData.watchProgressJson.length <= 63000) {
      payload.watchProgressJson = prevData.watchProgressJson;
    }
    await setDoc(ref, payload, { merge: true });
  } catch {
    // resilient local + Express fallback
  }
}

export interface FirestoreSeriesBackupRecord {
  streakCount: number;
  bestStreak: number;
  lastCompletedLocalDate: string;
  edge5FreezeCount?: number;
  consecutiveFreezeRecoveries?: number;
  cleanActiveStreak?: number;
  backupToken?: string;
}

export async function syncSeriesBackupToFirestore(
  uid: string,
  backup: FirestoreSeriesBackupRecord
): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || fbUser.uid !== uid || !fbUser.emailVerified) return;
  if (!backup.lastCompletedLocalDate || backup.streakCount <= 0) return;
  try {
    const ref = doc(db, 'user_preferences', uid);
    const snap = await getDoc(ref);
    const prevData = snap.exists() ? snap.data() || {} : {};
    let parsedWatch: Record<string, any> = {};
    if (typeof prevData.watchProgressJson === 'string' && prevData.watchProgressJson.trim()) {
      try {
        const parsed = JSON.parse(prevData.watchProgressJson);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          parsedWatch = parsed;
        }
      } catch {
        parsedWatch = {};
      }
    }
    parsedWatch.__seriesBackup = {
      streakCount: Math.max(0, Math.floor(backup.streakCount)),
      bestStreak: Math.max(0, Math.floor(backup.bestStreak)),
      lastCompletedLocalDate: String(backup.lastCompletedLocalDate).slice(0, 10),
      edge5FreezeCount: Math.max(0, Math.floor(backup.edge5FreezeCount || 0)),
      consecutiveFreezeRecoveries: Math.max(0, Math.floor(backup.consecutiveFreezeRecoveries || 0)),
      cleanActiveStreak: Math.max(0, Math.floor(backup.cleanActiveStreak || 0)),
      backupToken: String(backup.backupToken || '').slice(0, 64),
    };
    const serialized = JSON.stringify(parsedWatch);
    if (serialized.length > 63000) return;

    const payload: Record<string, any> = {
      uid,
      personalizationEnabled:
        typeof prevData.personalizationEnabled === 'boolean' ? prevData.personalizationEnabled : true,
      watchProgressJson: serialized,
      updatedAt: serverTimestamp(),
    };
    if (typeof prevData.lang === 'string' && prevData.lang.length <= 8) payload.lang = prevData.lang;
    if (typeof prevData.signature === 'string' && prevData.signature.length <= 64) {
      payload.signature = prevData.signature;
    }
    if (
      prevData.signatureStyle === 'minimal' ||
      prevData.signatureStyle === 'neon_amber' ||
      prevData.signatureStyle === 'editorial' ||
      prevData.signatureStyle === 'studio_pro'
    ) {
      payload.signatureStyle = prevData.signatureStyle;
    }
    if (typeof prevData.signatureAccent === 'string' && prevData.signatureAccent.length <= 16) {
      payload.signatureAccent = prevData.signatureAccent;
    }
    await setDoc(ref, payload);
  } catch {
    // resilient local + Express fallback
  }
}

export async function fetchSeriesBackupFromFirestore(
  uid: string
): Promise<FirestoreSeriesBackupRecord | null> {
  const fbUser = auth.currentUser;
  if (!fbUser || fbUser.uid !== uid) return null;
  try {
    const snap = await getDoc(doc(db, 'user_preferences', uid));
    if (!snap.exists()) return null;
    const data = snap.data() || {};
    if (typeof data.watchProgressJson !== 'string' || !data.watchProgressJson.trim()) return null;
    const parsed = JSON.parse(data.watchProgressJson);
    const sb = parsed?.__seriesBackup;
    if (!sb || typeof sb !== 'object') return null;
    const streakCount = Math.max(0, Math.floor(Number(sb.streakCount) || 0));
    const lastCompletedLocalDate = String(sb.lastCompletedLocalDate || '').slice(0, 10);
    if (!streakCount || !/^\d{4}-\d{2}-\d{2}$/.test(lastCompletedLocalDate)) return null;
    return {
      streakCount,
      bestStreak: Math.max(streakCount, Math.floor(Number(sb.bestStreak) || 0)),
      lastCompletedLocalDate,
      edge5FreezeCount: Math.max(0, Math.floor(Number(sb.edge5FreezeCount) || 0)),
      consecutiveFreezeRecoveries: Math.max(0, Math.floor(Number(sb.consecutiveFreezeRecoveries) || 0)),
      cleanActiveStreak: Math.max(0, Math.floor(Number(sb.cleanActiveStreak) || 0)),
      backupToken: typeof sb.backupToken === 'string' ? sb.backupToken : '',
    };
  } catch {
    return null;
  }
}

export interface FirestoreAdRecord {
  id: string;
  advertiserUid: string;
  advertiserEmail: string;
  brandName: string;
  title: string;
  description: string;
  ctaLabel: string;
  videoUrl: string;
  websiteUrl: string;
  budgetEur: number;
  durationDays: number;
  estimatedPlayers: number;
  estimatedPlayersPerDay: number;
  status: 'active' | 'ended';
  transactionId: string;
  expiresAt: string;
  createdAt: string;
}

export async function syncAdToFirestore(ad: {
  id: string;
  brandName: string;
  title: string;
  description?: string;
  ctaLabel: string;
  videoUrl: string;
  websiteUrl: string;
  budgetEur: number;
  durationDays: number;
  estimatedPlayers?: number;
  estimatedPlayersPerDay?: number;
  transactionId?: string;
  expiresAt: string;
}): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;
  const adId = sanitizeFirestoreId(ad.id, 'ad');
  const videoUrl = String(ad.videoUrl || '').slice(0, 2000);
  if (!videoUrl || videoUrl.startsWith('blob:')) return;

  const payload = {
    id: adId,
    advertiserUid: fbUser.uid,
    advertiserEmail: String(fbUser.email || 'advertiser@multiscroll.app').slice(0, 160),
    brandName: String(ad.brandName || 'Partenaire').trim().slice(0, 80) || 'Partenaire',
    title: String(ad.title || 'Campagne MultiScroll').trim().slice(0, 160) || 'Campagne MultiScroll',
    description: String(ad.description || '').trim().slice(0, 400),
    ctaLabel: String(ad.ctaLabel || 'Découvrir').trim().slice(0, 60) || 'Découvrir',
    videoUrl,
    websiteUrl: String(ad.websiteUrl || 'https://multiscroll.app').trim().slice(0, 2000),
    budgetEur: Math.max(5, Math.min(100000, Number(ad.budgetEur) || 5)),
    durationDays: Math.max(1, Math.min(90, Math.round(Number(ad.durationDays) || 7))),
    estimatedPlayers: Math.max(0, Math.round(Number(ad.estimatedPlayers) || 0)),
    estimatedPlayersPerDay: Math.max(0, Math.round(Number(ad.estimatedPlayersPerDay) || 0)),
    status: 'active',
    transactionId: String(ad.transactionId || `tx_ad_${adId}`).slice(0, 160),
    expiresAt: String(ad.expiresAt || new Date(Date.now() + 7 * 86400000).toISOString()).slice(0, 40),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'ads', adId), payload);
  } catch {
    // Express /api/ads remains authoritative fallback
  }
}

export async function fetchAdsFromFirestore(maxCount = 40): Promise<FirestoreAdRecord[]> {
  try {
    const q = query(
      collection(db, 'ads'),
      where('status', '==', 'active'),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() || {};
        return {
          id: String(data.id || d.id),
          advertiserUid: String(data.advertiserUid || ''),
          advertiserEmail: String(data.advertiserEmail || ''),
          brandName: String(data.brandName || 'Partenaire'),
          title: String(data.title || 'Campagne sponsorisée'),
          description: String(data.description || ''),
          ctaLabel: String(data.ctaLabel || 'Découvrir'),
          videoUrl: String(data.videoUrl || ''),
          websiteUrl: String(data.websiteUrl || 'https://multiscroll.app'),
          budgetEur: Math.max(5, Number(data.budgetEur) || 5),
          durationDays: Math.max(1, Number(data.durationDays) || 7),
          estimatedPlayers: Math.max(0, Number(data.estimatedPlayers) || 0),
          estimatedPlayersPerDay: Math.max(0, Number(data.estimatedPlayersPerDay) || 0),
          status: (data.status === 'ended' ? 'ended' : 'active') as 'active' | 'ended',
          transactionId: String(data.transactionId || ''),
          expiresAt: String(data.expiresAt || new Date(Date.now() + 86400000).toISOString()),
          createdAt: timestampToIso(data.createdAt) || new Date().toISOString(),
        };
      })
      .filter((ad) => new Date(ad.expiresAt).getTime() > Date.now());
  } catch {
    return [];
  }
}

let cloudStorageUnavailableForSession = false;

export function isFirebaseStorageReady(): boolean {
  return Boolean(cloudStorage && !cloudStorageUnavailableForSession && auth.currentUser?.emailVerified);
}

/**
 * Uploads a media Blob/File to Firebase Cloud Storage with CDN cache headers.
 * Returns null gracefully if user is guest or Storage rules block direct client writes
 * so the caller transparently falls back to the Express chunked CDN uploader.
 */
export async function uploadFileToFirebaseStorage(
  file: File | Blob,
  folder: 'uploads' | 'avatars' | 'posters' | 'audio' | 'videos' = 'uploads',
  filename?: string,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal
): Promise<{ url: string; storagePath: string; size: number } | null> {
  const fbUser = auth.currentUser;
  if (!cloudStorage || cloudStorageUnavailableForSession || !fbUser || !fbUser.emailVerified) {
    return null;
  }

  const rawName = filename || (file instanceof File ? file.name : `media_${Date.now()}.bin`);
  const safeName =
    rawName
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(-80) || `media_${Date.now()}`;
  const objectPath = `users/${fbUser.uid}/${folder}/${Date.now()}_${safeName}`;
  const objRef = storageRef(cloudStorage, objectPath);

  return new Promise((resolve) => {
    let settled = false;
    const finish = (val: { url: string; storagePath: string; size: number } | null) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', onAbort);
      resolve(val);
    };

    const task = uploadBytesResumable(objRef, file, {
      contentType: file.type || 'application/octet-stream',
      cacheControl: 'public, max-age=31536000, immutable',
    });

    const onAbort = () => {
      try {
        task.cancel();
      } catch {
        // ignore cancel failure
      }
      finish(null);
    };

    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener('abort', onAbort, { once: true });

    // Short watchdog in case Storage bucket isn't initialized yet on the project
    const stallWatchdog = window.setTimeout(() => {
      if (!settled) {
        cloudStorageUnavailableForSession = true;
        try {
          task.cancel();
        } catch {
          // ignore
        }
        finish(null);
      }
    }, 12000);

    let gotFirstProgress = false;
    task.on(
      'state_changed',
      (snap) => {
        if (!gotFirstProgress && snap.bytesTransferred > 0) {
          gotFirstProgress = true;
          window.clearTimeout(stallWatchdog);
        }
        if (snap.totalBytes > 0) {
          const pct = Math.min(99, Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
          onProgress?.(pct);
        }
      },
      (err: any) => {
        window.clearTimeout(stallWatchdog);
        const code = String(err?.code || '');
        if (
          code === 'storage/unauthorized' ||
          code === 'storage/bucket-not-found' ||
          code === 'storage/project-not-found' ||
          code === 'storage/unknown'
        ) {
          cloudStorageUnavailableForSession = true;
        }
        finish(null);
      },
      async () => {
        window.clearTimeout(stallWatchdog);
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          onProgress?.(100);
          finish({ url, storagePath: objectPath, size: file.size });
        } catch {
          finish(null);
        }
      }
    );
  });
}

/**
 * Deletes the signed-in user's personal records, authored posts, stories, follows,
 * and preferences from Firestore in support of RGPD Art. 17 right-to-erasure.
 */
export async function deleteUserCloudAccountData(uid: string): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || fbUser.uid !== uid) return;

  try {
    const myPostsSnap = await getDocs(
      query(collection(db, 'posts'), where('authorUid', '==', uid), limit(200))
    );
    await Promise.allSettled(myPostsSnap.docs.map((d) => deleteDoc(d.ref)));
  } catch {
    // continue deletion
  }

  try {
    const myStoriesSnap = await getDocs(
      query(collection(db, 'stories'), where('authorUid', '==', uid), limit(100))
    );
    await Promise.allSettled(myStoriesSnap.docs.map((d) => deleteDoc(d.ref)));
  } catch {
    // continue deletion
  }

  try {
    const myFollowsSnap = await getDocs(
      query(collection(db, 'follows'), where('followerUid', '==', uid), limit(250))
    );
    await Promise.allSettled(myFollowsSnap.docs.map((d) => deleteDoc(d.ref)));
  } catch {
    // continue deletion
  }

  try {
    const myNotifsSnap = await getDocs(
      query(collection(db, 'notifications'), where('recipientUid', '==', uid), limit(100))
    );
    await Promise.allSettled(myNotifsSnap.docs.map((d) => deleteDoc(d.ref)));
  } catch {
    // continue deletion
  }

  await Promise.allSettled([
    deleteDoc(doc(db, 'user_preferences', uid)),
    deleteDoc(doc(db, 'users', uid)),
  ]);
}

