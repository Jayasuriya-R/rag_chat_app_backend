import { NextFunction, Request, Response } from 'express';
import { DocumentService } from '../services/document.service';
import { AppError } from '../utils/app-error';
import { sendSuccess } from '../utils/response';
import { assertUuid } from '../utils/validators';
import { safeUnlink } from '../utils/file';

const documentService = new DocumentService();

// Never expose server-side file paths to clients.
function toPublicDocument(doc: { toJSON: () => Record<string, unknown> }) {
  const { storagePath: _storagePath, ...rest } = doc.toJSON();
  return rest;
}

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

    sendSuccess(res, toPublicDocument(doc), 'Document uploaded and indexed successfully', 201);
  } catch (err) {
    // The service cleans up after ingestion failures; this covers errors before it runs.
    await safeUnlink(req.file?.path);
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
    sendSuccess(res, docs.map(toPublicDocument));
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
    await documentService.deleteDocument(req.user!.userId, assertUuid(req.params.id, 'document id'));
    sendSuccess(res, null, 'Document, file, and vector embeddings permanently deleted');
  } catch (err) {
    next(err);
  }
}
