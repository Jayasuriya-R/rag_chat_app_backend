import { QdrantClient } from '@qdrant/js-client-rest';
import { env } from './env.config';
import { logger } from './logger';

export const qdrantClient = new QdrantClient({
  url: env.qdrant.url,
  apiKey: env.qdrant.apiKey,
  timeout: 30000,
});

export async function initQdrantCollection(vectorSize = 768): Promise<void> {
  const { collections } = await qdrantClient.getCollections();
  const exists = collections.some((c) => c.name === env.qdrant.collection);

  if (!exists) {
    await qdrantClient.createCollection(env.qdrant.collection, {
      vectors: {
        size: vectorSize,
        distance: 'Cosine',
      },
    });
    logger.info('Qdrant collection created', { collection: env.qdrant.collection, vectorSize });
  }

  // Payload indexes are idempotent; they keep tenant-filtered searches fast.
  await qdrantClient.createPayloadIndex(env.qdrant.collection, {
    field_name: 'userId',
    field_schema: 'integer',
  });
  await qdrantClient.createPayloadIndex(env.qdrant.collection, {
    field_name: 'documentId',
    field_schema: 'keyword',
  });
  await qdrantClient.createPayloadIndex(env.qdrant.collection, {
    field_name: 'isActive',
    field_schema: 'bool',
  });
}
