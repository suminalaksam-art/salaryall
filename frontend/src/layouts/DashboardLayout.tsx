import React, { useEffect, useState } from 'react';
import { Bell, ChevronDown, Globe, LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useUpdates } from '../context/UpdateContext';
import { api } from '../services/api';
import { NotificationRecord } from '../types/api';
import { UpdateBanner, UpdateCenterModal } from '../components/UpdateCenter';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  dividerBefore?: boolean;
}

interface DashboardLayoutProps {
  navItems: NavItem[];
  activeRoute: string;
  onSelectRoute: (routeId: string) => void;
  children: React.ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  navItems,
  activeRoute,
  onSelectRoute,
  children,
}) => {
  const { user, logout } = useAuth();
  const { language, setLanguage, t } = useLanguage();
  const { status } = useUpdates();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('salaryall_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [pendingLeavesCount, setPendingLeavesCount] = useState(0);
  const [draftPayrollsCount, setDraftPayrollsCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('salaryall_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const loadAlerts = React.useCallback(async () => {
    if (!user) return;
    try {
      const notifRes = await api.get<{
        notifications: NotificationRecord[];
        unreadCount: number;
      }>('/notifications?limit=20');
      setNotifications(notifRes.data?.notifications || []);
      setUnreadNotifications(Number(notifRes.data?.unreadCount || 0));

      if (user.role === 'admin') {
        const [dashRes, payRes] = await Promise.all([
          api.get<{ kpis: { pendingLeaves: number } }>('/reports/dashboard'),
          api.get<{ payrolls: Array<{ status: string }> }>('/payroll'),
        ]);
        setPendingLeavesCount(dashRes.data?.kpis?.pendingLeaves || 0);
        setDraftPayrollsCount(
          (payRes.data?.payrolls || []).filter((p) => p.status === 'draft').length
        );
      } else {
        const res = await api.get<{ leaveRequests: Array<{ status: string }> }>('/leaves');
        setPendingLeavesCount(
          (res.data?.leaveRequests || []).filter((l) => l.status === 'pending').length
        );
        setDraftPayrollsCount(0);
      }
    } catch {
      // Keep UI responsive on transient refresh errors
    }
  }, [user]);

  useEffect(() => {
    void loadAlerts();
  }, [loadAlerts, activeRoute]);

  useEffect(() => {
    if (!user) return;
    const onFocus = () => void loadAlerts();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void loadAlerts();
    };
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadAlerts();
    }, 15000);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [user, loadAlerts]);

  const handleMarkNotificationRead = async (notif: NotificationRecord) => {
    try {
      if (Number(notif.is_read) === 0) {
        await api.patch(`/notifications/${notif.id}/read`);
      }
    } catch {
      // Ignore read error before navigating
    }
    const routeByCategory: Record<string, string> =
      user?.role === 'admin'
        ? {
            leave: 'attendance',
            attendance: 'attendance',
            salary: 'employees',
            payslip: 'payroll',
            payment: 'reports',
          }
        : {
            leave: 'leaves',
            attendance: 'attendance',
            salary: 'salary',
            payslip: 'payslips',
            payment: 'payments',
            profile: 'profile',
          };
    const target = routeByCategory[notif.category];
    if (target) onSelectRoute(target);
    setNotifOpen(false);
    void loadAlerts();
  };

  const handleMarkAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      await loadAlerts();
    } catch {
      // Ignore transient error
    }
  };

  useEffect(() => {
    if (!mobileSidebarOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileSidebarOpen]);

  const initials = `${user?.firstName?.[0] || ''}${user?.lastName?.[0] || ''}`.toUpperCase() || 'A';
  const totalNotifications =
    unreadNotifications + (status.state === 'available' ? 1 : 0);

  const activeNavItem = navItems.find((item) => item.id === activeRoute);
  const roleHeading =
    user?.role === 'admin' ? 'ADMIN' : user?.role === 'employee' ? 'EMPLOYEE' : '';

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-[#F8FAFC] text-[#0F172A]">
      <UpdateBanner />

      {/* Crisp Top Navigation Bar (spans full application width) */}
      <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-[#E2E8F0] bg-white px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          {/* Mobile-only menu button (completely removed on desktop) */}
          <button
            type="button"
            onClick={() => {
              setNotifOpen(false);
              setProfileMenuOpen(false);
              setMobileSidebarOpen((prev) => !prev);
            }}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#0F172A] transition-colors hover:border-[#A7F3D0] hover:bg-[#ECFDF5] hover:text-[#047857] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981] md:hidden"
            aria-label="Open navigation menu"
            aria-expanded={mobileSidebarOpen}
          >
            <Menu className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => onSelectRoute('dashboard')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981]"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#10B981] text-white shadow-xs">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="9" cy="8.5" r="3" />
                <circle cx="15.5" cy="10.5" r="2.5" opacity="0.88" />
                <circle cx="10.5" cy="15.5" r="3.2" opacity="0.95" />
              </svg>
            </span>
            <span className="font-display text-base font-bold tracking-tight text-[#0F172A]">
              {t('brandName')}
            </span>
          </button>

          {activeNavItem && (
            <div className="hidden items-center gap-2.5 text-sm sm:flex">
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-slate-600 whitespace-nowrap">
                {activeNavItem.label}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Compact Language Switcher */}
          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'ne' : 'en')}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#A7F3D0] hover:bg-[#ECFDF5] hover:text-[#047857]"
            aria-label="Switch language"
          >
            <Globe className="h-3.5 w-3.5 text-[#10B981]" />
            <span>{language === 'en' ? 'नेपाली' : 'EN'}</span>
          </button>

          {/* Notification Bell Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                setProfileMenuOpen(false);
              }}
              className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-transparent text-[#1E293B] transition-colors hover:border-[#E2E8F0] hover:bg-[#F8FAFC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981]"
              aria-label="View notifications"
              aria-expanded={notifOpen}
            >
              <Bell className="h-5 w-5" />
              {totalNotifications > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#10B981] px-1 font-mono text-[10px] font-bold text-white">
                  {totalNotifications}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-lg">
                <div className="mb-2.5 flex items-center justify-between px-1">
                  <span className="font-display text-xs font-semibold text-[#0F172A]">
                    Notifications &amp; Alerts
                  </span>
                  <div className="flex items-center gap-1.5">
                    {unreadNotifications > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-[11px] font-semibold text-[#047857] hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-[#0F172A]"
                      aria-label="Close notifications"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="no-scrollbar max-h-80 space-y-1.5 overflow-y-auto text-xs">
                  {pendingLeavesCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectRoute(user?.role === 'admin' ? 'attendance' : 'leaves');
                        setNotifOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded-xl bg-[#ECFDF5] px-3 py-2 text-left text-[#0F172A] transition-colors hover:bg-[#D1FAE5]"
                    >
                      <span>Pending leave requests</span>
                      <span className="font-mono font-bold text-[#047857]">
                        {pendingLeavesCount}
                      </span>
                    </button>
                  )}
                  {user?.role === 'admin' && draftPayrollsCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectRoute('payroll');
                        setNotifOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded-xl bg-[#ECFDF5] px-3 py-2 text-left text-[#0F172A] transition-colors hover:bg-[#D1FAE5]"
                    >
                      <span>Draft payrolls awaiting review</span>
                      <span className="font-mono font-bold text-[#047857]">
                        {draftPayrollsCount}
                      </span>
                    </button>
                  )}
                  {notifications.slice(0, 8).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => handleMarkNotificationRead(n)}
                      className={`block w-full rounded-xl border px-3 py-2 text-left transition-colors hover:bg-[#ECFDF5]/60 ${
                        Number(n.is_read) === 0
                          ? 'border-[#A7F3D0] bg-[#ECFDF5]/40'
                          : 'border-[#E2E8F0] bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold text-[#0F172A]">{n.title}</span>
                        {Number(n.is_read) === 0 && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-[#10B981]" />
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">{n.message}</p>
                    </button>
                  ))}
                  {notifications.length === 0 &&
                    pendingLeavesCount === 0 &&
                    draftPayrollsCount === 0 && (
                      <div className="rounded-xl bg-[#F8FAFC] px-3 py-3 text-center text-slate-500">
                        No pending approvals or alerts.
                      </div>
                    )}
                </div>
              </div>
            )}
          </div>

          {/* User Account Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileMenuOpen((v) => !v);
                setNotifOpen(false);
              }}
              className="flex items-center gap-2.5 rounded-xl border border-transparent py-1 pl-1 pr-2.5 transition-colors hover:border-[#E2E8F0] hover:bg-[#F8FAFC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981]"
              aria-label="Account menu"
              aria-expanded={profileMenuOpen}
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full border border-[#A7F3D0] bg-[#ECFDF5] font-display text-xs font-bold text-[#047857]">
                {initials}
              </div>
              <span className="hidden text-xs font-semibold text-[#0F172A] sm:inline whitespace-nowrap">
                {user?.role === 'admin' ? 'Admin' : user?.firstName}
              </span>
              <ChevronDown className="h-4 w-4 text-slate-500" />
            </button>

            {profileMenuOpen && (
              <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-lg">
                <div className="border-b border-[#E2E8F0] pb-2.5">
                  <div className="text-xs font-semibold text-[#0F172A]">
                    {user?.firstName} {user?.lastName}
                  </div>
                  <div className="truncate font-mono text-[11px] text-slate-500">
                    {user?.email}
                  </div>
                </div>
                <div className="mt-2 space-y-1">
                  {user?.role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onSelectRoute('settings');
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#ECFDF5] hover:text-[#047857]"
                    >
                      Payroll &amp; Company Settings
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      logout();
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    {t('signOut')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Two-Column Body Below Top Navigation Bar */}
      <div className="flex min-w-0 flex-1">
        {/* Mobile Backdrop Overlay (< md only) */}
        <div
          onClick={() => setMobileSidebarOpen(false)}
          aria-hidden="true"
          className={`fixed inset-0 z-40 bg-slate-950/45 backdrop-blur-[1px] transition-opacity duration-200 md:hidden ${
            mobileSidebarOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
          }`}
        />

        {/* Single Persistent Left Sidebar (Collapsible to Icon-Only >= 768px, Slide-Out Drawer < 768px) */}
        <aside
          aria-label={roleHeading ? `${roleHeading} navigation` : 'Workspace navigation'}
          data-sidebar-collapsed={sidebarCollapsed ? 'true' : 'false'}
          className={`fixed inset-y-0 left-0 z-50 flex w-[240px] max-w-[85vw] shrink-0 flex-col overflow-hidden border-r border-slate-800 bg-gradient-to-b from-[#0F172A] to-[#1E293B] shadow-2xl transition-[transform,width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] md:sticky md:top-16 md:bottom-auto md:z-20 md:h-[calc(100vh-4rem)] md:self-start md:translate-x-0 md:shadow-none ${
            sidebarCollapsed ? 'md:w-[68px] lg:w-[68px]' : 'md:w-[240px] lg:w-[248px]'
          } ${mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
        >
          {/* Mobile Drawer Header (hidden on desktop since top bar sits directly above) */}
          <div className="flex shrink-0 items-center justify-between border-b border-slate-800/80 px-4 py-3.5 md:hidden">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#10B981] text-white shadow-sm">
                <svg className="h-4.5 w-4.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <circle cx="9" cy="8.5" r="3" />
                  <circle cx="15.5" cy="10.5" r="2.5" opacity="0.88" />
                  <circle cx="10.5" cy="15.5" r="3.2" opacity="0.95" />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="font-display truncate text-sm font-bold tracking-tight text-white">
                  {t('brandName')}
                </div>
                <div className="truncate text-[11px] font-medium text-[#A7F3D0]">
                  {t('brandSubtitle')}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMobileSidebarOpen(false)}
              className="rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-[#1E293B] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981]"
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <nav
            className={`no-scrollbar flex-1 space-y-0.5 overflow-y-auto py-3.5 ${
              sidebarCollapsed ? 'px-3 md:px-2' : 'px-3'
            }`}
            aria-label={roleHeading ? `${roleHeading} menu` : 'Workspace menu'}
          >
            {roleHeading && (
              <div
                className={`mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A7F3D0] ${
                  sidebarCollapsed ? 'md:hidden' : ''
                }`}
              >
                {roleHeading}
              </div>
            )}

            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeRoute === item.id;

              return (
                <React.Fragment key={item.id}>
                  {item.dividerBefore && <div className="my-2 border-t border-slate-800/80" />}
                  <button
                    type="button"
                    onClick={() => {
                      onSelectRoute(item.id);
                      setMobileSidebarOpen(false);
                    }}
                    title={sidebarCollapsed ? item.label : undefined}
                    aria-label={item.label}
                    aria-current={active ? 'page' : undefined}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] leading-snug whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981] ${
                      sidebarCollapsed ? 'md:justify-center md:px-0' : ''
                    } ${
                      active
                        ? 'bg-[#10B981] font-semibold text-white shadow-sm'
                        : 'font-medium text-slate-300 hover:bg-[#1E293B] hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-[#34D399]'}`}
                    />
                    <span className={`truncate ${sidebarCollapsed ? 'md:hidden' : ''}`}>
                      {item.label}
                    </span>
                  </button>
                </React.Fragment>
              );
            })}
          </nav>

          {/* Desktop-only Sidebar Collapse Toggle */}
          <div className="hidden shrink-0 border-t border-slate-800/80 p-2 md:flex">
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!sidebarCollapsed}
              className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-[#1E293B] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981] ${
                sidebarCollapsed ? 'justify-center px-0' : ''
              }`}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4 shrink-0 text-[#34D399]" />
              ) : (
                <>
                  <PanelLeftClose className="h-4 w-4 shrink-0 text-[#34D399]" />
                  <span className="truncate">Collapse sidebar</span>
                </>
              )}
            </button>
          </div>
        </aside>

        {/* Main Content — Occupies 100% of Remaining Width to the Right of Sidebar */}
        <main className="bg-workspace-texture min-w-0 flex-1 p-4 sm:p-5 lg:p-6">
          <div className="w-full">{children}</div>
        </main>
      </div>

      <UpdateCenterModal />
    </div>
  );
};
