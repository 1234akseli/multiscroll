import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Presentation,
  Upload,
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Check,
  Sparkles,
  Music2,
  Image as ImageIcon,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Edit3,
  Eye,
  FileText,
} from 'lucide-react';
import { MediaItem, SlideItem, SlideSectionItem, PresentationMeta } from '../types/feed';
import { sound } from '../utils/audioEngine';
import { sanitizeAvatar } from '../utils/avatars';
import { UserAccount } from '../utils/storage';
import { SupportedLang, translate, translateVars } from '../utils/i18n';
import { AppliedAudioMeta } from './SoundPickerModal';
import { resolvePostTitle } from '../utils/postDefaults';
import { sanitizeInappropriateWords } from '../utils/accountValidation';
import { PublishInteractionToggles } from './PublishInteractionToggles';
import { AuthenticSlideCanvas } from './AuthenticSlideCanvas';
import { ThumbnailSelector } from './ThumbnailSelector';
import { renderBestPptSlideThumbnailAI } from '../utils/smartThumbnailEngine';

interface PowerPointModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPublishPresentation: (post: MediaItem) => Promise<boolean> | boolean | void;
  currentUser?: UserAccount;
  currentLang?: SupportedLang;
  isGuest?: boolean;
  onRequireAuth?: () => void;
  onOpenDraftSoundPicker?: (
    draftTitle: string,
    currentAudio: AppliedAudioMeta | null,
    onSelect: (audio: AppliedAudioMeta) => void
  ) => void;
}

interface ImportedSourceInfo {
  fileName: string;
  format: string;
  extractedImagesCount: number;
}

export const PowerPointModal: React.FC<PowerPointModalProps> = ({
  isOpen,
  onClose,
  onPublishPresentation,
  currentUser,
  currentLang = 'fr',
  isGuest = false,
  onRequireAuth,
  onOpenDraftSoundPicker,
}) => {
  const [deckTitle, setDeckTitle] = useState<string>('');
  const [selectedAudio, setSelectedAudio] = useState<AppliedAudioMeta | null>(null);
  const [topic, setTopic] = useState<string>('');
  const [themeColor, setThemeColor] = useState<string>('#06b6d4');
  const [soundtrack, setSoundtrack] = useState<'lofi' | 'ambient' | 'synth' | 'cyberpunk'>('lofi');
  const [activeSlideIndex, setActiveSlideIndex] = useState<number>(0);
  const [isUploadingFile, setIsUploadingFile] = useState<boolean>(false);
  const [isGeneratingDeck, setIsGeneratingDeck] = useState<boolean>(false);
  const [uploadingImageKey, setUploadingImageKey] = useState<string | null>(null);
  const [sourceFileInfo, setSourceFileInfo] = useState<ImportedSourceInfo | null>(null);
  const [desiredSlideCount, setDesiredSlideCount] = useState<number>(4);
  const [desiredSectionsPerSlide, setDesiredSectionsPerSlide] = useState<number>(2);
  const [allowComments, setAllowComments] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'preview' | 'edit'>('preview');
  const [isFullscreenPreview, setIsFullscreenPreview] = useState<boolean>(false);
  const [showGeneratorDrawer, setShowGeneratorDrawer] = useState<boolean>(false);
  const [customPosterUrl, setCustomPosterUrl] = useState<string>('');
  const [posterSource, setPosterSource] = useState<'ai' | 'custom' | null>(null);
  const [posterLabel, setPosterLabel] = useState<string | null>(null);
  const [isCapturingThumb, setIsCapturingThumb] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const slideImageInputRef = useRef<HTMLInputElement | null>(null);
  const sectionImageInputRef = useRef<HTMLInputElement | null>(null);
  const pendingSectionImgIdxRef = useRef<number | null>(null);

  const [slides, setSlides] = useState<SlideItem[]>([]);

  useEffect(() => {
    if (!isOpen) {
      setSelectedAudio(null);
      setDeckTitle('');
      setTopic('');
      setSourceFileInfo(null);
      setSlides([]);
      setActiveSlideIndex(0);
      setAllowComments(true);
      setErrorMessage(null);
      setIsUploadingFile(false);
      setIsGeneratingDeck(false);
      setUploadingImageKey(null);
      setViewMode('preview');
      setIsFullscreenPreview(false);
      setShowGeneratorDrawer(false);
      setCustomPosterUrl('');
      setPosterSource(null);
      setPosterLabel(null);
      setIsCapturingThumb(false);
    }
  }, [isOpen]);

  // Keyboard navigation while previewing slides inside modal or fullscreen diaporama
  useEffect(() => {
    if (!isOpen || slides.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase() || '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        setActiveSlideIndex((prev) => Math.min(slides.length - 1, prev + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setActiveSlideIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'Escape' && isFullscreenPreview) {
        e.preventDefault();
        setIsFullscreenPreview(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, slides.length, isFullscreenPreview]);

  if (!isOpen) return null;

  const uploadImageFileToServer = async (file: File): Promise<string | null> => {
    if (!file.type.startsWith('image/') && !/\.(png|jpe?g|webp|gif|svg)$/i.test(file.name)) {
      setErrorMessage(translate(currentLang, 'pptErrBadImg'));
      return null;
    }
    try {
      const buf = await file.arrayBuffer();
      const resp = await fetch('/api/upload/raw', {
        method: 'POST',
        headers: {
          'Content-Type': file.type || 'image/png',
          'x-filename': encodeURIComponent(file.name),
        },
        body: buf,
      });
      if (resp.ok) {
        const data = await resp.json().catch(() => null);
        if (data?.url) return String(data.url);
      }
    } catch {
      // Fallback below
    }
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
  };

  const handleAddSlide = () => {
    sound.playSFX('coin');
    const nextNum = slides.length + 1;
    const newSlide: SlideItem = {
      id: `s_${Date.now()}_${nextNum}`,
      slideNumber: nextNum,
      title: translateVars(currentLang, 'pptSlideDefaultTitle', { n: nextNum }),
      subtitle: '',
      bodyText: '',
      sections: [],
      bulletPoints: [],
      themeColor,
    };
    setSlides([...slides, newSlide]);
    setActiveSlideIndex(slides.length);
    setViewMode('edit');
  };

  const handleRemoveSlide = (index: number) => {
    sound.playSFX('laser');
    const updated = slides
      .filter((_, i) => i !== index)
      .map((s, idx) => ({
        ...s,
        slideNumber: idx + 1,
      }));
    setSlides(updated);
    setActiveSlideIndex(Math.max(0, Math.min(index, updated.length - 1)));
  };

  const handleUpdateCurrentSlide = (field: keyof SlideItem, value: any) => {
    setSlides((prev) =>
      prev.map((s, idx) => (idx === activeSlideIndex ? { ...s, [field]: value } : s))
    );
  };

  const handleAddSections = (countToAdd: number) => {
    sound.playSFX('coin');
    setSlides((prev) =>
      prev.map((s, idx) => {
        if (idx !== activeSlideIndex) return s;
        const existing = Array.isArray(s.sections) ? [...s.sections] : [];
        for (let i = 0; i < countToAdd; i++) {
          const num = existing.length + 1;
          existing.push({
            id: `sec_${Date.now()}_${idx}_${num}`,
            heading: translateVars(currentLang, 'pptSectionDefaultHeading', { n: num }),
            body: '',
          });
        }
        return { ...s, sections: existing };
      })
    );
  };

  const handleUpdateSection = (secIdx: number, patch: Partial<SlideSectionItem>) => {
    setSlides((prev) =>
      prev.map((s, idx) => {
        if (idx !== activeSlideIndex) return s;
        const list = Array.isArray(s.sections) ? [...s.sections] : [];
        if (!list[secIdx]) return s;
        list[secIdx] = { ...list[secIdx], ...patch };
        return { ...s, sections: list };
      })
    );
  };

  const handleRemoveSection = (secIdx: number) => {
    sound.playSFX('laser');
    setSlides((prev) =>
      prev.map((s, idx) => {
        if (idx !== activeSlideIndex) return s;
        const list = (s.sections || []).filter((_, j) => j !== secIdx);
        return { ...s, sections: list };
      })
    );
  };

  const handleGenerateStructuredDeck = async () => {
    setErrorMessage(null);
    const slideCount = Math.max(1, Math.min(30, Math.floor(Number(desiredSlideCount) || 4)));
    const sectionsPerSlide = Math.max(1, Math.min(12, Math.floor(Number(desiredSectionsPerSlide) || 2)));
    setDesiredSlideCount(slideCount);
    setDesiredSectionsPerSlide(sectionsPerSlide);
    setIsGeneratingDeck(true);
    sound.playSFX('coin');

    try {
      const effectiveTopic = topic.trim() || deckTitle.trim() || translate(currentLang, 'pptDefaultTopic');
      const effectiveTitle = deckTitle.trim() || effectiveTopic;
      const resp = await fetch('/api/presentation/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: effectiveTitle,
          topic: effectiveTopic,
          slideCount,
          sectionsPerSlide,
          accentColor: themeColor,
          lang: currentLang,
        }),
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.success || !Array.isArray(data.slides) || data.slides.length === 0) {
        setErrorMessage(data?.error || translate(currentLang, 'pptGenStructErr'));
        return;
      }
      sound.playSFX('levelup');
      setSourceFileInfo(null);
      setSlides(data.slides);
      if (!deckTitle.trim() && data.deckTitle) setDeckTitle(data.deckTitle);
      if (!topic.trim() && data.topic) setTopic(data.topic);
      setActiveSlideIndex(0);
      setViewMode('edit');
    } catch {
      setErrorMessage(translate(currentLang, 'pptGenNetErr'));
    } finally {
      setIsGeneratingDeck(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!/\.(pptx|ppt|pdf|odp|ppsx)$/i.test(file.name)) {
      setErrorMessage(translate(currentLang, 'pptBadFileFormatErr'));
      sound.playSFX('wasted');
      if (e.target) e.target.value = '';
      return;
    }

    setIsUploadingFile(true);
    try {
      const arrayBuf = await file.arrayBuffer();
      const resp = await fetch('/api/presentation/parse', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'x-filename': encodeURIComponent(file.name),
          'x-accent-color': themeColor,
        },
        body: arrayBuf,
      });

      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.success && Array.isArray(data.slides) && data.slides.length > 0) {
        sound.playSFX('levelup');
        const ext = String(data.sourceFormat || file.name.split('.').pop() || 'pptx').toLowerCase();
        setSourceFileInfo({
          fileName: file.name,
          format: ext,
          extractedImagesCount: Number(data.extractedImagesCount) || 0,
        });
        const baseName = file.name.replace(/\.[^/.]+$/, '');
        setDeckTitle(data.deckTitle || baseName);
        if (!topic.trim()) setTopic(data.topic || baseName);
        setSlides(data.slides);
        setActiveSlideIndex(0);
        setViewMode('preview');
        setShowGeneratorDrawer(false);
      } else {
        setErrorMessage(data?.error || translate(currentLang, 'pptParseReadErr'));
        sound.playSFX('wasted');
      }
    } catch {
      setErrorMessage(translate(currentLang, 'pptParseNetErr'));
      sound.playSFX('wasted');
    } finally {
      setIsUploadingFile(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleSlideImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = '';
    if (!file) return;
    setUploadingImageKey('slide');
    const url = await uploadImageFileToServer(file);
    setUploadingImageKey(null);
    if (url) {
      sound.playSFX('coin');
      handleUpdateCurrentSlide('imageUrl', url);
    }
  };

  const handleSectionImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const secIdx = pendingSectionImgIdxRef.current;
    pendingSectionImgIdxRef.current = null;
    if (e.target) e.target.value = '';
    if (!file || secIdx === null) return;
    setUploadingImageKey(`sec_${secIdx}`);
    const url = await uploadImageFileToServer(file);
    setUploadingImageKey(null);
    if (url) {
      sound.playSFX('coin');
      handleUpdateSection(secIdx, { imageUrl: url });
    }
  };

  const handlePublish = async () => {
    if (isGuest || !currentUser?.isLoggedIn || currentUser?.provider === 'guest') {
      onRequireAuth?.();
      return;
    }
    if (slides.length === 0) {
      setErrorMessage(translate(currentLang, 'pptPublishEmptyErr'));
      sound.playSFX('laser');
      return;
    }

    const titleMod = sanitizeInappropriateWords(deckTitle);
    const topicMod = sanitizeInappropriateWords(topic);
    if (titleMod.blockedDangerous || topicMod.blockedDangerous) {
      setErrorMessage(titleMod.reason || topicMod.reason || translate(currentLang, 'errDangerousContentBlocked'));
      sound.playSFX('laser');
      return;
    }

    let dangerousSlideReason: string | undefined;
    const sanitizedSlides: SlideItem[] = slides.map((s) => {
      const st = sanitizeInappropriateWords(s.title);
      const ss = sanitizeInappropriateWords(s.subtitle || '');
      const sb = sanitizeInappropriateWords(s.bodyText || '');
      const sic = sanitizeInappropriateWords(s.imageCaption || '');
      const sn = sanitizeInappropriateWords(s.speakerNotes || '');
      const bullets = (s.bulletPoints || []).map((b) => sanitizeInappropriateWords(b));

      const sanitizedSections: SlideSectionItem[] = (s.sections || []).map((sec) => {
        const sh = sanitizeInappropriateWords(sec.heading || '');
        const sbody = sanitizeInappropriateWords(sec.body || '');
        const scap = sanitizeInappropriateWords(sec.imageCaption || '');
        const secDanger = [sh, sbody, scap].find((m) => m.blockedDangerous);
        if (secDanger && !dangerousSlideReason) dangerousSlideReason = secDanger.reason;
        return {
          ...sec,
          heading: sh.sanitized,
          body: sbody.sanitized,
          ...(sec.imageCaption ? { imageCaption: scap.sanitized } : {}),
        };
      });

      const foundDanger = [st, ss, sb, sic, sn, ...bullets].find((m) => m.blockedDangerous);
      if (foundDanger && !dangerousSlideReason) dangerousSlideReason = foundDanger.reason;

      return {
        ...s,
        title: st.sanitized,
        subtitle: s.subtitle ? ss.sanitized : s.subtitle,
        bodyText: s.bodyText ? sb.sanitized : s.bodyText,
        imageCaption: s.imageCaption ? sic.sanitized : s.imageCaption,
        speakerNotes: s.speakerNotes ? sn.sanitized : s.speakerNotes,
        bulletPoints: bullets.map((b) => b.sanitized),
        sections: sanitizedSections,
        ...(s.canvas ? { canvas: s.canvas } : {}),
      };
    });

    if (dangerousSlideReason) {
      setErrorMessage(dangerousSlideReason);
      sound.playSFX('laser');
      return;
    }

    setErrorMessage(null);
    sound.playSFX('levelup');

    const realAuthorName = currentUser?.name || translate(currentLang, 'creatorLabel');
    const cleanDeckTitle = resolvePostTitle(
      titleMod.sanitized || sourceFileInfo?.fileName.replace(/\.[^/.]+$/, '') || '',
      currentLang
    );
    const cleanTopic = topicMod.sanitized.trim();
    const firstSlideImage =
      sanitizedSlides.find((s) => Boolean(s.canvas?.renderedImageUrl))?.canvas?.renderedImageUrl ||
      sanitizedSlides.find((s) => Boolean(s.imageUrl))?.imageUrl ||
      sanitizedSlides.flatMap((s) => s.sections || []).find((sec) => Boolean(sec.imageUrl))?.imageUrl;

    let resolvedPosterUrl = customPosterUrl.trim();
    if (!resolvedPosterUrl) {
      setIsCapturingThumb(true);
      try {
        const aiThumb = await renderBestPptSlideThumbnailAI(sanitizedSlides, cleanDeckTitle);
        if (aiThumb?.url) resolvedPosterUrl = aiThumb.url;
      } finally {
        setIsCapturingThumb(false);
      }
    }
    const finalPoster = resolvedPosterUrl || firstSlideImage;

    const presentationMeta: PresentationMeta = {
      deckTitle: cleanDeckTitle,
      authorName: realAuthorName,
      slidesCount: sanitizedSlides.length,
      slides: sanitizedSlides,
      topic: cleanTopic,
      currentSlideIndex: 0,
      ...(sourceFileInfo
        ? {
            sourceFileName: sourceFileInfo.fileName,
            sourceFormat: sourceFileInfo.format,
            isAuthenticImport: true,
          }
        : {}),
    };

    const newPost: MediaItem = {
      id: `ppt_${Date.now()}`,
      type: 'presentation',
      category: 'powerpoint',
      title: cleanDeckTitle,
      caption: '',
      tags: cleanTopic ? ['PowerPoint', cleanTopic.replace(/\s+/g, '')] : ['PowerPoint'],
      allowComments,
      author: {
        name: realAuthorName,
        username: currentUser?.username || 'creator',
        avatar: sanitizeAvatar(currentUser?.avatar, currentUser?.provider),
        verified: true,
      },
      mediaUrl: finalPoster || firstSlideImage || '/logo.png',
      ...(finalPoster ? { posterUrl: finalPoster } : {}),
      duration: sanitizedSlides.length * 10,
      isUserUploaded: true,
      presentationMeta,
      audio: selectedAudio?.audio || {
        id: `aud_ppt_${Date.now()}`,
        title: cleanDeckTitle,
        artist: realAuthorName,
        soundType: soundtrack,
      },
      ...(selectedAudio?.audioUrl ? { audioUrl: selectedAudio.audioUrl } : {}),
      likes: 0,
      commentsCount: 0,
      bookmarksCount: 0,
      sharesCount: 0,
      userLiked: false,
      comments: [],
      createdAt: new Date().toISOString(),
    };

    const ok = await onPublishPresentation(newPost);
    if (ok !== false) {
      setDeckTitle('');
      setTopic('');
      setSelectedAudio(null);
      setSlides([]);
      setSourceFileInfo(null);
      onClose();
    }
  };

  const currentSlide = slides[activeSlideIndex] || slides[0];
  const currentSections = currentSlide?.sections || [];
  const hasAuthenticCanvas = Boolean(currentSlide?.canvas);

  const renderAuthenticViewerStage = (_isModalFull: boolean) => {
    if (!currentSlide) return null;
    if (currentSlide.canvas) {
      return <AuthenticSlideCanvas slide={currentSlide} />;
    }

    // Manual slide stage (only when user manually created or generated slides without a PPTX/PDF canvas)
    return (
      <div
        className="w-full h-full max-w-[680px] mx-auto aspect-video bg-neutral-950 border border-white/15 rounded-xl p-5 flex flex-col justify-between text-left overflow-hidden shadow-2xl"
        style={{ borderTop: `3px solid ${currentSlide.themeColor || themeColor}` }}
      >
        <div className="flex items-center justify-between text-[11px] text-slate-400 pb-2 border-b border-white/10 shrink-0">
          <span className="font-semibold text-slate-200 truncate">
            {deckTitle || currentSlide.title}
          </span>
          <span className="font-mono tabular-nums text-slate-400">
            {currentSlide.slideNumber} / {slides.length}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar py-3 space-y-2.5">
          {currentSlide.imageUrl && (
            <img
              src={currentSlide.imageUrl}
              alt={currentSlide.imageCaption || currentSlide.title}
              className="w-full max-h-40 object-contain rounded-lg bg-black/50"
            />
          )}
          <h2 className="text-lg font-black text-white leading-tight">{currentSlide.title}</h2>
          {currentSlide.subtitle && (
            <p className="text-xs text-slate-300 font-medium">{currentSlide.subtitle}</p>
          )}
          {currentSlide.bodyText && (
            <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-line">
              {currentSlide.bodyText}
            </p>
          )}
          {currentSections.length > 0 && (
            <div className="space-y-2 pt-1">
              {currentSections.map((sec, sIdx) => (
                <div key={sec.id || sIdx} className="p-2.5 rounded-lg bg-white/[0.04] border border-white/10 space-y-1">
                  <div className="text-xs font-bold text-white">{sec.heading}</div>
                  {sec.body && (
                    <p className="text-[11px] text-slate-300 leading-relaxed whitespace-pre-line">
                      {sec.body}
                    </p>
                  )}
                  {sec.imageUrl && (
                    <img
                      src={sec.imageUrl}
                      alt={sec.heading}
                      className="w-full max-h-28 object-contain rounded bg-black/40"
                    />
                  )}
                </div>
              ))}
            </div>
          )}
          {currentSlide.bulletPoints && currentSlide.bulletPoints.length > 0 && (
            <ul className="space-y-1 pt-1 list-disc list-inside text-xs text-slate-200">
              {currentSlide.bulletPoints.map((bp, i) => (
                <li key={i}>{bp}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none overflow-hidden">
      <div
        className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-900 border-0 rounded-none flex flex-col overflow-hidden text-left"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pptx,.ppt,.pdf,.odp,.ppsx"
          onChange={handleFileUpload}
          className="hidden"
        />
        <input
          ref={slideImageInputRef}
          type="file"
          accept="image/*"
          onChange={handleSlideImageUpload}
          className="hidden"
        />
        <input
          ref={sectionImageInputRef}
          type="file"
          accept="image/*"
          onChange={handleSectionImageUpload}
          className="hidden"
        />

        {/* Header */}
        <div className="px-3 py-2 border-b border-white/10 flex items-center justify-between gap-3 shrink-0 bg-neutral-950/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-500 via-orange-500 to-rose-600 flex items-center justify-center text-white shrink-0">
              <Presentation className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">
                {translate(currentLang, 'pptTitle')}
              </h3>
              <p className="text-[11px] text-slate-400 truncate font-mono">
                {sourceFileInfo
                  ? `${sourceFileInfo.fileName} · ${translateVars(currentLang, 'pptSlidesCount', { n: slides.length })}`
                  : slides.length > 0
                  ? translateVars(currentLang, 'pptSlidesCount', { n: slides.length })
                  : 'PPTX · PPSX · PDF · ODP'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {slides.length > 0 && (
              <div className="flex items-center bg-white/5 border border-white/10 rounded-xl p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('preview')}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                    viewMode === 'preview'
                      ? 'bg-orange-500 text-black font-bold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{translate(currentLang, 'pptModeSlideshow')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('edit')}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                    viewMode === 'edit'
                      ? 'bg-orange-500 text-black font-bold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{translate(currentLang, 'pptModeEdit')}</span>
                </button>
              </div>
            )}

            {onOpenDraftSoundPicker && (
              <button
                type="button"
                onClick={() => {
                  sound.playSFX('coin');
                  onOpenDraftSoundPicker(
                    deckTitle.trim() || translate(currentLang, 'pptDraftDefault'),
                    selectedAudio,
                    (audio) => setSelectedAudio(audio)
                  );
                }}
                className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap max-w-[160px]"
              >
                <Music2 className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                <span className="truncate">
                  {selectedAudio?.audio?.title ? selectedAudio.audio.title : translate(currentLang, 'pptSoundBtn')}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label={translate(currentLang, 'close')}
              className="w-10 h-10 rounded-xl bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Workspace */}
        {slides.length === 0 ? (
          /* Clean Empty Import State — ZERO pre-installed fake template slides */
          <div className="flex-1 flex flex-col items-center justify-center p-6 overflow-y-auto bg-neutral-950">
            <div className="w-full max-w-xl space-y-5">
              {errorMessage && (
                <div className="p-3.5 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 text-xs font-semibold">
                  {errorMessage}
                </div>
              )}

              <div
                onClick={() => !isUploadingFile && fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (isUploadingFile) return;
                  const file = e.dataTransfer.files?.[0];
                  if (file) {
                    const event = {
                      target: { files: [file] },
                    } as unknown as React.ChangeEvent<HTMLInputElement>;
                    handleFileUpload(event);
                  }
                }}
                className="p-8 rounded-2xl border-2 border-dashed border-orange-500/50 hover:border-orange-400 bg-orange-500/5 hover:bg-orange-500/10 cursor-pointer transition-all flex flex-col items-center text-center gap-4 group"
              >
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-600 flex items-center justify-center text-white shadow-xl group-hover:scale-105 transition-transform">
                  {isUploadingFile ? (
                    <Loader2 className="w-7 h-7 animate-spin" />
                  ) : (
                    <Upload className="w-7 h-7" />
                  )}
                </div>

                <div className="space-y-1.5">
                  <h4 className="text-base font-bold text-white">
                    {isUploadingFile
                      ? translate(currentLang, 'pptReadingDeckMsg')
                      : translate(currentLang, 'pptImportRealTitle')}
                  </h4>
                  <p className="text-xs text-slate-400 max-w-md">
                    {translate(currentLang, 'pptImportRealDesc')}
                  </p>
                </div>

                <span className="min-h-[44px] px-6 rounded-xl bg-orange-500 hover:bg-orange-400 text-black font-bold text-xs flex items-center gap-2 whitespace-nowrap">
                  <Upload className="w-4 h-4" />
                  <span>{translate(currentLang, 'pptPickFileDeviceBtn')}</span>
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleAddSlide}
                  className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4 text-orange-400" />
                  <span>{translate(currentLang, 'pptCreateBlankSlideBtn')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowGeneratorDrawer((v) => !v)}
                  className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4 text-cyan-400" />
                  <span>{translate(currentLang, 'pptComposeTopicBtn')}</span>
                </button>
              </div>

              {showGeneratorDrawer && (
                <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                        {translate(currentLang, 'importTitleLabel')}
                      </label>
                      <input
                        type="text"
                        value={deckTitle}
                        onChange={(e) => setDeckTitle(e.target.value)}
                        placeholder={translate(currentLang, 'pptDeckTitlePh')}
                        className="w-full bg-neutral-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-400"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                        {translate(currentLang, 'pptTopicLabel')}
                      </label>
                      <input
                        type="text"
                        value={topic}
                        onChange={(e) => setTopic(e.target.value)}
                        placeholder={translate(currentLang, 'pptMainTopicPh')}
                        className="w-full bg-neutral-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-400"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 items-end">
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Slides (1–30)</label>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={desiredSlideCount}
                        onChange={(e) =>
                          setDesiredSlideCount(Math.max(1, Math.min(30, Number(e.target.value) || 1)))
                        }
                        className="w-full bg-neutral-950 border border-white/10 rounded-xl px-2.5 py-2 text-xs font-bold text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Sections / slide</label>
                      <input
                        type="number"
                        min={1}
                        max={12}
                        value={desiredSectionsPerSlide}
                        onChange={(e) =>
                          setDesiredSectionsPerSlide(
                            Math.max(1, Math.min(12, Number(e.target.value) || 1))
                          )
                        }
                        className="w-full bg-neutral-950 border border-white/10 rounded-xl px-2.5 py-2 text-xs font-bold text-white"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={isGeneratingDeck}
                      onClick={handleGenerateStructuredDeck}
                      className="col-span-2 sm:col-span-1 min-h-[38px] px-3 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-black font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {isGeneratingDeck ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Sparkles className="w-4 h-4" />
                      )}
                      <span>{isGeneratingDeck ? translate(currentLang, 'pptGeneratingBtn') : translate(currentLang, 'pptGenerateBtn')}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : viewMode === 'preview' ? (
          /* Authentic PowerPoint Slide Viewer Experience ("comme si tu regardais vraiment ton ppt") */
          <div className="flex-1 flex flex-col overflow-hidden bg-neutral-950">
            {errorMessage && (
              <div className="mx-4 mt-3 p-3 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 text-xs font-semibold shrink-0">
                {errorMessage}
              </div>
            )}

            {/* Quick Import/Title Bar */}
            <div className="px-3 py-1.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 bg-neutral-900/70 shrink-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <input
                  type="text"
                  value={deckTitle}
                  onChange={(e) => setDeckTitle(e.target.value)}
                  placeholder={translate(currentLang, 'pptPostTitlePh')}
                  className="bg-neutral-950 border border-white/10 rounded-xl px-3 py-1.5 text-xs font-semibold text-white min-w-[160px] flex-1 max-w-sm focus:outline-none focus:border-orange-400"
                />
                <button
                  type="button"
                  onClick={() => !isUploadingFile && fileInputRef.current?.click()}
                  disabled={isUploadingFile}
                  className="min-h-[34px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
                >
                  {isUploadingFile ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5 text-orange-400" />
                  )}
                  <span>{translate(currentLang, 'pptChangeFileBtn')}</span>
                </button>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-mono tabular-nums text-slate-300">
                  {activeSlideIndex + 1} / {slides.length}
                </span>
                <button
                  type="button"
                  onClick={() => setIsFullscreenPreview(true)}
                  className="min-h-[34px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>{translate(currentLang, 'pptFullscreenBtn')}</span>
                </button>
              </div>
            </div>

            {/* Central Slide Stage (maximized edge-to-edge with overlaid Prev/Next controls) */}
            <div className="flex-1 min-h-0 flex items-center justify-center p-1 sm:p-2 relative overflow-hidden">
              <button
                type="button"
                onClick={() => setActiveSlideIndex((prev) => Math.max(0, prev - 1))}
                disabled={activeSlideIndex === 0}
                aria-label={translate(currentLang, 'pptPrevSlideAria')}
                className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/65 hover:bg-black/90 disabled:opacity-20 text-white border border-white/15 flex items-center justify-center cursor-pointer z-20 transition-opacity"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <div className="w-full h-full flex items-center justify-center overflow-hidden">
                {renderAuthenticViewerStage(false)}
              </div>

              <button
                type="button"
                onClick={() => setActiveSlideIndex((prev) => Math.min(slides.length - 1, prev + 1))}
                disabled={activeSlideIndex === slides.length - 1}
                aria-label={translate(currentLang, 'pptNextSlideAria')}
                className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/65 hover:bg-black/90 disabled:opacity-20 text-white border border-white/15 flex items-center justify-center cursor-pointer z-20 transition-opacity"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Speaker Notes Strip if present */}
            {currentSlide?.speakerNotes && (
              <div className="mx-3 mb-1.5 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-[11px] text-slate-300 flex items-start gap-2 shrink-0 max-h-14 overflow-y-auto">
                <FileText className="w-3.5 h-3.5 text-orange-400 shrink-0 mt-0.5" />
                <span className="leading-snug">{currentSlide.speakerNotes}</span>
              </div>
            )}

            {/* Slide Filmstrip Thumbnails */}
            <div className="px-3 py-1.5 border-t border-white/10 bg-neutral-900/90 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
              {slides.map((s, idx) => (
                <button
                  key={s.id || idx}
                  type="button"
                  onClick={() => setActiveSlideIndex(idx)}
                  className={`relative shrink-0 w-20 h-11 rounded-lg overflow-hidden border-2 transition-all cursor-pointer bg-neutral-950 ${
                    activeSlideIndex === idx
                      ? 'border-orange-500 ring-2 ring-orange-500/30'
                      : 'border-white/15 opacity-75 hover:opacity-100'
                  }`}
                >
                  {s.canvas ? (
                    <AuthenticSlideCanvas slide={s} maxHeightPx={44} />
                  ) : (
                    <div className="w-full h-full p-1 flex flex-col justify-between text-left bg-neutral-900">
                      <span className="text-[9px] font-bold text-white line-clamp-2">{s.title}</span>
                      <span className="text-[8px] font-mono text-slate-400">#{s.slideNumber}</span>
                    </div>
                  )}
                  <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/80 text-[9px] font-mono font-bold text-white tabular-nums">
                    {idx + 1}
                  </span>
                </button>
              ))}
            </div>

            {/* Publish Footer */}
            <div className="px-3 py-2 border-t border-white/10 bg-neutral-900 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
              <div className="flex items-center gap-3">
                <PublishInteractionToggles
                  allowComments={allowComments}
                  onChangeAllowComments={setAllowComments}
                  currentLang={currentLang}
                />
              </div>
              <div className="flex items-center gap-2.5 ml-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[38px] px-4 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-slate-300 transition-colors cursor-pointer"
                >
                  {translate(currentLang, 'cancel')}
                </button>
                <button
                  type="button"
                  onClick={handlePublish}
                  className="min-h-[38px] px-5 rounded-xl bg-gradient-to-r from-orange-500 via-amber-500 to-rose-600 hover:opacity-90 text-white text-xs font-bold shadow-lg shadow-orange-500/25 flex items-center gap-2 cursor-pointer active:scale-95 transition-all"
                >
                  <Check className="w-4 h-4" />
                  <span>{translate(currentLang, 'publishPptBtn')}</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Edit Mode: Left form + Wide live proportional slide preview */
          <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
            <div className="w-full md:w-[40%] lg:w-[38%] flex flex-col border-b md:border-b-0 md:border-r border-white/10 bg-neutral-950/60 p-3 sm:p-4 overflow-y-auto no-scrollbar space-y-3.5">
              {errorMessage && (
                <div className="p-3 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 text-xs font-semibold">
                  {errorMessage}
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => !isUploadingFile && fileInputRef.current?.click()}
                  disabled={isUploadingFile}
                  className="min-h-[40px] px-3 rounded-xl border border-orange-500/40 bg-orange-500/10 hover:bg-orange-500/20 text-xs font-semibold text-orange-200 flex items-center gap-2 cursor-pointer"
                >
                  {isUploadingFile ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>{translate(currentLang, 'pptImportOtherFileBtn')}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                    {translate(currentLang, 'importTitleLabel')}
                  </label>
                  <input
                    type="text"
                    value={deckTitle}
                    onChange={(e) => setDeckTitle(e.target.value)}
                    placeholder={translate(currentLang, 'pptDeckTitlePh')}
                    className="w-full bg-neutral-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-400"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                    {translate(currentLang, 'pptTopicLabel')}
                  </label>
                  <input
                    type="text"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder={translate(currentLang, 'pptThemePh')}
                    className="w-full bg-neutral-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-400"
                  />
                </div>
              </div>

              {!hasAuthenticCanvas && (
                <div className="flex items-center justify-between text-xs bg-white/5 p-3 rounded-2xl border border-white/5">
                  <div>
                    <span className="text-[10px] text-slate-400 block mb-1">
                      {translate(currentLang, 'pptAccentColor')} :
                    </span>
                    <div className="flex gap-1.5">
                      {['#f97316', '#06b6d4', '#a855f7', '#10b981', '#f43f5e', '#eab308'].map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => {
                            setThemeColor(c);
                            handleUpdateCurrentSlide('themeColor', c);
                          }}
                          className={`w-5 h-5 rounded-full border-2 transition-transform cursor-pointer ${
                            themeColor === c ? 'scale-125 border-white' : 'border-transparent'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-400 block mb-1">
                      {translate(currentLang, 'pptMusicLabel')} :
                    </span>
                    <select
                      value={soundtrack}
                      onChange={(e) => setSoundtrack(e.target.value as any)}
                      className="bg-neutral-900 border border-white/10 rounded-xl px-2 py-1 text-[11px] text-white"
                    >
                      <option value="lofi">Lo-Fi</option>
                      <option value="ambient">Ambient</option>
                      <option value="synth">Synthwave</option>
                      <option value="cyberpunk">Electronic</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-white">
                    {translate(currentLang, 'slideLabel')} ({slides.length})
                  </span>
                  <button
                    type="button"
                    onClick={handleAddSlide}
                    className="px-2.5 py-1.5 rounded-lg bg-orange-500/20 hover:bg-orange-500/30 text-orange-300 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{translate(currentLang, 'pptAddSlide')}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
                  {slides.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setActiveSlideIndex(idx)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium shrink-0 transition-colors flex items-center gap-1.5 cursor-pointer ${
                        activeSlideIndex === idx
                          ? 'bg-orange-500 text-white font-bold shadow-md'
                          : 'bg-white/5 text-slate-400 hover:text-white'
                      }`}
                    >
                      <span>#{s.slideNumber}</span>
                      <span className="truncate max-w-[100px]">{s.title}</span>
                    </button>
                  ))}
                </div>
              </div>

              {currentSlide && (
                <div className="p-3 bg-white/5 border border-white/10 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-orange-400">
                      {translate(currentLang, 'slideLabel')} #{currentSlide.slideNumber}
                    </span>
                    {slides.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveSlide(activeSlideIndex)}
                        className="text-rose-400 hover:text-rose-300 text-[11px] flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{translate(currentLang, 'delete')}</span>
                      </button>
                    )}
                  </div>

                  {currentSlide.canvas && (
                    <p className="text-[11px] text-slate-300 bg-black/40 border border-white/10 rounded-xl p-2.5">
                      {translate(currentLang, 'pptAuthenticCanvasNote')}
                    </p>
                  )}

                  <div>
                    <label className="text-[10px] text-slate-400 block mb-0.5">
                      {translate(currentLang, 'pptSlideTitle')}
                    </label>
                    <input
                      type="text"
                      value={currentSlide.title}
                      onChange={(e) => handleUpdateCurrentSlide('title', e.target.value)}
                      className="w-full bg-neutral-900 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white"
                    />
                  </div>

                  {!currentSlide.canvas && (
                    <>
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-0.5">
                          {translate(currentLang, 'pptSubtitleField')}
                        </label>
                        <input
                          type="text"
                          value={currentSlide.subtitle || ''}
                          onChange={(e) => handleUpdateCurrentSlide('subtitle', e.target.value)}
                          className="w-full bg-neutral-900 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white"
                        />
                      </div>

                      <div>
                        <label className="text-[10px] text-slate-300 font-semibold block mb-0.5">
                          {translate(currentLang, 'pptTextContentLabel')}
                        </label>
                        <textarea
                          rows={3}
                          value={currentSlide.bodyText || ''}
                          onChange={(e) => handleUpdateCurrentSlide('bodyText', e.target.value)}
                          className="w-full bg-neutral-900 border border-white/10 rounded-xl p-2.5 text-xs text-white resize-y leading-relaxed"
                        />
                      </div>

                      <div className="p-2.5 rounded-xl bg-neutral-900/80 border border-white/10 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-semibold text-cyan-300 flex items-center gap-1">
                            <ImageIcon className="w-3.5 h-3.5" />
                            <span>Image</span>
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => slideImageInputRef.current?.click()}
                              disabled={uploadingImageKey === 'slide'}
                              className="px-2 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              {uploadingImageKey === 'slide' ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Upload className="w-3 h-3" />
                              )}
                              <span>{translate(currentLang, 'pptImportImageBtn')}</span>
                            </button>
                            {currentSlide.imageUrl && (
                              <button
                                type="button"
                                onClick={() => {
                                  handleUpdateCurrentSlide('imageUrl', undefined);
                                  handleUpdateCurrentSlide('imageCaption', undefined);
                                }}
                                className="px-2 py-1 rounded-lg bg-rose-500/20 text-rose-300 text-[10px] cursor-pointer"
                              >
                                {translate(currentLang, 'pptRemoveBtn')}
                              </button>
                            )}
                          </div>
                        </div>
                        <input
                          type="text"
                          value={currentSlide.imageUrl || ''}
                          onChange={(e) => handleUpdateCurrentSlide('imageUrl', e.target.value)}
                          placeholder={translate(currentLang, 'pptImageUrlPh')}
                          className="w-full bg-neutral-950 border border-white/10 rounded-lg px-2.5 py-1 text-[11px] text-slate-200"
                        />
                      </div>

                      <div className="p-2.5 rounded-xl bg-neutral-900/80 border border-white/10 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                            <Layers className="w-3.5 h-3.5" />
                            <span>Sections ({currentSections.length})</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleAddSections(1)}
                            className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>+1 section</span>
                          </button>
                        </div>

                        {currentSections.map((sec, sIdx) => (
                          <div
                            key={sec.id || sIdx}
                            className="p-2 rounded-xl bg-black/50 border border-white/10 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-mono font-bold text-orange-400">
                                SECTION #{sIdx + 1}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    pendingSectionImgIdxRef.current = sIdx;
                                    sectionImageInputRef.current?.click();
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-200 text-[10px] flex items-center gap-1 cursor-pointer"
                                >
                                  <ImageIcon className="w-2.5 h-2.5" />
                                  <span>Image</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveSection(sIdx)}
                                  className="text-rose-400 hover:text-rose-300 p-0.5 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                            <input
                              type="text"
                              value={sec.heading}
                              onChange={(e) => handleUpdateSection(sIdx, { heading: e.target.value })}
                              placeholder={translateVars(currentLang, 'pptSectionHeadingPh', { n: sIdx + 1 })}
                              className="w-full bg-neutral-900 border border-white/10 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white"
                            />
                            <textarea
                              rows={2}
                              value={sec.body}
                              onChange={(e) => handleUpdateSection(sIdx, { body: e.target.value })}
                              placeholder={translate(currentLang, 'pptSectionBodyPh')}
                              className="w-full bg-neutral-900 border border-white/10 rounded-lg px-2.5 py-1 text-[11px] text-slate-200 resize-y"
                            />
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  <div>
                    <label className="text-[10px] text-slate-400 block mb-0.5">
                      {translate(currentLang, 'pptNotesField')}
                    </label>
                    <input
                      type="text"
                      value={currentSlide.speakerNotes || ''}
                      onChange={(e) => handleUpdateCurrentSlide('speakerNotes', e.target.value)}
                      placeholder={translate(currentLang, 'pptNotesField')}
                      className="w-full bg-neutral-900 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-slate-300 italic"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Right Panel: Authentic Slide Preview + Publish Controls */}
            <div className="w-full md:w-[60%] lg:w-[62%] flex flex-col justify-between p-2.5 sm:p-3 bg-neutral-900 overflow-hidden">
              <div className="flex items-center justify-between text-xs text-slate-400 pb-1.5 border-b border-white/10 shrink-0">
                <span className="font-semibold text-white">
                  {translate(currentLang, 'pptPreviewTitle')}
                </span>
                <span className="font-mono tabular-nums text-orange-400">
                  {activeSlideIndex + 1} / {slides.length}
                </span>
              </div>

              <div className="flex-1 min-h-0 my-2 flex items-center justify-center overflow-hidden bg-neutral-950 rounded-2xl border border-white/10 p-1.5">
                {renderAuthenticViewerStage(false)}
              </div>

              <div className="flex items-center justify-between gap-2 pb-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveSlideIndex((prev) => Math.max(0, prev - 1))}
                  disabled={activeSlideIndex === 0}
                  className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-30 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{translate(currentLang, 'pptPrevBtn')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSlideIndex((prev) => Math.min(slides.length - 1, prev + 1))}
                  disabled={activeSlideIndex === slides.length - 1}
                  className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-30 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <span>{translate(currentLang, 'pptNextBtn')}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="pt-1 pb-1.5 shrink-0">
                <ThumbnailSelector
                  thumbnailUrl={customPosterUrl}
                  thumbnailSource={posterSource}
                  thumbnailLabel={posterLabel}
                  currentLang={currentLang}
                  onChangeThumbnail={(url, src, label) => {
                    setCustomPosterUrl(url);
                    setPosterSource(src);
                    setPosterLabel(label || null);
                  }}
                  onClearThumbnail={() => {
                    setCustomPosterUrl('');
                    setPosterSource(null);
                    setPosterLabel(null);
                  }}
                  onAutoPickAI={async () => {
                    setIsCapturingThumb(true);
                    try {
                      const aiThumb = await renderBestPptSlideThumbnailAI(slides, deckTitle);
                      if (aiThumb?.url) {
                        setCustomPosterUrl(aiThumb.url);
                        setPosterSource('ai');
                        setPosterLabel(aiThumb.label);
                        sound.playSFX('coin');
                      }
                    } finally {
                      setIsCapturingThumb(false);
                    }
                  }}
                  isGeneratingAI={isCapturingThumb}
                  compact
                  accentTone="orange"
                />
              </div>

              <div className="pt-1 shrink-0">
                <PublishInteractionToggles
                  allowComments={allowComments}
                  onChangeAllowComments={setAllowComments}
                  currentLang={currentLang}
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 shrink-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-slate-300 transition-colors cursor-pointer"
                >
                  {translate(currentLang, 'cancel')}
                </button>
                <button
                  type="button"
                  onClick={handlePublish}
                  className="min-h-[42px] px-6 rounded-xl bg-gradient-to-r from-orange-500 via-amber-500 to-rose-600 hover:opacity-90 text-white text-xs font-bold shadow-lg shadow-orange-500/25 flex items-center gap-2 cursor-pointer active:scale-95 transition-all"
                >
                  <Check className="w-4 h-4" />
                  <span>{translate(currentLang, 'publishPptBtn')}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Fullscreen Diaporama Preview Portal inside Modal */}
      {isFullscreenPreview &&
        currentSlide &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-md flex flex-col justify-between p-2 sm:p-3 select-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 text-white shrink-0 px-1">
              <div className="flex items-center gap-2 min-w-0 text-xs">
                <Presentation className="w-4 h-4 text-orange-400 shrink-0" />
                <span className="font-bold truncate">
                  {deckTitle || sourceFileInfo?.fileName || currentSlide.title}
                </span>
                <span className="text-slate-400 font-mono tabular-nums shrink-0">
                  · {activeSlideIndex + 1} / {slides.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsFullscreenPreview(false)}
                className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Minimize2 className="w-4 h-4" />
                <span>{translate(currentLang, 'pptExitBtn')}</span>
              </button>
            </div>

            <div className="relative flex-1 min-h-0 flex items-center justify-center my-1.5">
              <button
                type="button"
                onClick={() => setActiveSlideIndex((prev) => Math.max(0, prev - 1))}
                disabled={activeSlideIndex === 0}
                aria-label={translate(currentLang, 'pptPrevSlideAria')}
                className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/65 hover:bg-black/90 disabled:opacity-20 text-white border border-white/15 flex items-center justify-center cursor-pointer z-20 transition-opacity"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>

              <div className="w-full h-full flex items-center justify-center overflow-hidden">
                {renderAuthenticViewerStage(true)}
              </div>

              <button
                type="button"
                onClick={() => setActiveSlideIndex((prev) => Math.min(slides.length - 1, prev + 1))}
                disabled={activeSlideIndex === slides.length - 1}
                aria-label={translate(currentLang, 'pptNextSlideAria')}
                className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/65 hover:bg-black/90 disabled:opacity-20 text-white border border-white/15 flex items-center justify-center cursor-pointer z-20 transition-opacity"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </div>

            <div className="flex items-center justify-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 shrink-0">
              {slides.map((s, idx) => (
                <button
                  key={s.id || idx}
                  type="button"
                  onClick={() => setActiveSlideIndex(idx)}
                  className={`relative shrink-0 w-20 h-11 rounded-md overflow-hidden border-2 cursor-pointer ${
                    activeSlideIndex === idx
                      ? 'border-orange-500'
                      : 'border-white/20 opacity-65 hover:opacity-100'
                  }`}
                >
                  {s.canvas ? (
                    <AuthenticSlideCanvas slide={s} maxHeightPx={44} />
                  ) : (
                    <div className="w-full h-full p-1 bg-neutral-900 text-[9px] text-white font-semibold truncate">
                      {s.title}
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
