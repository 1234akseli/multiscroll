import { CustomAIFilter, LensShaderMode } from '../types/ai';
import { synthesizeBizarreConcept } from './fuzzyPrompt';

/**
 * Shared client + server uniqueness, structural fingerprinting, and anti-clone engine
 * for 6-AI Games, Web Apps, AR/3D Filters, and Remixes.
 */

export const UNIQUE_ACCENT_PALETTE = [
  '#06b6d4', // cyan
  '#f97316', // orange
  '#a855f7', // violet
  '#10b981', // emerald
  '#ec4899', // pink
  '#eab308', // gold
  '#3b82f6', // cobalt
  '#f43f5e', // rose
  '#14b8a6', // teal
  '#8b5cf6', // indigo
];

export const UNIQUE_BG_PAIRS: [string, string][] = [
  ['#0b1f33', '#040914'],
  ['#1e1038', '#060410'],
  ['#2b120a', '#090403'],
  ['#0a2824', '#030b0a'],
  ['#29152c', '#09040b'],
  ['#111c3a', '#050812'],
  ['#1f2410', '#070904'],
  ['#261322', '#08040a'],
];

const LENS_ROTATION: LensShaderMode[] = [
  'beauty',
  'chromatic',
  'kaleidoscope',
  'mirror_split',
  'halftone',
  'vhs',
  'bulge',
  'pixelate',
  'pinch',
  'thermal',
];

const PARTICLES_ROTATION = [
  'sparkles',
  'neon_sparks',
  'lightning',
  'fire',
  'snow',
  'butterflies',
  'bubbles',
  'feathers',
  'hearts',
  'matrix_rain',
];

const HEAD_ACCESSORY_ROTATION = [
  'crown_gold',
  'neon_halo',
  'halo_angel',
  'horns_demon',
  'cat_ears',
  'dog_ears',
  'flower_crown',
  'samurai_crest',
  'crown_frost',
  'pirate_hat',
  'astronaut_helmet',
];

const EYE_ACCESSORY_ROTATION = [
  'cyber_neon_glasses',
  'sunglasses_aviator',
  'star_glasses',
  'electric_eyes',
  'cyborg_eye',
  'matrix_glasses',
  'masquerade_mask',
  'vampire_eyes',
];

const FACE_DECO_ROTATION = [
  'cyber_hud',
  'blush_cute',
  'frost',
  'whiskers_cat',
  'scars',
  'beard_hipster',
  'fangs_vampire',
];

const THREE_D_PRESET_ROTATION: NonNullable<CustomAIFilter['threeDFilterPreset']>[] = [
  'cyber_visor_3d',
  'royal_crown_3d',
  'halo_wings_3d',
  'holo_fox_ears_3d',
  'neon_glasses_3d',
  'demon_horns_3d',
  'crystal_orbit_3d',
];

export function computeStringHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((i * 31) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Normalizes HTML so renaming <title>, changing whitespace, or swapping badges alone
 * does NOT bypass clone / identical-remix detection.
 */
export function normalizeHtmlForFingerprint(html?: string | null): string {
  if (!html || typeof html !== 'string') return '';
  return html
    .replace(/<title>[\s\S]*?<\/title>/gi, '<title></title>')
    .replace(/<div id="multiscroll-6ai-badge"[\s\S]*?<\/div>/gi, '')
    .replace(/<script id="multiscroll-mute-bridge"[\s\S]*?<\/script>/gi, '')
    .replace(/<style id="multiscroll-mj-backdrop"[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/data-ms-uid="[^"]*"/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeHtmlFingerprint(html?: string | null): string {
  const norm = normalizeHtmlForFingerprint(html);
  if (!norm) return '';
  return computeStringHash(norm);
}

/**
 * Computes a trait-based fingerprint for AR/3D filters ignoring cosmetic text fields
 * (filterName / description / playerPrompt) so renaming a filter alone never counts as a unique remix.
 */
export function computeFilterFingerprint(filter?: Partial<CustomAIFilter> | null): string {
  if (!filter || typeof filter !== 'object') return '';
  const normNodes = Array.isArray(filter.threeDCustomNodes)
    ? filter.threeDCustomNodes.map((n) => ({
        shape: n.shape,
        pos: Array.isArray(n.pos) ? n.pos.map((v) => Number(Number(v).toFixed(2))) : [],
        color: String(n.color || '').toLowerCase(),
        orbitSpeed: Number(Number(n.orbitSpeed || 0).toFixed(2)),
      }))
    : [];

  const canonical = {
    headAccessory: filter.headAccessory || 'none',
    eyeAccessory: filter.eyeAccessory || 'none',
    faceDeco: filter.faceDeco || 'none',
    particlesType: filter.particlesType || 'none',
    lensShader: filter.lensShader || 'normal',
    cssFilter: String(filter.cssFilter || '').replace(/\s+/g, ' ').trim().toLowerCase(),
    accentColor: String(filter.accentColor || '').trim().toLowerCase(),
    overlayStyle: String(filter.overlayStyle || '').trim().toLowerCase(),
    beautyLevel: Number(Number(filter.beautyLevel || 0).toFixed(2)),
    is3dBeta: Boolean(filter.is3dBeta),
    threeDFilterPreset: filter.threeDFilterPreset || '',
    threeDPrimaryColor: String(filter.threeDPrimaryColor || '').trim().toLowerCase(),
    threeDSecondaryColor: String(filter.threeDSecondaryColor || '').trim().toLowerCase(),
    threeDMetallic: Number(Number(filter.threeDMetallic ?? 0.78).toFixed(2)),
    threeDParticles: filter.threeDParticles !== false,
    threeDCustomNodes: normNodes,
  };
  return computeStringHash(JSON.stringify(canonical));
}

export function areGameCreationsIdentical(
  candidate: { customHtml?: string; engineType?: string; playerColor?: string; genre?: string; speed?: number } | null | undefined,
  original: { customHtml?: string; engineType?: string; playerColor?: string; genre?: string; speed?: number } | null | undefined
): boolean {
  if (!candidate || !original) return false;
  const fpA = computeHtmlFingerprint(candidate.customHtml);
  const fpB = computeHtmlFingerprint(original.customHtml);
  if (fpA && fpB) {
    return fpA === fpB;
  }
  if (!fpA && !fpB) {
    return (
      String(candidate.engineType || '') === String(original.engineType || '') &&
      String(candidate.playerColor || '').toLowerCase() === String(original.playerColor || '').toLowerCase() &&
      String(candidate.genre || '').toLowerCase() === String(original.genre || '').toLowerCase() &&
      Number(candidate.speed || 1) === Number(original.speed || 1)
    );
  }
  return false;
}

export function areAppCreationsIdentical(
  candidate: { customHtml?: string; appType?: string; accentColor?: string; features?: string[] } | null | undefined,
  original: { customHtml?: string; appType?: string; accentColor?: string; features?: string[] } | null | undefined
): boolean {
  if (!candidate || !original) return false;
  const fpA = computeHtmlFingerprint(candidate.customHtml);
  const fpB = computeHtmlFingerprint(original.customHtml);
  if (fpA && fpB) {
    return fpA === fpB;
  }
  if (!fpA && !fpB) {
    return (
      String(candidate.appType || '') === String(original.appType || '') &&
      String(candidate.accentColor || '').toLowerCase() === String(original.accentColor || '').toLowerCase() &&
      JSON.stringify(candidate.features || []) === JSON.stringify(original.features || [])
    );
  }
  return false;
}

export function areFilterCreationsIdentical(
  candidate: Partial<CustomAIFilter> | null | undefined,
  original: Partial<CustomAIFilter> | null | undefined
): boolean {
  if (!candidate || !original) return false;
  const fpA = computeFilterFingerprint(candidate);
  const fpB = computeFilterFingerprint(original);
  return Boolean(fpA && fpB && fpA === fpB);
}

/**
 * Picks an accent hex color that strictly differs from `avoidColor` using `seed`.
 */
export function pickDistinctAccentColor(seed: number, avoidColor?: string): string {
  const avoid = String(avoidColor || '').trim().toLowerCase();
  const candidates = UNIQUE_ACCENT_PALETTE.filter((c) => c.toLowerCase() !== avoid);
  const idx = Math.abs(Math.floor(seed)) % candidates.length;
  return candidates[idx] || '#06b6d4';
}

/**
 * Applies genuine visual + structural CSS/runtime mutation to an HTML game or app
 * if its normalized fingerprint still collides with an existing creation or Remix source.
 */
export function injectDistinctHtmlVariation(
  html: string,
  opts: {
    mode: 'game' | 'app';
    seed: number;
    accentColor?: string;
    isRemix?: boolean;
    variantTag?: string;
  }
): { html: string; accentColor: string } {
  const nextAccent = pickDistinctAccentColor(opts.seed, opts.accentColor);
  const bgPair = UNIQUE_BG_PAIRS[Math.abs(Math.floor(opts.seed)) % UNIQUE_BG_PAIRS.length];
  const hueShift = ((Math.abs(Math.floor(opts.seed)) % 5) + 1) * 14;
  const uid = `ms_${Math.abs(Math.floor(opts.seed)).toString(36)}_${hueShift}`;
  const label = opts.variantTag || (opts.isRemix ? 'Remix Édition' : 'Édition Unique');

  const styleBlock = `<style id="ms-unique-${uid}">:root{--accent:${nextAccent};--ms-bg-a:${bgPair[0]};--ms-bg-b:${bgPair[1]};}body{background:radial-gradient(circle at ${(opts.seed % 60) + 20}% ${(opts.seed % 40) + 15}%, ${bgPair[0]} 0%, ${bgPair[1]} 85%) !important;}canvas{filter:drop-shadow(0 0 8px ${nextAccent}55);}.btn,.btn-accent{background:linear-gradient(135deg,${nextAccent},#6366f1) !important;}</style>`;
  const runtimeScript = `<script id="ms-var-${uid}">window.__msVariantSeed=${Math.abs(Math.floor(opts.seed))};window.__msAccent='${nextAccent}';window.__msVariantTag='${label.replace(/'/g, '')}';</script>`;

  let out = html;
  if (/<\/head>/i.test(out)) {
    out = out.replace(/<\/head>/i, `${styleBlock}${runtimeScript}</head>`);
  } else {
    out = `${styleBlock}${runtimeScript}${out}`;
  }
  return { html: out, accentColor: nextAccent };
}

export interface SynthesizedThreeDNode {
  shape: 'box' | 'sphere' | 'cone' | 'torus' | 'cylinder' | 'octahedron' | 'ring';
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

/**
 * Generates a bespoke 6–10 part procedural 3D node sculpture strictly matching the prompt's theme
 * while varying positions, geometry shapes, tilts, scale, and motion uniquely per seed.
 */
export function synthesizeThemeThreeDNodes(
  promptOrTheme: string,
  seed: number,
  primaryColor: string,
  secondaryColor: string,
  metallic = 0.78
): SynthesizedThreeDNode[] {
  const s = Math.abs(Math.floor(seed || Date.now()));
  const p = String(promptOrTheme || '').toLowerCase();
  const rnd = (offset: number) => {
    const x = Math.sin(s * 0.0173 + offset * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  };
  const nodes: SynthesizedThreeDNode[] = [];
  const gold = '#facc15';
  const ember = '#f97316';
  const sharpShapes: SynthesizedThreeDNode['shape'][] = ['cone', 'octahedron', 'cylinder', 'box'];
  const smoothShapes: SynthesizedThreeDNode['shape'][] = ['sphere', 'torus', 'octahedron', 'ring'];

  if (/dragon|feu|flamme|demon|démon|corne|diable|enfer|vampire/i.test(p)) {
    const spread = 0.48 + rnd(1) * 0.25;
    const tilt = 0.28 + rnd(2) * 0.25;
    const tipShape = rnd(3) > 0.5 ? 'cone' : 'octahedron';
    [-1, 1].forEach((dir) => {
      nodes.push({
        shape: 'cone',
        pos: [Number((dir * spread).toFixed(2)), Number((1.18 + rnd(4) * 0.14).toFixed(2)), 0.14],
        rot: [-0.22, 0, dir * -tilt],
        scale: [0.85, Number((1.15 + rnd(5) * 0.35).toFixed(2)), 0.85],
        color: primaryColor,
        emissive: 0.48,
        metalness: metallic,
        roughness: 0.24,
        bobAmp: 0.04,
      });
      nodes.push({
        shape: tipShape,
        pos: [Number((dir * (spread + 0.16)).toFixed(2)), Number((1.58 + rnd(6) * 0.15).toFixed(2)), 0.05],
        rot: [0.2, dir * 0.4, dir * -0.45],
        scale: [0.5, 0.75, 0.5],
        color: rnd(7) > 0.5 ? ember : secondaryColor,
        emissive: 0.7,
        metalness: 0.45,
        roughness: 0.18,
        orbitSpeed: dir * (0.9 + rnd(8) * 0.9),
        bobAmp: 0.08,
      });
    });
    const emberCount = 3 + (s % 3);
    for (let i = 0; i < emberCount; i++) {
      const ang = (i / emberCount) * Math.PI * 2 + rnd(9 + i) * 0.8;
      nodes.push({
        shape: i % 2 === 0 ? 'octahedron' : 'torus',
        pos: [Number((Math.cos(ang) * 1.15).toFixed(2)), Number((0.4 + rnd(15 + i) * 0.7).toFixed(2)), Number((Math.sin(ang) * 0.65).toFixed(2))],
        scale: [0.45, 0.45, 0.45],
        color: i % 2 === 0 ? ember : secondaryColor,
        emissive: 0.6,
        metalness: 0.5,
        roughness: 0.2,
        orbitSpeed: (i % 2 === 0 ? 1 : -1) * (1.1 + rnd(20 + i) * 0.8),
        bobAmp: 0.09,
      });
    }
    return nodes;
  }

  if (/couronne|royal|roi|reine|princess|or\b|gold|prince/i.test(p)) {
    const spikes = 5 + (s % 4);
    const radius = 0.76 + rnd(1) * 0.16;
    const crownY = 0.96 + rnd(2) * 0.14;
    nodes.push({
      shape: 'torus',
      pos: [0, Number(crownY.toFixed(2)), 0],
      rot: [Math.PI / 2, 0, 0],
      scale: [Number((radius * 1.9).toFixed(2)), Number((radius * 1.9).toFixed(2)), 0.75],
      color: primaryColor,
      emissive: 0.35,
      metalness: Math.max(0.75, metallic),
      roughness: 0.18,
    });
    const spireShape = sharpShapes[s % 2];
    for (let i = 0; i < spikes; i++) {
      const ang = (i / spikes) * Math.PI * 2 + rnd(3) * 0.4;
      nodes.push({
        shape: spireShape,
        pos: [Number((Math.cos(ang) * radius).toFixed(2)), Number((crownY + 0.28 + (i % 2) * 0.08).toFixed(2)), Number((Math.sin(ang) * radius * 0.85).toFixed(2))],
        scale: [0.55, Number((0.68 + (i % 2) * 0.24).toFixed(2)), 0.55],
        color: i % 2 === 0 ? primaryColor : gold,
        emissive: 0.45,
        metalness: 0.9,
        roughness: 0.15,
        bobAmp: 0.03,
      });
    }
    nodes.push({
      shape: 'octahedron',
      pos: [0, Number((crownY + 0.35).toFixed(2)), Number((radius + 0.05).toFixed(2))],
      scale: [0.52, 0.68, 0.42],
      color: secondaryColor,
      emissive: 0.75,
      metalness: 0.25,
      roughness: 0.08,
      orbitSpeed: 1.4,
    });
    return nodes;
  }

  if (/chat|cat|renard|fox|chien|dog|loup|lapin|animal|oreille/i.test(p)) {
    const earX = 0.54 + rnd(1) * 0.18;
    const earTilt = 0.18 + rnd(2) * 0.22;
    const earShape = /chien|dog/i.test(p) ? 'capsule' in THREE_D_FALLBACK_MAP ? 'cylinder' : 'cylinder' : 'cone';
    [-1, 1].forEach((dir) => {
      nodes.push({
        shape: earShape,
        pos: [Number((dir * earX).toFixed(2)), Number((1.16 + rnd(3) * 0.14).toFixed(2)), 0.12],
        rot: [0, 0, dir * -earTilt],
        scale: [/chien|dog/i.test(p) ? 0.9 : 1.05, Number((1.0 + rnd(4) * 0.3).toFixed(2)), 0.65],
        color: primaryColor,
        emissive: 0.38,
        metalness: metallic * 0.7,
        roughness: 0.28,
        bobAmp: 0.05,
      });
      nodes.push({
        shape: smoothShapes[(s + (dir > 0 ? 1 : 0)) % 3],
        pos: [Number((dir * (earX - 0.05)).toFixed(2)), Number((1.14 + rnd(5) * 0.1).toFixed(2)), 0.25],
        rot: [0, 0, dir * -earTilt],
        scale: [0.46, 0.56, 0.42],
        color: secondaryColor,
        emissive: 0.55,
        metalness: 0.3,
        roughness: 0.2,
      });
    });
    const charmCount = 3 + (s % 2);
    for (let i = 0; i < charmCount; i++) {
      const a = (i / charmCount) * Math.PI * 2;
      nodes.push({
        shape: i % 2 === 0 ? 'sphere' : 'octahedron',
        pos: [Number((Math.cos(a) * 1.15).toFixed(2)), Number((0.35 + (i % 2) * 0.45).toFixed(2)), Number((Math.sin(a) * 0.6).toFixed(2))],
        scale: [0.38, 0.38, 0.38],
        color: i % 2 === 0 ? secondaryColor : primaryColor,
        emissive: 0.65,
        orbitSpeed: (i % 2 === 0 ? 1.2 : -1.1),
        bobAmp: 0.09,
      });
    }
    return nodes;
  }

  if (/ange|angel|halo|aile|wing|celest|céleste|fleur|flower|papillon/i.test(p)) {
    const haloTilt = 1.25 + rnd(1) * 0.35;
    nodes.push({
      shape: 'ring',
      pos: [0, Number((1.28 + rnd(2) * 0.16).toFixed(2)), 0],
      rot: [haloTilt, Number((rnd(3) * 0.3 - 0.15).toFixed(2)), 0],
      scale: [0.95, 0.95, 0.95],
      color: primaryColor,
      emissive: 0.65,
      metalness: 0.88,
      roughness: 0.12,
      orbitSpeed: 0.65,
      bobAmp: 0.06,
    });
    const featherCount = 4 + (s % 4);
    for (let i = 0; i < featherCount; i++) {
      const side = i < featherCount / 2 ? -1 : 1;
      const idx = i % Math.ceil(featherCount / 2);
      nodes.push({
        shape: i % 2 === 0 ? 'octahedron' : 'sphere',
        pos: [Number((side * (0.88 + idx * 0.24)).toFixed(2)), Number((0.45 + idx * 0.28).toFixed(2)), Number((-0.25 + idx * 0.08).toFixed(2))],
        rot: [0, 0, side * -0.45],
        scale: [0.55, 0.85, 0.32],
        color: i % 2 === 0 ? secondaryColor : primaryColor,
        emissive: 0.5,
        metalness: 0.35,
        roughness: 0.2,
        bobAmp: 0.11,
      });
    }
    return nodes;
  }

  if (/lunette|glass|cyber|visor|vis[eè]re|neon|n[eé]on|matrix|robot|mecha|futur|holo/i.test(p)) {
    const eyeSpan = 0.42 + rnd(1) * 0.14;
    const eyeShape: SynthesizedThreeDNode['shape'] = rnd(2) > 0.5 ? 'torus' : 'box';
    [-1, 1].forEach((dir) => {
      nodes.push({
        shape: eyeShape,
        pos: [Number((dir * eyeSpan).toFixed(2)), Number((0.2 + rnd(3) * 0.08).toFixed(2)), 0.72],
        rot: [0, dir * 0.12, Number((rnd(4) * 0.15).toFixed(2))],
        scale: eyeShape === 'box' ? [1.25, 0.55, 0.28] : [0.78, 0.78, 0.78],
        color: primaryColor,
        emissive: 0.62,
        metalness: metallic,
        roughness: 0.16,
      });
      nodes.push({
        shape: 'octahedron',
        pos: [Number((dir * (eyeSpan + 0.5)).toFixed(2)), Number((0.22 + rnd(5) * 0.15).toFixed(2)), 0.35],
        scale: [0.46, 0.46, 0.46],
        color: secondaryColor,
        emissive: 0.72,
        metalness: 0.9,
        roughness: 0.15,
        orbitSpeed: dir * (1.2 + rnd(6) * 0.8),
        bobAmp: 0.06,
      });
    });
    nodes.push({
      shape: 'cylinder',
      pos: [0, 0.22, 0.72],
      rot: [0, 0, Math.PI / 2],
      scale: [0.22, 0.65, 0.22],
      color: secondaryColor,
      emissive: 0.5,
      metalness: 0.92,
      roughness: 0.14,
    });
    nodes.push({
      shape: 'ring',
      pos: [0, Number((0.92 + rnd(7) * 0.22).toFixed(2)), 0],
      rot: [Math.PI / 2.3, Number((rnd(8) * 0.5 - 0.25).toFixed(2)), 0],
      scale: [1.05, 1.05, 1.05],
      color: primaryColor,
      emissive: 0.48,
      orbitSpeed: -0.9,
      bobAmp: 0.05,
    });
    return nodes;
  }

  // 8 Distinct Generative 3D AR Topologies driven by semantic concept + seed
  const concept = synthesizeBizarreConcept(promptOrTheme, s);
  const topo = concept.threeDNodeTopology;

  if (topo === 'tentacle_bloom') {
    for (let t = 0; t < 6; t++) {
      const a = (t / 6) * Math.PI * 2 + rnd(1) * 0.4;
      for (let seg = 0; seg < 2; seg++) {
        nodes.push({
          shape: seg === 0 ? 'cylinder' : 'sphere',
          pos: [Number((Math.cos(a) * (0.95 + seg * 0.32)).toFixed(2)), Number((0.45 + seg * 0.45).toFixed(2)), Number((Math.sin(a) * 0.65).toFixed(2))],
          rot: [0.3 * Math.sin(a), 0, -0.45 * Math.cos(a)],
          scale: seg === 0 ? [0.22, 0.72, 0.22] : [0.32, 0.32, 0.32],
          color: t % 2 === 0 ? primaryColor : secondaryColor,
          emissive: 0.52,
          metalness: metallic * 0.7,
          roughness: 0.22,
          orbitSpeed: (t % 2 === 0 ? 0.5 : -0.5),
          bobAmp: 0.1,
        });
      }
    }
    return nodes;
  }

  if (topo === 'spiral_helix') {
    for (let i = 0; i < 8; i++) {
      const a = i * 0.85 + rnd(2);
      const r = 0.82 + (i % 2) * 0.28;
      nodes.push({
        shape: i % 3 === 0 ? 'octahedron' : i % 2 === 0 ? 'sphere' : 'torus',
        pos: [Number((Math.cos(a) * r).toFixed(2)), Number((-0.15 + i * 0.22).toFixed(2)), Number((Math.sin(a) * r * 0.7).toFixed(2))],
        rot: [rnd(10 + i), a, 0],
        scale: [0.36, 0.36, 0.36],
        color: i % 2 === 0 ? primaryColor : secondaryColor,
        emissive: 0.64,
        metalness: metallic,
        roughness: 0.16,
        orbitSpeed: 1.1,
        bobAmp: 0.06,
      });
    }
    return nodes;
  }

  if (topo === 'fungal_halo') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      nodes.push({
        shape: 'cylinder',
        pos: [Number((Math.cos(a) * 0.95).toFixed(2)), 0.78, Number((Math.sin(a) * 0.65).toFixed(2))],
        scale: [0.16, 0.42, 0.16],
        color: '#f8fafc',
        emissive: 0.25,
        bobAmp: 0.05,
      });
      nodes.push({
        shape: 'cone',
        pos: [Number((Math.cos(a) * 0.95).toFixed(2)), 1.05, Number((Math.sin(a) * 0.65).toFixed(2))],
        scale: [0.58, 0.36, 0.58],
        color: i % 2 === 0 ? primaryColor : secondaryColor,
        emissive: 0.58,
        orbitSpeed: 0.45,
        bobAmp: 0.05,
      });
    }
    return nodes;
  }

  if (topo === 'mech_totem') {
    [-0.95, 0.95].forEach((side, idx) => {
      nodes.push({
        shape: 'box',
        pos: [side, 0.55, 0.15],
        rot: [0, 0, side * 0.15],
        scale: [0.42, 1.05, 0.42],
        color: idx === 0 ? primaryColor : secondaryColor,
        emissive: 0.48,
        metalness: 0.9,
        roughness: 0.18,
      });
      nodes.push({
        shape: 'cylinder',
        pos: [side, 1.2, 0.15],
        scale: [0.18, 0.45, 0.18],
        color: '#facc15',
        emissive: 0.65,
        bobAmp: 0.08,
      });
    });
    nodes.push({
      shape: 'torus',
      pos: [0, 1.25, 0],
      rot: [Math.PI / 2.2, 0, 0],
      scale: [0.95, 0.95, 0.6],
      color: secondaryColor,
      emissive: 0.55,
      orbitSpeed: 0.9,
    });
    return nodes;
  }

  if (topo === 'fruit_arc' || topo === 'floating_crown') {
    const count = 6 + (s % 3);
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * 0.78 + (i / Math.max(1, count - 1)) * (Math.PI * 1.56);
      nodes.push({
        shape: i % 2 === 0 ? 'sphere' : 'octahedron',
        pos: [Number((Math.sin(ang) * 1.02).toFixed(2)), Number((1.05 + Math.cos(ang) * 0.35).toFixed(2)), Number((Math.cos(ang) * 0.38).toFixed(2))],
        scale: [0.42, 0.52, 0.42],
        color: i % 2 === 0 ? primaryColor : secondaryColor,
        emissive: 0.55,
        metalness: metallic * 0.8,
        roughness: 0.2,
        bobAmp: 0.07,
      });
    }
    return nodes;
  }

  if (topo === 'surreal_eye') {
    nodes.push({
      shape: 'sphere',
      pos: [0, 1.18, 0.48],
      scale: [0.68, 0.68, 0.48],
      color: '#f8fafc',
      emissive: 0.32,
      bobAmp: 0.04,
    });
    nodes.push({
      shape: 'octahedron',
      pos: [0, 1.18, 0.74],
      scale: [0.34, 0.34, 0.22],
      color: primaryColor,
      emissive: 0.8,
      orbitSpeed: 1.5,
    });
    nodes.push({
      shape: 'ring',
      pos: [0, 1.18, 0.42],
      scale: [1.18, 0.78, 0.6],
      color: secondaryColor,
      emissive: 0.6,
      orbitSpeed: -0.8,
    });
    return nodes;
  }

  // prism_orbit default with prompt-driven variety
  const count = 5 + (s % 5);
  const baseRadius = 0.95 + rnd(1) * 0.45;
  const ringTilt = 0.7 + rnd(2) * 1.1;
  nodes.push({
    shape: s % 2 === 0 ? 'ring' : 'torus',
    pos: [0, Number((0.45 + rnd(3) * 0.4).toFixed(2)), 0.1],
    rot: [ringTilt, Number((rnd(4) * 0.6 - 0.3).toFixed(2)), 0],
    scale: [Number((0.9 + rnd(5) * 0.4).toFixed(2)), Number((0.9 + rnd(5) * 0.4).toFixed(2)), 0.85],
    color: secondaryColor,
    emissive: 0.46,
    metalness: metallic,
    roughness: 0.18,
    orbitSpeed: (s % 2 === 0 ? 1 : -1) * (0.7 + rnd(6) * 0.7),
    bobAmp: 0.05,
  });
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rnd(10 + i) * 0.5;
    const rad = baseRadius * (0.78 + rnd(20 + i) * 0.42);
    const shape = sharpShapes[(s + i) % sharpShapes.length];
    const scl = Number((0.42 + rnd(30 + i) * 0.42).toFixed(2));
    nodes.push({
      shape,
      pos: [
        Number((Math.cos(a) * rad).toFixed(2)),
        Number((0.25 + Math.sin(a * 2 + s) * 0.55 + (i % 2) * 0.25).toFixed(2)),
        Number((Math.sin(a) * rad * 0.75).toFixed(2)),
      ],
      rot: [Number((rnd(40 + i) * 1.4).toFixed(2)), Number(a.toFixed(2)), Number((rnd(50 + i) * 1.1).toFixed(2))],
      scale: [scl, Number((scl * (0.85 + rnd(60 + i) * 0.6)).toFixed(2)), scl],
      color: i % 2 === 0 ? primaryColor : secondaryColor,
      emissive: 0.55,
      metalness: metallic,
      roughness: i % 2 === 0 ? 0.16 : 0.38,
      orbitSpeed: (i % 2 === 0 ? 1 : -1) * Number((0.8 + rnd(70 + i) * 1.1).toFixed(2)),
      bobAmp: Number((0.05 + rnd(80 + i) * 0.08).toFixed(2)),
    });
  }
  return nodes;
}

const THREE_D_FALLBACK_MAP = { capsule: true };

function pickThemeCompatibleParticles(prompt: string, seed: number, avoid?: string): string {
  const p = prompt.toLowerCase();
  let pool: string[] = PARTICLES_ROTATION;
  if (/dragon|feu|flamme|demon|démon|enfer|volcan/i.test(p)) {
    pool = ['fire', 'neon_sparks', 'lightning', 'sparkles'];
  } else if (/neige|glace|hiver|frost|polaire/i.test(p)) {
    pool = ['snow', 'sparkles', 'bubbles'];
  } else if (/eau|mer|oc[eé]an|aqua|plong/i.test(p)) {
    pool = ['bubbles', 'sparkles', 'snow'];
  } else if (/ange|angel|c[eé]leste|amour|coeur|cœur|kawaii/i.test(p)) {
    pool = ['feathers', 'hearts', 'sparkles', 'butterflies'];
  } else if (/fleur|printemps|papillon|nature/i.test(p)) {
    pool = ['butterflies', 'sparkles', 'hearts'];
  } else if (/matrix|hacker|cyber|n[eé]on|robot|futur/i.test(p)) {
    pool = ['neon_sparks', 'matrix_rain', 'lightning', 'sparkles'];
  }
  const filtered = pool.filter((x) => x !== avoid);
  const usePool = filtered.length > 0 ? filtered : pool;
  return usePool[Math.abs(Math.floor(seed)) % usePool.length] || 'sparkles';
}

/**
 * Guarantees an AR / 3D filter is genuinely mutated relative to `avoidFilter`
 * (or relative to `avoidFingerprint`), changing palette, shaders, accessories/particles & 3D params
 * while preserving the user's requested theme traits.
 */
export function mutateArFilterForUniqueness(
  base: CustomAIFilter,
  opts: {
    seed: number;
    avoidFilter?: Partial<CustomAIFilter> | null;
    avoidFingerprints?: Set<string>;
    isRemix?: boolean;
  }
): CustomAIFilter {
  const s = Math.abs(Math.floor(opts.seed || Date.now()));
  const avoidFp = opts.avoidFilter ? computeFilterFingerprint(opts.avoidFilter) : '';
  const candidate: CustomAIFilter = { ...base };
  const themeHint = `${base.playerPrompt || ''} ${base.filterName || ''} ${base.overlayStyle || ''} ${base.headAccessory || ''} ${base.eyeAccessory || ''}`;
  const preserveCoreTheme = !opts.isRemix && Boolean((base.playerPrompt || '').trim());

  const shouldReject = (f: CustomAIFilter) => {
    const fp = computeFilterFingerprint(f);
    if (avoidFp && fp === avoidFp) return true;
    if (opts.avoidFingerprints && opts.avoidFingerprints.has(fp)) return true;
    return false;
  };

  for (let attempt = 0; attempt < 10; attempt++) {
    const stepSeed = s + attempt * 131 + (opts.isRemix ? 409 : 0);
    const nextAccent = pickDistinctAccentColor(stepSeed, candidate.accentColor);
    const nextSecondary = pickDistinctAccentColor(stepSeed + 3, nextAccent);

    candidate.accentColor = nextAccent;
    candidate.threeDPrimaryColor = nextAccent;
    candidate.threeDSecondaryColor = nextSecondary;

    // Rotate particles within theme-compatible set & vary lens shader cleanly
    candidate.particlesType = pickThemeCompatibleParticles(
      themeHint,
      stepSeed,
      attempt === 0 ? candidate.particlesType : undefined
    );

    const safeNormalShaders: LensShaderMode[] = base.lensShader && base.lensShader !== 'normal'
      ? LENS_ROTATION
      : ['normal', 'beauty', 'chromatic', 'halftone', 'vhs', 'kaleidoscope'];
    const curLens = candidate.lensShader || 'normal';
    const nextLensChoices = safeNormalShaders.filter((l) => l !== curLens);
    candidate.lensShader = nextLensChoices[(stepSeed + 1) % nextLensChoices.length] || 'chromatic';
    if (candidate.lensShader === 'beauty') {
      candidate.beautyLevel = Number((0.45 + ((stepSeed % 4) * 0.12)).toFixed(2));
    }

    // Keep clarity crisp while introducing distinct color grading
    const contrast = (1.12 + ((stepSeed % 7) * 0.03)).toFixed(2);
    const saturate = (1.16 + (((stepSeed >> 2) % 8) * 0.04)).toFixed(2);
    const bright = (1.02 + (((stepSeed >> 3) % 4) * 0.02)).toFixed(2);
    candidate.cssFilter = `contrast(${contrast}) saturate(${saturate}) brightness(${bright})`;

    if (opts.isRemix || (!preserveCoreTheme && attempt >= 1)) {
      if (!candidate.headAccessory || candidate.headAccessory === 'none' || opts.isRemix || attempt >= 2) {
        const heads = HEAD_ACCESSORY_ROTATION.filter((h) => h !== candidate.headAccessory);
        candidate.headAccessory = heads[stepSeed % heads.length];
      }
      if (!candidate.eyeAccessory || candidate.eyeAccessory === 'none' || opts.isRemix || attempt >= 3) {
        const eyes = EYE_ACCESSORY_ROTATION.filter((e) => e !== candidate.eyeAccessory);
        candidate.eyeAccessory = eyes[(stepSeed + 2) % eyes.length];
      }
      if (!candidate.faceDeco || candidate.faceDeco === 'none' || opts.isRemix || attempt >= 4) {
        const decos = FACE_DECO_ROTATION.filter((d) => d !== candidate.faceDeco);
        candidate.faceDeco = decos[(stepSeed + 1) % decos.length];
      }
    } else if (attempt >= 1) {
      // Enrich empty optional slots coherently with prompt's semantic concept
      const enrichConcept = synthesizeBizarreConcept(themeHint, stepSeed);
      if (!candidate.headAccessory || candidate.headAccessory === 'none') {
        candidate.headAccessory = enrichConcept.arHeadAccessory;
      }
      if (!candidate.faceDeco || candidate.faceDeco === 'none') {
        candidate.faceDeco = enrichConcept.arFaceDeco;
      }
    }

    if (candidate.is3dBeta || candidate.threeDFilterPreset) {
      const presets = THREE_D_PRESET_ROTATION.filter((p) => p !== candidate.threeDFilterPreset);
      if (opts.isRemix || (!preserveCoreTheme && attempt >= 1)) {
        candidate.threeDFilterPreset = presets[stepSeed % presets.length];
      }
      candidate.threeDMetallic = Number((0.48 + ((stepSeed % 5) * 0.1)).toFixed(2));
      candidate.threeDCustomNodes = synthesizeThemeThreeDNodes(
        themeHint,
        stepSeed,
        nextAccent,
        nextSecondary,
        candidate.threeDMetallic
      );
    }

    if (!shouldReject(candidate)) {
      return candidate;
    }
  }

  return candidate;
}
