/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  PhoneOff,
  Mic,
  MicOff,
  Video as VideoIcon,
  VideoOff,
  UserPlus,
  Users,
  Smile,
} from 'lucide-react';
import { FriendUser, friendsService } from '../utils/friendsStorage';
import { sound } from '../utils/audioEngine';
import { useModalSound } from '../hooks/useModalSound';
import { UserAccount } from '../utils/storage';
import { sanitizeAvatar } from '../utils/avatars';
import { SupportedLang, translate, translateVars } from '../utils/i18n';
import { realtimeClient } from '../utils/realtimeClient';
import { buildCanonicalChatId } from '../firebase';

interface GroupVideoCallModalProps {
  isOpen: boolean;
  onClose: () => void;
  primaryFriend: FriendUser;
  currentUser: UserAccount;
  currentLang?: SupportedLang;
}

interface RemotePeerState {
  peerId: string;
  username: string;
  displayName: string;
  avatar?: string;
  stream: MediaStream | null;
}

const DEFAULT_RTC_ICE_SERVERS: RTCConfiguration = {
  iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }],
};

export const GroupVideoCallModal: React.FC<GroupVideoCallModalProps> = ({
  isOpen,
  onClose,
  primaryFriend,
  currentUser,
  currentLang = 'fr',
}) => {
  useModalSound(isOpen);
  const [participants, setParticipants] = useState<FriendUser[]>([primaryFriend]);
  const [remotePeers, setRemotePeers] = useState<Record<string, RemotePeerState>>({});
  const [isMicMuted, setIsMicMuted] = useState<boolean>(false);
  const [isVideoDisabled, setIsVideoDisabled] = useState<boolean>(true);
  const [callDuration, setCallDuration] = useState<number>(0);
  const [showAddMember, setShowAddMember] = useState<boolean>(false);
  const [activeSpeaker, setActiveSpeaker] = useState<string>('');
  const [floatingReactions, setFloatingReactions] = useState<{ id: string; emoji: string; x: number }[]>([]);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const iceConfigRef = useRef<RTCConfiguration>(DEFAULT_RTC_ICE_SERVERS);

  const callRoom = `call:${buildCanonicalChatId(
    currentUser.username || 'me',
    primaryFriend.username
  )}`;

  const spawnFloatingReaction = useCallback((emoji: string) => {
    const newReaction = {
      id: `${Date.now()}_${Math.random()}`,
      emoji,
      x: 20 + Math.random() * 60,
    };
    setFloatingReactions((prev) => [...prev, newReaction]);
    setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((r) => r.id !== newReaction.id));
    }, 2200);
  }, []);

  const closeAllPeers = useCallback(() => {
    peerConnectionsRef.current.forEach((pc) => {
      try {
        pc.close();
      } catch {
        // ignore close errors
      }
    });
    peerConnectionsRef.current.clear();
    setRemotePeers({});
  }, []);

  const ensurePeerConnection = useCallback(
    (peerId: string, peerMeta?: { username?: string; displayName?: string; avatar?: string }) => {
      const existing = peerConnectionsRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(iceConfigRef.current);
      peerConnectionsRef.current.set(peerId, pc);

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => {
          try {
            pc.addTrack(track, streamRef.current!);
          } catch {
            // ignore duplicate track
          }
        });
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          realtimeClient.sendSignal('rtc:ice', {
            room: callRoom,
            targetId: peerId,
            candidate: ev.candidate,
          });
        }
      };

      pc.ontrack = (ev) => {
        const remoteStream = ev.streams?.[0] || null;
        if (!remoteStream) return;
        setRemotePeers((prev) => ({
          ...prev,
          [peerId]: {
            peerId,
            username: peerMeta?.username || prev[peerId]?.username || peerId,
            displayName: peerMeta?.displayName || prev[peerId]?.displayName || translate(currentLang, 'callFriendOnlineFallback'),
            avatar: peerMeta?.avatar || prev[peerId]?.avatar,
            stream: remoteStream,
          },
        }));
      };

      return pc;
    },
    [callRoom, currentLang]
  );

  // Real call timer + real WebRTC signaling over /ws (zero simulated speakers)
  useEffect(() => {
    if (!isOpen) return;

    sound.playSFX('coin');
    setCallDuration(0);
    const timer = setInterval(() => {
      setCallDuration((prev) => prev + 1);
    }, 1000);

    fetch('/api/rtc/ice-servers', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.iceServers) && data.iceServers.length > 0) {
          iceConfigRef.current = { iceServers: data.iceServers };
        }
      })
      .catch(() => {});

    realtimeClient.identify({
      uid: currentUser.firebaseUid || currentUser.id,
      username: currentUser.username,
      displayName: currentUser.name,
      avatar: sanitizeAvatar(currentUser.avatar, currentUser.provider),
    });
    realtimeClient.joinRoom(callRoom);

    const offPeers = realtimeClient.on('rtc:peers', async (data) => {
      if (data?.room !== callRoom || !Array.isArray(data.peers)) return;
      for (const peer of data.peers) {
        if (!peer?.clientId) continue;
        setRemotePeers((prev) => ({
          ...prev,
          [peer.clientId]: {
            peerId: peer.clientId,
            username: peer.username || peer.clientId,
            displayName: peer.displayName || peer.username || translate(currentLang, 'callParticipantFallback'),
            avatar: peer.avatar,
            stream: prev[peer.clientId]?.stream || null,
          },
        }));
        const pc = ensurePeerConnection(peer.clientId, peer);
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          realtimeClient.sendSignal('rtc:offer', {
            room: callRoom,
            targetId: peer.clientId,
            sdp: offer,
          });
        } catch {
          // offer failure on restricted browser
        }
      }
    });

    const offJoined = realtimeClient.on('rtc:peer_joined', (data) => {
      if (data?.room !== callRoom || !data.peerId) return;
      setRemotePeers((prev) => ({
        ...prev,
        [data.peerId]: {
          peerId: data.peerId,
          username: data.username || data.peerId,
          displayName: data.displayName || data.username || translate(currentLang, 'callParticipantFallback'),
          avatar: data.avatar,
          stream: prev[data.peerId]?.stream || null,
        },
      }));
    });

    const offOffer = realtimeClient.on('rtc:offer', async (data) => {
      if (data?.room !== callRoom || !data.fromId || !data.sdp) return;
      const pc = ensurePeerConnection(data.fromId, {
        username: data.fromUsername,
        displayName: data.fromDisplayName,
      });
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        realtimeClient.sendSignal('rtc:answer', {
          room: callRoom,
          targetId: data.fromId,
          sdp: answer,
        });
      } catch {
        // ignore SDP mismatch
      }
    });

    const offAnswer = realtimeClient.on('rtc:answer', async (data) => {
      if (data?.room !== callRoom || !data.fromId || !data.sdp) return;
      const pc = peerConnectionsRef.current.get(data.fromId);
      if (pc && pc.signalingState === 'have-local-offer') {
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
        } catch {
          // ignore
        }
      }
    });

    const offIce = realtimeClient.on('rtc:ice', async (data) => {
      if (data?.room !== callRoom || !data.fromId || !data.candidate) return;
      const pc = peerConnectionsRef.current.get(data.fromId);
      if (pc) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
        } catch {
          // ignore stale candidate
        }
      }
    });

    const offLeft = realtimeClient.on('rtc:peer_left', (data) => {
      if (!data?.peerId) return;
      const pc = peerConnectionsRef.current.get(data.peerId);
      if (pc) {
        pc.close();
        peerConnectionsRef.current.delete(data.peerId);
      }
      setRemotePeers((prev) => {
        const next = { ...prev };
        delete next[data.peerId];
        return next;
      });
    });

    const offReaction = realtimeClient.on('call:reaction', (data) => {
      if (data?.room === callRoom && data.emoji) {
        spawnFloatingReaction(data.emoji);
      }
    });

    return () => {
      clearInterval(timer);
      offPeers();
      offJoined();
      offOffer();
      offAnswer();
      offIce();
      offLeft();
      offReaction();
      realtimeClient.leaveRoom(callRoom);
      closeAllPeers();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [isOpen, callRoom, currentUser, ensurePeerConnection, closeAllPeers, spawnFloatingReaction]);

  // Acquire local audio/video when user enables camera or unmutes mic, and monitor real microphone volume
  useEffect(() => {
    if (!isOpen) return;
    if (isVideoDisabled && isMicMuted) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (localVideoRef.current) localVideoRef.current.srcObject = null;
      setActiveSpeaker('');
      return;
    }

    let cancelled = false;
    let rafId = 0;

    navigator.mediaDevices
      ?.getUserMedia({ video: !isVideoDisabled, audio: !isMicMuted })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
        }
        streamRef.current = stream;
        if (localVideoRef.current && !isVideoDisabled) {
          localVideoRef.current.srcObject = stream;
        }
        // Attach updated tracks to connected WebRTC peers
        peerConnectionsRef.current.forEach((pc) => {
          stream.getTracks().forEach((track) => {
            try {
              pc.addTrack(track, stream);
            } catch {
              // track already added
            }
          });
        });

        // Real microphone speech level detection via WebAudio AnalyserNode
        const audioTrack = stream.getAudioTracks()[0];
        if (audioTrack) {
          try {
            const Ctx = window.AudioContext || (window as any).webkitAudioContext;
            if (Ctx) {
              const ctx = new Ctx();
              audioCtxRef.current = ctx;
              const src = ctx.createMediaStreamSource(stream);
              const analyser = ctx.createAnalyser();
              analyser.fftSize = 256;
              src.connect(analyser);
              const buf = new Uint8Array(analyser.frequencyBinCount);
              const detect = () => {
                if (cancelled) return;
                analyser.getByteFrequencyData(buf);
                let sum = 0;
                for (let i = 0; i < buf.length; i++) sum += buf[i];
                const avg = sum / buf.length;
                setActiveSpeaker(avg > 22 ? 'me' : '');
                rafId = requestAnimationFrame(detect);
              };
              rafId = requestAnimationFrame(detect);
            }
          } catch {
            // ignore WebAudio analyser restrictions
          }
        }
      })
      .catch(() => {
        if (!isVideoDisabled) setIsVideoDisabled(true);
      });

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isOpen, isVideoDisabled, isMicMuted]);

  if (!isOpen) return null;

  const formatDuration = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleEndCall = () => {
    sound.playSFX('laser');
    onClose();
  };

  const handleAddParticipant = (friend: FriendUser) => {
    if (participants.some((p) => p.id === friend.id)) return;
    sound.playSFX('levelup');
    setParticipants((prev) => [...prev, friend]);
    setShowAddMember(false);
  };

  const handleTriggerReaction = (emoji: string) => {
    sound.playSFX('coin');
    spawnFloatingReaction(emoji);
    realtimeClient.sendSignal('call:reaction', { room: callRoom, emoji });
  };

  const availableFriends = friendsService
    .getAcceptedFriends()
    .filter((f) => !participants.some((p) => p.id === f.id));

  const remoteList = Object.values(remotePeers);
  const totalMembersCount = 1 + Math.max(participants.length, remoteList.length);

  return (
    <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-xl flex flex-col items-center justify-between p-0 select-none animate-fadeIn overflow-hidden">
      {/* Floating Call Header */}
      <div className="w-full flex items-center justify-between z-20 py-3 px-4 sm:px-6 bg-neutral-900/85 border-b border-white/10 rounded-none backdrop-blur-md">
        <div className="flex items-center gap-3">
          <span className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse" />
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <span>{translate(currentLang, 'groupCallTitle')}</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-cyan-500/20 text-cyan-300">
                {remoteList.length > 0
                  ? translateVars(currentLang, 'callConnectedWebrtcCount', { n: 1 + remoteList.length })
                  : `${totalMembersCount} ${translate(currentLang, 'participantsLabel')}`}
              </span>
            </h3>
            <p className="text-[11px] text-slate-400 font-mono">
              {formatDuration(callDuration)}
            </p>
          </div>
        </div>

        <button
          onClick={() => setShowAddMember(true)}
          className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-bold flex items-center gap-1.5 transition-transform active:scale-95 cursor-pointer shadow-lg shadow-cyan-500/20"
        >
          <UserPlus className="w-4 h-4" />
          <span>{translate(currentLang, 'addPersonBtn')}</span>
        </button>
      </div>

      {/* Floating Reaction Emojis Burst */}
      <div className="absolute inset-0 pointer-events-none z-30 overflow-hidden">
        {floatingReactions.map((r) => (
          <div
            key={r.id}
            style={{ left: `${r.x}%` }}
            className="absolute bottom-24 text-3xl animate-floatUp pointer-events-none"
          >
            {r.emoji}
          </div>
        ))}
      </div>

      {/* Video Participants Grid */}
      <div
        className={`w-full max-w-5xl flex-1 my-3 grid gap-3 ${
          totalMembersCount === 2
            ? 'grid-cols-1 sm:grid-cols-2'
            : totalMembersCount === 3
            ? 'grid-cols-1 sm:grid-cols-3'
            : 'grid-cols-2'
        } items-center justify-center overflow-hidden`}
      >
        {/* TILE 1: Current User ("Moi") */}
        <div
          className={`relative w-full h-full min-h-[220px] max-h-[460px] rounded-3xl overflow-hidden bg-neutral-900 border-2 transition-all ${
            activeSpeaker === 'me' ? 'border-emerald-400 shadow-xl shadow-emerald-500/20' : 'border-white/10'
          } flex items-center justify-center`}
        >
          {!isVideoDisabled ? (
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover -scale-x-100"
            />
          ) : (
            <div className="flex flex-col items-center gap-2">
              <img
                src={sanitizeAvatar(currentUser.avatar)}
                alt={translate(currentLang, 'meLabel')}
                className="w-20 h-20 rounded-full object-cover border-2 border-cyan-400"
              />
              <span className="text-xs text-slate-400">{translate(currentLang, 'stopCameraBtn')}</span>
            </div>
          )}

          <div className="absolute bottom-3 left-3 px-3 py-1 rounded-xl bg-black/60 backdrop-blur-md border border-white/10 flex items-center gap-2">
            <span className="text-xs font-bold text-white">
              {translate(currentLang, 'meLabel')} ({currentUser.name})
            </span>
            {isMicMuted && <MicOff className="w-3.5 h-3.5 text-rose-400" />}
          </div>
        </div>

        {/* Invited Friends & Connected WebRTC Peers */}
        {participants.map((friend) => {
          const livePeer = remoteList.find(
            (p) => p.username.toLowerCase() === friend.username.toLowerCase()
          );
          const hasRemoteVideo = Boolean(
            livePeer?.stream && livePeer.stream.getVideoTracks().length > 0
          );

          return (
            <div
              key={friend.id}
              className={`relative w-full h-full min-h-[220px] max-h-[460px] rounded-3xl overflow-hidden bg-neutral-900 border-2 transition-all ${
                livePeer ? 'border-cyan-400 shadow-xl shadow-cyan-500/20' : 'border-white/10'
              } flex items-center justify-center group`}
            >
              {hasRemoteVideo && livePeer?.stream ? (
                <video
                  autoPlay
                  playsInline
                  ref={(el) => {
                    if (el && el.srcObject !== livePeer.stream) {
                      el.srcObject = livePeer.stream;
                    }
                  }}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full relative overflow-hidden flex flex-col items-center justify-center gap-2.5 bg-gradient-to-tr from-slate-950 via-slate-900 to-indigo-950">
                  <img
                    src={friend.avatar}
                    alt={friend.name}
                    className="w-24 h-24 rounded-full object-cover border-4 border-cyan-400/40 shadow-2xl"
                  />
                  <span className="text-[11px] text-slate-400">
                    {livePeer
                      ? translate(currentLang, 'callWebrtcAudioConnected')
                      : realtimeClient.isUserOnline(friend.username)
                      ? translate(currentLang, 'callOnlineWaitingReply')
                      : translate(currentLang, 'callInviteSentWaiting')}
                  </span>
                </div>
              )}

              <div className="absolute bottom-3 left-3 px-3 py-1 rounded-xl bg-black/60 backdrop-blur-md border border-white/10 flex items-center gap-2">
                <span className="text-xs font-bold text-white">{friend.name}</span>
                <span className="text-[11px] text-cyan-300">@{friend.username}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Floating Reactions Bar */}
      <div className="flex items-center gap-2 mb-2 bg-neutral-900/70 border border-white/10 rounded-full px-3 py-1 backdrop-blur-md z-20">
        <span className="text-[11px] text-slate-400 mr-1 flex items-center gap-1">
          <Smile className="w-3.5 h-3.5" />
          <span>{translate(currentLang, 'callReactLabel')}</span>
        </span>
        {['🔥', '❤️', '🎮', '🚀', '👏', '😂'].map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => handleTriggerReaction(emoji)}
            className="text-lg hover:scale-125 transition-transform active:scale-95 cursor-pointer px-1"
          >
            {emoji}
          </button>
        ))}
      </div>

      {/* Call Control Center */}
      <div className="w-full max-w-xl py-3 px-6 rounded-3xl bg-neutral-900/90 border border-white/15 backdrop-blur-2xl flex items-center justify-between z-20 shadow-2xl">
        <button
          onClick={() => {
            sound.playSFX('laser');
            setIsMicMuted((prev) => !prev);
          }}
          className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all cursor-pointer ${
            isMicMuted
              ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
              : 'bg-white/10 text-white hover:bg-white/20'
          }`}
          title={isMicMuted ? translate(currentLang, 'callMicUnmuteTitle') : translate(currentLang, 'callMicMuteTitle')}
        >
          {isMicMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        <button
          onClick={() => {
            sound.playSFX('laser');
            setIsVideoDisabled((prev) => !prev);
          }}
          className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all cursor-pointer ${
            isVideoDisabled
              ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
              : 'bg-white/10 text-white hover:bg-white/20'
          }`}
          title={isVideoDisabled ? translate(currentLang, 'callCamEnableTitle') : translate(currentLang, 'callCamDisableTitle')}
        >
          {isVideoDisabled ? <VideoOff className="w-5 h-5" /> : <VideoIcon className="w-5 h-5" />}
        </button>

        <button
          onClick={() => setShowAddMember(true)}
          className="w-12 h-12 rounded-2xl bg-white/10 text-cyan-300 hover:bg-white/20 flex items-center justify-center transition-all cursor-pointer"
          title={translate(currentLang, 'callInviteMoreTitle')}
        >
          <UserPlus className="w-5 h-5" />
        </button>

        <button
          onClick={handleEndCall}
          className="px-6 h-12 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-rose-600/30 transition-transform active:scale-95 cursor-pointer"
        >
          <PhoneOff className="w-5 h-5" />
          <span>{translate(currentLang, 'hangUpBtn')}</span>
        </button>
      </div>

      {/* Add Participant Modal Overlay */}
      {showAddMember && (
        <div
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col p-0 animate-fadeIn overflow-hidden"
          onClick={() => setShowAddMember(false)}
        >
          <div
            className="w-full h-[100dvh] max-w-none max-h-none bg-neutral-900 border-0 rounded-none p-5 sm:p-8 flex flex-col overflow-y-auto text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h4 className="font-bold text-white text-sm flex items-center gap-2">
                <Users className="w-4 h-4 text-cyan-400" />
                <span>{translate(currentLang, 'inviteFriendTitle')}</span>
              </h4>
              <button
                onClick={() => setShowAddMember(false)}
                aria-label={translate(currentLang, 'close')}
                className="w-7 h-7 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2 max-h-60 overflow-y-auto">
              {availableFriends.length === 0 ? (
                <div className="text-center py-6 text-xs text-slate-400">
                  {translate(currentLang, 'noFriendsYet')}
                </div>
              ) : (
                availableFriends.map((f) => (
                  <div
                    key={f.id}
                    className="p-2.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-between transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={f.avatar}
                        alt={f.name}
                        className="w-9 h-9 rounded-full object-cover border border-cyan-400/40"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{f.name}</div>
                        <div className="text-[10px] text-cyan-300">@{f.username}</div>
                      </div>
                    </div>

                    <button
                      onClick={() => handleAddParticipant(f)}
                      className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-bold transition-all active:scale-95 cursor-pointer shrink-0"
                    >
                      + {translate(currentLang, 'sendFriendRequest')}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
