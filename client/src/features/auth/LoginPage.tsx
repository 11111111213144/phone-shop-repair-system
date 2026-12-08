import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { useToast } from '../../components/useToast';
import { useAuth } from './useAuth';

const DEMO_ACCOUNTS = [
  {
    title: 'ผู้จัดการร้าน',
    desc: 'ดูครบทุกหน้า + รายงาน',
    email: 'manager@phoneshop.local',
    accent: 'bg-white hover:border-blue-500 border-slate-200',
    titleColor: 'text-slate-800 group-hover:text-blue-600',
    descColor: 'text-slate-500',
  },
  {
    title: 'พนักงานขาย',
    desc: 'POS ขายเครื่อง + รับซ่อม',
    email: 'sales@phoneshop.local',
    accent: 'bg-white hover:border-blue-500 border-slate-200',
    titleColor: 'text-slate-800 group-hover:text-blue-600',
    descColor: 'text-slate-500',
  },
  {
    title: 'ช่างซ่อม',
    desc: 'หน้างานของฉัน + เบิกอะไหล่',
    email: 'tech@phoneshop.local',
    accent: 'bg-white hover:border-blue-500 border-slate-200',
    titleColor: 'text-slate-800 group-hover:text-blue-600',
    descColor: 'text-slate-500',
  },
  {
    title: 'ลูกค้า (บัญชีสมาชิก)',
    desc: 'ติดตามงานซ่อมของฉัน',
    email: 'customer@phoneshop.local',
    accent: 'bg-emerald-50 hover:border-emerald-500 border-emerald-200',
    titleColor: 'text-emerald-800',
    descColor: 'text-emerald-600',
  },
];

export function LoginPage() {
  const { user, isLoading, login } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath =
    (location.state as { from?: { pathname?: string } } | null)?.from
      ?.pathname || '/dashboard';

  const [email, setEmail] = useState('manager@phoneshop.local');
  const [password, setPassword] = useState('password1234');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isLoading && user) {
    return <Navigate to={fromPath} replace />;
  }

  async function submitCredentials(targetEmail: string, targetPassword: string) {
    setError(null);
    setIsSubmitting(true);
    try {
      await login(targetEmail, targetPassword);
      addToast('เข้าสู่ระบบสำเร็จ', `ลงชื่อเข้าใช้ด้วย ${targetEmail}`, 'success');
      navigate(fromPath, { replace: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void submitCredentials(email, password);
  }

  function handleDemoLogin(accountEmail: string) {
    setEmail(accountEmail);
    setPassword('password1234');
    void submitCredentials(accountEmail, 'password1234');
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-[#F8FAFC]">
      {/* Left Brand Panel */}
      <div className="bg-[#0F172A] text-white p-8 lg:p-16 flex flex-col justify-between relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-blue-600/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-72 h-72 bg-indigo-600/20 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-600/30">
            <Smartphone className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="font-bold text-xl tracking-tight">MobilePro</div>
            <div className="text-xs text-slate-400">
              POS &amp; Smart Repair Center
            </div>
          </div>
        </div>

        <div className="relative z-10 my-12 space-y-6">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-300 text-xs font-medium">
            <Sparkles className="w-3.5 h-3.5" /> ระบบจัดการหน้าร้านและศูนย์ซ่อมจริง
          </span>
          <h1 className="text-3xl lg:text-4xl font-bold leading-tight">
            ระบบจัดการร้านมือถือ
            <br />
            และศูนย์ซ่อมครบวงจร
          </h1>
          <p className="text-slate-400 text-sm lg:text-base max-w-md leading-relaxed">
            ติดตามเลข IMEI ตลอดอายุเครื่อง ตั้งแต่รับเข้าสต็อก ขายหน้าร้าน
            ออกใบรับประกันอัตโนมัติ จนถึงเวิร์กโฟลว์รับซ่อม เสนอราคา เบิกอะไหล่
            และติดตามสถานะผ่าน QR Code
          </p>

          <div className="grid grid-cols-3 gap-4 pt-4 max-w-md">
            <div className="bg-slate-800/60 border border-slate-700/80 p-3.5 rounded-2xl">
              <div className="text-2xl font-bold text-white tabular-nums">
                100%
              </div>
              <div className="text-xs text-slate-400 mt-1">IMEI Lifecycle</div>
            </div>
            <div className="bg-slate-800/60 border border-slate-700/80 p-3.5 rounded-2xl">
              <div className="text-2xl font-bold text-emerald-400 tabular-nums">
                QR
              </div>
              <div className="text-xs text-slate-400 mt-1">ติดตามงานไว</div>
            </div>
            <div className="bg-slate-800/60 border border-slate-700/80 p-3.5 rounded-2xl">
              <div className="text-2xl font-bold text-blue-400 tabular-nums">
                8
              </div>
              <div className="text-xs text-slate-400 mt-1">ขั้นตอนซ่อม</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-500">
          © 2026 MobilePro Systems · ออกแบบเพื่อความรวดเร็วและแม่นยำหน้าร้าน
        </div>
      </div>

      {/* Right Login Panel */}
      <div className="flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md space-y-6">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">เข้าสู่ระบบ</h2>
            <p className="text-sm text-slate-500 mt-1">
              ลงชื่อเข้าใช้สำหรับพนักงาน หรือเลือกบัญชีทดสอบเพื่อเข้าใช้งานทันที
            </p>
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4"
          >
            <div>
              <label
                htmlFor="email"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                อีเมล
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@phoneshop.local"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-blue-500 outline-none text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                รหัสผ่าน
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPass ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-blue-500 outline-none text-sm pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((prev) => !prev)}
                  aria-label={showPass ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPass ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold rounded-xl text-sm shadow-sm transition-colors cursor-pointer"
            >
              {isSubmitting ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
            </button>
          </form>

          {/* Quick Demo Role Switcher */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 uppercase tracking-wider">
              <span className="h-px flex-1 bg-slate-200" />
              Quick Demo Login (รหัส: password1234)
              <span className="h-px flex-1 bg-slate-200" />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleDemoLogin(acc.email)}
                  className={`p-3 border rounded-xl text-left transition-all group cursor-pointer ${acc.accent}`}
                >
                  <div className={`text-xs font-bold ${acc.titleColor}`}>
                    {acc.title}
                  </div>
                  <div className={`text-[11px] mt-0.5 ${acc.descColor}`}>
                    {acc.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Public Customer Links */}
          <div className="pt-2 flex flex-wrap items-center justify-center gap-4 text-xs">
            <Link
              to="/track"
              className="text-blue-600 hover:underline font-medium flex items-center gap-1"
            >
              <QrCode className="w-3.5 h-3.5" /> ติดตามสถานะงานซ่อมด้วยรหัส
            </Link>
            <span className="text-slate-300">|</span>
            <Link
              to="/track/demo-track-quote"
              className="text-emerald-600 hover:underline font-medium flex items-center gap-1"
            >
              <ShieldCheck className="w-3.5 h-3.5" /> ตัวอย่างใบงานรออนุมัติ
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
