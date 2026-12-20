/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { GamePromptTheme } from './bespokeGameEngines';
import { deriveSeededVariant, escHtml } from './bespokeGameEngines';
import { synthesizeBizarreConcept } from './fuzzyPrompt';

export type ThreeDThemeKind =
  | 'soccer'
  | 'racing'
  | 'fighting'
  | 'cooking'
  | 'dragon'
  | 'pirate'
  | 'dino'
  | 'ninja'
  | 'cat_dog'
  | 'ocean'
  | 'magic'
  | 'horror'
  | 'snow'
  | 'space'
  | 'cyber'
  | 'arcade'
  | 'bizarre';

export function detectThreeDThemeKind(prompt: string, archetype: string): ThreeDThemeKind {
  const p = (prompt || '').toLowerCase();
  if (archetype === 'soccer_match' || /\b(foot|soccer|penalty|gardien|ballon)\b/.test(p)) return 'soccer';
  if (archetype === 'racing_gp' || /\b(course|f1|voiture|rallye|circuit|kart|drift|moto)\b/.test(p)) return 'racing';
  if (archetype === 'fighting_duel' || /\b(boxe|combat|baston|karate|karaté|mma|fight|duel|ring)\b/.test(p)) return 'fighting';
  if (archetype === 'cooking_kitchen' || /\b(cuisine|chef|burger|pizza|sushi|gateau|gâteau|resto|patiss)\b/.test(p)) return 'cooking';
  if (/\b(dragon|flamme|wyvern)\b/.test(p)) return 'dragon';
  if (/\b(pirate|corsaire|navire|tr[eé]sor|kraken)\b/.test(p)) return 'pirate';
  if (/\b(dino|dinosaure|t-rex|jurass|raptor)\b/.test(p)) return 'dino';
  if (/\b(ninja|samoura|samurai|shinobi|katana|shuriken)\b/.test(p)) return 'ninja';
  if (/\b(chat|chien|chiot|chaton|lapin|loup|renard|lion|tigre)\b/.test(p)) return 'cat_dog';
  if (/\b(oc[eé]an|ocean|requin|sous-marin|aquarium|plong[eé]e)\b/.test(p)) return 'ocean';
  if (/\b(magie|sorcier|mage|baguette|f[eé]e)\b/.test(p)) return 'magic';
  if (/\b(horreur|zombie|vampire|fant[oô]me|halloween|squelette)\b/.test(p)) return 'horror';
  if (/\b(neige|glace|ski|snow|hiver|pingouin|polaire)\b/.test(p)) return 'snow';
  if (/\b(espace|alien|cosmos|galact|vaisseau|fus[eé]e|astre)\b/.test(p) && !/\b(banane|fromage|poulpe|chaussette|grille|champignon|canard|lama|disco)\b/.test(p)) return 'space';
  if (/\b(cyber|robot|mecha|drone)\b/.test(p) && !/\b(banane|fromage|poulpe|chaussette|grille|champignon|canard|lama|disco)\b/.test(p)) return 'cyber';
  if (/\b(arcade|retro|r[eé]tro|borne|8-bit|pixel)\b/.test(p)) return 'arcade';
  return 'bizarre';
}

interface ThemeVisualSpec {
  skyHex: number;
  floorHex: number;
  rimHex: number;
  secondaryHex: number;
  fogDensity: number;
  worldLabel: string;
  dashLabel: string;
  novaLabel: string;
}

function pickThemeVisuals(
  kind: ThreeDThemeKind,
  sv: ReturnType<typeof deriveSeededVariant>,
  ui: GamePromptTheme['uiStrings']
): ThemeVisualSpec {
  const skyNum = Number.parseInt(sv.bgTop.replace('#', ''), 16) || 0x0b1f33;
  const secNum = Number.parseInt(sv.secondaryAccent.replace('#', ''), 16) || 0x38bdf8;
  const pickFrom = <T,>(arr: T[]): T => arr[Math.floor(sv.rng() * arr.length)];

  switch (kind) {
    case 'soccer':
      return {
        skyHex: pickFrom([0x0b1f33, 0x09192e, 0x162238, 0x0c2420]),
        floorHex: pickFrom([0x15803d, 0x166534, 0x047857, 0x155e75]),
        rimHex: secNum,
        secondaryHex: 0xfacc15,
        fogDensity: 0.018 + sv.rng() * 0.008,
        worldLabel: pickFrom(['Stade Étoile', 'Arène Nuit', 'Coupe 3D', 'Stade Émeraude']),
        dashLabel: `⚡ ${ui.kickLeft}`,
        novaLabel: `⚽ ${ui.kickShoot}`,
      };
    case 'racing':
      return {
        skyHex: pickFrom([0x090f22, 0x1c0f24, 0x261208, 0x081c28]),
        floorHex: pickFrom([0x1e293b, 0x27272a, 0x1e1b4b, 0x292524]),
        rimHex: secNum,
        secondaryHex: 0xf97316,
        fogDensity: 0.016 + sv.rng() * 0.01,
        worldLabel: pickFrom(['Circuit Nuit', 'Canyon Turbo', 'Autoroute Néon', 'Glacier GP']),
        dashLabel: '⚡ Nitro',
        novaLabel: '🦘 Saut Turbo',
      };
    case 'fighting':
      return {
        skyHex: pickFrom([0x240b18, 0x140d2b, 0x2a1008, 0x0c192c]),
        floorHex: pickFrom([0x1e1b4b, 0x311020, 0x18181b, 0x0f172a]),
        rimHex: 0xf43f5e,
        secondaryHex: 0xfacc15,
        fogDensity: 0.02 + sv.rng() * 0.007,
        worldLabel: pickFrom(['Dojo 3D', 'Ring Suprême', 'Arène Titans', 'Cage Cyber']),
        dashLabel: `⚡ ${ui.fastAtk}`,
        novaLabel: `💥 ${ui.uppercutAtk}`,
      };
    case 'cooking':
      return {
        skyHex: pickFrom([0x2a1408, 0x1e1429, 0x0e2421, 0x291810]),
        floorHex: pickFrom([0x451a03, 0x3f2e21, 0x1e293b, 0x312e81]),
        rimHex: 0xfb923c,
        secondaryHex: 0x34d399,
        fogDensity: 0.017 + sv.rng() * 0.006,
        worldLabel: pickFrom(['Grill 3D', 'Atelier Chef', 'Bistrot Néon', 'Cuisine Express']),
        dashLabel: `🔪 ${ui.prepBtn}`,
        novaLabel: `🔥 ${ui.serveBtn}`,
      };
    case 'dragon':
      return {
        skyHex: pickFrom([0x2d0b07, 0x1f0a1d, 0x341106, 0x140818]),
        floorHex: pickFrom([0x27120c, 0x1c1917, 0x2b1018, 0x1f1410]),
        rimHex: 0xf97316,
        secondaryHex: 0xfacc15,
        fogDensity: 0.021 + sv.rng() * 0.009,
        worldLabel: pickFrom(['Pic Volcan', 'Citadelle Feu', 'Ciel Dragon', 'Gouffre Pyros']),
        dashLabel: '🪽 Envol',
        novaLabel: '🔥 Souffle Feu',
      };
    case 'pirate':
      return {
        skyHex: pickFrom([0x0a253a, 0x0f1d36, 0x082e38, 0x1b1530]),
        floorHex: pickFrom([0x0369a1, 0x0c4a6e, 0x0e7490, 0x1e3a5f]),
        rimHex: 0x38bdf8,
        secondaryHex: 0xfbbf24,
        fogDensity: 0.018 + sv.rng() * 0.007,
        worldLabel: pickFrom(['Mer Kraken', 'Baie Corsaire', 'Archipel Or', 'Lagon Brume']),
        dashLabel: '⛵ Virement',
        novaLabel: '💣 Bordée',
      };
    case 'dino':
      return {
        skyHex: pickFrom([0x132a18, 0x291a0a, 0x0f2422, 0x1e260f]),
        floorHex: pickFrom([0x14532d, 0x365314, 0x3f2e18, 0x1b4332]),
        rimHex: 0x22c55e,
        secondaryHex: 0xf59e0b,
        fogDensity: 0.019 + sv.rng() * 0.007,
        worldLabel: pickFrom(['Vallée T-Rex', 'Jungle Crétacé', 'Volcan Dino', 'Canyon Jurassique']),
        dashLabel: '🦖 Bond',
        novaLabel: '🔊 Rugissement',
      };
    case 'ninja':
      return {
        skyHex: pickFrom([0x240b18, 0x0f1026, 0x1d0b24, 0x141824]),
        floorHex: pickFrom([0x18181b, 0x271322, 0x1e1b4b, 0x0f172a]),
        rimHex: 0xf43f5e,
        secondaryHex: 0x22d3ee,
        fogDensity: 0.02 + sv.rng() * 0.008,
        worldLabel: pickFrom(['Toits Shinobi', 'Temple Torii', 'Lune Rouge', 'Dojo Ombre']),
        dashLabel: '💨 Shunpo',
        novaLabel: '🌀 Shuriken x5',
      };
    case 'cat_dog':
      return {
        skyHex: pickFrom([0x1e1b4b, 0x2a1430, 0x0f2a24, 0x291c0d]),
        floorHex: pickFrom([0x166534, 0x312e81, 0x3b2f2f, 0x0f766e]),
        rimHex: 0xf472b6,
        secondaryHex: 0xfacc15,
        fogDensity: 0.016 + sv.rng() * 0.007,
        worldLabel: pickFrom(['Parc Solaire', 'Toits Félins', 'Jardin Pop', 'Avenue Patte']),
        dashLabel: '🐾 Bond Agile',
        novaLabel: '✨ Miaulement',
      };
    case 'ocean':
      return {
        skyHex: pickFrom([0x042336, 0x062c43, 0x041e2e, 0x091c3a]),
        floorHex: pickFrom([0x0c4a6e, 0x164e63, 0x0e7490, 0x155e75]),
        rimHex: 0x22d3ee,
        secondaryHex: 0xfde047,
        fogDensity: 0.024 + sv.rng() * 0.008,
        worldLabel: pickFrom(['Abysses Bleus', 'Récif Corail', 'Fosse Néon', 'Lagon 3D']),
        dashLabel: '🫧 Turbo Bulles',
        novaLabel: '🔱 Onde Sonar',
      };
    case 'magic':
      return {
        skyHex: pickFrom([0x241046, 0x180e3b, 0x2b0e36, 0x0f173a]),
        floorHex: pickFrom([0x1e1b4b, 0x311042, 0x172554, 0x2e1065]),
        rimHex: 0xa855f7,
        secondaryHex: 0xfde047,
        fogDensity: 0.02 + sv.rng() * 0.008,
        worldLabel: pickFrom(['Tour Arcane', 'Forêt Runes', 'Sanctuaire', 'Astres Magie']),
        dashLabel: '✨ Téléport',
        novaLabel: '🪄 Super Sort',
      };
    case 'horror':
      return {
        skyHex: pickFrom([0x1c0612, 0x12081c, 0x0d0914, 0x21080c]),
        floorHex: pickFrom([0x18181b, 0x27101c, 0x1c1917, 0x171421]),
        rimHex: 0xe11d48,
        secondaryHex: 0xa3e635,
        fogDensity: 0.025 + sv.rng() * 0.009,
        worldLabel: pickFrom(['Manoir Brume', 'Crypte Nuit', 'Cimetière 3D', 'Ombre Lune']),
        dashLabel: '🦇 Esquive',
        novaLabel: '🗡️ Onde Argent',
      };
    case 'snow':
      return {
        skyHex: pickFrom([0x0d2b3e, 0x112a4a, 0x17324a, 0x0b2236]),
        floorHex: pickFrom([0xe2e8f0, 0xcbd5e1, 0xbae6fd, 0xdbeafe]),
        rimHex: 0x38bdf8,
        secondaryHex: 0xf97316,
        fogDensity: 0.017 + sv.rng() * 0.008,
        worldLabel: pickFrom(['Piste Glacier', 'Pic Polaire', 'Banquise 3D', 'Vallée Neige']),
        dashLabel: '❄️ Glissade',
        novaLabel: '🧊 Boule Glace',
      };
    case 'space':
      return {
        skyHex: pickFrom([0x050a1e, 0x0d0624, 0x041226, 0x140724]),
        floorHex: pickFrom([0x0f172a, 0x1e1b4b, 0x082f49, 0x18181b]),
        rimHex: 0x38bdf8,
        secondaryHex: 0xfacc15,
        fogDensity: 0.015 + sv.rng() * 0.008,
        worldLabel: pickFrom(['Nébuleuse X', 'Orbite Alpha', 'Anneaux Nova', 'Voie Galactique']),
        dashLabel: '🚀 Propulseur',
        novaLabel: '⚡ Salve Plasma',
      };
    case 'cyber':
      return {
        skyHex: pickFrom([0x071324, 0x17092b, 0x061b26, 0x1a0b1e]),
        floorHex: pickFrom([0x090d1a, 0x111827, 0x140e28, 0x0a1929]),
        rimHex: 0x06b6d4,
        secondaryHex: 0xec4899,
        fogDensity: 0.019 + sv.rng() * 0.008,
        worldLabel: pickFrom(['Matrice 3D', 'Néopolis', 'Secteur Grid', 'Réseau Hyper']),
        dashLabel: '⚡ Overdrive',
        novaLabel: '💠 Impulsion',
      };
    case 'bizarre': {
      const c = synthesizeBizarreConcept('', sv.seed);
      const bSky = Number.parseInt(c.bgTopHex.replace('#', ''), 16) || skyNum;
      const bFloor = Number.parseInt(c.bgBottomHex.replace('#', ''), 16) || 0x0f172a;
      const bSec = Number.parseInt(c.secondaryHex.replace('#', ''), 16) || secNum;
      return {
        skyHex: bSky,
        floorHex: bFloor,
        rimHex: bSec,
        secondaryHex: bSec,
        fogDensity: 0.017 + sv.rng() * 0.008,
        worldLabel: c.worldLabel,
        dashLabel: `⚡ ${ui.dashBtn}`,
        novaLabel: `${c.weaponEmoji} ${ui.novaBtn}`,
      };
    }
    default:
      return {
        skyHex: skyNum,
        floorHex: pickFrom([0x0f172a, 0x1e1b4b, 0x172554, 0x18181b, 0x064e3b]),
        rimHex: secNum,
        secondaryHex: 0xfacc15,
        fogDensity: 0.02 + sv.rng() * 0.008,
        worldLabel: pickFrom(['Arène Prism', 'Monde 3D', 'Nexus Arcade', 'Zone Vecteur']),
        dashLabel: `⚡ ${ui.dashBtn}`,
        novaLabel: `🔥 ${ui.novaBtn}`,
      };
  }
}

/**
 * Generates an authentic, 100% unique procedural WebGL Three.js 3D game strictly tailored
 * to the detected theme & prompt, never falling back to generic preinstalled cubes/ships.
 */
export function buildRealThreeDGame(
  t: GamePromptTheme,
  archetype: string,
  difficultyHeavy: boolean
): string {
  const ui = t.uiStrings;
  const sv = deriveSeededVariant(t);
  const themeKind = detectThreeDThemeKind(t.prompt, archetype);
  const bizarreSpec = synthesizeBizarreConcept(t.prompt, sv.seed);
  const baseVisuals = pickThemeVisuals(themeKind, sv, ui);
  const visuals: ThemeVisualSpec = themeKind === 'bizarre'
    ? {
        skyHex: Number.parseInt(bizarreSpec.bgTopHex.replace('#', ''), 16) || baseVisuals.skyHex,
        floorHex: Number.parseInt(bizarreSpec.bgBottomHex.replace('#', ''), 16) || baseVisuals.floorHex,
        rimHex: Number.parseInt(bizarreSpec.accentHex.replace('#', ''), 16) || baseVisuals.rimHex,
        secondaryHex: Number.parseInt(bizarreSpec.secondaryHex.replace('#', ''), 16) || baseVisuals.secondaryHex,
        fogDensity: 0.016 + sv.rng() * 0.008,
        worldLabel: bizarreSpec.worldLabel,
        dashLabel: `${bizarreSpec.heroEmoji} ${ui.dashBtn}`,
        novaLabel: `${bizarreSpec.weaponEmoji} ${ui.novaBtn}`,
      }
    : baseVisuals;

  // Per-seed unique gameplay twist, camera framing, enemy motion & shot pattern
  const arenaTwist = Math.floor(sv.rng() * 4); // 0: classic rush, 1: slalom gates/rings, 2: weave swarm, 3: vortex magnet
  const cameraPreset = Math.floor(sv.rng() * 4); // 0: low chase, 1: elevated tactical, 2: cinematic tilt, 3: close-action
  const shootPattern = Math.floor(sv.rng() * 3); // 0: rapid single, 1: dual twin-shot, 2: piercing heavy wave
  const enemyMotionMode = Math.floor(sv.rng() * 3); // 0: direct/lane, 1: sine weave, 2: zig-zag dash
  const heroScaleVar = Number((0.92 + sv.rng() * 0.24).toFixed(2));
  const envDensity = 6 + Math.floor(sv.rng() * 6);
  const livesStart = difficultyHeavy ? 3 : 4 + (sv.seed % 2 === 0 ? 0 : 1);
  const speedBase = Number(((difficultyHeavy ? 1.28 : 1.02) * sv.speedMul).toFixed(2));
  const subSeed = (sv.seed % 9973) + 17;

  return `<!DOCTYPE html>
<html lang="${escHtml(t.lang)}">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"/>
<title>${escHtml(t.title)}</title>
<style>
  html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#070b14;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;user-select:none;-webkit-user-select:none;}
  .shell{position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at ${22 + (sv.seed % 56)}% ${15 + ((sv.seed >> 2) % 40)}%,${sv.bgTop} 0%,${sv.bgBottom} 92%);}
  #stageWrap{position:relative;width:min(100vw,100vh);height:min(100vw,100vh);max-width:100%;max-height:100%;overflow:hidden;border-radius:12px;background:#070b14;}
  canvas{display:block;width:100%;height:100%;touch-action:none;}
  .hud{position:absolute;top:8px;left:8px;right:8px;display:flex;justify-content:space-between;align-items:center;gap:5px;pointer-events:none;z-index:10;flex-wrap:wrap;}
  .pill{background:rgba(7,11,20,0.84);border:1px solid ${sv.accent}77;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:800;letter-spacing:0.2px;color:#f8fafc;white-space:nowrap;}
  .controlsBar{position:absolute;bottom:8px;left:10px;right:10px;display:flex;gap:8px;z-index:12;align-items:center;}
  .btn{background:linear-gradient(135deg,${sv.accent},${sv.secondaryAccent});border:none;color:#fff;min-height:44px;padding:8px 12px;border-radius:11px;font-weight:800;font-size:11px;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.45);touch-action:manipulation;}
  .btn:active{transform:scale(0.95);}
  .btnAlt{background:rgba(15,23,42,0.88);border:1px solid ${sv.accent}99;color:#f1f5f9;}
  #ov{position:absolute;inset:0;background:rgba(5,6,11,0.9);display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;z-index:20;padding:16px;text-align:center;}
</style>
<script>
window.reportScore=function(s){try{parent.postMessage({type:'multiscroll_game_score',score:Math.max(0,Math.floor(s||0))},'*');}catch(e){}};
window.reportOver=function(s){try{parent.postMessage({type:'multiscroll_game_over',score:Math.max(0,Math.floor(s||0))},'*');}catch(e){}};
window.__msAc=window.__msAc||null;
window.playSfx=function(t){
  try{
    if(window.__msMuted)return;
    var AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
    if(!window.__msAc)window.__msAc=new AC();
    if(window.__msAc.state==='suspended')window.__msAc.resume();
    var o=window.__msAc.createOscillator(),g=window.__msAc.createGain();
    o.type=t==='over'?'sawtooth':(t==='win'?'triangle':'sine');
    o.frequency.value=t==='over'?155:t==='win'?760:t==='hit'?250:560;
    g.gain.setValueAtTime(0.06,window.__msAc.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001,window.__msAc.currentTime+0.14);
    o.connect(g);g.connect(window.__msAc.destination);o.start();o.stop(window.__msAc.currentTime+0.15);
  }catch(e){}
};
</script>
<script src="/vendor/three.global.js"></script>
</head>
<body>
<div class="shell">
  <div id="stageWrap">
    <div class="hud">
      <span class="pill">${sv.badgePrefix}${escHtml(t.heroIcon)} ${escHtml(visuals.worldLabel)}</span>
      <span class="pill" id="wavePill">${escHtml(ui.wave)} 1</span>
      <span class="pill" id="scPill">${escHtml(ui.score)}: 0</span>
      <span class="pill" id="hpPill">${'❤️'.repeat(livesStart)}</span>
    </div>
    <canvas id="c" width="320" height="320"></canvas>
    <div id="ov">
      <div style="font-size:22px;font-weight:900;color:${sv.accent}">${escHtml(ui.gameOver)}</div>
      <div id="ovSub" style="font-size:12px;color:#cbd5e1;font-weight:700"></div>
      <button class="btn" id="replayBtn" style="padding:10px 22px;font-size:13px">${escHtml(ui.replay)}</button>
    </div>
    <div class="controlsBar" id="controlsBar">
      <button class="btn btnAlt" id="dashBtn" style="flex:1">${escHtml(visuals.dashLabel)}</button>
      <button class="btn" id="novaBtn" style="flex:1">${escHtml(visuals.novaLabel)}</button>
    </div>
  </div>
</div>
<script>
(function(){
  const cv = document.getElementById('c');
  const THEME = '${themeKind}';
  const ACCENT = '${sv.accent}';
  const SEC_ACCENT = '${sv.secondaryAccent}';
  const HERO_ICON = '${t.heroIcon}';
  const ENEMY_ICON = '${t.enemyIcon}';
  const BONUS_ICON = '${t.bonusIcon}';
  const WEAPON_ICON = '${t.weaponIcon}';
  const HARD = ${difficultyHeavy ? 'true' : 'false'};
  const LIVES_MAX = ${livesStart};
  const SPEED_BASE = ${speedBase};
  const SKY_HEX = ${visuals.skyHex};
  const FLOOR_HEX = ${visuals.floorHex};
  const RIM_HEX = ${visuals.rimHex};
  const SEC_HEX = ${visuals.secondaryHex};
  const FOG_DENSITY = ${visuals.fogDensity.toFixed(4)};
  const TWIST = ${arenaTwist};
  const CAM_PRESET = ${cameraPreset};
  const SHOOT_MODE = ${shootPattern};
  const ENEMY_MOTION = ${enemyMotionMode};
  const HERO_SCALE = ${heroScaleVar};
  const ENV_DENSITY = ${envDensity};
  const SEED = ${subSeed};
  const BODY_PLAN = '${bizarreSpec.bodyPlan3d}';
  const ENEMY_PLAN = '${bizarreSpec.enemyPlan3d}';
  const TWIST_KIND = '${bizarreSpec.twist3d}';
  const WANTS_BOSS = ${bizarreSpec.wantsBoss ? 'true' : 'false'};
  const SCORE_LABEL = '${escHtml(ui.score)}';
  const WAVE_LABEL = '${escHtml(ui.wave)}';

  let sr = SEED;
  function srand() {
    sr = (sr * 1664525 + 1013904223) >>> 0;
    return sr / 4294967296;
  }

  let px = 0, tx = 0, py = 0, vy = 0, hp = LIVES_MAX, score = 0, wave = 1, over = false;
  let dashCd = 0, novaCd = 0, invuln = 0, scrollZ = 0, actionTick = 0, comboCount = 0;

  function syncHud() {
    document.getElementById('scPill').textContent = SCORE_LABEL + ': ' + score;
    document.getElementById('wavePill').textContent = WAVE_LABEL + ' ' + wave;
    document.getElementById('hpPill').textContent = '❤️'.repeat(Math.max(0, hp));
  }

  function endGame() {
    if (over) return;
    over = true;
    playSfx('over');
    reportOver(score);
    document.getElementById('ovSub').textContent = SCORE_LABEL + ': ' + score + ' · ' + WAVE_LABEL + ' ' + wave;
    document.getElementById('ov').style.display = 'flex';
  }

  function addScore(pts) {
    score += pts;
    if (score >= wave * 280) {
      wave++;
      playSfx('win');
    }
    reportScore(score);
    syncHud();
  }

  let glOk = false;
  let renderer = null;

  if (typeof window.THREE !== 'undefined') {
    try {
      const testGl = cv.getContext('webgl2', { powerPreference: 'high-performance', preserveDrawingBuffer: true }) || cv.getContext('webgl', { powerPreference: 'high-performance', preserveDrawingBuffer: true });
      if (testGl) {
        let isSoftwareGl = false;
        try {
          const dbg = testGl.getExtension('WEBGL_DEBUG_RENDERER_INFO');
          const gpuName = dbg ? String(testGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
          isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software/i.test(gpuName);
        } catch (e) {}

        const THREE = window.THREE;
        renderer = new THREE.WebGLRenderer({ canvas: cv, context: testGl, antialias: !isSoftwareGl, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
        renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.1;
        if (!isSoftwareGl) {
          renderer.shadowMap.enabled = true;
          renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        }

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(SKY_HEX);
        scene.fog = new THREE.FogExp2(SKY_HEX, FOG_DENSITY);

        const camCfgs = [
          { fov: 56, y: 4.1, z: 8.8, lookY: 1.0, lookZ: -5 },
          { fov: 50, y: 5.5, z: 9.8, lookY: 0.9, lookZ: -7 },
          { fov: 62, y: 3.4, z: 7.8, lookY: 1.2, lookZ: -5 },
          { fov: 54, y: 4.6, z: 8.2, lookY: 1.1, lookZ: -6 },
        ];
        const cc = THEME === 'soccer' ? camCfgs[1] : camCfgs[CAM_PRESET % camCfgs.length];
        const camera = new THREE.PerspectiveCamera(cc.fov, 1, 0.1, 140);
        camera.position.set(0, cc.y, cc.z);
        camera.lookAt(0, cc.lookY, cc.lookZ);

        if (typeof window.MSThreeRoomEnvironment === 'function') {
          try {
            const pmrem = new THREE.PMREMGenerator(renderer);
            const envTex = pmrem.fromScene(new window.MSThreeRoomEnvironment(), 0.04).texture;
            scene.environment = envTex;
            pmrem.dispose();
          } catch (e) {}
        }

        const hemi = new THREE.HemisphereLight(0xcbd5e1, FLOOR_HEX, 0.92);
        scene.add(hemi);
        const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.85);
        keyLight.position.set(8, 16, 10);
        if (!isSoftwareGl) {
          keyLight.castShadow = true;
          keyLight.shadow.mapSize.set(1024, 1024);
          keyLight.shadow.camera.near = 1;
          keyLight.shadow.camera.far = 45;
          keyLight.shadow.camera.left = -12;
          keyLight.shadow.camera.right = 12;
          keyLight.shadow.camera.top = 12;
          keyLight.shadow.camera.bottom = -12;
        }
        scene.add(keyLight);
        const rimLight = new THREE.DirectionalLight(RIM_HEX, 1.15);
        rimLight.position.set(-8, 6, -12);
        scene.add(rimLight);

        // Shared Theme Materials with rich PBR variation
        const primaryMat = new THREE.MeshStandardMaterial({ color: ACCENT, roughness: 0.28, metalness: 0.55, emissive: ACCENT, emissiveIntensity: 0.22 });
        const secMat = new THREE.MeshStandardMaterial({ color: SEC_HEX, roughness: 0.24, metalness: 0.72, emissive: SEC_HEX, emissiveIntensity: 0.25 });
        const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.45 });
        const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.12 });
        const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.2, metalness: 0.85, emissive: 0xf59e0b, emissiveIntensity: 0.3 });
        const dangerMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.32, metalness: 0.48, emissive: 0xe11d48, emissiveIntensity: 0.24 });
        const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.82, metalness: 0.08 });
        const skinMat = new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.55, metalness: 0.04 });

        function resizeRenderer() {
          const wrap = document.getElementById('stageWrap');
          const w = Math.max(240, wrap.clientWidth || 320);
          const h = Math.max(240, wrap.clientHeight || 320);
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        }
        resizeRenderer();
        window.addEventListener('resize', resizeRenderer);

        function addPart(grp, geo, mat, x, y, z, rx, ry, rz) {
          const m = new THREE.Mesh(geo, mat);
          m.position.set(x || 0, y || 0, z || 0);
          if (rx) m.rotation.x = rx;
          if (ry) m.rotation.y = ry;
          if (rz) m.rotation.z = rz;
          if (!isSoftwareGl) m.castShadow = true;
          grp.add(m);
          return m;
        }

        // Theme-specific 5-10 part composite Hero Builder (seeded silhouette variations!)
        const animParts = [];
        function buildThemeHero() {
          const g = new THREE.Group();
          const v = TWIST;
          if (THEME === 'dragon') {
            addPart(g, new THREE.CylinderGeometry(0.38, 0.5, 1.3, 10), primaryMat, 0, 0.85, 0, Math.PI / 2.2, 0, 0);
            addPart(g, new THREE.BoxGeometry(0.45, 0.36, 0.72), primaryMat, 0, 1.25, -0.78);
            addPart(g, new THREE.ConeGeometry(0.11, 0.52, 8), goldMat, -0.18, 1.62, -0.58, -0.45, 0, 0.22);
            addPart(g, new THREE.ConeGeometry(0.11, 0.52, 8), goldMat, 0.18, 1.62, -0.58, -0.45, 0, -0.22);
            const wL = addPart(g, new THREE.BoxGeometry(1.15, 0.08, 0.72), dangerMat, -0.82, 1.12, 0.05, 0, 0, 0.25);
            const wR = addPart(g, new THREE.BoxGeometry(1.15, 0.08, 0.72), dangerMat, 0.82, 1.12, 0.05, 0, 0, -0.25);
            animParts.push({ mesh: wL, kind: 'wingL' }, { mesh: wR, kind: 'wingR' });
            addPart(g, new THREE.ConeGeometry(0.18, 0.95, 8), secMat, 0, 0.72, 0.95, -Math.PI / 2.3, 0, 0);
          } else if (THEME === 'pirate') {
            addPart(g, new THREE.BoxGeometry(1.05, 0.45, 2.0), woodMat, 0, 0.4, 0);
            addPart(g, new THREE.ConeGeometry(0.55, 0.85, 4), woodMat, 0, 0.45, -1.25, -Math.PI / 2, Math.PI / 4, 0);
            addPart(g, new THREE.CylinderGeometry(0.08, 0.08, 1.85, 10), darkMat, 0, 1.35, 0);
            const sail = addPart(g, new THREE.BoxGeometry(1.25, 0.95, 0.08), whiteMat, 0, 1.48, -0.12);
            addPart(g, new THREE.BoxGeometry(0.42, 0.24, 0.2), goldMat, 0, 2.15, 0);
            addPart(g, new THREE.CylinderGeometry(0.1, 0.12, 0.48, 8), darkMat, -0.55, 0.65, -0.3, 0, 0, Math.PI / 2);
            addPart(g, new THREE.CylinderGeometry(0.1, 0.12, 0.48, 8), darkMat, 0.55, 0.65, -0.3, 0, 0, Math.PI / 2);
            animParts.push({ mesh: sail, kind: 'bob' });
          } else if (THEME === 'dino') {
            addPart(g, new THREE.BoxGeometry(0.75, 0.82, 1.15), primaryMat, 0, 0.95, 0.1, -0.25, 0, 0);
            addPart(g, new THREE.BoxGeometry(0.54, 0.48, 0.72), primaryMat, 0, 1.55, -0.55);
            addPart(g, new THREE.BoxGeometry(0.46, 0.16, 0.55), whiteMat, 0, 1.24, -0.62);
            addPart(g, new THREE.ConeGeometry(0.24, 1.15, 8), secMat, 0, 0.72, 0.95, -Math.PI / 2.2, 0, 0);
            addPart(g, new THREE.BoxGeometry(0.24, 0.62, 0.34), darkMat, -0.28, 0.32, 0);
            addPart(g, new THREE.BoxGeometry(0.24, 0.62, 0.34), darkMat, 0.28, 0.32, 0);
            addPart(g, new THREE.ConeGeometry(0.12, 0.26, 6), goldMat, 0, 1.72, -0.15);
          } else if (THEME === 'ninja') {
            addPart(g, new THREE.BoxGeometry(0.72, 0.92, 0.42), darkMat, 0, 1.05, 0);
            addPart(g, new THREE.SphereGeometry(0.28, 14, 14), darkMat, 0, 1.72, 0);
            addPart(g, new THREE.BoxGeometry(0.38, 0.12, 0.22), primaryMat, 0, 1.72, -0.22);
            const scarf = addPart(g, new THREE.BoxGeometry(0.14, 0.14, 0.85), dangerMat, 0.2, 1.72, 0.42, 0.25, 0, 0);
            addPart(g, new THREE.BoxGeometry(0.08, 1.25, 0.12), whiteMat, 0.35, 1.32, 0.26, 0, 0, -0.45);
            addPart(g, new THREE.BoxGeometry(0.22, 0.56, 0.24), primaryMat, -0.2, 0.32, 0);
            addPart(g, new THREE.BoxGeometry(0.22, 0.56, 0.24), primaryMat, 0.2, 0.32, 0);
            animParts.push({ mesh: scarf, kind: 'bob' });
          } else if (THEME === 'cat_dog') {
            addPart(g, new THREE.BoxGeometry(0.78, 0.64, 1.05), primaryMat, 0, 0.72, 0.08);
            addPart(g, new THREE.SphereGeometry(0.34, 14, 14), primaryMat, 0, 1.25, -0.42);
            addPart(g, new THREE.ConeGeometry(0.14, 0.36, 4), secMat, -0.22, 1.62, -0.42, 0, 0, 0.22);
            addPart(g, new THREE.ConeGeometry(0.14, 0.36, 4), secMat, 0.22, 1.62, -0.42, 0, 0, -0.22);
            addPart(g, new THREE.SphereGeometry(0.11, 10, 10), goldMat, 0, 0.95, -0.58);
            const tail = addPart(g, new THREE.CylinderGeometry(0.08, 0.08, 0.72, 8), secMat, 0, 0.96, 0.7, -0.55, 0, 0);
            animParts.push({ mesh: tail, kind: 'wag' });
          } else if (THEME === 'ocean') {
            addPart(g, new THREE.CylinderGeometry(0.46, 0.38, 1.85, 14), primaryMat, 0, 0.85, 0, Math.PI / 2, 0, 0);
            addPart(g, new THREE.SphereGeometry(0.36, 14, 14), whiteMat, 0, 1.08, -0.25);
            addPart(g, new THREE.ConeGeometry(0.22, 0.65, 6), secMat, 0, 1.38, 0.15, -0.3, 0, 0);
            addPart(g, new THREE.BoxGeometry(1.3, 0.08, 0.35), goldMat, 0, 0.82, 0.1);
            const prop = addPart(g, new THREE.BoxGeometry(0.68, 0.12, 0.08), goldMat, 0, 0.85, 1.02);
            animParts.push({ mesh: prop, kind: 'spinZ' });
          } else if (THEME === 'magic') {
            addPart(g, new THREE.ConeGeometry(0.48, 1.15, 12), primaryMat, 0, 0.62, 0);
            addPart(g, new THREE.SphereGeometry(0.26, 14, 14), skinMat, 0, 1.35, 0);
            addPart(g, new THREE.ConeGeometry(0.38, 0.68, 12), secMat, 0, 1.82, 0);
            addPart(g, new THREE.TorusGeometry(0.44, 0.05, 8, 24), goldMat, 0, 1.52, 0, Math.PI / 2, 0, 0);
            const orb = addPart(g, new THREE.OctahedronGeometry(0.2, 0), goldMat, 0.56, 1.25, -0.25);
            animParts.push({ mesh: orb, kind: 'spinY' });
          } else if (THEME === 'horror') {
            addPart(g, new THREE.BoxGeometry(0.76, 1.05, 0.45), darkMat, 0, 0.9, 0);
            addPart(g, new THREE.BoxGeometry(1.1, 0.95, 0.14), dangerMat, 0, 0.95, 0.28);
            addPart(g, new THREE.SphereGeometry(0.28, 14, 14), whiteMat, 0, 1.65, 0);
            addPart(g, new THREE.CylinderGeometry(0.42, 0.42, 0.06, 16), darkMat, 0, 1.88, 0);
            addPart(g, new THREE.CylinderGeometry(0.24, 0.28, 0.4, 14), darkMat, 0, 2.08, 0);
          } else if (THEME === 'snow') {
            addPart(g, new THREE.SphereGeometry(0.45, 14, 14), darkMat, 0, 0.78, 0);
            addPart(g, new THREE.SphereGeometry(0.34, 14, 14), whiteMat, 0, 0.78, -0.14);
            addPart(g, new THREE.SphereGeometry(0.28, 14, 14), darkMat, 0, 1.32, 0);
            addPart(g, new THREE.ConeGeometry(0.1, 0.28, 8), goldMat, 0, 1.28, -0.34, -Math.PI / 2, 0, 0);
            addPart(g, new THREE.BoxGeometry(0.22, 0.06, 1.35), primaryMat, -0.24, 0.06, 0);
            addPart(g, new THREE.BoxGeometry(0.22, 0.06, 1.35), primaryMat, 0.24, 0.06, 0);
          } else if (THEME === 'cooking') {
            addPart(g, new THREE.CylinderGeometry(0.55, 0.55, 0.14, 20), whiteMat, 0, 0.35, 0);
            addPart(g, new THREE.CylinderGeometry(0.42, 0.42, 0.28, 16), primaryMat, 0, 0.56, 0);
            addPart(g, new THREE.CylinderGeometry(0.48, 0.48, 0.22, 16), whiteMat, 0, 1.35, 0);
            addPart(g, new THREE.SphereGeometry(0.38, 14, 14), whiteMat, 0, 1.56, 0);
            addPart(g, new THREE.BoxGeometry(1.15, 0.12, 0.22), goldMat, 0, 0.78, -0.45);
          } else if (THEME === 'fighting') {
            addPart(g, new THREE.BoxGeometry(0.88, 1.0, 0.48), primaryMat, 0, 1.15, 0);
            addPart(g, new THREE.SphereGeometry(0.3, 14, 14), skinMat, 0, 1.88, 0);
            addPart(g, new THREE.SphereGeometry(0.22, 12, 12), dangerMat, -0.62, 1.3, -0.35);
            addPart(g, new THREE.SphereGeometry(0.22, 12, 12), dangerMat, 0.62, 1.3, -0.35);
            addPart(g, new THREE.BoxGeometry(0.28, 0.65, 0.28), darkMat, -0.24, 0.35, 0);
            addPart(g, new THREE.BoxGeometry(0.28, 0.65, 0.28), darkMat, 0.24, 0.35, 0);
          } else if (THEME === 'space' || THEME === 'cyber' || THEME === 'arcade') {
            // Space / Cyber / Arcade with seeded structural variations
            addPart(g, new THREE.BoxGeometry(0.85, 0.55 + v * 0.08, 1.35), primaryMat, 0, 0.85, 0);
            addPart(g, new THREE.BoxGeometry(0.55, 0.28, 0.48), whiteMat, 0, 1.12, -0.48);
            if (v % 2 === 0) {
              addPart(g, new THREE.BoxGeometry(1.75, 0.12, 0.55), darkMat, 0, 0.82, 0.18);
            } else {
              addPart(g, new THREE.ConeGeometry(0.42, 0.95, 4), secMat, -0.68, 0.84, 0.1, 0, 0, Math.PI / 2);
              addPart(g, new THREE.ConeGeometry(0.42, 0.95, 4), secMat, 0.68, 0.84, 0.1, 0, 0, -Math.PI / 2);
            }
            addPart(g, new THREE.ConeGeometry(0.2, 0.48, 10), goldMat, -0.28, 0.78, 0.78, Math.PI / 2, 0, 0);
            addPart(g, new THREE.ConeGeometry(0.2, 0.48, 10), goldMat, 0.28, 0.78, 0.78, Math.PI / 2, 0, 0);
            const halo = addPart(g, new THREE.TorusGeometry(0.85, 0.045, 8, 24), goldMat, 0, 0.24, 0, Math.PI / 2, 0, 0);
            animParts.push({ mesh: halo, kind: 'spinY' });
          } else {
            // Bespoke 9-Topology Procedural 3D Body Plans for Bizarre & Uncommon Prompts
            if (BODY_PLAN === 'curved_fruit') {
              for (let seg = -2; seg <= 2; seg++) {
                const rad = 0.38 - Math.abs(seg) * 0.06;
                const yArch = 0.85 + (2 - Math.abs(seg)) * 0.16;
                const zOff = seg * 0.34;
                addPart(g, new THREE.SphereGeometry(rad, 14, 14), seg % 2 === 0 ? primaryMat : goldMat, 0, yArch, zOff);
              }
              addPart(g, new THREE.CylinderGeometry(0.08, 0.12, 0.32, 8), darkMat, 0, 1.35, -0.78, -0.45, 0, 0);
              const leaf = addPart(g, new THREE.ConeGeometry(0.2, 0.52, 6), secMat, 0, 1.48, -0.58, -0.6, 0, 0.25);
              animParts.push({ mesh: leaf, kind: 'bob' });
            } else if (BODY_PLAN === 'tentacle_orb') {
              addPart(g, new THREE.SphereGeometry(0.62, 18, 18), primaryMat, 0, 1.25, 0);
              addPart(g, new THREE.SphereGeometry(0.14, 10, 10), whiteMat, -0.22, 1.34, -0.54);
              addPart(g, new THREE.SphereGeometry(0.14, 10, 10), whiteMat, 0.22, 1.34, -0.54);
              for (let t = 0; t < 6; t++) {
                const ang = (t / 6) * Math.PI * 2;
                const tent = addPart(g, new THREE.CylinderGeometry(0.11, 0.05, 0.95, 8), t % 2 === 0 ? secMat : dangerMat, Math.cos(ang) * 0.48, 0.56, Math.sin(ang) * 0.48, 0.25 * Math.sin(ang), 0, -0.25 * Math.cos(ang));
                animParts.push({ mesh: tent, kind: t % 2 === 0 ? 'wingL' : 'wingR' });
              }
            } else if (BODY_PLAN === 'legged_walker') {
              addPart(g, new THREE.BoxGeometry(0.74, 0.72, 1.08), primaryMat, 0, 1.05, 0);
              addPart(g, new THREE.SphereGeometry(0.32, 12, 12), secMat, 0, 1.56, -0.35);
              [-0.45, 0.45].forEach((lx) => {
                [-0.35, 0.35].forEach((lz, li) => {
                  const leg = addPart(g, new THREE.CylinderGeometry(0.1, 0.09, 0.72, 8), li % 2 === 0 ? darkMat : goldMat, lx, 0.42, lz);
                  animParts.push({ mesh: leg, kind: li % 2 === 0 ? 'wag' : 'bob' });
                });
              });
            } else if (BODY_PLAN === 'stacked_totem') {
              addPart(g, new THREE.CylinderGeometry(0.46, 0.52, 0.52, 10), darkMat, 0, 0.38, 0);
              addPart(g, new THREE.BoxGeometry(0.76, 0.52, 0.76), primaryMat, 0, 0.95, 0);
              const crown = addPart(g, new THREE.OctahedronGeometry(0.42, 0), goldMat, 0, 1.62, 0);
              const ring = addPart(g, new THREE.TorusGeometry(0.68, 0.06, 8, 22), secMat, 0, 1.05, 0, Math.PI / 2, 0, 0);
              animParts.push({ mesh: crown, kind: 'spinY' }, { mesh: ring, kind: 'spinZ' });
            } else if (BODY_PLAN === 'winged_creature') {
              addPart(g, new THREE.SphereGeometry(0.46, 14, 14), primaryMat, 0, 1.0, 0);
              addPart(g, new THREE.SphereGeometry(0.28, 12, 12), whiteMat, 0, 1.48, -0.28);
              addPart(g, new THREE.ConeGeometry(0.11, 0.38, 6), goldMat, 0, 1.45, -0.58, -Math.PI / 2, 0, 0);
              const wL = addPart(g, new THREE.BoxGeometry(0.95, 0.08, 0.52), secMat, -0.72, 1.1, 0.08, 0, 0, 0.25);
              const wR = addPart(g, new THREE.BoxGeometry(0.95, 0.08, 0.52), secMat, 0.72, 1.1, 0.08, 0, 0, -0.25);
              animParts.push({ mesh: wL, kind: 'wingL' }, { mesh: wR, kind: 'wingR' });
            } else if (BODY_PLAN === 'wheeled_gadget') {
              addPart(g, new THREE.BoxGeometry(0.95, 0.68, 0.85), primaryMat, 0, 0.72, 0);
              addPart(g, new THREE.BoxGeometry(0.68, 0.28, 0.45), whiteMat, 0, 1.18, 0);
              const wh1 = addPart(g, new THREE.CylinderGeometry(0.28, 0.28, 0.14, 14), darkMat, -0.56, 0.34, 0, 0, 0, Math.PI / 2);
              const wh2 = addPart(g, new THREE.CylinderGeometry(0.28, 0.28, 0.14, 14), darkMat, 0.56, 0.34, 0, 0, 0, Math.PI / 2);
              const ant = addPart(g, new THREE.TorusGeometry(0.42, 0.05, 8, 20), secMat, 0, 1.56, 0);
              animParts.push({ mesh: wh1, kind: 'spinZ' }, { mesh: wh2, kind: 'spinZ' }, { mesh: ant, kind: 'spinY' });
            } else if (BODY_PLAN === 'mushroom_sprite') {
              addPart(g, new THREE.CylinderGeometry(0.28, 0.38, 0.88, 12), whiteMat, 0, 0.52, 0);
              addPart(g, new THREE.SphereGeometry(0.76, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), primaryMat, 0, 0.98, 0);
              addPart(g, new THREE.SphereGeometry(0.14, 10, 10), whiteMat, -0.35, 1.38, -0.25);
              addPart(g, new THREE.SphereGeometry(0.14, 10, 10), whiteMat, 0.35, 1.38, 0.22);
              const spore = addPart(g, new THREE.TorusGeometry(0.88, 0.045, 8, 24), secMat, 0, 0.86, 0, Math.PI / 2, 0, 0);
              animParts.push({ mesh: spore, kind: 'spinY' });
            } else if (BODY_PLAN === 'serpent_chain') {
              for (let sIdx = 0; sIdx < 4; sIdx++) {
                const seg = addPart(g, new THREE.SphereGeometry(0.36 - sIdx * 0.05, 12, 12), sIdx % 2 === 0 ? primaryMat : secMat, Math.sin(sIdx * 0.9) * 0.22, 0.72 + Math.cos(sIdx) * 0.12, sIdx * 0.46 - 0.55);
                animParts.push({ mesh: seg, kind: sIdx % 2 === 0 ? 'wag' : 'bob' });
              }
            } else {
              // orbital_polyhedron (geodesic core + counter-rotating rings)
              const core = addPart(g, new THREE.IcosahedronGeometry(0.55, 0), primaryMat, 0, 1.05, 0);
              const r1 = addPart(g, new THREE.TorusGeometry(0.84, 0.06, 10, 26), secMat, 0, 1.05, 0, 0.8, 0.2, 0);
              const r2 = addPart(g, new THREE.TorusGeometry(0.68, 0.05, 10, 24), goldMat, 0, 1.05, 0, -0.7, 0.4, 0);
              animParts.push({ mesh: core, kind: 'spinY' }, { mesh: r1, kind: 'spinZ' }, { mesh: r2, kind: 'bob' });
            }
          }
          g.scale.setScalar(HERO_SCALE);
          return g;
        }

        function buildThemeEnemy(isBoss) {
          const grp = new THREE.Group();
          const sc = isBoss ? 1.45 : 1.0;
          if (THEME === 'dragon') {
            addPart(grp, new THREE.CylinderGeometry(0.4, 0.48, 1.25, 10), darkMat, 0, 0.8, 0);
            addPart(grp, new THREE.SphereGeometry(0.32, 12, 12), whiteMat, 0, 1.62, 0);
            addPart(grp, new THREE.BoxGeometry(0.95, 0.95, 0.14), dangerMat, 0, 0.95, 0.45);
            if (isBoss) {
              addPart(grp, new THREE.ConeGeometry(0.18, 0.7, 6), goldMat, -0.35, 2.0, 0);
              addPart(grp, new THREE.ConeGeometry(0.18, 0.7, 6), goldMat, 0.35, 2.0, 0);
            }
          } else if (THEME === 'pirate') {
            addPart(grp, new THREE.SphereGeometry(0.55, 12, 12), dangerMat, 0, 0.85, 0);
            for (let t = 0; t < 4; t++) {
              const ang = (t / 4) * Math.PI * 2;
              addPart(grp, new THREE.ConeGeometry(0.16, 1.15, 8), secMat, Math.cos(ang) * 0.65, 0.55, Math.sin(ang) * 0.65, 0, 0, -Math.cos(ang) * 0.5);
            }
          } else if (THEME === 'dino') {
            addPart(grp, new THREE.DodecahedronGeometry(0.68, 0), dangerMat, 0, 0.92, 0);
            addPart(grp, new THREE.ConeGeometry(0.45, 0.9, 6), goldMat, 0, 1.45, 0);
          } else if (THEME === 'ninja') {
            addPart(grp, new THREE.BoxGeometry(0.95, 1.05, 0.75), dangerMat, 0, 0.85, 0);
            addPart(grp, new THREE.ConeGeometry(0.16, 0.62, 6), goldMat, -0.32, 1.65, 0);
            addPart(grp, new THREE.ConeGeometry(0.16, 0.62, 6), goldMat, 0.32, 1.65, 0);
          } else if (THEME === 'ocean') {
            addPart(grp, new THREE.CylinderGeometry(0.28, 0.42, 1.45, 10), darkMat, 0, 0.85, 0, Math.PI / 2, 0, 0);
            addPart(grp, new THREE.ConeGeometry(0.24, 0.68, 4), dangerMat, 0, 1.32, 0);
          } else if (THEME === 'cooking') {
            addPart(grp, new THREE.CylinderGeometry(0.62, 0.62, 0.38, 14), darkMat, 0, 0.62, 0);
            addPart(grp, new THREE.ConeGeometry(0.32, 0.75, 8), dangerMat, 0, 1.15, 0);
          } else if (THEME === 'snow') {
            addPart(grp, new THREE.IcosahedronGeometry(0.66, 0), secMat, 0, 0.9, 0);
            addPart(grp, new THREE.ConeGeometry(0.28, 0.85, 6), whiteMat, 0, 1.55, 0);
          } else if (ENEMY_PLAN === 'tentacle_orb') {
            addPart(grp, new THREE.SphereGeometry(0.5, 12, 12), dangerMat, 0, 1.0, 0);
            for (let t = 0; t < 4; t++) {
              const a = (t / 4) * Math.PI * 2;
              addPart(grp, new THREE.CylinderGeometry(0.09, 0.04, 0.78, 8), secMat, Math.cos(a) * 0.45, 0.48, Math.sin(a) * 0.45);
            }
          } else if (ENEMY_PLAN === 'mushroom_sprite') {
            addPart(grp, new THREE.CylinderGeometry(0.24, 0.3, 0.68, 10), whiteMat, 0, 0.42, 0);
            addPart(grp, new THREE.SphereGeometry(0.62, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), dangerMat, 0, 0.82, 0);
          } else if (ENEMY_PLAN === 'wheeled_gadget') {
            addPart(grp, new THREE.BoxGeometry(0.85, 0.58, 0.72), dangerMat, 0, 0.68, 0);
            addPart(grp, new THREE.CylinderGeometry(0.22, 0.22, 0.14, 12), goldMat, -0.5, 0.3, 0, 0, 0, Math.PI / 2);
            addPart(grp, new THREE.CylinderGeometry(0.22, 0.22, 0.14, 12), goldMat, 0.5, 0.3, 0, 0, 0, Math.PI / 2);
          } else if (ENEMY_PLAN === 'winged_creature') {
            addPart(grp, new THREE.SphereGeometry(0.42, 12, 12), dangerMat, 0, 0.95, 0);
            addPart(grp, new THREE.BoxGeometry(1.35, 0.1, 0.42), secMat, 0, 1.08, 0);
          } else if (ENEMY_PLAN === 'stacked_totem' || ENEMY_PLAN === 'curved_fruit') {
            addPart(grp, new THREE.CylinderGeometry(0.45, 0.45, 0.45, 12), dangerMat, 0, 0.42, 0);
            addPart(grp, new THREE.DodecahedronGeometry(0.44, 0), goldMat, 0, 1.04, 0);
            addPart(grp, new THREE.TorusGeometry(0.62, 0.06, 8, 18), secMat, 0, 1.04, 0, Math.PI / 2, 0, 0);
          } else {
            const gType = (TWIST + (isBoss ? 1 : 0)) % 3;
            const bodyGeo = gType === 0 ? new THREE.OctahedronGeometry(0.65, 0) : gType === 1 ? new THREE.ConeGeometry(0.62, 1.3, 8) : new THREE.IcosahedronGeometry(0.62, 0);
            addPart(grp, bodyGeo, dangerMat, 0, 0.88, 0);
            addPart(grp, new THREE.TorusGeometry(0.76, 0.07, 8, 22), secMat, 0, 1.05, 0, 0.6, 0.3, 0);
            addPart(grp, new THREE.SphereGeometry(0.22, 10, 10), goldMat, 0, 1.62, 0);
          }
          grp.scale.setScalar(sc);
          return grp;
        }

        function buildThemeCollectible() {
          const grp = new THREE.Group();
          if (THEME === 'cooking') {
            addPart(grp, new THREE.CylinderGeometry(0.46, 0.46, 0.16, 14), goldMat, 0, 0.85, 0);
            addPart(grp, new THREE.CylinderGeometry(0.42, 0.42, 0.14, 14), dangerMat, 0, 1.0, 0);
            addPart(grp, new THREE.CylinderGeometry(0.46, 0.46, 0.16, 14), goldMat, 0, 1.15, 0);
          } else if (THEME === 'pirate') {
            addPart(grp, new THREE.BoxGeometry(0.75, 0.52, 0.55), goldMat, 0, 0.9, 0);
            addPart(grp, new THREE.BoxGeometry(0.8, 0.16, 0.6), woodMat, 0, 1.2, 0);
          } else if (THEME === 'dino') {
            const egg = addPart(grp, new THREE.SphereGeometry(0.44, 14, 14), whiteMat, 0, 1.0, 0);
            egg.scale.y = 1.35;
          } else if (BODY_PLAN === 'curved_fruit') {
            addPart(grp, new THREE.SphereGeometry(0.36, 12, 12), goldMat, -0.14, 0.92, 0);
            addPart(grp, new THREE.SphereGeometry(0.36, 12, 12), secMat, 0.14, 1.08, 0);
          } else if (BODY_PLAN === 'mushroom_sprite') {
            addPart(grp, new THREE.SphereGeometry(0.42, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), secMat, 0, 1.05, 0);
            addPart(grp, new THREE.CylinderGeometry(0.16, 0.2, 0.45, 10), whiteMat, 0, 0.78, 0);
          } else {
            addPart(grp, new THREE.OctahedronGeometry(0.48, 0), goldMat, 0, 1.0, 0);
            addPart(grp, new THREE.TorusGeometry(0.64, 0.05, 8, 20), primaryMat, 0, 1.0, 0);
          }
          return grp;
        }

        function buildThemeProjectile() {
          if (THEME === 'ninja') return new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), whiteMat);
          if (THEME === 'dragon') return new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), goldMat);
          if (THEME === 'pirate') return new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 12), darkMat);
          if (BODY_PLAN === 'curved_fruit' || BODY_PLAN === 'mushroom_sprite') return new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.08, 8, 16), secMat);
          return new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), goldMat);
        }

        function buildWorldScenery(propsList) {
          for (let i = 0; i < ENV_DENSITY; i++) {
            const side = i % 2 === 0 ? -1 : 1;
            const pxSide = side * (6.2 + srand() * 3.8);
            const pz = -8 - i * (58 / ENV_DENSITY);
            const lm = new THREE.Group();
            if (THEME === 'ninja') {
              addPart(lm, new THREE.CylinderGeometry(0.14, 0.14, 3.2, 8), dangerMat, -1.1, 1.6, 0);
              addPart(lm, new THREE.CylinderGeometry(0.14, 0.14, 3.2, 8), dangerMat, 1.1, 1.6, 0);
              addPart(lm, new THREE.BoxGeometry(3.0, 0.24, 0.28), darkMat, 0, 3.1, 0);
            } else if (THEME === 'dragon' || THEME === 'dino') {
              addPart(lm, new THREE.ConeGeometry(1.1 + srand() * 0.6, 3.2 + srand() * 2.2, 6), darkMat, 0, 1.6, 0);
              addPart(lm, new THREE.SphereGeometry(0.35, 8, 8), goldMat, 0, 3.2, 0);
            } else if (THEME === 'snow') {
              addPart(lm, new THREE.ConeGeometry(0.95, 2.8, 7), new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.7 }), 0, 1.7, 0);
              addPart(lm, new THREE.CylinderGeometry(0.18, 0.22, 0.8, 6), woodMat, 0, 0.4, 0);
            } else if (THEME === 'ocean' || THEME === 'pirate' || BODY_PLAN === 'tentacle_orb') {
              addPart(lm, new THREE.ConeGeometry(0.55, 2.4, 5), secMat, 0, 1.2, 0);
              addPart(lm, new THREE.SphereGeometry(0.32, 8, 8), primaryMat, 0.3, 2.1, 0);
            } else if (BODY_PLAN === 'mushroom_sprite' || BODY_PLAN === 'curved_fruit') {
              addPart(lm, new THREE.CylinderGeometry(0.24, 0.32, 1.8, 10), whiteMat, 0, 0.9, 0);
              addPart(lm, new THREE.SphereGeometry(0.92, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), i % 2 === 0 ? primaryMat : secMat, 0, 1.8, 0);
            } else {
              addPart(lm, new THREE.CylinderGeometry(0.38, 0.55, 2.2 + srand() * 1.8, 8), darkMat, 0, 1.2, 0);
              addPart(lm, new THREE.OctahedronGeometry(0.52, 0), secMat, 0, 2.65, 0);
            }
            lm.position.set(pxSide, 0, pz);
            scene.add(lm);
            propsList.push(lm);
          }
        }

        const player = buildThemeHero();
        const worldObjs = [];
        const shots = [];
        const sceneryProps = [];

        if (THEME === 'soccer') {
          const turf = new THREE.Mesh(new THREE.PlaneGeometry(24, 60), new THREE.MeshStandardMaterial({ color: FLOOR_HEX, roughness: 0.86, metalness: 0.05 }));
          turf.rotation.x = -Math.PI / 2;
          if (!isSoftwareGl) turf.receiveShadow = true;
          scene.add(turf);
          const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
          const boxLine = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.35, 32), lineMat);
          boxLine.rotation.x = -Math.PI / 2; boxLine.position.set(0, 0.02, 1.5); scene.add(boxLine);
          const goalLine = new THREE.Mesh(new THREE.PlaneGeometry(16, 0.14), lineMat);
          goalLine.rotation.x = -Math.PI / 2; goalLine.position.set(0, 0.02, -13.5); scene.add(goalLine);

          const goal = new THREE.Group();
          addPart(goal, new THREE.CylinderGeometry(0.12, 0.12, 3.0, 12), whiteMat, -4.2, 1.5, -13.5);
          addPart(goal, new THREE.CylinderGeometry(0.12, 0.12, 3.0, 12), whiteMat, 4.2, 1.5, -13.5);
          addPart(goal, new THREE.CylinderGeometry(0.12, 0.12, 8.6, 12), whiteMat, 0, 3.0, -13.5, 0, 0, Math.PI / 2);
          const netBack = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 3.0, 12, 6), new THREE.MeshBasicMaterial({ color: 0xe2e8f0, wireframe: true, transparent: true, opacity: 0.45 }));
          netBack.position.set(0, 1.5, -14.7); goal.add(netBack);
          addPart(goal, new THREE.BoxGeometry(16, 0.85, 0.3), primaryMat, 0, 0.42, -16.2);
          scene.add(goal);

          const keeper = new THREE.Group();
          addPart(keeper, new THREE.BoxGeometry(0.95, 1.15, 0.5), dangerMat, 0, 1.45, 0);
          addPart(keeper, new THREE.SphereGeometry(0.32, 14, 14), skinMat, 0, 2.3, 0);
          addPart(keeper, new THREE.BoxGeometry(0.7, 0.25, 0.25), goldMat, -0.78, 1.75, 0);
          addPart(keeper, new THREE.BoxGeometry(0.7, 0.25, 0.25), goldMat, 0.78, 1.75, 0);
          addPart(keeper, new THREE.BoxGeometry(0.3, 0.85, 0.3), darkMat, -0.24, 0.45, 0);
          addPart(keeper, new THREE.BoxGeometry(0.3, 0.85, 0.3), darkMat, 0.24, 0.45, 0);
          keeper.position.set(0, 0, -12.2);
          scene.add(keeper);

          // Composite Striker Group
          const striker = new THREE.Group();
          addPart(striker, new THREE.BoxGeometry(0.85, 1.0, 0.45), primaryMat, 0, 1.25, 0);
          addPart(striker, new THREE.SphereGeometry(0.28, 14, 14), skinMat, 0, 2.02, 0);
          addPart(striker, new THREE.BoxGeometry(0.26, 0.75, 0.26), darkMat, -0.22, 0.4, 0);
          addPart(striker, new THREE.BoxGeometry(0.26, 0.75, 0.26), darkMat, 0.22, 0.4, 0);
          addPart(striker, new THREE.TorusGeometry(0.65, 0.04, 8, 24), goldMat, 0, 0.05, 0, Math.PI / 2, 0, 0);
          striker.position.set(0, 0, 3.6);
          scene.add(striker);

          const ball = new THREE.Group();
          addPart(ball, new THREE.IcosahedronGeometry(0.36, 1), whiteMat);
          const bPatches = new THREE.Mesh(new THREE.IcosahedronGeometry(0.37, 0), new THREE.MeshBasicMaterial({ color: 0x0f172a, wireframe: true }));
          ball.add(bPatches);
          ball.position.set(0, 0.36, 2.3);
          scene.add(ball);

          let ballState = { flying: false, vx: 0, vy: 0, vz: 0, curve: 0 };
          let defenders = [];
          function spawnDefenders() {
            defenders.forEach(d => scene.remove(d.mesh));
            defenders = [];
            const count = Math.min(4, 1 + wave + (TWIST % 2));
            for (let i = 0; i < count; i++) {
              const def = new THREE.Group();
              addPart(def, new THREE.CylinderGeometry(0.35, 0.42, 1.3, 12), dangerMat, 0, 0.65, 0);
              addPart(def, new THREE.SphereGeometry(0.26, 12, 12), whiteMat, 0, 1.5, 0);
              addPart(def, new THREE.BoxGeometry(1.1, 0.45, 0.15), darkMat, 0, 0.9, 0.3);
              def.position.set((i - (count - 1) / 2) * 2.5, 0, -4.0 - i * 1.6);
              scene.add(def);
              defenders.push({ mesh: def, dir: i % 2 === 0 ? 1 : -1, spd: (2.1 + wave * 0.45) * SPEED_BASE });
            }
          }

          const targetRing = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.08, 10, 24), goldMat);
          targetRing.position.set((TWIST % 2 === 0 ? 1 : -1) * 2.7, 1.9, -13.1);
          scene.add(targetRing);

          window.__gameInit = function () {
            px = 0; tx = 0; hp = LIVES_MAX; score = 0; wave = 1; over = false; invuln = 0;
            ballState = { flying: false, vx: 0, vy: 0, vz: 0, curve: 0 };
            ball.position.set(0, 0.36, 2.3);
            document.getElementById('ov').style.display = 'none';
            spawnDefenders(); syncHud(); reportScore(0);
          };
          window.__gameShoot = function (spinMode) {
            if (over || ballState.flying) return;
            ballState.flying = true;
            ballState.vx = (tx - ball.position.x) * 1.45;
            ballState.vy = spinMode ? 5.6 : 4.2;
            ballState.vz = -18.5 * SPEED_BASE;
            ballState.curve = spinMode ? (px > 0 ? -4.5 : 4.5) : 0;
            playSfx('hit');
          };
          window.__gameDash = function () { window.__gameShoot(true); };
          window.__gameNova = function () { window.__gameShoot(false); };

          const clock = new THREE.Clock();
          window.__gameInit();

          function tickSoccer() {
            requestAnimationFrame(tickSoccer);
            const dt = Math.min(0.05, clock.getDelta());
            const elapsed = clock.getElapsedTime();
            px += (tx - px) * Math.min(1, dt * 10);
            striker.position.x = px;
            keeper.position.x = Math.sin(elapsed * (2.0 + wave * 0.35) * SPEED_BASE) * 3.1;
            targetRing.rotation.y = elapsed * 2.5;
            if (TWIST >= 2) targetRing.position.y = 1.65 + Math.sin(elapsed * 2.2) * 0.45;

            defenders.forEach(d => {
              d.mesh.position.x += d.dir * d.spd * dt;
              if (d.mesh.position.x > 4.2) d.dir = -1;
              if (d.mesh.position.x < -4.2) d.dir = 1;
            });

            if (ballState.flying && !over) {
              ballState.vx += (ballState.curve + (TWIST === 3 ? Math.sin(elapsed) * 1.4 : 0)) * dt;
              ballState.vy -= 11.5 * dt;
              ball.position.x += ballState.vx * dt;
              ball.position.y = Math.max(0.36, ball.position.y + ballState.vy * dt);
              ball.position.z += ballState.vz * dt;
              ball.rotation.x -= 14 * dt;

              for (const d of defenders) {
                if (Math.abs(ball.position.z - d.mesh.position.z) < 0.75 && Math.abs(ball.position.x - d.mesh.position.x) < 0.85 && ball.position.y < 1.65) {
                  ballState.flying = false; ball.position.set(px, 0.36, 2.3);
                  hp--; playSfx('over'); syncHud();
                  if (hp <= 0) endGame();
                  break;
                }
              }
              if (ballState.flying && Math.abs(ball.position.z - keeper.position.z) < 0.7 && Math.abs(ball.position.x - keeper.position.x) < 1.05 && ball.position.y < 2.45) {
                ballState.flying = false; ball.position.set(px, 0.36, 2.3);
                hp--; playSfx('over'); syncHud();
                if (hp <= 0) endGame();
              }
              if (ballState.flying && ball.position.z <= -13.5) {
                if (Math.abs(ball.position.x) < 4.0 && ball.position.y < 2.95) {
                  const hitRing = Math.hypot(ball.position.x - targetRing.position.x, ball.position.y - targetRing.position.y) < 1.15;
                  addScore(hitRing ? 220 : 110);
                  playSfx('win');
                  targetRing.position.x = (srand() > 0.5 ? 1 : -1) * (2.0 + srand() * 1.3);
                  spawnDefenders();
                } else {
                  hp--; playSfx('over'); syncHud();
                  if (hp <= 0) endGame();
                }
                ballState.flying = false; ball.position.set(px, 0.36, 2.3);
              }
            } else {
              ball.position.set(px, 0.36, 2.3);
            }
            camera.position.x += (px * 0.35 - camera.position.x) * Math.min(1, dt * 6);
            camera.lookAt(px * 0.25, 1.2, -7);
            renderer.render(scene, camera);
          }
          requestAnimationFrame(tickSoccer);
          glOk = true;
        } else if (THEME === 'racing') {
          const road = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 140), new THREE.MeshStandardMaterial({ color: FLOOR_HEX, roughness: 0.72 }));
          road.rotation.x = -Math.PI / 2; road.position.z = -40;
          if (!isSoftwareGl) road.receiveShadow = true;
          scene.add(road);
          const shoulderMat = new THREE.MeshStandardMaterial({ color: SKY_HEX, roughness: 0.92 });
          const groundL = new THREE.Mesh(new THREE.PlaneGeometry(30, 140), shoulderMat);
          groundL.rotation.x = -Math.PI / 2; groundL.position.set(-20.7, -0.05, -40); scene.add(groundL);
          const groundR = groundL.clone(); groundR.position.x = 20.7; scene.add(groundR);

          const trackStripes = [];
          for (let i = 0; i < 16; i++) {
            const st = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 2.5), TWIST % 2 === 0 ? whiteMat : goldMat);
            st.position.set(0, 0.02, 8 - i * 7);
            scene.add(st); trackStripes.push(st);
          }
          buildWorldScenery(sceneryProps);

          const wheels = [];
          addPart(player, new THREE.BoxGeometry(1.15, 0.42, 2.35), primaryMat, 0, 0.42, 0);
          addPart(player, new THREE.BoxGeometry(0.75, 0.35, 1.05), secMat, 0, 0.72, 0.1);
          addPart(player, new THREE.BoxGeometry(1.45, 0.12, 0.4), darkMat, 0, 0.88 - (TWIST * 0.03), 1.05);
          addPart(player, new THREE.BoxGeometry(1.3, 0.14, 0.42), primaryMat, 0, 0.28, -1.18);
          [[-0.64, -0.75], [0.64, -0.75], [-0.64, 0.75], [0.64, 0.75]].forEach(([wx, wz]) => {
            const w = addPart(player, new THREE.CylinderGeometry(0.28, 0.28, 0.22, 14), darkMat, wx, 0.28, wz, 0, 0, Math.PI / 2);
            wheels.push(w);
          });
          player.position.set(0, 0, 2.8);
          scene.add(player);

          function spawnTrafficOrCoin(isCoin) {
            const grp = new THREE.Group();
            if (isCoin) {
              addPart(grp, new THREE.TorusGeometry(0.45, 0.12, 10, 20), goldMat, 0, 0.75, 0);
            } else {
              addPart(grp, new THREE.BoxGeometry(1.1, 0.48, 2.1), dangerMat, 0, 0.45, 0);
              addPart(grp, new THREE.BoxGeometry(0.76, 0.32, 0.95), whiteMat, 0, 0.76, 0);
              addPart(grp, new THREE.BoxGeometry(1.25, 0.12, 0.3), darkMat, 0, 0.85, 0.85);
            }
            const lane = (Math.floor(srand() * 5) - 2) * 1.9;
            grp.position.set(lane, 0, -56 - srand() * 24);
            scene.add(grp);
            worldObjs.push({ kind: isCoin ? 'coin' : 'rival', mesh: grp, x: lane, phase: srand() * 6 });
          }

          let nitroBoost = 0;
          window.__gameInit = function () {
            px = 0; tx = 0; py = 0; vy = 0; hp = LIVES_MAX; score = 0; wave = 1; over = false; invuln = 0; nitroBoost = 0;
            worldObjs.forEach(o => scene.remove(o.mesh)); worldObjs.length = 0;
            document.getElementById('ov').style.display = 'none';
            for (let i = 0; i < 6; i++) spawnTrafficOrCoin(i % 2 === 0);
            syncHud(); reportScore(0);
          };
          window.__gameDash = function () { if (!over && dashCd <= 0) { dashCd = 52; nitroBoost = 42; invuln = 30; playSfx('win'); } };
          window.__gameNova = function () { if (!over && py <= 0.01) { vy = 7.4; playSfx('coin'); } };

          const clock = new THREE.Clock();
          window.__gameInit();

          function tickRacing() {
            requestAnimationFrame(tickRacing);
            const dt = Math.min(0.05, clock.getDelta());
            const elapsed = clock.getElapsedTime();
            if (!over) {
              if (dashCd > 0) dashCd--;
              if (invuln > 0) invuln--;
              if (nitroBoost > 0) nitroBoost--;
              if (vy !== 0 || py > 0) { py += vy * dt; vy -= 19 * dt; if (py <= 0) { py = 0; vy = 0; } }
              px += (Math.max(-4.2, Math.min(4.2, tx)) - px) * Math.min(1, dt * 11);
              player.position.set(px, py, 2.8);
              player.rotation.z = (px - tx) * 0.08;
              wheels.forEach(w => { w.rotation.x -= dt * 16; });

              const fwdSpd = (18 + wave * 2.8 + (nitroBoost > 0 ? 11 : 0)) * SPEED_BASE;
              trackStripes.forEach(st => { st.position.z += fwdSpd * dt; if (st.position.z > 10) st.position.z -= 112; });
              sceneryProps.forEach(lm => { lm.position.z += fwdSpd * 0.55 * dt; if (lm.position.z > 8) lm.position.z -= 64; });

              actionTick += dt;
              if (actionTick > Math.max(0.28, 0.56 - wave * 0.04) && worldObjs.length < 14) {
                actionTick = 0;
                spawnTrafficOrCoin(srand() < 0.44);
              }
              for (let i = worldObjs.length - 1; i >= 0; i--) {
                const o = worldObjs[i];
                o.mesh.position.z += (o.kind === 'coin' ? fwdSpd : fwdSpd * 0.72) * dt;
                if (o.kind === 'coin') o.mesh.rotation.y += dt * 4;
                else if (TWIST === 2) o.mesh.position.x = Math.max(-4, Math.min(4, o.x + Math.sin(elapsed * 2.4 + o.phase) * 1.4));
                if (Math.abs(o.mesh.position.z - 2.8) < 1.35 && Math.abs(o.mesh.position.x - px) < 1.05 && py < 1.1) {
                  if (o.kind === 'coin') { addScore(65); playSfx('coin'); scene.remove(o.mesh); worldObjs.splice(i, 1); continue; }
                  else if (invuln <= 0) {
                    hp--; invuln = 45; playSfx('over'); syncHud();
                    scene.remove(o.mesh); worldObjs.splice(i, 1);
                    if (hp <= 0) endGame();
                    continue;
                  }
                }
                if (o.mesh.position.z > 12) {
                  if (o.kind === 'rival') addScore(18);
                  scene.remove(o.mesh); worldObjs.splice(i, 1);
                }
              }
            }
            player.visible = (invuln % 6) < 4;
            camera.position.x += (px * 0.45 - camera.position.x) * Math.min(1, dt * 7);
            camera.lookAt(px * 0.3, 0.9, -10);
            renderer.render(scene, camera);
          }
          requestAnimationFrame(tickRacing);
          glOk = true;
        } else {
          // Universal Themed 3D Arena / Runner / Siege / Slalom (Distinct per Theme AND Seed!)
          const floor = new THREE.Mesh(
            new THREE.PlaneGeometry(38, 128),
            new THREE.MeshStandardMaterial({ color: FLOOR_HEX, roughness: 0.74, metalness: THEME === 'ocean' || THEME === 'snow' ? 0.35 : 0.22 })
          );
          floor.rotation.x = -Math.PI / 2; floor.position.z = -36;
          if (!isSoftwareGl) floor.receiveShadow = true;
          scene.add(floor);

          const grid = new THREE.GridHelper(48, 22, ACCENT, 0x1e293b);
          grid.position.set(0, 0.02, -16);
          scene.add(grid);

          buildWorldScenery(sceneryProps);
          player.position.set(0, 0, 3.0);
          scene.add(player);

          function spawnEntity(kindOverride) {
            const r = srand();
            const kind = kindOverride || (TWIST === 1 && r < 0.28 ? 'gate' : r < 0.36 ? 'gem' : 'enemy');
            let grp;
            if (kind === 'gem') {
              grp = buildThemeCollectible();
            } else if (kind === 'gate') {
              grp = new THREE.Group();
              addPart(grp, new THREE.TorusGeometry(1.15, 0.1, 10, 28), goldMat, 0, 1.35, 0);
              addPart(grp, new THREE.SphereGeometry(0.24, 10, 10), secMat, 0, 1.35, 0);
            } else {
              grp = buildThemeEnemy(kind === 'boss');
            }
            grp.position.set((srand() - 0.5) * 8.2, 0, -44 - srand() * 16);
            scene.add(grp);
            worldObjs.push({
              kind,
              mesh: grp,
              baseX: grp.position.x,
              phase: srand() * Math.PI * 2,
              hp: kind === 'boss' ? (HARD ? 5 : 3) : 1,
              size: kind === 'boss' ? 1.55 : kind === 'gate' ? 1.4 : 0.95,
            });
          }

          function fireBolt(dxOffset, speedX) {
            const bolt = buildThemeProjectile();
            bolt.position.set(px + (dxOffset || 0), py + 0.95, 2.0);
            scene.add(bolt);
            shots.push({ mesh: bolt, vx: speedX || 0 });
          }

          window.__gameInit = function () {
            px = 0; tx = 0; py = 0; vy = 0; hp = LIVES_MAX; score = 0; wave = 1; over = false; dashCd = 0; novaCd = 0; invuln = 35; comboCount = 0;
            worldObjs.forEach(o => scene.remove(o.mesh)); worldObjs.length = 0;
            shots.forEach(s => scene.remove(s.mesh)); shots.length = 0;
            document.getElementById('ov').style.display = 'none';
            for (let i = 0; i < 6; i++) spawnEntity(i === 0 && WANTS_BOSS ? 'boss' : null);
            syncHud(); reportScore(0);
          };
          window.__gameDash = function () {
            if (over || dashCd > 0) return;
            dashCd = 36; invuln = 24; vy = 7.8; playSfx('coin');
          };
          window.__gameNova = function () {
            if (over || novaCd > 0) return;
            novaCd = 88; playSfx('win');
            for (let k = -2; k <= 2; k++) fireBolt(k * 0.85, k * 2.2);
          };
          window.__gameShoot = function () {
            if (over) return;
            if (SHOOT_MODE === 1) { fireBolt(-0.45, 0); fireBolt(0.45, 0); }
            else if (SHOOT_MODE === 2) { fireBolt(0, 0); fireBolt(-0.35, -3.5); fireBolt(0.35, 3.5); }
            else { fireBolt(0, 0); }
            playSfx('hit');
          };

          const clock = new THREE.Clock();
          window.__gameInit();

          function tickArena() {
            requestAnimationFrame(tickArena);
            const dt = Math.min(0.05, clock.getDelta());
            const elapsed = clock.getElapsedTime();

            // Animate theme-specific hero joints (wings, tails, propellers, runes)
            animParts.forEach(ap => {
              if (ap.kind === 'wingL') ap.mesh.rotation.z = 0.22 + Math.sin(elapsed * 8) * 0.32;
              else if (ap.kind === 'wingR') ap.mesh.rotation.z = -0.22 - Math.sin(elapsed * 8) * 0.32;
              else if (ap.kind === 'wag') ap.mesh.rotation.z = Math.sin(elapsed * 9) * 0.45;
              else if (ap.kind === 'spinZ') ap.mesh.rotation.z = elapsed * 14;
              else if (ap.kind === 'spinY') ap.mesh.rotation.y = elapsed * 2.8;
              else if (ap.kind === 'bob') ap.mesh.rotation.y = Math.sin(elapsed * 3) * 0.14;
            });

            if (!over) {
              if (dashCd > 0) dashCd--;
              if (novaCd > 0) novaCd--;
              if (invuln > 0) invuln--;
              if (vy !== 0 || py > 0) { py += vy * dt; vy -= 19 * dt; if (py <= 0) { py = 0; vy = 0; } }
              px += (Math.max(-4.5, Math.min(4.5, tx)) - px) * Math.min(1, dt * 11);
              player.position.set(px, py + Math.sin(elapsed * 4.2) * 0.08, 3.0);
              player.rotation.z = (px - tx) * 0.1;

              const fwdSpd = (8.8 + wave * 1.45) * SPEED_BASE;
              grid.position.z = -16 + ((elapsed * fwdSpd) % 4);
              sceneryProps.forEach(lm => { lm.position.z += fwdSpd * 0.55 * dt; if (lm.position.z > 8) lm.position.z -= 64; });

              actionTick += dt;
              if (actionTick > Math.max(0.3, 0.7 - wave * 0.05) && worldObjs.length < 13) {
                actionTick = 0;
                const forceBoss = (WANTS_BOSS ? wave >= 2 : (wave >= 4 && wave % 3 === 0)) && srand() < 0.16;
                spawnEntity(forceBoss ? 'boss' : null);
              }

              for (let i = shots.length - 1; i >= 0; i--) {
                const s = shots[i];
                s.mesh.position.z -= 28 * dt;
                s.mesh.position.x += s.vx * dt;
                s.mesh.rotation.y += 10 * dt;
                if (s.mesh.position.z < -56) { scene.remove(s.mesh); shots.splice(i, 1); continue; }
                for (let j = worldObjs.length - 1; j >= 0; j--) {
                  const o = worldObjs[j];
                  if (o.kind !== 'gem' && o.kind !== 'gate' && Math.abs(s.mesh.position.z - o.mesh.position.z) < 1.25 && Math.abs(s.mesh.position.x - o.mesh.position.x) < o.size) {
                    o.hp--; scene.remove(s.mesh); shots.splice(i, 1); playSfx('hit');
                    if (o.hp <= 0) {
                      comboCount++;
                      addScore((o.kind === 'boss' ? 165 : 48) + Math.min(40, comboCount * 4));
                      scene.remove(o.mesh); worldObjs.splice(j, 1);
                    }
                    break;
                  }
                }
              }

              for (let i = worldObjs.length - 1; i >= 0; i--) {
                const o = worldObjs[i];
                o.mesh.position.z += fwdSpd * dt;
                if (o.kind === 'gem' || o.kind === 'gate') {
                  if (TWIST_KIND === 'magnet_boost' || TWIST_KIND === 'orbital_vortex') {
                    o.mesh.position.x += (px - o.mesh.position.x) * Math.min(1, dt * 1.8);
                  }
                }
                if (o.kind === 'enemy' || o.kind === 'boss') {
                  if (TWIST_KIND === 'bouncing_hazards') {
                    o.mesh.position.y = Math.abs(Math.sin(elapsed * 4.5 + o.phase)) * 1.15;
                  }
                  if (ENEMY_MOTION === 1) o.mesh.position.x = Math.max(-4.3, Math.min(4.3, o.baseX + Math.sin(elapsed * 2.5 + o.phase) * 1.4));
                  else if (ENEMY_MOTION === 2) o.mesh.position.x = Math.max(-4.3, Math.min(4.3, o.baseX + Math.cos(elapsed * 3.1 + o.phase) * 1.1));
                }
                o.mesh.rotation.y += dt * (o.kind === 'gem' ? 3.2 : o.kind === 'gate' ? 1.8 : 1.4);

                if (Math.abs(o.mesh.position.z - 3.0) < 1.05 && Math.abs(o.mesh.position.x - px) < o.size && py < 1.25) {
                  if (o.kind === 'gem' || o.kind === 'gate') {
                    addScore(o.kind === 'gate' ? 95 : 65);
                    playSfx('coin');
                    scene.remove(o.mesh); worldObjs.splice(i, 1); continue;
                  } else if (invuln <= 0) {
                    hp--; invuln = 42; comboCount = 0; playSfx('over'); syncHud();
                    scene.remove(o.mesh); worldObjs.splice(i, 1);
                    if (hp <= 0) endGame();
                    continue;
                  }
                }
                if (o.mesh.position.z > 9) { scene.remove(o.mesh); worldObjs.splice(i, 1); }
              }
            }
            player.visible = (invuln % 6) < 4;
            camera.position.x += (px * 0.42 - camera.position.x) * Math.min(1, dt * 6);
            camera.lookAt(px * 0.25, 1.0, -8);
            renderer.render(scene, camera);
          }
          requestAnimationFrame(tickArena);
          glOk = true;
        }
      }
    } catch (e) {
      glOk = false;
    }
  }

  // Seamless Canvas2D 3D Perspective Fallback (Frame-0 verified & Theme-faithful!)
  if (!glOk) {
    const ctx = cv.getContext('2d');
    const FOCAL = 220, HORIZON = 110, CAM_Y = 44;
    let objs = [], shots = [], frame = 0, pyOff = 0;
    function proj(wx, wy, wz) { const dz = Math.max(12, wz); const s = FOCAL / dz; return { x: 160 + (wx - px * 0.65) * s, y: HORIZON + (CAM_Y - wy) * s, s }; }
    function drawPrism(wx, wy, wz, size, colTop, colSide, rot, icon) {
      const hs = size * 0.5, c = Math.cos(rot), sn = Math.sin(rot);
      const pts = [[-hs,-hs],[hs,-hs],[hs,hs],[-hs,hs]].map(([dx,dz])=>[wx+dx*c-dz*sn,wz+dx*sn+dz*c]);
      const top = pts.map(([x,z])=>proj(x,wy+size,z)), bot = pts.map(([x,z])=>proj(x,wy,z));
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        ctx.beginPath(); ctx.moveTo(top[i].x, top[i].y); ctx.lineTo(top[j].x, top[j].y);
        ctx.lineTo(bot[j].x, bot[j].y); ctx.lineTo(bot[i].x, bot[i].y); ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? colSide : colTop; ctx.fill();
      }
      ctx.beginPath(); top.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      ctx.closePath(); ctx.fillStyle = colTop; ctx.fill();
      if (icon) {
        const center = proj(wx, wy + size * 1.05, wz);
        ctx.font = Math.max(11, Math.round(size * center.s * 0.9)) + 'px system-ui';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(icon, center.x, center.y);
      }
    }
    function spawnFallback(boss) {
      const kind = boss ? 'boss' : (srand() < 0.36 ? 'gem' : 'enemy');
      objs.push({ kind, x: (srand() - 0.5) * 185, y: kind === 'gem' ? 16 : 0, z: 270 + srand() * 120, size: kind === 'boss' ? 32 : 20, hp: kind === 'boss' ? 3 : 1, rot: 0, baseX: 0 });
    }
    window.__gameInit = function () {
      px = 0; tx = 0; pyOff = 0; hp = LIVES_MAX; score = 0; wave = 1; over = false; invuln = 35; objs = []; shots = [];
      document.getElementById('ov').style.display = 'none';
      for (let i = 0; i < 6; i++) spawnFallback(i === 0 && WANTS_BOSS);
      syncHud(); reportScore(0);
    };
    window.__gameDash = function () { if (!over && dashCd <= 0) { dashCd = 36; invuln = 22; pyOff = 22; playSfx('coin'); } };
    window.__gameNova = function () { if (!over && novaCd <= 0) { novaCd = 90; for (let k = -2; k <= 2; k++) shots.push({ x: px * 22 + k * 24, y: 16, z: 34 }); playSfx('win'); } };
    window.__gameShoot = function () { if (!over) { shots.push({ x: px * 22, y: 16, z: 32 }); playSfx('hit'); } };
    window.__gameInit();
    function stepFallback() {
      frame++;
      if (!over) {
        if (dashCd > 0) dashCd--;
        if (novaCd > 0) novaCd--;
        if (invuln > 0) invuln--;
        if (pyOff > 0) pyOff = Math.max(0, pyOff - 1.2);
        px += (tx - px) * 0.16;
        const pWx = px * 22;
        const spd = SPEED_BASE + Math.min(1.5, wave * 0.14);
        scrollZ = (scrollZ + spd * 3) % 36;
        if (frame % 26 === 0 && objs.length < 12) spawnFallback((WANTS_BOSS ? wave >= 2 : (wave >= 4 && wave % 3 === 0)) && srand() < 0.16);
        for (let i = shots.length - 1; i >= 0; i--) {
          shots[i].z += 11;
          if (shots[i].z > 330) { shots.splice(i, 1); continue; }
          for (let j = objs.length - 1; j >= 0; j--) {
            const o = objs[j];
            if (o.kind !== 'gem' && Math.abs(shots[i].z - o.z) < 24 && Math.abs(shots[i].x - o.x) < o.size) {
              o.hp--; shots.splice(i, 1); playSfx('hit');
              if (o.hp <= 0) { addScore(o.kind === 'boss' ? 160 : 45); objs.splice(j, 1); }
              break;
            }
          }
        }
        for (let i = objs.length - 1; i >= 0; i--) {
          const o = objs[i]; o.z -= spd * 2.2; o.rot += 0.04;
          if (ENEMY_MOTION > 0 && o.kind !== 'gem') o.x += Math.sin(frame * 0.08 + i) * 0.8;
          if (o.z < 34 && o.z > 10 && Math.abs(o.x - pWx) < o.size && pyOff < 12) {
            if (o.kind === 'gem') { addScore(55); playSfx('coin'); objs.splice(i, 1); continue; }
            else if (invuln <= 0) { hp--; invuln = 40; objs.splice(i, 1); syncHud(); if (hp <= 0) endGame(); continue; }
          }
          if (o.z < 8) objs.splice(i, 1);
        }
      }
      ctx.fillStyle = '${sv.bgTop}'; ctx.fillRect(0, 0, 320, HORIZON);
      ctx.fillStyle = '${sv.bgBottom}'; ctx.fillRect(0, HORIZON, 320, 320 - HORIZON);
      ctx.strokeStyle = ACCENT + '55'; ctx.lineWidth = 1;
      for (let gx = -160; gx <= 160; gx += 40) { const p1 = proj(gx, 0, 28), p2 = proj(gx, 0, 340); ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke(); }
      for (let gz = 28; gz <= 320; gz += 36) { const z = gz - scrollZ; if (z < 16) continue; const pL = proj(-180, 0, z), pR = proj(180, 0, z); ctx.beginPath(); ctx.moveTo(pL.x, pL.y); ctx.lineTo(pR.x, pR.y); ctx.stroke(); }
      objs.sort((a, b) => b.z - a.z).forEach(o => {
        drawPrism(o.x, o.y, o.z, o.size, o.kind === 'gem' ? SEC_ACCENT : ACCENT, '#1e293b', o.rot, o.kind === 'gem' ? BONUS_ICON : ENEMY_ICON);
      });
      shots.forEach(s => { const p = proj(s.x, s.y, s.z); ctx.font = '13px system-ui'; ctx.textAlign = 'center'; ctx.fillText(WEAPON_ICON, p.x, p.y); });
      if (invuln % 6 < 4) drawPrism(px * 22, pyOff, 30, 20, SEC_ACCENT, ACCENT, 0, HERO_ICON);
      requestAnimationFrame(stepFallback);
    }
    stepFallback();
  }

  document.getElementById('dashBtn').onclick = function (e) { e.stopPropagation(); window.__gameDash && window.__gameDash(); };
  document.getElementById('novaBtn').onclick = function (e) { e.stopPropagation(); window.__gameNova && window.__gameNova(); };
  document.getElementById('replayBtn').onclick = function (e) { e.stopPropagation(); window.__gameInit && window.__gameInit(); };

  cv.addEventListener('pointerdown', function (e) {
    const r = cv.getBoundingClientRect();
    tx = (((e.clientX - r.left) / r.width) - 0.5) * 9.0;
    if (window.__gameShoot) window.__gameShoot(false);
  });
  cv.addEventListener('pointermove', function (e) {
    if (e.buttons > 0 || e.pointerType === 'touch') {
      const r = cv.getBoundingClientRect();
      tx = (((e.clientX - r.left) / r.width) - 0.5) * 9.0;
    }
  });

  const keys = {};
  window.addEventListener('keydown', function (e) {
    keys[e.key] = true;
    if (e.key === ' ') { e.preventDefault(); if (window.__gameShoot) window.__gameShoot(false); }
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'z') { if (window.__gameDash) window.__gameDash(); }
    if (e.key === 'Shift') { if (window.__gameNova) window.__gameNova(); }
  });
  window.addEventListener('keyup', function (e) { keys[e.key] = false; });
  setInterval(function () {
    if (over) return;
    if (keys['ArrowLeft'] || keys['a'] || keys['q']) tx = Math.max(-4.5, tx - 0.35);
    if (keys['ArrowRight'] || keys['d']) tx = Math.min(4.5, tx + 0.35);
  }, 16);
})();
</script>
</body>
</html>`;
}
