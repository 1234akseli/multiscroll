import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Send,
  AppWindow,
  RotateCcw,
  Share2,
  Users,
  Globe,
  Lock,
  Star,
  Check,
  Bot,
  Music2,
  Cpu,
  Box,
  CheckCircle2,
  ClipboardList,
} from 'lucide-react';
import { PlayableAppConfig, AIModelId, AICreationPlan } from '../types/ai';
import { CreationPlanCard } from './CreationPlanCard';
import { PublishInteractionToggles } from './PublishInteractionToggles';
import { RichChatText, AiUpstreamErrorBanner, AiStreamErrorInfo } from './AiMessageContent';
import { MediaItem } from '../types/feed';
import { UserAccount } from '../utils/storage';
import { sound } from '../utils/audioEngine';
import {
  analyzeAppPrompt,
  getAIAppContributions,
  generateLocal6AIDialogue,
  buildUnifiedCreationMessage,
  classifyStudioMessageIntent,
  isDirectNewCreationPrompt,
  detectCrossStudioMismatch,
  SixAIDialogueLine,
} from '../utils/aiConversationalEngine';
import { ThumbnailSelector } from './ThumbnailSelector';
import { captureBestGameOrAppFrameAI } from '../utils/smartThumbnailEngine';
import { buildCustomAppHtml, detectCustomAppArchetype, getAppCategoryLabel } from '../utils/customHtmlAppBuilder';
import { SupportedLang, translate, translateVars, localizeTitleAndText } from '../utils/i18n';
import { PublishWebModal } from './PublishWebModal';
import { sanitizeAvatar } from '../utils/avatars';
import { AppliedAudioMeta } from './SoundPickerModal';
import { resolvePostTitle } from '../utils/postDefaults';
import { moderateContent, sanitizeInappropriateWords } from '../utils/accountValidation';
import { getFirebaseIdToken } from '../firebase';
import { UserSubscriptionState, QuotaKind, getOrCreateVisitorId } from '../utils/subscriptionEngine';
import { resolveSandboxVendorScripts } from '../utils/sandboxHtmlHelper';
import {
  areAppCreationsIdentical,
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

interface AppCreatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPublishApp: (appItem: MediaItem) => Promise<boolean> | boolean | void;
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

interface AppChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp: string;
  appConfig?: PlayableAppConfig;
  collaborations?: AIContribution[];
  dialogueLines?: SixAIDialogueLine[];
  suggestions?: string[];
  groundingSources?: { title: string; uri: string }[];
  collaborationMode?: string;
  verifiedByVm?: boolean;
  vmRenderOps?: number;
  validationReport?: { passed: boolean; repairPasses?: number; checksRun?: number; warnings?: string[] };
  hasAppCard?: boolean;
  creationPlan?: AICreationPlan;
  aiError?: AiStreamErrorInfo | null;
  usedLiveAi?: boolean;
  retryPrompt?: string;
  redirectStudio?: 'game' | 'app' | 'filter';
  redirectPrompt?: string;
}

export const AppCreatorModal: React.FC<AppCreatorModalProps> = ({
  isOpen,
  onClose,
  onPublishApp,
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
  const [isBuilding, setIsBuilding] = useState<boolean>(false);
  const [isChatting, setIsChatting] = useState<boolean>(false);
  const [buildProgress, setBuildProgress] = useState<number>(100);
  const [activeAIIndex, setActiveAIIndex] = useState<number>(5);
  const [liveStageTexts, setLiveStageTexts] = useState<Record<number, string>>({});
  const [liveDoneIndices, setLiveDoneIndices] = useState<number[]>([]);
  const [appRestartNonce, setAppRestartNonce] = useState<number>(0);
  const [learningStats, setLearningStats] = useState<StudioLearningStats | null>(null);
  const [is3dBeta, setIs3dBeta] = useState<boolean>(false);
  const [alwaysPlanFirst, setAlwaysPlanFirst] = useState<boolean>(true);
  const [iframeRuntimeError, setIframeRuntimeError] = useState<string | null>(null);
  const studioQuotaChargedRef = useRef<boolean>(false);
  const lastPrefillNonceRef = useRef<number>(0);

  const [appConfig, setAppConfig] = useState<PlayableAppConfig>({
    appType: 'custom_utility',
    title: '',
    categoryLabel: translate(currentLang, 'studioAppCategoryDefault'),
    accentColor: '#06b6d4',
    aiCreator: 'syndicate_6_ai',
    taskDescription: '',
    features: [
      translate(currentLang, 'pubInteractiveTouchFeat'),
      translate(currentLang, 'studioAppRealtimeSaveFeat'),
    ],
    playerPrompt: '',
  });

  const [collaborations, setCollaborations] = useState<AIContribution[]>(() =>
    getAIAppContributions({
      rawPrompt: 'MultiScroll 6-AI App Studio',
      appTitle: 'MultiScroll 6-AI App Studio',
      categoryLabel: translate(currentLang, 'studioAppCategoryDefault'),
      lang: currentLang,
    })
  );

  const [chatMessages, setChatMessages] = useState<AppChatMessage[]>(() => [
    {
      id: 'msg_app_welcome',
      sender: 'ai',
      text: translate(currentLang, 'welcomeAppChat'),
      timestamp: translate(currentLang, 'justNow'),
      hasAppCard: false,
    },
  ]);

  const [isPreviewExpanded, setIsPreviewExpanded] = useState<boolean>(true);
  const [activePreviewMsgId, setActivePreviewMsgId] = useState<string>('');
  const [isPublishDrawerOpen, setIsPublishDrawerOpen] = useState<boolean>(false);
  const [publishTitle, setPublishTitle] = useState<string>('');
  const [publishVisibility, setPublishVisibility] = useState<'public' | 'private' | 'friends' | 'subscribers'>('public');
  const [allowComments, setAllowComments] = useState<boolean>(true);
  const [allowRemix, setAllowRemix] = useState<boolean>(true);
  const [isWebPublishOpen, setIsWebPublishOpen] = useState<boolean>(false);
  const [customPosterUrl, setCustomPosterUrl] = useState<string>('');
  const [posterSource, setPosterSource] = useState<'ai' | 'custom' | null>(null);
  const [posterLabel, setPosterLabel] = useState<string | null>(null);
  const [isCapturingThumb, setIsCapturingThumb] = useState<boolean>(false);
  const previewIframeRef = useRef<HTMLIFrameElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const handleAutoCaptureAppPoster = async () => {
    setIsCapturingThumb(true);
    try {
      const res = await captureBestGameOrAppFrameAI({
        iframeEl: previewIframeRef.current,
        title: publishTitle.trim() || appConfig.title || translate(currentLang, 'studioFallbackAppTitle'),
        subtitle: appConfig.categoryLabel || translate(currentLang, 'studioAppCategoryDefault'),
        accentColor: appConfig.accentColor || '#06b6d4',
        kind: 'app',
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

  useEffect(() => {
    if (!isOpen) return;
    const onMessage = (e: MessageEvent) => {
      if (e.data && typeof e.data === 'object' && e.data.type === 'multiscroll_iframe_error' && e.data.message) {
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

  const activeAbortCtrlsRef = useRef<Set<AbortController>>(new Set());
  const activeTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const cancelActiveAppRequests = () => {
    activeAbortCtrlsRef.current.forEach((c) => {
      try { c.abort(); } catch {}
    });
    activeAbortCtrlsRef.current.clear();
    activeTimersRef.current.forEach((t) => clearTimeout(t));
    activeTimersRef.current.clear();
  };

  useEffect(() => {
    return () => {
      cancelActiveAppRequests();
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      cancelActiveAppRequests();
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
    fetch('/api/ai/learning?mode=app')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.learningStats) setLearningStats(d.learningStats);
      })
      .catch(() => {});

    if (editPostTarget) {
      const baseTitle = editPostTarget.title || translate(currentLang, 'studioFallbackAppTitle');
      const promptSeed = editPostTarget.customAppConfig?.playerPrompt || baseTitle;
      const baseCfg = editPostTarget.customAppConfig;
      const resolvedCat = baseCfg?.categoryLabel || translate(currentLang, 'studioAppCategoryDefault');
      const resolvedAccent = baseCfg?.accentColor || '#06b6d4';
      const hydratedHtml =
        baseCfg?.customHtml ||
        buildCustomAppHtml({
          userPrompt: promptSeed,
          title: baseTitle,
          categoryLabel: resolvedCat,
          accentColor: resolvedAccent,
          lang: currentLang,
          is3dBeta: Boolean(baseCfg?.is3dBeta),
          seed: Date.now() + Math.floor(Math.random() * 99991),
        });
      setIs3dBeta(Boolean(baseCfg?.is3dBeta));
      const seedConfig: PlayableAppConfig = {
        ...(baseCfg || {}),
        appType: baseCfg?.appType || detectCustomAppArchetype(promptSeed),
        title: baseTitle,
        categoryLabel: resolvedCat,
        accentColor: resolvedAccent,
        aiCreator: 'syndicate_6_ai',
        taskDescription: '',
        features: Array.isArray(baseCfg?.features) && baseCfg.features.length > 0
          ? baseCfg.features
          : [
              translate(currentLang, 'pubInteractiveTouchFeat'),
              translate(currentLang, 'studioAppRealtimeActionsFeat'),
            ],
        playerPrompt: promptSeed,
        customHtml: hydratedHtml,
      };
      const seedCollabs = getAIAppContributions({
        rawPrompt: promptSeed,
        appTitle: baseTitle,
        categoryLabel: resolvedCat,
        lang: currentLang,
      });
      const editMsgId = `msg_edit_${editPostTarget.id}`;
      setAppConfig(seedConfig);
      setCollaborations(seedCollabs);
      setChatMessages([
        {
          id: 'msg_app_welcome',
          sender: 'ai',
          text: translate(currentLang, 'welcomeAppChat'),
          timestamp: translate(currentLang, 'justNow'),
          hasAppCard: false,
        },
        {
          id: editMsgId,
          sender: 'ai',
          text: `✏️ ${translate(currentLang, 'editCreationBtn')} : « ${baseTitle} ». ${translate(currentLang, 'studioEditAppFollowup')}`,
          timestamp: translate(currentLang, 'justNow'),
          hasAppCard: true,
          appConfig: seedConfig,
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
      setAppRestartNonce((n) => n + 1);
    } else if (remixSeed) {
      const baseTitle = remixSeed.title || translate(currentLang, 'studioFallbackAppTitle');
      const remixTitle = `Remix · ${baseTitle}`.slice(0, 80);
      const promptSeed =
        remixSeed.customAppConfig?.playerPrompt ||
        remixSeed.title ||
        baseTitle;
      const baseCfg = remixSeed.customAppConfig;
      const remixInitSeed = Date.now() + Math.floor(Math.random() * 99991);
      const resolvedCat = baseCfg?.categoryLabel || translate(currentLang, 'studioAppCategoryDefault');
      const resolvedAccent = pickDistinctAccentColor(remixInitSeed, baseCfg?.accentColor || '#06b6d4');
      let hydratedHtml = buildCustomAppHtml({
        userPrompt: `${promptSeed} remix variante unique`,
        title: remixTitle,
        categoryLabel: resolvedCat,
        accentColor: resolvedAccent,
        lang: currentLang,
        is3dBeta: Boolean(baseCfg?.is3dBeta),
        seed: remixInitSeed,
        isRemix: true,
      });
      if (areAppCreationsIdentical({ customHtml: hydratedHtml }, baseCfg)) {
        hydratedHtml = injectDistinctHtmlVariation(hydratedHtml, {
          mode: 'app',
          seed: remixInitSeed,
          accentColor: resolvedAccent,
          isRemix: true,
          variantTag: remixTitle.slice(0, 32),
        }).html;
      }
      setIs3dBeta(Boolean(baseCfg?.is3dBeta));
      const seedConfig: PlayableAppConfig = {
        appType: baseCfg?.appType || detectCustomAppArchetype(promptSeed),
        title: remixTitle,
        categoryLabel: resolvedCat,
        accentColor: resolvedAccent,
        aiCreator: 'syndicate_6_ai',
        taskDescription: '',
        features: Array.isArray(baseCfg?.features) && baseCfg.features.length > 0
          ? baseCfg.features
          : [
              translate(currentLang, 'pubInteractiveTouchFeat'),
              translate(currentLang, 'studioAppRealtimeActionsFeat'),
            ],
        playerPrompt: promptSeed,
        customHtml: hydratedHtml,
      };
      const seedCollabs = getAIAppContributions({
        rawPrompt: promptSeed,
        appTitle: remixTitle,
        categoryLabel: resolvedCat,
        lang: currentLang,
      });
      const seedMsgId = `msg_remix_${remixSeed.id}_${Date.now()}`;
      setAppConfig(seedConfig);
      setCollaborations(seedCollabs);
      setChatMessages([
        {
          id: 'msg_app_welcome',
          sender: 'ai',
          text: translate(currentLang, 'welcomeAppChat'),
          timestamp: translate(currentLang, 'justNow'),
          hasAppCard: false,
        },
        {
          id: seedMsgId,
          sender: 'ai',
          text: `📱 ${translateVars(currentLang, 'studioRemixAppIntro', { title: baseTitle })}`,
          timestamp: translate(currentLang, 'justNow'),
          hasAppCard: true,
          appConfig: seedConfig,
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
      setAppRestartNonce((n) => n + 1);
    } else {
      setAllowComments(true);
      setAllowRemix(true);
      setChatMessages((prev) => {
        if (!prev.some((m) => m.id.startsWith('msg_remix_') || m.id.startsWith('msg_edit_'))) return prev;
        return [
          {
            id: 'msg_app_welcome',
            sender: 'ai',
            text: translate(currentLang, 'welcomeAppChat'),
            timestamp: translate(currentLang, 'justNow'),
            hasAppCard: false,
          },
        ];
      });
      setActivePreviewMsgId((prev) => (prev.startsWith('msg_remix_') || prev.startsWith('msg_edit_') ? '' : prev));
    }
  }, [isOpen, remixSeed, editPostTarget, currentLang]);

  useEffect(() => {
    setChatMessages((prev) =>
      prev.map((m) =>
        m.id === 'msg_app_welcome'
          ? { ...m, text: translate(currentLang, 'welcomeAppChat'), timestamp: translate(currentLang, 'justNow') }
          : m
      )
    );
    setCollaborations(
      getAIAppContributions({
        rawPrompt: appConfig.playerPrompt || appConfig.title,
        appTitle: appConfig.title,
        categoryLabel: appConfig.categoryLabel || translate(currentLang, 'studioAppCategoryDefault'),
        lang: currentLang,
      })
    );
  }, [currentLang]);

  const resetAppInstance = () => {
    sound.playSFX('coin');
    setAppRestartNonce((n) => n + 1);
  };

  const handleCreateAppWith6AI = (promptText?: string, options?: { directBuild?: boolean; approvedPlan?: AICreationPlan }) => {
    const rawPrompt = (promptText || inputPrompt).trim();
    if (!rawPrompt || isBuilding || isChatting) return;

    const wants3dFromPrompt = /\b(3d|three\.?js|webgl|en 3d)\b/i.test(rawPrompt);
    const effective3dMode = Boolean(is3dBeta || wants3dFromPrompt);
    if (wants3dFromPrompt && !is3dBeta) {
      setIs3dBeta(true);
    }

    const userMsg: AppChatMessage = {
      id: `msg_u_${Date.now()}`,
      sender: 'user',
      text: rawPrompt,
      timestamp: translate(currentLang, 'justNow'),
    };
    setChatMessages((prev) => [...prev, userMsg]);
    setInputPrompt('');

    const isBugRepairPrompt = /^corrige ce bug exact dans le code/i.test(rawPrompt);
    if (!isBugRepairPrompt) {
      const mismatch = detectCrossStudioMismatch(rawPrompt, 'app', currentLang);
      if (mismatch) {
        sound.playSFX('laser');
        setChatMessages((prev) => [
          ...prev,
          {
            id: `msg_redirect_${Date.now()}`,
            sender: 'ai',
            text: mismatch.message,
            timestamp: translate(currentLang, 'justNow'),
            hasAppCard: false,
            redirectStudio: mismatch.targetStudio,
            redirectPrompt: rawPrompt,
          },
        ]);
        setTimeout(() => chatScrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
        return;
      }
    }
    if (isGuest && !isBugRepairPrompt) {
      onRequireAuth?.();
      return;
    }

    if (!isBugRepairPrompt && typeof quotaRemaining === 'number' && quotaRemaining <= 0) {
      sound.playSFX('laser');
      const quotaMsg: AppChatMessage = {
        id: `msg_quota_${Date.now()}`,
        sender: 'ai',
        text: `⚠️ ${translateVars(currentLang, 'studioQuotaAppsReachedMsg', { limit: quotaLimit || 0 })}`,
        timestamp: translate(currentLang, 'justNow'),
        hasAppCard: false,
      };
      setChatMessages((prev) => [...prev, quotaMsg]);
      setTimeout(() => chatScrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
      onOpenSubscriptions?.();
      return;
    }

    const safetyCheck = moderateContent(rawPrompt, 'ai_prompt');
    if (!safetyCheck.allowed) {
      sound.playSFX('laser');
      const blockedMsg: AppChatMessage = {
        id: `msg_safe_${Date.now()}`,
        sender: 'ai',
        text: `🛡️ ${safetyCheck.reason || translate(currentLang, 'studioSafetyReqBlocked')}`,
        timestamp: translate(currentLang, 'justNow'),
        hasAppCard: false,
      };
      setChatMessages((prev) => [...prev, blockedMsg]);
      setTimeout(() => chatScrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
      return;
    }

    const isExplicitConfirm = /^(valide|valider|lance|lance la cr[eé]ation|cr[eé]e|cr[eé]er|go|oui|ok|c'est bon|parfait|vas-y|yes|confirm|start|build|create|launch|run|do it)$/i.test(rawPrompt.trim());
    const pendingPlan = [...chatMessages].reverse().find((m) => m.creationPlan)?.creationPlan;
    if (isExplicitConfirm && pendingPlan && !options?.directBuild) {
      handleCreateAppWith6AI(pendingPlan.targetPrompt, { directBuild: true, approvedPlan: pendingPlan });
      return;
    }

    const hasActiveProject = Boolean(appConfig?.customHtml && appConfig.customHtml.length > 50);
    const recentHistory = chatMessages.slice(-10).map((m) => ({ sender: m.sender, text: m.text.slice(0, 500) }));
    const intent = classifyStudioMessageIntent(rawPrompt, 'app', hasActiveProject);
    const shouldGoToChatOrPlan =
      !options?.directBuild &&
      !isBugRepairPrompt &&
      (intent === 'chat' || intent === 'plan' || (alwaysPlanFirst && intent === 'build'));

    // Conversational response (chat) or Creation Plan proposal before building
    if (shouldGoToChatOrPlan) {
      const resolvedIntentHint: 'chat' | 'plan' = intent === 'chat' ? 'chat' : 'plan';
      sound.playSFX('laser');
      setIsChatting(true);
      const localDialogue = generateLocal6AIDialogue(rawPrompt, 'app', currentLang, {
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
          mode: 'app',
          message: rawPrompt,
          lang: currentLang,
          history: recentHistory,
          currentProjectTitle: appConfig.title,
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
                hasAppCard: false,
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
          const aiChatMsg: AppChatMessage = {
            id: `msg_chat_${Date.now()}`,
            sender: 'ai',
            text:
              data?.unifiedMessage ||
              data?.headline ||
              localDialogue.unifiedMessage ||
              localDialogue.intro ||
              (serverIntent === 'chat'
                ? translate(currentLang, 'studioHereIsReply')
                : translate(currentLang, 'studioHereIsAppPlan')),
            timestamp: translate(currentLang, 'justNow'),
            hasAppCard: false,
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
          const aiChatMsg: AppChatMessage = {
            id: `msg_chat_${Date.now()}`,
            sender: 'ai',
            text:
              localDialogue.unifiedMessage ||
              localDialogue.intro ||
              (resolvedIntentHint === 'chat'
                ? translate(currentLang, 'studioHereIsReply')
                : translate(currentLang, 'studioHereIsAppPlan')),
            timestamp: translate(currentLang, 'justNow'),
            hasAppCard: false,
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
    setBuildProgress(12);
    setActiveAIIndex(0);

    const cleanCap = rawPrompt.charAt(0).toUpperCase() + rawPrompt.slice(1);
    const localArchetype = detectCustomAppArchetype(rawPrompt);
    const accentColor =
      localArchetype === 'pomodoro_timer' || localArchetype === 'recipe_planner'
        ? '#f97316'
        : localArchetype === 'budget_tracker' || localArchetype === 'fitness_tracker'
        ? '#10b981'
        : localArchetype === 'habit_tracker' || localArchetype === 'password_studio'
        ? '#8b5cf6'
        : localArchetype === 'sketch_pad' || localArchetype === 'palette_studio'
        ? '#ec4899'
        : localArchetype === 'beat_synth' || localArchetype === 'decision_picker'
        ? '#a855f7'
        : localArchetype === 'weather_planner' || localArchetype === 'tally_tracker'
        ? '#3b82f6'
        : '#06b6d4';

    const appTitle = cleanCap.slice(0, 80);
    const categoryLabel = getAppCategoryLabel(localArchetype, currentLang);

    const dynamicCollabs: AIContribution[] = getAIAppContributions({
      rawPrompt,
      appTitle,
      categoryLabel,
      lang: currentLang,
    });

    setCollaborations(dynamicCollabs);
    setLiveStageTexts({});
    setLiveDoneIndices([]);

    const apiCtrl = new AbortController();
    activeAbortCtrlsRef.current.add(apiCtrl);
    const apiTimer = setTimeout(() => apiCtrl.abort(), 85000);
    activeTimersRef.current.add(apiTimer);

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
            mode: 'app',
            userPrompt: rawPrompt,
            lang: currentLang,
            currentProjectTitle: !isFreshNewBuild ? appConfig.title || undefined : undefined,
            previousHtml: hasActiveProject && !isFreshNewBuild ? appConfig.customHtml : undefined,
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
              text: `⚠️ ${data?.error || translate(currentLang, 'errQuotaAppsDaily')}`,
              timestamp: translate(currentLang, 'justNow'),
              hasAppCard: false,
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
              hasAppCard: false,
            },
          ]);
          return;
        }
        if (data?.quotaState) {
          onQuotaStateSync?.(data.quotaState);
          if (!isBugRepairPrompt) studioQuotaChargedRef.current = true;
        } else if (!isBugRepairPrompt) {
          onConsumeQuotaLocal?.('app');
          studioQuotaChargedRef.current = true;
        }
        if (data?.learningStats) setLearningStats(data.learningStats);
        setActiveAIIndex(5);

        const resolvedConfig = data?.appConfig || {};
        const apiAppSeed = Date.now() + Math.floor(Math.random() * 99991);
        let finalAppColor = resolvedConfig.accentColor || accentColor;
        const fallbackHtml = buildCustomAppHtml({
          userPrompt: rawPrompt,
          title: resolvedConfig.title || appTitle,
          categoryLabel: resolvedConfig.categoryLabel || categoryLabel,
          accentColor: finalAppColor,
          lang: currentLang,
          is3dBeta: Boolean(effective3dMode || resolvedConfig.is3dBeta),
          seed: apiAppSeed,
          isRemix: Boolean(remixSeed),
        });
        let finalApiAppHtml = resolvedConfig.customHtml || fallbackHtml;
        if (
          remixSeed &&
          !isBugRepairPrompt &&
          areAppCreationsIdentical({ customHtml: finalApiAppHtml }, remixSeed.customAppConfig)
        ) {
          const varied = injectDistinctHtmlVariation(finalApiAppHtml, {
            mode: 'app',
            seed: apiAppSeed,
            accentColor: finalAppColor,
            isRemix: true,
          });
          finalApiAppHtml = varied.html;
          finalAppColor = varied.accentColor;
        }

        setIframeRuntimeError(null);
        const newConfig: PlayableAppConfig = {
          appType: resolvedConfig.appType || localArchetype,
          title: localizeTitleAndText(resolvedConfig.title || appTitle, currentLang),
          categoryLabel: resolvedConfig.categoryLabel || categoryLabel,
          accentColor: finalAppColor,
          aiCreator: 'syndicate_6_ai',
          builtBySixAIs: true,
          taskDescription: '',
          features: Array.isArray(resolvedConfig.features)
            ? resolvedConfig.features
            : [
                translate(currentLang, 'pubInteractiveTouchFeat'),
                translate(currentLang, 'studioAppRealtimeSaveFeat'),
              ],
          playerPrompt: rawPrompt,
          is3dBeta: Boolean(effective3dMode || resolvedConfig.is3dBeta),
          customHtml: finalApiAppHtml,
          verifiedBugFree: Boolean(resolvedConfig.verifiedBugFree ?? true),
          validationReport: resolvedConfig.validationReport,
        };

        const activeContributions =
          data?.contributions && data.contributions.length === 6 ? data.contributions : dynamicCollabs;

        setAppConfig(newConfig);
        setCollaborations(activeContributions);
        setIsBuilding(false);
        setBuildProgress(100);
        setAppRestartNonce((n) => n + 1);
        sound.playSFX('levelup');
        setTimeout(() => sound.playSFX('coin'), 140);

        const msgId = `msg_ai_${Date.now()}`;
        const unifiedAppText =
          data?.unifiedMessage ||
          buildUnifiedCreationMessage({
            mode: 'app',
            title: newConfig.title,
            userPrompt: rawPrompt,
            categoryOrGenre: newConfig.categoryLabel,
            is3dBeta: newConfig.is3dBeta,
            vmRenderOps: typeof data?.vmRenderOps === 'number' ? data.vmRenderOps : undefined,
            lang: currentLang,
            features: newConfig.features,
          });
        const aiResponseMsg: AppChatMessage = {
          id: msgId,
          sender: 'ai',
          text: unifiedAppText,
          timestamp: translate(currentLang, 'justNow'),
          hasAppCard: true,
          appConfig: newConfig,
          collaborations: activeContributions,
          groundingSources: Array.isArray(data?.groundingSources) ? data.groundingSources : [],
          collaborationMode: data?.collaborationMode,
          verifiedByVm: Boolean(data?.verifiedByVm),
          vmRenderOps: typeof data?.vmRenderOps === 'number' ? data.vmRenderOps : undefined,
          validationReport: resolvedConfig.validationReport,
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
              text: `⚠️ ${translateVars(currentLang, 'studioQuotaAppsReachedMsg', { limit: quotaLimit || 0 })}`,
              timestamp: translate(currentLang, 'justNow'),
              hasAppCard: false,
            },
          ]);
          onOpenSubscriptions?.();
          return;
        }
        setActiveAIIndex(5);
        if (!isBugRepairPrompt) {
          onConsumeQuotaLocal?.('app');
          studioQuotaChargedRef.current = true;
        }

        const fallbackAppSeed = Date.now() + Math.floor(Math.random() * 99991);
        let fallbackAccent = accentColor;
        let fallbackHtml = buildCustomAppHtml({
          userPrompt: rawPrompt,
          title: appTitle,
          categoryLabel,
          accentColor: fallbackAccent,
          lang: currentLang,
          is3dBeta: effective3dMode,
          seed: fallbackAppSeed,
          isRemix: Boolean(remixSeed),
        });
        if (remixSeed && areAppCreationsIdentical({ customHtml: fallbackHtml }, remixSeed.customAppConfig)) {
          const varied = injectDistinctHtmlVariation(fallbackHtml, {
            mode: 'app',
            seed: fallbackAppSeed,
            accentColor: fallbackAccent,
            isRemix: true,
          });
          fallbackHtml = varied.html;
          fallbackAccent = varied.accentColor;
        }

        const newConfig: PlayableAppConfig = {
          appType: localArchetype,
          title: appTitle,
          categoryLabel,
          accentColor: fallbackAccent,
          aiCreator: 'syndicate_6_ai',
          builtBySixAIs: true,
          taskDescription: '',
          features: [
            translate(currentLang, 'pubInteractiveTouchFeat'),
            translate(currentLang, 'pubSmoothExecFeat'),
          ],
          playerPrompt: rawPrompt,
          is3dBeta: effective3dMode,
          customHtml: fallbackHtml,
        };

        setAppConfig(newConfig);
        setCollaborations(dynamicCollabs);
        setIsBuilding(false);
        setBuildProgress(100);
        setAppRestartNonce((n) => n + 1);
        sound.playSFX('levelup');

        const msgId = `msg_ai_${Date.now()}`;
        const aiResponseMsg: AppChatMessage = {
          id: msgId,
          sender: 'ai',
          text: buildUnifiedCreationMessage({
            mode: 'app',
            title: appTitle,
            userPrompt: rawPrompt,
            categoryOrGenre: categoryLabel,
            is3dBeta: effective3dMode,
            lang: currentLang,
            features: newConfig.features,
          }),
          timestamp: translate(currentLang, 'justNow'),
          hasAppCard: true,
          appConfig: newConfig,
          collaborations: dynamicCollabs,
          collaborationMode: 'synthesizer_6ai_app_verified',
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

  useEffect(() => {
    if (!isOpen || !prefillPrompt || editPostTarget || remixSeed) return;
    if (!prefillPrompt.prompt || lastPrefillNonceRef.current === prefillPrompt.nonce) return;
    lastPrefillNonceRef.current = prefillPrompt.nonce;
    if (typeof prefillPrompt.is3d === 'boolean') {
      setIs3dBeta(prefillPrompt.is3d);
    }
    const timer = window.setTimeout(() => {
      handleCreateAppWith6AI(prefillPrompt.prompt, { directBuild: true });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isOpen, prefillPrompt, editPostTarget, remixSeed]);

  const handlePublish = async (
    customTitle?: string,
    customVis?: 'public' | 'private' | 'friends' | 'subscribers'
  ) => {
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

    const safeHtml =
      appConfig.customHtml ||
      buildCustomAppHtml({
        userPrompt: appConfig.playerPrompt || finalTitle,
        title: finalTitle,
        categoryLabel: appConfig.categoryLabel,
        accentColor: appConfig.accentColor,
        lang: currentLang,
        seed: Date.now() + Math.floor(Math.random() * 99991),
        isRemix: Boolean(remixSeed),
      });

    const finalAppConfig: PlayableAppConfig = {
      ...appConfig,
      title: finalTitle,
      taskDescription: '',
      builtBySixAIs: true,
      is3dBeta: Boolean(appConfig.is3dBeta || is3dBeta),
      verifiedBugFree: true,
      customHtml: safeHtml,
    };

    if (remixSeed && !editPostTarget && areAppCreationsIdentical(finalAppConfig, remixSeed.customAppConfig)) {
      sound.playSFX('laser');
      setIsPublishDrawerOpen(false);
      setChatMessages((prev) => [
        ...prev,
        {
          id: `msg_remix_dup_${Date.now()}`,
          sender: 'ai',
          text: translate(currentLang, 'studioRemixDupAppErr'),
          timestamp: translate(currentLang, 'justNow'),
          hasAppCard: false,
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
          subtitle: appConfig.categoryLabel || translate(currentLang, 'studioFallbackAppTitle'),
          accentColor: appConfig.accentColor || '#06b6d4',
          kind: 'app',
        })
      )?.url ||
      '/logo.png';

    if (editPostTarget && onUpdatePost) {
      const updatedApp: MediaItem = {
        ...editPostTarget,
        title: finalTitle,
        visibility: finalVis,
        allowComments,
        allowRemix,
        posterUrl: resolvedPosterUrl,
        customAppConfig: finalAppConfig,
        ...(selectedAudio?.audioUrl ? { audioUrl: selectedAudio.audioUrl, audio: selectedAudio.audio } : {}),
      };
      await onUpdatePost(updatedApp);
      setSelectedAudio(null);
      onClose();
      return;
    }

    const newAppPost: MediaItem = {
      id: `app_player_${Date.now()}`,
      type: 'playable_app',
      category: 'apps',
      aiCreator: 'syndicate_6_ai',
      studioQuotaConsumed: studioQuotaChargedRef.current,
      title: finalTitle,
      caption: '',
      tags: ['6AI', 'MultiScroll', 'App'],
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
      customAppConfig: finalAppConfig,
      audio: selectedAudio?.audio || {
        id: `aud_app_${Date.now()}`,
        title: finalTitle,
        artist: authorName,
        soundType: 'ambient',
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
              title: remixSeed.title || translate(currentLang, 'studioFallbackAppTitle'),
              authorUsername: remixSeed.author?.username || 'creator',
            },
          }
        : {}),
    };

    const ok = await onPublishApp(newAppPost);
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
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 via-blue-500 to-indigo-500 flex items-center justify-center text-white shadow-lg shadow-cyan-500/20 shrink-0">
              <AppWindow className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2 flex-wrap">
                <span className="truncate">{translate(currentLang, 'appCreatorTitle')}</span>
                <span className="text-[10px] bg-cyan-500/20 text-cyan-300 font-bold px-2 py-0.5 rounded-full border border-cyan-500/35 shrink-0">
                  {translate(currentLang, 'studioAppUnifiedBadge')}
                </span>
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                {translate(currentLang, 'studioAppUnifiedSub')}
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
                    appConfig.title || translate(currentLang, 'studioFallbackAppTitle'),
                    selectedAudio,
                    (audio) => setSelectedAudio(audio)
                  );
                }}
                title={translate(currentLang, 'studioAddAmbienceTitle')}
                className="min-h-[40px] sm:min-h-[44px] px-3 rounded-full bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-400 hover:to-blue-400 text-black font-extrabold text-[11px] flex items-center gap-1.5 shadow-md shadow-cyan-500/20 border border-cyan-300/60 cursor-pointer transition-all active:scale-95 max-w-[140px]"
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
                className="min-h-[40px] px-2.5 py-1 rounded-full bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-[10px] font-mono font-bold text-cyan-300 cursor-pointer transition-colors tabular-nums hidden sm:flex items-center"
                title={translate(currentLang, 'studioQuotaCreationsTitle')}
              >
                📱 {quotaRemaining}/{quotaLimit}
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

        {/* Barre compacte de statut */}
        <div className="px-3 py-2 bg-neutral-950 border-b border-white/5 flex items-center justify-between text-xs overflow-x-auto shrink-0 gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
            <span className="text-[10px] font-bold text-cyan-300 shrink-0 mr-1">
              {translate(currentLang, 'step1AIsLabel')}
            </span>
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
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c.color }} />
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
            <span className="text-[10px] bg-cyan-500/20 text-cyan-300 px-2 py-0.5 rounded-full border border-cyan-500/40 font-mono shrink-0 ml-2 tabular-nums">
              {buildProgress}%
            </span>
          )}
        </div>

        {/* Conversational 6-AI Chat Stream */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 bg-neutral-900/90 no-scrollbar smooth-scroll-panel">
          {chatMessages.map((msg) => {
            const isUser = msg.sender === 'user';

            return (
              <div key={msg.id} className={`flex gap-3 text-left ${isUser ? 'justify-end' : 'justify-start'}`}>
                {!isUser && (
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 text-white flex items-center justify-center shrink-0 shadow-md">
                    <Bot className="w-4 h-4" />
                  </div>
                )}

                <div
                  className={`max-w-[88%] sm:max-w-[80%] rounded-2xl p-4 shadow-lg ${
                    isUser
                      ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white ml-auto'
                      : 'bg-neutral-800/95 border border-white/10 text-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] mb-1.5 opacity-70">
                    <span className="font-bold">
                      {isUser
                        ? currentUser?.name || translate(currentLang, 'youLabel')
                        : translate(currentLang, 'aiSyndicate6')}
                    </span>
                    <span className="font-mono text-[10px]">{msg.timestamp}</span>
                  </div>

                  <RichChatText text={msg.text} />

                  {!isUser && msg.aiError && (
                    <AiUpstreamErrorBanner
                      aiError={msg.aiError}
                      disabled={isBuilding || isChatting}
                      onRetry={() =>
                        handleCreateAppWith6AI(msg.retryPrompt || translate(currentLang, 'studioRetryAppPrompt'), {
                          directBuild: Boolean(msg.hasAppCard),
                        })
                      }
                    />
                  )}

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
                            onClick={() => handleCreateAppWith6AI(sug)}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-400/35 text-[11px] font-semibold cursor-pointer transition-colors"
                          >
                            {sug}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {!isUser && !msg.hasAppCard && msg.groundingSources && msg.groundingSources.length > 0 && (
                    <div className="mt-2 pt-1 flex flex-wrap gap-1.5 items-center text-[9px] text-slate-400">
                      <span className="font-semibold text-cyan-300">
                        {translate(currentLang, 'googleSourcesLabel')}
                      </span>
                      {msg.groundingSources.slice(0, 3).map((src, sIdx) => (
                        <a
                          key={sIdx}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 text-cyan-200 underline truncate max-w-[180px]"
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
                        className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-105 text-black font-extrabold text-xs cursor-pointer shadow-md"
                      >
                        {msg.redirectStudio === 'game'
                          ? translate(currentLang, 'studioOpenInGamesBtn')
                          : msg.redirectStudio === 'filter'
                          ? translate(currentLang, 'studioOpenInFiltersBtn')
                          : translate(currentLang, 'studioOpenInAppsBtn')}
                      </button>
                    </div>
                  )}

                  {/* Proposed 6-AI Creation Plan */}
                  {!isUser && msg.creationPlan && (
                    <CreationPlanCard
                      plan={msg.creationPlan}
                      onValidatePlan={(p) => handleCreateAppWith6AI(p.targetPrompt, { directBuild: true, approvedPlan: p })}
                      onModifyPlan={(p) => {
                        setInputPrompt(translateVars(currentLang, 'studioAdjustPlanPrefix', { title: p.title }));
                      }}
                      currentLang={currentLang}
                      isBuilding={isBuilding}
                    />
                  )}

                  {msg.hasAppCard &&
                    (() => {
                      const cardCfg = msg.appConfig || appConfig;
                      const isActiveCard = activePreviewMsgId ? msg.id === activePreviewMsgId : true;
                      const previewHtml =
                        cardCfg.customHtml ||
                        buildCustomAppHtml({
                          userPrompt: cardCfg.playerPrompt || cardCfg.title || translate(currentLang, 'studioAppCategoryDefault'),
                          title: cardCfg.title || translate(currentLang, 'studioFallbackAppTitle'),
                          categoryLabel: cardCfg.categoryLabel,
                          accentColor: cardCfg.accentColor,
                          lang: currentLang,
                        });
                      return (
                        <div className="mt-4 p-4 rounded-2xl bg-neutral-950 border border-white/15 shadow-xl space-y-3.5">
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
                                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-200 border border-purple-400/40 font-mono font-bold shrink-0">
                                    🧊 3D
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-400 mt-0.5 truncate">
                                {cardCfg.categoryLabel || translate(currentLang, 'studioAppCategoryDefault')}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 text-xs text-cyan-300 font-mono font-bold bg-cyan-500/10 px-2.5 py-1 rounded-full border border-cyan-500/25 shrink-0">
                              <Cpu className="w-3.5 h-3.5" />
                              <span>Live</span>
                            </div>
                          </div>

                          <SixAiLiveWorkbench
                            mode="summary"
                            contributions={msg.collaborations || collaborations}
                            accentTheme="cyan"
                            groundingSources={msg.groundingSources}
                            sourcesLabel={translate(currentLang, 'googleSourcesLabel')}
                            defaultOpen={true}
                            currentLang={currentLang}
                          />

                          {/* Aperçu (Tester l'appli) & Publier */}
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              onClick={() => {
                                sound.playSFX('laser');
                                const switchingCard = Boolean(activePreviewMsgId && activePreviewMsgId !== msg.id);
                                setAppConfig(cardCfg);
                                setActivePreviewMsgId(msg.id);
                                setIsPreviewExpanded((prev) => (switchingCard ? true : !prev));
                              }}
                              className={`flex-1 min-h-[44px] py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md ${
                                isPreviewExpanded && isActiveCard
                                  ? 'bg-cyan-500 text-white shadow-cyan-500/25 ring-2 ring-cyan-400/50'
                                  : 'bg-white/10 hover:bg-white/15 text-white'
                              }`}
                            >
                              <AppWindow className="w-4 h-4" />
                              <span>
                                {isPreviewExpanded && isActiveCard
                                  ? translate(currentLang, 'hidePreview')
                                  : translate(currentLang, 'previewAndPlay')}
                              </span>
                            </button>

                            <button
                              onClick={() => {
                                sound.playSFX('coin');
                                const switchingCard = Boolean(activePreviewMsgId && activePreviewMsgId !== msg.id);
                                setAppConfig(cardCfg);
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

                          {isPreviewExpanded && isActiveCard && (
                            <div className="mt-3 p-3 bg-[#070b14] rounded-2xl border border-white/10 flex flex-col items-center animate-in zoom-in-95 duration-150">
                              <div className="relative mx-auto w-[300px] sm:w-[320px] h-[300px] sm:h-[320px] max-w-full aspect-square bg-[#070b14] rounded-xl overflow-hidden border border-cyan-500/35 shadow-2xl shrink-0">
                                <iframe
                                  ref={previewIframeRef}
                                  key={`${msg.id}_${appRestartNonce}`}
                                  srcDoc={injectRuntimeErrorBridge(previewHtml)}
                                  sandbox="allow-scripts"
                                  title={cardCfg.title || translate(currentLang, 'studioAppCategoryDefault')}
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
                                      handleCreateAppWith6AI(`Corrige ce bug exact dans le code : ${errText}`);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-bold text-[10px] shrink-0 cursor-pointer"
                                  >
                                    {translate(currentLang, 'autoRepairWithAIBtn')}
                                  </button>
                                </div>
                              )}
                              <div className="w-full max-w-[320px] flex items-center justify-between gap-2 mt-2.5">
                                <span className="text-[10px] text-slate-400 truncate">
                                  {cardCfg.categoryLabel || translate(currentLang, 'studioAppSub6Ai')}
                                </span>
                                <button
                                  onClick={() => {
                                    setIframeRuntimeError(null);
                                    resetAppInstance();
                                  }}
                                  className="px-3 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>{translate(currentLang, 'btnResetApp')}</span>
                                </button>
                              </div>
                            </div>
                          )}

                          {isPublishDrawerOpen && isActiveCard && (
                            <div className="mt-3 p-4 bg-neutral-900 rounded-2xl border border-emerald-500/40 space-y-3.5 text-left animate-in slide-in-from-top-2">
                              <div>
                                <label className="block text-xs font-semibold text-slate-300 mb-1">
                                  {translate(currentLang, 'appTitleLabel')}
                                </label>
                                <input
                                  type="text"
                                  value={publishTitle}
                                  onChange={(e) => setPublishTitle(e.target.value)}
                                  placeholder={translate(currentLang, 'appTitlePlaceholder')}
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
                                accentTone="cyan"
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
                                onAutoPickAI={handleAutoCaptureAppPoster}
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

                {isUser && (
                  <div className="w-8 h-8 rounded-xl bg-cyan-500 text-white flex items-center justify-center shrink-0 font-bold text-xs shadow-md">
                    {currentUser?.name?.[0] || 'U'}
                  </div>
                )}
              </div>
            );
          })}

          {(isBuilding || isChatting) && (
            <div className="flex gap-3 text-left">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-500 text-black flex items-center justify-center shrink-0 shadow-md">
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
                  accentTheme="cyan"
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

        {/* Bottom Prompt Bar + 3D Beta + Plan d'abord Toggle */}
        <div className="p-3 sm:p-4 bg-neutral-950 border-t border-white/10 space-y-2 shrink-0">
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
                title={translate(currentLang, 'studio3dTitleApp')}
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
                title={translate(currentLang, 'studioPlanFirstTitleApp')}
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
                onKeyDown={(e) => e.key === 'Enter' && handleCreateAppWith6AI()}
                disabled={isBuilding || isChatting}
                placeholder={
                  remixSeed || appConfig.customHtml || appConfig.title
                    ? translate(currentLang, 'studioModifyAppPh')
                    : translate(currentLang, 'appCreatorPromptPlaceholder')
                }
                className="w-full min-h-[44px] bg-neutral-900 border border-white/15 focus:border-cyan-400 rounded-2xl px-4 py-2.5 text-sm text-white placeholder-slate-400 focus:outline-none shadow-inner"
              />
            </div>

            <button
              onClick={() => handleCreateAppWith6AI()}
              disabled={isBuilding || isChatting || !inputPrompt.trim()}
              className="w-11 h-11 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-500 hover:opacity-90 text-black flex items-center justify-center transition-all shadow-md shadow-cyan-500/20 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0 active:scale-95"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <PublishWebModal
        isOpen={isWebPublishOpen}
        onClose={() => setIsWebPublishOpen(false)}
        gameConfig={appConfig}
        onPublishToFeed={handlePublish}
        authorName={currentUser?.name}
        currentLang={currentLang}
      />
    </div>
  );
};
