import { Router } from 'express';

// Products, devices (IMEI), sales orders, and warranties
const router = Router();

router.get('/', (_req, res) => {
  res.json({ success: true, module: 'sales', data: [] });
});

export default router;
