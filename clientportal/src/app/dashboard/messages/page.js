'use client';

import { useCallback } from 'react';

import Navbar from '@/components/Navbar';
import PortalChatMessagesView from '@/components/chat/PortalChatMessagesView';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { session } from '@/lib/session';
import { useAuthStore } from '@/store/authStore';

export default function DashboardMessagesPage() {
  const { token, user } = useAuthStore();

  const resolvedToken = token || session.getToken();
  const mongoId = String(user?._id ?? user?.id ?? '').trim();

  const getAuthHeader = useCallback(() => {
    const t = useAuthStore.getState().token || session.getToken();
    return t ? { Authorization: `Bearer ${t}` } : {};
  }, []);

  const accountIsolationKey = `cust:${mongoId}`;

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <Navbar />
        <PortalChatMessagesView
          key={accountIsolationKey}
          viewerMessageModel="User"
          chatToken={resolvedToken || ''}
          getAuthHeader={getAuthHeader}
          getViewerMongoId={() => mongoId}
          accountIsolationKey={accountIsolationKey}
        />
      </div>
    </ProtectedRoute>
  );
}
