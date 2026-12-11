import { geminiClient } from '../config/gemini.config';
import { env } from '../config/env.config';
import { ChatMessage, CitationItem } from '../models';
import { DocumentRepository } from '../repositories/document.repository';
import { embedText } from './embedding.service';
import { searchUserVectors } from './vector.service';
import { AppError } from '../utils/app-error';

const MIN_SIMILARITY_SCORE = 0.35;

export class ChatService {
  private docRepo = new DocumentRepository();

  async askQuestion(params: { userId: number; question: string; documentId?: string }) {
    const { userId, question, documentId } = params;
    const cleanQuestion = question?.trim();
    if (!cleanQuestion) {
      throw new AppError('Question cannot be empty', 400);
    }

    if (documentId) {
      const ownedDoc = await this.docRepo.findUserDocument(userId, documentId);
      if (!ownedDoc) {
        throw new AppError('Target document not found', 404);
      }
    }

    await ChatMessage.create({
      userId,
      documentId: documentId || null,
      role: 'user',
      content: cleanQuestion,
    });

    const queryVector = await embedText(cleanQuestion);
    const hits = await searchUserVectors({
      userId,
      queryVector,
      documentId,
      limit: 6,
    });

    const qualified = hits.filter(
      (hit) => (hit.score ?? 0) >= MIN_SIMILARITY_SCORE && typeof hit.payload?.text === 'string'
    );

    if (qualified.length === 0) {
      const fallbackAnswer =
        "I couldn't find reliable evidence in your uploaded documents to answer that question.";
      const assistantMsg = await ChatMessage.create({
        userId,
        documentId: documentId || null,
        role: 'assistant',
        content: fallbackAnswer,
        citations: [],
      });

      return {
        messageId: assistantMsg.id,
        answer: fallbackAnswer,
        citations: [],
      };
    }

    const citations: CitationItem[] = qualified.map((hit, idx) => ({
      sourceNumber: idx + 1,
      documentId: String(hit.payload?.documentId || ''),
      fileName: String(hit.payload?.fileName || 'Unknown'),
      version: Number(hit.payload?.version || 1),
      page: Number(hit.payload?.page || 1),
      chunkIndex: Number(hit.payload?.chunkIndex || 0),
      score: Number((hit.score ?? 0).toFixed(4)),
      excerpt: String(hit.payload?.text || '').slice(0, 260),
    }));

    const contextBlocks = qualified
      .map((hit, idx) => {
        const meta = citations[idx];
        return `[Source ${meta.sourceNumber} | File: ${meta.fileName} | v${meta.version} | Page ${meta.page}]\n${String(hit.payload?.text || '')}`;
      })
      .join('\n\n---\n\n');

    const prompt = `You are a high-precision document QA assistant.
Follow these strict rules:
1. Answer ONLY using facts explicitly present in the Sources below.
2. If the Sources do not contain the answer, respond: "I don't know based on your uploaded documents." Never fabricate or assume facts.
3. Cite your claims inline using [Source 1], [Source 2], etc.
4. When reading table rows (columns separated by "|"), match column headers and row values carefully.

Sources:
${contextBlocks}

User Question:
${cleanQuestion}`;

    const completion = await geminiClient.models.generateContent({
      model: env.gemini.chatModel,
      contents: prompt,
    });

    const answer =
      completion.text?.trim() || "I couldn't generate an answer from the retrieved context.";

    const assistantMsg = await ChatMessage.create({
      userId,
      documentId: documentId || null,
      role: 'assistant',
      content: answer,
      citations,
    });

    return {
      messageId: assistantMsg.id,
      answer,
      citations,
    };
  }

  async getHistory(userId: number, documentId?: string) {
    const where: Record<string, unknown> = { userId };
    if (documentId) {
      where.documentId = documentId;
    }

    return ChatMessage.findAll({
      where,
      order: [['createdAt', 'ASC']],
      limit: 100,
    });
  }
}
