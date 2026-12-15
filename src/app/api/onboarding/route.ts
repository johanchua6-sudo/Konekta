import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';
import { createAdminSupabase } from '@/lib/supabase/admin';

export async function POST(req: Request) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized. Silakan login terlebih dahulu.' }, { status: 401 });
  }

  const body = await req.json();
  const name = String(body.name || '').trim();
  const rawSlug = String(body.slug || name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const planTier = ['starter', 'pro', 'enterprise'].includes(body.planTier)
    ? body.planTier
    : 'pro';
  const phoneNumberId = String(body.phoneNumberId || '').trim();
  const accessToken = String(body.accessToken || '').trim();

  if (!name || !rawSlug) {
    return NextResponse.json({ error: 'Nama workspace dan slug wajib diisi.' }, { status: 400 });
  }

  const admin = createAdminSupabase();

  await admin.from('profiles').upsert({
    id: user.id,
    email: user.email || '',
    full_name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Owner',
  });

  const { data: tenant, error: tenantErr } = await admin
    .from('tenants')
    .insert({
      name,
      slug: `${rawSlug}-${Math.random().toString(36).slice(2, 6)}`,
      plan_tier: planTier,
      subscription_status: 'trialing',
    })
    .select('*')
    .single();

  if (tenantErr || !tenant) {
    return NextResponse.json(
      { error: tenantErr?.message || 'Gagal membuat tenant. Pastikan schema.sql sudah dijalankan di Supabase.' },
      { status: 400 }
    );
  }

  await admin.from('tenant_members').insert({
    tenant_id: tenant.id,
    user_id: user.id,
    role: 'owner',
    status: 'active',
  });

  await admin.from('channels').insert({
    tenant_id: tenant.id,
    type: 'whatsapp',
    name: 'WhatsApp Business Primary',
    credentials_json: {
      phone_number_id: phoneNumberId,
      access_token: accessToken,
      ai_auto_reply: true,
    },
    is_active: true,
  });

  const { data: contact } = await admin
    .from('contacts')
    .insert({
      tenant_id: tenant.id,
      full_name: 'Nadia Pratama (Contoh)',
      phone: '6281288901122',
      email: 'nadia@mentari-retail.co.id',
      source_channel: 'whatsapp',
      tags: ['Hot Lead', 'VIP'],
    })
    .select('*')
    .single();

  if (contact) {
    const { data: conv } = await admin
      .from('conversations')
      .insert({
        tenant_id: tenant.id,
        contact_id: contact.id,
        channel_type: 'whatsapp',
        status: 'open',
        assigned_to: user.id,
        unread_count: 1,
        sla_deadline: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      })
      .select('*')
      .single();

    if (conv) {
      await admin.from('messages').insert({
        tenant_id: tenant.id,
        conversation_id: conv.id,
        sender_type: 'contact',
        content: 'Halo tim! Kami tertarik paket berlangganan untuk 12 cabang operasional kami. Boleh minta proposalnya?',
      });
    }

    await admin.from('deals').insert({
      tenant_id: tenant.id,
      contact_id: contact.id,
      title: 'Lisensi Tahunan PT Mentari Retailindo',
      value: 48000000,
      currency: 'IDR',
      stage: 'negotiation',
      assigned_to: user.id,
    });
  }

  await admin.from('audit_logs').insert({
    tenant_id: tenant.id,
    actor_id: user.id,
    action: 'tenant.created',
    metadata: { plan_tier: planTier },
  });

  return NextResponse.json({ tenant });
}
