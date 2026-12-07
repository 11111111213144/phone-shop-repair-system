import type {
  ApiResponse,
  CreateUserPayload,
  ManagedUser,
  UpdateUserPayload,
  UserRole,
} from '../types';
import { apiFetch } from './client';

export function listUsersApi(params?: {
  role?: UserRole;
  isActive?: boolean;
  search?: string;
}): Promise<ApiResponse<ManagedUser[]>> {
  const searchParams = new URLSearchParams();
  if (params?.role) {
    searchParams.set('role', params.role);
  }
  if (params?.isActive !== undefined) {
    searchParams.set('isActive', String(params.isActive));
  }
  if (params?.search?.trim()) {
    searchParams.set('search', params.search.trim());
  }
  const qs = searchParams.toString();
  return apiFetch<ApiResponse<ManagedUser[]>>(`/users${qs ? `?${qs}` : ''}`);
}

export function createUserApi(
  payload: CreateUserPayload,
): Promise<ApiResponse<ManagedUser>> {
  return apiFetch<ApiResponse<ManagedUser>>('/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateUserApi(
  id: number,
  payload: UpdateUserPayload,
): Promise<ApiResponse<ManagedUser>> {
  return apiFetch<ApiResponse<ManagedUser>>(`/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
