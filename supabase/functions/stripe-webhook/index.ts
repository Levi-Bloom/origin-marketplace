// Stripe events. Deployed without JWT verification; authenticity comes from the signature.
import { adminClient, env, json } from '../_shared/http.ts';
import { claim, listingTitle, loadOrder } from '../_shared/orders.ts';
import { pushToUser } from '../_shared/push.ts';
import { cryptoProvider, stripe, type Stripe } from '../_shared/stripe.ts';

Deno.serve(async (req) => {
  const signature = req.headers.get('Stripe-Signature');
  const body = await req.text();
  let event: Stripe.Event;
  try {
    event = await stripe().webhooks.constructEventAsync(body, signature ?? '', env('STRIPE_WEBHOOK_SECRET'), undefined, cryptoProvider);
  } catch (e) {
    console.error('bad signature', e);
    return new Response('Invalid signature', { status: 400 });
  }

  const admin = adminClient();
  try {
    switch (event.type) {
      case 'payment_intent.succeeded':
        await paymentSucceeded(admin, event.data.object);
        break;
      case 'payment_intent.canceled': {
        const orderId = event.data.object.metadata?.order_id;
        if (orderId) await claim(admin, orderId, ['awaiting_payment'], { status: 'canceled', canceled_at: new Date().toISOString() });
        break;
      }
      case 'charge.dispute.created': {
        const pi = event.data.object.payment_intent;
        const piId = typeof pi === 'string' ? pi : pi?.id;
        if (piId) {
          await admin
            .from('orders')
            .update({ status: 'disputed', disputed_at: new Date().toISOString(), dispute_reason: 'Card dispute opened with the bank' })
            .eq('stripe_payment_intent_id', piId)
            .in('status', ['paid', 'picked_up']);
        }
        break;
      }
      case 'account.updated': {
        const a = event.data.object;
        await admin
          .from('profiles')
          .update({ payouts_enabled: !!a.payouts_enabled && a.capabilities?.transfers === 'active' })
          .eq('stripe_account_id', a.id);
        break;
      }
    }
  } catch (e) {
    console.error(`failed handling ${event.type}`, e);
    return new Response('Handler error', { status: 500 }); // Stripe retries
  }
  return json({ received: true });
});

async function paymentSucceeded(admin: ReturnType<typeof adminClient>, pi: Stripe.PaymentIntent) {
  const orderId = pi.metadata?.order_id;
  if (!orderId) return;
  const chargeId = typeof pi.latest_charge === 'string' ? pi.latest_charge : pi.latest_charge?.id ?? null;

  const { error } = await admin
    .from('orders')
    .update({ status: 'paid', paid_at: new Date().toISOString(), stripe_charge_id: chargeId })
    .eq('id', orderId)
    .eq('status', 'awaiting_payment');

  const order = await loadOrder(admin, orderId);
  if (error) {
    // Someone else bought it a moment earlier (unique sale index). Give this buyer their money back.
    if (error.code === '23505') {
      await stripe().refunds.create({ payment_intent: pi.id, metadata: { order_id: orderId, reason: 'already_sold' } }, { idempotencyKey: `refund-${orderId}` });
      await admin.from('orders').update({ status: 'refunded', refunded_at: new Date().toISOString(), stripe_charge_id: chargeId }).eq('id', orderId);
      await pushToUser(admin, order.buyer_id, { title: 'Refunded', body: 'Someone else bought those animals first. Your payment was refunded.', url: `/order/${orderId}` });
      return;
    }
    throw error;
  }
  if (order.status !== 'paid') return; // already handled

  await admin.from('listings').update({ status: 'pending' }).eq('id', order.listing_id).eq('status', 'active');

  // Stop any other buyer's unfinished checkout for the same animals.
  const { data: others } = await admin
    .from('orders')
    .select('id, stripe_payment_intent_id')
    .eq('listing_id', order.listing_id)
    .eq('status', 'awaiting_payment');
  for (const o of others ?? []) {
    if (o.stripe_payment_intent_id) await stripe().paymentIntents.cancel(o.stripe_payment_intent_id).catch(() => {});
    await admin.from('orders').update({ status: 'canceled', canceled_at: new Date().toISOString() }).eq('id', o.id);
  }

  const title = await listingTitle(admin, order.listing_id);
  await pushToUser(admin, order.seller_id, {
    title: 'Sold! Payment received',
    body: `A buyer paid for ${title}. Arrange pickup in Messages.`,
    url: `/order/${order.id}`,
  });
}

