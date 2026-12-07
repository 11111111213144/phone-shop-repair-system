import type { NextFunction, Request, Response } from 'express';
import { revenueReportQuerySchema } from './reports.schema';
import { getDashboardSummary, getRevenueReport } from './reports.service';

export async function getDashboardHandler(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await getDashboardSummary();
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function getRevenueReportHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = revenueReportQuerySchema.parse(req.query);
    const data = await getRevenueReport(query);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}
