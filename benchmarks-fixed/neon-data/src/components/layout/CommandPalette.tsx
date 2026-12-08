import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Database,
  GitBranch,
  LayoutDashboard,
  Moon,
  Play,
  Plus,
  Search,
  Settings,
  Sun,
  Terminal,
} from 'lucide-react';
import type { CatalogTable, NavPage, Pipeline, ThemeMode } from '../../types';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  pipelines: Pipeline[];
  tables: CatalogTable[];
  theme: ThemeMode;
  onNavigate: (page: NavPage) => void;
  onInspectPipeline: (pipelineId: string) => void;
  onInspectTable: (tableId: string) => void;
  onToggleTheme: () => void;
  onOpenNewPipeline: () => void;
  onOpenTriggerSync: () => void;
}

interface CommandItem {
  id: string;
  group: 'Navigation' | 'Actions' | 'Pipelines' | 'Data Catalog';
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  action: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  pipelines,
  tables,
  theme,
  onNavigate,
  onInspectPipeline,
  onInspectTable,
  onToggleTheme,
  onOpenNewPipeline,
  onOpenTriggerSync,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const nav: CommandItem[] = [
      {
        id: 'nav-overview',
        group: 'Navigation',
        title: 'Overview Dashboard',
        subtitle: 'KPIs, query telemetry, clusters, incidents',
        icon: <LayoutDashboard className="w-4 h-4 text-sky-500" />,
        action: () => onNavigate('overview'),
      },
      {
        id: 'nav-pipelines',
        group: 'Navigation',
        title: 'Pipelines',
        subtitle: 'ETL/ELT schedules, run inspector, logs',
        icon: <GitBranch className="w-4 h-4 text-indigo-500" />,
        action: () => onNavigate('pipelines'),
      },
      {
        id: 'nav-catalog',
        group: 'Navigation',
        title: 'Data Catalog',
        subtitle: 'Warehouse tables, column schemas, sample SQL',
        icon: <Database className="w-4 h-4 text-emerald-500" />,
        action: () => onNavigate('catalog'),
      },
      {
        id: 'nav-queries',
        group: 'Navigation',
        title: 'Query Monitor',
        subtitle: 'Live & recent warehouse queries',
        icon: <Terminal className="w-4 h-4 text-violet-500" />,
        action: () => onNavigate('queries'),
      },
      {
        id: 'nav-settings',
        group: 'Navigation',
        title: 'Settings',
        subtitle: 'Connections, alert thresholds, API keys',
        icon: <Settings className="w-4 h-4 text-slate-500" />,
        action: () => onNavigate('settings'),
      },
    ];

    const actions: CommandItem[] = [
      {
        id: 'act-theme',
        group: 'Actions',
        title: `Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`,
        subtitle: 'Toggle StrataData interface appearance',
        icon:
          theme === 'dark' ? (
            <Sun className="w-4 h-4 text-amber-400" />
          ) : (
            <Moon className="w-4 h-4 text-sky-600" />
          ),
        action: onToggleTheme,
      },
      {
        id: 'act-new-pipe',
        group: 'Actions',
        title: 'Create New Pipeline',
        subtitle: 'Configure a new ETL/ELT sync schedule',
        icon: <Plus className="w-4 h-4 text-emerald-500" />,
        action: onOpenNewPipeline,
      },
      {
        id: 'act-trigger-sync',
        group: 'Actions',
        title: 'Trigger Manual Sync',
        subtitle: 'Run an incremental or full-refresh pipeline batch',
        icon: <Play className="w-4 h-4 text-sky-500" />,
        action: onOpenTriggerSync,
      },
    ];

    const pipeItems: CommandItem[] = pipelines.map((p) => ({
      id: `pipe-${p.id}`,
      group: 'Pipelines',
      title: p.name,
      subtitle: `${p.source} → ${p.destination} · ${p.status}`,
      icon: <GitBranch className="w-4 h-4 text-slate-400" />,
      action: () => onInspectPipeline(p.id),
    }));

    const tableItems: CommandItem[] = tables.map((t) => ({
      id: `tbl-${t.id}`,
      group: 'Data Catalog',
      title: `${t.schema}.${t.name}`,
      subtitle: `${t.modelType} · ${t.owner} · ${t.freshnessState}`,
      icon: <Database className="w-4 h-4 text-slate-400" />,
      action: () => onInspectTable(t.id),
    }));

    return [...nav, ...actions, ...pipeItems, ...tableItems];
  }, [
    pipelines,
    tables,
    theme,
    onNavigate,
    onInspectPipeline,
    onInspectTable,
    onToggleTheme,
    onOpenNewPipeline,
    onOpenTriggerSync,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 14);
    return items
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.group.toLowerCase().includes(q)
      )
      .slice(0, 14);
  }, [items, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % Math.max(filtered.length, 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev <= 0 ? Math.max(filtered.length - 1, 0) : prev - 1
        );
      } else if (e.key === 'Enter' && filtered[selectedIndex]) {
        e.preventDefault();
        filtered[selectedIndex].action();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, filtered, selectedIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-slate-950/60 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        className="animate-fade-scale w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0f1623] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a table, pipeline, page, or action…"
            className="flex-1 bg-transparent rounded-md px-1.5 py-0.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-600 dark:placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60"
          />
          <kbd className="rounded border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 text-[10px] font-mono text-slate-600 dark:text-slate-400">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto py-2">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No matching assets or commands for &ldquo;{query}&rdquo;
            </div>
          ) : (
            filtered.map((item, idx) => {
              const selected = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    item.action();
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'bg-sky-500/12 text-slate-900 dark:text-slate-100'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="shrink-0">{item.icon}</span>
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.subtitle}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      {item.group}
                    </span>
                    {selected && <ArrowRight className="w-3.5 h-3.5 text-sky-500 shrink-0" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 text-[11px] text-slate-500 dark:text-slate-400">
          <span>↑↓ to navigate · ↵ to select</span>
          <span className="font-mono">StrataData Quick Jump</span>
        </div>
      </div>
    </div>
  );
};
