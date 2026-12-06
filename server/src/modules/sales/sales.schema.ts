import { z } from 'zod';

export const createProductSchema = z.object({
    sku: z.string().trim().min(1, "กรุณากรอกรหัส SKU"),
    brand: z.string().trim().min(1, "กรุณากรอกยี่ห้อ"),
    model: z.string().trim().min(1, 'กรุณากรอกรุ่น'),
    price: z.coerce.number().positive('ราคาต้องมากกว่า 0'),
    warrantyMonths: z.coerce.number().int().min(0, 'เดือนต้องไม่ติดลบ')
});

export const createDeviceSchema = z.object({
    imei: z.string().trim().regex(/^\d{15}$/, 'เลข IMEI ต้องเป็นตัวเลข 15 หลัก'),
    productId: z.coerce.number().int().positive('กรุณาเลือกรุ่นสินค้า'),
    cost: z.coerce.number().nonnegative('ราคาทุนต้องไม่ติดลบ').optional(),
});

export const listDevicesQuerySchema = z.object({
    status: z.enum(['in_stock', 'sold', 'external']).optional(),
    imei: z.string().trim().optional(),
});

export const updateProductSchema = createProductSchema.omit({ sku: true }).partial();

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;

export type CreateDeviceInput = z.infer<typeof createDeviceSchema>;
export type ListDevicesQuery = z.infer<typeof listDevicesQuerySchema>;
