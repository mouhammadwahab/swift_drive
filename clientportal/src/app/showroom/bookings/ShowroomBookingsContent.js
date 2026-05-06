'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  IoCarSportOutline,
  IoChevronForward,
  IoFilterOutline,
  IoPersonOutline,
} from 'react-icons/io5';
import toast from 'react-hot-toast';
import { formatMoney } from '@/lib/formatCurrency';
import { providerFetch } from '@/lib/providerApiFetch';
import { spSession } from '@/lib/spSession';

const STATUSES = ['all', 'pending', 'confirmed', 'active', 'completed', 'cancelled'];

const badge = {
  pending: 'bg-amber-100 text-amber-900 ring-amber-200',
  confirmed: 'bg-sky-100 text-sky-900 ring-sky-200',
  active: 'bg-emerald-100 text-emerald-900 ring-emerald-200',
  completed: 'bg-slate-100 text-slate-800 ring-slate-200',
  cancelled: 'bg-rose-100 text-rose-900 ring-rose-200',
  overdue: 'bg-orange-100 text-orange-900 ring-orange-200',
};

export default function ShowroomBookingsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const statusQ = searchParams.get('status') || 'all';
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);

  const load = useCallback(async () => {
    if (!spSession.hasSession()) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: '20' });
      if (statusQ && statusQ !== 'all') qs.set('status', statusQ);
      const res = await providerFetch(`/service-providers/bookings?${qs}`);
      if (res.unauthorized) return;
      if (!res.success) {
        toast.error(res.message || 'Failed to load bookings');
        setItems([]);
        return;
      }
      const list = Array.isArray(res.data) ? res.data : [];
      setItems(list);
      setPagination(res.pagination || null);
    } catch {
      toast.error('Failed to load bookings');
    } finally {
      setLoading(false);
    }
  }, [page, statusQ]);

  useEffect(() => {
    if (!spSession.hasSession()) {
      router.replace('/showroom/login');
      return;
    }
    load();
  }, [router, load]);

  useEffect(() => {
    setPage(1);
  }, [statusQ]);

  const setStatusFilter = (s) => {
    const qs = new URLSearchParams(searchParams.toString());
    if (s === 'all') qs.delete('status');
    else qs.set('status', s);
    router.push(`/showroom/bookings?${qs.toString()}`, { scroll: false });
  };

  if (!spSession.hasSession()) return null;

  return (
    <div className="bg-slate-50 min-h-[calc(100vh-4rem)] pb-16">
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Bookings</h1>
            <p className="mt-2 text-slate-600 max-w-2xl">
              Confirm incoming requests, <strong>start</strong> confirmed rentals (marks trip active — aligned with pickup on the SwiftDrive renter side),{' '}
              and <strong>complete</strong> when the rental is finished (mirrors fleet workflows in-app).
            </p>
          </div>
          <Link
            href="/showroom/dashboard"
            className="text-sm font-medium text-sky-700 hover:underline shrink-0"
          >
            ← Dashboard
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2 mb-6">
          <IoFilterOutline className="text-slate-400" aria-hidden />
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-full text-sm font-medium transition ${
                (s === 'all' && statusQ === 'all') || statusQ === s
                  ? 'bg-sky-600 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {s === 'all' ? 'All' : s.charAt(0).toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex justify-center py-24">
            <div className="h-10 w-10 border-2 border-sky-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : items.length === 0 ? (
          <p className="text-slate-500 text-center py-16 bg-white rounded-2xl border border-slate-200">
            No bookings in this view.
          </p>
        ) : (
          <ul className="space-y-3">
            {items.map((b) => {
              const v = b.vehicle;
              const c = b.customer;
              const carLabel = v
                ? `${v.make || ''} ${v.model || ''} ${v.year ? `(${v.year})` : ''}`.trim()
                : 'Vehicle';
              const cust = c ? `${c.firstName || ''} ${c.lastName || ''}`.trim() || c.email : 'Customer';
              const st = badge[b.status] || 'bg-slate-100 text-slate-700 ring-slate-200';
              return (
                <li key={b._id}>
                  <Link
                    href={`/showroom/bookings/${b._id}`}
                    className="flex flex-col sm:flex-row sm:items-center gap-4 justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-sky-300 hover:shadow-md transition-all"
                  >
                    <div className="flex items-start gap-4 min-w-0">
                      <div className="p-3 rounded-xl bg-slate-100 text-slate-700">
                        <IoCarSportOutline size={26} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{carLabel}</p>
                        <p className="text-sm text-slate-600 flex items-center gap-1 mt-1">
                          <IoPersonOutline className="shrink-0" />
                          <span className="truncate">{cust}</span>
                        </p>
                        <p className="text-xs text-slate-500 mt-2">
                          {b.startDate
                            ? new Date(b.startDate).toLocaleString(undefined, {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              })
                            : '—'}{' '}
                          →{' '}
                          {b.endDate
                            ? new Date(b.endDate).toLocaleString(undefined, {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              })
                            : '—'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0 pl-14 sm:pl-0">
                      <div className="text-right">
                        <span
                          className={`inline-flex capitalize px-2.5 py-1 rounded-full text-xs font-semibold ring-1 ${st}`}
                        >
                          {b.status}
                        </span>
                        <p className="text-sm font-semibold text-slate-900 mt-2">
                          {formatMoney(b.pricing?.total, b.pricing?.currency)}
                        </p>
                      </div>
                      <IoChevronForward className="text-slate-400" size={22} aria-hidden />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        {pagination && pagination.totalPages > 1 ? (
          <div className="flex justify-center gap-4 mt-10 items-center">
            <button
              type="button"
              disabled={!pagination.hasPrevPage}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-4 py-2 rounded-lg border border-slate-300 disabled:opacity-40 text-sm"
            >
              Previous
            </button>
            <span className="text-sm text-slate-600">
              Page {pagination.currentPage} of {pagination.totalPages}
            </span>
            <button
              type="button"
              disabled={!pagination.hasNextPage}
              onClick={() => setPage((p) => p + 1)}
              className="px-4 py-2 rounded-lg border border-slate-300 disabled:opacity-40 text-sm"
            >
              Next
            </button>
          </div>
        ) : null}
      </main>
    </div>
  );
}
