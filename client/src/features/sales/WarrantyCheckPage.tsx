import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { checkWarrantyApi } from '../../api/sales.api';
import { formatDate } from '../../components/formatters';
import { DeviceStatusBadge } from '../../components/StatusBadge';
import { WARRANTY_TYPES, type WarrantyCheckResponse } from '../../types';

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
          err instanceof Error ? err.message : 'ไม่พบข้อมูลประกันสำหรับ IMEI นี้',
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
  }, [searchParams]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const cleaned = imeiInput.trim();
    if (!cleaned) {
      setError('กรุณากรอกเลข IMEI');
      setResult(null);
      return;
    }

    setError(null);
    setIsLoading(true);

    if (searchParams.get('imei')?.trim() === cleaned) {
      checkWarrantyApi(cleaned)
        .then((res) => {
          setResult(res.data ?? null);
          setError(null);
        })
        .catch((err) => {
          setResult(null);
          setError(
            err instanceof Error ? err.message : 'ไม่พบข้อมูลประกันสำหรับ IMEI นี้',
          );
        })
        .finally(() => {
          setIsLoading(false);
        });
      return;
    }

    setSearchParams({ imei: cleaned });
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">ตรวจสอบประกัน</h1>
        <p className="text-sm text-slate-600 mt-1">
          ค้นหาด้วยเลข IMEI เพื่อดูสิทธิ์ประกันเครื่องจากการขายและประกันงานซ่อม
        </p>
      </div>

      {/* Search Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex flex-col sm:flex-row gap-3"
      >
        <input
          type="text"
          value={imeiInput}
          onChange={(e) => setImeiInput(e.target.value)}
          placeholder="กรอกเลข IMEI เช่น 356789123456789"
          className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
        />
        <button
          type="submit"
          disabled={isLoading}
          className="rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50 transition-colors cursor-pointer"
        >
          {isLoading ? 'กำลังตรวจสอบ...' : 'ตรวจสอบประกัน'}
        </button>
      </form>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {!result && !error && !isLoading && (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
          กรอกเลข IMEI ด้านบนเพื่อตรวจสอบสถานะการรับประกัน
        </div>
      )}

      {result && (
        <div className="space-y-4">
          {/* Device Info Card */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  {result.device.product
                    ? `${result.device.product.brand} ${result.device.product.model}`
                    : result.device.modelName || 'ไม่ระบุรุ่นเครื่อง'}
                </h2>
                <p className="font-mono text-xs text-slate-500 mt-0.5">
                  IMEI: {result.device.imei}
                </p>
              </div>
              <DeviceStatusBadge status={result.device.status} />
            </div>

            {result.device.customer && (
              <div className="pt-3 border-t border-slate-100 text-sm text-slate-700 flex flex-wrap gap-x-6 gap-y-1">
                <span>
                  <span className="text-slate-500">เจ้าของ:</span>{' '}
                  {result.device.customer.name}
                </span>
                <span>
                  <span className="text-slate-500">เบอร์โทร:</span>{' '}
                  {result.device.customer.phone}
                </span>
              </div>
            )}
          </section>

          {/* Warranties List */}
          <section className="space-y-3">
            <h3 className="text-base font-semibold text-slate-900">
              ประวัติและสิทธิ์การรับประกัน ({result.warranties.length})
            </h3>

            {result.warranties.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-sm text-slate-500">
                เครื่องนี้ยังไม่มีรายการรับประกันในระบบ
              </div>
            ) : (
              result.warranties.map((warranty) => (
                <div
                  key={warranty.id}
                  className={`bg-white rounded-2xl border p-5 shadow-xs space-y-2 ${
                    warranty.isActive
                      ? 'border-emerald-200'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800">
                      {warranty.type === WARRANTY_TYPES.SALE
                        ? 'ประกันเครื่อง (งานขาย)'
                        : 'ประกันงานซ่อม'}
                    </span>

                    <span
                      className={`inline-flex items-center rounded-full px-3 py-0.5 text-xs font-semibold ${
                        warranty.isActive
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {warranty.isActive
                        ? `อยู่ในประกัน (เหลือ ${warranty.daysRemaining} วัน)`
                        : 'หมดประกันแล้ว'}
                    </span>
                  </div>

                  <div className="text-sm text-slate-700 flex flex-wrap gap-x-6 gap-y-1 pt-1">
                    <span>
                      <span className="text-slate-500">เริ่มต้น:</span>{' '}
                      {formatDate(warranty.startDate)}
                    </span>
                    <span>
                      <span className="text-slate-500">สิ้นสุด:</span>{' '}
                      {formatDate(warranty.endDate)}
                    </span>
                    {warranty.sale && (
                      <span>
                        <span className="text-slate-500">เลขที่บิลขาย:</span>{' '}
                        <span className="font-mono font-medium">
                          {warranty.sale.saleNo}
                        </span>
                      </span>
                    )}
                    {warranty.repairJob && (
                      <span>
                        <span className="text-slate-500">เลขใบงานซ่อม:</span>{' '}
                        <span className="font-mono font-medium">
                          {warranty.repairJob.jobNo}
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      )}
    </div>
  );
}
