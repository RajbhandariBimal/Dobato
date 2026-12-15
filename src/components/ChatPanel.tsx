import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { MessageSquare, Send, Video } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatNpr } from '../shared/nepalData';
import { EASE_OUT_IOS } from './GlassUI';
import { VideoCallTarget } from './VideoCallModal';

interface ChatPanelProps {
  initialConversationId?: number | null;
  onStartVideoCall?: (target: VideoCallTarget) => void;
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  initialConversationId = null,
  onStartVideoCall,
}) => {
  const { dbUser, apiFetch, lastWsEvent, wsConnected, refreshProfile } = useAuth();
  const [conversations, setConversations] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(initialConversationId);
  const [messages, setMessages] = useState<any[]>([]);
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [text, setText] = useState('');
  const [proposedPrice, setProposedPrice] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = useCallback(async () => {
    try {
      const res = await apiFetch('/api/conversations');
      const list = res.conversations || [];
      setConversations(list);
      if (!selectedId && list.length > 0) {
        setSelectedId(initialConversationId || list[0].id);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoadingConvs(false);
    }
  }, [apiFetch, initialConversationId, selectedId]);

  const loadMessages = useCallback(
    async (convId: number) => {
      setLoadingMsgs(true);
      try {
        const res = await apiFetch(`/api/conversations/${convId}/messages`);
        setMessages(res.messages || []);
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c))
        );
        await refreshProfile();
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoadingMsgs(false);
      }
    },
    [apiFetch, refreshProfile]
  );

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (initialConversationId) {
      setSelectedId(initialConversationId);
    }
  }, [initialConversationId]);

  useEffect(() => {
    if (selectedId) {
      loadMessages(selectedId);
    }
  }, [selectedId, loadMessages]);

  useEffect(() => {
    if (!lastWsEvent) return;
    if (lastWsEvent.event === 'chat:message') {
      const { conversationId, message } = lastWsEvent.payload || {};
      if (!message) return;
      if (conversationId === selectedId) {
        setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
        if (message.senderId !== dbUser?.id) {
          apiFetch(`/api/conversations/${conversationId}/read`, { method: 'PATCH' }).catch(() => {});
        }
      }
      loadConversations();
    } else if (lastWsEvent.event === 'chat:read') {
      const { conversationId } = lastWsEvent.payload || {};
      if (conversationId === selectedId) {
        setMessages((prev) => prev.map((m) => ({ ...m, isRead: true })));
      }
    }
  }, [lastWsEvent, selectedId, dbUser?.id, apiFetch, loadConversations]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !text.trim()) return;
    setSending(true);
    setError('');
    try {
      const payload: any = { body: text.trim() };
      const parsedPrice = Number(proposedPrice);
      if (proposedPrice.trim() && Number.isFinite(parsedPrice) && parsedPrice > 0) {
        payload.proposedPriceNpr = parsedPrice;
      }
      const res = await apiFetch(`/api/conversations/${selectedId}/messages`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
        );
      }
      setText('');
      setProposedPrice('');
      loadConversations();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  const activeConv = conversations.find((c) => c.id === selectedId);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-5">
      <div className="surface-canopy has-grain p-6 flex flex-wrap items-center justify-between gap-4 border border-[#EEF0E3]/25">
        <div>
          <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#D3DB9E]">
            Direct Driver &amp; Seller Relay
          </span>
          <h1 className="font-masthead text-4xl text-[#EEF0E3] mt-1">Messages &amp; Calls</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {onStartVideoCall && (
            <button
              type="button"
              onClick={() =>
                onStartVideoCall({
                  userId: 2,
                  name: 'Dorje',
                  partnerName: 'Dorje',
                  callerName: 'Yujash Pradhan',
                  roleLabel: 'Driver ↔ Seller',
                })
              }
              className="btn-framed-light py-2 px-4 text-sm"
            >
              <Video className="w-4 h-4" />
              <span>Video Call: Dorje ↔ Yujash</span>
            </button>
          )}
          <div className="px-3.5 py-2 rounded-[2px] bg-[#111A14]/65 border border-[#D3DB9E]/35 text-sm font-mono font-semibold text-[#D3DB9E]">
            {wsConnected ? 'Live' : 'Connecting'}
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-[4px] bg-red-600/15 dark:bg-red-950/60 border border-red-500/35 text-xs font-semibold text-red-700 dark:text-red-200">
          {error}
        </div>
      )}

      <div className="surface-paper rounded-[4px] overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[540px]">
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#1B2A1F]/16 dark:border-[#EEF0E3]/16 flex flex-col">
          <div className="p-4 border-b border-[#1B2A1F]/16 dark:border-[#EEF0E3]/16 text-xs font-bold text-[#47584A] dark:text-[#C8D3B3]">
            Conversations ({conversations.length})
          </div>
          {loadingConvs ? (
            <div className="p-6 text-xs text-[#47584A] dark:text-[#C8D3B3]">Loading...</div>
          ) : conversations.length === 0 ? (
            <div className="p-8 text-center">
              <MessageSquare className="w-7 h-7 text-[#47584A] dark:text-[#C8D3B3] mx-auto mb-2" />
              <div className="text-xs font-semibold text-[#1B2A1F] dark:text-[#EEF0E3]">No conversations yet</div>
            </div>
          ) : (
            <div className="divide-y divide-[#1B2A1F]/12 dark:divide-[#EEF0E3]/12 overflow-y-auto max-h-[500px]">
              {conversations.map((c) => {
                const isSelected = c.id === selectedId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full text-left p-4 transition-colors ${
                      isSelected
                        ? 'bg-[#22332A] text-[#EEF0E3]'
                        : 'hover:bg-[#3E5530]/12 dark:hover:bg-[#EEF0E3]/5 text-[#1B2A1F] dark:text-[#EEF0E3]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-semibold text-sm truncate">{c.otherParticipant?.fullName}</div>
                      {c.unreadCount > 0 && (
                        <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded-[2px] bg-[#D3DB9E] text-[#1B2A1F] shrink-0">
                          {c.unreadCount}
                        </span>
                      )}
                    </div>
                    <div
                      className={`text-xs mt-0.5 truncate font-medium ${
                        isSelected ? 'text-[#D3DB9E]' : 'text-[#3E5530] dark:text-[#D3DB9E]'
                      }`}
                    >
                      {c.subject}
                    </div>
                    <div
                      className={`text-xs mt-1 truncate ${
                        isSelected ? 'text-[#C8D3B3]' : 'text-[#47584A] dark:text-[#C8D3B3]'
                      }`}
                    >
                      {c.lastMessagePreview}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-8 flex flex-col justify-between">
          {!activeConv ? (
            <div className="flex-1 flex items-center justify-center p-10 text-sm text-[#47584A] dark:text-[#C8D3B3] font-medium">
              Select a conversation.
            </div>
          ) : (
            <>
              <div className="glass-panel-subtle border-x-0 border-t-0 rounded-none p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-editorial font-bold text-[#1B2A1F] dark:text-[#EEF0E3] text-base">
                    {activeConv.otherParticipant?.fullName} ·{' '}
                    <span className="capitalize font-sans text-xs font-medium text-[#47584A] dark:text-[#C8D3B3]">
                      {activeConv.otherParticipant?.role}
                    </span>
                  </div>
                  <div className="text-xs text-[#3E5530] dark:text-[#D3DB9E] font-semibold mt-0.5">
                    {activeConv.subject}
                    {activeConv.bookingStatus ? ` · ${activeConv.bookingStatus.replace('_', ' ')}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  {activeConv.bookingCode && (
                    <span className="font-mono text-xs font-bold text-[#47584A] dark:text-[#C8D3B3]">
                      {activeConv.bookingCode}
                    </span>
                  )}
                  {onStartVideoCall && activeConv.otherParticipant?.id && (
                    <button
                      type="button"
                      onClick={() =>
                        onStartVideoCall({
                          userId: activeConv.otherParticipant.id,
                          name: activeConv.otherParticipant.fullName || 'Driver',
                          roleLabel: activeConv.otherParticipant.role,
                        })
                      }
                      className="btn-framed-primary py-1.5 px-3 text-xs"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Video Call</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-[390px] bg-[#E2E7D3]/45 dark:bg-[#111A14]/65">
                {loadingMsgs && messages.length === 0 ? (
                  <div className="text-xs text-[#47584A] dark:text-[#C8D3B3] text-center py-6">Loading...</div>
                ) : (
                  messages.map((m) => {
                    const isMine = m.senderId === dbUser?.id;
                    return (
                      <motion.div
                        key={m.id}
                        initial={{ opacity: 0, y: 6, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ duration: 0.18, ease: EASE_OUT_IOS }}
                        className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[78%] rounded-[4px] px-4 py-2.5 text-sm shadow-sm ${
                            isMine
                              ? 'bg-[#22332A] border border-[#A7BB8B]/40 text-[#EEF0E3]'
                              : 'glass-panel-subtle text-[#1B2A1F] dark:text-[#EEF0E3]'
                          }`}
                        >
                          {m.proposedPriceNpr && (
                            <div
                              className={`text-xs font-mono font-bold mb-1 ${
                                isMine ? 'text-[#D3DB9E]' : 'text-[#3E5530] dark:text-[#D3DB9E]'
                              }`}
                            >
                              Offer: {formatNpr(m.proposedPriceNpr)}
                            </div>
                          )}
                          <p className="leading-relaxed whitespace-pre-wrap">{m.body}</p>
                          <div
                            className={`mt-1 text-[10px] font-mono flex items-center gap-2 ${
                              isMine ? 'text-[#C8D3B3] justify-end' : 'text-[#47584A] dark:text-[#C8D3B3]'
                            }`}
                          >
                            <span>
                              {new Date(m.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            {isMine && <span>{m.isRead ? '· Read' : '· Sent'}</span>}
                          </div>
                        </div>
                      </motion.div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              <form onSubmit={handleSend} className="glass-panel-subtle border-x-0 border-b-0 rounded-none p-4">
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Write a message..."
                    className="glass-input flex-1 min-w-[200px] px-3.5 py-2.5 rounded-[3px] text-sm"
                  />
                  <input
                    type="number"
                    min={100}
                    value={proposedPrice}
                    onChange={(e) => setProposedPrice(e.target.value)}
                    placeholder="Offer NPR"
                    className="glass-input w-28 px-3 py-2.5 rounded-[3px] text-xs font-mono"
                  />
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.96 }}
                    disabled={sending || !text.trim()}
                    className="btn-framed-primary py-2.5 px-4 text-xs disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send</span>
                  </motion.button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
