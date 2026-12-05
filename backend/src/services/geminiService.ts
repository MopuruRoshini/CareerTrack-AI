import { getGeminiConfig } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

export const SYSTEM_GUARDRAILS = `You are CareerTrack AI, an ethical career assistant.
STRICT RULES:
1. Base all analysis ONLY on the provided resume text, job description, and user details.
2. NEVER invent, fabricate, or exaggerate user qualifications, work history, degrees, certifications, metrics, or job application outcomes.
3. If information is missing from the resume or job description, explicitly mark it as "Not provided" or "Missing from input".
4. Return concise, practical, structured JSON when requested.`;

export const CANDIDATE_FALLBACK_MODELS = [
  'gemini-flash-latest',
  'gemini-2.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-flash-lite-latest',
  'gemini-3.1-flash-lite-preview',
] as const;

const EXCLUDED_MODEL_PATTERN = /(tts|image|audio|transcribe|computer-use|robotics|omni|pro)/i;

const TRANSIENT_STATUS_CODES = new Set([429, 500, 502, 503, 504]);
const NON_RETRYABLE_STATUS_CODES = new Set([400, 401, 403]);
const MODEL_LIST_TTL_MS = 10 * 60 * 1000;

export interface GeminiDependencies {
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
  baseDelayMs?: number;
  maxRetriesPerModel?: number;
  requestTimeoutMs?: number;
}

const DEFAULT_REQUEST_TIMEOUT_MS = 8000;

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

interface DiscoveredModelsCache {
  apiKeyHash: string;
  models: Set<string>;
  fetchedAt: number;
}

let resolvedWorkingModel: string | null = null;
let discoveredModelsCache: DiscoveredModelsCache | null = null;

export function resetGeminiServiceCache(): void {
  resolvedWorkingModel = null;
  discoveredModelsCache = null;
}

export function getResolvedWorkingModel(): string | null {
  return resolvedWorkingModel;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function shortKeyFingerprint(apiKey: string): string {
  return `${apiKey.slice(0, 4)}:${apiKey.length}`;
}

async function discoverAvailableModels(
  apiKey: string,
  fetchImpl: typeof fetch,
  timeoutMs: number
): Promise<Set<string> | null> {
  const fingerprint = shortKeyFingerprint(apiKey);
  if (
    discoveredModelsCache &&
    discoveredModelsCache.apiKeyHash === fingerprint &&
    Date.now() - discoveredModelsCache.fetchedAt < MODEL_LIST_TTL_MS
  ) {
    return discoveredModelsCache.models;
  }

  try {
    const res = await fetchWithTimeout(
      fetchImpl,
      'https://generativelanguage.googleapis.com/v1beta/models',
      {
        method: 'GET',
        headers: { 'x-goog-api-key': apiKey },
      },
      timeoutMs
    );

    if (res.status === 401 || res.status === 403) {
      throw new AppError(
        'Gemini API key is invalid or lacks permission. Please verify GEMINI_API_KEY in backend/.env.',
        502
      );
    }

    if (!res.ok) {
      return null;
    }

    const data = (await res.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };

    const available = new Set<string>();
    for (const m of data.models || []) {
      if (
        m.name &&
        Array.isArray(m.supportedGenerationMethods) &&
        m.supportedGenerationMethods.includes('generateContent')
      ) {
        available.add(m.name.replace(/^models\//, ''));
      }
    }

    if (available.size > 0) {
      discoveredModelsCache = {
        apiKeyHash: fingerprint,
        models: available,
        fetchedAt: Date.now(),
      };
      return available;
    }
    return null;
  } catch (err) {
    if (err instanceof AppError) throw err;
    return null;
  }
}

async function postGenerateContent(
  model: string,
  apiKey: string,
  prompt: string,
  fetchImpl: typeof fetch,
  timeoutMs: number,
  includeSystemInstruction = true
): Promise<globalThis.Response> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const body = includeSystemInstruction
    ? {
        systemInstruction: { parts: [{ text: SYSTEM_GUARDRAILS }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 2048 },
      }
    : {
        contents: [
          {
            role: 'user',
            parts: [{ text: `${SYSTEM_GUARDRAILS}\n\n${prompt}` }],
          },
        ],
        generationConfig: { temperature: 0.3, maxOutputTokens: 2048 },
      };

  return fetchWithTimeout(
    fetchImpl,
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
    },
    timeoutMs
  );
}

export async function callGemini(
  prompt: string,
  deps: GeminiDependencies = {}
): Promise<{ text: string; modelUsed: string }> {
  const { apiKey, model } = getGeminiConfig();
  if (!apiKey) {
    throw new AppError(
      'AI Career Assistant is not configured. Add GEMINI_API_KEY in backend/.env to enable AI features. All core tracking features remain fully operational.',
      503
    );
  }

  const fetchImpl = deps.fetchImpl ?? fetch;
  const sleepImpl = deps.sleepImpl ?? defaultSleep;
  const baseDelayMs = deps.baseDelayMs ?? 350;
  const maxRetriesPerModel = deps.maxRetriesPerModel ?? 1;
  const requestTimeoutMs = deps.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;

  const availableModels = await discoverAvailableModels(apiKey, fetchImpl, requestTimeoutMs);

  const discoveredFlashExtras = availableModels
    ? Array.from(availableModels).filter(
        (m) => m.startsWith('gemini-') && /flash/i.test(m) && !EXCLUDED_MODEL_PATTERN.test(m)
      )
    : [];

  const orderedCandidates = Array.from(
    new Set(
      [
        resolvedWorkingModel || '',
        model,
        ...CANDIDATE_FALLBACK_MODELS,
        ...discoveredFlashExtras,
      ].filter(Boolean)
    )
  );

  // Filter candidates by discovered generateContent support when /models succeeded,
  // but keep fallback candidates if filtering would leave nothing.
  const filteredCandidates = availableModels
    ? orderedCandidates.filter((c) => availableModels.has(c))
    : orderedCandidates;
  const candidates = filteredCandidates.length > 0 ? filteredCandidates : orderedCandidates;

  let lastStatus = 503;
  let retryableCandidates = [...candidates];

  for (let round = 0; round <= maxRetriesPerModel && retryableCandidates.length > 0; round++) {
    if (round > 0) {
      const delay = baseDelayMs * Math.pow(2, round - 1);
      await sleepImpl(delay);
    }

    const nextRoundCandidates: string[] = [];

    for (const candidate of retryableCandidates) {
      try {
        let response = await postGenerateContent(
          candidate,
          apiKey,
          prompt,
          fetchImpl,
          requestTimeoutMs,
          true
        );

        // Some models reject systemInstruction with 400; retry once without systemInstruction
        if (response.status === 400) {
          const errPreview = (await response.text().catch(() => '')).toLowerCase();
          if (errPreview.includes('developer instruction') || errPreview.includes('systeminstruction')) {
            response = await postGenerateContent(
              candidate,
              apiKey,
              prompt,
              fetchImpl,
              requestTimeoutMs,
              false
            );
          } else {
            throw new AppError(
              'The AI request could not be processed due to invalid input format.',
              400
            );
          }
        }

        if (response.ok) {
          resolvedWorkingModel = candidate;
          const payload = (await response.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const text = payload.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (!text) {
            throw new AppError('Gemini AI returned an empty response. Please try again.', 502);
          }
          return { text, modelUsed: candidate };
        }

        lastStatus = response.status;

        if (response.status === 401 || response.status === 403) {
          throw new AppError(
            'Gemini API key is invalid or lacks permission. Please verify GEMINI_API_KEY in backend/.env.',
            502
          );
        }

        if (NON_RETRYABLE_STATUS_CODES.has(response.status)) {
          throw new AppError('The AI request could not be processed.', 400);
        }

        // Model deprecated / unavailable (404) -> drop candidate and move to next immediately
        if (response.status === 404) {
          if (resolvedWorkingModel === candidate) {
            resolvedWorkingModel = null;
          }
          continue;
        }

        // Transient error (503, 429, 500, 502, 504) -> move to next candidate now, retry later with backoff
        if (TRANSIENT_STATUS_CODES.has(response.status)) {
          if (resolvedWorkingModel === candidate) {
            resolvedWorkingModel = null;
          }
          nextRoundCandidates.push(candidate);
        }
      } catch (err) {
        if (err instanceof AppError) {
          throw err;
        }
        // Network error / request timeout -> move to next candidate now, retry later with backoff
        lastStatus = 503;
        if (resolvedWorkingModel === candidate) {
          resolvedWorkingModel = null;
        }
        nextRoundCandidates.push(candidate);
      }
    }

    retryableCandidates = nextRoundCandidates;
  }

  if (lastStatus === 429) {
    throw new AppError(
      'Gemini AI rate limit reached across available models. Please wait a moment and try again.',
      503
    );
  }

  throw new AppError(
    'Gemini AI models are currently experiencing high demand or temporary unavailability. Please try again shortly.',
    503
  );
}
