import React, { useEffect, useRef, useState } from 'react';
import { MessageCircle, Search, Send, ShieldCheck } from 'lucide-react';
import { formatUGX } from '../data/glowPlans';
import { getChatWebSocketUrl, glowApi } from '../lib/api';
import type { AdminChatThread, ChatMessage } from '../types/glow';

interface AdminLiveChatPanelProps {
  onTotalUnreadChange?: (count: number) => void;
}

function mergeChatMessage(list: ChatMessage[], incoming: ChatMessage): ChatMessage[] {
  const existingIdx = list.findIndex(
    (m) =>
      m.id === incoming.id ||
      (incoming.clientMessageId && m.clientMessageId === incoming.clientMessageId)
  );
  if (existingIdx >= 0) {
    const next = [...list];
    next[existingIdx] = incoming;
    return next;
  }
  return [...list, incoming];
}

function sortThreads(threads: AdminChatThread[]): AdminChatThread[] {
  return [...threads].sort((a, b) => {
    if (a.unreadCount !== b.unreadCount) return b.unreadCount - a.unreadCount;
    const aTime = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
    const bTime = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
    if (aTime !== bTime) return bTime - aTime;
    return a.fullName.localeCompare(b.fullName);
  });
}

export const AdminLiveChatPanel: React.FC<AdminLiveChatPanelProps> = ({
  onTotalUnreadChange,
}) => {
  const [threads, setThreads] = useState<AdminChatThread[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [replyDraft, setReplyDraft] = useState('');
  const [wsConnected, setWsConnected] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const selectedUserIdRef = useRef<string | null>(selectedUserId);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const total = threads.reduce((acc, t) => acc + t.unreadCount, 0);
    onTotalUnreadChange?.(total);
  }, [threads, onTotalUnreadChange]);

  useEffect(() => {
    selectedUserIdRef.current = selectedUserId;
    if (!selectedUserId) return;

    const currentThread = threads.find((t) => t.userId === selectedUserId);
    if (currentThread && currentThread.unreadCount > 0) {
      setThreads((prev) =>
        prev.map((t) => (t.userId === selectedUserId ? { ...t, unreadCount: 0 } : t))
      );
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'chat:read', userId: selectedUserId }));
      } else {
        glowApi.admin.markChatRead(selectedUserId).catch(() => {});
      }
    }
  }, [selectedUserId, threads]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [selectedUserId, threads]);

  useEffect(() => {
    let cancelled = false;
    let reconnectTimer: number | null = null;
    let retryDelay = 1200;

    glowApi.admin
      .getChats()
      .then((res) => {
        if (cancelled) return;
        setThreads(res.threads);
        if (!selectedUserIdRef.current && res.threads.length > 0) {
          setSelectedUserId(res.threads[0].userId);
        }
      })
      .catch(() => {
        // WS init will sync
      });

    const connect = () => {
      if (cancelled) return;
      const ws = new WebSocket(getChatWebSocketUrl('admin'));
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) return;
        setWsConnected(true);
        retryDelay = 1200;
      };

      ws.onmessage = (event) => {
        if (cancelled) return;
        try {
          const data = JSON.parse(event.data as string) as {
            type?: string;
            threads?: AdminChatThread[];
            userId?: string;
            message?: ChatMessage;
            online?: boolean;
            by?: string;
          };

          if (data.type === 'chat:admin:init' && Array.isArray(data.threads)) {
            setThreads(data.threads);
            if (!selectedUserIdRef.current && data.threads.length > 0) {
              setSelectedUserId(data.threads[0].userId);
            }
          } else if (data.type === 'chat:message' && data.userId && data.message) {
            const targetId = data.userId;
            const incoming = data.message;
            setThreads((prev) =>
              sortThreads(
                prev.map((t) => {
                  if (t.userId !== targetId) return t;
                  const nextMessages = mergeChatMessage(t.messages, incoming);
                  const isViewing = selectedUserIdRef.current === targetId;
                  const nextUnread =
                    incoming.senderRole === 'investor'
                      ? isViewing
                        ? 0
                        : t.unreadCount + 1
                      : 0;
                  if (incoming.senderRole === 'investor' && isViewing && ws.readyState === WebSocket.OPEN) {
                    ws.send(JSON.stringify({ type: 'chat:read', userId: targetId }));
                  }
                  return {
                    ...t,
                    messages: nextMessages,
                    lastMessageAt: incoming.createdAt,
                    unreadCount: nextUnread,
                  };
                })
              )
            );
          } else if (data.type === 'presence:investor' && data.userId && typeof data.online === 'boolean') {
            setThreads((prev) =>
              prev.map((t) => (t.userId === data.userId ? { ...t, online: Boolean(data.online) } : t))
            );
          } else if (data.type === 'chat:read' && data.userId && data.by === 'admin') {
            setThreads((prev) =>
              prev.map((t) => (t.userId === data.userId ? { ...t, unreadCount: 0 } : t))
            );
          }
        } catch {
          // Ignore malformed WS frames
        }
      };

      ws.onclose = () => {
        if (cancelled) return;
        setWsConnected(false);
        wsRef.current = null;
        reconnectTimer = window.setTimeout(() => {
          retryDelay = Math.min(8000, Math.round(retryDelay * 1.5));
          connect();
        }, retryDelay);
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, []);

  const filteredThreads = threads.filter((t) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      t.fullName.toLowerCase().includes(q) ||
      t.phone.toLowerCase().includes(q)
    );
  });

  const activeThread =
    threads.find((t) => t.userId === selectedUserId) || filteredThreads[0] || null;

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread) return;
    const trimmed = replyDraft.trim();
    if (!trimmed || sending) return;

    setError(null);
    const targetUserId = activeThread.userId;
    const clientMessageId = `adm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const optimisticMsg: ChatMessage = {
      id: clientMessageId,
      clientMessageId,
      userId: targetUserId,
      senderRole: 'admin',
      senderName: 'GLOW UGANDA Admin',
      text: trimmed,
      createdAt: new Date().toISOString(),
    };

    setThreads((prev) =>
      sortThreads(
        prev.map((t) =>
          t.userId === targetUserId
            ? {
                ...t,
                messages: mergeChatMessage(t.messages, optimisticMsg),
                lastMessageAt: optimisticMsg.createdAt,
                unreadCount: 0,
              }
            : t
        )
      )
    );
    setReplyDraft('');

    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'chat:send',
          userId: targetUserId,
          text: trimmed,
          clientMessageId,
        })
      );
      return;
    }

    setSending(true);
    try {
      const res = await glowApi.admin.sendChat(targetUserId, { text: trimmed, clientMessageId });
      setThreads(res.threads);
    } catch (err) {
      setReplyDraft(trimmed);
      setError(err instanceof Error ? err.message : 'Unable to send reply.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="rounded-3xl bg-white border border-[#D6E4F0] overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[560px] shadow-xs">
      {/* Thread List */}
      <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#D6E4F0] flex flex-col">
        <div className="p-4 border-b border-[#D6E4F0] bg-[#F0F7FF] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-bold text-base sm:text-lg text-[#0D3B73]">
              Investor Chats ({threads.length})
            </h2>
            <span className="text-xs flex items-center gap-1.5 text-[#475569]">
              <span
                className={`w-2 h-2 rounded-full ${
                  wsConnected ? 'bg-[#15803D]' : 'bg-[#B45309]'
                }`}
              />
              <span>{wsConnected ? 'Live' : 'Syncing'}</span>
            </span>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search investor name or phone"
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-white border border-[#CBD5E1] text-xs sm:text-sm text-[#0F172A] placeholder:text-[#7A869A] focus:outline-none focus:border-[#2589F5]"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#E2ECF7] max-h-[260px] lg:max-h-[520px]">
          {filteredThreads.length === 0 ? (
            <p className="p-6 text-center text-xs text-[#64748B]">No investors match your search.</p>
          ) : (
            filteredThreads.map((thread) => {
              const active = activeThread?.userId === thread.userId;
              const lastMsg = thread.messages[thread.messages.length - 1];
              return (
                <button
                  key={thread.userId}
                  type="button"
                  onClick={() => setSelectedUserId(thread.userId)}
                  className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                    active ? 'bg-[#E0EEFF]' : 'hover:bg-[#F0F7FF]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          thread.online ? 'bg-[#15803D]' : 'bg-[#94A3B8]'
                        }`}
                      />
                      <span className="text-sm font-semibold text-[#0D3B73] truncate">{thread.fullName}</span>
                    </div>
                    <p className="text-xs text-[#64748B] tabular-nums mt-0.5">
                      {thread.countryCode} {thread.phone}
                    </p>
                    <p className="text-xs text-[#475569] truncate mt-1">
                      {lastMsg
                        ? `${lastMsg.senderRole === 'admin' ? 'You: ' : ''}${lastMsg.text}`
                        : 'No messages yet'}
                    </p>
                  </div>

                  <div className="text-right shrink-0 space-y-1">
                    {thread.unreadCount > 0 && (
                      <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full glow-primary-gradient text-white font-semibold text-xs tabular-nums">
                        {thread.unreadCount}
                      </span>
                    )}
                    <p className="text-[11px] font-medium text-[#1267DC]">
                      {thread.hasVipPlan ? 'VIP' : 'No VIP'}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Active Chat Conversation */}
      <div className="lg:col-span-8 flex flex-col bg-[#F8FBFF]">
        {!activeThread ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
            <MessageCircle className="w-8 h-8 text-[#1267DC]" />
            <p className="text-sm font-medium text-[#0D3B73]">Select an investor to chat</p>
          </div>
        ) : (
          <>
            <div className="px-5 py-4 bg-[#F0F7FF] border-b border-[#D6E4F0] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#E0EEFF] border border-[#D6E4F0] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5 text-[#1267DC]" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-display font-bold text-base text-[#0D3B73] truncate">
                      {activeThread.fullName}
                    </h3>
                    <span
                      className={`text-xs ${
                        activeThread.online ? 'text-[#15803D]' : 'text-[#64748B]'
                      }`}
                    >
                      {activeThread.online ? '· Online' : '· Offline'}
                    </span>
                  </div>
                  <p className="text-xs text-[#64748B] tabular-nums">
                    {activeThread.countryCode} {activeThread.phone} · Main:{' '}
                    <span className="font-medium text-[#0F172A]">{formatUGX(activeThread.withdrawableWallet)}</span>{' '}
                    · Bonus:{' '}
                    <span className="font-medium text-[#1267DC]">{formatUGX(activeThread.bonusWallet)}</span>
                  </p>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3 max-h-[420px]">
              {activeThread.messages.length === 0 ? (
                <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center space-y-2">
                  <MessageCircle className="w-7 h-7 text-[#1267DC]" />
                  <p className="text-sm font-semibold text-[#0D3B73]">
                    No messages from {activeThread.fullName} yet.
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Send a message below to start chatting live with this investor.
                  </p>
                </div>
              ) : (
                activeThread.messages.map((msg) => {
                  const isAdmin = msg.senderRole === 'admin';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isAdmin ? 'items-end' : 'items-start'}`}
                    >
                      <span className="text-[11px] text-[#64748B] mb-1 px-1">
                        {isAdmin ? 'GLOW UGANDA Admin (You)' : msg.senderName}
                      </span>
                      <div
                        className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed break-words ${
                          isAdmin
                            ? 'glow-primary-gradient text-white rounded-br-sm'
                            : 'bg-white border border-[#D6E4F0] text-[#0F172A] rounded-bl-sm'
                        }`}
                      >
                        {msg.text}
                      </div>
                      <span className="text-[10px] text-[#64748B] mt-1 px-1 tabular-nums">
                        {new Date(msg.createdAt).toLocaleTimeString('en-GB', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  );
                })
              )}
              <div ref={endRef} />
            </div>

            {error && (
              <div className="px-4 py-2 bg-[#FEF2F2] border-t border-[#FCA5A5] text-xs text-[#B91C1C]">
                {error}
              </div>
            )}

            <form
              onSubmit={handleSendReply}
              className="p-4 bg-white border-t border-[#D6E4F0] flex items-center gap-2.5"
            >
              <input
                type="text"
                value={replyDraft}
                onChange={(e) => setReplyDraft(e.target.value)}
                maxLength={1500}
                placeholder={`Reply live to ${activeThread.fullName}...`}
                className="flex-1 h-12 px-4 rounded-xl bg-[#F8FBFF] border border-[#CBD5E1] text-sm text-[#0F172A] placeholder:text-[#7A869A] focus:outline-none focus:border-[#2589F5]"
              />
              <button
                type="submit"
                disabled={!replyDraft.trim() || sending}
                className="h-12 px-5 rounded-xl glow-green-gradient hover:brightness-105 text-white font-semibold text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Send className="w-4 h-4" />
                <span>Send Reply</span>
              </button>
            </form>
          </>
        )}
      </div>
    </section>
  );
};
