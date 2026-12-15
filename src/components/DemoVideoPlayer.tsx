import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Captions,
  ChevronLeft,
  ChevronRight,
  Download,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { DEMO_CHAPTERS } from '../shared/demoScript';
import {
  fetchChapterAudio,
  playChapterNarration,
  stopAllNarration,
  VoiceEngineMode,
} from '../lib/demoNarration';
import { triggerDemoMp4Download } from '../lib/downloadDemoMp4';
import { DemoVideoScenes } from './DemoVideoScenes';
import { EASE_OUT_IOS } from './GlassUI';

interface DemoVideoPlayerProps {
  open: boolean;
  onClose: () => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export const DemoVideoPlayer: React.FC<DemoVideoPlayerProps> = ({ open, onClose }) => {
  const [chapterIndex, setChapterIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [chapterProgress, setChapterProgress] = useState(0);
  const [muted, setMuted] = useState(false);
  const [showCaptions, setShowCaptions] = useState(true);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [voiceMode, setVoiceMode] = useState<VoiceEngineMode>('studio');
  const [downloadingMp4, setDownloadingMp4] = useState(false);
  const [exportNotice, setExportNotice] = useState('');

  const advanceGapTimerRef = useRef<number | null>(null);
  const chapter = DEMO_CHAPTERS[chapterIndex] || DEMO_CHAPTERS[0];

  const totalEstDuration = useMemo(
    () => DEMO_CHAPTERS.reduce((sum, c) => sum + c.durationHintSec, 0),
    []
  );

  const elapsedEstSec = useMemo(() => {
    const prior = DEMO_CHAPTERS.slice(0, chapterIndex).reduce((sum, c) => sum + c.durationHintSec, 0);
    return prior + chapter.durationHintSec * chapterProgress;
  }, [chapterIndex, chapter.durationHintSec, chapterProgress]);

  const clearGapTimer = useCallback(() => {
    if (advanceGapTimerRef.current !== null) {
      window.clearTimeout(advanceGapTimerRef.current);
      advanceGapTimerRef.current = null;
    }
  }, []);

  // Cleanup when modal closes or unmounts
  useEffect(() => {
    if (!open) {
      clearGapTimer();
      stopAllNarration();
      setIsPlaying(false);
    }
    return () => {
      clearGapTimer();
      stopAllNarration();
    };
  }, [open, clearGapTimer]);

  // Pre-fetch next chapter audio quietly in background (never plays!)
  useEffect(() => {
    if (!open) return;
    const next = DEMO_CHAPTERS[chapterIndex + 1];
    if (next) {
      fetchChapterAudio(next.id).catch(() => {});
    }
  }, [open, chapterIndex]);

  // Trigger single-channel narration whenever playing chapter or settings change
  useEffect(() => {
    clearGapTimer();
    if (!open || !isPlaying) {
      stopAllNarration();
      return;
    }

    let cancelled = false;
    setChapterProgress(0);

    playChapterNarration(chapter, {
      muted,
      playbackRate,
      onEngineChange: (mode) => {
        if (!cancelled) setVoiceMode(mode);
      },
      onProgress: (ratio) => {
        if (!cancelled) setChapterProgress(ratio);
      },
      onComplete: () => {
        if (cancelled) return;
        // 650ms clean silence gap before next chapter starts — zero voice overlap
        advanceGapTimerRef.current = window.setTimeout(() => {
          if (cancelled) return;
          if (chapterIndex < DEMO_CHAPTERS.length - 1) {
            setChapterProgress(0);
            setChapterIndex((idx) => idx + 1);
          } else {
            setIsPlaying(false);
            setChapterProgress(1);
          }
        }, 650);
      },
    });

    return () => {
      cancelled = true;
      clearGapTimer();
      stopAllNarration();
    };
  }, [open, isPlaying, chapterIndex, chapter, muted, playbackRate, clearGapTimer]);

  const jumpToChapter = (idx: number, autoplay = true) => {
    clearGapTimer();
    stopAllNarration();
    setChapterProgress(0);
    setChapterIndex(Math.max(0, Math.min(DEMO_CHAPTERS.length - 1, idx)));
    if (autoplay) {
      setIsPlaying(true);
    }
  };

  const handleTogglePlay = () => {
    clearGapTimer();
    if (isPlaying) {
      stopAllNarration();
      setIsPlaying(false);
    } else {
      if (chapterIndex === DEMO_CHAPTERS.length - 1 && chapterProgress >= 0.99) {
        setChapterIndex(0);
        setChapterProgress(0);
      }
      setIsPlaying(true);
    }
  };

  const handleRestart = () => {
    jumpToChapter(0, true);
  };

  const handleDownloadMp4 = async () => {
    if (downloadingMp4) return;
    setExportNotice('');
    setDownloadingMp4(true);
    try {
      await triggerDemoMp4Download();
      setExportNotice('Downloaded dobato-demo-walkthrough.mp4 directly.');
    } catch (err: any) {
      setExportNotice(err?.message || 'Unable to download MP4 video.');
    } finally {
      setDownloadingMp4(false);
    }
  };

  const activeCaption = useMemo(() => {
    return (
      [...chapter.captions].reverse().find((c) => chapterProgress >= c.atRatio) ||
      chapter.captions[0]
    );
  }, [chapter, chapterProgress]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              stopAllNarration();
              onClose();
            }
          }}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.24, ease: EASE_OUT_IOS }}
            className="glass-popover rounded-2xl w-full max-w-6xl overflow-hidden flex flex-col"
          >
            {/* Modal Top Header */}
            <div className="px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/assets/aistudio/image_172eaead.png"
                  alt="Dobato"
                  className="h-7 w-auto object-contain"
                />
                <div className="text-xs text-slate-300 font-medium">
                  <span className="font-bold text-white">Platform Walkthrough</span>
                  <span aria-hidden="true"> · </span>
                  <span>
                    {muted
                      ? 'Muted'
                      : voiceMode === 'studio'
                        ? 'Single-Channel Voiceover'
                        : 'Browser Voiceover'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadMp4}
                  disabled={downloadingMp4}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 whitespace-nowrap transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{downloadingMp4 ? 'Preparing MP4...' : 'Download MP4'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopAllNarration();
                    onClose();
                  }}
                  aria-label="Close demo video"
                  className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {downloadingMp4 && (
              <div className="px-5 py-2 bg-teal-50 border-b border-teal-200 text-xs font-semibold text-teal-950 flex items-center justify-between gap-4">
                <span>Rendering HD MP4 video with sequential non-overlapping voiceover...</span>
                <span className="font-mono">H.264 · AAC</span>
              </div>
            )}

            {exportNotice && (
              <div className="px-5 py-2 bg-emerald-50 border-b border-emerald-200 text-xs font-medium text-emerald-950 flex items-center justify-between gap-4">
                <span>{exportNotice}</span>
                <button
                  type="button"
                  onClick={() => setExportNotice('')}
                  className="font-semibold text-emerald-900 hover:underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Main Theater Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* 16:9 Stage + Control Deck */}
              <div className="lg:col-span-9 flex flex-col bg-slate-950">
                <div className="relative aspect-video w-full overflow-hidden">
                  {/* Animated Chapter Scene */}
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={chapter.id}
                      initial={{ opacity: 0, x: 14 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -14 }}
                      transition={{ duration: 0.24, ease: EASE_OUT_IOS }}
                      className="w-full h-full"
                    >
                      <DemoVideoScenes chapterId={chapter.id} progress={chapterProgress} />
                    </motion.div>
                  </AnimatePresence>

                  {/* Click-to-Play Overlay before playback starts */}
                  {!isPlaying && chapterIndex === 0 && chapterProgress === 0 && (
                    <div className="absolute inset-0 bg-slate-950/45 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center">
                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.04 }}
                        whileTap={{ scale: 0.96 }}
                        onClick={handleTogglePlay}
                        className="px-6 py-3.5 bg-teal-600 hover:bg-teal-500 text-white rounded-2xl shadow-xl inline-flex items-center gap-2.5 text-sm font-bold"
                      >
                        <Play className="w-5 h-5 fill-current" />
                        <span>Play Guided Video Walkthrough</span>
                      </motion.button>
                      <p className="mt-3 text-xs font-medium text-white/90 max-w-md">
                        {DEMO_CHAPTERS.length} chapters covering farmer transport hardships, empty return matching, live corridor tracking, pricing, chat, and admin verification.
                      </p>
                    </div>
                  )}

                  {/* Lower-Third Synchronized Captions */}
                  {showCaptions && activeCaption && (
                    <div className="absolute bottom-3 left-4 right-4 flex justify-center pointer-events-none">
                      <div className="px-4 py-2 rounded-xl bg-slate-950/88 backdrop-blur-md border border-white/15 text-white text-xs sm:text-sm font-medium text-center max-w-2xl shadow-lg">
                        {activeCaption.text}
                      </div>
                    </div>
                  )}
                </div>

                {/* Chapter Timeline & Controls */}
                <div className="glass-dark rounded-none border-x-0 border-b-0 px-4 py-3 text-white space-y-2.5">
                  {/* Dynamic Multi-Segment Scrubber */}
                  <div
                    className="grid gap-1.5"
                    style={{ gridTemplateColumns: `repeat(${DEMO_CHAPTERS.length}, minmax(0, 1fr))` }}
                    role="group"
                    aria-label="Demo chapters timeline"
                  >
                    {DEMO_CHAPTERS.map((c, idx) => {
                      const fillPct =
                        idx < chapterIndex ? 100 : idx === chapterIndex ? Math.round(chapterProgress * 100) : 0;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => jumpToChapter(idx, true)}
                          title={c.title}
                          className="group py-1 text-left focus-visible:outline-none"
                        >
                          <div className="h-1.5 w-full rounded-full bg-white/20 overflow-hidden group-hover:h-2 transition-all">
                            <div
                              className="h-full bg-teal-400 transition-all duration-150"
                              style={{ width: `${fillPct}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Playback Controls Row */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleTogglePlay}
                        className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{isPlaying ? 'Pause' : 'Play'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => jumpToChapter(chapterIndex - 1, isPlaying)}
                        disabled={chapterIndex === 0}
                        aria-label="Previous chapter"
                        className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => jumpToChapter(chapterIndex + 1, isPlaying)}
                        disabled={chapterIndex === DEMO_CHAPTERS.length - 1}
                        aria-label="Next chapter"
                        className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleRestart}
                        aria-label="Restart demo"
                        className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono text-xs text-slate-200 tabular-nums ml-1">
                        {formatClock(elapsedEstSec)} / {formatClock(totalEstDuration)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setPlaybackRate((r) => (r === 1 ? 1.25 : r === 1.25 ? 1.5 : 1))
                        }
                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-mono font-semibold text-white"
                      >
                        {playbackRate}x
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCaptions((c) => !c)}
                        aria-label="Toggle captions"
                        className={`p-1.5 rounded-lg border text-xs transition-colors ${
                          showCaptions
                            ? 'bg-teal-600/80 border-teal-400 text-white'
                            : 'bg-white/10 border-white/15 text-slate-300'
                        }`}
                      >
                        <Captions className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setMuted((m) => !m)}
                        aria-label={muted ? 'Unmute voiceover' : 'Mute voiceover'}
                        className={`p-1.5 rounded-lg border text-xs transition-colors ${
                          muted
                            ? 'bg-amber-600/80 border-amber-400 text-white'
                            : 'bg-white/10 border-white/15 text-white'
                        }`}
                      >
                        {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Chapter Sidebar */}
              <div className="lg:col-span-3 border-t lg:border-t-0 lg:border-l border-white/10 flex flex-col max-h-[520px]">
                <div className="p-4 border-b border-white/10">
                  <div className="text-xs font-bold text-white">Walkthrough Chapters</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Click any step to jump
                  </div>
                </div>
                <div className="divide-y divide-white/10 overflow-y-auto flex-1">
                  {DEMO_CHAPTERS.map((c, idx) => {
                    const active = idx === chapterIndex;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => jumpToChapter(idx, true)}
                        className={`w-full text-left p-3.5 transition-colors ${
                          active
                            ? 'bg-emerald-500/20 text-white'
                            : 'hover:bg-white/5 text-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px] font-mono">
                          <span className={active ? 'text-emerald-300 font-bold' : 'text-emerald-400 font-semibold'}>
                            {c.kicker}
                          </span>
                          <span className="text-slate-400">{c.durationHintSec}s</span>
                        </div>
                        <div className="text-xs font-bold mt-1 leading-snug">{c.title}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
