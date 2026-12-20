import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Sparkles,
  Camera,
  RefreshCw,
  Send,
  Users,
  CheckCircle2,
  Share2,
  Globe,
  Lock,
  Star,
  Check,
  Bot,
  Video,
  Music2,
  Box,
  ClipboardList
} from 'lucide-react';
import { CustomAIFilter, AIModelId, ThreeDFilterPreset, LensShaderMode, AICreationPlan } from '../types/ai';
import { CreationPlanCard } from './CreationPlanCard';
import { PublishInteractionToggles } from './PublishInteractionToggles';
import { RichChatText, AiUpstreamErrorBanner, AiStreamErrorInfo } from './AiMessageContent';
import { MediaItem } from '../types/feed';
import { UserAccount } from '../utils/storage';
import { sound } from '../utils/audioEngine';
import {
  analyzeFilterPrompt,
  getAIFilterContributions,
  generateLocal6AIDialogue,
  buildUnifiedCreationMessage,
  classifyStudioMessageIntent,
  isDirectNewCreationPrompt,
  detectCrossStudioMismatch,
  SixAIDialogueLine,
} from '../utils/aiConversationalEngine';
import { ThumbnailSelector } from './ThumbnailSelector';
import { captureFilterPosterAI } from '../utils/smartThumbnailEngine';
import { SupportedLang, translate, translateVars, localizeTitleAndText } from '../utils/i18n';
import { sanitizeAvatar, formatUserSignature, getSignaturePreset } from '../utils/avatars';
import {
  FaceAnchor,
  applyOpticalLensShader,
  detectFaceAnchor,
  parseFilterPrompt,
  renderARFilterCanvas,
} from '../utils/arFilterEngine';
import { ThreeDFilterOverlay } from './ThreeDFilterOverlay';
import { THREE_D_FILTER_PRESETS, inferThreeDPresetFromConfig } from '../utils/threeDFilterEngine';
import { AppliedAudioMeta } from './SoundPickerModal';
import { resolvePostTitle } from '../utils/postDefaults';
import { moderateContent, sanitizeInappropriateWords } from '../utils/accountValidation';
import { getFirebaseIdToken } from '../firebase';
import { UserSubscriptionState, QuotaKind, getOrCreateVisitorId } from '../utils/subscriptionEngine';
import {
  areFilterCreationsIdentical,
  mutateArFilterForUniqueness,
  synthesizeThemeThreeDNodes,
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

interface AIFilterStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPublishFilteredPost: (post: MediaItem) => Promise<boolean> | boolean | void;
  onUpdatePost?: (post: MediaItem) => Promise<void> | void;
  editPostTarget?: MediaItem | null;
  initial3dMode?: boolean;
  currentUser?: UserAccount;
  currentLang?: SupportedLang;
  isGuest?: boolean;
  onRequireAuth?: () => void;
  quotaRemaining?: number;
  quotaLimit?: number;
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

interface AIDeliberation {
  modelId: AIModelId;
  name: string;
  role: string;
  color: string;
  text: string;
  providerBackend?: string;
}

export interface ChatFilterMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp: string;
  filterConfig?: CustomAIFilter;
  deliberations?: AIDeliberation[];
  dialogueLines?: SixAIDialogueLine[];
  suggestions?: string[];
  groundingSources?: { title: string; uri: string }[];
  collaborationMode?: string;
  verifiedFilter?: boolean;
  hasFilterCard?: boolean;
  creationPlan?: AICreationPlan;
  aiError?: AiStreamErrorInfo | null;
  usedLiveAi?: boolean;
  retryPrompt?: string;
  redirectStudio?: 'game' | 'app' | 'filter';
  redirectPrompt?: string;
}

export const AIFilterStudioModal: React.FC<AIFilterStudioModalProps> = ({
  isOpen,
  onClose,
  onPublishFilteredPost,
  onUpdatePost,
  editPostTarget = null,
  initial3dMode = false,
  currentUser,
  currentLang = 'fr',
  isGuest = false,
  onRequireAuth,
  quotaRemaining,
  quotaLimit,
  onOpenSubscriptions,
  onQuotaStateSync,
  onConsumeQuotaLocal,
  onOpenDraftSoundPicker,
  remixSeed = null,
  prefillPrompt = null,
  onSwitchToStudio,
}) => {
  const [selectedAudio, setSelectedAudio] = useState<AppliedAudioMeta | null>(null);
  const [streamSource, setStreamSource] = useState<'studio_backdrop' | 'webcam'>('webcam');
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('user');
  const [shutterFlash, setShutterFlash] = useState<boolean>(false);
  const [hasCameraStream, setHasCameraStream] = useState<boolean>(false);
  const [cameraErrorMsg, setCameraErrorMsg] = useState<string | null>(null);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const studioQuotaChargedRef = useRef<boolean>(false);
  const lastPrefillNonceRef = useRef<number>(0);
  const activeAbortCtrlsRef = useRef<Set<AbortController>>(new Set());
  const activeTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const cancelActiveFilterRequests = () => {
    activeAbortCtrlsRef.current.forEach((c) => {
      try { c.abort(); } catch {}
    });
    activeAbortCtrlsRef.current.clear();
    activeTimersRef.current.forEach((t) => clearTimeout(t));
    activeTimersRef.current.clear();
  };

  useEffect(() => {
    return () => {
      cancelActiveFilterRequests();
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      cancelActiveFilterRequests();
      setIsChatting(false);
      setIsSynthesizing(false);
      setSelectedAudio(null);
      setPublishTitle('');
      setAllowComments(true);
      setAllowRemix(true);
      setIsPublishDrawerOpen(false);
      setCustomPosterUrl('');
      setPosterSource(null);
      setPosterLabel(null);
      lastPrefillNonceRef.current = 0;
      studioQuotaChargedRef.current = false;
      return;
    }
    fetch('/api/ai/learning?mode=filter')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.learningStats) setLearningStats(d.learningStats);
      })
      .catch(() => {});

    if (editPostTarget) {
      const baseTitle =
        editPostTarget.title ||
        editPostTarget.customFilterConfig?.filterName ||
        translate(currentLang, 'studioFallbackFilterTitle');
      const promptSeed =
        editPostTarget.customFilterConfig?.playerPrompt ||
        editPostTarget.filterApplied ||
        baseTitle;
      const parsedFallback = parseFilterPrompt(
        promptSeed,
        Boolean(editPostTarget.customFilterConfig?.is3dBeta)
      );
      const edit3d = Boolean(
        editPostTarget.customFilterConfig?.is3dBeta ||
          editPostTarget.customFilterConfig?.threeDFilterPreset ||
          initial3dMode
      );
      setIs3dBeta(edit3d);
      const seedFilter: CustomAIFilter = {
        ...parsedFallback,
        ...(editPostTarget.customFilterConfig || {}),
        filterName: baseTitle,
        description: '',
        playerPrompt: promptSeed,
        is3dBeta: edit3d,
        threeDFilterPreset: edit3d
          ? inferThreeDPresetFromConfig(editPostTarget.customFilterConfig || parsedFallback)
          : editPostTarget.customFilterConfig?.threeDFilterPreset,
      };
      const seedDelibs = getAIFilterContributions({
        filterName: baseTitle,
        playerPrompt: promptSeed,
        lang: currentLang,
      });
      const editMsgId = `msg_edit_${editPostTarget.id}`;
      setActiveFilter(seedFilter);
      activeFilterRef.current = seedFilter;
      setAiDeliberations(seedDelibs);
      setChatMessages([
        {
          id: 'msg_filt_welcome',
          sender: 'ai',
          text: translate(currentLang, 'welcomeFilterChat'),
          timestamp: translate(currentLang, 'justNow'),
          hasFilterCard: false,
        },
        {
          id: editMsgId,
          sender: 'ai',
          text: `✏️ ${translate(currentLang, 'editCreationBtn')} : « ${baseTitle} ».`,
          timestamp: translate(currentLang, 'justNow'),
          hasFilterCard: true,
          filterConfig: seedFilter,
          deliberations: seedDelibs,
          verifiedFilter: true,
        },
      ]);
      setActivePreviewMsgId(editMsgId);
      setIsPreviewExpanded(true);
      setIsPublishDrawerOpen(false);
      setPublishTitle(baseTitle);
      setPublishVisibility(editPostTarget.visibility || 'public');
      setAllowComments(editPostTarget.allowComments !== false);
      setAllowRemix(editPostTarget.allowRemix !== false);
      setCustomPrompt('');
    } else if (remixSeed) {
      const baseTitle =
        remixSeed.customFilterConfig?.filterName ||
        remixSeed.title ||
        translate(currentLang, 'studioFallbackFilterTitle');
      const remixTitle = `Remix · ${baseTitle}`.slice(0, 80);
      const promptSeed =
        remixSeed.customFilterConfig?.playerPrompt ||
        remixSeed.filterApplied ||
        remixSeed.title ||
        baseTitle;
      const remixInitSeed = Date.now() + Math.floor(Math.random() * 99991);
      const remixIs3d = Boolean(remixSeed.customFilterConfig?.is3dBeta);
      const parsedFallback = parseFilterPrompt(promptSeed, remixIs3d, {
        seed: remixInitSeed,
        isRemix: true,
        avoidFilter: remixSeed.customFilterConfig,
      });
      setIs3dBeta(remixIs3d);
      const rawOrigFilter: CustomAIFilter = {
        ...parsedFallback,
        ...(remixSeed.customFilterConfig || {}),
      };
      const mutatedRemix = mutateArFilterForUniqueness(rawOrigFilter, {
        seed: remixInitSeed,
        avoidFilter: remixSeed.customFilterConfig || rawOrigFilter,
        isRemix: true,
      });
      const seedFilter: CustomAIFilter = {
        ...mutatedRemix,
        filterName: remixTitle,
        description: '',
        playerPrompt: promptSeed,
      };
      const seedDelibs = getAIFilterContributions({
        filterName: remixTitle,
        playerPrompt: promptSeed,
        lang: currentLang,
      });
      const seedMsgId = `msg_remix_${remixSeed.id}_${Date.now()}`;
      setActiveFilter(seedFilter);
      activeFilterRef.current = seedFilter;
      setAiDeliberations(seedDelibs);
      setChatMessages([
        {
          id: 'msg_filt_welcome',
          sender: 'ai',
          text: translate(currentLang, 'welcomeFilterChat'),
          timestamp: translate(currentLang, 'justNow'),
          hasFilterCard: false,
        },
        {
          id: seedMsgId,
          sender: 'ai',
          text: `🎭 ${translateVars(currentLang, 'studioRemixFilterIntro', { title: baseTitle })}`,
          timestamp: translate(currentLang, 'justNow'),
          hasFilterCard: true,
          filterConfig: seedFilter,
          deliberations: seedDelibs,
          verifiedFilter: true,
        },
      ]);
      setActivePreviewMsgId(seedMsgId);
      setIsPreviewExpanded(true);
      setIsPublishDrawerOpen(false);
      setPublishTitle(remixTitle);
      setAllowComments(true);
      setAllowRemix(true);
      setCustomPrompt('');
    } else if (initial3dMode) {
      setIs3dBeta(true);
      const studioSeed = (Date.now() ^ Math.floor(Math.random() * 999983)) >>> 0;
      const studioTitle = translate(currentLang, 'preset3dCyberVisor');
      const parsed3d = parseFilterPrompt('cyber visor 3d neon holographic filter', true, { seed: studioSeed });
      const pCol = parsed3d.threeDPrimaryColor || parsed3d.accentColor || '#06b6d4';
      const sCol = parsed3d.threeDSecondaryColor || '#3b82f6';
      const studio3dFilter: CustomAIFilter = {
        ...parsed3d,
        filterName: studioTitle,
        is3dBeta: true,
        threeDFilterPreset: parsed3d.threeDFilterPreset || 'cyber_visor_3d',
        threeDIntensity: 95,
        threeDParticles: true,
        threeDMetallic: parsed3d.threeDMetallic ?? 0.85,
        threeDPrimaryColor: pCol,
        threeDSecondaryColor: sCol,
        accentColor: pCol,
        threeDCustomNodes:
          Array.isArray(parsed3d.threeDCustomNodes) && parsed3d.threeDCustomNodes.length > 0
            ? parsed3d.threeDCustomNodes
            : synthesizeThemeThreeDNodes('cyber visor 3d', studioSeed, pCol, sCol, 0.85),
        playerPrompt: '3D WebGL interactive filter',
        verifiedFilter: true,
      };
      const studioDelibs = getAIFilterContributions({
        filterName: studioTitle,
        playerPrompt: '3D WebGL Interactive Filter',
        lang: currentLang,
      });
      const init3dMsgId = `msg_3d_init_${Date.now()}`;
      setActiveFilter(studio3dFilter);
      activeFilterRef.current = studio3dFilter;
      setAiDeliberations(studioDelibs);
      setChatMessages([
        {
          id: 'msg_filt_welcome',
          sender: 'ai',
          text: translate(currentLang, 'btn3dFiltersDesc'),
          timestamp: translate(currentLang, 'justNow'),
          hasFilterCard: false,
        },
        {
          id: init3dMsgId,
          sender: 'ai',
          text: `🧊 ${translateVars(currentLang, 'studioInit3dFilterIntro', { label: translate(currentLang, 'btn3dFilters') })}`,
          timestamp: translate(currentLang, 'justNow'),
          hasFilterCard: true,
          filterConfig: studio3dFilter,
          deliberations: studioDelibs,
          verifiedFilter: true,
        },
      ]);
      setActivePreviewMsgId(init3dMsgId);
      setIsPreviewExpanded(true);
      setIsPublishDrawerOpen(false);
      setPublishTitle(studioTitle);
      setAllowComments(true);
      setAllowRemix(true);
      setCustomPrompt('');
    } else {
      setAllowComments(true);
      setAllowRemix(true);
      setChatMessages((prev) => {
        if (!prev.some((m) => m.id.startsWith('msg_remix_') || m.id.startsWith('msg_edit_') || m.id.startsWith('msg_3d_init_'))) return prev;
        return [
          {
            id: 'msg_filt_welcome',
            sender: 'ai',
            text: translate(currentLang, 'welcomeFilterChat'),
            timestamp: translate(currentLang, 'justNow'),
            hasFilterCard: false,
          },
        ];
      });
      setActivePreviewMsgId((prev) =>
        prev.startsWith('msg_remix_') || prev.startsWith('msg_edit_') || prev.startsWith('msg_3d_init_') ? '' : prev
      );
    }
  }, [isOpen, remixSeed, editPostTarget, initial3dMode, currentLang]);

  // 6-AI Collaboration state
  const [customPrompt, setCustomPrompt] = useState<string>('');
  const [isSynthesizing, setIsSynthesizing] = useState<boolean>(false);
  const [isChatting, setIsChatting] = useState<boolean>(false);
  const [activeAIIndex, setActiveAIIndex] = useState<number>(5);
  const [synthProgress, setSynthProgress] = useState<number>(100);
  const [liveStageTexts, setLiveStageTexts] = useState<Record<number, string>>({});
  const [liveDoneIndices, setLiveDoneIndices] = useState<number[]>([]);
  const [learningStats, setLearningStats] = useState<StudioLearningStats | null>(null);
  const [is3dBeta, setIs3dBeta] = useState<boolean>(false);
  const [alwaysPlanFirst, setAlwaysPlanFirst] = useState<boolean>(true);
  const [conversationalFeedback, setConversationalFeedback] = useState<{
    message: string;
    suggestions: string[];
  } | null>(null);

  // Active filter created by the 6 AIs (clean natural grading + real AR overlays)
  const [activeFilter, setActiveFilter] = useState<CustomAIFilter>({
    filterName: '',
    cssFilter: 'contrast(1.06) saturate(1.06)',
    overlayStyle: 'none',
    headAccessory: 'none',
    eyeAccessory: 'none',
    faceDeco: 'none',
    particlesType: 'sparkles',
    accentColor: '#ec4899',
    description: '',
    playerPrompt: '',
  });
  const activeFilterRef = useRef<CustomAIFilter>(activeFilter);
  useEffect(() => {
    activeFilterRef.current = activeFilter;
  }, [activeFilter]);

  const [aiDeliberations, setAiDeliberations] = useState<AIDeliberation[]>(() =>
    getAIFilterContributions({
      filterName: 'AR Studio',
      playerPrompt: 'AR Face Filter',
      lang: currentLang,
    })
  );

  // ChatGPT Chat Messages Thread (no pre-installed filter card until the user asks)
  const [chatMessages, setChatMessages] = useState<ChatFilterMessage[]>(() => [
    {
      id: 'msg_filt_welcome',
      sender: 'ai',
      text: translate(currentLang, 'welcomeFilterChat'),
      timestamp: translate(currentLang, 'justNow'),
      hasFilterCard: false,
    },
  ]);
  const [activePreviewMsgId, setActivePreviewMsgId] = useState<string>('');
  const [isPreviewExpanded, setIsPreviewExpanded] = useState<boolean>(true);
  const [isPublishDrawerOpen, setIsPublishDrawerOpen] = useState<boolean>(false);
  const [publishTitle, setPublishTitle] = useState<string>('');
  const [publishVisibility, setPublishVisibility] = useState<'public' | 'private' | 'friends' | 'subscribers'>('public');
  const [allowComments, setAllowComments] = useState<boolean>(true);
  const [allowRemix, setAllowRemix] = useState<boolean>(true);
  const [customPosterUrl, setCustomPosterUrl] = useState<string>('');
  const [posterSource, setPosterSource] = useState<'ai' | 'custom' | null>(null);
  const [posterLabel, setPosterLabel] = useState<string | null>(null);
  const [isCapturingThumb, setIsCapturingThumb] = useState<boolean>(false);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const handleAutoCaptureFilterPoster = async () => {
    setIsCapturingThumb(true);
    try {
      let pickedUrl: string | null = null;
      let pickedLabel = translate(currentLang, 'studioAiFilterThumbLabel');
      if (capturedUrl && !capturedUrl.startsWith('/logo.png')) {
        try {
          const blob = await fetch(capturedUrl).then((r) => r.blob());
          const upRes = await fetch('/api/upload/raw', {
            method: 'POST',
            headers: {
              'Content-Type': blob.type || 'image/jpeg',
              'x-filename': `filter_thumb_${Date.now()}.jpg`,
            },
            body: blob,
          });
          const upJson = upRes.ok ? await upRes.json().catch(() => null) : null;
          if (upJson?.url) pickedUrl = upJson.url;
        } catch {}
      }
      if (!pickedUrl) {
        const res = await captureFilterPosterAI(activeFilter);
        if (res?.url) {
          pickedUrl = res.url;
          pickedLabel = res.label;
        }
      }
      if (pickedUrl) {
        setCustomPosterUrl(pickedUrl);
        setPosterSource('ai');
        setPosterLabel(pickedLabel);
        sound.playSFX('coin');
      }
    } finally {
      setIsCapturingThumb(false);
    }
  };

  // Keep welcome message & AI deliberations in sync when user changes language
  useEffect(() => {
    setChatMessages((prev) =>
      prev.map((m) =>
        m.id === 'msg_filt_welcome'
          ? { ...m, text: translate(currentLang, 'welcomeFilterChat'), timestamp: translate(currentLang, 'justNow') }
          : m
      )
    );
    setAiDeliberations(
      getAIFilterContributions({
        filterName: activeFilter.filterName,
        playerPrompt: activeFilter.playerPrompt || activeFilter.filterName,
        lang: currentLang,
      })
    );
  }, [currentLang, activeFilter.filterName, activeFilter.playerPrompt]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const opticalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const webglCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const faceAnchorRef = useRef<FaceAnchor>({ x: 0.5, y: 0.44, scale: 1 });

  const updateActiveFilterPatch = (patch: Partial<CustomAIFilter>, targetMsgId?: string) => {
    setActiveFilter((prev) => {
      const next: CustomAIFilter = { ...prev, ...patch };
      activeFilterRef.current = next;
      return next;
    });
    if (targetMsgId || activePreviewMsgId) {
      const matchId = targetMsgId || activePreviewMsgId;
      setChatMessages((prev) =>
        prev.map((m) =>
          m.id === matchId && m.filterConfig
            ? { ...m, filterConfig: { ...m.filterConfig, ...patch } }
            : m
        )
      );
    }
  };

  const updateActive3DConfig = (patch: Partial<CustomAIFilter>, targetMsgId?: string) => {
    updateActiveFilterPatch({ ...patch, is3dBeta: true }, targetMsgId);
  };

  // Synthesize dynamic filter from player's prompt with all 6 AIs collaborating
  const handleSynthesizeFilter = (promptText?: string, options?: { directBuild?: boolean; approvedPlan?: AICreationPlan }) => {
    const raw = (promptText || customPrompt).trim();
    if (!raw || isSynthesizing || isChatting) return;

    const wants3dFromPrompt = /\b(3d|three\.?js|webgl|en 3d)\b/i.test(raw);
    const effective3dMode = Boolean(is3dBeta || wants3dFromPrompt);
    if (wants3dFromPrompt && !is3dBeta) {
      setIs3dBeta(true);
    }

    // Append User message immediately
    const userMsg: ChatFilterMessage = {
      id: `msg_u_${Date.now()}`,
      sender: 'user',
      text: raw,
      timestamp: translate(currentLang, 'justNow'),
    };
    setChatMessages((prev) => [...prev, userMsg]);
    setCustomPrompt('');
    setConversationalFeedback(null);

    const isBugRepairPromptEarly = /^corrige ce bug exact dans le code/i.test(raw);
    if (!isBugRepairPromptEarly) {
      const mismatch = detectCrossStudioMismatch(raw, 'filter', currentLang);
      if (mismatch) {
        sound.playSFX('laser');
        setChatMessages((prev) => [
          ...prev,
          {
            id: `msg_redirect_${Date.now()}`,
            sender: 'ai',
            text: mismatch.message,
            timestamp: translate(currentLang, 'justNow'),
            hasFilterCard: false,
            redirectStudio: mismatch.targetStudio,
            redirectPrompt: raw,
          },
        ]);
        setTimeout(() => chatScrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
        return;
      }
    }
    if (isGuest && !isBugRepairPromptEarly) {
      onRequireAuth?.();
      return;
    }

    if (!isBugRepairPromptEarly && typeof quotaRemaining === 'number' && quotaRemaining <= 0) {
      sound.playSFX('laser');
      const quotaMsg: ChatFilterMessage = {
        id: `msg_quota_${Date.now()}`,
        sender: 'ai',
        text: `⚠️ ${translateVars(currentLang, 'studioQuotaFiltersReachedMsg', { limit: quotaLimit || 0 })}`,
        timestamp: translate(currentLang, 'justNow'),
        hasFilterCard: false,
      };
      setChatMessages((prev) => [...prev, quotaMsg]);
      setTimeout(() => chatScrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
      onOpenSubscriptions?.();
      return;
    }

    const safetyCheck = moderateContent(raw, 'ai_prompt');
    if (!safetyCheck.allowed) {
      sound.playSFX('laser');
      const blockedMsg: ChatFilterMessage = {
        id: `msg_safe_${Date.now()}`,
        sender: 'ai',
        text: `🛡️ ${safetyCheck.reason || translate(currentLang, 'studioSafetyReqBlocked')}`,
        timestamp: translate(currentLang, 'justNow'),
        hasFilterCard: false,
      };
      setChatMessages((prev) => [...prev, blockedMsg]);
      setTimeout(() => chatScrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
      return;
    }

    const isExplicitConfirm = /^(valide|valider|lance|lance la cr[eé]ation|cr[eé]e|cr[eé]er|go|oui|ok|c'est bon|parfait|vas-y|yes|confirm|start|build|create|launch|run|do it)$/i.test(raw.trim());
    const pendingPlan = [...chatMessages].reverse().find((m) => m.creationPlan)?.creationPlan;
    if (isExplicitConfirm && pendingPlan && !options?.directBuild) {
      handleSynthesizeFilter(pendingPlan.targetPrompt, { directBuild: true, approvedPlan: pendingPlan });
      return;
    }

    const hasActiveProject = Boolean(activeFilterRef.current?.filterName && activeFilterRef.current.filterName !== 'Nouveau Filtre');
    const recentHistory = chatMessages.slice(-10).map((m) => ({ sender: m.sender, text: m.text.slice(0, 500) }));
    const isBugRepairPrompt = /^corrige ce bug exact dans le code/i.test(raw);
    const intent = classifyStudioMessageIntent(raw, 'filter', hasActiveProject);
    const shouldGoToChatOrPlan =
      !options?.directBuild &&
      !isBugRepairPrompt &&
      (intent === 'chat' || intent === 'plan' || (alwaysPlanFirst && intent === 'build'));

    // Conversational response (chat) or Creation Plan proposal before building
    if (shouldGoToChatOrPlan) {
      const resolvedIntentHint: 'chat' | 'plan' = intent === 'chat' ? 'chat' : 'plan';
      sound.playSFX('laser');
      setIsChatting(true);
      const localDialogue = generateLocal6AIDialogue(raw, 'filter', currentLang, {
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
          mode: 'filter',
          message: raw,
          lang: currentLang,
          history: recentHistory,
          currentProjectTitle: activeFilter.filterName,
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
                hasFilterCard: false,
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
          const aiChatMsg: ChatFilterMessage = {
            id: `msg_chat_${Date.now()}`,
            sender: 'ai',
            text:
              data?.unifiedMessage ||
              data?.headline ||
              localDialogue.unifiedMessage ||
              localDialogue.intro ||
              (serverIntent === 'chat'
                ? translate(currentLang, 'studioHereIsReply')
                : translate(currentLang, 'studioHereIsFilterPlan')),
            timestamp: translate(currentLang, 'justNow'),
            hasFilterCard: false,
            suggestions,
            creationPlan: planToUse,
            groundingSources: Array.isArray(data?.groundingSources) ? data.groundingSources : [],
            usedLiveAi: Boolean(data?.usedLiveAi),
            aiError: data?.aiError || null,
            retryPrompt: raw,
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
          const aiChatMsg: ChatFilterMessage = {
            id: `msg_chat_${Date.now()}`,
            sender: 'ai',
            text:
              localDialogue.unifiedMessage ||
              localDialogue.intro ||
              (resolvedIntentHint === 'chat'
                ? translate(currentLang, 'studioHereIsReply')
                : translate(currentLang, 'studioHereIsFilterPlan')),
            timestamp: translate(currentLang, 'justNow'),
            hasFilterCard: false,
            suggestions: localDialogue.suggestions,
            creationPlan: resolvedIntentHint === 'chat' ? undefined : localDialogue.plan,
            usedLiveAi: false,
            aiError: {
              status: 503,
              code: 'NETWORK_OR_TIMEOUT',
              message: translate(currentLang, 'studioAiTimeoutErr'),
              isHighDemand: true,
            },
            retryPrompt: raw,
          };
          setChatMessages((prev) => [...prev, aiChatMsg]);
          setIsChatting(false);
          setTimeout(() => chatScrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
        });
      return;
    }

    const isFreshNewBuild = isDirectNewCreationPrompt(raw) && !remixSeed && !isBugRepairPrompt;

    sound.playSFX('laser');
    setIsSynthesizing(true);
    setSynthProgress(12);
    setActiveAIIndex(0);

    // Universal procedural filter synthesis fallback with unique per-run seed
    const synthSeed = Date.now() + Math.floor(Math.random() * 99991);
    const localGenerated = parseFilterPrompt(raw, is3dBeta, {
      seed: synthSeed,
      isRemix: Boolean(remixSeed),
      avoidFilter: remixSeed?.customFilterConfig,
    });
    const localDeliberations: AIDeliberation[] = getAIFilterContributions({
      filterName: localGenerated.filterName,
      playerPrompt: raw,
      lang: currentLang,
    });

    setAiDeliberations(localDeliberations);
    setLiveStageTexts({});
    setLiveDoneIndices([]);

    const finalizeFilter = (
      resolvedConfig: CustomAIFilter,
      resolvedDelibs: AIDeliberation[],
      sources: { title: string; uri: string }[] = [],
      summaryText?: string,
      collabMode?: string,
      isVerified?: boolean,
      usedLiveAi?: boolean,
      aiError?: AiStreamErrorInfo | null
    ) => {
      setActiveAIIndex(5);
      setActiveFilter(resolvedConfig);
      activeFilterRef.current = resolvedConfig;
      setAiDeliberations(resolvedDelibs);
      setIsSynthesizing(false);
      setSynthProgress(100);
      sound.playSFX('levelup');
      setTimeout(() => sound.playSFX((resolvedConfig.soundCue as any) || 'coin'), 150);

      const newMsgId = `msg_ai_${Date.now()}`;
      const unifiedFilterText =
        summaryText ||
        buildUnifiedCreationMessage({
          mode: 'filter',
          title: resolvedConfig.filterName,
          userPrompt: raw,
          is3dBeta: resolvedConfig.is3dBeta,
          lang: currentLang,
        });
      const aiMsg: ChatFilterMessage = {
        id: newMsgId,
        sender: 'ai',
        text: unifiedFilterText,
        timestamp: translate(currentLang, 'justNow'),
        hasFilterCard: true,
        filterConfig: resolvedConfig,
        deliberations: resolvedDelibs,
        groundingSources: sources,
        collaborationMode: collabMode,
        verifiedFilter: isVerified ?? true,
        usedLiveAi: Boolean(usedLiveAi),
        aiError: aiError || null,
        retryPrompt: raw,
      };
      setChatMessages((prev) => [...prev, aiMsg]);
      setActivePreviewMsgId(newMsgId);
      setPublishTitle('');
      setIsPreviewExpanded(true);
      setIsPublishDrawerOpen(false);
      setTimeout(() => chatScrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
    };

    const apiCtrl = new AbortController();
    activeAbortCtrlsRef.current.add(apiCtrl);
    const apiTimer = setTimeout(() => apiCtrl.abort(), 75000);
    activeTimersRef.current.add(apiTimer);

    // Call real 6-AI Collaborative SSE backend with active filter & conversation context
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
            mode: 'filter',
            userPrompt: raw,
            lang: currentLang,
            currentProjectTitle: !isFreshNewBuild ? activeFilterRef.current?.filterName || undefined : undefined,
            previousFilter: hasActiveProject && !isFreshNewBuild ? activeFilterRef.current : undefined,
            conversationHistory: recentHistory,
            is3dBeta: effective3dMode,
            isRemix: Boolean(remixSeed),
            remixSourceTitle: remixSeed?.title,
            gameSeed: Date.now() + Math.floor(Math.random() * 10000),
            userUid: currentUser?.firebaseUid || currentUser?.id,
            username: currentUser?.username,
            visitorId,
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
              setSynthProgress((prev) => Math.max(prev, Math.min(99, evt.progress)));
            }
          },
        });
        clearTimeout(apiTimer);
        activeTimersRef.current.delete(apiTimer);
        activeAbortCtrlsRef.current.delete(apiCtrl);
        if (apiCtrl.signal.aborted) {
          setIsSynthesizing(false);
          return;
        }

        if (resStatus === 429 || data?.quotaExceeded) {
          setIsSynthesizing(false);
          setSynthProgress(100);
          if (data?.quotaState) onQuotaStateSync?.(data.quotaState);
          sound.playSFX('laser');
          setChatMessages((prev) => [
            ...prev,
            {
              id: `msg_quota_${Date.now()}`,
              sender: 'ai',
              text: `⚠️ ${data?.error || translate(currentLang, 'errQuotaFiltersDaily')}`,
              timestamp: translate(currentLang, 'justNow'),
              hasFilterCard: false,
            },
          ]);
          onOpenSubscriptions?.();
          return;
        }

        if (data?.moderationBlocked) {
          setIsSynthesizing(false);
          setSynthProgress(100);
          setChatMessages((prev) => [
            ...prev,
            {
              id: `msg_safe_${Date.now()}`,
              sender: 'ai',
              text: `🛡️ ${data.error || translate(currentLang, 'studioSafetyReqBlocked')}`,
              timestamp: translate(currentLang, 'justNow'),
              hasFilterCard: false,
            },
          ]);
          return;
        }
        if (data?.quotaState) {
          onQuotaStateSync?.(data.quotaState);
          studioQuotaChargedRef.current = true;
        } else {
          onConsumeQuotaLocal?.('filter');
          studioQuotaChargedRef.current = true;
        }
        if (data?.learningStats) setLearningStats(data.learningStats);
        const fc = data?.filterConfig || localGenerated;
        let newFilter: CustomAIFilter = {
          ...localGenerated,
          ...fc,
          filterName: localizeTitleAndText(fc.filterName || localGenerated.filterName, currentLang),
          cssFilter: fc.cssFilter || localGenerated.cssFilter,
          description: '',
          playerPrompt: raw,
          builtBySixAIs: true,
          is3dBeta: Boolean(effective3dMode || fc?.is3dBeta),
          canvaDesignId: typeof fc?.canvaDesignId === 'string' && fc.canvaDesignId.trim() ? fc.canvaDesignId.trim() : undefined,
          canvaDesignUrl: typeof fc?.canvaDesignUrl === 'string' && fc.canvaDesignUrl.trim() ? fc.canvaDesignUrl.trim() : undefined,
        };
        if (remixSeed && !isBugRepairPrompt && areFilterCreationsIdentical(newFilter, remixSeed.customFilterConfig)) {
          const mutated = mutateArFilterForUniqueness(newFilter, {
            seed: synthSeed + 71,
            avoidFilter: remixSeed.customFilterConfig,
            isRemix: true,
          });
          newFilter = {
            ...mutated,
            filterName: newFilter.filterName,
            description: '',
            playerPrompt: raw,
          };
        }
        const activeDelibs: AIDeliberation[] = (Array.isArray(data?.contributions) && data.contributions.length === 6)
          ? data.contributions.map((c: any, i: number) => ({
              modelId: c.modelId || localDeliberations[i]?.modelId || 'grok',
              name: c.name || localDeliberations[i]?.name || 'IA',
              role: c.role || localDeliberations[i]?.role || '',
              color: c.color || localDeliberations[i]?.color || '#06b6d4',
              text: c.text || localDeliberations[i]?.text || '',
            }))
          : localDeliberations;

        finalizeFilter(
          newFilter,
          activeDelibs,
          Array.isArray(data?.groundingSources) ? data.groundingSources : [],
          data?.unifiedMessage || data?.summary,
          data?.collaborationMode,
          Boolean(fc?.verifiedFilter ?? true),
          Boolean(data?.usedLiveAi),
          data?.aiError || null
        );
      } catch {
        clearTimeout(apiTimer);
        activeTimersRef.current.delete(apiTimer);
        activeAbortCtrlsRef.current.delete(apiCtrl);
        if (!isOpen) {
          setIsSynthesizing(false);
          return;
        }
        if (!isBugRepairPrompt && typeof quotaRemaining === 'number' && quotaRemaining <= 0) {
          setIsSynthesizing(false);
          setSynthProgress(100);
          sound.playSFX('laser');
          setChatMessages((prev) => [
            ...prev,
            {
              id: `msg_quota_${Date.now()}`,
              sender: 'ai',
              text: `⚠️ ${translateVars(currentLang, 'studioQuotaFiltersReachedMsg', { limit: quotaLimit || 0 })}`,
              timestamp: translate(currentLang, 'justNow'),
              hasFilterCard: false,
            },
          ]);
          onOpenSubscriptions?.();
          return;
        }
        onConsumeQuotaLocal?.('filter');
        studioQuotaChargedRef.current = true;
        let fallbackFilter: CustomAIFilter = {
          ...localGenerated,
          playerPrompt: raw,
          builtBySixAIs: true,
          is3dBeta: effective3dMode,
        };
        if (remixSeed && areFilterCreationsIdentical(fallbackFilter, remixSeed.customFilterConfig)) {
          fallbackFilter = {
            ...mutateArFilterForUniqueness(fallbackFilter, {
              seed: synthSeed + 97,
              avoidFilter: remixSeed.customFilterConfig,
              isRemix: true,
            }),
            filterName: fallbackFilter.filterName,
            description: '',
            playerPrompt: raw,
          };
        }
        finalizeFilter(fallbackFilter, localDeliberations, []);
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
      handleSynthesizeFilter(prefillPrompt.prompt, { directBuild: true });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isOpen, prefillPrompt, editPostTarget, remixSeed]);

  // Ensure hardware webcam tracks stop immediately on unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  // Webcam Management
  useEffect(() => {
    if (!isOpen || streamSource !== 'webcam') {
      stopCamera();
      return;
    }
    startCamera();
    return () => stopCamera();
  }, [isOpen, streamSource, cameraFacing]);

  // Re-attach srcObject cleanly whenever video element mounts or expands
  useEffect(() => {
    if (streamSource === 'webcam' && hasCameraStream && streamRef.current && videoRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
      }
      videoRef.current.play().catch(() => {});
    }
  }, [streamSource, hasCameraStream, isPreviewExpanded]);

  const startCamera = async () => {
    try {
      stopCamera();
      setCameraErrorMsg(null);
      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: cameraFacing,
          width: { ideal: 720 },
          height: { ideal: 1280 },
        },
        audio: false,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      setHasCameraStream(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
    } catch {
      setHasCameraStream(false);
      setCameraErrorMsg(translate(currentLang, 'cameraDeniedToast'));
      setStreamSource('studio_backdrop');
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setHasCameraStream(false);
  };

  const toggleCameraFacing = () => {
    sound.playSFX('laser');
    setCameraFacing((prev) => (prev === 'user' ? 'environment' : 'user'));
  };

  // Smooth FaceDetector anchor tracking (~120ms polling when live webcam is active)
  useEffect(() => {
    if (!isOpen || streamSource !== 'webcam' || !hasCameraStream) {
      faceAnchorRef.current = { x: 0.5, y: 0.44, scale: 1 };
      return;
    }
    let cancelled = false;
    const pollId = window.setInterval(async () => {
      if (cancelled || !videoRef.current) return;
      const detected = await detectFaceAnchor(videoRef.current, cameraFacing === 'user');
      if (cancelled) return;
      const target = detected || { x: 0.5, y: 0.44, scale: 1 };
      const cur = faceAnchorRef.current;
      faceAnchorRef.current = {
        x: cur.x + (target.x - cur.x) * 0.35,
        y: cur.y + (target.y - cur.y) * 0.35,
        scale: cur.scale + (target.scale - cur.scale) * 0.3,
      };
    }, 120);
    return () => {
      cancelled = true;
      window.clearInterval(pollId);
    };
  }, [isOpen, streamSource, hasCameraStream, cameraFacing]);

  // Real-time Optical Lens Shaders + Procedural AR Render Loop
  useEffect(() => {
    if (!isOpen) return;

    let animId: number;
    let frame = 0;

    const renderOverlay = () => {
      frame++;
      const curFilter = activeFilterRef.current;
      const lensMode = curFilter.lensShader || 'normal';
      const optCanvas = opticalCanvasRef.current;
      if (optCanvas && streamSource === 'webcam' && hasCameraStream && videoRef.current && videoRef.current.readyState >= 2) {
        const octx = optCanvas.getContext('2d');
        if (octx) {
          optCanvas.width = 360;
          optCanvas.height = 480;
          if (lensMode !== 'normal') {
            applyOpticalLensShader(
              videoRef.current,
              octx,
              optCanvas.width,
              optCanvas.height,
              curFilter,
              faceAnchorRef.current,
              cameraFacing === 'user',
              frame
            );
          } else {
            octx.clearRect(0, 0, optCanvas.width, optCanvas.height);
          }
        }
      } else if (optCanvas) {
        const octx = optCanvas.getContext('2d');
        if (octx && optCanvas.width > 0) octx.clearRect(0, 0, optCanvas.width, optCanvas.height);
      }

      const canvas = overlayCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          canvas.width = 360;
          canvas.height = 480;
          ctx.clearRect(0, 0, canvas.width, canvas.height);

          renderARFilterCanvas(ctx, canvas.width, canvas.height, curFilter, frame, faceAnchorRef.current);
        }
      }

      animId = requestAnimationFrame(renderOverlay);
    };

    animId = requestAnimationFrame(renderOverlay);
    return () => cancelAnimationFrame(animId);
  }, [isOpen, activeFilter, activePreviewMsgId, isPreviewExpanded, streamSource, hasCameraStream, cameraFacing]);

  // Generate snapshot helper that bakes optical shader + AR shaders + 3D WebGL into an image
  const generateSnapshot = (): string => {
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 1280;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '/logo.png';

    const usesOptical = Boolean(activeFilter.lensShader && activeFilter.lensShader !== 'normal');
    if (streamSource === 'webcam' && hasCameraStream && videoRef.current) {
      try {
        if (usesOptical && opticalCanvasRef.current && opticalCanvasRef.current.width > 0) {
          ctx.filter = 'none';
          ctx.drawImage(opticalCanvasRef.current, 0, 0, canvas.width, canvas.height);
        } else {
          ctx.filter = activeFilter.cssFilter || 'none';
          ctx.save();
          if (cameraFacing === 'user') {
            ctx.translate(canvas.width, 0);
            ctx.scale(-1, 1);
          }
          ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
          ctx.restore();
        }
      } catch {
        const grad = ctx.createRadialGradient(360, 540, 40, 360, 540, 620);
        grad.addColorStop(0, '#1e293b');
        grad.addColorStop(1, '#060913');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
    } else {
      ctx.filter = 'none';
      const grad = ctx.createRadialGradient(360, 520, 40, 360, 560, 680);
      grad.addColorStop(0, `${activeFilter.accentColor || '#06b6d4'}44`);
      grad.addColorStop(0.55, '#111827');
      grad.addColorStop(1, '#05070e');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    if (overlayCanvasRef.current) {
      ctx.filter = 'none';
      ctx.drawImage(overlayCanvasRef.current, 0, 0, canvas.width, canvas.height);
    }

    if (webglCanvasRef.current) {
      try {
        ctx.filter = 'none';
        ctx.drawImage(webglCanvasRef.current, 0, 0, canvas.width, canvas.height);
      } catch {
        // Ignore cross-frame GPU read issues
      }
    }

    // Stamp creator custom signature cleanly at bottom right
    const sigText = formatUserSignature({
      signature: currentUser?.signature,
      username: currentUser?.username,
      name: currentUser?.name,
    });
    const sigPreset = getSignaturePreset(currentUser?.signatureStyle);
    const sigAccent = currentUser?.signatureAccent || sigPreset.accentDefault || '#f59e0b';
    ctx.save();
    ctx.font = '700 22px system-ui, -apple-system, sans-serif';
    const displaySig = `${sigPreset.prefix} ${sigText}`;
    const textW = ctx.measureText(displaySig).width;
    const padX = 18;
    const boxW = Math.min(canvas.width - 40, textW + padX * 2);
    const boxX = canvas.width - boxW - 22;
    const boxY = canvas.height - 64;
    ctx.fillStyle = 'rgba(7, 11, 20, 0.72)';
    ctx.strokeStyle = sigAccent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (typeof (ctx as any).roundRect === 'function') {
      (ctx as any).roundRect(boxX, boxY, boxW, 42, 12);
    } else {
      ctx.rect(boxX, boxY, boxW, 42);
    }
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(displaySig, canvas.width - 22 - padX, boxY + 21, canvas.width - 76);
    ctx.restore();

    try {
      return canvas.toDataURL('image/jpeg', 0.9);
    } catch {
      return '/logo.png';
    }
  };

  const handleCapturePhoto = () => {
    sound.playSFX('levelup');
    setShutterFlash(true);
    setTimeout(() => setShutterFlash(false), 200);
    const dataUrl = generateSnapshot();
    setCapturedUrl(dataUrl);
  };

  // Publish Filtered Post (or update existing filter creation)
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
    const resolvedConfig: CustomAIFilter = {
      ...activeFilter,
      filterName: finalTitle || activeFilter.filterName,
      description: '',
      builtBySixAIs: true,
      is3dBeta: Boolean(activeFilter.is3dBeta || activeFilter.threeDFilterPreset || is3dBeta),
      threeDFilterPreset:
        activeFilter.is3dBeta || activeFilter.threeDFilterPreset || is3dBeta
          ? inferThreeDPresetFromConfig(activeFilter)
          : undefined,
    };

    const uploadSnapshotIfNeeded = async (rawSrc: string): Promise<string> => {
      if (!rawSrc || (!rawSrc.startsWith('data:') && !rawSrc.startsWith('blob:'))) return rawSrc;
      try {
        const blob = await fetch(rawSrc).then((r) => r.blob());
        const upRes = await fetch('/api/upload/raw', {
          method: 'POST',
          headers: {
            'Content-Type': blob.type || 'image/jpeg',
            'x-filename': `filter_studio_${Date.now()}.jpg`,
          },
          body: blob,
        });
        if (upRes.ok) {
          const data = await upRes.json();
          if (data?.url) return data.url;
        }
      } catch {}
      return rawSrc;
    };

    if (remixSeed && !editPostTarget && areFilterCreationsIdentical(resolvedConfig, remixSeed.customFilterConfig)) {
      sound.playSFX('laser');
      setIsPublishDrawerOpen(false);
      setChatMessages((prev) => [
        ...prev,
        {
          id: `msg_remix_dup_${Date.now()}`,
          sender: 'ai',
          text: translate(currentLang, 'studioRemixDupFilterErr'),
          timestamp: translate(currentLang, 'justNow'),
          hasFilterCard: false,
        },
      ]);
      setTimeout(() => chatScrollRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
      return;
    }

    if (editPostTarget && onUpdatePost) {
      const persistedMedia = capturedUrl ? await uploadSnapshotIfNeeded(capturedUrl) : editPostTarget.mediaUrl;
      const updatedPost: MediaItem = {
        ...editPostTarget,
        title: finalTitle,
        visibility: finalVis,
        allowComments,
        allowRemix,
        mediaUrl: persistedMedia,
        filterApplied: resolvedConfig.filterName || undefined,
        customFilterConfig: resolvedConfig,
        ...(selectedAudio?.audioUrl ? { audioUrl: selectedAudio.audioUrl, audio: selectedAudio.audio } : {}),
      };
      await onUpdatePost(updatedPost);
      setCapturedUrl(null);
      setSelectedAudio(null);
      onClose();
      return;
    }

    const rawSnapshot = capturedUrl || generateSnapshot();
    const finalMedia = await uploadSnapshotIfNeeded(rawSnapshot);
    const resolvedPosterUrl =
      customPosterUrl.trim() ||
      (await captureFilterPosterAI(resolvedConfig))?.url ||
      finalMedia;

    const newPost: MediaItem = {
      id: `filt_cam_${Date.now()}`,
      type: 'photo',
      category: 'camera',
      studioQuotaConsumed: studioQuotaChargedRef.current,
      title: finalTitle,
      caption: '',
      tags: resolvedConfig.is3dBeta ? ['3D', 'WebGL', 'AR', '6AI', 'MultiScroll'] : ['AR', '6AI', 'MultiScroll'],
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
      mediaUrl: finalMedia,
      posterUrl: resolvedPosterUrl,
      duration: 15,
      isUserUploaded: true,
      audio: selectedAudio?.audio || {
        id: `aud_filt_${Date.now()}`,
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
      filterApplied: resolvedConfig.filterName || undefined,
      customFilterConfig: resolvedConfig,
      ...(remixSeed
        ? {
            remixedFrom: {
              postId: remixSeed.id,
              title: remixSeed.filterApplied || remixSeed.title || translate(currentLang, 'studioFallbackFilterTitle'),
              authorUsername: remixSeed.author?.username || 'creator',
            },
          }
        : {}),
    };

    const ok = await onPublishFilteredPost(newPost);
    if (ok !== false) {
      studioQuotaChargedRef.current = false;
      setCapturedUrl(null);
      setSelectedAudio(null);
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none overflow-hidden animate-fadeIn">
      {shutterFlash && (
        <div className="absolute inset-0 bg-white z-50 pointer-events-none shutter-flash" />
      )}

      <div 
        className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-900 border-0 rounded-none flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="p-3 sm:p-4 border-b border-white/10 bg-neutral-950 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 via-indigo-500 to-rose-500 flex items-center justify-center text-white shadow-lg shadow-rose-500/20 shrink-0">
              <Camera className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2 flex-wrap">
                <span className="truncate">{translate(currentLang, 'filterStudioTitle')}</span>
                <span className="text-[10px] bg-rose-500/20 text-rose-300 font-bold px-2 py-0.5 rounded-full border border-rose-500/30 shrink-0">
                  {translate(currentLang, 'filterLiveBadge')}
                </span>
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                {translate(currentLang, 'studioFilterUnifiedSub')}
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
                    activeFilter.filterName || translate(currentLang, 'studioFallbackFilterTitle'),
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
                title={translate(currentLang, 'studioQuotaFiltersTitle')}
              >
                🎭 {quotaRemaining}/{quotaLimit}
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
            <span className="text-[10px] font-bold text-rose-300 shrink-0 mr-1">{translate(currentLang, 'step1AIsLabel')}</span>
            {aiDeliberations.map((c, idx) => {
              const isCurrent = isSynthesizing && activeAIIndex === idx;
              const isDone = !isSynthesizing || activeAIIndex > idx;
              return (
                <div 
                  key={c.modelId} 
                  className={`flex items-center gap-1.5 shrink-0 px-2 py-0.5 rounded-lg border text-[10px] font-semibold transition-all ${
                    isCurrent
                      ? 'bg-rose-500/25 border-rose-400 scale-105 shadow-md text-white'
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

          {learningStats && !isSynthesizing && (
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

          {isSynthesizing && (
            <span className="text-[10px] bg-rose-500/20 text-rose-300 px-2 py-0.5 rounded-full border border-rose-500/40 font-mono shrink-0 ml-2 tabular-nums">
              {synthProgress}%
            </span>
          )}
        </div>

        {/* Conversational ChatGPT Chat Stream */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 bg-neutral-900/90 no-scrollbar smooth-scroll-panel">
          {chatMessages.map((msg) => {
            const isUser = msg.sender === 'user';
            const cardFilter = msg.filterConfig || activeFilter;
            const isActiveCard = activePreviewMsgId ? msg.id === activePreviewMsgId : true;

            return (
              <div
                key={msg.id}
                className={`flex gap-3 text-left ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {/* AI Avatar */}
                {!isUser && (
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-rose-500 to-indigo-500 text-white flex items-center justify-center shrink-0 shadow-md">
                    <Bot className="w-4 h-4" />
                  </div>
                )}

                {/* Message Bubble */}
                <div
                  className={`max-w-[88%] sm:max-w-[80%] rounded-2xl p-4 shadow-lg ${
                    isUser
                      ? 'bg-gradient-to-r from-rose-600 to-pink-600 text-white ml-auto'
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
                      disabled={isSynthesizing || isChatting}
                      onRetry={() =>
                        handleSynthesizeFilter(msg.retryPrompt || translate(currentLang, 'studioRetryFilterPrompt'), {
                          directBuild: Boolean(msg.hasFilterCard),
                        })
                      }
                    />
                  )}

                  {/* Quick clickable ideas & reference sources below unified reply */}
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
                            onClick={() => handleSynthesizeFilter(sug)}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-orange-500/15 hover:bg-orange-500/25 text-orange-200 border border-orange-400/35 text-[11px] font-semibold cursor-pointer transition-colors"
                          >
                            {sug}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {!isUser && !msg.hasFilterCard && msg.groundingSources && msg.groundingSources.length > 0 && (
                    <div className="mt-2 pt-1 flex flex-wrap gap-1.5 items-center text-[9px] text-slate-400">
                      <span className="font-semibold text-rose-300">{translate(currentLang, 'googleSourcesLabel')}</span>
                      {msg.groundingSources.slice(0, 3).map((src, sIdx) => (
                        <a
                          key={sIdx}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 text-rose-200 underline truncate max-w-[180px]"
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
                          : msg.redirectStudio === 'app'
                          ? translate(currentLang, 'studioOpenInAppsBtn')
                          : translate(currentLang, 'studioOpenInFiltersBtn')}
                      </button>
                    </div>
                  )}

                  {/* Proposed 6-AI Creation Plan */}
                  {!isUser && msg.creationPlan && (
                    <CreationPlanCard
                      plan={msg.creationPlan}
                      onValidatePlan={(p) => handleSynthesizeFilter(p.targetPrompt, { directBuild: true, approvedPlan: p })}
                      onModifyPlan={(p) => {
                        setCustomPrompt(translateVars(currentLang, 'studioAdjustFilterPrefix', { title: p.title }));
                      }}
                      currentLang={currentLang}
                      isBuilding={isSynthesizing}
                    />
                  )}

                  {/* Interactive Filter Result Card (isolated per card) */}
                  {msg.hasFilterCard && (
                    <div className="mt-4 p-4 rounded-2xl bg-neutral-950 border border-white/15 shadow-xl space-y-3.5">
                      {/* Card Header */}
                      <div className="flex items-center justify-between border-b border-white/10 pb-3">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-sm sm:text-base font-bold text-white font-display">
                              {localizeTitleAndText(cardFilter.filterName, currentLang)}
                            </h4>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 font-mono font-bold">
                              {translate(currentLang, 'arVerifiedBadge')}
                            </span>
                            {cardFilter.is3dBeta && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 font-mono font-bold">
                                🧊 3D
                              </span>
                            )}
                            {cardFilter.canvaDesignUrl && /^(\/uploads\/|https?:\/\/|data:image\/)/i.test(cardFilter.canvaDesignUrl) && (
                              <a
                                href={cardFilter.canvaDesignUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-[10px] px-2.5 py-0.5 rounded-full bg-teal-500/20 text-teal-200 border border-teal-400/40 font-semibold hover:bg-teal-500/30 transition-colors"
                              >
                                <img
                                  src={cardFilter.canvaDesignUrl}
                                  alt={translate(currentLang, 'studioCanvaLayerLabel')}
                                  className="w-4 h-4 rounded-sm object-cover border border-white/20"
                                  loading="lazy"
                                />
                                <span>{translate(currentLang, 'studioCanvaLayerLabel')} ↗</span>
                              </a>
                            )}
                          </div>
                        </div>
                      </div>

                      <SixAiLiveWorkbench
                        mode="summary"
                        contributions={msg.deliberations || aiDeliberations}
                        accentTheme="rose"
                        groundingSources={msg.groundingSources}
                        sourcesLabel={translate(currentLang, 'googleSourcesLabel')}
                        defaultOpen={true}
                        currentLang={currentLang}
                      />

                      {/* THE TWO MAIN BUTTONS: APERÇU (TESTER) & PUBLIER */}
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          onClick={() => {
                            sound.playSFX('laser');
                            const switching = activePreviewMsgId && activePreviewMsgId !== msg.id;
                            setActiveFilter(cardFilter);
                            activeFilterRef.current = cardFilter;
                            setActivePreviewMsgId(msg.id);
                            setIsPreviewExpanded((prev) => (switching ? true : !prev));
                          }}
                          className={`flex-1 min-h-[44px] py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md ${
                            isPreviewExpanded && isActiveCard
                              ? 'bg-rose-500 text-white shadow-rose-500/25 ring-2 ring-rose-400/50'
                              : 'bg-white/10 hover:bg-white/15 text-white'
                          }`}
                        >
                          <Camera className="w-4 h-4" />
                          <span>{isPreviewExpanded && isActiveCard ? translate(currentLang, 'hidePreview') : translate(currentLang, 'previewCameraBtn')}</span>
                        </button>

                        <button
                          onClick={() => {
                            sound.playSFX('coin');
                            const switching = activePreviewMsgId && activePreviewMsgId !== msg.id;
                            setActiveFilter(cardFilter);
                            activeFilterRef.current = cardFilter;
                            if (switching) setPublishTitle('');
                            setActivePreviewMsgId(msg.id);
                            setIsPublishDrawerOpen((prev) => (switching ? true : !prev));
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

                      {/* Interactive Camera / Face Tracking Preview (Aperçu) */}
                      {isPreviewExpanded && isActiveCard && (
                        <div className="mt-3 p-3 bg-black rounded-2xl border border-white/10 flex flex-col items-center animate-in zoom-in-95 duration-150">
                          {/* Stream Source Selector */}
                          <div className="w-full max-w-[340px] flex items-center justify-between mb-2">
                            <div className="flex items-center gap-1.5 bg-neutral-900 p-1 rounded-xl border border-white/10">
                              <button
                                onClick={() => {
                                  sound.playSFX('laser');
                                  setStreamSource('webcam');
                                }}
                                className={`min-h-[40px] px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all ${
                                  streamSource === 'webcam'
                                    ? 'bg-rose-500 text-white shadow-sm'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                <Video className="w-3.5 h-3.5" />
                                <span>{translate(currentLang, 'webcamLabel')}</span>
                              </button>
                              <button
                                onClick={() => {
                                  sound.playSFX('laser');
                                  setStreamSource('studio_backdrop');
                                }}
                                className={`min-h-[40px] px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all ${
                                  streamSource === 'studio_backdrop'
                                    ? 'bg-rose-500 text-white shadow-sm'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                <span>Studio</span>
                              </button>
                            </div>

                            {streamSource === 'webcam' && (
                              <button
                                onClick={toggleCameraFacing}
                                className="w-11 h-11 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                                title={translate(currentLang, 'switchCameraTitle')}
                              >
                                <RefreshCw className="w-4 h-4" />
                              </button>
                            )}
                          </div>

                          {cameraErrorMsg && (
                            <div className="w-full max-w-[340px] mb-2 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/30 text-[11px] text-amber-200 text-center">
                              {translate(currentLang, 'cameraDeniedToast')}
                            </div>
                          )}

                          {/* Live Video / Studio Canvas Box */}
                          <div className="relative mx-auto w-full max-w-[340px] aspect-[3/4] bg-neutral-950 rounded-2xl overflow-hidden border border-white/20 shadow-2xl flex items-center justify-center">
                            {/* Studio Radial Gradient Backdrop when camera is off */}
                            <div
                              style={{
                                background: `radial-gradient(circle at 50% 42%, ${cardFilter.accentColor || '#06b6d4'}33 0%, #0f172a 58%, #040711 100%)`,
                                filter: cardFilter.cssFilter,
                              }}
                              className={`absolute inset-0 transition-opacity ${
                                streamSource === 'studio_backdrop' || !hasCameraStream ? 'opacity-100' : 'opacity-0 pointer-events-none'
                              }`}
                            />

                            {/* Live Webcam feed */}
                            <video
                              ref={videoRef}
                              playsInline
                              muted
                              autoPlay
                              style={{ filter: cardFilter.cssFilter }}
                              className={`absolute inset-0 w-full h-full object-cover ${
                                cameraFacing === 'user' ? 'scale-x-[-1]' : ''
                              } ${
                                streamSource === 'webcam' &&
                                hasCameraStream &&
                                (!cardFilter.lensShader || cardFilter.lensShader === 'normal')
                                  ? 'opacity-100'
                                  : 'opacity-0 pointer-events-none'
                              }`}
                            />

                            {/* Real-time Optical Lens Shader Canvas (bulge/pinch/mirror/kaleidoscope/pixel/thermal/vhs/beauty) */}
                            <canvas
                              ref={opticalCanvasRef}
                              className={`absolute inset-0 w-full h-full object-cover pointer-events-none z-[5] ${
                                streamSource === 'webcam' &&
                                hasCameraStream &&
                                cardFilter.lensShader &&
                                cardFilter.lensShader !== 'normal'
                                  ? 'opacity-100'
                                  : 'opacity-0'
                              }`}
                            />

                            {/* AR Procedural Shaders Overlay */}
                            <canvas
                              ref={overlayCanvasRef}
                              className="absolute inset-0 w-full h-full object-cover pointer-events-none z-10"
                            />

                            {/* Interactive Three.js 3D WebGL Filter Overlay */}
                            {(cardFilter.is3dBeta || cardFilter.threeDFilterPreset || is3dBeta) && (
                              <ThreeDFilterOverlay
                                config={cardFilter}
                                interactive
                                onCanvasReady={(c) => {
                                  webglCanvasRef.current = c;
                                }}
                                className="z-20"
                              />
                            )}
                          </div>

                          {/* Optical Lens Quick Switcher */}
                          <div className="w-full max-w-[340px] mt-2 flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
                            {(
                              [
                                { id: 'normal', label: translate(currentLang, 'lensNormal') },
                                { id: 'beauty', label: translate(currentLang, 'lensBeauty') },
                                { id: 'bulge', label: translate(currentLang, 'lensBulge') },
                                { id: 'pinch', label: translate(currentLang, 'lensPinch') },
                                { id: 'mirror_split', label: translate(currentLang, 'lensMirror') },
                                { id: 'kaleidoscope', label: translate(currentLang, 'lensKaleido') },
                                { id: 'chromatic', label: translate(currentLang, 'lensPrism') },
                                { id: 'pixelate', label: translate(currentLang, 'lensPixel') },
                                { id: 'vhs', label: translate(currentLang, 'lensVhs') },
                                { id: 'thermal', label: translate(currentLang, 'lensFlir') },
                                { id: 'halftone', label: translate(currentLang, 'lensManga') },
                              ] as Array<{ id: LensShaderMode; label: string }>
                            ).map((lens) => {
                              const activeLens = (cardFilter.lensShader || 'normal') === lens.id;
                              return (
                                <button
                                  key={lens.id}
                                  type="button"
                                  onClick={() => {
                                    sound.playSFX('coin');
                                    updateActiveFilterPatch({ lensShader: lens.id }, msg.id);
                                  }}
                                  className={`px-2 py-1 rounded-lg text-[10px] font-bold whitespace-nowrap border cursor-pointer transition-all ${
                                    activeLens
                                      ? 'bg-rose-500 text-white border-rose-300 shadow-sm'
                                      : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                                  }`}
                                >
                                  {lens.label}
                                </button>
                              );
                            })}
                          </div>

                          {/* Live 3D WebGL Preset & Shader Controls */}
                          {(cardFilter.is3dBeta || cardFilter.threeDFilterPreset || is3dBeta) && (
                            <div className="w-full max-w-[340px] mt-2.5 p-2.5 rounded-xl bg-neutral-900/90 border border-cyan-500/30 space-y-2 text-left">
                              <div className="flex items-center justify-between text-[10px] font-bold text-cyan-300">
                                <span className="flex items-center gap-1">
                                  <Box className="w-3.5 h-3.5" />
                                  <span>{translate(currentLang, 'btn3dFilters')} · WebGL</span>
                                </span>
                                <span className="font-mono text-white">
                                  {Math.round(cardFilter.threeDIntensity ?? 90)}%
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                                {THREE_D_FILTER_PRESETS.map((preset) => {
                                  const selectedPreset =
                                    cardFilter.threeDFilterPreset || inferThreeDPresetFromConfig(cardFilter);
                                  const isSel = selectedPreset === preset.id;
                                  return (
                                    <button
                                      key={preset.id}
                                      type="button"
                                      onClick={() => {
                                        sound.playSFX('coin');
                                        const styleSeed = (Date.now() + Math.floor(Math.random() * 99991)) >>> 0;
                                        const stylePrompt = `${preset.id.replace(/_/g, ' ')} ${cardFilter.playerPrompt || ''}`.trim();
                                        updateActive3DConfig(
                                          {
                                            threeDFilterPreset: preset.id as ThreeDFilterPreset,
                                            threeDPrimaryColor: preset.primaryColor,
                                            threeDSecondaryColor: preset.secondaryColor,
                                            accentColor: preset.accentHex,
                                            threeDCustomNodes: synthesizeThemeThreeDNodes(
                                              stylePrompt,
                                              styleSeed,
                                              preset.primaryColor,
                                              preset.secondaryColor,
                                              cardFilter.threeDMetallic ?? 0.82
                                            ),
                                          },
                                          msg.id
                                        );
                                      }}
                                      className={`px-2 py-1 rounded-lg text-[10px] font-bold whitespace-nowrap border cursor-pointer transition-all ${
                                        isSel
                                          ? 'bg-cyan-500 text-black border-cyan-300 shadow-sm'
                                          : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                                      }`}
                                    >
                                      {translate(currentLang, preset.labelKey as any)}
                                    </button>
                                  );
                                })}
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <input
                                  type="range"
                                  min={40}
                                  max={160}
                                  value={Math.round(cardFilter.threeDIntensity ?? 95)}
                                  onChange={(e) =>
                                    updateActive3DConfig({ threeDIntensity: Number(e.target.value) }, msg.id)
                                  }
                                  className="flex-1 min-w-[80px] accent-cyan-400 cursor-pointer h-1.5"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateActive3DConfig(
                                      { threeDParticles: cardFilter.threeDParticles === false },
                                      msg.id
                                    )
                                  }
                                  className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                                    cardFilter.threeDParticles !== false
                                      ? 'bg-fuchsia-500/20 border-fuchsia-400 text-fuchsia-200'
                                      : 'bg-white/5 border-white/10 text-slate-400'
                                  }`}
                                >
                                  {translate(currentLang, 'studio3dParticlesBtn')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateActive3DConfig(
                                      { threeDMetallic: (cardFilter.threeDMetallic ?? 0.85) > 0.5 ? 0.2 : 0.9 },
                                      msg.id
                                    )
                                  }
                                  className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                                    (cardFilter.threeDMetallic ?? 0.85) > 0.5
                                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                                      : 'bg-white/5 border-white/10 text-slate-400'
                                  }`}
                                >
                                  {translate(currentLang, 'studio3dChromeBtn')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    sound.playSFX('coin');
                                    const mutated = mutateArFilterForUniqueness(cardFilter, {
                                      seed: (Date.now() ^ Math.floor(Math.random() * 999983)) >>> 0,
                                      avoidFilter: cardFilter,
                                      isRemix: false,
                                    });
                                    updateActive3DConfig(mutated, msg.id);
                                  }}
                                  className="px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer bg-cyan-500/20 border-cyan-400 text-cyan-200 hover:bg-cyan-500/30"
                                >
                                  {translate(currentLang, 'studio3dVariantBtn')}
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Shutter Capture Button */}
                          <div className="w-full max-w-[340px] flex items-center justify-center pt-3">
                            <button
                              onClick={handleCapturePhoto}
                              className="min-h-[44px] px-6 py-2.5 rounded-full bg-gradient-to-r from-rose-500 to-pink-500 hover:opacity-95 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-rose-500/25 cursor-pointer active:scale-95 transition-all"
                            >
                              <Camera className="w-4 h-4" />
                              <span>{capturedUrl ? translate(currentLang, 'retakePhoto') : translate(currentLang, 'takePhotoFilter')}</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Inline Publishing Drawer (Opened with "Publier") */}
                      {isPublishDrawerOpen && isActiveCard && (
                        <div className="mt-3 p-4 bg-neutral-900 rounded-2xl border border-emerald-500/40 space-y-3.5 text-left animate-in slide-in-from-top-2">
                          <div>
                            <label className="block text-xs font-semibold text-slate-300 mb-1">
                              {translate(currentLang, 'postTitleLabel')}
                            </label>
                            <input
                              type="text"
                              value={publishTitle}
                              onChange={(e) => setPublishTitle(e.target.value)}
                              placeholder={translate(currentLang, 'postTitlePlaceholder')}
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
                            accentTone="fuchsia"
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
                            onAutoPickAI={handleAutoCaptureFilterPoster}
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

                          <div className="pt-1">
                            <button
                              onClick={() => handlePublish()}
                              className="w-full min-h-[44px] py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:opacity-90 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition-all cursor-pointer active:scale-95"
                            >
                              <Check className="w-4 h-4" />
                              <span>
                                {editPostTarget
                                  ? translate(currentLang, 'saveChangesBtn')
                                  : translate(currentLang, 'confirmPublishFeedFull')}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* User Avatar */}
                {isUser && (
                  <div className="w-8 h-8 rounded-xl bg-rose-500 text-white flex items-center justify-center shrink-0 font-bold text-xs shadow-md">
                    {currentUser?.name?.[0] || 'U'}
                  </div>
                )}
              </div>
            );
          })}

          {/* Thinking / Live 6-AI Synthesizing / Chatting State */}
          {(isSynthesizing || isChatting) && (
            <div className="flex gap-3 text-left">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-orange-500 to-rose-500 text-white flex items-center justify-center shrink-0 shadow-md">
                <Bot className="w-4 h-4" />
              </div>
              {isSynthesizing ? (
                <SixAiLiveWorkbench
                  mode="live"
                  contributions={aiDeliberations}
                  activeAIIndex={activeAIIndex}
                  progress={synthProgress}
                  liveTexts={liveStageTexts}
                  doneIndices={liveDoneIndices}
                  accentTheme="rose"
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

        {/* Bottom Prompt Bar */}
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
                      onClick={() => handleSynthesizeFilter(sug)}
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
                    ? 'bg-gradient-to-r from-fuchsia-500/25 to-cyan-500/25 border-fuchsia-400 text-fuchsia-100'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
                title={translate(currentLang, 'studio3dTitleFilter')}
              >
                <Box className="w-3.5 h-3.5 text-fuchsia-300" />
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
                title={translate(currentLang, 'studioPlanFirstTitleFilter')}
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
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSynthesizeFilter()}
                disabled={isSynthesizing || isChatting}
                placeholder={
                  remixSeed || activeFilter.filterName
                    ? translate(currentLang, 'studioModifyFilterPh')
                    : translate(currentLang, 'filterPromptInputPlaceholder')
                }
                className="w-full min-h-[44px] bg-neutral-900 border border-white/15 focus:border-orange-400 rounded-2xl px-4 py-2.5 text-sm text-white placeholder-slate-400 focus:outline-none shadow-inner"
              />
            </div>

            <button
              onClick={() => handleSynthesizeFilter()}
              disabled={isSynthesizing || isChatting || !customPrompt.trim()}
              className="w-11 h-11 rounded-2xl bg-gradient-to-r from-orange-500 to-rose-500 hover:opacity-90 text-white flex items-center justify-center transition-all shadow-md shadow-orange-500/20 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0 active:scale-95"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
