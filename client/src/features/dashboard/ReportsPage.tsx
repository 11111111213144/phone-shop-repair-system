import { useEffect, useState, type FormEvent } from 'react';
import { Download } from 'lucide-react';
import { getRevenueReportApi } from '../../api/reports.api';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
} from '../../components/formatters';
import { PaymentMethodBadge } from '../../components/StatusBadge';
import { useToast } from '../../components/useToast';
import type { RevenueReport } from '../../types';

function toInputDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function ReportsPage() {
  const { addToast } = useToast();

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [activeRange, setActiveRange] = useState<{ from?: string; to?: string }>(
    {},
  );
  const [tab, setTab] = useState<'revenue' | 'technicians'>('revenue');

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
        if (!cancelled) setIsLoading(false);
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
    const filename = `revenue-report-${report.range.from || 'all'}-to-${report.range.to || 'all'}.csv`;
    const blob = new Blob([`\uFEFF${csv}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    addToast('ส่งออกรายงานสำเร็จ', `ดาวน์โหลดไฟล์ ${filename}`, 'success');
  }

  const maxDailyRevenue = report
    ? Math.max(...report.dailyBreakdown.map((d) => d.totalRevenue), 1)
    : 1;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            รายงานรายได้ขาย / งานซ่อม &amp; ผลงานช่าง
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            วิเคราะห์รายได้แยกตามช่วงเวลา ช่องทางชำระเงิน และสรุปผลงานรายช่าง
          </p>
        </div>

        <button
          type="button"
          disabled={!report}
          onClick={handleExportCsv}
          className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 self-start cursor-pointer"
        >
          <Download className="w-4 h-4" /> Export CSV
        </button>
      </div>

      {/* Filter Bar */}
      <form
        onSubmit={handleFilterSubmit}
        className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4 shadow-xs"
      >
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all' as const, label: 'ทั้งหมด' },
            { id: '7d' as const, label: '7 วันล่าสุด' },
            { id: '30d' as const, label: '30 วันล่าสุด' },
            { id: 'month' as const, label: 'เดือนนี้' },
          ].map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleQuickPreset(preset.id)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-end gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              ตั้งแต่วันที่
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              ถึงวันที่
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs outline-none focus:border-blue-500"
            />
          </div>
          <button
            type="submit"
            disabled={isLoading}
            className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            ดูรายงาน
          </button>
        </div>
      </form>

      {/* Segmented Tabs */}
      <div className="flex gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 w-fit">
        <button
          type="button"
          onClick={() => setTab('revenue')}
          className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
            tab === 'revenue'
              ? 'bg-blue-600 text-white'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          สรุปรายได้ &amp; รายการขาย/ซ่อม
        </button>
        <button
          type="button"
          onClick={() => setTab('technicians')}
          className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
            tab === 'technicians'
              ? 'bg-blue-600 text-white'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          ผลงานซ่อมรายช่าง
        </button>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {isLoading || !report ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">
          กำลังประมวลผลรายงานรายได้...
        </div>
      ) : tab === 'revenue' ? (
        <>
          {/* Summary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#0F172A] text-white p-5 rounded-2xl space-y-1.5">
              <div className="text-xs text-slate-400">รายได้รวมทั้งหมด</div>
              <div className="text-2xl font-bold text-emerald-400 tabular-nums">
                {formatCurrency(report.summary.grandTotalRevenue)}
              </div>
              <div className="text-xs text-slate-400 tabular-nums">
                ขาย {report.summary.salesCount} เครื่อง · ซ่อม{' '}
                {report.summary.repairCompletedCount} งาน
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-1.5">
              <div className="text-xs text-slate-500">รายได้จากการขาย</div>
              <div className="text-2xl font-bold text-blue-600 tabular-nums">
                {formatCurrency(report.summary.salesRevenue)}
              </div>
              <div className="text-xs text-slate-400 tabular-nums">
                ทั้งหมด {report.summary.salesCount} บิล
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-1.5">
              <div className="text-xs text-slate-500">รายได้ศูนย์ซ่อม</div>
              <div className="text-2xl font-bold text-violet-600 tabular-nums">
                {formatCurrency(report.summary.repairRevenue)}
              </div>
              <div className="text-xs text-slate-500 tabular-nums">
                ค่าแรง {formatCurrency(report.summary.repairLaborRevenue)} ·
                อะไหล่ {formatCurrency(report.summary.repairPartsRevenue)}
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-1.5">
              <div className="text-xs text-slate-500">
                มูลค่าอะไหล่ที่เบิกจริง
              </div>
              <div className="text-2xl font-bold text-amber-600 tabular-nums">
                {formatCurrency(report.summary.issuedPartsTotal)}
              </div>
              <div className="text-xs text-slate-400">
                รวมยอดเบิกเข้างานซ่อมที่ปิดงานแล้ว
              </div>
            </div>
          </div>

          {/* Daily Breakdown & Payment Breakdown */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <section className="xl:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  รายได้รายวัน (ขายสินค้า vs งานซ่อม)
                </h2>
                <div className="flex items-center gap-3 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-xs bg-blue-600" />
                    งานขาย
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-xs bg-violet-500" />
                    งานซ่อม
                  </span>
                </div>
              </div>

              {report.dailyBreakdown.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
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
                          <span className="text-slate-500 font-medium">
                            {formatDate(day.date)}
                          </span>
                          <span className="font-bold text-slate-900 tabular-nums">
                            {formatCurrency(day.totalRevenue)}
                          </span>
                        </div>
                        <div className="h-3.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
                          {salesPct > 0 && (
                            <div
                              style={{ width: `${salesPct}%` }}
                              className="bg-blue-600 h-full"
                              title={`งานขาย ${formatCurrency(day.salesRevenue)}`}
                            />
                          )}
                          {repairPct > 0 && (
                            <div
                              style={{ width: `${repairPct}%` }}
                              className="bg-violet-500 h-full"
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

            <section className="xl:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900">
                ยอดขายแยกตามวิธีชำระเงิน
              </h2>
              {report.salesByPaymentMethod.length === 0 ? (
                <p className="text-xs text-slate-400">ยังไม่มีรายการขาย</p>
              ) : (
                <div className="space-y-2.5">
                  {report.salesByPaymentMethod.map((item) => (
                    <div
                      key={item.method}
                      className="flex items-center justify-between gap-2 text-xs p-2.5 bg-slate-50 rounded-xl"
                    >
                      <div className="flex items-center gap-2">
                        <PaymentMethodBadge method={item.method} />
                        <span className="text-slate-500 tabular-nums">
                          ({item.count} บิล)
                        </span>
                      </div>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {formatCurrency(item.total)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Detail Tables */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="p-4 border-b border-slate-100">
                <h2 className="text-sm font-bold text-slate-900">
                  รายละเอียดงานขาย ({report.sales.length})
                </h2>
              </div>
              {report.sales.length === 0 ? (
                <p className="p-6 text-xs text-slate-400 text-center">
                  ไม่มีรายการขาย
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[460px]">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="p-3">เลขบิล / วันที่</th>
                        <th className="p-3">สินค้า / ลูกค้า</th>
                        <th className="p-3 text-right">ยอดขาย</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.sales.map((s) => (
                        <tr key={s.id}>
                          <td className="p-3">
                            <div className="font-bold tabular-nums text-slate-900">
                              {s.saleNo}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {formatDateTime(s.soldAt)}
                            </div>
                          </td>
                          <td className="p-3">
                            <div className="font-semibold text-slate-800">
                              {s.deviceLabel}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {s.customerName}
                            </div>
                          </td>
                          <td className="p-3 text-right font-bold tabular-nums text-slate-900">
                            {formatCurrency(s.total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="p-4 border-b border-slate-100">
                <h2 className="text-sm font-bold text-slate-900">
                  รายละเอียดงานซ่อมที่ส่งมอบแล้ว (
                  {report.completedRepairs.length})
                </h2>
              </div>
              {report.completedRepairs.length === 0 ? (
                <p className="p-6 text-xs text-slate-400 text-center">
                  ยังไม่มีงานซ่อมที่ส่งมอบแล้ว
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[480px]">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="p-3">เลขใบงาน / ช่าง</th>
                        <th className="p-3">เครื่อง / ลูกค้า</th>
                        <th className="p-3 text-right">ยอดซ่อม</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.completedRepairs.map((r) => (
                        <tr key={r.id}>
                          <td className="p-3">
                            <div className="font-bold tabular-nums text-blue-600">
                              {r.jobNo}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {r.technicianName}
                            </div>
                          </td>
                          <td className="p-3">
                            <div className="font-semibold text-slate-800">
                              {r.deviceLabel}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {r.customerName}
                            </div>
                          </td>
                          <td className="p-3 text-right font-bold tabular-nums text-emerald-700">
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
      ) : (
        /* Technicians Tab */
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900">
              สรุปผลงานซ่อมรายช่าง
            </h2>
          </div>
          {report.technicianSummary.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              ยังไม่มีงานซ่อมที่ส่งมอบแล้วในช่วงเวลานี้
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="p-3.5 font-semibold">ชื่อช่างซ่อม</th>
                  <th className="p-3.5 font-semibold text-center">
                    งานที่ปิดแล้ว
                  </th>
                  <th className="p-3.5 font-semibold text-right">
                    ยอดรายได้รวมจากงานซ่อม
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.technicianSummary.map((tech) => (
                  <tr key={tech.technicianId} className="hover:bg-slate-50/70">
                    <td className="p-3.5 font-bold text-slate-900">
                      {tech.technicianName}
                    </td>
                    <td className="p-3.5 text-center tabular-nums">
                      {tech.completedJobs} เครื่อง
                    </td>
                    <td className="p-3.5 text-right font-bold text-emerald-600 tabular-nums">
                      {formatCurrency(tech.totalRevenue)}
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
