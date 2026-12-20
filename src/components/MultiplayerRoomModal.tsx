import React, { useState, useEffect } from 'react';
import {
  X,
  Users,
  Trophy,
  Play,
  Copy,
  Check,
  Send,
  LogIn,
  Plus,
  Loader2,
  Minimize2,
  Share2,
} from 'lucide-react';
import { realtimeClient } from '../utils/realtimeClient';
import { UserAccount } from '../utils/storage';
import { sound } from '../utils/audioEngine';
import { useModalSound } from '../hooks/useModalSound';
import { SupportedLang, translate, translateVars } from '../utils/i18n';

export interface MultiplayerPlayerState {
  id: string;
  username: string;
  displayName: string;
  avatar?: string;
  score: number;
  bestScore: number;
  online: boolean;
}

export interface MultiplayerRoomState {
  code: string;
  postId: string;
  gameTitle: string;
  hostUsername: string;
  roundStatus: 'lobby' | 'playing' | 'finished';
  roundEndsAt: number | null;
  players: MultiplayerPlayerState[];
  chat: Array<{ id: string; username: string; displayName?: string; text: string; createdAt: string }>;
}

interface MultiplayerRoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMinimizeToPlay: () => void;
  postId: string;
  gameTitle: string;
  currentUser: UserAccount;
  activeRoom: MultiplayerRoomState | null;
  onRoomChange: (room: MultiplayerRoomState | null) => void;
  initialJoinCode?: string | null;
  currentLang?: SupportedLang;
}

export const MultiplayerRoomModal: React.FC<MultiplayerRoomModalProps> = ({
  isOpen,
  onClose,
  onMinimizeToPlay,
  postId,
  gameTitle,
  currentUser,
  activeRoom,
  onRoomChange,
  initialJoinCode = null,
  currentLang = 'fr',
}) => {
  useModalSound(isOpen);
  const [joinCodeInput, setJoinCodeInput] = useState<string>(initialJoinCode || '');
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [chatText, setChatText] = useState<string>('');
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  const [stableGuestHandle] = useState<string>(() => {
    try {
      const existing = sessionStorage.getItem('multiscroll_mp_guest_handle');
      if (existing) return existing;
      const created = `joueur_${Math.floor(100 + Math.random() * 899)}`;
      sessionStorage.setItem('multiscroll_mp_guest_handle', created);
      return created;
    } catch {
      return `joueur_${Math.floor(100 + Math.random() * 899)}`;
    }
  });

  const playerUsername =
    currentUser?.username && currentUser.username !== 'invite'
      ? currentUser.username
      : stableGuestHandle;
  const playerDisplayName =
    currentUser?.name && currentUser.provider !== 'guest' ? currentUser.name : playerUsername;

  // Countdown tick for synchronized 60s round
  useEffect(() => {
    if (!activeRoom?.roundEndsAt || activeRoom.roundStatus !== 'playing') {
      setSecondsLeft(0);
      return;
    }
    const updateTick = () => {
      const left = Math.max(0, Math.ceil((activeRoom.roundEndsAt! - Date.now()) / 1000));
      setSecondsLeft(left);
    };
    updateTick();
    const id = window.setInterval(updateTick, 500);
    return () => clearInterval(id);
  }, [activeRoom?.roundEndsAt, activeRoom?.roundStatus]);

  const joinRoomByCode = async (rawCode: string) => {
    const cleanCode = rawCode.replace(/\D/g, '').slice(0, 4);
    if (cleanCode.length !== 4) {
      setErrorMsg(translate(currentLang, 'mpErrBadCode'));
      return;
    }
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/multiplayer/room/${cleanCode}`);
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || !data?.room) {
        setErrorMsg(data?.error || translate(currentLang, 'mpErrNotFound'));
        sound.playSFX('wasted');
        return;
      }
      onRoomChange(data.room);
      realtimeClient.sendSignal('mp:join', {
        code: cleanCode,
        username: playerUsername,
        displayName: playerDisplayName,
        avatar: currentUser?.avatar,
      });
      sound.playSFX('levelup');
    } catch {
      setErrorMsg(translate(currentLang, 'mpErrJoin'));
    } finally {
      setIsBusy(false);
    }
  };

  useEffect(() => {
    if (isOpen && initialJoinCode && /^\d{4}$/.test(initialJoinCode) && !activeRoom) {
      setJoinCodeInput(initialJoinCode);
      joinRoomByCode(initialJoinCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialJoinCode]);

  if (!isOpen) return null;

  const handleCreateRoom = async () => {
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/multiplayer/room', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postId,
          gameTitle,
          hostUsername: playerUsername,
          hostName: playerDisplayName,
          hostAvatar: currentUser?.avatar,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || !data?.room) {
        setErrorMsg(data?.error || translate(currentLang, 'mpErrCreate'));
        return;
      }
      onRoomChange(data.room);
      realtimeClient.sendSignal('mp:join', {
        code: data.code,
        username: playerUsername,
        displayName: playerDisplayName,
        avatar: currentUser?.avatar,
      });
      sound.playSFX('levelup');
    } catch {
      setErrorMsg(translate(currentLang, 'mpErrNetCreate'));
    } finally {
      setIsBusy(false);
    }
  };

  const inviteUrl =
    activeRoom && typeof window !== 'undefined'
      ? `${window.location.origin}/?post=${encodeURIComponent(postId)}&mp=${encodeURIComponent(activeRoom.code)}`
      : '';

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom || !chatText.trim()) return;
    realtimeClient.sendSignal('mp:chat', {
      code: activeRoom.code,
      username: playerUsername,
      displayName: playerDisplayName,
      text: chatText.trim(),
    });
    setChatText('');
    sound.playSFX('coin');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 select-none overflow-hidden"
      onClick={onClose}
    >
      <div
        className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-900 border-0 rounded-none overflow-hidden flex flex-col text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-white/10 flex items-center justify-between bg-gradient-to-r from-cyan-500/15 via-blue-500/10 to-purple-500/15">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center text-white shadow-lg shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-white truncate">
                {translate(currentLang, 'mpTitle')}
              </h3>
              <p className="text-[11px] text-cyan-200/80 truncate">{gameTitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={translate(currentLang, 'closeBtn')}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-4">
          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-xs text-rose-200 font-semibold">
              {errorMsg}
            </div>
          )}

          {!activeRoom ? (
            <div className="space-y-4">
              {/* Create 4-digit Room */}
              <div className="p-4 rounded-2xl bg-gradient-to-br from-cyan-500/15 to-neutral-950 border border-cyan-400/30 space-y-3 text-center">
                <div className="text-xs font-bold text-white">
                  {translate(currentLang, 'mpCreatePrivateTitle')}
                </div>
                <p className="text-[11px] text-slate-300">
                  {translate(currentLang, 'mpCreatePrivateDesc')}
                </p>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleCreateRoom}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 hover:opacity-95 text-black font-black text-xs flex items-center justify-center gap-2 shadow-lg cursor-pointer"
                >
                  {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  <span>{translate(currentLang, 'mpCreateRoomCodeBtn')}</span>
                </button>
              </div>

              {/* Join Existing 4-digit Room */}
              <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3">
                <div className="text-xs font-bold text-white">{translate(currentLang, 'mpJoinExistingTitle')}</div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder={translate(currentLang, 'mpCodePlaceholder')}
                    className="flex-1 bg-black/60 border border-white/15 rounded-xl px-3 py-2.5 text-center text-base font-mono font-black tracking-[0.35em] text-cyan-300 placeholder:tracking-normal placeholder:text-xs placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="button"
                    disabled={isBusy || joinCodeInput.length !== 4}
                    onClick={() => joinRoomByCode(joinCodeInput)}
                    className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-40 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>{translate(currentLang, 'mpJoinRoomBtn')}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Big 4-Digit Room Code Card */}
              <div className="p-4 rounded-2xl bg-gradient-to-br from-cyan-500/20 via-blue-500/10 to-neutral-950 border border-cyan-400/40 text-center space-y-2.5">
                <div className="text-[10px] font-mono uppercase tracking-widest text-cyan-200">
                  {translate(currentLang, 'mpLiveCodeHeader')}
                </div>
                <div className="text-4xl font-mono font-black tracking-[0.28em] text-white">
                  {activeRoom.code}
                </div>
                <div className="flex items-center justify-center gap-2 pt-1 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(activeRoom.code).catch(() => {});
                      sound.playSFX('coin');
                      setCopiedCode(true);
                      setTimeout(() => setCopiedCode(false), 1800);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCode ? translate(currentLang, 'mpCodeCopied') : translate(currentLang, 'mpCopyCode')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (navigator.share) {
                        navigator
                          .share({
                            title: translateVars(currentLang, 'mpShareInviteTitle', { code: activeRoom.code }),
                            text: translateVars(currentLang, 'mpShareInviteText', { code: activeRoom.code }),
                            url: inviteUrl,
                          })
                          .catch(() => {});
                      } else {
                        navigator.clipboard?.writeText(inviteUrl).catch(() => {});
                        setCopiedLink(true);
                        setTimeout(() => setCopiedLink(false), 1800);
                      }
                      sound.playSFX('coin');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-black text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{copiedLink ? translate(currentLang, 'mpShareLinkCopied') : translate(currentLang, 'mpInviteByLink')}</span>
                  </button>
                </div>
              </div>

              {/* Round Controls + Play Game CTA */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    realtimeClient.sendSignal('mp:start_round', { code: activeRoom.code });
                    sound.playSFX('levelup');
                  }}
                  className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-black font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>
                    {activeRoom.roundStatus === 'playing' && secondsLeft > 0
                      ? translateVars(currentLang, 'mpRoundCountdown', { s: secondsLeft })
                      : translate(currentLang, 'mpStart60s')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sound.playSFX('coin');
                    onMinimizeToPlay();
                  }}
                  className="py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>{translate(currentLang, 'mpPlayNowBtn')}</span>
                </button>
              </div>

              {/* Live Scoreboard */}
              <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-white">
                  <span className="flex items-center gap-1.5">
                    <Trophy className="w-4 h-4 text-amber-400" />
                    <span>{translateVars(currentLang, 'mpLiveLeaderboard', { n: activeRoom.players.length })}</span>
                  </span>
                  <span className="text-[10px] font-mono text-emerald-300">{translate(currentLang, 'mpSyncLiveBadge')}</span>
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto no-scrollbar">
                  {activeRoom.players.map((pl, idx) => (
                    <div
                      key={pl.id}
                      className="px-2.5 py-2 rounded-xl bg-black/50 border border-white/10 flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono font-bold text-amber-300 w-5">
                          {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                        </span>
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            pl.online ? 'bg-emerald-400' : 'bg-slate-600'
                          }`}
                        />
                        <span className="text-white font-semibold truncate">{pl.displayName}</span>
                      </div>
                      <span className="font-mono font-black text-cyan-300 shrink-0">
                        {pl.score} {translate(currentLang, 'mpPointsUnit')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Quick Live Chat */}
              <div className="space-y-2">
                {activeRoom.chat.length > 0 && (
                  <div className="max-h-24 overflow-y-auto no-scrollbar space-y-1 p-2 rounded-xl bg-black/40 border border-white/10 text-[11px]">
                    {activeRoom.chat.map((c) => {
                      const matchedPlayer = activeRoom.players.find(
                        (p) => p.username.toLowerCase() === c.username.toLowerCase()
                      );
                      const chatAuthorName =
                        (c.displayName && c.displayName.trim()) ||
                        (matchedPlayer?.displayName && matchedPlayer.displayName.trim()) ||
                        `@${c.username}`;
                      return (
                        <div key={c.id} className="text-slate-200">
                          <span className="font-bold text-cyan-300">{chatAuthorName}: </span>
                          <span>{c.text}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
                <form onSubmit={handleSendChat} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder={translate(currentLang, 'mpQuickChatPlaceholder')}
                    className="flex-1 bg-black/60 border border-white/15 rounded-xl px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="submit"
                    className="p-2 rounded-xl bg-cyan-500 text-black font-bold cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>

              <button
                type="button"
                onClick={() => {
                  realtimeClient.sendSignal('mp:leave', {
                    code: activeRoom.code,
                    username: playerUsername,
                  });
                  setErrorMsg(null);
                  onRoomChange(null);
                }}
                className="w-full py-2 rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-200 text-xs font-semibold cursor-pointer"
              >
                {translate(currentLang, 'mpLeaveRoomBtn')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
