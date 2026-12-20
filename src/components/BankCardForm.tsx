import React, { useState, useEffect } from 'react';
import { CreditCard, Lock, ShieldCheck, CheckCircle2, AlertCircle, Loader2, ExternalLink, Wand2 } from 'lucide-react';
import { getFirebaseIdToken } from '../firebase';
import { UserSubscriptionState, getOrCreateVisitorId } from '../utils/subscriptionEngine';
import {
  SupportedCurrencyCode,
  detectLocalCurrencyClient,
  fetchGeoCurrency,
  formatLocalMoney,
  fromEur,
} from '../utils/currency';
import { SupportedLang, translate, translateVars } from '../utils/i18n';

export const PLATFORM_RECIPIENT_LABEL = 'MultiScroll Officiel';
export const PLATFORM_OWNER_EMAIL = PLATFORM_RECIPIENT_LABEL;

export const SANDBOX_TEST_CARD: CardDraft = {
  holderName: 'Test MultiScroll',
  number: '4242 4242 4242 4242',
  exp: '12/28',
  cvv: '424',
};

export interface CardDraft {
  holderName: string;
  number: string;
  exp: string;
  cvv: string;
}

export interface PaymentReceipt {
  id: string;
  purpose: 'ad_campaign' | 'subscription' | 'creator_tip';
  amountEur: number;
  currency: 'EUR';
  localCurrency?: SupportedCurrencyCode;
  localAmount?: number;
  countryCode?: string;
  creatorUsername?: string;
  postId?: string;
  creatorAmountEur?: number;
  platformFeeEur?: number;
  ownerNetEur?: number;
  payerEmail: string;
  recipientEmail: string;
  description: string;
  cardBrand: string;
  cardLast4: string;
  cardExp: string;
  status: 'succeeded';
  createdAt: string;
}

export interface StripeCheckoutLaunchParams {
  purpose: 'ad_campaign' | 'subscription' | 'creator_tip';
  amountEur: number;
  localCurrency?: SupportedCurrencyCode;
  localAmount?: number;
  countryCode?: string;
  payerEmail?: string;
  description: string;
  planId?: 'plus' | 'studio';
  creatorUsername?: string;
  postId?: string;
  directToOwner?: boolean;
  message?: string;
  pendingAdDraft?: Record<string, unknown>;
}

export interface StripeCheckoutLaunchResult {
  ok: boolean;
  mode: 'live' | 'sandbox' | 'error';
  uiMode?: 'embedded' | 'hosted';
  error?: string;
}

export function luhnCheck(rawDigits: string): boolean {
  const digits = rawDigits.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = parseInt(digits.charAt(i), 10);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function detectCardBrand(rawDigits: string, lang: SupportedLang = 'fr'): string {
  const d = rawDigits.replace(/\D/g, '');
  if (/^4/.test(d)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(d)) return 'Mastercard';
  if (/^3[47]/.test(d)) return 'American Express';
  if (/^(497|50|56|6)/.test(d)) return translate(lang, 'cardBrandCB');
  return translate(lang, 'cardBrandDefault');
}

export function formatCardNumberDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 19);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function formatExpiryDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export function validateCardDraft(card: CardDraft, lang: SupportedLang = 'fr'): string | null {
  const holder = card.holderName.trim();
  const digits = card.number.replace(/\D/g, '');
  const expClean = card.exp.trim();
  const cvvClean = card.cvv.replace(/\D/g, '');

  if (holder.length < 2) {
    return translate(lang, 'errCardHolder');
  }
  if (!luhnCheck(digits)) {
    return translate(lang, 'errCardNumber');
  }
  const expMatch = expClean.match(/^(\d{2})\/(\d{2})$/);
  if (!expMatch) {
    return translate(lang, 'errCardExpFormat');
  }
  const mm = parseInt(expMatch[1], 10);
  const yy = 2000 + parseInt(expMatch[2], 10);
  if (mm < 1 || mm > 12) {
    return translate(lang, 'errCardExpMonth');
  }
  const now = new Date();
  const expEnd = new Date(yy, mm, 0, 23, 59, 59);
  if (expEnd.getTime() < now.getTime()) {
    return translate(lang, 'errCardExpired');
  }
  if (cvvClean.length < 3 || cvvClean.length > 4) {
    return translate(lang, 'errCardCvv');
  }
  return null;
}

interface BankCardFieldsProps {
  card: CardDraft;
  onChange: (next: CardDraft) => void;
  amountEur: number;
  currencyCode?: SupportedCurrencyCode;
  recipientEmail?: string;
  stripeConfigured?: boolean;
  currentLang?: SupportedLang;
}

export const BankCardFields: React.FC<BankCardFieldsProps> = ({
  card,
  onChange,
  amountEur,
  currencyCode = 'EUR',
  recipientEmail = PLATFORM_RECIPIENT_LABEL,
  stripeConfigured,
  currentLang = 'fr',
}) => {
  const [detectedStripeLive, setDetectedStripeLive] = useState<boolean>(Boolean(stripeConfigured));
  useEffect(() => {
    if (typeof stripeConfigured === 'boolean') {
      setDetectedStripeLive(stripeConfigured);
      return;
    }
    let active = true;
    fetch('/api/payments/stripe-status')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (active && j) setDetectedStripeLive(Boolean(j.configured));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [stripeConfigured]);

  const digits = card.number.replace(/\D/g, '');
  const brand = digits.length >= 2 ? detectCardBrand(digits, currentLang) : 'Visa / Mastercard / CB';
  const cardValid = digits.length >= 13 && luhnCheck(digits);
  const formattedDisplay = formatLocalMoney(amountEur, currencyCode, { includeEurHint: true });

  return (
    <div className="p-3.5 sm:p-4 rounded-2xl bg-neutral-900/95 border border-orange-500/35 space-y-3 text-left">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-orange-500/20 border border-orange-400/40 flex items-center justify-center text-orange-400">
            <CreditCard className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-extrabold text-white">
              {translate(currentLang, 'cardPaymentHeader')}
            </div>
            <div className="text-[10px] text-orange-300 font-medium">
              {brand} · {translate(currentLang, 'cardAmountLabel')} <span className="font-mono font-bold">{formattedDisplay}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {!detectedStripeLive && (
            <button
              type="button"
              onClick={() =>
                onChange({
                  holderName: card.holderName.trim().length >= 2 ? card.holderName : SANDBOX_TEST_CARD.holderName,
                  number: SANDBOX_TEST_CARD.number,
                  exp: SANDBOX_TEST_CARD.exp,
                  cvv: SANDBOX_TEST_CARD.cvv,
                })
              }
              className="px-2.5 py-1 rounded-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-[10px] text-amber-200 font-extrabold flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Wand2 className="w-3 h-3" />
              <span>{translate(currentLang, 'sandboxCardBtn')}</span>
            </button>
          )}
          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] text-emerald-300 font-bold flex items-center gap-1">
            <Lock className="w-3 h-3" />
            {translate(currentLang, 'secureBadge')}
          </span>
        </div>
      </div>

      {/* Recipient notice */}
      <div className="px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-[10px] text-slate-300 flex items-center gap-2">
        <ShieldCheck className="w-3.5 h-3.5 text-orange-400 shrink-0" />
        <span className="truncate">
          {translate(currentLang, 'recipientDirectNotice')} <strong className="text-orange-300">{recipientEmail}</strong>
        </span>
      </div>

      {/* Cardholder Name */}
      <div className="space-y-1">
        <label className="text-[11px] font-bold text-slate-300 block">
          {translate(currentLang, 'cardHolderFieldLabel')}
        </label>
        <input
          type="text"
          autoComplete="cc-name"
          value={card.holderName}
          onChange={(e) => onChange({ ...card, holderName: e.target.value })}
          placeholder={translate(currentLang, 'cardHolderPlaceholder')}
          className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/15 focus:border-orange-500 outline-none text-sm sm:text-xs text-white placeholder:text-slate-500 select-text"
        />
      </div>

      {/* Card Number */}
      <div className="space-y-1">
        <label className="text-[11px] font-bold text-slate-300 flex items-center justify-between">
          <span>{translate(currentLang, 'cardNumberFieldLabel')}</span>
          {digits.length >= 13 && (
            <span className={`text-[10px] font-bold ${cardValid ? 'text-emerald-400' : 'text-rose-400'}`}>
              {cardValid ? translate(currentLang, 'cardValidLabel') : translate(currentLang, 'cardInvalidDigitsLabel')}
            </span>
          )}
        </label>
        <div className="relative">
          <input
            type="text"
            inputMode="numeric"
            autoComplete="cc-number"
            maxLength={23}
            value={card.number}
            onChange={(e) => onChange({ ...card, number: formatCardNumberDisplay(e.target.value) })}
            placeholder="4532 •••• •••• ••••"
            className="w-full px-3 py-2 pr-20 rounded-xl bg-black/60 border border-white/15 focus:border-orange-500 outline-none text-sm sm:text-xs text-white font-mono tracking-wider placeholder:text-slate-500 select-text"
          />
          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-orange-300 pointer-events-none">
            {digits.length >= 2 ? detectCardBrand(digits, currentLang).split(' ')[0] : 'CB'}
          </span>
        </div>
      </div>

      {/* Expiry + CVV */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <label className="text-[11px] font-bold text-slate-300 block">
            {translate(currentLang, 'cardExpFieldLabel')}
          </label>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="cc-exp"
            maxLength={5}
            value={card.exp}
            onChange={(e) => onChange({ ...card, exp: formatExpiryDisplay(e.target.value) })}
            placeholder="12/28"
            className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/15 focus:border-orange-500 outline-none text-sm sm:text-xs text-white font-mono placeholder:text-slate-500 select-text"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-bold text-slate-300 block">
            {translate(currentLang, 'cvvFullLabel')}
          </label>
          <input
            type="password"
            inputMode="numeric"
            autoComplete="cc-csc"
            maxLength={4}
            value={card.cvv}
            onChange={(e) => onChange({ ...card, cvv: e.target.value.replace(/\D/g, '').slice(0, 4) })}
            placeholder="•••"
            className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/15 focus:border-orange-500 outline-none text-sm sm:text-xs text-white font-mono placeholder:text-slate-500 select-text"
          />
        </div>
      </div>
    </div>
  );
};

interface BankCardCheckoutBoxProps {
  title: string;
  subtitle: string;
  amountEur: number;
  purpose: 'ad_campaign' | 'subscription' | 'creator_tip';
  planId?: 'plus' | 'studio';
  uid?: string;
  username?: string;
  payerEmail: string;
  description: string;
  defaultHolderName?: string;
  submitLabel?: string;
  currencyCode?: SupportedCurrencyCode;
  countryCode?: string;
  recipientEmail?: string;
  customEndpoint?: string;
  extraBody?: Record<string, unknown>;
  currentLang?: SupportedLang;
  stripeConfigured?: boolean;
  onStripeCheckout?: (params: StripeCheckoutLaunchParams) => Promise<StripeCheckoutLaunchResult>;
  onCancel?: () => void;
  onSuccess: (receipt: PaymentReceipt, quotaState?: UserSubscriptionState) => void;
}

export const BankCardCheckoutBox: React.FC<BankCardCheckoutBoxProps> = ({
  title,
  subtitle,
  amountEur,
  purpose,
  planId,
  uid,
  username,
  payerEmail,
  description,
  defaultHolderName = '',
  submitLabel,
  currencyCode,
  countryCode,
  recipientEmail = PLATFORM_RECIPIENT_LABEL,
  customEndpoint,
  extraBody,
  currentLang = 'fr',
  stripeConfigured: stripeConfiguredProp,
  onStripeCheckout,
  onCancel,
  onSuccess,
}) => {
  const [card, setCard] = useState<CardDraft>({
    holderName: defaultHolderName,
    number: '',
    exp: '',
    cvv: '',
  });
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isPaying, setIsPaying] = useState<boolean>(false);
  const [stripeConfigured, setStripeConfigured] = useState<boolean>(Boolean(stripeConfiguredProp));
  const [isStripeRedirecting, setIsStripeRedirecting] = useState<boolean>(false);
  const [detectedGeo, setDetectedGeo] = useState(() => detectLocalCurrencyClient());

  useEffect(() => {
    if (defaultHolderName && !card.holderName.trim()) {
      setCard((prev) => (prev.holderName.trim() ? prev : { ...prev, holderName: defaultHolderName }));
    }
  }, [defaultHolderName, card.holderName]);

  useEffect(() => {
    if (typeof stripeConfiguredProp === 'boolean') {
      setStripeConfigured(stripeConfiguredProp);
    }
  }, [stripeConfiguredProp]);

  useEffect(() => {
    let active = true;
    if (typeof stripeConfiguredProp !== 'boolean') {
      fetch('/api/payments/stripe-status')
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (active && json) {
            setStripeConfigured(Boolean(json.configured));
          }
        })
        .catch(() => {});
    }
    if (!currencyCode) {
      fetchGeoCurrency()
        .then((geo) => {
          if (active) setDetectedGeo(geo);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [currencyCode, stripeConfiguredProp]);

  const activeCurrency: SupportedCurrencyCode = currencyCode || detectedGeo.currency;
  const activeCountryCode = countryCode || detectedGeo.countryCode;
  const localAmount = fromEur(amountEur, activeCurrency);
  const formattedLocalPrice = formatLocalMoney(amountEur, activeCurrency, { includeEurHint: true });
  const shortLocalPrice = formatLocalMoney(amountEur, activeCurrency);

  const handleStripeCheckout = async () => {
    setErrorMsg('');
    setIsStripeRedirecting(true);
    try {
      if (onStripeCheckout) {
        const result = await onStripeCheckout({
          purpose,
          planId,
          amountEur,
          localCurrency: activeCurrency,
          localAmount,
          countryCode: activeCountryCode,
          payerEmail: payerEmail || 'client@multiscroll.app',
          description,
          creatorUsername:
            typeof extraBody?.creatorUsername === 'string' ? extraBody.creatorUsername : undefined,
          postId: typeof extraBody?.postId === 'string' ? extraBody.postId : undefined,
          directToOwner: Boolean(extraBody?.directToOwner),
          message: typeof extraBody?.message === 'string' ? extraBody.message : undefined,
        });
        if (!result.ok && result.error) {
          setErrorMsg(result.error);
        }
        return;
      }

      const visitorId = getOrCreateVisitorId();
      const token = await getFirebaseIdToken().catch(() => null);
      const res = await fetch('/api/payments/create-checkout-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(uid ? { 'x-user-uid': uid } : {}),
          ...(username ? { 'x-username': username } : {}),
          'x-visitor-id': visitorId,
        },
        body: JSON.stringify({
          purpose,
          planId,
          uid,
          username,
          visitorId,
          amountEur,
          localCurrency: activeCurrency,
          localAmount,
          countryCode: activeCountryCode,
          payerEmail: payerEmail || 'client@multiscroll.app',
          description,
          ...(extraBody || {}),
        }),
      });
      const json = await res.json();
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
          // cross-origin top fallback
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

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const validationError = validateCardDraft(card, currentLang);
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setIsPaying(true);
    try {
      const visitorId = getOrCreateVisitorId();
      const token = await getFirebaseIdToken().catch(() => null);
      const endpoint = customEndpoint || '/api/payments/charge';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(uid ? { 'x-user-uid': uid } : {}),
          ...(username ? { 'x-username': username } : {}),
          'x-visitor-id': visitorId,
        },
        body: JSON.stringify({
          purpose,
          planId,
          uid,
          username,
          visitorId,
          amountEur,
          localCurrency: activeCurrency,
          localAmount,
          countryCode: activeCountryCode,
          payerEmail: payerEmail || 'client@multiscroll.app',
          description,
          ...(extraBody || {}),
          card: {
            holderName: card.holderName.trim(),
            number: card.number.replace(/\D/g, ''),
            exp: card.exp.trim(),
            cvv: card.cvv.trim(),
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success || !json?.transaction) {
        setErrorMsg(json?.error || translate(currentLang, 'cardDeclinedErr'));
        setIsPaying(false);
        return;
      }
      onSuccess(
        json.transaction as PaymentReceipt,
        json.quotaState as UserSubscriptionState | undefined
      );
    } catch {
      setErrorMsg(translate(currentLang, 'cardNetErr'));
    } finally {
      setIsPaying(false);
    }
  };

  return (
    <form
      onSubmit={handlePay}
      className="p-4 rounded-2xl bg-neutral-950 border border-orange-500/45 shadow-xl shadow-orange-500/10 space-y-3.5 text-left touch-pan-y select-text"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-extrabold text-white flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-orange-400" />
            <span>{title}</span>
          </h4>
          <p className="text-[11px] text-slate-400 mt-0.5">{subtitle}</p>
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          <span className="px-2.5 py-1 rounded-xl bg-orange-500/20 border border-orange-400/40 text-orange-300 font-mono text-xs font-extrabold">
            {formattedLocalPrice}
          </span>
          <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${
            stripeConfigured
              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
              : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
          }`}>
            {stripeConfigured ? translate(currentLang, 'stripeReadyBadge') : translate(currentLang, 'sandboxModeBadge')}
          </span>
        </div>
      </div>

      {stripeConfigured && (
        <button
          type="button"
          onClick={handleStripeCheckout}
          disabled={isStripeRedirecting || isPaying}
          className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-extrabold text-xs shadow-lg shadow-indigo-500/20 flex items-center justify-center gap-2 cursor-pointer"
        >
          {isStripeRedirecting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <ExternalLink className="w-4 h-4" />
          )}
          <span>{translateVars(currentLang, 'payWithStripeBtn', { amount: shortLocalPrice })}</span>
        </button>
      )}

      {errorMsg && (
        <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <BankCardFields
        card={card}
        onChange={setCard}
        amountEur={amountEur}
        currencyCode={activeCurrency}
        recipientEmail={recipientEmail}
        stripeConfigured={stripeConfigured}
        currentLang={currentLang}
      />

      <div className="flex items-center gap-2 pt-1">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={isPaying}
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer"
          >
            {translate(currentLang, 'cancelBtn')}
          </button>
        )}
        <button
          type="submit"
          disabled={isPaying}
          className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:opacity-95 disabled:opacity-50 text-black font-extrabold text-xs shadow-lg shadow-orange-500/25 flex items-center justify-center gap-2 cursor-pointer"
        >
          {isPaying ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{translate(currentLang, 'validatingBankLabel')}</span>
            </>
          ) : (
            <>
              <CreditCard className="w-4 h-4" />
              <span>
                {submitLabel || translateVars(currentLang, 'payAmountByCardBtn', { amount: shortLocalPrice })}
              </span>
            </>
          )}
        </button>
      </div>
    </form>
  );
};
