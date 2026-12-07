import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizeRoles } from '../../middleware/role.middleware';
import {
  createUserHandler,
  listUsersHandler,
  updateUserHandler,
} from './users.controller';

const router = Router();

router.use(authenticate, authorizeRoles(Role.manager));

router.get('/', listUsersHandler);
router.post('/', createUserHandler);
router.patch('/:id', updateUserHandler);

export default router;
