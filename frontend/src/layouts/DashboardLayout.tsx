import React, { useMemo, useState } from 'react';
import { LogOut, Menu, RefreshCw, Search, X } from 'lucide-react';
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
  const [navSearch, setNavSearch] = useState('');

  const activeTitle = navItems.find((n) => n.id === activeTab)?.label || 'Workspace';
  const serverUrl = getConfiguredServerUrl() || 'Same-Origin API';

  const filteredNav = useMemo(() => {
    const q = navSearch.trim().toLowerCase();
    if (!q) return navItems;
    return navItems.filter((item) => item.label.toLowerCase().includes(q));
  }, [navItems, navSearch]);

  const initials = `${user?.firstName?.[0] || ''}${user?.lastName?.[0] || ''}`.toUpperCase() || 'U';

  const renderSidebarContent = (closeDrawer?: () => void) => (
    <>
      <div className="flex h-16 items-center justify-between border-b border-[#E59B4E]/45 px-6">
        <div className="flex items-center gap-2.5">
          <span
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#FF6B35] font-display text-sm font-bold text-white shadow-sm"
            aria-hidden="true"
          >
            S
          </span>
          <span className="font-display text-lg font-bold tracking-tight text-zinc-950 whitespace-nowrap">
            salaryall
          </span>
        </div>
        {closeDrawer ? (
          <button
            type="button"
            onClick={closeDrawer}
            className="rounded-lg p-1.5 text-zinc-800 hover:bg-white/40"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <span className="font-mono text-xs font-medium text-zinc-800/80">v{appVersion}</span>
        )}
      </div>

      <div className="px-4 pt-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-700" />
          <input
            type="text"
            value={navSearch}
            onChange={(e) => setNavSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && filteredNav.length > 0) {
                onSelectTab(filteredNav[0].id);
                closeDrawer?.();
              }
            }}
            placeholder="Search menu..."
            aria-label="Filter navigation menu"
            className="w-full rounded-xl border border-[#E59B4E]/60 bg-white/75 py-2 pl-8 pr-3 text-xs font-medium text-zinc-950 placeholder:text-zinc-700 focus:border-[#FF6B35] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Workspace navigation">
        {filteredNav.length === 0 ? (
          <div className="px-3 py-2 text-xs text-zinc-800">No matching section</div>
        ) : (
          filteredNav.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  closeDrawer?.();
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-white font-semibold text-[#C94518] shadow-sm'
                    : 'text-zinc-900 hover:bg-white/45 hover:text-zinc-950'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? 'text-[#FF6B35]' : 'text-zinc-800'}`}
                />
                {item.label}
              </button>
            );
          })
        )}
      </nav>

      <div className="space-y-2.5 border-t border-[#E59B4E]/45 px-4 py-4">
        <button
          type="button"
          onClick={checkForUpdates}
          className="flex w-full items-center justify-between rounded-xl border border-[#E59B4E]/60 bg-white/70 px-3 py-2 text-xs font-medium text-zinc-900 transition-colors hover:bg-white"
        >
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <RefreshCw className="h-3.5 w-3.5 text-[#FF6B35]" />
            Check for Updates
          </span>
          <span className="font-mono text-[11px] text-zinc-700">v{appVersion}</span>
        </button>
        <div className="truncate px-1 text-[11px] font-medium text-zinc-800/80">
          {storageMode === 'sqlite' ? 'SQLite Connected' : 'Store Connected'} · {serverUrl}
        </div>
      </div>
    </>
  );

  return (
    <div className="bg-workspace-texture flex min-h-screen text-zinc-900">
      {/* Desktop Sidebar */}
      <aside className="bg-apricot-texture hidden w-64 shrink-0 flex-col border-r border-[#E59B4E]/45 lg:flex">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-zinc-950/40" onClick={() => setMobileOpen(false)} />
          <aside className="bg-apricot-texture relative z-50 flex w-64 flex-col border-r border-[#E59B4E]/45">
            {renderSidebarContent(() => setMobileOpen(false))}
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
            <div className="flex items-center gap-2 truncate">
              <span className="hidden text-xs font-medium capitalize text-zinc-500 sm:inline">
                {user?.role} Portal
              </span>
              <span className="hidden text-zinc-300 sm:inline">/</span>
              <h1 className="font-display truncate text-lg font-bold tracking-tight text-zinc-950">
                {activeTitle}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3.5">
            <div className="hidden items-center gap-2.5 sm:flex">
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FEE8E3] font-display text-xs font-bold text-[#C94518]"
                aria-hidden="true"
              >
                {initials}
              </div>
              <div className="text-left">
                <div className="text-xs font-semibold text-zinc-900">
                  {user?.firstName} {user?.lastName}
                </div>
                <div className="font-mono text-[11px] text-zinc-500 capitalize">
                  {user?.role}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#CDCED1] bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-800 transition-colors hover:border-[#FF6B35] hover:bg-[#FEE8E3]/40 hover:text-[#C94518]"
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
