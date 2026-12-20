/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import {
  X,
  Camera,
  CheckCircle2,
  Printer,
  Copy,
  Check,
  ExternalLink,
  ShieldCheck,
  Scale,
  Cpu,
  Baby,
  Lock,
  Sliders,
  Download,
  RotateCcw,
} from 'lucide-react';
import { sound } from '../utils/audioEngine';
import { SupportedLang, translate } from '../utils/i18n';
import { storage } from '../utils/storage';

interface PrivacyPolicyModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentLang?: SupportedLang;
}

export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({
  isOpen,
  onClose,
  currentLang = 'fr',
}) => {
  const [activeSection, setActiveSection] = useState<string>('mentions');
  const [copiedUrl, setCopiedUrl] = useState<boolean>(false);
  const [personalizationEnabled, setPersonalizationEnabled] = useState<boolean>(() =>
    storage.isPersonalizationEnabled()
  );
  const [privacyNotice, setPrivacyNotice] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  if (!isOpen) return null;

  const sections = [
    { id: 'mentions', label: translate(currentLang, 'privSecMentions') },
    { id: 'data', label: translate(currentLang, 'privSecData') },
    { id: 'google', label: translate(currentLang, 'privSecGoogle') },
    { id: 'camera', label: translate(currentLang, 'privSecCamera') },
    { id: 'ai', label: translate(currentLang, 'privSecAi') },
    { id: 'legal', label: translate(currentLang, 'privSecLegal') },
    { id: 'retention', label: translate(currentLang, 'privSecRetention') },
    { id: 'minors', label: translate(currentLang, 'privSecMinors') },
    { id: 'rights', label: translate(currentLang, 'privSecRights') },
    { id: 'contact', label: translate(currentLang, 'privSecContact') },
  ];

  const scrollToSection = (sectionId: string) => {
    sound.playSFX('coin');
    setActiveSection(sectionId);
    const el = document.getElementById(`policy-sec-${sectionId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handlePrint = () => {
    sound.playSFX('laser');
    window.print();
  };

  const handleCopyPublicPrivacyUrl = () => {
    sound.playSFX('coin');
    const url = `${typeof window !== 'undefined' ? window.location.origin : ''}/privacy.html`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2500);
  };

  const handleTogglePersonalization = () => {
    const next = !personalizationEnabled;
    storage.setPersonalizationEnabled(next);
    setPersonalizationEnabled(next);
    sound.playSFX('coin');
    setPrivacyNotice(
      next ? translate(currentLang, 'algoEnabledLabel') : translate(currentLang, 'algoPausedLabel')
    );
  };

  const handleResetInterests = () => {
    storage.resetInterestProfile();
    sound.playSFX('laser');
    setPrivacyNotice(translate(currentLang, 'algoResetBtn') + ' ✓');
  };

  const handleClearWatchHistory = () => {
    storage.clearWatchProgress();
    sound.playSFX('laser');
    setPrivacyNotice(translate(currentLang, 'algoClearWatchBtn') + ' ✓');
  };

  const handleExportMyData = () => {
    sound.playSFX('coin');
    const snapshot = storage.exportUserDataSnapshot();
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `multiscroll_privacy_export_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setPrivacyNotice(translate(currentLang, 'algoExportDataBtn') + ' ✓');
  };

  return (
    <div className="fixed inset-0 z-60 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none animate-fadeIn overflow-hidden">
      <div
        className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-900 border-0 rounded-none flex flex-col overflow-hidden text-left relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between gap-2 bg-black/40 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/logo.png"
              alt="MultiScroll"
              className="w-10 h-10 rounded-2xl object-contain shadow-lg shadow-cyan-500/20 border border-white/20 shrink-0 multiscroll-logo-adaptive p-0.5"
            />
            <div className="min-w-0">
              <h3 className="font-bold text-white text-sm sm:text-lg flex items-center gap-2 flex-wrap">
                <span className="truncate">{translate(currentLang, 'privacyTitle')}</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono border border-emerald-500/30 shrink-0">
                  CGU · RGPD · LCEN · DSA · CCPA
                </span>
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                {translate(currentLang, 'privHeaderSubtitle')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyPublicPrivacyUrl}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-200 text-xs font-semibold transition-colors cursor-pointer"
              title={translate(currentLang, 'privCopyLinkTitle')}
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedUrl ? translate(currentLang, 'privLinkCopied') : translate(currentLang, 'privLinkLabel')}</span>
            </button>

            <a
              href="/terms.html"
              target="_blank"
              rel="noreferrer"
              className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-orange-500/15 hover:bg-orange-500/25 border border-orange-400/30 text-orange-200 text-xs font-semibold transition-colors"
              title="Conditions Générales d'Utilisation (CGU)"
            >
              <span>CGU</span>
              <ExternalLink className="w-3 h-3" />
            </a>

            <a
              href="/privacy.html"
              target="_blank"
              rel="noreferrer"
              className="hidden md:flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-semibold transition-colors"
              title={translate(currentLang, 'privOpenPageTitle')}
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            <button
              type="button"
              onClick={handlePrint}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              title={translate(currentLang, 'privPrintTitle')}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-colors cursor-pointer"
              aria-label={translate(currentLang, 'close')}
              title={translate(currentLang, 'close')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Section Navigation */}
        <div className="flex items-center gap-1.5 overflow-x-auto p-2.5 border-b border-white/10 bg-black/20 no-scrollbar shrink-0 text-xs">
          {sections.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => scrollToSection(sec.id)}
              className={`px-3 py-1.5 rounded-xl font-medium transition-all whitespace-nowrap cursor-pointer text-[11px] ${
                activeSection === sec.id
                  ? 'bg-cyan-500 text-black font-bold shadow-md shadow-cyan-500/20'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              {sec.label}
            </button>
          ))}
        </div>

        {/* Policy Content Scrollable Area */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-6 text-xs text-slate-300 leading-relaxed bg-neutral-950/60 text-left"
        >
          {/* Section 1: Mentions Légales Obligatoires (LCEN) */}
          <div id="policy-sec-mentions" className="space-y-3 scroll-mt-4">
            <h4 className="text-sm font-bold text-white flex items-center gap-2 border-b border-white/10 pb-1.5">
              <Scale className="w-4 h-4 text-cyan-400 shrink-0" />
              <span className="text-cyan-400 font-mono">{translate(currentLang, 'privArt1Num')}</span>
              <span>{translate(currentLang, 'privArt1Title')}</span>
            </h4>
            <p>{translate(currentLang, 'privArt1Intro')}</p>
            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-1.5">
              <ul className="list-disc list-inside space-y-1 text-slate-300">
                <li><strong>{translate(currentLang, 'privArt1ServiceNameLabel')}</strong> {translate(currentLang, 'privArt1ServiceNameVal')}</li>
                <li><strong>{translate(currentLang, 'privArt1PublisherLabel')}</strong> {translate(currentLang, 'privArt1PublisherVal')}</li>
                <li><strong>{translate(currentLang, 'privArt1DpoLabel')}</strong> <code>dpo@multiscroll.io</code> · <code>support@multiscroll.app</code></li>
                <li><strong>{translate(currentLang, 'privArt1HostLabel')}</strong> {translate(currentLang, 'privArt1HostVal')}</li>
                <li><strong>{translate(currentLang, 'privArt1UpdatedLabel')}</strong> {translate(currentLang, 'privArt1UpdatedVal')}</li>
              </ul>
            </div>
          </div>

          {/* Section 2: Données collectées */}
          <div id="policy-sec-data" className="space-y-3 scroll-mt-4">
            <h4 className="text-sm font-bold text-white flex items-center gap-2 border-b border-white/10 pb-1.5">
              <span className="text-cyan-400 font-mono">{translate(currentLang, 'privArt2Num')}</span>
              <span>{translate(currentLang, 'privArt2Title')}</span>
            </h4>
            <p>{translate(currentLang, 'privArt2Intro')}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <span className="font-bold text-white block mb-1">{translate(currentLang, 'privArt2Card1Title')}</span>
                <p className="text-[11px] text-slate-400">{translate(currentLang, 'privArt2Card1Desc')}</p>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <span className="font-bold text-white block mb-1">{translate(currentLang, 'privArt2Card2Title')}</span>
                <p className="text-[11px] text-slate-400">{translate(currentLang, 'privArt2Card2Desc')}</p>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <span className="font-bold text-white block mb-1">{translate(currentLang, 'privArt2Card3Title')}</span>
                <p className="text-[11px] text-slate-400">{translate(currentLang, 'privArt2Card3Desc')}</p>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <span className="font-bold text-white block mb-1">{translate(currentLang, 'privArt2Card4Title')}</span>
                <p className="text-[11px] text-slate-400">{translate(currentLang, 'privArt2Card4Desc')}</p>
              </div>
            </div>
          </div>

          {/* Section 3: Google API Services & Firebase */}
          <div id="policy-sec-google" className="space-y-3 scroll-mt-4">
            <h4 className="text-sm font-bold text-white flex items-center gap-2 border-b border-white/10 pb-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="text-cyan-400 font-mono">{translate(currentLang, 'privArt3Num')}</span>
              <span>{translate(currentLang, 'privArt3Title')}</span>
            </h4>
            <div className="p-3.5 rounded-2xl bg-emerald-950/30 border border-emerald-500/30 space-y-2">
              <p className="text-[11px] text-slate-200">
                {translate(currentLang, 'privArt3Intro1')}{' '}
                <a
                  href="https://developers.google.com/terms/api-services-user-data-policy"
                  target="_blank"
                  rel="noreferrer"
                  className="text-emerald-300 underline font-semibold"
                >
                  Google API Services User Data Policy
                </a>
                {translate(currentLang, 'privArt3Intro2')}
              </p>
              <ul className="list-disc list-inside text-[11px] text-slate-300 space-y-1">
                <li>{translate(currentLang, 'privArt3Bullet1')}</li>
                <li>{translate(currentLang, 'privArt3Bullet2')}</li>
              </ul>
            </div>
          </div>

          {/* Section 4: Caméra & Micro */}
          <div id="policy-sec-camera" className="space-y-3 scroll-mt-4">
            <h4 className="text-sm font-bold text-white flex items-center gap-2 border-b border-white/10 pb-1.5">
              <span className="text-cyan-400 font-mono">{translate(currentLang, 'privArt4Num')}</span>
              <span>{translate(currentLang, 'privArt4Title')}</span>
            </h4>
            <div className="p-3.5 rounded-2xl bg-cyan-950/40 border border-cyan-500/30 text-cyan-200 space-y-2">
              <div className="flex items-center gap-2 font-bold text-cyan-300">
                <Camera className="w-4 h-4" />
                <span>{translate(currentLang, 'privArt4Sub')}</span>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-300">{translate(currentLang, 'privArt4Intro')}</p>
              <ul className="list-disc list-inside text-[11px] text-slate-300 space-y-1">
                <li><strong>{translate(currentLang, 'privArt4Bullet1Title')}</strong> {translate(currentLang, 'privArt4Bullet1Desc')}</li>
                <li><strong>{translate(currentLang, 'privArt4Bullet2Title')}</strong> {translate(currentLang, 'privArt4Bullet2Desc')}</li>
                <li><strong>{translate(currentLang, 'privArt4Bullet3Title')}</strong> {translate(currentLang, 'privArt4Bullet3Desc')}</li>
              </ul>
            </div>
          </div>

          {/* Section 5: IA, Modération & Algorithme */}
          <div id="policy-sec-ai" className="space-y-3 scroll-mt-4">
            <h4 className="text-sm font-bold text-white flex items-center gap-2 border-b border-white/10 pb-1.5">
              <Cpu className="w-4 h-4 text-purple-400 shrink-0" />
              <span className="text-cyan-400 font-mono">{translate(currentLang, 'privArt5Num')}</span>
              <span>{translate(currentLang, 'privArt5Title')}</span>
            </h4>
            <div className="space-y-2 bg-white/5 p-4 rounded-2xl border border-white/10 text-[11px]">
              <div>
                <strong className="text-cyan-300">{translate(currentLang, 'privArt5Item1Title')}</strong>{' '}
                {translate(currentLang, 'privArt5Item1Desc')}
              </div>
              <div>
                <strong className="text-amber-300">{translate(currentLang, 'privArt5Item2Title')}</strong>{' '}
                {translate(currentLang, 'privArt5Item2Desc')}
              </div>
              <div>
                <strong className="text-purple-300">{translate(currentLang, 'privArt5Item3Title')}</strong>{' '}
                {translate(currentLang, 'privArt5Item3Desc')}
              </div>
            </div>
          </div>

          {/* Section 6: Bases légales */}
          <div id="policy-sec-legal" className="space-y-3 scroll-mt-4">
            <h4 className="text-sm font-bold text-white flex items-center gap-2 border-b border-white/10 pb-1.5">
              <span className="text-cyan-400 font-mono">{translate(currentLang, 'privArt6Num')}</span>
              <span>{translate(currentLang, 'privArt6Title')}</span>
            </h4>
            <ul className="list-disc list-inside space-y-1 text-slate-300">
              <li><strong>{translate(currentLang, 'privArt6Bullet1Title')}</strong> {translate(currentLang, 'privArt6Bullet1Desc')}</li>
              <li><strong>{translate(currentLang, 'privArt6Bullet2Title')}</strong> {translate(currentLang, 'privArt6Bullet2Desc')}</li>
              <li><strong>{translate(currentLang, 'privArt6Bullet3Title')}</strong> {translate(currentLang, 'privArt6Bullet3Desc')}</li>
              <li><strong>{translate(currentLang, 'privArt6Bullet4Title')}</strong> {translate(currentLang, 'privArt6Bullet4Desc')}</li>
            </ul>
          </div>

          {/* Section 7: Durées de conservation & sécurité */}
          <div id="policy-sec-retention" className="space-y-3 scroll-mt-4">
            <h4 className="text-sm font-bold text-white flex items-center gap-2 border-b border-white/10 pb-1.5">
              <Lock className="w-4 h-4 text-cyan-400 shrink-0" />
              <span className="text-cyan-400 font-mono">{translate(currentLang, 'privArt7Num')}</span>
              <span>{translate(currentLang, 'privArt7Title')}</span>
            </h4>
            <div className="p-3.5 bg-white/5 rounded-2xl border border-white/10 space-y-2 text-[11px]">
              <ul className="list-disc list-inside space-y-1 text-slate-300">
                <li><strong>{translate(currentLang, 'privArt7B1Title')}</strong> {translate(currentLang, 'privArt7B1Desc')}</li>
                <li><strong>{translate(currentLang, 'privArt7B2Title')}</strong> {translate(currentLang, 'privArt7B2Desc')}</li>
                <li><strong>{translate(currentLang, 'privArt7B3Title')}</strong> {translate(currentLang, 'privArt7B3Desc')}</li>
                <li><strong>{translate(currentLang, 'privArt7B4Title')}</strong> {translate(currentLang, 'privArt7B4Desc')}</li>
                <li><strong>{translate(currentLang, 'privArt7B5Title')}</strong> {translate(currentLang, 'privArt7B5Desc')}</li>
                <li><strong>{translate(currentLang, 'privArt7B6Title')}</strong> {translate(currentLang, 'privArt7B6Desc')}</li>
                <li><strong>{translate(currentLang, 'privArt7B7Title')}</strong> {translate(currentLang, 'privArt7B7Desc')}</li>
              </ul>
            </div>
          </div>

          {/* Section 8: Mineurs, Cookies & Transferts */}
          <div id="policy-sec-minors" className="space-y-3 scroll-mt-4">
            <h4 className="text-sm font-bold text-white flex items-center gap-2 border-b border-white/10 pb-1.5">
              <Baby className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="text-cyan-400 font-mono">{translate(currentLang, 'privArt8Num')}</span>
              <span>{translate(currentLang, 'privArt8Title')}</span>
            </h4>
            <div className="space-y-2.5 text-[11px]">
              <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/30 text-slate-200">
                <strong className="text-amber-300 block mb-1">{translate(currentLang, 'privArt8MinorsTitle')}</strong>
                {translate(currentLang, 'privArt8MinorsDesc')}
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <strong className="text-white block mb-1">{translate(currentLang, 'privArt8CookiesTitle')}</strong>
                {translate(currentLang, 'privArt8CookiesDesc')}
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <strong className="text-white block mb-1">{translate(currentLang, 'privArt8TransfersTitle')}</strong>
                {translate(currentLang, 'privArt8TransfersDesc')}
              </div>
            </div>
          </div>

          {/* Section 9: Droits & Suppression */}
          <div id="policy-sec-rights" className="space-y-3 scroll-mt-4">
            <h4 className="text-sm font-bold text-white flex items-center gap-2 border-b border-white/10 pb-1.5">
              <span className="text-cyan-400 font-mono">{translate(currentLang, 'privArt9Num')}</span>
              <span>{translate(currentLang, 'privArt9Title')}</span>
            </h4>
            <p>{translate(currentLang, 'privArt9Intro')}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <strong className="text-emerald-400 block">{translate(currentLang, 'privArt9C1Title')}</strong>
                {translate(currentLang, 'privArt9C1Desc')}
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <strong className="text-cyan-400 block">{translate(currentLang, 'privArt9C2Title')}</strong>
                {translate(currentLang, 'privArt9C2Desc')}
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <strong className="text-indigo-400 block">{translate(currentLang, 'privArt9C3Title')}</strong>
                {translate(currentLang, 'privArt9C3Desc')}
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <strong className="text-amber-400 block">{translate(currentLang, 'privArt9C4Title')}</strong>
                {translate(currentLang, 'privArt9C4Desc')}
              </div>
            </div>

            {/* Interactive Privacy & Personalization Controls */}
            <div className="p-4 rounded-2xl bg-cyan-950/25 border border-cyan-500/35 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <Sliders className="w-4 h-4 text-cyan-400" />
                  <span>{translate(currentLang, 'algoSectionTitle')}</span>
                </div>
                <button
                  type="button"
                  onClick={handleTogglePersonalization}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    personalizationEnabled
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-white/10 border-white/20 text-slate-300'
                  }`}
                >
                  {personalizationEnabled
                    ? translate(currentLang, 'algoEnabledLabel')
                    : translate(currentLang, 'algoPausedLabel')}
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleResetInterests}
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-orange-400" />
                  <span>{translate(currentLang, 'algoResetBtn')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearWatchHistory}
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{translate(currentLang, 'algoClearWatchBtn')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportMyData}
                  className="px-3 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-xs font-bold text-cyan-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{translate(currentLang, 'algoExportDataBtn')}</span>
                </button>
              </div>

              {privacyNotice && (
                <div className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-xs font-semibold">
                  {privacyNotice}
                </div>
              )}
            </div>
          </div>

          {/* Section 10: Contact DPO & CNIL */}
          <div id="policy-sec-contact" className="space-y-3 scroll-mt-4">
            <h4 className="text-sm font-bold text-white flex items-center gap-2 border-b border-white/10 pb-1.5">
              <span className="text-cyan-400 font-mono">{translate(currentLang, 'privArt10Num')}</span>
              <span>{translate(currentLang, 'privArt10Title')}</span>
            </h4>
            <p>{translate(currentLang, 'privArt10Intro')}</p>
            <div className="p-3.5 rounded-2xl bg-purple-950/40 border border-purple-500/30 flex items-center justify-between gap-3 flex-wrap">
              <div>
                <div className="font-bold text-white text-xs">{translate(currentLang, 'privArt10AdminTitle')}</div>
                <div className="text-[11px] text-purple-300 font-mono">
                  dpo@multiscroll.io · support@multiscroll.app
                </div>
              </div>
              <span className="text-[10px] text-slate-300">{translate(currentLang, 'privArt10ReplyDelay')}</span>
            </div>
            <p className="text-[11px] text-slate-400">
              {translate(currentLang, 'privArt10Footer1')}{' '}
              <a href="https://www.cnil.fr" target="_blank" rel="noreferrer" className="text-cyan-400 hover:underline">
                www.cnil.fr
              </a>{' '}
              {translate(currentLang, 'privArt10Footer2')}
            </p>
          </div>
        </div>

        {/* Bottom Footer */}
        <div className="p-4 border-t border-white/10 bg-black/40 flex items-center justify-between gap-2 shrink-0 flex-wrap">
          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{translate(currentLang, 'privFooterCompliant')}</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:opacity-95 text-white text-xs font-bold shadow-lg shadow-cyan-500/20 active:scale-95 transition-all cursor-pointer"
          >
            {translate(currentLang, 'privacyUnderstandBtn')} ✓
          </button>
        </div>
      </div>
    </div>
  );
};
