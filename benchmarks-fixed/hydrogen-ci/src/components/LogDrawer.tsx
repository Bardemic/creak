import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  GitBranch,
  GitCommitHorizontal,
  RotateCcw,
  Server,
  Terminal,
  User,
  X,
} from 'lucide-react';
import { PipelineRun } from '../types';
import { formatDuration } from '../utils/format';
import { RunStatusBadge } from './StatusBadge';

interface LogDrawerProps {
  run: PipelineRun | null;
  onClose: () => void;
  onRerun: (run: PipelineRun) => void;
}

export function LogDrawer({ run, onClose, onRerun }: LogDrawerProps) {
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({});
  const [copiedLogs, setCopiedLogs] = useState(false);

  useEffect(() => {
    if (!run) return;
    const defaults: Record<string, boolean> = {};
    run.steps.forEach((step) => {
      defaults[step.id] = step.status === 'failed' || step.status === 'running' || run.steps.length <= 2;
    });
    // Ensure at least one step is expanded for immediate inspection
    if (!Object.values(defaults).some(Boolean) && run.steps.length > 0) {
      defaults[run.steps[run.steps.length - 1].id] = true;
    }
    setExpandedSteps(defaults);
    setCopiedLogs(false);
  }, [run?.id]);

  if (!run) return null;

  const toggleStep = (stepId: string) => {
    setExpandedSteps((prev) => ({ ...prev, [stepId]: !prev[stepId] }));
  };

  const handleCopyAll = async () => {
    const text = run.steps
      .map((s) => `=== ${s.name} (${s.status}) ===\n${s.lines.join('\n')}`)
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard fallback ignored if blocked in non-HTTPS iframe
    }
    setCopiedLogs(true);
    setTimeout(() => setCopiedLogs(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={`Logs for run #${run.runNumber}`}>
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <div className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                #{run.runNumber}
              </span>
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {run.workflow}
              </span>
              <RunStatusBadge status={run.status} />
            </div>
            <h2 className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {run.commitMessage}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close log drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Metadata Strip */}
        <div className="grid grid-cols-2 gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs dark:border-slate-800 dark:bg-slate-950/50 sm:grid-cols-4">
          <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <GitBranch className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span title={run.branch} className="truncate font-mono">{run.branch}</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <GitCommitHorizontal className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="font-mono">{run.sha}</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <User className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span title={run.authorName} className="truncate">{run.authorName}</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <Server className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span title={run.runnerName} className="truncate font-mono">{run.runnerName}</span>
          </div>
        </div>

        {/* Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-2.5 dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Terminal className="h-3.5 w-3.5 shrink-0" />
            <span>
              Duration: <strong className="text-slate-700 dark:text-slate-200">{formatDuration(run.durationSec)}</strong> · Started {run.ageLabel}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleCopyAll}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {copiedLogs ? (
                <>
                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 shrink-0" />
                  Copy Logs
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => onRerun(run)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" />
              Rerun
            </button>
          </div>
        </div>

        {/* Steps & Terminal Output */}
        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {run.steps.map((step, index) => {
            const isOpen = !!expandedSteps[step.id];
            return (
              <div
                key={step.id}
                className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/60"
              >
                <button
                  type="button"
                  onClick={() => toggleStep(step.id)}
                  className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {isOpen ? (
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                    )}
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400">0{index + 1}</span>
                    <span title={step.name} className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">
                      {step.name}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {formatDuration(step.durationSec)}
                    </span>
                    <RunStatusBadge status={step.status} />
                  </div>
                </button>

                {isOpen && (
                  <div className="border-t border-slate-200 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-slate-200 dark:border-slate-800">
                    {step.lines.map((line, lineIdx) => {
                      const isError =
                        line.includes('FAIL') ||
                        line.includes('Error:') ||
                        line.includes('Expected');
                      const isPass = line.includes('PASS') || line.includes('passed');
                      return (
                        <div
                          key={lineIdx}
                          className={`flex gap-3 rounded px-1.5 py-0.5 ${
                            isError
                              ? 'bg-rose-500/15 text-rose-300'
                              : isPass
                                ? 'text-emerald-300'
                                : 'text-slate-300'
                          }`}
                        >
                          <span className="w-6 shrink-0 select-none text-right text-slate-400">
                            {lineIdx + 1}
                          </span>
                          <span className="min-w-0 wrap-anywhere whitespace-pre-wrap">{line}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
