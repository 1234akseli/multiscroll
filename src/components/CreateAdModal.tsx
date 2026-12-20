import React, { useState, useEffect } from 'react';
import {
  X,
  Megaphone,
  Mail,
  Coins,
  Calendar,
  Users,
  Video,
  Globe,
  Upload,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  Loader2,
  AlertCircle,
  CreditCard,
  Wallet,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';
import { UserAccount } from '../utils/storage';
import { authFetch } from '../utils/authFetch';
import { getOrCreateVisitorId } from '../utils/subscriptionEngine';
import { uploadMediaWithResume } from '../utils/resumableUploadClient';
import {
  UserAdCampaign,
  calculateAdReach,
  normalizeWebsiteUrl,
  adStorage,
} from '../types/ads';
import { sound } from '../utils/audioEngine';
import {
  BankCardFields,
  CardDraft,
  validateCardDraft,
  PaymentReceipt,
  PLATFORM_RECIPIENT_LABEL,
  StripeCheckoutLaunchParams,
  StripeCheckoutLaunchResult,
} from './BankCardForm';
import { isOwnerAccount as checkIsOwnerAccount } from '../utils/postClassification';
import { resolvePostTitle } from '../utils/postDefaults';
import { sanitizeInappropriateWords } from '../utils/accountValidation';
import { getFirebaseIdToken, syncAdToFirestore } from '../firebase';
import {
  GeoCurrencyInfo,
  SUPPORTED_CURRENCY_LIST,
  SupportedCurrencyCode,
  detectLocalCurrencyClient,
  fetchGeoCurrency,
  formatLocalMoney,
  fromEur,
  getCurrencySpec,
  saveCurrencyPreference,
} from '../utils/currency';
import { SupportedLang, translate, translateVars } from '../utils/i18n';

interface CreateAdModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserAccount;
  onAdCreated: (ad: UserAdCampaign) => void;
  currentLang?: SupportedLang;
  stripeConfigured?: boolean;
  onStripeCheckoutAd?: (params: StripeCheckoutLaunchParams) => Promise<StripeCheckoutLaunchResult>;
}

const MAX_DURATION_DAYS = 90;

export const CreateAdModal: React.FC<CreateAdModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onAdCreated,
  currentLang = 'fr',
  stripeConfigured: stripeConfiguredProp,
  onStripeCheckoutAd,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Advertiser Email
  const [advertiserEmail, setAdvertiserEmail] = useState<string>(
    () => currentUser.email || adStorage.getSavedAdvertiserEmail() || ''
  );

  // Step 2: Money (€), Ad Duration (days), Players reached
  const [budgetEur, setBudgetEur] = useState<number>(25);
  const [durationDays, setDurationDays] = useState<number>(7);

  // Step 3: Imported Video + Website URL + Details
  const [videoUrl, setVideoUrl] = useState<string>('');
  const [videoFileName, setVideoFileName] = useState<string>('');
  const [isUploadingVideo, setIsUploadingVideo] = useState<boolean>(false);
  const [websiteUrl, setWebsiteUrl] = useState<string>('');
  const [brandName, setBrandName] = useState<string>(currentUser.name && currentUser.provider !== 'guest' ? currentUser.name : '');
  const [headline, setHeadline] = useState<string>('');
  const [ctaLabel, setCtaLabel] = useState<string>(() => translate(currentLang, 'adVisitSiteDefault'));

  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [createdSuccessAd, setCreatedSuccessAd] = useState<UserAdCampaign | null>(null);
  const [lastReceipt, setLastReceipt] = useState<PaymentReceipt | null>(null);
  const [emailDelivery, setEmailDelivery] = useState<{ deliveryMode: string; previewUrl: string | null } | null>(null);
  const [stripeConfigured, setStripeConfigured] = useState<boolean>(Boolean(stripeConfiguredProp));
  const [isStripeRedirecting, setIsStripeRedirecting] = useState<boolean>(false);
  const [geoCurrency, setGeoCurrency] = useState<GeoCurrencyInfo>(() => detectLocalCurrencyClient());
  const [ownerAdRevenue, setOwnerAdRevenue] = useState<{
    adRevenueEur: number;
    transactions: PaymentReceipt[];
  } | null>(null);
  const [loadingOwnerRev, setLoadingOwnerRev] = useState<boolean>(false);
  const isOwnerAccount =
    currentUser.provider !== 'guest' &&
    checkIsOwnerAccount(currentUser);

  const fetchOwnerAdRevenue = async () => {
    if (!isOwnerAccount) return;
    setLoadingOwnerRev(true);
    try {
      const token = await getFirebaseIdToken();
      const res = await fetch('/api/revenue', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.authorized) {
          const allTx: PaymentReceipt[] = Array.isArray(json.transactions) ? json.transactions : [];
          setOwnerAdRevenue({
            adRevenueEur: Number(json.adRevenueEur || 0),
            transactions: allTx.filter((t) => t.purpose === 'ad_campaign'),
          });
        }
      }
    } catch {
      // ignore
    } finally {
      setLoadingOwnerRev(false);
    }
  };
  const [card, setCard] = useState<CardDraft>({
    holderName: currentUser.name && currentUser.provider !== 'guest' ? currentUser.name : '',
    number: '',
    exp: '',
    cvv: '',
  });

  useEffect(() => {
    if (typeof stripeConfiguredProp === 'boolean') {
      setStripeConfigured(stripeConfiguredProp);
    }
  }, [stripeConfiguredProp]);

  useEffect(() => {
    if (isOpen) {
      setErrorMsg('');
      setCreatedSuccessAd(null);
      setEmailDelivery(null);
      if (typeof stripeConfiguredProp !== 'boolean') {
        fetch('/api/payments/stripe-status')
          .then((r) => (r.ok ? r.json() : null))
          .then((j) => {
            if (j) setStripeConfigured(Boolean(j.configured));
          })
          .catch(() => {});
      }
      fetchGeoCurrency().then((geo) => setGeoCurrency(geo)).catch(() => {});
      if (isOwnerAccount) fetchOwnerAdRevenue();
      const candidateEmail = currentUser.email || advertiserEmail || adStorage.getSavedAdvertiserEmail();
      if (candidateEmail && !advertiserEmail) {
        setAdvertiserEmail(candidateEmail);
      }
      if (!brandName && currentUser.name && currentUser.provider !== 'guest') {
        setBrandName(currentUser.name);
      }
      if (currentUser.isLoggedIn && currentUser.provider !== 'guest' && candidateEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidateEmail)) {
        adStorage.saveAdvertiserEmail(candidateEmail.trim().toLowerCase());
        setStep((prev) => (prev === 1 ? 2 : prev));
      }
    }
  }, [isOpen, isOwnerAccount, currentUser.email, currentUser.name, currentUser.provider, currentUser.isLoggedIn]);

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

  const reach = calculateAdReach(budgetEur, durationDays);

  const handleNextFromStep1 = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanEmail = advertiserEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg(translate(currentLang, 'errInvalidEmail'));
      return;
    }
    sound.playSFX('coin');
    adStorage.saveAdvertiserEmail(cleanEmail);
    setStep(2);
  };

  const handleNextFromStep2 = () => {
    setErrorMsg('');
    if (!Number.isFinite(budgetEur) || budgetEur < 5) {
      setErrorMsg(
        translateVars(currentLang, 'errMinBudget', {
          amount: formatLocalMoney(5, geoCurrency.currency, { includeEurHint: true }),
        })
      );
      return;
    }
    if (!Number.isFinite(durationDays) || durationDays < 1 || durationDays > MAX_DURATION_DAYS) {
      setErrorMsg(translateVars(currentLang, 'errInvalidDuration', { max: MAX_DURATION_DAYS }));
      return;
    }
    sound.playSFX('coin');
    setStep(3);
  };

  const handleVideoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');

    const isVideo =
      (file.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|avi|m4v)$/i.test(file.name)) &&
      !/\.(jpg|jpeg|png|webp|gif|bmp|svg|mp3|wav|ogg)$/i.test(file.name);

    if (!isVideo) {
      setErrorMsg(translate(currentLang, 'errVideoOnly'));
      e.target.value = '';
      return;
    }

    setIsUploadingVideo(true);
    setVideoFileName(file.name);
    const localPreviewUrl = URL.createObjectURL(file);
    setVideoUrl(localPreviewUrl);

    uploadMediaWithResume({
      file,
      onProgress: (pct) => {
        if (pct < 100) {
          setVideoFileName(`${file.name} (${pct}%)`);
        } else {
          setVideoFileName(file.name);
        }
      },
    })
      .then((res) => {
        if (res?.url) {
          setVideoUrl(res.url);
          setVideoFileName(file.name);
          sound.playSFX('levelup');
        }
      })
      .catch((err) => {
        console.warn('Upload vidéo pub erreur:', err);
        setVideoUrl('');
        setVideoFileName('');
        setErrorMsg((err instanceof Error && err.message) || translate(currentLang, 'errVideoUploadServerFail'));
      })
      .finally(() => {
        setIsUploadingVideo(false);
      });
  };

  const handleStripeCheckoutAd = async () => {
    setErrorMsg('');
    if (isUploadingVideo || videoUrl.startsWith('blob:')) {
      setErrorMsg(translate(currentLang, 'errUploadWait'));
      return;
    }
    const cleanEmail = advertiserEmail.trim().toLowerCase();
    const cleanVideo = videoUrl.trim();
    const cleanSite = normalizeWebsiteUrl(websiteUrl);
    const brandMod = sanitizeInappropriateWords(brandName);
    const headlineMod = sanitizeInappropriateWords(headline);
    const ctaMod = sanitizeInappropriateWords(ctaLabel);
    if (brandMod.blockedDangerous || headlineMod.blockedDangerous || ctaMod.blockedDangerous) {
      setErrorMsg(brandMod.reason || headlineMod.reason || ctaMod.reason || translate(currentLang, 'errDangerousContentBlocked'));
      sound.playSFX('laser');
      return;
    }
    if (!cleanVideo || cleanVideo.startsWith('data:video/')) {
      setErrorMsg(translate(currentLang, 'errNoVideo'));
      return;
    }
    if (
      /^(javascript|vbscript):/i.test(cleanVideo) ||
      /\.(jpg|jpeg|png|webp|gif|bmp|svg)(\?.*)?$/i.test(cleanVideo) ||
      cleanVideo.startsWith('data:image/')
    ) {
      setErrorMsg(translate(currentLang, 'errInvalidVideoFormat'));
      return;
    }
    if (!websiteUrl.trim() || !/^https?:\/\/.+\..+/i.test(cleanSite)) {
      setErrorMsg(translate(currentLang, 'errInvalidWebsite'));
      return;
    }

    setIsStripeRedirecting(true);
    try {
      const now = Date.now();
      const safeBrand = brandMod.sanitized.trim() || cleanEmail.split('@')[0] || translate(currentLang, 'defaultAdvertiserName');
      const safeHeadline = resolvePostTitle(headlineMod.sanitized, currentLang);
      const safeCta = ctaMod.sanitized.trim() || translate(currentLang, 'adVisitSiteDefault');
      const roundedBudget = Math.max(5, Math.round(budgetEur));
      const localAmount = fromEur(roundedBudget, geoCurrency.currency);
      const pendingDraft = {
        id: `ad_${now}_${Math.random().toString(36).slice(2, 7)}`,
        advertiserEmail: cleanEmail,
        brandName: safeBrand,
        title: safeHeadline,
        description: '',
        ctaLabel: safeCta,
        videoUrl: cleanVideo,
        websiteUrl: cleanSite,
        budgetEur: roundedBudget,
        localCurrency: geoCurrency.currency,
        localAmount,
        countryCode: geoCurrency.countryCode,
        durationDays: Math.round(durationDays),
        estimatedPlayers: reach.estimatedPlayers,
        estimatedPlayersPerDay: reach.estimatedPlayersPerDay,
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + Math.round(durationDays) * 24 * 60 * 60 * 1000).toISOString(),
      };
      try {
        sessionStorage.setItem('multiscroll_pending_ad_draft', JSON.stringify(pendingDraft));
        localStorage.setItem('multiscroll_pending_ad_draft', JSON.stringify(pendingDraft));
      } catch {}

      const chargeDesc = translateVars(currentLang, 'adChargeDesc', {
        brand: safeBrand,
        days: Math.round(durationDays),
      });

      if (onStripeCheckoutAd) {
        const result = await onStripeCheckoutAd({
          purpose: 'ad_campaign',
          amountEur: roundedBudget,
          localCurrency: geoCurrency.currency,
          localAmount,
          countryCode: geoCurrency.countryCode,
          payerEmail: cleanEmail,
          description: chargeDesc,
          pendingAdDraft: pendingDraft,
        });
        if (!result.ok && result.error) {
          setErrorMsg(result.error);
        }
        return;
      }

      const res = await authFetch('/api/payments/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purpose: 'ad_campaign',
          uid: currentUser.firebaseUid || currentUser.id,
          username: currentUser.username,
          visitorId: getOrCreateVisitorId(),
          amountEur: roundedBudget,
          localCurrency: geoCurrency.currency,
          localAmount,
          countryCode: geoCurrency.countryCode,
          payerEmail: cleanEmail,
          description: chargeDesc,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(json?.error || translate(currentLang, 'stripeLaunchErr'));
        return;
      }
      if (json?.url) {
        try {
          if (window.top && window.top !== window.self) {
            window.top.location.assign(json.url);
            return;
          }
        } catch {
          // ignore cross-origin top fallback
        }
        window.location.assign(json.url);
        return;
      }
      setErrorMsg(json?.message || translate(currentLang, 'stripeSandboxHint'));
    } catch {
      setErrorMsg(translate(currentLang, 'stripeNetErr'));
    } finally {
      setIsStripeRedirecting(false);
    }
  };

  const handleSubmitCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (isUploadingVideo || videoUrl.startsWith('blob:')) {
      setErrorMsg(translate(currentLang, 'errUploadWait'));
      return;
    }

    const cleanEmail = advertiserEmail.trim().toLowerCase();
    const cleanVideo = videoUrl.trim();
    const cleanSite = normalizeWebsiteUrl(websiteUrl);

    const brandMod = sanitizeInappropriateWords(brandName);
    const headlineMod = sanitizeInappropriateWords(headline);
    const ctaMod = sanitizeInappropriateWords(ctaLabel);
    if (brandMod.blockedDangerous || headlineMod.blockedDangerous || ctaMod.blockedDangerous) {
      setErrorMsg(
        brandMod.reason || headlineMod.reason || ctaMod.reason || translate(currentLang, 'errDangerousContentBlocked')
      );
      sound.playSFX('laser');
      return;
    }

    if (!cleanVideo || cleanVideo.startsWith('data:video/')) {
      setErrorMsg(translate(currentLang, 'errNoVideo'));
      return;
    }
    if (
      /^(javascript|vbscript):/i.test(cleanVideo) ||
      /\.(jpg|jpeg|png|webp|gif|bmp|svg)(\?.*)?$/i.test(cleanVideo) ||
      cleanVideo.startsWith('data:image/')
    ) {
      setErrorMsg(translate(currentLang, 'errInvalidVideoFormat'));
      return;
    }
    if (!websiteUrl.trim() || !/^https?:\/\/.+\..+/i.test(cleanSite)) {
      setErrorMsg(translate(currentLang, 'errInvalidWebsite'));
      return;
    }

    const cardErr = validateCardDraft(card, currentLang);
    if (cardErr) {
      setErrorMsg(cardErr);
      sound.playSFX('wasted');
      return;
    }

    setIsSubmitting(true);
    const now = Date.now();
    const safeBrand = brandMod.sanitized.trim() || cleanEmail.split('@')[0] || translate(currentLang, 'defaultAdvertiserName');
    const safeHeadline = resolvePostTitle(headlineMod.sanitized, currentLang);
    const safeCta = ctaMod.sanitized.trim() || translate(currentLang, 'adVisitSiteDefault');
    const roundedBudget = Math.max(5, Math.round(budgetEur));
    const localAmount = fromEur(roundedBudget, geoCurrency.currency);

    let receipt: PaymentReceipt | null = null;
    const visitorId = getOrCreateVisitorId();
    const token = await getFirebaseIdToken().catch(() => null);
    try {
      const chargeRes = await fetch('/api/payments/charge', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(currentUser.firebaseUid ? { 'x-user-uid': currentUser.firebaseUid } : {}),
          ...(currentUser.username ? { 'x-username': currentUser.username } : {}),
          'x-visitor-id': visitorId,
        },
        body: JSON.stringify({
          purpose: 'ad_campaign',
          uid: currentUser.firebaseUid || currentUser.id,
          username: currentUser.username,
          visitorId,
          amountEur: roundedBudget,
          localCurrency: geoCurrency.currency,
          localAmount,
          countryCode: geoCurrency.countryCode,
          payerEmail: cleanEmail,
          description: translateVars(currentLang, 'adChargeDesc', {
            brand: safeBrand,
            days: Math.round(durationDays),
          }),
          card: {
            holderName: card.holderName.trim(),
            number: card.number.replace(/\D/g, ''),
            exp: card.exp.trim(),
            cvv: card.cvv.trim(),
          },
        }),
      });
      const chargeJson = await chargeRes.json();
      if (!chargeRes.ok || !chargeJson?.success || !chargeJson?.transaction) {
        setErrorMsg(chargeJson?.error || translate(currentLang, 'cardDeclinedErr'));
        sound.playSFX('wasted');
        setIsSubmitting(false);
        return;
      }
      receipt = chargeJson.transaction as PaymentReceipt;
      setLastReceipt(receipt);
    } catch {
      setErrorMsg(translate(currentLang, 'cardNetErr'));
      setIsSubmitting(false);
      return;
    }

    const draftPayload: UserAdCampaign = {
      id: `ad_${now}_${Math.random().toString(36).slice(2, 7)}`,
      advertiserEmail: cleanEmail,
      brandName: safeBrand,
      title: safeHeadline,
      description: '',
      ctaLabel: safeCta,
      videoUrl: cleanVideo,
      websiteUrl: cleanSite,
      budgetEur: roundedBudget,
      localCurrency: geoCurrency.currency,
      localAmount,
      countryCode: geoCurrency.countryCode,
      durationDays: Math.round(durationDays),
      estimatedPlayers: reach.estimatedPlayers,
      estimatedPlayersPerDay: reach.estimatedPlayersPerDay,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + Math.round(durationDays) * 24 * 60 * 60 * 1000).toISOString(),
      payment: {
        transactionId: receipt.id,
        cardBrand: receipt.cardBrand,
        cardLast4: receipt.cardLast4,
        recipientEmail: PLATFORM_RECIPIENT_LABEL,
      },
    };

    try {
      const res = await fetch('/api/ads', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(draftPayload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(json?.error || translate(currentLang, 'errAdServerFail'));
        sound.playSFX('wasted');
        setIsSubmitting(false);
        return;
      }
      const savedAd: UserAdCampaign = json?.ad ? (json.ad as UserAdCampaign) : draftPayload;
      await syncAdToFirestore({
        ...savedAd,
        transactionId: receipt.id,
      }).catch(() => {});

      const existingAds = adStorage.loadAds().filter((a) => a.id !== savedAd.id);
      adStorage.saveAds([savedAd, ...existingAds]);
      onAdCreated(savedAd);
      if (isOwnerAccount) fetchOwnerAdRevenue();
      setEmailDelivery(json?.emailDelivery || null);
      sound.playSFX('levelup');
      setCreatedSuccessAd(savedAd);
    } catch (err) {
      console.warn('Erreur sauvegarde campagne /api/ads:', err);
      setErrorMsg(translate(currentLang, 'errAdNetwork'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setCard((prev) => ({ ...prev, number: '', exp: '', cvv: '' }));
    setLastReceipt(null);
    setEmailDelivery(null);
    setStep(1);
    setCreatedSuccessAd(null);
    setErrorMsg('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-prevent-swipe="true"
      data-scrollable-modal="true"
      className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none animate-fadeIn overflow-hidden"
      onClick={resetAndClose}
    >
      <div
        className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-950 border-0 rounded-none flex flex-col overflow-hidden text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 bg-gradient-to-r from-orange-500/20 via-neutral-950 to-neutral-950 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-black flex items-center justify-center shadow-lg shadow-orange-500/25">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                {translate(currentLang, 'createAdsModalTitle')}
              </h2>
              <p className="text-[11px] text-orange-300 font-medium">
                {translate(currentLang, 'createAdsModalSub')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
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
              onClick={resetAndClose}
              aria-label={translate(currentLang, 'closeBtn')}
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Stepper Bar */}
        {!createdSuccessAd && (
          <div className="px-4 sm:px-6 py-3 bg-neutral-900/90 border-b border-white/10 flex items-center justify-between gap-2 text-[11px] font-bold shrink-0">
            <button
              type="button"
              onClick={() => step > 1 && setStep(1)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full transition-colors ${
                step === 1
                  ? 'bg-orange-500 text-black'
                  : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 cursor-pointer'
              }`}
            >
              <span>{translate(currentLang, 'step1Email')}</span>
            </button>
            <span className="text-slate-600">→</span>
            <button
              type="button"
              onClick={() => step > 2 && setStep(2)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full transition-colors ${
                step === 2
                  ? 'bg-orange-500 text-black'
                  : step > 2
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 cursor-pointer'
                  : 'bg-white/5 text-slate-400'
              }`}
            >
              <span>{translate(currentLang, 'step2BudgetPlayers')}</span>
            </button>
            <span className="text-slate-600">→</span>
            <span
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full ${
                step === 3 ? 'bg-orange-500 text-black' : 'bg-white/5 text-slate-400'
              }`}
            >
              <span>{translate(currentLang, 'step3VideoSite')}</span>
            </span>
          </div>
        )}

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 no-scrollbar flex-1">
          {isOwnerAccount && (
            <section className="p-3.5 rounded-2xl bg-gradient-to-br from-emerald-500/15 via-neutral-900 to-neutral-900 border border-emerald-500/40 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-emerald-400" />
                  <div>
                    <h3 className="text-xs font-extrabold text-white">
                      {translateVars(currentLang, 'ownerAdRevenueTitle', { email: PLATFORM_RECIPIENT_LABEL })}
                    </h3>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-black text-emerald-400">
                    {formatLocalMoney(ownerAdRevenue?.adRevenueEur ?? 0, geoCurrency.currency, { includeEurHint: true })}
                  </span>
                  <button
                    type="button"
                    onClick={fetchOwnerAdRevenue}
                    disabled={loadingOwnerRev}
                    aria-label={translate(currentLang, 'refreshAdRevAria')}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingOwnerRev ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>
              {ownerAdRevenue && ownerAdRevenue.transactions.length > 0 && (
                <div className="space-y-1 max-h-28 overflow-y-auto no-scrollbar">
                  {ownerAdRevenue.transactions.slice(0, 5).map((tx) => (
                    <div
                      key={tx.id}
                      className="px-2.5 py-1.5 rounded-xl bg-black/50 border border-white/10 flex items-center justify-between text-[11px]"
                    >
                      <span className="truncate text-slate-200">{tx.description}</span>
                      <span className="font-mono font-bold text-emerald-400 shrink-0 ml-2">
                        +{Number(tx.amountEur).toFixed(2)} €
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {createdSuccessAd ? (
            <div className="py-4 text-center space-y-4">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center text-emerald-400 shadow-lg shadow-emerald-500/20">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div className="space-y-1">
                <h3 className="text-xl font-extrabold text-white">
                  {translate(currentLang, 'campaignActivatedTitle')}
                </h3>
                <p className="text-xs text-slate-300">
                  {translate(currentLang, 'campaignActivatedDesc')}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-left">
                <div className="p-3 rounded-2xl bg-neutral-900 border border-white/10">
                  <div className="text-[10px] text-slate-400">{translate(currentLang, 'budgetInvestedLabel')}</div>
                  <div className="text-sm sm:text-base font-extrabold text-orange-400">
                    {formatLocalMoney(createdSuccessAd.budgetEur, createdSuccessAd.localCurrency || geoCurrency.currency, { includeEurHint: true })}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-neutral-900 border border-white/10">
                  <div className="text-[10px] text-slate-400">{translate(currentLang, 'activeDurationLabel')}</div>
                  <div className="text-base font-extrabold text-white">
                    {translateVars(currentLang, 'daysUnitPlural', { n: createdSuccessAd.durationDays })}
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-neutral-900 border border-orange-500/30">
                  <div className="text-[10px] text-orange-300">{translate(currentLang, 'estimatedPlayersLabel')}</div>
                  <div className="text-base font-extrabold text-emerald-400">
                    ~{createdSuccessAd.estimatedPlayers.toLocaleString(currentLang)}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-neutral-900 border border-white/10 text-left flex items-center justify-between gap-2 text-xs">
                <div className="truncate">
                  <span className="text-slate-400">{translate(currentLang, 'linkedSiteLabel')} </span>
                  <span className="text-orange-300 font-bold">{createdSuccessAd.websiteUrl}</span>
                </div>
                <a
                  href={createdSuccessAd.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold shrink-0"
                >
                  {translate(currentLang, 'testLinkBtn')}
                </a>
              </div>

              {(lastReceipt || createdSuccessAd.payment) && (
                <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/35 text-left text-xs space-y-1">
                  <div className="flex items-center justify-between font-bold text-emerald-300">
                    <span>{translate(currentLang, 'cardPaymentValidatedLabel')}</span>
                    <span className="font-mono">
                      {formatLocalMoney(createdSuccessAd.budgetEur, createdSuccessAd.localCurrency || geoCurrency.currency, { includeEurHint: true })}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-300">
                    {(lastReceipt?.cardBrand || createdSuccessAd.payment?.cardBrand)} ••••{' '}
                    {lastReceipt?.cardLast4 || createdSuccessAd.payment?.cardLast4} · {translate(currentLang, 'paidToLabel')}{' '}
                    <span className="text-orange-300 font-semibold">{PLATFORM_RECIPIENT_LABEL}</span>
                  </div>
                  {emailDelivery && (
                    <div className="pt-1 flex items-center justify-between gap-2 flex-wrap text-[11px] text-cyan-200 border-t border-white/10 mt-1">
                      <span className="flex items-center gap-1">
                        <Mail className="w-3.5 h-3.5 text-cyan-400" />
                        <span>
                          {translateVars(currentLang, 'emailReceiptSentToast', {
                            mode:
                              emailDelivery.deliveryMode === 'smtp'
                                ? translate(currentLang, 'emailModeLiveBadge')
                                : translate(currentLang, 'emailModePreviewBadge'),
                          })}
                        </span>
                      </span>
                      {emailDelivery.previewUrl && (
                        <a
                          href={emailDelivery.previewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-bold text-orange-300 underline"
                        >
                          <span>{translate(currentLang, 'openEmailPreviewBtn')}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={resetAndClose}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 text-black font-extrabold text-sm shadow-lg shadow-orange-500/25 cursor-pointer"
              >
                {translate(currentLang, 'closeAndViewFeedBtn')}
              </button>
            </div>
          ) : step === 1 ? (
            <form onSubmit={handleNextFromStep1} className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-orange-500/10 border border-orange-500/25 text-xs text-orange-200 leading-relaxed">
                {translate(currentLang, 'step1HelpBanner')}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-orange-400" />
                  <span>{translate(currentLang, 'advertiserEmailLabel')}</span>
                </label>
                <input
                  type="email"
                  required
                  value={advertiserEmail}
                  onChange={(e) => setAdvertiserEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-900 border border-white/15 focus:border-orange-500 outline-none text-sm text-white placeholder:text-slate-500"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 hover:opacity-95 text-black font-extrabold text-sm shadow-lg shadow-orange-500/25 flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{translateVars(currentLang, 'continueToBudgetBtn', { currency: geoCurrency.currency })}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : step === 2 ? (
            <div className="space-y-4">
              {/* Budget Input */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-200 flex items-center justify-between gap-2 flex-wrap">
                  <span className="flex items-center gap-1.5">
                    <Coins className="w-4 h-4 text-orange-400" />
                    {translateVars(currentLang, 'amountToInvestLabel', {
                      country: geoCurrency.countryName,
                      currency: geoCurrency.currency,
                    })}
                  </span>
                  <span className="text-orange-400 font-mono text-sm font-extrabold">
                    {formatLocalMoney(budgetEur || 5, geoCurrency.currency, { includeEurHint: true })}
                  </span>
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {[10, 25, 50, 100, 250].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        sound.playSFX('coin');
                        setBudgetEur(val);
                      }}
                      className={`py-2 px-1 rounded-xl text-[11px] font-extrabold border transition-all cursor-pointer truncate ${
                        budgetEur === val
                          ? 'bg-orange-500 text-black border-orange-400 shadow-md shadow-orange-500/25'
                          : 'bg-neutral-900 text-slate-200 border-white/10 hover:border-orange-500/40'
                      }`}
                    >
                      {formatLocalMoney(val, geoCurrency.currency)}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={5}
                  max={10000}
                  value={budgetEur}
                  onChange={(e) => setBudgetEur(Math.max(0, Number(e.target.value) || 0))}
                  onBlur={() => setBudgetEur((prev) => Math.max(5, Math.round(prev || 5)))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-900 border border-white/15 focus:border-orange-500 outline-none text-sm text-white font-mono"
                />
              </div>

              {/* Duration in Days */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-200 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-orange-400" />
                    {translate(currentLang, 'adDaysCountLabel')}
                  </span>
                  <span className="text-white font-mono text-sm font-extrabold">
                    {translateVars(currentLang, 'daysUnitPlural', { n: durationDays })}
                  </span>
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {[3, 7, 14, 30].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDurationDays(d)}
                      className={`py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        durationDays === d
                          ? 'bg-orange-500/25 text-orange-200 border-orange-400'
                          : 'bg-neutral-900 text-slate-300 border-white/10 hover:border-orange-500/40'
                      }`}
                    >
                      {translateVars(currentLang, 'daysChipBtn', { n: d })}
                    </button>
                  ))}
                </div>
                <input
                  type="range"
                  min={1}
                  max={60}
                  value={durationDays}
                  onChange={(e) => setDurationDays(Number(e.target.value))}
                  className="w-full accent-orange-500 cursor-pointer"
                />
              </div>

              {/* Live Estimated Players Reached Card */}
              <div className="p-4 rounded-2xl bg-gradient-to-br from-orange-500/15 via-neutral-900 to-neutral-900 border border-orange-500/40 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-orange-200 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-orange-400" />
                    {translate(currentLang, 'playersWhoWillSeeLabel')}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold border border-emerald-500/30">
                    {translate(currentLang, 'liveEstimateBadge')}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-2 flex-wrap">
                  <div className="text-2xl sm:text-3xl font-black text-white">
                    {translateVars(currentLang, 'adPlayersReached', { n: reach.estimatedPlayers.toLocaleString(currentLang) })}
                  </div>
                  <div className="text-xs text-orange-300 font-semibold">
                    {translateVars(currentLang, 'playersPerDayLabel', { n: reach.estimatedPlayersPerDay.toLocaleString(currentLang) })}
                  </div>
                </div>
                <div className="text-[11px] text-slate-300 flex items-center justify-between pt-2 border-t border-white/10">
                  <span>{translateVars(currentLang, 'durationSummaryLabel', { n: durationDays })}</span>
                  <span>
                    {translateVars(currentLang, 'avgCostPerDayLabel', {
                      amount: formatLocalMoney(reach.dailyBudget, geoCurrency.currency),
                    })}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-3 rounded-2xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{translate(currentLang, 'backBtn')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleNextFromStep2}
                  className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 hover:opacity-95 text-black font-extrabold text-sm shadow-lg shadow-orange-500/25 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>{translate(currentLang, 'continueToVideoSiteBtn')}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitCampaign} className="space-y-4">
              {/* Import Video */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <Video className="w-4 h-4 text-orange-400" />
                  <span>{translate(currentLang, 'importAdVideoLabel')}</span>
                </label>

                <label className="block p-4 rounded-2xl border-2 border-dashed border-orange-500/40 bg-neutral-900/80 hover:bg-neutral-900 hover:border-orange-400 transition-all text-center cursor-pointer">
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,video/*"
                    onChange={handleVideoFileChange}
                    className="hidden"
                  />
                  {isUploadingVideo ? (
                    <div className="flex items-center justify-center gap-2 text-xs text-orange-300 font-bold py-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{translateVars(currentLang, 'uploadingVideoLabel', { name: videoFileName })}</span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 py-1">
                      <Upload className="w-6 h-6 text-orange-400" />
                      <span className="text-xs font-bold text-white">
                        {videoFileName
                          ? translateVars(currentLang, 'videoLoadedLabel', { name: videoFileName })
                          : translate(currentLang, 'clickToImportVideoLabel')}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {translate(currentLang, 'verticalVideoHint')}
                      </span>
                    </div>
                  )}
                </label>

                {videoUrl && (
                  <div className="rounded-2xl overflow-hidden bg-black border border-orange-500/30">
                    <video
                      src={videoUrl}
                      controls
                      muted
                      loop
                      playsInline
                      onError={() => {
                        if (/^https?:\/\//i.test(videoUrl) && !videoUrl.includes('/api/media-proxy')) {
                          setVideoUrl(`/api/media-proxy?url=${encodeURIComponent(videoUrl)}`);
                        } else if (videoUrl.startsWith('/uploads/')) {
                          setVideoUrl(videoUrl.replace(/^\/uploads\//, '/cdn/media/'));
                        }
                      }}
                      className="w-full max-h-44 object-contain mx-auto"
                    />
                  </div>
                )}

                <input
                  type="text"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder={translate(currentLang, 'orPasteVideoUrlPlaceholder')}
                  className="w-full px-3.5 py-2 rounded-xl bg-neutral-900 border border-white/15 focus:border-orange-500 outline-none text-xs text-slate-200 placeholder:text-slate-500"
                />
              </div>

              {/* Website URL */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-orange-400" />
                  <span>{translate(currentLang, 'websiteUrlLabel')}</span>
                </label>
                <input
                  type="text"
                  required
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-900 border border-white/15 focus:border-orange-500 outline-none text-sm text-white placeholder:text-slate-500"
                />
              </div>

              {/* Brand & Title */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-300">
                    {translate(currentLang, 'brandCreatorNameLabel')}
                  </label>
                  <input
                    type="text"
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    placeholder={translate(currentLang, 'brandPlaceholder')}
                    className="w-full px-3 py-2 rounded-xl bg-neutral-900 border border-white/15 focus:border-orange-500 outline-none text-xs text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-300">
                    {translate(currentLang, 'ctaButtonTextLabel')}
                  </label>
                  <input
                    type="text"
                    value={ctaLabel}
                    onChange={(e) => setCtaLabel(e.target.value)}
                    placeholder={translate(currentLang, 'adVisitSiteDefault')}
                    className="w-full px-3 py-2 rounded-xl bg-neutral-900 border border-white/15 focus:border-orange-500 outline-none text-xs text-white"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-300">
                  {translate(currentLang, 'adTitleSloganLabel')}
                </label>
                <input
                  type="text"
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder={translate(currentLang, 'headlinePlaceholder')}
                  className="w-full px-3 py-2 rounded-xl bg-neutral-900 border border-white/15 focus:border-orange-500 outline-none text-xs text-white"
                />
              </div>

              {stripeConfigured && (
                <div className="p-3 rounded-2xl bg-indigo-500/10 border border-indigo-400/35 space-y-2">
                  <button
                    type="button"
                    onClick={handleStripeCheckoutAd}
                    disabled={isStripeRedirecting || isSubmitting || isUploadingVideo}
                    className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-extrabold text-xs shadow-lg shadow-indigo-500/20 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isStripeRedirecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ExternalLink className="w-4 h-4" />}
                    <span>
                      {translateVars(currentLang, 'payAdWithStripeBtn', {
                        amount: formatLocalMoney(Math.max(5, Math.round(budgetEur)), geoCurrency.currency),
                      })}
                    </span>
                  </button>
                  <p className="text-[10px] text-indigo-200/80 text-center">
                    {translate(currentLang, 'stripeCheckoutAdNotice')}
                  </p>
                </div>
              )}

              {/* Bank Card Payment Section */}
              <BankCardFields
                card={card}
                onChange={setCard}
                amountEur={Math.max(5, Math.round(budgetEur))}
                currencyCode={geoCurrency.currency}
                recipientEmail={PLATFORM_RECIPIENT_LABEL}
                stripeConfigured={stripeConfigured}
                currentLang={currentLang}
              />

              {/* Recap Strip */}
              <div className="p-3 rounded-2xl bg-orange-500/10 border border-orange-500/30 flex items-center justify-between text-xs text-orange-200 flex-wrap gap-2">
                <span className="font-bold">
                  {formatLocalMoney(Math.max(5, Math.round(budgetEur)), geoCurrency.currency, { includeEurHint: true })} ·{' '}
                  {translateVars(currentLang, 'daysUnitPlural', { n: durationDays })}
                </span>
                <span className="font-extrabold text-emerald-300 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  {translateVars(currentLang, 'playersReachedSummary', {
                    n: reach.estimatedPlayers.toLocaleString(currentLang),
                  })}
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-4 py-3 rounded-2xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{translate(currentLang, 'backBtn')}</span>
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || isUploadingVideo}
                  className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 hover:opacity-95 disabled:opacity-50 text-black font-extrabold text-sm shadow-lg shadow-orange-500/25 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{translate(currentLang, 'paymentActivatingLabel')}</span>
                    </>
                  ) : (
                    <>
                      <CreditCard className="w-4 h-4" />
                      <span>
                        {translateVars(currentLang, 'payAndLaunchAdBtn', {
                          amount: formatLocalMoney(Math.max(5, Math.round(budgetEur)), geoCurrency.currency),
                        })}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
