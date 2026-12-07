import type {
  ApiResponse,
  CreateCustomerPayload,
  CreateDevicePayload,
  CreateProductPayload,
  CreateSalePayload,
  Customer,
  Device,
  DeviceStatus,
  Product,
  Sale,
  UpdateProductPayload,
  WarrantyCheckResponse,
} from '../types';
import { apiFetch, apiFetchBlob } from './client';

export function listProductsApi(
  search?: string,
): Promise<ApiResponse<Product[]>> {
  const query = search?.trim()
    ? `?search=${encodeURIComponent(search.trim())}`
    : '';
  return apiFetch<ApiResponse<Product[]>>(`/sales/products${query}`);
}

export function createProductApi(
  payload: CreateProductPayload,
): Promise<ApiResponse<Product>> {
  return apiFetch<ApiResponse<Product>>('/sales/products', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateProductApi(
  id: number,
  payload: UpdateProductPayload,
): Promise<ApiResponse<Product>> {
  return apiFetch<ApiResponse<Product>>(`/sales/products/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function listDevicesApi(params?: {
  status?: DeviceStatus;
  imei?: string;
}): Promise<ApiResponse<Device[]>> {
  const searchParams = new URLSearchParams();
  if (params?.status) {
    searchParams.set('status', params.status);
  }
  if (params?.imei?.trim()) {
    searchParams.set('imei', params.imei.trim());
  }
  const qs = searchParams.toString();
  return apiFetch<ApiResponse<Device[]>>(`/sales/devices${qs ? `?${qs}` : ''}`);
}

export function createDeviceApi(
  payload: CreateDevicePayload,
): Promise<ApiResponse<Device>> {
  return apiFetch<ApiResponse<Device>>('/sales/devices', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function listCustomersApi(
  search?: string,
): Promise<ApiResponse<Customer[]>> {
  const query = search?.trim()
    ? `?search=${encodeURIComponent(search.trim())}`
    : '';
  return apiFetch<ApiResponse<Customer[]>>(`/sales/customers${query}`);
}

export function createCustomerApi(
  payload: CreateCustomerPayload,
): Promise<ApiResponse<Customer>> {
  return apiFetch<ApiResponse<Customer>>('/sales/customers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function listSalesApi(): Promise<ApiResponse<Sale[]>> {
  return apiFetch<ApiResponse<Sale[]>>('/sales');
}

export function getSaleByIdApi(id: number): Promise<ApiResponse<Sale>> {
  return apiFetch<ApiResponse<Sale>>(`/sales/${id}`);
}

export function createSaleApi(
  payload: CreateSalePayload,
): Promise<ApiResponse<Sale>> {
  return apiFetch<ApiResponse<Sale>>('/sales', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function checkWarrantyApi(
  imei: string,
): Promise<ApiResponse<WarrantyCheckResponse>> {
  return apiFetch<ApiResponse<WarrantyCheckResponse>>(
    `/sales/warranties/check?imei=${encodeURIComponent(imei.trim())}`,
  );
}

export function getSaleReceiptPdfApi(saleId: number): Promise<Blob> {
  return apiFetchBlob(`/sales/${saleId}/receipt.pdf`);
}
