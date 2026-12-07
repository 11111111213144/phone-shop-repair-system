import { RepairStatus } from '@prisma/client';
import { z } from 'zod';

export const createRepairJobSchema = z
  .object({
    customerId: z.coerce.number().int().positive('รหัสลูกค้าไม่ถูกต้อง'),
    deviceId: z.coerce
      .number()
      .int()
      .positive('รหัสเครื่องไม่ถูกต้อง')
      .optional(),
    imei: z
      .string()
      .trim()
      .min(10, 'เลข IMEI ต้องมีอย่างน้อย 10 ตัวอักษร')
      .max(20, 'เลข IMEI ต้องไม่เกิน 20 ตัวอักษร')
      .optional(),
    modelName: z.string().trim().min(1, 'กรุณาระบุชื่อรุ่นเครื่อง').optional(),
    symptom: z.string().trim().min(1, 'กรุณาระบุอาการเสีย'),
    technicianId: z.coerce
      .number()
      .int()
      .positive('รหัสช่างไม่ถูกต้อง')
      .optional(),
  })
  .refine((data) => Boolean(data.deviceId || data.imei), {
    message: 'กรุณาระบุเครื่อง (deviceId) หรือเลข IMEI อย่างใดอย่างหนึ่ง',
    path: ['deviceId'],
  });

export const listRepairJobsQuerySchema = z.object({
  status: z.nativeEnum(RepairStatus).optional(),
  technicianId: z.coerce.number().int().positive().optional(),
  mine: z.enum(['true', 'false']).optional(),
  search: z.string().trim().optional(),
});

export const assignTechnicianSchema = z.object({
  technicianId: z.coerce.number().int().positive('รหัสช่างไม่ถูกต้อง'),
});

export const createRepairQuoteSchema = z.object({
  laborFee: z.coerce.number().min(0, 'ค่าแรงต้องไม่ติดลบ'),
  partsEstimate: z.coerce.number().min(0, 'ค่าอะไหล่ประเมินต้องไม่ติดลบ'),
  diagnosis: z.string().trim().min(1, 'กรุณาระบุผลการตรวจอาการ').optional(),
  note: z.string().trim().optional(),
});

export const decideRepairQuoteSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  note: z.string().trim().optional(),
});

export const updateRepairStatusSchema = z.object({
  status: z.nativeEnum(RepairStatus),
  diagnosis: z.string().trim().min(1, 'กรุณาระบุผลการตรวจอาการ').optional(),
  note: z.string().trim().optional(),
  warrantyDays: z.coerce
    .number()
    .int()
    .min(0, 'จำนวนวันรับประกันต้องไม่ติดลบ')
    .max(365, 'จำนวนวันรับประกันต้องไม่เกิน 365 วัน')
    .optional(),
});

export const issuePartUsageSchema = z.object({
  partId: z.coerce.number().int().positive('รหัสอะไหล่ไม่ถูกต้อง'),
  qty: z.coerce.number().int().positive('จำนวนเบิกต้องมากกว่า 0'),
});

export type CreateRepairJobInput = z.infer<typeof createRepairJobSchema>;
export type ListRepairJobsQuery = z.infer<typeof listRepairJobsQuerySchema>;
export type AssignTechnicianInput = z.infer<typeof assignTechnicianSchema>;
export type CreateRepairQuoteInput = z.infer<typeof createRepairQuoteSchema>;
export type DecideRepairQuoteInput = z.infer<typeof decideRepairQuoteSchema>;
export type UpdateRepairStatusInput = z.infer<typeof updateRepairStatusSchema>;
export type IssuePartUsageInput = z.infer<typeof issuePartUsageSchema>;
