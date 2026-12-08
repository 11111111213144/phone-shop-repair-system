import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Phone,
  QrCode,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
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
import { useAuth } from '../auth';
import { CustomerRepairTrackingPage } from './CustomerRepairTrackingPage';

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
  { status: REPAIR_STATUS.REJECTED, label: 'ยกเลิกการซ่อม' },
  { status: REPAIR_STATUS.READY, label: 'พร้อมรับเครื่องคืน' },
  { status: REPAIR_STATUS.DELIVERED, label: 'ส่งมอบคืนเรียบร้อย' },
];

const SAMPLE_TOKENS = [
  { token: 'demo-track-quote', label: 'รออนุมัติราคา' },
  { token: 'demo-track-repairing', label: 'กำลังซ่อม' },
  { token: 'demo-track-ready', label: 'พร้อมรับเครื่อง' },
  { token: 'demo-track-delivered', label: 'ส่งมอบ + ประกัน' },
];

export function PublicTrackingPage() {
  const { token } = useParams<{ token: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [tokenInput, setTokenInput] = useState(token ?? '');
  const [trackData, setTrackData] = useState<PublicRepairTrack | null>(null);
  const [isLoading, setIsLoading] = useState(() => !user && Boolean(token?.trim()));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) return;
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
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, user]);

  if (user) {
    return <CustomerRepairTrackingPage initialToken={token} />;
  }

  function openToken(targetToken: string) {
    const cleaned = targetToken.trim();
    if (!cleaned) {
      setError('กรุณากรอกรหัสติดตามงานซ่อม');
      setTrackData(null);
      return;
    }

    setError(null);
    setIsLoading(true);
    setTokenInput(cleaned);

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

  function handleSearch(event: FormEvent) {
    event.preventDefault();
    openToken(tokenInput);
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
  const deviceLabel = trackData
    ? trackData.device.product
      ? `${trackData.device.product.brand} ${trackData.device.product.model}`
      : trackData.device.modelName || 'ไม่ระบุรุ่น'
    : '';

  return (
    <div className="min-h-screen bg-[#F8FAFC] py-6 px-4 space-y-5">
      {/* Top Controls Bar */}
      <div className="max-w-3xl mx-auto bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900">
                ติดตามสถานะงานซ่อม (Customer Portal)
              </h1>
              <p className="text-xs text-slate-500">
                กรอกรหัสติดตามงานจากใบรับซ่อมหรือสแกน QR Code
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="px-3 py-1.5 bg-slate-900 text-white rounded-xl text-xs font-semibold"
            >
              เข้าสู่ระบบ
            </Link>
          </div>
        </div>

        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            type="text"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            placeholder="กรอกรหัสติดตามงานซ่อม (Tracking Token)..."
            className="flex-1 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono outline-none focus:bg-white focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={isLoading}
            className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs cursor-pointer"
          >
            {isLoading ? 'กำลังค้นหา...' : 'ตรวจสอบ'}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-400">ตัวอย่างรหัสติดตาม:</span>
          {SAMPLE_TOKENS.map((s) => (
            <button
              key={s.token}
              type="button"
              onClick={() => openToken(s.token)}
              className="px-2.5 py-1 bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 rounded-lg font-medium cursor-pointer"
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="max-w-lg mx-auto rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 text-center">
          {error}
        </div>
      )}

      {!trackData && !isLoading && !error && (
        <div className="max-w-md mx-auto bg-white p-10 rounded-2xl border border-dashed border-slate-300 text-center text-sm text-slate-400">
          กรอกรหัสติดตามงานซ่อมด้านบน หรือคลิกตัวอย่างเพื่อดูความคืบหน้า
        </div>
      )}

      {trackData && (
        <div className="max-w-3xl mx-auto rounded-2xl border border-slate-200 bg-[#F8FAFC] shadow-sm overflow-hidden">
            {/* Mobile Portal Header */}
            <div className="bg-[#0F172A] text-white p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Smartphone className="w-5 h-5 text-blue-400" />
                  <span className="font-bold text-sm">MobilePro Service</span>
                </div>
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-600 tabular-nums">
                  {trackData.jobNo}
                </span>
              </div>
              <div className="mt-4">
                <div className="text-lg font-bold">{deviceLabel}</div>
                <div className="text-xs text-slate-400 mt-0.5">
                  รับเครื่อง: {formatDateTime(trackData.receivedAt)}
                </div>
                <div className="mt-2">
                  <RepairStatusBadge status={trackData.status} />
                </div>
              </div>
            </div>

            <div className="p-4 space-y-4">
              {/* Stepper Progress */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
                <div className="text-xs font-bold text-slate-900">
                  สถานะการซ่อมล่าสุด
                </div>
                <div className="space-y-3 pl-1">
                  {steps.map((step, idx) => {
                    const done =
                      activeStepIndex >= 0 && idx < activeStepIndex;
                    const active = idx === activeStepIndex;
                    return (
                      <div
                        key={step.status}
                        className="flex items-center gap-3"
                      >
                        <div
                          className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-[10px] font-bold ${
                            done
                              ? 'bg-emerald-500 text-white'
                              : active
                                ? 'bg-blue-600 text-white ring-4 ring-blue-100'
                                : 'bg-slate-200 text-slate-400'
                          }`}
                        >
                          {done ? <Check className="w-3 h-3" /> : idx + 1}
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

              {/* Symptom & Diagnosis */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-2 text-xs">
                <div>
                  <span className="text-slate-400 block">อาการเสียที่แจ้ง</span>
                  <span className="font-semibold text-slate-900">
                    {trackData.symptom}
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-100">
                  <span className="text-slate-400 block">ผลการตรวจเช็ก</span>
                  <span className="font-semibold text-slate-900">
                    {trackData.diagnosis || 'อยู่ระหว่างช่างตรวจเช็กอาการ'}
                  </span>
                </div>
              </div>

              {/* Quote Card */}
              {latestQuote && (
                <div
                  className={`p-4 rounded-2xl border-2 space-y-3 ${
                    latestQuote.status === 'pending'
                      ? 'bg-amber-50 border-amber-400'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900">
                      {latestQuote.status === 'pending' && (
                        <AlertTriangle className="w-4 h-4 text-amber-600" />
                      )}
                      ใบเสนอราคาซ่อมล่าสุด
                    </div>
                    <QuoteStatusBadge status={latestQuote.status} />
                  </div>

                  <div className="bg-white p-3 rounded-xl border border-slate-200/80 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">ค่าบริการ / ค่าแรง</span>
                      <span className="font-bold tabular-nums">
                        {formatCurrency(latestQuote.laborFee)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">ค่าอะไหล่ประเมิน</span>
                      <span className="font-bold tabular-nums">
                        {formatCurrency(latestQuote.partsEstimate)}
                      </span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-slate-100 text-sm font-bold text-blue-700">
                      <span>รวมทั้งสิ้น</span>
                      <span className="tabular-nums">
                        {formatCurrency(
                          Number(latestQuote.laborFee) +
                            Number(latestQuote.partsEstimate),
                        )}
                      </span>
                    </div>
                  </div>

                  {latestQuote.status === 'pending' && (
                    <div className="text-[11px] text-amber-800 leading-relaxed">
                      กรุณาติดต่อพนักงานหน้าร้านหรือโทรแจ้งยืนยันการอนุมัติซ่อม
                      เพื่อให้ช่างเริ่มดำเนินการทันที
                    </div>
                  )}
                </div>
              )}

              {/* Ready Banner */}
              {trackData.status === REPAIR_STATUS.READY && (
                <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-300 space-y-1 text-center">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                  <div className="font-bold text-emerald-900 text-sm">
                    เครื่องพร้อมรับแล้ว!
                  </div>
                  <div className="text-xs text-emerald-700">
                    กรุณานำใบรับซ่อมหรือรหัสติดตามมารับเครื่องได้ที่หน้าร้าน
                  </div>
                </div>
              )}

              {/* Warranty Banner */}
              {trackData.warranty && (
                <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-200 space-y-1 text-xs">
                  <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    รับประกันงานซ่อม
                  </div>
                  <div className="text-emerald-800">
                    คุ้มครองตั้งแต่ {formatDate(trackData.warranty.startDate)}{' '}
                    ถึง {formatDate(trackData.warranty.endDate)}
                  </div>
                </div>
              )}

              {/* Timeline Logs */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
                <div className="text-xs font-bold text-slate-900">
                  ไทม์ไลน์ประวัติสถานะ
                </div>
                <ol className="relative border-l-2 border-slate-200 ml-2 space-y-3 pl-4">
                  {trackData.statusLogs.map((log, idx) => (
                    <li key={idx} className="relative">
                      <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-blue-600 ring-4 ring-white" />
                      <div className="flex flex-wrap items-center gap-2">
                        <RepairStatusBadge status={log.toStatus} />
                        <span className="text-[11px] text-slate-400">
                          {formatDateTime(log.changedAt)}
                        </span>
                      </div>
                      {log.note && (
                        <p className="mt-1 text-xs text-slate-700">{log.note}</p>
                      )}
                    </li>
                  ))}
                </ol>
              </div>

              <a
                href="tel:021234567"
                className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5" /> โทรติดต่อสอบถามศูนย์ซ่อม
              </a>
            </div>
        </div>
      )}
    </div>
  );
}
