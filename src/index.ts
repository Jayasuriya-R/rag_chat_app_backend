import app from './app';
import { env } from './config/env.config';
import { sequelize } from './models';
import { initQdrantCollection } from './config/qdrant.config';

async function bootstrap() {
  try {
    await sequelize.authenticate();
    await sequelize.sync({ alter: false });
    console.log('MySQL connected and models synchronized.');

    await initQdrantCollection(768);
    console.log(`Qdrant collection "${env.qdrant.collection}" ready.`);

    app.listen(env.port, () => {
      console.log(`Server running on http://localhost:${env.port}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

bootstrap();
