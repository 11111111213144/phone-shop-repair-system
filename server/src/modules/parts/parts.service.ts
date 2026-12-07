import { prisma } from '../../lib/prisma';
import { AppError } from '../../middleware/error.middleware';

import type { ListPartsQuery, CreatePartInput, UpdatePartInput } from './parts.schema'

export async function listParts(query: ListPartsQuery) {
    const parts = await prisma.part.findMany({
        where: {
            ...(query.lowStock
                ? { stockQty: { lte: prisma.part.fields.minQty } }
                : {}),
            ...(query.search
                ? {
                    OR: [
                        { partNo: { contains: query.search, mode: 'insensitive' } },
                        { name: { contains: query.search, mode: 'insensitive' } },
                    ],
                }
                : {}),
        },
        orderBy: { id: 'asc' },
    });

    // แถม flag isLowStock ให้ Frontend เอาไปแสดงป้ายสีแดงได้เลย
    return parts.map((part) => ({
        ...part,
        isLowStock: part.stockQty <= part.minQty,
    }));
}

export async function createPart(input: CreatePartInput) {
    const existing = await prisma.part.findUnique({
        where: { partNo: input.partNo }
    })
    if (existing) {
        throw new AppError('รหัสอะไหล่นี้มีอยู่ในระบบแล้ว', 409)
    }
    return prisma.part.create({ data: input });
}

export async function updatePart(id: number, input: UpdatePartInput) {
    const existing = await prisma.part.findUnique({
        where: { id }
    });
    if (!existing) {
        throw new AppError('ไม่พบอะไหล่ที่ระบุ', 404);
    }

    const { adjustQty, ...fields } = input

    // เติมของ
    if (adjustQty !== undefined && adjustQty > 0) {
        return prisma.part.update({
            where: { id },
            data: {
                ...fields,
                stockQty: { increment: adjustQty },
            },
        });
    }


    // ปรับลดสต็อก
    if (adjustQty !== undefined && adjustQty < 0) {
        const decreaseBy = Math.abs(adjustQty);

        const result = await prisma.part.updateMany({
            where: {
                id,
                stockQty: { gte: decreaseBy }, // เช็กและตัดพร้อมกันในคำสั่งเดียว (atomic)
            },
            data: {
                ...fields, // เผื่อส่ง name / minQty / unitPrice มาแก้พร้อมกัน
                stockQty: { decrement: decreaseBy },
            },
        });

        if (result.count === 0) {
            throw new AppError('จำนวนสต็อกไม่เพียงพอ (ไม่สามารถติดลบได้)', 409);
        }

        return prisma.part.findUniqueOrThrow({ where: { id } });

    }
    
    if (Object.keys(fields).length === 0) {
        return existing;
    }

    return prisma.part.update({
        where: { id },
        data: fields,
    });
    
}


