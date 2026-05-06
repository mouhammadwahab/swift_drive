'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect } from 'react';
import PortalChatMessagesView from '@/components/chat/PortalChatMessagesView';
import { spSession } from '@/lib/spSession';

export default function ShowroomMessagesPage() {
  const router = useRouter();

  useEffect(() => {
    if (!spSession.hasSession()) router.replace('/showroom/login');
  }, [router]);

  const user = typeof spSession.getUser === 'function' ? spSession.getUser() : null;
  const chatToken = typeof spSession.getToken === 'function' ? spSession.getToken() : null;
  const accountIsolationKey = `sp:${String(user?._id ?? user?.id ?? '')}`;

  const getAuthHeader = useCallback(() => {
    const t = spSession.getToken();
    return t ? { Authorization: `Bearer ${t}` } : {};
  }, []);

  if (!spSession.hasSession()) {
    return null;
  }

  return (
    <PortalChatMessagesView
      key={accountIsolationKey}
      viewerMessageModel="ServiceProvider"
      chatToken={chatToken || ''}
      getAuthHeader={getAuthHeader}
      getViewerMongoId={() => String(user?._id ?? user?.id ?? '').trim()}
      accountIsolationKey={accountIsolationKey}
    />
  );
}
