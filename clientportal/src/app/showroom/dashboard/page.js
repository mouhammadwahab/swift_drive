'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  IoCalendarOutline,
  IoCarSportOutline,
  IoChatbubblesOutline,
  IoTrendingUpOutline,
} from 'react-icons/io5';
import toast from 'react-hot-toast';
import { formatMoney } from '@/lib/formatCurrency';
import { providerFetch } from '@/lib/providerApiFetch';
import { spSession } from '@/lib/spSession';
import { SalesAnalyticsChart } from '@/components/showroom/SalesAnalyticsChart';

const SALES_POLL_INTERVAL_MS = 20_000;

export default function ShowroomDashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [bookingAgg, setBookingAgg] = useState(null);
  const [spProfile, setSpProfile] = useState(null);
  const [salesAgg, setSalesAgg] = useState(null);
  const [groupBy, setGroupBy] = useState('month');
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);

  const fetchSales = useCallback(async (group) => {
    if (!spSession.hasSession()) return null;
    const g = group || 'month';
    const res = await providerFetch(
      `/service-providers/analytics/sales?groupBy=${encodeURIComponent(g)}`
    );
    if (res.unauthorized) return null;
    if (res.success && res.data) {
      setSalesAgg(res.data);
      setLastUpdatedAt(Date.now());
    }
    return res;
  }, []);

  const load = useCallback(async () => {
    if (!spSession.hasSession()) return;
    setLoading(true);
    try {
      const [profileRes, bookRes, meRes] = await Promise.all([
        providerFetch('/service-providers/stats'),
        providerFetch('/service-providers/bookings/statistics'),
        providerFetch('/service-providers/profile'),
        fetchSales(groupBy),
      ]);
      if (profileRes.unauthorized) return;
      if (!profileRes.success) {
        toast.error(profileRes.message || 'Failed to load dashboard');
      } else {
        setStats(profileRes.data);
      }
      if (bookRes.success && bookRes.data) {
        setBookingAgg(bookRes.data);
      }
      if (meRes.success && meRes.data) {
        setSpProfile(meRes.data);
        spSession.updateUser(meRes.data);
      }
    } catch (e) {
      toast.error('Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, [fetchSales, groupBy]);

  useEffect(() => {
    if (!spSession.hasSession()) {
      router.replace('/showroom/login');
      return;
    }
    load();
  }, [router, load]);

  useEffect(() => {
    if (!spSession.hasSession()) return undefined;
    if (typeof document === 'undefined') return undefined;

    const refresh = () => fetchSales(groupBy);
    refresh();

    const tick = () => {
      if (!document.hidden) refresh();
    };
    const intervalId = setInterval(tick, SALES_POLL_INTERVAL_MS);

    const onVisibility = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [groupBy, fetchSales]);

  if (!spSession.hasSession()) return null;

  const fleet = stats?.fleet;
  const finance = stats?.financial;
  const verificationStatus = stats?.verificationStatus;

  const cards = [
    {
      label: 'Total bookings',
      value: bookingAgg?.totalBookings ?? '—',
      icon: IoCalendarOutline,
      href: '/showroom/bookings',
    },
    {
      label: 'Active rentals',
      value: bookingAgg?.active ?? '—',
      icon: IoTrendingUpOutline,
      href: '/showroom/bookings?status=active',
    },
    {
      label: 'Fleet vehicles',
      value: fleet?.totalVehicles ?? '—',
      icon: IoCarSportOutline,
      href: '/showroom/fleet',
    },
    {
      label: 'Pending approvals',
      value: bookingAgg?.pending ?? '—',
      icon: IoCalendarOutline,
      href: '/showroom/bookings?status=pending',
    },
  ];

  return (
    <div className="bg-slate-50 min-h-[calc(100vh-4rem)]">
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <header className="mb-10">
          <h1 className="text-3xl font-bold text-slate-900">Showroom dashboard</h1>
          <p className="mt-2 text-slate-600 max-w-2xl">
            Operate bookings in line with the mobile app: confirm requests,{' '}
            <strong>start</strong> handover when pickup is ready,{' '}
            <strong>complete</strong> when the rental ends. Customers record pickup / return inspections in the SwiftDrive app.
          </p>
          {spProfile ? (
            <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm max-w-3xl">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Your account
              </h2>
              <p className="mt-2 text-lg font-semibold text-slate-900">
                {spProfile.companyName || '—'}
              </p>
              <div className="mt-3 grid gap-1 text-sm text-slate-700 sm:grid-cols-2">
                <p>
                  <span className="text-slate-500">Email:</span> {spProfile.email || '—'}
                </p>
                <p>
                  <span className="text-slate-500">Phone:</span>{' '}
                  {spProfile.phone?.primary ?? '—'}
                </p>
                <p className="sm:col-span-2">
                  <span className="text-slate-500">Address:</span>{' '}
                  {[
                    spProfile.businessAddress?.street,
                    spProfile.businessAddress?.city,
                    spProfile.businessAddress?.state,
                    spProfile.businessAddress?.country,
                    spProfile.businessAddress?.zipCode,
                  ]
                    .filter(Boolean)
                    .join(', ') || '—'}
                </p>
                {spProfile.ownerName ? (
                  <p className="sm:col-span-2">
                    <span className="text-slate-500">Owner:</span>{' '}
                    {[spProfile.ownerName.firstName, spProfile.ownerName.lastName]
                      .filter(Boolean)
                      .join(' ')}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
          {verificationStatus && verificationStatus !== 'verified' ? (
            <p className="mt-4 text-sm rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-amber-900">
              Verification: <strong>{verificationStatus}</strong>. Some actions may be limited until admin approval.
            </p>
          ) : null}
        </header>

        {loading ? (
          <div className="flex justify-center py-20">
            <div className="h-10 w-10 border-2 border-sky-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <>
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
              {cards.map(({ label, value, icon: Icon, href }) => (
                <Link
                  key={label}
                  href={href}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:border-sky-300 hover:shadow-md transition-all"
                >
                  <Icon className="text-sky-600 mb-3" size={28} />
                  <p className="text-sm text-slate-500">{label}</p>
                  <p className="text-3xl font-bold text-slate-900 mt-1">{value}</p>
                </Link>
              ))}
            </section>

            <div className="mb-10">
              <SalesAnalyticsChart
                series={salesAgg?.series}
                summary={salesAgg?.summary}
                range={salesAgg?.range}
                groupBy={groupBy}
                onGroupByChange={setGroupBy}
                loading={loading}
                lastUpdatedAt={lastUpdatedAt}
              />
            </div>

            <section className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-semibold text-slate-900 mb-4">Fleet & earnings snapshot</h2>
                <dl className="space-y-3 text-sm">
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-600">Listed vehicles</dt>
                    <dd className="font-medium">{fleet?.totalVehicles ?? '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-600">Active in marketplace</dt>
                    <dd className="font-medium">{fleet?.activeVehicles ?? '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-600">Total earnings</dt>
                    <dd className="font-medium">{formatMoney(finance?.totalEarnings || 0)}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-600">Pending payouts</dt>
                    <dd className="font-medium">{formatMoney(finance?.pendingPayouts || 0)}</dd>
                  </div>
                  {stats?.rating != null ? (
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-600">Rating</dt>
                      <dd className="font-medium">{String(stats.rating)}</dd>
                    </div>
                  ) : null}
                </dl>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-semibold text-slate-900 mb-4">Quick links</h2>
                <ul className="space-y-3">
                  <li>
                    <Link
                      href="/showroom/bookings"
                      className="text-sky-700 font-medium hover:underline"
                    >
                      Manage bookings →
                    </Link>
                  </li>
                  <li>
                    <Link href="/showroom/fleet" className="text-sky-700 font-medium hover:underline">
                      Fleet — add vehicles →
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/showroom/messages"
                      className="inline-flex items-center gap-2 text-sky-700 font-medium hover:underline"
                    >
                      <IoChatbubblesOutline size={18} /> Customer messages →
                    </Link>
                  </li>
                </ul>
                {bookingAgg ? (
                  <div className="mt-8 pt-6 border-t border-slate-100">
                    <p className="text-xs uppercase tracking-wide text-slate-500 mb-2">Statuses</p>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="px-2 py-1 rounded-full bg-slate-100">
                        Completed {bookingAgg.completed ?? 0}
                      </span>
                      <span className="px-2 py-1 rounded-full bg-blue-50 text-blue-900">
                        Confirmed {bookingAgg.confirmed ?? 0}
                      </span>
                      <span className="px-2 py-1 rounded-full bg-rose-50 text-rose-800">
                        Cancelled {bookingAgg.cancelled ?? 0}
                      </span>
                    </div>
                    <p className="mt-3 text-sm text-slate-600">
                      Completed revenue:{' '}
                      <strong>{formatMoney(bookingAgg.totalRevenue || 0)}</strong>
                    </p>
                  </div>
                ) : null}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
