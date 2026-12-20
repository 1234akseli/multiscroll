/**
 * Universal Bespoke HTML5 Game Builder for the 6-AI Syndicate
 * Generates rich, bespoke, self-contained 1:1 square interactive games tailored to ANY user prompt.
 * Eliminates repetitive/pre-installed game templates completely:
 *  - Sports: Soccer Match (dribbles, curve shots, diving keeper), Basketball Hoops (parabolic trajectory & swish streaks)
 *  - Racing: Grand Prix Circuit (real curved spline track, steering, drifting, nitro pads, 3 AI rivals)
 *  - Combat: Fighting Duel 1v1 (telegraphed AI punches, guard, rounds, KO)
 *  - Culinary: Cooking Kitchen Simulator (custom stations for pizza/sushi/burger, sizzle gauge, combos)
 *  - Platformer, Space Arcade (bosses & upgrades), Blade Slasher, Match-3, Snake Deluxe, Chess, Connect-4,
 *    Memory, 2048, Tetris, Craft Sandbox, Tower Defense, Rhythm Piano, Aim Shooter, Fishing, Quiz, Tycoon,
 *    and a full Action RPG Roguelike Arena (Level-up skill cards, orbiting blades, boss waves).
 */

import {
  GamePromptTheme,
  getUiStrings,
  escHtml,
  deriveSeededVariant,
  wrapBespokeShell,
  buildSoccerMatchGame,
  buildGrandPrixGame,
  buildFightingDuelGame,
  buildBasketballHoopsGame,
  buildCookingKitchenGame,
  buildPlatformerQuestGame,
  buildSpaceArcadeGame,
  buildBladeSlasherGame,
  buildMatch3GemsGame,
  buildSnakeDeluxeGame,
  buildRpgRoguelikeGame,
} from './bespokeGameEngines';
import { canonicalizeTypoPrompt, detectDifficultySignals, fuzzyIncludesAny, synthesizeBizarreConcept } from './fuzzyPrompt';
import { buildRealThreeDGame } from './threeDGameEngine';

export type CustomGameArchetype =
  | 'soccer_match'
  | 'racing_gp'
  | 'fighting_duel'
  | 'basketball_hoops'
  | 'cooking_kitchen'
  | 'platformer_quest'
  | 'space_arcade'
  | 'blade_slasher'
  | 'match3_gems'
  | 'snake_deluxe'
  | 'board_chess'
  | 'memory_cards'
  | 'quiz_trivia'
  | 'connect_grid'
  | 'sliding_2048'
  | 'tetris_blocks'
  | 'craft_sandbox'
  | 'rpg_dungeon'
  | 'tower_defense'
  | 'rhythm_piano'
  | 'aim_shooter'
  | 'fishing_ocean'
  | 'tycoon_clicker'
  | 'brick_breaker'
  | 'pacman_maze'
  | 'flappy_sky'
  | 'tennis_pong'
  | 'free_arena';

export function detectCustomArchetype(prompt: string): CustomGameArchetype {
  const p = canonicalizeTypoPrompt(prompt || '');
  if (/(echecs|échecs|chess|dames|checkers|echiquier|échiquier)/i.test(p) || fuzzyIncludesAny(p, ['echecs', 'chess', 'checkers', 'echiquier'])) return 'board_chess';
  if (/(memory|mémoire|memoire|paires|carte|cartes|poker|tarot)/i.test(p) || fuzzyIncludesAny(p, ['memory', 'memoire', 'cartes', 'poker'])) return 'memory_cards';
  if (/(quiz|quizz|question|culture|devinette|enigme|énigme|calcul|math|histoire|géographie|geographie|trivia)/i.test(p) || fuzzyIncludesAny(p, ['quiz', 'devinette', 'enigme', 'histoire', 'geographie', 'trivia'])) return 'quiz_trivia';
  if (/(morpion|puissance\s*4|tic[\s-]*tac|connect)/i.test(p) || fuzzyIncludesAny(p, ['morpion', 'puissance'])) return 'connect_grid';
  if (/(tetris|tétris|tetromino|empile)/i.test(p) || fuzzyIncludesAny(p, ['tetris', 'tetromino'])) return 'tetris_blocks';
  if (/(casse[\s-]*brique|brique|brick|arkanoid|raquette)/i.test(p) || fuzzyIncludesAny(p, ['brique', 'brick', 'arkanoid'])) return 'brick_breaker';
  if (/(tennis|ping[\s-]*pong|\bpong\b|hockey|badminton|padel)/i.test(p) || fuzzyIncludesAny(p, ['tennis', 'ping pong', 'hockey', 'badminton', 'padel'])) return 'tennis_pong';
  if (/(pac[\s-]*man|pacman|labyrinthe|maze|labyrinth|fant[oô]me.*gomme)/i.test(p) || fuzzyIncludesAny(p, ['pacman', 'labyrinthe', 'labyrinth'])) return 'pacman_maze';
  if (/(flappy|oiseau|avion|jet\b|fus[eé]e|parapente|hélico|helico|voler)/i.test(p) || fuzzyIncludesAny(p, ['flappy', 'oiseau', 'avion', 'fusee', 'helico'])) return 'flappy_sky';
  if (/(minecraft|craft|minage|miner|pioche|construction|construire|bloc|bâtir|batir|village)/i.test(p) || fuzzyIncludesAny(p, ['minecraft', 'construction', 'construire', 'village'])) return 'craft_sandbox';
  if (/(2048|taquin|sudoku|chiffre|nombre|fusion)/i.test(p) || fuzzyIncludesAny(p, ['taquin', 'sudoku'])) return 'sliding_2048';
  if (/(match[\s-]*3|candy|gemme|bijou|crush|puzzle)/i.test(p) || fuzzyIncludesAny(p, ['gemme', 'puzzle', 'candy'])) return 'match3_gems';
  if (/(foot|football|soccer|penalty|but|gardien|coupe du monde|fifa)/i.test(p) || fuzzyIncludesAny(p, ['football', 'soccer', 'penalty', 'gardien'])) return 'soccer_match';
  if (/(basket|nba|dunk|panier|hoop)/i.test(p) || fuzzyIncludesAny(p, ['basket', 'basketball', 'panier'])) return 'basketball_hoops';
  if (/(course|f1|voiture|nitro|moto|rallye|circuit|drift|racing|car|kart)/i.test(p) || fuzzyIncludesAny(p, ['course', 'voiture', 'rallye', 'circuit', 'racing', 'kart'])) return 'racing_gp';
  if (/(rpg|donjon|dragon|pokemon|pokémon|chevalier|magie|sorcier|zelda|vampire|roguelike)/i.test(p) || fuzzyIncludesAny(p, ['donjon', 'dragon', 'pokemon', 'chevalier', 'sorcier', 'vampire'])) return 'rpg_dungeon';
  if (/(boxe|combat|baston|punch|ring|uppercut|karate|karaté|judo|mma|fight|braw|duel)/i.test(p) || fuzzyIncludesAny(p, ['boxe', 'combat', 'baston', 'karate', 'fight', 'uppercut'])) return 'fighting_duel';
  if (/(cuisine|cuisinier|chef|burger|pizza|sushi|gateau|gâteau|resto|restaurant|pâtiss|patiss|cook)/i.test(p) || fuzzyIncludesAny(p, ['cuisine', 'cuisinier', 'burger', 'pizza', 'sushi', 'gateau', 'restaurant', 'patisserie', 'cooking'])) return 'cooking_kitchen';
  if (/(mario|plateforme|platform|sonic|parcour|jump|parkour)/i.test(p) || fuzzyIncludesAny(p, ['plateforme', 'platform', 'parkour', 'parcours', 'mario'])) return 'platformer_quest';
  if (/(snake|serpent|anaconda|cobra|mamba|ver de terre)/i.test(p) || fuzzyIncludesAny(p, ['snake', 'serpent', 'anaconda', 'cobra'])) return 'snake_deluxe';
  if (/(citrouille|pumpkin|fruit|ninja|slash|katana|trancher|sabre)/i.test(p) || fuzzyIncludesAny(p, ['citrouille', 'pumpkin', 'ninja', 'katana', 'trancher', 'sabre'])) return 'blade_slasher';
  if (/(vaisseau|galaga|invader|spatial|astronef|galaxie|laser|space|shoot\s*em|alien)/i.test(p) || fuzzyIncludesAny(p, ['vaisseau', 'spatial', 'galaxie', 'astronef', 'invader'])) return 'space_arcade';
  if (/(tower\s*defen|défense|defense|tourelle|chateau|château|base|stratégie|strategie)/i.test(p) || fuzzyIncludesAny(p, ['defense', 'tourelle', 'chateau', 'strategie'])) return 'tower_defense';
  if (/(piano|rythme|musique|danse|chanson|guitare|beat|dj)/i.test(p) || fuzzyIncludesAny(p, ['piano', 'rythme', 'musique', 'guitare', 'danse'])) return 'rhythm_piano';
  if (/(zombie|sniper|fps|cible|tirer|arc|flèche|fleche|chasse|fantome|fantôme)/i.test(p) || fuzzyIncludesAny(p, ['zombie', 'sniper', 'cible', 'tirer', 'fantome'])) return 'aim_shooter';
  if (/(peche|pêche|poisson|océan|ocean|mer|requin|plongée|plongee|aquarium|sous-marin)/i.test(p) || fuzzyIncludesAny(p, ['peche', 'poisson', 'ocean', 'requin', 'plongee', 'aquarium'])) return 'fishing_ocean';
  if (/(clicker|ferme|tycoon|usine|magasin|boutique|jardin|fleur|argent|cookie|mineur d'or)/i.test(p) || fuzzyIncludesAny(p, ['clicker', 'ferme', 'tycoon', 'usine', 'magasin', 'jardin'])) return 'tycoon_clicker';
  return 'free_arena';
}

interface ExtractedThemeDetails {
  heroIcon: string;
  enemyIcon: string;
  bonusIcon: string;
  weaponIcon: string;
  heroName: string;
  enemyName: string;
  accent: string;
  bgTop: string;
  bgBottom: string;
}

function extractExplicitGameAccent(p: string): string {
  if (/\b(rouge|crimson|rubis|red)\b/i.test(p)) return '#ef4444';
  if (/\b(bleu|bleue|cyan|azur|blue)\b/i.test(p)) return '#06b6d4';
  if (/\b(vert|verte|emerald|green)\b/i.test(p)) return '#22c55e';
  if (/\b(violet|violette|mauve|purple)\b/i.test(p)) return '#a855f7';
  if (/\b(rose|pink|magenta)\b/i.test(p)) return '#ec4899';
  if (/\b(jaune|dor[eé]|gold|yellow)\b/i.test(p)) return '#facc15';
  if (/\b(orange|ambre)\b/i.test(p)) return '#f97316';
  return '';
}

function extractThemeVisuals(prompt: string, fallbackAccent?: string, seed = 0): ExtractedThemeDetails {
  const p = canonicalizeTypoPrompt(prompt || '');
  const explicitColor = extractExplicitGameAccent(p);
  const baseAccent =
    explicitColor ||
    (fallbackAccent && /^#[0-9a-f]{3,6}$/i.test(fallbackAccent) ? fallbackAccent : '');

  if (/\b(dragon|dragons|wyvern)\b/i.test(p)) {
    return {
      heroIcon: '🐉', enemyIcon: '🛡️', bonusIcon: '🔥', weaponIcon: '☄️',
      heroName: 'Dragon', enemyName: 'Chevalier',
      accent: baseAccent || '#f97316', bgTop: '#31100b', bgBottom: '#0c0507',
    };
  }
  if (/magie|sorcier|harry|baguette|sort|mage/i.test(p)) {
    return {
      heroIcon: '🧙', enemyIcon: '🦇', bonusIcon: '✨', weaponIcon: '🪄',
      heroName: 'Sorcier', enemyName: 'Ombre',
      accent: baseAccent || '#a855f7', bgTop: '#241046', bgBottom: '#070614',
    };
  }
  if (/\b(chat|chats|chaton|cat|kitty|neko)\b/i.test(p)) {
    return {
      heroIcon: '🐱', enemyIcon: '🐕', bonusIcon: '🐟', weaponIcon: '🐾',
      heroName: 'Chat', enemyName: 'Chien',
      accent: baseAccent || '#f472b6', bgTop: '#2a1632', bgBottom: '#090611',
    };
  }
  if (/\b(chien|chiot|dog|puppy)\b/i.test(p)) {
    return {
      heroIcon: '🐶', enemyIcon: '🐱', bonusIcon: '🦴', weaponIcon: '🐾',
      heroName: 'Chien', enemyName: 'Chat',
      accent: baseAccent || '#f59e0b', bgTop: '#2d1b0a', bgBottom: '#0b0704',
    };
  }
  if (/\b(lapin|bunny|rabbit)\b/i.test(p)) {
    return {
      heroIcon: '🐰', enemyIcon: '🦊', bonusIcon: '🥕', weaponIcon: '💨',
      heroName: 'Lapin', enemyName: 'Renard',
      accent: baseAccent || '#f472b6', bgTop: '#162c1e', bgBottom: '#060c09',
    };
  }
  if (/\b(loup|wolf)\b/i.test(p)) {
    return {
      heroIcon: '🐺', enemyIcon: '🏹', bonusIcon: '🍖', weaponIcon: '⚡',
      heroName: 'Loup', enemyName: 'Chasseur',
      accent: baseAccent || '#64748b', bgTop: '#151c2e', bgBottom: '#05070e',
    };
  }
  if (/\b(lion|tigre|jungle|animal|animaux)\b/i.test(p)) {
    return {
      heroIcon: '🦁', enemyIcon: '🐍', bonusIcon: '🥩', weaponIcon: '🐾',
      heroName: 'Roi Lion', enemyName: 'Cobra',
      accent: baseAccent || '#eab308', bgTop: '#162c14', bgBottom: '#060c07',
    };
  }
  if (/pirate|trésor|tresor|bateau|corsaire/i.test(p)) {
    return {
      heroIcon: '🏴‍☠️', enemyIcon: '🐙', bonusIcon: '💰', weaponIcon: '⚔️',
      heroName: 'Corsaire', enemyName: 'Kraken',
      accent: baseAccent || '#06b6d4', bgTop: '#0a253a', bgBottom: '#040a14',
    };
  }
  if (/espace|alien|planète|planete|étoile|etoile|cosmos|galact/i.test(p)) {
    return {
      heroIcon: '🛸', enemyIcon: '👾', bonusIcon: '⭐', weaponIcon: '⚡',
      heroName: 'Pilote', enemyName: 'Alien',
      accent: baseAccent || '#38bdf8', bgTop: '#0b1838', bgBottom: '#030610',
    };
  }
  if (/dinosaure|dino|t-rex|jurass/i.test(p)) {
    return {
      heroIcon: '🦖', enemyIcon: '☄️', bonusIcon: '🥚', weaponIcon: '🦴',
      heroName: 'T-Rex', enemyName: 'Météore',
      accent: baseAccent || '#22c55e', bgTop: '#132a18', bgBottom: '#060b07',
    };
  }
  if (/horreur|vampire|halloween|fantome|zombie|squelette/i.test(p)) {
    return {
      heroIcon: '🧛', enemyIcon: '👻', bonusIcon: '🧪', weaponIcon: '🗡️',
      heroName: 'Chasseur', enemyName: 'Spectre',
      accent: baseAccent || '#e11d48', bgTop: '#2a0818', bgBottom: '#07040a',
    };
  }
  if (/robot|cyber|mecha|ia|néon|neon/i.test(p)) {
    return {
      heroIcon: '🤖', enemyIcon: '⚙️', bonusIcon: '🔋', weaponIcon: '⚡',
      heroName: 'CyberBot', enemyName: 'Drone',
      accent: baseAccent || '#06b6d4', bgTop: '#0b2239', bgBottom: '#040812',
    };
  }
  if (/ninja|samouraï|samurai|shinobi|katana/i.test(p)) {
    return {
      heroIcon: '🥷', enemyIcon: '👺', bonusIcon: '💠', weaponIcon: '🌀',
      heroName: 'Shinobi', enemyName: 'Oni',
      accent: baseAccent || '#f43f5e', bgTop: '#240b18', bgBottom: '#07050c',
    };
  }
  if (/cowboy|western|shérif|sheriff|désert|desert|cheval/i.test(p)) {
    return {
      heroIcon: '🤠', enemyIcon: '🦂', bonusIcon: '🪙', weaponIcon: '💥',
      heroName: 'Ranger', enemyName: 'Bandit',
      accent: baseAccent || '#f59e0b', bgTop: '#2f1908', bgBottom: '#0c0603',
    };
  }
  if (/police|policier|voleur|braquage|banque|espion|agent/i.test(p)) {
    return {
      heroIcon: '🕵️', enemyIcon: '💣', bonusIcon: '💼', weaponIcon: '⚡',
      heroName: 'Agent', enemyName: 'Cible',
      accent: baseAccent || '#3b82f6', bgTop: '#0b1834', bgBottom: '#040711',
    };
  }
  if (/avion|hélico|helico|pilote|ciel|nuage|oiseau|aigle/i.test(p)) {
    return {
      heroIcon: '✈️', enemyIcon: '⛈️', bonusIcon: '🌟', weaponIcon: '🚀',
      heroName: 'As du Ciel', enemyName: 'Orage',
      accent: baseAccent || '#38bdf8', bgTop: '#0c2742', bgBottom: '#050d1a',
    };
  }
  if (/neige|glace|ski|snowboard|hiver|pingouin|polaire/i.test(p)) {
    return {
      heroIcon: '🐧', enemyIcon: '❄️', bonusIcon: '🐟', weaponIcon: '🧊',
      heroName: 'Glacier', enemyName: 'Tempête',
      accent: baseAccent || '#67e8f9', bgTop: '#0d2b3e', bgBottom: '#050f18',
    };
  }
  if (/bonbon|chocolat|sucre|fraise|patiss|cookie|donut/i.test(p)) {
    return {
      heroIcon: '🧁', enemyIcon: '👾', bonusIcon: '🍓', weaponIcon: '✨',
      heroName: 'Chef Sucré', enemyName: 'Glouton',
      accent: baseAccent || '#ec4899', bgTop: '#330d27', bgBottom: '#0d040b',
    };
  }

  // Semantic & seeded synthesis from ANY bizarre or uncommon prompt (no canned 🦊/🦅/🐉 fallback!)
  const concept = synthesizeBizarreConcept(prompt || p, seed);
  const hasVolcanicAccent = !explicitColor && /\b(volcan|volcanique|lave|magma|pyro|feu|flamme)\b/i.test(p);
  return {
    heroIcon: concept.heroEmoji,
    enemyIcon: concept.enemyEmoji,
    bonusIcon: hasVolcanicAccent ? '🔥' : concept.bonusEmoji,
    weaponIcon: concept.weaponEmoji,
    heroName: concept.heroLabel,
    enemyName: concept.enemyLabel,
    accent: baseAccent || (hasVolcanicAccent ? '#f97316' : concept.accentHex),
    bgTop: hasVolcanicAccent ? '#31100b' : concept.bgTopHex,
    bgBottom: hasVolcanicAccent ? '#0c0507' : concept.bgBottomHex,
  };
}

function buildDomainQuizBank(prompt: string, lang: string): Array<{ q: string; a: string[]; ok: number }> {
  const p = canonicalizeTypoPrompt(prompt || '');
  const L = ['fr', 'en', 'es', 'de', 'ja', 'ar', 'zh'].includes(lang) ? lang : 'fr';
  if (/espace|planète|planete|astron|étoile|etoile|cosmos|space|planet|star/i.test(p) || fuzzyIncludesAny(p, ['espace', 'planete', 'etoile', 'cosmos'])) {
    if (L !== 'fr') {
      const spaceMap: Record<string, Array<{ q: string; a: string[]; ok: number }>> = {
        en: [
          { q: 'Which planet has the most prominent ring system?', a: ['Mars', 'Saturn', 'Mercury', 'Venus'], ok: 1 },
          { q: 'How many minutes does sunlight take to reach Earth?', a: ['2 min', '8 min', '30 min', '1 hour'], ok: 1 },
          { q: 'Which is the largest planet in our Solar System?', a: ['Uranus', 'Neptune', 'Jupiter', 'Earth'], ok: 2 },
          { q: 'Which celestial body mainly drives ocean tides on Earth?', a: ['Mars', 'The Moon', 'Jupiter', 'Venus'], ok: 1 },
          { q: 'Which galaxy contains our Solar System?', a: ['Andromeda', 'Milky Way', 'Sombrero', 'Triangulum'], ok: 1 },
        ],
        es: [
          { q: '¿Qué planeta tiene los anillos más espectaculares?', a: ['Marte', 'Saturno', 'Mercurio', 'Venus'], ok: 1 },
          { q: '¿Cuántos minutos tarda la luz del Sol en llegar a la Tierra?', a: ['2 min', '8 min', '30 min', '1 hora'], ok: 1 },
          { q: '¿Cuál es el planeta más grande del Sistema Solar?', a: ['Urano', 'Neptuno', 'Júpiter', 'Tierra'], ok: 2 },
          { q: '¿Qué astro provoca principalmente las mareas?', a: ['Marte', 'La Luna', 'Júpiter', 'Venus'], ok: 1 },
          { q: '¿En qué galaxia se encuentra la Tierra?', a: ['Andrómeda', 'Vía Láctea', 'Sombrero', 'Triángulo'], ok: 1 },
        ],
        de: [
          { q: 'Welcher Planet hat das auffälligste Ringsystem?', a: ['Mars', 'Saturn', 'Merkur', 'Venus'], ok: 1 },
          { q: 'Wie lange braucht das Sonnenlicht zur Erde?', a: ['2 Min', '8 Min', '30 Min', '1 Std'], ok: 1 },
          { q: 'Was ist der größte Planet unseres Sonnensystems?', a: ['Uranus', 'Neptun', 'Jupiter', 'Erde'], ok: 2 },
          { q: 'Welcher Himmelskörper erzeugt die Gezeiten?', a: ['Mars', 'Der Mond', 'Jupiter', 'Venus'], ok: 1 },
        ],
        ja: [
          { q: '最も美しい環を持つ惑星はどれ？', a: ['火星', '土星', '水星', '金星'], ok: 1 },
          { q: '太陽の光が地球に届くまで何分かかる？', a: ['約2分', '約8分', '約30分', '約1時間'], ok: 1 },
          { q: '太陽系で最大の惑星はどれ？', a: ['天王星', '海王星', '木星', '地球'], ok: 2 },
          { q: '地球の潮の満ち引きの主な原因は？', a: ['火星', '月', '木星', '金星'], ok: 1 },
        ],
        ar: [
          { q: 'أي كوكب يمتلك أشهر الحلقات في المجموعة الشمسية؟', a: ['المريخ', 'زحل', 'عطارد', 'الزهرة'], ok: 1 },
          { q: 'كم دقيقة يستغرق ضوء الشمس للوصول إلى الأرض؟', a: ['دقيقتان', '8 دقائق', '30 دقيقة', 'ساعة'], ok: 1 },
          { q: 'ما أكبر كوكب في المجموعة الشمسية؟', a: ['أورانوس', 'نبتون', 'المشتري', 'الأرض'], ok: 2 },
          { q: 'ما الجرم الذي يسبب المد والجزر على الأرض؟', a: ['المريخ', 'القمر', 'المشتري', 'الزهرة'], ok: 1 },
        ],
        zh: [
          { q: '太阳系中拥有最显著光环的行星是？', a: ['火星', '土星', '水星', '金星'], ok: 1 },
          { q: '太阳光到达地球大约需要几分钟？', a: ['2分钟', '8分钟', '30分钟', '1小时'], ok: 1 },
          { q: '太阳系中体积最大的行星是？', a: ['天王星', '海王星', '木星', '地球'], ok: 2 },
          { q: '地球潮汐主要是由什么天体引起的？', a: ['火星', '月球', '木星', '金星'], ok: 1 },
        ],
      };
      return spaceMap[L] || spaceMap.en;
    }
    return [
      { q: 'Quelle planète possède les anneaux les plus spectaculaires ?', a: ['Mars', 'Saturne', 'Mercure', 'Vénus'], ok: 1 },
      { q: 'Combien de minutes faut-il à la lumière du Soleil pour atteindre la Terre ?', a: ['2 min', '8 min', '30 min', '1 heure'], ok: 1 },
      { q: 'Quelle est la plus grande planète du Système Solaire ?', a: ['Uranus', 'Neptune', 'Jupiter', 'Terre'], ok: 2 },
      { q: 'Quel astre provoque principalement les marées sur Terre ?', a: ['Mars', 'La Lune', 'Jupiter', 'Vénus'], ok: 1 },
      { q: 'Dans quelle galaxie se trouve la Terre ?', a: ['Andromède', 'Voie Lactée', 'Sombrero', 'Triangulum'], ok: 1 },
      { q: 'Quelle planète tourne presque couchée sur le côté ?', a: ['Uranus', 'Mercure', 'Mars', 'Saturne'], ok: 0 },
    ];
  }
  if (/foot|sport|coupe|jeux olymp|soccer|basketball|tennis/i.test(p)) {
    if (L !== 'fr') {
      return [
        { q: L === 'ja' ? 'サッカーの1チームの選手数は？' : L === 'zh' ? '标准足球队每方上场人数是？' : L === 'ar' ? 'كم عدد لاعبي فريق كرة القدم في الملعب؟' : L === 'de' ? 'Wie viele Spieler hat ein Fußballteam?' : L === 'es' ? '¿Cuántos jugadores tiene un equipo de fútbol?' : 'How many players are on a soccer team on the pitch?', a: ['9', '10', '11', '12'], ok: 2 },
        { q: L === 'ja' ? '公式サッカーの試合時間は？' : L === 'zh' ? '正式足球比赛的常规时间是？' : L === 'ar' ? 'كم مدة مباراة كرة القدم الرسمية؟' : L === 'de' ? 'Wie lange dauert ein reguläres Fußballspiel?' : L === 'es' ? '¿Cuánto dura un partido de fútbol?' : 'How long is a regulation soccer match?', a: ['70 min', '80 min', '90 min', '100 min'], ok: 2 },
        { q: L === 'ja' ? 'マラソンの公式距離は？' : L === 'zh' ? '标准马拉松的距离是？' : L === 'ar' ? 'كم مسافة الماراثون الرسمي؟' : L === 'de' ? 'Wie lang ist ein offizieller Marathon?' : L === 'es' ? '¿Qué distancia mide un maratón?' : 'What is the official distance of a marathon?', a: ['21.1 km', '35 km', '42.195 km', '50 km'], ok: 2 },
      ];
    }
    return [
      { q: 'Combien de joueurs composent une équipe de football sur le terrain ?', a: ['9', '10', '11', '12'], ok: 2 },
      { q: 'Combien de temps dure un match de football réglementaire ?', a: ['70 min', '80 min', '90 min', '100 min'], ok: 2 },
      { q: 'Combien de points vaut un panier derrière la ligne à 3 points au basket ?', a: ['2', '3', '4', '1'], ok: 1 },
      { q: 'Quelle couleur de carton entraîne une expulsion immédiate ?', a: ['Jaune', 'Bleu', 'Rouge', 'Vert'], ok: 2 },
      { q: 'Combien de sets gagnants faut-il au tennis masculin en Grand Chelem ?', a: ['2', '3', '4', '5'], ok: 1 },
      { q: 'Quelle distance mesure un marathon officiel ?', a: ['21,1 km', '35 km', '42,195 km', '50 km'], ok: 2 },
    ];
  }
  if (/math|calcul|chiffre|nombre|algèbre|mathe/i.test(p) && L === 'fr') {
    return [
      { q: 'Combien fait 14 × 7 ?', a: ['88', '98', '108', '92'], ok: 1 },
      { q: 'Quelle est la racine carrée de 169 ?', a: ['12', '13', '14', '15'], ok: 1 },
      { q: 'Combien fait 9² + 19 ?', a: ['90', '100', '110', '88'], ok: 1 },
      { q: 'Combien font 15% de 200 ?', a: ['20', '25', '30', '35'], ok: 2 },
      { q: 'Quel est le seul nombre premier pair ?', a: ['0', '2', '4', '6'], ok: 1 },
      { q: 'Combien de degrés compte la somme des angles d’un triangle ?', a: ['90°', '180°', '270°', '360°'], ok: 1 },
    ];
  }

  if (/dragon|magie|fantast|chevalier|sorcier|rpg|donjon|magic|wizard|fantasy/i.test(p)) {
    if (L !== 'fr') {
      return [
        { q: 'What element does a classic red dragon breathe?', a: ['Ice', 'Fire', 'Sand', 'Poison'], ok: 1 },
        { q: 'Which creature is famous for guarding gold hoards?', a: ['Dragon', 'Pelican', 'Rabbit', 'Koala'], ok: 0 },
        { q: 'What protects a knight against dragon flame?', a: ['Wooden spoon', 'Enchanted Shield', 'Paper hat', 'Rope'], ok: 1 },
        { q: 'What mineral often powers magic staffs in fantasy lore?', a: ['Crystal', 'Chalk', 'Mud', 'Wax'], ok: 0 },
      ];
    }
    return [
      { q: 'Quel élément crache traditionnellement un dragon de feu ?', a: ['Glace', 'Flamme', 'Sable', 'Vapeur'], ok: 1 },
      { q: 'Quel animal mythique garde souvent des trésors dans les cavernes ?', a: ['Dragon', 'Pélican', 'Koala', 'Castor'], ok: 0 },
      { q: 'Quel équipement protège un chevalier face au souffle du dragon ?', a: ['Bouclier enchanté', 'Filet en papier', 'Bottes en laine', 'Cuillère'], ok: 0 },
      { q: 'Quelle pierre alimente souvent les bâtons de sorcier ?', a: ['Cristal arcane', 'Craie', 'Argile', 'Sel'], ok: 0 },
      { q: 'Comment appelle-t-on le repaire d’un dragon ?', a: ['Tanière', 'Ruche', 'Nid marin', 'Serre'], ok: 0 },
    ];
  }
  if (/cuisine|plat|recette|chef|food|cooking|pizza|sushi|burger/i.test(p)) {
    return L === 'fr'
      ? [
          { q: 'Quel ingrédient est indispensable pour une pizza margherita ?', a: ['Mozzarella', 'Chocolat', 'Ananas', 'Moutarde'], ok: 0 },
          { q: 'De quel pays vient le sushi traditionnel ?', a: ['Italie', 'Japon', 'Brésil', 'Grèce'], ok: 1 },
          { q: 'Quelle herbe parfume classiquement le pesto genovese ?', a: ['Basilic', 'Menthe poivrée', 'Laurier', 'Cannelle'], ok: 0 },
          { q: 'À quelle température bout l’eau au niveau de la mer ?', a: ['80 °C', '90 °C', '100 °C', '120 °C'], ok: 2 },
          { q: 'Quel fruit est la base du guacamole ?', a: ['Mangue', 'Avocat', 'Kiwi', 'Poire'], ok: 1 },
        ]
      : [
          { q: 'Which cheese tops a classic Margherita pizza?', a: ['Mozzarella', 'Cheddar', 'Brie', 'Feta'], ok: 0 },
          { q: 'Which country is the birthplace of sushi?', a: ['Italy', 'Japan', 'Brazil', 'Greece'], ok: 1 },
          { q: 'Which main fruit makes guacamole?', a: ['Mango', 'Avocado', 'Kiwi', 'Pear'], ok: 1 },
          { q: 'At what temperature does water boil at sea level?', a: ['80 °C', '90 °C', '100 °C', '120 °C'], ok: 2 },
        ];
  }
  if (/chat|chien|animal|animaux|nature|ocean|océan|mer|cat|dog|animal/i.test(p)) {
    return L === 'fr'
      ? [
          { q: 'Quel mammifère marin est le plus grand animal de la planète ?', a: ['Orque', 'Baleine bleue', 'Dauphin', 'Requin-baleine'], ok: 1 },
          { q: 'Combien de cœurs possède une pieuvre ?', a: ['1', '2', '3', '4'], ok: 2 },
          { q: 'Quel félin est le plus rapide sur terre ?', a: ['Lion', 'Guépard', 'Panthère', 'Lynx'], ok: 1 },
          { q: 'Quel animal dort souvent sur le dos en se tenant la patte dans l’eau ?', a: ['Loutre de mer', 'Castor', 'Manchot', 'Morse'], ok: 0 },
          { q: 'Combien de pattes possède une abeille ?', a: ['4', '6', '8', '10'], ok: 1 },
        ]
      : [
          { q: 'What is the largest animal ever known to live on Earth?', a: ['Orca', 'Blue Whale', 'Dolphin', 'Great White'], ok: 1 },
          { q: 'How many hearts does an octopus have?', a: ['1', '2', '3', '4'], ok: 2 },
          { q: 'Which cat is the fastest land mammal?', a: ['Lion', 'Cheetah', 'Leopard', 'Lynx'], ok: 1 },
          { q: 'How many legs does a honeybee have?', a: ['4', '6', '8', '10'], ok: 1 },
        ];
  }

  const generalByLang: Record<string, Array<{ q: string; a: string[]; ok: number }>> = {
    fr: [
      { q: 'Quelle planète est appelée la planète rouge ?', a: ['Mars', 'Vénus', 'Jupiter', 'Saturne'], ok: 0 },
      { q: 'Combien fait 14 × 6 ?', a: ['78', '84', '92', '86'], ok: 1 },
      { q: 'Quel langage s’exécute nativement dans le navigateur web ?', a: ['Python', 'JavaScript', 'C++', 'SQL'], ok: 1 },
      { q: 'Combien y a-t-il de secondes dans 3 minutes ?', a: ['120', '150', '180', '210'], ok: 2 },
      { q: 'Quel animal est le plus rapide sur terre ?', a: ['Guépard', 'Faucon', 'Gazelle', 'Tigre'], ok: 0 },
      { q: 'Quelle couleur obtient-on en mélangeant bleu + jaune ?', a: ['Orange', 'Violet', 'Vert', 'Marron'], ok: 2 },
    ],
    en: [
      { q: 'Which planet is known as the Red Planet?', a: ['Mars', 'Venus', 'Jupiter', 'Saturn'], ok: 0 },
      { q: 'What is 14 × 6?', a: ['78', '84', '92', '86'], ok: 1 },
      { q: 'Which language runs natively in web browsers?', a: ['Python', 'JavaScript', 'C++', 'SQL'], ok: 1 },
      { q: 'How many seconds are in 3 minutes?', a: ['120', '150', '180', '210'], ok: 2 },
      { q: 'What is the fastest land animal?', a: ['Cheetah', 'Falcon', 'Gazelle', 'Tiger'], ok: 0 },
      { q: 'Which gas is most abundant in Earth’s atmosphere?', a: ['Oxygen', 'Nitrogen', 'Carbon', 'Helium'], ok: 1 },
    ],
    es: [
      { q: '¿Qué planeta es conocido como el planeta rojo?', a: ['Marte', 'Venus', 'Júpiter', 'Saturno'], ok: 0 },
      { q: '¿Cuánto es 14 × 6?', a: ['78', '84', '92', '86'], ok: 1 },
      { q: '¿Qué lenguaje se ejecuta de forma nativa en los navegadores?', a: ['Python', 'JavaScript', 'C++', 'SQL'], ok: 1 },
      { q: '¿Cuántos segundos hay en 3 minutos?', a: ['120', '150', '180', '210'], ok: 2 },
      { q: '¿Cuál es el animal terrestre más rápido?', a: ['Guepardo', 'Halcón', 'Gacela', 'Tigre'], ok: 0 },
    ],
    de: [
      { q: 'Welcher Planet heißt auch der Rote Planet?', a: ['Mars', 'Venus', 'Jupiter', 'Saturn'], ok: 0 },
      { q: 'Wie viel ist 14 × 6?', a: ['78', '84', '92', '86'], ok: 1 },
      { q: 'Welche Sprache läuft nativ im Webbrowser?', a: ['Python', 'JavaScript', 'C++', 'SQL'], ok: 1 },
      { q: 'Wie viele Sekunden haben 3 Minuten?', a: ['120', '150', '180', '210'], ok: 2 },
      { q: 'Was ist das schnellste Landtier der Welt?', a: ['Gepard', 'Falke', 'Gazelle', 'Tiger'], ok: 0 },
    ],
    ja: [
      { q: '「赤い惑星」と呼ばれる惑星はどれ？', a: ['火星', '金星', '木星', '土星'], ok: 0 },
      { q: '14 × 6 の答えは？', a: ['78', '84', '92', '86'], ok: 1 },
      { q: 'ブラウザでネイティブに動作する言語は？', a: ['Python', 'JavaScript', 'C++', 'SQL'], ok: 1 },
      { q: '3分は何秒？', a: ['120', '150', '180', '210'], ok: 2 },
      { q: '陸上で最も速い動物は？', a: ['チーター', 'ハヤブサ', 'ガゼル', 'トラ'], ok: 0 },
    ],
    ar: [
      { q: 'أي كوكب يُعرف بالكوكب الأحمر؟', a: ['المريخ', 'الزهرة', 'المشتري', 'زحل'], ok: 0 },
      { q: 'ما ناتج 14 × 6؟', a: ['78', '84', '92', '86'], ok: 1 },
      { q: 'ما اللغة التي تعمل مباشرة في متصفحات الويب؟', a: ['Python', 'JavaScript', 'C++', 'SQL'], ok: 1 },
      { q: 'كم ثانية في 3 دقائق؟', a: ['120', '150', '180', '210'], ok: 2 },
      { q: 'ما أسرع حيوان على اليابسة؟', a: ['الفهد', 'الصقر', 'الغزال', 'النمر'], ok: 0 },
    ],
    zh: [
      { q: '哪颗行星被称为“红色星球”？', a: ['火星', '金星', '木星', '土星'], ok: 0 },
      { q: '14 × 6 等于多少？', a: ['78', '84', '92', '86'], ok: 1 },
      { q: '哪种语言可以在网页浏览器中原生运行？', a: ['Python', 'JavaScript', 'C++', 'SQL'], ok: 1 },
      { q: '3分钟有多少秒？', a: ['120', '150', '180', '210'], ok: 2 },
      { q: '陆地上奔跑最快的动物是？', a: ['猎豹', '游隼', '瞪羚', '老虎'], ok: 0 },
    ],
  };

  return generalByLang[L] || generalByLang.fr;
}

export function buildCustomGameHtml(params: {
  userPrompt: string;
  title?: string;
  genre?: string;
  playerColor?: string;
  lang?: string;
  is3dBeta?: boolean;
  seed?: number;
  isRemix?: boolean;
}): string {
  const lang = params.lang || 'fr';
  const ui = getUiStrings(lang);
  const prompt = params.userPrompt || params.title || ui.customDefaultTitle;
  const title = params.title || `${prompt} (${ui.sixAiTag})`;
  const archetype = detectCustomArchetype(prompt);
  const promptHash = Array.from(prompt + title).reduce((acc, ch) => (acc * 33 + ch.charCodeAt(0)) | 0, 5381);
  const effectiveSeed =
    typeof params.seed === 'number' && Number.isFinite(params.seed) && params.seed > 0
      ? Math.abs(Math.floor(params.seed))
      : Math.abs((promptHash ^ (Date.now() & 0xfffffff)) + Math.floor(Math.random() * 999983));
  const visuals = extractThemeVisuals(prompt, params.playerColor, effectiveSeed);
  const accent = visuals.accent;
  const signals = detectDifficultySignals(prompt);
  const want3d = Boolean(params.is3dBeta || signals.is3dRequested);

  const themeObj: GamePromptTheme = {
    prompt,
    title,
    genre: params.genre || archetype,
    accent,
    lang,
    heroIcon: visuals.heroIcon,
    enemyIcon: visuals.enemyIcon,
    bonusIcon: visuals.bonusIcon,
    weaponIcon: visuals.weaponIcon,
    heroName: visuals.heroName,
    enemyName: visuals.enemyName,
    bgTop: visuals.bgTop,
    bgBottom: visuals.bgBottom,
    seed: effectiveSeed,
    isRemix: Boolean(params.isRemix),
    uiStrings: ui,
  };
  const sv = deriveSeededVariant(themeObj);
  themeObj.accent = sv.accent;
  themeObj.bgTop = sv.bgTop;
  themeObj.bgBottom = sv.bgBottom;

  const finalizeVariant = (rawHtml: string): string => {
    const radialPos = `${20 + (sv.seed % 60)}% ${15 + ((sv.seed >> 3) % 45)}%`;
    const variantStyle = `<style id="ms-game-theme-${sv.seed.toString(36)}">:root{--ms-accent:${sv.accent};--ms-sec:${sv.secondaryAccent};--ms-bg-top:${sv.bgTop};--ms-bg-bot:${sv.bgBottom};}#root{background:radial-gradient(circle at ${radialPos}, ${sv.bgTop} 0%, ${sv.bgBottom} 90%) !important;}.pill{border-color:${sv.accent}88 !important;}.btn{background:linear-gradient(135deg,${sv.accent},${sv.secondaryAccent}) !important;box-shadow:0 4px 14px ${sv.accent}44 !important;}</style><script>window.__msSeed=${sv.seed};window.__msLayoutVariant=${sv.layoutVariant};window.__msSpeedMul=${sv.speedMul};</script>`;
    if (/<\/head>/i.test(rawHtml)) {
      return rawHtml.replace(/<\/head>/i, `${variantStyle}</head>`);
    }
    return variantStyle + rawHtml;
  };

  const generatedHtml = ((): string => {
    if (want3d) {
      return buildRealThreeDGame(themeObj, archetype, signals.isDifficultyHeavy);
    }

    // Bespoke Multi-Mechanic Engines (Zero pre-installed repetitive templates!)
    if (archetype === 'soccer_match') return buildSoccerMatchGame(themeObj);
    if (archetype === 'racing_gp') return buildGrandPrixGame(themeObj);
    if (archetype === 'fighting_duel') return buildFightingDuelGame(themeObj);
    if (archetype === 'basketball_hoops') return buildBasketballHoopsGame(themeObj);
    if (archetype === 'cooking_kitchen') return buildCookingKitchenGame(themeObj);
    if (archetype === 'platformer_quest') return buildPlatformerQuestGame(themeObj);
    if (archetype === 'space_arcade') return buildSpaceArcadeGame(themeObj);
    if (archetype === 'blade_slasher') return buildBladeSlasherGame(themeObj);
    if (archetype === 'match3_gems') return buildMatch3GemsGame(themeObj);
    if (archetype === 'snake_deluxe') return buildSnakeDeluxeGame(themeObj);

    if (archetype === 'board_chess') {
      const chessPalettes = [
        ['#1e293b', '#0f172a', '#06b6d4', '#f43f5e'],
        ['#312e81', '#1e1b4b', '#38bdf8', '#fb923c'],
        ['#14532d', '#052e16', '#34d399', '#facc15'],
        ['#451a03', '#1c0a00', '#f59e0b', '#ec4899'],
      ];
      const cp = chessPalettes[sv.seed % chessPalettes.length];
      const setupIdx = sv.layoutVariant % 4;
      return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">${sv.badgePrefix}${visuals.heroIcon} ${escHtml(title.slice(0, 16))}</span><span class="pill" id="sc">${ui.score}: 0</span></div>
<div id="msg" style="padding:34px 8px 4px;text-align:center;font-size:11px;color:#cbd5e1;font-weight:600;">${ui.chessHint}</div>
<div id="board" style="display:grid;grid-template-columns:repeat(6,1fr);grid-template-rows:repeat(6,1fr);gap:2px;padding:6px;height:252px;width:252px;margin:auto;background:${cp[1]};border-radius:10px;border:1px solid ${sv.accent}55;"></div>
<script>
const SETUP=${setupIdx};
const P_SETS=[
  {w:['♖','♘','♗','♕','♔','♖'],b:['♜','♞','♝','♛','♚','♜']},
  {w:['♘','♖','♕','♔','♗','♘'],b:['♞','♜','♛','♚','♝','♞']},
  {w:['♗','♘','♕','♔','♖','♗'],b:['♝','♞','♛','♚','♜','♝']},
  {w:['♖','♕','♘','♔','♗','♖'],b:['♜','♛','♞','♚','♝','♜']}
];
const P_W=P_SETS[SETUP].w,P_B=P_SETS[SETUP].b;
let grid=[],sel=null,score=0,over=false;
function init(){
  grid=Array.from({length:6},()=>Array(6).fill(null));
  for(let c=0;c<6;c++){grid[0][c]={t:P_B[c],w:false};grid[1][c]={t:'♟',w:false};grid[4][c]={t:'♙',w:true};grid[5][c]={t:P_W[c],w:true};}
  if(SETUP===1){grid[2][2]=grid[1][2];grid[1][2]=null;grid[3][3]=grid[4][3];grid[4][3]=null;}
  if(SETUP===2){grid[2][0]=grid[1][0];grid[1][0]=null;grid[3][5]=grid[4][5];grid[4][5]=null;}
  if(SETUP===3){grid[2][1]={t:'♞',w:false};grid[0][1]=null;grid[3][4]={t:'♘',w:true};grid[5][4]=null;}
  sel=null;score=0;over=false;document.getElementById('sc').textContent='${ui.score}: 0';document.getElementById('msg').textContent='${ui.chessHint}';reportScore(0);draw();
}
function moves(r,c){
  const pc=grid[r][c]; if(!pc) return [];
  const res=[]; const add=(nr,nc)=>{if(nr>=0&&nr<6&&nc>=0&&nc<6){const tg=grid[nr][nc];if(!tg||tg.w!==pc.w){res.push([nr,nc]);return !tg;}}return false;};
  if(pc.t==='♙'){if(r>0&&!grid[r-1][c])res.push([r-1,c]);[-1,1].forEach(dc=>{if(r>0&&c+dc>=0&&c+dc<6&&grid[r-1][c+dc]&&!grid[r-1][c+dc].w)res.push([r-1,c+dc]);});}
  else if(pc.t==='♟'){if(r<5&&!grid[r+1][c])res.push([r+1,c]);[-1,1].forEach(dc=>{if(r<5&&c+dc>=0&&c+dc<6&&grid[r+1][c+dc]&&!grid[r+1][c+dc].w)res.push([r+1,c+dc]);});}
  else if(pc.t==='♘'||pc.t==='♞'){[[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]].forEach(([dr,dc])=>add(r+dr,c+dc));}
  else if(pc.t==='♔'||pc.t==='♚'){for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++)if(dr||dc)add(r+dr,c+dc);}
  else{
    const dirs=(pc.t==='♖'||pc.t==='♜')?[[1,0],[-1,0],[0,1],[0,-1]]:(pc.t==='♗'||pc.t==='♝')?[[1,1],[1,-1],[-1,1],[-1,-1]]:[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
    dirs.forEach(([dr,dc])=>{for(let k=1;k<6;k++)if(!add(r+dr*k,c+dc*k))break;});
  }
  return res;
}
function aiMove(){
  const all=[];
  for(let r=0;r<6;r++)for(let c=0;c<6;c++)if(grid[r][c]&&!grid[r][c].w){
    moves(r,c).forEach(([nr,nc])=>{const cap=grid[nr][nc]? (grid[nr][nc].t==='♔'?999:grid[nr][nc].t==='♕'?90:15):0;all.push({r,c,nr,nc,p:cap+Math.random()*(SETUP===2?2.2:1)});});
  }
  if(!all.length){over=true;playSfx('win');document.getElementById('msg').textContent='🏆 ${ui.victory}';draw();return;}
  all.sort((a,b)=>b.p-a.p);const m=all[0];
  const dead=grid[m.nr][m.nc];grid[m.nr][m.nc]=grid[m.r][m.c];grid[m.r][m.c]=null;
  if(grid[m.nr][m.nc].t==='♟'&&m.nr===5)grid[m.nr][m.nc].t='♛';
  if(dead&&dead.t==='♔'){over=true;playSfx('over');document.getElementById('msg').textContent='💀 ${ui.gameOver}';reportOver(score);}
  draw();
}
function clickCell(r,c){
  if(over)return;
  if(sel){
    const valid=moves(sel[0],sel[1]).some(([vr,vc])=>vr===r&&vc===c);
    if(valid){
      const dead=grid[r][c];grid[r][c]=grid[sel[0]][sel[1]];grid[sel[0]][sel[1]]=null;sel=null;
      if(grid[r][c].t==='♙'&&r===0)grid[r][c].t='♕';
      if(dead){score+=(dead.t==='♚'?500:dead.t==='♛'?150:60);playSfx('coin');reportScore(score);document.getElementById('sc').textContent='${ui.score}: '+score;}
      else{playSfx('hit');}
      if(dead&&dead.t==='♚'){over=true;playSfx('win');document.getElementById('msg').textContent='🏆 ${ui.victory} +500';draw();return;}
      draw();setTimeout(aiMove,240);return;
    }
  }
  sel=(grid[r][c]&&grid[r][c].w)?[r,c]:null;draw();
}
function draw(){
  const b=document.getElementById('board');b.innerHTML='';
  const valid=sel?moves(sel[0],sel[1]):[];
  for(let r=0;r<6;r++)for(let c=0;c<6;c++){
    const d=document.createElement('button');
    const isSel=sel&&sel[0]===r&&sel[1]===c;
    const isV=valid.some(([vr,vc])=>vr===r&&vc===c);
    d.style.cssText='border:none;border-radius:'+(SETUP===2?'9px':'5px')+';font-size:22px;display:flex;align-items:center;justify-content:center;cursor:pointer;background:'+(isSel?'${cp[2]}':isV?'rgba(16,185,129,0.55)':(r+c)%2===0?'${cp[0]}':'${cp[1]}')+';color:'+(grid[r][c]&&grid[r][c].w?'#fff':'${cp[3]}')+';outline:'+(isV?'2px solid #34d399':'none')+';';
    d.textContent=grid[r][c]?grid[r][c].t:'';
    d.onclick=()=>clickCell(r,c);
    b.appendChild(d);
  }
  if(over){const rbtn=document.createElement('button');rbtn.className='btn';rbtn.textContent='${ui.replay}';rbtn.style.cssText='position:absolute;bottom:8px;left:50%;transform:translateX(-50%);';rbtn.onclick=init;b.appendChild(rbtn);}
}
init();
</script>`
    );
  }

  if (archetype === 'memory_cards') {
    const pl = canonicalizeTypoPrompt(prompt || '');
    const themedIconPools = /\b(dragon|dragons|wyvern)\b/i.test(pl)
      ? ['🐉', '🔥', '🛡️', '⚔️', '💎', '🌋', '👑', '☄️', '🔮', '🗝️']
      : /\b(feu|flamme|volcan|volcanique|lave|pyro)\b/i.test(pl)
      ? [visuals.heroIcon, '🌋', '🔥', '☄️', '🪨', '💎', '⚡', '✨', '🛡️', '🎯']
      : /espace|alien|galax|fus[eé]e/i.test(pl)
      ? ['🚀', '🛸', '👾', '🪐', '⭐', '☄️', '🌙', '🛰️', '⚡', '🔭']
      : /chat|chien|animal|lapin|loup|jungle/i.test(pl)
      ? ['🐱', '🐶', '🦊', '🐰', '🦁', '🐼', '🐟', '🦴', '🐾', '🌟']
      : /oc[eé]an|mer|poisson|requin|pirate/i.test(pl)
      ? ['🐠', '🦈', '🐙', '🐚', '⚓', '🦀', '🐋', '💎', '🌊', '🪙']
      : /cuisine|bonbon|fruit|pizza|sushi|g[aâ]teau/i.test(pl)
      ? ['🍕', '🍣', '🍔', '🍩', '🍓', '🧁', '🥑', '🍦', '🍪', '🍒']
      : [visuals.heroIcon, visuals.bonusIcon, visuals.weaponIcon, '💎', '⚡', '🌟', '🔮', '🎯', '🏆', '👑'];
    const dedupPool = Array.from(new Set([visuals.heroIcon, visuals.bonusIcon, visuals.weaponIcon, ...themedIconPools]));
    const rotStart = sv.seed % Math.max(1, dedupPool.length);
    const chosenIcons = Array.from({ length: 8 }, (_, k) => dedupPool[(rotStart + k) % dedupPool.length]);
    const backIcon = sv.layoutVariant === 0 ? '❓' : sv.layoutVariant === 1 ? '✨' : sv.layoutVariant === 2 ? visuals.bonusIcon : '💠';
    const cardRadius = sv.layoutVariant === 2 ? '999px' : sv.layoutVariant === 1 ? '6px' : '12px';
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">${sv.badgePrefix}${visuals.heroIcon} ${escHtml(title.slice(0, 16))}</span><span class="pill" id="sc">${ui.score}: 0 · 0</span></div>
<div id="grid" style="width:272px;height:262px;margin:38px auto auto;display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(4,1fr);gap:${6 + (sv.seed % 4)}px;padding:8px;"></div>
<script>
const icons=${JSON.stringify(chosenIcons)};
let sd=${sv.seed % 99991 + 17};
function srnd(){sd=(sd*1664525+1013904223)>>>0;return sd/4294967296;}
let cards=[],open=[],matched=0,tries=0,score=0,streak=0,lock=false;
function start(){
  const raw=[...icons,...icons].map((v,i)=>({i,v,ok:false,up:false,k:srnd()}));
  raw.sort((a,b)=>a.k-b.k);
  cards=raw;open=[];matched=0;tries=0;score=0;streak=0;lock=false;reportScore(0);render();
}
function flip(idx){
  if(lock||cards[idx].up||cards[idx].ok)return;
  cards[idx].up=true;open.push(idx);playSfx('hit');render();
  if(open.length===2){
    tries++;lock=true;
    const [a,b]=open;
    if(cards[a].v===cards[b].v){
      streak++;cards[a].ok=cards[b].ok=true;matched+=2;score+=100+streak*25;playSfx('coin');reportScore(score);open=[];lock=false;render();
      if(matched===16){setTimeout(()=>{score+=300;playSfx('win');reportScore(score);render(true);},300);}
    }else{
      streak=0;setTimeout(()=>{cards[a].up=cards[b].up=false;open=[];lock=false;render();},560);
    }
  }
}
function render(won){
  document.getElementById('sc').textContent='${ui.score}: '+score+' · '+tries+(streak>1?' 🔥'+streak:'');
  const g=document.getElementById('grid');g.innerHTML='';
  if(won){g.innerHTML='<div class="overlay"><div style="font-size:28px">🏆</div><div style="font-weight:800;font-size:15px">${ui.victory}</div><div>${ui.score}: '+score+'</div><button class="btn" onclick="start()">${ui.replay}</button></div>';return;}
  cards.forEach((c,idx)=>{
    const btn=document.createElement('button');
    btn.style.cssText='border-radius:${cardRadius};border:1px solid '+(c.ok?'#10b981':c.up?'${sv.accent}':'${sv.accent}44')+';background:'+(c.ok?'rgba(16,185,129,0.22)':c.up?'${sv.accent}33':'rgba(15,23,42,0.88)')+';font-size:24px;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:transform 0.15s;color:#fff;';
    btn.textContent=(c.up||c.ok)?c.v:'${backIcon}';
    btn.onclick=()=>flip(idx);
    g.appendChild(btn);
  });
}
start();
</script>`
    );
  }

  if (archetype === 'quiz_trivia') {
    const rawBank = buildDomainQuizBank(prompt, lang);
    const rot = sv.seed % Math.max(1, rawBank.length);
    const rotatedBank = [...rawBank.slice(rot), ...rawBank.slice(0, rot)];
    const bankJson = JSON.stringify(rotatedBank);
    const gridCols = sv.layoutVariant % 2 === 0 ? '1fr 1fr' : '1fr';
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">${sv.badgePrefix}${visuals.heroIcon} ${escHtml(title.slice(0, 16))}</span><span class="pill" id="sc">${ui.score}: 0 · 🔥 0</span></div>
<div style="flex:1;display:flex;flex-direction:column;justify-content:center;padding:42px 16px 14px;gap:10px;" id="box"></div>
<script>
const bank=${bankJson};
let sd=${sv.seed % 99991 + 29};
function srnd(){sd=(sd*1664525+1013904223)>>>0;return sd/4294967296;}
let idx=0,score=0,streak=0,qs=[];
function start(){qs=[...bank].sort(()=>srnd()-0.5);idx=0;score=0;streak=0;document.getElementById('sc').textContent='${ui.score}: 0 · 🔥 0';reportScore(0);show();}
function pick(i,btn){
  const q=qs[idx];const buttons=document.querySelectorAll('.opt');
  buttons.forEach(b=>b.disabled=true);
  if(i===q.ok){streak++;score+=100+streak*${20 + (sv.seed % 20)};btn.style.background='#10b981';playSfx('coin');reportScore(score);}
  else{streak=0;btn.style.background='#e11d48';buttons[q.ok].style.background='#10b981';playSfx('over');}
  document.getElementById('sc').textContent='${ui.score}: '+score+' · 🔥 '+streak;
  setTimeout(()=>{idx++;if(idx>=qs.length)end();else show();},750);
}
function show(){
  const q=qs[idx];const box=document.getElementById('box');
  box.innerHTML='<div style="font-size:10px;color:${sv.accent};font-weight:700">QUESTION '+(idx+1)+'/'+qs.length+'</div><div style="font-size:14px;font-weight:700;line-height:1.35;background:rgba(15,23,42,0.88);padding:12px;border-radius:12px;border:1px solid ${sv.accent}55">'+q.q+'</div><div id="opts" style="display:grid;grid-template-columns:${gridCols};gap:8px"></div>';
  const o=document.getElementById('opts');
  q.a.forEach((txt,i)=>{
    const b=document.createElement('button');b.className='opt';b.textContent=txt;
    b.style.cssText='padding:10px 8px;border-radius:11px;border:1px solid ${sv.accent}44;background:#1e293b;color:#fff;font-weight:600;font-size:12px;cursor:pointer;';
    b.onclick=()=>pick(i,b);o.appendChild(b);
  });
}
function end(){playSfx('win');document.getElementById('box').innerHTML='<div class="overlay"><div style="font-size:28px">🏆</div><div style="font-size:15px;font-weight:800">${ui.victory}</div><div>${ui.score}: '+score+'</div><button class="btn" onclick="start()">${ui.replay}</button></div>';}
start();
</script>`
    );
  }

  if (archetype === 'connect_grid') {
    const boardBgs = ['#1e3a8a', '#311042', '#0c3b2e', '#3b1910'];
    const p1Cols = ['#facc15', sv.accent, '#38bdf8', '#fb923c'];
    const p2Cols = ['#f43f5e', sv.secondaryAccent, '#ec4899', '#a855f7'];
    const bgCol = boardBgs[sv.seed % boardBgs.length];
    const c1 = p1Cols[sv.layoutVariant % p1Cols.length];
    const c2 = p2Cols[sv.layoutVariant % p2Cols.length];
    const useEmojiTokens = sv.layoutVariant >= 2;
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">${sv.badgePrefix}${visuals.heroIcon} ${escHtml(title.slice(0, 16))}</span><span class="pill" id="sc">${ui.score}: 0</span></div>
<div id="msg" style="padding:34px 8px 4px;text-align:center;font-size:11px;color:${sv.accent};font-weight:700;">🟡 ⬇</div>
<div id="g" style="display:grid;grid-template-columns:repeat(7,1fr);grid-template-rows:repeat(6,1fr);gap:5px;padding:8px;height:232px;width:270px;margin:auto;background:${bgCol};border-radius:14px;border:1px solid ${sv.accent}66;"></div>
<script>
const R=6,C=7,AI_STYLE=${sv.layoutVariant};let b=[],score=0,over=false,turn=1;
function init(){b=Array.from({length:R},()=>Array(C).fill(0));score=0;over=false;turn=1;document.getElementById('sc').textContent='${ui.score}: 0';document.getElementById('msg').textContent='${ui.yourTurn}';reportScore(0);draw();}
function drop(c,p){for(let r=R-1;r>=0;r--){if(!b[r][c]){b[r][c]=p;return r;}}return -1;}
function win(p){
  for(let r=0;r<R;r++)for(let c=0;c<C;c++){
    if(c+3<C&&b[r][c]===p&&b[r][c+1]===p&&b[r][c+2]===p&&b[r][c+3]===p)return true;
    if(r+3<R&&b[r][c]===p&&b[r+1][c]===p&&b[r+2][c]===p&&b[r+3][c]===p)return true;
    if(r+3<R&&c+3<C&&b[r][c]===p&&b[r+1][c+1]===p&&b[r+2][c+2]===p&&b[r+3][c+3]===p)return true;
    if(r+3<R&&c-3>=0&&b[r][c]===p&&b[r+1][c-1]===p&&b[r+2][c-2]===p&&b[r+3][c-3]===p)return true;
  }
  return false;
}
function play(c){
  if(over||turn!==1)return;
  if(drop(c,1)<0)return;
  score+=20;playSfx('hit');reportScore(score);document.getElementById('sc').textContent='${ui.score}: '+score;
  if(win(1)){over=true;score+=300;playSfx('win');reportScore(score);document.getElementById('sc').textContent='${ui.score}: '+score;document.getElementById('msg').textContent='🏆 ${ui.victory} +300';draw();return;}
  turn=2;draw();
  setTimeout(()=>{
    const cols=[0,1,2,3,4,5,6].filter(x=>b[0][x]===0);
    if(!cols.length){over=true;document.getElementById('msg').textContent='${ui.drawMsg}';draw();return;}
    let pick=cols[Math.floor(Math.random()*cols.length)];
    for(const col of cols){const r=drop(col,2);if(win(2)){b[r][col]=0;pick=col;break;}b[r][col]=0;}
    const prefCol=AI_STYLE%2===0?3:(cols.includes(2)?2:4);
    if(cols.includes(prefCol)&&Math.random()<0.45)pick=prefCol;
    for(const col of cols){const r=drop(col,1);if(win(1)){b[r][col]=0;pick=col;break;}b[r][col]=0;}
    drop(pick,2);
    if(win(2)){over=true;playSfx('over');document.getElementById('msg').textContent='🤖 ${ui.gameOver}';reportOver(score);draw();return;}
    turn=1;draw();
  },240);
}
function draw(){
  const g=document.getElementById('g');g.innerHTML='';
  for(let r=0;r<R;r++)for(let c=0;c<C;c++){
    const btn=document.createElement('button');
    btn.style.cssText='border:none;border-radius:999px;cursor:pointer;font-size:15px;display:flex;align-items:center;justify-content:center;background:'+(b[r][c]===1?'${c1}':b[r][c]===2?'${c2}':'#070b14')+';box-shadow:inset 0 2px 4px rgba(0,0,0,0.6);';
    if(${useEmojiTokens ? 'true' : 'false'}) btn.textContent=b[r][c]===1?'${visuals.heroIcon}':b[r][c]===2?'${visuals.enemyIcon}':'';
    btn.onclick=()=>play(c);g.appendChild(btn);
  }
  if(over){const rb=document.createElement('button');rb.className='btn';rb.textContent='${ui.replay}';rb.style.cssText='position:absolute;bottom:8px;left:50%;transform:translateX(-50%);';rb.onclick=init;g.appendChild(rb);}
}
init();
</script>`
    );
  }

  if (archetype === 'sliding_2048') {
    const palSets = [
      "{0:'#0f172a',2:'#334155',4:'#475569',8:'#ea580c',16:'#d97706',32:'#dc2626',64:'#db2777',128:'#7c3aed',256:'#2563eb',512:'#0891b2',1024:'#059669',2048:'#facc15'}",
      "{0:'#09111e',2:'#1e3a8a',4:'#1d4ed8',8:'#06b6d4',16:'#14b8a6',32:'#10b981',64:'#84cc16',128:'#eab308',256:'#f97316',512:'#f43f5e',1024:'#a855f7',2048:'#ffffff'}",
      "{0:'#180a1f',2:'#3b0764',4:'#581c87',8:'#7e22ce',16:'#9333ea',32:'#c026d3',64:'#db2777',128:'#e11d48',256:'#f97316',512:'#f59e0b',1024:'#eab308',2048:'#fef08a'}",
      "{0:'#071912',2:'#064e3b',4:'#065f46',8:'#059669',16:'#10b981',32:'#0891b2',64:'#0284c7',128:'#2563eb',256:'#4f46e5',512:'#9333ea',1024:'#ec4899',2048:'#facc15'}",
    ];
    const palObj = palSets[sv.seed % palSets.length];
    const startTiles = sv.layoutVariant === 2 ? 3 : 2;
    const chance4 = sv.layoutVariant === 3 ? '0.72' : '0.88';
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">${sv.badgePrefix}${visuals.bonusIcon} 2048</span><span class="pill" id="sc">${ui.score}: 0</span></div>
<div id="grid" style="display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(4,1fr);gap:6px;width:232px;height:232px;margin:36px auto 6px;padding:8px;background:#1e293b;border-radius:14px;border:1px solid ${sv.accent}55;"></div>
<div style="display:flex;justify-content:center;gap:6px;padding-bottom:6px">
  <button class="btn" onclick="mv(0,-1)">◀</button><button class="btn" onclick="mv(-1,0)">▲</button><button class="btn" onclick="mv(1,0)">▼</button><button class="btn" onclick="mv(0,1)">▶</button>
</div>
<script>
let g,score=0;const col=${palObj};
function spawn(){const e=[];for(let r=0;r<4;r++)for(let c=0;c<4;c++)if(!g[r][c])e.push([r,c]);if(e.length){const[r,c]=e[Math.floor(Math.random()*e.length)];g[r][c]=Math.random()<${chance4}?2:4;}}
function start(){g=Array.from({length:4},()=>Array(4).fill(0));score=0;reportScore(0);for(let k=0;k<${startTiles};k++)spawn();draw();}
function slide(row){let a=row.filter(Boolean);for(let i=0;i<a.length-1;i++){if(a[i]===a[i+1]){a[i]*=2;score+=a[i];playSfx('coin');a.splice(i+1,1);}}while(a.length<4)a.push(0);return a;}
function mv(dr,dc){
  const prev=JSON.stringify(g);
  if(dc===-1)for(let r=0;r<4;r++)g[r]=slide(g[r]);
  if(dc===1)for(let r=0;r<4;r++)g[r]=slide([...g[r]].reverse()).reverse();
  if(dr===-1)for(let c=0;c<4;c++){const colA=slide([g[0][c],g[1][c],g[2][c],g[3][c]]);for(let r=0;r<4;r++)g[r][c]=colA[r];}
  if(dr===1)for(let c=0;c<4;c++){const colA=slide([g[3][c],g[2][c],g[1][c],g[0][c]]).reverse();for(let r=0;r<4;r++)g[r][c]=colA[r];}
  if(JSON.stringify(g)!==prev){playSfx('hit');spawn();reportScore(score);draw();}
}
function draw(){
  document.getElementById('sc').textContent='${ui.score}: '+score;
  const el=document.getElementById('grid');el.innerHTML='';
  g.flat().forEach(v=>{const d=document.createElement('div');d.style.cssText='border-radius:8px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:'+(v>=1024?14:v>=100?17:20)+'px;background:'+(col[v]||'#06b6d4')+';color:'+(v===2048?'#000':'#fff');d.textContent=v||'';el.appendChild(d);});
}
window.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')mv(0,-1);if(e.key==='ArrowRight')mv(0,1);if(e.key==='ArrowUp')mv(-1,0);if(e.key==='ArrowDown')mv(1,0);});
start();
</script>`
    );
  }

  if (archetype === 'tetris_blocks') {
    const tetPalettes = [
      "['#06b6d4','#facc15','#a855f7','#3b82f6','#f97316','#10b981','#f43f5e']",
      "['#ec4899','#38bdf8','#f59e0b','#22c55e','#6366f1','#fb7185','#14b8a6']",
      "['#f97316','#ef4444','#facc15','#84cc16','#06b6d4','#c084fc','#fbbf24']",
      "['#34d399','#2dd4bf','#60a5fa','#818cf8','#f472b6','#fb923c','#facc15']",
    ];
    const dropTick = Math.max(18, Math.round((24 + (sv.seed % 6)) / sv.speedMul));
    const prefillRows = sv.layoutVariant === 0 ? 0 : sv.layoutVariant;
    const tetColStr = tetPalettes[sv.seed % tetPalettes.length];
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">${sv.badgePrefix}${ui.tetrisLabel}</span><span class="pill" id="sc">${ui.score}: 0</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div style="position:absolute;bottom:6px;left:0;right:0;display:flex;justify-content:center;gap:6px;z-index:10">
  <button class="btn" onclick="step(-1,0)">◀</button><button class="btn" onclick="rot()">↻</button><button class="btn" onclick="step(0,1)">▼</button><button class="btn" onclick="step(1,0)">▶</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d'),W=10,H=16,S=16,OX=80,OY=30;
const SH=[[[1,1,1,1]],[[1,1],[1,1]],[[0,1,0],[1,1,1]],[[1,0,0],[1,1,1]],[[0,0,1],[1,1,1]],[[1,1,0],[0,1,1]],[[0,1,1],[1,1,0]]];
const COL=${tetColStr};
let sd=${sv.seed % 99991 + 43};
function srnd(){sd=(sd*1664525+1013904223)>>>0;return sd/4294967296;}
let grid,cur,nxt,score=0,tick=0,over=false;
function newPiece(){const id=Math.floor(srnd()*SH.length);return{m:SH[id].map(r=>[...r]),c:COL[id],x:3,y:0};}
function ok(m,nx,ny){for(let r=0;r<m.length;r++)for(let c=0;c<m[r].length;c++)if(m[r][c]){const gx=nx+c,gy=ny+r;if(gx<0||gx>=W||gy>=H||(gy>=0&&grid[gy][gx]))return false;}return true;}
function rot(){if(over)return;const r=cur.m[0].map((_,i)=>cur.m.map(row=>row[i]).reverse());if(ok(r,cur.x,cur.y)){cur.m=r;playSfx('hit');}}
function step(dx,dy){
  if(over)return;
  if(ok(cur.m,cur.x+dx,cur.y+dy)){cur.x+=dx;cur.y+=dy;}
  else if(dy>0){
    cur.m.forEach((row,r)=>row.forEach((v,c)=>{if(v&&cur.y+r>=0)grid[cur.y+r][cur.x+c]=cur.c;}));
    let clr=0;grid=grid.filter(row=>{if(row.every(Boolean)){clr++;return false;}return true;});
    while(grid.length<H)grid.unshift(Array(W).fill(null));
    if(clr){score+=clr*120;playSfx('win');reportScore(score);document.getElementById('sc').textContent='${ui.score}: '+score;}
    cur=nxt;nxt=newPiece();if(!ok(cur.m,cur.x,cur.y)){over=true;playSfx('over');reportOver(score);}
  }
}
function start(){
  grid=Array.from({length:H},()=>Array(W).fill(null));
  for(let r=H-${prefillRows};r<H;r++){
    let filled=0;
    for(let c=0;c<W;c++){if(filled<7&&srnd()<0.55){grid[r][c]=COL[Math.floor(srnd()*COL.length)];filled++;}}
  }
  cur=newPiece();nxt=newPiece();score=0;over=false;reportScore(0);document.getElementById('sc').textContent='${ui.score}: 0';
}
function loop(){
  tick++;if(!over&&tick%${dropTick}===0)step(0,1);
  const bg=x.createLinearGradient(0,0,0,320);bg.addColorStop(0,'${sv.bgTop}');bg.addColorStop(1,'${sv.bgBottom}');x.fillStyle=bg;x.fillRect(0,0,320,320);
  x.strokeStyle='${sv.accent}55';x.strokeRect(OX-2,OY-2,W*S+4,H*S+4);
  for(let r=0;r<H;r++)for(let c=0;c<W;c++){if(grid[r][c]){x.fillStyle=grid[r][c];x.fillRect(OX+c*S+1,OY+r*S+1,S-2,S-2);}}
  if(!over){
    cur.m.forEach((row,r)=>row.forEach((v,c)=>{if(v){x.fillStyle=cur.c;x.fillRect(OX+(cur.x+c)*S+1,OY+(cur.y+r)*S+1,S-2,S-2);}}));
    x.fillStyle='rgba(255,255,255,0.06)';x.fillRect(252,42,56,48);
    nxt.m.forEach((row,r)=>row.forEach((v,c)=>{if(v){x.fillStyle=nxt.c;x.fillRect(258+c*10,52+r*10,9,9);}}));
  }
  else{x.fillStyle='rgba(0,0,0,0.82)';x.fillRect(OX,OY+80,W*S,70);x.fillStyle='#fff';x.font='bold 14px sans-serif';x.textAlign='center';x.fillText('${ui.gameOver} ('+score+')',160,OY+110);x.font='11px sans-serif';x.fillText('${ui.replay}',160,OY+134);}
  requestAnimationFrame(loop);
}
cv.onclick=()=>{if(over)start();else rot();};
window.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')step(-1,0);if(e.key==='ArrowRight')step(1,0);if(e.key==='ArrowDown')step(0,1);if(e.key==='ArrowUp'||e.key===' ')rot();});
start();loop();
</script>`
    );
  }

  if (archetype === 'craft_sandbox') {
    const biomes = [
      { top: '#22c55e', mid: '#92400e', deep: '#64748b', skyDay1: '#0284c7', skyDay2: '#38bdf8' },
      { top: '#f97316', mid: '#7c2d12', deep: '#334155', skyDay1: '#7c2d12', skyDay2: '#fb923c' },
      { top: '#67e8f9', mid: '#1e3a8a', deep: '#475569', skyDay1: '#0369a1', skyDay2: '#bae6fd' },
      { top: '#a855f7', mid: '#4c1d95', deep: '#1e293b', skyDay1: '#3b0764', skyDay2: '#a855f7' },
    ];
    const bm = biomes[sv.seed % biomes.length];
    const heightModes = ['hills', 'valley', 'cliff', 'plateau'];
    const hMode = heightModes[sv.layoutVariant % heightModes.length];
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">${sv.badgePrefix}${visuals.heroIcon} ${escHtml(title.slice(0, 16))}</span><span class="pill" id="sc">0 · ⛏️</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div style="position:absolute;bottom:6px;left:8px;right:8px;display:flex;justify-content:center;gap:6px;z-index:10">
  <button class="btn" onclick="mode='mine';upd()">⛏️</button>
  <button class="btn" onclick="mode='wood';upd()">🪵</button>
  <button class="btn" onclick="mode='torch';upd()">🔦</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d'),COLS=10,ROWS=8,CW=32,CH=32,OY=34,HMODE='${hMode}';
const COL={sky:'transparent',grass:'${bm.top}',dirt:'${bm.mid}',stone:'${bm.deep}',gold:'#facc15',diamond:'#38bdf8',wood:'#b45309',torch:'#f97316'};
let sd=${sv.seed % 99991 + 59};
function srnd(){sd=(sd*1664525+1013904223)>>>0;return sd/4294967296;}
let world=[],score=0,mode='mine',day=${(sv.seed % 6)},mob={x:260,y:OY+CH*1.5,vx:${(-1.1 * sv.speedMul).toFixed(2)}};
function surfaceRow(c){
  if(HMODE==='hills')return 2+Math.round(Math.sin(c*0.8));
  if(HMODE==='valley')return c>2&&c<7?3:1;
  if(HMODE==='cliff')return c<5?1:3;
  return c%3===0?2:3;
}
function gen(){
  world=Array.from({length:ROWS},()=>Array(COLS).fill('sky'));score=0;reportScore(0);
  for(let c=0;c<COLS;c++){
    const sr=surfaceRow(c);
    for(let r=sr;r<ROWS;r++){
      if(r===sr)world[r][c]='grass';
      else if(r===sr+1)world[r][c]='dirt';
      else{const rnd=srnd();world[r][c]=rnd<0.17?'diamond':rnd<0.36?'gold':'stone';}
    }
  }
  upd();
}
function upd(){document.getElementById('sc').textContent=score+' pts · '+(mode==='mine'?'⛏️':mode==='wood'?'🪵':'🔦');}
cv.onclick=(e)=>{
  const rect=cv.getBoundingClientRect();
  const px=(e.clientX-rect.left)*(320/rect.width),py=(e.clientY-rect.top)*(320/rect.height);
  if(Math.hypot(px-mob.x,py-mob.y)<26){score+=60;playSfx('win');mob.x=Math.random()>0.5?20:300;reportScore(score);upd();return;}
  const c=Math.floor(px/CW),r=Math.floor((py-OY)/CH);
  if(r<0||r>=ROWS||c<0||c>=COLS)return;
  if(mode==='mine'&&world[r][c]!=='sky'){
    const b=world[r][c];score+=(b==='diamond'?120:b==='gold'?60:20);world[r][c]='sky';playSfx('hit');reportScore(score);upd();
  }else if(mode!=='mine'&&world[r][c]==='sky'){world[r][c]=mode;score+=10;playSfx('coin');reportScore(score);upd();}
};
function loop(){
  day=(day+0.005)%(Math.PI*2);const isNight=Math.sin(day)<0;
  const g=x.createLinearGradient(0,0,0,320);g.addColorStop(0,isNight?'#060d20':'${bm.skyDay1}');g.addColorStop(1,isNight?'#0f172a':'${bm.skyDay2}');x.fillStyle=g;x.fillRect(0,0,320,320);
  x.font='18px sans-serif';x.textAlign='center';x.fillText(isNight?'🌙':'☀️',280,55);
  for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){
    const t=world[r][c];if(t!=='sky'){
      if(t==='torch'){x.fillStyle='rgba(250,204,21,0.28)';x.beginPath();x.arc(c*CW+16,OY+r*CH+16,28,0,6.28);x.fill();x.fillText('🔥',c*CW+16,OY+r*CH+16);}
      else{x.fillStyle=COL[t];x.fillRect(c*CW+1,OY+r*CH+1,CW-2,CH-2);if(t==='diamond'||t==='gold'){x.fillStyle='#fff';x.fillRect(c*CW+10,OY+r*CH+10,7,7);}}
    }
  }
  mob.x+=mob.vx;if(mob.x<16||mob.x>304)mob.vx*=-1;
  x.font='22px sans-serif';x.textBaseline='middle';x.fillText(isNight?'${visuals.enemyIcon}':'${visuals.bonusIcon}',mob.x,mob.y);
  requestAnimationFrame(loop);
}
gen();loop();
</script>`
    );
  }

  if (archetype === 'tower_defense') {
    const mapConfigs = [
      {
        path: '[[0,160],[90,160],[90,85],[220,85],[220,235],[320,235]]',
        pads: '[[48,118],[145,128],[145,45],[175,190],[265,190],[265,275]]',
      },
      {
        path: '[[0,75],[240,75],[240,245],[80,245],[80,155],[320,155]]',
        pads: '[[70,115],[170,115],[280,155],[150,200],[40,210],[200,282]]',
      },
      {
        path: '[[0,245],[75,245],[135,90],[205,235],[260,95],[320,95]]',
        pads: '[[45,190],[105,155],[165,165],[225,165],[285,145],[135,270]]',
      },
      {
        path: '[[0,155],[65,155],[65,55],[255,55],[255,255],[140,255],[140,165],[320,165]]',
        pads: '[[110,105],[205,105],[205,205],[100,215],[295,125],[295,215]]',
      },
    ];
    const mc = mapConfigs[sv.layoutVariant % mapConfigs.length];
    const startGold = 110 + (sv.seed % 5) * 10;
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">${sv.badgePrefix}🏰 ${escHtml(title.slice(0, 16))}</span><span class="pill" id="sc">💰 ${startGold} · ❤️ 5 · 0</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div style="position:absolute;bottom:6px;left:0;right:0;display:flex;justify-content:center;gap:6px;z-index:10">
  <button class="btn" onclick="kind='laser'">${ui.laserBtn}</button>
  <button class="btn" style="background:linear-gradient(90deg,#a855f7,#ec4899)" onclick="kind='frost'">${ui.frostBtn}</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
const path=${mc.path};
const pads=${mc.pads};
let gold=${startGold},score=0,lives=5,kind='laser',towers=[],mobs=[],shots=[],f=0,over=false;
function start(){gold=${startGold};score=0;lives=5;towers=[];mobs=[];shots=[];over=false;reportScore(0);}
cv.onclick=(e)=>{
  if(over){start();return;}
  const rect=cv.getBoundingClientRect();const px=(e.clientX-rect.left)*(320/rect.width),py=(e.clientY-rect.top)*(320/rect.height);
  const cost=kind==='frost'?70:50;
  for(const [tx,ty] of pads){
    if(Math.hypot(px-tx,py-ty)<24&&!towers.some(t=>t.x===tx&&t.y===ty)&&gold>=cost){
      gold-=cost;playSfx('coin');towers.push({x:tx,y:ty,k:kind,cd:0});break;
    }
  }
};
function loop(){
  f++;const bg=x.createLinearGradient(0,0,0,320);bg.addColorStop(0,'${sv.bgTop}');bg.addColorStop(1,'${sv.bgBottom}');x.fillStyle=bg;x.fillRect(0,0,320,320);
  x.strokeStyle='#334155';x.lineWidth=22;x.lineCap='round';x.lineJoin='round';x.beginPath();path.forEach(([px,py],i)=>i?x.lineTo(px,py):x.moveTo(px,py));x.stroke();
  x.strokeStyle='${sv.accent}44';x.lineWidth=2;x.stroke();
  pads.forEach(([px,py])=>{x.fillStyle='rgba(16,185,129,0.22)';x.beginPath();x.arc(px,py,14,0,6.28);x.fill();x.strokeStyle='${sv.accent}';x.lineWidth=1.5;x.stroke();});
  if(!over&&f%${Math.max(44, 62 - (sv.seed % 14))}===0)mobs.push({seg:0,x:path[0][0],y:path[0][1],hp:3+Math.floor(score/220),spd:(1.12+Math.min(1.3,score/950))*${sv.speedMul},slow:0});
  mobs.forEach(m=>{
    const [tx,ty]=path[m.seg+1]||[330,path[path.length-1][1]];const dx=tx-m.x,dy=ty-m.y,d=Math.hypot(dx,dy);
    const sp=m.slow>0?m.spd*0.45:m.spd;if(m.slow>0)m.slow--;
    if(d<2.5){m.seg++;if(m.seg>=path.length-1){m.dead=true;lives--;if(lives<=0){over=true;playSfx('over');reportOver(score);}}}
    else{m.x+=dx/d*sp;m.y+=dy/d*sp;}
  });
  towers.forEach(t=>{
    x.fillStyle=t.k==='frost'?'${sv.secondaryAccent}':'${sv.accent}';x.beginPath();x.arc(t.x,t.y,11,0,6.28);x.fill();
    if(t.cd>0)t.cd--;
    else{const tgt=mobs.find(m=>!m.dead&&Math.hypot(m.x-t.x,m.y-t.y)<108);if(tgt){t.cd=t.k==='frost'?34:24;shots.push({x:t.x,y:t.y,vx:(tgt.x-t.x)/8,vy:(tgt.y-t.y)/8,k:t.k});}}
  });
  shots.forEach(s=>{
    s.x+=s.vx;s.y+=s.vy;x.fillStyle=s.k==='frost'?'#c084fc':'#facc15';x.beginPath();x.arc(s.x,s.y,3.5,0,6.28);x.fill();
    mobs.forEach(m=>{if(!m.dead&&Math.hypot(m.x-s.x,m.y-s.y)<13){m.hp--;if(s.k==='frost')m.slow=80;s.hit=true;if(m.hp<=0){m.dead=true;gold+=22;score+=50;playSfx('hit');reportScore(score);}}});
  });
  shots=shots.filter(s=>!s.hit&&s.x>=0&&s.x<=320);mobs=mobs.filter(m=>!m.dead);
  mobs.forEach(m=>{x.fillStyle=m.slow>0?'#38bdf8':'#f43f5e';x.beginPath();x.arc(m.x,m.y,9,0,6.28);x.fill();x.font='12px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('${visuals.enemyIcon}',m.x,m.y);});
  document.getElementById('sc').textContent='💰 '+gold+' · ❤️ '+lives+' · '+score;
  if(over){x.fillStyle='rgba(0,0,0,0.85)';x.fillRect(0,0,320,320);x.fillStyle='#fff';x.font='bold 15px sans-serif';x.textAlign='center';x.fillText('${ui.gameOver} · '+score,160,150);x.font='12px sans-serif';x.fillText('${ui.replay}',160,176);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
    );
  }

  if (archetype === 'rhythm_piano') {
    const scales = [
      { freq: '[261.6,329.6,392.0,523.2]', cols: "['#06b6d4','#a855f7','#ec4899','#f59e0b']", wave: 'triangle' },
      { freq: '[293.7,349.2,440.0,587.3]', cols: "['#38bdf8','#34d399','#facc15','#fb7185']", wave: 'sine' },
      { freq: '[220.0,261.6,329.6,440.0]', cols: "['#a855f7','#ec4899','#f43f5e','#38bdf8']", wave: 'sawtooth' },
      { freq: '[329.6,392.0,493.9,659.3]', cols: "['#10b981','#06b6d4','#f59e0b','#f472b6']", wave: 'triangle' },
    ];
    const sc = scales[sv.seed % scales.length];
    const spawnRate = Math.max(17, Math.round((22 + (sv.seed % 6)) / sv.speedMul));
    const noteSpeed = (3.4 + (sv.layoutVariant * 0.35)) * sv.speedMul;
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">${sv.badgePrefix}🎹 ${escHtml(title.slice(0, 16))}</span><span class="pill" id="sc">${ui.score}: 0 · 🔥 0</span></div>
<canvas id="c" width="320" height="320"></canvas>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d'),CW=80,HIT_Y=265;
const FREQ=${sc.freq},COLS_C=${sc.cols};
let notes=[],flashes=[0,0,0,0],score=0,combo=0,f=0,actx=null;
window.addEventListener('message',function(e){if(e&&e.data&&e.data.type==='multiscroll_mute'&&actx){try{if(e.data.muted&&actx.state==='running')actx.suspend();else if(!e.data.muted&&actx.state==='suspended')actx.resume();}catch(err){}}});
function beep(col){if(window.__msMuted)return;try{if(!actx)actx=new(window.AudioContext||window.webkitAudioContext)();if(actx.state==='suspended')actx.resume();const o=actx.createOscillator(),g=actx.createGain();o.frequency.value=FREQ[col];o.type='${sc.wave}';g.gain.setValueAtTime(0.16,actx.currentTime);g.gain.exponentialRampToValueAtTime(0.001,actx.currentTime+0.22);o.connect(g);g.connect(actx.destination);o.start();o.stop(actx.currentTime+0.22);}catch(e){}}
function tapCol(col){
  beep(col);flashes[col]=10;
  const idx=notes.findIndex(n=>n.col===col&&Math.abs(n.y-HIT_Y)<38);
  if(idx>=0){const hit=notes.splice(idx,1)[0];combo++;score+=(hit.dbl?90:50)+combo*10;reportScore(score);}else{combo=0;}
  document.getElementById('sc').textContent='${ui.score}: '+score+' · 🔥 '+combo;
}
cv.onpointerdown=(e)=>{const r=cv.getBoundingClientRect();const col=Math.floor(((e.clientX-r.left)*(320/r.width))/CW);tapCol(Math.max(0,Math.min(3,col)));};
window.addEventListener('keydown',e=>{const k={'d':0,'f':1,'j':2,'k':3,'ArrowLeft':0,'ArrowDown':1,'ArrowUp':2,'ArrowRight':3}[e.key];if(k!==undefined)tapCol(k);});
function loop(){
  f++;if(f%${spawnRate}===0)notes.push({col:Math.floor(Math.random()*4),y:-20,dbl:Math.random()<0.22});
  const bg=x.createLinearGradient(0,0,0,320);bg.addColorStop(0,'${sv.bgTop}');bg.addColorStop(1,'${sv.bgBottom}');x.fillStyle=bg;x.fillRect(0,0,320,320);
  for(let i=0;i<4;i++){
    if(flashes[i]>0){flashes[i]--;x.fillStyle=COLS_C[i]+'33';x.fillRect(i*CW,0,CW,320);}
    x.strokeStyle='rgba(255,255,255,0.08)';x.strokeRect(i*CW,0,CW,320);
    x.fillStyle='rgba(255,255,255,0.08)';x.fillRect(i*CW+4,HIT_Y-16,CW-8,32);
  }
  x.strokeStyle='${sv.accent}';x.beginPath();x.moveTo(0,HIT_Y);x.lineTo(320,HIT_Y);x.stroke();
  notes.forEach(n=>{n.y+=${noteSpeed.toFixed(2)};x.fillStyle=n.dbl?'#facc15':COLS_C[n.col];x.fillRect(n.col*CW+8,n.y-14,CW-16,28);if(n.dbl){x.font='14px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('${visuals.bonusIcon}',n.col*CW+40,n.y);}});
  notes=notes.filter(n=>{if(n.y>325){combo=0;return false;}return true;});
  requestAnimationFrame(loop);
}
reportScore(0);loop();
</script>`
    );
  }

  if (archetype === 'aim_shooter') {
    const aimModes = ['classic_float', 'wave_sine', 'shrinking_orb', 'dash_blink'];
    const aimMode = aimModes[sv.layoutVariant % aimModes.length];
    const roundSec = 25 + (sv.seed % 3) * 5;
    const initCount = 4 + (sv.seed % 3);
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">${sv.badgePrefix}🎯 ${escHtml(title.slice(0, 16))}</span><span class="pill" id="sc">${ui.score}: 0 · ⏱️ ${roundSec}s</span></div>
<canvas id="c" width="320" height="320"></canvas>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d'),AIM_MODE='${aimMode}';
let tgts=[],pops=[],score=0,timeLeft=${roundSec},over=false,cx=160,cy=160,f=0;
function spawn(){const isFast=Math.random()<0.28;tgts.push({x:30+Math.random()*260,y:54+Math.random()*226,vx:(Math.random()-0.5)*(isFast?4.4:2.7)*${sv.speedMul},vy:(Math.random()-0.5)*(isFast?4.4:2.7)*${sv.speedMul},r:isFast?15:19,ph:Math.random()*6,icon:isFast?'${visuals.bonusIcon}':'${visuals.enemyIcon}',pts:isFast?200:100});}
function start(){tgts=[];pops=[];score=0;timeLeft=${roundSec};over=false;reportScore(0);for(let i=0;i<${initCount};i++)spawn();}
setInterval(()=>{if(!over){timeLeft--;if(timeLeft<=0){over=true;playSfx('over');reportOver(score);}}},1000);
cv.onpointermove=(e)=>{const r=cv.getBoundingClientRect();cx=(e.clientX-r.left)*(320/r.width);cy=(e.clientY-r.top)*(320/r.height);};
cv.onpointerdown=(e)=>{
  if(over){start();return;}
  const r=cv.getBoundingClientRect();const px=(e.clientX-r.left)*(320/r.width),py=(e.clientY-r.top)*(320/r.height);cx=px;cy=py;
  for(let i=tgts.length-1;i>=0;i--){
    if(Math.hypot(tgts[i].x-px,tgts[i].y-py)<tgts[i].r+10){
      score+=tgts[i].pts;playSfx('coin');reportScore(score);pops.push({x:tgts[i].x,y:tgts[i].y,p:tgts[i].pts,t:16});tgts.splice(i,1);spawn();break;
    }
  }
};
function loop(){
  f++;const bg=x.createLinearGradient(0,0,0,320);bg.addColorStop(0,'${sv.bgTop}');bg.addColorStop(1,'${sv.bgBottom}');x.fillStyle=bg;x.fillRect(0,0,320,320);
  x.strokeStyle='${sv.accent}18';for(let k=40;k<320;k+=40){x.beginPath();x.moveTo(k,0);x.lineTo(k,320);x.stroke();x.beginPath();x.moveTo(0,k);x.lineTo(320,k);x.stroke();}
  x.textAlign='center';x.textBaseline='middle';
  tgts.forEach(t=>{
    t.ph+=0.08;t.x+=t.vx;t.y+=t.vy+(AIM_MODE==='wave_sine'?Math.sin(t.ph)*1.6:0);
    if(AIM_MODE==='dash_blink'&&f%90===0){t.vx*=-1.15;}
    const drawR=AIM_MODE==='shrinking_orb'?Math.max(11,t.r-Math.abs(Math.sin(t.ph))*4):t.r;
    if(t.x<22||t.x>298)t.vx*=-1;if(t.y<45||t.y>298)t.vy*=-1;
    x.fillStyle='${sv.accent}44';x.beginPath();x.arc(t.x,t.y,drawR,0,6.28);x.fill();
    x.font='22px sans-serif';x.fillText(t.icon,t.x,t.y);
  });
  pops.forEach(p=>{p.t--;x.fillStyle='#facc15';x.font='bold 13px sans-serif';x.fillText('+'+p.p+' 💥',p.x,p.y-(16-p.t));});pops=pops.filter(p=>p.t>0);
  x.strokeStyle='${sv.accent}';x.lineWidth=2;x.beginPath();x.arc(cx,cy,14,0,6.28);x.moveTo(cx-20,cy);x.lineTo(cx+20,cy);x.moveTo(cx,cy-20);x.lineTo(cx,cy+20);x.stroke();
  document.getElementById('sc').textContent='${ui.score}: '+score+' · ⏱️ '+timeLeft+'s';
  if(over){x.fillStyle='rgba(0,0,0,0.84)';x.fillRect(0,0,320,320);x.fillStyle='#fff';x.font='bold 16px sans-serif';x.fillText('${ui.gameOver} · '+score,160,150);x.font='12px sans-serif';x.fillText('${ui.replay}',160,178);}
  requestAnimationFrame(loop);
}
start();loop();
</script>`
    );
  }

  if (archetype === 'fishing_ocean') {
    const seaPalettes = [
      { sky: '#0284c7', top: '#0c4a6e', bot: '#04182b', rare: '🐋', common: '🐠', bad: '🪼' },
      { sky: '#0f766e', top: '#134e4a', bot: '#042f2e', rare: '🦈', common: '🐡', bad: '🦀' },
      { sky: '#1d4ed8', top: '#1e1b4b', bot: '#09071a', rare: '🐙', common: '🐟', bad: '⚡' },
      { sky: '#0369a1', top: '#075985', bot: '#082f49', rare: '🐬', common: '🦐', bad: '🪼' },
    ];
    const sp = seaPalettes[sv.seed % seaPalettes.length];
    const hookSpd = (5.0 + sv.layoutVariant * 0.45) * sv.speedMul;
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">${sv.badgePrefix}🎣 ${escHtml(title.slice(0, 16))}</span><span class="pill" id="sc">${ui.score}: 0</span></div>
<canvas id="c" width="320" height="320"></canvas>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
let hx=160,hy=80,dir=0,fish=[],score=0,f=0;
function start(){fish=[];score=0;hy=80;dir=0;reportScore(0);for(let i=0;i<${7 + (sv.seed % 3)};i++)spawn();}
function spawn(){const r=Math.random();const isBad=r<0.2;const isRare=r>0.82;fish.push({x:Math.random()*320,y:105+Math.random()*195,vx:(Math.random()>0.5?1:-1)*(1.1+Math.random()*1.6)*${sv.speedMul},ph:Math.random()*6,icon:isBad?'${sp.bad}':isRare?'${sp.rare}':'${sp.common}',pts:isBad?-60:isRare?180:70});}
cv.onpointerdown=(e)=>{const r=cv.getBoundingClientRect();hx=(e.clientX-r.left)*(320/r.width);if(dir===0){dir=1;playSfx('hit');}};
window.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')hx=Math.max(20,hx-18);if(e.key==='ArrowRight')hx=Math.min(300,hx+18);if(e.key===' ')if(dir===0){dir=1;playSfx('hit');}});
function loop(){
  f++;x.fillStyle='${sp.sky}';x.fillRect(0,0,320,58);const wg=x.createLinearGradient(0,58,0,320);wg.addColorStop(0,'${sp.top}');wg.addColorStop(1,'${sp.bot}');x.fillStyle=wg;x.fillRect(0,58,320,262);
  if(dir===1){hy+=${hookSpd.toFixed(2)};if(hy>=300)dir=-1;}else if(dir===-1){hy-=${(hookSpd * 1.1).toFixed(2)};if(hy<=80){hy=80;dir=0;}}
  x.strokeStyle='#e2e8f0';x.lineWidth=2;x.beginPath();x.moveTo(hx,40);x.lineTo(hx,hy);x.stroke();
  x.font='18px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('🪝',hx,hy);
  for(let i=fish.length-1;i>=0;i--){
    const fi=fish[i];fi.ph+=0.06;fi.x+=fi.vx;if(${sv.layoutVariant >= 2 ? 'true' : 'false'})fi.y+=Math.sin(fi.ph)*0.5;
    if(fi.x<-20||fi.x>340)fi.vx*=-1;
    x.font='22px sans-serif';x.fillText(fi.icon,fi.x,fi.y);
    if(Math.hypot(fi.x-hx,fi.y-hy)<22){
      score=Math.max(0,score+fi.pts);playSfx(fi.pts>0?'win':'over');reportScore(score);
      fish.splice(i,1);spawn();dir=-1;
    }
  }
  document.getElementById('sc').textContent='${ui.score}: '+score;
  requestAnimationFrame(loop);
}
start();loop();
</script>`
    );
  }

  if (archetype === 'tycoon_clicker') {
    const startC1 = 20 + (sv.seed % 4) * 5;
    const startC2 = 50 + (sv.layoutVariant * 15);
    const tapGain = 1 + (sv.seed % 2);
    const autoGain = 4 + (sv.seed % 4);
    const tapShapes = ['999px', '22px', '14px', '999px'];
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">${sv.badgePrefix}${visuals.bonusIcon} ${escHtml(title.slice(0, 16))}</span><span class="pill" id="sc">0</span></div>
<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:38px 16px 14px">
  <button id="tap" style="width:120px;height:120px;border-radius:${tapShapes[sv.layoutVariant % 4]};border:3px solid ${sv.accent};background:radial-gradient(circle,${sv.bgTop},${sv.bgBottom});font-size:46px;cursor:pointer;box-shadow:0 0 28px ${sv.accent}55;transition:transform 0.08s">${visuals.heroIcon}</button>
  <div id="pps" style="font-size:11px;color:#94a3b8">+${tapGain} / ${ui.perClickUnit} · 0 / ${ui.perSecUnit}</div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;width:100%">
    <button class="btn" id="u1" onclick="buy(1)">${visuals.weaponIcon} +2 · ${startC1}</button>
    <button class="btn" id="u2" onclick="buy(2)">${visuals.bonusIcon} +${autoGain}/s · ${startC2}</button>
  </div>
</div>
<script>
let pts=0,perClick=${tapGain},perSec=0,c1=${startC1},c2=${startC2};
const tap=document.getElementById('tap');
tap.onclick=()=>{pts+=perClick;playSfx('coin');tap.style.transform='scale(0.92) rotate(${(sv.seed % 11) - 5}deg)';setTimeout(()=>tap.style.transform='scale(1)',80);upd();};
function buy(id){if(id===1&&pts>=c1){pts-=c1;perClick+=2;c1=Math.floor(c1*1.55);playSfx('win');}if(id===2&&pts>=c2){pts-=c2;perSec+=${autoGain};c2=Math.floor(c2*1.65);playSfx('win');}upd();}
function upd(){
  reportScore(pts);document.getElementById('sc').textContent='${ui.score}: '+pts;
  document.getElementById('pps').textContent='+'+perClick+' / ${ui.perClickUnit} · +'+perSec+' / ${ui.perSecUnit}';
  document.getElementById('u1').textContent='${visuals.weaponIcon} +2 · '+c1;
  document.getElementById('u2').textContent='${visuals.bonusIcon} +${autoGain}/s · '+c2;
}
setInterval(()=>{if(perSec>0){pts+=perSec;upd();}},1000);
upd();
</script>`
    );
  }

  if (archetype === 'brick_breaker') {
    const brickLayouts = ['rows', 'pyramid', 'checker', 'fortress'];
    const blayout = brickLayouts[sv.layoutVariant % brickLayouts.length];
    const hasBumper = sv.layoutVariant >= 2;
    const initSpd = (2.8 * sv.speedMul).toFixed(2);
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">${sv.badgePrefix}🧱 ${escHtml(title.slice(0, 15))}</span><span class="pill" id="sc">${ui.score}: 0 · ❤️❤️❤️</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div id="ov" style="position:absolute;inset:0;background:rgba(5,6,11,0.86);backdrop-filter:blur(6px);display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;z-index:20;">
  <div id="ovTitle" style="font-size:20px;font-weight:900;color:${sv.accent}">${ui.gameOver}</div>
  <div id="ovSub" style="font-size:12px;color:#cbd5e1;font-weight:700"></div>
  <button class="btn" id="repBtn">${ui.replay}</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d'),BLAYOUT='${blayout}',HAS_BMP=${hasBumper ? 'true' : 'false'};
let px=160,pw=${68 + (sv.seed % 12)},bx=160,by=245,vx=${initSpd},vy=-3.1,bricks=[],pups=[],parts=[],lives=3,score=0,lvl=1,over=false,bmpX=160,bmpVx=1.6;
const cols=['${sv.accent}','${sv.secondaryAccent}','#facc15','#10b981','#a855f7'];
function makeBricks(){
  bricks=[];
  const rows=4+Math.min(2,lvl-1);
  for(let r=0;r<rows;r++){
    for(let c=0;c<7;c++){
      if(BLAYOUT==='pyramid' && Math.abs(c-3)>r+1) continue;
      if(BLAYOUT==='checker' && (r+c)%2===1 && r>0) continue;
      if(BLAYOUT==='fortress' && c===3 && r>0 && r<rows-1) continue;
      bricks.push({x:14+c*42,y:44+r*20,w:38,h:14,hp:r===0?2:1,col:cols[(r+c)%cols.length]});
    }
  }
}
function start(){px=160;pw=${68 + (sv.seed % 12)};bx=160;by=245;vx=${initSpd};vy=-3.1;lives=3;score=0;lvl=1;over=false;pups=[];parts=[];document.getElementById('ov').style.display='none';makeBricks();reportScore(0);}
document.getElementById('repBtn').onclick=start;
cv.onpointermove=(e)=>{const r=cv.getBoundingClientRect();px=Math.max(pw/2+4,Math.min(316-pw/2,(e.clientX-r.left)*(320/r.width)));};
cv.onpointerdown=(e)=>{const r=cv.getBoundingClientRect();px=Math.max(pw/2+4,Math.min(316-pw/2,(e.clientX-r.left)*(320/r.width)));};
window.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='a')px=Math.max(pw/2+4,px-22);if(e.key==='ArrowRight'||e.key==='d')px=Math.min(316-pw/2,px+22);});
function step(){
  if(!over){
    if(HAS_BMP){bmpX+=bmpVx;if(bmpX<40||bmpX>280)bmpVx*=-1;if(Math.abs(bx-bmpX)<24&&Math.abs(by-185)<10){vy*=-1;by=vy>0?196:174;playSfx('hit');}}
    bx+=vx;by+=vy;
    if(bx<8){bx=8;vx=Math.abs(vx);}if(bx>312){bx=312;vx=-Math.abs(vx);}
    if(by<38){by=38;vy=Math.abs(vy);}
    if(vy>0 && by>=280 && by<=294 && Math.abs(bx-px)<=pw/2+6){
      const hitPos=(bx-px)/(pw/2);
      vx=hitPos*4.2;vy=-Math.abs(vy)*1.015;playSfx('hit');
    }
    for(let i=bricks.length-1;i>=0;i--){
      const b=bricks[i];
      if(bx+6>b.x && bx-6<b.x+b.w && by+6>b.y && by-6<b.y+b.h){
        vy*=-1;b.hp--;
        if(b.hp<=0){
          score+=35*lvl;reportScore(score);playSfx('coin');
          for(let k=0;k<6;k++)parts.push({x:b.x+19,y:b.y+7,vx:(Math.random()-0.5)*3,vy:(Math.random()-0.5)*3,col:b.col,l:18});
          if(Math.random()<0.22)pups.push({x:b.x+19,y:b.y+7,vy:1.8});
          bricks.splice(i,1);
        } else {playSfx('hit');}
        break;
      }
    }
    for(let i=pups.length-1;i>=0;i--){
      pups[i].y+=pups[i].vy;
      if(Math.abs(pups[i].x-px)<pw/2+8 && Math.abs(pups[i].y-286)<14){pw=Math.min(115,pw+18);score+=50;playSfx('win');pups.splice(i,1);}
      else if(pups[i].y>325)pups.splice(i,1);
    }
    if(bricks.length===0){lvl++;score+=200;playSfx('win');makeBricks();bx=160;by=245;vy=-3.2;}
    if(by>326){
      lives--;playSfx('over');
      if(lives<=0){over=true;reportOver(score);document.getElementById('ovSub').textContent='${ui.score}: '+score;document.getElementById('ov').style.display='flex';}
      else{bx=px;by=250;vx=(Math.random()>0.5?2.6:-2.6);vy=-3.1;}
    }
  }
  parts.forEach(p=>{p.x+=p.vx;p.y+=p.vy;p.l--;});parts=parts.filter(p=>p.l>0);
  const bg=x.createLinearGradient(0,0,0,320);bg.addColorStop(0,'${sv.bgTop}');bg.addColorStop(1,'${sv.bgBottom}');x.fillStyle=bg;x.fillRect(0,0,320,320);
  if(HAS_BMP){x.fillStyle='${sv.secondaryAccent}';x.fillRect(bmpX-20,181,40,8);}
  bricks.forEach(b=>{x.fillStyle=b.col;x.fillRect(b.x,b.y,b.w,b.h);if(b.hp>1){x.strokeStyle='#fff';x.lineWidth=1.5;x.strokeRect(b.x+1,b.y+1,b.w-2,b.h-2);}});
  pups.forEach(p=>{x.font='15px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('${visuals.bonusIcon}',p.x,p.y);});
  parts.forEach(p=>{x.fillStyle=p.col;x.fillRect(p.x,p.y,3,3);});
  x.fillStyle='${sv.accent}';x.beginPath();x.roundRect(px-pw/2,282,pw,11,5);x.fill();
  x.fillStyle='#fff';x.beginPath();x.arc(bx,by,6,0,6.28);x.fill();
  document.getElementById('sc').textContent='${ui.score}: '+score+' · '+'❤️'.repeat(Math.max(0,lives));
  requestAnimationFrame(step);
}
start();step();
</script>`
    );
  }

  if (archetype === 'tennis_pong') {
    const courts = ['#0f2e1c', '#0b1838', '#451a03', '#0c2742'];
    const courtCol = courts[sv.seed % courts.length];
    const hasCenterBumper = sv.layoutVariant >= 2;
    const goalWin = sv.seed % 2 === 0 ? 7 : 5;
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">${sv.badgePrefix}🎾 ${escHtml(title.slice(0, 14))}</span><span class="pill" id="sc">0 - 0</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div id="ov" style="position:absolute;inset:0;background:rgba(5,6,11,0.86);display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;z-index:20;">
  <div id="ovT" style="font-size:20px;font-weight:900;color:${sv.accent}">${ui.victory}</div>
  <button class="btn" id="repBtn">${ui.replay}</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d'),HAS_B=${hasCenterBumper ? 'true' : 'false'};
let px=160,ax=160,bx=160,by=160,vx=2.6,vy=3.2,ps=0,as=0,over=false,smash=0,bmX=160,bmV=1.4;
function resetBall(dir){bx=160;by=160;vx=(Math.random()-0.5)*3.4;vy=dir*3.2*${sv.speedMul};}
function start(){ps=0;as=0;px=160;ax=160;over=false;document.getElementById('ov').style.display='none';resetBall(1);reportScore(0);}
document.getElementById('repBtn').onclick=start;
cv.onpointermove=(e)=>{const r=cv.getBoundingClientRect();px=Math.max(36,Math.min(284,(e.clientX-r.left)*(320/r.width)));};
cv.onpointerdown=(e)=>{const r=cv.getBoundingClientRect();px=Math.max(36,Math.min(284,(e.clientX-r.left)*(320/r.width)));smash=12;};
window.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='a')px=Math.max(36,px-24);if(e.key==='ArrowRight'||e.key==='d')px=Math.min(284,px+24);if(e.key===' ')smash=12;});
function step(){
  if(!over){
    if(smash>0)smash--;
    if(HAS_B){bmX+=bmV;if(bmX<60||bmX>260)bmV*=-1;if(Math.hypot(bx-bmX,by-160)<17){vy*=-1;vx+=bmV*0.5;playSfx('hit');}}
    bx+=vx;by+=vy;
    if(bx<10||bx>310){vx*=-1;bx=Math.max(10,Math.min(310,bx));}
    ax+=(bx-ax)*${(0.072 * sv.speedMul).toFixed(3)};ax=Math.max(36,Math.min(284,ax));
    if(vy>0 && by>=278 && by<=292 && Math.abs(bx-px)<38){
      vx=((bx-px)/34)*4.4;vy=-(smash>0?4.8:3.6)*${sv.speedMul};playSfx('hit');
    }
    if(vy<0 && by<=48 && by>=36 && Math.abs(bx-ax)<38){
      vx=((bx-ax)/34)*3.8;vy=3.4*${sv.speedMul};playSfx('hit');
    }
    if(by>325){as++;playSfx('over');resetBall(-1);}
    if(by<18){ps++;playSfx('win');reportScore(ps*100);resetBall(1);}
    if(ps>=${goalWin}||as>=${goalWin}){over=true;document.getElementById('ovT').textContent=ps>=${goalWin}?'${ui.victory}':'${ui.gameOver}';document.getElementById('ov').style.display='flex';reportOver(ps*100);}
  }
  x.fillStyle='${courtCol}';x.fillRect(0,0,320,320);
  x.strokeStyle='rgba(255,255,255,0.28)';x.lineWidth=2;x.strokeRect(18,28,284,274);
  x.setLineDash([6,6]);x.beginPath();x.moveTo(18,160);x.lineTo(302,160);x.stroke();x.setLineDash([]);
  if(HAS_B){x.fillStyle='${sv.secondaryAccent}';x.beginPath();x.arc(bmX,160,11,0,6.28);x.fill();}
  x.fillStyle='${sv.secondaryAccent}';x.beginPath();x.roundRect(ax-32,36,64,9,4);x.fill();
  x.fillStyle=smash>0?'#facc15':'${sv.accent}';x.beginPath();x.roundRect(px-32,282,64,10,5);x.fill();
  x.fillStyle='#bef264';x.beginPath();x.arc(bx,by,7,0,6.28);x.fill();
  document.getElementById('sc').textContent=ps+' - '+as;
  requestAnimationFrame(step);
}
start();step();
</script>`
    );
  }

  if (archetype === 'flappy_sky') {
    const pipeHalfGap = 38 + (sv.seed % 4) * 3;
    const movingPipes = sv.layoutVariant >= 2;
    const spawnModulo = Math.max(58, Math.round(74 / sv.speedMul));
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">${sv.badgePrefix}${visuals.heroIcon} ${escHtml(title.slice(0, 15))}</span><span class="pill" id="sc">${ui.score}: 0</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div id="ov" style="position:absolute;inset:0;background:rgba(5,6,11,0.86);display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;z-index:20;">
  <div style="font-size:20px;font-weight:900;color:${sv.accent}">${ui.gameOver}</div>
  <div id="ovS" style="font-size:12px;color:#fff"></div>
  <button class="btn" id="repBtn">${ui.replay}</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d'),HGAP=${pipeHalfGap},MOV=${movingPipes ? 'true' : 'false'};
let py=160,vy=0,pipes=[],coins=[],score=0,f=0,over=false;
function start(){py=150;vy=0;pipes=[];coins=[];score=0;f=0;over=false;document.getElementById('ov').style.display='none';reportScore(0);}
function flap(){if(over)return;vy=-4.8;playSfx('hit');}
document.getElementById('repBtn').onclick=start;
cv.onpointerdown=flap;
window.addEventListener('keydown',e=>{if(e.key===' '||e.key==='ArrowUp'){e.preventDefault();flap();}});
function step(){
  f++;
  if(!over){
    vy+=0.26;py+=vy;
    if(f%${spawnModulo}===0){
      const gapY=85+Math.random()*140;
      pipes.push({x:330,gap:gapY,base:gapY,ph:Math.random()*6,pass:false});
      coins.push({x:344,y:gapY});
    }
    for(let i=pipes.length-1;i>=0;i--){
      const p=pipes[i];p.x-=2.3*${sv.speedMul};p.ph+=0.05;
      if(MOV)p.gap=p.base+Math.sin(p.ph)*20;
      if(!p.pass && p.x<70){p.pass=true;score+=25;reportScore(score);playSfx('coin');}
      if(Math.abs(p.x-72)<18 && (py<p.gap-HGAP||py>p.gap+HGAP)){over=true;}
      if(p.x<-30)pipes.splice(i,1);
    }
    for(let i=coins.length-1;i>=0;i--){
      coins[i].x-=2.3*${sv.speedMul};
      if(Math.hypot(coins[i].x-72,coins[i].y-py)<18){score+=40;playSfx('win');reportScore(score);coins.splice(i,1);}
      else if(coins[i].x<-20)coins.splice(i,1);
    }
    if(py<22||py>308)over=true;
    if(over){playSfx('over');reportOver(score);document.getElementById('ovS').textContent='${ui.score}: '+score;document.getElementById('ov').style.display='flex';}
  }
  const g=x.createLinearGradient(0,0,0,320);g.addColorStop(0,'${sv.bgTop}');g.addColorStop(1,'${sv.bgBottom}');x.fillStyle=g;x.fillRect(0,0,320,320);
  pipes.forEach(p=>{
    x.fillStyle='${sv.accent}';x.fillRect(p.x-14,0,28,p.gap-HGAP);x.fillRect(p.x-14,p.gap+HGAP,28,320);
    x.fillStyle='${sv.secondaryAccent}';x.fillRect(p.x-16,p.gap-HGAP-6,32,6);x.fillRect(p.x-16,p.gap+HGAP,32,6);
  });
  coins.forEach(c=>{x.font='16px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('${visuals.bonusIcon}',c.x,c.y);});
  x.font='24px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('${visuals.heroIcon}',72,py);
  document.getElementById('sc').textContent='${ui.score}: '+score;
  requestAnimationFrame(step);
}
start();step();
</script>`
    );
  }

  if (archetype === 'pacman_maze') {
    const mazes = [
      [
        [1,1,1,1,1,1,1,1,1,1],
        [1,0,0,0,1,1,0,0,0,1],
        [1,0,1,0,0,0,0,1,0,1],
        [1,0,0,0,1,1,0,0,0,1],
        [1,0,1,0,0,0,0,1,0,1],
        [1,0,0,0,1,1,0,0,0,1],
        [1,0,1,0,0,0,0,1,0,1],
        [1,1,1,1,1,1,1,1,1,1],
      ],
      [
        [1,1,1,1,1,1,1,1,1,1],
        [1,0,0,0,0,0,0,0,0,1],
        [1,0,1,1,0,0,1,1,0,1],
        [1,0,0,0,0,0,0,0,0,1],
        [1,0,1,0,1,1,0,1,0,1],
        [1,0,0,0,0,0,0,0,0,1],
        [1,0,1,1,0,0,1,1,0,1],
        [1,1,1,1,1,1,1,1,1,1],
      ],
      [
        [1,1,1,1,1,1,1,1,1,1],
        [1,0,0,1,0,0,1,0,0,1],
        [1,0,0,0,0,0,0,0,0,1],
        [1,1,0,1,0,0,1,0,1,1],
        [1,0,0,0,0,0,0,0,0,1],
        [1,0,1,0,1,1,0,1,0,1],
        [1,0,0,0,0,0,0,0,0,1],
        [1,1,1,1,1,1,1,1,1,1],
      ],
      [
        [1,1,1,1,1,1,1,1,1,1],
        [1,0,0,0,0,1,0,0,0,1],
        [1,0,1,1,0,0,0,1,0,1],
        [1,0,1,0,0,1,0,0,0,1],
        [1,0,0,0,1,1,0,1,0,1],
        [1,0,1,0,0,0,0,1,0,1],
        [1,0,0,0,1,0,0,0,0,1],
        [1,1,1,1,1,1,1,1,1,1],
      ],
    ];
    const selectedMaze = mazes[sv.layoutVariant % mazes.length];
    const wallCols = ['#1d4ed8', '#7c3aed', '#0f766e', '#be123c'];
    const wallCol = wallCols[sv.seed % wallCols.length];
    const ghostMod = Math.max(16, Math.round(22 / sv.speedMul));
    return wrapBespokeShell(
      title,
      lang,
      `<div class="hud"><span class="pill">${sv.badgePrefix}👾 ${escHtml(title.slice(0, 14))}</span><span class="pill" id="sc">${ui.score}: 0</span></div>
<canvas id="c" width="320" height="320"></canvas>
<div style="position:absolute;bottom:8px;left:0;right:0;display:flex;justify-content:center;gap:8px;z-index:12">
  <button class="btn" onclick="setDir(-1,0)">◀</button><button class="btn" onclick="setDir(0,-1)">▲</button><button class="btn" onclick="setDir(0,1)">▼</button><button class="btn" onclick="setDir(1,0)">▶</button>
</div>
<script>
const cv=document.getElementById('c'),x=cv.getContext('2d');
const SZ=32,COLS=10,ROWS=8;
const MAP=${JSON.stringify(selectedMaze)};
let px=1,py=1,dx=1,dy=0,dots=[],ghosts=[],score=0,f=0,scared=0;
function start(){
  px=1;py=1;dx=1;dy=0;score=0;scared=0;dots=[];
  for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++)if(MAP[r][c]===0&&(r!==1||c!==1))dots.push({x:c,y:r,pow:(r===1&&c===8)||(r===6&&c===1)});
  ghosts=[{x:8,y:6,col:'#ef4444'},{x:8,y:1,col:'#a855f7'},{x:1,y:6,col:'#06b6d4'}];
  reportScore(0);
}
function setDir(nx,ny){if(MAP[py+ny]&&MAP[py+ny][px+nx]===0){dx=nx;dy=ny;}}
window.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')setDir(-1,0);if(e.key==='ArrowRight')setDir(1,0);if(e.key==='ArrowUp')setDir(0,-1);if(e.key==='ArrowDown')setDir(0,1);});
function step(){
  f++;
  if(scared>0)scared--;
  if(f%14===0){
    if(MAP[py+dy]&&MAP[py+dy][px+dx]===0){px+=dx;py+=dy;}
    for(let i=dots.length-1;i>=0;i--){
      if(dots[i].x===px&&dots[i].y===py){
        score+=dots[i].pow?60:15;if(dots[i].pow)scared=240;
        playSfx(dots[i].pow?'win':'coin');dots.splice(i,1);reportScore(score);
      }
    }
    if(dots.length===0){score+=250;playSfx('win');start();}
  }
  if(f%${ghostMod}===0){
    ghosts.forEach(g=>{
      const dirs=[[1,0],[-1,0],[0,1],[0,-1]].filter(([ax,ay])=>MAP[g.y+ay]&&MAP[g.y+ay][g.x+ax]===0);
      if(dirs.length){const d=dirs[Math.floor(Math.random()*dirs.length)];g.x+=d[0];g.y+=d[1];}
      if(g.x===px&&g.y===py){
        if(scared>0){g.x=8;g.y=6;score+=120;playSfx('win');reportScore(score);}
        else{playSfx('over');reportOver(score);start();}
      }
    });
  }
  const bg=x.createLinearGradient(0,0,0,320);bg.addColorStop(0,'${sv.bgTop}');bg.addColorStop(1,'${sv.bgBottom}');x.fillStyle=bg;x.fillRect(0,0,320,320);
  const oy=32;
  for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++)if(MAP[r][c]===1){x.fillStyle='${wallCol}';x.fillRect(c*SZ+2,oy+r*SZ+2,SZ-4,SZ-4);}
  dots.forEach(d=>{x.fillStyle=d.pow?'${sv.accent}':'#fde047';x.beginPath();x.arc(d.x*SZ+16,oy+d.y*SZ+16,d.pow?6:3,0,6.28);x.fill();});
  x.fillStyle='#facc15';x.beginPath();x.arc(px*SZ+16,oy+py*SZ+16,11,0.3,Math.PI*1.85);x.lineTo(px*SZ+16,oy+py*SZ+16);x.fill();
  ghosts.forEach(g=>{x.fillStyle=scared>0?'#38bdf8':g.col;x.beginPath();x.arc(g.x*SZ+16,oy+g.y*SZ+16,10,0,6.28);x.fill();});
  document.getElementById('sc').textContent='${ui.score}: '+score;
  requestAnimationFrame(step);
}
start();step();
</script>`
    );
  }

    if (archetype === 'rpg_dungeon') {
      if (sv.layoutVariant === 3 && !/(donjon|roguelike|rpg)/i.test(prompt)) {
        return buildPromptBespokeArenaGame(themeObj, signals.isDifficultyHeavy);
      }
      return buildRpgRoguelikeGame(themeObj);
    }

    return buildPromptBespokeArenaGame(themeObj, signals.isDifficultyHeavy);
  })();

  return finalizeVariant(generatedHtml);
}

function buildPerspective3DGame(t: GamePromptTheme, difficultyHeavy: boolean): string {
  const ui = t.uiStrings;
  const livesStart = difficultyHeavy ? 3 : 4;
  const speedBase = difficultyHeavy ? 1.38 : 1.05;
  return wrapBespokeShell(
    t.title,
    t.lang,
    `<div class="hud">
  <span class="pill">🧊 3D ${escHtml(t.title.slice(0, 12))}</span>
  <span class="pill" id="wave">${ui.wave} 1</span>
  <span class="pill" id="sc">${ui.score}: 0</span>
  <span class="pill" id="hp">${'❤️'.repeat(livesStart)}</span>
</div>
<canvas id="c" width="320" height="320"></canvas>
<div id="ov" style="position:absolute;inset:0;background:rgba(5,6,11,0.88);backdrop-filter:blur(6px);display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;z-index:20;padding:16px;text-align:center;">
  <div style="font-size:20px;font-weight:900;color:#fb923c">${ui.gameOver}</div>
  <div id="ovSub" style="font-size:12px;color:#cbd5e1;font-weight:700"></div>
  <button class="btn" id="replayBtn" style="padding:10px 20px;font-size:13px">${ui.replay}</button>
</div>
<div style="position:absolute;bottom:8px;left:10px;right:10px;display:flex;gap:8px;z-index:12">
  <button class="btn" id="dashBtn" style="flex:1;padding:7px 10px;font-size:11px;background:rgba(56,189,248,0.22);border:1px solid rgba(56,189,248,0.5);color:#bae6fd">⚡ ${ui.dashBtn}</button>
  <button class="btn" id="novaBtn" style="flex:1;padding:7px 10px;font-size:11px">🔥 ${ui.novaBtn}</button>
</div>
<script>
const cv=document.getElementById('c'),ctx=cv.getContext('2d');
const ACCENT='${t.accent}',HERO='${t.heroIcon}',ENEMY='${t.enemyIcon}',BONUS='${t.bonusIcon}';
const HARD=${difficultyHeavy ? 'true' : 'false'};
const FOCAL=220,HORIZON=112,CAM_Y=44;
let px=0,tx=0,pyOffset=0,hp=${livesStart},score=0,wave=1,over=false,frame=0,dashCd=0,novaCd=0,invuln=0,shake=0,scrollZ=0;
let objs=[],shots=[],parts=[];
function proj(wx,wy,wz){
  const dz=Math.max(12,wz);
  const s=FOCAL/dz;
  return {x:160+(wx-px*0.65)*s,y:HORIZON+(CAM_Y-wy)*s,s};
}
function draw3DCube(wx,wy,wz,size,colTop,colSide,rot){
  const hs=size*0.5;
  const c=Math.cos(rot),sn=Math.sin(rot);
  const pts=[[-hs,-hs],[hs,-hs],[hs,hs],[-hs,hs]].map(([dx,dz])=>[wx+dx*c-dz*sn,wz+dx*sn+dz*c]);
  const top=pts.map(([x,z])=>proj(x,wy+size,z));
  const bot=pts.map(([x,z])=>proj(x,wy,z));
  for(let i=0;i<4;i++){
    const j=(i+1)%4;
    ctx.beginPath();
    ctx.moveTo(top[i].x,top[i].y);ctx.lineTo(top[j].x,top[j].y);
    ctx.lineTo(bot[j].x,bot[j].y);ctx.lineTo(bot[i].x,bot[i].y);
    ctx.closePath();
    ctx.fillStyle=i%2===0?colSide:colTop;
    ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,0.22)';ctx.lineWidth=0.8;ctx.stroke();
  }
  ctx.beginPath();
  top.forEach((p,idx)=>idx===0?ctx.moveTo(p.x,p.y):ctx.lineTo(p.x,p.y));
  ctx.closePath();ctx.fillStyle=colTop;ctx.fill();ctx.stroke();
}
function spawnObj(forceBoss){
  const kind=forceBoss?'boss':(Math.random()<0.34?'gem':'cube');
  objs.push({
    kind,
    x:(Math.random()-0.5)*210,
    y:kind==='gem'?18:0,
    z:280+Math.random()*140,
    size:kind==='boss'?36:(kind==='gem'?16:24),
    hp:kind==='boss'?(HARD?5:3):1,
    rot:Math.random()*6.28
  });
}
function syncHud(){
  document.getElementById('sc').textContent='${ui.score}: '+score;
  document.getElementById('wave').textContent='${ui.wave} '+wave;
  document.getElementById('hp').textContent='❤️'.repeat(Math.max(0,hp));
}
function init(){
  px=0;tx=0;pyOffset=0;hp=${livesStart};score=0;wave=1;over=false;frame=0;dashCd=0;novaCd=0;invuln=40;shake=0;objs=[];shots=[];parts=[];
  document.getElementById('ov').style.display='none';
  for(let i=0;i<6;i++)spawnObj(HARD&&i===0);
  syncHud();reportScore(0);
}
function fireShot(){
  if(over)return;
  shots.push({x:px,y:16,z:32});
  playSfx('hit');
}
function triggerDash(){
  if(over||dashCd>0)return;
  dashCd=42;invuln=20;pyOffset=22;playSfx('coin');
}
function triggerNova(){
  if(over||novaCd>0)return;
  novaCd=110;shake=7;playSfx('win');
  for(let k=-2;k<=2;k++)shots.push({x:px+k*24,y:16,z:34});
}
document.getElementById('dashBtn').onclick=(e)=>{e.stopPropagation();triggerDash();};
document.getElementById('novaBtn').onclick=(e)=>{e.stopPropagation();triggerNova();};
document.getElementById('replayBtn').onclick=(e)=>{e.stopPropagation();init();};
cv.onpointerdown=(e)=>{
  const r=cv.getBoundingClientRect();
  tx=(((e.clientX-r.left)/r.width)-0.5)*200;
  fireShot();
};
cv.onpointermove=(e)=>{
  if(e.buttons>0){
    const r=cv.getBoundingClientRect();
    tx=(((e.clientX-r.left)/r.width)-0.5)*200;
  }
};
const keys={};
window.addEventListener('keydown',e=>{
  keys[e.key]=true;
  if(e.key===' ')fireShot();
  if(e.key==='ArrowUp'||e.key==='w'||e.key==='z')triggerDash();
});
window.addEventListener('keyup',e=>{keys[e.key]=false;});
function step(){
  frame++;
  if(!over){
    if(dashCd>0)dashCd--;
    if(novaCd>0)novaCd--;
    if(invuln>0)invuln--;
    if(shake>0)shake--;
    if(pyOffset>0)pyOffset=Math.max(0,pyOffset-1.2);
    if(keys['ArrowLeft']||keys['a']||keys['q'])tx=Math.max(-105,tx-4.5);
    if(keys['ArrowRight']||keys['d'])tx=Math.min(105,tx+4.5);
    px+=(tx-px)*0.16;
    const spd=(${speedBase}+Math.min(1.6,wave*0.14));
    scrollZ=(scrollZ+spd*3)%36;
    if(frame%Math.max(18,36-wave*2)===0 && objs.length<12)spawnObj(wave%3===0 && Math.random()<0.25);

    for(let i=shots.length-1;i>=0;i--){
      shots[i].z+=11;
      if(shots[i].z>340){shots.splice(i,1);continue;}
      for(let j=objs.length-1;j>=0;j--){
        const o=objs[j];
        if(o.kind!=='gem' && Math.abs(shots[i].z-o.z)<24 && Math.abs(shots[i].x-o.x)<o.size*0.9){
          o.hp--;shots.splice(i,1);playSfx('hit');
          if(o.hp<=0){
            score+=o.kind==='boss'?150:40;
            if(score>=wave*320){wave++;playSfx('win');}
            objs.splice(j,1);reportScore(score);syncHud();
          }
          break;
        }
      }
    }

    for(let i=objs.length-1;i>=0;i--){
      const o=objs[i];
      o.z-=spd*2.2;o.rot+=0.04;
      if(o.z<34 && o.z>10 && Math.abs(o.x-px)<o.size*0.85 && pyOffset<12){
        if(o.kind==='gem'){
          score+=50;if(score>=wave*320)wave++;
          playSfx('coin');objs.splice(i,1);reportScore(score);syncHud();continue;
        }else if(invuln<=0){
          hp--;invuln=42;shake=9;objs.splice(i,1);playSfx('over');syncHud();
          if(hp<=0){
            over=true;reportOver(score);
            document.getElementById('ovSub').textContent='${ui.score}: '+score+' · ${ui.wave} '+wave;
            document.getElementById('ov').style.display='flex';
          }
          continue;
        }
      }
      if(o.z<8){objs.splice(i,1);}
    }
  }

  ctx.save();
  if(shake>0)ctx.translate((Math.random()-0.5)*shake,(Math.random()-0.5)*shake);
  const sky=ctx.createLinearGradient(0,0,0,HORIZON);
  sky.addColorStop(0,'${t.bgTop}');sky.addColorStop(1,'#1e1b4b');
  ctx.fillStyle=sky;ctx.fillRect(0,0,320,HORIZON);
  const floor=ctx.createLinearGradient(0,HORIZON,0,320);
  floor.addColorStop(0,'#090d1f');floor.addColorStop(1,'${t.bgBottom}');
  ctx.fillStyle=floor;ctx.fillRect(0,HORIZON,320,320-HORIZON);

  // 3D Perspective Grid Floor
  ctx.strokeStyle=ACCENT+'55';ctx.lineWidth=1;
  for(let gx=-160;gx<=160;gx+=40){
    const p1=proj(gx,0,28),p2=proj(gx,0,340);
    ctx.beginPath();ctx.moveTo(p1.x,p1.y);ctx.lineTo(p2.x,p2.y);ctx.stroke();
  }
  for(let gz=28;gz<=320;gz+=36){
    const z=gz-scrollZ;if(z<16)continue;
    const pL=proj(-180,0,z),pR=proj(180,0,z);
    ctx.beginPath();ctx.moveTo(pL.x,pL.y);ctx.lineTo(pR.x,pR.y);ctx.stroke();
  }

  // Painter's algorithm Z-sort for authentic 3D depth
  const sorted=[...objs].sort((a,b)=>b.z-a.z);
  sorted.forEach(o=>{
    if(o.kind==='gem'){
      const p=proj(o.x,o.y+Math.sin(frame*0.12)*4,o.z);
      draw3DCube(o.x,o.y,o.z,14,'#34d399','#059669',o.rot*1.5);
      ctx.font=Math.max(11,Math.round(18*p.s))+'px sans-serif';
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(BONUS,p.x,p.y-8*p.s);
    }else if(o.kind==='boss'){
      draw3DCube(o.x,0,o.z,o.size,'#f43f5e','#9f1239',o.rot);
      const p=proj(o.x,o.size*0.6,o.z);
      ctx.font=Math.max(14,Math.round(24*p.s))+'px sans-serif';
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(ENEMY,p.x,p.y);
    }else{
      draw3DCube(o.x,0,o.z,o.size,ACCENT,'#1e293b',o.rot);
    }
  });

  // 3D Projectiles
  shots.forEach(s=>{
    const p=proj(s.x,s.y,s.z);
    ctx.beginPath();ctx.arc(p.x,p.y,Math.max(2.5,5*p.s),0,Math.PI*2);
    ctx.fillStyle='#fde047';ctx.fill();
  });

  // Player 3D Craft / Avatar
  if(invuln%6<4){
    draw3DCube(px,pyOffset,30,20,'#38bdf8',ACCENT,0);
    const hp2d=proj(px,pyOffset+14,30);
    ctx.font='22px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(HERO,hp2d.x,hp2d.y-4);
  }
  ctx.restore();
  requestAnimationFrame(step);
}
init();step();
</script>`
  );
}

function buildPromptBespokeArenaGame(t: GamePromptTheme, difficultyHeavy = false): string {
  const ui = t.uiStrings;
  const sv = deriveSeededVariant(t);
  const concept = synthesizeBizarreConcept(t.prompt || t.title || 'custom', sv.seed);
  const promptSeed = (t.prompt || t.title || 'custom').toLowerCase();
  const mechanicMode:
    | 'collector_dash'
    | 'core_defender'
    | 'ricochet_hunter'
    | 'pillar_siege'
    | 'portal_harvest'
    | 'gravity_flip_dash' =
    /defen|prot[eé]g|gard|bouclier|tourelle|base|ch[aâ]teau/i.test(promptSeed)
      ? 'core_defender'
      : /balle|rebond|casse|brique|tir|vise|cible|laser/i.test(promptSeed)
      ? 'ricochet_hunter'
      : /portail|teleport|dimension|paradoxe|quantique/i.test(promptSeed)
      ? 'portal_harvest'
      : /gravit|saut|rebond|lune|flott|poulpe|banane/i.test(promptSeed)
      ? concept.mechanic2d === 'gravity_flip_dash'
        ? 'gravity_flip_dash'
        : 'portal_harvest'
      : concept.mechanic2d === 'vortex_magnet'
      ? 'collector_dash'
      : concept.mechanic2d === 'shockwave_pulse'
      ? 'pillar_siege'
      : concept.mechanic2d === 'slalom_turbo'
      ? 'portal_harvest'
      : 'ricochet_hunter';

  const obstacleMaps = [
    [],
    [{ x: 78, y: 112, w: 30, h: 30 }, { x: 212, y: 192, w: 30, h: 30 }],
    [{ x: 64, y: 92, w: 26, h: 52 }, { x: 230, y: 92, w: 26, h: 52 }, { x: 147, y: 218, w: 26, h: 26 }],
    [{ x: 84, y: 94, w: 28, h: 28 }, { x: 208, y: 94, w: 28, h: 28 }, { x: 84, y: 206, w: 28, h: 28 }, { x: 208, y: 206, w: 28, h: 28 }],
    [{ x: 132, y: 102, w: 56, h: 18 }, { x: 52, y: 176, w: 26, h: 48 }, { x: 242, y: 176, w: 26, h: 48 }],
  ];
  const obstaclesJson = JSON.stringify(
    mechanicMode === 'pillar_siege'
      ? obstacleMaps[1 + (sv.seed % 4)]
      : obstacleMaps[(sv.layoutVariant + (sv.seed % 3)) % obstacleMaps.length]
  );
  const aiStyles = ['chase', 'flank_orbit', 'burst_lunge', 'zigzag_drift'];
  const aiStyle = aiStyles[sv.seed % aiStyles.length];
  const fireInterval = mechanicMode === 'ricochet_hunter' ? 18 : 24 + (sv.seed % 8);
  const bgStyleKind = sv.seed % 4; // 0: hex/grid, 1: radial vortex, 2: star-ribbon, 3: synth bands

  const modeBadge =
    mechanicMode === 'core_defender' || mechanicMode === 'ricochet_hunter'
      ? `${sv.badgePrefix}${t.weaponIcon} ${escHtml(t.title.slice(0, 14))}`
      : `${sv.badgePrefix}${t.heroIcon} ${escHtml(t.title.slice(0, 14))}`;

  return wrapBespokeShell(
    t.title,
    t.lang,
    `<div class="hud">
  <span class="pill">${modeBadge}</span>
  <span class="pill" id="wave">${ui.wave} 1</span>
  <span class="pill" id="sc">${ui.score}: 0</span>
  <span class="pill" id="hp">❤️❤️❤️</span>
</div>
<canvas id="c" width="320" height="320"></canvas>
<div id="ov" style="position:absolute;inset:0;background:rgba(5,6,11,0.86);backdrop-filter:blur(6px);display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;z-index:20;padding:16px;text-align:center;">
  <div style="font-size:20px;font-weight:900;color:${sv.accent}">${ui.gameOver}</div>
  <div id="ovSub" style="font-size:12px;color:#cbd5e1;font-weight:700"></div>
  <button class="btn" id="replayBtn" style="padding:10px 20px;font-size:13px">${ui.replay}</button>
</div>
<div style="position:absolute;bottom:8px;left:10px;right:10px;display:flex;gap:8px;z-index:12">
  <button class="btn" id="dashBtn" style="flex:1;padding:7px 10px;font-size:11px;background:rgba(249,115,22,0.22);border:1px solid ${sv.accent}88;color:#f8fafc">${ui.dashBtn}</button>
  <button class="btn" id="novaBtn" style="flex:1;padding:7px 10px;font-size:11px">${ui.novaBtn}</button>
</div>
<script>
const cv=document.getElementById('c'),ctx=cv.getContext('2d');
const MODE='${mechanicMode}',AI_STYLE='${aiStyle}',OBSTACLES=${obstaclesJson};
const HERO='${t.heroIcon}',ENEMY='${t.enemyIcon}',BONUS='${t.bonusIcon}',WPN='${t.weaponIcon}';
const ALT_BONUSES=${JSON.stringify(concept.collectTriplet.map((c) => c.icon))};
const ALT_ENEMIES=${JSON.stringify(concept.hazardTriplet.map((c) => c.icon))};
const ACCENT='${sv.accent}',SEC='${sv.secondaryAccent}';
const BG_KIND=${bgStyleKind},WANTS_BOSS=${concept.wantsBoss ? 'true' : 'false'};
let px=160,py=160,tx=160,ty=160,hp=3,score=0,wave=1,combo=1,over=false,frame=0;
let dashCd=0,novaCd=0,invuln=0,shake=0,orbAngle=0,portalCd=0,gravFlip=1;
const PORTAL_A={x:62,y:90},PORTAL_B={x:258,y:236};
let enemies=[],bonuses=[],shots=[],parts=[],pops=[];
const bgStars=Array.from({length:36},()=>({x:Math.random()*320,y:Math.random()*320,r:0.8+Math.random()*1.8,s:0.2+Math.random()*0.6}));

function addPop(x,y,txt,col){pops.push({x,y,txt,col:col||'#fde047',life:36});}
function boom(x,y,col,n){for(let i=0;i<(n||10);i++){const a=Math.random()*6.28,sp=1.2+Math.random()*3;parts.push({x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,col:col||ACCENT,life:24});}}
function pushOutObstacle(ent,rad){
  OBSTACLES.forEach(ob=>{
    const cx=Math.max(ob.x,Math.min(ent.x,ob.x+ob.w)),cy=Math.max(ob.y,Math.min(ent.y,ob.y+ob.h));
    const dx=ent.x-cx,dy=ent.y-cy,d=Math.hypot(dx,dy);
    if(d<rad){
      if(d>0.01){ent.x=cx+(dx/d)*rad;ent.y=cy+(dy/d)*rad;}
      else{ent.x=ob.x-rad;}
    }
  });
}

function spawnWave(){
  const cnt=(${difficultyHeavy ? 4 : 3})+wave;
  for(let i=0;i<cnt;i++){
    const side=Math.floor(Math.random()*4);
    const sx=side===0?Math.random()*320:side===1?335:side===2?Math.random()*320:-15;
    const sy=side===0?-15:side===1?Math.random()*320:side===2?335:Math.random()*320;
    const isBoss=(WANTS_BOSS && wave>=2 && wave%2===0 && i===0) || (wave>=5 && wave%4===0 && i===0);
    enemies.push({
      x:sx,y:sy,phase:Math.random()*6.28,
      icon:ALT_ENEMIES[i % ALT_ENEMIES.length]||ENEMY,
      hp:isBoss?(${difficultyHeavy ? 5 : 3}+Math.floor(wave/2)):(1+(wave>(${difficultyHeavy ? 2 : 3})?1:0)),
      boss:isBoss,
      spd:(isBoss?(${difficultyHeavy ? 0.92 : 0.75}):(${difficultyHeavy ? 1.15 : 0.94}+Math.min(1.35,wave*0.11)))*${sv.speedMul}
    });
  }
  for(let b=0;b<3;b++){
    bonuses.push({x:32+Math.random()*256,y:52+Math.random()*220,pulse:Math.random()*6,icon:ALT_BONUSES[b % ALT_BONUSES.length]||BONUS});
  }
}

function init(){
  px=160;py=160;tx=160;ty=160;hp=3;score=0;wave=1;combo=1;over=false;frame=0;
  dashCd=0;novaCd=0;invuln=45;shake=0;portalCd=0;gravFlip=1;enemies=[];bonuses=[];shots=[];parts=[];pops=[];
  document.getElementById('ov').style.display='none';
  spawnWave();syncHud();reportScore(0);
}

function syncHud(){
  document.getElementById('sc').textContent='${ui.score}: '+score+(combo>1?' x'+combo:'');
  document.getElementById('wave').textContent='${ui.wave} '+wave;
  document.getElementById('hp').textContent='❤️'.repeat(Math.max(0,hp));
}

function triggerDash(){
  if(over||dashCd>0)return;
  dashCd=48;invuln=22;
  const dx=tx-px,dy=ty-py,d=Math.hypot(dx,dy)||1;
  px=Math.max(20,Math.min(300,px+(dx/d)*56));
  py=Math.max(44,Math.min(284,py+(dy/d)*56));
  const ent={x:px,y:py};pushOutObstacle(ent,14);px=ent.x;py=ent.y;
  boom(px,py,'#38bdf8',12);playSfx('hit');
}

function triggerNova(){
  if(over||novaCd>0)return;
  novaCd=140;shake=8;playSfx('win');
  for(let k=0;k<8;k++){
    const a=(k/8)*Math.PI*2;
    shots.push({x:px,y:py,vx:Math.cos(a)*4.6,vy:Math.sin(a)*4.6,life:65,bnc:MODE==='ricochet_hunter'?2:0});
  }
  boom(px,py,ACCENT,18);
}

document.getElementById('dashBtn').onclick=(e)=>{e.stopPropagation();triggerDash();};
document.getElementById('novaBtn').onclick=(e)=>{e.stopPropagation();triggerNova();};
document.getElementById('replayBtn').onclick=(e)=>{e.stopPropagation();init();};

cv.onpointerdown=(e)=>{
  const r=cv.getBoundingClientRect();
  tx=(e.clientX-r.left)*(320/r.width);
  ty=(e.clientY-r.top)*(320/r.height);
  if(MODE!=='collector_dash' && !over){
    const ang=Math.atan2(ty-py,tx-px);
    shots.push({x:px,y:py,vx:Math.cos(ang)*5.2,vy:Math.sin(ang)*5.2,life:70,bnc:MODE==='ricochet_hunter'?2:1});
    playSfx('hit');
  }
};
cv.onpointermove=(e)=>{
  if(e.buttons>0){
    const r=cv.getBoundingClientRect();
    tx=(e.clientX-r.left)*(320/r.width);
    ty=(e.clientY-r.top)*(320/r.height);
  }
};

const keys={};
window.addEventListener('keydown',e=>{
  keys[e.key]=true;
  if(e.key===' ')triggerNova();
  if(e.key==='Shift')triggerDash();
});
window.addEventListener('keyup',e=>{keys[e.key]=false;});

function step(){
  frame++;
  if(!over){
    if(dashCd>0)dashCd--;if(novaCd>0)novaCd--;if(invuln>0)invuln--;if(shake>0)shake--;
    let kx=0,ky=0;
    if(keys['ArrowLeft']||keys['a']||keys['q'])kx-=1;
    if(keys['ArrowRight']||keys['d'])kx+=1;
    if(keys['ArrowUp']||keys['w']||keys['z'])ky-=1;
    if(keys['ArrowDown']||keys['s'])ky+=1;
    if(kx||ky){px=Math.max(18,Math.min(302,px+kx*3.2));py=Math.max(44,Math.min(282,py+ky*3.2));tx=px;ty=py;}
    else{px+=(tx-px)*0.12;py+=(ty-py)*0.12;}
    const pEnt={x:px,y:py};pushOutObstacle(pEnt,14);px=pEnt.x;py=pEnt.y;

    if(portalCd>0)portalCd--;
    if(MODE==='portal_harvest' && portalCd<=0){
      if(Math.hypot(px-PORTAL_A.x,py-PORTAL_A.y)<18){px=PORTAL_B.x;py=PORTAL_B.y;tx=px;ty=py;portalCd=36;boom(px,py,SEC,12);playSfx('coin');}
      else if(Math.hypot(px-PORTAL_B.x,py-PORTAL_B.y)<18){px=PORTAL_A.x;py=PORTAL_A.y;tx=px;ty=py;portalCd=36;boom(px,py,ACCENT,12);playSfx('coin');}
    }
    if(MODE==='gravity_flip_dash'){
      py=Math.max(44,Math.min(282,py+gravFlip*0.65));
      if(frame%95===0)gravFlip*=-1;
    }

    if(MODE!=='collector_dash' && frame%${fireInterval}===0 && enemies.length>0){
      let nearest=enemies[0],best=9999;
      enemies.forEach(en=>{const dist=Math.hypot(en.x-px,en.y-py);if(dist<best){best=dist;nearest=en;}});
      const a=Math.atan2(nearest.y-py,nearest.x-px);
      shots.push({x:px,y:py,vx:Math.cos(a)*4.8,vy:Math.sin(a)*4.8,life:65,bnc:MODE==='ricochet_hunter'?2:0});
    }

    orbAngle+=0.08;
    const ox=px+Math.cos(orbAngle)*28,oy=py+Math.sin(orbAngle)*28;

    for(let i=shots.length-1;i>=0;i--){
      const s=shots[i];s.x+=s.vx;s.y+=s.vy;s.life--;
      if(s.bnc>0){
        if(s.x<6||s.x>314){s.vx*=-1;s.bnc--;}
        if(s.y<26||s.y>314){s.vy*=-1;s.bnc--;}
        OBSTACLES.forEach(ob=>{if(s.x>ob.x&&s.x<ob.x+ob.w&&s.y>ob.y&&s.y<ob.y+ob.h){s.vx*=-1;s.vy*=-1;s.bnc--;}});
      }
      if(s.x<0||s.x>320||s.y<0||s.y>320||s.life<=0)shots.splice(i,1);
    }

    for(let i=bonuses.length-1;i>=0;i--){
      const b=bonuses[i];b.pulse+=0.1;
      if(Math.hypot(b.x-px,b.y-py)<22){
        score+=25*combo;combo=Math.min(6,combo+1);
        addPop(b.x,b.y,'+'+(25*combo),'#34d399');boom(b.x,b.y,'#34d399',8);playSfx('coin');
        bonuses.splice(i,1);bonuses.push({x:32+Math.random()*256,y:52+Math.random()*220,pulse:0,icon:ALT_BONUSES[(wave+i)%ALT_BONUSES.length]||BONUS});
        reportScore(score);syncHud();
      }
    }

    for(let i=enemies.length-1;i>=0;i--){
      const en=enemies[i];en.phase+=0.06;
      const targetX=(MODE==='core_defender')?160:px;
      const targetY=(MODE==='core_defender')?165:py;
      const ang=Math.atan2(targetY-en.y,targetX-en.x);
      const strafe=AI_STYLE==='flank_orbit'?Math.sin(en.phase)*0.65:AI_STYLE==='zigzag_drift'?Math.sin(en.phase*1.7)*0.85:0;
      const burst=AI_STYLE==='burst_lunge'?(1+Math.max(0,Math.sin(en.phase*1.5))*0.55):1;
      en.x+=Math.cos(ang+strafe)*en.spd*burst;
      en.y+=Math.sin(ang+strafe)*en.spd*burst;
      pushOutObstacle(en,en.boss?16:12);

      if((MODE==='collector_dash'||MODE==='pillar_siege'||MODE==='portal_harvest') && Math.hypot(en.x-ox,en.y-oy)<20){
        en.hp--;boom(en.x,en.y,ACCENT,6);
      }
      for(let j=shots.length-1;j>=0;j--){
        const s=shots[j];
        if(Math.hypot(s.x-en.x,s.y-en.y)<(en.boss?20:15)){
          en.hp--;shots.splice(j,1);boom(en.x,en.y,ACCENT,6);
        }
      }
      if(en.hp<=0){
        const pts=en.boss?180:45*combo;
        score+=pts;addPop(en.x,en.y,'+'+pts,ACCENT);
        boom(en.x,en.y,ACCENT,en.boss?16:9);
        playSfx(en.boss?'win':'coin');enemies.splice(i,1);reportScore(score);syncHud();continue;
      }

      const hitCore=(MODE==='core_defender' && Math.hypot(en.x-160,en.y-165)<20);
      const hitHero=(Math.hypot(en.x-px,en.y-py)<(en.boss?22:17));
      if((hitCore||hitHero) && invuln<=0){
        hp--;combo=1;invuln=48;shake=10;enemies.splice(i,1);playSfx('over');syncHud();
        if(hp<=0){over=true;reportOver(score);document.getElementById('ovSub').textContent='${ui.score}: '+score+' · ${ui.wave} '+wave;document.getElementById('ov').style.display='flex';}
      }
    }

    if(enemies.length===0 && !over){
      wave++;score+=100;addPop(160,120,'${ui.wave} '+wave+' !','#38bdf8');
      playSfx('win');spawnWave();reportScore(score);syncHud();
    }
  }

  for(let i=parts.length-1;i>=0;i--){const p=parts[i];p.x+=p.vx;p.y+=p.vy;p.life--;if(p.life<=0)parts.splice(i,1);}
  for(let i=pops.length-1;i>=0;i--){const p=pops[i];p.y-=0.7;p.life--;if(p.life<=0)pops.splice(i,1);}

  ctx.save();
  if(shake>0)ctx.translate((Math.random()-0.5)*shake,(Math.random()-0.5)*shake);
  const g=ctx.createLinearGradient(0,0,0,320);g.addColorStop(0,'${t.bgTop}');g.addColorStop(1,'${t.bgBottom}');ctx.fillStyle=g;ctx.fillRect(0,0,320,320);
  if(BG_KIND===1){
    ctx.strokeStyle=ACCENT+'22';ctx.lineWidth=1.5;
    for(let r=34;r<180;r+=34){ctx.beginPath();ctx.arc(160,160,r+((frame*0.4)%34),0,Math.PI*2);ctx.stroke();}
  } else if(BG_KIND===2){
    ctx.strokeStyle=SEC+'24';ctx.lineWidth=2;
    for(let y=40;y<300;y+=55){ctx.beginPath();for(let x=0;x<=320;x+=20){const yy=y+Math.sin((x+frame*2)*0.04)*10;if(x===0)ctx.moveTo(x,yy);else ctx.lineTo(x,yy);}ctx.stroke();}
  } else if(BG_KIND===3){
    ctx.fillStyle=ACCENT+'14';
    for(let b=0;b<6;b++){ctx.fillRect(0,b*56+((frame*0.5)%56),320,16);}
  } else {
    ctx.strokeStyle='rgba(255,255,255,0.05)';ctx.lineWidth=1;
    for(let k=40;k<320;k+=40){ctx.beginPath();ctx.moveTo(k,0);ctx.lineTo(k,320);ctx.stroke();ctx.beginPath();ctx.moveTo(0,k);ctx.lineTo(320,k);ctx.stroke();}
  }
  bgStars.forEach(s=>{s.y=(s.y+s.s)%320;ctx.fillStyle='rgba(255,255,255,0.35)';ctx.fillRect(s.x,s.y,s.r,s.r);});

  OBSTACLES.forEach(ob=>{
    ctx.fillStyle='#1e293b';ctx.fillRect(ob.x,ob.y,ob.w,ob.h);
    ctx.strokeStyle=SEC;ctx.lineWidth=1.8;ctx.strokeRect(ob.x,ob.y,ob.w,ob.h);
  });

  if(MODE==='portal_harvest'){
    [PORTAL_A,PORTAL_B].forEach((pt,idx)=>{
      ctx.save();ctx.strokeStyle=idx===0?ACCENT:SEC;ctx.lineWidth=2.5;
      ctx.beginPath();ctx.arc(pt.x,pt.y,14+Math.sin(frame*0.1+idx)*2,0,Math.PI*2);ctx.stroke();
      ctx.font='14px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('🌀',pt.x,pt.y);ctx.restore();
    });
  }

  if(MODE==='core_defender'){
    ctx.beginPath();ctx.arc(160,165,20,0,Math.PI*2);ctx.fillStyle=ACCENT+'33';ctx.fill();
    ctx.strokeStyle=ACCENT;ctx.lineWidth=2;ctx.stroke();
    ctx.font='18px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(ALT_BONUSES[2]||'🔮',160,165);
  }

  bonuses.forEach(b=>{
    const sc=1+Math.sin(b.pulse)*0.12;
    ctx.save();ctx.translate(b.x,b.y);ctx.scale(sc,sc);
    ctx.font='19px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(b.icon||BONUS,0,0);ctx.restore();
  });

  shots.forEach(s=>{
    ctx.beginPath();ctx.arc(s.x,s.y,4,0,Math.PI*2);ctx.fillStyle=ACCENT;ctx.fill();
    ctx.font='13px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(WPN,s.x,s.y);
  });

  enemies.forEach(en=>{
    ctx.font=(en.boss?'28px':'20px')+' sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(en.icon||ENEMY,en.x,en.y);
  });

  if(invuln%6<4){
    ctx.beginPath();ctx.arc(px,py,16,0,Math.PI*2);ctx.fillStyle=ACCENT+'40';ctx.fill();
    ctx.font='23px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(HERO,px,py);
  }
  if(MODE==='collector_dash'||MODE==='pillar_siege'||MODE==='portal_harvest'){
    const ox=px+Math.cos(orbAngle)*28,oy=py+Math.sin(orbAngle)*28;
    ctx.font='15px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(WPN,ox,oy);
  }

  parts.forEach(p=>{ctx.globalAlpha=p.life/24;ctx.fillStyle=p.col;ctx.fillRect(p.x,p.y,3,3);});
  ctx.globalAlpha=1;
  pops.forEach(p=>{ctx.font='bold 11px sans-serif';ctx.textAlign='center';ctx.fillStyle=p.col;ctx.fillText(p.txt,p.x,p.y);});
  ctx.restore();
  requestAnimationFrame(step);
}
init();step();
</script>`
  );
}
