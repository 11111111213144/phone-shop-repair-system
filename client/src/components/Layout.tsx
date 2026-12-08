import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Cpu,
  Kanban,
  LogOut,
  Menu,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  TrendingUp,
  Users,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react';
import { listRepairJobsApi } from '../api/repairs.api';
import { listDevicesApi } from '../api/sales.api';
import { useAuth } from '../features/auth';
import {
  REPAIR_STATUS,
  USER_ROLES,
  type Device,
  type RepairJob,
  type UserRole,
} from '../types';
import { RepairStatusBadge } from './StatusBadge';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  allowedRoles: UserRole[];
  end?: boolean;
  showActiveBadge?: boolean;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const navGroups: NavGroup[] = [
  {
    title: 'ภาพรวม & การขาย',
    items: [
      {
        to: '/dashboard',
        label: 'Dashboard ขาย/ซ่อม',
        icon: BarChart3,
        allowedRoles: [
          USER_ROLES.MANAGER,
          USER_ROLES.SALES,
          USER_ROLES.TECHNICIAN,
        ],
      },
      {
        to: '/sales',
        label: 'หน้าขายสินค้า (POS)',
        icon: ShoppingCart,
        allowedRoles: [USER_ROLES.MANAGER, USER_ROLES.SALES],
        end: true,
      },
      {
        to: '/sales/devices',
        label: 'สต็อกเครื่องตาม IMEI',
        icon: Smartphone,
        allowedRoles: [USER_ROLES.MANAGER, USER_ROLES.SALES],
      },
    ],
  },
  {
    title: 'ศูนย์ซ่อม & อะไหล่',
    items: [
      {
        to: '/repairs/new',
        label: 'เปิดใบรับซ่อม',
        icon: ClipboardList,
        allowedRoles: [USER_ROLES.MANAGER, USER_ROLES.SALES],
      },
      {
        to: '/repairs',
        label: 'กระดานงานซ่อม (Kanban)',
        icon: Kanban,
        allowedRoles: [
          USER_ROLES.MANAGER,
          USER_ROLES.SALES,
          USER_ROLES.TECHNICIAN,
        ],
        end: true,
        showActiveBadge: true,
      },
      {
        to: '/repairs/my-jobs',
        label: 'หน้าช่าง: งานของฉัน',
        icon: Wrench,
        allowedRoles: [USER_ROLES.TECHNICIAN, USER_ROLES.MANAGER],
      },
      {
        to: '/parts',
        label: 'อะไหล่และการเบิก',
        icon: Cpu,
        allowedRoles: [USER_ROLES.MANAGER, USER_ROLES.TECHNICIAN],
      },
    ],
  },
  {
    title: 'บริการลูกค้า & ประกัน',
    items: [
      {
        to: '/sales/warranties',
        label: 'ตรวจสอบประกัน',
        icon: ShieldCheck,
        allowedRoles: [
          USER_ROLES.MANAGER,
          USER_ROLES.SALES,
          USER_ROLES.TECHNICIAN,
          USER_ROLES.CUSTOMER,
        ],
      },
      {
        to: '/my-repairs',
        label: 'ติดตามงานซ่อม (ลูกค้า)',
        icon: QrCode,
        allowedRoles: [USER_ROLES.CUSTOMER],
      },
      {
        to: '/track',
        label: 'ติดตามงานซ่อม (ลูกค้า)',
        icon: QrCode,
        allowedRoles: [USER_ROLES.MANAGER, USER_ROLES.SALES],
      },
    ],
  },
  {
    title: 'ผู้บริหารระบบ',
    items: [
      {
        to: '/reports',
        label: 'รายงานรายได้ขาย/ซ่อม',
        icon: TrendingUp,
        allowedRoles: [USER_ROLES.MANAGER],
      },
      {
        to: '/users',
        label: 'จัดการผู้ใช้',
        icon: Users,
        allowedRoles: [USER_ROLES.MANAGER],
      },
    ],
  },
];

const ROLE_LABELS: Record<UserRole, string> = {
  manager: 'ผู้จัดการร้าน',
  sales: 'พนักงานขาย',
  technician: 'ช่างซ่อม',
  customer: 'ลูกค้า',
};

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeRepairCount, setActiveRepairCount] = useState<number>(0);

  const [universalSearch, setUniversalSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchJobs, setSearchJobs] = useState<RepairJob[]>([]);
  const [searchDevices, setSearchDevices] = useState<Device[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const isStaff = Boolean(
    user &&
      (user.role === USER_ROLES.MANAGER ||
        user.role === USER_ROLES.SALES ||
        user.role === USER_ROLES.TECHNICIAN),
  );
  const canCreateSaleOrRepair = Boolean(
    user &&
      (user.role === USER_ROLES.MANAGER || user.role === USER_ROLES.SALES),
  );

  useEffect(() => {
    if (!isStaff) return;
    let cancelled = false;
    listRepairJobsApi()
      .then((res) => {
        if (cancelled) return;
        const active = (res.data ?? []).filter(
          (job) =>
            job.status !== REPAIR_STATUS.DELIVERED &&
            job.status !== REPAIR_STATUS.REJECTED,
        );
        setActiveRepairCount(active.length);
      })
      .catch(() => {
        // Silent fallback on badge count
      });
    return () => {
      cancelled = true;
    };
  }, [isStaff]);

  useEffect(() => {
    const q = universalSearch.trim();
    if (!isStaff || !q) {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      setIsSearching(true);
      const jobsPromise = listRepairJobsApi({ search: q })
        .then((res) => (res.data ?? []).slice(0, 4))
        .catch(() => [] as RepairJob[]);

      const devicesPromise =
        user?.role === USER_ROLES.MANAGER || user?.role === USER_ROLES.SALES
          ? listDevicesApi({ imei: q })
              .then((res) => (res.data ?? []).slice(0, 4))
              .catch(() => [] as Device[])
          : Promise.resolve([] as Device[]);

      Promise.all([jobsPromise, devicesPromise])
        .then(([jobs, devs]) => {
          if (cancelled) return;
          setSearchJobs(jobs);
          setSearchDevices(devs);
        })
        .finally(() => {
          if (!cancelled) setIsSearching(false);
        });
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [universalSearch, isStaff, user?.role]);

  function handleLogout() {
    setMobileMenuOpen(false);
    logout();
    navigate('/login', { replace: true });
  }

  function handleSearchChange(value: string) {
    setUniversalSearch(value);
    if (!value.trim()) {
      setSearchJobs([]);
      setSearchDevices([]);
      setIsSearching(false);
    }
  }

  const trimmedQuery = universalSearch.trim();

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col md:flex-row">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-40 md:hidden backdrop-blur-xs"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* LEFT SIDEBAR (#0F172A) */}
      <aside
        className={`fixed md:sticky top-0 left-0 z-50 h-screen bg-[#0F172A] text-slate-300 flex flex-col transition-all duration-200 shrink-0 ${
          sidebarOpen ? 'w-64' : 'w-20'
        } ${
          mobileMenuOpen
            ? 'translate-x-0'
            : '-translate-x-full md:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center text-white shrink-0 shadow-lg shadow-blue-600/30">
              <Smartphone className="w-5 h-5" />
            </div>
            {sidebarOpen && (
              <div className="truncate">
                <div className="font-bold text-white text-sm tracking-tight">
                  MobilePro
                </div>
                <div className="text-[11px] text-slate-400">
                  POS &amp; Repair Center
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setSidebarOpen((prev) => !prev)}
            aria-label={sidebarOpen ? 'ย่อแถบเมนู' : 'ขยายแถบเมนู'}
            className="hidden md:flex p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 cursor-pointer"
          >
            {sidebarOpen ? (
              <ChevronLeft className="w-4 h-4" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="ปิดเมนู"
            className="md:hidden p-1.5 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-5">
          {user &&
            navGroups.map((group) => {
              const visibleItems = group.items.filter((item) =>
                item.allowedRoles.includes(user.role),
              );
              if (visibleItems.length === 0) return null;

              return (
                <div key={group.title}>
                  {sidebarOpen && (
                    <div className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      {group.title}
                    </div>
                  )}
                  <div className="space-y-1">
                    {visibleItems.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          end={item.end}
                          onClick={() => setMobileMenuOpen(false)}
                          title={!sidebarOpen ? item.label : undefined}
                          className={({ isActive }) =>
                            `w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                              isActive
                                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                                : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                            }`
                          }
                        >
                          {({ isActive }) => (
                            <>
                              <Icon
                                className={`w-4 h-4 shrink-0 ${
                                  isActive ? 'text-white' : 'text-slate-400'
                                }`}
                              />
                              {sidebarOpen && (
                                <span className="truncate flex-1">
                                  {item.label}
                                </span>
                              )}
                              {sidebarOpen &&
                                item.showActiveBadge &&
                                activeRepairCount > 0 && (
                                  <span className="ml-auto text-[11px] px-1.5 py-0.5 rounded-md bg-slate-800 text-slate-200 tabular-nums">
                                    {activeRepairCount}
                                  </span>
                                )}
                            </>
                          )}
                        </NavLink>
                      );
                    })}
                  </div>
                </div>
              );
            })}
        </nav>

        {/* User Footer */}
        {user && (
          <div className="p-3 border-t border-slate-800">
            <div className="flex items-center gap-3 p-2 rounded-xl bg-slate-800/50">
              <div className="w-8 h-8 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center font-bold text-xs shrink-0">
                {user.fullName.charAt(0)}
              </div>
              {sidebarOpen && (
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-white truncate">
                    {user.fullName}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {ROLE_LABELS[user.role]}
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={handleLogout}
                title="ออกจากระบบ"
                aria-label="ออกจากระบบ"
                className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-red-400 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </aside>

      {/* MAIN CONTENT SHELL */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* STICKY TOPBAR */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 max-w-xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="เปิดเมนูนำทาง"
              className="md:hidden p-2 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            {isStaff ? (
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={universalSearch}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() =>
                    window.setTimeout(() => setSearchFocused(false), 180)
                  }
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="ค้นหาด่วน: เลขใบรับซ่อม, IMEI, ชื่อลูกค้า หรือเบอร์โทร..."
                  className="w-full pl-9 pr-4 py-2 bg-slate-100 border border-transparent focus:bg-white focus:border-blue-500 rounded-xl text-sm outline-none transition-all"
                />

                {searchFocused && trimmedQuery && (
                  <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl shadow-xl border border-slate-200 p-3 z-50 space-y-3">
                    {isSearching ? (
                      <div className="text-center py-4 text-xs text-slate-400">
                        กำลังค้นหา "{trimmedQuery}"...
                      </div>
                    ) : searchJobs.length === 0 &&
                      searchDevices.length === 0 ? (
                      <div className="text-center py-4 text-xs text-slate-400">
                        ไม่พบใบงานหรือ IMEI ที่ตรงกับ "{trimmedQuery}"
                      </div>
                    ) : (
                      <>
                        {searchJobs.length > 0 && (
                          <div>
                            <div className="text-[11px] font-semibold text-slate-400 uppercase px-2 mb-1">
                              ใบงานซ่อม
                            </div>
                            {searchJobs.map((job) => (
                              <button
                                key={job.id}
                                type="button"
                                onMouseDown={() => {
                                  setUniversalSearch('');
                                  navigate(`/repairs/${job.id}`);
                                }}
                                className="w-full flex items-center justify-between gap-2 p-2 hover:bg-slate-50 rounded-xl text-left cursor-pointer"
                              >
                                <div className="min-w-0">
                                  <span className="font-bold text-xs text-blue-600 tabular-nums">
                                    {job.jobNo}
                                  </span>
                                  <span className="text-xs text-slate-700 font-medium ml-2">
                                    {job.device.product
                                      ? `${job.device.product.brand} ${job.device.product.model}`
                                      : job.device.modelName || '-'}
                                  </span>
                                  <div className="text-[11px] text-slate-400 truncate">
                                    {job.customer.name} · {job.symptom}
                                  </div>
                                </div>
                                <RepairStatusBadge status={job.status} />
                              </button>
                            ))}
                          </div>
                        )}

                        {searchDevices.length > 0 && (
                          <div>
                            <div className="text-[11px] font-semibold text-slate-400 uppercase px-2 mb-1">
                              เครื่องตาม IMEI
                            </div>
                            {searchDevices.map((dev) => (
                              <button
                                key={dev.id}
                                type="button"
                                onMouseDown={() => {
                                  setUniversalSearch('');
                                  navigate(
                                    `/sales/devices?imei=${encodeURIComponent(dev.imei)}`,
                                  );
                                }}
                                className="w-full flex items-center justify-between gap-2 p-2 hover:bg-slate-50 rounded-xl text-left cursor-pointer"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-slate-800 truncate">
                                    {dev.product
                                      ? `${dev.product.brand} ${dev.product.model}`
                                      : dev.modelName || 'เครื่องนอกร้าน'}
                                  </div>
                                  <div className="text-[11px] text-slate-500 tabular-nums">
                                    IMEI: {dev.imei}
                                  </div>
                                </div>
                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
                                  {dev.status === 'in_stock'
                                    ? 'พร้อมขาย'
                                    : dev.status === 'sold'
                                      ? 'ขายแล้ว'
                                      : 'เครื่องนอก'}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="text-sm font-bold text-slate-800">
                MobilePro Service Portal
              </div>
            )}
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-2">
            {canCreateSaleOrRepair && (
              <>
                <button
                  type="button"
                  onClick={() => navigate('/sales')}
                  className="hidden sm:flex items-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> ขายสินค้า
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/repairs/new')}
                  className="hidden sm:flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold shadow-sm transition-colors cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" /> เปิดใบรับซ่อม
                </button>
              </>
            )}
          </div>
        </header>

        {/* ROUTE CONTENT */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
