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
    <div className="flex items-center justify-center min-h-screen bg-gray-50">
      <div className="text-center">
        <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        <p className="mt-4 text-gray-600">Loading...</p>
      </div>
    </div>
  );
}
