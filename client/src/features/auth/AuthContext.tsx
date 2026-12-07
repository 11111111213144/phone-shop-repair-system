import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { fetchMeApi, loginApi } from '../../api/auth.api';
import {
  clearStoredToken,
  getStoredToken,
  setStoredToken,
} from '../../api/client';
import type { AuthUser } from '../../types';
import { AuthContext } from './useAuth';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(getStoredToken()));

  useEffect(() => {
    const storedToken = getStoredToken();
    if (!storedToken) {
      return;
    }

    let cancelled = false;

    fetchMeApi(storedToken)
      .then((res) => {
        if (cancelled) return;
        if (res.data) {
          setUser(res.data);
          setToken(storedToken);
        } else {
          clearStoredToken();
          setUser(null);
          setToken(null);
        }
      })
      .catch(() => {
        if (cancelled) return;
        clearStoredToken();
        setUser(null);
        setToken(null);
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await loginApi(email, password);
    if (!res.data?.token || !res.data.user) {
      throw new Error('ข้อมูลการเข้าสู่ระบบไม่สมบูรณ์');
    }
    setStoredToken(res.data.token);
    setToken(res.data.token);
    setUser(res.data.user);
  }, []);

  const logout = useCallback(() => {
    clearStoredToken();
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, token, isLoading, login, logout }),
    [user, token, isLoading, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
