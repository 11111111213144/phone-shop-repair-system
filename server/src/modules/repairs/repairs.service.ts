import crypto from 'node:crypto';
import {
  QuoteStatus,
  RepairStatus,
  Role,
  WarrantyType,
} from '@prisma/client';
import { prisma } from '../../lib/prisma';
import type { AuthPayload } from '../../middleware/auth.middleware';
import { AppError } from '../../middleware/error.middleware';
import {
  sendRepairQuoteEmail,
  sendRepairReadyEmail,
  sendRepairStatusNotificationEmail,
} from '../../services/email.service';
import { generateRepairReceiptPdf } from '../../services/pdf.service';
import {
  buildRepairTrackingUrl,
  generateQrBuffer,
  generateQrDataUrl,
} from '../../services/qr.service';
import type {
  CreateRepairJobInput,
  CreateRepairQuoteInput,
  DecideRepairQuoteInput,
  IssuePartUsageInput,
  ListRepairJobsQuery,
  UpdateRepairStatusInput,
} from './repairs.schema';

export const ALLOWED_TRANSITIONS: Record<RepairStatus, RepairStatus[]> = {
  [RepairStatus.received]: [RepairStatus.diagnosed],
  [RepairStatus.diagnosed]: [RepairStatus.awaiting_approval],
  [RepairStatus.awaiting_approval]: [
    RepairStatus.approved,
    RepairStatus.rejected,
  ],
  [RepairStatus.approved]: [RepairStatus.repairing],
  [RepairStatus.rejected]: [RepairStatus.ready],
  [RepairStatus.repairing]: [RepairStatus.ready],
  [RepairStatus.ready]: [RepairStatus.delivered],
  [RepairStatus.delivered]: [],
};

const BASIC_JOB_INCLUDE = {
  device: { include: { product: true } },
  customer: true,
  receivedBy: { select: { id: true, fullName: true, email: true } },
  technician: {
    include: { user: { select: { id: true, fullName: true, email: true } } },
  },
  statusLogs: {
    orderBy: { changedAt: 'asc' as const },
    include: { changedBy: { select: { id: true, fullName: true } } },
  },
};

const QUOTE_JOB_INCLUDE = {
  device: { include: { product: true } },
  customer: true,
  technician: {
    include: { user: { select: { id: true, fullName: true } } },
  },
  quotes: { orderBy: { createdAt: 'desc' as const } },
  statusLogs: {
    orderBy: { changedAt: 'asc' as const },
    include: { changedBy: { select: { id: true, fullName: true } } },
  },
};

function formatJobNoPrefix(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `RP-${y}${m}${d}-`;
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

export async function listActiveTechnicians() {
  return prisma.technician.findMany({
    where: { user: { isActive: true } },
    include: {
      user: {
        select: { id: true, fullName: true, email: true, isActive: true },
      },
    },
    orderBy: { id: 'asc' },
  });
}

export async function createRepairJob(
  input: CreateRepairJobInput,
  receivedById: number,
) {
  return prisma.$transaction(async (tx) => {
    const customer = await tx.customer.findUnique({
      where: { id: input.customerId },
    });
    if (!customer) {
      throw new AppError('ไม่พบข้อมูลลูกค้า', 404);
    }

    let resolvedDeviceId: number;

    if (input.deviceId) {
      const device = await tx.device.findUnique({
        where: { id: input.deviceId },
      });
      if (!device) {
        throw new AppError('ไม่พบข้อมูลเครื่อง', 404);
      }
      if (device.status === 'in_stock') {
        throw new AppError('ไม่สามารถรับซ่อมเครื่องที่ยังอยู่ในสต็อกขายได้', 409);
      }
      resolvedDeviceId = device.id;
    } else {
      const imei = input.imei!;
      const existingDevice = await tx.device.findUnique({ where: { imei } });

      if (existingDevice) {
        if (existingDevice.status === 'in_stock') {
          throw new AppError('ไม่สามารถรับซ่อมเครื่องที่ยังอยู่ในสต็อกขายได้', 409);
        }
        resolvedDeviceId = existingDevice.id;
      } else {
        if (!input.modelName) {
          throw new AppError('กรุณาระบุชื่อรุ่นเครื่องสำหรับเครื่องนอกร้าน', 400);
        }
        const createdDevice = await tx.device.create({
          data: {
            imei,
            customerId: input.customerId,
            modelName: input.modelName,
            status: 'external',
          },
        });
        resolvedDeviceId = createdDevice.id;
      }
    }

    if (input.technicianId) {
      const technician = await tx.technician.findUnique({
        where: { id: input.technicianId },
        include: { user: { select: { isActive: true } } },
      });
      if (!technician) {
        throw new AppError('ไม่พบข้อมูลช่างซ่อม', 404);
      }
      if (!technician.user.isActive) {
        throw new AppError('บัญชีช่างซ่อมนี้ถูกระงับการใช้งาน', 400);
      }
    }

    const prefix = formatJobNoPrefix(new Date());
    const latestJob = await tx.repairJob.findFirst({
      where: { jobNo: { startsWith: prefix } },
      orderBy: { jobNo: 'desc' },
      select: { jobNo: true },
    });
    const nextNumber = latestJob
      ? Number(latestJob.jobNo.slice(prefix.length)) + 1
      : 1;
    const jobNo = `${prefix}${String(nextNumber).padStart(4, '0')}`;
    const trackingToken = crypto.randomBytes(16).toString('hex');

    const job = await tx.repairJob.create({
      data: {
        jobNo,
        deviceId: resolvedDeviceId,
        customerId: input.customerId,
        receivedById,
        technicianId: input.technicianId ?? null,
        symptom: input.symptom,
        status: RepairStatus.received,
        trackingToken,
      },
    });

    await tx.repairStatusLog.create({
      data: {
        repairJobId: job.id,
        fromStatus: null,
        toStatus: RepairStatus.received,
        changedById: receivedById,
        note: 'รับเครื่องเข้าระบบ',
      },
    });

    return tx.repairJob.findUniqueOrThrow({
      where: { id: job.id },
      include: BASIC_JOB_INCLUDE,
    });
  });
}

export async function listRepairJobs(
  query: ListRepairJobsQuery,
  currentUser: AuthPayload,
) {
  let technicianFilter = query.technicianId;

  if (query.mine === 'true' && currentUser.role === Role.technician) {
    const tech = await prisma.technician.findUnique({
      where: { userId: currentUser.userId },
    });
    if (!tech) {
      return [];
    }
    technicianFilter = tech.id;
  }

  const keyword = query.search?.trim();

  return prisma.repairJob.findMany({
    where: {
      ...(query.status ? { status: query.status } : {}),
      ...(technicianFilter ? { technicianId: technicianFilter } : {}),
      ...(keyword
        ? {
            OR: [
              { jobNo: { contains: keyword, mode: 'insensitive' } },
              { device: { imei: { contains: keyword, mode: 'insensitive' } } },
              { customer: { name: { contains: keyword, mode: 'insensitive' } } },
              { customer: { phone: { contains: keyword, mode: 'insensitive' } } },
            ],
          }
        : {}),
    },
    include: {
      device: { include: { product: true } },
      customer: { select: { id: true, name: true, phone: true } },
      receivedBy: { select: { id: true, fullName: true } },
      technician: {
        include: { user: { select: { id: true, fullName: true } } },
      },
    },
    orderBy: { receivedAt: 'desc' },
  });
}

export async function getRepairJobById(id: number) {
  const job = await prisma.repairJob.findUnique({
    where: { id },
    include: {
      device: { include: { product: true } },
      customer: true,
      receivedBy: { select: { id: true, fullName: true, email: true } },
      technician: {
        include: { user: { select: { id: true, fullName: true, email: true } } },
      },
      quotes: { orderBy: { createdAt: 'desc' } },
      statusLogs: {
        orderBy: { changedAt: 'asc' },
        include: {
          changedBy: { select: { id: true, fullName: true, role: true } },
        },
      },
      partUsages: {
        orderBy: { issuedAt: 'asc' },
        include: {
          part: true,
          issuedBy: { select: { id: true, fullName: true } },
        },
      },
      warranty: true,
    },
  });

  if (!job) {
    throw new AppError('ไม่พบใบงานซ่อม', 404);
  }

  return job;
}

export async function assignTechnician(
  jobId: number,
  technicianId: number,
  changedById: number,
) {
  return prisma.$transaction(async (tx) => {
    const job = await tx.repairJob.findUnique({ where: { id: jobId } });
    if (!job) {
      throw new AppError('ไม่พบใบงานซ่อม', 404);
    }
    if (job.status === RepairStatus.delivered) {
      throw new AppError('ไม่สามารถเปลี่ยนช่างได้ เนื่องจากส่งมอบเครื่องแล้ว', 409);
    }

    const technician = await tx.technician.findUnique({
      where: { id: technicianId },
      include: { user: { select: { id: true, fullName: true, isActive: true } } },
    });
    if (!technician) {
      throw new AppError('ไม่พบข้อมูลช่างซ่อม', 404);
    }
    if (!technician.user.isActive) {
      throw new AppError('บัญชีช่างซ่อมนี้ถูกระงับการใช้งาน', 400);
    }

    await tx.repairJob.update({
      where: { id: jobId },
      data: { technicianId },
    });

    await tx.repairStatusLog.create({
      data: {
        repairJobId: jobId,
        fromStatus: job.status,
        toStatus: job.status,
        changedById,
        note: `มอบหมายช่าง: ${technician.user.fullName}`,
      },
    });

    return tx.repairJob.findUniqueOrThrow({
      where: { id: jobId },
      include: BASIC_JOB_INCLUDE,
    });
  });
}

export async function createRepairQuote(
  jobId: number,
  input: CreateRepairQuoteInput,
  changedById: number,
) {
  const result = await prisma.$transaction(async (tx) => {
    const job = await tx.repairJob.findUnique({ where: { id: jobId } });
    if (!job) {
      throw new AppError('ไม่พบใบงานซ่อม', 404);
    }

    if (
      job.status !== RepairStatus.diagnosed &&
      job.status !== RepairStatus.awaiting_approval
    ) {
      throw new AppError(
        'สามารถสร้างใบเสนอราคาได้เฉพาะงานที่ตรวจอาการแล้วหรือรออนุมัติเท่านั้น',
        409,
      );
    }

    const quote = await tx.repairQuote.create({
      data: {
        repairJobId: jobId,
        laborFee: input.laborFee,
        partsEstimate: input.partsEstimate,
        status: QuoteStatus.pending,
      },
    });

    const nextStatus = RepairStatus.awaiting_approval;
    if (job.status === RepairStatus.diagnosed || input.diagnosis) {
      await tx.repairJob.update({
        where: { id: jobId },
        data: {
          status: nextStatus,
          ...(input.diagnosis ? { diagnosis: input.diagnosis } : {}),
        },
      });
    }

    await tx.repairStatusLog.create({
      data: {
        repairJobId: jobId,
        fromStatus: job.status,
        toStatus: nextStatus,
        changedById,
        note:
          input.note ??
          (job.status === RepairStatus.diagnosed
            ? 'ส่งใบเสนอราคาให้ลูกค้า'
            : 'ออกใบเสนอราคาฉบับแก้ไข'),
      },
    });

    const updatedJob = await tx.repairJob.findUniqueOrThrow({
      where: { id: jobId },
      include: QUOTE_JOB_INCLUDE,
    });

    return { quote, job: updatedJob };
  });

  if (result.job.customer?.email) {
    void sendRepairQuoteEmail({
      to: result.job.customer.email,
      customerName: result.job.customer.name,
      jobNo: result.job.jobNo,
      laborFee: result.quote.laborFee,
      partsEstimate: result.quote.partsEstimate,
      trackingUrl: buildRepairTrackingUrl(result.job.trackingToken),
    }).catch((err) => console.warn('[Email warning]', err));
  }

  return result;
}

export async function decideRepairQuote(
  jobId: number,
  quoteId: number,
  input: DecideRepairQuoteInput,
  changedById: number,
) {
  return prisma.$transaction(async (tx) => {
    const job = await tx.repairJob.findUnique({ where: { id: jobId } });
    if (!job) {
      throw new AppError('ไม่พบใบงานซ่อม', 404);
    }

    if (job.status !== RepairStatus.awaiting_approval) {
      throw new AppError('ใบงานนี้ไม่ได้อยู่ในสถานะรอลูกค้าอนุมัติ', 409);
    }

    const quote = await tx.repairQuote.findFirst({
      where: { id: quoteId, repairJobId: jobId },
    });
    if (!quote) {
      throw new AppError('ไม่พบใบเสนอราคา', 404);
    }

    if (quote.status !== QuoteStatus.pending) {
      throw new AppError('ใบเสนอราคานี้ถูกตัดสินใจไปแล้ว', 409);
    }

    const now = new Date();
    const quoteStatus =
      input.decision === 'approved'
        ? QuoteStatus.approved
        : QuoteStatus.rejected;
    const nextJobStatus =
      input.decision === 'approved'
        ? RepairStatus.approved
        : RepairStatus.rejected;

    const updatedQuote = await tx.repairQuote.update({
      where: { id: quoteId },
      data: { status: quoteStatus, decidedAt: now },
    });

    await tx.repairJob.update({
      where: { id: jobId },
      data: { status: nextJobStatus },
    });

    await tx.repairStatusLog.create({
      data: {
        repairJobId: jobId,
        fromStatus: RepairStatus.awaiting_approval,
        toStatus: nextJobStatus,
        changedById,
        note:
          input.note ??
          (input.decision === 'approved'
            ? 'ลูกค้าอนุมัติใบเสนอราคา'
            : 'ลูกค้าปฏิเสธใบเสนอราคา'),
      },
    });

    const updatedJob = await tx.repairJob.findUniqueOrThrow({
      where: { id: jobId },
      include: QUOTE_JOB_INCLUDE,
    });

    return { quote: updatedQuote, job: updatedJob };
  });
}

export async function updateRepairStatus(
  jobId: number,
  input: UpdateRepairStatusInput,
  changedById: number,
) {
  const updatedJob = await prisma.$transaction(async (tx) => {
    const job = await tx.repairJob.findUnique({
      where: { id: jobId },
      include: {
        statusLogs: { select: { toStatus: true } },
        warranty: true,
      },
    });
    if (!job) {
      throw new AppError('ไม่พบใบงานซ่อม', 404);
    }

    const allowedNext = ALLOWED_TRANSITIONS[job.status];
    if (!allowedNext.includes(input.status)) {
      throw new AppError(
        `ไม่สามารถเปลี่ยนสถานะจาก ${job.status} เป็น ${input.status} ได้`,
        409,
      );
    }

    if (
      input.status === RepairStatus.diagnosed &&
      !input.diagnosis &&
      !job.diagnosis
    ) {
      throw new AppError('กรุณาระบุผลการตรวจอาการ (diagnosis)', 400);
    }

    const now = new Date();
    await tx.repairJob.update({
      where: { id: jobId },
      data: {
        status: input.status,
        ...(input.diagnosis ? { diagnosis: input.diagnosis } : {}),
        ...(input.status === RepairStatus.ready ? { notifiedAt: now } : {}),
        ...(input.status === RepairStatus.delivered ? { deliveredAt: now } : {}),
      },
    });

    await tx.repairStatusLog.create({
      data: {
        repairJobId: jobId,
        fromStatus: job.status,
        toStatus: input.status,
        changedById,
        note: input.note ?? null,
      },
    });

    const wasRepaired = job.statusLogs.some(
      (log) => log.toStatus === RepairStatus.repairing,
    );
    const warrantyDays = input.warrantyDays ?? 90;
    if (
      input.status === RepairStatus.delivered &&
      wasRepaired &&
      !job.warranty &&
      warrantyDays > 0
    ) {
      await tx.warranty.create({
        data: {
          deviceId: job.deviceId,
          type: WarrantyType.repair,
          repairJobId: job.id,
          startDate: now,
          endDate: addDays(now, warrantyDays),
        },
      });
    }

    return tx.repairJob.findUniqueOrThrow({
      where: { id: jobId },
      include: {
        device: { include: { product: true } },
        customer: true,
        receivedBy: { select: { id: true, fullName: true, email: true } },
        technician: {
          include: { user: { select: { id: true, fullName: true, email: true } } },
        },
        quotes: { orderBy: { createdAt: 'desc' } },
        statusLogs: {
          orderBy: { changedAt: 'asc' },
          include: {
            changedBy: { select: { id: true, fullName: true, role: true } },
          },
        },
        partUsages: {
          orderBy: { issuedAt: 'asc' },
          include: {
            part: true,
            issuedBy: { select: { id: true, fullName: true } },
          },
        },
        warranty: true,
      },
    });
  });

  if (input.status === RepairStatus.ready && updatedJob.customer?.email) {
    void sendRepairReadyEmail({
      to: updatedJob.customer.email,
      customerName: updatedJob.customer.name,
      jobNo: updatedJob.jobNo,
      trackingUrl: buildRepairTrackingUrl(updatedJob.trackingToken),
    }).catch((err) => console.warn('[Email warning]', err));
  }

  return updatedJob;
}

export async function issuePartUsage(
  jobId: number,
  input: IssuePartUsageInput,
  issuedById: number,
) {
  return prisma.$transaction(async (tx) => {
    const job = await tx.repairJob.findUnique({ where: { id: jobId } });
    if (!job) {
      throw new AppError('ไม่พบใบงานซ่อม', 404);
    }

    if (
      job.status !== RepairStatus.approved &&
      job.status !== RepairStatus.repairing
    ) {
      throw new AppError(
        'สามารถเบิกอะไหล่ได้เฉพาะงานที่อนุมัติซ่อมหรือกำลังซ่อมเท่านั้น',
        409,
      );
    }

    const part = await tx.part.findUnique({ where: { id: input.partId } });
    if (!part) {
      throw new AppError('ไม่พบอะไหล่ที่ต้องการเบิก', 404);
    }

    const decremented = await tx.part.updateMany({
      where: {
        id: input.partId,
        stockQty: { gte: input.qty },
      },
      data: {
        stockQty: { decrement: input.qty },
      },
    });
    if (decremented.count === 0) {
      throw new AppError('อะไหล่ในคลังไม่เพียงพอ', 409);
    }

    return tx.partUsage.create({
      data: {
        repairJobId: jobId,
        partId: input.partId,
        qty: input.qty,
        unitPrice: part.unitPrice,
        issuedById,
      },
      include: {
        part: true,
        issuedBy: { select: { id: true, fullName: true } },
      },
    });
  });
}

export async function trackRepairJobByToken(token: string) {
  const cleaned = token.trim();
  if (!cleaned) {
    throw new AppError('รหัสติดตามไม่ถูกต้อง', 400);
  }

  const job = await prisma.repairJob.findUnique({
    where: { trackingToken: cleaned },
    select: {
      jobNo: true,
      trackingToken: true,
      status: true,
      symptom: true,
      diagnosis: true,
      receivedAt: true,
      notifiedAt: true,
      deliveredAt: true,
      device: {
        select: {
          modelName: true,
          product: {
            select: { brand: true, model: true },
          },
        },
      },
      quotes: {
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          laborFee: true,
          partsEstimate: true,
          status: true,
          createdAt: true,
          decidedAt: true,
        },
      },
      statusLogs: {
        orderBy: { changedAt: 'asc' },
        select: {
          fromStatus: true,
          toStatus: true,
          note: true,
          changedAt: true,
        },
      },
      warranty: {
        select: {
          type: true,
          startDate: true,
          endDate: true,
        },
      },
    },
  });

  if (!job) {
    throw new AppError('ไม่พบข้อมูลงานซ่อมสำหรับรหัสติดตามนี้', 404);
  }

  return job;
}

export async function getRepairQrData(jobId: number) {
  const job = await getRepairJobById(jobId);
  const trackingUrl = buildRepairTrackingUrl(job.trackingToken);
  const qrDataUrl = await generateQrDataUrl(trackingUrl);

  return {
    jobNo: job.jobNo,
    trackingToken: job.trackingToken,
    trackingUrl,
    qrDataUrl,
  };
}

export async function getRepairReceiptPdf(jobId: number) {
  const job = await getRepairJobById(jobId);
  const trackingUrl = buildRepairTrackingUrl(job.trackingToken);
  const qrBuffer = await generateQrBuffer(trackingUrl);
  const buffer = await generateRepairReceiptPdf(
    { ...job, trackingUrl },
    qrBuffer,
  );

  return {
    filename: `${job.jobNo}.pdf`,
    buffer,
  };
}

export async function notifyRepairCustomer(jobId: number) {
  const job = await getRepairJobById(jobId);
  if (!job.customer?.email) {
    throw new AppError('ลูกค้ารายนี้ไม่มีอีเมลในระบบ', 400);
  }

  const emailResult = await sendRepairStatusNotificationEmail({
    to: job.customer.email,
    customerName: job.customer.name,
    jobNo: job.jobNo,
    status: job.status,
    trackingUrl: buildRepairTrackingUrl(job.trackingToken),
  });

  return {
    to: job.customer.email,
    ...emailResult,
  };
}

export async function listCustomerRepairJobs(userId: number) {
  const customer = await prisma.customer.findUnique({
    where: { userId },
  });
  if (!customer) {
    return [];
  }

  return prisma.repairJob.findMany({
    where: { customerId: customer.id },
    include: {
      ...QUOTE_JOB_INCLUDE,
      warranty: true,
      partUsages: {
        include: { part: true },
        orderBy: { issuedAt: 'asc' },
      },
    },
    orderBy: { receivedAt: 'desc' },
  });
}

async function assertCustomerOwnsRepairJob(jobId: number, userId: number) {
  const job = await prisma.repairJob.findUnique({
    where: { id: jobId },
    include: { customer: true },
  });
  if (!job) {
    throw new AppError('ไม่พบใบงานซ่อม', 404);
  }
  if (job.customer.userId !== userId) {
    throw new AppError('ไม่มีสิทธิ์เข้าถึงใบงานซ่อมนี้', 403);
  }
  return job;
}

export async function decideCustomerRepairQuote(
  jobId: number,
  quoteId: number,
  input: DecideRepairQuoteInput,
  userId: number,
) {
  await assertCustomerOwnsRepairJob(jobId, userId);
  return decideRepairQuote(jobId, quoteId, input, userId);
}

export async function getCustomerRepairReceiptPdf(
  jobId: number,
  userId: number,
) {
  await assertCustomerOwnsRepairJob(jobId, userId);
  return getRepairReceiptPdf(jobId);
}
