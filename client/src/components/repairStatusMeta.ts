import type { RepairStatus } from '../types';

export const REPAIR_STATUS_META: Record<
  RepairStatus,
  {
    label: string;
    badgeClass: string;
    dotClass: string;
    hexColor: string;
    columnAccent: string;
  }
> = {
  received: {
    label: 'รับเครื่องแล้ว',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    dotClass: 'bg-slate-500',
    hexColor: '#64748B',
    columnAccent: 'border-t-slate-400',
  },
  diagnosed: {
    label: 'ตรวจอาการแล้ว',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    dotClass: 'bg-sky-500',
    hexColor: '#0EA5E9',
    columnAccent: 'border-t-sky-500',
  },
  awaiting_approval: {
    label: 'รอลูกค้าอนุมัติ',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500',
    hexColor: '#F59E0B',
    columnAccent: 'border-t-amber-500',
  },
  approved: {
    label: 'อนุมัติซ่อม',
    badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    dotClass: 'bg-cyan-500',
    hexColor: '#06B6D4',
    columnAccent: 'border-t-cyan-500',
  },
  rejected: {
    label: 'ลูกค้าปฏิเสธ',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
    hexColor: '#F43F5E',
    columnAccent: 'border-t-rose-500',
  },
  repairing: {
    label: 'กำลังซ่อม',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
    dotClass: 'bg-violet-500',
    hexColor: '#8B5CF6',
    columnAccent: 'border-t-violet-600',
  },
  ready: {
    label: 'พร้อมรับเครื่อง',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
    hexColor: '#10B981',
    columnAccent: 'border-t-emerald-500',
  },
  delivered: {
    label: 'ส่งมอบแล้ว',
    badgeClass: 'bg-green-100 text-green-800 border-green-300',
    dotClass: 'bg-green-700',
    hexColor: '#059669',
    columnAccent: 'border-t-green-600',
  },
};
