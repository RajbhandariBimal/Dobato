import { DemoChapter } from '../shared/demoScript';

export type VoiceEngineMode = 'studio' | 'browser' | 'muted';

interface CachedChapterAudio {
  objectUrl: string;
  arrayBuffer: ArrayBuffer;
}

// Module-level singleton state guaranteeing only ONE voice ever plays at a time.
let globalPlaybackToken = 0;
let activeAudioEl: HTMLAudioElement | null = null;
let activeFetchController: AbortController | null = null;
let activeSilentTimer: number | null = null;
let activeSpeechKeepAlive: number | null = null;
let activeProgressRaf: number | null = null;
let serverTtsAvailable: boolean | null = null;
let cachedPreferredVoice: SpeechSynthesisVoice | null = null;

const audioCache = new Map<string, CachedChapterAudio>();
const inFlightPrefetches = new Map<string, Promise<CachedChapterAudio | null>>();

function getPreferredSpeechVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return cachedPreferredVoice;

  if (cachedPreferredVoice && voices.some((v) => v.voiceURI === cachedPreferredVoice?.voiceURI)) {
    return cachedPreferredVoice;
  }

  const preferred =
    voices.find((v) => /en[-_](US|GB|AU)/i.test(v.lang) && /natural|google|samantha|daniel|aria/i.test(v.name)) ||
    voices.find((v) => /^en[-_]/i.test(v.lang)) ||
    voices[0] ||
    null;

  cachedPreferredVoice = preferred;
  return preferred;
}

export function stopAllNarration(): void {
  globalPlaybackToken += 1;

  if (activeFetchController) {
    activeFetchController.abort();
    activeFetchController = null;
  }

  if (activeSilentTimer !== null) {
    window.clearTimeout(activeSilentTimer);
    activeSilentTimer = null;
  }

  if (activeSpeechKeepAlive !== null) {
    window.clearInterval(activeSpeechKeepAlive);
    activeSpeechKeepAlive = null;
  }

  if (activeProgressRaf !== null) {
    window.cancelAnimationFrame(activeProgressRaf);
    activeProgressRaf = null;
  }

  if (activeAudioEl) {
    try {
      activeAudioEl.onended = null;
      activeAudioEl.onerror = null;
      activeAudioEl.ontimeupdate = null;
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
      activeAudioEl.removeAttribute('src');
      activeAudioEl.load();
    } catch {
      // ignore cleanup errors
    }
    activeAudioEl = null;
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function fetchChapterAudio(
  chapterId: string,
  signal?: AbortSignal
): Promise<CachedChapterAudio | null> {
  const existing = audioCache.get(chapterId);
  if (existing) return existing;

  if (serverTtsAvailable === false) {
    return null;
  }

  const pending = inFlightPrefetches.get(chapterId);
  if (pending && !signal) {
    return pending;
  }

  const reqPromise = (async (): Promise<CachedChapterAudio | null> => {
    try {
      const res = await fetch('/api/demo/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chapterId }),
        signal,
      });

      if (res.status === 503) {
        serverTtsAvailable = false;
        return null;
      }

      if (!res.ok) {
        return null;
      }

      const data = await res.json();
      if (!data?.base64Audio) return null;

      serverTtsAvailable = true;
      const arrayBuffer = base64ToArrayBuffer(data.base64Audio);
      const blob = new Blob([arrayBuffer], { type: data.mimeType || 'audio/wav' });
      const objectUrl = URL.createObjectURL(blob);
      const entry = { objectUrl, arrayBuffer };
      audioCache.set(chapterId, entry);
      return entry;
    } catch {
      return null;
    } finally {
      inFlightPrefetches.delete(chapterId);
    }
  })();

  if (!signal) {
    inFlightPrefetches.set(chapterId, reqPromise);
  }
  return reqPromise;
}

export function isServerTtsKnownUnavailable(): boolean {
  return serverTtsAvailable === false;
}

export interface PlayNarrationOptions {
  muted: boolean;
  playbackRate: number;
  onEngineChange: (mode: VoiceEngineMode) => void;
  onProgress: (ratio: number) => void;
  onComplete: () => void;
}

/**
 * Plays narration for a single chapter and guarantees zero overlapping voices.
 * Any prior audio element, fetch, or speechSynthesis utterance is stopped first.
 */
export async function playChapterNarration(
  chapter: DemoChapter,
  options: PlayNarrationOptions
): Promise<void> {
  stopAllNarration();
  const myToken = globalPlaybackToken;

  const isStale = () => myToken !== globalPlaybackToken;

  if (options.muted) {
    options.onEngineChange('muted');
    const durationMs = Math.max(4000, (chapter.durationHintSec * 1000) / options.playbackRate);
    const start = performance.now();

    const tick = () => {
      if (isStale()) return;
      const ratio = Math.min(1, (performance.now() - start) / durationMs);
      options.onProgress(ratio);
      if (ratio < 1) {
        activeProgressRaf = window.requestAnimationFrame(tick);
      }
    };
    activeProgressRaf = window.requestAnimationFrame(tick);

    activeSilentTimer = window.setTimeout(() => {
      if (isStale()) return;
      options.onProgress(1);
      options.onComplete();
    }, durationMs);
    return;
  }

  const controller = new AbortController();
  activeFetchController = controller;
  const cachedOrFetched = await fetchChapterAudio(chapter.id, controller.signal);

  if (isStale()) return;
  activeFetchController = null;

  if (cachedOrFetched) {
    options.onEngineChange('studio');
    const audio = new Audio(cachedOrFetched.objectUrl);
    audio.playbackRate = options.playbackRate;
    activeAudioEl = audio;

    const updateProgress = () => {
      if (isStale() || !activeAudioEl) return;
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : chapter.durationHintSec;
      options.onProgress(Math.min(1, audio.currentTime / dur));
      if (!audio.paused && !audio.ended) {
        activeProgressRaf = window.requestAnimationFrame(updateProgress);
      }
    };

    audio.onended = () => {
      if (isStale()) return;
      options.onProgress(1);
      activeAudioEl = null;
      options.onComplete();
    };

    audio.onerror = () => {
      if (isStale()) return;
      activeAudioEl = null;
      // Fallback to single-channel browser speech if audio element fails
      speakWithBrowserSynthesis(chapter, myToken, options);
    };

    try {
      await audio.play();
      if (isStale()) {
        audio.pause();
        return;
      }
      activeProgressRaf = window.requestAnimationFrame(updateProgress);
      return;
    } catch {
      if (isStale()) return;
      activeAudioEl = null;
      speakWithBrowserSynthesis(chapter, myToken, options);
      return;
    }
  }

  speakWithBrowserSynthesis(chapter, myToken, options);
}

function speakWithBrowserSynthesis(
  chapter: DemoChapter,
  myToken: number,
  options: PlayNarrationOptions
): void {
  const isStale = () => myToken !== globalPlaybackToken;
  if (isStale()) return;

  if (typeof window === 'undefined' || !window.speechSynthesis) {
    // Silent timed fallback if environment has no speechSynthesis
    options.onEngineChange('muted');
    const durationMs = (chapter.durationHintSec * 1000) / options.playbackRate;
    activeSilentTimer = window.setTimeout(() => {
      if (isStale()) return;
      options.onProgress(1);
      options.onComplete();
    }, durationMs);
    return;
  }

  options.onEngineChange('browser');

  // Ensure queue is completely empty before speaking
  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(chapter.narration);
  const voice = getPreferredSpeechVoice();
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
  } else {
    utterance.lang = 'en-US';
  }
  utterance.rate = Math.min(1.5, Math.max(0.85, options.playbackRate));
  utterance.pitch = 1;
  utterance.volume = 1;

  const estDurationMs = Math.max(4500, (chapter.durationHintSec * 1000) / options.playbackRate);
  const start = performance.now();
  let completed = false;

  const finishOnce = () => {
    if (completed || isStale()) return;
    completed = true;
    if (activeSpeechKeepAlive !== null) {
      window.clearInterval(activeSpeechKeepAlive);
      activeSpeechKeepAlive = null;
    }
    if (activeProgressRaf !== null) {
      window.cancelAnimationFrame(activeProgressRaf);
      activeProgressRaf = null;
    }
    options.onProgress(1);
    options.onComplete();
  };

  utterance.onend = finishOnce;
  utterance.onerror = () => {
    if (isStale()) return;
    // Wait remaining visual time only if aborted/errored unexpectedly while still active
    if (!completed) {
      activeSilentTimer = window.setTimeout(finishOnce, 1200);
    }
  };

  const tick = () => {
    if (isStale() || completed) return;
    const ratio = Math.min(0.96, (performance.now() - start) / estDurationMs);
    options.onProgress(ratio);
    activeProgressRaf = window.requestAnimationFrame(tick);
  };
  activeProgressRaf = window.requestAnimationFrame(tick);

  // Chrome long-utterance keepalive (prevents silent stall after ~14s without re-speaking)
  activeSpeechKeepAlive = window.setInterval(() => {
    if (isStale() || completed) return;
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
  }, 5000);

  window.speechSynthesis.speak(utterance);
}
