import React, { useId, useMemo, useState } from 'react';
import type { TelemetryPoint } from '../../types';
import { formatNumber } from '../../utils/format';

type LatencyPercentile = 'p50Ms' | 'p95Ms' | 'p99Ms';

interface QueryTelemetryChartProps {
  data: TelemetryPoint[];
}

const PERCENTILE_META: Record<
  LatencyPercentile,
  { label: string; color: string; pillClass: string }
> = {
  p50Ms: {
    label: 'p50',
    color: '#10b981',
    pillClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  p95Ms: {
    label: 'p95',
    color: '#38bdf8',
    pillClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  },
  p99Ms: {
    label: 'p99',
    color: '#f59e0b',
    pillClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
};

export const QueryTelemetryChart: React.FC<QueryTelemetryChartProps> = ({ data }) => {
  const [percentile, setPercentile] = useState<LatencyPercentile>('p95Ms');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const gradId = useId();

  const viewW = 760;
  const viewH = 260;
  const pad = { top: 20, right: 54, bottom: 32, left: 52 };
  const plotW = viewW - pad.left - pad.right;
  const plotH = viewH - pad.top - pad.bottom;

  const { maxQueries, maxLatency, barW, coords } = useMemo(() => {
    const mq = Math.max(...data.map((d) => d.queries), 10) * 1.18;
    const ml = Math.max(...data.map((d) => d[percentile]), 100) * 1.2;
    const step = plotW / Math.max(data.length, 1);
    const bw = Math.min(34, Math.max(12, step * 0.48));

    const pts = data.map((d, i) => {
      const cx = pad.left + step * i + step / 2;
      const barH = (d.queries / mq) * plotH;
      const barY = pad.top + plotH - barH;
      const lineY = pad.top + plotH - (d[percentile] / ml) * plotH;
      return { cx, barH, barY, lineY, point: d };
    });

    return { maxQueries: mq, maxLatency: ml, barW: bw, coords: pts };
  }, [data, percentile, plotH, plotW, pad.left, pad.top]);

  const smoothLinePath = useMemo(() => {
    if (coords.length === 0) return '';
    if (coords.length === 1) return `M ${coords[0].cx} ${coords[0].lineY}`;
    let d = `M ${coords[0].cx.toFixed(1)} ${coords[0].lineY.toFixed(1)}`;
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1];
      const curr = coords[i];
      const midX = (prev.cx + curr.cx) / 2;
      d += ` C ${midX.toFixed(1)} ${prev.lineY.toFixed(1)}, ${midX.toFixed(1)} ${curr.lineY.toFixed(1)}, ${curr.cx.toFixed(1)} ${curr.lineY.toFixed(1)}`;
    }
    return d;
  }, [coords]);

  const areaPath = useMemo(() => {
    if (coords.length === 0) return '';
    const baseY = pad.top + plotH;
    return `${smoothLinePath} L ${coords[coords.length - 1].cx.toFixed(1)} ${baseY} L ${coords[0].cx.toFixed(1)} ${baseY} Z`;
  }, [coords, pad.top, plotH, smoothLinePath]);

  const meta = PERCENTILE_META[percentile];
  const hovered = hoveredIdx !== null ? coords[hoveredIdx] : null;
  const gridLevels = [0, 0.25, 0.5, 0.75, 1];

  const avgLatency = Math.round(
    data.reduce((sum, item) => sum + item[percentile], 0) / Math.max(data.length, 1)
  );
  const totalQueries = data.reduce((sum, item) => sum + item.queries, 0);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] p-4 sm:p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Query Latency & Volume Telemetry
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            Total volume <span className="font-medium text-slate-700 dark:text-slate-200">{formatNumber(totalQueries)}</span> · Avg {meta.label}{' '}
            <span className="font-medium text-slate-700 dark:text-slate-200">{avgLatency} ms</span>
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-sky-500/35 border border-sky-500/50" />
              Volume
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-0.5 rounded-full"
                style={{ backgroundColor: meta.color }}
              />
              Latency ({meta.label})
            </span>
          </div>

          <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-0.5">
            {(['p50Ms', 'p95Ms', 'p99Ms'] as LatencyPercentile[]).map((key) => {
              const active = percentile === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPercentile(key)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? PERCENTILE_META[key].pillClass + ' border'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 border border-transparent'
                  }`}
                >
                  {PERCENTILE_META[key].label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${viewW} ${viewH}`}
          className="w-full h-[220px] sm:h-[260px] select-none overflow-visible"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={meta.color} stopOpacity="0.22" />
              <stop offset="100%" stopColor={meta.color} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Horizontal Gridlines + Y-axis labels */}
          {gridLevels.map((lvl) => {
            const y = pad.top + plotH * (1 - lvl);
            const qVal = Math.round(maxQueries * lvl);
            const lVal = Math.round(maxLatency * lvl);
            return (
              <g key={lvl}>
                <line
                  x1={pad.left}
                  x2={viewW - pad.right}
                  y1={y}
                  y2={y}
                  stroke="var(--chart-grid)"
                  strokeDasharray={lvl === 0 ? undefined : '3 4'}
                  strokeWidth="1"
                />
                <text
                  x={pad.left - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-600 dark:fill-slate-400 text-[10px] font-mono tabular-nums"
                >
                  {formatNumber(qVal)}
                </text>
                <text
                  x={viewW - pad.right + 8}
                  y={y + 3.5}
                  textAnchor="start"
                  className="fill-slate-600 dark:fill-slate-400 text-[10px] font-mono tabular-nums"
                >
                  {lVal}ms
                </text>
              </g>
            );
          })}

          {/* Query Volume Bars */}
          {coords.map((c, idx) => {
            const isHovered = hoveredIdx === idx;
            return (
              <rect
                key={`bar-${idx}`}
                x={c.cx - barW / 2}
                y={c.barY}
                width={barW}
                height={Math.max(c.barH, 1)}
                rx="3"
                fill={isHovered ? 'var(--chart-bar-hover)' : 'var(--chart-bar)'}
                className="transition-colors duration-150"
              />
            );
          })}

          {/* Area & Latency Curve */}
          <path d={areaPath} fill={`url(#${gradId})`} />
          <path
            d={smoothLinePath}
            fill="none"
            stroke={meta.color}
            strokeWidth="2.2"
            strokeLinecap="round"
          />

          {/* Hover Vertical Guide */}
          {hovered && (
            <line
              x1={hovered.cx}
              x2={hovered.cx}
              y1={pad.top}
              y2={pad.top + plotH}
              stroke={meta.color}
              strokeOpacity="0.45"
              strokeDasharray="3 3"
              strokeWidth="1.2"
            />
          )}

          {/* Data Points & Hit Zones */}
          {coords.map((c, idx) => {
            const isHovered = hoveredIdx === idx;
            const step = plotW / Math.max(coords.length, 1);
            return (
              <g key={`pt-${idx}`}>
                <circle
                  cx={c.cx}
                  cy={c.lineY}
                  r={isHovered ? 4.8 : 2.6}
                  fill={meta.color}
                  stroke="var(--bg-surface)"
                  strokeWidth={isHovered ? 2.2 : 1.4}
                  className="transition-opacity duration-100"
                />
                <text
                  x={c.cx}
                  y={viewH - 10}
                  textAnchor="middle"
                  className={`text-[10px] font-mono ${
                    isHovered
                      ? 'fill-slate-900 dark:fill-slate-100 font-semibold'
                      : 'fill-slate-600 dark:fill-slate-400'
                  }`}
                >
                  {c.point.label}
                </text>
                <rect
                  x={c.cx - step / 2}
                  y={pad.top}
                  width={step}
                  height={plotH + 20}
                  fill="transparent"
                  className="cursor-crosshair"
                  onMouseEnter={() => setHoveredIdx(idx)}
                />
              </g>
            );
          })}
        </svg>

        {/* Floating Interactive Tooltip */}
        {hovered && (
          <div
            className="pointer-events-none absolute top-2 z-20 w-52 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-[#131c2e]/95 backdrop-blur-sm p-2.5 shadow-lg text-xs"
            style={{
              left:
                hoveredIdx !== null && hoveredIdx > coords.length / 2
                  ? '12px'
                  : undefined,
              right:
                hoveredIdx !== null && hoveredIdx <= coords.length / 2
                  ? '12px'
                  : undefined,
            }}
          >
            <div className="font-medium text-slate-900 dark:text-slate-100 mb-1.5 pb-1 border-b border-slate-100 dark:border-slate-800">
              {hovered.point.timestamp}
            </div>
            <div className="space-y-1 tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Queries</span>
                <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                  {hovered.point.queries.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">p50 / p95 / p99</span>
                <span className="font-mono font-medium text-sky-600 dark:text-sky-400">
                  {hovered.point.p50Ms} / {hovered.point.p95Ms} / {hovered.point.p99Ms}ms
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Errors</span>
                <span
                  className={`font-mono font-medium ${
                    hovered.point.errors > 5
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {hovered.point.errors}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
