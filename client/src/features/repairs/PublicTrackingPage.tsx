import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { trackRepairByTokenApi } from '../../api/repairs.api';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
} from '../../components/formatters';
import {
  QuoteStatusBadge,
  RepairStatusBadge,
} from '../../components/StatusBadge';
import {
  REPAIR_STATUS,
  type PublicRepairTrack,
  type RepairStatus,
} from '../../types';

const NORMAL_STEPS: Array<{ status: RepairStatus; label: string }> = [
  { status: REPAIR_STATUS.RECEIVED, label: 'รับเครื่อง' },
  { status: REPAIR_STATUS.DIAGNOSED, label: 'ตรวจอาการ' },
  { status: REPAIR_STATUS.AWAITING_APPROVAL, label: 'เสนอราคา' },
  { status: REPAIR_STATUS.APPROVED, label: 'อนุมัติซ่อม' },
  { status: REPAIR_STATUS.REPAIRING, label: 'กำลังซ่อม' },
  { status: REPAIR_STATUS.READY, label: 'พร้อมรับ' },
  { status: REPAIR_STATUS.DELIVERED, label: 'ส่งมอบแล้ว' },
];

const REJECTED_STEPS: Array<{ status: RepairStatus; label: string }> = [
  { status: REPAIR_STATUS.RECEIVED, label: 'รับเครื่อง' },
  { status: REPAIR_STATUS.DIAGNOSED, label: 'ตรวจอาการ' },
  { status: REPAIR_STATUS.AWAITING_APPROVAL, label: 'เสนอราคา' },
  { status: REPAIR_STATUS.REJECTED, label: 'ไม่ซ่อม' },
  { status: REPAIR_STATUS.READY, label: 'พร้อมรับคืน' },
  { status: REPAIR_STATUS.DELIVERED, label: 'ส่งมอบคืนแล้ว' },
];

export function PublicTrackingPage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();

  const [tokenInput, setTokenInput] = useState(token ?? '');
  const [trackData, setTrackData] = useState<PublicRepairTrack | null>(null);
  const [isLoading, setIsLoading] = useState(() => Boolean(token?.trim()));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const cleaned = token?.trim() ?? '';
    if (!cleaned) return;

    let cancelled = false;

    trackRepairByTokenApi(cleaned)
      .then((res) => {
        if (cancelled) return;
        setTokenInput(cleaned);
        setTrackData(res.data ?? null);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setTokenInput(cleaned);
        setTrackData(null);
        setError(
          err instanceof Error
            ? err.message
            : 'ไม่พบข้อมูลงานซ่อมสำหรับรหัสติดตามนี้',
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
  }, [token]);

  function handleSearch(event: FormEvent) {
    event.preventDefault();
    const cleaned = tokenInput.trim();
    if (!cleaned) {
      setError('กรุณากรอกรหัสติดตามงานซ่อม');
      setTrackData(null);
      return;
    }

    setError(null);
    setIsLoading(true);

    if (cleaned === token?.trim()) {
      trackRepairByTokenApi(cleaned)
        .then((res) => {
          setTrackData(res.data ?? null);
          setError(null);
        })
        .catch((err) => {
          setTrackData(null);
          setError(
            err instanceof Error
              ? err.message
              : 'ไม่พบข้อมูลงานซ่อมสำหรับรหัสติดตามนี้',
          );
        })
        .finally(() => {
          setIsLoading(false);
        });
      return;
    }

    navigate(`/track/${encodeURIComponent(cleaned)}`);
  }

  const isRejectedFlow =
    trackData !== null &&
    (trackData.status === REPAIR_STATUS.REJECTED ||
      trackData.statusLogs.some((l) => l.toStatus === REPAIR_STATUS.REJECTED));

  const steps = isRejectedFlow ? REJECTED_STEPS : NORMAL_STEPS;
  const activeStepIndex = trackData
    ? steps.findIndex((s) => s.status === trackData.status)
    : -1;

  const latestQuote = trackData?.quotes[0] ?? null;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      {/* Top Bar */}
      <header className="bg-slate-900 text-white px-4 py-3.5 shadow-sm">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <span className="font-bold tracking-tight">
            Phone Shop & Repair — ติดตามงานซ่อม
          </span>
          <Link
            to="/login"
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            เข้าสู่ระบบพนักงาน
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto p-4 sm:p-6 space-y-6">
        {/* Search Box */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              ตรวจสอบสถานะงานซ่อม
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              กรอกรหัสติดตาม (Tracking Token) จากใบรับซ่อมหรือสแกน QR Code
            </p>
          </div>
          <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="กรอกรหัสติดตามงานซ่อม..."
              className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
            <button
              type="submit"
              disabled={isLoading}
              className="rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
            >
              {isLoading ? 'กำลังค้นหา...' : 'ตรวจสอบสถานะ'}
            </button>
          </form>
        </section>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {!trackData && !error && !isLoading && (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
            ระบุรหัสติดตามด้านบนเพื่อดูความคืบหน้าและประวัติการซ่อมแบบเรียลไทม์
          </div>
        )}

        {trackData && (
          <div className="space-y-5">
            {/* Summary Card */}
            <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs text-slate-500 block">
                    เลขที่ใบรับซ่อม
                  </span>
                  <h2 className="text-xl font-bold font-mono text-slate-900">
                    {trackData.jobNo}
                  </h2>
                </div>
                <RepairStatusBadge status={trackData.status} />
              </div>

              {/* Stepper */}
              <div className="overflow-x-auto pb-1">
                <div className="flex items-center justify-between min-w-[520px] gap-1 pt-2">
                  {steps.map((step, index) => {
                    const isCompleted =
                      activeStepIndex >= 0 && index <= activeStepIndex;
                    const isCurrent = index === activeStepIndex;
                    return (
                      <div
                        key={step.status}
                        className="flex-1 flex flex-col items-center text-center"
                      >
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border ${
                            isCurrent
                              ? 'bg-sky-600 border-sky-600 text-white ring-4 ring-sky-100'
                              : isCompleted
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'bg-white border-slate-300 text-slate-400'
                          }`}
                        >
                          {index + 1}
                        </div>
                        <span
                          className={`mt-1.5 text-[11px] font-medium ${
                            isCurrent
                              ? 'text-sky-700 font-semibold'
                              : isCompleted
                                ? 'text-slate-800'
                                : 'text-slate-400'
                          }`}
                        >
                          {step.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-sm">
                <div>
                  <span className="text-xs text-slate-500 block">รุ่นเครื่อง</span>
                  <span className="font-medium text-slate-900">
                    {trackData.device.product
                      ? `${trackData.device.product.brand} ${trackData.device.product.model}`
                      : trackData.device.modelName || '-'}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">
                    วันที่รับเครื่อง
                  </span>
                  <span className="text-slate-900">
                    {formatDateTime(trackData.receivedAt)}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">
                    อาการเสียที่แจ้ง
                  </span>
                  <span className="text-slate-900">{trackData.symptom}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">
                    ผลการตรวจเช็ก
                  </span>
                  <span className="text-slate-900">
                    {trackData.diagnosis || 'อยู่ระหว่างตรวจเช็ก'}
                  </span>
                </div>
              </div>
            </section>

            {/* Latest Quote */}
            {latestQuote && (
              <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-slate-900">
                    ใบเสนอราคาล่าสุด
                  </h3>
                  <QuoteStatusBadge status={latestQuote.status} />
                </div>
                <div className="grid grid-cols-3 gap-3 text-sm bg-slate-50 rounded-xl p-3.5">
                  <div>
                    <span className="text-xs text-slate-500 block">ค่าแรง</span>
                    <span className="font-semibold text-slate-900">
                      {formatCurrency(latestQuote.laborFee)}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 block">
                      ค่าอะไหล่ประเมิน
                    </span>
                    <span className="font-semibold text-slate-900">
                      {formatCurrency(latestQuote.partsEstimate)}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 block">รวม</span>
                    <span className="font-bold text-sky-700">
                      {formatCurrency(
                        Number(latestQuote.laborFee) +
                          Number(latestQuote.partsEstimate),
                      )}
                    </span>
                  </div>
                </div>
              </section>
            )}

            {/* Warranty */}
            {trackData.warranty && (
              <section className="bg-emerald-50 rounded-2xl border border-emerald-200 p-5 space-y-1">
                <div className="text-sm font-semibold text-emerald-900">
                  รับประกันงานซ่อม
                </div>
                <div className="text-xs text-emerald-800">
                  คุ้มครองตั้งแต่ {formatDate(trackData.warranty.startDate)} ถึง{' '}
                  {formatDate(trackData.warranty.endDate)}
                </div>
              </section>
            )}

            {/* Status Logs */}
            <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
              <h3 className="text-base font-semibold text-slate-900">
                ไทม์ไลน์สถานะงานซ่อม
              </h3>
              <ol className="relative border-l border-slate-200 ml-2 space-y-4 pl-5">
                {trackData.statusLogs.map((log, idx) => (
                  <li key={idx} className="relative">
                    <span className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full bg-sky-600 ring-4 ring-white" />
                    <div className="flex flex-wrap items-center gap-2">
                      <RepairStatusBadge status={log.toStatus} />
                      <span className="text-xs text-slate-500">
                        {formatDateTime(log.changedAt)}
                      </span>
                    </div>
                    {log.note && (
                      <p className="mt-1 text-sm text-slate-700">{log.note}</p>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
