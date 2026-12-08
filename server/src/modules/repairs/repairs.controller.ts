import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middleware/error.middleware';
import {
  assignTechnicianSchema,
  createRepairJobSchema,
  createRepairQuoteSchema,
  decideRepairQuoteSchema,
  issuePartUsageSchema,
  listRepairJobsQuerySchema,
  updateRepairStatusSchema,
} from './repairs.schema';
import {
  assignTechnician,
  createRepairJob,
  createRepairQuote,
  decideCustomerRepairQuote,
  decideRepairQuote,
  getCustomerRepairReceiptPdf,
  getRepairJobById,
  getRepairQrData,
  getRepairReceiptPdf,
  issuePartUsage,
  listActiveTechnicians,
  listCustomerRepairJobs,
  listRepairJobs,
  notifyRepairCustomer,
  trackRepairJobByToken,
  updateRepairStatus,
} from './repairs.service';

function parsePositiveIntId(raw: string | string[], message: string): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(message, 400);
  }
  return id;
}

export async function listTechniciansHandler(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await listActiveTechnicians();
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function listRepairJobsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError('Unauthorized', 401);
    }
    const query = listRepairJobsQuerySchema.parse(req.query);
    const data = await listRepairJobs(query, req.user);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function getRepairJobByIdHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const id = parsePositiveIntId(req.params.id, 'รหัสใบงานซ่อมไม่ถูกต้อง');
    const data = await getRepairJobById(id);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function createRepairJobHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError('Unauthorized', 401);
    }
    const input = createRepairJobSchema.parse(req.body);
    const data = await createRepairJob(input, req.user.userId);
    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function assignTechnicianHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError('Unauthorized', 401);
    }
    const id = parsePositiveIntId(req.params.id, 'รหัสใบงานซ่อมไม่ถูกต้อง');
    const { technicianId } = assignTechnicianSchema.parse(req.body);
    const data = await assignTechnician(id, technicianId, req.user.userId);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function trackRepairJobHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawToken = Array.isArray(req.params.token)
      ? req.params.token[0]
      : req.params.token;
    const data = await trackRepairJobByToken(rawToken);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function createRepairQuoteHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError('Unauthorized', 401);
    }
    const id = parsePositiveIntId(req.params.id, 'รหัสใบงานซ่อมไม่ถูกต้อง');
    const input = createRepairQuoteSchema.parse(req.body);
    const data = await createRepairQuote(id, input, req.user.userId);
    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function decideRepairQuoteHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError('Unauthorized', 401);
    }
    const id = parsePositiveIntId(req.params.id, 'รหัสใบงานซ่อมไม่ถูกต้อง');
    const quoteId = parsePositiveIntId(
      req.params.quoteId,
      'รหัสใบเสนอราคาไม่ถูกต้อง',
    );
    const input = decideRepairQuoteSchema.parse(req.body);
    const data = await decideRepairQuote(id, quoteId, input, req.user.userId);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function updateRepairStatusHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError('Unauthorized', 401);
    }
    const id = parsePositiveIntId(req.params.id, 'รหัสใบงานซ่อมไม่ถูกต้อง');
    const input = updateRepairStatusSchema.parse(req.body);
    const data = await updateRepairStatus(id, input, req.user.userId);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function issuePartUsageHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError('Unauthorized', 401);
    }
    const id = parsePositiveIntId(req.params.id, 'รหัสใบงานซ่อมไม่ถูกต้อง');
    const input = issuePartUsageSchema.parse(req.body);
    const data = await issuePartUsage(id, input, req.user.userId);
    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function getRepairQrHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const id = parsePositiveIntId(req.params.id, 'รหัสใบงานซ่อมไม่ถูกต้อง');
    const data = await getRepairQrData(id);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function getRepairReceiptPdfHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const id = parsePositiveIntId(req.params.id, 'รหัสใบงานซ่อมไม่ถูกต้อง');
    const { filename, buffer } = await getRepairReceiptPdf(id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.send(buffer);
  } catch (error) {
    next(error);
  }
}

export async function notifyRepairCustomerHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const id = parsePositiveIntId(req.params.id, 'รหัสใบงานซ่อมไม่ถูกต้อง');
    const data = await notifyRepairCustomer(id);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function listCustomerRepairJobsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError('Unauthorized', 401);
    }
    const data = await listCustomerRepairJobs(req.user.userId);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function decideCustomerRepairQuoteHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError('Unauthorized', 401);
    }
    const id = parsePositiveIntId(req.params.id, 'รหัสใบงานซ่อมไม่ถูกต้อง');
    const quoteId = parsePositiveIntId(
      req.params.quoteId,
      'รหัสใบเสนอราคาไม่ถูกต้อง',
    );
    const input = decideRepairQuoteSchema.parse(req.body);
    const data = await decideCustomerRepairQuote(
      id,
      quoteId,
      input,
      req.user.userId,
    );
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function getCustomerRepairReceiptPdfHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError('Unauthorized', 401);
    }
    const id = parsePositiveIntId(req.params.id, 'รหัสใบงานซ่อมไม่ถูกต้อง');
    const { filename, buffer } = await getCustomerRepairReceiptPdf(
      id,
      req.user.userId,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.send(buffer);
  } catch (error) {
    next(error);
  }
}
