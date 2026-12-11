import { Router } from 'express';
import {
  deleteDocument,
  listDocuments,
  uploadDocument,
} from '../../controllers/document.controller';
import { requireAuth } from '../../middleware/auth.middleware';
import { uploadPdfMiddleware } from '../../middleware/upload.middleware';

const router = Router();

router.use(requireAuth);

router.get('/', listDocuments);
router.post('/upload', uploadPdfMiddleware.single('file'), uploadDocument);
router.delete('/:id', deleteDocument);

export default router;
