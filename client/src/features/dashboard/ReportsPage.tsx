import { useEffect, useState, type FormEvent } from 'react';
import { getRevenueReportApi } from '../../api/reports.api';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
} from '../../components/formatters';
import { PaymentMethodBadge } from '../../components/StatusBadge';
import type { RevenueReport } from '../../types';

function toInputDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function ReportsPage() {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [activeRange, setActiveRange] = useState<{ from?: string; to?: string }>({});

  const [report, setReport] = useState<RevenueReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    getRevenueReportApi(activeRange)
      .then((res) => {
        if (cancelled) return;
        setReport(res.data ?? null);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : 'ไม่สามารถโหลดรายงานรายได้ได้',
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
  }, [activeRange]);

  function applyRange(from?: string, to?: string) {
    setIsLoading(true);
    setFromDate(from ?? '');
    setToDate(to ?? '');
    setActiveRange({
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    });
  }

  function handleFilterSubmit(event: FormEvent) {
    event.preventDefault();
    applyRange(fromDate || undefined, toDate || undefined);
  }

  function handleQuickPreset(preset: 'all' | '7d' | '30d' | 'month') {
    const now = new Date();
    const today = toInputDate(now);
    if (preset === 'all') {
      applyRange(undefined, undefined);
      return;
    }
    if (preset === 'month') {
      const start = toInputDate(new Date(now.getFullYear(), now.getMonth(), 1));
      applyRange(start, today);
      return;
    }
    const daysBack = preset === '7d' ? 6 : 29;
    const start = new Date(now);
    start.setDate(start.getDate() - daysBack);
    applyRange(toInputDate(start), today);
  }

  function handleExportCsv() {
    if (!report) return;
    const rows = [
      ['Date', 'Sales Revenue', 'Repair Revenue', 'Total Revenue'],
      ...report.dailyBreakdown.map((d) => [
        d.date,
        String(d.salesRevenue),
        String(d.repairRevenue),
        String(d.totalRevenue),
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([`\uFEFF${csv}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `revenue-report-${report.range.from || 'all'}-to-${report.range.to || 'all'}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const maxDailyRevenue = report
    ? Math.max(...report.dailyBreakdown.map((d) => d.totalRevenue), 1)
    : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            รายงานรายได้การขายและงานซ่อม
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            วิเคราะห์รายได้แยกตามช่วงเวลา ช่องทางการชำระเงิน และผลงานรายช่าง (เฉพาะ Manager)
          </p>
        </div>

        <button
          type="button"
          disabled={!report}
          onClick={handleExportCsv}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 self-start sm:self-auto cursor-pointer"
        >
          ส่งออก CSV
        </button>
      </div>

      {/* Date Filters */}
      <form
        onSubmit={handleFilterSubmit}
        className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4"
      >
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleQuickPreset('all')}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            ทั้งหมด
          </button>
          <button
            type="button"
            onClick={() => handleQuickPreset('7d')}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            7 วันล่าสุด
          </button>
          <button
            type="button"
            onClick={() => handleQuickPreset('30d')}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            30 วันล่าสุด
          </button>
          <button
            type="button"
            onClick={() => handleQuickPreset('month')}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            เดือนนี้
          </button>
        </div>

        <div className="flex flex-wrap items-end gap-2.5">
          <div>
            <label
              htmlFor="report-from"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              ตั้งแต่วันที่
            </label>
            <input
              id="report-from"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-sky-500 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="report-to"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              ถึงวันที่
            </label>
            <input
              id="report-to"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-sky-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={isLoading}
            className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
          >
            ดูรายงาน
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {isLoading || !report ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          กำลังประมวลผลรายงานรายได้...
        </div>
      ) : (
        <>
          {/* Summary KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-900/15 p-5 space-y-1">
              <p className="text-xs font-medium text-slate-500">รายได้รวมทั้งหมด</p>
              <p className="text-2xl font-bold text-slate-900">
                {formatCurrency(report.summary.grandTotalRevenue)}
              </p>
              <p className="text-xs text-slate-500">
                ขาย {report.summary.salesCount} เครื่อง · ซ่อม{' '}
                {report.summary.repairCompletedCount} งาน
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-sky-200 p-5 space-y-1">
              <p className="text-xs font-medium text-sky-700">
                รายได้จากการขาย ({report.summary.salesCount} บิล)
              </p>
              <p className="text-2xl font-bold text-sky-700">
                {formatCurrency(report.summary.salesRevenue)}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-emerald-200 p-5 space-y-1">
              <p className="text-xs font-medium text-emerald-700">
                รายได้จากศูนย์ซ่อม ({report.summary.repairCompletedCount} งาน)
              </p>
              <p className="text-2xl font-bold text-emerald-700">
                {formatCurrency(report.summary.repairRevenue)}
              </p>
              <p className="text-xs text-slate-500">
                ค่าแรง {formatCurrency(report.summary.repairLaborRevenue)} ·
                อะไหล่ {formatCurrency(report.summary.repairPartsRevenue)}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-amber-200 p-5 space-y-1">
              <p className="text-xs font-medium text-amber-700">
                มูลค่าอะไหล่ที่เบิกจริง
              </p>
              <p className="text-2xl font-bold text-amber-700">
                {formatCurrency(report.summary.issuedPartsTotal)}
              </p>
            </div>
          </div>

          {/* Chart & Payment Breakdown */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <section className="xl:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  รายได้รายวัน (ขายสินค้า vs งานซ่อม)
                </h2>
                <div className="flex items-center gap-3 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-xs bg-sky-500" />
                    งานขาย
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-xs bg-emerald-500" />
                    งานซ่อม
                  </span>
                </div>
              </div>

              {report.dailyBreakdown.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
                  ไม่มีข้อมูลรายได้ในช่วงเวลาที่เลือก
                </div>
              ) : (
                <div className="space-y-3">
                  {report.dailyBreakdown.map((day) => {
                    const salesPct = Math.round(
                      (day.salesRevenue / maxDailyRevenue) * 100,
                    );
                    const repairPct = Math.round(
                      (day.repairRevenue / maxDailyRevenue) * 100,
                    );
                    return (
                      <div key={day.date} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-mono text-slate-600">
                            {day.date}
                          </span>
                          <span className="font-semibold text-slate-900">
                            {formatCurrency(day.totalRevenue)}
                          </span>
                        </div>
                        <div className="h-4 w-full rounded-full bg-slate-100 overflow-hidden flex">
                          {salesPct > 0 && (
                            <div
                              style={{ width: `${salesPct}%` }}
                              className="bg-sky-500 h-full"
                              title={`งานขาย ${formatCurrency(day.salesRevenue)}`}
                            />
                          )}
                          {repairPct > 0 && (
                            <div
                              style={{ width: `${repairPct}%` }}
                              className="bg-emerald-500 h-full"
                              title={`งานซ่อม ${formatCurrency(day.repairRevenue)}`}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Payment Breakdown & Technician Summary */}
            <div className="xl:col-span-4 space-y-5">
              <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h2 className="text-base font-semibold text-slate-900">
                  ยอดขายแยกตามวิธีชำระเงิน
                </h2>
                {report.salesByPaymentMethod.length === 0 ? (
                  <p className="text-sm text-slate-500">ยังไม่มีรายการขาย</p>
                ) : (
                  <div className="space-y-2.5">
                    {report.salesByPaymentMethod.map((item) => (
                      <div
                        key={item.method}
                        className="flex items-center justify-between gap-2 text-sm"
                      >
                        <div className="flex items-center gap-2">
                          <PaymentMethodBadge method={item.method} />
                          <span className="text-xs text-slate-500">
                            ({item.count} บิล)
                          </span>
                        </div>
                        <span className="font-semibold text-slate-900">
                          {formatCurrency(item.total)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h2 className="text-base font-semibold text-slate-900">
                  สรุปผลงานซ่อมรายช่าง
                </h2>
                {report.technicianSummary.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    ยังไม่มีงานซ่อมที่ส่งมอบแล้ว
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 text-sm">
                    {report.technicianSummary.map((tech) => (
                      <div
                        key={tech.technicianId}
                        className="py-2 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-medium text-slate-900">
                            {tech.technicianName}
                          </div>
                          <div className="text-xs text-slate-500">
                            ปิดงาน {tech.completedJobs} เครื่อง
                          </div>
                        </div>
                        <span className="font-semibold text-emerald-700">
                          {formatCurrency(tech.totalRevenue)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>

          {/* Detail Tables */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h2 className="text-base font-semibold text-slate-900">
                รายละเอียดงานขาย ({report.sales.length})
              </h2>
              {report.sales.length === 0 ? (
                <p className="text-sm text-slate-500">ไม่มีรายการขาย</p>
              ) : (
                <div className="overflow-x-auto -mx-5 px-5">
                  <table className="w-full text-left text-xs border-collapse min-w-[460px]">
                    <thead>
                      <tr className="border-b border-slate-200 font-semibold uppercase text-slate-500">
                        <th className="py-2 pr-2">เลขบิล / วันที่</th>
                        <th className="py-2 pr-2">สินค้า / ลูกค้า</th>
                        <th className="py-2 text-right">ยอดขาย</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.sales.map((s) => (
                        <tr key={s.id}>
                          <td className="py-2.5 pr-2">
                            <div className="font-mono font-semibold text-slate-900">
                              {s.saleNo}
                            </div>
                            <div className="text-slate-500">
                              {formatDateTime(s.soldAt)}
                            </div>
                          </td>
                          <td className="py-2.5 pr-2">
                            <div className="font-medium text-slate-900">
                              {s.deviceLabel}
                            </div>
                            <div className="text-slate-500">
                              {s.customerName}
                            </div>
                          </td>
                          <td className="py-2.5 text-right font-semibold text-slate-900">
                            {formatCurrency(s.total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h2 className="text-base font-semibold text-slate-900">
                รายละเอียดงานซ่อมที่ส่งมอบแล้ว ({report.completedRepairs.length})
              </h2>
              {report.completedRepairs.length === 0 ? (
                <p className="text-sm text-slate-500">
                  ไม่มีงานซ่อมที่ส่งมอบในช่วงเวลานี้
                </p>
              ) : (
                <div className="overflow-x-auto -mx-5 px-5">
                  <table className="w-full text-left text-xs border-collapse min-w-[480px]">
                    <thead>
                      <tr className="border-b border-slate-200 font-semibold uppercase text-slate-500">
                        <th className="py-2 pr-2">เลขใบงาน / ส่งมอบ</th>
                        <th className="py-2 pr-2">เครื่อง / ช่าง</th>
                        <th className="py-2 pr-2 text-right">ค่าแรง+อะไหล่</th>
                        <th className="py-2 text-right">รวม</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.completedRepairs.map((r) => (
                        <tr key={r.id}>
                          <td className="py-2.5 pr-2">
                            <div className="font-mono font-semibold text-slate-900">
                              {r.jobNo}
                            </div>
                            <div className="text-slate-500">
                              {formatDate(r.deliveredAt)}
                            </div>
                          </td>
                          <td className="py-2.5 pr-2">
                            <div className="font-medium text-slate-900">
                              {r.deviceLabel}
                            </div>
                            <div className="text-slate-500">
                              {r.technicianName}
                            </div>
                          </td>
                          <td className="py-2.5 pr-2 text-right text-slate-600">
                            {formatCurrency(r.laborFee)} +{' '}
                            {formatCurrency(r.partsCharge)}
                          </td>
                          <td className="py-2.5 text-right font-semibold text-emerald-700">
                            {formatCurrency(r.totalRevenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
