import { DocumentRepository } from '../repositories/document.repository';
import { extractPdfPages } from './pdf.service';
import { chunkPages } from './chunk.service';
import { embedTexts } from './embedding.service';
import {
  deleteVectorsByDocument,
  upsertDocumentVectors,
  VectorPointInput,
} from './vector.service';
import { AppError } from '../utils/app-error';
import { hasPdfSignature, safeUnlink } from '../utils/file';
import { childLogger } from '../config/logger';

const log = childLogger('DocumentService');

export class DocumentService {
  private docRepo = new DocumentRepository();

  async ingestPdf(params: {
    userId: number;
    file: Express.Multer.File;
    replaceExisting?: boolean;
  }) {
    const { userId, file, replaceExisting = true } = params;
    const docKey = file.originalname.trim().toLowerCase().slice(0, 255);
    const startedAt = Date.now();

    let doc: Awaited<ReturnType<DocumentRepository['create']>> | null = null;

    try {
      if (!(await hasPdfSignature(file.path))) {
        throw new AppError('The uploaded file is not a valid PDF', 400);
      }

      const nextVersion = (await this.docRepo.findMaxVersion(userId, docKey)) + 1;

      doc = await this.docRepo.create({
        userId,
        docKey,
        fileName: file.originalname.slice(0, 255),
        storagePath: file.path,
        fileSizeBytes: file.size,
        version: nextVersion,
        isActive: false, // only flipped on once indexing fully succeeds
        status: 'PROCESSING',
        chunkCount: 0,
      });

      log.info('Ingestion started', {
        userId,
        documentId: doc.id,
        fileName: doc.fileName,
        version: doc.version,
        sizeBytes: file.size,
      });

      const parsed = await extractPdfPages(file.path);
      const chunks = chunkPages(parsed.pages);

      if (chunks.length === 0) {
        throw new AppError(
          'No extractable text found in PDF (scanned image-only PDFs are not supported without OCR)',
          400
        );
      }

      const vectors = await embedTexts(chunks.map((c) => c.text));
      const vectorItems: VectorPointInput[] = chunks.map((chunk, i) => ({
        vector: vectors[i],
        userId,
        documentId: doc!.id,
        fileName: doc!.fileName,
        version: doc!.version,
        page: chunk.page,
        chunkIndex: chunk.chunkIndex,
        isActive: true,
        text: chunk.text,
      }));

      await upsertDocumentVectors(vectorItems);

      // Only after the new version is fully indexed do we retire the old ones,
      // so a failed upload never leaves the user without a searchable document.
      if (replaceExisting) {
        const previous = (await this.docRepo.findActiveByUserAndKey(userId, docKey)).filter(
          (d) => d.id !== doc!.id
        );
        for (const oldDoc of previous) {
          await oldDoc.update({ isActive: false });
          await deleteVectorsByDocument(userId, oldDoc.id);
          log.info('Previous version retired', { userId, documentId: oldDoc.id, version: oldDoc.version });
        }
      }

      await doc.update({
        status: 'READY',
        isActive: true,
        pageCount: parsed.pageCount,
        chunkCount: vectorItems.length,
        errorMessage: null,
      });

      log.info('Ingestion finished', {
        userId,
        documentId: doc.id,
        pages: parsed.pageCount,
        chunks: vectorItems.length,
        durationMs: Date.now() - startedAt,
      });

      return doc;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Document ingestion failed';
      log.error('Ingestion failed', {
        userId,
        documentId: doc?.id,
        fileName: file.originalname,
        error: message,
        stack: error instanceof Error ? error.stack : undefined,
      });

      if (doc) {
        // Remove any partially written vectors, then record the failure.
        await deleteVectorsByDocument(userId, doc.id).catch((e) =>
          log.warn('Vector cleanup after failure did not complete', {
            documentId: doc!.id,
            error: e instanceof Error ? e.message : String(e),
          })
        );
        await doc
          .update({ status: 'FAILED', isActive: false, errorMessage: message.slice(0, 1000) })
          .catch((e) =>
            log.error('Could not mark document as FAILED', {
              documentId: doc!.id,
              error: e instanceof Error ? e.message : String(e),
            })
          );
      }
      await safeUnlink(file.path);
      throw error;
    }
  }

  async listUserDocuments(userId: number) {
    return this.docRepo.findAllByUser(userId);
  }

  async deleteDocument(userId: number, documentId: string): Promise<void> {
    const doc = await this.docRepo.findUserDocument(userId, documentId);
    if (!doc) {
      throw new AppError('Document not found', 404);
    }

    await deleteVectorsByDocument(userId, doc.id);
    await safeUnlink(doc.storagePath);
    await doc.destroy();

    log.info('Document deleted', { userId, documentId });
  }
}
