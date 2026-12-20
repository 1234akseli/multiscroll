export type AIModelId =
  | 'claude'
  | 'chatgpt'
  | 'grok'
  | 'copilot'
  | 'perplexi'
  | 'midjourney'
  | 'deepseek'
  | 'canva';

export interface AIModelInfo {
  id: AIModelId;
  name: string;
  creator: string;
  badge: string;
  color: string;
  tagline: string;
  avatarBg: string;
}

export interface CreationPlanStep {
  ai: string;
  modelId: AIModelId;
  role: string;
  color: string;
  contribution: string;
}

export interface AICreationPlan {
  id: string;
  mode: 'game' | 'app' | 'filter';
  title: string;
  conceptSummary: string;
  features: string[];
  steps: CreationPlanStep[];
  targetPrompt: string;
  is3dBeta?: boolean;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'ai';
  modelId?: AIModelId;
  text: string;
  timestamp: string;
  gameConfig?: PlayableGameConfig;
  appConfig?: PlayableAppConfig;
  filterConfig?: CustomAIFilter;
  creationPlan?: AICreationPlan;
}

export interface ValidationReportSummary {
  passed: boolean;
  repairPasses: number;
  checksRun: number;
  warnings: string[];
}

export interface PlayableGameConfig {
  gameType: 'cyber_runner' | 'flappy_cosmic' | 'space_shooter' | 'retro_pong' | 'graviton_runner' | 'ninja_slash' | 'custom_procedural';
  title: string;
  genre: string;
  playerColor: string;
  speed: number;
  difficulty: 'facile' | 'normal' | 'hardcore';
  aiCreator?: AIModelId | 'syndicate_6_ai';
  taskDescription?: string;
  playerType?: 'bike' | 'ninja' | 'ship' | 'skater' | 'runner' | 'car' | 'drone' | 'chef' | 'footballer' | 'basketballer' | 'boxer' | 'dj' | 'submarine' | 'tennis' | 'shooter' | 'plane' | 'pirate' | 'wizard' | 'firefighter' | 'dino' | 'golfer' | 'horse' | 'hero' | string;
  environment?: 'rain' | 'space' | 'lava' | 'cyberpunk' | 'storm' | 'ocean' | 'kitchen' | 'stadium' | 'court' | 'ring' | 'disco' | 'grass' | 'sky' | 'castle' | 'dungeon' | 'jungle' | string;
  obstacleType?: string;
  actionType?: 'jump' | 'slash' | 'shoot' | 'boost' | 'cook' | 'shoot_goal' | 'dunk' | 'punch' | 'beat' | 'catch' | 'serve' | 'spell' | 'dash' | 'swing' | 'cannon' | 'roar' | 'water' | string;
  actionLabel?: string;
  playerPrompt?: string;
  engineType?: 'snake' | 'space_shooter' | 'platformer' | 'grid_maze' | 'flappy' | 'brick_breaker' | 'boxing' | 'slasher' | 'penalty' | 'chef' | 'racing' | 'runner' | string;
  customHtml?: string;
  midjourneyArtworkUrl?: string;
  is3dBeta?: boolean;
  gameSeed?: number;
  isRemix?: boolean;
  builtBySixAIs?: boolean;
  sixAiCredits?: Array<{ name: string; role: string; summary: string }>;
  verifiedBugFree?: boolean;
  validationReport?: ValidationReportSummary;
}

export interface PlayableAppConfig {
  appType: 'custom_app' | string;
  title: string;
  categoryLabel: string;
  accentColor: string;
  aiCreator?: AIModelId | 'syndicate_6_ai';
  taskDescription?: string;
  features?: string[];
  playerPrompt?: string;
  customHtml?: string;
  is3dBeta?: boolean;
  builtBySixAIs?: boolean;
  sixAiCredits?: Array<{ name: string; role: string; summary: string }>;
  verifiedBugFree?: boolean;
  validationReport?: ValidationReportSummary;
}

export type ThreeDFilterPreset =
  | 'cyber_visor_3d'
  | 'royal_crown_3d'
  | 'halo_wings_3d'
  | 'holo_fox_ears_3d'
  | 'neon_glasses_3d'
  | 'crystal_orbit_3d'
  | 'demon_horns_3d';

export type LensShaderMode =
  | 'normal'
  | 'beauty'
  | 'bulge'
  | 'pinch'
  | 'mirror_split'
  | 'kaleidoscope'
  | 'pixelate'
  | 'thermal'
  | 'vhs'
  | 'halftone'
  | 'chromatic';

export interface ThreeDCustomNode {
  shape: 'sphere' | 'box' | 'cone' | 'torus' | 'cylinder' | 'octahedron' | 'ring';
  pos: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
  color?: string;
  emissive?: number;
  metalness?: number;
  roughness?: number;
  orbitSpeed?: number;
  bobAmp?: number;
}

export interface CustomAIFilter {
  filterName: string;
  cssFilter: string;
  overlayStyle: 'cyber_hud' | 'vhs' | 'film_35mm' | 'neon_glow' | 'thermal' | 'manga' | 'vampire' | 'matrix' | 'chef' | string;
  accentColor: string;
  description: string;
  playerPrompt?: string;
  customOverlayText?: string;
  headAccessory?: 'crown_gold' | 'flower_crown' | 'cat_ears' | 'dog_ears' | 'horns_demon' | 'halo_angel' | 'chef_toque' | 'pirate_hat' | 'astronaut_helmet' | 'clown_hat' | 'none' | string;
  eyeAccessory?: 'sunglasses_aviator' | 'eyepatch_pirate' | 'vampire_eyes' | 'matrix_glasses' | 'cyborg_eye' | 'clown_makeup' | 'masquerade_mask' | 'none' | string;
  faceDeco?: 'whiskers_cat' | 'fangs_vampire' | 'blush_cute' | 'clown_nose' | 'beard_hipster' | 'scars' | 'frost' | 'none' | string;
  particlesType?: 'sparkles' | 'snow' | 'fire' | 'lightning' | 'butterflies' | 'bubbles' | 'feathers' | 'matrix_rain' | 'hearts' | 'none' | string;
  lensShader?: LensShaderMode;
  beautyLevel?: number;
  soundCue?: 'shutter' | 'synth' | 'laser' | 'coin' | string;
  glowIntensity?: number;
  verifiedFilter?: boolean;
  collaborationMode?: string;
  is3dBeta?: boolean;
  threeDFilterPreset?: ThreeDFilterPreset;
  threeDIntensity?: number;
  threeDParticles?: boolean;
  threeDMetallic?: number;
  threeDPrimaryColor?: string;
  threeDSecondaryColor?: string;
  threeDCustomNodes?: ThreeDCustomNode[];
  canvaDesignId?: string;
  canvaDesignUrl?: string;
  builtBySixAIs?: boolean;
  verifiedBugFree?: boolean;
  validationReport?: ValidationReportSummary;
}
