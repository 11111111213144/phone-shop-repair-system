import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middleware/error.middleware';
import { createProductSchema, updateProductSchema } from './sales.schema';
import { createProduct, listProducts, updateProduct } from './sales.service';

export async function listProductsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const data = await listProducts(search);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function createProductHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const input = createProductSchema.parse(req.body);
    const data = await createProduct(input);
    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function updateProductHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError('รหัสสินค้าไม่ถูกต้อง', 400);
    }

    const input = updateProductSchema.parse(req.body);
    const data = await updateProduct(id, input);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}