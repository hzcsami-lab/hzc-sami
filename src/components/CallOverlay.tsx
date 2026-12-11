import { useCallback, useEffect, useRef, useState } from 'react';
import {
  History,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  MonitorOff,
  Phone,
  PhoneIncoming,
  PhoneOff,
  Video,
  VideoOff,
  Volume2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type { CallHistoryRecord, PublicUser, WsServerEvent } from '../types';
import { Avatar } from './Avatar';

export interface ActiveCallSession {
  callId: string;
  scope: 'dm' | 'group_dm' | 'voice_channel';
  targetId: string;
  title: string;
  mediaMode: 'audio' | 'video';
  isCaller: boolean;
}

interface CallOverlayProps {
  currentUser: PublicUser;
  usersMap: Map<string, PublicUser>;
  sendWs: (payload: Record<string, unknown>) => void;
  incomingInvite: Extract<WsServerEvent, { type: 'call:invite' }> | null;
  onDismissInvite: () => void;
  activeCall: ActiveCallSession | null;
  onCallEnded: () => void;
  onRegisterSignalingHandler: (fn: (event: WsServerEvent) => void) => void;
  showHistoryModal: boolean;
  onCloseHistoryModal: () => void;
  onAcceptInvite: (invite: Extract<WsServerEvent, { type: 'call:invite' }>, mediaMode: 'audio' | 'video') => void;
}

interface RemotePeerState {
  userId: string;
  stream: MediaStream | null;
  connectionState: string;
  muted: boolean;
  cameraOn: boolean;
  screenSharing: boolean;
}

function RemoteVideoTile({
  peer,
  user,
  audioOutputId,
  onAudioUnlockNeeded,
  unlockTrigger,
}: {
  peer: RemotePeerState;
  user?: PublicUser;
  audioOutputId: string;
  onAudioUnlockNeeded: () => void;
  unlockTrigger: number;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const stream = peer.stream;
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
      void videoRef.current.play().catch(() => {});
    }
    if (audioRef.current && stream) {
      const audioEl = audioRef.current as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
      audioEl.srcObject = stream;
      audioEl.muted = false;
      audioEl.volume = 1;
      if (audioOutputId && typeof audioEl.setSinkId === 'function') {
        void audioEl.setSinkId(audioOutputId).catch(() => {});
      }
      void audioEl.play().catch(() => {
        onAudioUnlockNeeded();
      });
    }
  }, [peer.stream, audioOutputId, unlockTrigger, onAudioUnlockNeeded]);

  const hasVideoTrack = Boolean(
    peer.cameraOn &&
      peer.stream &&
      peer.stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled)
  );
  const hasLiveAudio = Boolean(
    peer.stream && peer.stream.getAudioTracks().some((t) => t.readyState === 'live' && t.enabled)
  );

  return (
    <div className="relative rounded-2xl bg-[#141519] border border-white/10 overflow-hidden aspect-video flex flex-col items-center justify-center p-4">
      <audio ref={audioRef} autoPlay playsInline />
      {hasVideoTrack ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="absolute inset-0 w-full h-full object-cover"
        />
      ) : (
        <div className="flex flex-col items-center gap-2">
          <Avatar src={user?.avatarUrl} username={user?.username || peer.userId} size="xl" />
          <div className="text-sm font-semibold text-white">{user?.username || 'Participant'}</div>
        </div>
      )}
      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between px-2.5 py-1 rounded-lg bg-black/65 text-[11px] text-white">
        <span className="truncate font-medium">
          {user?.username || 'Member'} ·{' '}
          <span
            className={
              peer.connectionState === 'connected'
                ? 'text-emerald-400'
                : peer.connectionState === 'failed'
                ? 'text-rose-400'
                : 'text-amber-300'
            }
          >
            {peer.connectionState}
          </span>
        </span>
        <span className="flex items-center gap-1.5 shrink-0">
          {hasLiveAudio && !peer.muted && <Volume2 className="w-3 h-3 text-emerald-400" />}
          {peer.muted && <MicOff className="w-3 h-3 text-rose-400" />}
          {peer.screenSharing && <Monitor className="w-3 h-3 text-[#22D3EE]" />}
        </span>
      </div>
    </div>
  );
}

export function CallOverlay({
  currentUser,
  usersMap,
  sendWs,
  incomingInvite,
  onDismissInvite,
  activeCall,
  onCallEnded,
  onRegisterSignalingHandler,
  showHistoryModal,
  onCloseHistoryModal,
  onAcceptInvite,
}: CallOverlayProps) {
  const [minimized, setMinimized] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [audioUnlockTick, setAudioUnlockTick] = useState(0);
  const [turnConfigured, setTurnConfigured] = useState<boolean>(false);
  const [remotePeers, setRemotePeers] = useState<Record<string, RemotePeerState>>({});
  const [audioOutputs, setAudioOutputs] = useState<MediaDeviceInfo[]>([]);
  const [selectedSinkId, setSelectedSinkId] = useState('');
  const [historyList, setHistoryList] = useState<CallHistoryRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const makingOfferRef = useRef<Map<string, boolean>>(new Map());
  const iceRestartTimerRef = useRef<Map<string, number>>(new Map());
  const iceConfigRef = useRef<RTCConfiguration>({
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
  });
  const activeCallRef = useRef(activeCall);
  activeCallRef.current = activeCall;

  // Load ICE servers & audio output devices
  useEffect(() => {
    api
      .getCallConfig()
      .then((res) => {
        iceConfigRef.current = { iceServers: res.iceServers };
        setTurnConfigured(res.turnConfigured);
      })
      .catch(() => {});

    if (navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((devs) => setAudioOutputs(devs.filter((d) => d.kind === 'audiooutput')))
        .catch(() => {});
    }
  }, []);

  // Load persisted call history when modal opened
  useEffect(() => {
    if (!showHistoryModal) return;
    setLoadingHistory(true);
    api
      .getCallHistory()
      .then((res) => setHistoryList(res.history))
      .catch(() => {})
      .finally(() => setLoadingHistory(false));
  }, [showHistoryModal]);

  const anyConnected = Object.values(remotePeers).some((p) => p.connectionState === 'connected');
  useEffect(() => {
    if (!activeCall) {
      setElapsedSec(0);
      return;
    }
    if (!anyConnected) return;
    const t = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [activeCall, anyConnected]);

  const cleanupCall = useCallback(() => {
    iceRestartTimerRef.current.forEach((timerId) => window.clearTimeout(timerId));
    iceRestartTimerRef.current.clear();
    pendingIceRef.current.clear();
    makingOfferRef.current.clear();
    pcsRef.current.forEach((pc) => pc.close());
    pcsRef.current.clear();
    remoteStreamsRef.current.clear();
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    setRemotePeers({});
    setMuted(false);
    setCameraOn(false);
    setScreenSharing(false);
    setAudioBlocked(false);
    setMediaError(null);
  }, []);

  const flushPendingIce = useCallback(async (peerUserId: string, pc: RTCPeerConnection) => {
    const queued = pendingIceRef.current.get(peerUserId);
    if (!queued || queued.length === 0 || !pc.remoteDescription) return;
    pendingIceRef.current.delete(peerUserId);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale candidate after ICE restart
      }
    }
  }, []);

  const attachLocalTracks = useCallback((pc: RTCPeerConnection) => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const senders = pc.getSenders();
    for (const track of stream.getTracks()) {
      const alreadyAttached = senders.some((s) => s.track && s.track.id === track.id);
      if (!alreadyAttached) {
        pc.addTrack(track, stream);
      }
    }
  }, []);

  const createAndSendOffer = useCallback(
    async (peerUserId: string, pc: RTCPeerConnection, callId: string, iceRestart = false) => {
      if (makingOfferRef.current.get(peerUserId)) return;
      makingOfferRef.current.set(peerUserId, true);
      try {
        const offer = await pc.createOffer(iceRestart ? { iceRestart: true } : undefined);
        if (pc.signalingState !== 'stable') return;
        await pc.setLocalDescription(offer);
        sendWs({
          type: 'webrtc:offer',
          callId,
          toUserId: peerUserId,
          sdp: pc.localDescription,
        });
      } catch {
        // Ignore transient offer state race
      } finally {
        makingOfferRef.current.set(peerUserId, false);
      }
    },
    [sendWs]
  );

  const ensurePeerConnection = useCallback(
    (peerUserId: string, callId: string): RTCPeerConnection => {
      const existing = pcsRef.current.get(peerUserId);
      if (existing) {
        attachLocalTracks(existing);
        return existing;
      }

      const pc = new RTCPeerConnection(iceConfigRef.current);
      pcsRef.current.set(peerUserId, pc);
      attachLocalTracks(pc);

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          sendWs({
            type: 'webrtc:ice',
            callId,
            toUserId: peerUserId,
            candidate: ev.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (ev) => {
        let persistent = remoteStreamsRef.current.get(peerUserId);
        if (!persistent) {
          persistent = new MediaStream();
          remoteStreamsRef.current.set(peerUserId, persistent);
        }
        const incomingTracks = ev.streams[0] ? ev.streams[0].getTracks() : [ev.track];
        for (const tr of incomingTracks) {
          if (!persistent.getTracks().some((existing) => existing.id === tr.id)) {
            persistent.addTrack(tr);
          }
        }
        const snapshotStream = new MediaStream(persistent.getTracks());
        setRemotePeers((prev) => ({
          ...prev,
          [peerUserId]: {
            userId: peerUserId,
            stream: snapshotStream,
            connectionState:
              pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed'
                ? 'connected'
                : pc.connectionState || 'connecting',
            muted: prev[peerUserId]?.muted ?? false,
            cameraOn:
              prev[peerUserId]?.cameraOn ??
              snapshotStream.getVideoTracks().some((t) => t.readyState === 'live'),
            screenSharing: prev[peerUserId]?.screenSharing ?? false,
          },
        }));
      };

      const updateConnState = () => {
        const rawConn = pc.connectionState;
        const rawIce = pc.iceConnectionState;
        const state =
          rawConn === 'failed' || rawIce === 'failed'
            ? 'failed'
            : rawConn === 'connected' || rawIce === 'connected' || rawIce === 'completed'
            ? 'connected'
            : rawConn || rawIce || 'connecting';
        setRemotePeers((prev) => ({
          ...prev,
          [peerUserId]: {
            userId: peerUserId,
            stream: prev[peerUserId]?.stream ?? null,
            connectionState: state,
            muted: prev[peerUserId]?.muted ?? false,
            cameraOn: prev[peerUserId]?.cameraOn ?? false,
            screenSharing: prev[peerUserId]?.screenSharing ?? false,
          },
        }));

        if (state === 'failed' || state === 'disconnected') {
          const existingTimer = iceRestartTimerRef.current.get(peerUserId);
          if (!existingTimer) {
            const delay = state === 'failed' ? 300 : 2200;
            const timerId = window.setTimeout(() => {
              iceRestartTimerRef.current.delete(peerUserId);
              if (
                activeCallRef.current?.callId === callId &&
                (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected')
              ) {
                if (typeof pc.restartIce === 'function') pc.restartIce();
                if (currentUser.id < peerUserId) {
                  void createAndSendOffer(peerUserId, pc, callId, true);
                }
              }
            }, delay);
            iceRestartTimerRef.current.set(peerUserId, timerId);
          }
        } else if (state === 'connected') {
          const existingTimer = iceRestartTimerRef.current.get(peerUserId);
          if (existingTimer) {
            window.clearTimeout(existingTimer);
            iceRestartTimerRef.current.delete(peerUserId);
          }
        }
      };

      pc.onconnectionstatechange = updateConnState;
      pc.oniceconnectionstatechange = updateConnState;

      pc.onnegotiationneeded = () => {
        if (currentUser.id < peerUserId && pc.signalingState === 'stable') {
          void createAndSendOffer(peerUserId, pc, callId);
        }
      };

      setRemotePeers((prev) => ({
        ...prev,
        [peerUserId]: prev[peerUserId] || {
          userId: peerUserId,
          stream: null,
          connectionState: pc.connectionState || 'connecting',
          muted: false,
          cameraOn: false,
          screenSharing: false,
        },
      }));

      return pc;
    },
    [attachLocalTracks, createAndSendOffer, currentUser.id, sendWs]
  );

  // Acquire local media (with mobile camera->audio fallback) & initiate signaling
  useEffect(() => {
    if (!activeCall) {
      cleanupCall();
      return;
    }

    let cancelled = false;
    setMinimized(false);
    setMediaError(null);

    (async () => {
      if (navigator.mediaDevices?.getUserMedia) {
        let stream: MediaStream | null = null;
        const audioConstraints: MediaTrackConstraints = {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        };
        if (activeCall.mediaMode === 'video') {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: audioConstraints,
              video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
            });
          } catch {
            // Fallback to audio-only if camera fails on mobile/desktop
            try {
              stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
              setMediaError('Camera could not start; joined with microphone audio only.');
            } catch (err) {
              setMediaError(
                err instanceof Error
                  ? `Microphone/camera unavailable (${err.message}). Connected in listen mode.`
                  : 'Microphone/camera access denied.'
              );
            }
          }
        } else {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
          } catch (err) {
            setMediaError(
              err instanceof Error
                ? `Microphone unavailable (${err.message}). Connected in listen mode.`
                : 'Microphone access denied.'
            );
          }
        }

        if (cancelled) {
          stream?.getTracks().forEach((t) => t.stop());
          return;
        }
        if (stream) {
          localStreamRef.current = stream;
          const hasCam = stream.getVideoTracks().length > 0;
          setCameraOn(hasCam);
          if (localVideoRef.current) localVideoRef.current.srcObject = stream;
          // Attach local tracks to any peers that already connected while media was resolving
          pcsRef.current.forEach((pc, peerId) => {
            attachLocalTracks(pc);
            if (currentUser.id < peerId && pc.signalingState === 'stable') {
              void createAndSendOffer(peerId, pc, activeCall.callId);
            }
          });
        }
      }

      if (cancelled) return;

      if (activeCall.isCaller) {
        void api
          .startCallLog({
            callId: activeCall.callId,
            scope: activeCall.scope,
            targetId: activeCall.targetId,
            mediaMode: activeCall.mediaMode,
          })
          .catch(() => {});
        sendWs({
          type: 'call:invite',
          callId: activeCall.callId,
          scope: activeCall.scope,
          targetId: activeCall.targetId,
          mediaMode: activeCall.mediaMode,
        });
      } else {
        sendWs({
          type: activeCall.scope === 'voice_channel' ? 'call:join' : 'call:accept',
          callId: activeCall.callId,
          scope: activeCall.scope,
          targetId: activeCall.targetId,
          mediaMode: activeCall.mediaMode,
          muted: false,
          cameraOn: Boolean(localStreamRef.current?.getVideoTracks().length),
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeCall, sendWs, cleanupCall, attachLocalTracks, createAndSendOffer, currentUser.id]);

  // Register signaling handler from App WS
  useEffect(() => {
    onRegisterSignalingHandler((ev) => {
      const current = activeCallRef.current;
      if (!current) return;

      if (ev.type === 'call:participant_joined' && ev.callId === current.callId) {
        if (ev.user.id === currentUser.id) return;
        const pc = ensurePeerConnection(ev.user.id, current.callId);
        // Deterministic offerer avoids simultaneous-offer SDP glare
        if (currentUser.id < ev.user.id && pc.signalingState === 'stable') {
          void createAndSendOffer(ev.user.id, pc, current.callId);
        }
      } else if (ev.type === 'webrtc:offer' && ev.callId === current.callId) {
        const pc = ensurePeerConnection(ev.fromUserId, current.callId);
        const polite = currentUser.id < ev.fromUserId;
        void (async () => {
          try {
            const offerCollision =
              makingOfferRef.current.get(ev.fromUserId) || pc.signalingState !== 'stable';
            if (offerCollision && !polite) {
              return;
            }
            if (offerCollision && polite && pc.signalingState === 'have-local-offer') {
              await pc.setLocalDescription({ type: 'rollback' });
            }
            await pc.setRemoteDescription(new RTCSessionDescription(ev.sdp as RTCSessionDescriptionInit));
            await flushPendingIce(ev.fromUserId, pc);
            attachLocalTracks(pc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            sendWs({
              type: 'webrtc:answer',
              callId: current.callId,
              toUserId: ev.fromUserId,
              sdp: pc.localDescription,
            });
          } catch {
            // Ignore transient signaling error
          }
        })();
      } else if (ev.type === 'webrtc:answer' && ev.callId === current.callId) {
        const pc = pcsRef.current.get(ev.fromUserId);
        if (pc && pc.signalingState === 'have-local-offer') {
          void pc
            .setRemoteDescription(new RTCSessionDescription(ev.sdp as RTCSessionDescriptionInit))
            .then(() => flushPendingIce(ev.fromUserId, pc))
            .catch(() => {});
        }
      } else if (ev.type === 'webrtc:ice' && ev.callId === current.callId) {
        if (!ev.candidate) return;
        const pc = pcsRef.current.get(ev.fromUserId);
        const candidateInit = ev.candidate as RTCIceCandidateInit;
        if (!pc || !pc.remoteDescription) {
          const queue = pendingIceRef.current.get(ev.fromUserId) || [];
          queue.push(candidateInit);
          pendingIceRef.current.set(ev.fromUserId, queue);
          return;
        }
        void pc.addIceCandidate(new RTCIceCandidate(candidateInit)).catch(() => {});
      } else if (ev.type === 'call:media_state' && ev.callId === current.callId) {
        setRemotePeers((prev) => ({
          ...prev,
          [ev.userId]: {
            ...(prev[ev.userId] || {
              userId: ev.userId,
              stream: null,
              connectionState: 'connecting',
            }),
            muted: ev.muted,
            cameraOn: ev.cameraOn,
            screenSharing: ev.screenSharing,
          },
        }));
      } else if (ev.type === 'call:participant_left' && ev.callId === current.callId) {
        pendingIceRef.current.delete(ev.userId);
        makingOfferRef.current.delete(ev.userId);
        pcsRef.current.get(ev.userId)?.close();
        pcsRef.current.delete(ev.userId);
        setRemotePeers((prev) => {
          const next = { ...prev };
          delete next[ev.userId];
          return next;
        });
      } else if (ev.type === 'call:rejected' && ev.callId === current.callId) {
        setMediaError('Call was declined by participant.');
      } else if (ev.type === 'call:ended' && ev.callId === current.callId) {
        cleanupCall();
        onCallEnded();
      }
    });
  }, [
    currentUser.id,
    ensurePeerConnection,
    onRegisterSignalingHandler,
    sendWs,
    cleanupCall,
    onCallEnded,
    flushPendingIce,
    attachLocalTracks,
    createAndSendOffer,
  ]);

  function toggleMute() {
    const next = !muted;
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    setMuted(next);
    if (activeCall) {
      sendWs({
        type: 'call:media_state',
        callId: activeCall.callId,
        muted: next,
        cameraOn,
        screenSharing,
      });
    }
  }

  async function toggleCamera() {
    const next = !cameraOn;
    if (localStreamRef.current) {
      const vidTracks = localStreamRef.current.getVideoTracks();
      if (vidTracks.length > 0) {
        vidTracks.forEach((t) => {
          t.enabled = next;
        });
      } else if (next && navigator.mediaDevices?.getUserMedia) {
        try {
          const vidStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
          const track = vidStream.getVideoTracks()[0];
          if (track) {
            localStreamRef.current.addTrack(track);
            pcsRef.current.forEach((pc, peerId) => {
              pc.addTrack(track, localStreamRef.current!);
              if (pc.signalingState === 'stable') {
                void createAndSendOffer(peerId, pc, activeCall?.callId || '');
              }
            });
            if (localVideoRef.current) localVideoRef.current.srcObject = localStreamRef.current;
          }
        } catch {
          setMediaError('Unable to enable camera on this device.');
          return;
        }
      }
    }
    setCameraOn(next);
    if (activeCall) {
      sendWs({
        type: 'call:media_state',
        callId: activeCall.callId,
        muted,
        cameraOn: next,
        screenSharing,
      });
    }
  }

  const restoreCameraAfterShare = useCallback(() => {
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    const camTrack = localStreamRef.current?.getVideoTracks()[0] || null;
    pcsRef.current.forEach((pc) => {
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) {
        void sender.replaceTrack(camTrack);
      }
    });
    setScreenSharing(false);
    if (activeCallRef.current) {
      sendWs({
        type: 'call:media_state',
        callId: activeCallRef.current.callId,
        muted,
        cameraOn,
        screenSharing: false,
      });
    }
  }, [cameraOn, muted, sendWs]);

  async function toggleScreenShare() {
    if (screenSharing) {
      restoreCameraAfterShare();
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      setMediaError('Screen sharing is not supported in this browser.');
      return;
    }
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const screenTrack = display.getVideoTracks()[0];
      if (!screenTrack) return;
      screenStreamRef.current = display;
      pcsRef.current.forEach((pc, peerId) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          void sender.replaceTrack(screenTrack);
        } else {
          pc.addTrack(screenTrack, display);
          if (pc.signalingState === 'stable' && activeCall) {
            void createAndSendOffer(peerId, pc, activeCall.callId);
          }
        }
      });
      screenTrack.onended = () => {
        restoreCameraAfterShare();
      };
      setScreenSharing(true);
      if (activeCall) {
        sendWs({
          type: 'call:media_state',
          callId: activeCall.callId,
          muted,
          cameraOn,
          screenSharing: true,
        });
      }
    } catch {
      // User cancelled share dialog
    }
  }

  function hangUp() {
    if (!activeCall) return;
    sendWs({
      type: activeCall.scope === 'voice_channel' ? 'call:leave' : 'call:end',
      callId: activeCall.callId,
    });
    void api.endCallLog(activeCall.callId).catch(() => {});
    cleanupCall();
    onCallEnded();
  }

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const remoteList = Object.values(remotePeers);
  const connectionSummary = anyConnected
    ? `Connected · ${formatDuration(elapsedSec)}`
    : remoteList.length > 0
    ? `Connecting (${remoteList[0].connectionState})…`
    : activeCall?.scope === 'voice_channel'
    ? 'In Voice Room (waiting for peers)'
    : 'Calling / Waiting for peer to answer…';

  return (
    <>
      {incomingInvite && !activeCall && (
        <div className="fixed bottom-20 lg:bottom-5 right-4 z-50 w-80 rounded-2xl bg-[#18191D] border border-[#22D3EE]/50 shadow-2xl p-4 space-y-3">
          <div className="flex items-center gap-3">
            <Avatar
              src={incomingInvite.fromUser.avatarUrl}
              username={incomingInvite.fromUser.username}
              size="lg"
              decoration={incomingInvite.fromUser.avatarDecoration}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#22D3EE]">
                <PhoneIncoming className="w-3.5 h-3.5" />
                <span>Incoming {incomingInvite.mediaMode === 'video' ? 'Video' : 'Voice'} Call</span>
              </div>
              <div className="font-display font-bold text-white truncate">
                {incomingInvite.fromUser.username}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                sendWs({ type: 'call:reject', callId: incomingInvite.callId });
                onDismissInvite();
              }}
              className="min-h-[44px] py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/35 text-rose-300 text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <PhoneOff className="w-3.5 h-3.5" />
              Decline
            </button>
            <button
              type="button"
              onClick={() => onAcceptInvite(incomingInvite, 'audio')}
              className="min-h-[44px] py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <Phone className="w-3.5 h-3.5" />
              Audio
            </button>
            <button
              type="button"
              onClick={() => onAcceptInvite(incomingInvite, 'video')}
              className="min-h-[44px] py-2 rounded-xl bg-[#6D5DF6] hover:bg-[#7A6BF8] text-white text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <Video className="w-3.5 h-3.5" />
              Video
            </button>
          </div>
        </div>
      )}

      {activeCall && minimized && (
        <div className="fixed bottom-20 lg:bottom-4 right-4 z-40 rounded-2xl bg-[#18191D] border border-[#6D5DF6]/50 shadow-2xl px-4 py-2.5 flex items-center gap-3">
          <div className="text-xs">
            <div className="font-semibold text-white">{activeCall.title}</div>
            <div className="text-[11px] font-mono tabular-nums text-[#22D3EE]">{connectionSummary}</div>
          </div>
          <button
            type="button"
            onClick={toggleMute}
            className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg cursor-pointer ${muted ? 'bg-rose-600 text-white' : 'bg-[#262830] text-zinc-200'}`}
          >
            {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMinimized(false)}
            title="Expand Call"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#262830] text-zinc-200 hover:text-white cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={hangUp}
            title="End Call"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
          >
            <PhoneOff className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeCall && !minimized && (
        <div className="fixed inset-0 z-50 bg-[#0D0E12]/95 backdrop-blur-md flex flex-col">
          <div className="h-14 px-5 border-b border-white/[0.06] flex items-center justify-between">
            <div>
              <div className="font-display font-bold text-white text-sm">{activeCall.title}</div>
              <div className="text-xs font-mono tabular-nums text-[#22D3EE]">
                {connectionSummary} · {turnConfigured ? 'STUN + TURN Ready' : 'WebRTC P2P STUN'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMinimized(true)}
              className="min-h-[40px] px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-zinc-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Minimize</span>
            </button>
          </div>

          {audioBlocked && (
            <div className="mx-5 mt-3 px-4 py-2.5 rounded-xl bg-[#06B6D4]/15 border border-[#06B6D4]/40 flex items-center justify-between gap-3 text-xs text-cyan-200">
              <span>Your browser paused incoming call audio playback. Tap to enable speaker audio.</span>
              <button
                type="button"
                onClick={() => {
                  setAudioBlocked(false);
                  setAudioUnlockTick((n) => n + 1);
                }}
                className="min-h-[36px] px-3 rounded-lg bg-[#06B6D4] text-slate-950 font-semibold whitespace-nowrap cursor-pointer"
              >
                Tap to Enable Audio
              </button>
            </div>
          )}

          {mediaError && (
            <div className="mx-5 mt-3 px-4 py-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-amber-200">
              {mediaError}
            </div>
          )}

          <div className="flex-1 p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-center justify-center">
            <div className="relative rounded-2xl bg-[#141519] border border-[#6D5DF6]/40 overflow-hidden aspect-video flex flex-col items-center justify-center p-4">
              {cameraOn ? (
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <Avatar
                    src={currentUser.avatarUrl}
                    username={currentUser.username}
                    size="xl"
                    decoration={currentUser.avatarDecoration}
                  />
                  <div className="text-sm font-semibold text-white">{currentUser.username} (You)</div>
                </div>
              )}
              <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between px-2.5 py-1 rounded-lg bg-black/65 text-[11px] text-white">
                <span>You · Local</span>
                <span className="flex items-center gap-1.5">
                  {muted && <MicOff className="w-3 h-3 text-rose-400" />}
                  {screenSharing && <Monitor className="w-3 h-3 text-[#22D3EE]" />}
                </span>
              </div>
            </div>

            {remoteList.map((peer) => (
              <RemoteVideoTile
                key={peer.userId}
                peer={peer}
                user={usersMap.get(peer.userId)}
                audioOutputId={selectedSinkId}
                onAudioUnlockNeeded={() => setAudioBlocked(true)}
                unlockTrigger={audioUnlockTick}
              />
            ))}
          </div>

          <div className="p-4 border-t border-white/[0.06] bg-[#141519] flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={toggleMute}
              className={`min-w-[44px] min-h-[44px] px-4 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                muted ? 'bg-rose-600 text-white' : 'bg-[#262830] hover:bg-[#323540] text-white'
              }`}
            >
              {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span>{muted ? 'Unmute' : 'Mute'}</span>
            </button>

            <button
              type="button"
              onClick={() => void toggleCamera()}
              className={`min-w-[44px] min-h-[44px] px-4 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                cameraOn ? 'bg-[#6D5DF6] text-white' : 'bg-[#262830] hover:bg-[#323540] text-white'
              }`}
            >
              {cameraOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
              <span>{cameraOn ? 'Camera On' : 'Camera Off'}</span>
            </button>

            <button
              type="button"
              onClick={() => void toggleScreenShare()}
              className={`min-w-[44px] min-h-[44px] px-4 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                screenSharing ? 'bg-[#06B6D4] text-white' : 'bg-[#262830] hover:bg-[#323540] text-white'
              }`}
            >
              {screenSharing ? <MonitorOff className="w-4 h-4" /> : <Monitor className="w-4 h-4" />}
              <span>{screenSharing ? 'Stop Share' : 'Share Screen'}</span>
            </button>

            {audioOutputs.length > 0 && (
              <div className="min-h-[44px] flex items-center gap-1.5 bg-[#262830] px-3 py-2 rounded-xl text-xs text-zinc-200">
                <Volume2 className="w-4 h-4 text-[#22D3EE]" />
                <select
                  value={selectedSinkId}
                  onChange={(e) => setSelectedSinkId(e.target.value)}
                  className="bg-transparent text-xs focus:outline-none max-w-[140px]"
                >
                  <option value="">Default Speaker</option>
                  {audioOutputs.map((d) => (
                    <option key={d.deviceId} value={d.deviceId} className="bg-[#18191D]">
                      {d.label || 'Audio Output'}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={hangUp}
              className="min-w-[44px] min-h-[44px] px-5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
              <span>End Call</span>
            </button>
          </div>
        </div>
      )}

      {showHistoryModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#18191D] border border-white/10 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-[#22D3EE]" />
                <h4 className="font-display font-bold text-white">Call History</h4>
              </div>
              <button
                type="button"
                onClick={onCloseHistoryModal}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-white/[0.06] border-t border-white/[0.06]">
              {loadingHistory ? (
                <div className="py-8 text-center text-xs text-zinc-400">Loading call logs...</div>
              ) : historyList.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-500">
                  No voice or video calls logged yet.
                </div>
              ) : (
                historyList.map((c) => (
                  <div key={c.id} className="py-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-white">
                        {c.mediaMode === 'video' ? 'Video Call' : 'Voice Call'} · {c.scope.replace('_', ' ')}
                      </div>
                      <div className="text-zinc-400 font-mono tabular-nums">
                        {new Date(c.startedAt).toLocaleString()} · {c.participantIds.length} participant(s)
                      </div>
                    </div>
                    <div className="font-mono tabular-nums text-[#22D3EE]">
                      {c.durationSeconds > 0 ? formatDuration(c.durationSeconds) : c.status}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
