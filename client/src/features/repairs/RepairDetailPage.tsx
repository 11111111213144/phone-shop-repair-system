import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { listPartsApi } from '../../api/parts.api';
import {
  assignTechnicianApi,
  createRepairQuoteApi,
  decideRepairQuoteApi,
  getRepairJobByIdApi,
  getRepairQrApi,
  getRepairReceiptPdfApi,
  issuePartUsageApi,
  listTechniciansApi,
  notifyRepairCustomerApi,
  updateRepairStatusApi,
} from '../../api/repairs.api';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  openPdfBlobInNewTab,
} from '../../components/formatters';
import { Modal } from '../../components/Modal';
import { REPAIR_STATUS_META } from '../../components/repairStatusMeta';
import {
  DeviceStatusBadge,
  QuoteStatusBadge,
  RepairStatusBadge,
} from '../../components/StatusBadge';
import {
  QUOTE_STATUS,
  REPAIR_STATUS,
  USER_ROLES,
  type Part,
  type RepairJob,
  type Technician,
} from '../../types';
import { useAuth } from '../auth';

export function RepairDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const jobId = Number(id);

  const [job, setJob] = useState<RepairJob | null>(null);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [parts, setParts] = useState<Part[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [isActing, setIsActing] = useState(false);

  // Form states
  const [selectedTechId, setSelectedTechId] = useState<number | ''>('');
  const [diagnosisInput, setDiagnosisInput] = useState('');
  const [diagnosisNote, setDiagnosisNote] = useState('');

  const [laborFee, setLaborFee] = useState('');
  const [partsEstimate, setPartsEstimate] = useState('');
  const [quoteDiagnosis, setQuoteDiagnosis] = useState('');
  const [quoteNote, setQuoteNote] = useState('');

  const [decideNote, setDecideNote] = useState('');
  const [warrantyDays, setWarrantyDays] = useState('90');
  const [statusNote, setStatusNote] = useState('');

  const [issuePartId, setIssuePartId] = useState<number | ''>('');
  const [issueQty, setIssueQty] = useState('1');
  const [copiedTracking, setCopiedTracking] = useState(false);

  // Services UI state (PDF, QR, Email)
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [qrPayload, setQrPayload] = useState<{
    trackingUrl: string;
    qrDataUrl: string;
  } | null>(null);
  const [isSendingEmail, setIsSendingEmail] = useState(false);

  const canAssign =
    user?.role === USER_ROLES.MANAGER || user?.role === USER_ROLES.SALES;
  const canQuoteAndIssueParts =
    user?.role === USER_ROLES.MANAGER || user?.role === USER_ROLES.TECHNICIAN;
  const canDecideQuote =
    user?.role === USER_ROLES.MANAGER || user?.role === USER_ROLES.SALES;

  const refreshJob = useCallback(async () => {
    if (!Number.isInteger(jobId) || jobId <= 0) return;

    const requests: [
      Promise<{ data?: RepairJob }>,
      Promise<{ data?: Technician[] }>,
      Promise<{ data?: Part[] }> | null,
    ] = [
      getRepairJobByIdApi(jobId),
      listTechniciansApi(),
      canQuoteAndIssueParts ? listPartsApi() : null,
    ];

    const [jobRes, techRes, partsRes] = await Promise.all([
      requests[0],
      requests[1],
      requests[2] ?? Promise.resolve({ data: [] as Part[] }),
    ]);

    if (jobRes.data) {
      setJob(jobRes.data);
      setSelectedTechId(jobRes.data.technicianId ?? '');
    }
    setTechnicians(techRes.data ?? []);
    setParts(partsRes.data ?? []);
  }, [jobId, canQuoteAndIssueParts]);

  useEffect(() => {
    if (!Number.isInteger(jobId) || jobId <= 0) {
      return;
    }

    let cancelled = false;

    Promise.all([
      getRepairJobByIdApi(jobId),
      listTechniciansApi(),
      canQuoteAndIssueParts ? listPartsApi() : Promise.resolve({ data: [] as Part[] }),
    ])
      .then(([jobRes, techRes, partsRes]) => {
        if (cancelled) return;
        const loaded = jobRes.data ?? null;
        setJob(loaded);
        setSelectedTechId(loaded?.technicianId ?? '');
        setTechnicians(techRes.data ?? []);
        setParts(partsRes.data ?? []);
        setLoadError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error ? err.message : 'ไม่สามารถโหลดใบงานซ่อมได้',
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
  }, [jobId, canQuoteAndIssueParts]);

  const issuedPartsTotal = useMemo(() => {
    if (!job?.partUsages) return 0;
    return job.partUsages.reduce(
      (sum, usage) => sum + Number(usage.unitPrice) * usage.qty,
      0,
    );
  }, [job]);

  const wasRepaired = useMemo(() => {
    return (
      job?.statusLogs?.some((log) => log.toStatus === REPAIR_STATUS.REPAIRING) ??
      false
    );
  }, [job]);

  const pendingQuote = useMemo(() => {
    return (
      job?.quotes?.find((q) => q.status === QUOTE_STATUS.PENDING) ?? null
    );
  }, [job]);

  async function runAction(
    fn: () => Promise<void>,
    successMessage: string,
  ) {
    setActionError(null);
    setActionSuccess(null);
    setIsActing(true);
    try {
      await fn();
      await refreshJob();
      setActionSuccess(successMessage);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'ดำเนินการไม่สำเร็จ',
      );
    } finally {
      setIsActing(false);
    }
  }

  async function handleAssignTech(event: FormEvent) {
    event.preventDefault();
    if (!selectedTechId) {
      setActionError('กรุณาเลือกช่างซ่อม');
      return;
    }
    await runAction(async () => {
      await assignTechnicianApi(jobId, selectedTechId);
    }, 'มอบหมายช่างซ่อมเรียบร้อยแล้ว');
  }

  async function handleDiagnose(event: FormEvent) {
    event.preventDefault();
    if (!diagnosisInput.trim()) {
      setActionError('กรุณาระบุผลการตรวจอาการ');
      return;
    }
    await runAction(async () => {
      await updateRepairStatusApi(jobId, {
        status: REPAIR_STATUS.DIAGNOSED,
        diagnosis: diagnosisInput.trim(),
        ...(diagnosisNote.trim() ? { note: diagnosisNote.trim() } : {}),
      });
      setDiagnosisInput('');
      setDiagnosisNote('');
    }, 'บันทึกผลการตรวจอาการเรียบร้อยแล้ว');
  }

  async function handleCreateQuote(event: FormEvent) {
    event.preventDefault();
    const labor = Number(laborFee || 0);
    const partsEst = Number(partsEstimate || 0);
    if (Number.isNaN(labor) || labor < 0 || Number.isNaN(partsEst) || partsEst < 0) {
      setActionError('ค่าแรงและค่าอะไหล่ต้องไม่ติดลบ');
      return;
    }
    await runAction(async () => {
      await createRepairQuoteApi(jobId, {
        laborFee: labor,
        partsEstimate: partsEst,
        ...(quoteDiagnosis.trim() ? { diagnosis: quoteDiagnosis.trim() } : {}),
        ...(quoteNote.trim() ? { note: quoteNote.trim() } : {}),
      });
      setLaborFee('');
      setPartsEstimate('');
      setQuoteDiagnosis('');
      setQuoteNote('');
    }, 'ส่งใบเสนอราคาเรียบร้อยแล้ว');
  }

  async function handleDecideQuote(decision: 'approved' | 'rejected') {
    if (!pendingQuote) return;
    await runAction(async () => {
      await decideRepairQuoteApi(jobId, pendingQuote.id, {
        decision,
        ...(decideNote.trim() ? { note: decideNote.trim() } : {}),
      });
      setDecideNote('');
    }, decision === 'approved' ? 'อนุมัติใบเสนอราคาแล้ว' : 'บันทึกการปฏิเสธใบเสนอราคาแล้ว');
  }

  async function handleAdvanceStatus(nextStatus: RepairJob['status']) {
    const parsedDays =
      nextStatus === REPAIR_STATUS.DELIVERED && wasRepaired
        ? Number(warrantyDays || 90)
        : undefined;

    await runAction(async () => {
      await updateRepairStatusApi(jobId, {
        status: nextStatus,
        ...(statusNote.trim() ? { note: statusNote.trim() } : {}),
        ...(parsedDays !== undefined ? { warrantyDays: parsedDays } : {}),
      });
      setStatusNote('');
    }, `เปลี่ยนสถานะเป็น "${REPAIR_STATUS_META[nextStatus].label}" เรียบร้อยแล้ว`);
  }

  async function handleIssuePart(event: FormEvent) {
    event.preventDefault();
    if (!issuePartId) {
      setActionError('กรุณาเลือกอะไหล่');
      return;
    }
    const qty = Number(issueQty);
    if (!Number.isInteger(qty) || qty <= 0) {
      setActionError('จำนวนที่เบิกต้องมากกว่า 0');
      return;
    }
    await runAction(async () => {
      await issuePartUsageApi(jobId, { partId: issuePartId, qty });
      setIssuePartId('');
      setIssueQty('1');
    }, 'เบิกอะไหล่เข้างานซ่อมเรียบร้อยแล้ว');
  }

  async function handleCopyTracking(token: string) {
    const url = `${window.location.origin}/track/${token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedTracking(true);
    } catch {
      setCopiedTracking(false);
    }
  }

  async function handleDownloadPdf() {
    if (!job) return;
    setActionError(null);
    setIsDownloadingPdf(true);
    try {
      const blob = await getRepairReceiptPdfApi(job.id);
      openPdfBlobInNewTab(blob, `${job.jobNo}.pdf`);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'ไม่สามารถสร้างไฟล์ PDF ได้',
      );
    } finally {
      setIsDownloadingPdf(false);
    }
  }

  async function handleOpenQrModal() {
    if (!job) return;
    setActionError(null);
    try {
      const res = await getRepairQrApi(job.id);
      if (res.data) {
        setQrPayload({
          trackingUrl: res.data.trackingUrl,
          qrDataUrl: res.data.qrDataUrl,
        });
        setIsQrModalOpen(true);
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'ไม่สามารถสร้าง QR Code ได้',
      );
    }
  }

  async function handleSendNotificationEmail() {
    if (!job) return;
    setActionError(null);
    setActionSuccess(null);
    setIsSendingEmail(true);
    try {
      const res = await notifyRepairCustomerApi(job.id);
      const info = res.data;
      if (info) {
        setActionSuccess(
          info.mode === 'smtp'
            ? `ส่งอีเมลแจ้งลูกค้า (${info.to}) เรียบร้อยแล้ว`
            : `สร้างการแจ้งเตือนอีเมลถึง ${info.to} แล้ว (โหมด Console Preview — ยังไม่ได้ตั้งค่า SMTP)`,
        );
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'ส่งอีเมลแจ้งลูกค้าไม่สำเร็จ',
      );
    } finally {
      setIsSendingEmail(false);
    }
  }

  if (!Number.isInteger(jobId) || jobId <= 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
        <p className="text-sm text-red-600">รหัสใบงานซ่อมไม่ถูกต้อง</p>
        <Link
          to="/repairs"
          className="mt-4 inline-block text-sm font-medium text-sky-600 hover:underline"
        >
          ← กลับกระดานงานซ่อม
        </Link>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
        กำลังโหลดรายละเอียดใบงานซ่อม...
      </div>
    );
  }

  if (loadError || !job) {
    return (
      <div className="bg-white rounded-2xl border border-red-200 p-8 text-center space-y-3">
        <p className="text-sm text-red-700">{loadError || 'ไม่พบใบงานซ่อม'}</p>
        <Link
          to="/repairs"
          className="inline-block text-sm font-medium text-sky-600 hover:underline"
        >
          ← กลับกระดานงานซ่อม
        </Link>
      </div>
    );
  }

  const quotePreviewTotal =
    (Number(laborFee) || 0) + (Number(partsEstimate) || 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold font-mono text-slate-900">
              {job.jobNo}
            </h1>
            <RepairStatusBadge status={job.status} />
          </div>
          <p className="text-sm text-slate-600 mt-1">
            รับเครื่องเมื่อ {formatDateTime(job.receivedAt)}
            {job.receivedBy ? ` โดย ${job.receivedBy.fullName}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={isDownloadingPdf}
            onClick={() => void handleDownloadPdf()}
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
          >
            {isDownloadingPdf ? 'กำลังสร้าง PDF...' : 'PDF ใบรับซ่อม'}
          </button>
          <button
            type="button"
            onClick={() => void handleOpenQrModal()}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            QR Code
          </button>
          <button
            type="button"
            disabled={isSendingEmail}
            onClick={() => void handleSendNotificationEmail()}
            className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 cursor-pointer"
          >
            {isSendingEmail ? 'กำลังส่ง...' : 'ส่งอีเมลแจ้งลูกค้า'}
          </button>
          <button
            type="button"
            onClick={() => void handleCopyTracking(job.trackingToken)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            {copiedTracking ? 'คัดลอกลิงก์ลูกค้าแล้ว' : 'คัดลอกลิงก์ติดตาม'}
          </button>
          <Link
            to={`/track/${job.trackingToken}`}
            className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-medium text-sky-700 hover:bg-sky-100"
          >
            ดูหน้าติดตามลูกค้า
          </Link>
          <Link
            to="/repairs"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            ← กระดานงานซ่อม
          </Link>
        </div>
      </div>

      {actionError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {actionSuccess}
        </div>
      )}

      {/* Top Info Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5">
          <div className="text-xs font-semibold uppercase text-slate-500">
            ข้อมูลเครื่อง
          </div>
          <div className="font-semibold text-slate-900">
            {job.device.product
              ? `${job.device.product.brand} ${job.device.product.model}`
              : job.device.modelName || 'ไม่ระบุรุ่น'}
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-slate-600">
              IMEI: {job.device.imei}
            </span>
            <DeviceStatusBadge status={job.device.status} />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5">
          <div className="text-xs font-semibold uppercase text-slate-500">
            ข้อมูลลูกค้า
          </div>
          <div className="font-semibold text-slate-900">{job.customer.name}</div>
          <div className="text-sm text-slate-600">{job.customer.phone}</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5">
          <div className="text-xs font-semibold uppercase text-slate-500">
            ช่างผู้รับผิดชอบ
          </div>
          <div className="font-semibold text-slate-900">
            {job.technician ? job.technician.user.fullName : 'ยังไม่มอบหมายช่าง'}
          </div>
          {job.technician?.specialty && (
            <div className="text-xs text-slate-500">
              ความถนัด: {job.technician.specialty}
            </div>
          )}
        </div>
      </div>

      {/* Symptom & Diagnosis Summary */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <div className="text-xs font-semibold uppercase text-slate-500 mb-1">
            อาการเสียที่รับแจ้ง
          </div>
          <p className="text-sm text-slate-900 whitespace-pre-line">
            {job.symptom}
          </p>
        </div>
        <div>
          <div className="text-xs font-semibold uppercase text-slate-500 mb-1">
            ผลการตรวจเช็ก (Diagnosis)
          </div>
          <p className="text-sm text-slate-900 whitespace-pre-line">
            {job.diagnosis || 'ยังไม่ได้บันทึกผลการตรวจอาการ'}
          </p>
        </div>
      </section>

      {/* Main Grid: Actions vs Details */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Workflow Actions */}
        <div className="xl:col-span-5 space-y-5">
          {/* Assign Technician */}
          {canAssign && job.status !== REPAIR_STATUS.DELIVERED && (
            <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h2 className="text-base font-semibold text-slate-900">
                มอบหมาย / เปลี่ยนช่างซ่อม
              </h2>
              <form onSubmit={handleAssignTech} className="flex gap-2">
                <select
                  value={selectedTechId}
                  onChange={(e) =>
                    setSelectedTechId(
                      e.target.value ? Number(e.target.value) : '',
                    )
                  }
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                >
                  <option value="">-- เลือกช่างซ่อม --</option>
                  {technicians.map((tech) => (
                    <option key={tech.id} value={tech.id}>
                      {tech.user.fullName}
                      {tech.specialty ? ` (${tech.specialty})` : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={isActing}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  บันทึก
                </button>
              </form>
            </section>
          )}

          {/* Step 1: Diagnose (received -> diagnosed) */}
          {job.status === REPAIR_STATUS.RECEIVED && (
            <section className="bg-white rounded-2xl border border-indigo-200 p-5 space-y-3">
              <h2 className="text-base font-semibold text-indigo-950">
                ตรวจอาการเครื่อง (received → diagnosed)
              </h2>
              <form onSubmit={handleDiagnose} className="space-y-3">
                <div>
                  <label
                    htmlFor="diag-text"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    ผลการตรวจอาการ (Diagnosis) *
                  </label>
                  <textarea
                    id="diag-text"
                    required
                    rows={3}
                    value={diagnosisInput}
                    onChange={(e) => setDiagnosisInput(e.target.value)}
                    placeholder="เช่น จอ OLED เสียหายต้องเปลี่ยนชุดจอใหม่..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="diag-note"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    หมายเหตุเพิ่มเติม (ไม่บังคับ)
                  </label>
                  <input
                    id="diag-note"
                    type="text"
                    value={diagnosisNote}
                    onChange={(e) => setDiagnosisNote(e.target.value)}
                    placeholder="บันทึกเพิ่มเติมใน Timeline..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isActing}
                  className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  บันทึกผลตรวจอาการ
                </button>
              </form>
            </section>
          )}

          {/* Step 2: Create Quote (diagnosed / awaiting_approval) */}
          {canQuoteAndIssueParts &&
            (job.status === REPAIR_STATUS.DIAGNOSED ||
              job.status === REPAIR_STATUS.AWAITING_APPROVAL) && (
              <section className="bg-white rounded-2xl border border-amber-200 p-5 space-y-3">
                <h2 className="text-base font-semibold text-amber-950">
                  {job.status === REPAIR_STATUS.DIAGNOSED
                    ? 'สร้างใบเสนอราคาและส่งอนุมัติ'
                    : 'ออกใบเสนอราคาฉบับแก้ไข'}
                </h2>
                <form onSubmit={handleCreateQuote} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="quote-labor"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        ค่าแรง (บาท) *
                      </label>
                      <input
                        id="quote-labor"
                        type="number"
                        required
                        min="0"
                        step="0.01"
                        value={laborFee}
                        onChange={(e) => setLaborFee(e.target.value)}
                        placeholder="500"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="quote-parts"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        ค่าอะไหล่ประเมิน (บาท) *
                      </label>
                      <input
                        id="quote-parts"
                        type="number"
                        required
                        min="0"
                        step="0.01"
                        value={partsEstimate}
                        onChange={(e) => setPartsEstimate(e.target.value)}
                        placeholder="2500"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 flex justify-between">
                    <span>ยอดประเมินรวม</span>
                    <span>{formatCurrency(quotePreviewTotal)}</span>
                  </div>
                  <div>
                    <label
                      htmlFor="quote-diag"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      อัปเดตผลตรวจอาการ (ถ้ามี)
                    </label>
                    <input
                      id="quote-diag"
                      type="text"
                      value={quoteDiagnosis}
                      onChange={(e) => setQuoteDiagnosis(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="quote-note"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      หมายเหตุ
                    </label>
                    <input
                      id="quote-note"
                      type="text"
                      value={quoteNote}
                      onChange={(e) => setQuoteNote(e.target.value)}
                      placeholder="เช่น แจ้งราคาลูกค้าทางโทรศัพท์"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isActing}
                    className="w-full rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
                  >
                    ส่งใบเสนอราคา
                  </button>
                </form>
              </section>
            )}

          {/* Step 3: Decide Quote (awaiting_approval) */}
          {canDecideQuote &&
            job.status === REPAIR_STATUS.AWAITING_APPROVAL &&
            pendingQuote && (
              <section className="bg-white rounded-2xl border border-sky-200 p-5 space-y-3">
                <h2 className="text-base font-semibold text-sky-950">
                  บันทึกการอนุมัติของลูกค้า
                </h2>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-sm space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-600">ค่าแรง</span>
                    <span>{formatCurrency(pendingQuote.laborFee)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">ค่าอะไหล่ประเมิน</span>
                    <span>{formatCurrency(pendingQuote.partsEstimate)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-slate-900 pt-1 border-t border-slate-200">
                    <span>รวมทั้งหมด</span>
                    <span>
                      {formatCurrency(
                        Number(pendingQuote.laborFee) +
                          Number(pendingQuote.partsEstimate),
                      )}
                    </span>
                  </div>
                </div>
                <input
                  type="text"
                  value={decideNote}
                  onChange={(e) => setDecideNote(e.target.value)}
                  placeholder="หมายเหตุการตัดสินใจ (ไม่บังคับ)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isActing}
                    onClick={() => void handleDecideQuote('approved')}
                    className="rounded-lg bg-emerald-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                  >
                    ลูกค้าอนุมัติซ่อม
                  </button>
                  <button
                    type="button"
                    disabled={isActing}
                    onClick={() => void handleDecideQuote('rejected')}
                    className="rounded-lg bg-rose-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                  >
                    ลูกค้าปฏิเสธ
                  </button>
                </div>
              </section>
            )}

          {/* Step 4: Status Progression (approved, repairing, rejected, ready) */}
          {(job.status === REPAIR_STATUS.APPROVED ||
            job.status === REPAIR_STATUS.REPAIRING ||
            job.status === REPAIR_STATUS.REJECTED ||
            job.status === REPAIR_STATUS.READY) && (
            <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h2 className="text-base font-semibold text-slate-900">
                อัปเดตความคืบหน้างานซ่อม
              </h2>

              <input
                type="text"
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                placeholder="หมายเหตุการเปลี่ยนสถานะ (ไม่บังคับ)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
              />

              {job.status === REPAIR_STATUS.APPROVED && (
                <button
                  type="button"
                  disabled={isActing}
                  onClick={() => void handleAdvanceStatus(REPAIR_STATUS.REPAIRING)}
                  className="w-full rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                >
                  เริ่มซ่อม (กำลังซ่อม)
                </button>
              )}

              {job.status === REPAIR_STATUS.REPAIRING && (
                <button
                  type="button"
                  disabled={isActing}
                  onClick={() => void handleAdvanceStatus(REPAIR_STATUS.READY)}
                  className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  ซ่อมเสร็จ / พร้อมรับเครื่อง
                </button>
              )}

              {job.status === REPAIR_STATUS.REJECTED && (
                <button
                  type="button"
                  disabled={isActing}
                  onClick={() => void handleAdvanceStatus(REPAIR_STATUS.READY)}
                  className="w-full rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
                >
                  เตรียมคืนเครื่องไม่ซ่อม (พร้อมรับคืน)
                </button>
              )}

              {job.status === REPAIR_STATUS.READY && (
                <div className="space-y-3">
                  {wasRepaired ? (
                    <div>
                      <label
                        htmlFor="warranty-days"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        ระยะประกันงานซ่อม (วัน — ค่าเริ่มต้น 90 วัน)
                      </label>
                      <input
                        id="warranty-days"
                        type="number"
                        min="0"
                        max="365"
                        value={warrantyDays}
                        onChange={(e) => setWarrantyDays(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      งานนี้ไม่ได้ผ่านขั้นตอนการซ่อม ระบบจะไม่ออกใบรับประกันงานซ่อมเมื่อส่งมอบ
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={isActing}
                    onClick={() =>
                      void handleAdvanceStatus(REPAIR_STATUS.DELIVERED)
                    }
                    className="w-full rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50 cursor-pointer"
                  >
                    ยืนยันส่งมอบเครื่องให้ลูกค้า
                  </button>
                </div>
              )}
            </section>
          )}

          {/* Step 5: Issue Parts (approved / repairing) */}
          {canQuoteAndIssueParts &&
            (job.status === REPAIR_STATUS.APPROVED ||
              job.status === REPAIR_STATUS.REPAIRING) && (
              <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h2 className="text-base font-semibold text-slate-900">
                  เบิกอะไหล่เข้างานซ่อม
                </h2>
                <form onSubmit={handleIssuePart} className="space-y-3">
                  <div>
                    <label
                      htmlFor="issue-part-select"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      เลือกอะไหล่ *
                    </label>
                    <select
                      id="issue-part-select"
                      required
                      value={issuePartId}
                      onChange={(e) =>
                        setIssuePartId(
                          e.target.value ? Number(e.target.value) : '',
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                    >
                      <option value="">-- เลือกอะไหล่ในคลัง --</option>
                      {parts.map((part) => (
                        <option
                          key={part.id}
                          value={part.id}
                          disabled={part.stockQty <= 0}
                        >
                          [{part.partNo}] {part.name} — คงเหลือ {part.stockQty} (
                          {formatCurrency(part.unitPrice)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex gap-2 items-end">
                    <div className="w-28">
                      <label
                        htmlFor="issue-qty"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        จำนวน *
                      </label>
                      <input
                        id="issue-qty"
                        type="number"
                        required
                        min="1"
                        value={issueQty}
                        onChange={(e) => setIssueQty(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isActing}
                      className="flex-1 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                    >
                      ตัดสต็อกและเบิกอะไหล่
                    </button>
                  </div>
                </form>
              </section>
            )}
        </div>

        {/* Right: Quotes, Issued Parts, Warranty & Timeline */}
        <div className="xl:col-span-7 space-y-5">
          {/* Repair Warranty */}
          {job.warranty && (
            <section className="bg-emerald-50 rounded-2xl border border-emerald-200 p-5 space-y-1">
              <div className="text-sm font-semibold text-emerald-900">
                ใบรับประกันงานซ่อม
              </div>
              <div className="text-xs text-emerald-800">
                คุ้มครองตั้งแต่ {formatDate(job.warranty.startDate)} ถึง{' '}
                {formatDate(job.warranty.endDate)}
              </div>
            </section>
          )}

          {/* Quotes History */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">
              ใบเสนอราคา ({job.quotes?.length ?? 0})
            </h2>
            {!job.quotes || job.quotes.length === 0 ? (
              <p className="text-sm text-slate-500">ยังไม่มีใบเสนอราคา</p>
            ) : (
              <div className="space-y-2.5">
                {job.quotes.map((quote) => {
                  const total =
                    Number(quote.laborFee) + Number(quote.partsEstimate);
                  return (
                    <div
                      key={quote.id}
                      className="rounded-xl border border-slate-200 p-3.5 text-sm space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          ใบเสนอราคา #{quote.id} — รวม {formatCurrency(total)}
                        </span>
                        <QuoteStatusBadge status={quote.status} />
                      </div>
                      <div className="text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                        <span>ค่าแรง: {formatCurrency(quote.laborFee)}</span>
                        <span>
                          ค่าอะไหล่ประเมิน: {formatCurrency(quote.partsEstimate)}
                        </span>
                        <span>สร้างเมื่อ: {formatDateTime(quote.createdAt)}</span>
                        {quote.decidedAt && (
                          <span>
                            ตัดสินใจเมื่อ: {formatDateTime(quote.decidedAt)}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Issued Parts */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                อะไหล่ที่เบิกใช้ ({job.partUsages?.length ?? 0})
              </h2>
              <span className="text-sm font-semibold text-slate-900">
                รวม {formatCurrency(issuedPartsTotal)}
              </span>
            </div>
            {!job.partUsages || job.partUsages.length === 0 ? (
              <p className="text-sm text-slate-500">ยังไม่มีการเบิกอะไหล่</p>
            ) : (
              <div className="overflow-x-auto -mx-5 px-5">
                <table className="w-full text-left text-sm border-collapse min-w-[500px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                      <th className="py-2 pr-3">อะไหล่</th>
                      <th className="py-2 pr-3 text-center">จำนวน</th>
                      <th className="py-2 pr-3 text-right">ราคา/หน่วย</th>
                      <th className="py-2 pr-3 text-right">รวม</th>
                      <th className="py-2 text-right">ผู้เบิก</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {job.partUsages.map((usage) => (
                      <tr key={usage.id}>
                        <td className="py-2.5 pr-3">
                          <div className="font-medium text-slate-900">
                            {usage.part.name}
                          </div>
                          <div className="font-mono text-xs text-slate-500">
                            {usage.part.partNo}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-center">{usage.qty}</td>
                        <td className="py-2.5 pr-3 text-right">
                          {formatCurrency(usage.unitPrice)}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-semibold">
                          {formatCurrency(Number(usage.unitPrice) * usage.qty)}
                        </td>
                        <td className="py-2.5 text-right text-xs text-slate-600">
                          <div>{usage.issuedBy?.fullName || '-'}</div>
                          <div>{formatDateTime(usage.issuedAt)}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Status Timeline */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">
              ประวัติการเปลี่ยนสถานะ ({job.statusLogs?.length ?? 0})
            </h2>
            {!job.statusLogs || job.statusLogs.length === 0 ? (
              <p className="text-sm text-slate-500">ยังไม่มีประวัติ</p>
            ) : (
              <ol className="relative border-l border-slate-200 ml-2 space-y-4 pl-5">
                {job.statusLogs.map((log, idx) => (
                  <li key={log.id ?? idx} className="relative">
                    <span className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full bg-sky-600 ring-4 ring-white" />
                    <div className="flex flex-wrap items-center gap-2">
                      <RepairStatusBadge status={log.toStatus} />
                      <span className="text-xs text-slate-500">
                        {formatDateTime(log.changedAt)}
                      </span>
                      {log.changedBy && (
                        <span className="text-xs text-slate-500">
                          โดย {log.changedBy.fullName}
                        </span>
                      )}
                    </div>
                    {log.note && (
                      <p className="mt-1 text-sm text-slate-700">{log.note}</p>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>

      {/* QR Code Modal */}
      <Modal
        open={isQrModalOpen}
        title={`QR Code ติดตามงาน ${job.jobNo}`}
        onClose={() => setIsQrModalOpen(false)}
      >
        {qrPayload && (
          <div className="flex flex-col items-center gap-4 text-center">
            <img
              src={qrPayload.qrDataUrl}
              alt="QR Code ติดตามงานซ่อม"
              className="w-56 h-56 rounded-xl border border-slate-200 bg-white p-2"
            />
            <div className="w-full space-y-1">
              <p className="text-xs text-slate-500">ลิงก์ติดตามงานซ่อมสำหรับลูกค้า</p>
              <p className="font-mono text-xs text-slate-800 break-all bg-slate-50 rounded-lg border border-slate-200 p-2.5">
                {qrPayload.trackingUrl}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsQrModalOpen(false)}
              className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              ปิด
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
}
