'use client';

import { useCallback, useEffect, useMemo, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { loadStripe } from '@stripe/stripe-js';
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { Navbar } from '@/components/Navbar';
import { bookingAPI, paymentAPI } from '@/lib/apiClient';
import { formatMoney } from '@/lib/formatCurrency';
import toast from 'react-hot-toast';

function toIsoDate(d) {
  if (!d) return '';
  const x = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(x.getTime())) return '';
  return x.toISOString().slice(0, 10);
}

function PaymentStep({ publishableKey, bookingId, onPaid }) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!stripe || !elements) return;
    setBusy(true);
    try {
      const { error, paymentIntent } = await stripe.confirmPayment({
        elements,
        confirmParams: {
          return_url: `${window.location.origin}/bookings`,
        },
        redirect: 'if_required',
      });
      if (error) {
        toast.error(error.message || 'Payment failed');
        return;
      }
      if (paymentIntent && (paymentIntent.status === 'succeeded' || paymentIntent.status === 'processing')) {
        toast.success('Payment successful');
        onPaid(bookingId);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <PaymentElement />
      <button
        type="submit"
        disabled={!stripe || busy}
        className="w-full rounded-xl bg-slate-900 text-white py-3 font-semibold disabled:opacity-50"
      >
        {busy ? 'Processing…' : 'Pay now'}
      </button>
      {publishableKey?.includes('pk_test') && (
        <p className="text-xs text-slate-500">Test mode: use Stripe test cards (e.g. 4242…).</p>
      )}
    </form>
  );
}

function BookCheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const vehicleId = searchParams.get('vehicleId');

  const [vehicle, setVehicle] = useState(null);
  const [quote, setQuote] = useState(null);
  const [loadErr, setLoadErr] = useState('');

  const [startDate, setStartDate] = useState(() => toIsoDate(new Date()));
  const [endDate, setEndDate] = useState(() => {
    const t = new Date();
    t.setDate(t.getDate() + 3);
    return toIsoDate(t);
  });
  const [rentType, setRentType] = useState('self_drive');
  const [pickupTime, setPickupTime] = useState('10:00');
  const [returnTime, setReturnTime] = useState('10:00');
  const [specialRequests, setSpecialRequests] = useState('');

  const [step, setStep] = useState('form'); // form | pay
  const [bookingId, setBookingId] = useState(null);
  const [clientSecret, setClientSecret] = useState(null);
  const [publishableKey, setPublishableKey] = useState(
    typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || '' : ''
  );

  const fetchQuote = useCallback(async () => {
    if (!vehicleId || !startDate || !endDate) return;
    try {
      const res = await fetch('/api/bookings/check-availability', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vehicleId, startDate, endDate }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setQuote(null);
        return;
      }
      setQuote(json.data);
    } catch {
      setQuote(null);
    }
  }, [vehicleId, startDate, endDate]);

  useEffect(() => {
    if (!vehicleId) {
      setLoadErr('Missing vehicle');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/marketplace/vehicles/${vehicleId}`);
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.message || 'Vehicle not found');
        }
        if (!cancelled) {
          setVehicle(json.data?.vehicle || null);
          setLoadErr('');
        }
      } catch (e) {
        if (!cancelled) setLoadErr(e.message || 'Failed to load vehicle');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [vehicleId]);

  useEffect(() => {
    fetchQuote();
  }, [fetchQuote]);

  const stripePromise = useMemo(() => {
    const pk = publishableKey || process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
    return pk ? loadStripe(pk) : null;
  }, [publishableKey]);

  const handleCreateBooking = async (e) => {
    e.preventDefault();
    if (!vehicleId) return;
    const body = {
      vehicleId,
      startDate,
      endDate,
      rentType,
      pickupTime,
      returnTime,
      specialRequests: specialRequests.trim() || undefined,
    };
    const res = await bookingAPI.createBooking(body);
    if (!res.success) {
      toast.error(res.message || 'Could not create booking');
      return;
    }
    const paymentDoc = res.data?.payment;
    const booking = res.data?.booking;
    const payId = paymentDoc?._id || paymentDoc?.id;
    if (!payId) {
      toast.error('No payment record returned');
      return;
    }
    setBookingId(booking?._id || booking?.id || null);

    const intentRes = await paymentAPI.createIntent(payId);
    if (!intentRes.success || !intentRes.data?.clientSecret) {
      toast.error(intentRes.message || 'Could not start payment');
      return;
    }
    setClientSecret(intentRes.data.clientSecret);
    if (intentRes.data.publishableKey) {
      setPublishableKey(intentRes.data.publishableKey);
    }
    setStep('pay');
    toast.success('Booking created — complete payment below');
  };

  const onPaid = (id) => {
    if (id) router.push(`/bookings/${id}`);
    else router.push('/bookings');
  };

  if (!vehicleId) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center text-slate-600">
        <p>Invalid link.</p>
        <Link href="/vehicles/browse" className="text-blue-600 underline mt-2 inline-block">
          Browse vehicles
        </Link>
      </div>
    );
  }

  if (loadErr) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <p className="text-red-600">{loadErr}</p>
        <Link href="/vehicles/browse" className="text-blue-600 underline mt-4 inline-block">
          Back to browse
        </Link>
      </div>
    );
  }

  if (!vehicle) {
    return (
      <div className="flex justify-center py-24">
        <div className="animate-spin rounded-full h-10 w-10 border-2 border-slate-300 border-t-slate-800" />
      </div>
    );
  }

  const currency = vehicle.pricing?.currency || 'PKR';
  const vLabel = `${vehicle.make || ''} ${vehicle.model || ''} ${vehicle.year || ''}`.trim();

  return (
    <div className="max-w-2xl mx-auto px-4 py-10">
      <h1 className="text-2xl font-bold text-slate-900 mb-2">Complete booking</h1>
      <p className="text-slate-600 mb-8">{vLabel}</p>

      {step === 'form' && (
        <form onSubmit={handleCreateBooking} className="space-y-6 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm font-medium text-slate-700">
              Start date
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              End date
              <input
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-slate-700">Rental type</legend>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="rentType"
                checked={rentType === 'self_drive'}
                onChange={() => setRentType('self_drive')}
              />
              <span>Self drive</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="rentType"
                checked={rentType === 'with_driver'}
                onChange={() => setRentType('with_driver')}
                disabled={vehicle.acceptsDriver !== true}
              />
              <span>With driver {vehicle.acceptsDriver !== true ? '(not available)' : ''}</span>
            </label>
          </fieldset>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm font-medium text-slate-700">
              Pickup time
              <input
                type="time"
                value={pickupTime}
                onChange={(e) => setPickupTime(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Return time
              <input
                type="time"
                value={returnTime}
                onChange={(e) => setReturnTime(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
          </div>

          <label className="block text-sm font-medium text-slate-700">
            Special requests (optional)
            <textarea
              value={specialRequests}
              onChange={(e) => setSpecialRequests(e.target.value)}
              rows={2}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>

          {quote?.pricing && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-sm">
              <p className="font-semibold text-slate-800 mb-2">Estimated total</p>
              <p className="text-lg font-bold text-slate-900">
                {formatMoney(quote.pricing.total, quote.pricing.currency || currency)}
              </p>
              {!quote.available && (
                <p className="text-amber-700 mt-2">These dates are not available — adjust dates to continue.</p>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={quote && quote.available === false}
            className="w-full rounded-xl bg-slate-900 text-white py-3 font-semibold disabled:opacity-50"
          >
            Continue to payment
          </button>
        </form>
      )}

      {step === 'pay' && clientSecret && stripePromise && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">Payment</h2>
          <Elements stripe={stripePromise} options={{ clientSecret }}>
            <PaymentStep publishableKey={publishableKey} bookingId={bookingId} onPaid={onPaid} />
          </Elements>
          <button
            type="button"
            onClick={() => setStep('form')}
            className="text-sm text-slate-600 underline"
          >
            ← Back
          </button>
        </div>
      )}

      {step === 'pay' && (!clientSecret || !stripePromise) && (
        <p className="text-red-600">Could not initialize Stripe. Check server STRIPE_* keys.</p>
      )}
    </div>
  );
}

export default function CreateBookingPage() {
  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-slate-50/80">
        <Navbar />
        <Suspense
          fallback={
            <div className="flex justify-center py-24">
              <div className="animate-spin rounded-full h-10 w-10 border-2 border-slate-300 border-t-slate-800" />
            </div>
          }
        >
          <BookCheckoutContent />
        </Suspense>
      </div>
    </ProtectedRoute>
  );
}
