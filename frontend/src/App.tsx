import React, { useState } from 'react';
import {
  Building2,
  CalendarCheck,
  Cog,
  FileSpreadsheet,
  LayoutDashboard,
  Settings,
  User,
  Users,
  Wrench,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { UpdateProvider } from './context/UpdateContext';
import { DashboardLayout, NavItem } from './layouts/DashboardLayout';
import { LoginPage } from './pages/auth/LoginPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminEmployeesPage } from './pages/admin/AdminEmployeesPage';
import { AdminAttendanceLeavesPage } from './pages/admin/AdminAttendanceLeavesPage';
import { AdminPayrollPage } from './pages/admin/AdminPayrollPage';
import { AdminPayslipsReportsPage } from './pages/admin/AdminPayslipsReportsPage';
import { AdminOrgPage } from './pages/admin/AdminOrgPage';
import { EmployeePortalPage } from './pages/employee/EmployeePortalPage';

const ADMIN_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'employees', label: 'Employees', icon: Users },
  { id: 'attendance', label: 'Attendance & Leave', icon: CalendarCheck },
  { id: 'payroll', label: 'Payroll Run', icon: Cog, dividerBefore: true },
  { id: 'reports', label: 'Payslips & Reports', icon: FileSpreadsheet },
  { id: 'settings', label: 'Settings', icon: Wrench },
];

const EMPLOYEE_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'profile', label: 'My Profile', icon: User },
  { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
  { id: 'leaves', label: 'Leave Requests', icon: Building2 },
  { id: 'payslips', label: 'My Payslips', icon: FileSpreadsheet },
  { id: 'settings', label: 'Account', icon: Settings },
];

const AuthenticatedApp: React.FC = () => {
  const { user } = useAuth();
  const [adminRoute, setAdminRoute] = useState('dashboard');
  const [empTab, setEmpTab] = useState('dashboard');

  React.useEffect(() => {
    setAdminRoute('dashboard');
    setEmpTab('dashboard');
  }, [user?.id]);

  if (!user) {
    return <LoginPage />;
  }

  if (user.role === 'admin') {
    const section = adminRoute.includes(':') ? adminRoute.split(':')[0] : adminRoute;
    return (
      <DashboardLayout
        navItems={ADMIN_NAV}
        activeRoute={section}
        onSelectRoute={setAdminRoute}
      >
        {section === 'dashboard' && <AdminDashboardPage onSelectRoute={setAdminRoute} />}
        {section === 'employees' && <AdminEmployeesPage />}
        {section === 'attendance' && <AdminAttendanceLeavesPage />}
        {section === 'payroll' && <AdminPayrollPage />}
        {section === 'reports' && <AdminPayslipsReportsPage />}
        {section === 'settings' && <AdminOrgPage />}
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout navItems={EMPLOYEE_NAV} activeRoute={empTab} onSelectRoute={setEmpTab}>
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
