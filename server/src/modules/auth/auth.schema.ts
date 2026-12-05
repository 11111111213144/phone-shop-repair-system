import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง'),
  password: z.string().min(1, 'กรุณากรอกรหัสผ่าน'),
});

export const registerSchema = z.object({
  email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง'),
  password: z.string().min(6, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร'),
  fullName: z.string().trim().min(1, 'กรุณากรอกชื่อ-นามสกุล'),
  phone: z
    .string()
    .trim()
    .min(9, 'เบอร์โทรศัพท์ไม่ถูกต้อง')
    .max(15, 'เบอร์โทรศัพท์ไม่ถูกต้อง'),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
