import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizeRoles } from '../../middleware/role.middleware';

const router = Router();

router.use(authenticate, authorizeRoles(Role.manager));

router.get('/', (_req, res) => {
  res.json({ success: true, module: 'users', data: [] });
});

export default router;
