import crypto from 'crypto';
import { qdrantClient } from '../config/qdrant.config';
import { env } from '../config/env.config';

export interface VectorPointInput {
  vector: number[];
  userId: number;
  documentId: string;
  fileName: string;
  version: number;
  page: number;
  chunkIndex: number;
  isActive: boolean;
  text: string;
}

const UPSERT_BATCH = 100;

export async function upsertDocumentVectors(items: VectorPointInput[]): Promise<void> {
  if (items.length === 0) return;

  const points = items.map((item) => ({
    id: crypto.randomUUID(),
    vector: item.vector,
    payload: {
      userId: item.userId,
      documentId: item.documentId,
      fileName: item.fileName,
      version: item.version,
      page: item.page,
      chunkIndex: item.chunkIndex,
      isActive: item.isActive,
      text: item.text,
    },
  }));

  for (let i = 0; i < points.length; i += UPSERT_BATCH) {
    await qdrantClient.upsert(env.qdrant.collection, {
      wait: true,
      points: points.slice(i, i + UPSERT_BATCH),
    });
  }
}

export async function deleteVectorsByDocument(
  userId: number,
  documentId: string
): Promise<void> {
  await qdrantClient.delete(env.qdrant.collection, {
    wait: true,
    filter: {
      must: [
        { key: 'userId', match: { value: userId } },
        { key: 'documentId', match: { value: documentId } },
      ],
    },
  });
}

export async function searchUserVectors(params: {
  userId: number;
  queryVector: number[];
  documentId?: string;
  limit?: number;
}) {
  const { userId, queryVector, documentId, limit = 6 } = params;

  // userId is mandatory in every search: this is the tenant-isolation boundary.
  const must: Array<Record<string, unknown>> = [
    { key: 'userId', match: { value: userId } },
    { key: 'isActive', match: { value: true } },
  ];

  if (documentId) {
    must.push({ key: 'documentId', match: { value: documentId } });
  }

  const result = await qdrantClient.query(env.qdrant.collection, {
    query: queryVector,
    limit,
    with_payload: true,
    filter: { must },
  });

  return result.points ?? [];
}
