import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middleware/error.middleware';
import {
  createUserSchema,
  listUsersQuerySchema,
  updateUserSchema,
} from './users.schema';
import { createUser, listUsers, updateUser } from './users.service';

export async function listUsersHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = listUsersQuerySchema.parse(req.query);
    const data = await listUsers(query);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function createUserHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const input = createUserSchema.parse(req.body);
    const data = await createUser(input);
    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function updateUserHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError('Unauthorized', 401);
    }

    const rawId = Array.isArray(req.params.id)
      ? req.params.id[0]
      : req.params.id;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError('รหัสผู้ใช้งานไม่ถูกต้อง', 400);
    }

    const input = updateUserSchema.parse(req.body);
    const data = await updateUser(id, input, req.user.userId);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}
