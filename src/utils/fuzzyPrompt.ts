/**
 * Typo-tolerant & phonetic normalization utilities (French & English).
 * Pure TypeScript so it runs cleanly on both Vite frontend and Express backend.
 */

const COMMON_TYPO_REPLACEMENTS: Array<[RegExp, string]> = [
  // Sports & Football / Soccer
  [/\b(faut?bal+|foot?bol+|fut?bol+|fot?bal+|foute?bal+|foot?balle?)\b/gi, 'football'],
  [/\b(bask[eé]t?bal+|bask[eé]t+|baskete?)\b/gi, 'basket'],
  [/\b(tenn?is+|t[eé]n+i[sx]?)\b/gi, 'tennis'],
  [/\b(boks+e?|box+x+e?|boksing)\b/gi, 'boxe'],
  [/\b(golf+e?|golff)\b/gi, 'golf'],
  [/\b(ping+pong+|pinpong)\b/gi, 'ping pong'],

  // Food / Cooking / Kitchen
  [/\b(kisin+e?|cuisin+e?|cuiz+in+e?|cuzin+e?|kuiz+in+e?)\b/gi, 'cuisine'],
  [/\b(pyz+a+|piz+a+|pisa+|pizaa)\b/gi, 'pizza'],
  [/\b(burge?r+e?|hamburg[eé]r+|beurge?r)\b/gi, 'burger'],
  [/\b(sushi+|suchi+|shushi)\b/gi, 'sushi'],
  [/\b(gate?au+x?|gat[oô]+)\b/gi, 'gateau'],
  [/\b(patiss?eri+e?|patis+ri)\b/gi, 'patisserie'],
  [/\b(restoran+|restaurent+|resto+)\b/gi, 'restaurant'],
  [/\b(ch[eé]f+|cheff+)\b/gi, 'chef'],

  // AR Filters / Visual styles / Accessories
  [/\b(c[iy]b[eé]r?p[ou]nk+|s[iy]b[eé]r?p[ou]nk+|ciberponk+|cyberpan?k+)\b/gi, 'cyberpunk'],
  [/\b(k[ou]ron+e?|c[ou]ron+e?|coron+e?|cr[oô]wn+)\b/gi, 'couronne'],
  [/\b(vamp[iy]r+e?|vanp[iy]r+e?|vampyr+)\b/gi, 'vampire'],
  [/\b(lun[eé]t+e?s?|lunt+e?s?|lunette?)\b/gi, 'lunettes'],
  [/\b(m[oou]stach+e?|mustach+e?|moustash+)\b/gi, 'moustache'],
  [/\b(or[eé][iy]+l+e?s?|orey+e?s?)\b/gi, 'oreilles'],
  [/\b(sa[iy]+a+n+|sayen+|saiyen+|sayian+)\b/gi, 'saiyan'],
  [/\b(mang+a+|mangga+|mangah)\b/gi, 'manga'],
  [/\b(anim+[eé]+|animm[eé])\b/gi, 'anime'],
  [/\b(matr[iy]k?s+|mat[iy]x+)\b/gi, 'matrix'],
  [/\b(t[eé]rm[iy]k+|th[eé]rm[iy]k+|t[eé]rm[iy]qu?e?)\b/gi, 'thermique'],
  [/\b(gl[iy]t?ch+|glisch+|glitsh)\b/gi, 'glitch'],
  [/\b(n[eé]on+s?|neons?)\b/gi, 'neon'],
  [/\b(hal+ow+e+n+|alowin+|hallouin+)\b/gi, 'halloween'],
  [/\b(masqu?e?|mask+e?)\b/gi, 'masque'],
  [/\b(chap[oô]|chapau+|chapeu)\b/gi, 'chapeau'],
  [/\b(c[aâ]sk+e?|kasqu?e?|casq)\b/gi, 'casque'],
  [/\b(ang+e+|anj+e?)\b/gi, 'ange'],
  [/\b(d[eé]mon+s?|daimon+)\b/gi, 'demon'],
  [/\b(k[aâ]wa+[iy]+|kawai+|kawa[iy]+)\b/gi, 'kawaii'],
  [/\b(p[aâ]pil+on+|papil+on+|papiyon+)\b/gi, 'papillon'],
  [/\b(chat+on?|shat+|minou+)\b/gi, 'chat'],
  [/\b(chi[eé]n+|shien+|chi1)\b/gi, 'chien'],
  [/\b(renar+d?|r[eé]nar+)\b/gi, 'renard'],
  [/\b(l[aâ]p[ei]n+|lappin+)\b/gi, 'lapin'],
  [/\b(lou+p?|lo+up)\b/gi, 'loup'],
  [/\b(tig+r+e?|tigr)\b/gi, 'tigre'],
  [/\b(li+on+|lyon)\b/gi, 'lion'],
  [/\b(dor+[eé]+|dor[eé]r|dorer|aur+|gol+d+)\b/gi, 'or dorer'],
  [/\b(r[ou]j+e?|rouje?|r[oô]ug+e?)\b/gi, 'rouge'],
  [/\b(bl[eé]u+|bleue?|blew)\b/gi, 'bleu'],
  [/\b(v[eé]r+t?e?|verre?t)\b/gi, 'vert'],
  [/\b(r[oô]s+e?|roze?)\b/gi, 'rose'],
  [/\b(vi+ol+[eé]t?|vyol+[eé])\b/gi, 'violet'],

  // Games & Genres
  [/\b(v[eéa]+is+o+|v[eé]s+o+|vais+eau+|vasseau+)\b/gi, 'vaisseau'],
  [/\b(sp[aâ]c[iy]al+|spasial+|espac[eé]?|sp[eé]ce?)\b/gi, 'spatial'],
  [/\b(t[eé]tr[iy]s+e?|t[eé]tr[iy]x+|t[eé]tri+)\b/gi, 'tetris'],
  [/\b(lab[iy]r[iy]nt+h?e?|labyr[iy]nt+e?)\b/gi, 'labyrinthe'],
  [/\b(sn[aâ]k+e?|snek+|serp[ae]n+t?)\b/gi, 'snake'],
  [/\b(esk[aâ]p+e?|esquap+e?|escap+e?)\b/gi, 'escape'],
  [/\b(g[uy]it[aâ]r+e?|g[iy]t[aâ]r+e?)\b/gi, 'guitare'],
  [/\b(p[iy]an[oô]+|pyano+)\b/gi, 'piano'],
  [/\b(z[oô]mb[iy]+|zonb[iy]+|zomb[iy]e?s?)\b/gi, 'zombie'],
  [/\b(s[aâ]m[ou]r[aâ][iy]+|samouray+|samuray+)\b/gi, 'samourai'],
  [/\b(n[iy]n+d?j[aâ]+|ninjja+)\b/gi, 'ninja'],
  [/\b([eé]ch[eé]c?k?s?|echek+|che[sx]+)\b/gi, 'echecs'],
  [/\b(ch[eé]v[aâ]l[iy]+[eé]r?|chevalie+)\b/gi, 'chevalier'],
  [/\b(dr[aâ]g[oô]n+|drakon+)\b/gi, 'dragon'],
  [/\b(c[iy]tr[ou]+[iy]+l+e?|s[iy]tr[ou]+[iy]+l+e?|citrouye+)\b/gi, 'citrouille'],
  [/\b(v[oô][iy]t[uy]r+e?|voit[uy]r+|voiturre+)\b/gi, 'voiture'],
  [/\b(m[oô]t[oô]+s?|motto+)\b/gi, 'moto'],
  [/\b([aâ]v[iy][oô]n+s?|avyon+)\b/gi, 'avion'],
  [/\b(p[eéèê]ch+e?|paich+e?)\b/gi, 'peche'],
  [/\b(f[eé]rm+e?|ferm+e?)\b/gi, 'ferme'],
  [/\b(p[iy]r[aâ]t+e?s?|pyrat+e?s?)\b/gi, 'pirate'],
  [/\b(qu[iy]+z+|kwiz+|kuiz+)\b/gi, 'quiz'],
  [/\b(m[iy]n[eé]cr[aâ]f+t?|maincraft+|mincraft+)\b/gi, 'minecraft'],
  [/\b(p[oô]k[eé]m[oô]n+|pok[eé]m[oô]ne?)\b/gi, 'pokemon'],
  [/\b(c[ou]r+s+e?|kours+e?|rcing|rac[iy]ng+)\b/gi, 'course'],
  [/\b(p[aâ]rk[oô][uy]r+|parkourr+)\b/gi, 'parkour'],
  [/\b(f[oô]r[eé]t+|foret+|forr?[eé]t+)\b/gi, 'foret'],
  [/\b(j[uy]ngl+e?|jongl+e?)\b/gi, 'jungle'],
  [/\b(d[eé]s[eé]r+t?|dezert+)\b/gi, 'desert'],
  [/\b(oc[eé][aâ]n+|oss[eé]an+|m[eé]r+)\b/gi, 'ocean'],
  [/\b(n[eé][iy]g+e?|nege?|gl[aâ]c+e?|glas+e?)\b/gi, 'neige glace'],
  [/\b(m[aâ]g[iy]+[eé]|maj[iy]+e?|s[oô]r+c[iy]+[eé]r?)\b/gi, 'magie'],
  [/\b(j[eé][uy]x?|j[eé]u|g[aâ]m+e?s?|geu+)\b/gi, 'jeu'],
  [/\b(f[iy]ltr+e?s?|philtr+e?|filter+s?)\b/gi, 'filtre'],
  [/\b(ort[oô]gr[aâ][fp]h?e?|daurtografe?|aurtografe?|ortografe?)\b/gi, 'orthographe'],
];

export function stripAccents(str: string): string {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function normalizeForFuzzy(text: string): string {
  return stripAccents(text)
    .toLowerCase()
    .replace(/['’`\-_/.,!?;:()[\]{}]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function canonicalizeTypoPrompt(prompt: string): string {
  const base = normalizeForFuzzy(prompt);
  if (!base) return '';
  let out = base;
  for (const [regex, replacement] of COMMON_TYPO_REPLACEMENTS) {
    out = out.replace(regex, replacement);
  }
  return out.replace(/\s+/g, ' ').trim();
}

export function foldPhoneticFrEn(word: string): string {
  let w = stripAccents(word).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!w) return '';
  w = w
    .replace(/eaux?/g, 'o')
    .replace(/aux?/g, 'o')
    .replace(/ph/g, 'f')
    .replace(/qu?/g, 'k')
    .replace(/ch/g, 'sh')
    .replace(/c([eiy])/g, 's$1')
    .replace(/c/g, 'k')
    .replace(/ou/g, 'u')
    .replace(/(ai|ei|ez|er|et)/g, 'e')
    .replace(/y/g, 'i')
    .replace(/z/g, 's')
    .replace(/(.)\1+/g, '$1');
  if (w.length >= 4) {
    w = w.replace(/[estx]+$/g, '');
  }
  return w;
}

export function damerauLevenshtein(a: string, b: string): number {
  const s = a;
  const t = b;
  const m = s.length;
  const n = t.length;
  if (m === 0) return n;
  if (n === 0) return m;
  if (Math.abs(m - n) > 3) return Math.abs(m - n);

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && s[i - 1] === t[j - 2] && s[i - 2] === t[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }
  return dp[m][n];
}

export function fuzzyMatchesKeyword(promptText: string, keyword: string): boolean {
  const normPrompt = canonicalizeTypoPrompt(promptText);
  const normRaw = normalizeForFuzzy(promptText);
  const normKey = normalizeForFuzzy(keyword);
  if (!normKey) return false;

  if (normPrompt.includes(normKey) || normRaw.includes(normKey)) {
    return true;
  }

  // Multi-word keyword: all tokens must fuzzy-match at least one token in prompt
  const keyTokens = normKey.split(/\s+/).filter(Boolean);
  const promptTokens = Array.from(
    new Set([...normPrompt.split(/\s+/), ...normRaw.split(/\s+/)].filter((w) => w.length >= 2))
  );
  if (promptTokens.length === 0) return false;

  if (keyTokens.length > 1) {
    return keyTokens.every((kt) => promptTokens.some((pt) => singleTokenMatch(pt, kt)));
  }

  return promptTokens.some((pt) => singleTokenMatch(pt, normKey));
}

function singleTokenMatch(promptToken: string, keywordToken: string): boolean {
  if (promptToken === keywordToken) return true;
  if (keywordToken.length >= 4 && promptToken.includes(keywordToken)) return true;

  // Phonetic match (require len >= 4 and comparable length so bizarre words don't falsely collide)
  if (keywordToken.length >= 4 && promptToken.length >= 4 && Math.abs(promptToken.length - keywordToken.length) <= 3) {
    const pPhon = foldPhoneticFrEn(promptToken);
    const kPhon = foldPhoneticFrEn(keywordToken);
    if (pPhon.length >= 4 && pPhon === kPhon) return true;
  }

  // Edit-distance tolerance scaled conservatively to word length
  if (keywordToken.length < 4 || promptToken.length < 4) return false;
  const maxDist = keywordToken.length >= 8 ? 2 : 1;
  if (Math.abs(promptToken.length - keywordToken.length) > maxDist) return false;

  return damerauLevenshtein(promptToken, keywordToken) <= maxDist;
}

export function fuzzyIncludesAny(promptText: string, keywords: string[]): boolean {
  return keywords.some((kw) => fuzzyMatchesKeyword(promptText, kw));
}

export function extractWordsWithCanonical(promptText: string): string {
  const raw = normalizeForFuzzy(promptText);
  const canonical = canonicalizeTypoPrompt(promptText);
  if (canonical === raw) return canonical;
  return `${raw} ${canonical}`.trim();
}

const KNOWN_CANONICAL_VOCAB = [
  'football', 'basket', 'tennis', 'boxe', 'golf', 'cuisine', 'pizza', 'burger', 'sushi',
  'gateau', 'patisserie', 'restaurant', 'cyberpunk', 'couronne', 'vampire', 'lunettes',
  'moustache', 'oreilles', 'saiyan', 'manga', 'matrix', 'thermique', 'glitch', 'neon',
  'halloween', 'masque', 'chapeau', 'casque', 'ange', 'demon', 'kawaii', 'papillon',
  'vaisseau', 'spatial', 'tetris', 'labyrinthe', 'snake', 'guitare', 'piano', 'zombie',
  'samourai', 'ninja', 'echecs', 'chevalier', 'dragon', 'citrouille', 'voiture', 'avion',
  'peche', 'ferme', 'pirate', 'quiz', 'minecraft', 'pokemon', 'course', 'parkour',
  'foret', 'jungle', 'desert', 'ocean', 'neige', 'magie', 'filtre', 'calculatrice',
  'minuteur', 'chronometre', 'calendrier', 'horloge', 'meteo', 'palette', 'budget',
  'recette', 'difficile', 'hardcore', 'complexe', 'boss', 'multijoueur', 'strategie',
];

export function applyLearnedTypoMap(promptText: string, learnedMap?: Record<string, string>): string {
  if (!promptText || !learnedMap) return promptText;
  return promptText
    .split(/(\s+)/)
    .map((part) => {
      if (!part.trim()) return part;
      const norm = normalizeForFuzzy(part);
      return (norm && learnedMap[norm]) || part;
    })
    .join('');
}

export function extractTypoCorrections(rawPrompt: string): Array<{ typo: string; canonical: string }> {
  const rawWords = normalizeForFuzzy(rawPrompt).split(/\s+/).filter((w) => w.length >= 4);
  const results: Array<{ typo: string; canonical: string }> = [];
  const seen = new Set<string>();

  for (const w of rawWords) {
    if (seen.has(w)) continue;
    const regexCanon = canonicalizeTypoPrompt(w);
    if (regexCanon && regexCanon !== w && !regexCanon.includes(' ')) {
      seen.add(w);
      results.push({ typo: w, canonical: regexCanon });
      continue;
    }
    if (KNOWN_CANONICAL_VOCAB.includes(w)) continue;

    let bestWord = '';
    let bestDist = 3;
    const maxAllowed = w.length >= 7 ? 2 : 1;
    for (const target of KNOWN_CANONICAL_VOCAB) {
      if (Math.abs(target.length - w.length) > maxAllowed) continue;
      const dist = damerauLevenshtein(w, target);
      if (dist > 0 && dist <= maxAllowed && dist < bestDist) {
        bestDist = dist;
        bestWord = target;
      }
    }
    if (bestWord) {
      seen.add(w);
      results.push({ typo: w, canonical: bestWord });
    }
  }
  return results.slice(0, 6);
}

export function detectDifficultySignals(promptText: string): {
  isDifficultyHeavy: boolean;
  is3dRequested: boolean;
  tags: string[];
} {
  const canon = canonicalizeTypoPrompt(promptText);
  const diffKeywords = [
    'difficile', 'hard', 'hardcore', 'complexe', 'impossible', 'extreme',
    'cauchemar', 'boss', 'multijoueur', 'vague', 'niveau', 'strategie',
    'expert', 'pro', 'complet', 'realiste', 'avance',
  ];
  const tags: string[] = [];
  for (const kw of diffKeywords) {
    if (canon.includes(kw) || fuzzyMatchesKeyword(canon, kw)) {
      tags.push(kw);
    }
  }
  const is3dRequested = /\b3d\b|trois dimensions|perspective|holographiq|profondeur|isometrique/i.test(canon);
  return {
    isDifficultyHeavy: tags.length > 0 || canon.length > 75,
    is3dRequested,
    tags: Array.from(new Set(tags)).slice(0, 5),
  };
}

export type BizarreSemanticFamily =
  | 'food_fruit'
  | 'aquatic_tentacle'
  | 'appliance_object'
  | 'music_disco'
  | 'plant_fungi'
  | 'cosmic_surreal'
  | 'animal_quirky'
  | 'abstract_bizarre';

export type ThreeDBodyPlan =
  | 'curved_fruit'
  | 'tentacle_orb'
  | 'legged_walker'
  | 'stacked_totem'
  | 'winged_creature'
  | 'wheeled_gadget'
  | 'mushroom_sprite'
  | 'orbital_polyhedron'
  | 'serpent_chain';

export interface BizarreConceptSpec {
  family: BizarreSemanticFamily;
  bodyPlan3d: ThreeDBodyPlan;
  enemyPlan3d: ThreeDBodyPlan;
  heroEmoji: string;
  enemyEmoji: string;
  bonusEmoji: string;
  weaponEmoji: string;
  collectTriplet: Array<{ icon: string; label: string; pts: number }>;
  hazardTriplet: Array<{ icon: string; label: string }>;
  heroLabel: string;
  enemyLabel: string;
  topicKeywords: string[];
  accentHex: string;
  secondaryHex: string;
  bgTopHex: string;
  bgBottomHex: string;
  mechanic2d: 'vortex_magnet' | 'ricochet_arena' | 'gravity_flip_dash' | 'portal_harvest' | 'shockwave_pulse' | 'slalom_turbo';
  twist3d: 'orbital_vortex' | 'bouncing_hazards' | 'slalom_gates' | 'magnet_boost' | 'portal_lanes';
  wantsBoss: boolean;
  arHeadAccessory: string;
  arEyeAccessory: string;
  arFaceDeco: string;
  arParticles: string;
  arThreeDPreset: 'cyber_visor_3d' | 'royal_crown_3d' | 'halo_wings_3d' | 'holo_fox_ears_3d' | 'neon_glasses_3d' | 'crystal_orbit_3d' | 'demon_horns_3d';
  threeDNodeTopology: 'tentacle_bloom' | 'spiral_helix' | 'floating_crown' | 'prism_orbit' | 'mech_totem' | 'fungal_halo' | 'fruit_arc' | 'surreal_eye';
  appWorkspaceKind: 'interactive_simulator' | 'kanban_workflow' | 'matrix_generator' | 'tracker_studio';
  worldLabel: string;
}

const CONCEPT_STOP_WORDS = new Set([
  'un', 'une', 'des', 'le', 'la', 'les', 'du', 'de', 'd', 'au', 'aux', 'en', 'et', 'ou',
  'avec', 'sans', 'dans', 'pour', 'sur', 'sous', 'par', 'qui', 'que', 'quoi', 'est', 'sont',
  'jeu', 'jeux', 'game', 'appli', 'app', 'application', 'filtre', 'filter', 'mode', 'style',
  'bizarre', 'etrange', 'fou', 'folle', 'absurde', 'original', 'unique', 'hors', 'commun',
  'super', 'ultra', 'mega', 'hyper', 'nouveau', 'nouvelle', 'cree', 'creer', 'fais', 'faire',
  'moi', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'tres', 'plus', '3d', '2d', 'beta',
]);

function hashPromptString(input: string, seedOffset = 0): number {
  let h = (2166136261 ^ seedOffset) >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function synthesizeBizarreConcept(rawPrompt: string, seed = 0): BizarreConceptSpec {
  const clean = normalizeForFuzzy(rawPrompt || '');
  const canon = canonicalizeTypoPrompt(rawPrompt || '');
  const hay = `${clean} ${canon}`.trim();
  const hash = hashPromptString(hay || 'surreal', Math.abs(Math.floor(seed || 0)));

  const tokens = clean
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !CONCEPT_STOP_WORDS.has(w));
  const primaryWord = tokens[0] ? tokens[0].charAt(0).toUpperCase() + tokens[0].slice(1) : 'Chimère';
  const secondaryWord = tokens[1] ? tokens[1].charAt(0).toUpperCase() + tokens[1].slice(1) : 'Paradoxe';

  const wantsBoss = /\b(boss|titan|colosse|geant|géant|dragon|monstre|final|empereur|overlord)\b/i.test(hay);

  // Detect explicit color override if present
  let explicitAccent = '';
  if (/\b(rouge|crimson|rubis|red)\b/i.test(hay)) explicitAccent = '#ef4444';
  else if (/\b(bleu|bleue|cyan|azur|blue)\b/i.test(hay)) explicitAccent = '#06b6d4';
  else if (/\b(vert|verte|emeraude|green|lime)\b/i.test(hay)) explicitAccent = '#22c55e';
  else if (/\b(violet|violette|mauve|purple|lilas)\b/i.test(hay)) explicitAccent = '#a855f7';
  else if (/\b(rose|pink|magenta|fuchsia)\b/i.test(hay)) explicitAccent = '#ec4899';
  else if (/\b(jaune|dore|gold|yellow)\b/i.test(hay)) explicitAccent = '#facc15';
  else if (/\b(orange|ambre)\b/i.test(hay)) explicitAccent = '#f97316';

  const palettes = [
    { accent: '#ec4899', sec: '#22d3ee', top: '#2b0b2d', bot: '#090412' },
    { accent: '#facc15', sec: '#a855f7', top: '#281e06', bot: '#090704' },
    { accent: '#10b981', sec: '#f43f5e', top: '#08281c', bot: '#040b08' },
    { accent: '#38bdf8', sec: '#fb923c', top: '#09223a', bot: '#030811' },
    { accent: '#a855f7', sec: '#34d399', top: '#210b3a', bot: '#070411' },
    { accent: '#f97316', sec: '#818cf8', top: '#2b1307', bot: '#090403' },
    { accent: '#f43f5e', sec: '#facc15', top: '#2b0917', bot: '#0a0307' },
    { accent: '#22d3ee', sec: '#e879f9', top: '#072430', bot: '#030a0f' },
    { accent: '#84cc16', sec: '#06b6d4', top: '#182b06', bot: '#050a03' },
    { accent: '#fb7185', sec: '#2dd4bf', top: '#2d0c19', bot: '#0b0308' },
  ];
  const pal = palettes[hash % palettes.length];
  const accentHex = explicitAccent || pal.accent;
  const secondaryHex = pal.sec === accentHex ? '#f8fafc' : pal.sec;

  // Semantic domain classification (strictly prioritizes prompt words over generic dragons/ships)
  const isFood = /\b(banane|fromage|pizza|burger|taco|donut|pasteque|pomme|fraise|ananas|sushi|gateau|chocolat|caf[eé]|croissant|pain|baguette|nouille|pate|p[aâ]te|kiwi|citron|cerise|glace|cornichon|carotte|patate|frite|melon|biscuit|tarte|muffin|olive|avocat)\b/i.test(hay);
  const isAquatic = /\b(poulpe|pieuvre|meduse|méduse|crabe|homard|calmar|crevette|baleine|dauphin|requin|poisson|grenouille|crapaud|corail|bulle|tortue|axolotl|hippocampe|étoile de mer|etoile de mer|narval)\b/i.test(hay);
  const isAppliance = /\b(grille|pain|toaster|frigo|micro|aspirateur|lave|machine|toilette|wc|bain|canape|chaise|table|lampe|horloge|reveil|chaussure|chaussette|pantoufle|parapluie|ciseaux|brosse|cle|velo|trottinette|skateboard|savon|balai|telephone|tele|radio|cassette|robot|grille-pain)\b/i.test(hay);
  const isMusic = /\b(disco|boule|guitare|sax|saxophone|batterie|trompette|piano|dj|vinyle|micro|danse|karaoke|concert|note|son|rythme|funk|jazz|electro|techno|opera|violon|accordeon)\b/i.test(hay);
  const isPlant = /\b(champignon|cactus|plante|carnivore|arbre|fleur|salade|tomate|tournesol|mousse|foret|forêt|liane|graine|racine|bambou|citrouille|radis|piment|champi|fungi)\b/i.test(hay);
  const isQuirkyAnimal = /\b(lama|alpaga|canard|oie|pingouin|manchot|flamant|paresseux|capybara|hamster|ecureuil|herisson|chouette|hibou|abeille|guepe|scarabee|fourmi|escargot|chenille|papillon|moustique|crabe|grenouille|cam[eé]l[eé]on|ornithorynque|autruche|toucan|pigeon|poulet|poule|coq|cochon|vache|mouton|chevre|girafe)\b/i.test(hay);
  const isCosmicSurreal = /\b(quantique|paradoxe|dimension|portail|reve|psychedel|bizarre|absurde|oeil|molle|nuage|arc|trou noir|gravite|gravity|surreal|vortex|miroir|kal[eé]id|prism|glitch|astronaut|cosmos|galaxie|nebuleuse|etoile|planete)\b/i.test(hay);

  let family: BizarreSemanticFamily = 'abstract_bizarre';
  if (isFood) family = 'food_fruit';
  else if (isAquatic) family = 'aquatic_tentacle';
  else if (isAppliance) family = 'appliance_object';
  else if (isMusic) family = 'music_disco';
  else if (isPlant) family = 'plant_fungi';
  else if (isQuirkyAnimal) family = 'animal_quirky';
  else if (isCosmicSurreal) family = 'cosmic_surreal';

  // Build prompt-specific emoji sets (never defaulting to 🐉/🚀)
  const tokenEmojiHints: Array<[RegExp, string, string]> = [
    [/banane/, '🍌', 'Banane'],
    [/fromage|cheddar|brie|emmental/, '🧀', 'Fromage'],
    [/pizza/, '🍕', 'Pizza'],
    [/burger/, '🍔', 'Burger'],
    [/taco/, '🌮', 'Taco'],
    [/donut/, '🍩', 'Donut'],
    [/pasteque/, '🍉', 'Pastèque'],
    [/ananas/, '🍍', 'Ananas'],
    [/fraise/, '🍓', 'Fraise'],
    [/poulpe|pieuvre/, '🐙', 'Poulpe'],
    [/meduse|méduse/, '🪼', 'Méduse'],
    [/crabe|homard/, '🦀', 'Crabe'],
    [/grenouille|crapaud/, '🐸', 'Grenouille'],
    [/axolotl|poisson/, '🐡', 'Poisson'],
    [/grille|toast|pain/, '🍞', 'Grille-Pain'],
    [/chaussette|chaussure/, '🧦', 'Chaussette'],
    [/toilette|wc/, '🚽', 'Trône WC'],
    [/canape|fauteuil/, '🛋️', 'Canapé'],
    [/horloge|reveil|temps/, '⏰', 'Horloge'],
    [/disco|boule/, '🪩', 'Boule Disco'],
    [/guitare/, '🎸', 'Guitare'],
    [/sax/, '🎷', 'Saxo'],
    [/piano/, '🎹', 'Piano'],
    [/champignon|champi/, '🍄', 'Champignon'],
    [/cactus/, '🌵', 'Cactus'],
    [/carnivore|plante/, '🪴', 'Plante'],
    [/piment/, '🌶️', 'Piment'],
    [/canard|oie/, '🦆', 'Canard'],
    [/lama|alpaga/, '🦙', 'Lama'],
    [/flamant/, '🦩', 'Flamant'],
    [/abeille/, '🐝', 'Abeille'],
    [/escargot/, '🐌', 'Escargot'],
    [/hibou|chouette/, '🦉', 'Hibou'],
    [/poulet|poule|coq/, '🐔', 'Poulet'],
    [/cochon/, '🐷', 'Cochon'],
    [/oeil|vision/, '👁️', 'Œil'],
    [/vortex|quantique|portail/, '🌀', 'Vortex'],
    [/cristal|prisme|diamant/, '🔮', 'Prisme'],
    [/arc|pluie|nuage/, '🌈', 'Arc-en-Ciel'],
    [/astronaut/, '🧑‍🚀', 'Astronaute'],
  ];

  const matchedTokens = tokenEmojiHints.filter(([re]) => re.test(hay));

  const domainPools: Record<BizarreSemanticFamily, {
    heroes: string[];
    enemies: string[];
    bonuses: string[];
    weapons: string[];
    bodyPlans: ThreeDBodyPlan[];
    enemyPlans: ThreeDBodyPlan[];
    heads: string[];
    eyes: string[];
    decos: string[];
    particles: string[];
    presets3d: BizarreConceptSpec['arThreeDPreset'][];
    topos: BizarreConceptSpec['threeDNodeTopology'][];
    worlds: string[];
  }> = {
    food_fruit: {
      heroes: ['🍌', '🧀', '🍕', '🌮', '🍩', '🍍', '🥐', '🥑'],
      enemies: ['🐝', '🪰', '🔥', '🌶️', '🍴', '🧀', '👾', '🌪️'],
      bonuses: ['🍓', '🍯', '🧈', '🍍', '🍒', '✨'],
      weapons: ['🧀', '🍋', '✨', '💥'],
      bodyPlans: ['curved_fruit', 'stacked_totem', 'wheeled_gadget'],
      enemyPlans: ['winged_creature', 'orbital_polyhedron', 'legged_walker'],
      heads: ['chef_toque', 'flower_crown', 'neon_halo', 'crown_gold'],
      eyes: ['star_glasses', 'sunglasses_aviator', 'electric_eyes'],
      decos: ['blush_cute', 'beard_hipster', 'cyber_hud'],
      particles: ['sparkles', 'bubbles', 'butterflies'],
      presets3d: ['royal_crown_3d', 'neon_glasses_3d', 'crystal_orbit_3d'],
      topos: ['fruit_arc', 'spiral_helix', 'floating_crown'],
      worlds: ['Planète Fondue', 'Cuisine Cosmique', 'Galaxie Fromage', 'Atelier Fruité'],
    },
    aquatic_tentacle: {
      heroes: ['🐙', '🪼', '🦀', '🐡', '🐸', '🦑', '🐚', '🐢'],
      enemies: ['⚓', '🦈', '💣', '⚡', '🪝', '🪨', '🌪️'],
      bonuses: ['🫧', '🐚', '💎', '🍤', '⭐', '🪸'],
      weapons: ['🫧', '🔱', '⚡', '🌀'],
      bodyPlans: ['tentacle_orb', 'serpent_chain', 'orbital_polyhedron'],
      enemyPlans: ['legged_walker', 'wheeled_gadget', 'curved_fruit'],
      heads: ['flower_crown', 'crown_frost', 'neon_halo', 'halo_angel'],
      eyes: ['star_glasses', 'cyber_neon_glasses', 'electric_eyes'],
      decos: ['frost', 'blush_cute', 'cyber_hud'],
      particles: ['bubbles', 'neon_sparks', 'sparkles'],
      presets3d: ['crystal_orbit_3d', 'halo_wings_3d', 'neon_glasses_3d'],
      topos: ['tentacle_bloom', 'spiral_helix', 'prism_orbit'],
      worlds: ['Récif Psyché', 'Abysses Disco', 'Lagon Tentacule', 'Fosse Lumineuse'],
    },
    appliance_object: {
      heroes: ['🍞', '🧦', '🛋️', '⏰', '🔌', '🧲', '🚲', '🛹'],
      enemies: ['⚡', '🔥', '🧹', '💧', '🧲', '🔨', '🌪️'],
      bonuses: ['🔋', '🪙', '✨', '🔩', '🌈', '🧈'],
      weapons: ['🍞', '⚡', '💥', '🌀'],
      bodyPlans: ['wheeled_gadget', 'legged_walker', 'stacked_totem'],
      enemyPlans: ['orbital_polyhedron', 'tentacle_orb', 'curved_fruit'],
      heads: ['astronaut_helmet', 'neon_halo', 'samurai_crest', 'clown_hat'],
      eyes: ['cyber_neon_glasses', 'matrix_glasses', 'cyborg_eye'],
      decos: ['cyber_hud', 'scars', 'beard_hipster'],
      particles: ['neon_sparks', 'lightning', 'sparkles'],
      presets3d: ['cyber_visor_3d', 'neon_glasses_3d', 'crystal_orbit_3d'],
      topos: ['mech_totem', 'prism_orbit', 'surreal_eye'],
      worlds: ['Salon Parallèle', 'Atelier Objet', 'Usine Folle', 'Dimension Cuisine'],
    },
    music_disco: {
      heroes: ['🪩', '🎸', '🎷', '🎹', '🎧', '🎺', '🥁', '🎤'],
      enemies: ['🔇', '⚡', '🔊', '💿', '👾', '🌪️'],
      bonuses: ['🎵', '✨', '💿', '🌟', '💎'],
      weapons: ['🎵', '⚡', '🌟', '💥'],
      bodyPlans: ['orbital_polyhedron', 'stacked_totem', 'tentacle_orb'],
      enemyPlans: ['wheeled_gadget', 'curved_fruit', 'winged_creature'],
      heads: ['neon_halo', 'crown_gold', 'flower_crown', 'clown_hat'],
      eyes: ['star_glasses', 'cyber_neon_glasses', 'sunglasses_aviator'],
      decos: ['cyber_hud', 'blush_cute', 'beard_hipster'],
      particles: ['sparkles', 'neon_sparks', 'butterflies'],
      presets3d: ['neon_glasses_3d', 'crystal_orbit_3d', 'royal_crown_3d'],
      topos: ['prism_orbit', 'spiral_helix', 'floating_crown'],
      worlds: ['Planète Disco', 'Club Galactique', 'Scène Synthé', 'Studio Vinyle'],
    },
    plant_fungi: {
      heroes: ['🍄', '🌵', '🪴', '🌻', '🌶️', '🌺', '🌿', '🥕'],
      enemies: ['🐛', '🔥', '🪲', '🪓', '🌪️', '❄️'],
      bonuses: ['💧', '☀️', '🐝', '✨', '🌸', '🌈'],
      weapons: ['🌸', '🌰', '⚡', '🌀'],
      bodyPlans: ['mushroom_sprite', 'tentacle_orb', 'stacked_totem'],
      enemyPlans: ['winged_creature', 'legged_walker', 'curved_fruit'],
      heads: ['flower_crown', 'halo_angel', 'cat_ears', 'neon_halo'],
      eyes: ['star_glasses', 'electric_eyes', 'masquerade_mask'],
      decos: ['blush_cute', 'frost', 'whiskers_cat'],
      particles: ['butterflies', 'sparkles', 'hearts'],
      presets3d: ['halo_wings_3d', 'crystal_orbit_3d', 'holo_fox_ears_3d'],
      topos: ['fungal_halo', 'tentacle_bloom', 'spiral_helix'],
      worlds: ['Serre Psyché', 'Jardin Étrange', 'Forêt Spore', 'Oasis Sauvage'],
    },
    animal_quirky: {
      heroes: ['🦙', '🦆', '🦩', '🦥', '🦫', '🦔', '🦉', '🐝', '🐌', '🐸'],
      enemies: ['🌪️', '🕸️', '⚡', '🌵', '🪨', '💣'],
      bonuses: ['🍀', '🍓', '🪙', '✨', '🌈', '🌻'],
      weapons: ['💨', '🌟', '🌀', '🫧'],
      bodyPlans: ['winged_creature', 'legged_walker', 'serpent_chain'],
      enemyPlans: ['orbital_polyhedron', 'mushroom_sprite', 'wheeled_gadget'],
      heads: ['cat_ears', 'dog_ears', 'flower_crown', 'clown_hat'],
      eyes: ['star_glasses', 'sunglasses_aviator', 'electric_eyes'],
      decos: ['blush_cute', 'whiskers_cat', 'dog_nose'],
      particles: ['feathers', 'butterflies', 'hearts'],
      presets3d: ['holo_fox_ears_3d', 'halo_wings_3d', 'neon_glasses_3d'],
      topos: ['spiral_helix', 'floating_crown', 'tentacle_bloom'],
      worlds: ['Savane Folle', 'Île Farfelue', 'Vallée Décalée', 'Paradis Insolite'],
    },
    cosmic_surreal: {
      heroes: ['👁️', '🌀', '🔮', '🫧', '🌈', '🛸', '🎭', '🪐'],
      enemies: ['🕳️', '⚡', '⏳', '🔺', '🪞', '❄️'],
      bonuses: ['✨', '🔮', '🌈', '🌟', '💎', '🦋'],
      weapons: ['🌀', '🔮', '⚡', '✨'],
      bodyPlans: ['orbital_polyhedron', 'serpent_chain', 'tentacle_orb'],
      enemyPlans: ['stacked_totem', 'mushroom_sprite', 'curved_fruit'],
      heads: ['neon_halo', 'halo_angel', 'crown_frost', 'astronaut_helmet'],
      eyes: ['electric_eyes', 'cyber_neon_glasses', 'masquerade_mask'],
      decos: ['cyber_hud', 'frost', 'scars'],
      particles: ['neon_sparks', 'bubbles', 'sparkles'],
      presets3d: ['crystal_orbit_3d', 'halo_wings_3d', 'cyber_visor_3d'],
      topos: ['surreal_eye', 'spiral_helix', 'prism_orbit'],
      worlds: ['Rêve Quantique', 'Dimension Miroir', 'Éther Surréaliste', 'Paradoxe Zéro'],
    },
    abstract_bizarre: {
      heroes: ['🎭', '🐙', '🍄', '🍌', '🪩', '👁️', '🦙', '🍞', '🔮', '🐸', '🧦', '🫧'],
      enemies: ['🌪️', '⚡', '🔺', '💣', '🕸️', '🪨', '🌵', '🔨'],
      bonuses: ['🌈', '✨', '🔮', '🧀', '🍀', '💎', '⭐'],
      weapons: ['🌀', '✨', '⚡', '💥', '🫧'],
      bodyPlans: ['tentacle_orb', 'curved_fruit', 'mushroom_sprite', 'wheeled_gadget', 'orbital_polyhedron', 'legged_walker', 'stacked_totem', 'serpent_chain'],
      enemyPlans: ['orbital_polyhedron', 'legged_walker', 'mushroom_sprite', 'winged_creature'],
      heads: ['flower_crown', 'neon_halo', 'clown_hat', 'cat_ears', 'chef_toque', 'astronaut_helmet', 'samurai_crest'],
      eyes: ['star_glasses', 'cyber_neon_glasses', 'sunglasses_aviator', 'electric_eyes', 'masquerade_mask'],
      decos: ['blush_cute', 'cyber_hud', 'beard_hipster', 'frost', 'clown_nose'],
      particles: ['bubbles', 'butterflies', 'neon_sparks', 'sparkles', 'feathers', 'hearts'],
      presets3d: ['crystal_orbit_3d', 'neon_glasses_3d', 'holo_fox_ears_3d', 'halo_wings_3d', 'royal_crown_3d', 'cyber_visor_3d'],
      topos: ['surreal_eye', 'tentacle_bloom', 'fungal_halo', 'fruit_arc', 'mech_totem', 'spiral_helix', 'floating_crown', 'prism_orbit'],
      worlds: ['Monde Paradoxe', 'Zone Surréaliste', 'Dimension Décalée', 'Atelier Insolite'],
    },
  };

  const pool = domainPools[family];
  const pick = <T,>(arr: T[], salt: number): T => arr[(hash + salt) % arr.length];

  const heroEmoji = matchedTokens[0]?.[1] || pick(pool.heroes, 1);
  const bonusEmoji = matchedTokens[1]?.[1] || pick(pool.bonuses.filter((x) => x !== heroEmoji), 3) || pool.bonuses[0];
  const enemyEmoji = pick(pool.enemies.filter((x) => x !== heroEmoji && x !== bonusEmoji), 7) || pool.enemies[0];
  const weaponEmoji = pick(pool.weapons, 11);

  const b1 = bonusEmoji;
  const b2 = pick(pool.bonuses.filter((x) => x !== b1), 13) || '✨';
  const b3 = pick(pool.bonuses.filter((x) => x !== b1 && x !== b2), 17) || '💎';

  const e1 = enemyEmoji;
  const e2 = pick(pool.enemies.filter((x) => x !== e1), 19) || '⚡';
  const e3 = pick(pool.enemies.filter((x) => x !== e1 && x !== e2), 23) || '🌪️';

  const bodyPlan3d = pick(pool.bodyPlans, 29);
  const enemyPlan3d = pick(pool.enemyPlans.filter((x) => x !== bodyPlan3d), 31) || pool.enemyPlans[0];

  const mechanics: BizarreConceptSpec['mechanic2d'][] = [
    'vortex_magnet', 'ricochet_arena', 'gravity_flip_dash', 'portal_harvest', 'shockwave_pulse', 'slalom_turbo',
  ];
  const twists3d: BizarreConceptSpec['twist3d'][] = [
    'orbital_vortex', 'bouncing_hazards', 'slalom_gates', 'magnet_boost', 'portal_lanes',
  ];
  const workspaceKinds: BizarreConceptSpec['appWorkspaceKind'][] = [
    'interactive_simulator', 'kanban_workflow', 'matrix_generator', 'tracker_studio',
  ];

  const heroLabel = matchedTokens[0]?.[2] || primaryWord;
  const enemyLabel = matchedTokens[1]?.[2] ? `Piège ${matchedTokens[1][2]}` : `Chaos ${secondaryWord}`;

  return {
    family,
    bodyPlan3d,
    enemyPlan3d,
    heroEmoji,
    enemyEmoji,
    bonusEmoji,
    weaponEmoji,
    collectTriplet: [
      { icon: b1, label: `${primaryWord} Pur`, pts: 40 },
      { icon: b2, label: `Éclat ${secondaryWord}`, pts: 65 },
      { icon: b3, label: `Relique ${primaryWord}`, pts: 100 },
    ],
    hazardTriplet: [
      { icon: e1, label: `Onde ${secondaryWord}` },
      { icon: e2, label: `Piège ${primaryWord}` },
      { icon: e3, label: `Tourbillon` },
    ],
    heroLabel,
    enemyLabel,
    topicKeywords: tokens.length > 0 ? tokens.slice(0, 4) : ['création', 'surréaliste', 'unique'],
    accentHex,
    secondaryHex,
    bgTopHex: pal.top,
    bgBottomHex: pal.bot,
    mechanic2d: pick(mechanics, 37),
    twist3d: pick(twists3d, 41),
    wantsBoss,
    arHeadAccessory: pick(pool.heads, 43),
    arEyeAccessory: pick(pool.eyes, 47),
    arFaceDeco: pick(pool.decos, 53),
    arParticles: pick(pool.particles, 59),
    arThreeDPreset: pick(pool.presets3d, 61),
    threeDNodeTopology: pick(pool.topos, 67),
    appWorkspaceKind: pick(workspaceKinds, 71),
    worldLabel: pick(pool.worlds, 73),
  };
}
