import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';
import { createAdminSupabase } from '@/lib/supabase/admin';
import { processInboundWhatsAppMessages } from '@/lib/whatsapp-inbound';

export async function POST(req: Request) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { tenantId, name, phone, text } = await req.json();
  const cleanPhone = String(phone || '').replace(/\D/g, '');
  const cleanText = String(text || '').trim();
  if (!tenantId || !cleanPhone || !cleanText) {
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
    return NextResponse.json({ error: 'Insufficient role permissions to simulate messages' }, { status: 403 });
  }

  const admin = createAdminSupabase();
  const { data: channel } = await admin
    .from('channels')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('type', 'whatsapp')
    .limit(1)
    .maybeSingle();

  await processInboundWhatsAppMessages({
    admin,
    tenantId,
    channel,
    profileName: String(name || '').trim() || 'Pelanggan WhatsApp',
    messages: [{ id: `simulated.${Date.now()}`, from: cleanPhone, type: 'text', text: { body: cleanText } }],
    deliverReplies: false,
  });

  return NextResponse.json({ ok: true });
}
