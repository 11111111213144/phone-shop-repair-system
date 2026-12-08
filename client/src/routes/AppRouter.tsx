import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { LoginPage, UnauthorizedPage, useAuth, UsersPage } from '../features/auth';
import { DashboardPage, ReportsPage } from '../features/dashboard';
import { PartsPage } from '../features/parts';
import {
  PublicTrackingPage,
  RepairDetailPage,
  RepairIntakePage,
  RepairsPage,
  TechnicianJobsPage,
} from '../features/repairs';
import {
  DevicesStockPage,
  SalesPage,
  WarrantyCheckPage,
} from '../features/sales';
import { USER_ROLES } from '../types';
import { ProtectedRoute } from './ProtectedRoute';

function TrackLayoutGate() {
  const { user, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] text-sm text-slate-600">
        กำลังโหลดหน้าติดตามงานซ่อม...
      </div>
    );
  }
  return user ? <Layout /> : <Outlet />;
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<TrackLayoutGate />}>
          <Route path="/track" element={<PublicTrackingPage />} />
          <Route path="/track/:token" element={<PublicTrackingPage />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route element={<Layout />}>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/unauthorized" element={<UnauthorizedPage />} />

            <Route
              element={
                <ProtectedRoute
                  allowedRoles={[
                    USER_ROLES.MANAGER,
                    USER_ROLES.SALES,
                    USER_ROLES.TECHNICIAN,
                    USER_ROLES.CUSTOMER,
                  ]}
                />
              }
            >
              <Route path="/sales/warranties" element={<WarrantyCheckPage />} />
            </Route>

            <Route
              path="/my-repairs"
              element={<Navigate to="/track" replace />}
            />

            <Route
              element={
                <ProtectedRoute
                  allowedRoles={[USER_ROLES.MANAGER, USER_ROLES.SALES]}
                />
              }
            >
              <Route path="/sales" element={<SalesPage />} />
              <Route path="/sales/devices" element={<DevicesStockPage />} />
            </Route>

            <Route
              element={
                <ProtectedRoute
                  allowedRoles={[USER_ROLES.MANAGER, USER_ROLES.SALES]}
                />
              }
            >
              <Route path="/repairs/new" element={<RepairIntakePage />} />
            </Route>

            <Route
              element={
                <ProtectedRoute
                  allowedRoles={[USER_ROLES.MANAGER, USER_ROLES.TECHNICIAN]}
                />
              }
            >
              <Route path="/repairs/my-jobs" element={<TechnicianJobsPage />} />
            </Route>

            <Route
              element={
                <ProtectedRoute
                  allowedRoles={[
                    USER_ROLES.MANAGER,
                    USER_ROLES.SALES,
                    USER_ROLES.TECHNICIAN,
                  ]}
                />
              }
            >
              <Route path="/repairs" element={<RepairsPage />} />
              <Route path="/repairs/:id" element={<RepairDetailPage />} />
            </Route>

            <Route
              element={
                <ProtectedRoute
                  allowedRoles={[USER_ROLES.MANAGER, USER_ROLES.TECHNICIAN]}
                />
              }
            >
              <Route path="/parts" element={<PartsPage />} />
            </Route>

            <Route
              element={<ProtectedRoute allowedRoles={[USER_ROLES.MANAGER]} />}
            >
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/users" element={<UsersPage />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
