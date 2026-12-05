import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../features/auth';
import { USER_ROLES, type UserRole } from '../types';

interface NavItem {
  to: string;
  label: string;
  allowedRoles: UserRole[];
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
    label: 'การขายและรับประกัน',
    allowedRoles: [USER_ROLES.MANAGER, USER_ROLES.SALES],
  },
  {
    to: '/repairs',
    label: 'งานซ่อม',
    allowedRoles: [USER_ROLES.MANAGER, USER_ROLES.SALES, USER_ROLES.TECHNICIAN],
  },
  {
    to: '/parts',
    label: 'คลังอะไหล่',
    allowedRoles: [USER_ROLES.MANAGER, USER_ROLES.TECHNICIAN],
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

  const visibleNavItems = user
    ? navItems.filter((item) => item.allowedRoles.includes(user.role))
    : [];

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <aside className="w-64 bg-slate-900 text-slate-100 flex flex-col p-4">
        <div className="text-lg font-bold tracking-tight pb-4 border-b border-slate-700">
          Phone Shop & Repair
        </div>

        <nav className="mt-4 flex-1 flex flex-col gap-1">
          {visibleNavItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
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
      </aside>

      <main className="flex-1 p-6">
        <Outlet />
      </main>
    </div>
  );
}
