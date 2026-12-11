import http from 'http';
import app from './app';
import { env, validateEnv } from './config/env.config';
import { logger } from './config/logger';
import { sequelize } from './models';
import { initQdrantCollection } from './config/qdrant.config';

const SHUTDOWN_TIMEOUT_MS = 15000;
let server: http.Server | undefined;
let shuttingDown = false;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Dependencies may still be booting (docker compose), so retry before giving up. */
async function withRetry<T>(name: string, fn: () => Promise<T>, attempts = 10, delayMs = 3000): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= attempts) throw err;
      logger.warn(`${name} not ready, retrying`, {
        attempt,
        attempts,
        error: err instanceof Error ? err.message : String(err),
      });
      await sleep(delayMs);
    }
  }
}

async function bootstrap(): Promise<void> {
  const problems = validateEnv();
  if (problems.length > 0) {
    problems.forEach((p) => logger.error(`Config error: ${p}`));
    process.exit(1);
  }

  if (env.isProduction && !env.cookie.secure) {
    logger.warn('COOKIE_SECURE is false: the session cookie can be sent over plain HTTP. Only acceptable for local testing.');
  }

  await withRetry('MySQL', () => sequelize.authenticate());
  if (env.db.autoSync) {
    await sequelize.sync({ alter: false });
  }
  logger.info('MySQL connected', { autoSync: env.db.autoSync });

  await withRetry('Qdrant', () => initQdrantCollection(768));
  logger.info('Qdrant collection ready', { collection: env.qdrant.collection });

  server = app.listen(env.port, () => {
    logger.info('Server started', { port: env.port, env: env.nodeEnv, pid: process.pid });
  });

  // Keep-alive must exceed the load balancer's idle timeout (ALB default is 60s).
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
}

async function shutdown(signal: string, exitCode = 0): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('Shutdown initiated', { signal });

  const forceTimer = setTimeout(() => {
    logger.error('Graceful shutdown timed out, forcing exit');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceTimer.unref();

  try {
    if (server) {
      await new Promise<void>((resolve, reject) =>
        server!.close((err) => (err ? reject(err) : resolve()))
      );
    }
    await sequelize.close();
    logger.info('Shutdown complete');
  } catch (err) {
    logger.error('Error during shutdown', { error: err instanceof Error ? err.message : String(err) });
    exitCode = 1;
  }
  process.exit(exitCode);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection', {
    reason: reason instanceof Error ? reason.message : String(reason),
    stack: reason instanceof Error ? reason.stack : undefined,
  });
});
process.on('uncaughtException', (err) => {
  logger.error('Uncaught exception', { error: err.message, stack: err.stack });
  void shutdown('uncaughtException', 1);
});

bootstrap().catch((error) => {
  logger.error('Failed to start server', {
    error: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : undefined,
  });
  process.exit(1);
});
