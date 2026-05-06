'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { spSession } from '@/lib/spSession';
import { BrandLogo } from '@/components/BrandLogo';
import { validateEmail, validateLoginPassword } from '@/lib/authValidation';

export default function ShowroomLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (spSession.hasSession()) {
      router.replace('/showroom/dashboard');
    }
  }, [router]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const next = {};
    const em = validateEmail(email);
    if (em) next.email = em;
    const pw = validateLoginPassword(password);
    if (pw) next.password = pw;
    setFieldErrors(next);
    if (Object.keys(next).length > 0) return;

    setLoading(true);
    try {
      const res = await fetch('/api/service-providers/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.message || 'Login failed');
      }
      const token = json.data?.accessToken || json.data?.token;
      const user = json.data?.user;
      if (!token) throw new Error('No access token returned');
      spSession.setSession(token, user);
      toast.success('Welcome back');
      router.push('/showroom/dashboard');
    } catch (err) {
      toast.error(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 px-4">
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-8 shadow-xl">
        <div className="flex justify-center mb-6">
          <BrandLogo variant="light" size="auth" priority />
        </div>
        <h1 className="text-xl font-bold text-white mb-1 text-center">Showroom login</h1>
        <p className="text-slate-400 text-sm mb-6 text-center">Sign in to your showroom account</p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-slate-300 mb-1">Email</label>
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors((f) => ({ ...f, email: '' }));
              }}
              className={`w-full rounded-lg bg-slate-800 border px-3 py-2 text-white ${fieldErrors.email ? 'border-rose-500' : 'border-slate-700'}`}
            />
            {fieldErrors.email ? (
              <p className="mt-1 text-xs text-rose-400">{fieldErrors.email}</p>
            ) : null}
          </div>
          <div>
            <label className="block text-sm text-slate-300 mb-1">Password</label>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) setFieldErrors((f) => ({ ...f, password: '' }));
              }}
              className={`w-full rounded-lg bg-slate-800 border px-3 py-2 text-white ${fieldErrors.password ? 'border-rose-500' : 'border-slate-700'}`}
            />
            {fieldErrors.password ? (
              <p className="mt-1 text-xs text-rose-400">{fieldErrors.password}</p>
            ) : null}
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold disabled:opacity-50"
          >
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <p className="mt-6 text-center text-slate-500 text-sm">
          New showroom?{' '}
          <Link href="/showroom/register" className="text-sky-400 hover:underline">
            Create account
          </Link>
        </p>
        <p className="mt-2 text-center text-slate-600 text-xs">
          Customer app user?{' '}
          <Link href="/login" className="text-slate-400 hover:underline">
            Customer login
          </Link>
        </p>
      </div>
    </div>
  );
}
