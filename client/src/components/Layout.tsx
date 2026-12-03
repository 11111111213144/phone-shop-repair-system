import { NavLink, Outlet } from 'react-router-dom';

const navItems = [
  { to: '/dashboard', label: 'แดชบอร์ด' },
  { to: '/sales', label: 'การขายและรับประกัน' },
  { to: '/repairs', label: 'งานซ่อม' },
  { to: '/parts', label: 'คลังอะไหล่' },
  { to: '/login', label: 'เข้าสู่ระบบ' },
];

export function Layout() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <aside className="w-64 bg-slate-900 text-slate-100 flex flex-col p-4">
        <div className="text-lg font-bold tracking-tight pb-4 border-b border-slate-700">
          Phone Shop & Repair
        </div>
        <nav className="mt-4 flex flex-col gap-1">
          {navItems.map((item) => (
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
      </aside>
      <main className="flex-1 p-6">
        <Outlet />
      </main>
    </div>
  );
}
