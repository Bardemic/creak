import React from 'react';

type BadgeTone = 'emerald' | 'sky' | 'amber' | 'rose' | 'slate' | 'indigo' | 'violet';

interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
  pulse?: boolean;
  dot?: boolean;
  size?: 'xs' | 'sm';
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  emerald:
    'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  sky: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
  amber:
    'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
  rose: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25',
  slate:
    'bg-slate-500/12 text-slate-700 dark:text-slate-300 border-slate-500/25',
  indigo:
    'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-500/25',
  violet:
    'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25',
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  emerald: 'bg-emerald-500',
  sky: 'bg-sky-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  slate: 'bg-slate-400',
  indigo: 'bg-indigo-500',
  violet: 'bg-violet-500',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  label,
  tone = 'slate',
  pulse = false,
  dot = true,
  size = 'sm',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap ${
        size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs'
      } ${TONE_CLASSES[tone]}`}
    >
      {dot && (
        <span
          className={`h-1.5 w-1.5 rounded-full shrink-0 ${DOT_CLASSES[tone]} ${
            pulse ? 'animate-pulse-dot' : ''
          }`}
        />
      )}
      {label}
    </span>
  );
};

export function getStatusTone(
  status: string
): { tone: BadgeTone; label: string; pulse?: boolean } {
  switch (status) {
    case 'succeeded':
    case 'fresh':
    case 'passed':
    case 'connected':
    case 'resolved':
    case 'active':
      return {
        tone: 'emerald',
        label: status.charAt(0).toUpperCase() + status.slice(1),
      };
    case 'running':
      return { tone: 'sky', label: 'Running', pulse: true };
    case 'scaling':
      return { tone: 'indigo', label: 'Auto-Scaling', pulse: true };
    case 'queued':
      return { tone: 'violet', label: 'Queued', pulse: true };
    case 'warning':
    case 'degraded':
    case 'acknowledged':
      return {
        tone: 'amber',
        label: status.charAt(0).toUpperCase() + status.slice(1),
      };
    case 'failed':
    case 'critical':
    case 'stale':
    case 'open':
    case 'disconnected':
    case 'revoked':
      return {
        tone: 'rose',
        label: status.charAt(0).toUpperCase() + status.slice(1),
      };
    case 'idle':
    case 'paused':
    case 'suspended':
    case 'pending':
    case 'info':
    default:
      return {
        tone: 'slate',
        label: status.charAt(0).toUpperCase() + status.slice(1),
      };
  }
}
