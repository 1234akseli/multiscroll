export interface UserAdCampaign {
  id: string;
  advertiserEmail: string;
  brandName: string;
  title: string;
  description: string;
  videoUrl: string;
  websiteUrl: string;
  ctaLabel: string;
  budgetEur: number;
  localCurrency?: string;
  localAmount?: number;
  countryCode?: string;
  durationDays: number;
  estimatedPlayers: number;
  estimatedPlayersPerDay: number;
  createdAt: string;
  expiresAt: string;
  payment?: {
    transactionId: string;
    cardBrand: string;
    cardLast4: string;
    recipientEmail: string;
  };
}

export function normalizeWebsiteUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return 'https://multiscroll.app';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function extractDomainLabel(websiteUrl: string): string {
  try {
    const parsed = new URL(normalizeWebsiteUrl(websiteUrl));
    return parsed.hostname.replace(/^www\./i, '');
  } catch {
    return websiteUrl;
  }
}

export function calculateAdReach(budgetEur: number, durationDays: number): {
  budget: number;
  days: number;
  dailyBudget: number;
  estimatedPlayers: number;
  estimatedPlayersPerDay: number;
} {
  const budget = Math.max(1, Math.round(Number(budgetEur) || 10));
  const days = Math.max(1, Math.min(365, Math.round(Number(durationDays) || 1)));
  const estimatedPlayers = Math.max(250, Math.round(budget * 220 + days * 150));
  const estimatedPlayersPerDay = Math.max(100, Math.round(estimatedPlayers / days));
  return {
    budget,
    days,
    dailyBudget: Number((budget / days).toFixed(2)),
    estimatedPlayers,
    estimatedPlayersPerDay,
  };
}

const ADS_STORAGE_KEY = 'multiscroll_user_ads_v1';
const ADVERTISER_EMAIL_KEY = 'multiscroll_advertiser_email_v1';

export const adStorage = {
  loadAds(): UserAdCampaign[] {
    try {
      const raw = localStorage.getItem(ADS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const now = Date.now();
      return parsed.filter(
        (ad) =>
          ad &&
          typeof ad.id === 'string' &&
          typeof ad.videoUrl === 'string' &&
          (!ad.expiresAt || new Date(ad.expiresAt).getTime() > now)
      );
    } catch {
      return [];
    }
  },

  saveAds(ads: UserAdCampaign[]): void {
    try {
      localStorage.setItem(ADS_STORAGE_KEY, JSON.stringify(ads));
    } catch {
      // ignore storage errors
    }
  },

  getSavedAdvertiserEmail(): string {
    try {
      return localStorage.getItem(ADVERTISER_EMAIL_KEY) || '';
    } catch {
      return '';
    }
  },

  saveAdvertiserEmail(email: string): void {
    try {
      localStorage.setItem(ADVERTISER_EMAIL_KEY, email.trim().toLowerCase());
    } catch {
      // ignore
    }
  },
};
