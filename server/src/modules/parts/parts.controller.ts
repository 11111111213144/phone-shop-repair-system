import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middleware/error.middleware';
import { listPartsQuerySchema, createPartSchema, updatePartSchema } from './parts.schema'
import { listParts, createPart, updatePart } from './parts.service'

export async function listPartsHandler(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    try {
        const query = listPartsQuerySchema.parse(req.query);
        const data = await listParts(query);
        res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
}

export async function createPartHandler(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    try {
        const input = createPartSchema.parse(req.body);
        const data = await createPart(input);
        res.status(201).json({ success: true, data });
    } catch (error) {
        next(error);
    }
}

export async function updatePartHandler(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            throw new AppError('รหัสอะไหล่ไม่ถูกต้อง', 400);
        }

        const input = updatePartSchema.parse(req.body);
        const data = await updatePart(id, input);
        res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
}