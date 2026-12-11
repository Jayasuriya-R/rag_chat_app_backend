import { CrudRepository } from './crud.repository';
import { Document } from '../models';

export class DocumentRepository extends CrudRepository<Document> {
  constructor() {
    super(Document);
  }

  async findActiveByUserAndKey(userId: number, docKey: string): Promise<Document[]> {
    return this.model.findAll({
      where: { userId, docKey, isActive: true },
    });
  }

  /** Highest version number ever used for this file, active or not. */
  async findMaxVersion(userId: number, docKey: string): Promise<number> {
    const max = await this.model.max<number, Document>('version', { where: { userId, docKey } });
    return Number.isFinite(max) ? Number(max) : 0;
  }

  async findAllByUser(userId: number): Promise<Document[]> {
    return this.model.findAll({
      where: { userId },
      order: [['createdAt', 'DESC']],
    });
  }

  async findUserDocument(userId: number, documentId: string): Promise<Document | null> {
    return this.model.findOne({
      where: { id: documentId, userId },
    });
  }
}
