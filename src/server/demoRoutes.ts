import crypto from 'crypto';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { Router } from 'express';
import { GoogleGenAI } from '@google/genai';
import { DEMO_CHAPTERS } from '../shared/demoScript.ts';
import { getOrBuildDemoMp4 } from './mp4Builder.ts';

export const demoRouter = Router();

const apiKey = (process.env.GEMINI_API_KEY || '').trim();
const hasValidGeminiKey = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');

// Dedicated v1beta client required for Gemini 3.8 TTS speechConfig/speechMetadata
const ttsAi = hasValidGeminiKey
  ? new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

interface CachedAudio {
  base64Wav: string;
  mimeType: string;
}

const TTS_DISK_CACHE_DIR = path.join(os.tmpdir(), 'dobato-tts-cache');
const ttsCache = new Map<string, CachedAudio>();
const inFlightRequests = new Map<string, Promise<CachedAudio>>();
const modelCooldownUntil = new Map<string, number>();

async function requestGeminiTts(model: string, text: string): Promise<string> {
  const response = await ttsAi!.models.generateContent({
    model,
    contents: [
      {
        role: 'user',
        parts: [
          {
            text,
            speechMetadata: {
              style: 'Clear, warm, well-paced product walkthrough narrator',
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    },
  });

  const part = response.candidates?.[0]?.content?.parts?.[0];
  const base64Audio = part?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('Gemini TTS did not return audio data.');
  }
  return base64Audio;
}

async function synthesizeChapterWav(chapterId: string, text: string): Promise<CachedAudio> {
  const hash = crypto.createHash('sha256').update(`${chapterId}:${text}:Kore`).digest('hex').slice(0, 16);
  const cacheKey = `${chapterId}:${hash}`;
  const existing = ttsCache.get(cacheKey);
  if (existing) return existing;

  const pending = inFlightRequests.get(cacheKey);
  if (pending) return pending;

  const diskPath = path.join(TTS_DISK_CACHE_DIR, `${chapterId}-${hash}.wav`);

  const job = (async (): Promise<CachedAudio> => {
    try {
      const diskBytes = await fs.readFile(diskPath);
      if (diskBytes.length > 44) {
        const cached = { base64Wav: diskBytes.toString('base64'), mimeType: 'audio/wav' };
        ttsCache.set(cacheKey, cached);
        return cached;
      }
    } catch {
      // Cache miss on disk
    }

    if (!ttsAi) {
      throw new Error('TTS_UNAVAILABLE');
    }

    const models = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'];
    let lastError: unknown = null;

    for (const model of models) {
      const cooldown = modelCooldownUntil.get(model) || 0;
      if (Date.now() < cooldown) continue;

      try {
        const base64Wav = await requestGeminiTts(model, text);
        const result: CachedAudio = { base64Wav, mimeType: 'audio/wav' };
        ttsCache.set(cacheKey, result);
        await fs.mkdir(TTS_DISK_CACHE_DIR, { recursive: true });
        await fs.writeFile(diskPath, Buffer.from(base64Wav, 'base64')).catch(() => {});
        return result;
      } catch (err: any) {
        lastError = err;
        const msg = String(err?.message || '');
        if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('Quota exceeded')) {
          modelCooldownUntil.set(model, Date.now() + 10 * 60 * 1000);
          continue;
        }
        throw err;
      }
    }

    throw lastError instanceof Error ? lastError : new Error('TTS_QUOTA_EXCEEDED');
  })();

  inFlightRequests.set(cacheKey, job);
  try {
    return await job;
  } finally {
    inFlightRequests.delete(cacheKey);
  }
}

demoRouter.get('/demo/script', (_req, res) => {
  res.json({
    chapters: DEMO_CHAPTERS,
    ttsAvailable: Boolean(ttsAi),
  });
});

demoRouter.post('/demo/tts', async (req, res) => {
  try {
    const chapterId = String(req.body?.chapterId || '').trim();
    const chapter = DEMO_CHAPTERS.find((c) => c.id === chapterId);
    if (!chapter) {
      return res.status(400).json({ error: 'Unknown demo chapter ID.' });
    }

    if (!ttsAi) {
      return res.status(503).json({
        error: 'Server TTS key not configured; using browser voice narration.',
        fallback: 'browser',
      });
    }

    const audio = await synthesizeChapterWav(chapter.id, chapter.narration);
    res.json({
      chapterId: chapter.id,
      mimeType: audio.mimeType,
      base64Audio: audio.base64Wav,
    });
  } catch (error: any) {
    const message = error?.message || 'TTS generation failed.';
    if (message === 'TTS_UNAVAILABLE') {
      return res.status(503).json({ error: 'Server TTS unavailable.', fallback: 'browser' });
    }
    console.error('Demo TTS error:', message);
    res.status(500).json({ error: message, fallback: 'browser' });
  }
});

function areAllGeminiTtsCoolingDown(): boolean {
  const models = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'];
  return models.every((m) => Date.now() < (modelCooldownUntil.get(m) || 0));
}

demoRouter.get('/demo/video.mp4', async (_req, res) => {
  try {
    const mp4Path = await getOrBuildDemoMp4(
      ttsAi ? synthesizeChapterWav : undefined,
      areAllGeminiTtsCoolingDown()
    );
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Disposition', 'attachment; filename="dobato-demo-walkthrough.mp4"');
    res.setHeader('Cache-Control', 'public, max-age=600');
    res.sendFile(mp4Path);
  } catch (error: any) {
    console.error('Demo MP4 build error:', error);
    res.status(500).json({ error: error?.message || 'Failed to build demo MP4 video.' });
  }
});
