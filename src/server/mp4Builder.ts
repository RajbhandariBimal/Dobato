import { execFile } from 'child_process';
import crypto from 'crypto';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import { DEMO_CHAPTERS, DemoChapter } from '../shared/demoScript.ts';

const execFileAsync = promisify(execFile);

const CACHE_DIR = path.join(os.tmpdir(), 'dobato-demo-mp4-cache');
const FONT_REGULAR = '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf';
const FONT_BOLD = '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf';
const FONT_MONO = '/usr/share/fonts/truetype/jetbrains/JetBrainsMono-Bold.ttf';

const CHAPTER_IMAGE_MAP: Record<string, { file: string; caption: string }> = {
  'farmer-hardships': {
    file: 'src/assets/images/cargo_mustang_apples_1796460405794.jpg',
    caption: 'Mustang & Rural Hills -> Wholesale Markets',
  },
  intro: {
    file: 'src/assets/images/hero_nepal_highway_truck_1796460406038.jpg',
    caption: 'Pokhara <-> Kathmandu · Return Freight Network',
  },
  roles: {
    file: 'src/assets/images/vehicle_pickup_mini_1796460405588.jpg',
    caption: 'Customer · Transport Operator · Admin',
  },
  corridors: {
    file: 'src/assets/images/hero_nepal_highway_truck_1796460406038.jpg',
    caption: 'Prithvi, Mahendra & East-West Corridors',
  },
  marketplace: {
    file: 'src/assets/images/vehicle_medium_cargo_1796460406581.jpg',
    caption: 'Verified Return Trucks & Live Tracking',
  },
  customer: {
    file: 'src/assets/images/cargo_retail_pallets_1796460406439.jpg',
    caption: 'Smart Matching & Direct NPR Offers',
  },
  operator: {
    file: 'src/assets/images/vehicle_refrigerated_van_1796460405614.jpg',
    caption: 'Atomic Capacity Lock & Highway Check-Ins',
  },
  admin: {
    file: 'src/assets/images/vehicle_medium_cargo_1796460406581.jpg',
    caption: 'Bluebook Verification & Corridor Analytics',
  },
};

export interface SynthesizeFn {
  (chapterId: string, text: string): Promise<{ base64Wav: string; mimeType: string }>;
}

const inFlightMp4Builds = new Map<string, Promise<string>>();

function formatAssTime(sec: number): string {
  const safe = Math.max(0, sec);
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const cs = Math.min(99, Math.floor((safe - Math.floor(safe)) * 100));
  return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function escapeAssText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\{/g, '\\{').replace(/\}/g, '\\}').replace(/\r?\n/g, '\\N');
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function probeAudioDuration(wavPath: string, fallbackSec: number): Promise<number> {
  try {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      wavPath,
    ]);
    const parsed = parseFloat(stdout.trim());
    if (Number.isFinite(parsed) && parsed > 0.5) {
      return parsed;
    }
  } catch {
    // fallback to wav header math
  }

  try {
    const stat = await fs.stat(wavPath);
    if (stat.size > 44) {
      // 24kHz mono 16-bit PCM = 48000 bytes/sec
      return Math.max(2, (stat.size - 44) / 48000);
    }
  } catch {
    // ignore
  }
  return fallbackSec;
}

async function renderChapterCardPng(
  chapter: DemoChapter,
  outPngPath: string,
  tmpDir: string
): Promise<void> {
  const root = process.cwd();
  const logoPath = path.resolve(root, 'public/assets/aistudio/image_172eaead.png');
  const assetInfo = CHAPTER_IMAGE_MAP[chapter.id] || CHAPTER_IMAGE_MAP.intro;
  const photoPath = path.resolve(root, assetInfo.file);

  const hasLogo = await fileExists(logoPath);
  const hasPhoto = await fileExists(photoPath);
  const hasBoldFont = await fileExists(FONT_BOLD);
  const hasRegFont = await fileExists(FONT_REGULAR);
  const hasMonoFont = await fileExists(FONT_MONO);

  const boldFontArgs = hasBoldFont ? ['-font', FONT_BOLD] : [];
  const regFontArgs = hasRegFont ? ['-font', FONT_REGULAR] : [];
  const monoFontArgs = hasMonoFont ? ['-font', FONT_MONO] : boldFontArgs;

  // Step 1: Prepare cropped photo panel (448x396) with bottom dark gradient caption
  const photoCardPath = path.join(tmpDir, `photo_${chapter.index}.png`);
  if (hasPhoto) {
    await execFileAsync('convert', [
      photoPath,
      '-gravity',
      'center',
      '-resize',
      '448x396^',
      '-extent',
      '448x396',
      '-fill',
      'rgba(2,6,23,0.72)',
      '-draw',
      'rectangle 0,322 448,396',
      ...boldFontArgs,
      '-pointsize',
      '16',
      '-fill',
      '#5eead4',
      '-gravity',
      'SouthWest',
      '-annotate',
      '+20+40',
      chapter.kicker,
      '-fill',
      '#ffffff',
      '-pointsize',
      '15',
      '-annotate',
      '+20+16',
      assetInfo.caption,
      photoCardPath,
    ]);
  } else {
    await execFileAsync('convert', [
      '-size',
      '448x396',
      'xc:#0f172a',
      ...boldFontArgs,
      '-pointsize',
      '20',
      '-fill',
      '#5eead4',
      '-gravity',
      'center',
      '-annotate',
      '+0+0',
      assetInfo.caption,
      photoCardPath,
    ]);
  }

  // Step 2: Render wrapped title and narration blocks cleanly via caption:
  const titleImgPath = path.join(tmpDir, `title_${chapter.index}.png`);
  await execFileAsync('convert', [
    '-background',
    'none',
    '-fill',
    '#020617',
    ...boldFontArgs,
    '-pointsize',
    '30',
    '-size',
    '610x105',
    `caption:${chapter.title}`,
    titleImgPath,
  ]);

  const bodyImgPath = path.join(tmpDir, `body_${chapter.index}.png`);
  await execFileAsync('convert', [
    '-background',
    'none',
    '-fill',
    '#334155',
    ...regFontArgs,
    '-pointsize',
    '19',
    '-interline-spacing',
    '6',
    '-size',
    '610x215',
    `caption:${chapter.narration}`,
    bodyImgPath,
  ]);

  // Step 3: Compose full 1280x720 card frame
  const args: string[] = [
    '-size',
    '1280x720',
    'xc:#ecf3f2',
    // Header bar
    '-fill',
    '#ffffff',
    '-draw',
    'rectangle 0,0 1280,68',
    '-fill',
    'rgba(15,23,42,0.10)',
    '-draw',
    'rectangle 0,68 1280,69',
    // Main frosted card container
    '-fill',
    '#ffffff',
    '-stroke',
    'rgba(15,23,42,0.10)',
    '-strokewidth',
    '1.5',
    '-draw',
    'roundrectangle 48,94 1232,562 22,22',
    '-stroke',
    'none',
    // Lower-third caption container
    '-fill',
    '#0f172a',
    '-draw',
    'roundrectangle 110,584 1170,664 16,16',
    // Bottom timeline track
    '-fill',
    'rgba(15,23,42,0.14)',
    '-draw',
    'rectangle 0,712 1280,720',
    // Header chapter label
    ...boldFontArgs,
    '-pointsize',
    '17',
    '-fill',
    '#0f766e',
    '-gravity',
    'NorthEast',
    '-annotate',
    '+48+23',
    `${chapter.kicker}  ·  Chapter ${chapter.index} of ${DEMO_CHAPTERS.length}`,
    // Card kicker
    '-gravity',
    'NorthWest',
    '-pointsize',
    '16',
    '-fill',
    '#0f766e',
    '-annotate',
    '+88+124',
    chapter.kicker,
  ];

  // 3 highlight chips along bottom of left column
  chapter.highlights.slice(0, 3).forEach((hl, idx) => {
    const x1 = 88 + idx * 204;
    const x2 = x1 + 190;
    const y1 = 486;
    const y2 = 532;
    const isPrimary = idx === 0;
    args.push(
      '-fill',
      isPrimary ? '#0f172a' : '#f1f5f9',
      '-draw',
      `roundrectangle ${x1},${y1} ${x2},${y2} 10,10`,
      ...monoFontArgs,
      '-pointsize',
      '12',
      '-fill',
      isPrimary ? '#5eead4' : '#0f172a',
      '-gravity',
      'NorthWest',
      '-annotate',
      `+${x1 + 12}+${y1 + 16}`,
      hl
    );
  });

  // Composite Dobato logo, title, narration body, and right photo
  if (hasLogo) {
    args.push(logoPath, '-gravity', 'NorthWest', '-geometry', 'x36+48+16', '-composite');
  } else {
    args.push(
      ...boldFontArgs,
      '-pointsize',
      '22',
      '-fill',
      '#0f172a',
      '-gravity',
      'NorthWest',
      '-annotate',
      '+48+20',
      'Dobato'
    );
  }

  args.push(
    titleImgPath,
    '-gravity',
    'NorthWest',
    '-geometry',
    '+88+156',
    '-composite',
    bodyImgPath,
    '-gravity',
    'NorthWest',
    '-geometry',
    '+88+266',
    '-composite',
    photoCardPath,
    '-gravity',
    'NorthWest',
    '-geometry',
    '+748+130',
    '-composite',
    outPngPath
  );

  await execFileAsync('convert', args);
}

function sanitizeForFlite(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, ', ')
    .replace(/[^\x20-\x7E\n]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function getOrBuildDemoMp4(
  synthesizeWav?: SynthesizeFn,
  preferCachedFallback = false
): Promise<string> {
  const hashPayload = JSON.stringify({
    chapters: DEMO_CHAPTERS,
    hasTts: Boolean(synthesizeWav),
    version: 'v4',
  });
  const hash = crypto.createHash('sha256').update(hashPayload).digest('hex').slice(0, 16);

  await fs.mkdir(CACHE_DIR, { recursive: true });
  const geminiMp4Path = path.join(CACHE_DIR, `dobato-demo-${hash}-gemini.mp4`);
  const fallbackMp4Path = path.join(CACHE_DIR, `dobato-demo-${hash}-flite.mp4`);

  if (await fileExists(geminiMp4Path)) {
    return geminiMp4Path;
  }

  if ((!synthesizeWav || preferCachedFallback) && (await fileExists(fallbackMp4Path))) {
    return fallbackMp4Path;
  }

  const existingJob = inFlightMp4Builds.get(hash);
  if (existingJob) {
    return existingJob;
  }

  const buildJob = (async (): Promise<string> => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dobato-mp4-work-'));
    try {
      const GAP_SEC = 0.65;
      const prepared: Array<{
        chapter: DemoChapter;
        pngPath: string;
        wavPath: string;
        speechDurSec: number;
        segmentDurSec: number;
        usedGemini: boolean;
      }> = new Array(DEMO_CHAPTERS.length);

      // Run chapters sequentially in small batches when Gemini TTS is enabled;
      // if fallback cache already exists and Gemini is unavailable, it still runs cleanly.
      const BATCH_SIZE = 2;
      let geminiQuotaExhausted = false;

      for (let start = 0; start < DEMO_CHAPTERS.length; start += BATCH_SIZE) {
        const batch = DEMO_CHAPTERS.slice(start, start + BATCH_SIZE);
        await Promise.all(
          batch.map(async (chapter, offset) => {
            const i = start + offset;
            const pngPath = path.join(tmpDir, `card_${i}.png`);
            const wavPath = path.join(tmpDir, `audio_${i}.wav`);

            const [, usedGemini] = await Promise.all([
              renderChapterCardPng(chapter, pngPath, tmpDir),
              (async () => {
                if (!synthesizeWav || geminiQuotaExhausted) return false;
                try {
                  const { base64Wav } = await synthesizeWav(chapter.id, chapter.narration);
                  await fs.writeFile(wavPath, Buffer.from(base64Wav, 'base64'));
                  return true;
                } catch (err: any) {
                  const msg = String(err?.message || '');
                  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('Quota')) {
                    geminiQuotaExhausted = true;
                  }
                  return false;
                }
              })(),
            ]);

            if (!usedGemini) {
              // Synthesize real spoken voiceover locally via ffmpeg libflite (slt voice)
              const txtPath = path.join(tmpDir, `speech_${i}.txt`);
              await fs.writeFile(txtPath, sanitizeForFlite(chapter.narration), 'utf8');
              const escapedTxtPath = txtPath.replace(/\\/g, '/').replace(/:/g, '\\:');
              try {
                await execFileAsync('ffmpeg', [
                  '-y',
                  '-f',
                  'lavfi',
                  '-i',
                  `flite=textfile='${escapedTxtPath}':voice=slt`,
                  wavPath,
                ]);
              } catch {
                await execFileAsync('ffmpeg', [
                  '-y',
                  '-f',
                  'lavfi',
                  '-i',
                  'anullsrc=r=24000:cl=mono',
                  '-t',
                  String(chapter.durationHintSec),
                  '-acodec',
                  'pcm_s16le',
                  wavPath,
                ]);
              }
            }

            const speechDurSec = await probeAudioDuration(wavPath, chapter.durationHintSec);
            const segmentDurSec = Math.round((speechDurSec + GAP_SEC) * 1000) / 1000;

            prepared[i] = {
              chapter,
              pngPath,
              wavPath,
              speechDurSec,
              segmentDurSec,
              usedGemini,
            };
          })
        );
      }

      const allGemini = prepared.every((p) => p.usedGemini);
      const targetMp4Path = allGemini ? geminiMp4Path : fallbackMp4Path;
      if (!allGemini && (await fileExists(fallbackMp4Path))) {
        return fallbackMp4Path;
      }

      let cursorSec = 0;
      const segments = prepared.map((item) => {
        const seg = { ...item, startSec: cursorSec };
        cursorSec += item.segmentDurSec;
        return seg;
      });

      const totalDurationSec = cursorSec;

      // Build ASS subtitle file aligned strictly to each chapter's spoken window
      const assLines: string[] = [
        '[Script Info]',
        'ScriptType: v4.00+',
        'PlayResX: 1280',
        'PlayResY: 720',
        'WrapStyle: 0',
        '',
        '[V4+ Styles]',
        'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
        'Style: Default,Noto Sans,21,&H00FFFFFF,&H000000FF,&H000F172A,&H000F172A,0,0,0,0,100,100,0,0,1,0,0,2,140,140,70,1',
        '',
        '[Events]',
        'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
      ];

      for (const seg of segments) {
        const captions = seg.chapter.captions;
        for (let cIdx = 0; cIdx < captions.length; cIdx += 1) {
          const cap = captions[cIdx];
          const nextCap = captions[cIdx + 1];
          const capStart = seg.startSec + seg.speechDurSec * cap.atRatio;
          const capEnd = nextCap
            ? seg.startSec + seg.speechDurSec * nextCap.atRatio
            : seg.startSec + seg.speechDurSec;
          assLines.push(
            `Dialogue: 0,${formatAssTime(capStart)},${formatAssTime(capEnd)},Default,,0,0,0,,${escapeAssText(cap.text)}`
          );
        }
      }

      const assPath = path.join(tmpDir, 'captions.ass');
      await fs.writeFile(assPath, assLines.join('\n'), 'utf8');

      // Assemble single MP4 via ffmpeg:
      // - Inputs 0..N-1: looped chapter PNGs at 10fps of exact segmentDurSec
      // - Inputs N..2N-1: chapter WAVs padded sequentially with GAP_SEC silence (zero overlap)
      const VIDEO_FPS = 10;
      const ffmpegArgs: string[] = ['-y'];

      for (const seg of segments) {
        ffmpegArgs.push('-framerate', String(VIDEO_FPS), '-loop', '1', '-t', String(seg.segmentDurSec), '-i', seg.pngPath);
      }
      for (const seg of segments) {
        ffmpegArgs.push('-i', seg.wavPath);
      }

      const n = segments.length;
      const vConcatInputs = segments.map((_, idx) => `[${idx}:v]format=yuv420p[v${idx}]`).join(';');
      const vConcatLabels = segments.map((_, idx) => `[v${idx}]`).join('');

      const aPadFilters = segments
        .map(
          (seg, idx) =>
            `[${n + idx}:a]aresample=44100,aformat=channel_layouts=stereo,apad=pad_dur=${GAP_SEC},atrim=0:${seg.segmentDurSec},asetpts=PTS-STARTPTS[a${idx}]`
        )
        .join(';');
      const aConcatLabels = segments.map((_, idx) => `[a${idx}]`).join('');

      const escapedAssPath = assPath.replace(/\\/g, '/').replace(/:/g, '\\:');

      const filterComplex = [
        vConcatInputs,
        `${vConcatLabels}concat=n=${n}:v=1:a=0[vbase]`,
        `[vbase]ass='${escapedAssPath}'[vsub]`,
        `color=c=#0f766e:s=1280x8:r=${VIDEO_FPS}:d=${totalDurationSec.toFixed(3)}[bar]`,
        `[vsub][bar]overlay=x='-W+(W*t/${totalDurationSec.toFixed(3)})':y=712:shortest=1[vout]`,
        aPadFilters,
        `${aConcatLabels}concat=n=${n}:v=0:a=1[aout]`,
      ].join(';');

      const tmpMp4Path = path.join(tmpDir, 'out.mp4');
      ffmpegArgs.push(
        '-filter_complex',
        filterComplex,
        '-map',
        '[vout]',
        '-map',
        '[aout]',
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-tune',
        'stillimage',
        '-crf',
        '22',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-movflags',
        '+faststart',
        tmpMp4Path
      );

      await execFileAsync('ffmpeg', ffmpegArgs, { maxBuffer: 10 * 1024 * 1024 });
      await fs.copyFile(tmpMp4Path, targetMp4Path);
      return targetMp4Path;
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  })();

  inFlightMp4Builds.set(hash, buildJob);
  try {
    return await buildJob;
  } finally {
    inFlightMp4Builds.delete(hash);
  }
}
