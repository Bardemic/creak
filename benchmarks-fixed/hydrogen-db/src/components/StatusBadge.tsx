import React from 'react';
import { ClusterStatus, IndexHintSeverity } from '../types';

export const ClusterStatusBadge: React.FC<{ status: ClusterStatus }> = ({ status }) => {
  const styles: Record<ClusterStatus, { badge: string; dot: string }> = {
    Healthy: {
      badge:
        'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
      dot: 'bg-emerald-500',
    },
    Degraded: {
      badge:
        'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70',
      dot: 'bg-rose-500 animate-pulse',
    },
    Scaling: {
      badge:
        'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70',
      dot: 'bg-sky-500 animate-pulse',
    },
    Maintenance: {
      badge:
        'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
      dot: 'bg-amber-500',
    },
  };

  const current = styles[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${current.badge}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${current.dot}`} />
      {status}
    </span>
  );
};

export const IndexHintBadge: React.FC<{ label: string; severity: IndexHintSeverity }> = ({
  label,
  severity,
}) => {
  const styles: Record<IndexHintSeverity, string> = {
    critical:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70',
    warning:
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
    info:
      'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70',
    optimal:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium border whitespace-nowrap ${styles[severity]}`}
    >
      {label}
    </span>
  );
};
