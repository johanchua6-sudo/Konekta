import { NextResponse } from 'next/server';
import { createAdminSupabase } from '@/lib/supabase/admin';
import { isSecretMatch } from '@/lib/webhook-auth';

export async function POST(req: Request) {
  const expectedSecret = process.env.META_LEADS_WEBHOOK_SECRET;

  if (!expectedSecret) {
    console.error('META_LEADS_WEBHOOK_SECRET is not configured; rejecting lead webhook');
    return NextResponse.json({ error: 'Webhook is not configured' }, { status: 503 });
  }
  if (!isSecretMatch(req.headers.get('x-webhook-secret'), expectedSecret)) {
    return NextResponse.json({ error: 'Invalid webhook secret' }, { status: 401 });
  }

  const body = await req.json();
  const admin = createAdminSupabase();

  const tenantId = body.tenant_id || new URL(req.url).searchParams.get('tenant_id');
  if (!tenantId) {
    return NextResponse.json({ error: 'tenant_id is required' }, { status: 400 });
  }

  const fullName = String(body.full_name || body.name || 'Meta Ads Lead').trim();
  const phone = String(body.phone || body.phone_number || '').replace(/\D/g, '');
  const email = String(body.email || '').trim();
  const campaignName = String(body.campaign_name || 'Meta Instant Form').trim();
  const dealValue = Number(body.estimated_value || 15000000);

  const { data: contact, error: contactErr } = await admin
    .from('contacts')
    .insert({
      tenant_id: tenantId,
      full_name: fullName,
      phone: phone || null,
      email: email || null,
      source_channel: 'meta_leads',
      tags: ['Meta Ads', campaignName],
    })
    .select('*')
    .single();

  if (contactErr || !contact) {
    return NextResponse.json({ error: contactErr?.message || 'Contact insert failed' }, { status: 500 });
  }

  const { data: deal } = await admin
    .from('deals')
    .insert({
      tenant_id: tenantId,
      contact_id: contact.id,
      title: `${fullName} — ${campaignName}`,
      value: dealValue,
      currency: 'IDR',
      stage: 'new_lead',
    })
    .select('*')
    .single();

  await admin.from('audit_logs').insert({
    tenant_id: tenantId,
    action: 'webhook.meta_lead_captured',
    metadata: { contact_id: contact.id, deal_id: deal?.id, campaign: campaignName },
  });

  return NextResponse.json({ ok: true, contact_id: contact.id, deal_id: deal?.id });
}
