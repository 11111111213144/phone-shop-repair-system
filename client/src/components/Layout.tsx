import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../features/auth';
import { USER_ROLES, type UserRole } from '../types';

interface NavItem {
  to: string;
  label: string;
  allowedRoles: UserRole[];
  end?: boolean;
}

const navItems: NavItem[] = [
  {
    to: '/dashboard',
    label: 'แดชบอร์ด',
    allowedRoles: [
      USER_ROLES.MANAGER,
      USER_ROLES.SALES,
      USER_ROLES.TECHNICIAN,
      USER_ROLES.CUSTOMER,
    ],
  },
  {
    to: '/sales',
    label: 'หน้าขายสินค้า',
    allowedRoles: [USER_ROLES.MANAGER, USER_ROLES.SALES],
    end: true,
  },
  {
    to: '/sales/devices',
    label: 'สต็อกเครื่อง (IMEI)',
    allowedRoles: [USER_ROLES.MANAGER, USER_ROLES.SALES],
  },
  {
    to: '/sales/warranties',
    label: 'ตรวจสอบประกัน',
    allowedRoles: [USER_ROLES.MANAGER, USER_ROLES.SALES],
  },
  {
    to: '/repairs',
    label: 'กระดานงานซ่อม',
    allowedRoles: [USER_ROLES.MANAGER, USER_ROLES.SALES, USER_ROLES.TECHNICIAN],
    end: true,
  },
  {
    to: '/repairs/new',
    label: 'รับเครื่องซ่อม',
    allowedRoles: [USER_ROLES.MANAGER, USER_ROLES.SALES],
  },
  {
    to: '/repairs/my-jobs',
    label: 'งานซ่อมของฉัน',
    allowedRoles: [USER_ROLES.TECHNICIAN, USER_ROLES.MANAGER],
  },
  {
    to: '/parts',
    label: 'คลังอะไหล่',
    allowedRoles: [USER_ROLES.MANAGER, USER_ROLES.TECHNICIAN],
  },
  {
    to: '/track',
    label: 'ติดตามงานซ่อม',
    allowedRoles: [USER_ROLES.CUSTOMER],
  },
  {
    to: '/reports',
    label: 'รายงานรายได้',
    allowedRoles: [USER_ROLES.MANAGER],
  },
  {
    to: '/users',
    label: 'จัดการผู้ใช้งาน',
    allowedRoles: [USER_ROLES.MANAGER],
  },
];

const ROLE_LABELS: Record<UserRole, string> = {
  manager: 'ผู้จัดการ',
  sales: 'พนักงานขาย',
  technician: 'ช่างซ่อม',
  customer: 'ลูกค้า',
};

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const visibleNavItems = user
    ? navItems.filter((item) => item.allowedRoles.includes(user.role))
    : [];

  function handleLogout() {
    setMobileMenuOpen(false);
    logout();
    navigate('/login', { replace: true });
  }

  function renderSidebarContent() {
    return (
      <>
        <div className="flex items-center justify-between pb-4 border-b border-slate-700">
          <div className="text-lg font-bold tracking-tight text-white">
            Phone Shop & Repair
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="ปิดเมนู"
            className="lg:hidden rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </div>

        <nav className="mt-4 flex-1 flex flex-col gap-1 overflow-y-auto">
          {visibleNavItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                `px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {user && (
          <div className="pt-4 border-t border-slate-700 space-y-3">
            <div className="px-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-white truncate">
                  {user.fullName}
                </p>
                <span className="shrink-0 rounded bg-sky-500/20 px-2 py-0.5 text-[11px] font-medium text-sky-300">
                  {ROLE_LABELS[user.role]}
                </span>
              </div>
              <p className="text-xs text-slate-400 truncate mt-0.5">
                {user.email}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full rounded-lg bg-slate-800 px-3 py-2 text-left text-sm font-medium text-slate-200 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
            >
              ออกจากระบบ
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Mobile Top Header */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between bg-slate-900 px-4 py-3 text-white shadow-sm">
        <span className="text-base font-bold tracking-tight">
          Phone Shop & Repair
        </span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="เปิดเมนูนำทาง"
          className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
        >
          ☰ เมนู
        </button>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden bg-slate-900/60"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-64 bg-slate-900 text-slate-100 flex flex-col p-4 h-full shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-slate-900 text-slate-100 flex-col p-4">
        {renderSidebarContent()}
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 sm:p-6">
        <Outlet />
      </main>
    </div>
  );
}
