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

function participantLabel(p) {
  const u = p?.user;
  if (!u) return '';
  if (typeof u === 'string') {
    const id = String(u);
    return id.length >= 8 ? `Customer (${id.slice(-6)})` : 'Customer';
  }
  if (typeof u === 'object') {
    const ownerFull = (u.ownerFullName || '').trim();
    if (ownerFull) return ownerFull;
    const fullNm = (u.fullName || '').trim();
    if (fullNm) return fullNm;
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

/** List/socket refreshes often omit `lastMessage.sender` and leave `participants[].user` null — keep richer nested data. */
function mergeLastMessagePreserveSender(prevLm, nextLm) {
  if (!nextLm) return prevLm;
  if (!prevLm) return nextLm;
  const merged = { ...prevLm, ...nextLm };
  const nextSender = nextLm?.sender;
  const nextSenderMissing =
    nextSender == null ||
    (typeof nextSender === 'object' && nextSender !== null && Object.keys(nextSender).length === 0);
  if (prevLm?.sender && typeof prevLm.sender === 'object' && nextSenderMissing) {
    merged.sender = prevLm.sender;
  }
  if ((!nextLm.senderModel || nextLm.senderModel === '') && prevLm.senderModel) {
    merged.senderModel = prevLm.senderModel;
  }
  return merged;
}

function mergeParticipantsPreserveUser(prevParts, nextParts) {
  if (!Array.isArray(nextParts) || nextParts.length === 0) return nextParts ?? prevParts;
  const prevById = new Map((prevParts || []).map((p) => [String(p._id ?? p.id ?? ''), p]));
  return nextParts.map((np) => {
    const key = String(np._id ?? np.id ?? '');
    const pp = prevById.get(key);
    if (!pp) return np;
    if (pp.user && typeof pp.user === 'object' && (np.user == null || np.user === undefined)) {
      return { ...np, user: pp.user };
    }
    if (pp.user && np.user && typeof pp.user === 'object' && typeof np.user === 'object') {
      return { ...np, user: { ...pp.user, ...np.user } };
    }
    return np;
  });
}

function mergeConversationPreserveRichFields(prev, incoming) {
  if (!incoming) return prev;
  if (!prev) return incoming;
  const merged = { ...incoming };
  merged.lastMessage = mergeLastMessagePreserveSender(prev.lastMessage, incoming.lastMessage);
  merged.participants = mergeParticipantsPreserveUser(prev.participants, incoming.participants);
  return merged;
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
  const silentReloadTimerRef = useRef(null);
  /** Stable partner title while list/socket payloads temporarily strip nested user fields. */
  const partnerLabelByConvRef = useRef(new Map());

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
        const incoming = json.data?.conversations || [];
        setConversations((prev) => {
          if (!prev.length) return incoming;
          const prevById = new Map(prev.map((c) => [String(c._id), c]));
          return incoming.map((c) => {
            const old = prevById.get(String(c._id));
            return old ? mergeConversationPreserveRichFields(old, c) : c;
          });
        });
      } finally {
        if (!opts.silent) setLoadingList(false);
      }
    },
    [bearerHeaders, chatToken]
  );

  /** Coalesce rapid socket-driven list refreshes so thin API rows do not flash the UI. */
  const scheduleSilentConversationReload = useCallback(() => {
    if (silentReloadTimerRef.current) clearTimeout(silentReloadTimerRef.current);
    silentReloadTimerRef.current = setTimeout(() => {
      silentReloadTimerRef.current = null;
      void loadConversations({ silent: true });
    }, 450);
  }, [loadConversations]);

  const lastIsolationRef = useRef(null);
  useEffect(() => {
    if (!chatToken || !accountIsolationKey) return undefined;
    const prev = lastIsolationRef.current;
    const switched = prev !== null && prev !== accountIsolationKey;
    lastIsolationRef.current = accountIsolationKey;

    const frame = requestAnimationFrame(() => {
      if (switched) {
        partnerLabelByConvRef.current = new Map();
        setSelectedId(null);
        setMessages([]);
      }
      void loadConversations({ silent: false });
    });
    return () => cancelAnimationFrame(frame);
  }, [accountIsolationKey, chatToken, loadConversations]);

  const loadMessages = useCallback(async () => {
    const id = selectedId;
    if (!id || !chatToken) return;
    const res = await fetch(`/api/chat/conversations/${id}/messages?limit=80`, {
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
    if (String(selectedIdRef.current) !== String(id)) return;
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
          prev.map((c) =>
            String(c._id) === String(conv._id) ? mergeConversationPreserveRichFields(c, conv) : c
          )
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
      const snd = msg?.sender;
      setConversations((prev) =>
        prev.map((x) => {
          if (String(x._id) !== cid) return x;
          const baseLm = x.lastMessage || {};
          const patch = {
            ...baseLm,
            content: excerpt,
            timestamp: msg.createdAt ? new Date(msg.createdAt).toISOString() : undefined,
          };
          if (snd && typeof snd === 'object') {
            patch.sender = snd;
            if (msg.senderModel) patch.senderModel = msg.senderModel;
          }
          return { ...x, lastMessage: mergeLastMessagePreserveSender(baseLm, patch) };
        })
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
      scheduleSilentConversationReload();

      const open = selectedIdRef.current ? String(selectedIdRef.current) : '';
      if (open === cid) {
        setMessages((prev) => mergeSortedByCreatedAt(prev, message));
      }
    });

    socket.on('message_sent', ({ message } = {}) => {
      const cid = convIdFromMessage(message || {});
      if (!message || !cid) return;

      bumpPreview(message, cid);
      scheduleSilentConversationReload();

      const open = selectedIdRef.current ? String(selectedIdRef.current) : '';
      if (open === String(cid)) {
        setMessages((prev) => mergeSortedByCreatedAt(prev, message));
      }
    });

    socket.on('new_message_notification', (payload = {}) => {
      const inner = payload.message;
      if (inner && payload.conversationId) {
        bumpPreview(inner, String(payload.conversationId));
      }
      scheduleSilentConversationReload();
    });

    socket.on('joined_conversation', () => {
      /** optional diagnostics */
    });

    return () => {
      if (silentReloadTimerRef.current) {
        clearTimeout(silentReloadTimerRef.current);
        silentReloadTimerRef.current = null;
      }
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
  }, [accountIsolationKey, chatToken, scheduleSilentConversationReload]);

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
    const self = parts.find((p) => refUserId(p.user) === me);
    if (self && parts.length >= 2) {
      const notSelf = parts.find((p) => p !== self);
      if (notSelf) return notSelf;
    }
    const other = parts.find((p) => {
      const pid = refUserId(p.user);
      return pid && pid !== me;
    });
    return other || parts.find((p) => p.userModel === 'User') || parts[0];
  };

  /** Sidebar + header: resolve counterparty when one participant slot has `user: null` (list API) or labels need lastMessage.sender. */
  const conversationPartnerLabel = (conv) => {
    if (!conv) return '';
    const id = String(conv._id || '');
    const me = String(getViewerMongoId?.() ?? '').trim();
    const other = otherParticipant(conv);
    let label = participantLabel(other);

    if (!label || label === 'Customer') {
      const populatedCounterparty = (conv.participants || []).find(
        (p) =>
          p?.user &&
          typeof p.user === 'object' &&
          refUserId(p.user) &&
          me &&
          refUserId(p.user) !== me
      );
      if (populatedCounterparty) label = participantLabel(populatedCounterparty);
    }

    if (!label || label === 'Customer') {
      const sender = conv?.lastMessage?.sender;
      if (sender && typeof sender === 'object') {
        const sid = refUserId(sender);
        if (!me || sid !== me) label = participantLabel({ user: sender });
      }
    }

    const resolved = label || 'Customer';
    if (id && resolved && resolved !== 'Customer') {
      partnerLabelByConvRef.current.set(id, resolved);
      return resolved;
    }
    const cached = id ? partnerLabelByConvRef.current.get(id) : undefined;
    if (cached) return cached;
    return resolved;
  };

  const activeConv = conversations.find((c) => c._id === selectedId);
  const activeTitle = selectedId && activeConv ? conversationPartnerLabel(activeConv) : '';

  const badgeLabel = socketConnected ? 'Live' : socketEverConnected ? 'Reconnecting' : 'Auto-refresh';
  const badgeTitle = socketConnected
    ? 'Socket connected — new messages appear instantly.'
    : socketEverConnected
      ? 'Live link dropped; still syncing over HTTP. Check NEXT_PUBLIC_SOCKET_URL matches your API server.'
      : 'No live socket yet; inbox still loads over HTTP. Set NEXT_PUBLIC_SOCKET_URL to your backend origin (same host as the API, e.g. http://localhost:6000).';

  return (
    <div className="bg-gradient-to-b from-[var(--sd-bg-soft)] to-[var(--sd-bg)] min-h-[calc(100dvh-4rem)]">
      <div className="max-w-6xl mx-auto px-4 py-6 grid grid-cols-1 md:grid-cols-3 gap-4 md:h-[calc(100dvh-5rem)] min-w-0">
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden flex flex-col ring-1 ring-slate-900/5">
          <div className="p-4 border-b border-slate-100 bg-slate-900 text-white">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--sd-sidebar-muted)]">Inbox</p>
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-bold">Conversations</h2>
              <span
                className={`shrink-0 text-[10px] font-semibold uppercase tracking-wide rounded-full px-2 py-0.5 ${
                  socketConnected ? 'bg-[var(--sd-success)]/90 text-white' : 'bg-[var(--sd-primary-dark)]/90 text-white'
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
                const rowLabel = conversationPartnerLabel(c);

                return (
                <button
                  key={c._id}
                  type="button"
                  onClick={() => {
                    const sid = c._id;
                    selectedIdRef.current = sid;
                    setSelectedId(sid);
                    setConversations((prev) =>
                      prev.map((x) => (x._id === sid ? { ...x, unreadCount: 0 } : x))
                    );
                  }}
                  className={`w-full text-left px-4 py-3 border-b border-slate-100 transition hover:bg-slate-50 ${
                    selectedId === c._id ? 'bg-[var(--sd-primary-tint)] border-l-4 border-l-[var(--sd-primary)] pl-3' : ''
                  }`}
                >
                  <div className="font-semibold text-slate-900 text-sm">{rowLabel}</div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">{c.lastMessage?.content || '—'}</div>
                  {c.unreadCount > 0 && (
                    <span className="inline-flex mt-1.5 items-center justify-center min-w-[1.25rem] h-5 px-1.5 rounded-full bg-[var(--sd-primary)] text-white text-[10px] font-bold">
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
                <p className="text-xs text-[var(--sd-sidebar-muted)] font-medium uppercase tracking-wide">Chat with</p>
                <p className="text-lg font-bold truncate">{activeTitle}</p>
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
                              ? 'bg-[var(--sd-primary)] text-white rounded-br-md'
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
                  className="flex-1 min-w-0 rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:ring-2 focus:ring-[var(--sd-primary)] focus:border-[var(--sd-primary)] outline-none transition"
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
                  className="px-5 py-2.5 shrink-0 rounded-xl bg-[var(--sd-primary)] text-white text-sm font-semibold hover:bg-[var(--sd-primary-dark)] transition shadow-sm"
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
