import { NextFunction, Request, Response } from 'express';
import { ChatService } from '../services/chat.service';
import { sendSuccess } from '../utils/response';

const chatService = new ChatService();

export async function ask(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { question, documentId } = req.body as {
      question: string;
      documentId?: string;
    };
    const result = await chatService.askQuestion({
      userId: req.user!.userId,
      question,
      documentId,
    });
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

export async function history(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const documentId =
      typeof req.query.documentId === 'string' ? req.query.documentId : undefined;
    const messages = await chatService.getHistory(req.user!.userId, documentId);
    sendSuccess(res, messages);
  } catch (err) {
    next(err);
  }
}
