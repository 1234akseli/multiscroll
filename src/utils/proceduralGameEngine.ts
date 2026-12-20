/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { PlayableGameConfig } from '../types/ai';
import { sound } from './audioEngine';
import { synthesizeBizarreConcept } from './fuzzyPrompt';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
  size: number;
}

export interface FlyingPumpkin {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  type: 'normal' | 'golden' | 'bomb';
  exploded: boolean;
  rot: number;
  rotSpeed: number;
}

export interface ProceduralGameState {
  frameCount: number;
  score: number;
  lives: number;
  isGameOver: boolean;
  floatingBanner: { text: string; timer: number; color: string } | null;
  particles: Particle[];

  // 1. PUMPKIN SLASHER (Explose des citrouilles en plein vol style Fruit Slasher)
  pumpkinSlasher: {
    pumpkins: FlyingPumpkin[];
    comboCount: number;
    comboTimer: number;
    slashArcs: { x: number; y: number; time: number }[];
  };

  // 2. CUISINE DU CHEF (Commandes restaurant, stations de cuisson & préparation)
  restaurantChef: {
    orderIndex: number;
    orders: {
      name: string;
      icon: string;
      steps: string[];
      stepIndex: number;
      timer: number;
      maxTimer: number;
    }[];
    heatGauge: number; // 0 to 100
    isCooking: boolean;
    heatDirection: number;
    station: 'grill' | 'prep' | 'bell';
    stars: number;
  };

  // 3. FOOTBALL PENALTY SHOOTOUT (Tirs au but, lucarnes & gardien réactif)
  penaltyShootout: {
    ballX: number;
    ballY: number;
    ballZ: number; // 0 (near) to 1 (goal net)
    ballVx: number;
    ballVy: number;
    isFlying: boolean;
    aimX: number;
    aimDir: number;
    keeperX: number;
    keeperVx: number;
    keeperDiving: 'left' | 'right' | 'none';
    netWobble: number;
    goals: number;
    shots: number;
  };

  // 4. BOXE RING COMBAT 1v1 (Adversaire, télégraphe de coups, esquive & K.O.)
  boxingDuel: {
    opponentHp: number;
    opponentMaxHp: number;
    opponentAction: 'idle' | 'windup_left' | 'windup_right' | 'punch' | 'stunned' | 'ko';
    opponentTimer: number;
    opponentGloveX: number;
    playerGuard: boolean;
    playerDodge: 'none' | 'left' | 'right';
    playerDodgeTimer: number;
    comboHits: number;
    knockouts: number;
  };

  // 5. COURSE F1 & AUTOROUTE NITRO
  f1Racing: {
    playerX: number;
    targetPlayerX: number;
    speedKmh: number;
    nitroTimer: number;
    opponents: { x: number; y: number; color: string; speed: number; label: string }[];
  };

  // 6. CASSE-BRIQUES ARCADE (Brick Breaker)
  brickBreaker: {
    paddleX: number;
    paddleW: number;
    ballX: number;
    ballY: number;
    ballVx: number;
    ballVy: number;
    bricks: { x: number; y: number; w: number; h: number; color: string; alive: boolean; pts: number }[];
  };

  // 7. GALAXY SPACE FIGHTER
  spaceShooter: {
    playerX: number;
    playerY: number;
    lasers: { x: number; y: number }[];
    aliens: { x: number; y: number; hp: number; color: string; vx: number }[];
  };

  // 8. RETRO SNAKE ARCADE
  snakeGame: {
    gridSize: number;
    snake: { x: number; y: number }[];
    dir: { x: number; y: number };
    nextDir: { x: number; y: number };
    food: { x: number; y: number; icon: string; pts: number };
    tickCounter: number;
    tickRate: number;
  };

  // 9. PAC-MAN LABYRINTHE (Grid Maze)
  gridMaze: {
    cellSize: number;
    playerGridX: number;
    playerGridY: number;
    dir: { x: number; y: number };
    nextDir: { x: number; y: number };
    mouthPhase: number;
    dots: { x: number; y: number; isPower: boolean; eaten: boolean }[];
    ghosts: {
      x: number;
      y: number;
      dir: { x: number; y: number };
      color: string;
      name: string;
      scaredTimer: number;
    }[];
  };

  // 10. 2D PLATFORMER (Mario style side-scroller)
  platformer: {
    playerX: number;
    playerY: number;
    vx: number;
    vy: number;
    isGrounded: boolean;
    facing: 'left' | 'right';
    cameraX: number;
    coins: { x: number; y: number; collected: boolean }[];
    blocks: { x: number; y: number; type: 'brick' | 'question'; hit: boolean }[];
    enemies: { x: number; y: number; vx: number; alive: boolean; squashTimer: number }[];
    flagX: number;
    flagReached: boolean;
  };

  // 11. COSMIC FLAPPY ODYSSEY
  flappyCosmic: {
    playerY: number;
    vy: number;
    gates: { x: number; gapY: number; gapH: number; passed: boolean }[];
    boostTimer: number;
  };

  // 8. UNIVERSAL PROCEDURAL ARCADE ENGINE (Toutes les idées hors du commun)
  customGeneric: {
    playerLane: number;
    playerX: number;
    playerY: number;
    targetPlayerX: number;
    jumpVy: number;
    isJumping: boolean;
    items: {
      id: number;
      x: number;
      y: number;
      vy: number;
      vx: number;
      label: string;
      icon: string;
      isHazard: boolean;
      color: string;
      size: number;
      points: number;
    }[];
    projectiles: {
      id: number;
      x: number;
      y: number;
      vy: number;
      icon: string;
      color: string;
    }[];
    actionTimer: number;
    subgenre: string;
    combo: number;
    theme: {
      playerIcon: string;
      playerLabel: string;
      actionIcon: string;
      actionName: string;
      projectileIcon: string;
      collectIcons: { icon: string; label: string; color: string; pts: number }[];
      hazardIcons: { icon: string; label: string; color: string }[];
      bgTheme: 'cyber' | 'space' | 'jungle' | 'dungeon' | 'ocean' | 'stadium' | 'sky';
    };
  };
}

export function resolveCustomGameTheme(config: Partial<PlayableGameConfig>) {
  const prompt = (config.playerPrompt || config.title || config.genre || '').toLowerCase();
  const pType = (config.playerType || '').toLowerCase();

  if (/skate|skater|planche|rampe|ollie/i.test(prompt) || pType === 'skater') {
    return {
      playerIcon: '🛹',
      playerLabel: 'Skater Pro 60 FPS',
      actionIcon: '🚀',
      actionName: 'Ollie & Grinds',
      projectileIcon: '🛹',
      collectIcons: [
        { icon: '⭐', label: 'Trick Star', color: '#facc15', pts: 40 },
        { icon: '💎', label: 'Gemme Urbaine', color: '#38bdf8', pts: 60 },
        { icon: '🏆', label: 'Trophée X-Games', color: '#fbbf24', pts: 100 },
      ],
      hazardIcons: [
        { icon: '🚧', label: 'Barrière Travaux', color: '#f97316' },
        { icon: '🛢️', label: 'Baril de Goudron', color: '#ef4444' },
        { icon: '🪨', label: 'Bouche d’égout', color: '#a8a29e' },
      ],
      bgTheme: 'cyber' as const,
    };
  }

  if (/samoura|ninja|katana|sabre|epee|épée/i.test(prompt) || pType === 'samurai' || pType === 'ninja') {
    return {
      playerIcon: '🥷',
      playerLabel: 'Samouraï Katana',
      actionIcon: '⚔️',
      actionName: 'Katana Slash Rafale',
      projectileIcon: '🗡️',
      collectIcons: [
        { icon: '🏮', label: 'Lanterne Sacrée', color: '#f87171', pts: 40 },
        { icon: '📜', label: 'Parchemin Shinobi', color: '#fde047', pts: 60 },
        { icon: '🌸', label: 'Fleur de Cerisier', color: '#f472b6', pts: 80 },
      ],
      hazardIcons: [
        { icon: '🎯', label: 'Flèche Empoisonnée', color: '#ef4444' },
        { icon: '💣', label: 'Bombe Fumigène', color: '#78716c' },
        { icon: '👹', label: 'Masque Démon Oni', color: '#dc2626' },
      ],
      bgTheme: 'dungeon' as const,
    };
  }

  if (/peche|pêche|poisson|ocean|océan|mer|sous-marin|harpon/i.test(prompt) || pType === 'submarine' || pType === 'fisher') {
    return {
      playerIcon: '🤿',
      playerLabel: 'Plongeur des Abysses',
      actionIcon: '⚓',
      actionName: 'Harpon Turbo Filet',
      projectileIcon: '🔱',
      collectIcons: [
        { icon: '🐟', label: 'Thon Doré', color: '#38bdf8', pts: 40 },
        { icon: '🦪', label: 'Perle Abyssale', color: '#e0e7ff', pts: 70 },
        { icon: '👑', label: 'Trésor Antique', color: '#facc15', pts: 120 },
      ],
      hazardIcons: [
        { icon: '💣', label: 'Mine Marine', color: '#ef4444' },
        { icon: '🪼', label: 'Méduse Électrique', color: '#c084fc' },
        { icon: '🦈', label: 'Requin Apex', color: '#64748b' },
      ],
      bgTheme: 'ocean' as const,
    };
  }

  if (/moustique|mouche|insecte|tapette|nuisible/i.test(prompt)) {
    return {
      playerIcon: '🪰',
      playerLabel: 'Chasseur de Moustiques',
      actionIcon: '⚡',
      actionName: 'Tapette Électrique Turbo',
      projectileIcon: '⚡',
      collectIcons: [
        { icon: '🦟', label: 'Moustique Écrasé', color: '#f43f5e', pts: 50 },
        { icon: '🍋', label: 'Bouclier Citronnelle', color: '#facc15', pts: 60 },
        { icon: '⭐', label: 'Anti-Piqûre Master', color: '#38bdf8', pts: 100 },
      ],
      hazardIcons: [
        { icon: '🐝', label: 'Guêpe Enragée', color: '#f59e0b' },
        { icon: '🦟', label: 'Essaim Piquant', color: '#dc2626' },
        { icon: '⚡', label: 'Court-Circuit', color: '#38bdf8' },
      ],
      bgTheme: 'jungle' as const,
    };
  }

  if (/zombie|survie|survival|tir|sniper|shooter|monstre|fusil|arme/i.test(prompt) || pType === 'shooter') {
    return {
      playerIcon: '🤠',
      playerLabel: 'Soldat Survie Élite',
      actionIcon: '💥',
      actionName: 'Salve Laser Perforante',
      projectileIcon: '⚡',
      collectIcons: [
        { icon: '🔋', label: 'Munitions Laser', color: '#22c55e', pts: 40 },
        { icon: '💊', label: 'Trousse de Soin', color: '#38bdf8', pts: 60 },
        { icon: '💎', label: 'Cellule Nucléaire', color: '#a855f7', pts: 90 },
      ],
      hazardIcons: [
        { icon: '🧟', label: 'Zombie Mutant', color: '#16a34a' },
        { icon: '👾', label: 'Créature Toxique', color: '#e11d48' },
        { icon: '☣️', label: 'Baril de Déchets', color: '#facc15' },
      ],
      bgTheme: 'cyber' as const,
    };
  }

  if (/fantome|fantôme|ghost|manoir|aspirateur|hante|hanté/i.test(prompt)) {
    return {
      playerIcon: '🔦',
      playerLabel: 'Ghost Hunter Pro',
      actionIcon: '🌀',
      actionName: 'Rayon Protons Aspirateur',
      projectileIcon: '🌀',
      collectIcons: [
        { icon: '🟢', label: 'Ectoplasme Lumineux', color: '#4ade80', pts: 50 },
        { icon: '💎', label: 'Amulette Sacrée', color: '#c084fc', pts: 70 },
        { icon: '⭐', label: 'Énergie Spirituelle', color: '#fde047', pts: 100 },
      ],
      hazardIcons: [
        { icon: '👻', label: 'Fantôme Frappeur', color: '#e0e7ff' },
        { icon: '👿', label: 'Poltergeist Maudit', color: '#ef4444' },
        { icon: '🪨', label: 'Vase Renversé', color: '#a855f7' },
      ],
      bgTheme: 'dungeon' as const,
    };
  }

  if (/pompier|feu|incendie|flamme|sauvetage|caserne/i.test(prompt) || pType === 'firefighter') {
    return {
      playerIcon: '👨‍🚒',
      playerLabel: 'Caporal Pompier',
      actionIcon: '💧',
      actionName: 'Canon à Eau Haute Pression',
      projectileIcon: '💦',
      collectIcons: [
        { icon: '💧', label: 'Citerne Eau', color: '#38bdf8', pts: 40 },
        { icon: '🆘', label: 'Civil Secouru', color: '#4ade80', pts: 80 },
        { icon: '🏅', label: 'Médaille d’Honneur', color: '#facc15', pts: 100 },
      ],
      hazardIcons: [
        { icon: '🔥', label: 'Brasier Déchaîné', color: '#f97316' },
        { icon: '🛢️', label: 'Citerne de Gaz', color: '#ef4444' },
        { icon: '💥', label: 'Fumée Épaisse', color: '#78716c' },
      ],
      bgTheme: 'dungeon' as const,
    };
  }

  if (/dino|jurassic|t-rex|trex|dinosaure/i.test(prompt) || pType === 'dino') {
    return {
      playerIcon: '🦖',
      playerLabel: 'T-Rex Jurassique',
      actionIcon: '🍖',
      actionName: 'Rugissement & Mâchoire T-Rex',
      projectileIcon: '💥',
      collectIcons: [
        { icon: '🍖', label: 'Steak Mastodonte', color: '#f87171', pts: 40 },
        { icon: '🦴', label: 'Fossile Précieux', color: '#fef08a', pts: 60 },
        { icon: '🥚', label: 'Œuf d’Or Vélociraptor', color: '#facc15', pts: 100 },
      ],
      hazardIcons: [
        { icon: '☄️', label: 'Météorite Incandescente', color: '#ef4444' },
        { icon: '🌋', label: 'Geyser de Lave', color: '#f97316' },
        { icon: '🪨', label: 'Éboulement Rocheux', color: '#78716c' },
      ],
      bgTheme: 'jungle' as const,
    };
  }

  if (/pirate|corsaire|tresor|trésor|navire|bateau|canon/i.test(prompt) || pType === 'pirate') {
    return {
      playerIcon: '🏴‍☠️',
      playerLabel: 'Pirate des 7 Mers',
      actionIcon: '💣',
      actionName: 'Bordée de Canons Pirates',
      projectileIcon: '💣',
      collectIcons: [
        { icon: '🪙', label: 'Pièce d’Or Espagnole', color: '#facc15', pts: 40 },
        { icon: '💎', label: 'Saphir des Caraïbes', color: '#38bdf8', pts: 70 },
        { icon: '👑', label: 'Trésor du Roi', color: '#fbbf24', pts: 120 },
      ],
      hazardIcons: [
        { icon: '💣', label: 'Tonneau de Poudre', color: '#ef4444' },
        { icon: '🪨', label: 'Récif Tranchant', color: '#78716c' },
        { icon: '🐙', label: 'Tentacule Monstre', color: '#a855f7' },
      ],
      bgTheme: 'ocean' as const,
    };
  }

  if (/tennis|raquette|balle|wimbledon|roland|court/i.test(prompt) || pType === 'tennis') {
    return {
      playerIcon: '🎾',
      playerLabel: 'Champion Smash Court',
      actionIcon: '🎾',
      actionName: 'Smash Volée Gagnante',
      projectileIcon: '🎾',
      collectIcons: [
        { icon: '🎾', label: 'Service Ace', color: '#a3e635', pts: 40 },
        { icon: '🏆', label: 'Coupe du Grand Chelem', color: '#facc15', pts: 80 },
        { icon: '⭐', label: 'Balle de Match', color: '#38bdf8', pts: 100 },
      ],
      hazardIcons: [
        { icon: '❌', label: 'Hors Ligne', color: '#ef4444' },
        { icon: '⚠️', label: 'Filet Encombré', color: '#f59e0b' },
        { icon: '💨', label: 'Rafale Opposée', color: '#94a3b8' },
      ],
      bgTheme: 'stadium' as const,
    };
  }

  if (/avion|vol|voler|jet|pilote|ciel|oiseau/i.test(prompt) || pType === 'plane') {
    return {
      playerIcon: '✈️',
      playerLabel: 'Chasseur Aérien 60 FPS',
      actionIcon: '🚀',
      actionName: 'Postcombustion Supersonique',
      projectileIcon: '⚡',
      collectIcons: [
        { icon: '⭐', label: 'Étoile Céleste', color: '#facc15', pts: 40 },
        { icon: '⛽', label: 'Kérosène Haute Performance', color: '#38bdf8', pts: 60 },
        { icon: '🟡', label: 'Portail de Voltige', color: '#fbbf24', pts: 80 },
      ],
      hazardIcons: [
        { icon: '⚡', label: 'Éclair d’Orage', color: '#eab308' },
        { icon: '🚀', label: 'Missile Thermique', color: '#ef4444' },
        { icon: '🦅', label: 'Oiseau Rapace', color: '#94a3b8' },
      ],
      bgTheme: 'sky' as const,
    };
  }

  if (/espace|galaxie|cosmos|vaisseau|etoile|étoile/i.test(prompt) || pType === 'astronaut') {
    return {
      playerIcon: '🚀',
      playerLabel: 'Vaisseau Spatial V-60',
      actionIcon: '💥',
      actionName: 'Tir Plasma Photon',
      projectileIcon: '💥',
      collectIcons: [
        { icon: '✨', label: 'Poussière d’Étoile', color: '#fef08a', pts: 40 },
        { icon: '💎', label: 'Cristal Stellaire', color: '#c084fc', pts: 70 },
        { icon: '🛸', label: 'Sonde de Recherches', color: '#38bdf8', pts: 100 },
      ],
      hazardIcons: [
        { icon: '🪨', label: 'Météorite Énorme', color: '#78716c' },
        { icon: '☄️', label: 'Comète Rapide', color: '#f97316' },
        { icon: '👾', label: 'Drone Ennemi', color: '#ef4444' },
      ],
      bgTheme: 'space' as const,
    };
  }

  // Universal semantic & seeded synthesis for ANY bizarre or uncommon prompt
  const concept = synthesizeBizarreConcept(config.playerPrompt || config.title || '', config.gameSeed || 0);
  const bgThemes: Array<'sky' | 'space' | 'cyber' | 'ocean' | 'jungle' | 'stadium'> = ['cyber', 'space', 'ocean', 'jungle', 'sky'];
  const bgTheme: 'sky' | 'space' | 'cyber' | 'ocean' | 'jungle' | 'stadium' =
    concept.family === 'aquatic_tentacle'
      ? 'ocean'
      : concept.family === 'plant_fungi' || concept.family === 'animal_quirky'
      ? 'jungle'
      : concept.family === 'cosmic_surreal'
      ? 'space'
      : bgThemes[Math.abs(Math.floor(config.gameSeed || 0)) % bgThemes.length];

  return {
    playerIcon: concept.heroEmoji,
    playerLabel: config.title || concept.heroLabel,
    actionIcon: concept.weaponEmoji,
    actionName: config.actionLabel || `Action ${concept.heroLabel}`,
    projectileIcon: concept.weaponEmoji,
    collectIcons: [
      { icon: concept.collectTriplet[0].icon, label: concept.collectTriplet[0].label, color: concept.accentHex, pts: 40 },
      { icon: concept.collectTriplet[1].icon, label: concept.collectTriplet[1].label, color: concept.secondaryHex, pts: 65 },
      { icon: concept.collectTriplet[2].icon, label: concept.collectTriplet[2].label, color: '#facc15', pts: 100 },
    ],
    hazardIcons: [
      { icon: concept.hazardTriplet[0].icon, label: concept.hazardTriplet[0].label, color: '#ef4444' },
      { icon: concept.hazardTriplet[1].icon, label: concept.hazardTriplet[1].label, color: concept.secondaryHex },
      { icon: concept.hazardTriplet[2].icon, label: concept.hazardTriplet[2].label, color: '#f59e0b' },
    ],
    bgTheme,
  };
}

export function initProceduralGameState(
  config: PlayableGameConfig,
  canvasWidth: number = 320,
  canvasHeight: number = 360
): ProceduralGameState {
  const pType = config.playerType || 'chef';
  const customTheme = resolveCustomGameTheme(config);

  const seedNum =
    typeof config.gameSeed === 'number' && Number.isFinite(config.gameSeed)
      ? Math.abs(Math.floor(config.gameSeed))
      : Array.from(String(config.title || 'ms') + String(config.playerPrompt || '')).reduce(
          (acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0,
          7
        );
  const seedShift = (seedNum + (config.isRemix ? 3 : 0)) % 5;
  const speedMul = 0.92 + ((seedNum % 25) / 100);

  // Generate initial brick breaker matrix if relevant
  const initialBricks: ProceduralGameState['brickBreaker']['bricks'] = [];
  const baseBrickColors = ['#f43f5e', '#f59e0b', '#10b981', '#06b6d4', '#8b5cf6'];
  const brickColors = baseBrickColors.map((_, idx) => baseBrickColors[(idx + seedShift) % baseBrickColors.length]);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 6; c++) {
      initialBricks.push({
        x: 20 + c * 48,
        y: 40 + r * 18,
        w: 42,
        h: 14,
        color: brickColors[r % brickColors.length],
        alive: true,
        pts: 25 * (4 - r),
      });
    }
  }

  return {
    frameCount: 0,
    score: 0,
    lives: 3,
    isGameOver: false,
    floatingBanner: null,
    particles: [],

    pumpkinSlasher: {
      pumpkins: [],
      comboCount: 0,
      comboTimer: 0,
      slashArcs: [],
    },

    restaurantChef: {
      orderIndex: seedShift % 3,
      orders: [
        {
          name: '🍔 Double Cheese Burger',
          icon: '🍔',
          steps: ['🥩 Griller Steak', '🧀 Ajouter Fromage', '🛎️ Servir Comptoir'],
          stepIndex: 0,
          timer: 450,
          maxTimer: 450,
        },
        {
          name: '🍕 Pizza Napoli Mozza',
          icon: '🍕',
          steps: ['🫓 Cuire Pâte au Four', '🍅 Napper Sauce Tomate', '🛎️ Servir Comptoir'],
          stepIndex: 0,
          timer: 420,
          maxTimer: 420,
        },
        {
          name: '🍣 Plateau Nigiri Saumon',
          icon: '🍣',
          steps: ['🍚 Préparer Riz Vinaigré', '🐟 Découper Saumon', '🛎️ Servir Comptoir'],
          stepIndex: 0,
          timer: 390,
          maxTimer: 390,
        },
      ],
      heatGauge: 10,
      isCooking: false,
      heatDirection: 1.5 * speedMul,
      station: 'grill',
      stars: 3,
    },

    penaltyShootout: {
      ballX: canvasWidth / 2,
      ballY: canvasHeight - 55,
      ballZ: 0,
      ballVx: 0,
      ballVy: 0,
      isFlying: false,
      aimX: canvasWidth / 2,
      aimDir: 2.2 * speedMul,
      keeperX: canvasWidth / 2,
      keeperVx: 2.0 * speedMul,
      keeperDiving: 'none',
      netWobble: 0,
      goals: 0,
      shots: 0,
    },

    boxingDuel: {
      opponentHp: 100,
      opponentMaxHp: 100,
      opponentAction: 'idle',
      opponentTimer: 60,
      opponentGloveX: canvasWidth / 2,
      playerGuard: false,
      playerDodge: 'none',
      playerDodgeTimer: 0,
      comboHits: 0,
      knockouts: 0,
    },

    f1Racing: {
      playerX: canvasWidth / 2,
      targetPlayerX: canvasWidth / 2,
      speedKmh: Math.round(235 * speedMul),
      nitroTimer: 0,
      opponents: [],
    },

    brickBreaker: {
      paddleX: canvasWidth / 2 - 35,
      paddleW: 70,
      ballX: canvasWidth / 2,
      ballY: canvasHeight - 70,
      ballVx: (seedShift % 2 === 0 ? 3.2 : -3.2) * speedMul,
      ballVy: -3.5 * speedMul,
      bricks: initialBricks,
    },

    spaceShooter: {
      playerX: canvasWidth / 2,
      playerY: canvasHeight - 65,
      lasers: [],
      aliens: [
        { x: canvasWidth * 0.2, y: 40, hp: 1, color: brickColors[0], vx: 1.5 * speedMul },
        { x: canvasWidth * 0.4, y: 40, hp: 1, color: brickColors[1], vx: 1.5 * speedMul },
        { x: canvasWidth * 0.6, y: 40, hp: 1, color: brickColors[2], vx: 1.5 * speedMul },
        { x: canvasWidth * 0.8, y: 40, hp: 1, color: brickColors[3], vx: 1.5 * speedMul },
        { x: canvasWidth * 0.3, y: 70, hp: 2, color: brickColors[4], vx: -1.5 * speedMul },
        { x: canvasWidth * 0.5, y: 70, hp: 2, color: brickColors[0], vx: -1.5 * speedMul },
        { x: canvasWidth * 0.7, y: 70, hp: 2, color: brickColors[1], vx: -1.5 * speedMul },
      ],
    },

    snakeGame: {
      gridSize: 18,
      snake: [
        { x: 9, y: 9 },
        { x: 8, y: 9 },
        { x: 7, y: 9 },
      ],
      dir: { x: 1, y: 0 },
      nextDir: { x: 1, y: 0 },
      food: { x: 12 + (seedShift % 4), y: 6 + (seedShift % 6), icon: '🍎', pts: 50 },
      tickCounter: 0,
      tickRate: Math.max(6, Math.round(8 / speedMul)),
    },

    gridMaze: {
      cellSize: 20,
      playerGridX: 8,
      playerGridY: 8,
      dir: { x: 0, y: 0 },
      nextDir: { x: 0, y: 0 },
      mouthPhase: 0,
      dots: Array.from({ length: 36 }).map((_, i) => ({
        x: 2 + (i % 7) * 2,
        y: 2 + Math.floor(i / 7) * 3,
        isPower: i % 9 === 0,
        eaten: false,
      })),
      ghosts: [
        { x: 3, y: 3, dir: { x: 1, y: 0 }, color: '#ef4444', name: 'Blinky', scaredTimer: 0 },
        { x: 12, y: 3, dir: { x: -1, y: 0 }, color: '#ec4899', name: 'Pinky', scaredTimer: 0 },
        { x: 3, y: 12, dir: { x: 0, y: -1 }, color: '#06b6d4', name: 'Inky', scaredTimer: 0 },
        { x: 12, y: 12, dir: { x: 0, y: 1 }, color: '#f97316', name: 'Clyde', scaredTimer: 0 },
      ],
    },

    platformer: {
      playerX: 60,
      playerY: canvasHeight - 80,
      vx: 0,
      vy: 0,
      isGrounded: true,
      facing: 'right',
      cameraX: 0,
      coins: [
        { x: 140, y: canvasHeight - 110, collected: false },
        { x: 180, y: canvasHeight - 110, collected: false },
        { x: 260, y: canvasHeight - 140, collected: false },
        { x: 300, y: canvasHeight - 140, collected: false },
        { x: 420, y: canvasHeight - 110, collected: false },
        { x: 460, y: canvasHeight - 110, collected: false },
        { x: 580, y: canvasHeight - 130, collected: false },
      ],
      blocks: [
        { x: 130, y: canvasHeight - 100, type: 'brick', hit: false },
        { x: 170, y: canvasHeight - 100, type: 'question', hit: false },
        { x: 250, y: canvasHeight - 130, type: 'question', hit: false },
        { x: 290, y: canvasHeight - 130, type: 'brick', hit: false },
        { x: 410, y: canvasHeight - 100, type: 'question', hit: false },
      ],
      enemies: [
        { x: 220, y: canvasHeight - 65, vx: -1.2, alive: true, squashTimer: 0 },
        { x: 380, y: canvasHeight - 65, vx: -1.4, alive: true, squashTimer: 0 },
        { x: 530, y: canvasHeight - 65, vx: -1.5, alive: true, squashTimer: 0 },
      ],
      flagX: 680,
      flagReached: false,
    },

    flappyCosmic: {
      playerY: canvasHeight / 2,
      vy: 0,
      gates: [
        { x: canvasWidth + 40, gapY: canvasHeight / 2 - 40, gapH: 95, passed: false },
        { x: canvasWidth + 210, gapY: canvasHeight / 2 - 70, gapH: 95, passed: false },
        { x: canvasWidth + 380, gapY: canvasHeight / 2 - 20, gapH: 95, passed: false },
      ],
      boostTimer: 0,
    },

    customGeneric: {
      playerLane: 1,
      playerX: canvasWidth / 2,
      playerY: canvasHeight - 85,
      targetPlayerX: canvasWidth / 2,
      jumpVy: 0,
      isJumping: false,
      items: [],
      projectiles: [],
      actionTimer: 0,
      subgenre: pType,
      combo: 0,
      theme: customTheme,
    },
  };
}

/**
 * Resolves the genuine engine type to run: never force games into runner!
 */
export function resolveEngineType(config: Partial<PlayableGameConfig>): 'snake' | 'grid_maze' | 'platformer' | 'space_shooter' | 'flappy' | 'brick_breaker' | 'boxing' | 'slasher' | 'penalty' | 'chef' | 'racing' | 'runner' {
  if (config.engineType && typeof config.engineType === 'string') {
    const et = config.engineType.toLowerCase();
    if (['snake', 'grid_maze', 'platformer', 'space_shooter', 'flappy', 'brick_breaker', 'boxing', 'slasher', 'penalty', 'chef', 'racing', 'runner'].includes(et)) {
      return et as any;
    }
  }

  const prompt = `${config.playerPrompt || ''} ${config.title || ''} ${config.genre || ''} ${config.playerType || ''}`.toLowerCase();

  if (/snake|serpent|anaconda|cobra|mamba|ver|worm/i.test(prompt)) return 'snake';
  if (/pacman|pac-man|labyrinthe|maze|fantome|fantôme/i.test(prompt)) return 'grid_maze';
  if (/mario|sonic|plateforme|platform|sauter|goomba/i.test(prompt)) return 'platformer';
  if (/shoot|alien|vaisseau|galaga|invader|spatial/i.test(prompt)) return 'space_shooter';
  if (/flappy|oiseau|bird|voler|gravité|impulsion/i.test(prompt)) return 'flappy';
  if (/pong|brique|casse|arkanoid|raquette/i.test(prompt)) return 'brick_breaker';
  if (/boxe|punch|ring|uppercut|combat|ko|k\.o\./i.test(prompt)) return 'boxing';
  if (/citrouille|pumpkin|fruit|ninja|slash|katana|sabre|tranch/i.test(prompt)) return 'slasher';
  if (/foot|soccer|penalty|tir au but|gardien|lucarne/i.test(prompt)) return 'penalty';
  if (/cuisin|chef|burger|pizza|resto|steak|recett/i.test(prompt)) return 'chef';
  if (/course|f1|voiture|nitro|vitesse|drift|circuit/i.test(prompt)) return 'racing';
  return 'runner';
}

/**
 * Handles action / movement / direct tap at screen coordinate
 */
export function handleProceduralAction(
  state: ProceduralGameState,
  config: PlayableGameConfig,
  action: 'left' | 'right' | 'up' | 'down' | 'action' | 'jump' | 'guard' | 'tap',
  onScoreAdd?: (pts: number) => void,
  touchPos?: { x: number; y: number }
): void {
  if (state.isGameOver) return;

  const engine = resolveEngineType(config);

  // --- A. RETRO SNAKE ARCADE ACTION ---
  if (engine === 'snake') {
    const s = state.snakeGame;
    if (action === 'up' && s.dir.y !== 1) {
      s.nextDir = { x: 0, y: -1 };
      sound.playSFX('laser');
    } else if (action === 'down' && s.dir.y !== -1) {
      s.nextDir = { x: 0, y: 1 };
      sound.playSFX('laser');
    } else if (action === 'left' && s.dir.x !== 1) {
      s.nextDir = { x: -1, y: 0 };
      sound.playSFX('laser');
    } else if (action === 'right' && s.dir.x !== -1) {
      s.nextDir = { x: 1, y: 0 };
      sound.playSFX('laser');
    } else if (action === 'action' || action === 'tap') {
      // Direct turn based on tap quadrant or speed boost
      if (touchPos) {
        const head = s.snake[0];
        const cellSize = 320 / s.gridSize;
        const headScreenX = head.x * cellSize + cellSize / 2;
        const headScreenY = head.y * cellSize + cellSize / 2;
        const dx = touchPos.x - headScreenX;
        const dy = touchPos.y - headScreenY;
        if (Math.abs(dx) > Math.abs(dy)) {
          if (dx > 0 && s.dir.x !== -1) s.nextDir = { x: 1, y: 0 };
          else if (dx < 0 && s.dir.x !== 1) s.nextDir = { x: -1, y: 0 };
        } else {
          if (dy > 0 && s.dir.y !== -1) s.nextDir = { x: 0, y: 1 };
          else if (dy < 0 && s.dir.y !== 1) s.nextDir = { x: 0, y: -1 };
        }
      }
      sound.playSFX('coin');
    }
    return;
  }

  // --- B. PAC-MAN LABYRINTHE ACTION ---
  if (engine === 'grid_maze') {
    const gm = state.gridMaze;
    if (action === 'up') gm.nextDir = { x: 0, y: -1 };
    else if (action === 'down') gm.nextDir = { x: 0, y: 1 };
    else if (action === 'left') gm.nextDir = { x: -1, y: 0 };
    else if (action === 'right') gm.nextDir = { x: 1, y: 0 };
    else if (action === 'action' || action === 'tap') {
      if (touchPos) {
        const cellSize = gm.cellSize;
        const px = gm.playerGridX * cellSize;
        const py = gm.playerGridY * cellSize;
        if (Math.abs(touchPos.x - px) > Math.abs(touchPos.y - py)) {
          gm.nextDir = touchPos.x > px ? { x: 1, y: 0 } : { x: -1, y: 0 };
        } else {
          gm.nextDir = touchPos.y > py ? { x: 0, y: 1 } : { x: 0, y: -1 };
        }
      }
    }
    sound.playSFX('laser');
    return;
  }

  // --- C. 2D PLATFORMER ACTION ---
  if (engine === 'platformer') {
    const pl = state.platformer;
    if (action === 'left') {
      pl.vx = -4.5;
      pl.facing = 'left';
    } else if (action === 'right') {
      pl.vx = 4.5;
      pl.facing = 'right';
    } else if (action === 'jump' || action === 'up') {
      if (pl.isGrounded) {
        pl.vy = -11.5;
        pl.isGrounded = false;
        sound.playSFX('laser');
      }
    } else if (action === 'action' || action === 'tap') {
      if (pl.isGrounded) {
        pl.vy = -11.5;
        pl.isGrounded = false;
        sound.playSFX('laser');
      } else {
        pl.vx = pl.facing === 'right' ? 6 : -6;
        sound.playSFX('coin');
      }
    }
    return;
  }

  // --- D. GALAXY SPACE FIGHTER ACTION ---
  if (engine === 'space_shooter') {
    const ss = state.spaceShooter;
    if (action === 'left') {
      ss.playerX = Math.max(25, ss.playerX - 30);
      sound.playSFX('laser');
    } else if (action === 'right') {
      ss.playerX = Math.min(295, ss.playerX + 30);
      sound.playSFX('laser');
    } else if (action === 'action' || action === 'tap' || action === 'up' || action === 'jump') {
      if (touchPos) {
        ss.playerX = Math.max(25, Math.min(295, touchPos.x));
      }
      ss.lasers.push({ x: ss.playerX, y: ss.playerY - 20 });
      sound.playSFX('laser');
    }
    return;
  }

  // --- E. COSMIC FLAPPY ODYSSEY ACTION ---
  if (engine === 'flappy') {
    const fl = state.flappyCosmic;
    fl.vy = -6.2;
    fl.boostTimer = 15;
    sound.playSFX('laser');
    return;
  }

  // --- 1. PUMPKIN SLASHER ACTION ---
  if (engine === 'slasher') {
    sound.playSFX('laser');
    let hitCount = 0;
    const targetX = touchPos ? touchPos.x : 160;
    const targetY = touchPos ? touchPos.y : 180;

    state.pumpkinSlasher.slashArcs.push({ x: targetX, y: targetY, time: 14 });

    for (let i = state.pumpkinSlasher.pumpkins.length - 1; i >= 0; i--) {
      const p = state.pumpkinSlasher.pumpkins[i];
      const dist = touchPos
        ? Math.hypot(p.x - touchPos.x, p.y - touchPos.y)
        : Math.hypot(p.x - 160, p.y - 180);

      // Slicing proximity
      if (dist < p.radius + (touchPos ? 35 : 70)) {
        if (p.type === 'bomb') {
          // Hit skull bomb!
          sound.playSFX('wasted');
          state.lives--;
          state.floatingBanner = {
            text: '💀 BOMBE EXPLOSÉE ! -1 VIE',
            timer: 45,
            color: '#ef4444',
          };
          state.pumpkinSlasher.pumpkins.splice(i, 1);
          if (state.lives <= 0) {
            state.isGameOver = true;
          }
          return;
        }

        // Explode pumpkin into fireworks of orange seeds & particles!
        p.exploded = true;
        hitCount++;
        sound.playSFX('headshot');
        const pts = p.type === 'golden' ? 120 : 50;
        state.score += pts;
        if (onScoreAdd) onScoreAdd(pts);

        // Exploding particle blast
        for (let pt = 0; pt < 22; pt++) {
          state.particles.push({
            x: p.x,
            y: p.y,
            vx: (Math.random() - 0.5) * 10,
            vy: (Math.random() - 0.5) * 10 - 2,
            color: p.type === 'golden' ? '#fbbf24' : Math.random() > 0.4 ? '#f97316' : '#ea580c',
            life: 25,
            maxLife: 25,
            size: Math.random() * 4 + 2,
          });
        }

        state.pumpkinSlasher.pumpkins.splice(i, 1);
      }
    }

    if (hitCount > 0) {
      state.pumpkinSlasher.comboCount += hitCount;
      state.pumpkinSlasher.comboTimer = 40;
      const combo = state.pumpkinSlasher.comboCount;
      state.floatingBanner = {
        text: combo > 1 ? `🔥 COMBO x${combo} CITROUILLES ÉCLATÉES !` : '🎃 BOOM ! CITROUILLE EXPLOSÉE ! +50 PTS',
        timer: 35,
        color: '#f97316',
      };
    }
    return;
  }

  // --- 2. PENALTY SHOOTOUT ACTION ---
  if (engine === 'penalty') {
    const pen = state.penaltyShootout;
    if (action === 'left') {
      pen.aimX = Math.max(50, pen.aimX - 25);
      sound.playSFX('laser');
    } else if (action === 'right') {
      pen.aimX = Math.min(270, pen.aimX + 25);
      sound.playSFX('laser');
    } else if (action === 'action' || action === 'tap' || action === 'jump') {
      if (!pen.isFlying) {
        if (touchPos) {
          pen.aimX = Math.max(50, Math.min(270, touchPos.x));
        }
        pen.isFlying = true;
        pen.shots++;
        pen.ballZ = 0;
        pen.ballVx = (pen.aimX - pen.ballX) * 0.055;
        pen.ballVy = -8.5;
        sound.playSFX('laser');

        // Goalkeeper reaction dive
        pen.keeperDiving = pen.aimX < 130 ? 'left' : pen.aimX > 190 ? 'right' : 'none';
      }
    }
    return;
  }

  // --- 3. RESTAURANT CHEF ACTION ---
  if (engine === 'chef') {
    const chef = state.restaurantChef;
    const curOrder = chef.orders[chef.orderIndex];

    if (action === 'left') {
      chef.station = 'grill';
      sound.playSFX('laser');
    } else if (action === 'right') {
      chef.station = 'bell';
      sound.playSFX('laser');
    } else if (action === 'action' || action === 'tap') {
      // Step-by-step cooking execution
      if (curOrder.stepIndex === 0) {
        // Step 1: Cook on grill (tap when heat needle is in green zone 50-80)
        if (chef.heatGauge >= 45 && chef.heatGauge <= 85) {
          sound.playSFX('coin');
          curOrder.stepIndex = 1;
          state.score += 40;
          if (onScoreAdd) onScoreAdd(40);
          state.floatingBanner = {
            text: '🥩 CUISSON PARFAITE À POINT ! ÉTAPE 1 VALIDÉE',
            timer: 35,
            color: '#10b981',
          };
        } else {
          sound.playSFX('laser');
          state.floatingBanner = {
            text: '⚠️ VIANDE PAS ASSEZ CUITE ! VISE LA ZONE VERTE',
            timer: 30,
            color: '#f59e0b',
          };
        }
      } else if (curOrder.stepIndex === 1) {
        // Step 2: Prep & Assemble garnish
        sound.playSFX('coin');
        curOrder.stepIndex = 2;
        state.score += 40;
        if (onScoreAdd) onScoreAdd(40);
        state.floatingBanner = {
          text: '🧀 GARNITURE GOURMET ASSEMBLÉE ! SONNE LE COMPTOIR',
          timer: 35,
          color: '#38bdf8',
        };
      } else if (curOrder.stepIndex === 2) {
        // Step 3: Ring Bell & Serve!
        sound.playSFX('levelup');
        state.score += 120;
        if (onScoreAdd) onScoreAdd(120);
        state.floatingBanner = {
          text: `⭐ PLAT LIVRÉ ! SERVICE 3 ÉTOILES MICHELIN ! +120 PTS`,
          timer: 50,
          color: '#fbbf24',
        };
        // Move to next order
        chef.orderIndex = (chef.orderIndex + 1) % chef.orders.length;
        const nextOrder = chef.orders[chef.orderIndex];
        nextOrder.stepIndex = 0;
        nextOrder.timer = nextOrder.maxTimer;
        chef.heatGauge = 15;
      }
    }
    return;
  }

  // --- 4. BOXING DUEL ACTION ---
  if (engine === 'boxing') {
    const b = state.boxingDuel;
    if (action === 'left') {
      // Dodge Left or Left Jab
      if (b.opponentAction === 'windup_right' || b.opponentAction === 'windup_left') {
        b.playerDodge = 'left';
        b.playerDodgeTimer = 25;
        sound.playSFX('laser');
        state.floatingBanner = { text: '💨 ESQUIVE PARFAITE ! CONTRE-ATTAQUE !', timer: 30, color: '#06b6d4' };
      } else {
        // Left Punch
        sound.playSFX('headshot');
        b.opponentHp -= 20;
        state.score += 30;
        if (onScoreAdd) onScoreAdd(30);
        state.floatingBanner = { text: '👊 CROCHET DU GAUCHE ! -20 HP', timer: 25, color: '#f59e0b' };
      }
    } else if (action === 'right') {
      // Right Uppercut
      sound.playSFX('headshot');
      b.opponentHp -= 25;
      state.score += 35;
      if (onScoreAdd) onScoreAdd(35);
      state.floatingBanner = { text: '🥊 UPPERCUT SURPUISSANT ! -25 HP', timer: 25, color: '#ef4444' };
    } else if (action === 'action' || action === 'guard' || action === 'tap') {
      // Guard / Block
      b.playerGuard = true;
      sound.playSFX('coin');
      state.floatingBanner = { text: '🛡️ GARDE HAUTE ACTIVE !', timer: 25, color: '#38bdf8' };
      setTimeout(() => { b.playerGuard = false; }, 800);
    }

    if (b.opponentHp <= 0) {
      sound.playSFX('levelup');
      b.knockouts++;
      state.score += 250;
      if (onScoreAdd) onScoreAdd(250);
      state.floatingBanner = { text: '🏆 K.O. TECHNIQUE ! ADVERSAIRE TERRASSÉ ! +250 PTS', timer: 65, color: '#10b981' };
      b.opponentHp = 100;
      b.opponentAction = 'idle';
    }
    return;
  }

  // --- 5. F1 RACING ACTION ---
  if (engine === 'racing') {
    const f1 = state.f1Racing;
    if (action === 'left') {
      f1.targetPlayerX = Math.max(50, f1.targetPlayerX - 45);
      sound.playSFX('laser');
    } else if (action === 'right') {
      f1.targetPlayerX = Math.min(270, f1.targetPlayerX + 45);
      sound.playSFX('laser');
    } else if (action === 'action' || action === 'tap' || action === 'jump') {
      f1.nitroTimer = 45;
      f1.speedKmh = 380;
      sound.playSFX('levelup');
      state.score += 40;
      if (onScoreAdd) onScoreAdd(40);
      state.floatingBanner = { text: '🔥 NITRO BOOST 380 KM/H ! VITESSE MAX', timer: 35, color: '#06b6d4' };
    }
    return;
  }

  // --- 6. BRICK BREAKER ACTION ---
  if (engine === 'brick_breaker') {
    const bb = state.brickBreaker;
    if (action === 'left') {
      bb.paddleX = Math.max(10, bb.paddleX - 35);
      sound.playSFX('laser');
    } else if (action === 'right') {
      bb.paddleX = Math.min(320 - bb.paddleW - 10, bb.paddleX + 35);
      sound.playSFX('laser');
    } else if (action === 'action' || action === 'tap') {
      if (touchPos) {
        bb.paddleX = Math.max(10, Math.min(320 - bb.paddleW - 10, touchPos.x - bb.paddleW / 2));
      }
    }
    return;
  }

  // --- 7. UNIVERSAL PROCEDURAL ARCADE ENGINE (Toutes les idées hors du commun) ---
  const cg = state.customGeneric;
  const laneX = [320 * 0.22, 320 * 0.5, 320 * 0.78];

  if (action === 'left') {
    cg.playerLane = Math.max(0, cg.playerLane - 1);
    cg.targetPlayerX = laneX[cg.playerLane];
    sound.playSFX('laser');
  } else if (action === 'right') {
    cg.playerLane = Math.min(2, cg.playerLane + 1);
    cg.targetPlayerX = laneX[cg.playerLane];
    sound.playSFX('laser');
  } else if (action === 'action' || action === 'jump' || action === 'up') {
    cg.actionTimer = 22;
    sound.playSFX('headshot');

    // Trigger leap jump if grounded
    if (!cg.isJumping) {
      cg.isJumping = true;
      cg.jumpVy = -9;
    }

    // Fire themed projectile shooting forward
    cg.projectiles.push({
      id: Date.now() + Math.random(),
      x: cg.playerX,
      y: cg.playerY - 24,
      vy: -9.5,
      icon: cg.theme.projectileIcon,
      color: config.playerColor || '#38bdf8',
    });

    // Instant blast in player lane proximity
    for (let i = cg.items.length - 1; i >= 0; i--) {
      const it = cg.items[i];
      if (Math.abs(it.x - cg.playerX) < 45 && it.y < cg.playerY && it.y > cg.playerY - 160) {
        if (it.isHazard) {
          // Destroy hazard
          sound.playSFX('headshot');
          state.score += 50;
          if (onScoreAdd) onScoreAdd(50);
          cg.combo++;
          for (let p = 0; p < 16; p++) {
            state.particles.push({
              x: it.x,
              y: it.y,
              vx: (Math.random() - 0.5) * 8,
              vy: (Math.random() - 0.5) * 8,
              color: it.color,
              life: 20,
              maxLife: 20,
              size: 4,
            });
          }
          cg.items.splice(i, 1);
          state.floatingBanner = {
            text: `💥 ${it.label.toUpperCase()} DÉTRUIT ! +50 PTS`,
            timer: 35,
            color: '#10b981',
          };
        } else {
          // Collect item
          sound.playSFX('coin');
          state.score += it.points;
          if (onScoreAdd) onScoreAdd(it.points);
          cg.combo++;
          cg.items.splice(i, 1);
          state.floatingBanner = {
            text: `✨ +${it.points} PTS ${it.label.toUpperCase()}`,
            timer: 30,
            color: it.color,
          };
        }
      }
    }
  } else if (action === 'tap') {
    if (touchPos) {
      // Check direct touch on any falling entity
      let tappedItem = false;
      for (let i = cg.items.length - 1; i >= 0; i--) {
        const it = cg.items[i];
        if (Math.hypot(it.x - touchPos.x, it.y - touchPos.y) < 45) {
          tappedItem = true;
          if (it.isHazard) {
            sound.playSFX('headshot');
            state.score += 50;
            if (onScoreAdd) onScoreAdd(50);
            cg.combo++;
            for (let p = 0; p < 16; p++) {
              state.particles.push({
                x: it.x,
                y: it.y,
                vx: (Math.random() - 0.5) * 8,
                vy: (Math.random() - 0.5) * 8,
                color: it.color,
                life: 20,
                maxLife: 20,
                size: 4,
              });
            }
            cg.items.splice(i, 1);
            state.floatingBanner = {
              text: `💥 CLIC PRÉCIS ! ${it.label.toUpperCase()} DÉTRUIT +50 PTS`,
              timer: 35,
              color: '#10b981',
            };
          } else {
            sound.playSFX('coin');
            state.score += it.points;
            if (onScoreAdd) onScoreAdd(it.points);
            cg.combo++;
            cg.items.splice(i, 1);
            state.floatingBanner = {
              text: `✨ +${it.points} PTS ${it.label.toUpperCase()}`,
              timer: 30,
              color: it.color,
            };
          }
          break;
        }
      }

      if (!tappedItem) {
        // Tapped screen space: fire projectile towards tap
        sound.playSFX('laser');
        cg.projectiles.push({
          id: Date.now() + Math.random(),
          x: touchPos.x,
          y: touchPos.y,
          vy: -8,
          icon: cg.theme.projectileIcon,
          color: '#06b6d4',
        });
        // Also move lane if clicked lower screen
        if (touchPos.y > 200) {
          if (touchPos.x < 110) cg.playerLane = 0;
          else if (touchPos.x > 210) cg.playerLane = 2;
          else cg.playerLane = 1;
          cg.targetPlayerX = laneX[cg.playerLane];
        }
      }
    } else {
      // Tap without coordinates behaves like action
      cg.actionTimer = 22;
      sound.playSFX('laser');
      cg.projectiles.push({
        id: Date.now() + Math.random(),
        x: cg.playerX,
        y: cg.playerY - 24,
        vy: -9.5,
        icon: cg.theme.projectileIcon,
        color: config.playerColor || '#38bdf8',
      });
    }
  }
}

/**
 * 60 FPS update and render engine for all dynamic procedural game genres
 */
export function updateAndRenderProceduralGame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: ProceduralGameState,
  config: PlayableGameConfig,
  onScoreUpdate: (newScore: number) => void,
  onGameOverTrigger: () => void
): void {
  if (state.isGameOver) return;

  state.frameCount++;
  const fc = state.frameCount;
  const engine = resolveEngineType(config);

  // =========================================================================
  // 0A. RETRO SNAKE ARCADE (Jeu de Serpent 60 FPS Authentique)
  // =========================================================================
  if (engine === 'snake') {
    const s = state.snakeGame;
    const gs = s.gridSize || 18;
    const cellSize = width / gs;

    // Dark Retro Arcade Grid Background
    ctx.fillStyle = '#060a12';
    ctx.fillRect(0, 0, width, height);

    // Subtle CRT Scanlines & Grid dots
    ctx.fillStyle = 'rgba(6, 182, 212, 0.08)';
    for (let gx = 0; gx < gs; gx++) {
      for (let gy = 0; gy < gs; gy++) {
        ctx.fillRect(gx * cellSize + cellSize / 2 - 1, gy * cellSize + cellSize / 2 - 1, 2, 2);
      }
    }

    // Outer Neon Arena Border
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.4)';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, width - 4, height - 4);

    // Physics Tick Update
    s.tickCounter++;
    if (s.tickCounter >= s.tickRate) {
      s.tickCounter = 0;
      s.dir = s.nextDir;

      const head = s.snake[0];
      const newHead = {
        x: (head.x + s.dir.x + gs) % gs,
        y: (head.y + s.dir.y + gs) % gs,
      };

      // Self-collision check
      let selfHit = false;
      for (let i = 0; i < s.snake.length; i++) {
        if (s.snake[i].x === newHead.x && s.snake[i].y === newHead.y) {
          selfHit = true;
          break;
        }
      }

      if (selfHit && (s.dir.x !== 0 || s.dir.y !== 0)) {
        sound.playSFX('wasted');
        state.lives--;
        if (state.lives <= 0) {
          state.isGameOver = true;
          onGameOverTrigger();
          return;
        } else {
          // Reset snake position
          s.snake = [{ x: 9, y: 9 }, { x: 8, y: 9 }, { x: 7, y: 9 }];
          s.dir = { x: 1, y: 0 };
          s.nextDir = { x: 1, y: 0 };
          state.floatingBanner = { text: '💥 PERCUTÉ ! -1 VIE', timer: 30, color: '#ef4444' };
        }
      } else {
        s.snake.unshift(newHead);

        // Check Food Collision
        if (newHead.x === s.food.x && newHead.y === s.food.y) {
          state.score += s.food.pts;
          onScoreUpdate(state.score);
          sound.playSFX('coin');

          // Explode particles
          for (let p = 0; p < 18; p++) {
            state.particles.push({
              x: newHead.x * cellSize + cellSize / 2,
              y: newHead.y * cellSize + cellSize / 2,
              vx: (Math.random() - 0.5) * 8,
              vy: (Math.random() - 0.5) * 8,
              color: '#22c55e',
              life: 20,
              maxLife: 20,
              size: 4,
            });
          }

          state.floatingBanner = {
            text: `🍎 POMME DÉVORÉE ! +${s.food.pts} PTS (LONGUEUR: ${s.snake.length})`,
            timer: 35,
            color: '#22c55e',
          };

          // Respawn food at random free position
          let fx = Math.floor(Math.random() * gs);
          let fy = Math.floor(Math.random() * gs);
          s.food = { x: fx, y: fy, icon: '🍎', pts: 50 };
        } else {
          // Keep same length
          s.snake.pop();
        }
      }
    }

    // Draw Glowing Food
    const foodScreenX = s.food.x * cellSize + cellSize / 2;
    const foodScreenY = s.food.y * cellSize + cellSize / 2;
    const foodPulse = Math.sin(fc * 0.15) * 3;

    ctx.save();
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(foodScreenX, foodScreenY, cellSize * 0.38 + foodPulse, 0, Math.PI * 2);
    ctx.fill();
    // Little green leaf on apple
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.ellipse(foodScreenX + 2, foodScreenY - cellSize * 0.35, 3, 5, Math.PI / 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Draw Snake Segments
    for (let i = s.snake.length - 1; i >= 0; i--) {
      const seg = s.snake[i];
      const sx = seg.x * cellSize + 2;
      const sy = seg.y * cellSize + 2;
      const sw = cellSize - 4;

      if (i === 0) {
        // Snake Head
        ctx.save();
        ctx.shadowColor = '#22c55e';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.roundRect(sx, sy, sw, sw, 8);
        ctx.fill();
        ctx.restore();

        // Eyes
        const eyeOffsetX = s.dir.x * 3;
        const eyeOffsetY = s.dir.y * 3;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sx + sw * 0.35 + eyeOffsetX, sy + sw * 0.35 + eyeOffsetY, 3, 0, Math.PI * 2);
        ctx.arc(sx + sw * 0.65 + eyeOffsetX, sy + sw * 0.35 + eyeOffsetY, 3, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.arc(sx + sw * 0.35 + eyeOffsetX * 1.5, sy + sw * 0.35 + eyeOffsetY * 1.5, 1.5, 0, Math.PI * 2);
        ctx.arc(sx + sw * 0.65 + eyeOffsetX * 1.5, sy + sw * 0.35 + eyeOffsetY * 1.5, 1.5, 0, Math.PI * 2);
        ctx.fill();

        // Flickering Tongue
        if (fc % 12 < 6) {
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          const hx = sx + sw / 2 + s.dir.x * (sw / 2);
          const hy = sy + sw / 2 + s.dir.y * (sw / 2);
          ctx.moveTo(hx, hy);
          ctx.lineTo(hx + s.dir.x * 6, hy + s.dir.y * 6);
          ctx.stroke();
        }
      } else {
        // Snake Body with Neon Gradient
        const alpha = Math.max(0.4, 1 - (i / s.snake.length) * 0.6);
        ctx.fillStyle = `rgba(34, 197, 94, ${alpha})`;
        ctx.beginPath();
        ctx.roundRect(sx, sy, sw, sw, 5);
        ctx.fill();
      }
    }

    // Top HUD
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(8, 8, width - 16, 26);
    ctx.fillStyle = '#22c55e';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`🐍 LONGUEUR : ${s.snake.length}`, 16, 25);
    ctx.textAlign = 'right';
    ctx.fillText(`SCORE : ${state.score} PTS`, width - 16, 25);

    renderParticlesAndBanner(ctx, width, height, state);
    return;
  }

  // =========================================================================
  // 0B. PAC-MAN LABYRINTHE (Grid Maze & Chasse aux Fantômes)
  // =========================================================================
  if (engine === 'grid_maze') {
    const gm = state.gridMaze;
    const cs = gm.cellSize || 20;

    // Maze Canvas Deep Navy Background
    ctx.fillStyle = '#030712';
    ctx.fillRect(0, 0, width, height);

    // Draw Neon Maze Walls
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, width - 20, height - 20);

    // Inner Maze Partitions
    [
      [40, 50, 80, 14],
      [width - 120, 50, 80, 14],
      [width / 2 - 40, 90, 80, 14],
      [50, 140, 60, 40],
      [width - 110, 140, 60, 40],
      [width / 2 - 45, 170, 90, 20],
      [60, height - 70, 70, 14],
      [width - 130, height - 70, 70, 14],
    ].forEach(([x, y, w, h]) => {
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#38bdf8';
      ctx.strokeRect(x, y, w, h);
    });

    // Update Player Movement & Chomp
    if (fc % 5 === 0) {
      gm.dir = gm.nextDir;
      gm.playerGridX = Math.max(1, Math.min(14, gm.playerGridX + gm.dir.x));
      gm.playerGridY = Math.max(1, Math.min(14, gm.playerGridY + gm.dir.y));
    }
    gm.mouthPhase += 0.2;

    const px = gm.playerGridX * cs + cs / 2;
    const py = gm.playerGridY * cs + cs / 2;

    // Eat Dots
    gm.dots.forEach((dot) => {
      if (!dot.eaten) {
        const dx = dot.x * cs + cs / 2;
        const dy = dot.y * cs + cs / 2;

        if (Math.hypot(dx - px, dy - py) < cs * 0.8) {
          dot.eaten = true;
          if (dot.isPower) {
            state.score += 100;
            onScoreUpdate(state.score);
            sound.playSFX('levelup');
            // Scare all ghosts!
            gm.ghosts.forEach((g) => (g.scaredTimer = 220));
            state.floatingBanner = {
              text: '⚡ SUPER PASTILLE ! MANGE LES FANTÔMES !',
              timer: 45,
              color: '#38bdf8',
            };
          } else {
            state.score += 10;
            onScoreUpdate(state.score);
            sound.playSFX('coin');
          }
        }

        // Draw dot
        ctx.fillStyle = dot.isPower ? (fc % 10 < 5 ? '#facc15' : '#ffffff') : '#fef08a';
        ctx.beginPath();
        ctx.arc(dx, dy, dot.isPower ? 6 : 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Draw Pac-Man Hero
    const mouthAngle = 0.2 + Math.abs(Math.sin(gm.mouthPhase)) * 0.35;
    let baseAngle = 0;
    if (gm.dir.x === 1) baseAngle = 0;
    else if (gm.dir.x === -1) baseAngle = Math.PI;
    else if (gm.dir.y === 1) baseAngle = Math.PI / 2;
    else if (gm.dir.y === -1) baseAngle = -Math.PI / 2;

    ctx.save();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(px, py, cs * 0.45, baseAngle + mouthAngle, baseAngle + Math.PI * 2 - mouthAngle);
    ctx.lineTo(px, py);
    ctx.fill();
    ctx.restore();

    // Update and Draw Ghosts
    gm.ghosts.forEach((g, idx) => {
      if (g.scaredTimer > 0) g.scaredTimer--;

      // Move ghost
      if (fc % 10 === 0) {
        if (Math.random() < 0.3) {
          const dirs = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
          g.dir = dirs[Math.floor(Math.random() * dirs.length)];
        }
        g.x = Math.max(1, Math.min(14, g.x + g.dir.x));
        g.y = Math.max(1, Math.min(14, g.y + g.dir.y));
      }

      const gx = g.x * cs + cs / 2;
      const gy = g.y * cs + cs / 2;

      // Collision with player
      if (Math.hypot(gx - px, gy - py) < cs * 0.75) {
        if (g.scaredTimer > 0) {
          // Eat ghost!
          sound.playSFX('headshot');
          state.score += 200;
          onScoreUpdate(state.score);
          g.x = 7;
          g.y = 7;
          g.scaredTimer = 0;
          state.floatingBanner = {
            text: `👻 FANTÔME CROQUÉ ! +200 PTS`,
            timer: 35,
            color: '#38bdf8',
          };
        } else {
          // Ghost hits player
          sound.playSFX('wasted');
          state.lives--;
          gm.playerGridX = 8;
          gm.playerGridY = 8;
          if (state.lives <= 0) {
            state.isGameOver = true;
            onGameOverTrigger();
            return;
          }
          state.floatingBanner = {
            text: `💀 ATTRACTÉ PAR UN FANTÔME ! -1 VIE`,
            timer: 35,
            color: '#ef4444',
          };
        }
      }

      // Draw Ghost Body
      ctx.fillStyle = g.scaredTimer > 0 ? (g.scaredTimer < 40 && fc % 6 < 3 ? '#ffffff' : '#3b82f6') : g.color;
      ctx.beginPath();
      ctx.arc(gx, gy - 2, cs * 0.4, Math.PI, 0, false);
      ctx.lineTo(gx + cs * 0.4, gy + cs * 0.3);
      // Wavy skirts
      ctx.lineTo(gx + cs * 0.2, gy + cs * 0.15);
      ctx.lineTo(gx, gy + cs * 0.3);
      ctx.lineTo(gx - cs * 0.2, gy + cs * 0.15);
      ctx.lineTo(gx - cs * 0.4, gy + cs * 0.3);
      ctx.closePath();
      ctx.fill();

      // Ghost Eyes
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(gx - 3, gy - 3, 2.5, 0, Math.PI * 2);
      ctx.arc(gx + 3, gy - 3, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(gx - 3 + g.dir.x, gy - 3 + g.dir.y, 1.2, 0, Math.PI * 2);
      ctx.arc(gx + 3 + g.dir.x, gy - 3 + g.dir.y, 1.2, 0, Math.PI * 2);
      ctx.fill();
    });

    renderParticlesAndBanner(ctx, width, height, state);
    return;
  }

  // =========================================================================
  // 0C. 2D PLATFORMER (Super Mario Bros Style Side-Scroller)
  // =========================================================================
  if (engine === 'platformer') {
    const pl = state.platformer;

    // Sky gradient background
    const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
    skyGrad.addColorStop(0, '#38bdf8');
    skyGrad.addColorStop(0.7, '#93c5fd');
    skyGrad.addColorStop(1, '#dbeafe');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);

    // Parallax Clouds
    for (let c = 0; c < 5; c++) {
      const cx = (c * 180 - pl.cameraX * 0.3 + fc * 0.2) % (width + 200) - 50;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(cx, 45 + (c % 2) * 20, 16, 0, Math.PI * 2);
      ctx.arc(cx + 14, 40 + (c % 2) * 20, 20, 0, Math.PI * 2);
      ctx.arc(cx + 28, 45 + (c % 2) * 20, 16, 0, Math.PI * 2);
      ctx.fill();
    }

    // Parallax Rolling Green Hills
    ctx.fillStyle = '#4ade80';
    for (let h = 0; h < 6; h++) {
      const hx = (h * 150 - pl.cameraX * 0.5) % (width + 300) - 100;
      ctx.beginPath();
      ctx.arc(hx, height - 30, 70, Math.PI, 0);
      ctx.fill();
    }

    // Camera follow player
    pl.cameraX += (pl.playerX - width * 0.35 - pl.cameraX) * 0.1;

    // Player Physics Update
    pl.playerX += pl.vx;
    pl.playerY += pl.vy;
    pl.vy += 0.55; // Gravity
    pl.vx *= 0.85; // Friction

    const groundY = height - 55;
    if (pl.playerY >= groundY) {
      pl.playerY = groundY;
      pl.vy = 0;
      pl.isGrounded = true;
    }

    // Ground Platform with Grass & Soil Texture
    ctx.save();
    ctx.translate(-pl.cameraX, 0);

    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, groundY + 16, 1200, 40);
    ctx.fillStyle = '#86efac';
    ctx.fillRect(0, groundY + 16, 1200, 5); // Lush grass top

    // Mystery Question Blocks & Bricks
    pl.blocks.forEach((blk) => {
      ctx.fillStyle = blk.type === 'question' ? (blk.hit ? '#94a3b8' : '#f59e0b') : '#b45309';
      ctx.fillRect(blk.x, blk.y, 24, 24);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(blk.x, blk.y, 24, 24);

      if (blk.type === 'question' && !blk.hit) {
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('?', blk.x + 12, blk.y + 17);
      }

      // Hit from below
      if (!blk.hit && pl.vy < 0 && Math.abs(pl.playerX - (blk.x + 12)) < 16 && pl.playerY - 20 <= blk.y + 24 && pl.playerY >= blk.y) {
        blk.hit = true;
        pl.vy = 1;
        state.score += 50;
        onScoreUpdate(state.score);
        sound.playSFX('coin');
        state.floatingBanner = { text: '🪙 PIÈCE MYSTÈRE ! +50 PTS', timer: 30, color: '#facc15' };
      }
    });

    // Floating Coins
    pl.coins.forEach((coin) => {
      if (!coin.collected) {
        if (Math.hypot(coin.x - pl.playerX, coin.y - pl.playerY) < 22) {
          coin.collected = true;
          state.score += 25;
          onScoreUpdate(state.score);
          sound.playSFX('coin');
        } else {
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.ellipse(coin.x, coin.y, 6 + Math.sin(fc * 0.2) * 2, 9, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    });

    // Walking Enemies (Slimes/Mushrooms)
    pl.enemies.forEach((en) => {
      if (en.alive) {
        en.x += en.vx;
        if (en.x < 140 || en.x > 620) en.vx = -en.vx;

        // Draw Slime
        ctx.fillStyle = '#7c3aed';
        ctx.beginPath();
        ctx.arc(en.x, groundY + 6, 12, Math.PI, 0);
        ctx.lineTo(en.x + 12, groundY + 16);
        ctx.lineTo(en.x - 12, groundY + 16);
        ctx.fill();

        // Eyes
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(en.x - 6, groundY + 2, 4, 4);
        ctx.fillRect(en.x + 2, groundY + 2, 4, 4);

        // Stomp from top check
        if (pl.vy > 0 && Math.abs(pl.playerX - en.x) < 18 && Math.abs(pl.playerY - groundY) < 16) {
          en.alive = false;
          pl.vy = -8.5; // Bounce up
          state.score += 100;
          onScoreUpdate(state.score);
          sound.playSFX('headshot');
          state.floatingBanner = { text: '🦘 ENNEMI ÉCRASÉ ! +100 PTS', timer: 35, color: '#4ade80' };
        } else if (Math.hypot(pl.playerX - en.x, pl.playerY - (groundY + 8)) < 18) {
          // Player hit from side
          sound.playSFX('wasted');
          state.lives--;
          pl.playerX = Math.max(60, pl.playerX - 60);
          if (state.lives <= 0) {
            state.isGameOver = true;
            onGameOverTrigger();
            return;
          }
        }
      }
    });

    // Victory Flagpole
    ctx.fillStyle = '#64748b';
    ctx.fillRect(pl.flagX, groundY - 110, 5, 126);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(pl.flagX + 5, groundY - 105);
    ctx.lineTo(pl.flagX + 35, groundY - 90);
    ctx.lineTo(pl.flagX + 5, groundY - 75);
    ctx.fill();

    if (!pl.flagReached && pl.playerX >= pl.flagX) {
      pl.flagReached = true;
      sound.playSFX('levelup');
      state.score += 500;
      onScoreUpdate(state.score);
      state.floatingBanner = { text: '🚩 DRAPEAU ATTEINT ! VICTOIRE FINALE ! +500 PTS', timer: 70, color: '#22c55e' };
    }

    // Draw Player Hero (Mario Style Animated Sprite)
    ctx.save();
    ctx.translate(pl.playerX, pl.playerY);
    if (pl.facing === 'left') ctx.scale(-1, 1);

    // Red Cap
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-10, -28, 20, 8);
    ctx.fillRect(-6, -32, 14, 6);
    // Face & Nose
    ctx.fillStyle = '#fed7aa';
    ctx.fillRect(-8, -20, 16, 10);
    ctx.fillStyle = '#000000';
    ctx.fillRect(3, -18, 3, 4); // Eye
    ctx.fillStyle = '#78350f';
    ctx.fillRect(2, -14, 8, 3); // Mustache
    // Blue Overalls
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(-8, -10, 16, 14);
    // Shoes
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-8, 4, 7, 5);
    ctx.fillRect(1, 4, 7, 5);

    ctx.restore();
    ctx.restore();

    renderParticlesAndBanner(ctx, width, height, state);
    return;
  }

  // =========================================================================
  // 0D. GALAXY SPACE FIGHTER (Shoot'em Up 60 FPS)
  // =========================================================================
  if (engine === 'space_shooter') {
    const ss = state.spaceShooter;

    // Starfield Background
    ctx.fillStyle = '#050714';
    ctx.fillRect(0, 0, width, height);

    for (let s = 0; s < 45; s++) {
      const sy = (s * 33 + fc * 2.5) % height;
      const sx = (s * 47) % width;
      ctx.fillStyle = s % 3 === 0 ? '#38bdf8' : '#ffffff';
      ctx.fillRect(sx, sy, 1.5, 1.5);
    }

    // Update and Draw Lasers
    for (let l = ss.lasers.length - 1; l >= 0; l--) {
      const laser = ss.lasers[l];
      laser.y -= 9;

      ctx.fillStyle = '#38bdf8';
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 8;
      ctx.fillRect(laser.x - 2, laser.y - 8, 4, 16);
      ctx.shadowBlur = 0;

      // Laser Alien Collision
      for (let a = ss.aliens.length - 1; a >= 0; a--) {
        const al = ss.aliens[a];
        if (Math.hypot(laser.x - al.x, laser.y - al.y) < 18) {
          al.hp--;
          ss.lasers.splice(l, 1);
          sound.playSFX('headshot');

          if (al.hp <= 0) {
            state.score += 40;
            onScoreUpdate(state.score);
            for (let p = 0; p < 14; p++) {
              state.particles.push({
                x: al.x,
                y: al.y,
                vx: (Math.random() - 0.5) * 8,
                vy: (Math.random() - 0.5) * 8,
                color: al.color,
                life: 18,
                maxLife: 18,
                size: 3,
              });
            }
            ss.aliens.splice(a, 1);
          }
          break;
        }
      }

      if (laser.y < -20) ss.lasers.splice(l, 1);
    }

    // Update and Draw Alien Invaders
    ss.aliens.forEach((al) => {
      al.x += al.vx;
      if (al.x < 25 || al.x > width - 25) {
        al.vx = -al.vx;
        al.y += 12;
      }

      ctx.fillStyle = al.color;
      ctx.beginPath();
      ctx.arc(al.x, al.y, 12, 0, Math.PI * 2);
      ctx.fill();

      // Alien Eyes
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(al.x - 6, al.y - 4, 3, 5);
      ctx.fillRect(al.x + 3, al.y - 4, 3, 5);
    });

    // Respawn alien wave if empty
    if (ss.aliens.length === 0) {
      sound.playSFX('levelup');
      state.score += 150;
      onScoreUpdate(state.score);
      state.floatingBanner = { text: '🛸 VAGUE ALIEN ÉLIMINÉE ! NOUVELLE VAGUE +150 PTS', timer: 45, color: '#a855f7' };
      for (let i = 0; i < 7; i++) {
        ss.aliens.push({
          x: 40 + i * 36,
          y: 40 + (i % 2) * 25,
          hp: 1,
          color: i % 2 === 0 ? '#ec4899' : '#06b6d4',
          vx: 1.8,
        });
      }
    }

    // Draw Player Spaceship
    const px = ss.playerX;
    const py = height - 55;
    ctx.fillStyle = '#a855f7';
    ctx.beginPath();
    ctx.moveTo(px, py - 20);
    ctx.lineTo(px + 18, py + 12);
    ctx.lineTo(px, py + 6);
    ctx.lineTo(px - 18, py + 12);
    ctx.closePath();
    ctx.fill();

    // Thruster flame
    ctx.fillStyle = fc % 4 < 2 ? '#38bdf8' : '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(px - 5, py + 8);
    ctx.lineTo(px + 5, py + 8);
    ctx.lineTo(px, py + 20);
    ctx.fill();

    renderParticlesAndBanner(ctx, width, height, state);
    return;
  }

  // =========================================================================
  // 0E. COSMIC FLAPPY ODYSSEY
  // =========================================================================
  if (engine === 'flappy') {
    const fl = state.flappyCosmic;

    // Cosmic Backdrop
    ctx.fillStyle = '#060818';
    ctx.fillRect(0, 0, width, height);

    fl.vy += 0.32; // Gravity
    fl.playerY += fl.vy;

    // Spawn and Update Gates
    fl.gates.forEach((gate) => {
      gate.x -= 3.2;

      // Gate Columns
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(gate.x, 0, 32, gate.gapY);
      ctx.fillRect(gate.x, gate.gapY + gate.gapH, 32, height - (gate.gapY + gate.gapH));

      // Neon Portal Glow
      ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
      ctx.fillRect(gate.x, gate.gapY, 32, gate.gapH);

      // Collision Check
      if (
        gate.x < 75 + 16 &&
        gate.x + 32 > 75 - 16 &&
        (fl.playerY - 12 < gate.gapY || fl.playerY + 12 > gate.gapY + gate.gapH)
      ) {
        sound.playSFX('wasted');
        state.lives--;
        fl.playerY = height / 2;
        fl.vy = 0;
        if (state.lives <= 0) {
          state.isGameOver = true;
          onGameOverTrigger();
          return;
        }
      }

      // Pass Gate
      if (!gate.passed && gate.x + 32 < 75) {
        gate.passed = true;
        state.score += 25;
        onScoreUpdate(state.score);
        sound.playSFX('coin');
      }

      if (gate.x < -40) {
        gate.x = width + 40;
        gate.gapY = 50 + Math.random() * (height - 180);
        gate.passed = false;
      }
    });

    // Draw Player Cosmic Drone
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(75, fl.playerY, 14, 0, Math.PI * 2);
    ctx.fill();

    renderParticlesAndBanner(ctx, width, height, state);
    return;
  }

  // =========================================================================
  // 1. PUMPKIN SLASHER (Explosion & Slicing Action Game)
  // =========================================================================
  if (engine === 'slasher') {
    // Eerie Harvest Night Background
    ctx.fillStyle = '#0a0518';
    ctx.fillRect(0, 0, width, height);

    // Glowing Harvest Moon
    const gradMoon = ctx.createRadialGradient(width * 0.8, 60, 5, width * 0.8, 60, 45);
    gradMoon.addColorStop(0, '#fef08a');
    gradMoon.addColorStop(0.6, '#facc15');
    gradMoon.addColorStop(1, 'rgba(234, 88, 12, 0)');
    ctx.fillStyle = gradMoon;
    ctx.beginPath();
    ctx.arc(width * 0.8, 60, 45, 0, Math.PI * 2);
    ctx.fill();

    // Spooky mist & silhouettes
    ctx.fillStyle = '#1e1135';
    ctx.fillRect(0, height - 40, width, 40);

    // Spawn flying pumpkins from bottom with parabolic arcs
    if (fc % 36 === 0 && state.pumpkinSlasher.pumpkins.length < 8) {
      const isBomb = Math.random() < 0.2;
      const isGold = !isBomb && Math.random() < 0.25;
      const spawnX = 40 + Math.random() * (width - 80);
      const targetVx = (width / 2 - spawnX) * 0.015 + (Math.random() - 0.5) * 2;

      state.pumpkinSlasher.pumpkins.push({
        x: spawnX,
        y: height + 10,
        vx: targetVx,
        vy: -(8.5 + Math.random() * 3.5),
        radius: isGold ? 24 : 20,
        type: isBomb ? 'bomb' : isGold ? 'golden' : 'normal',
        exploded: false,
        rot: 0,
        rotSpeed: (Math.random() - 0.5) * 0.1,
      });
    }

    // Update & draw flying pumpkins
    for (let i = state.pumpkinSlasher.pumpkins.length - 1; i >= 0; i--) {
      const p = state.pumpkinSlasher.pumpkins[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.24; // Gravity
      p.rot += p.rotSpeed;

      // Draw Pumpkin
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);

      if (p.type === 'bomb') {
        // Dark skull bomb
        ctx.fillStyle = '#18181b';
        ctx.beginPath();
        ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.font = '18px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('💀', 0, 0);
      } else {
        // Jack-o'-Lantern
        const pColor = p.type === 'golden' ? '#fbbf24' : '#f97316';
        ctx.fillStyle = pColor;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
        ctx.fill();

        // Pumpkin ridges
        ctx.strokeStyle = p.type === 'golden' ? '#f59e0b' : '#c2410c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.radius * 0.5, p.radius, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Green Stem
        ctx.fillStyle = '#16a34a';
        ctx.fillRect(-3, -p.radius - 6, 6, 8);

        // Glowing Carved Face
        ctx.fillStyle = p.type === 'golden' ? '#ffffff' : '#fef08a';
        // Left Eye
        ctx.beginPath();
        ctx.moveTo(-7, -4); ctx.lineTo(-3, -4); ctx.lineTo(-5, -8); ctx.fill();
        // Right Eye
        ctx.beginPath();
        ctx.moveTo(7, -4); ctx.lineTo(3, -4); ctx.lineTo(5, -8); ctx.fill();
        // Grin
        ctx.beginPath();
        ctx.arc(0, 4, 8, 0, Math.PI);
        ctx.fill();
      }

      ctx.restore();

      // Dropped below screen
      if (p.y > height + 40 && p.vy > 0) {
        state.pumpkinSlasher.pumpkins.splice(i, 1);
      }
    }

    // Slash Arc VFX
    for (let s = state.pumpkinSlasher.slashArcs.length - 1; s >= 0; s--) {
      const arc = state.pumpkinSlasher.slashArcs[s];
      ctx.strokeStyle = '#ffffff';
      ctx.shadowColor = '#f97316';
      ctx.shadowBlur = 12;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(arc.x, arc.y, 30, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
      arc.time--;
      if (arc.time <= 0) state.pumpkinSlasher.slashArcs.splice(s, 1);
    }

    // Interactive Hint
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚡ TOUCHE / CLIQUE LES CITROUILLES EN VOL POUR LES EXPLOSER !', width / 2, 22);

    renderParticlesAndBanner(ctx, width, height, state);
    return;
  }

  // =========================================================================
  // 2. FOOTBALL PENALTY SHOOTOUT (Real Net, Moving Goalkeeper, Aim & Shoot)
  // =========================================================================
  if (engine === 'penalty') {
    const pen = state.penaltyShootout;

    // Emerald Stadium Pitch
    ctx.fillStyle = '#064e3b';
    ctx.fillRect(0, 0, width, height);

    // Stadium stands & lights at top
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, width, 70);
    // Cheering crowd dots
    for (let c = 0; c < 80; c++) {
      ctx.fillStyle = c % 3 === 0 ? '#ef4444' : c % 3 === 1 ? '#38bdf8' : '#ffffff';
      const cx = (c * 17) % width;
      const cy = 10 + (c * 7) % 50;
      ctx.fillRect(cx, cy, 3, 3);
    }

    // Goalpost Dimensions (3D Perspective)
    const goalX = width * 0.15;
    const goalY = 65;
    const goalW = width * 0.7;
    const goalH = 95;

    // White goal net background
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.fillRect(goalX, goalY, goalW, goalH);

    // Goal net grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.lineWidth = 1;
    for (let x = goalX; x <= goalX + goalW; x += 12) {
      ctx.beginPath(); ctx.moveTo(x, goalY); ctx.lineTo(x, goalY + goalH); ctx.stroke();
    }
    for (let y = goalY; y <= goalY + goalH; y += 12) {
      ctx.beginPath(); ctx.moveTo(goalX, y); ctx.lineTo(goalX + goalW, y); ctx.stroke();
    }

    // Thick White Crossbar and Posts
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(goalX, goalY, goalW, goalH);

    // Moving Goalkeeper (🧤)
    pen.keeperX += pen.keeperVx;
    if (pen.keeperX < goalX + 30 || pen.keeperX > goalX + goalW - 30) {
      pen.keeperVx = -pen.keeperVx;
    }

    const kX = pen.keeperX;
    const kY = goalY + goalH - 25;

    // Keeper Jersey
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(kX, kY - 14, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(kX - 10, kY - 4, 20, 22);

    // Fluorescent Gloves
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(kX - 16, kY - 6, 7, 0, Math.PI * 2);
    ctx.arc(kX + 16, kY - 6, 7, 0, Math.PI * 2);
    ctx.fill();

    // Aim Indicator (if ball is on penalty spot)
    if (!pen.isFlying) {
      pen.aimX += pen.aimDir;
      if (pen.aimX < goalX + 20 || pen.aimX > goalX + goalW - 20) {
        pen.aimDir = -pen.aimDir;
      }

      // Crosshair Reticle
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(pen.aimX, goalY + 35, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pen.aimX - 18, goalY + 35); ctx.lineTo(pen.aimX + 18, goalY + 35);
      ctx.moveTo(pen.aimX, goalY + 17); ctx.lineTo(pen.aimX, goalY + 53);
      ctx.stroke();
    }

    // Ball Flight & Physics
    if (pen.isFlying) {
      pen.ballX += pen.ballVx;
      pen.ballY += pen.ballVy;
      pen.ballZ += 0.04;

      // Ball reached goal net plane
      if (pen.ballY <= goalY + goalH - 10) {
        const distToKeeper = Math.abs(pen.ballX - pen.keeperX);
        const insideNet = pen.ballX >= goalX + 10 && pen.ballX <= goalX + goalW - 10;

        if (insideNet && distToKeeper > 28) {
          // GOAL !
          pen.goals++;
          state.score += 150;
          onScoreUpdate(state.score);
          sound.playSFX('levelup');
          state.floatingBanner = {
            text: '⚽ BUUUUUUT EN PLEINE LUCARNE ! +150 PTS !',
            timer: 60,
            color: '#10b981',
          };
          for (let p = 0; p < 25; p++) {
            state.particles.push({
              x: pen.ballX,
              y: pen.ballY,
              vx: (Math.random() - 0.5) * 8,
              vy: -Math.random() * 8,
              color: '#ffffff',
              life: 30,
              maxLife: 30,
              size: 4,
            });
          }
        } else {
          // Saved or Missed
          sound.playSFX('headshot');
          state.floatingBanner = {
            text: insideNet ? '🧤 ARRÊT SPECTACULAIRE DU GARDIEN !' : '❌ TIR HORS CADRE !',
            timer: 40,
            color: '#f43f5e',
          };
        }

        // Reset ball to penalty spot
        pen.isFlying = false;
        pen.ballX = width / 2;
        pen.ballY = height - 55;
        pen.ballZ = 0;
      }
    }

    // Draw Football ⚽ (Scales with 3D depth)
    const ballRadius = Math.max(8, 16 * (1 - pen.ballZ * 0.5));
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(pen.ballX, pen.ballY, ballRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(pen.ballX, pen.ballY, ballRadius * 0.45, 0, Math.PI * 2);
    ctx.fill();

    // Stats bar at bottom
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(0, height - 32, width, 32);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`BUTS : ${pen.goals} / ${pen.shots} TIRS • VISE LA LUCARNE ET TIRE !`, width / 2, height - 12);

    renderParticlesAndBanner(ctx, width, height, state);
    return;
  }

  // =========================================================================
  // 3. RESTAURANT CHEF (Kitchen Stations, Orders & Grilling Gauge)
  // =========================================================================
  if (engine === 'chef') {
    const chef = state.restaurantChef;
    const curOrder = chef.orders[chef.orderIndex];

    // Kitchen Tiles Background
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(0, 0, width, height);

    // Warm Stainless Countertop
    ctx.fillStyle = '#292524';
    ctx.fillRect(15, 0, width - 30, height);

    // Order Ticket Rail at top
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(20, 10, width - 40, 52);
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 10, width - 40, 52);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`COMMANDE : ${curOrder.name}`, 30, 30);

    // Step Status on Ticket
    ctx.font = '11px sans-serif';
    const stepLabel = curOrder.steps[curOrder.stepIndex] || 'Terminé';
    ctx.fillStyle = '#dc2626';
    ctx.fillText(`▶ ACTION REQUISE : ${stepLabel}`, 30, 48);

    // Station 1: The Grill & Stove with Gas Burners
    ctx.fillStyle = '#18181b';
    ctx.fillRect(30, 80, width - 60, 110);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.strokeRect(30, 80, width - 60, 110);

    // Heat Gauge Bar (Cru -> Cuit à point -> Brûlé)
    chef.heatGauge += chef.heatDirection;
    if (chef.heatGauge >= 98 || chef.heatGauge <= 2) {
      chef.heatDirection = -chef.heatDirection;
    }

    ctx.fillStyle = '#3f3f46';
    ctx.fillRect(45, 100, width - 90, 16);
    // Green Zone (Perfect Cooking)
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(45 + (width - 90) * 0.45, 100, (width - 90) * 0.4, 16);

    // Needle Cursor
    const cursorX = 45 + ((width - 90) * chef.heatGauge) / 100;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cursorX - 3, 96, 6, 24);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CRU', 60, 130);
    ctx.fillStyle = '#4ade80';
    ctx.fillText('À POINT (TAP)', width / 2, 130);
    ctx.fillStyle = '#ef4444';
    ctx.fillText('BRÛLÉ', width - 65, 130);

    // Pan with Sizzling Steak
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(width / 2, 155, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = curOrder.stepIndex > 0 ? '#b45309' : '#ef4444';
    ctx.beginPath();
    ctx.ellipse(width / 2, 155, 16, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sizzle steam particles
    if (fc % 10 === 0) {
      state.particles.push({
        x: width / 2 + (Math.random() - 0.5) * 20,
        y: 145,
        vx: (Math.random() - 0.5) * 1.5,
        vy: -2,
        color: 'rgba(255,255,255,0.6)',
        life: 18,
        maxLife: 18,
        size: 3,
      });
    }

    // Action stations at bottom
    ctx.fillStyle = '#10b981';
    ctx.fillRect(30, 210, width - 60, 42);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`TOUCHE OU ESPACE : ${stepLabel}`, width / 2, 235);

    renderParticlesAndBanner(ctx, width, height, state);
    return;
  }

  // =========================================================================
  // 4. BOXING DUEL 1v1 (First Person Ring Combat)
  // =========================================================================
  if (engine === 'boxing') {
    const b = state.boxingDuel;

    // Boxing Ring Canvas & Ropes
    ctx.fillStyle = '#1e1b4b';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 3;
    ctx.strokeRect(15, 15, width - 30, height - 30);

    // Opponent Health Bar
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(30, 20, width - 60, 24);
    const hpRatio = Math.max(0, b.opponentHp / b.opponentMaxHp);
    ctx.fillStyle = hpRatio > 0.4 ? '#ef4444' : '#f59e0b';
    ctx.fillRect(32, 22, (width - 64) * hpRatio, 20);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`ADVERSAIRE : ${Math.max(0, b.opponentHp)} HP`, width / 2, 36);

    // Draw Opponent Boxer
    const boxerX = width / 2;
    const boxerY = 160;

    // Head
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.arc(boxerX, boxerY - 45, 26, 0, Math.PI * 2);
    ctx.fill();

    // Angry eyes
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(boxerX - 14, boxerY - 50, 8, 5);
    ctx.fillRect(boxerX + 6, boxerY - 50, 8, 5);

    // Muscular Torso
    ctx.fillStyle = '#c2410c';
    ctx.fillRect(boxerX - 35, boxerY - 20, 70, 75);

    // Red Boxing Gloves
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(boxerX - 45, boxerY + 15, 18, 0, Math.PI * 2);
    ctx.arc(boxerX + 45, boxerY + 15, 18, 0, Math.PI * 2);
    ctx.fill();

    // Player Gloves at bottom
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(70, height - 40, 24, 0, Math.PI * 2);
    ctx.arc(width - 70, height - 40, 24, 0, Math.PI * 2);
    ctx.fill();

    // Controls HUD
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(0, height - 30, width, 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('◀ CROCHET GAUCHE • UPPERCUT DROIT ▶ • ESPACE: GARDE', width / 2, height - 10);

    renderParticlesAndBanner(ctx, width, height, state);
    return;
  }

  // =========================================================================
  // 5. F1 & HIGHWAY NITRO RACER
  // =========================================================================
  if (engine === 'racing') {
    const f1 = state.f1Racing;
    f1.playerX += (f1.targetPlayerX - f1.playerX) * 0.25;

    // Asphalt
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, width, height);

    // Scrolling Kerbs
    const kerbW = 16;
    for (let y = -24; y < height; y += 24) {
      const isRed = Math.floor((y + fc * 10) / 24) % 2 === 0;
      ctx.fillStyle = isRed ? '#ef4444' : '#ffffff';
      ctx.fillRect(15, y, kerbW, 24);
      ctx.fillRect(width - 15 - kerbW, y, kerbW, 24);
    }

    // Lane dashes
    [width * 0.38, width * 0.62].forEach((lx) => {
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 2;
      ctx.setLineDash([16, 16]);
      ctx.lineDashOffset = -fc * 12;
      ctx.beginPath();
      ctx.moveTo(lx, 0); ctx.lineTo(lx, height);
      ctx.stroke();
      ctx.setLineDash([]);
    });

    // Spawn traffic
    if (fc % 45 === 0 && f1.opponents.length < 5) {
      const lanes = [width * 0.28, width * 0.5, width * 0.72];
      f1.opponents.push({
        x: lanes[Math.floor(Math.random() * 3)],
        y: -40,
        color: Math.random() > 0.5 ? '#f59e0b' : '#a855f7',
        speed: 3.5 + Math.random() * 2,
        label: '🏎️',
      });
    }

    // Update opponents
    for (let o = f1.opponents.length - 1; o >= 0; o--) {
      const opp = f1.opponents[o];
      opp.y += opp.speed;

      ctx.fillStyle = opp.color;
      ctx.beginPath();
      ctx.roundRect(opp.x - 16, opp.y - 25, 32, 50, 6);
      ctx.fill();

      // Taillights
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(opp.x - 12, opp.y + 20, 6, 4);
      ctx.fillRect(opp.x + 6, opp.y + 20, 6, 4);

      // Collision check
      if (Math.hypot(opp.x - f1.playerX, opp.y - (height - 70)) < 32) {
        sound.playSFX('wasted');
        state.lives--;
        f1.opponents.splice(o, 1);
        if (state.lives <= 0) {
          state.isGameOver = true;
          onGameOverTrigger();
          return;
        }
      }

      if (opp.y > height + 50) {
        f1.opponents.splice(o, 1);
        state.score += 20;
        onScoreUpdate(state.score);
      }
    }

    // Player Car (F1 Supercar)
    ctx.fillStyle = '#06b6d4';
    ctx.beginPath();
    ctx.roundRect(f1.playerX - 18, height - 95, 36, 55, 8);
    ctx.fill();

    // Wheels
    ctx.fillStyle = '#000000';
    ctx.fillRect(f1.playerX - 22, height - 90, 6, 14);
    ctx.fillRect(f1.playerX + 16, height - 90, 6, 14);
    ctx.fillRect(f1.playerX - 22, height - 60, 6, 14);
    ctx.fillRect(f1.playerX + 16, height - 60, 6, 14);

    // Nitro exhaust flames
    if (f1.nitroTimer > 0) {
      f1.nitroTimer--;
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(f1.playerX - 8, height - 40);
      ctx.lineTo(f1.playerX + 8, height - 40);
      ctx.lineTo(f1.playerX, height - 15);
      ctx.fill();
    }

    // Speedometer
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(width - 115, 12, 100, 32);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${f1.nitroTimer > 0 ? 380 : f1.speedKmh} KM/H`, width - 25, 32);

    renderParticlesAndBanner(ctx, width, height, state);
    return;
  }

  // =========================================================================
  // 6. BRICK BREAKER ARCADE
  // =========================================================================
  if (engine === 'brick_breaker') {
    const bb = state.brickBreaker;
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, width, height);

    // Update ball
    bb.ballX += bb.ballVx;
    bb.ballY += bb.ballVy;

    // Walls
    if (bb.ballX < 8 || bb.ballX > width - 8) {
      bb.ballVx = -bb.ballVx;
      sound.playSFX('laser');
    }
    if (bb.ballY < 12) {
      bb.ballVy = -bb.ballVy;
      sound.playSFX('laser');
    }

    // Paddle collision
    if (bb.ballY >= height - 45 && bb.ballY <= height - 30 && bb.ballX >= bb.paddleX && bb.ballX <= bb.paddleX + bb.paddleW) {
      bb.ballVy = -Math.abs(bb.ballVy);
      bb.ballVx = ((bb.ballX - (bb.paddleX + bb.paddleW / 2)) / (bb.paddleW / 2)) * 4.5;
      sound.playSFX('coin');
    }

    // Bricks
    bb.bricks.forEach((br) => {
      if (br.alive) {
        ctx.fillStyle = br.color;
        ctx.fillRect(br.x, br.y, br.w, br.h);

        if (bb.ballX >= br.x && bb.ballX <= br.x + br.w && bb.ballY >= br.y && bb.ballY <= br.y + br.h) {
          br.alive = false;
          bb.ballVy = -bb.ballVy;
          state.score += br.pts;
          onScoreUpdate(state.score);
          sound.playSFX('headshot');
        }
      }
    });

    // Draw Paddle
    ctx.fillStyle = '#06b6d4';
    ctx.fillRect(bb.paddleX, height - 35, bb.paddleW, 12);

    // Draw Ball
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(bb.ballX, bb.ballY, 6, 0, Math.PI * 2);
    ctx.fill();

    renderParticlesAndBanner(ctx, width, height, state);
    return;
  }

  // =========================================================================
  // 7. UNIVERSAL PROCEDURAL ARCADE ENGINE (Toutes les idées hors du commun)
  // =========================================================================
  const cg = state.customGeneric;
  const theme = cg.theme || resolveCustomGameTheme(config);
  cg.theme = theme;

  // 1. Dynamic Parallax Background based on Theme
  if (theme.bgTheme === 'space') {
    ctx.fillStyle = '#050714';
    ctx.fillRect(0, 0, width, height);
    // Twinkling Starfield
    for (let s = 0; s < 45; s++) {
      const sx = ((s * 43 + fc * 0.6) % width);
      const sy = ((s * 31 + fc * 1.8) % height);
      ctx.fillStyle = s % 3 === 0 ? '#38bdf8' : s % 2 === 0 ? '#ffffff' : '#c084fc';
      ctx.fillRect(sx, sy, 2, 2);
    }
  } else if (theme.bgTheme === 'ocean') {
    const oceanGrad = ctx.createLinearGradient(0, 0, 0, height);
    oceanGrad.addColorStop(0, '#032541');
    oceanGrad.addColorStop(1, '#064e6b');
    ctx.fillStyle = oceanGrad;
    ctx.fillRect(0, 0, width, height);
    // Rising aquatic bubbles
    for (let b = 0; b < 25; b++) {
      const bx = (b * 37 + Math.sin(fc * 0.05 + b) * 15) % width;
      const by = (height - ((fc * 1.5 + b * 29) % height));
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(bx, by, 3 + (b % 4), 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (theme.bgTheme === 'jungle') {
    const jungleGrad = ctx.createLinearGradient(0, 0, 0, height);
    jungleGrad.addColorStop(0, '#052e16');
    jungleGrad.addColorStop(1, '#14532d');
    ctx.fillStyle = jungleGrad;
    ctx.fillRect(0, 0, width, height);
    // Drifting jungle spores & fireflies
    for (let sp = 0; sp < 25; sp++) {
      const spx = (sp * 41 + Math.sin(fc * 0.04 + sp) * 20) % width;
      const spy = (fc * 1.2 + sp * 33) % height;
      ctx.fillStyle = sp % 2 === 0 ? '#a3e635' : '#facc15';
      ctx.beginPath();
      ctx.arc(spx, spy, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (theme.bgTheme === 'dungeon') {
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(0, 0, width, height);
    // Flickering torch glow at sides
    const torchFlicker = Math.sin(fc * 0.2) * 5;
    const torchLeft = ctx.createRadialGradient(20, height / 2, 10, 20, height / 2, 120 + torchFlicker);
    torchLeft.addColorStop(0, 'rgba(249, 115, 22, 0.25)');
    torchLeft.addColorStop(1, 'transparent');
    ctx.fillStyle = torchLeft;
    ctx.fillRect(0, 0, width, height);
  } else if (theme.bgTheme === 'sky') {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
    skyGrad.addColorStop(0, '#0284c7');
    skyGrad.addColorStop(1, '#38bdf8');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);
    // Moving fluffy clouds
    for (let c = 0; c < 5; c++) {
      const cy = (fc * 1.4 + c * 80) % (height + 60) - 30;
      const cx = (c * 65) % width;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.beginPath();
      ctx.arc(cx, cy, 28, 0, Math.PI * 2);
      ctx.arc(cx + 20, cy - 8, 22, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (theme.bgTheme === 'stadium') {
    ctx.fillStyle = '#065f46';
    ctx.fillRect(0, 0, width, height);
    // Court stripes
    for (let s = 0; s < height; s += 40) {
      if ((s / 40) % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.fillRect(0, s, width, 40);
      }
    }
  } else {
    // Neon Grid Default
    ctx.fillStyle = '#070a1e';
    ctx.fillRect(0, 0, width, height);
    // Moving perspective vertical speed grid lines
    ctx.strokeStyle = 'rgba(6, 182, 212, 0.18)';
    ctx.lineWidth = 1.5;
    for (let g = 0; g < width; g += 40) {
      ctx.beginPath();
      ctx.moveTo(g, 0);
      ctx.lineTo(g, height);
      ctx.stroke();
    }
    const gridOffsetY = (fc * 3.5) % 40;
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.2)';
    for (let gy = gridOffsetY; gy < height; gy += 40) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(width, gy);
      ctx.stroke();
    }
  }

  // 2. Three Lane Guides with glowing dots
  const laneX = [width * 0.22, width * 0.5, width * 0.78];
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.setLineDash([6, 8]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(laneX[0], 0); ctx.lineTo(laneX[0], height);
  ctx.moveTo(laneX[1], 0); ctx.lineTo(laneX[1], height);
  ctx.moveTo(laneX[2], 0); ctx.lineTo(laneX[2], height);
  ctx.stroke();
  ctx.setLineDash([]);

  // 3. Spawning Falling Themed Entities (Collectibles & Hazards)
  const spawnCadence = Math.max(26, 42 - Math.floor(state.score / 200));
  if (fc % spawnCadence === 0 && cg.items.length < 9) {
    const chosenLane = Math.floor(Math.random() * 3);
    const isHazard = Math.random() < 0.42;

    if (isHazard) {
      const hazardTemplate = theme.hazardIcons[Math.floor(Math.random() * theme.hazardIcons.length)];
      cg.items.push({
        id: Date.now() + Math.random(),
        x: laneX[chosenLane],
        y: -35,
        vy: 3.6 + Math.random() * 1.8,
        vx: 0,
        label: hazardTemplate.label,
        icon: hazardTemplate.icon,
        isHazard: true,
        color: hazardTemplate.color || '#ef4444',
        size: 24,
        points: 0,
      });
    } else {
      const collectTemplate = theme.collectIcons[Math.floor(Math.random() * theme.collectIcons.length)];
      cg.items.push({
        id: Date.now() + Math.random(),
        x: laneX[chosenLane],
        y: -35,
        vy: 3.2 + Math.random() * 1.5,
        vx: 0,
        label: collectTemplate.label,
        icon: collectTemplate.icon,
        isHazard: false,
        color: collectTemplate.color || '#facc15',
        size: 24,
        points: collectTemplate.pts || 50,
      });
    }
  }

  // 4. Update & Render Falling Entities (Procedural Arcade Collectibles & Hazards - NO generic balls!)
  for (let i = cg.items.length - 1; i >= 0; i--) {
    const item = cg.items[i];
    item.y += item.vy;

    ctx.save();
    if (item.isHazard) {
      // --- MENACING PROCEDURAL HAZARD SPRITE ---
      const pulse = Math.sin(fc * 0.2 + item.id) * 3;
      
      // 1. Hazard Red Danger Glow
      ctx.shadowColor = item.color || '#ef4444';
      ctx.shadowBlur = 12 + pulse;

      // 2. Heavy Hazard Hull / Spiked Barrier / Drone
      if (item.icon === '💣' || item.icon.includes('Mine') || item.icon.includes('Bomb') || item.label.includes('Bombe')) {
        // Spiked Naval Mine / Bomb with fuse
        ctx.fillStyle = '#1e1b4b';
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2.5;
        // Spikes radiating in 8 directions
        for (let sp = 0; sp < 8; sp++) {
          const ang = sp * (Math.PI / 4) + fc * 0.03;
          const tipX = item.x + Math.cos(ang) * (item.size + 8);
          const tipY = item.y + Math.sin(ang) * (item.size + 8);
          ctx.beginPath();
          ctx.moveTo(item.x, item.y);
          ctx.lineTo(tipX, tipY);
          ctx.stroke();
          // Spike head
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(tipX - 2, tipY - 2, 4, 4);
        }
        // Center Iron Core
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(item.x, item.y, item.size - 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Sizzling Fuse at top
        ctx.strokeStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(item.x, item.y - item.size);
        ctx.quadraticCurveTo(item.x + 8, item.y - item.size - 10, item.x + 4, item.y - item.size - 14);
        ctx.stroke();
        // Spark
        ctx.fillStyle = fc % 4 === 0 ? '#fde047' : '#ef4444';
        ctx.fillRect(item.x + 3, item.y - item.size - 16, 4, 4);
      } else if (item.icon === '🚧' || item.label.includes('Barrière') || item.label.includes('Obstacle')) {
        // Hazard Road Barricade with Warning Diagonal Stripes
        const w = 44;
        const h = 24;
        ctx.fillStyle = '#1c1917';
        ctx.fillRect(item.x - w / 2, item.y - h / 2, w, h);
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 2;
        ctx.strokeRect(item.x - w / 2, item.y - h / 2, w, h);
        // Diagonal caution stripes
        ctx.save();
        ctx.beginPath();
        ctx.rect(item.x - w / 2, item.y - h / 2, w, h);
        ctx.clip();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 4;
        for (let st = -w; st < w * 2; st += 10) {
          ctx.beginPath();
          ctx.moveTo(item.x - w / 2 + st, item.y - h / 2);
          ctx.lineTo(item.x - w / 2 + st + 14, item.y + h / 2);
          ctx.stroke();
        }
        ctx.restore();
      } else {
        // Futuristic Robotic Drone / Monster Skull
        const s = item.size;
        ctx.fillStyle = '#18181b';
        ctx.beginPath();
        ctx.moveTo(item.x, item.y - s - 2);
        ctx.lineTo(item.x + s + 2, item.y);
        ctx.lineTo(item.x, item.y + s + 2);
        ctx.lineTo(item.x - s - 2, item.y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = item.color || '#ef4444';
        ctx.lineWidth = 2;
        ctx.stroke();
        // Pulsing red scanning optic beam
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(item.x, item.y, 4 + Math.sin(fc * 0.25) * 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hazard Central Icon & Label
      ctx.shadowBlur = 0;
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.icon, item.x, item.y);

      // Warning Danger Tag
      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 8px monospace';
      ctx.fillText(`⚠️ ${item.label.slice(0, 12)}`, item.x, item.y + item.size + 11);

    } else {
      // --- GLOWING PROCEDURAL ARCADE COLLECTIBLE ---
      // 1. Shimmer Aura
      ctx.shadowColor = item.color || '#facc15';
      ctx.shadowBlur = 10 + Math.sin(fc * 0.15) * 4;

      if (item.icon === '🪙' || item.label.includes('Pièce') || item.label.includes('Or') || item.label.includes('Coin')) {
        // 3D Rotating Golden Coin
        const spinWidth = Math.max(3, Math.abs(Math.cos(fc * 0.08 + item.id)) * 16);
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.ellipse(item.x, item.y, spinWidth, 16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.stroke();
        // Inner rim
        if (spinWidth > 8) {
          ctx.strokeStyle = '#d97706';
          ctx.beginPath();
          ctx.ellipse(item.x, item.y, spinWidth - 4, 12, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (item.icon === '💎' || item.label.includes('Gemme') || item.label.includes('Cristal')) {
        // Faceted Diamond / Gem Prism
        const gs = item.size - 2;
        ctx.fillStyle = item.color || '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(item.x, item.y - gs);
        ctx.lineTo(item.x + gs, item.y - gs * 0.3);
        ctx.lineTo(item.x + gs * 0.6, item.y + gs);
        ctx.lineTo(item.x - gs * 0.6, item.y + gs);
        ctx.lineTo(item.x - gs, item.y - gs * 0.3);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // Specular glint
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.beginPath();
        ctx.moveTo(item.x, item.y - gs);
        ctx.lineTo(item.x + gs * 0.3, item.y - gs * 0.3);
        ctx.lineTo(item.x, item.y);
        ctx.closePath();
        ctx.fill();
      } else {
        // Glowing Floating Treasure Crest
        const ts = item.size;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.beginPath();
        ctx.roundRect(item.x - ts, item.y - ts, ts * 2, ts * 2, 8);
        ctx.fill();
        ctx.strokeStyle = item.color || '#facc15';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Collectible Icon
      ctx.shadowBlur = 0;
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.icon, item.x, item.y);

      // Score Label
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 9px monospace';
      ctx.fillText(`+${item.points}`, item.x, item.y + item.size + 10);
    }
    ctx.restore();

    // Collision with Player (accounts for Jumping dodging ground hazards!)
    const isPlayerJumpingHigh = cg.isJumping && cg.playerY < height - 100;
    const distToPlayer = Math.hypot(item.x - cg.playerX, item.y - cg.playerY);

    if (distToPlayer < 36) {
      if (item.isHazard) {
        // If jumping over a ground obstacle, reward player with close dodge bonus!
        if (isPlayerJumpingHigh) {
          state.score += 20;
          onScoreUpdate(state.score);
          sound.playSFX('laser');
          state.floatingBanner = {
            text: `🦘 SAUT ESQUIVE ! +20 PTS`,
            timer: 25,
            color: '#38bdf8',
          };
          cg.items.splice(i, 1);
          continue;
        }

        // Player hit a hazard!
        sound.playSFX('wasted');
        state.lives--;
        cg.combo = 0;

        // Sparks & Red explosion
        for (let p = 0; p < 22; p++) {
          state.particles.push({
            x: item.x,
            y: item.y,
            vx: (Math.random() - 0.5) * 9,
            vy: (Math.random() - 0.5) * 9,
            color: '#ef4444',
            life: 25,
            maxLife: 25,
            size: 4,
          });
        }

        state.floatingBanner = {
          text: `💥 DANGER ! -1 VIE (${item.label})`,
          timer: 45,
          color: '#ef4444',
        };
        cg.items.splice(i, 1);

        if (state.lives <= 0) {
          state.isGameOver = true;
          onGameOverTrigger();
          return;
        }
        continue;
      } else {
        // Player collected a reward item!
        sound.playSFX('coin');
        state.score += item.points;
        cg.combo++;
        onScoreUpdate(state.score);

        // Golden/sparkling burst
        for (let p = 0; p < 18; p++) {
          state.particles.push({
            x: item.x,
            y: item.y,
            vx: (Math.random() - 0.5) * 8,
            vy: (Math.random() - 0.5) * 8 - 2,
            color: item.color,
            life: 22,
            maxLife: 22,
            size: 4,
          });
        }

        state.floatingBanner = {
          text: `✨ +${item.points} PTS ${item.label.toUpperCase()}`,
          timer: 30,
          color: item.color,
        };
        cg.items.splice(i, 1);
        continue;
      }
    }

    // Dropped off screen bottom
    if (item.y > height + 40) {
      cg.items.splice(i, 1);
    }
  }

  // 5. Update & Render Projectiles (Laser bolts, Energy blasts, Katana blades)
  for (let pr = cg.projectiles.length - 1; pr >= 0; pr--) {
    const proj = cg.projectiles[pr];
    proj.y += proj.vy;

    ctx.save();
    // Glowing laser beam / energy slash
    ctx.shadowColor = proj.color || '#38bdf8';
    ctx.shadowBlur = 14;
    ctx.fillStyle = proj.color || '#38bdf8';
    ctx.fillRect(proj.x - 3, proj.y - 12, 6, 24);

    // Core hot beam
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(proj.x - 1.5, proj.y - 8, 3, 16);

    // Projectile Icon
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(proj.icon, proj.x, proj.y);
    ctx.restore();

    // Collision check between projectile and falling hazards/collectibles
    let projHit = false;
    for (let it = cg.items.length - 1; it >= 0; it--) {
      const item = cg.items[it];
      if (Math.hypot(item.x - proj.x, item.y - proj.y) < 32) {
        projHit = true;
        if (item.isHazard) {
          sound.playSFX('headshot');
          state.score += 50;
          cg.combo++;
          onScoreUpdate(state.score);
          for (let p = 0; p < 18; p++) {
            state.particles.push({
              x: item.x,
              y: item.y,
              vx: (Math.random() - 0.5) * 8,
              vy: (Math.random() - 0.5) * 8,
              color: '#10b981',
              life: 20,
              maxLife: 20,
              size: 4,
            });
          }
          state.floatingBanner = {
            text: `🎯 CIBLE DÉTRUITE ! +50 PTS`,
            timer: 30,
            color: '#10b981',
          };
          cg.items.splice(it, 1);
        } else {
          sound.playSFX('coin');
          state.score += item.points;
          cg.combo++;
          onScoreUpdate(state.score);
          cg.items.splice(it, 1);
        }
        break;
      }
    }

    if (projHit || proj.y < -30) {
      cg.projectiles.splice(pr, 1);
    }
  }

  // 6. Smooth Player Movement Interpolation & Jump Physics
  const targetX = laneX[cg.playerLane];
  cg.targetPlayerX = targetX;
  cg.playerX += (targetX - cg.playerX) * 0.24;

  const groundY = height - 85;
  if (cg.isJumping) {
    cg.jumpVy += 0.58; // Gravity
    cg.playerY += cg.jumpVy;
    if (cg.playerY >= groundY) {
      cg.playerY = groundY;
      cg.jumpVy = 0;
      cg.isJumping = false;
    }
  } else {
    cg.playerY = groundY;
  }

  // 7. DRAW THEMED ANIMATED CHARACTER SPRITE (NO generic circles/balls!)
  ctx.save();
  const isVehicle = /vaisseau|avion|jet|voiture|car|f1|fusée|rocket|sous-marin/i.test(
    (theme.playerLabel || '') + (config.playerType || '')
  );

  // Ground Shadow (shrinks when jumping)
  const jumpHeight = Math.max(0, groundY - cg.playerY);
  const shadowScale = Math.max(0.3, 1 - jumpHeight / 120);
  ctx.fillStyle = `rgba(0, 0, 0, ${0.45 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(cg.playerX, groundY + 22, 22 * shadowScale, 7 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isVehicle) {
    // === VEHICLE SPRITE (Spaceship / Racing Craft) ===
    const px = cg.playerX;
    const py = cg.playerY;

    // Thruster Flames
    const flameLen = 14 + Math.random() * 8;
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(px - 10, py + 14);
    ctx.lineTo(px, py + 14 + flameLen);
    ctx.lineTo(px + 10, py + 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(px - 5, py + 14);
    ctx.lineTo(px, py + 14 + flameLen * 0.6);
    ctx.lineTo(px + 5, py + 14);
    ctx.closePath();
    ctx.fill();

    // Wings
    ctx.fillStyle = config.playerColor || '#06b6d4';
    ctx.beginPath();
    ctx.moveTo(px, py - 24);
    ctx.lineTo(px + 28, py + 16);
    ctx.lineTo(px + 18, py + 12);
    ctx.lineTo(px, py + 6);
    ctx.lineTo(px - 18, py + 12);
    ctx.lineTo(px - 28, py + 16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Fuselage Core
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(px, py - 4, 10, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = config.playerColor || '#06b6d4';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Cockpit Glass
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.ellipse(px, py - 8, 5, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Vehicle Emoji Glyph
    ctx.font = '18px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(theme.playerIcon, px, py - 4);

  } else {
    // === HUMANOID HERO SPRITE (Runner / Ninja / Chef / Skater) ===
    const px = cg.playerX;
    const py = cg.playerY;
    const runCycle = Math.sin(fc * 0.38);

    // Kicking running dust puffs behind feet
    if (!cg.isJumping && fc % 5 === 0) {
      state.particles.push({
        x: px + (Math.random() - 0.5) * 12,
        y: py + 22,
        vx: (Math.random() - 0.5) * 1.5,
        vy: -Math.random() * 1.2,
        color: 'rgba(255, 255, 255, 0.4)',
        life: 14,
        maxLife: 14,
        size: 3,
      });
    }

    // 1. Animated Running Legs
    const leftLegAngle = cg.isJumping ? -0.4 : runCycle * 0.55;
    const rightLegAngle = cg.isJumping ? 0.3 : -runCycle * 0.55;

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';

    // Left Leg
    ctx.beginPath();
    ctx.moveTo(px - 6, py + 8);
    ctx.lineTo(px - 6 + Math.sin(leftLegAngle) * 14, py + 8 + Math.cos(leftLegAngle) * 14);
    ctx.stroke();

    // Right Leg
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 8);
    ctx.lineTo(px + 6 + Math.sin(rightLegAngle) * 14, py + 8 + Math.cos(rightLegAngle) * 14);
    ctx.stroke();

    // 2. Torso with Costume/Tunic in Player Color
    ctx.fillStyle = config.playerColor || '#06b6d4';
    ctx.beginPath();
    ctx.roundRect(px - 10, py - 10, 20, 20, 5);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Belt / Trim
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(px - 10, py + 4, 20, 4);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(px - 3, py + 4, 6, 4);

    // 3. Animated Arms & Weapon/Tool
    const armSwing = Math.sin(fc * 0.38) * 8;
    ctx.strokeStyle = config.playerColor || '#06b6d4';
    ctx.lineWidth = 4;
    // Left arm swinging back
    ctx.beginPath();
    ctx.moveTo(px - 10, py - 4);
    ctx.lineTo(px - 15, py + 4 - armSwing);
    ctx.stroke();
    // Right arm holding weapon/action tool forward
    ctx.beginPath();
    ctx.moveTo(px + 10, py - 4);
    ctx.lineTo(px + 16, py + (cg.actionTimer > 0 ? -12 : 2 + armSwing));
    ctx.stroke();

    // Hand Weapon / Tool Glyph
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(theme.projectileIcon || '⚡', px + 18, py + (cg.actionTimer > 0 ? -14 : 2 + armSwing));

    // 4. Head with Hair / Helmet / Ninja Bandana
    ctx.fillStyle = '#fed7aa'; // Skin tone
    ctx.beginPath();
    ctx.arc(px, py - 20, 10, 0, Math.PI * 2);
    ctx.fill();

    // Headwear / Bandana / Helmet in Player Color
    ctx.fillStyle = config.playerColor || '#06b6d4';
    ctx.beginPath();
    ctx.arc(px, py - 23, 10, Math.PI, Math.PI * 2);
    ctx.fill();

    // Fluttering Bandana Tails behind head
    const ribbonWave = Math.sin(fc * 0.4) * 5;
    ctx.strokeStyle = config.playerColor || '#06b6d4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px - 8, py - 20);
    ctx.quadraticCurveTo(px - 18, py - 20 + ribbonWave, px - 26, py - 16 + ribbonWave * 1.5);
    ctx.stroke();

    // Eyes
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(px - 3, py - 20, 1.8, 0, Math.PI * 2);
    ctx.arc(px + 3, py - 20, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Character Emoji Badge on Head/Chest
    ctx.font = '16px sans-serif';
    ctx.fillText(theme.playerIcon, px, py - 6);
  }

  // Character Name Tag
  ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
  ctx.beginPath();
  ctx.roundRect(cg.playerX - 44, cg.playerY + 26, 88, 16, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(theme.playerLabel.slice(0, 16), cg.playerX, cg.playerY + 34);

  // Action Ability Animation (Slash / Shockwave Arc)
  if (cg.actionTimer > 0) {
    cg.actionTimer--;
    const waveRadius = 32 + (22 - cg.actionTimer) * 4;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.shadowColor = '#06b6d4';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(cg.playerX, cg.playerY - 20, waveRadius, Math.PI * 0.9, Math.PI * 0.1);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Action Icon Flash
    ctx.font = '22px sans-serif';
    ctx.fillText(theme.actionIcon, cg.playerX, cg.playerY - waveRadius);
  }
  ctx.restore();

  // 8. Top In-Game HUD: Lives (❤️❤️❤️) & Combo
  ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
  ctx.beginPath();
  ctx.roundRect(10, 10, width - 20, 28, 10);
  ctx.fill();

  // Hearts
  let heartsStr = '';
  for (let l = 0; l < 3; l++) {
    heartsStr += l < state.lives ? '❤️ ' : '🖤 ';
  }
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(heartsStr.trim(), 18, 28);

  // Action Hint
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#38bdf8';
  ctx.fillText(`⚡ ${theme.actionName}`, width - 18, 28);

  // Combo display
  if (cg.combo > 1) {
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`🔥 COMBO x${cg.combo}`, width / 2, 28);
  }

  renderParticlesAndBanner(ctx, width, height, state);
  return;
}

function renderParticlesAndBanner(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: ProceduralGameState
): void {
  // Particles
  for (let p = state.particles.length - 1; p >= 0; p--) {
    const pt = state.particles[p];
    pt.x += pt.vx;
    pt.y += pt.vy;
    pt.life--;
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x, pt.y, pt.size, pt.size);
    if (pt.life <= 0) state.particles.splice(p, 1);
  }

  // Floating Action Banner
  if (state.floatingBanner && state.floatingBanner.timer > 0) {
    state.floatingBanner.timer--;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.beginPath();
    ctx.roundRect(15, height / 2 - 24, width - 30, 48, 14);
    ctx.fill();
    ctx.strokeStyle = state.floatingBanner.color;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = state.floatingBanner.color;
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.floatingBanner.text, width / 2, height / 2 + 5);
  }
}
