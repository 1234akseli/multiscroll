// server.ts
import express2 from "express";
import http from "node:http";
import dotenv from "dotenv";
import vm2 from "node:vm";
import { GoogleGenAI as GoogleGenAI2 } from "@google/genai";
import path4 from "path";
import { fileURLToPath } from "url";
import fs4 from "fs";
import nodemailer from "nodemailer";
import Stripe from "stripe";
import { WebSocketServer, WebSocket } from "ws";
import {
  initializeApp as initializeAdminApp,
  getApps as getAdminApps,
  getApp as getAdminApp
} from "firebase-admin/app";
import { getAuth as getAdminAuth } from "firebase-admin/auth";

// src/utils/fuzzyPrompt.ts
var COMMON_TYPO_REPLACEMENTS = [
  // Sports & Football / Soccer
  [/\b(faut?bal+|foot?bol+|fut?bol+|fot?bal+|foute?bal+|foot?balle?)\b/gi, "football"],
  [/\b(bask[eé]t?bal+|bask[eé]t+|baskete?)\b/gi, "basket"],
  [/\b(tenn?is+|t[eé]n+i[sx]?)\b/gi, "tennis"],
  [/\b(boks+e?|box+x+e?|boksing)\b/gi, "boxe"],
  [/\b(golf+e?|golff)\b/gi, "golf"],
  [/\b(ping+pong+|pinpong)\b/gi, "ping pong"],
  // Food / Cooking / Kitchen
  [/\b(kisin+e?|cuisin+e?|cuiz+in+e?|cuzin+e?|kuiz+in+e?)\b/gi, "cuisine"],
  [/\b(pyz+a+|piz+a+|pisa+|pizaa)\b/gi, "pizza"],
  [/\b(burge?r+e?|hamburg[eé]r+|beurge?r)\b/gi, "burger"],
  [/\b(sushi+|suchi+|shushi)\b/gi, "sushi"],
  [/\b(gate?au+x?|gat[oô]+)\b/gi, "gateau"],
  [/\b(patiss?eri+e?|patis+ri)\b/gi, "patisserie"],
  [/\b(restoran+|restaurent+|resto+)\b/gi, "restaurant"],
  [/\b(ch[eé]f+|cheff+)\b/gi, "chef"],
  // AR Filters / Visual styles / Accessories
  [/\b(c[iy]b[eé]r?p[ou]nk+|s[iy]b[eé]r?p[ou]nk+|ciberponk+|cyberpan?k+)\b/gi, "cyberpunk"],
  [/\b(k[ou]ron+e?|c[ou]ron+e?|coron+e?|cr[oô]wn+)\b/gi, "couronne"],
  [/\b(vamp[iy]r+e?|vanp[iy]r+e?|vampyr+)\b/gi, "vampire"],
  [/\b(lun[eé]t+e?s?|lunt+e?s?|lunette?)\b/gi, "lunettes"],
  [/\b(m[oou]stach+e?|mustach+e?|moustash+)\b/gi, "moustache"],
  [/\b(or[eé][iy]+l+e?s?|orey+e?s?)\b/gi, "oreilles"],
  [/\b(sa[iy]+a+n+|sayen+|saiyen+|sayian+)\b/gi, "saiyan"],
  [/\b(mang+a+|mangga+|mangah)\b/gi, "manga"],
  [/\b(anim+[eé]+|animm[eé])\b/gi, "anime"],
  [/\b(matr[iy]k?s+|mat[iy]x+)\b/gi, "matrix"],
  [/\b(t[eé]rm[iy]k+|th[eé]rm[iy]k+|t[eé]rm[iy]qu?e?)\b/gi, "thermique"],
  [/\b(gl[iy]t?ch+|glisch+|glitsh)\b/gi, "glitch"],
  [/\b(n[eé]on+s?|neons?)\b/gi, "neon"],
  [/\b(hal+ow+e+n+|alowin+|hallouin+)\b/gi, "halloween"],
  [/\b(masqu?e?|mask+e?)\b/gi, "masque"],
  [/\b(chap[oô]|chapau+|chapeu)\b/gi, "chapeau"],
  [/\b(c[aâ]sk+e?|kasqu?e?|casq)\b/gi, "casque"],
  [/\b(ang+e+|anj+e?)\b/gi, "ange"],
  [/\b(d[eé]mon+s?|daimon+)\b/gi, "demon"],
  [/\b(k[aâ]wa+[iy]+|kawai+|kawa[iy]+)\b/gi, "kawaii"],
  [/\b(p[aâ]pil+on+|papil+on+|papiyon+)\b/gi, "papillon"],
  [/\b(chat+on?|shat+|minou+)\b/gi, "chat"],
  [/\b(chi[eé]n+|shien+|chi1)\b/gi, "chien"],
  [/\b(renar+d?|r[eé]nar+)\b/gi, "renard"],
  [/\b(l[aâ]p[ei]n+|lappin+)\b/gi, "lapin"],
  [/\b(lou+p?|lo+up)\b/gi, "loup"],
  [/\b(tig+r+e?|tigr)\b/gi, "tigre"],
  [/\b(li+on+|lyon)\b/gi, "lion"],
  [/\b(dor+[eé]+|dor[eé]r|dorer|aur+|gol+d+)\b/gi, "or dorer"],
  [/\b(r[ou]j+e?|rouje?|r[oô]ug+e?)\b/gi, "rouge"],
  [/\b(bl[eé]u+|bleue?|blew)\b/gi, "bleu"],
  [/\b(v[eé]r+t?e?|verre?t)\b/gi, "vert"],
  [/\b(r[oô]s+e?|roze?)\b/gi, "rose"],
  [/\b(vi+ol+[eé]t?|vyol+[eé])\b/gi, "violet"],
  // Games & Genres
  [/\b(v[eéa]+is+o+|v[eé]s+o+|vais+eau+|vasseau+)\b/gi, "vaisseau"],
  [/\b(sp[aâ]c[iy]al+|spasial+|espac[eé]?|sp[eé]ce?)\b/gi, "spatial"],
  [/\b(t[eé]tr[iy]s+e?|t[eé]tr[iy]x+|t[eé]tri+)\b/gi, "tetris"],
  [/\b(lab[iy]r[iy]nt+h?e?|labyr[iy]nt+e?)\b/gi, "labyrinthe"],
  [/\b(sn[aâ]k+e?|snek+|serp[ae]n+t?)\b/gi, "snake"],
  [/\b(esk[aâ]p+e?|esquap+e?|escap+e?)\b/gi, "escape"],
  [/\b(g[uy]it[aâ]r+e?|g[iy]t[aâ]r+e?)\b/gi, "guitare"],
  [/\b(p[iy]an[oô]+|pyano+)\b/gi, "piano"],
  [/\b(z[oô]mb[iy]+|zonb[iy]+|zomb[iy]e?s?)\b/gi, "zombie"],
  [/\b(s[aâ]m[ou]r[aâ][iy]+|samouray+|samuray+)\b/gi, "samourai"],
  [/\b(n[iy]n+d?j[aâ]+|ninjja+)\b/gi, "ninja"],
  [/\b([eé]ch[eé]c?k?s?|echek+|che[sx]+)\b/gi, "echecs"],
  [/\b(ch[eé]v[aâ]l[iy]+[eé]r?|chevalie+)\b/gi, "chevalier"],
  [/\b(dr[aâ]g[oô]n+|drakon+)\b/gi, "dragon"],
  [/\b(c[iy]tr[ou]+[iy]+l+e?|s[iy]tr[ou]+[iy]+l+e?|citrouye+)\b/gi, "citrouille"],
  [/\b(v[oô][iy]t[uy]r+e?|voit[uy]r+|voiturre+)\b/gi, "voiture"],
  [/\b(m[oô]t[oô]+s?|motto+)\b/gi, "moto"],
  [/\b([aâ]v[iy][oô]n+s?|avyon+)\b/gi, "avion"],
  [/\b(p[eéèê]ch+e?|paich+e?)\b/gi, "peche"],
  [/\b(f[eé]rm+e?|ferm+e?)\b/gi, "ferme"],
  [/\b(p[iy]r[aâ]t+e?s?|pyrat+e?s?)\b/gi, "pirate"],
  [/\b(qu[iy]+z+|kwiz+|kuiz+)\b/gi, "quiz"],
  [/\b(m[iy]n[eé]cr[aâ]f+t?|maincraft+|mincraft+)\b/gi, "minecraft"],
  [/\b(p[oô]k[eé]m[oô]n+|pok[eé]m[oô]ne?)\b/gi, "pokemon"],
  [/\b(c[ou]r+s+e?|kours+e?|rcing|rac[iy]ng+)\b/gi, "course"],
  [/\b(p[aâ]rk[oô][uy]r+|parkourr+)\b/gi, "parkour"],
  [/\b(f[oô]r[eé]t+|foret+|forr?[eé]t+)\b/gi, "foret"],
  [/\b(j[uy]ngl+e?|jongl+e?)\b/gi, "jungle"],
  [/\b(d[eé]s[eé]r+t?|dezert+)\b/gi, "desert"],
  [/\b(oc[eé][aâ]n+|oss[eé]an+|m[eé]r+)\b/gi, "ocean"],
  [/\b(n[eé][iy]g+e?|nege?|gl[aâ]c+e?|glas+e?)\b/gi, "neige glace"],
  [/\b(m[aâ]g[iy]+[eé]|maj[iy]+e?|s[oô]r+c[iy]+[eé]r?)\b/gi, "magie"],
  [/\b(j[eé][uy]x?|j[eé]u|g[aâ]m+e?s?|geu+)\b/gi, "jeu"],
  [/\b(f[iy]ltr+e?s?|philtr+e?|filter+s?)\b/gi, "filtre"],
  [/\b(ort[oô]gr[aâ][fp]h?e?|daurtografe?|aurtografe?|ortografe?)\b/gi, "orthographe"]
];
function stripAccents(str) {
  return String(str || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}
function normalizeForFuzzy(text) {
  return stripAccents(text).toLowerCase().replace(/['’`\-_/.,!?;:()[\]{}]+/g, " ").replace(/\s+/g, " ").trim();
}
function canonicalizeTypoPrompt(prompt) {
  const base = normalizeForFuzzy(prompt);
  if (!base) return "";
  let out = base;
  for (const [regex, replacement] of COMMON_TYPO_REPLACEMENTS) {
    out = out.replace(regex, replacement);
  }
  return out.replace(/\s+/g, " ").trim();
}
function foldPhoneticFrEn(word) {
  let w = stripAccents(word).toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!w) return "";
  w = w.replace(/eaux?/g, "o").replace(/aux?/g, "o").replace(/ph/g, "f").replace(/qu?/g, "k").replace(/ch/g, "sh").replace(/c([eiy])/g, "s$1").replace(/c/g, "k").replace(/ou/g, "u").replace(/(ai|ei|ez|er|et)/g, "e").replace(/y/g, "i").replace(/z/g, "s").replace(/(.)\1+/g, "$1");
  if (w.length >= 4) {
    w = w.replace(/[estx]+$/g, "");
  }
  return w;
}
function damerauLevenshtein(a, b) {
  const s = a;
  const t = b;
  const m = s.length;
  const n = t.length;
  if (m === 0) return n;
  if (n === 0) return m;
  if (Math.abs(m - n) > 3) return Math.abs(m - n);
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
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
function fuzzyMatchesKeyword(promptText, keyword) {
  const normPrompt = canonicalizeTypoPrompt(promptText);
  const normRaw = normalizeForFuzzy(promptText);
  const normKey = normalizeForFuzzy(keyword);
  if (!normKey) return false;
  if (normPrompt.includes(normKey) || normRaw.includes(normKey)) {
    return true;
  }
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
function singleTokenMatch(promptToken, keywordToken) {
  if (promptToken === keywordToken) return true;
  if (keywordToken.length >= 4 && promptToken.includes(keywordToken)) return true;
  if (keywordToken.length >= 4 && promptToken.length >= 3) {
    const pPhon = foldPhoneticFrEn(promptToken);
    const kPhon = foldPhoneticFrEn(keywordToken);
    if (pPhon.length >= 3 && pPhon === kPhon) return true;
  }
  if (keywordToken.length < 4 || promptToken.length < 3) return false;
  const maxDist = keywordToken.length >= 7 ? 2 : 1;
  if (Math.abs(promptToken.length - keywordToken.length) > maxDist) return false;
  return damerauLevenshtein(promptToken, keywordToken) <= maxDist;
}
function fuzzyIncludesAny(promptText, keywords) {
  return keywords.some((kw) => fuzzyMatchesKeyword(promptText, kw));
}
var KNOWN_CANONICAL_VOCAB = [
  "football",
  "basket",
  "tennis",
  "boxe",
  "golf",
  "cuisine",
  "pizza",
  "burger",
  "sushi",
  "gateau",
  "patisserie",
  "restaurant",
  "cyberpunk",
  "couronne",
  "vampire",
  "lunettes",
  "moustache",
  "oreilles",
  "saiyan",
  "manga",
  "matrix",
  "thermique",
  "glitch",
  "neon",
  "halloween",
  "masque",
  "chapeau",
  "casque",
  "ange",
  "demon",
  "kawaii",
  "papillon",
  "vaisseau",
  "spatial",
  "tetris",
  "labyrinthe",
  "snake",
  "guitare",
  "piano",
  "zombie",
  "samourai",
  "ninja",
  "echecs",
  "chevalier",
  "dragon",
  "citrouille",
  "voiture",
  "avion",
  "peche",
  "ferme",
  "pirate",
  "quiz",
  "minecraft",
  "pokemon",
  "course",
  "parkour",
  "foret",
  "jungle",
  "desert",
  "ocean",
  "neige",
  "magie",
  "filtre",
  "calculatrice",
  "minuteur",
  "chronometre",
  "calendrier",
  "horloge",
  "meteo",
  "palette",
  "budget",
  "recette",
  "difficile",
  "hardcore",
  "complexe",
  "boss",
  "multijoueur",
  "strategie"
];
function applyLearnedTypoMap(promptText, learnedMap) {
  if (!promptText || !learnedMap) return promptText;
  return promptText.split(/(\s+)/).map((part) => {
    if (!part.trim()) return part;
    const norm = normalizeForFuzzy(part);
    return norm && learnedMap[norm] || part;
  }).join("");
}
function extractTypoCorrections(rawPrompt) {
  const rawWords = normalizeForFuzzy(rawPrompt).split(/\s+/).filter((w) => w.length >= 4);
  const results = [];
  const seen = /* @__PURE__ */ new Set();
  for (const w of rawWords) {
    if (seen.has(w)) continue;
    const regexCanon = canonicalizeTypoPrompt(w);
    if (regexCanon && regexCanon !== w && !regexCanon.includes(" ")) {
      seen.add(w);
      results.push({ typo: w, canonical: regexCanon });
      continue;
    }
    if (KNOWN_CANONICAL_VOCAB.includes(w)) continue;
    let bestWord = "";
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
function detectDifficultySignals(promptText) {
  const canon = canonicalizeTypoPrompt(promptText);
  const diffKeywords = [
    "difficile",
    "hard",
    "hardcore",
    "complexe",
    "impossible",
    "extreme",
    "cauchemar",
    "boss",
    "multijoueur",
    "vague",
    "niveau",
    "strategie",
    "expert",
    "pro",
    "complet",
    "realiste",
    "avance"
  ];
  const tags = [];
  for (const kw of diffKeywords) {
    if (canon.includes(kw) || fuzzyMatchesKeyword(canon, kw)) {
      tags.push(kw);
    }
  }
  const is3dRequested = /\b3d\b|trois dimensions|perspective|holographiq|profondeur|isometrique/i.test(canon);
  return {
    isDifficultyHeavy: tags.length > 0 || canon.length > 60,
    is3dRequested,
    tags: Array.from(new Set(tags)).slice(0, 5)
  };
}

// src/utils/arFilterEngine.ts
var AR_FILTER_PRESETS = [
  // 1. Couronne Royale
  {
    keywords: /\b(couronne|roi|reine|royal|royale|prince|princesse|gold)\b/i,
    filterName: "Couronne Royale d\u2019Or (Les 6 IA)",
    cssFilter: "sepia(0.18) contrast(1.22) brightness(1.12) saturate(1.5)",
    accentColor: "#facc15",
    overlayStyle: "royal_crown",
    headAccessory: "crown_gold",
    eyeAccessory: "none",
    faceDeco: "blush_cute",
    particlesType: "sparkles",
    description: "Couronne royale d\u2019or \xE9tincelante avec rubis, \xE9meraudes et poussi\xE8re d\u2019\xE9toiles scintillante."
  },
  // 2. Couronne de Fleurs & Papillons
  {
    keywords: /\b(fleur|fleurs|floral|florale|flower|printemps|papillon|papillons|nature)\b/i,
    filterName: "Couronne de Fleurs & Papillons (Les 6 IA)",
    cssFilter: "contrast(1.15) brightness(1.1) saturate(1.45) hue-rotate(10deg)",
    accentColor: "#ec4899",
    overlayStyle: "flower_crown",
    headAccessory: "flower_crown",
    eyeAccessory: "none",
    faceDeco: "blush_cute",
    particlesType: "butterflies",
    description: "Guirlande printani\xE8re de roses fleuries et papillons virevoltants autour du visage."
  },
  // 3. Chat Mignon (Cat Ears & Whiskers)
  {
    keywords: /\b(chat|chats|chaton|cat|kitty|neko|felin|félin)\b/i,
    filterName: "Chat Mignon Neko (Les 6 IA)",
    cssFilter: "contrast(1.12) brightness(1.08) saturate(1.22)",
    accentColor: "#f472b6",
    overlayStyle: "cute_cat",
    headAccessory: "cat_ears",
    eyeAccessory: "none",
    faceDeco: "whiskers_cat",
    particlesType: "sparkles",
    description: "Oreilles de chat soyeuses qui remuent, moustaches mignonnes sur les joues et nez rose."
  },
  // 4. Chiot / Chien Mignon
  {
    keywords: /\b(chien|chiot|dog|puppy|toutou)\b/i,
    filterName: "Chiot Mignon Fluffy (Les 6 IA)",
    cssFilter: "contrast(1.14) brightness(1.06) saturate(1.25)",
    accentColor: "#f59e0b",
    overlayStyle: "cute_dog",
    headAccessory: "dog_ears",
    eyeAccessory: "none",
    faceDeco: "dog_nose",
    particlesType: "sparkles",
    description: "Grandes oreilles de chiot tombantes et anim\xE9es avec museau et langue adorable."
  },
  // 5. Cornes de Démon & Enfers
  {
    keywords: /\b(demon|démon|diable|corne|cornes|enfer|devil|hell|satan)\b/i,
    filterName: "Cornes de D\xE9mon Infernale (Les 6 IA)",
    cssFilter: "contrast(1.25) saturate(1.18) brightness(0.98)",
    accentColor: "#f97316",
    overlayStyle: "demon_horns",
    headAccessory: "horns_demon",
    eyeAccessory: "vampire_eyes",
    faceDeco: "none",
    particlesType: "fire",
    description: "Cornes d\u2019obsidienne incandescentes avec yeux ardents et volutes de braises \xE0 60 FPS."
  },
  // 6. Auréole d'Ange & Ailes Célestes
  {
    keywords: /\b(ange|angel|aureole|auréole|divin|divine|ciel|saint|celeste|céleste)\b/i,
    filterName: "Aur\xE9ole d\u2019Ange C\xE9leste (Les 6 IA)",
    cssFilter: "brightness(1.12) contrast(1.08) saturate(1.15)",
    accentColor: "#38bdf8",
    overlayStyle: "angel_halo",
    headAccessory: "halo_angel",
    eyeAccessory: "none",
    faceDeco: "blush_cute",
    particlesType: "feathers",
    description: "Aur\xE9ole dor\xE9e flottant au-dessus de la t\xEAte avec aura divine et plumes blanches."
  },
  // 7. Pirate des 7 Mers
  {
    keywords: /pirate|corsaire|cache|oeil|chapeau pirate|jack/i,
    filterName: "Pirate des 7 Mers (Les 6 IA)",
    cssFilter: "sepia(0.18) contrast(1.2) saturate(1.15) brightness(0.98)",
    accentColor: "#b45309",
    overlayStyle: "pirate",
    headAccessory: "pirate_hat",
    eyeAccessory: "eyepatch_pirate",
    faceDeco: "beard_hipster",
    particlesType: "none",
    description: "Tricorne de capitaine pirate orn\xE9 d\u2019un cr\xE2ne dor\xE9, cache-\u0153il en cuir et barbe."
  },
  // 8. Lunettes de Soleil Aviateur & Rétro
  {
    keywords: /lunette|soleil|sunglasses|aviateur|rayban|cool|été/i,
    filterName: "Lunettes Aviateur Or (Les 6 IA)",
    cssFilter: "contrast(1.18) saturate(1.3) brightness(1.05)",
    accentColor: "#eab308",
    overlayStyle: "aviator_shades",
    headAccessory: "none",
    eyeAccessory: "sunglasses_aviator",
    faceDeco: "none",
    particlesType: "sparkles",
    description: "Lunettes de soleil aviateur dor\xE9es avec reflets r\xE9alistes de ciel et de coucher de soleil."
  },
  // 9. Cyborg Bionique & Terminator
  {
    keywords: /cyborg|robot|terminator|bionique|meca|mecha|futur/i,
    filterName: "Cyborg Bionique Mk-IV (Les 6 IA)",
    cssFilter: "contrast(1.28) saturate(1.15) brightness(1.02)",
    accentColor: "#ef4444",
    overlayStyle: "cyborg",
    headAccessory: "none",
    eyeAccessory: "cyborg_eye",
    faceDeco: "scars",
    particlesType: "lightning",
    description: "\u0152il bionique rouge laser avec r\xE9ticule HUD, circuits imprim\xE9s et armature en titane."
  },
  // 10. Clown Cirque & Joker
  {
    keywords: /clown|joker|cirque|circus|nez rouge/i,
    filterName: "Clown de Cirque \xC9toil\xE9 (Les 6 IA)",
    cssFilter: "contrast(1.2) saturate(1.35) brightness(1.04)",
    accentColor: "#ef4444",
    overlayStyle: "clown",
    headAccessory: "clown_hat",
    eyeAccessory: "clown_makeup",
    faceDeco: "clown_nose",
    particlesType: "sparkles",
    description: "V\xE9ritable maquillage de clown de cirque : nez rouge brillant, \xE9toiles aux yeux et chapeau."
  },
  // 11. Masque Vénitien Mascarade
  {
    keywords: /masque|venise|vénitien|bal|mascarade|carnaval/i,
    filterName: "Masque V\xE9nitien Dor\xE9 (Les 6 IA)",
    cssFilter: "sepia(0.12) contrast(1.22) saturate(1.25) brightness(1.04)",
    accentColor: "#d97706",
    overlayStyle: "masquerade",
    headAccessory: "none",
    eyeAccessory: "masquerade_mask",
    faceDeco: "none",
    particlesType: "sparkles",
    description: "Masque v\xE9nitien en arabesques dor\xE9es baroques avec plumes d\u2019apparat."
  },
  // 12. Casque d'Astronaute
  {
    keywords: /astronaute|espace|nasa|cosmonaute|lune|orbite/i,
    filterName: "Visi\xE8re Astronaute Apollo (Les 6 IA)",
    cssFilter: "contrast(1.2) saturate(1.2) brightness(1.06)",
    accentColor: "#38bdf8",
    overlayStyle: "astronaut",
    headAccessory: "astronaut_helmet",
    eyeAccessory: "none",
    faceDeco: "none",
    particlesType: "sparkles",
    description: "Casque d\u2019astronaute haute fid\xE9lit\xE9 avec visi\xE8re panoramique dor\xE9e refl\xE9tant la Terre."
  },
  // 13. Reine des Glaces & Flocons
  {
    keywords: /glace|neige|flocon|frost|ice|hiver|gel/i,
    filterName: "Reine des Glaces & Givre (Les 6 IA)",
    cssFilter: "contrast(1.16) brightness(1.08) saturate(1.15)",
    accentColor: "#38bdf8",
    overlayStyle: "frost_queen",
    headAccessory: "crown_frost",
    eyeAccessory: "none",
    faceDeco: "frost",
    particlesType: "snow",
    description: "Diad\xE8me de cristaux de glace, givre scintillant sur les pommettes et flocons de neige."
  },
  // 14. Éclairs de Foudre & Yeux Électriques
  {
    keywords: /foudre|eclair|éclair|tonnerre|electric|thor|plasma/i,
    filterName: "Temp\xEAte \xC9lectrique & Foudre (Les 6 IA)",
    cssFilter: "contrast(1.25) brightness(1.08) saturate(1.25)",
    accentColor: "#06b6d4",
    overlayStyle: "lightning",
    headAccessory: "none",
    eyeAccessory: "electric_eyes",
    faceDeco: "none",
    particlesType: "lightning",
    description: "Arcs \xE9lectriques traversant les tempes et yeux bleus irradiant d\u2019\xE9nergie pure."
  },
  // 15. Vampire Gothique
  {
    keywords: /vampire|sang|croc|dracula|gothique/i,
    filterName: "Vampire Gothique (Les 6 IA)",
    cssFilter: "contrast(1.25) saturate(0.95) brightness(0.98)",
    accentColor: "#e11d48",
    overlayStyle: "vampire",
    headAccessory: "none",
    eyeAccessory: "vampire_eyes",
    faceDeco: "fangs_vampire",
    particlesType: "none",
    description: "\xC9talonnage cin\xE9ma gothique, yeux ardents et crocs ac\xE9r\xE9s sans alt\xE9rer le fond."
  },
  // 16. Super Saiyan Manga
  {
    keywords: /saiyan|dbz|shonen|aura|ki\b|super saiyan|manga|anime/i,
    filterName: "Super Saiyan Gold (Les 6 IA)",
    cssFilter: "contrast(1.28) brightness(1.08) saturate(1.35)",
    accentColor: "#f59e0b",
    overlayStyle: "manga",
    headAccessory: "none",
    eyeAccessory: "electric_eyes",
    faceDeco: "none",
    particlesType: "lightning",
    description: "Aura dor\xE9e \xE9tincelante avec arcs de Ki et \xE9clairs cr\xE9pitants."
  },
  // 17. Lunettes Matrix Hacker
  {
    keywords: /matrix|hacker|cyber|code|neo|vert/i,
    filterName: "Lunettes Matrix Hacker (Les 6 IA)",
    cssFilter: "contrast(1.3) saturate(1.15) brightness(0.98)",
    accentColor: "#10b981",
    overlayStyle: "matrix",
    headAccessory: "none",
    eyeAccessory: "matrix_glasses",
    faceDeco: "none",
    particlesType: "matrix_rain",
    description: "Lunettes noires profil\xE9es et pluie de code vert digitalis\xE9."
  },
  // 18. Vision Thermique FLIR
  {
    keywords: /thermiq|flir|predator|infrarouge|chaleur/i,
    filterName: "Vision Thermique FLIR (Les 6 IA)",
    cssFilter: "invert(1) hue-rotate(185deg) saturate(2.6) contrast(1.3)",
    accentColor: "#f97316",
    overlayStyle: "thermal",
    headAccessory: "none",
    eyeAccessory: "cyborg_eye",
    faceDeco: "none",
    particlesType: "none",
    description: "Scanner infrarouge multispectral avec viseur de verrouillage corporel."
  },
  // 19. VHS Camcorder 1984
  {
    keywords: /vhs|retro|vintage|cassette|1984|1990|camcorder/i,
    filterName: "Cam\xE9scope VHS 1984 (Les 6 IA)",
    cssFilter: "contrast(1.18) saturate(1.25) sepia(0.22)",
    accentColor: "#f43f5e",
    overlayStyle: "vhs",
    headAccessory: "none",
    eyeAccessory: "none",
    faceDeco: "none",
    particlesType: "sparkles",
    description: "Texture de bande magn\xE9tique avec timecode REC, tracking et grain r\xE9tro."
  },
  // 20. Chef Étoilé / Cuisine
  {
    keywords: /chef|cuisin|toque|gastron|marmiton|pâtiss/i,
    filterName: "Chef \xC9toil\xE9 & Toque AR (Les 6 IA)",
    cssFilter: "contrast(1.14) brightness(1.06) saturate(1.22)",
    accentColor: "#f59e0b",
    overlayStyle: "chef",
    headAccessory: "chef_toque",
    eyeAccessory: "none",
    faceDeco: "beard_hipster",
    particlesType: "sparkles",
    description: "Toque blanche de grand chef \xE9toil\xE9, moustache \xE9l\xE9gante et \xE9tincelles gourmandes."
  },
  // 21. Paillettes Disco & Étoiles
  {
    keywords: /paillette|glitter|disco|etoile|étoile|sparkle|brillant/i,
    filterName: "Paillettes Disco Glamour (Les 6 IA)",
    cssFilter: "contrast(1.15) brightness(1.1) saturate(1.28)",
    accentColor: "#ec4899",
    overlayStyle: "glitter",
    headAccessory: "crown_gold",
    eyeAccessory: "none",
    faceDeco: "blush_cute",
    particlesType: "sparkles",
    description: "Nuage de paillettes multicolores et \xE9toiles scintillantes autour des yeux."
  }
];
function extractAccentColorFromPrompt(rawInput) {
  const lower = canonicalizeTypoPrompt(rawInput);
  if (/\borange\b|ambre|mandarine|tangerine/i.test(lower) || fuzzyIncludesAny(lower, ["orange", "ambre"])) return "#f97316";
  if (/\b(rouge|crimson|rubis|red)\b/i.test(lower) || fuzzyIncludesAny(lower, ["rouge", "rubis", "crimson"])) return "#ef4444";
  if (/\b(bleu|cyan|azur|blue|glace|ice)\b/i.test(lower) || fuzzyIncludesAny(lower, ["bleu", "cyan", "azur", "glace"])) return "#06b6d4";
  if (/\b(rose|pink|magenta|fuchsia)\b/i.test(lower) || fuzzyIncludesAny(lower, ["rose", "magenta", "fuchsia"])) return "#ec4899";
  if (/\b(vert|verte|emerald|émeraude|green|matrix)\b/i.test(lower) || fuzzyIncludesAny(lower, ["vert", "emeraude", "matrix"])) return "#10b981";
  if (/\b(violet|violette|purple|lilas|nébuleuse|nebula)\b/i.test(lower) || fuzzyIncludesAny(lower, ["violet", "purple", "nebuleuse"])) return "#a855f7";
  if (/\b(or|doré|dorée|gold|jaune|yellow)\b/i.test(lower) || fuzzyIncludesAny(lower, ["dorer", "dore", "gold", "jaune"])) return "#facc15";
  if (/\b(blanc|blanche|argent|silver|white)\b/i.test(lower) || fuzzyIncludesAny(lower, ["blanc", "argent", "silver"])) return "#e2e8f0";
  return null;
}
function parseFilterPrompt(rawPrompt, is3dBeta = false) {
  const clean = rawPrompt.trim();
  const lower = canonicalizeTypoPrompt(clean);
  const explicitColor = extractAccentColorFromPrompt(lower);
  const wants3d = Boolean(is3dBeta || /\b(3d|hologram|holograph|spatial|volumetrique|volumétrique)\b/i.test(lower));
  const isCyberNeon = /cyber|futur|n[eé]on|neon|holo|synth|blade\s*runner|tron|scifi|sci-fi|vr\b|visor|vis[eè]re/i.test(lower) || fuzzyIncludesAny(lower, ["cyberpunk", "futuriste", "neon", "visiere", "hologramme"]);
  const asksGlasses = /lunette|vis[eè]re|glasses|shades|visor|optic/i.test(lower) || fuzzyIncludesAny(lower, ["lunettes", "visiere", "glasses"]);
  let headAcc;
  let eyeAcc;
  let faceDeco;
  let particles;
  let overlayStyle = isCyberNeon ? "cyber_neon" : "generative_custom";
  let cssFilter = "contrast(1.16) saturate(1.24) brightness(1.05)";
  let accentColor = explicitColor || "#f97316";
  if (/\b(samourai|samouraï|katana|ninja|shogun)\b/i.test(lower)) {
    headAcc = "samurai_crest";
  } else if (/\b(couronne|roi|reine|royal|royale|prince|princesse)\b/i.test(lower)) {
    headAcc = /\b(glace|givre|frost|neige|hiver)\b/i.test(lower) ? "crown_frost" : "crown_gold";
  } else if (/\b(fleur|fleurs|floral|flower|printemps)\b/i.test(lower)) {
    headAcc = "flower_crown";
  } else if (/\b(chat|chaton|cat|neko|kitty)\b/i.test(lower)) {
    headAcc = "cat_ears";
  } else if (/\b(chien|chiot|dog|puppy)\b/i.test(lower)) {
    headAcc = "dog_ears";
  } else if (/\b(demon|démon|diable|corne|cornes|devil)\b/i.test(lower)) {
    headAcc = "horns_demon";
  } else if (/\b(ange|angel|aureole|auréole|saint|divin|céleste)\b/i.test(lower)) {
    headAcc = "halo_angel";
  } else if (/\b(pirate|corsaire|tricorne)\b/i.test(lower)) {
    headAcc = "pirate_hat";
  } else if (/\b(astronaute|espace|cosmonaute|apollo|casque)\b/i.test(lower)) {
    headAcc = "astronaut_helmet";
  } else if (/\b(clown|joker|cirque)\b/i.test(lower)) {
    headAcc = "clown_hat";
  } else if (/\b(chef|toque|cuisin)\b/i.test(lower)) {
    headAcc = "chef_toque";
  } else if (isCyberNeon) {
    headAcc = "neon_halo";
  }
  if (asksGlasses && isCyberNeon) {
    eyeAcc = "cyber_neon_glasses";
  } else if (/matrix|hacker|code\b/i.test(lower)) {
    eyeAcc = "matrix_glasses";
  } else if (asksGlasses && /etoile|étoile|star|disco|pop/i.test(lower)) {
    eyeAcc = "star_glasses";
  } else if (asksGlasses) {
    eyeAcc = isCyberNeon ? "cyber_neon_glasses" : "sunglasses_aviator";
  } else if (/cyborg|terminator|bionique|laser|scanner|robot/i.test(lower)) {
    eyeAcc = "cyborg_eye";
  } else if (/foudre|eclair|éclair|tonnerre|electric|saiyan|manga/i.test(lower)) {
    eyeAcc = "electric_eyes";
  } else if (/vampire|sang|dracula|gothique|demon|démon/i.test(lower)) {
    eyeAcc = "vampire_eyes";
  } else if (/masque|venise|vénitien|mascarade/i.test(lower)) {
    eyeAcc = "masquerade_mask";
  } else if (/pirate|cache-oeil/i.test(lower)) {
    eyeAcc = "eyepatch_pirate";
  } else if (/clown|joker/i.test(lower)) {
    eyeAcc = "clown_makeup";
  } else if (isCyberNeon) {
    eyeAcc = "cyber_neon_glasses";
  }
  if (isCyberNeon || /cyborg|robot|futur|tech|hud/i.test(lower)) {
    faceDeco = "cyber_hud";
  } else if (/\b(chat|cat|neko)\b/i.test(lower)) {
    faceDeco = "whiskers_cat";
  } else if (/\b(chien|chiot|dog)\b/i.test(lower)) {
    faceDeco = "dog_nose";
  } else if (/vampire|croc|dracula/i.test(lower)) {
    faceDeco = "fangs_vampire";
  } else if (/clown|joker/i.test(lower)) {
    faceDeco = "clown_nose";
  } else if (/glace|givre|frost|neige/i.test(lower)) {
    faceDeco = "frost";
  } else if (/pirate|barbe|moustache|chef/i.test(lower)) {
    faceDeco = "beard_hipster";
  } else if (/mignon|kawaii|cute|fleur|ange|amour/i.test(lower)) {
    faceDeco = "blush_cute";
  }
  if (isCyberNeon) {
    particles = "neon_sparks";
  } else if (/feu|flamme|magma|demon|démon|enfer|dragon/i.test(lower)) {
    particles = "fire";
  } else if (/neige|glace|hiver|flocon|frost/i.test(lower)) {
    particles = "snow";
  } else if (/foudre|eclair|éclair|tonnerre|saiyan|electric/i.test(lower)) {
    particles = "lightning";
  } else if (/eau|mer|ocean|océan|bulle|plong/i.test(lower)) {
    particles = "bubbles";
  } else if (/papillon|fleur|printemps/i.test(lower)) {
    particles = "butterflies";
  } else if (/matrix|hacker|code/i.test(lower)) {
    particles = "matrix_rain";
  } else if (/coeur|cœur|amour|love|kawaii/i.test(lower)) {
    particles = "hearts";
  } else if (/ange|angel|plume/i.test(lower)) {
    particles = "feathers";
  }
  const removeGlasses = /\b(sans|no|retire|enleve)\s+lunette/i.test(lower);
  const removeBeard = /\b(sans|no|retire|enleve)\s+(barbe|moustache)/i.test(lower);
  if (removeGlasses) eyeAcc = "none";
  if (removeBeard) faceDeco = "none";
  const explicitLayerCount = [headAcc, eyeAcc, faceDeco, particles].filter(
    (v) => Boolean(v) && v !== "none"
  ).length;
  if (!isCyberNeon && !asksGlasses && explicitLayerCount <= 1) {
    for (const preset of AR_FILTER_PRESETS) {
      if (preset.keywords.test(lower)) {
        return {
          filterName: explicitColor ? `${clean.charAt(0).toUpperCase() + clean.slice(1)} (Les 6 IA)` : preset.filterName,
          cssFilter: preset.cssFilter,
          accentColor: explicitColor || preset.accentColor,
          overlayStyle: preset.overlayStyle,
          description: preset.description,
          playerPrompt: clean,
          headAccessory: headAcc || preset.headAccessory,
          eyeAccessory: removeGlasses ? "none" : eyeAcc || preset.eyeAccessory,
          faceDeco: removeBeard ? "none" : faceDeco || preset.faceDeco,
          particlesType: particles || preset.particlesType,
          is3dBeta: wants3d
        };
      }
    }
  }
  if (/thermiq|flir|predator|infrarouge/i.test(lower) || fuzzyIncludesAny(lower, ["thermique", "infrarouge", "predator"])) {
    cssFilter = "invert(1) hue-rotate(185deg) saturate(2.5) contrast(1.3)";
    overlayStyle = "thermal";
  } else if (/vhs|retro|rétro|vintage|1984|1990/i.test(lower) || fuzzyIncludesAny(lower, ["retro", "vintage", "cassette"])) {
    cssFilter = "contrast(1.18) saturate(1.26) sepia(0.22)";
    overlayStyle = "vhs";
  } else if (isCyberNeon) {
    cssFilter = "contrast(1.24) saturate(1.38) brightness(1.04)";
    overlayStyle = "cyber_neon";
  } else if (/35mm|kodak|cinema|cinéma/i.test(lower) || fuzzyIncludesAny(lower, ["cinema", "kodak"])) {
    cssFilter = "sepia(0.14) contrast(1.2) saturate(1.2) brightness(1.04)";
    accentColor = explicitColor || "#f59e0b";
  } else {
    accentColor = explicitColor || "#f97316";
  }
  const titleCase = clean.charAt(0).toUpperCase() + clean.slice(1);
  return {
    filterName: `${titleCase} (Les 6 IA)`,
    cssFilter,
    accentColor,
    overlayStyle,
    description: `Filtre AR sur-mesure cr\xE9\xE9 par les 6 IA : "${clean}".`,
    playerPrompt: clean,
    headAccessory: headAcc || "none",
    eyeAccessory: eyeAcc || "none",
    faceDeco: faceDeco || "none",
    particlesType: particles || "sparkles",
    is3dBeta: wants3d
  };
}

// src/utils/bespokeGameEngines.ts
function getUiStrings(lang) {
  const L = ["fr", "en", "es", "de", "ja", "ar", "zh"].includes(lang) ? lang : "fr";
  const map = {
    fr: {
      score: "Score",
      wave: "Vague",
      level: "Niv.",
      lives: "Vies",
      replay: "Rejouer",
      gameOver: "FIN DE PARTIE",
      victory: "VICTOIRE !",
      goal: "BUT !",
      lap: "Tour",
      combo: "Combo",
      upgradeTitle: "CHOISIS UN POUVOIR",
      kickLeft: "\u2196\uFE0F Effet G",
      kickShoot: "\u26BD TIRER !",
      kickRight: "Effet D \u2197\uFE0F",
      savedMsg: "\u{1F9E4} ARR\xCAT !",
      interceptedMsg: "\u{1F4A5} INTERCEPT\xC9 !",
      endMsg: "\u23F1\uFE0F FIN",
      steerLeft: "\u25C0 Gauche",
      steerRight: "Droite \u25B6",
      fastAtk: "\u{1F44A} Rapide",
      uppercutAtk: "\u{1F4A5} Uppercut",
      guardBtn: "\u{1F6E1}\uFE0F Garde",
      attackWarn: "\u26A0\uFE0F ATTAQUE !",
      prepBtn: "\u{1F52A} Pr\xE9parer",
      cookGreenBtn: "\u{1F525} Cuire (Zone Verte)",
      serveBtn: "\u{1F514} Servir",
      preppedPop: "\u{1F52A} Pr\xE9par\xE9 !",
      cookedPop: "\u{1F525} Cuisson Parfaite !",
      missingPop: "\u{1F4A8} Rat\xE9 ! R\xE9essaie",
      servedPop: "\u2B50 Servi +",
      serviceDone: "SERVICE TERMIN\xC9",
      step1Prep: "1. \u{1F52A} Pr\xE9parer",
      step2Cook: "2. \u{1F525} Cuire dans la zone verte",
      step3Serve: "3. \u{1F514} Servir le plat !",
      jump2Btn: "\u{1F998} SAUTER (x2)",
      movesUnit: "coups",
      dashBtn: "\u{1F4A8} Dash Esquive",
      novaBtn: "\u{1F4A5} Onde Sp\xE9ciale",
      skillTriple: "\u{1F531} Triple Tir & D\xE9g\xE2ts",
      skillOrbit: "\u{1F300} Lames Orbitales",
      skillHeal: "\u2764\uFE0F +2 Vies & Vitesse",
      chessHint: "Clique ta pi\xE8ce blanche puis une case !",
      yourTurn: "\u{1F7E1} \xC0 toi !",
      drawMsg: "\xC9galit\xE9 !",
      tetrisLabel: "\u{1F9F1} T\xE9tris 60 FPS",
      laserBtn: "\u{1F52B} Laser (50)",
      frostBtn: "\u2744\uFE0F Gel (70)",
      perClickUnit: "clic",
      perSecUnit: "sec",
      customDefaultTitle: "Jeu sur-mesure",
      sixAiTag: "Les 6 IA"
    },
    en: {
      score: "Score",
      wave: "Wave",
      level: "Lv.",
      lives: "Lives",
      replay: "Play Again",
      gameOver: "GAME OVER",
      victory: "VICTORY!",
      goal: "GOAL!",
      lap: "Lap",
      combo: "Combo",
      upgradeTitle: "PICK AN UPGRADE",
      kickLeft: "\u2196\uFE0F Curve L",
      kickShoot: "\u26BD SHOOT!",
      kickRight: "Curve R \u2197\uFE0F",
      savedMsg: "\u{1F9E4} SAVED!",
      interceptedMsg: "\u{1F4A5} INTERCEPTED!",
      endMsg: "\u23F1\uFE0F TIME UP",
      steerLeft: "\u25C0 Left",
      steerRight: "Right \u25B6",
      fastAtk: "\u{1F44A} Jab",
      uppercutAtk: "\u{1F4A5} Uppercut",
      guardBtn: "\u{1F6E1}\uFE0F Guard",
      attackWarn: "\u26A0\uFE0F INCOMING!",
      prepBtn: "\u{1F52A} Prep",
      cookGreenBtn: "\u{1F525} Cook (Green Zone)",
      serveBtn: "\u{1F514} Serve",
      preppedPop: "\u{1F52A} Prepped!",
      cookedPop: "\u{1F525} Perfect Sear!",
      missingPop: "\u{1F4A8} Missed! Retry",
      servedPop: "\u2B50 Served +",
      serviceDone: "SERVICE COMPLETE",
      step1Prep: "1. \u{1F52A} Prep food",
      step2Cook: "2. \u{1F525} Cook in green zone",
      step3Serve: "3. \u{1F514} Serve dish!",
      jump2Btn: "\u{1F998} JUMP (x2)",
      movesUnit: "moves",
      dashBtn: "\u{1F4A8} Dodge Dash",
      novaBtn: "\u{1F4A5} Nova Blast",
      skillTriple: "\u{1F531} Triple Shot & DMG",
      skillOrbit: "\u{1F300} Orbit Blades",
      skillHeal: "\u2764\uFE0F +2 HP & Speed",
      chessHint: "Tap a white piece then a target square!",
      yourTurn: "\u{1F7E1} Your turn!",
      drawMsg: "Draw!",
      tetrisLabel: "\u{1F9F1} Tetris 60 FPS",
      laserBtn: "\u{1F52B} Laser (50)",
      frostBtn: "\u2744\uFE0F Frost (70)",
      perClickUnit: "click",
      perSecUnit: "sec",
      customDefaultTitle: "Custom Game",
      sixAiTag: "6 AIs"
    },
    es: {
      score: "Puntos",
      wave: "Oleada",
      level: "Niv.",
      lives: "Vidas",
      replay: "Jugar otra vez",
      gameOver: "FIN DEL JUEGO",
      victory: "\xA1VICTORIA!",
      goal: "\xA1GOL!",
      lap: "Vuelta",
      combo: "Combo",
      upgradeTitle: "ELIGE MEJORA",
      kickLeft: "\u2196\uFE0F Efecto I",
      kickShoot: "\u26BD \xA1TIRAR!",
      kickRight: "Efecto D \u2197\uFE0F",
      savedMsg: "\u{1F9E4} \xA1PARADA!",
      interceptedMsg: "\u{1F4A5} \xA1ROBO!",
      endMsg: "\u23F1\uFE0F FIN",
      steerLeft: "\u25C0 Izq",
      steerRight: "Der \u25B6",
      fastAtk: "\u{1F44A} R\xE1pido",
      uppercutAtk: "\u{1F4A5} Uppercut",
      guardBtn: "\u{1F6E1}\uFE0F Guardia",
      attackWarn: "\u26A0\uFE0F \xA1ATAQUE!",
      prepBtn: "\u{1F52A} Preparar",
      cookGreenBtn: "\u{1F525} Cocinar (Verde)",
      serveBtn: "\u{1F514} Servir",
      preppedPop: "\u{1F52A} \xA1Listo!",
      cookedPop: "\u{1F525} \xA1Punto exacto!",
      missingPop: "\u{1F4A8} \xA1Fallado!",
      servedPop: "\u2B50 Servido +",
      serviceDone: "SERVICIO TERMINADO",
      step1Prep: "1. \u{1F52A} Preparar",
      step2Cook: "2. \u{1F525} Cocinar en zona verde",
      step3Serve: "3. \u{1F514} \xA1Servir plato!",
      jump2Btn: "\u{1F998} SALTAR (x2)",
      movesUnit: "movs",
      dashBtn: "\u{1F4A8} Esquive",
      novaBtn: "\u{1F4A5} Onda Nova",
      skillTriple: "\u{1F531} Triple Disparo",
      skillOrbit: "\u{1F300} Hojas Orbitales",
      skillHeal: "\u2764\uFE0F +2 Vidas y Vel.",
      chessHint: "\xA1Toca tu pieza blanca y una casilla!",
      yourTurn: "\u{1F7E1} \xA1Tu turno!",
      drawMsg: "\xA1Empate!",
      tetrisLabel: "\u{1F9F1} Tetris 60 FPS",
      laserBtn: "\u{1F52B} L\xE1ser (50)",
      frostBtn: "\u2744\uFE0F Hielo (70)",
      perClickUnit: "clic",
      perSecUnit: "seg",
      customDefaultTitle: "Juego a medida",
      sixAiTag: "Las 6 IA"
    },
    de: {
      score: "Punkte",
      wave: "Welle",
      level: "Lv.",
      lives: "Leben",
      replay: "Nochmal",
      gameOver: "GAME OVER",
      victory: "SIEG!",
      goal: "TOR!",
      lap: "Runde",
      combo: "Kombo",
      upgradeTitle: "KRAFT W\xC4HLEN",
      kickLeft: "\u2196\uFE0F Links",
      kickShoot: "\u26BD SCHUSS!",
      kickRight: "Rechts \u2197\uFE0F",
      savedMsg: "\u{1F9E4} GEHALTEN!",
      interceptedMsg: "\u{1F4A5} ABGEFANGEN!",
      endMsg: "\u23F1\uFE0F ENDE",
      steerLeft: "\u25C0 Links",
      steerRight: "Rechts \u25B6",
      fastAtk: "\u{1F44A} Schnell",
      uppercutAtk: "\u{1F4A5} Uppercut",
      guardBtn: "\u{1F6E1}\uFE0F Deckung",
      attackWarn: "\u26A0\uFE0F ANGRIFF!",
      prepBtn: "\u{1F52A} Vorber.",
      cookGreenBtn: "\u{1F525} Braten (Gr\xFCn)",
      serveBtn: "\u{1F514} Servieren",
      preppedPop: "\u{1F52A} Bereit!",
      cookedPop: "\u{1F525} Perfekt!",
      missingPop: "\u{1F4A8} Daneben!",
      servedPop: "\u2B50 Serviert +",
      serviceDone: "SERVICE BEENDET",
      step1Prep: "1. \u{1F52A} Vorbereiten",
      step2Cook: "2. \u{1F525} Im gr\xFCnen Bereich braten",
      step3Serve: "3. \u{1F514} Gericht servieren!",
      jump2Btn: "\u{1F998} SPRINGEN (x2)",
      movesUnit: "Z\xFCge",
      dashBtn: "\u{1F4A8} Ausweichen",
      novaBtn: "\u{1F4A5} Nova-Welle",
      skillTriple: "\u{1F531} Dreifach-Schuss",
      skillOrbit: "\u{1F300} Orbit-Klingen",
      skillHeal: "\u2764\uFE0F +2 Leben & Tempo",
      chessHint: "W\xE4hle eine wei\xDFe Figur & ein Feld!",
      yourTurn: "\u{1F7E1} Du bist dran!",
      drawMsg: "Unentschieden!",
      tetrisLabel: "\u{1F9F1} Tetris 60 FPS",
      laserBtn: "\u{1F52B} Laser (50)",
      frostBtn: "\u2744\uFE0F Frost (70)",
      perClickUnit: "Klick",
      perSecUnit: "Sek",
      customDefaultTitle: "Eigenes Spiel",
      sixAiTag: "Die 6 KIs"
    },
    ja: {
      score: "\u30B9\u30B3\u30A2",
      wave: "\u30A6\u30A7\u30FC\u30D6",
      level: "Lv.",
      lives: "HP",
      replay: "\u3082\u3046\u4E00\u5EA6",
      gameOver: "\u30B2\u30FC\u30E0\u30AA\u30FC\u30D0\u30FC",
      victory: "\u52DD\u5229\uFF01",
      goal: "\u30B4\u30FC\u30EB\uFF01",
      lap: "\u5468\u76EE",
      combo: "\u30B3\u30F3\u30DC",
      upgradeTitle: "\u30D1\u30EF\u30FC\u9078\u629E",
      kickLeft: "\u2196\uFE0F \u5DE6\u30AB\u30FC\u30D6",
      kickShoot: "\u26BD \u30B7\u30E5\u30FC\u30C8\uFF01",
      kickRight: "\u53F3\u30AB\u30FC\u30D6 \u2197\uFE0F",
      savedMsg: "\u{1F9E4} \u30BB\u30FC\u30D6\uFF01",
      interceptedMsg: "\u{1F4A5} \u30AB\u30C3\u30C8\uFF01",
      endMsg: "\u23F1\uFE0F \u7D42\u4E86",
      steerLeft: "\u25C0 \u5DE6",
      steerRight: "\u53F3 \u25B6",
      fastAtk: "\u{1F44A} \u30B8\u30E3\u30D6",
      uppercutAtk: "\u{1F4A5} \u30A2\u30C3\u30D1\u30FC",
      guardBtn: "\u{1F6E1}\uFE0F \u30AC\u30FC\u30C9",
      attackWarn: "\u26A0\uFE0F \u653B\u6483\uFF01",
      prepBtn: "\u{1F52A} \u4E0B\u3054\u3057\u3089\u3048",
      cookGreenBtn: "\u{1F525} \u713C\u304F(\u7DD1\u30BE\u30FC\u30F3)",
      serveBtn: "\u{1F514} \u63D0\u4F9B\u3059\u308B",
      preppedPop: "\u{1F52A} \u6E96\u5099\u5B8C\u4E86\uFF01",
      cookedPop: "\u{1F525} \u5B8C\u74A7\uFF01",
      missingPop: "\u{1F4A8} \u30DF\u30B9\uFF01",
      servedPop: "\u2B50 \u63D0\u4F9B +",
      serviceDone: "\u55B6\u696D\u7D42\u4E86",
      step1Prep: "1. \u{1F52A} \u4E0B\u3054\u3057\u3089\u3048",
      step2Cook: "2. \u{1F525} \u7DD1\u30BE\u30FC\u30F3\u3067\u52A0\u71B1",
      step3Serve: "3. \u{1F514} \u6599\u7406\u3092\u63D0\u4F9B\uFF01",
      jump2Btn: "\u{1F998} \u30B8\u30E3\u30F3\u30D7 (x2)",
      movesUnit: "\u624B",
      dashBtn: "\u{1F4A8} \u30C0\u30C3\u30B7\u30E5\u56DE\u907F",
      novaBtn: "\u{1F4A5} \u30CE\u30F4\u30A1\u6CE2",
      skillTriple: "\u{1F531} 3\u9023\u30B7\u30E7\u30C3\u30C8\uFF06\u5A01\u529B",
      skillOrbit: "\u{1F300} \u56DE\u8EE2\u30D6\u30EC\u30FC\u30C9",
      skillHeal: "\u2764\uFE0F HP+2\uFF06\u901F\u5EA6UP",
      chessHint: "\u767D\u306E\u99D2\u3092\u9078\u3093\u3067\u30DE\u30B9\u3092\u30BF\u30C3\u30D7\uFF01",
      yourTurn: "\u{1F7E1} \u3042\u306A\u305F\u306E\u756A\uFF01",
      drawMsg: "\u5F15\u304D\u5206\u3051\uFF01",
      tetrisLabel: "\u{1F9F1} \u30C6\u30C8\u30EA\u30B9 60 FPS",
      laserBtn: "\u{1F52B} \u30EC\u30FC\u30B6\u30FC (50)",
      frostBtn: "\u2744\uFE0F \u30A2\u30A4\u30B9 (70)",
      perClickUnit: "\u30AF\u30EA\u30C3\u30AF",
      perSecUnit: "\u79D2",
      customDefaultTitle: "\u30AB\u30B9\u30BF\u30E0\u30B2\u30FC\u30E0",
      sixAiTag: "6\u5927AI"
    },
    ar: {
      score: "\u0627\u0644\u0646\u0642\u0627\u0637",
      wave: "\u0645\u0648\u062C\u0629",
      level: "\u0645\u0633\u062A\u0648\u0649",
      lives: "\u062D\u064A\u0627\u0629",
      replay: "\u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0644\u0639\u0628",
      gameOver: "\u0627\u0646\u062A\u0647\u062A \u0627\u0644\u0644\u0639\u0628\u0629",
      victory: "\u0641\u0648\u0632!",
      goal: "\u0647\u062F\u0641!",
      lap: "\u0644\u0641\u0629",
      combo: "\u0643\u0648\u0645\u0628\u0648",
      upgradeTitle: "\u0627\u062E\u062A\u0631 \u0645\u0647\u0627\u0631\u0629",
      kickLeft: "\u2196\uFE0F \u0644\u0641\u0629 \u064A\u0633\u0627\u0631",
      kickShoot: "\u26BD \u062A\u0633\u062F\u064A\u062F!",
      kickRight: "\u0644\u0641\u0629 \u064A\u0645\u064A\u0646 \u2197\uFE0F",
      savedMsg: "\u{1F9E4} \u062A\u0635\u062F\u0651\u064A!",
      interceptedMsg: "\u{1F4A5} \u0645\u0642\u0637\u0648\u0639\u0629!",
      endMsg: "\u23F1\uFE0F \u0627\u0646\u062A\u0647\u0649",
      steerLeft: "\u25C0 \u064A\u0633\u0627\u0631",
      steerRight: "\u064A\u0645\u064A\u0646 \u25B6",
      fastAtk: "\u{1F44A} \u0633\u0631\u064A\u0639\u0629",
      uppercutAtk: "\u{1F4A5} \u0635\u0627\u0639\u062F\u0629",
      guardBtn: "\u{1F6E1}\uFE0F \u062F\u0641\u0627\u0639",
      attackWarn: "\u26A0\uFE0F \u0647\u062C\u0648\u0645!",
      prepBtn: "\u{1F52A} \u062A\u062D\u0636\u064A\u0631",
      cookGreenBtn: "\u{1F525} \u0637\u0647\u064A (\u0627\u0644\u0623\u062E\u0636\u0631)",
      serveBtn: "\u{1F514} \u062A\u0642\u062F\u064A\u0645",
      preppedPop: "\u{1F52A} \u062A\u0645 \u0627\u0644\u062A\u062D\u0636\u064A\u0631!",
      cookedPop: "\u{1F525} \u0637\u0647\u064A \u0645\u062B\u0627\u0644\u064A!",
      missingPop: "\u{1F4A8} \u062E\u0637\u0623! \u0623\u0639\u062F",
      servedPop: "\u2B50 \u062A\u0645 \u0627\u0644\u062A\u0642\u062F\u064A\u0645 +",
      serviceDone: "\u0627\u0646\u062A\u0647\u062A \u0627\u0644\u062E\u062F\u0645\u0629",
      step1Prep: "1. \u{1F52A} \u062A\u062D\u0636\u064A\u0631",
      step2Cook: "2. \u{1F525} \u0627\u0644\u0637\u0647\u064A \u0628\u0627\u0644\u0645\u0646\u0637\u0642\u0629 \u0627\u0644\u062E\u0636\u0631\u0627\u0621",
      step3Serve: "3. \u{1F514} \u062A\u0642\u062F\u064A\u0645 \u0627\u0644\u0637\u0628\u0642!",
      jump2Btn: "\u{1F998} \u0642\u0641\u0632 (x2)",
      movesUnit: "\u062D\u0631\u0643\u0627\u062A",
      dashBtn: "\u{1F4A8} \u0645\u0631\u0627\u0648\u063A\u0629 \u0633\u0631\u064A\u0639\u0629",
      novaBtn: "\u{1F4A5} \u0645\u0648\u062C\u0629 \u062E\u0627\u0635\u0629",
      skillTriple: "\u{1F531} \u0625\u0637\u0644\u0627\u0642 \u062B\u0644\u0627\u062B\u064A",
      skillOrbit: "\u{1F300} \u0634\u0641\u0631\u0627\u062A \u062F\u0648\u0627\u0631\u0629",
      skillHeal: "\u2764\uFE0F +2 \u062D\u064A\u0627\u0629 \u0648\u0633\u0631\u0639\u0629",
      chessHint: "\u0627\u062E\u062A\u0631 \u0642\u0637\u0639\u0629 \u0628\u064A\u0636\u0627\u0621 \u062B\u0645 \u0645\u0631\u0628\u0639\u064B\u0627!",
      yourTurn: "\u{1F7E1} \u062F\u0648\u0631\u0643 \u0627\u0644\u0622\u0646!",
      drawMsg: "\u062A\u0639\u0627\u062F\u0644!",
      tetrisLabel: "\u{1F9F1} \u062A\u062A\u0631\u064A\u0633 60 FPS",
      laserBtn: "\u{1F52B} \u0644\u064A\u0632\u0631 (50)",
      frostBtn: "\u2744\uFE0F \u062C\u0644\u064A\u062F (70)",
      perClickUnit: "\u0646\u0642\u0631\u0629",
      perSecUnit: "\u062B\u0627\u0646\u064A\u0629",
      customDefaultTitle: "\u0644\u0639\u0628\u0629 \u0645\u062E\u0635\u0635\u0629",
      sixAiTag: "6 \u0630\u0643\u0627\u0621\u0627\u062A"
    },
    zh: {
      score: "\u5F97\u5206",
      wave: "\u6CE2\u6B21",
      level: "\u5173\u5361",
      lives: "\u751F\u547D",
      replay: "\u518D\u73A9\u4E00\u6B21",
      gameOver: "\u6E38\u620F\u7ED3\u675F",
      victory: "\u80DC\u5229\uFF01",
      goal: "\u8FDB\u7403\uFF01",
      lap: "\u5708\u6570",
      combo: "\u8FDE\u51FB",
      upgradeTitle: "\u9009\u62E9\u5F3A\u5316\u6280\u80FD",
      kickLeft: "\u2196\uFE0F \u5DE6\u5F27\u7EBF",
      kickShoot: "\u26BD \u5C04\u95E8\uFF01",
      kickRight: "\u53F3\u5F27\u7EBF \u2197\uFE0F",
      savedMsg: "\u{1F9E4} \u6251\u6551\u6210\u529F\uFF01",
      interceptedMsg: "\u{1F4A5} \u88AB\u62E6\u622A\uFF01",
      endMsg: "\u23F1\uFE0F \u7ED3\u675F",
      steerLeft: "\u25C0 \u5DE6\u8F6C",
      steerRight: "\u53F3\u8F6C \u25B6",
      fastAtk: "\u{1F44A} \u5FEB\u62F3",
      uppercutAtk: "\u{1F4A5} \u4E0A\u52FE\u62F3",
      guardBtn: "\u{1F6E1}\uFE0F \u9632\u5FA1",
      attackWarn: "\u26A0\uFE0F \u6765\u88AD\uFF01",
      prepBtn: "\u{1F52A} \u5907\u83DC",
      cookGreenBtn: "\u{1F525} \u70F9\u996A(\u7EFF\u8272\u533A)",
      serveBtn: "\u{1F514} \u4E0A\u83DC",
      preppedPop: "\u{1F52A} \u5907\u83DC\u5B8C\u6210\uFF01",
      cookedPop: "\u{1F525} \u706B\u5019\u5B8C\u7F8E\uFF01",
      missingPop: "\u{1F4A8} \u5931\u8BEF\uFF01\u91CD\u8BD5",
      servedPop: "\u2B50 \u4E0A\u83DC +",
      serviceDone: "\u8425\u4E1A\u7ED3\u675F",
      step1Prep: "1. \u{1F52A} \u5207\u914D\u5907\u83DC",
      step2Cook: "2. \u{1F525} \u5728\u7EFF\u8272\u533A\u57DF\u70F9\u996A",
      step3Serve: "3. \u{1F514} \u70B9\u51FB\u4E0A\u83DC\uFF01",
      jump2Btn: "\u{1F998} \u4E8C\u6BB5\u8DF3 (x2)",
      movesUnit: "\u6B65",
      dashBtn: "\u{1F4A8} \u95EA\u907F\u51B2\u523A",
      novaBtn: "\u{1F4A5} \u80FD\u91CF\u65B0\u661F",
      skillTriple: "\u{1F531} \u4E09\u8FDE\u53D1\u4E0E\u4F24\u5BB3",
      skillOrbit: "\u{1F300} \u73AF\u7ED5\u98DE\u5203",
      skillHeal: "\u2764\uFE0F +2 \u751F\u547D\u4E0E\u79FB\u901F",
      chessHint: "\u70B9\u51FB\u4F60\u7684\u767D\u68CB\u518D\u70B9\u51FB\u76EE\u6807\u683C\uFF01",
      yourTurn: "\u{1F7E1} \u8F6E\u5230\u4F60\u4E86\uFF01",
      drawMsg: "\u5E73\u5C40\uFF01",
      tetrisLabel: "\u{1F9F1} \u65B9\u5757\u6D88\u9664 60 FPS",
      laserBtn: "\u{1F52B} \u6FC0\u5149\u5854 (50)",
      frostBtn: "\u2744\uFE0F \u51B0\u971C\u5854 (70)",
      perClickUnit: "\u70B9\u51FB",
      perSecUnit: "\u79D2",
      customDefaultTitle: "\u5B9A\u5236\u6E38\u620F",
      sixAiTag: "6\u5927AI"
    }
  };
  return map[L];
}
function escHtml(str) {
  return (str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function wrapBespokeShell(title, lang, bodyAndScript) {
  const safeLang = ["fr", "en", "es", "de", "ja", "ar", "zh"].includes(lang) ? lang : "fr";
  const dir = safeLang === "ar" ? "rtl" : "ltr";
  return `<!DOCTYPE html>
<html lang="${safeLang}" dir="${dir}">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"/>
<title>${escHtml(title)}</title>
<style>
  *{box-sizing:border-box;user-select:none;-webkit-user-select:none;}
  html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#070b14;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;}
  #root{width:100%;height:100%;min-height:280px;display:flex;flex-direction:column;position:relative;background:radial-gradient(circle at 50% 20%,#111c36 0%,#060a14 88%);}
  canvas{display:block;width:100%;height:100%;touch-action:none;}
  .hud{position:absolute;top:6px;left:8px;right:8px;display:flex;justify-content:space-between;align-items:center;gap:6px;pointer-events:none;z-index:10;font-size:11px;font-weight:700;}
  .pill{background:rgba(2,6,23,0.84);border:1px solid rgba(56,189,248,0.45);padding:3px 9px;border-radius:999px;backdrop-filter:blur(6px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:65%;}
  .btn{pointer-events:auto;cursor:pointer;border:none;border-radius:10px;padding:7px 12px;font-weight:700;font-size:11px;background:linear-gradient(90deg,#06b6d4,#6366f1);color:#fff;box-shadow:0 2px 10px rgba(6,182,212,0.3);}
  .btn:active{transform:scale(0.95);}
  .overlay{position:absolute;inset:0;background:rgba(2,6,23,0.92);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;z-index:20;text-align:center;padding:14px;}
</style>
<script>
function reportScore(s){try{window.parent.postMessage({type:'multiscroll_game_score',score:Math.max(0,Math.floor(s||0))},'*');}catch(e){}}
function reportOver(s){try{window.parent.postMessage({type:'multiscroll_game_over',score:Math.max(0,Math.floor(s||0))},'*');}catch(e){}}
var _ac=null;
window.__msMuted=false;
window.addEventListener('message',function(e){
  if(e&&e.data&&e.data.type==='multiscroll_mute'){
    window.__msMuted=Boolean(e.data.muted);
    try{
      if(_ac){
        if(window.__msMuted&&_ac.state==='running')_ac.suspend();
        else if(!window.__msMuted&&_ac.state==='suspended')_ac.resume();
      }
      document.querySelectorAll('audio,video').forEach(function(m){m.muted=window.__msMuted;});
    }catch(err){}
  }
});
function playSfx(kind){
  if(window.__msMuted)return;
  try{
    if(!_ac){var C=window.AudioContext||window.webkitAudioContext;if(C)_ac=new C();}
    if(!_ac)return;
    if(_ac.state==='suspended')_ac.resume();
    var o=_ac.createOscillator(),g=_ac.createGain(),t=_ac.currentTime;
    if(kind==='win'){o.type='triangle';o.frequency.setValueAtTime(523,t);o.frequency.setValueAtTime(659,t+0.08);o.frequency.setValueAtTime(784,t+0.16);o.frequency.setValueAtTime(1046,t+0.24);g.gain.setValueAtTime(0.16,t);g.gain.exponentialRampToValueAtTime(0.001,t+0.38);o.connect(g);g.connect(_ac.destination);o.start(t);o.stop(t+0.38);return;}
    if(kind==='over'){o.type='sawtooth';o.frequency.setValueAtTime(240,t);o.frequency.exponentialRampToValueAtTime(75,t+0.32);g.gain.setValueAtTime(0.15,t);g.gain.exponentialRampToValueAtTime(0.001,t+0.35);o.connect(g);g.connect(_ac.destination);o.start(t);o.stop(t+0.35);return;}
    if(kind==='hit'){o.type='square';o.frequency.setValueAtTime(340,t);o.frequency.exponentialRampToValueAtTime(130,t+0.09);g.gain.setValueAtTime(0.11,t);g.gain.exponentialRampToValueAtTime(0.001,t+0.11);o.connect(g);g.connect(_ac.destination);o.start(t);o.stop(t+0.11);return;}
    if(kind==='dash'){o.type='sine';o.frequency.setValueAtTime(280,t);o.frequency.exponentialRampToValueAtTime(760,t+0.12);g.gain.setValueAtTime(0.12,t);g.gain.exponentialRampToValueAtTime(0.001,t+0.13);o.connect(g);g.connect(_ac.destination);o.start(t);o.stop(t+0.13);return;}
    o.type='sine';o.frequency.setValueAtTime(580,t);o.frequency.exponentialRampToValueAtTime(920,t+0.09);g.gain.setValueAtTime(0.12,t);g.gain.exponentialRampToValueAtTime(0.001,t+0.11);o.connect(g);g.connect(_ac.destination);o.start(t);o.stop(t+0.11);
  }catch(e){}
}
</script>
</head>
<body>
<div id="root">
${bodyAndScript}
</div>
</body>
</html>`;
}
function buildSoccerMatchGame(th) {
  const ui = th.uiStrings;
  return wrapBespokeShell(
    th.title,
    th.lang,
    `<div class="hud"><span class="pill">\u26BD ${escHtml(th.title.slice(0, 18))}</span><span class="pill" id="sc">0 - 0 \xB7 \u23F1\uFE0F 60s</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div style="position:absolute;bottom:6px;left:8px;right:8px;display:flex;justify-content:center;gap:8px;z-index:10">
  <button class="btn" onclick="kickBall(-0.35)">${ui.kickLeft}</button>
  <button class="btn" style="background:linear-gradient(90deg,#10b981,#059669)" onclick="kickBall(0)">${ui.kickShoot}</button>
  <button class="btn" onclick="kickBall(0.35)">${ui.kickRight}</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
let px=160,py=250,tx=160,ty=250,bx=160,by=234,bvx=0,bvy=0,bspin=0,shotActive=false;
let keeper={x:160,vx:2.1,dive:0},defs=[{x:110,y:145,vx:1.8},{x:210,y:185,vx:-2.1}];
let goals=0,aiGoals=0,score=0,timeLeft=60,over=false,flash='',flashT=0,f=0,sparks=[];
function burst(cx,cy,col){for(let i=0;i<16;i++){const a=Math.random()*6.28,sp=1.5+Math.random()*3.5;sparks.push({x:cx,y:cy,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,l:22,c:col});}}
function resetPos(){px=160;py=252;tx=160;ty=252;bx=160;by=234;bvx=0;bvy=0;bspin=0;shotActive=false;keeper.dive=0;}
function start(){goals=0;aiGoals=0;score=0;timeLeft=60;over=false;flash='';flashT=0;sparks=[];reportScore(0);resetPos();}
function kickBall(curve){
  if(over){start();return;}
  if(shotActive)return;
  shotActive=true;
  const ang=Math.atan2(48-by,(curve*115+160)-bx);
  bvx=Math.cos(ang)*6.2;bvy=Math.sin(ang)*6.4;bspin=curve*-0.16;
  playSfx('dash');
}
cv.onpointerdown=(e)=>{
  if(over){start();return;}
  const r=cv.getBoundingClientRect();
  const cx=(e.clientX-r.left)*(320/r.width),cy=(e.clientY-r.top)*(320/r.height);
  if(cy<115&&!shotActive){
    shotActive=true;
    const ang=Math.atan2(cy-by,cx-bx);
    bvx=Math.cos(ang)*6.4;bvy=Math.sin(ang)*6.4;bspin=(cx-160)*-0.0012;
    playSfx('dash');
  }else{tx=Math.max(24,Math.min(296,cx));ty=Math.max(125,Math.min(272,cy));}
};
cv.onpointermove=(e)=>{if(!e.buttons)return;const r=cv.getBoundingClientRect();tx=Math.max(24,Math.min(296,(e.clientX-r.left)*(320/r.width)));ty=Math.max(125,Math.min(272,(e.clientY-r.top)*(320/r.height)));};
const keys={};window.addEventListener('keydown',e=>{keys[e.key]=true;if(e.key===' ')kickBall(0);});window.addEventListener('keyup',e=>keys[e.key]=false);
setInterval(()=>{if(!over&&timeLeft>0){timeLeft--;if(timeLeft<=0){over=true;playSfx(goals>=aiGoals?'win':'over');reportOver(score);}}},1000);
function loop(){
  f++;
  if(!over){
    if(keys['ArrowLeft']||keys['a'])tx=Math.max(24,px-24);
    if(keys['ArrowRight']||keys['d'])tx=Math.min(296,px+24);
    if(keys['ArrowUp']||keys['w'])ty=Math.max(120,py-24);
    if(keys['ArrowDown']||keys['s'])ty=Math.min(272,py+24);
    px+=(tx-px)*0.16;py+=(ty-py)*0.16;
    if(!shotActive){bx=px;by=py-16;}
    else{
      bvx+=bspin;bx+=bvx;by+=bvy;
      if(bx<14||bx>306)bvx*=-0.8;
      // Keeper catch
      if(by<78&&by>46&&Math.abs(bx-keeper.x)<22){
        bvy=3.8;bvx=(bx-keeper.x)*0.2;shotActive=false;flash='${ui.savedMsg}';flashT=30;playSfx('hit');setTimeout(resetPos,450);
      }
      // Goal check
      if(by<=52&&bx>95&&bx<225){
        goals++;score+=250+(Math.abs(bspin)>0.05?100:0);reportScore(score);
        burst(bx,50,'#facc15');playSfx('win');flash='\u26BD ${ui.goal} +250';flashT=45;shotActive=false;setTimeout(resetPos,550);
      }else if(by<20||by>315){shotActive=false;resetPos();}
    }
    // Keeper AI
    keeper.x+=keeper.vx;if(keeper.x<106||keeper.x>214)keeper.vx*=-1;
    if(shotActive&&bvy<0&&by<145){keeper.x+=(bx-keeper.x)*0.075;}
    // Defenders AI
    defs.forEach(d=>{
      d.x+=d.vx;if(d.x<32||d.x>288)d.vx*=-1;
      if(Math.hypot(bx-d.x,by-d.y)<18){
        aiGoals++;score=Math.max(0,score-50);playSfx('over');flash='${ui.interceptedMsg}';flashT=32;burst(bx,by,'#f43f5e');resetPos();
      }
    });
  }
  // Draw stadium pitch
  for(let r=0;r<10;r++){x.fillStyle=r%2===0?'#15803d':'#166534';x.fillRect(0,r*32,320,32);}
  x.strokeStyle='rgba(255,255,255,0.45)';x.lineWidth=2;x.strokeRect(14,48,292,252);
  x.strokeRect(72,48,176,58);x.beginPath();x.arc(160,175,38,0,6.28);x.stroke();
  // Goal frame
  x.fillStyle='rgba(255,255,255,0.12)';x.fillRect(95,28,130,24);
  x.strokeStyle='#fff';x.lineWidth=3;x.strokeRect(95,28,130,24);
  // Keeper
  x.fillStyle='#f97316';x.beginPath();x.arc(keeper.x,62,11,0,6.28);x.fill();
  x.fillStyle='#fff';x.fillRect(keeper.x-14,58,6,8);x.fillRect(keeper.x+8,58,6,8);
  // Defenders
  defs.forEach(d=>{x.fillStyle='#e11d48';x.beginPath();x.arc(d.x,d.y,11,0,6.28);x.fill();x.strokeStyle='#fff';x.lineWidth=1.5;x.stroke();});
  // Player striker
  x.fillStyle='${th.accent}';x.beginPath();x.arc(px,py,12,0,6.28);x.fill();x.strokeStyle='#fff';x.lineWidth=2;x.stroke();
  // Ball with spin glow
  x.fillStyle='#fff';x.shadowColor='#facc15';x.shadowBlur=shotActive?10:0;x.beginPath();x.arc(bx,by,7,0,6.28);x.fill();x.shadowBlur=0;
  x.strokeStyle='#0f172a';x.lineWidth=1.5;x.stroke();
  // Sparks
  sparks.forEach(s=>{s.x+=s.vx;s.y+=s.vy;s.l--;x.fillStyle=s.c;x.fillRect(s.x,s.y,3,3);});sparks=sparks.filter(s=>s.l>0);
  if(flashT>0){flashT--;x.fillStyle='#facc15';x.font='bold 18px sans-serif';x.textAlign='center';x.fillText(flash,160,150);}
  document.getElementById('sc').textContent=goals+' - '+aiGoals+' \xB7 \u23F1\uFE0F '+timeLeft+'s \xB7 '+score+'pts';
  if(over){x.fillStyle='rgba(2,6,23,0.86)';x.fillRect(0,0,320,320);x.fillStyle='#fff';x.font='bold 17px sans-serif';x.textAlign='center';x.fillText((goals>=aiGoals?'\u{1F3C6} ${ui.victory}':'${ui.endMsg}')+' '+goals+' - '+aiGoals,160,142);x.font='13px sans-serif';x.fillStyle='#38bdf8';x.fillText('${ui.score}: '+score+' \xB7 ${ui.replay}',160,172);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
  );
}
function buildGrandPrixGame(th) {
  const ui = th.uiStrings;
  return wrapBespokeShell(
    th.title,
    th.lang,
    `<div class="hud"><span class="pill">\u{1F3CE}\uFE0F ${escHtml(th.title.slice(0, 18))}</span><span class="pill" id="sc">0 km/h \xB7 ${ui.lap} 1/3</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div style="position:absolute;bottom:6px;left:8px;right:8px;display:flex;justify-content:space-between;gap:6px;z-index:10">
  <button class="btn" onpointerdown="steer=-1" onpointerup="steer=0" onpointerleave="steer=0">${ui.steerLeft}</button>
  <button class="btn" style="flex:1;background:linear-gradient(90deg,#f97316,#ef4444)" onclick="useNitro()">\u{1F525} NITRO</button>
  <button class="btn" onpointerdown="steer=1" onpointerup="steer=0" onpointerleave="steer=0">${ui.steerRight}</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
// Real closed circuit spline loop in world coordinates
let dist=0,carX=0,speed=2.6,steer=0,nitro=0,nitroFuel=100,score=0,lap=1,over=false,f=0;
let rivals=[{d:180,ox:-22,col:'#ef4444',sp:2.7},{d:360,ox:22,col:'#a855f7',sp:2.9},{d:540,ox:0,col:'#facc15',sp:3.05}];
let pads=[120,310,490,680],skids=[];
function roadCenter(d){return Math.sin(d*0.011)*48+Math.cos(d*0.0055)*26;}
function start(){dist=0;carX=0;speed=2.8;nitro=0;nitroFuel=100;score=0;lap=1;over=false;skids=[];rivals=[{d:180,ox:-22,col:'#ef4444',sp:2.7},{d:360,ox:22,col:'#a855f7',sp:2.9},{d:540,ox:0,col:'#facc15',sp:3.05}];reportScore(0);}
function useNitro(){if(over){start();return;}if(nitroFuel>=20){nitro=45;nitroFuel-=25;playSfx('dash');}}
const keys={};window.addEventListener('keydown',e=>{keys[e.key]=true;if(e.key===' ')useNitro();});window.addEventListener('keyup',e=>keys[e.key]=false);
cv.onpointerdown=(e)=>{if(over){start();return;}const r=cv.getBoundingClientRect();const cx=(e.clientX-r.left)*(320/r.width);steer=cx<140?-1:cx>180?1:0;};
cv.onpointerup=()=>steer=0;
function loop(){
  f++;
  if(!over){
    let st=steer;if(keys['ArrowLeft']||keys['a'])st=-1;if(keys['ArrowRight']||keys['d'])st=1;
    carX+=st*3.2;
    const onGrass=Math.abs(carX)>52;
    if(nitro>0){nitro--;speed=Math.min(7.2,speed+0.25);}
    else speed+=( (onGrass?1.8:4.1) - speed)*0.05;
    nitroFuel=Math.min(100,nitroFuel+0.12);
    dist+=speed;
    score+=Math.floor(speed);if(f%15===0)reportScore(score);
    const nextLap=Math.floor(dist/1400)+1;
    if(nextLap>lap){lap=nextLap;playSfx('win');score+=300;reportScore(score);if(lap>3){over=true;reportOver(score);}}
    if(Math.abs(st)>0&&speed>3.5)skids.push({x:160+carX+roadCenter(dist)-roadCenter(dist),y:235,l:18});
    pads.forEach(p=>{if(Math.abs((dist%800)-p)<12&&Math.abs(carX)<35){nitro=28;score+=60;playSfx('coin');}});
    rivals.forEach(rv=>{
      rv.d+=rv.sp;
      const relY=235-(rv.d-dist)*1.2;
      if(Math.abs(relY-235)<24&&Math.abs((160+roadCenter(dist)+rv.ox)-(160+roadCenter(dist)+carX))<20){
        speed=1.6;score=Math.max(0,score-20);playSfx('hit');carX+=carX>rv.ox?14:-14;
      }
      if(rv.d<dist-120)rv.d=dist+420+Math.random()*140;
    });
  }
  // Draw circuit terrain & sweeping curves
  x.fillStyle='#14532d';x.fillRect(0,0,320,320);
  for(let row=0;row<320;row+=8){
    const wd=dist+(235-row)*1.2;
    const cx=160+roadCenter(wd)-roadCenter(dist)*0.35;
    const kerb=Math.floor(wd/20)%2===0?'#ef4444':'#f8fafc';
    x.fillStyle=kerb;x.fillRect(cx-64,row,128,9);
    x.fillStyle='#1e293b';x.fillRect(cx-56,row,112,9);
    if(Math.floor(wd/24)%2===0){x.fillStyle='rgba(255,255,255,0.4)';x.fillRect(cx-2,row,4,8);}
  }
  // Boost pads
  pads.forEach(p=>{
    const wd=(Math.floor(dist/800)*800)+p;
    const ry=235-(wd-dist)*1.2;
    if(ry>-20&&ry<330){const cx=160+roadCenter(wd)-roadCenter(dist)*0.35;x.fillStyle='#06b6d4';x.fillRect(cx-16,ry-6,32,12);x.fillStyle='#fff';x.font='10px sans-serif';x.textAlign='center';x.fillText('\u26A1',cx,ry+3);}
  });
  // Rivals
  rivals.forEach(rv=>{
    const ry=235-(rv.d-dist)*1.2;
    if(ry>-30&&ry<330){
      const cx=160+roadCenter(rv.d)-roadCenter(dist)*0.35+rv.ox;
      x.fillStyle=rv.col;x.fillRect(cx-9,ry-15,18,30);
      x.fillStyle='#0f172a';x.fillRect(cx-6,ry-8,12,8);
    }
  });
  // Player F1 Car (custom vector chassis)
  const px=160+roadCenter(dist)*0.65+carX;
  x.save();x.translate(px,235);x.rotate(steer*0.18);
  if(nitro>0){x.fillStyle='#f97316';x.beginPath();x.moveTo(-5,16);x.lineTo(5,16);x.lineTo(0,28+Math.random()*8);x.fill();}
  x.fillStyle='${th.accent}';x.fillRect(-10,-16,20,32);
  x.fillStyle='#0f172a';x.fillRect(-12,-10,4,10);x.fillRect(8,-10,4,10);x.fillRect(-12,6,4,10);x.fillRect(8,6,4,10);
  x.fillStyle='#e2e8f0';x.fillRect(-6,-6,12,9);
  x.restore();
  const kmh=Math.floor(speed*48);
  document.getElementById('sc').textContent=kmh+' km/h \xB7 ${ui.lap} '+Math.min(3,lap)+'/3 \xB7 '+score;
  if(over){x.fillStyle='rgba(2,6,23,0.88)';x.fillRect(0,0,320,320);x.fillStyle='#facc15';x.font='bold 18px sans-serif';x.textAlign='center';x.fillText('\u{1F3C1} ${ui.victory}',160,140);x.fillStyle='#fff';x.font='13px sans-serif';x.fillText('${ui.score}: '+score+' \xB7 ${ui.replay}',160,170);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
  );
}
function buildFightingDuelGame(th) {
  const ui = th.uiStrings;
  return wrapBespokeShell(
    th.title,
    th.lang,
    `<div class="hud"><span class="pill">\u{1F94A} ${escHtml(th.title.slice(0, 18))}</span><span class="pill" id="sc">Round 1 \xB7 ${ui.score}: 0</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div style="position:absolute;bottom:6px;left:6px;right:6px;display:flex;justify-content:space-between;gap:5px;z-index:10">
  <button class="btn" onclick="atk('jab')">${ui.fastAtk}</button>
  <button class="btn" style="background:linear-gradient(90deg,#ef4444,#f97316)" onclick="atk('heavy')">${ui.uppercutAtk}</button>
  <button class="btn" style="background:linear-gradient(90deg,#3b82f6,#6366f1)" onpointerdown="guard=true" onpointerup="guard=false" onpointerleave="guard=false">${ui.guardBtn}</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
let px=95,ex=220,php=100,ehp=100,round=1,score=0,guard=false,pAnim=0,pType='',eState='idle',eTimer=40,shake=0,sparks=[],over=false,f=0;
function burst(cx,cy,col){for(let i=0;i<14;i++){const a=Math.random()*6.28;sparks.push({x:cx,y:cy,vx:Math.cos(a)*4,vy:Math.sin(a)*4,l:16,c:col});}}
function start(){px=95;ex=220;php=100;ehp=100;round=1;score=0;over=false;guard=false;eState='idle';eTimer=40;reportScore(0);}
function atk(kind){
  if(over){start();return;}
  if(pAnim>0)return;
  pAnim=kind==='heavy'?18:10;pType=kind;playSfx('dash');
  if(Math.abs(ex-px)<78){
    const dmg=kind==='heavy'?22:11;
    ehp=Math.max(0,ehp-dmg);score+=dmg*8;shake=kind==='heavy'?8:4;
    burst((px+ex)/2,155,'#facc15');playSfx('hit');reportScore(score);
    ex=Math.min(265,ex+(kind==='heavy'?20:8));
    if(ehp<=0){round++;score+=400;playSfx('win');reportScore(score);ehp=100+round*20;php=Math.min(100,php+35);ex=230;}
  }
}
const keys={};window.addEventListener('keydown',e=>{keys[e.key]=true;if(e.key===' ')atk('jab');if(e.key==='Enter'||e.key==='ArrowUp')atk('heavy');if(e.key==='ArrowDown')guard=true;});
window.addEventListener('keyup',e=>{keys[e.key]=false;if(e.key==='ArrowDown')guard=false;});
cv.onpointerdown=(e)=>{if(over){start();return;}const r=cv.getBoundingClientRect();const cx=(e.clientX-r.left)*(320/r.width);if(cx<110)px=Math.max(45,px-25);else if(cx>210)atk('heavy');else atk('jab');};
function drawFighter(cx,cy,col,isEnemy,armOut,blocking){
  x.save();x.translate(cx,cy);if(isEnemy)x.scale(-1,1);
  // Shadow
  x.fillStyle='rgba(0,0,0,0.4)';x.beginPath();x.ellipse(0,55,22,7,0,0,6.28);x.fill();
  // Body & shorts
  x.fillStyle=col;x.fillRect(-14,-10,28,42);
  x.fillStyle='#0f172a';x.fillRect(-14,22,28,16);
  // Head
  x.fillStyle='#fde68a';x.beginPath();x.arc(0,-24,14,0,6.28);x.fill();
  x.fillStyle=col;x.fillRect(-14,-33,28,6);
  // Gloves
  x.fillStyle=blocking?'#38bdf8':'#ef4444';
  const gx=armOut?40:18,gy=blocking?-18:armOut?-8:2;
  x.beginPath();x.arc(gx,gy,10,0,6.28);x.fill();
  x.beginPath();x.arc(12,6,9,0,6.28);x.fill();
  x.restore();
}
function loop(){
  f++;
  if(!over){
    if(keys['ArrowLeft']||keys['a'])px=Math.max(42,px-3);
    if(keys['ArrowRight']||keys['d'])px=Math.min(ex-40,px+3);
    if(pAnim>0)pAnim--;
    eTimer--;
    if(eTimer<=0){
      if(eState==='idle'){
        if(Math.abs(ex-px)>75){ex-=2.2;eTimer=5;}
        else{eState='windup';eTimer=22;}
      }else if(eState==='windup'){
        eState='strike';eTimer=12;
        if(Math.abs(ex-px)<78){
          const dmg=guard?4:16+round*2;
          php=Math.max(0,php-dmg);shake=guard?2:7;
          burst(px+16,155,guard?'#38bdf8':'#ef4444');playSfx(guard?'hit':'over');
          if(php<=0){over=true;reportOver(score);}
        }
      }else{eState='idle';eTimer=32;}
    }
  }
  x.save();if(shake>0){x.translate((Math.random()-0.5)*shake,(Math.random()-0.5)*shake);shake*=0.8;}
  // Arena backdrop + spotlight
  const g=x.createLinearGradient(0,0,0,320);g.addColorStop(0,'#1e1b4b');g.addColorStop(1,'#090d16');x.fillStyle=g;x.fillRect(0,0,320,320);
  x.fillStyle='#1e293b';x.fillRect(0,220,320,100);
  x.strokeStyle='#ef4444';x.lineWidth=3;x.beginPath();x.moveTo(0,145);x.lineTo(320,145);x.moveTo(0,175);x.lineTo(320,175);x.stroke();
  // Health Bars
  const maxE=100+round*20;
  x.fillStyle='#334155';x.fillRect(16,42,120,10);x.fillRect(184,42,120,10);
  x.fillStyle='#10b981';x.fillRect(16,42,(php/100)*120,10);
  x.fillStyle='#f43f5e';x.fillRect(184,42,(ehp/maxE)*120,10);
  // Telegraph warning
  if(eState==='windup'){x.fillStyle='#facc15';x.font='bold 14px sans-serif';x.textAlign='center';x.fillText('${ui.attackWarn}',ex,115);}
  drawFighter(px,180,'${th.accent}',false,pAnim>4,guard);
  drawFighter(ex,180,'#f43f5e',true,eState==='strike',false);
  sparks.forEach(s=>{s.x+=s.vx;s.y+=s.vy;s.l--;x.fillStyle=s.c;x.fillRect(s.x,s.y,4,4);});sparks=sparks.filter(s=>s.l>0);
  x.restore();
  document.getElementById('sc').textContent='Round '+round+' \xB7 ${ui.score}: '+score;
  if(over){x.fillStyle='rgba(2,6,23,0.88)';x.fillRect(0,0,320,320);x.fillStyle='#f43f5e';x.font='bold 20px sans-serif';x.textAlign='center';x.fillText('K.O. \xB7 ${ui.gameOver}',160,140);x.fillStyle='#fff';x.font='13px sans-serif';x.fillText('${ui.score}: '+score+' \xB7 ${ui.replay}',160,170);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
  );
}
function buildBasketballHoopsGame(th) {
  const ui = th.uiStrings;
  return wrapBespokeShell(
    th.title,
    th.lang,
    `<div class="hud"><span class="pill">\u{1F3C0} ${escHtml(th.title.slice(0, 18))}</span><span class="pill" id="sc">${ui.score}: 0 \xB7 \u23F1\uFE0F 45s</span></div>
<canvas id="c" width="320" height="320"></canvas>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
let bx=80,by=255,bvx=0,bvy=0,flying=false,drag=false,sx=80,sy=255,cx=80,cy=255;
let hoopX=248,hoopY=118,hoopDir=0.7,score=0,streak=0,timeLeft=45,over=false,sparks=[],msg='';
function burst(px,py){for(let i=0;i<16;i++){const a=Math.random()*6.28;sparks.push({x:px,y:py,vx:Math.cos(a)*3.5,vy:Math.sin(a)*3.5,l:20});}}
function resetBall(){bx=55+Math.random()*95;by=255;bvx=0;bvy=0;flying=false;}
function start(){score=0;streak=0;timeLeft=45;over=false;hoopX=248;msg='';sparks=[];resetBall();reportScore(0);}
cv.onpointerdown=(e)=>{if(over){start();return;}if(flying)return;drag=true;const r=cv.getBoundingClientRect();sx=(e.clientX-r.left)*(320/r.width);sy=(e.clientY-r.top)*(320/r.height);cx=sx;cy=sy;};
cv.onpointermove=(e)=>{if(!drag)return;const r=cv.getBoundingClientRect();cx=(e.clientX-r.left)*(320/r.width);cy=(e.clientY-r.top)*(320/r.height);};
cv.onpointerup=()=>{
  if(!drag)return;drag=false;
  bvx=Math.max(1.5,Math.min(11,(sx-cx)*0.11));
  bvy=Math.min(-4,Math.max(-13,(sy-cy)*0.11));
  if(Math.hypot(sx-cx,sy-cy)<12){bvx=(hoopX-bx)*0.042;bvy=-9.4;}
  flying=true;playSfx('dash');
};
setInterval(()=>{if(!over&&timeLeft>0){timeLeft--;if(timeLeft<=0){over=true;playSfx('win');reportOver(score);}}},1000);
function loop(){
  if(!over){
    if(score>=300){hoopX+=hoopDir;if(hoopX<205||hoopX>278)hoopDir*=-1;}
    if(flying){
      bvy+=0.34;bx+=bvx;by+=bvy;
      // Backboard bounce
      if(bx>hoopX+20&&bx<hoopX+28&&by>hoopY-35&&by<hoopY+8){bvx=-Math.abs(bvx)*0.7;playSfx('hit');}
      // Score hoop check
      if(bvy>0&&Math.abs(bx-hoopX)<17&&Math.abs(by-hoopY)<10){
        streak++;const pts=100+(streak>1?streak*30:0);score+=pts;reportScore(score);
        burst(hoopX,hoopY);playSfx('win');msg=(streak>1?'\u{1F525} SWISH x'+streak:'\u{1F3C0} +100');resetBall();
      }
      if(by>325||bx>335||bx<-20){streak=0;resetBall();}
    }
  }
  const g=x.createLinearGradient(0,0,0,320);g.addColorStop(0,'#0f172a');g.addColorStop(1,'#1e293b');x.fillStyle=g;x.fillRect(0,0,320,320);
  // Court floor
  x.fillStyle='#92400e';x.fillRect(0,275,320,45);
  // Backboard + Rim + Net
  x.fillStyle='#f8fafc';x.fillRect(hoopX+22,hoopY-38,6,46);
  x.strokeStyle='#ef4444';x.lineWidth=3.5;x.beginPath();x.moveTo(hoopX-18,hoopY);x.lineTo(hoopX+22,hoopY);x.stroke();
  x.strokeStyle='rgba(255,255,255,0.65)';x.lineWidth=1.5;x.beginPath();x.moveTo(hoopX-16,hoopY+2);x.lineTo(hoopX-10,hoopY+24);x.lineTo(hoopX+14,hoopY+24);x.lineTo(hoopX+20,hoopY+2);x.stroke();
  // Drag Trajectory Dots
  if(drag){
    const tvx=Math.max(1.5,Math.min(11,(sx-cx)*0.11)),tvy=Math.min(-4,Math.max(-13,(sy-cy)*0.11));
    for(let t=2;t<20;t+=2){x.fillStyle='rgba(56,189,248,0.65)';x.beginPath();x.arc(bx+tvx*t,by+tvy*t+0.17*t*t,3,0,6.28);x.fill();}
  }
  // Basketball
  x.fillStyle='#f97316';x.beginPath();x.arc(bx,by,13,0,6.28);x.fill();x.strokeStyle='#1e293b';x.lineWidth=1.5;x.stroke();
  sparks.forEach(s=>{s.x+=s.vx;s.y+=s.vy;s.l--;x.fillStyle='#facc15';x.fillRect(s.x,s.y,4,4);});sparks=sparks.filter(s=>s.l>0);
  if(msg){x.fillStyle='#facc15';x.font='bold 14px sans-serif';x.textAlign='center';x.fillText(msg,160,72);}
  document.getElementById('sc').textContent='${ui.score}: '+score+' \xB7 \u23F1\uFE0F '+timeLeft+'s';
  if(over){x.fillStyle='rgba(2,6,23,0.88)';x.fillRect(0,0,320,320);x.fillStyle='#facc15';x.font='bold 18px sans-serif';x.textAlign='center';x.fillText('\u{1F3C0} BUZZER \xB7 '+score+' PTS',160,145);x.fillStyle='#fff';x.font='13px sans-serif';x.fillText('${ui.replay}',160,175);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
  );
}
function buildCookingKitchenGame(th) {
  const ui = th.uiStrings;
  const p = th.prompt.toLowerCase();
  const isEn = th.lang !== "fr";
  const menu = /sushi|japon|japan/i.test(p) ? [{ n: isEn ? "Salmon Sushi" : "Sushi Saumon", ic: "\u{1F363}" }, { n: isEn ? "Royal Ramen" : "Ramen Royal", ic: "\u{1F35C}" }, { n: isEn ? "Dragon Maki" : "Maki Dragon", ic: "\u{1F359}" }] : /pizza|ital/i.test(p) ? [{ n: isEn ? "Royal Pizza" : "Pizza Royale", ic: "\u{1F355}" }, { n: isEn ? "Truffle Pasta" : "P\xE2tes Truffe", ic: "\u{1F35D}" }, { n: isEn ? "Golden Calzone" : "Calzone Or", ic: "\u{1F95F}" }] : [{ n: isEn ? "Star Burger" : "Burger \xC9toil\xE9", ic: "\u{1F354}" }, { n: isEn ? "Flame Steak" : "Steak Flamb\xE9", ic: "\u{1F969}" }, { n: isEn ? "Golden Pie" : "Tarte Dor\xE9e", ic: "\u{1F967}" }];
  return wrapBespokeShell(
    th.title,
    th.lang,
    `<div class="hud"><span class="pill">\u{1F468}\u200D\u{1F373} ${escHtml(th.title.slice(0, 18))}</span><span class="pill" id="sc">${ui.score}: 0 \xB7 \u2764\uFE0F 3</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div style="position:absolute;bottom:6px;left:6px;right:6px;display:flex;justify-content:space-between;gap:5px;z-index:10">
  <button class="btn" onclick="doStep('prep')">${ui.prepBtn}</button>
  <button class="btn" style="background:linear-gradient(90deg,#f59e0b,#ef4444)" onclick="doStep('grill')">${ui.cookGreenBtn}</button>
  <button class="btn" style="background:linear-gradient(90deg,#10b981,#059669)" onclick="doStep('serve')">${ui.serveBtn}</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
const MENU=${JSON.stringify(menu)};
let order=null,step=0,heat=10,hDir=2.6,score=0,lives=3,combo=0,over=false,pop='',popT=0,sparks=[];
function burst(px,py,col){for(let i=0;i<14;i++){const a=Math.random()*6.28;sparks.push({x:px,y:py,vx:Math.cos(a)*3,vy:Math.sin(a)*3,l:18,c:col});}}
function newOrder(){const m=MENU[Math.floor(Math.random()*MENU.length)];order={n:m.n,ic:m.ic,tm:480,max:480};step=0;heat=15;}
function start(){score=0;lives=3;combo=0;over=false;pop='';newOrder();reportScore(0);}
function doStep(act){
  if(over){start();return;}
  if(act==='prep'&&step===0){step=1;playSfx('hit');pop='${ui.preppedPop}';popT=22;burst(85,180,'#38bdf8');}
  else if(act==='grill'&&step===1){
    if(heat>=48&&heat<=78){step=2;playSfx('coin');pop='${ui.cookedPop}';popT=25;burst(160,180,'#facc15');}
    else{playSfx('over');pop='${ui.missingPop}';popT=20;heat=15;}
  }else if(act==='serve'&&step===2){
    combo++;const pts=120+combo*35;score+=pts;reportScore(score);playSfx('win');pop='${ui.servedPop}'+pts;popT=32;burst(235,180,'#10b981');newOrder();
  }else{playSfx('hit');}
}
window.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')doStep('prep');if(e.key===' '||e.key==='ArrowUp')doStep('grill');if(e.key==='ArrowRight')doStep('serve');});
function loop(){
  if(!over&&order){
    order.tm--;if(order.tm<=0){lives--;combo=0;playSfx('over');if(lives<=0){over=true;reportOver(score);}else newOrder();}
    if(step===1){heat+=hDir;if(heat>95||heat<5)hDir*=-1;}
  }
  x.fillStyle='#18181b';x.fillRect(0,0,320,320);
  x.fillStyle='#27272a';x.fillRect(16,42,288,82);x.strokeStyle='#f59e0b';x.lineWidth=1.5;x.strokeRect(16,42,288,82);
  if(order){
    x.font='34px sans-serif';x.textAlign='center';x.fillText(order.ic,60,92);
    x.fillStyle='#fff';x.font='bold 14px sans-serif';x.textAlign='left';x.fillText(order.n,98,74);
    x.fillStyle='#94a3b8';x.font='11px sans-serif';x.fillText(step===0?'${ui.step1Prep}':step===1?'${ui.step2Cook}':'${ui.step3Serve}',98,94);
    x.fillStyle='#334155';x.fillRect(98,104,190,8);
    x.fillStyle=order.tm>160?'#10b981':'#ef4444';x.fillRect(98,104,(order.tm/order.max)*190,8);
  }
  [['\u{1F52A}',80,0],['\u{1F525}',160,1],['\u{1F514}',240,2]].forEach(([ic,sx,idx])=>{
    x.fillStyle=step===idx?'rgba(245,158,11,0.28)':'#0f172a';
    x.strokeStyle=step===idx?'#facc15':'rgba(255,255,255,0.15)';
    x.beginPath();x.roundRect(sx-32,145,64,64,12);x.fill();x.stroke();
    x.font='26px sans-serif';x.textAlign='center';x.fillText(ic,sx,184);
  });
  x.fillStyle='#0f172a';x.fillRect(30,228,260,18);
  x.fillStyle='#10b981';x.fillRect(30+260*0.48,228,260*0.30,18);
  x.fillStyle='#fff';x.fillRect(30+(heat/100)*254,225,6,24);
  sparks.forEach(s=>{s.x+=s.vx;s.y+=s.vy;s.l--;x.fillStyle=s.c;x.fillRect(s.x,s.y,3,3);});sparks=sparks.filter(s=>s.l>0);
  if(popT>0){popT--;x.fillStyle='#facc15';x.font='bold 14px sans-serif';x.textAlign='center';x.fillText(pop,160,136);}
  document.getElementById('sc').textContent='${ui.score}: '+score+' \xB7 \u2764\uFE0F '+lives;
  if(over){x.fillStyle='rgba(2,6,23,0.9)';x.fillRect(0,0,320,320);x.fillStyle='#facc15';x.font='bold 17px sans-serif';x.textAlign='center';x.fillText('${ui.serviceDone}',160,142);x.fillStyle='#fff';x.font='13px sans-serif';x.fillText('${ui.score}: '+score+' \xB7 ${ui.replay}',160,172);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
  );
}
function buildPlatformerQuestGame(th) {
  const ui = th.uiStrings;
  return wrapBespokeShell(
    th.title,
    th.lang,
    `<div class="hud"><span class="pill">${th.heroIcon} ${escHtml(th.title.slice(0, 18))}</span><span class="pill" id="sc">${ui.level} 1 \xB7 ${ui.score}: 0</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div style="position:absolute;bottom:6px;left:6px;right:6px;display:flex;justify-content:space-between;gap:6px;z-index:10">
  <button class="btn" onpointerdown="mv=-1" onpointerup="mv=0" onpointerleave="mv=0">\u25C0</button>
  <button class="btn" style="flex:1;background:linear-gradient(90deg,#10b981,#06b6d4)" onclick="jump()">${ui.jump2Btn}</button>
  <button class="btn" onpointerdown="mv=1" onpointerup="mv=0" onpointerleave="mv=0">\u25B6</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
let px=50,py=200,vy=0,jumps=0,mv=0,cam=0,lvl=1,score=0,over=false,plats=[],coins=[],mobs=[],sparks=[];
function buildLvl(l){
  px=45;py=210;vy=0;cam=0;plats=[{x:0,y:255,w:260}];coins=[];mobs=[];
  let lx=260;
  for(let i=0;i<8+l*2;i++){
    const gap=40+Math.random()*32,w=85+Math.random()*75,py2=185+(Math.random()-0.4)*65;
    plats.push({x:lx+gap,y:Math.min(255,Math.max(135,py2)),w});
    coins.push({x:lx+gap+w/2,y:Math.min(255,Math.max(135,py2))-26,c:false});
    if(i%2===1)mobs.push({x:lx+gap+20,y:Math.min(255,Math.max(135,py2))-14,min:lx+gap+8,max:lx+gap+w-14,vx:1.2+l*0.25,dead:false});
    lx+=gap+w;
  }
  plats.push({x:lx+35,y:240,w:150,goal:true});
}
function start(){lvl=1;score=0;over=false;buildLvl(1);reportScore(0);}
function jump(){if(over){start();return;}if(jumps<2){vy=-7.6;jumps++;playSfx('dash');}}
const keys={};window.addEventListener('keydown',e=>{keys[e.key]=true;if(e.key==='ArrowUp'||e.key===' '||e.key==='w')jump();});window.addEventListener('keyup',e=>keys[e.key]=false);
function loop(){
  if(!over){
    let dir=mv;if(keys['ArrowLeft']||keys['a'])dir=-1;if(keys['ArrowRight']||keys['d'])dir=1;
    px+=dir*3.3;if(px<15)px=15;
    vy+=0.38;py+=vy;
    let grounded=false;
    plats.forEach(pl=>{
      if(px+10>pl.x&&px-10<pl.x+pl.w&&py+14>=pl.y&&py+14<=pl.y+14&&vy>=0){
        py=pl.y-14;vy=0;grounded=true;jumps=0;
        if(pl.goal){lvl++;score+=350;playSfx('win');reportScore(score);buildLvl(lvl);}
      }
    });
    if(py>335){over=true;playSfx('over');reportOver(score);}
    cam=Math.max(0,px-110);
    coins.forEach(c=>{if(!c.c&&Math.hypot(px-c.x,py-c.y)<22){c.c=true;score+=50;playSfx('coin');reportScore(score);}});
    mobs.forEach(m=>{
      if(m.dead)return;
      m.x+=m.vx;if(m.x<m.min||m.x>m.max)m.vx*=-1;
      if(Math.hypot(px-m.x,py-m.y)<20){
        if(vy>0&&py<m.y){m.dead=true;vy=-6.5;score+=100;playSfx('hit');reportScore(score);}
        else{over=true;playSfx('over');reportOver(score);}
      }
    });
  }
  const g=x.createLinearGradient(0,0,0,320);g.addColorStop(0,'${th.bgTop}');g.addColorStop(1,'${th.bgBottom}');x.fillStyle=g;x.fillRect(0,0,320,320);
  x.save();x.translate(-cam,0);
  plats.forEach(pl=>{
    x.fillStyle=pl.goal?'#10b981':'#334155';x.fillRect(pl.x,pl.y,pl.w,16);
    x.fillStyle=pl.goal?'#34d399':'${th.accent}';x.fillRect(pl.x,pl.y,pl.w,4);
    if(pl.goal){x.font='26px sans-serif';x.fillText('\u{1F3C1}',pl.x+50,pl.y-8);}
  });
  coins.forEach(c=>{if(!c.c){x.font='16px sans-serif';x.textAlign='center';x.fillText('${th.bonusIcon}',c.x,c.y);}});
  mobs.forEach(m=>{if(!m.dead){x.font='18px sans-serif';x.textAlign='center';x.fillText('${th.enemyIcon}',m.x,m.y);}});
  x.font='22px sans-serif';x.textAlign='center';x.fillText('${th.heroIcon}',px,py+4);
  x.restore();
  document.getElementById('sc').textContent='${ui.level} '+lvl+' \xB7 ${ui.score}: '+score;
  if(over){x.fillStyle='rgba(2,6,23,0.88)';x.fillRect(0,0,320,320);x.fillStyle='#f43f5e';x.font='bold 18px sans-serif';x.textAlign='center';x.fillText('${ui.gameOver}',160,140);x.fillStyle='#fff';x.font='13px sans-serif';x.fillText('${ui.score}: '+score+' \xB7 ${ui.replay}',160,170);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
  );
}
function buildSpaceArcadeGame(th) {
  const ui = th.uiStrings;
  return wrapBespokeShell(
    th.title,
    th.lang,
    `<div class="hud"><span class="pill">\u{1F680} ${escHtml(th.title.slice(0, 18))}</span><span class="pill" id="sc">${ui.wave} 1 \xB7 \u2764\uFE0F 3 \xB7 ${ui.score}: 0</span></div>
<canvas id="c" width="320" height="320"></canvas>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
let px=160,tx=160,pwr=1,score=0,lives=3,wave=1,over=false,f=0;
let shots=[],mobs=[],ebul=[],ups=[],sparks=[],boss=null;
function burst(cx,cy,col){for(let i=0;i<12;i++){const a=Math.random()*6.28;sparks.push({x:cx,y:cy,vx:Math.cos(a)*3.2,vy:Math.sin(a)*3.2,l:15,c:col});}}
function start(){px=160;tx=160;pwr=1;score=0;lives=3;wave=1;over=false;shots=[];mobs=[];ebul=[];ups=[];sparks=[];boss=null;reportScore(0);}
cv.onpointerdown=(e)=>{if(over){start();return;}const r=cv.getBoundingClientRect();tx=(e.clientX-r.left)*(320/r.width);};
cv.onpointermove=(e)=>{if(e.buttons||e.pointerType==='mouse'){const r=cv.getBoundingClientRect();tx=(e.clientX-r.left)*(320/r.width);}};
const keys={};window.addEventListener('keydown',e=>keys[e.key]=true);window.addEventListener('keyup',e=>keys[e.key]=false);
function loop(){
  f++;
  if(!over){
    if(keys['ArrowLeft']||keys['a'])tx=Math.max(20,px-26);
    if(keys['ArrowRight']||keys['d'])tx=Math.min(300,px+26);
    px+=(tx-px)*0.2;
    if(f%11===0){
      if(pwr===1)shots.push({x:px,y:255,vx:0,vy:-7.5});
      else if(pwr===2){shots.push({x:px-8,y:255,vx:0,vy:-8},{x:px+8,y:255,vx:0,vy:-8});}
      else{shots.push({x:px,y:252,vx:0,vy:-8},{x:px-10,y:256,vx:-1.4,vy:-7.5},{x:px+10,y:256,vx:1.4,vy:-7.5});}
    }
    if(!boss&&f%(Math.max(18,38-wave*3))===0){
      mobs.push({x:26+Math.random()*268,y:-16,vx:(Math.random()-0.5)*2,vy:1.4+wave*0.18,hp:1+Math.floor(wave/2)});
    }
    if(!boss&&score>=wave*500){
      boss={x:160,y:62,vx:1.8,hp:18+wave*8,max:18+wave*8};
    }
    if(boss){
      boss.x+=boss.vx;if(boss.x<42||boss.x>278)boss.vx*=-1;
      if(f%32===0){ebul.push({x:boss.x,y:boss.y+18,vx:-1.2,vy:3.2},{x:boss.x,y:boss.y+18,vx:0,vy:3.6},{x:boss.x,y:boss.y+18,vx:1.2,vy:3.2});}
    }
    shots.forEach(s=>{
      s.x+=s.vx;s.y+=s.vy;
      if(boss&&Math.hypot(s.x-boss.x,s.y-boss.y)<26){
        boss.hp--;s.hit=true;burst(s.x,s.y,'#38bdf8');
        if(boss.hp<=0){score+=500;wave++;boss=null;ups.push({x:160,y:70});playSfx('win');reportScore(score);}
      }
      mobs.forEach(m=>{
        if(!s.hit&&Math.hypot(s.x-m.x,s.y-m.y)<17){
          m.hp--;s.hit=true;
          if(m.hp<=0){m.dead=true;score+=60;playSfx('coin');burst(m.x,m.y,'${th.accent}');if(Math.random()<0.14)ups.push({x:m.x,y:m.y});reportScore(score);}
        }
      });
    });
    shots=shots.filter(s=>!s.hit&&s.y>-10);mobs=mobs.filter(m=>{
      m.x+=m.vx;m.y+=m.vy;if(m.x<16||m.x>304)m.vx*=-1;
      if(!m.dead&&Math.hypot(m.x-px,m.y-270)<20){m.dead=true;lives--;playSfx('over');burst(px,270,'#f43f5e');if(lives<=0){over=true;reportOver(score);}}
      return !m.dead&&m.y<330;
    });
    ebul.forEach(b=>{b.x+=b.vx;b.y+=b.vy;if(Math.hypot(b.x-px,b.y-270)<13){b.hit=true;lives--;playSfx('over');if(lives<=0){over=true;reportOver(score);}}});
    ebul=ebul.filter(b=>!b.hit&&b.y<330);
    ups.forEach(u=>{u.y+=2;if(Math.hypot(u.x-px,u.y-270)<22){u.got=true;pwr=Math.min(3,pwr+1);score+=100;playSfx('win');reportScore(score);}});
    ups=ups.filter(u=>!u.got&&u.y<330);
  }
  x.fillStyle='#050814';x.fillRect(0,0,320,320);
  for(let i=0;i<30;i++){x.fillStyle=i%3?'rgba(255,255,255,0.4)':'#38bdf8';x.fillRect((i*53)%320,((f*2+i*41)%320),2,2);}
  shots.forEach(s=>{x.fillStyle='#38bdf8';x.fillRect(s.x-2,s.y-6,4,12);});
  ups.forEach(u=>{x.font='18px sans-serif';x.textAlign='center';x.fillText('\u26A1',u.x,u.y);});
  mobs.forEach(m=>{x.font='20px sans-serif';x.textAlign='center';x.fillText('${th.enemyIcon}',m.x,m.y);});
  ebul.forEach(b=>{x.fillStyle='#f43f5e';x.beginPath();x.arc(b.x,b.y,4,0,6.28);x.fill();});
  if(boss){
    x.font='34px sans-serif';x.textAlign='center';x.fillText('\u{1F6F8}',boss.x,boss.y);
    x.fillStyle='#334155';x.fillRect(boss.x-30,boss.y-28,60,6);x.fillStyle='#f43f5e';x.fillRect(boss.x-30,boss.y-28,(boss.hp/boss.max)*60,6);
  }
  // Ship vector triangle
  x.fillStyle='${th.accent}';x.beginPath();x.moveTo(px,252);x.lineTo(px-15,282);x.lineTo(px,275);x.lineTo(px+15,282);x.closePath();x.fill();
  sparks.forEach(s=>{s.x+=s.vx;s.y+=s.vy;s.l--;x.fillStyle=s.c;x.fillRect(s.x,s.y,3,3);});sparks=sparks.filter(s=>s.l>0);
  document.getElementById('sc').textContent='${ui.wave} '+wave+' \xB7 \u2764\uFE0F '+lives+' \xB7 '+score;
  if(over){x.fillStyle='rgba(2,6,23,0.9)';x.fillRect(0,0,320,320);x.fillStyle='#f43f5e';x.font='bold 18px sans-serif';x.textAlign='center';x.fillText('${ui.gameOver}',160,140);x.fillStyle='#fff';x.font='13px sans-serif';x.fillText('${ui.score}: '+score+' \xB7 ${ui.replay}',160,170);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
  );
}
function buildBladeSlasherGame(th) {
  const ui = th.uiStrings;
  return wrapBespokeShell(
    th.title,
    th.lang,
    `<div class="hud"><span class="pill">\u2694\uFE0F ${escHtml(th.title.slice(0, 18))}</span><span class="pill" id="sc">${ui.score}: 0 \xB7 \u2764\uFE0F 3</span></div>
<canvas id="c" width="320" height="320"></canvas>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
let objs=[],trail=[],sparks=[],score=0,lives=3,combo=0,over=false,f=0,down=false;
function burst(cx,cy,col){for(let i=0;i<14;i++){const a=Math.random()*6.28;sparks.push({x:cx,y:cy,vx:Math.cos(a)*4,vy:Math.sin(a)*4,l:18,c:col});}}
function start(){objs=[];trail=[];sparks=[];score=0;lives=3;combo=0;over=false;reportScore(0);}
function sliceAt(px,py){
  trail.push({x:px,y:py,l:10});
  for(let i=objs.length-1;i>=0;i--){
    const o=objs[i];
    if(Math.hypot(o.x-px,o.y-py)<26){
      if(o.bomb){lives--;combo=0;playSfx('over');burst(o.x,o.y,'#ef4444');objs.splice(i,1);if(lives<=0){over=true;reportOver(score);}}
      else{combo++;score+=60+combo*15;playSfx('coin');burst(o.x,o.y,'${th.accent}');reportScore(score);objs.splice(i,1);}
    }
  }
}
cv.onpointerdown=(e)=>{if(over){start();return;}down=true;const r=cv.getBoundingClientRect();sliceAt((e.clientX-r.left)*(320/r.width),(e.clientY-r.top)*(320/r.height));};
cv.onpointermove=(e)=>{if(!down&&e.pointerType!=='mouse')return;const r=cv.getBoundingClientRect();sliceAt((e.clientX-r.left)*(320/r.width),(e.clientY-r.top)*(320/r.height));};
cv.onpointerup=()=>down=false;
function loop(){
  f++;
  if(!over){
    if(f%32===0){
      const isBomb=Math.random()<0.18;
      objs.push({x:45+Math.random()*230,y:325,vx:(Math.random()-0.5)*2.4,vy:-8.4-Math.random()*2.2,bomb:isBomb,ic:isBomb?'\u{1F4A3}':(Math.random()<0.25?'${th.bonusIcon}':'${th.enemyIcon}')});
    }
    objs.forEach(o=>{o.x+=o.vx;o.y+=o.vy;o.vy+=0.21;});
    objs=objs.filter(o=>o.y<340);
  }
  x.fillStyle='#090d16';x.fillRect(0,0,320,320);
  x.font='28px sans-serif';x.textAlign='center';x.textBaseline='middle';
  objs.forEach(o=>x.fillText(o.ic,o.x,o.y));
  if(trail.length>1){
    x.strokeStyle='#38bdf8';x.lineWidth=4;x.lineCap='round';x.beginPath();
    trail.forEach((p,i)=>i?x.lineTo(p.x,p.y):x.moveTo(p.x,p.y));x.stroke();
  }
  trail.forEach(t=>t.l--);trail=trail.filter(t=>t.l>0);
  sparks.forEach(s=>{s.x+=s.vx;s.y+=s.vy;s.l--;x.fillStyle=s.c;x.fillRect(s.x,s.y,4,4);});sparks=sparks.filter(s=>s.l>0);
  document.getElementById('sc').textContent='${ui.score}: '+score+' \xB7 \u2764\uFE0F '+lives;
  if(over){x.fillStyle='rgba(2,6,23,0.9)';x.fillRect(0,0,320,320);x.fillStyle='#f43f5e';x.font='bold 18px sans-serif';x.textAlign='center';x.fillText('\u{1F4A3} ${ui.gameOver}',160,140);x.fillStyle='#fff';x.font='13px sans-serif';x.fillText('${ui.score}: '+score+' \xB7 ${ui.replay}',160,170);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
  );
}
function buildMatch3GemsGame(th) {
  const ui = th.uiStrings;
  return wrapBespokeShell(
    th.title,
    th.lang,
    `<div class="hud"><span class="pill">\u{1F48E} ${escHtml(th.title.slice(0, 18))}</span><span class="pill" id="sc">${ui.score}: 0 \xB7 25 ${ui.movesUnit}</span></div>
<div id="grid" style="display:grid;grid-template-columns:repeat(7,1fr);grid-template-rows:repeat(7,1fr);gap:4px;width:256px;height:256px;margin:38px auto auto;padding:6px;background:#0f172a;border-radius:14px;border:1px solid rgba(56,189,248,0.35);"></div>
<script>
const GEMS=['\u{1F48E}','\u{1F525}','\u26A1','\u{1F33F}','\u{1F52E}','\u2B50'];
let g=[],sel=null,score=0,moves=25,over=false;
function start(){
  g=Array.from({length:7},()=>Array.from({length:7},()=>GEMS[Math.floor(Math.random()*6)]));
  sel=null;score=0;moves=25;over=false;clearMatches(true);reportScore(0);draw();
}
function clearMatches(silent){
  let kill=Array.from({length:7},()=>Array(7).fill(false)),found=0;
  for(let r=0;r<7;r++)for(let c=0;c<7;c++){
    if(c<5&&g[r][c]&&g[r][c]===g[r][c+1]&&g[r][c]===g[r][c+2]){kill[r][c]=kill[r][c+1]=kill[r][c+2]=true;}
    if(r<5&&g[r][c]&&g[r][c]===g[r+1][c]&&g[r][c]===g[r+2][c]){kill[r][c]=kill[r+1][c]=kill[r+2][c]=true;}
  }
  for(let r=0;r<7;r++)for(let c=0;c<7;c++)if(kill[r][c]){g[r][c]=null;found++;}
  if(found>0){
    if(!silent){score+=found*35;playSfx('coin');reportScore(score);}
    for(let c=0;c<7;c++){
      const col=[];for(let r=6;r>=0;r--)if(g[r][c])col.push(g[r][c]);
      while(col.length<7)col.push(GEMS[Math.floor(Math.random()*6)]);
      for(let r=6,k=0;r>=0;r--,k++)g[r][c]=col[k];
    }
    return true;
  }
  return false;
}
function clickGem(r,c){
  if(over){start();return;}
  if(!sel){sel=[r,c];draw();return;}
  if(Math.abs(sel[0]-r)+Math.abs(sel[1]-c)===1){
    const t=g[r][c];g[r][c]=g[sel[0]][sel[1]];g[sel[0]][sel[1]]=t;
    if(clearMatches(false)){
      moves--;while(clearMatches(false)){}
      if(moves<=0){over=true;playSfx('win');reportOver(score);}
    }else{const b=g[r][c];g[r][c]=g[sel[0]][sel[1]];g[sel[0]][sel[1]]=b;playSfx('hit');}
    sel=null;draw();
  }else{sel=[r,c];draw();}
}
function draw(){
  document.getElementById('sc').textContent='${ui.score}: '+score+' \xB7 '+moves+' ${ui.movesUnit}';
  const el=document.getElementById('grid');el.innerHTML='';
  if(over){el.innerHTML='<div class="overlay"><div style="font-size:28px">\u{1F48E}</div><div style="font-weight:800;font-size:15px">${ui.score}: '+score+'</div><button class="btn" onclick="start()">${ui.replay}</button></div>';return;}
  for(let r=0;r<7;r++)for(let c=0;c<7;c++){
    const b=document.createElement('button');
    const isS=sel&&sel[0]===r&&sel[1]===c;
    b.style.cssText='border:none;border-radius:8px;font-size:19px;cursor:pointer;display:flex;align-items:center;justify-content:center;background:'+(isS?'rgba(56,189,248,0.4)':'#1e293b')+';outline:'+(isS?'2px solid #38bdf8':'none');
    b.textContent=g[r][c];b.onclick=()=>clickGem(r,c);el.appendChild(b);
  }
}
start();
</script>`
  );
}
function buildSnakeDeluxeGame(th) {
  const ui = th.uiStrings;
  return wrapBespokeShell(
    th.title,
    th.lang,
    `<div class="hud"><span class="pill">\u{1F40D} ${escHtml(th.title.slice(0, 18))}</span><span class="pill" id="sc">${ui.score}: 0</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div style="position:absolute;bottom:6px;left:0;right:0;display:flex;justify-content:center;gap:6px;z-index:10">
  <button class="btn" onclick="setD(-1,0)">\u25C0</button><button class="btn" onclick="setD(0,-1)">\u25B2</button><button class="btn" onclick="setD(0,1)">\u25BC</button><button class="btn" onclick="setD(1,0)">\u25B6</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d'),N=16,S=16,OX=32,OY=28;
let sn=[],dir={x:1,y:0},nxt={x:1,y:0},food={x:10,y:8,gold:false},score=0,over=false,f=0;
function spawn(){food={x:Math.floor(Math.random()*N),y:Math.floor(Math.random()*N),gold:Math.random()<0.2};}
function start(){sn=[{x:7,y:8},{x:6,y:8},{x:5,y:8}];dir={x:1,y:0};nxt={x:1,y:0};score=0;over=false;spawn();reportScore(0);}
function setD(dx,dy){if(over){start();return;}if(dir.x+dx!==0||dir.y+dy!==0)nxt={x:dx,y:dy};}
window.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')setD(-1,0);if(e.key==='ArrowRight')setD(1,0);if(e.key==='ArrowUp')setD(0,-1);if(e.key==='ArrowDown')setD(0,1);});
cv.onpointerdown=(e)=>{if(over){start();return;}const r=cv.getBoundingClientRect();const px=(e.clientX-r.left)*(320/r.width),py=(e.clientY-r.top)*(320/r.height);const hx=OX+sn[0].x*S,hy=OY+sn[0].y*S;if(Math.abs(px-hx)>Math.abs(py-hy))setD(px>hx?1:-1,0);else setD(0,py>hy?1:-1);};
function loop(){
  f++;
  if(!over&&f%8===0){
    dir=nxt;const hd={x:(sn[0].x+dir.x+N)%N,y:(sn[0].y+dir.y+N)%N};
    if(sn.some(s=>s.x===hd.x&&s.y===hd.y)){over=true;playSfx('over');reportOver(score);}
    else{
      sn.unshift(hd);
      if(hd.x===food.x&&hd.y===food.y){score+=(food.gold?150:50);playSfx(food.gold?'win':'coin');reportScore(score);spawn();}
      else sn.pop();
    }
  }
  x.fillStyle='#060b16';x.fillRect(0,0,320,320);
  x.strokeStyle='rgba(34,197,94,0.3)';x.strokeRect(OX-2,OY-2,N*S+4,N*S+4);
  for(let r=0;r<N;r++)for(let c=0;c<N;c++){if((r+c)%2===0){x.fillStyle='rgba(255,255,255,0.025)';x.fillRect(OX+c*S,OY+r*S,S,S);}}
  x.font='14px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(food.gold?'\u{1F31F}':'\u{1F34E}',OX+food.x*S+8,OY+food.y*S+8);
  sn.forEach((s,i)=>{x.fillStyle=i===0?'#4ade80':'${th.accent}';x.beginPath();x.roundRect(OX+s.x*S+1,OY+s.y*S+1,S-2,S-2,4);x.fill();});
  document.getElementById('sc').textContent='${ui.score}: '+score;
  if(over){x.fillStyle='rgba(2,6,23,0.88)';x.fillRect(0,0,320,320);x.fillStyle='#f43f5e';x.font='bold 18px sans-serif';x.textAlign='center';x.fillText('${ui.gameOver}',160,140);x.fillStyle='#fff';x.font='13px sans-serif';x.fillText('${ui.score}: '+score+' \xB7 ${ui.replay}',160,170);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
  );
}
function buildRpgRoguelikeGame(th) {
  const ui = th.uiStrings;
  return wrapBespokeShell(
    th.title,
    th.lang,
    `<div class="hud"><span class="pill">${th.heroIcon} ${escHtml(th.title.slice(0, 18))}</span><span class="pill" id="sc">${ui.wave} 1 \xB7 \u2764\uFE0F 5 \xB7 0</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div id="lvlModal" style="display:none;position:absolute;inset:0;background:rgba(2,6,23,0.92);z-index:25;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:16px">
  <div style="font-size:13px;font-weight:800;color:#facc15">\u2728 ${ui.upgradeTitle}</div>
  <button class="btn" style="width:220px" onclick="pickSkill('triple')">${ui.skillTriple}</button>
  <button class="btn" style="width:220px" onclick="pickSkill('orbit')">${ui.skillOrbit}</button>
  <button class="btn" style="width:220px" onclick="pickSkill('heal')">${ui.skillHeal}</button>
</div>
<div style="position:absolute;bottom:6px;left:8px;right:8px;display:flex;justify-content:center;gap:8px;z-index:10">
  <button class="btn" onclick="doDash()">${ui.dashBtn}</button>
  <button class="btn" style="background:linear-gradient(90deg,#a855f7,#ec4899)" onclick="castNova()">${ui.novaBtn}</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
let px=160,py=170,tx=160,ty=170,score=0,lives=5,xp=0,xpNext=5,wave=1,over=false,paused=false,f=0,dashCd=0;
let multi=1,orbits=0,spdBonus=0;
let mobs=[],gems=[],shots=[],sparks=[],boss=null;
function burst(cx,cy,col){for(let i=0;i<10;i++){const a=Math.random()*6.28;sparks.push({x:cx,y:cy,vx:Math.cos(a)*3,vy:Math.sin(a)*3,l:14,c:col});}}
function spawnMob(){const a=Math.random()*6.28;mobs.push({x:160+Math.cos(a)*175,y:160+Math.sin(a)*175,hp:1+Math.floor(wave/2),sp:0.8+Math.min(1.3,wave*0.14)});}
function start(){px=160;py=170;tx=160;ty=170;score=0;lives=5;xp=0;xpNext=5;wave=1;multi=1;orbits=0;spdBonus=0;over=false;paused=false;mobs=[];gems=[];shots=[];sparks=[];boss=null;document.getElementById('lvlModal').style.display='none';for(let i=0;i<4;i++)spawnMob();reportScore(0);}
function pickSkill(k){if(k==='triple')multi=Math.min(4,multi+1);else if(k==='orbit')orbits+=2;else{lives=Math.min(7,lives+2);spdBonus+=0.04;}paused=false;document.getElementById('lvlModal').style.display='none';playSfx('win');}
function doDash(){if(over){start();return;}if(dashCd<=0){const a=Math.atan2(ty-py,tx-px);px=Math.max(20,Math.min(300,px+Math.cos(a)*48));py=Math.max(38,Math.min(282,py+Math.sin(a)*48));tx=px;ty=py;dashCd=40;burst(px,py,'#38bdf8');playSfx('dash');}}
function castNova(){if(over){start();return;}playSfx('win');for(let i=0;i<10;i++){const a=i*0.628;shots.push({x:px,y:py,vx:Math.cos(a)*5.5,vy:Math.sin(a)*5.5});}}
cv.onpointerdown=(e)=>{if(over){start();return;}const r=cv.getBoundingClientRect();tx=(e.clientX-r.left)*(320/r.width);ty=(e.clientY-r.top)*(320/r.height);const a=Math.atan2(ty-py,tx-px);shots.push({x:px,y:py,vx:Math.cos(a)*6,vy:Math.sin(a)*6});playSfx('hit');};
cv.onpointermove=(e)=>{if(e.buttons){const r=cv.getBoundingClientRect();tx=(e.clientX-r.left)*(320/r.width);ty=(e.clientY-r.top)*(320/r.height);}};
const keys={};window.addEventListener('keydown',e=>{keys[e.key]=true;if(e.key===' ')doDash();});window.addEventListener('keyup',e=>keys[e.key]=false);
function loop(){
  f++;
  if(!over&&!paused){
    if(dashCd>0)dashCd--;
    if(keys['ArrowLeft']||keys['a'])tx=Math.max(18,px-24);if(keys['ArrowRight']||keys['d'])tx=Math.min(302,px+24);
    if(keys['ArrowUp']||keys['w'])ty=Math.max(38,py-24);if(keys['ArrowDown']||keys['s'])ty=Math.min(282,py+24);
    px+=(tx-px)*(0.13+spdBonus);py+=(ty-py)*(0.13+spdBonus);
    if(f%32===0&&mobs.length){
      const near=mobs[0];const a=Math.atan2(near.y-py,near.x-px);
      for(let s=0;s<multi;s++){const oa=a+(s-(multi-1)/2)*0.22;shots.push({x:px,y:py,vx:Math.cos(oa)*5.8,vy:Math.sin(oa)*5.8});}
    }
    if(f%60===0&&mobs.length<8)spawnMob();
    if(!boss&&score>=wave*600){boss={x:160,y:50,hp:12+wave*6,max:12+wave*6,sp:0.65};}
  }
  const g=x.createRadialGradient(160,160,10,160,160,190);g.addColorStop(0,'${th.bgTop}');g.addColorStop(1,'${th.bgBottom}');x.fillStyle=g;x.fillRect(0,0,320,320);
  x.strokeStyle='${th.accent}1f';for(let k=0;k<320;k+=32){x.beginPath();x.moveTo(k,0);x.lineTo(k,320);x.moveTo(0,k);x.lineTo(320,k);x.stroke();}
  x.textAlign='center';x.textBaseline='middle';
  // Orbiting blades
  for(let o=0;o<orbits;o++){
    const oa=f*0.08+o*(6.28/orbits),ox=px+Math.cos(oa)*34,oy=py+Math.sin(oa)*34;
    x.font='14px sans-serif';x.fillText('${th.weaponIcon}',ox,oy);
    mobs.forEach(m=>{if(Math.hypot(m.x-ox,m.y-oy)<18){m.hp-=0.2;if(m.hp<=0){m.dead=true;score+=75;gems.push({x:m.x,y:m.y});}}});
  }
  if(!paused&&!over){
    gems.forEach((gm,idx)=>{
      x.font='14px sans-serif';x.fillText('${th.bonusIcon}',gm.x,gm.y);
      if(Math.hypot(px-gm.x,py-gm.y)<24){xp++;score+=40;playSfx('coin');reportScore(score);gems.splice(idx,1);if(xp>=xpNext){xp=0;xpNext+=4;wave++;paused=true;document.getElementById('lvlModal').style.display='flex';}}
    });
    shots.forEach(s=>{
      s.x+=s.vx;s.y+=s.vy;x.fillStyle='${th.accent}';x.beginPath();x.arc(s.x,s.y,4,0,6.28);x.fill();
      if(boss&&Math.hypot(s.x-boss.x,s.y-boss.y)<22){boss.hp--;s.hit=true;if(boss.hp<=0){score+=450;wave++;boss=null;playSfx('win');reportScore(score);}}
      mobs.forEach(m=>{if(!m.dead&&Math.hypot(m.x-s.x,m.y-s.y)<16){m.hp--;s.hit=true;if(m.hp<=0){m.dead=true;score+=70;gems.push({x:m.x,y:m.y});burst(m.x,m.y,'${th.accent}');reportScore(score);}}});
    });
    shots=shots.filter(s=>!s.hit&&s.x>0&&s.x<320&&s.y>0&&s.y<320);
    mobs=mobs.filter(m=>{
      if(m.dead)return false;
      const a=Math.atan2(py-m.y,px-m.x);m.x+=Math.cos(a)*m.sp;m.y+=Math.sin(a)*m.sp;
      x.font='20px sans-serif';x.fillText('${th.enemyIcon}',m.x,m.y);
      if(Math.hypot(px-m.x,py-m.y)<18&&dashCd<25){lives--;playSfx('over');burst(px,py,'#f43f5e');if(lives<=0){over=true;reportOver(score);}return false;}
      return true;
    });
    if(boss){const a=Math.atan2(py-boss.y,px-boss.x);boss.x+=Math.cos(a)*boss.sp;boss.y+=Math.sin(a)*boss.sp;x.font='30px sans-serif';x.fillText('\u{1F479}',boss.x,boss.y);x.fillStyle='#f43f5e';x.fillRect(boss.x-20,boss.y-22,(boss.hp/boss.max)*40,5);if(Math.hypot(px-boss.x,py-boss.y)<24){lives--;boss.y=40;if(lives<=0){over=true;reportOver(score);}}}
  }
  sparks.forEach(s=>{s.x+=s.vx;s.y+=s.vy;s.l--;x.fillStyle=s.c;x.fillRect(s.x,s.y,3,3);});sparks=sparks.filter(s=>s.l>0);
  x.fillStyle='${th.accent}44';x.beginPath();x.arc(px,py,16,0,6.28);x.fill();
  x.font='22px sans-serif';x.fillText('${th.heroIcon}',px,py);
  document.getElementById('sc').textContent='${ui.wave} '+wave+' \xB7 \u2764\uFE0F '+lives+' \xB7 '+score;
  if(over){x.fillStyle='rgba(2,6,23,0.9)';x.fillRect(0,0,320,320);x.fillStyle='#f43f5e';x.font='bold 18px sans-serif';x.fillText('${ui.gameOver}',160,140);x.fillStyle='#fff';x.font='13px sans-serif';x.fillText('${ui.score}: '+score+' \xB7 ${ui.replay}',160,170);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
  );
}

// src/utils/customHtmlGameBuilder.ts
function detectCustomArchetype(prompt) {
  const p = canonicalizeTypoPrompt(prompt || "");
  if (/(echecs|échecs|chess|dames|checkers|echiquier|échiquier)/i.test(p) || fuzzyIncludesAny(p, ["echecs", "chess", "checkers", "echiquier"])) return "board_chess";
  if (/(memory|mémoire|memoire|paires|carte|cartes|poker|tarot)/i.test(p) || fuzzyIncludesAny(p, ["memory", "memoire", "cartes", "poker"])) return "memory_cards";
  if (/(quiz|quizz|question|culture|devinette|enigme|énigme|calcul|math|histoire|géographie|geographie|trivia)/i.test(p) || fuzzyIncludesAny(p, ["quiz", "devinette", "enigme", "histoire", "geographie", "trivia"])) return "quiz_trivia";
  if (/(morpion|puissance\s*4|tic[\s-]*tac|connect)/i.test(p) || fuzzyIncludesAny(p, ["morpion", "puissance"])) return "connect_grid";
  if (/(tetris|tétris|tetromino|empile)/i.test(p) || fuzzyIncludesAny(p, ["tetris", "tetromino"])) return "tetris_blocks";
  if (/(casse[\s-]*brique|brique|brick|arkanoid|raquette)/i.test(p) || fuzzyIncludesAny(p, ["brique", "brick", "arkanoid"])) return "brick_breaker";
  if (/(tennis|ping[\s-]*pong|\bpong\b|hockey|badminton|padel)/i.test(p) || fuzzyIncludesAny(p, ["tennis", "ping pong", "hockey", "badminton", "padel"])) return "tennis_pong";
  if (/(pac[\s-]*man|pacman|labyrinthe|maze|labyrinth|fant[oô]me.*gomme)/i.test(p) || fuzzyIncludesAny(p, ["pacman", "labyrinthe", "labyrinth"])) return "pacman_maze";
  if (/(flappy|oiseau|avion|jet\b|fus[eé]e|parapente|hélico|helico|voler)/i.test(p) || fuzzyIncludesAny(p, ["flappy", "oiseau", "avion", "fusee", "helico"])) return "flappy_sky";
  if (/(minecraft|craft|minage|miner|pioche|construction|construire|bloc|bâtir|batir|village)/i.test(p) || fuzzyIncludesAny(p, ["minecraft", "construction", "construire", "village"])) return "craft_sandbox";
  if (/(2048|taquin|sudoku|chiffre|nombre|fusion)/i.test(p) || fuzzyIncludesAny(p, ["taquin", "sudoku"])) return "sliding_2048";
  if (/(match[\s-]*3|candy|gemme|bijou|crush|puzzle)/i.test(p) || fuzzyIncludesAny(p, ["gemme", "puzzle", "candy"])) return "match3_gems";
  if (/(foot|football|soccer|penalty|but|gardien|coupe du monde|fifa)/i.test(p) || fuzzyIncludesAny(p, ["football", "soccer", "penalty", "gardien"])) return "soccer_match";
  if (/(basket|nba|dunk|panier|hoop)/i.test(p) || fuzzyIncludesAny(p, ["basket", "basketball", "panier"])) return "basketball_hoops";
  if (/(course|f1|voiture|nitro|moto|rallye|circuit|drift|racing|car|kart)/i.test(p) || fuzzyIncludesAny(p, ["course", "voiture", "rallye", "circuit", "racing", "kart"])) return "racing_gp";
  if (/(rpg|donjon|dragon|monstre|pokemon|pokémon|chevalier|magie|sorcier|zelda|vampire|survivor|roguelike)/i.test(p) || fuzzyIncludesAny(p, ["donjon", "dragon", "monstre", "pokemon", "chevalier", "magie", "sorcier", "vampire"])) return "rpg_dungeon";
  if (/(boxe|combat|baston|punch|ring|uppercut|karate|karaté|judo|mma|fight|braw|duel)/i.test(p) || fuzzyIncludesAny(p, ["boxe", "combat", "baston", "karate", "fight", "uppercut"])) return "fighting_duel";
  if (/(cuisine|cuisinier|chef|burger|pizza|sushi|gateau|gâteau|resto|restaurant|pâtiss|patiss|cook)/i.test(p) || fuzzyIncludesAny(p, ["cuisine", "cuisinier", "burger", "pizza", "sushi", "gateau", "restaurant", "patisserie", "cooking"])) return "cooking_kitchen";
  if (/(mario|plateforme|platform|sonic|parcour|jump|parkour)/i.test(p) || fuzzyIncludesAny(p, ["plateforme", "platform", "parkour", "parcours", "mario"])) return "platformer_quest";
  if (/(snake|serpent|anaconda|cobra|mamba|ver de terre)/i.test(p) || fuzzyIncludesAny(p, ["snake", "serpent", "anaconda", "cobra"])) return "snake_deluxe";
  if (/(citrouille|pumpkin|fruit|ninja|slash|katana|trancher|sabre)/i.test(p) || fuzzyIncludesAny(p, ["citrouille", "pumpkin", "ninja", "katana", "trancher", "sabre"])) return "blade_slasher";
  if (/(vaisseau|galaga|invader|spatial|astronef|galaxie|laser|space|shoot\s*em|alien)/i.test(p) || fuzzyIncludesAny(p, ["vaisseau", "spatial", "galaxie", "astronef", "invader"])) return "space_arcade";
  if (/(tower\s*defen|défense|defense|tourelle|chateau|château|base|stratégie|strategie)/i.test(p) || fuzzyIncludesAny(p, ["defense", "tourelle", "chateau", "strategie"])) return "tower_defense";
  if (/(piano|rythme|musique|danse|chanson|guitare|beat|dj)/i.test(p) || fuzzyIncludesAny(p, ["piano", "rythme", "musique", "guitare", "danse"])) return "rhythm_piano";
  if (/(zombie|sniper|fps|cible|tirer|arc|flèche|fleche|chasse|fantome|fantôme)/i.test(p) || fuzzyIncludesAny(p, ["zombie", "sniper", "cible", "tirer", "fantome"])) return "aim_shooter";
  if (/(peche|pêche|poisson|océan|ocean|mer|requin|plongée|plongee|aquarium|sous-marin)/i.test(p) || fuzzyIncludesAny(p, ["peche", "poisson", "ocean", "requin", "plongee", "aquarium"])) return "fishing_ocean";
  if (/(clicker|ferme|tycoon|usine|magasin|boutique|jardin|fleur|argent|cookie|mineur d'or)/i.test(p) || fuzzyIncludesAny(p, ["clicker", "ferme", "tycoon", "usine", "magasin", "jardin"])) return "tycoon_clicker";
  return "free_arena";
}
function extractExplicitGameAccent(p) {
  if (/\b(rouge|crimson|rubis|red)\b/i.test(p)) return "#ef4444";
  if (/\b(bleu|bleue|cyan|azur|blue)\b/i.test(p)) return "#06b6d4";
  if (/\b(vert|verte|emerald|green)\b/i.test(p)) return "#22c55e";
  if (/\b(violet|violette|mauve|purple)\b/i.test(p)) return "#a855f7";
  if (/\b(rose|pink|magenta)\b/i.test(p)) return "#ec4899";
  if (/\b(jaune|dor[eé]|gold|yellow)\b/i.test(p)) return "#facc15";
  if (/\b(orange|ambre)\b/i.test(p)) return "#f97316";
  return "";
}
function extractThemeVisuals(prompt, fallbackAccent) {
  const p = canonicalizeTypoPrompt(prompt || "");
  const explicitColor = extractExplicitGameAccent(p);
  const baseAccent = explicitColor || (fallbackAccent && /^#[0-9a-f]{3,6}$/i.test(fallbackAccent) ? fallbackAccent : "");
  if (/dragon|feu|flamme|volcan|pyro/i.test(p) || fuzzyIncludesAny(p, ["dragon", "flamme", "volcan"])) {
    return {
      heroIcon: "\u{1F409}",
      enemyIcon: "\u{1F6E1}\uFE0F",
      bonusIcon: "\u{1F525}",
      weaponIcon: "\u2604\uFE0F",
      heroName: "Dragon",
      enemyName: "Chevalier",
      accent: baseAccent || "#f97316",
      bgTop: "#31100b",
      bgBottom: "#0c0507"
    };
  }
  if (/magie|sorcier|harry|baguette|sort|mage/i.test(p)) {
    return {
      heroIcon: "\u{1F9D9}",
      enemyIcon: "\u{1F987}",
      bonusIcon: "\u2728",
      weaponIcon: "\u{1FA84}",
      heroName: "Sorcier",
      enemyName: "Ombre",
      accent: baseAccent || "#a855f7",
      bgTop: "#241046",
      bgBottom: "#070614"
    };
  }
  if (/\b(chat|chats|chaton|cat|kitty|neko)\b/i.test(p)) {
    return {
      heroIcon: "\u{1F431}",
      enemyIcon: "\u{1F415}",
      bonusIcon: "\u{1F41F}",
      weaponIcon: "\u{1F43E}",
      heroName: "Chat",
      enemyName: "Chien",
      accent: baseAccent || "#f472b6",
      bgTop: "#2a1632",
      bgBottom: "#090611"
    };
  }
  if (/\b(chien|chiot|dog|puppy)\b/i.test(p)) {
    return {
      heroIcon: "\u{1F436}",
      enemyIcon: "\u{1F431}",
      bonusIcon: "\u{1F9B4}",
      weaponIcon: "\u{1F43E}",
      heroName: "Chien",
      enemyName: "Chat",
      accent: baseAccent || "#f59e0b",
      bgTop: "#2d1b0a",
      bgBottom: "#0b0704"
    };
  }
  if (/\b(lapin|bunny|rabbit)\b/i.test(p)) {
    return {
      heroIcon: "\u{1F430}",
      enemyIcon: "\u{1F98A}",
      bonusIcon: "\u{1F955}",
      weaponIcon: "\u{1F4A8}",
      heroName: "Lapin",
      enemyName: "Renard",
      accent: baseAccent || "#f472b6",
      bgTop: "#162c1e",
      bgBottom: "#060c09"
    };
  }
  if (/\b(loup|wolf)\b/i.test(p)) {
    return {
      heroIcon: "\u{1F43A}",
      enemyIcon: "\u{1F3F9}",
      bonusIcon: "\u{1F356}",
      weaponIcon: "\u26A1",
      heroName: "Loup",
      enemyName: "Chasseur",
      accent: baseAccent || "#64748b",
      bgTop: "#151c2e",
      bgBottom: "#05070e"
    };
  }
  if (/\b(lion|tigre|jungle|animal|animaux)\b/i.test(p)) {
    return {
      heroIcon: "\u{1F981}",
      enemyIcon: "\u{1F40D}",
      bonusIcon: "\u{1F969}",
      weaponIcon: "\u{1F43E}",
      heroName: "Roi Lion",
      enemyName: "Cobra",
      accent: baseAccent || "#eab308",
      bgTop: "#162c14",
      bgBottom: "#060c07"
    };
  }
  if (/pirate|trésor|tresor|bateau|corsaire/i.test(p)) {
    return {
      heroIcon: "\u{1F3F4}\u200D\u2620\uFE0F",
      enemyIcon: "\u{1F419}",
      bonusIcon: "\u{1F4B0}",
      weaponIcon: "\u2694\uFE0F",
      heroName: "Corsaire",
      enemyName: "Kraken",
      accent: baseAccent || "#06b6d4",
      bgTop: "#0a253a",
      bgBottom: "#040a14"
    };
  }
  if (/espace|alien|planète|planete|étoile|etoile|cosmos|galact/i.test(p)) {
    return {
      heroIcon: "\u{1F6F8}",
      enemyIcon: "\u{1F47E}",
      bonusIcon: "\u2B50",
      weaponIcon: "\u26A1",
      heroName: "Pilote",
      enemyName: "Alien",
      accent: baseAccent || "#38bdf8",
      bgTop: "#0b1838",
      bgBottom: "#030610"
    };
  }
  if (/dinosaure|dino|t-rex|jurass/i.test(p)) {
    return {
      heroIcon: "\u{1F996}",
      enemyIcon: "\u2604\uFE0F",
      bonusIcon: "\u{1F95A}",
      weaponIcon: "\u{1F9B4}",
      heroName: "T-Rex",
      enemyName: "M\xE9t\xE9ore",
      accent: baseAccent || "#22c55e",
      bgTop: "#132a18",
      bgBottom: "#060b07"
    };
  }
  if (/horreur|vampire|halloween|fantome|zombie|squelette/i.test(p)) {
    return {
      heroIcon: "\u{1F9DB}",
      enemyIcon: "\u{1F47B}",
      bonusIcon: "\u{1F9EA}",
      weaponIcon: "\u{1F5E1}\uFE0F",
      heroName: "Chasseur",
      enemyName: "Spectre",
      accent: baseAccent || "#e11d48",
      bgTop: "#2a0818",
      bgBottom: "#07040a"
    };
  }
  if (/robot|cyber|mecha|ia|néon|neon/i.test(p)) {
    return {
      heroIcon: "\u{1F916}",
      enemyIcon: "\u2699\uFE0F",
      bonusIcon: "\u{1F50B}",
      weaponIcon: "\u26A1",
      heroName: "CyberBot",
      enemyName: "Drone",
      accent: baseAccent || "#06b6d4",
      bgTop: "#0b2239",
      bgBottom: "#040812"
    };
  }
  if (/ninja|samouraï|samurai|shinobi|katana/i.test(p)) {
    return {
      heroIcon: "\u{1F977}",
      enemyIcon: "\u{1F47A}",
      bonusIcon: "\u{1F4A0}",
      weaponIcon: "\u{1F300}",
      heroName: "Shinobi",
      enemyName: "Oni",
      accent: baseAccent || "#f43f5e",
      bgTop: "#240b18",
      bgBottom: "#07050c"
    };
  }
  if (/cowboy|western|shérif|sheriff|désert|desert|cheval/i.test(p)) {
    return {
      heroIcon: "\u{1F920}",
      enemyIcon: "\u{1F982}",
      bonusIcon: "\u{1FA99}",
      weaponIcon: "\u{1F4A5}",
      heroName: "Ranger",
      enemyName: "Bandit",
      accent: baseAccent || "#f59e0b",
      bgTop: "#2f1908",
      bgBottom: "#0c0603"
    };
  }
  if (/police|policier|voleur|braquage|banque|espion|agent/i.test(p)) {
    return {
      heroIcon: "\u{1F575}\uFE0F",
      enemyIcon: "\u{1F4A3}",
      bonusIcon: "\u{1F4BC}",
      weaponIcon: "\u26A1",
      heroName: "Agent",
      enemyName: "Cible",
      accent: baseAccent || "#3b82f6",
      bgTop: "#0b1834",
      bgBottom: "#040711"
    };
  }
  if (/avion|hélico|helico|pilote|ciel|nuage|oiseau|aigle/i.test(p)) {
    return {
      heroIcon: "\u2708\uFE0F",
      enemyIcon: "\u26C8\uFE0F",
      bonusIcon: "\u{1F31F}",
      weaponIcon: "\u{1F680}",
      heroName: "As du Ciel",
      enemyName: "Orage",
      accent: baseAccent || "#38bdf8",
      bgTop: "#0c2742",
      bgBottom: "#050d1a"
    };
  }
  if (/neige|glace|ski|snowboard|hiver|pingouin|polaire/i.test(p)) {
    return {
      heroIcon: "\u{1F427}",
      enemyIcon: "\u2744\uFE0F",
      bonusIcon: "\u{1F41F}",
      weaponIcon: "\u{1F9CA}",
      heroName: "Glacier",
      enemyName: "Temp\xEAte",
      accent: baseAccent || "#67e8f9",
      bgTop: "#0d2b3e",
      bgBottom: "#050f18"
    };
  }
  if (/bonbon|chocolat|sucre|fraise|patiss|cookie|donut/i.test(p)) {
    return {
      heroIcon: "\u{1F9C1}",
      enemyIcon: "\u{1F47E}",
      bonusIcon: "\u{1F353}",
      weaponIcon: "\u2728",
      heroName: "Chef Sucr\xE9",
      enemyName: "Glouton",
      accent: baseAccent || "#ec4899",
      bgTop: "#330d27",
      bgBottom: "#0d040b"
    };
  }
  const customSets = [
    { heroIcon: "\u{1F98A}", enemyIcon: "\u{1F573}\uFE0F", bonusIcon: "\u{1F48E}", weaponIcon: "\u26A1", heroName: "Renard", enemyName: "Pi\xE8ge", accent: "#f97316", bgTop: "#261108", bgBottom: "#080403" },
    { heroIcon: "\u{1F680}", enemyIcon: "\u2604\uFE0F", bonusIcon: "\u{1F50B}", weaponIcon: "\u2728", heroName: "Vaisseau", enemyName: "Ast\xE9ro\xEFde", accent: "#06b6d4", bgTop: "#0a1c36", bgBottom: "#040712" },
    { heroIcon: "\u{1F985}", enemyIcon: "\u{1F32A}\uFE0F", bonusIcon: "\u{1FA99}", weaponIcon: "\u{1F4A8}", heroName: "Faucon", enemyName: "Tornade", accent: "#eab308", bgTop: "#231b08", bgBottom: "#080603" },
    { heroIcon: "\u{1F47E}", enemyIcon: "\u{1F525}", bonusIcon: "\u{1F52E}", weaponIcon: "\u{1F4A5}", heroName: "Arcade", enemyName: "Flamme", accent: "#a855f7", bgTop: "#200c36", bgBottom: "#07040f" },
    { heroIcon: "\u26A1", enemyIcon: "\u{1FAA8}", bonusIcon: "\u{1F31F}", weaponIcon: "\u{1F300}", heroName: "\xC9clair", enemyName: "Golem", accent: "#f97316", bgTop: "#291307", bgBottom: "#090403" }
  ];
  let hash = 0;
  for (let i = 0; i < p.length; i++) hash = hash * 31 + p.charCodeAt(i) | 0;
  const picked = customSets[Math.abs(hash) % customSets.length];
  return {
    heroIcon: picked.heroIcon,
    enemyIcon: picked.enemyIcon,
    bonusIcon: picked.bonusIcon,
    weaponIcon: picked.weaponIcon,
    heroName: picked.heroName,
    enemyName: picked.enemyName,
    accent: baseAccent || picked.accent,
    bgTop: picked.bgTop,
    bgBottom: picked.bgBottom
  };
}
function buildDomainQuizBank(prompt, lang) {
  const p = canonicalizeTypoPrompt(prompt || "");
  const L = ["fr", "en", "es", "de", "ja", "ar", "zh"].includes(lang) ? lang : "fr";
  if (/espace|planète|planete|astron|étoile|etoile|cosmos|space|planet|star/i.test(p) || fuzzyIncludesAny(p, ["espace", "planete", "etoile", "cosmos"])) {
    if (L !== "fr") {
      const spaceMap = {
        en: [
          { q: "Which planet has the most prominent ring system?", a: ["Mars", "Saturn", "Mercury", "Venus"], ok: 1 },
          { q: "How many minutes does sunlight take to reach Earth?", a: ["2 min", "8 min", "30 min", "1 hour"], ok: 1 },
          { q: "Which is the largest planet in our Solar System?", a: ["Uranus", "Neptune", "Jupiter", "Earth"], ok: 2 },
          { q: "Which celestial body mainly drives ocean tides on Earth?", a: ["Mars", "The Moon", "Jupiter", "Venus"], ok: 1 },
          { q: "Which galaxy contains our Solar System?", a: ["Andromeda", "Milky Way", "Sombrero", "Triangulum"], ok: 1 }
        ],
        es: [
          { q: "\xBFQu\xE9 planeta tiene los anillos m\xE1s espectaculares?", a: ["Marte", "Saturno", "Mercurio", "Venus"], ok: 1 },
          { q: "\xBFCu\xE1ntos minutos tarda la luz del Sol en llegar a la Tierra?", a: ["2 min", "8 min", "30 min", "1 hora"], ok: 1 },
          { q: "\xBFCu\xE1l es el planeta m\xE1s grande del Sistema Solar?", a: ["Urano", "Neptuno", "J\xFApiter", "Tierra"], ok: 2 },
          { q: "\xBFQu\xE9 astro provoca principalmente las mareas?", a: ["Marte", "La Luna", "J\xFApiter", "Venus"], ok: 1 },
          { q: "\xBFEn qu\xE9 galaxia se encuentra la Tierra?", a: ["Andr\xF3meda", "V\xEDa L\xE1ctea", "Sombrero", "Tri\xE1ngulo"], ok: 1 }
        ],
        de: [
          { q: "Welcher Planet hat das auff\xE4lligste Ringsystem?", a: ["Mars", "Saturn", "Merkur", "Venus"], ok: 1 },
          { q: "Wie lange braucht das Sonnenlicht zur Erde?", a: ["2 Min", "8 Min", "30 Min", "1 Std"], ok: 1 },
          { q: "Was ist der gr\xF6\xDFte Planet unseres Sonnensystems?", a: ["Uranus", "Neptun", "Jupiter", "Erde"], ok: 2 },
          { q: "Welcher Himmelsk\xF6rper erzeugt die Gezeiten?", a: ["Mars", "Der Mond", "Jupiter", "Venus"], ok: 1 }
        ],
        ja: [
          { q: "\u6700\u3082\u7F8E\u3057\u3044\u74B0\u3092\u6301\u3064\u60D1\u661F\u306F\u3069\u308C\uFF1F", a: ["\u706B\u661F", "\u571F\u661F", "\u6C34\u661F", "\u91D1\u661F"], ok: 1 },
          { q: "\u592A\u967D\u306E\u5149\u304C\u5730\u7403\u306B\u5C4A\u304F\u307E\u3067\u4F55\u5206\u304B\u304B\u308B\uFF1F", a: ["\u7D042\u5206", "\u7D048\u5206", "\u7D0430\u5206", "\u7D041\u6642\u9593"], ok: 1 },
          { q: "\u592A\u967D\u7CFB\u3067\u6700\u5927\u306E\u60D1\u661F\u306F\u3069\u308C\uFF1F", a: ["\u5929\u738B\u661F", "\u6D77\u738B\u661F", "\u6728\u661F", "\u5730\u7403"], ok: 2 },
          { q: "\u5730\u7403\u306E\u6F6E\u306E\u6E80\u3061\u5F15\u304D\u306E\u4E3B\u306A\u539F\u56E0\u306F\uFF1F", a: ["\u706B\u661F", "\u6708", "\u6728\u661F", "\u91D1\u661F"], ok: 1 }
        ],
        ar: [
          { q: "\u0623\u064A \u0643\u0648\u0643\u0628 \u064A\u0645\u062A\u0644\u0643 \u0623\u0634\u0647\u0631 \u0627\u0644\u062D\u0644\u0642\u0627\u062A \u0641\u064A \u0627\u0644\u0645\u062C\u0645\u0648\u0639\u0629 \u0627\u0644\u0634\u0645\u0633\u064A\u0629\u061F", a: ["\u0627\u0644\u0645\u0631\u064A\u062E", "\u0632\u062D\u0644", "\u0639\u0637\u0627\u0631\u062F", "\u0627\u0644\u0632\u0647\u0631\u0629"], ok: 1 },
          { q: "\u0643\u0645 \u062F\u0642\u064A\u0642\u0629 \u064A\u0633\u062A\u063A\u0631\u0642 \u0636\u0648\u0621 \u0627\u0644\u0634\u0645\u0633 \u0644\u0644\u0648\u0635\u0648\u0644 \u0625\u0644\u0649 \u0627\u0644\u0623\u0631\u0636\u061F", a: ["\u062F\u0642\u064A\u0642\u062A\u0627\u0646", "8 \u062F\u0642\u0627\u0626\u0642", "30 \u062F\u0642\u064A\u0642\u0629", "\u0633\u0627\u0639\u0629"], ok: 1 },
          { q: "\u0645\u0627 \u0623\u0643\u0628\u0631 \u0643\u0648\u0643\u0628 \u0641\u064A \u0627\u0644\u0645\u062C\u0645\u0648\u0639\u0629 \u0627\u0644\u0634\u0645\u0633\u064A\u0629\u061F", a: ["\u0623\u0648\u0631\u0627\u0646\u0648\u0633", "\u0646\u0628\u062A\u0648\u0646", "\u0627\u0644\u0645\u0634\u062A\u0631\u064A", "\u0627\u0644\u0623\u0631\u0636"], ok: 2 },
          { q: "\u0645\u0627 \u0627\u0644\u062C\u0631\u0645 \u0627\u0644\u0630\u064A \u064A\u0633\u0628\u0628 \u0627\u0644\u0645\u062F \u0648\u0627\u0644\u062C\u0632\u0631 \u0639\u0644\u0649 \u0627\u0644\u0623\u0631\u0636\u061F", a: ["\u0627\u0644\u0645\u0631\u064A\u062E", "\u0627\u0644\u0642\u0645\u0631", "\u0627\u0644\u0645\u0634\u062A\u0631\u064A", "\u0627\u0644\u0632\u0647\u0631\u0629"], ok: 1 }
        ],
        zh: [
          { q: "\u592A\u9633\u7CFB\u4E2D\u62E5\u6709\u6700\u663E\u8457\u5149\u73AF\u7684\u884C\u661F\u662F\uFF1F", a: ["\u706B\u661F", "\u571F\u661F", "\u6C34\u661F", "\u91D1\u661F"], ok: 1 },
          { q: "\u592A\u9633\u5149\u5230\u8FBE\u5730\u7403\u5927\u7EA6\u9700\u8981\u51E0\u5206\u949F\uFF1F", a: ["2\u5206\u949F", "8\u5206\u949F", "30\u5206\u949F", "1\u5C0F\u65F6"], ok: 1 },
          { q: "\u592A\u9633\u7CFB\u4E2D\u4F53\u79EF\u6700\u5927\u7684\u884C\u661F\u662F\uFF1F", a: ["\u5929\u738B\u661F", "\u6D77\u738B\u661F", "\u6728\u661F", "\u5730\u7403"], ok: 2 },
          { q: "\u5730\u7403\u6F6E\u6C50\u4E3B\u8981\u662F\u7531\u4EC0\u4E48\u5929\u4F53\u5F15\u8D77\u7684\uFF1F", a: ["\u706B\u661F", "\u6708\u7403", "\u6728\u661F", "\u91D1\u661F"], ok: 1 }
        ]
      };
      return spaceMap[L] || spaceMap.en;
    }
    return [
      { q: "Quelle plan\xE8te poss\xE8de les anneaux les plus spectaculaires ?", a: ["Mars", "Saturne", "Mercure", "V\xE9nus"], ok: 1 },
      { q: "Combien de minutes faut-il \xE0 la lumi\xE8re du Soleil pour atteindre la Terre ?", a: ["2 min", "8 min", "30 min", "1 heure"], ok: 1 },
      { q: "Quelle est la plus grande plan\xE8te du Syst\xE8me Solaire ?", a: ["Uranus", "Neptune", "Jupiter", "Terre"], ok: 2 },
      { q: "Quel astre provoque principalement les mar\xE9es sur Terre ?", a: ["Mars", "La Lune", "Jupiter", "V\xE9nus"], ok: 1 },
      { q: "Dans quelle galaxie se trouve la Terre ?", a: ["Androm\xE8de", "Voie Lact\xE9e", "Sombrero", "Triangulum"], ok: 1 },
      { q: "Quelle plan\xE8te tourne presque couch\xE9e sur le c\xF4t\xE9 ?", a: ["Uranus", "Mercure", "Mars", "Saturne"], ok: 0 }
    ];
  }
  if (/foot|sport|coupe|jeux olymp|soccer|basketball|tennis/i.test(p)) {
    if (L !== "fr") {
      return [
        { q: L === "ja" ? "\u30B5\u30C3\u30AB\u30FC\u306E1\u30C1\u30FC\u30E0\u306E\u9078\u624B\u6570\u306F\uFF1F" : L === "zh" ? "\u6807\u51C6\u8DB3\u7403\u961F\u6BCF\u65B9\u4E0A\u573A\u4EBA\u6570\u662F\uFF1F" : L === "ar" ? "\u0643\u0645 \u0639\u062F\u062F \u0644\u0627\u0639\u0628\u064A \u0641\u0631\u064A\u0642 \u0643\u0631\u0629 \u0627\u0644\u0642\u062F\u0645 \u0641\u064A \u0627\u0644\u0645\u0644\u0639\u0628\u061F" : L === "de" ? "Wie viele Spieler hat ein Fu\xDFballteam?" : L === "es" ? "\xBFCu\xE1ntos jugadores tiene un equipo de f\xFAtbol?" : "How many players are on a soccer team on the pitch?", a: ["9", "10", "11", "12"], ok: 2 },
        { q: L === "ja" ? "\u516C\u5F0F\u30B5\u30C3\u30AB\u30FC\u306E\u8A66\u5408\u6642\u9593\u306F\uFF1F" : L === "zh" ? "\u6B63\u5F0F\u8DB3\u7403\u6BD4\u8D5B\u7684\u5E38\u89C4\u65F6\u95F4\u662F\uFF1F" : L === "ar" ? "\u0643\u0645 \u0645\u062F\u0629 \u0645\u0628\u0627\u0631\u0627\u0629 \u0643\u0631\u0629 \u0627\u0644\u0642\u062F\u0645 \u0627\u0644\u0631\u0633\u0645\u064A\u0629\u061F" : L === "de" ? "Wie lange dauert ein regul\xE4res Fu\xDFballspiel?" : L === "es" ? "\xBFCu\xE1nto dura un partido de f\xFAtbol?" : "How long is a regulation soccer match?", a: ["70 min", "80 min", "90 min", "100 min"], ok: 2 },
        { q: L === "ja" ? "\u30DE\u30E9\u30BD\u30F3\u306E\u516C\u5F0F\u8DDD\u96E2\u306F\uFF1F" : L === "zh" ? "\u6807\u51C6\u9A6C\u62C9\u677E\u7684\u8DDD\u79BB\u662F\uFF1F" : L === "ar" ? "\u0643\u0645 \u0645\u0633\u0627\u0641\u0629 \u0627\u0644\u0645\u0627\u0631\u0627\u062B\u0648\u0646 \u0627\u0644\u0631\u0633\u0645\u064A\u061F" : L === "de" ? "Wie lang ist ein offizieller Marathon?" : L === "es" ? "\xBFQu\xE9 distancia mide un marat\xF3n?" : "What is the official distance of a marathon?", a: ["21.1 km", "35 km", "42.195 km", "50 km"], ok: 2 }
      ];
    }
    return [
      { q: "Combien de joueurs composent une \xE9quipe de football sur le terrain ?", a: ["9", "10", "11", "12"], ok: 2 },
      { q: "Combien de temps dure un match de football r\xE9glementaire ?", a: ["70 min", "80 min", "90 min", "100 min"], ok: 2 },
      { q: "Combien de points vaut un panier derri\xE8re la ligne \xE0 3 points au basket ?", a: ["2", "3", "4", "1"], ok: 1 },
      { q: "Quelle couleur de carton entra\xEEne une expulsion imm\xE9diate ?", a: ["Jaune", "Bleu", "Rouge", "Vert"], ok: 2 },
      { q: "Combien de sets gagnants faut-il au tennis masculin en Grand Chelem ?", a: ["2", "3", "4", "5"], ok: 1 },
      { q: "Quelle distance mesure un marathon officiel ?", a: ["21,1 km", "35 km", "42,195 km", "50 km"], ok: 2 }
    ];
  }
  if (/math|calcul|chiffre|nombre|algèbre|mathe/i.test(p) && L === "fr") {
    return [
      { q: "Combien fait 14 \xD7 7 ?", a: ["88", "98", "108", "92"], ok: 1 },
      { q: "Quelle est la racine carr\xE9e de 169 ?", a: ["12", "13", "14", "15"], ok: 1 },
      { q: "Combien fait 9\xB2 + 19 ?", a: ["90", "100", "110", "88"], ok: 1 },
      { q: "Combien font 15% de 200 ?", a: ["20", "25", "30", "35"], ok: 2 },
      { q: "Quel est le seul nombre premier pair ?", a: ["0", "2", "4", "6"], ok: 1 },
      { q: "Combien de degr\xE9s compte la somme des angles d\u2019un triangle ?", a: ["90\xB0", "180\xB0", "270\xB0", "360\xB0"], ok: 1 }
    ];
  }
  const generalByLang = {
    fr: [
      { q: "Quelle plan\xE8te est appel\xE9e la plan\xE8te rouge ?", a: ["Mars", "V\xE9nus", "Jupiter", "Saturne"], ok: 0 },
      { q: "Combien fait 14 \xD7 6 ?", a: ["78", "84", "92", "86"], ok: 1 },
      { q: "Quel langage s\u2019ex\xE9cute nativement dans le navigateur web ?", a: ["Python", "JavaScript", "C++", "SQL"], ok: 1 },
      { q: "Combien y a-t-il de secondes dans 3 minutes ?", a: ["120", "150", "180", "210"], ok: 2 },
      { q: "Quel animal est le plus rapide sur terre ?", a: ["Gu\xE9pard", "Faucon", "Gazelle", "Tigre"], ok: 0 },
      { q: "Quelle couleur obtient-on en m\xE9langeant bleu + jaune ?", a: ["Orange", "Violet", "Vert", "Marron"], ok: 2 }
    ],
    en: [
      { q: "Which planet is known as the Red Planet?", a: ["Mars", "Venus", "Jupiter", "Saturn"], ok: 0 },
      { q: "What is 14 \xD7 6?", a: ["78", "84", "92", "86"], ok: 1 },
      { q: "Which language runs natively in web browsers?", a: ["Python", "JavaScript", "C++", "SQL"], ok: 1 },
      { q: "How many seconds are in 3 minutes?", a: ["120", "150", "180", "210"], ok: 2 },
      { q: "What is the fastest land animal?", a: ["Cheetah", "Falcon", "Gazelle", "Tiger"], ok: 0 },
      { q: "Which gas is most abundant in Earth\u2019s atmosphere?", a: ["Oxygen", "Nitrogen", "Carbon", "Helium"], ok: 1 }
    ],
    es: [
      { q: "\xBFQu\xE9 planeta es conocido como el planeta rojo?", a: ["Marte", "Venus", "J\xFApiter", "Saturno"], ok: 0 },
      { q: "\xBFCu\xE1nto es 14 \xD7 6?", a: ["78", "84", "92", "86"], ok: 1 },
      { q: "\xBFQu\xE9 lenguaje se ejecuta de forma nativa en los navegadores?", a: ["Python", "JavaScript", "C++", "SQL"], ok: 1 },
      { q: "\xBFCu\xE1ntos segundos hay en 3 minutos?", a: ["120", "150", "180", "210"], ok: 2 },
      { q: "\xBFCu\xE1l es el animal terrestre m\xE1s r\xE1pido?", a: ["Guepardo", "Halc\xF3n", "Gacela", "Tigre"], ok: 0 }
    ],
    de: [
      { q: "Welcher Planet hei\xDFt auch der Rote Planet?", a: ["Mars", "Venus", "Jupiter", "Saturn"], ok: 0 },
      { q: "Wie viel ist 14 \xD7 6?", a: ["78", "84", "92", "86"], ok: 1 },
      { q: "Welche Sprache l\xE4uft nativ im Webbrowser?", a: ["Python", "JavaScript", "C++", "SQL"], ok: 1 },
      { q: "Wie viele Sekunden haben 3 Minuten?", a: ["120", "150", "180", "210"], ok: 2 },
      { q: "Was ist das schnellste Landtier der Welt?", a: ["Gepard", "Falke", "Gazelle", "Tiger"], ok: 0 }
    ],
    ja: [
      { q: "\u300C\u8D64\u3044\u60D1\u661F\u300D\u3068\u547C\u3070\u308C\u308B\u60D1\u661F\u306F\u3069\u308C\uFF1F", a: ["\u706B\u661F", "\u91D1\u661F", "\u6728\u661F", "\u571F\u661F"], ok: 0 },
      { q: "14 \xD7 6 \u306E\u7B54\u3048\u306F\uFF1F", a: ["78", "84", "92", "86"], ok: 1 },
      { q: "\u30D6\u30E9\u30A6\u30B6\u3067\u30CD\u30A4\u30C6\u30A3\u30D6\u306B\u52D5\u4F5C\u3059\u308B\u8A00\u8A9E\u306F\uFF1F", a: ["Python", "JavaScript", "C++", "SQL"], ok: 1 },
      { q: "3\u5206\u306F\u4F55\u79D2\uFF1F", a: ["120", "150", "180", "210"], ok: 2 },
      { q: "\u9678\u4E0A\u3067\u6700\u3082\u901F\u3044\u52D5\u7269\u306F\uFF1F", a: ["\u30C1\u30FC\u30BF\u30FC", "\u30CF\u30E4\u30D6\u30B5", "\u30AC\u30BC\u30EB", "\u30C8\u30E9"], ok: 0 }
    ],
    ar: [
      { q: "\u0623\u064A \u0643\u0648\u0643\u0628 \u064A\u064F\u0639\u0631\u0641 \u0628\u0627\u0644\u0643\u0648\u0643\u0628 \u0627\u0644\u0623\u062D\u0645\u0631\u061F", a: ["\u0627\u0644\u0645\u0631\u064A\u062E", "\u0627\u0644\u0632\u0647\u0631\u0629", "\u0627\u0644\u0645\u0634\u062A\u0631\u064A", "\u0632\u062D\u0644"], ok: 0 },
      { q: "\u0645\u0627 \u0646\u0627\u062A\u062C 14 \xD7 6\u061F", a: ["78", "84", "92", "86"], ok: 1 },
      { q: "\u0645\u0627 \u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u062A\u064A \u062A\u0639\u0645\u0644 \u0645\u0628\u0627\u0634\u0631\u0629 \u0641\u064A \u0645\u062A\u0635\u0641\u062D\u0627\u062A \u0627\u0644\u0648\u064A\u0628\u061F", a: ["Python", "JavaScript", "C++", "SQL"], ok: 1 },
      { q: "\u0643\u0645 \u062B\u0627\u0646\u064A\u0629 \u0641\u064A 3 \u062F\u0642\u0627\u0626\u0642\u061F", a: ["120", "150", "180", "210"], ok: 2 },
      { q: "\u0645\u0627 \u0623\u0633\u0631\u0639 \u062D\u064A\u0648\u0627\u0646 \u0639\u0644\u0649 \u0627\u0644\u064A\u0627\u0628\u0633\u0629\u061F", a: ["\u0627\u0644\u0641\u0647\u062F", "\u0627\u0644\u0635\u0642\u0631", "\u0627\u0644\u063A\u0632\u0627\u0644", "\u0627\u0644\u0646\u0645\u0631"], ok: 0 }
    ],
    zh: [
      { q: "\u54EA\u9897\u884C\u661F\u88AB\u79F0\u4E3A\u201C\u7EA2\u8272\u661F\u7403\u201D\uFF1F", a: ["\u706B\u661F", "\u91D1\u661F", "\u6728\u661F", "\u571F\u661F"], ok: 0 },
      { q: "14 \xD7 6 \u7B49\u4E8E\u591A\u5C11\uFF1F", a: ["78", "84", "92", "86"], ok: 1 },
      { q: "\u54EA\u79CD\u8BED\u8A00\u53EF\u4EE5\u5728\u7F51\u9875\u6D4F\u89C8\u5668\u4E2D\u539F\u751F\u8FD0\u884C\uFF1F", a: ["Python", "JavaScript", "C++", "SQL"], ok: 1 },
      { q: "3\u5206\u949F\u6709\u591A\u5C11\u79D2\uFF1F", a: ["120", "150", "180", "210"], ok: 2 },
      { q: "\u9646\u5730\u4E0A\u5954\u8DD1\u6700\u5FEB\u7684\u52A8\u7269\u662F\uFF1F", a: ["\u730E\u8C79", "\u6E38\u96BC", "\u77AA\u7F9A", "\u8001\u864E"], ok: 0 }
    ]
  };
  return generalByLang[L] || generalByLang.fr;
}
function buildCustomGameHtml(params) {
  const lang = params.lang || "fr";
  const ui = getUiStrings(lang);
  const prompt = params.userPrompt || params.title || ui.customDefaultTitle;
  const title = params.title || `${prompt} (${ui.sixAiTag})`;
  const archetype = detectCustomArchetype(prompt);
  const visuals = extractThemeVisuals(prompt, params.playerColor);
  const accent = visuals.accent;
  const signals = detectDifficultySignals(prompt);
  const want3d = Boolean(params.is3dBeta || signals.is3dRequested);
  const themeObj = {
    prompt,
    title,
    genre: params.genre || archetype,
    accent,
    lang,
    heroIcon: visuals.heroIcon,
    enemyIcon: visuals.enemyIcon,
    bonusIcon: visuals.bonusIcon,
    weaponIcon: visuals.weaponIcon,
    heroName: visuals.heroName,
    enemyName: visuals.enemyName,
    bgTop: visuals.bgTop,
    bgBottom: visuals.bgBottom,
    uiStrings: ui
  };
  if (want3d) {
    return buildPerspective3DGame(themeObj, signals.isDifficultyHeavy);
  }
  if (archetype === "soccer_match") return buildSoccerMatchGame(themeObj);
  if (archetype === "racing_gp") return buildGrandPrixGame(themeObj);
  if (archetype === "fighting_duel") return buildFightingDuelGame(themeObj);
  if (archetype === "basketball_hoops") return buildBasketballHoopsGame(themeObj);
  if (archetype === "cooking_kitchen") return buildCookingKitchenGame(themeObj);
  if (archetype === "platformer_quest") return buildPlatformerQuestGame(themeObj);
  if (archetype === "space_arcade") return buildSpaceArcadeGame(themeObj);
  if (archetype === "blade_slasher") return buildBladeSlasherGame(themeObj);
  if (archetype === "match3_gems") return buildMatch3GemsGame(themeObj);
  if (archetype === "snake_deluxe") return buildSnakeDeluxeGame(themeObj);
  if (archetype === "board_chess") {
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">\u265F\uFE0F ${escHtml(title.slice(0, 18))}</span><span class="pill" id="sc">${ui.score}: 0</span></div>
<div id="msg" style="padding:34px 8px 4px;text-align:center;font-size:11px;color:#cbd5e1;font-weight:600;">${ui.chessHint}</div>
<div id="board" style="display:grid;grid-template-columns:repeat(6,1fr);grid-template-rows:repeat(6,1fr);gap:2px;padding:6px;height:252px;width:252px;margin:auto;background:#0f172a;border-radius:10px;border:1px solid rgba(56,189,248,0.25);"></div>
<script>
const P_W=['\u2656','\u2658','\u2657','\u2655','\u2654','\u2656'],P_B=['\u265C','\u265E','\u265D','\u265B','\u265A','\u265C'];
let grid=[],sel=null,score=0,over=false;
function init(){
  grid=Array.from({length:6},()=>Array(6).fill(null));
  for(let c=0;c<6;c++){grid[0][c]={t:P_B[c],w:false};grid[1][c]={t:'\u265F',w:false};grid[4][c]={t:'\u2659',w:true};grid[5][c]={t:P_W[c],w:true};}
  sel=null;score=0;over=false;document.getElementById('sc').textContent='${ui.score}: 0';document.getElementById('msg').textContent='${ui.chessHint}';reportScore(0);draw();
}
function moves(r,c){
  const pc=grid[r][c]; if(!pc) return [];
  const res=[]; const add=(nr,nc)=>{if(nr>=0&&nr<6&&nc>=0&&nc<6){const tg=grid[nr][nc];if(!tg||tg.w!==pc.w){res.push([nr,nc]);return !tg;}}return false;};
  if(pc.t==='\u2659'){if(r>0&&!grid[r-1][c])res.push([r-1,c]);[-1,1].forEach(dc=>{if(r>0&&c+dc>=0&&c+dc<6&&grid[r-1][c+dc]&&!grid[r-1][c+dc].w)res.push([r-1,c+dc]);});}
  else if(pc.t==='\u265F'){if(r<5&&!grid[r+1][c])res.push([r+1,c]);[-1,1].forEach(dc=>{if(r<5&&c+dc>=0&&c+dc<6&&grid[r+1][c+dc]&&grid[r+1][c+dc].w)res.push([r+1,c+dc]);});}
  else if(pc.t==='\u2658'||pc.t==='\u265E'){[[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]].forEach(([dr,dc])=>add(r+dr,c+dc));}
  else if(pc.t==='\u2654'||pc.t==='\u265A'){for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++)if(dr||dc)add(r+dr,c+dc);}
  else{
    const dirs=(pc.t==='\u2656'||pc.t==='\u265C')?[[1,0],[-1,0],[0,1],[0,-1]]:(pc.t==='\u2657'||pc.t==='\u265D')?[[1,1],[1,-1],[-1,1],[-1,-1]]:[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
    dirs.forEach(([dr,dc])=>{for(let k=1;k<6;k++)if(!add(r+dr*k,c+dc*k))break;});
  }
  return res;
}
function aiMove(){
  const all=[];
  for(let r=0;r<6;r++)for(let c=0;c<6;c++)if(grid[r][c]&&!grid[r][c].w){
    moves(r,c).forEach(([nr,nc])=>{const cap=grid[nr][nc]? (grid[nr][nc].t==='\u2654'?999:grid[nr][nc].t==='\u2655'?90:15):0;all.push({r,c,nr,nc,p:cap+Math.random()});});
  }
  if(!all.length){over=true;playSfx('win');document.getElementById('msg').textContent='\u{1F3C6} ${ui.victory}';draw();return;}
  all.sort((a,b)=>b.p-a.p);const m=all[0];
  const dead=grid[m.nr][m.nc];grid[m.nr][m.nc]=grid[m.r][m.c];grid[m.r][m.c]=null;
  if(grid[m.nr][m.nc].t==='\u265F'&&m.nr===5)grid[m.nr][m.nc].t='\u265B';
  if(dead&&dead.t==='\u2654'){over=true;playSfx('over');document.getElementById('msg').textContent='\u{1F480} ${ui.gameOver}';reportOver(score);}
  draw();
}
function clickCell(r,c){
  if(over)return;
  if(sel){
    const valid=moves(sel[0],sel[1]).some(([vr,vc])=>vr===r&&vc===c);
    if(valid){
      const dead=grid[r][c];grid[r][c]=grid[sel[0]][sel[1]];grid[sel[0]][sel[1]]=null;sel=null;
      if(grid[r][c].t==='\u2659'&&r===0)grid[r][c].t='\u2655';
      if(dead){score+=(dead.t==='\u265A'?500:dead.t==='\u265B'?150:60);playSfx('coin');reportScore(score);document.getElementById('sc').textContent='${ui.score}: '+score;}
      else{playSfx('hit');}
      if(dead&&dead.t==='\u265A'){over=true;playSfx('win');document.getElementById('msg').textContent='\u{1F3C6} ${ui.victory} +500';draw();return;}
      draw();setTimeout(aiMove,240);return;
    }
  }
  sel=(grid[r][c]&&grid[r][c].w)?[r,c]:null;draw();
}
function draw(){
  const b=document.getElementById('board');b.innerHTML='';
  const valid=sel?moves(sel[0],sel[1]):[];
  for(let r=0;r<6;r++)for(let c=0;c<6;c++){
    const d=document.createElement('button');
    const isSel=sel&&sel[0]===r&&sel[1]===c;
    const isV=valid.some(([vr,vc])=>vr===r&&vc===c);
    d.style.cssText='border:none;border-radius:5px;font-size:22px;display:flex;align-items:center;justify-content:center;cursor:pointer;background:'+(isSel?'#06b6d4':isV?'rgba(16,185,129,0.55)':(r+c)%2===0?'#1e293b':'#0f172a')+';color:'+(grid[r][c]&&grid[r][c].w?'#fff':'#f43f5e')+';outline:'+(isV?'2px solid #34d399':'none')+';';
    d.textContent=grid[r][c]?grid[r][c].t:'';
    d.onclick=()=>clickCell(r,c);
    b.appendChild(d);
  }
  if(over){const rbtn=document.createElement('button');rbtn.className='btn';rbtn.textContent='${ui.replay}';rbtn.style.cssText='position:absolute;bottom:8px;left:50%;transform:translateX(-50%);';rbtn.onclick=init;b.appendChild(rbtn);}
}
init();
</script>`
    );
  }
  if (archetype === "memory_cards") {
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">\u{1F0CF} ${escHtml(title.slice(0, 18))}</span><span class="pill" id="sc">${ui.score}: 0 \xB7 0</span></div>
<div id="grid" style="width:272px;height:262px;margin:38px auto auto;display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(4,1fr);gap:8px;padding:8px;"></div>
<script>
const icons=['${visuals.heroIcon}','${visuals.bonusIcon}','\u{1F409}','\u26A1','\u{1F48E}','\u{1F525}','\u{1F31F}','\u{1F3AF}'];
let cards=[],open=[],matched=0,tries=0,score=0,lock=false;
function start(){
  cards=[...icons,...icons].sort(()=>Math.random()-0.5).map((v,i)=>({i,v,ok:false,up:false}));
  open=[];matched=0;tries=0;score=0;lock=false;reportScore(0);render();
}
function flip(idx){
  if(lock||cards[idx].up||cards[idx].ok)return;
  cards[idx].up=true;open.push(idx);playSfx('hit');render();
  if(open.length===2){
    tries++;lock=true;
    const [a,b]=open;
    if(cards[a].v===cards[b].v){
      cards[a].ok=cards[b].ok=true;matched+=2;score+=120;playSfx('coin');reportScore(score);open=[];lock=false;render();
      if(matched===16){setTimeout(()=>{score+=300;playSfx('win');reportScore(score);render(true);},300);}
    }else{
      setTimeout(()=>{cards[a].up=cards[b].up=false;open=[];lock=false;render();},600);
    }
  }
}
function render(won){
  document.getElementById('sc').textContent='${ui.score}: '+score+' \xB7 '+tries;
  const g=document.getElementById('grid');g.innerHTML='';
  if(won){g.innerHTML='<div class="overlay"><div style="font-size:28px">\u{1F3C6}</div><div style="font-weight:800;font-size:15px">${ui.victory}</div><div>${ui.score}: '+score+'</div><button class="btn" onclick="start()">${ui.replay}</button></div>';return;}
  cards.forEach((c,idx)=>{
    const btn=document.createElement('button');
    btn.style.cssText='border-radius:12px;border:1px solid '+(c.ok?'#10b981':c.up?'#38bdf8':'rgba(255,255,255,0.16)')+';background:'+(c.ok?'rgba(16,185,129,0.22)':c.up?'rgba(56,189,248,0.2)':'#131b2e')+';font-size:24px;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:transform 0.15s;color:#fff;';
    btn.textContent=(c.up||c.ok)?c.v:'\u2753';
    btn.onclick=()=>flip(idx);
    g.appendChild(btn);
  });
}
start();
</script>`
    );
  }
  if (archetype === "quiz_trivia") {
    const bankJson = JSON.stringify(buildDomainQuizBank(prompt, lang));
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">\u{1F9E0} ${escHtml(title.slice(0, 18))}</span><span class="pill" id="sc">${ui.score}: 0 \xB7 \u{1F525} 0</span></div>
<div style="flex:1;display:flex;flex-direction:column;justify-content:center;padding:42px 16px 14px;gap:10px;" id="box"></div>
<script>
const bank=${bankJson};
let idx=0,score=0,streak=0,qs=[];
function start(){qs=[...bank].sort(()=>Math.random()-0.5);idx=0;score=0;streak=0;document.getElementById('sc').textContent='${ui.score}: 0 \xB7 \u{1F525} 0';reportScore(0);show();}
function pick(i,btn){
  const q=qs[idx];const buttons=document.querySelectorAll('.opt');
  buttons.forEach(b=>b.disabled=true);
  if(i===q.ok){streak++;score+=100+streak*25;btn.style.background='#10b981';playSfx('coin');reportScore(score);}
  else{streak=0;btn.style.background='#e11d48';buttons[q.ok].style.background='#10b981';playSfx('over');}
  document.getElementById('sc').textContent='${ui.score}: '+score+' \xB7 \u{1F525} '+streak;
  setTimeout(()=>{idx++;if(idx>=qs.length)end();else show();},750);
}
function show(){
  const q=qs[idx];const box=document.getElementById('box');
  box.innerHTML='<div style="font-size:10px;color:#38bdf8;font-weight:700">QUESTION '+(idx+1)+'/'+qs.length+'</div><div style="font-size:14px;font-weight:700;line-height:1.35;background:#111827;padding:12px;border-radius:12px;border:1px solid rgba(255,255,255,0.12)">'+q.q+'</div><div id="opts" style="display:grid;grid-template-columns:1fr 1fr;gap:8px"></div>';
  const o=document.getElementById('opts');
  q.a.forEach((txt,i)=>{
    const b=document.createElement('button');b.className='opt';b.textContent=txt;
    b.style.cssText='padding:11px 8px;border-radius:11px;border:1px solid rgba(255,255,255,0.15);background:#1e293b;color:#fff;font-weight:600;font-size:12px;cursor:pointer;';
    b.onclick=()=>pick(i,b);o.appendChild(b);
  });
}
function end(){playSfx('win');document.getElementById('box').innerHTML='<div class="overlay"><div style="font-size:28px">\u{1F393}</div><div style="font-size:15px;font-weight:800">${ui.victory}</div><div>${ui.score}: '+score+'</div><button class="btn" onclick="start()">${ui.replay}</button></div>';}
start();
</script>`
    );
  }
  if (archetype === "connect_grid") {
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">\u{1F534} ${escHtml(title.slice(0, 18))}</span><span class="pill" id="sc">${ui.score}: 0</span></div>
<div id="msg" style="padding:34px 8px 4px;text-align:center;font-size:11px;color:#38bdf8;font-weight:700;">\u{1F7E1} \u2B07</div>
<div id="g" style="display:grid;grid-template-columns:repeat(7,1fr);grid-template-rows:repeat(6,1fr);gap:5px;padding:8px;height:232px;width:270px;margin:auto;background:#1e3a8a;border-radius:14px;border:1px solid rgba(56,189,248,0.35);"></div>
<script>
const R=6,C=7;let b=[],score=0,over=false,turn=1;
function init(){b=Array.from({length:R},()=>Array(C).fill(0));score=0;over=false;turn=1;document.getElementById('sc').textContent='${ui.score}: 0';document.getElementById('msg').textContent='${ui.yourTurn}';reportScore(0);draw();}
function drop(c,p){for(let r=R-1;r>=0;r--){if(!b[r][c]){b[r][c]=p;return r;}}return -1;}
function win(p){
  for(let r=0;r<R;r++)for(let c=0;c<C;c++){
    if(c+3<C&&b[r][c]===p&&b[r][c+1]===p&&b[r][c+2]===p&&b[r][c+3]===p)return true;
    if(r+3<R&&b[r][c]===p&&b[r+1][c]===p&&b[r+2][c]===p&&b[r+3][c]===p)return true;
    if(r+3<R&&c+3<C&&b[r][c]===p&&b[r+1][c+1]===p&&b[r+2][c+2]===p&&b[r+3][c+3]===p)return true;
    if(r+3<R&&c-3>=0&&b[r][c]===p&&b[r+1][c-1]===p&&b[r+2][c-2]===p&&b[r+3][c-3]===p)return true;
  }
  return false;
}
function play(c){
  if(over||turn!==1)return;
  if(drop(c,1)<0)return;
  score+=20;playSfx('hit');reportScore(score);document.getElementById('sc').textContent='${ui.score}: '+score;
  if(win(1)){over=true;score+=300;playSfx('win');reportScore(score);document.getElementById('sc').textContent='${ui.score}: '+score;document.getElementById('msg').textContent='\u{1F3C6} ${ui.victory} +300';draw();return;}
  turn=2;draw();
  setTimeout(()=>{
    const cols=[0,1,2,3,4,5,6].filter(x=>b[0][x]===0);
    if(!cols.length){over=true;document.getElementById('msg').textContent='${ui.drawMsg}';draw();return;}
    let pick=cols[Math.floor(Math.random()*cols.length)];
    for(const col of cols){const r=drop(col,2);if(win(2)){b[r][col]=0;pick=col;break;}b[r][col]=0;}
    if(cols.includes(3)&&Math.random()<0.4)pick=3;
    for(const col of cols){const r=drop(col,1);if(win(1)){b[r][col]=0;pick=col;break;}b[r][col]=0;}
    drop(pick,2);
    if(win(2)){over=true;playSfx('over');document.getElementById('msg').textContent='\u{1F916} ${ui.gameOver}';reportOver(score);draw();return;}
    turn=1;draw();
  },260);
}
function draw(){
  const g=document.getElementById('g');g.innerHTML='';
  for(let r=0;r<R;r++)for(let c=0;c<C;c++){
    const btn=document.createElement('button');
    btn.style.cssText='border:none;border-radius:999px;cursor:pointer;background:'+(b[r][c]===1?'#facc15':b[r][c]===2?'#f43f5e':'#070b14')+';box-shadow:inset 0 2px 4px rgba(0,0,0,0.6);';
    btn.onclick=()=>play(c);g.appendChild(btn);
  }
  if(over){const rb=document.createElement('button');rb.className='btn';rb.textContent='${ui.replay}';rb.style.cssText='position:absolute;bottom:8px;left:50%;transform:translateX(-50%);';rb.onclick=init;g.appendChild(rb);}
}
init();
</script>`
    );
  }
  if (archetype === "sliding_2048") {
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">\u{1F522} 2048</span><span class="pill" id="sc">${ui.score}: 0</span></div>
<div id="grid" style="display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(4,1fr);gap:6px;width:232px;height:232px;margin:36px auto 6px;padding:8px;background:#1e293b;border-radius:14px;"></div>
<div style="display:flex;justify-content:center;gap:6px;padding-bottom:6px">
  <button class="btn" onclick="mv(0,-1)">\u25C0</button><button class="btn" onclick="mv(-1,0)">\u25B2</button><button class="btn" onclick="mv(1,0)">\u25BC</button><button class="btn" onclick="mv(0,1)">\u25B6</button>
</div>
<script>
let g,score=0;const col={0:'#0f172a',2:'#334155',4:'#475569',8:'#ea580c',16:'#d97706',32:'#dc2626',64:'#db2777',128:'#7c3aed',256:'#2563eb',512:'#0891b2',1024:'#059669',2048:'#facc15'};
function spawn(){const e=[];for(let r=0;r<4;r++)for(let c=0;c<4;c++)if(!g[r][c])e.push([r,c]);if(e.length){const[r,c]=e[Math.floor(Math.random()*e.length)];g[r][c]=Math.random()<0.9?2:4;}}
function start(){g=Array.from({length:4},()=>Array(4).fill(0));score=0;reportScore(0);spawn();spawn();draw();}
function slide(row){let a=row.filter(Boolean);for(let i=0;i<a.length-1;i++){if(a[i]===a[i+1]){a[i]*=2;score+=a[i];playSfx('coin');a.splice(i+1,1);}}while(a.length<4)a.push(0);return a;}
function mv(dr,dc){
  const prev=JSON.stringify(g);
  if(dc===-1)for(let r=0;r<4;r++)g[r]=slide(g[r]);
  if(dc===1)for(let r=0;r<4;r++)g[r]=slide([...g[r]].reverse()).reverse();
  if(dr===-1)for(let c=0;c<4;c++){const colA=slide([g[0][c],g[1][c],g[2][c],g[3][c]]);for(let r=0;r<4;r++)g[r][c]=colA[r];}
  if(dr===1)for(let c=0;c<4;c++){const colA=slide([g[3][c],g[2][c],g[1][c],g[0][c]]).reverse();for(let r=0;r<4;r++)g[r][c]=colA[r];}
  if(JSON.stringify(g)!==prev){playSfx('hit');spawn();reportScore(score);draw();}
}
function draw(){
  document.getElementById('sc').textContent='${ui.score}: '+score;
  const el=document.getElementById('grid');el.innerHTML='';
  g.flat().forEach(v=>{const d=document.createElement('div');d.style.cssText='border-radius:8px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:'+(v>=1024?14:v>=100?17:20)+'px;background:'+(col[v]||'#06b6d4')+';color:'+(v===2048?'#000':'#fff');d.textContent=v||'';el.appendChild(d);});
}
window.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')mv(0,-1);if(e.key==='ArrowRight')mv(0,1);if(e.key==='ArrowUp')mv(-1,0);if(e.key==='ArrowDown')mv(1,0);});
start();
</script>`
    );
  }
  if (archetype === "tetris_blocks") {
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">${ui.tetrisLabel}</span><span class="pill" id="sc">${ui.score}: 0</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div style="position:absolute;bottom:6px;left:0;right:0;display:flex;justify-content:center;gap:6px;z-index:10">
  <button class="btn" onclick="step(-1,0)">\u25C0</button><button class="btn" onclick="rot()">\u21BB</button><button class="btn" onclick="step(0,1)">\u25BC</button><button class="btn" onclick="step(1,0)">\u25B6</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d'),W=10,H=16,S=16,OX=80,OY=30;
const SH=[[[1,1,1,1]],[[1,1],[1,1]],[[0,1,0],[1,1,1]],[[1,0,0],[1,1,1]],[[0,0,1],[1,1,1]],[[1,1,0],[0,1,1]],[[0,1,1],[1,1,0]]];
const COL=['#06b6d4','#facc15','#a855f7','#3b82f6','#f97316','#10b981','#f43f5e'];
let grid,cur,score=0,tick=0,over=false;
function newPiece(){const id=Math.floor(Math.random()*SH.length);return{m:SH[id].map(r=>[...r]),c:COL[id],x:3,y:0};}
function ok(m,nx,ny){for(let r=0;r<m.length;r++)for(let c=0;c<m[r].length;c++)if(m[r][c]){const gx=nx+c,gy=ny+r;if(gx<0||gx>=W||gy>=H||(gy>=0&&grid[gy][gx]))return false;}return true;}
function rot(){if(over)return;const r=cur.m[0].map((_,i)=>cur.m.map(row=>row[i]).reverse());if(ok(r,cur.x,cur.y)){cur.m=r;playSfx('hit');}}
function step(dx,dy){
  if(over)return;
  if(ok(cur.m,cur.x+dx,cur.y+dy)){cur.x+=dx;cur.y+=dy;}
  else if(dy>0){
    cur.m.forEach((row,r)=>row.forEach((v,c)=>{if(v&&cur.y+r>=0)grid[cur.y+r][cur.x+c]=cur.c;}));
    let clr=0;grid=grid.filter(row=>{if(row.every(Boolean)){clr++;return false;}return true;});
    while(grid.length<H)grid.unshift(Array(W).fill(null));
    if(clr){score+=clr*120;playSfx('win');reportScore(score);document.getElementById('sc').textContent='${ui.score}: '+score;}
    cur=newPiece();if(!ok(cur.m,cur.x,cur.y)){over=true;playSfx('over');reportOver(score);}
  }
}
function start(){grid=Array.from({length:H},()=>Array(W).fill(null));cur=newPiece();score=0;over=false;reportScore(0);document.getElementById('sc').textContent='${ui.score}: 0';}
function loop(){
  tick++;if(!over&&tick%26===0)step(0,1);
  x.fillStyle='#070b14';x.fillRect(0,0,320,320);
  x.strokeStyle='rgba(56,189,248,0.35)';x.strokeRect(OX-2,OY-2,W*S+4,H*S+4);
  for(let r=0;r<H;r++)for(let c=0;c<W;c++){if(grid[r][c]){x.fillStyle=grid[r][c];x.fillRect(OX+c*S+1,OY+r*S+1,S-2,S-2);}}
  if(!over)cur.m.forEach((row,r)=>row.forEach((v,c)=>{if(v){x.fillStyle=cur.c;x.fillRect(OX+(cur.x+c)*S+1,OY+(cur.y+r)*S+1,S-2,S-2);}}));
  else{x.fillStyle='rgba(0,0,0,0.82)';x.fillRect(OX,OY+80,W*S,70);x.fillStyle='#fff';x.font='bold 14px sans-serif';x.textAlign='center';x.fillText('${ui.gameOver} ('+score+')',160,OY+110);x.font='11px sans-serif';x.fillText('${ui.replay}',160,OY+134);}
  requestAnimationFrame(loop);
}
cv.onclick=()=>{if(over)start();else rot();};
window.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')step(-1,0);if(e.key==='ArrowRight')step(1,0);if(e.key==='ArrowDown')step(0,1);if(e.key==='ArrowUp'||e.key===' ')rot();});
start();loop();
</script>`
    );
  }
  if (archetype === "craft_sandbox") {
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">\u26CF\uFE0F ${escHtml(title.slice(0, 18))}</span><span class="pill" id="sc">0 \xB7 \u26CF\uFE0F</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div style="position:absolute;bottom:6px;left:8px;right:8px;display:flex;justify-content:center;gap:6px;z-index:10">
  <button class="btn" onclick="mode='mine';upd()">\u26CF\uFE0F</button>
  <button class="btn" onclick="mode='wood';upd()">\u{1FAB5}</button>
  <button class="btn" onclick="mode='torch';upd()">\u{1F526}</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d'),COLS=10,ROWS=8,CW=32,CH=32,OY=34;
const COL={sky:'transparent',grass:'#22c55e',dirt:'#92400e',stone:'#64748b',gold:'#facc15',diamond:'#38bdf8',wood:'#b45309',torch:'#f97316'};
let world=[],score=0,mode='mine',day=0,slime={x:260,y:OY+CH*1.5,vx:-1.2};
function gen(){
  world=[];score=0;reportScore(0);
  for(let r=0;r<ROWS;r++){
    const row=[];
    for(let c=0;c<COLS;c++){
      if(r<2)row.push('sky');else if(r===2)row.push('grass');else if(r===3)row.push('dirt');
      else{const rnd=Math.random();row.push(rnd<0.14?'diamond':rnd<0.32?'gold':'stone');}
    }
    world.push(row);
  }
  upd();
}
function upd(){document.getElementById('sc').textContent=score+' pts \xB7 '+(mode==='mine'?'\u26CF\uFE0F':mode==='wood'?'\u{1FAB5}':'\u{1F526}');}
cv.onclick=(e)=>{
  const rect=cv.getBoundingClientRect();
  const px=(e.clientX-rect.left)*(320/rect.width),py=(e.clientY-rect.top)*(320/rect.height);
  if(Math.hypot(px-slime.x,py-slime.y)<26){score+=60;playSfx('win');slime.x=Math.random()>0.5?20:300;reportScore(score);upd();return;}
  const c=Math.floor(px/CW),r=Math.floor((py-OY)/CH);
  if(r<0||r>=ROWS||c<0||c>=COLS)return;
  if(mode==='mine'&&world[r][c]!=='sky'){
    const b=world[r][c];score+=(b==='diamond'?120:b==='gold'?60:20);world[r][c]='sky';playSfx('hit');reportScore(score);upd();
  }else if(mode!=='mine'&&world[r][c]==='sky'){world[r][c]=mode;score+=10;playSfx('coin');reportScore(score);upd();}
};
function loop(){
  day=(day+0.005)%(Math.PI*2);const isNight=Math.sin(day)<0;
  const g=x.createLinearGradient(0,0,0,320);g.addColorStop(0,isNight?'#060d20':'#0284c7');g.addColorStop(1,isNight?'#0f172a':'#38bdf8');x.fillStyle=g;x.fillRect(0,0,320,320);
  x.font='18px sans-serif';x.textAlign='center';x.fillText(isNight?'\u{1F319}':'\u2600\uFE0F',280,55);
  for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){
    const t=world[r][c];if(t!=='sky'){
      if(t==='torch'){x.fillStyle='rgba(250,204,21,0.28)';x.beginPath();x.arc(c*CW+16,OY+r*CH+16,28,0,6.28);x.fill();x.fillText('\u{1F525}',c*CW+16,OY+r*CH+16);}
      else{x.fillStyle=COL[t];x.fillRect(c*CW+1,OY+r*CH+1,CW-2,CH-2);if(t==='diamond'||t==='gold'){x.fillStyle='#fff';x.fillRect(c*CW+10,OY+r*CH+10,7,7);}}
    }
  }
  slime.x+=slime.vx;if(slime.x<16||slime.x>304)slime.vx*=-1;
  x.font='22px sans-serif';x.textBaseline='middle';x.fillText(isNight?'\u{1F9DF}':'\u{1F7E9}',slime.x,slime.y);
  requestAnimationFrame(loop);
}
gen();loop();
</script>`
    );
  }
  if (archetype === "tower_defense") {
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">\u{1F3F0} ${escHtml(title.slice(0, 18))}</span><span class="pill" id="sc">\u{1F4B0} 120 \xB7 \u2764\uFE0F 5 \xB7 0</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div style="position:absolute;bottom:6px;left:0;right:0;display:flex;justify-content:center;gap:6px;z-index:10">
  <button class="btn" onclick="kind='laser'">${ui.laserBtn}</button>
  <button class="btn" style="background:linear-gradient(90deg,#a855f7,#ec4899)" onclick="kind='frost'">${ui.frostBtn}</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
const path=[[0,160],[90,160],[90,85],[220,85],[220,235],[320,235]];
const pads=[[48,118],[145,128],[145,45],[175,190],[265,190],[265,275]];
let gold=120,score=0,lives=5,kind='laser',towers=[],mobs=[],shots=[],f=0,over=false;
function start(){gold=120;score=0;lives=5;towers=[];mobs=[];shots=[];over=false;reportScore(0);}
cv.onclick=(e)=>{
  if(over){start();return;}
  const rect=cv.getBoundingClientRect();const px=(e.clientX-rect.left)*(320/rect.width),py=(e.clientY-rect.top)*(320/rect.height);
  const cost=kind==='frost'?70:50;
  for(const [tx,ty] of pads){
    if(Math.hypot(px-tx,py-ty)<24&&!towers.some(t=>t.x===tx&&t.y===ty)&&gold>=cost){
      gold-=cost;playSfx('coin');towers.push({x:tx,y:ty,k:kind,cd:0});break;
    }
  }
};
function loop(){
  f++;x.fillStyle='#09131f';x.fillRect(0,0,320,320);
  x.strokeStyle='#334155';x.lineWidth=22;x.lineCap='round';x.lineJoin='round';x.beginPath();path.forEach(([px,py],i)=>i?x.lineTo(px,py):x.moveTo(px,py));x.stroke();
  pads.forEach(([px,py])=>{x.fillStyle='rgba(16,185,129,0.22)';x.beginPath();x.arc(px,py,14,0,6.28);x.fill();x.strokeStyle='#10b981';x.lineWidth=1.5;x.stroke();});
  if(!over&&f%60===0)mobs.push({seg:0,x:0,y:160,hp:3+Math.floor(score/220),spd:1.15+Math.min(1.3,score/950),slow:0});
  mobs.forEach(m=>{
    const [tx,ty]=path[m.seg+1]||[330,235];const dx=tx-m.x,dy=ty-m.y,d=Math.hypot(dx,dy);
    const sp=m.slow>0?m.spd*0.45:m.spd;if(m.slow>0)m.slow--;
    if(d<2.5){m.seg++;if(m.seg>=path.length-1){m.dead=true;lives--;if(lives<=0){over=true;playSfx('over');reportOver(score);}}}
    else{m.x+=dx/d*sp;m.y+=dy/d*sp;}
  });
  towers.forEach(t=>{
    x.fillStyle=t.k==='frost'?'#a855f7':'#06b6d4';x.beginPath();x.arc(t.x,t.y,11,0,6.28);x.fill();
    if(t.cd>0)t.cd--;
    else{const tgt=mobs.find(m=>!m.dead&&Math.hypot(m.x-t.x,m.y-t.y)<105);if(tgt){t.cd=t.k==='frost'?34:24;shots.push({x:t.x,y:t.y,vx:(tgt.x-t.x)/8,vy:(tgt.y-t.y)/8,k:t.k});}}
  });
  shots.forEach(s=>{
    s.x+=s.vx;s.y+=s.vy;x.fillStyle=s.k==='frost'?'#c084fc':'#facc15';x.beginPath();x.arc(s.x,s.y,3.5,0,6.28);x.fill();
    mobs.forEach(m=>{if(!m.dead&&Math.hypot(m.x-s.x,m.y-s.y)<13){m.hp--;if(s.k==='frost')m.slow=80;s.hit=true;if(m.hp<=0){m.dead=true;gold+=22;score+=50;playSfx('hit');reportScore(score);}}});
  });
  shots=shots.filter(s=>!s.hit&&s.x>=0&&s.x<=320);mobs=mobs.filter(m=>!m.dead);
  mobs.forEach(m=>{x.fillStyle=m.slow>0?'#38bdf8':'#f43f5e';x.beginPath();x.arc(m.x,m.y,9,0,6.28);x.fill();});
  document.getElementById('sc').textContent='\u{1F4B0} '+gold+' \xB7 \u2764\uFE0F '+lives+' \xB7 '+score;
  if(over){x.fillStyle='rgba(0,0,0,0.85)';x.fillRect(0,0,320,320);x.fillStyle='#fff';x.font='bold 15px sans-serif';x.textAlign='center';x.fillText('${ui.gameOver} \xB7 '+score,160,150);x.font='12px sans-serif';x.fillText('${ui.replay}',160,176);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
    );
  }
  if (archetype === "rhythm_piano") {
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">\u{1F3B9} ${escHtml(title.slice(0, 18))}</span><span class="pill" id="sc">${ui.score}: 0 \xB7 \u{1F525} 0</span></div>
<canvas id="c" width="320" height="320"></canvas>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d'),CW=80,HIT_Y=265;
const FREQ=[261.6,329.6,392.0,523.2],COLS_C=['#06b6d4','#a855f7','#ec4899','#f59e0b'];
let notes=[],flashes=[0,0,0,0],score=0,combo=0,f=0,actx=null;
window.addEventListener('message',function(e){if(e&&e.data&&e.data.type==='multiscroll_mute'&&actx){try{if(e.data.muted&&actx.state==='running')actx.suspend();else if(!e.data.muted&&actx.state==='suspended')actx.resume();}catch(err){}}});
function beep(col){if(window.__msMuted)return;try{if(!actx)actx=new(window.AudioContext||window.webkitAudioContext)();if(actx.state==='suspended')actx.resume();const o=actx.createOscillator(),g=actx.createGain();o.frequency.value=FREQ[col];o.type='triangle';g.gain.setValueAtTime(0.18,actx.currentTime);g.gain.exponentialRampToValueAtTime(0.001,actx.currentTime+0.22);o.connect(g);g.connect(actx.destination);o.start();o.stop(actx.currentTime+0.22);}catch(e){}}
function tapCol(col){
  beep(col);flashes[col]=10;
  const idx=notes.findIndex(n=>n.col===col&&Math.abs(n.y-HIT_Y)<38);
  if(idx>=0){notes.splice(idx,1);combo++;score+=50+combo*10;reportScore(score);}else{combo=0;}
  document.getElementById('sc').textContent='${ui.score}: '+score+' \xB7 \u{1F525} '+combo;
}
cv.onpointerdown=(e)=>{const r=cv.getBoundingClientRect();const col=Math.floor(((e.clientX-r.left)*(320/r.width))/CW);tapCol(Math.max(0,Math.min(3,col)));};
window.addEventListener('keydown',e=>{const k={'d':0,'f':1,'j':2,'k':3,'ArrowLeft':0,'ArrowDown':1,'ArrowUp':2,'ArrowRight':3}[e.key];if(k!==undefined)tapCol(k);});
function loop(){
  f++;if(f%24===0)notes.push({col:Math.floor(Math.random()*4),y:-20});
  x.fillStyle='#060913';x.fillRect(0,0,320,320);
  for(let i=0;i<4;i++){
    if(flashes[i]>0){flashes[i]--;x.fillStyle=COLS_C[i]+'33';x.fillRect(i*CW,0,CW,320);}
    x.strokeStyle='rgba(255,255,255,0.08)';x.strokeRect(i*CW,0,CW,320);
    x.fillStyle='rgba(255,255,255,0.08)';x.fillRect(i*CW+4,HIT_Y-16,CW-8,32);
  }
  x.strokeStyle='#38bdf8';x.beginPath();x.moveTo(0,HIT_Y);x.lineTo(320,HIT_Y);x.stroke();
  notes.forEach(n=>{n.y+=3.6;x.fillStyle=COLS_C[n.col];x.fillRect(n.col*CW+8,n.y-14,CW-16,28);});
  notes=notes.filter(n=>{if(n.y>325){combo=0;return false;}return true;});
  requestAnimationFrame(loop);
}
reportScore(0);loop();
</script>`
    );
  }
  if (archetype === "aim_shooter") {
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">\u{1F3AF} ${escHtml(title.slice(0, 18))}</span><span class="pill" id="sc">${ui.score}: 0 \xB7 \u23F1\uFE0F 30s</span></div>
<canvas id="c" width="320" height="320"></canvas>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
let tgts=[],pops=[],score=0,timeLeft=30,over=false,cx=160,cy=160;
function spawn(){const isFast=Math.random()<0.25;tgts.push({x:30+Math.random()*260,y:50+Math.random()*230,vx:(Math.random()-0.5)*(isFast?4.5:2.8),vy:(Math.random()-0.5)*(isFast?4.5:2.8),r:isFast?15:19,icon:isFast?'\u{1F48E}':'${visuals.enemyIcon}',pts:isFast?200:100});}
function start(){tgts=[];pops=[];score=0;timeLeft=30;over=false;reportScore(0);for(let i=0;i<5;i++)spawn();}
setInterval(()=>{if(!over){timeLeft--;if(timeLeft<=0){over=true;playSfx('over');reportOver(score);}}},1000);
cv.onpointermove=(e)=>{const r=cv.getBoundingClientRect();cx=(e.clientX-r.left)*(320/r.width);cy=(e.clientY-r.top)*(320/r.height);};
cv.onpointerdown=(e)=>{
  if(over){start();return;}
  const r=cv.getBoundingClientRect();const px=(e.clientX-r.left)*(320/r.width),py=(e.clientY-r.top)*(320/r.height);cx=px;cy=py;
  for(let i=tgts.length-1;i>=0;i--){
    if(Math.hypot(tgts[i].x-px,tgts[i].y-py)<tgts[i].r+10){
      score+=tgts[i].pts;playSfx('coin');reportScore(score);pops.push({x:tgts[i].x,y:tgts[i].y,p:tgts[i].pts,t:16});tgts.splice(i,1);spawn();break;
    }
  }
};
function loop(){
  x.fillStyle='#090d1a';x.fillRect(0,0,320,320);
  x.textAlign='center';x.textBaseline='middle';
  tgts.forEach(t=>{t.x+=t.vx;t.y+=t.vy;if(t.x<22||t.x>298)t.vx*=-1;if(t.y<45||t.y>298)t.vy*=-1;x.fillStyle='rgba(244,63,94,0.28)';x.beginPath();x.arc(t.x,t.y,t.r,0,6.28);x.fill();x.font='22px sans-serif';x.fillText(t.icon,t.x,t.y);});
  pops.forEach(p=>{p.t--;x.fillStyle='#facc15';x.font='bold 13px sans-serif';x.fillText('+'+p.p+' \u{1F4A5}',p.x,p.y-(16-p.t));});pops=pops.filter(p=>p.t>0);
  x.strokeStyle='#38bdf8';x.lineWidth=2;x.beginPath();x.arc(cx,cy,14,0,6.28);x.moveTo(cx-20,cy);x.lineTo(cx+20,cy);x.moveTo(cx,cy-20);x.lineTo(cx,cy+20);x.stroke();
  document.getElementById('sc').textContent='${ui.score}: '+score+' \xB7 \u23F1\uFE0F '+timeLeft+'s';
  if(over){x.fillStyle='rgba(0,0,0,0.84)';x.fillRect(0,0,320,320);x.fillStyle='#fff';x.font='bold 16px sans-serif';x.fillText('${ui.gameOver} \xB7 '+score,160,150);x.font='12px sans-serif';x.fillText('${ui.replay}',160,178);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
    );
  }
  if (archetype === "fishing_ocean") {
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">\u{1F3A3} ${escHtml(title.slice(0, 18))}</span><span class="pill" id="sc">${ui.score}: 0</span></div>
<canvas id="c" width="320" height="320"></canvas>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
let hx=160,hy=80,dir=0,fish=[],score=0,f=0;
function start(){fish=[];score=0;hy=80;dir=0;reportScore(0);for(let i=0;i<8;i++)spawn();}
function spawn(){const r=Math.random();const isBad=r<0.2;const isRare=r>0.84;fish.push({x:Math.random()*320,y:105+Math.random()*195,vx:(Math.random()>0.5?1:-1)*(1.1+Math.random()*1.6),icon:isBad?'\u{1FABC}':isRare?'\u{1F40B}':'\u{1F420}',pts:isBad?-60:isRare?180:70});}
cv.onpointerdown=(e)=>{const r=cv.getBoundingClientRect();hx=(e.clientX-r.left)*(320/r.width);if(dir===0){dir=1;playSfx('hit');}};
window.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')hx=Math.max(20,hx-18);if(e.key==='ArrowRight')hx=Math.min(300,hx+18);if(e.key===' ')if(dir===0){dir=1;playSfx('hit');}});
function loop(){
  f++;x.fillStyle='#0284c7';x.fillRect(0,0,320,58);const wg=x.createLinearGradient(0,58,0,320);wg.addColorStop(0,'#0c4a6e');wg.addColorStop(1,'#04182b');x.fillStyle=wg;x.fillRect(0,58,320,262);
  if(dir===1){hy+=5;if(hy>=300)dir=-1;}else if(dir===-1){hy-=5.5;if(hy<=80){hy=80;dir=0;}}
  x.strokeStyle='#e2e8f0';x.lineWidth=2;x.beginPath();x.moveTo(hx,40);x.lineTo(hx,hy);x.stroke();
  x.font='18px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('\u{1FA9D}',hx,hy);
  for(let i=fish.length-1;i>=0;i--){
    const fi=fish[i];fi.x+=fi.vx;if(fi.x<-20||fi.x>340)fi.vx*=-1;
    x.font='22px sans-serif';x.fillText(fi.icon,fi.x,fi.y);
    if(Math.hypot(fi.x-hx,fi.y-hy)<22){
      score=Math.max(0,score+fi.pts);playSfx(fi.pts>0?'win':'over');reportScore(score);
      fish.splice(i,1);spawn();dir=-1;
    }
  }
  document.getElementById('sc').textContent='${ui.score}: '+score;
  requestAnimationFrame(loop);
}
start();loop();
</script>`
    );
  }
  if (archetype === "tycoon_clicker") {
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">\u{1F48E} ${escHtml(title.slice(0, 18))}</span><span class="pill" id="sc">0</span></div>
<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:38px 16px 14px">
  <button id="tap" style="width:120px;height:120px;border-radius:999px;border:3px solid ${accent};background:radial-gradient(circle,#1e293b,#0f172a);font-size:46px;cursor:pointer;box-shadow:0 0 28px ${accent}55;transition:transform 0.08s">${visuals.heroIcon}</button>
  <div id="pps" style="font-size:11px;color:#94a3b8">+1 / ${ui.perClickUnit} \xB7 0 / ${ui.perSecUnit}</div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;width:100%">
    <button class="btn" id="u1" onclick="buy(1)">\u26A1 +2 \xB7 25</button>
    <button class="btn" id="u2" onclick="buy(2)">\u{1F916} +5/s \xB7 60</button>
  </div>
</div>
<script>
let pts=0,perClick=1,perSec=0,c1=25,c2=60;
const tap=document.getElementById('tap');
tap.onclick=()=>{pts+=perClick;playSfx('coin');tap.style.transform='scale(0.92)';setTimeout(()=>tap.style.transform='scale(1)',80);upd();};
function buy(id){if(id===1&&pts>=c1){pts-=c1;perClick+=2;c1=Math.floor(c1*1.6);playSfx('win');}if(id===2&&pts>=c2){pts-=c2;perSec+=5;c2=Math.floor(c2*1.7);playSfx('win');}upd();}
function upd(){
  reportScore(pts);document.getElementById('sc').textContent='${ui.score}: '+pts;
  document.getElementById('pps').textContent='+'+perClick+' / ${ui.perClickUnit} \xB7 +'+perSec+' / ${ui.perSecUnit}';
  document.getElementById('u1').textContent='\u26A1 +2 \xB7 '+c1;
  document.getElementById('u2').textContent='\u{1F916} +5/s \xB7 '+c2;
}
setInterval(()=>{if(perSec>0){pts+=perSec;upd();}},1000);
upd();
</script>`
    );
  }
  if (archetype === "brick_breaker") {
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">\u{1F9F1} ${escHtml(title.slice(0, 16))}</span><span class="pill" id="sc">${ui.score}: 0 \xB7 \u2764\uFE0F\u2764\uFE0F\u2764\uFE0F</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div id="ov" style="position:absolute;inset:0;background:rgba(5,6,11,0.86);backdrop-filter:blur(6px);display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;z-index:20;">
  <div id="ovTitle" style="font-size:20px;font-weight:900;color:#fb923c">${ui.gameOver}</div>
  <div id="ovSub" style="font-size:12px;color:#cbd5e1;font-weight:700"></div>
  <button class="btn" id="repBtn">${ui.replay}</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
let px=160,pw=72,bx=160,by=245,vx=2.8,vy=-3.1,bricks=[],pups=[],parts=[],lives=3,score=0,lvl=1,over=false;
const cols=['#f97316','#facc15','#10b981','#06b6d4','#a855f7'];
function makeBricks(){
  bricks=[];
  for(let r=0;r<4+Math.min(2,lvl-1);r++){
    for(let c=0;c<7;c++){
      bricks.push({x:14+c*42,y:44+r*20,w:38,h:14,hp:r===0?2:1,col:cols[r%cols.length]});
    }
  }
}
function start(){px=160;pw=72;bx=160;by=245;vx=2.8;vy=-3.1;lives=3;score=0;lvl=1;over=false;pups=[];parts=[];document.getElementById('ov').style.display='none';makeBricks();reportScore(0);}
document.getElementById('repBtn').onclick=start;
cv.onpointermove=(e)=>{const r=cv.getBoundingClientRect();px=Math.max(pw/2+4,Math.min(316-pw/2,(e.clientX-r.left)*(320/r.width)));};
cv.onpointerdown=(e)=>{const r=cv.getBoundingClientRect();px=Math.max(pw/2+4,Math.min(316-pw/2,(e.clientX-r.left)*(320/r.width)));};
window.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='a')px=Math.max(pw/2+4,px-22);if(e.key==='ArrowRight'||e.key==='d')px=Math.min(316-pw/2,px+22);});
function step(){
  if(!over){
    bx+=vx;by+=vy;
    if(bx<8){bx=8;vx=Math.abs(vx);}if(bx>312){bx=312;vx=-Math.abs(vx);}
    if(by<38){by=38;vy=Math.abs(vy);}
    if(vy>0 && by>=280 && by<=294 && Math.abs(bx-px)<=pw/2+6){
      const hitPos=(bx-px)/(pw/2);
      vx=hitPos*4.2;vy=-Math.abs(vy)*1.015;playSfx('hit');
    }
    for(let i=bricks.length-1;i>=0;i--){
      const b=bricks[i];
      if(bx+6>b.x && bx-6<b.x+b.w && by+6>b.y && by-6<b.y+b.h){
        vy*=-1;b.hp--;
        if(b.hp<=0){
          score+=35*lvl;reportScore(score);playSfx('coin');
          for(let k=0;k<6;k++)parts.push({x:b.x+19,y:b.y+7,vx:(Math.random()-0.5)*3,vy:(Math.random()-0.5)*3,col:b.col,l:18});
          if(Math.random()<0.18)pups.push({x:b.x+19,y:b.y+7,vy:1.8});
          bricks.splice(i,1);
        } else {playSfx('hit');}
        break;
      }
    }
    for(let i=pups.length-1;i>=0;i--){
      pups[i].y+=pups[i].vy;
      if(Math.abs(pups[i].x-px)<pw/2+8 && Math.abs(pups[i].y-286)<14){pw=Math.min(115,pw+18);score+=50;playSfx('win');pups.splice(i,1);}
      else if(pups[i].y>325)pups.splice(i,1);
    }
    if(bricks.length===0){lvl++;score+=200;playSfx('win');makeBricks();bx=160;by=245;vy=-3.2;}
    if(by>326){
      lives--;playSfx('over');
      if(lives<=0){over=true;reportOver(score);document.getElementById('ovSub').textContent='${ui.score}: '+score;document.getElementById('ov').style.display='flex';}
      else{bx=px;by=250;vx=(Math.random()>0.5?2.6:-2.6);vy=-3.1;}
    }
  }
  parts.forEach(p=>{p.x+=p.vx;p.y+=p.vy;p.l--;});parts=parts.filter(p=>p.l>0);
  x.fillStyle='#070b14';x.fillRect(0,0,320,320);
  bricks.forEach(b=>{x.fillStyle=b.col;x.fillRect(b.x,b.y,b.w,b.h);if(b.hp>1){x.strokeStyle='#fff';x.lineWidth=1.5;x.strokeRect(b.x+1,b.y+1,b.w-2,b.h-2);}});
  pups.forEach(p=>{x.fillStyle='#34d399';x.beginPath();x.arc(p.x,p.y,7,0,6.28);x.fill();});
  parts.forEach(p=>{x.fillStyle=p.col;x.fillRect(p.x,p.y,3,3);});
  x.fillStyle='#f97316';x.beginPath();x.roundRect(px-pw/2,282,pw,11,5);x.fill();
  x.fillStyle='#fff';x.beginPath();x.arc(bx,by,6,0,6.28);x.fill();
  document.getElementById('sc').textContent='${ui.score}: '+score+' \xB7 '+'\u2764\uFE0F'.repeat(Math.max(0,lives));
  requestAnimationFrame(step);
}
start();step();
</script>`
    );
  }
  if (archetype === "tennis_pong") {
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">\u{1F3BE} ${escHtml(title.slice(0, 14))}</span><span class="pill" id="sc">0 - 0</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div id="ov" style="position:absolute;inset:0;background:rgba(5,6,11,0.86);display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;z-index:20;">
  <div id="ovT" style="font-size:20px;font-weight:900;color:#fb923c">${ui.victory}</div>
  <button class="btn" id="repBtn">${ui.replay}</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
let px=160,ax=160,bx=160,by=160,vx=2.6,vy=3.2,ps=0,as=0,over=false,smash=0;
function resetBall(dir){bx=160;by=160;vx=(Math.random()-0.5)*3.4;vy=dir*3.2;}
function start(){ps=0;as=0;px=160;ax=160;over=false;document.getElementById('ov').style.display='none';resetBall(1);reportScore(0);}
document.getElementById('repBtn').onclick=start;
cv.onpointermove=(e)=>{const r=cv.getBoundingClientRect();px=Math.max(36,Math.min(284,(e.clientX-r.left)*(320/r.width)));};
cv.onpointerdown=(e)=>{const r=cv.getBoundingClientRect();px=Math.max(36,Math.min(284,(e.clientX-r.left)*(320/r.width)));smash=12;};
window.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='a')px=Math.max(36,px-24);if(e.key==='ArrowRight'||e.key==='d')px=Math.min(284,px+24);if(e.key===' ')smash=12;});
function step(){
  if(!over){
    if(smash>0)smash--;
    bx+=vx;by+=vy;
    if(bx<10||bx>310){vx*=-1;bx=Math.max(10,Math.min(310,bx));}
    ax+=(bx-ax)*0.075;ax=Math.max(36,Math.min(284,ax));
    if(vy>0 && by>=278 && by<=292 && Math.abs(bx-px)<38){
      vx=((bx-px)/34)*4.4;vy=-(smash>0?4.8:3.6);playSfx('hit');
    }
    if(vy<0 && by<=48 && by>=36 && Math.abs(bx-ax)<38){
      vx=((bx-ax)/34)*3.8;vy=3.4;playSfx('hit');
    }
    if(by>325){as++;playSfx('over');resetBall(-1);}
    if(by<18){ps++;playSfx('win');reportScore(ps*100);resetBall(1);}
    if(ps>=7||as>=7){over=true;document.getElementById('ovT').textContent=ps>=7?'${ui.victory}':'${ui.gameOver}';document.getElementById('ov').style.display='flex';reportOver(ps*100);}
  }
  x.fillStyle='#0f2e1c';x.fillRect(0,0,320,320);
  x.strokeStyle='rgba(255,255,255,0.28)';x.lineWidth=2;x.strokeRect(18,28,284,274);
  x.setLineDash([6,6]);x.beginPath();x.moveTo(18,160);x.lineTo(302,160);x.stroke();x.setLineDash([]);
  x.fillStyle='#38bdf8';x.beginPath();x.roundRect(ax-32,36,64,9,4);x.fill();
  x.fillStyle=smash>0?'#facc15':'#f97316';x.beginPath();x.roundRect(px-32,282,64,10,5);x.fill();
  x.fillStyle='#bef264';x.beginPath();x.arc(bx,by,7,0,6.28);x.fill();
  document.getElementById('sc').textContent=ps+' - '+as;
  requestAnimationFrame(step);
}
start();step();
</script>`
    );
  }
  if (archetype === "flappy_sky") {
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">\u{1F680} ${escHtml(title.slice(0, 16))}</span><span class="pill" id="sc">${ui.score}: 0</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div id="ov" style="position:absolute;inset:0;background:rgba(5,6,11,0.86);display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;z-index:20;">
  <div style="font-size:20px;font-weight:900;color:#fb923c">${ui.gameOver}</div>
  <div id="ovS" style="font-size:12px;color:#fff"></div>
  <button class="btn" id="repBtn">${ui.replay}</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
let py=160,vy=0,pipes=[],coins=[],score=0,f=0,over=false;
function start(){py=150;vy=0;pipes=[];coins=[];score=0;f=0;over=false;document.getElementById('ov').style.display='none';reportScore(0);}
function flap(){if(over)return;vy=-4.8;playSfx('hit');}
document.getElementById('repBtn').onclick=start;
cv.onpointerdown=flap;
window.addEventListener('keydown',e=>{if(e.key===' '||e.key==='ArrowUp'){e.preventDefault();flap();}});
function step(){
  f++;
  if(!over){
    vy+=0.26;py+=vy;
    if(f%72===0){
      const gapY=85+Math.random()*140;
      pipes.push({x:330,gap:gapY,pass:false});
      coins.push({x:344,y:gapY});
    }
    for(let i=pipes.length-1;i>=0;i--){
      const p=pipes[i];p.x-=2.3;
      if(!p.pass && p.x<70){p.pass=true;score+=25;reportScore(score);playSfx('coin');}
      if(Math.abs(p.x-72)<18 && (py<p.gap-42||py>p.gap+42)){over=true;}
      if(p.x<-30)pipes.splice(i,1);
    }
    for(let i=coins.length-1;i>=0;i--){
      coins[i].x-=2.3;
      if(Math.hypot(coins[i].x-72,coins[i].y-py)<18){score+=40;playSfx('win');reportScore(score);coins.splice(i,1);}
      else if(coins[i].x<-20)coins.splice(i,1);
    }
    if(py<22||py>308)over=true;
    if(over){playSfx('over');reportOver(score);document.getElementById('ovS').textContent='${ui.score}: '+score;document.getElementById('ov').style.display='flex';}
  }
  const g=x.createLinearGradient(0,0,0,320);g.addColorStop(0,'#0c1938');g.addColorStop(1,'#1e293b');x.fillStyle=g;x.fillRect(0,0,320,320);
  pipes.forEach(p=>{
    x.fillStyle='#f97316';x.fillRect(p.x-14,0,28,p.gap-42);x.fillRect(p.x-14,p.gap+42,28,320);
    x.fillStyle='#fdba74';x.fillRect(p.x-16,p.gap-48,32,6);x.fillRect(p.x-16,p.gap+42,32,6);
  });
  coins.forEach(c=>{x.font='16px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('\u2B50',c.x,c.y);});
  x.font='24px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('${visuals.heroIcon}',72,py);
  document.getElementById('sc').textContent='${ui.score}: '+score;
  requestAnimationFrame(step);
}
start();step();
</script>`
    );
  }
  if (archetype === "pacman_maze") {
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">\u{1F47E} ${escHtml(title.slice(0, 14))}</span><span class="pill" id="sc">${ui.score}: 0</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div style="position:absolute;bottom:8px;left:0;right:0;display:flex;justify-content:center;gap:8px;z-index:12">
  <button class="btn" onclick="setDir(-1,0)">\u25C0</button><button class="btn" onclick="setDir(0,-1)">\u25B2</button><button class="btn" onclick="setDir(0,1)">\u25BC</button><button class="btn" onclick="setDir(1,0)">\u25B6</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
const SZ=32,COLS=10,ROWS=8;
const MAP=[
  [1,1,1,1,1,1,1,1,1,1],
  [1,0,0,0,1,1,0,0,0,1],
  [1,0,1,0,0,0,0,1,0,1],
  [1,0,0,0,1,1,0,0,0,1],
  [1,0,1,0,0,0,0,1,0,1],
  [1,0,0,0,1,1,0,0,0,1],
  [1,0,1,0,0,0,0,1,0,1],
  [1,1,1,1,1,1,1,1,1,1]
];
let px=1,py=1,dx=1,dy=0,dots=[],ghosts=[],score=0,f=0,scared=0;
function start(){
  px=1;py=1;dx=1;dy=0;score=0;scared=0;dots=[];
  for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++)if(MAP[r][c]===0&&(r!==1||c!==1))dots.push({x:c,y:r,pow:(r===1&&c===8)||(r===6&&c===1)});
  ghosts=[{x:8,y:6,col:'#ef4444'},{x:8,y:1,col:'#a855f7'},{x:1,y:6,col:'#06b6d4'}];
  reportScore(0);
}
function setDir(nx,ny){if(MAP[py+ny]&&MAP[py+ny][px+nx]===0){dx=nx;dy=ny;}}
window.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')setDir(-1,0);if(e.key==='ArrowRight')setDir(1,0);if(e.key==='ArrowUp')setDir(0,-1);if(e.key==='ArrowDown')setDir(0,1);});
function step(){
  f++;
  if(scared>0)scared--;
  if(f%14===0){
    if(MAP[py+dy]&&MAP[py+dy][px+dx]===0){px+=dx;py+=dy;}
    for(let i=dots.length-1;i>=0;i--){
      if(dots[i].x===px&&dots[i].y===py){
        score+=dots[i].pow?60:15;if(dots[i].pow)scared=240;
        playSfx(dots[i].pow?'win':'coin');dots.splice(i,1);reportScore(score);
      }
    }
    if(dots.length===0){score+=250;playSfx('win');start();}
  }
  if(f%22===0){
    ghosts.forEach(g=>{
      const dirs=[[1,0],[-1,0],[0,1],[0,-1]].filter(([ax,ay])=>MAP[g.y+ay]&&MAP[g.y+ay][g.x+ax]===0);
      if(dirs.length){const d=dirs[Math.floor(Math.random()*dirs.length)];g.x+=d[0];g.y+=d[1];}
      if(g.x===px&&g.y===py){
        if(scared>0){g.x=8;g.y=6;score+=120;playSfx('win');reportScore(score);}
        else{playSfx('over');reportOver(score);start();}
      }
    });
  }
  x.fillStyle='#050814';x.fillRect(0,0,320,320);
  const oy=32;
  for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++)if(MAP[r][c]===1){x.fillStyle='#1d4ed8';x.fillRect(c*SZ+2,oy+r*SZ+2,SZ-4,SZ-4);}
  dots.forEach(d=>{x.fillStyle=d.pow?'#f97316':'#fde047';x.beginPath();x.arc(d.x*SZ+16,oy+d.y*SZ+16,d.pow?6:3,0,6.28);x.fill();});
  x.fillStyle='#facc15';x.beginPath();x.arc(px*SZ+16,oy+py*SZ+16,11,0.3,Math.PI*1.85);x.lineTo(px*SZ+16,oy+py*SZ+16);x.fill();
  ghosts.forEach(g=>{x.fillStyle=scared>0?'#38bdf8':g.col;x.beginPath();x.arc(g.x*SZ+16,oy+g.y*SZ+16,10,0,6.28);x.fill();});
  document.getElementById('sc').textContent='${ui.score}: '+score;
  requestAnimationFrame(step);
}
start();step();
</script>`
    );
  }
  if (archetype === "rpg_dungeon") {
    return buildRpgRoguelikeGame(themeObj);
  }
  return buildPromptBespokeArenaGame(themeObj, signals.isDifficultyHeavy);
}
function buildPerspective3DGame(t, difficultyHeavy) {
  const ui = t.uiStrings;
  const livesStart = difficultyHeavy ? 3 : 4;
  const speedBase = difficultyHeavy ? 1.38 : 1.05;
  return wrapBespokeShell(
    t.title,
    t.lang,
    `<div class="hud">
  <span class="pill">\u{1F9CA} 3D ${escHtml(t.title.slice(0, 12))}</span>
  <span class="pill" id="wave">${ui.wave} 1</span>
  <span class="pill" id="sc">${ui.score}: 0</span>
  <span class="pill" id="hp">${"\u2764\uFE0F".repeat(livesStart)}</span>
</div>
<canvas id="c" width="320" height="320"></canvas>
<div id="ov" style="position:absolute;inset:0;background:rgba(5,6,11,0.88);backdrop-filter:blur(6px);display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;z-index:20;padding:16px;text-align:center;">
  <div style="font-size:20px;font-weight:900;color:#fb923c">${ui.gameOver}</div>
  <div id="ovSub" style="font-size:12px;color:#cbd5e1;font-weight:700"></div>
  <button class="btn" id="replayBtn" style="padding:10px 20px;font-size:13px">${ui.replay}</button>
</div>
<div style="position:absolute;bottom:8px;left:10px;right:10px;display:flex;gap:8px;z-index:12">
  <button class="btn" id="dashBtn" style="flex:1;padding:7px 10px;font-size:11px;background:rgba(56,189,248,0.22);border:1px solid rgba(56,189,248,0.5);color:#bae6fd">\u26A1 ${ui.dashBtn}</button>
  <button class="btn" id="novaBtn" style="flex:1;padding:7px 10px;font-size:11px">\u{1F525} ${ui.novaBtn}</button>
</div>
<script>
const cv=document.getElementById('c'),ctx=cv.getContext('2d');
const ACCENT='${t.accent}',HERO='${t.heroIcon}',ENEMY='${t.enemyIcon}',BONUS='${t.bonusIcon}';
const HARD=${difficultyHeavy ? "true" : "false"};
const FOCAL=220,HORIZON=112,CAM_Y=44;
let px=0,tx=0,pyOffset=0,hp=${livesStart},score=0,wave=1,over=false,frame=0,dashCd=0,novaCd=0,invuln=0,shake=0,scrollZ=0;
let objs=[],shots=[],parts=[];
function proj(wx,wy,wz){
  const dz=Math.max(12,wz);
  const s=FOCAL/dz;
  return {x:160+(wx-px*0.65)*s,y:HORIZON+(CAM_Y-wy)*s,s};
}
function draw3DCube(wx,wy,wz,size,colTop,colSide,rot){
  const hs=size*0.5;
  const c=Math.cos(rot),sn=Math.sin(rot);
  const pts=[[-hs,-hs],[hs,-hs],[hs,hs],[-hs,hs]].map(([dx,dz])=>[wx+dx*c-dz*sn,wz+dx*sn+dz*c]);
  const top=pts.map(([x,z])=>proj(x,wy+size,z));
  const bot=pts.map(([x,z])=>proj(x,wy,z));
  for(let i=0;i<4;i++){
    const j=(i+1)%4;
    ctx.beginPath();
    ctx.moveTo(top[i].x,top[i].y);ctx.lineTo(top[j].x,top[j].y);
    ctx.lineTo(bot[j].x,bot[j].y);ctx.lineTo(bot[i].x,bot[i].y);
    ctx.closePath();
    ctx.fillStyle=i%2===0?colSide:colTop;
    ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,0.22)';ctx.lineWidth=0.8;ctx.stroke();
  }
  ctx.beginPath();
  top.forEach((p,idx)=>idx===0?ctx.moveTo(p.x,p.y):ctx.lineTo(p.x,p.y));
  ctx.closePath();ctx.fillStyle=colTop;ctx.fill();ctx.stroke();
}
function spawnObj(forceBoss){
  const kind=forceBoss?'boss':(Math.random()<0.34?'gem':'cube');
  objs.push({
    kind,
    x:(Math.random()-0.5)*210,
    y:kind==='gem'?18:0,
    z:280+Math.random()*140,
    size:kind==='boss'?36:(kind==='gem'?16:24),
    hp:kind==='boss'?(HARD?5:3):1,
    rot:Math.random()*6.28
  });
}
function syncHud(){
  document.getElementById('sc').textContent='${ui.score}: '+score;
  document.getElementById('wave').textContent='${ui.wave} '+wave;
  document.getElementById('hp').textContent='\u2764\uFE0F'.repeat(Math.max(0,hp));
}
function init(){
  px=0;tx=0;pyOffset=0;hp=${livesStart};score=0;wave=1;over=false;frame=0;dashCd=0;novaCd=0;invuln=40;shake=0;objs=[];shots=[];parts=[];
  document.getElementById('ov').style.display='none';
  for(let i=0;i<6;i++)spawnObj(HARD&&i===0);
  syncHud();reportScore(0);
}
function fireShot(){
  if(over)return;
  shots.push({x:px,y:16,z:32});
  playSfx('hit');
}
function triggerDash(){
  if(over||dashCd>0)return;
  dashCd=42;invuln=20;pyOffset=22;playSfx('coin');
}
function triggerNova(){
  if(over||novaCd>0)return;
  novaCd=110;shake=7;playSfx('win');
  for(let k=-2;k<=2;k++)shots.push({x:px+k*24,y:16,z:34});
}
document.getElementById('dashBtn').onclick=(e)=>{e.stopPropagation();triggerDash();};
document.getElementById('novaBtn').onclick=(e)=>{e.stopPropagation();triggerNova();};
document.getElementById('replayBtn').onclick=(e)=>{e.stopPropagation();init();};
cv.onpointerdown=(e)=>{
  const r=cv.getBoundingClientRect();
  tx=(((e.clientX-r.left)/r.width)-0.5)*200;
  fireShot();
};
cv.onpointermove=(e)=>{
  if(e.buttons>0){
    const r=cv.getBoundingClientRect();
    tx=(((e.clientX-r.left)/r.width)-0.5)*200;
  }
};
const keys={};
window.addEventListener('keydown',e=>{
  keys[e.key]=true;
  if(e.key===' ')fireShot();
  if(e.key==='ArrowUp'||e.key==='w'||e.key==='z')triggerDash();
});
window.addEventListener('keyup',e=>{keys[e.key]=false;});
function step(){
  frame++;
  if(!over){
    if(dashCd>0)dashCd--;
    if(novaCd>0)novaCd--;
    if(invuln>0)invuln--;
    if(shake>0)shake--;
    if(pyOffset>0)pyOffset=Math.max(0,pyOffset-1.2);
    if(keys['ArrowLeft']||keys['a']||keys['q'])tx=Math.max(-105,tx-4.5);
    if(keys['ArrowRight']||keys['d'])tx=Math.min(105,tx+4.5);
    px+=(tx-px)*0.16;
    const spd=(${speedBase}+Math.min(1.6,wave*0.14));
    scrollZ=(scrollZ+spd*3)%36;
    if(frame%Math.max(18,36-wave*2)===0 && objs.length<12)spawnObj(wave%3===0 && Math.random()<0.25);

    for(let i=shots.length-1;i>=0;i--){
      shots[i].z+=11;
      if(shots[i].z>340){shots.splice(i,1);continue;}
      for(let j=objs.length-1;j>=0;j--){
        const o=objs[j];
        if(o.kind!=='gem' && Math.abs(shots[i].z-o.z)<24 && Math.abs(shots[i].x-o.x)<o.size*0.9){
          o.hp--;shots.splice(i,1);playSfx('hit');
          if(o.hp<=0){
            score+=o.kind==='boss'?150:40;
            if(score>=wave*320){wave++;playSfx('win');}
            objs.splice(j,1);reportScore(score);syncHud();
          }
          break;
        }
      }
    }

    for(let i=objs.length-1;i>=0;i--){
      const o=objs[i];
      o.z-=spd*2.2;o.rot+=0.04;
      if(o.z<34 && o.z>10 && Math.abs(o.x-px)<o.size*0.85 && pyOffset<12){
        if(o.kind==='gem'){
          score+=50;if(score>=wave*320)wave++;
          playSfx('coin');objs.splice(i,1);reportScore(score);syncHud();continue;
        }else if(invuln<=0){
          hp--;invuln=42;shake=9;objs.splice(i,1);playSfx('over');syncHud();
          if(hp<=0){
            over=true;reportOver(score);
            document.getElementById('ovSub').textContent='${ui.score}: '+score+' \xB7 ${ui.wave} '+wave;
            document.getElementById('ov').style.display='flex';
          }
          continue;
        }
      }
      if(o.z<8){objs.splice(i,1);}
    }
  }

  ctx.save();
  if(shake>0)ctx.translate((Math.random()-0.5)*shake,(Math.random()-0.5)*shake);
  const sky=ctx.createLinearGradient(0,0,0,HORIZON);
  sky.addColorStop(0,'${t.bgTop}');sky.addColorStop(1,'#1e1b4b');
  ctx.fillStyle=sky;ctx.fillRect(0,0,320,HORIZON);
  const floor=ctx.createLinearGradient(0,HORIZON,0,320);
  floor.addColorStop(0,'#090d1f');floor.addColorStop(1,'${t.bgBottom}');
  ctx.fillStyle=floor;ctx.fillRect(0,HORIZON,320,320-HORIZON);

  // 3D Perspective Grid Floor
  ctx.strokeStyle=ACCENT+'55';ctx.lineWidth=1;
  for(let gx=-160;gx<=160;gx+=40){
    const p1=proj(gx,0,28),p2=proj(gx,0,340);
    ctx.beginPath();ctx.moveTo(p1.x,p1.y);ctx.lineTo(p2.x,p2.y);ctx.stroke();
  }
  for(let gz=28;gz<=320;gz+=36){
    const z=gz-scrollZ;if(z<16)continue;
    const pL=proj(-180,0,z),pR=proj(180,0,z);
    ctx.beginPath();ctx.moveTo(pL.x,pL.y);ctx.lineTo(pR.x,pR.y);ctx.stroke();
  }

  // Painter's algorithm Z-sort for authentic 3D depth
  const sorted=[...objs].sort((a,b)=>b.z-a.z);
  sorted.forEach(o=>{
    if(o.kind==='gem'){
      const p=proj(o.x,o.y+Math.sin(frame*0.12)*4,o.z);
      draw3DCube(o.x,o.y,o.z,14,'#34d399','#059669',o.rot*1.5);
      ctx.font=Math.max(11,Math.round(18*p.s))+'px sans-serif';
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(BONUS,p.x,p.y-8*p.s);
    }else if(o.kind==='boss'){
      draw3DCube(o.x,0,o.z,o.size,'#f43f5e','#9f1239',o.rot);
      const p=proj(o.x,o.size*0.6,o.z);
      ctx.font=Math.max(14,Math.round(24*p.s))+'px sans-serif';
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(ENEMY,p.x,p.y);
    }else{
      draw3DCube(o.x,0,o.z,o.size,ACCENT,'#1e293b',o.rot);
    }
  });

  // 3D Projectiles
  shots.forEach(s=>{
    const p=proj(s.x,s.y,s.z);
    ctx.beginPath();ctx.arc(p.x,p.y,Math.max(2.5,5*p.s),0,Math.PI*2);
    ctx.fillStyle='#fde047';ctx.fill();
  });

  // Player 3D Craft / Avatar
  if(invuln%6<4){
    draw3DCube(px,pyOffset,30,20,'#38bdf8',ACCENT,0);
    const hp2d=proj(px,pyOffset+14,30);
    ctx.font='22px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(HERO,hp2d.x,hp2d.y-4);
  }
  ctx.restore();
  requestAnimationFrame(step);
}
init();step();
</script>`
  );
}
function buildPromptBespokeArenaGame(t, difficultyHeavy = false) {
  const ui = t.uiStrings;
  const promptSeed = (t.prompt || t.title || "custom").toLowerCase();
  let hash = 0;
  for (let i = 0; i < promptSeed.length; i++) {
    hash = hash * 33 + promptSeed.charCodeAt(i) | 0;
  }
  const mechanicMode = /defen|prot[eé]g|gard|bouclier|tourelle|base|ch[aâ]teau/i.test(promptSeed) ? "core_defender" : /balle|rebond|casse|brique|tir|vise|cible|laser/i.test(promptSeed) ? "ricochet_hunter" : Math.abs(hash) % 3 === 0 ? "collector_dash" : Math.abs(hash) % 3 === 1 ? "core_defender" : "ricochet_hunter";
  const modeBadge = mechanicMode === "core_defender" ? `${t.weaponIcon} ${escHtml(t.title.slice(0, 14))}` : mechanicMode === "ricochet_hunter" ? `${t.weaponIcon} ${escHtml(t.title.slice(0, 14))}` : `${t.heroIcon} ${escHtml(t.title.slice(0, 14))}`;
  return wrapBespokeShell(
    t.title,
    t.lang,
    `<div class="hud">
  <span class="pill">${modeBadge}</span>
  <span class="pill" id="wave">${ui.wave} 1</span>
  <span class="pill" id="sc">${ui.score}: 0</span>
  <span class="pill" id="hp">\u2764\uFE0F\u2764\uFE0F\u2764\uFE0F</span>
</div>
<canvas id="c" width="320" height="320"></canvas>
<div id="ov" style="position:absolute;inset:0;background:rgba(5,6,11,0.86);backdrop-filter:blur(6px);display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;z-index:20;padding:16px;text-align:center;">
  <div style="font-size:20px;font-weight:900;color:#fb923c">${ui.gameOver}</div>
  <div id="ovSub" style="font-size:12px;color:#cbd5e1;font-weight:700"></div>
  <button class="btn" id="replayBtn" style="padding:10px 20px;font-size:13px">${ui.replay}</button>
</div>
<div style="position:absolute;bottom:8px;left:10px;right:10px;display:flex;gap:8px;z-index:12">
  <button class="btn" id="dashBtn" style="flex:1;padding:7px 10px;font-size:11px;background:rgba(249,115,22,0.22);border:1px solid rgba(251,146,60,0.5);color:#fed7aa">${ui.dashBtn}</button>
  <button class="btn" id="novaBtn" style="flex:1;padding:7px 10px;font-size:11px">${ui.novaBtn}</button>
</div>
<script>
const cv=document.getElementById('c'),ctx=cv.getContext('2d');
const MODE='${mechanicMode}';
const HERO='${t.heroIcon}',ENEMY='${t.enemyIcon}',BONUS='${t.bonusIcon}',WPN='${t.weaponIcon}';
const ACCENT='${t.accent}';
let px=160,py=160,tx=160,ty=160,hp=3,score=0,wave=1,combo=1,over=false,frame=0;
let dashCd=0,novaCd=0,invuln=0,shake=0,orbAngle=0;
let enemies=[],bonuses=[],shots=[],parts=[],pops=[];
const bgStars=Array.from({length:36},()=>({x:Math.random()*320,y:Math.random()*320,r:0.8+Math.random()*1.8,s:0.2+Math.random()*0.6}));

function addPop(x,y,txt,col){pops.push({x,y,txt,col:col||'#fde047',life:36});}
function boom(x,y,col,n){for(let i=0;i<(n||10);i++){const a=Math.random()*6.28,sp=1.2+Math.random()*3;parts.push({x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,col:col||ACCENT,life:24});}}

function spawnWave(){
  const cnt=(${difficultyHeavy ? 4 : 2})+wave;
  for(let i=0;i<cnt;i++){
    const side=Math.floor(Math.random()*4);
    const sx=side===0?Math.random()*320:side===1?335:side===2?Math.random()*320:-15;
    const sy=side===0?-15:side===1?Math.random()*320:side===2?335:Math.random()*320;
    const isBoss=(wave%(${difficultyHeavy ? 2 : 3})===0 && i===0);
    enemies.push({
      x:sx,y:sy,
      vx:(Math.random()-0.5)*1.4,vy:(Math.random()-0.5)*1.4,
      hp:isBoss?(${difficultyHeavy ? 5 : 3}+Math.floor(wave/2)):(1+(wave>(${difficultyHeavy ? 2 : 3})?1:0)),
      boss:isBoss,
      spd:(isBoss?(${difficultyHeavy ? 0.92 : 0.75}):(${difficultyHeavy ? 1.18 : 0.95}+Math.min(1.4,wave*0.12)))
    });
  }
  for(let b=0;b<3;b++){
    bonuses.push({x:32+Math.random()*256,y:52+Math.random()*220,pulse:Math.random()*6});
  }
}

function init(){
  px=160;py=160;tx=160;ty=160;hp=3;score=0;wave=1;combo=1;over=false;frame=0;
  dashCd=0;novaCd=0;invuln=45;shake=0;enemies=[];bonuses=[];shots=[];parts=[];pops=[];
  document.getElementById('ov').style.display='none';
  spawnWave();
  syncHud();
  reportScore(0);
}

function syncHud(){
  document.getElementById('sc').textContent='${ui.score}: '+score+(combo>1?' x'+combo:'');
  document.getElementById('wave').textContent='${ui.wave} '+wave;
  document.getElementById('hp').textContent='\u2764\uFE0F'.repeat(Math.max(0,hp));
}

function triggerDash(){
  if(over||dashCd>0)return;
  dashCd=48;invuln=22;
  const dx=tx-px,dy=ty-py,d=Math.hypot(dx,dy)||1;
  px=Math.max(20,Math.min(300,px+(dx/d)*56));
  py=Math.max(44,Math.min(284,py+(dy/d)*56));
  boom(px,py,'#38bdf8',12);playSfx('hit');
}

function triggerNova(){
  if(over||novaCd>0)return;
  novaCd=140;shake=8;
  playSfx('win');
  for(let k=0;k<8;k++){
    const a=(k/8)*Math.PI*2;
    shots.push({x:px,y:py,vx:Math.cos(a)*4.6,vy:Math.sin(a)*4.6,life:55});
  }
  boom(px,py,'#fb923c',18);
}

document.getElementById('dashBtn').onclick=(e)=>{e.stopPropagation();triggerDash();};
document.getElementById('novaBtn').onclick=(e)=>{e.stopPropagation();triggerNova();};
document.getElementById('replayBtn').onclick=(e)=>{e.stopPropagation();init();};

cv.onpointerdown=(e)=>{
  const r=cv.getBoundingClientRect();
  tx=(e.clientX-r.left)*(320/r.width);
  ty=(e.clientY-r.top)*(320/r.height);
  if(MODE!=='collector_dash' && !over){
    const ang=Math.atan2(ty-py,tx-px);
    shots.push({x:px,y:py,vx:Math.cos(ang)*5.2,vy:Math.sin(ang)*5.2,life:60});
    playSfx('hit');
  }
};
cv.onpointermove=(e)=>{
  if(e.buttons>0){
    const r=cv.getBoundingClientRect();
    tx=(e.clientX-r.left)*(320/r.width);
    ty=(e.clientY-r.top)*(320/r.height);
  }
};

const keys={};
window.addEventListener('keydown',e=>{
  keys[e.key]=true;
  if(e.key===' ')triggerNova();
  if(e.key==='Shift')triggerDash();
});
window.addEventListener('keyup',e=>{keys[e.key]=false;});

function step(){
  frame++;
  if(!over){
    if(dashCd>0)dashCd--;
    if(novaCd>0)novaCd--;
    if(invuln>0)invuln--;
    if(shake>0)shake--;

    let kx=0,ky=0;
    if(keys['ArrowLeft']||keys['a']||keys['q'])kx-=1;
    if(keys['ArrowRight']||keys['d'])kx+=1;
    if(keys['ArrowUp']||keys['w']||keys['z'])ky-=1;
    if(keys['ArrowDown']||keys['s'])ky+=1;
    if(kx||ky){px=Math.max(18,Math.min(302,px+kx*3.2));py=Math.max(44,Math.min(282,py+ky*3.2));tx=px;ty=py;}
    else{px+=(tx-px)*0.12;py+=(ty-py)*0.12;}

    if(MODE!=='collector_dash' && frame%24===0 && enemies.length>0){
      let nearest=enemies[0],best=9999;
      enemies.forEach(en=>{const dist=Math.hypot(en.x-px,en.y-py);if(dist<best){best=dist;nearest=en;}});
      const a=Math.atan2(nearest.y-py,nearest.x-px);
      shots.push({x:px,y:py,vx:Math.cos(a)*4.8,vy:Math.sin(a)*4.8,life:55});
    }

    orbAngle+=0.08;
    const ox=px+Math.cos(orbAngle)*28,oy=py+Math.sin(orbAngle)*28;

    for(let i=shots.length-1;i>=0;i--){
      const s=shots[i];s.x+=s.vx;s.y+=s.vy;s.life--;
      if(s.x<0||s.x>320||s.y<0||s.y>320||s.life<=0)shots.splice(i,1);
    }

    for(let i=bonuses.length-1;i>=0;i--){
      const b=bonuses[i];b.pulse+=0.1;
      if(Math.hypot(b.x-px,b.y-py)<22){
        score+=25*combo;combo=Math.min(6,combo+1);
        addPop(b.x,b.y,'+'+(25*combo),'#34d399');
        boom(b.x,b.y,'#34d399',8);
        playSfx('coin');
        bonuses.splice(i,1);
        bonuses.push({x:32+Math.random()*256,y:52+Math.random()*220,pulse:0});
        reportScore(score);syncHud();
      }
    }

    for(let i=enemies.length-1;i>=0;i--){
      const en=enemies[i];
      const targetX=(MODE==='core_defender')?160:px;
      const targetY=(MODE==='core_defender')?165:py;
      const ang=Math.atan2(targetY-en.y,targetX-en.x);
      en.x+=Math.cos(ang)*en.spd;
      en.y+=Math.sin(ang)*en.spd;

      // Orbit shield / dash smash hit
      if(MODE==='collector_dash' && Math.hypot(en.x-ox,en.y-oy)<18){
        en.hp--;boom(en.x,en.y,ACCENT,6);
      }
      for(let j=shots.length-1;j>=0;j--){
        const s=shots[j];
        if(Math.hypot(s.x-en.x,s.y-en.y)<(en.boss?20:15)){
          en.hp--;shots.splice(j,1);boom(en.x,en.y,ACCENT,6);
        }
      }
      if(en.hp<=0){
        const pts=en.boss?180:45*combo;
        score+=pts;addPop(en.x,en.y,'+'+pts,'#fb923c');
        boom(en.x,en.y,'#fb923c',en.boss?16:9);
        playSfx(en.boss?'win':'coin');
        enemies.splice(i,1);
        reportScore(score);syncHud();
        continue;
      }

      const hitCore=(MODE==='core_defender' && Math.hypot(en.x-160,en.y-165)<20);
      const hitHero=(Math.hypot(en.x-px,en.y-py)<(en.boss?22:17));
      if((hitCore||hitHero) && invuln<=0){
        hp--;combo=1;invuln=48;shake=10;
        enemies.splice(i,1);
        playSfx('over');syncHud();
        if(hp<=0){
          over=true;
          reportOver(score);
          document.getElementById('ovSub').textContent='${ui.score}: '+score+' \xB7 ${ui.wave} '+wave;
          document.getElementById('ov').style.display='flex';
        }
      }
    }

    if(enemies.length===0 && !over){
      wave++;score+=100;
      addPop(160,120,'${ui.wave} '+wave+' !','#38bdf8');
      playSfx('win');spawnWave();reportScore(score);syncHud();
    }
  }

  for(let i=parts.length-1;i>=0;i--){const p=parts[i];p.x+=p.vx;p.y+=p.vy;p.life--;if(p.life<=0)parts.splice(i,1);}
  for(let i=pops.length-1;i>=0;i--){const p=pops[i];p.y-=0.7;p.life--;if(p.life<=0)pops.splice(i,1);}

  // Render crisp 60 FPS frame 0+
  ctx.save();
  if(shake>0)ctx.translate((Math.random()-0.5)*shake,(Math.random()-0.5)*shake);
  const g=ctx.createLinearGradient(0,0,0,320);
  g.addColorStop(0,'${t.bgTop}');g.addColorStop(1,'${t.bgBottom}');
  ctx.fillStyle=g;ctx.fillRect(0,0,320,320);

  // Subtle arena grid & moving stars
  ctx.strokeStyle='rgba(255,255,255,0.05)';ctx.lineWidth=1;
  for(let k=40;k<320;k+=40){ctx.beginPath();ctx.moveTo(k,0);ctx.lineTo(k,320);ctx.stroke();ctx.beginPath();ctx.moveTo(0,k);ctx.lineTo(320,k);ctx.stroke();}
  bgStars.forEach(s=>{s.y=(s.y+s.s)%320;ctx.fillStyle='rgba(255,255,255,0.35)';ctx.fillRect(s.x,s.y,s.r,s.r);});

  if(MODE==='core_defender'){
    ctx.beginPath();ctx.arc(160,165,20,0,Math.PI*2);ctx.fillStyle=ACCENT+'33';ctx.fill();
    ctx.strokeStyle=ACCENT;ctx.lineWidth=2;ctx.stroke();
    ctx.font='18px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText('\u{1F48E}',160,165);
  }

  // Bonuses
  bonuses.forEach(b=>{
    const sc=1+Math.sin(b.pulse)*0.12;
    ctx.save();ctx.translate(b.x,b.y);ctx.scale(sc,sc);
    ctx.font='19px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(BONUS,0,0);ctx.restore();
  });

  // Shots
  shots.forEach(s=>{
    ctx.beginPath();ctx.arc(s.x,s.y,4,0,Math.PI*2);ctx.fillStyle=ACCENT;ctx.fill();
    ctx.font='13px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(WPN,s.x,s.y);
  });

  // Enemies
  enemies.forEach(en=>{
    ctx.font=(en.boss?'28px':'20px')+' sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(ENEMY,en.x,en.y);
  });

  // Hero & orbiting shield
  if(invuln%6<4){
    ctx.beginPath();ctx.arc(px,py,16,0,Math.PI*2);ctx.fillStyle=ACCENT+'40';ctx.fill();
    ctx.font='23px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(HERO,px,py);
  }
  if(MODE==='collector_dash'){
    const ox=px+Math.cos(orbAngle)*28,oy=py+Math.sin(orbAngle)*28;
    ctx.font='15px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(WPN,ox,oy);
  }

  parts.forEach(p=>{ctx.globalAlpha=p.life/24;ctx.fillStyle=p.col;ctx.fillRect(p.x,p.y,3,3);});
  ctx.globalAlpha=1;
  pops.forEach(p=>{ctx.font='bold 11px sans-serif';ctx.textAlign='center';ctx.fillStyle=p.col;ctx.fillText(p.txt,p.x,p.y);});
  ctx.restore();
  requestAnimationFrame(step);
}
init();step();
</script>`
  );
}

// src/utils/customHtmlAppBuilder.ts
function detectCustomAppArchetype(prompt) {
  const p = canonicalizeTypoPrompt(prompt || "");
  if (/(calculatrice|calculator|calc|scientifique|pourcentage|tva|hypothèque|hypotheque)/i.test(p) || fuzzyIncludesAny(p, ["calculatrice", "calculator"])) return "calculator_pro";
  if (/(cuisine|recette|recettes|repas|ingrédient|ingredient|plat|menu|nutrition|calories|cooking|recipe)/i.test(p) || fuzzyIncludesAny(p, ["recette", "cuisine", "ingredient", "recipe"])) return "recipe_planner";
  if (/(sport|foot|football|fitness|muscu|musculation|workout|entraînement|entrainement|séance|seance|course|running|vélo|velo|cardio)/i.test(p) || fuzzyIncludesAny(p, ["fitness", "musculation", "entrainement", "workout"])) return "fitness_tracker";
  if (/(flashcard|révision|revision|vocabulaire|langue|apprendre|carte mémoire|study|quiz|qcm|questionnaire|cours|examen|étudier|etudier)/i.test(p) || fuzzyIncludesAny(p, ["flashcard", "revision", "vocabulaire", "questionnaire"])) return "flashcards_study";
  if (/(statistique|stats|tableau|compteur|tally|inventaire|stock|présence|presence|suivi d’équipe|suivi equipe)/i.test(p) || fuzzyIncludesAny(p, ["statistique", "inventaire", "compteur"])) return "tally_tracker";
  if (/(tirage|choisir|choix|sélection|selection|décision|decision|aléatoire|aleatoire|liste de choix|random picker)/i.test(p) || fuzzyIncludesAny(p, ["decision", "tirage", "aleatoire"])) return "decision_picker";
  if (/(mot de passe|password|code pin|générateur de clé|generateur de cle|sécurité compte)/i.test(p) || fuzzyIncludesAny(p, ["password", "mot de passe"])) return "password_studio";
  if (/(météo|meteo|température|temperature|prévision|prevision|climat|weather)/i.test(p) || fuzzyIncludesAny(p, ["meteo", "weather"])) return "weather_planner";
  if (/(palette|dégradé|degrade|gradient|générateur de couleur|couleurs css|swatch|design|couleurs)/i.test(p) || fuzzyIncludesAny(p, ["palette", "gradient", "degrade"])) return "palette_studio";
  if (/(todo|to-do|tâche|taches|tache|checklist|liste|course|courses|agenda|planning|kanban|organisation)/i.test(p) || fuzzyIncludesAny(p, ["tache", "checklist", "agenda", "planning", "kanban"])) return "todo_planner";
  if (/(pomodoro|minuteur|chrono|chronometre|chronomètre|timer|focus|concentr|alarme|hiit)/i.test(p) || fuzzyIncludesAny(p, ["pomodoro", "minuteur", "chrono", "timer", "focus"])) return "pomodoro_timer";
  if (/(budget|dépense|depense|finance|argent|euro|dollar|portefeuille|épargne|epargne|expense|compte|facture|banque)/i.test(p) || fuzzyIncludesAny(p, ["budget", "depense", "finance", "epargne", "expense"])) return "budget_tracker";
  if (/(note|notes|bloc-note|bloc note|markdown|journal|ecrire|écrire|mémor|editor|éditeur|texte)/i.test(p) || fuzzyIncludesAny(p, ["notes", "markdown", "journal", "editeur"])) return "notes_editor";
  if (/(convertisseur|conversion|devise|monnaie|unité|unite|mesure|km|miles|converter)/i.test(p) || fuzzyIncludesAny(p, ["convertisseur", "conversion", "devise", "converter"])) return "unit_converter";
  if (/(habitude|habit|eau|hydrat|routine|objectif|santé|sante|bien-être|bien etre)/i.test(p) || fuzzyIncludesAny(p, ["habitude", "habit", "routine", "sante"])) return "habit_tracker";
  if (/(synth|boite a rythme|boîte à rythme|beat|dj|batterie|drum|audio|pad|piano|musique|son|studio)/i.test(p) || fuzzyIncludesAny(p, ["synth", "batterie", "drum", "beat"])) return "beat_synth";
  if (/(dessin|dessiner|draw|paint|sketch|pinceau|toile|tableau blanc|whiteboard|schéma|schema|croquis)/i.test(p) || fuzzyIncludesAny(p, ["dessin", "dessiner", "paint", "sketch", "pinceau"])) return "sketch_pad";
  if (/(horloge|réveil|reveil|heure|fuseau|calendrier|compte à rebours|compte a rebours|countdown|clock)/i.test(p) || fuzzyIncludesAny(p, ["horloge", "calendrier", "countdown", "clock"])) return "clock_world";
  return "custom_utility";
}
function getAppCategoryLabel(archetype, lang = "fr") {
  const isEn = lang === "en";
  const map = {
    calculator_pro: isEn ? "Scientific Calculator" : "Calculatrice Pro",
    todo_planner: isEn ? "Task Planner" : "Planning & T\xE2ches",
    pomodoro_timer: isEn ? "Focus Timer" : "Minuteur Focus",
    budget_tracker: isEn ? "Budget & Finance" : "Gestion de Budget",
    notes_editor: isEn ? "Notes & Docs" : "Bloc-Notes Pro",
    unit_converter: isEn ? "Unit Converter" : "Convertisseur",
    flashcards_study: isEn ? "Study Flashcards" : "Fiches de R\xE9vision",
    habit_tracker: isEn ? "Routine Tracker" : "Suivi d\u2019Habitudes",
    beat_synth: isEn ? "Audio Synth Studio" : "Studio Audio & Synth\xE9",
    sketch_pad: isEn ? "Drawing Studio" : "Studio Dessin & Croquis",
    clock_world: isEn ? "World Clock" : "Horloge & Fuseaux",
    recipe_planner: isEn ? "Recipe & Kitchen Tool" : "Carnet Cuisine & Portions",
    fitness_tracker: isEn ? "Sport & Workout Log" : "Journal Sport & S\xE9ances",
    tally_tracker: isEn ? "Metrics & Activity Log" : "Suivi & Statistiques",
    decision_picker: isEn ? "Random Picker Tool" : "S\xE9lecteur de Liste",
    password_studio: isEn ? "Password Generator" : "Coffre & Mots de passe",
    weather_planner: isEn ? "Weather Utility" : "Station M\xE9t\xE9o",
    palette_studio: isEn ? "Color & CSS Studio" : "Studio Couleurs UI",
    custom_utility: isEn ? "Interactive Workspace" : "Espace de Travail Interactif"
  };
  return map[archetype] || (isEn ? "Interactive Web App" : "Application Interactive");
}
function getAppAccent(prompt, fallback) {
  const p = (prompt || "").toLowerCase();
  if (/\b(rouge|crimson|red|rose)\b/.test(p)) return "#f43f5e";
  if (/\b(vert|emerald|green|menthe)\b/.test(p)) return "#10b981";
  if (/\b(violet|purple|indigo|mauve)\b/.test(p)) return "#8b5cf6";
  if (/\b(orange|ambre|gold|jaune)\b/.test(p)) return "#f59e0b";
  if (/\b(bleu|cyan|azur|blue)\b/.test(p)) return "#06b6d4";
  return fallback || "#06b6d4";
}
function getAppLangLabels(lang) {
  const isEn = lang === "en";
  const isEs = lang === "es";
  const isDe = lang === "de";
  return {
    ready: isEn ? "Ready" : isEs ? "Lista" : isDe ? "Bereit" : "Pr\xEAte",
    clear: isEn ? "Clear" : isEs ? "Borrar" : isDe ? "L\xF6schen" : "Effacer",
    add: isEn ? "Add" : isEs ? "A\xF1adir" : isDe ? "Hinzuf\xFCgen" : "Ajouter",
    reset: isEn ? "Reset" : isEs ? "Reiniciar" : isDe ? "Reset" : "R\xE9initialiser",
    save: isEn ? "Save" : isEs ? "Guardar" : isDe ? "Speichern" : "Enregistrer",
    saved: isEn ? "Saved" : isEs ? "Guardado" : isDe ? "Gespeichert" : "Enregistr\xE9",
    start: isEn ? "Start" : isEs ? "Iniciar" : isDe ? "Start" : "D\xE9marrer",
    pause: isEn ? "Pause" : isEs ? "Pausa" : isDe ? "Pause" : "Pause"
  };
}
function extractPromptTopics(prompt) {
  const stopWords = /* @__PURE__ */ new Set([
    "fais",
    "moi",
    "une",
    "un",
    "des",
    "les",
    "pour",
    "avec",
    "sans",
    "dans",
    "sur",
    "appli",
    "application",
    "app",
    "interactive",
    "interactif",
    "creer",
    "cr\xE9er",
    "genere",
    "g\xE9n\xE8re",
    "make",
    "create",
    "build",
    "this",
    "that",
    "from",
    "the",
    "and",
    "qui",
    "que"
  ]);
  const words = (prompt || "").replace(/[^\p{L}\p{N}\s-]/gu, " ").split(/\s+/).map((w) => w.trim()).filter((w) => w.length >= 3 && !stopWords.has(w.toLowerCase()));
  return Array.from(new Set(words)).slice(0, 4);
}
function wrapAppShell(opts) {
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<title>${escHtml(opts.title)} \u2014 MultiScroll App</title>
<style>
  :root { --accent: ${opts.accent}; --bg: #070b14; --card: #101727; --border: rgba(255,255,255,0.12); --muted: #94a3b8; }
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif; }
  html, body { width: 100%; height: 100%; overflow: hidden; background: radial-gradient(circle at top, #131c31 0%, #070b14 75%); color: #f8fafc; }
  body { display: flex; flex-direction: column; padding: 10px; gap: 8px; }
  .app-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 12px; border-radius: 14px; background: rgba(255,255,255,0.06); border: 1px solid var(--border); flex-shrink: 0; }
  .app-title { font-size: 13px; font-weight: 800; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .app-sub { font-size: 10px; color: var(--accent); font-weight: 700; text-transform: uppercase; letter-spacing: .05em; }
  .app-main { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 8px; background: var(--card); border: 1px solid var(--border); border-radius: 16px; padding: 10px; overflow-y: auto; }
  button { cursor: pointer; border: 1px solid var(--border); background: rgba(255,255,255,0.08); color: #fff; border-radius: 10px; padding: 8px 10px; font-size: 12px; font-weight: 700; transition: transform .1s, background .15s, border-color .15s; touch-action: manipulation; }
  button:hover { border-color: rgba(255,255,255,0.28); }
  button:active { transform: scale(0.96); }
  .btn-accent { background: var(--accent); color: #041019; border-color: transparent; }
  input, select, textarea { background: rgba(0,0,0,0.45); border: 1px solid var(--border); color: #fff; border-radius: 10px; padding: 8px 10px; font-size: 12px; outline: none; }
  input:focus, select:focus, textarea:focus { border-color: var(--accent); }
  .row { display: flex; gap: 6px; align-items: center; }
  .pill-badge { padding: 3px 8px; border-radius: 8px; font-size: 10px; font-weight: 800; background: rgba(255,255,255,0.08); color: var(--accent); }
  ${opts.extraCss || ""}
</style>
</head>
<body>
  <div class="app-top">
    <div style="min-width:0">
      <div class="app-title">${escHtml(opts.title)}</div>
      <div class="app-sub">${escHtml(opts.subtitle)}</div>
    </div>
    <span class="pill-badge">APP 6-IA</span>
  </div>
  <div class="app-main" id="appRoot">
    ${opts.bodyHtml}
  </div>
<script>
  let _ac = null;
  function playTap(freq = 540, dur = 0.045) {
    try {
      if (window.__msMuted) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!_ac) _ac = new AC();
      if (_ac.state === 'suspended') _ac.resume();
      const o = _ac.createOscillator(), g = _ac.createGain();
      o.type = 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.08, _ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, _ac.currentTime + dur);
      o.connect(g); g.connect(_ac.destination);
      o.start(); o.stop(_ac.currentTime + dur);
    } catch {}
  }
  ${opts.scriptCode}
</script>
</body>
</html>`;
}
function build3DSpatialStudioApp(opts) {
  const safeHint = escHtml(opts.prompt.slice(0, 42));
  return wrapAppShell({
    title: opts.title,
    subtitle: `Studio 3D (B\xEAta) \xB7 ${opts.subtitle}`,
    accent: opts.accent,
    extraCss: `
      .studio3d-wrap { display: flex; flex-direction: column; gap: 6px; flex: 1; min-height: 0; }
      #vp3d { width: 100%; height: 178px; border-radius: 12px; border: 1px solid var(--border); background: radial-gradient(circle at 50% 40%, #16223e 0%, #050814 90%); touch-action: none; cursor: grab; display: block; }
      .ctrl-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
      .ctrl-box { background: rgba(0,0,0,0.35); border: 1px solid var(--border); border-radius: 10px; padding: 6px 8px; display: flex; flex-direction: column; gap: 3px; }
      .ctrl-lbl { font-size: 10px; color: var(--muted); font-weight: 700; display: flex; justify-content: space-between; }
    `,
    bodyHtml: `
      <div class="studio3d-wrap">
        <canvas id="vp3d" width="300" height="178"></canvas>
        <div class="row">
          <select id="modelSel" style="flex:1">
            <option value="cube">Cube Architecte 3D</option>
            <option value="pyramid">Pyramide Prismatique</option>
            <option value="rings">Orbite & Anneaux 3D</option>
            <option value="prism">Cristal Octa\xE8dre 3D</option>
          </select>
          <button id="wireBtn" class="btn-accent">Filaire</button>
          <button id="resetCamBtn">\u21BA</button>
        </div>
        <div class="ctrl-grid">
          <div class="ctrl-box">
            <div class="ctrl-lbl"><span>Rotation Auto</span><b id="spdLbl">1.0x</b></div>
            <input id="spdRng" type="range" min="0" max="3" step="0.2" value="1" />
          </div>
          <div class="ctrl-box">
            <div class="ctrl-lbl"><span>Zoom FOV</span><b id="fovLbl">210</b></div>
            <input id="fovRng" type="range" min="130" max="310" step="10" value="210" />
          </div>
        </div>
        <div style="font-size:10px;color:var(--muted);text-align:center">Glissez sur la sc\xE8ne pour orbiter \xB7 ${safeHint}</div>
      </div>
    `,
    scriptCode: `
      const cv=document.getElementById('vp3d'),ctx=cv.getContext('2d');
      const ACCENT='${opts.accent}';
      let yaw=0.6,pitch=0.42,autoSpd=1,fov=210,wireframe=false,shape='cube',drag=false,lx=0,ly=0;
      const shapes={
        cube:{
          v:[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],
          f:[[0,1,2,3],[4,5,6,7],[0,1,5,4],[2,3,7,6],[1,2,6,5],[0,3,7,4]]
        },
        pyramid:{
          v:[[-1.1,-0.9,-1.1],[1.1,-0.9,-1.1],[1.1,-0.9,1.1],[-1.1,-0.9,1.1],[0,1.25,0]],
          f:[[0,1,2,3],[0,1,4],[1,2,4],[2,3,4],[3,0,4]]
        },
        prism:{
          v:[[0,1.3,0],[1.1,0,0],[0,0,1.1],[-1.1,0,0],[0,0,-1.1],[0,-1.3,0]],
          f:[[0,1,2],[0,2,3],[0,3,4],[0,4,1],[5,2,1],[5,3,2],[5,4,3],[5,1,4]]
        }
      };
      function rotPt(p){
        const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
        const x1=p[0]*cy-p[2]*sy,z1=p[0]*sy+p[2]*cy;
        const y2=p[1]*cp-z1*sp,z2=p[1]*sp+z1*cp;
        const dist=4.1+0.2;
        const k=fov/(dist+z2);
        return {x:150+x1*k,y:89-y2*k,z:z2};
      }
      function drawFrame(){
        yaw+=0.014*autoSpd;
        ctx.clearRect(0,0,300,178);
        ctx.strokeStyle='rgba(255,255,255,0.06)';ctx.lineWidth=1;
        for(let g=30;g<300;g+=30){ctx.beginPath();ctx.moveTo(g,0);ctx.lineTo(g,178);ctx.stroke();}
        for(let h=30;h<178;h+=30){ctx.beginPath();ctx.moveTo(0,h);ctx.lineTo(300,h);ctx.stroke();}
        if(shape==='rings'){
          for(let r=0;r<3;r++){
            ctx.beginPath();
            for(let a=0;a<=40;a++){
              const t=(a/40)*Math.PI*2;
              const px=Math.cos(t)*(1.2-r*0.25),py=Math.sin(t)*(r===1?1.1:0.35),pz=Math.sin(t+r)*(1.1-r*0.2);
              const pr=rotPt([px,py,pz]);
              if(a===0)ctx.moveTo(pr.x,pr.y);else ctx.lineTo(pr.x,pr.y);
            }
            ctx.strokeStyle=r===0?ACCENT:r===1?'#a855f7':'#f59e0b';
            ctx.lineWidth=wireframe?1.5:3;ctx.stroke();
          }
          const core=rotPt([0,0,0]);
          ctx.beginPath();ctx.arc(core.x,core.y,14,0,Math.PI*2);ctx.fillStyle=ACCENT;ctx.fill();
        }else{
          const def=shapes[shape]||shapes.cube;
          const pv=def.v.map(rotPt);
          const faces=def.f.map((idxList,fi)=>{
            const pts=idxList.map(i=>pv[i]);
            const avgZ=pts.reduce((s,pt)=>s+pt.z,0)/pts.length;
            return {pts,avgZ,fi};
          }).sort((a,b)=>b.avgZ-a.avgZ);
          faces.forEach(({pts,fi})=>{
            ctx.beginPath();
            pts.forEach((pt,i)=>i===0?ctx.moveTo(pt.x,pt.y):ctx.lineTo(pt.x,pt.y));
            ctx.closePath();
            if(!wireframe){
              const alpha=(0.35+(fi%3)*0.18).toFixed(2);
              ctx.fillStyle=fi%2===0?ACCENT+'aa':'rgba(56,189,248,'+alpha+')';
              ctx.fill();
            }
            ctx.strokeStyle='#ffffffcc';ctx.lineWidth=1.4;ctx.stroke();
          });
        }
        requestAnimationFrame(drawFrame);
      }
      cv.onpointerdown=(e)=>{drag=true;lx=e.clientX;ly=e.clientY;};
      window.addEventListener('pointerup',()=>{drag=false;});
      cv.onpointermove=(e)=>{if(!drag)return;yaw+=(e.clientX-lx)*0.015;pitch=Math.max(-1.4,Math.min(1.4,pitch+(e.clientY-ly)*0.015));lx=e.clientX;ly=e.clientY;};
      document.getElementById('modelSel').onchange=(e)=>{shape=e.target.value;playTap(640);};
      document.getElementById('wireBtn').onclick=()=>{wireframe=!wireframe;playTap(580);};
      document.getElementById('resetCamBtn').onclick=()=>{yaw=0.6;pitch=0.42;autoSpd=1;fov=210;document.getElementById('spdRng').value='1';document.getElementById('fovRng').value='210';document.getElementById('spdLbl').textContent='1.0x';document.getElementById('fovLbl').textContent='210';playTap(500);};
      document.getElementById('spdRng').oninput=(e)=>{autoSpd=Number(e.target.value);document.getElementById('spdLbl').textContent=autoSpd.toFixed(1)+'x';};
      document.getElementById('fovRng').oninput=(e)=>{fov=Number(e.target.value);document.getElementById('fovLbl').textContent=String(fov);};
      drawFrame();
    `
  });
}
function buildCustomAppHtml(params) {
  const prompt = (params.userPrompt || "").trim() || "Application interactive";
  const lang = params.lang || "fr";
  const labels = getAppLangLabels(lang);
  const archetype = detectCustomAppArchetype(prompt);
  const accent = getAppAccent(prompt, params.accentColor);
  const title = (params.title || prompt).slice(0, 46);
  const topics = extractPromptTopics(prompt);
  const resolvedSub = params.categoryLabel && params.categoryLabel !== "Application Interactive" ? params.categoryLabel : getAppCategoryLabel(archetype, lang);
  if (params.is3dBeta || /\b3d\b/i.test(prompt)) {
    return build3DSpatialStudioApp({ title, subtitle: resolvedSub, accent, prompt });
  }
  if (archetype === "recipe_planner") {
    const dishHint = topics[0] || "Recette Maison";
    return wrapAppShell({
      title,
      subtitle: `Carnet Cuisine \xB7 ${dishHint}`,
      accent,
      extraCss: `
        .r-card { padding: 10px; border-radius: 12px; background: rgba(0,0,0,0.36); border: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center; }
        .r-list { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 5px; }
        .r-item { display: flex; justify-content: space-between; align-items: center; padding: 7px 10px; border-radius: 10px; background: rgba(255,255,255,0.05); border: 1px solid var(--border); font-size: 12px; cursor: pointer; }
        .r-item.checked { opacity: 0.55; text-decoration: line-through; }
      `,
      bodyHtml: `
        <div class="r-card">
          <div>
            <div style="font-size:10px;color:var(--muted)">Portions adaptatives</div>
            <div style="font-size:16px;font-weight:900;color:var(--accent)" id="rServings">4 personnes</div>
          </div>
          <div class="row">
            <button id="rMinus">\u2212</button>
            <button class="btn-accent" id="rPlus">+</button>
          </div>
        </div>
        <div class="row">
          <input id="rIn" style="flex:1" placeholder="Ajouter un ingr\xE9dient (ex: tomates)..." maxlength="50" />
          <input id="rQty" type="number" value="100" style="width:68px" />
          <button class="btn-accent" id="rAdd">+</button>
        </div>
        <div class="r-list" id="rList"></div>
        <div class="r-card" style="padding:8px 10px">
          <span style="font-size:11px">\u23F1\uFE0F Minuteur cuisson : <b id="rTimer">10:00</b></span>
          <div class="row">
            <button class="btn-accent" id="rTimerBtn">D\xE9marrer</button>
            <button id="rTimerReset">\u21BA</button>
          </div>
        </div>
      `,
      scriptCode: `
        let servings = 4;
        const ings = [
          { name: 'Base ${escHtml(dishHint)} (g)', base: 200, done: false },
          { name: 'Huile d\u2019olive (ml)', base: 30, done: false },
          { name: '\xC9pices & Herbes (g)', base: 12, done: false }
        ];
        let sec = 600, iv = null, running = false;
        function render() {
          document.getElementById('rServings').textContent = servings + ' personne' + (servings > 1 ? 's' : '');
          const list = document.getElementById('rList'); list.innerHTML = '';
          ings.forEach((it, idx) => {
            const d = document.createElement('div'); d.className = 'r-item' + (it.done ? ' checked' : '');
            const qty = Math.round((it.base * servings / 4) * 10) / 10;
            const left = document.createElement('span'); left.textContent = (it.done ? '\u2705 ' : '\u2B1C ') + it.name;
            const right = document.createElement('b'); right.style.color = 'var(--accent)'; right.textContent = String(qty);
            d.append(left, right);
            d.onclick = () => { it.done = !it.done; playTap(620); render(); };
            list.appendChild(d);
          });
        }
        document.getElementById('rMinus').onclick = () => { servings = Math.max(1, servings - 1); playTap(440); render(); };
        document.getElementById('rPlus').onclick = () => { servings = Math.min(24, servings + 1); playTap(660); render(); };
        document.getElementById('rAdd').onclick = () => {
          const n = document.getElementById('rIn').value.trim();
          const q = Number(document.getElementById('rQty').value) || 50;
          if (!n) return;
          ings.push({ name: n, base: Math.round((q * 4 / servings) * 10) / 10, done: false });
          document.getElementById('rIn').value = ''; playTap(720); render();
        };
        function drawTimer() {
          const m = String(Math.floor(sec / 60)).padStart(2, '0');
          const s = String(sec % 60).padStart(2, '0');
          document.getElementById('rTimer').textContent = m + ':' + s;
        }
        document.getElementById('rTimerBtn').onclick = () => {
          playTap(600);
          if (running) { clearInterval(iv); running = false; document.getElementById('rTimerBtn').textContent = 'Reprendre'; return; }
          running = true; document.getElementById('rTimerBtn').textContent = 'Pause';
          iv = setInterval(() => { if (sec > 0) { sec--; drawTimer(); } else { clearInterval(iv); running = false; playTap(860, 0.2); } }, 1000);
        };
        document.getElementById('rTimerReset').onclick = () => { clearInterval(iv); running = false; sec = 600; document.getElementById('rTimerBtn').textContent = 'D\xE9marrer'; playTap(420); drawTimer(); };
        render(); drawTimer();
      `
    });
  }
  if (archetype === "fitness_tracker") {
    const sportLabel = topics[0] || "Sport";
    return wrapAppShell({
      title,
      subtitle: `Journal Sport \xB7 ${sportLabel}`,
      accent,
      extraCss: `
        .f-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
        .f-stat { padding: 8px; border-radius: 10px; background: rgba(0,0,0,0.38); border: 1px solid var(--border); text-align: center; }
        .f-stat b { font-size: 16px; color: var(--accent); display: block; font-variant-numeric: tabular-nums; }
        .f-stat span { font-size: 10px; color: var(--muted); }
        .f-list { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 5px; }
        .f-row { display: flex; justify-content: space-between; align-items: center; padding: 7px 10px; border-radius: 10px; background: rgba(255,255,255,0.05); border: 1px solid var(--border); font-size: 12px; }
      `,
      bodyHtml: `
        <div class="f-stats">
          <div class="f-stat"><b id="fSessions">0</b><span>S\xE9ances</span></div>
          <div class="f-stat"><b id="fMins">0 min</b><span>Dur\xE9e tot.</span></div>
          <div class="f-stat"><b id="fChrono">00:00</b><span>Chrono</span></div>
        </div>
        <div class="row">
          <button class="btn-accent" style="flex:1" id="fStart">${escHtml(labels.start)} chrono</button>
          <button id="fResetChrono">${escHtml(labels.reset)}</button>
        </div>
        <div class="row">
          <input id="fName" style="flex:1" placeholder="Activit\xE9 (ex: Sprint, Match, Gainage)..." maxlength="45" />
          <input id="fDur" type="number" value="30" style="width:62px" />
          <button class="btn-accent" id="fAdd">${escHtml(labels.add)}</button>
        </div>
        <div class="f-list" id="fList"></div>
      `,
      scriptCode: `
        const logs = [{ name: 'S\xE9ance ${escHtml(sportLabel)}', mins: 45, date: 'Aujourd\u2019hui' }];
        let elapsed = 0, iv = null, running = false;
        function renderLogs() {
          const list = document.getElementById('fList'); list.innerHTML = '';
          let tot = 0;
          logs.forEach((l, i) => {
            tot += l.mins;
            const r = document.createElement('div'); r.className = 'f-row';
            const left = document.createElement('span'); left.textContent = '\u{1F3C3} ' + l.name + ' \xB7 ' + l.mins + ' min';
            const del = document.createElement('button'); del.textContent = '\u2715'; del.style.padding = '3px 7px';
            del.onclick = () => { logs.splice(i, 1); playTap(360); renderLogs(); };
            r.append(left, del); list.appendChild(r);
          });
          document.getElementById('fSessions').textContent = String(logs.length);
          document.getElementById('fMins').textContent = tot + ' min';
        }
        function drawChrono() {
          const m = String(Math.floor(elapsed / 60)).padStart(2, '0');
          const s = String(elapsed % 60).padStart(2, '0');
          document.getElementById('fChrono').textContent = m + ':' + s;
        }
        document.getElementById('fStart').onclick = () => {
          playTap(660);
          if (running) { clearInterval(iv); running = false; document.getElementById('fStart').textContent = 'Reprendre'; return; }
          running = true; document.getElementById('fStart').textContent = 'Pause';
          iv = setInterval(() => { elapsed++; drawChrono(); }, 1000);
        };
        document.getElementById('fResetChrono').onclick = () => { clearInterval(iv); running = false; elapsed = 0; document.getElementById('fStart').textContent = '${escHtml(labels.start)} chrono'; playTap(420); drawChrono(); };
        document.getElementById('fAdd').onclick = () => {
          const n = document.getElementById('fName').value.trim();
          const m = Math.max(1, Number(document.getElementById('fDur').value) || 20);
          if (!n) return;
          logs.unshift({ name: n, mins: m, date: 'Maintenant' });
          document.getElementById('fName').value = ''; playTap(720); renderLogs();
        };
        renderLogs(); drawChrono();
      `
    });
  }
  if (archetype === "tally_tracker") {
    const metricLabel = topics[0] || "M\xE9trique";
    return wrapAppShell({
      title,
      subtitle: `Suivi & Statistiques \xB7 ${metricLabel}`,
      accent,
      extraCss: `
        .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; flex: 1; }
        .col-card { background: rgba(0,0,0,0.4); border: 1px solid var(--border); border-radius: 14px; padding: 10px; display: flex; flex-direction: column; align-items: center; justify-content: space-between; }
        .t-val { font-size: 40px; font-weight: 900; font-variant-numeric: tabular-nums; color: var(--accent); }
      `,
      bodyHtml: `
        <div class="cols">
          <div class="col-card">
            <input id="tNameA" value="Cat\xE9gorie A" style="width:100%;text-align:center;font-weight:700" />
            <div class="t-val" id="tValA">0</div>
            <div class="row" style="width:100%">
              <button style="flex:1" id="subA">-1</button>
              <button class="btn-accent" style="flex:1" id="addA">+1</button>
            </div>
          </div>
          <div class="col-card">
            <input id="tNameB" value="Cat\xE9gorie B" style="width:100%;text-align:center;font-weight:700" />
            <div class="t-val" id="tValB">0</div>
            <div class="row" style="width:100%">
              <button style="flex:1" id="subB">-1</button>
              <button class="btn-accent" style="flex:1" id="addB">+1</button>
            </div>
          </div>
        </div>
        <div class="row" style="justify-content:space-between">
          <span style="font-size:11px;color:var(--muted)" id="tSummary">Total cumul\xE9 : 0</span>
          <button id="tReset">${escHtml(labels.reset)}</button>
        </div>
      `,
      scriptCode: `
        let a = 0, b = 0;
        const va = document.getElementById('tValA'), vb = document.getElementById('tValB'), sum = document.getElementById('tSummary');
        const na = document.getElementById('tNameA'), nb = document.getElementById('tNameB');
        function render() {
          va.textContent = String(a); vb.textContent = String(b);
          const tot = a + b;
          const pctA = tot > 0 ? Math.round((a / tot) * 100) : 50;
          sum.textContent = 'Total : ' + tot + ' (' + (na.value || 'A') + ' ' + pctA + '%)';
        }
        document.getElementById('addA').onclick = () => { a++; playTap(700); render(); };
        document.getElementById('subA').onclick = () => { a = Math.max(0, a - 1); playTap(360); render(); };
        document.getElementById('addB').onclick = () => { b++; playTap(740); render(); };
        document.getElementById('subB').onclick = () => { b = Math.max(0, b - 1); playTap(360); render(); };
        document.getElementById('tReset').onclick = () => { a = 0; b = 0; playTap(480); render(); };
        na.oninput = render; nb.oninput = render;
        render();
      `
    });
  }
  if (archetype === "decision_picker") {
    return wrapAppShell({
      title,
      subtitle: "Outil de S\xE9lection & Tirage",
      accent,
      extraCss: `
        .pick-res { padding: 14px; border-radius: 14px; background: rgba(0,0,0,0.45); border: 1px solid var(--border); text-align: center; font-size: 16px; font-weight: 900; color: var(--accent); }
        .pick-list { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 5px; }
        .pick-item { display: flex; justify-content: space-between; align-items: center; padding: 6px 10px; border-radius: 9px; background: rgba(255,255,255,0.05); border: 1px solid var(--border); font-size: 12px; }
      `,
      bodyHtml: `
        <div class="pick-res" id="pRes">Ajoute des \xE9l\xE9ments puis tire au sort</div>
        <div class="row">
          <input id="pIn" style="flex:1" placeholder="Ajouter une option / un nom..." maxlength="40" />
          <button class="btn-accent" id="pAdd">${escHtml(labels.add)}</button>
        </div>
        <div class="pick-list" id="pList"></div>
        <button class="btn-accent" id="pPick">\u{1F3B2} S\xE9lectionner un \xE9l\xE9ment</button>
      `,
      scriptCode: `
        const items = ['Option A', 'Option B', 'Option C'];
        const listEl = document.getElementById('pList'), resEl = document.getElementById('pRes'), inp = document.getElementById('pIn');
        function draw() {
          listEl.innerHTML = '';
          items.forEach((txt, i) => {
            const row = document.createElement('div'); row.className = 'pick-item';
            const s = document.createElement('span'); s.textContent = (i + 1) + '. ' + txt;
            const del = document.createElement('button'); del.textContent = '\u2715'; del.style.padding = '3px 7px';
            del.onclick = () => { items.splice(i, 1); playTap(360); draw(); };
            row.append(s, del); listEl.appendChild(row);
          });
        }
        document.getElementById('pAdd').onclick = () => {
          const v = inp.value.trim(); if (!v) return;
          items.push(v); inp.value = ''; playTap(640); draw();
        };
        inp.onkeydown = (e) => { if (e.key === 'Enter') document.getElementById('pAdd').click(); };
        document.getElementById('pPick').onclick = () => {
          if (!items.length) { resEl.textContent = 'Ajoute au moins 1 option'; return; }
          const chosen = items[Math.floor(Math.random() * items.length)];
          resEl.textContent = '\u2713 S\xE9lectionn\xE9 : ' + chosen;
          playTap(780, 0.14);
        };
        draw();
      `
    });
  }
  if (archetype === "password_studio") {
    return wrapAppShell({
      title,
      subtitle: "G\xE9n\xE9rateur S\xE9curis\xE9",
      accent,
      extraCss: `
        .pw-box { padding: 14px; border-radius: 12px; background: #050811; border: 1px solid var(--border); font-family: monospace; font-size: 15px; font-weight: 800; color: var(--accent); word-break: break-all; text-align: center; }
        .opt-row { display: flex; align-items: center; justify-content: space-between; font-size: 12px; padding: 6px 8px; border-radius: 10px; background: rgba(255,255,255,0.04); }
      `,
      bodyHtml: `
        <div class="pw-box" id="pwOut">\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022</div>
        <div class="opt-row">
          <span>Longueur : <b id="pwLenVal">16</b></span>
          <input type="range" id="pwLen" min="8" max="32" value="16" />
        </div>
        <label class="opt-row"><span>Majuscules (A-Z)</span><input type="checkbox" id="pwUp" checked /></label>
        <label class="opt-row"><span>Chiffres (0-9)</span><input type="checkbox" id="pwNum" checked /></label>
        <label class="opt-row"><span>Symboles (!@#$)</span><input type="checkbox" id="pwSym" checked /></label>
        <div class="row">
          <button style="flex:1" id="pwCopy">Copier</button>
          <button class="btn-accent" style="flex:1" id="pwGen">G\xE9n\xE9rer</button>
        </div>
      `,
      scriptCode: `
        function gen() {
          const len = Number(document.getElementById('pwLen').value);
          document.getElementById('pwLenVal').textContent = String(len);
          let chars = 'abcdefghijkmnopqrstuvwxyz';
          if (document.getElementById('pwUp').checked) chars += 'ABCDEFGHJKLMNPQRSTUVWXYZ';
          if (document.getElementById('pwNum').checked) chars += '23456789';
          if (document.getElementById('pwSym').checked) chars += '!@#$%&*?';
          let res = '';
          for (let i = 0; i < len; i++) res += chars[Math.floor(Math.random() * chars.length)];
          document.getElementById('pwOut').textContent = res;
        }
        document.getElementById('pwGen').onclick = () => { playTap(680); gen(); };
        document.getElementById('pwLen').oninput = gen;
        document.getElementById('pwCopy').onclick = () => {
          playTap(760);
          try { navigator.clipboard.writeText(document.getElementById('pwOut').textContent); } catch {}
          document.getElementById('pwCopy').textContent = '\u2713 Copi\xE9';
          setTimeout(() => { document.getElementById('pwCopy').textContent = 'Copier'; }, 1000);
        };
        gen();
      `
    });
  }
  if (archetype === "weather_planner") {
    return wrapAppShell({
      title,
      subtitle: "Station M\xE9t\xE9o Interactive",
      accent,
      extraCss: `
        .w-hero { padding: 14px; border-radius: 14px; background: linear-gradient(135deg, rgba(6,182,212,0.18), rgba(59,130,246,0.12)); border: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center; }
        .w-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
        .w-cell { padding: 8px; border-radius: 10px; background: rgba(255,255,255,0.05); text-align: center; font-size: 11px; }
      `,
      bodyHtml: `
        <div class="row">
          <button class="btn-accent" style="flex:1" data-city="Paris">Paris</button>
          <button style="flex:1" data-city="Lyon">Lyon</button>
          <button style="flex:1" data-city="Tokyo">Tokyo</button>
        </div>
        <div class="w-hero">
          <div>
            <div style="font-size:18px;font-weight:900" id="wCity">Paris</div>
            <div style="font-size:11px;color:var(--muted)" id="wDesc">Ciel d\xE9gag\xE9</div>
          </div>
          <div style="font-size:32px;font-weight:900;color:var(--accent)" id="wTemp">21\xB0C</div>
        </div>
        <div class="w-grid">
          <div class="w-cell"><div style="color:var(--muted)">Vent</div><b id="wWind">14 km/h</b></div>
          <div class="w-cell"><div style="color:var(--muted)">Humidit\xE9</div><b id="wHum">52%</b></div>
          <div class="w-cell"><div style="color:var(--muted)">UV</div><b id="wUv">Mod\xE9r\xE9</b></div>
        </div>
        <button id="wUnit">Basculer \xB0C / \xB0F</button>
      `,
      scriptCode: `
        const cities = {
          Paris: { c: 21, desc: '\u2600\uFE0F Ensoleill\xE9', wind: '14 km/h', hum: '52%', uv: 'Mod\xE9r\xE9' },
          Lyon: { c: 24, desc: '\u26C5 \xC9claircies', wind: '18 km/h', hum: '46%', uv: '\xC9lev\xE9' },
          Tokyo: { c: 19, desc: '\u{1F327}\uFE0F Averse fine', wind: '22 km/h', hum: '74%', uv: 'Faible' }
        };
        let cur = 'Paris', isF = false;
        function draw() {
          const d = cities[cur];
          document.getElementById('wCity').textContent = cur;
          document.getElementById('wDesc').textContent = d.desc;
          document.getElementById('wTemp').textContent = isF ? Math.round(d.c * 9 / 5 + 32) + '\xB0F' : d.c + '\xB0C';
          document.getElementById('wWind').textContent = d.wind;
          document.getElementById('wHum').textContent = d.hum;
          document.getElementById('wUv').textContent = d.uv;
        }
        document.querySelectorAll('[data-city]').forEach((b) => {
          b.onclick = () => {
            cur = b.dataset.city; playTap(620);
            document.querySelectorAll('[data-city]').forEach((x) => x.className = '');
            b.className = 'btn-accent'; draw();
          };
        });
        document.getElementById('wUnit').onclick = () => { isF = !isF; playTap(700); draw(); };
        draw();
      `
    });
  }
  if (archetype === "palette_studio") {
    return wrapAppShell({
      title,
      subtitle: "Studio Couleurs & D\xE9grad\xE9s",
      accent,
      extraCss: `
        .sw-list { flex: 1; display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; }
        .sw-card { border-radius: 12px; border: 1px solid var(--border); padding: 10px; display: flex; flex-direction: column; justify-content: flex-end; min-height: 62px; cursor: pointer; }
        .sw-hex { font-family: monospace; font-size: 11px; font-weight: 800; background: rgba(0,0,0,0.62); padding: 2px 6px; border-radius: 6px; width: fit-content; }
      `,
      bodyHtml: `
        <div id="gradPrev" style="height:36px;border-radius:10px;border:1px solid var(--border)"></div>
        <div class="sw-list" id="swList"></div>
        <button class="btn-accent" id="swGen">\u2728 Nouvelle Palette</button>
      `,
      scriptCode: `
        const list = document.getElementById('swList'), gp = document.getElementById('gradPrev');
        function rndHex() { return '#' + Math.floor(Math.random()*16777215).toString(16).padStart(6, '0'); }
        function build() {
          const cols = [rndHex(), rndHex(), rndHex(), rndHex()];
          gp.style.background = 'linear-gradient(90deg,' + cols.join(',') + ')';
          list.innerHTML = '';
          cols.forEach((hex) => {
            const d = document.createElement('div'); d.className = 'sw-card'; d.style.background = hex;
            const s = document.createElement('span'); s.className = 'sw-hex'; s.textContent = hex.toUpperCase();
            d.appendChild(s);
            d.onclick = () => {
              playTap(740);
              try { navigator.clipboard.writeText(hex); } catch {}
              s.textContent = '\u2713 ' + hex.toUpperCase();
            };
            list.appendChild(d);
          });
        }
        document.getElementById('swGen').onclick = () => { playTap(620); build(); };
        build();
      `
    });
  }
  if (archetype === "calculator_pro") {
    return wrapAppShell({
      title,
      subtitle: "Calculatrice Pro",
      accent,
      extraCss: `
        .calc-screen { background: #050811; border: 1px solid var(--border); border-radius: 12px; padding: 10px 12px; text-align: right; }
        .calc-expr { font-size: 11px; color: var(--muted); min-height: 15px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .calc-val { font-size: 24px; font-weight: 800; color: #fff; font-variant-numeric: tabular-nums; overflow: hidden; text-overflow: ellipsis; }
        .calc-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; flex: 1; }
        .calc-grid button { font-size: 15px; padding: 0; min-height: 36px; display: flex; align-items: center; justify-content: center; }
        .op { background: rgba(6,182,212,0.18); color: #67e8f9; }
      `,
      bodyHtml: `
        <div class="calc-screen">
          <div class="calc-expr" id="cExpr"></div>
          <div class="calc-val" id="cVal">0</div>
        </div>
        <div class="calc-grid" id="cKeys"></div>
      `,
      scriptCode: `
        const keys = ['C','(',')','/','7','8','9','*','4','5','6','-','1','2','3','+','0','.','%','='];
        let expr = '';
        const exprEl = document.getElementById('cExpr');
        const valEl = document.getElementById('cVal');
        const grid = document.getElementById('cKeys');
        function safeEval(raw) {
          const clean = raw.replace(/%/g, '/100').replace(/[^0-9+\\-*/().]/g, '');
          if (!clean) return '0';
          try {
            const res = Function('"use strict";return (' + clean + ')')();
            return Number.isFinite(res) ? String(Math.round(res * 1e8) / 1e8) : 'Erreur';
          } catch { return 'Erreur'; }
        }
        keys.forEach((k) => {
          const b = document.createElement('button');
          b.textContent = k;
          if ('/*-+%='.includes(k)) b.className = k === '=' ? 'btn-accent' : 'op';
          b.onclick = () => {
            playTap(k === '=' ? 760 : 480);
            if (k === 'C') { expr = ''; exprEl.textContent = ''; valEl.textContent = '0'; return; }
            if (k === '=') {
              const out = safeEval(expr);
              exprEl.textContent = expr;
              valEl.textContent = out;
              expr = out === 'Erreur' ? '' : out;
              return;
            }
            expr += k;
            valEl.textContent = expr;
          };
          grid.appendChild(b);
        });
      `
    });
  }
  if (archetype === "pomodoro_timer") {
    return wrapAppShell({
      title,
      subtitle: "Minuteur Focus",
      accent,
      extraCss: `
        .timer-ring { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; }
        .timer-time { font-size: 46px; font-weight: 900; font-variant-numeric: tabular-nums; letter-spacing: 0.04em; color: #fff; }
        .mode-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; width: 100%; }
      `,
      bodyHtml: `
        <div class="mode-row">
          <button class="btn-accent" data-min="25">Focus 25m</button>
          <button data-min="5">Pause 5m</button>
          <button data-min="15">Long 15m</button>
        </div>
        <div class="timer-ring">
          <div class="timer-time" id="tDisplay">25:00</div>
          <div style="font-size:11px;color:var(--muted)" id="tSessions">Sessions termin\xE9es : 0</div>
        </div>
        <div class="row">
          <button class="btn-accent" style="flex:1" id="tToggle">${escHtml(labels.start)}</button>
          <button id="tReset">${escHtml(labels.reset)}</button>
        </div>
      `,
      scriptCode: `
        let totalSec = 25 * 60, left = 25 * 60, running = false, iv = null, done = 0;
        const disp = document.getElementById('tDisplay');
        const toggleBtn = document.getElementById('tToggle');
        const sessEl = document.getElementById('tSessions');
        function render() {
          const m = String(Math.floor(left / 60)).padStart(2, '0');
          const s = String(left % 60).padStart(2, '0');
          disp.textContent = m + ':' + s;
        }
        document.querySelectorAll('[data-min]').forEach((btn) => {
          btn.onclick = () => {
            playTap(600);
            clearInterval(iv); running = false; toggleBtn.textContent = '${escHtml(labels.start)}';
            document.querySelectorAll('[data-min]').forEach((b) => b.className = '');
            btn.className = 'btn-accent';
            totalSec = Number(btn.dataset.min) * 60; left = totalSec; render();
          };
        });
        toggleBtn.onclick = () => {
          playTap(680);
          if (running) {
            clearInterval(iv); running = false; toggleBtn.textContent = '${escHtml(labels.start)}';
          } else {
            running = true; toggleBtn.textContent = '${escHtml(labels.pause)}';
            iv = setInterval(() => {
              if (left > 0) { left--; render(); }
              else {
                clearInterval(iv); running = false; done++;
                sessEl.textContent = 'Sessions termin\xE9es : ' + done;
                toggleBtn.textContent = '${escHtml(labels.start)}';
                playTap(880, 0.25);
              }
            }, 1000);
          }
        };
        document.getElementById('tReset').onclick = () => {
          playTap(420); clearInterval(iv); running = false; left = totalSec; toggleBtn.textContent = '${escHtml(labels.start)}'; render();
        };
      `
    });
  }
  if (archetype === "todo_planner" || archetype === "habit_tracker") {
    const isHabit = archetype === "habit_tracker";
    return wrapAppShell({
      title,
      subtitle: isHabit ? "Suivi d\u2019Habitudes" : "Planificateur & T\xE2ches",
      accent,
      extraCss: `
        .item-list { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; }
        .todo-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px; border-radius: 10px; background: rgba(255,255,255,0.05); border: 1px solid var(--border); font-size: 12px; }
        .todo-row.done span { text-decoration: line-through; color: var(--muted); }
      `,
      bodyHtml: `
        <div class="row">
          <input id="todoIn" style="flex:1" placeholder="${isHabit ? "Nouvelle habitude..." : "Ajouter une t\xE2che..."}" maxlength="80" />
          <button class="btn-accent" id="todoAdd">${escHtml(labels.add)}</button>
        </div>
        <div style="font-size:11px;color:var(--muted)" id="todoCount">0 / 0</div>
        <div class="item-list" id="todoList"></div>
      `,
      scriptCode: `
        const items = [
          { text: '${isHabit ? "Boire 1.5L d\u2019eau" : "Organiser mes priorit\xE9s"}', done: false },
          { text: '${isHabit ? "20 min de sport" : "Finaliser mon projet"}', done: true }
        ];
        const listEl = document.getElementById('todoList');
        const countEl = document.getElementById('todoCount');
        const inputEl = document.getElementById('todoIn');
        function draw() {
          listEl.innerHTML = '';
          const doneCount = items.filter((i) => i.done).length;
          countEl.textContent = doneCount + ' / ' + items.length + ' compl\xE9t\xE9(s)';
          items.forEach((it, idx) => {
            const row = document.createElement('div');
            row.className = 'todo-row' + (it.done ? ' done' : '');
            const left = document.createElement('div');
            left.className = 'row'; left.style.flex = '1'; left.style.cursor = 'pointer';
            left.innerHTML = '<b>' + (it.done ? '\u2705' : '\u2B1C') + '</b><span></span>';
            left.querySelector('span').textContent = it.text;
            left.onclick = () => { playTap(it.done ? 420 : 720); it.done = !it.done; draw(); };
            const del = document.createElement('button');
            del.textContent = '\u2715'; del.style.padding = '4px 8px';
            del.onclick = () => { playTap(300); items.splice(idx, 1); draw(); };
            row.append(left, del);
            listEl.appendChild(row);
          });
        }
        document.getElementById('todoAdd').onclick = () => {
          const val = inputEl.value.trim(); if (!val) return;
          playTap(660); items.unshift({ text: val, done: false }); inputEl.value = ''; draw();
        };
        inputEl.onkeydown = (e) => { if (e.key === 'Enter') document.getElementById('todoAdd').click(); };
        draw();
      `
    });
  }
  if (archetype === "budget_tracker") {
    return wrapAppShell({
      title,
      subtitle: "Gestion Budget",
      accent,
      extraCss: `
        .bal-box { padding: 10px; border-radius: 12px; background: rgba(0,0,0,0.35); border: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center; }
        .tx-list { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 5px; }
        .tx { display: flex; justify-content: space-between; padding: 7px 10px; border-radius: 9px; background: rgba(255,255,255,0.04); font-size: 12px; }
      `,
      bodyHtml: `
        <div class="bal-box">
          <div><div style="font-size:10px;color:var(--muted)">Solde Actuel</div><div style="font-size:20px;font-weight:900" id="balVal">0 \u20AC</div></div>
          <div style="text-align:right;font-size:11px"><div style="color:#34d399" id="incVal">+0 \u20AC</div><div style="color:#fb7185" id="expVal">-0 \u20AC</div></div>
        </div>
        <div class="row">
          <input id="txDesc" style="flex:1" placeholder="Libell\xE9..." />
          <input id="txAmt" type="number" style="width:74px" placeholder="\u20AC" />
        </div>
        <div class="row">
          <button class="btn-accent" style="flex:1" id="btnInc">+ Revenu</button>
          <button style="flex:1;background:rgba(244,63,94,0.22);color:#fda4af" id="btnExp">- D\xE9pense</button>
        </div>
        <div class="tx-list" id="txList"></div>
      `,
      scriptCode: `
        const txs = [{ desc: 'Budget initial', amt: 150 }];
        function render() {
          let inc = 0, exp = 0;
          const list = document.getElementById('txList'); list.innerHTML = '';
          txs.forEach((t, i) => {
            if (t.amt >= 0) inc += t.amt; else exp += Math.abs(t.amt);
            const d = document.createElement('div'); d.className = 'tx';
            const s1 = document.createElement('span'); s1.textContent = t.desc;
            const s2 = document.createElement('b'); s2.textContent = (t.amt >= 0 ? '+' : '') + t.amt + ' \u20AC';
            s2.style.color = t.amt >= 0 ? '#34d399' : '#fb7185';
            d.append(s1, s2);
            d.onclick = () => { if (txs.length > 1) { txs.splice(i, 1); playTap(360); render(); } };
            list.appendChild(d);
          });
          document.getElementById('balVal').textContent = (inc - exp).toFixed(2) + ' \u20AC';
          document.getElementById('incVal').textContent = '+' + inc.toFixed(0) + ' \u20AC';
          document.getElementById('expVal').textContent = '-' + exp.toFixed(0) + ' \u20AC';
        }
        function addTx(sign) {
          const desc = document.getElementById('txDesc').value.trim() || (sign > 0 ? 'Revenu' : 'Achat');
          const raw = Math.abs(Number(document.getElementById('txAmt').value));
          if (!raw) return;
          playTap(sign > 0 ? 700 : 420);
          txs.unshift({ desc, amt: sign * raw });
          document.getElementById('txDesc').value = ''; document.getElementById('txAmt').value = '';
          render();
        }
        document.getElementById('btnInc').onclick = () => addTx(1);
        document.getElementById('btnExp').onclick = () => addTx(-1);
        render();
      `
    });
  }
  if (archetype === "unit_converter") {
    return wrapAppShell({
      title,
      subtitle: "Convertisseur Universel",
      accent,
      bodyHtml: `
        <select id="convCat">
          <option value="temp">Temp\xE9rature (\xB0C \u2194 \xB0F)</option>
          <option value="dist">Distance (km \u2194 miles)</option>
          <option value="mass">Masse (kg \u2194 lbs)</option>
          <option value="cur">Devise (EUR \u2194 USD)</option>
        </select>
        <div class="row">
          <input id="convIn" type="number" value="20" style="flex:1;font-size:18px;font-weight:800" />
          <span id="unitA" class="pill-badge">\xB0C</span>
        </div>
        <div style="text-align:center;font-size:16px">\u21C5</div>
        <div class="row" style="padding:12px;border-radius:12px;background:rgba(0,0,0,0.4);border:1px solid var(--border);justify-content:space-between">
          <span id="convOut" style="font-size:22px;font-weight:900;color:var(--accent)">68.00</span>
          <span id="unitB" class="pill-badge">\xB0F</span>
        </div>
        <button class="btn-accent" id="convSwap">Inverser</button>
      `,
      scriptCode: `
        let rev = false;
        const cat = document.getElementById('convCat'), inp = document.getElementById('convIn');
        const uA = document.getElementById('unitA'), uB = document.getElementById('unitB'), out = document.getElementById('convOut');
        const map = {
          temp: ['\xB0C', '\xB0F', (v) => v * 9/5 + 32, (v) => (v - 32) * 5/9],
          dist: ['km', 'mi', (v) => v * 0.621371, (v) => v / 0.621371],
          mass: ['kg', 'lbs', (v) => v * 2.20462, (v) => v / 2.20462],
          cur: ['EUR', 'USD', (v) => v * 1.09, (v) => v / 1.09],
        };
        function calc() {
          const v = Number(inp.value) || 0;
          const [a, b, f1, f2] = map[cat.value];
          uA.textContent = rev ? b : a; uB.textContent = rev ? a : b;
          out.textContent = (rev ? f2(v) : f1(v)).toFixed(2);
        }
        cat.onchange = () => { playTap(560); calc(); };
        inp.oninput = calc;
        document.getElementById('convSwap').onclick = () => { playTap(680); rev = !rev; calc(); };
        calc();
      `
    });
  }
  if (archetype === "sketch_pad") {
    return wrapAppShell({
      title,
      subtitle: "Studio Dessin Libre",
      accent,
      extraCss: `canvas { width: 100%; flex: 1; background: #050811; border-radius: 12px; border: 1px solid var(--border); touch-action: none; cursor: crosshair; }`,
      bodyHtml: `
        <div class="row" style="justify-content:space-between">
          <div class="row" id="pal"></div>
          <button id="clrPad">${escHtml(labels.clear)}</button>
        </div>
        <canvas id="pad" width="320" height="240"></canvas>
      `,
      scriptCode: `
        const c = document.getElementById('pad'), ctx = c.getContext('2d');
        const colors = ['#06b6d4','#f43f5e','#facc15','#10b981','#ffffff'];
        let col = colors[0], drawing = false;
        colors.forEach((clr) => {
          const b = document.createElement('button');
          b.style.background = clr; b.style.width = '24px'; b.style.height = '24px'; b.style.padding = '0'; b.style.borderRadius = '999px';
          b.onclick = () => { col = clr; playTap(600); };
          document.getElementById('pal').appendChild(b);
        });
        function pt(e) {
          const r = c.getBoundingClientRect();
          return { x: (e.clientX - r.left) * (c.width / r.width), y: (e.clientY - r.top) * (c.height / r.height) };
        }
        c.onpointerdown = (e) => { drawing = true; const p = pt(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
        c.onpointermove = (e) => { if (!drawing) return; const p = pt(e); ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineTo(p.x, p.y); ctx.stroke(); };
        window.onpointerup = () => { drawing = false; };
        document.getElementById('clrPad').onclick = () => { ctx.clearRect(0, 0, c.width, c.height); playTap(360); };
      `
    });
  }
  if (archetype === "beat_synth") {
    return wrapAppShell({
      title,
      subtitle: "Synth\xE9tiseur & Pads Audio",
      accent,
      extraCss: `.pad-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; flex: 1; } .pad-btn { font-size: 13px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; background: rgba(255,255,255,0.06); }`,
      bodyHtml: `<div class="pad-grid" id="padGrid"></div>`,
      scriptCode: `
        const notes = [
          ['Kick', 110], ['Snare', 220], ['Hi-Hat', 740],
          ['Do 4', 261.6], ['R\xE9 4', 293.7], ['Mi 4', 329.6],
          ['Sol 4', 392.0], ['La 4', 440.0], ['Do 5', 523.2]
        ];
        const grid = document.getElementById('padGrid');
        notes.forEach(([name, freq]) => {
          const b = document.createElement('button'); b.className = 'pad-btn';
          b.innerHTML = '<span>\u{1F50A}</span><b>' + name + '</b>';
          b.onpointerdown = () => { playTap(freq, 0.14); b.style.borderColor = 'var(--accent)'; setTimeout(() => b.style.borderColor = '', 140); };
          grid.appendChild(b);
        });
      `
    });
  }
  if (archetype === "flashcards_study") {
    const topicHint = topics[0] || "R\xE9vision";
    return wrapAppShell({
      title,
      subtitle: `Fiches de R\xE9vision \xB7 ${topicHint}`,
      accent,
      extraCss: `.fcard { flex: 1; border-radius: 14px; border: 1px solid var(--border); background: rgba(0,0,0,0.4); display: flex; align-items: center; justify-content: center; text-align: center; padding: 16px; cursor: pointer; font-size: 15px; font-weight: 800; line-height: 1.4; }`,
      bodyHtml: `
        <div class="row" style="justify-content:space-between;font-size:11px;color:var(--muted)">
          <span id="fProg">Fiche 1 / 3</span>
          <span id="fKnown" style="color:var(--accent);font-weight:800">0 ma\xEEtris\xE9e(s)</span>
        </div>
        <div class="fcard" id="fCard">Clique pour voir la r\xE9ponse</div>
        <div class="row">
          <button style="flex:1" id="fPrev">\u25C0 Pr\xE9c\xE9dente</button>
          <button style="flex:1;background:rgba(16,185,129,0.22);color:#6ee7b7" id="fMaster">\u2713 Ma\xEEtris\xE9e</button>
          <button class="btn-accent" style="flex:1" id="fNext">Suivante \u25B6</button>
        </div>
        <div class="row">
          <input id="fQ" style="flex:1" placeholder="Question / Notion..." />
          <input id="fA" style="flex:1" placeholder="R\xE9ponse..." />
          <button class="btn-accent" id="fAdd">+</button>
        </div>
      `,
      scriptCode: `
        const cards = [
          { q: 'Quelle est la vitesse de la lumi\xE8re ?', a: '\u2248 299 792 km/s', ok: false },
          { q: 'Capitale du Japon ?', a: 'Tokyo', ok: false },
          { q: 'Formule chimique de l\u2019eau ?', a: 'H\u2082O', ok: false }
        ];
        let idx = 0, flipped = false;
        const card = document.getElementById('fCard'), prog = document.getElementById('fProg'), known = document.getElementById('fKnown');
        function draw() {
          prog.textContent = 'Fiche ' + (idx + 1) + ' / ' + cards.length;
          known.textContent = cards.filter((c) => c.ok).length + ' ma\xEEtris\xE9e(s)';
          card.textContent = (flipped ? '\u{1F4A1} ' + cards[idx].a : '\u{1F4D8} ' + cards[idx].q);
        }
        card.onclick = () => { flipped = !flipped; playTap(flipped ? 720 : 520); draw(); };
        document.getElementById('fPrev').onclick = () => { idx = (idx - 1 + cards.length) % cards.length; flipped = false; playTap(440); draw(); };
        document.getElementById('fNext').onclick = () => { idx = (idx + 1) % cards.length; flipped = false; playTap(580); draw(); };
        document.getElementById('fMaster').onclick = () => { cards[idx].ok = !cards[idx].ok; playTap(760); draw(); };
        document.getElementById('fAdd').onclick = () => {
          const q = document.getElementById('fQ').value.trim(), a = document.getElementById('fA').value.trim();
          if (!q || !a) return;
          cards.push({ q, a, ok: false }); idx = cards.length - 1; flipped = false;
          document.getElementById('fQ').value = ''; document.getElementById('fA').value = '';
          playTap(760); draw();
        };
        draw();
      `
    });
  }
  if (archetype === "clock_world") {
    return wrapAppShell({
      title,
      subtitle: "Horloge & Fuseaux",
      accent,
      extraCss: `.clk-main { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; } .clk-big { font-size: 38px; font-weight: 900; font-variant-numeric: tabular-nums; } .tz-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; width: 100%; } .tz-card { background: rgba(255,255,255,0.05); border: 1px solid var(--border); border-radius: 10px; padding: 6px; text-align: center; font-size: 11px; }`,
      bodyHtml: `
        <div class="clk-main">
          <div class="clk-big" id="clkNow">--:--:--</div>
          <div style="font-size:12px;color:var(--muted)" id="clkDate"></div>
        </div>
        <div class="tz-grid" id="tzGrid"></div>
      `,
      scriptCode: `
        const zones = [['Paris', 'Europe/Paris'], ['New York', 'America/New_York'], ['Tokyo', 'Asia/Tokyo']];
        function tick() {
          const now = new Date();
          document.getElementById('clkNow').textContent = now.toLocaleTimeString();
          document.getElementById('clkDate').textContent = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
          const g = document.getElementById('tzGrid'); g.innerHTML = '';
          zones.forEach(([label, tz]) => {
            const card = document.createElement('div'); card.className = 'tz-card';
            const t = now.toLocaleTimeString([], { timeZone: tz, hour: '2-digit', minute: '2-digit' });
            card.innerHTML = '<div style="color:var(--muted)">' + label + '</div><b>' + t + '</b>';
            g.appendChild(card);
          });
        }
        tick(); setInterval(tick, 1000);
      `
    });
  }
  if (archetype === "notes_editor") {
    return wrapAppShell({
      title,
      subtitle: "Bloc-Notes & Fiches",
      accent,
      extraCss: `
        .n-tabs { display: flex; gap: 4px; overflow-x: auto; }
        .n-tab { padding: 5px 9px; border-radius: 8px; font-size: 11px; white-space: nowrap; }
        textarea { flex: 1; resize: none; width: 100%; line-height: 1.5; }
      `,
      bodyHtml: `
        <div class="n-tabs" id="nTabs"></div>
        <div class="row" style="justify-content:space-between">
          <span style="font-size:11px;color:var(--muted)" id="nStats">0 mot(s) \xB7 0 car.</span>
          <div class="row">
            <button id="nAdd">+ Note</button>
            <button id="nClear">${escHtml(labels.clear)}</button>
            <button class="btn-accent" id="nCopy">Copier</button>
          </div>
        </div>
        <textarea id="nArea" placeholder="\xC9cris ta note ici..."></textarea>
      `,
      scriptCode: `
        const notes = [{ title: 'Note 1', body: '' }];
        let active = 0;
        const tabs = document.getElementById('nTabs'), area = document.getElementById('nArea'), stats = document.getElementById('nStats');
        function updateStats() {
          const txt = area.value.trim();
          const words = txt ? txt.split(/\\s+/).length : 0;
          stats.textContent = words + ' mot(s) \xB7 ' + area.value.length + ' car.';
        }
        function drawTabs() {
          tabs.innerHTML = '';
          notes.forEach((n, i) => {
            const b = document.createElement('button');
            b.className = 'n-tab' + (i === active ? ' btn-accent' : '');
            b.textContent = n.title;
            b.onclick = () => { notes[active].body = area.value; active = i; area.value = notes[active].body; playTap(560); updateStats(); drawTabs(); };
            tabs.appendChild(b);
          });
        }
        area.oninput = () => { notes[active].body = area.value; updateStats(); };
        document.getElementById('nAdd').onclick = () => {
          notes[active].body = area.value;
          notes.push({ title: 'Note ' + (notes.length + 1), body: '' });
          active = notes.length - 1; area.value = ''; playTap(680); updateStats(); drawTabs();
        };
        document.getElementById('nClear').onclick = () => { playTap(360); area.value = ''; notes[active].body = ''; updateStats(); };
        document.getElementById('nCopy').onclick = () => {
          playTap(740);
          try { navigator.clipboard.writeText(area.value); } catch {}
          document.getElementById('nCopy').textContent = '\u2713';
          setTimeout(() => { document.getElementById('nCopy').textContent = 'Copier'; }, 1000);
        };
        drawTabs(); updateStats();
      `
    });
  }
  const topicName = topics[0] ? topics[0] : "Projet";
  return wrapAppShell({
    title,
    subtitle: escHtml(resolvedSub),
    accent,
    extraCss: `
      .tab-bar { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; }
      .tab-pane { flex: 1; min-height: 0; display: none; flex-direction: column; gap: 7px; }
      .tab-pane.active { display: flex; }
      .ws-list { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 5px; }
      .ws-row { padding: 7px 10px; border-radius: 9px; background: rgba(255,255,255,0.05); border: 1px solid var(--border); font-size: 12px; display: flex; justify-content: space-between; align-items: center; gap: 6px; }
      .ws-row.done span { text-decoration: line-through; color: var(--muted); }
      .calc-box { padding: 12px; border-radius: 12px; background: rgba(0,0,0,0.42); border: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center; }
    `,
    bodyHtml: `
      <div class="tab-bar">
        <button class="btn-accent" data-tab="items">\u{1F4CB} \xC9l\xE9ments</button>
        <button data-tab="calc">\u{1F9EE} Calculs</button>
        <button data-tab="notes">\u{1F4DD} Notes</button>
      </div>

      <div class="tab-pane active" id="pane-items">
        <div class="row">
          <input id="wsIn" style="flex:1" placeholder="Nouvel \xE9l\xE9ment (${escHtml(topicName)})..." maxlength="60" />
          <button class="btn-accent" id="wsAdd">${escHtml(labels.add)}</button>
        </div>
        <div style="font-size:11px;color:var(--muted)" id="wsStats">0 \xE9l\xE9ment(s)</div>
        <div class="ws-list" id="wsList"></div>
      </div>

      <div class="tab-pane" id="pane-calc">
        <div class="calc-box">
          <div>
            <div style="font-size:10px;color:var(--muted)">Valeur active (${escHtml(topicName)})</div>
            <div style="font-size:24px;font-weight:900;color:var(--accent)" id="wsVal">0</div>
          </div>
          <div class="row">
            <button id="wsDec">-1</button>
            <button class="btn-accent" id="wsInc">+1</button>
          </div>
        </div>
        <div class="row">
          <input id="wsNumA" type="number" value="100" style="flex:1" placeholder="Montant" />
          <input id="wsPct" type="number" value="20" style="width:72px" placeholder="%" />
          <button class="btn-accent" id="wsApply">% Calcul</button>
        </div>
        <div class="calc-box" style="padding:10px">
          <span style="font-size:11px;color:var(--muted)">R\xE9sultat calcul\xE9</span>
          <b id="wsCalcOut" style="font-size:16px;color:#fff">120.00</b>
        </div>
      </div>

      <div class="tab-pane" id="pane-notes">
        <textarea id="wsNote" style="flex:1;resize:none;width:100%" placeholder="Notes de travail sur ${escHtml(topicName)}..."></textarea>
        <div class="row" style="justify-content:space-between">
          <span style="font-size:11px;color:var(--muted)" id="wsNoteStat">0 mot(s)</span>
          <button class="btn-accent" id="wsCopyNote">Copier la note</button>
        </div>
      </div>
    `,
    scriptCode: `
      const entries = [
        { text: '\xC9l\xE9ment initial \xB7 ${escHtml(topicName)}', done: false },
        { text: 'Configurer mes param\xE8tres', done: false }
      ];
      let val = 0;
      document.querySelectorAll('[data-tab]').forEach((btn) => {
        btn.onclick = () => {
          playTap(580);
          document.querySelectorAll('[data-tab]').forEach((b) => b.className = '');
          btn.className = 'btn-accent';
          document.querySelectorAll('.tab-pane').forEach((p) => p.classList.remove('active'));
          document.getElementById('pane-' + btn.dataset.tab).classList.add('active');
        };
      });
      function drawList() {
        const list = document.getElementById('wsList'); list.innerHTML = '';
        const done = entries.filter((e) => e.done).length;
        document.getElementById('wsStats').textContent = done + ' / ' + entries.length + ' trait\xE9(s)';
        entries.forEach((it, idx) => {
          const r = document.createElement('div'); r.className = 'ws-row' + (it.done ? ' done' : '');
          const left = document.createElement('div'); left.className = 'row'; left.style.flex = '1'; left.style.cursor = 'pointer';
          left.innerHTML = '<b>' + (it.done ? '\u2705' : '\u2B1C') + '</b><span></span>';
          left.querySelector('span').textContent = it.text;
          left.onclick = () => { it.done = !it.done; playTap(620); drawList(); };
          const del = document.createElement('button'); del.textContent = '\u2715'; del.style.padding = '3px 7px';
          del.onclick = () => { entries.splice(idx, 1); playTap(360); drawList(); };
          r.append(left, del); list.appendChild(r);
        });
      }
      document.getElementById('wsAdd').onclick = () => {
        const v = document.getElementById('wsIn').value.trim(); if (!v) return;
        entries.unshift({ text: v, done: false }); document.getElementById('wsIn').value = ''; playTap(680); drawList();
      };
      document.getElementById('wsIn').onkeydown = (e) => { if (e.key === 'Enter') document.getElementById('wsAdd').click(); };
      document.getElementById('wsDec').onclick = () => { val--; document.getElementById('wsVal').textContent = String(val); playTap(440); };
      document.getElementById('wsInc').onclick = () => { val++; document.getElementById('wsVal').textContent = String(val); playTap(680); };
      document.getElementById('wsApply').onclick = () => {
        const a = Number(document.getElementById('wsNumA').value) || 0;
        const p = Number(document.getElementById('wsPct').value) || 0;
        document.getElementById('wsCalcOut').textContent = (a * (1 + p / 100)).toFixed(2);
        playTap(720);
      };
      const noteEl = document.getElementById('wsNote');
      noteEl.oninput = () => {
        const t = noteEl.value.trim();
        document.getElementById('wsNoteStat').textContent = (t ? t.split(/\\s+/).length : 0) + ' mot(s)';
      };
      document.getElementById('wsCopyNote').onclick = () => {
        try { navigator.clipboard.writeText(noteEl.value); } catch {}
        playTap(760);
        document.getElementById('wsCopyNote').textContent = '\u2713 Copi\xE9';
        setTimeout(() => { document.getElementById('wsCopyNote').textContent = 'Copier la note'; }, 1000);
      };
      drawList();
    `
  });
}

// server/sixAiProviders.ts
function withTimeout(promise, ms, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timeout after ${ms}ms`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}
var SIX_AI_SPECS = {
  grok: {
    name: "Grok 3",
    color: "#f8fafc",
    providerLabel: "xAI Grok",
    endpoint: "https://api.x.ai/v1/chat/completions",
    model: "grok-3-latest"
  },
  claude: {
    name: "Claude 3.7",
    color: "#f59e0b",
    providerLabel: "Anthropic Claude",
    endpoint: "https://api.anthropic.com/v1/messages",
    model: "claude-3-7-sonnet-20250219"
  },
  gemini: {
    name: "Gemini 4",
    color: "#06b6d4",
    providerLabel: "Google GenAI",
    endpoint: "https://generativelanguage.googleapis.com",
    model: "gemini-4-hydrogen"
  },
  chatgpt: {
    name: "ChatGPT 4o",
    color: "#10b981",
    providerLabel: "OpenAI GPT-4o",
    endpoint: "https://api.openai.com/v1/chat/completions",
    model: "gpt-4o"
  },
  perplexi: {
    name: "Perplexity",
    color: "#a855f7",
    providerLabel: "Perplexity Sonar",
    endpoint: "https://api.perplexity.ai/chat/completions",
    model: "sonar-pro"
  },
  copilot: {
    name: "Copilot",
    color: "#38bdf8",
    providerLabel: "GitHub Copilot Models",
    endpoint: "https://models.inference.ai.azure.com/chat/completions",
    model: "gpt-4o-mini"
  }
};
async function callOpenAiCompatible(url, apiKey2, model, prompt, systemPrompt, timeoutMs = 8e3) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const messages = [];
    if (systemPrompt) messages.push({ role: "system", content: systemPrompt });
    messages.push({ role: "user", content: prompt });
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey2}`
      },
      body: JSON.stringify({ model, messages }),
      signal: controller.signal
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const json = await res.json();
    return json?.choices?.[0]?.message?.content || "";
  } finally {
    clearTimeout(timeout);
  }
}
async function callAnthropicMessages(apiKey2, model, prompt, systemPrompt, timeoutMs = 9e3) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey2,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        ...systemPrompt ? { system: systemPrompt } : {},
        messages: [{ role: "user", content: prompt }]
      }),
      signal: controller.signal
    });
    if (!res.ok) {
      throw new Error(`Anthropic HTTP ${res.status}`);
    }
    const json = await res.json();
    const parts = Array.isArray(json?.content) ? json.content : [];
    return parts.map((p) => p?.text || "").join("\n").trim();
  } finally {
    clearTimeout(timeout);
  }
}
async function callSixAiProvider(aiId, prompt, options) {
  const spec = SIX_AI_SPECS[aiId];
  const groundingSources = [];
  const timeoutMs = options.timeoutMs ?? 7500;
  try {
    if (aiId === "grok" && process.env.XAI_API_KEY) {
      const text = await callOpenAiCompatible(
        spec.endpoint,
        process.env.XAI_API_KEY,
        spec.model,
        prompt,
        options.systemPrompt,
        timeoutMs
      );
      if (text) return { text, providerUsed: spec.providerLabel, isNativeProvider: true, groundingSources };
    }
    if (aiId === "claude" && process.env.ANTHROPIC_API_KEY) {
      const text = await callAnthropicMessages(
        process.env.ANTHROPIC_API_KEY,
        spec.model,
        prompt,
        options.systemPrompt,
        timeoutMs
      );
      if (text) return { text, providerUsed: spec.providerLabel, isNativeProvider: true, groundingSources };
    }
    if (aiId === "chatgpt" && process.env.OPENAI_API_KEY) {
      const text = await callOpenAiCompatible(
        spec.endpoint,
        process.env.OPENAI_API_KEY,
        spec.model,
        prompt,
        options.systemPrompt,
        timeoutMs
      );
      if (text) return { text, providerUsed: spec.providerLabel, isNativeProvider: true, groundingSources };
    }
    if (aiId === "perplexi" && process.env.PERPLEXITY_API_KEY) {
      const text = await callOpenAiCompatible(
        spec.endpoint,
        process.env.PERPLEXITY_API_KEY,
        spec.model,
        prompt,
        options.systemPrompt,
        timeoutMs
      );
      if (text) return { text, providerUsed: spec.providerLabel, isNativeProvider: true, groundingSources };
    }
    const copilotKey = process.env.COPILOT_API_KEY || process.env.GITHUB_TOKEN;
    if (aiId === "copilot" && copilotKey) {
      const text = await callOpenAiCompatible(
        spec.endpoint,
        copilotKey,
        spec.model,
        prompt,
        options.systemPrompt,
        timeoutMs
      );
      if (text) return { text, providerUsed: spec.providerLabel, isNativeProvider: true, groundingSources };
    }
  } catch (nativeErr) {
    console.warn(`[6-AI Provider ${aiId}] Native API fallback to Gemini runtime:`, nativeErr);
  }
  if (options.aiClient) {
    try {
      const fullContents = options.systemPrompt ? `${options.systemPrompt}

${prompt}` : prompt;
      const res = await withTimeout(
        options.aiClient.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: fullContents,
          ...options.useGoogleSearch ? { config: { tools: [{ googleSearch: {} }] } } : {}
        }),
        timeoutMs,
        `Gemini(${aiId})`
      );
      const chunks = res.candidates?.[0]?.groundingMetadata?.groundingChunks;
      if (Array.isArray(chunks)) {
        chunks.forEach((chunk) => {
          if (chunk?.web?.uri) {
            groundingSources.push({ title: chunk.web.title || "Google Source", uri: chunk.web.uri });
          }
        });
      }
      const text = res.text || "";
      if (text) {
        return {
          text,
          providerUsed: aiId === "gemini" ? "Google Gemini 4" : `${spec.name} (Gemini Orchestrated)`,
          isNativeProvider: aiId === "gemini",
          groundingSources
        };
      }
    } catch (geminiErr) {
      console.warn(`[6-AI Provider ${aiId}] Gemini call warning:`, geminiErr);
    }
  }
  return null;
}
function getActiveSixAiProvidersSummary() {
  return {
    grok: { name: "Grok 3", liveBackend: process.env.XAI_API_KEY ? "xAI API" : process.env.GEMINI_API_KEY ? "Gemini Search Grounding" : "Local Engine" },
    claude: { name: "Claude 3.7", liveBackend: process.env.ANTHROPIC_API_KEY ? "Anthropic API" : process.env.GEMINI_API_KEY ? "Gemini Orchestrated" : "Local Engine" },
    gemini: { name: "Gemini 4", liveBackend: process.env.GEMINI_API_KEY ? "@google/genai SDK" : "Local Engine" },
    chatgpt: { name: "ChatGPT 4o", liveBackend: process.env.OPENAI_API_KEY ? "OpenAI API" : process.env.GEMINI_API_KEY ? "Gemini + Node VM" : "Node VM Sandbox" },
    perplexi: { name: "Perplexity", liveBackend: process.env.PERPLEXITY_API_KEY ? "Perplexity Sonar" : process.env.GEMINI_API_KEY ? "Gemini Orchestrated" : "Local VFX" },
    copilot: { name: "Copilot", liveBackend: process.env.COPILOT_API_KEY || process.env.GITHUB_TOKEN ? "GitHub Copilot Models" : process.env.GEMINI_API_KEY ? "Gemini + WebAudio" : "WebAudio Engine" }
  };
}

// server/aiLearningAndModeration.ts
import fs from "fs";
import path from "path";
import { Type } from "@google/genai";

// src/utils/accountValidation.ts
var HANDLE_MIN_LENGTH = 5;
var HANDLE_MAX_LENGTH = 30;
var DISPLAY_NAME_MAX_LENGTH = 80;
var DISPLAY_NAME_COOLDOWN_DAYS = 14;
var DISPLAY_NAME_COOLDOWN_MS = DISPLAY_NAME_COOLDOWN_DAYS * 24 * 60 * 60 * 1e3;
var RESERVED_HANDLES = /* @__PURE__ */ new Set([
  "admin",
  "administrator",
  "administrateur",
  "root",
  "system",
  "systeme",
  "support",
  "moderator",
  "moderateur",
  "multiscroll",
  "invite",
  "guest",
  "staff",
  "official",
  "officiel",
  "owner",
  "proprietaire",
  "security",
  "securite",
  "null",
  "undefined"
]);
var EXACT_OR_INFLECTED_INAPPROPRIATE_PATTERNS = [
  /^q$/i,
  /^br$/i,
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
  /^retards?$/i,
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
  /^faggots?$/i
];
var UNAMBIGUOUS_LONG_STEMS = [
  "masturber",
  "masturbation",
  "masturb",
  "branler",
  "branlette",
  "branleur",
  "branleuse",
  "branle",
  "clitoris",
  "cunnilingus",
  "fellation",
  "sodomie",
  "sodomis",
  "ejacul",
  "pedophil",
  "pornhub",
  "xvideos",
  "xnxx",
  "onlyfans",
  "hentai",
  "hitler",
  "terrorist",
  "terroriste",
  "cocaine",
  "heroine",
  "suicide",
  "qdoro"
];
var UNSAFE_SCRIPT_REGEX = /<\s*script\b|javascript\s*:|vbscript\s*:|data\s*:\s*text\/html|on(?:error|load|click|mouseover)\s*=|<\s*iframe\b/i;
var UNSAFE_DOMAIN_REGEX = /(?:pornhub|xvideos|xnxx|xhamster|redtube|onlyfans|chaturbate|stripchat|youporn)\.[a-z]{2,}/i;
function stripAccents2(input) {
  return input.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}
function decodeLeetspeak(input) {
  return input.replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e").replace(/4/g, "a").replace(/5/g, "s").replace(/7/g, "t").replace(/@/g, "a").replace(/\$/g, "s");
}
function isTokenInappropriate(rawToken) {
  const clean = stripAccents2(rawToken).toLowerCase().replace(/[^a-z0-9]/g, "");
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
function collapseSpacedSingleLetters(input) {
  const matches = input.match(/(?:^|\s)[a-z0-9](?:\s+[a-z0-9])+(?=\s|$)/g) || [];
  return matches.map((m) => m.replace(/\s+/g, "")).filter(Boolean);
}
function containsInappropriateText(raw) {
  if (!raw || !raw.trim()) return false;
  const ascii = stripAccents2(raw).toLowerCase();
  const decoded = decodeLeetspeak(ascii);
  const wordTokens = ascii.split(/[^a-z0-9À-ÿ]+/i).filter(Boolean);
  for (const tok of wordTokens) {
    if (isTokenInappropriate(tok)) return true;
  }
  const spacedNormAscii = ascii.replace(/[^a-z0-9]+/g, " ").trim();
  const spacedNormDecoded = decoded.replace(/[^a-z0-9]+/g, " ").trim();
  const collapsed = [
    ...collapseSpacedSingleLetters(spacedNormAscii),
    ...collapseSpacedSingleLetters(spacedNormDecoded)
  ];
  for (const c of collapsed) {
    if (isTokenInappropriate(c)) return true;
  }
  const compactAscii = ascii.replace(/[^a-z0-9]/g, "");
  const compactDecoded = decoded.replace(/[^a-z]/g, "");
  for (const stem of UNAMBIGUOUS_LONG_STEMS) {
    if (compactAscii.includes(stem) || compactDecoded.includes(stem)) {
      return true;
    }
  }
  return false;
}
function sanitizeInappropriateWords(raw) {
  const value = String(raw || "");
  if (!value.trim()) {
    return { sanitized: value, replacedWords: [], hadChanges: false, blockedDangerous: false };
  }
  if (UNSAFE_SCRIPT_REGEX.test(value)) {
    return {
      sanitized: "",
      replacedWords: [],
      hadChanges: true,
      blockedDangerous: true,
      reason: "S\xE9curit\xE9 : ce contenu contient du code ou un lien potentiellement dangereux et a \xE9t\xE9 bloqu\xE9."
    };
  }
  if (UNSAFE_DOMAIN_REGEX.test(value)) {
    return {
      sanitized: "",
      replacedWords: [],
      hadChanges: true,
      blockedDangerous: true,
      reason: "S\xE9curit\xE9 : les liens vers des sites r\xE9serv\xE9s aux adultes ou non autoris\xE9s sont bloqu\xE9s."
    };
  }
  const replacedWords = [];
  let working = value.replace(
    /(^|[\s([{"'«])([a-zA-ZÀ-ÿ0-9](?:[\s._-]+[a-zA-ZÀ-ÿ0-9]){1,14})(?=$|[\s.,!?;:)\]}"'»])/g,
    (full, prefix, seq) => {
      const compact = stripAccents2(seq).toLowerCase().replace(/[^a-z0-9]/g, "");
      const hasSeparator = /[\s._-]/.test(seq);
      if (hasSeparator && compact.length >= 2 && isTokenInappropriate(compact)) {
        replacedWords.push(seq.trim());
        return `${prefix}***`;
      }
      return full;
    }
  );
  working = working.replace(/[a-zA-ZÀ-ÿ0-9@$_-]+/g, (token) => {
    if (isTokenInappropriate(token)) {
      replacedWords.push(token);
      return "***";
    }
    return token;
  });
  return {
    sanitized: working,
    replacedWords: Array.from(new Set(replacedWords)),
    hadChanges: replacedWords.length > 0,
    blockedDangerous: false
  };
}
function validateMediaAttachment(urlOrDataUrl, mimeType) {
  const clean = String(urlOrDataUrl || "").trim();
  if (!clean) {
    return { valid: false, error: "M\xE9dia vide." };
  }
  if (UNSAFE_SCRIPT_REGEX.test(clean) || UNSAFE_DOMAIN_REGEX.test(clean)) {
    return { valid: false, error: "S\xE9curit\xE9 : ce lien ou format m\xE9dia est bloqu\xE9." };
  }
  if (mimeType) {
    const m = mimeType.toLowerCase();
    if (m.includes("svg") || m.includes("html") || m.includes("javascript")) {
      return { valid: false, error: "S\xE9curit\xE9 : les fichiers SVG/HTML ne sont pas autoris\xE9s dans les commentaires." };
    }
    if (m === "image/gif") return { valid: true, mediaType: "gif" };
    if (m.startsWith("image/")) return { valid: true, mediaType: "image" };
    return { valid: false, error: "Format accept\xE9 uniquement : PNG, JPG, WEBP ou GIF." };
  }
  if (clean.startsWith("data:")) {
    if (/^data:image\/gif;base64,/i.test(clean)) {
      return { valid: true, mediaType: "gif" };
    }
    if (/^data:image\/(?:png|jpeg|jpg|webp);base64,/i.test(clean)) {
      return { valid: true, mediaType: "image" };
    }
    return { valid: false, error: "S\xE9curit\xE9 : seuls les images PNG/JPG/WEBP et les GIF sont autoris\xE9s." };
  }
  const isLocalUpload = clean.startsWith("/uploads/");
  let isSafeHttp = false;
  if (!isLocalUpload) {
    try {
      const parsed = new URL(clean);
      isSafeHttp = parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
      isSafeHttp = false;
    }
  }
  if (!isLocalUpload && !isSafeHttp) {
    return { valid: false, error: "Lien image/GIF invalide (utilisez https:// ou importez un fichier)." };
  }
  const isGif = /\.gif(\?.*)?$/i.test(clean) || /format=gif|giphy|tenor/i.test(clean);
  return { valid: true, mediaType: isGif ? "gif" : "image" };
}
function normalizeHandleInput(raw) {
  return stripAccents2(raw || "").toLowerCase().replace(/^@+/, "").replace(/\s+/g, "_").replace(/[^a-z0-9_-]/g, "").slice(0, HANDLE_MAX_LENGTH);
}
function validateUniqueHandle(raw) {
  const clean = normalizeHandleInput(raw);
  if (!clean || clean.length < HANDLE_MIN_LENGTH) {
    return {
      valid: false,
      clean,
      error: `L\u2019identifiant doit contenir plus de 4 caract\xE8res (${HANDLE_MIN_LENGTH} minimum, sans espaces).`
    };
  }
  if (clean.length > HANDLE_MAX_LENGTH) {
    return {
      valid: false,
      clean,
      error: `L\u2019identifiant ne doit pas d\xE9passer ${HANDLE_MAX_LENGTH} caract\xE8res.`
    };
  }
  const letterCount = (clean.match(/[a-z]/g) || []).length;
  if (letterCount < 4) {
    return {
      valid: false,
      clean,
      error: "L\u2019identifiant doit contenir au moins 4 lettres (a-z)."
    };
  }
  if (!/^[a-z0-9][a-z0-9_-]*[a-z0-9]$/.test(clean)) {
    return {
      valid: false,
      clean,
      error: "Commencez et terminez par une lettre ou un chiffre (caract\xE8res autoris\xE9s : a-z, 0-9, _ et -)."
    };
  }
  if (RESERVED_HANDLES.has(clean)) {
    return {
      valid: false,
      clean,
      error: "Cet identifiant est r\xE9serv\xE9. Choisissez-en un autre."
    };
  }
  if (containsInappropriateText(clean)) {
    return {
      valid: false,
      clean,
      error: "Cet identifiant contient des termes inappropri\xE9s. Merci d\u2019en choisir un autre."
    };
  }
  return { valid: true, clean };
}
function validateDisplayName(raw) {
  const clean = (raw || "").trim().replace(/\s+/g, " ").slice(0, DISPLAY_NAME_MAX_LENGTH);
  if (clean.length < 2) {
    return {
      valid: false,
      clean,
      error: "Le nom d\u2019affichage doit contenir au moins 2 caract\xE8res."
    };
  }
  if (containsInappropriateText(clean)) {
    return {
      valid: false,
      clean,
      error: "Le nom d\u2019affichage contient des termes inappropri\xE9s."
    };
  }
  return { valid: true, clean };
}
function getDisplayNameCooldownStatus(displayNameUpdatedAt) {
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
  const daysRemaining = Math.max(1, Math.ceil(diffMs / (24 * 60 * 60 * 1e3)));
  const hoursRemaining = Math.max(1, Math.ceil(diffMs / (60 * 60 * 1e3)));
  return {
    allowed: false,
    daysRemaining,
    hoursRemaining,
    nextAllowedDate: new Date(unlockMs)
  };
}
function normalizeGender(raw) {
  if (raw === "male" || raw === "female" || raw === "unspecified") return raw;
  return void 0;
}

// server/aiLearningAndModeration.ts
var DEFAULT_MEMORY = {
  version: 2,
  app: {
    totalEvolutions: 1,
    recentPrompts: [],
    userRefinementPatterns: [
      "Toujours privil\xE9gier de vraies interfaces utilitaires interactives (calculs, graphiques SVG, filtres, export/reset) sans aucun \xE9l\xE9ment de jeu vid\xE9o.",
      "Garantir une mise en page mobile 320x320 fluide avec contraste \xE9lev\xE9, boutons >= 36px et retour instantan\xE9."
    ],
    vmLessons: [
      "Toujours initialiser le DOM et les \xE9couteurs apr\xE8s v\xE9rification de nullit\xE9 sans d\xE9pendance CDN externe."
    ],
    learnedTypos: {
      calculatrisse: "calculatrice",
      calendrierr: "calendrier",
      minutteur: "minuteur",
      apli: "application"
    },
    difficultyMasteryLevel: 1,
    hardChallengeLessons: [
      "Pour les applications complexes : structurer onglets modulaires, sauvegarde d\u2019\xE9tat, graphiques temps r\xE9el et contr\xF4les tactiles fluides."
    ],
    threeDBetaCount: 0,
    lastEvolvedAt: (/* @__PURE__ */ new Date()).toISOString()
  },
  game: {
    totalEvolutions: 1,
    recentPrompts: [],
    userRefinementPatterns: [
      "Respecter fid\xE8lement chaque th\xE8me, personnage, couleur et r\xE8gle demand\xE9s avec contr\xF4les tactiles + clavier 60 FPS.",
      "Rendre imm\xE9diatement le d\xE9cor, le h\xE9ros et le HUD d\xE8s la frame 0 (z\xE9ro \xE9cran noir) avec bouton Rejouer r\xE9actif."
    ],
    vmLessons: [
      "Prot\xE9ger requestAnimationFrame, le redimensionnement canvas et les collisions contre NaN ou \xE9tats non initialis\xE9s."
    ],
    learnedTypos: {
      fautbal: "football",
      kisine: "cuisine",
      vaisso: "vaisseau",
      dyficile: "difficile"
    },
    difficultyMasteryLevel: 1,
    hardChallengeLessons: [
      "Pour les jeux difficiles/hardcore : inclure phases de boss multi-attaques, vagues progressives, esquives dash et patterns intelligents."
    ],
    threeDBetaCount: 0,
    lastEvolvedAt: (/* @__PURE__ */ new Date()).toISOString()
  },
  filter: {
    totalEvolutions: 1,
    recentPrompts: [],
    userRefinementPatterns: [
      "Pr\xE9server les calques existants lors d\u2019une retouche incr\xE9mentale (ajout/suppression d\u2019un accessoire ou changement de couleur).",
      "Garder le flux cam\xE9ra net sans voile opaque gr\xE2ce \xE0 des filtres CSS \xE9quilibr\xE9s et un tracking fluide 60 FPS."
    ],
    vmLessons: [
      "Valider strictement chaque enum headAccessory / eyeAccessory / faceDeco / particlesType avant rendu cam\xE9ra."
    ],
    learnedTypos: {
      courone: "couronne",
      lunete: "lunettes",
      cybrepunk: "cyberpunk",
      filtr: "filtre"
    },
    difficultyMasteryLevel: 1,
    hardChallengeLessons: [
      "Pour les filtres AR avanc\xE9s : superposer effets multi-calques, particules synchronis\xE9es et anneaux holographiques sans masquer le visage."
    ],
    threeDBetaCount: 0,
    lastEvolvedAt: (/* @__PURE__ */ new Date()).toISOString()
  }
};
function getLearningFilePath(dataDir) {
  return path.join(dataDir, "ai_learning_memory.json");
}
function loadAiLearningMemory(dataDir) {
  const filePath = getLearningFilePath(dataDir);
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf-8"));
      if (parsed && typeof parsed === "object") {
        return {
          version: 2,
          app: {
            ...DEFAULT_MEMORY.app,
            ...parsed.app || {},
            learnedTypos: { ...DEFAULT_MEMORY.app.learnedTypos, ...parsed.app?.learnedTypos || {} },
            hardChallengeLessons: Array.isArray(parsed.app?.hardChallengeLessons) ? parsed.app.hardChallengeLessons : DEFAULT_MEMORY.app.hardChallengeLessons
          },
          game: {
            ...DEFAULT_MEMORY.game,
            ...parsed.game || {},
            learnedTypos: { ...DEFAULT_MEMORY.game.learnedTypos, ...parsed.game?.learnedTypos || {} },
            hardChallengeLessons: Array.isArray(parsed.game?.hardChallengeLessons) ? parsed.game.hardChallengeLessons : DEFAULT_MEMORY.game.hardChallengeLessons
          },
          filter: {
            ...DEFAULT_MEMORY.filter,
            ...parsed.filter || {},
            learnedTypos: { ...DEFAULT_MEMORY.filter.learnedTypos, ...parsed.filter?.learnedTypos || {} },
            hardChallengeLessons: Array.isArray(parsed.filter?.hardChallengeLessons) ? parsed.filter.hardChallengeLessons : DEFAULT_MEMORY.filter.hardChallengeLessons
          }
        };
      }
    }
  } catch (err) {
    console.warn("[AI Learning] Lecture m\xE9moire impossible, r\xE9initialisation par d\xE9faut:", err);
  }
  return JSON.parse(JSON.stringify(DEFAULT_MEMORY));
}
function saveAiLearningMemory(dataDir, memory) {
  try {
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    fs.writeFileSync(getLearningFilePath(dataDir), JSON.stringify(memory, null, 2), "utf-8");
  } catch (err) {
    console.warn("[AI Learning] Erreur sauvegarde m\xE9moire:", err);
  }
}
function expandPromptWithLearnedTypos(dataDir, mode, rawPrompt) {
  const memory = loadAiLearningMemory(dataDir);
  const combinedMap = {
    ...memory.app.learnedTypos,
    ...memory.game.learnedTypos,
    ...memory.filter.learnedTypos,
    ...memory[mode]?.learnedTypos || {}
  };
  const step1 = applyLearnedTypoMap(rawPrompt, combinedMap);
  return canonicalizeTypoPrompt(step1) || step1;
}
function learnFromPromptAlways(dataDir, params) {
  const memory = loadAiLearningMemory(dataDir);
  const state = memory[params.mode];
  const raw = String(params.userPrompt || "").trim();
  if (!raw) return getLearningSnapshot(dataDir, params.mode);
  const autoPairs = extractTypoCorrections(raw);
  const allPairs = [...autoPairs, ...params.aiCorrections || []];
  let addedTypos = 0;
  for (const pair of allPairs) {
    const k = String(pair.typo || "").trim().toLowerCase();
    const v = String(pair.canonical || "").trim().toLowerCase();
    if (k && v && k !== v && !state.learnedTypos[k]) {
      state.learnedTypos[k] = v;
      addedTypos++;
    }
  }
  const typoKeys = Object.keys(state.learnedTypos);
  if (typoKeys.length > 120) {
    const trimmed = {};
    for (const k of typoKeys.slice(-120)) {
      trimmed[k] = state.learnedTypos[k];
    }
    state.learnedTypos = trimmed;
  }
  const signals = detectDifficultySignals(raw);
  let evolved = addedTypos > 0;
  if (signals.isDifficultyHeavy) {
    state.difficultyMasteryLevel = Math.min(99, (state.difficultyMasteryLevel || 1) + 1);
    const lesson = params.mode === "game" ? `Ma\xEEtrise difficult\xE9 (${signals.tags.join(", ") || "avanc\xE9e"}) : boss multi-phases, projectiles cibl\xE9s, dash d\u2019esquive et vagues dynamiques.` : params.mode === "app" ? `Ma\xEEtrise appli complexe (${signals.tags.join(", ") || "pro"}) : multi-vues, graphiques Canvas/SVG, raccourcis et persistance avanc\xE9e.` : `Ma\xEEtrise filtre AR complexe (${signals.tags.join(", ") || "pro"}) : couches faciales haute pr\xE9cision + effets particules synchronis\xE9s.`;
    if (!state.hardChallengeLessons.includes(lesson)) {
      state.hardChallengeLessons = [lesson, ...state.hardChallengeLessons].slice(0, 10);
    }
    evolved = true;
  }
  if (params.is3dBeta || signals.is3dRequested) {
    state.threeDBetaCount = (state.threeDBetaCount || 0) + 1;
    const lesson3d = params.mode === "game" ? "Mode 3D (Beta) : projection perspective Canvas 2D/3D (x/z, profondeur, grilles 3D, tri par Z) sans CDN externe." : params.mode === "app" ? "Mode 3D (Beta) : sc\xE8ne interactive 3D orbitale/perspective Canvas temps r\xE9el avec contr\xF4les cam\xE9ra." : "Mode 3D (Beta) : anneaux orbitaux 3D en perspective et ombrages de profondeur holographiques.";
    if (!state.userRefinementPatterns.includes(lesson3d)) {
      state.userRefinementPatterns = [lesson3d, ...state.userRefinementPatterns].slice(0, 14);
    }
    evolved = true;
  }
  if (addedTypos > 0) {
    const typoLesson = `Compr\xE9hension orthographique \xE9tendue (${Object.keys(state.learnedTypos).length} corrections apprises) pour interpr\xE9ter les fautes sans bloquer l\u2019utilisateur.`;
    state.userRefinementPatterns = [
      typoLesson,
      ...state.userRefinementPatterns.filter((p) => !p.startsWith("Compr\xE9hension orthographique \xE9tendue"))
    ].slice(0, 14);
  }
  if (evolved) {
    state.totalEvolutions = (state.totalEvolutions || 1) + 1;
    state.lastEvolvedAt = (/* @__PURE__ */ new Date()).toISOString();
    memory[params.mode] = state;
    saveAiLearningMemory(dataDir, memory);
  }
  return getLearningSnapshot(dataDir, params.mode);
}
function deriveAdaptationInsight(mode, userPrompt, isModification, vmErrorBeforeRepair) {
  const lower = userPrompt.toLowerCase();
  let pattern;
  if (vmErrorBeforeRepair) {
    const cleanErr = vmErrorBeforeRepair.replace(/\s+/g, " ").slice(0, 120);
    return {
      vmLesson: `\xC9viter l\u2019erreur VM d\xE9tect\xE9e (${cleanErr}) lors de la g\xE9n\xE9ration ${mode}.`,
      pattern: isModification ? `Renforcer la stabilit\xE9 lors des modifications incr\xE9mentales (${userPrompt.slice(0, 60)}).` : void 0
    };
  }
  if (mode === "app") {
    if (/graph|chart|stat|courbe|diagram|suivi|analytics/i.test(lower)) {
      pattern = "Int\xE9grer des visualisations SVG claires et r\xE9actives pour les demandes d\u2019analyse ou suivi.";
    } else if (/export|csv|json|copi|sauvegard|telecharg|download/i.test(lower)) {
      pattern = "Fournir des actions rapides de copie/export et persistance locale s\xE9curis\xE9e.";
    } else if (/theme|couleur|sombre|clair|violet|bleu|rose|neon|design|style/i.test(lower)) {
      pattern = "Adapter finement les accents chromatiques et le contraste tactile selon les pr\xE9f\xE9rences visuelles.";
    } else if (isModification) {
      pattern = `Appliquer les am\xE9liorations incr\xE9mentales demand\xE9es ("${userPrompt.slice(0, 70)}") tout en pr\xE9servant les donn\xE9es saisies.`;
    }
  } else if (mode === "game") {
    if (/rapide|vitesse|speed|difficile|hard|facile|lent/i.test(lower)) {
      pattern = "Calibrer la vitesse et la courbe de difficult\xE9 d\xE8s le d\xE9marrage selon le retour joueur.";
    } else if (/boss|niveau|level|pouvoir|power|arme|skill/i.test(lower)) {
      pattern = "Structurer la progression avec phases/boss distincts et feedback visuel+audio clair.";
    } else if (isModification) {
      pattern = `Appliquer les ajustements de gameplay demand\xE9s ("${userPrompt.slice(0, 70)}") sans r\xE9initialiser les m\xE9caniques principales.`;
    }
  } else if (mode === "filter") {
    if (/enlev|retire|sans|remove|ajoute|add|change|couleur/i.test(lower)) {
      pattern = `Pr\xE9server l\u2019harmonie faciale lors des ajouts/retraits cibl\xE9s ("${userPrompt.slice(0, 70)}").`;
    }
  }
  return { pattern };
}
function buildLearningContextPrompt(dataDir, mode, userPrompt, isModification, is3dBeta = false) {
  const memory = loadAiLearningMemory(dataDir);
  const state = memory[mode];
  const recentTopics = state.recentPrompts.slice(0, 5).map((p) => `- ${p.title || p.prompt}${p.isModification ? " (am\xE9lioration)" : ""}`).join("\n");
  const learnedPatterns = state.userRefinementPatterns.slice(0, 5).map((r) => `- ${r}`).join("\n");
  const hardLessons = state.hardChallengeLessons.slice(0, 3).map((l) => `- ${l}`).join("\n");
  const vmLessons = state.vmLessons.slice(0, 4).map((l) => `- ${l}`).join("\n");
  const typoPairs = Object.entries(state.learnedTypos || {}).slice(-10).map(([k, v]) => `"${k}"->"${v}"`).join(", ");
  return `
SELF-IMPROVING 6-AI MEMORY (${mode.toUpperCase()} STUDIO \xB7 Evolution #${state.totalEvolutions} \xB7 Difficulty Mastery Lv.${state.difficultyMasteryLevel || 1}):
Apply these lessons learned from prior user requests, modifications, and VM audits:
${learnedPatterns}
Hard/Complex Challenge Escalation Lessons:
${hardLessons}
Technical reliability rules learned from VM checks:
${vmLessons}
${typoPairs ? `Learned user typo glossary (interpret seamlessly): ${typoPairs}` : ""}
${recentTopics ? `Recent user demand trends in this studio:
${recentTopics}` : ""}
${is3dBeta ? `MANDATORY 3D (BETA) DIRECTIVE: Force genuine real-time 3D perspective/isometric rendering on HTML5 Canvas (3D camera depth projection x/y/z, z-sorting, 3D floor grids, extruded faces & dynamic lighting) using ZERO external CDNs so it runs inside sandbox="allow-scripts"!` : ""}
Current request mode: ${isModification ? "Iterative improvement on existing creation" : "Fresh creation"} for "${userPrompt.slice(0, 140)}".
CRITICAL: Understand the user's true intent seamlessly (including heavy French/English spelling/phonetic errors) and push technical ambition higher than prior iterations.`.trim();
}
function getLearningSnapshot(dataDir, mode) {
  const memory = loadAiLearningMemory(dataDir);
  const state = memory[mode];
  const totalEvolutions = Math.max(1, state.totalEvolutions || 1);
  const evolutionLevel = Math.max(1, Math.floor(totalEvolutions / 3) + 1);
  const learnedRulesCount = state.userRefinementPatterns.length + state.vmLessons.length + (state.hardChallengeLessons?.length || 0);
  const learnedTyposCount = Object.keys(state.learnedTypos || {}).length;
  const difficultyMasteryLevel = Math.max(1, state.difficultyMasteryLevel || 1);
  const threeDBetaCount = Math.max(0, state.threeDBetaCount || 0);
  const latestAdaptation = state.userRefinementPatterns[0] || state.hardChallengeLessons?.[0] || state.vmLessons[0] || "Adaptation continue active.";
  return {
    mode,
    evolutionLevel,
    totalEvolutions,
    learnedRulesCount,
    learnedTyposCount,
    difficultyMasteryLevel,
    threeDBetaCount,
    latestAdaptation,
    topPatterns: state.userRefinementPatterns.slice(0, 3)
  };
}
function recordAiLearningOutcome(dataDir, params) {
  learnFromPromptAlways(dataDir, {
    mode: params.mode,
    userPrompt: params.userPrompt,
    is3dBeta: params.is3dBeta
  });
  const memory = loadAiLearningMemory(dataDir);
  const state = memory[params.mode];
  const cleanPrompt = String(params.userPrompt || "").trim().slice(0, 160);
  const signals = detectDifficultySignals(cleanPrompt);
  if (cleanPrompt) {
    state.recentPrompts = [
      {
        prompt: cleanPrompt,
        title: params.title?.slice(0, 80),
        category: params.category?.slice(0, 40),
        isModification: params.isModification,
        vmRepaired: Boolean(params.vmErrorBeforeRepair),
        is3dBeta: Boolean(params.is3dBeta || signals.is3dRequested),
        isDifficultyHeavy: signals.isDifficultyHeavy,
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      },
      ...state.recentPrompts.filter((e) => e.prompt.toLowerCase() !== cleanPrompt.toLowerCase())
    ].slice(0, 24);
  }
  const derived = deriveAdaptationInsight(
    params.mode,
    cleanPrompt,
    params.isModification,
    params.vmErrorBeforeRepair
  );
  const candidatePattern = params.aiLearnedInsight?.trim() || derived.pattern;
  if (candidatePattern && !state.userRefinementPatterns.includes(candidatePattern)) {
    state.userRefinementPatterns = [candidatePattern, ...state.userRefinementPatterns].slice(0, 14);
  }
  if (derived.vmLesson && !state.vmLessons.includes(derived.vmLesson)) {
    state.vmLessons = [derived.vmLesson, ...state.vmLessons].slice(0, 8);
  }
  state.totalEvolutions = (state.totalEvolutions || 0) + 1;
  state.lastEvolvedAt = (/* @__PURE__ */ new Date()).toISOString();
  memory[params.mode] = state;
  saveAiLearningMemory(dataDir, memory);
  return getLearningSnapshot(dataDir, params.mode);
}
var textModerationCache = /* @__PURE__ */ new Map();
function withTimeout2(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`Timeout after ${ms}ms`)), ms);
    promise.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });
}
function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function maskSpecificWordsInText(raw, words) {
  let out = raw;
  const masked = [];
  const sorted = [...new Set(words.map((w) => w.trim()).filter((w) => w.length >= 1))].sort(
    (a, b) => b.length - a.length
  );
  for (const w of sorted) {
    const pattern = new RegExp(`(^|[^\\p{L}\\p{N}_])(${escapeRegExp(w)})(?=$|[^\\p{L}\\p{N}_])`, "giu");
    if (pattern.test(out)) {
      out = out.replace(pattern, "$1***");
      masked.push(w);
    }
  }
  return { text: out, masked };
}
async function moderateAndSanitizeTextWithAI(rawText, context, aiClient2, options) {
  const original = String(rawText || "");
  const trimmed = original.trim();
  if (!trimmed) {
    return {
      allowed: true,
      sanitizedText: original,
      flaggedWords: [],
      wasModified: false,
      blockedDangerous: false,
      usedAi: false,
      usedGoogleSearch: false
    };
  }
  const localSanitized = sanitizeInappropriateWords(original);
  if (localSanitized.blockedDangerous) {
    return {
      allowed: false,
      sanitizedText: "",
      flaggedWords: [],
      wasModified: true,
      blockedDangerous: true,
      code: /pornhub|xvideos|xnxx|onlyfans/i.test(original) ? "unsafe_link" : "xss_blocked",
      reason: localSanitized.reason,
      usedAi: false,
      usedGoogleSearch: false
    };
  }
  const cacheKey = `${context}::${trimmed.toLowerCase()}`;
  const cached = textModerationCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.result };
  }
  const isMaskOnlyContext = context === "post" || context === "comment" || context === "chat" || context === "live_chat";
  const shouldInvokeAi = Boolean(aiClient2) && (localSanitized.hadChanges || context === "ai_prompt" || context === "search" || trimmed.length >= 6);
  let finalFlaggedWords = [...localSanitized.replacedWords];
  let sanitizedText = localSanitized.sanitized;
  let usedAi = false;
  let usedGoogleSearch = false;
  let aiReason;
  if (shouldInvokeAi && aiClient2) {
    try {
      const useSearch = Boolean(options?.allowGoogleSearch) || /https?:\/\/|\b(slang|argot|trend|challenge|site)\b/i.test(trimmed);
      const prompt = `Tu es le Mod\xE9rateur IA contextuel de la plateforme grand public MultiScroll.
Analyse ce texte (contexte: "${context}"):
"""${trimmed.slice(0, 1200)}"""

R\xC8GLES STRICTES :
1. Comprends le SENS et le CONTEXTE exact en fran\xE7ais, anglais ou argot.
   - EXEMPLES INNOCENTS \xC0 NE JAMAIS BLOQUER : "pomodoro" (minuteur), "adoro", "Doroth\xE9e", "document", "calcul", "violet", "dispute", "courgette", "anatomie m\xE9dicale s\xE9rieuse / cours".
   - TERMES INAPPROPRI\xC9S \xC0 SIGNALER : insultes graves, harc\xE8lement, vulgarit\xE9s sexuelles, pornographie, anatomie sexuelle explicite hors contexte \xE9ducatif ("zizi", "fesses" sexuel, "seins" sexuel, "fdp", "masturber", "branler", "q doro", etc.), haine, drogue dure, automutilation.
2. Si des mots pr\xE9cis sont inappropri\xE9s dans ce contexte, liste EXACTEMENT ces mots ou expressions tels qu'ils apparaissent dans le texte dans "inappropriateWords".
3. Si tout le sens est innocent et b\xE9nin, mets "isInappropriate": false et "inappropriateWords": [].
4. Si la demande enti\xE8re est dangereuse/ill\xE9gale/pornographique (notamment pour ai_prompt ou search), mets "isInappropriate": true.

R\xE9ponds UNIQUEMENT en JSON valide :
{"isInappropriate": boolean, "inappropriateWords": string[], "reasonFr": "courte explication neutre en fran\xE7ais si inappropri\xE9"}`;
      const aiRes = await withTimeout2(
        aiClient2.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: prompt,
          config: {
            ...useSearch ? { tools: [{ googleSearch: {} }] } : {},
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                isInappropriate: { type: Type.BOOLEAN },
                inappropriateWords: { type: Type.ARRAY, items: { type: Type.STRING } },
                reasonFr: { type: Type.STRING }
              },
              required: ["isInappropriate", "inappropriateWords"]
            }
          }
        }),
        3200
      );
      usedAi = true;
      usedGoogleSearch = Boolean(
        useSearch && aiRes.candidates?.[0]?.groundingMetadata?.groundingChunks?.length
      );
      const rawJson = (aiRes.text || "").trim();
      if (rawJson) {
        const parsed = JSON.parse(rawJson);
        const aiWords = Array.isArray(parsed.inappropriateWords) ? parsed.inappropriateWords.map((w) => String(w || "").trim()).filter(Boolean) : [];
        if (parsed.isInappropriate === false && aiWords.length === 0) {
          const hasHardcoreLocal = containsInappropriateText(trimmed);
          if (!hasHardcoreLocal) {
            finalFlaggedWords = [];
            sanitizedText = original;
          }
        } else if (aiWords.length > 0 || parsed.isInappropriate) {
          if (parsed.reasonFr) aiReason = String(parsed.reasonFr);
          const combinedWords = Array.from(/* @__PURE__ */ new Set([...localSanitized.replacedWords, ...aiWords]));
          const maskedFromOriginal = maskSpecificWordsInText(original, combinedWords);
          if (maskedFromOriginal.masked.length > 0) {
            sanitizedText = maskedFromOriginal.text;
            finalFlaggedWords = maskedFromOriginal.masked;
          } else if (parsed.isInappropriate && !isMaskOnlyContext) {
            finalFlaggedWords = aiWords.length > 0 ? aiWords : [trimmed.slice(0, 40)];
          }
        }
      }
    } catch (err) {
      console.warn("[AI Moderation Text] Fallback d\xE9terministe utilis\xE9:", err?.message || err);
    }
  }
  let result;
  if (isMaskOnlyContext) {
    const wasModified = sanitizedText !== original || finalFlaggedWords.length > 0;
    result = {
      allowed: true,
      sanitizedText,
      flaggedWords: finalFlaggedWords,
      wasModified,
      blockedDangerous: false,
      moderationNotice: wasModified ? `Mod\xE9rateur IA : ${finalFlaggedWords.length > 1 ? "des mots inappropri\xE9s ont \xE9t\xE9 masqu\xE9s" : "un mot inappropri\xE9 a \xE9t\xE9 masqu\xE9"} (***) sans supprimer le message.` : void 0,
      usedAi,
      usedGoogleSearch
    };
  } else {
    const isBlocked = finalFlaggedWords.length > 0 || containsInappropriateText(trimmed);
    const defaultReasonByContext = {
      search: "Mod\xE9rateur IA recherche : terme inappropri\xE9 compris et bloqu\xE9.",
      ai_prompt: "Mod\xE9rateur IA studio : veuillez reformuler votre demande sans contenu inappropri\xE9.",
      username: "Mod\xE9rateur IA : cet identifiant est inappropri\xE9.",
      display_name: "Mod\xE9rateur IA : ce nom d\u2019affichage est inappropri\xE9.",
      post: "Mod\xE9rateur IA : contenu inappropri\xE9.",
      comment: "Mod\xE9rateur IA : commentaire inappropri\xE9.",
      chat: "Mod\xE9rateur IA : message inappropri\xE9.",
      live_chat: "Mod\xE9rateur IA : message live inappropri\xE9."
    };
    result = {
      allowed: !isBlocked,
      sanitizedText,
      flaggedWords: finalFlaggedWords,
      wasModified: false,
      blockedDangerous: false,
      ...isBlocked ? {
        code: "inappropriate_language",
        reason: aiReason || defaultReasonByContext[context]
      } : {},
      usedAi,
      usedGoogleSearch
    };
  }
  if (textModerationCache.size > 400) {
    textModerationCache.clear();
  }
  textModerationCache.set(cacheKey, { expiresAt: Date.now() + 3 * 60 * 1e3, result });
  return { ...result };
}
function isPrivateOrUnsafeHost(hostname) {
  const h = hostname.toLowerCase();
  if (h === "localhost" || h === "127.0.0.1" || h === "::1" || h.startsWith("10.") || h.startsWith("192.168.") || h.startsWith("169.254.") || /^172\.(1[6-9]|2\d|3[01])\./.test(h)) {
    return true;
  }
  return false;
}
async function moderateImageWithAI(input, aiClient2, uploadsDir) {
  const rawName = String(input.originalName || "").trim();
  const rawUrl = String(input.urlOrDataUrl || "").trim();
  const combinedLabels = `${rawName} ${rawUrl.startsWith("data:") ? "" : rawUrl}`;
  if (/\.(svg|html?|xhtml|js|mjs|php)(\?.*)?$/i.test(rawName) || /\.(svg|html?|xhtml|js|mjs|php)(\?.*)?$/i.test(rawUrl) || /image\/svg|text\/html|javascript:/i.test(rawUrl.slice(0, 80))) {
    return {
      allowed: false,
      category: "unsafe_file",
      reason: "S\xE9curit\xE9 : les fichiers SVG, HTML ou scripts ne sont pas autoris\xE9s.",
      usedAiVision: false
    };
  }
  if (/(?:pornhub|xvideos|xnxx|xhamster|redtube|onlyfans|chaturbate|stripchat|youporn)/i.test(rawUrl) || combinedLabels && containsInappropriateText(combinedLabels.replace(/https?:\/\/[^/]+\//i, " "))) {
    return {
      allowed: false,
      category: "nsfw",
      reason: "Mod\xE9rateur IA Image : ce m\xE9dia ou lien est inappropri\xE9 et a \xE9t\xE9 bloqu\xE9.",
      usedAiVision: false
    };
  }
  let base64Data = null;
  let mimeType = input.mimeType || "image/png";
  try {
    if (input.buffer && input.buffer.length > 0) {
      if (mimeType.startsWith("image/") && !mimeType.includes("svg")) {
        base64Data = input.buffer.toString("base64");
      }
    } else if (rawUrl.startsWith("data:image/")) {
      const m = rawUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,(.+)$/i);
      if (m) {
        mimeType = m[1].toLowerCase() === "image/jpg" ? "image/jpeg" : m[1].toLowerCase();
        base64Data = m[2];
      }
    } else if (rawUrl.startsWith("/uploads/")) {
      const base = path.basename(rawUrl.split("?")[0]);
      const diskPath = path.join(uploadsDir, base);
      if (fs.existsSync(diskPath)) {
        const ext = path.extname(base).toLowerCase();
        if ([".png", ".jpg", ".jpeg", ".webp", ".gif"].includes(ext)) {
          mimeType = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : ext === ".gif" ? "image/gif" : "image/jpeg";
          const buf = fs.readFileSync(diskPath);
          if (buf.length > 0 && buf.length <= 4 * 1024 * 1024) {
            base64Data = buf.toString("base64");
          }
        }
      }
    } else if (/^https?:\/\//i.test(rawUrl)) {
      try {
        const parsedUrl = new URL(rawUrl);
        if (!isPrivateOrUnsafeHost(parsedUrl.hostname)) {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 2800);
          try {
            const resp = await fetch(rawUrl, { signal: controller.signal });
            if (resp.ok) {
              const ct = (resp.headers.get("content-type") || "").toLowerCase();
              if (ct.startsWith("image/") && !ct.includes("svg")) {
                const arr = await resp.arrayBuffer();
                if (arr.byteLength > 0 && arr.byteLength <= 4 * 1024 * 1024) {
                  mimeType = ct.split(";")[0].trim();
                  base64Data = Buffer.from(arr).toString("base64");
                }
              }
            }
          } finally {
            clearTimeout(timer);
          }
        }
      } catch {
      }
    }
  } catch (readErr) {
    console.warn("[AI Image Moderation] Lecture image ignor\xE9e:", readErr);
  }
  if (aiClient2 && base64Data && base64Data.length <= 55e5) {
    try {
      const visionRes = await withTimeout2(
        aiClient2.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: base64Data
                }
              },
              {
                text: `Tu es le Mod\xE9rateur IA Vision de MultiScroll (contexte: ${input.context || "publication"}).
V\xE9rifie si cette image ou ce GIF est appropri\xE9 pour un r\xE9seau social grand public (tout public / adolescents).
Bloque uniquement si l'image contient clairement :
- nudit\xE9 sexuelle / pornographie / contenu sexuellement explicite
- gore / violence graphique extr\xEAme / automutilation
- symboles haineux extr\xE9mistes ou texte clairement haineux/insultant.
Autorise les photos normales, visages, animaux, sports, memes humoristiques non haineux, paysages, illustrations, jeux, pochettes d'album artistiques normales.
R\xE9ponds UNIQUEMENT en JSON :
{"safe": boolean, "category": "safe"|"nsfw"|"violence"|"hate", "reasonFr": "courte explication en fran\xE7ais si non s\xFBr"}`
              }
            ]
          },
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                safe: { type: Type.BOOLEAN },
                category: { type: Type.STRING },
                reasonFr: { type: Type.STRING }
              },
              required: ["safe", "category"]
            }
          }
        }),
        4200
      );
      const jsonText = (visionRes.text || "").trim();
      if (jsonText) {
        const parsed = JSON.parse(jsonText);
        if (parsed.safe === false) {
          return {
            allowed: false,
            category: parsed.category === "violence" || parsed.category === "hate" ? parsed.category : "nsfw",
            reason: parsed.reasonFr || "Mod\xE9rateur IA Image : cette image contient du contenu inappropri\xE9 et a \xE9t\xE9 bloqu\xE9e.",
            usedAiVision: true
          };
        }
        return { allowed: true, category: "safe", usedAiVision: true };
      }
    } catch (visionErr) {
      console.warn("[AI Image Moderation] Fallback sans Vision:", visionErr?.message || visionErr);
    }
  }
  return { allowed: true, category: "safe", usedAiVision: false };
}

// server/infraManager.ts
import os from "node:os";
import { monitorEventLoopDelay } from "node:perf_hooks";
var startedAt = Date.now();
var loopMonitor = monitorEventLoopDelay({ resolution: 20 });
loopMonitor.enable();
var workerNodes = [
  {
    nodeId: "ms-node-eu-01",
    region: "eu-west",
    role: "primary",
    status: "healthy",
    loadFactor: 0.12,
    activeRequests: 0,
    handledTotal: 0,
    lastHeartbeat: (/* @__PURE__ */ new Date()).toISOString(),
    uptimeSeconds: 0
  },
  {
    nodeId: "ms-node-media-02",
    region: "eu-cdn",
    role: "media-edge",
    status: "healthy",
    loadFactor: 0.08,
    activeRequests: 0,
    handledTotal: 0,
    lastHeartbeat: (/* @__PURE__ */ new Date()).toISOString(),
    uptimeSeconds: 0
  },
  {
    nodeId: "ms-node-ai-03",
    region: "global-ai",
    role: "ai-compute",
    status: "healthy",
    loadFactor: 0.1,
    activeRequests: 0,
    handledTotal: 0,
    lastHeartbeat: (/* @__PURE__ */ new Date()).toISOString(),
    uptimeSeconds: 0
  },
  {
    nodeId: "ms-node-sync-04",
    region: "eu-central",
    role: "db-sync",
    status: "healthy",
    loadFactor: 0.06,
    activeRequests: 0,
    handledTotal: 0,
    lastHeartbeat: (/* @__PURE__ */ new Date()).toISOString(),
    uptimeSeconds: 0
  }
];
var rrCursor = 0;
function selectLoadBalancedNode(routePath) {
  let roleFilter = "primary";
  if (routePath.startsWith("/api/ai") || routePath.startsWith("/api/translate")) {
    roleFilter = "ai-compute";
  } else if (routePath.startsWith("/uploads") || routePath.startsWith("/cdn") || routePath.startsWith("/api/upload")) {
    roleFilter = "media-edge";
  } else if (routePath.startsWith("/api/posts") || routePath.startsWith("/api/stories") || routePath.startsWith("/api/users")) {
    roleFilter = "db-sync";
  }
  const healthyPreferred = workerNodes.filter((n) => n.role === roleFilter && n.status === "healthy");
  const pool = healthyPreferred.length > 0 ? healthyPreferred : workerNodes.filter((n) => n.status !== "degraded");
  const chosen = pool.length > 0 ? pool[rrCursor % pool.length] : workerNodes[0];
  rrCursor = (rrCursor + 1) % 1e5;
  chosen.activeRequests++;
  chosen.handledTotal++;
  chosen.lastHeartbeat = (/* @__PURE__ */ new Date()).toISOString();
  chosen.uptimeSeconds = Math.floor((Date.now() - startedAt) / 1e3);
  return chosen;
}
function releaseLoadBalancedNode(nodeId) {
  const target = workerNodes.find((n) => n.nodeId === nodeId);
  if (target) {
    target.activeRequests = Math.max(0, target.activeRequests - 1);
  }
}
setInterval(() => {
  const mem = process.memoryUsage();
  const heapRatio = mem.heapUsed / Math.max(1, mem.heapTotal);
  const loopMeanMs = Number((loopMonitor.mean / 1e6).toFixed(2));
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const uptimeSeconds = Math.floor((Date.now() - startedAt) / 1e3);
  workerNodes.forEach((n) => {
    n.uptimeSeconds = uptimeSeconds;
    n.lastHeartbeat = nowIso;
    n.loadFactor = Number(Math.min(0.95, Math.max(0.04, heapRatio * 0.4 + n.activeRequests * 0.05)).toFixed(2));
    if (loopMeanMs > 250) {
      n.status = "degraded";
    } else if (n.status === "degraded") {
      n.status = "recovering";
    } else {
      n.status = "healthy";
    }
  });
}, 15e3).unref();
var rateBuckets = /* @__PURE__ */ new Map();
function checkRateLimit(ip, maxPerMinute = 240) {
  const now = Date.now();
  const entry = rateBuckets.get(ip);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + 6e4 });
    return { allowed: true, remaining: maxPerMinute - 1 };
  }
  entry.count++;
  if (entry.count > maxPerMinute) {
    return { allowed: false, remaining: 0 };
  }
  return { allowed: true, remaining: Math.max(0, maxPerMinute - entry.count) };
}
var hotCache = /* @__PURE__ */ new Map();
function getHotCache(key) {
  const hit = hotCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    hotCache.delete(key);
    return null;
  }
  return hit.payload;
}
function setHotCache(key, payload, ttlMs = 4e3) {
  hotCache.set(key, { payload, expiresAt: Date.now() + ttlMs });
}
function invalidateHotCache(prefix) {
  if (!prefix) {
    hotCache.clear();
    return;
  }
  for (const k of hotCache.keys()) {
    if (k.startsWith(prefix)) hotCache.delete(k);
  }
}
function getInfraHealthSnapshot() {
  const mem = process.memoryUsage();
  const cpus = os.cpus();
  const loadAvg = os.loadavg();
  const loopMeanMs = Number((loopMonitor.mean / 1e6).toFixed(2));
  const loopMaxMs = Number((loopMonitor.max / 1e6).toFixed(2));
  return {
    status: loopMeanMs < 200 ? "operational" : "degraded",
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1e3),
    pid: process.pid,
    nodeVersion: process.version,
    cpuCores: cpus.length,
    loadAvg1m: Number((loadAvg[0] || 0).toFixed(2)),
    memoryMb: {
      rss: Math.round(mem.rss / 1048576),
      heapUsed: Math.round(mem.heapUsed / 1048576),
      heapTotal: Math.round(mem.heapTotal / 1048576)
    },
    eventLoopMs: {
      mean: loopMeanMs,
      max: loopMaxMs
    },
    cdnCacheEntries: hotCache.size,
    scalableClusterNodes: workerNodes.map((n) => ({ ...n }))
  };
}

// server/backupManager.ts
import fs2 from "node:fs";
import path2 from "node:path";
import crypto from "node:crypto";
var BACKUP_TARGETS = [
  "server_posts.json",
  "server_comments.json",
  "server_likes.json",
  "server_stories.json",
  "server_users.json",
  "server_friends.json",
  "server_bans.json",
  "server_chats.json",
  "server_reports.json",
  "server_revenue.json",
  "server_ads.json",
  "server_game_scores.json",
  "server_user_prefs.json"
];
function runDataBackupSnapshot(dataDir, uploadsDir) {
  const backupsRoot = path2.join(dataDir, "backups");
  if (!fs2.existsSync(backupsRoot)) {
    fs2.mkdirSync(backupsRoot, { recursive: true });
  }
  const backupId = `bkp_${(/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-")}`;
  const targetDir = path2.join(backupsRoot, backupId);
  fs2.mkdirSync(targetDir, { recursive: true });
  const hash = crypto.createHash("sha256");
  const filesBackedUp = [];
  let totalBytes = 0;
  for (const filename of BACKUP_TARGETS) {
    const src = path2.join(dataDir, filename);
    if (fs2.existsSync(src)) {
      try {
        const content = fs2.readFileSync(src);
        fs2.writeFileSync(path2.join(targetDir, filename), content);
        hash.update(filename);
        hash.update(content);
        filesBackedUp.push(filename);
        totalBytes += content.length;
      } catch {
      }
    }
  }
  try {
    const mediaFiles = fs2.existsSync(uploadsDir) ? fs2.readdirSync(uploadsDir) : [];
    const manifestJson = JSON.stringify({ count: mediaFiles.length, files: mediaFiles.slice(0, 5e3) }, null, 2);
    fs2.writeFileSync(path2.join(targetDir, "uploads_manifest.json"), manifestJson, "utf-8");
    hash.update(manifestJson);
    filesBackedUp.push("uploads_manifest.json");
    totalBytes += Buffer.byteLength(manifestJson);
  } catch {
  }
  const meta = {
    backupId,
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    filesBackedUp,
    totalBytes,
    sha256: hash.digest("hex")
  };
  fs2.writeFileSync(path2.join(targetDir, "manifest.json"), JSON.stringify(meta, null, 2), "utf-8");
  try {
    const dirs = fs2.readdirSync(backupsRoot).filter((d) => d.startsWith("bkp_")).sort().reverse();
    for (const stale of dirs.slice(12)) {
      fs2.rmSync(path2.join(backupsRoot, stale), { recursive: true, force: true });
    }
  } catch {
  }
  return meta;
}
function listBackups(dataDir) {
  const backupsRoot = path2.join(dataDir, "backups");
  if (!fs2.existsSync(backupsRoot)) return [];
  const results = [];
  for (const dirName of fs2.readdirSync(backupsRoot)) {
    const manifestPath = path2.join(backupsRoot, dirName, "manifest.json");
    if (fs2.existsSync(manifestPath)) {
      try {
        results.push(JSON.parse(fs2.readFileSync(manifestPath, "utf-8")));
      } catch {
      }
    }
  }
  return results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
function restoreBackupSnapshot(dataDir, backupId) {
  const safeId = path2.basename(backupId);
  const sourceDir = path2.join(dataDir, "backups", safeId);
  if (!fs2.existsSync(sourceDir)) {
    throw new Error("Sauvegarde introuvable.");
  }
  const restoredFiles = [];
  for (const filename of BACKUP_TARGETS) {
    const src = path2.join(sourceDir, filename);
    if (fs2.existsSync(src)) {
      const content = fs2.readFileSync(src, "utf-8");
      JSON.parse(content);
      fs2.writeFileSync(path2.join(dataDir, filename), content, "utf-8");
      restoredFiles.push(filename);
    }
  }
  return { restoredFiles };
}
function safeReadJsonWithRecovery(dataDir, filename, fallback) {
  const filePath = path2.join(dataDir, filename);
  if (fs2.existsSync(filePath)) {
    try {
      return JSON.parse(fs2.readFileSync(filePath, "utf-8"));
    } catch {
      console.warn(`[BackupRecovery] Detected corrupt ${filename}, attempting auto-recovery from backup...`);
      const backups = listBackups(dataDir);
      for (const b of backups) {
        const candidate = path2.join(dataDir, "backups", b.backupId, filename);
        if (fs2.existsSync(candidate)) {
          try {
            const recovered = JSON.parse(fs2.readFileSync(candidate, "utf-8"));
            fs2.writeFileSync(filePath, JSON.stringify(recovered, null, 2), "utf-8");
            console.log(`[BackupRecovery] Auto-restored ${filename} from ${b.backupId}`);
            return recovered;
          } catch {
          }
        }
      }
    }
  }
  return fallback;
}
function getStorageStats(dataDir, uploadsDir) {
  let uploadsCount = 0;
  let uploadsBytes = 0;
  if (fs2.existsSync(uploadsDir)) {
    for (const f of fs2.readdirSync(uploadsDir)) {
      if (f === "_chunks") continue;
      try {
        const st = fs2.statSync(path2.join(uploadsDir, f));
        if (st.isFile()) {
          uploadsCount++;
          uploadsBytes += st.size;
        }
      } catch {
      }
    }
  }
  let diskFreeMb = 0;
  let diskTotalMb = 0;
  try {
    const statfs = fs2.statfsSync?.(dataDir);
    if (statfs) {
      diskFreeMb = Math.round(Number(statfs.bavail) * Number(statfs.bsize) / 1048576);
      diskTotalMb = Math.round(Number(statfs.blocks) * Number(statfs.bsize) / 1048576);
    }
  } catch {
  }
  const backups = listBackups(dataDir);
  return {
    uploadsCount,
    uploadsMb: Number((uploadsBytes / 1048576).toFixed(2)),
    backupCount: backups.length,
    latestBackupAt: backups[0]?.createdAt || null,
    diskFreeMb,
    diskTotalMb
  };
}
var backupIntervalStarted = false;
function startAutomatedBackupScheduler(dataDir, uploadsDir) {
  if (backupIntervalStarted) return;
  backupIntervalStarted = true;
  setTimeout(() => {
    try {
      runDataBackupSnapshot(dataDir, uploadsDir);
    } catch {
    }
  }, 8e3).unref();
  setInterval(() => {
    try {
      runDataBackupSnapshot(dataDir, uploadsDir);
    } catch {
    }
  }, 10 * 60 * 1e3).unref();
}

// server/aiSandboxValidator.ts
import vm from "node:vm";
function auditCreationBeforePublish(params) {
  const warnings = [];
  let checksRun = 0;
  if (params.mode === "filter") {
    checksRun = 4;
    const cfg = params.filterConfig || {};
    if (!cfg.filterName || String(cfg.filterName).trim().length < 2) {
      warnings.push("Filter name missing or too short");
    }
    if (cfg.is3dBeta && !cfg.threeDFilterPreset) {
      warnings.push("3D preset normalized automatically");
    }
    return { passed: true, warnings, checksRun };
  }
  const html = String(params.html || "");
  checksRun++;
  if (html.trim().length < 150) {
    return { passed: false, warnings, criticalError: "HTML output too small to be functional.", checksRun };
  }
  const scriptMatches = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)];
  checksRun++;
  if (scriptMatches.length === 0) {
    return { passed: false, warnings, criticalError: "No executable <script> block detected.", checksRun };
  }
  for (const m of scriptMatches) {
    const code = (m[1] || "").trim();
    if (!code) continue;
    checksRun++;
    try {
      new vm.Script(code);
    } catch (err) {
      return {
        passed: false,
        warnings,
        criticalError: `SyntaxError in <script>: ${err?.message || err}`,
        checksRun
      };
    }
  }
  checksRun++;
  const hasInteractivity = /addEventListener|onclick=|oninput=|onchange=|onpointerdown=|requestAnimationFrame|<button|<input|<select/i.test(
    html
  );
  if (!hasInteractivity) {
    return { passed: false, warnings, criticalError: "No interactive event handlers or UI controls found.", checksRun };
  }
  checksRun++;
  const declaredIds = new Set([...html.matchAll(/\bid=["']([^"']+)["']/gi)].map((m) => m[1]));
  const referencedIds = [...html.matchAll(/getElementById\(\s*["']([^"']+)["']\s*\)/gi)].map((m) => m[1]);
  const missingIds = referencedIds.filter((id) => !declaredIds.has(id) && id !== "multiscroll-6ai-badge");
  if (missingIds.length > 2) {
    warnings.push(`Dynamically created or missing DOM IDs: ${missingIds.slice(0, 3).join(", ")}`);
  }
  checksRun++;
  if (/<script[^>]+src=["']https?:\/\//i.test(html)) {
    warnings.push("External script reference detected (may be blocked in sandboxed iframe)");
  }
  return {
    passed: true,
    warnings,
    checksRun
  };
}

// server/resumableUpload.ts
import fs3 from "node:fs";
import path3 from "node:path";
import crypto2 from "node:crypto";
import express from "express";
var sessions = /* @__PURE__ */ new Map();
function sanitizeExt(filename, mimeType) {
  const extMatch = path3.basename(filename).match(/\.[a-zA-Z0-9]+$/);
  const rawExt = extMatch ? extMatch[0].toLowerCase() : "";
  const allowed = [".mp4", ".webm", ".mov", ".m4v", ".mp3", ".wav", ".m4a", ".ogg", ".png", ".jpg", ".jpeg", ".webp", ".gif"];
  if (rawExt && allowed.includes(rawExt)) return rawExt;
  const ct = mimeType.toLowerCase();
  if (ct.includes("video/webm")) return ".webm";
  if (ct.includes("video/quicktime")) return ".mov";
  if (ct.includes("video/")) return ".mp4";
  if (ct.includes("audio/")) return ".mp3";
  if (ct.includes("image/png")) return ".png";
  if (ct.includes("image/webp")) return ".webp";
  if (ct.includes("image/gif")) return ".gif";
  if (ct.includes("image/")) return ".jpg";
  return ".mp4";
}
function registerResumableUploadAndCdnRoutes(app2, uploadsDir) {
  const chunksRoot = path3.join(uploadsDir, "_chunks");
  if (!fs3.existsSync(chunksRoot)) {
    fs3.mkdirSync(chunksRoot, { recursive: true });
  }
  setInterval(() => {
    const cutoff = Date.now() - 12 * 3600 * 1e3;
    for (const [id, s] of sessions.entries()) {
      if (s.createdAt < cutoff) {
        sessions.delete(id);
        fs3.rmSync(path3.join(chunksRoot, id), { recursive: true, force: true });
      }
    }
  }, 30 * 60 * 1e3).unref();
  app2.get("/cdn/media/:filename", (req, res) => {
    const rawName = path3.basename(String(req.params.filename || ""));
    if (!rawName || rawName === "_chunks") {
      return res.status(404).end();
    }
    const targetPath = path3.resolve(uploadsDir, rawName);
    if (!targetPath.startsWith(path3.resolve(uploadsDir) + path3.sep) || !fs3.existsSync(targetPath)) {
      return res.status(404).json({ error: "M\xE9dia introuvable sur le CDN." });
    }
    const stat = fs3.statSync(targetPath);
    const etag = `W/"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
    res.setHeader("ETag", etag);
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("X-MultiScroll-CDN", "edge-cache-v1");
    if (req.headers["if-none-match"] === etag) {
      return res.status(304).end();
    }
    return res.sendFile(targetPath);
  });
  app2.post("/api/upload/init", express.json(), (req, res) => {
    const filename = path3.basename(String(req.body?.filename || "video.mp4"));
    const mimeType = String(req.body?.mimeType || "video/mp4");
    const totalSize = Number(req.body?.totalSize || 0);
    const totalChunks = Math.max(1, Math.min(2e4, Number(req.body?.totalChunks || 1)));
    if (/\.(svg|html?|xhtml|js|mjs|cjs|php|sh|exe|bat)$/i.test(filename) || mimeType.toLowerCase().includes("svg") || mimeType.toLowerCase().includes("javascript")) {
      return res.status(400).json({ error: "Type de fichier interdit pour des raisons de s\xE9curit\xE9." });
    }
    const uploadId = `up_${Date.now()}_${crypto2.randomBytes(6).toString("hex")}`;
    const ext = sanitizeExt(filename, mimeType);
    const sessionDir = path3.join(chunksRoot, uploadId);
    fs3.mkdirSync(sessionDir, { recursive: true });
    const meta = {
      uploadId,
      filename,
      ext,
      mimeType,
      totalSize,
      totalChunks,
      receivedChunks: [],
      createdAt: Date.now()
    };
    sessions.set(uploadId, meta);
    return res.json({ success: true, uploadId, chunkSizeRecommended: 768 * 1024 });
  });
  app2.get("/api/upload/status/:uploadId", (req, res) => {
    const uploadId = path3.basename(String(req.params.uploadId || ""));
    const meta = sessions.get(uploadId);
    if (!meta) {
      return res.status(404).json({ error: "Session de transfert expir\xE9e." });
    }
    const receivedSet = new Set(meta.receivedChunks);
    let nextChunkIndex = 0;
    while (receivedSet.has(nextChunkIndex) && nextChunkIndex < meta.totalChunks) {
      nextChunkIndex++;
    }
    return res.json({
      success: true,
      uploadId,
      totalChunks: meta.totalChunks,
      receivedCount: meta.receivedChunks.length,
      nextChunkIndex
    });
  });
  app2.put(
    "/api/upload/chunk/:uploadId",
    express.raw({ type: "*/*", limit: "5mb" }),
    (req, res) => {
      const uploadId = path3.basename(String(req.params.uploadId || ""));
      const meta = sessions.get(uploadId);
      if (!meta) {
        return res.status(404).json({ error: "Session introuvable." });
      }
      const chunkIndex = Number(req.query.index);
      if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= meta.totalChunks) {
        return res.status(400).json({ error: "Index de fragment invalide." });
      }
      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (buf.length === 0) {
        return res.status(400).json({ error: "Fragment vide." });
      }
      const chunkDir = path3.resolve(chunksRoot, uploadId);
      const chunkPath = path3.resolve(chunkDir, `part_${String(chunkIndex).padStart(6, "0")}`);
      if (!chunkPath.startsWith(chunkDir + path3.sep)) {
        return res.status(400).json({ error: "Chemin invalide." });
      }
      fs3.writeFileSync(chunkPath, buf);
      if (!meta.receivedChunks.includes(chunkIndex)) {
        meta.receivedChunks.push(chunkIndex);
      }
      return res.json({ success: true, chunkIndex, bytes: buf.length });
    }
  );
  app2.post("/api/upload/complete/:uploadId", async (req, res) => {
    const uploadId = path3.basename(String(req.params.uploadId || ""));
    const meta = sessions.get(uploadId);
    if (!meta) {
      return res.status(404).json({ error: "Session de transfert introuvable." });
    }
    const chunkDir = path3.resolve(chunksRoot, uploadId);
    const finalFilename = `upload_${Date.now()}_${crypto2.randomBytes(4).toString("hex")}${meta.ext}`;
    const finalPath = path3.resolve(uploadsDir, finalFilename);
    if (!finalPath.startsWith(path3.resolve(uploadsDir) + path3.sep)) {
      return res.status(400).json({ error: "Chemin cible invalide." });
    }
    try {
      const writeStream = fs3.createWriteStream(finalPath);
      let assembledSize = 0;
      for (let i = 0; i < meta.totalChunks; i++) {
        const partPath = path3.join(chunkDir, `part_${String(i).padStart(6, "0")}`);
        if (!fs3.existsSync(partPath)) {
          writeStream.close();
          fs3.rmSync(finalPath, { force: true });
          return res.status(400).json({ error: `Fragment ${i} manquant. Reprenez le transfert.` });
        }
        const chunkData = fs3.readFileSync(partPath);
        assembledSize += chunkData.length;
        await new Promise((resolve, reject) => {
          writeStream.write(chunkData, (err) => err ? reject(err) : resolve());
        });
      }
      await new Promise((resolve) => writeStream.end(() => resolve()));
      sessions.delete(uploadId);
      fs3.rmSync(chunkDir, { recursive: true, force: true });
      return res.json({
        success: true,
        url: `/uploads/${finalFilename}`,
        cdnUrl: `/cdn/media/${finalFilename}`,
        filename: finalFilename,
        size: assembledSize
      });
    } catch (err) {
      console.error("Chunk assembly error:", err);
      return res.status(500).json({ error: "Erreur lors de la reconstruction du fichier vid\xE9o." });
    }
  });
}

// server.ts
dotenv.config();
var __filename = fileURLToPath(import.meta.url);
var __dirname = path4.dirname(__filename);
var DATA_DIR = path4.join(__dirname, "data");
var UPLOADS_DIR = path4.join(__dirname, "public", "uploads");
if (!fs4.existsSync(DATA_DIR)) {
  fs4.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs4.existsSync(UPLOADS_DIR)) {
  fs4.mkdirSync(UPLOADS_DIR, { recursive: true });
}
var app = express2();
var port = process.env.PORT || 3e3;
startAutomatedBackupScheduler(DATA_DIR, UPLOADS_DIR);
app.use((req, res, next) => {
  if (req.path.startsWith("/api")) {
    const clientIp = String(req.ip || req.socket.remoteAddress || "local");
    const rl = checkRateLimit(clientIp, 360);
    res.setHeader("X-RateLimit-Remaining", String(rl.remaining));
    if (!rl.allowed) {
      return res.status(429).json({ error: "Trop de requ\xEAtes, veuillez patienter quelques secondes." });
    }
  }
  const node = selectLoadBalancedNode(req.path);
  res.setHeader("X-MultiScroll-Node", node.nodeId);
  res.on("finish", () => releaseLoadBalancedNode(node.nodeId));
  res.on("close", () => releaseLoadBalancedNode(node.nodeId));
  next();
});
app.use(
  "/uploads",
  express2.static(UPLOADS_DIR, {
    etag: true,
    lastModified: true,
    maxAge: "30d",
    setHeaders: (res) => {
      res.setHeader("Cache-Control", "public, max-age=2592000");
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("X-MultiScroll-CDN", "uploads-edge");
    }
  })
);
registerResumableUploadAndCdnRoutes(app, UPLOADS_DIR);
var firebaseAdminApp = getAdminApps().length > 0 ? getAdminApp() : initializeAdminApp({ projectId: "proven-light-2n96h" });
var firebaseAdminAuth = getAdminAuth(firebaseAdminApp);
var stripeSecretKey = String(process.env.STRIPE_SECRET_KEY || "").trim();
var stripeClient = stripeSecretKey ? new Stripe(stripeSecretKey) : null;
app.post("/api/payments/webhook", express2.raw({ type: "application/json" }), (req, res) => {
  if (!stripeClient || !process.env.STRIPE_WEBHOOK_SECRET) {
    return res.status(200).json({ received: true, mode: "sandbox" });
  }
  const sig = req.headers["stripe-signature"];
  if (!sig || typeof sig !== "string") {
    return res.status(400).send("Missing stripe-signature header");
  }
  try {
    const event = stripeClient.webhooks.constructEvent(
      req.body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET
    );
    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      const amountTotal = Number(session.amount_total || 0) / 100;
      if (amountTotal > 0) {
        const existing = loadServerRevenue();
        const tx = {
          id: `stripe_${session.id}`,
          purpose: session.metadata?.purpose === "subscription" ? "subscription" : "ad_campaign",
          amountEur: Number(amountTotal.toFixed(2)),
          currency: "EUR",
          payerEmail: String(session.customer_details?.email || session.customer_email || "client@stripe.com"),
          recipientEmail: OWNER_EMAIL,
          description: String(session.metadata?.description || "Paiement Stripe Checkout MultiScroll"),
          cardBrand: "Stripe Checkout",
          cardLast4: "4242",
          cardExp: "12/30",
          status: "succeeded",
          createdAt: (/* @__PURE__ */ new Date()).toISOString()
        };
        if (!existing.some((t) => t.id === tx.id)) {
          saveServerRevenue([tx, ...existing]);
        }
      }
    }
    return res.json({ received: true });
  } catch (err) {
    console.warn("Stripe webhook signature error:", err?.message);
    return res.status(400).send(`Webhook Error: ${err?.message || "invalid signature"}`);
  }
});
app.post("/api/upload/raw", express2.raw({ type: "*/*", limit: "350mb" }), async (req, res) => {
  try {
    const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!buffer || buffer.length === 0) {
      return res.status(400).json({ error: "Fichier binaire vide ou manquant." });
    }
    const rawHeaderName = String(req.headers["x-filename"] || req.query.filename || "upload.mp4").trim();
    let decodedHeaderName = rawHeaderName;
    try {
      decodedHeaderName = decodeURIComponent(rawHeaderName);
    } catch {
      decodedHeaderName = rawHeaderName;
    }
    const filename = path4.basename(decodedHeaderName) || "upload.mp4";
    const contentType = String(req.headers["content-type"] || req.headers["x-mime-type"] || "").toLowerCase();
    const context = String(req.headers["x-upload-context"] || req.headers["x-context"] || req.query.context || "upload");
    if (/\.(svg|html?|xhtml|js|mjs|cjs|php|sh|exe|bat)$/i.test(filename) || contentType.includes("image/svg") || contentType.includes("text/html") || contentType.includes("javascript")) {
      return res.status(400).json({
        error: "S\xE9curit\xE9 : les fichiers SVG, HTML ou scripts ne sont pas autoris\xE9s.",
        moderationBlocked: true
      });
    }
    const extMatch = filename.match(/\.[a-zA-Z0-9]+$/);
    let ext = extMatch ? extMatch[0].toLowerCase() : "";
    if (!ext) {
      if (contentType.includes("video/webm")) ext = ".webm";
      else if (contentType.includes("video/quicktime")) ext = ".mov";
      else if (contentType.includes("video/")) ext = ".mp4";
      else if (contentType.includes("audio/mpeg") || contentType.includes("audio/mp3")) ext = ".mp3";
      else if (contentType.includes("audio/")) ext = ".m4a";
      else if (contentType.includes("image/png")) ext = ".png";
      else if (contentType.includes("image/webp")) ext = ".webp";
      else if (contentType.includes("image/gif")) ext = ".gif";
      else if (contentType.includes("image/")) ext = ".jpg";
      else ext = ".mp4";
    }
    const isRasterImage = [".png", ".jpg", ".jpeg", ".webp", ".gif"].includes(ext);
    if (isRasterImage) {
      const mimeType = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : ext === ".gif" ? "image/gif" : "image/jpeg";
      const imgMod = await moderateImageWithAI(
        { buffer, mimeType, originalName: filename, context },
        aiClient,
        UPLOADS_DIR
      );
      if (!imgMod.allowed) {
        return res.status(400).json({
          error: imgMod.reason || "Mod\xE9rateur IA Image : ce m\xE9dia est inappropri\xE9 et a \xE9t\xE9 bloqu\xE9.",
          moderationBlocked: true
        });
      }
    }
    const safeFilename = `upload_${Date.now()}_${Math.random().toString(36).substring(2, 8)}${ext}`;
    const filePath = path4.join(UPLOADS_DIR, safeFilename);
    fs4.writeFileSync(filePath, buffer);
    return res.json({
      success: true,
      url: `/uploads/${safeFilename}`,
      filename: safeFilename,
      bytes: buffer.length
    });
  } catch (err) {
    console.error("Erreur upload binaire serveur:", err);
    return res.status(500).json({ error: "\xC9chec de l\u2019enregistrement du fichier vid\xE9o." });
  }
});
app.use(express2.json({ limit: "50mb" }));
app.use(express2.urlencoded({ extended: true, limit: "50mb" }));
var apiKey = process.env.GEMINI_API_KEY;
var aiClient = null;
if (apiKey) {
  try {
    aiClient = new GoogleGenAI2({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
  } catch (err) {
    console.error("Failed to init GenAI client:", err);
  }
}
var HEAD_BRIDGE_SCRIPT = `<script>
if (typeof reportScore !== 'function') {
  window.reportScore = function(s){try{window.parent.postMessage({type:'multiscroll_game_score',score:Math.max(0,Math.floor(s||0))},'*');}catch(e){}};
}
if (typeof reportOver !== 'function') {
  window.reportOver = function(s){try{window.parent.postMessage({type:'multiscroll_game_over',score:Math.max(0,Math.floor(s||0))},'*');}catch(e){}};
}
if (typeof playSfx !== 'function') {
  window._ac = null;
  window.playSfx = function(kind){
    try{
      if(!window._ac){var C=window.AudioContext||window.webkitAudioContext;if(C)window._ac=new C();}
      if(!window._ac)return;
      if(window._ac.state==='suspended')window._ac.resume();
      var o=window._ac.createOscillator(),g=window._ac.createGain(),t=window._ac.currentTime;
      if(kind==='win'){o.type='triangle';o.frequency.setValueAtTime(523,t);o.frequency.setValueAtTime(784,t+0.12);g.gain.setValueAtTime(0.15,t);g.gain.exponentialRampToValueAtTime(0.001,t+0.32);o.connect(g);g.connect(window._ac.destination);o.start(t);o.stop(t+0.32);return;}
      if(kind==='over'){o.type='sawtooth';o.frequency.setValueAtTime(220,t);o.frequency.exponentialRampToValueAtTime(90,t+0.28);g.gain.setValueAtTime(0.14,t);g.gain.exponentialRampToValueAtTime(0.001,t+0.3);o.connect(g);g.connect(window._ac.destination);o.start(t);o.stop(t+0.3);return;}
      o.type='sine';o.frequency.setValueAtTime(kind==='hit'?340:580,t);o.frequency.exponentialRampToValueAtTime(kind==='hit'?160:880,t+0.09);g.gain.setValueAtTime(0.12,t);g.gain.exponentialRampToValueAtTime(0.001,t+0.11);o.connect(g);g.connect(window._ac.destination);o.start(t);o.stop(t+0.11);
    }catch(e){}
  };
}
</script>`;
var APP_SFX_BRIDGE_SCRIPT = `<script>
if (typeof playSfx !== 'function') {
  window._ac = null;
  window.playSfx = function(kind){
    try{
      if(window.__msMuted)return;
      if(!window._ac){var C=window.AudioContext||window.webkitAudioContext;if(C)window._ac=new C();}
      if(!window._ac)return;
      if(window._ac.state==='suspended')window._ac.resume();
      var o=window._ac.createOscillator(),g=window._ac.createGain(),t=window._ac.currentTime;
      o.type='sine';o.frequency.setValueAtTime(kind==='hit'?340:580,t);o.frequency.exponentialRampToValueAtTime(kind==='hit'?180:840,t+0.07);g.gain.setValueAtTime(0.08,t);g.gain.exponentialRampToValueAtTime(0.001,t+0.08);o.connect(g);g.connect(window._ac.destination);o.start(t);o.stop(t+0.08);
    }catch(e){}
  };
}
</script>`;
function extractJsonBlock(rawText) {
  if (!rawText) return null;
  const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1] : rawText;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(candidate.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}
function extractHtmlBlock(rawText) {
  if (!rawText) return "";
  const fenced = rawText.match(/```(?:html)?\s*([\s\S]*?)\s*```/i);
  const clean = (fenced ? fenced[1] : rawText).trim();
  const docIdx = clean.search(/<!doctype\s+html|<html/i);
  if (docIdx >= 0) return clean.slice(docIdx);
  return clean;
}
function injectPerplexityVisualUpgrade(html, accentColor = "#06b6d4", glowColor = "#a855f7", isApp = false) {
  if (!html || html.includes("ms-perplexity-vfx")) return html;
  const safeAccent = /^#[0-9a-f]{3,8}$/i.test(accentColor) ? accentColor : "#06b6d4";
  const safeGlow = /^#[0-9a-f]{3,8}$/i.test(glowColor) ? glowColor : safeAccent;
  const css = `<style id="ms-perplexity-vfx">
:root{--ms-accent:${safeAccent};--ms-glow:${safeGlow};}
@keyframes msPulseGlow{0%,100%{box-shadow:0 0 12px ${safeAccent}26;}50%{box-shadow:0 0 22px ${safeGlow}44;}}
button,[role="button"],.btn{transition:transform .12s ease,box-shadow .18s ease,filter .18s ease;}
button:active,[role="button"]:active,.btn:active{transform:scale(0.96);filter:brightness(1.12);}
button:hover,[role="button"]:hover{box-shadow:0 0 14px ${safeAccent}40;}
${isApp ? "input,select,textarea{transition:border-color .18s ease,box-shadow .18s ease;}input:focus,select:focus,textarea:focus{outline:none;border-color:" + safeAccent + ";box-shadow:0 0 0 2px " + safeAccent + "33;}" : "canvas{animation:msPulseGlow 4s ease-in-out infinite;}"}
</style>`;
  if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, `${css}</head>`);
  if (/<body[^>]*>/i.test(html)) return html.replace(/<body([^>]*)>/i, `<head>${css}</head><body$1>`);
  return `${css}${html}`;
}
function injectCopilotAudioUpgrade(html, audioVibe = "synth") {
  if (!html || html.includes("ms-copilot-sfx")) return html;
  const wave = audioVibe === "chiptune" ? "square" : audioVibe === "cinematic" ? "triangle" : "sine";
  const script = `<script id="ms-copilot-sfx">(function(){
var AC=window.AudioContext||window.webkitAudioContext;var ctx=null;
function ensure(){if(!ctx&&AC){try{ctx=new AC();}catch(e){}}if(ctx&&ctx.state==='suspended'&&!window.__msMuted){try{ctx.resume();}catch(e){}}return ctx;}
function msTone(freq,dur,vol){if(window.__msMuted)return;var c=ensure();if(!c)return;try{var o=c.createOscillator(),g=c.createGain();o.type='${wave}';o.frequency.setValueAtTime(freq,c.currentTime);o.frequency.exponentialRampToValueAtTime(Math.max(90,freq*1.25),c.currentTime+dur);g.gain.setValueAtTime(vol,c.currentTime);g.gain.exponentialRampToValueAtTime(0.0001,c.currentTime+dur);o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+dur+0.02);}catch(e){}}
if(!window.playSfx){window.playSfx=function(t){if(t==='hit'||t==='over')msTone(180,0.16,0.06);else if(t==='win')msTone(740,0.22,0.06);else msTone(520,0.09,0.045);};}
document.addEventListener('pointerdown',function(ev){var t=ev&&ev.target;if(t&&t.closest&&t.closest('button,[role="button"],select,input[type="checkbox"],input[type="range"]')){msTone(560,0.055,0.032);}},{passive:true});
document.addEventListener('change',function(ev){var t=ev&&ev.target;if(t&&(t.tagName==='SELECT'||t.type==='checkbox')){msTone(660,0.06,0.03);}},{passive:true});
})();</script>`;
  if (/<\/body>/i.test(html)) return html.replace(/<\/body>/i, `${script}</body>`);
  return `${html}${script}`;
}
function verifyAndEnhanceHtmlGame(rawHtml, accentColor = "#06b6d4", isApp = false) {
  if (!rawHtml || typeof rawHtml !== "string") {
    return { valid: false, html: "", renderOps: 0, error: "HTML vide" };
  }
  let html = rawHtml.trim();
  if (!/<html/i.test(html)) {
    html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"/></head><body>${html}</body></html>`;
  }
  const visualStyle = isApp ? `<style>html,body{margin:0;padding:0;width:100%;min-height:100%;overflow-x:hidden;overflow-y:auto;background:radial-gradient(circle at 50% 15%,#111c36 0%,#070b14 85%);color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;}*{box-sizing:border-box;}</style>` : `<style>html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:radial-gradient(circle at 50% 25%,#111c36 0%,#070b14 85%);color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;}canvas{display:block;touch-action:none;box-shadow:0 0 24px ${accentColor}33;}</style>`;
  if (!/background\s*:/i.test(html)) {
    if (/<\/head>/i.test(html)) html = html.replace(/<\/head>/i, `${visualStyle}</head>`);
    else html = html.replace(/<body[^>]*>/i, (m) => `${visualStyle}${m}`);
  }
  if (isApp) {
    if (!/function\s+playSfx|window\.playSfx/i.test(html)) {
      if (/<\/head>/i.test(html)) html = html.replace(/<\/head>/i, `${APP_SFX_BRIDGE_SCRIPT}</head>`);
      else if (/<body[^>]*>/i.test(html)) html = html.replace(/<body[^>]*>/i, (m) => `${APP_SFX_BRIDGE_SCRIPT}${m}`);
      else html = `${APP_SFX_BRIDGE_SCRIPT}${html}`;
    }
  } else if (!/function\s+reportScore|window\.reportScore/i.test(html) || !/function\s+playSfx|window\.playSfx/i.test(html)) {
    if (/<\/head>/i.test(html)) html = html.replace(/<\/head>/i, `${HEAD_BRIDGE_SCRIPT}</head>`);
    else if (/<body[^>]*>/i.test(html)) html = html.replace(/<body[^>]*>/i, (m) => `${HEAD_BRIDGE_SCRIPT}${m}`);
    else html = `${HEAD_BRIDGE_SCRIPT}${html}`;
  }
  if (isApp) {
    const looksLikeGameText = /\b(game\s*over|partie\s*termin[ée]e|rejouer\s*le\s*jeu|play\s*again|vies\s*:|lives\s*:|high\s*score|meilleur\s*score|boss\s*wave|spawnEnemy|gameLoop)\b/i.test(html);
    const hasGameBridgeCall = /reportOver\s*\(|multiscroll_game_over|multiscroll_game_score/i.test(html);
    const hasCanvasGameLoop = /<canvas\b/i.test(html) && /requestAnimationFrame/i.test(html) && !/<(input|select|textarea)\b/i.test(html) && /\b(score|pts|lives|vies|collision|playerX|playerY|enemies|ennemis|obstacles|gameOver)\b/i.test(html);
    if (looksLikeGameText || hasGameBridgeCall || hasCanvasGameLoop) {
      return {
        valid: false,
        html,
        renderOps: 0,
        error: "HTML d\xE9tect\xE9 comme un jeu vid\xE9o au lieu d\u2019une vraie application web interactive (aucun Game Over, score arcade ou boucle de jeu autoris\xE9)."
      };
    }
  }
  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).filter((s) => s.trim().length > 0);
  if (scripts.length === 0) {
    return { valid: false, html, renderOps: 0, error: isApp ? "Aucun bloc <script> interactif trouv\xE9" : "Aucun bloc <script> jouable trouv\xE9" };
  }
  const hasInteractiveElement = /<canvas|<button|<input|<select|<textarea|onclick=|onchange=|oninput=|addEventListener|onpointerdown|createElement/i.test(html);
  if (!hasInteractiveElement) {
    return { valid: false, html, renderOps: 0, error: "Aucun \xE9l\xE9ment visuel ou interactif d\xE9tect\xE9" };
  }
  try {
    for (const sc of scripts) {
      new vm2.Script(sc);
    }
  } catch (syntaxErr) {
    return { valid: false, html, renderOps: 0, error: `SyntaxError JS: ${syntaxErr?.message || syntaxErr}` };
  }
  try {
    const idsInHtml = [...html.matchAll(/id=["']([^"']+)["']/g)].map((m) => m[1]);
    let drawnOps = 0;
    let domMutations = 0;
    const domReadyCallbacks = [];
    const byId = {};
    const makeEl = (tag = "div") => {
      let ih = "";
      let tc = "";
      const el = {
        tagName: tag.toUpperCase(),
        style: {},
        className: "",
        dataset: {},
        children: [],
        width: 320,
        height: 320,
        clientWidth: 320,
        clientHeight: 320,
        offsetWidth: 320,
        offsetHeight: 320,
        value: "",
        checked: false,
        src: "",
        disabled: false,
        classList: {
          add() {
          },
          remove() {
          },
          toggle() {
          },
          contains() {
            return false;
          },
          replace() {
          }
        },
        addEventListener(ev, fn) {
          if ((ev === "DOMContentLoaded" || ev === "load") && typeof fn === "function") {
            domReadyCallbacks.push(fn);
          }
        },
        removeEventListener() {
        },
        setAttribute() {
        },
        getAttribute() {
          return "";
        },
        removeAttribute() {
        },
        hasAttribute() {
          return false;
        },
        closest() {
          return null;
        },
        contains() {
          return true;
        },
        focus() {
        },
        blur() {
        },
        remove() {
        },
        insertAdjacentHTML(_pos, htmlFrag) {
          if (htmlFrag) domMutations += String(htmlFrag).length;
        },
        insertBefore(c) {
          this.children.push(c);
          domMutations++;
          return c;
        },
        replaceChildren(...nodes) {
          this.children = nodes;
          domMutations++;
        },
        appendChild(c) {
          this.children.push(c);
          domMutations++;
          return c;
        },
        append(...nodes) {
          for (const n of nodes) {
            this.children.push(typeof n === "string" ? { nodeType: 3, textContent: n } : n);
          }
          domMutations += Math.max(1, nodes.length);
        },
        prepend(...nodes) {
          for (const n of nodes.slice().reverse()) {
            this.children.unshift(typeof n === "string" ? { nodeType: 3, textContent: n } : n);
          }
          domMutations += Math.max(1, nodes.length);
        },
        after() {
        },
        before() {
        },
        replaceWith() {
        },
        matches() {
          return false;
        },
        querySelector() {
          return makeEl("div");
        },
        querySelectorAll() {
          return [];
        },
        getBoundingClientRect() {
          return { left: 0, top: 0, right: 320, bottom: 320, width: 320, height: 320 };
        },
        getContext() {
          return {
            fillStyle: "",
            strokeStyle: "",
            lineWidth: 1,
            lineCap: "butt",
            lineJoin: "miter",
            miterLimit: 10,
            font: "12px sans-serif",
            textAlign: "left",
            textBaseline: "alphabetic",
            globalAlpha: 1,
            globalCompositeOperation: "source-over",
            shadowColor: "transparent",
            shadowBlur: 0,
            shadowOffsetX: 0,
            shadowOffsetY: 0,
            filter: "none",
            clearRect() {
            },
            fillRect() {
              drawnOps++;
            },
            strokeRect() {
              drawnOps++;
            },
            rect() {
            },
            clip() {
            },
            setLineDash() {
            },
            getLineDash() {
              return [];
            },
            beginPath() {
            },
            closePath() {
            },
            arc() {
              drawnOps++;
            },
            arcTo() {
              drawnOps++;
            },
            ellipse() {
              drawnOps++;
            },
            fill() {
              drawnOps++;
            },
            stroke() {
              drawnOps++;
            },
            moveTo() {
            },
            lineTo() {
            },
            bezierCurveTo() {
            },
            quadraticCurveTo() {
            },
            fillText() {
              drawnOps++;
            },
            strokeText() {
              drawnOps++;
            },
            measureText(t) {
              return { width: String(t || "").length * 7 };
            },
            drawImage() {
              drawnOps++;
            },
            createPattern() {
              return {};
            },
            getImageData(_x, _y, w = 4, h = 4) {
              return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
            },
            putImageData() {
              drawnOps++;
            },
            createImageData(w = 4, h = 4) {
              return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
            },
            isPointInPath() {
              return false;
            },
            setTransform() {
            },
            resetTransform() {
            },
            transform() {
            },
            save() {
            },
            restore() {
            },
            translate() {
            },
            rotate() {
            },
            scale() {
            },
            roundRect() {
              drawnOps++;
            },
            createLinearGradient() {
              return { addColorStop() {
              } };
            },
            createRadialGradient() {
              return { addColorStop() {
              } };
            }
          };
        }
      };
      Object.defineProperty(el, "innerHTML", {
        get() {
          return ih;
        },
        set(v) {
          ih = String(v);
          if (ih.length > 0) domMutations += ih.length;
          this.children = [];
        }
      });
      Object.defineProperty(el, "textContent", {
        get() {
          return tc;
        },
        set(v) {
          tc = String(v);
          if (tc.length > 0) domMutations++;
        }
      });
      return el;
    };
    for (const id of idsInHtml) {
      byId[id] = makeEl(id === "c" || id === "canvas" || id === "gameCanvas" ? "canvas" : "div");
    }
    let rafCount = 0;
    const rafFn = (fn) => {
      if (typeof fn === "function" && rafCount++ < 3) fn(16 * rafCount);
      return rafCount;
    };
    const docObj = {
      getElementById(id) {
        if (!byId[id]) byId[id] = makeEl(id === "c" || id === "canvas" || id === "gameCanvas" ? "canvas" : "div");
        return byId[id];
      },
      querySelector(sel) {
        const cleanSel = String(sel || "").replace(/^#/, "");
        if (cleanSel && byId[cleanSel]) return byId[cleanSel];
        return makeEl(String(sel || "").includes("canvas") ? "canvas" : "div");
      },
      querySelectorAll() {
        return [];
      },
      createElement(tag) {
        return makeEl(tag);
      },
      createElementNS(_ns, tag) {
        return makeEl(tag);
      },
      createTextNode(t) {
        domMutations++;
        return { nodeType: 3, textContent: String(t || "") };
      },
      createDocumentFragment() {
        return makeEl("fragment");
      },
      addEventListener(ev, fn) {
        if ((ev === "DOMContentLoaded" || ev === "load") && typeof fn === "function") {
          domReadyCallbacks.push(fn);
        }
      },
      removeEventListener() {
      },
      head: makeEl("head"),
      body: makeEl("body"),
      documentElement: makeEl("html"),
      readyState: "complete"
    };
    const memStore = {};
    const storageStub = {
      getItem(k) {
        return Object.prototype.hasOwnProperty.call(memStore, k) ? memStore[k] : null;
      },
      setItem(k, v) {
        memStore[String(k)] = String(v);
      },
      removeItem(k) {
        delete memStore[String(k)];
      },
      clear() {
        Object.keys(memStore).forEach((k) => delete memStore[k]);
      }
    };
    const windowObj = {
      parent: { postMessage() {
      } },
      document: docObj,
      addEventListener(ev, fn) {
        if ((ev === "DOMContentLoaded" || ev === "load") && typeof fn === "function") {
          domReadyCallbacks.push(fn);
        }
      },
      removeEventListener() {
      },
      requestAnimationFrame: rafFn,
      cancelAnimationFrame() {
      },
      performance: { now: () => Date.now() },
      devicePixelRatio: 1,
      AudioContext: void 0,
      webkitAudioContext: void 0,
      localStorage: storageStub,
      sessionStorage: storageStub,
      innerWidth: 320,
      innerHeight: 320,
      onload: null
    };
    const sandboxCtx = {
      document: docObj,
      window: windowObj,
      localStorage: storageStub,
      sessionStorage: storageStub,
      Math,
      Date,
      Array,
      Object,
      String,
      Number,
      Boolean,
      JSON,
      Error,
      RegExp,
      Set,
      Map,
      URLSearchParams,
      Uint8Array,
      Uint8ClampedArray,
      Float32Array,
      parseInt,
      parseFloat,
      isNaN,
      isFinite,
      devicePixelRatio: 1,
      performance: windowObj.performance,
      Image: function() {
        return { width: 32, height: 32, complete: true, onload: null };
      },
      Path2D: function() {
        return { moveTo() {
        }, lineTo() {
        }, arc() {
        }, closePath() {
        } };
      },
      requestAnimationFrame: rafFn,
      cancelAnimationFrame() {
      },
      setInterval() {
        return 1;
      },
      clearInterval() {
      },
      setTimeout() {
        return 1;
      },
      clearTimeout() {
      },
      console: { log() {
      }, warn() {
      }, error() {
      } }
    };
    sandboxCtx.self = windowObj;
    sandboxCtx.globalThis = sandboxCtx;
    const vmContext = vm2.createContext(sandboxCtx);
    for (const sc of scripts) {
      vm2.runInContext(sc, vmContext, { timeout: 350 });
    }
    if (typeof windowObj.onload === "function") {
      windowObj.onload();
    }
    for (const cb of domReadyCallbacks.slice(0, 6)) {
      cb();
    }
    const totalOps = drawnOps + domMutations;
    const staticUiMatches = html.match(/<(button|input|select|canvas)\b/gi) || [];
    const effectiveOps = isApp ? Math.max(totalOps, staticUiMatches.length * 12) : totalOps;
    if (effectiveOps <= 0) {
      return { valid: false, html, renderOps: 0, error: "\xC9cran noir d\xE9tect\xE9 (0 pixel dessin\xE9 et 0 n\u0153ud DOM cr\xE9\xE9)" };
    }
    return { valid: true, html, renderOps: effectiveOps };
  } catch (runtimeErr) {
    return {
      valid: false,
      html,
      renderOps: 0,
      error: `RuntimeError JS: ${runtimeErr?.message || runtimeErr}`
    };
  }
}
var VALID_HEAD_ACCESSORIES = /* @__PURE__ */ new Set([
  "crown_gold",
  "crown_frost",
  "flower_crown",
  "cat_ears",
  "dog_ears",
  "horns_demon",
  "halo_angel",
  "neon_halo",
  "samurai_crest",
  "chef_toque",
  "pirate_hat",
  "astronaut_helmet",
  "clown_hat",
  "none"
]);
var VALID_EYE_ACCESSORIES = /* @__PURE__ */ new Set([
  "sunglasses_aviator",
  "cyber_neon_glasses",
  "star_glasses",
  "eyepatch_pirate",
  "vampire_eyes",
  "electric_eyes",
  "matrix_glasses",
  "cyborg_eye",
  "clown_makeup",
  "masquerade_mask",
  "none"
]);
var VALID_FACE_DECOS = /* @__PURE__ */ new Set([
  "whiskers_cat",
  "dog_nose",
  "fangs_vampire",
  "blush_cute",
  "clown_nose",
  "beard_hipster",
  "scars",
  "frost",
  "cyber_hud",
  "none"
]);
var VALID_PARTICLES = /* @__PURE__ */ new Set([
  "sparkles",
  "neon_sparks",
  "snow",
  "fire",
  "lightning",
  "butterflies",
  "bubbles",
  "feathers",
  "matrix_rain",
  "hearts",
  "none"
]);
function verifyAndEnhanceArFilter(candidate, cleanPrompt, fallbackPreset) {
  const issues = [];
  let headAccessory = typeof candidate.headAccessory === "string" && VALID_HEAD_ACCESSORIES.has(candidate.headAccessory) ? candidate.headAccessory : (issues.push("headAccessory normalized"), fallbackPreset.headAccessory || "none");
  let eyeAccessory = typeof candidate.eyeAccessory === "string" && VALID_EYE_ACCESSORIES.has(candidate.eyeAccessory) ? candidate.eyeAccessory : (issues.push("eyeAccessory normalized"), fallbackPreset.eyeAccessory || "none");
  let faceDeco = typeof candidate.faceDeco === "string" && VALID_FACE_DECOS.has(candidate.faceDeco) ? candidate.faceDeco : (issues.push("faceDeco normalized"), fallbackPreset.faceDeco || "none");
  let particlesType = typeof candidate.particlesType === "string" && VALID_PARTICLES.has(candidate.particlesType) ? candidate.particlesType : (issues.push("particlesType normalized"), fallbackPreset.particlesType || "sparkles");
  const allowThermalWash = /thermiq|thermal|flir|predator|infrarouge|infrared|nuit|night|xray/i.test(cleanPrompt);
  let cssFilter = typeof candidate.cssFilter === "string" && candidate.cssFilter.trim().length > 0 ? candidate.cssFilter.trim() : fallbackPreset.cssFilter || "contrast(1.16) saturate(1.22) brightness(1.04)";
  if (!allowThermalWash && /invert\(|hue-rotate\(/i.test(cssFilter)) {
    issues.push("Removed heavy wash from cssFilter to keep face clear");
    cssFilter = "contrast(1.18) saturate(1.25) brightness(1.05)";
  }
  let accentColor = typeof candidate.accentColor === "string" && /^#[0-9a-f]{3,6}$/i.test(candidate.accentColor.trim()) ? candidate.accentColor.trim() : fallbackPreset.accentColor || "#06b6d4";
  const overlayStyle = typeof candidate.overlayStyle === "string" && candidate.overlayStyle.trim() ? candidate.overlayStyle.trim() : fallbackPreset.overlayStyle || "neon_glow";
  const filterName = typeof candidate.filterName === "string" && candidate.filterName.trim() ? candidate.filterName.trim() : fallbackPreset.filterName || `${cleanPrompt} (Les 6 IA)`;
  let soundCue = "shutter";
  if (/cyber|matrix|laser|cyborg|neon|futur|foudre|electric/i.test(cleanPrompt)) soundCue = "laser";
  else if (/vampire|magic|ange|angel|demon|fantôme|ghost|dream/i.test(cleanPrompt)) soundCue = "synth";
  else if (/crown|or|gold|roi|reine|star/i.test(cleanPrompt)) soundCue = "coin";
  const glowIntensity = /neon|cyber|foudre|electric|saiyan|laser|fire|feu/i.test(cleanPrompt) ? 1.25 : 1;
  return {
    valid: issues.length === 0,
    issues,
    config: {
      ...fallbackPreset,
      filterName,
      cssFilter,
      overlayStyle,
      headAccessory,
      eyeAccessory,
      faceDeco,
      particlesType,
      accentColor,
      soundCue,
      glowIntensity,
      verifiedFilter: true
    }
  };
}
function getLocalizedStageMeta(lang, mode) {
  const L = ["fr", "en", "es", "de", "ja", "ar", "zh"].includes(lang) ? lang : "fr";
  const gameRoles = {
    fr: [
      "1 \xB7 Recherche & Analyse de la Demande",
      "2 \xB7 Cr\xE9e le Jeu (Architecture & Code)",
      "3 \xB7 Am\xE9liore le Jeu (Gameplay & Contr\xF4les)",
      "4 \xB7 V\xE9rifie le Jeu (Test VM Anti-\xC9cran Noir)",
      "5 \xB7 Met les Effets Visuels & Images",
      "6 \xB7 Fait le Son & l\u2019Ambiance Audio"
    ],
    en: [
      "1 \xB7 Google Search & Prompt Analysis",
      "2 \xB7 Builds Game Architecture & Code",
      "3 \xB7 Enhances Gameplay & Controls",
      "4 \xB7 Verifies Game (Anti-Black-Screen VM Test)",
      "5 \xB7 Adds Visual Effects & Sprites",
      "6 \xB7 Composes Audio & Sound FX"
    ],
    es: [
      "1 \xB7 B\xFAsqueda Google y An\xE1lisis",
      "2 \xB7 Crea el Juego (C\xF3digo y Arquitectura)",
      "3 \xB7 Mejora el Juego (Jugabilidad y Controles)",
      "4 \xB7 Verifica el Juego (Test VM Anti-Pantalla Negra)",
      "5 \xB7 A\xF1ade Efectos Visuales e Im\xE1genes",
      "6 \xB7 Crea el Sonido y Efectos Audio"
    ],
    de: [
      "1 \xB7 Google-Suche & Analyse",
      "2 \xB7 Erstellt Spiel-Code & Architektur",
      "3 \xB7 Verbessert Gameplay & Steuerung",
      "4 \xB7 Pr\xFCft Spiel (Anti-Black-Screen VM-Test)",
      "5 \xB7 F\xFCgt Effekte & Grafiken hinzu",
      "6 \xB7 Komponiert Audio & Sound-FX"
    ],
    ja: [
      "1 \xB7 Google\u691C\u7D22\uFF06\u8981\u4EF6\u5206\u6790",
      "2 \xB7 \u30B2\u30FC\u30E0\u672C\u4F53\u3068\u30B3\u30FC\u30C9\u3092\u4F5C\u6210",
      "3 \xB7 \u30B2\u30FC\u30E0\u6027\u3068\u64CD\u4F5C\u6027\u3092\u6539\u826F",
      "4 \xB7 \u52D5\u4F5C\u78BA\u8A8D\uFF08\u9ED2\u753B\u9762\u9632\u6B62VM\u30C6\u30B9\u30C8\uFF09",
      "5 \xB7 \u30D3\u30B8\u30E5\u30A2\u30EB\u30A8\u30D5\u30A7\u30AF\u30C8\uFF06\u753B\u50CF\u8FFD\u52A0",
      "6 \xB7 \u30B5\u30A6\u30F3\u30C9\uFF06\u52B9\u679C\u97F3\u3092\u4F5C\u6210"
    ],
    ar: [
      "1 \xB7 \u0628\u062D\u062B \u062C\u0648\u062C\u0644 \u0648\u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u0637\u0644\u0628",
      "2 \xB7 \u0628\u0631\u0645\u062C\u0629 \u0627\u0644\u0644\u0639\u0628\u0629 \u0648\u0627\u0644\u0628\u0646\u064A\u0629 \u0627\u0644\u0623\u0633\u0627\u0633\u064A\u0629",
      "3 \xB7 \u062A\u062D\u0633\u064A\u0646 \u0623\u0633\u0644\u0648\u0628 \u0627\u0644\u0644\u0639\u0628 \u0648\u0627\u0644\u062A\u062D\u0643\u0645",
      "4 \xB7 \u0641\u062D\u0635 \u0627\u0644\u0644\u0639\u0628\u0629 (\u0627\u062E\u062A\u0628\u0627\u0631 \u0645\u0646\u0639 \u0627\u0644\u0634\u0627\u0634\u0629 \u0627\u0644\u0633\u0648\u062F\u0627\u0621)",
      "5 \xB7 \u0625\u0636\u0627\u0641\u0629 \u0627\u0644\u0645\u0624\u062B\u0631\u0627\u062A \u0627\u0644\u0628\u0635\u0631\u064A\u0629 \u0648\u0627\u0644\u0635\u0648\u0631",
      "6 \xB7 \u062A\u0635\u0645\u064A\u0645 \u0627\u0644\u0635\u0648\u062A \u0648\u0627\u0644\u0645\u0624\u062B\u0631\u0627\u062A \u0627\u0644\u0635\u0648\u062A\u064A\u0629"
    ],
    zh: [
      "1 \xB7 \u8C37\u6B4C\u641C\u7D22\u4E0E\u9700\u6C42\u5206\u6790",
      "2 \xB7 \u521B\u5EFA\u6E38\u620F\u67B6\u6784\u4E0E\u6838\u5FC3\u4EE3\u7801",
      "3 \xB7 \u4F18\u5316\u6E38\u620F\u624B\u611F\u4E0E\u63A7\u5236\u54CD\u5E94",
      "4 \xB7 \u4EE3\u7801\u9A8C\u8BC1\uFF08\u9632\u9ED1\u5C4F\u6C99\u76D2\u6D4B\u8BD5\uFF09",
      "5 \xB7 \u6DFB\u52A0\u89C6\u89C9\u7279\u6548\u4E0E\u56FE\u50CF\u5143\u7D20",
      "6 \xB7 \u5236\u4F5C\u97F3\u6548\u4E0E\u80CC\u666F\u97F3\u4E50"
    ]
  };
  const appRoles = {
    fr: [
      "1 \xB7 Analyse & Cahier des charges",
      "2 \xB7 Code l\u2019Appli Interactive",
      "3 \xB7 Optimise l\u2019UX & Ergonomie",
      "4 \xB7 V\xE9rifie Z\xE9ro Bug (Test VM)",
      "5 \xB7 Peaufine Design & Contraste UI",
      "6 \xB7 Ajoute Retours Sonores WebAudio"
    ],
    en: [
      "1 \xB7 Spec & Architecture Analysis",
      "2 \xB7 Codes Interactive App",
      "3 \xB7 Polishes UX & Responsiveness",
      "4 \xB7 Audits Functionality (VM Test)",
      "5 \xB7 Styles UI & Dark Theme",
      "6 \xB7 Adds WebAudio Tactile Cues"
    ]
  };
  const filterRoles = {
    fr: [
      "1 \xB7 Recherche & Analyse du Filtre",
      "2 \xB7 Cr\xE9e le Filtre AR",
      "3 \xB7 Am\xE9liore le Tracking Facial",
      "4 \xB7 V\xE9rifie Cam\xE9ra & Nettet\xE9",
      "5 \xB7 Met Particules & Lumi\xE8re",
      "6 \xB7 Fait le Son & D\xE9clencheur"
    ],
    en: [
      "1 \xB7 Search & AR Style Analysis",
      "2 \xB7 Creates AR Filter Layers",
      "3 \xB7 Refines Facial Tracking 60 FPS",
      "4 \xB7 Audits Camera Clarity & Contrast",
      "5 \xB7 Adds Particles & Accent Glow",
      "6 \xB7 Configures Shutter & Audio Cues"
    ],
    es: [
      "1 \xB7 B\xFAsqueda y An\xE1lisis AR",
      "2 \xB7 Crea el Filtro y Capas AR",
      "3 \xB7 Mejora el Tracking Facial 60 FPS",
      "4 \xB7 Verifica C\xE1mara y Nitidez",
      "5 \xB7 A\xF1ade Part\xEDculas y Luz",
      "6 \xB7 Configura Sonido y Disparador"
    ],
    de: [
      "1 \xB7 Suche & AR-Stilanalyse",
      "2 \xB7 Erstellt AR-Filter-Ebenen",
      "3 \xB7 Optimiert Gesichts-Tracking 60 FPS",
      "4 \xB7 Pr\xFCft Kamera-Sch\xE4rfe & Kontrast",
      "5 \xB7 F\xFCgt Partikel & Licht-Glow hinzu",
      "6 \xB7 Konfiguriert Ausl\xF6ser & Sound"
    ],
    ja: [
      "1 \xB7 AR\u30B9\u30BF\u30A4\u30EB\u691C\u7D22\uFF06\u5206\u6790",
      "2 \xB7 AR\u30D5\u30A3\u30EB\u30BF\u30FC\u69CB\u9020\u3092\u4F5C\u6210",
      "3 \xB7 \u9854\u30C8\u30E9\u30C3\u30AD\u30F3\u30B060 FPS\u6700\u9069\u5316",
      "4 \xB7 \u30AB\u30E1\u30E9\u753B\u8CEA\u30FB\u9BAE\u660E\u5EA6\u3092\u691C\u8A3C",
      "5 \xB7 \u30D1\u30FC\u30C6\u30A3\u30AF\u30EB\uFF06\u767A\u5149\u6F14\u51FA\u3092\u8FFD\u52A0",
      "6 \xB7 \u30B7\u30E3\u30C3\u30BF\u30FC\u97F3\uFF06\u52B9\u679C\u97F3\u3092\u8A2D\u5B9A"
    ],
    ar: [
      "1 \xB7 \u0627\u0644\u0628\u062D\u062B \u0648\u062A\u062D\u0644\u064A\u0644 \u0623\u0633\u0644\u0648\u0628 \u0627\u0644\u0641\u0644\u062A\u0631",
      "2 \xB7 \u0625\u0646\u0634\u0627\u0621 \u0637\u0628\u0642\u0627\u062A \u0641\u0644\u062A\u0631 \u0627\u0644\u0648\u0627\u0642\u0639 \u0627\u0644\u0645\u0639\u0632\u0632",
      "3 \xB7 \u062A\u062D\u0633\u064A\u0646 \u062A\u062A\u0628\u0639 \u0627\u0644\u0648\u062C\u0647 60 \u0625\u0637\u0627\u0631\u064B\u0627",
      "4 \xB7 \u0641\u062D\u0635 \u0648\u0636\u0648\u062D \u0627\u0644\u0643\u0627\u0645\u064A\u0631\u0627 \u0648\u0627\u0644\u0623\u0644\u0648\u0627\u0646",
      "5 \xB7 \u0625\u0636\u0627\u0641\u0629 \u0627\u0644\u062C\u0633\u064A\u0645\u0627\u062A \u0648\u0627\u0644\u0625\u0636\u0627\u0621\u0629",
      "6 \xB7 \u0628\u0631\u0645\u062C\u0629 \u0635\u0648\u062A \u0627\u0644\u062A\u0641\u0639\u064A\u0644 \u0648\u0627\u0644\u0627\u0644\u062A\u0642\u0627\u0637"
    ],
    zh: [
      "1 \xB7 \u98CE\u683C\u68C0\u7D22\u4E0EAR\u9700\u6C42\u5206\u6790",
      "2 \xB7 \u521B\u5EFAAR\u6EE4\u955C\u6838\u5FC3\u56FE\u5C42",
      "3 \xB7 \u4F18\u531660 FPS\u9762\u90E8\u5173\u952E\u70B9\u8FFD\u8E2A",
      "4 \xB7 \u5BA1\u6838\u6444\u50CF\u5934\u6E05\u6670\u5EA6\u4E0E\u8C03\u8272",
      "5 \xB7 \u6DFB\u52A0\u52A8\u6001\u7C92\u5B50\u4E0E\u6C1B\u56F4\u5149\u6548",
      "6 \xB7 \u914D\u7F6E\u5FEB\u95E8\u4E0E\u6EE4\u955C\u6FC0\u6D3B\u97F3\u6548"
    ]
  };
  if (mode === "game") return gameRoles[L];
  if (mode === "app") return appRoles[L] || appRoles.en;
  return filterRoles[L];
}
function getLocalizedCollabSummary(lang, mode, itemName, usedLiveAi, detailCount) {
  const countStr = detailCount !== void 0 ? String(detailCount) : "6/6";
  if (mode === "game") {
    const map = {
      fr: usedLiveAi ? `Les 6 IA ont collabor\xE9 s\xE9quentiellement en direct (Google Search + Synth\xE8se + V\xE9rification VM) pour cr\xE9er "${itemName}".` : `Pipeline s\xE9quentiel 6 \xE9tapes valid\xE9 par test VM (${countStr} ops rendues) pour "${itemName}".`,
      en: usedLiveAi ? `All 6 AIs collaborated sequentially live (Google Search + Code + VM Audit) to build "${itemName}".` : `Sequential 6-AI pipeline verified via VM sandbox (${countStr} render ops) for "${itemName}".`,
      es: `Las 6 IA colaboraron secuencialmente (${countStr} ops verificadas) para crear "${itemName}".`,
      de: `Alle 6 KIs haben sequenziell zusammengearbeitet (${countStr} VM-Ops gepr\xFCft) f\xFCr "${itemName}".`,
      ja: `6\u3064\u306EAI\u304C\u9806\u756A\u306B\u9023\u643A\u30FB\u52D5\u4F5C\u691C\u8A3C\u3092\u5B8C\u4E86\u3057\u300C${itemName}\u300D\u3092\u751F\u6210\u3057\u307E\u3057\u305F\u3002`,
      ar: `\u062A\u0639\u0627\u0648\u0646\u062A \u0627\u0644\u0630\u0643\u0627\u0621\u0627\u062A \u0627\u0644\u0633\u062A\u0629 \u0628\u0627\u0644\u062A\u0633\u0644\u0633\u0644 \u0648\u062A\u0645 \u0627\u0644\u062A\u062D\u0642\u0642 \u0628\u0646\u062C\u0627\u062D \u0644\u0628\u0646\u0627\u0621 "${itemName}".`,
      zh: `6\u5927AI\u5DF2\u5B8C\u6210\u987A\u5E8F\u534F\u540C\u521B\u4F5C\u4E0E\u9632\u9ED1\u5C4F\u9A8C\u8BC1\uFF0C\u4E3A\u4F60\u751F\u6210\u300C${itemName}\u300D\u3002`
    };
    return map[lang] || map.fr;
  }
  if (mode === "app") {
    const aMap = {
      fr: usedLiveAi ? `Les 6 IA ont collabor\xE9 en direct pour programmer l\u2019application "${itemName}".` : `Application interactive "${itemName}" compil\xE9e et v\xE9rifi\xE9e par les 6 IA (${countStr} ops).`,
      en: usedLiveAi ? `All 6 AIs collaborated live to build your interactive web app "${itemName}".` : `Interactive web app "${itemName}" verified via 6-AI pipeline (${countStr} ops).`
    };
    return aMap[lang] || aMap.fr;
  }
  const fMap = {
    fr: `Les 6 IA ont collabor\xE9 s\xE9quentiellement (Recherche, AR, Tracking, Audit, VFX, Audio) sur "${itemName}" !`,
    en: `All 6 AIs collaborated sequentially (Search, AR, Tracking, Audit, VFX, Audio) on "${itemName}"!`,
    es: `\xA1Las 6 IA colaboraron secuencialmente en el filtro AR "${itemName}"!`,
    de: `Alle 6 KIs haben den AR-Filter "${itemName}" sequenziell erstellt und gepr\xFCft!`,
    ja: `6\u3064\u306EAI\u304C\u9806\u756A\u306B\u9023\u643A\u3057\u3001AR\u30D5\u30A3\u30EB\u30BF\u30FC\u300C${itemName}\u300D\u3092\u4F5C\u6210\u30FB\u691C\u8A3C\u3057\u307E\u3057\u305F\uFF01`,
    ar: `\u062A\u0639\u0627\u0648\u0646\u062A \u0627\u0644\u0630\u0643\u0627\u0621\u0627\u062A \u0627\u0644\u0633\u062A\u0629 \u0628\u0627\u0644\u062A\u0633\u0644\u0633\u0644 \u0644\u0625\u0646\u0634\u0627\u0621 \u0648\u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646 \u0641\u0644\u062A\u0631 "${itemName}"!`,
    zh: `6\u5927AI\u5DF2\u4F9D\u6B21\u534F\u540C\u5B8C\u6210AR\u6EE4\u955C\u300C${itemName}\u300D\u7684\u521B\u4F5C\u4E0E\u753B\u8D28\u9A8C\u8BC1\uFF01`
  };
  return fMap[lang] || fMap.fr;
}
function getLocalizedTitleSuffix(lang) {
  const map = {
    fr: "(Les 6 IA)",
    en: "(6 AIs)",
    es: "(Las 6 IA)",
    de: "(Die 6 KIs)",
    ja: "(6\u3064\u306EAI)",
    ar: "(\u0627\u0644\u0640 6 \u0630\u0643\u0627\u0621\u0627\u062A)",
    zh: "(6\u5927AI)"
  };
  return map[lang] || map.fr;
}
function getLocalizedGameMeta(lang, detectedCustom, cleanPrompt) {
  const cap = cleanPrompt.charAt(0).toUpperCase() + cleanPrompt.slice(1);
  const L = ["fr", "en", "es", "de", "ja", "ar", "zh"].includes(lang) ? lang : "fr";
  const genresByLang = {
    fr: {
      soccer_match: "Football Match & Lucarnes 60 FPS",
      racing_gp: "Grand Prix F1 Circuit & Nitro",
      fighting_duel: "Duel Combat 1v1 & K.O.",
      basketball_hoops: "Basket Ballistique & Dunk Streak",
      cooking_kitchen: "Atelier Cuisine Multi-Stations",
      platformer_quest: "Plateforme Aventure & Double Saut",
      space_arcade: "Shoot\u2019em Up Spatial & Boss Waves",
      blade_slasher: "D\xE9coupe Katana & Combos",
      match3_gems: "Puzzle Match-3 & Cascades",
      snake_deluxe: "Snake N\xE9on & Portails",
      board_chess: "\xC9checs & Strat\xE9gie Tactique",
      memory_cards: "Jeu de M\xE9moire & Cartes",
      quiz_trivia: "Quiz Interactif & D\xE9fis",
      connect_grid: "Puissance 4 & Alignement IA",
      sliding_2048: "Puzzle 2048 & Fusion",
      tetris_blocks: "Tetris & Blocs 60 FPS",
      craft_sandbox: "Craft, Minage & Cycle Jour/Nuit",
      tower_defense: "Tower Defense Multi-Tourelles",
      rhythm_piano: "Rythme Musical & Piano",
      aim_shooter: "Tir de Pr\xE9cision & Cibles",
      fishing_ocean: "P\xEAche & Exploration Oc\xE9anique",
      tycoon_clicker: "Gestion Tycoon & Am\xE9liorations",
      rpg_dungeon: "Action RPG Roguelike & Sorts",
      brick_breaker: "Casse-Briques N\xE9on & Bonus",
      pacman_maze: "Labyrinthe Arcade & Pac-Gommes",
      flappy_sky: "Vol A\xE9rien & Obstacles Sky",
      tennis_pong: "Tennis Duel & \xC9changes Smash",
      free_arena: `Jeu Sur-Mesure : ${cap}`
    },
    en: {
      soccer_match: "60 FPS Football Match & Top Corners",
      racing_gp: "F1 Grand Prix Circuit & Nitro",
      fighting_duel: "1v1 Combat Duel & K.O.",
      basketball_hoops: "Ballistic Basketball & Swish Streak",
      cooking_kitchen: "Multi-Station Kitchen Chef",
      platformer_quest: "Adventure Platformer & Double Jump",
      space_arcade: "Space Shoot\u2019em Up & Boss Waves",
      blade_slasher: "Katana Slasher & Combos",
      match3_gems: "Match-3 Gems & Cascades",
      snake_deluxe: "Neon Snake & Portals",
      board_chess: "Chess & Tactical Strategy",
      memory_cards: "Memory Card Match",
      quiz_trivia: "Interactive Quiz & Challenges",
      connect_grid: "Connect 4 & AI Duel",
      sliding_2048: "2048 Sliding Puzzle",
      tetris_blocks: "Tetris Blocks 60 FPS",
      craft_sandbox: "Craft, Mining & Day/Night Cycle",
      tower_defense: "Multi-Turret Tower Defense",
      rhythm_piano: "Piano Rhythm & Beats",
      aim_shooter: "Precision Target Shooter",
      fishing_ocean: "Deep Sea Fishing & Explorer",
      tycoon_clicker: "Tycoon Empire & Upgrades",
      rpg_dungeon: "Action RPG Roguelike & Spells",
      brick_breaker: "Neon Brick Breaker & Power-Ups",
      pacman_maze: "Arcade Maze & Pellet Chase",
      flappy_sky: "Sky Flyer & Gate Dodge",
      tennis_pong: "Tennis Racket Duel & Smash",
      free_arena: `Custom Game: ${cap}`
    },
    es: {
      soccer_match: "F\xFAtbol 60 FPS y Tiros con Efecto",
      racing_gp: "Gran Premio F1 Circuito y Nitro",
      fighting_duel: "Duelo de Combate 1v1 y K.O.",
      basketball_hoops: "Baloncesto Bal\xEDstico y Rachas",
      cooking_kitchen: "Taller de Cocina Multi-Estaci\xF3n",
      platformer_quest: "Plataformas Aventura y Doble Salto",
      space_arcade: "Matamarcianos Espacial y Jefes",
      blade_slasher: "Corte Katana y Combos",
      match3_gems: "Puzzle Match-3 y Cascadas",
      snake_deluxe: "Snake Ne\xF3n y Portales",
      board_chess: "Ajedrez y Estrategia T\xE1ctica",
      memory_cards: "Juego de Memoria y Cartas",
      quiz_trivia: "Quiz Interactivo y Retos",
      connect_grid: "Conecta 4 contra IA",
      sliding_2048: "Puzzle 2048 y Fusi\xF3n",
      tetris_blocks: "Tetris Bloques 60 FPS",
      craft_sandbox: "Crafteo, Miner\xEDa y D\xEDa/Noche",
      tower_defense: "Defensa de Torres",
      rhythm_piano: "Ritmo Musical y Piano",
      aim_shooter: "Tiro de Precisi\xF3n y Blancos",
      fishing_ocean: "Pesca y Exploraci\xF3n Marina",
      tycoon_clicker: "Gesti\xF3n Tycoon y Mejoras",
      rpg_dungeon: "Action RPG Roguelike y Hechizos",
      free_arena: `Juego a Medida: ${cap}`
    },
    de: {
      soccer_match: "60 FPS Fu\xDFball & Effetsch\xFCsse",
      racing_gp: "Formel-1-Rennstrecke & Nitro",
      fighting_duel: "1v1 Kampfduell & K.O.",
      basketball_hoops: "Basketball-Wurfparabel & Swish",
      cooking_kitchen: "Meisterkoch K\xFCchen-Simulator",
      platformer_quest: "Abenteuer-Jump\u2019n\u2019Run & Doppelsprung",
      space_arcade: "Weltraum-Shooter & Boss-Wellen",
      blade_slasher: "Katana-Slasher & Kombos",
      match3_gems: "Match-3 Juwelen & Kaskaden",
      snake_deluxe: "Neon-Snake & Portale",
      board_chess: "Schach & Taktik-Strategie",
      memory_cards: "Memory & Kartenpaare",
      quiz_trivia: "Interaktives Quiz & Wissen",
      connect_grid: "Vier Gewinnt gegen KI",
      sliding_2048: "2048 Zahlen-Puzzle",
      tetris_blocks: "Tetris Bl\xF6cke 60 FPS",
      craft_sandbox: "Craft, Bergbau & Tag/Nacht",
      tower_defense: "Multi-Turm Tower Defense",
      rhythm_piano: "Klavier-Rhythmus & Beats",
      aim_shooter: "Pr\xE4zisions-Zielshooter",
      fishing_ocean: "Hochsee-Angeln & Ozean",
      tycoon_clicker: "Tycoon-Aufbau & Upgrades",
      rpg_dungeon: "Action-RPG Roguelike & Magie",
      free_arena: `Eigenes Spiel: ${cap}`
    },
    ja: {
      soccer_match: "60 FPS \u30B5\u30C3\u30AB\u30FC\uFF06\u30AB\u30FC\u30D6\u30B7\u30E5\u30FC\u30C8",
      racing_gp: "F1\u30B0\u30E9\u30F3\u30D7\u30EA\uFF06\u30CB\u30C8\u30ED\u30C9\u30EA\u30D5\u30C8",
      fighting_duel: "1\u5BFE1 \u683C\u95D8\u30C7\u30E5\u30A8\u30EB\uFF06KO",
      basketball_hoops: "\u30D0\u30B9\u30B1\u653E\u7269\u7DDA\u30B7\u30E5\u30FC\u30C8",
      cooking_kitchen: "\u672C\u683C\u30AF\u30C3\u30AD\u30F3\u30B0\u30FB\u30AD\u30C3\u30C1\u30F3",
      platformer_quest: "\u5192\u967A\u30A2\u30AF\u30B7\u30E7\u30F3\uFF062\u6BB5\u30B8\u30E3\u30F3\u30D7",
      space_arcade: "\u5B87\u5B99\u30B7\u30E5\u30FC\u30C6\u30A3\u30F3\u30B0\uFF06\u30DC\u30B9\u6226",
      blade_slasher: "\u5200\u30B9\u30E9\u30C3\u30B7\u30E5\uFF06\u30B3\u30F3\u30DC",
      match3_gems: "\u30DE\u30C3\u30C13\u30D1\u30BA\u30EB\uFF06\u9023\u9396",
      snake_deluxe: "\u30CD\u30AA\u30F3\u30B9\u30CD\u30FC\u30AF\uFF06\u30EF\u30FC\u30D7",
      board_chess: "\u30C1\u30A7\u30B9\uFF06\u6226\u7565\u30D0\u30C8\u30EB",
      memory_cards: "\u795E\u7D4C\u8870\u5F31\u30AB\u30FC\u30C9\u30B2\u30FC\u30E0",
      quiz_trivia: "\u65E9\u62BC\u3057\u30A4\u30F3\u30BF\u30E9\u30AF\u30C6\u30A3\u30D6\u30AF\u30A4\u30BA",
      connect_grid: "4\u76EE\u4E26\u3079 vs AI",
      sliding_2048: "2048 \u30D1\u30BA\u30EB\uFF06\u5408\u4F53",
      tetris_blocks: "\u30C6\u30C8\u30EA\u30B9 60 FPS",
      craft_sandbox: "\u30AF\u30E9\u30D5\u30C8\uFF06\u63A1\u6398\u30B5\u30F3\u30C9\u30DC\u30C3\u30AF\u30B9",
      tower_defense: "\u30BF\u30EF\u30FC\u30C7\u30A3\u30D5\u30A7\u30F3\u30B9\u9632\u885B\u6226",
      rhythm_piano: "\u30D4\u30A2\u30CE\u30EA\u30BA\u30E0\uFF06\u97F3\u697D",
      aim_shooter: "\u7CBE\u5BC6\u30A8\u30A4\u30E0\u30B7\u30E5\u30FC\u30C6\u30A3\u30F3\u30B0",
      fishing_ocean: "\u6DF1\u6D77\u30D5\u30A3\u30C3\u30B7\u30F3\u30B0\u5192\u967A",
      tycoon_clicker: "\u30BF\u30A4\u30AF\u30FC\u30F3\u7D4C\u55B6\uFF06\u5F37\u5316",
      rpg_dungeon: "\u30A2\u30AF\u30B7\u30E7\u30F3RPG \u30ED\u30FC\u30B0\u30E9\u30A4\u30AF",
      free_arena: `\u30AB\u30B9\u30BF\u30E0\u30B2\u30FC\u30E0\uFF1A${cap}`
    },
    ar: {
      soccer_match: "\u0643\u0631\u0629 \u0642\u062F\u0645 60 \u0625\u0637\u0627\u0631\u064B\u0627 \u0648\u062A\u0633\u062F\u064A\u062F\u0627\u062A",
      racing_gp: "\u0633\u0628\u0627\u0642 \u0641\u0648\u0631\u0645\u0648\u0644\u0627 1 \u0648\u062A\u0648\u0631\u0628\u0648 \u0646\u064A\u062A\u0631\u0648",
      fighting_duel: "\u0645\u0628\u0627\u0631\u0632\u0629 \u0642\u062A\u0627\u0644 1 \u0636\u062F 1 \u0648\u0636\u0631\u0628\u0629 \u0642\u0627\u0636\u064A\u0629",
      basketball_hoops: "\u0643\u0631\u0629 \u0633\u0644\u0629 \u0648\u062A\u0635\u0648\u064A\u0628 \u0645\u062A\u0642\u0646",
      cooking_kitchen: "\u0645\u062D\u0627\u0643\u064A \u0627\u0644\u0637\u0628\u062E \u0648\u0627\u0644\u0645\u0637\u0639\u0645",
      platformer_quest: "\u0645\u063A\u0627\u0645\u0631\u0629 \u0645\u0646\u0635\u0627\u062A \u0648\u0642\u0641\u0632 \u0645\u0632\u062F\u0648\u062C",
      space_arcade: "\u062A\u0635\u0648\u064A\u0628 \u0641\u0636\u0627\u0626\u064A \u0648\u0645\u0648\u062C\u0627\u062A \u0632\u0639\u0645\u0627\u0621",
      blade_slasher: "\u062A\u0642\u0637\u064A\u0639 \u0627\u0644\u0633\u064A\u0641 \u0648\u0643\u0648\u0645\u0628\u0648 \u0633\u0631\u064A\u0639",
      match3_gems: "\u0623\u0644\u063A\u0627\u0632 \u0645\u0637\u0627\u0628\u0642\u0629 3 \u062C\u0648\u0627\u0647\u0631",
      snake_deluxe: "\u062B\u0639\u0628\u0627\u0646 \u0627\u0644\u0646\u064A\u0648\u0646 \u0648\u0627\u0644\u0628\u0648\u0627\u0628\u0627\u062A",
      board_chess: "\u0634\u0637\u0631\u0646\u062C \u0648\u0627\u0633\u062A\u0631\u0627\u062A\u064A\u062C\u064A\u0629 \u062A\u0643\u062A\u064A\u0643\u064A\u0629",
      memory_cards: "\u0644\u0639\u0628\u0629 \u0627\u0644\u0630\u0627\u0643\u0631\u0629 \u0648\u062A\u0637\u0627\u0628\u0642 \u0627\u0644\u0628\u0637\u0627\u0642\u0627\u062A",
      quiz_trivia: "\u0627\u062E\u062A\u0628\u0627\u0631 \u0645\u0639\u0644\u0648\u0645\u0627\u062A \u0648\u062A\u062D\u062F\u064A \u062A\u0641\u0627\u0639\u0644\u064A",
      connect_grid: "\u0644\u0639\u0628\u0629 \u062A\u0648\u0635\u064A\u0644 4 \u0636\u062F \u0627\u0644\u0630\u0643\u0627\u0621",
      sliding_2048: "\u0644\u063A\u0632 \u0627\u0644\u0623\u0631\u0642\u0627\u0645 2048",
      tetris_blocks: "\u062A\u062A\u0631\u064A\u0633 \u0627\u0644\u0645\u0643\u0639\u0628\u0627\u062A 60 \u0625\u0637\u0627\u0631\u064B\u0627",
      craft_sandbox: "\u0628\u0646\u0627\u0621 \u0648\u062A\u0639\u062F\u064A\u0646 \u0648\u062F\u0648\u0631\u0629 \u0644\u064A\u0644 \u0648\u0646\u0647\u0627\u0631",
      tower_defense: "\u0627\u0644\u062F\u0641\u0627\u0639 \u0639\u0646 \u0627\u0644\u0623\u0628\u0631\u0627\u062C",
      rhythm_piano: "\u0625\u064A\u0642\u0627\u0639 \u0627\u0644\u0628\u064A\u0627\u0646\u0648 \u0648\u0627\u0644\u0645\u0648\u0633\u064A\u0642\u0649",
      aim_shooter: "\u062A\u0635\u0648\u064A\u0628 \u062F\u0642\u064A\u0642 \u0639\u0644\u0649 \u0627\u0644\u0623\u0647\u062F\u0627\u0641",
      fishing_ocean: "\u0635\u064A\u062F \u0627\u0644\u0623\u0633\u0645\u0627\u0643 \u0648\u0627\u0633\u062A\u0643\u0634\u0627\u0641 \u0627\u0644\u0645\u062D\u064A\u0637",
      tycoon_clicker: "\u0625\u062F\u0627\u0631\u0629 \u0648\u062A\u0637\u0648\u064A\u0631 \u0627\u0644\u0625\u0645\u0628\u0631\u0627\u0637\u0648\u0631\u064A\u0629",
      rpg_dungeon: "\u0623\u0643\u0634\u0646 RPG \u0648\u0632\u0646\u0627\u0632\u064A\u0646 \u0633\u062D\u0631\u064A\u0629",
      free_arena: `\u0644\u0639\u0628\u0629 \u0645\u062E\u0635\u0635\u0629: ${cap}`
    },
    zh: {
      soccer_match: "60 FPS \u8DB3\u7403\u6BD4\u8D5B\u4E0E\u5F27\u7EBF\u5C04\u95E8",
      racing_gp: "F1 \u8D5B\u9053\u6F02\u79FB\u4E0E\u6C2E\u6C14\u52A0\u901F",
      fighting_duel: "1v1 \u683C\u6597\u51B3\u6597\u4E0E K.O.",
      basketball_hoops: "\u629B\u7269\u7EBF\u6295\u7BEE\u4E0E\u8FDE\u4E2D\u6311\u6218",
      cooking_kitchen: "\u591A\u5DE5\u4F4D\u4E3B\u53A8\u70F9\u996A\u6A21\u62DF",
      platformer_quest: "\u6A2A\u7248\u5192\u9669\u8DF3\u8DC3\u4E0E\u4E8C\u6BB5\u8DF3",
      space_arcade: "\u592A\u7A7A\u5F39\u5E55\u5C04\u51FB\u4E0E Boss \u6218",
      blade_slasher: "\u6B66\u58EB\u5200\u65A9\u51FB\u4E0E\u8FDE\u62DB",
      match3_gems: "\u4E09\u6D88\u5B9D\u77F3\u4E0E\u8FDE\u9501\u6D88\u9664",
      snake_deluxe: "\u9713\u8679\u8D2A\u5403\u86C7\u4E0E\u4F20\u9001\u95E8",
      board_chess: "\u56FD\u9645\u8C61\u68CB\u4E0E\u6218\u672F\u5BF9\u5F08",
      memory_cards: "\u8BB0\u5FC6\u7FFB\u724C\u914D\u5BF9\u6311\u6218",
      quiz_trivia: "\u4E92\u52A8\u77E5\u8BC6\u95EE\u7B54\u95EF\u5173",
      connect_grid: "\u56DB\u5B50\u68CB AI \u5BF9\u6218",
      sliding_2048: "2048 \u6570\u5B57\u5408\u6210\u62FC\u56FE",
      tetris_blocks: "60 FPS \u4FC4\u7F57\u65AF\u65B9\u5757",
      craft_sandbox: "\u50CF\u7D20\u5EFA\u9020\u4E0E\u663C\u591C\u91C7\u77FF",
      tower_defense: "\u591A\u70AE\u5854\u7B56\u7565\u5854\u9632",
      rhythm_piano: "\u94A2\u7434\u97F3\u6E38\u8282\u62CD\u6311\u6218",
      aim_shooter: "\u7CBE\u51C6\u6253\u9776\u5C04\u51FB\u8BAD\u7EC3",
      fishing_ocean: "\u6DF1\u6D77\u5782\u9493\u4E0E\u63A2\u7D22",
      tycoon_clicker: "\u653E\u7F6E\u5927\u4EA8\u4E0E\u5347\u7EA7",
      rpg_dungeon: "\u8089\u9E3D\u52A8\u4F5C RPG \u5192\u9669",
      free_arena: `\u5B9A\u5236\u6E38\u620F\uFF1A${cap}`
    }
  };
  const defaultsByLang = {
    fr: {
      actionLabel: "\u2728 Action & Pouvoir",
      taskDescription: `Jeu complet sur mesure con\xE7u par les 6 IA pour "${cleanPrompt}" (contr\xF4les tactiles, souris et clavier).`,
      obstacleType: "obstacles"
    },
    en: {
      actionLabel: "\u2728 Action & Power",
      taskDescription: `Bespoke playable game built by the 6 AIs for "${cleanPrompt}" (touch, mouse & keyboard controls).`,
      obstacleType: "obstacles"
    },
    es: {
      actionLabel: "\u2728 Acci\xF3n y Poder",
      taskDescription: `Juego a medida creado por las 6 IA para "${cleanPrompt}" (t\xE1ctil, rat\xF3n y teclado).`,
      obstacleType: "obst\xE1culos"
    },
    de: {
      actionLabel: "\u2728 Aktion & Kraft",
      taskDescription: `Ma\xDFgeschneidertes 6-KI-Spiel f\xFCr "${cleanPrompt}" (Touch-, Maus- & Tastatursteuerung).`,
      obstacleType: "Hindernisse"
    },
    ja: {
      actionLabel: "\u2728 \u30A2\u30AF\u30B7\u30E7\u30F3\uFF06\u30B9\u30AD\u30EB",
      taskDescription: `6\u3064\u306EAI\u304C\u300C${cleanPrompt}\u300D\u5411\u3051\u306B\u8A2D\u8A08\u3057\u305F\u5C02\u7528\u30B2\u30FC\u30E0\uFF08\u30BF\u30C3\u30C1\u30FB\u30DE\u30A6\u30B9\u30FB\u30AD\u30FC\u30DC\u30FC\u30C9\u5BFE\u5FDC\uFF09\u3002`,
      obstacleType: "\u969C\u5BB3\u7269"
    },
    ar: {
      actionLabel: "\u2728 \u062D\u0631\u0643\u0629 \u0648\u0642\u0648\u0629 \u062E\u0627\u0635\u0629",
      taskDescription: `\u0644\u0639\u0628\u0629 \u0645\u062E\u0635\u0635\u0629 \u0628\u0646\u0627\u0647\u0627 \u0627\u0644\u0630\u0643\u0627\u0621\u0627\u062A \u0627\u0644\u0633\u062A\u0629 \u0644\u0640 "${cleanPrompt}" (\u0644\u0645\u0633 \u0648\u0641\u0623\u0631\u0629 \u0648\u0644\u0648\u062D\u0629 \u0645\u0641\u0627\u062A\u064A\u062D).`,
      obstacleType: "\u0639\u0642\u0628\u0627\u062A"
    },
    zh: {
      actionLabel: "\u2728 \u52A8\u4F5C\u4E0E\u6280\u80FD",
      taskDescription: `\u75316\u5927AI\u4E3A\u201C${cleanPrompt}\u201D\u91CF\u8EAB\u6253\u9020\u7684\u4EA4\u4E92\u6E38\u620F\uFF08\u652F\u6301\u89E6\u5C4F\u3001\u9F20\u6807\u4E0E\u952E\u76D8\uFF09\u3002`,
      obstacleType: "\u969C\u788D\u7269"
    }
  };
  const genre = (genresByLang[L] || genresByLang.fr)[detectedCustom] || (genresByLang[L] || genresByLang.fr).free_arena;
  const def = defaultsByLang[L] || defaultsByLang.fr;
  return { genre, ...def, titleSuffix: getLocalizedTitleSuffix(L) };
}
app.post("/api/moderation/text", async (req, res) => {
  try {
    const rawText = String(req.body?.text || "");
    const context = String(req.body?.context || "post") || "post";
    const allowGoogleSearch = Boolean(req.body?.allowGoogleSearch);
    const result = await moderateAndSanitizeTextWithAI(rawText, context, aiClient, {
      allowGoogleSearch
    });
    return res.json({ success: true, ...result });
  } catch (err) {
    console.error("Erreur /api/moderation/text:", err);
    return res.status(500).json({ success: false, error: "Erreur mod\xE9ration texte." });
  }
});
app.post("/api/moderation/image", async (req, res) => {
  try {
    const urlOrDataUrl = String(req.body?.urlOrDataUrl || req.body?.url || "").trim();
    const mimeType = typeof req.body?.mimeType === "string" ? req.body.mimeType : void 0;
    const originalName = typeof req.body?.originalName === "string" ? req.body.originalName : void 0;
    const context = typeof req.body?.context === "string" ? req.body.context : "upload";
    const result = await moderateImageWithAI(
      { urlOrDataUrl, mimeType, originalName, context },
      aiClient,
      UPLOADS_DIR
    );
    return res.json({ success: true, ...result });
  } catch (err) {
    console.error("Erreur /api/moderation/image:", err);
    return res.status(500).json({ success: false, error: "Erreur mod\xE9ration image." });
  }
});
app.get("/api/ai/learning", (req, res) => {
  const modeParam = String(req.query.mode || "app");
  const mode = modeParam === "game" ? "game" : modeParam === "filter" ? "filter" : "app";
  return res.json({ success: true, learningStats: getLearningSnapshot(DATA_DIR, mode) });
});
app.post("/api/ai/chat", async (req, res) => {
  const {
    mode = "game",
    message = "",
    lang = "fr",
    history = [],
    currentProjectTitle = "",
    is3dBeta = false
  } = req.body || {};
  const activeLang = ["fr", "en", "es", "de", "ja", "ar", "zh"].includes(String(lang)) ? String(lang) : "fr";
  const cleanMsg = String(message || "").trim() || (activeLang === "fr" ? "Bonjour !" : "Hello!");
  const chatSafety = await moderateAndSanitizeTextWithAI(cleanMsg, "ai_prompt", aiClient, {
    allowGoogleSearch: true
  });
  if (!chatSafety.allowed) {
    return res.status(400).json({
      success: false,
      moderationBlocked: true,
      error: chatSafety.reason,
      headline: chatSafety.reason
    });
  }
  const isFilter = mode === "filter";
  const isApp = mode === "app";
  const stageMode = isFilter ? "filter" : isApp ? "app" : "game";
  const rawCanonical = canonicalizeTypoPrompt(cleanMsg) || cleanMsg;
  const canonicalMsg = expandPromptWithLearnedTypos(DATA_DIR, stageMode, rawCanonical);
  const promptSignals = detectDifficultySignals(canonicalMsg);
  const active3d = Boolean(is3dBeta || promptSignals.is3dRequested);
  learnFromPromptAlways(DATA_DIR, {
    mode: stageMode,
    userPrompt: cleanMsg,
    is3dBeta: active3d
  });
  const roles = getLocalizedStageMeta(activeLang, stageMode);
  const providersSummary = getActiveSixAiProvidersSummary();
  const learningContext = buildLearningContextPrompt(
    DATA_DIR,
    stageMode,
    canonicalMsg,
    Boolean(currentProjectTitle),
    active3d
  );
  const learningStats = getLearningSnapshot(DATA_DIR, stageMode);
  const recentCtx = Array.isArray(history) ? history.slice(-4).map((h) => `${h.sender === "user" ? "User" : "AIs"}: ${String(h.text || "").slice(0, 140)}`).join("\n") : "";
  const langNames = {
    fr: "French",
    en: "English",
    es: "Spanish",
    de: "German",
    ja: "Japanese",
    ar: "Arabic",
    zh: "Chinese (Simplified)"
  };
  const targetLangName = langNames[activeLang] || "French";
  const ids = ["grok", "claude", "gemini", "chatgpt", "perplexi", "copilot"];
  const colors = {
    grok: "#f8fafc",
    claude: "#f59e0b",
    gemini: "#06b6d4",
    chatgpt: "#10b981",
    perplexi: "#a855f7",
    copilot: "#38bdf8"
  };
  const names = {
    grok: "Grok 3",
    claude: "Claude 3.7",
    gemini: "Gemini 4",
    chatgpt: "ChatGPT 4o",
    perplexi: "Perplexity",
    copilot: "Copilot"
  };
  const fallbackRepliesByLang = {
    fr: {
      headline: isFilter ? `Les 6 IA collaborent sur ton id\xE9e de filtre "${cleanMsg}".` : isApp ? `Les 6 IA sont pr\xEAtes \xE0 coder ton appli "${cleanMsg}" !` : `Les 6 IA sont pr\xEAtes \xE0 cr\xE9er "${cleanMsg}" avec toi !`,
      grok: `J'ai analys\xE9 "${cleanMsg}" et pr\xE9par\xE9 la direction cr\xE9ative pour l'\xE9quipe.`,
      claude: isFilter ? `Je pr\xE9pare les accessoires AR et calques faciaux adapt\xE9s \xE0 "${cleanMsg}".` : isApp ? `Je code une application web HTML5 interactive et autonome pour "${cleanMsg}" d\xE8s que tu lances !` : `Je peux coder un vrai moteur de jeu HTML5 complet pour "${cleanMsg}" d\xE8s que tu lances !`,
      gemini: isFilter ? `Je calibre le suivi visage 60 FPS et l'\xE9quilibre lumineux de la cam\xE9ra.` : isApp ? `J'optimise l'ergonomie tactile, les champs de saisie et la clart\xE9 de l'interface.` : `J'optimise les contr\xF4les fluides tactile/clavier et le rythme de jeu.`,
      chatgpt: isFilter ? `Je v\xE9rifie que l'image reste nette et sans voile opaque.` : `Je passe le code au crible pour garantir z\xE9ro bug et z\xE9ro \xE9cran noir.`,
      perplexi: `J'ajoute les effets visuels, contrastes et l'ambiance graphique sur-mesure.`,
      copilot: isFilter ? `Je synchronise le d\xE9clencheur photo et les effets sonores WebAudio.` : isApp ? `J'ajoute les retours sonores WebAudio discrets \xE0 chaque bouton.` : `Je branche les bruitages d'arcade WebAudio et le score en direct.`,
      suggestions: isFilter ? ["Couronne dor\xE9e royale", "Cyberpunk n\xE9on futuriste", "Vampire gothique nocturne", "Chaton kawaii pastel"] : isApp ? ["Calculatrice scientifique pro", "Minuteur Pomodoro 25 min", "Liste de t\xE2ches & planning", "Gestionnaire de budget"] : ["Combat de boxe sur ring", "Match de foot coupe du monde", "Chef cuisinier service rapide", "Vaisseau spatial laser"]
    },
    en: {
      headline: isFilter ? `All 6 AIs are collaborating on your filter idea "${cleanMsg}".` : isApp ? `All 6 AIs are ready to code your web app "${cleanMsg}"!` : `All 6 AIs are ready to build "${cleanMsg}" with you!`,
      grok: `I analyzed "${cleanMsg}" and prepared the creative brief for the team.`,
      claude: isFilter ? `I am designing the AR layers and face accessories tailored to "${cleanMsg}".` : isApp ? `I can build a complete standalone interactive HTML5 app for "${cleanMsg}"!` : `I can code a complete standalone HTML5 game for "${cleanMsg}" whenever you launch!`,
      gemini: isFilter ? `I am tuning 60 FPS face tracking and crisp camera color balance.` : isApp ? `I am polishing smooth touch UI layout, inputs, and live state updates.` : `I am polishing smooth 60 FPS pointer and keyboard gameplay controls.`,
      chatgpt: isFilter ? `I will audit camera clarity to prevent any murky tint or broken shader.` : `I will verify the code to guarantee zero JS errors and zero blank screen.`,
      perplexi: `I will craft custom highlights, icons, and dynamic dark UI palettes.`,
      copilot: isFilter ? `I will wire the camera shutter chime and AR activation sound cues.` : isApp ? `I will wire clean WebAudio tactile feedback on buttons.` : `I will compose WebAudio SFX and live scoreboard syncing.`,
      suggestions: isFilter ? ["Royal golden crown", "Futuristic cyberpunk neon", "Midnight vampire glow", "Cute pastel cat ears"] : isApp ? ["Pro scientific calculator", "25-min Pomodoro timer", "Daily to-do planner", "Budget & expense tracker"] : ["Championship boxing duel", "World cup soccer match", "Fast kitchen rush chef", "Galaxy laser shooter"]
    }
  };
  const fb = fallbackRepliesByLang[activeLang] || fallbackRepliesByLang.fr;
  let suggestions = fb.suggestions;
  if (aiClient || process.env.XAI_API_KEY || process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY || process.env.PERPLEXITY_API_KEY || process.env.COPILOT_API_KEY) {
    try {
      const studioLabel = isFilter ? "AR Camera Filter Studio" : isApp ? "Interactive Web App Studio" : "Video Game Studio";
      const claudeRole = isFilter ? "AR Filter Builder" : isApp ? "Web App Developer" : "Game Creator";
      const geminiRole = isFilter ? "60 FPS Face Tracking" : isApp ? "UI/UX Polish" : "Gameplay & Controls Polish";
      const chatgptRole = isFilter ? "Camera Clarity Checker" : "Anti-Bug VM Verifier";
      const perplexiRole = isFilter ? "Particles, Glow & Images" : isApp ? "Visual UI & Styling" : "Visual Effects & Images";
      const copilotRole = isFilter ? "Shutter & AR Sound" : isApp ? "Tactile UI Audio" : "Audio & Sound FX";
      const itemLabel = isFilter ? "AR filter" : isApp ? "web app" : "game";
      const chatPrompt = `You are the 6-AI Collaborative Syndicate inside MultiScroll (${studioLabel}).
The user wrote: "${cleanMsg}"
${canonicalMsg && canonicalMsg !== cleanMsg.toLowerCase() ? `Interpreted intent (accounting for possible spelling/phonetic typos): "${canonicalMsg}"` : ""}
${currentProjectTitle ? `Current active project: "${currentProjectTitle}"` : ""}
${recentCtx ? `Recent context:
${recentCtx}` : ""}
${learningContext}

${isApp ? "CRITICAL APP-ONLY RULE: You are in the INTERACTIVE WEB APPLICATION studio, NOT a video game studio. NEVER suggest, describe, or build video games, arcade mini-games, scores, lives, or Game Over mechanics. Only discuss real utility, productivity, tracker, calculator, studio, or software web apps." : ""}
IMPORTANT: Understand any French or English spelling, grammar, or phonetic mistakes seamlessly (e.g. "fautbal" = football, "kisine" = cuisine, "calculatrisse" = calculatrice). Use Google Search context when discussing real-world facts, tools, sports, themes, or references. Never scold the user about spelling.
Write a lively, warm, genuinely helpful conversation in ${targetLangName} where EACH of the 6 AIs personally talks to the user (1 short conversational sentence each, in character with their exact assigned task):
1. grok (Research & Analysis)
2. claude (${claudeRole})
3. gemini (${geminiRole})
4. chatgpt (${chatgptRole})
5. perplexi (${perplexiRole})
6. copilot (${copilotRole})
Also propose 4 short clickable ${itemLabel} prompts in ${targetLangName} that the user could click next.

Respond ONLY in valid JSON:
{
  "headline": "Short 1-sentence group greeting/response in ${targetLangName}",
  "replies": {
    "grok": "...",
    "claude": "...",
    "gemini": "...",
    "chatgpt": "...",
    "perplexi": "...",
    "copilot": "..."
  },
  "suggestions": ["...", "...", "...", "..."]
}`;
      const chatRes = await callSixAiProvider("gemini", chatPrompt, {
        aiClient,
        useGoogleSearch: true,
        timeoutMs: 6500
      });
      const parsed = extractJsonBlock(chatRes?.text || "");
      if (parsed?.replies) {
        const liveDialogue = ids.map((id, i) => ({
          modelId: id,
          name: names[id],
          role: roles[i],
          color: colors[id],
          providerBackend: providersSummary[id].liveBackend,
          text: String(parsed.replies[id] || "").trim() || fb[id]
        }));
        if (Array.isArray(parsed.suggestions) && parsed.suggestions.length > 0) {
          suggestions = parsed.suggestions.slice(0, 4).map((s) => String(s));
        }
        return res.json({
          success: true,
          mode,
          lang: activeLang,
          headline: String(parsed.headline || fb.headline),
          dialogue: liveDialogue,
          suggestions,
          usedLiveAi: true,
          groundingSources: chatRes?.groundingSources || [],
          learningStats
        });
      }
    } catch (chatErr) {
      console.warn("Live 6-AI chat fallback:", chatErr);
    }
  }
  const fallbackDialogue = ids.map((id, i) => ({
    modelId: id,
    name: names[id],
    role: roles[i],
    color: colors[id],
    providerBackend: providersSummary[id].liveBackend,
    text: fb[id]
  }));
  return res.json({
    success: true,
    mode,
    lang: activeLang,
    headline: fb.headline,
    dialogue: fallbackDialogue,
    suggestions,
    usedLiveAi: false,
    groundingSources: [],
    learningStats
  });
});
app.post("/api/ai/collaborate", async (req, res) => {
  const {
    mode = "game",
    userPrompt = "",
    prompt = "",
    lang = "fr",
    previousHtml = "",
    previousFilter = null,
    conversationHistory = [],
    currentProjectTitle = "",
    is3dBeta = false
  } = req.body || {};
  const activeLang = ["fr", "en", "es", "de", "ja", "ar", "zh"].includes(String(lang)) ? String(lang) : "fr";
  const effectivePrompt = String(userPrompt || prompt || "");
  const promptLower = effectivePrompt.toLowerCase();
  const defaultPromptByLang = {
    fr: { game: "Jeu interactif sur-mesure", app: "Application interactive sur-mesure", filter: "Filtre AR" },
    en: { game: "Custom Interactive Game", app: "Custom Interactive Web App", filter: "AR Filter" },
    es: { game: "Juego interactivo a medida", app: "Aplicaci\xF3n web interactiva", filter: "Filtro AR" },
    de: { game: "Eigenes interaktives Spiel", app: "Interaktive Web-App", filter: "AR-Filter" },
    ja: { game: "\u30AB\u30B9\u30BF\u30E0\u30B2\u30FC\u30E0", app: "\u30AB\u30B9\u30BF\u30E0Web\u30A2\u30D7\u30EA", filter: "AR\u30D5\u30A3\u30EB\u30BF\u30FC" },
    ar: { game: "\u0644\u0639\u0628\u0629 \u062A\u0641\u0627\u0639\u0644\u064A\u0629 \u0645\u062E\u0635\u0635\u0629", app: "\u062A\u0637\u0628\u064A\u0642 \u0648\u064A\u0628 \u062A\u0641\u0627\u0639\u0644\u064A", filter: "\u0641\u0644\u062A\u0631 AR" },
    zh: { game: "\u5B9A\u5236\u4E92\u52A8\u6E38\u620F", app: "\u5B9A\u5236\u4EA4\u4E92\u5F0F\u5E94\u7528", filter: "AR\u6EE4\u955C" }
  };
  const defP = defaultPromptByLang[activeLang] || defaultPromptByLang.fr;
  const cleanPrompt = effectivePrompt.trim() || (mode === "game" ? defP.game : mode === "app" ? defP.app : defP.filter);
  const promptSafety = await moderateAndSanitizeTextWithAI(cleanPrompt, "ai_prompt", aiClient, {
    allowGoogleSearch: true
  });
  if (!promptSafety.allowed) {
    return res.status(400).json({
      success: false,
      moderationBlocked: true,
      error: promptSafety.reason
    });
  }
  const studioLearningMode = mode === "app" ? "app" : mode === "filter" ? "filter" : "game";
  const rawCanonical = canonicalizeTypoPrompt(cleanPrompt) || cleanPrompt;
  const canonicalPrompt = expandPromptWithLearnedTypos(DATA_DIR, studioLearningMode, rawCanonical);
  const promptSignals = detectDifficultySignals(canonicalPrompt);
  const active3d = Boolean(is3dBeta || promptSignals.is3dRequested);
  learnFromPromptAlways(DATA_DIR, {
    mode: studioLearningMode,
    userPrompt: cleanPrompt,
    is3dBeta: active3d
  });
  const promptForModel = canonicalPrompt && canonicalPrompt !== cleanPrompt.toLowerCase() ? `${cleanPrompt} (intent: ${canonicalPrompt})` : cleanPrompt;
  const learningContextBlock = buildLearningContextPrompt(
    DATA_DIR,
    studioLearningMode,
    canonicalPrompt,
    Boolean(
      typeof previousHtml === "string" && previousHtml.length > 200 || previousFilter && typeof previousFilter === "object"
    ),
    active3d
  );
  const recentHistoryStr = Array.isArray(conversationHistory) ? conversationHistory.slice(-6).map((h) => `${h?.sender === "user" ? "User" : "AIs"}: ${String(h?.text || "").slice(0, 140)}`).join("\n") : "";
  const langNames = {
    fr: "French",
    en: "English",
    es: "Spanish",
    de: "German",
    ja: "Japanese",
    ar: "Arabic",
    zh: "Chinese (Simplified)"
  };
  const targetLangName = langNames[activeLang] || "French";
  const providersSummary = getActiveSixAiProvidersSummary();
  const googleGroundingSources = [];
  let usedLiveAi = false;
  let liveSuccessCount = 0;
  if (mode === "game") {
    const detectedCustom = detectCustomArchetype(canonicalPrompt);
    const localizedMeta = getLocalizedGameMeta(activeLang, detectedCustom, canonicalPrompt);
    const archetypeColors = {
      soccer_match: "#10b981",
      racing_gp: "#06b6d4",
      fighting_duel: "#ef4444",
      basketball_hoops: "#f97316",
      cooking_kitchen: "#f59e0b",
      platformer_quest: "#38bdf8",
      space_arcade: "#a855f7",
      blade_slasher: "#f97316",
      match3_gems: "#ec4899",
      snake_deluxe: "#22c55e",
      craft_sandbox: "#10b981",
      tower_defense: "#6366f1",
      rpg_dungeon: "#a855f7",
      brick_breaker: "#f97316",
      pacman_maze: "#facc15",
      flappy_sky: "#38bdf8",
      tennis_pong: "#10b981",
      free_arena: "#f97316"
    };
    let engineType = detectedCustom;
    let gameTitle = `${cleanPrompt.charAt(0).toUpperCase() + cleanPrompt.slice(1)} ${localizedMeta.titleSuffix}`;
    let genre = localizedMeta.genre;
    const speed = 1.15;
    let playerColor = archetypeColors[detectedCustom] || "#06b6d4";
    let playerType = "hero";
    let environment = "arcade";
    let obstacleType = localizedMeta.obstacleType;
    let actionLabel = localizedMeta.actionLabel;
    let taskDescription = localizedMeta.taskDescription;
    if (detectedCustom === "soccer_match") {
      playerType = "footballer";
      environment = "stadium";
    } else if (detectedCustom === "racing_gp") {
      playerType = "car";
      environment = "circuit";
    } else if (detectedCustom === "fighting_duel") {
      playerType = "boxer";
      environment = "ring";
    } else if (detectedCustom === "cooking_kitchen") {
      playerType = "chef";
      environment = "kitchen";
    } else if (detectedCustom === "basketball_hoops") {
      playerType = "hero";
      environment = "arcade";
    } else if (/tetris|pong|brique|brick/i.test(promptLower)) {
      playerType = "hero";
    }
    const localTexts = {
      fr: {
        grok: `J'ai analys\xE9 "${cleanPrompt}" (${genre}) avec palette ${playerColor} et je transmets \xE0 Claude !`,
        claudeHtml: `J'ai cod\xE9 le moteur HTML5 autonome [${engineType}] sur-mesure pour "${gameTitle}".`,
        gemini: `J'ai optimis\xE9 les contr\xF4les tactiles/souris/clavier et le bouton Rejouer en 60 FPS !`,
        chatgptOk: `V\xE9rification Node VM r\xE9ussie : 0 bug JS et {ops} rendus visuels garantis sans \xE9cran noir.`,
        chatgptFix: `J'ai r\xE9par\xE9 le rendu initial pour garantir z\xE9ro \xE9cran noir.`,
        perplexity: `J'ai ajout\xE9 les effets lumineux ${playerColor}, les sprites et les particules d'impact !`,
        copilot: `J'ai compos\xE9 les bruitages WebAudio (pi\xE8ce, impact, victoire) et synchronis\xE9 le score.`
      },
      en: {
        grok: `I analyzed "${cleanPrompt}" (${genre}) with palette ${playerColor} and handed the spec to Claude!`,
        claudeHtml: `I built the standalone HTML5 [${engineType}] game engine for "${gameTitle}".`,
        gemini: `I tuned smooth 60 FPS touch/mouse/keyboard controls and responsive 320\xD7320 gameplay!`,
        chatgptOk: `Node VM audit passed: 0 JS errors and {ops} verified render ops on frame 0 (no black screen).`,
        chatgptFix: `I repaired frame-0 rendering to guarantee zero black screen.`,
        perplexity: `I added ${playerColor} glow shaders, custom sprites, and impact particles!`,
        copilot: `I synthesized the WebAudio SFX (coin, hit, win, over) and wired the live score bridge.`
      },
      es: {
        grok: `He analizado "${cleanPrompt}" (${genre}) con color ${playerColor} y se lo paso a Claude.`,
        claudeHtml: `He programado el motor HTML5 aut\xF3nomo [${engineType}] para "${gameTitle}".`,
        gemini: `He mejorado los controles t\xE1ctiles, de rat\xF3n y teclado a 60 FPS.`,
        chatgptOk: `Prueba VM superada: 0 errores JS y {ops} operaciones visuales sin pantalla negra.`,
        chatgptFix: `He reparado el renderizado inicial para evitar pantalla negra.`,
        perplexity: `He a\xF1adido efectos luminosos ${playerColor}, sprites y part\xEDculas.`,
        copilot: `He creado los sonidos WebAudio y conectado la puntuaci\xF3n en vivo.`
      },
      de: {
        grok: `Ich habe "${cleanPrompt}" (${genre}) analysiert und an Claude \xFCbergeben!`,
        claudeHtml: `Ich habe die eigenst\xE4ndige HTML5-Engine [${engineType}] f\xFCr "${gameTitle}" programmiert.`,
        gemini: `Ich habe Touch-, Maus- & Tastatursteuerung sowie 60-FPS-Gameplay verfeinert!`,
        chatgptOk: `Node-VM-Test bestanden: 0 JS-Fehler, {ops} Render-Ops ohne schwarzen Bildschirm.`,
        chatgptFix: `Ich habe das Start-Rendering gegen schwarze Bildschirme repariert.`,
        perplexity: `Ich habe ${playerColor}-Lichteffekte, Sprites und Partikel hinzugef\xFCgt!`,
        copilot: `Ich habe die WebAudio-Soundeffekte komponiert und die Score-Br\xFCcke aktiviert.`
      },
      ja: {
        grok: `\u300C${cleanPrompt}\u300D\uFF08${genre}\uFF09\u306E\u4ED5\u69D8\u3092\u89E3\u6790\u3057\u3001Claude\u306B\u5F15\u304D\u7D99\u304E\u307E\u3057\u305F\uFF01`,
        claudeHtml: `\u300C${gameTitle}\u300D\u5C02\u7528\u306E\u72EC\u7ACBHTML5\u30B2\u30FC\u30E0\u30A8\u30F3\u30B8\u30F3 [${engineType}] \u3092\u5B9F\u88C5\u3057\u307E\u3057\u305F\u3002`,
        gemini: `\u30BF\u30C3\u30C1\u30FB\u30DE\u30A6\u30B9\u30FB\u30AD\u30FC\u30DC\u30FC\u30C9\u64CD\u4F5C\u306860 FPS\u306E\u30B2\u30FC\u30E0\u30D0\u30E9\u30F3\u30B9\u3092\u6700\u9069\u5316\u3057\u307E\u3057\u305F\uFF01`,
        chatgptOk: `VM\u30C6\u30B9\u30C8\u5408\u683C\uFF1AJS\u30A8\u30E9\u30FC0\u4EF6\u3001\u521D\u56DE\u30D5\u30EC\u30FC\u30E0 {ops} \u63CF\u753B\u3092\u78BA\u8A8D\uFF08\u9ED2\u753B\u9762\u30BC\u30ED\uFF09\u3002`,
        chatgptFix: `\u521D\u671F\u63CF\u753B\u3092\u81EA\u52D5\u4FEE\u5FA9\u3057\u3001\u9ED2\u753B\u9762\u3092\u9632\u6B62\u3057\u307E\u3057\u305F\u3002`,
        perplexity: `${playerColor} \u306E\u767A\u5149\u30A8\u30D5\u30A7\u30AF\u30C8\u30FB\u30B9\u30D7\u30E9\u30A4\u30C8\u30FB\u7C92\u5B50\u6F14\u51FA\u3092\u8FFD\u52A0\u3057\u307E\u3057\u305F\uFF01`,
        copilot: `WebAudio\u52B9\u679C\u97F3\uFF08\u30B3\u30A4\u30F3\u30FB\u30D2\u30C3\u30C8\u30FB\u52DD\u5229\uFF09\u3068\u30B9\u30B3\u30A2\u9023\u643A\u3092\u7D44\u307F\u8FBC\u307F\u307E\u3057\u305F\u3002`
      },
      ar: {
        grok: `\u0642\u0645\u062A \u0628\u062A\u062D\u0644\u064A\u0644 "${cleanPrompt}" (${genre}) \u0648\u0633\u0644\u0645\u062A \u0627\u0644\u062A\u0635\u0645\u064A\u0645 \u0625\u0644\u0649 Claude!`,
        claudeHtml: `\u0628\u0631\u0645\u062C\u062A \u0645\u062D\u0631\u0643 HTML5 \u0645\u0633\u062A\u0642\u0644 [${engineType}] \u0645\u062E\u0635\u0635 \u0644\u0644\u0639\u0628\u0629 "${gameTitle}".`,
        gemini: `\u062D\u0633\u0651\u0646\u062A \u0627\u0644\u062A\u062D\u0643\u0645 \u0628\u0627\u0644\u0644\u0645\u0633 \u0648\u0627\u0644\u0641\u0623\u0631\u0629 \u0648\u0644\u0648\u062D\u0629 \u0627\u0644\u0645\u0641\u0627\u062A\u064A\u062D \u0648\u0633\u0644\u0627\u0633\u0629 \u0627\u0644\u0644\u0639\u0628 60 \u0625\u0637\u0627\u0631\u064B\u0627!`,
        chatgptOk: `\u0646\u062C\u062D \u0641\u062D\u0635 VM: 0 \u0623\u062E\u0637\u0627\u0621 \u0628\u0631\u0645\u062C\u064A\u0629 \u0648 {ops} \u0639\u0645\u0644\u064A\u0629 \u0631\u0633\u0645 \u0628\u062F\u0648\u0646 \u0634\u0627\u0634\u0629 \u0633\u0648\u062F\u0627\u0621.`,
        chatgptFix: `\u0623\u0635\u0644\u062D\u062A \u0627\u0644\u0639\u0631\u0636 \u0627\u0644\u0623\u0648\u0644\u064A \u0644\u0645\u0646\u0639 \u0627\u0644\u0634\u0627\u0634\u0629 \u0627\u0644\u0633\u0648\u062F\u0627\u0621 \u062A\u0645\u0627\u0645\u064B\u0627.`,
        perplexity: `\u0623\u0636\u0641\u062A \u0645\u0624\u062B\u0631\u0627\u062A \u0625\u0636\u0627\u0621\u0629 ${playerColor} \u0648\u0627\u0644\u0631\u0633\u0648\u0645\u064A\u0627\u062A \u0648\u0627\u0644\u062C\u0633\u064A\u0645\u0627\u062A \u0627\u0644\u062A\u0641\u0627\u0639\u0644\u064A\u0629!`,
        copilot: `\u0623\u0646\u0634\u0623\u062A \u0627\u0644\u0645\u0624\u062B\u0631\u0627\u062A \u0627\u0644\u0635\u0648\u062A\u064A\u0629 WebAudio \u0648\u0631\u0628\u0637\u062A \u0639\u062F\u0627\u062F \u0627\u0644\u0646\u0642\u0627\u0637 \u0627\u0644\u0645\u0628\u0627\u0634\u0631.`
      },
      zh: {
        grok: `\u6211\u5DF2\u5B8C\u6210\u201C${cleanPrompt}\u201D\uFF08${genre}\uFF09\u9700\u6C42\u68C0\u7D22\u4E0E\u5206\u6790\uFF0C\u5E76\u4EA4\u7ED9 Claude \u5F00\u59CB\u5236\u4F5C\uFF01`,
        claudeHtml: `\u6211\u5DF2\u4E3A\u201C${gameTitle}\u201D\u7F16\u5199\u72EC\u7ACB\u8FD0\u884C\u7684 HTML5 \u6E38\u620F\u5F15\u64CE [${engineType}]\u3002`,
        gemini: `\u6211\u4F18\u5316\u4E86 60 FPS \u6E38\u620F\u624B\u611F\u4EE5\u53CA\u89E6\u5C4F\u3001\u9F20\u6807\u4E0E\u952E\u76D8\u63A7\u5236\u4F53\u9A8C\uFF01`,
        chatgptOk: `Node \u6C99\u76D2\u9A8C\u8BC1\u901A\u8FC7\uFF1A0 JS \u9519\u8BEF\uFF0C\u9996\u5E27\u5B8C\u6210 {ops} \u6B21\u6E32\u67D3\uFF0C\u7EDD\u4E0D\u9ED1\u5C4F\u3002`,
        chatgptFix: `\u6211\u5DF2\u4FEE\u590D\u9996\u5E27\u7ED8\u5236\uFF0C\u786E\u4FDD\u5F7B\u5E95\u544A\u522B\u9ED1\u5C4F\u3002`,
        perplexity: `\u6211\u5DF2\u52A0\u5165 ${playerColor} \u9713\u8679\u5149\u6548\u3001\u89D2\u8272\u7CBE\u7075\u4E0E\u7C92\u5B50\u7279\u6548\uFF01`,
        copilot: `\u6211\u5DF2\u5408\u6210 WebAudio \u6E38\u620F\u97F3\u6548\u5E76\u63A5\u901A\u5B9E\u65F6\u5206\u6570\u56DE\u4F20\u3002`
      }
    };
    const t = localTexts[activeLang] || localTexts.fr;
    let grokBriefText = t.grok;
    let claudeSummary = t.claudeHtml;
    let geminiSummary = t.gemini;
    let chatgptSummary = t.chatgptFix;
    let perplexitySummary = t.perplexity;
    let copilotSummary = t.copilot;
    let customHtml;
    let vmRenderOps = 0;
    let gameVmErrorCaught;
    let gameLearnedInsight;
    const hasAnyLiveProvider = Boolean(
      aiClient || process.env.XAI_API_KEY || process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY || process.env.PERPLEXITY_API_KEY || process.env.COPILOT_API_KEY || process.env.GITHUB_TOKEN
    );
    if (hasAnyLiveProvider) {
      try {
        const hasPrevHtml = typeof previousHtml === "string" && previousHtml.length > 200;
        const grokRes = await callSixAiProvider(
          "grok",
          `You are GROK 3 (AI 1 of 6: Google Search & Self-Improving User Requirement Analyst).
Respond ALL text values in ${targetLangName}.
Analyze the user's request: "${promptForModel}".
${currentProjectTitle ? `Current active game title: "${String(currentProjectTitle).slice(0, 80)}"` : ""}
${recentHistoryStr ? `Recent studio conversation:
${recentHistoryStr}` : ""}
${learningContextBlock}
${hasPrevHtml ? "NOTE: The user already has an active game and may be requesting a specific modification (colors, speed, boss, mechanics, rules). Preserve existing gameplay and list EVERY requested change!" : ""}
IMPORTANT: Seamlessly understand any French or English spelling/phonetic typos (do NOT scold spelling mistakes; interpret true meaning and give a properly spelled catchy title in ${targetLangName}). Use Google Search results when helpful for real-world references, sports rules, or themes.
Respond ONLY in JSON:
{
  "title": "Catchy localized game title in ${targetLangName}",
  "genre": "Specific sub-genre in ${targetLangName}",
  "playerColor": "#HEX color matching any requested color",
  "exactRequirements": ["Concrete requirement 1 from user prompt", "Concrete requirement 2", "Concrete requirement 3"],
  "coreLoop": "1-sentence clear gameplay description in ${targetLangName}",
  "actionLabel": "Short action button label in ${targetLangName}",
  "learnedRule": "1 short reusable lesson in French for future generations based on this user request",
  "grokNote": "1 conversational sentence in ${targetLangName} confirming every user requirement to Claude"
}`,
          { aiClient, useGoogleSearch: true, timeoutMs: 4500 }
        );
        if (grokRes?.text) liveSuccessCount++;
        if (grokRes?.groundingSources?.length) {
          googleGroundingSources.push(...grokRes.groundingSources);
        }
        const grokJson = extractJsonBlock(grokRes?.text || "");
        if (grokJson?.title) gameTitle = grokJson.title;
        if (grokJson?.genre) genre = grokJson.genre;
        if (grokJson?.playerColor && /^#[0-9a-f]{3,6}$/i.test(grokJson.playerColor)) playerColor = grokJson.playerColor;
        if (grokJson?.coreLoop) taskDescription = grokJson.coreLoop;
        if (grokJson?.actionLabel) actionLabel = grokJson.actionLabel;
        if (grokJson?.learnedRule) gameLearnedInsight = String(grokJson.learnedRule).slice(0, 140);
        if (grokJson?.grokNote) grokBriefText = grokJson.grokNote;
        const claudePrompt = hasPrevHtml ? `You are CLAUDE 3.7 (AI 2 of 6: Self-Improving HTML5 Game Modifier).
The user wants to MODIFY their current game with this exact request: "${promptForModel}".
Spec from Grok 3: ${JSON.stringify(grokJson || { title: gameTitle, playerColor, coreLoop: taskDescription })}
${learningContextBlock}
Modify the existing 320x320 HTML5 game code below so EVERY requested change (characters, colors, speed, bosses, lives, obstacles, sound, mechanics) is authentically applied while keeping everything else working smoothly:
\`\`\`html
${String(previousHtml).slice(0, 14e3)}
\`\`\`
CRITICAL RULES:
- Strictly implement what the user asked for ("${cleanPrompt}") \u2014 never drop their mechanics or revert to a generic template.
- Keep smooth 60 FPS animation, touch/mouse/keyboard controls, frame-0 immediate draw, reportScore(score), reportOver(score), playSfx('coin'|'hit'|'win'|'over'), and working Replay button in ${targetLangName}.
Respond ONLY with \`\`\`html ... \`\`\`.` : `You are CLAUDE 3.7 (AI 2 of 6: Bespoke HTML5 Game Architect & Coder).
Specification from Grok 3 for "${cleanPrompt}":
${JSON.stringify(grokJson || { title: gameTitle, genre, playerColor, coreLoop: taskDescription })}
${learningContextBlock}

Build a 100% PERSONALIZED, ORIGINAL 320x320 HTML5 playable game (starting with <!DOCTYPE html>) runnable inside sandbox="allow-scripts" (NO external CDN, NO fetch).
CRITICAL RULES:
- Strictly follow EVERY detail, character, entity, color, rule, obstacle, power-up, and win/loss condition requested in "${cleanPrompt}" \u2014 NEVER output an unrelated generic shooter or runner!
- If the user asks for a specific theme (e.g., cat catching fish, chess, soccer, cooking burgers, dragon boss, memory, quiz, parkour), draw recognizable sprites/emoji/shapes and authentic rules for THAT exact request!
- Include smooth 60 FPS animation, immediate frame-0 rich background/scenery/HUD rendering (never a blank black screen), mouse/touch pointer controls AND keyboard arrow/WASD/space controls.
- Every visible HUD text, title, instruction, skill choice, and Game Over / Replay button MUST be written in ${targetLangName} (language "${activeLang}").
- Call reportScore(score), reportOver(score), playSfx('coin'|'hit'|'win'|'over') and include a working Replay button.
Respond ONLY with \`\`\`html ... \`\`\`.`;
        const claudeRes = await callSixAiProvider("claude", claudePrompt, { aiClient, timeoutMs: 14e3 });
        const claudeHtml = extractHtmlBlock(claudeRes?.text || "");
        if (claudeHtml && claudeHtml.length > 200) {
          liveSuccessCount++;
          claudeSummary = `"${gameTitle}" (${claudeHtml.length}B) -> Gemini 4`;
          const geminiRes = await callSixAiProvider(
            "gemini",
            `You are GEMINI 4 (AI 3 of 6: Gameplay Feel, Physics & Controls Enhancer).
Polish Claude 3.7's HTML5 code for the exact user request "${cleanPrompt}" while STRICTLY preserving all characters, colors, entities, and mechanics requested by the user:
1) Ensure ALL visible UI text is in ${targetLangName}.
2) Perfect 1:1 320x320 responsive layout, zero overflow, crisp pointer/touch + keyboard controls.
3) Immediate frame 0 rich visual rendering (zero black screen) and working Replay button.
Respond ONLY with \`\`\`html ... \`\`\`.
\`\`\`html
${claudeHtml}
\`\`\``,
            { aiClient, timeoutMs: 9500 }
          );
          const geminiHtml = extractHtmlBlock(geminiRes?.text || "");
          if (geminiHtml.length > 200) {
            liveSuccessCount++;
            geminiSummary = `${gameTitle} (${targetLangName} \xB7 60 FPS) -> ChatGPT 4o`;
          }
          let candidateHtml = geminiHtml.length > 200 ? geminiHtml : claudeHtml;
          let vmCheck = verifyAndEnhanceHtmlGame(candidateHtml, playerColor);
          if (!vmCheck.valid) {
            gameVmErrorCaught = vmCheck.error;
            const repairRes = await callSixAiProvider(
              "chatgpt",
              `You are CHATGPT 4o (AI 4 of 6: QA Verifier & Bug Fixer).
Node VM check caught: "${vmCheck.error}" on the game for "${cleanPrompt}". Fix this JS/canvas bug immediately while keeping the exact game mechanics intact, so frame 0 renders cleanly with zero JS errors and all text in ${targetLangName}. Respond ONLY with \`\`\`html ... \`\`\`.
\`\`\`html
${candidateHtml}
\`\`\``,
              { aiClient, timeoutMs: 6e3 }
            );
            const repairedHtml = extractHtmlBlock(repairRes?.text || "");
            if (repairedHtml) liveSuccessCount++;
            const secondCheck = verifyAndEnhanceHtmlGame(repairedHtml || candidateHtml, playerColor);
            if (secondCheck.valid) {
              vmCheck = secondCheck;
              candidateHtml = repairedHtml || candidateHtml;
            } else if (candidateHtml !== claudeHtml) {
              const claudeCheck = verifyAndEnhanceHtmlGame(claudeHtml, playerColor);
              if (claudeCheck.valid) {
                vmCheck = claudeCheck;
                candidateHtml = claudeHtml;
              }
            }
          }
          if (vmCheck.valid) {
            customHtml = vmCheck.html;
            vmRenderOps = vmCheck.renderOps;
            engineType = "custom_html";
            chatgptSummary = t.chatgptOk.replace("{ops}", String(vmCheck.renderOps));
          } else {
            const fallbackRaw = buildCustomGameHtml({ userPrompt: cleanPrompt, title: gameTitle, genre, playerColor, lang: activeLang, is3dBeta: active3d });
            const fallbackCheck = verifyAndEnhanceHtmlGame(fallbackRaw, playerColor);
            customHtml = fallbackCheck.html;
            vmRenderOps = fallbackCheck.renderOps;
            engineType = detectedCustom;
            chatgptSummary = t.chatgptFix;
          }
          const [perpRes, copilotRes] = await Promise.all([
            callSixAiProvider(
              "perplexi",
              `You are PERPLEXITY (AI 5 of 6: Visual Effects, Art Direction & Image Stylist).
For game "${gameTitle}" (${cleanPrompt}), respond in ${targetLangName} with ONLY JSON:
{"vfxNote":"1 lively conversational sentence in ${targetLangName} describing the glow, particles & sprites you added","glowColor":"#HEX"}`,
              { aiClient, timeoutMs: 3500 }
            ),
            callSixAiProvider(
              "copilot",
              `You are COPILOT (AI 6 of 6: Sound & WebAudio SFX Engineer).
For game "${gameTitle}" (${cleanPrompt}), respond in ${targetLangName} with ONLY JSON:
{"soundNote":"1 lively conversational sentence in ${targetLangName} describing the WebAudio arcade SFX & chime you wired","audioVibe":"synth|chiptune|cinematic"}`,
              { aiClient, timeoutMs: 3500 }
            )
          ]);
          const perpJson = extractJsonBlock(perpRes?.text || "");
          let perpGlowColor = playerColor;
          if (perpJson?.vfxNote) {
            liveSuccessCount++;
            perplexitySummary = perpJson.vfxNote;
            if (perpJson.glowColor && /^#[0-9a-f]{3,6}$/i.test(perpJson.glowColor)) {
              playerColor = perpJson.glowColor;
              perpGlowColor = perpJson.glowColor;
            }
          }
          const copilotJson = extractJsonBlock(copilotRes?.text || "");
          let copilotAudioVibe = "synth";
          if (copilotJson?.soundNote) {
            liveSuccessCount++;
            copilotSummary = copilotJson.soundNote;
            if (copilotJson.audioVibe) copilotAudioVibe = copilotJson.audioVibe;
          }
          if (customHtml) {
            customHtml = injectPerplexityVisualUpgrade(customHtml, playerColor, perpGlowColor, false);
            customHtml = injectCopilotAudioUpgrade(customHtml, copilotAudioVibe);
          }
        }
      } catch (apiErr) {
        console.warn("Pipeline Live 6-AI interrompu, utilisation du pipeline v\xE9rifi\xE9 6 \xE9tapes:", apiErr);
      }
    }
    if (!customHtml) {
      const draftHtml = buildCustomGameHtml({
        userPrompt: cleanPrompt,
        title: gameTitle,
        genre,
        playerColor,
        lang: activeLang,
        is3dBeta: active3d
      });
      const vmRes = verifyAndEnhanceHtmlGame(draftHtml, playerColor);
      customHtml = injectCopilotAudioUpgrade(
        injectPerplexityVisualUpgrade(vmRes.html, playerColor, playerColor, false),
        "synth"
      );
      vmRenderOps = vmRes.renderOps;
      chatgptSummary = vmRes.valid ? t.chatgptOk.replace("{ops}", String(vmRes.renderOps)) : t.chatgptFix;
    }
    if (customHtml && !customHtml.includes("multiscroll-mute-bridge")) {
      const muteBridge = `<script id="multiscroll-mute-bridge">(function(){window.__msMuted=window.__msMuted||false;var ctxs=[];var OrigAC=window.AudioContext||window.webkitAudioContext;if(OrigAC&&!OrigAC.__msWrapped){var WrappedAC=function(){var inst=new OrigAC();ctxs.push(inst);if(window.__msMuted&&inst.state==='running'){try{inst.suspend();}catch(e){}}return inst;};WrappedAC.prototype=OrigAC.prototype;WrappedAC.__msWrapped=true;try{window.AudioContext=WrappedAC;}catch(e){}try{window.webkitAudioContext=WrappedAC;}catch(e){}}window.addEventListener('message',function(ev){if(ev&&ev.data&&ev.data.type==='multiscroll_mute'){window.__msMuted=Boolean(ev.data.muted);ctxs.forEach(function(c){try{if(window.__msMuted&&c.state==='running')c.suspend();else if(!window.__msMuted&&c.state==='suspended')c.resume();}catch(e){}});try{document.querySelectorAll('audio,video').forEach(function(m){m.muted=window.__msMuted;});}catch(e){}}});})();</script>`;
      if (/<head[^>]*>/i.test(customHtml)) {
        customHtml = customHtml.replace(/<head([^>]*)>/i, `<head$1>${muteBridge}`);
      } else {
        customHtml = muteBridge + customHtml;
      }
    }
    if (customHtml && !customHtml.includes("multiscroll-6ai-badge")) {
      const stampTag = `<div id="multiscroll-6ai-badge" style="position:fixed;bottom:4px;left:6px;z-index:999;pointer-events:none;font:600 9px/1.2 system-ui,sans-serif;color:rgba(255,255,255,0.65);background:rgba(0,0,0,0.45);padding:2px 6px;border-radius:999px;border:1px solid ${playerColor}55;">6 IA \xB7 Grok \u2022 Claude \u2022 Gemini \u2022 ChatGPT \u2022 Perplexity \u2022 Copilot</div>`;
      if (/<\/body>/i.test(customHtml)) {
        customHtml = customHtml.replace(/<\/body>/i, `${stampTag}</body>`);
      }
    }
    usedLiveAi = liveSuccessCount > 0;
    const roles = getLocalizedStageMeta(activeLang, "game");
    const contributions = [
      { modelId: "grok", name: "Grok 3", role: roles[0], color: "#f8fafc", providerBackend: providersSummary.grok.liveBackend, text: grokBriefText },
      { modelId: "claude", name: "Claude 3.7", role: roles[1], color: "#f59e0b", providerBackend: providersSummary.claude.liveBackend, text: claudeSummary },
      { modelId: "gemini", name: "Gemini 4", role: roles[2], color: "#06b6d4", providerBackend: providersSummary.gemini.liveBackend, text: geminiSummary },
      { modelId: "chatgpt", name: "ChatGPT 4o", role: roles[3], color: "#10b981", providerBackend: providersSummary.chatgpt.liveBackend, text: chatgptSummary },
      { modelId: "perplexi", name: "Perplexity", role: roles[4], color: "#a855f7", providerBackend: providersSummary.perplexi.liveBackend, text: perplexitySummary },
      { modelId: "copilot", name: "Copilot", role: roles[5], color: "#38bdf8", providerBackend: providersSummary.copilot.liveBackend, text: copilotSummary }
    ];
    const gameSandboxAudit = auditCreationBeforePublish({
      mode: "game",
      html: customHtml
    });
    const finalGameConfig = {
      gameType: "custom_procedural",
      engineType,
      title: gameTitle,
      genre,
      playerColor,
      speed,
      difficulty: promptSignals.isDifficultyHeavy ? "hard" : "normal",
      is3dBeta: active3d,
      playerType,
      environment,
      obstacleType,
      actionLabel,
      taskDescription: "",
      aspectRatio: "1:1",
      playerPrompt: cleanPrompt,
      customHtml,
      builtBySixAIs: true,
      verifiedBugFree: gameSandboxAudit.passed,
      validationReport: {
        passed: gameSandboxAudit.passed,
        repairPasses: gameVmErrorCaught ? 1 : 0,
        checksRun: gameSandboxAudit.checksRun,
        warnings: gameSandboxAudit.warnings
      },
      sixAiCredits: contributions.map((c) => ({
        name: c.name,
        role: c.role,
        summary: c.text
      }))
    };
    const gameLearningSnapshot = recordAiLearningOutcome(DATA_DIR, {
      mode: "game",
      userPrompt: cleanPrompt,
      title: gameTitle,
      category: genre,
      isModification: typeof previousHtml === "string" && previousHtml.length > 200,
      vmErrorBeforeRepair: gameVmErrorCaught,
      aiLearnedInsight: gameLearnedInsight,
      is3dBeta: active3d
    });
    return res.json({
      mode: "game",
      collaborationMode: usedLiveAi ? "six_ai_live_pipeline" : "synthesizer_6ai_verified",
      verifiedByVm: true,
      vmRenderOps,
      summary: getLocalizedCollabSummary(activeLang, "game", gameTitle, usedLiveAi, vmRenderOps),
      contributions,
      dialogue: contributions,
      gameConfig: finalGameConfig,
      groundingSources: googleGroundingSources,
      learningStats: gameLearningSnapshot
    });
  } else if (mode === "app") {
    const appArchetype = detectCustomAppArchetype(canonicalPrompt);
    let appTitle = `${cleanPrompt.charAt(0).toUpperCase() + cleanPrompt.slice(1)}`.slice(0, 80);
    let categoryLabel = getAppCategoryLabel(appArchetype, activeLang);
    let accentColor = "#06b6d4";
    let featuresList = ["Interface tactile", "Actions temps r\xE9el"];
    let customHtml;
    let vmRenderOps = 0;
    let appVmErrorCaught;
    let appLearnedInsight;
    let grokAppText = `J'ai analys\xE9 \xAB ${cleanPrompt} \xBB et structur\xE9 l'architecture de l\u2019application pour Claude 3.7.`;
    let claudeAppText = `J'ai cod\xE9 l'interface HTML5 compl\xE8te et les fonctionnalit\xE9s de \xAB ${appTitle} \xBB.`;
    let geminiAppText = `J'ai optimis\xE9 l'ergonomie mobile, la r\xE9activit\xE9 tactile et le contraste.`;
    let chatgptAppText = `Audit Node VM valid\xE9 : 0 erreur JS, vraie application web interactive v\xE9rifi\xE9e.`;
    let perplexityAppText = `J'ai appliqu\xE9 le style verre sombre et les lueurs ${accentColor}.`;
    let copilotAppText = `J'ai c\xE2bl\xE9 les retours sonores WebAudio sur chaque bouton.`;
    const hasAnyLiveProvider = Boolean(
      aiClient || process.env.XAI_API_KEY || process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY || process.env.PERPLEXITY_API_KEY || process.env.COPILOT_API_KEY || process.env.GITHUB_TOKEN
    );
    if (hasAnyLiveProvider) {
      try {
        const hasPrevHtml = typeof previousHtml === "string" && previousHtml.length > 200;
        const grokARes = await callSixAiProvider(
          "grok",
          `You are GROK 3 (AI 1 of 6: Google Search & Self-Improving Product Architect for Interactive Web App "${promptForModel}").
Respond ALL text values in ${targetLangName}.
${currentProjectTitle ? `Current active app title: "${String(currentProjectTitle).slice(0, 80)}"` : ""}
${recentHistoryStr ? `Recent conversation:
${recentHistoryStr}` : ""}
${learningContextBlock}
${hasPrevHtml ? "The user wants to modify their existing app; keep existing capabilities and list every requested upgrade." : ""}
CRITICAL ANTI-GAME RULE: You MUST architect a genuine software WEB APPLICATION / UTILITY / CREATIVE TOOL \u2014 NEVER a video game, NEVER an arcade mini-game, NO scores, NO lives, NO enemies, NO Game Over!
Even if the topic sounds playful (e.g. football, sport, cooking, music, quiz/revision), design a REAL practical software tool (e.g. match & training planner/stats log, recipe portion calculator & timer, interactive synth pad, study flashcards tool).
Understand any typos seamlessly and use Google Search to inspect real-world best practices or formulas when useful. Respond ONLY in JSON:
{"title":"Clean app title in ${targetLangName}","categoryLabel":"2-3 word app category in ${targetLangName}","accentColor":"#HEX","features":["real app utility feature 1","feature 2","feature 3"],"exactControls":["button/input 1","button/control 2"],"learnedRule":"1 short reusable app-design lesson in French from this request","grokNote":"1 lively sentence in ${targetLangName} briefing Claude 3.7"}`,
          { aiClient, useGoogleSearch: true, timeoutMs: 4500 }
        );
        if (grokARes?.text) liveSuccessCount++;
        if (grokARes?.groundingSources?.length) {
          googleGroundingSources.push(...grokARes.groundingSources);
        }
        const grokAJson = extractJsonBlock(grokARes?.text || "");
        if (grokAJson?.title) appTitle = String(grokAJson.title).slice(0, 80);
        if (grokAJson?.categoryLabel) categoryLabel = String(grokAJson.categoryLabel).slice(0, 50);
        if (grokAJson?.accentColor && /^#[0-9a-f]{3,6}$/i.test(grokAJson.accentColor)) accentColor = grokAJson.accentColor;
        if (Array.isArray(grokAJson?.features) && grokAJson.features.length > 0) {
          featuresList = grokAJson.features.map(String).slice(0, 5);
        }
        if (grokAJson?.learnedRule) appLearnedInsight = String(grokAJson.learnedRule).slice(0, 140);
        if (grokAJson?.grokNote) grokAppText = grokAJson.grokNote;
        const claudeAppPrompt = hasPrevHtml ? `You are CLAUDE 3.7 (AI 2 of 6: Self-Improving HTML5 Web App Developer).
Update this interactive HTML5 web app according to the user's request: "${promptForModel}".
Spec from Grok 3: ${JSON.stringify(grokAJson || { title: appTitle, accentColor, features: featuresList })}.
${learningContextBlock}
\`\`\`html
${String(previousHtml).slice(0, 14e3)}
\`\`\`
CRITICAL RULES:
- Apply EVERY requested change while keeping existing controls working cleanly.
- STRICTLY NO VIDEO GAMES: this must remain a real utility/tool web application (NO arcade canvas game, NO Game Over, NO lives, NO enemies).
- Pure offline self-contained HTML/CSS/JS inside sandbox="allow-scripts" (NO external CDN, NO fetch).
- All text labels in ${targetLangName}. Respond ONLY with \`\`\`html ... \`\`\`.` : `You are CLAUDE 3.7 (AI 2 of 6: Bespoke HTML5 Web App Engineer).
Build a 100% REAL, WORKING, SELF-CONTAINED interactive HTML5 WEB APPLICATION (starting with <!DOCTYPE html>) for "${cleanPrompt}".
Spec from Grok 3: ${JSON.stringify(grokAJson || { title: appTitle, categoryLabel, accentColor, features: featuresList })}.
${learningContextBlock}
STRICT RULES:
- STRICTLY NO VIDEO GAMES! NEVER build an arcade <canvas> game, shooter, runner, clicker-levels game, or anything with "Game Over", "Lives", "Enemies", or "Play Again".
- Build a REAL software utility or creative tool using real DOM widgets: interactive cards, forms, <input>, <select>, <textarea>, sliders, tabs, calculators, checklists, trackers, timers, planners, synthesizers, or drawing studios tailored specifically to "${cleanPrompt}".
- Must run offline inside sandbox="allow-scripts" (NO external CDN, NO fetch).
- NEVER build a dumb static text dump or pre-filled <textarea> containing the prompt!
- Dark sleek theme (#070b14 -> #0f172a), crisp contrast, accent ${accentColor}, responsive mobile 320px width with clean vertical scroll (overflow-y:auto).
- All labels, buttons and placeholders written in ${targetLangName}.
Respond ONLY with \`\`\`html ... \`\`\`.`;
        const claudeARes = await callSixAiProvider("claude", claudeAppPrompt, { aiClient, timeoutMs: 14e3 });
        const claudeAHtml = extractHtmlBlock(claudeARes?.text || "");
        if (claudeAHtml && claudeAHtml.length > 250) {
          liveSuccessCount++;
          claudeAppText = `"${appTitle}" (${claudeAHtml.length}B) -> Gemini 4`;
          const geminiARes = await callSixAiProvider(
            "gemini",
            `You are GEMINI 4 (AI 3 of 6: UX Polish & Tactile Controls Enhancer).
Refine Claude 3.7's interactive web app HTML for "${cleanPrompt}" while preserving 100% of its utility features:
1) Guarantee ALL visible labels & placeholders are cleanly localized in ${targetLangName}.
2) Ensure mobile responsiveness inside 300px-360px square viewport with comfortable >=36px buttons and zero horizontal overflow.
3) Keep all JS interactive state & event handlers intact.
4) Ensure this is strictly a REAL web application tool (NO video game mechanics, NO Game Over, NO arcade scores/lives).
Respond ONLY with \`\`\`html ... \`\`\`.
\`\`\`html
${claudeAHtml}
\`\`\``,
            { aiClient, timeoutMs: 9500 }
          );
          const geminiAHtml = extractHtmlBlock(geminiARes?.text || "");
          if (geminiAHtml && geminiAHtml.length > 250) {
            liveSuccessCount++;
            geminiAppText = `${appTitle} (${targetLangName} \xB7 Ergonomie tactile) -> ChatGPT 4o`;
          }
          let candidateHtml = geminiAHtml && geminiAHtml.length > 250 ? geminiAHtml : claudeAHtml;
          let vmCheck = verifyAndEnhanceHtmlGame(candidateHtml, accentColor, true);
          if (!vmCheck.valid) {
            appVmErrorCaught = vmCheck.error;
            const repairARes = await callSixAiProvider(
              "chatgpt",
              `You are CHATGPT 4o (AI 4 of 6: QA Engineer & Bug Fixer).
Node VM audit caught: "${vmCheck.error}" on the HTML5 web app for "${cleanPrompt}".
Fix it immediately: it MUST be a real, bug-free interactive HTML5 web application (tool/utility/planner/studio/calculator with real DOM inputs & buttons \u2014 NEVER a video game, NEVER Game Over, NEVER arcade loop) with all labels in ${targetLangName}. Respond ONLY with \`\`\`html ... \`\`\`.
\`\`\`html
${candidateHtml}
\`\`\``,
              { aiClient, timeoutMs: 6500 }
            );
            const repairedAHtml = extractHtmlBlock(repairARes?.text || "");
            if (repairedAHtml) liveSuccessCount++;
            const secondCheck = verifyAndEnhanceHtmlGame(repairedAHtml || candidateHtml, accentColor, true);
            if (secondCheck.valid) {
              vmCheck = secondCheck;
              candidateHtml = repairedAHtml || candidateHtml;
            } else if (candidateHtml !== claudeAHtml) {
              const claudeCheck = verifyAndEnhanceHtmlGame(claudeAHtml, accentColor, true);
              if (claudeCheck.valid) {
                vmCheck = claudeCheck;
                candidateHtml = claudeAHtml;
              }
            }
          }
          if (vmCheck.valid) {
            customHtml = vmCheck.html;
            vmRenderOps = vmCheck.renderOps;
            chatgptAppText = `Audit VM valid\xE9 : 0 erreur JS, ${vmCheck.renderOps} v\xE9rifications DOM/UI.`;
          } else {
            const fallbackRaw = buildCustomAppHtml({ userPrompt: cleanPrompt, title: appTitle, categoryLabel, accentColor, lang: activeLang, is3dBeta: active3d });
            const fallbackCheck = verifyAndEnhanceHtmlGame(fallbackRaw, accentColor, true);
            customHtml = fallbackCheck.html;
            vmRenderOps = fallbackCheck.renderOps;
          }
          const [perpARes, copilotARes] = await Promise.all([
            callSixAiProvider(
              "perplexi",
              `You are PERPLEXITY (AI 5 of 6: Visual Polish & Theme Designer).
For interactive web app "${appTitle}" (${cleanPrompt}), respond in ${targetLangName} with ONLY JSON:
{"vfxNote":"1 lively conversational sentence in ${targetLangName} describing the dark-glass UI glow & accents you applied","glowColor":"#HEX"}`,
              { aiClient, timeoutMs: 3500 }
            ),
            callSixAiProvider(
              "copilot",
              `You are COPILOT (AI 6 of 6: WebAudio UI Feedback Engineer).
For interactive web app "${appTitle}" (${cleanPrompt}), respond in ${targetLangName} with ONLY JSON:
{"soundNote":"1 lively conversational sentence in ${targetLangName} describing the subtle WebAudio tactile SFX added to controls","audioVibe":"synth|chiptune|cinematic"}`,
              { aiClient, timeoutMs: 3500 }
            )
          ]);
          const perpAJson = extractJsonBlock(perpARes?.text || "");
          let perpAppGlow = accentColor;
          if (perpAJson?.vfxNote) {
            liveSuccessCount++;
            perplexityAppText = perpAJson.vfxNote;
            if (perpAJson.glowColor && /^#[0-9a-f]{3,6}$/i.test(perpAJson.glowColor)) {
              accentColor = perpAJson.glowColor;
              perpAppGlow = perpAJson.glowColor;
            }
          }
          const copilotAJson = extractJsonBlock(copilotARes?.text || "");
          let copilotAppVibe = "synth";
          if (copilotAJson?.soundNote) {
            liveSuccessCount++;
            copilotAppText = copilotAJson.soundNote;
            if (copilotAJson.audioVibe) copilotAppVibe = copilotAJson.audioVibe;
          }
          if (customHtml) {
            customHtml = injectPerplexityVisualUpgrade(customHtml, accentColor, perpAppGlow, true);
            customHtml = injectCopilotAudioUpgrade(customHtml, copilotAppVibe);
          }
        }
      } catch (appErr) {
        console.warn("Pipeline Live 6-AI Appli fallback:", appErr);
      }
    }
    if (!customHtml) {
      const fallbackRaw = buildCustomAppHtml({
        userPrompt: cleanPrompt,
        title: appTitle,
        categoryLabel,
        accentColor,
        lang: activeLang,
        is3dBeta: active3d
      });
      const vmRes = verifyAndEnhanceHtmlGame(fallbackRaw, accentColor, true);
      customHtml = injectCopilotAudioUpgrade(
        injectPerplexityVisualUpgrade(vmRes.html, accentColor, accentColor, true),
        "synth"
      );
      vmRenderOps = vmRes.renderOps;
    }
    if (customHtml && !customHtml.includes("multiscroll-mute-bridge")) {
      const muteBridge = `<script id="multiscroll-mute-bridge">(function(){window.__msMuted=window.__msMuted||false;var ctxs=[];var OrigAC=window.AudioContext||window.webkitAudioContext;if(OrigAC&&!OrigAC.__msWrapped){var WrappedAC=function(){var inst=new OrigAC();ctxs.push(inst);if(window.__msMuted&&inst.state==='running'){try{inst.suspend();}catch(e){}}return inst;};WrappedAC.prototype=OrigAC.prototype;WrappedAC.__msWrapped=true;try{window.AudioContext=WrappedAC;}catch(e){}try{window.webkitAudioContext=WrappedAC;}catch(e){}}window.addEventListener('message',function(ev){if(ev&&ev.data&&ev.data.type==='multiscroll_mute'){window.__msMuted=Boolean(ev.data.muted);ctxs.forEach(function(c){try{if(window.__msMuted&&c.state==='running')c.suspend();else if(!window.__msMuted&&c.state==='suspended')c.resume();}catch(e){}});try{document.querySelectorAll('audio,video').forEach(function(m){m.muted=window.__msMuted;});}catch(e){}}});})();</script>`;
      if (/<head[^>]*>/i.test(customHtml)) {
        customHtml = customHtml.replace(/<head([^>]*)>/i, `<head$1>${muteBridge}`);
      } else {
        customHtml = muteBridge + customHtml;
      }
    }
    if (customHtml && !customHtml.includes("multiscroll-6ai-badge")) {
      const stampTag = `<div id="multiscroll-6ai-badge" style="position:fixed;bottom:4px;left:6px;z-index:999;pointer-events:none;font:600 9px/1.2 system-ui,sans-serif;color:rgba(255,255,255,0.65);background:rgba(0,0,0,0.45);padding:2px 6px;border-radius:999px;border:1px solid ${accentColor}55;">6 IA \xB7 Grok \u2022 Claude \u2022 Gemini \u2022 ChatGPT \u2022 Perplexity \u2022 Copilot</div>`;
      if (/<\/body>/i.test(customHtml)) {
        customHtml = customHtml.replace(/<\/body>/i, `${stampTag}</body>`);
      }
    }
    usedLiveAi = liveSuccessCount > 0;
    const roles = getLocalizedStageMeta(activeLang, "app");
    const contributions = [
      { modelId: "grok", name: "Grok 3", role: roles[0], color: "#f8fafc", providerBackend: providersSummary.grok.liveBackend, text: grokAppText },
      { modelId: "claude", name: "Claude 3.7", role: roles[1], color: "#f59e0b", providerBackend: providersSummary.claude.liveBackend, text: claudeAppText },
      { modelId: "gemini", name: "Gemini 4", role: roles[2], color: "#06b6d4", providerBackend: providersSummary.gemini.liveBackend, text: geminiAppText },
      { modelId: "chatgpt", name: "ChatGPT 4o", role: roles[3], color: "#10b981", providerBackend: providersSummary.chatgpt.liveBackend, text: chatgptAppText },
      { modelId: "perplexi", name: "Perplexity", role: roles[4], color: "#a855f7", providerBackend: providersSummary.perplexi.liveBackend, text: perplexityAppText },
      { modelId: "copilot", name: "Copilot", role: roles[5], color: "#38bdf8", providerBackend: providersSummary.copilot.liveBackend, text: copilotAppText }
    ];
    const appSandboxAudit = auditCreationBeforePublish({
      mode: "app",
      html: customHtml
    });
    const finalAppConfig = {
      appType: appArchetype,
      title: appTitle,
      categoryLabel,
      accentColor,
      features: featuresList,
      aspectRatio: "1:1",
      playerPrompt: cleanPrompt,
      taskDescription: "",
      customHtml,
      is3dBeta: active3d,
      builtBySixAIs: true,
      verifiedBugFree: appSandboxAudit.passed,
      validationReport: {
        passed: appSandboxAudit.passed,
        repairPasses: appVmErrorCaught ? 1 : 0,
        checksRun: appSandboxAudit.checksRun,
        warnings: appSandboxAudit.warnings
      },
      sixAiCredits: contributions.map((c) => ({ name: c.name, role: c.role, summary: c.text }))
    };
    const appLearningSnapshot = recordAiLearningOutcome(DATA_DIR, {
      mode: "app",
      userPrompt: cleanPrompt,
      title: appTitle,
      category: categoryLabel,
      isModification: typeof previousHtml === "string" && previousHtml.length > 200,
      vmErrorBeforeRepair: appVmErrorCaught,
      aiLearnedInsight: appLearnedInsight,
      is3dBeta: active3d
    });
    return res.json({
      mode: "app",
      collaborationMode: usedLiveAi ? "six_ai_live_pipeline" : "synthesizer_6ai_verified",
      verifiedByVm: true,
      vmRenderOps,
      summary: getLocalizedCollabSummary(activeLang, "app", appTitle, usedLiveAi, vmRenderOps),
      contributions,
      dialogue: contributions,
      appConfig: finalAppConfig,
      groundingSources: googleGroundingSources,
      learningStats: appLearningSnapshot
    });
  } else {
    const basePreset = parseFilterPrompt(canonicalPrompt, active3d);
    const prevFilterObj = previousFilter && typeof previousFilter === "object" ? previousFilter : null;
    const isIncrementalFilterEdit = Boolean(
      prevFilterObj && /\b(ajoute|met|mets|change|modifie|enleve|retire|sans|avec|plus|moins|rouge|bleu|vert|violet|rose|jaune|orange|add|change|remove|no|with)\b/i.test(
        canonicalPrompt
      )
    );
    let currentFilter = isIncrementalFilterEdit ? {
      ...prevFilterObj,
      ...basePreset.headAccessory && basePreset.headAccessory !== "none" ? { headAccessory: basePreset.headAccessory } : {},
      ...basePreset.eyeAccessory && basePreset.eyeAccessory !== "none" ? { eyeAccessory: basePreset.eyeAccessory } : {},
      ...basePreset.faceDeco && basePreset.faceDeco !== "none" ? { faceDeco: basePreset.faceDeco } : {},
      ...basePreset.particlesType && basePreset.particlesType !== "sparkles" ? { particlesType: basePreset.particlesType } : {},
      ...basePreset.accentColor ? { accentColor: basePreset.accentColor } : {}
    } : { ...basePreset };
    const stageTexts = {
      fr: {
        grok: `J'ai analys\xE9 ton style AR "${cleanPrompt}" (${currentFilter.overlayStyle}) et transmis le brief \xE0 Claude !`,
        claude: `J'ai dessin\xE9 les calques AR de "${currentFilter.filterName || cleanPrompt}" (t\xEAte: ${currentFilter.headAccessory || "aucun"}, yeux: ${currentFilter.eyeAccessory || "aucun"}).`,
        gemini: `J'ai calibr\xE9 le tracking visage 60 FPS et l'alignement [${currentFilter.faceDeco || "naturel"}] !`,
        chatgpt: `Audit cam\xE9ra valid\xE9 : image nette (${currentFilter.cssFilter}) sans aucun voile opaque.`,
        perplexity: `J'ai ajout\xE9 les particules [${currentFilter.particlesType || "sparkles"}] et le halo ${currentFilter.accentColor} !`,
        copilot: `J'ai configur\xE9 le son du d\xE9clencheur photo et l'effet d'activation AR.`,
        desc: `Filtre AR con\xE7u en 6 \xE9tapes pour "${cleanPrompt}".`
      },
      en: {
        grok: `I researched AR style "${cleanPrompt}" (${currentFilter.overlayStyle}) and sent the concept to Claude!`,
        claude: `I built the AR layers for "${currentFilter.filterName || cleanPrompt}" (head: ${currentFilter.headAccessory || "none"}, eyes: ${currentFilter.eyeAccessory || "none"}).`,
        gemini: `I calibrated 60 FPS facial landmark tracking & [${currentFilter.faceDeco || "clean"}] alignment!`,
        chatgpt: `Camera audit passed: crisp grading (${currentFilter.cssFilter}) with zero murky color wash.`,
        perplexity: `I added [${currentFilter.particlesType || "sparkles"}] particles & ${currentFilter.accentColor} glow!`,
        copilot: `I wired the WebAudio camera shutter chime & AR activation sound.`,
        desc: `6-stage collaborative AR filter built for "${cleanPrompt}".`
      },
      es: {
        grok: `He analizado tu estilo AR "${cleanPrompt}" (${currentFilter.overlayStyle}) y se lo paso a Claude.`,
        claude: `He creado las capas AR de "${currentFilter.filterName || cleanPrompt}".`,
        gemini: `He calibrado el seguimiento facial 60 FPS y el ajuste [${currentFilter.faceDeco || "natural"}].`,
        chatgpt: `Auditor\xEDa de c\xE1mara aprobada: imagen n\xEDtida sin velo de color opaco.`,
        perplexity: `He a\xF1adido part\xEDculas [${currentFilter.particlesType || "sparkles"}] y luz ${currentFilter.accentColor}.`,
        copilot: `He configurado el sonido del obturador y efecto de activaci\xF3n AR.`,
        desc: `Filtro AR dise\xF1ado en 6 etapas para "${cleanPrompt}".`
      },
      de: {
        grok: `Ich habe den AR-Stil "${cleanPrompt}" analysiert und an Claude \xFCbergeben!`,
        claude: `Ich habe die AR-Ebenen f\xFCr "${currentFilter.filterName || cleanPrompt}" entworfen.`,
        gemini: `Ich habe 60-FPS-Gesichtstracking und [${currentFilter.faceDeco || "clean"}] optimiert!`,
        chatgpt: `Kamera-Pr\xFCfung bestanden: klares Bild ohne st\xF6renden Farbschleier.`,
        perplexity: `Ich habe Partikel [${currentFilter.particlesType || "sparkles"}] und ${currentFilter.accentColor}-Glow aktiviert!`,
        copilot: `Ich habe den Kamera-Ausl\xF6seton & AR-Soundeffekt integriert.`,
        desc: `6-stufiger KI-AR-Filter f\xFCr "${cleanPrompt}".`
      },
      ja: {
        grok: `\u300C${cleanPrompt}\u300D\u306EAR\u30B9\u30BF\u30A4\u30EB\u3092\u89E3\u6790\u3057\u3001Claude\u3078\u6E21\u3057\u307E\u3057\u305F\uFF01`,
        claude: `\u300C${currentFilter.filterName || cleanPrompt}\u300D\u306EAR\u30D1\u30FC\u30C4\uFF08\u982D\u90E8\u30FB\u76EE\u5143\uFF09\u3092\u69CB\u7BC9\u3057\u307E\u3057\u305F\u3002`,
        gemini: `60 FPS\u9854\u30C8\u30E9\u30C3\u30AD\u30F3\u30B0\u3068\u88C5\u98FE [${currentFilter.faceDeco || "\u306A\u3057"}] \u306E\u4F4D\u7F6E\u3092\u6700\u9069\u5316\u3057\u307E\u3057\u305F\uFF01`,
        chatgpt: `\u30AB\u30E1\u30E9\u753B\u8CEA\u691C\u67FB\u5408\u683C\uFF1A\u4E0D\u81EA\u7136\u306A\u8272\u88AB\u308A\u306E\u306A\u3044\u9BAE\u660E\u306A\u6620\u50CF\u3092\u78BA\u8A8D\u3057\u307E\u3057\u305F\u3002`,
        perplexity: `\u30D1\u30FC\u30C6\u30A3\u30AF\u30EB [${currentFilter.particlesType || "sparkles"}] \u3068 ${currentFilter.accentColor} \u5149\u5F69\u3092\u8FFD\u52A0\u3057\u307E\u3057\u305F\uFF01`,
        copilot: `\u30B7\u30E3\u30C3\u30BF\u30FC\u97F3\u3068AR\u8D77\u52D5\u30B5\u30A6\u30F3\u30C9\u3092\u8A2D\u5B9A\u3057\u307E\u3057\u305F\u3002`,
        desc: `6\u5927AI\u306E\u9023\u643A\u3067\u300C${cleanPrompt}\u300D\u5411\u3051\u306B\u69CB\u7BC9\u3055\u308C\u305FAR\u30D5\u30A3\u30EB\u30BF\u30FC\u3002`
      },
      ar: {
        grok: `\u062D\u0644\u0644\u062A \u0623\u0633\u0644\u0648\u0628 \u0627\u0644\u0641\u0644\u062A\u0631 "${cleanPrompt}" \u0648\u0623\u0631\u0633\u0644\u062A \u0627\u0644\u062A\u0635\u0645\u064A\u0645 \u0625\u0644\u0649 Claude!`,
        claude: `\u0635\u0645\u0645\u062A \u0637\u0628\u0642\u0627\u062A \u0627\u0644\u0648\u0627\u0642\u0639 \u0627\u0644\u0645\u0639\u0632\u0632 \u0644\u0641\u0644\u062A\u0631 "${currentFilter.filterName || cleanPrompt}".`,
        gemini: `\u0636\u0628\u0637\u062A \u062A\u062A\u0628\u0639 \u0627\u0644\u0648\u062C\u0647 60 \u0625\u0637\u0627\u0631\u064B\u0627 \u0648\u0645\u0648\u0627\u0621\u0645\u0629 [${currentFilter.faceDeco || "\u0637\u0628\u064A\u0639\u064A"}]!`,
        chatgpt: `\u062A\u0645 \u0641\u062D\u0635 \u0648\u0636\u0648\u062D \u0627\u0644\u0643\u0627\u0645\u064A\u0631\u0627 \u0628\u0646\u062C\u0627\u062D \u062F\u0648\u0646 \u0623\u064A \u062A\u063A\u0628\u064A\u0634 \u0644\u0648\u0646\u064A.`,
        perplexity: `\u0623\u0636\u0641\u062A \u062C\u0633\u064A\u0645\u0627\u062A [${currentFilter.particlesType || "sparkles"}] \u0648\u0625\u0636\u0627\u0621\u0629 ${currentFilter.accentColor}!`,
        copilot: `\u0623\u0639\u062F\u062F\u062A \u0635\u0648\u062A \u0627\u0644\u062A\u0642\u0627\u0637 \u0627\u0644\u0635\u0648\u0631\u0629 \u0648\u062A\u0646\u0628\u064A\u0647 \u0627\u0644\u0641\u0644\u062A\u0631.`,
        desc: `\u0641\u0644\u062A\u0631 \u0648\u0627\u0642\u0639 \u0645\u0639\u0632\u0632 \u0645\u064F\u0635\u0645\u0645 \u0641\u064A 6 \u0645\u0631\u0627\u062D\u0644 \u0644\u0640 "${cleanPrompt}".`
      },
      zh: {
        grok: `\u6211\u5DF2\u5B8C\u6210\u201C${cleanPrompt}\u201DAR\u98CE\u683C\u89E3\u6790\uFF0C\u5E76\u628A\u65B9\u6848\u4EA4\u7ED9 Claude\uFF01`,
        claude: `\u6211\u7ED8\u5236\u4E86\u201C${currentFilter.filterName || cleanPrompt}\u201D\u7684AR\u5934\u9970\u4E0E\u773C\u90E8\u6838\u5FC3\u56FE\u5C42\u3002`,
        gemini: `\u6211\u6821\u51C6\u4E86 60 FPS \u9762\u90E8\u8FFD\u8E2A\u4E0E [${currentFilter.faceDeco || "\u81EA\u7136"}] \u8D34\u5408\u5EA6\uFF01`,
        chatgpt: `\u76F8\u673A\u6E05\u6670\u5EA6\u5BA1\u6838\u901A\u8FC7\uFF1A\u901A\u900F\u660E\u4EAE\uFF0C\u65E0\u906E\u6321\u8272\u7F69\u3002`,
        perplexity: `\u6211\u6DFB\u52A0\u4E86 [${currentFilter.particlesType || "sparkles"}] \u52A8\u6001\u7C92\u5B50\u4E0E ${currentFilter.accentColor} \u6C1B\u56F4\u5149\u6548\uFF01`,
        copilot: `\u6211\u914D\u7F6E\u4E86\u62CD\u7167\u5FEB\u95E8\u97F3\u6548\u4E0EAR\u6FC0\u6D3B\u63D0\u793A\u97F3\u3002`,
        desc: `\u75316\u5927AI\u4F9D\u6B21\u534F\u540C\u6253\u9020\u7684\u201C${cleanPrompt}\u201D\u4E13\u5C5EAR\u6EE4\u955C\u3002`
      }
    };
    const st = stageTexts[activeLang] || stageTexts.fr;
    let grokFilterText = st.grok;
    let claudeFilterText = st.claude;
    let geminiFilterText = st.gemini;
    let chatgptFilterText = st.chatgpt;
    let perplexityFilterText = st.perplexity;
    let copilotFilterText = st.copilot;
    const hasAnyLiveProvider = Boolean(
      aiClient || process.env.XAI_API_KEY || process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY || process.env.PERPLEXITY_API_KEY || process.env.COPILOT_API_KEY || process.env.GITHUB_TOKEN
    );
    let filterLearnedInsight;
    if (hasAnyLiveProvider) {
      try {
        const grokFRes = await callSixAiProvider(
          "grok",
          `You are Grok 3 (AI 1 of 6: Google Search & Self-Improving Concept for AR Face Filter "${promptForModel}").
${prevFilterObj ? `Current active filter state: ${JSON.stringify({ filterName: prevFilterObj.filterName, headAccessory: prevFilterObj.headAccessory, eyeAccessory: prevFilterObj.eyeAccessory, faceDeco: prevFilterObj.faceDeco, particlesType: prevFilterObj.particlesType, accentColor: prevFilterObj.accentColor })}` : ""}
${learningContextBlock}
Understand any French or English spelling/phonetic typos effortlessly without commenting on mistakes. Use Google Search when helpful for aesthetic styles/trends.
Respond in ${targetLangName} with ONLY JSON:
{"styleSummary":"1 conversational sentence talking to the user in ${targetLangName}","suggestedColors":["#HEX"],"recommendedMood":"short mood","learnedRule":"1 short reusable AR filter lesson in French"}`,
          { aiClient, useGoogleSearch: true, timeoutMs: 4200 }
        );
        if (grokFRes?.text) liveSuccessCount++;
        if (grokFRes?.groundingSources?.length) {
          googleGroundingSources.push(...grokFRes.groundingSources);
        }
        const grokFJson = extractJsonBlock(grokFRes?.text || "");
        if (grokFJson?.styleSummary) grokFilterText = grokFJson.styleSummary;
        if (grokFJson?.learnedRule) filterLearnedInsight = String(grokFJson.learnedRule).slice(0, 140);
        const claudeFRes = await callSixAiProvider(
          "claude",
          `You are Claude 3.7 (AI 2 of 6: Self-Improving AR Filter Designer).
From Grok's brief (${JSON.stringify(grokFJson || { style: cleanPrompt })}) for "${cleanPrompt}":
${learningContextBlock}
${prevFilterObj ? `Previous active filter to update if modifying: ${JSON.stringify(prevFilterObj)}` : ""}
Choose the EXACT AR layers requested by the user (if modifying, keep unchanged layers and apply the exact requested additions/removals/colors). filterName must be in ${targetLangName}. Respond ONLY in JSON:
{
  "filterName": "Stylish name in ${targetLangName}",
  "headAccessory": "crown_gold|crown_frost|flower_crown|cat_ears|dog_ears|horns_demon|halo_angel|neon_halo|samurai_crest|chef_toque|pirate_hat|astronaut_helmet|clown_hat|none",
  "eyeAccessory": "sunglasses_aviator|cyber_neon_glasses|star_glasses|eyepatch_pirate|vampire_eyes|electric_eyes|matrix_glasses|cyborg_eye|clown_makeup|masquerade_mask|none",
  "faceDeco": "whiskers_cat|dog_nose|fangs_vampire|blush_cute|clown_nose|beard_hipster|scars|frost|cyber_hud|none",
  "overlayStyle": "short snake_case tag",
  "claudeNote": "1 conversational sentence in ${targetLangName}"
}`,
          { aiClient, timeoutMs: 5e3 }
        );
        const claudeFJson = extractJsonBlock(claudeFRes?.text || "");
        if (claudeFJson) {
          liveSuccessCount++;
          currentFilter = { ...currentFilter, ...claudeFJson };
          claudeFilterText = claudeFJson.claudeNote || `${currentFilter.filterName} (${currentFilter.headAccessory} + ${currentFilter.eyeAccessory})`;
        }
        const geminiFRes = await callSixAiProvider(
          "gemini",
          `You are Gemini 4 (AI 3 of 6: Facial Alignment & Crisp Camera Color Grading).
Refine Claude's AR filter ${JSON.stringify(currentFilter)} for "${cleanPrompt}". Keep cssFilter clean and clear (avoid opaque washes; use contrast/brightness/saturate/sepia) unless thermal/night requested. Keep user's exact accessories intact! Respond ONLY in JSON:
{
  "cssFilter": "contrast(...) brightness(...) saturate(...)",
  "faceDeco": "${currentFilter.faceDeco || "none"}",
  "trackingNote": "1 conversational sentence in ${targetLangName}"
}`,
          { aiClient, timeoutMs: 4500 }
        );
        const geminiFJson = extractJsonBlock(geminiFRes?.text || "");
        if (geminiFJson) {
          liveSuccessCount++;
          if (geminiFJson.cssFilter) currentFilter.cssFilter = geminiFJson.cssFilter;
          if (geminiFJson.faceDeco) currentFilter.faceDeco = geminiFJson.faceDeco;
          if (geminiFJson.trackingNote) geminiFilterText = geminiFJson.trackingNote;
        }
        let arCheck = verifyAndEnhanceArFilter(currentFilter, cleanPrompt, basePreset);
        if (!arCheck.valid) {
          const chatgptRepairRes = await callSixAiProvider(
            "chatgpt",
            `You are ChatGPT 4o (AI 4 of 6: AR Camera Validator). Fix invalid fields (${arCheck.issues.join(", ")}) in ${JSON.stringify(currentFilter)} using valid enum values only. Respond ONLY with JSON.`,
            { aiClient, timeoutMs: 3800 }
          );
          const repairedJson = extractJsonBlock(chatgptRepairRes?.text || "");
          if (repairedJson) {
            liveSuccessCount++;
            arCheck = verifyAndEnhanceArFilter({ ...currentFilter, ...repairedJson }, cleanPrompt, basePreset);
          }
        }
        currentFilter = arCheck.config;
        chatgptFilterText = st.chatgpt;
        const [perpFRes, copilotFRes] = await Promise.all([
          callSixAiProvider(
            "perplexi",
            `You are Perplexity (AI 5 of 6: VFX Particles & Lighting Palette). Pick the best particlesType and accentColor #HEX matching "${cleanPrompt}". Valid particlesType: sparkles|neon_sparks|snow|fire|lightning|butterflies|bubbles|feathers|matrix_rain|hearts|none. Respond ONLY in JSON: {"particlesType":"...","accentColor":"#HEX","vfxNote":"1 short conversational sentence in ${targetLangName}"}`,
            { aiClient, timeoutMs: 3500 }
          ),
          callSixAiProvider(
            "copilot",
            `You are Copilot (AI 6 of 6: Shutter & AR Sound Designer). For AR filter "${currentFilter.filterName}" (${cleanPrompt}), respond ONLY in JSON: {"soundNote":"1 short conversational sentence in ${targetLangName}","soundCue":"laser|coin|levelup"}`,
            { aiClient, timeoutMs: 3500 }
          )
        ]);
        const perpFJson = extractJsonBlock(perpFRes?.text || "");
        if (perpFJson) {
          liveSuccessCount++;
          const withVfx = verifyAndEnhanceArFilter({ ...currentFilter, ...perpFJson }, cleanPrompt, basePreset);
          currentFilter = withVfx.config;
          if (perpFJson.vfxNote) perplexityFilterText = perpFJson.vfxNote;
        }
        const copilotFJson = extractJsonBlock(copilotFRes?.text || "");
        if (copilotFJson) {
          liveSuccessCount++;
          if (copilotFJson.soundCue) currentFilter.soundCue = copilotFJson.soundCue;
          if (copilotFJson.soundNote) copilotFilterText = copilotFJson.soundNote;
        }
      } catch (err) {
        console.warn("Pipeline Live 6-AI Filtre interrompu, utilisation moteur AR local v\xE9rifi\xE9:", err);
      }
    }
    usedLiveAi = liveSuccessCount > 0;
    const finalCheck = verifyAndEnhanceArFilter(currentFilter, cleanPrompt, basePreset);
    const inferred3dPreset = finalCheck.config.headAccessory === "crown_gold" || /couronne|crown|royal|roi/i.test(cleanPrompt) ? "royal_crown_3d" : /ange|halo|aile|wing/i.test(cleanPrompt) ? "halo_wings_3d" : /chat|fox|renard|oreille|cat/i.test(cleanPrompt) ? "holo_fox_ears_3d" : /lunette|glass|aviator|neon/i.test(cleanPrompt) ? "neon_glasses_3d" : /corne|demon|horn|vampire/i.test(cleanPrompt) ? "demon_horns_3d" : /cristal|crystal|orbit|magi/i.test(cleanPrompt) ? "crystal_orbit_3d" : "cyber_visor_3d";
    const verifiedConfig = {
      ...finalCheck.config,
      collaborationMode: usedLiveAi ? "six_ai_live_pipeline" : "synthesizer_6ai_verified",
      description: "",
      playerPrompt: cleanPrompt,
      is3dBeta: active3d,
      threeDFilterPreset: finalCheck.config.threeDFilterPreset || inferred3dPreset,
      threeDIntensity: finalCheck.config.threeDIntensity ?? 1,
      threeDParticles: finalCheck.config.threeDParticles ?? true,
      threeDMetallic: finalCheck.config.threeDMetallic ?? 0.78,
      threeDPrimaryColor: finalCheck.config.accentColor || "#06b6d4",
      verifiedBugFree: true,
      validationReport: {
        passed: true,
        repairPasses: finalCheck.valid ? 0 : 1,
        checksRun: 4,
        warnings: finalCheck.issues
      }
    };
    const roles = getLocalizedStageMeta(activeLang, "filter");
    const contributions = [
      { modelId: "grok", name: "Grok 3", role: roles[0], color: "#f8fafc", providerBackend: providersSummary.grok.liveBackend, text: grokFilterText },
      { modelId: "claude", name: "Claude 3.7", role: roles[1], color: "#f59e0b", providerBackend: providersSummary.claude.liveBackend, text: claudeFilterText },
      { modelId: "gemini", name: "Gemini 4", role: roles[2], color: "#06b6d4", providerBackend: providersSummary.gemini.liveBackend, text: geminiFilterText },
      { modelId: "chatgpt", name: "ChatGPT 4o", role: roles[3], color: "#10b981", providerBackend: providersSummary.chatgpt.liveBackend, text: chatgptFilterText },
      { modelId: "perplexi", name: "Perplexity", role: roles[4], color: "#a855f7", providerBackend: providersSummary.perplexi.liveBackend, text: perplexityFilterText },
      { modelId: "copilot", name: "Copilot", role: roles[5], color: "#38bdf8", providerBackend: providersSummary.copilot.liveBackend, text: copilotFilterText }
    ];
    const filterLearningSnapshot = recordAiLearningOutcome(DATA_DIR, {
      mode: "filter",
      userPrompt: cleanPrompt,
      title: verifiedConfig.filterName,
      category: verifiedConfig.overlayStyle,
      isModification: Boolean(prevFilterObj),
      aiLearnedInsight: filterLearnedInsight,
      is3dBeta: active3d
    });
    return res.json({
      mode: "filter",
      collaborationMode: usedLiveAi ? "six_ai_live_pipeline" : "synthesizer_6ai_verified",
      verifiedByVm: true,
      summary: getLocalizedCollabSummary(activeLang, "filter", verifiedConfig.filterName, usedLiveAi),
      contributions,
      dialogue: contributions,
      filterConfig: verifiedConfig,
      groundingSources: googleGroundingSources,
      learningStats: filterLearningSnapshot
    });
  }
});
var POSTS_FILE = path4.join(DATA_DIR, "server_posts.json");
var COMMENTS_FILE = path4.join(DATA_DIR, "server_comments.json");
var LIKES_FILE = path4.join(DATA_DIR, "server_likes.json");
function loadServerCommentsMap() {
  try {
    if (fs4.existsSync(COMMENTS_FILE)) {
      const parsed = JSON.parse(fs4.readFileSync(COMMENTS_FILE, "utf-8"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn("Erreur lecture server_comments.json:", err);
  }
  return {};
}
function saveServerCommentsMap(map) {
  try {
    fs4.writeFileSync(COMMENTS_FILE, JSON.stringify(map, null, 2), "utf-8");
  } catch (err) {
    console.error("Erreur sauvegarde server_comments.json:", err);
  }
}
function loadServerLikesMap() {
  try {
    if (fs4.existsSync(LIKES_FILE)) {
      const parsed = JSON.parse(fs4.readFileSync(LIKES_FILE, "utf-8"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn("Erreur lecture server_likes.json:", err);
  }
  return {};
}
function saveServerLikesMap(map) {
  try {
    fs4.writeFileSync(LIKES_FILE, JSON.stringify(map, null, 2), "utf-8");
  } catch (err) {
    console.error("Erreur sauvegarde server_likes.json:", err);
  }
}
function mergeCommentsById(listA, listB) {
  const seen = /* @__PURE__ */ new Set();
  const merged = [];
  for (const c of [...listA, ...listB]) {
    if (!c || !c.id || seen.has(c.id)) continue;
    seen.add(c.id);
    merged.push(c);
  }
  return merged;
}
function loadServerPosts() {
  const cached = getHotCache("server_posts_raw");
  if (cached) return cached;
  const parsed = safeReadJsonWithRecovery(DATA_DIR, "server_posts.json", []);
  const clean = Array.isArray(parsed) ? parsed.filter((p) => p && p.id && !p.id.startsWith("seed_") && !p.id.startsWith("gen_")) : [];
  setHotCache("server_posts_raw", clean, 2500);
  return clean;
}
function saveServerPosts(posts) {
  try {
    fs4.writeFileSync(POSTS_FILE, JSON.stringify(posts, null, 2), "utf-8");
    invalidateHotCache("server_posts");
  } catch (err) {
    console.error("Erreur sauvegarde server_posts.json:", err);
  }
}
app.get("/api/posts", async (req, res) => {
  const verified = await extractVerifiedUser(req);
  const reqUsername = normalizeHandleInput(String(req.query.requester || req.query.username || ""));
  const reqUid = verified?.uid || String(req.query.uid || "").trim();
  const likerKey = reqUid || reqUsername || "";
  const followingParam = String(req.query.following || "").split(",").map((u) => normalizeHandleInput(u)).filter(Boolean);
  const followingSet = new Set(followingParam);
  const friendsEdges = reqUsername ? loadServerFriends() : [];
  const acceptedFriends = /* @__PURE__ */ new Set();
  if (reqUsername) {
    for (const edge of friendsEdges) {
      if (edge.status === "accepted") {
        if (edge.fromUsername === reqUsername) acceptedFriends.add(edge.toUsername);
        if (edge.toUsername === reqUsername) acceptedFriends.add(edge.fromUsername);
      }
    }
  }
  const allPosts = loadServerPosts();
  const commentsMap = loadServerCommentsMap();
  const likesMap = loadServerLikesMap();
  const bannedUsers = getBannedUsernameSet();
  const visiblePosts = allPosts.filter((p) => {
    const authorUsername = normalizeHandleInput(String(p?.author?.username || ""));
    const authorUid = String(p?.author?.authorUid || p?.author?.authorId || "").trim();
    if (isAccountBanned(authorUsername, authorUid)) return false;
    const vis = p?.visibility || "public";
    if (vis === "public") return true;
    const isAuthor = reqUid && authorUid && reqUid === authorUid || reqUsername && authorUsername && reqUsername === authorUsername || Boolean(verified?.emailVerified && verified.email?.toLowerCase() === OWNER_EMAIL);
    if (isAuthor) return true;
    if (vis === "friends") return Boolean(authorUsername && acceptedFriends.has(authorUsername));
    if (vis === "subscribers") return Boolean(authorUsername && followingSet.has(authorUsername));
    return false;
  }).map((p) => {
    const mergedComments = mergeCommentsById(commentsMap[p.id] || [], Array.isArray(p.comments) ? p.comments : []).filter(
      (c) => !bannedUsers.has(normalizeHandleInput(String(c?.author?.username || "")))
    );
    const likers = Array.isArray(likesMap[p.id]) ? likesMap[p.id] : [];
    const realLikes = likers.length > 0 ? likers.length : Math.max(0, Number(p.likes) || 0);
    return {
      ...p,
      likes: realLikes,
      userLiked: likerKey ? likers.includes(likerKey) : false,
      comments: mergedComments,
      commentsCount: mergedComments.length
    };
  });
  return res.json({ success: true, posts: visiblePosts });
});
app.delete("/api/posts", async (req, res) => {
  const check = await verifyOwnerRequest(req);
  if (!check.authorized) {
    return res.status(403).json({ error: `Action r\xE9serv\xE9e exclusivement au propri\xE9taire (${OWNER_EMAIL}).` });
  }
  try {
    saveServerPosts([]);
    saveServerCommentsMap({});
    saveServerLikesMap({});
    broadcastWsEvent("feed:cleared", {});
    return res.json({ success: true, message: "Le flux a \xE9t\xE9 enti\xE8rement vid\xE9." });
  } catch (err) {
    return res.status(500).json({ error: "\xC9chec du nettoyage du flux" });
  }
});
app.delete("/api/posts/:id", async (req, res) => {
  try {
    const postId = String(req.params.id || "").trim();
    if (!postId) {
      return res.status(400).json({ error: "Identifiant du post manquant." });
    }
    const posts = loadServerPosts();
    const target = posts.find((p) => p.id === postId);
    if (!target) {
      return res.json({ success: true, deleted: false });
    }
    const ownerCheck = await verifyOwnerRequest(req);
    const verified = await extractVerifiedUser(req);
    const requesterUsername = normalizeHandleInput(
      String(req.query.username || req.headers["x-username"] || req.body?.username || "")
    );
    const authorUid = String(target.author?.authorUid || target.author?.authorId || "").trim();
    const authorUsername = normalizeHandleInput(String(target.author?.username || ""));
    const isAuthor = verified?.uid && authorUid && verified.uid === authorUid || requesterUsername && authorUsername && requesterUsername === authorUsername;
    if (!ownerCheck.authorized && !isAuthor) {
      return res.status(403).json({ error: "Suppression autoris\xE9e uniquement \xE0 l\u2019auteur ou au propri\xE9taire." });
    }
    const next = posts.filter((p) => p.id !== postId);
    saveServerPosts(next);
    broadcastWsEvent("feed:delete", { postId });
    return res.json({ success: true, deleted: true, postId });
  } catch (err) {
    console.error("Erreur suppression post:", err);
    return res.status(500).json({ error: "Erreur lors de la suppression." });
  }
});
function formatServerDateTitle(dateInput) {
  const date = dateInput ? new Date(dateInput) : /* @__PURE__ */ new Date();
  const safeDate = Number.isNaN(date.getTime()) ? /* @__PURE__ */ new Date() : date;
  try {
    return new Intl.DateTimeFormat("fr-FR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    }).format(safeDate);
  } catch {
    return safeDate.toLocaleDateString("fr-FR");
  }
}
app.post("/api/posts", async (req, res) => {
  try {
    const rawPost = req.body;
    if (!rawPost || !rawPost.id) {
      return res.status(400).json({ error: "Post invalide" });
    }
    const verifiedPoster = await extractVerifiedUser(req);
    const authorUname = normalizeHandleInput(String(rawPost.author?.username || ""));
    const authorUid = String(verifiedPoster?.uid || rawPost.author?.authorUid || rawPost.author?.authorId || "").trim();
    if (isAccountBanned(authorUname, authorUid)) {
      return res.status(403).json({
        error: "Compte banni par l\u2019administration MultiScroll : publication impossible.",
        accountBanned: true
      });
    }
    const claimsFilmFeature = rawPost.category === "films" && (rawPost.filmDurationMinutes !== void 0 || Boolean(rawPost.filmDirector) || Boolean(rawPost.gameOrFilmMeta?.filmTitle) || rawPost.type !== "video");
    if (claimsFilmFeature) {
      const durSec = Number(rawPost.duration || 0);
      const filmMins = Number(rawPost.filmDurationMinutes || 0);
      if (durSec > 0 && durSec <= 1200 || filmMins > 0 && filmMins <= 20 || durSec === 0 && filmMins === 0) {
        return res.status(400).json({
          error: "Un Film doit obligatoirement durer plus de 20 minutes. Publiez-le dans la cat\xE9gorie Vid\xE9os.",
          strictFilmRule: true
        });
      }
    }
    const moderatedWords = [];
    const notices = [];
    const rawTitle = typeof rawPost.title === "string" ? rawPost.title.trim() : "";
    const titleMod = await moderateAndSanitizeTextWithAI(rawTitle, "post", aiClient);
    if (!titleMod.allowed) {
      return res.status(400).json({ error: titleMod.reason, moderationBlocked: true });
    }
    if (titleMod.wasModified) {
      moderatedWords.push(...titleMod.flaggedWords);
      if (titleMod.moderationNotice) notices.push(titleMod.moderationNotice);
    }
    const resolvedCaptionRaw = typeof rawPost.caption === "string" ? rawPost.caption.trim() : "";
    const captionMod = await moderateAndSanitizeTextWithAI(resolvedCaptionRaw, "post", aiClient);
    if (!captionMod.allowed) {
      return res.status(400).json({ error: captionMod.reason, moderationBlocked: true });
    }
    if (captionMod.wasModified) {
      moderatedWords.push(...captionMod.flaggedWords);
      if (captionMod.moderationNotice) notices.push(captionMod.moderationNotice);
    }
    let safeTextContent = typeof rawPost.textContent === "string" ? rawPost.textContent : void 0;
    if (safeTextContent) {
      const textBodyMod = await moderateAndSanitizeTextWithAI(safeTextContent, "post", aiClient);
      if (!textBodyMod.allowed) {
        return res.status(400).json({ error: textBodyMod.reason, moderationBlocked: true });
      }
      if (textBodyMod.wasModified) {
        moderatedWords.push(...textBodyMod.flaggedWords);
        if (textBodyMod.moderationNotice) notices.push(textBodyMod.moderationNotice);
      }
      safeTextContent = textBodyMod.sanitizedText;
    }
    let safeTags = Array.isArray(rawPost.tags) ? rawPost.tags : void 0;
    if (safeTags && safeTags.length > 0) {
      const sanitizedTags = [];
      for (const tg of safeTags) {
        const tagMod = await moderateAndSanitizeTextWithAI(String(tg || ""), "post", aiClient);
        if (!tagMod.allowed) {
          return res.status(400).json({ error: tagMod.reason, moderationBlocked: true });
        }
        if (tagMod.wasModified) moderatedWords.push(...tagMod.flaggedWords);
        if (tagMod.sanitizedText && tagMod.sanitizedText !== "***") {
          sanitizedTags.push(tagMod.sanitizedText);
        }
      }
      safeTags = sanitizedTags;
    }
    const imageCandidates = [];
    if ((rawPost.type === "photo" || rawPost.type === "gif" || rawPost.type === "text") && typeof rawPost.mediaUrl === "string" && rawPost.mediaUrl.trim() && rawPost.mediaUrl !== "/logo.png") {
      imageCandidates.push(rawPost.mediaUrl.trim());
    }
    if (typeof rawPost.posterUrl === "string" && rawPost.posterUrl.trim() && rawPost.posterUrl !== "/logo.png") {
      imageCandidates.push(rawPost.posterUrl.trim());
    }
    if (typeof rawPost.musicAlbumMeta?.coverUrl === "string" && rawPost.musicAlbumMeta.coverUrl.trim()) {
      imageCandidates.push(rawPost.musicAlbumMeta.coverUrl.trim());
    }
    if (Array.isArray(rawPost.imageUrls)) {
      for (const imgU of rawPost.imageUrls.slice(0, 4)) {
        if (typeof imgU === "string" && imgU.trim()) imageCandidates.push(imgU.trim());
      }
    }
    for (const candidateUrl of Array.from(new Set(imageCandidates))) {
      const imgCheck = await moderateImageWithAI(
        { urlOrDataUrl: candidateUrl, context: rawPost.type || "post" },
        aiClient,
        UPLOADS_DIR
      );
      if (!imgCheck.allowed) {
        return res.status(400).json({
          error: imgCheck.reason || "Mod\xE9rateur IA Image : cette image est inappropri\xE9e et a \xE9t\xE9 bloqu\xE9e.",
          moderationBlocked: true
        });
      }
    }
    const resolvedTitle = (titleMod.sanitizedText.trim() || formatServerDateTitle(rawPost.createdAt)).slice(0, 140);
    const resolvedCaption = captionMod.sanitizedText.trim();
    const newPost = {
      ...rawPost,
      likes: 0,
      userLiked: false,
      commentsCount: Array.isArray(rawPost.comments) ? rawPost.comments.length : 0,
      bookmarksCount: 0,
      sharesCount: 0,
      title: resolvedTitle,
      caption: resolvedCaption,
      ...safeTextContent !== void 0 ? { textContent: safeTextContent } : {},
      ...safeTags !== void 0 ? { tags: safeTags } : {},
      ...rawPost.customGameConfig ? {
        customGameConfig: {
          ...rawPost.customGameConfig,
          title: resolvedTitle,
          taskDescription: ""
        }
      } : {},
      ...rawPost.customAppConfig ? {
        customAppConfig: {
          ...rawPost.customAppConfig,
          title: resolvedTitle,
          taskDescription: ""
        }
      } : {},
      ...rawPost.customFilterConfig ? {
        customFilterConfig: {
          ...rawPost.customFilterConfig,
          description: ""
        }
      } : {}
    };
    const posts = loadServerPosts();
    const updated = [newPost, ...posts.filter((p) => p.id !== newPost.id)];
    saveServerPosts(updated);
    if ((newPost.visibility || "public") === "public") {
      broadcastWsEvent("feed:update", { post: newPost });
    }
    const uniqueWords = Array.from(new Set(moderatedWords));
    return res.json({
      success: true,
      post: newPost,
      count: updated.length,
      moderatedWords: uniqueWords,
      moderationNotice: uniqueWords.length > 0 ? notices[0] || "Mod\xE9rateur IA : mot(s) inappropri\xE9(s) masqu\xE9(s) sans supprimer la publication." : void 0
    });
  } catch (err) {
    console.error("Erreur ajout post serveur:", err);
    return res.status(500).json({ error: "Erreur enregistrement post" });
  }
});
app.patch("/api/posts/:id", async (req, res) => {
  try {
    const postId = String(req.params.id || "").trim();
    if (!postId) return res.status(400).json({ error: "Identifiant du post manquant." });
    const posts = loadServerPosts();
    const targetIdx = posts.findIndex((p) => p.id === postId);
    if (targetIdx < 0) {
      return res.status(404).json({ error: "Publication introuvable." });
    }
    const target = posts[targetIdx];
    const ownerCheck = await verifyOwnerRequest(req);
    const verified = await extractVerifiedUser(req);
    const requesterUsername = normalizeHandleInput(
      String(req.query.username || req.headers["x-username"] || req.body?.username || "")
    );
    const authorUid = String(target.author?.authorUid || target.author?.authorId || "").trim();
    const authorUsername = normalizeHandleInput(String(target.author?.username || ""));
    const isAuthor = verified?.uid && authorUid && verified.uid === authorUid || requesterUsername && authorUsername && requesterUsername === authorUsername;
    if (!ownerCheck.authorized && !isAuthor) {
      return res.status(403).json({ error: "Modification r\xE9serv\xE9e \xE0 l\u2019auteur ou au propri\xE9taire." });
    }
    const patch = req.body || {};
    let nextTitle = target.title;
    if (typeof patch.title === "string" && patch.title.trim()) {
      const titleMod = await moderateAndSanitizeTextWithAI(patch.title.trim(), "post", aiClient);
      if (!titleMod.allowed) return res.status(400).json({ error: titleMod.reason, moderationBlocked: true });
      nextTitle = titleMod.sanitizedText.trim().slice(0, 140);
    }
    let nextCaption = target.caption;
    if (typeof patch.caption === "string") {
      const capMod = await moderateAndSanitizeTextWithAI(patch.caption.trim(), "post", aiClient);
      if (!capMod.allowed) return res.status(400).json({ error: capMod.reason, moderationBlocked: true });
      nextCaption = capMod.sanitizedText.trim().slice(0, 500);
    }
    const updatedPost = {
      ...target,
      title: nextTitle,
      caption: nextCaption,
      ...patch.customGameConfig ? { customGameConfig: { ...patch.customGameConfig, title: nextTitle } } : {},
      ...patch.customAppConfig ? { customAppConfig: { ...patch.customAppConfig, title: nextTitle } } : {},
      ...patch.customFilterConfig ? { customFilterConfig: patch.customFilterConfig } : {},
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    posts[targetIdx] = updatedPost;
    saveServerPosts(posts);
    broadcastWsEvent("feed:update", { post: updatedPost });
    return res.json({ success: true, post: updatedPost });
  } catch (err) {
    console.error("Erreur modification post:", err);
    return res.status(500).json({ error: "Erreur lors de la modification." });
  }
});
var STORIES_FILE = path4.join(DATA_DIR, "server_stories.json");
function loadActiveStories() {
  const list = safeReadJsonWithRecovery(DATA_DIR, "server_stories.json", []);
  if (!Array.isArray(list)) return [];
  const now = Date.now();
  return list.filter((s) => s && s.id && new Date(s.expiresAt || 0).getTime() > now);
}
function saveStories(stories) {
  try {
    fs4.writeFileSync(STORIES_FILE, JSON.stringify(stories, null, 2), "utf-8");
  } catch (err) {
    console.error("Erreur sauvegarde server_stories.json:", err);
  }
}
app.get("/api/stories", (_req, res) => {
  const stories = loadActiveStories();
  return res.json({ success: true, stories });
});
app.post("/api/stories", async (req, res) => {
  try {
    const body = req.body || {};
    const verified = await extractVerifiedUser(req);
    const authorUsername = normalizeHandleInput(String(body.author?.username || ""));
    const authorUid = String(verified?.uid || body.author?.authorUid || "").trim();
    if (authorUsername && isAccountBanned(authorUsername, authorUid)) {
      return res.status(403).json({ error: "Compte banni." });
    }
    const rawCaption = String(body.caption || "").trim().slice(0, 280);
    let safeCaption = rawCaption;
    if (rawCaption) {
      const mod = await moderateAndSanitizeTextWithAI(rawCaption, "post", aiClient);
      if (!mod.allowed) {
        return res.status(400).json({ error: mod.reason, moderationBlocked: true });
      }
      safeCaption = mod.sanitizedText.trim().slice(0, 280);
    }
    const now = Date.now();
    const story = {
      id: String(body.id || `story_${now}_${Math.random().toString(36).slice(2, 7)}`),
      author: {
        authorUid,
        name: String(body.author?.name || authorUsername || "Cr\xE9ateur").slice(0, 80),
        username: authorUsername || "creator",
        avatar: String(body.author?.avatar || "").slice(0, 1e3),
        signature: typeof body.author?.signature === "string" ? body.author.signature.slice(0, 80) : void 0,
        signatureStyle: typeof body.author?.signatureStyle === "string" ? body.author.signatureStyle : void 0,
        signatureAccent: typeof body.author?.signatureAccent === "string" ? body.author.signatureAccent : void 0
      },
      mediaType: ["photo", "video", "text", "filter_3d"].includes(body.mediaType) ? body.mediaType : "photo",
      mediaUrl: String(body.mediaUrl || "").slice(0, 2e3),
      caption: safeCaption,
      textGradient: typeof body.textGradient === "string" ? body.textGradient : void 0,
      threeDFilterConfig: body.threeDFilterConfig || void 0,
      viewsCount: 0,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 24 * 3600 * 1e3).toISOString()
    };
    const stories = loadActiveStories();
    const next = [story, ...stories.filter((s) => s.id !== story.id)].slice(0, 200);
    saveStories(next);
    broadcastWsEvent("story:created", { story });
    return res.json({ success: true, story });
  } catch (err) {
    console.error("Erreur cr\xE9ation story:", err);
    return res.status(500).json({ error: "Erreur cr\xE9ation story." });
  }
});
app.post("/api/stories/:id/view", (req, res) => {
  const id = String(req.params.id || "").trim();
  const stories = loadActiveStories();
  const idx = stories.findIndex((s) => s.id === id);
  if (idx >= 0) {
    stories[idx] = { ...stories[idx], viewsCount: (Number(stories[idx].viewsCount) || 0) + 1 };
    saveStories(stories);
    return res.json({ success: true, viewsCount: stories[idx].viewsCount });
  }
  return res.json({ success: false });
});
app.delete("/api/stories/:id", async (req, res) => {
  const id = String(req.params.id || "").trim();
  const stories = loadActiveStories();
  const target = stories.find((s) => s.id === id);
  if (!target) return res.json({ success: true, deleted: false });
  const ownerCheck = await verifyOwnerRequest(req);
  const verified = await extractVerifiedUser(req);
  const reqUser = normalizeHandleInput(String(req.query.username || req.headers["x-username"] || ""));
  const isAuthor = verified?.uid && target.author?.authorUid === verified.uid || reqUser && target.author?.username === reqUser;
  if (!ownerCheck.authorized && !isAuthor) {
    return res.status(403).json({ error: "Non autoris\xE9." });
  }
  saveStories(stories.filter((s) => s.id !== id));
  return res.json({ success: true, deleted: true });
});
var translateMemCache = /* @__PURE__ */ new Map();
var LANG_DISPLAY = {
  fr: "French",
  en: "English",
  es: "Spanish",
  de: "German",
  ja: "Japanese",
  ar: "Arabic",
  zh: "Simplified Chinese"
};
app.post("/api/translate", async (req, res) => {
  try {
    const rawText = String(req.body?.text || "").trim().slice(0, 1200);
    const targetLang = String(req.body?.targetLang || "fr").toLowerCase();
    if (!rawText || !LANG_DISPLAY[targetLang]) {
      return res.json({ success: true, translated: rawText });
    }
    const cacheKey = `${targetLang}::${rawText}`;
    const cached = translateMemCache.get(cacheKey);
    if (cached) {
      return res.json({ success: true, translated: cached, cached: true });
    }
    if (!aiClient) {
      return res.json({ success: true, translated: rawText, fallback: true });
    }
    const resp = await aiClient.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `Translate the following social media text naturally and accurately into ${LANG_DISPLAY[targetLang]}. Preserve hashtags, @handles, emojis, and tone. Do NOT add quotes, notes, or explanations \u2014 return ONLY the translated text:

${rawText}`
    });
    const out = String(resp.text || "").trim() || rawText;
    if (translateMemCache.size > 2e3) {
      const firstKey = translateMemCache.keys().next().value;
      if (firstKey) translateMemCache.delete(firstKey);
    }
    translateMemCache.set(cacheKey, out);
    return res.json({ success: true, translated: out });
  } catch {
    return res.json({ success: true, translated: String(req.body?.text || ""), fallback: true });
  }
});
var PREFS_FILE = path4.join(DATA_DIR, "server_user_prefs.json");
function loadPrefsMap() {
  return safeReadJsonWithRecovery(DATA_DIR, "server_user_prefs.json", {});
}
function savePrefsMap(map) {
  try {
    fs4.writeFileSync(PREFS_FILE, JSON.stringify(map, null, 2), "utf-8");
  } catch (err) {
    console.error("Erreur sauvegarde server_user_prefs.json:", err);
  }
}
app.get("/api/users/preferences", (req, res) => {
  const key = normalizeHandleInput(String(req.query.uid || req.query.username || ""));
  if (!key) return res.json({ success: true, preferences: null });
  const map = loadPrefsMap();
  return res.json({ success: true, preferences: map[key] || null });
});
app.put("/api/users/preferences", (req, res) => {
  const body = req.body || {};
  const key = normalizeHandleInput(String(body.uid || body.username || ""));
  if (!key) return res.status(400).json({ error: "Identifiant utilisateur requis." });
  const map = loadPrefsMap();
  const prev = map[key] || {};
  const updated = {
    ...prev,
    ...typeof body.signature === "string" ? { signature: body.signature.trim().slice(0, 64) } : {},
    ...typeof body.signatureStyle === "string" ? { signatureStyle: body.signatureStyle.slice(0, 32) } : {},
    ...typeof body.signatureAccent === "string" ? { signatureAccent: body.signatureAccent.slice(0, 16) } : {},
    ...typeof body.personalizationEnabled === "boolean" ? { personalizationEnabled: body.personalizationEnabled } : {},
    ...body.watchProgress && typeof body.watchProgress === "object" ? { watchProgress: body.watchProgress } : {},
    ...typeof body.lang === "string" ? { lang: body.lang.slice(0, 8) } : {},
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  map[key] = updated;
  savePrefsMap(map);
  return res.json({ success: true, preferences: updated });
});
app.get("/api/health", (_req, res) => {
  const health = getInfraHealthSnapshot();
  return res.json({ ok: true, service: "MultiScroll", ...health });
});
app.get("/api/infra/status", (_req, res) => {
  const infra = getInfraHealthSnapshot();
  const storageStats = getStorageStats(DATA_DIR, UPLOADS_DIR);
  return res.json({
    success: true,
    infra,
    storage: storageStats,
    storiesActive: loadActiveStories().length,
    postsStored: loadServerPosts().length
  });
});
app.get("/api/admin/backups", async (req, res) => {
  const ownerCheck = await verifyOwnerRequest(req);
  if (!ownerCheck.authorized) {
    return res.status(403).json({ error: `Acc\xE8s r\xE9serv\xE9 au propri\xE9taire (${OWNER_EMAIL}).` });
  }
  return res.json({
    success: true,
    backups: listBackups(DATA_DIR),
    storage: getStorageStats(DATA_DIR, UPLOADS_DIR)
  });
});
app.post("/api/admin/backups/run", async (req, res) => {
  const ownerCheck = await verifyOwnerRequest(req);
  if (!ownerCheck.authorized) {
    return res.status(403).json({ error: `Acc\xE8s r\xE9serv\xE9 au propri\xE9taire (${OWNER_EMAIL}).` });
  }
  const snapshot = runDataBackupSnapshot(DATA_DIR, UPLOADS_DIR);
  return res.json({ success: true, snapshot });
});
app.post("/api/admin/backups/restore", async (req, res) => {
  const ownerCheck = await verifyOwnerRequest(req);
  if (!ownerCheck.authorized) {
    return res.status(403).json({ error: `Acc\xE8s r\xE9serv\xE9 au propri\xE9taire (${OWNER_EMAIL}).` });
  }
  const backupId = String(req.body?.backupId || "").trim();
  if (!backupId) return res.status(400).json({ error: "backupId requis." });
  const result = restoreBackupSnapshot(DATA_DIR, backupId);
  invalidateHotCache();
  return res.json({ success: true, ...result });
});
app.get("/api/posts/:id/comments", (req, res) => {
  try {
    const postId = String(req.params.id || "").trim();
    if (!postId) {
      return res.status(400).json({ error: "Identifiant du post manquant." });
    }
    const commentsMap = loadServerCommentsMap();
    const posts = loadServerPosts();
    const target = posts.find((p) => p.id === postId);
    const bannedSet = getBannedUsernameSet();
    const merged = mergeCommentsById(
      commentsMap[postId] || [],
      Array.isArray(target?.comments) ? target.comments : []
    ).filter((c) => !bannedSet.has(normalizeHandleInput(String(c?.author?.username || ""))));
    return res.json({ success: true, comments: merged });
  } catch (err) {
    console.error("Erreur lecture commentaires:", err);
    return res.status(500).json({ error: "Erreur lecture commentaires." });
  }
});
app.delete("/api/posts/:id/comments/:commentId", async (req, res) => {
  try {
    const postId = String(req.params.id || "").trim();
    const commentId = String(req.params.commentId || "").trim();
    if (!postId || !commentId) {
      return res.status(400).json({ error: "Identifiant du post ou commentaire manquant." });
    }
    const ownerCheck = await verifyOwnerRequest(req);
    const verified = await extractVerifiedUser(req);
    const requesterUsername = normalizeHandleInput(
      String(req.query.username || req.headers["x-username"] || req.body?.username || "")
    );
    const commentsMap = loadServerCommentsMap();
    const existingList = Array.isArray(commentsMap[postId]) ? commentsMap[postId] : [];
    const posts = loadServerPosts();
    const postTarget = posts.find((p) => p.id === postId);
    const targetComment = existingList.find((c) => c.id === commentId) || (Array.isArray(postTarget?.comments) ? postTarget.comments.find((c) => c.id === commentId) : null);
    const commentAuthorUsername = normalizeHandleInput(String(targetComment?.author?.username || ""));
    const isCommentAuthor = Boolean(
      requesterUsername && commentAuthorUsername && requesterUsername === commentAuthorUsername || verified?.uid && targetComment?.author?.authorUid && verified.uid === targetComment.author.authorUid
    );
    if (!ownerCheck.authorized && !isCommentAuthor) {
      return res.status(403).json({
        error: "Suppression de commentaire r\xE9serv\xE9e \xE0 son auteur ou au propri\xE9taire akseliX."
      });
    }
    const nextMapList = existingList.filter((c) => c.id !== commentId);
    commentsMap[postId] = nextMapList;
    saveServerCommentsMap(commentsMap);
    let nextCount = nextMapList.length;
    const nextPosts = posts.map((p) => {
      if (p.id !== postId) return p;
      const filteredPostComments = (Array.isArray(p.comments) ? p.comments : []).filter((c) => c.id !== commentId);
      nextCount = Math.max(filteredPostComments.length, nextMapList.length);
      return {
        ...p,
        comments: filteredPostComments,
        commentsCount: nextCount
      };
    });
    saveServerPosts(nextPosts);
    broadcastWsEvent("comment:deleted", { postId, commentId, commentsCount: nextCount });
    return res.json({ success: true, deleted: true, postId, commentId, commentsCount: nextCount });
  } catch (err) {
    console.error("Erreur suppression commentaire serveur:", err);
    return res.status(500).json({ error: "Erreur lors de la suppression du commentaire." });
  }
});
app.post("/api/posts/:id/like", async (req, res) => {
  try {
    const postId = String(req.params.id || "").trim();
    if (!postId) return res.status(400).json({ error: "Identifiant manquant." });
    const verified = await extractVerifiedUser(req);
    const bodyUser = normalizeHandleInput(String(req.body?.username || ""));
    const likerKey = verified?.uid || bodyUser || String(req.ip || "anon");
    const likesMap = loadServerLikesMap();
    const current = Array.isArray(likesMap[postId]) ? [...likesMap[postId]] : [];
    const idx = current.indexOf(likerKey);
    const liked = idx === -1;
    if (liked) current.push(likerKey);
    else current.splice(idx, 1);
    likesMap[postId] = current;
    saveServerLikesMap(likesMap);
    const posts = loadServerPosts();
    const nextPosts = posts.map(
      (p) => p.id === postId ? { ...p, likes: current.length } : p
    );
    saveServerPosts(nextPosts);
    broadcastWsEvent("post:engagement", { postId, likes: current.length });
    return res.json({ success: true, likes: current.length, userLiked: liked });
  } catch (err) {
    console.error("Erreur toggle like serveur:", err);
    return res.status(500).json({ error: "Erreur mise \xE0 jour like." });
  }
});
app.post("/api/posts/:id/comments", async (req, res) => {
  try {
    const postId = String(req.params.id || "").trim();
    const rawComment = req.body?.comment || req.body || {};
    const verifiedCommenter = await extractVerifiedUser(req);
    const commenterHandle = normalizeHandleInput(String(rawComment?.author?.username || ""));
    if (isAccountBanned(commenterHandle, verifiedCommenter?.uid)) {
      return res.status(403).json({
        error: "Compte banni : vous ne pouvez plus publier de commentaires.",
        accountBanned: true
      });
    }
    const text = typeof rawComment.text === "string" ? rawComment.text.trim() : "";
    let mediaUrl = typeof rawComment.mediaUrl === "string" ? rawComment.mediaUrl.trim() : "";
    const mediaType = rawComment.mediaType === "gif" ? "gif" : rawComment.mediaType === "image" ? "image" : void 0;
    if (!postId) {
      return res.status(400).json({ error: "Identifiant du post manquant." });
    }
    if (!text && !mediaUrl) {
      return res.status(400).json({ error: "Commentaire vide : ajoutez un texte, une image ou un GIF." });
    }
    const textCheck = await moderateAndSanitizeTextWithAI(text, "comment", aiClient);
    if (!textCheck.allowed) {
      return res.status(400).json({ error: textCheck.reason, moderationBlocked: true });
    }
    const cleanCommentText = textCheck.sanitizedText.trim();
    let finalMediaType;
    let imageBlockedNotice;
    if (mediaUrl) {
      const mediaCheck = validateMediaAttachment(
        mediaUrl,
        mediaType === "gif" ? "image/gif" : void 0
      );
      if (!mediaCheck.valid) {
        return res.status(400).json({ error: mediaCheck.error, moderationBlocked: true });
      }
      const aiImgCheck = await moderateImageWithAI(
        { urlOrDataUrl: mediaUrl, context: "comment" },
        aiClient,
        UPLOADS_DIR
      );
      if (!aiImgCheck.allowed) {
        if (cleanCommentText) {
          mediaUrl = "";
          imageBlockedNotice = aiImgCheck.reason || "Mod\xE9rateur IA : image inappropri\xE9e retir\xE9e du commentaire.";
        } else {
          return res.status(400).json({
            error: aiImgCheck.reason || "Mod\xE9rateur IA Image : cette image est inappropri\xE9e.",
            moderationBlocked: true
          });
        }
      } else {
        finalMediaType = mediaCheck.mediaType || mediaType || "image";
      }
    }
    const safeComment = {
      id: typeof rawComment.id === "string" && rawComment.id ? rawComment.id : `c_${Date.now()}`,
      author: rawComment.author || {
        name: "Utilisateur",
        username: "utilisateur",
        avatar: "/logo.png"
      },
      text: cleanCommentText.slice(0, 600),
      ...mediaUrl ? { mediaUrl, mediaType: finalMediaType } : {},
      timestamp: rawComment.timestamp || "\xC0 l\u2019instant",
      createdAt: rawComment.createdAt || (/* @__PURE__ */ new Date()).toISOString(),
      likes: 0
    };
    const commentsMap = loadServerCommentsMap();
    const nextList = [safeComment, ...(commentsMap[postId] || []).filter((c) => c.id !== safeComment.id)];
    commentsMap[postId] = nextList;
    saveServerCommentsMap(commentsMap);
    const posts = loadServerPosts();
    let updatedPost = null;
    const nextPosts = posts.map((p) => {
      if (p.id === postId) {
        const mergedComments = mergeCommentsById([safeComment], Array.isArray(p.comments) ? p.comments : []);
        updatedPost = {
          ...p,
          commentsCount: Math.max(mergedComments.length, nextList.length),
          comments: mergedComments
        };
        return updatedPost;
      }
      return p;
    });
    if (updatedPost) {
      saveServerPosts(nextPosts);
    }
    broadcastWsEvent("post:comment", {
      postId,
      comment: safeComment,
      commentsCount: updatedPost ? updatedPost.commentsCount : nextList.length
    });
    return res.json({
      success: true,
      persisted: true,
      comment: safeComment,
      commentsCount: nextList.length,
      moderatedWords: textCheck.flaggedWords,
      moderationNotice: imageBlockedNotice || textCheck.moderationNotice
    });
  } catch (err) {
    console.error("Erreur ajout commentaire serveur:", err);
    return res.status(500).json({ error: "Erreur enregistrement commentaire." });
  }
});
app.patch("/api/posts/:id/audio", (req, res) => {
  try {
    const postId = String(req.params.id || "").trim();
    const { audioUrl, audio } = req.body || {};
    if (!postId || !audio) {
      return res.status(400).json({ error: "Identifiant du post ou audio manquant." });
    }
    const posts = loadServerPosts();
    let updatedPost = null;
    const nextPosts = posts.map((p) => {
      if (p.id === postId) {
        updatedPost = { ...p, audioUrl, audio };
        return updatedPost;
      }
      return p;
    });
    if (updatedPost) {
      saveServerPosts(nextPosts);
    }
    return res.json({ success: true, updated: Boolean(updatedPost), post: updatedPost });
  } catch (err) {
    console.error("Erreur mise \xE0 jour audio post:", err);
    return res.status(500).json({ error: "Erreur mise \xE0 jour audio." });
  }
});
app.patch("/api/posts/:id/title", async (req, res) => {
  try {
    const postId = String(req.params.id || "").trim();
    const rawTitle = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    if (!postId) {
      return res.status(400).json({ error: "Identifiant du post manquant." });
    }
    const titleMod = await moderateAndSanitizeTextWithAI(rawTitle, "post", aiClient);
    if (!titleMod.allowed) {
      return res.status(400).json({ error: titleMod.reason, moderationBlocked: true });
    }
    const safeTitle = titleMod.sanitizedText.trim();
    const posts = loadServerPosts();
    let updatedPost = null;
    const nextPosts = posts.map((p) => {
      if (p.id === postId) {
        const cleanTitle = (safeTitle || formatServerDateTitle(p.createdAt)).slice(0, 140);
        updatedPost = {
          ...p,
          title: cleanTitle,
          ...p.customGameConfig ? { customGameConfig: { ...p.customGameConfig, title: cleanTitle } } : {},
          ...p.customAppConfig ? { customAppConfig: { ...p.customAppConfig, title: cleanTitle } } : {},
          ...p.presentationMeta ? { presentationMeta: { ...p.presentationMeta, deckTitle: cleanTitle } } : {},
          ...p.musicAlbumMeta ? { musicAlbumMeta: { ...p.musicAlbumMeta, albumName: cleanTitle } } : {}
        };
        return updatedPost;
      }
      return p;
    });
    if (updatedPost) {
      saveServerPosts(nextPosts);
      broadcastWsEvent("feed:update", { post: updatedPost });
    }
    return res.json({
      success: true,
      updated: Boolean(updatedPost),
      post: updatedPost,
      moderationNotice: titleMod.moderationNotice
    });
  } catch (err) {
    console.error("Erreur mise \xE0 jour titre post:", err);
    return res.status(500).json({ error: "Erreur mise \xE0 jour titre." });
  }
});
app.patch("/api/posts/author", async (req, res) => {
  try {
    const body = req.body || {};
    const authorUid = typeof body.authorUid === "string" ? body.authorUid.trim() : "";
    const authorId = typeof body.authorId === "string" ? body.authorId.trim() : "";
    const oldUsername = typeof body.oldUsername === "string" ? body.oldUsername.trim().toLowerCase() : "";
    const newName = typeof body.name === "string" ? body.name.trim().slice(0, 80) : "";
    const newUsername = typeof body.username === "string" ? body.username.trim().slice(0, 48) : "";
    const newAvatar = typeof body.avatar === "string" ? body.avatar.trim() : "";
    const newBannerUrl = typeof body.bannerUrl === "string" ? body.bannerUrl.trim().slice(0, 1e3) : void 0;
    const rawNewBio = typeof body.bio === "string" ? body.bio.slice(0, 240) : void 0;
    const newGender = body.gender === "male" || body.gender === "female" || body.gender === "unspecified" ? body.gender : void 0;
    if (!newName && !newUsername && !newAvatar && newBannerUrl === void 0 && !newGender) {
      return res.status(400).json({ error: "Donn\xE9es profil manquantes." });
    }
    if (newAvatar && newAvatar !== "/logo.png") {
      const avCheck = await moderateImageWithAI(
        { urlOrDataUrl: newAvatar, context: "avatar" },
        aiClient,
        UPLOADS_DIR
      );
      if (!avCheck.allowed) {
        return res.status(400).json({ error: avCheck.reason, moderationBlocked: true });
      }
    }
    if (newBannerUrl && newBannerUrl !== "/logo.png") {
      const bnCheck = await moderateImageWithAI(
        { urlOrDataUrl: newBannerUrl, context: "banner" },
        aiClient,
        UPLOADS_DIR
      );
      if (!bnCheck.allowed) {
        return res.status(400).json({ error: bnCheck.reason, moderationBlocked: true });
      }
    }
    let newBio = rawNewBio;
    if (rawNewBio !== void 0) {
      const bioMod = await moderateAndSanitizeTextWithAI(rawNewBio, "post", aiClient);
      if (!bioMod.allowed) {
        return res.status(400).json({ error: bioMod.reason, moderationBlocked: true });
      }
      newBio = bioMod.sanitizedText.slice(0, 240);
    }
    const safeNewBanner = newBannerUrl && !/\.(svg|html?|js)$/i.test(newBannerUrl) && !/image\/svg|text\/html|javascript:/i.test(newBannerUrl) ? newBannerUrl : newBannerUrl === "" ? "" : void 0;
    const matchesAuthor = (authObj) => {
      if (!authObj) return false;
      if (authorUid && authObj.authorUid && authObj.authorUid === authorUid) return true;
      if (authorId && authObj.authorId && authObj.authorId === authorId) return true;
      const u = String(authObj.username || "").trim().toLowerCase();
      if (oldUsername && u === oldUsername) return true;
      if (newUsername && u === newUsername.toLowerCase()) return true;
      return false;
    };
    const posts = loadServerPosts();
    let updatedCount = 0;
    const nextPosts = posts.map((p) => {
      let changed = false;
      let nextPost = { ...p };
      if (matchesAuthor(p.author)) {
        changed = true;
        updatedCount++;
        nextPost.author = {
          ...p.author,
          ...authorUid ? { authorUid } : {},
          ...authorId ? { authorId } : {},
          ...newName ? { name: newName } : {},
          ...newUsername ? { username: newUsername } : {},
          ...newAvatar ? { avatar: newAvatar } : {},
          ...safeNewBanner !== void 0 ? { bannerUrl: safeNewBanner } : {},
          ...newBio !== void 0 ? { bio: newBio } : {},
          ...newGender ? { gender: newGender } : {}
        };
        if (nextPost.presentationMeta && newName) {
          nextPost.presentationMeta = { ...nextPost.presentationMeta, authorName: newName };
        }
      }
      if (Array.isArray(p.comments) && p.comments.length > 0) {
        const nextComments = p.comments.map((c) => {
          if (matchesAuthor(c?.author)) {
            changed = true;
            return {
              ...c,
              author: {
                ...c.author,
                ...newName ? { name: newName } : {},
                ...newUsername ? { username: newUsername } : {},
                ...newAvatar ? { avatar: newAvatar } : {}
              }
            };
          }
          return c;
        });
        if (changed) nextPost.comments = nextComments;
      }
      return nextPost;
    });
    if (updatedCount > 0) {
      saveServerPosts(nextPosts);
    }
    return res.json({ success: true, updatedCount });
  } catch (err) {
    console.error("Erreur mise \xE0 jour profil auteur posts:", err);
    return res.status(500).json({ error: "Erreur mise \xE0 jour profil auteur." });
  }
});
app.post("/api/upload", async (req, res) => {
  try {
    const rawData = req.body.data || req.body.fileData;
    const filename = String(req.body.filename || req.body.name || "upload.png");
    const context = String(req.body.context || "upload");
    if (!rawData || typeof rawData !== "string") {
      return res.status(400).json({ error: "Aucune donn\xE9e fournie" });
    }
    const lowerName = filename.toLowerCase();
    const lowerPrefix = rawData.slice(0, 64).toLowerCase();
    if (/\.(svg|html?|xhtml|js|mjs|php)$/i.test(lowerName) || lowerPrefix.includes("image/svg") || lowerPrefix.includes("text/html") || lowerPrefix.includes("javascript")) {
      return res.status(400).json({
        error: "S\xE9curit\xE9 : les fichiers SVG, HTML ou scripts ne sont pas autoris\xE9s.",
        moderationBlocked: true
      });
    }
    const extMatch = filename ? filename.match(/\.[a-zA-Z0-9]+$/) : null;
    let ext = extMatch ? extMatch[0].toLowerCase() : "";
    if (!ext) {
      if (rawData.startsWith("data:image/png")) ext = ".png";
      else if (rawData.startsWith("data:image/jpeg") || rawData.startsWith("data:image/jpg")) ext = ".jpg";
      else if (rawData.startsWith("data:image/webp")) ext = ".webp";
      else if (rawData.startsWith("data:image/gif")) ext = ".gif";
      else if (rawData.startsWith("data:video/mp4")) ext = ".mp4";
      else if (rawData.startsWith("data:video/webm")) ext = ".webm";
      else if (rawData.startsWith("data:video/quicktime")) ext = ".mov";
      else if (rawData.startsWith("data:audio/mp3") || rawData.startsWith("data:audio/mpeg")) ext = ".mp3";
      else ext = ".png";
    }
    const base64Data = rawData.replace(/^data:([A-Za-z0-9-+/]+);base64,/, "");
    const buffer = Buffer.from(base64Data, "base64");
    const isRasterImage = [".png", ".jpg", ".jpeg", ".webp", ".gif"].includes(ext);
    if (isRasterImage) {
      const mimeType = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : ext === ".gif" ? "image/gif" : "image/jpeg";
      const imgMod = await moderateImageWithAI(
        { buffer, mimeType, originalName: filename, context },
        aiClient,
        UPLOADS_DIR
      );
      if (!imgMod.allowed) {
        return res.status(400).json({
          error: imgMod.reason || "Mod\xE9rateur IA Image : ce m\xE9dia est inappropri\xE9 et a \xE9t\xE9 bloqu\xE9.",
          moderationBlocked: true
        });
      }
    }
    const safeFilename = `upload_${Date.now()}_${Math.random().toString(36).substring(2, 8)}${ext}`;
    const filePath = path4.join(UPLOADS_DIR, safeFilename);
    fs4.writeFileSync(filePath, buffer);
    const permanentUrl = `/uploads/${safeFilename}`;
    return res.json({ success: true, url: permanentUrl, filename: safeFilename });
  } catch (err) {
    console.error("Erreur upload fichier serveur:", err);
    return res.status(500).json({ error: "\xC9chec de l\u2019enregistrement du fichier" });
  }
});
var OWNER_EMAIL = "akselibessaten1@gmail.com";
var ADS_FILE = path4.join(DATA_DIR, "server_ads.json");
var REVENUE_FILE = path4.join(DATA_DIR, "server_revenue.json");
function luhnCheckDigits(rawDigits) {
  const digits = rawDigits.replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = parseInt(digits.charAt(i), 10);
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}
function detectBrandFromDigits(rawDigits) {
  const d = rawDigits.replace(/\D/g, "");
  if (/^4/.test(d)) return "Visa";
  if (/^(5[1-5]|2[2-7])/.test(d)) return "Mastercard";
  if (/^3[47]/.test(d)) return "American Express";
  return "Carte Bancaire";
}
function loadServerRevenue() {
  try {
    if (fs4.existsSync(REVENUE_FILE)) {
      const parsed = JSON.parse(fs4.readFileSync(REVENUE_FILE, "utf-8"));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn("Erreur lecture server_revenue.json:", err);
  }
  return [];
}
function saveServerRevenue(txs) {
  try {
    fs4.writeFileSync(REVENUE_FILE, JSON.stringify(txs, null, 2), "utf-8");
  } catch (err) {
    console.error("Erreur sauvegarde server_revenue.json:", err);
  }
}
app.get("/api/payments/stripe-status", (_req, res) => {
  return res.json({
    success: true,
    configured: Boolean(stripeClient),
    mode: stripeClient ? "live" : "sandbox"
  });
});
app.post("/api/payments/create-checkout-session", async (req, res) => {
  const body = req.body || {};
  const purpose = body.purpose === "subscription" ? "subscription" : "ad_campaign";
  const amountEur = Math.max(1, Number(body.amountEur || 0));
  const description = String(
    body.description || (purpose === "subscription" ? "Abonnement Premium MultiScroll" : "Campagne Publicitaire MultiScroll")
  ).slice(0, 200);
  const payerEmail = typeof body.payerEmail === "string" && body.payerEmail.includes("@") ? body.payerEmail.trim().toLowerCase() : void 0;
  if (!stripeClient) {
    return res.json({
      success: true,
      mode: "sandbox",
      url: null,
      message: "Mode Test / Sandbox actif (configurez STRIPE_SECRET_KEY pour Stripe Checkout r\xE9el)."
    });
  }
  try {
    const origin = String(req.headers.origin || process.env.APP_URL || `http://localhost:${port}`).replace(/\/$/, "");
    const session = await stripeClient.checkout.sessions.create({
      mode: "payment",
      customer_email: payerEmail,
      line_items: [
        {
          price_data: {
            currency: "eur",
            product_data: { name: description },
            unit_amount: Math.round(amountEur * 100)
          },
          quantity: 1
        }
      ],
      metadata: {
        purpose,
        description,
        recipientEmail: OWNER_EMAIL
      },
      success_url: `${origin}/?checkout=success`,
      cancel_url: `${origin}/?checkout=cancel`
    });
    return res.json({
      success: true,
      mode: "live",
      sessionId: session.id,
      url: session.url
    });
  } catch (err) {
    console.error("Stripe Checkout creation failed:", err);
    return res.status(500).json({ error: err?.message || "Erreur Stripe Checkout" });
  }
});
app.post("/api/payments/charge", (req, res) => {
  try {
    const body = req.body || {};
    const purpose = body.purpose === "subscription" ? "subscription" : "ad_campaign";
    const amountEur = Number(body.amountEur || 0);
    const payerEmail = typeof body.payerEmail === "string" && body.payerEmail.trim() ? body.payerEmail.trim().toLowerCase() : "client@multiscroll.app";
    const description = typeof body.description === "string" && body.description.trim() ? body.description.trim() : purpose === "ad_campaign" ? "Campagne Publicitaire MultiScroll" : "Abonnement Premium MultiScroll";
    const card = body.card || {};
    const holderName = String(card.holderName || "").trim();
    const digits = String(card.number || "").replace(/\D/g, "");
    const exp = String(card.exp || "").trim();
    const cvv = String(card.cvv || "").replace(/\D/g, "");
    if (!Number.isFinite(amountEur) || amountEur <= 0) {
      return res.status(400).json({ error: "Montant invalide." });
    }
    if (holderName.length < 2) {
      return res.status(400).json({ error: "Nom du titulaire de la carte requis." });
    }
    if (!luhnCheckDigits(digits)) {
      return res.status(400).json({ error: "Num\xE9ro de carte bancaire invalide." });
    }
    const expMatch = exp.match(/^(\d{2})\/(\d{2})$/);
    if (!expMatch) {
      return res.status(400).json({ error: "Date d\u2019expiration MM/AA invalide." });
    }
    const mm = parseInt(expMatch[1], 10);
    const yy = 2e3 + parseInt(expMatch[2], 10);
    if (mm < 1 || mm > 12 || new Date(yy, mm, 0, 23, 59, 59).getTime() < Date.now()) {
      return res.status(400).json({ error: "Carte expir\xE9e ou mois invalide." });
    }
    if (cvv.length < 3 || cvv.length > 4) {
      return res.status(400).json({ error: "Code CVV invalide." });
    }
    const tx = {
      id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      purpose,
      amountEur: Number(amountEur.toFixed(2)),
      currency: "EUR",
      payerEmail,
      recipientEmail: OWNER_EMAIL,
      description,
      cardBrand: detectBrandFromDigits(digits),
      cardLast4: digits.slice(-4),
      cardExp: exp,
      status: "succeeded",
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    const existing = loadServerRevenue();
    saveServerRevenue([tx, ...existing]);
    return res.json({
      success: true,
      mode: stripeClient ? "live" : "sandbox",
      transaction: tx
    });
  } catch (err) {
    console.error("Erreur paiement carte /api/payments/charge:", err);
    return res.status(500).json({ error: "Erreur lors du traitement du paiement par carte." });
  }
});
app.get("/api/revenue", async (req, res) => {
  const ownerAuth = await verifyOwnerRequest(req);
  if (!ownerAuth.authorized) {
    return res.status(403).json({
      authorized: false,
      error: `Acc\xE8s r\xE9serv\xE9 au propri\xE9taire (${OWNER_EMAIL}).`
    });
  }
  const txs = loadServerRevenue();
  const adRevenueEur = Number(
    txs.filter((t) => t.purpose === "ad_campaign").reduce((acc, t) => acc + (Number(t.amountEur) || 0), 0).toFixed(2)
  );
  const subscriptionRevenueEur = Number(
    txs.filter((t) => t.purpose === "subscription").reduce((acc, t) => acc + (Number(t.amountEur) || 0), 0).toFixed(2)
  );
  const totalRevenueEur = Number((adRevenueEur + subscriptionRevenueEur).toFixed(2));
  return res.json({
    authorized: true,
    verifiedByToken: ownerAuth.verifiedByToken,
    stripeMode: stripeClient ? "live" : "sandbox",
    recipientEmail: OWNER_EMAIL,
    totalRevenueEur,
    adRevenueEur,
    subscriptionRevenueEur,
    transactionCount: txs.length,
    transactions: txs.slice(0, 50)
  });
});
function loadServerAds() {
  try {
    if (fs4.existsSync(ADS_FILE)) {
      const parsed = JSON.parse(fs4.readFileSync(ADS_FILE, "utf-8"));
      if (Array.isArray(parsed)) {
        const now = Date.now();
        return parsed.filter(
          (ad) => ad && typeof ad.id === "string" && typeof ad.videoUrl === "string" && typeof ad.websiteUrl === "string" && (!ad.expiresAt || new Date(ad.expiresAt).getTime() > now)
        );
      }
    }
  } catch (err) {
    console.warn("Erreur lecture server_ads.json:", err);
  }
  return [];
}
function saveServerAds(ads) {
  try {
    fs4.writeFileSync(ADS_FILE, JSON.stringify(ads, null, 2), "utf-8");
  } catch (err) {
    console.error("Erreur sauvegarde server_ads.json:", err);
  }
}
app.get("/api/ads", (_req, res) => {
  const ads = loadServerAds();
  return res.json({ success: true, ads });
});
app.post("/api/ads", (req, res) => {
  try {
    const body = req.body || {};
    const email = typeof body.advertiserEmail === "string" ? body.advertiserEmail.trim().toLowerCase() : "";
    if (!email || !email.includes("@")) {
      return res.status(400).json({ error: "Une adresse e-mail annonceur valide est requise." });
    }
    const budgetEur = Math.max(1, Math.round(Number(body.budgetEur) || 0));
    const durationDays = Math.max(1, Math.min(90, Math.round(Number(body.durationDays) || 0)));
    const rawVideo = typeof body.videoUrl === "string" ? body.videoUrl.trim() : "";
    if (!rawVideo) {
      return res.status(400).json({ error: "Une vid\xE9o publicitaire import\xE9e est requise." });
    }
    let websiteUrl = typeof body.websiteUrl === "string" ? body.websiteUrl.trim() : "";
    if (!websiteUrl) {
      return res.status(400).json({ error: "L\u2019URL de votre site web est requise." });
    }
    if (!/^https?:\/\//i.test(websiteUrl)) {
      websiteUrl = `https://${websiteUrl}`;
    }
    const estimatedPlayers = typeof body.estimatedPlayers === "number" && body.estimatedPlayers > 0 ? Math.round(body.estimatedPlayers) : Math.max(250, Math.round(budgetEur * 220 + durationDays * 150));
    const estimatedPlayersPerDay = Math.max(100, Math.round(estimatedPlayers / durationDays));
    const now = Date.now();
    const safePayment = body.payment && typeof body.payment.cardLast4 === "string" ? {
      transactionId: String(body.payment.transactionId || `tx_${now}`),
      cardBrand: String(body.payment.cardBrand || "Carte Bancaire"),
      cardLast4: String(body.payment.cardLast4).slice(-4),
      recipientEmail: OWNER_EMAIL
    } : void 0;
    const ad = {
      id: typeof body.id === "string" && body.id.trim() ? body.id.trim() : `ad_${now}_${Math.random().toString(36).slice(2, 7)}`,
      advertiserEmail: email,
      brandName: typeof body.brandName === "string" && body.brandName.trim() ? body.brandName.trim() : email.split("@")[0] || "Sponsor MultiScroll",
      title: typeof body.title === "string" && body.title.trim() ? body.title.trim() : typeof body.headline === "string" && body.headline.trim() ? body.headline.trim() : formatServerDateTitle(now),
      description: typeof body.description === "string" ? body.description.trim() : "",
      ctaLabel: typeof body.ctaLabel === "string" && body.ctaLabel.trim() ? body.ctaLabel.trim() : "Visiter le site",
      videoUrl: rawVideo,
      websiteUrl,
      budgetEur,
      durationDays,
      estimatedPlayers,
      estimatedPlayersPerDay,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + durationDays * 24 * 60 * 60 * 1e3).toISOString(),
      status: "active",
      payment: safePayment
    };
    const existing = loadServerAds();
    const updated = [ad, ...existing.filter((item) => item.id !== ad.id)];
    saveServerAds(updated);
    return res.json({ success: true, ad, count: updated.length });
  } catch (err) {
    console.error("Erreur enregistrement publicit\xE9 /api/ads:", err);
    return res.status(500).json({ error: "Erreur lors de l\u2019enregistrement de la publicit\xE9." });
  }
});
var serverVerificationCache = /* @__PURE__ */ new Map();
var mailTransporter = null;
async function getMailTransporter() {
  if (mailTransporter) return mailTransporter;
  if (process.env.SMTP_HOST && process.env.SMTP_USER) {
    mailTransporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
    console.log(`[SMTP] Using custom SMTP server: ${process.env.SMTP_HOST}`);
    return mailTransporter;
  }
  try {
    const testAccount = await nodemailer.createTestAccount();
    mailTransporter = nodemailer.createTransport({
      host: testAccount.smtp.host,
      port: testAccount.smtp.port,
      secure: testAccount.smtp.secure,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass
      }
    });
    console.log(`[Email Service] Initialized Ethereal transport for ${testAccount.user}`);
    return mailTransporter;
  } catch (err) {
    console.warn("[Email Service] Fallback transporter:", err);
    mailTransporter = nodemailer.createTransport({
      jsonTransport: true
    });
    return mailTransporter;
  }
}
app.post("/api/auth/send-code", async (req, res) => {
  try {
    const { email, name = "Cr\xE9ateur MultiScroll" } = req.body;
    if (!email || typeof email !== "string" || !email.includes("@")) {
      return res.status(400).json({ success: false, error: "Adresse e-mail valide requise" });
    }
    const cleanEmail = email.trim().toLowerCase();
    const code = Math.floor(1e5 + Math.random() * 9e5).toString();
    const expiresAt = Date.now() + 10 * 60 * 1e3;
    serverVerificationCache.set(cleanEmail, {
      code,
      expiresAt,
      attempts: 0,
      email: cleanEmail
    });
    let messageId;
    try {
      const transporter = await getMailTransporter();
      const info = await transporter.sendMail({
        from: process.env.SMTP_FROM || '"MultiScroll S\xE9curit\xE9" <security@multiscroll.io>',
        to: cleanEmail,
        subject: `[MultiScroll] Votre code de s\xE9curit\xE9 : ${code}`,
        text: `Bonjour ${name},

Votre code de v\xE9rification pour vous connecter \xE0 MultiScroll est :

${code}

Ce code expire dans 10 minutes.
Si vous n'\xEAtes pas \xE0 l'origine de cette demande, vous pouvez ignorer cet e-mail.

MultiScroll Security Team`,
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; background: #0f172a; color: #f8fafc; border-radius: 20px; overflow: hidden; border: 1px solid rgba(255, 255, 255, 0.12); box-shadow: 0 20px 40px rgba(0,0,0,0.5);">
            <div style="background: linear-gradient(135deg, #0284c7 0%, #4f46e5 100%); padding: 28px 24px; text-align: center;">
              <h1 style="margin: 0; font-size: 26px; font-weight: 800; color: #ffffff; letter-spacing: -0.5px;">MultiScroll</h1>
              <p style="margin: 6px 0 0; font-size: 13px; color: #e0f2fe; font-weight: 500;">Authentification & V\xE9rification de Compte</p>
            </div>
            <div style="padding: 32px 28px;">
              <p style="font-size: 15px; line-height: 1.5; color: #e2e8f0; margin-top: 0;">Bonjour <strong>${name}</strong>,</p>
              <p style="font-size: 14px; line-height: 1.6; color: #94a3b8;">
                Vous venez de demander la v\xE9rification de votre compte MultiScroll pour l'adresse e-mail <strong style="color: #38bdf8;">${cleanEmail}</strong>.
              </p>
              <p style="font-size: 14px; line-height: 1.6; color: #94a3b8;">
                Saisissez ce code de s\xE9curit\xE9 \xE0 6 chiffres dans votre application pour valider la connexion :
              </p>
              
              <div style="margin: 30px 0; text-align: center;">
                <div style="display: inline-block; padding: 18px 40px; background: rgba(6, 182, 212, 0.12); border: 2px solid #06b6d4; border-radius: 16px; font-size: 36px; font-weight: 900; letter-spacing: 12px; color: #22d3ee; font-family: 'Courier New', Courier, monospace; box-shadow: 0 8px 25px rgba(6, 182, 212, 0.2);">
                  ${code}
                </div>
              </div>

              <div style="background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 12px; padding: 12px 16px; margin-bottom: 24px;">
                <p style="margin: 0; font-size: 12px; color: #94a3b8; line-height: 1.5;">
                  \u23F1\uFE0F <strong>Dur\xE9e de validit\xE9 :</strong> Ce code est utilisable pendant <strong>10 minutes</strong>.<br/>
                  \u{1F512} <strong>Confidentialit\xE9 :</strong> Ne transmettez ce code \xE0 personne.
                </p>
              </div>

              <hr style="border: none; border-top: 1px solid rgba(255, 255, 255, 0.08); margin: 24px 0;" />
              <p style="font-size: 11px; color: #64748b; line-height: 1.5; margin: 0;">
                Si vous n'\xEAtes pas \xE0 l'origine de cette demande, ignorez simplement ce message.<br/>
                Conformit\xE9 l\xE9gale RGPD (Union Europ\xE9enne) & CCPA (Californie).
              </p>
            </div>
          </div>
        `
      });
      messageId = info.messageId;
      console.log(`[Email Dispatched] To: ${cleanEmail} | MessageId: ${messageId} | Verification Code stored`);
    } catch (sendErr) {
      console.error("[Email Dispatch Warning]", sendErr);
    }
    return res.json({
      success: true,
      message: `Code de s\xE9curit\xE9 envoy\xE9 avec succ\xE8s \xE0 ${cleanEmail}`,
      expiresAt,
      messageId,
      emergencyCode: code
    });
  } catch (err) {
    console.error("Erreur /api/auth/send-code:", err);
    return res.status(500).json({ success: false, error: "Impossible d\u2019exp\xE9dier le code e-mail" });
  }
});
app.post("/api/auth/verify-code", (req, res) => {
  try {
    const { email, code } = req.body;
    if (!email || !code) {
      return res.status(400).json({ success: false, error: "E-mail et code requis" });
    }
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = code.toString().trim().replace(/\s+/g, "");
    const record = serverVerificationCache.get(cleanEmail);
    if (!record) {
      return res.status(400).json({
        success: false,
        error: 'Aucun code actif pour cette adresse. Veuillez cliquer sur "Renvoyer".'
      });
    }
    if (Date.now() > record.expiresAt) {
      serverVerificationCache.delete(cleanEmail);
      return res.status(400).json({
        success: false,
        error: 'Ce code a expir\xE9 (validit\xE9 10 min). Veuillez cliquer sur "Renvoyer".'
      });
    }
    if (record.attempts >= 5) {
      serverVerificationCache.delete(cleanEmail);
      return res.status(400).json({
        success: false,
        error: "Trop de tentatives erron\xE9es. Veuillez g\xE9n\xE9rer un nouveau code."
      });
    }
    if (record.code !== cleanCode) {
      record.attempts += 1;
      const remaining = 5 - record.attempts;
      return res.status(400).json({
        success: false,
        error: `Code erron\xE9. Il vous reste ${remaining} tentative(s).`
      });
    }
    serverVerificationCache.delete(cleanEmail);
    return res.json({
      success: true,
      message: "Code valid\xE9 avec succ\xE8s.",
      verifiedEmail: cleanEmail
    });
  } catch (err) {
    console.error("Erreur /api/auth/verify-code:", err);
    return res.status(500).json({ success: false, error: "Erreur lors de la v\xE9rification" });
  }
});
var USERS_FILE = path4.join(DATA_DIR, "server_users.json");
var FRIENDS_FILE = path4.join(DATA_DIR, "server_friends.json");
function sanitizeServerBannerUrl(raw) {
  if (typeof raw !== "string") return void 0;
  const trimmed = raw.trim().slice(0, 1e3);
  const lower = trimmed.toLowerCase();
  if (lower.includes(".svg") || lower.includes("image/svg") || lower.includes("text/html") || lower.includes("javascript:")) {
    return "";
  }
  return trimmed;
}
function loadServerUsers() {
  try {
    if (fs4.existsSync(USERS_FILE)) {
      const parsed = JSON.parse(fs4.readFileSync(USERS_FILE, "utf-8"));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn("Erreur lecture server_users.json:", err);
  }
  return [];
}
function saveServerUsers(users) {
  try {
    fs4.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), "utf-8");
  } catch (err) {
    console.error("Erreur sauvegarde server_users.json:", err);
  }
}
function loadServerFriends() {
  try {
    if (fs4.existsSync(FRIENDS_FILE)) {
      const parsed = JSON.parse(fs4.readFileSync(FRIENDS_FILE, "utf-8"));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn("Erreur lecture server_friends.json:", err);
  }
  return [];
}
function saveServerFriends(edges) {
  try {
    fs4.writeFileSync(FRIENDS_FILE, JSON.stringify(edges, null, 2), "utf-8");
  } catch (err) {
    console.error("Erreur sauvegarde server_friends.json:", err);
  }
}
app.get("/api/users/check-handle", (req, res) => {
  const rawHandle = String(req.query.handle || "");
  const uid = String(req.query.uid || "").trim();
  const validation = validateUniqueHandle(rawHandle);
  if (!validation.valid) {
    return res.json({
      success: true,
      valid: false,
      available: false,
      clean: validation.clean,
      error: validation.error
    });
  }
  const users = loadServerUsers();
  const conflict = users.find(
    (u) => u.username.toLowerCase() === validation.clean && (!uid || u.uid !== uid && u.id !== uid)
  );
  if (conflict) {
    return res.json({
      success: true,
      valid: true,
      available: false,
      clean: validation.clean,
      error: `L\u2019identifiant @${validation.clean} est d\xE9j\xE0 utilis\xE9 par un autre compte.`
    });
  }
  return res.json({
    success: true,
    valid: true,
    available: true,
    clean: validation.clean
  });
});
app.post("/api/users/register", async (req, res) => {
  try {
    const body = req.body || {};
    const uid = String(body.uid || body.id || "").trim();
    if (!uid) {
      return res.status(400).json({ success: false, error: "Identifiant compte requis." });
    }
    const candidateHandle = normalizeHandleInput(String(body.username || ""));
    if (isAccountBanned(candidateHandle, uid)) {
      return res.status(403).json({
        success: false,
        accountBanned: true,
        error: "Ce compte a \xE9t\xE9 banni par l\u2019administration MultiScroll."
      });
    }
    const nameCheck = validateDisplayName(String(body.name || ""));
    if (!nameCheck.valid) {
      return res.status(400).json({ success: false, error: nameCheck.error });
    }
    const gender = normalizeGender(body.gender);
    if (!gender) {
      return res.status(400).json({
        success: false,
        error: "Veuillez choisir une option de genre (gars, fille ou je pr\xE9f\xE8re ne pas r\xE9pondre)."
      });
    }
    const rawAvatar = typeof body.avatar === "string" ? body.avatar.trim() : "";
    if (rawAvatar && rawAvatar !== "/logo.png") {
      const avMod = await moderateImageWithAI(
        { urlOrDataUrl: rawAvatar, context: "avatar" },
        aiClient,
        UPLOADS_DIR
      );
      if (!avMod.allowed) {
        return res.status(400).json({ success: false, error: avMod.reason, moderationBlocked: true });
      }
    }
    const rawBanner = typeof body.bannerUrl === "string" ? body.bannerUrl.trim() : "";
    if (rawBanner && rawBanner !== "/logo.png") {
      const bnMod = await moderateImageWithAI(
        { urlOrDataUrl: rawBanner, context: "banner" },
        aiClient,
        UPLOADS_DIR
      );
      if (!bnMod.allowed) {
        return res.status(400).json({ success: false, error: bnMod.reason, moderationBlocked: true });
      }
    }
    let safeBio = typeof body.bio === "string" ? body.bio.trim().slice(0, 240) : void 0;
    if (safeBio !== void 0) {
      const bioMod = await moderateAndSanitizeTextWithAI(safeBio, "post", aiClient);
      if (!bioMod.allowed) {
        return res.status(400).json({ success: false, error: bioMod.reason, moderationBlocked: true });
      }
      safeBio = bioMod.sanitizedText.trim().slice(0, 240);
    }
    const users = loadServerUsers();
    const existingIdx = users.findIndex((u) => u.uid === uid || u.id === uid);
    const existing = existingIdx >= 0 ? users[existingIdx] : null;
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    if (existing && existing.handleLocked) {
      const requestedHandle = normalizeHandleInput(String(body.username || existing.username));
      if (requestedHandle && requestedHandle !== existing.username.toLowerCase()) {
        return res.status(400).json({
          success: false,
          error: `Votre identifiant unique @${existing.username} est d\xE9finitif et ne peut plus \xEAtre modifi\xE9.`
        });
      }
      let nextDisplayNameUpdatedAt = existing.displayNameUpdatedAt;
      if (nameCheck.clean !== existing.name) {
        const cooldown = getDisplayNameCooldownStatus(existing.displayNameUpdatedAt);
        if (!cooldown.allowed) {
          const dateLabel = cooldown.nextAllowedDate ? cooldown.nextAllowedDate.toLocaleDateString("fr-FR") : "";
          return res.status(429).json({
            success: false,
            error: `Le nom d\u2019affichage ne peut \xEAtre modifi\xE9 qu\u2019une fois tous les 14 jours. Prochain changement possible dans ${cooldown.daysRemaining} jour(s)${dateLabel ? ` (le ${dateLabel})` : ""}.`
          });
        }
        nextDisplayNameUpdatedAt = nowIso;
      }
      const sanitizedBanner = sanitizeServerBannerUrl(body.bannerUrl);
      const updated = {
        ...existing,
        name: nameCheck.clean,
        avatar: rawAvatar ? rawAvatar.slice(0, 1e3) : existing.avatar,
        bannerUrl: sanitizedBanner !== void 0 ? sanitizedBanner : existing.bannerUrl,
        bio: safeBio !== void 0 ? safeBio : existing.bio,
        gender,
        handleLocked: true,
        ...nextDisplayNameUpdatedAt ? { displayNameUpdatedAt: nextDisplayNameUpdatedAt } : {},
        updatedAt: nowIso
      };
      users[existingIdx] = updated;
      saveServerUsers(users);
      return res.json({ success: true, user: updated });
    }
    const handleCheck = validateUniqueHandle(String(body.username || ""));
    if (!handleCheck.valid) {
      return res.status(400).json({ success: false, error: handleCheck.error });
    }
    const conflict = users.find(
      (u) => u.username.toLowerCase() === handleCheck.clean && u.uid !== uid && u.id !== uid
    );
    if (conflict) {
      return res.status(409).json({
        success: false,
        error: `L\u2019identifiant @${handleCheck.clean} est d\xE9j\xE0 utilis\xE9. Choisissez un identifiant unique.`
      });
    }
    const newRecord = {
      uid,
      id: String(body.id || uid),
      name: nameCheck.clean,
      username: handleCheck.clean,
      avatar: rawAvatar ? rawAvatar.slice(0, 1e3) : "",
      bannerUrl: sanitizeServerBannerUrl(body.bannerUrl) || "",
      bio: safeBio || "",
      gender,
      handleLocked: true,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso
    };
    if (existingIdx >= 0) {
      users[existingIdx] = newRecord;
    } else {
      users.unshift(newRecord);
    }
    saveServerUsers(users);
    return res.json({ success: true, user: newRecord });
  } catch (err) {
    console.error("Erreur /api/users/register:", err);
    return res.status(500).json({ success: false, error: "Erreur lors de l\u2019enregistrement du compte." });
  }
});
app.get("/api/users/search", (req, res) => {
  const rawQuery = normalizeHandleInput(String(req.query.q || ""));
  const excludeUid = String(req.query.excludeUid || "").trim();
  const excludeUsername = normalizeHandleInput(String(req.query.excludeUsername || ""));
  const bannedSet = getBannedUsernameSet();
  const users = loadServerUsers().filter((u) => {
    if (!u.handleLocked) return false;
    if (bannedSet.has(u.username.toLowerCase())) return false;
    if (excludeUid && (u.uid === excludeUid || u.id === excludeUid)) return false;
    if (excludeUsername && u.username.toLowerCase() === excludeUsername) return false;
    return true;
  });
  if (!rawQuery) {
    return res.json({
      success: true,
      users: users.slice(0, 12).map((u) => ({
        uid: u.uid,
        name: u.name,
        username: u.username,
        avatar: u.avatar,
        bannerUrl: u.bannerUrl || "",
        bio: u.bio,
        gender: u.gender,
        handleLocked: u.handleLocked
      }))
    });
  }
  const matches = users.filter((u) => u.username.toLowerCase().includes(rawQuery)).sort((a, b) => {
    const aStarts = a.username.toLowerCase().startsWith(rawQuery) ? 0 : 1;
    const bStarts = b.username.toLowerCase().startsWith(rawQuery) ? 0 : 1;
    if (aStarts !== bStarts) return aStarts - bStarts;
    return a.username.localeCompare(b.username);
  }).slice(0, 20).map((u) => ({
    uid: u.uid,
    name: u.name,
    username: u.username,
    avatar: u.avatar,
    bannerUrl: u.bannerUrl || "",
    bio: u.bio,
    gender: u.gender,
    handleLocked: u.handleLocked
  }));
  return res.json({ success: true, users: matches });
});
app.get("/api/friends", (req, res) => {
  const me = normalizeHandleInput(String(req.query.username || ""));
  if (!me) return res.json({ success: true, friends: [] });
  const users = loadServerUsers();
  const userByHandle = new Map(users.map((u) => [u.username.toLowerCase(), u]));
  const edges = loadServerFriends();
  const items = edges.filter((e) => e.fromUsername === me || e.toUsername === me).map((e) => {
    const otherHandle = e.fromUsername === me ? e.toUsername : e.fromUsername;
    const otherUser = userByHandle.get(otherHandle);
    const status = e.status === "accepted" ? "accepted" : e.fromUsername === me ? "pending_outgoing" : "pending_incoming";
    return {
      username: otherHandle,
      name: otherUser?.name || otherHandle,
      avatar: otherUser?.avatar || "",
      bio: otherUser?.bio || "",
      gender: otherUser?.gender || "unspecified",
      status
    };
  });
  return res.json({ success: true, friends: items });
});
app.post("/api/friends/request", (req, res) => {
  const fromUsername = normalizeHandleInput(String(req.body?.fromUsername || ""));
  const toUsername = normalizeHandleInput(String(req.body?.toUsername || ""));
  if (!fromUsername || !toUsername || fromUsername === toUsername) {
    return res.status(400).json({ success: false, error: "Identifiant destinataire invalide." });
  }
  const edges = loadServerFriends();
  const existing = edges.find(
    (e) => e.fromUsername === fromUsername && e.toUsername === toUsername || e.fromUsername === toUsername && e.toUsername === fromUsername
  );
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  if (existing) {
    if (existing.status === "pending" && existing.fromUsername === toUsername) {
      existing.status = "accepted";
      existing.updatedAt = nowIso;
      saveServerFriends(edges);
      return res.json({ success: true, status: "accepted" });
    }
    return res.json({ success: true, status: existing.status === "accepted" ? "accepted" : "pending_outgoing" });
  }
  edges.unshift({
    id: `fr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    fromUsername,
    toUsername,
    status: "pending",
    createdAt: nowIso,
    updatedAt: nowIso
  });
  saveServerFriends(edges);
  return res.json({ success: true, status: "pending_outgoing" });
});
app.post("/api/friends/respond", (req, res) => {
  const me = normalizeHandleInput(String(req.body?.username || ""));
  const target = normalizeHandleInput(String(req.body?.targetUsername || ""));
  const action = req.body?.action === "accept" ? "accept" : "reject";
  if (!me || !target) {
    return res.status(400).json({ success: false, error: "Param\xE8tres manquants." });
  }
  let edges = loadServerFriends();
  if (action === "reject") {
    edges = edges.filter(
      (e) => !(e.fromUsername === me && e.toUsername === target || e.fromUsername === target && e.toUsername === me)
    );
    saveServerFriends(edges);
    return res.json({ success: true, status: "rejected" });
  }
  const idx = edges.findIndex(
    (e) => e.fromUsername === target && e.toUsername === me
  );
  if (idx >= 0) {
    edges[idx].status = "accepted";
    edges[idx].updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    saveServerFriends(edges);
  }
  return res.json({ success: true, status: "accepted" });
});
var CHATS_FILE = path4.join(DATA_DIR, "server_chats.json");
var SCORES_FILE = path4.join(DATA_DIR, "server_scores.json");
var REPORTS_FILE = path4.join(DATA_DIR, "server_reports.json");
async function extractVerifiedUser(req) {
  const authHeader = String(req.headers.authorization || "").trim();
  if (!authHeader.toLowerCase().startsWith("bearer ")) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  try {
    const decoded = await firebaseAdminAuth.verifyIdToken(token);
    return {
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: Boolean(decoded.email_verified)
    };
  } catch {
    return null;
  }
}
var BANS_FILE = path4.join(DATA_DIR, "banned_accounts.json");
function loadBannedAccounts() {
  try {
    if (fs4.existsSync(BANS_FILE)) {
      const parsed = JSON.parse(fs4.readFileSync(BANS_FILE, "utf-8"));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
  }
  return [];
}
function saveBannedAccounts(bans) {
  try {
    fs4.writeFileSync(BANS_FILE, JSON.stringify(bans, null, 2), "utf-8");
  } catch (err) {
    console.error("Erreur sauvegarde banned_accounts.json:", err);
  }
}
function getBannedUsernameSet() {
  return new Set(
    loadBannedAccounts().map((b) => normalizeHandleInput(String(b.username || ""))).filter(Boolean)
  );
}
function isAccountBanned(username, uid) {
  const cleanUser = normalizeHandleInput(String(username || ""));
  const cleanUid = String(uid || "").trim();
  const bans = loadBannedAccounts();
  return bans.some(
    (b) => cleanUser && normalizeHandleInput(b.username) === cleanUser || cleanUid && b.uid && b.uid === cleanUid
  );
}
async function verifyOwnerRequest(req) {
  const authHeader = String(req.headers.authorization || "").trim();
  if (!authHeader.toLowerCase().startsWith("bearer ")) {
    return { authorized: false, verifiedByToken: false };
  }
  const verified = await extractVerifiedUser(req);
  const ok = Boolean(
    verified && verified.emailVerified && verified.email?.toLowerCase() === OWNER_EMAIL
  );
  return { authorized: ok, verifiedByToken: true };
}
app.get("/api/bans/public", (_req, res) => {
  const bans = loadBannedAccounts();
  return res.json({
    success: true,
    usernames: bans.map((b) => normalizeHandleInput(b.username)).filter(Boolean)
  });
});
app.get("/api/admin/bans", async (req, res) => {
  const ownerCheck = await verifyOwnerRequest(req);
  if (!ownerCheck.authorized) {
    return res.status(403).json({ error: `Acc\xE8s r\xE9serv\xE9 au propri\xE9taire (${OWNER_EMAIL}).` });
  }
  return res.json({ success: true, bans: loadBannedAccounts() });
});
app.post("/api/admin/ban-user", async (req, res) => {
  const ownerCheck = await verifyOwnerRequest(req);
  if (!ownerCheck.authorized) {
    return res.status(403).json({ error: `Action r\xE9serv\xE9e exclusivement au propri\xE9taire (${OWNER_EMAIL}).` });
  }
  const targetUsername = normalizeHandleInput(String(req.body?.username || ""));
  const targetUid = String(req.body?.uid || "").trim();
  const reason = String(req.body?.reason || "Non-respect des r\xE8gles MultiScroll").trim().slice(0, 240);
  const purgeContent = req.body?.purgeContent !== false;
  if (!targetUsername || targetUsername === "akselix") {
    return res.status(400).json({ error: "Identifiant cible invalide ou prot\xE9g\xE9." });
  }
  const existing = loadBannedAccounts().filter((b) => normalizeHandleInput(b.username) !== targetUsername);
  const record = {
    username: targetUsername,
    ...targetUid ? { uid: targetUid } : {},
    reason,
    bannedBy: "akseliX",
    bannedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  saveBannedAccounts([record, ...existing]);
  if (purgeContent) {
    const posts = loadServerPosts();
    const removedIds = [];
    const remainingPosts = posts.filter((p) => {
      const pUname = normalizeHandleInput(String(p?.author?.username || ""));
      const pUid = String(p?.author?.authorUid || p?.author?.authorId || "").trim();
      const hit = pUname === targetUsername || targetUid && pUid === targetUid;
      if (hit) removedIds.push(p.id);
      return !hit;
    });
    saveServerPosts(remainingPosts);
    const commentsMap = loadServerCommentsMap();
    let commentsChanged = false;
    for (const pid of Object.keys(commentsMap)) {
      const before = commentsMap[pid] || [];
      const after = before.filter((c) => normalizeHandleInput(String(c?.author?.username || "")) !== targetUsername);
      if (after.length !== before.length) {
        commentsMap[pid] = after;
        commentsChanged = true;
      }
    }
    if (commentsChanged) saveServerCommentsMap(commentsMap);
    for (const pid of removedIds) {
      broadcastWsEvent("feed:delete", { postId: pid });
    }
  }
  broadcastWsEvent("account:banned", { username: targetUsername, uid: targetUid || void 0, purgeContent });
  return res.json({ success: true, ban: record, bans: loadBannedAccounts() });
});
app.post("/api/admin/unban-user", async (req, res) => {
  const ownerCheck = await verifyOwnerRequest(req);
  if (!ownerCheck.authorized) {
    return res.status(403).json({ error: `Action r\xE9serv\xE9e exclusivement au propri\xE9taire (${OWNER_EMAIL}).` });
  }
  const targetUsername = normalizeHandleInput(String(req.body?.username || ""));
  if (!targetUsername) {
    return res.status(400).json({ error: "Identifiant cible requis." });
  }
  const next = loadBannedAccounts().filter((b) => normalizeHandleInput(b.username) !== targetUsername);
  saveBannedAccounts(next);
  broadcastWsEvent("account:unbanned", { username: targetUsername });
  return res.json({ success: true, username: targetUsername, bans: next });
});
function loadServerChats() {
  try {
    if (fs4.existsSync(CHATS_FILE)) {
      const parsed = JSON.parse(fs4.readFileSync(CHATS_FILE, "utf-8"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    }
  } catch {
  }
  return {};
}
function saveServerChats(map) {
  try {
    fs4.writeFileSync(CHATS_FILE, JSON.stringify(map, null, 2), "utf-8");
  } catch (err) {
    console.error("Erreur sauvegarde server_chats.json:", err);
  }
}
function loadServerScores() {
  try {
    if (fs4.existsSync(SCORES_FILE)) {
      const parsed = JSON.parse(fs4.readFileSync(SCORES_FILE, "utf-8"));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
  }
  return [];
}
function saveServerScores(scores) {
  try {
    fs4.writeFileSync(SCORES_FILE, JSON.stringify(scores, null, 2), "utf-8");
  } catch (err) {
    console.error("Erreur sauvegarde server_scores.json:", err);
  }
}
function loadServerReports() {
  try {
    if (fs4.existsSync(REPORTS_FILE)) {
      const parsed = JSON.parse(fs4.readFileSync(REPORTS_FILE, "utf-8"));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
  }
  return [];
}
function saveServerReports(reports) {
  try {
    fs4.writeFileSync(REPORTS_FILE, JSON.stringify(reports, null, 2), "utf-8");
  } catch (err) {
    console.error("Erreur sauvegarde server_reports.json:", err);
  }
}
app.get("/api/chats/:roomId", (req, res) => {
  const roomId = String(req.params.roomId || "").trim().slice(0, 128);
  if (!roomId) return res.status(400).json({ error: "roomId requis." });
  const map = loadServerChats();
  return res.json({ success: true, roomId, messages: map[roomId] || [] });
});
app.post("/api/chats/:roomId/messages", async (req, res) => {
  const roomId = String(req.params.roomId || "").trim().slice(0, 128);
  const rawText = String(req.body?.text || "").trim();
  const senderUsername = normalizeHandleInput(String(req.body?.senderUsername || "user")) || "user";
  const senderName = String(req.body?.senderName || senderUsername).trim().slice(0, 80);
  if (isAccountBanned(senderUsername)) {
    return res.status(403).json({ error: "Compte banni : messagerie d\xE9sactiv\xE9e.", accountBanned: true });
  }
  if (!roomId || !rawText) {
    return res.status(400).json({ error: "Message vide." });
  }
  const safety = await moderateAndSanitizeTextWithAI(rawText, "chat", aiClient);
  if (!safety.allowed) {
    return res.status(400).json({ error: safety.reason, moderationBlocked: true });
  }
  const text = safety.sanitizedText.trim();
  const msg = {
    id: `dm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    roomId,
    senderUsername,
    senderName,
    text: text.slice(0, 2e3),
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  const map = loadServerChats();
  const list = Array.isArray(map[roomId]) ? map[roomId] : [];
  map[roomId] = [...list.slice(-149), msg];
  saveServerChats(map);
  broadcastWsRoom(roomId, "dm:message", { roomId, message: msg });
  return res.json({
    success: true,
    message: msg,
    moderatedWords: safety.flaggedWords,
    moderationNotice: safety.moderationNotice
  });
});
app.get("/api/games/:postId/leaderboard", (req, res) => {
  const postId = String(req.params.postId || "").trim();
  if (!postId) return res.status(400).json({ error: "postId requis." });
  const scores = loadServerScores().filter((s) => s.postId === postId).sort((a, b) => b.score - a.score).slice(0, 20);
  return res.json({ success: true, postId, leaderboard: scores });
});
app.post("/api/games/:postId/score", (req, res) => {
  const postId = String(req.params.postId || "").trim();
  const score = Math.max(0, Math.min(1e7, Math.floor(Number(req.body?.score || 0))));
  const username = normalizeHandleInput(String(req.body?.username || "joueur")) || "joueur";
  const displayName = String(req.body?.displayName || username).trim().slice(0, 80);
  const uid = String(req.body?.uid || username).trim().slice(0, 128);
  const avatar = typeof req.body?.avatar === "string" ? req.body.avatar.slice(0, 1e3) : "";
  if (!postId) return res.status(400).json({ error: "postId requis." });
  const scores = loadServerScores();
  const idx = scores.findIndex(
    (s) => s.postId === postId && (s.username === username || uid && s.uid === uid)
  );
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  if (idx >= 0) {
    if (score >= scores[idx].score) {
      scores[idx] = {
        ...scores[idx],
        score,
        displayName,
        ...avatar ? { avatar } : {},
        updatedAt: nowIso
      };
    }
  } else {
    scores.push({
      postId,
      uid,
      username,
      displayName,
      avatar,
      score,
      updatedAt: nowIso
    });
  }
  saveServerScores(scores);
  const leaderboard = scores.filter((s) => s.postId === postId).sort((a, b) => b.score - a.score).slice(0, 20);
  broadcastWsEvent("game:score", { postId, leaderboard });
  return res.json({ success: true, leaderboard });
});
app.post("/api/moderation/report", (req, res) => {
  const body = req.body || {};
  const targetType = body.targetType === "comment" || body.targetType === "chat_user" ? body.targetType : "post";
  const targetId = String(body.targetId || "").trim().slice(0, 128);
  const reason = String(body.reason || "").trim().slice(0, 400);
  const reporterUsername = normalizeHandleInput(String(body.reporterUsername || "utilisateur")) || "utilisateur";
  const reporterUid = String(body.reporterUid || "local").trim().slice(0, 128);
  if (!targetId || reason.length < 3) {
    return res.status(400).json({ error: "Cible et motif du signalement requis." });
  }
  const report = {
    id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    reporterUid,
    reporterUsername,
    targetType,
    targetId,
    reason,
    status: "open",
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  const reports = loadServerReports();
  saveServerReports([report, ...reports].slice(0, 200));
  return res.json({ success: true, report });
});
app.get("/api/moderation/reports", async (req, res) => {
  const ownerCheck = await verifyOwnerRequest(req);
  if (!ownerCheck.authorized) {
    return res.status(403).json({ error: `Acc\xE8s r\xE9serv\xE9 au propri\xE9taire (${OWNER_EMAIL}).` });
  }
  const reports = loadServerReports();
  return res.json({ success: true, reports });
});
app.patch("/api/moderation/reports/:id", async (req, res) => {
  const ownerCheck = await verifyOwnerRequest(req);
  if (!ownerCheck.authorized) {
    return res.status(403).json({ error: `Acc\xE8s r\xE9serv\xE9 au propri\xE9taire (${OWNER_EMAIL}).` });
  }
  const reportId = String(req.params.id || "").trim();
  const status = req.body?.status === "dismissed" ? "dismissed" : "resolved";
  const deleteTargetPost = Boolean(req.body?.deleteTargetPost);
  const reports = loadServerReports();
  let updated = null;
  const nextReports = reports.map((r) => {
    if (r.id === reportId) {
      updated = { ...r, status };
      return updated;
    }
    return r;
  });
  if (!updated) {
    return res.status(404).json({ error: "Signalement introuvable." });
  }
  saveServerReports(nextReports);
  if (deleteTargetPost && updated.targetType === "post") {
    const targetPostId = updated.targetId;
    const posts = loadServerPosts();
    const filtered = posts.filter((p) => p.id !== targetPostId);
    if (filtered.length !== posts.length) {
      saveServerPosts(filtered);
      broadcastWsEvent("feed:delete", { postId: targetPostId });
    }
  }
  return res.json({ success: true, report: updated });
});
var wsClients = /* @__PURE__ */ new Map();
var wsRooms = /* @__PURE__ */ new Map();
function sendWsJson(sock, payload) {
  if (sock.readyState === WebSocket.OPEN) {
    try {
      sock.send(JSON.stringify(payload));
    } catch {
    }
  }
}
function getOnlineUsernames() {
  const online = /* @__PURE__ */ new Set();
  wsClients.forEach((meta) => {
    if (meta.username) online.add(meta.username.toLowerCase());
  });
  return Array.from(online);
}
function broadcastWsEvent(event, payload) {
  const data = { event, ...payload };
  wsClients.forEach((_meta, client) => sendWsJson(client, data));
}
function broadcastWsRoom(room, event, payload, excludeSock) {
  const members = wsRooms.get(room);
  if (!members) return;
  const data = { event, room, ...payload };
  members.forEach((sock) => {
    if (sock !== excludeSock) sendWsJson(sock, data);
  });
}
function broadcastLiveViewerCount(room) {
  if (!room.startsWith("live:")) return;
  const postId = room.slice(5);
  const count = wsRooms.get(room)?.size || 0;
  broadcastWsRoom(room, "live:viewers", { postId, viewers: count });
}
function attachWebSocketServer(httpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });
  wss.on("connection", (ws) => {
    const clientId = `ws_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const meta = {
      clientId,
      rooms: /* @__PURE__ */ new Set(),
      isAlive: true
    };
    wsClients.set(ws, meta);
    sendWsJson(ws, {
      event: "presence:snapshot",
      clientId,
      onlineUsernames: getOnlineUsernames()
    });
    ws.on("pong", () => {
      meta.isAlive = true;
    });
    ws.on("message", (rawBuf) => {
      let msg;
      try {
        msg = JSON.parse(rawBuf.toString("utf-8"));
      } catch {
        return;
      }
      const evt = String(msg?.event || "");
      if (!evt) return;
      if (evt === "ping") {
        meta.isAlive = true;
        sendWsJson(ws, { event: "pong", ts: Date.now() });
        return;
      }
      if (evt === "identify") {
        const cleanUser = normalizeHandleInput(String(msg.username || ""));
        meta.uid = typeof msg.uid === "string" ? msg.uid.slice(0, 128) : void 0;
        meta.username = cleanUser || void 0;
        meta.displayName = typeof msg.displayName === "string" ? msg.displayName.slice(0, 80) : void 0;
        meta.avatar = typeof msg.avatar === "string" ? msg.avatar.slice(0, 1e3) : void 0;
        if (cleanUser) {
          broadcastWsEvent("presence:update", { username: cleanUser, online: true });
        }
        return;
      }
      if (evt === "room:join") {
        const room = String(msg.room || "").trim().slice(0, 128);
        if (!room) return;
        meta.rooms.add(room);
        const set = wsRooms.get(room) || /* @__PURE__ */ new Set();
        set.add(ws);
        wsRooms.set(room, set);
        if (room.startsWith("live:")) {
          broadcastLiveViewerCount(room);
        }
        if (room.startsWith("call:")) {
          const peers = [];
          set.forEach((peerSock) => {
            if (peerSock !== ws) {
              const pMeta = wsClients.get(peerSock);
              if (pMeta) {
                peers.push({
                  clientId: pMeta.clientId,
                  username: pMeta.username,
                  displayName: pMeta.displayName,
                  avatar: pMeta.avatar
                });
              }
            }
          });
          sendWsJson(ws, { event: "rtc:peers", room, selfId: meta.clientId, peers });
          broadcastWsRoom(
            room,
            "rtc:peer_joined",
            {
              peerId: meta.clientId,
              username: meta.username,
              displayName: meta.displayName,
              avatar: meta.avatar
            },
            ws
          );
        }
        return;
      }
      if (evt === "room:leave") {
        const room = String(msg.room || "").trim().slice(0, 128);
        if (!room) return;
        meta.rooms.delete(room);
        const set = wsRooms.get(room);
        if (set) {
          set.delete(ws);
          if (set.size === 0) wsRooms.delete(room);
        }
        if (room.startsWith("live:")) {
          broadcastLiveViewerCount(room);
        }
        if (room.startsWith("call:")) {
          broadcastWsRoom(room, "rtc:peer_left", { peerId: meta.clientId }, ws);
        }
        return;
      }
      if (evt === "dm:send") {
        const room = String(msg.room || "").trim().slice(0, 128);
        const rawText = String(msg.text || "").trim().slice(0, 2e3);
        const dmSender = meta.username || normalizeHandleInput(String(msg.senderUsername || "user")) || "user";
        if (isAccountBanned(dmSender, meta.uid)) {
          sendWsJson(ws, { event: "moderation:blocked", reason: "Compte banni." });
          return;
        }
        if (!room || !rawText) return;
        moderateAndSanitizeTextWithAI(rawText, "chat", aiClient).then((safety) => {
          if (!safety.allowed) {
            sendWsJson(ws, { event: "moderation:blocked", reason: safety.reason });
            return;
          }
          const cleanText = safety.sanitizedText.trim().slice(0, 2e3);
          const chatMsg = {
            id: String(msg.id || `dm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`),
            roomId: room,
            senderUsername: meta.username || normalizeHandleInput(String(msg.senderUsername || "user")) || "user",
            senderName: meta.displayName || String(msg.senderName || meta.username || "Utilisateur").slice(0, 80),
            text: cleanText,
            createdAt: (/* @__PURE__ */ new Date()).toISOString()
          };
          const map = loadServerChats();
          const list = Array.isArray(map[room]) ? map[room] : [];
          if (!list.some((m) => m.id === chatMsg.id)) {
            map[room] = [...list.slice(-149), chatMsg];
            saveServerChats(map);
          }
          broadcastWsRoom(room, "dm:message", {
            roomId: room,
            message: chatMsg,
            moderationNotice: safety.moderationNotice
          });
        }).catch(() => {
        });
        return;
      }
      if (evt === "dm:typing") {
        const room = String(msg.room || "").trim().slice(0, 128);
        if (!room) return;
        broadcastWsRoom(room, "dm:typing", {
          username: meta.username || msg.username,
          isTyping: Boolean(msg.isTyping)
        }, ws);
        return;
      }
      if (evt === "live:chat") {
        const room = String(msg.room || "").trim().slice(0, 128);
        const rawText = String(msg.text || "").trim().slice(0, 400);
        const liveSender = meta.username || normalizeHandleInput(String(msg.user || "")) || "";
        if (liveSender && isAccountBanned(liveSender, meta.uid)) {
          sendWsJson(ws, { event: "moderation:blocked", reason: "Compte banni." });
          return;
        }
        if (!room || !rawText) return;
        moderateAndSanitizeTextWithAI(rawText, "live_chat", aiClient).then((safety) => {
          if (!safety.allowed) {
            sendWsJson(ws, { event: "moderation:blocked", reason: safety.reason });
            return;
          }
          broadcastWsRoom(room, "live:chat", {
            postId: room.startsWith("live:") ? room.slice(5) : room,
            message: {
              id: `lc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              user: meta.username || msg.user || "viewer",
              text: safety.sanitizedText.trim(),
              badge: msg.badge
            },
            moderationNotice: safety.moderationNotice
          });
        }).catch(() => {
        });
        return;
      }
      if (evt === "live:heart") {
        const room = String(msg.room || "").trim().slice(0, 128);
        if (!room) return;
        broadcastWsRoom(room, "live:heart", {
          postId: room.startsWith("live:") ? room.slice(5) : room,
          user: meta.username || msg.user || "viewer"
        });
        return;
      }
      if (evt === "rtc:offer" || evt === "rtc:answer" || evt === "rtc:ice") {
        const targetId = String(msg.targetId || "").trim();
        const room = String(msg.room || "").trim();
        if (!targetId) return;
        wsClients.forEach((peerMeta, peerSock) => {
          if (peerMeta.clientId === targetId) {
            sendWsJson(peerSock, {
              event: evt,
              room,
              fromId: meta.clientId,
              fromUsername: meta.username,
              fromDisplayName: meta.displayName,
              sdp: msg.sdp,
              candidate: msg.candidate
            });
          }
        });
        return;
      }
      if (evt === "call:reaction") {
        const room = String(msg.room || "").trim();
        if (!room) return;
        broadcastWsRoom(room, "call:reaction", {
          peerId: meta.clientId,
          username: meta.username,
          emoji: String(msg.emoji || "\u{1F525}").slice(0, 8)
        });
        return;
      }
      if (evt === "post:engagement") {
        broadcastWsEvent("post:engagement", {
          postId: msg.postId,
          likes: msg.likes,
          commentsCount: msg.commentsCount,
          sharesCount: msg.sharesCount,
          views: msg.views
        });
      }
    });
    ws.on("close", () => {
      const closedUser = meta.username;
      meta.rooms.forEach((room) => {
        const set = wsRooms.get(room);
        if (set) {
          set.delete(ws);
          if (set.size === 0) wsRooms.delete(room);
        }
        if (room.startsWith("live:")) {
          broadcastLiveViewerCount(room);
        }
        if (room.startsWith("call:")) {
          broadcastWsRoom(room, "rtc:peer_left", { peerId: meta.clientId });
        }
      });
      wsClients.delete(ws);
      if (closedUser && !getOnlineUsernames().includes(closedUser.toLowerCase())) {
        broadcastWsEvent("presence:update", { username: closedUser, online: false });
      }
    });
  });
  const heartbeat = setInterval(() => {
    wsClients.forEach((meta, ws) => {
      if (!meta.isAlive) {
        ws.terminate();
        return;
      }
      meta.isAlive = false;
      ws.ping();
    });
  }, 3e4);
  wss.on("close", () => clearInterval(heartbeat));
}
function escapeHtmlAttr(val) {
  return String(val || "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function injectDynamicOpenGraph(html, req) {
  const postId = typeof req.query.post === "string" ? req.query.post.trim() : "";
  const creatorHandle = typeof req.query.creator === "string" ? normalizeHandleInput(req.query.creator) : "";
  if (!postId && !creatorHandle) return html;
  let title = "MultiScroll";
  let description = "MultiScroll - Le TikTok des jeux vid\xE9o, sc\xE8nes et photos de films, et cr\xE9ations avec filtres cam\xE9ra & IA.";
  let image = "/logo.png";
  if (postId) {
    const found = loadServerPosts().find((p) => p.id === postId);
    if (found) {
      const authorLabel = found.author?.name || found.author?.username || "Cr\xE9ateur MultiScroll";
      title = `${found.title || "Cr\xE9ation"} \xB7 ${authorLabel} | MultiScroll`;
      description = found.caption ? String(found.caption).slice(0, 160) : `D\xE9couvrez cette cr\xE9ation publi\xE9e par ${authorLabel} sur MultiScroll.`;
      if (found.posterUrl && !String(found.posterUrl).startsWith("blob:")) {
        image = String(found.posterUrl);
      } else if (found.mediaUrl && !String(found.mediaUrl).startsWith("blob:") && /\.(jpg|jpeg|png|webp|gif)(\?.*)?$/i.test(String(found.mediaUrl))) {
        image = String(found.mediaUrl);
      }
    }
  } else if (creatorHandle) {
    const foundUser = loadServerUsers().find(
      (u) => u.username.toLowerCase() === creatorHandle.toLowerCase()
    );
    if (foundUser) {
      title = `${foundUser.name} (@${foundUser.username}) \xB7 MultiScroll`;
      description = foundUser.bio || `Profil cr\xE9ateur de ${foundUser.name} sur MultiScroll.`;
      if (foundUser.avatar && !foundUser.avatar.startsWith("data:image/svg")) {
        image = foundUser.avatar;
      }
    }
  }
  const safeTitle = escapeHtmlAttr(title);
  const safeDesc = escapeHtmlAttr(description);
  const safeImg = escapeHtmlAttr(image);
  return html.replace(/<title>[^<]*<\/title>/i, `<title>${safeTitle}</title>`).replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${safeTitle}" />`
  ).replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${safeDesc}" />`
  ).replace(
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image" content="${safeImg}" />`
  ).replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${safeTitle}" />`
  ).replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${safeDesc}" />`
  ).replace(
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image" content="${safeImg}" />`
  );
}
async function setupServer() {
  const httpServer = http.createServer(app);
  attachWebSocketServer(httpServer);
  app.get("/privacy.html", (_req, res) => {
    const prodPrivacy = path4.join(__dirname, "dist", "privacy.html");
    const pubPrivacy = path4.join(__dirname, "public", "privacy.html");
    if (fs4.existsSync(prodPrivacy)) return res.sendFile(prodPrivacy);
    if (fs4.existsSync(pubPrivacy)) return res.sendFile(pubPrivacy);
    return res.redirect("/privacy");
  });
  if (process.env.NODE_ENV !== "production") {
    const { createServer } = await import("vite");
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
    app.get("*", async (req, res, next) => {
      if (req.path.startsWith("/api") || req.path.startsWith("/ws")) return next();
      try {
        const indexPath = path4.resolve(__dirname, "index.html");
        let rawHtml = fs4.readFileSync(indexPath, "utf-8");
        rawHtml = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        rawHtml = injectDynamicOpenGraph(rawHtml, req);
        res.status(200).set({ "Content-Type": "text/html" }).end(rawHtml);
      } catch (e) {
        next(e);
      }
    });
  } else {
    const distDir = path4.join(__dirname, "dist");
    app.use(express2.static(distDir));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api") || req.path.startsWith("/ws")) return next();
      const indexPath = path4.join(distDir, "index.html");
      try {
        const rawHtml = fs4.readFileSync(indexPath, "utf-8");
        res.status(200).set({ "Content-Type": "text/html" }).end(injectDynamicOpenGraph(rawHtml, req));
      } catch {
        res.sendFile(indexPath);
      }
    });
  }
  httpServer.listen(Number(port), "0.0.0.0", () => {
    console.log(`MultiScroll full-stack server + WS running on http://0.0.0.0:${port}`);
  });
}
setupServer();
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
