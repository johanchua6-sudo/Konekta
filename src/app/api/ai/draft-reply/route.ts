import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';
import { generateGeminiReply } from '@/lib/gemini';

export async function POST(req: Request) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { tenantId, conversationId } = await req.json();
  if (!tenantId || !conversationId) {
    return NextResponse.json({ error: 'tenantId and conversationId are required' }, { status: 400 });
  }

  const { data: conv } = await supabase
    .from('conversations')
    .select('id, channel_type, contacts(full_name)')
    .eq('id', conversationId)
    .eq('tenant_id', tenantId)
    .single();

  if (!conv) {
    return NextResponse.json({ error: 'Conversation not found or access denied' }, { status: 404 });
  }

  const { data: history } = await supabase
    .from('messages')
    .select('sender_type, content, created_at')
    .eq('conversation_id', conversationId)
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false })
    .limit(10);

  try {
    const transcript = (history || [])
      .reverse()
      .map((m) => `[${m.sender_type.toUpperCase()}]: ${m.content}`)
      .join('\n');

    const draft = await generateGeminiReply(
      `You are a senior customer success & sales specialist using Konekta CRM.
Match the language used by the customer (Indonesian or English). Write ONE concise, polite, conversion-oriented reply ready to send (plain text only, no surrounding quotes).

Channel: ${conv.channel_type}
Transcript:
${transcript}`
    );

    return NextResponse.json({ draft });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate AI draft';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
