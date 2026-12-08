import { useCallback, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  MessageSquare,
  X,
} from 'lucide-react';
import { ToastContext, type ToastType } from './useToast';

interface ToastItem {
  id: number;
  title: string;
  message?: string;
  type: ToastType;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const addToast = useCallback(
    (title: string, message?: string, type: ToastType = 'info') => {
      const id = Date.now() + Math.floor(Math.random() * 10000);
      setToasts((prev) => [...prev, { id, title, message, type }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4500);
    },
    [],
  );

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex w-full max-w-sm flex-col gap-2 pointer-events-none px-4 sm:px-0">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-slate-700 bg-slate-900 p-3.5 text-white shadow-2xl"
          >
            <div
              className={`shrink-0 rounded-lg p-1.5 ${
                t.type === 'success'
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : t.type === 'sms'
                    ? 'bg-blue-500/20 text-blue-400'
                    : t.type === 'warning'
                      ? 'bg-amber-500/20 text-amber-400'
                      : 'bg-slate-700 text-slate-300'
              }`}
            >
              {t.type === 'sms' ? (
                <MessageSquare className="h-4 w-4" />
              ) : t.type === 'warning' ? (
                <AlertTriangle className="h-4 w-4" />
              ) : t.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <Info className="h-4 w-4" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-white">{t.title}</div>
              {t.message && (
                <div className="mt-0.5 text-xs leading-relaxed text-slate-300">
                  {t.message}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => removeToast(t.id)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              aria-label="ปิดการแจ้งเตือน"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
