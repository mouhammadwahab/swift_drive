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

export default function ShowroomsPage() {
  const router = useRouter();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [verificationStatus, setVerificationStatus] = useState('');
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
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      if (verificationStatus) params.set('verificationStatus', verificationStatus);

      const res = await fetch(`/api/admin/service-providers?${params}`, {
        headers: { ...authHeaders() },
        cache: 'no-store',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.message || json.error || `HTTP ${res.status}`);
      }
      setRows(Array.isArray(json.data) ? json.data : []);
      setTotalPages(json.pagination?.totalPages || 1);
    } catch (e) {
      setError(e.message || 'Failed to load showrooms');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [router, page, searchQuery, verificationStatus]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setSearchQuery(searchInput.trim());
    setPage(1);
  };

  const handleDelete = async (sp) => {
    const name = sp.companyName || sp.email || 'this showroom';
    if (
      !window.confirm(
        `Permanently delete showroom "${name}"? All vehicles under this account will be removed if they have no bookings. This cannot be undone.`
      )
    ) {
      return;
    }
    setDeletingId(sp._id);
    try {
      const res = await fetch(`/api/admin/service-providers/${sp._id}`, {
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
    <AdminShell title="Showrooms" subtitle="Manage service providers — delete accounts when safe (no active booking history).">
      <div className="showrooms-page">
        <form className="showrooms-toolbar" onSubmit={handleSearchSubmit}>
          <label>
            Search
            <input
              type="search"
              placeholder="Company or email"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </label>
          <label>
            Verification
            <select
              value={verificationStatus}
              onChange={(e) => {
                setVerificationStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All</option>
              <option value="pending">Pending</option>
              <option value="under_review">Under review</option>
              <option value="verified">Verified</option>
              <option value="rejected">Rejected</option>
            </select>
          </label>
          <button type="submit" className="btn-add-vehicle-alt" style={{ alignSelf: 'flex-end' }}>
            Apply search
          </button>
        </form>

        {error ? (
          <p style={{ color: '#b00020' }}>{error}</p>
        ) : loading ? (
          <div className="empty-state">Loading…</div>
        ) : rows.length === 0 ? (
          <div className="empty-state">No showrooms match these filters.</div>
        ) : (
          <>
            <div className="showrooms-table-wrap">
              <table className="showrooms-table">
                <thead>
                  <tr>
                    <th>Company</th>
                    <th>Email</th>
                    <th>City</th>
                    <th>Verification</th>
                    <th>Suspended</th>
                    <th style={{ width: 120 }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((sp) => {
                    const v = sp.verification?.status || '—';
                    return (
                      <tr key={String(sp._id)}>
                        <td>{sp.companyName || '—'}</td>
                        <td>{sp.email || '—'}</td>
                        <td>{sp.businessAddress?.city || '—'}</td>
                        <td>
                          <span className={`badge-verification ${v}`}>{v}</span>
                        </td>
                        <td>{sp.status?.isSuspended ? 'Yes' : 'No'}</td>
                        <td>
                          <button
                            type="button"
                            className="btn-delete-showroom"
                            disabled={deletingId === sp._id}
                            onClick={() => handleDelete(sp)}
                          >
                            {deletingId === sp._id ? '…' : 'Delete'}
                          </button>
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
