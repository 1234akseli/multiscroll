import React, { useState } from 'react';
import {
  X,
  Gift,
  Copy,
  Check,
  Share2,
  Award,
} from 'lucide-react';
import { UserAccount } from '../utils/storage';
import { sound } from '../utils/audioEngine';
import { SupportedLang, translate, translateVars } from '../utils/i18n';

export interface GrowthEngagementSummary {
  streakCount?: number;
  xp: number;
  creatorLevel?: {
    key: string;
    label: string;
    minXp: number;
    nextXp: number | null;
    nextLabel: string | null;
  };
  referralCode: string;
  referredCount: number;
  referralBonusCreations: number;
  claimedByCode: string | null;
  streakRewardMilestones?: number[];
}

interface GrowthRewardsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserAccount;
  currentLang?: SupportedLang;
  isGuest: boolean;
  onRequireAuth: () => void;
  summary: GrowthEngagementSummary | null;
  pendingReferralCode?: string;
  onClearPendingReferral?: () => void;
  onSyncSummary: (summary: GrowthEngagementSummary, quotaState?: any) => void;
  onClaimReferralCode: (code: string) => Promise<{ ok: boolean; message: string }>;
}

export const GrowthRewardsModal: React.FC<GrowthRewardsModalProps> = ({
  isOpen,
  onClose,
  currentLang = 'fr',
  isGuest,
  onRequireAuth,
  summary,
  pendingReferralCode = '',
  onClearPendingReferral,
  onClaimReferralCode,
}) => {
  const [referralInput, setReferralInput] = useState<string>(pendingReferralCode || '');
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [isClaimingReferral, setIsClaimingReferral] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const lastAppliedPendingRef = React.useRef<string>('');
  React.useEffect(() => {
    if (isOpen && pendingReferralCode && lastAppliedPendingRef.current !== pendingReferralCode) {
      lastAppliedPendingRef.current = pendingReferralCode;
      setReferralInput(pendingReferralCode);
    }
  }, [isOpen, pendingReferralCode]);

  React.useEffect(() => {
    if (!isOpen) setFeedback(null);
  }, [isOpen]);

  if (!isOpen) return null;

  const referralCode = summary?.referralCode || '';
  const inviteLink =
    typeof window !== 'undefined' && referralCode
      ? `${window.location.origin}/?ref=${encodeURIComponent(referralCode)}`
      : typeof window !== 'undefined'
      ? window.location.origin
      : '';

  const xpVal = summary?.xp || 0;
  const minXp = summary?.creatorLevel?.minXp ?? 0;
  const nextXp = summary?.creatorLevel?.nextXp ?? null;
  const xpPct =
    nextXp && nextXp > minXp
      ? Math.max(4, Math.min(100, Math.round(((xpVal - minXp) / (nextXp - minXp)) * 100)))
      : 100;

  const handleCopyInviteLink = () => {
    if (isGuest || !referralCode) {
      onRequireAuth();
      return;
    }
    navigator.clipboard?.writeText(inviteLink).catch(() => {});
    sound.playSFX('coin');
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2200);
  };

  const handleShareInvite = () => {
    if (isGuest || !referralCode) {
      onRequireAuth();
      return;
    }
    const shareText = translateVars(currentLang, 'rewardsShareInviteMsg', { url: inviteLink });
    if (navigator.share) {
      navigator
        .share({
          title: translate(currentLang, 'rewardsShareInviteTitle'),
          text: shareText,
          url: inviteLink,
        })
        .catch(() => {});
    } else {
      handleCopyInviteLink();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none overflow-hidden"
      onClick={onClose}
    >
      <div
        className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-900 border-0 rounded-none overflow-hidden flex flex-col text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-white/10 flex items-center justify-between bg-gradient-to-r from-emerald-500/15 via-cyan-500/10 to-orange-500/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-emerald-500 to-cyan-400 flex items-center justify-center text-black shadow-lg">
              <Gift className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white">
                {translate(currentLang, 'rewardsModalTitle')}
              </h3>
              <p className="text-[11px] text-slate-300">
                {translate(currentLang, 'rewardsModalSubtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={translate(currentLang, 'close')}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-4">
          {feedback && (
            <div
              className={`p-3 rounded-2xl text-xs font-semibold border ${
                feedback.type === 'success'
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* 1. Creator Rank & XP Progress Card */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-500/10 to-neutral-950 border border-amber-500/30 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-amber-400" />
                <div>
                  <div className="text-sm font-black text-white">
                    {translate(currentLang, 'rankPrefix')}{' '}
                    {summary?.creatorLevel?.label || translate(currentLang, 'beginnerRank')}
                  </div>
                  <div className="text-[11px] text-amber-200/80">
                    {translateVars(currentLang, 'xpAccumulated', { xp: xpVal })}
                  </div>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-bold text-emerald-200">
                {translateVars(currentLang, 'bonusAiPerDay', {
                  n: summary?.referralBonusCreations || 0,
                })}
              </span>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] text-slate-300 font-semibold">
                <span>{summary?.creatorLevel?.label || translate(currentLang, 'beginnerRank')}</span>
                <span>
                  {nextXp
                    ? `${xpVal} / ${nextXp} XP → ${summary?.creatorLevel?.nextLabel}`
                    : translateVars(currentLang, 'maxRankReached', { xp: xpVal })}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-black/60 border border-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-300"
                  style={{ width: `${xpPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* 2. Referral Win-Win Card */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-500/15 to-neutral-950 border border-emerald-500/30 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-xs font-extrabold text-white flex items-center gap-1.5">
                  <Gift className="w-4 h-4 text-emerald-400" />
                  <span>{translate(currentLang, 'winWinReferralTitle')}</span>
                </h4>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  {translate(currentLang, 'winWinReferralDesc')}
                </p>
              </div>
              {summary && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 text-[10px] font-bold shrink-0">
                  {translateVars(currentLang, 'friendsCountBadge', { n: summary.referredCount })}
                </span>
              )}
            </div>

            {!isGuest && referralCode ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <div className="flex-1 px-3 py-2 rounded-xl bg-black/60 border border-white/15 font-mono text-xs text-emerald-300 truncate">
                    {referralCode}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(referralCode).catch(() => {});
                      sound.playSFX('coin');
                      setCopiedCode(true);
                      setTimeout(() => setCopiedCode(false), 1800);
                    }}
                    className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white flex items-center gap-1 cursor-pointer"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCode ? translate(currentLang, 'copiedShort') : translate(currentLang, 'codeLabel')}</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyInviteLink}
                    className="py-2 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-100 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>
                      {copiedLink
                        ? translate(currentLang, 'linkCopiedShort')
                        : translate(currentLang, 'copyInviteLinkBtn')}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleShareInvite}
                    className="py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{translate(currentLang, 'inviteFriendBtn')}</span>
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={onRequireAuth}
                className="w-full py-2 rounded-xl bg-emerald-500 text-black text-xs font-extrabold cursor-pointer"
              >
                {translate(currentLang, 'signInForInviteBtn')}
              </button>
            )}

            {/* Claim friend's referral code */}
            {!summary?.claimedByCode && (
              <div className="pt-2 border-t border-white/10 space-y-1.5">
                <label className="text-[10px] font-semibold text-slate-300 block">
                  {translate(currentLang, 'haveFriendCodeLabel')}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={referralInput}
                    onChange={(e) => setReferralInput(e.target.value.toUpperCase())}
                    placeholder={translate(currentLang, 'refCodeInputPlaceholder')}
                    className="flex-1 bg-black/60 border border-white/15 rounded-xl px-3 py-2 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                  />
                  <button
                    type="button"
                    disabled={isClaimingReferral || !referralInput.trim()}
                    onClick={async () => {
                      if (isGuest) {
                        onRequireAuth();
                        return;
                      }
                      setIsClaimingReferral(true);
                      setFeedback(null);
                      try {
                        const res = await onClaimReferralCode(referralInput.trim());
                        setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
                        if (res.ok) {
                          sound.playSFX('levelup');
                          setReferralInput('');
                          onClearPendingReferral?.();
                        }
                      } finally {
                        setIsClaimingReferral(false);
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black text-xs font-extrabold cursor-pointer"
                  >
                    {isClaimingReferral ? '…' : translate(currentLang, 'activateBtn')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
