import { NextResponse } from 'next/server';
import { createAdminSupabase } from '@/lib/supabase/admin';
import { processInboundWhatsAppMessages } from '@/lib/whatsapp-inbound';
import { isValidMetaSignature } from '@/lib/webhook-auth';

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
  const appSecret = process.env.META_APP_SECRET;
  if (!appSecret) {
    console.error('META_APP_SECRET is not configured; rejecting WhatsApp webhook');
    return NextResponse.json({ error: 'Webhook is not configured' }, { status: 503 });
  }

  // The signature covers the exact bytes Meta sent, so verify before parsing.
  const rawBody = Buffer.from(await req.arrayBuffer());
  if (!isValidMetaSignature(rawBody, req.headers.get('x-hub-signature-256'), appSecret)) {
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 });
  }

  const payload = JSON.parse(rawBody.toString('utf8'));
  const admin = createAdminSupabase();

  for (const entry of payload?.entry || []) {
    for (const change of entry?.changes || []) {
      const value = change?.value;
      const phoneNumberId = value?.metadata?.phone_number_id;
      const incomingMessages = value?.messages || [];
      if (!incomingMessages.length) continue;

      if (!phoneNumberId) continue;

      const { data: channelRecord } = await admin
        .from('channels')
        .select('*')
        .eq('type', 'whatsapp')
        .contains('credentials_json', { phone_number_id: String(phoneNumberId) })
        .limit(1)
        .maybeSingle();
      if (!channelRecord) continue;

      const profileName = value?.contacts?.[0]?.profile?.name || 'Pelanggan WhatsApp';

      await processInboundWhatsAppMessages({
        admin,
        tenantId: channelRecord.tenant_id,
        channel: channelRecord,
        profileName,
        messages: incomingMessages,
        deliverReplies: true,
      });
    }
  }

  return NextResponse.json({ received: true });
}
