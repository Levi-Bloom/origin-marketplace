// Run on a schedule (see docs/SETUP.md). Pays sellers whose buyers didn't report a problem in time.
import { adminClient, env, json, secretMatches } from '../_shared/http.ts';
import { releaseToSeller, type Order } from '../_shared/orders.ts';

Deno.serve(async (req) => {
  if (!secretMatches(req.headers.get('x-cron-secret'), env('CRON_SECRET'))) return new Response('Forbidden', { status: 403 });
  const admin = adminClient();
  const { data: due, error } = await admin
    .from('orders')
    .select('*')
    .eq('status', 'picked_up')
    .lte('release_after', new Date().toISOString())
    .limit(50);
  if (error) return json({ error: error.message }, 500);

  let released = 0;
  const failed: string[] = [];
  for (const order of (due ?? []) as Order[]) {
    try {
      await releaseToSeller(admin, order);
      released++;
    } catch (e) {
      console.error('release failed', order.id, e);
      failed.push(order.id);
    }
  }
  return json({ released, failed });
});
