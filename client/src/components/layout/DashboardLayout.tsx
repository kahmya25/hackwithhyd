import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  Flame,
  History,
  BrainCircuit,
  Network,
  BookOpenCheck,
  FileText,
  BarChart3,
  Settings,
  Search,
  Bell,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Command,
  ShieldCheck,
  Layers,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import { ResolveIQLogo } from './ResolveIQLogo';
import { cn, formatRelativeTime, getSeverityStyle } from '@/lib/utils';
import { api } from '@/lib/api';
import type { Incident } from '@/types';
import { Badge } from '@/components/ui/primitives';

const WORKSPACES = [
  'All Workspaces',
  'Production — Core Platform',
  'Payments & Checkout',
  'EU-West Infrastructure',
];

interface NavSection {
  label: string;
  items: Array<{
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
    aiAccent?: boolean;
  }>;
}

export function DashboardLayout({
  workspace,
  onWorkspaceChange,
}: {
  workspace: string;
  onWorkspaceChange: (ws: string) => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [allIncidents, setAllIncidents] = useState<Incident[]>([]);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    api.getIncidents().then(setAllIncidents).catch(() => {});
  }, [location.pathname]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const activeCount = allIncidents.filter((i) => i.status !== 'resolved').length;

  const navSections: NavSection[] = [
    {
      label: 'Operations',
      items: [
        { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
        {
          to: '/dashboard/incidents',
          label: 'Live Incidents',
          icon: Flame,
          badge: activeCount > 0 ? String(activeCount) : undefined,
        },
        { to: '/dashboard/history', label: 'Incident History', icon: History },
      ],
    },
    {
      label: 'Intelligence',
      items: [
        { to: '/dashboard/investigation', label: 'AI Investigation', icon: BrainCircuit, aiAccent: true },
        { to: '/dashboard/memory', label: 'Memory Explorer', icon: Network, aiAccent: true },
      ],
    },
    {
      label: 'Knowledge',
      items: [
        { to: '/dashboard/runbooks', label: 'Runbooks', icon: BookOpenCheck },
        { to: '/dashboard/postmortems', label: 'Post-Mortems', icon: FileText },
      ],
    },
    {
      label: 'Platform',
      items: [
        { to: '/dashboard/analytics', label: 'Analytics', icon: BarChart3 },
        { to: '/dashboard/settings', label: 'Settings', icon: Settings },
      ],
    },
  ];

  const filteredSearch = searchQuery.trim()
    ? allIncidents.filter((i) => {
        const q = searchQuery.toLowerCase();
        return (
          i.id.toLowerCase().includes(q) ||
          i.title.toLowerCase().includes(q) ||
          i.affectedService.toLowerCase().includes(q) ||
          i.rootCause.toLowerCase().includes(q)
        );
      })
    : allIncidents.slice(0, 6);

  const notifications = allIncidents
    .filter((i) => i.status !== 'resolved')
    .slice(0, 4);

  const SidebarContent = ({ isMobile = false }: { isMobile?: boolean }) => (
    <div className="flex h-full flex-col justify-between bg-[#070C17] border-r border-slate-800/80">
      <div>
        {/* Brand Header */}
        <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-4">
          <button
            onClick={() => navigate('/')}
            className="flex items-center text-left focus:outline-none"
            title="Return to ResolveIQ Landing"
          >
            <ResolveIQLogo collapsed={collapsed && !isMobile} />
          </button>
          {!isMobile ? (
            <button
              onClick={() => setCollapsed((c) => !c)}
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800/70 hover:text-slate-100"
              aria-label="Toggle sidebar"
            >
              {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
          ) : (
            <button
              onClick={() => setMobileOpen(false)}
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800/70"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Quick Search Trigger inside Sidebar */}
        {(!collapsed || isMobile) && (
          <div className="px-3 pt-3">
            <button
              onClick={() => setSearchOpen(true)}
              className="flex w-full items-center justify-between rounded-lg border border-slate-800/90 bg-[#0B1222] px-3 py-2 text-xs text-slate-400 transition-colors hover:border-slate-700 hover:text-slate-200"
            >
              <span className="flex items-center gap-2">
                <Search className="h-3.5 w-3.5 text-slate-500" />
                Quick jump...
              </span>
              <kbd className="inline-flex items-center gap-0.5 rounded border border-slate-700/80 bg-slate-800/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                <Command className="h-2.5 w-2.5" />K
              </kbd>
            </button>
          </div>
        )}

        {/* Navigation Sections */}
        <nav className="mt-3 space-y-4 px-2.5">
          {navSections.map((section) => (
            <div key={section.label}>
              {(!collapsed || isMobile) && (
                <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {section.label}
                </div>
              )}
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/dashboard'}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'group relative flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-all duration-150',
                          isActive
                            ? item.aiAccent
                              ? 'bg-cyan-500/10 text-cyan-300 border border-cyan-500/25 shadow-[0_0_20px_-8px_rgba(6,182,212,0.4)]'
                              : 'bg-blue-500/10 text-white border border-blue-500/25'
                            : 'text-slate-400 border border-transparent hover:bg-slate-800/50 hover:text-slate-100',
                          collapsed && !isMobile && 'justify-center px-2'
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
                            <span
                              className={cn(
                                'absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full',
                                item.aiAccent ? 'bg-cyan-400' : 'bg-blue-500'
                              )}
                            />
                          )}
                          <Icon
                            className={cn(
                              'h-4 w-4 shrink-0',
                              isActive
                                ? item.aiAccent
                                  ? 'text-cyan-400'
                                  : 'text-blue-400'
                                : 'text-slate-400 group-hover:text-slate-200'
                            )}
                          />
                          {(!collapsed || isMobile) && (
                            <span className="flex-1 truncate">{item.label}</span>
                          )}
                          {(!collapsed || isMobile) && item.badge && (
                            <span className="rounded-full bg-red-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-red-300 border border-red-500/30">
                              {item.badge}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {/* Footer Guardrail & Memory Status */}
      <div className="border-t border-slate-800/80 p-3">
        {!collapsed || isMobile ? (
          <div className="rounded-lg border border-slate-800/80 bg-[#0B1222]/80 p-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 font-medium text-cyan-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                Human-Gated Mode
              </span>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            </div>
            <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
              Persistent memory synced. Destructive actions require explicit SRE approval.
            </p>
          </div>
        ) : (
          <div className="flex justify-center" title="Human-Gated Safety Active">
            <ShieldCheck className="h-4 w-4 text-cyan-400" />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#050811] text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden md:block shrink-0 transition-all duration-200 sticky top-0 h-screen z-30',
          collapsed ? 'w-[68px]' : 'w-[248px]'
        )}
      >
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 md:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/70 backdrop-blur-sm"
              onClick={() => setMobileOpen(false)}
            />
            <motion.div
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="fixed inset-y-0 left-0 w-[260px]"
            >
              <SidebarContent isMobile />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-800/80 bg-[#070C17]/85 px-4 backdrop-blur-md lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 md:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Workspace Selector */}
            <div className="hidden sm:flex items-center gap-2 rounded-lg border border-slate-800 bg-[#0B1222] px-2.5 py-1.5">
              <Layers className="h-3.5 w-3.5 text-blue-400 shrink-0" />
              <select
                value={workspace}
                onChange={(e) => onWorkspaceChange(e.target.value)}
                className="bg-transparent text-xs font-medium text-slate-200 focus:outline-none cursor-pointer"
                aria-label="Workspace selector"
              >
                {WORKSPACES.map((ws) => (
                  <option key={ws} value={ws} className="bg-[#0B1222] text-slate-200">
                    {ws}
                  </option>
                ))}
              </select>
            </div>

            {/* Global Search Bar */}
            <button
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-2 rounded-lg border border-slate-800/90 bg-[#0B1222] px-3 py-1.5 text-xs text-slate-400 transition-colors hover:border-slate-700 hover:text-slate-200 w-44 sm:w-64 lg:w-80"
            >
              <Search className="h-3.5 w-3.5 text-slate-500 shrink-0" />
              <span className="truncate flex-1 text-left">Search incidents, logs, runbooks...</span>
              <span className="hidden sm:inline font-mono text-[10px] text-slate-500">⌘K</span>
            </button>
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* System Status Indicator */}
            <div className="hidden lg:flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-300">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
              </span>
              Memory Engine Online
            </div>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                className="relative rounded-lg border border-slate-800 bg-[#0B1222] p-2 text-slate-400 hover:border-slate-700 hover:text-slate-100"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {activeCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[9px] font-bold text-white">
                    {activeCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-800 bg-[#0B1222] p-3 shadow-2xl z-50">
                  <div className="mb-2 flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="text-xs font-semibold text-slate-200">Active Incident Alerts</span>
                    <span className="text-[10px] text-cyan-400">{notifications.length} live</span>
                  </div>
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-500">All systems nominal.</p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          onClick={() => {
                            setNotifOpen(false);
                            navigate(`/dashboard/investigation/${n.id}`);
                          }}
                          className="w-full rounded-lg border border-slate-800/80 bg-[#070C17] p-2.5 text-left hover:border-cyan-500/40 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-semibold text-cyan-400">{n.id}</span>
                            <Badge className={getSeverityStyle(n.severity)}>{n.severity}</Badge>
                          </div>
                          <p className="mt-1 line-clamp-1 text-xs font-medium text-slate-200">{n.title}</p>
                          <p className="mt-0.5 text-[10px] text-slate-400">
                            {n.affectedService} • {formatRelativeTime(n.createdAt)} • {n.confidenceScore}% AI match
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile */}
            <div className="flex items-center gap-2.5 rounded-lg border border-slate-800 bg-[#0B1222] py-1 pl-1.5 pr-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-gradient-to-br from-blue-600 to-violet-600 text-[11px] font-bold text-white">
                ER
              </div>
              <div className="hidden sm:block text-left leading-tight">
                <div className="text-xs font-medium text-slate-200">Elena Rostova</div>
                <div className="text-[10px] text-slate-400">Principal SRE</div>
              </div>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 bg-enterprise-grid p-4 lg:p-6">
          <div className="mx-auto max-w-[1440px]">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Global Command Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 pt-20 backdrop-blur-sm px-4"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-xl border border-slate-700/80 bg-[#0B1222] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 border-b border-slate-800 px-4 py-3">
              <Search className="h-4 w-4 text-cyan-400" />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search incidents by ID, service, error symptom, or root cause..."
                className="flex-1 bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
              <button
                onClick={() => setSearchOpen(false)}
                className="rounded border border-slate-700 px-1.5 py-0.5 font-mono text-[10px] text-slate-400"
              >
                ESC
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-2 space-y-1">
              {filteredSearch.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">No matching incidents found in memory.</div>
              ) : (
                filteredSearch.map((inc) => (
                  <button
                    key={inc.id}
                    onClick={() => {
                      setSearchOpen(false);
                      navigate(`/dashboard/investigation/${inc.id}`);
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left hover:bg-slate-800/70 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-cyan-400">{inc.id}</span>
                        <span className="truncate text-xs font-medium text-slate-100">{inc.title}</span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                        <span>{inc.affectedService}</span>
                        <span>•</span>
                        <span className="capitalize">{inc.status}</span>
                        {inc.isHistorical && (
                          <span className="inline-flex items-center gap-1 text-cyan-400">
                            <Sparkles className="h-3 w-3" /> In Memory
                          </span>
                        )}
                      </div>
                    </div>
                    <ExternalLink className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
