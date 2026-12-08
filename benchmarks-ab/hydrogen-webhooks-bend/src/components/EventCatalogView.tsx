import { useMemo, useState } from 'react';
import { Code2, Copy, Search, Users } from 'lucide-react';
import type { EventCategory, EventSchema } from '../types';

interface EventCatalogViewProps {
  events: EventSchema[];
  onNotify: (title: string, description?: string, tone?: 'success' | 'info' | 'warning') => void;
}

const CATEGORIES: EventCategory[] = ['All', 'Billing', 'Orders', 'Customers', 'Security', 'System'];

const CATEGORY_BADGE: Record<Exclude<EventCategory, 'All'>, string> = {
  Billing: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300',
  Orders: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  Customers: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  Security: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
  System: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
};

export function EventCatalogView({ events, onNotify }: EventCatalogViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<EventCategory>('All');
  const [selectedEventId, setSelectedEventId] = useState<string>(events[0]?.id ?? '');
  const [previewTab, setPreviewTab] = useState<'schema' | 'sample'>('schema');

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((ev) => {
      if (selectedCategory !== 'All' && ev.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        ev.name.toLowerCase().includes(q) ||
        ev.description.toLowerCase().includes(q) ||
        ev.category.toLowerCase().includes(q)
      );
    });
  }, [events, searchQuery, selectedCategory]);

  const activeEvent = useMemo(
    () =>
      filteredEvents.find((e) => e.id === selectedEventId) ??
      filteredEvents[0] ??
      events[0] ??
      null,
    [filteredEvents, selectedEventId, events]
  );

  const handleCopyJson = async (data: Record<string, unknown>, label: string) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
    } catch {
      // Ignore clipboard errors in restricted environments
    }
    onNotify(`${label} copied`, `Copied ${activeEvent?.name ?? 'event'} JSON`, 'info');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
          Event Catalog
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Browse versioned webhook event schemas, subscriber counts, and sample payloads.
        </p>
      </div>

      {/* Search & Category Pills */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="relative flex-1 lg:max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search event schemas..."
            aria-label="Search event catalog"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:bg-slate-900"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by category">
          {CATEGORIES.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                aria-pressed={active}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
      </div>

      {/* Master-Detail Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Event List */}
        <div className="space-y-2.5 lg:col-span-5">
          {filteredEvents.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              No event schemas match your search.
            </div>
          ) : (
            filteredEvents.map((ev) => {
              const isSelected = activeEvent?.id === ev.id;
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setSelectedEventId(ev.id)}
                  className={`w-full rounded-xl border p-4 text-left transition-colors ${
                    isSelected
                      ? 'border-indigo-500 bg-indigo-50/50 ring-1 ring-indigo-500 dark:border-indigo-400 dark:bg-indigo-500/10'
                      : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                      {ev.name}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        CATEGORY_BADGE[ev.category]
                      }`}
                    >
                      {ev.category}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {ev.description}
                  </p>
                  <div className="mt-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="tabular-nums">
                        {ev.subscriberCount} {ev.subscriberCount === 1 ? 'subscriber' : 'subscribers'}
                      </span>
                    </span>
                    <span className="font-mono text-[11px]">v{ev.version}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Schema & Payload Preview */}
        <div className="lg:col-span-7">
          {activeEvent ? (
            <div className="sticky top-20 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 xl:flex-row xl:items-center xl:justify-between dark:border-slate-800">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Code2 className="h-4 w-4 text-indigo-500" aria-hidden="true" />
                    <h2 className="font-mono text-base font-semibold text-slate-900 dark:text-white">
                      {activeEvent.name}
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {activeEvent.description}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5 self-start rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setPreviewTab('schema')}
                    className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                      previewTab === 'schema'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    JSON Schema
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTab('sample')}
                    className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                      previewTab === 'sample'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    Sample Payload
                  </button>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>
                  API Version: <code className="font-mono">{activeEvent.version}</code> &middot;{' '}
                  <span className="tabular-nums">{activeEvent.subscriberCount} active endpoints</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyJson(
                      previewTab === 'schema' ? activeEvent.schema : activeEvent.samplePayload,
                      previewTab === 'schema' ? 'JSON Schema' : 'Sample Payload'
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-500/10"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy</span>
                </button>
              </div>

              <pre className="mt-3 max-h-[460px] overflow-auto rounded-xl border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-indigo-200 dark:border-slate-800">
                {JSON.stringify(
                  previewTab === 'schema' ? activeEvent.schema : activeEvent.samplePayload,
                  null,
                  2
                )}
              </pre>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
