/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type AccountGender = 'male' | 'female' | 'unspecified';

export const HANDLE_MIN_LENGTH = 5; // Strictement > 4 caractères
export const HANDLE_MAX_LENGTH = 30;
export const DISPLAY_NAME_MAX_LENGTH = 80;
export const DISPLAY_NAME_COOLDOWN_DAYS = 14;
export const DISPLAY_NAME_COOLDOWN_MS = DISPLAY_NAME_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

const RESERVED_HANDLES = new Set([
  'admin',
  'administrator',
  'administrateur',
  'root',
  'system',
  'systeme',
  'support',
  'moderator',
  'moderateur',
  'multiscroll',
  'invite',
  'guest',
  'staff',
  'official',
  'officiel',
  'owner',
  'proprietaire',
  'security',
  'securite',
  'null',
  'undefined',
]);

export type ModerationContext =
  | 'search'
  | 'comment'
  | 'chat'
  | 'live_chat'
  | 'ai_prompt'
  | 'username'
  | 'display_name'
  | 'post';

export interface ModerationResult {
  allowed: boolean;
  reason?: string;
  code?: 'inappropriate_language' | 'unsafe_link' | 'xss_blocked' | 'spam_flood';
}

// Termes courts ou pouvant apparaître dans des mots bénins ("pomodoro", "dispute", "calcul", "document", "violet") :
// vérifiés STRICTEMENT sur frontières de mots / déclinaisons explicites pour zéro faux positif.
const EXACT_OR_INFLECTED_INAPPROPRIATE_PATTERNS: RegExp[] = [
  /^culs?$/i,
  /^fdp$/i,
  /^ntm$/i,
  /^pds?$/i,
  /^tg$/i,
  /^kys$/i,
  /^sex(?:e|es|y|uel|uelle|uels|uelles|ualite)?$/i,
  /^xxx$/i,
  /^seins?$/i,
  /^viols?$/i,
  /^viol(?:er|e|es|ez|ons|ent|ait|aient|ee|ees|es)$/i,
  /^rap(?:e|es|ed|ing|ist|ists)$/i,
  /^pedos?$/i,
  /^zizis?$/i,
  /^fesses?$/i,
  /^doros?$/i,
  /^q[\s._-]*doros?$/i,
  /^put(?:e|es|ain|ains)$/i,
  /^bites?$/i,
  /^chattes?$/i,
  /^nichons?$/i,
  /^tetons?$/i,
  /^zgegs?$/i,
  /^teubs?$/i,
  /^schneks?$/i,
  /^sperm(?:e|es)?$/i,
  /^orgasm(?:e|es)?$/i,
  /^salop(?:e|es|ard|ards)?$/i,
  /^connard(?:s|e|es)?$/i,
  /^connasses?$/i,
  /^encul(?:e|ee|es|ees|er|eur|eurs)?$/i,
  /^enfoir(?:e|ee|es|ees)?$/i,
  /^batard(?:s|e|es)?$/i,
  /^niqu(?:e|ee|es|er|eur|eurs|ez|ons|ent)?$/i,
  /^merd(?:e|es|eux|euse|ique)?$/i,
  /^couill(?:e|es|on|ons)?$/i,
  /^penis$/i,
  /^vagins?$/i,
  /^pornos?$/i,
  /^porns?$/i,
  /^nsfw$/i,
  /^nudes?$/i,
  /^escorts?$/i,
  /^nazis?$/i,
  /^negr(?:o|os|e|es)$/i,
  /^bougnoules?$/i,
  /^youpins?$/i,
  /^tapettes?$/i,
  /^gouines?$/i,
  /^debil(?:e|es)$/i,
  /^fuck(?:s|ed|ing|er|ers)?$/i,
  /^shits?$/i,
  /^bitch(?:es|ing)?$/i,
  /^assholes?$/i,
  /^bastards?$/i,
  /^cunts?$/i,
  /^dicks?$/i,
  /^cocks?$/i,
  /^puss(?:y|ies)$/i,
  /^boobs?$/i,
  /^tits?$/i,
  /^titt(?:y|ies)$/i,
  /^whores?$/i,
  /^sluts?$/i,
  /^niggers?$/i,
  /^niggas?$/i,
  /^faggots?$/i,
  /^bordels?$/i,
  /^couilles?$/i,
  /^trouducs?$/i,
  /^branl(?:e|er|eur|euse|ette)?$/i,
  /^casino$/i,
  /^casinos$/i,
  /^winamax$/i,
  /^betclic$/i,
  /^1xbet$/i,
  /^weed$/i,
  /^cannabis$/i,
  /^marijuana$/i,
  /^ecstasy$/i,
  /^lsd$/i,
  /^gore$/i,
  /^erotiques?$/i,
  /^erotics?$/i,
  /^hentai$/i,
  /^camgirls?$/i,
  /^sextoys?$/i,
];

// Radicaux longs sans ambiguïté linguistique (détectables même collés dans un identifiant ou mot composé)
const UNAMBIGUOUS_LONG_STEMS = [
  'masturber',
  'masturbation',
  'masturb',
  'branler',
  'branlette',
  'branleur',
  'branleuse',
  'branle',
  'clitoris',
  'cunnilingus',
  'fellation',
  'sodomie',
  'sodomis',
  'ejacul',
  'pedophil',
  'pornhub',
  'xvideos',
  'xnxx',
  'onlyfans',
  'hentai',
  'hitler',
  'terrorist',
  'terroriste',
  'cocaine',
  'heroine',
  'suicide',
  'automutil',
  'selfharm',
  'meurtrier',
  'camgirl',
  'sextoy',
  'brazzers',
  'fansly',
  'bookmaker',
  'parisportif',
  'overdose',
  'qdoro',
];

const UNSAFE_SCRIPT_REGEX = /<\s*script\b|javascript\s*:|vbscript\s*:|data\s*:\s*text\/html|on(?:error|load|click|mouseover)\s*=|<\s*iframe\b/i;
const UNSAFE_DOMAIN_REGEX = /(?:pornhub|xvideos|xnxx|xhamster|redtube|onlyfans|fansly|mym|brazzers|chaturbate|stripchat|youporn|betclic|winamax|1xbet)\.[a-z]{2,}/i;

function stripAccents(input: string): string {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function decodeLeetspeak(input: string): string {
  return input
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/@/g, 'a')
    .replace(/\$/g, 's');
}

function isTokenInappropriate(rawToken: string): boolean {
  const clean = stripAccents(rawToken).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!clean) return false;
  const decoded = decodeLeetspeak(clean);

  for (const pat of EXACT_OR_INFLECTED_INAPPROPRIATE_PATTERNS) {
    if (pat.test(clean) || pat.test(decoded)) {
      return true;
    }
  }
  for (const stem of UNAMBIGUOUS_LONG_STEMS) {
    if (clean.includes(stem) || decoded.includes(stem)) {
      return true;
    }
  }
  return false;
}

function collapseSpacedSingleLetters(input: string): string[] {
  const matches = input.match(/(?:^|\s)[a-z0-9](?:\s+[a-z0-9])+(?=\s|$)/g) || [];
  return matches.map((m) => m.replace(/\s+/g, '')).filter(Boolean);
}

export function containsInappropriateText(raw: string): boolean {
  if (!raw || !raw.trim()) return false;
  const ascii = stripAccents(raw).toLowerCase();
  const decoded = decodeLeetspeak(ascii);

  // Tokens séparés par espaces / ponctuation (inclut "f.d.p" -> géré aussi ci-dessous)
  const wordTokens = ascii.split(/[^a-z0-9À-ÿ]+/i).filter(Boolean);
  for (const tok of wordTokens) {
    if (isTokenInappropriate(tok)) return true;
  }

  // Détecter les lettres espacées comme "z i z i" ou "f d p" ou "f.d.p"
  const spacedNormAscii = ascii.replace(/[^a-z0-9]+/g, ' ').trim();
  const spacedNormDecoded = decoded.replace(/[^a-z0-9]+/g, ' ').trim();
  const collapsed = [
    ...collapseSpacedSingleLetters(spacedNormAscii),
    ...collapseSpacedSingleLetters(spacedNormDecoded),
  ];
  for (const c of collapsed) {
    if (isTokenInappropriate(c)) return true;
  }

  // Radicaux longs sans ambiguïté (collés dans handles / phrases sans espace)
  const compactAscii = ascii.replace(/[^a-z0-9]/g, '');
  const compactDecoded = decoded.replace(/[^a-z]/g, '');
  for (const stem of UNAMBIGUOUS_LONG_STEMS) {
    if (compactAscii.includes(stem) || compactDecoded.includes(stem)) {
      return true;
    }
  }
  return false;
}

export interface SanitizedTextResult {
  sanitized: string;
  replacedWords: string[];
  hadChanges: boolean;
  blockedDangerous: boolean;
  reason?: string;
}

/**
 * Masque UNIQUEMENT les mots inappropriés avec "***" sans supprimer le reste du texte
 * (préserve la ponctuation, les espaces et les mots innocents comme "pomodoro" ou "adoro").
 * Bloque uniquement les scripts XSS / liens adultes explicites.
 */
export function sanitizeInappropriateWords(raw: string): SanitizedTextResult {
  const value = String(raw || '');
  if (!value.trim()) {
    return { sanitized: value, replacedWords: [], hadChanges: false, blockedDangerous: false };
  }

  if (UNSAFE_SCRIPT_REGEX.test(value)) {
    return {
      sanitized: '',
      replacedWords: [],
      hadChanges: true,
      blockedDangerous: true,
      reason: 'Sécurité : ce contenu contient du code ou un lien potentiellement dangereux et a été bloqué.',
    };
  }

  if (UNSAFE_DOMAIN_REGEX.test(value)) {
    return {
      sanitized: '',
      replacedWords: [],
      hadChanges: true,
      blockedDangerous: true,
      reason: 'Sécurité : les liens vers des sites réservés aux adultes ou non autorisés sont bloqués.',
    };
  }

  const replacedWords: string[] = [];

  // 1) Masquer d'abord les séquences obfusquées de lettres isolées (ex: "z i z i", "f.d.p", "q doro")
  let working = value.replace(
    /(^|[\s([{"'«])([a-zA-ZÀ-ÿ0-9](?:[\s._-]+[a-zA-ZÀ-ÿ0-9]){1,14})(?=$|[\s.,!?;:)\]}"'»])/g,
    (full, prefix, seq) => {
      const compact = stripAccents(seq).toLowerCase().replace(/[^a-z0-9]/g, '');
      const hasSeparator = /[\s._-]/.test(seq);
      // Vérifie les séquences espacées/ponctuées (ex: "f.d.p", "z i z i", "q doro")
      if (hasSeparator && compact.length >= 2 && isTokenInappropriate(compact)) {
        replacedWords.push(seq.trim());
        return `${prefix}***`;
      }
      return full;
    }
  );

  // 2) Masquer mot par mot uniquement les mots inappropriés
  working = working.replace(/[a-zA-ZÀ-ÿ0-9@$_-]+/g, (token) => {
    // Garder les @mentions et #hashtags propres sauf si le mot lui-même est inapproprié
    if (isTokenInappropriate(token)) {
      replacedWords.push(token);
      return '***';
    }
    return token;
  });

  return {
    sanitized: working,
    replacedWords: Array.from(new Set(replacedWords)),
    hadChanges: replacedWords.length > 0,
    blockedDangerous: false,
  };
}

export function moderateContent(
  raw: string,
  context: ModerationContext = 'comment'
): ModerationResult {
  const value = String(raw || '').trim();
  if (!value) return { allowed: true };

  if (UNSAFE_SCRIPT_REGEX.test(value)) {
    return {
      allowed: false,
      code: 'xss_blocked',
      reason:
        'Sécurité : ce contenu contient du code ou un lien potentiellement dangereux et a été bloqué.',
    };
  }

  if (UNSAFE_DOMAIN_REGEX.test(value)) {
    return {
      allowed: false,
      code: 'unsafe_link',
      reason:
        'Sécurité : les liens vers des sites réservés aux adultes ou non autorisés sont bloqués.',
    };
  }

  if (containsInappropriateText(value)) {
    const labelByContext: Record<ModerationContext, string> = {
      search: 'Sécurité recherche : ce mot-clé est bloqué car il contient des termes inappropriés ou explicites.',
      comment: 'Sécurité commentaires : ce message contient des mots inappropriés ou explicites.',
      chat: 'Sécurité chat : ce message contient des mots inappropriés ou explicites.',
      live_chat: 'Sécurité chat Live : ce message contient des termes inappropriés.',
      ai_prompt: 'Sécurité studio IA : veuillez reformuler sans mots inappropriés ou explicites.',
      username: 'Cet identifiant contient des termes inappropriés. Merci d’en choisir un autre.',
      display_name: 'Le nom d’affichage contient des termes inappropriés.',
      post: 'Sécurité publication : ce contenu contient des termes inappropriés.',
    };
    return {
      allowed: false,
      code: 'inappropriate_language',
      reason: labelByContext[context],
    };
  }

  return { allowed: true };
}


export function validateMediaAttachment(
  urlOrDataUrl: string,
  mimeType?: string
): { valid: boolean; mediaType?: 'image' | 'gif'; error?: string } {
  const clean = String(urlOrDataUrl || '').trim();
  if (!clean) {
    return { valid: false, error: 'Média vide.' };
  }

  if (UNSAFE_SCRIPT_REGEX.test(clean) || UNSAFE_DOMAIN_REGEX.test(clean)) {
    return { valid: false, error: 'Sécurité : ce lien ou format média est bloqué.' };
  }

  if (mimeType) {
    const m = mimeType.toLowerCase();
    if (m.includes('svg') || m.includes('html') || m.includes('javascript')) {
      return { valid: false, error: 'Sécurité : les fichiers SVG/HTML ne sont pas autorisés dans les commentaires.' };
    }
    if (m === 'image/gif') return { valid: true, mediaType: 'gif' };
    if (m.startsWith('image/')) return { valid: true, mediaType: 'image' };
    return { valid: false, error: 'Format accepté uniquement : PNG, JPG, WEBP ou GIF.' };
  }

  if (clean.startsWith('data:')) {
    if (/^data:image\/gif;base64,/i.test(clean)) {
      return { valid: true, mediaType: 'gif' };
    }
    if (/^data:image\/(?:png|jpeg|jpg|webp);base64,/i.test(clean)) {
      return { valid: true, mediaType: 'image' };
    }
    return { valid: false, error: 'Sécurité : seuls les images PNG/JPG/WEBP et les GIF sont autorisés.' };
  }

  const isLocalUpload = clean.startsWith('/uploads/');
  let isSafeHttp = false;
  if (!isLocalUpload) {
    try {
      const parsed = new URL(clean);
      isSafeHttp = parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      isSafeHttp = false;
    }
  }

  if (!isLocalUpload && !isSafeHttp) {
    return { valid: false, error: 'Lien image/GIF invalide (utilisez https:// ou importez un fichier).' };
  }

  const isGif = /\.gif(\?.*)?$/i.test(clean) || /format=gif|giphy|tenor/i.test(clean);
  return { valid: true, mediaType: isGif ? 'gif' : 'image' };
}

const rateLimitMemory = new Map<string, number>();

export function checkClientRateLimit(
  bucket: string,
  minIntervalMs = 1500
): { allowed: boolean; waitSeconds: number } {
  const now = Date.now();
  const last = rateLimitMemory.get(bucket) || 0;
  const elapsed = now - last;
  if (elapsed < minIntervalMs) {
    return {
      allowed: false,
      waitSeconds: Math.max(1, Math.ceil((minIntervalMs - elapsed) / 1000)),
    };
  }
  rateLimitMemory.set(bucket, now);
  return { allowed: true, waitSeconds: 0 };
}

const SAFETY_HIDDEN_COMMENTS_KEY = 'multiscroll_hidden_comments_v1';
const SAFETY_HIDDEN_POSTS_KEY = 'multiscroll_hidden_posts_v1';
const SAFETY_BLOCKED_USERS_KEY = 'multiscroll_blocked_users_v1';
const SAFETY_REPORTS_KEY = 'multiscroll_safety_reports_v1';

const emitSafetyUpdated = () => {
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('multiscroll_safety_updated'));
    }
  } catch {
    // ignore
  }
};

export const safetyControls = {
  getHiddenPostIds(): string[] {
    try {
      const raw = localStorage.getItem(SAFETY_HIDDEN_POSTS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string' && Boolean(x)) : [];
    } catch {
      return [];
    }
  },
  hidePost(postId: string): string[] {
    const clean = String(postId || '').trim();
    if (!clean) return this.getHiddenPostIds();
    const next = Array.from(new Set([...this.getHiddenPostIds(), clean])).slice(-300);
    try {
      localStorage.setItem(SAFETY_HIDDEN_POSTS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
    emitSafetyUpdated();
    return next;
  },
  unhidePost(postId: string): string[] {
    const clean = String(postId || '').trim();
    const next = this.getHiddenPostIds().filter((id) => id !== clean);
    try {
      localStorage.setItem(SAFETY_HIDDEN_POSTS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    emitSafetyUpdated();
    return next;
  },
  clearHiddenPosts(): string[] {
    try {
      localStorage.setItem(SAFETY_HIDDEN_POSTS_KEY, JSON.stringify([]));
    } catch {
      // ignore
    }
    emitSafetyUpdated();
    return [];
  },
  getHiddenCommentIds(): string[] {
    try {
      const raw = localStorage.getItem(SAFETY_HIDDEN_COMMENTS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },
  hideComment(commentId: string): string[] {
    const next = Array.from(new Set([...this.getHiddenCommentIds(), commentId]));
    try {
      localStorage.setItem(SAFETY_HIDDEN_COMMENTS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
    emitSafetyUpdated();
    return next;
  },
  unhideComment(commentId: string): string[] {
    const clean = String(commentId || '').trim();
    const next = this.getHiddenCommentIds().filter((id) => id !== clean);
    try {
      localStorage.setItem(SAFETY_HIDDEN_COMMENTS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    emitSafetyUpdated();
    return next;
  },
  clearHiddenComments(): string[] {
    try {
      localStorage.setItem(SAFETY_HIDDEN_COMMENTS_KEY, JSON.stringify([]));
    } catch {
      // ignore
    }
    emitSafetyUpdated();
    return [];
  },
  getBlockedUsernames(): string[] {
    try {
      const raw = localStorage.getItem(SAFETY_BLOCKED_USERS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },
  toggleBlockUser(username: string): { blocked: boolean; list: string[] } {
    const clean = String(username || '').trim().toLowerCase();
    if (!clean) return { blocked: false, list: this.getBlockedUsernames() };
    const current = this.getBlockedUsernames();
    const exists = current.includes(clean);
    const next = exists ? current.filter((u) => u !== clean) : [...current, clean];
    try {
      localStorage.setItem(SAFETY_BLOCKED_USERS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    emitSafetyUpdated();
    return { blocked: !exists, list: next };
  },
  unblockUser(username: string): string[] {
    const clean = String(username || '').trim().toLowerCase().replace(/^@+/, '');
    const next = this.getBlockedUsernames().filter((u) => u !== clean);
    try {
      localStorage.setItem(SAFETY_BLOCKED_USERS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    emitSafetyUpdated();
    return next;
  },
  isUserBlocked(username: string): boolean {
    const clean = String(username || '').trim().toLowerCase();
    return Boolean(clean && this.getBlockedUsernames().includes(clean));
  },
  recordReport(entry: { targetType: 'comment' | 'chat_user' | 'live_chat' | 'post'; targetId: string; reason: string }) {
    try {
      const raw = localStorage.getItem(SAFETY_REPORTS_KEY);
      const current = raw ? JSON.parse(raw) : [];
      const next = [
        { ...entry, id: `rep_${Date.now()}`, createdAt: new Date().toISOString() },
        ...(Array.isArray(current) ? current.slice(0, 99) : []),
      ];
      localStorage.setItem(SAFETY_REPORTS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  },
};

export function normalizeHandleInput(raw: string): string {
  return stripAccents(raw || '')
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, HANDLE_MAX_LENGTH);
}

export interface HandleValidationResult {
  valid: boolean;
  clean: string;
  error?: string;
}

export function validateUniqueHandle(raw: string): HandleValidationResult {
  const clean = normalizeHandleInput(raw);

  if (!clean || clean.length < HANDLE_MIN_LENGTH) {
    return {
      valid: false,
      clean,
      error: `L’identifiant doit contenir plus de 4 caractères (${HANDLE_MIN_LENGTH} minimum, sans espaces).`,
    };
  }

  if (clean.length > HANDLE_MAX_LENGTH) {
    return {
      valid: false,
      clean,
      error: `L’identifiant ne doit pas dépasser ${HANDLE_MAX_LENGTH} caractères.`,
    };
  }

  const letterCount = (clean.match(/[a-z]/g) || []).length;
  if (letterCount < 4) {
    return {
      valid: false,
      clean,
      error: 'L’identifiant doit contenir au moins 4 lettres (a-z).',
    };
  }

  if (!/^[a-z0-9][a-z0-9_-]*[a-z0-9]$/.test(clean)) {
    return {
      valid: false,
      clean,
      error: 'Commencez et terminez par une lettre ou un chiffre (caractères autorisés : a-z, 0-9, _ et -).',
    };
  }

  if (RESERVED_HANDLES.has(clean)) {
    return {
      valid: false,
      clean,
      error: 'Cet identifiant est réservé. Choisissez-en un autre.',
    };
  }

  if (containsInappropriateText(clean)) {
    return {
      valid: false,
      clean,
      error: 'Cet identifiant contient des termes inappropriés. Merci d’en choisir un autre.',
    };
  }

  return { valid: true, clean };
}

export interface DisplayNameValidationResult {
  valid: boolean;
  clean: string;
  error?: string;
}

export function validateDisplayName(raw: string): DisplayNameValidationResult {
  const clean = (raw || '').trim().replace(/\s+/g, ' ').slice(0, DISPLAY_NAME_MAX_LENGTH);
  if (clean.length < 2) {
    return {
      valid: false,
      clean,
      error: 'Le nom d’affichage doit contenir au moins 2 caractères.',
    };
  }
  if (containsInappropriateText(clean)) {
    return {
      valid: false,
      clean,
      error: 'Le nom d’affichage contient des termes inappropriés.',
    };
  }
  return { valid: true, clean };
}

export interface DisplayNameCooldownStatus {
  allowed: boolean;
  daysRemaining: number;
  hoursRemaining: number;
  nextAllowedDate: Date | null;
}

export function getDisplayNameCooldownStatus(
  displayNameUpdatedAt?: string | number | Date | null
): DisplayNameCooldownStatus {
  if (!displayNameUpdatedAt) {
    return { allowed: true, daysRemaining: 0, hoursRemaining: 0, nextAllowedDate: null };
  }
  const lastMs = new Date(displayNameUpdatedAt).getTime();
  if (!Number.isFinite(lastMs) || lastMs <= 0) {
    return { allowed: true, daysRemaining: 0, hoursRemaining: 0, nextAllowedDate: null };
  }
  const unlockMs = lastMs + DISPLAY_NAME_COOLDOWN_MS;
  const now = Date.now();
  if (now >= unlockMs) {
    return { allowed: true, daysRemaining: 0, hoursRemaining: 0, nextAllowedDate: null };
  }
  const diffMs = unlockMs - now;
  const daysRemaining = Math.max(1, Math.ceil(diffMs / (24 * 60 * 60 * 1000)));
  const hoursRemaining = Math.max(1, Math.ceil(diffMs / (60 * 60 * 1000)));
  return {
    allowed: false,
    daysRemaining,
    hoursRemaining,
    nextAllowedDate: new Date(unlockMs),
  };
}

export function normalizeGender(raw: unknown): AccountGender | undefined {
  if (raw === 'male' || raw === 'female' || raw === 'unspecified') return raw;
  return undefined;
}

export interface GenderCopyMeta {
  gender: AccountGender;
  optionLabel: string;
  pronoun: string;
  shortBadge: string;
  creatorRole: string;
  friendRole: string;
  addFriendLabel: string;
  followerRole: string;
  connectedLabel: string;
  readySentence: string;
}

export function getGenderCopyMeta(gender?: AccountGender | null): GenderCopyMeta {
  const resolved: AccountGender = normalizeGender(gender) || 'unspecified';
  if (resolved === 'male') {
    return {
      gender: 'male',
      optionLabel: 'Un gars',
      pronoun: 'Il',
      shortBadge: '♂ Il',
      creatorRole: 'Créateur',
      friendRole: 'Ami',
      addFriendLabel: 'Ajouter en ami',
      followerRole: 'Abonné',
      connectedLabel: 'Connecté',
      readySentence: 'Il est prêt à créer et publier',
    };
  }
  if (resolved === 'female') {
    return {
      gender: 'female',
      optionLabel: 'Une fille',
      pronoun: 'Elle',
      shortBadge: '♀ Elle',
      creatorRole: 'Créatrice',
      friendRole: 'Amie',
      addFriendLabel: 'Ajouter en amie',
      followerRole: 'Abonnée',
      connectedLabel: 'Connectée',
      readySentence: 'Elle est prête à créer et publier',
    };
  }
  return {
    gender: 'unspecified',
    optionLabel: 'Je préfère ne pas répondre',
    pronoun: 'Il / Elle',
    shortBadge: 'Il / Elle',
    creatorRole: 'Créateur / Créatrice',
    friendRole: 'Ami·e',
    addFriendLabel: 'Ajouter en ami·e',
    followerRole: 'Abonné·e',
    connectedLabel: 'Connecté·e',
    readySentence: 'Il / Elle est prêt·e à créer et publier',
  };
}

export function genderAgree(
  gender: AccountGender | undefined | null,
  forms: { male: string; female: string; both: string }
): string {
  const g = normalizeGender(gender) || 'unspecified';
  if (g === 'male') return forms.male;
  if (g === 'female') return forms.female;
  return forms.both;
}
