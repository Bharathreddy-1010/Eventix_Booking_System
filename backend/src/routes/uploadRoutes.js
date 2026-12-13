import { Router } from 'express';
import { requireRole } from '../middleware/roleMiddleware.js';
import { createUploadRepository } from '../models/uploadRepository.js';
import { createUploadService } from '../services/uploadService.js';
import { createUploadController } from '../controllers/uploadController.js';

export function createUploadRouter({ db, authenticate }) {
  const uploadRepository = createUploadRepository(db);
  const uploadService = createUploadService({ uploadRepository });
  const uploadController = createUploadController(uploadService);

  const router = Router();
  router.post('/image', authenticate, requireRole('admin'), uploadController.uploadImage);
  router.get('/:id', uploadController.serveImage);

  return router;
}
