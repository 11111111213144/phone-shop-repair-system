export const USER_ROLES = {
  SALES: 'sales',
  TECHNICIAN: 'technician',
  CUSTOMER: 'customer',
  MANAGER: 'manager',
} as const;

export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  createdAt?: string;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
}

export * from './admin';
export * from './repairs';
export * from './sales';
