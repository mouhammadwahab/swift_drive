'use client';

import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from 'react-hot-toast';
import { useEffect } from 'react';
import { useAuthStore } from '@/store/authStore';

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export function RootLayoutContent({ children }) {
  const { initializeAuth } = useAuthStore();

  useEffect(() => {
    // Initialize auth from storage on app load
    initializeAuth();
  }, [initializeAuth]);

  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body 
        className="min-h-full flex flex-col"
        suppressHydrationWarning
      >
        {children}
        <Toaster
          position="top-right"
          containerClassName="sd-toaster-container"
          toastOptions={{
            duration: 4000,
            className: 'sd-toast sd-toast-default',
            style: {
              background: 'var(--sd-surface-elevated)',
              color: 'var(--sd-text)',
            },
            success: {
              className: 'sd-toast sd-toast-success',
              iconTheme: {
                primary: 'var(--sd-success)',
                secondary: '#ffffff',
              },
            },
            error: {
              className: 'sd-toast sd-toast-error',
              iconTheme: {
                primary: 'var(--sd-danger)',
                secondary: '#ffffff',
              },
            },
            warning: {
              className: 'sd-toast sd-toast-warning',
              iconTheme: {
                primary: 'var(--sd-warning)',
                secondary: '#ffffff',
              },
            },
            loading: {
              className: 'sd-toast sd-toast-loading',
              iconTheme: {
                primary: 'var(--sd-primary)',
                secondary: '#ffffff',
              },
            },
          }}
        />
      </body>
    </html>
  );
}
