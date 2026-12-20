import React, { useState, useEffect, useCallback } from 'react';
import {
  CreditCard,
  Landmark,
  CheckCircle2,
  Clock,
  Lock,
  Sparkles,
  Loader2,
  AlertCircle,
  Wallet,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  CardDraft,
  detectCardBrand,
  formatCardNumberDisplay,
  formatExpiryDisplay,
  luhnCheck,
  validateCardDraft,
} from './BankCardForm';
import { SupportedCurrencyCode, formatLocalMoney } from '../utils/currency';
import { SupportedLang, translate, translateVars } from '../utils/i18n';
import { authFetch } from '../utils/authFetch';
import { sound } from '../utils/audioEngine';

export interface CreatorPayoutConfigSummary {
  username: string;
  method: 'bank_card' | 'iban' | 'paypal' | 'stripe_express';
  holderName: string;
  destinationMasked: string;
  cardBrand?: string;
  cardLast4?: string;
  cardExp?: string;
  activated: boolean;
  activatedAt?: string;
  updatedAt?: string;
}

export interface CreatorWalletEscrowSummary {
  receivedTotalEur: number;
  tipDonationsCount?: number;
  withdrawnCreatorEur: number;
  availableCreatorBalanceEur: number;
  pendingActivationEur?: number;
  cardActivated?: boolean;
  payoutConfig?: CreatorPayoutConfigSummary | null;
  sentTotalEur: number;
  fundedBySupportersOnly?: boolean;
}

interface CreatorEscrowPayoutPanelProps {
  username: string;
  userEmail?: string;
  defaultHolderName?: string;
  walletSummary: CreatorWalletEscrowSummary;
  currencyCode?: SupportedCurrencyCode;
  currentLang?: SupportedLang;
  compact?: boolean;
  onUpdated?: (nextSummary: Partial<CreatorWalletEscrowSummary>, toastMessage?: string) => void;
}

export const CreatorEscrowPayoutPanel: React.FC<CreatorEscrowPayoutPanelProps> = ({
  username,
  userEmail,
  defaultHolderName = '',
  walletSummary,
  currencyCode = 'EUR',
  currentLang = 'fr',
  compact = false,
  onUpdated,
}) => {
  const [isActivationFormOpen, setIsActivationFormOpen] = useState<boolean>(false);
  const [method, setMethod] = useState<'bank_card' | 'iban' | 'paypal' | 'stripe_express'>(
    walletSummary.payoutConfig?.method || 'bank_card'
  );
  const [card, setCard] = useState<CardDraft>({
    holderName: walletSummary.payoutConfig?.holderName || defaultHolderName || username || '',
    number: '',
    exp: '',
    cvv: '',
  });
  const [altHolderName, setAltHolderName] = useState<string>(
    walletSummary.payoutConfig?.holderName || defaultHolderName || username || ''
  );
  const [altDestination, setAltDestination] = useState<string>(userEmail || '');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [claimingExisting, setClaimingExisting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');
  const [connectLoading, setConnectLoading] = useState<boolean>(false);
  const [connectRefreshing, setConnectRefreshing] = useState<boolean>(false);
  const [connectOnboardingUrl, setConnectOnboardingUrl] = useState<string>('');
  const [connectNotice, setConnectNotice] = useState<string>('');
  const [connectStatus, setConnectStatus] = useState<{
    stripeLive: boolean;
    connected: boolean;
    onboarded: boolean;
    chargesEnabled?: boolean;
    payoutsEnabled?: boolean;
    accountId?: string | null;
  } | null>(null);

  const fetchConnectStatus = useCallback(async (manualRefresh = false) => {
    if (!username) return;
    if (manualRefresh) setConnectRefreshing(true);
    try {
      const res = await authFetch(
        `/api/creator/stripe-connect/status?username=${encodeURIComponent(username)}`
      );
      if (!res.ok) return;
      const json = await res.json().catch(() => null);
      if (json?.success) {
        setConnectStatus({
          stripeLive: Boolean(json.stripeLive),
          connected: Boolean(json.connected),
          onboarded: Boolean(json.onboarded),
          chargesEnabled: Boolean(json.chargesEnabled),
          payoutsEnabled: Boolean(json.payoutsEnabled),
          accountId: json.accountId || null,
        });
        if (json.onboarded) {
          setConnectOnboardingUrl('');
          if (manualRefresh) {
            onUpdated?.({ cardActivated: true }, 'Compte Stripe Connect Express vérifié.');
          }
        }
      }
    } catch {
      // ignore offline
    } finally {
      if (manualRefresh) setConnectRefreshing(false);
    }
  }, [username, onUpdated]);

  useEffect(() => {
    void fetchConnectStatus(false);
  }, [fetchConnectStatus]);

  const handleStartStripeConnect = async () => {
    if (!username || connectLoading) return;
    setErrorMsg('');
    setSuccessMsg('');
    setConnectNotice('');
    setConnectLoading(true);
    try {
      const res = await authFetch('/api/creator/stripe-connect/onboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(json?.error || 'Impossible de démarrer Stripe Connect Express.');
        return;
      }
      if (json?.configured && json?.onboardingUrl) {
        setConnectOnboardingUrl(String(json.onboardingUrl));
        setConnectNotice('Lien Stripe Express prêt. Complétez votre vérification KYC puis actualisez le statut.');
        void fetchConnectStatus(false);
      } else {
        setConnectNotice(
          json?.message || 'Mode Sandbox : ajoutez STRIPE_SECRET_KEY pour les virements bancaires réels Stripe Connect.'
        );
      }
    } catch {
      setErrorMsg(translate(currentLang, 'errNetworkSave'));
    } finally {
      setConnectLoading(false);
    }
  };

  const cardActivated = Boolean(walletSummary.cardActivated ?? walletSummary.payoutConfig?.activated);
  const availableEur = Math.max(0, Number(walletSummary.availableCreatorBalanceEur || 0));
  const pendingActivationEur = cardActivated
    ? 0
    : Math.max(0, Number(walletSummary.pendingActivationEur ?? availableEur));
  const receivedTotalEur = Math.max(0, Number(walletSummary.receivedTotalEur || 0));
  const withdrawnEur = Math.max(0, Number(walletSummary.withdrawnCreatorEur || 0));
  const donationsCount = Number(walletSummary.tipDonationsCount || 0);

  const digits = card.number.replace(/\D/g, '');
  const detectedBrand = digits.length >= 2 ? detectCardBrand(digits, currentLang) : 'Visa / Mastercard / CB';
  const cardDigitsValid = digits.length >= 13 && luhnCheck(digits);

  const handleActivateAndClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    let payload: Record<string, unknown> = {
      username,
      method,
      claimAllNow: availableEur >= 0.01,
    };

    if (method === 'bank_card') {
      const cardErr = validateCardDraft(card, currentLang);
      if (cardErr) {
        setErrorMsg(cardErr);
        return;
      }
      payload = {
        ...payload,
        holderName: card.holderName.trim(),
        card: {
          holderName: card.holderName.trim(),
          number: digits,
          exp: card.exp.trim(),
          cvv: card.cvv.replace(/\D/g, ''),
        },
      };
    } else {
      const destTrimmed = altDestination.trim();
      if (method === 'iban') {
        const cleanIban = destTrimmed.replace(/\s+/g, '');
        if (cleanIban.length < 14 || !/^[A-Za-z]{2}[0-9A-Za-z]{12,32}$/.test(cleanIban)) {
          setErrorMsg('IBAN invalide (ex: FR76 ...).');
          return;
        }
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(destTrimmed)) {
        setErrorMsg('Adresse e-mail PayPal ou Stripe Express valide requise.');
        return;
      }
      payload = {
        ...payload,
        holderName: altHolderName.trim() || username,
        destination: destTrimmed,
      };
    }

    setSubmitting(true);
    try {
      const res = await authFetch('/api/wallet/creator-payout-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(json?.error || translate(currentLang, 'errSavePayoutConfig'));
        return;
      }

      sound.playSFX('levelup');
      setCard((prev) => ({ ...prev, number: '', exp: '', cvv: '' }));
      setIsActivationFormOpen(false);

      const claimedAmount = Number(json?.claimedPayout?.amountEur || 0);
      const maskedDest = String(json?.payoutConfig?.destinationMasked || '');
      const toast =
        claimedAmount >= 0.01
          ? translateVars(currentLang, 'cardActivatedAndClaimedToast', {
              dest: maskedDest,
              amount: formatLocalMoney(claimedAmount, currencyCode),
            })
          : translateVars(currentLang, 'cardActivatedSuccessToast', {
              dest: maskedDest,
            });
      setSuccessMsg(toast);
      onUpdated?.(
        {
          receivedTotalEur: Number(json?.receivedTotalEur ?? receivedTotalEur),
          tipDonationsCount: Number(json?.tipDonationsCount ?? donationsCount),
          withdrawnCreatorEur: Number(json?.withdrawnCreatorEur ?? withdrawnEur + claimedAmount),
          availableCreatorBalanceEur: Number(json?.availableCreatorBalanceEur ?? 0),
          pendingActivationEur: Number(json?.pendingActivationEur ?? 0),
          cardActivated: Boolean(json?.cardActivated ?? true),
          payoutConfig: json?.payoutConfig || null,
          fundedBySupportersOnly: true,
        },
        toast
      );
    } catch {
      setErrorMsg(translate(currentLang, 'errNetworkSave'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleClaimAllWithSavedCard = async () => {
    if (availableEur < 0.01 || claimingExisting) return;
    setErrorMsg('');
    setSuccessMsg('');
    setClaimingExisting(true);
    try {
      const res = await authFetch('/api/wallet/creator-payout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(json?.error || translate(currentLang, 'errCreatorPayoutFailed'));
        return;
      }
      sound.playSFX('levelup');
      const claimedAmount = Number(json?.payout?.amountEur || availableEur);
      const maskedDest = String(
        json?.payout?.destinationMasked || walletSummary.payoutConfig?.destinationMasked || ''
      );
      const toast = translateVars(currentLang, 'creatorPayoutSentToast', {
        amount: formatLocalMoney(claimedAmount, currencyCode),
        dest: maskedDest,
      });
      setSuccessMsg(toast);
      onUpdated?.(
        {
          receivedTotalEur: Number(json?.receivedTotalEur ?? receivedTotalEur),
          withdrawnCreatorEur: Number(json?.withdrawnCreatorEur ?? withdrawnEur + claimedAmount),
          availableCreatorBalanceEur: Number(json?.availableCreatorBalanceEur ?? 0),
          pendingActivationEur: 0,
          cardActivated: true,
          payoutConfig: json?.payoutConfig || walletSummary.payoutConfig,
        },
        toast
      );
    } catch {
      setErrorMsg(translate(currentLang, 'errCreatorPayoutNet'));
    } finally {
      setClaimingExisting(false);
    }
  };

  return (
    <div
      className={`rounded-2xl border ${
        !cardActivated && pendingActivationEur > 0
          ? 'bg-gradient-to-br from-amber-500/12 via-neutral-900/95 to-black border-amber-400/40'
          : 'bg-black/45 border-emerald-500/25'
      } ${compact ? 'p-3 space-y-2.5' : 'p-3.5 space-y-3'}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Wallet className="w-4 h-4 text-emerald-400 shrink-0" />
          <div>
            <div className="text-xs font-extrabold text-white">
              {translate(currentLang, 'creatorDonationsStatsTitle')}
            </div>
            <div className="text-[10px] text-slate-400">
              {translate(currentLang, 'statsFundedBySupportersNote')}
            </div>
          </div>
        </div>
        {cardActivated && walletSummary.payoutConfig ? (
          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-[10px] font-bold text-emerald-300 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            <span>
              {translate(currentLang, 'cardActivatedBadge')} · {walletSummary.payoutConfig.destinationMasked}
            </span>
          </span>
        ) : (
          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-[10px] font-bold text-amber-300 flex items-center gap-1">
            <Clock className="w-3 h-3" />
            <span>{translate(currentLang, 'pendingOnStatsBadge')}</span>
          </span>
        )}
      </div>

      {/* 3 Donation Stat Tiles */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="p-2 rounded-xl bg-black/55 border border-white/10">
          <div className="text-xs sm:text-sm font-black text-emerald-300 font-mono tabular-nums">
            {formatLocalMoney(receivedTotalEur, currencyCode)}
          </div>
          <div className="text-[10px] text-slate-400">
            {translate(currentLang, 'donationsReceivedLabel')} ({donationsCount})
          </div>
        </div>
        <div className="p-2 rounded-xl bg-black/55 border border-amber-500/25">
          <div
            className={`text-xs sm:text-sm font-black font-mono tabular-nums ${
              pendingActivationEur > 0 ? 'text-amber-300' : 'text-slate-300'
            }`}
          >
            {formatLocalMoney(cardActivated ? availableEur : pendingActivationEur, currencyCode)}
          </div>
          <div className="text-[10px] text-slate-400">
            {cardActivated
              ? translate(currentLang, 'withdrawableCreatorBalance').replace(/:$/, '')
              : translate(currentLang, 'heldPendingCardLabel')}
          </div>
        </div>
        <div className="p-2 rounded-xl bg-black/55 border border-white/10">
          <div className="text-xs sm:text-sm font-black text-cyan-300 font-mono tabular-nums">
            {formatLocalMoney(withdrawnEur, currencyCode)}
          </div>
          <div className="text-[10px] text-slate-400">
            {translate(currentLang, 'alreadyClaimedLabel')}
          </div>
        </div>
      </div>

      {!cardActivated && (
        <div className="px-2.5 py-2 rounded-xl bg-amber-500/10 border border-amber-400/30 text-[11px] text-amber-100 leading-relaxed">
          {translate(currentLang, 'noCardWaitingNotice')}
        </div>
      )}

      {errorMsg && (
        <div className="px-2.5 py-2 rounded-xl bg-rose-500/15 border border-rose-500/40 text-[11px] text-rose-200 flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="px-2.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-[11px] text-emerald-200 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex items-center gap-2 flex-wrap">
        {cardActivated && availableEur >= 0.01 && (
          <button
            type="button"
            disabled={claimingExisting}
            onClick={handleClaimAllWithSavedCard}
            className="flex-1 min-w-[180px] px-3 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:opacity-95 disabled:opacity-50 text-black text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {claimingExisting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>
              {translateVars(currentLang, 'claimAllNowBtn', {
                amount: formatLocalMoney(availableEur, currencyCode),
              })}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setErrorMsg('');
            setSuccessMsg('');
            setIsActivationFormOpen((v) => !v);
          }}
          className={`px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
            !cardActivated
              ? 'flex-1 bg-gradient-to-r from-amber-500 via-orange-500 to-emerald-400 text-black hover:opacity-95'
              : 'bg-white/10 hover:bg-white/20 text-white'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5" />
          <span>
            {!cardActivated
              ? availableEur >= 0.01
                ? translateVars(currentLang, 'activateCardAndClaimBtn', {
                    amount: formatLocalMoney(availableEur, currencyCode),
                  })
                : translate(currentLang, 'activateCardOnlyBtn')
              : translate(currentLang, 'changePayoutMethodBtn')}
          </span>
        </button>

        <button
          type="button"
          disabled={connectLoading}
          onClick={handleStartStripeConnect}
          className="px-3 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-indigo-100 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-all disabled:opacity-50"
        >
          {connectLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <ShieldCheck className="w-3.5 h-3.5 text-indigo-300" />
          )}
          <span>
            {connectStatus?.onboarded
              ? 'Stripe Express KYC ✓'
              : connectStatus?.connected
                ? 'Continuer KYC Stripe'
                : 'Stripe Connect Express'}
          </span>
        </button>
      </div>

      {(connectNotice || connectOnboardingUrl || connectStatus?.connected) && (
        <div className="p-2.5 rounded-xl bg-indigo-950/40 border border-indigo-400/30 text-[11px] text-indigo-100 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="font-bold flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
              {connectStatus?.onboarded
                ? `Virements bancaires Stripe Express actifs${connectStatus.accountId ? ` (${connectStatus.accountId.slice(-6)})` : ''}`
                : connectStatus?.connected
                  ? 'Compte Stripe Express créé · Vérification KYC en attente'
                  : 'Virements créateurs automatisés (Stripe Connect Express)'}
            </span>
            {connectStatus?.connected && (
              <button
                type="button"
                disabled={connectRefreshing}
                onClick={() => void fetchConnectStatus(true)}
                className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${connectRefreshing ? 'animate-spin' : ''}`} />
                <span>Actualiser KYC</span>
              </button>
            )}
          </div>
          {connectNotice && <div className="text-[10px] text-indigo-200/90">{connectNotice}</div>}
          {connectOnboardingUrl && (
            <a
              href={connectOnboardingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-[11px] font-extrabold transition-all"
            >
              <span>Finaliser la vérification bancaire Stripe</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}

      {/* Inline Bank Card / IBAN / PayPal Activation Form */}
      {isActivationFormOpen && (
        <form
          onSubmit={handleActivateAndClaim}
          className="p-3 rounded-xl bg-neutral-950/95 border border-orange-500/35 space-y-2.5 text-left"
        >
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setMethod('bank_card');
                setErrorMsg('');
              }}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border flex items-center justify-center gap-1 cursor-pointer ${
                method === 'bank_card'
                  ? 'bg-orange-500/20 border-orange-400 text-orange-200'
                  : 'bg-black/50 border-white/10 text-slate-300'
              }`}
            >
              <CreditCard className="w-3 h-3" />
              <span>Carte</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMethod('iban');
                setErrorMsg('');
              }}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border flex items-center justify-center gap-1 cursor-pointer ${
                method === 'iban'
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                  : 'bg-black/50 border-white/10 text-slate-300'
              }`}
            >
              <Landmark className="w-3 h-3" />
              <span>IBAN</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMethod('paypal');
                setErrorMsg('');
              }}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border flex items-center justify-center gap-1 cursor-pointer ${
                method === 'paypal'
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-black/50 border-white/10 text-slate-300'
              }`}
            >
              <span>PayPal</span>
            </button>
          </div>

          {method === 'bank_card' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>{detectedBrand}</span>
                <span className="text-emerald-300 font-semibold flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  {translate(currentLang, 'secureBadge')}
                </span>
              </div>
              <input
                type="text"
                autoComplete="cc-name"
                value={card.holderName}
                onChange={(e) => setCard({ ...card, holderName: e.target.value })}
                placeholder={translate(currentLang, 'cardHolderPlaceholder')}
                className="w-full px-2.5 py-2 rounded-lg bg-black/70 border border-white/15 focus:border-orange-400 outline-none text-xs text-white select-text"
              />
              <div>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="cc-number"
                  value={card.number}
                  onChange={(e) => setCard({ ...card, number: formatCardNumberDisplay(e.target.value) })}
                  placeholder="4242 4242 4242 4242"
                  className="w-full px-2.5 py-2 rounded-lg bg-black/70 border border-white/15 focus:border-orange-400 outline-none text-xs text-white font-mono select-text"
                />
                {digits.length >= 13 && (
                  <div
                    className={`text-[10px] mt-0.5 font-semibold ${
                      cardDigitsValid ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {cardDigitsValid
                      ? translate(currentLang, 'cardValidLabel')
                      : translate(currentLang, 'cardInvalidDigitsLabel')}
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="cc-exp"
                  value={card.exp}
                  onChange={(e) => setCard({ ...card, exp: formatExpiryDisplay(e.target.value) })}
                  placeholder="MM/AA"
                  maxLength={5}
                  className="w-full px-2.5 py-2 rounded-lg bg-black/70 border border-white/15 focus:border-orange-400 outline-none text-xs text-white font-mono select-text"
                />
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="cc-csc"
                  value={card.cvv}
                  onChange={(e) => setCard({ ...card, cvv: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                  placeholder="CVV"
                  maxLength={4}
                  className="w-full px-2.5 py-2 rounded-lg bg-black/70 border border-white/15 focus:border-orange-400 outline-none text-xs text-white font-mono select-text"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <input
                type="text"
                value={altHolderName}
                onChange={(e) => setAltHolderName(e.target.value)}
                placeholder={translate(currentLang, 'payoutHolderPlaceholder')}
                className="w-full px-2.5 py-2 rounded-lg bg-black/70 border border-white/15 focus:border-emerald-400 outline-none text-xs text-white select-text"
              />
              <input
                type="text"
                value={altDestination}
                onChange={(e) => setAltDestination(e.target.value)}
                placeholder={
                  method === 'iban'
                    ? 'FR76 3000 6000 0112 3456 7890 189'
                    : translate(currentLang, 'payoutEmailPlaceholder')
                }
                className="w-full px-2.5 py-2 rounded-lg bg-black/70 border border-white/15 focus:border-emerald-400 outline-none text-xs text-white font-mono select-text"
              />
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsActivationFormOpen(false)}
              className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-300 cursor-pointer"
            >
              {translate(currentLang, 'cancelBtn')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 px-3 py-2 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-400 hover:opacity-95 disabled:opacity-50 text-black text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>
                {availableEur >= 0.01
                  ? translateVars(currentLang, 'activateCardAndClaimBtn', {
                      amount: formatLocalMoney(availableEur, currencyCode),
                    })
                  : translate(currentLang, 'activateCardOnlyBtn')}
              </span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
