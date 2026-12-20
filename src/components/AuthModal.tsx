/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  ShieldCheck,
  Check,
  LogOut,
  ArrowRight,
  AlertCircle,
  Eye,
  Heart,
  MessageCircle,
  Sparkles,
  UserPlus,
  Loader2,
  Save,
  Lock,
  Clock,
  Trash2,
  CheckCircle2,
} from 'lucide-react';
import { UserAccount, storage, DEFAULT_GUEST } from '../utils/storage';
import { sound } from '../utils/audioEngine';
import { AVATAR_PRESETS, sanitizeAvatar } from '../utils/avatars';
import { SupportedLang, translate, translateVars } from '../utils/i18n';
import { PrivacyPolicyModal } from './PrivacyPolicyModal';
import { isOwnerAccount } from '../utils/postClassification';
import {
  AccountGender,
  getDisplayNameCooldownStatus,
  normalizeGender,
  normalizeHandleInput,
  validateDisplayName,
  validateUniqueHandle,
} from '../utils/accountValidation';
import {
  checkHandleAvailabilityInFirestore,
  signInWithGoogle,
  signOutFromFirebase,
  syncGoogleUserToFirestore,
} from '../firebase';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserAccount;
  onUpdateUser: (account: UserAccount) => void;
  onPurgePosts?: () => void;
  currentLang?: SupportedLang;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onUpdateUser,
  onPurgePosts,
  currentLang = 'fr',
}) => {
  const isCurrentlyConnected =
    currentUser.isLoggedIn && currentUser.provider !== 'guest';

  const existingHandleValid = validateUniqueHandle(currentUser.username || '').valid;
  const needsOnboardingSetup =
    isCurrentlyConnected &&
    (!currentUser.handleLocked || !normalizeGender(currentUser.gender) || !existingHandleValid);

  const [isLoadingGoogle, setIsLoadingGoogle] = useState<boolean>(false);
  const [isSavingProfile, setIsSavingProfile] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string>('');
  const [successNotice, setSuccessNotice] = useState<string>('');
  const [isPrivacyPolicyOpen, setIsPrivacyPolicyOpen] = useState<boolean>(false);

  const [pseudoName, setPseudoName] = useState<string>(currentUser.name || '');
  const [pseudoHandle, setPseudoHandle] = useState<string>(currentUser.username || '');
  const [pseudoBio, setPseudoBio] = useState<string>(currentUser.bio || '');
  const [selectedGender, setSelectedGender] = useState<AccountGender | ''>(
    normalizeGender(currentUser.gender) || ''
  );
  const [selectedAvatar, setSelectedAvatar] = useState<string>(
    sanitizeAvatar(currentUser.avatar, currentUser.provider)
  );

  // Live uniqueness check state for handle during initial setup
  const [handleCheckState, setHandleCheckState] = useState<{
    status: 'idle' | 'checking' | 'available' | 'invalid' | 'taken';
    message: string;
  }>({ status: 'idle', message: '' });

  useEffect(() => {
    if (isOpen) {
      setAuthError('');
      setSuccessNotice('');
      setPseudoName(
        currentUser.provider === 'guest' ? '' : currentUser.name || ''
      );
      setPseudoHandle(
        currentUser.provider === 'guest'
          ? ''
          : currentUser.handleLocked
          ? currentUser.username || ''
          : normalizeHandleInput(currentUser.username || '')
      );
      setPseudoBio(
        currentUser.provider === 'guest' ? '' : currentUser.bio || ''
      );
      setSelectedGender(normalizeGender(currentUser.gender) || '');
      setSelectedAvatar(
        sanitizeAvatar(currentUser.avatar, currentUser.provider)
      );
    }
  }, [isOpen, currentUser]);

  // Debounced live uniqueness & validity check when user is choosing their permanent handle
  useEffect(() => {
    if (!isOpen || !isCurrentlyConnected || currentUser.handleLocked) {
      return;
    }

    const raw = pseudoHandle.trim();
    if (!raw) {
      setHandleCheckState({
        status: 'invalid',
        message: translate(currentLang, 'authHandlePickPrompt'),
      });
      return;
    }

    const localCheck = validateUniqueHandle(raw);
    if (!localCheck.valid) {
      setHandleCheckState({
        status: 'invalid',
        message: localCheck.error || translate(currentLang, 'authHandleInvalid'),
      });
      return;
    }

    let cancelled = false;
    setHandleCheckState({
      status: 'checking',
      message: translateVars(currentLang, 'authCheckingHandle', { handle: localCheck.clean }),
    });

    const timer = setTimeout(async () => {
      try {
        const uidParam = currentUser.firebaseUid || currentUser.id || '';
        const [apiRes, fbAvailable] = await Promise.all([
          fetch(
            `/api/users/check-handle?handle=${encodeURIComponent(localCheck.clean)}&uid=${encodeURIComponent(uidParam)}`
          )
            .then((r) => (r.ok ? r.json() : { available: true }))
            .catch(() => ({ available: true })),
          checkHandleAvailabilityInFirestore(localCheck.clean, currentUser.firebaseUid).catch(() => true),
        ]);

        if (cancelled) return;
        if (apiRes && apiRes.valid === false) {
          setHandleCheckState({
            status: 'invalid',
            message: apiRes.error || translate(currentLang, 'authHandleInvalid'),
          });
          return;
        }
        const isFree = (apiRes?.available !== false) && fbAvailable;
        if (!isFree) {
          setHandleCheckState({
            status: 'taken',
            message: apiRes?.error || translateVars(currentLang, 'authHandleTaken', { handle: localCheck.clean }),
          });
        } else {
          setHandleCheckState({
            status: 'available',
            message: translateVars(currentLang, 'authHandleAvail', { handle: localCheck.clean }),
          });
        }
      } catch {
        if (!cancelled) {
          setHandleCheckState({
            status: 'available',
            message: translateVars(currentLang, 'authHandleReady', { handle: localCheck.clean }),
          });
        }
      }
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [pseudoHandle, isOpen, isCurrentlyConnected, currentUser.handleLocked, currentUser.firebaseUid, currentUser.id, currentLang]);

  if (!isOpen) return null;

  const getLocalizedGenderMeta = (gender?: AccountGender | null) => {
    const g = normalizeGender(gender);
    const suffix = g === 'male' ? 'male' : g === 'female' ? 'female' : 'unspec';
    return {
      creatorRole: translate(currentLang, `genderCreator_${suffix}`),
      connectedLabel: translate(currentLang, `genderConnected_${suffix}`),
      friendRole: translate(currentLang, `genderFriend_${suffix}`),
      readySentence: translate(currentLang, `genderReady_${suffix}`),
      pronoun: translate(currentLang, `genderPronoun_${suffix}`),
      shortBadge: translate(currentLang, `genderBadge_${suffix}`),
    };
  };

  const cooldownStatus = getDisplayNameCooldownStatus(currentUser.displayNameUpdatedAt);
  const canEditDisplayName = needsOnboardingSetup || cooldownStatus.allowed;
  const activeGenderMeta = getLocalizedGenderMeta(
    normalizeGender(selectedGender || currentUser.gender)
  );

  const handleGoogleLogin = async () => {
    setIsLoadingGoogle(true);
    setAuthError('');
    setSuccessNotice('');
    sound.playSFX('laser');

    try {
      const account = await signInWithGoogle();
      storage.saveUserAccount(account);
      onUpdateUser(account);
      sound.playSFX('levelup');

      const alreadyComplete =
        Boolean(account.handleLocked) &&
        Boolean(normalizeGender(account.gender)) &&
        validateUniqueHandle(account.username).valid;

      if (alreadyComplete) {
        const gMeta = getLocalizedGenderMeta(account.gender);
        setSuccessNotice(
          translateVars(currentLang, 'authGoogleConnectedAs', {
            connected: gMeta.connectedLabel,
            name: account.name,
            username: account.username,
          })
        );
        setTimeout(() => {
          setSuccessNotice('');
          onClose();
        }, 750);
      } else {
        setSuccessNotice(translate(currentLang, 'authGoogleLinkedNext'));
      }
    } catch (err: any) {
      sound.playSFX('wasted');
      const code = err?.code || '';
      const msg = String(err?.message || '');
      if (code === 'auth/popup-closed-by-user') {
        setAuthError(translate(currentLang, 'authErrPopupClosed'));
      } else if (code === 'auth/popup-blocked') {
        setAuthError(translate(currentLang, 'authErrPopupBlocked'));
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(translate(currentLang, 'authErrUnauthDomain'));
      } else if (msg.includes('Missing or insufficient permissions') || msg.includes('PERMISSION_DENIED')) {
        setAuthError(translate(currentLang, 'authErrFsPerm'));
      } else {
        setAuthError(msg || translate(currentLang, 'authErrGoogleGeneric'));
      }
    } finally {
      setIsLoadingGoogle(false);
    }
  };

  const handleContinueAsGuest = () => {
    sound.playSFX('laser');
    storage.saveUserAccount(DEFAULT_GUEST);
    onUpdateUser(DEFAULT_GUEST);
    onClose();
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setSuccessNotice('');

    const nameCheck = validateDisplayName(pseudoName);
    if (!nameCheck.valid) {
      setAuthError(nameCheck.error || translate(currentLang, 'errDisplayNameInvalid'));
      return;
    }

    const chosenGender = normalizeGender(selectedGender);
    if (!chosenGender) {
      setAuthError(translate(currentLang, 'authErrSelectGender'));
      return;
    }

    // If handle already locked, disallow modifying handle and check 14-day cooldown on display name
    const isLockingNow = !currentUser.handleLocked;
    let finalHandle = currentUser.username;

    if (isLockingNow) {
      const handleCheck = validateUniqueHandle(pseudoHandle);
      if (!handleCheck.valid) {
        setAuthError(handleCheck.error || translate(currentLang, 'authHandleInvalid'));
        return;
      }
      finalHandle = handleCheck.clean;
    } else if (nameCheck.clean !== currentUser.name && !cooldownStatus.allowed) {
      const dateStr = cooldownStatus.nextAllowedDate
        ? cooldownStatus.nextAllowedDate.toLocaleDateString(currentLang)
        : '';
      setAuthError(
        translateVars(currentLang, 'errDisplayNameCooldown', {
          days: cooldownStatus.daysRemaining,
          datePart: dateStr ? ` (${dateStr})` : '',
        })
      );
      return;
    }

    setIsSavingProfile(true);

    try {
      if (isLockingNow) {
        const fbFree = await checkHandleAvailabilityInFirestore(
          finalHandle,
          currentUser.firebaseUid
        ).catch(() => true);
        if (!fbFree) {
          setAuthError(translateVars(currentLang, 'authErrHandleTakenPick', { handle: finalHandle }));
          setIsSavingProfile(false);
          return;
        }
      }

      const apiRes = await fetch('/api/users/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: currentUser.firebaseUid || currentUser.id,
          id: currentUser.id,
          name: nameCheck.clean,
          username: finalHandle,
          avatar: selectedAvatar || sanitizeAvatar(currentUser.avatar, 'google'),
          bio: pseudoBio.trim().slice(0, 240),
          gender: chosenGender,
          lockHandle: true,
        }),
      });
      const apiData = await apiRes.json().catch(() => null);
      if (!apiRes.ok) {
        setAuthError(apiData?.error || translate(currentLang, 'authErrSaveProfile'));
        setIsSavingProfile(false);
        return;
      }

      const nameChangedAfterLock = !isLockingNow && nameCheck.clean !== currentUser.name;
      const nextDisplayNameUpdatedAt =
        apiData?.user?.displayNameUpdatedAt ||
        (nameChangedAfterLock ? new Date().toISOString() : currentUser.displayNameUpdatedAt);

      const updated: UserAccount = {
        ...currentUser,
        name: nameCheck.clean,
        username: apiData?.user?.username || finalHandle,
        bio: pseudoBio.trim().slice(0, 240),
        avatar: selectedAvatar || sanitizeAvatar(currentUser.avatar, 'google'),
        gender: chosenGender,
        handleLocked: true,
        ...(nextDisplayNameUpdatedAt ? { displayNameUpdatedAt: nextDisplayNameUpdatedAt } : {}),
      };

      try {
        await syncGoogleUserToFirestore(updated);
      } catch (err: any) {
        const msg = String(err?.message || '');
        if (msg.includes('déjà pris') || msg.toLowerCase().includes('already taken')) {
          setAuthError(msg);
          setIsSavingProfile(false);
          return;
        }
      }

      storage.saveUserAccount(updated);
      onUpdateUser(updated);
      sound.playSFX('levelup');
      const gMeta = getLocalizedGenderMeta(chosenGender);
      setSuccessNotice(
        isLockingNow
          ? translateVars(currentLang, 'authAccountValidatedToast', {
              ready: gMeta.readySentence,
              username: updated.username,
            })
          : translateVars(currentLang, 'authProfileUpdatedRoleToast', { role: gMeta.creatorRole })
      );
      if (isLockingNow) {
        setTimeout(() => {
          setSuccessNotice('');
          onClose();
        }, 900);
      }
    } catch (err: any) {
      setAuthError(err?.message || translate(currentLang, 'authErrSaveAccount'));
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleLogOut = async () => {
    sound.playSFX('laser');
    try {
      await signOutFromFirebase();
    } catch {
      // Proceed cleanly even if Firebase session was already cleared
    }
    storage.saveUserAccount(DEFAULT_GUEST);
    onUpdateUser(DEFAULT_GUEST);
    setSuccessNotice(translate(currentLang, 'authLoggedOutGuestToast'));
  };

  const avatarChoices = Array.from(
    new Set([currentUser.avatar, ...AVATAR_PRESETS].filter(Boolean))
  ).slice(0, 8);

  const genderOptions: Array<{
    id: AccountGender;
    title: string;
    subtitle: string;
    example: string;
  }> = [
    {
      id: 'male',
      title: translate(currentLang, 'genderMaleLabel'),
      subtitle: translate(currentLang, 'genderMaleSub'),
      example: translate(currentLang, 'genderMaleExample'),
    },
    {
      id: 'female',
      title: translate(currentLang, 'genderFemaleLabel'),
      subtitle: translate(currentLang, 'genderFemaleSub'),
      example: translate(currentLang, 'genderFemaleExample'),
    },
    {
      id: 'unspecified',
      title: translate(currentLang, 'genderUnspecLabel'),
      subtitle: translate(currentLang, 'genderUnspecSub'),
      example: translate(currentLang, 'genderUnspecExample'),
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none animate-fadeIn overflow-hidden"
      onClick={() => {
        if (!needsOnboardingSetup) onClose();
      }}
    >
      <div
        className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-950 border-0 rounded-none p-5 sm:p-8 text-left overflow-y-auto flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/logo.png"
              alt="MultiScroll"
              className="w-9 h-9 rounded-2xl object-contain shadow-lg shadow-orange-500/20 border border-orange-500/30 shrink-0 multiscroll-logo-adaptive p-0.5"
            />
            <div className="min-w-0">
              <h3 className="font-bold text-white text-base truncate">
                {needsOnboardingSetup
                  ? translate(currentLang, 'authFinishAccountTitle')
                  : isCurrentlyConnected
                  ? `${translate(currentLang, 'accountBtn')} · ${activeGenderMeta.creatorRole}`
                  : translate(currentLang, 'authTitle')}
              </h3>
              <p className="text-[11px] text-orange-300/90 truncate">
                {needsOnboardingSetup
                  ? translate(currentLang, 'authFinishAccountSub')
                  : isCurrentlyConnected
                  ? `${currentUser.name} · @${currentUser.username}`
                  : translate(currentLang, 'authSubtitle')}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label={translate(currentLang, 'close')}
            className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Notices */}
        {successNotice && (
          <div className="mt-4 p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{successNotice}</span>
          </div>
        )}

        {authError && (
          <div className="mt-4 p-3 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-medium flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
            <span>{authError}</span>
          </div>
        )}

        {/* LOGGED OUT VIEW: MANDATORY GOOGLE AUTH OR READ-ONLY GUEST */}
        {!isCurrentlyConnected && (
          <div className="mt-4 space-y-4">
            <div className="p-4 rounded-2xl bg-gradient-to-br from-orange-500/15 via-neutral-900 to-black border border-orange-500/30 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-orange-300">
                <ShieldCheck className="w-4 h-4 text-orange-400" />
                <span>{translate(currentLang, 'authCreateOpenGoogle')}</span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                {translate(currentLang, 'authGoogleIntro')}
              </p>
              <div className="grid grid-cols-2 gap-1.5 pt-1 text-[10px] text-slate-200">
                <div className="flex items-center gap-1.5 bg-black/40 px-2.5 py-1.5 rounded-xl border border-white/10">
                  <Heart className="w-3.5 h-3.5 text-orange-400" />
                  <span>{translate(currentLang, 'authFeatLikeSave')}</span>
                </div>
                <div className="flex items-center gap-1.5 bg-black/40 px-2.5 py-1.5 rounded-xl border border-white/10">
                  <MessageCircle className="w-3.5 h-3.5 text-orange-400" />
                  <span>{translate(currentLang, 'authFeatComment')}</span>
                </div>
                <div className="flex items-center gap-1.5 bg-black/40 px-2.5 py-1.5 rounded-xl border border-white/10">
                  <UserPlus className="w-3.5 h-3.5 text-orange-400" />
                  <span>{translate(currentLang, 'authFeatFriends')}</span>
                </div>
                <div className="flex items-center gap-1.5 bg-black/40 px-2.5 py-1.5 rounded-xl border border-white/10">
                  <Sparkles className="w-3.5 h-3.5 text-orange-400" />
                  <span>{translate(currentLang, 'authFeatCreatePub')}</span>
                </div>
              </div>
            </div>

            {/* Real Firebase Google Sign-In Button */}
            <button
              type="button"
              disabled={isLoadingGoogle}
              onClick={handleGoogleLogin}
              className="w-full py-3.5 px-4 rounded-2xl bg-white hover:bg-slate-100 disabled:opacity-60 text-neutral-950 font-bold text-xs flex items-center justify-between shadow-xl shadow-orange-500/15 transition-all cursor-pointer active:scale-98 group"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center shrink-0 border border-slate-200">
                  {isLoadingGoogle ? (
                    <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
                  ) : (
                    <svg className="w-5 h-5" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                      />
                    </svg>
                  )}
                </div>
                <div className="text-left">
                  <div className="font-bold text-sm">
                    {isLoadingGoogle
                      ? translate(currentLang, 'authGoogleConnecting')
                      : translate(currentLang, 'authGoogleSignIn')}
                  </div>
                  <div className="text-[10px] text-slate-600 font-medium">
                    {translate(currentLang, 'authGoogleSub')}
                  </div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-neutral-700 group-hover:translate-x-0.5 transition-transform" />
            </button>

            {/* Guest Mode Notice & Button */}
            <div className="p-3.5 rounded-2xl bg-neutral-900 border border-white/10 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
                <Eye className="w-4 h-4 text-slate-400" />
                <span>{translate(currentLang, 'authGuestContinueTitle')}</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                {translate(currentLang, 'authGuestContinueDesc')}
              </p>
              <button
                type="button"
                onClick={handleContinueAsGuest}
                className="w-full py-2.5 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                {translate(currentLang, 'authWatchGuestBtn')}
              </button>
            </div>
          </div>
        )}

        {/* LOGGED IN GOOGLE VIEW (Onboarding or Profile Management) */}
        {isCurrentlyConnected && (
          <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
            {/* Active Identity Summary Card: Display Name above, permanent @handle underneath */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-orange-500/15 via-neutral-900 to-black border border-orange-500/30 flex items-center gap-3.5">
              <div className="relative shrink-0">
                <img
                  src={sanitizeAvatar(selectedAvatar, currentUser.provider)}
                  alt={currentUser.name}
                  className="w-16 h-16 rounded-full object-cover border-2 border-orange-400 shadow-md bg-neutral-950"
                />
                <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase bg-orange-500 text-black">
                  {activeGenderMeta.pronoun}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <h4 className="text-sm font-extrabold text-white truncate">
                    {pseudoName.trim() || currentUser.name}
                  </h4>
                  <ShieldCheck className="w-4 h-4 text-orange-400 shrink-0" />
                </div>
                <p className="text-xs text-orange-300 font-mono flex items-center gap-1 mt-0.5">
                  <span>@{normalizeHandleInput(pseudoHandle) || currentUser.username}</span>
                  {currentUser.handleLocked && <Lock className="w-3 h-3 text-amber-400 shrink-0" />}
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  {activeGenderMeta.connectedLabel} · {activeGenderMeta.creatorRole}
                </p>
              </div>
            </div>

            {needsOnboardingSetup && (
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/35 text-[11px] text-amber-200 leading-relaxed">
                {translate(currentLang, 'authMandatoryBanner')}
              </div>
            )}

            {/* Display Name (Editable every 14 days) */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                  {translate(currentLang, 'displayNameLabel')}
                </label>
                <span className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-orange-400" />
                  <span>
                    {canEditDisplayName
                      ? translate(currentLang, 'authEditable14d')
                      : translateVars(currentLang, 'authLockedCooldown', { n: cooldownStatus.daysRemaining })}
                  </span>
                </span>
              </div>
              <input
                type="text"
                required
                readOnly={!canEditDisplayName}
                maxLength={80}
                value={pseudoName}
                onChange={(e) => setPseudoName(e.target.value)}
                placeholder={translate(currentLang, 'authNameAboveHandlePh')}
                className={`w-full px-3.5 py-2.5 rounded-xl border text-xs focus:outline-none ${
                  canEditDisplayName
                    ? 'bg-white/5 border-white/15 text-white focus:border-orange-400'
                    : 'bg-neutral-900 border-white/10 text-slate-400 cursor-not-allowed'
                }`}
              />
              {!canEditDisplayName && cooldownStatus.nextAllowedDate && (
                <p className="text-[10px] text-amber-300 mt-1">
                  {translateVars(currentLang, 'authNextNameDate', {
                    date: cooldownStatus.nextAllowedDate.toLocaleDateString(currentLang),
                  })}
                </p>
              )}
            </div>

            {/* Unique Permanent Handle (>4 letters, unique, no inappropriate words, definitive) */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                  {translate(currentLang, 'authUniqueHandleLabel')}
                </label>
                <span className="text-[10px] font-bold text-amber-300 flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  <span>{translate(currentLang, 'definiteBadge')}</span>
                </span>
              </div>

              {currentUser.handleLocked ? (
                <div className="px-3.5 py-2.5 rounded-xl bg-neutral-900 border border-amber-500/30 text-orange-300 font-mono text-xs flex items-center justify-between">
                  <span>@{currentUser.username}</span>
                  <span className="text-[10px] text-amber-300 flex items-center gap-1 font-sans">
                    <Lock className="w-3 h-3" />
                    {translate(currentLang, 'authPermanentlyLocked')}
                  </span>
                </div>
              ) : (
                <>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-orange-400 font-mono text-xs font-bold">
                      @
                    </span>
                    <input
                      type="text"
                      required
                      maxLength={30}
                      value={pseudoHandle}
                      onChange={(e) => setPseudoHandle(normalizeHandleInput(e.target.value))}
                      placeholder={translate(currentLang, 'authHandleInputPh')}
                      className="w-full pl-8 pr-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-orange-300 font-mono text-xs focus:outline-none focus:border-orange-400"
                    />
                  </div>
                  <div className="mt-1.5 flex items-start gap-1.5 text-[11px]">
                    {handleCheckState.status === 'checking' && (
                      <span className="text-slate-400 flex items-center gap-1">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>{handleCheckState.message}</span>
                      </span>
                    )}
                    {handleCheckState.status === 'available' && (
                      <span className="text-emerald-300 flex items-center gap-1 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{handleCheckState.message}</span>
                      </span>
                    )}
                    {(handleCheckState.status === 'invalid' || handleCheckState.status === 'taken') && (
                      <span className="text-rose-300 flex items-center gap-1 font-medium">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{handleCheckState.message}</span>
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">
                    {translate(currentLang, 'authHandlePermanentHint')}
                  </p>
                </>
              )}
            </div>

            {/* Gender Choice (Male / Female / Prefer not to answer -> Both) */}
            <div>
              <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                {translate(currentLang, 'authGenderPromptLabel')}
              </label>
              <div className="grid grid-cols-1 gap-2">
                {genderOptions.map((opt) => {
                  const active = selectedGender === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        sound.playSFX('laser');
                        setSelectedGender(opt.id);
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        active
                          ? 'bg-orange-500/20 border-orange-400 text-white shadow-md shadow-orange-500/10'
                          : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold">{opt.title}</div>
                        <div className="text-[10px] text-slate-400">
                          {opt.subtitle} · <span className="text-orange-300">{opt.example}</span>
                        </div>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-orange-500 border-orange-400 text-black'
                            : 'border-white/25'
                        }`}
                      >
                        {active && <Check className="w-3 h-3" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bio & Avatar */}
            <div>
              <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">
                {translate(currentLang, 'bioLabel')}
              </label>
              <textarea
                rows={2}
                maxLength={240}
                value={pseudoBio}
                onChange={(e) => setPseudoBio(e.target.value)}
                placeholder={translate(currentLang, 'bioOptionalPlaceholder')}
                className="w-full px-3.5 py-2 rounded-xl bg-white/5 border border-white/15 text-white text-xs focus:outline-none focus:border-orange-400 resize-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-2">
                Avatar
              </label>
              <div className="flex flex-wrap gap-2">
                {avatarChoices.map((av, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedAvatar(av)}
                    className={`w-10 h-10 rounded-full p-0.5 border-2 transition-transform cursor-pointer bg-neutral-900 ${
                      selectedAvatar === av
                        ? 'border-orange-400 scale-105'
                        : 'border-transparent opacity-65 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={av}
                      alt="Avatar"
                      className="w-full h-full rounded-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={
                  isSavingProfile ||
                  (!currentUser.handleLocked &&
                    (handleCheckState.status === 'invalid' ||
                      handleCheckState.status === 'taken' ||
                      handleCheckState.status === 'checking'))
                }
                className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:opacity-95 text-black text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-lg shadow-orange-500/20 cursor-pointer disabled:opacity-50"
              >
                {isSavingProfile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>
                  {isSavingProfile
                    ? translate(currentLang, 'authValidatingBtn')
                    : needsOnboardingSetup
                    ? translate(currentLang, 'authValidateAccountBtn')
                    : translate(currentLang, 'authSaveProfileBtn')}
                </span>
              </button>

              <button
                type="button"
                disabled={isLoadingGoogle}
                onClick={handleGoogleLogin}
                className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold cursor-pointer"
              >
                {translate(currentLang, 'authSwitchGoogleBtn')}
              </button>
            </div>

            <div className="pt-2 flex items-center justify-between gap-2 border-t border-white/10 flex-wrap">
              <button
                type="button"
                onClick={handleLogOut}
                className="py-2 px-3 rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{translate(currentLang, 'authLogoutBtn')}</span>
              </button>

              {onPurgePosts && isOwnerAccount(currentUser) && (
                <button
                  type="button"
                  onClick={() => {
                    onPurgePosts();
                    setSuccessNotice(translate(currentLang, 'feedPurgedToast'));
                  }}
                  className="py-2 px-3 rounded-xl bg-white/5 hover:bg-rose-500/15 text-slate-300 hover:text-rose-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                  <span>{translate(currentLang, 'authClearFeedBtn')}</span>
                </button>
              )}

              {!needsOnboardingSetup && (
                <button
                  type="button"
                  onClick={onClose}
                  className="py-2 px-4 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/40 text-orange-200 text-xs font-bold transition-colors cursor-pointer"
                >
                  {translate(currentLang, 'finish')}
                </button>
              )}
            </div>
          </form>
        )}

        {/* Privacy Policy Footer */}
        <div className="mt-4 pt-3 border-t border-white/10 text-center shrink-0">
          <button
            type="button"
            onClick={() => {
              sound.playSFX('laser');
              setIsPrivacyPolicyOpen(true);
            }}
            className="text-[11px] text-orange-400 hover:text-orange-300 hover:underline transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{translate(currentLang, 'privacyTitle')}</span>
          </button>
        </div>
      </div>

      <PrivacyPolicyModal
        isOpen={isPrivacyPolicyOpen}
        onClose={() => setIsPrivacyPolicyOpen(false)}
        currentLang={currentLang}
      />
    </div>
  );
};
