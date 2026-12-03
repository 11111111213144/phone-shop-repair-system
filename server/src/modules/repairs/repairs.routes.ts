import { Router } from 'express';

// Repair jobs, quotes, and status logs
const router = Router();

router.get('/', (_req, res) => {
  res.json({ success: true, module: 'repairs', data: [] });
});

export default router;
