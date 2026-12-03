import { Navigate, Outlet } from 'react-router-dom';
import type { UserRole } from '../types';

interface ProtectedRouteProps {
  allowedRoles?: UserRole[];
  userRole?: UserRole | null;
  redirectTo?: string;
}

export function ProtectedRoute({
  allowedRoles,
  userRole = null,
  redirectTo = '/login',
}: ProtectedRouteProps) {
  if (!userRole) {
    return <Navigate to={redirectTo} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(userRole)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}
