import { GoogleGenAI } from '@google/genai';
import { Router } from 'express';
import { z } from 'zod';
import { AuthRequest, requireAuth } from '../middleware/auth.ts';
import { store } from '../db/index.ts';

export const aiRouter = Router();

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractInteractionText(interaction: any): string {
  const outputs = interaction?.outputs;
  if (!Array.isArray(outputs)) return '';
  for (const out of outputs) {
    if (out?.type === 'text' && typeof out.text === 'string') {
      return out.text;
    }
  }
  const last = outputs[outputs.length - 1];
  return typeof last?.text === 'string' ? last.text : '';
}

// Simplify casual farmer/seller text into structured produce listing fields
aiRouter.post('/ai/simplify-produce', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      prompt: z.string().min(4).max(800).optional(),
      rawText: z.string().min(4).max(800).optional(),
    });
    const parsed = schema.safeParse(req.body);
    const inputPrompt = (parsed.success ? parsed.data.prompt || parsed.data.rawText : '')?.trim();
    if (!parsed.success || !inputPrompt) {
      return res.status(400).json({ error: 'Enter a short description of your produce.' });
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      system_instruction:
        'You are a Nepal agricultural logistics parser. Extract structured JSON from the user prompt. Return ONLY valid JSON with keys: title (string), category (one of fruits_vegetables, agricultural_produce, retail_inventory, other), pickupCity (one of Pokhara, Kathmandu, Chitwan, Butwal, Biratnagar, Nepalgunj, Hetauda, Janakpur, Mugling), deliveryCity (same list), weightKg (integer), packageCount (integer), budgetNpr (integer), unitPricePerKgNpr (integer), ripenessPeriod (one of just_harvested, optimal_2_4_days, immediate_1_2_days, shelf_stable), coldStorageAvailable (boolean), antiRipenerStatus (one of chemical_free, organic_certified, low_residue, standard_disclosed), specialHandling (short string). No markdown fences.',
      input: inputPrompt,
      generation_config: {
        temperature: 0.2,
        max_output_tokens: 450,
      },
    });

    const rawText = extractInteractionText(interaction)
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const structured = JSON.parse(rawText);
    res.json({ ...structured, structured });
  } catch (error: any) {
    console.error('AI simplify-produce error:', error);
    const status = String(error?.message || '').includes('GEMINI_API_KEY') ? 503 : 500;
    res.status(status).json({ error: error?.message || 'Unable to parse produce description with AI.' });
  }
});

// Summarize a trip, booking, or produce listing concisely
aiRouter.post('/ai/summarize-trip', async (req, res) => {
  try {
    const schema = z.object({
      cargoId: z.coerce.number().int().positive().optional(),
      bookingId: z.coerce.number().int().positive().optional(),
      contextText: z.string().max(1500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid summary request.' });
    }

    let sourceText = parsed.data.contextText || '';
    if (parsed.data.cargoId) {
      const cargo = store.tables.cargoRequests.find((c) => c.id === parsed.data.cargoId);
      if (!cargo) return res.status(404).json({ error: 'Produce listing not found.' });
      sourceText = `Produce: ${cargo.title}. Route: ${cargo.pickupCity} to ${cargo.deliveryCity}. Weight: ${cargo.weightKg}kg. Ripeness: ${cargo.ripenessPeriod}. Cold Storage: ${cargo.coldStorageAvailable}. Anti-Ripener: ${cargo.antiRipenerStatus}. Notes: ${cargo.specialHandling}.`;
    } else if (parsed.data.bookingId) {
      const booking = store.tables.bookings.find((b) => b.id === parsed.data.bookingId);
      if (!booking) return res.status(404).json({ error: 'Booking not found.' });
      const cargo = store.tables.cargoRequests.find((c) => c.id === booking.cargoRequestId);
      const shipment = store.tables.shipments.find((s) => s.bookingId === booking.id);
      sourceText = `Booking ${booking.bookingCode} (${booking.status}). Produce: ${cargo?.title}. Route: ${cargo?.pickupCity} -> ${cargo?.deliveryCity}. Hygiene Verified: ${booking.hygieneVerified}. Last Ping City: ${shipment?.lastReportedCity}. ETA Minutes: ${shipment?.etaMinutes}. Ripeness: ${cargo?.ripenessPeriod}. Cold Storage: ${cargo?.coldStorageAvailable}.`;
    }

    if (!sourceText) {
      return res.status(400).json({ error: 'Provide cargoId, bookingId, or contextText.' });
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      system_instruction:
        'Summarize Nepal produce & delivery info in 2 crisp, ultra-concise plain-text sentences (max 38 words total). Highlight ripeness window, hygiene/cold-chain status, and ETA.',
      input: sourceText,
      generation_config: {
        temperature: 0.3,
        max_output_tokens: 140,
      },
    });

    const summary = extractInteractionText(interaction).trim();
    res.json({ summary });
  } catch (error: any) {
    console.error('AI summarize-trip error:', error);
    const status = String(error?.message || '').includes('GEMINI_API_KEY') ? 503 : 500;
    res.status(status).json({ error: error?.message || 'Unable to generate AI summary.' });
  }
});
