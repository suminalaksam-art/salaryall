import React, { useState } from 'react';
import { LogOut, Menu, RefreshCw, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useUpdates } from '../context/UpdateContext';
import { getConfiguredServerUrl } from '../services/api';
import { UpdateBanner, UpdateCenterModal } from '../components/UpdateCenter';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface DashboardLayoutProps {
  navItems: NavItem[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  children: React.ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  navItems,
  activeTab,
  onSelectTab,
  children,
}) => {
  const { user, storageMode, logout } = useAuth();
  const { appVersion, checkForUpdates } = useUpdates();
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeTitle = navItems.find((n) => n.id === activeTab)?.label || 'Workspace';
  const serverUrl = getConfiguredServerUrl() || 'Same-Origin API';

  return (
    <div className="bg-workspace-texture flex min-h-screen text-zinc-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#E5E2DC] bg-white lg:flex">
        <div className="flex h-16 items-center justify-between border-b border-[#E5E2DC] px-6">
          <div className="flex items-center gap-2.5">
            <span
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#FFB86A] font-display text-sm font-bold text-zinc-950"
              aria-hidden="true"
            >
              s
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-zinc-950 whitespace-nowrap">
              salaryall
            </span>
          </div>
          <span className="font-mono text-xs text-zinc-400">v{appVersion}</span>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Workspace navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#FEE8E3] font-semibold text-[#C94518]'
                    : 'text-zinc-600 hover:bg-[#FAF8F5] hover:text-zinc-950'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? 'text-[#FF6B35]' : 'text-zinc-400'}`}
                />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="space-y-2.5 border-t border-[#E5E2DC] px-4 py-4">
          <button
            type="button"
            onClick={checkForUpdates}
            className="flex w-full items-center justify-between rounded-xl border border-[#E5E2DC] bg-[#FAF8F5] px-3 py-2 text-xs font-medium text-zinc-700 transition-colors hover:border-[#CDCED1] hover:bg-[#F1F1F1]"
          >
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <RefreshCw className="h-3.5 w-3.5 text-[#FF6B35]" />
              Check for Updates
            </span>
            <span className="font-mono text-[11px] text-zinc-400">v{appVersion}</span>
          </button>
          <div className="truncate px-1 text-[11px] text-zinc-500">
            {storageMode === 'sqlite' ? 'SQLite Connected' : 'Store Connected'} · {serverUrl}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-zinc-950/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-50 flex w-64 flex-col border-r border-[#E5E2DC] bg-white">
            <div className="flex h-16 items-center justify-between border-b border-[#E5E2DC] px-5">
              <div className="flex items-center gap-2.5">
                <span
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#FFB86A] font-display text-sm font-bold text-zinc-950"
                  aria-hidden="true"
                >
                  s
                </span>
                <span className="font-display text-lg font-bold tracking-tight text-zinc-950">
                  salaryall
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-[#F1F1F1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 px-3 py-4">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectTab(item.id);
                      setMobileOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[#FEE8E3] font-semibold text-[#C94518]'
                        : 'text-zinc-600 hover:bg-[#FAF8F5] hover:text-zinc-950'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${active ? 'text-[#FF6B35]' : 'text-zinc-400'}`}
                    />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <UpdateBanner />

        <header className="flex h-16 items-center justify-between gap-8 border-b border-[#E5E2DC] bg-white/90 px-5 backdrop-blur-sm lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-zinc-600 hover:bg-[#F1F1F1] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 truncate text-sm">
              <span className="hidden capitalize text-zinc-500 sm:inline">{user?.role} Portal</span>
              <span className="hidden text-zinc-300 sm:inline">/</span>
              <h1 className="font-display truncate font-semibold text-zinc-950">{activeTitle}</h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-4">
            <div className="hidden text-right sm:block">
              <div className="text-xs font-semibold text-zinc-900">
                {user?.firstName} {user?.lastName}
              </div>
              <div className="font-mono text-[11px] text-zinc-500">
                {user?.email} · {user?.role}
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CDCED1] bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-800 transition-colors hover:border-[#FF6B35] hover:bg-[#FEE8E3]/40 hover:text-[#C94518]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </header>

        <main className="flex-1 p-5 lg:p-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>

      <UpdateCenterModal />
    </div>
  );
};
