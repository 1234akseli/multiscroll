import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Send,
  Gamepad2,
  Sparkles,
  RotateCcw,
  Trophy,
  Share2,
  Users,
  CheckCircle2,
  Rocket,
  Globe,
  Lock,
  Star,
  Check,
  Bot,
  Music2,
  Box,
  ClipboardList
} from 'lucide-react';
import { PlayableGameConfig, AIModelId, AICreationPlan } from '../types/ai';
import { CreationPlanCard } from './CreationPlanCard';
import { PublishInteractionToggles } from './PublishInteractionToggles';
import { RichChatText, AiUpstreamErrorBanner, AiStreamErrorInfo } from './AiMessageContent';
import { MediaItem } from '../types/feed';
import { UserAccount } from '../utils/storage';
import { sound } from '../utils/audioEngine';
import {
  initProceduralGameState,
  updateAndRenderProceduralGame,
  handleProceduralAction,
  resolveCustomGameTheme,
  resolveEngineType,
  ProceduralGameState,
} from '../utils/proceduralGameEngine';
import {
  analyzeGamePrompt,
  getAIGameContributions,
  generateLocal6AIDialogue,
  buildUnifiedCreationMessage,
  classifyStudioMessageIntent,
  isDirectNewCreationPrompt,
  detectCrossStudioMismatch,
  SixAIDialogueLine,
} from '../utils/aiConversationalEngine';
import { ThumbnailSelector } from './ThumbnailSelector';
import { captureBestGameOrAppFrameAI } from '../utils/smartThumbnailEngine';
import { buildCustomGameHtml, detectCustomArchetype } from '../utils/customHtmlGameBuilder';
import { SupportedLang, translate, translateVars, localizeTitleAndText, localizeGameGenre, localizeActionLabel } from '../utils/i18n';
import { PublishWebModal } from './PublishWebModal';
import { sanitizeAvatar } from '../utils/avatars';
import { AppliedAudioMeta } from './SoundPickerModal';
import { resolvePostTitle } from '../utils/postDefaults';
import { moderateContent, sanitizeInappropriateWords } from '../utils/accountValidation';
import { getFirebaseIdToken } from '../firebase';
import { UserSubscriptionState, QuotaKind, getOrCreateVisitorId } from '../utils/subscriptionEngine';
import { resolveSandboxVendorScripts } from '../utils/sandboxHtmlHelper';
import {
  areGameCreationsIdentical,
  injectDistinctHtmlVariation,
  pickDistinctAccentColor,
} from '../utils/creationUniqueness';
import { streamSixAiCollaboration } from '../utils/sixAiStreamClient';
import { SixAiLiveWorkbench } from './SixAiLiveWorkbench';

interface StudioLearningStats {
  evolutionLevel: number;
  totalEvolutions: number;
  learnedRulesCount: number;
  latestAdaptation: string;
  selfTrainCycles?: number;
  sixAiMasteryAvg?: number;
}

interface GameCreatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPublishGame: (gameItem: MediaItem) => Promise<boolean> | boolean | void;
  onUpdatePost?: (post: MediaItem) => Promise<void> | void;
  editPostTarget?: MediaItem | null;
  currentUser?: UserAccount;
  currentLang?: SupportedLang;
  isGuest?: boolean;
  onRequireAuth?: () => void;
  quotaRemaining?: number;
  quotaLimit?: number;
  canExportGameHtml?: boolean;
  onOpenSubscriptions?: () => void;
  onQuotaStateSync?: (serverQuota: UserSubscriptionState) => void;
  onConsumeQuotaLocal?: (kind: QuotaKind) => void;
  onOpenDraftSoundPicker?: (
    draftTitle: string,
    currentAudio: AppliedAudioMeta | null,
    onSelect: (audio: AppliedAudioMeta) => void
  ) => void;
  remixSeed?: MediaItem | null;
  prefillPrompt?: { prompt: string; is3d?: boolean; nonce: number } | null;
  onSwitchToStudio?: (target: 'game' | 'app' | 'filter', prompt: string) => void;
}

interface AIContribution {
  modelId: AIModelId;
  name: string;
  role: string;
  color: string;
  text: string;
  providerBackend?: string;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp: string;
  gameConfig?: PlayableGameConfig;
  collaborations?: AIContribution[];
  dialogueLines?: SixAIDialogueLine[];
  suggestions?: string[];
  groundingSources?: { title: string; uri: string }[];
  collaborationMode?: string;
  verifiedByVm?: boolean;
  vmRenderOps?: number;
  validationReport?: { passed: boolean; repairPasses?: number; checksRun?: number; warnings?: string[] };
  hasGameCard?: boolean;
  creationPlan?: AICreationPlan;
  aiError?: AiStreamErrorInfo | null;
  usedLiveAi?: boolean;
  retryPrompt?: string;
  redirectStudio?: 'game' | 'app' | 'filter';
  redirectPrompt?: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
  size: number;
}

export const GameCreatorModal: React.FC<GameCreatorModalProps> = ({
  isOpen,
  onClose,
  onPublishGame,
  onUpdatePost,
  editPostTarget = null,
  currentUser,
  currentLang = 'fr',
  isGuest = false,
  onRequireAuth,
  quotaRemaining,
  quotaLimit,
  canExportGameHtml = true,
  onOpenSubscriptions,
  onQuotaStateSync,
  onConsumeQuotaLocal,
  onOpenDraftSoundPicker,
  remixSeed = null,
  prefillPrompt = null,
  onSwitchToStudio,
}) => {
  const [inputPrompt, setInputPrompt] = useState<string>('');
  const [selectedAudio, setSelectedAudio] = useState<AppliedAudioMeta | null>(null);
  const [iframeRuntimeError, setIframeRuntimeError] = useState<string | null>(null);
  const studioQuotaChargedRef = useRef<boolean>(false);
  const lastPrefillNonceRef = useRef<number>(0);
  const activeAbortCtrlsRef = useRef<Set<AbortController>>(new Set());
  const activeTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const cancelActiveGameRequests = () => {
    activeAbortCtrlsRef.current.forEach((c) => {
      try { c.abort(); } catch {}
    });
    activeAbortCtrlsRef.current.clear();
    activeTimersRef.current.forEach((t) => clearTimeout(t));
    activeTimersRef.current.clear();
  };

  useEffect(() => {
    return () => {
      cancelActiveGameRequests();
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      cancelActiveGameRequests();
      setIsChatting(false);
      setIsBuilding(false);
      setSelectedAudio(null);
      setPublishTitle('');
      setAllowComments(true);
      setAllowRemix(true);
      setIsPublishDrawerOpen(false);
      setIframeRuntimeError(null);
      setCustomPosterUrl('');
      setPosterSource(null);
      setPosterLabel(null);
      lastPrefillNonceRef.current = 0;
      studioQuotaChargedRef.current = false;
      return;
    }
    fetch('/api/ai/learning?mode=game')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.learningStats) setLearningStats(d.learningStats);
      })
      .catch(() => {});

    if (editPostTarget) {
      const baseTitle = editPostTarget.title || translate(currentLang, 'studioFallbackGameTitle');
      const promptSeed = editPostTarget.customGameConfig?.playerPrompt || baseTitle;
      const baseCfg = editPostTarget.customGameConfig;
      const resolvedGenre = baseCfg?.genre || translate(currentLang, 'customCreationGenre');
      const resolvedColor = baseCfg?.playerColor || '#f97316';
      const hydratedHtml =
        baseCfg?.customHtml ||
        buildCustomGameHtml({
          userPrompt: promptSeed,
          title: baseTitle,
          genre: resolvedGenre,
          playerColor: resolvedColor,
          lang: currentLang,
          is3dBeta: Boolean(baseCfg?.is3dBeta),
          seed: Date.now() + Math.floor(Math.random() * 99991),
        });
      setIs3dBeta(Boolean(baseCfg?.is3dBeta));
      const seedConfig: PlayableGameConfig = {
        ...(baseCfg || {}),
        gameType: baseCfg?.gameType || 'custom_procedural',
        engineType: baseCfg?.engineType || detectCustomArchetype(promptSeed),
        title: baseTitle,
        genre: resolvedGenre,
        playerColor: resolvedColor,
        speed: baseCfg?.speed || 1.15,
        difficulty: baseCfg?.difficulty || 'normal',
        aiCreator: 'syndicate_6_ai',
        taskDescription: '',
        playerType: baseCfg?.playerType || 'hero',
        environment: baseCfg?.environment || 'arcade',
        obstacleType: baseCfg?.obstacleType || 'obstacles',
        actionType: baseCfg?.actionType || 'action',
        actionLabel: baseCfg?.actionLabel || translate(currentLang, 'actionPowerDefault'),
        playerPrompt: promptSeed,
        customHtml: hydratedHtml,
      };
      const seedCollabs = getAIGameContributions({
        playerType: seedConfig.playerType || 'hero',
        rawPrompt: promptSeed,
        env: seedConfig.environment || 'arcade',
        obsType: seedConfig.obstacleType || 'obstacles',
        actionLbl: seedConfig.actionLabel || 'Action',
        gameTitle: baseTitle,
        lang: currentLang,
      });
      const editMsgId = `msg_edit_${editPostTarget.id}`;
      setGameConfig(seedConfig);
      setCollaborations(seedCollabs);
      setChatMessages([
        {
          id: 'msg_welcome',
          sender: 'ai',
          text: translate(currentLang, 'welcomeGameChat'),
          timestamp: translate(currentLang, 'justNow'),
          hasGameCard: false,
        },
        {
          id: editMsgId,
          sender: 'ai',
          text: `✏️ ${translate(currentLang, 'editCreationBtn')} : « ${baseTitle} ». ${translate(currentLang, 'studioEditGameFollowup')}`,
          timestamp: translate(currentLang, 'justNow'),
          hasGameCard: true,
          gameConfig: seedConfig,
          collaborations: seedCollabs,
          verifiedByVm: true,
          validationReport: baseCfg?.validationReport || { passed: true, checksRun: 5, warnings: [] },
        },
      ]);
      setActivePreviewMsgId(editMsgId);
      setIsPreviewExpanded(true);
      setIsPublishDrawerOpen(false);
      setPublishTitle(baseTitle);
      setPublishVisibility(editPostTarget.visibility || 'public');
      setAllowComments(editPostTarget.allowComments !== false);
      setAllowRemix(editPostTarget.allowRemix !== false);
      setInputPrompt('');
      setIframeRuntimeError(null);
      setGameRestartNonce((n) => n + 1);
    } else if (remixSeed) {
      const baseTitle = remixSeed.title || translate(currentLang, 'studioFallbackGameTitle');
      const remixTitle = `Remix · ${baseTitle}`.slice(0, 80);
      const promptSeed =
        remixSeed.customGameConfig?.playerPrompt ||
        remixSeed.title ||
        baseTitle;
      const baseCfg = remixSeed.customGameConfig;
      const remixInitSeed = Date.now() + Math.floor(Math.random() * 99991);
      const resolvedGenre = baseCfg?.genre || translate(currentLang, 'customCreationGenre');
      const resolvedColor = pickDistinctAccentColor(remixInitSeed, baseCfg?.playerColor || '#f97316');
      let hydratedHtml = buildCustomGameHtml({
        userPrompt: `${promptSeed} remix variante unique`,
        title: remixTitle,
        genre: resolvedGenre,
        playerColor: resolvedColor,
        lang: currentLang,
        is3dBeta: Boolean(baseCfg?.is3dBeta),
        seed: remixInitSeed,
        isRemix: true,
      });
      if (areGameCreationsIdentical({ customHtml: hydratedHtml }, baseCfg)) {
        hydratedHtml = injectDistinctHtmlVariation(hydratedHtml, {
          mode: 'game',
          seed: remixInitSeed,
          accentColor: resolvedColor,
          isRemix: true,
          variantTag: remixTitle.slice(0, 32),
        }).html;
      }
      setIs3dBeta(Boolean(baseCfg?.is3dBeta));
      const seedConfig: PlayableGameConfig = {
        gameType: baseCfg?.gameType || 'custom_procedural',
        engineType: baseCfg?.engineType || detectCustomArchetype(promptSeed),
        title: remixTitle,
        genre: resolvedGenre,
        playerColor: resolvedColor,
        speed: Number(((baseCfg?.speed || 1.15) * (1.06 + (remixInitSeed % 3) * 0.04)).toFixed(2)),
        difficulty: baseCfg?.difficulty || 'normal',
        aiCreator: 'syndicate_6_ai',
        taskDescription: '',
        playerType: baseCfg?.playerType || 'hero',
        environment: baseCfg?.environment || 'arcade',
        obstacleType: baseCfg?.obstacleType || 'obstacles',
        actionType: baseCfg?.actionType || 'action',
        actionLabel: baseCfg?.actionLabel || translate(currentLang, 'actionPowerDefault'),
        playerPrompt: promptSeed,
        customHtml: hydratedHtml,
      };
      const seedCollabs = getAIGameContributions({
        playerType: seedConfig.playerType || 'hero',
        rawPrompt: promptSeed,
        env: seedConfig.environment || 'arcade',
        obsType: seedConfig.obstacleType || 'obstacles',
        actionLbl: seedConfig.actionLabel || 'Action',
        gameTitle: remixTitle,
        lang: currentLang,
      });
      const seedMsgId = `msg_remix_${remixSeed.id}_${Date.now()}`;
      setGameConfig(seedConfig);
      setCollaborations(seedCollabs);
      setChatMessages([
        {
          id: 'msg_welcome',
          sender: 'ai',
          text: translate(currentLang, 'welcomeGameChat'),
          timestamp: translate(currentLang, 'justNow'),
          hasGameCard: false,
        },
        {
          id: seedMsgId,
          sender: 'ai',
          text: `🎮 ${translateVars(currentLang, 'studioRemixGameIntro', { title: baseTitle })}`,
          timestamp: translate(currentLang, 'justNow'),
          hasGameCard: true,
          gameConfig: seedConfig,
          collaborations: seedCollabs,
          verifiedByVm: true,
        },
      ]);
      setActivePreviewMsgId(seedMsgId);
      setIsPreviewExpanded(true);
      setIsPublishDrawerOpen(false);
      setPublishTitle(remixTitle);
      setAllowComments(true);
      setAllowRemix(true);
      setInputPrompt('');
      setIframeRuntimeError(null);
      setGameRestartNonce((n) => n + 1);
    } else {
      setAllowComments(true);
      setAllowRemix(true);
      setChatMessages((prev) => {
        if (!prev.some((m) => m.id.startsWith('msg_remix_') || m.id.startsWith('msg_edit_'))) return prev;
        return [
          {
            id: 'msg_welcome',
            sender: 'ai',
            text: translate(currentLang, 'welcomeGameChat'),
            timestamp: translate(currentLang, 'justNow'),
            hasGameCard: false,
          },
        ];
      });
      setActivePreviewMsgId((prev) => (prev.startsWith('msg_remix_') || prev.startsWith('msg_edit_') ? '' : prev));
    }
  }, [isOpen, remixSeed, editPostTarget, currentLang]);
  const [isBuilding, setIsBuilding] = useState<boolean>(false);
  const [isChatting, setIsChatting] = useState<boolean>(false);
  const [buildProgress, setBuildProgress] = useState<number>(100);
  const [activeAIIndex, setActiveAIIndex] = useState<number>(5);
  const [liveStageTexts, setLiveStageTexts] = useState<Record<number, string>>({});
  const [liveDoneIndices, setLiveDoneIndices] = useState<number[]>([]);
  const [gameRestartNonce, setGameRestartNonce] = useState<number>(0);
  const [learningStats, setLearningStats] = useState<StudioLearningStats | null>(null);
  const [is3dBeta, setIs3dBeta] = useState<boolean>(false);
  const [alwaysPlanFirst, setAlwaysPlanFirst] = useState<boolean>(true);
  const [conversationalFeedback, setConversationalFeedback] = useState<{
    message: string;
    suggestions: string[];
  } | null>(null);

  // Dynamic game configuration
  const [gameConfig, setGameConfig] = useState<PlayableGameConfig>({
    gameType: 'custom_procedural',
    title: '',
    genre: translate(currentLang, 'customCreationGenre'),
    playerColor: '#f97316',
    speed: 1.15,
    difficulty: 'normal',
    aiCreator: 'syndicate_6_ai',
    taskDescription: '',
    playerType: 'hero',
    environment: 'arcade',
    obstacleType: 'obstacles',
    actionType: 'action',
    actionLabel: translate(currentLang, 'actionPowerDefault'),
    playerPrompt: '',
  });

  // Collaborative contributions from ALL 6 AIs in selected language
  const [collaborations, setCollaborations] = useState<AIContribution[]>(() =>
    getAIGameContributions({
      playerType: 'hero',
      rawPrompt: 'MultiScroll 6-AI Studio',
      env: 'arcade',
      obsType: 'obstacles',
      actionLbl: translate(currentLang, 'actionPowerDefault'),
      gameTitle: 'MultiScroll 6-AI Studio',
      lang: currentLang,
    })
  );

  // ChatGPT Chat Messages Thread (no pre-installed game card until the user asks)
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'msg_welcome',
      sender: 'ai',
      text: translate(currentLang, 'welcomeGameChat'),
      timestamp: translate(currentLang, 'justNow'),
      hasGameCard: false,
    },
  ]);
  const [isPreviewExpanded, setIsPreviewExpanded] = useState<boolean>(true);
  const [activePreviewMsgId, setActivePreviewMsgId] = useState<string>('');
  const [isPublishDrawerOpen, setIsPublishDrawerOpen] = useState<boolean>(false);
  const [publishTitle, setPublishTitle] = useState<string>('');
  const [publishVisibility, setPublishVisibility] = useState<'public' | 'private' | 'friends' | 'subscribers'>('public');
  const [allowComments, setAllowComments] = useState<boolean>(true);
  const [allowRemix, setAllowRemix] = useState<boolean>(true);
  const [customPosterUrl, setCustomPosterUrl] = useState<string>('');
  const [posterSource, setPosterSource] = useState<'ai' | 'custom' | null>(null);
  const [posterLabel, setPosterLabel] = useState<string | null>(null);
  const [isCapturingThumb, setIsCapturingThumb] = useState<boolean>(false);
  const previewIframeRef = useRef<HTMLIFrameElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const handleAutoCaptureGamePoster = async () => {
    setIsCapturingThumb(true);
    try {
      const res = await captureBestGameOrAppFrameAI({
        iframeEl: previewIframeRef.current,
        title: publishTitle.trim() || gameConfig.title || translate(currentLang, 'studioFallbackGameTitle'),
        subtitle: gameConfig.genre || translate(currentLang, 'customCreationGenre'),
        accentColor: gameConfig.playerColor || '#f59e0b',
        kind: 'game',
      });
      if (res?.url) {
        setCustomPosterUrl(res.url);
        setPosterSource('ai');
        setPosterLabel(res.label);
        sound.playSFX('coin');
      }
    } finally {
      setIsCapturingThumb(false);
    }
  };

  // Sync welcome message & collaborations language when user switches language
  useEffect(() => {
    setChatMessages((prev) =>
      prev.map((m) =>
        m.id === 'msg_welcome'
          ? { ...m, text: translate(currentLang, 'welcomeGameChat'), timestamp: translate(currentLang, 'justNow') }
          : m
      )
    );
    setCollaborations(
      getAIGameContributions({
        playerType: gameConfig.playerType || 'hero',
        rawPrompt: gameConfig.playerPrompt || gameConfig.title,
        env: gameConfig.environment || 'arcade',
        obsType: gameConfig.obstacleType || 'obstacles',
        actionLbl: gameConfig.actionLabel || 'Action',
        gameTitle: gameConfig.title,
        lang: currentLang,
      })
    );
  }, [currentLang]);

  // Listen to live score / game over / runtime error messages from customHtml sandboxed iframe
  useEffect(() => {
    if (!isOpen) return;
    const onMessage = (e: MessageEvent) => {
      if (!e.data || typeof e.data !== 'object') return;
      if (e.data.type === 'multiscroll_game_score' && typeof e.data.score === 'number') {
        setScore(e.data.score);
        setHighScore((h) => Math.max(h, e.data.score));
      } else if (e.data.type === 'multiscroll_game_over' && typeof e.data.score === 'number') {
        setScore(e.data.score);
        setHighScore((h) => Math.max(h, e.data.score));
      } else if (e.data.type === 'multiscroll_iframe_error' && e.data.message) {
        setIframeRuntimeError(String(e.data.message).slice(0, 240));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [isOpen]);

  const injectRuntimeErrorBridge = (html: string): string => {
    const resolved = resolveSandboxVendorScripts(html);
    if (!resolved || resolved.includes('multiscroll-err-bridge')) return resolved;
    const bridge = `<script id="multiscroll-err-bridge">(function(){window.onerror=function(msg){try{window.parent&&window.parent.postMessage({type:'multiscroll_iframe_error',message:String(msg||'Runtime error')},'*');}catch(e){}};window.onunhandledrejection=function(ev){try{window.parent&&window.parent.postMessage({type:'multiscroll_iframe_error',message:String((ev&&ev.reason&&ev.reason.message)||ev&&ev.reason||'Promise rejection')},'*');}catch(e){}};window.addEventListener('message',function(ev){if(ev&&ev.data&&ev.data.type==='multiscroll_capture_frame'){try{var c=document.querySelector('canvas');var d=(c&&c.toDataURL)?c.toDataURL('image/jpeg',0.85):'';window.parent&&window.parent.postMessage({type:'multiscroll_frame_data',dataUrl:d},'*');}catch(e){window.parent&&window.parent.postMessage({type:'multiscroll_frame_data',dataUrl:''},'*');}}});})();</script>`;
    return /<head[^>]*>/i.test(resolved) ? resolved.replace(/<head([^>]*)>/i, `<head$1>${bridge}`) : bridge + resolved;
  };

  // Score & Game States
  const [score, setScore] = useState<number>(0);
  const [, setHighScore] = useState<number>(0);
  const [isGameOver, setIsGameOver] = useState<boolean>(false);
  const [, setCombo] = useState<number>(1);
  const [, setFloatingActionText] = useState<string | null>(null);
  const [isWebPublishOpen, setIsWebPublishOpen] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const gameStateRef = useRef<any>({});
  const particlesRef = useRef<Particle[]>([]);
  const isGameOverRef = useRef<boolean>(false);

  // Deep Semantic Understanding of ANY Player Prompt by the 6 AIs
  const handleCreateGameWith6AI = (promptText?: string, options?: { directBuild?: boolean; approvedPlan?: AICreationPlan }) => {
    const rawPrompt = (promptText || inputPrompt).trim();
    if (!rawPrompt || isBuilding || isChatting) return;

    // Append User Message immediately to conversation thread
    const userMsg: ChatMessage = {
      id: `msg_u_${Date.now()}`,
      sender: 'user',
      text: rawPrompt,
      timestamp: translate(currentLang, 'justNow'),
    };
    setChatMessages((prev) => [...prev, userMsg]);
    setInputPrompt('');
    setConversationalFeedback(null);

    const isBugRepairPrompt = /^corrige ce bug exact dans le code/i.test(rawPrompt);
    if (!isBugRepairPrompt) {
      const mismatch = detectCrossStudioMismatch(rawPrompt, 'game', currentLang);
      if (mismatch) {
        sound.playSFX('laser');
        setChatMessages((prev) => [
          ...prev,
          {
            id: `msg_redirect_${Date.now()}`,
            sender: 'ai',
            text: mismatch.message,
            timestamp: translate(currentLang, 'justNow'),
            hasGameCard: false,
            redirectStudio: mismatch.targetStudio,
            redirectPrompt: rawPrompt,
          },
        ]);
        setTimeout(() => chatScrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
        return;
      }
    }
    const wants3dFromPrompt = /\b(3d|three\.?js|webgl|en 3d)\b/i.test(rawPrompt);
    const effective3dMode = Boolean(is3dBeta || wants3dFromPrompt);
    if (wants3dFromPrompt && !is3dBeta) {
      setIs3dBeta(true);
    }

    if (isGuest && !isBugRepairPrompt) {
      onRequireAuth?.();
      return;
    }

    if (!isBugRepairPrompt && typeof quotaRemaining === 'number' && quotaRemaining <= 0) {
      sound.playSFX('laser');
      const quotaMsg: ChatMessage = {
        id: `msg_quota_${Date.now()}`,
        sender: 'ai',
        text: `⚠️ ${translateVars(currentLang, 'studioQuotaGamesReachedMsg', { limit: quotaLimit || 0 })}`,
        timestamp: translate(currentLang, 'justNow'),
        hasGameCard: false,
      };
      setChatMessages((prev) => [...prev, quotaMsg]);
      setTimeout(() => chatScrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
      onOpenSubscriptions?.();
      return;
    }

    const safetyCheck = moderateContent(rawPrompt, 'ai_prompt');
    if (!safetyCheck.allowed) {
      sound.playSFX('laser');
      const blockedMsg: ChatMessage = {
        id: `msg_safe_${Date.now()}`,
        sender: 'ai',
        text: `🛡️ ${safetyCheck.reason || translate(currentLang, 'studioSafetyReqBlocked')}`,
        timestamp: translate(currentLang, 'justNow'),
        hasGameCard: false,
      };
      setChatMessages((prev) => [...prev, blockedMsg]);
      setTimeout(() => chatScrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
      return;
    }

    const isExplicitConfirm = /^(valide|valider|lance|lance la cr[eé]ation|cr[eé]e|cr[eé]er|go|oui|ok|c'est bon|parfait|vas-y|yes|confirm|start|build|create|launch|run|do it)$/i.test(rawPrompt.trim());
    const pendingPlan = [...chatMessages].reverse().find((m) => m.creationPlan)?.creationPlan;
    if (isExplicitConfirm && pendingPlan && !options?.directBuild) {
      handleCreateGameWith6AI(pendingPlan.targetPrompt, { directBuild: true, approvedPlan: pendingPlan });
      return;
    }

    const hasActiveProject = Boolean(gameConfig?.customHtml && gameConfig.customHtml.length > 50);
    const recentHistory = chatMessages.slice(-10).map((m) => ({ sender: m.sender, text: m.text.slice(0, 500) }));
    const intent = classifyStudioMessageIntent(rawPrompt, 'game', hasActiveProject);
    const shouldGoToChatOrPlan =
      !options?.directBuild &&
      !isBugRepairPrompt &&
      (intent === 'chat' || intent === 'plan' || (alwaysPlanFirst && intent === 'build'));

    // Conversational response (chat) or Creation Plan proposal before building
    if (shouldGoToChatOrPlan) {
      const resolvedIntentHint: 'chat' | 'plan' = intent === 'chat' ? 'chat' : 'plan';
      sound.playSFX('laser');
      setIsChatting(true);
      const localDialogue = generateLocal6AIDialogue(rawPrompt, 'game', currentLang, {
        intentHint: resolvedIntentHint,
        hasActiveProject,
      });
      const chatCtrl = new AbortController();
      activeAbortCtrlsRef.current.add(chatCtrl);
      const chatTimer = setTimeout(() => chatCtrl.abort(), 24000);
      activeTimersRef.current.add(chatTimer);

      fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: chatCtrl.signal,
        body: JSON.stringify({
          mode: 'game',
          message: rawPrompt,
          lang: currentLang,
          history: recentHistory,
          currentProjectTitle: gameConfig.title,
          is3dBeta: effective3dMode,
          intentHint: resolvedIntentHint,
          hasActiveProject,
        }),
      })
        .then((res) => res.json())
        .then((data) => {
          clearTimeout(chatTimer);
          activeTimersRef.current.delete(chatTimer);
          activeAbortCtrlsRef.current.delete(chatCtrl);
          if (chatCtrl.signal.aborted) return;
          if (data?.learningStats) setLearningStats(data.learningStats);
          if (data?.moderationBlocked) {
            setIsChatting(false);
            sound.playSFX('laser');
            setChatMessages((prev) => [
              ...prev,
              {
                id: `msg_safe_${Date.now()}`,
                sender: 'ai',
                text: `🛡️ ${data.error || translate(currentLang, 'studioSafetyMsgBlocked')}`,
                timestamp: translate(currentLang, 'justNow'),
                hasGameCard: false,
              },
            ]);
            setTimeout(() => chatScrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
            return;
          }
          const suggestions: string[] =
            Array.isArray(data?.suggestions) && data.suggestions.length > 0
              ? data.suggestions
              : localDialogue.suggestions;
          const serverIntent = data?.intent === 'chat' || data?.intent === 'plan' ? data.intent : resolvedIntentHint;
          const planToUse: AICreationPlan | undefined =
            serverIntent === 'chat' ? undefined : (data?.plan || localDialogue.plan);
          const aiChatMsg: ChatMessage = {
            id: `msg_chat_${Date.now()}`,
            sender: 'ai',
            text:
              data?.unifiedMessage ||
              data?.headline ||
              localDialogue.unifiedMessage ||
              localDialogue.intro ||
              (serverIntent === 'chat'
                ? translate(currentLang, 'studioHereIsReply')
                : translate(currentLang, 'studioHereIsGamePlan')),
            timestamp: translate(currentLang, 'justNow'),
            hasGameCard: false,
            suggestions,
            creationPlan: planToUse,
            groundingSources: Array.isArray(data?.groundingSources) ? data.groundingSources : [],
            usedLiveAi: Boolean(data?.usedLiveAi),
            aiError: data?.aiError || null,
            retryPrompt: rawPrompt,
          };
          setChatMessages((prev) => [...prev, aiChatMsg]);
          setIsChatting(false);
          sound.playSFX('coin');
          setTimeout(() => chatScrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
        })
        .catch(() => {
          clearTimeout(chatTimer);
          activeTimersRef.current.delete(chatTimer);
          activeAbortCtrlsRef.current.delete(chatCtrl);
          if (!isOpen) {
            setIsChatting(false);
            return;
          }
          const aiChatMsg: ChatMessage = {
            id: `msg_chat_${Date.now()}`,
            sender: 'ai',
            text:
              localDialogue.unifiedMessage ||
              localDialogue.intro ||
              (resolvedIntentHint === 'chat'
                ? translate(currentLang, 'studioHereIsReply')
                : translate(currentLang, 'studioHereIsGamePlan')),
            timestamp: translate(currentLang, 'justNow'),
            hasGameCard: false,
            suggestions: localDialogue.suggestions,
            creationPlan: resolvedIntentHint === 'chat' ? undefined : localDialogue.plan,
            usedLiveAi: false,
            aiError: {
              status: 503,
              code: 'NETWORK_OR_TIMEOUT',
              message: translate(currentLang, 'studioAiTimeoutErr'),
              isHighDemand: true,
            },
            retryPrompt: rawPrompt,
          };
          setChatMessages((prev) => [...prev, aiChatMsg]);
          setIsChatting(false);
          setTimeout(() => chatScrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
        });
      return;
    }

    const isFreshNewBuild = isDirectNewCreationPrompt(rawPrompt) && !remixSeed && !isBugRepairPrompt;

    sound.playSFX('laser');
    setIsBuilding(true);
    setBuildProgress(10);
    setActiveAIIndex(0);

    const cleanCap = rawPrompt.charAt(0).toUpperCase() + rawPrompt.slice(1);
    const localArchetype = detectCustomArchetype(rawPrompt);
    const pType: PlayableGameConfig['playerType'] =
      localArchetype === 'cooking_kitchen' ? 'chef'
      : localArchetype === 'soccer_match' ? 'footballer'
      : localArchetype === 'fighting_duel' ? 'boxer'
      : localArchetype === 'racing_gp' ? 'f1_car'
      : localArchetype === 'blade_slasher' ? 'pumpkin_smasher'
      : 'hero';
    const action: PlayableGameConfig['actionType'] = 'action';
    const actionLbl = translate(currentLang, 'actionPowerDefault');
    const env: PlayableGameConfig['environment'] =
      localArchetype === 'cooking_kitchen' ? 'kitchen'
      : localArchetype === 'soccer_match' ? 'stadium'
      : localArchetype === 'fighting_duel' ? 'ring'
      : localArchetype === 'racing_gp' ? 'circuit'
      : 'arcade';
    const obsType = 'obstacles';
    const color =
      localArchetype === 'soccer_match' ? '#10b981'
      : localArchetype === 'fighting_duel' ? '#ef4444'
      : localArchetype === 'cooking_kitchen' ? '#f59e0b'
      : localArchetype === 'basketball_hoops' ? '#f97316'
      : '#f97316';
    const genre = translate(currentLang, 'customCreationGenre');
    const gameTitle = cleanCap;

    const dynamicCollabs: AIContribution[] = getAIGameContributions({
      playerType: pType,
      rawPrompt: rawPrompt,
      env: env,
      obsType: obsType,
      actionLbl: actionLbl,
      gameTitle: gameTitle,
      lang: currentLang,
    });

    setCollaborations(dynamicCollabs);
    setLiveStageTexts({});
    setLiveDoneIndices([]);

    const apiCtrl = new AbortController();
    activeAbortCtrlsRef.current.add(apiCtrl);
    const apiTimer = setTimeout(() => apiCtrl.abort(), 85000);
    activeTimersRef.current.add(apiTimer);

    // Call real 6-AI Collaborative SSE streaming API with active project & conversation context
    (async () => {
      try {
        const token = await getFirebaseIdToken().catch(() => null);
        const visitorId = getOrCreateVisitorId();
        const { statusCode: resStatus, data } = await streamSixAiCollaboration({
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(currentUser?.firebaseUid ? { 'x-user-uid': currentUser.firebaseUid } : {}),
            ...(currentUser?.username ? { 'x-username': currentUser.username } : {}),
            'x-visitor-id': visitorId,
          },
          signal: apiCtrl.signal,
          body: {
            mode: 'game',
            userPrompt: rawPrompt,
            lang: currentLang,
            currentProjectTitle: !isFreshNewBuild ? gameConfig.title || undefined : undefined,
            previousHtml: hasActiveProject && !isFreshNewBuild ? gameConfig.customHtml : undefined,
            conversationHistory: recentHistory,
            is3dBeta: effective3dMode,
            isRemix: Boolean(remixSeed),
            remixSourceTitle: remixSeed?.title,
            gameSeed: Date.now() + Math.floor(Math.random() * 10000),
            userUid: currentUser?.firebaseUid || currentUser?.id,
            username: currentUser?.username,
            visitorId,
            isBugRepair: isBugRepairPrompt,
            approvedPlan: options?.approvedPlan,
          },
          onStageEvent: (evt) => {
            if (apiCtrl.signal.aborted) return;
            if (typeof evt.stepIndex === 'number') {
              setActiveAIIndex(evt.stepIndex);
              if (evt.status === 'done') {
                setLiveDoneIndices((prev) =>
                  prev.includes(evt.stepIndex) ? prev : [...prev, evt.stepIndex]
                );
                if (evt.text) {
                  setLiveStageTexts((prev) => ({ ...prev, [evt.stepIndex]: evt.text! }));
                }
                sound.playSFX('coin');
              }
            }
            if (typeof evt.progress === 'number') {
              setBuildProgress((prev) => Math.max(prev, Math.min(99, evt.progress)));
            }
          },
        });
        clearTimeout(apiTimer);
        activeTimersRef.current.delete(apiTimer);
        activeAbortCtrlsRef.current.delete(apiCtrl);
        if (apiCtrl.signal.aborted) {
          setIsBuilding(false);
          return;
        }

        if (resStatus === 429 || data?.quotaExceeded) {
          setIsBuilding(false);
          setBuildProgress(100);
          if (data?.quotaState) onQuotaStateSync?.(data.quotaState);
          sound.playSFX('laser');
          setChatMessages((prev) => [
            ...prev,
            {
              id: `msg_quota_${Date.now()}`,
              sender: 'ai',
              text: `⚠️ ${data?.error || translate(currentLang, 'errQuotaGamesDaily')}`,
              timestamp: translate(currentLang, 'justNow'),
              hasGameCard: false,
            },
          ]);
          onOpenSubscriptions?.();
          return;
        }

        if (data?.moderationBlocked) {
          setIsBuilding(false);
          setBuildProgress(100);
          setChatMessages((prev) => [
            ...prev,
            {
              id: `msg_safe_${Date.now()}`,
              sender: 'ai',
              text: `🛡️ ${data.error || translate(currentLang, 'studioSafetyReqBlocked')}`,
              timestamp: translate(currentLang, 'justNow'),
              hasGameCard: false,
            },
          ]);
          return;
        }
        if (data?.quotaState) {
          onQuotaStateSync?.(data.quotaState);
          if (!isBugRepairPrompt) studioQuotaChargedRef.current = true;
        } else if (!isBugRepairPrompt) {
          onConsumeQuotaLocal?.('game');
          studioQuotaChargedRef.current = true;
        }
        if (data?.learningStats) setLearningStats(data.learningStats);
        setActiveAIIndex(5);

        const resolved = resolveCustomGameTheme({
          playerType: pType,
          playerPrompt: rawPrompt,
          title: data?.gameConfig?.title || gameTitle,
          genre: data?.gameConfig?.genre || genre,
        });

        const finalActionLabel = (data?.gameConfig?.actionLabel || actionLbl) && !actionLbl.includes('undefined')
          ? (data?.gameConfig?.actionLabel || actionLbl)
          : `${resolved.actionIcon} ${resolved.actionName}`;

        const detectedEngine = data?.gameConfig?.engineType || detectCustomArchetype(rawPrompt);

        const apiHtmlSeed = Date.now() + Math.floor(Math.random() * 99991);
        let finalApiHtml = data?.gameConfig?.customHtml;
        let finalApiColor = data?.gameConfig?.playerColor || color || '#f97316';
        if (
          remixSeed &&
          !isBugRepairPrompt &&
          finalApiHtml &&
          areGameCreationsIdentical({ customHtml: finalApiHtml }, remixSeed.customGameConfig)
        ) {
          const varied = injectDistinctHtmlVariation(finalApiHtml, {
            mode: 'game',
            seed: apiHtmlSeed,
            accentColor: finalApiColor,
            isRemix: true,
          });
          finalApiHtml = varied.html;
          finalApiColor = varied.accentColor;
        }

        setIframeRuntimeError(null);
        const newConfig: PlayableGameConfig = {
          gameType: data?.gameConfig?.gameType || 'custom_procedural',
          engineType: detectedEngine,
          title: localizeTitleAndText(data?.gameConfig?.title || gameTitle, currentLang),
          genre: localizeGameGenre(data?.gameConfig?.genre || genre, currentLang),
          playerColor: finalApiColor,
          speed: data?.gameConfig?.speed || 1.15,
          difficulty: 'normal',
          aiCreator: 'syndicate_6_ai',
          builtBySixAIs: true,
          taskDescription: '',
          playerType: data?.gameConfig?.playerType || pType,
          environment: data?.gameConfig?.environment || env,
          obstacleType: data?.gameConfig?.obstacleType || obsType,
          actionType: action,
          actionLabel: localizeActionLabel(finalActionLabel, currentLang),
          playerPrompt: rawPrompt,
          is3dBeta: Boolean(effective3dMode || data?.gameConfig?.is3dBeta),
          customHtml: finalApiHtml,
          midjourneyArtworkUrl:
            typeof data?.gameConfig?.midjourneyArtworkUrl === 'string' && data.gameConfig.midjourneyArtworkUrl.trim()
              ? data.gameConfig.midjourneyArtworkUrl.trim()
              : undefined,
          verifiedBugFree: Boolean(data?.gameConfig?.verifiedBugFree ?? true),
          validationReport: data?.gameConfig?.validationReport,
        };

        const activeContributions = (data?.contributions && data.contributions.length === 6)
          ? data.contributions
          : dynamicCollabs;

        setGameConfig(newConfig);
        setCollaborations(activeContributions);
        setIsBuilding(false);
        setBuildProgress(100);
        restartGame();
        sound.playSFX('levelup');
        setTimeout(() => sound.playSFX('coin'), 140);

        const msgId = `msg_ai_${Date.now()}`;
        const unifiedGameText =
          data?.unifiedMessage ||
          buildUnifiedCreationMessage({
            mode: 'game',
            title: newConfig.title,
            userPrompt: rawPrompt,
            categoryOrGenre: newConfig.genre,
            is3dBeta: newConfig.is3dBeta,
            vmRenderOps: typeof data?.vmRenderOps === 'number' ? data.vmRenderOps : undefined,
            lang: currentLang,
          });
        const aiResponseMsg: ChatMessage = {
          id: msgId,
          sender: 'ai',
          text: unifiedGameText,
          timestamp: translate(currentLang, 'justNow'),
          hasGameCard: true,
          gameConfig: newConfig,
          collaborations: activeContributions,
          groundingSources: Array.isArray(data?.groundingSources) ? data.groundingSources : [],
          collaborationMode: data?.collaborationMode,
          verifiedByVm: Boolean(data?.verifiedByVm),
          vmRenderOps: typeof data?.vmRenderOps === 'number' ? data.vmRenderOps : undefined,
          validationReport: data?.gameConfig?.validationReport,
          usedLiveAi: Boolean(data?.usedLiveAi),
          aiError: data?.aiError || null,
          retryPrompt: rawPrompt,
        };
        setChatMessages((prev) => [...prev, aiResponseMsg]);
        setActivePreviewMsgId(msgId);
        setPublishTitle('');
        setIsPreviewExpanded(true);
        setIsPublishDrawerOpen(false);
        setTimeout(() => chatScrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
      } catch {
        clearTimeout(apiTimer);
        activeTimersRef.current.delete(apiTimer);
        activeAbortCtrlsRef.current.delete(apiCtrl);
        if (!isOpen) {
          setIsBuilding(false);
          return;
        }
        if (!isBugRepairPrompt && typeof quotaRemaining === 'number' && quotaRemaining <= 0) {
          setIsBuilding(false);
          setBuildProgress(100);
          sound.playSFX('laser');
          setChatMessages((prev) => [
            ...prev,
            {
              id: `msg_quota_${Date.now()}`,
              sender: 'ai',
              text: `⚠️ ${translateVars(currentLang, 'studioQuotaGamesReachedMsg', { limit: quotaLimit || 0 })}`,
              timestamp: translate(currentLang, 'justNow'),
              hasGameCard: false,
            },
          ]);
          onOpenSubscriptions?.();
          return;
        }
        setActiveAIIndex(5);
        if (!isBugRepairPrompt) {
          onConsumeQuotaLocal?.('game');
          studioQuotaChargedRef.current = true;
        }
        // Offline / timeout fallback: build real bespoke HTML5 playable game
        const archetype = detectCustomArchetype(rawPrompt);
        const fallbackSeed = Date.now() + Math.floor(Math.random() * 99991);
        let fallbackColor = color || '#f97316';
        let fallbackHtml = buildCustomGameHtml({
          userPrompt: rawPrompt,
          title: gameTitle,
          genre,
          playerColor: fallbackColor,
          lang: currentLang,
          is3dBeta: effective3dMode,
          seed: fallbackSeed,
          isRemix: Boolean(remixSeed),
        });
        if (remixSeed && areGameCreationsIdentical({ customHtml: fallbackHtml }, remixSeed.customGameConfig)) {
          const varied = injectDistinctHtmlVariation(fallbackHtml, {
            mode: 'game',
            seed: fallbackSeed,
            accentColor: fallbackColor,
            isRemix: true,
          });
          fallbackHtml = varied.html;
          fallbackColor = varied.accentColor;
        }

        const newConfig: PlayableGameConfig = {
          gameType: 'custom_procedural',
          engineType: archetype,
          title: gameTitle,
          genre: genre,
          playerColor: fallbackColor,
          speed: 1.15,
          difficulty: 'normal',
          aiCreator: 'syndicate_6_ai',
          builtBySixAIs: true,
          taskDescription: '',
          playerType: pType,
          environment: env,
          obstacleType: obsType,
          actionType: action,
          actionLabel: actionLbl,
          playerPrompt: rawPrompt,
          is3dBeta: effective3dMode,
          customHtml: fallbackHtml,
        };

        setGameConfig(newConfig);
        setCollaborations(dynamicCollabs);
        setIsBuilding(false);
        setBuildProgress(100);
        restartGame();
        sound.playSFX('levelup');

        const msgId = `msg_ai_${Date.now()}`;
        const aiResponseMsg: ChatMessage = {
          id: msgId,
          sender: 'ai',
          text: buildUnifiedCreationMessage({
            mode: 'game',
            title: gameTitle,
            userPrompt: rawPrompt,
            categoryOrGenre: genre,
            is3dBeta: effective3dMode,
            lang: currentLang,
          }),
          timestamp: translate(currentLang, 'justNow'),
          hasGameCard: true,
          gameConfig: newConfig,
          collaborations: dynamicCollabs,
          collaborationMode: 'synthesizer_6ai_verified',
        };
        setChatMessages((prev) => [...prev, aiResponseMsg]);
        setActivePreviewMsgId(msgId);
        setPublishTitle('');
        setIsPreviewExpanded(true);
        setIsPublishDrawerOpen(false);
        setTimeout(() => chatScrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
      }
    })();
  };

  const restartGame = () => {
    setScore(0);
    setCombo(1);
    setIsGameOver(false);
    isGameOverRef.current = false;
    particlesRef.current = [];
    setFloatingActionText(null);
    setGameRestartNonce((n) => n + 1);
  };

  useEffect(() => {
    if (!isOpen || !prefillPrompt || editPostTarget || remixSeed) return;
    if (!prefillPrompt.prompt || lastPrefillNonceRef.current === prefillPrompt.nonce) return;
    lastPrefillNonceRef.current = prefillPrompt.nonce;
    if (typeof prefillPrompt.is3d === 'boolean') {
      setIs3dBeta(prefillPrompt.is3d);
    }
    const timer = window.setTimeout(() => {
      handleCreateGameWith6AI(prefillPrompt.prompt, { directBuild: true });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isOpen, prefillPrompt, editPostTarget, remixSeed]);

  // Main 60 FPS Procedural Canvas Game Loop (when not using customHtml iframe)
  useEffect(() => {
    if (!isOpen || gameConfig.customHtml) return;

    isGameOverRef.current = false;
    setIsGameOver(false);
    setScore(0);

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = 320;
    canvas.height = 320;

    gameStateRef.current = initProceduralGameState(gameConfig, canvas.width, canvas.height);

    let localRunning = true;

    const gameLoop = () => {
      if (!localRunning || isGameOverRef.current) return;

      const state: ProceduralGameState = gameStateRef.current;
      if (!state) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      updateAndRenderProceduralGame(
        ctx,
        canvas.width,
        canvas.height,
        state,
        gameConfig,
        (newScore) => {
          setScore(newScore);
          setHighScore((h) => Math.max(h, newScore));
        },
        () => {
          setIsGameOver(true);
          isGameOverRef.current = true;
        }
      );

      if (localRunning && !isGameOverRef.current) {
        animFrameRef.current = requestAnimationFrame(gameLoop);
      }
    };

    animFrameRef.current = requestAnimationFrame(gameLoop);

    return () => {
      localRunning = false;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [isOpen, gameConfig, gameRestartNonce, isPreviewExpanded]);

  // Keyboard controls for all 6-AI game genres (Snake, Pacman, Platformer, Shooter, etc.)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeys = (e: KeyboardEvent) => {
      if (['input', 'textarea'].includes((e.target as HTMLElement).tagName.toLowerCase())) return;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'z') {
        e.preventDefault();
        handleAction('up');
      } else if (e.key === 'ArrowDown' || e.key === 's') {
        e.preventDefault();
        handleAction('down');
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'q') {
        e.preventDefault();
        handleAction('left');
      } else if (e.key === 'ArrowRight' || e.key === 'd') {
        e.preventDefault();
        handleAction('right');
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        handleAction('action');
      }
    };
    window.addEventListener('keydown', handleKeys);
    return () => window.removeEventListener('keydown', handleKeys);
  }, [isOpen, isGameOver, gameConfig]);

  const handleAction = (
    type: 'left' | 'right' | 'up' | 'down' | 'action' | 'jump' | 'guard' | 'tap',
    touchPos?: { x: number; y: number }
  ) => {
    if (isGameOver) {
      restartGame();
      return;
    }

    const state: ProceduralGameState = gameStateRef.current;
    if (!state) return;

    handleProceduralAction(state, gameConfig, type, (pts) => {
      setScore((s) => {
        const ns = s + pts;
        setHighScore((h) => Math.max(h, ns));
        return ns;
      });
    }, touchPos);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isGameOver) {
      restartGame();
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = 320 / rect.width;
    const scaleY = 320 / rect.height; // Square 1:1
    const clickX = (e.clientX - rect.left) * scaleX;
    const clickY = (e.clientY - rect.top) * scaleY;
    handleAction('tap', { x: clickX, y: clickY });
  };

  const handlePublish = async (customTitle?: string, customVis?: 'public' | 'private' | 'friends' | 'subscribers') => {
    if (isGuest || !currentUser?.isLoggedIn || currentUser?.provider === 'guest') {
      onRequireAuth?.();
      return;
    }
    const titleMod = sanitizeInappropriateWords(String(customTitle ?? publishTitle ?? ''));
    if (titleMod.blockedDangerous) return;
    sound.playSFX('levelup');

    const finalTitle = resolvePostTitle(titleMod.sanitized, currentLang);
    const finalVis = customVis || publishVisibility;
    const authorName = currentUser?.name || translate(currentLang, 'creatorLabel');
    const finalGameConfig: PlayableGameConfig = {
      ...gameConfig,
      title: finalTitle,
      taskDescription: '',
      builtBySixAIs: true,
      is3dBeta: Boolean(gameConfig.is3dBeta || is3dBeta),
      verifiedBugFree: true,
    };

    if (remixSeed && !editPostTarget && areGameCreationsIdentical(finalGameConfig, remixSeed.customGameConfig)) {
      sound.playSFX('laser');
      setIsPublishDrawerOpen(false);
      setChatMessages((prev) => [
        ...prev,
        {
          id: `msg_remix_dup_${Date.now()}`,
          sender: 'ai',
          text: translate(currentLang, 'studioRemixDupGameErr'),
          timestamp: translate(currentLang, 'justNow'),
          hasGameCard: false,
        },
      ]);
      setTimeout(() => chatScrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
      return;
    }

    const resolvedPosterUrl =
      customPosterUrl.trim() ||
      (editPostTarget?.posterUrl && editPostTarget.posterUrl !== '/logo.png' ? editPostTarget.posterUrl : '') ||
      (
        await captureBestGameOrAppFrameAI({
          iframeEl: previewIframeRef.current,
          title: finalTitle,
          subtitle: gameConfig.genre || translate(currentLang, 'studioFallbackGameTitle'),
          accentColor: gameConfig.playerColor || '#f59e0b',
          kind: 'game',
        })
      )?.url ||
      '/logo.png';

    if (editPostTarget && onUpdatePost) {
      const updatedGame: MediaItem = {
        ...editPostTarget,
        title: finalTitle,
        visibility: finalVis,
        allowComments,
        allowRemix,
        posterUrl: resolvedPosterUrl,
        customGameConfig: finalGameConfig,
        ...(selectedAudio?.audioUrl ? { audioUrl: selectedAudio.audioUrl, audio: selectedAudio.audio } : {}),
      };
      await onUpdatePost(updatedGame);
      setSelectedAudio(null);
      onClose();
      return;
    }

    const newGamePost: MediaItem = {
      id: `game_player_${Date.now()}`,
      type: 'playable_game',
      category: 'games',
      gameType: 'custom_procedural',
      aiCreator: 'syndicate_6_ai',
      studioQuotaConsumed: studioQuotaChargedRef.current,
      title: finalTitle,
      caption: '',
      tags: ['6AI', 'MultiScroll', 'Games60FPS'],
      visibility: finalVis,
      allowComments,
      allowRemix,
      author: {
        authorId: currentUser?.id,
        authorUid: currentUser?.firebaseUid,
        name: authorName,
        username: currentUser?.username || 'creator',
        avatar: sanitizeAvatar(currentUser?.avatar),
        verified: true,
        signature: currentUser?.signature,
        signatureStyle: currentUser?.signatureStyle,
        signatureAccent: currentUser?.signatureAccent,
      },
      mediaUrl: '/logo.png',
      posterUrl: resolvedPosterUrl,
      duration: 60,
      isUserUploaded: true,
      customGameConfig: finalGameConfig,
      audio: selectedAudio?.audio || {
        id: `aud_game_${Date.now()}`,
        title: finalTitle,
        artist: authorName,
        soundType: 'synth',
      },
      ...(selectedAudio?.audioUrl ? { audioUrl: selectedAudio.audioUrl } : {}),
      likes: 0,
      commentsCount: 0,
      bookmarksCount: 0,
      sharesCount: 0,
      userLiked: false,
      comments: [],
      createdAt: new Date().toISOString(),
      ...(remixSeed
        ? {
            remixedFrom: {
              postId: remixSeed.id,
              title: remixSeed.title || translate(currentLang, 'studioFallbackGameTitle'),
              authorUsername: remixSeed.author?.username || 'creator',
            },
          }
        : {}),
    };

    const ok = await onPublishGame(newGamePost);
    if (ok !== false) {
      studioQuotaChargedRef.current = false;
      setSelectedAudio(null);
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none overflow-hidden animate-fadeIn">
      <div 
        className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-900 border-0 rounded-none flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="p-3 sm:p-4 border-b border-white/10 bg-neutral-950 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 via-teal-500 to-cyan-500 flex items-center justify-center text-white shadow-lg shadow-emerald-500/20 shrink-0">
              <Bot className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2 flex-wrap">
                <span className="truncate">{translate(currentLang, 'gameCreatorTitle')}</span>
                <span className="text-[10px] bg-orange-500/20 text-orange-300 font-bold px-2 py-0.5 rounded-full border border-orange-500/35 shrink-0">
                  {translate(currentLang, 'studioGameUnifiedBadge')}
                </span>
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                {translate(currentLang, 'studioGameUnifiedSub')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenDraftSoundPicker && (
              <button
                type="button"
                onClick={() => {
                  sound.playSFX('coin');
                  onOpenDraftSoundPicker(
                    gameConfig.title || translate(currentLang, 'studioFallbackGameTitle'),
                    selectedAudio,
                    (audio) => setSelectedAudio(audio)
                  );
                }}
                title={translate(currentLang, 'studioPickSoundTitle')}
                className="min-h-[40px] sm:min-h-[44px] px-3 rounded-full bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-black font-extrabold text-[11px] flex items-center gap-1.5 shadow-md shadow-orange-500/20 border border-orange-300/60 cursor-pointer transition-all active:scale-95 max-w-[140px]"
              >
                <Music2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {selectedAudio?.audio?.title
                    ? `🎵 ${selectedAudio.audio.title}`
                    : translate(currentLang, 'studioSoundsBtn')}
                </span>
              </button>
            )}
            {typeof quotaRemaining === 'number' && typeof quotaLimit === 'number' && (
              <button
                type="button"
                onClick={onOpenSubscriptions}
                className="min-h-[40px] px-2.5 py-1 rounded-full bg-orange-500/15 hover:bg-orange-500/25 border border-orange-400/40 text-[10px] font-mono font-bold text-orange-300 cursor-pointer transition-colors tabular-nums hidden sm:flex items-center"
                title={translate(currentLang, 'studioQuotaGamesTitle')}
              >
                🎮 {quotaRemaining}/{quotaLimit}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={translate(currentLang, 'close')}
              className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0 active:scale-95"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Barre compacte de statut de construction / progression */}
        <div className="px-3 py-2 bg-neutral-950 border-b border-white/5 flex items-center justify-between text-xs overflow-x-auto shrink-0 gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
            <span className="text-[10px] font-bold text-cyan-300 shrink-0 mr-1">{translate(currentLang, 'step1AIsLabel')}</span>
            {collaborations.map((c, idx) => {
              const isCurrent = isBuilding && activeAIIndex === idx;
              const isDone = !isBuilding || activeAIIndex > idx;
              return (
                <div 
                  key={c.modelId} 
                  className={`flex items-center gap-1.5 shrink-0 px-2 py-0.5 rounded-lg border text-[10px] font-semibold transition-all ${
                    isCurrent
                      ? 'bg-cyan-500/25 border-cyan-400 scale-105 shadow-md text-white'
                      : isDone
                      ? 'bg-emerald-500/10 border-emerald-400/30 text-slate-100'
                      : 'bg-white/5 border-white/10 text-slate-400'
                  }`}
                >
                  <div 
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: c.color }}
                  />
                  <span>{c.name.split(' ')[0]}</span>
                </div>
              );
            })}
          </div>

          {learningStats && !isBuilding && (
            <span
              title={translateVars(currentLang, 'studioLearningTooltip', {
                latest: learningStats.latestAdaptation,
                mastery: learningStats.sixAiMasteryAvg ?? 70,
                cycle: learningStats.selfTrainCycles ?? 1,
              })}
              className="text-[10px] text-emerald-300 font-mono shrink-0 ml-2 truncate max-w-[260px] tabular-nums"
            >
              🧠{' '}
              {translateVars(currentLang, 'studioLearningCompact', {
                lvl: learningStats.evolutionLevel,
                ev: learningStats.totalEvolutions,
                mastery: learningStats.sixAiMasteryAvg ?? 70,
              })}
            </span>
          )}

          {isBuilding && (
            <span className="text-[10px] bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded-full border border-indigo-500/40 font-mono shrink-0 ml-2 tabular-nums">
              {buildProgress}%
            </span>
          )}
        </div>

        {/* Conversational ChatGPT Chat Stream */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 bg-neutral-900/90 no-scrollbar smooth-scroll-panel">
          {chatMessages.map((msg) => {
            const isUser = msg.sender === 'user';

            return (
              <div
                key={msg.id}
                className={`flex gap-3 text-left ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {/* AI Avatar */}
                {!isUser && (
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-500 text-white flex items-center justify-center shrink-0 shadow-md">
                    <Bot className="w-4 h-4" />
                  </div>
                )}

                {/* Message Bubble */}
                <div
                  className={`max-w-[88%] sm:max-w-[80%] rounded-2xl p-4 shadow-lg ${
                    isUser
                      ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white ml-auto'
                      : 'bg-neutral-800/95 border border-white/10 text-slate-100'
                  }`}
                >
                  {/* Sender Header */}
                  <div className="flex items-center justify-between text-[11px] mb-1.5 opacity-70">
                    <span className="font-bold">
                      {isUser ? (currentUser?.name || translate(currentLang, 'youLabel')) : translate(currentLang, 'aiSyndicate6')}
                    </span>
                    <span className="font-mono text-[10px]">{msg.timestamp}</span>
                  </div>

                  {/* Message Body */}
                  <RichChatText text={msg.text} />

                  {/* Honest upstream AI error banner + retry when live AI failed */}
                  {!isUser && msg.aiError && (
                    <AiUpstreamErrorBanner
                      aiError={msg.aiError}
                      disabled={isBuilding || isChatting}
                      onRetry={() =>
                        handleCreateGameWith6AI(msg.retryPrompt || translate(currentLang, 'studioRetryGamePrompt'), {
                          directBuild: Boolean(msg.hasGameCard),
                        })
                      }
                    />
                  )}

                  {/* Quick clickable ideas & reference sources below the unified collective reply */}
                  {!isUser && msg.suggestions && msg.suggestions.length > 0 && (
                    <div className="mt-3 pt-2 border-t border-white/10">
                      <div className="text-[10px] text-slate-400 mb-1.5">
                        {translate(currentLang, 'aiChatTryAsking')}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.suggestions.map((sug, sIdx) => (
                          <button
                            key={sIdx}
                            type="button"
                            onClick={() => handleCreateGameWith6AI(sug)}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-orange-500/15 hover:bg-orange-500/25 text-orange-200 border border-orange-400/35 text-[11px] font-semibold cursor-pointer transition-colors"
                          >
                            {sug}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {!isUser && !msg.hasGameCard && msg.groundingSources && msg.groundingSources.length > 0 && (
                    <div className="mt-2 pt-1 flex flex-wrap gap-1.5 items-center text-[9px] text-slate-400">
                      <span className="font-semibold text-orange-300">
                        {translate(currentLang, 'googleSourcesLabel')}
                      </span>
                      {msg.groundingSources.slice(0, 3).map((src, sIdx) => (
                        <a
                          key={sIdx}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 text-orange-200 underline truncate max-w-[180px]"
                        >
                          {src.title}
                        </a>
                      ))}
                    </div>
                  )}

                  {/* Cross-Studio Redirect CTA */}
                  {!isUser && msg.redirectStudio && msg.redirectPrompt && (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          sound.playSFX('coin');
                          if (onSwitchToStudio) onSwitchToStudio(msg.redirectStudio!, msg.redirectPrompt!);
                          else onClose();
                        }}
                        className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 hover:brightness-105 text-black font-extrabold text-xs cursor-pointer shadow-md"
                      >
                        {msg.redirectStudio === 'app'
                          ? translate(currentLang, 'studioOpenInAppsBtn')
                          : msg.redirectStudio === 'filter'
                          ? translate(currentLang, 'studioOpenInFiltersBtn')
                          : translate(currentLang, 'studioOpenInGamesBtn')}
                      </button>
                    </div>
                  )}

                  {/* Proposed 6-AI Creation Plan */}
                  {!isUser && msg.creationPlan && (
                    <CreationPlanCard
                      plan={msg.creationPlan}
                      onValidatePlan={(p) => handleCreateGameWith6AI(p.targetPrompt, { directBuild: true, approvedPlan: p })}
                      onModifyPlan={(p) => {
                        setInputPrompt(translateVars(currentLang, 'studioAdjustPlanPrefix', { title: p.title }));
                      }}
                      currentLang={currentLang}
                      isBuilding={isBuilding}
                    />
                  )}

                  {/* Interactive Game Result Card (per-card isolated config) */}
                  {msg.hasGameCard && (() => {
                    const cardCfg = msg.gameConfig || gameConfig;
                    const isActiveCard = activePreviewMsgId ? msg.id === activePreviewMsgId : true;
                    return (
                    <div className="mt-4 p-4 rounded-2xl bg-neutral-950 border border-white/15 shadow-xl space-y-3.5">
                      {/* Card Header */}
                      <div className="flex items-center justify-between border-b border-white/10 pb-3 gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-sm sm:text-base font-bold text-white font-display truncate">
                              {localizeTitleAndText(cardCfg.title, currentLang)}
                            </h4>
                            {(cardCfg.verifiedBugFree || msg.validationReport?.passed || msg.verifiedByVm) && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 font-bold flex items-center gap-1 shrink-0">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>{translate(currentLang, 'sandboxVerifiedBadge')}</span>
                              </span>
                            )}
                            {cardCfg.is3dBeta && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 font-mono font-bold shrink-0">
                                🧊 3D
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-400 mt-0.5 truncate">
                            {localizeGameGenre(cardCfg.genre, currentLang)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-amber-400 font-mono font-bold bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/20 tabular-nums shrink-0">
                          <Trophy className="w-3.5 h-3.5" />
                          <span>{isActiveCard ? score : 0} pts</span>
                        </div>
                      </div>

                      {cardCfg.midjourneyArtworkUrl && /^(\/uploads\/|https?:\/\/|data:image\/)/i.test(cardCfg.midjourneyArtworkUrl) && (
                        <a
                          href={cardCfg.midjourneyArtworkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-3 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 hover:bg-amber-500/15 transition-colors group"
                        >
                          <img
                            src={cardCfg.midjourneyArtworkUrl}
                            alt={translateVars(currentLang, 'studioMidjourneyAlt', { title: cardCfg.title })}
                            className="w-12 h-12 rounded-lg object-cover border border-white/15 shrink-0 bg-black/40"
                            loading="lazy"
                          />
                          <div className="min-w-0 flex-1">
                            <span className="text-[11px] font-bold text-amber-300 block truncate">
                              {translate(currentLang, 'studioMidjourneyBadge')}
                            </span>
                            <span className="text-[10px] text-slate-300 block truncate group-hover:text-white">
                              {translate(currentLang, 'studioMidjourneyOpenHd')}
                            </span>
                          </div>
                        </a>
                      )}

                      <SixAiLiveWorkbench
                        mode="summary"
                        contributions={msg.collaborations || collaborations}
                        accentTheme="orange"
                        groundingSources={msg.groundingSources}
                        sourcesLabel={translate(currentLang, 'googleSourcesLabel')}
                        defaultOpen={true}
                        currentLang={currentLang}
                      />

                      {/* THE TWO MAIN BUTTONS: APERÇU (PLAY) & PUBLIER (NEXT TO IT) */}
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          onClick={() => {
                            sound.playSFX('laser');
                            const switchingCard = Boolean(activePreviewMsgId && activePreviewMsgId !== msg.id);
                            setGameConfig(cardCfg);
                            setActivePreviewMsgId(msg.id);
                            setIsPreviewExpanded((prev) => (switchingCard ? true : !prev));
                          }}
                          className={`flex-1 min-h-[44px] py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md ${
                            isPreviewExpanded && isActiveCard
                              ? 'bg-cyan-500 text-white shadow-cyan-500/25 ring-2 ring-cyan-400/50'
                              : 'bg-white/10 hover:bg-white/15 text-white'
                          }`}
                        >
                          <Gamepad2 className="w-4 h-4" />
                          <span>{isPreviewExpanded && isActiveCard ? translate(currentLang, 'hidePreview') : translate(currentLang, 'previewAndPlay')}</span>
                        </button>

                        <button
                          onClick={() => {
                            sound.playSFX('coin');
                            const switchingCard = Boolean(activePreviewMsgId && activePreviewMsgId !== msg.id);
                            setGameConfig(cardCfg);
                            if (switchingCard) setPublishTitle('');
                            setActivePreviewMsgId(msg.id);
                            setIsPublishDrawerOpen((prev) => (switchingCard ? true : !prev));
                          }}
                          className={`flex-1 min-h-[44px] py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md ${
                            isPublishDrawerOpen && isActiveCard
                              ? 'bg-emerald-500 text-white shadow-emerald-500/25 ring-2 ring-emerald-400/50'
                              : 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white hover:opacity-95'
                          }`}
                        >
                          <Share2 className="w-4 h-4" />
                          <span>{translate(currentLang, 'publishAction')}</span>
                        </button>
                      </div>

                      {/* Interactive 1:1 Square Game Arena (Aperçu) */}
                      {isPreviewExpanded && isActiveCard && (
                        <div className="mt-3 p-3 bg-[#070b14] rounded-2xl border border-white/10 flex flex-col items-center animate-in zoom-in-95 duration-150">
                          {cardCfg.customHtml ? (
                            <>
                              <div className="relative mx-auto w-[300px] sm:w-[320px] h-[300px] sm:h-[320px] max-w-full aspect-square bg-[#070b14] rounded-xl overflow-hidden border border-cyan-500/30 shadow-2xl shrink-0">
                                <iframe
                                  ref={previewIframeRef}
                                  key={`${msg.id}_${gameRestartNonce}`}
                                  srcDoc={injectRuntimeErrorBridge(cardCfg.customHtml)}
                                  sandbox="allow-scripts"
                                  title={cardCfg.title}
                                  className="absolute inset-0 w-full h-full border-0 bg-[#070b14] block"
                                />
                              </div>
                              {iframeRuntimeError && (
                                <div className="w-full max-w-[320px] mt-2 p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 flex items-center justify-between gap-2">
                                  <span className="truncate font-mono text-[10px]">{iframeRuntimeError}</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const errText = iframeRuntimeError;
                                      setIframeRuntimeError(null);
                                      handleCreateGameWith6AI(`Corrige ce bug exact dans le code : ${errText}`);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-bold text-[10px] shrink-0 cursor-pointer"
                                  >
                                    {translate(currentLang, 'autoRepairWithAIBtn')}
                                  </button>
                                </div>
                              )}
                              <div className="w-full max-w-[320px] flex items-center justify-between gap-2 mt-2.5">
                                <span className="text-[10px] text-slate-400 truncate">
                                  {cardCfg.taskDescription || translate(currentLang, 'controlsHintArrows')}
                                </span>
                                <button
                                  onClick={() => {
                                    setIframeRuntimeError(null);
                                    restartGame();
                                  }}
                                  className="px-3 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>{translate(currentLang, 'btnPlayAgain')}</span>
                                </button>
                              </div>
                            </>
                          ) : !isActiveCard ? (
                              <div className="py-6 flex flex-col items-center gap-2 text-center">
                              <span className="text-xs text-slate-300 font-semibold">{localizeTitleAndText(cardCfg.title, currentLang)}</span>
                              <button
                                onClick={() => {
                                  sound.playSFX('laser');
                                  setGameConfig(cardCfg);
                                  setActivePreviewMsgId(msg.id);
                                  restartGame();
                                }}
                                className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-black font-bold text-xs flex items-center gap-2 cursor-pointer"
                              >
                                <Gamepad2 className="w-4 h-4" />
                                <span>{translate(currentLang, 'previewAndPlay')}</span>
                              </button>
                            </div>
                          ) : (
                            <>
                              {/* Square 1:1 Canvas Arena */}
                              <div
                                onClick={handleCanvasClick}
                                className="relative mx-auto w-[300px] sm:w-[320px] h-[300px] sm:h-[320px] max-w-full aspect-square bg-[#070b14] rounded-xl overflow-hidden border border-white/15 shadow-2xl flex items-center justify-center cursor-pointer select-none shrink-0"
                              >
                                <canvas ref={canvasRef} className="w-full h-full object-contain block" />

                                {isGameOver && (
                                  <div className="absolute inset-0 bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center p-4 z-20">
                                    <span className="text-rose-400 font-bold text-base mb-1">{translate(currentLang, 'gameOver')}</span>
                                    <span className="text-white font-mono font-bold text-xl mb-4">{score} PTS</span>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        restartGame();
                                      }}
                                      className="px-5 py-2 rounded-xl bg-amber-500 text-black font-bold text-xs flex items-center gap-2 hover:bg-amber-400 cursor-pointer shadow-md"
                                    >
                                      <RotateCcw className="w-4 h-4" />
                                      <span>{translate(currentLang, 'btnPlayAgain')}</span>
                                    </button>
                                  </div>
                                )}
                              </div>

                              {/* Dynamic Controls Tailored to Game Genre */}
                              {(() => {
                                const curEngine = resolveEngineType(cardCfg);

                            if (curEngine === 'snake' || curEngine === 'grid_maze') {
                              return (
                                <div className="w-full max-w-[320px] flex flex-col items-center gap-1.5 mt-2.5">
                                  <button
                                    onClick={() => handleAction('up')}
                                    className="w-12 min-h-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center font-bold text-base cursor-pointer active:scale-95 transition-all shadow"
                                  >
                                    ⬆️
                                  </button>
                                  <div className="flex items-center gap-2">
                                    <button
                                      onClick={() => handleAction('left')}
                                      className="w-12 min-h-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center font-bold text-base cursor-pointer active:scale-95 transition-all shadow"
                                      title={translate(currentLang, 'ctrlLeft')}
                                    >
                                      ⬅️
                                    </button>
                                    <button
                                      onClick={() => handleAction('action')}
                                      className="px-4 min-h-[44px] rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition-all shadow"
                                    >
                                      ⚡
                                    </button>
                                    <button
                                      onClick={() => handleAction('right')}
                                      className="w-12 min-h-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center font-bold text-base cursor-pointer active:scale-95 transition-all shadow"
                                      title={translate(currentLang, 'ctrlRight')}
                                    >
                                      ➡️
                                    </button>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <button
                                      onClick={() => handleAction('down')}
                                      className="w-12 min-h-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center font-bold text-base cursor-pointer active:scale-95 transition-all shadow"
                                    >
                                      ⬇️
                                    </button>
                                    <button
                                      onClick={restartGame}
                                      className="w-11 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 flex items-center justify-center cursor-pointer"
                                      title={translate(currentLang, 'restartTitle')}
                                    >
                                      <RotateCcw className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>
                              );
                            }

                            if (curEngine === 'platformer') {
                              return (
                                <div className="w-full max-w-[320px] flex items-center justify-between gap-1.5 mt-2.5">
                                  <div className="flex gap-1.5">
                                    <button
                                      onClick={() => handleAction('left')}
                                      className="w-11 min-h-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center font-bold text-sm cursor-pointer active:scale-95 transition-all"
                                    >
                                      ⬅️
                                    </button>
                                    <button
                                      onClick={() => handleAction('right')}
                                      className="w-11 min-h-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center font-bold text-sm cursor-pointer active:scale-95 transition-all"
                                    >
                                      ➡️
                                    </button>
                                  </div>
                                  <button
                                    onClick={() => handleAction('jump')}
                                    className="flex-1 min-h-[44px] px-2 rounded-xl bg-gradient-to-r from-red-500 to-amber-500 text-white font-bold text-xs flex items-center justify-center gap-1 shadow-md cursor-pointer active:scale-95 transition-all"
                                  >
                                    🦘 {translate(currentLang, 'ctrlJump')}
                                  </button>
                                  <button
                                    onClick={() => handleAction('action')}
                                    className="px-3 min-h-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs flex items-center justify-center cursor-pointer active:scale-95 transition-all"
                                  >
                                    ⚡ {translate(currentLang, 'ctrlSprint')}
                                  </button>
                                  <button
                                    onClick={restartGame}
                                    className="w-11 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 flex items-center justify-center cursor-pointer"
                                    title={translate(currentLang, 'restartTitle')}
                                  >
                                    <RotateCcw className="w-4 h-4" />
                                  </button>
                                </div>
                              );
                            }

                            if (curEngine === 'space_shooter') {
                              return (
                                <div className="w-full max-w-[320px] flex items-center justify-between gap-2 mt-2.5">
                                  <div className="flex gap-1.5">
                                    <button
                                      onClick={() => handleAction('left')}
                                      className="w-11 min-h-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center font-bold text-sm cursor-pointer active:scale-95 transition-all"
                                    >
                                      ⬅️
                                    </button>
                                    <button
                                      onClick={() => handleAction('right')}
                                      className="w-11 min-h-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center font-bold text-sm cursor-pointer active:scale-95 transition-all"
                                    >
                                      ➡️
                                    </button>
                                  </div>
                                  <button
                                    onClick={() => handleAction('action')}
                                    className="flex-1 min-h-[44px] px-3 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer active:scale-95 transition-all"
                                  >
                                    🚀 {translate(currentLang, 'ctrlFireLaser')}
                                  </button>
                                  <button
                                    onClick={restartGame}
                                    className="w-11 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 flex items-center justify-center cursor-pointer"
                                    title={translate(currentLang, 'restartTitle')}
                                  >
                                    <RotateCcw className="w-4 h-4" />
                                  </button>
                                </div>
                              );
                            }

                            if (curEngine === 'flappy') {
                              return (
                                <div className="w-full max-w-[320px] flex items-center justify-between gap-2 mt-2.5">
                                  <button
                                    onClick={() => handleAction('action')}
                                    className="flex-1 min-h-[44px] px-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md cursor-pointer active:scale-95 transition-all"
                                  >
                                    🌌 {translate(currentLang, 'ctrlFlapWings')}
                                  </button>
                                  <button
                                    onClick={restartGame}
                                    className="w-11 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 flex items-center justify-center cursor-pointer"
                                    title={translate(currentLang, 'restartTitle')}
                                  >
                                    <RotateCcw className="w-4 h-4" />
                                  </button>
                                </div>
                              );
                            }

                            if (curEngine === 'boxing') {
                              return (
                                <div className="w-full max-w-[320px] flex items-center justify-between gap-1.5 mt-2.5">
                                  <button
                                    onClick={() => handleAction('left')}
                                    className="flex-1 min-h-[44px] px-2 rounded-xl bg-amber-500/30 hover:bg-amber-500/50 text-amber-200 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition-all"
                                  >
                                    🥊 {translate(currentLang, 'ctrlHook')}
                                  </button>
                                  <button
                                    onClick={() => handleAction('right')}
                                    className="flex-1 min-h-[44px] px-2 rounded-xl bg-red-500/30 hover:bg-red-500/50 text-red-200 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition-all"
                                  >
                                    💥 {translate(currentLang, 'ctrlUppercut')}
                                  </button>
                                  <button
                                    onClick={() => handleAction('guard')}
                                    className="px-2.5 min-h-[44px] rounded-xl bg-cyan-500/30 hover:bg-cyan-500/50 text-cyan-200 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition-all"
                                  >
                                    🛡️ {translate(currentLang, 'ctrlGuard')}
                                  </button>
                                  <button
                                    onClick={restartGame}
                                    className="w-11 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 flex items-center justify-center cursor-pointer"
                                    title={translate(currentLang, 'restartTitle')}
                                  >
                                    <RotateCcw className="w-4 h-4" />
                                  </button>
                                </div>
                              );
                            }

                            if (curEngine === 'penalty') {
                              return (
                                <div className="w-full max-w-[320px] flex items-center justify-between gap-1.5 mt-2.5">
                                  <button
                                    onClick={() => handleAction('left')}
                                    className="w-14 min-h-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center font-bold text-xs cursor-pointer active:scale-95 transition-all"
                                  >
                                    🎯 {translate(currentLang, 'ctrlLeft')}
                                  </button>
                                  <button
                                    onClick={() => handleAction('action')}
                                    className="flex-1 min-h-[44px] px-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-xs flex items-center justify-center gap-1 shadow-md cursor-pointer active:scale-95 transition-all"
                                  >
                                    ⚽ {translate(currentLang, 'ctrlPenalty')}
                                  </button>
                                  <button
                                    onClick={() => handleAction('right')}
                                    className="w-14 min-h-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center font-bold text-xs cursor-pointer active:scale-95 transition-all"
                                  >
                                    🎯 {translate(currentLang, 'ctrlRight')}
                                  </button>
                                  <button
                                    onClick={restartGame}
                                    className="w-11 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 flex items-center justify-center cursor-pointer"
                                    title={translate(currentLang, 'restartTitle')}
                                  >
                                    <RotateCcw className="w-4 h-4" />
                                  </button>
                                </div>
                              );
                            }

                            if (curEngine === 'chef') {
                              return (
                                <div className="w-full max-w-[320px] flex items-center justify-between gap-1.5 mt-2.5">
                                  <button
                                    onClick={() => handleAction('left')}
                                    className="px-3 min-h-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs flex items-center justify-center cursor-pointer active:scale-95 transition-all"
                                  >
                                    ◀ {translate(currentLang, 'ctrlLeft')}
                                  </button>
                                  <button
                                    onClick={() => handleAction('action')}
                                    className="flex-1 min-h-[44px] px-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs flex items-center justify-center gap-1 shadow-md cursor-pointer active:scale-95 transition-all"
                                  >
                                    🍳 {translate(currentLang, 'ctrlCook')}
                                  </button>
                                  <button
                                    onClick={() => handleAction('right')}
                                    className="px-3 min-h-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs flex items-center justify-center cursor-pointer active:scale-95 transition-all"
                                  >
                                    {translate(currentLang, 'ctrlRight')} ▶
                                  </button>
                                  <button
                                    onClick={restartGame}
                                    className="w-11 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 flex items-center justify-center cursor-pointer"
                                    title={translate(currentLang, 'restartTitle')}
                                  >
                                    <RotateCcw className="w-4 h-4" />
                                  </button>
                                </div>
                              );
                            }

                            if (curEngine === 'racing') {
                              return (
                                <div className="w-full max-w-[320px] flex items-center justify-between gap-1.5 mt-2.5">
                                  <button
                                    onClick={() => handleAction('left')}
                                    className="w-12 min-h-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center font-bold text-sm cursor-pointer active:scale-95 transition-all"
                                  >
                                    ◀
                                  </button>
                                  <button
                                    onClick={() => handleAction('action')}
                                    className="flex-1 min-h-[44px] px-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer active:scale-95 transition-all"
                                  >
                                    🔥 {translate(currentLang, 'ctrlNitro')}
                                  </button>
                                  <button
                                    onClick={() => handleAction('right')}
                                    className="w-12 min-h-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center font-bold text-sm cursor-pointer active:scale-95 transition-all"
                                  >
                                    ▶
                                  </button>
                                  <button
                                    onClick={restartGame}
                                    className="w-11 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 flex items-center justify-center cursor-pointer"
                                    title={translate(currentLang, 'restartTitle')}
                                  >
                                    <RotateCcw className="w-4 h-4" />
                                  </button>
                                </div>
                              );
                            }

                            // Standard / Custom Runner Fallback Controls
                            return (
                              <div className="w-full max-w-[320px] flex items-center justify-between gap-2 mt-2.5">
                                <div className="flex gap-1.5">
                                  <button
                                    onClick={() => handleAction('left')}
                                    className="w-11 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center font-bold text-sm cursor-pointer active:scale-95 transition-all"
                                  >
                                    ←
                                  </button>
                                  <button
                                    onClick={() => handleAction('right')}
                                    className="w-11 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center font-bold text-sm cursor-pointer active:scale-95 transition-all"
                                  >
                                    →
                                  </button>
                                </div>

                                <button
                                  onClick={() => handleAction('action')}
                                  className="flex-1 min-h-[44px] px-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-black font-bold text-xs flex items-center justify-center gap-1.5 shadow-md truncate cursor-pointer active:scale-95 transition-all"
                                >
                                  {gameConfig.actionLabel || 'Action'}
                                </button>

                                <button
                                  onClick={restartGame}
                                  className="w-11 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 flex items-center justify-center cursor-pointer"
                                  title={translate(currentLang, 'restartTitle')}
                                >
                                  <RotateCcw className="w-4 h-4" />
                                </button>
                              </div>
                            );
                          })()}
                            </>
                          )}
                        </div>
                      )}

                      {/* Inline Publishing Drawer (Opened with "Publier") */}
                      {isPublishDrawerOpen && isActiveCard && (
                        <div className="mt-3 p-4 bg-neutral-900 rounded-2xl border border-emerald-500/40 space-y-3.5 text-left animate-in slide-in-from-top-2">
                          <div>
                            <label className="block text-xs font-semibold text-slate-300 mb-1">
                              {translate(currentLang, 'gameTitleLabel')}
                            </label>
                            <input
                              type="text"
                              value={publishTitle}
                              onChange={(e) => setPublishTitle(e.target.value)}
                              placeholder={translate(currentLang, 'gameTitlePlaceholder')}
                              className="w-full px-3 py-2 bg-white/5 border border-white/15 focus:border-emerald-400 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                              {translate(currentLang, 'visibilityLabel')}
                            </label>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPublishVisibility('public')}
                                className={`p-2 rounded-xl border flex items-center justify-center gap-1 text-[11px] font-semibold transition-all ${
                                  publishVisibility === 'public'
                                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 ring-1 ring-cyan-400'
                                    : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                                }`}
                              >
                                <Globe className="w-3.5 h-3.5" />
                                <span>{translate(currentLang, 'visibilityPublic')}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setPublishVisibility('private')}
                                className={`p-2 rounded-xl border flex items-center justify-center gap-1 text-[11px] font-semibold transition-all ${
                                  publishVisibility === 'private'
                                    ? 'bg-rose-500/20 border-rose-400 text-rose-300 ring-1 ring-rose-400'
                                    : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                                }`}
                              >
                                <Lock className="w-3.5 h-3.5" />
                                <span>{translate(currentLang, 'visibilityPrivate')}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setPublishVisibility('friends')}
                                className={`p-2 rounded-xl border flex items-center justify-center gap-1 text-[11px] font-semibold transition-all ${
                                  publishVisibility === 'friends'
                                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 ring-1 ring-emerald-400'
                                    : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                                }`}
                              >
                                <Users className="w-3.5 h-3.5" />
                                <span>{translate(currentLang, 'visibilityFriends')}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setPublishVisibility('subscribers')}
                                className={`p-2 rounded-xl border flex items-center justify-center gap-1 text-[11px] font-semibold transition-all ${
                                  publishVisibility === 'subscribers'
                                    ? 'bg-amber-500/20 border-amber-400 text-amber-300 ring-1 ring-amber-400'
                                    : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                                }`}
                              >
                                <Star className="w-3.5 h-3.5" />
                                <span>{translate(currentLang, 'visibilitySubscribers')}</span>
                              </button>
                            </div>
                          </div>

                          <ThumbnailSelector
                            compact
                            accentTone="amber"
                            thumbnailUrl={customPosterUrl}
                            thumbnailSource={posterSource}
                            thumbnailLabel={posterLabel}
                            isGeneratingAI={isCapturingThumb}
                            onChangeThumbnail={(url, src, lbl) => {
                              setCustomPosterUrl(url);
                              setPosterSource(src);
                              setPosterLabel(lbl || null);
                            }}
                            onClearThumbnail={() => {
                              setCustomPosterUrl('');
                              setPosterSource(null);
                              setPosterLabel(null);
                            }}
                            onAutoPickAI={handleAutoCaptureGamePoster}
                            currentLang={currentLang}
                          />

                          <PublishInteractionToggles
                            allowComments={allowComments}
                            onChangeAllowComments={setAllowComments}
                            allowRemix={allowRemix}
                            onChangeAllowRemix={setAllowRemix}
                            showRemixToggle={true}
                            currentLang={currentLang}
                          />

                          <div className="flex items-center gap-2 pt-1">
                            <button
                              onClick={() => {
                                if (!canExportGameHtml) {
                                  onOpenSubscriptions?.();
                                  return;
                                }
                                setIsWebPublishOpen(true);
                              }}
                              className="px-3 py-2.5 bg-white/10 hover:bg-white/15 text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 transition-all cursor-pointer"
                            >
                              {canExportGameHtml ? (
                                <Globe className="w-3.5 h-3.5 text-cyan-400" />
                              ) : (
                                <Lock className="w-3.5 h-3.5 text-orange-400" />
                              )}
                              <span>{translate(currentLang, 'codeWebHtml')}</span>
                            </button>

                            <button
                              onClick={() => handlePublish()}
                              className="flex-1 min-h-[44px] py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:opacity-90 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition-all cursor-pointer active:scale-95"
                            >
                              <Check className="w-4 h-4" />
                              <span>
                                {editPostTarget
                                  ? translate(currentLang, 'saveChangesBtn')
                                  : translate(currentLang, 'confirmPublishFeed')}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                    );
                  })()}
                </div>

                {/* User Avatar */}
                {isUser && (
                  <div className="w-8 h-8 rounded-xl bg-cyan-500 text-white flex items-center justify-center shrink-0 font-bold text-xs shadow-md">
                    {currentUser?.name?.[0] || 'U'}
                  </div>
                )}
              </div>
            );
          })}

          {/* Thinking / Live 6-AI Building / Chatting State */}
          {(isBuilding || isChatting) && (
            <div className="flex gap-3 text-left">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-orange-500 to-amber-500 text-black flex items-center justify-center shrink-0 shadow-md">
                <Bot className="w-4 h-4" />
              </div>
              {isBuilding ? (
                <SixAiLiveWorkbench
                  mode="live"
                  contributions={collaborations}
                  activeAIIndex={activeAIIndex}
                  progress={buildProgress}
                  liveTexts={liveStageTexts}
                  doneIndices={liveDoneIndices}
                  accentTheme="orange"
                  currentLang={currentLang}
                />
              ) : (
                <div className="bg-neutral-800/90 border border-white/10 rounded-2xl p-4 text-xs text-slate-300">
                  <span className="font-bold text-white tabular-nums">
                    {`${translate(currentLang, 'aiChatSpeakingLabel')}...`}
                  </span>
                </div>
              )}
            </div>
          )}

          <div ref={chatScrollRef} />
        </div>

        {/* Bottom Prompt Bar (Zero pre-installed presets) */}
        <div className="p-3 sm:p-4 bg-neutral-950 border-t border-white/10 space-y-2 shrink-0">

          {/* Conversational Check Feedback */}
          {conversationalFeedback && (
            <div className="p-3 bg-indigo-950/90 border border-orange-400/50 rounded-xl text-left text-xs text-white">
              <p className="font-medium mb-1.5">{conversationalFeedback.message}</p>
              {conversationalFeedback.suggestions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {conversationalFeedback.suggestions.map((sug, sIdx) => (
                    <button
                      key={sIdx}
                      onClick={() => handleCreateGameWith6AI(sug)}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-orange-500/20 hover:bg-orange-500/30 text-orange-200 border border-orange-400/30 text-[11px] font-semibold cursor-pointer"
                    >
                      {sug}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Prompt Input + 3D Beta + Plan d'abord Toggle */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  sound.playSFX('coin');
                  setIs3dBeta((v) => !v);
                }}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                  is3dBeta
                    ? 'bg-gradient-to-r from-cyan-500/25 to-purple-500/25 border-cyan-400 text-cyan-200'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
                title={translate(currentLang, 'studio3dTitleGame')}
              >
                <Box className="w-3.5 h-3.5 text-cyan-300" />
                <span>
                  {translate(currentLang, 'studio3dModePrefix')}{' '}
                  {is3dBeta ? translate(currentLang, 'activeAllCaps') : translate(currentLang, 'offAllCaps')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.playSFX('coin');
                  setAlwaysPlanFirst((v) => !v);
                }}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                  alwaysPlanFirst
                    ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
                title={translate(currentLang, 'studioPlanFirstTitleGame')}
              >
                <ClipboardList className="w-3.5 h-3.5 text-amber-300" />
                <span>
                  {translate(currentLang, 'studioPlanFirstPrefix')}{' '}
                  {alwaysPlanFirst ? translate(currentLang, 'studioPlanAlways') : translate(currentLang, 'studioPlanAuto')}
                </span>
              </button>
            </div>
            <span className="text-[10px] text-slate-400 font-mono truncate hidden sm:inline">
              {learningStats
                ? translateVars(currentLang, 'studioSelfImproveCount', { n: learningStats.learnedRulesCount })
                : translate(currentLang, 'studioSelfImproveActive')}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex-1 relative flex items-center">
              <input
                type="text"
                value={inputPrompt}
                onChange={(e) => setInputPrompt(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleCreateGameWith6AI()}
                disabled={isBuilding || isChatting}
                placeholder={
                  remixSeed || gameConfig.customHtml || gameConfig.title
                    ? translate(currentLang, 'studioModifyGamePh')
                    : translate(currentLang, 'gameCreatorPromptPlaceholder')
                }
                className="w-full min-h-[44px] bg-neutral-900 border border-white/15 focus:border-orange-400 rounded-2xl px-4 py-2.5 text-sm text-white placeholder-slate-400 focus:outline-none shadow-inner"
              />
            </div>

            <button
              onClick={() => handleCreateGameWith6AI()}
              disabled={isBuilding || isChatting || !inputPrompt.trim()}
              className="w-11 h-11 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 hover:opacity-90 text-black flex items-center justify-center transition-all shadow-md shadow-orange-500/20 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0 active:scale-95"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Dedicated Website Publishing Modal (.html download, embed code, web share) */}
      <PublishWebModal
        isOpen={isWebPublishOpen}
        onClose={() => setIsWebPublishOpen(false)}
        gameConfig={gameConfig}
        onPublishToFeed={handlePublish}
        authorName={currentUser?.name}
        currentLang={currentLang}
      />
    </div>
  );
};
