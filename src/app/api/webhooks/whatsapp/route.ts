import { NextResponse } from 'next/server';
import { createAdminSupabase } from '@/lib/supabase/admin';
import { generateGeminiReply } from '@/lib/gemini';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  if (mode === 'subscribe' && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new Response(challenge || '', { status: 200 });
  }
  return NextResponse.json({ error: 'Verification failed' }, { status: 403 });
}

export async function POST(req: Request) {
  const payload = await req.json();
  const admin = createAdminSupabase();

  for (const entry of payload?.entry || []) {
    for (const change of entry?.changes || []) {
      const value = change?.value;
      const phoneNumberId = value?.metadata?.phone_number_id;
      const incomingMessages = value?.messages || [];
      if (!incomingMessages.length) continue;

      let channelRecord = null;
      if (value?.tenant_id) {
        const { data } = await admin
          .from('channels')
          .select('*')
          .eq('tenant_id', value.tenant_id)
          .eq('type', 'whatsapp')
          .limit(1)
          .maybeSingle();
        channelRecord = data;
      } else if (phoneNumberId) {
        const { data } = await admin
          .from('channels')
          .select('*')
          .eq('type', 'whatsapp')
          .contains('credentials_json', { phone_number_id: String(phoneNumberId) })
          .limit(1)
          .maybeSingle();
        channelRecord = data;
      }

      const tenantId = value?.tenant_id || channelRecord?.tenant_id;
      if (!tenantId) continue;

      const profileName = value?.contacts?.[0]?.profile?.name || 'Pelanggan WhatsApp';

      for (const msg of incomingMessages) {
        const fromPhone = String(msg.from || '').replace(/\D/g, '');
        const textBody = msg?.text?.body || `[${msg.type || 'media'}]`;
        if (!fromPhone) continue;

        let { data: contact } = await admin
          .from('contacts')
          .select('*')
          .eq('tenant_id', tenantId)
          .eq('phone', fromPhone)
          .maybeSingle();

        if (!contact) {
          const { data: created } = await admin
            .from('contacts')
            .insert({
              tenant_id: tenantId,
              full_name: profileName,
              phone: fromPhone,
              source_channel: 'whatsapp',
              tags: ['Inbound WA'],
            })
            .select('*')
            .single();
          contact = created;
        }
        if (!contact) continue;

        let { data: conversation } = await admin
          .from('conversations')
          .select('*')
          .eq('tenant_id', tenantId)
          .eq('contact_id', contact.id)
          .neq('status', 'resolved')
          .order('last_message_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        const nowIso = new Date().toISOString();
        const slaIso = new Date(Date.now() + 30 * 60 * 1000).toISOString();

        if (!conversation) {
          const { data: newConv } = await admin
            .from('conversations')
            .insert({
              tenant_id: tenantId,
              contact_id: contact.id,
              channel_type: 'whatsapp',
              status: 'open',
              unread_count: 1,
              sla_deadline: slaIso,
              last_message_at: nowIso,
            })
            .select('*')
            .single();
          conversation = newConv;
        } else {
          await admin
            .from('conversations')
            .update({
              unread_count: (conversation.unread_count || 0) + 1,
              last_message_at: nowIso,
              sla_deadline: slaIso,
            })
            .eq('id', conversation.id);
        }
        if (!conversation) continue;

        await admin.from('messages').insert({
          tenant_id: tenantId,
          conversation_id: conversation.id,
          sender_type: 'contact',
          content: textBody,
          external_msg_id: msg.id || null,
        });

        const creds = (channelRecord?.credentials_json || {}) as Record<string, unknown>;
        if (creds.ai_auto_reply && process.env.GEMINI_API_KEY) {
          try {
            const botText = await generateGeminiReply(
              `Pelanggan "${contact.full_name}" mengirim pesan WhatsApp: "${textBody}". Balas dalam 1-3 kalimat Bahasa Indonesia yang ramah, jelas, dan membantu sebagai asisten layanan pelanggan resmi.`
            );

            if (botText) {
              let externalId: string | null = null;
              if (creds.phone_number_id && creds.access_token) {
                const graphRes = await fetch(
                  `https://graph.facebook.com/v21.0/${creds.phone_number_id}/messages`,
                  {
                    method: 'POST',
                    headers: {
                      Authorization: `Bearer ${creds.access_token}`,
                      'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                      messaging_product: 'whatsapp',
                      to: fromPhone,
                      type: 'text',
                      text: { body: botText },
                    }),
                  }
                );
                const graphJson = await graphRes.json();
                externalId = graphJson?.messages?.[0]?.id || null;
              }

              await admin.from('messages').insert({
                tenant_id: tenantId,
                conversation_id: conversation.id,
                sender_type: 'ai_bot',
                content: botText,
                external_msg_id: externalId,
              });
            }
          } catch (err) {
            console.error('AI auto-reply skipped:', err);
          }
        }
      }
    }
  }

  return NextResponse.json({ received: true });
}
