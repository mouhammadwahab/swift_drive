'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';

import { connectPortalChatSocket } from '@/lib/chatSocketClient';

/** Mongo id string from a participant `user` ref (ObjectId, populated doc, or `{ id }` only). */
function refUserId(u) {
  if (u == null) return '';
  if (typeof u === 'string' || typeof u === 'number') return String(u).trim();
  if (typeof u === 'object') {
    const raw = u._id ?? u.id;
    if (raw != null && typeof raw === 'object' && typeof raw.toString === 'function') {
      return String(raw.toString()).trim();
    }
    if (raw != null) return String(raw).trim();
  }
  return '';
}

/** Primary phone string for populated User (`phone` string) or ServiceProvider (`phone.primary`). */
function participantPhone(p) {
  const u = p?.user;
  if (!u || typeof u !== 'object') return '';
  const raw = u.phone;
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  if (raw && typeof raw === 'object') {
    const s = String(raw.primary || raw.secondary || '').trim();
    if (s) return s;
  }
  return '';
}

function participantLabel(p) {
  const u = p?.user;
  if (!u) return 'Customer';
  if (typeof u === 'string') {
    const id = String(u);
    return id.length >= 8 ? `Customer (${id.slice(-6)})` : 'Customer';
  }
  if (typeof u === 'object' && !u.firstName && !u.lastName && !u.email && !u.companyName) {
    const rid = refUserId(u);
    if (rid.length >= 6) return `Customer · ${rid.slice(-6)}`;
  }
  const company = (u.companyName || '').trim();
  if (company) return company;
  const owner = u.ownerName;
  if (owner && (owner.firstName || owner.lastName)) {
    const on = `${owner.firstName || ''} ${owner.lastName || ''}`.trim();
    if (on) return on;
  }
  const n = `${u.firstName || ''} ${u.lastName || ''}`.trim();
  if (n) return n;
  const em = (u.email || '').trim();
  if (em) {
    const at = em.indexOf('@');
    if (at > 0) return em.slice(0, at);
    return em;
  }
  const fu = (u.firebaseUid || '').trim();
  if (fu) return fu.length > 14 ? `${fu.slice(0, 10)}…` : fu;
  return 'Customer';
}

function formatMessageTime(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function messageTextPreview(m) {
  if (!m?.content) return '[media]';
  if (m.content.text) return String(m.content.text).slice(0, 280);
  return '[media]';
}

function convIdFromMessage(m) {
  const c = m?.conversation;
  if (c == null) return '';
  if (typeof c === 'object') return String(c._id ?? c.id ?? '');
  return String(c);
}

function mergeSortedByCreatedAt(prev, msg) {
  const id = String(msg?._id ?? '');
  if (!id || prev.some((x) => String(x._id) === id)) return prev;
  const next = [...prev, msg];
  next.sort((a, b) => {
    const ta = new Date(a.createdAt || 0).getTime();
    const tb = new Date(b.createdAt || 0).getTime();
    return ta - tb;
  });
  return next;
}

/**
 * Browser chat inbox for customer JWT or service-provider JWT ("showroom").
 * Uses REST + Socket.IO; HTTP polling only when disconnected.
 *
 * Recommended: `<PortalChatMessagesView key={accountIsolationKey} … />` so room state
 * clears on account switches when the token string is not observable to React.
 */
export default function PortalChatMessagesView({
  viewerMessageModel,
  getAuthHeader,
  chatToken,
  getViewerMongoId,
  accountIsolationKey,
}) {
  const [conversations, setConversations] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  /** Live Socket.IO session (not HTTP polling fallback). */
  const [socketConnected, setSocketConnected] = useState(false);
  /** True until first successful `connect` or a terminal connect_error while cold-starting. */
  const [socketEverConnected, setSocketEverConnected] = useState(false);
  const messagesEndRef = useRef(null);

  const socketRef = useRef(null);
  const prevSelectionRef = useRef(null);
  const selectedIdRef = useRef(null);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  const bearerHeaders = useCallback(() => {
    try {
      return getAuthHeader() || {};
    } catch {
      return {};
    }
  }, [getAuthHeader]);

  const loadConversations = useCallback(
    async (opts = { silent: false }) => {
      if (!chatToken) return;
      if (!opts.silent) setLoadingList(true);
      try {
        const res = await fetch('/api/chat/conversations', {
          headers: bearerHeaders(),
          cache: 'no-store',
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (!opts.silent) {
            toast.error(json.message || `Could not load conversations (${res.status})`);
          }
          setConversations([]);
          return;
        }
        setConversations(json.data?.conversations || []);
      } finally {
        if (!opts.silent) setLoadingList(false);
      }
    },
    [bearerHeaders, chatToken]
  );

  const lastIsolationRef = useRef(null);
  useEffect(() => {
    if (!chatToken || !accountIsolationKey) return undefined;
    const prev = lastIsolationRef.current;
    const switched = prev !== null && prev !== accountIsolationKey;
    lastIsolationRef.current = accountIsolationKey;

    const frame = requestAnimationFrame(() => {
      if (switched) {
        setSelectedId(null);
        setMessages([]);
      }
      void loadConversations({ silent: false });
    });
    return () => cancelAnimationFrame(frame);
  }, [accountIsolationKey, chatToken, loadConversations]);

  const loadMessages = useCallback(async () => {
    if (!selectedId || !chatToken) return;
    const res = await fetch(`/api/chat/conversations/${selectedId}/messages?limit=80`, {
      headers: bearerHeaders(),
      cache: 'no-store',
    });
    const json = await res.json().catch(() => ({}));
    const raw = json.data?.messages || [];
    const sorted = [...raw].sort((a, b) => {
      const ta = new Date(a.createdAt || 0).getTime();
      const tb = new Date(b.createdAt || 0).getTime();
      return ta - tb;
    });
    setMessages(sorted);
  }, [selectedId, bearerHeaders, chatToken]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void loadMessages();
    });
    return () => cancelAnimationFrame(frame);
  }, [loadMessages]);

  /** Merge full participant populate from detail endpoint (list rows can miss nested user fields). */
  useEffect(() => {
    if (!selectedId || !chatToken) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/chat/conversations/${selectedId}`, {
          headers: bearerHeaders(),
          cache: 'no-store',
        });
        const json = await res.json().catch(() => ({}));
        const conv = json.data?.conversation;
        if (cancelled || !conv?._id) return;
        setConversations((prev) =>
          prev.map((c) => (String(c._id) === String(conv._id) ? { ...c, ...conv } : c))
        );
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedId, chatToken, bearerHeaders]);

  /** Socket lifecycle */
  useEffect(() => {
    if (!chatToken || !accountIsolationKey) return undefined;

    const socket = connectPortalChatSocket(chatToken);
    if (!socket) return undefined;
    socketRef.current = socket;
    setSocketEverConnected(false);
    setSocketConnected(!!socket.connected);

    const bumpPreview = (msg, cidRaw) => {
      const excerpt = messageTextPreview(msg);
      const cid = String(cidRaw || convIdFromMessage(msg));
      setConversations((prev) =>
        prev.map((x) =>
          String(x._id) === cid
            ? {
                ...x,
                lastMessage: {
                  ...x.lastMessage,
                  content: excerpt,
                  timestamp: msg.createdAt ? new Date(msg.createdAt).toISOString() : undefined,
                },
              }
            : x
        )
      );
    };

    const onErr = (data) => {
      const msg = typeof data?.message === 'string' ? data.message : null;
      if (msg && !msg.toLowerCase().includes('not authorized')) {
        toast.error(msg);
      }
    };

    socket.on('connect', () => {
      setSocketEverConnected(true);
      setSocketConnected(true);
      const cur = selectedIdRef.current;
      if (cur) socket.emit('join_conversation', cur);
    });

    socket.on('disconnect', () => setSocketConnected(false));
    socket.on('connect_error', () => setSocketConnected(false));

    socket.on('error', onErr);

    socket.on('new_message', ({ message, conversationId } = {}) => {
      const cid = String(conversationId || convIdFromMessage(message || {}));
      if (!message || !cid) return;

      bumpPreview(message, cid);
      loadConversations({ silent: true });

      const open = selectedIdRef.current ? String(selectedIdRef.current) : '';
      if (open === cid) {
        setMessages((prev) => mergeSortedByCreatedAt(prev, message));
      }
    });

    socket.on('message_sent', ({ message } = {}) => {
      const cid = convIdFromMessage(message || {});
      if (!message || !cid) return;

      bumpPreview(message, cid);
      loadConversations({ silent: true });

      const open = selectedIdRef.current ? String(selectedIdRef.current) : '';
      if (open === String(cid)) {
        setMessages((prev) => mergeSortedByCreatedAt(prev, message));
      }
    });

    socket.on('new_message_notification', (payload = {}) => {
      loadConversations({ silent: true });
      const inner = payload.message;
      if (inner && payload.conversationId) {
        bumpPreview(inner, String(payload.conversationId));
      }
    });

    socket.on('joined_conversation', () => {
      /** optional diagnostics */
    });

    return () => {
      socket.off('error', onErr);
      try {
        socket.disconnect();
      } catch {
        /* ignore */
      }
      socketRef.current = null;
      setSocketConnected(false);
      setSocketEverConnected(false);
    };
  }, [accountIsolationKey, chatToken, loadConversations]);

  /** join / leave conversation rooms */
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket) return undefined;

    const prev = prevSelectionRef.current;
    if (prev && prev !== selectedId) {
      socket.emit('leave_conversation', prev);
    }
    if (selectedId) {
      socket.emit('join_conversation', selectedId);
    }
    prevSelectionRef.current = selectedId;
    return undefined;
  }, [selectedId]);

  /** Fallback HTTP polling while offline */
  useEffect(() => {
    if (!selectedId) return undefined;
    const delayMs = socketConnected ? 45000 : 5000;
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      loadMessages();
    }, delayMs);
    return () => clearInterval(id);
  }, [selectedId, loadMessages, socketConnected]);

  useEffect(() => {
    const delayMs = socketConnected ? 60000 : 10000;
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      loadConversations({ silent: true });
    }, delayMs);
    return () => clearInterval(id);
  }, [loadConversations, socketConnected]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, selectedId]);

  const send = async () => {
    if (!text.trim() || !selectedId) return;
    const res = await fetch(`/api/chat/conversations/${selectedId}/messages`, {
      method: 'POST',
      headers: { ...bearerHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: text.trim() }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      setText('');
      const srv = json?.data?.message;
      if (srv && String(srv._id || '').length > 0) {
        setMessages((prev) => mergeSortedByCreatedAt(prev, srv));
      } else if (!socketConnected) {
        await loadMessages();
      }
      await loadConversations({ silent: true });
    }
  };

  const otherParticipant = (conv) => {
    const me = String(getViewerMongoId?.() ?? '').trim();
    const parts = conv.participants || [];
    if (!me) {
      return parts.find((p) => p.userModel !== viewerMessageModel) || parts.find((p) => p.userModel === 'User') || parts[0];
    }
    const other = parts.find((p) => {
      const pid = refUserId(p.user);
      return pid && pid !== me;
    });
    return other || parts[0];
  };

  const activeConv = conversations.find((c) => c._id === selectedId);
  const activeOtherPart = selectedId && activeConv ? otherParticipant(activeConv) : null;
  const activeTitle =
    selectedId && activeConv ? participantLabel(activeOtherPart) : '';
  const activePhone = selectedId && activeConv ? participantPhone(activeOtherPart) : '';

  const badgeLabel = socketConnected ? 'Live' : socketEverConnected ? 'Reconnecting' : 'Auto-refresh';
  const badgeTitle = socketConnected
    ? 'Socket connected — new messages appear instantly.'
    : socketEverConnected
      ? 'Live link dropped; still syncing over HTTP. Check NEXT_PUBLIC_SOCKET_URL matches your API server.'
      : 'No live socket yet; inbox still loads over HTTP. Set NEXT_PUBLIC_SOCKET_URL to your backend origin (same host as the API, e.g. http://localhost:6000).';

  return (
    <div className="bg-gradient-to-b from-slate-100 to-slate-200/80 min-h-[calc(100vh-4rem)]">
      <div className="max-w-6xl mx-auto px-4 py-6 grid grid-cols-1 md:grid-cols-3 gap-4 md:h-[calc(100vh-5rem)]">
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden flex flex-col ring-1 ring-slate-900/5">
          <div className="p-4 border-b border-slate-100 bg-slate-900 text-white">
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">Inbox</p>
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-bold">Conversations</h2>
              <span
                className={`shrink-0 text-[10px] font-semibold uppercase tracking-wide rounded-full px-2 py-0.5 ${
                  socketConnected ? 'bg-emerald-600/90 text-white' : 'bg-sky-700/90 text-white'
                }`}
                title={badgeTitle}
              >
                {badgeLabel}
              </span>
            </div>
          </div>
          <div className="overflow-y-auto flex-1 min-h-0">
            {loadingList ? (
              <p className="p-4 text-slate-500 text-sm">Loading…</p>
            ) : conversations.length === 0 ? (
              <p className="p-4 text-slate-500 text-sm">No conversations yet.</p>
            ) : (
              conversations.map((c) => {
                const rowOther = otherParticipant(c);
                const rowLabel = participantLabel(rowOther);
                const rowPhone = participantPhone(rowOther);
                const telHref = rowPhone ? `tel:${String(rowPhone).replace(/\D/g, '')}` : '';

                return (
                <button
                  key={c._id}
                  type="button"
                  onClick={() => {
                    setSelectedId(c._id);
                    setConversations((prev) =>
                      prev.map((x) => (x._id === c._id ? { ...x, unreadCount: 0 } : x))
                    );
                  }}
                  className={`w-full text-left px-4 py-3 border-b border-slate-100 transition hover:bg-slate-50 ${
                    selectedId === c._id ? 'bg-sky-50 border-l-4 border-l-sky-500 pl-3' : ''
                  }`}
                >
                  <div className="font-semibold text-slate-900 text-sm">{rowLabel}</div>
                  {rowPhone ? (
                    <div className="text-xs text-slate-600 mt-0.5 truncate">
                      {telHref ? (
                        <a
                          href={telHref}
                          className="text-sky-700 hover:text-sky-600 underline underline-offset-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {rowPhone}
                        </a>
                      ) : (
                        rowPhone
                      )}
                    </div>
                  ) : null}
                  <div className="text-xs text-slate-500 truncate mt-0.5">{c.lastMessage?.content || '—'}</div>
                  {c.unreadCount > 0 && (
                    <span className="inline-flex mt-1.5 items-center justify-center min-w-[1.25rem] h-5 px-1.5 rounded-full bg-sky-600 text-white text-[10px] font-bold">
                      {c.unreadCount}
                    </span>
                  )}
                </button>
              );
              })
            )}
          </div>
        </div>

        <div className="md:col-span-2 bg-white rounded-2xl border border-slate-200/90 shadow-sm flex flex-col overflow-hidden min-h-[320px] md:min-h-0 ring-1 ring-slate-900/5">
          {!selectedId ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-500 text-sm p-8">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center mb-3 text-slate-400 text-2xl">
                💬
              </div>
              <p className="font-medium text-slate-700">Select a conversation</p>
              <p className="text-xs text-slate-500 mt-1 text-center max-w-xs">
                When the badge shows Live, new messages appear instantly; otherwise the inbox still refreshes over HTTP.
              </p>
            </div>
          ) : (
            <>
              <div className="px-4 py-3 border-b border-slate-100 bg-gradient-to-r from-slate-900 to-slate-800 text-white shrink-0">
                <p className="text-xs text-sky-300 font-medium uppercase tracking-wide">Chat with</p>
                <p className="text-lg font-bold truncate">{activeTitle}</p>
                {activePhone ? (
                  <p className="text-sm text-sky-100/95 truncate mt-1">
                    <a
                      href={`tel:${activePhone.replace(/\D/g, '')}`}
                      className="underline decoration-sky-200/70 underline-offset-2 hover:text-white"
                    >
                      {activePhone}
                    </a>
                  </p>
                ) : null}
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-0 bg-slate-50/80">
                {messages.length === 0 ? (
                  <p className="text-center text-slate-500 text-sm py-8">No messages in this thread yet.</p>
                ) : (
                  messages.map((m) => {
                    const isMine = m.sender?.userModel === viewerMessageModel;
                    return (
                      <div
                        key={String(m._id)}
                        className={`flex flex-col max-w-[88%] ${isMine ? 'ml-auto items-end' : 'mr-auto items-start'}`}
                      >
                        <div
                          className={`rounded-2xl px-3.5 py-2.5 text-sm shadow-sm ${
                            isMine
                              ? 'bg-sky-600 text-white rounded-br-md'
                              : 'bg-white text-slate-900 border border-slate-200 rounded-bl-md'
                          }`}
                        >
                          {m.content?.text || '[media]'}
                        </div>
                        <span className="text-[10px] text-slate-400 mt-1 px-0.5">{formatMessageTime(m.createdAt)}</span>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>
              <div className="p-3 border-t border-slate-200 bg-white flex gap-2 shrink-0">
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Type a message…"
                  className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none transition"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      send();
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={send}
                  className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-sm font-semibold hover:bg-sky-500 transition shadow-sm"
                >
                  Send
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
