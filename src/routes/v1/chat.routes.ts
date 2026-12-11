import { Router } from 'express';
import { ask, history } from '../../controllers/chat.controller';
import { requireAuth } from '../../middleware/auth.middleware';
import { chatLimiter } from '../../middleware/rate-limit.middleware';

const router = Router();

router.use(requireAuth);

router.post('/', chatLimiter, ask);
router.get('/history', history);

export default router;
