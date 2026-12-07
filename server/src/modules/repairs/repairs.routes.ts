import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizeRoles } from '../../middleware/role.middleware';
import {
  assignTechnicianHandler,
  createRepairJobHandler,
  createRepairQuoteHandler,
  decideRepairQuoteHandler,
  getRepairJobByIdHandler,
  getRepairQrHandler,
  getRepairReceiptPdfHandler,
  issuePartUsageHandler,
  listRepairJobsHandler,
  listTechniciansHandler,
  notifyRepairCustomerHandler,
  trackRepairJobHandler,
  updateRepairStatusHandler,
} from './repairs.controller';

// Repair jobs, quotes, and status logs
const router = Router();

// Public repair tracking endpoint for customers
router.get('/track/:token', trackRepairJobHandler);

router.use(
  authenticate,
  authorizeRoles(Role.manager, Role.sales, Role.technician),
);

router.get('/technicians', listTechniciansHandler);
router.get('/', listRepairJobsHandler);
router.get('/:id/qr', getRepairQrHandler);
router.get('/:id/receipt.pdf', getRepairReceiptPdfHandler);
router.post('/:id/notify', notifyRepairCustomerHandler);
router.get('/:id', getRepairJobByIdHandler);
router.post('/', authorizeRoles(Role.manager, Role.sales), createRepairJobHandler);
router.patch(
  '/:id/assign',
  authorizeRoles(Role.manager, Role.sales),
  assignTechnicianHandler,
);
router.post(
  '/:id/quotes',
  authorizeRoles(Role.manager, Role.technician),
  createRepairQuoteHandler,
);
router.patch(
  '/:id/quotes/:quoteId/decide',
  authorizeRoles(Role.manager, Role.sales),
  decideRepairQuoteHandler,
);
router.patch('/:id/status', updateRepairStatusHandler);
router.post(
  '/:id/parts',
  authorizeRoles(Role.manager, Role.technician),
  issuePartUsageHandler,
);

export default router;
