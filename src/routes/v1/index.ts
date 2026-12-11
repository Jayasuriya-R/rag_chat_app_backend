import { Router } from 'express';
import authRoutes from './auth.routes';
import documentRoutes from './document.routes';
import chatRoutes from './chat.routes';
import { sequelize } from '../../models';
import { qdrantClient } from '../../config/qdrant.config';
import { logger } from '../../config/logger';

const router = Router();

// Liveness: the process is up. Used by Docker / orchestrator health checks.
router.get('/health', (_req, res) => {
  res.json({ success: true, status: 'ok', uptime: Math.round(process.uptime()), timestamp: new Date().toISOString() });
});

// Readiness: dependencies are reachable. Use this for load-balancer routing.
router.get('/ready', async (_req, res) => {
  const checks: Record<string, 'ok' | 'down'> = { mysql: 'down', qdrant: 'down' };

  await Promise.all([
    sequelize.authenticate().then(() => { checks.mysql = 'ok'; }).catch((e) => logger.error('Readiness: MySQL check failed', { error: e.message })),
    qdrantClient.getCollections().then(() => { checks.qdrant = 'ok'; }).catch((e) => logger.error('Readiness: Qdrant check failed', { error: e.message })),
  ]);

  const ready = Object.values(checks).every((v) => v === 'ok');
  res.status(ready ? 200 : 503).json({ success: ready, status: ready ? 'ready' : 'degraded', checks });
});

router.use('/auth', authRoutes);
router.use('/documents', documentRoutes);
router.use('/chat', chatRoutes);

export default router;
