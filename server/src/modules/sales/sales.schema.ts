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

export const createCustomerSchema = z.object({
    name: z.string().trim().min(1, 'กรุณากรอกชื่อลูกค้า'),
    phone: z.string().trim().min(9, 'เบอร์โทรศัพท์ไม่ถูกต้อง').max(15, 'เบอร์โทรศัพท์ไม่ถูกต้อง'),
    email: z
        .string()
        .trim()
        .email('รูปแบบอีเมลไม่ถูกต้อง')
        .optional()
        .or(z.literal('')),
});

export const createSaleSchema = z.object({
    deviceId: z.coerce.number().int().positive('กรุณาเลือกเครื่องที่จะขาย'),
    customerId: z.coerce.number().int().positive('กรุณาเลือกลูกค้า'),
    paymentMethod: z.enum(['cash', 'transfer', 'card']),
    // ถ้าไม่ส่ง total มา จะดึงราคาจาก product.price อัตโนมัติ (ถ้ามีส่วนลดค่อยส่งมาทับ)
    total: z.coerce.number().positive('ยอดรวมต้องมากกว่า 0').optional(),
});

export const checkWarrantyQuerySchema = z.object({
    imei: z.string().trim().min(1, 'กรุณากรอกเลข IMEI'),
});

export type CreateSaleInput = z.infer<typeof createSaleSchema>;


export const updateProductSchema = createProductSchema.omit({ sku: true }).partial();

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;

export type CreateDeviceInput = z.infer<typeof createDeviceSchema>;
export type ListDevicesQuery = z.infer<typeof listDevicesQuerySchema>;

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;