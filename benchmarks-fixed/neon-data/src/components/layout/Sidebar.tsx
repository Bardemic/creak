import React from 'react';
import {
  Activity,
  ChevronDown,
  Database,
  GitBranch,
  LayoutDashboard,
  Settings,
  Terminal,
  X,
} from 'lucide-react';
import type { NavPage, WorkspaceId } from '../../types';
import { WORKSPACES } from '../../data/mockData';

interface SidebarProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  workspace: WorkspaceId;
  onWorkspaceChange: (ws: WorkspaceId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  counts: {
    activeIncidents: number;
    failingPipelines: number;
    catalogTables: number;
    runningQueries: number;
  };
}

const StrataLogo: React.FC = () => (
  <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <rect width="28" height="28" rx="7" className="fill-sky-600 dark:fill-sky-500" />
    <path
      d="M6.5 10.5L14 6.5L21.5 10.5L14 14.5L6.5 10.5Z"
      fill="white"
      fillOpacity="0.96"
    />
    <path
      d="M6.5 14.6L14 18.6L21.5 14.6"
      stroke="white"
      strokeOpacity="0.82"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M6.5 18.5L14 22.5L21.5 18.5"
      stroke="white"
      strokeOpacity="0.52"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onNavigate,
  workspace,
  onWorkspaceChange,
  mobileOpen,
  onCloseMobile,
  counts,
}) => {
  const navItems: Array<{
    id: NavPage;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: string | number;
    badgeTone?: 'rose' | 'sky' | 'slate';
  }> = [
    {
      id: 'overview',
      label: 'Overview',
      icon: LayoutDashboard,
      badge: counts.activeIncidents > 0 ? counts.activeIncidents : undefined,
      badgeTone: 'rose',
    },
    {
      id: 'pipelines',
      label: 'Pipelines',
      icon: GitBranch,
      badge: counts.failingPipelines > 0 ? `${counts.failingPipelines} alert` : undefined,
      badgeTone: 'rose',
    },
    {
      id: 'catalog',
      label: 'Data Catalog',
      icon: Database,
      badge: counts.catalogTables,
      badgeTone: 'slate',
    },
    {
      id: 'queries',
      label: 'Query Monitor',
      icon: Terminal,
      badge: counts.runningQueries > 0 ? `${counts.runningQueries} live` : undefined,
      badgeTone: 'sky',
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: Settings,
    },
  ];

  const currentWs = WORKSPACES.find((w) => w.id === workspace) ?? WORKSPACES[0];

  const handleSelect = (page: NavPage) => {
    onNavigate(page);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#0c121e] border-r border-slate-200 dark:border-slate-800/90">
      {/* Brand Header */}
      <div className="flex items-center justify-between h-14 px-4 border-b border-slate-200 dark:border-slate-800/90 shrink-0">
        <div className="flex items-center gap-2.5">
          <StrataLogo />
          <div className="leading-tight">
            <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
              StrataData
            </div>
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Observability Cloud
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Workspace Selector */}
      <div className="px-3 py-3 border-b border-slate-100 dark:border-slate-800/70">
        <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 px-1.5 mb-1.5">
          Workspace
        </label>
        <div className="relative">
          <select
            aria-label="Select workspace"
            value={workspace}
            onChange={(e) => onWorkspaceChange(e.target.value as WorkspaceId)}
            className="w-full appearance-none rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 pl-3 pr-8 py-2 text-xs font-mono font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500/40 cursor-pointer"
          >
            {WORKSPACES.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name}
              </option>
            ))}
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
        </div>
        <div className="flex items-center justify-between mt-1.5 px-1.5 text-[11px] text-slate-600 dark:text-slate-400">
          <span>{currentWs.region}</span>
          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            {currentWs.environment}
          </span>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1" aria-label="Primary navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border border-sky-500/20'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-sky-600 dark:text-sky-400' : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold tabular-nums shrink-0 ${
                    item.badgeTone === 'rose'
                      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                      : item.badgeTone === 'sky'
                      ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300'
                      : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Engine Status Footer */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800/90 shrink-0">
        <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 p-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
              <Activity className="w-3.5 h-3.5 text-emerald-500" />
              Telemetry Plane
            </span>
            <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
              99.98%
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
            4 engines connected · 1,980 tables monitored
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 h-dvh sticky top-0">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-slate-950/60 backdrop-blur-[2px]"
          onClick={onCloseMobile}
        >
          <aside
            className="w-64 max-w-[82vw] h-full shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};
