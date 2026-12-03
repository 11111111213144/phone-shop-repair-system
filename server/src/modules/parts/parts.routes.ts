import { Router } from 'express';

// Spare parts inventory
const router = Router();

router.get('/', (_req, res) => {
  res.json({ success: true, module: 'parts', data: [] });
});

export default router;
