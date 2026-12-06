import { z } from 'zod';

export const createProductSchema = z.object({
    sku: z.string().trim().min(1, "กรุณากรอกรหัส SKU"),
    brand: z.string().trim().min(1, "กรุณากรอกยี่ห้อ"),
    model: z.string().trim().min(1, 'กรุณากรอกรุ่น'),
    price: z.coerce.number().positive('ราคาต้องมากกว่า 0'),
    warrantyMonths: z.coerce.number().int().min(0, 'เดือนต้องไม่ติดลบ')

});

export const updateProductSchema = createProductSchema.omit({ sku: true }).partial();

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;