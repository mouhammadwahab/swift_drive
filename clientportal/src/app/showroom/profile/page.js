'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { spSession } from '@/lib/spSession';
import { providerFetch } from '@/lib/providerApiFetch';

export default function ShowroomProfilePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [email, setEmail] = useState('');
  const [form, setForm] = useState({
    companyName: '',
    phonePrimary: '',
    street: '',
    city: '',
    state: '',
    country: '',
    zipCode: '',
  });

  useEffect(() => {
    if (!spSession.hasSession()) {
      router.replace('/showroom/login');
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const json = await providerFetch('/service-providers/profile');
        if (json.unauthorized) return;
        if (!json.success || !json.data) {
          toast.error(json.message || 'Could not load profile');
          return;
        }
        if (cancelled) return;
        const p = json.data;
        setEmail(p.email || '');
        setForm({
          companyName: p.companyName || '',
          phonePrimary: p.phone?.primary || '',
          street: p.businessAddress?.street || '',
          city: p.businessAddress?.city || '',
          state: p.businessAddress?.state || '',
          country: p.businessAddress?.country || '',
          zipCode: p.businessAddress?.zipCode || '',
        });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.companyName?.trim() || !form.phonePrimary?.trim()) {
      toast.error('Company name and phone are required');
      return;
    }
    if (!form.street?.trim() || !form.city?.trim() || !form.country?.trim()) {
      toast.error('Street, city, and country are required');
      return;
    }
    setSaving(true);
    try {
      const json = await providerFetch('/service-providers/profile', {
        method: 'PUT',
        body: JSON.stringify({
          companyName: form.companyName.trim(),
          phone: { primary: form.phonePrimary.trim().replace(/\D/g, '').slice(0, 15) },
          businessAddress: {
            street: form.street.trim(),
            city: form.city.trim(),
            state: form.state?.trim() || undefined,
            country: form.country.trim(),
            zipCode: form.zipCode?.trim() || undefined,
          },
        }),
      });
      if (json.unauthorized) return;
      if (!json.success) {
        toast.error(json.message || 'Could not save profile');
        return;
      }
      toast.success('Profile saved');
      if (json.data && typeof json.data === 'object') {
        spSession.updateUser(json.data);
      }
    } finally {
      setSaving(false);
    }
  };

  if (!spSession.hasSession()) return null;

  if (loading) {
    return (
      <main className="max-w-xl mx-auto px-4 py-16 text-center text-slate-600">
        Loading profile…
      </main>
    );
  }

  const inputClass =
    'w-full px-3 py-2 rounded-lg border border-slate-300 text-slate-900 focus:ring-2 focus:ring-sky-500 focus:border-sky-500';

  return (
    <main className="max-w-xl mx-auto px-4 sm:px-6 py-10">
      <h1 className="text-2xl font-bold text-slate-900 mb-2">Edit showroom profile</h1>
      <p className="text-sm text-slate-600 mb-6">
        These details are shown to renters. Email is tied to your login and cannot be changed here.
      </p>
      <form onSubmit={handleSubmit} className="space-y-4 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Email (login)</label>
          <input type="email" disabled value={email} className={`${inputClass} bg-slate-50 text-slate-600`} />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Company name</label>
          <input
            name="companyName"
            value={form.companyName}
            onChange={handleChange}
            className={inputClass}
            required
            autoComplete="organization"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Primary phone (digits)</label>
          <input
            name="phonePrimary"
            type="tel"
            value={form.phonePrimary}
            onChange={handleChange}
            className={inputClass}
            required
            autoComplete="tel"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Street</label>
          <input
            name="street"
            value={form.street}
            onChange={handleChange}
            className={inputClass}
            required
            autoComplete="street-address"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">City</label>
            <input name="city" value={form.city} onChange={handleChange} className={inputClass} required />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">State / region</label>
            <input name="state" value={form.state} onChange={handleChange} className={inputClass} />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Country</label>
            <input name="country" value={form.country} onChange={handleChange} className={inputClass} required />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Postal code</label>
            <input name="zipCode" value={form.zipCode} onChange={handleChange} className={inputClass} />
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-xl bg-sky-600 py-3 font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save profile'}
        </button>
      </form>
    </main>
  );
}
