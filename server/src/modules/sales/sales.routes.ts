import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizeRoles } from '../../middleware/role.middleware';
import {
  createProductHandler,
  listProductsHandler,
  updateProductHandler,
  listDevicesHandler,
  createDeviceHandler,
  listCustomersHandler,
  createCustomerHandler,
  listSalesHandler,
  getSaleByIdHandler,
  getSaleReceiptPdfHandler,
  createSaleHandler,
  checkWarrantyHandler,
} from './sales.controller';

// Products, devices (IMEI), sales orders, and warranties
const router = Router();

router.get(
  '/warranties/check',
  authenticate,
  authorizeRoles(Role.manager, Role.sales, Role.technician, Role.customer),
  checkWarrantyHandler,
);

router.use(authenticate, authorizeRoles(Role.manager, Role.sales));

router.get('/products', listProductsHandler);
router.post('/products', createProductHandler);
router.patch('/products/:id', updateProductHandler);

router.get('/devices', listDevicesHandler);
router.post('/devices', createDeviceHandler);

router.get('/customers', listCustomersHandler);
router.post('/customers', createCustomerHandler);

router.get('/', listSalesHandler);
router.post('/', createSaleHandler);
router.get('/:id/receipt.pdf', getSaleReceiptPdfHandler);
router.get('/:id', getSaleByIdHandler);

export default router;
