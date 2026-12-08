import {
  Activity,
  GitBranch,
  KeyRound,
  Play,
  Server,
  Settings,
  Sun,
  Moon,
  Menu,
  X,
  Zap,
} from 'lucide-react';
import { NavTab } from '../types';

interface NavItem {
  id: NavTab;
  label: string;
  icon: typeof Activity;
  badge?: string | number;
}

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenTriggerModal: () => void;
  mobileNavOpen: boolean;
  onSetMobileNavOpen: (open: boolean) => void;
  runningCount: number;
  onlineRunners: number;
  totalRunners: number;
  secretsCount: number;
}

const TAB_TITLES: Record<NavTab, { title: string; subtitle: string }> = {
  pipelines: {
    title: 'Pipelines',
    subtitle: 'Monitor workflow executions, inspect build logs, and trigger runs.',
  },
  runners: {
    title: 'Build Runners',
    subtitle: 'Self-hosted bare metal and ephemeral cloud build fleet health.',
  },
  secrets: {
    title: 'Environment Secrets',
    subtitle: 'Encrypted variables scoped to deployment environments and pipelines.',
  },
  settings: {
    title: 'Workspace Settings',
    subtitle: 'Execution limits, concurrency policies, and team access control.',
  },
};

export function Sidebar({
  activeTab,
  onSelectTab,
  mobileNavOpen,
  onSetMobileNavOpen,
  runningCount,
  onlineRunners,
  totalRunners,
  secretsCount,
}: Omit<AppShellProps, 'darkMode' | 'onToggleDarkMode' | 'onOpenTriggerModal'>) {
  const navItems: NavItem[] = [
    {
      id: 'pipelines',
      label: 'Pipelines',
      icon: Activity,
      badge: runningCount > 0 ? `${runningCount} live` : undefined,
    },
    {
      id: 'runners',
      label: 'Runners',
      icon: Server,
      badge: `${onlineRunners}/${totalRunners}`,
    },
    {
      id: 'secrets',
      label: 'Secrets',
      icon: KeyRound,
      badge: secretsCount,
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: Settings,
    },
  ];

  const navContent = (
    <div className="flex h-full flex-col justify-between bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      <div>
        {/* Brand Header */}
        <div className="flex h-16 items-center justify-between px-5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm shadow-indigo-600/20">
              <Zap className="h-4.5 w-4.5 fill-current" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                  PipeRun
                </span>
                <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                  Cloud
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">acme-platform</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSetMobileNavOpen(false)}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Repository Pill */}
        <div className="px-3.5 pt-4 pb-2">
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60">
            <GitBranch className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="truncate font-mono font-medium text-slate-700 dark:text-slate-300">
              acme/core-services
            </span>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="space-y-1 px-3 py-2" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  onSetMobileNavOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive
                        ? 'text-indigo-600 dark:text-indigo-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                  {item.label}
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      isActive
                        ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/25 dark:text-indigo-200'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Fleet Status Card */}
      <div className="p-3.5 border-t border-slate-200 dark:border-slate-800">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Fleet Control Plane
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Healthy
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {onlineRunners} of {totalRunners} runners online · Queue latency 0.4s
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {navContent}
      </aside>

      {/* Mobile & Tablet Slide-over Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => onSetMobileNavOpen(false)}
          />
          <aside className="relative z-10 h-full w-68 max-w-[82vw] shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}

export function TopHeader({
  activeTab,
  darkMode,
  onToggleDarkMode,
  onOpenTriggerModal,
  onSetMobileNavOpen,
}: Pick<
  AppShellProps,
  'activeTab' | 'darkMode' | 'onToggleDarkMode' | 'onOpenTriggerModal' | 'onSetMobileNavOpen'
>) {
  const meta = TAB_TITLES[activeTab];

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90 sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={() => onSetMobileNavOpen(true)}
          className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-4.5 w-4.5" />
        </button>
        <div className="min-w-0">
          <h1
            title={meta.title}
            className="truncate text-base font-semibold tracking-tight text-slate-900 dark:text-white sm:text-lg"
          >
            {meta.title}
          </h1>
          <p
            title={meta.subtitle}
            className="hidden truncate text-xs text-slate-500 dark:text-slate-400 sm:block"
          >
            {meta.subtitle}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
        <button
          type="button"
          onClick={onToggleDarkMode}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
          aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={onOpenTriggerModal}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white shadow-sm shadow-indigo-600/20 transition-colors hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 sm:px-3.5 sm:text-sm"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>Trigger Run</span>
        </button>
      </div>
    </header>
  );
}
