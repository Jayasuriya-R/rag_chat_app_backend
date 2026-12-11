import { geminiClient } from '../config/gemini.config';
import { env } from '../config/env.config';
import { logger } from '../config/logger';
import { AppError } from '../utils/app-error';

const EMBED_DIMENSIONS = 768;
const BATCH_SIZE = 50;
const MAX_ATTEMPTS = 3;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function isRetryable(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /429|500|502|503|504|RESOURCE_EXHAUSTED|UNAVAILABLE|DEADLINE|ETIMEDOUT|ECONNRESET|fetch failed/i.test(msg);
}

async function embedBatchWithRetry(texts: string[]): Promise<number[][]> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await geminiClient.models.embedContent({
        model: env.gemini.embedModel,
        contents: texts,
        config: { outputDimensionality: EMBED_DIMENSIONS },
      });

      const vectors = (response.embeddings ?? []).map((e) => e.values ?? []);
      if (vectors.length !== texts.length || vectors.some((v) => v.length === 0)) {
        throw new AppError('Embedding generation returned an unexpected result', 502);
      }
      return vectors;
    } catch (err) {
      lastError = err;
      if (err instanceof AppError || attempt === MAX_ATTEMPTS || !isRetryable(err)) break;

      const delay = 500 * 2 ** (attempt - 1);
      logger.warn('Embedding request failed, retrying', {
        attempt,
        delayMs: delay,
        error: err instanceof Error ? err.message : String(err),
      });
      await sleep(delay);
    }
  }

  if (lastError instanceof AppError) throw lastError;
  logger.error('Embedding request failed', {
    error: lastError instanceof Error ? lastError.message : String(lastError),
  });
  throw new AppError('Embedding service is temporarily unavailable', 502);
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (!env.gemini.apiKey) {
    throw new AppError('GEMINI_API_KEY is not configured on the server', 500);
  }
  if (texts.length === 0) return [];

  const results: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE);
    results.push(...(await embedBatchWithRetry(batch)));
  }
  return results;
}

export async function embedText(text: string): Promise<number[]> {
  const [vector] = await embedTexts([text]);
  return vector;
}
