'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import PortalChatMessagesView from '@/components/chat/PortalChatMessagesView';
import { spSession } from '@/lib/spSession';

/** Shell matches chat layout height so the first paint is identical on server and client (session only exists in sessionStorage). */
function MessagesPageShell() {
  return (
    <div
      className="bg-gradient-to-b from-slate-100 to-slate-200/80 min-h-[calc(100vh-4rem)]"
      aria-busy="true"
      aria-label="Loading messages"
    />
  );
}

export default function ShowroomMessagesPage() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    if (!spSession.hasSession()) router.replace('/showroom/login');
  }, [mounted, router]);

  const user =
    mounted && typeof spSession.getUser === 'function' ? spSession.getUser() : null;
  const chatToken =
    mounted && typeof spSession.getToken === 'function' ? spSession.getToken() : null;
  const accountIsolationKey = `sp:${String(user?._id ?? user?.id ?? '')}`;

  const getAuthHeader = useCallback(() => {
    const t = spSession.getToken();
    return t ? { Authorization: `Bearer ${t}` } : {};
  }, []);

  useEffect(() => {
    if (!user) return;
    const company = (user.companyName || '').trim();
    const owner = user.ownerName;
    const ownerName = owner ? `${owner.firstName || ''} ${owner.lastName || ''}`.trim() : '';
    const personal = `${user.firstName || ''} ${user.lastName || ''}`.trim();
    const email = (user.email || '').trim();
    const emailLocal = email.includes('@') ? email.slice(0, email.indexOf('@')) : email;
    const displayName = company || ownerName || personal || emailLocal || 'Showroom';
    console.log('[ShowroomMessages] viewer:', displayName);
    console.log(user);
  }, [user]);

  if (!mounted) {
    return <MessagesPageShell />;
  }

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
