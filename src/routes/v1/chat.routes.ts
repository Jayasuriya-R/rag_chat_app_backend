import { Router } from 'express';
import { ask, history } from '../../controllers/chat.controller';
import { requireAuth } from '../../middleware/auth.middleware';

const router = Router();

router.use(requireAuth);

router.post('/', ask);
router.get('/history', history);

export default router;
