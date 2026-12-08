import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  FileText,
  Phone,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  decideMyCustomerRepairQuoteApi,
  decideRepairQuoteApi,
  getMyCustomerRepairReceiptPdfApi,
  getRepairJobByIdApi,
  getRepairReceiptPdfApi,
  listMyCustomerRepairJobsApi,
  listRepairJobsApi,
} from '../../api/repairs.api';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  openPdfBlobInNewTab,
} from '../../components/formatters';
import { REPAIR_STATUS_META } from '../../components/repairStatusMeta';
import {
  QuoteStatusBadge,
  RepairStatusBadge,
} from '../../components/StatusBadge';
import { useToast } from '../../components/useToast';
import {
  QUOTE_STATUS,
  REPAIR_STATUS,
  USER_ROLES,
  type RepairJob,
  type RepairStatus,
} from '../../types';
import { useAuth } from '../auth';

const NORMAL_STEPS: Array<{ status: RepairStatus; label: string }> = [
  { status: REPAIR_STATUS.RECEIVED, label: 'รับเครื่องแล้ว' },
  { status: REPAIR_STATUS.DIAGNOSED, label: 'ตรวจเช็กอาการ' },
  { status: REPAIR_STATUS.AWAITING_APPROVAL, label: 'เสนอราคา / รออนุมัติ' },
  { status: REPAIR_STATUS.APPROVED, label: 'อนุมัติซ่อมแล้ว' },
  { status: REPAIR_STATUS.REPAIRING, label: 'กำลังดำเนินการซ่อม' },
  { status: REPAIR_STATUS.READY, label: 'ซ่อมเสร็จ พร้อมรับเครื่อง' },
  { status: REPAIR_STATUS.DELIVERED, label: 'ส่งมอบเรียบร้อย' },
];

const REJECTED_STEPS: Array<{ status: RepairStatus; label: string }> = [
  { status: REPAIR_STATUS.RECEIVED, label: 'รับเครื่องแล้ว' },
  { status: REPAIR_STATUS.DIAGNOSED, label: 'ตรวจเช็กอาการ' },
  { status: REPAIR_STATUS.AWAITING_APPROVAL, label: 'เสนอราคา' },
  { status: REPAIR_STATUS.REJECTED, label: 'ไม่อนุมัติซ่อม' },
  { status: REPAIR_STATUS.READY, label: 'พร้อมรับเครื่องคืน' },
  { status: REPAIR_STATUS.DELIVERED, label: 'ส่งมอบคืนเรียบร้อย' },
];

function pickDefaultJobId(
  loaded: RepairJob[],
  initialToken?: string,
): number | null {
  const cleanedToken = initialToken?.trim();
  if (cleanedToken) {
    const matched = loaded.find((j) => j.trackingToken === cleanedToken);
    if (matched) return matched.id;
  }
  const waiting = loaded.find(
    (j) => j.status === REPAIR_STATUS.AWAITING_APPROVAL,
  );
  return waiting?.id ?? loaded[0]?.id ?? null;
}

export function CustomerRepairTrackingPage({
  initialToken,
}: {
  initialToken?: string;
}) {
  const { user } = useAuth();
  const { addToast } = useToast();

  const isCustomer = user?.role === USER_ROLES.CUSTOMER;
  const canDecideQuote =
    isCustomer ||
    user?.role === USER_ROLES.MANAGER ||
    user?.role === USER_ROLES.SALES;

  const [jobs, setJobs] = useState<RepairJob[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<number | null>(null);
  const [staffDetail, setStaffDetail] = useState<RepairJob | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isDeciding, setIsDeciding] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  const loadJobs = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = isCustomer
        ? await listMyCustomerRepairJobsApi()
        : await listRepairJobsApi();
      const loaded = res.data ?? [];
      setJobs(loaded);
      const nextId =
        selectedJobId && loaded.some((j) => j.id === selectedJobId)
          ? selectedJobId
          : pickDefaultJobId(loaded, initialToken);
      setSelectedJobId(nextId);

      if (!isCustomer && nextId) {
        const detailRes = await getRepairJobByIdApi(nextId);
        setStaffDetail(detailRes.data ?? null);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถโหลดข้อมูลงานซ่อมได้',
      );
    } finally {
      setIsLoading(false);
    }
  }, [isCustomer, initialToken, selectedJobId]);

  useEffect(() => {
    let cancelled = false;
    const request = isCustomer
      ? listMyCustomerRepairJobsApi()
      : listRepairJobsApi();

    request
      .then((res) => {
        if (cancelled) return;
        const loaded = res.data ?? [];
        setJobs(loaded);
        setSelectedJobId(pickDefaultJobId(loaded, initialToken));
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : 'ไม่สามารถโหลดข้อมูลงานซ่อมได้',
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isCustomer, initialToken]);

  useEffect(() => {
    if (isCustomer || !selectedJobId) return;
    let cancelled = false;

    getRepairJobByIdApi(selectedJobId)
      .then((res) => {
        if (cancelled) return;
        setStaffDetail(res.data ?? null);
      })
      .catch(() => {
        // Fallback to list item if detail fails
      });

    return () => {
      cancelled = true;
    };
  }, [isCustomer, selectedJobId]);

  const selectedJob = useMemo(() => {
    const summary = jobs.find((j) => j.id === selectedJobId) ?? jobs[0] ?? null;
    if (isCustomer || !summary) return summary;
    if (staffDetail && staffDetail.id === summary.id) {
      return staffDetail;
    }
    return summary;
  }, [jobs, selectedJobId, isCustomer, staffDetail]);

  const latestQuote = selectedJob?.quotes?.[0] ?? null;
  const pendingQuote =
    selectedJob?.quotes?.find((q) => q.status === QUOTE_STATUS.PENDING) ?? null;

  const isRejectedFlow =
    selectedJob !== null &&
    (selectedJob.status === REPAIR_STATUS.REJECTED ||
      selectedJob.statusLogs?.some(
        (l) => l.toStatus === REPAIR_STATUS.REJECTED,
      ));

  const steps = isRejectedFlow ? REJECTED_STEPS : NORMAL_STEPS;
  const activeStepIndex = selectedJob
    ? steps.findIndex((s) => s.status === selectedJob.status)
    : -1;

  async function handleQuoteDecision(decision: 'approved' | 'rejected') {
    if (!selectedJob || !pendingQuote || !canDecideQuote) return;
    setIsDeciding(true);
    try {
      if (isCustomer) {
        await decideMyCustomerRepairQuoteApi(selectedJob.id, pendingQuote.id, {
          decision,
        });
      } else {
        await decideRepairQuoteApi(selectedJob.id, pendingQuote.id, {
          decision,
        });
      }
      await loadJobs();
      addToast(
        decision === 'approved'
          ? 'อนุมัติให้ซ่อมเรียบร้อยแล้ว!'
          : 'บันทึกการไม่อนุมัติซ่อมแล้ว',
        decision === 'approved'
          ? `ใบงาน ${selectedJob.jobNo} ส่งให้ช่างดำเนินการต่อแล้ว`
          : `ใบงาน ${selectedJob.jobNo} เปลี่ยนเป็นรอดำเนินการคืนเครื่อง`,
        decision === 'approved' ? 'success' : 'warning',
      );
    } catch (err) {
      addToast(
        'ไม่สามารถบันทึกการตัดสินใจได้',
        err instanceof Error ? err.message : 'กรุณาลองใหม่อีกครั้ง',
        'warning',
      );
    } finally {
      setIsDeciding(false);
    }
  }

  async function handleDownloadPdf(job: RepairJob) {
    setIsDownloadingPdf(true);
    try {
      const blob = isCustomer
        ? await getMyCustomerRepairReceiptPdfApi(job.id)
        : await getRepairReceiptPdfApi(job.id);
      openPdfBlobInNewTab(blob, `receipt-${job.jobNo}.pdf`);
    } catch (err) {
      addToast(
        'ไม่สามารถเปิดใบรับซ่อม PDF ได้',
        err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการสร้าง PDF',
        'warning',
      );
    } finally {
      setIsDownloadingPdf(false);
    }
  }

  function getDeviceLabel(job: RepairJob): string {
    return job.device.product
      ? `${job.device.product.brand} ${job.device.product.model}`
      : job.device.modelName || 'ไม่ระบุรุ่น';
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Job Selector Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
          <span className="text-xs font-bold text-slate-700 whitespace-nowrap">
            เลือกดูใบงานลูกค้า:
          </span>
          <select
            value={selectedJob?.id ?? ''}
            onChange={(e) =>
              setSelectedJobId(e.target.value ? Number(e.target.value) : null)
            }
            disabled={jobs.length === 0}
            className="flex-1 min-w-[220px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:bg-white focus:border-blue-500"
          >
            {jobs.length === 0 ? (
              <option value="">ยังไม่มีใบงานซ่อมในระบบ</option>
            ) : (
              jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.jobNo} · {getDeviceLabel(j)}
                  {!isCustomer ? ` · ${j.customer.name}` : ''} (
                  {REPAIR_STATUS_META[j.status].label})
                </option>
              ))
            )}
          </select>
        </div>

        <button
          type="button"
          onClick={() => void loadJobs()}
          className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> รีเฟรช
        </button>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 text-center">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-400">
          กำลังโหลดรายการงานซ่อม...
        </div>
      ) : !selectedJob ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-4">
          <QrCode className="w-10 h-10 text-slate-300 mx-auto" />
          <div>
            <div className="text-base font-bold text-slate-900">
              {isCustomer
                ? 'ยังไม่มีรายการงานซ่อมที่ผูกกับบัญชีนี้'
                : 'ยังไม่มีรายการงานซ่อมในระบบ'}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {isCustomer
                ? 'คุณสามารถตรวจสอบประกันด้วยเลข IMEI หรือติดต่อหน้าร้านเพื่อสอบถามงานซ่อม'
                : 'สามารถเปิดใบรับซ่อมใหม่เพื่อให้แสดงรายการติดตามที่นี่ได้'}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Link
              to="/sales/warranties"
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold"
            >
              ตรวจสอบประกันด้วย IMEI
            </Link>
            {!isCustomer && (
              <Link
                to="/repairs/new"
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold"
              >
                เปิดใบรับซ่อมใหม่
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] shadow-sm overflow-hidden">
          {/* Dark Header */}
          <div className="bg-[#0F172A] text-white p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-blue-400" />
                <span className="font-bold text-sm">MobilePro Service</span>
              </div>
              <span className="text-xs font-bold px-3 py-1 rounded-full bg-blue-600 tabular-nums">
                {selectedJob.jobNo}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="text-xl font-bold">
                  {getDeviceLabel(selectedJob)}
                </div>
                <div className="text-xs text-slate-400 tabular-nums mt-0.5">
                  IMEI: ••••••••••{selectedJob.device.imei.slice(-4)} ·{' '}
                  {selectedJob.customer.name}
                </div>
              </div>
              <RepairStatusBadge status={selectedJob.status} />
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-4">
            {/* Stepper Card */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 space-y-3">
              <div className="text-xs font-bold text-slate-900">
                สถานะการซ่อมล่าสุด
              </div>
              <div className="space-y-3 pl-1">
                {steps.map((step, idx) => {
                  const done = activeStepIndex >= 0 && idx < activeStepIndex;
                  const active = idx === activeStepIndex;
                  return (
                    <div key={step.status} className="flex items-center gap-3">
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[11px] font-bold ${
                          done
                            ? 'bg-emerald-500 text-white'
                            : active
                              ? 'bg-blue-600 text-white ring-4 ring-blue-100'
                              : 'bg-slate-200 text-slate-400'
                        }`}
                      >
                        {done ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                      </div>
                      <div
                        className={`text-xs ${
                          active
                            ? 'font-bold text-blue-700'
                            : done
                              ? 'font-semibold text-slate-800'
                              : 'text-slate-400'
                        }`}
                      >
                        {step.label}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Interactive Quote Approval Card */}
            {selectedJob.status === REPAIR_STATUS.AWAITING_APPROVAL &&
              pendingQuote && (
                <div className="bg-amber-50 p-4 sm:p-5 rounded-2xl border-2 border-amber-400 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-amber-800 font-bold text-xs">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      ใบเสนอราคาซ่อมรอการยืนยันจากคุณ
                    </div>
                    <QuoteStatusBadge status={pendingQuote.status} />
                  </div>

                  {selectedJob.diagnosis && (
                    <div className="text-xs text-slate-700 bg-white p-3.5 rounded-xl border border-amber-200">
                      <span className="font-bold">ผลตรวจช่าง: </span>
                      {selectedJob.diagnosis}
                    </div>
                  )}

                  <div className="bg-white p-3.5 rounded-xl border border-amber-200 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-600">ค่าอะไหล่ประเมิน</span>
                      <span className="font-bold tabular-nums">
                        {formatCurrency(pendingQuote.partsEstimate)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">
                        ค่าบริการ / ค่าแรงช่าง
                      </span>
                      <span className="font-bold tabular-nums">
                        {formatCurrency(pendingQuote.laborFee)}
                      </span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-slate-100 text-sm font-bold text-blue-700">
                      <span>รวมทั้งสิ้น (ประกันงานซ่อม 90 วัน)</span>
                      <span className="tabular-nums">
                        {formatCurrency(
                          Number(pendingQuote.laborFee) +
                            Number(pendingQuote.partsEstimate),
                        )}
                      </span>
                    </div>
                  </div>

                  {canDecideQuote ? (
                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <button
                        type="button"
                        disabled={isDeciding}
                        onClick={() => void handleQuoteDecision('approved')}
                        className="py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs shadow-sm cursor-pointer"
                      >
                        {isDeciding ? 'กำลังบันทึก...' : 'อนุมัติให้ซ่อม'}
                      </button>
                      <button
                        type="button"
                        disabled={isDeciding}
                        onClick={() => void handleQuoteDecision('rejected')}
                        className="py-2.5 bg-white hover:bg-red-50 disabled:opacity-50 text-red-600 border border-red-200 font-bold rounded-xl text-xs cursor-pointer"
                      >
                        ไม่อนุมัติ
                      </button>
                    </div>
                  ) : (
                    <div className="text-[11px] text-amber-800">
                      รอลูกค้าหรือพนักงานขายอนุมัติใบเสนอราคา
                    </div>
                  )}
                </div>
              )}

            {/* Non-pending Latest Quote Info */}
            {latestQuote &&
              selectedJob.status !== REPAIR_STATUS.AWAITING_APPROVAL && (
                <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">
                      ใบเสนอราคาซ่อม
                    </span>
                    <QuoteStatusBadge status={latestQuote.status} />
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>
                      ค่าแรง {formatCurrency(latestQuote.laborFee)} + อะไหล่{' '}
                      {formatCurrency(latestQuote.partsEstimate)}
                    </span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      รวม{' '}
                      {formatCurrency(
                        Number(latestQuote.laborFee) +
                          Number(latestQuote.partsEstimate),
                      )}
                    </span>
                  </div>
                </div>
              )}

            {/* Ready for Pickup */}
            {selectedJob.status === REPAIR_STATUS.READY && (
              <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-300 space-y-1 text-center">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <div className="font-bold text-emerald-900 text-sm">
                  เครื่องซ่อมเสร็จแล้ว พร้อมรับเครื่อง!
                </div>
                {latestQuote && (
                  <div className="text-xs text-emerald-700">
                    ยอดชำระหน้าเคาน์เตอร์:{' '}
                    <span className="font-bold tabular-nums">
                      {formatCurrency(
                        Number(latestQuote.laborFee) +
                          Number(latestQuote.partsEstimate),
                      )}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Warranty */}
            {selectedJob.warranty && (
              <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-200 space-y-1 text-xs">
                <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  รับประกันงานซ่อม
                </div>
                <div className="text-emerald-800">
                  คุ้มครองตั้งแต่ {formatDate(selectedJob.warranty.startDate)}{' '}
                  ถึง {formatDate(selectedJob.warranty.endDate)}
                </div>
              </div>
            )}

            {/* Timeline */}
            {selectedJob.statusLogs && selectedJob.statusLogs.length > 0 && (
              <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
                <div className="text-xs font-bold text-slate-900">
                  ไทม์ไลน์ประวัติการซ่อม
                </div>
                <ol className="relative border-l-2 border-slate-200 ml-2 space-y-3 pl-4">
                  {selectedJob.statusLogs.map((log, idx) => (
                    <li key={idx} className="relative">
                      <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-blue-600 ring-4 ring-white" />
                      <div className="flex flex-wrap items-center gap-2">
                        <RepairStatusBadge status={log.toStatus} />
                        <span className="text-[11px] text-slate-400">
                          {formatDateTime(log.changedAt)}
                        </span>
                      </div>
                      {log.note && (
                        <p className="mt-1 text-xs text-slate-700">
                          {log.note}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {/* Bottom Actions */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isDownloadingPdf}
                onClick={() => void handleDownloadPdf(selectedJob)}
                className="py-2.5 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                {isDownloadingPdf ? 'กำลังสร้าง PDF...' : 'ดูใบรับซ่อม PDF'}
              </button>
              <a
                href="tel:021234567"
                className="py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5" /> โทรติดต่อร้าน
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
