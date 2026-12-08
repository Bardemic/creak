import { FormEvent, useMemo, useState } from 'react';
import { Check, ChevronDown, Copy, Eye, EyeOff, KeyRound, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { EnvSecret, SecretScope } from '../types';
import { maskSecretValue } from '../utils/format';

interface SecretsViewProps {
  secrets: EnvSecret[];
  onAddSecret: (secret: Omit<EnvSecret, 'id' | 'updatedAt' | 'updatedBy' | 'lastUsed'>) => void;
  onDeleteSecret: (id: string) => void;
}

const SCOPES: SecretScope[] = ['All Environments', 'Production', 'Staging', 'Preview'];

const SCOPE_STYLES: Record<SecretScope, string> = {
  Production:
    'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300',
  Staging:
    'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
  'All Environments':
    'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300',
  Preview:
    'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300',
};

export function SecretsView({ secrets, onAddSecret, onDeleteSecret }: SecretsViewProps) {
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [scopeFilter, setScopeFilter] = useState<'all' | SecretScope>('all');
  const [showAddForm, setShowAddForm] = useState(false);

  const [newKey, setNewKey] = useState('');
  const [newValue, setNewValue] = useState('');
  const [newScope, setNewScope] = useState<SecretScope>('Production');

  const filteredSecrets = useMemo(() => {
    if (scopeFilter === 'all') return secrets;
    return secrets.filter((s) => s.scope === scopeFilter);
  }, [secrets, scopeFilter]);

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopy = async (secret: EnvSecret) => {
    try {
      await navigator.clipboard.writeText(secret.value);
    } catch {
      // Fallback ignored if clipboard permissions are restricted
    }
    setCopiedId(secret.id);
    setTimeout(() => {
      setCopiedId((prev) => (prev === secret.id ? null : prev));
    }, 1800);
  };

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    const cleanedKey = newKey.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    if (!cleanedKey || !newValue.trim()) return;
    onAddSecret({
      key: cleanedKey,
      value: newValue.trim(),
      scope: newScope,
    });
    setNewKey('');
    setNewValue('');
    setNewScope('Production');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner & Controls */}
      <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-balance text-sm font-semibold text-slate-900 dark:text-white">
              AES-256 Encrypted Environment Secrets
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Injected at runtime into matching workflow scopes and automatically redacted from build logs.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <select
              aria-label="Filter secrets by scope"
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value as 'all' | SecretScope)}
              className="h-9 appearance-none rounded-lg border border-slate-200 bg-slate-50 pl-3 pr-8 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="all">All scopes ({secrets.length})</option>
              {SCOPES.map((sc) => (
                <option key={sc} value={sc}>
                  {sc}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          </div>

          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            New Secret
          </button>
        </div>
      </section>

      {/* Optional Add Secret Inline Panel */}
      {showAddForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 shadow-xs dark:border-indigo-500/30 dark:bg-indigo-950/20"
        >
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Add Environment Secret
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Key Name
              </label>
              <input
                type="text"
                required
                value={newKey}
                onChange={(e) => setNewKey(e.target.value)}
                placeholder="NPM_PUBLISH_TOKEN"
                className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Secret Value
              </label>
              <input
                type="password"
                required
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                placeholder="Paste token or secret..."
                className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Scope
              </label>
              <div className="relative mt-1">
                <select
                  value={newScope}
                  onChange={(e) => setNewScope(e.target.value as SecretScope)}
                  className="h-9 w-full appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-8 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {SCOPES.map((sc) => (
                    <option key={sc} value={sc}>
                      {sc}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </div>
            </div>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              Save Secret
            </button>
          </div>
        </form>
      )}

      {/* Secrets List */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        {filteredSecrets.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <KeyRound className="h-9 w-9 text-slate-300 dark:text-slate-700" />
            <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">
              No secrets configured in this scope
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredSecrets.map((secret) => {
              const revealed = !!revealedIds[secret.id];
              const copied = copiedId === secret.id;
              return (
                <div
                  key={secret.id}
                  className="flex flex-col gap-3 p-4 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30 md:flex-row md:items-center md:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                        {secret.key}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                          SCOPE_STYLES[secret.scope]
                        }`}
                      >
                        {secret.scope}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <code className="max-w-full truncate rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-800 dark:bg-slate-950 dark:text-slate-200">
                        {revealed ? secret.value : maskSecretValue(secret.value)}
                      </code>
                      <span>·</span>
                      <span>
                        Updated {secret.updatedAt} by {secret.updatedBy}
                      </span>
                      <span className="hidden sm:inline">·</span>
                      <span className="hidden sm:inline">Last used {secret.lastUsed}</span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleReveal(secret.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      {revealed ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          Hide
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          Reveal
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopy(secret)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      {copied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteSecret(secret.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:bg-slate-800 dark:text-rose-400 dark:hover:bg-rose-500/10"
                      aria-label={`Delete ${secret.key}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
