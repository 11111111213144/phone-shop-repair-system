import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizeRoles } from '../../middleware/role.middleware';

// Repair jobs, quotes, and status logs
const router = Router();

// Public repair tracking endpoint for customers
router.get('/track/:token', (req, res) => {
  res.json({
    success: true,
    module: 'repairs',
    trackingToken: req.params.token,
    data: null,
  });
});

router.use(
  authenticate,
  authorizeRoles(Role.manager, Role.sales, Role.technician),
);

router.get('/', (_req, res) => {
  res.json({ success: true, module: 'repairs', data: [] });
});

export default router;
