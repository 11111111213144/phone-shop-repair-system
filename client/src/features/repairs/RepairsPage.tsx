import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { listRepairJobsApi, listTechniciansApi } from '../../api/repairs.api';
import { formatDate } from '../../components/formatters';
import { REPAIR_STATUS_META } from '../../components/repairStatusMeta';
import { RepairStatusBadge } from '../../components/StatusBadge';
import {
  REPAIR_STATUS_ORDER,
  USER_ROLES,
  type RepairJob,
  type Technician,
} from '../../types';
import { useAuth } from '../auth';

type ViewMode = 'kanban' | 'table';

export function RepairsPage() {
  const { user } = useAuth();
  const canCreateJob =
    user?.role === USER_ROLES.MANAGER || user?.role === USER_ROLES.SALES;

  const [jobs, setJobs] = useState<RepairJob[]>([]);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<ViewMode>('kanban');
  const [search, setSearch] = useState('');
  const [techFilter, setTechFilter] = useState<number | ''>('');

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
        if (!cancelled) {
          setIsLoading(false);
        }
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
    const map = new Map<string, RepairJob[]>();
    for (const status of REPAIR_STATUS_ORDER) {
      map.set(status, []);
    }
    for (const job of filteredJobs) {
      const list = map.get(job.status);
      if (list) {
        list.push(job);
      }
    }
    return map;
  }, [filteredJobs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            กระดานงานซ่อม (Kanban 8 สถานะ)
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            ติดตามสถานะงานซ่อมทั้งหมดตั้งแต่รับเครื่องจนถึงส่งมอบ ({filteredJobs.length} งาน)
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                viewMode === 'kanban'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              กระดาน Kanban
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ตารางรายการ
            </button>
          </div>

          {canCreateJob && (
            <Link
              to="/repairs/new"
              className="rounded-lg bg-sky-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-sky-700 transition-colors"
            >
              + รับเครื่องซ่อม
            </Link>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ค้นหาเลขใบงาน, IMEI, ชื่อลูกค้า หรือเบอร์โทร..."
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
        />
        <select
          value={techFilter}
          onChange={(e) =>
            setTechFilter(e.target.value ? Number(e.target.value) : '')
          }
          className="sm:w-56 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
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
          className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          รีเฟรช
        </button>
      </div>

      {loadError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {loadError}
        </div>
      )}

      {isLoading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          กำลังโหลดรายการงานซ่อม...
        </div>
      ) : viewMode === 'kanban' ? (
        <div className="overflow-x-auto pb-4">
          <div className="flex gap-4 min-w-max">
            {REPAIR_STATUS_ORDER.map((status) => {
              const meta = REPAIR_STATUS_META[status];
              const columnJobs = jobsByStatus.get(status) ?? [];
              return (
                <section
                  key={status}
                  className={`w-72 shrink-0 rounded-2xl border border-slate-200 border-t-4 ${meta.columnAccent} bg-slate-100/70 flex flex-col max-h-[75vh]`}
                >
                  <header className="px-3.5 py-3 flex items-center justify-between border-b border-slate-200/80 bg-white/80 rounded-t-xl">
                    <h2 className="text-sm font-semibold text-slate-900">
                      {meta.label}
                    </h2>
                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700">
                      {columnJobs.length}
                    </span>
                  </header>

                  <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                    {columnJobs.length === 0 ? (
                      <div className="py-6 text-center text-xs text-slate-400">
                        ไม่มีงานในขั้นตอนนี้
                      </div>
                    ) : (
                      columnJobs.map((job) => (
                        <Link
                          key={job.id}
                          to={`/repairs/${job.id}`}
                          className="block rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs hover:border-sky-400 hover:shadow-sm transition-all space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-sky-700">
                              {job.jobNo}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {formatDate(job.receivedAt)}
                            </span>
                          </div>

                          <div className="text-sm font-semibold text-slate-900">
                            {job.device.product
                              ? `${job.device.product.brand} ${job.device.product.model}`
                              : job.device.modelName || 'ไม่ระบุรุ่น'}
                          </div>

                          <p className="text-xs text-slate-600 line-clamp-2">
                            {job.symptom}
                          </p>

                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                            <span className="truncate">{job.customer.name}</span>
                            <span className="shrink-0 font-medium text-slate-700">
                              {job.technician?.user.fullName || 'ยังไม่มอบหมาย'}
                            </span>
                          </div>
                        </Link>
                      ))
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 overflow-x-auto">
          {filteredJobs.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              ไม่พบงานซ่อมที่ตรงกับเงื่อนไข
            </div>
          ) : (
            <table className="w-full text-left text-sm border-collapse min-w-[720px]">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                  <th className="py-2.5 pr-3">เลขใบงาน</th>
                  <th className="py-2.5 pr-3">เครื่อง / IMEI</th>
                  <th className="py-2.5 pr-3">ลูกค้า</th>
                  <th className="py-2.5 pr-3">ช่างรับผิดชอบ</th>
                  <th className="py-2.5 pr-3">สถานะ</th>
                  <th className="py-2.5 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredJobs.map((job) => (
                  <tr key={job.id} className="hover:bg-slate-50/80">
                    <td className="py-3 pr-3 align-top">
                      <div className="font-mono text-xs font-semibold text-slate-900">
                        {job.jobNo}
                      </div>
                      <div className="text-xs text-slate-500">
                        {formatDate(job.receivedAt)}
                      </div>
                    </td>
                    <td className="py-3 pr-3 align-top">
                      <div className="font-medium text-slate-900">
                        {job.device.product
                          ? `${job.device.product.brand} ${job.device.product.model}`
                          : job.device.modelName || '-'}
                      </div>
                      <div className="font-mono text-xs text-slate-500">
                        {job.device.imei}
                      </div>
                    </td>
                    <td className="py-3 pr-3 align-top">
                      <div>{job.customer.name}</div>
                      <div className="text-xs text-slate-500">
                        {job.customer.phone}
                      </div>
                    </td>
                    <td className="py-3 pr-3 align-top text-slate-700">
                      {job.technician?.user.fullName || (
                        <span className="text-slate-400">ยังไม่มอบหมาย</span>
                      )}
                    </td>
                    <td className="py-3 pr-3 align-top">
                      <RepairStatusBadge status={job.status} />
                    </td>
                    <td className="py-3 align-top text-right">
                      <Link
                        to={`/repairs/${job.id}`}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-sky-700 hover:bg-sky-50"
                      >
                        เปิดใบงาน
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
