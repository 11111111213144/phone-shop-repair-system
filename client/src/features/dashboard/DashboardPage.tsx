import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getDashboardApi } from '../../api/reports.api';
import { formatCurrency, formatDateTime } from '../../components/formatters';
import { REPAIR_STATUS_META } from '../../components/repairStatusMeta';
import {
  PaymentMethodBadge,
  RepairStatusBadge,
} from '../../components/StatusBadge';
import {
  REPAIR_STATUS_ORDER,
  USER_ROLES,
  type DashboardSummary,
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
    <div className="max-w-2xl space-y-6">
      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-3">
        <h1 className="text-2xl font-bold text-slate-900">
          ยินดีต้อนรับ, {fullName}
        </h1>
        <p className="text-sm text-slate-600">
          คุณสามารถกรอกรหัสติดตาม (Tracking Token) จากใบรับซ่อมเพื่อตรวจสอบความคืบหน้าของเครื่องซ่อมได้ทันที
        </p>

        <form onSubmit={handleTrackSubmit} className="flex flex-col sm:flex-row gap-2.5 pt-2">
          <input
            type="text"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            placeholder="กรอกรหัสติดตามงานซ่อม..."
            className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          />
          <button
            type="submit"
            className="rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 cursor-pointer"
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

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [isLoading, setIsLoading] = useState(() => !isCustomer);
  const [error, setError] = useState<string | null>(null);

  const refreshDashboard = useCallback(async () => {
    if (isCustomer) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await getDashboardApi();
      setSummary(res.data ?? null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูล Dashboard ได้',
      );
    } finally {
      setIsLoading(false);
    }
  }, [isCustomer]);

  useEffect(() => {
    if (isCustomer) return;

    let cancelled = false;

    getDashboardApi()
      .then((res) => {
        if (cancelled) return;
        setSummary(res.data ?? null);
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
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isCustomer]);

  if (isCustomer && user) {
    return <CustomerPortalDashboard fullName={user.fullName} />;
  }

  const canAccessSales =
    user?.role === USER_ROLES.MANAGER || user?.role === USER_ROLES.SALES;
  const canAccessTechJobs =
    user?.role === USER_ROLES.MANAGER || user?.role === USER_ROLES.TECHNICIAN;
  const isManager = user?.role === USER_ROLES.MANAGER;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            แดชบอร์ดภาพรวมร้านขายและศูนย์ซ่อม
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            สรุปยอดขาย สต็อกเครื่อง สถานะงานซ่อมทั้ง 8 ขั้นตอน และแจ้งเตือนอะไหล่ใกล้หมด
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refreshDashboard()}
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 self-start sm:self-auto cursor-pointer"
        >
          รีเฟรชข้อมูล
        </button>
      </div>

      {/* Quick Actions */}
      <div className="flex flex-wrap gap-2">
        {canAccessSales && (
          <>
            <Link
              to="/sales"
              className="rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
            >
              + ขายเครื่อง (POS)
            </Link>
            <Link
              to="/repairs/new"
              className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              + รับเครื่องซ่อม
            </Link>
          </>
        )}
        <Link
          to="/repairs"
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          กระดานงานซ่อม
        </Link>
        {canAccessTechJobs && (
          <Link
            to="/parts"
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            คลังอะไหล่
          </Link>
        )}
        {isManager && (
          <Link
            to="/reports"
            className="rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            ดูรายงานรายได้ →
          </Link>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {isLoading || !summary ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          กำลังโหลดข้อมูล Dashboard...
        </div>
      ) : (
        <>
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-1">
              <p className="text-xs font-medium text-slate-500">
                ยอดขายวันนี้ ({summary.sales.todayCount} บิล)
              </p>
              <p className="text-2xl font-bold text-slate-900">
                {formatCurrency(summary.sales.todayRevenue)}
              </p>
              <p className="text-xs text-slate-500">
                เดือนนี้ {formatCurrency(summary.sales.monthRevenue)} (
                {summary.sales.monthCount} บิล)
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-emerald-200 p-5 space-y-1">
              <p className="text-xs font-medium text-emerald-700">
                เครื่องพร้อมขายในสต็อก
              </p>
              <p className="text-2xl font-bold text-emerald-700">
                {summary.devices.inStock} เครื่อง
              </p>
              <p className="text-xs text-slate-500">
                ขายแล้ว {summary.devices.sold} · เครื่องนอกร้าน{' '}
                {summary.devices.external}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-sky-200 p-5 space-y-1">
              <p className="text-xs font-medium text-sky-700">
                งานซ่อมกำลังดำเนินการ
              </p>
              <p className="text-2xl font-bold text-sky-700">
                {summary.repairs.activeCount} งาน
              </p>
              <p className="text-xs text-slate-500">
                พร้อมรับ {summary.repairs.countsByStatus.ready} · ทั้งหมด{' '}
                {summary.repairs.total} งาน
              </p>
            </div>

            <div
              className={`rounded-2xl border p-5 space-y-1 ${
                summary.parts.lowStockCount > 0
                  ? 'bg-rose-50 border-rose-200'
                  : 'bg-white border-slate-200'
              }`}
            >
              <p
                className={`text-xs font-medium ${
                  summary.parts.lowStockCount > 0
                    ? 'text-rose-700'
                    : 'text-slate-500'
                }`}
              >
                อะไหล่ใกล้หมดสต็อก
              </p>
              <p
                className={`text-2xl font-bold ${
                  summary.parts.lowStockCount > 0
                    ? 'text-rose-700'
                    : 'text-slate-900'
                }`}
              >
                {summary.parts.lowStockCount} รายการ
              </p>
              <p className="text-xs text-slate-500">
                จากอะไหล่ทั้งหมด {summary.parts.totalParts} รายการ
              </p>
            </div>
          </div>

          {/* Repair Status Breakdown */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                สถานะงานซ่อมทั้ง 8 ขั้นตอน
              </h2>
              <Link
                to="/repairs"
                className="text-xs font-semibold text-sky-600 hover:underline"
              >
                เปิดกระดาน Kanban →
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5">
              {REPAIR_STATUS_ORDER.map((status) => {
                const meta = REPAIR_STATUS_META[status];
                return (
                  <div
                    key={status}
                    className={`rounded-xl border border-slate-200 border-t-4 ${meta.columnAccent} bg-slate-50/70 p-3 text-center`}
                  >
                    <div className="text-xl font-bold text-slate-900">
                      {summary.repairs.countsByStatus[status] ?? 0}
                    </div>
                    <div className="text-[11px] font-medium text-slate-600 mt-0.5">
                      {meta.label}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Bottom 2-Column Grids */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Recent Repair Jobs */}
            <section className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  งานซ่อมล่าสุด
                </h2>
                <Link
                  to="/repairs"
                  className="text-xs font-semibold text-sky-600 hover:underline"
                >
                  ดูทั้งหมด
                </Link>
              </div>
              {summary.repairs.recentJobs.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">ยังไม่มีงานซ่อม</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {summary.repairs.recentJobs.map((job) => (
                    <Link
                      key={job.id}
                      to={`/repairs/${job.id}`}
                      className="py-3 flex items-center justify-between gap-3 hover:bg-slate-50 -mx-2 px-2 rounded-lg transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-sky-700">
                            {job.jobNo}
                          </span>
                          <span className="text-sm font-medium text-slate-900 truncate">
                            {job.device.product
                              ? `${job.device.product.brand} ${job.device.product.model}`
                              : job.device.modelName || '-'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 truncate mt-0.5">
                          ลูกค้า: {job.customer.name} ·{' '}
                          {job.technician?.user.fullName || 'ยังไม่มอบหมายช่าง'}
                        </p>
                      </div>
                      <RepairStatusBadge status={job.status} />
                    </Link>
                  ))}
                </div>
              )}
            </section>

            {/* Low Stock Alert */}
            <section className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  แจ้งเตือนอะไหล่ใกล้หมด
                </h2>
                {canAccessTechJobs && (
                  <Link
                    to="/parts"
                    className="text-xs font-semibold text-sky-600 hover:underline"
                  >
                    จัดการคลังอะไหล่
                  </Link>
                )}
              </div>
              {summary.parts.lowStockItems.length === 0 ? (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800">
                  สต็อกอะไหล่ทุกรายการอยู่ในเกณฑ์ปกติ
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {summary.parts.lowStockItems.map((part) => (
                    <div
                      key={part.id}
                      className="py-2.5 flex items-center justify-between gap-2 text-sm"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 truncate">
                          {part.name}
                        </div>
                        <div className="font-mono text-xs text-slate-500">
                          {part.partNo} · ขั้นต่ำ {part.minQty}
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
                        เหลือ {part.stockQty}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Recent Sales */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                รายการขายล่าสุด
              </h2>
              {canAccessSales && (
                <Link
                  to="/sales"
                  className="text-xs font-semibold text-sky-600 hover:underline"
                >
                  ไปหน้าขายสินค้า
                </Link>
              )}
            </div>
            {summary.recentSales.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">ยังไม่มีรายการขาย</p>
            ) : (
              <div className="overflow-x-auto -mx-5 px-5">
                <table className="w-full text-left text-sm border-collapse min-w-[600px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                      <th className="py-2 pr-3">เลขที่บิล</th>
                      <th className="py-2 pr-3">เครื่อง</th>
                      <th className="py-2 pr-3">ลูกค้า</th>
                      <th className="py-2 pr-3">วิธีชำระ</th>
                      <th className="py-2 text-right">ยอดรวม</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {summary.recentSales.map((sale) => (
                      <tr key={sale.id}>
                        <td className="py-2.5 pr-3">
                          <div className="font-mono text-xs font-semibold text-slate-900">
                            {sale.saleNo}
                          </div>
                          <div className="text-xs text-slate-500">
                            {formatDateTime(sale.soldAt)}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="font-medium text-slate-900">
                            {sale.device.product
                              ? `${sale.device.product.brand} ${sale.device.product.model}`
                              : sale.device.modelName || '-'}
                          </div>
                          <div className="font-mono text-xs text-slate-500">
                            {sale.device.imei}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-slate-700">
                          {sale.customer.name}
                        </td>
                        <td className="py-2.5 pr-3">
                          <PaymentMethodBadge method={sale.paymentMethod} />
                        </td>
                        <td className="py-2.5 text-right font-semibold text-slate-900">
                          {formatCurrency(sale.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
