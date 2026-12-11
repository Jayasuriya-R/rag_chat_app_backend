import { Router } from 'express';
import authRoutes from './auth.routes';
import documentRoutes from './document.routes';
import chatRoutes from './chat.routes';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({ success: true, status: 'ok', timestamp: new Date().toISOString() });
});

router.use('/auth', authRoutes);
router.use('/documents', documentRoutes);
router.use('/chat', chatRoutes);

export default router;
