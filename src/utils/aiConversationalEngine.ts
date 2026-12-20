/**
 * Intelligent Conversational Assistant Engine for the 6 AIs
 * Evaluates whether user intent is a greeting/vague request, gibberish/nonsense, or a concrete creative concept.
 * Provides multilingual collaboration text for all 6 AIs in French, English, Spanish, German, Japanese, Arabic, and Chinese.
 */

import { SupportedLang } from './i18n';
import { AIModelId, AICreationPlan, CreationPlanStep } from '../types/ai';
import { canonicalizeTypoPrompt, normalizeForFuzzy } from './fuzzyPrompt';

export interface ConversationalCheckResult {
  status: 'greeting_vague' | 'gibberish' | 'valid_concept';
  aiMessage: string;
  suggestions: string[];
}

export interface AIContributionItem {
  modelId: AIModelId;
  name: string;
  role: string;
  color: string;
  text: string;
}

const GIBBERISH_REGEX = /^[^aeiouyéèêëàâäîïôöùûü1-9]{4,}$/i;
const REPETITIVE_REGEX = /^(.)\1{3,}$/;

type CoreStudioLang = 'fr' | 'en' | 'es' | 'de' | 'ja' | 'ar' | 'zh';

function resolveStudioLang(lang: SupportedLang): CoreStudioLang {
  if (lang === 'fr' || lang === 'en' || lang === 'es' || lang === 'de' || lang === 'ja' || lang === 'ar' || lang === 'zh') {
    return lang;
  }
  if (lang === 'pt') return 'es';
  return 'en';
}

const GAME_SUGGESTIONS: Record<CoreStudioLang, { greeting: string[]; gibberish: string[] }> = {
  fr: {
    greeting: [
      '🍳 Un jeu de cuisine gastronomique',
      '🎃 Faire exploser des citrouilles',
      '⚽ Un jeu de foot avec dribbles et tirs au but',
      '🏎️ Une course de bolides à 340 km/h',
      '🎾 Un tournoi de tennis en smash',
      '⚔️ Un samouraï armé d’un sabre katana',
    ],
    gibberish: [
      '🎃 Exploser des citrouilles d’Halloween',
      '🍳 Cuisine & recettes de chef',
      '🏎️ Course F1 sur circuit',
      '🥊 Boxe combat sur le ring',
    ],
  },
  en: {
    greeting: [
      '🍳 Gourmet cooking chef game',
      '🎃 Exploding Halloween pumpkins',
      '⚽ Soccer dribbling & penalty shootouts',
      '🏎️ High-speed 340 km/h F1 racing',
      '🎾 Smash tennis tournament',
      '⚔️ Katana samurai duel',
    ],
    gibberish: [
      '🎃 Exploding Halloween pumpkins',
      '🍳 Masterchef recipes & cooking',
      '🏎️ F1 circuit racing',
      '🥊 Championship boxing ring',
    ],
  },
  es: {
    greeting: [
      '🍳 Juego de cocina gourmet de chef',
      '🎃 Explotar calabazas de Halloween',
      '⚽ Fútbol con regates y penaltis',
      '🏎️ Carreras de F1 a 340 km/h',
      '🎾 Torneo de tenis y smash',
      '⚔️ Duelo samurái con katana',
    ],
    gibberish: [
      '🎃 Explotar calabazas de Halloween',
      '🍳 Recetas de cocina gourmet',
      '🏎️ Carreras de alta velocidad',
      '🥊 Boxeo en el cuadrilátero',
    ],
  },
  de: {
    greeting: [
      '🍳 Gourmet-Kochspiel für Küchenchefs',
      '🎃 Kürbisse explodieren lassen',
      '⚽ Fußball mit Dribblings & Elfmetern',
      '🏎️ 340 km/h High-Speed F1-Rennen',
      '🎾 Tennis-Turnier mit Schmetterbällen',
      '⚔️ Samurai-Duell mit Katana-Schwert',
    ],
    gibberish: [
      '🎃 Halloween-Kürbisse explodieren lassen',
      '🍳 Gourmet-Rezepte & Küchenrush',
      '🏎️ Rasantes Rennwagen-Duell',
      '🥊 Meisterschafts-Boxkampf',
    ],
  },
  ja: {
    greeting: [
      '🍳 一流シェフのグルメ料理ゲーム',
      '🎃 ハロウィンカボチャ大爆発',
      '⚽ ドリブルとPKシュートのサッカー',
      '🏎️ 時速340kmの本格F1レース',
      '🎾 白熱のテニストーナメント',
      '⚔️ 刀で切り裂くサムライアクション',
    ],
    gibberish: [
      '🎃 カボチャを爆発させるゲーム',
      '🍳 シェフの美味しい料理ゲーム',
      '🏎️ サーキットF1レース',
      '🥊 迫力のボクシングマッチ',
    ],
  },
  ar: {
    greeting: [
      '🍳 لعبة طهي الشيف الفاخر',
      '🎃 تفجير قرع الهالوين المثير',
      '⚽ كرة قدم مع مراوغات وركلات جزاء',
      '🏎️ سباق سيارات بسرعة 340 كم/س',
      '🎾 بطولة تنس بالضربات الساحقة',
      '⚔️ معركة ساموراي بسيف الكاتانا',
    ],
    gibberish: [
      '🎃 تفجير القرع بالليزر',
      '🍳 مطبخ ووصفات الشيف',
      '🏎️ سباقات حلبات سريعة',
      '🥊 ملاكمة قوية على الحلبة',
    ],
  },
  zh: {
    greeting: [
      '🍳 米其林大厨做饭模拟器',
      '🎃 激光引爆万圣节南瓜',
      '⚽ 运球过人点球大战足球',
      '🏎️ 时速340公里的极速F1赛车',
      '🎾 扣杀网球公开锦标赛',
      '⚔️ 手持武士刀的决斗动作',
    ],
    gibberish: [
      '🎃 引爆万圣节大南瓜',
      '🍳 美食料理与厨房大挑战',
      '🏎️ 赛道方程式赛车',
      '🥊 擂台热血拳击对决',
    ],
  },
};

const FILTER_SUGGESTIONS: Record<CoreStudioLang, { greeting: string[]; gibberish: string[] }> = {
  fr: {
    greeting: [
      '🩸 Vampire sombre aux yeux rouges',
      '⚡ Super Saiyan manga avec aura dorée',
      '💻 Lunettes Matrix néon & code vert',
      '🔥 Vision thermique infrarouge Predator',
      '🍳 Toque de chef cuisinier étoilé',
    ],
    gibberish: [
      '🩸 Vampire aux yeux rouges',
      '⚡ Aura manga anime',
      '💻 Lunettes Matrix',
      '📼 Cassette VHS 1984',
    ],
  },
  en: {
    greeting: [
      '🩸 Dark vampire with crimson red eyes',
      '⚡ Anime Super Saiyan with golden aura',
      '💻 Matrix sunglasses & neon green code',
      '🔥 FLIR thermal infrared heat vision',
      '🍳 Masterchef white toque hat & mustache',
    ],
    gibberish: [
      '🩸 Vampire red eyes',
      '⚡ Glowing manga anime aura',
      '💻 Matrix sunglasses & code',
      '📼 1984 Retro VHS tape',
    ],
  },
  es: {
    greeting: [
      '🩸 Vampiro oscuro con ojos rojo carmesí',
      '⚡ Super Saiyan anime con aura dorada',
      '💻 Gafas Matrix de neón y código verde',
      '🔥 Visión térmica infrarroja FLIR',
      '🍳 Gorro de chef con bigote AR',
    ],
    gibberish: [
      '🩸 Ojos rojos de vampiro',
      '⚡ Aura anime brillante',
      '💻 Gafas Matrix ciberpunk',
      '📼 Cinta retro VHS 1984',
    ],
  },
  de: {
    greeting: [
      '🩸 Dunkler Vampir mit blutroten Augen',
      '⚡ Super-Saiyajin Anime mit goldener Aura',
      '💻 Matrix Cyberbrille & grüner Code',
      '🔥 FLIR Wärmebild-Infrarot-Sicht',
      '🍳 Meisterkoch-Mütze & Schnurrbart',
    ],
    gibberish: [
      '🩸 Vampir mit roten Augen',
      '⚡ Strahlende Anime-Aura',
      '💻 Matrix Hackerbrille',
      '📼 1984 Retro VHS-Kassette',
    ],
  },
  ja: {
    greeting: [
      '🩸 真紅の瞳と牙のヴァンパイア',
      '⚡ 黄金のオーラを纏うスーパーサイヤ人',
      '💻 マトリックスのサングラスと緑のコード',
      '🔥 赤外線サーモグラフィビジョン',
      '🍳 星付きシェフの帽子とヒゲAR',
    ],
    gibberish: [
      '🩸 赤い目の吸血鬼フィルター',
      '⚡ 輝くアニメオーラ',
      '💻 マトリックスメガネ',
      '📼 1984年レトロVHS',
    ],
  },
  ar: {
    greeting: [
      '🩸 مصاص دماء مظلم بعيون حمراء حادة',
      '⚡ سوبر سايان مانغا بهالة ذهبية متوهجة',
      '💻 نظارات ماتريكس السيبرانية وأكواد خضراء',
      '🔥 رؤية حرارية بالأشعة تحت الحمراء',
      '🍳 قبعة شيف بيضاء مع شارب إلكتروني',
    ],
    gibberish: [
      '🩸 عيون مصاص دماء حمراء',
      '⚡ هالة أنمي متوهجة',
      '💻 نظارات ماتريكس',
      '📼 شريط فيديو ريترو 1984',
    ],
  },
  zh: {
    greeting: [
      '🩸 暗夜血瞳吸血鬼与尖牙',
      '⚡ 赛亚人动漫金色爆发光环',
      '💻 黑客帝国赛博霓虹眼镜与绿色代码雨',
      '🔥 掠夺者红外热成像追踪视觉',
      '🍳 米其林主厨高帽与翘胡子AR',
    ],
    gibberish: [
      '🩸 红眼吸血鬼特效',
      '⚡ 闪耀动漫光环',
      '💻 矩阵黑客墨镜',
      '📼 1984复古录像带滤镜',
    ],
  },
};

const APP_SUGGESTIONS: Record<CoreStudioLang, { greeting: string[]; gibberish: string[] }> = {
  fr: {
    greeting: [
      '🧮 Calculatrice scientifique pro',
      '⏱️ Minuteur Pomodoro focus 25 min',
      '✅ Liste de tâches & planning quotidien',
      '💰 Gestionnaire de budget & dépenses',
    ],
    gibberish: [
      '🧮 Calculatrice pro',
      '⏱️ Minuteur Pomodoro',
      '✅ Liste de tâches',
      '🔄 Convertisseur d’unités & devises',
    ],
  },
  en: {
    greeting: [
      '🧮 Pro scientific calculator',
      '⏱️ 25-min Pomodoro focus timer',
      '✅ Daily to-do list & planner',
      '💰 Budget & expense tracker',
    ],
    gibberish: [
      '🧮 Pro Calculator',
      '⏱️ Pomodoro Timer',
      '✅ To-Do Checklist',
      '🔄 Unit & Currency Converter',
    ],
  },
  es: {
    greeting: [
      '🧮 Calculadora científica pro',
      '⏱️ Temporizador Pomodoro 25 min',
      '✅ Lista de tareas y agenda',
      '💰 Control de presupuesto y gastos',
    ],
    gibberish: [
      '🧮 Calculadora Pro',
      '⏱️ Temporizador Pomodoro',
      '✅ Lista de tareas',
      '🔄 Conversor de unidades',
    ],
  },
  de: {
    greeting: [
      '🧮 Wissenschaftlicher Pro-Rechner',
      '⏱️ 25-Min Pomodoro Focus-Timer',
      '✅ Tägliche To-Do-Liste & Planer',
      '💰 Budget- & Ausgaben-Tracker',
    ],
    gibberish: [
      '🧮 Pro-Rechner',
      '⏱️ Pomodoro Timer',
      '✅ To-Do-Liste',
      '🔄 Einheitenumrechner',
    ],
  },
  ja: {
    greeting: [
      '🧮 高機能関数電卓アプリ',
      '⏱️ 25分ポモドーロ集中タイマー',
      '✅ デイリーToDoリスト＆プランナー',
      '💰 家計簿＆収支トラッカー',
    ],
    gibberish: [
      '🧮 電卓アプリ',
      '⏱️ ポモドーロタイマー',
      '✅ ToDoチェックリスト',
      '🔄 単位・通貨コンバーター',
    ],
  },
  ar: {
    greeting: [
      '🧮 آلة حاسبة علمية احترافية',
      '⏱️ مؤقت بومودورو للتركيز 25 دقيقة',
      '✅ قائمة مهام وجدول يومي',
      '💰 متتبع الميزانية والمصاريف',
    ],
    gibberish: [
      '🧮 آلة حاسبة',
      '⏱️ مؤقت تركيز',
      '✅ قائمة مهام',
      '🔄 محول وحدات',
    ],
  },
  zh: {
    greeting: [
      '🧮 专业科学计算器应用',
      '⏱️ 25分钟番茄钟专注计时器',
      '✅ 每日待办清单与日程规划',
      '💰 个人预算与收支记账本',
    ],
    gibberish: [
      '🧮 计算器应用',
      '⏱️ 番茄钟计时器',
      '✅ 待办清单',
      '🔄 单位与汇率换算器',
    ],
  },
};

export interface SixAIDialogueLine {
  modelId: AIModelId;
  name: string;
  role: string;
  color: string;
  text: string;
}

export interface SixAIDialogueResult {
  intro: string;
  unifiedMessage: string;
  lines: SixAIDialogueLine[];
  suggestions: string[];
  plan?: AICreationPlan;
}

export function buildUnifiedCreationMessage(params: {
  mode: 'game' | 'app' | 'filter';
  title: string;
  userPrompt: string;
  categoryOrGenre?: string;
  is3dBeta?: boolean;
  vmRenderOps?: number;
  lang: SupportedLang;
  features?: string[];
}): string {
  const { mode, title, userPrompt, categoryOrGenre, is3dBeta, vmRenderOps, lang, features } = params;
  const cleanPrompt = (userPrompt || title).trim();
  const isFr = lang === 'fr';
  const opsLabel = typeof vmRenderOps === 'number' && vmRenderOps > 0 ? ` (${vmRenderOps} rendus vérifiés sans écran noir)` : '';

  if (mode === 'game') {
    if (isFr) {
      return [
        `✨ **${title}** est prêt à jouer${is3dBeta ? ' en mode 3D WebGL' : ''}${opsLabel} !`,
        `Conçu d'une seule voix pour ta demande (« ${cleanPrompt} »), ce jeu${categoryOrGenre ? ` de type ${categoryOrGenre}` : ''} combine un moteur fluide à 60 FPS, une direction artistique lumineuse avec particules d'impact et un accompagnement sonore WebAudio réactif.`,
        `📱 **Sur mobile & tablette** : joue directement au doigt sur l'écran (tap/glisser et boutons tactiles élargis >=44px). 💻 **Sur ordinateur** : utilise la souris ou les flèches/WASD + Espace. Tu peux tester dans l'aperçu ou publier immédiatement dans le flux !`,
      ].join('\n\n');
    }
    return [
      `✨ **${title}** is ready to play${is3dBeta ? ' in 3D WebGL' : ''}!`,
      `Built specifically for "${cleanPrompt}"${categoryOrGenre ? ` (${categoryOrGenre})` : ''}, it pairs a 60 FPS interactive engine with custom visual effects, particle bursts, and live WebAudio SFX.`,
      `📱 **Touch (Mobile/Tablet)**: Play effortlessly with thumb/finger taps and responsive >=44px touch buttons. 💻 **Desktop**: Mouse/keyboard arrows & Spacebar supported.`,
    ].join('\n\n');
  }

  if (mode === 'app') {
    const featStr = features && features.length > 0 ? ` Fonctions incluses : ${features.slice(0, 4).join(' • ')}.` : '';
    if (isFr) {
      return [
        `📱 **${title}** est prêt à l'emploi${is3dBeta ? ' en studio 3D' : ''}${opsLabel} !`,
        `Nous avons assemblé une vraie application web interactive adaptée à « ${cleanPrompt} », avec calculs et état en temps réel, thème verre sombre lisible et retours tactiles discrets.${featStr}`,
        `👆 **Ergonomie tactile** : tous les champs et boutons ont été calibrés pour les doigts sur mobile/tablette comme sur ordinateur. Ouvre l'aperçu pour l'utiliser ou publie-la dans le fil !`,
      ].join('\n\n');
    }
    return [
      `📱 **${title}** is ready to use!`,
      `Designed as a genuine interactive web tool for "${cleanPrompt}" with real-time state updates, crisp dark-glass UI, and clean tactile audio feedback.`,
      `👆 Adapted with comfortable >=44px touch controls for phones, tablets, and desktop browsers.`,
    ].join('\n\n');
  }

  if (isFr) {
    return [
      `🎭 **${title}** est calibré et prêt pour ta caméra${is3dBeta ? ' en AR 3D' : ''} !`,
      `À partir de ta description (« ${cleanPrompt} »), nous avons sculpté les accessoires AR, synchronisé le suivi visage 60 FPS, optimisé la clarté lumineuse sans voile opaque et ajouté particules + déclencheur audio.`,
      `📸 Ouvre l'aperçu caméra pour l'essayer en direct ou capture un cliché à publier dans le flux MultiScroll !`,
    ].join('\n\n');
  }
  return [
    `🎭 **${title}** AR Filter is calibrated and live!`,
    `Crafted for "${cleanPrompt}" with 60 FPS facial landmark tracking, crisp camera clarity, dynamic particles, and shutter sound FX.`,
    `📸 Open the camera preview to test it live or capture and publish to MultiScroll!`,
  ].join('\n\n');
}

export type StudioIntent = 'chat' | 'plan' | 'build';

const EXPLICIT_PLAN_WORDS_REGEX =
  /\b(plan|propose|proposition|id[eé]e|id[eé]es|concept|sc[eé]nario|cahier des charges|suggestion|suggestions|brouillon|blueprint|avant de cr[eé]er|on pourrait faire|j'aimerais bien un|et si on faisait|imaginer|imagine|concevoir|brainstorm|inventer|suggest|outline)\b/i;

const EXPLICIT_BUILD_COMMAND_REGEX =
  /\b(fais[- ]?moi|fais[- ]?nous|fais un(?:e)?|cr[eé]e[- ]?moi|cr[eé]e[- ]?nous|cr[eé]e un(?:e)?|g[eé]n[eè]re|construis|programme|code[- ]?moi|fabrique|je veux un(?:e)?|lance la cr[eé]ation|make me|create a|build a|generate a|code a)\b/i;

const EXPLICIT_CHAT_QUESTION_REGEX =
  /(\?$|\b(bonjour|salut|coucou|hello|hey|hi|yo|wesh|bonsoir|ça va|ca va|comment allez[- ]vous|comment tu vas|merci|bravo|super|g[eé]nial|cool|nul|moche|pourquoi|comment|qui [eê]tes|qu'est[- ]ce|quel est|quelle est|est[- ]ce que|peux[- ]tu|pouvez[- ]vous|tu peux|vous pouvez|savez[- ]vous|tu sais|c'est quoi|explique|dis[- ]moi|parle[- ]moi|j'ai un bug|bug|erreur|marche pas|ne fonctionne pas|probl[eè]me|aide[- ]moi|au secours|help|stop|arr[eê]te|attends|discuter|parler|causer)\b)/i;

const CREATIVE_SUBJECT_REGEX =
  /\b(jeu|game|foot|soccer|course|racing|voiture|sous[- ]?marin|avion|espace|space|combat|boxe|cuisine|chef|pizza|zombie|dragon|ninja|samoura[iï]|labyrinthe|plateforme|tennis|basket|quiz|appli|app|application|calculatrice|budget|pomodoro|todo|t[aâ]ches|m[eé]t[eé]o|sport|fitness|musique|piano|synth[eé]|dessin|filtre|cam[eé]ra|visage|vampire|cyberpunk|manga|anime|couronne|lunettes|flammes|3d)\b/i;

/**
 * Extracts a concise, human-readable topic phrase from noisy conversational input.
 */
function extractTopicPhrase(raw: string): string {
  const cleaned = raw
    .replace(/^(salut|bonjour|coucou|hey|hello|yo|bonsoir)[,!\s]*/i, '')
    .replace(/(?:est[- ]ce que\s+(?:tu|vous)\s+(?:peux|pouvez)|tu peux|vous pouvez|peux[- ]tu|pouvez[- ]vous|j['’ ]?aimerais(?:\s+bien)?|je voudrais|aide[- ]?moi\s+[àa]|(?:m['’ ]|t['’ ]|l['’ ])?aider\s+[àa]|(?:m['’ ]|l['’ ])?expliquer(?:\s+comment(?:\s+faire)?)?|imaginer|concevoir|proposer|un plan pour|quelques id[eé]es pour)/gi, ' ')
    .replace(/\b(cr[eé]er|faire)\s+(?=un(?:e)?\s)/gi, ' ')
    .replace(/[?!.]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length >= 3 ? cleaned : raw.trim();
}

function buildTopicContextAdvice(clean: string, mode: 'game' | 'filter' | 'app', lang: SupportedLang): {
  summary: string;
  mechanics: string[];
  visuals: string;
  touchNote: string;
  suggestions: string[];
} {
  const lower = clean.toLowerCase();
  const topic = extractTopicPhrase(clean);
  const isSea = /sous[- ]?marin|mer|oc[eé]an|plage|aquatique|requin|corail|water|ocean|submarine|underwater/i.test(lower);
  const isRacing = /course|voiture|kart|f1|drift|moto|circuit|vitesse|rally|race|racing/i.test(lower);
  const isFoot = /foot|soccer|ballon|but|gardien|penalty/i.test(lower);
  const isSpace = /espace|fus[eé]e|plan[eè]te|galaxie|ast[eé]ro[iï]de|space|alien|mars/i.test(lower);
  const isFight = /combat|boxe|samoura|ninja|duel|katana|baston|karat|fight/i.test(lower);
  const isCooking = /cuisine|chef|burger|pizza|g[aâ]teau|recette|resto|cook/i.test(lower);
  const isCalc = /calcul|math|scientifique|convertisseur|taux/i.test(lower);
  const isBudget = /budget|argent|d[eé]pense|finance|compte|euro/i.test(lower);
  const isTimer = /pomodoro|minuteur|chrono|focus|temps|timer/i.test(lower);
  const isVampireNeon = /vampire|n[eé]on|cyber|manga|anime|flamme|couronne|dragon|glace|or|dor[eé]/i.test(lower);

  if (mode === 'game') {
    if (isSea && isRacing) {
      return {
        summary: lang === 'fr'
          ? `Une **course sous-marine** (« ${topic} ») a un énorme potentiel sur MultiScroll ! On peut jouer à fond sur l'inertie fluide de l'eau, les courants marins accélérateurs et les obstacles des abysses.`
          : `An **underwater racing game** ("${topic}") has huge potential! Smooth water drag, turbo current rings, and abyssal hazards will make it stand out immediately.`,
        mechanics: lang === 'fr'
          ? ['Pilotage 360° ou multi-voies avec bulles de **Turbo Hydro**', 'Récifs coralliens, mines marines et pieuvres à esquiver', 'Jauge d’oxygène / boost + chronomètre et classement combo']
          : ['Smooth water physics with **Hydro Turbo** rings', 'Coral reefs, sea mines & currents to weave through', 'Boost gauge, lap timer & combo points'],
        visuals: lang === 'fr' ? 'Rayons lumineux filtrant sous la surface, bancs de poissons néon et traînées de bulles.' : 'Underwater sunbeams, neon fish schools, and bubble wakes.',
        touchNote: lang === 'fr' ? 'Joystick tactile large à gauche + bouton Boost dédié (>=48px) à droite pour jouer au pouce sans gêne.' : 'Large left thumb steer pad + dedicated Boost button on the right.',
        suggestions: lang === 'fr'
          ? ['Fais-moi cette course sous-marine', 'Ajoute des requins et des anneaux turbo', 'Fais-le en 3D sous l’océan', 'Propose un autre mode arcade']
          : ['Make me this underwater racing game', 'Add sharks and turbo rings', 'Build it in 3D underwater', 'Suggest another arcade mode'],
      };
    }
    if (isFoot) {
      return {
        summary: lang === 'fr'
          ? `Pour ton concept de **foot** (« ${topic} »), l'important est de sentir l'impact du ballon, des dribbles nerveux et un gardien qui réagit vraiment.`
          : `For your **soccer** concept ("${topic}"), snappy dribbling, curved shots, and a responsive keeper make the match addictive.`,
        mechanics: lang === 'fr'
          ? ['Dribbles fluides + jauge de frappe brossée ou tir puissant', 'Gardien IA réactif et défenseurs à contourner', isSea ? 'Ballon hydrodynamique sur vagues mouvantes et buts bouées' : 'Bonus vitesse / tir enflammé après 3 passes ou buts']
          : ['Fluid dribbling + charged curved shot', 'Reactive AI keeper & defenders', isSea ? 'Water splash physics & floating buoy goals' : 'Power-shot combo multiplier'],
        visuals: lang === 'fr' ? (isSea ? 'Lagon turquoise, écume animée et reflets solaires sur l’eau.' : 'Pelouse dynamique, projecteurs de stade et traînée lumineuse sur le ballon.') : 'Bright stadium turf or ocean pitch with ball trails.',
        touchNote: lang === 'fr' ? 'Pad de déplacement ergonomique + gros bouton Tir/Tacle accessible immédiatement au pouce.' : 'Responsive touch D-pad + large Shoot/Tackle button.',
        suggestions: lang === 'fr'
          ? ['Crée-moi ce jeu de foot maintenant', 'Mode penalty avec tirs brossés', 'Ajoute des pouvoirs spéciaux', 'Version 3D du stade']
          : ['Create this soccer game now', 'Penalty shootout mode', 'Add special power-ups', '3D stadium version'],
      };
    }
    if (isRacing || isSpace || isFight || isCooking) {
      const label = isRacing ? 'course arcade' : isSpace ? 'aventure spatiale' : isFight ? 'duel de combat' : 'simulation de cuisine';
      return {
        summary: lang === 'fr'
          ? `Super idée de **${label}** autour de « ${topic} » ! Voici comment on peut la rendre nerveuse, lisible dès la première seconde et super fun à rejouer :`
          : `Awesome **${label}** idea around "${topic}"! Here is how to make it punchy, immediately readable, and addictive:`,
        mechanics: lang === 'fr'
          ? [`Boucle de gameplay claire centrée sur ${topic}`, 'Progression par vagues/niveaux avec combos et multiplicateur de score', 'Pouvoir spécial déclenchable au bon timing + effets sonores WebAudio']
          : [`Tight core loop built around ${topic}`, 'Progressive waves/stages with score combos', 'Timed special ability + dynamic WebAudio SFX'],
        visuals: lang === 'fr' ? 'Contraste net personnage/décor, particules d’impact et HUD compact lisible.' : 'Crisp foreground/background contrast, particle hits & clean HUD.',
        touchNote: lang === 'fr' ? 'Commandes tactiles larges en bas d’écran pour mobile + raccourcis clavier complets sur PC.' : 'Thumb-friendly bottom controls on mobile + full keyboard support.',
        suggestions: lang === 'fr'
          ? [`Fais-moi un jeu de ${topic}`, `Ajoute un mode boss à ${topic}`, `Passe ${topic} en 3D`, 'Quelles mécaniques pour le score ?']
          : [`Make me a ${topic} game`, `Add boss waves to ${topic}`, `Make ${topic} in 3D`, 'How should scoring work?'],
      };
    }
  }

  if (mode === 'app') {
    const appFocus = isCalc ? 'calcul avancé' : isBudget ? 'suivi budgétaire' : isTimer ? 'productivité chronométrée' : topic;
    return {
      summary: lang === 'fr'
        ? `Excellente piste d’application autour de **${appFocus}** ! On peut concevoir une interface ultra claire où chaque action répond instantanément sans rechargement.`
        : `Great app concept around **${appFocus}**! We can craft a clean, instant-feedback interface without clutter.`,
      mechanics: lang === 'fr'
        ? ['Saisie rapide adaptée au clavier mobile & ordinateur', 'Calculs / graphiques / états mis à jour en temps réel', 'Sauvegarde automatique locale + réinitialisation / export pratique']
        : ['Fast mobile & desktop input controls', 'Live calculations & instant visual summaries', 'Local auto-save + quick reset/export'],
      visuals: lang === 'fr' ? 'Cartes sombres contrastées, typographie tabulaire pour les chiffres et icônes lisibles.' : 'High-contrast dark cards with tabular numerals.',
      touchNote: lang === 'fr' ? 'Tous les boutons et champs font au moins 44px de haut pour éviter les fautes de frappe au doigt.' : 'All interactive buttons are sized >=44px for effortless thumb taps.',
      suggestions: lang === 'fr'
        ? [`Crée-moi cette appli : ${topic}`, 'Ajoute un historique des entrées', 'Ajoute un export ou récapitulatif visuel', 'Propose une amélioration UX']
        : [`Build this app: ${topic}`, 'Add entry history', 'Add a visual summary', 'Suggest a UX improvement'],
    };
  }

  if (mode === 'filter') {
    return {
      summary: lang === 'fr'
        ? `Très belle direction artistique pour ton filtre caméra **${isVampireNeon ? clean : topic}** ! En réalité augmentée, le secret c'est de garder le visage parfaitement net tout en plaçant des accessoires et particules bien ancrés.`
        : `Great AR visual direction for **${topic}**! The key in AR is keeping the face crystal-clear while anchoring crisp glowing accessories and particles.`,
      mechanics: lang === 'fr'
        ? ['Ancrage temps réel yeux / front / bouche à 60 FPS', 'Jeu de lumière subtil (halo, reflets ou teinte optique) sans masquer le visage', 'Déclencheur photo instantané + effet sonore de capture']
        : ['60 FPS eye/forehead/mouth tracking', 'Subtle optical glow & particles without muddying the face', 'Instant HD snapshot + shutter audio'],
      visuals: lang === 'fr' ? 'Contrastes lumineux, particules flottantes autour de la tête et rendu 3D optionnel.' : 'Luminous accents, floating particles & optional 3D accessories.',
      touchNote: lang === 'fr' ? 'Boutons caméra/capture/flip faciles d’accès en bas de l’aperçu mobile.' : 'Easy thumb-reachable camera capture & flip controls.',
      suggestions: lang === 'fr'
        ? [`Crée ce filtre AR : ${topic}`, 'Ajoute des particules néon animées', 'Passe ce filtre en 3D', 'Quel shader optique irait bien ?']
        : [`Create this AR filter: ${topic}`, 'Add animated neon particles', 'Make it 3D', 'Which lens shader fits best?'],
    };
  }

  return {
    summary: lang === 'fr'
      ? `Bien noté pour **« ${topic} »** ! C’est un thème super parlant pour un jeu sur MultiScroll.`
      : `Great pitch around **"${topic}"**! It translates cleanly into a custom MultiScroll game.`,
    mechanics: lang === 'fr'
      ? [`Action principale immédiate inspirée de ${topic}`, 'Système d’objectifs, vagues ou obstacles progressifs', 'Feedback visuel + bruitages WebAudio à chaque réussite']
      : [`Immediate core action inspired by ${topic}`, 'Progressive goals & obstacles', 'Crisp VFX + WebAudio feedback'],
    visuals: lang === 'fr' ? 'Univers visuel dédié sur-mesure (aucun modèle recyclé).' : 'Bespoke visual world with zero recycled templates.',
    touchNote: lang === 'fr' ? 'Ergonomie calibrée pour jouer confortablement au doigt sur téléphone/tablette.' : 'Calibrated for mobile/tablet thumb play.',
    suggestions: lang === 'fr'
      ? [`Fais-moi un jeu sur ${topic}`, 'Propose 3 idées de pouvoirs spéciaux', 'Fais-le en 3D', 'Comment le publier ensuite ?']
      : [`Make me a game about ${topic}`, 'Suggest 3 special power-ups', 'Build it in 3D', 'How do I publish it?'],
  };
}

/**
 * Distinguishes:
 * - 'chat': user wants to talk, ask a non-brainstorming question, report an issue, or greet the 6 AIs -> answer conversationally
 * - 'plan': user asks for a plan/idea/brainstorm or pitches a topic phrase -> discuss & show CreationPlanCard
 * - 'build': user explicitly commands to make/create/modify a game/app/filter -> build that exact creation right away
 */
export function classifyStudioMessageIntent(
  rawText: string,
  _mode: 'game' | 'app' | 'filter',
  hasActiveProject = false
): StudioIntent {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return 'chat';
  const norm = normalizeForFuzzy(trimmed);

  const isExplanatoryQuestion =
    /\b(explique|c['’ ]?est quoi|pourquoi|comment\s+(?:faire|cr[eé]er|fonctionne|[cç]a marche|publier|jouer|utiliser)|quel(?:le)? est|qu['’ ]?est[- ]?ce|bug|erreur|marche pas|ne fonctionne pas|cass[eé]|qui [eê]tes|comment tu vas|[cç]a va)\b/i.test(norm);

  // 1. Explicit request for a plan or creative brainstorm ("aide moi à imaginer...", "des idées de...", "propose un plan...")
  if (EXPLICIT_PLAN_WORDS_REGEX.test(trimmed) || EXPLICIT_PLAN_WORDS_REGEX.test(norm)) {
    return 'plan';
  }

  // 2. Explicit explanatory/Q&A questions ("comment faire un bon jeu ?", "explique...") ALWAYS chat naturally
  if (isExplanatoryQuestion) {
    return 'chat';
  }

  // 3. Explicit imperative build/create commands ("fais moi un jeu de foot dans la mer", "crée une calculatrice")
  if (EXPLICIT_BUILD_COMMAND_REGEX.test(trimmed) || EXPLICIT_BUILD_COMMAND_REGEX.test(norm)) {
    if (!trimmed.endsWith('?')) {
      return 'build';
    }
  }

  // 4. Explicit edit/modification on an already open project (not a question)
  if (hasActiveProject && MODIFICATION_INTENT_REGEX.test(norm) && !trimmed.endsWith('?')) {
    return 'build';
  }

  // 5. Creative brainstorm question pitching a specific concept ("vous pouvez m'aider pour un jeu de course sous-marin ?")
  if (
    (trimmed.endsWith('?') || /\b(aide[- ]?moi|et si on)\b/i.test(norm)) &&
    CREATIVE_SUBJECT_REGEX.test(norm)
  ) {
    return 'plan';
  }

  // 6. Greetings, pure Q&A, bug reports, remarks, general conversation
  if (EXPLICIT_CHAT_QUESTION_REGEX.test(trimmed) || EXPLICIT_CHAT_QUESTION_REGEX.test(norm)) {
    return 'chat';
  }

  // 7. Standalone short remarks with no creative keywords -> chat
  const check = isConversationalOnly(trimmed.toLowerCase(), trimmed, hasActiveProject);
  if (check.greeting || check.nonsense) {
    return 'chat';
  }

  // 8. Creative topic phrase (e.g. "foot dans la mer", "calculatrice scientifique") -> discuss & propose plan
  return 'plan';
}

export interface CrossStudioMismatch {
  detectedIntent: 'game' | 'app' | 'filter';
  targetStudio: 'game' | 'app' | 'filter';
  message: string;
  ctaLabel: string;
}

const CROSS_GAME_REGEX =
  /\b(jeu|jeux|game|games|mini[- ]?jeu|fo+t|football|soccer|fifa|basket|basketball|tennis|ping[- ]?pong|pong|pacman|snake|tetris|mario|sonic|zelda|minecraft|roblox|fortnite|chess|[eé]checs|dames|poker|solitaire|morpion|tic[- ]?tac[- ]?toe|labyrinthe|maze|course|racing|kart|drift|f1|rallye|combat|boxe|karat[eé]|bagarre|ninja|samoura[iï]|fps|rpg|moba|arcade|shooter|zombie|dragon|donjon|boss|ennemis|plateforme|platformer|flappy|casse[- ]?brique|penalty|tirs? au but|tournoi|match|citrouille|quiz|quizz|trivia|devinette|memory|sudoku|puissance 4|bataille navale|tower defense|clicker|tycoon|battle royale)\b/i;

const CROSS_APP_OS_REGEX =
  /\b(os|syst[eè]me d['’ ]?exploitation|operating system|bureau virtuel|windows|macos|linux|ubuntu|android os|ios|webos|desktop os|explorateur de fichiers|terminal os|appli|applis|application|applications|outil|outils|logiciel|site web|dashboard|tableau de bord|calculatrice|calculette|horloge|r[eé]veil|chronom[eè]tre|minuteur|pomodoro|agenda|calendrier|bloc[- ]?notes|notes|todo|to[- ]?do|t[aâ]ches|budget|d[eé]penses|convertisseur|m[eé]t[eé]o|dictionnaire|traducteur|lecteur musique|lecteur vid[eé]o|navigateur|browser|messagerie|tableur|excel|word|gestionnaire|editeur de texte|[eé]diteur de texte|utilitaire)\b/i;

const CROSS_FILTER_REGEX =
  /\b(filtre|filtres|filter|cam[eé]ra|selfie|visage|face|masque|lunettes|couronne|oreilles|maquillage|r[eé]alit[eé] augment[eé]e|ar face|lens shader|tracking visage)\b/i;

/**
 * Ensures requests are routed to the right creative studio:
 * - In Filtres: any game request -> redirect to Jeux; any OS/app request -> redirect to Applis.
 * - In Jeux: any OS / utility app request -> redirect to Applis (NEVER Filtres).
 * - In Applis: any game request -> redirect to Jeux; any AR camera filter request -> redirect to Filtres.
 */
export function detectCrossStudioMismatch(
  rawText: string,
  currentStudio: 'game' | 'app' | 'filter',
  lang: SupportedLang = 'fr'
): CrossStudioMismatch | null {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return null;
  const norm = normalizeForFuzzy(trimmed);

  const wantsGame =
    CROSS_GAME_REGEX.test(trimmed) || CROSS_GAME_REGEX.test(norm);
  const wantsAppOrOs =
    CROSS_APP_OS_REGEX.test(trimmed) || CROSS_APP_OS_REGEX.test(norm);
  const wantsFilter =
    CROSS_FILTER_REGEX.test(trimmed) || CROSS_FILTER_REGEX.test(norm);

  const isFr = lang === 'fr';

  if (currentStudio === 'filter') {
    if (wantsGame && !/\b(filtre|cam[eé]ra|visage|selfie)\b/i.test(norm)) {
      return {
        detectedIntent: 'game',
        targetStudio: 'game',
        message: isFr
          ? `🎮 Tu as demandé un jeu (« ${trimmed} ») ! Les filtres caméra ne créent pas de jeux : fais-le plutôt dans le **Studio Jeux** (valable pour tous les jeux : foot, course, arcade, combat...).`
          : `🎮 It looks like you asked for a game ("${trimmed}")! Please build games in the **Games Studio** instead of Filters.`,
        ctaLabel: isFr ? 'Aller dans Jeux 🎮' : 'Open Games Studio 🎮',
      };
    }
    if (wantsAppOrOs && !wantsFilter) {
      return {
        detectedIntent: 'app',
        targetStudio: 'app',
        message: isFr
          ? `📱 Tu as demandé un OS ou une application (« ${trimmed} ») ! Fais-le plutôt dans le **Studio Applis**.`
          : `📱 It looks like you asked for an OS or app ("${trimmed}")! Please create it in the **Apps Studio**.`,
        ctaLabel: isFr ? 'Aller dans Applis 📱' : 'Open Apps Studio 📱',
      };
    }
  }

  if (currentStudio === 'game') {
    if (wantsAppOrOs && !/\b(jeu|jeux|game|mini[- ]?jeu)\b/i.test(norm)) {
      return {
        detectedIntent: 'app',
        targetStudio: 'app',
        message: isFr
          ? `📱 Tu demandes un OS ou une application (« ${trimmed} ») ! Pour créer un OS, un outil ou une application, il faut le faire dans le **Studio Applis** (et non dans Jeux ou Filtres).`
          : `📱 You asked for an OS or app ("${trimmed}")! Please build OS interfaces and apps in the **Apps Studio** (not Games or Filters).`,
        ctaLabel: isFr ? 'Aller dans Applis 📱' : 'Open Apps Studio 📱',
      };
    }
    if (wantsFilter && !wantsGame) {
      return {
        detectedIntent: 'filter',
        targetStudio: 'filter',
        message: isFr
          ? `🎭 Tu as demandé un filtre caméra (« ${trimmed} ») ! Crée-le directement dans le **Studio Filtres AR**.`
          : `🎭 You asked for an AR camera filter ("${trimmed}")! Please create it in the **Filters Studio**.`,
        ctaLabel: isFr ? 'Aller dans Filtres 🎭' : 'Open Filters Studio 🎭',
      };
    }
  }

  if (currentStudio === 'app') {
    if (wantsGame && !wantsAppOrOs) {
      return {
        detectedIntent: 'game',
        targetStudio: 'game',
        message: isFr
          ? `🎮 Tu as demandé un jeu (« ${trimmed} ») ! Crée-le directement dans le **Studio Jeux**.`
          : `🎮 You asked for a game ("${trimmed}")! Please create it in the **Games Studio**.`,
        ctaLabel: isFr ? 'Aller dans Jeux 🎮' : 'Open Games Studio 🎮',
      };
    }
    if (wantsFilter && !wantsAppOrOs) {
      return {
        detectedIntent: 'filter',
        targetStudio: 'filter',
        message: isFr
          ? `🎭 Tu as demandé un filtre caméra (« ${trimmed} ») ! Crée-le directement dans le **Studio Filtres AR**.`
          : `🎭 You asked for an AR camera filter ("${trimmed}")! Please create it in the **Filters Studio**.`,
        ctaLabel: isFr ? 'Aller dans Filtres 🎭' : 'Open Filters Studio 🎭',
      };
    }
  }

  return null;
}

export function isDirectNewCreationPrompt(rawText: string): boolean {
  const trimmed = (rawText || '').trim();
  const norm = normalizeForFuzzy(trimmed);
  return (
    /\b(fais[- ]?moi|fais[- ]?nous|fais un(?:e)?|cr[eé]e[- ]?moi|cr[eé]e un(?:e)?|g[eé]n[eè]re|construis|nouveau jeu|nouvelle appli|nouveau filtre|autre jeu|autre appli|autre filtre|je veux un(?:e)?)\b/i.test(trimmed) ||
    /\b(fais[- ]?moi|cr[eé]e|g[eé]n[eè]re|nouveau|make me|create a|build a)\b/i.test(norm)
  ) && !/\b(modifie|change|ajoute|enl[eè]ve|retire|am[eé]liore|plus de|moins de)\b/i.test(norm);
}

export function generateLocal6AIDialogue(
  userText: string,
  mode: 'game' | 'filter' | 'app',
  lang: SupportedLang = 'fr',
  options?: { intentHint?: 'chat' | 'plan'; hasActiveProject?: boolean }
): SixAIDialogueResult {
  const L: CoreStudioLang = resolveStudioLang(lang);
  const clean = (userText || '').trim();
  const isFilter = mode === 'filter';
  const isApp = mode === 'app';
  const resolvedIntent: 'chat' | 'plan' =
    options?.intentHint ||
    (classifyStudioMessageIntent(clean, mode, Boolean(options?.hasActiveProject)) === 'chat' ? 'chat' : 'plan');
  const defaultSuggestions = isFilter
    ? FILTER_SUGGESTIONS[L].greeting.slice(0, 4)
    : isApp
    ? APP_SUGGESTIONS[L].greeting.slice(0, 4)
    : GAME_SUGGESTIONS[L].greeting.slice(0, 4);

  const topicAdvice = buildTopicContextAdvice(clean, mode, L);
  const suggestions = clean.length >= 6 && !/^(salut|bonjour|coucou|hello|hey|hi|yo|ça va|merci)$/i.test(clean)
    ? topicAdvice.suggestions
    : defaultSuggestions;

  if (resolvedIntent === 'chat') {
    const isGreeting = /^(bonjour|salut|coucou|hello|hey|hi|yo|wesh|bonsoir|ça va|ca va|comment tu vas|comment allez[- ]?vous)[!?. ]*$/i.test(clean) ||
      (/\b(bonjour|salut|coucou|hello|hey|ça va|comment allez)\b/i.test(clean) && clean.split(/\s+/).length <= 6);
    const isBugAsk = /\b(bug|erreur|marche pas|ne fonctionne pas|cass[eé]|probl[eè]me|fix|corrige|[eé]cran noir|bloque)\b/i.test(clean);
    const isThanks = /\b(merci|bravo|super|g[eé]nial|cool|top|parfait)\b/i.test(clean) && clean.split(/\s+/).length <= 7;
    const isWhoAsk = /\b(qui [eê]tes|savez[- ]vous|savez faire|c'est quoi|comment ça marche|comment fonctionne)\b/i.test(clean);
    const isPublishAsk = /\b(publier|publication|commentaire|remix|priv[eé]|amis|abonn[eé]s)\b/i.test(clean);
    const isHowToGoodAsk = /\b(comment faire|astuce|conseils?|r[eé]ussir|bon jeu|bonne appli|bon filtre)\b/i.test(clean);

    const chatIntroFr = isGreeting
      ? `Salut ! Les 6 IA sont bien là avec toi et prêtes à discuter ou créer ce que tu veux :`
      : isBugAsk
      ? `On regarde ça tout de suite ensemble ! Voici la réponse des 6 IA :`
      : isThanks
      ? `Avec plaisir ! Voici ce que les 6 IA te répondent :`
      : isWhoAsk
      ? `Voici comment les 6 IA collaborent pour toi en direct :`
      : `Voici la réponse des 6 IA à ton message (« ${clean} ») :`;

    const chatLinesFr: SixAIDialogueLine[] = isBugAsk
      ? [
          { modelId: 'grok', name: 'Grok 3 (6e IA)', role: 'Diagnostic', color: '#f8fafc', text: `J'ai noté ton signalement : « ${clean} ». Dis-nous exactement ce qui bloque sur l'écran !` },
          { modelId: 'claude', name: 'Claude 3.7', role: 'Correctif Code', color: '#f59e0b', text: `Dès que tu précises le souci (ou si tu cliques sur Corriger), je réécris la logique proprement.` },
          { modelId: isFilter ? 'canva' : isApp ? 'deepseek' : 'midjourney', name: isFilter ? 'Canva AI' : isApp ? 'DeepSeek V3' : 'Midjourney v6', role: isFilter ? 'Design & Tracking' : isApp ? 'UX & Code' : 'Direction Artistique', color: isFilter ? '#22d3ee' : isApp ? '#06b6d4' : '#ec4899', text: `Je vérifie aussi si c'est un souci de visuels, de boutons tactiles ou d'affichage.` },
          { modelId: 'chatgpt', name: 'ChatGPT 4o', role: 'Audit VM', color: '#10b981', text: `Je relance un contrôle complet sans erreur JS ni écran noir dès que tu valides.` },
          { modelId: 'perplexi', name: 'Perplexity', role: 'Visuels', color: '#a855f7', text: `Je m'assure que tous les décors et sprites restent bien visibles et nets.` },
          { modelId: 'copilot', name: 'Copilot', role: 'Audio', color: '#38bdf8', text: `Et je garde tous les effets sonores synchronisés sans latence.` },
        ]
      : [
          {
            modelId: 'grok',
            name: 'Grok 3 (6e IA)',
            role: 'Discussion & Recherche',
            color: '#f8fafc',
            text: isGreeting
              ? `Salut ! Ça va super bien ! Parle-nous librement ou dis « fais-moi un jeu de... » quand tu veux qu'on crée quelque chose.`
              : `J'ai bien lu ton message (« ${clean} »). On peut l'explorer ensemble ou en faire une création complète !`,
          },
          {
            modelId: 'claude',
            name: 'Claude 3.7',
            role: isFilter ? 'Filtres AR' : isApp ? 'Applis Web' : 'Jeux Sur-Mesure',
            color: '#f59e0b',
            text: `Prêt à coder du 100% sur-mesure selon notre échange.`,
          },
          {
            modelId: isFilter ? 'canva' : isApp ? 'deepseek' : 'midjourney',
            name: isFilter ? 'Canva AI' : isApp ? 'DeepSeek V3' : 'Midjourney v6',
            role: isFilter ? 'Design AR & Calques' : isApp ? 'Architecture & UX' : 'Direction Artistique',
            color: isFilter ? '#22d3ee' : isApp ? '#06b6d4' : '#ec4899',
            text: topicAdvice.touchNote,
          },
          {
            modelId: 'chatgpt',
            name: 'ChatGPT 4o',
            role: 'Vérification',
            color: '#10b981',
            text: `Audit complet garanti sans erreur avant chaque rendu.`,
          },
          {
            modelId: 'perplexi',
            name: 'Perplexity',
            role: 'Style & Visuels',
            color: '#a855f7',
            text: topicAdvice.visuals,
          },
          {
            modelId: 'copilot',
            name: 'Copilot',
            role: 'Audio & Ambiance',
            color: '#38bdf8',
            text: `Bruitages WebAudio synchronisés et discrets prêts pour ta session !`,
          },
        ];

    const chatLinesEn: SixAIDialogueLine[] = [
      { modelId: 'grok', name: 'Grok 3 (6th AI)', role: 'Chat & Research', color: '#f8fafc', text: `Heard you on "${clean}"! Happy to brainstorm or build it cleanly whenever you're ready.` },
      { modelId: 'claude', name: 'Claude 3.7', role: isFilter ? 'AR Filters' : isApp ? 'Web Apps' : 'Custom Games', color: '#f59e0b', text: 'Ready to code 100% custom logic with zero recycled templates.' },
      { modelId: isFilter ? 'canva' : isApp ? 'deepseek' : 'midjourney', name: isFilter ? 'Canva AI' : isApp ? 'DeepSeek V3' : 'Midjourney v6', role: isFilter ? 'AR Design' : isApp ? 'App Logic & UX' : 'Visual Art', color: isFilter ? '#22d3ee' : isApp ? '#06b6d4' : '#ec4899', text: topicAdvice.touchNote },
      { modelId: 'chatgpt', name: 'ChatGPT 4o', role: 'QA & Clarity', color: '#10b981', text: 'Verified crash-free before launch.' },
      { modelId: 'perplexi', name: 'Perplexity', role: 'Style & VFX', color: '#a855f7', text: topicAdvice.visuals },
      { modelId: 'copilot', name: 'Copilot', role: 'Audio & SFX', color: '#38bdf8', text: 'WebAudio sound design ready!' },
    ];

    const chatUnifiedFr = isGreeting
      ? `Salut ! Ça fait super plaisir de te retrouver. 👋 On forme ici une seule intelligence créative prête à discuter de tes idées ou à construire de zéro le jeu, l'appli ou le filtre caméra exact que tu imagines.\n\nPar quoi tu as envie de commencer aujourd'hui ? Tu peux me poser une question, me décrire une ambiance (par exemple un jeu sous-marin, une appli utile ou un filtre AR néon), ou me demander d'ajuster un projet existant.`
      : isBugAsk
      ? `On s'occupe de ce bug immédiatement (« ${clean} »). 🔧\n\nVoici ce qu'on vérifie en priorité sur ton projet : la boucle d'affichage / rendu canvas, la réactivité des boutons tactiles sur mobile, et les erreurs de script éventuelles.\n\nDis-moi exactement ce qui se passe à l'écran (écran figé, touche qui ne répond pas, score bloqué ou élément manquant) ou clique sur **Corriger** sur la carte pour qu'on réécrive et re-teste le code proprement !`
      : isThanks
      ? `Avec grand plaisir ! ✨ C'est génial que ça te plaise.\n\nSi tu veux aller encore plus loin, on peut ajouter de nouveaux niveaux, un mode **3D**, affiner la sensibilité tactile pour téléphone, ou choisir un son sur-mesure avant de publier sur MultiScroll.`
      : isWhoAsk
      ? `Dans ce studio, nous unissons 6 expertises (analyse créative, architecture de code sur-mesure, ergonomie mobile/PC, vérification anti-bug en sandbox, direction artistique et design sonore WebAudio) en une seule voix claire.\n\n• **Pour discuter** : pose tes questions ou brainstorme librement, on te répond sans rien lancer à ta place.\n• **Pour planifier** : donne un thème et on te soumet d'abord un plan modifiable avant de coder.\n• **Pour créer** : dis « fais-moi... » ou valide le plan pour obtenir ta création jouable en direct !`
      : isPublishAsk
      ? `Pour publier sur **MultiScroll**, ouvre le tiroir **Publier** sur la carte de ta création : tu peux choisir la visibilité (**Public**, **Amis**, **Abonnés** ou **Privé**) et activer ou désactiver séparément **Autoriser les commentaires** et **Autoriser le remix**.\n\nTu veux qu'on peaufine encore un détail avant que tu publies ?`
      : isHowToGoodAsk
      ? `Voici les 4 secrets pour réussir un excellent ${isFilter ? 'filtre AR' : isApp ? 'outil interactif' : 'jeu'} sur **MultiScroll** :\n\n• **1 idée forte dès les 2 premières secondes** : donne tout de suite l’action centrale (esquive, dash, combo, rythme ou mécanique originale) plutôt qu’un long menu.\n• **Des contrôles pensés pour les pouces** : sur mobile, des zones tactiles larges et claires font toute la différence sur le plaisir de jeu.\n• **Un ressenti immédiat ("game feel")** : feedback visuel (flash, secousse, particules), son bref et progression claire du score ou des niveaux.\n\nTu veux qu’on réfléchisse à un concept précis ensemble ? Dis-moi juste le genre ou l’univers qui te tente !`
      : [
          topicAdvice.summary,
          `• **Pistes concrètes** : ${topicAdvice.mechanics.join(' · ')}\n• **Direction visuelle & tactile** : ${topicAdvice.visuals} ${topicAdvice.touchNote}`,
          `Dis-moi ce que tu préfères garder ou modifier, ou clique sur une suggestion ci-dessous pour qu'on passe au plan ou à la création !`,
        ].join('\n\n');

    const chatUnifiedEn = isGreeting
      ? `Hey! Great to chat with you. 👋 We collaborate as one unified creative brain ready to discuss any concept or build custom games, web apps, and AR filters from scratch.\n\nWhat's on your mind today? Ask a question, pitch a wild concept, or tell us to build something specific!`
      : isBugAsk
      ? `Let's fix that issue right away ("${clean}"). 🔧\n\nTell us exactly what behaves unexpectedly (frozen frame, touch controls, layout, or missing asset) or hit Fix so we patch and VM-verify the code cleanly.`
      : [
          topicAdvice.summary,
          `• **Key ideas**: ${topicAdvice.mechanics.join(' · ')}\n• **Visuals & Touch**: ${topicAdvice.visuals} ${topicAdvice.touchNote}`,
          `Tell us what you'd like to tweak, or tap one of the quick follow-ups below!`,
        ].join('\n\n');

    return {
      intro: L === 'fr' ? chatIntroFr : `Here is what all 6 AIs reply to "${clean}":`,
      unifiedMessage: L === 'fr' ? chatUnifiedFr : chatUnifiedEn,
      lines: L === 'fr' ? chatLinesFr : chatLinesEn,
      suggestions,
      plan: undefined,
    };
  }

  const introMap: Record<CoreStudioLang, string> = {
    fr: isFilter
      ? `Voici ce que les 6 IA te répondent pour ton futur filtre AR (« ${clean} ») :`
      : isApp
      ? `Voici l’équipe des 6 IA prête à coder ton appli (« ${clean} ») :`
      : `Voici l’équipe des 6 IA qui te parle en direct à propos de « ${clean} » :`,
    en: isFilter
      ? `All 6 AIs are speaking to you about your AR filter idea (“${clean}”):`
      : isApp
      ? `All 6 AIs are ready to build your interactive app (“${clean}”):`
      : `All 6 AIs are speaking to you live about “${clean}”:`,
    es: isFilter
      ? `Las 6 IA te hablan en directo sobre tu filtro AR (« ${clean} »):`
      : isApp
      ? `Las 6 IA están listas para programar tu app (« ${clean} »):`
      : `Las 6 IA te hablan en directo sobre « ${clean} »:`,
    de: isFilter
      ? `Alle 6 KIs antworten dir live zu deinem AR-Filter („${clean}“):`
      : isApp
      ? `Alle 6 KIs sind bereit für deine Web-App („${clean}“):`
      : `Alle 6 KIs sprechen live mit dir über „${clean}“:`,
    ja: isFilter
      ? `6つのAIがあなたのARフィルター案（「${clean}」）について話しかけています：`
      : isApp
      ? `6つのAIがあなたのWebアプリ（「${clean}」）の開発準備を整えました：`
      : `6つのAIが「${clean}」についてリアルタイムで語りかけています：`,
    ar: isFilter
      ? `الذكاءات الستة تتحدث معك مباشرة حول فلتر AR (« ${clean} »):`
      : isApp
      ? `الذكاءات الستة مستعدة لبرمجة تطبيقك التفاعلي (« ${clean} »):`
      : `الذكاءات الستة تتحدث معك مباشرة حول « ${clean} »:`,
    zh: isFilter
      ? `6大AI正在针对你的AR滤镜想法（“${clean}”）实时对话：`
      : isApp
      ? `6大AI已准备好为你实时编写交互式应用（“${clean}”）：`
      : `6大AI正在就“${clean}”与你实时对话：`,
  };

  const linesByLang: Record<CoreStudioLang, SixAIDialogueLine[]> = {
    fr: isFilter
      ? [
          { modelId: 'grok', name: 'Grok 3 (6e IA)', role: 'Recherche & Analyse', color: '#f8fafc', text: 'Dis-moi n’importe quel thème de filtre (vampire, manga, cyber, animaux) et je trouve les meilleures références.' },
          { modelId: 'claude', name: 'Claude 3.7', role: 'Crée le Filtre AR', color: '#f59e0b', text: 'Dès que tu valides une idée, je code tous les accessoires AR sur ton visage sans aucun modèle préinstallé.' },
          { modelId: 'canva', name: 'Canva AI', role: 'Design & Calques AR', color: '#22d3ee', text: 'Je compose les calques Canva et cale les yeux, le front et la bouche à 60 FPS pour un suivi naturel.' },
          { modelId: 'chatgpt', name: 'ChatGPT 4o', role: 'Vérifie Caméra', color: '#10b981', text: 'Je vérifie que ta webcam reste bien nette et que la capture photo fonctionne du premier coup.' },
          { modelId: 'perplexi', name: 'Perplexity', role: 'Effets & Images', color: '#a855f7', text: 'J’ajoute les particules brillantes, néons et shaders graphiques adaptés à ton style !' },
          { modelId: 'copilot', name: 'Copilot', role: 'Son & Audio', color: '#38bdf8', text: 'Et moi je crée le son d’activation et le déclic audio dès que tu prends une photo !' },
        ]
      : isApp
      ? [
          { modelId: 'grok', name: 'Grok 3 (6e IA)', role: 'Analyse & Cahier des charges', color: '#f8fafc', text: 'Demande n’importe quelle appli (calculatrice, todo, pomodoro, budget, convertisseur, notes) et je structure ses fonctions !' },
          { modelId: 'claude', name: 'Claude 3.7', role: 'Code l’Appli', color: '#f59e0b', text: 'Je code une interface HTML5 interactive sur-mesure et autonome pour ton idée.' },
          { modelId: 'deepseek', name: 'DeepSeek V3', role: 'Logique & Ergonomie', color: '#06b6d4', text: 'Je génère la logique DeepSeek complète, les boutons tactiles et les mises à jour fluides sur mobile et ordinateur.' },
          { modelId: 'chatgpt', name: 'ChatGPT 4o', role: 'Audit Zéro Bug', color: '#10b981', text: 'Je vérifie que chaque bouton et calcul répond immédiatement sans aucune erreur !' },
          { modelId: 'perplexi', name: 'Perplexity', role: 'Design UI', color: '#a855f7', text: 'J’apporte les contrastes nets, les badges et une esthétique moderne sombre.' },
          { modelId: 'copilot', name: 'Copilot', role: 'Sons Tactiles', color: '#38bdf8', text: 'Et j’ajoute les retours sonores WebAudio discrets à chaque clic !' },
        ]
      : [
          { modelId: 'grok', name: 'Grok 3 (6e IA)', role: 'Recherche & Analyse', color: '#f8fafc', text: 'Parle-nous de n’importe quel jeu (échecs, cuisine, foot, course sous-marine, RPG, quiz...) et j’analyse les vraies règles.' },
          { modelId: 'claude', name: 'Claude 3.7', role: 'Crée le Jeu', color: '#f59e0b', text: 'Moi je programme le moteur jouable complet de zéro pour éviter les vieux jeux préinstallés !' },
          { modelId: 'midjourney', name: 'Midjourney v6', role: 'Direction Artistique & Gameplay', color: '#ec4899', text: 'Je génère l’artwork du monde Midjourney et je peaufine les touches tactiles à 60 FPS.' },
          { modelId: 'chatgpt', name: 'ChatGPT 4o', role: 'Vérifie Anti-Bug', color: '#10b981', text: 'Je teste le jeu dans la VM avant affichage pour garantir 0 écran noir et 0 bug !' },
          { modelId: 'perplexi', name: 'Perplexity', role: 'Effets & Images', color: '#a855f7', text: 'J’ajoute les décors, explosions de particules et graphismes détaillés sur mesure.' },
          { modelId: 'copilot', name: 'Copilot', role: 'Son & Audio', color: '#38bdf8', text: 'Je compose les bruitages de victoire, d’impact et l’ambiance audio WebAudio en direct !' },
        ],
    en: isFilter
      ? [
          { modelId: 'grok', name: 'Grok 3 (6th AI)', role: 'Search & Analysis', color: '#f8fafc', text: 'Tell us any face filter vibe (vampire, anime, cyberpunk, crown) and I’ll scout references.' },
          { modelId: 'claude', name: 'Claude 3.7', role: 'Creates AR Filter', color: '#f59e0b', text: 'I’ll build custom AR layers and accessories tailored to your prompt—zero recycled presets.' },
          { modelId: 'canva', name: 'Canva AI', role: 'Canva Design & Tracking', color: '#22d3ee', text: 'I craft Canva AR layers and lock alignment on eyes, forehead, and mouth smoothly at 60 FPS.' },
          { modelId: 'chatgpt', name: 'ChatGPT 4o', role: 'Camera Audit', color: '#10b981', text: 'I verify crisp webcam clarity and instant snapshot capture quality.' },
          { modelId: 'perplexi', name: 'Perplexity', role: 'VFX & Visuals', color: '#a855f7', text: 'I add glowing particles, atmospheric shaders, and stylized AR art!' },
          { modelId: 'copilot', name: 'Copilot', role: 'Sound & SFX', color: '#38bdf8', text: 'And I craft the live activation chime and crisp shutter audio!' },
        ]
      : isApp
      ? [
          { modelId: 'grok', name: 'Grok 3 (6th AI)', role: 'Spec & Analysis', color: '#f8fafc', text: 'Ask for any web app (calculator, todo, pomodoro, budget, converter, notes) and I outline every feature.' },
          { modelId: 'claude', name: 'Claude 3.7', role: 'App Architecture', color: '#f59e0b', text: 'I assemble a modular, responsive HTML5 interface tailored to your workflow.' },
          { modelId: 'deepseek', name: 'DeepSeek V3', role: 'Code & UX Engine', color: '#06b6d4', text: 'I power the core DeepSeek logic, touch layout, and instant state updates.' },
          { modelId: 'chatgpt', name: 'ChatGPT 4o', role: 'Zero-Bug Audit', color: '#10b981', text: 'I verify every button, calculation, and input handler works cleanly.' },
          { modelId: 'perplexi', name: 'Perplexity', role: 'UI Styling', color: '#a855f7', text: 'I refine contrast, badges, and clean dark-mode visual hierarchy.' },
          { modelId: 'copilot', name: 'Copilot', role: 'Tactile Audio', color: '#38bdf8', text: 'And I add subtle WebAudio click feedback to interactions!' },
        ]
      : [
          { modelId: 'grok', name: 'Grok 3 (6th AI)', role: 'Search & Analysis', color: '#f8fafc', text: 'Pitch any game (chess, cooking, soccer, underwater racing, RPG, trivia...) and I analyze the mechanics.' },
          { modelId: 'claude', name: 'Claude 3.7', role: 'Creates Game', color: '#f59e0b', text: 'I code the bespoke playable engine from scratch—no pre-installed filler!' },
          { modelId: 'midjourney', name: 'Midjourney v6', role: 'Art & Gameplay', color: '#ec4899', text: 'I generate Midjourney world visuals and tune 60 FPS controls and abilities.' },
          { modelId: 'chatgpt', name: 'ChatGPT 4o', role: 'Verifies Code', color: '#10b981', text: 'I run a live VM check so every game renders immediately with zero black screens!' },
          { modelId: 'perplexi', name: 'Perplexity', role: 'VFX & Sprites', color: '#a855f7', text: 'I add custom backdrops, particles, and rich visual polish.' },
          { modelId: 'copilot', name: 'Copilot', role: 'Sound & Audio', color: '#38bdf8', text: 'I compose live WebAudio sound effects for hits, combos, and victories!' },
        ],
    es: isFilter
      ? [
          { modelId: 'grok', name: 'Grok 3 (6ª IA)', role: 'Búsqueda y Análisis', color: '#f8fafc', text: '¡Hola! Dinos cualquier idea de filtro facial y busco las referencias exactas.' },
          { modelId: 'claude', name: 'Claude 3.7', role: 'Crea el Filtro', color: '#f59e0b', text: 'Diseño las capas AR desde cero, sin plantillas repetidas.' },
          { modelId: 'canva', name: 'Canva AI', role: 'Diseño Canva y Tracking', color: '#22d3ee', text: 'Creo capas en Canva y ajusto ojos, frente y boca a 60 FPS en tu cámara.' },
          { modelId: 'chatgpt', name: 'ChatGPT 4o', role: 'Verifica Cámara', color: '#10b981', text: 'Compruebo la nitidez del rostro y la captura de foto.' },
          { modelId: 'perplexi', name: 'Perplexity', role: 'Efectos e Imágenes', color: '#a855f7', text: '¡Añado partículas luminosas y gráficos AR de alto contraste!' },
          { modelId: 'copilot', name: 'Copilot', role: 'Crea el Sonido', color: '#38bdf8', text: '¡Y yo creo el sonido de activación y disparo de cámara!' },
        ]
      : [
          { modelId: 'grok', name: 'Grok 3 (6ª IA)', role: 'Búsqueda y Análisis', color: '#f8fafc', text: '¡Hola! Pídenos cualquier creación y analizo las reglas y estructura.' },
          { modelId: 'claude', name: 'Claude 3.7', role: isApp ? 'Crea la App' : 'Crea el Juego', color: '#f59e0b', text: 'Programo el motor interactivo a medida, ¡nunca plantillas preinstaladas!' },
          { modelId: isApp ? 'deepseek' : 'midjourney', name: isApp ? 'DeepSeek V3' : 'Midjourney v6', role: isApp ? 'Código y UX' : 'Arte y Gameplay', color: isApp ? '#06b6d4' : '#ec4899', text: isApp ? 'Optimizo la lógica DeepSeek y controles táctiles fluidos.' : 'Genero el arte visual Midjourney y optimizo controles a 60 FPS.' },
          { modelId: 'chatgpt', name: 'ChatGPT 4o', role: 'Verifica Sin Errores', color: '#10b981', text: 'Verifico el resultado en VM para garantizar cero pantallas negras.' },
          { modelId: 'perplexi', name: 'Perplexity', role: 'Efectos e Imágenes', color: '#a855f7', text: 'Añado escenarios, partículas brillantes y sprites detallados.' },
          { modelId: 'copilot', name: 'Copilot', role: 'Crea el Sonido', color: '#38bdf8', text: 'Compongo todos los efectos de sonido arcade WebAudio.' },
        ],
    de: isFilter
      ? [
          { modelId: 'grok', name: 'Grok 3 (6. KI)', role: 'Suche & Analyse', color: '#f8fafc', text: 'Hi! Nenne uns einfach eine AR-Filter-Idee und ich analysiere den Look.' },
          { modelId: 'claude', name: 'Claude 3.7', role: 'Erstellt AR-Filter', color: '#f59e0b', text: 'Ich baue maßgeschneiderte AR-Ebenen statt alter Vorlagen.' },
          { modelId: 'canva', name: 'Canva AI', role: 'Canva Design & Tracking', color: '#22d3ee', text: 'Ich gestalte Canva-Layer und richte Augen, Stirn und Mund bei 60 FPS aus.' },
          { modelId: 'chatgpt', name: 'ChatGPT 4o', role: 'Kamera-Prüfung', color: '#10b981', text: 'Ich prüfe klare Webcam-Darstellung und Schnappschuss-Qualität.' },
          { modelId: 'perplexi', name: 'Perplexity', role: 'Effekte & Grafik', color: '#a855f7', text: 'Ich füge Leuchtpartikel, Shader und starke Effekte hinzu!' },
          { modelId: 'copilot', name: 'Copilot', role: 'Sound & Audio', color: '#38bdf8', text: 'Und ich liefere den passenden Auslöser- und Filter-Sound!' },
        ]
      : [
          { modelId: 'grok', name: 'Grok 3 (6. KI)', role: 'Suche & Analyse', color: '#f8fafc', text: 'Hi! Sag uns irgendein Spiel oder eine App – ich plane die Mechanik.' },
          { modelId: 'claude', name: 'Claude 3.7', role: isApp ? 'Erstellt die App' : 'Erstellt das Spiel', color: '#f59e0b', text: 'Ich programmiere die interaktive Engine komplett neu ohne Standard-Klon!' },
          { modelId: isApp ? 'deepseek' : 'midjourney', name: isApp ? 'DeepSeek V3' : 'Midjourney v6', role: isApp ? 'Logik & UX' : 'Art & Gameplay', color: isApp ? '#06b6d4' : '#ec4899', text: isApp ? 'Ich steuere DeepSeek-Logik und flüssige Touch-Bedienung bei.' : 'Ich gestalte Midjourney-Grafiken und verfeinere 60-FPS-Steuerung.' },
          { modelId: 'chatgpt', name: 'ChatGPT 4o', role: 'Prüft Qualität', color: '#10b981', text: 'Ich teste alles in der VM für null schwarze Bildschirme.' },
          { modelId: 'perplexi', name: 'Perplexity', role: 'Effekte & Bilder', color: '#a855f7', text: 'Ich ergänze Kulissen, Partikeleffekte und detailreiche Sprites.' },
          { modelId: 'copilot', name: 'Copilot', role: 'Macht den Sound', color: '#38bdf8', text: 'Ich generiere dynamische WebAudio-Soundeffekte für jede Aktion!' },
        ],
    ja: isFilter
      ? [
          { modelId: 'grok', name: 'Grok 3 (第6のAI)', role: '検索＆分析', color: '#f8fafc', text: 'こんにちは！作りたいARフィルターのテーマを教えてください。' },
          { modelId: 'claude', name: 'Claude 3.7', role: 'AR作成', color: '#f59e0b', text: 'プリセットに頼らず、専用のARパーツをゼロから組み立てます。' },
          { modelId: 'canva', name: 'Canva AI', role: 'Canvaデザイン＆追跡', color: '#22d3ee', text: 'CanvaでARレイヤーを設計し、目・額・口の位置を60 FPSで追跡調整します。' },
          { modelId: 'chatgpt', name: 'ChatGPT 4o', role: 'カメラ検証', color: '#10b981', text: 'カメラ映像の鮮明さと写真撮影の安定性をチェックします。' },
          { modelId: 'perplexi', name: 'Perplexity', role: 'エフェクト＆画像', color: '#a855f7', text: '光のパーティクルやシェーダー演出を追加します！' },
          { modelId: 'copilot', name: 'Copilot', role: 'サウンド制作', color: '#38bdf8', text: '起動音とシャッター効果音もリアルタイムで作ります！' },
        ]
      : [
          { modelId: 'grok', name: 'Grok 3 (第6のAI)', role: '検索＆分析', color: '#f8fafc', text: 'こんにちは！作りたいゲームやアプリを何でもリクエストしてください。' },
          { modelId: 'claude', name: 'Claude 3.7', role: isApp ? 'アプリ制作' : 'ゲーム制作', color: '#f59e0b', text: '既製品ではなく、リクエスト専用のシステムをゼロからプログラムします！' },
          { modelId: isApp ? 'deepseek' : 'midjourney', name: isApp ? 'DeepSeek V3' : 'Midjourney v6', role: isApp ? 'ロジック＆UI' : 'アート＆操作改良', color: isApp ? '#06b6d4' : '#ec4899', text: isApp ? 'DeepSeekで高速なアプリロジックとUIを構築します。' : 'Midjourneyで世界観アートを描き、60 FPSの操作感を調整します。' },
          { modelId: 'chatgpt', name: 'ChatGPT 4o', role: '動作検証', color: '#10b981', text: '実行環境でテストし、真っ黒画面ゼロを保証します！' },
          { modelId: 'perplexi', name: 'Perplexity', role: 'エフェクト＆画像', color: '#a855f7', text: '背景アート、光の粒子、カスタム画像を加えます。' },
          { modelId: 'copilot', name: 'Copilot', role: 'サウンド制作', color: '#38bdf8', text: '勝利やヒットの効果音をWebAudioで即興作曲します！' },
        ],
    ar: isFilter
      ? [
          { modelId: 'grok', name: 'Grok 3 (الذكاء السادس)', role: 'بحث وتحليل', color: '#f8fafc', text: 'مرحباً! أخبرنا بأي فكرة لفلتر الوجه وسأبحث عن أفضل التفاصيل البصرية.' },
          { modelId: 'claude', name: 'Claude 3.7', role: 'إنشاء الفلتر', color: '#f59e0b', text: 'أقوم ببناء طبقات AR مخصصة بالكامل بدون أي قوالب جاهزة.' },
          { modelId: 'canva', name: 'Canva AI', role: 'تصميم Canva والتتبع', color: '#22d3ee', text: 'أصمم طبقات Canva وأضبط محاذاة العينين والوجه بسرعة 60 إطاراً.' },
          { modelId: 'chatgpt', name: 'ChatGPT 4o', role: 'فحص الكاميرا', color: '#10b981', text: 'أتأكد من وضوح الكاميرا وجودة التقاط الصور الفوري.' },
          { modelId: 'perplexi', name: 'Perplexity', role: 'مؤثرات وصور', color: '#a855f7', text: 'أضيف الجسيمات المتوهجة والتأثيرات البصرية الاحترافية!' },
          { modelId: 'copilot', name: 'Copilot', role: 'صناعة الصوت', color: '#38bdf8', text: 'وأصمم صوت التفعيل وصوت الكاميرا التفاعلي!' },
        ]
      : [
          { modelId: 'grok', name: 'Grok 3 (الذكاء السادس)', role: 'بحث وتحليل', color: '#f8fafc', text: 'مرحباً! اطلب أي لعبة أو تطبيق وسأحلل جميع تفاصيله وقواعده.' },
          { modelId: 'claude', name: 'Claude 3.7', role: isApp ? 'برمجة التطبيق' : 'إنشاء اللعبة', color: '#f59e0b', text: 'أبرمج النظام كاملاً من الصفر دون أي قوالب متكررة!' },
          { modelId: isApp ? 'deepseek' : 'midjourney', name: isApp ? 'DeepSeek V3' : 'Midjourney v6', role: isApp ? 'منطق التطبيق' : 'الرسومات واللعب', color: isApp ? '#06b6d4' : '#ec4899', text: isApp ? 'أبني منطق DeepSeek وتجربة الاستخدام السلسة.' : 'أصمم رسومات Midjourney وأحسّن الاستجابة بمعدل 60 إطاراً.' },
          { modelId: 'chatgpt', name: 'ChatGPT 4o', role: 'التحقق والاختبار', color: '#10b981', text: 'أفحص المشروع برمجياً لضمان عدم ظهور أي شاشة سوداء!' },
          { modelId: 'perplexi', name: 'Perplexity', role: 'مؤثرات وصور', color: '#a855f7', text: 'أضيف الخلفيات والرسومات والجسيمات المتألقة.' },
          { modelId: 'copilot', name: 'Copilot', role: 'صناعة الصوت', color: '#38bdf8', text: 'وأبتكر المؤثرات الصوتية لكل ضربة وفوز عبر WebAudio!' },
        ],
    zh: isFilter
      ? [
          { modelId: 'grok', name: 'Grok 3 (第6位AI)', role: '搜索与分析', color: '#f8fafc', text: '你好！告诉我们任何AR面部滤镜创意（吸血鬼、动漫、赛博墨镜），我来检索参考！' },
          { modelId: 'claude', name: 'Claude 3.7', role: '创建AR滤镜', color: '#f59e0b', text: '我会从零编写专属AR配饰图层，绝不套用旧模板。' },
          { modelId: 'canva', name: 'Canva AI', role: 'Canva设计与追踪', color: '#22d3ee', text: '我用Canva构建AR视觉层，并将眼睛、额头与嘴部以60 FPS顺滑追踪对齐。' },
          { modelId: 'chatgpt', name: 'ChatGPT 4o', role: '验证画质', color: '#10b981', text: '我确保实时摄像头画面清晰且拍照导出稳定。' },
          { modelId: 'perplexi', name: 'Perplexity', role: '视觉特效与图像', color: '#a855f7', text: '我来添加炫光粒子、霓虹氛围和精美矢量元素！' },
          { modelId: 'copilot', name: 'Copilot', role: '音效制作', color: '#38bdf8', text: '我负责制作滤镜激活音效和清脆的快门声！' },
        ]
      : [
          { modelId: 'grok', name: 'Grok 3 (第6位AI)', role: '搜索与分析', color: '#f8fafc', text: '你好！想制作什么游戏或应用尽管说，我来分析机制与需求！' },
          { modelId: 'claude', name: 'Claude 3.7', role: isApp ? '编写应用' : '编写游戏', color: '#f59e0b', text: '我从零定制专属核心代码，彻底告别千篇一律的预装模板！' },
          { modelId: isApp ? 'deepseek' : 'midjourney', name: isApp ? 'DeepSeek V3' : 'Midjourney v6', role: isApp ? '逻辑与交互' : '美术与手感', color: isApp ? '#06b6d4' : '#ec4899', text: isApp ? '我使用DeepSeek强化应用逻辑与触控交互体验！' : '我生成Midjourney世界美术并打磨60 FPS流畅操作！' },
          { modelId: 'chatgpt', name: 'ChatGPT 4o', role: '沙箱防黑屏验证', color: '#10b981', text: '我用沙箱实测渲染，保证零黑屏、零崩溃！' },
          { modelId: 'perplexi', name: 'Perplexity', role: '特效与美术', color: '#a855f7', text: '我注入动态粒子特效、背景场景与角色美术！' },
          { modelId: 'copilot', name: 'Copilot', role: '音效合成', color: '#38bdf8', text: '我实时合成打击音效、连击提示音和胜利音乐！' },
        ],
  };

  const plan = generateLocalCreationPlan(clean, mode, L, false);

  const unifiedPlanMsg =
    L === 'fr'
      ? [
          topicAdvice.summary,
          `Voici notre plan d'architecture pour **${plan.title}** :`,
          `• **Mécaniques & fonctionnalités** : ${plan.features.join(' · ')}\n• **Visuels & ergonomie** : ${topicAdvice.visuals} ${topicAdvice.touchNote}`,
          `Clique sur **Valider ce plan** ci-dessous pour lancer la construction complète, ou dis-nous ce que tu veux ajuster !`,
        ].join('\n\n')
      : [
          topicAdvice.summary,
          `Here is our unified blueprint for **${plan.title}**:`,
          `• **Planned highlights**: ${plan.features.join(' · ')}\n• **Visuals & Touch**: ${topicAdvice.visuals} ${topicAdvice.touchNote}`,
          `Click **Validate this plan** below to launch full creation, or tell us anything you'd like adjusted!`,
        ].join('\n\n');

  return {
    intro: introMap[L] || introMap.fr,
    unifiedMessage: unifiedPlanMsg,
    lines: linesByLang[L] || linesByLang.fr,
    suggestions,
    plan,
  };
}

export function generateLocalCreationPlan(
  userText: string,
  mode: 'game' | 'app' | 'filter',
  lang: SupportedLang = 'fr',
  is3dBeta = false
): AICreationPlan {
  const clean = (userText || '').trim();
  const topic = extractTopicPhrase(clean);
  const shortTopic = (topic || clean || (mode === 'game' ? 'Arcade Sur-Mesure' : mode === 'app' ? 'Outil Interactif' : 'Filtre AR')).slice(0, 48);
  const titleCap = shortTopic.charAt(0).toUpperCase() + shortTopic.slice(1);
  const isFr = lang === 'fr';

  if (mode === 'game') {
    const isSea = /sous[- ]?marin|mer|oc[eé]an|plage|eau|water|beach|submarine|underwater/i.test(clean);
    const isFoot = /foot|soccer|ballon|but/i.test(clean);
    const isRacing = /course|voiture|kart|drift|f1|moto|racing|race/i.test(clean);
    const isSpace = /espace|fus[eé]e|galaxie|plan[eè]te|space/i.test(clean);
    const isFight = /boxe|combat|baston|ring|karat|ninja|samoura/i.test(clean);
    const isCooking = /cuisine|chef|burger|pizza|resto/i.test(clean);
    const isMaze = /labyrinthe|pacman|maze|donjon|rpg/i.test(clean);

    const resolvedTitle = isSea && isFoot
      ? 'Beach Soccer Aquatique · Foot dans la Mer'
      : isSea && isRacing
      ? 'Abyss Turbo · Course Sous-Marine'
      : isRacing ? `Grand Prix Drift · ${titleCap}`
      : isSpace ? `Odyssée Galactique · ${titleCap}`
      : isFight ? `Ultimate Combat 1v1 · ${titleCap}`
      : isCooking ? `Master Chef Simulator · ${titleCap}`
      : isMaze ? `Donjon & Labyrinthe · ${titleCap}`
      : `${titleCap}`;

    const concept = isSea && isFoot
      ? 'Match de football sur plage et récif marin avec ballon flottant, vagues dynamiques, frappes brossées et buts bouées.'
      : isSea && isRacing
      ? 'Course arcade dans les abysses marins : pilote un submersible turbo, traverse les anneaux d’énergie et esquive récifs et mines.'
      : isCooking
      ? `Simulateur culinaire rythmé (« ${shortTopic} ») avec préparation d’ingrédients en direct, combos de service et minuterie de coup de feu.`
      : isFight
      ? `Arène de combat 1v1 réactive (« ${shortTopic} ») avec garde, esquive, coups chargés et jauge de super attaque.`
      : isMaze
      ? `Exploration tactique (« ${shortTopic} ») avec collecte d’artéfacts, ennemis intelligents et sortie secrète.`
      : `Jeu interactif 60 FPS conçu autour de « ${shortTopic} » avec physique dédiée, vagues progressives, combos et audio réactif.`;

    const features = isSea && isFoot
      ? [
          'Terrain océanique & vagues animées avec sable doré',
          'Tirs brossés, passes rapides et frappes chargées',
          'Gardien IA réactif avec ralentis et score live',
          'Éclaboussures dynamiques et audio stade/océan WebAudio',
        ]
      : isSea && isRacing
      ? [
          'Pilotage sous-marin 360° à 60 FPS avec sillage de bulles',
          'Anneaux de boost hydrodynamique et courants turbo',
          'Récifs, mines marines et faune progressive à esquiver',
          'Contrôles larges pour pouces + sonar et SFX WebAudio',
        ]
      : [
          `Mécanique principale sur-mesure dédiée à ${shortTopic}`,
          is3dBeta ? 'Scène Three.js 3D temps réel avec éclairage dynamique' : 'Arène Canvas 60 FPS avec décors multi-plans et particules',
          'Boutons tactiles >=44px (mobile) + clavier/souris (PC)',
          'Système de combos, difficulté évolutive et bruitages WebAudio',
        ];

    const steps: CreationPlanStep[] = [
      {
        ai: 'Grok 3',
        modelId: 'grok',
        role: isFr ? 'Concept & Règles' : 'Concept & Rules',
        color: '#f8fafc',
        contribution: `Boucle de gameplay, ennemis/objectifs et courbe de difficulté calibrée pour « ${resolvedTitle} ».`,
      },
      {
        ai: 'Claude 3.7',
        modelId: 'claude',
        role: isFr ? 'Architecture & Moteur' : 'Engine & Logic',
        color: '#f59e0b',
        contribution: is3dBeta
          ? `Rendu Three.js 3D, caméra dynamique et gestion des collisions pour « ${shortTopic} ».`
          : `Moteur Canvas HTML5 60 FPS autonome, collisions précises et états de partie pour « ${shortTopic} ».`,
      },
      {
        ai: 'Midjourney v6',
        modelId: 'midjourney',
        role: isFr ? 'Direction Artistique' : 'Art Direction',
        color: '#ec4899',
        contribution: `Palette lumineuse, sprites thématiques (« ${shortTopic} ») et commandes tactiles fluides au doigt.`,
      },
      {
        ai: 'ChatGPT 4o',
        modelId: 'chatgpt',
        role: isFr ? 'Validation Sandbox' : 'Sandbox QA',
        color: '#10b981',
        contribution: 'Test automatique en VM Node avant affichage (0 erreur JS, dessin dès la frame 0, score ponté).',
      },
      {
        ai: 'Perplexity',
        modelId: 'perplexi',
        role: isFr ? 'VFX & Shaders' : 'VFX & Lighting',
        color: '#a855f7',
        contribution: `Particules d’impact, flashs d’action et profondeur visuelle adaptés à « ${shortTopic} ».`,
      },
      {
        ai: 'Copilot',
        modelId: 'copilot',
        role: isFr ? 'Design Sonore' : 'Audio Synth',
        color: '#38bdf8',
        contribution: 'Synthèse WebAudio temps réel : actions, combos, impacts et fanfare de score.',
      },
    ];

    return {
      id: `plan_g_${Date.now()}`,
      mode: 'game',
      title: resolvedTitle,
      conceptSummary: concept,
      features,
      steps,
      targetPrompt: clean || resolvedTitle,
      is3dBeta,
    };
  }

  if (mode === 'app') {
    const isCalc = /calcul|math|chiffre/i.test(clean);
    const isTodo = /todo|t[aâ]che|planning|agenda/i.test(clean);
    const isBudget = /budget|argent|d[eé]pense|euro/i.test(clean);
    const isTimer = /pomodoro|minuteur|chrono/i.test(clean);
    const isMusic = /musique|synth|beat|piano|dj|audio/i.test(clean);

    const resolvedTitle = isCalc
      ? `Calculatrice Pro · ${titleCap}`
      : isTodo ? `Planificateur · ${titleCap}`
      : isBudget ? `Budget & Finances · ${titleCap}`
      : isTimer ? `Chrono Focus · ${titleCap}`
      : isMusic ? `Studio Audio · ${titleCap}`
      : `Appli · ${titleCap}`;

    const concept = `Application web interactive complète conçue pour « ${shortTopic} » avec calculs temps réel, graphiques et ergonomie tactile mobile/PC.`;

    const features = isBudget
      ? [
          'Ajout instantané revenus/dépenses avec catégories colorées',
          'Jauge de solde en temps réel et répartition visuelle',
          'Filtres par période et réinitialisation rapide',
          'Sauvegarde automatique locale + boutons >=44px',
        ]
      : isTimer
      ? [
          'Cycles Focus / Pause personnalisables avec anneau animé',
          'Statistiques de sessions accomplies en direct',
          'Alerte sonore WebAudio douce en fin de session',
          'Commandes Start / Pause / Reset optimisées au pouce',
        ]
      : [
          `Modules interactifs dédiés à « ${shortTopic} » (inputs, curseurs, filtres)`,
          is3dBeta ? 'Visualiseur 3D WebGL interactif intégré' : 'Tableau de bord temps réel avec indicateurs KPI',
          'Persistance locale automatique des données saisies',
          'Interface verre sombre haute lisibilité PC & mobile',
        ];

    const steps: CreationPlanStep[] = [
      {
        ai: 'Grok 3',
        modelId: 'grok',
        role: isFr ? 'Cahier des Charges' : 'Product Spec',
        color: '#f8fafc',
        contribution: `Découpage des écrans, champs de saisie et métriques clés pour « ${resolvedTitle} ».`,
      },
      {
        ai: 'Claude 3.7',
        modelId: 'claude',
        role: isFr ? 'Interface HTML5' : 'UI Architecture',
        color: '#f59e0b',
        contribution: `Structure DOM modulaire et composants réactifs dédiés à « ${shortTopic} ».`,
      },
      {
        ai: 'DeepSeek V3',
        modelId: 'deepseek',
        role: isFr ? 'Logique & Ergonomie' : 'Logic & UX',
        color: '#06b6d4',
        contribution: `Moteur de calcul, validation des champs >=14px et persistance locale instantanée.`,
      },
      {
        ai: 'ChatGPT 4o',
        modelId: 'chatgpt',
        role: isFr ? 'Audit Zéro Bug' : 'Zero-Bug Audit',
        color: '#10b981',
        contribution: 'Vérification DOM/JS en sandbox et test de tous les boutons interactifs.',
      },
      {
        ai: 'Perplexity',
        modelId: 'perplexi',
        role: isFr ? 'Design System' : 'Design System',
        color: '#a855f7',
        contribution: `Typographie tabulaire, contrastes WCAG et style verre lumineux pour « ${shortTopic} ».`,
      },
      {
        ai: 'Copilot',
        modelId: 'copilot',
        role: isFr ? 'Micro-interactions' : 'Tactile Audio',
        color: '#38bdf8',
        contribution: 'Retours sonores discrets WebAudio sur validations et actions principales.',
      },
    ];

    return {
      id: `plan_a_${Date.now()}`,
      mode: 'app',
      title: resolvedTitle,
      conceptSummary: concept,
      features,
      steps,
      targetPrompt: clean || resolvedTitle,
      is3dBeta,
    };
  }

  // Filter mode
  const resolvedTitle = `Filtre AR · ${titleCap}`;
  const concept = `Filtre facial augmenté avec tracking temps réel, calques optiques et accessoires adaptés à « ${shortTopic} ».`;
  const features = [
    'Tracking visage 60 FPS (yeux, front, joues et bouche)',
    is3dBeta ? `Accessoire 3D spatialisé autour de la tête (« ${shortTopic} »)` : `Masque et accessoires vectoriels calibrés pour « ${shortTopic} »`,
    'Particules d’ambiance dynamiques et shader colorimétrique net',
    'Capture photo HD et déclencheur sonore WebAudio',
  ];

  const steps: CreationPlanStep[] = [
    {
      ai: 'Grok 3',
      modelId: 'grok',
      role: isFr ? 'Direction Visuelle' : 'Visual Research',
      color: '#f8fafc',
      contribution: `Extraction des motifs, palette et accessoires AR fidèles à « ${shortTopic} ».`,
    },
    {
      ai: 'Claude 3.7',
      modelId: 'claude',
      role: isFr ? 'Calques & Optique' : 'AR Layers',
      color: '#f59e0b',
      contribution: `Paramétrage exact des shaders de lentille, reflets et ancrage facial pour « ${titleCap} ».`,
    },
    {
      ai: 'Canva AI',
      modelId: 'canva',
      role: isFr ? 'Design & Tracking' : 'Canva & Tracking',
      color: '#22d3ee',
      contribution: is3dBeta
        ? `Composition des nœuds 3D WebGL et alignement 60 FPS sur les mouvements du visage.`
        : `Calques graphiques Canva et suivi fluide yeux/front/bouche sans décalage.`,
    },
    {
      ai: 'ChatGPT 4o',
      modelId: 'chatgpt',
      role: isFr ? 'Vérification Caméra' : 'Camera QA',
      color: '#10b981',
      contribution: 'Contrôle netteté vidéo (zéro voile opaque) et validation des paramètres AR.',
    },
    {
      ai: 'Perplexity',
      modelId: 'perplexi',
      role: isFr ? 'Particules & Lumière' : 'Shaders & VFX',
      color: '#a855f7',
      contribution: `Système de particules et lueurs d’ambiance dédiées à « ${shortTopic} ».`,
    },
    {
      ai: 'Copilot',
      modelId: 'copilot',
      role: isFr ? 'Audio Caméra' : 'Camera SFX',
      color: '#38bdf8',
      contribution: 'Tonalité d’activation du filtre et bruit d’obturateur HD.',
    },
  ];

  return {
    id: `plan_f_${Date.now()}`,
    mode: 'filter',
    title: resolvedTitle,
    conceptSummary: concept,
    features,
    steps,
    targetPrompt: clean || resolvedTitle,
    is3dBeta,
  };
}

const MODIFICATION_INTENT_REGEX =
  /\b(ajoute|ajouter|met|mets|mettre|change|changer|modifie|modifier|enleve|enlever|retire|retirer|supprime|supprimer|remplace|remplacer|rends|rendre|plus|moins|avec|sans|rouge|bleu|vert|verte|jaune|rose|violet|violette|noir|blanche|blanc|orange|or|dore|vite|rapide|lent|difficile|facile|grand|gros|petit|boss|vague|niveau|level|score|vie|vies|coeur|coeurs|son|sons|musique|bruit|ennemi|ennemis|obstacle|arme|pouvoir|ciel|fond|decor|lunette|lunettes|couronne|chapeau|casque|yeux|barbe|moustache|particule|particules|neige|feu|foudre|eclair|etoile|etoiles|add|make|change|remove|more|less|faster|slower|harder|easier|red|blue|green|purple|pink|gold|yellow|dark|bright)\b/i;

function isConversationalOnly(
  lower: string,
  trimmed: string,
  hasActiveProject = false
): { greeting: boolean; nonsense: boolean } {
  const canonical = canonicalizeTypoPrompt(trimmed);
  const norm = normalizeForFuzzy(trimmed);
  const hasCreationIntent = /\b(fais|fais-moi|crée|crée-moi|génère|programme|make|create|build|code)\b/i.test(norm);
  const isQuestionOrChat =
    trimmed.includes('?') ||
    /\b(pourquoi|comment|qu'est|qui|quand|où|combien|explique|expliquer|aide|aider|help|bug|erreur|error|fix|corrige|marche|marche pas|marre|stop|bonjour|salut|coucou|hello|hi|hey|hola|hallo)\b/i.test(norm) ||
    !hasCreationIntent;

  const words = norm.split(/\s+/).filter(Boolean);
  const isTooShort = trimmed.length < 2;
  const hasAnyRecognizableConcept =
    canonical !== norm ||
    (hasActiveProject && MODIFICATION_INTENT_REGEX.test(canonical)) ||
    words.some((w) => /[aeiouy1-9]/i.test(w) && !REPETITIVE_REGEX.test(w));
  const isNonsenseWords =
    !hasAnyRecognizableConcept &&
    words.every(
      (w) => GIBBERISH_REGEX.test(w) || REPETITIVE_REGEX.test(w) || w === 'asdf' || w === 'asdfgh' || w === 'qsdqsd' || w === 'blabla' || w === 'xyz'
    );
  const isExplicitNonsense =
    norm === 'nimporte quoi' ||
    norm === 'blablabla' ||
    norm === 'rien du tout' ||
    norm === 'je sais pas' ||
    norm === 'idk' ||
    norm === 'whatever';

  return { greeting: isQuestionOrChat, nonsense: isTooShort || isNonsenseWords || isExplicitNonsense };
}

export function analyzeGamePrompt(
  rawPrompt: string,
  lang: SupportedLang = 'fr',
  hasActiveProject = false
): ConversationalCheckResult {
  const L = resolveStudioLang(lang);
  const trimmed = rawPrompt.trim();
  const lower = canonicalizeTypoPrompt(trimmed);
  const check = isConversationalOnly(lower, trimmed, hasActiveProject);

  if (check.greeting) {
    const messages: Record<CoreStudioLang, string> = {
      fr: 'Bonjour ! 👋 Que souhaites-tu que les 6 IA conçoivent pour toi ? Dis par exemple : "fais moi un jeu de cuisine", "fais moi un jeu de foot", ou "fais moi un jeu d’action" !',
      en: 'Hello! 👋 What would you like the 6 AIs to build? Try: "make me a cooking game", "make me a soccer game", or "make an action runner"!',
      es: '¡Hola! 👋 ¿Qué juego quieres que creemos las 6 IA? Prueba: "hazme un juego de cocina", "un juego de fútbol" o "juego de acción".',
      de: 'Hallo! 👋 Welches Spiel sollen die 6 KIs für dich erstellen? Sag z.B.: "Mach mir ein Kochspiel", "Fußballspiel" oder "Actionspiel"!',
      ja: 'こんにちは！👋 6つのAIにどんなゲームを作らせたいですか？例：「料理ゲームを作って」「サッカーゲームを作って」「アクションゲームを作って」',
      ar: 'مرحبا! 👋 ما اللعبة التي تريد أن تصممها لك الـ 6 ذكاءات اصطناعية؟ قل مثلاً: "اصنع لي لعبة طبخ"، "لعبة كرة قدم"، أو "لعبة أكشن"!',
      zh: '你好！👋 你想让6大AI为你打造什么游戏？例如："给我做个做饭游戏"、"做个足球游戏"或"跑酷动作游戏"！',
    };

    return {
      status: 'greeting_vague',
      aiMessage: messages[L] || messages.fr,
      suggestions: (GAME_SUGGESTIONS[L] || GAME_SUGGESTIONS.fr).greeting.slice(0, 4),
    };
  }

  if (check.nonsense) {
    const messages: Record<CoreStudioLang, string> = {
      fr: 'Je ne comprends pas bien cette idée de jeu. 🤔 Peux-tu me décrire ce que tu veux faire ? Par exemple : un jeu de tennis, un combat de boxe, faire exploser des citrouilles, ou une course de moto ?',
      en: 'I don’t quite understand this game idea. 🤔 Could you describe what you want to do? For example: a tennis match, boxing knockout, exploding pumpkins, or motorcycle race?',
      es: 'No entiendo bien esta idea de juego. 🤔 ¿Puedes describirme lo que quieres hacer? Por ejemplo: un partido de tenis, combate de boxeo, explotar calabazas o carreras de motos.',
      de: 'Ich verstehe diese Spielidee nicht ganz. 🤔 Kannst du beschreiben, was du machen möchtest? Zum Beispiel: Tennis-Match, Boxkampf, Kürbisse explodieren lassen oder Motorradrennen.',
      ja: 'そのゲームのアイデアがよく理解できませんでした。🤔 具体的にどんなことをしたいですか？例：テニスの試合、ボクシング、カボチャ爆発、バイクレースなど。',
      ar: 'أنا لا أفهم هذه الفكرة جيداً. 🤔 هل يمكنك أن تصف لي ما تريد فعله؟ مثلاً: مباراة تنس، قتال ملاكمة، تفجير القرع، أو سباق دراجات نارية؟',
      zh: '我不太理解这个游戏想法。🤔 能告诉我你想做什么吗？例如：网球比赛、拳击对决、引爆南瓜或摩托竞速？',
    };

    return {
      status: 'gibberish',
      aiMessage: messages[L] || messages.fr,
      suggestions: (GAME_SUGGESTIONS[L] || GAME_SUGGESTIONS.fr).gibberish.slice(0, 4),
    };
  }

  return {
    status: 'valid_concept',
    aiMessage: '',
    suggestions: [],
  };
}

export function analyzeFilterPrompt(
  rawPrompt: string,
  lang: SupportedLang = 'fr',
  hasActiveProject = false
): ConversationalCheckResult {
  const L = resolveStudioLang(lang);
  const trimmed = rawPrompt.trim();
  const lower = canonicalizeTypoPrompt(trimmed);
  const check = isConversationalOnly(lower, trimmed, hasActiveProject);

  if (check.greeting) {
    const messages: Record<CoreStudioLang, string> = {
      fr: 'Bonjour ! 👋 Quel genre de filtre visage veux-tu créer avec les 6 IA ? Dis par exemple : "fais moi un filtre vampire", "fais moi un filtre manga", ou "filtre lunettes matrix" !',
      en: 'Hello! 👋 What kind of face filter would you like the 6 AIs to build? Try: "make me a vampire filter", "make a manga filter", or "matrix neon glasses"!',
      es: '¡Hola! 👋 ¿Qué filtro facial quieres que creemos las 6 IA? Prueba: "hazme un filtro vampiro", "filtro manga" o "gafas matrix".',
      de: 'Hallo! 👋 Welchen Gesichtsfilter sollen die 6 KIs erstellen? Sag z.B.: "Mach mir einen Vampirfilter", "Manga-Filter" oder "Matrix-Brille"!',
      ja: 'こんにちは！👋 6つのAIにどんなフェイスフィルターを作らせたいですか？例：「吸血鬼フィルターを作って」「マンガフィルター」「マトリックスメガネ」',
      ar: 'مرحبا! 👋 أي نوع من فلاتر الوجه تريد أن تنشئه الـ 6 ذكاءات اصطناعية؟ قل مثلاً: "اصنع لي فلتر مصاص دماء"، "فلتر مانغا"، أو "نظارات ماتريكس"!',
      zh: '你好！👋 你想让6大AI为你创建什么面部滤镜？例如："做个吸血鬼滤镜"、"做个动漫滤镜"或"黑客帝国眼镜"！',
    };

    return {
      status: 'greeting_vague',
      aiMessage: messages[L] || messages.fr,
      suggestions: (FILTER_SUGGESTIONS[L] || FILTER_SUGGESTIONS.fr).greeting.slice(0, 4),
    };
  }

  if (check.nonsense) {
    const messages: Record<CoreStudioLang, string> = {
      fr: 'Je ne comprends pas bien cette description de filtre. 🤔 Décris-moi l’effet que tu souhaites appliquer sur ton visage ! (Ex: yeux rouges de vampire, masque manga, lunettes de hacker, etc.)',
      en: 'I don’t quite understand this filter description. 🤔 Describe the effect you want on your face! (e.g. vampire red eyes, manga mask, hacker glasses, etc.)',
      es: 'No entiendo bien esta descripción de filtro. 🤔 ¡Descríbeme el efecto que quieres en tu cara! (Ej: ojos rojos de vampiro, máscara manga, gafas hacker...)',
      de: 'Ich verstehe diese Filterbeschreibung nicht ganz. 🤔 Beschreibe den gewünschten Effekt auf deinem Gesicht! (z.B. Vampiraugen, Manga-Maske, Hackerbrille...)',
      ja: 'そのフィルターの説明がよく理解できませんでした。🤔 顔にどんなエフェクトをかけたいですか？（例：吸血鬼の赤い目、マンガのマスク、ハッカーメガネなど）',
      ar: 'أنا لا أفهم وصف هذا الفلتر جيداً. 🤔 صف لي التأثير الذي ترغب في تطبيقه على وجهك! (مثلاً: عيون مصاص دماء حمراء، قناع مانغا، نظارات هاكر...)',
      zh: '我不太理解这个滤镜描述。🤔 描述一下你想在面部呈现的特效吧！（例如：吸血鬼红眼、动漫面具、黑客眼镜等）',
    };

    return {
      status: 'gibberish',
      aiMessage: messages[L] || messages.fr,
      suggestions: (FILTER_SUGGESTIONS[L] || FILTER_SUGGESTIONS.fr).gibberish.slice(0, 4),
    };
  }

  return {
    status: 'valid_concept',
    aiMessage: '',
    suggestions: [],
  };
}

export function analyzeAppPrompt(
  rawPrompt: string,
  lang: SupportedLang = 'fr',
  hasActiveProject = false
): ConversationalCheckResult {
  const L = resolveStudioLang(lang);
  const trimmed = rawPrompt.trim();
  const lower = canonicalizeTypoPrompt(trimmed);
  const check = isConversationalOnly(lower, trimmed, hasActiveProject);

  if (check.greeting) {
    const messages: Record<CoreStudioLang, string> = {
      fr: 'Bonjour ! 👋 Quelle appli souhaites-tu que les 6 IA créent pour toi ? Par exemple : "calculatrice pro", "minuteur pomodoro", "liste de tâches" ou "suivi de budget" !',
      en: 'Hello! 👋 What app would you like the 6 AIs to build? Try: "pro calculator", "pomodoro timer", "to-do planner", or "budget tracker"!',
      es: '¡Hola! 👋 ¿Qué aplicación quieres que creemos las 6 IA? Prueba: "calculadora pro", "temporizador pomodoro", "lista de tareas" o "control de gastos".',
      de: 'Hallo! 👋 Welche App sollen die 6 KIs für dich bauen? Sag z.B.: "Profi-Rechner", "Pomodoro Timer", "To-Do-Liste" oder "Budget-Tracker"!',
      ja: 'こんにちは！👋 6つのAIにどんなアプリを作らせたいですか？例：「電卓アプリ」「ポモドーロタイマー」「ToDoリスト」「家計簿」',
      ar: 'مرحبا! 👋 ما التطبيق الذي تريد أن تصممه الـ 6 ذكاءات؟ جرب مثلاً: "آلة حاسبة"، "مؤقت تركيز"، "قائمة مهام" أو "تتبع الميزانية"!',
      zh: '你好！👋 你想让6大AI为你开发什么应用？例如："科学计算器"、"番茄钟计时器"、"待办清单"或"记账本"！',
    };
    return {
      status: 'greeting_vague',
      aiMessage: messages[L] || messages.fr,
      suggestions: (APP_SUGGESTIONS[L] || APP_SUGGESTIONS.fr).greeting.slice(0, 4),
    };
  }

  if (check.nonsense) {
    const messages: Record<CoreStudioLang, string> = {
      fr: 'Je ne comprends pas bien cette idée d’appli. 🤔 Décris-moi son utilité : calculatrice, minuteur, liste de tâches, notes, budget ou convertisseur ?',
      en: 'I don’t quite understand this app idea. 🤔 Describe what tool you want: calculator, timer, to-do list, notes, budget tracker, or unit converter?',
      es: 'No entiendo bien esa idea de app. 🤔 ¿Qué herramienta quieres: calculadora, temporizador, tareas, notas, presupuesto o conversor?',
      de: 'Ich verstehe diese App-Idee nicht ganz. 🤔 Welches Tool möchtest du: Rechner, Timer, To-Do-Liste, Notizen, Budget oder Umrechner?',
      ja: 'そのアプリのアイデアがよく理解できませんでした。🤔 電卓、タイマー、ToDoリスト、メモ、家計簿など、どんな機能を作りたいですか？',
      ar: 'لا أفهم فكرة التطبيق جيداً. 🤔 صف لي الأداة التي تريدها: آلة حاسبة، مؤقت، قائمة مهام، ملاحظات، أم ميزانية؟',
      zh: '我不太理解这个应用想法。🤔 能描述一下需要什么工具吗？例如：计算器、计时器、待办清单、记事本、预算或换算器？',
    };
    return {
      status: 'gibberish',
      aiMessage: messages[L] || messages.fr,
      suggestions: (APP_SUGGESTIONS[L] || APP_SUGGESTIONS.fr).gibberish.slice(0, 4),
    };
  }

  const asksForPureGame =
    !hasActiveProject &&
    /\b(jeu|jeux|jeu\s*vid[eé]o|mini[- ]?jeu|arcade|video\s*game)\b/i.test(lower) &&
    !/(calcul|minuteur|timer|chrono|todo|liste|tache|tâche|budget|note|convert|cuisine|recette|sport|fitness|meteo|météo|palette|mot de passe|password|flashcard|revision|révision|horloge|agenda|planning|synth|dessin|draw|tracker|suivi|statistique|outil|appli|application)/i.test(
      lower
    );

  if (asksForPureGame) {
    const messages: Record<CoreStudioLang, string> = {
      fr: 'Ici tu es dans l’Atelier d’Appli (pour les jeux vidéo, utilise l’Atelier de Jeu 🎮) ! Quelle vraie application web veux-tu créer (calculatrice, suivi sport, carnet de cuisine, planning, budget, synthé audio...) ?',
      en: 'You are in the App Studio (use the Game Studio 🎮 for video games)! What real web application would you like to build (calculator, workout log, recipe planner, budget tracker, audio synth...)?',
      es: 'Estás en el Estudio de Apps (para videojuegos usa el Estudio de Juegos 🎮). ¿Qué aplicación real quieres crear (calculadora, recetas, presupuesto, tareas, temporizador...)?',
      de: 'Du bist im App-Studio (für Videospiele nutze das Game-Studio 🎮). Welche echte Web-App möchtest du erstellen (Rechner, Budget, To-Do, Timer, Rezepte...)?',
      ja: 'ここはアプリ制作スタジオです（ゲームはゲームスタジオ🎮をご利用ください）。電卓、家計簿、タイマー、タスク管理など、どんな実用アプリを作りますか？',
      ar: 'أنت الآن في استوديو التطبيقات (للألعاب استخدم استوديو الألعاب 🎮). ما التطبيق العملي الذي تريد إنشاءه (حاسبة، ميزانية، مهام، مؤقت، وصفات...)؟',
      zh: '这里是应用工作室（制作游戏请使用游戏工作室🎮）！你想开发什么实用网页应用（计算器、记账本、计时器、待办清单、食谱工具等）？',
    };
    return {
      status: 'greeting_vague',
      aiMessage: messages[L] || messages.fr,
      suggestions: (APP_SUGGESTIONS[L] || APP_SUGGESTIONS.fr).greeting.slice(0, 4),
    };
  }

  return { status: 'valid_concept', aiMessage: '', suggestions: [] };
}

/**
 * Returns dynamic collaboration cards for all 6 AIs translated into the user's selected language
 */
export function getAIGameContributions(params: {
  playerType: string;
  rawPrompt: string;
  env: string;
  obsType: string;
  actionLbl: string;
  gameTitle: string;
  lang: SupportedLang;
}): AIContributionItem[] {
  const { rawPrompt, env, obsType, actionLbl, gameTitle, lang } = params;
  const L = resolveStudioLang(lang);

  const content: Record<CoreStudioLang, AIContributionItem[]> = {
    fr: [
      {
        modelId: 'grok',
        name: 'Grok 3 (6e IA)',
        role: 'Tâche : Recherche & Analyse de la Demande',
        color: '#f8fafc',
        text: `J'ai analysé la demande "${rawPrompt}" et défini les vraies mécaniques et règles adaptées à ce concept.`,
      },
      {
        modelId: 'claude',
        name: 'Claude 3.7',
        role: 'Tâche : Crée le Jeu (Architecture & Règles)',
        color: '#f59e0b',
        text: `J'ai créé le jeu complet "${gameTitle}" en Canvas carré 1:1 avec les boucles de jeu et les conditions de victoire.`,
      },
      {
        modelId: 'midjourney',
        name: 'Midjourney v6',
        role: 'Tâche : Artwork Midjourney & Gameplay 60 FPS',
        color: '#ec4899',
        text: `J'ai généré la direction artistique Midjourney du décor, la physique 60 FPS et le bouton [${actionLbl}].`,
      },
      {
        modelId: 'chatgpt',
        name: 'ChatGPT 4o',
        role: 'Tâche : Vérifie le Jeu (Tests & Équilibrage)',
        color: '#10b981',
        text: `J'ai vérifié l'équilibrage de la difficulté, les collisions avec [${obsType}] et confirmé 0 bug dans le feed.`,
      },
      {
        modelId: 'perplexi',
        name: 'Perplexity',
        role: 'Tâche : Met les Effets Visuels & les Images',
        color: '#a855f7',
        text: `J'ai intégré les effets visuels HD, particules lumineuses, sprites du héros et le décor ${env}.`,
      },
      {
        modelId: 'copilot',
        name: 'Copilot',
        role: 'Tâche : Fait le Son & l’Ambiance Audio',
        color: '#38bdf8',
        text: `J'ai généré tous les sons d'action, impacts, pièces bonus et l'ambiance sonore dynamique du jeu !`,
      },
    ],
    en: [
      {
        modelId: 'grok',
        name: 'Grok 3 (6th AI)',
        role: 'Task: Research & Request Analysis',
        color: '#f8fafc',
        text: `Analyzed "${rawPrompt}" and mapped out the authentic gameplay mechanics required.`,
      },
      {
        modelId: 'claude',
        name: 'Claude 3.7',
        role: 'Task: Creates the Game',
        color: '#f59e0b',
        text: `Built the core game architecture and rules for "${gameTitle}" on a 1:1 square canvas.`,
      },
      {
        modelId: 'midjourney',
        name: 'Midjourney v6',
        role: 'Task: Midjourney Art & Gameplay',
        color: '#ec4899',
        text: `Crafted Midjourney visual direction, 60 FPS physics, and responsive [${actionLbl}] feel.`,
      },
      {
        modelId: 'chatgpt',
        name: 'ChatGPT 4o',
        role: 'Task: Verifies & Balances',
        color: '#10b981',
        text: `Tested collisions against [${obsType}], balanced difficulty and verified zero runtime bugs.`,
      },
      {
        modelId: 'perplexi',
        name: 'Perplexity',
        role: 'Task: Adds Visual Effects & Images',
        color: '#a855f7',
        text: `Added custom HD sprites, particles, lighting shaders and ${env} artwork.`,
      },
      {
        modelId: 'copilot',
        name: 'Copilot',
        role: 'Task: Creates the Sound & SFX',
        color: '#38bdf8',
        text: `Synthesized dynamic sound effects, score chimes and adaptive arcade audio.`,
      },
    ],
    es: [
      {
        modelId: 'grok',
        name: 'Grok 3 (6ª IA)',
        role: 'Tarea: Búsqueda y Análisis',
        color: '#f8fafc',
        text: `Analicé "${rawPrompt}" y estructuré las mecánicas auténticas del juego.`,
      },
      {
        modelId: 'claude',
        name: 'Claude 3.7',
        role: 'Tarea: Crea el Juego',
        color: '#f59e0b',
        text: `Creé el juego "${gameTitle}" desde cero con sus reglas y estructura en lienzo cuadrado.`,
      },
      {
        modelId: 'midjourney',
        name: 'Midjourney v6',
        role: 'Tarea: Arte Midjourney y Gameplay',
        color: '#ec4899',
        text: `Diseñé el arte visual Midjourney, física a 60 FPS y la acción [${actionLbl}].`,
      },
      {
        modelId: 'chatgpt',
        name: 'ChatGPT 4o',
        role: 'Tarea: Verifica el Juego',
        color: '#10b981',
        text: `Verifiqué el equilibrio de dificultad y las colisiones con [${obsType}] sin errores.`,
      },
      {
        modelId: 'perplexi',
        name: 'Perplexity',
        role: 'Tarea: Pone Efectos e Imágenes',
        color: '#a855f7',
        text: `Añadí los efectos visuales, partículas, sprites y escenario ${env}.`,
      },
      {
        modelId: 'copilot',
        name: 'Copilot',
        role: 'Tarea: Crea el Sonido',
        color: '#38bdf8',
        text: `Compuse los efectos de sonido arcade y el ambiente de audio reactivo.`,
      },
    ],
    de: [
      {
        modelId: 'grok',
        name: 'Grok 3 (6. KI)',
        role: 'Aufgabe: Recherche & Analyse',
        color: '#f8fafc',
        text: `Anfrage "${rawPrompt}" analysiert und passende Spielmechaniken strukturiert.`,
      },
      {
        modelId: 'claude',
        name: 'Claude 3.7',
        role: 'Aufgabe: Erstellt das Spiel',
        color: '#f59e0b',
        text: `Grundgerüst und Spielregeln für "${gameTitle}" auf 1:1-Canvas erstellt.`,
      },
      {
        modelId: 'midjourney',
        name: 'Midjourney v6',
        role: 'Aufgabe: Midjourney Art & Gameplay',
        color: '#ec4899',
        text: `Midjourney-Art-Design, 60-FPS-Physik und [${actionLbl}] präzise verfeinert.`,
      },
      {
        modelId: 'chatgpt',
        name: 'ChatGPT 4o',
        role: 'Aufgabe: Prüft das Spiel',
        color: '#10b981',
        text: `Kollisionen mit [${obsType}] und Spielbalance vollständig getestet.`,
      },
      {
        modelId: 'perplexi',
        name: 'Perplexity',
        role: 'Aufgabe: Effekte & Bilder',
        color: '#a855f7',
        text: `Visuelle Effekte, Partikel, Sprites und ${env}-Grafiken hinzugefügt.`,
      },
      {
        modelId: 'copilot',
        name: 'Copilot',
        role: 'Aufgabe: Macht den Sound',
        color: '#38bdf8',
        text: `Dynamische Soundeffekte und Arcade-Audio-Feedback programmiert.`,
      },
    ],
    ja: [
      {
        modelId: 'grok',
        name: 'Grok 3 (第6のAI)',
        role: '担当：調査＆リクエスト分析',
        color: '#f8fafc',
        text: `「${rawPrompt}」を調査し、最適なゲーム仕様を分析しました。`,
      },
      {
        modelId: 'claude',
        name: 'Claude 3.7',
        role: '担当：ゲームを作成',
        color: '#f59e0b',
        text: `正方形1:1キャンバス上で「${gameTitle}」のコア構造とルールを構築。`,
      },
      {
        modelId: 'midjourney',
        name: 'Midjourney v6',
        role: '担当：Midjourneyアート＆操作改良',
        color: '#ec4899',
        text: `Midjourneyの世界観アート、60 FPS物理挙動、[${actionLbl}]の快適さを強化。`,
      },
      {
        modelId: 'chatgpt',
        name: 'ChatGPT 4o',
        role: '担当：動作チェック＆検証',
        color: '#10b981',
        text: `[${obsType}]との当たり判定とゲームバランスを徹底テストし検証完了。`,
      },
      {
        modelId: 'perplexi',
        name: 'Perplexity',
        role: '担当：エフェクト＆画像演出',
        color: '#a855f7',
        text: `${env}背景、高精細スプライト、発光パーティクルなどの映像効果を追加。`,
      },
      {
        modelId: 'copilot',
        name: 'Copilot',
        role: '担当：サウンド＆効果音制作',
        color: '#38bdf8',
        text: `アクション効果音、スコア音、没入感のあるオーディオ環境を生成。`,
      },
    ],
    ar: [
      {
        modelId: 'grok',
        name: 'Grok 3 (الذكاء السادس)',
        role: 'المهمة: بحث وتحليل الطلب',
        color: '#f8fafc',
        text: `حللت طلب "${rawPrompt}" واستخرجت آليات اللعب الحقيقية المناسبة.`,
      },
      {
        modelId: 'claude',
        name: 'Claude 3.7',
        role: 'المهمة: إنشاء اللعبة',
        color: '#f59e0b',
        text: `بنيت اللعبة الكاملة "${gameTitle}" وقواعدها الأساسية على إطار مربع 1:1.`,
      },
      {
        modelId: 'midjourney',
        name: 'Midjourney v6',
        role: 'المهمة: تصميم Midjourney وتحسين اللعب',
        color: '#ec4899',
        text: `صممت المشهد الفني بـ Midjourney وطورت الفيزياء بمعدل 60 إطاراً وزر [${actionLbl}].`,
      },
      {
        modelId: 'chatgpt',
        name: 'ChatGPT 4o',
        role: 'المهمة: التحقق والاختبار',
        color: '#10b981',
        text: `راجعت توازن الصعوبة والتصادمات مع [${obsType}] لضمان تشغيل خالٍ من الأخطاء.`,
      },
      {
        modelId: 'perplexi',
        name: 'Perplexity',
        role: 'المهمة: إضافة المؤثرات والصور',
        color: '#a855f7',
        text: `أضفت المؤثرات البصرية والجسيمات والرسومات وبيئة ${env} عالية الدقة.`,
      },
      {
        modelId: 'copilot',
        name: 'Copilot',
        role: 'المهمة: تصميم الصوت والمؤثرات الصوتية',
        color: '#38bdf8',
        text: `أنشأت المؤثرات الصوتية التفاعلية وأصوات النقاط والأجواء الصوتية للّعبة.`,
      },
    ],
    zh: [
      {
        modelId: 'grok',
        name: 'Grok 3 (第6位AI)',
        role: '任务：检索与需求分析',
        color: '#f8fafc',
        text: `已分析“${rawPrompt}”的核心玩法与机制需求。`,
      },
      {
        modelId: 'claude',
        name: 'Claude 3.7',
        role: '任务：创建游戏',
        color: '#f59e0b',
        text: `在1:1正方形画布上完成了《${gameTitle}》的核心架构与规则编写。`,
      },
      {
        modelId: 'midjourney',
        name: 'Midjourney v6',
        role: '任务：Midjourney美术与手感优化',
        color: '#ec4899',
        text: `生成Midjourney场景美术，优化了60帧物理引擎与[${actionLbl}]动作手感。`,
      },
      {
        modelId: 'chatgpt',
        name: 'ChatGPT 4o',
        role: '任务：全面验证与平衡性测试',
        color: '#10b981',
        text: `完成[${obsType}]碰撞逻辑与难度平衡测试，确保零崩溃流畅运行。`,
      },
      {
        modelId: 'perplexi',
        name: 'Perplexity',
        role: '任务：添加视觉特效与图像',
        color: '#a855f7',
        text: `注入动态粒子特效、光影着色器、角色图像与${env}背景美术。`,
      },
      {
        modelId: 'copilot',
        name: 'Copilot',
        role: '任务：制作音效与声音系统',
        color: '#38bdf8',
        text: `合成动作打击音效、得分提示音与沉浸式背景声场！`,
      },
    ],
  };

  return content[L] || content.fr;
}

/**
 * Returns dynamic collaboration cards for AR filters translated into the user's selected language
 * with the exact 6 AI roles mirrored for Filters.
 */
export function getAIFilterContributions(params: {
  filterName: string;
  playerPrompt: string;
  lang: SupportedLang;
}): AIContributionItem[] {
  const { filterName, playerPrompt, lang } = params;
  const L = resolveStudioLang(lang);

  const content: Record<CoreStudioLang, AIContributionItem[]> = {
    fr: [
      {
        modelId: 'grok',
        name: 'Grok 3 (6e IA)',
        role: 'Tâche : Recherche & Analyse du Filtre',
        color: '#f8fafc',
        text: `J'ai analysé "${playerPrompt || filterName}" et sélectionné les références visuelles et accessoires AR adaptés.`,
      },
      {
        modelId: 'claude',
        name: 'Claude 3.7',
        role: 'Tâche : Crée le Filtre AR (Structure & Accessoires)',
        color: '#f59e0b',
        text: `J'ai créé la structure du filtre "${filterName}" et assemblé ses accessoires faciaux sur mesure (tête, yeux, visage).`,
      },
      {
        modelId: 'canva',
        name: 'Canva AI',
        role: 'Tâche : Design Canva & Tracking Précis',
        color: '#22d3ee',
        text: 'J\'ai créé le calque Canva Connect et aligné le front, les yeux et la bouche pour un suivi fluide sur caméra.',
      },
      {
        modelId: 'chatgpt',
        name: 'ChatGPT 4o',
        role: 'Tâche : Vérifie le Filtre (Caméra & Rendu)',
        color: '#10b981',
        text: `J'ai vérifié la netteté du filtre "${filterName}", le respect du teint naturel et la compatibilité capture photo.`,
      },
      {
        modelId: 'perplexi',
        name: 'Perplexity',
        role: 'Tâche : Met les Effets Visuels, Particules & Images',
        color: '#a855f7',
        text: `J'ai ajouté les effets visuels, shaders lumineux, particules animées et calques graphiques sur "${filterName}".`,
      },
      {
        modelId: 'copilot',
        name: 'Copilot',
        role: 'Tâche : Fait le Son & Déclencheur Audio',
        color: '#38bdf8',
        text: 'J\'ai créé le son d\'activation du filtre, le déclencheur photo net et l\'ambiance sonore pour le flux MultiScroll !',
      },
    ],
    en: [
      {
        modelId: 'grok',
        name: 'Grok 3 (6th AI)',
        role: 'Task: Search & Filter Analysis',
        color: '#f8fafc',
        text: `Analyzed "${playerPrompt || filterName}" and curated authentic AR visual references.`,
      },
      {
        modelId: 'claude',
        name: 'Claude 3.7',
        role: 'Task: Creates the AR Filter',
        color: '#f59e0b',
        text: `Created "${filterName}" core filter geometry and facial accessory layers.`,
      },
      {
        modelId: 'canva',
        name: 'Canva AI',
        role: 'Task: Canva Design & Face Fit',
        color: '#22d3ee',
        text: 'Built Canva AR design layers and refined facial landmark scaling for crisp live alignment.',
      },
      {
        modelId: 'chatgpt',
        name: 'ChatGPT 4o',
        role: 'Task: Verifies Camera & Output',
        color: '#10b981',
        text: `Verified live camera compatibility, natural skin tones and photo capture for "${filterName}".`,
      },
      {
        modelId: 'perplexi',
        name: 'Perplexity',
        role: 'Task: Adds Effects & Images',
        color: '#a855f7',
        text: 'Added animated particles, lighting shaders and high-res AR artwork.',
      },
      {
        modelId: 'copilot',
        name: 'Copilot',
        role: 'Task: Creates the Sound & SFX',
        color: '#38bdf8',
        text: 'Generated shutter chime, filter activation audio and ambient soundscape.',
      },
    ],
    es: [
      {
        modelId: 'grok',
        name: 'Grok 3 (6ª IA)',
        role: 'Tarea: Búsqueda y Análisis',
        color: '#f8fafc',
        text: `Analicé "${playerPrompt || filterName}" y seleccioné referencias visuales AR.`,
      },
      {
        modelId: 'claude',
        name: 'Claude 3.7',
        role: 'Tarea: Crea el Filtro AR',
        color: '#f59e0b',
        text: `Creé el filtro "${filterName}" con sus accesorios y capas faciales.`,
      },
      {
        modelId: 'canva',
        name: 'Canva AI',
        role: 'Tarea: Diseño Canva y Tracking',
        color: '#22d3ee',
        text: 'Diseñé las capas con Canva y mejoré la alineación facial en directo a 60 FPS.',
      },
      {
        modelId: 'chatgpt',
        name: 'ChatGPT 4o',
        role: 'Tarea: Verifica el Filtro',
        color: '#10b981',
        text: `Verifiqué el soporte de cámara y captura limpia para "${filterName}".`,
      },
      {
        modelId: 'perplexi',
        name: 'Perplexity',
        role: 'Tarea: Pone Efectos e Imágenes',
        color: '#a855f7',
        text: 'Añadí partículas animadas, brillos e imágenes vectoriales AR.',
      },
      {
        modelId: 'copilot',
        name: 'Copilot',
        role: 'Tarea: Crea el Sonido',
        color: '#38bdf8',
        text: 'Diseñé el sonido de cámara y ambiente de audio para el filtro.',
      },
    ],
    de: [
      {
        modelId: 'grok',
        name: 'Grok 3 (6. KI)',
        role: 'Aufgabe: Suche & Analyse',
        color: '#f8fafc',
        text: `Filter-Wunsch "${playerPrompt || filterName}" analysiert und visuell recherchiert.`,
      },
      {
        modelId: 'claude',
        name: 'Claude 3.7',
        role: 'Aufgabe: Erstellt den AR-Filter',
        color: '#f59e0b',
        text: `AR-Filter "${filterName}" mit Gesichts-Accessoires aufgebaut.`,
      },
      {
        modelId: 'canva',
        name: 'Canva AI',
        role: 'Aufgabe: Canva-Design & Tracking',
        color: '#22d3ee',
        text: 'Canva-Design-Layer erstellt und präzise Gesichtsausrichtung optimiert.',
      },
      {
        modelId: 'chatgpt',
        name: 'ChatGPT 4o',
        role: 'Aufgabe: Prüft Kamera & Qualität',
        color: '#10b981',
        text: `Kamerakompatibilität und klare Aufnahme für "${filterName}" bestätigt.`,
      },
      {
        modelId: 'perplexi',
        name: 'Perplexity',
        role: 'Aufgabe: Effekte & Bilder',
        color: '#a855f7',
        text: 'Echtzeit-Partikel, Shader-Effekte und AR-Grafiken eingefügt.',
      },
      {
        modelId: 'copilot',
        name: 'Copilot',
        role: 'Aufgabe: Macht den Sound',
        color: '#38bdf8',
        text: 'Kamera-Auslöseton und räumliches Audio-Feedback erzeugt.',
      },
    ],
    ja: [
      {
        modelId: 'grok',
        name: 'Grok 3 (第6のAI)',
        role: '担当：調査＆分析',
        color: '#f8fafc',
        text: `「${playerPrompt || filterName}」を調査し、最適なAR要素を分析しました。`,
      },
      {
        modelId: 'claude',
        name: 'Claude 3.7',
        role: '担当：ARフィルター作成',
        color: '#f59e0b',
        text: `「${filterName}」の基本構造とARアクセサリーを作成。`,
      },
      {
        modelId: 'canva',
        name: 'Canva AI',
        role: '担当：Canvaデザイン＆追跡改良',
        color: '#22d3ee',
        text: 'CanvaでARレイヤーを構築し、カメラ映像への顔位置合わせを最適化。',
      },
      {
        modelId: 'chatgpt',
        name: 'ChatGPT 4o',
        role: '担当：品質チェック＆検証',
        color: '#10b981',
        text: `「${filterName}」のカメラ動作と撮影品質を検証完了。`,
      },
      {
        modelId: 'perplexi',
        name: 'Perplexity',
        role: '担当：エフェクト＆画像追加',
        color: '#a855f7',
        text: 'パーティクル演出、シェーダー光彩、ARグラフィックを追加。',
      },
      {
        modelId: 'copilot',
        name: 'Copilot',
        role: '担当：サウンド制作',
        color: '#38bdf8',
        text: 'シャッター音とライブ演出用オーディオを生成。',
      },
    ],
    ar: [
      {
        modelId: 'grok',
        name: 'Grok 3 (الذكاء السادس)',
        role: 'المهمة: بحث وتحليل الفلتر',
        color: '#f8fafc',
        text: `حللت "${playerPrompt || filterName}" وبحثت عن المراجع البصرية المناسبة.`,
      },
      {
        modelId: 'claude',
        name: 'Claude 3.7',
        role: 'المهمة: إنشاء الفلتر',
        color: '#f59e0b',
        text: `أنشأت بنية الفلتر "${filterName}" وإكسسوارات الوجه المخصصة.`,
      },
      {
        modelId: 'canva',
        name: 'Canva AI',
        role: 'المهمة: تصميم Canva والمحاذاة',
        color: '#22d3ee',
        text: 'أنشأت طبقات Canva وحسّنت محاذاة الفلتر على الوجه والعينين بمعدل 60 إطاراً.',
      },
      {
        modelId: 'chatgpt',
        name: 'ChatGPT 4o',
        role: 'المهمة: التحقق من الكاميرا والجودة',
        color: '#10b981',
        text: `تحققت من عمل الكاميرا وجودة الالتقاط للفلتر "${filterName}".`,
      },
      {
        modelId: 'perplexi',
        name: 'Perplexity',
        role: 'المهمة: إضافة المؤثرات والصور',
        color: '#a855f7',
        text: 'أضفت الجسيمات المتحركة والإضاءة والرسومات التفاعلية.',
      },
      {
        modelId: 'copilot',
        name: 'Copilot',
        role: 'المهمة: تصميم الصوت',
        color: '#38bdf8',
        text: 'برمجت صوت التفعيل وصوت التقاط الصورة والأجواء الصوتية.',
      },
    ],
    zh: [
      {
        modelId: 'grok',
        name: 'Grok 3 (第6位AI)',
        role: '任务：检索与需求分析',
        color: '#f8fafc',
        text: `已分析“${playerPrompt || filterName}”并检索AR视觉元素参考。`,
      },
      {
        modelId: 'claude',
        name: 'Claude 3.7',
        role: '任务：创建AR滤镜',
        color: '#f59e0b',
        text: `完成滤镜“${filterName}”的主体结构与面部饰品构建。`,
      },
      {
        modelId: 'canva',
        name: 'Canva AI',
        role: '任务：Canva设计与面部追踪',
        color: '#22d3ee',
        text: '使用Canva构建视觉层并精调面部关键点实时贴合。',
      },
      {
        modelId: 'chatgpt',
        name: 'ChatGPT 4o',
        role: '任务：验证兼容与画质',
        color: '#10b981',
        text: `验证“${filterName}”实时摄像头渲染与拍照保存无任何异常。`,
      },
      {
        modelId: 'perplexi',
        name: 'Perplexity',
        role: '任务：添加视觉特效与图像',
        color: '#a855f7',
        text: '加入动态粒子光效、光影着色与矢量AR图像元素。',
      },
      {
        modelId: 'copilot',
        name: 'Copilot',
        role: '任务：制作音效',
        color: '#38bdf8',
        text: '生成快门音效、滤镜激活提示音与专属氛围声效！',
      },
    ],
  };

  return content[L] || content.fr;
}

export function getAIAppContributions(params: {
  appTitle: string;
  rawPrompt: string;
  categoryLabel?: string;
  lang: SupportedLang;
}): AIContributionItem[] {
  const { appTitle, rawPrompt, lang } = params;
  const content: Partial<Record<SupportedLang, AIContributionItem[]>> & { fr: AIContributionItem[] } = {
    fr: [
      { modelId: 'grok', name: 'Grok 3 (6e IA)', role: 'Tâche : Analyse & Cahier des charges', color: '#f8fafc', text: `J'ai analysé ton besoin « ${rawPrompt} » et structuré les fonctionnalités clés de l’appli.` },
      { modelId: 'claude', name: 'Claude 3.7', role: 'Tâche : Code l’Appli Interactive', color: '#f59e0b', text: `J'ai codé l'interface HTML5 réactive et la logique métier complète de « ${appTitle} ».` },
      { modelId: 'deepseek', name: 'DeepSeek V3', role: 'Tâche : Logique DeepSeek & UX', color: '#06b6d4', text: 'J’ai optimisé l’algorithme applicatif, la mise en page tactile et la réactivité instantanée.' },
      { modelId: 'chatgpt', name: 'ChatGPT 4o', role: 'Tâche : Audit Zéro Bug', color: '#10b981', text: `J'ai vérifié tous les boutons, calculs et saisies de « ${appTitle} » sans erreur.` },
      { modelId: 'perplexi', name: 'Perplexity', role: 'Tâche : Style Visuel & Design UI', color: '#a855f7', text: 'J’ai appliqué les couleurs contrastées, icônes nettes et finition moderne.' },
      { modelId: 'copilot', name: 'Copilot', role: 'Tâche : Retour Sonore WebAudio', color: '#38bdf8', text: 'J’ai ajouté les sons tactiles discrets sur chaque interaction utilisateur.' },
    ],
    en: [
      { modelId: 'grok', name: 'Grok 3 (6th AI)', role: 'Task: Analysis & App Spec', color: '#f8fafc', text: `Analyzed "${rawPrompt}" and outlined the exact utility features required.` },
      { modelId: 'claude', name: 'Claude 3.7', role: 'Task: Codes Interactive App', color: '#f59e0b', text: `Built the responsive HTML5 UI and full state logic for "${appTitle}".` },
      { modelId: 'deepseek', name: 'DeepSeek V3', role: 'Task: DeepSeek Logic & UX', color: '#06b6d4', text: 'Refined app logic, touch controls, keyboard shortcuts, and instant responsiveness.' },
      { modelId: 'chatgpt', name: 'ChatGPT 4o', role: 'Task: Zero-Bug Verification', color: '#10b981', text: `Verified every button, formula, and edge case in "${appTitle}".` },
      { modelId: 'perplexi', name: 'Perplexity', role: 'Task: UI Styling & Contrast', color: '#a855f7', text: 'Styled crisp dark-mode surfaces, badges, and readable typography.' },
      { modelId: 'copilot', name: 'Copilot', role: 'Task: Tactile Audio FX', color: '#38bdf8', text: 'Added clean WebAudio tactile click feedback for interactive actions.' },
    ],
  };
  return content[lang] || content.en || content.fr;
}
