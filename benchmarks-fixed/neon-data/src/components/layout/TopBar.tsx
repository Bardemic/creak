import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Menu,
  Moon,
  Search,
  Sun,
} from 'lucide-react';
import type { NavPage, ThemeMode } from '../../types';

interface TopBarProps {
  activePage: NavPage;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenMobileMenu: () => void;
  onOpenCommandPalette: () => void;
  openIncidentCount: number;
  onClickIncidents: () => void;
}

const PAGE_TITLES: Record<NavPage, { title: string; subtitle: string }> = {
  overview: {
    title: 'Warehouse Overview',
    subtitle: 'Compute credits, query telemetry, clusters, and data quality health',
  },
  pipelines: {
    title: 'ETL / ELT Pipelines',
    subtitle: 'Orchestration runs, stage timelines, execution logs, and manual syncs',
  },
  catalog: {
    title: 'Data Catalog',
    subtitle: 'Governed warehouse models, column schemas, lineage, and sample SQL',
  },
  queries: {
    title: 'Query Monitor',
    subtitle: 'Live & historical SQL execution profiles, bytes scanned, and cluster tiers',
  },
  settings: {
    title: 'Platform Settings',
    subtitle: 'Warehouse connections, SLA alert thresholds, API keys, and preferences',
  },
};

export const TopBar: React.FC<TopBarProps> = ({
  activePage,
  theme,
  onToggleTheme,
  onOpenMobileMenu,
  onOpenCommandPalette,
  openIncidentCount,
  onClickIncidents,
}) => {
  const meta = PAGE_TITLES[activePage];

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-slate-200 dark:border-slate-800/90 bg-white/85 dark:bg-[#0c121e]/85 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="min-w-0">
          <h1
            title={meta.title}
            className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 truncate"
          >
            {meta.title}
          </h1>
          <p
            title={meta.subtitle}
            className="hidden md:block text-xs text-slate-600 dark:text-slate-400 truncate"
          >
            {meta.subtitle}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {/* Command Palette Trigger */}
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="h-8 flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 hover:bg-slate-100 dark:hover:bg-slate-800 px-2.5 text-xs text-slate-600 dark:text-slate-300 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Search className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Search tables, pipelines…</span>
          <kbd className="hidden sm:inline-flex items-center rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-1.5 py-0.5 text-[10px] leading-none font-mono text-slate-600 dark:text-slate-300">
            ⌘K
          </kbd>
        </button>

        {/* System Health Pill */}
        <button
          type="button"
          onClick={onClickIncidents}
          className={`h-8 hidden md:inline-flex items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
            openIncidentCount > 0
              ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/15'
              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15'
          }`}
        >
          {openIncidentCount > 0 ? (
            <>
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{openIncidentCount} open {openIncidentCount === 1 ? 'incident' : 'incidents'}</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>All SLAs healthy</span>
            </>
          )}
        </button>

        {/* Theme Toggle */}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="hidden xl:inline">Light</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <span className="hidden xl:inline">Dark</span>
            </>
          )}
        </button>

        {/* User Avatar */}
        <div
          title="Maya Lin · Staff Data Engineer"
          className="hidden sm:flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 text-white text-xs font-semibold shadow-sm select-none"
        >
          ML
        </div>
      </div>
    </header>
  );
};
