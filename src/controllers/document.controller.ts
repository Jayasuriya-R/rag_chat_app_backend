import { NextFunction, Request, Response } from 'express';
import { DocumentService } from '../services/document.service';
import { AppError } from '../utils/app-error';
import { sendSuccess } from '../utils/response';

const documentService = new DocumentService();

export async function uploadDocument(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.file) {
      throw new AppError('Please attach a PDF file under the "file" field', 400);
    }

    const replaceExisting =
      req.body?.replaceExisting === undefined
        ? true
        : String(req.body.replaceExisting).toLowerCase() === 'true';

    const doc = await documentService.ingestPdf({
      userId: req.user!.userId,
      file: req.file,
      replaceExisting,
    });

    sendSuccess(res, doc, 'Document uploaded and indexed successfully', 201);
  } catch (err) {
    next(err);
  }
}

export async function listDocuments(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const docs = await documentService.listUserDocuments(req.user!.userId);
    sendSuccess(res, docs);
  } catch (err) {
    next(err);
  }
}

export async function deleteDocument(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await documentService.deleteDocument(req.user!.userId, req.params.id);
    sendSuccess(res, null, 'Document, file, and vector embeddings permanently deleted');
  } catch (err) {
    next(err);
  }
}
