import React from 'react';
import { Check, Copy } from 'lucide-react';
import { useClipboard } from '../../hooks/useClipboard';

interface SqlBlockProps {
  sql: string;
  fontSize?: string;
  onCopied?: () => void;
  title?: string;
}

const SQL_KEYWORDS = new Set([
  'SELECT',
  'FROM',
  'WHERE',
  'GROUP',
  'BY',
  'ORDER',
  'LIMIT',
  'AS',
  'AND',
  'OR',
  'NOT',
  'NULL',
  'IS',
  'IN',
  'ON',
  'JOIN',
  'LEFT',
  'RIGHT',
  'INNER',
  'OUTER',
  'MERGE',
  'INTO',
  'USING',
  'WHEN',
  'MATCHED',
  'THEN',
  'UPDATE',
  'SET',
  'INSERT',
  'VALUES',
  'CREATE',
  'REPLACE',
  'TABLE',
  'COPY',
  'CASE',
  'END',
  'ELSE',
  'DESC',
  'ASC',
  'DISTINCT',
  'BETWEEN',
  'HAVING',
  'INTERVAL',
  'CAST',
  'WITHIN',
  'OVER',
  'PARTITION',
]);

const SQL_FUNCTIONS = new Set([
  'DATE_TRUNC',
  'COUNT',
  'ROUND',
  'SUM',
  'AVG',
  'MAX',
  'MIN',
  'DATE',
  'ABS',
  'ARRAY_AGG',
  'PERCENTILE_CONT',
  'CURRENT_DATE',
  'CURRENT_TIMESTAMP',
]);

function highlightSqlLine(line: string): React.ReactNode[] {
  const tokenRegex = /('(?:[^'\\]|\\.)*'|--.*$|\b[A-Za-z_][A-Za-z0-9_]*\b|\b\d+(?:\.\d+)?\b)/g;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('--')) {
      nodes.push(
        <span key={keyIdx++} className="text-slate-400 dark:text-slate-500 italic">
          {token}
        </span>
      );
    } else if (token.startsWith("'")) {
      nodes.push(
        <span key={keyIdx++} className="text-emerald-600 dark:text-emerald-400">
          {token}
        </span>
      );
    } else if (/^\d/.test(token)) {
      nodes.push(
        <span key={keyIdx++} className="text-amber-600 dark:text-amber-300">
          {token}
        </span>
      );
    } else if (SQL_KEYWORDS.has(token.toUpperCase())) {
      nodes.push(
        <span key={keyIdx++} className="text-sky-600 dark:text-sky-400 font-semibold">
          {token}
        </span>
      );
    } else if (SQL_FUNCTIONS.has(token.toUpperCase())) {
      nodes.push(
        <span key={keyIdx++} className="text-violet-600 dark:text-violet-400">
          {token}
        </span>
      );
    } else {
      nodes.push(token);
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }
  return nodes;
}

export const SqlBlock: React.FC<SqlBlockProps> = ({
  sql,
  fontSize = '13px',
  onCopied,
  title = 'SQL',
}) => {
  const { copiedKey, copy } = useClipboard();
  const isCopied = copiedKey === 'sql';
  const lines = sql.trim().split('\n');

  const handleCopy = async () => {
    const ok = await copy(sql.trim(), 'sql');
    if (ok && onCopied) onCopied();
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090e18] overflow-hidden">
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/70">
        <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {title}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
        >
          {isCopied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-500" />
              Copied
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              Copy SQL
            </>
          )}
        </button>
      </div>
      <div className="overflow-x-auto p-3.5">
        <pre
          className="font-mono leading-relaxed text-slate-800 dark:text-slate-200 m-0"
          style={{ fontSize }}
        >
          {lines.map((line, i) => (
            <div key={i} className="table-row">
              <span className="table-cell pr-4 text-right select-none text-slate-400 dark:text-slate-600 tabular-nums">
                {i + 1}
              </span>
              <span className="table-cell whitespace-pre">
                {highlightSqlLine(line)}
              </span>
            </div>
          ))}
        </pre>
      </div>
    </div>
  );
};
