import type {
  ApiResponse,
  CreatePartPayload,
  Part,
  UpdatePartPayload,
} from '../types';
import { apiFetch } from './client';

export function listPartsApi(params?: {
  lowStock?: boolean;
  search?: string;
}): Promise<ApiResponse<Part[]>> {
  const searchParams = new URLSearchParams();
  if (params?.lowStock !== undefined) {
    searchParams.set('lowStock', String(params.lowStock));
  }
  if (params?.search?.trim()) {
    searchParams.set('search', params.search.trim());
  }
  const qs = searchParams.toString();
  return apiFetch<ApiResponse<Part[]>>(`/parts${qs ? `?${qs}` : ''}`);
}

export function createPartApi(
  payload: CreatePartPayload,
): Promise<ApiResponse<Part>> {
  return apiFetch<ApiResponse<Part>>('/parts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updatePartApi(
  id: number,
  payload: UpdatePartPayload,
): Promise<ApiResponse<Part>> {
  return apiFetch<ApiResponse<Part>>(`/parts/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
