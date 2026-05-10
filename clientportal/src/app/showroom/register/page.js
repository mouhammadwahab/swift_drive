'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { spSession } from '@/lib/spSession';
import { BrandLogo } from '@/components/BrandLogo';
import {
  validateEmail,
  validateSignupPassword,
  validatePersonName,
  validateCompanyName,
  validatePhoneDigits,
  validateRequiredTrimmed,
} from '@/lib/authValidation';

export default function ShowroomRegisterPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [form, setForm] = useState({
    companyName: '',
    businessType: 'rental_agency',
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    phone: '',
    street: '',
    city: '',
    state: '',
    country: 'Pakistan',
    zipCode: '',
    businessLicenseNumber: '',
    taxId: '',
  });

  useEffect(() => {
    if (spSession.hasSession()) router.replace('/showroom/dashboard');
  }, [router]);

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
    if (fieldErrors[name]) setFieldErrors((err) => ({ ...err, [name]: '' }));
  };

  const validateForm = () => {
    const err = {};
    const co = validateCompanyName(form.companyName);
    if (co) err.companyName = co;
    const fn = validatePersonName(form.firstName, 'First name');
    if (fn) err.firstName = fn;
    const ln = validatePersonName(form.lastName, 'Last name');
    if (ln) err.lastName = ln;
    const em = validateEmail(form.email);
    if (em) err.email = em;
    const pw = validateSignupPassword(form.password);
    if (pw) err.password = pw;
    const digits = form.phone.replace(/\D/g, '');
    const ph = validatePhoneDigits(digits);
    if (ph) err.phone = ph;
    const st = validateRequiredTrimmed(form.street, 'Street address');
    if (st) err.street = st;
    else if (form.street.trim().length < 3) err.street = 'Enter a full street address';
    const ci = validateRequiredTrimmed(form.city, 'City');
    if (ci) err.city = ci;
    const lic = validateRequiredTrimmed(form.businessLicenseNumber, 'Business license number');
    if (lic) err.businessLicenseNumber = lic;
    const tax = validateRequiredTrimmed(form.taxId, 'Tax ID');
    if (tax) err.taxId = tax;
    const country = validateRequiredTrimmed(form.country, 'Country');
    if (country) err.country = country;
    const z = form.zipCode?.trim();
    if (z && (z.length < 3 || z.length > 16)) {
      err.zipCode = z.length < 3 ? 'ZIP/postal looks too short' : 'ZIP/postal is too long';
    }
    setFieldErrors(err);
    return Object.keys(err).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) {
      toast.error('Please fix the highlighted fields.');
      return;
    }
    setLoading(true);
    try {
      const digits = form.phone.replace(/\D/g, '').slice(0, 15);
      const body = {
        companyName: form.companyName.trim(),
        businessType: form.businessType,
        ownerName: { firstName: form.firstName.trim(), lastName: form.lastName.trim() },
        email: form.email.trim(),
        password: form.password,
        phone: { primary: digits },
        businessAddress: {
          street: form.street.trim(),
          city: form.city.trim(),
          state: form.state?.trim() || undefined,
          country: form.country.trim(),
          zipCode: form.zipCode?.trim() || undefined,
        },
        registration: {
          businessLicenseNumber: form.businessLicenseNumber.trim(),
          taxId: form.taxId.trim(),
        },
      };

      const res = await fetch('/api/service-providers/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.message || 'Registration failed');
      }
      const token = json.data?.accessToken || json.data?.token;
      const user = json.data?.user;
      if (token) spSession.setSession(token, user);
      toast.success(json.message || 'Account created');
      router.push('/showroom/dashboard');
    } catch (err) {
      toast.error(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const inClass = (name, wide = true) =>
    `${wide ? 'w-full ' : ''}rounded-lg bg-slate-800 border px-3 py-2 text-white ${
      fieldErrors[name] ? 'border-rose-500' : 'border-slate-700'
    }`;

  return (
    <div className="min-h-screen bg-slate-950 py-12 px-4">
      <div className="max-w-xl mx-auto rounded-2xl bg-slate-900 border border-slate-800 p-8 shadow-xl">
        <div className="flex justify-center mb-6">
          <BrandLogo variant="light" size="auth" priority />
        </div>
        <h1 className="text-2xl font-bold text-white mb-1 text-center">Register showroom</h1>
        <p className="text-slate-400 text-sm mb-6">
          Admin must verify your business before listings appear in the mobile app.
        </p>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <input
              name="companyName"
              placeholder="Company name"
              autoComplete="organization"
              value={form.companyName}
              onChange={onChange}
              className={inClass('companyName')}
            />
            {fieldErrors.companyName ? (
              <p className="mt-1 text-xs text-rose-400">{fieldErrors.companyName}</p>
            ) : null}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <input
                name="firstName"
                placeholder="Owner first name"
                autoComplete="given-name"
                value={form.firstName}
                onChange={onChange}
                className={inClass('firstName', false)}
              />
              {fieldErrors.firstName ? (
                <p className="mt-1 text-xs text-rose-400">{fieldErrors.firstName}</p>
              ) : null}
            </div>
            <div>
              <input
                name="lastName"
                placeholder="Owner last name"
                autoComplete="family-name"
                value={form.lastName}
                onChange={onChange}
                className={inClass('lastName', false)}
              />
              {fieldErrors.lastName ? (
                <p className="mt-1 text-xs text-rose-400">{fieldErrors.lastName}</p>
              ) : null}
            </div>
          </div>
          <div>
            <input
              name="email"
              type="email"
              placeholder="Email"
              autoComplete="email"
              value={form.email}
              onChange={onChange}
              className={inClass('email')}
            />
            {fieldErrors.email ? <p className="mt-1 text-xs text-rose-400">{fieldErrors.email}</p> : null}
          </div>
          <div>
            <input
              name="password"
              type="password"
              placeholder="Password (8+ chars, letters and numbers)"
              autoComplete="new-password"
              value={form.password}
              onChange={onChange}
              className={inClass('password')}
            />
            {fieldErrors.password ? (
              <p className="mt-1 text-xs text-rose-400">{fieldErrors.password}</p>
            ) : null}
          </div>
          <div>
            <input
              name="phone"
              placeholder="Primary phone (10–15 digits)"
              autoComplete="tel"
              inputMode="numeric"
              value={form.phone}
              onChange={onChange}
              className={inClass('phone')}
            />
            {fieldErrors.phone ? <p className="mt-1 text-xs text-rose-400">{fieldErrors.phone}</p> : null}
          </div>
          <div>
            <input
              name="street"
              placeholder="Street address"
              autoComplete="street-address"
              value={form.street}
              onChange={onChange}
              className={inClass('street')}
            />
            {fieldErrors.street ? <p className="mt-1 text-xs text-rose-400">{fieldErrors.street}</p> : null}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <input
                name="city"
                placeholder="City"
                autoComplete="address-level2"
                value={form.city}
                onChange={onChange}
                className={inClass('city', false)}
              />
              {fieldErrors.city ? <p className="mt-1 text-xs text-rose-400">{fieldErrors.city}</p> : null}
            </div>
            <div>
              <input
                name="state"
                placeholder="State / region"
                autoComplete="address-level1"
                value={form.state}
                onChange={onChange}
                className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-white w-full"
              />
            </div>
          </div>
          <p className="text-xs text-slate-500 -mt-1">Country: {form.country}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <input
                name="businessLicenseNumber"
                placeholder="Business license #"
                value={form.businessLicenseNumber}
                onChange={onChange}
                className={inClass('businessLicenseNumber', false)}
              />
              {fieldErrors.businessLicenseNumber ? (
                <p className="mt-1 text-xs text-rose-400">{fieldErrors.businessLicenseNumber}</p>
              ) : null}
            </div>
            <div>
              <input
                name="taxId"
                placeholder="Tax ID"
                value={form.taxId}
                onChange={onChange}
                className={inClass('taxId', false)}
              />
              {fieldErrors.taxId ? <p className="mt-1 text-xs text-rose-400">{fieldErrors.taxId}</p> : null}
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold disabled:opacity-50"
          >
            {loading ? 'Creating…' : 'Create showroom account'}
          </button>
        </form>
        <p className="mt-6 text-center text-slate-500 text-sm">
          Already registered?{' '}
          <Link href="/showroom/login" className="text-sky-400 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
