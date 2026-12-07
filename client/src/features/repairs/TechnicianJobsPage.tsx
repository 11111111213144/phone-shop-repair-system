import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  listRepairJobsApi,
  listTechniciansApi,
  updateRepairStatusApi,
} from '../../api/repairs.api';
import { formatDateTime } from '../../components/formatters';
import { RepairStatusBadge } from '../../components/StatusBadge';
import {
  REPAIR_STATUS,
  USER_ROLES,
  type RepairJob,
  type RepairStatus,
  type Technician,
} from '../../types';
import { useAuth } from '../auth';

const STATUS_TABS: Array<{ value: '' | RepairStatus; label: string }> = [
  { value: '', label: 'ทั้งหมด' },
  { value: REPAIR_STATUS.RECEIVED, label: 'รอตรวจอาการ' },
  { value: REPAIR_STATUS.DIAGNOSED, label: 'ตรวจแล้ว' },
  { value: REPAIR_STATUS.AWAITING_APPROVAL, label: 'รออนุมัติ' },
  { value: REPAIR_STATUS.APPROVED, label: 'อนุมัติซ่อม' },
  { value: REPAIR_STATUS.REPAIRING, label: 'กำลังซ่อม' },
  { value: REPAIR_STATUS.READY, label: 'พร้อมรับ' },
  { value: REPAIR_STATUS.DELIVERED, label: 'ส่งมอบแล้ว' },
];

export function TechnicianJobsPage() {
  const { user } = useAuth();
  const isTechnician = user?.role === USER_ROLES.TECHNICIAN;

  const [jobs, setJobs] = useState<RepairJob[]>([]);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [selectedTechId, setSelectedTechId] = useState<number | ''>('');
  const [statusFilter, setStatusFilter] = useState<'' | RepairStatus>('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingJobId, setUpdatingJobId] = useState<number | null>(null);

  const refreshJobs = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [jobsRes, techRes] = await Promise.all([
        listRepairJobsApi(isTechnician ? { mine: true } : undefined),
        isTechnician ? Promise.resolve({ data: [] as Technician[] }) : listTechniciansApi(),
      ]);
      setJobs(jobsRes.data ?? []);
      setTechnicians(techRes.data ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'ไม่สามารถโหลดงานซ่อมได้',
      );
    } finally {
      setIsLoading(false);
    }
  }, [isTechnician]);

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      listRepairJobsApi(isTechnician ? { mine: true } : undefined),
      isTechnician ? Promise.resolve({ data: [] as Technician[] }) : listTechniciansApi(),
    ])
      .then(([jobsRes, techRes]) => {
        if (cancelled) return;
        setJobs(jobsRes.data ?? []);
        setTechnicians(techRes.data ?? []);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : 'ไม่สามารถโหลดงานซ่อมได้',
        );
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isTechnician]);

  const scopedJobs = useMemo(() => {
    if (isTechnician || !selectedTechId) return jobs;
    return jobs.filter((job) => job.technicianId === selectedTechId);
  }, [jobs, isTechnician, selectedTechId]);

  const summary = useMemo(() => {
    return {
      waitingDiagnosis: scopedJobs.filter(
        (j) => j.status === REPAIR_STATUS.RECEIVED,
      ).length,
      inProgress: scopedJobs.filter(
        (j) =>
          j.status === REPAIR_STATUS.DIAGNOSED ||
          j.status === REPAIR_STATUS.APPROVED ||
          j.status === REPAIR_STATUS.REPAIRING,
      ).length,
      completed: scopedJobs.filter(
        (j) =>
          j.status === REPAIR_STATUS.READY ||
          j.status === REPAIR_STATUS.DELIVERED,
      ).length,
    };
  }, [scopedJobs]);

  const visibleJobs = useMemo(() => {
    if (!statusFilter) return scopedJobs;
    return scopedJobs.filter((job) => job.status === statusFilter);
  }, [scopedJobs, statusFilter]);

  async function handleQuickStatus(jobId: number, nextStatus: RepairStatus) {
    setError(null);
    setUpdatingJobId(jobId);
    try {
      await updateRepairStatusApi(jobId, { status: nextStatus });
      await refreshJobs();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'อัปเดตสถานะไม่สำเร็จ',
      );
    } finally {
      setUpdatingJobId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isTechnician ? 'งานซ่อมของฉัน' : 'ภาพรวมงานซ่อมรายช่าง'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            ตรวจอาการ ส่งใบเสนอราคา เบิกอะไหล่ และอัปเดตความคืบหน้างานซ่อม
          </p>
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          {!isTechnician && (
            <select
              value={selectedTechId}
              onChange={(e) =>
                setSelectedTechId(
                  e.target.value ? Number(e.target.value) : '',
                )
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
            >
              <option value="">ช่างซ่อมทั้งหมด</option>
              {technicians.map((tech) => (
                <option key={tech.id} value={tech.id}>
                  {tech.user.fullName}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => void refreshJobs()}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            รีเฟรช
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">รอตรวจอาการ</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">
            {summary.waitingDiagnosis}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-sky-200 p-4">
          <p className="text-xs font-medium text-sky-700">กำลังดำเนินการ</p>
          <p className="text-2xl font-bold text-sky-700 mt-1">
            {summary.inProgress}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-emerald-200 p-4">
          <p className="text-xs font-medium text-emerald-700">
            ซ่อมเสร็จ / ส่งมอบแล้ว
          </p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">
            {summary.completed}
          </p>
        </div>
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value || 'all'}
            type="button"
            onClick={() => setStatusFilter(tab.value)}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              statusFilter === tab.value
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          กำลังโหลดงานซ่อม...
        </div>
      ) : visibleJobs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
          ไม่มีงานซ่อมในหมวดนี้
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleJobs.map((job) => (
            <article
              key={job.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-bold text-sky-700">
                    {job.jobNo}
                  </span>
                  <RepairStatusBadge status={job.status} />
                </div>

                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    {job.device.product
                      ? `${job.device.product.brand} ${job.device.product.model}`
                      : job.device.modelName || 'ไม่ระบุรุ่น'}
                  </h2>
                  <p className="font-mono text-xs text-slate-500">
                    IMEI: {job.device.imei}
                  </p>
                </div>

                <p className="text-sm text-slate-700 bg-slate-50 rounded-lg p-2.5">
                  <span className="text-xs font-semibold text-slate-500 block">
                    อาการเสีย:
                  </span>
                  {job.symptom}
                </p>

                <div className="text-xs text-slate-500 flex flex-wrap justify-between gap-2">
                  <span>
                    ลูกค้า: {job.customer.name} ({job.customer.phone})
                  </span>
                  <span>รับเมื่อ: {formatDateTime(job.receivedAt)}</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-100">
                {job.status === REPAIR_STATUS.APPROVED && (
                  <button
                    type="button"
                    disabled={updatingJobId === job.id}
                    onClick={() =>
                      void handleQuickStatus(job.id, REPAIR_STATUS.REPAIRING)
                    }
                    className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                  >
                    เริ่มซ่อม
                  </button>
                )}

                {job.status === REPAIR_STATUS.REPAIRING && (
                  <button
                    type="button"
                    disabled={updatingJobId === job.id}
                    onClick={() =>
                      void handleQuickStatus(job.id, REPAIR_STATUS.READY)
                    }
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                  >
                    ซ่อมเสร็จพร้อมรับ
                  </button>
                )}

                <Link
                  to={`/repairs/${job.id}`}
                  className="ml-auto rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  จัดการงาน / เสนอราคา / เบิกอะไหล่ →
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
