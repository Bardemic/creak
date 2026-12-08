import React, { useState } from 'react';
import { X } from 'lucide-react';
import { EVENT_CATALOG } from '../../data/seed';
import { WebhookEndpoint } from '../../types/hookforge';
import { generateDemoSecret } from '../../utils/format';

interface NewEndpointModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (endpoint: WebhookEndpoint) => void;
}

export function NewEndpointModal({ open, onClose, onCreate }: NewEndpointModalProps) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('https://');
  const [description, setDescription] = useState('');
  const [selectedEvents, setSelectedEvents] = useState<string[]>(['invoice.paid']);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const toggleEvent = (eventName: string) => {
    setSelectedEvents((prev) =>
      prev.includes(eventName) ? prev.filter((e) => e !== eventName) : [...prev, eventName]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedUrl = url.trim();

    if (!trimmedName) {
      setError('Endpoint name is required.');
      return;
    }
    try {
      const parsed = new URL(trimmedUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        setError('URL must start with https:// or http://.');
        return;
      }
    } catch {
      setError('Please enter a valid destination URL.');
      return;
    }
    if (selectedEvents.length === 0) {
      setError('Select at least one subscribed event.');
      return;
    }

    const now = new Date().toISOString();
    const newEndpoint: WebhookEndpoint = {
      id: `ep_${Date.now().toString(36)}`,
      name: trimmedName,
      url: trimmedUrl,
      description: description.trim() || 'Custom webhook destination.',
      events: selectedEvents,
      enabled: true,
      status: 'active',
      deliveryRate: 100.0,
      avgLatencyMs: 92,
      deliveries24h: 0,
      signingSecret: generateDemoSecret(),
      createdAt: now,
      lastTriggeredAt: now,
    };

    onCreate(newEndpoint);
    setName('');
    setUrl('https://');
    setDescription('');
    setSelectedEvents(['invoice.paid']);
    setError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-endpoint-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="new-endpoint-title"
              className="text-lg font-semibold text-slate-900 dark:text-slate-100"
            >
              Add Webhook Endpoint
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Register a destination URL and choose which domain events to stream.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="ep-name"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Endpoint Name
            </label>
            <input
              id="ep-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Revenue Analytics Worker"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="ep-url"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Destination URL
            </label>
            <input
              id="ep-url"
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://api.example.com/webhooks/hookforge"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="ep-desc"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Description <span className="text-slate-400">(optional)</span>
            </label>
            <input
              id="ep-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short note on what this consumer processes"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Subscribed Events ({selectedEvents.length})
              </span>
              <button
                type="button"
                onClick={() =>
                  setSelectedEvents(
                    selectedEvents.length === EVENT_CATALOG.length
                      ? []
                      : EVENT_CATALOG.map((ev) => ev.name)
                  )
                }
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
              >
                {selectedEvents.length === EVENT_CATALOG.length ? 'Clear all' : 'Select all'}
              </button>
            </div>
            <div className="mt-2 grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-950/60">
              {EVENT_CATALOG.map((ev) => {
                const checked = selectedEvents.includes(ev.name);
                return (
                  <label
                    key={ev.id}
                    className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs transition-colors ${
                      checked
                        ? 'bg-indigo-50 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-200'
                        : 'text-slate-700 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-900'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleEvent(ev.name)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900"
                    />
                    <span className="truncate font-mono text-[11px]">{ev.name}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
            >
              Create Endpoint
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
