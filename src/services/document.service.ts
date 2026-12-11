import fs from 'fs/promises';
import { DocumentRepository } from '../repositories/document.repository';
import { extractPdfPages } from './pdf.service';
import { chunkPages } from './chunk.service';
import { embedText } from './embedding.service';
import {
  deleteVectorsByDocument,
  upsertDocumentVectors,
  VectorPointInput,
} from './vector.service';
import { AppError } from '../utils/app-error';

export class DocumentService {
  private docRepo = new DocumentRepository();

  async ingestPdf(params: {
    userId: number;
    file: Express.Multer.File;
    replaceExisting?: boolean;
  }) {
    const { userId, file, replaceExisting = true } = params;
    const docKey = file.originalname.trim().toLowerCase();

    let nextVersion = 1;
    if (replaceExisting) {
      const existingDocs = await this.docRepo.findActiveByUserAndKey(userId, docKey);
      if (existingDocs.length > 0) {
        nextVersion = Math.max(...existingDocs.map((d) => d.version)) + 1;
        for (const oldDoc of existingDocs) {
          await oldDoc.update({ isActive: false });
          await deleteVectorsByDocument(userId, oldDoc.id);
        }
      }
    }

    const doc = await this.docRepo.create({
      userId,
      docKey,
      fileName: file.originalname,
      storagePath: file.path,
      fileSizeBytes: file.size,
      version: nextVersion,
      isActive: true,
      status: 'PROCESSING',
      chunkCount: 0,
    });

    try {
      const parsed = await extractPdfPages(file.path);
      const chunks = chunkPages(parsed.pages);

      if (chunks.length === 0) {
        throw new AppError(
          'No extractable text found in PDF (scanned image-only PDFs are not supported without OCR)',
          400
        );
      }

      const vectorItems: VectorPointInput[] = [];
      for (const chunk of chunks) {
        const vector = await embedText(chunk.text);
        vectorItems.push({
          vector,
          userId,
          documentId: doc.id,
          fileName: doc.fileName,
          version: doc.version,
          page: chunk.page,
          chunkIndex: chunk.chunkIndex,
          isActive: true,
          text: chunk.text,
        });
      }

      await upsertDocumentVectors(vectorItems);

      await doc.update({
        status: 'READY',
        pageCount: parsed.pageCount,
        chunkCount: vectorItems.length,
      });

      return doc;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Document ingestion failed';
      await doc.update({
        status: 'FAILED',
        errorMessage: message,
      });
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

    try {
      await fs.unlink(doc.storagePath);
    } catch {
      // File may already be missing on disk; continue cleanup
    }

    await doc.destroy();
  }
}
