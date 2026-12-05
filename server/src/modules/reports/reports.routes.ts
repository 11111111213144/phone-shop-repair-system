import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizeRoles } from '../../middleware/role.middleware';

// Sales, repair, and stock summary reports
const router = Router();

router.use(authenticate, authorizeRoles(Role.manager));

router.get('/', (_req, res) => {
  res.json({ success: true, module: 'reports', data: {} });
});

export default router;
