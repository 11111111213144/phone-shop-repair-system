import type {
  ApiResponse,
  CreateRepairJobPayload,
  CreateRepairQuotePayload,
  DecideRepairQuotePayload,
  IssuePartUsagePayload,
  PartUsage,
  PublicRepairTrack,
  RepairJob,
  RepairQuote,
  RepairStatus,
  Technician,
  UpdateRepairStatusPayload,
} from '../types';
import { apiFetch, apiFetchBlob } from './client';

export function listTechniciansApi(): Promise<ApiResponse<Technician[]>> {
  return apiFetch<ApiResponse<Technician[]>>('/repairs/technicians');
}

export function listRepairJobsApi(params?: {
  status?: RepairStatus;
  technicianId?: number;
  mine?: boolean;
  search?: string;
}): Promise<ApiResponse<RepairJob[]>> {
  const searchParams = new URLSearchParams();
  if (params?.status) {
    searchParams.set('status', params.status);
  }
  if (params?.technicianId) {
    searchParams.set('technicianId', String(params.technicianId));
  }
  if (params?.mine !== undefined) {
    searchParams.set('mine', String(params.mine));
  }
  if (params?.search?.trim()) {
    searchParams.set('search', params.search.trim());
  }
  const qs = searchParams.toString();
  return apiFetch<ApiResponse<RepairJob[]>>(`/repairs${qs ? `?${qs}` : ''}`);
}

export function getRepairJobByIdApi(
  id: number,
): Promise<ApiResponse<RepairJob>> {
  return apiFetch<ApiResponse<RepairJob>>(`/repairs/${id}`);
}

export function createRepairJobApi(
  payload: CreateRepairJobPayload,
): Promise<ApiResponse<RepairJob>> {
  return apiFetch<ApiResponse<RepairJob>>('/repairs', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function assignTechnicianApi(
  jobId: number,
  technicianId: number,
): Promise<ApiResponse<RepairJob>> {
  return apiFetch<ApiResponse<RepairJob>>(`/repairs/${jobId}/assign`, {
    method: 'PATCH',
    body: JSON.stringify({ technicianId }),
  });
}

export function createRepairQuoteApi(
  jobId: number,
  payload: CreateRepairQuotePayload,
): Promise<ApiResponse<{ quote: RepairQuote; job: RepairJob }>> {
  return apiFetch<ApiResponse<{ quote: RepairQuote; job: RepairJob }>>(
    `/repairs/${jobId}/quotes`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function decideRepairQuoteApi(
  jobId: number,
  quoteId: number,
  payload: DecideRepairQuotePayload,
): Promise<ApiResponse<{ quote: RepairQuote; job: RepairJob }>> {
  return apiFetch<ApiResponse<{ quote: RepairQuote; job: RepairJob }>>(
    `/repairs/${jobId}/quotes/${quoteId}/decide`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export function updateRepairStatusApi(
  jobId: number,
  payload: UpdateRepairStatusPayload,
): Promise<ApiResponse<RepairJob>> {
  return apiFetch<ApiResponse<RepairJob>>(`/repairs/${jobId}/status`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function issuePartUsageApi(
  jobId: number,
  payload: IssuePartUsagePayload,
): Promise<ApiResponse<PartUsage>> {
  return apiFetch<ApiResponse<PartUsage>>(`/repairs/${jobId}/parts`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function trackRepairByTokenApi(
  token: string,
): Promise<ApiResponse<PublicRepairTrack>> {
  return apiFetch<ApiResponse<PublicRepairTrack>>(
    `/repairs/track/${encodeURIComponent(token.trim())}`,
    { token: '' },
  );
}

export function getRepairQrApi(jobId: number): Promise<
  ApiResponse<{
    jobNo: string;
    trackingToken: string;
    trackingUrl: string;
    qrDataUrl: string;
  }>
> {
  return apiFetch(`/repairs/${jobId}/qr`);
}

export function getRepairReceiptPdfApi(jobId: number): Promise<Blob> {
  return apiFetchBlob(`/repairs/${jobId}/receipt.pdf`);
}

export function notifyRepairCustomerApi(jobId: number): Promise<
  ApiResponse<{
    to: string;
    delivered: boolean;
    mode: 'smtp' | 'console';
    messageId: string;
  }>
> {
  return apiFetch(`/repairs/${jobId}/notify`, { method: 'POST' });
}

export function listMyCustomerRepairJobsApi(): Promise<
  ApiResponse<RepairJob[]>
> {
  return apiFetch<ApiResponse<RepairJob[]>>('/repairs/my-customer-jobs');
}

export function decideMyCustomerRepairQuoteApi(
  jobId: number,
  quoteId: number,
  payload: DecideRepairQuotePayload,
): Promise<ApiResponse<{ quote: RepairQuote; job: RepairJob }>> {
  return apiFetch<ApiResponse<{ quote: RepairQuote; job: RepairJob }>>(
    `/repairs/my-customer-jobs/${jobId}/quotes/${quoteId}/decide`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export function getMyCustomerRepairReceiptPdfApi(jobId: number): Promise<Blob> {
  return apiFetchBlob(`/repairs/my-customer-jobs/${jobId}/receipt.pdf`);
}
