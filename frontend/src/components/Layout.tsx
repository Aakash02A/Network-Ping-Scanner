import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  FileText,
  History,
  LayoutDashboard,
  Menu,
  Moon,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  Search,
  Server,
  Settings,
  Share2,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { useNoc } from '../context/NocContext';
import type { RouteId } from '../types/noc';
import { BackendStatusIndicator } from './StatusBadge';
import { ToastContainer, Tooltip } from './ui';

interface NavItem {
  id: RouteId;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  showBadge?: boolean;
}

interface NavGroup {
  section: string;
  items: NavItem[];
  topBorder?: boolean;
}

const NAV_GROUPS: NavGroup[] = [
  {
    section: 'Overview',
    items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    section: 'Discovery',
    items: [
      { id: 'scanner', label: 'Network Scanner', icon: Radar },
      { id: 'devices', label: 'Devices', icon: Server },
      { id: 'networks', label: 'Networks', icon: Network },
      { id: 'topology', label: 'Topology', icon: Share2 },
    ],
  },
  {
    section: 'Monitoring',
    items: [
      { id: 'live-monitor', label: 'Live Monitor', icon: Activity },
      { id: 'availability', label: 'Availability', icon: ShieldCheck },
      { id: 'alerts', label: 'Alerts', icon: Bell, showBadge: true },
    ],
  },
  {
    section: 'Analysis',
    items: [
      { id: 'scan-history', label: 'Scan History', icon: History },
      { id: 'analytics', label: 'Analytics', icon: BarChart3 },
      { id: 'reports', label: 'Reports', icon: FileText },
    ],
  },
  {
    section: 'System',
    topBorder: true,
    items: [{ id: 'settings', label: 'Settings', icon: Settings }],
  },
];

const ROUTE_BREADCRUMBS: Record<RouteId, { section: string; title: string }> = {
  dashboard: { section: 'Overview', title: 'Dashboard' },
  scanner: { section: 'Discovery', title: 'Network Scanner' },
  devices: { section: 'Discovery', title: 'Devices' },
  networks: { section: 'Discovery', title: 'Networks' },
  topology: { section: 'Discovery', title: 'Topology' },
  'live-monitor': { section: 'Monitoring', title: 'Live Monitor' },
  availability: { section: 'Monitoring', title: 'Availability' },
  alerts: { section: 'Monitoring', title: 'Alerts' },
  'scan-history': { section: 'Analysis', title: 'Scan History' },
  analytics: { section: 'Analysis', title: 'Analytics' },
  reports: { section: 'Analysis', title: 'Reports' },
  settings: { section: 'System', title: 'Settings' },
};

export function Layout({ children }: { children: React.ReactNode }) {
  const {
    route,
    navigate,
    theme,
    toggleTheme,
    sidebarCollapsed,
    toggleSidebar,
    mobileNavOpen,
    setMobileNavOpen,
    globalSearch,
    setGlobalSearch,
    backendStatus,
    cycleBackendStatus,
    unreadAlertsCount,
    devices,
    networks,
    setSelectedDeviceIp,
    settings,
    showToast,
  } = useNoc();

  const [searchFocused, setSearchFocused] = useState(false);
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [route]);

  const crumb = ROUTE_BREADCRUMBS[route];

  const quickResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return { devices: [], networks: [] };
    return {
      devices: devices
        .filter(
          (d) =>
            d.ip.toLowerCase().includes(q) ||
            d.hostname.toLowerCase().includes(q) ||
            d.subnet.toLowerCase().includes(q)
        )
        .slice(0, 4),
      networks: networks
        .filter(
          (n) =>
            n.name.toLowerCase().includes(q) ||
            n.cidr.toLowerCase().includes(q) ||
            n.networkAddress.toLowerCase().includes(q)
        )
        .slice(0, 3),
    };
  }, [globalSearch, devices, networks]);

  const hasQuickResults = quickResults.devices.length > 0 || quickResults.networks.length > 0;

  const engineDot =
    backendStatus === 'connected'
      ? 'bg-noc-success'
      : backendStatus === 'connecting'
        ? 'bg-noc-warning'
        : 'bg-noc-critical';

  return (
    <div className="h-dvh w-full flex overflow-hidden bg-noc-bg text-noc-text">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 bg-black/60 backdrop-blur-[2px] z-30 lg:hidden"
          aria-hidden="true"
        />
      )}

      {/* Fixed Enterprise Sidebar */}
      <aside
        id="app-sidebar"
        aria-label="Primary navigation"
        className={`fixed lg:static inset-y-0 left-0 z-40 h-dvh shrink-0 bg-noc-sidebar border-r border-noc-border flex flex-col justify-between transition-[transform,width] duration-[280ms] ease-in-out lg:translate-x-0 w-[248px] ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        } ${sidebarCollapsed ? 'lg:w-[80px]' : 'lg:w-[248px]'}`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {/* Brand Header (64px) */}
          <div className="h-[64px] shrink-0 px-3 border-b border-noc-border flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="flex items-center px-[11px] h-10 min-w-0 flex-1 text-left rounded-[8px] focus:outline-none focus-visible:ring-2 focus-visible:ring-noc-accent"
            >
              <span className="w-8 h-8 rounded-[8px] bg-noc-accent text-white flex items-center justify-center shrink-0 shadow-[0_0_14px_rgba(105,56,245,0.35)]">
                <Radar className="w-[17px] h-[17px]" strokeWidth={2.1} aria-hidden="true" />
              </span>
              <div
                className={`flex flex-col min-w-0 overflow-hidden whitespace-nowrap transition-[max-width,opacity,margin] duration-[280ms] ease-in-out ml-2.5 max-w-[164px] opacity-100 ${
                  sidebarCollapsed ? 'lg:max-w-0 lg:opacity-0 lg:ml-0' : 'lg:max-w-[164px] lg:opacity-100 lg:ml-2.5'
                }`}
              >
                <span className="text-[13.5px] font-semibold tracking-[-0.01em] text-noc-text truncate leading-tight">
                  Network Ping
                </span>
                <span className="text-[11px] font-medium text-noc-text-muted truncate leading-tight">
                  Enterprise NOC
                </span>
              </div>
            </button>

            {/* Mobile Close */}
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-8 h-8 shrink-0 rounded-[8px] text-noc-text-secondary hover:text-noc-text hover:bg-noc-surface transition-colors"
            >
              <X className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          {/* Navigation Groups */}
          <nav
            className={`px-3 py-2 flex flex-col gap-1 min-h-0 flex-1 noc-scroll max-lg:overflow-y-auto ${
              sidebarCollapsed ? 'lg:overflow-visible' : 'lg:overflow-y-auto lg:overflow-x-hidden'
            }`}
          >
            {NAV_GROUPS.map((group) => (
              <div
                key={group.section}
                className={`flex flex-col gap-0.5 ${
                  group.topBorder ? 'pt-2 mt-0.5 border-t border-noc-border-subtle' : ''
                }`}
              >
                <span
                  className={`px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-noc-text-muted overflow-hidden whitespace-nowrap transition-[max-height,opacity,margin] duration-[280ms] ease-in-out max-h-5 opacity-100 mb-0.5 ${
                    sidebarCollapsed ? 'lg:max-h-0 lg:opacity-0 lg:mb-0' : 'lg:max-h-5 lg:opacity-100 lg:mb-0.5'
                  }`}
                >
                  {group.section}
                </span>
                {group.items.map((item) => {
                  const active = route === item.id;
                  const Icon = item.icon;
                  return (
                    <Tooltip
                      key={item.id}
                      label={item.label}
                      side="right"
                      disabled={!sidebarCollapsed}
                      className="w-full flex"
                    >
                      <button
                        type="button"
                        onClick={() => navigate(item.id)}
                        aria-current={active ? 'page' : undefined}
                        className={`group relative w-full h-[34px] px-2.5 flex items-center rounded-[8px] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-noc-accent ${
                          active
                            ? 'bg-[color:var(--noc-accent-soft)] text-noc-text border border-noc-accent/35'
                            : 'text-noc-text-secondary hover:bg-noc-surface hover:text-noc-text border border-transparent'
                        }`}
                      >
                        {active && (
                          <span
                            className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-noc-accent"
                            aria-hidden="true"
                          />
                        )}
                        <span className="relative w-8 h-8 flex items-center justify-center shrink-0">
                          <Icon
                            className={`w-[17px] h-[17px] shrink-0 transition-colors duration-150 ${
                              active ? 'text-noc-accent' : 'text-noc-text-muted group-hover:text-noc-text-secondary'
                            }`}
                            strokeWidth={1.85}
                          />
                          {item.showBadge && unreadAlertsCount > 0 && sidebarCollapsed && (
                            <span
                              aria-hidden="true"
                              className="hidden lg:block absolute top-1 right-1 w-2 h-2 rounded-full bg-noc-critical ring-2 ring-noc-sidebar"
                            />
                          )}
                        </span>
                        <span
                          className={`flex items-center justify-between gap-2 min-w-0 flex-1 overflow-hidden whitespace-nowrap transition-[max-width,opacity,margin] duration-[280ms] ease-in-out ml-2 max-w-[168px] opacity-100 ${
                            sidebarCollapsed ? 'lg:max-w-0 lg:opacity-0 lg:ml-0' : 'lg:max-w-[168px] lg:opacity-100 lg:ml-2'
                          }`}
                        >
                          <span className="text-[13px] font-medium truncate">
                            {item.label}
                          </span>
                          {item.showBadge && unreadAlertsCount > 0 && (
                            <span
                              role="status"
                              className="inline-flex items-center justify-center min-w-[20px] h-[18px] px-1.5 text-[11px] rounded-full bg-noc-critical text-white font-semibold tabular-nums shrink-0"
                            >
                              {unreadAlertsCount}
                            </span>
                          )}
                        </span>
                      </button>
                    </Tooltip>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="shrink-0 px-3 py-2.5 border-t border-noc-border-subtle">
          <div className="rounded-[10px] bg-noc-surface/70 border border-noc-border h-[44px] px-2.5 flex items-center">
            <span className="w-8 h-8 flex items-center justify-center shrink-0">
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${engineDot}`} aria-hidden="true" />
            </span>
            <div
              className={`flex flex-col min-w-0 overflow-hidden whitespace-nowrap transition-[max-width,opacity,margin] duration-[280ms] ease-in-out ml-2 max-w-[168px] opacity-100 ${
                sidebarCollapsed ? 'lg:max-w-0 lg:opacity-0 lg:ml-0' : 'lg:max-w-[168px] lg:opacity-100 lg:ml-2'
              }`}
            >
              <span className="text-[12px] font-medium text-noc-text truncate leading-tight">
                Local Engine v1.4.2
              </span>
              <span className="text-[11px] font-mono tabular-nums text-noc-text-muted truncate leading-tight">
                {settings.backendUrl.replace(/^https?:\/\//, '')}
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 h-dvh overflow-hidden">
        {/* Top Enterprise Header (64px) */}
        <header className="h-[64px] shrink-0 bg-noc-sidebar/90 backdrop-blur-sm border-b border-noc-border px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-[8px] border border-noc-border bg-noc-surface text-noc-text hover:bg-noc-surface-hover transition-colors"
            >
              <Menu className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
            </button>
            <span className="hidden lg:inline-flex shrink-0">
              <Tooltip label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} side="bottom">
                <button
                  type="button"
                  onClick={toggleSidebar}
                  aria-expanded={!sidebarCollapsed}
                  aria-controls="app-sidebar"
                  aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                  className="inline-flex items-center justify-center w-9 h-9 shrink-0 rounded-[8px] bg-noc-surface border border-noc-border text-noc-text-secondary hover:text-noc-text hover:bg-noc-surface-hover transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-noc-accent"
                >
                  {sidebarCollapsed ? (
                    <PanelLeftOpen key="expand" className="w-4 h-4" strokeWidth={1.9} aria-hidden="true" />
                  ) : (
                    <PanelLeftClose key="collapse" className="w-4 h-4" strokeWidth={1.9} aria-hidden="true" />
                  )}
                </button>
              </Tooltip>
            </span>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 min-w-0">
              <span className="hidden sm:inline text-[12.5px] font-medium text-noc-text-muted whitespace-nowrap">
                {crumb.section}
              </span>
              <span className="hidden sm:inline text-noc-border text-[13px]">/</span>
              <span className="text-[14px] font-semibold text-noc-text truncate">
                {crumb.title}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Global Quick Search */}
            <div className="hidden md:block relative w-[240px] lg:w-[290px]">
              <div className="relative flex items-center">
                <Search
                  className="w-4 h-4 text-noc-text-muted absolute left-3 pointer-events-none"
                  strokeWidth={1.85}
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={globalSearch}
                  onChange={(e) => setGlobalSearch(e.target.value)}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                  placeholder="Search IP, hostname, or subnet…"
                  aria-label="Global search"
                  className="noc-input w-full h-9 pl-9 pr-8 text-[13px] placeholder:text-noc-text-muted"
                />
                {globalSearch.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setGlobalSearch('')}
                    aria-label="Clear global search"
                    className="absolute right-2 p-1 rounded-[6px] text-noc-text-muted hover:text-noc-text"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={2} />
                  </button>
                )}
              </div>

              {searchFocused && globalSearch.trim().length > 0 && (
                <div className="absolute right-0 mt-1.5 w-[340px] rounded-[12px] bg-noc-card border border-noc-border shadow-[var(--noc-shadow-elevated)] z-50 p-2 flex flex-col gap-1.5">
                  {!hasQuickResults ? (
                    <div className="px-3 py-2.5 text-[12.5px] text-noc-text-secondary">
                      No matching IP, hostname, or subnet found.
                    </div>
                  ) : (
                    <>
                      {quickResults.devices.length > 0 && (
                        <div className="flex flex-col gap-0.5">
                          <span className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-noc-text-muted">
                            Devices
                          </span>
                          {quickResults.devices.map((d) => (
                            <button
                              key={d.ip}
                              type="button"
                              onMouseDown={() => {
                                setSelectedDeviceIp(d.ip);
                                setGlobalSearch('');
                                navigate('devices');
                              }}
                              className="w-full px-2.5 py-1.5 rounded-[8px] hover:bg-noc-surface flex items-center justify-between gap-2 text-left transition-colors"
                            >
                              <span className="font-mono text-[12.5px] text-noc-text tabular-nums">
                                {d.ip}
                              </span>
                              <span className="text-[12px] text-noc-text-secondary truncate">
                                {d.hostname}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                      {quickResults.networks.length > 0 && (
                        <div className="flex flex-col gap-0.5 pt-1 border-t border-noc-border-subtle">
                          <span className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-noc-text-muted">
                            Subnets
                          </span>
                          {quickResults.networks.map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onMouseDown={() => {
                                setGlobalSearch('');
                                navigate('networks');
                              }}
                              className="w-full px-2.5 py-1.5 rounded-[8px] hover:bg-noc-surface flex items-center justify-between gap-2 text-left transition-colors"
                            >
                              <span className="text-[12.5px] font-medium text-noc-text truncate">
                                {n.name}
                              </span>
                              <span className="font-mono text-[12px] text-noc-accent tabular-nums">
                                {n.cidr}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Backend Connection Status Toggle */}
            <Tooltip label="Cycle engine connection state" side="bottom">
              <button
                type="button"
                onClick={() => {
                  cycleBackendStatus();
                  showToast({
                    tone: 'info',
                    title: 'Collector connection state updated',
                    message: 'Previewing local FastAPI engine connection status.',
                  });
                }}
                className="hidden sm:inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-noc-accent rounded-[8px]"
              >
                <BackendStatusIndicator status={backendStatus} />
              </button>
            </Tooltip>

            {/* Unread Alerts Shortcut */}
            <Tooltip label="View active alerts" side="bottom">
              <button
                type="button"
                onClick={() => navigate('alerts')}
                aria-label={`View ${unreadAlertsCount} unread alerts`}
                className="relative inline-flex items-center justify-center w-9 h-9 rounded-[8px] bg-noc-surface border border-noc-border text-noc-text-secondary hover:text-noc-text hover:bg-noc-surface-hover transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-noc-accent"
              >
                <Bell className="w-4 h-4" strokeWidth={1.85} aria-hidden="true" />
                {unreadAlertsCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-noc-critical text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                    {unreadAlertsCount}
                  </span>
                )}
              </button>
            </Tooltip>

            {/* Theme Toggle */}
            <Tooltip label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} side="bottom">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle light and dark theme"
                className="inline-flex items-center justify-center w-9 h-9 rounded-[8px] bg-noc-surface border border-noc-border text-noc-text-secondary hover:text-noc-text hover:bg-noc-surface-hover transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-noc-accent"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4" strokeWidth={1.85} aria-hidden="true" />
                ) : (
                  <Moon className="w-4 h-4" strokeWidth={1.85} aria-hidden="true" />
                )}
              </button>
            </Tooltip>

            {/* Settings Shortcut */}
            <Tooltip label="System settings" side="bottom">
              <button
                type="button"
                onClick={() => navigate('settings')}
                aria-label="Application settings"
                className="inline-flex items-center justify-center w-9 h-9 rounded-[8px] bg-noc-surface border border-noc-border text-noc-text-secondary hover:text-noc-text hover:bg-noc-surface-hover transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-noc-accent"
              >
                <Settings className="w-4 h-4" strokeWidth={1.85} aria-hidden="true" />
              </button>
            </Tooltip>
          </div>
        </header>

        {/* Sole Main Vertical Scroll Area */}
        <main
          id="noc-main-scroll"
          ref={mainRef}
          className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden noc-scroll"
        >
          <div className="p-5 sm:p-6 lg:p-8 flex flex-col gap-6 max-w-[1560px] w-full mx-auto">
            {children}
          </div>
        </main>
      </div>

      {/* Global Toast Queue */}
      <ToastContainer />
    </div>
  );
}
