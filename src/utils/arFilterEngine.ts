/**
 * Universal Procedural AR Face Filter Engine
 * Supports ANY facial filter prompt: crowns, animal ears, hats, sunglasses,
 * demon horns, angel halos, cyborg optics, cyberpunk HUDs, masks, makeup, particles, etc.
 */

import { CustomAIFilter, LensShaderMode } from '../types/ai';
import { canonicalizeTypoPrompt, fuzzyIncludesAny, synthesizeBizarreConcept } from './fuzzyPrompt';
import { mutateArFilterForUniqueness, pickDistinctAccentColor, synthesizeThemeThreeDNodes } from './creationUniqueness';

export interface FaceAnchor {
  x: number; // normalized 0..1 horizontal center of face
  y: number; // normalized 0..1 eye-level vertical center of face
  scale: number; // relative scale (~0.75..1.45)
}

export interface FilterPresetDefinition {
  keywords: RegExp;
  filterName: string;
  cssFilter: string;
  accentColor: string;
  overlayStyle: string;
  headAccessory?: string;
  eyeAccessory?: string;
  faceDeco?: string;
  particlesType?: string;
  description: string;
}

export const AR_FILTER_PRESETS: FilterPresetDefinition[] = [
  // 1. Couronne Royale
  {
    keywords: /\b(couronne|roi|reine|royal|royale|prince|princesse|gold)\b/i,
    filterName: 'Couronne Royale d’Or (Les 6 IA)',
    cssFilter: 'sepia(0.18) contrast(1.22) brightness(1.12) saturate(1.5)',
    accentColor: '#facc15',
    overlayStyle: 'royal_crown',
    headAccessory: 'crown_gold',
    eyeAccessory: 'none',
    faceDeco: 'blush_cute',
    particlesType: 'sparkles',
    description: 'Couronne royale d’or étincelante avec rubis, émeraudes et poussière d’étoiles scintillante.',
  },
  // 2. Couronne de Fleurs & Papillons
  {
    keywords: /\b(fleur|fleurs|floral|florale|flower|printemps|papillon|papillons|nature)\b/i,
    filterName: 'Couronne de Fleurs & Papillons (Les 6 IA)',
    cssFilter: 'contrast(1.15) brightness(1.1) saturate(1.45) hue-rotate(10deg)',
    accentColor: '#ec4899',
    overlayStyle: 'flower_crown',
    headAccessory: 'flower_crown',
    eyeAccessory: 'none',
    faceDeco: 'blush_cute',
    particlesType: 'butterflies',
    description: 'Guirlande printanière de roses fleuries et papillons virevoltants autour du visage.',
  },
  // 3. Chat Mignon (Cat Ears & Whiskers)
  {
    keywords: /\b(chat|chats|chaton|cat|kitty|neko|felin|félin)\b/i,
    filterName: 'Chat Mignon Neko (Les 6 IA)',
    cssFilter: 'contrast(1.12) brightness(1.08) saturate(1.22)',
    accentColor: '#f472b6',
    overlayStyle: 'cute_cat',
    headAccessory: 'cat_ears',
    eyeAccessory: 'none',
    faceDeco: 'whiskers_cat',
    particlesType: 'sparkles',
    description: 'Oreilles de chat soyeuses qui remuent, moustaches mignonnes sur les joues et nez rose.',
  },
  // 4. Chiot / Chien Mignon
  {
    keywords: /\b(chien|chiot|dog|puppy|toutou)\b/i,
    filterName: 'Chiot Mignon Fluffy (Les 6 IA)',
    cssFilter: 'contrast(1.14) brightness(1.06) saturate(1.25)',
    accentColor: '#f59e0b',
    overlayStyle: 'cute_dog',
    headAccessory: 'dog_ears',
    eyeAccessory: 'none',
    faceDeco: 'dog_nose',
    particlesType: 'sparkles',
    description: 'Grandes oreilles de chiot tombantes et animées avec museau et langue adorable.',
  },
  // 5. Cornes de Démon & Enfers
  {
    keywords: /\b(demon|démon|diable|corne|cornes|enfer|devil|hell|satan)\b/i,
    filterName: 'Cornes de Démon Infernale (Les 6 IA)',
    cssFilter: 'contrast(1.25) saturate(1.18) brightness(0.98)',
    accentColor: '#f97316',
    overlayStyle: 'demon_horns',
    headAccessory: 'horns_demon',
    eyeAccessory: 'vampire_eyes',
    faceDeco: 'none',
    particlesType: 'fire',
    description: 'Cornes d’obsidienne incandescentes avec yeux ardents et volutes de braises à 60 FPS.',
  },
  // 6. Auréole d'Ange & Ailes Célestes
  {
    keywords: /\b(ange|angel|aureole|auréole|divin|divine|ciel|saint|celeste|céleste)\b/i,
    filterName: 'Auréole d’Ange Céleste (Les 6 IA)',
    cssFilter: 'brightness(1.12) contrast(1.08) saturate(1.15)',
    accentColor: '#38bdf8',
    overlayStyle: 'angel_halo',
    headAccessory: 'halo_angel',
    eyeAccessory: 'none',
    faceDeco: 'blush_cute',
    particlesType: 'feathers',
    description: 'Auréole dorée flottant au-dessus de la tête avec aura divine et plumes blanches.',
  },
  // 7. Pirate des 7 Mers
  {
    keywords: /pirate|corsaire|cache|oeil|chapeau pirate|jack/i,
    filterName: 'Pirate des 7 Mers (Les 6 IA)',
    cssFilter: 'sepia(0.18) contrast(1.2) saturate(1.15) brightness(0.98)',
    accentColor: '#b45309',
    overlayStyle: 'pirate',
    headAccessory: 'pirate_hat',
    eyeAccessory: 'eyepatch_pirate',
    faceDeco: 'beard_hipster',
    particlesType: 'none',
    description: 'Tricorne de capitaine pirate orné d’un crâne doré, cache-œil en cuir et barbe.',
  },
  // 8. Lunettes de Soleil Aviateur & Rétro
  {
    keywords: /lunette|soleil|sunglasses|aviateur|rayban|cool|été/i,
    filterName: 'Lunettes Aviateur Or (Les 6 IA)',
    cssFilter: 'contrast(1.18) saturate(1.3) brightness(1.05)',
    accentColor: '#eab308',
    overlayStyle: 'aviator_shades',
    headAccessory: 'none',
    eyeAccessory: 'sunglasses_aviator',
    faceDeco: 'none',
    particlesType: 'sparkles',
    description: 'Lunettes de soleil aviateur dorées avec reflets réalistes de ciel et de coucher de soleil.',
  },
  // 9. Cyborg Bionique & Terminator
  {
    keywords: /cyborg|robot|terminator|bionique|meca|mecha|futur/i,
    filterName: 'Cyborg Bionique Mk-IV (Les 6 IA)',
    cssFilter: 'contrast(1.28) saturate(1.15) brightness(1.02)',
    accentColor: '#ef4444',
    overlayStyle: 'cyborg',
    headAccessory: 'none',
    eyeAccessory: 'cyborg_eye',
    faceDeco: 'scars',
    particlesType: 'lightning',
    description: 'Œil bionique rouge laser avec réticule HUD, circuits imprimés et armature en titane.',
  },
  // 10. Clown Cirque & Joker
  {
    keywords: /clown|joker|cirque|circus|nez rouge/i,
    filterName: 'Clown de Cirque Étoilé (Les 6 IA)',
    cssFilter: 'contrast(1.2) saturate(1.35) brightness(1.04)',
    accentColor: '#ef4444',
    overlayStyle: 'clown',
    headAccessory: 'clown_hat',
    eyeAccessory: 'clown_makeup',
    faceDeco: 'clown_nose',
    particlesType: 'sparkles',
    description: 'Véritable maquillage de clown de cirque : nez rouge brillant, étoiles aux yeux et chapeau.',
  },
  // 11. Masque Vénitien Mascarade
  {
    keywords: /masque|venise|vénitien|bal|mascarade|carnaval/i,
    filterName: 'Masque Vénitien Doré (Les 6 IA)',
    cssFilter: 'sepia(0.12) contrast(1.22) saturate(1.25) brightness(1.04)',
    accentColor: '#d97706',
    overlayStyle: 'masquerade',
    headAccessory: 'none',
    eyeAccessory: 'masquerade_mask',
    faceDeco: 'none',
    particlesType: 'sparkles',
    description: 'Masque vénitien en arabesques dorées baroques avec plumes d’apparat.',
  },
  // 12. Casque d'Astronaute
  {
    keywords: /astronaute|espace|nasa|cosmonaute|lune|orbite/i,
    filterName: 'Visière Astronaute Apollo (Les 6 IA)',
    cssFilter: 'contrast(1.2) saturate(1.2) brightness(1.06)',
    accentColor: '#38bdf8',
    overlayStyle: 'astronaut',
    headAccessory: 'astronaut_helmet',
    eyeAccessory: 'none',
    faceDeco: 'none',
    particlesType: 'sparkles',
    description: 'Casque d’astronaute haute fidélité avec visière panoramique dorée reflétant la Terre.',
  },
  // 13. Reine des Glaces & Flocons
  {
    keywords: /glace|neige|flocon|frost|ice|hiver|gel/i,
    filterName: 'Reine des Glaces & Givre (Les 6 IA)',
    cssFilter: 'contrast(1.16) brightness(1.08) saturate(1.15)',
    accentColor: '#38bdf8',
    overlayStyle: 'frost_queen',
    headAccessory: 'crown_frost',
    eyeAccessory: 'none',
    faceDeco: 'frost',
    particlesType: 'snow',
    description: 'Diadème de cristaux de glace, givre scintillant sur les pommettes et flocons de neige.',
  },
  // 14. Éclairs de Foudre & Yeux Électriques
  {
    keywords: /foudre|eclair|éclair|tonnerre|electric|thor|plasma/i,
    filterName: 'Tempête Électrique & Foudre (Les 6 IA)',
    cssFilter: 'contrast(1.25) brightness(1.08) saturate(1.25)',
    accentColor: '#06b6d4',
    overlayStyle: 'lightning',
    headAccessory: 'none',
    eyeAccessory: 'electric_eyes',
    faceDeco: 'none',
    particlesType: 'lightning',
    description: 'Arcs électriques traversant les tempes et yeux bleus irradiant d’énergie pure.',
  },
  // 15. Vampire Gothique
  {
    keywords: /vampire|sang|croc|dracula|gothique/i,
    filterName: 'Vampire Gothique (Les 6 IA)',
    cssFilter: 'contrast(1.25) saturate(0.95) brightness(0.98)',
    accentColor: '#e11d48',
    overlayStyle: 'vampire',
    headAccessory: 'none',
    eyeAccessory: 'vampire_eyes',
    faceDeco: 'fangs_vampire',
    particlesType: 'none',
    description: 'Étalonnage cinéma gothique, yeux ardents et crocs acérés sans altérer le fond.',
  },
  // 16. Super Saiyan Manga
  {
    keywords: /saiyan|dbz|shonen|aura|ki\b|super saiyan|manga|anime/i,
    filterName: 'Super Saiyan Gold (Les 6 IA)',
    cssFilter: 'contrast(1.28) brightness(1.08) saturate(1.35)',
    accentColor: '#f59e0b',
    overlayStyle: 'manga',
    headAccessory: 'none',
    eyeAccessory: 'electric_eyes',
    faceDeco: 'none',
    particlesType: 'lightning',
    description: 'Aura dorée étincelante avec arcs de Ki et éclairs crépitants.',
  },
  // 17. Lunettes Matrix Hacker
  {
    keywords: /matrix|hacker|cyber|code|neo|vert/i,
    filterName: 'Lunettes Matrix Hacker (Les 6 IA)',
    cssFilter: 'contrast(1.3) saturate(1.15) brightness(0.98)',
    accentColor: '#10b981',
    overlayStyle: 'matrix',
    headAccessory: 'none',
    eyeAccessory: 'matrix_glasses',
    faceDeco: 'none',
    particlesType: 'matrix_rain',
    description: 'Lunettes noires profilées et pluie de code vert digitalisé.',
  },
  // 18. Vision Thermique FLIR
  {
    keywords: /thermiq|flir|predator|infrarouge|chaleur/i,
    filterName: 'Vision Thermique FLIR (Les 6 IA)',
    cssFilter: 'invert(1) hue-rotate(185deg) saturate(2.6) contrast(1.3)',
    accentColor: '#f97316',
    overlayStyle: 'thermal',
    headAccessory: 'none',
    eyeAccessory: 'cyborg_eye',
    faceDeco: 'none',
    particlesType: 'none',
    description: 'Scanner infrarouge multispectral avec viseur de verrouillage corporel.',
  },
  // 19. VHS Camcorder 1984
  {
    keywords: /vhs|retro|vintage|cassette|1984|1990|camcorder/i,
    filterName: 'Caméscope VHS 1984 (Les 6 IA)',
    cssFilter: 'contrast(1.18) saturate(1.25) sepia(0.22)',
    accentColor: '#f43f5e',
    overlayStyle: 'vhs',
    headAccessory: 'none',
    eyeAccessory: 'none',
    faceDeco: 'none',
    particlesType: 'sparkles',
    description: 'Texture de bande magnétique avec timecode REC, tracking et grain rétro.',
  },
  // 20. Chef Étoilé / Cuisine
  {
    keywords: /chef|cuisin|toque|gastron|marmiton|pâtiss/i,
    filterName: 'Chef Étoilé & Toque AR (Les 6 IA)',
    cssFilter: 'contrast(1.14) brightness(1.06) saturate(1.22)',
    accentColor: '#f59e0b',
    overlayStyle: 'chef',
    headAccessory: 'chef_toque',
    eyeAccessory: 'none',
    faceDeco: 'beard_hipster',
    particlesType: 'sparkles',
    description: 'Toque blanche de grand chef étoilé, moustache élégante et étincelles gourmandes.',
  },
  // 21. Paillettes Disco & Étoiles
  {
    keywords: /paillette|glitter|disco|etoile|étoile|sparkle|brillant/i,
    filterName: 'Paillettes Disco Glamour (Les 6 IA)',
    cssFilter: 'contrast(1.15) brightness(1.1) saturate(1.28)',
    accentColor: '#ec4899',
    overlayStyle: 'glitter',
    headAccessory: 'crown_gold',
    eyeAccessory: 'none',
    faceDeco: 'blush_cute',
    particlesType: 'sparkles',
    description: 'Nuage de paillettes multicolores et étoiles scintillantes autour des yeux.',
  },
];

function extractAccentColorFromPrompt(rawInput: string): string | null {
  const lower = canonicalizeTypoPrompt(rawInput);
  if (/\borange\b|ambre|mandarine|tangerine/i.test(lower) || fuzzyIncludesAny(lower, ['orange', 'ambre'])) return '#f97316';
  if (/\b(rouge|crimson|rubis|red)\b/i.test(lower) || fuzzyIncludesAny(lower, ['rouge', 'rubis', 'crimson'])) return '#ef4444';
  if (/\b(bleu|cyan|azur|blue|glace|ice)\b/i.test(lower) || fuzzyIncludesAny(lower, ['bleu', 'cyan', 'azur', 'glace'])) return '#06b6d4';
  if (/\b(rose|pink|magenta|fuchsia)\b/i.test(lower) || fuzzyIncludesAny(lower, ['rose', 'magenta', 'fuchsia'])) return '#ec4899';
  if (/\b(vert|verte|emerald|émeraude|green|matrix)\b/i.test(lower) || fuzzyIncludesAny(lower, ['vert', 'emeraude', 'matrix'])) return '#10b981';
  if (/\b(violet|violette|purple|lilas|nébuleuse|nebula)\b/i.test(lower) || fuzzyIncludesAny(lower, ['violet', 'purple', 'nebuleuse'])) return '#a855f7';
  if (/\b(or|doré|dorée|gold|jaune|yellow)\b/i.test(lower) || fuzzyIncludesAny(lower, ['dorer', 'dore', 'gold', 'jaune'])) return '#facc15';
  if (/\b(blanc|blanche|argent|silver|white)\b/i.test(lower) || fuzzyIncludesAny(lower, ['blanc', 'argent', 'silver'])) return '#e2e8f0';
  return null;
}

/**
 * Universal Compositional Parser:
 * Understands ANY user prompt by combining color, head, eye, face deco, HUD & particle layers!
 * Understands spelling/phonetic typos automatically.
 */
export function parseFilterPrompt(
  rawPrompt: string,
  is3dBeta = false,
  options?: {
    seed?: number;
    isRemix?: boolean;
    avoidFilter?: Partial<CustomAIFilter> | null;
  }
): CustomAIFilter {
  const clean = rawPrompt.trim();
  const lower = canonicalizeTypoPrompt(clean);
  const explicitColor = extractAccentColorFromPrompt(lower);
  const wants3d = Boolean(is3dBeta || /\b(3d|hologram|holograph|spatial|volumetrique|volumétrique)\b/i.test(lower));
  const seed =
    typeof options?.seed === 'number' && Number.isFinite(options.seed) && options.seed > 0
      ? Math.abs(Math.floor(options.seed))
      : undefined;

  const inferPresetFromDraft = (d: CustomAIFilter): CustomAIFilter['threeDFilterPreset'] => {
    if (d.threeDFilterPreset) return d.threeDFilterPreset;
    const hay = `${clean} ${d.headAccessory || ''} ${d.eyeAccessory || ''}`.toLowerCase();
    if (/couronne|crown|roi|reine|royal|gold/.test(hay)) return 'royal_crown_3d';
    if (/ange|angel|halo|aile|wing/.test(hay)) return 'halo_wings_3d';
    if (/chat|cat|fox|renard|oreille|ear/.test(hay)) return 'holo_fox_ears_3d';
    if (/lunette|glass|sunglass|aviator|neon/.test(hay)) return 'neon_glasses_3d';
    if (/corne|demon|diable|horn|vampire|dragon/.test(hay)) return 'demon_horns_3d';
    if (/cristal|crystal|orbit|magi|galaxy/.test(hay)) return 'crystal_orbit_3d';
    return synthesizeBizarreConcept(clean, seed || clean.length).arThreeDPreset;
  };

  const finalizeParsedFilter = (draft: CustomAIFilter): CustomAIFilter => {
    const activeSeed = seed ?? Math.abs((Date.now() ^ Math.floor(Math.random() * 999983)) + clean.length * 131);
    const baseDraft = draft.is3dBeta
      ? { ...draft, threeDFilterPreset: inferPresetFromDraft(draft) }
      : draft;
    if (options?.isRemix || options?.avoidFilter) {
      return mutateArFilterForUniqueness(baseDraft, {
        seed: activeSeed,
        avoidFilter: options?.avoidFilter || baseDraft,
        isRemix: Boolean(options?.isRemix),
      });
    }
    const varied = mutateArFilterForUniqueness(baseDraft, {
      seed: activeSeed,
      isRemix: false,
    });
    if (explicitColor) {
      varied.accentColor = explicitColor;
      varied.threeDPrimaryColor = explicitColor;
      varied.threeDSecondaryColor = pickDistinctAccentColor(activeSeed + 5, explicitColor);
    }
    if (varied.is3dBeta && (!varied.threeDCustomNodes || varied.threeDCustomNodes.length === 0)) {
      varied.threeDCustomNodes = synthesizeThemeThreeDNodes(
        clean,
        activeSeed,
        varied.threeDPrimaryColor || varied.accentColor,
        varied.threeDSecondaryColor || '#38bdf8',
        varied.threeDMetallic ?? 0.78
      );
    }
    return varied;
  };

  const isCyberNeon =
    /cyber|futur|n[eé]on|neon|holo|synth|blade\s*runner|tron|scifi|sci-fi|vr\b|visor|vis[eè]re/i.test(lower) ||
    fuzzyIncludesAny(lower, ['cyberpunk', 'futuriste', 'neon', 'visiere', 'hologramme']);
  const asksGlasses =
    /lunette|vis[eè]re|glasses|shades|visor|optic/i.test(lower) ||
    fuzzyIncludesAny(lower, ['lunettes', 'visiere', 'glasses']);

  // Determine exact composed layers from the prompt
  let headAcc: string | undefined;
  let eyeAcc: string | undefined;
  let faceDeco: string | undefined;
  let particles: string | undefined;
  let overlayStyle = isCyberNeon ? 'cyber_neon' : 'generative_custom';
  let cssFilter = 'contrast(1.16) saturate(1.24) brightness(1.05)';
  let accentColor = explicitColor || '#f97316';

  // Head layers
  if (/\b(samourai|samouraï|katana|ninja|shogun)\b/i.test(lower)) {
    headAcc = 'samurai_crest';
  } else if (/\b(couronne|roi|reine|royal|royale|prince|princesse)\b/i.test(lower)) {
    headAcc = /\b(glace|givre|frost|neige|hiver)\b/i.test(lower) ? 'crown_frost' : 'crown_gold';
  } else if (/\b(fleur|fleurs|floral|flower|printemps)\b/i.test(lower)) {
    headAcc = 'flower_crown';
  } else if (/\b(chat|chaton|cat|neko|kitty)\b/i.test(lower)) {
    headAcc = 'cat_ears';
  } else if (/\b(chien|chiot|dog|puppy)\b/i.test(lower)) {
    headAcc = 'dog_ears';
  } else if (/\b(demon|démon|diable|corne|cornes|devil)\b/i.test(lower)) {
    headAcc = 'horns_demon';
  } else if (/\b(ange|angel|aureole|auréole|saint|divin|céleste)\b/i.test(lower)) {
    headAcc = 'halo_angel';
  } else if (/\b(pirate|corsaire|tricorne)\b/i.test(lower)) {
    headAcc = 'pirate_hat';
  } else if (/\b(astronaute|espace|cosmonaute|apollo|casque)\b/i.test(lower)) {
    headAcc = 'astronaut_helmet';
  } else if (/\b(clown|joker|cirque)\b/i.test(lower)) {
    headAcc = 'clown_hat';
  } else if (/\b(chef|toque|cuisin)\b/i.test(lower)) {
    headAcc = 'chef_toque';
  } else if (isCyberNeon) {
    headAcc = 'neon_halo';
  }

  // Eye layers
  if (asksGlasses && isCyberNeon) {
    eyeAcc = 'cyber_neon_glasses';
  } else if (/matrix|hacker|code\b/i.test(lower)) {
    eyeAcc = 'matrix_glasses';
  } else if (asksGlasses && /etoile|étoile|star|disco|pop/i.test(lower)) {
    eyeAcc = 'star_glasses';
  } else if (asksGlasses) {
    eyeAcc = isCyberNeon ? 'cyber_neon_glasses' : 'sunglasses_aviator';
  } else if (/cyborg|terminator|bionique|laser|scanner|robot/i.test(lower)) {
    eyeAcc = 'cyborg_eye';
  } else if (/foudre|eclair|éclair|tonnerre|electric|saiyan|manga/i.test(lower)) {
    eyeAcc = 'electric_eyes';
  } else if (/vampire|sang|dracula|gothique|demon|démon/i.test(lower)) {
    eyeAcc = 'vampire_eyes';
  } else if (/masque|venise|vénitien|mascarade/i.test(lower)) {
    eyeAcc = 'masquerade_mask';
  } else if (/pirate|cache-oeil/i.test(lower)) {
    eyeAcc = 'eyepatch_pirate';
  } else if (/clown|joker/i.test(lower)) {
    eyeAcc = 'clown_makeup';
  } else if (isCyberNeon) {
    eyeAcc = 'cyber_neon_glasses';
  }

  // Face decoration layers
  if (isCyberNeon || /cyborg|robot|futur|tech|hud/i.test(lower)) {
    faceDeco = 'cyber_hud';
  } else if (/\b(chat|cat|neko)\b/i.test(lower)) {
    faceDeco = 'whiskers_cat';
  } else if (/\b(chien|chiot|dog)\b/i.test(lower)) {
    faceDeco = 'dog_nose';
  } else if (/vampire|croc|dracula/i.test(lower)) {
    faceDeco = 'fangs_vampire';
  } else if (/clown|joker/i.test(lower)) {
    faceDeco = 'clown_nose';
  } else if (/glace|givre|frost|neige/i.test(lower)) {
    faceDeco = 'frost';
  } else if (/pirate|barbe|moustache|chef/i.test(lower)) {
    faceDeco = 'beard_hipster';
  } else if (/mignon|kawaii|cute|fleur|ange|amour/i.test(lower)) {
    faceDeco = 'blush_cute';
  }

  // Particle layers
  if (isCyberNeon) {
    particles = 'neon_sparks';
  } else if (/feu|flamme|magma|demon|démon|enfer|dragon/i.test(lower)) {
    particles = 'fire';
  } else if (/neige|glace|hiver|flocon|frost/i.test(lower)) {
    particles = 'snow';
  } else if (/foudre|eclair|éclair|tonnerre|saiyan|electric/i.test(lower)) {
    particles = 'lightning';
  } else if (/eau|mer|ocean|océan|bulle|plong/i.test(lower)) {
    particles = 'bubbles';
  } else if (/papillon|fleur|printemps/i.test(lower)) {
    particles = 'butterflies';
  } else if (/matrix|hacker|code/i.test(lower)) {
    particles = 'matrix_rain';
  } else if (/coeur|cœur|amour|love|kawaii/i.test(lower)) {
    particles = 'hearts';
  } else if (/ange|angel|plume/i.test(lower)) {
    particles = 'feathers';
  }

  const removeGlasses = /\b(sans|no|retire|enleve)\s+lunette/i.test(lower);
  const removeBeard = /\b(sans|no|retire|enleve)\s+(barbe|moustache)/i.test(lower);
  if (removeGlasses) eyeAcc = 'none';
  if (removeBeard) faceDeco = 'none';

  const explicitLayerCount = [headAcc, eyeAcc, faceDeco, particles].filter(
    (v) => Boolean(v) && v !== 'none'
  ).length;

  // Merge single-theme preset ONLY if user didn't compose multiple distinct traits
  if (!isCyberNeon && !asksGlasses && explicitLayerCount <= 1) {
    for (const preset of AR_FILTER_PRESETS) {
      if (preset.keywords.test(lower)) {
        return finalizeParsedFilter({
          filterName: explicitColor ? `${clean.charAt(0).toUpperCase() + clean.slice(1)} (Les 6 IA)` : preset.filterName,
          cssFilter: preset.cssFilter,
          accentColor: explicitColor || preset.accentColor,
          overlayStyle: preset.overlayStyle,
          description: preset.description,
          playerPrompt: clean,
          headAccessory: headAcc || preset.headAccessory,
          eyeAccessory: removeGlasses ? 'none' : eyeAcc || preset.eyeAccessory,
          faceDeco: removeBeard ? 'none' : faceDeco || preset.faceDeco,
          particlesType: particles || preset.particlesType,
          is3dBeta: wants3d,
        });
      }
    }
  }

  // Aesthetic CSS grading & optical lens shader detection
  let lensShader: LensShaderMode = 'normal';
  let beautyLevel = 0;
  if (/gros\s*yeux|fisheye|bulge|grotesque|drole|dr[ôo]le|big\s*eye|deform/i.test(lower)) {
    lensShader = 'bulge';
  } else if (/pinch|mini\s*visage|retrec|petit\s*visage/i.test(lower)) {
    lensShader = 'pinch';
  } else if (/miroir|mirror|sym[ée]tr|split/i.test(lower)) {
    lensShader = 'mirror_split';
  } else if (/kaleid|kal[ée]id|prisme|prism/i.test(lower)) {
    lensShader = 'kaleidoscope';
  } else if (/pixel|8-?bit|minecraft|mosa[ïi]q/i.test(lower)) {
    lensShader = 'pixelate';
  } else if (/thermiq|thermal|flir|predator|infrarouge|chaleur/i.test(lower) || fuzzyIncludesAny(lower, ['thermique', 'infrarouge', 'predator'])) {
    lensShader = 'thermal';
    cssFilter = 'contrast(1.18) saturate(1.25)';
    overlayStyle = 'thermal';
  } else if (/vhs|retro|rétro|vintage|1984|1990|cassette/i.test(lower) || fuzzyIncludesAny(lower, ['retro', 'vintage', 'cassette'])) {
    lensShader = 'vhs';
    cssFilter = 'contrast(1.18) saturate(1.26) sepia(0.22)';
    overlayStyle = 'vhs';
  } else if (/halftone|comic|bande\s*dessin|trame|pop\s*art/i.test(lower)) {
    lensShader = 'halftone';
  } else if (/glitch|chromatic|aberration|rgb|vaporwave/i.test(lower)) {
    lensShader = 'chromatic';
  } else if (/beaut[ée]|beauty|lisse|smooth|glow|glamour|peau/i.test(lower)) {
    lensShader = 'beauty';
    beautyLevel = 0.72;
  }

  const bizarreSpec = synthesizeBizarreConcept(clean, seed || 0);
  if (!headAcc && !eyeAcc && !faceDeco) {
    headAcc = bizarreSpec.arHeadAccessory;
    eyeAcc = removeGlasses ? 'none' : bizarreSpec.arEyeAccessory;
    faceDeco = removeBeard ? 'none' : bizarreSpec.arFaceDeco;
    particles = particles || bizarreSpec.arParticles;
  }

  if (lensShader === 'normal' && isCyberNeon) {
    cssFilter = 'contrast(1.24) saturate(1.38) brightness(1.04)';
    overlayStyle = 'cyber_neon';
  } else if (lensShader === 'normal' && (/35mm|kodak|cinema|cinéma/i.test(lower) || fuzzyIncludesAny(lower, ['cinema', 'kodak']))) {
    cssFilter = 'sepia(0.14) contrast(1.2) saturate(1.2) brightness(1.04)';
    accentColor = explicitColor || '#f59e0b';
  } else if (!explicitColor) {
    accentColor = bizarreSpec.accentHex || '#f97316';
  }

  const titleCase = clean.charAt(0).toUpperCase() + clean.slice(1);
  return finalizeParsedFilter({
    filterName: `${titleCase} (Les 6 IA)`,
    cssFilter,
    accentColor,
    overlayStyle,
    lensShader,
    beautyLevel,
    description: `Filtre AR sur-mesure créé par les 6 IA : "${clean}".`,
    playerPrompt: clean,
    headAccessory: headAcc || bizarreSpec.arHeadAccessory || 'neon_halo',
    eyeAccessory: removeGlasses ? 'none' : eyeAcc || 'none',
    faceDeco: removeBeard ? 'none' : faceDeco || bizarreSpec.arFaceDeco || 'blush_cute',
    particlesType: particles || bizarreSpec.arParticles || 'sparkles',
    is3dBeta: wants3d,
    threeDFilterPreset: wants3d ? bizarreSpec.arThreeDPreset : undefined,
  });
}

/**
 * Returns suitable CSS filter based on filter name or configuration
 */
export function getFilterCss(filterNameOrConfig?: string | CustomAIFilter): string | undefined {
  if (!filterNameOrConfig) return undefined;
  if (typeof filterNameOrConfig === 'object' && filterNameOrConfig.cssFilter) {
    return filterNameOrConfig.cssFilter;
  }

  const name = String(filterNameOrConfig).toLowerCase();
  for (const preset of AR_FILTER_PRESETS) {
    if (preset.keywords.test(name)) {
      return preset.cssFilter;
    }
  }

  return 'contrast(1.25) saturate(1.4) brightness(1.05)';
}

let _cachedFaceDetector: any | null | undefined;
function getBrowserFaceDetector(): any | null {
  if (_cachedFaceDetector !== undefined) return _cachedFaceDetector;
  try {
    const FD = (window as any).FaceDetector;
    if (typeof FD === 'function') {
      _cachedFaceDetector = new FD({ fastMode: true, maxDetectedFaces: 1 });
      return _cachedFaceDetector;
    }
  } catch {
    // Browser doesn't support native FaceDetector
  }
  _cachedFaceDetector = null;
  return null;
}

/**
 * Lightweight optional FaceDetector tracking returning normalized face center & scale.
 * Fails gracefully to null on browsers without Shape Detection API.
 */
export async function detectFaceAnchor(
  videoEl: HTMLVideoElement | null,
  mirrorX = true
): Promise<FaceAnchor | null> {
  if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth || !videoEl.videoHeight) {
    return null;
  }
  const detector = getBrowserFaceDetector();
  if (!detector) return null;
  try {
    const faces = await detector.detect(videoEl);
    if (!Array.isArray(faces) || faces.length === 0) return null;
    const box = faces[0].boundingBox;
    if (!box || !box.width) return null;
    const vw = videoEl.videoWidth;
    const vh = videoEl.videoHeight;
    let nx = (box.x + box.width * 0.5) / vw;
    if (mirrorX) nx = 1 - nx;
    const ny = (box.y + box.height * 0.42) / vh;
    const relScale = Math.max(0.68, Math.min(1.5, (box.width / vw) / 0.44));
    return {
      x: Math.max(0.18, Math.min(0.82, nx)),
      y: Math.max(0.22, Math.min(0.72, ny)),
      scale: relScale,
    };
  } catch {
    return null;
  }
}

let _lensWorkCanvas: HTMLCanvasElement | null = null;
let _lensSmallCanvas: HTMLCanvasElement | null = null;

function ensureCanvas(ref: 'work' | 'small', w: number, h: number): HTMLCanvasElement {
  const existing = ref === 'work' ? _lensWorkCanvas : _lensSmallCanvas;
  const c = existing || document.createElement('canvas');
  if (c.width !== w) c.width = w;
  if (c.height !== h) c.height = h;
  if (ref === 'work') _lensWorkCanvas = c;
  else _lensSmallCanvas = c;
  return c;
}

/**
 * Real-time optical camera lens shaders (radial face bulge/pinch, mirror split,
 * kaleidoscope prism, pixelate, chromatic RGB split, FLIR thermal, VHS tape, comic halftone, skin beauty).
 */
export function applyOpticalLensShader(
  src: CanvasImageSource,
  outCtx: CanvasRenderingContext2D,
  w: number,
  h: number,
  filter: Partial<CustomAIFilter>,
  faceAnchor?: FaceAnchor,
  mirrorX = true,
  frame = 0
): void {
  const mode: LensShaderMode = filter.lensShader || 'normal';
  const anchor = faceAnchor || { x: 0.5, y: 0.44, scale: 1 };

  const drawSrc = (targetCtx: CanvasRenderingContext2D, tw: number, th: number, applyCss = true) => {
    targetCtx.save();
    if (applyCss && filter.cssFilter) targetCtx.filter = filter.cssFilter;
    if (mirrorX) {
      targetCtx.translate(tw, 0);
      targetCtx.scale(-1, 1);
    }
    targetCtx.drawImage(src, 0, 0, tw, th);
    targetCtx.restore();
  };

  if (mode === 'normal') {
    drawSrc(outCtx, w, h, true);
    return;
  }

  if (mode === 'beauty') {
    const lvl = Math.max(0.2, Math.min(1, filter.beautyLevel ?? 0.72));
    drawSrc(outCtx, w, h, true);
    const work = ensureCanvas('work', w, h);
    const wctx = work.getContext('2d');
    if (wctx) {
      wctx.clearRect(0, 0, w, h);
      wctx.save();
      wctx.filter = `blur(${Math.round(4 + lvl * 5)}px) brightness(${1.05 + lvl * 0.08})`;
      if (mirrorX) {
        wctx.translate(w, 0);
        wctx.scale(-1, 1);
      }
      wctx.drawImage(src, 0, 0, w, h);
      wctx.restore();
      outCtx.save();
      outCtx.globalCompositeOperation = 'screen';
      outCtx.globalAlpha = 0.28 + lvl * 0.24;
      outCtx.drawImage(work, 0, 0, w, h);
      outCtx.restore();
    }
    return;
  }

  if (mode === 'mirror_split') {
    const work = ensureCanvas('work', w, h);
    const wctx = work.getContext('2d');
    if (!wctx) {
      drawSrc(outCtx, w, h, true);
      return;
    }
    wctx.clearRect(0, 0, w, h);
    drawSrc(wctx, w, h, true);
    const half = Math.floor(w / 2);
    outCtx.clearRect(0, 0, w, h);
    outCtx.drawImage(work, 0, 0, half, h, 0, 0, half, h);
    outCtx.save();
    outCtx.translate(w, 0);
    outCtx.scale(-1, 1);
    outCtx.drawImage(work, 0, 0, half, h, 0, 0, half + (w % 2), h);
    outCtx.restore();
    return;
  }

  if (mode === 'pixelate') {
    const pw = Math.max(24, Math.floor(w / 10));
    const ph = Math.max(32, Math.floor(h / 10));
    const small = ensureCanvas('small', pw, ph);
    const sctx = small.getContext('2d');
    if (!sctx) {
      drawSrc(outCtx, w, h, true);
      return;
    }
    sctx.clearRect(0, 0, pw, ph);
    drawSrc(sctx, pw, ph, true);
    outCtx.save();
    outCtx.imageSmoothingEnabled = false;
    outCtx.clearRect(0, 0, w, h);
    outCtx.drawImage(small, 0, 0, pw, ph, 0, 0, w, h);
    outCtx.restore();
    return;
  }

  if (mode === 'chromatic') {
    const work = ensureCanvas('work', w, h);
    const wctx = work.getContext('2d');
    if (!wctx) {
      drawSrc(outCtx, w, h, true);
      return;
    }
    wctx.clearRect(0, 0, w, h);
    drawSrc(wctx, w, h, true);
    const shift = 5 + Math.round(Math.sin(frame * 0.25) * 3);
    outCtx.save();
    outCtx.clearRect(0, 0, w, h);
    outCtx.drawImage(work, 0, 0, w, h);
    outCtx.globalCompositeOperation = 'lighter';
    outCtx.globalAlpha = 0.42;
    outCtx.drawImage(work, -shift, 0, w, h);
    outCtx.drawImage(work, shift, 0, w, h);
    outCtx.restore();
    return;
  }

  if (mode === 'vhs') {
    const work = ensureCanvas('work', w, h);
    const wctx = work.getContext('2d');
    if (!wctx) {
      drawSrc(outCtx, w, h, true);
      return;
    }
    wctx.clearRect(0, 0, w, h);
    drawSrc(wctx, w, h, true);
    outCtx.clearRect(0, 0, w, h);
    outCtx.drawImage(work, 0, 0, w, h);
    // Horizontal tracking jitter band
    const bandY = ((frame * 5) % h);
    outCtx.drawImage(work, 0, bandY, w, 14, Math.sin(frame * 0.6) * 7, bandY, w, 14);
    outCtx.fillStyle = 'rgba(0,0,0,0.16)';
    for (let y = 0; y < h; y += 4) {
      outCtx.fillRect(0, y, w, 1);
    }
    return;
  }

  if (mode === 'kaleidoscope') {
    const work = ensureCanvas('work', w, h);
    const wctx = work.getContext('2d');
    if (!wctx) {
      drawSrc(outCtx, w, h, true);
      return;
    }
    wctx.clearRect(0, 0, w, h);
    drawSrc(wctx, w, h, true);
    outCtx.clearRect(0, 0, w, h);
    const cx = w * 0.5;
    const cy = h * 0.5;
    const wedges = 6;
    const angleStep = (Math.PI * 2) / wedges;
    const rad = Math.hypot(w, h);
    for (let i = 0; i < wedges; i++) {
      outCtx.save();
      outCtx.translate(cx, cy);
      outCtx.rotate(i * angleStep + frame * 0.008);
      if (i % 2 === 1) outCtx.scale(1, -1);
      outCtx.beginPath();
      outCtx.moveTo(0, 0);
      outCtx.arc(0, 0, rad, -angleStep / 2, angleStep / 2);
      outCtx.closePath();
      outCtx.clip();
      outCtx.drawImage(work, -cx, -cy, w, h);
      outCtx.restore();
    }
    return;
  }

  // Pixel-shader effects (bulge, pinch, thermal, halftone) run on scaled 180x240 buffer for crisp 60fps
  const sw = Math.min(200, Math.max(120, Math.round(w * 0.52)));
  const sh = Math.min(266, Math.max(160, Math.round(h * 0.52)));
  const small = ensureCanvas('small', sw, sh);
  const sctx = small.getContext('2d', { willReadFrequently: true });
  if (!sctx) {
    drawSrc(outCtx, w, h, true);
    return;
  }
  sctx.clearRect(0, 0, sw, sh);
  drawSrc(sctx, sw, sh, true);
  const srcImg = sctx.getImageData(0, 0, sw, sh);
  const dstImg = sctx.createImageData(sw, sh);
  const sp = srcImg.data;
  const dp = dstImg.data;

  if (mode === 'bulge' || mode === 'pinch') {
    const cx = anchor.x * sw;
    const cy = anchor.y * sh;
    const radius = Math.min(sw, sh) * 0.38 * Math.max(0.8, anchor.scale);
    const r2Max = radius * radius;
    const power = mode === 'bulge' ? 1.85 : 0.48;
    for (let y = 0; y < sh; y++) {
      const dy = y - cy;
      for (let x = 0; x < sw; x++) {
        const dx = x - cx;
        const d2 = dx * dx + dy * dy;
        let sx = x;
        let sy = y;
        if (d2 < r2Max && d2 > 0.001) {
          const d = Math.sqrt(d2);
          const norm = d / radius;
          const factor = Math.pow(norm, power) / norm;
          sx = Math.max(0, Math.min(sw - 1, Math.round(cx + dx * factor)));
          sy = Math.max(0, Math.min(sh - 1, Math.round(cy + dy * factor)));
        }
        const di = (y * sw + x) * 4;
        const si = (sy * sw + sx) * 4;
        dp[di] = sp[si];
        dp[di + 1] = sp[si + 1];
        dp[di + 2] = sp[si + 2];
        dp[di + 3] = sp[si + 3];
      }
    }
  } else if (mode === 'thermal') {
    for (let i = 0; i < sp.length; i += 4) {
      const lum = (0.299 * sp[i] + 0.587 * sp[i + 1] + 0.114 * sp[i + 2]) / 255;
      let r = 0, g = 0, b = 0;
      if (lum < 0.25) {
        r = lum * 4 * 80;
        g = 10;
        b = 110 + lum * 4 * 130;
      } else if (lum < 0.55) {
        const t = (lum - 0.25) / 0.3;
        r = 80 + t * 170;
        g = 10 + t * 40;
        b = 240 - t * 180;
      } else if (lum < 0.82) {
        const t = (lum - 0.55) / 0.27;
        r = 250;
        g = 50 + t * 185;
        b = 60 - t * 50;
      } else {
        const t = (lum - 0.82) / 0.18;
        r = 255;
        g = 235 + t * 20;
        b = 10 + t * 235;
      }
      dp[i] = r;
      dp[i + 1] = g;
      dp[i + 2] = b;
      dp[i + 3] = sp[i + 3];
    }
  } else {
    // halftone comic ink shading
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const i = (y * sw + x) * 4;
        const lum = (0.299 * sp[i] + 0.587 * sp[i + 1] + 0.114 * sp[i + 2]) / 255;
        const gx = (x % 4) - 1.5;
        const gy = (y % 4) - 1.5;
        const dist = Math.hypot(gx, gy) / 2.2;
        const dotMask = lum > dist ? 1.18 : 0.35;
        dp[i] = Math.min(255, sp[i] * dotMask);
        dp[i + 1] = Math.min(255, sp[i + 1] * dotMask);
        dp[i + 2] = Math.min(255, sp[i + 2] * dotMask);
        dp[i + 3] = sp[i + 3];
      }
    }
  }

  sctx.putImageData(dstImg, 0, 0);
  outCtx.save();
  outCtx.imageSmoothingEnabled = true;
  outCtx.clearRect(0, 0, w, h);
  outCtx.drawImage(small, 0, 0, sw, sh, 0, 0, w, h);
  outCtx.restore();
}

/**
 * Draws High-Fidelity 60FPS Procedural AR Face Filter assets
 * Uses dynamic facial reference anchors (supports native FaceDetector when available)
 */
export function renderARFilterCanvas(
  ctx: CanvasRenderingContext2D,
  realWidth: number,
  realHeight: number,
  filter: CustomAIFilter,
  frame: number,
  faceAnchor?: FaceAnchor
): void {
  ctx.save();

  // Virtual 360x480 stage scaled cleanly to fit ANY canvas dimensions (preview, responsive webcam, 720x1280 capture)
  const virtualW = 360;
  const virtualH = 480;
  const scale = Math.min(realWidth / virtualW, realHeight / virtualH);
  const offsetX = (realWidth - virtualW * scale) / 2;
  const offsetY = (realHeight - virtualH * scale) / 2;
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  const width = virtualW;
  const height = virtualH;
  const anchor = faceAnchor || { x: 0.5, y: 0.44, scale: 1 };
  const cx = width * anchor.x;
  const cy = height * anchor.y;
  const faceScale = Math.max(0.68, Math.min(1.5, anchor.scale || 1));

  const headAcc = filter.headAccessory || (
    filter.overlayStyle === 'royal_crown' ? 'crown_gold' :
    filter.overlayStyle === 'frost_queen' ? 'crown_frost' :
    filter.overlayStyle === 'flower_crown' ? 'flower_crown' :
    filter.overlayStyle === 'cute_cat' ? 'cat_ears' :
    filter.overlayStyle === 'cute_dog' ? 'dog_ears' :
    filter.overlayStyle === 'demon_horns' ? 'horns_demon' :
    filter.overlayStyle === 'angel_halo' ? 'halo_angel' :
    filter.overlayStyle === 'pirate' ? 'pirate_hat' :
    filter.overlayStyle === 'astronaut' ? 'astronaut_helmet' :
    filter.overlayStyle === 'clown' ? 'clown_hat' :
    filter.overlayStyle === 'chef' ? 'chef_toque' : 'none'
  );

  const eyeAcc = filter.eyeAccessory || (
    filter.overlayStyle === 'vampire' ? 'vampire_eyes' :
    filter.overlayStyle === 'lightning' || filter.overlayStyle === 'manga' ? 'electric_eyes' :
    filter.overlayStyle === 'matrix' ? 'matrix_glasses' :
    filter.overlayStyle === 'aviator_shades' ? 'sunglasses_aviator' :
    filter.overlayStyle === 'cyborg' ? 'cyborg_eye' :
    filter.overlayStyle === 'clown' ? 'clown_makeup' :
    filter.overlayStyle === 'masquerade' ? 'masquerade_mask' : 'none'
  );

  const faceDeco = filter.faceDeco || (
    filter.overlayStyle === 'vampire' ? 'fangs_vampire' :
    filter.overlayStyle === 'cute_cat' ? 'whiskers_cat' :
    filter.overlayStyle === 'cute_dog' ? 'dog_nose' :
    filter.overlayStyle === 'frost_queen' ? 'frost' :
    filter.overlayStyle === 'clown' ? 'clown_nose' : 'none'
  );

  const particles = filter.particlesType || (
    filter.overlayStyle === 'royal_crown' || filter.overlayStyle === 'glitter' ? 'sparkles' :
    filter.overlayStyle === 'flower_crown' ? 'butterflies' :
    filter.overlayStyle === 'angel_halo' ? 'feathers' :
    filter.overlayStyle === 'demon_horns' ? 'fire' :
    filter.overlayStyle === 'frost_queen' ? 'snow' :
    filter.overlayStyle === 'manga' || filter.overlayStyle === 'lightning' ? 'lightning' :
    filter.overlayStyle === 'matrix' ? 'matrix_rain' : 'sparkles'
  );

  const accentHex = filter.accentColor || '#f97316';

  // Subtle ambient AR glow frame & Cyber HUD corners using accentColor
  ctx.save();
  const grad = ctx.createRadialGradient(cx, cy, 85, cx, cy, 240);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, `${accentHex}33`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  if (filter.overlayStyle === 'cyber_neon' || eyeAcc === 'cyber_neon_glasses' || faceDeco === 'cyber_hud') {
    ctx.save();
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 12;
    const pad = 14;
    const len = 24;
    // 4 futuristic HUD corner brackets
    ctx.beginPath();
    ctx.moveTo(pad, pad + len); ctx.lineTo(pad, pad); ctx.lineTo(pad + len, pad);
    ctx.moveTo(width - pad - len, pad); ctx.lineTo(width - pad, pad); ctx.lineTo(width - pad, pad + len);
    ctx.moveTo(pad, height - pad - len); ctx.lineTo(pad, height - pad); ctx.lineTo(pad + len, height - pad);
    ctx.moveTo(width - pad - len, height - pad); ctx.lineTo(width - pad, height - pad); ctx.lineTo(width - pad, height - pad - len);
    ctx.stroke();

    // Animated thin neon scanline
    const scanY = (frame * 2.2) % height;
    ctx.strokeStyle = `${accentHex}66`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(16, scanY);
    ctx.lineTo(width - 16, scanY);
    ctx.stroke();
    ctx.restore();
  } else if (filter.overlayStyle === 'generative_custom') {
    const arConcept = synthesizeBizarreConcept(filter.playerPrompt || filter.filterName || '', (filter.filterName || '').length);
    ctx.save();
    ctx.strokeStyle = arConcept.secondaryHex || accentHex;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.72;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(cx, cy - 12 * faceScale, 128 * faceScale, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.setLineDash([]);
    const badges = [arConcept.heroEmoji, arConcept.bonusEmoji, arConcept.weaponEmoji];
    badges.forEach((emo, bIdx) => {
      const ang = frame * 0.025 + (bIdx * Math.PI * 2) / 3;
      const bx = cx + Math.cos(ang) * (108 * faceScale);
      const by = cy - 24 * faceScale + Math.sin(ang * 1.3) * (54 * faceScale);
      ctx.globalAlpha = 0.92;
      ctx.font = `${Math.round(20 * faceScale)}px system-ui`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(emo, bx, by);
    });
    ctx.restore();
  }

  // 3D (Beta) Orbital Holographic Rings & Floating Projected 3D Prism Vertices
  if (filter.is3dBeta) {
    ctx.save();
    const rot = frame * 0.035;
    ctx.strokeStyle = accentHex;
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 14;
    for (let ring = 0; ring < 2; ring++) {
      const tilt = ring === 0 ? 0.36 : -0.42;
      const rx = 128 - ring * 18;
      const ry = 36 + Math.sin(rot + ring) * 10;
      ctx.lineWidth = 1.8;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.ellipse(cx, cy - 10, rx, Math.max(14, ry), tilt + Math.sin(rot * 0.6) * 0.14, 0, Math.PI * 2);
      ctx.stroke();
    }
    // 4 Orbiting 3D Wireframe Diamonds around head/cheeks
    const verts: Array<[number, number]> = [];
    for (let k = 0; k < 4; k++) {
      const a = rot + (k * Math.PI) / 2;
      const zDepth = Math.sin(a);
      const px3d = cx + Math.cos(a) * (112 + zDepth * 14);
      const py3d = cy - 14 + Math.sin(a * 2) * 38;
      verts.push([px3d, py3d]);
      const sz = 5 + (zDepth + 1) * 3.5;
      ctx.globalAlpha = 0.55 + (zDepth + 1) * 0.22;
      ctx.fillStyle = k % 2 === 0 ? accentHex : '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(px3d, py3d - sz);
      ctx.lineTo(px3d + sz * 0.85, py3d);
      ctx.lineTo(px3d, py3d + sz);
      ctx.lineTo(px3d - sz * 0.85, py3d);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1;
    ctx.beginPath();
    verts.forEach(([vx, vy], idx) => (idx === 0 ? ctx.moveTo(vx, vy) : ctx.lineTo(vx, vy)));
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  // ==========================================
  // 1. PARTICLES & AMBIENT SHADERS
  // ==========================================
  if (particles === 'neon_sparks') {
    ctx.save();
    for (let i = 0; i < 18; i++) {
      const t = frame * 0.035 + i * 0.85;
      const sx = cx + Math.cos(t * 1.1) * (88 + (i % 4) * 18);
      const sy = cy + Math.sin(t * 0.9) * (108 + (i % 3) * 18);
      const sz = 2.5 + Math.sin(frame * 0.25 + i) * 1.5;
      ctx.fillStyle = i % 3 === 0 ? '#ffffff' : accentHex;
      ctx.shadowColor = accentHex;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(1.2, sz), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (particles === 'sparkles') {
    ctx.save();
    for (let i = 0; i < 14; i++) {
      const angle = (frame * 0.03 + (i * Math.PI * 2) / 14);
      const dist = 90 + Math.sin(frame * 0.08 + i) * 35;
      const sx = cx + Math.cos(angle) * dist;
      const sy = cy + Math.sin(angle) * (dist * 0.9);
      const starSize = 3 + Math.sin(frame * 0.2 + i * 2) * 2;

      ctx.fillStyle = i % 2 === 0 ? accentHex : '#facc15';
      ctx.shadowColor = accentHex;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(1, starSize), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (particles === 'snow') {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (let i = 0; i < 22; i++) {
      const sx = (i * 37 + Math.sin(frame * 0.02 + i) * 15) % width;
      const sy = (frame * 2 + i * 29) % height;
      ctx.beginPath();
      ctx.arc(sx, sy, 2 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (particles === 'fire') {
    ctx.save();
    for (let i = 0; i < 16; i++) {
      const fx = cx + (Math.sin(frame * 0.1 + i) * 90);
      const fy = cy - 80 - ((frame * 3 + i * 18) % 120);
      const alpha = 1 - ((frame * 3 + i * 18) % 120) / 120;
      ctx.fillStyle = `rgba(239, 68, 68, ${alpha})`;
      ctx.shadowColor = '#f97316';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(fx, fy, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (particles === 'butterflies') {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const bx = cx + Math.sin(frame * 0.04 + i * 2) * 120;
      const by = cy - 100 + Math.cos(frame * 0.03 + i * 2) * 45;
      const wingFlap = Math.sin(frame * 0.35 + i) * 6;
      ctx.fillStyle = i === 0 ? '#ec4899' : i === 1 ? '#38bdf8' : '#facc15';
      ctx.beginPath();
      ctx.ellipse(bx - 5, by, 7, Math.abs(wingFlap), 0.3, 0, Math.PI * 2);
      ctx.ellipse(bx + 5, by, 7, Math.abs(wingFlap), -0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (particles === 'matrix_rain') {
    ctx.save();
    ctx.fillStyle = '#10b981';
    ctx.font = '10px monospace';
    for (let i = 0; i < 8; i++) {
      const colX = cx - 140 + i * 40;
      const colY = (frame * 4 + i * 35) % height;
      ctx.fillText(String.fromCharCode(0x30a0 + (i * 7 + (frame % 50))), colX, colY);
    }
    ctx.restore();
  } else if (particles === 'lightning') {
    ctx.save();
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 16;
    for (let i = 0; i < 3; i++) {
      const lx = cx - 70 + Math.random() * 140;
      const ly = cy - 60 + Math.random() * 120;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + (Math.random() - 0.5) * 30, ly + 25);
      ctx.lineTo(lx + (Math.random() - 0.5) * 40, ly + 50);
      ctx.stroke();
    }
    ctx.restore();
  } else if (particles === 'bubbles') {
    ctx.save();
    for (let i = 0; i < 16; i++) {
      const bx = (i * 43 + Math.sin(frame * 0.03 + i) * 20) % width;
      const by = height - ((frame * 1.8 + i * 33) % height);
      const r = 4 + (i % 4) * 3;
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.8)';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  } else if (particles === 'feathers') {
    ctx.save();
    for (let i = 0; i < 10; i++) {
      const fx = (i * 48 + Math.sin(frame * 0.03 + i * 1.3) * 28) % width;
      const fy = (frame * 1.4 + i * 52) % height;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(Math.sin(frame * 0.05 + i) * 0.5);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  } else if (particles === 'hearts') {
    ctx.save();
    for (let i = 0; i < 10; i++) {
      const hx = cx + Math.sin(frame * 0.04 + i * 1.5) * 115;
      const hy = height - ((frame * 1.8 + i * 44) % height);
      ctx.fillStyle = i % 2 === 0 ? '#f43f5e' : '#ec4899';
      ctx.beginPath();
      ctx.arc(hx - 3, hy, 4, 0, Math.PI * 2);
      ctx.arc(hx + 3, hy, 4, 0, Math.PI * 2);
      ctx.lineTo(hx, hy + 9);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // ==========================================
  // 2. HEAD ACCESSORIES (Crowns, Ears, Horns, Halo, Hats) - scaled to tracked face anchor
  // ==========================================
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(faceScale, faceScale);
  ctx.translate(-cx, -cy);
  const headY = cy - 120;

  if (headAcc === 'crown_gold') {
    ctx.save();
    ctx.translate(cx, headY);
    // Base Gold Band
    ctx.fillStyle = '#eab308';
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.roundRect(-55, 0, 110, 14, 4);
    ctx.fill();

    // Crown Peaks
    ctx.beginPath();
    ctx.moveTo(-55, 0);
    ctx.lineTo(-40, -32);
    ctx.lineTo(-25, -12);
    ctx.lineTo(0, -48); // Tall center peak
    ctx.lineTo(25, -12);
    ctx.lineTo(40, -32);
    ctx.lineTo(55, 0);
    ctx.closePath();
    ctx.fill();

    // Rubies & Emeralds on Peaks
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(0, -48, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(-40, -32, 4, 0, Math.PI * 2);
    ctx.arc(40, -32, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

  } else if (headAcc === 'flower_crown') {
    ctx.save();
    ctx.translate(cx, headY + 10);
    // Vine Arch
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 15, 65, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();

    // Blooming Flowers along arch
    const flowerColors = ['#f43f5e', '#ec4899', '#facc15', '#38bdf8', '#fb7185'];
    [-45, -22, 0, 22, 45].forEach((fx, idx) => {
      const fy = Math.sin((fx / 45) * 0.8) * 8 - 5;
      ctx.fillStyle = flowerColors[idx % flowerColors.length];
      for (let p = 0; p < 5; p++) {
        const pa = (p * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.arc(fx + Math.cos(pa) * 6, fy + Math.sin(pa) * 6, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(fx, fy, 3, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();

  } else if (headAcc === 'cat_ears') {
    ctx.save();
    ctx.translate(cx, headY + 15);
    const earTwitch = Math.sin(frame * 0.08) * 3;

    // Left Ear
    ctx.fillStyle = '#fce7f3';
    ctx.strokeStyle = '#f472b6';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-60, 10);
    ctx.lineTo(-42, -45 + earTwitch);
    ctx.lineTo(-20, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner Pink
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.moveTo(-52, 6);
    ctx.lineTo(-42, -32 + earTwitch);
    ctx.lineTo(-26, 0);
    ctx.closePath();
    ctx.fill();

    // Right Ear
    ctx.fillStyle = '#fce7f3';
    ctx.strokeStyle = '#f472b6';
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(42, -45 - earTwitch);
    ctx.lineTo(60, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner Pink
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.moveTo(26, 0);
    ctx.lineTo(42, -32 - earTwitch);
    ctx.lineTo(52, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

  } else if (headAcc === 'horns_demon') {
    ctx.save();
    ctx.translate(cx, headY + 20);
    ctx.fillStyle = '#1e1b4b';
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = 15;

    // Left Horn (Curved obsidian)
    ctx.beginPath();
    ctx.moveTo(-45, 10);
    ctx.bezierCurveTo(-75, -10, -85, -60, -45, -70);
    ctx.bezierCurveTo(-55, -45, -45, -20, -30, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Right Horn
    ctx.beginPath();
    ctx.moveTo(45, 10);
    ctx.bezierCurveTo(75, -10, 85, -60, 45, -70);
    ctx.bezierCurveTo(55, -45, 45, -20, 30, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

  } else if (headAcc === 'halo_angel') {
    ctx.save();
    const haloFloat = Math.sin(frame * 0.08) * 5;
    ctx.translate(cx, headY - 15 + haloFloat);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 6;
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 24;
    ctx.beginPath();
    ctx.ellipse(0, 0, 55, 16, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

  } else if (headAcc === 'pirate_hat') {
    ctx.save();
    ctx.translate(cx, headY);
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-75, 15);
    ctx.lineTo(-50, -35);
    ctx.lineTo(0, -20);
    ctx.lineTo(50, -35);
    ctx.lineTo(75, 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Skull and crossbones in gold
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, -5, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

  } else if (headAcc === 'astronaut_helmet') {
    ctx.save();
    ctx.translate(cx, cy - 20);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 8;
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.arc(0, 0, 115, Math.PI * 0.8, Math.PI * 0.2);
    ctx.stroke();

    // Gold Visor Curved Arc
    const visorGrad = ctx.createLinearGradient(-80, -40, 80, 40);
    visorGrad.addColorStop(0, 'rgba(234, 179, 8, 0.35)');
    visorGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.2)');
    visorGrad.addColorStop(1, 'rgba(234, 179, 8, 0.35)');
    ctx.fillStyle = visorGrad;
    ctx.beginPath();
    ctx.ellipse(0, -10, 85, 45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

  } else if (headAcc === 'dog_ears') {
    ctx.save();
    ctx.translate(cx, headY + 25);
    const flop = Math.sin(frame * 0.09) * 0.08;
    // Left floppy puppy ear
    ctx.save();
    ctx.translate(-62, 0);
    ctx.rotate(0.35 + flop);
    ctx.fillStyle = '#92400e';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 28, 22, 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    // Right floppy puppy ear
    ctx.save();
    ctx.translate(62, 0);
    ctx.rotate(-0.35 - flop);
    ctx.fillStyle = '#92400e';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 28, 22, 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.restore();

  } else if (headAcc === 'chef_toque') {
    ctx.save();
    ctx.translate(cx, headY + 12);
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.shadowColor = 'rgba(255,255,255,0.4)';
    ctx.shadowBlur = 10;
    // Pleated headband
    ctx.beginPath();
    ctx.roundRect(-48, -22, 96, 24, 4);
    ctx.fill();
    ctx.stroke();
    // Fluffy chef toque puffs
    ctx.beginPath();
    ctx.arc(-32, -38, 26, 0, Math.PI * 2);
    ctx.arc(0, -48, 30, 0, Math.PI * 2);
    ctx.arc(32, -38, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

  } else if (headAcc === 'clown_hat') {
    ctx.save();
    ctx.translate(cx, headY + 10);
    ctx.fillStyle = '#f43f5e';
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-45, 5);
    ctx.lineTo(0, -68);
    ctx.lineTo(45, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Pom-pom top
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(0, -72, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

  } else if (headAcc === 'crown_frost') {
    ctx.save();
    ctx.translate(cx, headY + 4);
    ctx.fillStyle = '#7dd3fc';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.moveTo(-55, 0);
    ctx.lineTo(-42, -28);
    ctx.lineTo(-22, -10);
    ctx.lineTo(0, -50);
    ctx.lineTo(22, -10);
    ctx.lineTo(42, -28);
    ctx.lineTo(55, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

  } else if (headAcc === 'neon_halo') {
    ctx.save();
    const floatY = Math.sin(frame * 0.09) * 4;
    ctx.translate(cx, headY - 10 + floatY);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 4;
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.ellipse(0, 0, 58, 13, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Futuristic outer segmented tech arcs
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(0, 0, 68, 17, 0, frame * 0.04, frame * 0.04 + Math.PI * 0.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, 68, 17, 0, frame * 0.04 + Math.PI, frame * 0.04 + Math.PI * 1.6);
    ctx.stroke();
    ctx.restore();

  } else if (headAcc === 'samurai_crest') {
    ctx.save();
    ctx.translate(cx, headY + 6);
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3;
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 14;
    // Kabuto golden/neon crescent horns
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.quadraticCurveTo(-45, -25, -62, -52);
    ctx.quadraticCurveTo(-32, -32, 0, -20);
    ctx.quadraticCurveTo(32, -32, 62, -52);
    ctx.quadraticCurveTo(45, -25, 0, -8);
    ctx.fillStyle = accentHex;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // ==========================================
  // 3. EYE ACCESSORIES (Glasses, Eyepatches, Makeup)
  // ==========================================
  const leftEyeX = cx - 44;
  const rightEyeX = cx + 44;
  const eyeY = cy - 25;

  if (eyeAcc === 'sunglasses_aviator') {
    ctx.save();
    ctx.translate(cx, eyeY);
    // Bridge
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-15, -4);
    ctx.lineTo(15, -4);
    ctx.stroke();

    // Left teardrop lens
    const lensGrad = ctx.createLinearGradient(0, -15, 0, 30);
    lensGrad.addColorStop(0, '#1e293b');
    lensGrad.addColorStop(0.6, '#334155');
    lensGrad.addColorStop(1, '#f97316');
    ctx.fillStyle = lensGrad;
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.5;

    ctx.beginPath();
    ctx.roundRect(-46, -14, 38, 30, [12, 12, 22, 22]);
    ctx.fill();
    ctx.stroke();

    // Right teardrop lens
    ctx.beginPath();
    ctx.roundRect(8, -14, 38, 30, [12, 12, 22, 22]);
    ctx.fill();
    ctx.stroke();

    // Sunglass reflection gleam
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.ellipse(-26, -3, 10, 3, -0.4, 0, Math.PI * 2);
    ctx.ellipse(26, -3, 10, 3, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

  } else if (eyeAcc === 'eyepatch_pirate') {
    ctx.save();
    // Strap across face
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 90, eyeY - 20);
    ctx.lineTo(cx + 90, eyeY + 15);
    ctx.stroke();

    // Patch over right eye
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(rightEyeX, eyeY, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

  } else if (eyeAcc === 'vampire_eyes') {
    ctx.save();
    const glow = 14 + Math.sin(frame * 0.15) * 6;
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = glow;

    [leftEyeX, rightEyeX].forEach((ex) => {
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(ex, eyeY, 9, 0, Math.PI * 2);
      ctx.fill();

      // Slit pupil
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 2.5, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();

  } else if (eyeAcc === 'matrix_glasses') {
    ctx.save();
    ctx.translate(cx, eyeY);
    ctx.fillStyle = '#09090b';
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2.5;
    ctx.shadowColor = '#10b981';
    ctx.shadowBlur = 14;

    ctx.beginPath();
    ctx.roundRect(-52, -10, 104, 20, 6);
    ctx.fill();
    ctx.stroke();

    // Green matrix glyphs inside lenses
    ctx.fillStyle = '#10b981';
    ctx.font = 'bold 9px monospace';
    ctx.fillText('0101 1010', -36, 4);
    ctx.restore();

  } else if (eyeAcc === 'cyborg_eye') {
    ctx.save();
    // Bionic socket over left eye
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2.5;
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(leftEyeX, eyeY, 16, 0, Math.PI * 2);
    ctx.stroke();

    // Crosshair Reticle
    ctx.beginPath();
    ctx.moveTo(leftEyeX - 22, eyeY); ctx.lineTo(leftEyeX + 22, eyeY);
    ctx.moveTo(leftEyeX, eyeY - 22); ctx.lineTo(leftEyeX, eyeY + 22);
    ctx.stroke();

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(leftEyeX, eyeY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

  } else if (eyeAcc === 'clown_makeup') {
    ctx.save();
    ctx.fillStyle = '#0284c7';
    [leftEyeX, rightEyeX].forEach((ex) => {
      // Top Diamond Point
      ctx.beginPath();
      ctx.moveTo(ex - 8, eyeY - 12);
      ctx.lineTo(ex, eyeY - 32);
      ctx.lineTo(ex + 8, eyeY - 12);
      ctx.closePath();
      ctx.fill();

      // Bottom Diamond Point
      ctx.beginPath();
      ctx.moveTo(ex - 8, eyeY + 12);
      ctx.lineTo(ex, eyeY + 32);
      ctx.lineTo(ex + 8, eyeY + 12);
      ctx.closePath();
      ctx.fill();
    });
    ctx.restore();

  } else if (eyeAcc === 'masquerade_mask') {
    ctx.save();
    ctx.translate(cx, eyeY);
    ctx.fillStyle = 'rgba(217, 119, 6, 0.85)';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-65, -15);
    ctx.bezierCurveTo(-50, -35, -10, -35, 0, -10);
    ctx.bezierCurveTo(10, -35, 50, -35, 65, -15);
    ctx.bezierCurveTo(55, 25, 15, 25, 0, 5);
    ctx.bezierCurveTo(-15, 25, -55, 25, -65, -15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

  } else if (eyeAcc === 'cyber_neon_glasses') {
    ctx.save();
    ctx.translate(cx, eyeY);
    const sweepX = ((frame * 3.5) % 120) - 60;

    // Sleek futuristic cyber visor wrap-around frame
    const visorGrad = ctx.createLinearGradient(-58, -14, 58, 16);
    visorGrad.addColorStop(0, `${accentHex}55`);
    visorGrad.addColorStop(0.5, 'rgba(15, 23, 42, 0.78)');
    visorGrad.addColorStop(1, `${accentHex}66`);

    ctx.fillStyle = visorGrad;
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3;
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 18;

    ctx.beginPath();
    ctx.moveTo(-60, -13);
    ctx.lineTo(60, -13);
    ctx.lineTo(52, 13);
    ctx.lineTo(14, 15);
    ctx.lineTo(0, 6);
    ctx.lineTo(-14, 15);
    ctx.lineTo(-52, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner bright neon edge & animated light sweep
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.beginPath();
    ctx.moveTo(sweepX, -18);
    ctx.lineTo(sweepX + 14, -18);
    ctx.lineTo(sweepX + 2, 18);
    ctx.lineTo(sweepX - 12, 18);
    ctx.closePath();
    ctx.fill();

    // Cyber HUD readout inside lens
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 8px monospace';
    ctx.fillText('CYBER-60FPS', -48, 3);
    ctx.restore();

    // Temple neon arms
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-60, -8); ctx.lineTo(-76, -12);
    ctx.moveTo(60, -8); ctx.lineTo(76, -12);
    ctx.stroke();
    ctx.restore();

  } else if (eyeAcc === 'star_glasses') {
    ctx.save();
    ctx.translate(cx, eyeY);
    ctx.strokeStyle = accentHex;
    ctx.fillStyle = `${accentHex}55`;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 14;
    [-32, 32].forEach((ox) => {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 22 : 10;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const px = ox + Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.moveTo(-12, -2); ctx.lineTo(12, -2);
    ctx.stroke();
    ctx.restore();

  } else if (eyeAcc === 'electric_eyes') {
    ctx.save();
    const pulse = 14 + Math.sin(frame * 0.25) * 6;
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = pulse;
    [leftEyeX, rightEyeX].forEach((ex) => {
      ctx.fillStyle = '#06b6d4';
      ctx.beginPath();
      ctx.arc(ex, eyeY, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex, eyeY, 4.5, 0, Math.PI * 2);
      ctx.fill();
      // Electric arc from eye
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ex, eyeY);
      ctx.lineTo(ex + (Math.random() - 0.5) * 32, eyeY - 10 + (Math.random() - 0.5) * 20);
      ctx.stroke();
    });
    ctx.restore();
  }

  // ==========================================
  // 4. FACE & MOUTH DECORATIONS (Whiskers, Fangs, Nose, Blush)
  // ==========================================
  const noseY = cy + 12;
  const mouthY = cy + 45;

  if (faceDeco === 'whiskers_cat') {
    ctx.save();
    // Cute Pink Heart Nose
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.arc(cx, noseY, 6, 0, Math.PI * 2);
    ctx.fill();

    // Whiskers Left
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2;
    [-8, 0, 8].forEach((dy) => {
      ctx.beginPath();
      ctx.moveTo(cx - 18, noseY + dy);
      ctx.lineTo(cx - 65, noseY + dy * 1.6);
      ctx.stroke();
    });

    // Whiskers Right
    [-8, 0, 8].forEach((dy) => {
      ctx.beginPath();
      ctx.moveTo(cx + 18, noseY + dy);
      ctx.lineTo(cx + 65, noseY + dy * 1.6);
      ctx.stroke();
    });
    ctx.restore();

  } else if (faceDeco === 'fangs_vampire') {
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = 6;
    // Left Fang
    ctx.beginPath();
    ctx.moveTo(cx - 16, mouthY);
    ctx.lineTo(cx - 12, mouthY + 16);
    ctx.lineTo(cx - 8, mouthY);
    ctx.closePath();
    ctx.fill();

    // Right Fang
    ctx.beginPath();
    ctx.moveTo(cx + 8, mouthY);
    ctx.lineTo(cx + 12, mouthY + 16);
    ctx.lineTo(cx + 16, mouthY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

  } else if (faceDeco === 'clown_nose') {
    ctx.save();
    ctx.fillStyle = '#ef4444';
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(cx, noseY, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 4, noseY - 4, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

  } else if (faceDeco === 'blush_cute') {
    ctx.save();
    ctx.fillStyle = 'rgba(244, 114, 182, 0.4)';
    ctx.beginPath();
    ctx.arc(cx - 52, cy + 12, 14, 0, Math.PI * 2);
    ctx.arc(cx + 52, cy + 12, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

  } else if (faceDeco === 'dog_nose') {
    ctx.save();
    // Cute Puppy Dark Nose
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.ellipse(cx, noseY, 13, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(cx - 4, noseY - 3, 3, 0, Math.PI * 2);
    ctx.fill();
    // Playful Pink Tongue
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.roundRect(cx - 10, mouthY + 2, 20, 22, [4, 4, 10, 10]);
    ctx.fill();
    ctx.restore();

  } else if (faceDeco === 'beard_hipster') {
    ctx.save();
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    // Curly Handlebar Mustache
    ctx.beginPath();
    ctx.moveTo(cx, mouthY - 8);
    ctx.bezierCurveTo(cx - 18, mouthY - 14, cx - 36, mouthY - 2, cx - 40, mouthY - 12);
    ctx.bezierCurveTo(cx - 30, mouthY + 4, cx - 12, mouthY, cx, mouthY - 4);
    ctx.bezierCurveTo(cx + 12, mouthY, cx + 30, mouthY + 4, cx + 40, mouthY - 12);
    ctx.bezierCurveTo(cx + 36, mouthY - 2, cx + 18, mouthY - 14, cx, mouthY - 8);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

  } else if (faceDeco === 'frost') {
    ctx.save();
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 2;
    [-52, 52].forEach((dx) => {
      const fx = cx + dx;
      const fy = cy + 12;
      for (let a = 0; a < 3; a++) {
        const ang = (a * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(fx - Math.cos(ang) * 10, fy - Math.sin(ang) * 10);
        ctx.lineTo(fx + Math.cos(ang) * 10, fy + Math.sin(ang) * 10);
        ctx.stroke();
      }
    });
    ctx.restore();

  } else if (faceDeco === 'scars') {
    ctx.save();
    // Cybernetic Titanium Cheek Plating
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(cx + 32, eyeY + 18);
    ctx.lineTo(cx + 68, eyeY + 26);
    ctx.lineTo(cx + 62, cy + 38);
    ctx.stroke();
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.arc(cx + 68, eyeY + 26, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

  } else if (faceDeco === 'cyber_hud') {
    ctx.save();
    ctx.strokeStyle = accentHex;
    ctx.fillStyle = accentHex;
    ctx.lineWidth = 2;
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 12;
    // Symmetrical neon cheek cyber circuits
    [-1, 1].forEach((dir) => {
      ctx.beginPath();
      ctx.moveTo(cx + dir * 32, cy + 12);
      ctx.lineTo(cx + dir * 56, cy + 16);
      ctx.lineTo(cx + dir * 66, cy + 30);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + dir * 66, cy + 30, 3, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  ctx.restore(); // End faceScale transform
  ctx.restore();
}
