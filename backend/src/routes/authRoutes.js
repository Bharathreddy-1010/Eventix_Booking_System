import { Router } from 'express';
import { createUserRepository } from '../models/userRepository.js';
import { createAuthService } from '../services/authService.js';
import { createAuthController } from '../controllers/authController.js';

export function createAuthRouter({ db, config, authenticate }) {
  const userRepository = createUserRepository(db);
  const authService = createAuthService({ userRepository, config });
  const authController = createAuthController(authService);

  const router = Router();
  router.post('/register', authController.register);
  router.post('/login', authController.login);
  router.get('/me', authenticate, authController.me);

  return router;
}
