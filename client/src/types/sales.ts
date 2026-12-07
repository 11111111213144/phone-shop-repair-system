export const DEVICE_STATUS = {
  IN_STOCK: 'in_stock',
  SOLD: 'sold',
  EXTERNAL: 'external',
} as const;

export type DeviceStatus = (typeof DEVICE_STATUS)[keyof typeof DEVICE_STATUS];

export const PAYMENT_METHODS = {
  CASH: 'cash',
  TRANSFER: 'transfer',
  CARD: 'card',
} as const;

export type PaymentMethod =
  (typeof PAYMENT_METHODS)[keyof typeof PAYMENT_METHODS];

export const WARRANTY_TYPES = {
  SALE: 'sale',
  REPAIR: 'repair',
} as const;

export type WarrantyType = (typeof WARRANTY_TYPES)[keyof typeof WARRANTY_TYPES];

export interface Product {
  id: number;
  sku: string;
  brand: string;
  model: string;
  price: string | number;
  warrantyMonths: number;
  _count?: {
    devices: number;
  };
}

export interface Customer {
  id: number;
  userId?: number | null;
  name: string;
  phone: string;
  email?: string | null;
}

export interface Device {
  id: number;
  imei: string;
  productId: number | null;
  customerId: number | null;
  modelName: string | null;
  status: DeviceStatus;
  cost: string | number | null;
  createdAt: string;
  product?: Product | null;
  customer?: Pick<Customer, 'id' | 'name' | 'phone'> | null;
}

export interface Warranty {
  id: number;
  deviceId: number;
  type: WarrantyType;
  saleId: number | null;
  repairJobId: number | null;
  startDate: string;
  endDate: string;
}

export interface Sale {
  id: number;
  saleNo: string;
  deviceId: number;
  customerId: number;
  soldById: number;
  total: string | number;
  paymentMethod: PaymentMethod | string;
  soldAt: string;
  device: Device;
  customer: Customer;
  soldBy: {
    id: number;
    fullName: string;
    email: string;
  };
  warranty?: Warranty | null;
}

export interface WarrantyCheckItem extends Warranty {
  isActive: boolean;
  daysRemaining: number;
  sale?: {
    id: number;
    saleNo: string;
    soldAt: string;
  } | null;
  repairJob?: {
    id: number;
    jobNo: string;
    deliveredAt: string | null;
  } | null;
}

export interface WarrantyCheckResponse {
  device: Pick<
    Device,
    'id' | 'imei' | 'status' | 'modelName' | 'product' | 'customer'
  >;
  warranties: WarrantyCheckItem[];
}

export interface CreateProductPayload {
  sku: string;
  brand: string;
  model: string;
  price: number;
  warrantyMonths: number;
}

export interface UpdateProductPayload {
  brand?: string;
  model?: string;
  price?: number;
  warrantyMonths?: number;
}

export interface CreateDevicePayload {
  imei: string;
  productId: number;
  cost?: number;
}

export interface CreateCustomerPayload {
  name: string;
  phone: string;
  email?: string;
}

export interface CreateSalePayload {
  deviceId: number;
  customerId: number;
  paymentMethod: PaymentMethod;
  total?: number;
}
