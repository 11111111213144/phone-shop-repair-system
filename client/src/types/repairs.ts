import type { Customer, Device, Warranty, WarrantyType } from './sales';

export const REPAIR_STATUS = {
  RECEIVED: 'received',
  DIAGNOSED: 'diagnosed',
  AWAITING_APPROVAL: 'awaiting_approval',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  REPAIRING: 'repairing',
  READY: 'ready',
  DELIVERED: 'delivered',
} as const;

export type RepairStatus = (typeof REPAIR_STATUS)[keyof typeof REPAIR_STATUS];

export const REPAIR_STATUS_ORDER: RepairStatus[] = [
  REPAIR_STATUS.RECEIVED,
  REPAIR_STATUS.DIAGNOSED,
  REPAIR_STATUS.AWAITING_APPROVAL,
  REPAIR_STATUS.APPROVED,
  REPAIR_STATUS.REJECTED,
  REPAIR_STATUS.REPAIRING,
  REPAIR_STATUS.READY,
  REPAIR_STATUS.DELIVERED,
];

export const QUOTE_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
} as const;

export type QuoteStatus = (typeof QUOTE_STATUS)[keyof typeof QUOTE_STATUS];

export interface Part {
  id: number;
  partNo: string;
  name: string;
  stockQty: number;
  minQty: number;
  unitPrice: string | number;
  isLowStock?: boolean;
}

export interface Technician {
  id: number;
  userId: number;
  specialty: string | null;
  user: {
    id: number;
    fullName: string;
    email?: string;
    isActive?: boolean;
  };
}

export interface RepairQuote {
  id: number;
  repairJobId?: number;
  laborFee: string | number;
  partsEstimate: string | number;
  status: QuoteStatus;
  createdAt: string;
  decidedAt: string | null;
}

export interface RepairStatusLog {
  id?: number;
  repairJobId?: number;
  fromStatus: RepairStatus | null;
  toStatus: RepairStatus;
  changedById?: number;
  changedBy?: {
    id: number;
    fullName: string;
    role?: string;
  };
  note: string | null;
  changedAt: string;
}

export interface PartUsage {
  id: number;
  repairJobId: number;
  partId: number;
  qty: number;
  unitPrice: string | number;
  issuedById: number;
  issuedAt: string;
  part: Part;
  issuedBy?: {
    id: number;
    fullName: string;
  };
}

export interface RepairJob {
  id: number;
  jobNo: string;
  deviceId: number;
  customerId: number;
  receivedById: number;
  technicianId: number | null;
  symptom: string;
  diagnosis: string | null;
  status: RepairStatus;
  trackingToken: string;
  receivedAt: string;
  notifiedAt: string | null;
  deliveredAt: string | null;
  device: Device;
  customer: Pick<Customer, 'id' | 'name' | 'phone'> & {
    email?: string | null;
  };
  receivedBy?: {
    id: number;
    fullName: string;
    email?: string;
  };
  technician?: Technician | null;
  quotes?: RepairQuote[];
  statusLogs?: RepairStatusLog[];
  partUsages?: PartUsage[];
  warranty?: Warranty | null;
}

export interface PublicRepairTrack {
  jobNo: string;
  trackingToken: string;
  status: RepairStatus;
  symptom: string;
  diagnosis: string | null;
  receivedAt: string;
  notifiedAt: string | null;
  deliveredAt: string | null;
  device: {
    modelName: string | null;
    product: {
      brand: string;
      model: string;
    } | null;
  };
  quotes: RepairQuote[];
  statusLogs: RepairStatusLog[];
  warranty: {
    type: WarrantyType;
    startDate: string;
    endDate: string;
  } | null;
}

export interface CreatePartPayload {
  partNo: string;
  name: string;
  stockQty: number;
  minQty: number;
  unitPrice: number;
}

export interface UpdatePartPayload {
  name?: string;
  minQty?: number;
  unitPrice?: number;
  stockQty?: number;
  adjustQty?: number;
}

export interface CreateRepairJobPayload {
  customerId: number;
  deviceId?: number;
  imei?: string;
  modelName?: string;
  symptom: string;
  technicianId?: number;
}

export interface CreateRepairQuotePayload {
  laborFee: number;
  partsEstimate: number;
  diagnosis?: string;
  note?: string;
}

export interface DecideRepairQuotePayload {
  decision: 'approved' | 'rejected';
  note?: string;
}

export interface UpdateRepairStatusPayload {
  status: RepairStatus;
  diagnosis?: string;
  note?: string;
  warrantyDays?: number;
}

export interface IssuePartUsagePayload {
  partId: number;
  qty: number;
}
