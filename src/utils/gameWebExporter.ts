/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { PlayableAppConfig, PlayableGameConfig } from '../types/ai';
import { resolveCustomGameTheme } from './proceduralGameEngine';
import { buildCustomAppHtml } from './customHtmlAppBuilder';
import { resolveSandboxVendorScripts } from './sandboxHtmlHelper';

/**
 * Generates a complete, 100% self-contained standalone HTML5 playable game or interactive web app.
 * Can be opened offline in any browser or uploaded to any website / web server.
 */
export function generateStandaloneGameHTML(
  config: PlayableGameConfig | PlayableAppConfig,
  authorName: string = 'MultiScroll Creator'
): string {
  if (config.customHtml && config.customHtml.trim().length > 100) {
    return resolveSandboxVendorScripts(config.customHtml);
  }
  if ('appType' in config) {
    return resolveSandboxVendorScripts(
      buildCustomAppHtml({
        userPrompt: config.playerPrompt || config.title || 'Application Interactive',
        title: config.title || 'Application Interactive',
        categoryLabel: config.categoryLabel,
        accentColor: config.accentColor,
        lang: 'fr',
      })
    );
  }
  const gameConfig = config as PlayableGameConfig;
  const theme = resolveCustomGameTheme(gameConfig);
  const title = config.title || 'Jeu Interactif HTML5';
  const genre = gameConfig.genre || 'Arcade Interactive';
  const pType = gameConfig.playerType || 'chef';
  const pColor = gameConfig.playerColor || '#06b6d4';
  const actionLabel = gameConfig.actionLabel || `${theme.actionIcon} ${theme.actionName}`;
  const playerIcon = theme.playerIcon;
  const themeDataJSON = JSON.stringify(theme);

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <title>${escapeHtml(title)} - MultiScroll</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; -webkit-user-select: none; }
    body {
      background: #09090b;
      color: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 12px;
      overflow: hidden;
    }
    .game-card {
      width: 100%;
      max-width: 420px;
      background: #18181b;
      border: 1px solid rgba(255,255,255,0.12);
      border-radius: 24px;
      overflow: hidden;
      box-shadow: 0 20px 40px rgba(0,0,0,0.6), 0 0 20px rgba(6,182,212,0.15);
      display: flex;
      flex-direction: column;
    }
    .header {
      padding: 14px 18px;
      background: #27272a;
      border-bottom: 1px solid rgba(255,255,255,0.08);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .title {
      font-size: 15px;
      font-weight: 800;
      color: #ffffff;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 240px;
    }
    .badge {
      font-size: 11px;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: 9999px;
      background: rgba(245, 158, 11, 0.2);
      color: #fbbf24;
      font-family: monospace;
    }
    .canvas-container {
      position: relative;
      width: 100%;
      aspect-ratio: 4 / 4.5;
      background: #000000;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    canvas {
      width: 100%;
      height: 100%;
      object-fit: contain;
      image-rendering: pixelated;
    }
    .controls {
      padding: 12px 16px;
      background: #18181b;
      border-top: 1px solid rgba(255,255,255,0.08);
      display: flex;
      gap: 8px;
    }
    .btn {
      flex: 1;
      padding: 12px;
      border-radius: 14px;
      border: 1px solid rgba(255,255,255,0.12);
      background: #27272a;
      color: #ffffff;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.15s ease;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
    }
    .btn:active {
      transform: scale(0.96);
      background: #3f3f46;
    }
    .btn-action {
      background: linear-gradient(135deg, #06b6d4, #3b82f6);
      border-color: #38bdf8;
      box-shadow: 0 4px 14px rgba(6,182,212,0.3);
    }
    .footer {
      padding: 10px 16px;
      font-size: 11px;
      color: #a1a1aa;
      text-align: center;
      background: #121215;
    }
  </style>
</head>
<body>
  <div class="game-card">
    <div class="header">
      <div>
        <div class="title">${escapeHtml(title)}</div>
        <div style="font-size: 11px; color: #94a3b8;">${escapeHtml(genre)} • Par ${escapeHtml(authorName)}</div>
      </div>
      <div id="scoreBadge" class="badge">0 PTS</div>
    </div>
    
    <div class="canvas-container" id="canvasBox">
      <canvas id="gameCanvas" width="360" height="420"></canvas>
    </div>

    <div class="controls">
      <button class="btn" id="btnLeft">◀ Gauche</button>
      <button class="btn btn-action" id="btnAction">${escapeHtml(actionLabel)}</button>
      <button class="btn" id="btnRight">Droite ▶</button>
    </div>

    <div class="footer">
      Publié depuis <strong>MultiScroll 60 FPS</strong> • Conçu par les 6 IA
    </div>
  </div>

  <script>
    // Web Audio Synthesizer for instant zero-dependency sound effects
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    let audioCtx = null;
    function playSfx(type) {
      try {
        if (!audioCtx) audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        const now = audioCtx.currentTime;
        if (type === 'coin') {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(587.33, now);
          osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);
          gain.gain.setValueAtTime(0.2, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
          osc.start(now); osc.stop(now + 0.2);
        } else if (type === 'boom') {
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(140, now);
          osc.frequency.exponentialRampToValueAtTime(30, now + 0.25);
          gain.gain.setValueAtTime(0.3, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
          osc.start(now); osc.stop(now + 0.3);
        } else if (type === 'laser') {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(800, now);
          osc.frequency.exponentialRampToValueAtTime(200, now + 0.15);
          gain.gain.setValueAtTime(0.2, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
          osc.start(now); osc.stop(now + 0.15);
        }
      } catch(e) {}
    }

    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    const scoreBadge = document.getElementById('scoreBadge');
    const canvasBox = document.getElementById('canvasBox');

    let score = 0;
    let frame = 0;
    const pType = '${pType}';
    let playerX = canvas.width / 2;
    let playerY = canvas.height - 70;
    let targets = [];
    let particles = [];
    let floatingText = null;

    function addScore(pts, msg) {
      score += pts;
      scoreBadge.textContent = score + ' PTS';
      if (msg) {
        floatingText = { text: msg, y: canvas.height / 2, timer: 35 };
      }
    }

    // Direct Canvas Click / Tap detection
    canvasBox.addEventListener('pointerdown', (e) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const x = (e.clientX - rect.left) * scaleX;
      const y = (e.clientY - rect.top) * scaleY;
      handleTap(x, y);
    });

    function handleTap(x, y) {
      playSfx('laser');
      let hit = false;
      for (let i = targets.length - 1; i >= 0; i--) {
        const t = targets[i];
        const dist = Math.hypot(t.x - x, t.y - y);
        if (dist < 40) {
          hit = true;
          playSfx('boom');
          addScore(50, '+50 PTS !');
          for (let p = 0; p < 16; p++) {
            particles.push({
              x: t.x, y: t.y,
              vx: (Math.random() - 0.5) * 8,
              vy: (Math.random() - 0.5) * 8,
              color: t.color || '#f97316',
              life: 25
            });
          }
          targets.splice(i, 1);
          break;
        }
      }
      if (!hit) {
        playerX = Math.max(30, Math.min(canvas.width - 30, x));
      }
    }

    document.getElementById('btnLeft').addEventListener('click', () => {
      playerX = Math.max(40, playerX - 50);
      playSfx('laser');
    });
    document.getElementById('btnRight').addEventListener('click', () => {
      playerX = Math.min(canvas.width - 40, playerX + 50);
      playSfx('laser');
    });
    document.getElementById('btnAction').addEventListener('click', () => {
      handleTap(playerX, playerY - 60);
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { playerX = Math.max(40, playerX - 45); playSfx('laser'); }
      else if (e.key === 'ArrowRight') { playerX = Math.min(canvas.width - 40, playerX + 45); playSfx('laser'); }
      else if (e.key === ' ' || e.key === 'ArrowUp') { handleTap(playerX, playerY - 60); }
    });

    // 60 FPS Loop
    function loop() {
      frame++;
      ctx.fillStyle = '#0a0a0f';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Stars / Grid
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      for (let x = 0; x < canvas.width; x += 40) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
      }

      const themeData = ${themeDataJSON};

      // Spawn items
      if (frame % 40 === 0 && targets.length < 7) {
        const isHazard = Math.random() < 0.4;
        const pool = isHazard ? themeData.hazardIcons : themeData.collectIcons;
        const picked = pool[Math.floor(Math.random() * pool.length)] || { icon: '⭐', label: 'Point', color: '#facc15', pts: 50 };

        targets.push({
          x: 40 + Math.random() * (canvas.width - 80),
          y: -25,
          vy: 2.8 + Math.random() * 2,
          color: picked.color || '#38bdf8',
          label: picked.icon,
          textLabel: picked.label,
          isHazard: isHazard,
          pts: picked.pts || 50,
          radius: 22
        });
      }

      // Update targets
      for (let i = targets.length - 1; i >= 0; i--) {
        const t = targets[i];
        t.y += t.vy;

        // Target badge
        ctx.fillStyle = t.isHazard ? 'rgba(239, 68, 68, 0.25)' : 'rgba(56, 189, 248, 0.25)';
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.radius + 3, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#18181b';
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = t.color;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.font = '18px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(t.label, t.x, t.y);

        // Collision with player
        if (Math.hypot(t.x - playerX, t.y - playerY) < 32) {
          if (t.isHazard) {
            playSfx('boom');
            addScore(-20, '💥 -20 PTS !');
          } else {
            playSfx('coin');
            addScore(t.pts, '+ ' + t.pts + ' PTS !');
          }
          for (let p = 0; p < 16; p++) {
            particles.push({
              x: t.x, y: t.y,
              vx: (Math.random() - 0.5) * 8,
              vy: (Math.random() - 0.5) * 8,
              color: t.color,
              life: 20
            });
          }
          targets.splice(i, 1);
          continue;
        }

        if (t.y > canvas.height + 30) {
          targets.splice(i, 1);
        }
      }

      // Update particles
      for (let p = particles.length - 1; p >= 0; p--) {
        const pt = particles[p];
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.life--;
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x, pt.y, 4, 4);
        if (pt.life <= 0) particles.splice(p, 1);
      }

      // Draw Player Avatar
      ctx.fillStyle = '${pColor}';
      ctx.shadowColor = '${pColor}';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(playerX, playerY, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Player icon emoji
      ctx.font = '24px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('${playerIcon}', playerX, playerY);

      // Floating text
      if (floatingText && floatingText.timer > 0) {
        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(floatingText.text, canvas.width / 2, floatingText.y);
        floatingText.y -= 0.6;
        floatingText.timer--;
      }

      requestAnimationFrame(loop);
    }
    loop();
  </script>
</body>
</html>`;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Triggers direct browser download of the standalone HTML file.
 */
export function downloadGameHTML(config: PlayableGameConfig | PlayableAppConfig, authorName: string = 'MultiScroll'): void {
  const htmlContent = generateStandaloneGameHTML(config, authorName);
  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const defaultName = 'appType' in config ? 'mon_appli_multiscroll' : 'mon_jeu_multiscroll';
  const safeFilename = (config.title || defaultName)
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 40);

  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeFilename}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Generates an iframe embed snippet for any external blog or website.
 */
export function generateEmbedIframeSnippet(
  itemId: string,
  title: string = 'MultiScroll',
  isApp: boolean = false
): string {
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://multiscroll.app';
  const paramKey = isApp ? 'appId' : 'gameId';
  const iframeSrc = `${currentOrigin}/?${paramKey}=${encodeURIComponent(itemId)}`;
  return `<iframe src="${iframeSrc}" width="400" height="620" frameborder="0" allow="autoplay; fullscreen" style="border-radius:20px;box-shadow:0 12px 36px rgba(0,0,0,0.5);border:1px solid rgba(255,255,255,0.15);" title="${escapeHtml(title)}"></iframe>`;
}
