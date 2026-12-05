import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  callGemini,
  getResolvedWorkingModel,
  resetGeminiServiceCache,
} from '../services/geminiService.js';

function jsonResponse(status: number, body: unknown): globalThis.Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('GeminiService Resilience, Fallback & Backoff', () => {
  const originalKey = process.env.GEMINI_API_KEY;
  const originalModel = process.env.GEMINI_MODEL;

  beforeEach(() => {
    resetGeminiServiceCache();
    process.env.GEMINI_API_KEY = 'test-gemini-key-12345';
    process.env.GEMINI_MODEL = 'gemini-2.5-flash';
  });

  afterEach(() => {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;

    if (originalModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = originalModel;
  });

  it('falls back to candidate models on HTTP 503 high demand and caches working model', async () => {
    const calledUrls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calledUrls.push(url);
      if (url.endsWith('/models')) {
        return jsonResponse(200, {
          models: [
            { name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/gemini-flash-latest', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/gemini-2.5-flash-lite', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/gemini-3-flash-preview', supportedGenerationMethods: ['generateContent'] },
          ],
        });
      }
      if (url.includes('gemini-2.5-flash:') || url.includes('gemini-flash-latest:')) {
        return jsonResponse(503, { error: { code: 503, message: 'High demand' } });
      }
      if (url.includes('gemini-2.5-flash-lite:')) {
        return jsonResponse(200, {
          candidates: [{ content: { parts: [{ text: '{"summary":"Success"}' }] } }],
        });
      }
      return jsonResponse(500, { error: { message: 'Unexpected' } });
    });

    const sleepMock = vi.fn().mockResolvedValue(undefined);
    const res = await callGemini('Test prompt', {
      fetchImpl: fetchMock as unknown as typeof fetch,
      sleepImpl: sleepMock,
      baseDelayMs: 10,
      maxRetriesPerModel: 1,
    });

    expect(res.modelUsed).toBe('gemini-2.5-flash-lite');
    expect(res.text).toContain('Success');
    expect(getResolvedWorkingModel()).toBe('gemini-2.5-flash-lite');
    // Round 0 fails over immediately to healthy candidate without waiting on overloaded model retries
    expect(sleepMock).not.toHaveBeenCalled();

    // Next call uses cached gemini-2.5-flash-lite directly
    const second = await callGemini('Second prompt', {
      fetchImpl: fetchMock as unknown as typeof fetch,
      sleepImpl: sleepMock,
      baseDelayMs: 10,
    });
    expect(second.modelUsed).toBe('gemini-2.5-flash-lite');
    expect(calledUrls.some((u) => u.includes('key='))).toBe(false);
  });

  it('falls back on HTTP 429 and HTTP 404, and filters out unsupported models from /models', async () => {
    const attemptedModels: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/models')) {
        return jsonResponse(200, {
          models: [
            // gemini-2.5-flash omitted (not supported for this key)
            { name: 'models/gemini-flash-latest', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/gemini-3-flash-preview', supportedGenerationMethods: ['generateContent'] },
          ],
        });
      }
      const match = url.match(/models\/([^:]+):generateContent/);
      if (match) attemptedModels.push(match[1]);

      if (url.includes('gemini-flash-latest')) {
        return jsonResponse(429, { error: { code: 429, message: 'Rate limited' } });
      }
      if (url.includes('gemini-3-flash-preview')) {
        return jsonResponse(200, {
          candidates: [{ content: { parts: [{ text: 'OK' }] } }],
        });
      }
      return jsonResponse(404, {});
    });

    const sleepMock = vi.fn().mockResolvedValue(undefined);
    const res = await callGemini('Test', {
      fetchImpl: fetchMock as unknown as typeof fetch,
      sleepImpl: sleepMock,
      baseDelayMs: 5,
      maxRetriesPerModel: 1,
    });

    expect(res.modelUsed).toBe('gemini-3-flash-preview');
    expect(attemptedModels).not.toContain('gemini-2.5-flash');
    expect(attemptedModels).not.toContain('gemini-2.5-flash-lite');
  });

  it('fails immediately without retrying on 401/403 invalid key or 400 malformed request', async () => {
    const fetch401 = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/models')) return jsonResponse(401, { error: 'Unauthorized' });
      return jsonResponse(401, { error: 'Unauthorized' });
    });
    const sleepMock = vi.fn().mockResolvedValue(undefined);

    await expect(
      callGemini('Test', {
        fetchImpl: fetch401 as unknown as typeof fetch,
        sleepImpl: sleepMock,
        maxRetriesPerModel: 2,
      })
    ).rejects.toThrow(/invalid or lacks permission/i);
    expect(sleepMock).not.toHaveBeenCalled();

    const fetch400 = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/models')) {
        return jsonResponse(200, {
          models: [{ name: 'models/gemini-flash-latest', supportedGenerationMethods: ['generateContent'] }],
        });
      }
      return jsonResponse(400, { error: { message: 'Malformed contents' } });
    });

    await expect(
      callGemini('Bad', {
        fetchImpl: fetch400 as unknown as typeof fetch,
        sleepImpl: sleepMock,
        maxRetriesPerModel: 2,
      })
    ).rejects.toThrow(/invalid input format/i);
    expect(sleepMock).not.toHaveBeenCalled();
  });

  it('retries with exponential backoff across rounds and throws user-friendly 503 error when all models fail', async () => {
    const fetch503 = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/models')) {
        return jsonResponse(200, {
          models: [
            { name: 'models/gemini-flash-latest', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/gemini-2.5-flash-lite', supportedGenerationMethods: ['generateContent'] },
          ],
        });
      }
      return jsonResponse(503, { error: { code: 503, message: 'High demand' } });
    });

    const sleepMock = vi.fn().mockResolvedValue(undefined);
    await expect(
      callGemini('Test', {
        fetchImpl: fetch503 as unknown as typeof fetch,
        sleepImpl: sleepMock,
        baseDelayMs: 100,
        maxRetriesPerModel: 2,
      })
    ).rejects.toThrow(/high demand or temporary unavailability/i);

    expect(sleepMock).toHaveBeenNthCalledWith(1, 100);
    expect(sleepMock).toHaveBeenNthCalledWith(2, 200);
  });

  it('skips non-text models (tts/image) and falls back past 404/503 to working discovered flash models', async () => {
    const attemptedModels: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/models')) {
        return jsonResponse(200, {
          models: [
            { name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/gemini-flash-latest', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/gemini-2.5-flash-preview-tts', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/gemini-2.5-flash-image', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/gemini-3.5-flash-lite', supportedGenerationMethods: ['generateContent'] },
          ],
        });
      }
      const match = url.match(/models\/([^:]+):generateContent/);
      if (match) attemptedModels.push(match[1]);

      if (url.includes('gemini-2.5-flash:')) {
        return jsonResponse(404, { error: { code: 404, message: 'Deprecated' } });
      }
      if (url.includes('gemini-flash-latest:')) {
        return jsonResponse(503, { error: { code: 503, message: 'High demand' } });
      }
      if (url.includes('gemini-3.5-flash-lite:')) {
        return jsonResponse(200, {
          candidates: [{ content: { parts: [{ text: 'Live OK' }] } }],
        });
      }
      return jsonResponse(500, {});
    });

    const res = await callGemini('Test', {
      fetchImpl: fetchMock as unknown as typeof fetch,
      sleepImpl: vi.fn().mockResolvedValue(undefined),
      baseDelayMs: 5,
      maxRetriesPerModel: 1,
    });

    expect(res.modelUsed).toBe('gemini-3.5-flash-lite');
    expect(res.text).toBe('Live OK');
    expect(attemptedModels).not.toContain('gemini-2.5-flash-preview-tts');
    expect(attemptedModels).not.toContain('gemini-2.5-flash-image');
  });
});
