'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  IoEllipse,
  IoStatsChartOutline,
  IoTrendingUpOutline,
} from 'react-icons/io5';

import { formatMoney } from '@/lib/formatCurrency';

const GROUP_OPTIONS = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
];

function formatBucketLabel(date, groupBy) {
  if (!date) return '';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  if (groupBy === 'month') {
    return d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
  }
  if (groupBy === 'week') {
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatRange(range) {
  if (!range?.startDate || !range?.endDate) return '';
  const opts = { month: 'short', day: 'numeric', year: 'numeric' };
  const s = new Date(range.startDate).toLocaleDateString(undefined, opts);
  const e = new Date(range.endDate).toLocaleDateString(undefined, opts);
  return `${s} – ${e}`;
}

function shortMoney(v) {
  const n = Number(v) || 0;
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return `${Math.round(n)}`;
}

function LiveBadge({ lastUpdatedAt }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (!lastUpdatedAt) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 text-slate-600 px-2.5 py-1 text-xs font-medium">
        <IoEllipse size={8} className="opacity-60" />
        Connecting…
      </span>
    );
  }

  const ageSec = Math.max(0, Math.round((now - lastUpdatedAt) / 1000));
  const ageLabel = ageSec < 5 ? 'just now' : ageSec < 60 ? `${ageSec}s ago` : `${Math.round(ageSec / 60)}m ago`;

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 text-emerald-700 px-2.5 py-1 text-xs font-semibold ring-1 ring-emerald-200/70">
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-70 animate-ping" />
        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
      </span>
      Live · updated {ageLabel}
    </span>
  );
}

function ChartTooltip({ active, payload, label, currency }) {
  if (!active || !payload?.length) return null;
  const revenue = payload.find((p) => p.dataKey === 'rentalRevenue')?.value;
  const gross = payload.find((p) => p.dataKey === 'grossCollected')?.value;
  const count = payload.find((p) => p.dataKey === 'paymentsCount')?.value;
  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-lg px-3 py-2 text-xs">
      <p className="font-semibold text-slate-900 mb-1.5">{label}</p>
      <div className="space-y-0.5 text-slate-700">
        <p>
          <span className="inline-block w-2.5 h-2.5 rounded-sm bg-sky-500 mr-1.5 align-middle" />
          Rental revenue: <span className="font-semibold text-slate-900">{formatMoney(revenue || 0, currency)}</span>
        </p>
        <p>
          <span className="inline-block w-2.5 h-2.5 rounded-sm bg-violet-500 mr-1.5 align-middle" />
          Gross collected: <span className="font-semibold text-slate-900">{formatMoney(gross || 0, currency)}</span>
        </p>
        <p>
          <span className="inline-block w-2.5 h-2.5 rounded-sm bg-amber-500 mr-1.5 align-middle" />
          Payments: <span className="font-semibold text-slate-900">{count || 0}</span>
        </p>
      </div>
    </div>
  );
}

/**
 * Realtime sales analytics card for the showroom dashboard.
 *
 * @param {object} props
 * @param {Array<{date: string, rentalRevenue: number, grossCollected: number, paymentsCount: number}>} [props.series]
 * @param {{paymentsCount?: number, grossCollected?: number, rentalRevenue?: number}} [props.summary]
 * @param {{startDate?: string, endDate?: string}} [props.range]
 * @param {'day'|'week'|'month'} props.groupBy
 * @param {(g: 'day'|'week'|'month') => void} props.onGroupByChange
 * @param {boolean} [props.loading]
 * @param {number|null} [props.lastUpdatedAt]
 * @param {string} [props.currency]
 */
export function SalesAnalyticsChart({
  series,
  summary,
  range,
  groupBy,
  onGroupByChange,
  loading,
  lastUpdatedAt,
  currency = 'PKR',
}) {
  const data = useMemo(() => {
    const list = Array.isArray(series) ? series : [];
    return list.map((row) => ({
      ...row,
      label: formatBucketLabel(row.date, groupBy),
      rentalRevenue: Number(row.rentalRevenue) || 0,
      grossCollected: Number(row.grossCollected) || 0,
      paymentsCount: Number(row.paymentsCount) || 0,
    }));
  }, [series, groupBy]);

  const isEmpty = data.length === 0;
  const rangeLabel = formatRange(range);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="px-5 sm:px-6 py-5 border-b border-slate-100 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
              <IoStatsChartOutline size={20} />
            </span>
            <h2 className="text-lg font-bold text-slate-900">Sales analytics</h2>
            <LiveBadge lastUpdatedAt={lastUpdatedAt} />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Completed payments {rangeLabel ? `· ${rangeLabel}` : '· last 30 days'}
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
          {GROUP_OPTIONS.map((opt) => {
            const selected = groupBy === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onGroupByChange?.(opt.id)}
                className={`px-3 py-1.5 rounded-lg transition ${
                  selected
                    ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 px-5 sm:px-6 pt-5">
        <KpiTile
          label="Rental revenue"
          value={formatMoney(summary?.rentalRevenue || 0, currency)}
          accent="from-sky-500 to-blue-600"
        />
        <KpiTile
          label="Gross collected"
          value={formatMoney(summary?.grossCollected || 0, currency)}
          accent="from-violet-500 to-indigo-600"
        />
        <KpiTile
          label="Completed payments"
          value={summary?.paymentsCount ?? 0}
          accent="from-amber-500 to-orange-600"
        />
      </div>

      <div className="px-2 sm:px-4 py-5">
        {loading && isEmpty ? (
          <ChartSkeleton />
        ) : isEmpty ? (
          <EmptyChart />
        ) : (
          <div className="h-[320px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data} margin={{ top: 16, right: 16, left: 8, bottom: 8 }}>
                <defs>
                  <linearGradient id="revenueLineGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0ea5e9" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="#0ea5e9" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  tickLine={false}
                  axisLine={{ stroke: '#e2e8f0' }}
                />
                <YAxis
                  yAxisId="left"
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  tickFormatter={shortMoney}
                  tickLine={false}
                  axisLine={false}
                  width={56}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                  width={36}
                />
                <Tooltip content={<ChartTooltip currency={currency} />} cursor={{ fill: 'rgba(148,163,184,0.08)' }} />
                <Legend
                  verticalAlign="top"
                  align="right"
                  height={28}
                  iconType="circle"
                  wrapperStyle={{ fontSize: 12, color: '#475569' }}
                />
                <Bar
                  yAxisId="right"
                  dataKey="paymentsCount"
                  name="Payments"
                  fill="#f59e0b"
                  radius={[6, 6, 0, 0]}
                  barSize={18}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="rentalRevenue"
                  name="Rental revenue"
                  stroke="#0ea5e9"
                  strokeWidth={2.5}
                  dot={{ r: 3, strokeWidth: 2, fill: '#fff' }}
                  activeDot={{ r: 5 }}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="grossCollected"
                  name="Gross collected"
                  stroke="#8b5cf6"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </section>
  );
}

function KpiTile({ label, value, accent }) {
  return (
    <div className="relative overflow-hidden rounded-xl bg-slate-50 border border-slate-100 p-4">
      <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${accent} opacity-90`} aria-hidden />
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">{value}</p>
    </div>
  );
}

function ChartSkeleton() {
  return (
    <div className="h-[320px] w-full px-2">
      <div className="h-full w-full rounded-xl bg-slate-100 animate-pulse" />
    </div>
  );
}

function EmptyChart() {
  return (
    <div className="h-[320px] w-full flex flex-col items-center justify-center text-center px-6">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 mb-3">
        <IoTrendingUpOutline size={24} />
      </span>
      <p className="text-sm font-semibold text-slate-700">No sales in this range yet</p>
      <p className="mt-1 text-xs text-slate-500 max-w-sm">
        Once customers complete payments, your revenue and payment volume will appear here in real time.
      </p>
    </div>
  );
}

export default SalesAnalyticsChart;
