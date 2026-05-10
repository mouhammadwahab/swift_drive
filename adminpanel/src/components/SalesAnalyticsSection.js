'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { io } from 'socket.io-client';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

const PIE_COLORS = ['#0ea5e9', '#10b981', '#a855f7', '#f59e0b', '#ef4444', '#64748b', '#ec4899'];

function apiHeaders() {
  const token =
    typeof window !== 'undefined' ? sessionStorage.getItem('token') || sessionStorage.getItem('authToken') : null;
  return token ? { Authorization: `Bearer ${token}` } : null;
}

function toInputDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseInputStart(str) {
  return new Date(`${str}T00:00:00`);
}

function parseInputEnd(str) {
  return new Date(`${str}T23:59:59.999`);
}

function effectiveGroupBy(start, end, mode) {
  if (mode !== 'auto') return mode;
  const ms = Math.max(0, end.getTime() - start.getTime());
  const days = Math.max(1, ms / (24 * 60 * 60 * 1000));
  if (days <= 31) return 'day';
  if (days <= 120) return 'week';
  return 'month';
}

const formatCompactNumber = (value) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value || 0);

const formatCurrency = (value) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'PKR',
    maximumFractionDigits: 0,
  }).format(value || 0);

function formatPeriodLabel(raw) {
  if (raw == null) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function abbrevCurrency(n) {
  const v = Number(n) || 0;
  if (Math.abs(v) >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (Math.abs(v) >= 1e3) return `${(v / 1e3).toFixed(1)}k`;
  return String(Math.round(v));
}

function getSocketOrigin() {
  if (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_SOCKET_URL) {
    return process.env.NEXT_PUBLIC_SOCKET_URL.trim().replace(/\/+$/, '');
  }
  if (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_BACKEND_URL) {
    return process.env.NEXT_PUBLIC_BACKEND_URL.trim().replace(/\/+$/, '').replace(/\/api$/, '');
  }
  if (typeof window !== 'undefined') {
    return `${window.location.protocol}//${window.location.hostname}:6000`;
  }
  return '';
}

function buildPieFromSummary(summary) {
  if (!summary) return [];
  const items = [
    { name: 'Rental revenue', value: Number(summary.rentalRevenue) || 0 },
    { name: 'Taxes', value: Number(summary.taxes) || 0 },
    { name: 'Service fees', value: Number(summary.serviceFees) || 0 },
    { name: 'Security deposits', value: Number(summary.securityDeposits) || 0 },
    { name: 'Damage charges', value: Number(summary.damageCharges) || 0 },
    { name: 'Late fees', value: Number(summary.lateFees) || 0 },
    { name: 'Discounts', value: Math.abs(Number(summary.discounts) || 0) },
  ];
  return items.filter((x) => x.value > 0);
}

export function SalesAnalyticsSection() {
  const router = useRouter();
  const pollRef = useRef(null);
  const debounceSocketRef = useRef(null);
  const socketRef = useRef(null);

  const now = new Date();
  const defaultEnd = toInputDate(now);
  const defaultStart = toInputDate(new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000));

  const [startStr, setStartStr] = useState(defaultStart);
  const [endStr, setEndStr] = useState(defaultEnd);
  const [groupMode, setGroupMode] = useState('auto');
  const [summary, setSummary] = useState(null);
  const [series, setSeries] = useState([]);
  const [providerRows, setProviderRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);
  const [sortKey, setSortKey] = useState('rentalRevenue');
  const [sortDir, setSortDir] = useState('desc');
  const [liveHint, setLiveHint] = useState('');

  const rangeStart = useMemo(() => parseInputStart(startStr), [startStr]);
  const rangeEnd = useMemo(() => parseInputEnd(endStr), [endStr]);
  const groupBy = useMemo(() => effectiveGroupBy(rangeStart, rangeEnd, groupMode), [rangeStart, rangeEnd, groupMode]);

  const loadSales = useCallback(
    async (opts = {}) => {
      const { silent } = opts;
      const headers = apiHeaders();
      if (!headers) {
        router.replace('/auth/login');
        return;
      }
      if (!silent) setLoading(true);
      else setRefreshing(true);
      setError('');
      try {
        const qp = new URLSearchParams({
          groupBy,
          startDate: rangeStart.toISOString(),
          endDate: rangeEnd.toISOString(),
        });
        const providersQp = new URLSearchParams({
          startDate: rangeStart.toISOString(),
          endDate: rangeEnd.toISOString(),
        });
        const [overviewRes, providersRes] = await Promise.all([
          fetch(`/api/admin/analytics/sales/overview?${qp}`, { headers, cache: 'no-store' }),
          fetch(`/api/admin/analytics/service-providers/sales?${providersQp}`, { headers, cache: 'no-store' }),
        ]);
        const overviewJson = await overviewRes.json().catch(() => ({}));
        const providersJson = await providersRes.json().catch(() => ({}));

        if (!overviewRes.ok) {
          const msg = overviewJson.message || overviewJson.error || `Sales overview failed (${overviewRes.status})`;
          setError(typeof msg === 'string' ? msg : 'Failed to load sales');
          setSummary(null);
          setSeries([]);
        } else if (overviewJson.success && overviewJson.data) {
          setSummary(overviewJson.data.summary || null);
          setSeries(Array.isArray(overviewJson.data.series) ? overviewJson.data.series : []);
        } else {
          setSummary(null);
          setSeries([]);
        }

        if (providersRes.ok && providersJson.success && providersJson.data?.rows) {
          setProviderRows(providersJson.data.rows);
        } else {
          setProviderRows([]);
        }

        setLastUpdated(new Date());
      } catch (e) {
        setError(e.message || 'Failed to load sales analytics');
      } finally {
        if (!silent) setLoading(false);
        setRefreshing(false);
      }
    },
    [router, groupBy, rangeStart, rangeEnd]
  );

  useEffect(() => {
    loadSales({ silent: false });
  }, [loadSales]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        loadSales({ silent: true });
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [loadSales]);

  useEffect(() => {
    pollRef.current = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      loadSales({ silent: true });
    }, 50_000);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [loadSales]);

  useEffect(() => {
    const headers = apiHeaders();
    const token = headers?.Authorization?.replace(/^Bearer\s+/i, '');
    const url = getSocketOrigin();
    if (!token || !url) {
      setLiveHint('');
      return undefined;
    }

    const socket = io(url, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 8,
      reconnectionDelay: 2000,
    });

    socketRef.current = socket;

    const scheduleRefetch = () => {
      if (debounceSocketRef.current) clearTimeout(debounceSocketRef.current);
      debounceSocketRef.current = setTimeout(() => {
        if (document.visibilityState === 'visible') loadSales({ silent: true });
      }, 500);
    };

    socket.on('connect', () => {
      setLiveHint('Live updates on');
    });
    socket.on('disconnect', () => {
      setLiveHint('Reconnecting…');
    });
    socket.on('connect_error', () => {
      setLiveHint('Live push unavailable (polling still runs)');
    });
    socket.on('sales_changed', scheduleRefetch);

    return () => {
      socket.off('sales_changed', scheduleRefetch);
      socket.disconnect();
      socketRef.current = null;
      if (debounceSocketRef.current) clearTimeout(debounceSocketRef.current);
    };
  }, [loadSales]);

  const applyPreset = (key) => {
    const end = new Date();
    let start;
    if (key === '7d') start = new Date(end.getTime() - 7 * 86400000);
    else if (key === '30d') start = new Date(end.getTime() - 30 * 86400000);
    else if (key === '90d') start = new Date(end.getTime() - 90 * 86400000);
    else if (key === 'ytd') start = new Date(end.getFullYear(), 0, 1);
    else return;
    setStartStr(toInputDate(start));
    setEndStr(toInputDate(end));
  };

  const chartData = useMemo(() => {
    return series.map((s) => ({
      label: formatPeriodLabel(s.date),
      rentalRevenue: Number(s.rentalRevenue) || 0,
      grossCollected: Number(s.grossCollected) || 0,
      paymentsCount: Number(s.paymentsCount) || 0,
    }));
  }, [series]);

  const pieData = useMemo(() => buildPieFromSummary(summary), [summary]);

  const sortedProviders = useMemo(() => {
    const rows = [...providerRows];
    const dir = sortDir === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      if (sortKey === 'companyName') {
        const an = (a.companyName || a.email || '').toLowerCase();
        const bn = (b.companyName || b.email || '').toLowerCase();
        return an.localeCompare(bn) * dir;
      }
      const av = Number(a[sortKey]) || 0;
      const bv = Number(b[sortKey]) || 0;
      return av > bv ? dir : av < bv ? -dir : 0;
    });
    return rows;
  }, [providerRows, sortKey, sortDir]);

  const toggleSort = (key) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'companyName' ? 'asc' : 'desc');
    }
  };

  const hasSummary = summary && typeof summary === 'object';

  return (
    <section className="sales-analytics-root" style={{ marginBottom: '1.5rem' }}>
      <div className="panel-heading sales-analytics-heading-row">
        <div>
          <h2>Platform sales (Stripe-settled)</h2>
          <p className="sales-analytics-sub">
            Completed payments in the selected range. Charts use granularity{' '}
            <strong>{groupBy}</strong>
            {groupMode === 'auto' ? ' (auto)' : ''}.
          </p>
        </div>
        <div className="sales-analytics-meta">
          {refreshing ? <span className="sales-analytics-refreshing">Updating…</span> : null}
          {lastUpdated ? (
            <span className="sales-analytics-updated">
              Last updated {lastUpdated.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
          ) : null}
          {liveHint ? <span className="sales-analytics-live">{liveHint}</span> : null}
        </div>
      </div>

      <div className="sales-analytics-controls">
        <div className="sales-presets">
          <span className="sales-label">Presets</span>
          <button type="button" className="sales-preset-btn" onClick={() => applyPreset('7d')}>
            7d
          </button>
          <button type="button" className="sales-preset-btn" onClick={() => applyPreset('30d')}>
            30d
          </button>
          <button type="button" className="sales-preset-btn" onClick={() => applyPreset('90d')}>
            90d
          </button>
          <button type="button" className="sales-preset-btn" onClick={() => applyPreset('ytd')}>
            YTD
          </button>
        </div>
        <div className="sales-dates">
          <label>
            <span className="sales-label">From</span>
            <input type="date" value={startStr} onChange={(e) => setStartStr(e.target.value)} className="sales-date-input" />
          </label>
          <label>
            <span className="sales-label">To</span>
            <input type="date" value={endStr} onChange={(e) => setEndStr(e.target.value)} className="sales-date-input" />
          </label>
        </div>
        <div className="sales-group">
          <label>
            <span className="sales-label">Group by</span>
            <select value={groupMode} onChange={(e) => setGroupMode(e.target.value)} className="sales-select">
              <option value="auto">Auto</option>
              <option value="day">Day</option>
              <option value="week">Week</option>
              <option value="month">Month</option>
            </select>
          </label>
          <button type="button" className="sales-refresh-btn" onClick={() => loadSales({ silent: false })} disabled={loading}>
            Refresh
          </button>
        </div>
      </div>

      {error ? <div className="sales-error">{error}</div> : null}

      {loading && !hasSummary ? (
        <div className="empty-state" style={{ marginTop: '1rem' }}>
          Loading sales…
        </div>
      ) : null}

      {hasSummary ? (
        <>
          <div className="sales-kpis" style={{ marginTop: '0.75rem' }}>
            <div>
              <span>Payments</span>
              <strong>{formatCompactNumber(summary.paymentsCount)}</strong>
            </div>
            <div>
              <span>Rental revenue</span>
              <strong>{formatCurrency(summary.rentalRevenue)}</strong>
            </div>
            <div>
              <span>Gross collected</span>
              <strong>{formatCurrency(summary.grossCollected)}</strong>
            </div>
            <div>
              <span>Taxes</span>
              <strong>{formatCurrency(summary.taxes)}</strong>
            </div>
            <div>
              <span>Service fees</span>
              <strong>{formatCurrency(summary.serviceFees)}</strong>
            </div>
            <div>
              <span>Security deposits</span>
              <strong>{formatCurrency(summary.securityDeposits)}</strong>
            </div>
          </div>

          <div className="sales-charts-grid">
            <div className="chart-wrap sales-chart-main">
              {chartData.length ? (
                <ResponsiveContainer width="100%" height={320}>
                  <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.25)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} interval="preserveStartEnd" />
                    <YAxis
                      yAxisId="left"
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      tickFormatter={(v) => abbrevCurrency(v)}
                      width={44}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      tickFormatter={(v) => formatCompactNumber(v)}
                      width={36}
                    />
                    <Tooltip
                      formatter={(value, name) =>
                        name === 'Payments' ? [formatCompactNumber(value), name] : [formatCurrency(value), name]
                      }
                      contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0' }}
                    />
                    <Legend />
                    <Bar yAxisId="right" dataKey="paymentsCount" name="Payments" fill="#c4b5fd" barSize={14} radius={[4, 4, 0, 0]} opacity={0.9} />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="rentalRevenue"
                      name="Rental revenue"
                      stroke="#0ea5e9"
                      strokeWidth={2.5}
                      dot={false}
                      activeDot={{ r: 5 }}
                    />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="grossCollected"
                      name="Gross collected"
                      stroke="#10b981"
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 4 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              ) : (
                <div className="empty-state">No completed payments in this range yet.</div>
              )}
            </div>

            <div className="chart-wrap sales-chart-pie">
              {pieData.length ? (
                <ResponsiveContainer width="100%" height={320}>
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={100}
                      paddingAngle={2}
                      label={false}
                    >
                      {pieData.map((_, i) => (
                        <Cell key={pieData[i].name} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => formatCurrency(v)} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="empty-state">No fee breakdown in this range.</div>
              )}
            </div>
          </div>

          <div className="sales-providers-section">
            <h3 className="sales-providers-title">Top showrooms by rental revenue</h3>
            {sortedProviders.length ? (
              <div className="sales-table-wrap">
                <table className="sales-table">
                  <thead>
                    <tr>
                      <th>
                        <button type="button" className="sales-th-btn" onClick={() => toggleSort('companyName')}>
                          Showroom {sortKey === 'companyName' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                        </button>
                      </th>
                      <th>
                        <button type="button" className="sales-th-btn" onClick={() => toggleSort('rentalRevenue')}>
                          Rental revenue {sortKey === 'rentalRevenue' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
                        </button>
                      </th>
                      <th>Gross collected</th>
                      <th>Payments</th>
                      <th>Verification</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedProviders.map((row) => (
                      <tr key={String(row.serviceProviderId)}>
                        <td>
                          <a
                            className="sales-table-link"
                            href={`/showrooms?search=${encodeURIComponent(row.companyName || row.email || '')}`}
                          >
                            {row.companyName || row.email || '—'}
                          </a>
                        </td>
                        <td>{formatCurrency(row.rentalRevenue)}</td>
                        <td>{formatCurrency(row.grossCollected)}</td>
                        <td>{formatCompactNumber(row.paymentsCount)}</td>
                        <td>
                          <span className="sales-muted">{row.verificationStatus || '—'}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty-state">No per-showroom sales in this range.</div>
            )}
          </div>
        </>
      ) : null}

      <style jsx>{`
        .sales-analytics-root {
          background: white;
          border-radius: 24px;
          padding: 24px;
          box-shadow: 0 12px 30px rgba(15, 23, 42, 0.06);
          border: 1px solid rgba(226, 232, 240, 0.9);
        }
        .sales-analytics-heading-row {
          flex-wrap: wrap;
        }
        .sales-analytics-sub {
          margin: 0.25rem 0 0;
          font-size: 0.875rem;
          color: #64748b;
          line-height: 1.5;
        }
        .sales-analytics-meta {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 4px;
          font-size: 12px;
          color: #64748b;
        }
        .sales-analytics-refreshing {
          color: #2563eb;
          font-weight: 600;
        }
        .sales-analytics-live {
          color: #059669;
          font-weight: 600;
        }
        .sales-analytics-controls {
          display: flex;
          flex-wrap: wrap;
          align-items: flex-end;
          gap: 16px 24px;
          margin-top: 1rem;
          padding: 14px 16px;
          background: #f8fafc;
          border-radius: 16px;
          border: 1px solid #e2e8f0;
        }
        .sales-label {
          display: block;
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          color: #64748b;
          margin-bottom: 6px;
        }
        .sales-presets {
          display: flex;
          flex-wrap: wrap;
          align-items: flex-end;
          gap: 8px;
        }
        .sales-presets .sales-label {
          width: 100%;
          margin-bottom: 0;
        }
        .sales-preset-btn {
          border: 1px solid #cbd5e1;
          background: white;
          border-radius: 999px;
          padding: 8px 14px;
          font-weight: 700;
          font-size: 13px;
          cursor: pointer;
          color: #0f172a;
        }
        .sales-preset-btn:hover {
          background: #e2e8f0;
        }
        .sales-dates {
          display: flex;
          gap: 12px;
        }
        .sales-dates label {
          display: flex;
          flex-direction: column;
        }
        .sales-date-input {
          border: 1px solid #cbd5e1;
          border-radius: 10px;
          padding: 8px 10px;
          font-size: 14px;
          color: #0f172a;
        }
        .sales-group {
          display: flex;
          align-items: flex-end;
          gap: 10px;
          margin-left: auto;
        }
        .sales-select {
          border: 1px solid #cbd5e1;
          border-radius: 10px;
          padding: 8px 12px;
          font-size: 14px;
          background: white;
          min-width: 110px;
        }
        .sales-refresh-btn {
          border: 0;
          border-radius: 10px;
          padding: 9px 16px;
          font-weight: 700;
          background: #0f172a;
          color: white;
          cursor: pointer;
        }
        .sales-refresh-btn:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }
        .sales-error {
          margin-top: 12px;
          padding: 16px 18px;
          border-radius: 16px;
          background: #fef2f2;
          color: #991b1b;
          border: 1px solid #fecaca;
        }
        .sales-kpis {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
          gap: 10px;
        }
        .sales-kpis div {
          padding: 14px 16px;
          border-radius: 16px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
        }
        .sales-kpis span {
          display: block;
          color: #64748b;
          font-size: 12px;
          margin-bottom: 4px;
          font-weight: 600;
        }
        .sales-kpis strong {
          font-size: 20px;
          font-weight: 800;
          letter-spacing: -0.03em;
        }
        .sales-charts-grid {
          display: grid;
          grid-template-columns: 1.4fr 1fr;
          gap: 16px;
          margin-top: 16px;
        }
        @media (max-width: 1024px) {
          .sales-charts-grid {
            grid-template-columns: 1fr;
          }
        }
        .chart-wrap {
          background: linear-gradient(180deg, rgba(248, 250, 252, 0.96), rgba(241, 245, 249, 0.92));
          border-radius: 20px;
          padding: 18px;
          border: 1px solid rgba(226, 232, 240, 0.9);
        }
        .sales-providers-section {
          margin-top: 20px;
        }
        .sales-providers-title {
          margin: 0 0 10px;
          font-size: 1.05rem;
          font-weight: 800;
          color: #0f172a;
        }
        .sales-table-wrap {
          overflow-x: auto;
          border-radius: 16px;
          border: 1px solid #e2e8f0;
        }
        .sales-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 14px;
        }
        .sales-table th,
        .sales-table td {
          text-align: left;
          padding: 12px 14px;
          border-bottom: 1px solid #f1f5f9;
        }
        .sales-table th {
          background: #f8fafc;
          font-weight: 700;
          color: #475569;
        }
        .sales-th-btn {
          border: 0;
          background: none;
          font: inherit;
          font-weight: 700;
          color: #1d4ed8;
          cursor: pointer;
          padding: 0;
        }
        .sales-table-link {
          color: #1d4ed8;
          font-weight: 700;
          text-decoration: none;
        }
        .sales-table-link:hover {
          text-decoration: underline;
        }
        .empty-state {
          padding: 18px;
          border-radius: 16px;
          background: #f8fafc;
          border: 1px dashed #cbd5e1;
          color: #64748b;
        }
      `}</style>
    </section>
  );
}
