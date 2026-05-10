'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  IoAdd,
  IoCarSportOutline,
  IoCheckmarkCircle,
  IoCloseCircle,
  IoCreateOutline,
  IoEllipse,
  IoPersonCircleOutline,
  IoSearchOutline,
  IoStar,
  IoTrashOutline,
} from 'react-icons/io5';
import toast from 'react-hot-toast';

import { providerFetch } from '@/lib/providerApiFetch';
import { spSession } from '@/lib/spSession';
import { formatMoney } from '@/lib/formatCurrency';
import {
  DriverFormModal,
  deleteDriverWithConfirm,
} from '@/components/showroom/DriverFormModal';

const POLL_INTERVAL_MS = 20_000;

const STATUS_FILTERS = [
  { id: 'active', label: 'Active' },
  { id: 'inactive', label: 'Inactive' },
  { id: 'all', label: 'All (incl. archived)' },
];

const APPROVAL_FILTERS = [
  { id: 'all', label: 'All approvals' },
  { id: 'pending', label: 'Pending review' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
];

function statusBadge(status) {
  const map = {
    active: { bg: 'bg-emerald-100', text: 'text-emerald-800', ring: 'ring-emerald-200' },
    inactive: { bg: 'bg-amber-100', text: 'text-amber-900', ring: 'ring-amber-200' },
    archived: { bg: 'bg-slate-200', text: 'text-slate-700', ring: 'ring-slate-300' },
  };
  const cfg = map[status] || map.active;
  return `inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ring-1 ${cfg.bg} ${cfg.text} ${cfg.ring}`;
}

/** Legacy docs without `approvalStatus` are treated like approved (same as API / marketplace). */
function approvalBadge(driver) {
  const raw = driver?.approvalStatus;
  const s = raw === 'pending' || raw === 'rejected' ? raw : 'approved';
  const map = {
    pending: { bg: 'bg-amber-100', text: 'text-amber-900', ring: 'ring-amber-200' },
    approved: { bg: 'bg-emerald-100', text: 'text-emerald-800', ring: 'ring-emerald-200' },
    rejected: { bg: 'bg-rose-100', text: 'text-rose-800', ring: 'ring-rose-200' },
  };
  const cfg = map[s];
  return `inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ring-1 ${cfg.bg} ${cfg.text} ${cfg.ring}`;
}

function approvalLabel(driver) {
  const raw = driver?.approvalStatus;
  if (raw === 'pending' || raw === 'rejected') {
    return raw === 'pending' ? 'Pending review' : 'Rejected';
  }
  return 'Approved';
}

function fullName(driver) {
  if (!driver) return 'Driver';
  const parts = [driver.firstName, driver.lastName].filter((p) => typeof p === 'string' && p.trim());
  return parts.join(' ').trim() || 'Driver';
}

function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function ShowroomDriversPage() {
  const router = useRouter();
  const [drivers, setDrivers] = useState([]);
  const [statusFilter, setStatusFilter] = useState('active');
  const [approvalFilter, setApprovalFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);

  const fetchDrivers = useCallback(async () => {
    if (!spSession.hasSession()) return;
    const params = new URLSearchParams();
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (approvalFilter !== 'all') params.set('approvalStatus', approvalFilter);
    if (search.trim()) params.set('q', search.trim());
    const path = `/service-providers/drivers${params.size ? `?${params.toString()}` : ''}`;
    const res = await providerFetch(path);
    if (res.unauthorized) return;
    if (res.success && res.data?.drivers) {
      setDrivers(res.data.drivers);
      setLastUpdatedAt(Date.now());
    }
  }, [statusFilter, approvalFilter, search]);

  useEffect(() => {
    if (!spSession.hasSession()) {
      router.replace('/showroom/login');
      return;
    }
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      fetchDrivers().finally(() => {
        if (!cancelled) setLoading(false);
      });
    });
    return () => {
      cancelled = true;
    };
  }, [router, fetchDrivers]);

  useEffect(() => {
    if (!spSession.hasSession()) return undefined;
    if (typeof document === 'undefined') return undefined;

    const tick = () => {
      if (!document.hidden) fetchDrivers();
    };
    const intervalId = setInterval(tick, POLL_INTERVAL_MS);
    const onVisibility = () => {
      if (!document.hidden) fetchDrivers();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [fetchDrivers]);

  const handleToggleStatus = async (driver) => {
    const next = driver.status === 'active' ? 'inactive' : 'active';
    const res = await providerFetch(`/service-providers/drivers/${driver._id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: next }),
    });
    if (!res?.success) {
      toast.error(res?.message || 'Failed to update status');
      return;
    }
    toast.success(`Driver ${next === 'active' ? 'activated' : 'deactivated'}`);
    fetchDrivers();
  };

  const handleDelete = async (driver) => {
    const ok = await deleteDriverWithConfirm(driver._id);
    if (ok) fetchDrivers();
  };

  const counts = useMemo(() => {
    let active = 0;
    let inactive = 0;
    let archived = 0;
    let avgRating = 0;
    let rated = 0;
    let pendingApproval = 0;
    for (const d of drivers) {
      if (d.status === 'active') active += 1;
      else if (d.status === 'inactive') inactive += 1;
      else if (d.status === 'archived') archived += 1;
      if (d.approvalStatus === 'pending') pendingApproval += 1;
      const r = Number(d?.rating?.average) || 0;
      if (r > 0) {
        avgRating += r;
        rated += 1;
      }
    }
    return {
      active,
      inactive,
      archived,
      pendingApproval,
      total: drivers.length,
      averageRating: rated ? Math.round((avgRating / rated) * 10) / 10 : 0,
    };
  }, [drivers]);

  if (!spSession.hasSession()) return null;

  return (
    <div className="bg-slate-50 min-h-[calc(100vh-4rem)]">
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <header className="flex flex-wrap items-start justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Drivers</h1>
            <p className="text-slate-600 mt-1 max-w-2xl">
              Manage chauffeurs for with-driver rentals. New and updated drivers need admin approval before they
              appear in the customer app. Keep drivers <span className="font-semibold text-slate-800">active</span>{' '}
              and <span className="font-semibold text-slate-800">approved</span> for them to show in the booking
              picker.
            </p>
            <div className="mt-2">
              <LiveBadge lastUpdatedAt={lastUpdatedAt} />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold shadow-sm"
          >
            <IoAdd size={20} />
            Add driver
          </button>
        </header>

        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-6">
          <Kpi label="Total drivers" value={counts.total} accent="from-slate-600 to-slate-800" />
          <Kpi label="Pending approval" value={counts.pendingApproval} accent="from-amber-500 to-orange-600" />
          <Kpi label="Active" value={counts.active} accent="from-emerald-500 to-teal-600" />
          <Kpi label="Inactive" value={counts.inactive} accent="from-slate-500 to-slate-700" />
          <Kpi
            label="Avg rating"
            value={counts.averageRating ? counts.averageRating.toFixed(1) : '—'}
            accent="from-violet-500 to-indigo-600"
            className="col-span-2 sm:col-span-1 lg:col-span-1"
          />
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-2">
              <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
                {STATUS_FILTERS.map((opt) => {
                  const selected = statusFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStatusFilter(opt.id)}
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
              <div className="inline-flex rounded-xl bg-sky-50 p-1 text-xs font-semibold ring-1 ring-sky-100">
                {APPROVAL_FILTERS.map((opt) => {
                  const selected = approvalFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setApprovalFilter(opt.id)}
                      className={`px-3 py-1.5 rounded-lg transition ${
                        selected
                          ? 'bg-white text-sky-900 shadow-sm ring-1 ring-sky-200'
                          : 'text-sky-800/80 hover:text-sky-950'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="relative w-full sm:w-72">
              <IoSearchOutline
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, phone, license"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-300"
              />
            </div>
          </div>

          {loading && drivers.length === 0 ? (
            <div className="flex justify-center py-20">
              <div className="h-10 w-10 border-2 border-sky-600 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : drivers.length === 0 ? (
            <EmptyState onAdd={() => setCreateOpen(true)} />
          ) : (
            <ul className="divide-y divide-slate-100">
              {drivers.map((driver) => (
                <li key={driver._id} className="px-5 sm:px-6 py-4">
                  <div className="flex flex-wrap items-start gap-4">
                    <div className="h-14 w-14 rounded-xl bg-slate-100 ring-1 ring-slate-200 overflow-hidden flex items-center justify-center text-slate-400 shrink-0">
                      {driver.photo?.url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={driver.photo.url}
                          alt={fullName(driver)}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <IoPersonCircleOutline size={42} />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-base font-semibold text-slate-900 truncate">
                          {fullName(driver)}
                        </p>
                        <span className={statusBadge(driver.status)}>
                          {driver.status === 'active' ? (
                            <IoCheckmarkCircle size={12} />
                          ) : (
                            <IoEllipse size={9} className="opacity-60" />
                          )}
                          <span className="capitalize">{driver.status}</span>
                        </span>
                        <span className={approvalBadge(driver)}>
                          {approvalLabel(driver)}
                        </span>
                        {driver.rating?.count > 0 ? (
                          <span className="inline-flex items-center gap-1 text-amber-700 text-xs font-semibold">
                            <IoStar size={13} />
                            {(driver.rating.average || 0).toFixed(1)}
                            <span className="text-slate-400 font-medium">
                              ({driver.rating.count})
                            </span>
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400 font-medium">No reviews yet</span>
                        )}
                      </div>
                      <div className="mt-1 grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-1 text-sm text-slate-600">
                        <span className="truncate">📞 {driver.phone || '—'}</span>
                        <span className="truncate">
                          🪪 {driver.licenseNumber || '—'}
                          {driver.licenseExpiry ? ` · expires ${formatDate(driver.licenseExpiry)}` : ''}
                        </span>
                        <span>
                          {driver.dailyRate
                            ? `${formatMoney(driver.dailyRate)} / day`
                            : 'Flat chauffeur rate'}
                        </span>
                      </div>
                      {Array.isArray(driver.languages) && driver.languages.length > 0 ? (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {driver.languages.map((lang) => (
                            <span
                              key={lang}
                              className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 text-[11px] font-semibold ring-1 ring-sky-100"
                            >
                              {lang}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(driver)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold ring-1 transition ${
                          driver.status === 'active'
                            ? 'bg-amber-50 text-amber-800 ring-amber-200 hover:bg-amber-100'
                            : 'bg-emerald-50 text-emerald-800 ring-emerald-200 hover:bg-emerald-100'
                        }`}
                        disabled={driver.status === 'archived'}
                      >
                        {driver.status === 'active' ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditTarget(driver)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
                      >
                        <IoCreateOutline size={14} /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(driver)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50"
                      >
                        <IoTrashOutline size={14} />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="mt-6 text-sm text-slate-500 inline-flex items-center gap-2">
          Tip: link drivers to vehicles via the
          <Link href="/showroom/fleet" className="text-sky-700 font-semibold hover:underline inline-flex items-center gap-1">
            <IoCarSportOutline size={16} /> Fleet
          </Link>
          page so chauffeur-enabled cars get the right pool.
        </p>

        {createOpen ? (
          <DriverFormModal
            key="create"
            driver={null}
            onClose={() => setCreateOpen(false)}
            onSaved={() => fetchDrivers()}
          />
        ) : null}
        {editTarget ? (
          <DriverFormModal
            key={`edit-${editTarget._id}`}
            driver={editTarget}
            onClose={() => setEditTarget(null)}
            onSaved={() => fetchDrivers()}
          />
        ) : null}
      </main>
    </div>
  );
}

function Kpi({ label, value, accent, className = '' }) {
  return (
    <div
      className={`relative overflow-hidden rounded-2xl bg-white border border-slate-200 shadow-sm p-4 ${className}`.trim()}
    >
      <div
        className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${accent} opacity-90`}
        aria-hidden
      />
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{value}</p>
    </div>
  );
}

function EmptyState({ onAdd }) {
  return (
    <div className="px-5 sm:px-6 py-16 flex flex-col items-center text-center">
      <span className="flex h-14 w-14 rounded-2xl bg-slate-100 text-slate-400 items-center justify-center mb-3">
        <IoPersonCircleOutline size={42} />
      </span>
      <p className="text-base font-semibold text-slate-800">No drivers yet</p>
      <p className="mt-1 text-sm text-slate-500 max-w-md">
        Add your first chauffeur for with-driver bookings. An admin will review the profile before it appears in
        the customer app.
      </p>
      <button
        type="button"
        onClick={onAdd}
        className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold"
      >
        <IoAdd size={18} />
        Add driver
      </button>
    </div>
  );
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
        <IoCloseCircle size={12} className="opacity-50" />
        Connecting…
      </span>
    );
  }
  const ageSec = Math.max(0, Math.round((now - lastUpdatedAt) / 1000));
  const label = ageSec < 5 ? 'just now' : ageSec < 60 ? `${ageSec}s ago` : `${Math.round(ageSec / 60)}m ago`;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 text-emerald-700 px-2.5 py-1 text-xs font-semibold ring-1 ring-emerald-200/70">
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-70 animate-ping" />
        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
      </span>
      Live · updated {label}
    </span>
  );
}
