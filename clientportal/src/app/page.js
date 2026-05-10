'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { spSession } from '@/lib/spSession';

export default function Home() {
  const router = useRouter();
  const { isAuthenticated, initializeAuth } = useAuthStore();
  
  useEffect(() => {
    const checkAuth = async () => {
      await initializeAuth();
    };
    checkAuth();
  }, [initializeAuth]);

  useEffect(() => {
    if (typeof window !== 'undefined' && spSession.hasSession()) {
      router.push('/showroom/dashboard');
      return;
    }
    if (isAuthenticated) {
      router.push('/dashboard');
    } else if (isAuthenticated === false) {
      router.push('/showroom/login');
    }
  }, [isAuthenticated, router]);

  return (
    <div className="flex items-center justify-center min-h-screen min-h-dvh bg-slate-50">
      <div className="text-center px-4">
        <div
          className="inline-block h-11 w-11 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600"
          aria-hidden
        />
        <p className="mt-4 text-sm font-medium text-slate-600">Loading…</p>
      </div>
    </div>
  );
}
