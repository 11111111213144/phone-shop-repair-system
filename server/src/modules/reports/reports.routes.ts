import { Router } from 'express';

// Sales, repair, and stock summary reports
const router = Router();

router.get('/', (_req, res) => {
  res.json({ success: true, module: 'reports', data: {} });
});

export default router;
