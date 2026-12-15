import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';
import { createAdminSupabase } from '@/lib/supabase/admin';

export async function POST(req: Request) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { tenantId, conversationId, content } = await req.json();
  const cleanText = String(content || '').trim();
  if (!tenantId || !conversationId || !cleanText) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
  }

  const { data: member } = await supabase
    .from('tenant_members')
    .select('role')
    .eq('tenant_id', tenantId)
    .eq('user_id', user.id)
    .eq('status', 'active')
    .single();

  if (!member || !['owner', 'admin', 'agent'].includes(member.role)) {
    return NextResponse.json({ error: 'Insufficient role permissions to send messages' }, { status: 403 });
  }

  const { data: conv } = await supabase
    .from('conversations')
    .select('*, contacts(phone, email, full_name)')
    .eq('id', conversationId)
    .eq('tenant_id', tenantId)
    .single();

  if (!conv) {
    return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
  }

  const admin = createAdminSupabase();
  const { data: channel } = await admin
    .from('channels')
    .select('credentials_json, is_active')
    .eq('tenant_id', tenantId)
    .eq('type', conv.channel_type)
    .eq('is_active', true)
    .limit(1)
    .maybeSingle();

  let externalMsgId: string | null = null;
  let deliveryMode: 'live_api' | 'simulated' = 'simulated';
  const creds = (channel?.credentials_json || {}) as Record<string, string>;
  const contactObj = Array.isArray(conv.contacts) ? conv.contacts[0] : conv.contacts;
  const recipientPhone = String(contactObj?.phone || '').replace(/\D/g, '');

  if (conv.channel_type === 'whatsapp' && creds.phone_number_id && creds.access_token && recipientPhone) {
    try {
      const waRes = await fetch(
        `https://graph.facebook.com/v21.0/${creds.phone_number_id}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${creds.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: recipientPhone,
            type: 'text',
            text: { body: cleanText },
          }),
        }
      );
      const waData = await waRes.json();
      if (waRes.ok) {
        externalMsgId = waData?.messages?.[0]?.id || null;
        deliveryMode = 'live_api';
      }
    } catch (err) {
      console.error('WhatsApp Graph API dispatch fallback:', err);
    }
  }

  const { data: savedMsg, error: msgErr } = await supabase
    .from('messages')
    .insert({
      tenant_id: tenantId,
      conversation_id: conversationId,
      sender_type: 'agent',
      sender_id: user.id,
      content: cleanText,
      external_msg_id: externalMsgId,
    })
    .select('*')
    .single();

  if (msgErr) {
    return NextResponse.json({ error: msgErr.message }, { status: 500 });
  }

  await supabase
    .from('conversations')
    .update({
      last_message_at: new Date().toISOString(),
      unread_count: 0,
      status: 'open',
    })
    .eq('id', conversationId)
    .eq('tenant_id', tenantId);

  return NextResponse.json({ message: savedMsg, deliveryMode });
}
