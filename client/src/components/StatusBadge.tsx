import type { DeviceStatus, QuoteStatus, RepairStatus } from '../types';
import { REPAIR_STATUS_META } from './repairStatusMeta';

const DEVICE_STATUS_CONFIG: Record<
  DeviceStatus,
  { label: string; className: string; dotClass: string }
> = {
  in_stock: {
    label: 'พร้อมขาย',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  sold: {
    label: 'ขายแล้ว',
    className: 'bg-blue-50 text-blue-700 border-blue-200',
    dotClass: 'bg-blue-500',
  },
  external: {
    label: 'เครื่องนอกร้าน',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500',
  },
};

export function DeviceStatusBadge({ status }: { status: DeviceStatus }) {
  const cfg = DEVICE_STATUS_CONFIG[status] ?? {
    label: status,
    className: 'bg-slate-100 text-slate-700 border-slate-200',
    dotClass: 'bg-slate-500',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`} />
      {cfg.label}
    </span>
  );
}

const PAYMENT_CONFIG: Record<
  string,
  { label: string; className: string; dotClass: string }
> = {
  cash: {
    label: 'เงินสด',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  transfer: {
    label: 'โอน/QR',
    className: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dotClass: 'bg-indigo-500',
  },
  card: {
    label: 'บัตรเครดิต',
    className: 'bg-purple-50 text-purple-700 border-purple-200',
    dotClass: 'bg-purple-500',
  },
};

export function PaymentMethodBadge({ method }: { method: string }) {
  const cfg = PAYMENT_CONFIG[method] ?? {
    label: method,
    className: 'bg-slate-100 text-slate-700 border-slate-200',
    dotClass: 'bg-slate-500',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`} />
      {cfg.label}
    </span>
  );
}

export function RepairStatusBadge({ status }: { status: RepairStatus }) {
  const cfg = REPAIR_STATUS_META[status] ?? {
    label: status,
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    dotClass: 'bg-slate-500',
    hexColor: '#64748B',
    columnAccent: 'border-t-slate-400',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.badgeClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`} />
      {cfg.label}
    </span>
  );
}

const QUOTE_STATUS_CONFIG: Record<
  QuoteStatus,
  { label: string; className: string; dotClass: string }
> = {
  pending: {
    label: 'รออนุมัติ',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  approved: {
    label: 'อนุมัติแล้ว',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  rejected: {
    label: 'ปฏิเสธ',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
  },
};

export function QuoteStatusBadge({ status }: { status: QuoteStatus }) {
  const cfg = QUOTE_STATUS_CONFIG[status] ?? {
    label: status,
    className: 'bg-slate-100 text-slate-700 border-slate-200',
    dotClass: 'bg-slate-500',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`} />
      {cfg.label}
    </span>
  );
}
