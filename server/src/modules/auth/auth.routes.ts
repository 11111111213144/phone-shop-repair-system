import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { loginHandler, meHandler, registerHandler } from './auth.controller';

const router = Router();

router.get('/status', (_req, res) => {
  res.json({ success: true, module: 'auth', message: 'Auth module ready' });
});

router.post('/login', loginHandler);
router.post('/register', registerHandler);
router.get('/me', authenticate, meHandler);

export default router;
