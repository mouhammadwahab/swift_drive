'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { formatMoney } from '@/lib/formatCurrency';
import { providerDownloadPdf, providerFetch, providerOpenPdf } from '@/lib/providerApiFetch';
import { spSession } from '@/lib/spSession';

function normalizeBookingPayload(payload) {
  if (!payload || typeof payload !== 'object') return null;
  if (payload.booking) return payload.booking;
  return payload;
}

function formatCustomerAddress(c) {
  if (!c?.address) return null;
  const a = c.address;
  if (typeof a === 'string') return a.trim() || null;
  const parts = [a.street, a.city, a.state, a.zipCode, a.country].filter(
    (x) => x != null && String(x).trim() !== ''
  );
  return parts.length ? parts.join(', ') : null;
}

function rentalTypeLabel(rt) {
  if (rt === 'chauffeur' || rt === 'with_driver') return 'With driver (chauffeur)';
  return 'Self-drive (no driver)';
}

/** Prefer AI overlay URL when present (matches SwiftDrive backend + ai-fyp). */
function inspectionPhotoSrc(row, preferAnnotated) {
  if (!row || typeof row !== 'object') return null;
  if (preferAnnotated && row.annotatedUrl) return row.annotatedUrl;
  return row.url || null;
}

export default function ShowroomBookingDetailPage() {
  const params = useParams();
  const router = useRouter();
  const rawId = params?.id;
  const id = useMemo(() => {
    if (typeof rawId === 'string') return decodeURIComponent(rawId.trim());
    if (Array.isArray(rawId) && rawId[0]) return decodeURIComponent(String(rawId[0]).trim());
    return null;
  }, [rawId]);

  const [booking, setBooking] = useState(null);
  const [comparison, setComparison] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [busy, setBusy] = useState('');
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  /** Self-drive return photos — sent with PATCH .../complete (owner ends ride + AI). */
  const [returnPhotoFiles, setReturnPhotoFiles] = useState([]);
  /** Inspection gallery: show Cloudinary AI overlay when available, else original. */
  const [damagePhotoMode, setDamagePhotoMode] = useState('overlay');
  const returnPhotosInputRef = useRef(null);

  const loadComparison = useCallback(async (bookingId) => {
    if (!bookingId) return;
    const cmp = await providerFetch(`/damage/comparison/${bookingId}`);
    if (cmp.success && cmp.data != null) {
      setComparison(cmp.data);
    } else {
      setComparison(null);
    }
  }, []);

  const loadBooking = useCallback(async () => {
    if (!id || !spSession.hasSession()) return;
    setLoadError(null);

    const detail = await providerFetch(`/service-providers/bookings/${id}`);
    if (detail.unauthorized) return;

    if (detail.success) {
      const b = normalizeBookingPayload(detail.data);
      if (b && (b._id || b.bookingNumber)) {
        setBooking(b);
        await loadComparison(id);
        return;
      }
    }

    const listRes = await providerFetch(
      `/service-providers/bookings?limit=200&page=1`
    );
    if (listRes.unauthorized) return;

    if (listRes.success && Array.isArray(listRes.data)) {
      const found = listRes.data.find(
        (row) => row && String(row._id) === String(id)
      );
      if (found) {
        setBooking(found);
        toast.success('Loaded booking from list (detail API unavailable).');
        await loadComparison(id);
        return;
      }
    }

    const msg =
      detail.message ||
      listRes.message ||
      'Could not load booking. Restart the API server if you still see this.';
    setBooking(null);
    setLoadError(msg);
    toast.error(msg);
  }, [id, loadComparison]);

  useEffect(() => {
    if (!spSession.hasSession()) {
      router.replace('/showroom/login');
      return;
    }
    if (!id) {
      setLoading(false);
      setLoadError('Missing booking id in URL.');
      setBooking(null);
      return;
    }

    let cancelled = false;
    (async () => {
      setLoading(true);
      await loadBooking();
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [router, loadBooking, id]);

  const patchAction = async (path, body) => {
    if (!id) return;
    setBusy(path);
    try {
      const res = await providerFetch(`/service-providers/bookings/${id}${path}`, {
        method: 'PATCH',
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      if (res.unauthorized) return;
      if (!res.success) {
        const errDetail = res.data?.error;
        toast.error(
          errDetail ? `${res.message || 'Action failed'} — ${errDetail}` : res.message || 'Action failed'
        );
        return;
      }
      toast.success(res.message || 'Done');
      await loadBooking();
    } finally {
      setBusy('');
    }
  };

  const completeSelfDriveWithReturnPhotos = async () => {
    if (!id) return;
    if (!returnPhotoFiles.length) {
      toast.error('Choose at least one return photo before ending a self-drive rental.');
      return;
    }
    setBusy('complete-self');
    const t = toast.loading('Uploading return photos… please wait (AI is running).');
    try {
      const fd = new FormData();
      returnPhotoFiles.slice(0, 4).forEach((f) => {
        if (f instanceof File) fd.append('images', f);
      });
      const res = await providerFetch(`/service-providers/bookings/${id}/complete`, {
        method: 'PATCH',
        body: fd,
      });
      if (res.unauthorized) return;
      if (!res.success) {
        const errDetail = res.data?.error;
        toast.error(
          errDetail ? `${res.message || 'Action failed'} — ${errDetail}` : res.message || 'Action failed'
        );
        return;
      }
      toast.success(res.message || 'Return inspection saved. Renter can review the report.');
      setReturnPhotoFiles([]);
      await loadBooking();
      // Comparison can take a moment; refresh once more shortly after.
      setTimeout(() => loadComparison(id), 1500);
    } finally {
      toast.dismiss(t);
      setBusy('');
    }
  };

  if (!spSession.hasSession()) return null;

  if (loading) {
    return (
      <div className="flex justify-center py-24 bg-slate-50 min-h-[calc(100vh-4rem)]">
        <div className="h-10 w-10 border-2 border-sky-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (loadError || !booking) {
    return (
      <div className="bg-slate-50 min-h-[calc(100vh-4rem)] pb-16">
        <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <Link
            href="/showroom/bookings"
            className="text-sm font-medium text-sky-700 hover:underline mb-6 inline-block"
          >
            ← All bookings
          </Link>
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-950">
            <h1 className="text-lg font-semibold">Could not open booking</h1>
            <p className="mt-2 text-sm opacity-90">{loadError || 'Unknown error'}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  loadBooking().finally(() => setLoading(false));
                }}
                className="px-4 py-2 rounded-lg bg-rose-900 text-white text-sm font-medium"
              >
                Retry
              </button>
            </div>
            <p className="mt-4 text-xs opacity-80">
              If you recently updated the server, confirm it is running with{' '}
              <code className="bg-white/60 px-1 rounded">GET /api/service-providers/bookings/:id</code> enabled, then
              try again.
            </p>
          </div>
        </main>
      </div>
    );
  }

  const v = booking.vehicle;
  const c = booking.customer;
  const carLabel = v
    ? `${v.make || ''} ${v.model || ''} ${v.year ? `(${v.year})` : ''}`.trim()
    : 'Vehicle';
  const custName = c
    ? `${c.firstName || ''} ${c.lastName || ''}`.trim() || c.email
    : '—';
  const custAddress = formatCustomerAddress(c);
  const isChauffeur = booking.rentalType === 'chauffeur' || booking.rentalType === 'with_driver';
  const st = booking.status;

  const canConfirmReject = st === 'pending';
  const canStart = st === 'confirmed';
  const canCompleteRide = st === 'active' || st === 'overdue';

  return (
    <div className="bg-slate-50 min-h-[calc(100vh-4rem)] pb-16">
      <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Link
          href="/showroom/bookings"
          className="text-sm font-medium text-sky-700 hover:underline mb-6 inline-block"
        >
          ← All bookings
        </Link>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-wide text-slate-500">Booking</p>
              <h1 className="text-2xl font-bold text-slate-900">{carLabel}</h1>
              <p className="text-slate-600 mt-1">{booking.bookingNumber}</p>
              <p className="text-xs text-slate-400 mt-1 font-mono">{String(booking._id || id)}</p>
            </div>
            <span className="capitalize px-3 py-1 rounded-full text-sm font-semibold bg-slate-100 ring-1 ring-slate-200">
              {st}
            </span>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm border-t border-slate-100 pt-4">
            <div>
              <dt className="text-slate-500">Renter</dt>
              <dd className="font-medium text-slate-900">{custName}</dd>
              {c?.email ? <dd className="text-slate-600">{c.email}</dd> : null}
              {c?.phone ? <dd className="text-slate-600">{c.phone}</dd> : null}
            </div>
            <div>
              <dt className="text-slate-500">Rental type</dt>
              <dd className="font-medium text-slate-900">{rentalTypeLabel(booking.rentalType)}</dd>
            </div>
            {custAddress ? (
              <div className="sm:col-span-2">
                <dt className="text-slate-500">Renter address</dt>
                <dd className="text-slate-800">{custAddress}</dd>
              </div>
            ) : null}
            {!isChauffeur ? (
              <>
                <div>
                  <dt className="text-slate-500">CNIC / National ID</dt>
                  <dd className="font-mono text-slate-900 tracking-tight">
                    {c?.cnic?.trim() || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Driving licence No.</dt>
                  <dd className="font-mono text-slate-900 tracking-tight">
                    {c?.driverLicense?.number?.trim() || '—'}
                  </dd>
                </div>
              </>
            ) : null}
            <div>
              <dt className="text-slate-500">Total</dt>
              <dd className="font-semibold text-slate-900">
                {formatMoney(booking.pricing?.total, booking.pricing?.currency)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Pickup</dt>
              <dd className="text-slate-800">
                {booking.pickup?.location}
                <br />
                {booking.pickup?.date
                  ? new Date(booking.pickup.date).toLocaleString()
                  : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Return</dt>
              <dd className="text-slate-800">
                {booking.return?.location}
                <br />
                {booking.return?.date ? new Date(booking.return.date).toLocaleString() : '—'}
              </dd>
            </div>
          </dl>
        </div>

        {st === 'completed' &&
        booking.payment?.status === 'pending' &&
        booking.payment?.method === 'cash' ? (
          <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50/90 p-5 shadow-sm">
            <h2 className="text-base font-semibold text-amber-950">Cash settlement</h2>
            <p className="text-sm text-amber-900 mt-2">
              The renter chose to pay in cash after the ride. When you have received the full amount, confirm below.
            </p>
            <button
              type="button"
              disabled={!!busy}
              onClick={() => patchAction('/confirm-cash-payment')}
              className="mt-4 px-4 py-2 rounded-lg bg-amber-800 text-white text-sm font-medium hover:bg-amber-900 disabled:opacity-50"
            >
              {busy === '/confirm-cash-payment' ? '…' : 'Confirm cash received'}
            </button>
          </div>
        ) : null}

        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900 mb-3">Ride &amp; garage actions</h2>
          <p className="text-sm text-slate-600 mb-4">
            <strong>Start rental</strong> (confirmed → active) unlocks pickup with the SwiftDrive renter app.{' '}
            <strong>End rental</strong> for self-drive requires return photos here (AI compares to the renter&apos;s
            pre-trip photos). Chauffeur trips complete without inspection photos.
          </p>
          {st === 'awaiting_return_inspection' ? (
            <p className="text-xs text-amber-900 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 mb-4">
              Waiting for the renter to confirm return in the app. Comparison and damage data are already saved.
            </p>
          ) : null}
          {st === 'confirmed' ? (
            <p className="text-xs text-sky-800 bg-sky-50 border border-sky-100 rounded-lg px-3 py-2 mb-4">
              This booking is confirmed. Use <strong>Start rental</strong> below before an <strong>End rental</strong> button appears.
            </p>
          ) : null}

          <div className="flex flex-wrap gap-2">
            {canConfirmReject ? (
              <>
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => patchAction('/confirm')}
                  className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-50"
                >
                  {busy === '/confirm' ? '…' : 'Confirm booking'}
                </button>
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => setRejectOpen(true)}
                  className="px-4 py-2 rounded-lg border border-rose-300 text-rose-800 text-sm font-medium hover:bg-rose-50 disabled:opacity-50"
                >
                  Reject
                </button>
              </>
            ) : null}
            {canStart ? (
              <button
                type="button"
                disabled={!!busy}
                onClick={() => patchAction('/start')}
                className="px-4 py-2 rounded-lg bg-sky-600 text-white text-sm font-medium hover:bg-sky-700 disabled:opacity-50"
              >
                {busy === '/start' ? '…' : 'Start rental (begin ride)'}
              </button>
            ) : null}
            {canCompleteRide && isChauffeur ? (
              <button
                type="button"
                disabled={!!busy}
                onClick={() => patchAction('/complete')}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
              >
                {busy === '/complete' ? '…' : 'End rental / Complete ride'}
              </button>
            ) : null}
            {canCompleteRide && !isChauffeur ? (
              <button
                type="button"
                disabled={!!busy || !returnPhotoFiles.length}
                onClick={() => completeSelfDriveWithReturnPhotos()}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
              >
                {busy === 'complete-self'
                  ? 'Please wait… uploading & analyzing'
                  : 'End rental (upload return photos)'}
              </button>
            ) : null}
            {!canConfirmReject && !canStart && !canCompleteRide ? (
              <p className="text-sm text-slate-500">
                {st === 'completed'
                  ? 'This trip is completed. No showroom actions.'
                  : st === 'cancelled'
                    ? 'Booking cancelled.'
                    : st === 'awaiting_return_inspection'
                      ? 'Awaiting renter confirmation in the mobile app.'
                      : 'No actions for this status in the showroom.'}
              </p>
            ) : null}
          </div>
          {canCompleteRide && !isChauffeur ? (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
              <p className="text-sm font-medium text-slate-800 mb-2">Return photos (required: 1 to 4)</p>
              <p className="text-xs text-slate-600 mb-3">
                Select one or more images (field <code className="text-xs bg-white px-1 rounded">images</code> on the
                API). These run through the same AI pipeline as the renter&apos;s pre-trip photos. Upload 1 to 4 images.
              </p>
              {/*
                Picker reliability: overlay/opacity-0 inputs fail in several browsers. Use a normal
                button + ref.click() on an input that is NOT display:none (tiny fixed box, low opacity).
              */}
              <input
                ref={returnPhotosInputRef}
                type="file"
                accept="image/*"
                multiple
                disabled={!!busy}
                aria-hidden
                tabIndex={-1}
                className="fixed z-0 h-[1px] w-[1px] opacity-[0.01]"
                style={{ top: 0, left: 0 }}
                onChange={(e) => {
                  const selected = Array.from(e.target.files || []);
                  if (selected.length > 4) {
                    toast.error('Only 4 return photos are allowed. First 4 were selected.');
                  }
                  setReturnPhotoFiles(selected.slice(0, 4));
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={!!busy}
                aria-label="Choose return photos"
                className="inline-flex items-center rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                onClick={() => {
                  const el = returnPhotosInputRef.current;
                  if (!el || el.disabled) return;
                  void (async () => {
                    try {
                      if (typeof el.showPicker === 'function') {
                        await el.showPicker();
                        return;
                      }
                    } catch {
                      /* e.g. NotAllowedError — try legacy path */
                    }
                    el.click();
                  })();
                }}
              >
                Choose files
              </button>
              {returnPhotoFiles.length > 0 ? (
                <p className="text-xs text-slate-500 mt-2">{returnPhotoFiles.length} file(s) selected</p>
              ) : (
                <p className="text-xs text-slate-500 mt-2">No files selected</p>
              )}
            </div>
          ) : null}
        </section>

        {rejectOpen ? (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl">
              <h3 className="font-semibold text-slate-900">Reject booking</h3>
              <textarea
                className="mt-3 w-full border border-slate-300 rounded-lg p-3 text-sm min-h-[100px]"
                placeholder="Reason (optional)"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
              />
              <div className="flex justify-end gap-2 mt-4">
                <button
                  type="button"
                  className="px-3 py-2 text-sm text-slate-700"
                  onClick={() => setRejectOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!!busy}
                  className="px-4 py-2 rounded-lg bg-rose-600 text-white text-sm font-medium"
                  onClick={async () => {
                    await patchAction('/reject', { reason: rejectReason || undefined });
                    setRejectOpen(false);
                    setRejectReason('');
                  }}
                >
                  Reject booking
                </button>
              </div>
            </div>
          </div>
        ) : null}

        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
          <h2 className="text-lg font-semibold text-slate-900">Damage report (AI)</h2>
          {isChauffeur ? (
            <p className="text-sm text-slate-600">Chauffeur rentals do not use the AI inspection workflow.</p>
          ) : (
            <p className="text-sm text-slate-600">
              Pre-trip photos are captured by the renter in the SwiftDrive app. Return photos and AI comparison are
              saved when you use <strong>End rental (upload return photos)</strong> above.
            </p>
          )}

          {(() => {
            const preferAnnotated = damagePhotoMode === 'overlay';
            const preRows =
              (Array.isArray(comparison?.preInspectionImages) && comparison.preInspectionImages.length > 0
                ? comparison.preInspectionImages
                : null) ||
              booking?.inspection?.preRental?.images ||
              [];
            const postRows =
              (Array.isArray(comparison?.postInspectionImages) && comparison.postInspectionImages.length > 0
                ? comparison.postInspectionImages
                : null) ||
              booking?.inspection?.postRental?.images ||
              [];
            const hasAny = preRows.length > 0 || postRows.length > 0;
            if (!hasAny || isChauffeur) return null;
            return (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <span className="text-xs font-semibold text-slate-600">Inspection photos</span>
                  <div className="flex rounded-lg border border-slate-200 overflow-hidden text-xs">
                    <button
                      type="button"
                      className={`px-3 py-1.5 font-medium ${
                        preferAnnotated ? 'bg-sky-600 text-white' : 'bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                      onClick={() => setDamagePhotoMode('overlay')}
                    >
                      AI overlay
                    </button>
                    <button
                      type="button"
                      className={`px-3 py-1.5 font-medium ${
                        !preferAnnotated ? 'bg-sky-600 text-white' : 'bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                      onClick={() => setDamagePhotoMode('original')}
                    >
                      Original
                    </button>
                  </div>
                </div>
                {preRows.length > 0 ? (
                  <div className="mb-4">
                    <p className="text-xs font-semibold text-slate-600 mb-2">Pre-rental</p>
                    <div className="flex flex-wrap gap-2">
                      {preRows.map((img, idx) => {
                        const src = inspectionPhotoSrc(img, preferAnnotated);
                        if (!src) return null;
                        return (
                          <img
                            key={`pre-${idx}`}
                            src={src}
                            alt=""
                            className="h-28 w-auto max-w-[200px] rounded-lg object-cover border border-slate-200 bg-white"
                          />
                        );
                      })}
                    </div>
                  </div>
                ) : null}
                {postRows.length > 0 ? (
                  <div>
                    <p className="text-xs font-semibold text-slate-600 mb-2">Post-rental</p>
                    <div className="flex flex-wrap gap-2">
                      {postRows.map((img, idx) => {
                        const src = inspectionPhotoSrc(img, preferAnnotated);
                        if (!src) return null;
                        return (
                          <img
                            key={`post-${idx}`}
                            src={src}
                            alt=""
                            className="h-28 w-auto max-w-[200px] rounded-lg object-cover border border-slate-200 bg-white"
                          />
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })()}

          {comparison ? (
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 text-sm">
              <p className="font-medium text-slate-800 mb-2">Comparison summary</p>
              {booking?.damageDetection?.humanReadableSummary ? (
                <p className="text-sm text-slate-700 mb-2">{booking.damageDetection.humanReadableSummary}</p>
              ) : null}
              {Array.isArray(booking?.damageDetection?.humanReadableDamages) &&
              booking.damageDetection.humanReadableDamages.length > 0 ? (
                <ul className="list-disc pl-5 text-sm text-slate-700 space-y-1 mb-2">
                  {booking.damageDetection.humanReadableDamages.map((line, idx) => (
                    <li key={idx}>{line}</li>
                  ))}
                </ul>
              ) : null}
              <pre className="text-xs overflow-x-auto whitespace-pre-wrap text-slate-700 max-h-48">
                {JSON.stringify(comparison, null, 2)}
              </pre>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!!busy || !id}
              onClick={async () => {
                if (!id) return;
                setBusy('pdf-download');
                try {
                  await providerDownloadPdf(
                    `/damage/report/${id}`,
                    `damage-report-${id}.pdf`
                  );
                  toast.success('Damage report PDF downloaded.');
                } catch (e) {
                  toast.error(e?.message || 'Could not download PDF.');
                } finally {
                  setBusy('');
                }
              }}
              className="inline-flex items-center rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
            >
              {busy === 'pdf-download' ? 'Downloading…' : 'Download damage report PDF'}
            </button>
            <button
              type="button"
              disabled={!!busy || !id}
              onClick={() => providerOpenPdf(`/damage/report/${id}`)}
              className="text-sm font-medium text-sky-700 hover:underline disabled:opacity-50"
            >
              Open PDF in new tab
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
