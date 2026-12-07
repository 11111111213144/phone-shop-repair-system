import { z } from 'zod';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const revenueReportQuerySchema = z.object({
  from: z
    .string()
    .trim()
    .regex(DATE_REGEX, 'รูปแบบวันที่เริ่มต้นต้องเป็น YYYY-MM-DD')
    .optional(),
  to: z
    .string()
    .trim()
    .regex(DATE_REGEX, 'รูปแบบวันที่สิ้นสุดต้องเป็น YYYY-MM-DD')
    .optional(),
});

export type RevenueReportQuery = z.infer<typeof revenueReportQuerySchema>;
