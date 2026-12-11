import { QdrantClient } from '@qdrant/js-client-rest';
import { env } from './env.config';

export const qdrantClient = new QdrantClient({
  url: env.qdrant.url,
  apiKey: env.qdrant.apiKey,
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
  }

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
