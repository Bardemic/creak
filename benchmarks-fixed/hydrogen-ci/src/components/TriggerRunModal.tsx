import { FormEvent, useState } from 'react';
import { ChevronDown, Play, X } from 'lucide-react';
import { BRANCH_OPTIONS, WORKFLOW_OPTIONS } from '../data/mockData';

interface TriggerRunModalProps {
  open: boolean;
  onClose: () => void;
  onTrigger: (payload: { workflow: string; branch: string; commitRef: string; reason: string }) => void;
}

export function TriggerRunModal({ open, onClose, onTrigger }: TriggerRunModalProps) {
  const [workflow, setWorkflow] = useState(WORKFLOW_OPTIONS[0].id);
  const [branch, setBranch] = useState(BRANCH_OPTIONS[0]);
  const [commitRef, setCommitRef] = useState('HEAD');
  const [reason, setReason] = useState('');

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onTrigger({
      workflow,
      branch,
      commitRef: commitRef.trim() || 'HEAD',
      reason: reason.trim(),
    });
    setCommitRef('HEAD');
    setReason('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trigger-run-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 dark:border-slate-800 sm:px-5 sm:py-4">
          <div>
            <h2
              id="trigger-run-title"
              className="text-base font-semibold text-slate-900 dark:text-white"
            >
              Trigger Pipeline Run
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Dispatch a manual workflow execution on the runner fleet.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close modal"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-4 sm:p-5">
          <div>
            <label
              htmlFor="trigger-workflow"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
            >
              Workflow
            </label>
            <div className="relative mt-1.5">
              <select
                id="trigger-workflow"
                value={workflow}
                onChange={(e) => setWorkflow(e.target.value)}
                title={WORKFLOW_OPTIONS.find((wf) => wf.id === workflow)?.label}
                className="h-10 w-full appearance-none truncate rounded-lg border border-slate-200 bg-slate-50 pl-3 pr-8 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
              >
                {WORKFLOW_OPTIONS.map((wf) => (
                  <option key={wf.id} value={wf.id}>
                    {wf.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            </div>
          </div>

          <div>
            <label
              htmlFor="trigger-branch"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
            >
              Branch
            </label>
            <div className="relative mt-1.5">
              <select
                id="trigger-branch"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                title={branch}
                className="h-10 w-full appearance-none truncate rounded-lg border border-slate-200 bg-slate-50 pl-3 pr-8 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
              >
                {BRANCH_OPTIONS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            </div>
          </div>

          <div>
            <label
              htmlFor="trigger-commit-ref"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
            >
              Commit Ref
            </label>
            <input
              id="trigger-commit-ref"
              type="text"
              value={commitRef}
              onChange={(e) => setCommitRef(e.target.value)}
              placeholder="HEAD or commit SHA (e.g. 9f3c21a)"
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900 placeholder:text-slate-600 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:bg-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="trigger-reason"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
            >
              Run Note <span className="font-normal lowercase text-slate-500 dark:text-slate-400">(optional)</span>
            </label>
            <input
              id="trigger-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Verify hotfix build before canary deploy"
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 placeholder:text-slate-600 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:bg-slate-900"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 hover:bg-indigo-700"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Dispatch Run
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
