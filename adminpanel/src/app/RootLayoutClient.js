'use client';

import { Toaster } from 'react-hot-toast';

export function AdminRootLayoutContent({ children, fontVariable }) {
  return (
    <html lang="en" className={`${fontVariable} antialiased`} suppressHydrationWarning>
      <body className="min-h-dvh min-h-screen" suppressHydrationWarning>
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
