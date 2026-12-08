import { useMemo, useState } from 'react';
import { Braces, Search, Users } from 'lucide-react';
import { EventCategory, EventSchemaDefinition, WebhookEndpoint } from '../../types/hookforge';
import { Badge } from '../ui/Badge';
import { CopyButton } from '../ui/CopyButton';

interface EventCatalogViewProps {
  events: EventSchemaDefinition[];
  endpoints: WebhookEndpoint[];
}

const CATEGORIES: ('All' | EventCategory)[] = [
  'All',
  'Payments',
  'Orders',
  'Subscriptions',
  'Identity',
  'System',
];

export function EventCatalogView({ events, endpoints }: EventCatalogViewProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | EventCategory>('All');
  const [selectedEventId, setSelectedEventId] = useState<string>(events[0]?.id ?? '');
  const [previewTab, setPreviewTab] = useState<'schema' | 'sample'>('schema');

  const subscriberCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const ep of endpoints) {
      if (!ep.enabled) continue;
      for (const ev of ep.events) {
        map[ev] = (map[ev] ?? 0) + 1;
      }
    }
    return map;
  }, [endpoints]);

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((ev) => {
      const matchesCat = category === 'All' || ev.category === category;
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        ev.name.toLowerCase().includes(q) ||
        ev.description.toLowerCase().includes(q) ||
        ev.category.toLowerCase().includes(q)
      );
    });
  }, [events, search, category]);

  const activeEvent = useMemo(() => {
    return (
      filteredEvents.find((e) => e.id === selectedEventId) ??
      filteredEvents[0] ??
      null
    );
  }, [filteredEvents, selectedEventId]);

  const previewJson = activeEvent
    ? JSON.stringify(
        previewTab === 'schema' ? activeEvent.schema : activeEvent.samplePayload,
        null,
        2
      )
    : '';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Event Catalog
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Browse versioned webhook event contracts, JSON schemas, and active subscriber counts.
        </p>
      </div>

      {/* Search + Category Pills */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search event types or descriptions..."
            aria-label="Search event catalog"
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Master-detail layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Event list */}
        <div className="space-y-2.5 lg:col-span-5">
          {filteredEvents.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-400">
              No event schemas match your search.
            </div>
          ) : (
            filteredEvents.map((ev) => {
              const isSelected = activeEvent?.id === ev.id;
              const liveSubs = subscriberCounts[ev.name] ?? ev.subscriberCount;

              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setSelectedEventId(ev.id)}
                  className={`w-full rounded-xl border p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    isSelected
                      ? 'border-indigo-500 bg-indigo-50/60 shadow-2xs dark:border-indigo-500/70 dark:bg-indigo-500/10'
                      : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/80 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {ev.name}
                    </span>
                    <Badge variant="info">{ev.category}</Badge>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {ev.description}
                  </p>
                  <div className="mt-3 flex items-center gap-4 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-indigo-500" />
                      {liveSubs} {liveSubs === 1 ? 'subscriber' : 'subscribers'}
                    </span>
                    <span className="font-mono">v{ev.version}</span>
                    <span>~{ev.avgPayloadBytes} B</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right: JSON Schema Preview */}
        <div className="lg:col-span-7">
          {activeEvent ? (
            <div className="sticky top-6 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900/80">
              <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Braces className="h-4 w-4 text-indigo-500" />
                    <h2 className="font-mono text-base font-semibold text-slate-900 dark:text-slate-100">
                      {activeEvent.name}
                    </h2>
                  </div>
                  <Badge variant="neutral">API {activeEvent.version}</Badge>
                </div>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  {activeEvent.description}
                </p>

                <div className="mt-4 flex items-center justify-between">
                  <div className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setPreviewTab('schema')}
                      className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                        previewTab === 'schema'
                          ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-950 dark:text-slate-100'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      JSON Schema
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTab('sample')}
                      className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                        previewTab === 'sample'
                          ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-950 dark:text-slate-100'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      Sample Payload
                    </button>
                  </div>

                  <CopyButton value={previewJson} label="Copy JSON" />
                </div>
              </div>

              <div className="p-5">
                <pre className="max-h-[32rem] overflow-auto rounded-xl bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
                  {previewJson}
                </pre>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-400">
              Select an event from the catalog to inspect its schema.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
