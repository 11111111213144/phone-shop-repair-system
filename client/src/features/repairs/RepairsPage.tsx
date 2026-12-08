import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronRight,
  Filter,
  Kanban,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Table2,
} from 'lucide-react';
import {
  listRepairJobsApi,
  listTechniciansApi,
  updateRepairStatusApi,
} from '../../api/repairs.api';
import { formatDate } from '../../components/formatters';
import { REPAIR_STATUS_META } from '../../components/repairStatusMeta';
import { RepairStatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../components/useToast';
import {
  REPAIR_STATUS,
  REPAIR_STATUS_ORDER,
  USER_ROLES,
  type RepairJob,
  type RepairStatus,
  type Technician,
} from '../../types';
import { useAuth } from '../auth';

type ViewMode = 'kanban' | 'table';

function getNextShortcutStatus(status: RepairStatus): RepairStatus | null {
  switch (status) {
    case REPAIR_STATUS.APPROVED:
      return REPAIR_STATUS.REPAIRING;
    case REPAIR_STATUS.REPAIRING:
      return REPAIR_STATUS.READY;
    case REPAIR_STATUS.REJECTED:
      return REPAIR_STATUS.READY;
    case REPAIR_STATUS.READY:
      return REPAIR_STATUS.DELIVERED;
    default:
      return null;
  }
}

export function RepairsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const canCreateJob =
    user?.role === USER_ROLES.MANAGER || user?.role === USER_ROLES.SALES;

  const [jobs, setJobs] = useState<RepairJob[]>([]);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<ViewMode>('kanban');
  const [search, setSearch] = useState('');
  const [techFilter, setTechFilter] = useState<number | ''>('');
  const [draggedJobId, setDraggedJobId] = useState<number | null>(null);
  const [movingJobId, setMovingJobId] = useState<number | null>(null);

  const refreshBoard = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [jobsRes, techRes] = await Promise.all([
        listRepairJobsApi(),
        listTechniciansApi(),
      ]);
      setJobs(jobsRes.data ?? []);
      setTechnicians(techRes.data ?? []);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'ไม่สามารถโหลดกระดานงานซ่อมได้',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listRepairJobsApi(), listTechniciansApi()])
      .then(([jobsRes, techRes]) => {
        if (cancelled) return;
        setJobs(jobsRes.data ?? []);
        setTechnicians(techRes.data ?? []);
        setLoadError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error ? err.message : 'ไม่สามารถโหลดกระดานงานซ่อมได้',
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredJobs = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return jobs.filter((job) => {
      if (techFilter && job.technicianId !== techFilter) return false;
      if (!keyword) return true;
      const modelText = job.device.product
        ? `${job.device.product.brand} ${job.device.product.model}`
        : job.device.modelName ?? '';
      return `${job.jobNo} ${job.device.imei} ${modelText} ${job.customer.name} ${job.customer.phone}`
        .toLowerCase()
        .includes(keyword);
    });
  }, [jobs, techFilter, search]);

  const jobsByStatus = useMemo(() => {
    const map = new Map<RepairStatus, RepairJob[]>();
    for (const status of REPAIR_STATUS_ORDER) {
      map.set(status, []);
    }
    for (const job of filteredJobs) {
      const list = map.get(job.status);
      if (list) list.push(job);
    }
    return map;
  }, [filteredJobs]);

  async function handleMoveStatus(job: RepairJob, targetStatus: RepairStatus) {
    if (job.status === targetStatus) return;

    if (
      targetStatus === REPAIR_STATUS.DIAGNOSED &&
      !job.diagnosis
    ) {
      addToast(
        'ต้องบันทึกผลตรวจอาการก่อน',
        `กรุณาเปิดใบงาน ${job.jobNo} เพื่อกรอกผลการตรวจอาการ`,
        'warning',
      );
      return;
    }

    setMovingJobId(job.id);
    try {
      await updateRepairStatusApi(job.id, {
        status: targetStatus,
        ...(targetStatus === REPAIR_STATUS.DELIVERED
          ? { warrantyDays: 90 }
          : {}),
      });
      await refreshBoard();
      addToast(
        'อัปเดตสถานะงานซ่อมแล้ว',
        `${job.jobNo} → ${REPAIR_STATUS_META[targetStatus].label}`,
        targetStatus === REPAIR_STATUS.READY ? 'sms' : 'success',
      );
    } catch (err) {
      addToast(
        'ไม่สามารถเปลี่ยนสถานะข้ามขั้นตอนได้',
        err instanceof Error ? err.message : 'กรุณาเปิดใบงานเพื่อดำเนินการตามขั้นตอน',
        'warning',
      );
    } finally {
      setMovingJobId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            กระดานงานซ่อม (Kanban 8 สถานะ)
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            ลากวางการ์ดหรือคลิกดูใบงานเพื่อดำเนินการตามขั้นตอน (
            {filteredJobs.length} งาน)
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'kanban'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" /> Kanban
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" /> ตาราง
            </button>
          </div>

          {canCreateJob && (
            <Link
              to="/repairs/new"
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> เปิดใบรับซ่อม
            </Link>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3 shadow-sm">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาเลขใบงาน, IMEI, ชื่อลูกค้า หรือเบอร์โทร..."
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:bg-white focus:border-blue-500"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400 hidden sm:block" />
          <select
            value={techFilter}
            onChange={(e) =>
              setTechFilter(e.target.value ? Number(e.target.value) : '')
            }
            className="sm:w-52 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold outline-none"
          >
            <option value="">ช่างซ่อมทั้งหมด</option>
            {technicians.map((tech) => (
              <option key={tech.id} value={tech.id}>
                {tech.user.fullName}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void refreshBoard()}
            className="px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> รีเฟรช
          </button>
        </div>
      </div>

      {loadError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {loadError}
        </div>
      )}

      {isLoading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-400">
          กำลังโหลดกระดานงานซ่อม...
        </div>
      ) : viewMode === 'kanban' ? (
        <div className="flex gap-3.5 overflow-x-auto pb-4">
          {REPAIR_STATUS_ORDER.map((status) => {
            const meta = REPAIR_STATUS_META[status];
            const colJobs = jobsByStatus.get(status) ?? [];

            return (
              <div
                key={status}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (draggedJobId !== null) {
                    const job = jobs.find((j) => j.id === draggedJobId);
                    setDraggedJobId(null);
                    if (job) void handleMoveStatus(job, status);
                  }
                }}
                className="w-72 shrink-0 bg-slate-100/80 rounded-2xl p-3 border border-slate-200/80 flex flex-col gap-3 min-h-[480px]"
              >
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${meta.dotClass}`}
                    />
                    <span className="text-xs font-bold text-slate-800">
                      {meta.label}
                    </span>
                  </div>
                  <span className="text-xs font-bold bg-white px-2 py-0.5 rounded-lg text-slate-600 tabular-nums shadow-xs">
                    {colJobs.length}
                  </span>
                </div>

                <div className="space-y-2.5 flex-1">
                  {colJobs.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300/80 py-8 text-center text-[11px] text-slate-400">
                      ไม่มีงานในสถานะนี้
                    </div>
                  ) : (
                    colJobs.map((job) => {
                      const nextShortcut = getNextShortcutStatus(job.status);
                      const latestQuote = job.quotes?.[0];
                      const quoteTotal = latestQuote
                        ? Number(latestQuote.laborFee) +
                          Number(latestQuote.partsEstimate)
                        : null;

                      return (
                        <div
                          key={job.id}
                          draggable
                          onDragStart={() => setDraggedJobId(job.id)}
                          className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs hover:shadow-md hover:border-blue-300 cursor-grab active:cursor-grabbing space-y-2.5 transition-all"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <Link
                              to={`/repairs/${job.id}`}
                              className="text-xs font-bold text-blue-600 hover:underline tabular-nums"
                            >
                              {job.jobNo}
                            </Link>
                            <span className="text-[10px] text-slate-400">
                              {formatDate(job.receivedAt)}
                            </span>
                          </div>

                          <div>
                            <div className="text-xs font-bold text-slate-900">
                              {job.device.product
                                ? `${job.device.product.brand} ${job.device.product.model}`
                                : job.device.modelName || 'ไม่ระบุรุ่น'}
                            </div>
                            <div className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">
                              {job.symptom}
                            </div>
                          </div>

                          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                            <span className="truncate max-w-[130px]">
                              {job.technician?.user.fullName || 'รอช่าง'}
                            </span>
                            {quoteTotal !== null && (
                              <span className="font-bold text-slate-800 tabular-nums">
                                ฿{quoteTotal.toLocaleString('th-TH')}
                              </span>
                            )}
                          </div>

                          <div className="flex gap-1.5 pt-1">
                            <Link
                              to={`/repairs/${job.id}`}
                              className="flex-1 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-[11px] font-bold text-center"
                            >
                              เปิดใบงาน
                            </Link>
                            {nextShortcut && (
                              <button
                                type="button"
                                disabled={movingJobId === job.id}
                                onClick={() =>
                                  void handleMoveStatus(job, nextShortcut)
                                }
                                className="px-2 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold flex items-center cursor-pointer"
                              >
                                ถัดไป <ChevronRight className="w-3 h-3" />
                              </button>
                            )}
                            <Link
                              to={`/track/${job.trackingToken}`}
                              target="_blank"
                              title="เปิดหน้าติดตามลูกค้า"
                              className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                            </Link>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[780px]">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="p-3.5 font-semibold">เลขใบงาน</th>
                  <th className="p-3.5 font-semibold">เครื่อง &amp; IMEI</th>
                  <th className="p-3.5 font-semibold">ลูกค้า</th>
                  <th className="p-3.5 font-semibold">อาการ</th>
                  <th className="p-3.5 font-semibold">ช่างผู้รับผิดชอบ</th>
                  <th className="p-3.5 font-semibold">สถานะ</th>
                  <th className="p-3.5 font-semibold text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredJobs.map((job) => (
                  <tr key={job.id} className="hover:bg-slate-50/70">
                    <td className="p-3.5 font-bold text-blue-600 tabular-nums">
                      {job.jobNo}
                    </td>
                    <td className="p-3.5">
                      <div className="font-semibold text-slate-900">
                        {job.device.product
                          ? `${job.device.product.brand} ${job.device.product.model}`
                          : job.device.modelName || '-'}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {job.device.imei}
                      </div>
                    </td>
                    <td className="p-3.5">
                      <div className="font-medium text-slate-800">
                        {job.customer.name}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {job.customer.phone}
                      </div>
                    </td>
                    <td className="p-3.5 max-w-[200px] truncate text-slate-600">
                      {job.symptom}
                    </td>
                    <td className="p-3.5 text-slate-700">
                      {job.technician?.user.fullName || '-'}
                    </td>
                    <td className="p-3.5">
                      <RepairStatusBadge status={job.status} />
                    </td>
                    <td className="p-3.5 text-right">
                      <Link
                        to={`/repairs/${job.id}`}
                        className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg font-bold"
                      >
                        เปิดดู →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
