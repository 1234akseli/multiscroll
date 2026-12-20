/**
 * Universal Bespoke HTML5 Utility & Creative App Builder for the 6-AI Syndicate
 * Generates self-contained, zero-dependency, genuinely interactive web applications
 * tailored to ANY prompt (strictly Productivity, Utility & Creative Tools — zero video games):
 *  - calculator_pro, todo_planner, pomodoro_timer, budget_tracker, notes_editor,
 *    unit_converter, flashcards_study, habit_tracker, beat_synth, sketch_pad,
 *    clock_world, recipe_planner, fitness_tracker, tally_tracker, decision_picker,
 *    password_studio, weather_planner, palette_studio, custom_utility
 */

import { escHtml } from './bespokeGameEngines';
import { canonicalizeTypoPrompt, fuzzyIncludesAny, synthesizeBizarreConcept } from './fuzzyPrompt';

export type CustomAppArchetype =
  | 'calculator_pro'
  | 'todo_planner'
  | 'pomodoro_timer'
  | 'budget_tracker'
  | 'notes_editor'
  | 'unit_converter'
  | 'flashcards_study'
  | 'habit_tracker'
  | 'beat_synth'
  | 'sketch_pad'
  | 'clock_world'
  | 'recipe_planner'
  | 'fitness_tracker'
  | 'tally_tracker'
  | 'decision_picker'
  | 'password_studio'
  | 'weather_planner'
  | 'palette_studio'
  | 'custom_utility';

export function detectCustomAppArchetype(prompt: string): CustomAppArchetype {
  const p = canonicalizeTypoPrompt(prompt || '');
  if (/(calculatrice|calculator|calc|scientifique|pourcentage|tva|hypothèque|hypotheque)/i.test(p) || fuzzyIncludesAny(p, ['calculatrice', 'calculator'])) return 'calculator_pro';
  if (/(cuisine|recette|recettes|repas|ingrédient|ingredient|plat|menu|nutrition|calories|cooking|recipe)/i.test(p) || fuzzyIncludesAny(p, ['recette', 'cuisine', 'ingredient', 'recipe'])) return 'recipe_planner';
  if (/(sport|foot|football|fitness|muscu|musculation|workout|entraînement|entrainement|séance|seance|course|running|vélo|velo|cardio)/i.test(p) || fuzzyIncludesAny(p, ['fitness', 'musculation', 'entrainement', 'workout'])) return 'fitness_tracker';
  if (/(flashcard|révision|revision|vocabulaire|langue|apprendre|carte mémoire|study|quiz|qcm|questionnaire|cours|examen|étudier|etudier)/i.test(p) || fuzzyIncludesAny(p, ['flashcard', 'revision', 'vocabulaire', 'questionnaire'])) return 'flashcards_study';
  if (/(statistique|stats|tableau|compteur|tally|inventaire|stock|présence|presence|suivi d’équipe|suivi equipe)/i.test(p) || fuzzyIncludesAny(p, ['statistique', 'inventaire', 'compteur'])) return 'tally_tracker';
  if (/(tirage|choisir|choix|sélection|selection|décision|decision|aléatoire|aleatoire|liste de choix|random picker)/i.test(p) || fuzzyIncludesAny(p, ['decision', 'tirage', 'aleatoire'])) return 'decision_picker';
  if (/(mot de passe|password|code pin|générateur de clé|generateur de cle|sécurité compte)/i.test(p) || fuzzyIncludesAny(p, ['password', 'mot de passe'])) return 'password_studio';
  if (/(météo|meteo|température|temperature|prévision|prevision|climat|weather)/i.test(p) || fuzzyIncludesAny(p, ['meteo', 'weather'])) return 'weather_planner';
  if (/(palette|dégradé|degrade|gradient|générateur de couleur|couleurs css|swatch|design|couleurs)/i.test(p) || fuzzyIncludesAny(p, ['palette', 'gradient', 'degrade'])) return 'palette_studio';
  if (/(todo|to-do|tâche|taches|tache|checklist|liste|course|courses|agenda|planning|kanban|organisation)/i.test(p) || fuzzyIncludesAny(p, ['tache', 'checklist', 'agenda', 'planning', 'kanban'])) return 'todo_planner';
  if (/(pomodoro|minuteur|chrono|chronometre|chronomètre|timer|focus|concentr|alarme|hiit)/i.test(p) || fuzzyIncludesAny(p, ['pomodoro', 'minuteur', 'chrono', 'timer', 'focus'])) return 'pomodoro_timer';
  if (/(budget|dépense|depense|finance|argent|euro|dollar|portefeuille|épargne|epargne|expense|compte|facture|banque)/i.test(p) || fuzzyIncludesAny(p, ['budget', 'depense', 'finance', 'epargne', 'expense'])) return 'budget_tracker';
  if (/(note|notes|bloc-note|bloc note|markdown|journal|ecrire|écrire|mémor|editor|éditeur|texte)/i.test(p) || fuzzyIncludesAny(p, ['notes', 'markdown', 'journal', 'editeur'])) return 'notes_editor';
  if (/(convertisseur|conversion|devise|monnaie|unité|unite|mesure|km|miles|converter)/i.test(p) || fuzzyIncludesAny(p, ['convertisseur', 'conversion', 'devise', 'converter'])) return 'unit_converter';
  if (/(habitude|habit|eau|hydrat|routine|objectif|santé|sante|bien-être|bien etre)/i.test(p) || fuzzyIncludesAny(p, ['habitude', 'habit', 'routine', 'sante'])) return 'habit_tracker';
  if (/(synth|boite a rythme|boîte à rythme|beat|dj|batterie|drum|audio|pad|piano|musique|son|studio)/i.test(p) || fuzzyIncludesAny(p, ['synth', 'batterie', 'drum', 'beat'])) return 'beat_synth';
  if (/(dessin|dessiner|draw|paint|sketch|pinceau|toile|tableau blanc|whiteboard|schéma|schema|croquis)/i.test(p) || fuzzyIncludesAny(p, ['dessin', 'dessiner', 'paint', 'sketch', 'pinceau'])) return 'sketch_pad';
  if (/(horloge|réveil|reveil|heure|fuseau|calendrier|compte à rebours|compte a rebours|countdown|clock)/i.test(p) || fuzzyIncludesAny(p, ['horloge', 'calendrier', 'countdown', 'clock'])) return 'clock_world';
  return 'custom_utility';
}

export function getAppCategoryLabel(archetype: CustomAppArchetype, lang: string = 'fr'): string {
  const isEn = lang === 'en';
  const map: Record<CustomAppArchetype, string> = {
    calculator_pro: isEn ? 'Scientific Calculator' : 'Calculatrice Pro',
    todo_planner: isEn ? 'Task Planner' : 'Planning & Tâches',
    pomodoro_timer: isEn ? 'Focus Timer' : 'Minuteur Focus',
    budget_tracker: isEn ? 'Budget & Finance' : 'Gestion de Budget',
    notes_editor: isEn ? 'Notes & Docs' : 'Bloc-Notes Pro',
    unit_converter: isEn ? 'Unit Converter' : 'Convertisseur',
    flashcards_study: isEn ? 'Study Flashcards' : 'Fiches de Révision',
    habit_tracker: isEn ? 'Routine Tracker' : 'Suivi d’Habitudes',
    beat_synth: isEn ? 'Audio Synth Studio' : 'Studio Audio & Synthé',
    sketch_pad: isEn ? 'Drawing Studio' : 'Studio Dessin & Croquis',
    clock_world: isEn ? 'World Clock' : 'Horloge & Fuseaux',
    recipe_planner: isEn ? 'Recipe & Kitchen Tool' : 'Carnet Cuisine & Portions',
    fitness_tracker: isEn ? 'Sport & Workout Log' : 'Journal Sport & Séances',
    tally_tracker: isEn ? 'Metrics & Activity Log' : 'Suivi & Statistiques',
    decision_picker: isEn ? 'Random Picker Tool' : 'Sélecteur de Liste',
    password_studio: isEn ? 'Password Generator' : 'Coffre & Mots de passe',
    weather_planner: isEn ? 'Weather Utility' : 'Station Météo',
    palette_studio: isEn ? 'Color & CSS Studio' : 'Studio Couleurs UI',
    custom_utility: isEn ? 'Interactive Workspace' : 'Espace de Travail Interactif',
  };
  return map[archetype] || (isEn ? 'Interactive Web App' : 'Application Interactive');
}

function getAppAccent(prompt: string, fallback?: string): string {
  const p = (prompt || '').toLowerCase();
  if (/\b(rouge|crimson|red|rose)\b/.test(p)) return '#f43f5e';
  if (/\b(vert|emerald|green|menthe)\b/.test(p)) return '#10b981';
  if (/\b(violet|purple|indigo|mauve)\b/.test(p)) return '#8b5cf6';
  if (/\b(orange|ambre|gold|jaune)\b/.test(p)) return '#f59e0b';
  if (/\b(bleu|cyan|azur|blue)\b/.test(p)) return '#06b6d4';
  return fallback || '#06b6d4';
}

function getAppLangLabels(lang: string) {
  const isEn = lang === 'en';
  const isEs = lang === 'es';
  const isDe = lang === 'de';
  return {
    ready: isEn ? 'Ready' : isEs ? 'Lista' : isDe ? 'Bereit' : 'Prête',
    clear: isEn ? 'Clear' : isEs ? 'Borrar' : isDe ? 'Löschen' : 'Effacer',
    add: isEn ? 'Add' : isEs ? 'Añadir' : isDe ? 'Hinzufügen' : 'Ajouter',
    reset: isEn ? 'Reset' : isEs ? 'Reiniciar' : isDe ? 'Reset' : 'Réinitialiser',
    save: isEn ? 'Save' : isEs ? 'Guardar' : isDe ? 'Speichern' : 'Enregistrer',
    saved: isEn ? 'Saved' : isEs ? 'Guardado' : isDe ? 'Gespeichert' : 'Enregistré',
    start: isEn ? 'Start' : isEs ? 'Iniciar' : isDe ? 'Start' : 'Démarrer',
    pause: isEn ? 'Pause' : isEs ? 'Pausa' : isDe ? 'Pause' : 'Pause',
  };
}

function extractPromptTopics(prompt: string): string[] {
  const stopWords = new Set([
    'fais', 'moi', 'une', 'un', 'des', 'les', 'pour', 'avec', 'sans', 'dans', 'sur',
    'appli', 'application', 'app', 'interactive', 'interactif', 'creer', 'créer', 'genere',
    'génère', 'make', 'create', 'build', 'this', 'that', 'from', 'the', 'and', 'qui', 'que',
  ]);
  const words = (prompt || '')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !stopWords.has(w.toLowerCase()));
  return Array.from(new Set(words)).slice(0, 4);
}

function wrapAppShell(opts: {
  title: string;
  subtitle: string;
  accent: string;
  bodyHtml: string;
  scriptCode: string;
  extraCss?: string;
  headExtra?: string;
}): string {
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<title>${escHtml(opts.title)} — MultiScroll App</title>
${opts.headExtra || ''}
<style>
  :root { --accent: ${opts.accent}; --bg: #070b14; --card: #101727; --border: rgba(255,255,255,0.14); --muted: #94a3b8; }
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif; -webkit-tap-highlight-color: transparent; }
  html, body { width: 100%; height: 100%; overflow: hidden; overscroll-behavior: contain; background: radial-gradient(circle at top, #131c31 0%, #070b14 75%); color: #f8fafc; }
  body { display: flex; flex-direction: column; padding: 10px; gap: 8px; }
  .app-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 9px 12px; border-radius: 14px; background: rgba(255,255,255,0.06); border: 1px solid var(--border); flex-shrink: 0; }
  .app-title { font-size: 14px; font-weight: 800; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .app-sub { font-size: 10px; color: var(--accent); font-weight: 700; text-transform: uppercase; letter-spacing: .05em; }
  .app-main { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 10px; background: var(--card); border: 1px solid var(--border); border-radius: 16px; padding: 12px; overflow-y: auto; -webkit-overflow-scrolling: touch; }
  button { cursor: pointer; border: 1px solid var(--border); background: rgba(255,255,255,0.09); color: #fff; border-radius: 12px; min-height: 44px; padding: 10px 12px; font-size: 13px; font-weight: 700; transition: transform .1s, background .15s, border-color .15s; touch-action: manipulation; }
  button:hover { border-color: rgba(255,255,255,0.32); }
  button:active { transform: scale(0.96); }
  .btn-accent { background: var(--accent); color: #041019; border-color: transparent; }
  input, select, textarea { background: rgba(0,0,0,0.48); border: 1px solid var(--border); color: #fff; border-radius: 12px; min-height: 44px; padding: 10px 12px; font-size: 14px; outline: none; }
  input:focus, select:focus, textarea:focus { border-color: var(--accent); }
  .row { display: flex; gap: 8px; align-items: center; }
  .pill-badge { padding: 4px 9px; border-radius: 8px; font-size: 10px; font-weight: 800; background: rgba(255,255,255,0.08); color: var(--accent); font-variant-numeric: tabular-nums; }
  ${opts.extraCss || ''}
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

function detect3DAppTheme(prompt: string): string {
  const p = (prompt || '').toLowerCase();
  if (/maison|villa|ch[aâ]teau|immeuble|tour|archit|pont|ville|b[aâ]timent|house/.test(p)) return 'architecture';
  if (/fus[eé]e|vaisseau|voiture|moto|avion|train|bateau|rocket|car|ship/.test(p)) return 'vehicle';
  if (/plan[eè]te|soleil|lune|syst[eè]me|galaxie|cosmos|atome|espace|terre|saturne/.test(p)) return 'cosmos';
  if (/robot|mecha|drone|cyborg|ia\b|circuit/.test(p)) return 'robot';
  if (/musique|audio|synth|egaliseur|égaliseur|piano|son|beat|dj|disco|boule/.test(p)) return 'audio';
  if (/couronne|épée|epee|cristal|bijou|diamant|tr[eé]sor|bouclier/.test(p)) return 'artifact';
  if (/banane|fromage|pizza|burger|donut|fraise|ananas|sushi|gateau|gâteau|cuisine|recette|taco|croissant/.test(p)) return 'food';
  if (/poulpe|pieuvre|meduse|méduse|crabe|requin|poisson|oc[eé]an|ocean|axolotl|corail/.test(p)) return 'aquatic';
  if (/champignon|cactus|plante|fleur|arbre|for[eê]t|salade|tomate/.test(p)) return 'plant';
  if (/grille|toaster|chaussette|horloge|reveil|lampe|chaise|table|machine|canape|gadget/.test(p)) return 'appliance';
  if (/dragon|animal|chat|chien|nature|dinosaure|dino|lama|canard|flamant|hibou/.test(p)) return 'creature';
  if (/quantique|paradoxe|vortex|portail|dimension|surreal|bizarre|reve|r[eê]ve/.test(p)) return 'surreal';
  return 'sculpture';
}

function build3DSpatialStudioApp(opts: {
  title: string;
  subtitle: string;
  accent: string;
  secondaryAccent: string;
  prompt: string;
  seed: number;
  isRemix?: boolean;
}): string {
  const safeHint = escHtml(opts.prompt.slice(0, 42));
  const themeKind = detect3DAppTheme(opts.prompt);
  const concept3d = synthesizeBizarreConcept(opts.prompt, opts.seed);
  const themeBadge =
    themeKind === 'architecture' ? '🏛️ Architecture 3D' :
    themeKind === 'vehicle' ? '🚀 Ingénierie 3D' :
    themeKind === 'cosmos' ? '🪐 Cosmos 3D' :
    themeKind === 'robot' ? '🤖 Mécatronique 3D' :
    themeKind === 'food' ? `${concept3d.heroEmoji} Gastronomie 3D` :
    themeKind === 'aquatic' ? `${concept3d.heroEmoji} Abyssal 3D` :
    themeKind === 'plant' ? `${concept3d.heroEmoji} Botanique 3D` :
    themeKind === 'appliance' ? `${concept3d.heroEmoji} Design Objet 3D` :
    themeKind === 'surreal' ? `${concept3d.heroEmoji} Quantique 3D` :
    themeKind === 'creature' ? '🧬 Organique 3D' :
    themeKind === 'audio' ? '🎵 Spectre 3D' :
    themeKind === 'artifact' ? '💎 Artefact 3D' : `${concept3d.heroEmoji} Studio 3D`;

  return wrapAppShell({
    title: opts.title,
    subtitle: `${themeBadge} · ${opts.subtitle}`,
    accent: opts.accent,
    headExtra: `<script src="/vendor/three.global.js"></script>`,
    extraCss: `
      .studio3d-wrap { display: flex; flex-direction: column; gap: 6px; flex: 1; min-height: 0; }
      #vp3d { width: 100%; height: 184px; border-radius: 12px; border: 1px solid var(--border); background: radial-gradient(circle at 50% 35%, #16223e 0%, #050814 92%); touch-action: none; cursor: grab; display: block; }
      .ctrl-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
      .ctrl-box { background: rgba(0,0,0,0.35); border: 1px solid var(--border); border-radius: 10px; padding: 6px 8px; display: flex; flex-direction: column; gap: 3px; }
      .ctrl-lbl { font-size: 10px; color: var(--muted); font-weight: 700; display: flex; justify-content: space-between; }
    `,
    bodyHtml: `
      <div class="studio3d-wrap">
        <canvas id="vp3d" width="300" height="184"></canvas>
        <div class="row">
          <button id="explodeBtn" style="flex:1">🧩 Éclaté</button>
          <button id="matBtn" style="flex:1">⚡ Matière</button>
          <button id="varBtn" class="btn-accent" style="flex:1">🎲 Variante</button>
          <button id="resetCamBtn" style="min-width:44px">↺</button>
        </div>
        <div class="ctrl-grid">
          <div class="ctrl-box">
            <div class="ctrl-lbl"><span>Rotation Auto</span><b id="spdLbl">1.0x</b></div>
            <input id="spdRng" type="range" min="0" max="3" step="0.2" value="1" />
          </div>
          <div class="ctrl-box">
            <div class="ctrl-lbl"><span>Zoom Caméra</span><b id="fovLbl">100%</b></div>
            <input id="fovRng" type="range" min="60" max="150" step="5" value="100" />
          </div>
        </div>
        <div style="font-size:10px;color:var(--muted);text-align:center">Glisse pour orbiter · ${safeHint}</div>
      </div>
    `,
    scriptCode: `
      const cv = document.getElementById('vp3d');
      const THEME = '${themeKind}';
      const ACCENT = '${opts.accent}';
      const SEC = '${opts.secondaryAccent}';
      let appSeed = ${Math.abs(opts.seed) % 99991 + 13};
      let yaw = 0.55, pitch = 0.35, autoSpd = 1, zoomPct = 100, exploded = false, matMode = 0, drag = false, lx = 0, ly = 0;

      function nextRand() {
        appSeed = (appSeed * 1664525 + 1013904223) >>> 0;
        return appSeed / 4294967296;
      }

      // Procedural Theme-Matched Node Blueprint (Never a fixed cube/pyramid preset!)
      function generateThemeBlueprint() {
        const nodes = [];
        const cols = [ACCENT, SEC, '#facc15', '#f8fafc', '#f43f5e', '#38bdf8'];
        const pickCol = () => cols[Math.floor(nextRand() * cols.length)];
        if (THEME === 'architecture') {
          const floors = 1 + Math.floor(nextRand() * 3);
          const w = 1.3 + nextRand() * 0.5, d = 1.1 + nextRand() * 0.5;
          for (let f = 0; f < floors; f++) {
            nodes.push({ s: 'box', p: [0, -0.55 + f * 0.62, 0], sc: [w - f * 0.14, 0.56, d - f * 0.14], c: f % 2 === 0 ? ACCENT : '#1e293b' });
          }
          nodes.push({ s: 'cone', p: [0, -0.55 + floors * 0.62 + 0.1, 0], sc: [w * 0.85, 0.8, d * 0.85], r: [0, Math.PI / 4, 0], c: SEC });
          nodes.push({ s: 'box', p: [w * 0.28, -0.55 + floors * 0.62 + 0.25, 0], sc: [0.22, 0.5, 0.22], c: '#facc15' });
          for (let t = 0; t < 3; t++) {
            const ang = (t / 3) * Math.PI * 2 + nextRand();
            nodes.push({ s: 'cone', p: [Math.cos(ang) * 1.35, -0.45, Math.sin(ang) * 1.1], sc: [0.35, 0.78, 0.35], c: '#10b981' });
          }
        } else if (THEME === 'vehicle') {
          const len = 1.7 + nextRand() * 0.6;
          nodes.push({ s: 'cylinder', p: [0, 0, 0], sc: [0.46, len, 0.46], r: [0, 0, Math.PI / 2], c: ACCENT });
          nodes.push({ s: 'cone', p: [len * 0.58, 0, 0], sc: [0.46, 0.78, 0.46], r: [0, 0, -Math.PI / 2], c: SEC });
          nodes.push({ s: 'sphere', p: [0.15, 0.34, 0], sc: [0.55, 0.32, 0.36], c: '#f8fafc' });
          const fins = 2 + Math.floor(nextRand() * 3);
          for (let i = 0; i < fins; i++) {
            const side = i % 2 === 0 ? 1 : -1;
            nodes.push({ s: 'box', p: [-len * 0.32, (i < 2 ? 0 : 0.25), side * 0.55], sc: [0.42, 0.1, 0.55], c: '#facc15' });
          }
          nodes.push({ s: 'torus', p: [-len * 0.52, 0, 0], sc: [0.45, 0.45, 0.45], r: [0, Math.PI / 2, 0], c: '#f43f5e' });
        } else if (THEME === 'cosmos') {
          nodes.push({ s: 'sphere', p: [0, 0, 0], sc: [0.76, 0.76, 0.76], c: ACCENT });
          const rings = 1 + Math.floor(nextRand() * 2);
          for (let r = 0; r < rings; r++) {
            nodes.push({ s: 'torus', p: [0, 0, 0], sc: [1.35 + r * 0.35, 1.35 + r * 0.35, 0.35], r: [1.1 + r * 0.4, 0.3, 0], c: r === 0 ? SEC : '#facc15' });
          }
          const moons = 3 + Math.floor(nextRand() * 4);
          for (let m = 0; m < moons; m++) {
            const a = (m / moons) * Math.PI * 2 + nextRand() * 0.6;
            const rad = 1.25 + nextRand() * 0.55;
            nodes.push({ s: m % 2 === 0 ? 'sphere' : 'octahedron', p: [Math.cos(a) * rad, (nextRand() - 0.5) * 0.7, Math.sin(a) * rad], sc: [0.22, 0.22, 0.22], c: pickCol() });
          }
        } else if (THEME === 'robot') {
          nodes.push({ s: 'box', p: [0, 0, 0], sc: [0.85, 0.95, 0.55], c: ACCENT });
          nodes.push({ s: 'box', p: [0, 0.76, 0], sc: [0.58, 0.48, 0.52], c: '#1e293b' });
          nodes.push({ s: 'box', p: [0, 0.78, 0.27], sc: [0.44, 0.16, 0.12], c: '#facc15' });
          nodes.push({ s: 'sphere', p: [-0.66, 0.28, 0], sc: [0.34, 0.34, 0.34], c: SEC });
          nodes.push({ s: 'sphere', p: [0.66, 0.28, 0], sc: [0.34, 0.34, 0.34], c: SEC });
          nodes.push({ s: 'cylinder', p: [-0.25, -0.78, 0], sc: [0.24, 0.58, 0.24], c: '#334155' });
          nodes.push({ s: 'cylinder', p: [0.25, -0.78, 0], sc: [0.24, 0.58, 0.24], c: '#334155' });
          nodes.push({ s: 'cone', p: [0, 1.18, 0], sc: [0.16, 0.42, 0.16], c: '#f43f5e' });
        } else if (THEME === 'audio') {
          const bars = 7 + Math.floor(nextRand() * 4);
          for (let b = 0; b < bars; b++) {
            const ang = (b / bars) * Math.PI * 2;
            const h = 0.45 + nextRand() * 1.1;
            nodes.push({ s: 'box', p: [Math.cos(ang) * 0.95, 0, Math.sin(ang) * 0.95], sc: [0.22, h, 0.22], c: b % 2 === 0 ? ACCENT : SEC });
          }
          nodes.push({ s: 'octahedron', p: [0, 0.1, 0], sc: [0.52, 0.52, 0.52], c: '#facc15' });
          nodes.push({ s: 'torus', p: [0, 0, 0], sc: [1.3, 1.3, 0.4], r: [Math.PI / 2, 0, 0], c: '#f8fafc' });
        } else if (THEME === 'food') {
          for (let seg = -2; seg <= 2; seg++) {
            const rad = 0.42 - Math.abs(seg) * 0.06;
            nodes.push({ s: 'sphere', p: [seg * 0.34, Math.sin((seg + 2) * 0.7) * 0.35 - 0.1, 0], sc: [rad, rad, rad], c: seg % 2 === 0 ? ACCENT : '#facc15' });
          }
          nodes.push({ s: 'torus', p: [0, 0.42, 0], sc: [0.95, 0.95, 0.3], r: [Math.PI / 2, 0, 0], c: SEC });
          nodes.push({ s: 'cone', p: [0.85, 0.35, 0], sc: [0.22, 0.45, 0.22], r: [0, 0, -0.5], c: '#10b981' });
        } else if (THEME === 'aquatic') {
          nodes.push({ s: 'sphere', p: [0, 0.45, 0], sc: [0.72, 0.65, 0.72], c: ACCENT });
          for (let t = 0; t < 6; t++) {
            const a = (t / 6) * Math.PI * 2;
            nodes.push({ s: 'cylinder', p: [Math.cos(a) * 0.62, -0.35, Math.sin(a) * 0.62], sc: [0.16, 0.85, 0.16], r: [0.3 * Math.sin(a), 0, -0.3 * Math.cos(a)], c: t % 2 === 0 ? SEC : '#f43f5e' });
          }
          nodes.push({ s: 'sphere', p: [-0.22, 0.56, 0.35], sc: [0.16, 0.16, 0.16], c: '#f8fafc' });
          nodes.push({ s: 'sphere', p: [0.22, 0.56, 0.35], sc: [0.16, 0.16, 0.16], c: '#f8fafc' });
        } else if (THEME === 'plant') {
          nodes.push({ s: 'cylinder', p: [0, -0.35, 0], sc: [0.32, 0.9, 0.32], c: '#f8fafc' });
          nodes.push({ s: 'cone', p: [0, 0.38, 0], sc: [1.15, 0.68, 1.15], c: ACCENT });
          for (let sp = 0; sp < 5; sp++) {
            const a = (sp / 5) * Math.PI * 2;
            nodes.push({ s: 'sphere', p: [Math.cos(a) * 0.55, 0.48, Math.sin(a) * 0.55], sc: [0.18, 0.18, 0.18], c: sp % 2 === 0 ? SEC : '#facc15' });
          }
        } else if (THEME === 'appliance') {
          nodes.push({ s: 'box', p: [0, 0, 0], sc: [1.05, 0.82, 0.78], c: ACCENT });
          nodes.push({ s: 'box', p: [-0.2, 0.62, 0], sc: [0.26, 0.42, 0.12], c: '#facc15' });
          nodes.push({ s: 'box', p: [0.2, 0.62, 0], sc: [0.26, 0.42, 0.12], c: '#f8fafc' });
          nodes.push({ s: 'cylinder', p: [0.64, 0, 0.25], sc: [0.18, 0.18, 0.18], r: [0, 0, Math.PI / 2], c: SEC });
          nodes.push({ s: 'torus', p: [0, -0.58, 0], sc: [0.85, 0.85, 0.35], r: [Math.PI / 2, 0, 0], c: '#1e293b' });
        } else if (THEME === 'surreal' || THEME === 'sculpture') {
          nodes.push({ s: 'octahedron', p: [0, 0.1, 0], sc: [0.65, 0.65, 0.65], c: ACCENT });
          nodes.push({ s: 'torus', p: [0, 0.1, 0], sc: [1.22, 1.22, 0.32], r: [0.7, 0.5, 0], c: SEC });
          nodes.push({ s: 'torus', p: [0, 0.1, 0], sc: [0.95, 0.95, 0.28], r: [-0.8, 0.3, 0], c: '#facc15' });
          const count = 4 + Math.floor(nextRand() * 4);
          const shapes = ['sphere', 'cone', 'octahedron', 'cylinder'];
          for (let i = 0; i < count; i++) {
            const a = (i / count) * Math.PI * 2 + nextRand() * 0.4;
            const r = 0.85 + nextRand() * 0.42;
            nodes.push({
              s: shapes[Math.floor(nextRand() * shapes.length)],
              p: [Math.cos(a) * r, (nextRand() - 0.5) * 0.85, Math.sin(a) * r],
              sc: [0.28 + nextRand() * 0.25, 0.28 + nextRand() * 0.3, 0.28 + nextRand() * 0.25],
              r: [nextRand() * 1.4, nextRand() * 1.4, 0],
              c: pickCol(),
            });
          }
        } else if (THEME === 'creature' || THEME === 'artifact') {
          nodes.push({ s: 'octahedron', p: [0, 0.15, 0], sc: [0.68, 0.92, 0.68], c: ACCENT });
          nodes.push({ s: 'cone', p: [-0.55, 0.45, 0], sc: [0.28, 0.72, 0.28], r: [0, 0, 0.65], c: SEC });
          nodes.push({ s: 'cone', p: [0.55, 0.45, 0], sc: [0.28, 0.72, 0.28], r: [0, 0, -0.65], c: SEC });
          const sat = 4 + Math.floor(nextRand() * 4);
          for (let k = 0; k < sat; k++) {
            const a = (k / sat) * Math.PI * 2 + nextRand() * 0.4;
            nodes.push({ s: k % 2 === 0 ? 'octahedron' : 'sphere', p: [Math.cos(a) * 1.05, Math.sin(a * 2) * 0.4, Math.sin(a) * 1.05], sc: [0.26, 0.26, 0.26], c: pickCol() });
          }
        }
        return nodes;
      }

      let blueprint = generateThemeBlueprint();
      let glReady = false;

      if (typeof window.THREE !== 'undefined') {
        try {
          const gl = cv.getContext('webgl2', { preserveDrawingBuffer: true }) || cv.getContext('webgl', { preserveDrawingBuffer: true });
          if (gl) {
            const THREE = window.THREE;
            const renderer = new THREE.WebGLRenderer({ canvas: cv, context: gl, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
            renderer.outputColorSpace = THREE.SRGBColorSpace;
            renderer.toneMapping = THREE.ACESFilmicToneMapping;
            renderer.toneMappingExposure = 1.15;
            renderer.setSize(300, 184, false);

            const scene = new THREE.Scene();
            scene.background = new THREE.Color(0x070d1e);
            if (typeof window.MSThreeRoomEnvironment === 'function') {
              try {
                const pmrem = new THREE.PMREMGenerator(renderer);
                scene.environment = pmrem.fromScene(new window.MSThreeRoomEnvironment(), 0.04).texture;
                pmrem.dispose();
              } catch (e) {}
            }
            const camera = new THREE.PerspectiveCamera(45, 300 / 184, 0.1, 80);
            camera.position.set(0, 0.4, 4.4);

            scene.add(new THREE.HemisphereLight(0xcbd5e1, 0x0f172a, 0.95));
            const keyL = new THREE.DirectionalLight(0xfff1dc, 2.0); keyL.position.set(4, 6, 5); scene.add(keyL);
            const rimL = new THREE.DirectionalLight(ACCENT, 1.3); rimL.position.set(-4, 2, -4); scene.add(rimL);

            const rootGrp = new THREE.Group();
            scene.add(rootGrp);
            const floorGrid = new THREE.GridHelper(6, 12, ACCENT, 0x1e293b);
            floorGrid.position.y = -1.25;
            scene.add(floorGrid);

            let meshParts = [];
            function rebuildScene() {
              while (rootGrp.children.length) rootGrp.remove(rootGrp.children[0]);
              meshParts = [];
              blueprint.forEach((n, idx) => {
                let geo;
                if (n.s === 'cone') geo = new THREE.ConeGeometry(0.5, 1.0, 12);
                else if (n.s === 'sphere') geo = new THREE.SphereGeometry(0.5, 20, 20);
                else if (n.s === 'torus') geo = new THREE.TorusGeometry(0.65, 0.12, 12, 32);
                else if (n.s === 'cylinder') geo = new THREE.CylinderGeometry(0.5, 0.5, 1.0, 16);
                else if (n.s === 'octahedron') geo = new THREE.OctahedronGeometry(0.55, 0);
                else geo = new THREE.BoxGeometry(1.0, 1.0, 1.0);

                const isWire = matMode === 2;
                const isGlass = matMode === 1;
                const mat = new THREE.MeshStandardMaterial({
                  color: n.c || ACCENT,
                  emissive: n.c || ACCENT,
                  emissiveIntensity: 0.22,
                  metalness: isGlass ? 0.2 : 0.78,
                  roughness: isGlass ? 0.1 : 0.26,
                  transparent: isGlass,
                  opacity: isGlass ? 0.72 : 1,
                  wireframe: isWire,
                });
                const m = new THREE.Mesh(geo, mat);
                const bx = n.p[0] || 0, by = n.p[1] || 0, bz = n.p[2] || 0;
                m.position.set(bx, by, bz);
                if (n.r) m.rotation.set(n.r[0] || 0, n.r[1] || 0, n.r[2] || 0);
                if (n.sc) m.scale.set(n.sc[0] || 1, n.sc[1] || 1, n.sc[2] || 1);
                m.userData.basePos = [bx, by, bz];
                m.userData.idx = idx;
                rootGrp.add(m);
                meshParts.push(m);
              });
            }
            rebuildScene();

            let exFactor = 0;
            function animate3d() {
              requestAnimationFrame(animate3d);
              yaw += 0.012 * autoSpd;
              rootGrp.rotation.y = yaw;
              rootGrp.rotation.x = pitch * 0.65;
              const targetEx = exploded ? 0.72 : 0;
              exFactor += (targetEx - exFactor) * 0.12;
              meshParts.forEach((m) => {
                const bp = m.userData.basePos;
                m.position.set(bp[0] * (1 + exFactor), bp[1] * (1 + exFactor), bp[2] * (1 + exFactor));
              });
              camera.position.z = 4.4 * (100 / Math.max(55, zoomPct));
              renderer.render(scene, camera);
            }
            animate3d();

            window.__rebuild3dStudio = rebuildScene;
            glReady = true;
          }
        } catch (e) { glReady = false; }
      }

      if (!glReady) {
        const ctx = cv.getContext('2d');
        function rotPt(p) {
          const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
          const x1 = p[0] * cy - p[2] * sy, z1 = p[0] * sy + p[2] * cy;
          const y2 = p[1] * cp - z1 * sp, z2 = p[1] * sp + z1 * cp;
          const k = (2.1 * zoomPct) / (4.4 + z2);
          return { x: 150 + x1 * k, y: 92 - y2 * k, z: z2, k };
        }
        function drawFallback() {
          yaw += 0.014 * autoSpd;
          ctx.clearRect(0, 0, 300, 184);
          ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 1;
          for (let g = 30; g < 300; g += 30) { ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, 184); ctx.stroke(); }
          for (let h = 30; h < 184; h += 30) { ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(300, h); ctx.stroke(); }
          const ex = exploded ? 1.68 : 1;
          const projected = blueprint.map((n, idx) => {
            const pt = rotPt([(n.p[0] || 0) * ex, (n.p[1] || 0) * ex, (n.p[2] || 0) * ex]);
            return { ...pt, n, idx };
          }).sort((a, b) => b.z - a.z);
          projected.forEach((item) => {
            const rad = Math.max(8, ((item.n.sc?.[0] || 0.5) * item.k) * 0.52);
            ctx.beginPath();
            if (item.n.s === 'torus') {
              ctx.ellipse(item.x, item.y, rad * 1.4, rad * 0.55, yaw * 0.4, 0, Math.PI * 2);
              ctx.strokeStyle = item.n.c || ACCENT; ctx.lineWidth = 3.5; ctx.stroke();
            } else {
              ctx.arc(item.x, item.y, rad, 0, Math.PI * 2);
              if (matMode !== 2) { ctx.fillStyle = (item.n.c || ACCENT) + (matMode === 1 ? '88' : 'dd'); ctx.fill(); }
              ctx.strokeStyle = '#ffffffcc'; ctx.lineWidth = 1.4; ctx.stroke();
            }
          });
          requestAnimationFrame(drawFallback);
        }
        drawFallback();
      }

      cv.onpointerdown = (e) => { drag = true; lx = e.clientX; ly = e.clientY; };
      window.addEventListener('pointerup', () => { drag = false; });
      cv.onpointermove = (e) => { if (!drag) return; yaw += (e.clientX - lx) * 0.016; pitch = Math.max(-1.4, Math.min(1.4, pitch + (e.clientY - ly) * 0.016)); lx = e.clientX; ly = e.clientY; };
      document.getElementById('explodeBtn').onclick = () => { exploded = !exploded; playTap(660); };
      document.getElementById('matBtn').onclick = () => { matMode = (matMode + 1) % 3; if (window.__rebuild3dStudio) window.__rebuild3dStudio(); playTap(590); };
      document.getElementById('varBtn').onclick = () => { appSeed += 7919; blueprint = generateThemeBlueprint(); if (window.__rebuild3dStudio) window.__rebuild3dStudio(); playTap(720); };
      document.getElementById('resetCamBtn').onclick = () => { yaw = 0.55; pitch = 0.35; autoSpd = 1; zoomPct = 100; exploded = false; document.getElementById('spdRng').value = '1'; document.getElementById('fovRng').value = '100'; document.getElementById('spdLbl').textContent = '1.0x'; document.getElementById('fovLbl').textContent = '100%'; playTap(500); };
      document.getElementById('spdRng').oninput = (e) => { autoSpd = Number(e.target.value); document.getElementById('spdLbl').textContent = autoSpd.toFixed(1) + 'x'; };
      document.getElementById('fovRng').oninput = (e) => { zoomPct = Number(e.target.value); document.getElementById('fovLbl').textContent = zoomPct + '%'; };
    `,
  });
}

export function buildCustomAppHtml(params: {
  userPrompt: string;
  title?: string;
  categoryLabel?: string;
  accentColor?: string;
  lang?: string;
  is3dBeta?: boolean;
  seed?: number;
  isRemix?: boolean;
}): string {
  const prompt = (params.userPrompt || '').trim() || 'Application interactive';
  const lang = params.lang || 'fr';
  const labels = getAppLangLabels(lang);
  const archetype = detectCustomAppArchetype(prompt);
  const promptHash = Array.from(prompt + (params.title || '')).reduce((acc, ch) => (acc * 33 + ch.charCodeAt(0)) | 0, 5381);
  const effectiveSeed =
    typeof params.seed === 'number' && Number.isFinite(params.seed) && params.seed > 0
      ? Math.abs(Math.floor(params.seed))
      : Math.abs((promptHash ^ (Date.now() & 0xfffffff)) + Math.floor(Math.random() * 999983));
  const palette = ['#06b6d4', '#f97316', '#a855f7', '#10b981', '#ec4899', '#eab308', '#3b82f6', '#f43f5e'];
  const bgPairs: [string, string][] = [
    ['#131c31', '#070b14'],
    ['#1e1136', '#070510'],
    ['#26140c', '#090403'],
    ['#0b2621', '#030b0a'],
    ['#261228', '#09040b'],
    ['#111e3b', '#050812'],
  ];
  const explicitColorWords = /\b(rouge|crimson|red|rose|vert|emerald|green|menthe|violet|purple|indigo|mauve|orange|ambre|gold|jaune|bleu|cyan|azur|blue)\b/i.test(prompt);
  const baseAccent = getAppAccent(prompt, params.accentColor);
  const altAccents = palette.filter((c) => c.toLowerCase() !== baseAccent.toLowerCase());
  const accent = params.isRemix
    ? altAccents[(effectiveSeed + 1) % altAccents.length] || '#a855f7'
    : explicitColorWords
    ? baseAccent
    : palette[effectiveSeed % palette.length] || baseAccent;
  const secondaryPalette = palette.filter((c) => c.toLowerCase() !== accent.toLowerCase());
  const secondaryAccent = secondaryPalette[(effectiveSeed + 3) % secondaryPalette.length] || '#38bdf8';
  const bgPair = bgPairs[(effectiveSeed + (params.isRemix ? 2 : 0)) % bgPairs.length];
  const title = (params.title || prompt).slice(0, 46);
  const topics = extractPromptTopics(prompt);
  const seedPick = <T,>(arr: T[], offset = 0): T => arr[(effectiveSeed + offset) % arr.length];
  const seedRotate = <T,>(arr: T[], offset = 0): T[] => {
    const k = (effectiveSeed + offset) % arr.length;
    return [...arr.slice(k), ...arr.slice(0, k)];
  };
  const resolvedSub = params.categoryLabel && params.categoryLabel !== 'Application Interactive'
    ? params.categoryLabel
    : getAppCategoryLabel(archetype, lang);

  const finalizeAppVariant = (rawHtml: string): string => {
    const radialPos = `${18 + (effectiveSeed % 64)}% ${10 + ((effectiveSeed >> 3) % 45)}%`;
    const radiusPx = 12 + (effectiveSeed % 7);
    const variantInject = `<style id="ms-app-theme-${effectiveSeed.toString(36)}">:root{--accent:${accent};--accent-2:${secondaryAccent};--ms-radius:${radiusPx}px;}body{background:radial-gradient(circle at ${radialPos}, ${bgPair[0]} 0%, ${bgPair[1]} 78%) !important;}.app-top,.app-main{border-color:${accent}44 !important;border-radius:var(--ms-radius) !important;}.btn-accent{background:linear-gradient(135deg,${accent},${secondaryAccent}) !important;color:#041019 !important;}</style><script>window.__msAppSeed=${effectiveSeed};window.__msIsRemix=${params.isRemix ? 'true' : 'false'};</script>`;
    if (/<\/head>/i.test(rawHtml)) {
      return rawHtml.replace(/<\/head>/i, `${variantInject}</head>`);
    }
    return variantInject + rawHtml;
  };

  const generatedAppHtml = ((): string => {
    if (params.is3dBeta || /\b3d\b/i.test(prompt)) {
      return build3DSpatialStudioApp({
        title,
        subtitle: resolvedSub,
        accent,
        secondaryAccent,
        prompt,
        seed: effectiveSeed,
        isRemix: params.isRemix,
      });
    }

    if (archetype === 'recipe_planner') {
    const dishHint = topics[0] || seedPick(['Recette Maison', 'Plat du Chef', 'Menu Express', 'Bowl Équilibré']);
    const startServings = seedPick([2, 4, 6, 3]);
    const timerSec = seedPick([480, 600, 720, 900], 1);
    const starterIngs = seedRotate([
      { name: `Base ${dishHint} (g)`, base: 180 + (effectiveSeed % 5) * 20, done: false },
      { name: 'Huile d’olive (ml)', base: 20 + (effectiveSeed % 4) * 5, done: false },
      { name: 'Épices & Herbes (g)', base: 10 + (effectiveSeed % 3) * 4, done: false },
      { name: 'Garniture fraîche (g)', base: 90 + (effectiveSeed % 4) * 15, done: false },
    ]).slice(0, 3);
    return wrapAppShell({
      title,
      subtitle: `Carnet Cuisine · ${dishHint}`,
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
            <div style="font-size:16px;font-weight:900;color:var(--accent)" id="rServings">${startServings} personnes</div>
          </div>
          <div class="row">
            <button id="rMinus">−</button>
            <button class="btn-accent" id="rPlus">+</button>
          </div>
        </div>
        <div class="row">
          <input id="rIn" style="flex:1" placeholder="Ajouter un ingrédient (ex: tomates)..." maxlength="50" />
          <input id="rQty" type="number" value="100" style="width:68px" />
          <button class="btn-accent" id="rAdd">+</button>
        </div>
        <div class="r-list" id="rList"></div>
        <div class="r-card" style="padding:8px 10px">
          <span style="font-size:11px">⏱️ Minuteur cuisson : <b id="rTimer">10:00</b></span>
          <div class="row">
            <button class="btn-accent" id="rTimerBtn">Démarrer</button>
            <button id="rTimerReset">↺</button>
          </div>
        </div>
      `,
      scriptCode: `
        let servings = ${startServings};
        const baseServings = ${startServings};
        const ings = ${JSON.stringify(starterIngs)};
        let sec = ${timerSec}, iv = null, running = false;
        function render() {
          document.getElementById('rServings').textContent = servings + ' personne' + (servings > 1 ? 's' : '');
          const list = document.getElementById('rList'); list.innerHTML = '';
          ings.forEach((it) => {
            const d = document.createElement('div'); d.className = 'r-item' + (it.done ? ' checked' : '');
            const qty = Math.round((it.base * servings / baseServings) * 10) / 10;
            const left = document.createElement('span'); left.textContent = (it.done ? '✅ ' : '⬜ ') + it.name;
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
          ings.push({ name: n, base: Math.round((q * baseServings / servings) * 10) / 10, done: false });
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
        document.getElementById('rTimerReset').onclick = () => { clearInterval(iv); running = false; sec = ${timerSec}; document.getElementById('rTimerBtn').textContent = 'Démarrer'; playTap(420); drawTimer(); };
        render(); drawTimer();
      `,
    });
  }

  if (archetype === 'fitness_tracker') {
    const sportLabel = topics[0] || seedPick(['Sport', 'Cardio', 'Mobilité', 'Renforcement']);
    const defaultMin = seedPick([25, 30, 40, 45]);
    const starterLogs = seedRotate([
      { name: `Séance ${sportLabel}`, mins: 30 + (effectiveSeed % 4) * 5, date: 'Aujourd’hui' },
      { name: 'Échauffement actif', mins: 10 + (effectiveSeed % 3) * 5, date: 'Matin' },
      { name: 'Récupération & étirements', mins: 15, date: 'Hier' },
    ]).slice(0, 1 + (effectiveSeed % 2));
    return wrapAppShell({
      title,
      subtitle: `Journal Sport · ${sportLabel}`,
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
          <div class="f-stat"><b id="fSessions">0</b><span>Séances</span></div>
          <div class="f-stat"><b id="fMins">0 min</b><span>Durée tot.</span></div>
          <div class="f-stat"><b id="fChrono">00:00</b><span>Chrono</span></div>
        </div>
        <div class="row">
          <button class="btn-accent" style="flex:1" id="fStart">${escHtml(labels.start)} chrono</button>
          <button id="fResetChrono">${escHtml(labels.reset)}</button>
        </div>
        <div class="row">
          <input id="fName" style="flex:1" placeholder="Activité (ex: Sprint, Match, Gainage)..." maxlength="45" />
          <input id="fDur" type="number" value="${defaultMin}" style="width:62px" />
          <button class="btn-accent" id="fAdd">${escHtml(labels.add)}</button>
        </div>
        <div class="f-list" id="fList"></div>
      `,
      scriptCode: `
        const logs = ${JSON.stringify(starterLogs)};
        let elapsed = 0, iv = null, running = false;
        function renderLogs() {
          const list = document.getElementById('fList'); list.innerHTML = '';
          let tot = 0;
          logs.forEach((l, i) => {
            tot += l.mins;
            const r = document.createElement('div'); r.className = 'f-row';
            const left = document.createElement('span'); left.textContent = '🏃 ' + l.name + ' · ' + l.mins + ' min';
            const del = document.createElement('button'); del.textContent = '✕'; del.style.padding = '3px 7px';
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
      `,
    });
  }

  if (archetype === 'tally_tracker') {
    const metricLabel = topics[0] || 'Métrique';
    const [labelA, labelB] = topics.length >= 2
      ? [topics[0], topics[1]]
      : seedPick([['Catégorie A', 'Catégorie B'], ['Objectif 1', 'Objectif 2'], ['Option Pour', 'Option Contre'], ['Équipe Alpha', 'Équipe Bêta']]);
    const step = seedPick([1, 2, 5, 1]);
    return wrapAppShell({
      title,
      subtitle: `Suivi & Statistiques · ${metricLabel}`,
      accent,
      extraCss: `
        .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; flex: 1; }
        .col-card { background: rgba(0,0,0,0.4); border: 1px solid var(--border); border-radius: 14px; padding: 10px; display: flex; flex-direction: column; align-items: center; justify-content: space-between; }
        .t-val { font-size: 40px; font-weight: 900; font-variant-numeric: tabular-nums; color: var(--accent); }
      `,
      bodyHtml: `
        <div class="cols">
          <div class="col-card">
            <input id="tNameA" value="${escHtml(labelA)}" style="width:100%;text-align:center;font-weight:700" />
            <div class="t-val" id="tValA">0</div>
            <div class="row" style="width:100%">
              <button style="flex:1" id="subA">-${step}</button>
              <button class="btn-accent" style="flex:1" id="addA">+${step}</button>
            </div>
          </div>
          <div class="col-card">
            <input id="tNameB" value="${escHtml(labelB)}" style="width:100%;text-align:center;font-weight:700" />
            <div class="t-val" id="tValB">0</div>
            <div class="row" style="width:100%">
              <button style="flex:1" id="subB">-${step}</button>
              <button class="btn-accent" style="flex:1" id="addB">+${step}</button>
            </div>
          </div>
        </div>
        <div class="row" style="justify-content:space-between">
          <span style="font-size:11px;color:var(--muted)" id="tSummary">Total cumulé : 0</span>
          <button id="tReset">${escHtml(labels.reset)}</button>
        </div>
      `,
      scriptCode: `
        let a = 0, b = 0;
        const step = ${step};
        const va = document.getElementById('tValA'), vb = document.getElementById('tValB'), sum = document.getElementById('tSummary');
        const na = document.getElementById('tNameA'), nb = document.getElementById('tNameB');
        function render() {
          va.textContent = String(a); vb.textContent = String(b);
          const tot = a + b;
          const pctA = tot > 0 ? Math.round((a / tot) * 100) : 50;
          sum.textContent = 'Total : ' + tot + ' (' + (na.value || 'A') + ' ' + pctA + '%)';
        }
        document.getElementById('addA').onclick = () => { a += step; playTap(700); render(); };
        document.getElementById('subA').onclick = () => { a = Math.max(0, a - step); playTap(360); render(); };
        document.getElementById('addB').onclick = () => { b += step; playTap(740); render(); };
        document.getElementById('subB').onclick = () => { b = Math.max(0, b - step); playTap(360); render(); };
        document.getElementById('tReset').onclick = () => { a = 0; b = 0; playTap(480); render(); };
        na.oninput = render; nb.oninput = render;
        render();
      `,
    });
  }

  if (archetype === 'decision_picker') {
    const starterOptions = topics.length >= 2
      ? topics.slice(0, 4)
      : seedPick([
          ['Option A', 'Option B', 'Option C'],
          ['Choix Prioritaire', 'Alternative Rapide', 'Plan Créatif'],
          ['Matin', 'Après-midi', 'Soirée'],
          ['Idée #1', 'Idée #2', 'Idée #3', 'Idée #4'],
        ]);
    return wrapAppShell({
      title,
      subtitle: 'Outil de Sélection & Tirage',
      accent,
      extraCss: `
        .pick-res { padding: 14px; border-radius: 14px; background: rgba(0,0,0,0.45); border: 1px solid var(--border); text-align: center; font-size: 16px; font-weight: 900; color: var(--accent); }
        .pick-list { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 5px; }
        .pick-item { display: flex; justify-content: space-between; align-items: center; padding: 6px 10px; border-radius: 9px; background: rgba(255,255,255,0.05); border: 1px solid var(--border); font-size: 12px; }
      `,
      bodyHtml: `
        <div class="pick-res" id="pRes">Ajoute des éléments puis tire au sort</div>
        <div class="row">
          <input id="pIn" style="flex:1" placeholder="Ajouter une option / un nom..." maxlength="40" />
          <button class="btn-accent" id="pAdd">${escHtml(labels.add)}</button>
        </div>
        <div class="pick-list" id="pList"></div>
        <button class="btn-accent" id="pPick">🎲 Sélectionner un élément</button>
      `,
      scriptCode: `
        const items = ${JSON.stringify(starterOptions)};
        const listEl = document.getElementById('pList'), resEl = document.getElementById('pRes'), inp = document.getElementById('pIn');
        function draw() {
          listEl.innerHTML = '';
          items.forEach((txt, i) => {
            const row = document.createElement('div'); row.className = 'pick-item';
            const s = document.createElement('span'); s.textContent = (i + 1) + '. ' + txt;
            const del = document.createElement('button'); del.textContent = '✕'; del.style.padding = '3px 7px';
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
          resEl.textContent = '✓ Sélectionné : ' + chosen;
          playTap(780, 0.14);
        };
        draw();
      `,
    });
  }

  if (archetype === 'password_studio') {
    const startLen = seedPick([12, 16, 20, 24]);
    const defaultSym = (effectiveSeed % 2) === 0;
    return wrapAppShell({
      title,
      subtitle: 'Générateur Sécurisé',
      accent,
      extraCss: `
        .pw-box { padding: 14px; border-radius: 12px; background: #050811; border: 1px solid var(--border); font-family: monospace; font-size: 15px; font-weight: 800; color: var(--accent); word-break: break-all; text-align: center; }
        .opt-row { display: flex; align-items: center; justify-content: space-between; font-size: 12px; padding: 6px 8px; border-radius: 10px; background: rgba(255,255,255,0.04); }
      `,
      bodyHtml: `
        <div class="pw-box" id="pwOut">••••••••••••</div>
        <div class="opt-row">
          <span>Longueur : <b id="pwLenVal">${startLen}</b> · <b id="pwStrength" style="color:var(--accent)">Fort</b></span>
          <input type="range" id="pwLen" min="8" max="32" value="${startLen}" />
        </div>
        <label class="opt-row"><span>Majuscules (A-Z)</span><input type="checkbox" id="pwUp" checked /></label>
        <label class="opt-row"><span>Chiffres (0-9)</span><input type="checkbox" id="pwNum" checked /></label>
        <label class="opt-row"><span>Symboles (!@#$)</span><input type="checkbox" id="pwSym" ${defaultSym ? 'checked' : ''} /></label>
        <div class="row">
          <button style="flex:1" id="pwCopy">Copier</button>
          <button class="btn-accent" style="flex:1" id="pwGen">Générer</button>
        </div>
      `,
      scriptCode: `
        function gen() {
          const len = Number(document.getElementById('pwLen').value);
          document.getElementById('pwLenVal').textContent = String(len);
          let chars = 'abcdefghijkmnopqrstuvwxyz';
          let pool = 26;
          if (document.getElementById('pwUp').checked) { chars += 'ABCDEFGHJKLMNPQRSTUVWXYZ'; pool += 24; }
          if (document.getElementById('pwNum').checked) { chars += '23456789'; pool += 8; }
          if (document.getElementById('pwSym').checked) { chars += '!@#$%&*?'; pool += 8; }
          const bits = Math.round(len * Math.log2(pool));
          document.getElementById('pwStrength').textContent = bits >= 90 ? 'Ultra (' + bits + 'b)' : (bits >= 64 ? 'Fort (' + bits + 'b)' : 'Moyen (' + bits + 'b)');
          let res = '';
          for (let i = 0; i < len; i++) res += chars[Math.floor(Math.random() * chars.length)];
          document.getElementById('pwOut').textContent = res;
        }
        document.getElementById('pwGen').onclick = () => { playTap(680); gen(); };
        document.getElementById('pwLen').oninput = gen;
        ['pwUp','pwNum','pwSym'].forEach((id) => { document.getElementById(id).onchange = gen; });
        document.getElementById('pwCopy').onclick = () => {
          playTap(760);
          try { navigator.clipboard.writeText(document.getElementById('pwOut').textContent); } catch {}
          document.getElementById('pwCopy').textContent = '✓ Copié';
          setTimeout(() => { document.getElementById('pwCopy').textContent = 'Copier'; }, 1000);
        };
        gen();
      `,
    });
  }

  if (archetype === 'weather_planner') {
    const citySets = [
      [
        { name: 'Paris', c: 20 + (effectiveSeed % 5), desc: '☀️ Ensoleillé', wind: '14 km/h', hum: '52%', uv: 'Modéré' },
        { name: 'Lyon', c: 23 + (effectiveSeed % 4), desc: '⛅ Éclaircies', wind: '18 km/h', hum: '46%', uv: 'Élevé' },
        { name: 'Tokyo', c: 18 + (effectiveSeed % 6), desc: '🌧️ Averse fine', wind: '22 km/h', hum: '74%', uv: 'Faible' },
      ],
      [
        { name: 'Marseille', c: 25 + (effectiveSeed % 4), desc: '☀️ Ciel azur', wind: '24 km/h', hum: '44%', uv: 'Élevé' },
        { name: 'Montréal', c: 12 + (effectiveSeed % 7), desc: '🌤️ Brise fraîche', wind: '19 km/h', hum: '58%', uv: 'Modéré' },
        { name: 'Reykjavik', c: 7 + (effectiveSeed % 5), desc: '💨 Nuageux', wind: '31 km/h', hum: '69%', uv: 'Faible' },
      ],
      [
        { name: 'Bordeaux', c: 22 + (effectiveSeed % 4), desc: '🌤️ Doux', wind: '15 km/h', hum: '55%', uv: 'Modéré' },
        { name: 'Lisbonne', c: 26 + (effectiveSeed % 4), desc: '☀️ Grand soleil', wind: '20 km/h', hum: '48%', uv: 'Très élevé' },
        { name: 'Séoul', c: 19 + (effectiveSeed % 5), desc: '⛅ Voilé', wind: '12 km/h', hum: '61%', uv: 'Modéré' },
      ],
    ];
    const pickedCities = seedPick(citySets);
    const cityMap: Record<string, { c: number; desc: string; wind: string; hum: string; uv: string }> = {};
    pickedCities.forEach((item) => { cityMap[item.name] = item; });
    const firstCity = pickedCities[0];
    return wrapAppShell({
      title,
      subtitle: 'Station Météo Interactive',
      accent,
      extraCss: `
        .w-hero { padding: 14px; border-radius: 14px; background: linear-gradient(135deg, ${accent}2e, ${secondaryAccent}1e); border: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center; }
        .w-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
        .w-cell { padding: 8px; border-radius: 10px; background: rgba(255,255,255,0.05); text-align: center; font-size: 11px; }
      `,
      bodyHtml: `
        <div class="row">
          ${pickedCities.map((ct, idx) => `<button class="${idx === 0 ? 'btn-accent' : ''}" style="flex:1" data-city="${escHtml(ct.name)}">${escHtml(ct.name)}</button>`).join('')}
        </div>
        <div class="w-hero">
          <div>
            <div style="font-size:18px;font-weight:900" id="wCity">${escHtml(firstCity.name)}</div>
            <div style="font-size:11px;color:var(--muted)" id="wDesc">${escHtml(firstCity.desc)}</div>
          </div>
          <div style="font-size:32px;font-weight:900;color:var(--accent)" id="wTemp">${firstCity.c}°C</div>
        </div>
        <div class="w-grid">
          <div class="w-cell"><div style="color:var(--muted)">Vent</div><b id="wWind">${escHtml(firstCity.wind)}</b></div>
          <div class="w-cell"><div style="color:var(--muted)">Humidité</div><b id="wHum">${escHtml(firstCity.hum)}</b></div>
          <div class="w-cell"><div style="color:var(--muted)">UV</div><b id="wUv">${escHtml(firstCity.uv)}</b></div>
        </div>
        <button id="wUnit">Basculer °C / °F</button>
      `,
      scriptCode: `
        const cities = ${JSON.stringify(cityMap)};
        let cur = ${JSON.stringify(firstCity.name)}, isF = false;
        function draw() {
          const d = cities[cur];
          document.getElementById('wCity').textContent = cur;
          document.getElementById('wDesc').textContent = d.desc;
          document.getElementById('wTemp').textContent = isF ? Math.round(d.c * 9 / 5 + 32) + '°F' : d.c + '°C';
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
      `,
    });
  }

  if (archetype === 'palette_studio') {
    const gradAngle = seedPick([90, 135, 45, 180]);
    const initialSwatches = seedRotate([accent, secondaryAccent, '#38bdf8', '#f472b6', '#facc15', '#34d399']).slice(0, 4);
    return wrapAppShell({
      title,
      subtitle: 'Studio Couleurs & Dégradés',
      accent,
      extraCss: `
        .sw-list { flex: 1; display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; }
        .sw-card { border-radius: 12px; border: 1px solid var(--border); padding: 10px; display: flex; flex-direction: column; justify-content: flex-end; min-height: 62px; cursor: pointer; }
        .sw-hex { font-family: monospace; font-size: 11px; font-weight: 800; background: rgba(0,0,0,0.62); padding: 2px 6px; border-radius: 6px; width: fit-content; }
      `,
      bodyHtml: `
        <div id="gradPrev" style="height:36px;border-radius:10px;border:1px solid var(--border)"></div>
        <div class="sw-list" id="swList"></div>
        <button class="btn-accent" id="swGen">✨ Nouvelle Palette</button>
      `,
      scriptCode: `
        const list = document.getElementById('swList'), gp = document.getElementById('gradPrev');
        let firstBuild = true;
        function rndHex() { return '#' + Math.floor(Math.random()*16777215).toString(16).padStart(6, '0'); }
        function build() {
          const cols = firstBuild ? ${JSON.stringify(initialSwatches)} : [rndHex(), rndHex(), rndHex(), rndHex()];
          firstBuild = false;
          gp.style.background = 'linear-gradient(${gradAngle}deg,' + cols.join(',') + ')';
          list.innerHTML = '';
          cols.forEach((hex) => {
            const d = document.createElement('div'); d.className = 'sw-card'; d.style.background = hex;
            const s = document.createElement('span'); s.className = 'sw-hex'; s.textContent = hex.toUpperCase();
            d.appendChild(s);
            d.onclick = () => {
              playTap(740);
              try { navigator.clipboard.writeText(hex); } catch {}
              s.textContent = '✓ ' + hex.toUpperCase();
            };
            list.appendChild(d);
          });
        }
        document.getElementById('swGen').onclick = () => { playTap(620); build(); };
        build();
      `,
    });
  }

  if (archetype === 'calculator_pro') {
    const calcVariant = effectiveSeed % 3;
    const keys = calcVariant === 1
      ? ['C','⌫','%','/','7','8','9','*','4','5','6','-','1','2','3','+','0','.','**','=']
      : calcVariant === 2
      ? ['C','(',')','/','7','8','9','*','4','5','6','-','1','2','3','+','00','0','.','=']
      : ['C','(',')','/','7','8','9','*','4','5','6','-','1','2','3','+','0','.','%','='];
    const subTag = calcVariant === 1 ? 'Scientifique Express' : calcVariant === 2 ? 'Mode Comptable' : 'Calculatrice Pro';
    return wrapAppShell({
      title,
      subtitle: subTag,
      accent,
      extraCss: `
        .calc-screen { background: #050811; border: 1px solid var(--border); border-radius: 12px; padding: 10px 12px; text-align: right; }
        .calc-expr { font-size: 11px; color: var(--muted); min-height: 15px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .calc-val { font-size: 24px; font-weight: 800; color: #fff; font-variant-numeric: tabular-nums; overflow: hidden; text-overflow: ellipsis; }
        .calc-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; flex: 1; }
        .calc-grid button { font-size: 15px; padding: 0; min-height: 36px; display: flex; align-items: center; justify-content: center; }
        .op { background: ${accent}2b; color: ${accent}; }
      `,
      bodyHtml: `
        <div class="calc-screen">
          <div class="calc-expr" id="cExpr"></div>
          <div class="calc-val" id="cVal">0</div>
        </div>
        <div class="calc-grid" id="cKeys"></div>
      `,
      scriptCode: `
        const keys = ${JSON.stringify(keys)};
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
          b.textContent = k === '**' ? '^2' : k;
          if ('/*-+%=⌫'.includes(k) || k === '**') b.className = k === '=' ? 'btn-accent' : 'op';
          b.onclick = () => {
            playTap(k === '=' ? 760 : 480);
            if (k === 'C') { expr = ''; exprEl.textContent = ''; valEl.textContent = '0'; return; }
            if (k === '⌫') { expr = expr.slice(0, -1); valEl.textContent = expr || '0'; return; }
            if (k === '=') {
              const out = safeEval(expr);
              exprEl.textContent = expr;
              valEl.textContent = out;
              expr = out === 'Erreur' ? '' : out;
              return;
            }
            expr += k === '**' ? '**2' : k;
            valEl.textContent = expr;
          };
          grid.appendChild(b);
        });
      `,
    });
  }

  if (archetype === 'pomodoro_timer') {
    const focusSets = [
      [{ m: 25, l: 'Focus 25m' }, { m: 5, l: 'Pause 5m' }, { m: 15, l: 'Long 15m' }],
      [{ m: 30, l: 'Sprint 30m' }, { m: 7, l: 'Souffle 7m' }, { m: 20, l: 'Repos 20m' }],
      [{ m: 45, l: 'Deep 45m' }, { m: 10, l: 'Pause 10m' }, { m: 15, l: 'Récup 15m' }],
      [{ m: 20, l: 'Express 20m' }, { m: 5, l: 'Micro 5m' }, { m: 10, l: 'Long 10m' }],
    ];
    const preset = seedPick(focusSets);
    const firstMin = preset[0].m;
    return wrapAppShell({
      title,
      subtitle: 'Minuteur Focus',
      accent,
      extraCss: `
        .timer-ring { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; }
        .timer-time { font-size: 46px; font-weight: 900; font-variant-numeric: tabular-nums; letter-spacing: 0.04em; color: #fff; }
        .mode-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; width: 100%; }
      `,
      bodyHtml: `
        <div class="mode-row">
          ${preset.map((p, idx) => `<button class="${idx === 0 ? 'btn-accent' : ''}" data-min="${p.m}">${p.l}</button>`).join('')}
        </div>
        <div class="timer-ring">
          <div class="timer-time" id="tDisplay">${String(firstMin).padStart(2, '0')}:00</div>
          <div style="font-size:11px;color:var(--muted)" id="tSessions">Sessions terminées : 0</div>
        </div>
        <div class="row">
          <button class="btn-accent" style="flex:1" id="tToggle">${escHtml(labels.start)}</button>
          <button id="tReset">${escHtml(labels.reset)}</button>
        </div>
      `,
      scriptCode: `
        let totalSec = ${firstMin} * 60, left = ${firstMin} * 60, running = false, iv = null, done = 0;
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
                sessEl.textContent = 'Sessions terminées : ' + done;
                toggleBtn.textContent = '${escHtml(labels.start)}';
                playTap(880, 0.25);
              }
            }, 1000);
          }
        };
        document.getElementById('tReset').onclick = () => {
          playTap(420); clearInterval(iv); running = false; left = totalSec; toggleBtn.textContent = '${escHtml(labels.start)}'; render();
        };
      `,
    });
  }

  if (archetype === 'todo_planner' || archetype === 'habit_tracker') {
    const isHabit = archetype === 'habit_tracker';
    const habitPool = [
      { text: topics[0] ? `${topics[0]} — objectif quotidien` : 'Boire 1.5L d’eau', done: false },
      { text: topics[1] ? `Routine : ${topics[1]}` : '20 min de mouvement', done: false },
      { text: '15 min de lecture ciblée', done: false },
      { text: 'Bilan calme du soir', done: false },
    ];
    const todoPool = [
      { text: topics[0] ? `Planifier : ${topics[0]}` : 'Organiser mes priorités', done: false },
      { text: topics[1] ? `Préparer : ${topics[1]}` : 'Finaliser les détails', done: false },
      { text: 'Valider les étapes clés', done: false },
      { text: 'Classer les notes importantes', done: false },
    ];
    const starterItems = seedRotate(isHabit ? habitPool : todoPool).slice(0, 2 + (effectiveSeed % 2));
    return wrapAppShell({
      title,
      subtitle: isHabit ? 'Suivi d’Habitudes' : 'Planificateur & Tâches',
      accent,
      extraCss: `
        .item-list { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; }
        .todo-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px; border-radius: 10px; background: rgba(255,255,255,0.05); border: 1px solid var(--border); font-size: 12px; }
        .todo-row.done span { text-decoration: line-through; color: var(--muted); }
      `,
      bodyHtml: `
        <div class="row">
          <input id="todoIn" style="flex:1" placeholder="${isHabit ? 'Nouvelle habitude...' : 'Ajouter une tâche...'}" maxlength="80" />
          <button class="btn-accent" id="todoAdd">${escHtml(labels.add)}</button>
        </div>
        <div style="font-size:11px;color:var(--muted)" id="todoCount">0 / 0</div>
        <div class="item-list" id="todoList"></div>
      `,
      scriptCode: `
        const items = ${JSON.stringify(starterItems)};
        const listEl = document.getElementById('todoList');
        const countEl = document.getElementById('todoCount');
        const inputEl = document.getElementById('todoIn');
        function draw() {
          listEl.innerHTML = '';
          const doneCount = items.filter((i) => i.done).length;
          countEl.textContent = doneCount + ' / ' + items.length + ' complété(s)';
          items.forEach((it, idx) => {
            const row = document.createElement('div');
            row.className = 'todo-row' + (it.done ? ' done' : '');
            const left = document.createElement('div');
            left.className = 'row'; left.style.flex = '1'; left.style.cursor = 'pointer';
            left.innerHTML = '<b>' + (it.done ? '✅' : '⬜') + '</b><span></span>';
            left.querySelector('span').textContent = it.text;
            left.onclick = () => { playTap(it.done ? 420 : 720); it.done = !it.done; draw(); };
            const del = document.createElement('button');
            del.textContent = '✕'; del.style.padding = '4px 8px';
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
      `,
    });
  }

  if (archetype === 'budget_tracker') {
    const budgetHint = topics[0] || 'Budget initial';
    const baseAmt = seedPick([120, 150, 200, 320, 450]);
    const starterTxs = (effectiveSeed % 2 === 0)
      ? [{ desc: budgetHint, amt: baseAmt }]
      : [{ desc: budgetHint, amt: baseAmt }, { desc: 'Courses / Matériel', amt: -(20 + (effectiveSeed % 4) * 10) }];
    return wrapAppShell({
      title,
      subtitle: 'Gestion Budget',
      accent,
      extraCss: `
        .bal-box { padding: 10px; border-radius: 12px; background: rgba(0,0,0,0.35); border: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center; }
        .tx-list { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 5px; }
        .tx { display: flex; justify-content: space-between; padding: 7px 10px; border-radius: 9px; background: rgba(255,255,255,0.04); font-size: 12px; }
      `,
      bodyHtml: `
        <div class="bal-box">
          <div><div style="font-size:10px;color:var(--muted)">Solde Actuel</div><div style="font-size:20px;font-weight:900" id="balVal">0 €</div></div>
          <div style="text-align:right;font-size:11px"><div style="color:#34d399" id="incVal">+0 €</div><div style="color:#fb7185" id="expVal">-0 €</div></div>
        </div>
        <div class="row">
          <input id="txDesc" style="flex:1" placeholder="Libellé..." />
          <input id="txAmt" type="number" style="width:74px" placeholder="€" />
        </div>
        <div class="row">
          <button class="btn-accent" style="flex:1" id="btnInc">+ Revenu</button>
          <button style="flex:1;background:rgba(244,63,94,0.22);color:#fda4af" id="btnExp">- Dépense</button>
        </div>
        <div class="tx-list" id="txList"></div>
      `,
      scriptCode: `
        const txs = ${JSON.stringify(starterTxs)};
        function render() {
          let inc = 0, exp = 0;
          const list = document.getElementById('txList'); list.innerHTML = '';
          txs.forEach((t, i) => {
            if (t.amt >= 0) inc += t.amt; else exp += Math.abs(t.amt);
            const d = document.createElement('div'); d.className = 'tx';
            const s1 = document.createElement('span'); s1.textContent = t.desc;
            const s2 = document.createElement('b'); s2.textContent = (t.amt >= 0 ? '+' : '') + t.amt + ' €';
            s2.style.color = t.amt >= 0 ? '#34d399' : '#fb7185';
            d.append(s1, s2);
            d.onclick = () => { if (txs.length > 1) { txs.splice(i, 1); playTap(360); render(); } };
            list.appendChild(d);
          });
          document.getElementById('balVal').textContent = (inc - exp).toFixed(2) + ' €';
          document.getElementById('incVal').textContent = '+' + inc.toFixed(0) + ' €';
          document.getElementById('expVal').textContent = '-' + exp.toFixed(0) + ' €';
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
      `,
    });
  }

  if (archetype === 'unit_converter') {
    const convOptions = seedRotate([
      { v: 'temp', label: 'Température (°C ↔ °F)', def: 20 },
      { v: 'dist', label: 'Distance (km ↔ miles)', def: 10 },
      { v: 'mass', label: 'Masse (kg ↔ lbs)', def: 65 },
      { v: 'cur', label: 'Devise (EUR ↔ USD)', def: 100 },
    ]);
    const firstOpt = convOptions[0];
    return wrapAppShell({
      title,
      subtitle: 'Convertisseur Universel',
      accent,
      bodyHtml: `
        <select id="convCat">
          ${convOptions.map((o) => `<option value="${o.v}">${o.label}</option>`).join('')}
        </select>
        <div class="row">
          <input id="convIn" type="number" value="${firstOpt.def}" style="flex:1;font-size:18px;font-weight:800" />
          <span id="unitA" class="pill-badge"></span>
        </div>
        <div style="text-align:center;font-size:16px">⇅</div>
        <div class="row" style="padding:12px;border-radius:12px;background:rgba(0,0,0,0.4);border:1px solid var(--border);justify-content:space-between">
          <span id="convOut" style="font-size:22px;font-weight:900;color:var(--accent)">0.00</span>
          <span id="unitB" class="pill-badge"></span>
        </div>
        <button class="btn-accent" id="convSwap">Inverser</button>
      `,
      scriptCode: `
        let rev = false;
        const cat = document.getElementById('convCat'), inp = document.getElementById('convIn');
        const uA = document.getElementById('unitA'), uB = document.getElementById('unitB'), out = document.getElementById('convOut');
        const map = {
          temp: ['°C', '°F', (v) => v * 9/5 + 32, (v) => (v - 32) * 5/9],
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
      `,
    });
  }

  if (archetype === 'sketch_pad') {
    const brushSizes = [3, 4, 6, 8];
    const startBrush = seedPick(brushSizes);
    const padColors = seedRotate([accent, secondaryAccent, '#f43f5e', '#facc15', '#10b981', '#ffffff']).slice(0, 5);
    return wrapAppShell({
      title,
      subtitle: 'Studio Dessin Libre',
      accent,
      extraCss: `canvas { width: 100%; flex: 1; background: #050811; border-radius: 12px; border: 1px solid var(--border); touch-action: none; cursor: crosshair; }`,
      bodyHtml: `
        <div class="row" style="justify-content:space-between">
          <div class="row" id="pal"></div>
          <div class="row">
            <button id="brushBtn">${startBrush}px</button>
            <button id="clrPad">${escHtml(labels.clear)}</button>
          </div>
        </div>
        <canvas id="pad" width="320" height="240"></canvas>
      `,
      scriptCode: `
        const c = document.getElementById('pad'), ctx = c.getContext('2d');
        const colors = ${JSON.stringify(padColors)};
        let col = colors[0], drawing = false, bSize = ${startBrush};
        const sizes = [3, 5, 8, 12];
        document.getElementById('brushBtn').onclick = () => {
          bSize = sizes[(sizes.indexOf(bSize) + 1) % sizes.length];
          document.getElementById('brushBtn').textContent = bSize + 'px';
          playTap(540);
        };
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
        c.onpointermove = (e) => { if (!drawing) return; const p = pt(e); ctx.strokeStyle = col; ctx.lineWidth = bSize; ctx.lineCap = 'round'; ctx.lineTo(p.x, p.y); ctx.stroke(); };
        window.onpointerup = () => { drawing = false; };
        document.getElementById('clrPad').onclick = () => { ctx.clearRect(0, 0, c.width, c.height); playTap(360); };
      `,
    });
  }

  if (archetype === 'beat_synth') {
    const bankSets = [
      {
        sub: 'Kit Electro & Gamme Majeure',
        notes: [
          ['Kick', 110], ['Snare', 220], ['Hi-Hat', 740],
          ['Do 4', 261.6], ['Ré 4', 293.7], ['Mi 4', 329.6],
          ['Sol 4', 392.0], ['La 4', 440.0], ['Do 5', 523.2],
        ],
      },
      {
        sub: 'Kit Lo-Fi & Pentatonique',
        notes: [
          ['Sub 808', 82], ['Rim', 480], ['Clap', 340],
          ['La 3', 220.0], ['Do 4', 261.6], ['Ré 4', 293.7],
          ['Mi 4', 329.6], ['Sol 4', 392.0], ['La 4', 440.0],
        ],
      },
      {
        sub: 'Kit Synthwave & Basse',
        notes: [
          ['Punch', 98], ['Laser', 660], ['Zap', 880],
          ['Fa 3', 174.6], ['Sol 3', 196.0], ['La# 3', 233.1],
          ['Do 4', 261.6], ['Ré 4', 293.7], ['Fa 4', 349.2],
        ],
      },
    ];
    const bank = seedPick(bankSets);
    return wrapAppShell({
      title,
      subtitle: bank.sub,
      accent,
      extraCss: `.pad-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; flex: 1; } .pad-btn { font-size: 13px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; background: rgba(255,255,255,0.06); }`,
      bodyHtml: `<div class="pad-grid" id="padGrid"></div>`,
      scriptCode: `
        const notes = ${JSON.stringify(bank.notes)};
        const grid = document.getElementById('padGrid');
        notes.forEach(([name, freq]) => {
          const b = document.createElement('button'); b.className = 'pad-btn';
          b.innerHTML = '<span>🔊</span><b>' + name + '</b>';
          b.onpointerdown = () => { playTap(freq, 0.14); b.style.borderColor = 'var(--accent)'; setTimeout(() => b.style.borderColor = '', 140); };
          grid.appendChild(b);
        });
      `,
    });
  }

  if (archetype === 'flashcards_study') {
    const topicHint = topics[0] || 'Révision';
    const deckCards = topics.length > 0
      ? seedRotate([
          { q: `Définition clé : ${topics[0]}`, a: `Notions essentielles sur ${topics.join(', ')}`, ok: false },
          { q: `Point pratique : ${topics[1] || topics[0]}`, a: `Application concrète de ${topics[1] || topics[0]}`, ok: false },
          { q: `Astuce mémo : ${topics[0]}`, a: 'Ajoute tes propres fiches avec + ci-dessous', ok: false },
        ])
      : seedRotate([
          { q: 'Quelle est la vitesse de la lumière ?', a: '≈ 299 792 km/s', ok: false },
          { q: 'Capitale du Japon ?', a: 'Tokyo', ok: false },
          { q: 'Formule chimique de l’eau ?', a: 'H₂O', ok: false },
          { q: 'Plus grand océan sur Terre ?', a: 'Océan Pacifique', ok: false },
          { q: 'Planète la plus proche du Soleil ?', a: 'Mercure', ok: false },
        ]).slice(0, 3);
    return wrapAppShell({
      title,
      subtitle: `Fiches de Révision · ${topicHint}`,
      accent,
      extraCss: `.fcard { flex: 1; border-radius: 14px; border: 1px solid var(--border); background: rgba(0,0,0,0.4); display: flex; align-items: center; justify-content: center; text-align: center; padding: 16px; cursor: pointer; font-size: 15px; font-weight: 800; line-height: 1.4; }`,
      bodyHtml: `
        <div class="row" style="justify-content:space-between;font-size:11px;color:var(--muted)">
          <span id="fProg">Fiche 1 / ${deckCards.length}</span>
          <span id="fKnown" style="color:var(--accent);font-weight:800">0 maîtrisée(s)</span>
        </div>
        <div class="fcard" id="fCard">Clique pour voir la réponse</div>
        <div class="row">
          <button style="flex:1" id="fPrev">◀ Précédente</button>
          <button style="flex:1;background:rgba(16,185,129,0.22);color:#6ee7b7" id="fMaster">✓ Maîtrisée</button>
          <button class="btn-accent" style="flex:1" id="fNext">Suivante ▶</button>
        </div>
        <div class="row">
          <input id="fQ" style="flex:1" placeholder="Question / Notion..." />
          <input id="fA" style="flex:1" placeholder="Réponse..." />
          <button class="btn-accent" id="fAdd">+</button>
        </div>
      `,
      scriptCode: `
        const cards = ${JSON.stringify(deckCards)};
        let idx = 0, flipped = false;
        const card = document.getElementById('fCard'), prog = document.getElementById('fProg'), known = document.getElementById('fKnown');
        function draw() {
          prog.textContent = 'Fiche ' + (idx + 1) + ' / ' + cards.length;
          known.textContent = cards.filter((c) => c.ok).length + ' maîtrisée(s)';
          card.textContent = (flipped ? '💡 ' + cards[idx].a : '📘 ' + cards[idx].q);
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
      `,
    });
  }

  if (archetype === 'clock_world') {
    const zonePool = [
      ['Paris', 'Europe/Paris'],
      ['New York', 'America/New_York'],
      ['Tokyo', 'Asia/Tokyo'],
      ['Londres', 'Europe/London'],
      ['Montréal', 'America/Toronto'],
      ['Sydney', 'Australia/Sydney'],
      ['Dubaï', 'Asia/Dubai'],
    ];
    const pickedZones = seedRotate(zonePool).slice(0, 3);
    return wrapAppShell({
      title,
      subtitle: 'Horloge & Fuseaux',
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
        const zones = ${JSON.stringify(pickedZones)};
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
      `,
    });
  }

  if (archetype === 'notes_editor') {
    const starterTabName = topics[0] || seedPick(['Note 1', 'Idées', 'Brouillon', 'Mémo']);
    const starterNotes = (effectiveSeed % 2 === 0)
      ? [{ title: starterTabName, body: '' }]
      : [{ title: starterTabName, body: '' }, { title: 'Checklist', body: '' }];
    return wrapAppShell({
      title,
      subtitle: 'Bloc-Notes & Fiches',
      accent,
      extraCss: `
        .n-tabs { display: flex; gap: 4px; overflow-x: auto; }
        .n-tab { padding: 5px 9px; border-radius: 8px; font-size: 11px; white-space: nowrap; }
        textarea { flex: 1; resize: none; width: 100%; line-height: 1.5; }
      `,
      bodyHtml: `
        <div class="n-tabs" id="nTabs"></div>
        <div class="row" style="justify-content:space-between">
          <span style="font-size:11px;color:var(--muted)" id="nStats">0 mot(s) · 0 car.</span>
          <div class="row">
            <button id="nAdd">+ Note</button>
            <button id="nClear">${escHtml(labels.clear)}</button>
            <button class="btn-accent" id="nCopy">Copier</button>
          </div>
        </div>
        <textarea id="nArea" placeholder="Écris ta note ici..."></textarea>
      `,
      scriptCode: `
        const notes = ${JSON.stringify(starterNotes)};
        let active = 0;
        const tabs = document.getElementById('nTabs'), area = document.getElementById('nArea'), stats = document.getElementById('nStats');
        function updateStats() {
          const txt = area.value.trim();
          const words = txt ? txt.split(/\\s+/).length : 0;
          stats.textContent = words + ' mot(s) · ' + area.value.length + ' car.';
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
          document.getElementById('nCopy').textContent = '✓';
          setTimeout(() => { document.getElementById('nCopy').textContent = 'Copier'; }, 1000);
        };
        drawTabs(); updateStats();
      `,
    });
  }

  // custom_utility -> 4 Distinct Interactive Web App Workspaces driven by semantic concept + seed (ZERO game mechanics)
  const conceptApp = synthesizeBizarreConcept(prompt, effectiveSeed);
  const topicName = topics[0] ? topics[0].charAt(0).toUpperCase() + topics[0].slice(1) : conceptApp.heroLabel;
  const subTopic = topics[1] ? topics[1].charAt(0).toUpperCase() + topics[1].slice(1) : conceptApp.enemyLabel;
  const wsKind = conceptApp.appWorkspaceKind;

  if (wsKind === 'interactive_simulator') {
    const valA = 45 + (effectiveSeed % 35);
    const valB = 20 + ((effectiveSeed >> 2) % 50);
    return wrapAppShell({
      title,
      subtitle: `${conceptApp.heroEmoji} Simulateur ${topicName}`,
      accent,
      extraCss: `
        .sim-card { padding: 11px; border-radius: 12px; background: rgba(0,0,0,0.42); border: 1px solid var(--border); display: flex; flex-direction: column; gap: 6px; }
        .sim-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
        .sim-log { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 5px; font-size: 11px; }
        .sim-entry { padding: 6px 9px; border-radius: 8px; background: rgba(255,255,255,0.05); border: 1px solid var(--border); display: flex; justify-content: space-between; }
      `,
      bodyHtml: `
        <div class="sim-card">
          <div class="sim-row">
            <div>
              <div style="font-size:10px;color:var(--muted)">Indice ${escHtml(topicName)} × ${escHtml(subTopic)}</div>
              <div style="font-size:26px;font-weight:900;color:var(--accent)" id="simScore">0%</div>
            </div>
            <svg width="72" height="72" viewBox="0 0 80 80">
              <circle cx="40" cy="40" r="32" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="8"/>
              <circle id="simArc" cx="40" cy="40" r="32" fill="none" stroke="${accent}" stroke-width="8" stroke-linecap="round" stroke-dasharray="201" stroke-dashoffset="100" transform="rotate(-90 40 40)"/>
              <text x="40" y="45" text-anchor="middle" font-size="18">${conceptApp.heroEmoji}</text>
            </svg>
          </div>
          <div style="font-size:11px;color:#e2e8f0" id="simVerdict">Équilibre nominal</div>
        </div>
        <div class="sim-card">
          <div class="sim-row"><span style="font-size:11px">Intensité ${escHtml(topicName)}</span><b id="sLblA" style="font-size:12px">${valA}</b></div>
          <input id="sRngA" type="range" min="0" max="100" value="${valA}" style="width:100%" />
          <div class="sim-row"><span style="font-size:11px">Facteur ${escHtml(subTopic)}</span><b id="sLblB" style="font-size:12px">${valB}</b></div>
          <input id="sRngB" type="range" min="0" max="100" value="${valB}" style="width:100%" />
        </div>
        <div class="row">
          <button class="btn-accent" id="simSnap" style="flex:1">📌 Enregistrer mesure</button>
          <button id="simRand">🎲 Aléatoire</button>
        </div>
        <div class="sim-log" id="simLog"></div>
      `,
      scriptCode: `
        const rA = document.getElementById('sRngA'), rB = document.getElementById('sRngB');
        const logs = [];
        function recalc() {
          const a = Number(rA.value), b = Number(rB.value);
          document.getElementById('sLblA').textContent = String(a);
          document.getElementById('sLblB').textContent = String(b);
          const pct = Math.min(100, Math.round(a * 0.58 + b * 0.42));
          document.getElementById('simScore').textContent = pct + '%';
          document.getElementById('simArc').setAttribute('stroke-dashoffset', String(201 - (201 * pct) / 100));
          document.getElementById('simVerdict').textContent = pct >= 75 ? '${conceptApp.bonusEmoji} Rendement maximal détecté' : pct >= 45 ? '${conceptApp.heroEmoji} Zone stable' : '⚠️ Sous-régime actif';
        }
        rA.oninput = recalc; rB.oninput = recalc;
        document.getElementById('simRand').onclick = () => {
          rA.value = String(Math.floor(Math.random() * 101));
          rB.value = String(Math.floor(Math.random() * 101));
          playTap(640); recalc();
        };
        document.getElementById('simSnap').onclick = () => {
          playTap(720);
          logs.unshift({ a: rA.value, b: rB.value, res: document.getElementById('simScore').textContent });
          const box = document.getElementById('simLog'); box.innerHTML = '';
          logs.slice(0, 6).forEach((l) => {
            const d = document.createElement('div'); d.className = 'sim-entry';
            d.innerHTML = '<span>${conceptApp.heroEmoji} ' + l.a + ' / ' + l.b + '</span><b>' + l.res + '</b>';
            box.appendChild(d);
          });
        };
        recalc();
      `,
    });
  }

  if (wsKind === 'kanban_workflow') {
    const starterCards = [
      { txt: `${conceptApp.heroEmoji} Préparer ${topicName}`, col: 0 },
      { txt: `${conceptApp.bonusEmoji} Calibration ${subTopic}`, col: 1 },
      { txt: `✨ Validation ${conceptApp.worldLabel}`, col: 2 },
    ];
    return wrapAppShell({
      title,
      subtitle: `${conceptApp.heroEmoji} Tableau Flux · ${topicName}`,
      accent,
      extraCss: `
        .kb-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; flex: 1; min-height: 0; }
        .kb-col { background: rgba(0,0,0,0.36); border: 1px solid var(--border); border-radius: 10px; padding: 6px; display: flex; flex-direction: column; gap: 5px; overflow-y: auto; }
        .kb-head { font-size: 10px; font-weight: 800; color: var(--accent); text-transform: uppercase; text-align: center; }
        .kb-card { padding: 6px; border-radius: 8px; background: rgba(255,255,255,0.06); border: 1px solid var(--border); font-size: 11px; cursor: pointer; }
      `,
      bodyHtml: `
        <div class="row">
          <input id="kbIn" style="flex:1" placeholder="Nouvelle carte ${escHtml(topicName)}..." maxlength="50" />
          <button class="btn-accent" id="kbAdd">+</button>
        </div>
        <div style="font-size:10px;color:var(--muted)" id="kbStats">Progression : 33%</div>
        <div class="kb-grid">
          <div class="kb-col"><div class="kb-head">À faire</div><div id="kb0" style="display:flex;flex-direction:column;gap:4px"></div></div>
          <div class="kb-col"><div class="kb-head">En cours</div><div id="kb1" style="display:flex;flex-direction:column;gap:4px"></div></div>
          <div class="kb-col"><div class="kb-head">Terminé</div><div id="kb2" style="display:flex;flex-direction:column;gap:4px"></div></div>
        </div>
      `,
      scriptCode: `
        const cards = ${JSON.stringify(starterCards)};
        function renderKb() {
          [0, 1, 2].forEach((c) => { document.getElementById('kb' + c).innerHTML = ''; });
          let done = 0;
          cards.forEach((it, idx) => {
            if (it.col === 2) done++;
            const el = document.createElement('div');
            el.className = 'kb-card';
            el.textContent = it.txt;
            el.title = 'Cliquer pour avancer';
            el.onclick = () => { it.col = (it.col + 1) % 3; playTap(580 + it.col * 90); renderKb(); };
            document.getElementById('kb' + it.col).appendChild(el);
          });
          const pct = cards.length ? Math.round((done / cards.length) * 100) : 0;
          document.getElementById('kbStats').textContent = 'Progression : ' + pct + '% · Cliquer une carte pour la déplacer';
        }
        document.getElementById('kbAdd').onclick = () => {
          const v = document.getElementById('kbIn').value.trim(); if (!v) return;
          cards.unshift({ txt: '${conceptApp.heroEmoji} ' + v, col: 0 });
          document.getElementById('kbIn').value = ''; playTap(700); renderKb();
        };
        document.getElementById('kbIn').onkeydown = (e) => { if (e.key === 'Enter') document.getElementById('kbAdd').click(); };
        renderKb();
      `,
    });
  }

  if (wsKind === 'matrix_generator') {
    const slotPools = [
      [topicName, conceptApp.heroLabel, subTopic, 'Quantique', 'Solaire'],
      ['Turbo', 'Inversé', 'Étoilé', 'Fluorescent', 'Hyper-Dense'],
      [conceptApp.bonusEmoji, conceptApp.heroEmoji, conceptApp.weaponEmoji, '✨', '🔮'],
    ];
    return wrapAppShell({
      title,
      subtitle: `${conceptApp.heroEmoji} Synthétiseur · ${topicName}`,
      accent,
      extraCss: `
        .mx-box { padding: 12px; border-radius: 12px; background: rgba(0,0,0,0.44); border: 1px solid var(--border); display: flex; flex-direction: column; gap: 8px; align-items: center; text-align: center; }
        .mx-combo { font-size: 16px; font-weight: 900; color: #fff; }
        .mx-hist { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 5px; }
        .mx-item { padding: 7px 10px; border-radius: 9px; background: rgba(255,255,255,0.05); border: 1px solid var(--border); font-size: 11px; display: flex; justify-content: space-between; }
      `,
      bodyHtml: `
        <div class="mx-box">
          <div style="font-size:28px" id="mxEmo">${conceptApp.heroEmoji}</div>
          <div class="mx-combo" id="mxOut">${escHtml(topicName)} × ${escHtml(subTopic)}</div>
          <div class="row" style="width:100%">
            <button class="btn-accent" id="mxGen" style="flex:1">⚡ Combiner</button>
            <button id="mxSave">★ Sauver</button>
          </div>
        </div>
        <div class="row">
          <input id="mxCustom" style="flex:1" placeholder="Ajouter un mot-clé..." maxlength="40" />
          <button id="mxAdd">+</button>
        </div>
        <div class="mx-hist" id="mxHist"></div>
      `,
      scriptCode: `
        const pools = ${JSON.stringify(slotPools)};
        const saved = [];
        function spinCombo() {
          const a = pools[0][Math.floor(Math.random() * pools[0].length)];
          const b = pools[1][Math.floor(Math.random() * pools[1].length)];
          const e = pools[2][Math.floor(Math.random() * pools[2].length)];
          document.getElementById('mxEmo').textContent = e;
          document.getElementById('mxOut').textContent = a + ' · ' + b;
        }
        function drawSaved() {
          const box = document.getElementById('mxHist'); box.innerHTML = '';
          saved.slice(0, 8).forEach((s, idx) => {
            const d = document.createElement('div'); d.className = 'mx-item';
            const sp = document.createElement('span'); sp.textContent = s;
            const rm = document.createElement('button'); rm.textContent = '✕'; rm.style.minHeight = '28px'; rm.style.padding = '2px 8px';
            rm.onclick = () => { saved.splice(idx, 1); playTap(360); drawSaved(); };
            d.append(sp, rm); box.appendChild(d);
          });
        }
        document.getElementById('mxGen').onclick = () => { playTap(660); spinCombo(); };
        document.getElementById('mxSave').onclick = () => {
          const txt = document.getElementById('mxEmo').textContent + ' ' + document.getElementById('mxOut').textContent;
          saved.unshift(txt); playTap(760); drawSaved();
        };
        document.getElementById('mxAdd').onclick = () => {
          const v = document.getElementById('mxCustom').value.trim(); if (!v) return;
          pools[0].unshift(v); document.getElementById('mxCustom').value = ''; playTap(620); spinCombo();
        };
        spinCombo();
      `,
    });
  }

  // tracker_studio (4th workspace architecture with live SVG chart + goal tracking)
  const startSeries = [18 + (effectiveSeed % 15), 26 + (effectiveSeed % 12), 22 + ((effectiveSeed >> 1) % 14), 35 + (effectiveSeed % 18)];
  return wrapAppShell({
    title,
    subtitle: `${conceptApp.heroEmoji} Studio Métriques · ${topicName}`,
    accent,
    extraCss: `
      .tr-card { padding: 10px; border-radius: 12px; background: rgba(0,0,0,0.42); border: 1px solid var(--border); display: flex; flex-direction: column; gap: 6px; }
      .tr-list { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 5px; }
      .tr-row { padding: 6px 9px; border-radius: 8px; background: rgba(255,255,255,0.05); border: 1px solid var(--border); font-size: 11px; display: flex; justify-content: space-between; }
    `,
    bodyHtml: `
      <div class="tr-card">
        <div class="row" style="justify-content:space-between">
          <div>
            <div style="font-size:10px;color:var(--muted)">Cumul ${escHtml(topicName)}</div>
            <div style="font-size:22px;font-weight:900;color:var(--accent)" id="trTotal">0</div>
          </div>
          <div class="row">
            <button id="trMinus">-5</button>
            <button class="btn-accent" id="trPlus">+10</button>
          </div>
        </div>
        <svg id="trSvg" viewBox="0 0 260 56" style="width:100%;height:56px;background:rgba(255,255,255,0.03);border-radius:8px"></svg>
      </div>
      <div class="row">
        <input id="trLbl" style="flex:1" placeholder="Libellé (${escHtml(topicName)})..." maxlength="36" />
        <input id="trNum" type="number" value="15" style="width:68px" />
        <button class="btn-accent" id="trAdd">+</button>
      </div>
      <div class="tr-list" id="trList"></div>
    `,
    scriptCode: `
      const pts = ${JSON.stringify(startSeries)};
      const entries = pts.map((v, i) => ({ label: '${escHtml(topicName)} #' + (i + 1), val: v }));
      function drawChart() {
        const sum = pts.reduce((a, b) => a + b, 0);
        document.getElementById('trTotal').textContent = '${conceptApp.heroEmoji} ' + sum;
        const svg = document.getElementById('trSvg');
        const mx = Math.max(10, ...pts);
        const step = 240 / Math.max(1, pts.length - 1);
        const poly = pts.map((v, i) => (10 + i * step).toFixed(1) + ',' + (48 - (v / mx) * 38).toFixed(1)).join(' ');
        svg.innerHTML = '<polyline fill="none" stroke="${accent}" stroke-width="2.5" stroke-linecap="round" points="' + poly + '" />';
        const list = document.getElementById('trList'); list.innerHTML = '';
        entries.slice(0, 6).forEach((e) => {
          const r = document.createElement('div'); r.className = 'tr-row';
          r.innerHTML = '<span>' + e.label + '</span><b>+' + e.val + '</b>';
          list.appendChild(r);
        });
      }
      document.getElementById('trPlus').onclick = () => { pts.push(Math.max(1, (pts[pts.length - 1] || 10) + 10)); entries.unshift({ label: 'Boost ${escHtml(topicName)}', val: 10 }); playTap(700); drawChart(); };
      document.getElementById('trMinus').onclick = () => { pts.push(Math.max(0, (pts[pts.length - 1] || 10) - 5)); entries.unshift({ label: 'Ajustement', val: -5 }); playTap(440); drawChart(); };
      document.getElementById('trAdd').onclick = () => {
        const l = document.getElementById('trLbl').value.trim() || '${escHtml(topicName)}';
        const v = Number(document.getElementById('trNum').value) || 0;
        pts.push(Math.max(0, v)); entries.unshift({ label: l, val: v });
        document.getElementById('trLbl').value = ''; playTap(680); drawChart();
      };
      drawChart();
    `,
  });
  })();

  return finalizeAppVariant(generatedAppHtml);
}
