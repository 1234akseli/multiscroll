/**
 * Bespoke Multi-Genre Playable HTML5 Game Synthesizers (Better than Pre-Installed Games)
 * Each engine builds a rich, self-contained 1:1 320x320 HTML5 game with:
 * - Custom vector/canvas artwork & animated backgrounds (never blank black screens)
 * - Waves / levels / smart AI opponents / power-ups / combos / screen shake
 * - Full pointer/touch + keyboard controls + localized UI
 * - Instant frame-0 rendering verified by Node VM + Copilot WebAudio SFX
 */

export interface GamePromptTheme {
  prompt: string;
  title: string;
  genre: string;
  accent: string;
  lang: string;
  heroIcon: string;
  enemyIcon: string;
  bonusIcon: string;
  weaponIcon: string;
  heroName: string;
  enemyName: string;
  bgTop: string;
  bgBottom: string;
  seed?: number;
  isRemix?: boolean;
  uiStrings: {
    score: string;
    wave: string;
    level: string;
    lives: string;
    replay: string;
    gameOver: string;
    victory: string;
    goal: string;
    lap: string;
    combo: string;
    upgradeTitle: string;
    kickLeft: string;
    kickShoot: string;
    kickRight: string;
    savedMsg: string;
    interceptedMsg: string;
    endMsg: string;
    steerLeft: string;
    steerRight: string;
    fastAtk: string;
    uppercutAtk: string;
    guardBtn: string;
    attackWarn: string;
    prepBtn: string;
    cookGreenBtn: string;
    serveBtn: string;
    preppedPop: string;
    cookedPop: string;
    missingPop: string;
    servedPop: string;
    serviceDone: string;
    step1Prep: string;
    step2Cook: string;
    step3Serve: string;
    jump2Btn: string;
    movesUnit: string;
    dashBtn: string;
    novaBtn: string;
    skillTriple: string;
    skillOrbit: string;
    skillHeal: string;
    chessHint: string;
    yourTurn: string;
    drawMsg: string;
    tetrisLabel: string;
    laserBtn: string;
    frostBtn: string;
    perClickUnit: string;
    perSecUnit: string;
    customDefaultTitle: string;
    sixAiTag: string;
  };
}

export function getUiStrings(lang: string): GamePromptTheme['uiStrings'] {
  const L = ['fr', 'en', 'es', 'de', 'ja', 'ar', 'zh'].includes(lang) ? lang : 'fr';
  const map: Record<string, GamePromptTheme['uiStrings']> = {
    fr: {
      score: 'Score', wave: 'Vague', level: 'Niv.', lives: 'Vies', replay: 'Rejouer', gameOver: 'FIN DE PARTIE', victory: 'VICTOIRE !', goal: 'BUT !', lap: 'Tour', combo: 'Combo', upgradeTitle: 'CHOISIS UN POUVOIR',
      kickLeft: '↖️ Effet G', kickShoot: '⚽ TIRER !', kickRight: 'Effet D ↗️', savedMsg: '🧤 ARRÊT !', interceptedMsg: '💥 INTERCEPTÉ !', endMsg: '⏱️ FIN',
      steerLeft: '◀ Gauche', steerRight: 'Droite ▶',
      fastAtk: '👊 Rapide', uppercutAtk: '💥 Uppercut', guardBtn: '🛡️ Garde', attackWarn: '⚠️ ATTAQUE !',
      prepBtn: '🔪 Préparer', cookGreenBtn: '🔥 Cuire (Zone Verte)', serveBtn: '🔔 Servir', preppedPop: '🔪 Préparé !', cookedPop: '🔥 Cuisson Parfaite !', missingPop: '💨 Raté ! Réessaie', servedPop: '⭐ Servi +', serviceDone: 'SERVICE TERMINÉ',
      step1Prep: '1. 🔪 Préparer', step2Cook: '2. 🔥 Cuire dans la zone verte', step3Serve: '3. 🔔 Servir le plat !',
      jump2Btn: '🦘 SAUTER (x2)', movesUnit: 'coups',
      dashBtn: '💨 Dash Esquive', novaBtn: '💥 Onde Spéciale', skillTriple: '🔱 Triple Tir & Dégâts', skillOrbit: '🌀 Lames Orbitales', skillHeal: '❤️ +2 Vies & Vitesse',
      chessHint: 'Clique ta pièce blanche puis une case !', yourTurn: '🟡 À toi !', drawMsg: 'Égalité !', tetrisLabel: '🧱 Tétris 60 FPS', laserBtn: '🔫 Laser (50)', frostBtn: '❄️ Gel (70)', perClickUnit: 'clic', perSecUnit: 'sec',
      customDefaultTitle: 'Jeu sur-mesure', sixAiTag: 'Les 6 IA',
    },
    en: {
      score: 'Score', wave: 'Wave', level: 'Lv.', lives: 'Lives', replay: 'Play Again', gameOver: 'GAME OVER', victory: 'VICTORY!', goal: 'GOAL!', lap: 'Lap', combo: 'Combo', upgradeTitle: 'PICK AN UPGRADE',
      kickLeft: '↖️ Curve L', kickShoot: '⚽ SHOOT!', kickRight: 'Curve R ↗️', savedMsg: '🧤 SAVED!', interceptedMsg: '💥 INTERCEPTED!', endMsg: '⏱️ TIME UP',
      steerLeft: '◀ Left', steerRight: 'Right ▶',
      fastAtk: '👊 Jab', uppercutAtk: '💥 Uppercut', guardBtn: '🛡️ Guard', attackWarn: '⚠️ INCOMING!',
      prepBtn: '🔪 Prep', cookGreenBtn: '🔥 Cook (Green Zone)', serveBtn: '🔔 Serve', preppedPop: '🔪 Prepped!', cookedPop: '🔥 Perfect Sear!', missingPop: '💨 Missed! Retry', servedPop: '⭐ Served +', serviceDone: 'SERVICE COMPLETE',
      step1Prep: '1. 🔪 Prep food', step2Cook: '2. 🔥 Cook in green zone', step3Serve: '3. 🔔 Serve dish!',
      jump2Btn: '🦘 JUMP (x2)', movesUnit: 'moves',
      dashBtn: '💨 Dodge Dash', novaBtn: '💥 Nova Blast', skillTriple: '🔱 Triple Shot & DMG', skillOrbit: '🌀 Orbit Blades', skillHeal: '❤️ +2 HP & Speed',
      chessHint: 'Tap a white piece then a target square!', yourTurn: '🟡 Your turn!', drawMsg: 'Draw!', tetrisLabel: '🧱 Tetris 60 FPS', laserBtn: '🔫 Laser (50)', frostBtn: '❄️ Frost (70)', perClickUnit: 'click', perSecUnit: 'sec',
      customDefaultTitle: 'Custom Game', sixAiTag: '6 AIs',
    },
    es: {
      score: 'Puntos', wave: 'Oleada', level: 'Niv.', lives: 'Vidas', replay: 'Jugar otra vez', gameOver: 'FIN DEL JUEGO', victory: '¡VICTORIA!', goal: '¡GOL!', lap: 'Vuelta', combo: 'Combo', upgradeTitle: 'ELIGE MEJORA',
      kickLeft: '↖️ Efecto I', kickShoot: '⚽ ¡TIRAR!', kickRight: 'Efecto D ↗️', savedMsg: '🧤 ¡PARADA!', interceptedMsg: '💥 ¡ROBO!', endMsg: '⏱️ FIN',
      steerLeft: '◀ Izq', steerRight: 'Der ▶',
      fastAtk: '👊 Rápido', uppercutAtk: '💥 Uppercut', guardBtn: '🛡️ Guardia', attackWarn: '⚠️ ¡ATAQUE!',
      prepBtn: '🔪 Preparar', cookGreenBtn: '🔥 Cocinar (Verde)', serveBtn: '🔔 Servir', preppedPop: '🔪 ¡Listo!', cookedPop: '🔥 ¡Punto exacto!', missingPop: '💨 ¡Fallado!', servedPop: '⭐ Servido +', serviceDone: 'SERVICIO TERMINADO',
      step1Prep: '1. 🔪 Preparar', step2Cook: '2. 🔥 Cocinar en zona verde', step3Serve: '3. 🔔 ¡Servir plato!',
      jump2Btn: '🦘 SALTAR (x2)', movesUnit: 'movs',
      dashBtn: '💨 Esquive', novaBtn: '💥 Onda Nova', skillTriple: '🔱 Triple Disparo', skillOrbit: '🌀 Hojas Orbitales', skillHeal: '❤️ +2 Vidas y Vel.',
      chessHint: '¡Toca tu pieza blanca y una casilla!', yourTurn: '🟡 ¡Tu turno!', drawMsg: '¡Empate!', tetrisLabel: '🧱 Tetris 60 FPS', laserBtn: '🔫 Láser (50)', frostBtn: '❄️ Hielo (70)', perClickUnit: 'clic', perSecUnit: 'seg',
      customDefaultTitle: 'Juego a medida', sixAiTag: 'Las 6 IA',
    },
    de: {
      score: 'Punkte', wave: 'Welle', level: 'Lv.', lives: 'Leben', replay: 'Nochmal', gameOver: 'GAME OVER', victory: 'SIEG!', goal: 'TOR!', lap: 'Runde', combo: 'Kombo', upgradeTitle: 'KRAFT WÄHLEN',
      kickLeft: '↖️ Links', kickShoot: '⚽ SCHUSS!', kickRight: 'Rechts ↗️', savedMsg: '🧤 GEHALTEN!', interceptedMsg: '💥 ABGEFANGEN!', endMsg: '⏱️ ENDE',
      steerLeft: '◀ Links', steerRight: 'Rechts ▶',
      fastAtk: '👊 Schnell', uppercutAtk: '💥 Uppercut', guardBtn: '🛡️ Deckung', attackWarn: '⚠️ ANGRIFF!',
      prepBtn: '🔪 Vorber.', cookGreenBtn: '🔥 Braten (Grün)', serveBtn: '🔔 Servieren', preppedPop: '🔪 Bereit!', cookedPop: '🔥 Perfekt!', missingPop: '💨 Daneben!', servedPop: '⭐ Serviert +', serviceDone: 'SERVICE BEENDET',
      step1Prep: '1. 🔪 Vorbereiten', step2Cook: '2. 🔥 Im grünen Bereich braten', step3Serve: '3. 🔔 Gericht servieren!',
      jump2Btn: '🦘 SPRINGEN (x2)', movesUnit: 'Züge',
      dashBtn: '💨 Ausweichen', novaBtn: '💥 Nova-Welle', skillTriple: '🔱 Dreifach-Schuss', skillOrbit: '🌀 Orbit-Klingen', skillHeal: '❤️ +2 Leben & Tempo',
      chessHint: 'Wähle eine weiße Figur & ein Feld!', yourTurn: '🟡 Du bist dran!', drawMsg: 'Unentschieden!', tetrisLabel: '🧱 Tetris 60 FPS', laserBtn: '🔫 Laser (50)', frostBtn: '❄️ Frost (70)', perClickUnit: 'Klick', perSecUnit: 'Sek',
      customDefaultTitle: 'Eigenes Spiel', sixAiTag: 'Die 6 KIs',
    },
    ja: {
      score: 'スコア', wave: 'ウェーブ', level: 'Lv.', lives: 'HP', replay: 'もう一度', gameOver: 'ゲームオーバー', victory: '勝利！', goal: 'ゴール！', lap: '周目', combo: 'コンボ', upgradeTitle: 'パワー選択',
      kickLeft: '↖️ 左カーブ', kickShoot: '⚽ シュート！', kickRight: '右カーブ ↗️', savedMsg: '🧤 セーブ！', interceptedMsg: '💥 カット！', endMsg: '⏱️ 終了',
      steerLeft: '◀ 左', steerRight: '右 ▶',
      fastAtk: '👊 ジャブ', uppercutAtk: '💥 アッパー', guardBtn: '🛡️ ガード', attackWarn: '⚠️ 攻撃！',
      prepBtn: '🔪 下ごしらえ', cookGreenBtn: '🔥 焼く(緑ゾーン)', serveBtn: '🔔 提供する', preppedPop: '🔪 準備完了！', cookedPop: '🔥 完璧！', missingPop: '💨 ミス！', servedPop: '⭐ 提供 +', serviceDone: '営業終了',
      step1Prep: '1. 🔪 下ごしらえ', step2Cook: '2. 🔥 緑ゾーンで加熱', step3Serve: '3. 🔔 料理を提供！',
      jump2Btn: '🦘 ジャンプ (x2)', movesUnit: '手',
      dashBtn: '💨 ダッシュ回避', novaBtn: '💥 ノヴァ波', skillTriple: '🔱 3連ショット＆威力', skillOrbit: '🌀 回転ブレード', skillHeal: '❤️ HP+2＆速度UP',
      chessHint: '白の駒を選んでマスをタップ！', yourTurn: '🟡 あなたの番！', drawMsg: '引き分け！', tetrisLabel: '🧱 テトリス 60 FPS', laserBtn: '🔫 レーザー (50)', frostBtn: '❄️ アイス (70)', perClickUnit: 'クリック', perSecUnit: '秒',
      customDefaultTitle: 'カスタムゲーム', sixAiTag: '6大AI',
    },
    ar: {
      score: 'النقاط', wave: 'موجة', level: 'مستوى', lives: 'حياة', replay: 'إعادة اللعب', gameOver: 'انتهت اللعبة', victory: 'فوز!', goal: 'هدف!', lap: 'لفة', combo: 'كومبو', upgradeTitle: 'اختر مهارة',
      kickLeft: '↖️ لفة يسار', kickShoot: '⚽ تسديد!', kickRight: 'لفة يمين ↗️', savedMsg: '🧤 تصدّي!', interceptedMsg: '💥 مقطوعة!', endMsg: '⏱️ انتهى',
      steerLeft: '◀ يسار', steerRight: 'يمين ▶',
      fastAtk: '👊 سريعة', uppercutAtk: '💥 صاعدة', guardBtn: '🛡️ دفاع', attackWarn: '⚠️ هجوم!',
      prepBtn: '🔪 تحضير', cookGreenBtn: '🔥 طهي (الأخضر)', serveBtn: '🔔 تقديم', preppedPop: '🔪 تم التحضير!', cookedPop: '🔥 طهي مثالي!', missingPop: '💨 خطأ! أعد', servedPop: '⭐ تم التقديم +', serviceDone: 'انتهت الخدمة',
      step1Prep: '1. 🔪 تحضير', step2Cook: '2. 🔥 الطهي بالمنطقة الخضراء', step3Serve: '3. 🔔 تقديم الطبق!',
      jump2Btn: '🦘 قفز (x2)', movesUnit: 'حركات',
      dashBtn: '💨 مراوغة سريعة', novaBtn: '💥 موجة خاصة', skillTriple: '🔱 إطلاق ثلاثي', skillOrbit: '🌀 شفرات دوارة', skillHeal: '❤️ +2 حياة وسرعة',
      chessHint: 'اختر قطعة بيضاء ثم مربعًا!', yourTurn: '🟡 دورك الآن!', drawMsg: 'تعادل!', tetrisLabel: '🧱 تتريس 60 FPS', laserBtn: '🔫 ليزر (50)', frostBtn: '❄️ جليد (70)', perClickUnit: 'نقرة', perSecUnit: 'ثانية',
      customDefaultTitle: 'لعبة مخصصة', sixAiTag: '6 ذكاءات',
    },
    zh: {
      score: '得分', wave: '波次', level: '关卡', lives: '生命', replay: '再玩一次', gameOver: '游戏结束', victory: '胜利！', goal: '进球！', lap: '圈数', combo: '连击', upgradeTitle: '选择强化技能',
      kickLeft: '↖️ 左弧线', kickShoot: '⚽ 射门！', kickRight: '右弧线 ↗️', savedMsg: '🧤 扑救成功！', interceptedMsg: '💥 被拦截！', endMsg: '⏱️ 结束',
      steerLeft: '◀ 左转', steerRight: '右转 ▶',
      fastAtk: '👊 快拳', uppercutAtk: '💥 上勾拳', guardBtn: '🛡️ 防御', attackWarn: '⚠️ 来袭！',
      prepBtn: '🔪 备菜', cookGreenBtn: '🔥 烹饪(绿色区)', serveBtn: '🔔 上菜', preppedPop: '🔪 备菜完成！', cookedPop: '🔥 火候完美！', missingPop: '💨 失误！重试', servedPop: '⭐ 上菜 +', serviceDone: '营业结束',
      step1Prep: '1. 🔪 切配备菜', step2Cook: '2. 🔥 在绿色区域烹饪', step3Serve: '3. 🔔 点击上菜！',
      jump2Btn: '🦘 二段跳 (x2)', movesUnit: '步',
      dashBtn: '💨 闪避冲刺', novaBtn: '💥 能量新星', skillTriple: '🔱 三连发与伤害', skillOrbit: '🌀 环绕飞刃', skillHeal: '❤️ +2 生命与移速',
      chessHint: '点击你的白棋再点击目标格！', yourTurn: '🟡 轮到你了！', drawMsg: '平局！', tetrisLabel: '🧱 方块消除 60 FPS', laserBtn: '🔫 激光塔 (50)', frostBtn: '❄️ 冰霜塔 (70)', perClickUnit: '点击', perSecUnit: '秒',
      customDefaultTitle: '定制游戏', sixAiTag: '6大AI',
    },
  };
  return map[L];
}

export function createSeededRng(seed: number): () => number {
  let t = (Math.floor(seed) || 1337) >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function deriveSeededVariant(th: GamePromptTheme) {
  const numericSeed =
    typeof th.seed === 'number' && Number.isFinite(th.seed)
      ? Math.abs(Math.floor(th.seed))
      : Array.from(th.prompt + th.title).reduce((acc, ch) => (acc * 33 + ch.charCodeAt(0)) | 0, 5381);
  const rng = createSeededRng(numericSeed + (th.isRemix ? 7919 : 0));
  const paletteAccents = ['#06b6d4', '#f97316', '#a855f7', '#10b981', '#ec4899', '#eab308', '#3b82f6', '#f43f5e'];
  const skyPairs = [
    ['#0b1f33', '#040914'],
    ['#1e1038', '#060410'],
    ['#2b120a', '#090403'],
    ['#0a2824', '#030b0a'],
    ['#29152c', '#09040b'],
    ['#111c3a', '#050812'],
    ['#1f2410', '#070904'],
    ['#261322', '#08040a'],
  ];
  const pairIdx = Math.floor(rng() * skyPairs.length);
  const explicitColorRequested = /\b(rouge|red|rubis|bleu|blue|cyan|vert|green|emerald|violet|purple|rose|pink|orange|jaune|yellow|gold|or)\b/i.test(th.prompt || '');
  const altAccents = paletteAccents.filter((c) => c.toLowerCase() !== String(th.accent || '').toLowerCase());
  const pickedAccent = th.isRemix
    ? altAccents[Math.floor(rng() * altAccents.length)] || '#a855f7'
    : explicitColorRequested
    ? th.accent
    : paletteAccents[Math.floor(rng() * paletteAccents.length)] || th.accent;
  const secondaryAccents = paletteAccents.filter((c) => c.toLowerCase() !== pickedAccent.toLowerCase());
  const secondaryAccent = secondaryAccents[Math.floor(rng() * secondaryAccents.length)] || '#38bdf8';
  return {
    seed: numericSeed,
    rng,
    accent: pickedAccent,
    secondaryAccent,
    bgTop: skyPairs[pairIdx][0],
    bgBottom: skyPairs[pairIdx][1],
    speedMul: Number((0.92 + rng() * 0.34).toFixed(2)),
    layoutVariant: Math.floor(rng() * 4),
    badgePrefix: th.isRemix ? '⚡' : '',
  };
}

export function escHtml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function wrapBespokeShell(title: string, lang: string, bodyAndScript: string): string {
  const safeLang = ['fr', 'en', 'es', 'de', 'ja', 'ar', 'zh'].includes(lang) ? lang : 'fr';
  const dir = safeLang === 'ar' ? 'rtl' : 'ltr';
  return `<!DOCTYPE html>
<html lang="${safeLang}" dir="${dir}">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"/>
<title>${escHtml(title)}</title>
<style>
  *{box-sizing:border-box;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;}
  html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;overscroll-behavior:none;background:#070b14;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;}
  #root{width:100%;height:100%;min-height:280px;display:flex;flex-direction:column;position:relative;background:radial-gradient(circle at 50% 20%,#111c36 0%,#060a14 88%);}
  canvas{display:block;width:100%;height:100%;touch-action:none;}
  .hud{position:absolute;top:8px;left:8px;right:8px;display:flex;justify-content:space-between;align-items:center;gap:6px;pointer-events:none;z-index:10;font-size:12px;font-weight:700;font-variant-numeric:tabular-nums;}
  .pill{background:rgba(2,6,23,0.88);border:1px solid rgba(56,189,248,0.48);padding:5px 11px;border-radius:999px;backdrop-filter:blur(8px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:65%;box-shadow:0 4px 12px rgba(0,0,0,0.4);}
  .btn{pointer-events:auto;touch-action:manipulation;cursor:pointer;border:1px solid rgba(255,255,255,0.22);border-radius:12px;min-height:44px;min-width:44px;padding:8px 14px;font-weight:800;font-size:12px;background:linear-gradient(135deg,#06b6d4,#6366f1);color:#fff;box-shadow:0 4px 14px rgba(6,182,212,0.32);display:inline-flex;align-items:center;justify-content:center;gap:6px;}
  .btn:active{transform:scale(0.95);}
  .overlay{position:absolute;inset:0;background:rgba(2,6,23,0.92);backdrop-filter:blur(8px);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;z-index:20;text-align:center;padding:16px;}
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

// ============================================================================
// 1. SOCCER MATCH (3 Distinct Modes: Free-Kick Wall, Target Blitz, Classic Dribble)
// ============================================================================
export function buildSoccerMatchGame(th: GamePromptTheme): string {
  const ui = th.uiStrings;
  const sv = deriveSeededVariant(th);
  const p = (th.prompt || th.title || '').toLowerCase();
  const isOcean = /mer|oc[eé]an|plage|eau|water|sea|beach|sous-marine|piscine/i.test(p);
  const variant = /penalty|penalt|coup\s*franc|mur|tir\s*au\s*but/i.test(p)
    ? (th.isRemix ? (1 + sv.layoutVariant % 2) : 1)
    : /cible|précis|precis|coin|lucarne|vent|challenge/i.test(p)
    ? 2
    : sv.layoutVariant % 3;
  const stripePalettes = isOcean
    ? [['#0ea5e9', '#0284c7'], ['#38bdf8', '#0ea5e9'], ['#0284c7', '#0369a1'], ['#7dd3fc', '#38bdf8']]
    : [
        ['#166534', '#15803d'],
        ['#1e3a2f', '#14532d'],
        ['#0f5132', '#198754'],
        ['#064e3b', '#047857'],
      ];
  const [stripeDark, stripeLight] = stripePalettes[(variant + sv.layoutVariant) % stripePalettes.length];
  const defSpeedMul = Number(((variant === 1 ? 0.85 : variant === 2 ? 1.25 : 1.0) * sv.speedMul).toFixed(2));
  const accentCol = isOcean ? '#fde047' : sv.accent;

  return wrapBespokeShell(
    th.title,
    th.lang,
    `<div class="hud"><span class="pill">${sv.badgePrefix}⚽ ${escHtml(th.title.slice(0, 18))}</span><span class="pill" id="sc">0 - 0 · ⏱️ 60s</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div style="position:absolute;bottom:6px;left:8px;right:8px;display:flex;justify-content:center;gap:8px;z-index:10">
  <button class="btn" onclick="kickBall(-0.38)">${ui.kickLeft}</button>
  <button class="btn" style="background:linear-gradient(90deg,#10b981,#059669)" onclick="kickBall(0)">${ui.kickShoot}</button>
  <button class="btn" onclick="kickBall(0.38)">${ui.kickRight}</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
const VARIANT=${variant};
const IS_OCEAN=${isOcean ? 'true' : 'false'};
let px=160,py=250,tx=160,ty=250,bx=160,by=234,bvx=0,bvy=0,bspin=0,shotActive=false,wind=0;
let keeper={x:160,vx:2.1*${defSpeedMul},dive:0};
let defs=VARIANT===1
  ? [{x:132,y:120,vx:0.9*${sv.speedMul}},{x:160,y:120,vx:0.9*${sv.speedMul}},{x:188,y:120,vx:0.9*${sv.speedMul}}]
  : VARIANT===2
  ? [{x:95,y:140,vx:2.4*${sv.speedMul}},{x:225,y:180,vx:-2.4*${sv.speedMul}},{x:160,y:205,vx:1.8*${sv.speedMul}}]
  : [{x:110,y:145,vx:1.8*${sv.speedMul}},{x:210,y:185,vx:-2.1*${sv.speedMul}}];
let bonusRing={x:112,y:40,active:VARIANT!==0};
let goals=0,aiGoals=0,score=0,timeLeft=60,over=false,flash='',flashT=0,f=0,sparks=[];
function burst(cx,cy,col){for(let i=0;i<16;i++){const a=Math.random()*6.28,sp=1.5+Math.random()*3.5;sparks.push({x:cx,y:cy,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,l:22,c:col});}}
function resetPos(){
  px=160;py=252;tx=160;ty=252;bx=160;by=234;bvx=0;bvy=0;bspin=0;shotActive=false;keeper.dive=0;
  wind=VARIANT===2?(Math.random()-0.5)*0.09:0;
  if(VARIANT!==0)bonusRing={x:Math.random()<0.5?110:210,y:40,active:true};
}
function start(){goals=0;aiGoals=0;score=0;timeLeft=60;over=false;flash='';flashT=0;sparks=[];reportScore(0);resetPos();}
function kickBall(curve){
  if(over){start();return;}
  if(shotActive)return;
  shotActive=true;
  const ang=Math.atan2(48-by,(curve*115+160)-bx);
  bvx=Math.cos(ang)*(VARIANT===1?7.0:6.3);bvy=Math.sin(ang)*(VARIANT===1?7.1:6.4);bspin=curve*-0.16;
  playSfx('dash');
}
cv.onpointerdown=(e)=>{
  if(over){start();return;}
  const r=cv.getBoundingClientRect();
  const cx=(e.clientX-r.left)*(320/r.width),cy=(e.clientY-r.top)*(320/r.height);
  if(cy<115&&!shotActive){
    shotActive=true;
    const ang=Math.atan2(cy-by,cx-bx);
    bvx=Math.cos(ang)*6.5;bvy=Math.sin(ang)*6.5;bspin=(cx-160)*-0.0012;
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
      bvx+=bspin+wind;bx+=bvx;by+=bvy;
      if(bx<14||bx>306)bvx*=-0.8;
      if(by<78&&by>46&&Math.abs(bx-keeper.x)<22){
        bvy=3.8;bvx=(bx-keeper.x)*0.2;shotActive=false;flash='${ui.savedMsg}';flashT=30;playSfx('hit');setTimeout(resetPos,450);
      }
      if(by<=52&&bx>95&&bx<225){
        const hitCorner=bonusRing.active&&Math.abs(bx-bonusRing.x)<22;
        goals++;score+=250+(Math.abs(bspin)>0.05?100:0)+(hitCorner?150:0);reportScore(score);
        burst(bx,50,'#facc15');playSfx('win');flash=hitCorner?'🎯 +400':'⚽ ${ui.goal} +250';flashT=45;shotActive=false;setTimeout(resetPos,550);
      }else if(by<20||by>315){shotActive=false;resetPos();}
    }
    keeper.x+=keeper.vx;if(keeper.x<106||keeper.x>214)keeper.vx*=-1;
    if(shotActive&&bvy<0&&by<145){keeper.x+=(bx-keeper.x)*0.075;}
    defs.forEach(d=>{
      d.x+=d.vx;if(d.x<32||d.x>288)d.vx*=-1;
      if(Math.hypot(bx-d.x,by-d.y)<17){
        aiGoals++;score=Math.max(0,score-50);playSfx('over');flash='${ui.interceptedMsg}';flashT=32;burst(bx,by,'#f43f5e');resetPos();
      }
    });
  }
  for(let r=0;r<10;r++){
    x.fillStyle=r%2===0?'${stripeLight}':'${stripeDark}';
    x.fillRect(0,r*32,320,32);
    if(IS_OCEAN){
      x.fillStyle='rgba(255,255,255,0.2)';
      x.beginPath();x.arc((r*55 + f*3)%320, r*32 + 16, 10 + Math.sin(f*0.1 + r)*5, 0, 6.28);x.fill();
    }
  }
  x.strokeStyle=IS_OCEAN?'rgba(253,224,71,0.7)':'rgba(255,255,255,0.45)';x.lineWidth=2;x.strokeRect(14,48,292,252);
  x.strokeRect(72,48,176,58);x.beginPath();x.arc(160,175,38,0,6.28);x.stroke();
  x.fillStyle=IS_OCEAN?'rgba(253,224,71,0.25)':'rgba(255,255,255,0.12)';x.fillRect(95,28,130,24);
  x.strokeStyle=IS_OCEAN?'#fde047':'#fff';x.lineWidth=3;x.strokeRect(95,28,130,24);
  if(bonusRing.active){x.strokeStyle='#facc15';x.lineWidth=2;x.beginPath();x.arc(bonusRing.x,bonusRing.y,11,0,6.28);x.stroke();}
  x.fillStyle=IS_OCEAN?'#f97316':'#f97316';x.beginPath();x.arc(keeper.x,62,11,0,6.28);x.fill();
  x.fillStyle='#fff';x.fillRect(keeper.x-14,58,6,8);x.fillRect(keeper.x+8,58,6,8);
  defs.forEach(d=>{x.fillStyle=IS_OCEAN?'#0284c7':'#e11d48';x.beginPath();x.arc(d.x,d.y,11,0,6.28);x.fill();x.strokeStyle='#fff';x.lineWidth=1.5;x.stroke();});
  x.fillStyle='${accentCol}';x.beginPath();x.arc(px,py,12,0,6.28);x.fill();x.strokeStyle='#fff';x.lineWidth=2;x.stroke();
  x.fillStyle='#fff';x.shadowColor='#facc15';x.shadowBlur=shotActive?10:0;x.beginPath();x.arc(bx,by,7,0,6.28);x.fill();x.shadowBlur=0;
  x.strokeStyle='#0f172a';x.lineWidth=1.5;x.stroke();
  sparks.forEach(s=>{s.x+=s.vx;s.y+=s.vy;s.l--;x.fillStyle=s.c;x.fillRect(s.x,s.y,3,3);});sparks=sparks.filter(s=>s.l>0);
  if(flashT>0){flashT--;x.fillStyle='#facc15';x.font='bold 18px sans-serif';x.textAlign='center';x.fillText(flash,160,150);}
  document.getElementById('sc').textContent=goals+' - '+aiGoals+' · ⏱️ '+timeLeft+'s · '+score+'pts';
  if(over){x.fillStyle='rgba(2,6,23,0.86)';x.fillRect(0,0,320,320);x.fillStyle='#fff';x.font='bold 17px sans-serif';x.textAlign='center';x.fillText((goals>=aiGoals?'🏆 ${ui.victory}':'${ui.endMsg}')+' '+goals+' - '+aiGoals,160,142);x.font='13px sans-serif';x.fillStyle='#38bdf8';x.fillText('${ui.score}: '+score+' · ${ui.replay}',160,172);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
  );
}

// ============================================================================
// 2. FORMULA DRIFT GRAND PRIX (True Winding Track, Steering Physics & AI Rivals!)
// ============================================================================
export function buildGrandPrixGame(th: GamePromptTheme): string {
  const ui = th.uiStrings;
  const sv = deriveSeededVariant(th);
  const trackFreqA = (0.009 + sv.rng() * 0.007).toFixed(4);
  const trackAmpA = Math.round(38 + sv.rng() * 22);
  const trackFreqB = (0.004 + sv.rng() * 0.005).toFixed(4);
  const grassPalettes = ['#14532d', '#1e1b4b', '#3f1d0b', '#0f3d3e'];
  const turfBg = grassPalettes[sv.layoutVariant % grassPalettes.length];
  const kerbColors = sv.layoutVariant % 2 === 0 ? ['#ef4444', '#f8fafc'] : [sv.accent, '#facc15'];
  const rivalSpMul = sv.speedMul;
  return wrapBespokeShell(
    th.title,
    th.lang,
    `<div class="hud"><span class="pill">${sv.badgePrefix}🏎️ ${escHtml(th.title.slice(0, 18))}</span><span class="pill" id="sc">0 km/h · ${ui.lap} 1/3</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div style="position:absolute;bottom:6px;left:8px;right:8px;display:flex;justify-content:space-between;gap:6px;z-index:10">
  <button class="btn" onpointerdown="steer=-1" onpointerup="steer=0" onpointerleave="steer=0">${ui.steerLeft}</button>
  <button class="btn" style="flex:1;background:linear-gradient(90deg,#f97316,#ef4444)" onclick="useNitro()">🔥 NITRO</button>
  <button class="btn" onpointerdown="steer=1" onpointerup="steer=0" onpointerleave="steer=0">${ui.steerRight}</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
// Real closed circuit spline loop in world coordinates (unique seeded geometry)
let dist=0,carX=0,speed=2.6*${rivalSpMul},steer=0,nitro=0,nitroFuel=100,score=0,lap=1,over=false,f=0;
let rivals=[{d:180,ox:-22,col:'#ef4444',sp:2.7*${rivalSpMul}},{d:360,ox:22,col:'#a855f7',sp:2.9*${rivalSpMul}},{d:540,ox:0,col:'#facc15',sp:3.05*${rivalSpMul}}];
let pads=[110,295,480,670],skids=[];
function roadCenter(d){return Math.sin(d*${trackFreqA})*${trackAmpA}+Math.cos(d*${trackFreqB})*24;}
function start(){dist=0;carX=0;speed=2.8*${rivalSpMul};nitro=0;nitroFuel=100;score=0;lap=1;over=false;skids=[];rivals=[{d:180,ox:-22,col:'#ef4444',sp:2.7*${rivalSpMul}},{d:360,ox:22,col:'#a855f7',sp:2.9*${rivalSpMul}},{d:540,ox:0,col:'#facc15',sp:3.05*${rivalSpMul}}];reportScore(0);}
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
    if(nitro>0){nitro--;speed=Math.min(7.4,speed+0.25);}
    else speed+=( (onGrass?1.8:4.1*${rivalSpMul}) - speed)*0.05;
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
  x.fillStyle='${turfBg}';x.fillRect(0,0,320,320);
  for(let row=0;row<320;row+=8){
    const wd=dist+(235-row)*1.2;
    const cx=160+roadCenter(wd)-roadCenter(dist)*0.35;
    const kerb=Math.floor(wd/20)%2===0?'${kerbColors[0]}':'${kerbColors[1]}';
    x.fillStyle=kerb;x.fillRect(cx-64,row,128,9);
    x.fillStyle='#1e293b';x.fillRect(cx-56,row,112,9);
    if(Math.floor(wd/24)%2===0){x.fillStyle='rgba(255,255,255,0.4)';x.fillRect(cx-2,row,4,8);}
  }
  // Boost pads & themed scenery
  for(let r=0;r<4;r++){
    const sy=(dist*1.2+r*85)%340-10;
    const scx=160+roadCenter(dist+(235-sy)*1.2)-roadCenter(dist)*0.35;
    x.font='14px sans-serif';x.textAlign='center';
    x.fillText('${th.bonusIcon}',r%2===0?Math.max(14,scx-78):Math.min(306,scx+78),sy);
  }
  pads.forEach(p=>{
    const wd=(Math.floor(dist/800)*800)+p;
    const ry=235-(wd-dist)*1.2;
    if(ry>-20&&ry<330){const cx=160+roadCenter(wd)-roadCenter(dist)*0.35;x.fillStyle='${sv.accent}';x.fillRect(cx-16,ry-6,32,12);x.fillStyle='#fff';x.font='10px sans-serif';x.textAlign='center';x.fillText('⚡',cx,ry+3);}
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
  document.getElementById('sc').textContent=kmh+' km/h · ${ui.lap} '+Math.min(3,lap)+'/3 · '+score;
  if(over){x.fillStyle='rgba(2,6,23,0.88)';x.fillRect(0,0,320,320);x.fillStyle='#facc15';x.font='bold 18px sans-serif';x.textAlign='center';x.fillText('🏁 ${ui.victory}',160,140);x.fillStyle='#fff';x.font='13px sans-serif';x.fillText('${ui.score}: '+score+' · ${ui.replay}',160,170);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
  );
}

// ============================================================================
// 3. 2D FIGHTING / BOXING DUEL ARENA (Stamina, Combo, Guard, AI Challenger)
// ============================================================================
export function buildFightingDuelGame(th: GamePromptTheme): string {
  const ui = th.uiStrings;
  const sv = deriveSeededVariant(th);
  const arenaTop = ['#1e1b4b', '#3b0764', '#311026', '#0c2438'][sv.layoutVariant % 4];
  const enemyCol = ['#f43f5e', '#f97316', '#a855f7', '#eab308'][sv.layoutVariant % 4];
  return wrapBespokeShell(
    th.title,
    th.lang,
    `<div class="hud"><span class="pill">${sv.badgePrefix}🥊 ${escHtml(th.title.slice(0, 18))}</span><span class="pill" id="sc">Round 1 · ${ui.score}: 0</span></div>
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
  const g=x.createLinearGradient(0,0,0,320);g.addColorStop(0,'${arenaTop}');g.addColorStop(1,'#090d16');x.fillStyle=g;x.fillRect(0,0,320,320);
  x.fillStyle='#1e293b';x.fillRect(0,220,320,100);
  x.strokeStyle='${sv.accent}';x.lineWidth=3;x.beginPath();x.moveTo(0,145);x.lineTo(320,145);x.moveTo(0,175);x.lineTo(320,175);x.stroke();
  // Health Bars
  const maxE=100+round*20;
  x.fillStyle='#334155';x.fillRect(16,42,120,10);x.fillRect(184,42,120,10);
  x.fillStyle='#10b981';x.fillRect(16,42,(php/100)*120,10);
  x.fillStyle='#f43f5e';x.fillRect(184,42,(ehp/maxE)*120,10);
  // Telegraph warning
  if(eState==='windup'){x.fillStyle='#facc15';x.font='bold 14px sans-serif';x.textAlign='center';x.fillText('${ui.attackWarn}',ex,115);}
  drawFighter(px,180,'${sv.accent}',false,pAnim>4,guard);
  drawFighter(ex,180,'${enemyCol}',true,eState==='strike',false);
  x.font='16px sans-serif';x.textAlign='center';
  x.fillText('${th.heroIcon}',px,132);
  x.fillText('${th.enemyIcon}',ex,132);
  sparks.forEach(s=>{s.x+=s.vx;s.y+=s.vy;s.l--;x.fillStyle=s.c;x.fillRect(s.x,s.y,4,4);});sparks=sparks.filter(s=>s.l>0);
  x.restore();
  document.getElementById('sc').textContent='Round '+round+' · ${ui.score}: '+score;
  if(over){x.fillStyle='rgba(2,6,23,0.88)';x.fillRect(0,0,320,320);x.fillStyle='#f43f5e';x.font='bold 20px sans-serif';x.textAlign='center';x.fillText('K.O. · ${ui.gameOver}',160,140);x.fillStyle='#fff';x.font='13px sans-serif';x.fillText('${ui.score}: '+score+' · ${ui.replay}',160,170);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
  );
}

// ============================================================================
// 4. BASKETBALL ARC PHYSICS (Drag/Tap Trajectory & Swish Combos!)
// ============================================================================
export function buildBasketballHoopsGame(th: GamePromptTheme): string {
  const ui = th.uiStrings;
  const sv = deriveSeededVariant(th);
  const courtCols = ['#92400e', '#1e3a8a', '#7c2d12', '#134e4a'];
  const courtWood = courtCols[sv.layoutVariant % courtCols.length];
  const initHoopY = Math.round(98 + sv.rng() * 34);
  return wrapBespokeShell(
    th.title,
    th.lang,
    `<div class="hud"><span class="pill">${sv.badgePrefix}🏀 ${escHtml(th.title.slice(0, 18))}</span><span class="pill" id="sc">${ui.score}: 0 · ⏱️ 45s</span></div>
<canvas id="c" width="320" height="320"></canvas>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
let bx=80,by=255,bvx=0,bvy=0,flying=false,drag=false,sx=80,sy=255,cx=80,cy=255;
let hoopX=248,hoopY=${initHoopY},hoopDir=${(0.7 * sv.speedMul).toFixed(2)},score=0,streak=0,timeLeft=45,over=false,sparks=[],msg='';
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
    if(score>=${sv.layoutVariant >= 2 ? 0 : 300}){hoopX+=hoopDir;if(hoopX<205||hoopX>278)hoopDir*=-1;}
    if(flying){
      bvy+=0.34;bx+=bvx;by+=bvy;
      // Backboard bounce
      if(bx>hoopX+20&&bx<hoopX+28&&by>hoopY-35&&by<hoopY+8){bvx=-Math.abs(bvx)*0.7;playSfx('hit');}
      // Score hoop check
      if(bvy>0&&Math.abs(bx-hoopX)<17&&Math.abs(by-hoopY)<10){
        streak++;const pts=100+(streak>1?streak*30:0);score+=pts;reportScore(score);
        burst(hoopX,hoopY);playSfx('win');msg=(streak>1?'🔥 SWISH x'+streak:'🏀 +100');resetBall();
      }
      if(by>325||bx>335||bx<-20){streak=0;resetBall();}
    }
  }
  const g=x.createLinearGradient(0,0,0,320);g.addColorStop(0,'${sv.bgTop}');g.addColorStop(1,'${sv.bgBottom}');x.fillStyle=g;x.fillRect(0,0,320,320);
  // Court floor
  x.fillStyle='${courtWood}';x.fillRect(0,275,320,45);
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
  document.getElementById('sc').textContent='${ui.score}: '+score+' · ⏱️ '+timeLeft+'s';
  if(over){x.fillStyle='rgba(2,6,23,0.88)';x.fillRect(0,0,320,320);x.fillStyle='#facc15';x.font='bold 18px sans-serif';x.textAlign='center';x.fillText('🏀 BUZZER · '+score+' PTS',160,145);x.fillStyle='#fff';x.font='13px sans-serif';x.fillText('${ui.replay}',160,175);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
  );
}

// ============================================================================
// 5. MASTERCHEF KITCHEN & ORDERS SIMULATOR
// ============================================================================
export function buildCookingKitchenGame(th: GamePromptTheme): string {
  const ui = th.uiStrings;
  const sv = deriveSeededVariant(th);
  const p = th.prompt.toLowerCase();
  const isEn = th.lang !== 'fr';
  const baseMenus = /sushi|japon|japan/i.test(p)
    ? [{ n: isEn ? 'Salmon Sushi' : 'Sushi Saumon', ic: '🍣' }, { n: isEn ? 'Royal Ramen' : 'Ramen Royal', ic: '🍜' }, { n: isEn ? 'Dragon Maki' : 'Maki Dragon', ic: '🍙' }, { n: isEn ? 'Tempura Bowl' : 'Donburi Or', ic: '🍤' }]
    : /pizza|ital/i.test(p)
    ? [{ n: isEn ? 'Royal Pizza' : 'Pizza Royale', ic: '🍕' }, { n: isEn ? 'Truffle Pasta' : 'Pâtes Truffe', ic: '🍝' }, { n: isEn ? 'Golden Calzone' : 'Calzone Or', ic: '🥟' }, { n: isEn ? 'Chef Bruschetta' : 'Bruschetta', ic: '🥖' }]
    : /gateau|gâteau|patiss|pâtiss|sucre|bonbon|donut|cookie|cake|dessert/i.test(p)
    ? [{ n: isEn ? 'Berry Cupcake' : 'Cupcake Fraise', ic: '🧁' }, { n: isEn ? 'Choco Cake' : 'Gâteau Choco', ic: '🍰' }, { n: isEn ? 'Glazed Donut' : 'Donut Doré', ic: '🍩' }, { n: isEn ? 'Macaron Trio' : 'Trio Macarons', ic: '🍪' }]
    : /taco|mexic|burrito/i.test(p)
    ? [{ n: isEn ? 'Spicy Taco' : 'Taco Épicé', ic: '🌮' }, { n: isEn ? 'Gold Burrito' : 'Burrito Or', ic: '🌯' }, { n: isEn ? 'Nacho Fiesta' : 'Nachos Chef', ic: '🧀' }, { n: isEn ? 'Chili Bowl' : 'Bol Piment', ic: '🌶️' }]
    : /dragon|feu|flamme/i.test(p)
    ? [{ n: isEn ? 'Dragon Grill' : 'Grill Dragon', ic: '🍖' }, { n: isEn ? 'Phoenix Flame' : 'Flambé Dragon', ic: '🔥' }, { n: isEn ? 'Volcano Curry' : 'Curry Volcan', ic: '🍛' }, { n: isEn ? 'Ember Brochette' : 'Brochette Braise', ic: '🍢' }]
    : [{ n: isEn ? 'Star Burger' : 'Burger Étoilé', ic: '🍔' }, { n: isEn ? 'Flame Steak' : 'Steak Flambé', ic: '🥩' }, { n: isEn ? 'Golden Pie' : 'Tarte Dorée', ic: '🥧' }, { n: `${th.heroName} Special`, ic: th.bonusIcon }];
  const menu = baseMenus.slice(sv.layoutVariant % 2, (sv.layoutVariant % 2) + 3);
  if (menu.length < 3) menu.push(baseMenus[0]);
  const zoneStart = Math.round(36 + sv.rng() * 18); // 36..54
  const zoneWidth = Math.round(24 + sv.rng() * 8);  // 24..32
  const zoneEnd = zoneStart + zoneWidth;
  const heatSpeed = (2.15 + sv.rng() * 1.15).toFixed(2);
  const orderTime = Math.round(430 + sv.rng() * 110);

  return wrapBespokeShell(
    th.title,
    th.lang,
    `<div class="hud"><span class="pill">${sv.badgePrefix}👨‍🍳 ${escHtml(th.title.slice(0, 18))}</span><span class="pill" id="sc">${ui.score}: 0 · ❤️ 3</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div style="position:absolute;bottom:6px;left:6px;right:6px;display:flex;justify-content:space-between;gap:5px;z-index:10">
  <button class="btn" onclick="doStep('prep')">${ui.prepBtn}</button>
  <button class="btn" style="background:linear-gradient(90deg,#f59e0b,#ef4444)" onclick="doStep('grill')">${ui.cookGreenBtn}</button>
  <button class="btn" style="background:linear-gradient(90deg,#10b981,#059669)" onclick="doStep('serve')">${ui.serveBtn}</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
const MENU=${JSON.stringify(menu)};
const ZS=${zoneStart},ZE=${zoneEnd},ZW=${zoneWidth},OTM=${orderTime};
let order=null,step=0,heat=10,hDir=${heatSpeed},score=0,lives=3,combo=0,over=false,pop='',popT=0,sparks=[];
function burst(px,py,col){for(let i=0;i<14;i++){const a=Math.random()*6.28;sparks.push({x:px,y:py,vx:Math.cos(a)*3,vy:Math.sin(a)*3,l:18,c:col});}}
function newOrder(){const m=MENU[Math.floor(Math.random()*MENU.length)];order={n:m.n,ic:m.ic,tm:OTM,max:OTM};step=0;heat=15;}
function start(){score=0;lives=3;combo=0;over=false;pop='';newOrder();reportScore(0);}
function doStep(act){
  if(over){start();return;}
  if(act==='prep'&&step===0){step=1;playSfx('hit');pop='${ui.preppedPop}';popT=22;burst(85,180,'${sv.accent}');}
  else if(act==='grill'&&step===1){
    if(heat>=ZS&&heat<=ZE){step=2;playSfx('coin');pop='${ui.cookedPop}';popT=25;burst(160,180,'#facc15');}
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
  const g=x.createLinearGradient(0,0,0,320);g.addColorStop(0,'${sv.bgTop}');g.addColorStop(1,'${sv.bgBottom}');x.fillStyle=g;x.fillRect(0,0,320,320);
  x.fillStyle='rgba(15,23,42,0.85)';x.fillRect(16,42,288,82);x.strokeStyle='${sv.accent}';x.lineWidth=1.5;x.strokeRect(16,42,288,82);
  if(order){
    x.font='34px sans-serif';x.textAlign='center';x.fillText(order.ic,60,92);
    x.fillStyle='#fff';x.font='bold 14px sans-serif';x.textAlign='left';x.fillText(order.n,98,74);
    x.fillStyle='#94a3b8';x.font='11px sans-serif';x.fillText(step===0?'${ui.step1Prep}':step===1?'${ui.step2Cook}':'${ui.step3Serve}',98,94);
    x.fillStyle='#334155';x.fillRect(98,104,190,8);
    x.fillStyle=order.tm>140?'#10b981':'#ef4444';x.fillRect(98,104,(order.tm/order.max)*190,8);
  }
  [['🔪',80,0],['🔥',160,1],['🔔',240,2]].forEach(([ic,sx,idx])=>{
    x.fillStyle=step===idx?'${sv.accent}44':'#0f172a';
    x.strokeStyle=step===idx?'#facc15':'rgba(255,255,255,0.15)';
    x.beginPath();x.roundRect(sx-32,145,64,64,12);x.fill();x.stroke();
    x.font='26px sans-serif';x.textAlign='center';x.fillText(ic,sx,184);
  });
  x.fillStyle='#0f172a';x.fillRect(30,228,260,18);
  x.fillStyle='#10b981';x.fillRect(30+260*(ZS/100),228,260*(ZW/100),18);
  x.fillStyle='#fff';x.fillRect(30+(heat/100)*254,225,6,24);
  sparks.forEach(s=>{s.x+=s.vx;s.y+=s.vy;s.l--;x.fillStyle=s.c;x.fillRect(s.x,s.y,3,3);});sparks=sparks.filter(s=>s.l>0);
  if(popT>0){popT--;x.fillStyle='#facc15';x.font='bold 14px sans-serif';x.textAlign='center';x.fillText(pop,160,136);}
  document.getElementById('sc').textContent='${ui.score}: '+score+' · ❤️ '+lives;
  if(over){x.fillStyle='rgba(2,6,23,0.9)';x.fillRect(0,0,320,320);x.fillStyle='#facc15';x.font='bold 17px sans-serif';x.textAlign='center';x.fillText('${ui.serviceDone}',160,142);x.fillStyle='#fff';x.font='13px sans-serif';x.fillText('${ui.score}: '+score+' · ${ui.replay}',160,172);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
  );
}

// ============================================================================
// 6. MULTI-LEVEL 2D PLATFORMER QUEST (Double Jump, Stomp Enemies, Coins & Flag)
// ============================================================================
export function buildPlatformerQuestGame(th: GamePromptTheme): string {
  const ui = th.uiStrings;
  const sv = deriveSeededVariant(th);
  const platSpdMul = sv.speedMul;
  const gapBias = Math.round(sv.rng() * 14);
  return wrapBespokeShell(
    th.title,
    th.lang,
    `<div class="hud"><span class="pill">${sv.badgePrefix}${th.heroIcon} ${escHtml(th.title.slice(0, 18))}</span><span class="pill" id="sc">${ui.level} 1 · ${ui.score}: 0</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div style="position:absolute;bottom:6px;left:6px;right:6px;display:flex;justify-content:space-between;gap:6px;z-index:10">
  <button class="btn" onpointerdown="mv=-1" onpointerup="mv=0" onpointerleave="mv=0">◀</button>
  <button class="btn" style="flex:1;background:linear-gradient(90deg,#10b981,#06b6d4)" onclick="jump()">${ui.jump2Btn}</button>
  <button class="btn" onpointerdown="mv=1" onpointerup="mv=0" onpointerleave="mv=0">▶</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
let px=50,py=200,vy=0,jumps=0,mv=0,cam=0,lvl=1,score=0,over=false,plats=[],coins=[],mobs=[],sparks=[];
function buildLvl(l){
  px=45;py=210;vy=0;cam=0;plats=[{x:0,y:255,w:260}];coins=[];mobs=[];
  let lx=260;
  for(let i=0;i<8+l*2;i++){
    const gap=${36 + gapBias}+Math.random()*32,w=82+Math.random()*75,py2=180+(Math.random()-0.4)*68;
    plats.push({x:lx+gap,y:Math.min(255,Math.max(132,py2)),w});
    coins.push({x:lx+gap+w/2,y:Math.min(255,Math.max(132,py2))-26,c:false});
    if(i%2===1)mobs.push({x:lx+gap+20,y:Math.min(255,Math.max(132,py2))-14,min:lx+gap+8,max:lx+gap+w-14,vx:(1.2+l*0.25)*${platSpdMul},dead:false});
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
  const g=x.createLinearGradient(0,0,0,320);g.addColorStop(0,'${sv.bgTop}');g.addColorStop(1,'${sv.bgBottom}');x.fillStyle=g;x.fillRect(0,0,320,320);
  x.save();x.translate(-cam,0);
  plats.forEach(pl=>{
    x.fillStyle=pl.goal?'#10b981':'#334155';x.fillRect(pl.x,pl.y,pl.w,16);
    x.fillStyle=pl.goal?'#34d399':'${sv.accent}';x.fillRect(pl.x,pl.y,pl.w,4);
    if(pl.goal){x.font='26px sans-serif';x.fillText('🏁',pl.x+50,pl.y-8);}
  });
  coins.forEach(c=>{if(!c.c){x.font='16px sans-serif';x.textAlign='center';x.fillText('${th.bonusIcon}',c.x,c.y);}});
  mobs.forEach(m=>{if(!m.dead){x.font='18px sans-serif';x.textAlign='center';x.fillText('${th.enemyIcon}',m.x,m.y);}});
  x.font='22px sans-serif';x.textAlign='center';x.fillText('${th.heroIcon}',px,py+4);
  x.restore();
  document.getElementById('sc').textContent='${ui.level} '+lvl+' · ${ui.score}: '+score;
  if(over){x.fillStyle='rgba(2,6,23,0.88)';x.fillRect(0,0,320,320);x.fillStyle='#f43f5e';x.font='bold 18px sans-serif';x.textAlign='center';x.fillText('${ui.gameOver}',160,140);x.fillStyle='#fff';x.font='13px sans-serif';x.fillText('${ui.score}: '+score+' · ${ui.replay}',160,170);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
  );
}

// ============================================================================
// 7. BULLET-HELL GALAXY SHOOTER (Spread/Laser Upgrades, Boss Waves)
// ============================================================================
export function buildSpaceArcadeGame(th: GamePromptTheme): string {
  const ui = th.uiStrings;
  const sv = deriveSeededVariant(th);
  const fireTick = Math.max(8, Math.round(12 - sv.layoutVariant));
  const mobWaveMode = sv.layoutVariant % 3; // 0: diagonal drift, 1: sine weave, 2: fast swoop
  const initPwr = sv.layoutVariant === 3 ? 2 : 1;
  return wrapBespokeShell(
    th.title,
    th.lang,
    `<div class="hud"><span class="pill">${sv.badgePrefix}${th.heroIcon} ${escHtml(th.title.slice(0, 18))}</span><span class="pill" id="sc">${ui.wave} 1 · ❤️ 3 · ${ui.score}: 0</span></div>
<canvas id="c" width="320" height="320"></canvas>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
const WAVE_MODE=${mobWaveMode},INIT_PWR=${initPwr},SP_MUL=${sv.speedMul};
let px=160,tx=160,pwr=INIT_PWR,score=0,lives=3,wave=1,over=false,f=0;
let shots=[],mobs=[],ebul=[],ups=[],sparks=[],boss=null;
function burst(cx,cy,col){for(let i=0;i<12;i++){const a=Math.random()*6.28;sparks.push({x:cx,y:cy,vx:Math.cos(a)*3.2,vy:Math.sin(a)*3.2,l:15,c:col});}}
function start(){px=160;tx=160;pwr=INIT_PWR;score=0;lives=3;wave=1;over=false;shots=[];mobs=[];ebul=[];ups=[];sparks=[];boss=null;reportScore(0);}
cv.onpointerdown=(e)=>{if(over){start();return;}const r=cv.getBoundingClientRect();tx=(e.clientX-r.left)*(320/r.width);};
cv.onpointermove=(e)=>{if(e.buttons||e.pointerType==='mouse'){const r=cv.getBoundingClientRect();tx=(e.clientX-r.left)*(320/r.width);}};
const keys={};window.addEventListener('keydown',e=>keys[e.key]=true);window.addEventListener('keyup',e=>keys[e.key]=false);
function loop(){
  f++;
  if(!over){
    if(keys['ArrowLeft']||keys['a'])tx=Math.max(20,px-26);
    if(keys['ArrowRight']||keys['d'])tx=Math.min(300,px+26);
    px+=(tx-px)*0.2;
    if(f%${fireTick}===0){
      if(pwr===1)shots.push({x:px,y:255,vx:0,vy:-7.5});
      else if(pwr===2){shots.push({x:px-9,y:255,vx:WAVE_MODE===2?-0.5:0,vy:-8},{x:px+9,y:255,vx:WAVE_MODE===2?0.5:0,vy:-8});}
      else{shots.push({x:px,y:252,vx:0,vy:-8.2},{x:px-10,y:256,vx:-1.5,vy:-7.5},{x:px+10,y:256,vx:1.5,vy:-7.5});}
    }
    if(!boss&&f%(Math.max(17,36-wave*3))===0){
      mobs.push({x:26+Math.random()*268,y:-16,vx:(Math.random()-0.5)*2.1*SP_MUL,vy:(1.35+wave*0.18)*SP_MUL,hp:1+Math.floor(wave/2),ph:Math.random()*6.28});
    }
    if(!boss&&score>=wave*500){
      boss={x:160,y:62,vx:1.85*SP_MUL,hp:18+wave*8,max:18+wave*8};
    }
    if(boss){
      boss.x+=boss.vx;if(boss.x<42||boss.x>278)boss.vx*=-1;
      if(f%30===0){ebul.push({x:boss.x,y:boss.y+18,vx:-1.25,vy:3.2},{x:boss.x,y:boss.y+18,vx:0,vy:3.6},{x:boss.x,y:boss.y+18,vx:1.25,vy:3.2});}
    }
    shots.forEach(s=>{
      s.x+=s.vx;s.y+=s.vy;
      if(boss&&Math.hypot(s.x-boss.x,s.y-boss.y)<26){
        boss.hp--;s.hit=true;burst(s.x,s.y,'${sv.secondaryAccent}');
        if(boss.hp<=0){score+=500;wave++;boss=null;ups.push({x:160,y:70});playSfx('win');reportScore(score);}
      }
      mobs.forEach(m=>{
        if(!s.hit&&Math.hypot(s.x-m.x,s.y-m.y)<17){
          m.hp--;s.hit=true;
          if(m.hp<=0){m.dead=true;score+=60;playSfx('coin');burst(m.x,m.y,'${sv.accent}');if(Math.random()<0.16)ups.push({x:m.x,y:m.y});reportScore(score);}
        }
      });
    });
    shots=shots.filter(s=>!s.hit&&s.y>-10);mobs=mobs.filter(m=>{
      m.x+=m.vx+(WAVE_MODE===1?Math.sin(f*0.09+m.ph)*1.8:0);m.y+=m.vy;if(m.x<16||m.x>304)m.vx*=-1;
      if(!m.dead&&Math.hypot(m.x-px,m.y-270)<20){m.dead=true;lives--;playSfx('over');burst(px,270,'#f43f5e');if(lives<=0){over=true;reportOver(score);}}
      return !m.dead&&m.y<330;
    });
    ebul.forEach(b=>{b.x+=b.vx;b.y+=b.vy;if(Math.hypot(b.x-px,b.y-270)<13){b.hit=true;lives--;playSfx('over');if(lives<=0){over=true;reportOver(score);}}});
    ebul=ebul.filter(b=>!b.hit&&b.y<330);
    ups.forEach(u=>{u.y+=2;if(Math.hypot(u.x-px,u.y-270)<22){u.got=true;pwr=Math.min(3,pwr+1);score+=100;playSfx('win');reportScore(score);}});
    ups=ups.filter(u=>!u.got&&u.y<330);
  }
  const g=x.createLinearGradient(0,0,0,320);g.addColorStop(0,'${sv.bgTop}');g.addColorStop(1,'${sv.bgBottom}');x.fillStyle=g;x.fillRect(0,0,320,320);
  for(let i=0;i<32;i++){x.fillStyle=i%3?'rgba(255,255,255,0.4)':'${sv.secondaryAccent}';x.fillRect((i*53+${sv.seed % 47})%320,((f*2+i*41)%320),2,2);}
  shots.forEach(s=>{x.fillStyle='${sv.secondaryAccent}';x.fillRect(s.x-2,s.y-6,4,12);});
  ups.forEach(u=>{x.font='18px sans-serif';x.textAlign='center';x.fillText('${th.bonusIcon}',u.x,u.y);});
  mobs.forEach(m=>{x.font='20px sans-serif';x.textAlign='center';x.fillText('${th.enemyIcon}',m.x,m.y);});
  ebul.forEach(b=>{x.fillStyle='#f43f5e';x.beginPath();x.arc(b.x,b.y,4,0,6.28);x.fill();});
  if(boss){
    x.fillStyle='${sv.accent}33';x.beginPath();x.arc(boss.x,boss.y,26,0,6.28);x.fill();
    x.font='34px sans-serif';x.textAlign='center';x.fillText('${th.enemyIcon}',boss.x,boss.y+6);
    x.fillStyle='#334155';x.fillRect(boss.x-30,boss.y-28,60,6);x.fillStyle='#f43f5e';x.fillRect(boss.x-30,boss.y-28,(boss.hp/boss.max)*60,6);
  }
  x.fillStyle='${sv.accent}';x.beginPath();x.moveTo(px,252);x.lineTo(px-15,282);x.lineTo(px,275);x.lineTo(px+15,282);x.closePath();x.fill();
  sparks.forEach(s=>{s.x+=s.vx;s.y+=s.vy;s.l--;x.fillStyle=s.c;x.fillRect(s.x,s.y,3,3);});sparks=sparks.filter(s=>s.l>0);
  document.getElementById('sc').textContent='${ui.wave} '+wave+' · ❤️ '+lives+' · '+score;
  if(over){x.fillStyle='rgba(2,6,23,0.9)';x.fillRect(0,0,320,320);x.fillStyle='#f43f5e';x.font='bold 18px sans-serif';x.textAlign='center';x.fillText('${ui.gameOver}',160,140);x.fillStyle='#fff';x.font='13px sans-serif';x.fillText('${ui.score}: '+score+' · ${ui.replay}',160,170);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
  );
}

// ============================================================================
// 8. KINETIC BLADE SLASHER (Swipe Katana Trail, Fruit/Pumpkin/Monster Slicing)
// ============================================================================
export function buildBladeSlasherGame(th: GamePromptTheme): string {
  const ui = th.uiStrings;
  const sv = deriveSeededVariant(th);
  const launchMode = sv.layoutVariant % 3; // 0: fountain, 1: cross volley, 2: twin cascade
  const spawnCadence = Math.max(24, Math.round(32 - sv.layoutVariant * 2));
  const grav = (0.19 + sv.rng() * 0.05).toFixed(3);
  return wrapBespokeShell(
    th.title,
    th.lang,
    `<div class="hud"><span class="pill">${sv.badgePrefix}${th.weaponIcon} ${escHtml(th.title.slice(0, 18))}</span><span class="pill" id="sc">${ui.score}: 0 · ❤️ 3</span></div>
<canvas id="c" width="320" height="320"></canvas>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
const LMODE=${launchMode},GRAV=${grav};
let objs=[],trail=[],sparks=[],score=0,lives=3,combo=0,over=false,f=0,down=false;
function burst(cx,cy,col){for(let i=0;i<14;i++){const a=Math.random()*6.28;sparks.push({x:cx,y:cy,vx:Math.cos(a)*4,vy:Math.sin(a)*4,l:18,c:col});}}
function start(){objs=[];trail=[];sparks=[];score=0;lives=3;combo=0;over=false;reportScore(0);}
function sliceAt(px,py){
  trail.push({x:px,y:py,l:10});
  for(let i=objs.length-1;i>=0;i--){
    const o=objs[i];
    if(Math.hypot(o.x-px,o.y-py)<26){
      if(o.bomb){lives--;combo=0;playSfx('over');burst(o.x,o.y,'#ef4444');objs.splice(i,1);if(lives<=0){over=true;reportOver(score);}}
      else{combo++;score+=60+combo*15;playSfx('coin');burst(o.x,o.y,'${sv.accent}');reportScore(score);objs.splice(i,1);}
    }
  }
}
cv.onpointerdown=(e)=>{if(over){start();return;}down=true;const r=cv.getBoundingClientRect();sliceAt((e.clientX-r.left)*(320/r.width),(e.clientY-r.top)*(320/r.height));};
cv.onpointermove=(e)=>{if(!down&&e.pointerType!=='mouse')return;const r=cv.getBoundingClientRect();sliceAt((e.clientX-r.left)*(320/r.width),(e.clientY-r.top)*(320/r.height));};
cv.onpointerup=()=>down=false;
function spawnTarget(sideBias){
  const isBomb=Math.random()<0.18;
  const sx=LMODE===1?(sideBias<0?20:300):(45+Math.random()*230);
  const sy=LMODE===1?(180+Math.random()*80):325;
  const vx=LMODE===1?(sideBias<0?2.6+Math.random()*1.4:-(2.6+Math.random()*1.4)):(Math.random()-0.5)*2.6;
  const vy=LMODE===1?(-5.2-Math.random()*1.8):(-8.2-Math.random()*2.1);
  objs.push({x:sx,y:sy,vx,vy,bomb:isBomb,ic:isBomb?'💣':(Math.random()<0.28?'${th.bonusIcon}':'${th.enemyIcon}')});
}
function loop(){
  f++;
  if(!over){
    if(f%${spawnCadence}===0){
      spawnTarget(Math.random()<0.5?-1:1);
      if(LMODE===2&&Math.random()<0.45)spawnTarget(1);
    }
    objs.forEach(o=>{o.x+=o.vx;o.y+=o.vy;o.vy+=GRAV;});
    objs=objs.filter(o=>o.y<345&&o.x>-30&&o.x<350);
  }
  const g=x.createLinearGradient(0,0,0,320);g.addColorStop(0,'${sv.bgTop}');g.addColorStop(1,'${sv.bgBottom}');x.fillStyle=g;x.fillRect(0,0,320,320);
  x.font='28px sans-serif';x.textAlign='center';x.textBaseline='middle';
  objs.forEach(o=>x.fillText(o.ic,o.x,o.y));
  if(trail.length>1){
    x.strokeStyle='${sv.secondaryAccent}';x.lineWidth=4.5;x.lineCap='round';x.beginPath();
    trail.forEach((p,i)=>i?x.lineTo(p.x,p.y):x.moveTo(p.x,p.y));x.stroke();
  }
  trail.forEach(t=>t.l--);trail=trail.filter(t=>t.l>0);
  sparks.forEach(s=>{s.x+=s.vx;s.y+=s.vy;s.l--;x.fillStyle=s.c;x.fillRect(s.x,s.y,4,4);});sparks=sparks.filter(s=>s.l>0);
  document.getElementById('sc').textContent='${ui.score}: '+score+' · ❤️ '+lives;
  if(over){x.fillStyle='rgba(2,6,23,0.9)';x.fillRect(0,0,320,320);x.fillStyle='#f43f5e';x.font='bold 18px sans-serif';x.textAlign='center';x.fillText('💣 ${ui.gameOver}',160,140);x.fillStyle='#fff';x.font='13px sans-serif';x.fillText('${ui.score}: '+score+' · ${ui.replay}',160,170);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
  );
}

// ============================================================================
// 9. MATCH-3 GEM CASCADE PUZZLE (7x7 Grid, Theme-Matched Icons & Seeded Boosters)
// ============================================================================
export function buildMatch3GemsGame(th: GamePromptTheme): string {
  const ui = th.uiStrings;
  const sv = deriveSeededVariant(th);
  const p = th.prompt.toLowerCase();
  const basePool = /\b(dragon|dragons|wyvern)\b/i.test(p)
    ? ['🐉', '🔥', '☄️', '🌋', '💎', '🛡️', '👑']
    : /\b(feu|flamme|volcan|volcanique|lave|pyro)\b/i.test(p)
    ? [th.heroIcon, '🔥', '🌋', '☄️', '💎', '⚡', '✨']
    : /espace|galax|etoile|étoile|alien|space/i.test(p)
    ? ['🛸', '🚀', '🪐', '⭐', '👾', '🔮', '☄️']
    : /mer|oc[eé]an|poisson|plage|aqua/i.test(p)
    ? ['🐠', '🐚', '🌊', '⚓', '🐙', '💎', '🫧']
    : /chat|chien|animal|lapin|renard/i.test(p)
    ? [th.heroIcon, th.bonusIcon, '🐾', '🌟', '💎', '🌿', '🔔']
    : /bonbon|candy|chocolat|sucre|gateau|gâteau/i.test(p)
    ? ['🧁', '🍓', '🍩', '🍭', '🍪', '✨', '🍫']
    : /foot|basket|sport/i.test(p)
    ? ['⚽', '🏀', '🏆', '🥇', '⚡', '🎯', '🔥']
    : Array.from(new Set([th.heroIcon, th.bonusIcon, th.weaponIcon, '💎', '🔥', '⚡', '🔮', '⭐']));
  const rotatedPool = basePool.slice(sv.layoutVariant % 2, (sv.layoutVariant % 2) + 6);
  while (rotatedPool.length < 6) rotatedPool.push(['💎', '🔥', '⚡', '🌿', '🔮', '⭐'][rotatedPool.length]);
  const moveBudget = 22 + (sv.seed % 7);
  const bonusRow = 2 + (sv.layoutVariant % 3);
  const bonusCol = 2 + ((sv.seed >> 2) % 3);
  return wrapBespokeShell(
    th.title,
    th.lang,
    `<div class="hud"><span class="pill">${sv.badgePrefix}${rotatedPool[0]} ${escHtml(th.title.slice(0, 18))}</span><span class="pill" id="sc">${ui.score}: 0 · ${moveBudget} ${ui.movesUnit}</span></div>
<div id="grid" style="display:grid;grid-template-columns:repeat(7,1fr);grid-template-rows:repeat(7,1fr);gap:4px;width:256px;height:256px;margin:38px auto auto;padding:6px;background:${sv.bgBottom};border-radius:14px;border:1px solid ${sv.accent}77;"></div>
<script>
const GEMS=${JSON.stringify(rotatedPool)};
const MOVES_INIT=${moveBudget},BR=${bonusRow},BC=${bonusCol};
let g=[],sel=null,score=0,moves=MOVES_INIT,over=false;
function start(){
  g=Array.from({length:7},()=>Array.from({length:7},()=>GEMS[Math.floor(Math.random()*6)]));
  sel=null;score=0;moves=MOVES_INIT;over=false;clearMatches(true);reportScore(0);draw();
}
function clearMatches(silent){
  let kill=Array.from({length:7},()=>Array(7).fill(false)),found=0,mult=1;
  for(let r=0;r<7;r++)for(let c=0;c<7;c++){
    if(c<5&&g[r][c]&&g[r][c]===g[r][c+1]&&g[r][c]===g[r][c+2]){kill[r][c]=kill[r][c+1]=kill[r][c+2]=true;}
    if(r<5&&g[r][c]&&g[r][c]===g[r+1][c]&&g[r][c]===g[r+2][c]){kill[r][c]=kill[r+1][c]=kill[r+2][c]=true;}
  }
  for(let r=0;r<7;r++)for(let c=0;c<7;c++)if(kill[r][c]){if(r===BR&&c===BC)mult=2;g[r][c]=null;found++;}
  if(found>0){
    if(!silent){score+=found*35*mult;playSfx(mult>1?'win':'coin');reportScore(score);}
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
  document.getElementById('sc').textContent='${ui.score}: '+score+' · '+moves+' ${ui.movesUnit}';
  const el=document.getElementById('grid');el.innerHTML='';
  if(over){el.innerHTML='<div class="overlay"><div style="font-size:28px">${rotatedPool[0]}</div><div style="font-weight:800;font-size:15px">${ui.score}: '+score+'</div><button class="btn" onclick="start()">${ui.replay}</button></div>';return;}
  for(let r=0;r<7;r++)for(let c=0;c<7;c++){
    const b=document.createElement('button');
    const isS=sel&&sel[0]===r&&sel[1]===c;
    const isB=r===BR&&c===BC;
    b.style.cssText='border:none;border-radius:8px;font-size:19px;cursor:pointer;display:flex;align-items:center;justify-content:center;background:'+(isS?'${sv.accent}55':isB?'${sv.secondaryAccent}33':'#1e293b')+';outline:'+(isS?'2px solid ${sv.accent}':isB?'1px dashed ${sv.secondaryAccent}':'none');
    b.textContent=g[r][c];b.onclick=()=>clickGem(r,c);el.appendChild(b);
  }
}
start();
</script>`
  );
}

// ============================================================================
// 10. SNAKE DELUXE (Turbo Boost, Golden Fruits, Portal Edges, Glow Trail)
// ============================================================================
export function buildSnakeDeluxeGame(th: GamePromptTheme): string {
  const ui = th.uiStrings;
  const sv = deriveSeededVariant(th);
  const tickRate = Math.max(6, Math.round(8 / sv.speedMul));
  const wallsCount = sv.layoutVariant === 0 ? 0 : sv.layoutVariant + 1;
  return wrapBespokeShell(
    th.title,
    th.lang,
    `<div class="hud"><span class="pill">${sv.badgePrefix}🐍 ${escHtml(th.title.slice(0, 18))}</span><span class="pill" id="sc">${ui.score}: 0</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div style="position:absolute;bottom:6px;left:0;right:0;display:flex;justify-content:center;gap:6px;z-index:10">
  <button class="btn" onclick="setD(-1,0)">◀</button><button class="btn" onclick="setD(0,-1)">▲</button><button class="btn" onclick="setD(0,1)">▼</button><button class="btn" onclick="setD(1,0)">▶</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d'),N=16,S=16,OX=32,OY=28;
let sn=[],dir={x:1,y:0},nxt={x:1,y:0},food={x:10,y:8,gold:false},walls=[],score=0,over=false,f=0;
function spawn(){
  for(let k=0;k<30;k++){
    const fx=Math.floor(Math.random()*N),fy=Math.floor(Math.random()*N);
    if(!walls.some(w=>w.x===fx&&w.y===fy)&&!sn.some(s=>s.x===fx&&s.y===fy)){food={x:fx,y:fy,gold:Math.random()<0.25};return;}
  }
  food={x:10,y:8,gold:false};
}
function start(){
  sn=[{x:7,y:8},{x:6,y:8},{x:5,y:8}];dir={x:1,y:0};nxt={x:1,y:0};score=0;over=false;walls=[];
  for(let i=0;i<${wallsCount};i++){walls.push({x:(3+i*4)%N,y:(3+i*3)%N===8?4:(3+i*3)%N});}
  spawn();reportScore(0);
}
function setD(dx,dy){if(over){start();return;}if(dir.x+dx!==0||dir.y+dy!==0)nxt={x:dx,y:dy};}
window.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')setD(-1,0);if(e.key==='ArrowRight')setD(1,0);if(e.key==='ArrowUp')setD(0,-1);if(e.key==='ArrowDown')setD(0,1);});
cv.onpointerdown=(e)=>{if(over){start();return;}const r=cv.getBoundingClientRect();const px=(e.clientX-r.left)*(320/r.width),py=(e.clientY-r.top)*(320/r.height);const hx=OX+sn[0].x*S,hy=OY+sn[0].y*S;if(Math.abs(px-hx)>Math.abs(py-hy))setD(px>hx?1:-1,0);else setD(0,py>hy?1:-1);};
function loop(){
  f++;
  if(!over&&f%${tickRate}===0){
    dir=nxt;const hd={x:(sn[0].x+dir.x+N)%N,y:(sn[0].y+dir.y+N)%N};
    if(sn.some(s=>s.x===hd.x&&s.y===hd.y)||walls.some(w=>w.x===hd.x&&w.y===hd.y)){over=true;playSfx('over');reportOver(score);}
    else{
      sn.unshift(hd);
      if(hd.x===food.x&&hd.y===food.y){score+=(food.gold?150:50);playSfx(food.gold?'win':'coin');reportScore(score);spawn();}
      else sn.pop();
    }
  }
  x.fillStyle='${sv.bgBottom}';x.fillRect(0,0,320,320);
  x.strokeStyle='${sv.accent}55';x.strokeRect(OX-2,OY-2,N*S+4,N*S+4);
  for(let r=0;r<N;r++)for(let c=0;c<N;c++){if((r+c)%2===0){x.fillStyle='rgba(255,255,255,0.025)';x.fillRect(OX+c*S,OY+r*S,S,S);}}
  walls.forEach(w=>{x.fillStyle='#ef4444';x.fillRect(OX+w.x*S+2,OY+w.y*S+2,S-4,S-4);});
  x.font='14px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(food.gold?'🌟':'${th.bonusIcon}',OX+food.x*S+8,OY+food.y*S+8);
  sn.forEach((s,i)=>{x.fillStyle=i===0?'#4ade80':'${sv.accent}';x.beginPath();x.roundRect(OX+s.x*S+1,OY+s.y*S+1,S-2,S-2,4);x.fill();});
  document.getElementById('sc').textContent='${ui.score}: '+score;
  if(over){x.fillStyle='rgba(2,6,23,0.88)';x.fillRect(0,0,320,320);x.fillStyle='#f43f5e';x.font='bold 18px sans-serif';x.textAlign='center';x.fillText('${ui.gameOver}',160,140);x.fillStyle='#fff';x.font='13px sans-serif';x.fillText('${ui.score}: '+score+' · ${ui.replay}',160,170);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
  );
}

// ============================================================================
// 11. ACTION RPG ROGUELIKE ARENA (Universal Bespoke Engine w/ Level-Up Skill Cards & Boss Waves!)
// ============================================================================
export function buildRpgRoguelikeGame(th: GamePromptTheme): string {
  const ui = th.uiStrings;
  const sv = deriveSeededVariant(th);
  const startMulti = sv.layoutVariant === 2 ? 2 : 1;
  const startOrbits = sv.layoutVariant === 3 ? 2 : 0;
  const arenaPattern = sv.layoutVariant % 4; // 0: twin side pillars, 1: 4 corner runes, 2: diamond monoliths, 3: sweeping corridors
  const enemyBehavior = (sv.seed >> 2) % 3; // 0: direct swarm, 1: zig-flanker, 2: burst charger
  const pillars =
    arenaPattern === 0
      ? [{ x: 96, y: 158, r: 16 }, { x: 224, y: 158, r: 16 }]
      : arenaPattern === 1
      ? [{ x: 82, y: 102, r: 14 }, { x: 238, y: 102, r: 14 }, { x: 82, y: 224, r: 14 }, { x: 238, y: 224, r: 14 }]
      : arenaPattern === 2
      ? [{ x: 160, y: 96, r: 15 }, { x: 98, y: 180, r: 14 }, { x: 222, y: 180, r: 14 }]
      : [{ x: 112, y: 122, r: 15 }, { x: 208, y: 212, r: 15 }];
  const fireRate = Math.max(22, Math.round(30 - sv.layoutVariant * 2));
  return wrapBespokeShell(
    th.title,
    th.lang,
    `<div class="hud"><span class="pill">${sv.badgePrefix}${th.heroIcon} ${escHtml(th.title.slice(0, 18))}</span><span class="pill" id="sc">${ui.wave} 1 · ❤️ 5 · 0</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div id="lvlModal" style="display:none;position:absolute;inset:0;background:rgba(2,6,23,0.92);z-index:25;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:16px">
  <div style="font-size:13px;font-weight:800;color:#facc15">✨ ${ui.upgradeTitle}</div>
  <button class="btn" style="width:220px" onclick="pickSkill('triple')">${ui.skillTriple}</button>
  <button class="btn" style="width:220px" onclick="pickSkill('orbit')">${ui.skillOrbit}</button>
  <button class="btn" style="width:220px" onclick="pickSkill('heal')">${ui.skillHeal}</button>
</div>
<div style="position:absolute;bottom:6px;left:8px;right:8px;display:flex;justify-content:center;gap:8px;z-index:10">
  <button class="btn" onclick="doDash()">${ui.dashBtn}</button>
  <button class="btn" style="background:linear-gradient(90deg,${sv.accent},${sv.secondaryAccent})" onclick="castNova()">${ui.novaBtn}</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
const PILLARS=${JSON.stringify(pillars)},E_MODE=${enemyBehavior};
let px=160,py=170,tx=160,ty=170,score=0,lives=5,xp=0,xpNext=5,wave=1,over=false,paused=false,f=0,dashCd=0;
let multi=${startMulti},orbits=${startOrbits},spdBonus=0;
let mobs=[],gems=[],shots=[],sparks=[],boss=null;
function burst(cx,cy,col){for(let i=0;i<10;i++){const a=Math.random()*6.28;sparks.push({x:cx,y:cy,vx:Math.cos(a)*3,vy:Math.sin(a)*3,l:14,c:col});}}
function spawnMob(){const a=Math.random()*6.28;mobs.push({x:160+Math.cos(a)*175,y:160+Math.sin(a)*175,hp:1+Math.floor(wave/2),sp:(0.8+Math.min(1.3,wave*0.14))*${sv.speedMul},ph:Math.random()*6.28});}
function start(){px=160;py=170;tx=160;ty=170;score=0;lives=5;xp=0;xpNext=5;wave=1;multi=${startMulti};orbits=${startOrbits};spdBonus=0;over=false;paused=false;mobs=[];gems=[];shots=[];sparks=[];boss=null;document.getElementById('lvlModal').style.display='none';for(let i=0;i<4;i++)spawnMob();reportScore(0);}
function pickSkill(k){if(k==='triple')multi=Math.min(4,multi+1);else if(k==='orbit')orbits+=2;else{lives=Math.min(7,lives+2);spdBonus+=0.04;}paused=false;document.getElementById('lvlModal').style.display='none';playSfx('win');}
function doDash(){if(over){start();return;}if(dashCd<=0){const a=Math.atan2(ty-py,tx-px);px=Math.max(20,Math.min(300,px+Math.cos(a)*48));py=Math.max(38,Math.min(282,py+Math.sin(a)*48));tx=px;ty=py;dashCd=40;burst(px,py,'${sv.secondaryAccent}');playSfx('dash');}}
function castNova(){if(over){start();return;}playSfx('win');for(let i=0;i<10;i++){const a=i*0.628;shots.push({x:px,y:py,vx:Math.cos(a)*5.5,vy:Math.sin(a)*5.5});}}
cv.onpointerdown=(e)=>{if(over){start();return;}const r=cv.getBoundingClientRect();tx=(e.clientX-r.left)*(320/r.width);ty=(e.clientY-r.top)*(320/r.height);const a=Math.atan2(ty-py,tx-px);shots.push({x:px,y:py,vx:Math.cos(a)*6,vy:Math.sin(a)*6});playSfx('hit');};
cv.onpointermove=(e)=>{if(e.buttons){const r=cv.getBoundingClientRect();tx=(e.clientX-r.left)*(320/r.width);ty=(e.clientY-r.top)*(320/r.height);}};
const keys={};window.addEventListener('keydown',e=>{keys[e.key]=true;if(e.key===' ')doDash();});window.addEventListener('keyup',e=>keys[e.key]=false);
function resolvePillars(ent,rad){
  PILLARS.forEach(p=>{const dx=ent.x-p.x,dy=ent.y-p.y,d=Math.hypot(dx,dy)||1;if(d<p.r+rad){ent.x=p.x+(dx/d)*(p.r+rad);ent.y=p.y+(dy/d)*(p.r+rad);}});
}
function loop(){
  f++;
  if(!over&&!paused){
    if(dashCd>0)dashCd--;
    if(keys['ArrowLeft']||keys['a'])tx=Math.max(18,px-24);if(keys['ArrowRight']||keys['d'])tx=Math.min(302,px+24);
    if(keys['ArrowUp']||keys['w'])ty=Math.max(38,py-24);if(keys['ArrowDown']||keys['s'])ty=Math.min(282,py+24);
    px+=(tx-px)*(0.13+spdBonus);py+=(ty-py)*(0.13+spdBonus);
    const pObj={x:px,y:py};resolvePillars(pObj,11);px=pObj.x;py=pObj.y;
    if(f%${fireRate}===0&&mobs.length){
      const near=mobs[0];const a=Math.atan2(near.y-py,near.x-px);
      for(let s=0;s<multi;s++){const oa=a+(s-(multi-1)/2)*0.24;shots.push({x:px,y:py,vx:Math.cos(oa)*5.8,vy:Math.sin(oa)*5.8});}
    }
    if(f%60===0&&mobs.length<8)spawnMob();
    if(!boss&&score>=wave*560){boss={x:160,y:50,hp:12+wave*6,max:12+wave*6,sp:0.65*${sv.speedMul}};}
  }
  const g=x.createRadialGradient(160,160,10,160,160,190);g.addColorStop(0,'${sv.bgTop}');g.addColorStop(1,'${sv.bgBottom}');x.fillStyle=g;x.fillRect(0,0,320,320);
  x.strokeStyle='${sv.accent}22';for(let k=0;k<320;k+=32){x.beginPath();x.moveTo(k,0);x.lineTo(k,320);x.moveTo(0,k);x.lineTo(320,k);x.stroke();}
  PILLARS.forEach(p=>{
    x.fillStyle='${sv.secondaryAccent}22';x.beginPath();x.arc(p.x,p.y,p.r+3,0,6.28);x.fill();
    x.fillStyle='#1e293b';x.beginPath();x.arc(p.x,p.y,p.r,0,6.28);x.fill();
    x.strokeStyle='${sv.accent}';x.lineWidth=2;x.stroke();
  });
  x.textAlign='center';x.textBaseline='middle';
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
      s.x+=s.vx;s.y+=s.vy;x.fillStyle='${sv.accent}';x.beginPath();x.arc(s.x,s.y,4,0,6.28);x.fill();
      if(PILLARS.some(p=>Math.hypot(s.x-p.x,s.y-p.y)<p.r)){s.hit=true;}
      if(boss&&Math.hypot(s.x-boss.x,s.y-boss.y)<22){boss.hp--;s.hit=true;if(boss.hp<=0){score+=450;wave++;boss=null;playSfx('win');reportScore(score);}}
      mobs.forEach(m=>{if(!m.dead&&Math.hypot(m.x-s.x,m.y-s.y)<16){m.hp--;s.hit=true;if(m.hp<=0){m.dead=true;score+=70;gems.push({x:m.x,y:m.y});burst(m.x,m.y,'${sv.accent}');reportScore(score);}}});
    });
    shots=shots.filter(s=>!s.hit&&s.x>0&&s.x<320&&s.y>0&&s.y<320);
    mobs=mobs.filter(m=>{
      if(m.dead)return false;
      const baseAng=Math.atan2(py-m.y,px-m.x);
      const ang=E_MODE===1?baseAng+Math.sin(f*0.07+m.ph)*0.55:baseAng;
      const spd=E_MODE===2&&(f%90<20)?m.sp*1.75:m.sp;
      m.x+=Math.cos(ang)*spd;m.y+=Math.sin(ang)*spd;
      resolvePillars(m,10);
      x.font='20px sans-serif';x.fillText('${th.enemyIcon}',m.x,m.y);
      if(Math.hypot(px-m.x,py-m.y)<18&&dashCd<25){lives--;playSfx('over');burst(px,py,'#f43f5e');if(lives<=0){over=true;reportOver(score);}return false;}
      return true;
    });
    if(boss){
      const a=Math.atan2(py-boss.y,px-boss.x);boss.x+=Math.cos(a)*boss.sp;boss.y+=Math.sin(a)*boss.sp;
      x.fillStyle='${sv.secondaryAccent}44';x.beginPath();x.arc(boss.x,boss.y,22,0,6.28);x.fill();
      x.font='30px sans-serif';x.fillText('${th.enemyIcon}',boss.x,boss.y);
      x.fillStyle='#f43f5e';x.fillRect(boss.x-20,boss.y-24,(boss.hp/boss.max)*40,5);
      if(Math.hypot(px-boss.x,py-boss.y)<24){lives--;boss.y=40;if(lives<=0){over=true;reportOver(score);}}
    }
  }
  sparks.forEach(s=>{s.x+=s.vx;s.y+=s.vy;s.l--;x.fillStyle=s.c;x.fillRect(s.x,s.y,3,3);});sparks=sparks.filter(s=>s.l>0);
  x.fillStyle='${sv.accent}44';x.beginPath();x.arc(px,py,16,0,6.28);x.fill();
  x.font='22px sans-serif';x.fillText('${th.heroIcon}',px,py);
  document.getElementById('sc').textContent='${ui.wave} '+wave+' · ❤️ '+lives+' · '+score;
  if(over){x.fillStyle='rgba(2,6,23,0.9)';x.fillRect(0,0,320,320);x.fillStyle='#f43f5e';x.font='bold 18px sans-serif';x.fillText('${ui.gameOver}',160,140);x.fillStyle='#fff';x.font='13px sans-serif';x.fillText('${ui.score}: '+score+' · ${ui.replay}',160,170);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
  );
}
