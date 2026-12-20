/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type SupportedCurrencyCode =
  | 'EUR'
  | 'USD'
  | 'GBP'
  | 'CAD'
  | 'CHF'
  | 'MAD'
  | 'DZD'
  | 'TND'
  | 'XOF'
  | 'XAF'
  | 'JPY'
  | 'BRL'
  | 'AED'
  | 'SAR';

export interface CurrencySpec {
  code: SupportedCurrencyCode;
  symbol: string;
  name: string;
  rateFromEur: number;
  decimals: number;
}

export interface GeoCurrencyInfo {
  countryCode: string;
  countryName: string;
  currency: SupportedCurrencyCode;
  symbol: string;
  rateFromEur: number;
  decimals: number;
}

export const CURRENCY_SPECS: Record<SupportedCurrencyCode, CurrencySpec> = {
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', rateFromEur: 1.0, decimals: 2 },
  USD: { code: 'USD', symbol: '$', name: 'Dollar US', rateFromEur: 1.08, decimals: 2 },
  GBP: { code: 'GBP', symbol: '£', name: 'Livre Sterling', rateFromEur: 0.85, decimals: 2 },
  CAD: { code: 'CAD', symbol: 'CA$', name: 'Dollar Canadien', rateFromEur: 1.5, decimals: 2 },
  CHF: { code: 'CHF', symbol: 'CHF', name: 'Franc Suisse', rateFromEur: 0.95, decimals: 2 },
  MAD: { code: 'MAD', symbol: 'MAD', name: 'Dirham Marocain', rateFromEur: 10.8, decimals: 2 },
  DZD: { code: 'DZD', symbol: 'DA', name: 'Dinar Algérien', rateFromEur: 145.0, decimals: 0 },
  TND: { code: 'TND', symbol: 'DT', name: 'Dinar Tunisien', rateFromEur: 3.35, decimals: 2 },
  XOF: { code: 'XOF', symbol: 'FCFA', name: 'Franc CFA (UEMOA)', rateFromEur: 655.96, decimals: 0 },
  XAF: { code: 'XAF', symbol: 'FCFA', name: 'Franc CFA (CEMAC)', rateFromEur: 655.96, decimals: 0 },
  JPY: { code: 'JPY', symbol: '¥', name: 'Yen Japonais', rateFromEur: 164.0, decimals: 0 },
  BRL: { code: 'BRL', symbol: 'R$', name: 'Réal Brésilien', rateFromEur: 5.85, decimals: 2 },
  AED: { code: 'AED', symbol: 'AED', name: 'Dirham Émirats', rateFromEur: 3.97, decimals: 2 },
  SAR: { code: 'SAR', symbol: 'SAR', name: 'Riyal Saoudien', rateFromEur: 4.05, decimals: 2 },
};

export const SUPPORTED_CURRENCY_LIST: CurrencySpec[] = Object.values(CURRENCY_SPECS);

export const COUNTRY_TO_CURRENCY: Record<string, SupportedCurrencyCode> = {
  FR: 'EUR', BE: 'EUR', DE: 'EUR', ES: 'EUR', IT: 'EUR', PT: 'EUR', NL: 'EUR',
  AT: 'EUR', FI: 'EUR', IE: 'EUR', GR: 'EUR', LU: 'EUR', GP: 'EUR', MQ: 'EUR',
  RE: 'EUR', GF: 'EUR', YT: 'EUR', MC: 'EUR', EE: 'EUR', LV: 'EUR', LT: 'EUR',
  SK: 'EUR', SI: 'EUR', MT: 'EUR', CY: 'EUR', HR: 'EUR', AD: 'EUR', SM: 'EUR', VA: 'EUR',
  US: 'USD', PR: 'USD', EC: 'USD', PA: 'USD', MX: 'USD', AR: 'USD', CO: 'USD',
  CL: 'USD', PE: 'USD', VE: 'USD', BO: 'USD', PY: 'USD', UY: 'USD', CR: 'USD',
  DO: 'USD', GT: 'USD', HN: 'USD', SV: 'USD', NI: 'USD', CU: 'USD', HT: 'USD',
  VN: 'USD', ID: 'USD', IN: 'USD', PK: 'USD', BD: 'USD', LK: 'USD', NP: 'USD',
  TH: 'USD', MY: 'USD', SG: 'USD', PH: 'USD', KH: 'USD', LA: 'USD', MM: 'USD',
  KR: 'USD', CN: 'USD', TW: 'USD', HK: 'USD', MO: 'USD', MN: 'USD',
  TR: 'USD', RU: 'USD', UA: 'USD', BY: 'USD', KZ: 'USD', UZ: 'USD', AZ: 'USD',
  GE: 'USD', AM: 'USD', TJ: 'USD', TM: 'USD', KG: 'USD',
  PL: 'EUR', SE: 'EUR', NO: 'EUR', DK: 'EUR', IS: 'EUR', CZ: 'EUR', RO: 'EUR',
  MD: 'EUR', HU: 'EUR', BG: 'EUR', RS: 'EUR', BA: 'EUR', MK: 'EUR', AL: 'EUR', XK: 'EUR',
  AU: 'USD', NZ: 'USD', WS: 'USD', FJ: 'USD',
  GB: 'GBP', UK: 'GBP',
  CA: 'CAD',
  CH: 'CHF', LI: 'CHF',
  MA: 'MAD',
  DZ: 'DZD',
  TN: 'TND',
  SN: 'XOF', CI: 'XOF', ML: 'XOF', BF: 'XOF', NE: 'XOF', TG: 'XOF', BJ: 'XOF', GW: 'XOF',
  CM: 'XAF', GA: 'XAF', CG: 'XAF', TD: 'XAF', CF: 'XAF', GQ: 'XAF',
  CD: 'USD', MG: 'EUR', RW: 'USD', KE: 'USD', TZ: 'USD', UG: 'USD', ET: 'USD',
  SO: 'USD', ER: 'USD', ZA: 'USD', NG: 'USD', GH: 'USD', ZW: 'USD', MW: 'USD', LS: 'USD',
  JP: 'JPY',
  BR: 'BRL', AO: 'USD', MZ: 'USD',
  AE: 'AED', QA: 'AED', OM: 'AED', BH: 'AED',
  SA: 'SAR', EG: 'SAR', KW: 'SAR', JO: 'SAR', LB: 'SAR', IQ: 'SAR', YE: 'SAR',
  IL: 'USD', IR: 'USD', AF: 'USD', MV: 'USD', BT: 'USD',
};

export const COUNTRY_NAMES: Record<string, string> = {
  FR: 'France', BE: 'Belgique', CH: 'Suisse', CA: 'Canada', US: 'États-Unis',
  GB: 'Royaume-Uni', MA: 'Maroc', DZ: 'Algérie', TN: 'Tunisie', SN: 'Sénégal',
  CI: "Côte d'Ivoire", CM: 'Cameroun', DE: 'Allemagne', ES: 'Espagne', IT: 'Italie',
  JP: 'Japon', BR: 'Brésil', AE: 'Émirats arabes unis', SA: 'Arabie saoudite',
  PT: 'Portugal', NL: 'Pays-Bas', LU: 'Luxembourg', AT: 'Autriche', IE: 'Irlande',
  AU: 'Australie', NZ: 'Nouvelle-Zélande', MX: 'Mexique', AR: 'Argentine', CO: 'Colombie',
  CL: 'Chili', PE: 'Pérou', VE: 'Venezuela', EC: 'Équateur', BO: 'Bolivie',
  PY: 'Paraguay', UY: 'Uruguay', CR: 'Costa Rica', DO: 'République dominicaine',
  GT: 'Guatemala', HN: 'Honduras', SV: 'Salvador', NI: 'Nicaragua', CU: 'Cuba', HT: 'Haïti',
  RU: 'Russie', TR: 'Turquie', IN: 'Inde', PK: 'Pakistan', BD: 'Bangladesh',
  LK: 'Sri Lanka', NP: 'Népal', KR: 'Corée du Sud', CN: 'Chine', TW: 'Taïwan',
  HK: 'Hong Kong', MO: 'Macao', PL: 'Pologne', UA: 'Ukraine', BY: 'Biélorussie',
  VN: 'Vietnam', ID: 'Indonésie', TH: 'Thaïlande', MY: 'Malaisie', SG: 'Singapour',
  PH: 'Philippines', KH: 'Cambodge', LA: 'Laos', MM: 'Myanmar', MN: 'Mongolie',
  EG: 'Égypte', IL: 'Israël', IR: 'Iran', AF: 'Afghanistan', IQ: 'Irak', JO: 'Jordanie',
  LB: 'Liban', QA: 'Qatar', KW: 'Koweït', OM: 'Oman', BH: 'Bahreïn', YE: 'Yémen',
  SE: 'Suède', NO: 'Norvège', DK: 'Danemark', FI: 'Finlande', IS: 'Islande',
  GR: 'Grèce', CZ: 'Tchéquie', RO: 'Roumanie', MD: 'Moldavie', HU: 'Hongrie',
  BG: 'Bulgarie', HR: 'Croatie', SK: 'Slovaquie', RS: 'Serbie', SI: 'Slovénie',
  EE: 'Estonie', LV: 'Lettonie', LT: 'Lituanie', AL: 'Albanie', MK: 'Macédoine du Nord',
  BA: 'Bosnie-Herzégovine', MT: 'Malte', CY: 'Chypre',
  KZ: 'Kazakhstan', UZ: 'Ouzbékistan', AZ: 'Azerbaïdjan', GE: 'Géorgie', AM: 'Arménie',
  TJ: 'Tadjikistan', TM: 'Turkménistan', KG: 'Kirghizistan',
  KE: 'Kenya', TZ: 'Tanzanie', UG: 'Ouganda', ET: 'Éthiopie', SO: 'Somalie',
  RW: 'Rwanda', MG: 'Madagascar', ZA: 'Afrique du Sud', NG: 'Nigeria', GH: 'Ghana',
  CD: 'RD Congo', ZW: 'Zimbabwe', MW: 'Malawi', LS: 'Lesotho',
  MV: 'Maldives', BT: 'Bhoutan', WS: 'Samoa',
};

export function normalizeCurrencyCode(raw?: string | null): SupportedCurrencyCode {
  const up = String(raw || '').trim().toUpperCase();
  if (up in CURRENCY_SPECS) return up as SupportedCurrencyCode;
  return 'EUR';
}

export function getCurrencySpec(code?: string | null): CurrencySpec {
  return CURRENCY_SPECS[normalizeCurrencyCode(code)];
}

export function fromEur(amountEur: number, currencyCode?: string | null): number {
  const spec = getCurrencySpec(currencyCode);
  const raw = (Number(amountEur) || 0) * spec.rateFromEur;
  const factor = Math.pow(10, spec.decimals);
  return Math.round(raw * factor) / factor;
}

export function toEur(localAmount: number, currencyCode?: string | null): number {
  const spec = getCurrencySpec(currencyCode);
  const eur = (Number(localAmount) || 0) / spec.rateFromEur;
  return Math.round(eur * 100) / 100;
}

export function formatExactLocalAmount(localAmount: number, currencyCode?: string | null): string {
  const spec = getCurrencySpec(currencyCode);
  const formatted = Number(localAmount || 0).toLocaleString(undefined, {
    minimumFractionDigits: spec.decimals,
    maximumFractionDigits: spec.decimals,
  });
  if (spec.code === 'USD' || spec.code === 'GBP' || spec.code === 'JPY') {
    return `${spec.symbol}${formatted}`;
  }
  return `${formatted} ${spec.symbol}`;
}

export function formatLocalMoney(
  amountEur: number,
  currencyCode?: string | null,
  opts?: { includeEurHint?: boolean }
): string {
  const spec = getCurrencySpec(currencyCode);
  const localVal = fromEur(amountEur, spec.code);
  const baseStr = formatExactLocalAmount(localVal, spec.code);
  if (opts?.includeEurHint && spec.code !== 'EUR') {
    const eurStr = Number(amountEur || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return `${baseStr} (${eurStr} €)`;
  }
  return baseStr;
}

export function inferCountryFromTimezoneOrLocale(
  timeZone?: string | null,
  localeStr?: string | null
): GeoCurrencyInfo {
  const tz = String(timeZone || '').toLowerCase();
  const loc = String(localeStr || '');
  let country = '';

  if (tz.includes('casablanca')) country = 'MA';
  else if (tz.includes('algiers')) country = 'DZ';
  else if (tz.includes('tunis')) country = 'TN';
  else if (tz.includes('cairo')) country = 'EG';
  else if (tz.includes('dakar') || tz.includes('abidjan') || tz.includes('bamako') || tz.includes('lome')) country = 'SN';
  else if (tz.includes('douala') || tz.includes('libreville') || tz.includes('kinshasa')) country = 'CM';
  else if (tz.includes('zurich') || tz.includes('geneva')) country = 'CH';
  else if (tz.includes('london')) country = 'GB';
  else if (tz.includes('dublin')) country = 'IE';
  else if (tz.includes('toronto') || tz.includes('montreal') || tz.includes('vancouver') || tz.includes('edmonton') || tz.includes('winnipeg') || tz.includes('halifax')) country = 'CA';
  else if (tz.includes('america/new_york') || tz.includes('america/los_angeles') || tz.includes('america/chicago') || tz.includes('america/denver') || tz.includes('america/phoenix') || tz.includes('america/detroit')) country = 'US';
  else if (tz.includes('mexico_city') || tz.includes('cancun') || tz.includes('monterrey') || tz.includes('tijuana')) country = 'MX';
  else if (tz.includes('buenos_aires')) country = 'AR';
  else if (tz.includes('bogota')) country = 'CO';
  else if (tz.includes('santiago')) country = 'CL';
  else if (tz.includes('america/lima')) country = 'PE';
  else if (tz.includes('sao_paulo') || tz.includes('rio_branco') || tz.includes('fortaleza')) country = 'BR';
  else if (tz.includes('lisbon')) country = 'PT';
  else if (tz.includes('tokyo')) country = 'JP';
  else if (tz.includes('seoul')) country = 'KR';
  else if (tz.includes('shanghai') || tz.includes('chongqing') || tz.includes('beijing')) country = 'CN';
  else if (tz.includes('taipei')) country = 'TW';
  else if (tz.includes('hong_kong')) country = 'HK';
  else if (tz.includes('kolkata') || tz.includes('calcutta')) country = 'IN';
  else if (tz.includes('ho_chi_minh') || tz.includes('saigon')) country = 'VN';
  else if (tz.includes('jakarta') || tz.includes('makassar')) country = 'ID';
  else if (tz.includes('istanbul')) country = 'TR';
  else if (tz.includes('moscow') || tz.includes('yekaterinburg') || tz.includes('novosibirsk') || tz.includes('vladivostok')) country = 'RU';
  else if (tz.includes('kyiv') || tz.includes('kiev')) country = 'UA';
  else if (tz.includes('warsaw')) country = 'PL';
  else if (tz.includes('amsterdam')) country = 'NL';
  else if (tz.includes('dubai')) country = 'AE';
  else if (tz.includes('riyadh')) country = 'SA';
  else if (tz.includes('paris')) country = 'FR';
  else if (tz.includes('brussels')) country = 'BE';
  else if (tz.includes('berlin') || tz.includes('vienna')) country = tz.includes('vienna') ? 'AT' : 'DE';
  else if (tz.includes('madrid') || tz.includes('canary')) country = 'ES';
  else if (tz.includes('rome') || tz.includes('vatican')) country = 'IT';
  else if (tz.includes('stockholm')) country = 'SE';
  else if (tz.includes('oslo')) country = 'NO';
  else if (tz.includes('copenhagen')) country = 'DK';
  else if (tz.includes('helsinki')) country = 'FI';
  else if (tz.includes('athens')) country = 'GR';
  else if (tz.includes('prague')) country = 'CZ';
  else if (tz.includes('bucharest')) country = 'RO';
  else if (tz.includes('chisinau')) country = 'MD';
  else if (tz.includes('budapest')) country = 'HU';
  else if (tz.includes('sofia')) country = 'BG';
  else if (tz.includes('zagreb')) country = 'HR';
  else if (tz.includes('bratislava')) country = 'SK';
  else if (tz.includes('belgrade')) country = 'RS';
  else if (tz.includes('ljubljana')) country = 'SI';
  else if (tz.includes('reykjavik')) country = 'IS';
  else if (tz.includes('tallinn')) country = 'EE';
  else if (tz.includes('riga')) country = 'LV';
  else if (tz.includes('vilnius')) country = 'LT';
  else if (tz.includes('tirane')) country = 'AL';
  else if (tz.includes('skopje')) country = 'MK';
  else if (tz.includes('sarajevo')) country = 'BA';
  else if (tz.includes('malta')) country = 'MT';
  else if (tz.includes('minsk')) country = 'BY';
  else if (tz.includes('luxembourg')) country = 'LU';
  else if (tz.includes('jerusalem') || tz.includes('tel_aviv')) country = 'IL';
  else if (tz.includes('tehran')) country = 'IR';
  else if (tz.includes('kabul')) country = 'AF';
  else if (tz.includes('karachi')) country = 'PK';
  else if (tz.includes('dhaka')) country = 'BD';
  else if (tz.includes('bangkok')) country = 'TH';
  else if (tz.includes('kuala_lumpur')) country = 'MY';
  else if (tz.includes('singapore')) country = 'SG';
  else if (tz.includes('manila')) country = 'PH';
  else if (tz.includes('phnom_penh')) country = 'KH';
  else if (tz.includes('vientiane')) country = 'LA';
  else if (tz.includes('yangon') || tz.includes('rangoon')) country = 'MM';
  else if (tz.includes('kathmandu')) country = 'NP';
  else if (tz.includes('colombo')) country = 'LK';
  else if (tz.includes('almaty')) country = 'KZ';
  else if (tz.includes('tashkent')) country = 'UZ';
  else if (tz.includes('dushanbe')) country = 'TJ';
  else if (tz.includes('ashgabat')) country = 'TM';
  else if (tz.includes('bishkek')) country = 'KG';
  else if (tz.includes('baku')) country = 'AZ';
  else if (tz.includes('yerevan')) country = 'AM';
  else if (tz.includes('tbilisi')) country = 'GE';
  else if (tz.includes('ulaanbaatar')) country = 'MN';
  else if (tz.includes('nairobi')) country = 'KE';
  else if (tz.includes('dar_es_salaam')) country = 'TZ';
  else if (tz.includes('kampala')) country = 'UG';
  else if (tz.includes('addis_ababa')) country = 'ET';
  else if (tz.includes('mogadishu')) country = 'SO';
  else if (tz.includes('kigali')) country = 'RW';
  else if (tz.includes('antananarivo')) country = 'MG';
  else if (tz.includes('johannesburg')) country = 'ZA';
  else if (tz.includes('lagos')) country = 'NG';
  else if (tz.includes('accra')) country = 'GH';
  else if (tz.includes('harare')) country = 'ZW';
  else if (tz.includes('port-au-prince')) country = 'HT';
  else if (tz.includes('caracas')) country = 'VE';
  else if (tz.includes('havana')) country = 'CU';
  else if (tz.includes('guayaquil')) country = 'EC';
  else if (tz.includes('montevideo')) country = 'UY';
  else if (tz.includes('santo_domingo')) country = 'DO';
  else if (tz.includes('maldives')) country = 'MV';
  else if (tz.includes('thimphu')) country = 'BT';
  else if (tz.includes('apia')) country = 'WS';
  else if (tz.includes('australia/')) country = 'AU';
  else if (tz.includes('auckland')) country = 'NZ';

  if (!country && loc) {
    const regionMatch = loc.match(/[-_]([A-Z]{2})\b/i);
    if (regionMatch && regionMatch[1]) {
      const candidate = regionMatch[1].toUpperCase();
      if (candidate in COUNTRY_TO_CURRENCY) country = candidate;
    }
  }

  if (!country) country = 'FR';
  const currency = COUNTRY_TO_CURRENCY[country] || 'EUR';
  const spec = getCurrencySpec(currency);
  return {
    countryCode: country,
    countryName: COUNTRY_NAMES[country] || country,
    currency: spec.code,
    symbol: spec.symbol,
    rateFromEur: spec.rateFromEur,
    decimals: spec.decimals,
  };
}

const CURRENCY_PREF_KEY = 'multiscroll_currency_pref_v1';

export function getSavedCurrencyPreference(): { currency: SupportedCurrencyCode; countryCode?: string } | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CURRENCY_PREF_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.currency && parsed.currency in CURRENCY_SPECS) {
      return {
        currency: parsed.currency as SupportedCurrencyCode,
        countryCode: typeof parsed.countryCode === 'string' ? parsed.countryCode : undefined,
      };
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveCurrencyPreference(currency: SupportedCurrencyCode, countryCode?: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(
      CURRENCY_PREF_KEY,
      JSON.stringify({ currency: normalizeCurrencyCode(currency), countryCode })
    );
  } catch {
    // ignore
  }
}

export function detectLocalCurrencyClient(): GeoCurrencyInfo {
  const saved = getSavedCurrencyPreference();
  let tz = '';
  let loc = 'fr-FR';
  try {
    if (typeof Intl !== 'undefined') {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    }
    if (typeof navigator !== 'undefined') {
      loc = navigator.language || (navigator.languages && navigator.languages[0]) || 'fr-FR';
    }
  } catch {
    // ignore
  }
  const inferred = inferCountryFromTimezoneOrLocale(tz, loc);
  if (saved) {
    const spec = getCurrencySpec(saved.currency);
    return {
      countryCode: saved.countryCode || inferred.countryCode,
      countryName: COUNTRY_NAMES[saved.countryCode || inferred.countryCode] || inferred.countryName,
      currency: spec.code,
      symbol: spec.symbol,
      rateFromEur: spec.rateFromEur,
      decimals: spec.decimals,
    };
  }
  return inferred;
}

export async function fetchGeoCurrency(): Promise<GeoCurrencyInfo> {
  const local = detectLocalCurrencyClient();
  const saved = getSavedCurrencyPreference();
  if (saved) return local;
  try {
    let tz = '';
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    } catch {
      tz = '';
    }
    const qs = tz ? `?tz=${encodeURIComponent(tz)}` : '';
    const res = await fetch(`/api/geo${qs}`);
    if (res.ok) {
      const data = await res.json();
      if (data?.currency && data.currency in CURRENCY_SPECS) {
        const spec = getCurrencySpec(data.currency);
        return {
          countryCode: String(data.countryCode || local.countryCode),
          countryName: String(data.countryName || local.countryName),
          currency: spec.code,
          symbol: spec.symbol,
          rateFromEur: spec.rateFromEur,
          decimals: spec.decimals,
        };
      }
    }
  } catch {
    // fallback to local
  }
  return local;
}
