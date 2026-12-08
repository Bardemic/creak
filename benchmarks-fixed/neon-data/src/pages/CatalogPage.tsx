import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Code2,
  Database,
  GitFork,
  KeyRound,
  Lock,
  Search,
  ShieldCheck,
  Table2,
  Tag,
} from 'lucide-react';
import type { CatalogTable, FreshnessState } from '../types';
import { StatusBadge, getStatusTone } from '../components/ui/StatusBadge';
import { Drawer } from '../components/ui/Drawer';
import { SqlBlock } from '../components/ui/SqlBlock';
import { formatNumber } from '../utils/format';

interface CatalogPageProps {
  tables: CatalogTable[];
  selectedTableId: string | null;
  onSelectTable: (id: string | null) => void;
  sqlFontSize: string;
  compactTables: boolean;
  onNotify: (title: string, description?: string, variant?: 'default' | 'success' | 'warning' | 'error') => void;
}

const SCHEMAS: Array<CatalogTable['schema'] | 'all'> = [
  'all',
  'mart',
  'staging',
  'raw',
  'ml_features',
  'finance',
];

export const CatalogPage: React.FC<CatalogPageProps> = ({
  tables,
  selectedTableId,
  onSelectTable,
  sqlFontSize,
  compactTables,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [schemaFilter, setSchemaFilter] = useState<CatalogTable['schema'] | 'all'>('all');
  const [freshnessFilter, setFreshnessFilter] = useState<FreshnessState | 'all'>('all');
  const [activeTag, setActiveTag] = useState<string | null>(null);

  // Drawer internal state
  const [drawerTab, setDrawerTab] = useState<'schema' | 'sql' | 'lineage'>('schema');
  const [columnSearch, setColumnSearch] = useState('');
  const [sqlPreset, setSqlPreset] = useState<'sample' | 'freshness' | 'nulls'>('sample');

  const allTags = useMemo(() => {
    const set = new Set<string>();
    tables.forEach((t) => t.tags.forEach((tag) => set.add(tag)));
    return Array.from(set).sort();
  }, [tables]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tables.filter((t) => {
      if (schemaFilter !== 'all' && t.schema !== schemaFilter) return false;
      if (freshnessFilter !== 'all' && t.freshnessState !== freshnessFilter) return false;
      if (activeTag && !t.tags.includes(activeTag)) return false;
      if (!q) return true;
      return (
        `${t.schema}.${t.name}`.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.owner.toLowerCase().includes(q) ||
        t.tags.some((tag) => tag.toLowerCase().includes(q)) ||
        t.columns.some((c) => c.name.toLowerCase().includes(q))
      );
    });
  }, [tables, search, schemaFilter, freshnessFilter, activeTag]);

  const selectedTable = useMemo(
    () => tables.find((t) => t.id === selectedTableId) ?? null,
    [tables, selectedTableId]
  );

  const filteredColumns = useMemo(() => {
    if (!selectedTable) return [];
    const q = columnSearch.trim().toLowerCase();
    if (!q) return selectedTable.columns;
    return selectedTable.columns.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.type.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
    );
  }, [selectedTable, columnSearch]);

  const activeSql = useMemo(() => {
    if (!selectedTable) return '';
    const fqn = `${selectedTable.schema}.${selectedTable.name}`;
    if (sqlPreset === 'sample') return selectedTable.sampleSql;
    if (sqlPreset === 'freshness') {
      const tsCol =
        selectedTable.columns.find((c) => c.type.includes('TIMESTAMP') || c.type === 'DATE')
          ?.name ?? selectedTable.columns[0]?.name ?? 'updated_at';
      return `-- Check table freshness and total row count
SELECT
  '${fqn}' AS model_name,
  COUNT(*) AS total_rows,
  MAX(${tsCol}) AS latest_record_at,
  CURRENT_TIMESTAMP AS checked_at
FROM ${fqn};`;
    }
    const checkCols = selectedTable.columns
      .slice(0, 5)
      .map(
        (c) =>
          `  ROUND(100.0 * SUM(CASE WHEN ${c.name} IS NULL THEN 1 ELSE 0 END) / COUNT(*), 2) AS ${c.name}_null_pct`
      )
      .join(',\n');
    return `-- Column null-rate profile across ${fqn}
SELECT
  COUNT(*) AS sampled_rows,
${checkCols}
FROM ${fqn};`;
  }, [selectedTable, sqlPreset]);

  const openTableInspector = (id: string) => {
    setColumnSearch('');
    setDrawerTab('schema');
    setSqlPreset('sample');
    onSelectTable(id);
  };

  const cellPad = compactTables ? 'py-2.5 px-2.5' : 'py-3 px-3';

  return (
    <div className="space-y-5">
      {/* Schema Filter Bar & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {SCHEMAS.map((schema) => {
            const active = schemaFilter === schema;
            const count =
              schema === 'all'
                ? tables.length
                : tables.filter((t) => t.schema === schema).length;
            return (
              <button
                key={schema}
                type="button"
                onClick={() => setSchemaFilter(schema)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-medium border transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'bg-white dark:bg-[#0f1623] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                }`}
              >
                <span>{schema === 'all' ? 'All Schemas' : schema}</span>
                <span
                  className={`text-[10px] px-1.5 rounded ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative">
          <select
            aria-label="Filter by freshness SLA"
            value={freshnessFilter}
            onChange={(e) => setFreshnessFilter(e.target.value as FreshnessState | 'all')}
            className="appearance-none rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] pl-3 pr-8 py-1.5 text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500/40 cursor-pointer"
          >
            <option value="all">All Freshness States</option>
            <option value="fresh">Fresh (Within SLA)</option>
            <option value="warning">Warning (Near SLA)</option>
            <option value="stale">Stale (SLA Breached)</option>
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
        </div>
      </div>

      {/* Search + Tag Pills */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tables, columns, owners, or tags…"
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-600 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
          />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-400 mr-1">
            <Tag className="w-3 h-3 shrink-0" />
            Tags:
          </span>
          {allTags.map((tag) => {
            const active = activeTag === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => setActiveTag(active ? null : tag)}
                className={`px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/40'
                    : 'bg-white dark:bg-[#0f1623] text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                {tag}
              </button>
            );
          })}
          {activeTag && (
            <button
              type="button"
              onClick={() => setActiveTag(null)}
              className="text-[11px] text-sky-600 dark:text-sky-400 hover:underline ml-1 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Catalog Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                <th className="py-3 px-3">Table / Model</th>
                <th className="py-3 px-3">Owner</th>
                <th className="py-3 px-3 text-right">Rows & Size</th>
                <th className="py-3 px-3">Freshness SLA</th>
                <th className="py-3 px-3 hidden xl:table-cell">Governance Tags</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-10 text-center text-slate-500 dark:text-slate-400"
                  >
                    No warehouse models match your search criteria.
                  </td>
                </tr>
              ) : (
                filtered.map((tbl) => {
                  const fresh = getStatusTone(tbl.freshnessState);
                  return (
                    <tr
                      key={tbl.id}
                      onClick={() => openTableInspector(tbl.id)}
                      className="hover:bg-slate-50/90 dark:hover:bg-slate-800/35 transition-colors cursor-pointer group"
                    >
                      <td className={`${cellPad} max-w-[230px] xl:max-w-[340px]`}>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Database className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 group-hover:text-sky-500 transition-colors shrink-0" />
                          <span
                            title={`${tbl.schema}.${tbl.name}`}
                            className="font-mono font-semibold text-slate-900 dark:text-slate-100 group-hover:text-sky-600 dark:group-hover:text-sky-400 truncate"
                          >
                            <span className="text-slate-600 dark:text-slate-400">
                              {tbl.schema}.
                            </span>
                            {tbl.name}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono text-slate-600 dark:text-slate-300 shrink-0">
                            {tbl.modelType}
                          </span>
                        </div>
                        <p
                          title={tbl.description}
                          className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 truncate"
                        >
                          {tbl.description}
                        </p>
                      </td>

                      <td className={cellPad}>
                        <div className="font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {tbl.owner}
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {tbl.team}
                        </div>
                      </td>

                      <td className={`${cellPad} text-right font-mono tabular-nums whitespace-nowrap`}>
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {formatNumber(tbl.rowCount)} rows
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400">
                          {tbl.sizeGb >= 1
                            ? `${tbl.sizeGb.toFixed(2)} GB`
                            : `${Math.round(tbl.sizeGb * 1024)} MB`}
                        </div>
                      </td>

                      <td className={cellPad}>
                        <StatusBadge label={fresh.label} tone={fresh.tone} />
                        <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap">
                          {tbl.lastUpdatedAgo} · {tbl.slaWindow}
                        </div>
                      </td>

                      <td className={`${cellPad} hidden xl:table-cell`}>
                        <div className="flex items-center gap-1 flex-wrap max-w-[200px]">
                          {tbl.tags.map((tag) => (
                            <span
                              key={tag}
                              className={`px-2 py-0.5 rounded-md text-[10px] font-medium ${
                                tag === 'PII' || tag === 'SOX' || tag === 'GDPR'
                                  ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20'
                                  : tag === 'Certified' || tag === 'Tier-1'
                                  ? 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Table Schema & Sample SQL Drawer */}
      <Drawer
        open={Boolean(selectedTable)}
        onClose={() => onSelectTable(null)}
        title={selectedTable ? `${selectedTable.schema}.${selectedTable.name}` : ''}
        subtitle={selectedTable?.description}
        badge={
          selectedTable ? (
            <StatusBadge
              label={getStatusTone(selectedTable.freshnessState).label}
              tone={getStatusTone(selectedTable.freshnessState).tone}
            />
          ) : null
        }
        widthClass="max-w-3xl"
      >
        {selectedTable && (
          <div className="space-y-5">
            {/* Metadata Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Row Count', val: formatNumber(selectedTable.rowCount) },
                { label: 'Storage Footprint', val: `${selectedTable.sizeGb.toFixed(2)} GB` },
                { label: 'Columns', val: `${selectedTable.columns.length} cols` },
                { label: 'Freshness SLA', val: `${selectedTable.lastUpdatedAgo} / ${selectedTable.slaWindow}` },
              ].map((m) => (
                <div
                  key={m.label}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3"
                >
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {m.label}
                  </div>
                  <div className="mt-1 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {m.val}
                  </div>
                </div>
              ))}
            </div>

            {/* Inspector Sub-Tabs */}
            <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800">
              {(
                [
                  { id: 'schema', label: 'Schema Columns', icon: Table2 },
                  { id: 'sql', label: 'Sample SQL', icon: Code2 },
                  { id: 'lineage', label: 'Lineage & Quality', icon: GitFork },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = drawerTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDrawerTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors cursor-pointer -mb-px ${
                      active
                        ? 'border-sky-500 text-sky-600 dark:text-sky-400'
                        : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Tab 1: Schema Columns */}
            {drawerTab === 'schema' && (
              <div className="space-y-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={columnSearch}
                    onChange={(e) => setColumnSearch(e.target.value)}
                    placeholder="Filter columns by name, type, or description…"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  />
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 px-3.5 font-semibold">Column</th>
                          <th className="py-2.5 px-3.5 font-semibold">Data Type</th>
                          <th className="py-2.5 px-3.5 font-semibold text-right">Null %</th>
                          <th className="py-2.5 px-3.5 font-semibold">Description</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {filteredColumns.map((col) => (
                          <tr
                            key={col.name}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                          >
                            <td className="py-2.5 px-3.5 font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <span>{col.name}</span>
                                {col.isPrimaryKey && (
                                  <span
                                    title="Primary Key"
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px]"
                                  >
                                    <KeyRound className="w-2.5 h-2.5" />
                                    PK
                                  </span>
                                )}
                                {col.isForeignKey && (
                                  <span className="px-1.5 py-0.2 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px]">
                                    FK
                                  </span>
                                )}
                                {col.isPii && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 text-[10px]">
                                    <Lock className="w-2.5 h-2.5" />
                                    PII
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3.5 font-mono text-[11px] text-sky-700 dark:text-sky-300 whitespace-nowrap">
                              {col.type}
                              {!col.nullable && (
                                <span className="ml-1.5 text-[10px] text-slate-600 dark:text-slate-400">
                                  NOT NULL
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                              <span
                                className={
                                  col.nullRatePct > 5
                                    ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                    : 'text-slate-500 dark:text-slate-400'
                                }
                              >
                                {col.nullRatePct.toFixed(1)}%
                              </span>
                            </td>
                            <td className="py-2.5 px-3.5 text-slate-600 dark:text-slate-300">
                              {col.description}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 2: Sample SQL */}
            {drawerTab === 'sql' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-0.5">
                    {(
                      [
                        { id: 'sample', label: 'Analytics Query' },
                        { id: 'freshness', label: 'Freshness Check' },
                        { id: 'nulls', label: 'Null Profile' },
                      ] as const
                    ).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setSqlPreset(preset.id)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                          sqlPreset === preset.id
                            ? 'bg-sky-600 text-white'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <span className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                    Dialect: Snowflake / ANSI SQL
                  </span>
                </div>

                <SqlBlock
                  sql={activeSql}
                  fontSize={sqlFontSize}
                  title={`${selectedTable.schema}.${selectedTable.name} · ${sqlPreset}`}
                  onCopied={() =>
                    onNotify(
                      'SQL copied to clipboard',
                      `Ready to paste for ${selectedTable.schema}.${selectedTable.name}`,
                      'success'
                    )
                  }
                />
              </div>
            )}

            {/* Tab 3: Lineage & Quality Assertions */}
            {drawerTab === 'lineage' && (
              <div className="space-y-5">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                    Model Lineage Graph
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-mono uppercase text-slate-400">
                        Upstream ({selectedTable.upstream.length})
                      </div>
                      {selectedTable.upstream.map((up) => (
                        <div
                          key={up}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f1623] px-2.5 py-2 font-mono text-[11px] text-slate-700 dark:text-slate-300 truncate"
                        >
                          {up}
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-center gap-2">
                      <ArrowRight className="w-4 h-4 text-slate-400 hidden md:block shrink-0" />
                      <div className="w-full rounded-lg border-2 border-sky-500 bg-sky-500/10 px-3 py-2.5 text-center font-mono text-xs font-semibold text-sky-700 dark:text-sky-300">
                        {selectedTable.schema}.{selectedTable.name}
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-400 hidden md:block shrink-0" />
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[10px] font-mono uppercase text-slate-400">
                        Downstream ({selectedTable.downstream.length})
                      </div>
                      {selectedTable.downstream.map((down) => (
                        <div
                          key={down}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f1623] px-2.5 py-2 font-mono text-[11px] text-slate-700 dark:text-slate-300 truncate"
                        >
                          {down}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2.5 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                    Data Quality Assertions ({selectedTable.assertions.length})
                  </h4>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                    {selectedTable.assertions.map((a, i) => {
                      const tone = getStatusTone(a.status);
                      return (
                        <div
                          key={i}
                          className="flex items-center justify-between gap-3 px-4 py-3 bg-white dark:bg-[#0f1623] text-xs"
                        >
                          <div>
                            <div className="font-medium text-slate-900 dark:text-slate-100">
                              {a.name}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              {a.type} · Checked {a.lastChecked}
                            </div>
                          </div>
                          <StatusBadge label={tone.label} tone={tone.tone} size="xs" />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
};
