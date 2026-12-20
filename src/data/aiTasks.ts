/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AIModelId, PlayableGameConfig, CustomAIFilter } from '../types/ai';

export interface AIGameTask {
  modelId: AIModelId;
  aiName: string;
  badge: string;
  color: string;
  taskTitle: string;
  taskDescription: string;
  gameConfig: PlayableGameConfig;
  instructions: string;
}

export interface AIFilterTask {
  modelId: AIModelId;
  aiName: string;
  badge: string;
  color: string;
  taskTitle: string;
  taskDescription: string;
  filterConfig: CustomAIFilter;
  technicalSpecs: string;
}

export const AI_GAME_TASKS: Partial<Record<AIModelId, AIGameTask>> = {
  claude: {
    modelId: 'claude',
    aiName: 'Claude 3.7',
    badge: 'Architecte Précision',
    color: '#f59e0b',
    taskTitle: 'Neon Ninja Slash',
    taskDescription: 'Tranchage au sabre d’orbes néon avec réflexes 60 FPS et combos millimétrés.',
    instructions: 'Taper/cliquer à gauche ou à droite pour trancher les orbes de plasma avant qu’ils n’atteignent la base.',
    gameConfig: {
      gameType: 'ninja_slash',
      title: 'Neon Ninja Slash (Créé par Claude 3.7)',
      genre: 'Action & Réflexes au Sabre',
      playerColor: '#f59e0b',
      speed: 1.4,
      difficulty: 'normal',
      aiCreator: 'claude',
      taskDescription: 'Physique de coupe rapide, orbes explosifs et hitboxes calculées sans lag.',
    },
  },
  midjourney: {
    modelId: 'midjourney',
    aiName: 'Midjourney v6',
    badge: 'Direction Artistique & Physique',
    color: '#ec4899',
    taskTitle: 'Cosmic Graviton Runner',
    taskDescription: 'Inversion instantanée de gravité (sol/plafond) avec décors néon haute précision.',
    instructions: 'Taper l’écran ou appuyer sur Espace pour inverser la gravité et courir au plafond ou au sol.',
    gameConfig: {
      gameType: 'graviton_runner',
      title: 'Cosmic Graviton Runner (Créé par Midjourney v6)',
      genre: 'Course Gravitationnelle Sol / Plafond',
      playerColor: '#ec4899',
      speed: 1.5,
      difficulty: 'normal',
      aiCreator: 'midjourney',
      taskDescription: 'Rendu d’inversion gravitationnelle dynamique et textures néon synchronisées.',
    },
  },
  chatgpt: {
    modelId: 'chatgpt',
    aiName: 'ChatGPT 4o',
    badge: 'Vitesse & Dynamisme',
    color: '#10b981',
    taskTitle: 'Supersonic Highway',
    taskDescription: 'Course folle à 340 km/h sur 3 voies néon avec esquives lasers et turbo boost.',
    instructions: 'Taper gauche/droite ou utiliser les flèches du clavier pour changer de voie et esquiver les bolides.',
    gameConfig: {
      gameType: 'cyber_runner',
      title: 'Supersonic Highway (Créé par ChatGPT 4o)',
      genre: 'Course & Vitesse 340 km/h',
      playerColor: '#10b981',
      speed: 1.5,
      difficulty: 'normal',
      aiCreator: 'chatgpt',
      taskDescription: 'Boucle d’accélération progressive, ambiance métropole nocturne et vitesse pure.',
    },
  },
  grok: {
    modelId: 'grok',
    aiName: 'Grok 3',
    badge: 'Action Pure & Arcade',
    color: '#f43f5e',
    taskTitle: 'Alien Annihilator',
    taskDescription: 'Shoot’em up frénétique : tir continu de lasers plasma contre les flottes d’envahisseurs.',
    instructions: 'Déplacer le vaisseau à gauche/droite et tirer en continu pour vaporiser les vagues d’aliens.',
    gameConfig: {
      gameType: 'space_shooter',
      title: 'Alien Annihilator (Créé par Grok 3)',
      genre: 'Shoot’em Up Spatial & Explosions',
      playerColor: '#f43f5e',
      speed: 1.6,
      difficulty: 'hardcore',
      aiCreator: 'grok',
      taskDescription: 'Cadence de tir rapide, système de particules d’impact et scoring dynamique.',
    },
  },
  copilot: {
    modelId: 'copilot',
    aiName: 'Copilot',
    badge: 'Logique & Algorithmes',
    color: '#38bdf8',
    taskTitle: 'Neon Breakout Arcade-Pong',
    taskDescription: 'Casse-briques arcade avec raquette magnétique haute fréquence et briques quantiques.',
    instructions: 'Déplacer la raquette à gauche/droite pour faire rebondir la sphère néon et détruire toutes les briques.',
    gameConfig: {
      gameType: 'retro_pong',
      title: 'Neon Breakout Arcade-Pong (Créé par Copilot)',
      genre: 'Casse-Briques Arcade Énergétique',
      playerColor: '#38bdf8',
      speed: 1.4,
      difficulty: 'normal',
      aiCreator: 'copilot',
      taskDescription: 'Algorithme d’angle de rebond dynamique et destruction procédurale de briques.',
    },
  },
  perplexi: {
    modelId: 'perplexi',
    aiName: 'Perplexity',
    badge: 'Précision Orbitale',
    color: '#a855f7',
    taskTitle: 'Flappy Orbital Jumper',
    taskDescription: 'Vol à propulsion ionique : navigation millimétrée à travers des anneaux cosmiques électrifiés.',
    instructions: 'Taper pour activer l’impulsion des propulseurs et passer entre les anneaux de plasma.',
    gameConfig: {
      gameType: 'flappy_cosmic',
      title: 'Flappy Orbital Jumper (Créé par Perplexi)',
      genre: 'Saut Orbital & Zéro Gravité',
      playerColor: '#a855f7',
      speed: 1.3,
      difficulty: 'normal',
      aiCreator: 'perplexi',
      taskDescription: 'Moteur de gravité balistique réaliste et calculs de trajectoire orbitale.',
    },
  },
};

export const AI_FILTER_TASKS: Partial<Record<AIModelId, AIFilterTask>> = {
  claude: {
    modelId: 'claude',
    aiName: 'Claude 3.7',
    badge: 'Viseur Holo & Télémétrie',
    color: '#f59e0b',
    taskTitle: 'Holo HUD Stellaire',
    taskDescription: 'Réticule holographique de ciblage, interface tête haute et aberration chromatique cyan.',
    filterConfig: {
      filterName: 'Holo HUD Stellaire',
      cssFilter: 'contrast(1.4) saturate(1.8) hue-rotate(15deg)',
      overlayStyle: 'cyber_hud',
      accentColor: '#06b6d4',
      description: 'Shaders néon, télémétrie laser et réticule holographique.',
    },
    technicalSpecs: 'Contraste +40%, Saturation +80%, Réticule vectoriel temps réel',
  },
  canva: {
    modelId: 'canva',
    aiName: 'Canva AI',
    badge: 'Manga Cel-Shading & Calques',
    color: '#22d3ee',
    taskTitle: 'Manga Anime Shading',
    taskDescription: 'Encrage noir & blanc dynamique, trames de vitesse anime et calques graphiques Canva.',
    filterConfig: {
      filterName: 'Manga Cel-Shading',
      cssFilter: 'contrast(2.2) grayscale(0.85) brightness(1.2)',
      overlayStyle: 'manga',
      accentColor: '#22d3ee',
      description: 'Tracé encre de chine, calques graphiques et lignes de contour appuyées.',
    },
    technicalSpecs: 'Contraste +120%, Niveaux de gris 85%, Surbrillance 120%',
  },
  chatgpt: {
    modelId: 'chatgpt',
    aiName: 'ChatGPT 4o',
    badge: 'VHS Glitch 1994',
    color: '#10b981',
    taskTitle: 'VHS 1994 Glitch',
    taskDescription: 'Scanlines cathodiques CRT, déphasage chromatique RGB et horodatage vintage analogique.',
    filterConfig: {
      filterName: 'VHS 1994 Glitch',
      cssFilter: 'contrast(1.25) saturate(1.5) sepia(0.25) hue-rotate(-10deg)',
      overlayStyle: 'vhs',
      accentColor: '#10b981',
      description: 'Déformation bande magnétique, bruit vidéo analogique et horodatage SP.',
    },
    technicalSpecs: 'Déphasage RGB 3px, Lignes de balayage CRT 480i, Bruit analogique',
  },
  grok: {
    modelId: 'grok',
    aiName: 'Grok 3',
    badge: 'Vision Thermique FLIR',
    color: '#f43f5e',
    taskTitle: 'Vision Thermique Infrarouge',
    taskDescription: 'Spectre fausses couleurs thermique extrême : rouge brûlant, jaune plasma et bleu froid.',
    filterConfig: {
      filterName: 'Vision Thermique Infrarouge',
      cssFilter: 'invert(1) hue-rotate(185deg) saturate(3.5) contrast(1.3)',
      overlayStyle: 'thermal',
      accentColor: '#f43f5e',
      description: 'Gradient infrarouge Predator, fausses couleurs et détection de chaleur.',
    },
    technicalSpecs: 'Inversion de luminance, Saturation x3.5, Gradient thermique 3 zones',
  },
  copilot: {
    modelId: 'copilot',
    aiName: 'Copilot',
    badge: 'Code Matrix CRT',
    color: '#38bdf8',
    taskTitle: 'Code Matrix Digital Rain',
    taskDescription: 'Pluie de caractères binaires vert phosphorescent et émulation d’écran terminal hacker.',
    filterConfig: {
      filterName: 'Code Matrix Digital Rain',
      cssFilter: 'hue-rotate(90deg) contrast(1.6) saturate(2.2)',
      overlayStyle: 'neon_glow',
      accentColor: '#10b981',
      description: 'Cascade de caractères numériques verts et phosphore P1 vert terminal.',
    },
    technicalSpecs: 'Rotation de teinte 90°, Contraste +60%, Saturation +120%',
  },
  perplexi: {
    modelId: 'perplexi',
    aiName: 'Perplexity',
    badge: 'Pellicule 35mm Hollywood',
    color: '#a855f7',
    taskTitle: '35mm Argentique Hollywood',
    taskDescription: 'Grain de pellicule 70mm, virage sepia chaud, vignettage d’optique anamorphique Panavision.',
    filterConfig: {
      filterName: '35mm Argentique Hollywood',
      cssFilter: 'sepia(0.28) contrast(1.18) brightness(1.05) saturate(1.35)',
      overlayStyle: 'film_35mm',
      accentColor: '#f59e0b',
      description: 'Grain organique cinéma 70mm, chromie dorée et douceur argentique.',
    },
    technicalSpecs: 'Émulsion Kodak Vision3 500T, Virage sépia 28%, Vignettage 15%',
  },
};
