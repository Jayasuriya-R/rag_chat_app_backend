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
