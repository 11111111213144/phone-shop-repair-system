import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizeRoles } from '../../middleware/role.middleware';
import { createProductHandler, listProductsHandler, updateProductHandler, listDevicesHandler, createDeviceHandler } from './sales.controller';

// Products, devices (IMEI), sales orders, and warranties
const router = Router();

router.use(authenticate, authorizeRoles(Role.manager, Role.sales));

router.get('/', (_req, res) => {
  res.json({ success: true, module: 'sales', data: [] });
});

router.get('/products', listProductsHandler);
router.post('/products', createProductHandler);
router.patch('/products/:id', updateProductHandler);

router.get('/devices', listDevicesHandler);
router.post('/devices', createDeviceHandler);

export default router;
