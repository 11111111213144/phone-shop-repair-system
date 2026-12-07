import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizeRoles } from '../../middleware/role.middleware';
import { listPartsHandler, updatePartHandler, createPartHandler } from './parts.controller'

// Spare parts inventory
const router = Router();

router.use(authenticate, authorizeRoles(Role.manager, Role.technician));

router.get('/', listPartsHandler);
router.post('/', createPartHandler);
router.patch('/:id', updatePartHandler);

export default router;
