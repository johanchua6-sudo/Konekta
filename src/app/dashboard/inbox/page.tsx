'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Sparkles, Send, Zap, PlusCircle, Clock } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useTenant } from '@/context/TenantContext';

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
  contacts: ContactRow;
}

interface MessageRow {
  id: string;
  sender_type: 'contact' | 'agent' | 'ai_bot';
  content: string;
  created_at: string;
}

export default function OmnichannelInboxPage() {
  const [supabase] = useState(() => createClient());
  const { tenant, canMutateRecords, isWithinPlanLimit } = useTenant();

  const [conversations, setConversations] = useState<ConversationRow[]>([]);
  const [activeConvId, setActiveConvId] = useState<string>('');
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [replyText, setReplyText] = useState('');
  const [draftingAi, setDraftingAi] = useState(false);
  const [sending, setSending] = useState(false);

  const [simOpen, setSimOpen] = useState(false);
  const [simPhone, setSimPhone] = useState('6281399887766');
  const [simName, setSimName] = useState('Kevin Wijaya');
  const [simText, setSimText] = useState('Halo, boleh minta penawaran harga paket korporat?');

  const [dealTitle, setDealTitle] = useState('');
  const [dealValue, setDealValue] = useState('15000000');
  const [toast, setToast] = useState('');

  const loadConversations = useCallback(async () => {
    if (!tenant) return;
    const { data } = await supabase
      .from('conversations')
      .select('*, contacts(id, full_name, phone, email, tags)')
      .eq('tenant_id', tenant.id)
      .order('last_message_at', { ascending: false });

    const rows = ((data || []) as unknown as ConversationRow[]).map((r) => ({
      ...r,
      contacts: Array.isArray(r.contacts) ? r.contacts[0] : r.contacts,
    }));
    setConversations(rows);
    if (!activeConvId && rows.length > 0) {
      setActiveConvId(rows[0].id);
    }
  }, [activeConvId, supabase, tenant]);

  const loadMessages = useCallback(async () => {
    if (!tenant || !activeConvId) return;
    const { data } = await supabase
      .from('messages')
      .select('id, sender_type, content, created_at')
      .eq('tenant_id', tenant.id)
      .eq('conversation_id', activeConvId)
      .order('created_at', { ascending: true });
    setMessages((data || []) as MessageRow[]);
  }, [activeConvId, supabase, tenant]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  useEffect(() => {
    if (!tenant) return;
    const channel = supabase
      .channel(`tenant-inbox-${tenant.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages', filter: `tenant_id=eq.${tenant.id}` },
        (payload) => {
          const newMsg = payload.new as MessageRow & { conversation_id?: string };
          if (newMsg?.conversation_id === activeConvId) {
            loadMessages();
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
      supabase.removeChannel(channel);
    };
  }, [activeConvId, loadConversations, loadMessages, supabase, tenant]);

  const activeConv = conversations.find((c) => c.id === activeConvId) || null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !activeConv || !replyText.trim() || !canMutateRecords) return;
    setSending(true);
    const res = await fetch('/api/messages/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tenantId: tenant.id,
        conversationId: activeConv.id,
        content: replyText,
      }),
    });
    setSending(false);
    if (res.ok) {
      setReplyText('');
      loadMessages();
    }
  };

  const handleAiDraft = async () => {
    if (!tenant || !activeConv) return;
    if (!isWithinPlanLimit('ai_draft')) {
      setToast('Fitur AI Draft Reply memerlukan paket Pro atau Enterprise.');
      return;
    }
    setDraftingAi(true);
    const res = await fetch('/api/ai/draft-reply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tenantId: tenant.id, conversationId: activeConv.id }),
    });
    const data = await res.json();
    setDraftingAi(false);
    if (data.draft) {
      setReplyText(data.draft);
    } else if (data.error) {
      setToast(data.error);
    }
  };

  const handleSimulateIncoming = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant) return;
    await fetch('/api/webhooks/whatsapp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        entry: [
          {
            changes: [
              {
                value: {
                  tenant_id: tenant.id,
                  contacts: [{ profile: { name: simName } }],
                  messages: [{ id: `wamid.${Date.now()}`, from: simPhone, type: 'text', text: { body: simText } }],
                },
              },
            ],
          },
        ],
      }),
    });
    setSimOpen(false);
    setToast('Pesan masuk berhasil disimulasikan lewat webhook!');
    loadConversations();
    loadMessages();
  };

  const handleCreateQuickDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !activeConv || !dealTitle.trim() || !canMutateRecords) return;
    await supabase.from('deals').insert({
      tenant_id: tenant.id,
      contact_id: activeConv.contact_id,
      title: dealTitle.trim(),
      value: Number(dealValue) || 0,
      currency: 'IDR',
      stage: 'new_lead',
    });
    setDealTitle('');
    setToast('Kartu Deal baru ditambahkan ke Kanban Sales CRM!');
  };

  const formatSlaRemaining = (deadline: string | null) => {
    if (!deadline) return 'SLA OK';
    const diffMin = Math.round((new Date(deadline).getTime() - Date.now()) / 60000);
    return diffMin >= 0 ? `SLA ${diffMin}m` : `Breached ${Math.abs(diffMin)}m`;
  };

  return (
    <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 h-[calc(100vh-56px)] md:h-screen overflow-hidden">
      <div className="lg:col-span-3 bg-[#13161C] border-r border-white/10 flex flex-col overflow-hidden">
        <div className="p-3.5 border-b border-white/10 flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">Omnichannel Inbox</h2>
          <button
            type="button"
            onClick={() => setSimOpen(true)}
            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold flex items-center gap-1"
          >
            <Zap className="w-3 h-3" /> Simulate Chat
          </button>
        </div>

        {toast && (
          <div className="mx-3 mt-2 p-2 rounded-lg bg-white/5 border border-white/10 text-[11px] text-emerald-300">
            {toast}
          </div>
        )}

        <div className="flex-1 overflow-y-auto divide-y divide-white/5">
          {conversations.map((c) => {
            const slaText = formatSlaRemaining(c.sla_deadline);
            const breached = slaText.startsWith('Breached');
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveConvId(c.id)}
                className={`w-full text-left p-3.5 transition ${
                  c.id === activeConvId ? 'bg-white/10 border-l-2 border-l-red-500' : 'hover:bg-white/5'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white truncate">
                    {c.contacts?.full_name || 'Unknown Contact'}
                  </span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-medium flex items-center gap-1 ${
                      breached ? 'bg-red-500/20 text-red-300' : 'bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    <Clock className="w-2.5 h-2.5" /> {slaText}
                  </span>
                </div>
                <div className="flex items-center justify-between mt-1.5 text-[11px] text-slate-400">
                  <span className="uppercase px-1.5 py-0.5 rounded bg-white/5 text-[10px]">
                    {c.channel_type}
                  </span>
                  {c.unread_count > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-red-600 text-white text-[10px] font-bold">
                      {c.unread_count}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="lg:col-span-6 bg-[#0B0D11] flex flex-col overflow-hidden">
        {activeConv ? (
          <>
            <div className="px-4 py-3 bg-[#13161C] border-b border-white/10 flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-white">{activeConv.contacts?.full_name}</div>
                <div className="text-[11px] text-slate-400">
                  {activeConv.contacts?.phone || activeConv.contacts?.email} • {activeConv.channel_type.toUpperCase()}
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (!tenant || !canMutateRecords) return;
                  const next = activeConv.status === 'resolved' ? 'open' : 'resolved';
                  await supabase.from('conversations').update({ status: next }).eq('id', activeConv.id);
                  loadConversations();
                }}
                className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-200"
              >
                {activeConv.status === 'resolved' ? 'Reopen' : 'Resolve'}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.map((m) => {
                const inbound = m.sender_type === 'contact';
                return (
                  <div key={m.id} className={`flex ${inbound ? 'justify-start' : 'justify-end'}`}>
                    <div
                      className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        inbound
                          ? 'bg-[#13161C] border border-white/10 text-slate-100'
                          : m.sender_type === 'ai_bot'
                          ? 'bg-indigo-950/90 border border-indigo-500/40 text-indigo-100'
                          : 'bg-red-600 text-white'
                      }`}
                    >
                      <div className="text-[10px] opacity-70 mb-0.5 uppercase font-semibold">
                        {m.sender_type}
                      </div>
                      <div className="whitespace-pre-wrap">{m.content}</div>
                    </div>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleSend} className="p-3 bg-[#13161C] border-t border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={handleAiDraft}
                  disabled={draftingAi}
                  className="px-2.5 py-1 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-medium text-slate-200 flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 text-red-400" />
                  {draftingAi ? 'Generating Draft...' : 'AI Draft Reply'}
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  disabled={!canMutateRecords}
                  placeholder={canMutateRecords ? 'Tulis pesan balasan...' : 'Mode Viewer (Read-only)'}
                  className="flex-1 px-3.5 py-2 rounded-xl bg-[#0B0D11] border border-white/10 text-xs text-white focus:outline-none focus:border-red-500"
                />
                <button
                  type="submit"
                  disabled={sending || !canMutateRecords}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" /> Send
                </button>
              </div>
            </form>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-xs text-slate-500">
            Pilih percakapan atau klik Simulate Chat untuk menguji aliran pesan real-time.
          </div>
        )}
      </div>

      <div className="lg:col-span-3 bg-[#13161C] border-l border-white/10 p-4 space-y-5 overflow-y-auto">
        {activeConv && (
          <>
            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Contact Profile</div>
              <div className="text-sm font-bold text-white">{activeConv.contacts?.full_name}</div>
              <div className="text-xs text-slate-400">{activeConv.contacts?.phone || '-'}</div>
              <div className="text-xs text-slate-400">{activeConv.contacts?.email || '-'}</div>
              <div className="flex flex-wrap gap-1 pt-2">
                {(activeConv.contacts?.tags || []).map((t) => (
                  <span key={t} className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-[10px] text-slate-300">
                    {t}
                  </span>
                ))}
              </div>
            </div>

            <form onSubmit={handleCreateQuickDeal} className="p-3.5 rounded-xl bg-[#0B0D11] border border-white/10 space-y-3 text-xs">
              <div className="font-bold text-white flex items-center gap-1.5">
                <PlusCircle className="w-3.5 h-3.5 text-red-500" /> Quick Create CRM Deal
              </div>
              <input
                type="text"
                required
                value={dealTitle}
                onChange={(e) => setDealTitle(e.target.value)}
                placeholder="Judul prospek / penawaran"
                className="w-full px-3 py-2 rounded-lg bg-[#13161C] border border-white/10 text-white"
              />
              <input
                type="number"
                required
                value={dealValue}
                onChange={(e) => setDealValue(e.target.value)}
                placeholder="Nilai IDR"
                className="w-full px-3 py-2 rounded-lg bg-[#13161C] border border-white/10 text-white"
              />
              <button
                type="submit"
                disabled={!canMutateRecords}
                className="w-full py-2 rounded-lg bg-white/10 hover:bg-white/15 text-white font-semibold"
              >
                Push to Kanban Pipeline
              </button>
            </form>
          </>
        )}
      </div>

      {simOpen && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSimulateIncoming}
            className="w-full max-w-md rounded-2xl bg-[#13161C] border border-white/10 p-5 space-y-3.5 text-xs"
          >
            <h3 className="text-sm font-bold text-white">Simulate Incoming WhatsApp Webhook</h3>
            <input
              type="text"
              required
              value={simName}
              onChange={(e) => setSimName(e.target.value)}
              placeholder="Customer Name"
              className="w-full px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-white"
            />
            <input
              type="text"
              required
              value={simPhone}
              onChange={(e) => setSimPhone(e.target.value)}
              placeholder="62812xxxx"
              className="w-full px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-white font-mono"
            />
            <textarea
              rows={3}
              required
              value={simText}
              onChange={(e) => setSimText(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSimOpen(false)}
                className="px-3 py-2 rounded-lg bg-white/5 text-slate-300"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold">
                Trigger Webhook
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
