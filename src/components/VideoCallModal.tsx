import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RotateCcw,
  Send,
  Signal,
  Truck,
  User,
  Video,
  VideoOff,
  Volume2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { EASE_OUT_IOS, GlassModal } from './GlassUI';

export interface VideoCallTarget {
  userId: number;
  name: string;
  roleLabel?: string;
  incomingOffer?: RTCSessionDescriptionInit | null;
  partnerName?: string;
  callerName?: string;
}

interface VideoCallModalProps {
  target: VideoCallTarget | null;
  onClose: () => void;
}

interface PhoneScriptLine {
  id: string;
  speaker: 'dorje' | 'yujash';
  name: string;
  role: string;
  text: string;
  delayMs: number;
}

const VIRTUAL_CONVERSATION_SCRIPT: PhoneScriptLine[] = [
  {
    id: 'l1',
    speaker: 'yujash',
    name: 'Yujash Pradhan',
    role: 'Seller · Pokhara',
    text: 'Namaste Dorje! Just posted 600 kg fresh apples from Pokhara for NPR 11,500.',
    delayMs: 900,
  },
  {
    id: 'l2',
    speaker: 'dorje',
    name: 'Dorje',
    role: 'Driver · BA 2 KHA 4512',
    text: 'Namaste Yujash! I saw your offer on Dobato. My cold-chain truck is passing Naudanda now.',
    delayMs: 2800,
  },
  {
    id: 'l3',
    speaker: 'yujash',
    name: 'Yujash Pradhan',
    role: 'Seller · Pokhara',
    text: 'Great! Can you reach Kalimati Market by 4:30 PM with cooling on?',
    delayMs: 4900,
  },
  {
    id: 'l4',
    speaker: 'dorje',
    name: 'Dorje',
    role: 'Driver · BA 2 KHA 4512',
    text: 'Yes, 4°C cold hold is ready. I just accepted your offer — arriving at pickup in 20 mins!',
    delayMs: 7000,
  },
  {
    id: 'l5',
    speaker: 'yujash',
    name: 'Yujash Pradhan',
    role: 'Seller · Pokhara',
    text: 'Awesome, crates are packed at Gate 2. Sharing Pickup Code 4821 when you arrive.',
    delayMs: 9200,
  },
  {
    id: 'l6',
    speaker: 'dorje',
    name: 'Dorje',
    role: 'Driver · BA 2 KHA 4512',
    text: 'Got it! Live road tracking is active on your Dobato screen.',
    delayMs: 11300,
  },
];

export const VideoCallModal: React.FC<VideoCallModalProps> = ({ target, onClose }) => {
  const { dbUser, lastWsEvent, sendWsSignal } = useAuth();

  const [callState, setCallState] = useState<'idle' | 'ringing' | 'incoming' | 'connected' | 'ended'>('idle');
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [elapsedSec, setElapsedSec] = useState(0);

  // Animated virtual smartphone conversation state
  const [visibleLineCount, setVisibleLineCount] = useState(0);
  const [typingSpeaker, setTypingSpeaker] = useState<'dorje' | 'yujash' | null>('yujash');
  const [replayNonce, setReplayNonce] = useState(0);
  const [customMessages, setCustomMessages] = useState<
    Array<{ id: string; speaker: 'dorje' | 'yujash'; name: string; text: string }>
  >([]);
  const [draftText, setDraftText] = useState('');

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const cleanupMedia = () => {
    if (peerRef.current) {
      peerRef.current.close();
      peerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const setupPeer = async () => {
    cleanupMedia();
    let stream: MediaStream | null = null;
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        streamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
      }
    } catch {
      // Preview iframe without camera permission smoothly uses virtual phone video tiles
    }

    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });
    peerRef.current = pc;

    if (stream) {
      stream.getTracks().forEach((track) => pc.addTrack(track, stream!));
    }

    pc.ontrack = (evt) => {
      if (remoteVideoRef.current && evt.streams[0]) {
        remoteVideoRef.current.srcObject = evt.streams[0];
      }
    };

    pc.onicecandidate = (evt) => {
      if (evt.candidate && target) {
        sendWsSignal('call:signal', {
          toUserId: target.userId,
          signalType: 'ice',
          candidate: evt.candidate,
          callerName: dbUser?.fullName || 'Yujash Pradhan',
        });
      }
    };

    return pc;
  };

  useEffect(() => {
    if (!target) {
      cleanupMedia();
      setCallState('idle');
      setElapsedSec(0);
      setVisibleLineCount(0);
      setCustomMessages([]);
      return;
    }

    setCustomMessages([]);
    setVisibleLineCount(0);
    setTypingSpeaker('yujash');

    let autoConnectTimer: number | null = null;

    if (target.incomingOffer) {
      setCallState('incoming');
    } else {
      setCallState('ringing');
      (async () => {
        try {
          const pc = await setupPeer();
          const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
          await pc.setLocalDescription(offer);
          sendWsSignal('call:signal', {
            toUserId: target.userId,
            signalType: 'offer',
            sdp: offer,
            callerName: dbUser?.fullName || 'Yujash Pradhan',
            roleLabel: dbUser?.role || 'member',
          });
        } catch {
          // Virtual call mode stays connected cleanly
        }
      })();

      // Smoothly connect virtual smartphone call after brief ring
      autoConnectTimer = window.setTimeout(() => {
        setCallState((curr) => (curr === 'ringing' ? 'connected' : curr));
      }, 1000);
    }

    return () => {
      if (autoConnectTimer) window.clearTimeout(autoConnectTimer);
      cleanupMedia();
    };
  }, [target?.userId, target?.incomingOffer]);

  // Listen for remote WebRTC signals
  useEffect(() => {
    if (!target || !lastWsEvent || lastWsEvent.event !== 'call:signal') return;
    const payload = lastWsEvent.payload || {};
    if (Number(payload.fromUserId) !== target.userId) return;

    const pc = peerRef.current;
    if (payload.signalType === 'answer' && payload.sdp && pc) {
      pc.setRemoteDescription(new RTCSessionDescription(payload.sdp)).catch(() => {});
      setCallState('connected');
    } else if (payload.signalType === 'ice' && payload.candidate && pc) {
      pc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {});
    } else if (payload.signalType === 'end') {
      setCallState('ended');
      cleanupMedia();
    }
  }, [lastWsEvent, target]);

  // Live call duration ticker
  useEffect(() => {
    if (callState !== 'connected') return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [callState]);

  // Animate conversation between Dorje and Yujash Pradhan inside the virtual phone
  useEffect(() => {
    if (!target || callState !== 'connected') return;
    setVisibleLineCount(0);
    setTypingSpeaker('yujash');

    const timers: number[] = [];
    VIRTUAL_CONVERSATION_SCRIPT.forEach((line, idx) => {
      const preTimer = window.setTimeout(() => {
        setTypingSpeaker(line.speaker);
      }, Math.max(0, line.delayMs - 650));

      const showTimer = window.setTimeout(() => {
        setVisibleLineCount(idx + 1);
        const nextLine = VIRTUAL_CONVERSATION_SCRIPT[idx + 1];
        setTypingSpeaker(nextLine ? nextLine.speaker : null);
      }, line.delayMs);

      timers.push(preTimer, showTimer);
    });

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [callState, target, replayNonce]);

  useEffect(() => {
    chatScrollRef.current?.scrollTo({
      top: chatScrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [visibleLineCount, customMessages.length, typingSpeaker]);

  const handleAnswer = async () => {
    if (!target) return;
    try {
      const pc = await setupPeer();
      if (target.incomingOffer) {
        await pc.setRemoteDescription(new RTCSessionDescription(target.incomingOffer));
      }
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      sendWsSignal('call:signal', {
        toUserId: target.userId,
        signalType: 'answer',
        sdp: answer,
        callerName: dbUser?.fullName || 'Yujash Pradhan',
      });
      setCallState('connected');
    } catch {
      setCallState('connected');
    }
  };

  const handleEndCall = () => {
    if (target) {
      sendWsSignal('call:signal', {
        toUserId: target.userId,
        signalType: 'end',
      });
    }
    cleanupMedia();
    onClose();
  };

  const toggleMic = () => {
    const next = !micEnabled;
    setMicEnabled(next);
    streamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
  };

  const toggleCam = () => {
    const next = !camEnabled;
    setCamEnabled(next);
    streamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
  };

  const handleSendCustomMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftText.trim();
    if (!trimmed) return;
    const isDriver = dbUser?.role === 'operator';
    setCustomMessages((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        speaker: isDriver ? 'dorje' : 'yujash',
        name: isDriver ? 'Dorje' : 'Yujash Pradhan',
        text: trimmed,
      },
    ]);
    setDraftText('');
  };

  const mins = Math.floor(elapsedSec / 60);
  const secs = elapsedSec % 60;
  const clock = `${mins}:${secs.toString().padStart(2, '0')}`;

  const visibleScript = VIRTUAL_CONVERSATION_SCRIPT.slice(0, visibleLineCount);
  const activeSpeaker =
    typingSpeaker ||
    (visibleScript.length > 0 ? visibleScript[visibleScript.length - 1].speaker : 'dorje');

  const driverDisplayName = target?.partnerName || (target?.name && !target.name.includes('Yujash') ? target.name : 'Dorje');
  const sellerDisplayName = target?.callerName || 'Yujash Pradhan';

  return (
    <GlassModal open={Boolean(target)} onClose={handleEndCall} maxWidthClass="max-w-md">
      {target && (
        <div className="p-3 sm:p-4 bg-[#0D1410] rounded-[28px] border-[4px] border-[#2E4235] shadow-2xl text-[#EEF0E3]">
          {/* Virtual Smartphone Top Status & Notch Bar */}
          <div className="flex items-center justify-between px-3 pt-1 pb-2.5 text-xs font-semibold text-[#C8D3B3]">
            <span className="inline-flex items-center gap-1.5">
              <Signal className="w-3.5 h-3.5 text-[#D3DB9E]" />
              <span>Nepal Telecom · 4G</span>
            </span>
            <div className="w-16 h-3.5 rounded-full bg-[#1C2A21] border border-[#EEF0E3]/15" aria-hidden="true" />
            <div className="flex items-center gap-2">
              <span className="font-mono text-[#D3DB9E] tabular-nums">
                {callState === 'connected' ? clock : '0:00'}
              </span>
              <button
                type="button"
                onClick={handleEndCall}
                className="p-1 rounded-full hover:bg-[#22332A] text-[#C8D3B3]"
                aria-label="Close virtual phone"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Virtual Video Feed Area (Dorje & Yujash Pradhan) */}
          <div className="relative h-48 rounded-[16px] overflow-hidden bg-gradient-to-br from-[#1C2E23] via-[#111A14] to-[#263C2D] border border-[#D3DB9E]/30">
            <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover opacity-80" />

            {/* Dual Participant Live Call Overlay */}
            <div className="absolute inset-0 p-3 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-full bg-[#111A14]/85 border border-[#D3DB9E]/35 text-xs font-bold text-[#D3DB9E] inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>
                    {callState === 'ringing'
                      ? 'Calling...'
                      : callState === 'incoming'
                      ? 'Incoming Call'
                      : `Live Video · ${clock}`}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setReplayNonce((n) => n + 1)}
                  className="px-2.5 py-1 rounded-full bg-[#22332A]/90 border border-[#EEF0E3]/25 text-xs font-semibold text-[#EEF0E3] hover:bg-[#3E5530] inline-flex items-center gap-1"
                  title="Replay animated conversation"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Replay</span>
                </button>
              </div>

              {/* Main Driver View (Dorje) + Active Speaker Voice Bars */}
              <div className="flex items-center gap-3">
                <div
                  className={`relative w-14 h-14 rounded-full bg-[#22332A] border-2 flex items-center justify-center shrink-0 transition-all ${
                    activeSpeaker === 'dorje'
                      ? 'border-[#D3DB9E] shadow-[0_0_0_4px_rgba(211,219,158,0.25)] scale-105'
                      : 'border-[#EEF0E3]/30'
                  }`}
                >
                  <Truck className="w-6 h-6 text-[#D3DB9E]" />
                </div>
                <div className="min-w-0">
                  <div className="text-base font-bold text-[#EEF0E3] truncate">{driverDisplayName}</div>
                  <div className="text-xs text-[#C8D3B3]">Freelance Driver · BA 2 KHA 4512</div>
                  {activeSpeaker === 'dorje' && callState === 'connected' && (
                    <div className="mt-1 flex items-center gap-1" aria-label="Dorje speaking">
                      {[10, 16, 12, 18, 9].map((h, idx) => (
                        <motion.span
                          key={idx}
                          animate={{ height: [4, h, 5] }}
                          transition={{ repeat: Infinity, duration: 0.65, delay: idx * 0.1 }}
                          className="w-1 rounded-full bg-[#D3DB9E]"
                        />
                      ))}
                      <span className="text-xs font-semibold text-[#D3DB9E] ml-1">Speaking</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* PiP Tile: Yujash Pradhan */}
            <div
              className={`absolute bottom-2.5 right-2.5 w-32 rounded-[10px] overflow-hidden bg-[#18261D]/95 border-2 p-2 transition-all shadow-lg ${
                activeSpeaker === 'yujash'
                  ? 'border-[#D3DB9E] shadow-[0_0_0_3px_rgba(211,219,158,0.25)]'
                  : 'border-[#EEF0E3]/25'
              }`}
            >
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className={`absolute inset-0 w-full h-full object-cover opacity-40 ${camEnabled ? '' : 'hidden'}`}
              />
              <div className="relative z-10 flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-[#6B4A2F] border border-[#D3DB9E]/50 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4 text-[#EEF0E3]" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#EEF0E3] truncate">{sellerDisplayName}</div>
                  <div className="text-[10px] text-[#D3DB9E]">
                    {activeSpeaker === 'yujash' && callState === 'connected' ? 'Speaking...' : 'Seller'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Animated Live Conversation Panel inside Virtual Phone */}
          <div className="mt-3 rounded-[14px] bg-[#16231B] border border-[#EEF0E3]/15 overflow-hidden">
            <div className="px-3.5 py-2 border-b border-[#EEF0E3]/12 flex items-center justify-between text-xs font-semibold text-[#D3DB9E]">
              <span>Live Call Conversation</span>
              <span className="text-[#C8D3B3]">Dorje ↔ Yujash Pradhan</span>
            </div>

            <div ref={chatScrollRef} className="h-56 overflow-y-auto p-3 space-y-2.5">
              <AnimatePresence initial={false}>
                {visibleScript.map((line) => {
                  const isDorje = line.speaker === 'dorje';
                  return (
                    <motion.div
                      key={`${replayNonce}-${line.id}`}
                      initial={{ opacity: 0, y: 10, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ duration: 0.22, ease: EASE_OUT_IOS }}
                      className={`flex flex-col ${isDorje ? 'items-start' : 'items-end'}`}
                    >
                      <span className="text-[11px] font-bold text-[#C8D3B3] mb-0.5 px-1">
                        {line.name}
                      </span>
                      <div
                        className={`max-w-[86%] px-3.5 py-2 rounded-[12px] text-sm leading-snug ${
                          isDorje
                            ? 'bg-[#22332A] border border-[#D3DB9E]/30 text-[#EEF0E3] rounded-bl-[3px]'
                            : 'bg-[#D3DB9E] text-[#1B2A1F] font-medium rounded-br-[3px]'
                        }`}
                      >
                        {line.text}
                      </div>
                    </motion.div>
                  );
                })}

                {customMessages.map((msg) => {
                  const isDorje = msg.speaker === 'dorje';
                  return (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`flex flex-col ${isDorje ? 'items-start' : 'items-end'}`}
                    >
                      <span className="text-[11px] font-bold text-[#C8D3B3] mb-0.5 px-1">{msg.name}</span>
                      <div
                        className={`max-w-[86%] px-3.5 py-2 rounded-[12px] text-sm leading-snug ${
                          isDorje
                            ? 'bg-[#22332A] border border-[#D3DB9E]/30 text-[#EEF0E3]'
                            : 'bg-[#D3DB9E] text-[#1B2A1F] font-medium'
                        }`}
                      >
                        {msg.text}
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>

              {callState === 'connected' && typingSpeaker && (
                <div
                  className={`flex items-center gap-1.5 text-xs text-[#D3DB9E] px-1 ${
                    typingSpeaker === 'dorje' ? 'justify-start' : 'justify-end'
                  }`}
                >
                  <span className="inline-flex gap-1 px-2.5 py-1.5 rounded-full bg-[#22332A] border border-[#D3DB9E]/25">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D3DB9E] animate-bounce" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D3DB9E] animate-bounce [animation-delay:120ms]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D3DB9E] animate-bounce [animation-delay:240ms]" />
                  </span>
                </div>
              )}
            </div>

            {/* Interactive Quick Reply inside Virtual Phone */}
            <form onSubmit={handleSendCustomMessage} className="p-2 border-t border-[#EEF0E3]/12 flex gap-2">
              <input
                type="text"
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                placeholder="Type message on phone..."
                className="flex-1 px-3 py-2 rounded-full bg-[#111A14] border border-[#EEF0E3]/20 text-sm text-[#EEF0E3] placeholder:text-[#C8D3B3]/60 focus:outline-none focus:border-[#D3DB9E]"
              />
              <button
                type="submit"
                className="w-9 h-9 rounded-full bg-[#D3DB9E] text-[#1B2A1F] flex items-center justify-center hover:bg-[#EEF0E3] shrink-0"
                aria-label="Send phone message"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* Virtual Smartphone Bottom Call Controls */}
          <div className="flex items-center justify-center gap-3 pt-3 pb-1">
            {callState === 'incoming' ? (
              <button
                type="button"
                onClick={handleAnswer}
                className="px-6 py-3 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold inline-flex items-center gap-2"
              >
                <Phone className="w-4 h-4" />
                <span>Answer</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={toggleMic}
                  className={`w-11 h-11 rounded-full flex items-center justify-center border transition-colors ${
                    micEnabled
                      ? 'bg-[#1C2A21] border-[#EEF0E3]/25 text-[#EEF0E3]'
                      : 'bg-red-600 border-red-400 text-white'
                  }`}
                  title={micEnabled ? 'Mute mic' : 'Unmute mic'}
                >
                  {micEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={toggleCam}
                  className={`w-11 h-11 rounded-full flex items-center justify-center border transition-colors ${
                    camEnabled
                      ? 'bg-[#1C2A21] border-[#EEF0E3]/25 text-[#EEF0E3]'
                      : 'bg-red-600 border-red-400 text-white'
                  }`}
                  title={camEnabled ? 'Camera off' : 'Camera on'}
                >
                  {camEnabled ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setSpeakerOn((s) => !s)}
                  className={`w-11 h-11 rounded-full flex items-center justify-center border transition-colors ${
                    speakerOn
                      ? 'bg-[#1C2A21] border-[#EEF0E3]/25 text-[#D3DB9E]'
                      : 'bg-[#111A14] border-[#EEF0E3]/15 text-[#C8D3B3]'
                  }`}
                  title="Speaker"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleEndCall}
              className="px-6 py-3 rounded-full bg-red-600 hover:bg-red-500 text-white text-sm font-bold inline-flex items-center gap-2 shadow-lg"
            >
              <PhoneOff className="w-4 h-4" />
              <span>End</span>
            </button>
          </div>
        </div>
      )}
    </GlassModal>
  );
};
