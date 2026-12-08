import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Cpu,
  FileText,
  RefreshCw,
  Wrench,
} from 'lucide-react';
import { listPartsApi } from '../../api/parts.api';
import {
  issuePartUsageApi,
  listRepairJobsApi,
  listTechniciansApi,
  updateRepairStatusApi,
} from '../../api/repairs.api';
import { formatCurrency, formatDateTime } from '../../components/formatters';
import { Modal } from '../../components/Modal';
import { RepairStatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../components/useToast';
import {
  REPAIR_STATUS,
  USER_ROLES,
  type Part,
  type RepairJob,
  type Technician,
} from '../../types';
import { useAuth } from '../auth';

type WorkspaceTab = 'active' | 'waiting' | 'done';

export function TechnicianJobsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const isTechnician = user?.role === USER_ROLES.TECHNICIAN;

  const [jobs, setJobs] = useState<RepairJob[]>([]);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [parts, setParts] = useState<Part[]>([]);
  const [selectedTechId, setSelectedTechId] = useState<number | ''>('');
  const [tab, setTab] = useState<WorkspaceTab>('active');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingJobId, setUpdatingJobId] = useState<number | null>(null);

  // Requisition Modal state
  const [reqJob, setReqJob] = useState<RepairJob | null>(null);
  const [reqPartId, setReqPartId] = useState<number | ''>('');
  const [reqQty, setReqQty] = useState('1');
  const [isIssuing, setIsIssuing] = useState(false);

  const refreshJobs = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [jobsRes, techRes, partsRes] = await Promise.all([
        listRepairJobsApi(isTechnician ? { mine: true } : undefined),
        isTechnician
          ? Promise.resolve({ data: [] as Technician[] })
          : listTechniciansApi(),
        listPartsApi(),
      ]);
      setJobs(jobsRes.data ?? []);
      setTechnicians(techRes.data ?? []);
      const loadedParts = partsRes.data ?? [];
      setParts(loadedParts);
      if (loadedParts.length > 0 && !reqPartId) {
        const firstInStock = loadedParts.find((p) => p.stockQty > 0);
        if (firstInStock) setReqPartId(firstInStock.id);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'ไม่สามารถโหลดงานซ่อมได้',
      );
    } finally {
      setIsLoading(false);
    }
  }, [isTechnician, reqPartId]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      listRepairJobsApi(isTechnician ? { mine: true } : undefined),
      isTechnician
        ? Promise.resolve({ data: [] as Technician[] })
        : listTechniciansApi(),
      listPartsApi(),
    ])
      .then(([jobsRes, techRes, partsRes]) => {
        if (cancelled) return;
        setJobs(jobsRes.data ?? []);
        setTechnicians(techRes.data ?? []);
        const loadedParts = partsRes.data ?? [];
        setParts(loadedParts);
        const firstInStock = loadedParts.find((p) => p.stockQty > 0);
        if (firstInStock) setReqPartId(firstInStock.id);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : 'ไม่สามารถโหลดงานซ่อมได้',
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isTechnician]);

  const scopedJobs = useMemo(() => {
    if (isTechnician || !selectedTechId) return jobs;
    return jobs.filter((job) => job.technicianId === selectedTechId);
  }, [jobs, isTechnician, selectedTechId]);

  const counts = useMemo(
    () => ({
      active: scopedJobs.filter(
        (j) =>
          j.status === REPAIR_STATUS.RECEIVED ||
          j.status === REPAIR_STATUS.DIAGNOSED ||
          j.status === REPAIR_STATUS.APPROVED ||
          j.status === REPAIR_STATUS.REPAIRING,
      ).length,
      waiting: scopedJobs.filter(
        (j) => j.status === REPAIR_STATUS.AWAITING_APPROVAL,
      ).length,
      done: scopedJobs.filter(
        (j) =>
          j.status === REPAIR_STATUS.READY ||
          j.status === REPAIR_STATUS.DELIVERED,
      ).length,
    }),
    [scopedJobs],
  );

  const visibleJobs = useMemo(() => {
    return scopedJobs.filter((j) => {
      if (tab === 'active') {
        return (
          j.status === REPAIR_STATUS.RECEIVED ||
          j.status === REPAIR_STATUS.DIAGNOSED ||
          j.status === REPAIR_STATUS.APPROVED ||
          j.status === REPAIR_STATUS.REPAIRING
        );
      }
      if (tab === 'waiting') {
        return j.status === REPAIR_STATUS.AWAITING_APPROVAL;
      }
      return (
        j.status === REPAIR_STATUS.READY || j.status === REPAIR_STATUS.DELIVERED
      );
    });
  }, [scopedJobs, tab]);

  async function handleQuickStatus(
    job: RepairJob,
    nextStatus: RepairJob['status'],
  ) {
    setError(null);
    setUpdatingJobId(job.id);
    try {
      await updateRepairStatusApi(job.id, { status: nextStatus });
      await refreshJobs();
      addToast(
        nextStatus === REPAIR_STATUS.READY
          ? 'บันทึกงานซ่อมเสร็จสิ้นแล้ว'
          : 'อัปเดตสถานะงานซ่อมแล้ว',
        `${job.jobNo} · ${job.customer.name}`,
        nextStatus === REPAIR_STATUS.READY ? 'sms' : 'success',
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'อัปเดตสถานะไม่สำเร็จ',
      );
    } finally {
      setUpdatingJobId(null);
    }
  }

  async function handleConfirmRequisition() {
    if (!reqJob || !reqPartId) return;
    const qty = Number(reqQty);
    if (!Number.isInteger(qty) || qty <= 0) return;

    setIsIssuing(true);
    try {
      await issuePartUsageApi(reqJob.id, { partId: reqPartId, qty });
      const part = parts.find((p) => p.id === reqPartId);
      setReqJob(null);
      setReqQty('1');
      await refreshJobs();
      addToast(
        'เบิกอะไหล่สำเร็จ',
        `เบิก ${part?.name ?? 'อะไหล่'} x${qty} ผูกกับใบงาน ${reqJob.jobNo} แล้ว`,
        'success',
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'เบิกอะไหล่ไม่สำเร็จ',
      );
    } finally {
      setIsIssuing(false);
    }
  }

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      {/* Dark Workspace Header */}
      <div className="bg-[#0F172A] text-white p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md">
        <div>
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <Wrench className="w-3.5 h-3.5 text-blue-400" /> Technician
            Workspace
          </div>
          <h1 className="text-xl font-bold mt-0.5">
            {isTechnician
              ? `งานของฉัน — ${user?.fullName}`
              : 'ภาพรวมงานซ่อมรายช่าง'}
          </h1>
          <div className="text-xs text-blue-300 mt-1">
            ตรวจอาการ ส่งใบเสนอราคา เบิกอะไหล่ และอัปเดตสถานะงานซ่อม
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isTechnician && (
            <select
              value={selectedTechId}
              onChange={(e) =>
                setSelectedTechId(
                  e.target.value ? Number(e.target.value) : '',
                )
              }
              className="px-3 py-2 bg-slate-800 border border-slate-700 text-white rounded-xl text-xs font-semibold outline-none"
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
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> รีเฟรช
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Segmented Tabs */}
      <div className="flex gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs">
        {[
          { id: 'active' as const, label: `งานที่ต้องทำ (${counts.active})` },
          {
            id: 'waiting' as const,
            label: `รอลูกค้าอนุมัติ (${counts.waiting})`,
          },
          { id: 'done' as const, label: `ซ่อมเสร็จแล้ว (${counts.done})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              tab === t.id
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Job Cards */}
      {isLoading ? (
        <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center text-sm text-slate-400">
          กำลังโหลดรายการงานช่าง...
        </div>
      ) : visibleJobs.length === 0 ? (
        <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center text-sm text-slate-400">
          ไม่มีรายการงานในแท็บนี้
        </div>
      ) : (
        <div className="space-y-3.5">
          {visibleJobs.map((job) => {
            const deviceLabel = job.device.product
              ? `${job.device.product.brand} ${job.device.product.model}`
              : job.device.modelName || 'ไม่ระบุรุ่น';
            return (
              <div
                key={job.id}
                className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-blue-600 tabular-nums">
                        {job.jobNo}
                      </span>
                      <RepairStatusBadge status={job.status} />
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-1">
                      {deviceLabel}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      อาการ: {job.symptom}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      ลูกค้า: {job.customer.name} · รับเมื่อ{' '}
                      {formatDateTime(job.receivedAt)}
                    </p>
                  </div>

                  <Link
                    to={`/repairs/${job.id}`}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-semibold text-slate-700 shrink-0"
                  >
                    รายละเอียด →
                  </Link>
                </div>

                {/* Touch-Friendly One-Tap Action Bar */}
                <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-100">
                  {(job.status === REPAIR_STATUS.RECEIVED ||
                    job.status === REPAIR_STATUS.DIAGNOSED) && (
                    <Link
                      to={`/repairs/${job.id}`}
                      className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
                    >
                      <FileText className="w-4 h-4" />
                      {job.status === REPAIR_STATUS.RECEIVED
                        ? 'ตรวจอาการ / เสนอราคา'
                        : 'สร้างใบเสนอราคา'}
                    </Link>
                  )}

                  {job.status === REPAIR_STATUS.APPROVED && (
                    <>
                      <button
                        type="button"
                        disabled={updatingJobId === job.id}
                        onClick={() =>
                          void handleQuickStatus(job, REPAIR_STATUS.REPAIRING)
                        }
                        className="px-4 py-2.5 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                      >
                        เริ่มลงมือซ่อม
                      </button>
                      <button
                        type="button"
                        onClick={() => setReqJob(job)}
                        className="px-4 py-2.5 bg-violet-100 hover:bg-violet-200 text-violet-800 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Cpu className="w-4 h-4" /> เบิกอะไหล่
                      </button>
                    </>
                  )}

                  {job.status === REPAIR_STATUS.REPAIRING && (
                    <>
                      <button
                        type="button"
                        onClick={() => setReqJob(job)}
                        className="px-4 py-2.5 bg-violet-100 hover:bg-violet-200 text-violet-800 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Cpu className="w-4 h-4" /> เบิกอะไหล่สำหรับงานนี้
                      </button>
                      <button
                        type="button"
                        disabled={updatingJobId === job.id}
                        onClick={() =>
                          void handleQuickStatus(job, REPAIR_STATUS.READY)
                        }
                        className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" /> ซ่อมเสร็จ /
                        พร้อมรับเครื่อง
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Requisition Modal */}
      <Modal
        open={Boolean(reqJob)}
        title={`เบิกอะไหล่สำหรับใบงาน ${reqJob?.jobNo ?? ''}`}
        onClose={() => setReqJob(null)}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              เลือกอะไหล่จากคลัง
            </label>
            <select
              value={reqPartId}
              onChange={(e) =>
                setReqPartId(e.target.value ? Number(e.target.value) : '')
              }
              className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm"
            >
              <option value="">-- เลือกอะไหล่ --</option>
              {parts.map((p) => (
                <option key={p.id} value={p.id} disabled={p.stockQty <= 0}>
                  {p.name} (คงเหลือ {p.stockQty}) — {formatCurrency(p.unitPrice)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              จำนวนที่เบิก
            </label>
            <input
              type="number"
              min="1"
              value={reqQty}
              onChange={(e) => setReqQty(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm tabular-nums"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setReqJob(null)}
              className="flex-1 py-2.5 bg-slate-100 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              disabled={isIssuing || !reqPartId}
              onClick={() => void handleConfirmRequisition()}
              className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              {isIssuing ? 'กำลังเบิก...' : 'ยืนยันเบิกอะไหล่'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
