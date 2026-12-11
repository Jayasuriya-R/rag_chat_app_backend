import { GoogleGenAI } from '@google/genai';
import { env } from './env.config';

export const geminiClient = new GoogleGenAI({
  apiKey: env.gemini.apiKey,
  httpOptions: { timeout: env.gemini.requestTimeoutMs },
});
