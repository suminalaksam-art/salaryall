import React, { useMemo, useState } from 'react';
import {
  CalendarCheck,
  CalendarDays,
  Cog,
  CreditCard,
  FileSpreadsheet,
  LayoutDashboard,
  Settings,
  User,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { UpdateProvider } from './context/UpdateContext';
import { DashboardLayout, NavItem } from './layouts/DashboardLayout';
import { LoginPage } from './pages/auth/LoginPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminEmployeesPage } from './pages/admin/AdminEmployeesPage';
import { AdminAttendanceLeavesPage } from './pages/admin/AdminAttendanceLeavesPage';
import { AdminPayrollPage } from './pages/admin/AdminPayrollPage';
import { AdminDisbursementPage } from './pages/admin/AdminDisbursementPage';
import { AdminPayslipsReportsPage } from './pages/admin/AdminPayslipsReportsPage';
import { AdminOrgPage } from './pages/admin/AdminOrgPage';
import { EmployeePortalPage } from './pages/employee/EmployeePortalPage';

const AuthenticatedApp: React.FC = () => {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [adminRoute, setAdminRoute] = useState('dashboard');
  const [empTab, setEmpTab] = useState('dashboard');

  const adminNav = useMemo<NavItem[]>(
    () => [
      { id: 'dashboard', label: t('navDashboard'), icon: LayoutDashboard },
      { id: 'employees', label: t('navEmployees'), icon: Users },
      { id: 'attendance', label: t('navAttendanceLeave'), icon: CalendarCheck },
      { id: 'payroll', label: t('navPayrollRun'), icon: Cog, dividerBefore: true },
      { id: 'disbursement', label: t('navDisbursement'), icon: CreditCard },
      { id: 'reports', label: t('navPayslipsReports'), icon: FileSpreadsheet },
      { id: 'settings', label: t('navSettings'), icon: Wrench },
    ],
    [t]
  );

  const employeeNav = useMemo<NavItem[]>(
    () => [
      { id: 'dashboard', label: t('navDashboard'), icon: LayoutDashboard },
      { id: 'profile', label: t('navMyProfile'), icon: User },
      { id: 'salary', label: t('navMySalary'), icon: Wallet },
      { id: 'payslips', label: t('navMyPayslips'), icon: FileSpreadsheet },
      { id: 'attendance', label: t('navMyAttendance'), icon: CalendarCheck, dividerBefore: true },
      { id: 'leaves', label: t('navMyLeave'), icon: CalendarDays },
      { id: 'payments', label: t('navPaymentHistory'), icon: CreditCard },
      { id: 'settings', label: t('navAccount'), icon: Settings },
    ],
    [t]
  );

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
        navItems={adminNav}
        activeRoute={section}
        onSelectRoute={setAdminRoute}
      >
        {section === 'dashboard' && <AdminDashboardPage onSelectRoute={setAdminRoute} />}
        {section === 'employees' && <AdminEmployeesPage />}
        {section === 'attendance' && <AdminAttendanceLeavesPage />}
        {section === 'payroll' && <AdminPayrollPage />}
        {section === 'disbursement' && <AdminDisbursementPage />}
        {section === 'reports' && <AdminPayslipsReportsPage />}
        {section === 'settings' && <AdminOrgPage />}
      </DashboardLayout>
    );
  }

  if (user.role === 'employee') {
    return (
      <DashboardLayout navItems={employeeNav} activeRoute={empTab} onSelectRoute={setEmpTab}>
        <EmployeePortalPage activeTab={empTab} onNavigateTab={setEmpTab} />
      </DashboardLayout>
    );
  }

  return <LoginPage />;
};

export function App() {
  return (
    <LanguageProvider>
      <UpdateProvider>
        <AuthProvider>
          <AuthenticatedApp />
        </AuthProvider>
      </UpdateProvider>
    </LanguageProvider>
  );
}

export default App;
