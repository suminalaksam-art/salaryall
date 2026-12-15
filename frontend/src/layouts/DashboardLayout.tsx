import React, { useEffect, useState } from 'react';
import { Bell, ChevronDown, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useUpdates } from '../context/UpdateContext';
import { api } from '../services/api';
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
  const { status } = useUpdates();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [pendingLeavesCount, setPendingLeavesCount] = useState(0);
  const [draftPayrollsCount, setDraftPayrollsCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (!user) return;
    if (user.role === 'admin') {
      Promise.all([
        api.get<{ kpis: { pendingLeaves: number } }>('/reports/dashboard'),
        api.get<{ payrolls: Array<{ status: string }> }>('/payroll'),
      ])
        .then(([dashRes, payRes]) => {
          if (cancelled) return;
          setPendingLeavesCount(dashRes.data?.kpis?.pendingLeaves || 0);
          setDraftPayrollsCount(
            (payRes.data?.payrolls || []).filter((p) => p.status === 'draft').length
          );
        })
        .catch(() => {});
    } else {
      api
        .get<{ leaveRequests: Array<{ status: string }> }>('/leaves')
        .then((res) => {
          if (cancelled) return;
          setPendingLeavesCount(
            (res.data?.leaveRequests || []).filter((l) => l.status === 'pending').length
          );
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [user, activeRoute]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sidebarOpen]);

  const initials = `${user?.firstName?.[0] || ''}${user?.lastName?.[0] || ''}`.toUpperCase() || 'A';
  const totalNotifications =
    pendingLeavesCount + draftPayrollsCount + (status.state === 'available' ? 1 : 0);

  const activeNavItem = navItems.find((item) => item.id === activeRoute);

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Slightly Dark Overlay Behind Slide-Out Sidebar */}
      <div
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
        className={`fixed inset-0 z-40 bg-slate-950/45 backdrop-blur-[1px] transition-opacity duration-200 ${
          sidebarOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      {/* Smooth Slide-Out Left Sidebar */}
      <aside
        aria-label="Primary navigation"
        aria-hidden={!sidebarOpen}
        className={`fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-slate-800 bg-gradient-to-b from-[#0F172A] to-[#1E293B] shadow-2xl transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#10B981] text-white shadow-sm">
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="9" cy="8.5" r="3" />
                <circle cx="15.5" cy="10.5" r="2.5" opacity="0.88" />
                <circle cx="10.5" cy="15.5" r="3.2" opacity="0.95" />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="font-display truncate text-sm font-bold tracking-tight text-white">
                SalaryPayroll
              </div>
              <div className="truncate text-[11px] font-medium text-[#A7F3D0]">
                Nepal Payroll System
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-[#1E293B] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981]"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3.5 py-5" aria-label="Workspace navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeRoute === item.id;

            return (
              <React.Fragment key={item.id}>
                {item.dividerBefore && <div className="my-2.5 border-t border-slate-800/80" />}
                <button
                  type="button"
                  onClick={() => {
                    onSelectRoute(item.id);
                    setSidebarOpen(false);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981] ${
                    active
                      ? 'bg-[#10B981] font-semibold text-white shadow-sm'
                      : 'font-medium text-slate-300 hover:bg-[#1E293B] hover:text-white'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-white' : 'text-[#34D399]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              </React.Fragment>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 px-4 py-3.5">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
            <span className="truncate">
              {user?.firstName} {user?.lastName}
            </span>
            <button
              type="button"
              onClick={() => {
                setSidebarOpen(false);
                logout();
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-[#1E293B] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      <UpdateBanner />

      {/* Crisp Top Navigation Bar */}
      <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-[#E2E8F0] bg-white px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setSidebarOpen((prev) => !prev);
              setNotifOpen(false);
              setProfileMenuOpen(false);
            }}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#0F172A] transition-colors hover:border-[#A7F3D0] hover:bg-[#ECFDF5] hover:text-[#047857] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981]"
            aria-label="Open navigation menu"
            aria-expanded={sidebarOpen}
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
              SalaryPayroll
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

        <div className="flex items-center gap-3 shrink-0">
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
              <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-lg">
                <div className="mb-2.5 flex items-center justify-between px-1">
                  <span className="font-display text-xs font-semibold text-[#0F172A]">
                    Action Alerts
                  </span>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-[#0F172A]"
                    aria-label="Close notifications"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="space-y-1.5 text-xs">
                  {pendingLeavesCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectRoute(user?.role === 'admin' ? 'attendance' : 'leaves');
                        setNotifOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded-xl bg-[#F8FAFC] px-3 py-2 text-left text-[#0F172A] transition-colors hover:bg-[#ECFDF5]"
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
                      className="flex w-full items-center justify-between rounded-xl bg-[#F8FAFC] px-3 py-2 text-left text-[#0F172A] transition-colors hover:bg-[#ECFDF5]"
                    >
                      <span>Draft payrolls awaiting review</span>
                      <span className="font-mono font-bold text-[#047857]">
                        {draftPayrollsCount}
                      </span>
                    </button>
                  )}
                  {totalNotifications === 0 && (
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
                    Sign Out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="bg-workspace-texture flex-1 p-4 sm:p-6 lg:p-8">
        <div className="mx-auto max-w-[1440px]">{children}</div>
      </main>

      <UpdateCenterModal />
    </div>
  );
};
