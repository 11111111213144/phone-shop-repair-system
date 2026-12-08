import { createContext, useContext } from 'react';

export type ToastType = 'success' | 'info' | 'warning' | 'sms';

export interface ToastContextValue {
  addToast: (title: string, message?: string, type?: ToastType) => void;
}

export const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
