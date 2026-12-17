import React, { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, ShieldCheck } from 'lucide-react';
import { getChatWebSocketUrl, glowApi } from '../lib/api';
import type { ChatMessage, GlowUserProfile } from '../types/glow';

interface InvestorLiveChatProps {
  user: GlowUserProfile;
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

export const InvestorLiveChat: React.FC<InvestorLiveChatProps> = ({ user }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [adminOnline, setAdminOnline] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    let cancelled = false;
    let reconnectTimer: number | null = null;
    let retryDelay = 1200;

    glowApi
      .getChat()
      .then((state) => {
        if (cancelled) return;
        setMessages(state.messages);
        setAdminOnline(state.adminOnline);
        if (state.unreadCount > 0) {
          glowApi.markChatRead().catch(() => {});
        }
      })
      .catch(() => {
        // WS init will sync once connected
      });

    const connect = () => {
      if (cancelled) return;
      const ws = new WebSocket(getChatWebSocketUrl('investor'));
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) return;
        setWsConnected(true);
        retryDelay = 1200;
        ws.send(JSON.stringify({ type: 'chat:read' }));
      };

      ws.onmessage = (event) => {
        if (cancelled) return;
        try {
          const data = JSON.parse(event.data as string) as {
            type?: string;
            messages?: ChatMessage[];
            message?: ChatMessage;
            adminOnline?: boolean;
          };

          if (data.type === 'chat:init') {
            if (Array.isArray(data.messages)) {
              setMessages(data.messages);
            }
            if (typeof data.adminOnline === 'boolean') {
              setAdminOnline(data.adminOnline);
            }
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'chat:read' }));
            }
          } else if (data.type === 'chat:message' && data.message) {
            setMessages((prev) => mergeChatMessage(prev, data.message!));
            if (typeof data.adminOnline === 'boolean') {
              setAdminOnline(data.adminOnline);
            }
            if (data.message.senderRole === 'admin' && ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'chat:read' }));
            }
          } else if (data.type === 'presence:admin' && typeof data.adminOnline === 'boolean') {
            setAdminOnline(data.adminOnline);
          }
        } catch {
          // Ignore malformed frame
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
  }, [user.id]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;

    setError(null);
    const clientMessageId = `cm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const optimisticMsg: ChatMessage = {
      id: clientMessageId,
      clientMessageId,
      userId: user.id,
      senderRole: 'investor',
      senderName: user.fullName,
      text: trimmed,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => mergeChatMessage(prev, optimisticMsg));
    setDraft('');

    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'chat:send',
          text: trimmed,
          clientMessageId,
        })
      );
      return;
    }

    setSending(true);
    try {
      const res = await glowApi.sendChat({ text: trimmed, clientMessageId });
      setMessages((prev) => mergeChatMessage(prev, res.message));
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.clientMessageId !== clientMessageId));
      setDraft(trimmed);
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section
      aria-label="Live chat with GLOW UGANDA Admin"
      className="rounded-3xl bg-white border border-[#CFE0F5] overflow-hidden flex flex-col shadow-xs"
    >
      {/* Header */}
      <div className="px-5 sm:px-6 py-4 glow-rose-surface border-b border-[#CFE0F5] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#DCEBFF] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-[#991B1B]" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-lg text-[#1A1111] truncate">
              Live Chat with Admin
            </h2>
            <p className="text-xs flex items-center gap-1.5 text-[#5A4747]">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  adminOnline
                    ? 'bg-[#16A34A]'
                    : wsConnected
                      ? 'bg-[#991B1B]'
                      : 'bg-[#9CA3AF]'
                }`}
              />
              <span>
                {adminOnline
                  ? 'Admin Online Now'
                  : wsConnected
                    ? 'Connected · Admin replies live'
                    : 'Connecting...'}
              </span>
            </p>
          </div>
        </div>

        <span className="text-xs text-[#6E5656]">Direct Support · {user.fullName}</span>
      </div>

      {/* Messages */}
      <div className="h-[340px] overflow-y-auto p-4 sm:p-5 space-y-3 bg-[#F5FAFF]">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 space-y-2">
            <MessageCircle className="w-8 h-8 text-[#991B1B]" />
            <p className="text-sm text-[#1A1111]">Start a live conversation with Admin</p>
            <p className="text-xs text-[#6E5656] leading-relaxed max-w-md">
              Ask about deposits, VIP products, referrals, or withdrawals. Messages are delivered
              live to GLOW UGANDA Admin.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isInvestor = msg.senderRole === 'investor';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isInvestor ? 'items-end' : 'items-start'}`}
              >
                <span className="text-[11px] text-[#6E5656] mb-1 px-1">
                  {isInvestor ? 'You' : msg.senderName}
                </span>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed break-words ${
                    isInvestor
                      ? 'glow-primary-gradient text-white rounded-br-sm'
                      : 'bg-[#E8F2FF] border border-[#CFE0F5] text-[#1A1111] rounded-bl-sm'
                  }`}
                >
                  {msg.text}
                </div>
                <span className="text-[10px] text-[#8C7171] mt-1 px-1 tabular-nums">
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
        <div className="px-4 py-2 bg-[#FEF2F2] border-t border-[#FECACA] text-xs text-[#B91C1C]">
          {error}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSend}
        className="p-3.5 sm:p-4 bg-white border-t border-[#CFE0F5] flex items-center gap-2.5"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={1500}
          placeholder="Write a message to Admin..."
          aria-label="Message to Admin"
          className="flex-1 h-12 px-4 rounded-xl bg-[#F3F8FF] border border-[#CFE0F5] text-sm text-[#1A1111] placeholder:text-[#9A8181] focus:outline-none focus:border-[#991B1B]"
        />
        <button
          type="submit"
          disabled={!draft.trim() || sending}
          aria-label="Send message"
          className="h-12 px-5 rounded-xl glow-primary-gradient hover:brightness-110 text-white text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
        >
          <Send className="w-4 h-4" />
          <span>Send</span>
        </button>
      </form>
    </section>
  );
};
