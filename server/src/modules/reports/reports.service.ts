import { DeviceStatus, QuoteStatus, RepairStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../middleware/error.middleware';
import type { RevenueReportQuery } from './reports.schema';

function toDateKey(value: Date | string): string {
  const date = new Date(value);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function getDashboardSummary() {
  const [salesList, devicesList, repairsList, partsList] = await Promise.all([
    prisma.sale.findMany({
      orderBy: { soldAt: 'desc' },
      select: {
        id: true,
        saleNo: true,
        total: true,
        paymentMethod: true,
        soldAt: true,
        customer: { select: { name: true } },
        device: {
          select: {
            imei: true,
            modelName: true,
            product: { select: { brand: true, model: true } },
          },
        },
      },
    }),
    prisma.device.findMany({
      select: { status: true },
    }),
    prisma.repairJob.findMany({
      orderBy: { receivedAt: 'desc' },
      select: {
        id: true,
        jobNo: true,
        status: true,
        symptom: true,
        receivedAt: true,
        customer: { select: { name: true } },
        device: {
          select: {
            modelName: true,
            product: { select: { brand: true, model: true } },
          },
        },
        technician: {
          select: {
            user: { select: { fullName: true } },
          },
        },
      },
    }),
    prisma.part.findMany({
      orderBy: { stockQty: 'asc' },
      select: {
        id: true,
        partNo: true,
        name: true,
        stockQty: true,
        minQty: true,
        unitPrice: true,
      },
    }),
  ]);

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  let todayRevenue = 0;
  let todayCount = 0;
  let monthRevenue = 0;
  let monthCount = 0;
  let totalRevenue = 0;

  for (const sale of salesList) {
    const amount = Number(sale.total);
    const soldAt = new Date(sale.soldAt);
    totalRevenue += amount;

    if (soldAt >= monthStart) {
      monthRevenue += amount;
      monthCount += 1;
    }
    if (soldAt >= todayStart) {
      todayRevenue += amount;
      todayCount += 1;
    }
  }

  let inStock = 0;
  let sold = 0;
  let external = 0;
  for (const device of devicesList) {
    if (device.status === DeviceStatus.in_stock) inStock += 1;
    else if (device.status === DeviceStatus.sold) sold += 1;
    else if (device.status === DeviceStatus.external) external += 1;
  }

  const countsByStatus: Record<RepairStatus, number> = {
    [RepairStatus.received]: 0,
    [RepairStatus.diagnosed]: 0,
    [RepairStatus.awaiting_approval]: 0,
    [RepairStatus.approved]: 0,
    [RepairStatus.rejected]: 0,
    [RepairStatus.repairing]: 0,
    [RepairStatus.ready]: 0,
    [RepairStatus.delivered]: 0,
  };

  let activeCount = 0;
  for (const job of repairsList) {
    countsByStatus[job.status] = (countsByStatus[job.status] ?? 0) + 1;
    if (job.status !== RepairStatus.delivered) {
      activeCount += 1;
    }
  }

  const lowStockAll = partsList.filter((part) => part.stockQty <= part.minQty);

  return {
    sales: {
      todayRevenue,
      todayCount,
      monthRevenue,
      monthCount,
      totalRevenue,
      totalCount: salesList.length,
    },
    devices: {
      total: devicesList.length,
      inStock,
      sold,
      external,
    },
    repairs: {
      total: repairsList.length,
      activeCount,
      countsByStatus,
      recentJobs: repairsList.slice(0, 5),
    },
    parts: {
      totalParts: partsList.length,
      lowStockCount: lowStockAll.length,
      lowStockItems: lowStockAll.slice(0, 5),
    },
    recentSales: salesList.slice(0, 5),
  };
}

export async function getRevenueReport(query: RevenueReportQuery) {
  let startDate: Date | undefined;
  let endDate: Date | undefined;

  if (query.from) {
    startDate = new Date(`${query.from}T00:00:00.000`);
    if (Number.isNaN(startDate.getTime())) {
      throw new AppError('วันที่เริ่มต้นไม่ถูกต้อง', 400);
    }
  }

  if (query.to) {
    endDate = new Date(`${query.to}T23:59:59.999`);
    if (Number.isNaN(endDate.getTime())) {
      throw new AppError('วันที่สิ้นสุดไม่ถูกต้อง', 400);
    }
  }

  if (startDate && endDate && startDate > endDate) {
    throw new AppError('วันที่เริ่มต้นต้องไม่มากกว่าวันที่สิ้นสุด', 400);
  }

  const dateRangeFilter =
    startDate || endDate
      ? {
          ...(startDate ? { gte: startDate } : {}),
          ...(endDate ? { lte: endDate } : {}),
        }
      : undefined;

  const [salesRecords, repairRecords] = await Promise.all([
    prisma.sale.findMany({
      where: dateRangeFilter ? { soldAt: dateRangeFilter } : undefined,
      orderBy: { soldAt: 'desc' },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        soldBy: { select: { id: true, fullName: true } },
        device: {
          select: {
            imei: true,
            modelName: true,
            product: { select: { brand: true, model: true } },
          },
        },
      },
    }),
    prisma.repairJob.findMany({
      where: {
        status: RepairStatus.delivered,
        ...(dateRangeFilter ? { deliveredAt: dateRangeFilter } : {}),
      },
      orderBy: { deliveredAt: 'desc' },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        device: {
          select: {
            imei: true,
            modelName: true,
            product: { select: { brand: true, model: true } },
          },
        },
        technician: {
          include: {
            user: { select: { id: true, fullName: true } },
          },
        },
        quotes: { orderBy: { createdAt: 'desc' } },
        partUsages: true,
      },
    }),
  ]);

  let salesRevenue = 0;
  const paymentMap = new Map<string, { method: string; count: number; total: number }>();
  const dailyMap = new Map<
    string,
    { date: string; salesRevenue: number; repairRevenue: number; totalRevenue: number }
  >();

  function ensureDailyEntry(dateKey: string) {
    let entry = dailyMap.get(dateKey);
    if (!entry) {
      entry = { date: dateKey, salesRevenue: 0, repairRevenue: 0, totalRevenue: 0 };
      dailyMap.set(dateKey, entry);
    }
    return entry;
  }

  const salesSummary = salesRecords.map((sale) => {
    const amount = Number(sale.total);
    salesRevenue += amount;

    const method = sale.paymentMethod;
    const payEntry = paymentMap.get(method) ?? { method, count: 0, total: 0 };
    payEntry.count += 1;
    payEntry.total += amount;
    paymentMap.set(method, payEntry);

    const dateKey = toDateKey(sale.soldAt);
    const day = ensureDailyEntry(dateKey);
    day.salesRevenue += amount;
    day.totalRevenue += amount;

    return {
      id: sale.id,
      saleNo: sale.saleNo,
      soldAt: sale.soldAt,
      paymentMethod: sale.paymentMethod,
      total: amount,
      customerName: sale.customer.name,
      soldByName: sale.soldBy.fullName,
      deviceLabel: sale.device.product
        ? `${sale.device.product.brand} ${sale.device.product.model}`
        : sale.device.modelName || sale.device.imei,
      imei: sale.device.imei,
    };
  });

  let repairLaborRevenue = 0;
  let repairPartsRevenue = 0;
  let issuedPartsTotal = 0;

  const techMap = new Map<
    number,
    { technicianId: number; technicianName: string; completedJobs: number; totalRevenue: number }
  >();

  const completedRepairs = repairRecords.map((job) => {
    const approvedQuote =
      job.quotes.find((q) => q.status === QuoteStatus.approved) ?? null;
    const laborFee = approvedQuote ? Number(approvedQuote.laborFee) : 0;
    const quotePartsEstimate = approvedQuote
      ? Number(approvedQuote.partsEstimate)
      : 0;
    const actualPartsCost = job.partUsages.reduce(
      (sum, usage) => sum + Number(usage.unitPrice) * usage.qty,
      0,
    );
    const partsCharge = actualPartsCost > 0 ? actualPartsCost : quotePartsEstimate;
    const jobRevenue = laborFee + partsCharge;

    repairLaborRevenue += laborFee;
    repairPartsRevenue += partsCharge;
    issuedPartsTotal += actualPartsCost;

    const dateRef = job.deliveredAt ?? job.receivedAt;
    const dateKey = toDateKey(dateRef);
    const day = ensureDailyEntry(dateKey);
    day.repairRevenue += jobRevenue;
    day.totalRevenue += jobRevenue;

    if (job.technician) {
      const techId = job.technician.id;
      const techEntry = techMap.get(techId) ?? {
        technicianId: techId,
        technicianName: job.technician.user.fullName,
        completedJobs: 0,
        totalRevenue: 0,
      };
      techEntry.completedJobs += 1;
      techEntry.totalRevenue += jobRevenue;
      techMap.set(techId, techEntry);
    }

    return {
      id: job.id,
      jobNo: job.jobNo,
      deliveredAt: job.deliveredAt,
      customerName: job.customer.name,
      technicianName: job.technician?.user.fullName ?? 'ไม่ระบุช่าง',
      deviceLabel: job.device.product
        ? `${job.device.product.brand} ${job.device.product.model}`
        : job.device.modelName || job.device.imei,
      laborFee,
      partsCharge,
      actualPartsCost,
      totalRevenue: jobRevenue,
    };
  });

  const repairRevenue = repairLaborRevenue + repairPartsRevenue;
  const grandTotalRevenue = salesRevenue + repairRevenue;

  const dailyBreakdown = Array.from(dailyMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date),
  );

  const technicianSummary = Array.from(techMap.values()).sort(
    (a, b) => b.totalRevenue - a.totalRevenue,
  );

  const salesByPaymentMethod = Array.from(paymentMap.values());

  return {
    range: {
      from: query.from ?? null,
      to: query.to ?? null,
    },
    summary: {
      salesRevenue,
      salesCount: salesRecords.length,
      repairLaborRevenue,
      repairPartsRevenue,
      repairRevenue,
      issuedPartsTotal,
      repairCompletedCount: repairRecords.length,
      grandTotalRevenue,
    },
    salesByPaymentMethod,
    dailyBreakdown,
    technicianSummary,
    sales: salesSummary,
    completedRepairs,
  };
}
