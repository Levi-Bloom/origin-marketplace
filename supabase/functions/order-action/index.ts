// Everything that moves an order after payment:
//   seller: mark_picked_up, cancel (refund before pickup)
//   buyer:  confirm (release now), dispute (before release)
//   admin:  resolve_refund, resolve_release (disputed orders)
import { releaseHoursFromEnv } from '../_shared/fees.ts';
import { adminClient, HttpError, json, readJson, requireUser, serve } from '../_shared/http.ts';
import { claim, listingTitle, loadOrder, refundBuyer, releaseToSeller } from '../_shared/orders.ts';
import { pushToUser } from '../_shared/push.ts';

type Action = 'mark_picked_up' | 'cancel' | 'confirm' | 'dispute' | 'resolve_refund' | 'resolve_release';
type Body = { order_id?: string; action?: Action; reason?: string };

serve(async (req) => {
  const user = await requireUser(req);
  const { order_id, action, reason } = await readJson<Body>(req);
  if (!order_id || !action) throw new HttpError(400, 'bad_request', 'Missing order or action.');
  const admin = adminClient();
  const order = await loadOrder(admin, order_id);
  const isBuyer = order.buyer_id === user.id;
  const isSeller = order.seller_id === user.id;
  const { data: adminRow } = await admin.from('admins').select('user_id').eq('user_id', user.id).maybeSingle();
  const isAdmin = !!adminRow;
  const now = new Date();
  const title = await listingTitle(admin, order.listing_id);
  const wrongState = () => new HttpError(409, 'wrong_state', 'This order has already moved on. Pull to refresh.');

  switch (action) {
    case 'mark_picked_up': {
      if (!isSeller) throw new HttpError(403, 'forbidden', 'Only the seller can do that.');
      const hours = releaseHoursFromEnv(Deno.env.get('RELEASE_AFTER_HOURS'));
      const releaseAfter = new Date(now.getTime() + hours * 3_600_000).toISOString();
      if (!(await claim(admin, order.id, ['paid'], { status: 'picked_up', picked_up_at: now.toISOString(), release_after: releaseAfter }))) throw wrongState();
      await pushToUser(admin, order.buyer_id, {
        title: 'Picked up?',
        body: `The seller marked ${title} as picked up. Confirm, or report a problem within ${hours} hours.`,
        url: `/order/${order.id}`,
      });
      break;
    }
    case 'cancel': {
      if (!isSeller) throw new HttpError(403, 'forbidden', 'Only the seller can cancel.');
      if (order.status !== 'paid') throw wrongState();
      await refundBuyer(admin, order, 'seller_canceled');
      break;
    }
    case 'confirm': {
      if (!isBuyer) throw new HttpError(403, 'forbidden', 'Only the buyer can confirm pickup.');
      if (order.status !== 'paid' && order.status !== 'picked_up') throw wrongState();
      if (order.status === 'paid') await claim(admin, order.id, ['paid'], { status: 'picked_up', picked_up_at: now.toISOString() });
      await releaseToSeller(admin, order);
      break;
    }
    case 'dispute': {
      if (!isBuyer) throw new HttpError(403, 'forbidden', 'Only the buyer can report a problem.');
      const text = (reason ?? '').trim();
      if (text.length < 5) throw new HttpError(400, 'reason_required', 'Tell us what went wrong.');
      if (order.release_after && new Date(order.release_after) < now) {
        throw new HttpError(409, 'too_late', 'The time to report a problem has passed. Contact support.');
      }
      if (!(await claim(admin, order.id, ['paid', 'picked_up'], { status: 'disputed', disputed_at: now.toISOString(), dispute_reason: text.slice(0, 2000) }))) throw wrongState();
      await pushToUser(admin, order.seller_id, {
        title: 'Problem reported',
        body: `The buyer reported a problem with ${title}. Payment is on hold while we look into it.`,
        url: `/order/${order.id}`,
      });
      break;
    }
    case 'resolve_refund':
    case 'resolve_release': {
      if (!isAdmin) throw new HttpError(403, 'forbidden', 'Admins only.');
      if (order.status !== 'disputed') throw wrongState();
      if (action === 'resolve_refund') await refundBuyer(admin, order, 'dispute_resolved_for_buyer');
      else await releaseToSeller(admin, order);
      break;
    }
    default:
      throw new HttpError(400, 'bad_request', 'Unknown action.');
  }

  return json({ order: await loadOrder(admin, order.id) });
});
