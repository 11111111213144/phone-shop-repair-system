import { Role } from '@prisma/client';
import { z } from 'zod';

export const listUsersQuerySchema = z.object({
  role: z.nativeEnum(Role).optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
  search: z.string().trim().optional(),
});

export const createUserSchema = z.object({
  email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง'),
  password: z.string().min(6, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร'),
  fullName: z.string().trim().min(1, 'กรุณากรอกชื่อ-นามสกุล'),
  role: z.nativeEnum(Role),
  specialty: z.string().trim().optional(),
  phone: z
    .string()
    .trim()
    .min(9, 'เบอร์โทรศัพท์ไม่ถูกต้อง')
    .max(15, 'เบอร์โทรศัพท์ไม่ถูกต้อง')
    .optional()
    .or(z.literal('')),
});

export const updateUserSchema = z
  .object({
    fullName: z.string().trim().min(1, 'กรุณากรอกชื่อ-นามสกุล').optional(),
    role: z.nativeEnum(Role).optional(),
    isActive: z.boolean().optional(),
    password: z
      .string()
      .min(6, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร')
      .optional()
      .or(z.literal('')),
    specialty: z.string().trim().optional(),
  })
  .refine(
    (data) =>
      data.fullName !== undefined ||
      data.role !== undefined ||
      data.isActive !== undefined ||
      (data.password !== undefined && data.password !== '') ||
      data.specialty !== undefined,
    { message: 'กรุณาส่งข้อมูลที่ต้องการแก้ไขอย่างน้อย 1 รายการ' },
  );

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
