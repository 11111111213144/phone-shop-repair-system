import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { checkWarrantyApi } from '../../api/sales.api';
import { formatDate } from '../../components/formatters';
import { DeviceStatusBadge } from '../../components/StatusBadge';
import { WARRANTY_TYPES, type WarrantyCheckResponse } from '../../types';

function estimateTotalDays(startDate: string, endDate: string): number {
  const start = new Date(startDate).getTime();
  const end = new Date(endDate).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 365;
  return Math.max(1, Math.round((end - start) / (1000 * 60 * 60 * 24)));
}

export function WarrantyCheckPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialImei = searchParams.get('imei') ?? '';

  const [imeiInput, setImeiInput] = useState(initialImei);
  const [result, setResult] = useState<WarrantyCheckResponse | null>(null);
  const [isLoading, setIsLoading] = useState(() => Boolean(initialImei.trim()));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const paramImei = searchParams.get('imei')?.trim() ?? '';
    if (!paramImei) return;
    let cancelled = false;

    checkWarrantyApi(paramImei)
      .then((res) => {
        if (cancelled) return;
        setImeiInput(paramImei);
        setResult(res.data ?? null);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setImeiInput(paramImei);
        setResult(null);
        setError(
          err instanceof Error
            ? err.message
            : 'ไม่พบข้อมูลประกันสำหรับ IMEI นี้',
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  function runCheck(imei: string) {
    const cleaned = imei.trim();
    if (!cleaned) {
      setError('กรุณากรอกเลข IMEI');
      setResult(null);
      return;
    }

    setError(null);
    setIsLoading(true);
    setImeiInput(cleaned);

    if (searchParams.get('imei')?.trim() === cleaned) {
      checkWarrantyApi(cleaned)
        .then((res) => {
          setResult(res.data ?? null);
          setError(null);
        })
        .catch((err) => {
          setResult(null);
          setError(
            err instanceof Error
              ? err.message
              : 'ไม่พบข้อมูลประกันสำหรับ IMEI นี้',
          );
        })
        .finally(() => {
          setIsLoading(false);
        });
      return;
    }

    setSearchParams({ imei: cleaned });
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    runCheck(imeiInput);
  }

  const deviceModel = result
    ? result.device.product
      ? `${result.device.product.brand} ${result.device.product.model}`
      : result.device.modelName || 'ไม่ระบุรุ่นเครื่อง'
    : '';

  return (
    <div className="max-w-2xl mx-auto space-y-6 py-4">
      {/* Hero */}
      <div className="text-center space-y-2">
        <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center mx-auto">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900">
          ตรวจสอบสถานะการรับประกัน
        </h1>
        <p className="text-xs text-slate-500">
          กรอกเลข IMEI 15 หลัก เพื่อเช็กสิทธิ์ประกันตัวเครื่องจากการขายและประกันงานซ่อม
        </p>
      </div>

      {/* Pill Search Form */}
      <form
        onSubmit={handleSubmit}
        className="flex gap-2 bg-white p-2 rounded-2xl border border-slate-200 shadow-sm"
      >
        <input
          type="text"
          value={imeiInput}
          onChange={(e) => setImeiInput(e.target.value)}
          placeholder="กรอกเลข IMEI 15 หลัก เช่น 358901234567804"
          className="flex-1 px-4 py-2.5 text-sm outline-none tabular-nums"
        />
        <button
          type="submit"
          disabled={isLoading}
          className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold rounded-xl text-sm cursor-pointer"
        >
          {isLoading ? 'กำลังตรวจสอบ...' : 'ตรวจสอบ'}
        </button>
      </form>

      {/* Quick Test Samples */}
      <div className="flex flex-wrap justify-center gap-2 text-xs">
        <span className="text-slate-400">ลองคลิกทดสอบ:</span>
        <button
          type="button"
          onClick={() => runCheck('358901234567804')}
          className="text-blue-600 hover:underline tabular-nums cursor-pointer"
        >
          358901234567804 (ประกันขาย)
        </button>
        <span className="text-slate-300">·</span>
        <button
          type="button"
          onClick={() => runCheck('359100000000001')}
          className="text-emerald-600 hover:underline tabular-nums cursor-pointer"
        >
          359100000000001 (ประกันงานซ่อม)
        </button>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 text-center">
          {error}
        </div>
      )}

      {!result && !error && !isLoading && (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-400">
          กรอกเลข IMEI ด้านบนหรือคลิกตัวอย่างเพื่อตรวจสอบสถานะการรับประกัน
        </div>
      )}

      {result && (
        <div className="space-y-4">
          {/* Device Summary */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-base font-bold text-slate-900">
                {deviceModel}
              </div>
              <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                IMEI: {result.device.imei}
                {result.device.customer
                  ? ` · เจ้าของ: ${result.device.customer.name} (${result.device.customer.phone})`
                  : ''}
              </div>
            </div>
            <DeviceStatusBadge status={result.device.status} />
          </div>

          {result.warranties.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              เครื่องนี้ยังไม่มีรายการรับประกันในระบบ
            </div>
          ) : (
            result.warranties.map((warranty) => {
              const totalDays = estimateTotalDays(
                warranty.startDate,
                warranty.endDate,
              );
              const pct = warranty.isActive
                ? Math.min(
                    100,
                    Math.max(
                      4,
                      Math.round((warranty.daysRemaining / totalDays) * 100),
                    ),
                  )
                : 0;

              return (
                <div
                  key={warranty.id}
                  className={`bg-white p-6 rounded-2xl border-2 shadow-sm space-y-4 ${
                    warranty.isActive ? 'border-emerald-500' : 'border-red-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-slate-400">
                        {warranty.type === WARRANTY_TYPES.SALE
                          ? `ประกันตัวเครื่อง (${warranty.sale?.saleNo ?? 'งานขาย'})`
                          : `ประกันงานซ่อม (${warranty.repairJob?.jobNo ?? 'งานซ่อม'})`}
                      </div>
                      <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                        {deviceModel}
                      </h3>
                      <div className="text-xs text-slate-500 tabular-nums">
                        IMEI: {result.device.imei}
                      </div>
                    </div>

                    <span
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 ${
                        warranty.isActive
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {warranty.isActive ? 'อยู่ในประกัน' : 'หมดประกันแล้ว'}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex flex-wrap justify-between gap-2 text-xs font-semibold">
                      <span className="text-slate-600">
                        เริ่ม: {formatDate(warranty.startDate)} · สิ้นสุด:{' '}
                        {formatDate(warranty.endDate)}
                      </span>
                      <span
                        className={
                          warranty.isActive
                            ? 'text-emerald-600 tabular-nums'
                            : 'text-red-500'
                        }
                      >
                        {warranty.isActive
                          ? `เหลืออีก ${warranty.daysRemaining} วัน`
                          : 'หมดอายุแล้ว'}
                      </span>
                    </div>
                    <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${pct}%` }}
                        className={`h-full rounded-full ${
                          warranty.isActive ? 'bg-emerald-500' : 'bg-red-400'
                        }`}
                      />
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
