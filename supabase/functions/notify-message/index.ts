// Called by a Supabase Database Webhook on INSERT into public.messages (see docs/SETUP.md).
// Sends the other person in the conversation a push notification.
import { adminClient, env, json, secretMatches } from '../_shared/http.ts';
import { preview, pushToUser } from '../_shared/push.ts';

type Payload = {
  type: 'INSERT' | 'UPDATE' | 'DELETE';
  table: string;
  record: { id: string; conversation_id: string; sender_id: string; body: string | null; image_path: string | null };
};

Deno.serve(async (req) => {
  if (!secretMatches(req.headers.get('x-webhook-secret'), env('WEBHOOK_SECRET'))) return new Response('Forbidden', { status: 403 });
  const payload = (await req.json().catch(() => null)) as Payload | null;
  if (!payload || payload.type !== 'INSERT' || payload.table !== 'messages') return json({ skipped: true });

  const admin = adminClient();
  const m = payload.record;
  const { data: c } = await admin.from('conversations').select('buyer_id, seller_id').eq('id', m.conversation_id).maybeSingle();
  if (!c) return json({ skipped: true });
  const recipient = m.sender_id === c.buyer_id ? c.seller_id : c.buyer_id;
  const { data: sender } = await admin.from('profiles').select('display_name, farm_name').eq('id', m.sender_id).maybeSingle();
  const name = sender?.farm_name || sender?.display_name || 'New message';

  await pushToUser(admin, recipient, {
    title: name,
    body: m.body ? preview(m.body) : 'Sent a photo',
    url: `/chat/${m.conversation_id}`,
  });
  return json({ sent: true });
});
