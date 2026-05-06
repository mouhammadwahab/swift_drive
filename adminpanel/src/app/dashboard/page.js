'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AdminShell } from '@/components/AdminShell';

const apiHeaders = () => {
  const token = typeof window !== 'undefined' ? (sessionStorage.getItem('token') || sessionStorage.getItem('authToken')) : null;
  return token ? { Authorization: `Bearer ${token}` } : null;
};

const formatCompactNumber = (value) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value || 0);

const formatCurrency = (value) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'PKR',
    maximumFractionDigits: 0,
  }).format(value || 0);

const getChartMax = (series, key) => {
  const values = series.map((item) => Number(item[key] || 0));
  return Math.max(1, ...values);
};

const createLinePath = (series, key, width, height, padding = 16) => {
  if (!series.length) return '';

  const maxValue = getChartMax(series, key);
  const stepX = series.length === 1 ? 0 : (width - padding * 2) / (series.length - 1);

  return series
    .map((item, index) => {
      const x = padding + stepX * index;
      const value = Number(item[key] || 0);
      const y = height - padding - (value / maxValue) * (height - padding * 2);
      return `${index === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`;
    })
    .join(' ');
};

export default function DashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stats, setStats] = useState({
    pendingRequests: 0,
    pendingVehicleRequests: 0,
    pendingShowroomVerifications: 0,
    pendingVehicles: 0,
    approvedVehicles: 0,
    totalCustomers: 0,
    activeCustomers: 0,
    totalBookings: 0,
    bookingStatusCounts: {
      pending: 0,
      confirmed: 0,
      active: 0,
      completed: 0,
      cancelled: 0,
      overdue: 0,
    },
    bookingSeries: [],
    recentBookings: [],
    totalDamageReports: 0,
  });
  const [deletingBookingId, setDeletingBookingId] = useState(null);
  const [platformSales, setPlatformSales] = useState({ summary: null, series: [] });

  const loadOverview = useCallback(async () => {
    const headers = apiHeaders();
    if (!headers) {
      router.replace('/auth/login');
      return;
    }

    try {
      setLoading(true);
      setError('');

      const [overviewRes, damageCountRes, salesOverviewRes] = await Promise.all([
        fetch('/api/admin/dashboard/overview', { headers, cache: 'no-store' }),
        fetch('/api/admin/damage-reports?limit=1', { headers, cache: 'no-store' }),
        fetch('/api/admin/analytics/sales/overview?groupBy=month', { headers, cache: 'no-store' }),
      ]);

      const [overviewJson, damageJson, salesJson] = await Promise.all([
        overviewRes.json(),
        damageCountRes.json(),
        salesOverviewRes.json().catch(() => ({})),
      ]);

      if (!overviewRes.ok) {
        const msg =
          overviewJson.message ||
          overviewJson.error ||
          `Dashboard failed to load (${overviewRes.status})`;
        setError(typeof msg === 'string' ? msg : 'Dashboard failed to load');
        return;
      }

      const overview = overviewJson.data || {};

      setStats({
        pendingRequests: overview.pendingRequests || 0,
        pendingVehicleRequests: overview.pendingVehicleRequests || 0,
        pendingShowroomVerifications: overview.pendingShowroomVerifications || 0,
        pendingVehicles: overview.pendingVehicles || 0,
        approvedVehicles: overview.approvedVehicles || 0,
        totalCustomers: overview.totalCustomers || 0,
        activeCustomers: overview.activeCustomers || 0,
        totalBookings: overview.totalBookings || 0,
        bookingStatusCounts: overview.bookingStatusCounts || {},
        bookingSeries: overview.bookingSeries || [],
        recentBookings: overview.recentBookings || [],
        totalDamageReports: damageCountRes.ok
          ? damageJson.data?.pagination?.totalItems || 0
          : 0,
      });

      if (salesOverviewRes.ok && salesJson.success && salesJson.data) {
        setPlatformSales({
          summary: salesJson.data.summary || null,
          series: Array.isArray(salesJson.data.series) ? salesJson.data.series : [],
        });
      } else {
        setPlatformSales({ summary: null, series: [] });
      }
    } catch (err) {
      setError(err.message || 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleDeleteBooking = async (booking) => {
    if (
      !window.confirm(
        `Permanently delete booking ${booking.bookingNumber}? Related payments, damage reports, and messages for this booking will be removed.`
      )
    ) {
      return;
    }
    const headers = apiHeaders();
    if (!headers) return;
    setDeletingBookingId(booking.id);
    try {
      const res = await fetch(`/api/admin/bookings/${booking.id}`, {
        method: 'DELETE',
        headers,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        window.alert(json.message || json.error || 'Delete failed');
        return;
      }
      await loadOverview();
    } catch (e) {
      window.alert(e.message || 'Delete failed');
    } finally {
      setDeletingBookingId(null);
    }
  };

  const cards = [
    {
      label: 'Pending Requests',
      value: stats.pendingRequests,
      accent: 'linear-gradient(135deg, #f59e0b, #f97316)',
      description: `${formatCompactNumber(stats.pendingShowroomVerifications)} showroom · ${formatCompactNumber(stats.pendingVehicleRequests)} vehicle listing`,
    },
    { label: 'Pending Vehicle Approvals', value: stats.pendingVehicles, accent: 'linear-gradient(135deg, #2563eb, #0ea5e9)', description: null },
    { label: 'Approved Vehicles', value: stats.approvedVehicles, accent: 'linear-gradient(135deg, #059669, #10b981)', description: null },
    { label: 'Total Bookings', value: stats.totalBookings, accent: 'linear-gradient(135deg, #7c3aed, #a855f7)', description: null },
    {
      label: 'Customers Using App',
      value: stats.totalCustomers,
      accent: 'linear-gradient(135deg, #334155, #64748b)',
      description: `${formatCompactNumber(stats.activeCustomers)} active`,
    },
    { label: 'Damage Reports', value: stats.totalDamageReports, accent: 'linear-gradient(135deg, #be123c, #f43f5e)', description: null },
  ];

  const bookingSeries = stats.bookingSeries;
  const linePath = createLinePath(bookingSeries, 'count', 720, 280);
  const revenuePath = createLinePath(bookingSeries, 'revenue', 720, 280);
  const bookingMax = getChartMax(bookingSeries, 'count');

  const salesSeries = platformSales.series || [];
  const salesRevenuePath = createLinePath(salesSeries, 'rentalRevenue', 720, 220);
  const salesGrossPath = createLinePath(salesSeries, 'grossCollected', 720, 220);
  const salesRevMax = getChartMax(salesSeries, 'rentalRevenue');
  const statusItems = [
    { key: 'pending', label: 'Pending', color: '#f59e0b' },
    { key: 'confirmed', label: 'Confirmed', color: '#0ea5e9' },
    { key: 'active', label: 'Active', color: '#7c3aed' },
    { key: 'completed', label: 'Completed', color: '#10b981' },
    { key: 'cancelled', label: 'Cancelled', color: '#ef4444' },
    { key: 'overdue', label: 'Overdue', color: '#8b5cf6' },
  ];
  const statusTotal = statusItems.reduce((sum, item) => sum + (stats.bookingStatusCounts?.[item.key] || 0), 0) || 1;

  return (
    <AdminShell
      title="Dashboard"
      activePath="/dashboard"
      actions={
        <>
          <button type="button" className="action-btn" onClick={() => router.push('/bookings')}>All bookings</button>
          <button type="button" className="action-btn" onClick={() => router.push('/requests')}>Pending Requests</button>
        </>
      }
    >
      {error ? <div className="dashboard-alert">{error}</div> : null}

      <section className="hero-panel">
        <div className="hero-metrics hero-metrics-only">
          <div>
            <span>Pending Requests</span>
            <strong>{loading ? '...' : formatCompactNumber(stats.pendingRequests)}</strong>
          </div>
          <div>
            <span>Customers</span>
            <strong>{loading ? '...' : formatCompactNumber(stats.totalCustomers)}</strong>
          </div>
          <div>
            <span>Bookings</span>
            <strong>{loading ? '...' : formatCompactNumber(stats.totalBookings)}</strong>
          </div>
        </div>
      </section>

      <div className="dashboard-grid">
        {cards.map((card) => (
          <div key={card.label} className="dashboard-card">
            <div className="dashboard-card-accent" style={{ background: card.accent }} />
            <div className="dashboard-card-value">{loading ? '...' : formatCompactNumber(card.value)}</div>
            <div className="dashboard-card-label">{card.label}</div>
            {card.description ? <div className="dashboard-card-description">{card.description}</div> : null}
          </div>
        ))}
      </div>

      {platformSales.summary ? (
        <section className="dashboard-panel dashboard-panel-wide" style={{ marginBottom: '1.5rem' }}>
          <div className="panel-heading">
            <div>
              <h2>Platform sales (Stripe-settled)</h2>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.875rem', color: '#64748b' }}>
                Completed payment records in the selected range (default ~30 days, grouped by month).
              </p>
            </div>
          </div>
          <div className="hero-metrics hero-metrics-only" style={{ marginTop: '0.5rem' }}>
            <div>
              <span>Payments</span>
              <strong>{formatCompactNumber(platformSales.summary.paymentsCount)}</strong>
            </div>
            <div>
              <span>Rental revenue</span>
              <strong>{formatCurrency(platformSales.summary.rentalRevenue)}</strong>
            </div>
            <div>
              <span>Gross collected</span>
              <strong>{formatCurrency(platformSales.summary.grossCollected)}</strong>
            </div>
          </div>
          {salesSeries.length ? (
            <div className="chart-wrap" style={{ marginTop: '1rem' }}>
              <svg viewBox="0 0 720 220" className="chart-svg" role="img" aria-label="Platform sales trend">
                <path d={salesRevenuePath} fill="none" stroke="#0ea5e9" strokeWidth="3" strokeLinecap="round" />
                <path d={salesGrossPath} fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round" opacity="0.85" />
                {salesSeries.map((item, index) => {
                  const stepX = salesSeries.length === 1 ? 0 : (688 / (salesSeries.length - 1));
                  const x = 16 + stepX * index;
                  const y = 220 - 16 - (Number(item.rentalRevenue || 0) / salesRevMax) * (220 - 32);
                  return <circle key={`s-${index}`} cx={x} cy={y} r="4" fill="#0ea5e9" />;
                })}
              </svg>
              <div className="chart-legend">
                <span><i className="legend-bookings" style={{ background: '#0ea5e9' }} /> Rental revenue</span>
                <span><i className="legend-revenue" /> Gross collected</span>
              </div>
            </div>
          ) : (
            <div className="empty-state" style={{ marginTop: '0.75rem' }}>No completed payments in this range yet.</div>
          )}
        </section>
      ) : null}

      <div className="dashboard-panels">
        <section className="dashboard-panel dashboard-panel-wide">
          <div className="panel-heading">
            <div>
              <h2>Bookings Trend</h2>
            </div>
          </div>

          {bookingSeries.length ? (
            <div className="chart-wrap">
              <svg viewBox="0 0 720 280" className="chart-svg" role="img" aria-label="Bookings trend chart">
                {[0, 1, 2, 3, 4].map((row) => (
                  <line
                    key={row}
                    x1="16"
                    y1={24 + row * 56}
                    x2="704"
                    y2={24 + row * 56}
                    stroke="rgba(148, 163, 184, 0.18)"
                    strokeDasharray="4 4"
                  />
                ))}
                <path d={linePath} fill="none" stroke="#2563eb" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                <path d={revenuePath} fill="none" stroke="#10b981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" opacity="0.8" />
                {bookingSeries.map((item, index) => {
                  const stepX = bookingSeries.length === 1 ? 0 : (688 / (bookingSeries.length - 1));
                  const x = 16 + stepX * index;
                  const y = 280 - 16 - (Number(item.count || 0) / bookingMax) * (280 - 32);
                  const pointKey = item.label || item.date || index;
                  return <circle key={`${pointKey}-${index}`} cx={x} cy={y} r="4.5" fill="#2563eb" />;
                })}
              </svg>

              <div className="chart-legend">
                <span><i className="legend-bookings" /> Bookings</span>
                <span><i className="legend-revenue" /> Revenue</span>
              </div>

              <div className="chart-labels">
                {bookingSeries.map((item, index) => {
                  const label = item.label || item.date || '—';
                  return (
                    <div key={`period-${index}`}>
                      <strong>{label}</strong>
                      <span>{formatCompactNumber(item.count)} bookings</span>
                      <small>{formatCurrency(item.revenue)}</small>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="empty-state">No booking history yet.</div>
          )}
        </section>

        <section className="dashboard-panel">
          <div className="panel-heading">
            <div>
              <h2>Booking Status</h2>
            </div>
          </div>

          <div className="status-list">
            {statusItems.map((item) => {
              const value = stats.bookingStatusCounts?.[item.key] || 0;
              const width = (value / statusTotal) * 100;

              return (
                <div key={item.key} className="status-row">
                  <div className="status-row-top">
                    <span className="status-dot" style={{ background: item.color }} />
                    <strong>{item.label}</strong>
                    <span>{formatCompactNumber(value)}</span>
                  </div>
                  <div className="status-bar-track">
                    <div className="status-bar-fill" style={{ background: item.color, width: `${Math.max(width, value ? 6 : 0)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="dashboard-panel">
          <div className="panel-heading">
            <div>
              <h2>Request Split</h2>
            </div>
          </div>

          <div className="request-split request-split-two">
            <div>
              <span>Showrooms</span>
              <strong>{formatCompactNumber(stats.pendingShowroomVerifications)}</strong>
            </div>
            <div>
              <span>Vehicle listings</span>
              <strong>{formatCompactNumber(stats.pendingVehicleRequests)}</strong>
            </div>
          </div>

          <div className="stacked-bar" aria-label="Pending request split">
            <div
              className="stacked-bar-segment stacked-bar-showroom"
              style={{
                width: `${stats.pendingRequests ? (stats.pendingShowroomVerifications / stats.pendingRequests) * 100 : 0}%`,
              }}
            />
            <div
              className="stacked-bar-segment stacked-bar-vehicle"
              style={{
                width: `${stats.pendingRequests ? (stats.pendingVehicleRequests / stats.pendingRequests) * 100 : 0}%`,
              }}
            />
          </div>

          <div className="mini-metrics">
            <div>
              <span>Vehicle approvals pending</span>
              <strong>{formatCompactNumber(stats.pendingVehicles)}</strong>
            </div>
            <div>
              <span>App users active</span>
              <strong>{formatCompactNumber(stats.activeCustomers)}</strong>
            </div>
          </div>
        </section>

        <section className="dashboard-panel dashboard-panel-wide">
          <div className="panel-heading">
            <div>
              <h2>Recent Bookings</h2>
            </div>
          </div>

          <div className="recent-bookings">
            {stats.recentBookings.length ? stats.recentBookings.map((booking) => (
              <article key={booking.id} className="recent-booking-card">
                <div>
                  <strong>{booking.vehicleName}</strong>
                  <p>{booking.customerName}</p>
                </div>
                <div>
                  <span className={`booking-pill booking-${booking.status}`}>{booking.status}</span>
                  <strong>{formatCurrency(booking.total)}</strong>
                </div>
                <small>{booking.bookingNumber}</small>
                <button
                  type="button"
                  className="recent-booking-delete"
                  disabled={deletingBookingId === booking.id}
                  onClick={() => handleDeleteBooking(booking)}
                >
                  {deletingBookingId === booking.id ? '…' : 'Delete'}
                </button>
              </article>
            )) : <div className="empty-state">No bookings available yet.</div>}
          </div>
        </section>
      </div>

      <style jsx>{`
        .action-btn {
          border: 0;
          border-radius: 999px;
          padding: 12px 16px;
          background: #111827;
          color: white;
          font-weight: 700;
          cursor: pointer;
          transition: transform 0.15s ease, opacity 0.15s ease;
        }

        .action-btn:hover {
          transform: translateY(-1px);
          opacity: 0.95;
        }

        .hero-metrics-only {
          grid-column: 1 / -1;
        }

        .hero-panel {
          display: grid;
          grid-template-columns: 1fr;
          gap: 18px;
          margin-bottom: 18px;
          padding: 28px;
          border-radius: 28px;
          color: white;
          background: linear-gradient(135deg, #0f172a 0%, #111827 45%, #1d4ed8 100%);
          box-shadow: 0 24px 60px rgba(15, 23, 42, 0.22);
          position: relative;
          overflow: hidden;
        }

        .hero-panel::after {
          content: '';
          position: absolute;
          inset: auto -80px -100px auto;
          width: 280px;
          height: 280px;
          border-radius: 50%;
          background: rgba(255, 255, 255, 0.08);
          filter: blur(4px);
        }

        .hero-metrics {
          display: grid;
          gap: 12px;
        }

        .hero-metrics div {
          padding: 16px 18px;
          border-radius: 18px;
          background: rgba(255, 255, 255, 0.08);
          backdrop-filter: blur(6px);
          border: 1px solid rgba(255, 255, 255, 0.1);
        }

        .hero-metrics span {
          display: block;
          color: rgba(226, 232, 240, 0.72);
          margin-bottom: 4px;
          font-size: 13px;
        }

        .hero-metrics strong {
          font-size: 28px;
          font-weight: 900;
          letter-spacing: -0.04em;
        }

        .dashboard-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 16px;
        }

        .dashboard-card {
          position: relative;
          overflow: hidden;
          background: white;
          border-radius: 24px;
          padding: 24px;
          box-shadow: 0 12px 30px rgba(15, 23, 42, 0.08);
          border: 1px solid rgba(226, 232, 240, 0.9);
          min-height: 150px;
        }

        .dashboard-card-accent {
          width: 100%;
          height: 10px;
          border-radius: 999px;
          margin-bottom: 18px;
        }

        .dashboard-card-value {
          font-size: 34px;
          font-weight: 900;
          letter-spacing: -0.05em;
        }

        .dashboard-card-label {
          margin-top: 10px;
          color: #475569;
          font-weight: 700;
        }

        .dashboard-card-description {
          margin-top: 8px;
          color: #94a3b8;
          font-size: 13px;
          line-height: 1.5;
        }

        .dashboard-alert {
          margin-top: 18px;
          padding: 16px 18px;
          border-radius: 16px;
          background: #fef2f2;
          color: #991b1b;
          border: 1px solid #fecaca;
          margin-bottom: 18px;
        }

        .dashboard-panels {
          margin-top: 20px;
          display: grid;
          grid-template-columns: 1.35fr 0.85fr;
          gap: 16px;
        }

        .dashboard-panel {
          background: white;
          border-radius: 24px;
          padding: 24px;
          box-shadow: 0 12px 30px rgba(15, 23, 42, 0.06);
          border: 1px solid rgba(226, 232, 240, 0.9);
        }

        .dashboard-panel-wide {
          grid-column: 1 / -1;
        }

        .panel-heading {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 14px;
        }

        .panel-heading p {
          color: #64748b;
          line-height: 1.6;
          margin: 0;
        }

        .chart-wrap {
          background: linear-gradient(180deg, rgba(248, 250, 252, 0.96), rgba(241, 245, 249, 0.92));
          border-radius: 20px;
          padding: 18px;
          border: 1px solid rgba(226, 232, 240, 0.9);
        }

        .chart-svg {
          width: 100%;
          height: auto;
          display: block;
        }

        .chart-legend {
          display: flex;
          gap: 20px;
          margin-top: 14px;
          color: #475569;
          font-weight: 600;
          flex-wrap: wrap;
        }

        .chart-legend span {
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }

        .chart-legend i {
          display: inline-block;
          width: 12px;
          height: 12px;
          border-radius: 999px;
        }

        .legend-bookings {
          background: #2563eb;
        }

        .legend-revenue {
          background: #10b981;
        }

        .chart-labels {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
          gap: 12px;
          margin-top: 16px;
        }

        .chart-labels div {
          border-radius: 16px;
          background: white;
          border: 1px solid rgba(226, 232, 240, 0.9);
          padding: 12px;
        }

        .chart-labels strong {
          display: block;
          color: #0f172a;
        }

        .chart-labels span,
        .chart-labels small {
          display: block;
          color: #64748b;
          margin-top: 4px;
        }

        .status-list {
          display: grid;
          gap: 14px;
        }

        .status-row-top {
          display: grid;
          grid-template-columns: auto 1fr auto;
          gap: 10px;
          align-items: center;
          margin-bottom: 10px;
          color: #0f172a;
        }

        .status-dot {
          width: 11px;
          height: 11px;
          border-radius: 999px;
        }

        .status-bar-track {
          height: 10px;
          border-radius: 999px;
          background: #e2e8f0;
          overflow: hidden;
        }

        .status-bar-fill {
          height: 100%;
          border-radius: inherit;
          transition: width 0.2s ease;
        }

        .request-split {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 12px;
          margin-bottom: 14px;
        }

        .request-split-two {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        .request-split div,
        .mini-metrics div {
          padding: 14px;
          border-radius: 18px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
        }

        .request-split span,
        .mini-metrics span {
          display: block;
          color: #64748b;
          font-size: 13px;
          margin-bottom: 6px;
        }

        .request-split strong,
        .mini-metrics strong {
          font-size: 26px;
          font-weight: 900;
          letter-spacing: -0.05em;
        }

        .stacked-bar {
          display: flex;
          height: 14px;
          border-radius: 999px;
          overflow: hidden;
          background: #e2e8f0;
          margin-bottom: 16px;
        }

        .stacked-bar-segment {
          height: 100%;
        }

        .stacked-bar-showroom {
          background: linear-gradient(135deg, #7c3aed, #a855f7);
        }

        .stacked-bar-vehicle {
          background: linear-gradient(135deg, #2563eb, #0ea5e9);
        }

        .mini-metrics {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 12px;
        }

        .recent-bookings {
          display: grid;
          gap: 12px;
        }

        .recent-booking-card {
          display: grid;
          grid-template-columns: 1.2fr 0.8fr minmax(72px, auto) auto;
          align-items: center;
          gap: 12px;
          padding: 16px 18px;
          border-radius: 18px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
        }

        .recent-booking-delete {
          border: 0;
          border-radius: 10px;
          padding: 8px 12px;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          background: #b91c1c;
          color: white;
        }

        .recent-booking-delete:hover:not(:disabled) {
          background: #991b1b;
        }

        .recent-booking-delete:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .recent-booking-card p,
        .recent-booking-card small {
          margin: 4px 0 0;
          color: #64748b;
        }

        .booking-pill {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 6px 10px;
          border-radius: 999px;
          font-size: 12px;
          font-weight: 700;
          text-transform: capitalize;
          margin-bottom: 8px;
        }

        .booking-pending { background: #fef3c7; color: #92400e; }
        .booking-confirmed { background: #dbeafe; color: #1d4ed8; }
        .booking-active { background: #dcfce7; color: #166534; }
        .booking-completed { background: #e2e8f0; color: #334155; }
        .booking-cancelled { background: #fee2e2; color: #991b1b; }
        .booking-overdue { background: #ede9fe; color: #6d28d9; }

        .empty-state {
          padding: 18px;
          border-radius: 16px;
          background: #f8fafc;
          border: 1px dashed #cbd5e1;
          color: #64748b;
        }

        @media (max-width: 1100px) {
          .hero-panel {
            grid-template-columns: 1fr;
          }

          .dashboard-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .dashboard-panels {
            grid-template-columns: 1fr;
          }

          .recent-booking-card {
            grid-template-columns: 1fr;
          }
        }

        @media (max-width: 640px) {
          .hero-panel {
            padding: 20px;
          }

          .dashboard-grid {
            grid-template-columns: 1fr;
          }

          .request-split,
          .mini-metrics {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </AdminShell>
  );
}
