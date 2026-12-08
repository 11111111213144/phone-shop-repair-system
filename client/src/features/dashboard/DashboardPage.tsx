import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Clock,
  QrCode,
  RefreshCw,
  ShoppingCart,
  Smartphone,
  Wrench,
} from 'lucide-react';
import { getDashboardApi, getRevenueReportApi } from '../../api/reports.api';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
} from '../../components/formatters';
import { REPAIR_STATUS_META } from '../../components/repairStatusMeta';
import {
  PaymentMethodBadge,
  RepairStatusBadge,
} from '../../components/StatusBadge';
import {
  REPAIR_STATUS_ORDER,
  USER_ROLES,
  type DashboardSummary,
  type RevenueReport,
} from '../../types';
import { useAuth } from '../auth';

function CustomerPortalDashboard({ fullName }: { fullName: string }) {
  const [tokenInput, setTokenInput] = useState('');
  const navigate = useNavigate();

  function handleTrackSubmit(event: FormEvent) {
    event.preventDefault();
    const cleaned = tokenInput.trim();
    if (!cleaned) {
      navigate('/track');
      return;
    }
    navigate(`/track/${encodeURIComponent(cleaned)}`);
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 py-4">
      <section className="bg-[#0F172A] text-white rounded-2xl p-6 shadow-lg space-y-3">
        <div className="flex items-center gap-2 text-blue-300 text-xs font-semibold">
          <QrCode className="w-4 h-4" /> MobilePro Customer Portal
        </div>
        <h1 className="text-2xl font-bold">สวัสดีคุณ {fullName}</h1>
        <p className="text-sm text-slate-300 leading-relaxed">
          กรอกรหัสติดตามงานซ่อม (Tracking Token) ที่ได้รับจากใบรับซ่อม
          เพื่อตรวจสอบความคืบหน้าและดูใบเสนอราคาได้ทันที
        </p>

        <form
          onSubmit={handleTrackSubmit}
          className="flex flex-col sm:flex-row gap-2.5 pt-2"
        >
          <input
            type="text"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            placeholder="กรอกรหัสติดตามงานซ่อม (เช่น demo-track-quote)"
            className="flex-1 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            ติดตามงานซ่อม
          </button>
        </form>
      </section>
    </div>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const isCustomer = user?.role === USER_ROLES.CUSTOMER;
  const isManager = user?.role === USER_ROLES.MANAGER;

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [revenueReport, setRevenueReport] = useState<RevenueReport | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(() => !isCustomer);
  const [error, setError] = useState<string | null>(null);

  const loadDashboardData = useCallback(async () => {
    if (isCustomer) return;
    setIsLoading(true);
    setError(null);
    try {
      const [dashRes, revRes] = await Promise.all([
        getDashboardApi(),
        isManager
          ? getRevenueReportApi().catch(() => null)
          : Promise.resolve(null),
      ]);
      setSummary(dashRes.data ?? null);
      setRevenueReport(revRes?.data ?? null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูล Dashboard ได้',
      );
    } finally {
      setIsLoading(false);
    }
  }, [isCustomer, isManager]);

  useEffect(() => {
    if (isCustomer) return;
    let cancelled = false;

    Promise.all([
      getDashboardApi(),
      isManager
        ? getRevenueReportApi().catch(() => null)
        : Promise.resolve(null),
    ])
      .then(([dashRes, revRes]) => {
        if (cancelled) return;
        setSummary(dashRes.data ?? null);
        setRevenueReport(revRes?.data ?? null);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : 'ไม่สามารถโหลดข้อมูล Dashboard ได้',
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isCustomer, isManager]);

  if (isCustomer && user) {
    return <CustomerPortalDashboard fullName={user.fullName} />;
  }

  const canAccessSales =
    user?.role === USER_ROLES.MANAGER || user?.role === USER_ROLES.SALES;
  const canAccessTechJobs =
    user?.role === USER_ROLES.MANAGER || user?.role === USER_ROLES.TECHNICIAN;

  const dailyBars = (revenueReport?.dailyBreakdown ?? []).slice(-7);
  const maxDailyVal = Math.max(
    ...dailyBars.map((d) => Math.max(d.salesRevenue, d.repairRevenue)),
    1,
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Dashboard ภาพรวมร้านและศูนย์ซ่อม
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            สรุปยอดขาย สต็อกเครื่อง IMEI สถานะงานซ่อม 8 ขั้นตอน
            และแจ้งเตือนอะไหล่ใกล้หมด
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadDashboardData()}
            className="px-3.5 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> รีเฟรช
          </button>
          {canAccessSales && (
            <>
              <Link
                to="/sales"
                className="px-3.5 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold hover:bg-blue-700 flex items-center gap-1.5"
              >
                <ShoppingCart className="w-3.5 h-3.5" /> เปิดหน้าขาย POS
              </Link>
              <Link
                to="/repairs/new"
                className="px-3.5 py-2 bg-slate-900 text-white rounded-xl text-xs font-semibold hover:bg-slate-800 flex items-center gap-1.5"
              >
                <Wrench className="w-3.5 h-3.5" /> รับเครื่องซ่อม
              </Link>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {isLoading || !summary ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
          กำลังโหลดข้อมูล Dashboard...
        </div>
      ) : (
        <>
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">
                  ยอดขายวันนี้ ({summary.sales.todayCount} บิล)
                </span>
                <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                  <ShoppingCart className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-3 tabular-nums">
                {formatCurrency(summary.sales.todayRevenue)}
              </div>
              <div className="text-xs text-emerald-600 font-medium mt-1 tabular-nums">
                เดือนนี้ {formatCurrency(summary.sales.monthRevenue)} (
                {summary.sales.monthCount} บิล)
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">
                  เครื่องพร้อมขายในสต็อก
                </span>
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
                  <Smartphone className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-3 tabular-nums">
                {summary.devices.inStock} เครื่อง
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                ขายแล้ว {summary.devices.sold} · เครื่องนอก{' '}
                {summary.devices.external}
              </div>
            </div>

            <Link
              to="/repairs"
              className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:border-blue-400 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">
                  งานซ่อมกำลังดำเนินการ
                </span>
                <div className="p-2 rounded-xl bg-amber-50 text-amber-600">
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-3 tabular-nums">
                {summary.repairs.activeCount} เครื่อง
              </div>
              <div className="text-xs text-amber-600 font-medium mt-1 tabular-nums">
                พร้อมรับ {summary.repairs.countsByStatus.ready ?? 0} · ทั้งหมด{' '}
                {summary.repairs.total} งาน
              </div>
            </Link>

            <Link
              to={canAccessTechJobs ? '/parts' : '/repairs'}
              className={`bg-white p-5 rounded-2xl border shadow-sm transition-colors ${
                summary.parts.lowStockCount > 0
                  ? 'border-red-200 hover:border-red-400'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">
                  อะไหล่ใกล้หมดสต็อก
                </span>
                <div
                  className={`p-2 rounded-xl ${
                    summary.parts.lowStockCount > 0
                      ? 'bg-red-50 text-red-600'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4" />
                </div>
              </div>
              <div
                className={`text-2xl font-bold mt-3 tabular-nums ${
                  summary.parts.lowStockCount > 0
                    ? 'text-red-600'
                    : 'text-slate-900'
                }`}
              >
                {summary.parts.lowStockCount} รายการ
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                จากอะไหล่ทั้งหมด {summary.parts.totalParts} รายการ
              </div>
            </Link>
          </div>

          {/* Middle Row: Revenue Chart (Manager) or Repair Overview + Status Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {isManager ? (
              <div className="lg:col-span-8 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      เปรียบเทียบรายได้: ขายเครื่อง vs งานซ่อม
                    </h2>
                    <p className="text-xs text-slate-400">
                      รายได้งานซ่อมสะสม:{' '}
                      {formatCurrency(
                        revenueReport?.summary.repairRevenue ?? 0,
                      )}{' '}
                      · ยอดขายรวม:{' '}
                      {formatCurrency(revenueReport?.summary.salesRevenue ?? 0)}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-xs">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-blue-600" />
                      ขายสินค้า
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-violet-500" />
                      งานซ่อม
                    </span>
                  </div>
                </div>

                {dailyBars.length === 0 ? (
                  <div className="h-48 flex items-center justify-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                    ยังไม่มีข้อมูลรายวันสำหรับแสดงกราฟ
                  </div>
                ) : (
                  <div className="h-52 flex items-end justify-between gap-2 sm:gap-4 pt-4 px-2">
                    {dailyBars.map((d) => (
                      <div
                        key={d.date}
                        className="flex-1 flex flex-col items-center gap-2 h-full justify-end group"
                      >
                        <div className="w-full flex items-end justify-center gap-1 h-40">
                          <div
                            style={{
                              height: `${Math.max(
                                6,
                                (d.salesRevenue / maxDailyVal) * 100,
                              )}%`,
                            }}
                            title={`ขาย: ${formatCurrency(d.salesRevenue)}`}
                            className="w-3 sm:w-5 bg-blue-600 rounded-t-md transition-all group-hover:bg-blue-500"
                          />
                          <div
                            style={{
                              height: `${Math.max(
                                6,
                                (d.repairRevenue / maxDailyVal) * 100,
                              )}%`,
                            }}
                            title={`ซ่อม: ${formatCurrency(d.repairRevenue)}`}
                            className="w-3 sm:w-5 bg-violet-500 rounded-t-md transition-all group-hover:bg-violet-400"
                          />
                        </div>
                        <span className="text-[11px] text-slate-500 font-medium truncate max-w-full">
                          {formatDate(d.date)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="lg:col-span-8 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      ภาพรวม 8 ขั้นตอนศูนย์ซ่อม
                    </h2>
                    <p className="text-xs text-slate-400">
                      จำนวนงานซ่อมแยกตามสถานะปัจจุบัน
                    </p>
                  </div>
                  <Link
                    to="/repairs"
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    เปิดกระดาน Kanban →
                  </Link>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {REPAIR_STATUS_ORDER.map((status) => {
                    const meta = REPAIR_STATUS_META[status];
                    return (
                      <div
                        key={status}
                        className={`rounded-xl border border-slate-200 border-t-4 ${meta.columnAccent} bg-slate-50/70 p-3.5 text-center`}
                      >
                        <div className="text-xl font-bold text-slate-900 tabular-nums">
                          {summary.repairs.countsByStatus[status] ?? 0}
                        </div>
                        <div className="text-[11px] font-medium text-slate-600 mt-0.5">
                          {meta.label}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Status Distribution */}
            <div className="lg:col-span-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900 mb-1">
                  สัดส่วนสถานะงานซ่อม
                </h2>
                <p className="text-xs text-slate-400 mb-4 tabular-nums">
                  ทั้งหมด {summary.repairs.total} ใบงานในระบบ
                </p>
                <div className="space-y-3">
                  {REPAIR_STATUS_ORDER.map((status) => {
                    const count = summary.repairs.countsByStatus[status] ?? 0;
                    if (count === 0) return null;
                    const meta = REPAIR_STATUS_META[status];
                    const pct =
                      summary.repairs.total > 0
                        ? Math.round((count / summary.repairs.total) * 100)
                        : 0;
                    return (
                      <div key={status} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-slate-700 flex items-center gap-1.5">
                            <span
                              className={`w-2 h-2 rounded-full ${meta.dotClass}`}
                            />
                            {meta.label}
                          </span>
                          <span className="font-bold text-slate-900 tabular-nums">
                            {count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            style={{
                              width: `${pct}%`,
                              backgroundColor: meta.hexColor,
                            }}
                            className="h-full rounded-full"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <Link
                to="/repairs"
                className="mt-4 w-full py-2 text-center text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-xl transition-colors"
              >
                เปิดกระดานงานซ่อม (Kanban) →
              </Link>
            </div>
          </div>

          {/* Bottom Row: Recent Repairs & Low Stock + Recent Sales */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Recent Repair Jobs */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  งานซ่อมล่าสุด
                </h3>
                <Link
                  to="/repairs"
                  className="text-xs text-blue-600 font-medium hover:underline"
                >
                  ดูทั้งหมด
                </Link>
              </div>
              {summary.repairs.recentJobs.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  ยังไม่มีงานซ่อมในระบบ
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {summary.repairs.recentJobs.map((job) => (
                    <Link
                      key={job.id}
                      to={`/repairs/${job.id}`}
                      className="p-3.5 hover:bg-slate-50 flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-blue-600 tabular-nums">
                            {job.jobNo}
                          </span>
                          <span className="text-xs font-semibold text-slate-800 truncate">
                            {job.device.product
                              ? `${job.device.product.brand} ${job.device.product.model}`
                              : job.device.modelName || '-'}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 truncate mt-0.5">
                          {job.customer.name} ·{' '}
                          {job.technician?.user.fullName ||
                            'ยังไม่มอบหมายช่าง'}
                        </div>
                      </div>
                      <RepairStatusBadge status={job.status} />
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Low Stock Alert */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  แจ้งเตือนอะไหล่ใกล้หมด
                </h3>
                {canAccessTechJobs && (
                  <Link
                    to="/parts"
                    className="text-xs text-blue-600 font-medium hover:underline"
                  >
                    จัดการคลังอะไหล่
                  </Link>
                )}
              </div>
              <div className="p-4">
                {summary.parts.lowStockItems.length === 0 ? (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-xs font-medium text-emerald-800">
                    สต็อกอะไหล่ทุกรายการอยู่ในเกณฑ์ปกติ
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {summary.parts.lowStockItems.map((part) => (
                      <div
                        key={part.id}
                        className="py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {part.name}
                          </div>
                          <div className="text-slate-400 tabular-nums mt-0.5">
                            {part.partNo} · ขั้นต่ำ {part.minQty}
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-700 tabular-nums">
                          เหลือ {part.stockQty}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Recent Sales */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                รายการขายล่าสุด
              </h3>
              {canAccessSales && (
                <Link
                  to="/sales"
                  className="text-xs text-blue-600 font-medium hover:underline"
                >
                  ไปหน้าขายสินค้า
                </Link>
              )}
            </div>
            {summary.recentSales.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                ยังไม่มีรายการขาย
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[600px]">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="p-3.5 font-semibold">เลขที่บิล</th>
                      <th className="p-3.5 font-semibold">เครื่อง</th>
                      <th className="p-3.5 font-semibold">ลูกค้า</th>
                      <th className="p-3.5 font-semibold">วิธีชำระ</th>
                      <th className="p-3.5 font-semibold text-right">ยอดรวม</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {summary.recentSales.map((sale) => (
                      <tr key={sale.id} className="hover:bg-slate-50/70">
                        <td className="p-3.5">
                          <div className="font-bold text-slate-900 tabular-nums">
                            {sale.saleNo}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {formatDateTime(sale.soldAt)}
                          </div>
                        </td>
                        <td className="p-3.5">
                          <div className="font-semibold text-slate-800">
                            {sale.device.product
                              ? `${sale.device.product.brand} ${sale.device.product.model}`
                              : sale.device.modelName || '-'}
                          </div>
                          <div className="text-[11px] text-slate-400 tabular-nums">
                            {sale.device.imei}
                          </div>
                        </td>
                        <td className="p-3.5 text-slate-700">
                          {sale.customer.name}
                        </td>
                        <td className="p-3.5">
                          <PaymentMethodBadge method={sale.paymentMethod} />
                        </td>
                        <td className="p-3.5 text-right font-bold text-slate-900 tabular-nums">
                          {formatCurrency(sale.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
