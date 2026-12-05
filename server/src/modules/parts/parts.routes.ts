import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizeRoles } from '../../middleware/role.middleware';

// Spare parts inventory
const router = Router();

router.use(authenticate, authorizeRoles(Role.manager, Role.technician));

router.get('/', (_req, res) => {
  res.json({ success: true, module: 'parts', data: [] });
});

export default router;
