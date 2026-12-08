import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  Mail,
  QrCode,
  Send,
  ShieldCheck,
  UserCheck,
  Wrench,
} from 'lucide-react';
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
import { useToast } from '../../components/useToast';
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
  const { addToast } = useToast();
  const jobId = Number(id);

  const [job, setJob] = useState<RepairJob | null>(null);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [parts, setParts] = useState<Part[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isActing, setIsActing] = useState(false);

  // Forms
  const [selectedTechId, setSelectedTechId] = useState<number | ''>('');
  const [diagnosisInput, setDiagnosisInput] = useState('');
  const [diagnosisNote, setDiagnosisNote] = useState('');

  const [laborFee, setLaborFee] = useState('');
  const [partsEstimate, setPartsEstimate] = useState('');
  const [quoteDiagnosis, setQuoteDiagnosis] = useState('');
  const [quoteNote, setQuoteNote] = useState('');
  const [helperPartId, setHelperPartId] = useState<number | ''>('');

  const [decideNote, setDecideNote] = useState('');
  const [warrantyDays, setWarrantyDays] = useState('90');
  const [statusNote, setStatusNote] = useState('');

  const [issuePartId, setIssuePartId] = useState<number | ''>('');
  const [issueQty, setIssueQty] = useState('1');
  const [copiedTracking, setCopiedTracking] = useState(false);

  // Services UI state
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

    const [jobRes, techRes, partsRes] = await Promise.all([
      getRepairJobByIdApi(jobId),
      listTechniciansApi(),
      canQuoteAndIssueParts
        ? listPartsApi()
        : Promise.resolve({ data: [] as Part[] }),
    ]);

    if (jobRes.data) {
      setJob(jobRes.data);
      setSelectedTechId(jobRes.data.technicianId ?? '');
    }
    setTechnicians(techRes.data ?? []);
    setParts(partsRes.data ?? []);
  }, [jobId, canQuoteAndIssueParts]);

  useEffect(() => {
    if (!Number.isInteger(jobId) || jobId <= 0) return;
    let cancelled = false;

    Promise.all([
      getRepairJobByIdApi(jobId),
      listTechniciansApi(),
      canQuoteAndIssueParts
        ? listPartsApi()
        : Promise.resolve({ data: [] as Part[] }),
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
        if (!cancelled) setIsLoading(false);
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

  const wasRepaired = useMemo(
    () =>
      job?.statusLogs?.some(
        (log) => log.toStatus === REPAIR_STATUS.REPAIRING,
      ) ?? false,
    [job],
  );

  const pendingQuote = useMemo(
    () =>
      job?.quotes?.find((q) => q.status === QUOTE_STATUS.PENDING) ?? null,
    [job],
  );

  async function runAction(
    fn: () => Promise<void>,
    successTitle: string,
    successDesc?: string,
  ) {
    setActionError(null);
    setIsActing(true);
    try {
      await fn();
      await refreshJob();
      addToast(successTitle, successDesc, 'success');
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
    }, 'บันทึกผลการตรวจอาการแล้ว');
  }

  function handleAddHelperPartToEstimate() {
    const part = parts.find((p) => p.id === helperPartId);
    if (!part) return;
    const current = Number(partsEstimate || 0);
    setPartsEstimate(String(current + Number(part.unitPrice)));
    setHelperPartId('');
  }

  async function handleCreateQuote(event: FormEvent) {
    event.preventDefault();
    const labor = Number(laborFee || 0);
    const partsEst = Number(partsEstimate || 0);
    if (
      Number.isNaN(labor) ||
      labor < 0 ||
      Number.isNaN(partsEst) ||
      partsEst < 0
    ) {
      setActionError('ค่าแรงและค่าอะไหล่ต้องไม่ติดลบ');
      return;
    }
    await runAction(
      async () => {
        await createRepairQuoteApi(jobId, {
          laborFee: labor,
          partsEstimate: partsEst,
          ...(quoteDiagnosis.trim()
            ? { diagnosis: quoteDiagnosis.trim() }
            : {}),
          ...(quoteNote.trim() ? { note: quoteNote.trim() } : {}),
        });
        setLaborFee('');
        setPartsEstimate('');
        setQuoteDiagnosis('');
        setQuoteNote('');
      },
      'ส่งใบเสนอราคาเรียบร้อยแล้ว',
      `ยอดเสนอราคารวม ${formatCurrency(labor + partsEst)}`,
    );
  }

  async function handleDecideQuote(decision: 'approved' | 'rejected') {
    if (!pendingQuote) return;
    await runAction(
      async () => {
        await decideRepairQuoteApi(jobId, pendingQuote.id, {
          decision,
          ...(decideNote.trim() ? { note: decideNote.trim() } : {}),
        });
        setDecideNote('');
      },
      decision === 'approved'
        ? 'ลูกค้าอนุมัติใบเสนอราคาแล้ว'
        : 'บันทึกการปฏิเสธใบเสนอราคาแล้ว',
    );
  }

  async function handleAdvanceStatus(nextStatus: RepairJob['status']) {
    const parsedDays =
      nextStatus === REPAIR_STATUS.DELIVERED && wasRepaired
        ? Number(warrantyDays || 90)
        : undefined;

    await runAction(
      async () => {
        await updateRepairStatusApi(jobId, {
          status: nextStatus,
          ...(statusNote.trim() ? { note: statusNote.trim() } : {}),
          ...(parsedDays !== undefined ? { warrantyDays: parsedDays } : {}),
        });
        setStatusNote('');
      },
      `เปลี่ยนสถานะเป็น "${REPAIR_STATUS_META[nextStatus].label}"`,
    );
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
      addToast('คัดลอกลิงก์ติดตามแล้ว', url, 'info');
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
    setIsSendingEmail(true);
    try {
      const res = await notifyRepairCustomerApi(job.id);
      const info = res.data;
      if (info) {
        addToast(
          info.mode === 'smtp'
            ? 'ส่งอีเมลแจ้งลูกค้าแล้ว'
            : 'สร้างข้อความแจ้งเตือนแล้ว (Console Mode)',
          `ส่งถึง ${info.to}`,
          'sms',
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
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
        <p className="text-sm text-red-600">รหัสใบงานซ่อมไม่ถูกต้อง</p>
        <Link
          to="/repairs"
          className="text-xs font-semibold text-blue-600 hover:underline"
        >
          ← กลับกระดานงานซ่อม
        </Link>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-400">
        กำลังโหลดรายละเอียดใบงานซ่อม...
      </div>
    );
  }

  if (loadError || !job) {
    return (
      <div className="bg-white rounded-2xl border border-red-200 p-8 text-center space-y-3">
        <p className="text-sm text-red-600">
          {loadError || 'ไม่พบข้อมูลใบงานซ่อม'}
        </p>
        <Link
          to="/repairs"
          className="text-xs font-semibold text-blue-600 hover:underline"
        >
          ← กลับกระดานงานซ่อม
        </Link>
      </div>
    );
  }

  const deviceModel = job.device.product
    ? `${job.device.product.brand} ${job.device.product.model}`
    : job.device.modelName || 'ไม่ระบุรุ่น';

  const quotePreviewTotal =
    Number(laborFee || 0) + Number(partsEstimate || 0);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold text-slate-900 tabular-nums">
              ใบงาน {job.jobNo}
            </h1>
            <RepairStatusBadge status={job.status} />
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            รับเครื่องเมื่อ {formatDateTime(job.receivedAt)} · ผู้รับเครื่อง:{' '}
            {job.receivedBy?.fullName || '-'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleDownloadPdf()}
            disabled={isDownloadingPdf}
            className="px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {isDownloadingPdf ? 'กำลังสร้าง PDF...' : 'ใบรับซ่อม PDF'}
          </button>
          <button
            type="button"
            onClick={() => void handleOpenQrModal()}
            className="px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <QrCode className="w-3.5 h-3.5" /> QR ติดตาม
          </button>
          <button
            type="button"
            onClick={() => void handleSendNotificationEmail()}
            disabled={isSendingEmail}
            className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5" />
            {isSendingEmail ? 'กำลังส่ง...' : 'แจ้งเตือนลูกค้า'}
          </button>
          <Link
            to="/repairs"
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold"
          >
            ← กระดาน Kanban
          </Link>
        </div>
      </div>

      {actionError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {actionError}
        </div>
      )}

      {/* 40/60 Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT COLUMN (40%): Job Info, Assign Tech, Warranty & Tracking */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">
                ข้อมูลเครื่องและลูกค้า
              </span>
              <DeviceStatusBadge status={job.device.status} />
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">รุ่นเครื่อง:</span>
                <span className="font-bold text-slate-900">{deviceModel}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">IMEI:</span>
                <span className="font-semibold tabular-nums">
                  {job.device.imei}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">ลูกค้า:</span>
                <span className="font-semibold text-slate-900">
                  {job.customer.name} ({job.customer.phone})
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">ช่างผู้รับผิดชอบ:</span>
                <span className="font-semibold text-slate-900">
                  {job.technician?.user.fullName || 'ยังไม่มอบหมาย'}
                </span>
              </div>
            </div>

            <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl space-y-1">
              <div className="text-[11px] font-bold text-amber-800">
                อาการที่ลูกค้าแจ้ง:
              </div>
              <div className="text-xs text-amber-950">{job.symptom}</div>
            </div>

            {job.diagnosis && (
              <div className="p-3.5 bg-sky-50 border border-sky-200 rounded-xl space-y-1">
                <div className="text-[11px] font-bold text-sky-800">
                  ผลการตรวจเช็กโดยช่าง:
                </div>
                <div className="text-xs text-sky-950">{job.diagnosis}</div>
              </div>
            )}

            {/* Tracking Link Card */}
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">
                  ลิงก์ติดตามงานลูกค้า
                </span>
                <Link
                  to={`/track/${job.trackingToken}`}
                  target="_blank"
                  className="text-blue-600 font-semibold hover:underline flex items-center gap-1"
                >
                  เปิดหน้าลูกค้า <ExternalLink className="w-3 h-3" />
                </Link>
              </div>
              <div className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs">
                <span className="font-mono text-slate-700 truncate">
                  {job.trackingToken}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyTracking(job.trackingToken)}
                  className="text-blue-600 hover:text-blue-700 font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  {copiedTracking ? 'คัดลอกแล้ว' : 'คัดลอก'}
                </button>
              </div>
            </div>

            {job.warranty && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs space-y-1">
                <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />{' '}
                  รับประกันงานซ่อม
                </div>
                <div className="text-emerald-800">
                  คุ้มครองตั้งแต่ {formatDate(job.warranty.startDate)} ถึง{' '}
                  {formatDate(job.warranty.endDate)}
                </div>
              </div>
            )}
          </div>

          {/* Assign Technician (Manager / Sales) */}
          {canAssign && job.status !== REPAIR_STATUS.DELIVERED && (
            <form
              onSubmit={handleAssignTech}
              className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3"
            >
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-blue-600" />{' '}
                มอบหมายช่างซ่อม
              </h2>
              <div className="flex gap-2">
                <select
                  value={selectedTechId}
                  onChange={(e) =>
                    setSelectedTechId(
                      e.target.value ? Number(e.target.value) : '',
                    )
                  }
                  className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                >
                  <option value="">-- เลือกช่างซ่อม --</option>
                  {technicians.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.user.fullName}
                      {t.specialty ? ` (${t.specialty})` : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={isActing}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  บันทึก
                </button>
              </div>
            </form>
          )}
        </div>

        {/* RIGHT COLUMN (60%): Diagnosis, Quotes, Progression, Parts, Logs */}
        <div className="lg:col-span-7 space-y-5">
          {/* Diagnosis Form */}
          {canQuoteAndIssueParts &&
            (job.status === REPAIR_STATUS.RECEIVED ||
              job.status === REPAIR_STATUS.DIAGNOSED) && (
              <form
                onSubmit={handleDiagnose}
                className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3"
              >
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-sky-600" /> บันทึกผลการตรวจอาการ
                </h2>
                <textarea
                  rows={3}
                  value={diagnosisInput}
                  onChange={(e) => setDiagnosisInput(e.target.value)}
                  placeholder="ระบุจุดเสียและแนวทางซ่อมที่ตรวจพบ..."
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm outline-none focus:border-blue-500"
                />
                <input
                  type="text"
                  value={diagnosisNote}
                  onChange={(e) => setDiagnosisNote(e.target.value)}
                  placeholder="หมายเหตุเพิ่มเติม (ไม่บังคับ)"
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  disabled={isActing}
                  className="px-4 py-2.5 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  บันทึกผลตรวจอาการ
                </button>
              </form>
            )}

          {/* Create Quote Form */}
          {canQuoteAndIssueParts &&
            (job.status === REPAIR_STATUS.RECEIVED ||
              job.status === REPAIR_STATUS.DIAGNOSED) && (
              <form
                onSubmit={handleCreateQuote}
                className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4"
              >
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Send className="w-4 h-4 text-blue-600" />{' '}
                  สร้างใบเสนอราคาให้ลูกค้าอนุมัติ
                </h2>

                {parts.length > 0 && (
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
                    <div className="text-[11px] font-semibold text-slate-600">
                      ช่วยคำนวณราคาอะไหล่จากคลัง (คลิกเพิ่มลงช่องค่าอะไหล่ประเมิน)
                    </div>
                    <div className="flex gap-2">
                      <select
                        value={helperPartId}
                        onChange={(e) =>
                          setHelperPartId(
                            e.target.value ? Number(e.target.value) : '',
                          )
                        }
                        className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs"
                      >
                        <option value="">-- เลือกอะไหล่เพื่อรวมราคา --</option>
                        {parts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} (เหลือ {p.stockQty}) —{' '}
                            {formatCurrency(p.unitPrice)}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleAddHelperPartToEstimate}
                        className="px-3 py-1.5 bg-slate-900 text-white rounded-xl text-xs font-bold cursor-pointer"
                      >
                        + บวกราคา
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      ค่าแรงช่าง (฿)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={laborFee}
                      onChange={(e) => setLaborFee(e.target.value)}
                      placeholder="เช่น 500"
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      ค่าอะไหล่ประเมิน (฿)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={partsEstimate}
                      onChange={(e) => setPartsEstimate(e.target.value)}
                      placeholder="เช่น 2500"
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm tabular-nums"
                    />
                  </div>
                </div>

                {!job.diagnosis && (
                  <input
                    type="text"
                    value={quoteDiagnosis}
                    onChange={(e) => setQuoteDiagnosis(e.target.value)}
                    placeholder="สรุปผลการตรวจเช็ก (ถ้ายังไม่ได้บันทึกผลตรวจ)"
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
                  />
                )}

                <input
                  type="text"
                  value={quoteNote}
                  onChange={(e) => setQuoteNote(e.target.value)}
                  placeholder="หมายเหตุใบเสนอราคา (ไม่บังคับ)"
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
                />

                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">
                    ยอดเสนอราคารวม
                  </span>
                  <span className="text-lg font-bold text-blue-600 tabular-nums">
                    {formatCurrency(quotePreviewTotal)}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={isActing}
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  บันทึกและส่งใบเสนอราคา
                </button>
              </form>
            )}

          {/* Quote Decision Panel (When awaiting_approval) */}
          {canDecideQuote &&
            job.status === REPAIR_STATUS.AWAITING_APPROVAL &&
            pendingQuote && (
              <div className="bg-amber-50 p-5 rounded-2xl border-2 border-amber-300 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-amber-900">
                    ใบเสนอราคารอลูกค้าตัดสินใจ
                  </h2>
                  <QuoteStatusBadge status={pendingQuote.status} />
                </div>
                <div className="grid grid-cols-3 gap-3 bg-white p-3.5 rounded-xl border border-amber-200 text-xs">
                  <div>
                    <div className="text-slate-500">ค่าแรง</div>
                    <div className="font-bold tabular-nums mt-0.5">
                      {formatCurrency(pendingQuote.laborFee)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">ค่าอะไหล่ประเมิน</div>
                    <div className="font-bold tabular-nums mt-0.5">
                      {formatCurrency(pendingQuote.partsEstimate)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">รวม</div>
                    <div className="font-bold text-blue-600 tabular-nums mt-0.5">
                      {formatCurrency(
                        Number(pendingQuote.laborFee) +
                          Number(pendingQuote.partsEstimate),
                      )}
                    </div>
                  </div>
                </div>
                <input
                  type="text"
                  value={decideNote}
                  onChange={(e) => setDecideNote(e.target.value)}
                  placeholder="บันทึกผลการติดต่อลูกค้า (ไม่บังคับ)"
                  className="w-full px-3 py-2 bg-white border border-amber-200 rounded-xl text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isActing}
                    onClick={() => void handleDecideQuote('approved')}
                    className="py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    ลูกค้าอนุมัติซ่อม
                  </button>
                  <button
                    type="button"
                    disabled={isActing}
                    onClick={() => void handleDecideQuote('rejected')}
                    className="py-2.5 bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    ลูกค้าปฏิเสธ
                  </button>
                </div>
              </div>
            )}

          {/* Status Progression Panel */}
          {(job.status === REPAIR_STATUS.APPROVED ||
            job.status === REPAIR_STATUS.REPAIRING ||
            job.status === REPAIR_STATUS.REJECTED ||
            job.status === REPAIR_STATUS.READY) && (
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
              <h2 className="text-sm font-bold text-slate-900">
                อัปเดตความคืบหน้างานซ่อม
              </h2>
              <input
                type="text"
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                placeholder="หมายเหตุการเปลี่ยนสถานะ (ไม่บังคับ)"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
              />

              {job.status === REPAIR_STATUS.APPROVED && (
                <button
                  type="button"
                  disabled={isActing}
                  onClick={() =>
                    void handleAdvanceStatus(REPAIR_STATUS.REPAIRING)
                  }
                  className="w-full py-2.5 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  เริ่มลงมือซ่อม (กำลังซ่อม)
                </button>
              )}

              {job.status === REPAIR_STATUS.REPAIRING && (
                <button
                  type="button"
                  disabled={isActing}
                  onClick={() => void handleAdvanceStatus(REPAIR_STATUS.READY)}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" /> ซ่อมเสร็จ / พร้อมรับเครื่อง
                </button>
              )}

              {job.status === REPAIR_STATUS.REJECTED && (
                <button
                  type="button"
                  disabled={isActing}
                  onClick={() => void handleAdvanceStatus(REPAIR_STATUS.READY)}
                  className="w-full py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  เตรียมคืนเครื่องไม่ซ่อม (พร้อมรับคืน)
                </button>
              )}

              {job.status === REPAIR_STATUS.READY && (
                <div className="space-y-3">
                  {wasRepaired ? (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        ระยะประกันงานซ่อม (วัน — ค่าเริ่มต้น 90 วัน)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="365"
                        value={warrantyDays}
                        onChange={(e) => setWarrantyDays(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm tabular-nums"
                      />
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      งานนี้ไม่ได้ผ่านการซ่อม
                      ระบบจะไม่ออกประกันงานซ่อมเมื่อส่งมอบเครื่องคืน
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={isActing}
                    onClick={() =>
                      void handleAdvanceStatus(REPAIR_STATUS.DELIVERED)
                    }
                    className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    ยืนยันส่งมอบเครื่องให้ลูกค้า
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Quotes History */}
          {job.quotes && job.quotes.length > 0 && (
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
              <h2 className="text-sm font-bold text-slate-900">
                ประวัติใบเสนอราคา ({job.quotes.length})
              </h2>
              <div className="space-y-2">
                {job.quotes.map((q) => (
                  <div
                    key={q.id}
                    className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-900 tabular-nums">
                        รวม{' '}
                        {formatCurrency(
                          Number(q.laborFee) + Number(q.partsEstimate),
                        )}
                      </div>
                      <div className="text-slate-500 tabular-nums">
                        ค่าแรง {formatCurrency(q.laborFee)} + อะไหล่{' '}
                        {formatCurrency(q.partsEstimate)} ·{' '}
                        {formatDateTime(q.createdAt)}
                      </div>
                    </div>
                    <QuoteStatusBadge status={q.status} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Parts Usage & Requisition */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Cpu className="w-4 h-4 text-violet-600" /> อะไหล่ที่เบิกใช้งาน
              </h2>
              <span className="text-xs font-bold text-slate-800 tabular-nums">
                รวม {formatCurrency(issuedPartsTotal)}
              </span>
            </div>

            {canQuoteAndIssueParts &&
              (job.status === REPAIR_STATUS.APPROVED ||
                job.status === REPAIR_STATUS.REPAIRING) && (
                <form
                  onSubmit={handleIssuePart}
                  className="flex flex-wrap gap-2"
                >
                  <select
                    value={issuePartId}
                    onChange={(e) =>
                      setIssuePartId(
                        e.target.value ? Number(e.target.value) : '',
                      )
                    }
                    className="flex-1 min-w-[200px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  >
                    <option value="">-- เลือกอะไหล่ที่เบิก --</option>
                    {parts.map((p) => (
                      <option
                        key={p.id}
                        value={p.id}
                        disabled={p.stockQty <= 0}
                      >
                        {p.name} (เหลือ {p.stockQty}) —{' '}
                        {formatCurrency(p.unitPrice)}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="1"
                    value={issueQty}
                    onChange={(e) => setIssueQty(e.target.value)}
                    className="w-20 px-3 py-2 border border-slate-200 rounded-xl text-xs text-center tabular-nums"
                  />
                  <button
                    type="submit"
                    disabled={isActing}
                    className="px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    เบิกอะไหล่
                  </button>
                </form>
              )}

            {job.partUsages && job.partUsages.length > 0 ? (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="p-2.5">อะไหล่</th>
                      <th className="p-2.5 text-center">จำนวน</th>
                      <th className="p-2.5 text-right">รวม</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {job.partUsages.map((u) => (
                      <tr key={u.id}>
                        <td className="p-2.5">
                          <div className="font-semibold text-slate-800">
                            {u.part.name}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            เบิกโดย {u.issuedBy?.fullName || '-'} ·{' '}
                            {formatDateTime(u.issuedAt)}
                          </div>
                        </td>
                        <td className="p-2.5 text-center tabular-nums">
                          {u.qty}
                        </td>
                        <td className="p-2.5 text-right font-bold tabular-nums">
                          {formatCurrency(Number(u.unitPrice) * u.qty)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-xs text-slate-400 text-center py-3">
                ยังไม่มีการเบิกอะไหล่สำหรับงานนี้
              </div>
            )}
          </div>

          {/* Chronological Status Logs */}
          {job.statusLogs && job.statusLogs.length > 0 && (
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
              <h2 className="text-sm font-bold text-slate-900">
                ประวัติการเปลี่ยนสถานะ
              </h2>
              <ol className="relative border-l-2 border-slate-200 ml-2 space-y-4 pl-5">
                {job.statusLogs.map((log, idx) => (
                  <li key={idx} className="relative">
                    <span className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full bg-blue-600 ring-4 ring-white" />
                    <div className="flex flex-wrap items-center gap-2">
                      <RepairStatusBadge status={log.toStatus} />
                      <span className="text-[11px] text-slate-400">
                        {formatDateTime(log.changedAt)}
                        {log.changedBy ? ` · ${log.changedBy.fullName}` : ''}
                      </span>
                    </div>
                    {log.note && (
                      <p className="mt-1 text-xs text-slate-700">{log.note}</p>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </div>

      {/* QR Code Modal */}
      <Modal
        open={isQrModalOpen}
        title={`QR Code ติดตามงาน — ${job.jobNo}`}
        onClose={() => setIsQrModalOpen(false)}
        maxWidthClass="max-w-sm"
      >
        {qrPayload && (
          <div className="text-center space-y-4">
            <img
              src={qrPayload.qrDataUrl}
              alt="QR Code ติดตามงานซ่อม"
              className="w-48 h-48 mx-auto border border-slate-200 rounded-xl p-2 bg-white"
            />
            <div className="text-xs text-slate-500 break-all bg-slate-50 p-2.5 rounded-xl border border-slate-200">
              {qrPayload.trackingUrl}
            </div>
            <button
              type="button"
              onClick={() => void handleCopyTracking(job.trackingToken)}
              className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              คัดลอกลิงก์ติดตามงาน
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
}
