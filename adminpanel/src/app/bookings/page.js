'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { AdminShell } from '@/components/AdminShell';
import './page.css';

function authHeaders() {
  const token =
    typeof window !== 'undefined'
      ? sessionStorage.getItem('token') || sessionStorage.getItem('authToken')
      : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const formatMoney = (n) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'PKR',
    maximumFractionDigits: 0,
  }).format(Number(n) || 0);

export default function AdminBookingsPage() {
  const router = useRouter();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [deletingId, setDeletingId] = useState(null);

  const load = useCallback(async () => {
    const token =
      typeof window !== 'undefined'
        ? sessionStorage.getItem('token') || sessionStorage.getItem('authToken')
        : null;
    if (!token) {
      router.replace('/auth/login');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
      });
      if (statusFilter) params.set('status', statusFilter);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());

      const res = await fetch(`/api/admin/bookings?${params}`, {
        headers: { ...authHeaders() },
        cache: 'no-store',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.message || json.error || `HTTP ${res.status}`);
      }
      const data = json.data || {};
      setRows(Array.isArray(data.bookings) ? data.bookings : []);
      setTotalPages(data.pagination?.totalPages || 1);
    } catch (e) {
      setError(e.message || 'Failed to load bookings');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [router, page, statusFilter, searchQuery]);

  useEffect(() => {
    load();
  }, [load]);

  const applySearch = (e) => {
    e.preventDefault();
    setSearchQuery(searchInput.trim());
    setPage(1);
  };

  const openDamageReportPdf = async (bookingId) => {
    try {
      const res = await fetch(`/api/damage/report/${encodeURIComponent(bookingId)}`, {
        headers: { ...authHeaders() },
        cache: 'no-store',
      });
      if (!res.ok) {
        const t = await res.text().catch(() => '');
        toast(t || res.statusText || 'No damage report for this booking yet.');
        return;
      }
      const blob = await res.blob();
      const u = URL.createObjectURL(blob);
      window.open(u, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(u), 120_000);
    } catch (err) {
      toast.error(err.message || 'Failed to open report');
    }
  };

  const handleDelete = async (b) => {
    const id = String(b._id);
    const num = b.bookingNumber || id;
    if (
      !window.confirm(
        `Permanently delete booking ${num}? Related payments, damage reports, reviews, and chat threads for this booking will be removed.`
      )
    ) {
      return;
    }
    setDeletingId(id);
    try {
      const res = await fetch(`/api/admin/bookings/${id}`, {
        method: 'DELETE',
        headers: { ...authHeaders() },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.message || json.error || 'Delete failed');
        return;
      }
      await load();
    } catch (err) {
      toast.error(err.message || 'Delete failed');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <AdminShell
      title="Bookings"
      subtitle="View and permanently remove bookings. Vehicle availability is set back to available when no other active booking uses the same vehicle."
      activePath="/bookings"
    >
      <div className="bookings-page">
        <form className="bookings-toolbar" onSubmit={applySearch}>
          <label>
            Booking #
            <input
              type="search"
              placeholder="Search booking number"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </label>
          <label>
            Status
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All</option>
              <option value="pending">Pending</option>
              <option value="confirmed">Confirmed</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
              <option value="overdue">Overdue</option>
              <option value="awaiting_return_inspection">Awaiting return</option>
            </select>
          </label>
          <button type="submit" style={{ padding: '10px 18px', borderRadius: 8, border: 0, background: '#111827', color: '#fff', fontWeight: 700, cursor: 'pointer', alignSelf: 'flex-end' }}>
            Search
          </button>
        </form>

        {error ? <p className="error-text">{error}</p> : null}

        {loading ? (
          <div className="empty-state">Loading…</div>
        ) : rows.length === 0 ? (
          <div className="empty-state">No bookings match these filters.</div>
        ) : (
          <>
            <div className="bookings-table-wrap">
              <table className="bookings-table">
                <thead>
                  <tr>
                    <th>Booking #</th>
                    <th>Status</th>
                    <th>Vehicle</th>
                    <th>Customer</th>
                    <th>Showroom</th>
                    <th>Total</th>
                    <th style={{ width: 200 }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((b) => {
                    const st = b.status || '';
                    const vid = b.vehicle;
                    const vehicleLabel = vid
                      ? `${vid.make || ''} ${vid.model || ''} ${vid.year || ''}`.trim() || '—'
                      : '—';
                    const cust = b.customer;
                    const custLabel = cust
                      ? `${cust.firstName || ''} ${cust.lastName || ''}`.trim() || cust.email || '—'
                      : '—';
                    const owner = b.owner;
                    const ownerLabel = owner?.companyName || owner?.email || '—';
                    return (
                      <tr key={String(b._id)}>
                        <td>{b.bookingNumber || '—'}</td>
                        <td>
                          <span className={`booking-status-pill ${st}`}>{st || '—'}</span>
                        </td>
                        <td>{vehicleLabel}</td>
                        <td>{custLabel}</td>
                        <td>{ownerLabel}</td>
                        <td>{formatMoney(b.pricing?.total)}</td>
                        <td>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                            <button
                              type="button"
                              className="btn-delete-booking"
                              style={{ background: '#0f172a' }}
                              onClick={() => openDamageReportPdf(String(b._id))}
                            >
                              Damage PDF
                            </button>
                            <button
                              type="button"
                              className="btn-delete-booking"
                              disabled={deletingId === String(b._id)}
                              onClick={() => handleDelete(b)}
                            >
                              {deletingId === String(b._id) ? '…' : 'Delete'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="pagination-row">
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Previous
              </button>
              <span>
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </button>
            </div>
          </>
        )}
      </div>
    </AdminShell>
  );
}
