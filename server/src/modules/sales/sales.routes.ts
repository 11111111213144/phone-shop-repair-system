import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizeRoles } from '../../middleware/role.middleware';

// Products, devices (IMEI), sales orders, and warranties
const router = Router();

router.use(authenticate, authorizeRoles(Role.manager, Role.sales));

router.get('/', (_req, res) => {
  res.json({ success: true, module: 'sales', data: [] });
});

export default router;
