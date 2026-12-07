import { z } from 'zod';

export const listPartsQuerySchema = z.object({
    lowStock: z.enum(['true', 'false']).transform((val) => val === 'true').optional(),
    search: z.string().trim().optional(),
});

export const createPartSchema = z.object({
    partNo: z.string().trim().min(1, 'กรุณากรอกรหัสอะไหล่'),
    name: z.string().trim().min(1, 'กรุณากรอกชื่ออะไหล่'),
    stockQty: z.coerce.number().int().min(0, 'จำนวนสต็อกต้องไม่ติดลบ').default(0),
    minQty: z.coerce.number().int().min(0, 'จำนวนสต็อกต้องไม่ติดลบ').default(0),
    unitPrice: z.coerce.number().positive('ราคาต่อหน่วยต้องมากกว่า 0'),
});

export const updatePartSchema = z
    .object({
        name: z.string().trim().min(1, 'กรุณากรอกชื่ออะไหล่').optional(),
        minQty: z.coerce.number().int().min(0, 'จำนวนขั้นต่ำต้องไม่ติดลบ').optional(),
        unitPrice: z.coerce.number().positive('ราคาต่อหน่วยต้องมากกว่า 0').optional(),
        stockQty: z.coerce.number().int().min(0, 'จำนวนสต็อกต้องไม่ติดลบ').optional(),
        adjustQty: z.coerce.number().int('จำนวนที่ปรับต้องเป็นจำนวนเต็ม').optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
        message: 'กรุณาส่งข้อมูลที่ต้องการแก้ไขอย่างน้อย 1 รายการ',
    })
    .refine((data) => !(data.stockQty !== undefined && data.adjustQty !== undefined), {
        message: 'ไม่สามารถส่ง stockQty และ adjustQty พร้อมกันได้',
    });

export type ListPartsQuery = z.infer<typeof listPartsQuerySchema>;
export type CreatePartInput = z.infer<typeof createPartSchema>;
export type UpdatePartInput = z.infer<typeof updatePartSchema>;

