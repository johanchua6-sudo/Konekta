'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, Check, MessageSquarePlus, PenLine, Plus, Search, Send, UserRound, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useTenant } from '@/context/TenantContext';
import { useMembers } from '@/lib/use-members';
import { CHANNELS, CONTACT_TAGS, formatDay, formatIdr, formatRecent, formatTime, initials, stageLabel } from '@/lib/crm';
import { ChannelLabel, Modal, Notice, Segmented } from '@/components/ui';

interface ContactRow {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  tags: string[];
}

interface ConversationRow {
  id: string;
  channel_type: string;
  status: string;
  sla_deadline: string | null;
  unread_count: number;
  last_message_at: string;
  contact_id: string;
  assigned_to: string | null;
  contacts: ContactRow;
  messages: { content: string }[];
}

interface MessageRow {
  id: string;
  sender_type: 'contact' | 'agent' | 'ai_bot';
  sender_id: string | null;
  content: string;
  created_at: string;
}

interface DealRow {
  id: string;
  title: string;
  value: number;
  stage: string;
}

const STATUS_FILTERS = [
  { id: 'all', label: 'Semua' },
  { id: 'unread', label: 'Belum dibaca' },
  { id: 'open', label: 'Aktif' },
  { id: 'resolved', label: 'Selesai' },
] as const;

type StatusFilter = (typeof STATUS_FILTERS)[number]['id'];

const QUICK_REPLIES = [
  { id: 'salam', text: (name: string) => `Halo ${name}, terima kasih sudah menghubungi kami. Ada yang bisa kami bantu?` },
  { id: 'jadwal', text: (name: string) => `Halo ${name}, kapan waktu yang nyaman untuk kami hubungi?` },
  { id: 'followup', text: (name: string) => `Halo ${name}, kami ingin menindaklanjuti penawaran sebelumnya. Ada yang ingin didiskusikan?` },
];

function Avatar({ name }: { name: string }) {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e9ebef] text-xs font-medium text-ink-2">
      {initials(name)}
    </span>
  );
}

function SlaLabel({ conversation, now }: { conversation: ConversationRow; now: number }) {
  if (conversation.status === 'resolved') {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-good">
        <Check size={12} strokeWidth={2} aria-hidden="true" /> Selesai
      </span>
    );
  }
  if (!conversation.sla_deadline) return null;
  const minutes = Math.round((new Date(conversation.sla_deadline).getTime() - now) / 60000);
  const abs = Math.abs(minutes);
  const span = abs < 60 ? `${abs} mnt` : abs < 1440 ? `${Math.round(abs / 60)} jam` : `${Math.round(abs / 1440)} hari`;
  return minutes >= 0 ? (
    <span className="whitespace-nowrap text-xs tabular-nums text-ink-3">Balas dalam {span}</span>
  ) : (
    <span className="whitespace-nowrap text-xs tabular-nums text-brand">Telat {span}</span>
  );
}

function Inbox() {
  const [supabase] = useState(() => createClient());
  const { tenant, canMutateRecords, isWithinPlanLimit } = useTenant();
  const members = useMembers(tenant?.id);
  const requestedContact = useSearchParams().get('contact');

  const [conversations, setConversations] = useState<ConversationRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [deals, setDeals] = useState<DealRow[]>([]);

  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [mobileChat, setMobileChat] = useState(Boolean(requestedContact));
  const [profileOpen, setProfileOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const [replyText, setReplyText] = useState('');
  const [draftingAi, setDraftingAi] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);

  const [simOpen, setSimOpen] = useState(false);
  const [simBusy, setSimBusy] = useState(false);
  const [simPhone, setSimPhone] = useState('6281399887766');
  const [simName, setSimName] = useState('Kevin Wijaya');
  const [simText, setSimText] = useState('Halo, boleh minta penawaran harga paket korporat?');

  const [dealOpen, setDealOpen] = useState(false);
  const [dealTitle, setDealTitle] = useState('');
  const [dealValue, setDealValue] = useState('');

  const streamRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  const activeConv =
    conversations.find((c) => c.id === selectedId) ||
    conversations.find((c) => c.contact_id === requestedContact) ||
    conversations[0] ||
    null;
  const activeId = activeConv?.id || '';
  const activeContactId = activeConv?.contact_id || '';

  // Pin the default chat so a new message elsewhere does not switch the view.
  useEffect(() => {
    if (!selectedId && activeId) setSelectedId(activeId);
  }, [activeId, selectedId]);

  const contactWithoutChat = Boolean(
    loaded && requestedContact && !conversations.some((c) => c.contact_id === requestedContact)
  );

  const loadConversations = useCallback(async () => {
    if (!tenant) return;
    const { data, error } = await supabase
      .from('conversations')
      .select('*, contacts(id, full_name, phone, email, tags), messages(content)')
      .eq('tenant_id', tenant.id)
      .order('last_message_at', { ascending: false })
      .order('created_at', { referencedTable: 'messages', ascending: false })
      .limit(1, { referencedTable: 'messages' });

    if (error) setNotice({ tone: 'error', text: `Percakapan gagal dimuat: ${error.message}` });
    setConversations(
      ((data || []) as unknown as ConversationRow[]).map((r) => ({
        ...r,
        contacts: Array.isArray(r.contacts) ? r.contacts[0] : r.contacts,
      }))
    );
    setLoaded(true);
  }, [supabase, tenant]);

  const loadMessages = useCallback(async () => {
    if (!tenant || !activeId) return [];
    const { data } = await supabase
      .from('messages')
      .select('id, sender_type, sender_id, content, created_at')
      .eq('tenant_id', tenant.id)
      .eq('conversation_id', activeId)
      .order('created_at', { ascending: true });
    return (data || []) as MessageRow[];
  }, [activeId, supabase, tenant]);

  const loadDeals = useCallback(async () => {
    if (!tenant || !activeContactId) return [];
    const { data } = await supabase
      .from('deals')
      .select('id, title, value, stage')
      .eq('tenant_id', tenant.id)
      .eq('contact_id', activeContactId)
      .order('created_at', { ascending: false });
    return (data || []) as DealRow[];
  }, [activeContactId, supabase, tenant]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  // Ignore a slow response when the user has already opened another chat.
  useEffect(() => {
    let cancelled = false;
    setMessages([]);
    loadMessages().then((rows) => !cancelled && setMessages(rows));
    return () => {
      cancelled = true;
    };
  }, [loadMessages]);

  useEffect(() => {
    let cancelled = false;
    setDeals([]);
    loadDeals().then((rows) => !cancelled && setDeals(rows));
    return () => {
      cancelled = true;
    };
  }, [loadDeals]);

  useEffect(() => {
    if (!tenant) return;
    let cancelled = false;
    const channel = supabase
      .channel(`tenant-inbox-${tenant.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages', filter: `tenant_id=eq.${tenant.id}` },
        (payload) => {
          const changed = payload.new as { conversation_id?: string };
          if (changed?.conversation_id === activeId) {
            loadMessages().then((rows) => !cancelled && setMessages(rows));
          }
          loadConversations();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'conversations', filter: `tenant_id=eq.${tenant.id}` },
        () => loadConversations()
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [activeId, loadConversations, loadMessages, supabase, tenant]);

  useEffect(() => {
    const stream = streamRef.current;
    if (stream) stream.scrollTop = stream.scrollHeight;
  }, [messages]);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return conversations.filter((c) => {
      if (channelFilter !== 'all' && c.channel_type !== channelFilter) return false;
      if (statusFilter === 'unread' && c.unread_count === 0) return false;
      if (statusFilter === 'open' && c.status === 'resolved') return false;
      if (statusFilter === 'resolved' && c.status !== 'resolved') return false;
      if (!query) return true;
      return [c.contacts?.full_name, c.contacts?.phone, c.messages?.[0]?.content, ...(c.contacts?.tags || [])]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  }, [channelFilter, conversations, search, statusFilter]);

  const updateConversation = async (id: string, patch: Partial<Pick<ConversationRow, 'status' | 'assigned_to' | 'unread_count'>>) => {
    if (!tenant || !canMutateRecords) return;
    setConversations((rows) => rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    const { error } = await supabase.from('conversations').update(patch).eq('id', id).eq('tenant_id', tenant.id);
    if (error) {
      setNotice({ tone: 'error', text: `Perubahan gagal disimpan: ${error.message}` });
      loadConversations();
    }
  };

  const openConversation = (conversation: ConversationRow) => {
    if (conversation.id !== activeId) {
      setReplyText('');
      setDealOpen(false);
    }
    setSelectedId(conversation.id);
    setMobileChat(true);
    if (conversation.unread_count > 0) updateConversation(conversation.id, { unread_count: 0 });
  };

  const toggleTag = async (tag: string) => {
    if (!tenant || !activeConv || !canMutateRecords) return;
    const current = activeConv.contacts.tags || [];
    const tags = current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag];
    const { error } = await supabase.from('contacts').update({ tags }).eq('id', activeConv.contact_id).eq('tenant_id', tenant.id);
    if (error) setNotice({ tone: 'error', text: `Tag gagal disimpan: ${error.message}` });
    loadConversations();
  };

  const handleSend = async () => {
    if (!tenant || !activeConv || !replyText.trim() || !canMutateRecords || sending) return;
    setSending(true);
    setNotice(null);
    const res = await fetch('/api/messages/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tenantId: tenant.id, conversationId: activeConv.id, content: replyText }),
    });
    const data = await res.json().catch(() => null);
    setSending(false);
    if (!res.ok) {
      setNotice({ tone: 'error', text: data?.error || 'Pesan gagal dikirim. Coba lagi.' });
      return;
    }
    setReplyText('');
    if (data?.deliveryMode !== 'live_api') {
      setNotice({ tone: 'error', text: 'Pesan tersimpan di Konekta, tetapi belum terkirim ke pelanggan. Periksa kredensial channel di Pengaturan.' });
    }
    setMessages(await loadMessages());
    loadConversations();
  };

  const handleAiDraft = async () => {
    if (!tenant || !activeConv) return;
    if (!isWithinPlanLimit('ai_draft')) {
      setNotice({ tone: 'info', text: 'Draf balasan AI tersedia di paket Pro dan Enterprise.' });
      return;
    }
    setDraftingAi(true);
    const res = await fetch('/api/ai/draft-reply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tenantId: tenant.id, conversationId: activeConv.id }),
    });
    const data = await res.json().catch(() => null);
    setDraftingAi(false);
    if (data?.draft) {
      setReplyText(data.draft);
      composerRef.current?.focus();
    } else {
      setNotice({ tone: 'error', text: data?.error || 'Draf AI gagal dibuat. Coba lagi.' });
    }
  };

  const handleSimulateIncoming = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant) return;
    setSimBusy(true);
    const res = await fetch('/api/messages/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tenantId: tenant.id, name: simName, phone: simPhone, text: simText }),
    });
    const data = await res.json().catch(() => null);
    setSimBusy(false);
    setSimOpen(false);
    if (!res.ok) {
      setNotice({ tone: 'error', text: data?.error || 'Simulasi pesan gagal.' });
      return;
    }
    setNotice({ tone: 'info', text: `Pesan contoh dari ${simName} masuk ke inbox.` });
    loadConversations();
    setMessages(await loadMessages());
  };

  const handleCreateDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !activeConv || !dealTitle.trim() || !canMutateRecords) return;
    const { error } = await supabase.from('deals').insert({
      tenant_id: tenant.id,
      contact_id: activeConv.contact_id,
      title: dealTitle.trim(),
      value: Number(dealValue) || 0,
      currency: 'IDR',
      stage: 'new_lead',
    });
    if (error) {
      setNotice({ tone: 'error', text: `Deal gagal dibuat: ${error.message}` });
      return;
    }
    setDealTitle('');
    setDealValue('');
    setDealOpen(false);
    setDeals(await loadDeals());
  };

  const contact = activeConv?.contacts;
  const contactName = contact?.full_name || 'Tanpa nama';
  const tagOptions = Array.from(new Set([...CONTACT_TAGS, ...(contact?.tags || [])]));

  return (
    <div className="anim-fade flex h-full overflow-hidden">
      {/* Conversation list */}
      <section
        aria-label="Daftar percakapan"
        className={`w-full shrink-0 flex-col border-r border-line bg-white md:flex md:w-80 xl:w-[360px] ${mobileChat ? 'hidden' : 'flex'}`}
      >
        <div className="space-y-3 border-b border-line p-4">
          <div className="flex h-9 items-center justify-between">
            <h1 className="text-base font-semibold">Inbox</h1>
            {canMutateRecords && (
              <button type="button" onClick={() => setSimOpen(true)} className="btn-quiet -mr-2">
                <MessageSquarePlus size={16} strokeWidth={1.5} aria-hidden="true" /> Simulasi chat
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              <Search size={16} strokeWidth={1.5} className="pointer-events-none absolute left-3 top-2.5 text-ink-3" aria-hidden="true" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Cari percakapan" placeholder="Cari" className="field pl-9" />
            </div>
            <select value={channelFilter} onChange={(e) => setChannelFilter(e.target.value)} aria-label="Filter channel" className="field w-[136px] shrink-0 px-2">
              <option value="all">Semua channel</option>
              {CHANNELS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <Segmented options={STATUS_FILTERS} value={statusFilter} onChange={setStatusFilter} label="Filter status" />
        </div>

        <div className="flex-1 overflow-y-auto">
          {visible.map((c) => {
            const active = c.id === activeId;
            return (
              <button
                key={c.id}
                type="button"
                aria-current={active ? 'true' : undefined}
                onClick={() => openConversation(c)}
                className={`relative flex w-full items-start gap-3 border-b border-line px-4 py-3 text-left transition-colors duration-150 ${
                  active ? 'bg-raised' : 'hover:bg-canvas'
                }`}
              >
                {active && <span className="anim-fade cut left-1.5 top-5 h-5" />}
                <Avatar name={c.contacts?.full_name || '?'} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className={`truncate text-[13px] leading-5 ${c.unread_count > 0 ? 'font-semibold' : 'font-medium'}`}>
                      {c.contacts?.full_name || 'Tanpa nama'}
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-ink-3">{formatRecent(c.last_message_at)}</span>
                  </span>
                  <span className="mt-0.5 flex items-center justify-between gap-2">
                    <span className={`truncate text-[13px] leading-5 ${c.unread_count > 0 ? 'text-ink' : 'text-ink-2'}`}>
                      {c.messages?.[0]?.content || 'Belum ada pesan'}
                    </span>
                    {c.unread_count > 0 && (
                      <span className="shrink-0 rounded bg-brand px-1.5 text-xs font-medium tabular-nums leading-5 text-white">
                        {c.unread_count}
                        <span className="sr-only"> belum dibaca</span>
                      </span>
                    )}
                  </span>
                  <span className="mt-1 flex items-center justify-between gap-2">
                    <ChannelLabel channel={c.channel_type} />
                    <SlaLabel conversation={c} now={now} />
                  </span>
                </span>
              </button>
            );
          })}
          {visible.length === 0 && (
            <p className="px-6 py-12 text-center text-[13px] leading-5 text-ink-3">
              {!loaded
                ? 'Memuat percakapan'
                : conversations.length === 0
                  ? 'Belum ada percakapan. Coba Simulasi chat untuk melihat alurnya.'
                  : 'Tidak ada percakapan yang cocok dengan filter ini'}
            </p>
          )}
        </div>
      </section>

      {/* Active chat */}
      <section aria-label="Percakapan aktif" className={`anim-forward min-w-0 flex-1 flex-col md:flex ${mobileChat ? 'flex' : 'hidden'}`}>
        {notice && (
          <div className="border-b border-line bg-white px-4 py-2">
            <Notice tone={notice.tone} onClose={() => setNotice(null)}>
              {notice.text}
            </Notice>
          </div>
        )}
        {contactWithoutChat && !notice && (
          <div className="border-b border-line bg-white px-4 py-2">
            <Notice>Kontak yang dibuka belum punya percakapan. Yang tampil adalah chat terbaru.</Notice>
          </div>
        )}
        {activeConv ? (
          <>
            <div className="flex min-h-16 items-center justify-between gap-3 border-b border-line bg-white px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <button type="button" onClick={() => setMobileChat(false)} aria-label="Kembali ke daftar chat" className="btn-quiet -ml-2 md:hidden">
                  <ArrowLeft size={18} strokeWidth={1.5} />
                </button>
                <span className="hidden sm:block">
                  <Avatar name={contactName} />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold leading-5">{contactName}</h2>
                  <ChannelLabel channel={activeConv.channel_type} />
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <select
                  value={activeConv.assigned_to || ''}
                  disabled={!canMutateRecords}
                  onChange={(e) => updateConversation(activeConv.id, { assigned_to: e.target.value || null })}
                  aria-label="Penanggung jawab"
                  className="field hidden w-40 px-2 sm:block"
                >
                  <option value="">Belum ditugaskan</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!canMutateRecords}
                  onClick={() => updateConversation(activeConv.id, { status: activeConv.status === 'resolved' ? 'open' : 'resolved' })}
                  className="btn-secondary"
                >
                  {activeConv.status === 'resolved' ? 'Buka lagi' : 'Selesai'}
                </button>
                <button type="button" onClick={() => setProfileOpen(true)} aria-label="Buka profil pelanggan" className="btn-secondary xl:hidden">
                  <UserRound size={16} strokeWidth={1.5} />
                </button>
              </div>
            </div>

            <div ref={streamRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-5 lg:px-6">
              {messages.map((m, i) => {
                const inbound = m.sender_type === 'contact';
                const bot = m.sender_type === 'ai_bot';
                const newDay = i === 0 || new Date(messages[i - 1].created_at).toDateString() !== new Date(m.created_at).toDateString();
                const author = inbound ? contactName : bot ? 'Balasan otomatis AI' : members.find((x) => x.id === m.sender_id)?.name || 'Tim';
                return (
                  <React.Fragment key={m.id}>
                    {newDay && <div className="py-1 text-center text-xs text-ink-3">{formatDay(m.created_at)}</div>}
                    <div className={`anim-rise flex ${inbound ? 'justify-start' : 'justify-end'}`}>
                      <div
                        className={`max-w-[85%] rounded-xl px-4 py-3 sm:max-w-[68%] ${
                          inbound
                            ? 'rounded-tl border border-line bg-white'
                            : bot
                              ? 'rounded-tr border border-[#d5d9e0] bg-[#e6e9ee]'
                              : 'rounded-tr bg-ink text-white'
                        }`}
                      >
                        <div className={`flex items-baseline justify-between gap-6 text-xs ${inbound || bot ? 'text-ink-3' : 'text-white/65'}`}>
                          <span className={bot ? 'text-ink-2' : ''}>{author}</span>
                          <span className="tabular-nums">{formatTime(m.created_at)}</span>
                        </div>
                        <div className="mt-1 whitespace-pre-wrap break-words text-sm leading-[22px]">{m.content}</div>
                      </div>
                    </div>
                  </React.Fragment>
                );
              })}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="border-t border-line bg-white p-4"
            >
              <div className="rounded-xl border border-line transition-colors duration-150 focus-within:border-ink">
                <textarea
                  ref={composerRef}
                  rows={2}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  disabled={!canMutateRecords}
                  aria-label="Tulis balasan"
                  placeholder={canMutateRecords ? 'Tulis balasan' : 'Peran viewer hanya bisa membaca'}
                  className="block w-full resize-none rounded-xl bg-transparent px-4 pt-3 text-sm leading-[22px] placeholder:text-ink-3 focus:outline-none"
                />
                <div className="flex items-center justify-between gap-2 p-2">
                  <div className="flex min-w-0 items-center gap-1 overflow-x-auto">
                    <button type="button" onClick={handleAiDraft} disabled={draftingAi || !canMutateRecords} className="btn-quiet">
                      <PenLine size={16} strokeWidth={1.5} aria-hidden="true" />
                      {draftingAi ? 'Menulis draf' : 'Draf AI'}
                    </button>
                    {QUICK_REPLIES.map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        disabled={!canMutateRecords}
                        onClick={() => {
                          setReplyText(q.text(contactName.replace(/\s*\(.*?\)/g, '')));
                          composerRef.current?.focus();
                        }}
                        className="btn-quiet font-normal"
                      >
                        /{q.id}
                      </button>
                    ))}
                  </div>
                  <button type="submit" disabled={sending || !canMutateRecords || !replyText.trim()} className="btn-primary">
                    <Send size={16} strokeWidth={1.5} aria-hidden="true" /> {sending ? 'Mengirim' : 'Kirim'}
                  </button>
                </div>
              </div>
            </form>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center px-6 text-center text-[13px] text-ink-3">
            {loaded ? 'Pilih percakapan untuk mulai membalas' : ''}
          </div>
        )}
      </section>

      {/* Contact profile */}
      {activeConv && contact && (
        <>
          {profileOpen && (
            <button type="button" aria-label="Tutup profil" onClick={() => setProfileOpen(false)} className="anim-fade fixed inset-0 z-40 bg-nav/50 xl:hidden" />
          )}
          <aside
            aria-label="Profil pelanggan"
            className={`anim-drawer w-80 shrink-0 flex-col gap-6 overflow-y-auto border-l border-line bg-white p-5 xl:static xl:z-auto xl:flex ${
              profileOpen ? 'fixed inset-y-0 right-0 z-50 flex max-w-[88vw]' : 'hidden'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-semibold leading-6">{contactName}</h2>
                <button type="button" onClick={() => setProfileOpen(false)} aria-label="Tutup profil" className="text-ink-3 hover:text-ink xl:hidden">
                  <X size={18} strokeWidth={1.5} />
                </button>
              </div>
              <dl className="mt-3 space-y-2 text-[13px]">
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-3">Telepon</dt>
                  <dd className="tabular-nums">{contact.phone || '-'}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-3">Email</dt>
                  <dd className="truncate">{contact.email || '-'}</dd>
                </div>
                <div className="flex justify-between gap-4 sm:hidden">
                  <dt className="text-ink-3">PIC</dt>
                  <dd>{members.find((m) => m.id === activeConv.assigned_to)?.name || 'Belum ditugaskan'}</dd>
                </div>
              </dl>
            </div>

            <div>
              <h3 className="text-[13px] font-medium">Tag</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {tagOptions.map((tag) => {
                  const on = (contact.tags || []).includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={on}
                      disabled={!canMutateRecords}
                      onClick={() => toggleTag(tag)}
                      className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs transition-colors duration-150 ${
                        on ? 'border-ink bg-ink text-white' : 'border-line text-ink-2 hover:bg-raised'
                      }`}
                    >
                      {on ? <Check size={12} strokeWidth={2} aria-hidden="true" /> : <Plus size={12} strokeWidth={2} aria-hidden="true" />}
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex h-9 items-center justify-between">
                <h3 className="text-[13px] font-medium">Deal</h3>
                {canMutateRecords && (
                  <button type="button" onClick={() => setDealOpen(!dealOpen)} className="btn-quiet -mr-2">
                    {dealOpen ? 'Batal' : 'Buat deal'}
                  </button>
                )}
              </div>
              {dealOpen && (
                <form onSubmit={handleCreateDeal} className="anim-rise mb-3 mt-1 space-y-2">
                  <input required autoFocus value={dealTitle} onChange={(e) => setDealTitle(e.target.value)} aria-label="Nama deal" placeholder="Nama deal" className="field" />
                  <input required type="number" min={0} value={dealValue} onChange={(e) => setDealValue(e.target.value)} aria-label="Nilai dalam rupiah" placeholder="Nilai (Rp)" className="field" />
                  <button type="submit" className="btn-primary w-full">
                    Simpan deal
                  </button>
                </form>
              )}
              <div className="divide-y divide-line border-t border-line">
                {deals.map((d) => (
                  <div key={d.id} className="py-3">
                    <div className="text-[13px] leading-5">{d.title}</div>
                    <div className="mt-1 flex justify-between gap-2 text-xs">
                      <span className="font-medium tabular-nums">{formatIdr(d.value)}</span>
                      <span className="text-ink-3">{stageLabel(d.stage)}</span>
                    </div>
                  </div>
                ))}
                {deals.length === 0 && <p className="py-3 text-[13px] text-ink-3">Belum ada deal untuk kontak ini</p>}
              </div>
            </div>
          </aside>
        </>
      )}

      {simOpen && (
        <Modal title="Simulasi chat masuk" onClose={() => setSimOpen(false)}>
          <form onSubmit={handleSimulateIncoming} className="space-y-4">
            <p className="text-[13px] leading-5 text-ink-2">
              Buat pesan contoh untuk mencoba inbox. Tidak ada pesan WhatsApp yang dikirim.
            </p>
            <label className="block">
              <span className="label">Nama pelanggan</span>
              <input required value={simName} onChange={(e) => setSimName(e.target.value)} className="field" />
            </label>
            <label className="block">
              <span className="label">Nomor WhatsApp</span>
              <input required inputMode="tel" value={simPhone} onChange={(e) => setSimPhone(e.target.value)} className="field tabular-nums" />
            </label>
            <label className="block">
              <span className="label">Isi pesan</span>
              <textarea required rows={3} value={simText} onChange={(e) => setSimText(e.target.value)} className="field" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSimOpen(false)} className="btn-secondary">
                Batal
              </button>
              <button type="submit" disabled={simBusy} className="btn-primary">
                {simBusy ? 'Memproses' : 'Masukkan pesan'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export default function InboxPage() {
  return (
    <Suspense>
      <Inbox />
    </Suspense>
  );
}
