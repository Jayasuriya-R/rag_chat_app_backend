import { geminiClient } from '../config/gemini.config';
import { env } from '../config/env.config';
import { AppError } from '../utils/app-error';

export async function embedText(text: string): Promise<number[]> {
  
  if (!env.gemini.apiKey) {
    throw new AppError('GEMINI_API_KEY is not configured on the server', 500);
  }

  const response = await geminiClient.models.embedContent({
  model: env.gemini.embedModel,
  contents: text,
  config: {
    outputDimensionality: 768,
  },
});


  const vector = response.embeddings?.[0]?.values;
  if (!vector || vector.length === 0) {
    throw new AppError('Embedding generation returned empty vector', 502);
  }
  return vector;
}
