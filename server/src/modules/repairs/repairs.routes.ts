import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizeRoles } from '../../middleware/role.middleware';
import {
  assignTechnicianHandler,
  createRepairJobHandler,
  createRepairQuoteHandler,
  decideCustomerRepairQuoteHandler,
  decideRepairQuoteHandler,
  getCustomerRepairReceiptPdfHandler,
  getRepairJobByIdHandler,
  getRepairQrHandler,
  getRepairReceiptPdfHandler,
  issuePartUsageHandler,
  listCustomerRepairJobsHandler,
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

// Customer self-service repair endpoints (scoped to own jobs)
router.get(
  '/my-customer-jobs',
  authenticate,
  authorizeRoles(Role.customer),
  listCustomerRepairJobsHandler,
);
router.patch(
  '/my-customer-jobs/:id/quotes/:quoteId/decide',
  authenticate,
  authorizeRoles(Role.customer),
  decideCustomerRepairQuoteHandler,
);
router.get(
  '/my-customer-jobs/:id/receipt.pdf',
  authenticate,
  authorizeRoles(Role.customer),
  getCustomerRepairReceiptPdfHandler,
);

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
