import { io } from 'socket.io-client';

/** Socket.IO attaches to the HTTP server origin — not Next.js `/api` rewrites (no WS proxy). */
export function getChatSocketUrl() {
  const raw =
    typeof process !== 'undefined' && process.env.NEXT_PUBLIC_SOCKET_URL
      ? String(process.env.NEXT_PUBLIC_SOCKET_URL).trim()
      : '';
  const base =
    raw || (typeof process !== 'undefined' ? String(process.env.NEXT_PUBLIC_BACKEND_ORIGIN || '').trim() : '') || '';
  if (base) return base.replace(/\/+$/, '');
  return 'http://localhost:6000';
}

/**
 * Authenticated Socket.IO connection (JWT in `handshake.auth`, same contract as Flutter).
 */
export function connectPortalChatSocket(token) {
  if (!token || typeof token !== 'string') return null;
  return io(getChatSocketUrl(), {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 15,
    reconnectionDelay: 1500,
  });
}
