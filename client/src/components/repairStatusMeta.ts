import type { RepairStatus } from '../types';

export const REPAIR_STATUS_META: Record<
  RepairStatus,
  { label: string; badgeClass: string; columnAccent: string }
> = {
  received: {
    label: 'รับเครื่องแล้ว',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    columnAccent: 'border-t-slate-400',
  },
  diagnosed: {
    label: 'ตรวจอาการแล้ว',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    columnAccent: 'border-t-indigo-500',
  },
  awaiting_approval: {
    label: 'รอลูกค้าอนุมัติ',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    columnAccent: 'border-t-amber-500',
  },
  approved: {
    label: 'อนุมัติซ่อม',
    badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    columnAccent: 'border-t-cyan-500',
  },
  rejected: {
    label: 'ลูกค้าปฏิเสธ',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    columnAccent: 'border-t-rose-500',
  },
  repairing: {
    label: 'กำลังซ่อม',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    columnAccent: 'border-t-sky-600',
  },
  ready: {
    label: 'พร้อมรับเครื่อง',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    columnAccent: 'border-t-emerald-500',
  },
  delivered: {
    label: 'ส่งมอบแล้ว',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    columnAccent: 'border-t-teal-600',
  },
};
