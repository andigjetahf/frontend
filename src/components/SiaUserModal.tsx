'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  SiaConversationSummary,
  SiaMessageItem,
  SiaStatusResponse,
} from '@/types';
import {
  deleteMySiaConversation,
  getMySiaConversations,
  getMySiaStatus,
  getSiaConversationMessages,
  sendSiaChatMessage,
} from '@/lib/siaApi';
import clsx from 'clsx';

interface SiaUserModalProps {
  isOpen: boolean;
  initialChallengeSlug?: string | null;
  onClose: () => void;
  onStatusLoaded?: (status: SiaStatusResponse) => void;
}

function formatTimeShort(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('sq-AL', { hour: '2-digit', minute: '2-digit' });
}

export default function SiaUserModal({
  isOpen,
  initialChallengeSlug,
  onClose,
  onStatusLoaded,
}: SiaUserModalProps) {
  const [status, setStatus] = useState<SiaStatusResponse | null>(null);
  const [conversations, setConversations] = useState<SiaConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SiaMessageItem[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string>('');
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Keep mutable parent props/ids in refs so `loadInitial` keeps [] deps and never triggers
  // an infinite fetch loop when UserDashboard refreshes on its 10s polling interval.
  const activeConvIdRef = useRef<string | null>(null);
  activeConvIdRef.current = activeConvId;

  const onStatusLoadedRef = useRef(onStatusLoaded);
  onStatusLoadedRef.current = onStatusLoaded;

  const initialChallengeSlugRef = useRef<string | null | undefined>(initialChallengeSlug);
  initialChallengeSlugRef.current = initialChallengeSlug;

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [st, convs] = await Promise.all([
        getMySiaStatus(),
        getMySiaConversations(),
      ]);
      setStatus(st);
      setConversations(convs);
      onStatusLoadedRef.current?.(st);

      const requestedSlug = (initialChallengeSlugRef.current || '').trim();
      if (requestedSlug) {
        const matchedConv = convs.find(
          (c) => (c.challengeSlug || '').toLowerCase() === requestedSlug.toLowerCase()
        );
        if (matchedConv) {
          setActiveConvId(matchedConv.id);
          const detail = await getSiaConversationMessages(matchedConv.id).catch(() => null);
          setMessages(detail?.messages || []);
          setSelectedSlug(detail?.conversation.challengeSlug || requestedSlug);
        } else {
          setActiveConvId(null);
          setMessages([]);
          setSelectedSlug(requestedSlug);
        }
      } else if (!activeConvIdRef.current) {
        let targetSlug = st.activeChallenge?.slug || '';
        if (convs.length > 0) {
          const first = convs[0];
          setActiveConvId(first.id);
          const detail = await getSiaConversationMessages(first.id).catch(() => null);
          if (detail) {
            setMessages(detail.messages);
            targetSlug = detail.conversation.challengeSlug || st.activeChallenge?.slug || '';
          }
        }
        setSelectedSlug(targetSlug);
      }
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Nuk u lidh dot me shërbimin Sia AI.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      void loadInitial();
    }
  }, [isOpen, loadInitial]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  if (!isOpen) return null;

  const handleSelectConversation = async (id: string) => {
    setActiveConvId(id);
    setError(null);
    try {
      const detail = await getSiaConversationMessages(id);
      setMessages(detail.messages);
      setSelectedSlug(detail.conversation.challengeSlug || '');
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi hapja e bisedës.');
    }
  };

  const handleNewConversation = () => {
    setActiveConvId(null);
    setMessages([]);
    setError(null);
    setSelectedSlug(status?.activeChallenge?.slug || '');
  };

  const handleDeleteConversation = async (id: string) => {
    try {
      await deleteMySiaConversation(id);
      const next = conversations.filter((c) => c.id !== id);
      setConversations(next);
      if (activeConvId === id) {
        setActiveConvId(null);
        setMessages([]);
      }
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Dështoi fshirja e bisedës.');
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = inputText.trim();
    if (!clean || sending) return;

    setSending(true);
    setError(null);
    setInputText('');

    try {
      const res = await sendSiaChatMessage({
        message: clean,
        conversationId: activeConvId,
        challengeSlug: selectedSlug || null,
      });

      setActiveConvId(res.conversationId);
      setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
      setStatus((prev) =>
        prev
          ? {
              ...prev,
              usedToday: res.usedToday,
              dailyLimit: res.dailyLimit,
              remainingToday: res.remainingToday,
            }
          : prev
      );
      const updatedConvs = await getMySiaConversations().catch(() => conversations);
      setConversations(updatedConvs);
      if (status) {
        onStatusLoadedRef.current?.({
          ...status,
          usedToday: res.usedToday,
          dailyLimit: res.dailyLimit,
          remainingToday: res.remainingToday,
        });
      }
    } catch (err: any) {
      setInputText(clean);
      setError(err?.response?.data?.error || 'Sia AI nuk u përgjigj dot.');
    } finally {
      setSending(false);
    }
  };

  const quotaBlocked =
    Boolean(status && !status.isUnlimitedRole && status.remainingToday <= 0);
  const serviceUnavailable =
    Boolean(status && !status.cloudflareConfigured) ||
    Boolean(status && !status.isEnabled && !status.isUnlimitedRole);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#0B253A] text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-lg">
              🤖
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold">{status?.botName || 'Sia AI'}</h2>
              </div>
              <p className="text-xs text-slate-300">
                {status?.roleTitle || 'Asistente Edukative e CyberRange'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {status && (
              <span
                className={clsx(
                  'text-xs font-bold px-3 py-1 rounded-full border',
                  quotaBlocked
                    ? 'bg-rose-500/20 text-rose-200 border-rose-400/40'
                    : 'bg-white/10 text-emerald-300 border-white/20'
                )}
              >
                {status.isUnlimitedRole
                  ? 'Admin · Pa limit'
                  : `${status.remainingToday}/${status.dailyLimit} mesazhe sot`}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold"
            >
              ✕ Mbyll
            </button>
          </div>
        </div>

        {/* Body: Sidebar + Chat */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row bg-[#F4F7FA]">
          {/* Conversations Sidebar */}
          <aside className="w-full md:w-64 bg-white border-b md:border-b-0 md:border-r border-slate-200 flex flex-col shrink-0 max-h-40 md:max-h-none">
            <div className="p-3 border-b border-slate-100 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">Bisedat e Mia</span>
              <button
                type="button"
                onClick={handleNewConversation}
                className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#007B3D] hover:bg-[#006632] text-white transition-colors"
              >
                + E Re
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {conversations.length === 0 ? (
                <div className="p-4 text-xs text-slate-400">
                  Nuk keni biseda ende. Nisni pyetjen e parë!
                </div>
              ) : (
                conversations.map((c) => (
                  <div
                    key={c.id}
                    className={clsx(
                      'p-2.5 flex items-start justify-between gap-2 cursor-pointer transition-colors text-xs',
                      activeConvId === c.id ? 'bg-sky-50 border-l-4 border-[#049FD9]' : 'hover:bg-slate-50'
                    )}
                    onClick={() => void handleSelectConversation(c.id)}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-800 truncate">{c.title}</div>
                      {c.challengeName && (
                        <div className="text-[10px] text-[#005073] font-medium truncate">
                          Lab: {c.challengeName}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      title="Fshi bisedën"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDeleteConversation(c.id);
                      }}
                      className="text-slate-400 hover:text-rose-600 px-1 text-[11px]"
                    >
                      ✕
                    </button>
                  </div>
                ))
              )}
            </div>
          </aside>

          {/* Chat Area */}
          <div className="flex-1 min-h-0 flex flex-col">
            {/* Topic / Challenge Focus Bar */}
            {status?.includePlatformContext && (
              <div className="px-4 py-2 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-600">Konteksti:</span>
                  <select
                    value={selectedSlug}
                    onChange={(e) => setSelectedSlug(e.target.value)}
                    className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1 text-xs text-slate-800"
                  >
                    <option value="">Pyetje e Përgjithshme</option>
                    {status.activeChallenge && (
                      <option value={status.activeChallenge.slug}>
                        ⚡ Lab Aktiv: {status.activeChallenge.name}
                      </option>
                    )}
                    {status.accessibleChallenges
                      .filter((ch) => ch.slug !== status.activeChallenge?.slug)
                      .map((ch) => (
                        <option key={ch.slug} value={ch.slug}>
                          {ch.name} ({ch.difficulty})
                        </option>
                      ))}
                  </select>
                </div>
                <span className="text-[11px] text-slate-500">
                  Sia të ndihmon me përdorimin e CyberRange dhe të menduarit kritik (pa dhënë zgjidhje).
                </span>
              </div>
            )}

            {/* Alerts */}
            {error && (
              <div className="mx-4 mt-3 border border-rose-200 bg-rose-50 rounded-xl px-3.5 py-2.5 text-xs text-rose-800">
                ⚠ {error}
              </div>
            )}
            {status && !status.isEnabled && (
              <div className="mx-4 mt-3 border border-amber-200 bg-amber-50 rounded-xl px-3.5 py-2.5 text-xs text-amber-900">
                Sia AI është çaktivizuar përkohësisht nga Administratori.
              </div>
            )}
            {status && status.isEnabled && !status.cloudflareConfigured && (
              <div className="mx-4 mt-3 border border-amber-200 bg-amber-50 rounded-xl px-3.5 py-2.5 text-xs text-amber-900">
                Asistentja Sia AI nuk është aktivizuar ende nga Administratori.
              </div>
            )}

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {loading ? (
                <div className="text-xs text-slate-500 text-center py-10">
                  Po ngarkohet Sia AI...
                </div>
              ) : messages.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-xl mx-auto mt-6 text-center space-y-2.5 shadow-academy-sm">
                  <div className="text-3xl">🤖</div>
                  <h3 className="text-sm font-bold text-[#0B253A]">
                    Përshëndetje! Unë jam {status?.botName || 'Sia AI'}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Të ndihmoj hap pas hapi si të përdorësh platformën CyberRange dhe si të mendosh vetë për sfidat — me gjuhë të thjeshtë, pa pasur nevojë për njohuri të mëparshme dhe pa dhënë zgjidhje të gatshme.
                  </p>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={clsx(
                      'flex flex-col max-w-[85%]',
                      m.role === 'USER' ? 'ml-auto items-end' : 'mr-auto items-start'
                    )}
                  >
                    <div
                      className={clsx(
                        'rounded-2xl px-4 py-2.5 text-xs leading-relaxed whitespace-pre-wrap shadow-sm',
                        m.role === 'USER'
                          ? 'bg-[#007B3D] text-white rounded-br-sm'
                          : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                      )}
                    >
                      {m.content}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1 px-1 flex items-center gap-2">
                      <span>{m.role === 'USER' ? 'Ti' : status?.botName || 'Sia'}</span>
                      <span>{formatTimeShort(m.createdAt)}</span>
                    </div>
                  </div>
                ))
              )}

              {sending && (
                <div className="mr-auto max-w-[75%] bg-white border border-slate-200 rounded-2xl rounded-bl-sm px-4 py-2.5 text-xs text-slate-500 animate-pulse">
                  {status?.botName || 'Sia'} po mendon...
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => void handleSend(e)}
              className="p-3 bg-white border-t border-slate-200 flex items-end gap-2"
            >
              <textarea
                rows={2}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                disabled={sending || quotaBlocked || serviceUnavailable}
                placeholder={
                  quotaBlocked
                    ? 'Limiti ditor u arrit për sot...'
                    : 'Shkruaj pyetjen tënde këtu (Enter për ta dërguar)...'
                }
                className="flex-1 resize-none bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#007B3D]/40 disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={
                  sending ||
                  !inputText.trim() ||
                  quotaBlocked ||
                  serviceUnavailable
                }
                className="px-4 py-2.5 rounded-xl bg-[#007B3D] hover:bg-[#006632] text-white text-xs font-bold transition-colors disabled:opacity-50 shrink-0"
              >
                {sending ? 'Po dërgon...' : 'Dërgo →'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
