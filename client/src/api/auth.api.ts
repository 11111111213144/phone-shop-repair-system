import type { ApiResponse, AuthResponse, AuthUser } from '../types';
import { apiFetch } from './client';

export function loginApi(
  email: string,
  password: string,
): Promise<ApiResponse<AuthResponse>> {
  return apiFetch<ApiResponse<AuthResponse>>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
    token: '',
  });
}

export function fetchMeApi(token: string): Promise<ApiResponse<AuthUser>> {
  return apiFetch<ApiResponse<AuthUser>>('/auth/me', { token });
}
