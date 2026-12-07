import type { UserRole } from './index';
import type { Part, RepairStatus } from './repairs';

export interface ManagedUser {
  id: number;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  technician?: {
    id: number;
    specialty: string | null;
  } | null;
  customer?: {
    id: number;
    name: string;
    phone: string;
  } | null;
}

export interface CreateUserPayload {
  email: string;
  password: string;
  fullName: string;
  role: UserRole;
  specialty?: string;
  phone?: string;
}

export interface UpdateUserPayload {
  fullName?: string;
  role?: UserRole;
  isActive?: boolean;
  password?: string;
  specialty?: string;
}

export interface DashboardSummary {
  sales: {
    todayRevenue: number;
    todayCount: number;
    monthRevenue: number;
    monthCount: number;
    totalRevenue: number;
    totalCount: number;
  };
  devices: {
    total: number;
    inStock: number;
    sold: number;
    external: number;
  };
  repairs: {
    total: number;
    activeCount: number;
    countsByStatus: Record<RepairStatus, number>;
    recentJobs: Array<{
      id: number;
      jobNo: string;
      status: RepairStatus;
      symptom: string;
      receivedAt: string;
      customer: { name: string };
      device: {
        modelName: string | null;
        product: { brand: string; model: string } | null;
      };
      technician: {
        user: { fullName: string };
      } | null;
    }>;
  };
  parts: {
    totalParts: number;
    lowStockCount: number;
    lowStockItems: Part[];
  };
  recentSales: Array<{
    id: number;
    saleNo: string;
    total: string | number;
    paymentMethod: string;
    soldAt: string;
    customer: { name: string };
    device: {
      imei: string;
      modelName: string | null;
      product: { brand: string; model: string } | null;
    };
  }>;
}

export interface RevenueReport {
  range: {
    from: string | null;
    to: string | null;
  };
  summary: {
    salesRevenue: number;
    salesCount: number;
    repairLaborRevenue: number;
    repairPartsRevenue: number;
    repairRevenue: number;
    issuedPartsTotal: number;
    repairCompletedCount: number;
    grandTotalRevenue: number;
  };
  salesByPaymentMethod: Array<{
    method: string;
    count: number;
    total: number;
  }>;
  dailyBreakdown: Array<{
    date: string;
    salesRevenue: number;
    repairRevenue: number;
    totalRevenue: number;
  }>;
  technicianSummary: Array<{
    technicianId: number;
    technicianName: string;
    completedJobs: number;
    totalRevenue: number;
  }>;
  sales: Array<{
    id: number;
    saleNo: string;
    soldAt: string;
    paymentMethod: string;
    total: number;
    customerName: string;
    soldByName: string;
    deviceLabel: string;
    imei: string;
  }>;
  completedRepairs: Array<{
    id: number;
    jobNo: string;
    deliveredAt: string | null;
    customerName: string;
    technicianName: string;
    deviceLabel: string;
    laborFee: number;
    partsCharge: number;
    actualPartsCost: number;
    totalRevenue: number;
  }>;
}
