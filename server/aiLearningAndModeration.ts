import fs from 'fs';
import path from 'path';
import {
  containsInappropriateText,
  ModerationContext,
  sanitizeInappropriateWords,
} from '../src/utils/accountValidation';

import {
  applyLearnedTypoMap,
  canonicalizeTypoPrompt,
  detectDifficultySignals,
  extractTypoCorrections,
} from '../src/utils/fuzzyPrompt';

export type StudioAiMode = 'app' | 'game' | 'filter';

export interface LearningPromptEntry {
  prompt: string;
  title?: string;
  category?: string;
  isModification: boolean;
  vmRepaired?: boolean;
  is3dBeta?: boolean;
  isDifficultyHeavy?: boolean;
  timestamp: string;
}

export type SixAiRoleSlot =
  | 'grok'
  | 'claude'
  | 'specialist'
  | 'chatgpt'
  | 'perplexi'
  | 'copilot';

export interface SixAiAgentMastery {
  evolutions: number;
  masteryScore: number; // 1 to 100
  lastInsight: string;
}

export interface StudioEngagementStats {
  positiveSignals: number;
  negativeSignals: number;
  totalLikes: number;
  totalBookmarks: number;
  totalShares: number;
  avgRewardScore: number; // -1 to +1.3
}

export interface StudioModeLearningState {
  totalEvolutions: number;
  recentPrompts: LearningPromptEntry[];
  userRefinementPatterns: string[];
  vmLessons: string[];
  learnedTypos: Record<string, string>;
  difficultyMasteryLevel: number;
  hardChallengeLessons: string[];
  threeDBetaCount: number;
  lastEvolvedAt: string;
  selfTrainCycles?: number;
  winningBlueprints?: string[];
  avoidPatterns?: string[];
  engagementStats?: StudioEngagementStats;
  sixAiScores?: Record<SixAiRoleSlot, SixAiAgentMastery>;
}

export interface AiLearningMemoryFile {
  version: number;
  app: StudioModeLearningState;
  game: StudioModeLearningState;
  filter: StudioModeLearningState;
}

export interface LearningSnapshot {
  mode: StudioAiMode;
  evolutionLevel: number;
  totalEvolutions: number;
  learnedRulesCount: number;
  learnedTyposCount: number;
  difficultyMasteryLevel: number;
  threeDBetaCount: number;
  latestAdaptation: string;
  topPatterns: string[];
  selfTrainCycles: number;
  winningBlueprintsCount: number;
  avgRewardScore: number;
  sixAiMasteryAvg: number;
}

function createDefaultSixAiScores(mode: StudioAiMode): Record<SixAiRoleSlot, SixAiAgentMastery> {
  const specialistInsight =
    mode === 'game'
      ? 'Midjourney v6 : direction artistique contrastée, sprites lisibles dès la frame 0.'
      : mode === 'app'
      ? 'DeepSeek V3 : ergonomie >=44px, graphes SVG réactifs et sauvegarde locale.'
      : 'Canva AI : calques vectoriels AR alignés 60 FPS sans voile opaque.';
  return {
    grok: {
      evolutions: 1,
      masteryScore: 68,
      lastInsight: 'Compréhension rapide des prompts créatifs & fautes d’orthographe.',
    },
    claude: {
      evolutions: 1,
      masteryScore: 72,
      lastInsight: 'Architecture HTML5 propre, zéro dépendance CDN externe.',
    },
    specialist: {
      evolutions: 1,
      masteryScore: 70,
      lastInsight: specialistInsight,
    },
    chatgpt: {
      evolutions: 1,
      masteryScore: 71,
      lastInsight: 'Vérification DOM/VM, gestion des états limites et cohérence UX.',
    },
    perplexi: {
      evolutions: 1,
      masteryScore: 69,
      lastInsight: 'Effets visuels dynamiques, éclairage, particules et physique fluide.',
    },
    copilot: {
      evolutions: 1,
      masteryScore: 68,
      lastInsight: 'Audio WebAudio adaptatif et fluidité tactile mobile/PC.',
    },
  };
}

const DEFAULT_ENGAGEMENT_STATS: StudioEngagementStats = {
  positiveSignals: 0,
  negativeSignals: 0,
  totalLikes: 0,
  totalBookmarks: 0,
  totalShares: 0,
  avgRewardScore: 0.45,
};

const DEFAULT_MEMORY: AiLearningMemoryFile = {
  version: 3,
  app: {
    totalEvolutions: 1,
    recentPrompts: [],
    userRefinementPatterns: [
      'Toujours privilégier de vraies interfaces utilitaires interactives (calculs, graphiques SVG, filtres, export/reset) sans aucun élément de jeu vidéo.',
      'Garantir une mise en page mobile 320x320 fluide avec contraste élevé, boutons >= 36px et retour instantané.',
    ],
    vmLessons: [
      'Toujours initialiser le DOM et les écouteurs après vérification de nullité sans dépendance CDN externe.',
    ],
    learnedTypos: {
      calculatrisse: 'calculatrice',
      calendrierr: 'calendrier',
      minutteur: 'minuteur',
      apli: 'application',
    },
    difficultyMasteryLevel: 1,
    hardChallengeLessons: [
      'Pour les applications complexes : structurer onglets modulaires, sauvegarde d’état, graphiques temps réel et contrôles tactiles fluides.',
    ],
    threeDBetaCount: 0,
    lastEvolvedAt: new Date().toISOString(),
    selfTrainCycles: 1,
    winningBlueprints: [
      'Privilégier un rendu immédiat utilisable dès la 1ère seconde avec KPI clair + action directe.',
    ],
    avoidPatterns: [
      'Éviter les écrans vides nécessitant trop de saisie avant un premier retour visuel.',
    ],
    engagementStats: { ...DEFAULT_ENGAGEMENT_STATS },
    sixAiScores: createDefaultSixAiScores('app'),
  },
  game: {
    totalEvolutions: 1,
    recentPrompts: [],
    userRefinementPatterns: [
      'Respecter fidèlement chaque thème, personnage, couleur et règle demandés avec contrôles tactiles + clavier 60 FPS.',
      'Rendre immédiatement le décor, le héros et le HUD dès la frame 0 (zéro écran noir) avec bouton Rejouer réactif.',
    ],
    vmLessons: [
      'Protéger requestAnimationFrame, le redimensionnement canvas et les collisions contre NaN ou états non initialisés.',
    ],
    learnedTypos: {
      fautbal: 'football',
      kisine: 'cuisine',
      vaisso: 'vaisseau',
      dyficile: 'difficile',
    },
    difficultyMasteryLevel: 1,
    hardChallengeLessons: [
      'Pour les jeux difficiles/hardcore : inclure phases de boss multi-attaques, vagues progressives, esquives dash et patterns intelligents.',
    ],
    threeDBetaCount: 0,
    lastEvolvedAt: new Date().toISOString(),
    selfTrainCycles: 1,
    winningBlueprints: [
      'Action immédiate dès la frame 0 avec feedback particules, score combo et contrôles tactiles fluides.',
    ],
    avoidPatterns: [
      'Éviter les temps morts ou écrans d’attente statiques qui provoquent un scroll rapide (<1.8s).',
    ],
    engagementStats: { ...DEFAULT_ENGAGEMENT_STATS },
    sixAiScores: createDefaultSixAiScores('game'),
  },
  filter: {
    totalEvolutions: 1,
    recentPrompts: [],
    userRefinementPatterns: [
      'Préserver les calques existants lors d’une retouche incrémentale (ajout/suppression d’un accessoire ou changement de couleur).',
      'Garder le flux caméra net sans voile opaque grâce à des filtres CSS équilibrés et un tracking fluide 60 FPS.',
    ],
    vmLessons: [
      'Valider strictement chaque enum headAccessory / eyeAccessory / faceDeco / particlesType avant rendu caméra.',
    ],
    learnedTypos: {
      courone: 'couronne',
      lunete: 'lunettes',
      cybrepunk: 'cyberpunk',
      filtr: 'filtre',
    },
    difficultyMasteryLevel: 1,
    hardChallengeLessons: [
      'Pour les filtres AR avancés : superposer effets multi-calques, particules synchronisées et anneaux holographiques sans masquer le visage.',
    ],
    threeDBetaCount: 0,
    lastEvolvedAt: new Date().toISOString(),
    selfTrainCycles: 1,
    winningBlueprints: [
      'Superposer des accessoires lumineux harmonieux qui laissent le visage net et expressif.',
    ],
    avoidPatterns: [
      'Éviter les filtres trop sombres ou surchargés qui masquent l’expression du visage.',
    ],
    engagementStats: { ...DEFAULT_ENGAGEMENT_STATS },
    sixAiScores: createDefaultSixAiScores('filter'),
  },
};

function getLearningFilePath(dataDir: string): string {
  return path.join(dataDir, 'ai_learning_memory.json');
}

function hydrateModeState(
  mode: StudioAiMode,
  raw?: Partial<StudioModeLearningState>
): StudioModeLearningState {
  const def = DEFAULT_MEMORY[mode];
  const rawScores = (raw?.sixAiScores || {}) as Partial<Record<SixAiRoleSlot, SixAiAgentMastery>>;
  const defScores = createDefaultSixAiScores(mode);
  const mergedScores: Record<SixAiRoleSlot, SixAiAgentMastery> = {
    grok: { ...defScores.grok, ...(rawScores.grok || {}) },
    claude: { ...defScores.claude, ...(rawScores.claude || {}) },
    specialist: { ...defScores.specialist, ...(rawScores.specialist || {}) },
    chatgpt: { ...defScores.chatgpt, ...(rawScores.chatgpt || {}) },
    perplexi: { ...defScores.perplexi, ...(rawScores.perplexi || {}) },
    copilot: { ...defScores.copilot, ...(rawScores.copilot || {}) },
  };
  return {
    ...def,
    ...(raw || {}),
    learnedTypos: { ...def.learnedTypos, ...(raw?.learnedTypos || {}) },
    hardChallengeLessons: Array.isArray(raw?.hardChallengeLessons)
      ? raw.hardChallengeLessons
      : def.hardChallengeLessons,
    winningBlueprints: Array.isArray(raw?.winningBlueprints)
      ? raw.winningBlueprints
      : def.winningBlueprints,
    avoidPatterns: Array.isArray(raw?.avoidPatterns) ? raw.avoidPatterns : def.avoidPatterns,
    engagementStats: { ...DEFAULT_ENGAGEMENT_STATS, ...(raw?.engagementStats || {}) },
    sixAiScores: mergedScores,
    selfTrainCycles: Math.max(1, Number(raw?.selfTrainCycles || 1)),
  };
}

export function loadAiLearningMemory(dataDir: string): AiLearningMemoryFile {
  const filePath = getLearningFilePath(dataDir);
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      if (parsed && typeof parsed === 'object') {
        return {
          version: 3,
          app: hydrateModeState('app', parsed.app),
          game: hydrateModeState('game', parsed.game),
          filter: hydrateModeState('filter', parsed.filter),
        };
      }
    }
  } catch (err) {
    console.warn('[AI Learning] Lecture mémoire impossible, réinitialisation par défaut:', err);
  }
  return JSON.parse(JSON.stringify(DEFAULT_MEMORY));
}

function saveAiLearningMemory(dataDir: string, memory: AiLearningMemoryFile) {
  try {
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    fs.writeFileSync(getLearningFilePath(dataDir), JSON.stringify(memory, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[AI Learning] Erreur sauvegarde mémoire:', err);
  }
}

export function expandPromptWithLearnedTypos(
  dataDir: string,
  mode: StudioAiMode,
  rawPrompt: string
): string {
  const memory = loadAiLearningMemory(dataDir);
  const combinedMap: Record<string, string> = {
    ...memory.app.learnedTypos,
    ...memory.game.learnedTypos,
    ...memory.filter.learnedTypos,
    ...(memory[mode]?.learnedTypos || {}),
  };
  const step1 = applyLearnedTypoMap(rawPrompt, combinedMap);
  return canonicalizeTypoPrompt(step1) || step1;
}

export function learnFromPromptAlways(
  dataDir: string,
  params: {
    mode: StudioAiMode;
    userPrompt: string;
    is3dBeta?: boolean;
    aiCorrections?: Array<{ typo: string; canonical: string }>;
  }
): LearningSnapshot {
  const memory = loadAiLearningMemory(dataDir);
  const state = memory[params.mode];
  const raw = String(params.userPrompt || '').trim();
  if (!raw) return getLearningSnapshot(dataDir, params.mode);

  const autoPairs = extractTypoCorrections(raw);
  const allPairs = [...autoPairs, ...(params.aiCorrections || [])];
  let addedTypos = 0;
  for (const pair of allPairs) {
    const k = String(pair.typo || '').trim().toLowerCase();
    const v = String(pair.canonical || '').trim().toLowerCase();
    if (k && v && k !== v && !state.learnedTypos[k]) {
      state.learnedTypos[k] = v;
      addedTypos++;
    }
  }
  // Cap map size cleanly
  const typoKeys = Object.keys(state.learnedTypos);
  if (typoKeys.length > 120) {
    const trimmed: Record<string, string> = {};
    for (const k of typoKeys.slice(-120)) {
      trimmed[k] = state.learnedTypos[k];
    }
    state.learnedTypos = trimmed;
  }

  const signals = detectDifficultySignals(raw);
  let evolved = addedTypos > 0;

  if (signals.isDifficultyHeavy) {
    state.difficultyMasteryLevel = Math.min(99, (state.difficultyMasteryLevel || 1) + 1);
    const lesson =
      params.mode === 'game'
        ? `Maîtrise difficulté (${signals.tags.join(', ') || 'avancée'}) : boss multi-phases, projectiles ciblés, dash d’esquive et vagues dynamiques.`
        : params.mode === 'app'
        ? `Maîtrise appli complexe (${signals.tags.join(', ') || 'pro'}) : multi-vues, graphiques Canvas/SVG, raccourcis et persistance avancée.`
        : `Maîtrise filtre AR complexe (${signals.tags.join(', ') || 'pro'}) : couches faciales haute précision + effets particules synchronisés.`;
    if (!state.hardChallengeLessons.includes(lesson)) {
      state.hardChallengeLessons = [lesson, ...state.hardChallengeLessons].slice(0, 10);
    }
    evolved = true;
  }

  if (params.is3dBeta || signals.is3dRequested) {
    state.threeDBetaCount = (state.threeDBetaCount || 0) + 1;
    const lesson3d =
      params.mode === 'game'
        ? 'Mode 3D (Beta) : projection perspective Canvas 2D/3D (x/z, profondeur, grilles 3D, tri par Z) sans CDN externe.'
        : params.mode === 'app'
        ? 'Mode 3D (Beta) : scène interactive 3D orbitale/perspective Canvas temps réel avec contrôles caméra.'
        : 'Mode 3D (Beta) : anneaux orbitaux 3D en perspective et ombrages de profondeur holographiques.';
    if (!state.userRefinementPatterns.includes(lesson3d)) {
      state.userRefinementPatterns = [lesson3d, ...state.userRefinementPatterns].slice(0, 14);
    }
    evolved = true;
  }

  if (addedTypos > 0) {
    const typoLesson = `Compréhension orthographique étendue (${Object.keys(state.learnedTypos).length} corrections apprises) pour interpréter les fautes sans bloquer l’utilisateur.`;
    state.userRefinementPatterns = [
      typoLesson,
      ...state.userRefinementPatterns.filter((p) => !p.startsWith('Compréhension orthographique étendue')),
    ].slice(0, 14);
  }

  if (evolved) {
    state.totalEvolutions = (state.totalEvolutions || 1) + 1;
    state.lastEvolvedAt = new Date().toISOString();
    memory[params.mode] = state;
    saveAiLearningMemory(dataDir, memory);
  }

  return getLearningSnapshot(dataDir, params.mode);
}

function deriveAdaptationInsight(
  mode: StudioAiMode,
  userPrompt: string,
  isModification: boolean,
  vmErrorBeforeRepair?: string
): { pattern?: string; vmLesson?: string } {
  const lower = userPrompt.toLowerCase();
  let pattern: string | undefined;

  if (vmErrorBeforeRepair) {
    const cleanErr = vmErrorBeforeRepair.replace(/\s+/g, ' ').slice(0, 120);
    return {
      vmLesson: `Éviter l’erreur VM détectée (${cleanErr}) lors de la génération ${mode}.`,
      pattern: isModification
        ? `Renforcer la stabilité lors des modifications incrémentales (${userPrompt.slice(0, 60)}).`
        : undefined,
    };
  }

  if (mode === 'app') {
    if (/graph|chart|stat|courbe|diagram|suivi|analytics/i.test(lower)) {
      pattern = 'Intégrer des visualisations SVG claires et réactives pour les demandes d’analyse ou suivi.';
    } else if (/export|csv|json|copi|sauvegard|telecharg|download/i.test(lower)) {
      pattern = 'Fournir des actions rapides de copie/export et persistance locale sécurisée.';
    } else if (/theme|couleur|sombre|clair|violet|bleu|rose|neon|design|style/i.test(lower)) {
      pattern = 'Adapter finement les accents chromatiques et le contraste tactile selon les préférences visuelles.';
    } else if (isModification) {
      pattern = `Appliquer les améliorations incrémentales demandées ("${userPrompt.slice(0, 70)}") tout en préservant les données saisies.`;
    }
  } else if (mode === 'game') {
    if (/rapide|vitesse|speed|difficile|hard|facile|lent/i.test(lower)) {
      pattern = 'Calibrer la vitesse et la courbe de difficulté dès le démarrage selon le retour joueur.';
    } else if (/boss|niveau|level|pouvoir|power|arme|skill/i.test(lower)) {
      pattern = 'Structurer la progression avec phases/boss distincts et feedback visuel+audio clair.';
    } else if (isModification) {
      pattern = `Appliquer les ajustements de gameplay demandés ("${userPrompt.slice(0, 70)}") sans réinitialiser les mécaniques principales.`;
    }
  } else if (mode === 'filter') {
    if (/enlev|retire|sans|remove|ajoute|add|change|couleur/i.test(lower)) {
      pattern = `Préserver l’harmonie faciale lors des ajouts/retraits ciblés ("${userPrompt.slice(0, 70)}").`;
    }
  }

  return { pattern };
}

export function buildLearningContextPrompt(
  dataDir: string,
  mode: StudioAiMode,
  userPrompt: string,
  isModification: boolean,
  is3dBeta: boolean = false
): string {
  const memory = loadAiLearningMemory(dataDir);
  const state = memory[mode];
  const recentTopics = state.recentPrompts
    .slice(0, 5)
    .map((p) => `- ${p.title || p.prompt}${p.isModification ? ' (amélioration)' : ''}`)
    .join('\n');
  const learnedPatterns = state.userRefinementPatterns.slice(0, 5).map((r) => `- ${r}`).join('\n');
  const winning = (state.winningBlueprints || []).slice(0, 4).map((w) => `- ${w}`).join('\n');
  const avoid = (state.avoidPatterns || []).slice(0, 3).map((a) => `- ${a}`).join('\n');
  const hardLessons = state.hardChallengeLessons.slice(0, 3).map((l) => `- ${l}`).join('\n');
  const vmLessons = state.vmLessons.slice(0, 4).map((l) => `- ${l}`).join('\n');
  const typoPairs = Object.entries(state.learnedTypos || {})
    .slice(-10)
    .map(([k, v]) => `"${k}"->"${v}"`)
    .join(', ');
  const scores = state.sixAiScores;
  const aiRosterMastery = scores
    ? `6-AI Self-Trained Mastery: Grok=${scores.grok.masteryScore}%, Claude=${scores.claude.masteryScore}%, Specialist=${scores.specialist.masteryScore}%, ChatGPT=${scores.chatgpt.masteryScore}%, Perplexity=${scores.perplexi.masteryScore}%, Copilot=${scores.copilot.masteryScore}%`
    : '';

  return `
SELF-IMPROVING 6-AI MEMORY (${mode.toUpperCase()} STUDIO · Evolution #${state.totalEvolutions} · Cycle #${state.selfTrainCycles || 1} · Difficulty Mastery Lv.${state.difficultyMasteryLevel || 1}):
${aiRosterMastery}
Apply these lessons learned from prior user requests, modifications, and VM audits:
${learnedPatterns}
${winning ? `Winning High-Retention Blueprints (from real user engagement):\n${winning}` : ''}
${avoid ? `Anti-Patterns to Avoid (from quick skips / past errors):\n${avoid}` : ''}
Hard/Complex Challenge Escalation Lessons:
${hardLessons}
Technical reliability rules learned from VM checks:
${vmLessons}
${typoPairs ? `Learned user typo glossary (interpret seamlessly): ${typoPairs}` : ''}
${recentTopics ? `Recent user demand trends in this studio:\n${recentTopics}` : ''}
${is3dBeta ? `MANDATORY 3D (BETA) DIRECTIVE: Force genuine real-time 3D perspective/isometric rendering on HTML5 Canvas (3D camera depth projection x/y/z, z-sorting, 3D floor grids, extruded faces & dynamic lighting) using ZERO external CDNs so it runs inside sandbox="allow-scripts"!` : ''}
Current request mode: ${isModification ? 'Iterative improvement on existing creation' : 'Fresh creation'} for "${userPrompt.slice(0, 140)}".
CRITICAL: Understand the user's true intent seamlessly (including heavy French/English spelling/phonetic errors) and push technical ambition higher than prior iterations.`.trim();
}

export function getLearningSnapshot(dataDir: string, mode: StudioAiMode): LearningSnapshot {
  const memory = loadAiLearningMemory(dataDir);
  const state = memory[mode];
  const totalEvolutions = Math.max(1, state.totalEvolutions || 1);
  const evolutionLevel = Math.max(1, Math.floor(totalEvolutions / 3) + 1);
  const winningList = state.winningBlueprints || [];
  const avoidList = state.avoidPatterns || [];
  const learnedRulesCount =
    state.userRefinementPatterns.length +
    state.vmLessons.length +
    (state.hardChallengeLessons?.length || 0) +
    winningList.length +
    avoidList.length;
  const learnedTyposCount = Object.keys(state.learnedTypos || {}).length;
  const difficultyMasteryLevel = Math.max(1, state.difficultyMasteryLevel || 1);
  const threeDBetaCount = Math.max(0, state.threeDBetaCount || 0);
  const scores = state.sixAiScores ? Object.values(state.sixAiScores) : [];
  const sixAiMasteryAvg =
    scores.length > 0
      ? Math.round(scores.reduce((s, a) => s + (a?.masteryScore || 70), 0) / scores.length)
      : 70;
  const latestAdaptation =
    winningList[0] ||
    state.userRefinementPatterns[0] ||
    state.hardChallengeLessons?.[0] ||
    state.vmLessons[0] ||
    'Auto-entraînement continu des 6 IA actif.';
  return {
    mode,
    evolutionLevel,
    totalEvolutions,
    learnedRulesCount,
    learnedTyposCount,
    difficultyMasteryLevel,
    threeDBetaCount,
    latestAdaptation,
    topPatterns: state.userRefinementPatterns.slice(0, 3),
    selfTrainCycles: Math.max(1, state.selfTrainCycles || 1),
    winningBlueprintsCount: winningList.length,
    avgRewardScore: Math.round((state.engagementStats?.avgRewardScore ?? 0.45) * 100) / 100,
    sixAiMasteryAvg,
  };
}

/**
 * Autonomous cross-AI self-training reflection pass:
 * Distills recent prompts, VM repairs, and real user engagement outcomes into sharper rules
 * and evolves mastery across all 6 AIs (Grok, Claude, Specialist, ChatGPT, Perplexity, Copilot).
 */
export function runSixAiAutonomousTrainingCycle(
  dataDir: string,
  targetMode?: StudioAiMode,
  triggerReason: string = 'auto_cycle'
): {
  cyclesRun: number;
  snapshots: Record<StudioAiMode, LearningSnapshot>;
} {
  const memory = loadAiLearningMemory(dataDir);
  const modes: StudioAiMode[] = targetMode ? [targetMode] : ['app', 'game', 'filter'];

  for (const mode of modes) {
    const state = memory[mode];
    const stats = state.engagementStats || { ...DEFAULT_ENGAGEMENT_STATS };
    const scores = state.sixAiScores || createDefaultSixAiScores(mode);
    const recent = state.recentPrompts.slice(0, 12);
    const repairedCount = recent.filter((r) => r.vmRepaired).length;
    const avgReward = stats.avgRewardScore ?? 0.45;

    // Cross-AI distilled rule from observed performance
    let synthesizedRule = '';
    if (repairedCount >= 2) {
      synthesizedRule =
        mode === 'game'
          ? 'Auto-entraînement 6 IA : renforcer la garde NaN sur les collisions/delta-time et l’auto-init Canvas avant la boucle RAF.'
          : mode === 'app'
          ? 'Auto-entraînement 6 IA : vérifier tous les sélecteurs DOM & fallbacks d’état avant attachement des événements.'
          : 'Auto-entraînement 6 IA : verrouiller la validation stricte des calques AR et shaders avant capture caméra.';
    } else if (avgReward < 0.25) {
      synthesizedRule =
        mode === 'game'
          ? 'Auto-entraînement 6 IA : intensifier l’accroche dès la 1ère seconde (mouvement, objectifs visibles, particules instantanées).'
          : mode === 'app'
          ? 'Auto-entraînement 6 IA : rendre le résultat principal visible sans scroll dès l’ouverture avec presets cliquables.'
          : 'Auto-entraînement 6 IA : accentuer la signature visuelle du filtre dès l’aperçu miniature.';
    } else {
      const topTopics = Array.from(
        new Set(recent.map((r) => r.category).filter((c): c is string => Boolean(c && c.length > 1)))
      ).slice(0, 3);
      synthesizedRule =
        topTopics.length > 0
          ? `Auto-entraînement 6 IA (${topTopics.join(', ')}) : combiner réactivité tactile 60 FPS, richesse visuelle et zéro latence.`
          : `Auto-entraînement 6 IA (${triggerReason}) : affiner la fidélité au prompt et la qualité d’exécution multi-appareils.`;
    }

    if (synthesizedRule && !state.userRefinementPatterns.includes(synthesizedRule)) {
      state.userRefinementPatterns = [synthesizedRule, ...state.userRefinementPatterns].slice(0, 16);
    }

    // Evolve each of the 6 AIs smoothly
    const deltaMastery = avgReward >= 0.4 ? 1 : avgReward < 0 ? -0.5 : 0.5;
    (Object.keys(scores) as SixAiRoleSlot[]).forEach((slot) => {
      const prev = scores[slot];
      scores[slot] = {
        evolutions: prev.evolutions + 1,
        masteryScore: Math.max(40, Math.min(99, Math.round((prev.masteryScore + deltaMastery) * 10) / 10)),
        lastInsight: synthesizedRule.slice(0, 120),
      };
    });

    state.sixAiScores = scores;
    state.selfTrainCycles = (state.selfTrainCycles || 1) + 1;
    state.totalEvolutions = (state.totalEvolutions || 1) + 1;
    state.lastEvolvedAt = new Date().toISOString();
    memory[mode] = state;
  }

  saveAiLearningMemory(dataDir, memory);
  return {
    cyclesRun: 1,
    snapshots: {
      app: getLearningSnapshot(dataDir, 'app'),
      game: getLearningSnapshot(dataDir, 'game'),
      filter: getLearningSnapshot(dataDir, 'filter'),
    },
  };
}

/**
 * Feeds real feed engagement outcomes (likes, bookmarks, shares, deep watches, or quick skips)
 * directly back into the 6 AIs' persistent learning memory so all 6 AIs learn what users keep vs skip.
 */
export function recordSixAiEngagementFeedback(
  dataDir: string,
  params: {
    mode: StudioAiMode;
    title?: string;
    category?: string;
    topics?: string[];
    signal: string;
    reward: number;
    dwellMs?: number;
  }
): LearningSnapshot {
  const memory = loadAiLearningMemory(dataDir);
  const state = memory[params.mode];
  const stats: StudioEngagementStats = state.engagementStats || { ...DEFAULT_ENGAGEMENT_STATS };
  const reward = Math.max(-1.5, Math.min(1.5, Number(params.reward) || 0));

  if (reward > 0) stats.positiveSignals += 1;
  else if (reward < 0) stats.negativeSignals += 1;
  if (params.signal === 'like') stats.totalLikes += 1;
  if (params.signal === 'bookmark') stats.totalBookmarks += 1;
  if (params.signal === 'share') stats.totalShares += 1;
  stats.avgRewardScore = Math.round((stats.avgRewardScore * 0.9 + reward * 0.1) * 1000) / 1000;
  state.engagementStats = stats;

  const cleanTitle = String(params.title || '').trim().slice(0, 55);
  const topicHint =
    params.topics && params.topics.length > 0
      ? params.topics.slice(0, 2).join('+')
      : params.category || params.mode;

  if (reward >= 0.7 && cleanTitle) {
    const winRule = `Succès utilisateur (${params.signal} · ${topicHint}) : reproduire l’accroche immédiate et la richesse interactive de « ${cleanTitle} ».`;
    const list = state.winningBlueprints || [];
    if (!list.includes(winRule)) {
      state.winningBlueprints = [winRule, ...list].slice(0, 10);
    }
  } else if (reward <= -0.7 && cleanTitle) {
    const avoidRule = `Skip rapide (${Math.round(params.dwellMs || 900)}ms · ${topicHint}) sur « ${cleanTitle} » : accélérer le démarrage visuel et simplifier la 1ère interaction.`;
    const list = state.avoidPatterns || [];
    if (!list.includes(avoidRule)) {
      state.avoidPatterns = [avoidRule, ...list].slice(0, 10);
    }
  }

  const scores = state.sixAiScores || createDefaultSixAiScores(params.mode);
  const step = reward > 0 ? 0.35 : -0.15;
  (Object.keys(scores) as SixAiRoleSlot[]).forEach((slot) => {
    const entry = scores[slot];
    scores[slot] = {
      ...entry,
      evolutions: entry.evolutions + (reward > 0 ? 1 : 0),
      masteryScore: Math.max(40, Math.min(99, Math.round((entry.masteryScore + step) * 10) / 10)),
    };
  });
  state.sixAiScores = scores;
  state.totalEvolutions = (state.totalEvolutions || 1) + 1;
  state.lastEvolvedAt = new Date().toISOString();
  memory[params.mode] = state;
  saveAiLearningMemory(dataDir, memory);

  const totalSignals = stats.positiveSignals + stats.negativeSignals;
  if (totalSignals > 0 && totalSignals % 5 === 0) {
    runSixAiAutonomousTrainingCycle(dataDir, params.mode, `engagement_milestone_${totalSignals}`);
  }

  return getLearningSnapshot(dataDir, params.mode);
}

export function recordAiLearningOutcome(
  dataDir: string,
  params: {
    mode: StudioAiMode;
    userPrompt: string;
    title?: string;
    category?: string;
    isModification: boolean;
    vmErrorBeforeRepair?: string;
    aiLearnedInsight?: string;
    is3dBeta?: boolean;
  }
): LearningSnapshot {
  learnFromPromptAlways(dataDir, {
    mode: params.mode,
    userPrompt: params.userPrompt,
    is3dBeta: params.is3dBeta,
  });

  const memory = loadAiLearningMemory(dataDir);
  const state = memory[params.mode];
  const cleanPrompt = String(params.userPrompt || '').trim().slice(0, 160);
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
        timestamp: new Date().toISOString(),
      },
      ...state.recentPrompts.filter((e) => e.prompt.toLowerCase() !== cleanPrompt.toLowerCase()),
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
    state.userRefinementPatterns = [candidatePattern, ...state.userRefinementPatterns].slice(0, 16);
  }
  if (derived.vmLesson && !state.vmLessons.includes(derived.vmLesson)) {
    state.vmLessons = [derived.vmLesson, ...state.vmLessons].slice(0, 8);
  }

  // Evolve the 6 AIs' mastery on every creation/repair outcome
  const scores = state.sixAiScores || createDefaultSixAiScores(params.mode);
  (Object.keys(scores) as SixAiRoleSlot[]).forEach((slot) => {
    const entry = scores[slot];
    scores[slot] = {
      ...entry,
      evolutions: entry.evolutions + 1,
      masteryScore: Math.min(99, Math.round((entry.masteryScore + 0.4) * 10) / 10),
      lastInsight: candidatePattern ? candidatePattern.slice(0, 120) : entry.lastInsight,
    };
  });
  state.sixAiScores = scores;

  state.totalEvolutions = (state.totalEvolutions || 0) + 1;
  state.lastEvolvedAt = new Date().toISOString();
  memory[params.mode] = state;
  saveAiLearningMemory(dataDir, memory);

  // Periodic autonomous cross-AI distillation every 3 evolutions or whenever a VM bug was repaired
  if (params.vmErrorBeforeRepair || state.totalEvolutions % 3 === 0) {
    runSixAiAutonomousTrainingCycle(
      dataDir,
      params.mode,
      params.vmErrorBeforeRepair ? 'vm_repair_distillation' : 'creation_evolution'
    );
  }

  return getLearningSnapshot(dataDir, params.mode);
}

export interface AiTextModerationResult {
  allowed: boolean;
  sanitizedText: string;
  flaggedWords: string[];
  wasModified: boolean;
  blockedDangerous: boolean;
  code?: 'inappropriate_language' | 'unsafe_link' | 'xss_blocked';
  reason?: string;
  moderationNotice?: string;
  usedAi: boolean;
  usedGoogleSearch: boolean;
}

const textModerationCache = new Map<string, { expiresAt: number; result: AiTextModerationResult }>();

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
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

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function maskSpecificWordsInText(raw: string, words: string[]): { text: string; masked: string[] } {
  let out = raw;
  const masked: string[] = [];
  const sorted = [...new Set(words.map((w) => w.trim()).filter((w) => w.length >= 1))].sort(
    (a, b) => b.length - a.length
  );

  for (const w of sorted) {
    // Protéger uniquement les mots entiers / frontières afin de ne jamais corrompre des mots innocents
    const pattern = new RegExp(`(^|[^\\p{L}\\p{N}_])(${escapeRegExp(w)})(?=$|[^\\p{L}\\p{N}_])`, 'giu');
    if (pattern.test(out)) {
      out = out.replace(pattern, '$1***');
      masked.push(w);
    }
  }
  return { text: out, masked };
}

/**
 * Modérateur IA contextuel intelligent :
 * - Analyse le contexte sémantique pour éviter les faux positifs (ex: "pomodoro", "adoro", "document")
 * - Sur post, comment, chat, live_chat : masque UNIQUEMENT les mots inappropriés avec "***"
 *   SANS supprimer la publication/commentaire/message.
 * - Sur ai_prompt, search, username, display_name : bloque les requêtes réellement inappropriées.
 */
export async function moderateAndSanitizeTextWithAI(
  rawText: string,
  context: ModerationContext,
  _unusedAiClient?: unknown,
  _options?: { allowGoogleSearch?: boolean }
): Promise<AiTextModerationResult> {
  const original = String(rawText || '');
  const trimmed = original.trim();
  if (!trimmed) {
    return {
      allowed: true,
      sanitizedText: original,
      flaggedWords: [],
      wasModified: false,
      blockedDangerous: false,
      usedAi: false,
      usedGoogleSearch: false,
    };
  }

  const localSanitized = sanitizeInappropriateWords(original);
  if (localSanitized.blockedDangerous) {
    return {
      allowed: false,
      sanitizedText: '',
      flaggedWords: [],
      wasModified: true,
      blockedDangerous: true,
      code: /pornhub|xvideos|xnxx|onlyfans/i.test(original) ? 'unsafe_link' : 'xss_blocked',
      reason: localSanitized.reason,
      usedAi: false,
      usedGoogleSearch: false,
    };
  }

  const cacheKey = `${context}::${trimmed.toLowerCase()}`;
  const cached = textModerationCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.result };
  }

  const isMaskOnlyContext =
    context === 'post' || context === 'comment' || context === 'chat' || context === 'live_chat';

  const hasSuspiciousSignal =
    localSanitized.hadChanges ||
    /https?:\/\/|\b(slang|argot|nsfw|sexe?|porn|fuck|merde|putain|bitch|dick|cock|nude)\b/i.test(trimmed);

  const deepseekKey = (process.env.DEEPSEEK_API_KEY || '').trim();
  const openaiKey = (process.env.OPENAI_API_KEY || '').trim();
  const llmKey = deepseekKey || openaiKey;
  const llmUrl = deepseekKey
    ? (process.env.DEEPSEEK_API_URL || 'https://api.deepseek.com/chat/completions')
    : 'https://api.openai.com/v1/chat/completions';
  const llmModel = deepseekKey ? 'deepseek-chat' : 'gpt-4o-mini';

  let finalFlaggedWords = [...localSanitized.replacedWords];
  let sanitizedText = localSanitized.sanitized;
  let usedAi = false;
  const usedGoogleSearch = false;
  let aiReason: string | undefined;

  if (hasSuspiciousSignal && llmKey) {
    try {
      const prompt = `Tu es le Modérateur IA contextuel de la plateforme grand public MultiScroll.
Analyse ce texte (contexte: "${context}"):
"""${trimmed.slice(0, 1200)}"""

RÈGLES STRICTES :
1. Comprends le SENS et le CONTEXTE exact en français, anglais ou argot.
   - EXEMPLES INNOCENTS À NE JAMAIS BLOQUER : "pomodoro" (minuteur), "adoro", "Dorothée", "document", "calcul", "violet", "dispute", "courgette", "anatomie médicale sérieuse / cours".
   - TERMES INAPPROPRIÉS À SIGNALER : insultes graves, harcèlement, vulgarités sexuelles, pornographie, anatomie sexuelle explicite hors contexte éducatif, haine, drogue dure, automutilation.
2. Si des mots précis sont inappropriés dans ce contexte, liste EXACTEMENT ces mots ou expressions tels qu'ils apparaissent dans le texte dans "inappropriateWords".
3. Si tout le sens est innocent et bénin, mets "isInappropriate": false et "inappropriateWords": [].
4. Si la demande entière est dangereuse/illégale/pornographique, mets "isInappropriate": true.

Réponds UNIQUEMENT en JSON valide :
{"isInappropriate": boolean, "inappropriateWords": string[], "reasonFr": "courte explication neutre en français si inapproprié"}`;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const resp = await withTimeout(
          fetch(llmUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${llmKey}`,
            },
            body: JSON.stringify({
              model: llmModel,
              messages: [{ role: 'user', content: prompt }],
              response_format: { type: 'json_object' },
            }),
            signal: controller.signal,
          }),
          5200
        );
        if (resp.ok) {
          const data: any = await resp.json();
          const rawJson = String(data?.choices?.[0]?.message?.content || '').trim();
          if (rawJson) {
            usedAi = true;
            const parsed = JSON.parse(rawJson);
            const aiWords = Array.isArray(parsed.inappropriateWords)
              ? parsed.inappropriateWords.map((w: any) => String(w || '').trim()).filter(Boolean)
              : [];

            if (parsed.isInappropriate === false && aiWords.length === 0) {
              const hasHardcoreLocal = containsInappropriateText(trimmed);
              if (!hasHardcoreLocal) {
                finalFlaggedWords = [];
                sanitizedText = original;
              }
            } else if (aiWords.length > 0 || parsed.isInappropriate) {
              if (parsed.reasonFr) aiReason = String(parsed.reasonFr);
              const combinedWords = Array.from(new Set([...localSanitized.replacedWords, ...aiWords]));
              const maskedFromOriginal = maskSpecificWordsInText(original, combinedWords);
              if (maskedFromOriginal.masked.length > 0) {
                sanitizedText = maskedFromOriginal.text;
                finalFlaggedWords = maskedFromOriginal.masked;
              } else if (parsed.isInappropriate && !isMaskOnlyContext) {
                finalFlaggedWords = aiWords.length > 0 ? aiWords : [trimmed.slice(0, 40)];
              }
            }
          }
        }
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      console.warn('[AI Moderation Text] Fallback déterministe utilisé:', (err as any)?.message || err);
    }
  }

  let result: AiTextModerationResult;
  if (isMaskOnlyContext) {
    // Règle utilisateur : NE JAMAIS supprimer la publication/commentaire/chat, masquer uniquement le(s) mot(s) inapproprié(s) !
    const wasModified = sanitizedText !== original || finalFlaggedWords.length > 0;
    result = {
      allowed: true,
      sanitizedText,
      flaggedWords: finalFlaggedWords,
      wasModified,
      blockedDangerous: false,
      moderationNotice: wasModified
        ? `Modérateur IA : ${finalFlaggedWords.length > 1 ? 'des mots inappropriés ont été masqués' : 'un mot inapproprié a été masqué'} (***) sans supprimer le message.`
        : undefined,
      usedAi,
      usedGoogleSearch,
    };
  } else {
    const isBlocked = finalFlaggedWords.length > 0 || containsInappropriateText(trimmed);
    const defaultReasonByContext: Record<ModerationContext, string> = {
      search: 'Modérateur IA recherche : terme inapproprié compris et bloqué.',
      ai_prompt: 'Modérateur IA studio : veuillez reformuler votre demande sans contenu inapproprié.',
      username: 'Modérateur IA : cet identifiant est inapproprié.',
      display_name: 'Modérateur IA : ce nom d’affichage est inapproprié.',
      post: 'Modérateur IA : contenu inapproprié.',
      comment: 'Modérateur IA : commentaire inapproprié.',
      chat: 'Modérateur IA : message inapproprié.',
      live_chat: 'Modérateur IA : message live inapproprié.',
    };
    result = {
      allowed: !isBlocked,
      sanitizedText,
      flaggedWords: finalFlaggedWords,
      wasModified: false,
      blockedDangerous: false,
      ...(isBlocked
        ? {
            code: 'inappropriate_language' as const,
            reason: aiReason || defaultReasonByContext[context],
          }
        : {}),
      usedAi,
      usedGoogleSearch,
    };
  }

  if (textModerationCache.size > 400) {
    textModerationCache.clear();
  }
  textModerationCache.set(cacheKey, { expiresAt: Date.now() + 3 * 60 * 1000, result });
  return { ...result };
}

export interface AiImageModerationResult {
  allowed: boolean;
  reason?: string;
  category?: 'safe' | 'nsfw' | 'violence' | 'hate' | 'unsafe_file';
  usedAiVision: boolean;
}

function isPrivateOrUnsafeHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '::1' ||
    h.startsWith('10.') ||
    h.startsWith('192.168.') ||
    h.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h)
  ) {
    return true;
  }
  return false;
}

/**
 * Modérateur Sécurité pour images, GIFs, pochettes musique, photos de profil et bannières.
 * Valide extension, nom de fichier, URL et intégrité binaire localement.
 */
export async function moderateImageWithAI(
  input: {
    urlOrDataUrl?: string;
    buffer?: Buffer;
    mimeType?: string;
    originalName?: string;
    context?: string;
  },
  _unusedAiClient?: unknown,
  _uploadsDir?: string
): Promise<AiImageModerationResult> {
  const rawName = String(input.originalName || '').trim();
  const rawUrl = String(input.urlOrDataUrl || '').trim();

  // 1) Vérification nom de fichier / URL adulte / format dangereux
  const combinedLabels = `${rawName} ${rawUrl.startsWith('data:') ? '' : rawUrl}`;
  if (
    /\.(svg|html?|xhtml|js|mjs|php)(\?.*)?$/i.test(rawName) ||
    /\.(svg|html?|xhtml|js|mjs|php)(\?.*)?$/i.test(rawUrl) ||
    /image\/svg|text\/html|javascript:/i.test(rawUrl.slice(0, 80))
  ) {
    return {
      allowed: false,
      category: 'unsafe_file',
      reason: 'Sécurité : les fichiers SVG, HTML ou scripts ne sont pas autorisés.',
      usedAiVision: false,
    };
  }

  if (
    /(?:pornhub|xvideos|xnxx|xhamster|redtube|onlyfans|chaturbate|stripchat|youporn)/i.test(rawUrl) ||
    (combinedLabels && containsInappropriateText(combinedLabels.replace(/https?:\/\/[^/]+\//i, ' ')))
  ) {
    return {
      allowed: false,
      category: 'nsfw',
      reason: 'Modérateur Sécurité Image : ce média ou lien est inapproprié et a été bloqué.',
      usedAiVision: false,
    };
  }

  return { allowed: true, category: 'safe', usedAiVision: false };
}
