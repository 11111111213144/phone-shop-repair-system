import { Link } from 'react-router-dom';

export function UnauthorizedPage() {
  return (
    <section className="max-w-lg mx-auto mt-12 bg-white p-8 rounded-xl shadow-sm border border-slate-200 text-center">
      <p className="text-sm font-semibold text-red-600">403 Forbidden</p>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">
        ไม่มีสิทธิ์เข้าถึงหน้านี้
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        บทบาทบัญชีของคุณไม่ได้รับอนุญาตให้เข้าใช้งานส่วนนี้
      </p>
      <Link
        to="/dashboard"
        className="mt-6 inline-block rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 transition-colors"
      >
        กลับหน้าแดชบอร์ด
      </Link>
    </section>
  );
}
