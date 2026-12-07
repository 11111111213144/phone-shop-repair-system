import type {
  ApiResponse,
  DashboardSummary,
  RevenueReport,
} from '../types';
import { apiFetch } from './client';

export function getDashboardApi(): Promise<ApiResponse<DashboardSummary>> {
  return apiFetch<ApiResponse<DashboardSummary>>('/reports/dashboard');
}

export function getRevenueReportApi(params?: {
  from?: string;
  to?: string;
}): Promise<ApiResponse<RevenueReport>> {
  const searchParams = new URLSearchParams();
  if (params?.from) {
    searchParams.set('from', params.from);
  }
  if (params?.to) {
    searchParams.set('to', params.to);
  }
  const qs = searchParams.toString();
  return apiFetch<ApiResponse<RevenueReport>>(
    `/reports/revenue${qs ? `?${qs}` : ''}`,
  );
}
