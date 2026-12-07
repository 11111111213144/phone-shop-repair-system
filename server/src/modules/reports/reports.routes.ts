import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizeRoles } from '../../middleware/role.middleware';
import {
  getDashboardHandler,
  getRevenueReportHandler,
} from './reports.controller';

// Sales, repair, and stock summary reports
const router = Router();

router.use(authenticate);

router.get(
  '/dashboard',
  authorizeRoles(Role.manager, Role.sales, Role.technician),
  getDashboardHandler,
);

router.use(authorizeRoles(Role.manager));

router.get('/', getRevenueReportHandler);
router.get('/revenue', getRevenueReportHandler);

export default router;
