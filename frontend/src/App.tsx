import React, { useState } from 'react';
import {
  Building2,
  CalendarCheck,
  DollarSign,
  FileSpreadsheet,
  LayoutDashboard,
  ShieldAlert,
  User,
  Users,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { UpdateProvider } from './context/UpdateContext';
import { DashboardLayout, NavItem } from './layouts/DashboardLayout';
import { LoginPage } from './pages/auth/LoginPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminEmployeesPage } from './pages/admin/AdminEmployeesPage';
import { AdminOrgPage } from './pages/admin/AdminOrgPage';
import { AdminAttendanceLeavesPage } from './pages/admin/AdminAttendanceLeavesPage';
import { AdminPayrollPage } from './pages/admin/AdminPayrollPage';
import { AdminAuditLogsPage } from './pages/admin/AdminAuditLogsPage';
import { EmployeePortalPage } from './pages/employee/EmployeePortalPage';

const ADMIN_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'employees', label: 'Employees', icon: Users },
  { id: 'payroll', label: 'Payroll Cycle', icon: DollarSign },
  { id: 'attendance', label: 'Attendance & Leaves', icon: CalendarCheck },
  { id: 'org', label: 'Departments & Tax', icon: Building2 },
  { id: 'audit', label: 'Audit Logs', icon: ShieldAlert },
];

const EMPLOYEE_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'profile', label: 'My Profile', icon: User },
  { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
  { id: 'leaves', label: 'Leave Requests', icon: Building2 },
  { id: 'payslips', label: 'My Payslips', icon: FileSpreadsheet },
];

const AuthenticatedApp: React.FC = () => {
  const { user } = useAuth();
  const [adminTab, setAdminTab] = useState('dashboard');
  const [empTab, setEmpTab] = useState('dashboard');

  if (!user) {
    return <LoginPage />;
  }

  if (user.role === 'admin') {
    return (
      <DashboardLayout navItems={ADMIN_NAV} activeTab={adminTab} onSelectTab={setAdminTab}>
        {adminTab === 'dashboard' && <AdminDashboardPage onNavigateTab={setAdminTab} />}
        {adminTab === 'employees' && <AdminEmployeesPage />}
        {adminTab === 'payroll' && <AdminPayrollPage />}
        {adminTab === 'attendance' && <AdminAttendanceLeavesPage />}
        {adminTab === 'org' && <AdminOrgPage />}
        {adminTab === 'audit' && <AdminAuditLogsPage />}
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout navItems={EMPLOYEE_NAV} activeTab={empTab} onSelectTab={setEmpTab}>
      <EmployeePortalPage activeTab={empTab} onNavigateTab={setEmpTab} />
    </DashboardLayout>
  );
};

export function App() {
  return (
    <UpdateProvider>
      <AuthProvider>
        <AuthenticatedApp />
      </AuthProvider>
    </UpdateProvider>
  );
}

export default App;
