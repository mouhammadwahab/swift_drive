'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuthStore } from '@/store/authStore';
import { useBookingStore } from '@/store/bookingStore';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { Navbar } from '@/components/Navbar';
import { InspectionForm } from '@/components/InspectionForm';
import { formatMoney } from '@/lib/formatCurrency';
import { analyticsAPI } from '@/lib/apiClient';
import {
  IoDocumentText,
  IoImage,
  IoCheckmarkCircle,
  IoCloseCircle,
  IoTimeOutline,
  IoCarSport,
  IoCalendarOutline,
  IoChevronForward,
  IoClipboardOutline,
  IoPersonOutline,
} from 'react-icons/io5';

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export default function DashboardPage() {
  const { user, fetchUserProfile } = useAuthStore();
  const { bookings, getBookings, getBooking, loading: bookingLoading } = useBookingStore();

  const [selectedBooking, setSelectedBooking] = useState(null);
  const [showInspectionForm, setShowInspectionForm] = useState(null);
  const [spending, setSpending] = useState(null);

  useEffect(() => {
    const loadData = async () => {
      const profileResult = await fetchUserProfile();
      if (profileResult.success) {
        const [bookingsResult, spendRes] = await Promise.all([
          getBookings(),
          analyticsAPI.getSpending({ groupBy: 'month' }),
        ]);
        if (spendRes.success && spendRes.data) {
          setSpending(spendRes.data);
        }
        if (bookingsResult.success && bookingsResult.data.length > 0) {
          setSelectedBooking(bookingsResult.data[0]);
        }
      }
    };

    loadData();
  }, []);

  const handleSelectBooking = async (booking) => {
    setSelectedBooking(booking);
    await getBooking(booking._id);
  };

  const stats = useMemo(() => {
    const today = startOfDay(new Date());
    let total = 0;
    let active = 0;
    let upcoming = 0;
    let completed = 0;
    let needsInspection = 0;

    for (const b of bookings) {
      total += 1;
      const st = b.status;
      if (st === 'active') active += 1;
      if (st === 'completed') completed += 1;

      const start = b.startDate ? startOfDay(b.startDate) : null;
      const isUpcomingType = st === 'pending' || st === 'confirmed';
      if (isUpcomingType && start && start >= today) upcoming += 1;

      if (st === 'confirmed' && !b.preRentalInspection) needsInspection += 1;
      if (st === 'active' && b.preRentalInspection && !b.postRentalInspection) needsInspection += 1;
    }

    return { total, active, upcoming, completed, needsInspection };
  }, [bookings]);

  const dateLabel = useMemo(
    () =>
      new Intl.DateTimeFormat(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }).format(new Date()),
    []
  );

  const getStatusBadge = (status) => {
    const statusConfig = {
      pending: { bg: 'bg-amber-100', text: 'text-amber-900', icon: IoTimeOutline, ring: 'ring-amber-200/80' },
      confirmed: { bg: 'bg-sky-100', text: 'text-sky-900', icon: IoCheckmarkCircle, ring: 'ring-sky-200/80' },
      active: { bg: 'bg-emerald-100', text: 'text-emerald-900', icon: IoCheckmarkCircle, ring: 'ring-emerald-200/80' },
      completed: { bg: 'bg-slate-100', text: 'text-slate-800', icon: IoCheckmarkCircle, ring: 'ring-slate-200/80' },
      cancelled: { bg: 'bg-rose-100', text: 'text-rose-900', icon: IoCloseCircle, ring: 'ring-rose-200/80' },
    };

    const config = statusConfig[status] || statusConfig.pending;
    const Icon = config.icon;

    return (
      <div
        className={`inline-flex items-center gap-1.5 ${config.bg} ${config.text} px-2.5 py-1 rounded-full text-xs font-semibold ring-1 ${config.ring}`}
      >
        <Icon size={14} className="shrink-0" />
        <span className="capitalize">{status}</span>
      </div>
    );
  };

  const kpiCards = [
    { label: 'Total bookings', value: stats.total, accent: 'from-slate-700 to-slate-900' },
    { label: 'Active', value: stats.active, accent: 'from-emerald-600 to-teal-700' },
    { label: 'Upcoming', value: stats.upcoming, accent: 'from-sky-600 to-blue-700' },
    { label: 'Completed', value: stats.completed, accent: 'from-violet-600 to-indigo-700' },
    { label: 'Inspections due', value: stats.needsInspection, accent: 'from-amber-600 to-orange-700' },
  ];

  const quickLinks = [
    { href: '/bookings', label: 'Bookings', sub: 'View all trips', icon: IoCalendarOutline },
    { href: '/inspections', label: 'Inspections', sub: 'Photos & reports', icon: IoClipboardOutline },
    { href: '/vehicles/browse', label: 'Browse rentals', sub: 'Marketplace', icon: IoCarSport },
    { href: '/profile', label: 'Edit profile', sub: 'Name, phone & address', icon: IoPersonOutline },
  ];

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-slate-50 text-slate-900">
        <Navbar />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
          <header className="mb-8 lg:mb-10">
            <p className="text-sm font-medium text-slate-500 mb-1">{dateLabel}</p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
              Hello{user?.firstName ? `, ${user.firstName}` : ''}
            </h1>
            <p className="mt-2 text-slate-600 max-w-2xl">
              {stats.total === 0
                ? 'No bookings yet. When you book a vehicle, it will show up here.'
                : `${stats.total} booking${stats.total === 1 ? '' : 's'} on your account.`}
            </p>
            <Link
              href="/profile"
              className="inline-flex mt-4 items-center gap-2 text-sm font-semibold text-sky-700 hover:text-sky-800"
            >
              <IoPersonOutline size={18} />
              Edit your profile (name, phone, address)
            </Link>
          </header>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 mb-8">
            {kpiCards.map((card) => (
              <div
                key={card.label}
                className="relative overflow-hidden rounded-2xl bg-white border border-slate-200/90 shadow-sm p-4 sm:p-5"
              >
                <div
                  className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${card.accent} opacity-90`}
                  aria-hidden
                />
                <p className="text-xs sm:text-sm font-medium text-slate-500 mb-1">{card.label}</p>
                <p className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">{card.value}</p>
              </div>
            ))}
          </div>

          {spending?.summary ? (
            <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">Payments & spending</h2>
              <p className="text-sm text-slate-500 mt-1">
                Totals from completed payments (last 30 days by default — same range as API query).
              </p>
              <dl className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-4">
                  <dt className="text-slate-500 font-medium">Completed payments</dt>
                  <dd className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                    {spending.summary.paymentsCount ?? 0}
                  </dd>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-4">
                  <dt className="text-slate-500 font-medium">Total paid</dt>
                  <dd className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                    {formatMoney(spending.summary.grossCollected ?? 0)}
                  </dd>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-4">
                  <dt className="text-slate-500 font-medium">Rental portion</dt>
                  <dd className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                    {formatMoney(spending.summary.rentalRevenue ?? 0)}
                  </dd>
                </div>
              </dl>
              {Array.isArray(spending.series) && spending.series.length > 0 ? (
                <p className="text-xs text-slate-500 mt-4">
                  Trend: {spending.series.length} period(s) in selected range (grouped by month).
                </p>
              ) : null}
            </section>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-10">
            {quickLinks.map((q) => {
              const Icon = q.icon;
              return (
                <Link
                  key={q.href}
                  href={q.href}
                  className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:border-sky-300 hover:shadow-md transition-all"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 group-hover:bg-sky-100 group-hover:text-sky-700 transition-colors">
                    <Icon size={22} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="font-semibold text-slate-900 flex items-center gap-1">
                      {q.label}
                      <IoChevronForward className="opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-sky-600" size={16} />
                    </span>
                    <span className="text-sm text-slate-500 block">{q.sub}</span>
                  </span>
                </Link>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
            <div className="lg:col-span-1">
              <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/80">
                  <h2 className="text-lg font-bold text-slate-900">Your bookings</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Select a trip for details</p>
                </div>
                <div className="p-3">
                  {bookingLoading ? (
                    <div className="flex justify-center py-12">
                      <div className="h-9 w-9 animate-spin rounded-full border-2 border-sky-600 border-t-transparent" />
                    </div>
                  ) : bookings.length === 0 ? (
                    <p className="text-slate-500 text-center py-10 text-sm">No bookings yet</p>
                  ) : (
                    <ul className="space-y-2 max-h-[28rem] overflow-y-auto pr-1">
                      {bookings.map((booking) => {
                        const selected = selectedBooking?._id === booking._id;
                        return (
                          <li key={booking._id}>
                            <button
                              type="button"
                              onClick={() => handleSelectBooking(booking)}
                              className={`w-full text-left rounded-xl border-2 px-4 py-3 transition ${
                                selected
                                  ? 'border-sky-500 bg-sky-50/90 shadow-sm'
                                  : 'border-transparent bg-slate-50 hover:bg-slate-100'
                              }`}
                            >
                              <div className="flex items-center gap-2 mb-1.5">
                                <IoCarSport size={16} className="text-slate-500 shrink-0" />
                                <span className="font-semibold text-slate-900 truncate">
                                  {booking.vehicle?.make} {booking.vehicle?.model}
                                </span>
                              </div>
                              <div className="text-xs text-slate-600 mb-2">
                                {new Date(booking.startDate).toLocaleDateString()} –{' '}
                                {new Date(booking.endDate).toLocaleDateString()}
                              </div>
                              {getStatusBadge(booking.status)}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            </div>

            <div className="lg:col-span-2 space-y-6">
              {selectedBooking ? (
                <>
                  <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-6 sm:p-8">
                    <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
                      <div>
                        <h2 className="text-xl font-bold text-slate-900">Booking details</h2>
                        <p className="text-sm text-slate-500 mt-1">
                          {selectedBooking.bookingNumber ? `#${selectedBooking.bookingNumber}` : ''}
                        </p>
                      </div>
                      {getStatusBadge(selectedBooking.status)}
                    </div>

                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-5">
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Vehicle</dt>
                        <dd className="mt-1 text-base font-semibold text-slate-900">
                          {selectedBooking.vehicle?.make} {selectedBooking.vehicle?.model}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Status</dt>
                        <dd className="mt-1">{getStatusBadge(selectedBooking.status)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Start</dt>
                        <dd className="mt-1 text-slate-800">
                          {new Date(selectedBooking.startDate).toLocaleString()}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">End</dt>
                        <dd className="mt-1 text-slate-800">
                          {new Date(selectedBooking.endDate).toLocaleString()}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total</dt>
                        <dd className="mt-1 text-lg font-bold text-slate-900">
                          {formatMoney(
                            selectedBooking.totalPrice,
                            selectedBooking.currency || 'PKR'
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Location</dt>
                        <dd className="mt-1 text-slate-800">
                          {[selectedBooking.vehicle?.location?.city, selectedBooking.vehicle?.location?.country]
                            .filter(Boolean)
                            .join(', ') || '—'}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    {selectedBooking.preRentalInspection && (
                      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-6">
                        <div className="flex items-center gap-2 mb-4">
                          <IoImage size={22} className="text-sky-600" />
                          <h3 className="text-base font-bold text-slate-900">Pre-rental images</h3>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {selectedBooking.preRentalInspection.images?.slice(0, 4).map((img, idx) => (
                            <a
                              key={idx}
                              href={img}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="relative group overflow-hidden rounded-xl aspect-video bg-slate-100"
                            >
                              <img
                                src={img}
                                alt={`Pre-rental ${idx + 1}`}
                                className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                              />
                              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition" />
                            </a>
                          ))}
                        </div>
                        {selectedBooking.preRentalInspection.images?.length > 4 && (
                          <p className="text-xs text-slate-500 mt-3">
                            +{selectedBooking.preRentalInspection.images.length - 4} more
                          </p>
                        )}
                      </div>
                    )}

                    {selectedBooking.postRentalInspection && (
                      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm p-6">
                        <div className="flex items-center gap-2 mb-4">
                          <IoImage size={22} className="text-emerald-600" />
                          <h3 className="text-base font-bold text-slate-900">Post-rental images</h3>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {selectedBooking.postRentalInspection.images?.slice(0, 4).map((img, idx) => (
                            <a
                              key={idx}
                              href={img}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="relative group overflow-hidden rounded-xl aspect-video bg-slate-100"
                            >
                              <img
                                src={img}
                                alt={`Post-rental ${idx + 1}`}
                                className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                              />
                              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition" />
                            </a>
                          ))}
                        </div>
                        {selectedBooking.postRentalInspection.images?.length > 4 && (
                          <p className="text-xs text-slate-500 mt-3">
                            +{selectedBooking.postRentalInspection.images.length - 4} more
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {!selectedBooking.preRentalInspection && selectedBooking.status === 'confirmed' && (
                    <InspectionForm bookingId={selectedBooking._id} type="pre-rental" />
                  )}

                  {selectedBooking.preRentalInspection &&
                    !selectedBooking.postRentalInspection &&
                    selectedBooking.status === 'active' && (
                      <InspectionForm bookingId={selectedBooking._id} type="post-rental" />
                    )}
                </>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-12 sm:p-16 text-center">
                  <IoDocumentText size={48} className="mx-auto text-slate-300 mb-4" />
                  <p className="text-slate-600 font-medium">Select a booking</p>
                  <p className="text-sm text-slate-500 mt-1">Choose a trip from the list to see details and inspections.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </ProtectedRoute>
  );
}
