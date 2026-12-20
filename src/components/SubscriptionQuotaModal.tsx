import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  X,
  Crown,
  Check,
  Lock,
  Unlock,
  Sparkles,
  Gamepad2,
  AppWindow,
  Camera,
  Film,
  ShieldCheck,
  Clock,
  AlertTriangle,
  Wallet,
  CreditCard,
  RefreshCw,
  ArrowUpRight,
  Landmark,
  AlertCircle,
  Save,
  RotateCcw,
  Send,
  Radio,
  Mail,
  ExternalLink,
  Cpu,
  CheckCircle2,
  Activity,
} from 'lucide-react';
import { authFetch } from '../utils/authFetch';
import {
  SUBSCRIPTION_PLANS,
  SubscriptionPlanId,
  UserSubscriptionState,
  getQuotaStats,
  hasFeatureUnlocked,
  normalizeSubscriptionState,
} from '../utils/subscriptionEngine';
import { UserAccount } from '../utils/storage';
import { sound } from '../utils/audioEngine';
import {
  BankCardCheckoutBox,
  PaymentReceipt,
  PLATFORM_RECIPIENT_LABEL,
  StripeCheckoutLaunchParams,
  StripeCheckoutLaunchResult,
} from './BankCardForm';
import { isOwnerAccount as checkIsOwnerAccount } from '../utils/postClassification';
import {
  CreatorEscrowPayoutPanel,
  CreatorWalletEscrowSummary,
} from './CreatorEscrowPayoutPanel';
import { getFirebaseIdToken } from '../firebase';
import {
  GeoCurrencyInfo,
  SUPPORTED_CURRENCY_LIST,
  SupportedCurrencyCode,
  detectLocalCurrencyClient,
  fetchGeoCurrency,
  formatLocalMoney,
  getCurrencySpec,
  saveCurrencyPreference,
} from '../utils/currency';
import { SupportedLang, translate, translateVars } from '../utils/i18n';

interface OwnerPayoutConfig {
  method: 'iban' | 'paypal' | 'stripe_express';
  destination: string;
  accountHolder: string;
  autoPayoutEnabled: boolean;
  updatedAt?: string;
}

interface OwnerPayoutRecord {
  id: string;
  amountEur: number;
  method: string;
  destinationMasked: string;
  status: 'completed' | 'scheduled';
  createdAt: string;
}

interface OwnerSubscriptionRevenueStats {
  subscriptionRevenueEur: number;
  adRevenueEur: number;
  tipPlatformRevenueEur: number;
  totalRevenueEur: number;
  withdrawnEur: number;
  availableBalanceEur: number;
  stripeMode?: string;
  payoutConfig?: OwnerPayoutConfig;
  payoutHistory?: OwnerPayoutRecord[];
  transactions: PaymentReceipt[];
}

interface SubscriptionQuotaModalProps {
  isOpen: boolean;
  onClose: () => void;
  subscriptionState: UserSubscriptionState;
  onChangePlan: (
    plan: SubscriptionPlanId,
    transactionId?: string,
    serverQuotaState?: UserSubscriptionState
  ) => void | Promise<void>;
  onSaveQuotas?: () => Promise<boolean> | boolean;
  onResetQuotas?: (scope?: 'self' | 'all') => Promise<boolean> | boolean;
  currentUser: UserAccount;
  isGuest: boolean;
  onRequireAuth: () => void;
  quotaAlertMessage?: string | null;
  currentLang?: SupportedLang;
  stripeConfigured?: boolean;
  onStripeCheckout?: (params: StripeCheckoutLaunchParams) => Promise<StripeCheckoutLaunchResult>;
}

const PLAN_PRICES_EUR: Record<SubscriptionPlanId, number> = {
  free: 0,
  plus: 4.99,
  studio: 12.99,
};

export const SubscriptionQuotaModal: React.FC<SubscriptionQuotaModalProps> = ({
  isOpen,
  onClose,
  subscriptionState,
  onChangePlan,
  onSaveQuotas,
  onResetQuotas,
  currentUser,
  isGuest,
  onRequireAuth,
  quotaAlertMessage,
  currentLang = 'fr',
  stripeConfigured,
  onStripeCheckout,
}) => {
  const [notice, setNotice] = useState<string>('');
  const [pendingPaidPlan, setPendingPaidPlan] = useState<SubscriptionPlanId | null>(null);
  const [savingQuotas, setSavingQuotas] = useState<boolean>(false);
  const [resettingQuotas, setResettingQuotas] = useState<boolean>(false);
  const [revenueStats, setRevenueStats] = useState<OwnerSubscriptionRevenueStats | null>(null);
  const [loadingRevenue, setLoadingRevenue] = useState<boolean>(false);
  const [payoutMethod, setPayoutMethod] = useState<'iban' | 'paypal' | 'stripe_express'>('iban');
  const [payoutHolder, setPayoutHolder] = useState<string>('MultiScroll Officiel');
  const [payoutDestination, setPayoutDestination] = useState<string>('');
  const [autoPayoutEnabled, setAutoPayoutEnabled] = useState<boolean>(false);
  const [payoutAmountInput, setPayoutAmountInput] = useState<string>('');
  const [savingPayoutConfig, setSavingPayoutConfig] = useState<boolean>(false);
  const [withdrawing, setWithdrawing] = useState<boolean>(false);
  const [payoutError, setPayoutError] = useState<string>('');
  const [geoCurrency, setGeoCurrency] = useState<GeoCurrencyInfo>(() => detectLocalCurrencyClient());

  // Direct Money Transfer ("Envoyer de l'argent") & Creator Wallet state
  const [transferTargetMode, setTransferTargetMode] = useState<'creator' | 'owner'>('creator');
  const [transferRecipientHandle, setTransferRecipientHandle] = useState<string>('');
  const [transferAmountEur, setTransferAmountEur] = useState<number>(5);
  const [transferMessage, setTransferMessage] = useState<string>('');
  const [isTransferCheckoutOpen, setIsTransferCheckoutOpen] = useState<boolean>(false);
  const [transferError, setTransferError] = useState<string>('');
  const [walletSummary, setWalletSummary] = useState<
    (CreatorWalletEscrowSummary & { recentTransfers: PaymentReceipt[] }) | null
  >(null);
  const [lastEmailDelivery, setLastEmailDelivery] = useState<{ deliveryMode: string; previewUrl: string | null } | null>(null);
  const [myHistory, setMyHistory] = useState<{
    stripeMode?: string;
    emailMode?: string;
    transactions: Array<PaymentReceipt & { direction?: 'incoming' | 'outgoing' }>;
    payouts: Array<{ id: string; amountEur: number; method: string; destinationMasked: string; status: string; createdAt: string }>;
  } | null>(null);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(false);
  const [aiDiagReport, setAiDiagReport] = useState<{
    checkedAt: string;
    mode: string;
    totalCount: number;
    activeCount: number;
    maintenanceCount?: number;
    liveApiCount: number;
    studioEngineCount: number;
    errorCount: number;
    items: Array<{
      id: string;
      name: string;
      role: string;
      category?: '6ai' | 'core';
      color: string;
      backend: string;
      model: string;
      status: 'live_api' | 'studio_engine' | 'error';
      availability?: 'active' | 'maintenance';
      statusLabel?: 'Actif' | 'Maintenance';
      latencyMs: number;
      detail: string;
    }>;
  } | null>(null);
  const [testingAis, setTestingAis] = useState<boolean>(false);

  const isOwnerAccount =
    !isGuest &&
    checkIsOwnerAccount(currentUser);

  const fetchOwnerRevenue = useCallback(async () => {
    if (!isOwnerAccount) return;
    setLoadingRevenue(true);
    try {
      const token = await getFirebaseIdToken().catch(() => null);
      const res = await fetch('/api/revenue', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.authorized) {
          const allTx: PaymentReceipt[] = Array.isArray(json.transactions) ? json.transactions : [];
          setRevenueStats({
            subscriptionRevenueEur: Number(json.subscriptionRevenueEur || 0),
            adRevenueEur: Number(json.adRevenueEur || 0),
            tipPlatformRevenueEur: Number(json.tipPlatformRevenueEur || 0),
            totalRevenueEur: Number(json.totalRevenueEur || 0),
            withdrawnEur: Number(json.withdrawnEur || 0),
            availableBalanceEur: Number(json.availableBalanceEur || 0),
            stripeMode: json.stripeMode,
            payoutConfig: json.payoutConfig,
            payoutHistory: Array.isArray(json.payoutHistory) ? json.payoutHistory : [],
            transactions: allTx,
          });
          if (json.payoutConfig) {
            if (json.payoutConfig.method) setPayoutMethod(json.payoutConfig.method);
            if (json.payoutConfig.accountHolder) setPayoutHolder(json.payoutConfig.accountHolder);
            if (json.payoutConfig.destination) setPayoutDestination(json.payoutConfig.destination);
            setAutoPayoutEnabled(Boolean(json.payoutConfig.autoPayoutEnabled));
          }
        }
      }
    } catch {
      // ignore network error
    } finally {
      setLoadingRevenue(false);
    }
  }, [isOwnerAccount]);

  const handleSavePayoutConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayoutError('');
    setSavingPayoutConfig(true);
    try {
      const token = await getFirebaseIdToken().catch(() => null);
      const res = await fetch('/api/revenue/payout-config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          method: payoutMethod,
          accountHolder: payoutHolder.trim() || 'MultiScroll Officiel',
          destination: payoutDestination.trim(),
          autoPayoutEnabled,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPayoutError(json?.error || translate(currentLang, 'errSavePayoutConfig'));
        return;
      }
      sound.playSFX('coin');
      setNotice(translate(currentLang, 'payoutConfigSavedToast'));
      fetchOwnerRevenue();
      setTimeout(() => setNotice(''), 3500);
    } catch {
      setPayoutError(translate(currentLang, 'errNetworkSave'));
    } finally {
      setSavingPayoutConfig(false);
    }
  };

  const handleTriggerPayout = async () => {
    setPayoutError('');
    setWithdrawing(true);
    try {
      const token = await getFirebaseIdToken().catch(() => null);
      const requested = payoutAmountInput.trim() ? Number(payoutAmountInput) : undefined;
      const res = await fetch('/api/revenue/payout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(
          requested && Number.isFinite(requested) ? { amountEur: requested } : {}
        ),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPayoutError(json?.error || translate(currentLang, 'errTransferFailed'));
        return;
      }
      sound.playSFX('levelup');
      setPayoutAmountInput('');
      setLastEmailDelivery(json?.emailDelivery || null);
      setNotice(
        translateVars(currentLang, 'payoutTriggeredToast', {
          amount: Number(json?.payout?.amountEur || 0).toFixed(2),
          dest: json?.payout?.destinationMasked || translate(currentLang, 'payoutYourAccountFallback'),
        })
      );
      fetchOwnerRevenue();
      setTimeout(() => setNotice(''), 4500);
    } catch {
      setPayoutError(translate(currentLang, 'errPayoutNet'));
    } finally {
      setWithdrawing(false);
    }
  };

  const checkoutBoxRef = useRef<HTMLDivElement | null>(null);

  const fetchUserWallet = useCallback(async () => {
    if (isGuest || (!currentUser.username && !currentUser.email)) return;
    try {
      const token = await getFirebaseIdToken().catch(() => null);
      const qs = new URLSearchParams({
        ...(currentUser.username ? { username: currentUser.username } : {}),
        ...(currentUser.email ? { email: currentUser.email } : {}),
      });
      const res = await fetch(`/api/wallet/summary?${qs.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.success) {
          setWalletSummary({
            receivedTotalEur: Number(json.receivedTotalEur || 0),
            tipDonationsCount: Number(json.tipDonationsCount || 0),
            withdrawnCreatorEur: Number(json.withdrawnCreatorEur || 0),
            availableCreatorBalanceEur: Number(json.availableCreatorBalanceEur || 0),
            pendingActivationEur: Number(json.pendingActivationEur ?? json.availableCreatorBalanceEur ?? 0),
            cardActivated: Boolean(json.cardActivated),
            payoutConfig: json.payoutConfig || null,
            fundedBySupportersOnly: Boolean(json.fundedBySupportersOnly ?? true),
            sentTotalEur: Number(json.sentTotalEur || 0),
            recentTransfers: Array.isArray(json.recentTransfers) ? json.recentTransfers : [],
          });
        }
      }
    } catch {
      // ignore offline
    }
  }, [isGuest, currentUser.username, currentUser.email]);

  const fetchMyPaymentHistory = useCallback(async () => {
    if (isGuest) return;
    setLoadingHistory(true);
    try {
      const res = await authFetch('/api/payments/my-history', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (json?.success) {
          setMyHistory({
            stripeMode: json.stripeMode,
            emailMode: json.emailMode,
            transactions: Array.isArray(json.transactions) ? json.transactions : [],
            payouts: Array.isArray(json.payouts) ? json.payouts : [],
          });
        }
      }
    } catch {
      // ignore offline
    } finally {
      setLoadingHistory(false);
    }
  }, [isGuest]);

  const fetchAiStatusSnapshot = useCallback(async () => {
    try {
      const res = await fetch('/api/ai/status', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (json?.success && Array.isArray(json.items)) {
          setAiDiagReport(json);
        }
      }
    } catch {
      // ignore offline status fetch
    }
  }, []);

  const handleRunAllAiHealthCheck = async () => {
    if (testingAis) return;
    setTestingAis(true);
    try {
      const res = await fetch('/api/ai/health-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success && Array.isArray(json.items)) {
        setAiDiagReport(json);
        const maintCount = Number(json.maintenanceCount ?? json.errorCount ?? 0);
        sound.playSFX(maintCount > 0 ? 'coin' : 'levelup');
      }
    } catch {
      sound.playSFX('laser');
    } finally {
      setTestingAis(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setPendingPaidPlan(null);
      setIsTransferCheckoutOpen(false);
      setPayoutError('');
      setTransferError('');
      setLastEmailDelivery(null);
      fetchGeoCurrency().then((geo) => setGeoCurrency(geo)).catch(() => {});
      fetchAiStatusSnapshot();
      if (isOwnerAccount) {
        fetchOwnerRevenue();
      }
      if (!isGuest) {
        fetchUserWallet();
        fetchMyPaymentHistory();
      }
    }
  }, [isOpen, isOwnerAccount, isGuest, fetchOwnerRevenue, fetchUserWallet, fetchMyPaymentHistory, fetchAiStatusSnapshot]);

  useEffect(() => {
    if (isOpen && pendingPaidPlan) {
      const timer = window.setTimeout(() => {
        checkoutBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, pendingPaidPlan]);

  const handleCurrencyChange = (nextCode: SupportedCurrencyCode) => {
    const spec = getCurrencySpec(nextCode);
    saveCurrencyPreference(spec.code, geoCurrency.countryCode);
    setGeoCurrency((prev) => ({
      ...prev,
      currency: spec.code,
      symbol: spec.symbol,
      rateFromEur: spec.rateFromEur,
      decimals: spec.decimals,
    }));
  };

  if (!isOpen) return null;

  const safeSubscription = normalizeSubscriptionState(subscriptionState);
  const activePlanSpec = SUBSCRIPTION_PLANS[safeSubscription.plan] || SUBSCRIPTION_PLANS.free;
  const appQuota = getQuotaStats(safeSubscription, 'app');
  const gameQuota = getQuotaStats(safeSubscription, 'game');
  const filterQuota = getQuotaStats(safeSubscription, 'filter');
  const postQuota = getQuotaStats(safeSubscription, 'post');

  const handleSaveQuotasClick = async () => {
    if (!onSaveQuotas || savingQuotas) return;
    setSavingQuotas(true);
    try {
      const ok = await onSaveQuotas();
      if (ok) {
        sound.playSFX('coin');
        setNotice(translate(currentLang, 'quotasSavedToast'));
        setTimeout(() => setNotice(''), 3500);
      }
    } finally {
      setSavingQuotas(false);
    }
  };

  const handleResetQuotasClick = async (scope: 'self' | 'all' = 'self') => {
    if (!onResetQuotas || resettingQuotas) return;
    setResettingQuotas(true);
    try {
      const ok = await onResetQuotas(scope);
      if (ok) {
        sound.playSFX('levelup');
        setNotice(
          scope === 'all'
            ? translate(currentLang, 'allQuotasResetToast')
            : translate(currentLang, 'selfQuotasResetToast')
        );
        setTimeout(() => setNotice(''), 3500);
      }
    } finally {
      setResettingQuotas(false);
    }
  };

  const handleSelectPlan = (planId: SubscriptionPlanId) => {
    if (planId === 'free') {
      sound.playSFX('levelup');
      setPendingPaidPlan(null);
      onChangePlan('free');
      setNotice(translate(currentLang, 'planFreeActivatedToast'));
      setTimeout(() => setNotice(''), 2500);
      return;
    }

    sound.playSFX('coin');
    setPendingPaidPlan(planId);
  };

  const features = [
    {
      key: 'pro_badge' as const,
      title: translate(currentLang, 'featureProBadgeTitle'),
      desc: translate(currentLang, 'featureProBadgeDesc'),
      required: 'Plus / VIP',
    },
    {
      key: 'offline_favorites' as const,
      title: translate(currentLang, 'featureOfflineFavTitle'),
      desc: translate(currentLang, 'featureOfflineFavDesc'),
      required: 'Plus / VIP',
    },
    {
      key: 'export_html' as const,
      title: translate(currentLang, 'featureExportHtmlTitle'),
      desc: translate(currentLang, 'featureExportHtmlDesc'),
      required: 'Plus / VIP',
    },
    {
      key: 'playback_controls' as const,
      title: translate(currentLang, 'featurePlaybackTitle'),
      desc: translate(currentLang, 'featurePlaybackDesc'),
      required: 'Plus / VIP',
    },
    {
      key: 'long_clip_hd' as const,
      title: translate(currentLang, 'featureLongClipTitle'),
      desc: translate(currentLang, 'featureLongClipDesc'),
      required: 'Plus / VIP',
    },
    {
      key: 'priority_6ai' as const,
      title: translate(currentLang, 'featurePriority6AiTitle'),
      desc: translate(currentLang, 'featurePriority6AiDesc'),
      required: 'Plus / VIP',
    },
    {
      key: 'verified_badge' as const,
      title: translate(currentLang, 'featureVerifiedTitle'),
      desc: translate(currentLang, 'featureVerifiedDesc'),
      required: 'Plus / VIP',
    },
    {
      key: 'custom_profile_pro' as const,
      title: translate(currentLang, 'featureCustomProfileTitle'),
      desc: translate(currentLang, 'featureCustomProfileDesc'),
      required: 'Plus / VIP',
    },
    {
      key: 'ai_diagnostics' as const,
      title: translate(currentLang, 'featureAiDiagTitle'),
      desc: translate(currentLang, 'featureAiDiagDesc'),
      required: 'Plus / VIP',
    },
    {
      key: 'watermark_free_clip' as const,
      title: translate(currentLang, 'featureWatermarkFreeTitle'),
      desc: translate(currentLang, 'featureWatermarkFreeDesc'),
      required: 'Studio VIP',
    },
    {
      key: 'direct_download' as const,
      title: translate(currentLang, 'featureDirectDownloadTitle'),
      desc: translate(currentLang, 'featureDirectDownloadDesc'),
      required: 'Studio VIP',
    },
    {
      key: 'ad_free_vip' as const,
      title: translate(currentLang, 'featureAdFreeTitle'),
      desc: translate(currentLang, 'featureAdFreeDesc'),
      required: 'Studio VIP',
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-prevent-swipe="true"
      data-scrollable-modal="true"
      className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none animate-fadeIn overflow-hidden"
      onClick={onClose}
    >
      <div
        className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-950 border-0 rounded-none flex flex-col overflow-hidden text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 bg-gradient-to-r from-orange-600/20 via-neutral-950 to-neutral-950 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center text-black shadow-lg shadow-orange-500/25">
              <Crown className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-extrabold text-white">
                  {translate(currentLang, 'premiumPlansAndQuotasTitle')}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-orange-500/20 text-orange-300 border border-orange-400/40">
                  {activePlanSpec.name}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {isGuest
                  ? translate(currentLang, 'guestCheckoutHint')
                  : translateVars(currentLang, 'activeAccountLabel', {
                      name: currentUser.name,
                      contact: '@' + currentUser.username,
                    })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={geoCurrency.currency}
              onChange={(e) => handleCurrencyChange(e.target.value as SupportedCurrencyCode)}
              aria-label={translate(currentLang, 'localCurrencyAria')}
              title={translateVars(currentLang, 'detectedCountryTitle', { country: geoCurrency.countryName })}
              className="px-2 py-1.5 rounded-xl bg-black/60 border border-orange-400/35 text-[11px] font-bold text-orange-200 outline-none cursor-pointer"
            >
              {SUPPORTED_CURRENCY_LIST.map((spec) => (
                <option key={spec.code} value={spec.code}>
                  {spec.code} ({spec.symbol})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onClose}
              aria-label={translate(currentLang, 'closeBtn')}
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div
          className="p-4 sm:p-6 overflow-y-auto overscroll-y-contain touch-pan-y smooth-scroll-panel space-y-6 flex-1"
          style={{ scrollbarWidth: 'thin', scrollbarColor: 'rgba(249,115,22,0.5) transparent' }}
        >
          {quotaAlertMessage && (
            <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-400/45 text-amber-200 text-xs font-semibold flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>{quotaAlertMessage}</span>
            </div>
          )}

          {notice && (
            <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-xs font-semibold flex items-center justify-between gap-2 flex-wrap">
              <span className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{notice}</span>
              </span>
              {lastEmailDelivery?.previewUrl && (
                <a
                  href={lastEmailDelivery.previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-orange-300 underline"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{translate(currentLang, 'openEmailPreviewBtn')}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          {/* Owner Wallet & Payouts Dashboard */}
          {isOwnerAccount && (
            <section className="p-4 rounded-2xl bg-gradient-to-br from-emerald-500/15 via-neutral-900 to-neutral-900 border border-emerald-500/40 space-y-3.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-emerald-400" />
                  <div>
                    <h3 className="text-sm font-extrabold text-white">
                      {translate(currentLang, 'ownerWalletTitle')}
                    </h3>
                    <p className="text-[11px] text-emerald-300 font-mono">
                      {translateVars(currentLang, 'ownerModeLine', {
                        email: PLATFORM_RECIPIENT_LABEL,
                        mode:
                          revenueStats?.stripeMode === 'live'
                            ? translate(currentLang, 'stripeModeLive')
                            : translate(currentLang, 'stripeModeSandbox'),
                      })}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {onResetQuotas && (
                    <button
                      type="button"
                      onClick={() => handleResetQuotasClick('all')}
                      disabled={resettingQuotas}
                      className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-xs font-bold text-amber-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className={`w-3.5 h-3.5 ${resettingQuotas ? 'animate-spin' : ''}`} />
                      <span>{translate(currentLang, 'resetAllQuotasBtn')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={fetchOwnerRevenue}
                    disabled={loadingRevenue}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingRevenue ? 'animate-spin' : ''}`} />
                    <span>{translate(currentLang, 'refreshBtn')}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <div className="p-2.5 rounded-xl bg-black/50 border border-emerald-500/30">
                  <div className="text-[10px] text-slate-400">{translate(currentLang, 'subscriptionsLabel')}</div>
                  <div className="text-xs sm:text-sm font-black text-emerald-300 font-mono">
                    {formatLocalMoney(revenueStats?.subscriptionRevenueEur ?? 0, geoCurrency.currency)}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-black/50 border border-orange-500/30">
                  <div className="text-[10px] text-slate-400">{translate(currentLang, 'adsLabel')}</div>
                  <div className="text-xs sm:text-sm font-black text-orange-300 font-mono">
                    {formatLocalMoney(revenueStats?.adRevenueEur ?? 0, geoCurrency.currency)}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-black/50 border border-amber-500/30">
                  <div className="text-[10px] text-slate-400">{translate(currentLang, 'tipCommissionsLabel')}</div>
                  <div className="text-xs sm:text-sm font-black text-amber-300 font-mono">
                    {formatLocalMoney(revenueStats?.tipPlatformRevenueEur ?? 0, geoCurrency.currency)}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-black/50 border border-white/15">
                  <div className="text-[10px] text-slate-400">{translate(currentLang, 'alreadyTransferredLabel')}</div>
                  <div className="text-xs sm:text-sm font-black text-slate-200 font-mono">
                    {formatLocalMoney(revenueStats?.withdrawnEur ?? 0, geoCurrency.currency)}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/50 col-span-2 sm:col-span-1">
                  <div className="text-[10px] text-emerald-200 font-bold">{translate(currentLang, 'availableBalanceLabel')}</div>
                  <div className="text-sm sm:text-base font-black text-emerald-400 font-mono">
                    {formatLocalMoney(revenueStats?.availableBalanceEur ?? 0, geoCurrency.currency, { includeEurHint: true })}
                  </div>
                </div>
              </div>

              <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-200">
                {translate(currentLang, 'ownerZeroCostNote')}
              </div>

              {payoutError && (
                <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{payoutError}</span>
                </div>
              )}

              {/* Payout Account Config + Withdrawal Trigger */}
              <form onSubmit={handleSavePayoutConfig} className="p-3 rounded-xl bg-black/45 border border-white/10 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
                    <Landmark className="w-3.5 h-3.5 text-emerald-400" />
                    {translate(currentLang, 'payoutAccountTitle')}
                  </span>
                  <label className="text-[11px] text-slate-300 flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoPayoutEnabled}
                      onChange={(e) => setAutoPayoutEnabled(e.target.checked)}
                      className="accent-emerald-500"
                    />
                    {translate(currentLang, 'autoPayoutLabel')}
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={payoutMethod}
                    onChange={(e) => setPayoutMethod(e.target.value as 'iban' | 'paypal' | 'stripe_express')}
                    className="px-2.5 py-2 rounded-xl bg-neutral-950 border border-white/15 text-xs text-white outline-none focus:border-emerald-400"
                  >
                    <option value="iban">{translate(currentLang, 'payoutMethodIban')}</option>
                    <option value="paypal">PayPal</option>
                    <option value="stripe_express">Stripe Express</option>
                  </select>
                  <input
                    type="text"
                    value={payoutHolder}
                    onChange={(e) => setPayoutHolder(e.target.value)}
                    placeholder={translate(currentLang, 'payoutHolderPlaceholder')}
                    className="px-2.5 py-2 rounded-xl bg-neutral-950 border border-white/15 text-xs text-white outline-none focus:border-emerald-400"
                  />
                  <input
                    type="text"
                    value={payoutDestination}
                    onChange={(e) => setPayoutDestination(e.target.value)}
                    placeholder={payoutMethod === 'iban' ? 'FR76 .... ....' : translate(currentLang, 'payoutEmailPlaceholder')}
                    className="px-2.5 py-2 rounded-xl bg-neutral-950 border border-white/15 text-xs text-white font-mono outline-none focus:border-emerald-400"
                  />
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="submit"
                    disabled={savingPayoutConfig}
                    className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    {savingPayoutConfig ? translate(currentLang, 'payoutSavingLabel') : translate(currentLang, 'saveAccountBtn')}
                  </button>

                  <div className="flex-1 flex items-center gap-2 min-w-[200px]">
                    <input
                      type="number"
                      min={1}
                      step="0.01"
                      value={payoutAmountInput}
                      onChange={(e) => setPayoutAmountInput(e.target.value)}
                      placeholder={translateVars(currentLang, 'allBalancePlaceholder', {
                        amount: (revenueStats?.availableBalanceEur ?? 0).toFixed(2),
                      })}
                      className="w-32 px-2.5 py-2 rounded-xl bg-neutral-950 border border-white/15 text-xs text-white font-mono outline-none focus:border-emerald-400"
                    />
                    <button
                      type="button"
                      onClick={handleTriggerPayout}
                      disabled={withdrawing || (revenueStats?.availableBalanceEur ?? 0) < 1}
                      className="flex-1 px-3 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:opacity-95 disabled:opacity-45 text-black font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      <span>{withdrawing ? translate(currentLang, 'transferringLabel') : translate(currentLang, 'transferMyEarningsBtn')}</span>
                    </button>
                  </div>
                </div>
              </form>

              {revenueStats && revenueStats.payoutHistory && revenueStats.payoutHistory.length > 0 && (
                <div className="space-y-1 max-h-24 overflow-y-auto no-scrollbar">
                  <div className="text-[10px] font-bold text-emerald-300 uppercase tracking-wider">
                    {translate(currentLang, 'recentPayoutsLabel')}
                  </div>
                  {revenueStats.payoutHistory.slice(0, 4).map((po) => (
                    <div
                      key={po.id}
                      className="px-2.5 py-1.5 rounded-lg bg-black/45 border border-white/10 flex items-center justify-between text-[11px]"
                    >
                      <span className="text-slate-300 truncate">
                        {po.method.toUpperCase()} · {po.destinationMasked} (
                        {po.status === 'completed'
                          ? translate(currentLang, 'payoutCompleted')
                          : translate(currentLang, 'payoutScheduled')}
                        )
                      </span>
                      <span className="font-mono font-bold text-emerald-400 shrink-0">
                        -{Number(po.amountEur).toFixed(2)} €
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {revenueStats && revenueStats.transactions.length > 0 ? (
                <div className="space-y-1.5 max-h-36 overflow-y-auto no-scrollbar pt-1">
                  {revenueStats.transactions.slice(0, 8).map((tx) => {
                    const icon =
                      tx.purpose === 'ad_campaign'
                        ? '📣 '
                        : tx.purpose === 'creator_tip'
                        ? '💸 '
                        : '👑 ';
                    const creditEur = tx.purpose === 'creator_tip'
                      ? Number(tx.ownerNetEur ?? tx.platformFeeEur ?? tx.amountEur)
                      : Number(tx.amountEur);
                    return (
                      <div
                        key={tx.id}
                        className="px-3 py-2 rounded-xl bg-black/45 border border-white/10 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">
                            {icon}
                            {tx.description}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {tx.payerEmail} · {tx.cardBrand} •••• {tx.cardLast4}
                          </div>
                        </div>
                        <span className="font-mono font-extrabold text-emerald-400 shrink-0">
                          +{formatLocalMoney(creditEur, geoCurrency.currency)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">
                  {translate(currentLang, 'noPaymentsYetNotice')}
                </p>
              )}
            </section>
          )}

          {/* Direct Money Transfer ("Envoyer de l'argent") & Creator Wallet */}
          <section className="p-4 rounded-2xl bg-gradient-to-br from-cyan-500/10 via-neutral-900 to-neutral-900 border border-cyan-500/35 space-y-3.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Send className="w-5 h-5 text-cyan-400" />
                <div>
                  <h3 className="text-sm font-extrabold text-white">
                    {translate(currentLang, 'sendMoneyTitle')}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {translateVars(currentLang, 'sendMoneySubtitle', { email: PLATFORM_RECIPIENT_LABEL })}
                  </p>
                </div>
              </div>
              {!isGuest && walletSummary && (
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="px-2.5 py-1 rounded-xl bg-black/50 border border-emerald-500/35 text-emerald-300 font-mono font-bold">
                    {translate(currentLang, 'receivedLabel')} {formatLocalMoney(walletSummary.receivedTotalEur, geoCurrency.currency)}
                  </span>
                  <span className="px-2.5 py-1 rounded-xl bg-black/50 border border-cyan-500/35 text-cyan-300 font-mono font-bold">
                    {translate(currentLang, 'sentLabel')} {formatLocalMoney(walletSummary.sentTotalEur, geoCurrency.currency)}
                  </span>
                </div>
              )}
            </div>

            {transferError && (
              <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{transferError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setTransferTargetMode('creator');
                  setTransferError('');
                }}
                className={`p-2.5 rounded-xl border text-left text-xs font-bold cursor-pointer transition-all ${
                  transferTargetMode === 'creator'
                    ? 'bg-cyan-500/20 border-cyan-400 text-white'
                    : 'bg-black/45 border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                <div>{translate(currentLang, 'toCreatorOption')}</div>
                <div className="text-[10px] text-slate-400 font-normal">{translate(currentLang, 'toCreatorSplitHint')}</div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTransferTargetMode('owner');
                  setTransferError('');
                }}
                className={`p-2.5 rounded-xl border text-left text-xs font-bold cursor-pointer transition-all ${
                  transferTargetMode === 'owner'
                    ? 'bg-emerald-500/20 border-emerald-400 text-white'
                    : 'bg-black/45 border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                <div>{translate(currentLang, 'directToOwnerOption')}</div>
                <div className="text-[10px] text-emerald-300 font-mono font-normal truncate">
                  {translateVars(currentLang, 'directOwnerPercentTag', { email: PLATFORM_RECIPIENT_LABEL })}
                </div>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {transferTargetMode === 'creator' && (
                <input
                  type="text"
                  value={transferRecipientHandle}
                  onChange={(e) => setTransferRecipientHandle(e.target.value)}
                  placeholder={translate(currentLang, 'recipientHandlePlaceholder')}
                  className="px-3 py-2 rounded-xl bg-neutral-950 border border-white/15 text-xs text-white focus:outline-none focus:border-cyan-400 select-text"
                />
              )}
              <div className="flex items-center gap-1.5">
                {[1, 5, 10, 25].map((amt) => (
                  <button
                    key={`tr_${amt}`}
                    type="button"
                    onClick={() => setTransferAmountEur(amt)}
                    className={`flex-1 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                      transferAmountEur === amt
                        ? 'bg-cyan-500 text-black border-cyan-300'
                        : 'bg-black/50 text-slate-200 border-white/15'
                    }`}
                  >
                    {amt}€
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={1}
                max={5000}
                step="1"
                value={transferAmountEur}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v)) {
                    setTransferAmountEur(Math.max(1, Math.min(5000, Math.round(v * 100) / 100)));
                  }
                }}
                placeholder={translate(currentLang, 'amountPlaceholderEur')}
                className="px-3 py-2 rounded-xl bg-neutral-950 border border-white/15 text-xs text-white font-mono focus:outline-none focus:border-cyan-400 select-text"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                maxLength={120}
                value={transferMessage}
                onChange={(e) => setTransferMessage(e.target.value)}
                placeholder={translate(currentLang, 'transferReasonPlaceholder')}
                className="flex-1 px-3 py-2 rounded-xl bg-neutral-950 border border-white/15 text-xs text-white focus:outline-none focus:border-cyan-400 select-text"
              />
              <button
                type="button"
                onClick={() => {
                  setTransferError('');
                  if (transferTargetMode === 'creator' && !transferRecipientHandle.trim().replace(/^@+/, '')) {
                    setTransferError(translate(currentLang, 'errMissingRecipientHandle'));
                    return;
                  }
                  if (transferAmountEur < 1 || transferAmountEur > 5000) {
                    setTransferError(translate(currentLang, 'errTransferRange'));
                    return;
                  }
                  sound.playSFX('coin');
                  setIsTransferCheckoutOpen((v) => !v);
                }}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-400 hover:opacity-95 text-black text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>
                  {isTransferCheckoutOpen
                    ? translate(currentLang, 'hidePaymentBtn')
                    : translateVars(currentLang, 'sendAmountBtn', {
                        amount: formatLocalMoney(transferAmountEur, geoCurrency.currency),
                      })}
                </span>
              </button>
            </div>

            {isTransferCheckoutOpen && (
              <BankCardCheckoutBox
                title={
                  transferTargetMode === 'owner'
                    ? translateVars(currentLang, 'directOwnerTransferTitle', { email: PLATFORM_RECIPIENT_LABEL })
                    : translateVars(currentLang, 'directCreatorTransferTitle', {
                        username: transferRecipientHandle.trim().replace(/^@+/, ''),
                      })
                }
                subtitle={translateVars(currentLang, 'immediateTransferSub', { country: geoCurrency.countryName })}
                amountEur={transferAmountEur}
                currencyCode={geoCurrency.currency}
                countryCode={geoCurrency.countryCode}
                purpose="creator_tip"
                uid={currentUser.firebaseUid || currentUser.id}
                username={currentUser.username}
                payerEmail={currentUser.email || `${currentUser.username || 'visitor'}@multiscroll.app`}
                description={
                  transferTargetMode === 'owner'
                    ? translateVars(currentLang, 'ownerTransferDesc', { email: PLATFORM_RECIPIENT_LABEL })
                    : translateVars(currentLang, 'creatorTransferDesc', {
                        username: transferRecipientHandle.trim().replace(/^@+/, ''),
                      })
                }
                defaultHolderName={currentUser.name && currentUser.provider !== 'guest' ? currentUser.name : ''}
                recipientEmail={
                  transferTargetMode === 'owner'
                    ? PLATFORM_RECIPIENT_LABEL
                    : `@${transferRecipientHandle.trim().replace(/^@+/, '')} · ${PLATFORM_RECIPIENT_LABEL}`
                }
                customEndpoint="/api/transfers/send"
                extraBody={{
                  directToOwner: transferTargetMode === 'owner',
                  creatorUsername:
                    transferTargetMode === 'owner'
                      ? ''
                      : transferRecipientHandle.trim().replace(/^@+/, ''),
                  message: transferMessage.trim(),
                }}
                currentLang={currentLang}
                stripeConfigured={stripeConfigured}
                onStripeCheckout={onStripeCheckout}
                submitLabel={translateVars(currentLang, 'confirmSendAmountBtn', {
                  amount: formatLocalMoney(transferAmountEur, geoCurrency.currency),
                })}
                onCancel={() => setIsTransferCheckoutOpen(false)}
                onSuccess={(receipt) => {
                  sound.playSFX('levelup');
                  setIsTransferCheckoutOpen(false);
                  setTransferMessage('');
                  setNotice(
                    translateVars(currentLang, 'transferConfirmedToast', {
                      amount: formatLocalMoney(receipt.amountEur || transferAmountEur, geoCurrency.currency),
                      brand: receipt.cardBrand,
                      last4: receipt.cardLast4,
                    })
                  );
                  if (isOwnerAccount) fetchOwnerRevenue();
                  if (!isGuest) {
                    fetchUserWallet();
                    fetchMyPaymentHistory();
                  }
                  setTimeout(() => setNotice(''), 4500);
                }}
              />
            )}

            {/* Non-owner creator supporter escrow & card activation */}
            {!isGuest && !isOwnerAccount && walletSummary && currentUser.username && (
              <CreatorEscrowPayoutPanel
                username={currentUser.username}
                userEmail={currentUser.email}
                defaultHolderName={currentUser.name && currentUser.provider !== 'guest' ? currentUser.name : ''}
                walletSummary={walletSummary}
                currencyCode={geoCurrency.currency}
                currentLang={currentLang}
                onUpdated={(nextSummary, toastMessage) => {
                  setWalletSummary((prev) => (prev ? { ...prev, ...nextSummary } : prev));
                  if (toastMessage) {
                    setNotice(toastMessage);
                    setTimeout(() => setNotice(''), 5000);
                  }
                  fetchUserWallet();
                  fetchMyPaymentHistory();
                }}
              />
            )}
          </section>

          {/* Personal Receipts & Payment History for ALL Signed-In Users */}
          {!isGuest && (
            <section className="p-4 rounded-2xl bg-neutral-900/95 border border-white/10 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-orange-400" />
                  <div>
                    <h3 className="text-sm font-extrabold text-white">
                      {translate(currentLang, 'myReceiptsHistoryTitle')}
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      {translate(currentLang, 'myReceiptsHistorySubtitle')}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {myHistory?.stripeMode && (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${myHistory.stripeMode === 'live' ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300' : 'bg-amber-500/15 border-amber-500/35 text-amber-300'}`}>
                      {myHistory.stripeMode === 'live'
                        ? translate(currentLang, 'receiptModeLive')
                        : translate(currentLang, 'receiptModeSandbox')}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={fetchMyPaymentHistory}
                    disabled={loadingHistory}
                    className="px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${loadingHistory ? 'animate-spin' : ''}`} />
                    <span>{translate(currentLang, 'refreshBtn')}</span>
                  </button>
                </div>
              </div>

              {myHistory && (myHistory.transactions.length > 0 || myHistory.payouts.length > 0) ? (
                <div className="space-y-1.5 max-h-48 overflow-y-auto no-scrollbar">
                  {myHistory.payouts.map((po) => (
                    <div
                      key={po.id}
                      className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-emerald-200 truncate">
                          💸 {po.method.toUpperCase()} · {po.destinationMasked}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {new Date(po.createdAt).toLocaleDateString(currentLang)}
                        </div>
                      </div>
                      <span className="font-mono font-extrabold text-emerald-300 shrink-0">
                        {formatLocalMoney(po.amountEur, geoCurrency.currency)}
                      </span>
                    </div>
                  ))}
                  {myHistory.transactions.map((tx) => {
                    const isIncoming = tx.direction === 'incoming';
                    const displayAmount = isIncoming && typeof tx.creatorAmountEur === 'number'
                      ? tx.creatorAmountEur
                      : tx.amountEur;
                    return (
                      <div
                        key={tx.id}
                        className="px-3 py-2 rounded-xl bg-black/45 border border-white/10 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">
                            {isIncoming ? '💰 ' : tx.purpose === 'ad_campaign' ? '📣 ' : tx.purpose === 'creator_tip' ? '💸 ' : '👑 '}
                            {tx.description}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {isIncoming ? translate(currentLang, 'receiptDirectionIn') : translate(currentLang, 'receiptDirectionOut')} · {tx.cardBrand} •••• {tx.cardLast4} · {new Date(tx.createdAt).toLocaleDateString(currentLang)}
                          </div>
                        </div>
                        <span className={`font-mono font-extrabold shrink-0 ${isIncoming ? 'text-emerald-400' : 'text-orange-300'}`}>
                          {isIncoming ? '+' : '-'}{formatLocalMoney(displayAmount, geoCurrency.currency)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">
                  {translate(currentLang, 'noMyReceiptsHint')}
                </p>
              )}
            </section>
          )}

          {/* 1. Anti-Spam Daily Quotas Section */}
          <section className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-3.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-orange-400" />
                <h3 className="text-sm font-bold text-white">
                  {translateVars(currentLang, 'dailyQuotasTitle', { date: safeSubscription.quotaDate })}
                </h3>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] text-slate-400 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-orange-400" />
                  <span>
                    {translate(currentLang, 'antiSpamDelayLabel')}{' '}
                    {activePlanSpec.cooldownSeconds === 0
                      ? translate(currentLang, 'instantDelayLabel')
                      : translateVars(currentLang, 'secondsBetweenPostsLabel', {
                          s: activePlanSpec.cooldownSeconds,
                        })}
                  </span>
                </span>
                {onSaveQuotas && (
                  <button
                    type="button"
                    onClick={handleSaveQuotasClick}
                    disabled={savingQuotas}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>
                      {savingQuotas
                        ? translate(currentLang, 'savingProgressLabel')
                        : translate(currentLang, 'saveBtn')}
                    </span>
                  </button>
                )}
                {onResetQuotas && (
                  <button
                    type="button"
                    onClick={() => handleResetQuotasClick('self')}
                    disabled={resettingQuotas}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 border border-orange-400/45 text-orange-200 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className={`w-3.5 h-3.5 ${resettingQuotas ? 'animate-spin' : ''}`} />
                    <span>
                      {resettingQuotas
                        ? translate(currentLang, 'resettingProgressLabel')
                        : translate(currentLang, 'resetZeroBtn')}
                    </span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Apps Quota */}
              <div className="p-3 rounded-2xl bg-black/50 border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <AppWindow className="w-4 h-4 text-cyan-400" />
                    {translate(currentLang, 'appsQuotaLabel')}
                  </span>
                  <span className="font-mono text-cyan-300 font-bold">
                    {appQuota.used} / {appQuota.limit}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-500 to-blue-400 transition-all"
                    style={{ width: `${appQuota.pct}%` }}
                  />
                </div>
                <div className="text-[10px] text-slate-400">
                  {translateVars(currentLang, 'remainingTodayLabel', { n: appQuota.remaining })}
                </div>
              </div>

              {/* Games Quota */}
              <div className="p-3 rounded-2xl bg-black/50 border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <Gamepad2 className="w-4 h-4 text-orange-400" />
                    {translate(currentLang, 'gamesQuotaLabel')}
                  </span>
                  <span className="font-mono text-orange-300 font-bold">
                    {gameQuota.used} / {gameQuota.limit}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-orange-500 to-amber-400 transition-all"
                    style={{ width: `${gameQuota.pct}%` }}
                  />
                </div>
                <div className="text-[10px] text-slate-400">
                  {translateVars(currentLang, 'remainingTodayLabel', { n: gameQuota.remaining })}
                </div>
              </div>

              {/* Filters Quota */}
              <div className="p-3 rounded-2xl bg-black/50 border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <Camera className="w-4 h-4 text-rose-400" />
                    {translate(currentLang, 'filtersQuotaLabel')}
                  </span>
                  <span className="font-mono text-rose-300 font-bold">
                    {filterQuota.used} / {filterQuota.limit}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-rose-500 to-orange-400 transition-all"
                    style={{ width: `${filterQuota.pct}%` }}
                  />
                </div>
                <div className="text-[10px] text-slate-400">
                  {translateVars(currentLang, 'remainingTodayLabel', { n: filterQuota.remaining })}
                </div>
              </div>

              {/* General Media Posts Quota */}
              <div className="p-3 rounded-2xl bg-black/50 border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <Film className="w-4 h-4 text-amber-400" />
                    {translate(currentLang, 'postsQuotaLabel')}
                  </span>
                  <span className="font-mono text-amber-300 font-bold">
                    {postQuota.used} / {postQuota.limit}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 to-yellow-400 transition-all"
                    style={{ width: `${postQuota.pct}%` }}
                  />
                </div>
                <div className="text-[10px] text-slate-400">
                  {translateVars(currentLang, 'remainingTodayLabel', { n: postQuota.remaining })}
                </div>
              </div>
            </div>
          </section>

          {/* 2. Subscription Plans Grid */}
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-orange-400" />
              <span>{translate(currentLang, 'choosePlanPaymentTitle')}</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(['free', 'plus', 'studio'] as SubscriptionPlanId[]).map((planId) => {
                const spec = SUBSCRIPTION_PLANS[planId];
                const isCurrent = safeSubscription.plan === planId;
                const isSelectedCheckout = pendingPaidPlan === planId;
                return (
                  <div
                    key={planId}
                    className={`p-4 rounded-2xl border flex flex-col justify-between transition-all ${
                      isSelectedCheckout
                        ? 'bg-amber-500/15 border-amber-400 shadow-lg shadow-amber-500/20'
                        : isCurrent
                        ? 'bg-orange-500/15 border-orange-400 shadow-lg shadow-orange-500/15'
                        : 'bg-neutral-900 border-white/10 hover:border-orange-500/35'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-sm font-extrabold text-white">
                          {spec.name}
                        </span>
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-bold text-black"
                          style={{ backgroundColor: spec.accentHex }}
                        >
                          {spec.badgeLabel}
                        </span>
                      </div>
                      <div className="text-lg font-black text-orange-300 mb-1.5">
                        {planId === 'free'
                          ? spec.priceMonthly
                          : translateVars(currentLang, 'perMonthLabel', {
                              amount: formatLocalMoney(PLAN_PRICES_EUR[planId], geoCurrency.currency, {
                                includeEurHint: true,
                              }),
                            })}
                      </div>
                      <p className="text-[11px] text-slate-400 mb-3 leading-snug">
                        {spec.tagline}
                      </p>
                      <ul className="space-y-1.5 mb-4">
                        {spec.highlights.map((h, i) => (
                          <li
                            key={i}
                            className="text-[11px] text-slate-200 flex items-start gap-1.5"
                          >
                            <Check className="w-3.5 h-3.5 text-orange-400 shrink-0 mt-0.5" />
                            <span>{h}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      disabled={isCurrent}
                      onClick={() => handleSelectPlan(planId)}
                      className={`w-full py-2.5 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                        isCurrent
                          ? 'bg-white/15 text-orange-200 border border-orange-400/40 cursor-default'
                          : 'bg-gradient-to-r from-orange-500 to-amber-500 hover:opacity-95 text-black shadow-md shadow-orange-500/20'
                      }`}
                    >
                      {!isCurrent && planId !== 'free' && (
                        <CreditCard className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isCurrent
                          ? translate(currentLang, 'activePlanBadge')
                          : planId === 'free'
                          ? translate(currentLang, 'switchToFreeBtn')
                          : translateVars(currentLang, 'payAndActivateBtn', { badge: spec.badgeLabel })}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Paid Plan Bank Card Checkout Box (positioned right below plan selection & auto-scrolled into view) */}
          {pendingPaidPlan && (pendingPaidPlan === 'plus' || pendingPaidPlan === 'studio') && (
            <div ref={checkoutBoxRef} className="space-y-2.5">
              {isGuest && (
                <div className="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-between gap-2 flex-wrap text-xs">
                  <span className="text-cyan-100">
                    {translate(currentLang, 'guestPaySyncHint')}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onRequireAuth();
                    }}
                    className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold text-[11px] cursor-pointer shrink-0"
                  >
                    {translate(currentLang, 'googleSignInShortBtn')}
                  </button>
                </div>
              )}
              <BankCardCheckoutBox
                title={translateVars(currentLang, 'activatePlanTitle', {
                  name: SUBSCRIPTION_PLANS[pendingPaidPlan].name,
                })}
                subtitle={translateVars(currentLang, 'activatePlanSub', {
                  country: geoCurrency.countryName,
                  name: SUBSCRIPTION_PLANS[pendingPaidPlan].name,
                })}
                amountEur={PLAN_PRICES_EUR[pendingPaidPlan]}
                currencyCode={geoCurrency.currency}
                countryCode={geoCurrency.countryCode}
                purpose="subscription"
                planId={pendingPaidPlan}
                uid={currentUser.firebaseUid || currentUser.id}
                username={currentUser.username}
                payerEmail={currentUser.email || `${currentUser.username || 'visitor'}@multiscroll.app`}
                description={translateVars(currentLang, 'subscriptionPlanDesc', {
                  name: SUBSCRIPTION_PLANS[pendingPaidPlan].name,
                })}
                defaultHolderName={currentUser.name && currentUser.provider !== 'guest' ? currentUser.name : ''}
                currentLang={currentLang}
                stripeConfigured={stripeConfigured}
                onStripeCheckout={onStripeCheckout}
                submitLabel={translateVars(currentLang, 'payAndActivateSubmit', {
                  amount: formatLocalMoney(PLAN_PRICES_EUR[pendingPaidPlan], geoCurrency.currency),
                })}
                onCancel={() => setPendingPaidPlan(null)}
                onSuccess={(receipt, serverQuotaState) => {
                  sound.playSFX('levelup');
                  const activatedPlan = pendingPaidPlan;
                  onChangePlan(activatedPlan, receipt.id, serverQuotaState);
                  setPendingPaidPlan(null);
                  setNotice(
                    translateVars(currentLang, 'paymentAcceptedToast', {
                      brand: receipt.cardBrand,
                      last4: receipt.cardLast4,
                      name: SUBSCRIPTION_PLANS[activatedPlan].name,
                    })
                  );
                  if (isOwnerAccount) fetchOwnerRevenue();
                  if (!isGuest) fetchMyPaymentHistory();
                  setTimeout(() => setNotice(''), 4500);
                }}
              />
            </div>
          )}

          {/* 3. Feature Unlocks Status */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-bold text-white">
              {translate(currentLang, 'unlockedFeaturesTitle')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {features.map((f) => {
                const unlocked = hasFeatureUnlocked(safeSubscription, f.key);
                return (
                  <div
                    key={f.key}
                    className={`p-3 rounded-2xl border flex items-start gap-3 ${
                      unlocked
                        ? 'bg-emerald-500/10 border-emerald-500/30'
                        : 'bg-neutral-900/70 border-white/10 opacity-80'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        unlocked
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-white/10 text-slate-400'
                      }`}
                    >
                      {unlocked ? (
                        <Unlock className="w-4 h-4" />
                      ) : (
                        <Lock className="w-4 h-4 text-orange-400" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-white">
                          {f.title}
                        </span>
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold ${
                            unlocked
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-orange-500/20 text-orange-300'
                          }`}
                        >
                          {unlocked ? translate(currentLang, 'unlockedStatusLabel') : f.required}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                        {f.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 4. Live AI Status & Diagnostics Console */}
          <section className="p-4 rounded-2xl bg-gradient-to-br from-indigo-500/10 via-neutral-900 to-neutral-900 border border-indigo-400/35 space-y-3.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center text-indigo-300 shrink-0">
                  <Cpu className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-white">
                    {translate(currentLang, 'aiDiagSectionTitle')}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {translate(currentLang, 'aiDiagSectionSubtitle')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleRunAllAiHealthCheck}
                disabled={testingAis}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:opacity-95 disabled:opacity-50 text-black font-extrabold text-xs flex items-center gap-1.5 cursor-pointer shrink-0 shadow-md shadow-indigo-500/20"
              >
                <Activity className={`w-3.5 h-3.5 ${testingAis ? 'animate-pulse' : ''}`} />
                <span>
                  {testingAis
                    ? translate(currentLang, 'aiDiagTestingBtn')
                    : translate(currentLang, 'aiDiagTestAllBtn')}
                </span>
              </button>
            </div>

            {aiDiagReport && (
              <>
                <div className="px-3 py-2 rounded-xl bg-black/50 border border-white/10 flex items-center justify-between gap-2 flex-wrap text-xs">
                  <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="tabular-nums">
                      {translateVars(currentLang, 'aiDiagSummaryBanner', {
                        active: aiDiagReport.activeCount,
                        total: aiDiagReport.totalCount,
                      })}
                    </span>
                  </span>
                  <div className="flex items-center gap-2 text-[10px] font-mono tabular-nums">
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                      Live: {aiDiagReport.liveApiCount}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                      Studio: {aiDiagReport.studioEngineCount}
                    </span>
                    {Number(aiDiagReport.maintenanceCount ?? aiDiagReport.errorCount ?? 0) > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/40 inline-flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>
                          {translate(currentLang, 'aiDiagStatusError')}:{' '}
                          {aiDiagReport.maintenanceCount ?? aiDiagReport.errorCount}
                        </span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {aiDiagReport.items.map((ai) => {
                    const isMaintenance =
                      ai.availability === 'maintenance' || ai.status === 'error';
                    const isLive = !isMaintenance && ai.status === 'live_api';
                    const statusText = isMaintenance
                      ? translate(currentLang, 'aiDiagStatusError')
                      : isLive
                      ? translate(currentLang, 'aiDiagStatusLive')
                      : translate(currentLang, 'aiDiagStatusEngine');
                    return (
                      <div
                        key={ai.id}
                        className={`p-3 rounded-xl border space-y-1.5 ${
                          isMaintenance
                            ? 'bg-amber-500/10 border-amber-500/35'
                            : isLive
                            ? 'bg-emerald-500/10 border-emerald-500/30'
                            : 'bg-black/45 border-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-white truncate">
                            {ai.name}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[9px] font-bold shrink-0 ${
                              isMaintenance
                                ? 'bg-amber-500/20 border-amber-500/40 text-amber-200'
                                : isLive
                                ? 'bg-emerald-500/20 border-emerald-500/35 text-emerald-300'
                                : 'bg-cyan-500/20 border-cyan-500/35 text-cyan-300'
                            }`}
                          >
                            {isMaintenance ? (
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                            ) : (
                              <CheckCircle2 className="w-3 h-3 shrink-0" />
                            )}
                            <span>{statusText}</span>
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-300 font-semibold truncate">
                          {ai.role} · <span className="text-slate-400 font-mono">{ai.model}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                          <span className="truncate">{ai.detail}</span>
                          {ai.latencyMs > 0 && (
                            <span className="font-mono tabular-nums text-emerald-300 shrink-0">
                              {translateVars(currentLang, 'aiDiagLatencyMs', { ms: ai.latencyMs })}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>

          {/* 5. Transparent Creator Rules, Moderation & Monetization */}
          <section className="space-y-2.5 pt-2 border-t border-white/10">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>{translate(currentLang, 'creatorRulesSectionTitle')}</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-start gap-2.5">
                <Wallet className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold text-white">
                    {translate(currentLang, 'creatorRuleRevenueTitle')}
                  </div>
                  <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                    {translate(currentLang, 'creatorRuleRevenueDesc')}
                  </p>
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-2.5">
                <Radio className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold text-white">
                    {translate(currentLang, 'creatorRuleLiveTitle')}
                  </div>
                  <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                    {translate(currentLang, 'creatorRuleLiveDesc')}
                  </p>
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold text-white">
                    {translate(currentLang, 'creatorRuleSafetyTitle')}
                  </div>
                  <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                    {translate(currentLang, 'creatorRuleSafetyDesc')}
                  </p>
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-500/25 flex items-start gap-2.5">
                <Landmark className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold text-white">
                    {translate(currentLang, 'creatorRuleWithdrawalTitle')}
                  </div>
                  <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                    {translate(currentLang, 'creatorRuleWithdrawalDesc')}
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
