// Start a purchase: create (or reuse) an order and a Stripe PaymentIntent the app's
// PaymentSheet confirms. Money lands in the platform balance and is held until pickup.
import { feeBpsFromEnv, MAX_CHARGE_CENTS, orderAmountCents, platformFeeCents, type PriceType } from '../_shared/fees.ts';
import { adminClient, HttpError, json, readJson, requireUser, serve } from '../_shared/http.ts';
import { stripe } from '../_shared/stripe.ts';

serve(async (req) => {
  const user = await requireUser(req);
  const { listing_id } = await readJson<{ listing_id?: string }>(req);
  if (!listing_id) throw new HttpError(400, 'bad_request', 'Which listing?');
  const admin = adminClient();

  const { data: listing } = await admin
    .from('listings')
    .select('id, title, seller_id, status, price_cents, price_type, head_count')
    .eq('id', listing_id)
    .maybeSingle();
  if (!listing) throw new HttpError(404, 'not_found', 'This listing no longer exists.');
  if (listing.seller_id === user.id) throw new HttpError(400, 'own_listing', 'You can’t buy your own listing.');
  if (listing.status !== 'active') throw new HttpError(409, 'unavailable', 'This listing is no longer for sale.');

  const amount = orderAmountCents(listing.price_cents, listing.price_type as PriceType, listing.head_count);
  if (amount == null) {
    throw new HttpError(409, 'priced_by_weight', 'This listing is priced by weight. Agree the total with the seller in Messages.');
  }
  if (amount < 50 || amount > MAX_CHARGE_CENTS) {
    throw new HttpError(409, 'amount_out_of_range', 'This total can’t be paid in the app. Arrange payment with the seller.');
  }

  const { data: seller } = await admin
    .from('profiles')
    .select('stripe_account_id, payouts_enabled')
    .eq('id', listing.seller_id)
    .single();
  if (!seller?.stripe_account_id || !seller.payouts_enabled) {
    throw new HttpError(409, 'seller_not_connected', 'This seller can’t take in-app payments yet. Arrange payment in Messages.');
  }

  // Reuse an unfinished checkout for this buyer and listing if the amount still matches.
  const { data: open } = await admin
    .from('orders')
    .select('id, amount_cents, stripe_payment_intent_id')
    .eq('listing_id', listing.id)
    .eq('buyer_id', user.id)
    .eq('status', 'awaiting_payment')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (open?.stripe_payment_intent_id && open.amount_cents === amount) {
    const pi = await stripe().paymentIntents.retrieve(open.stripe_payment_intent_id);
    if (pi.status === 'requires_payment_method' || pi.status === 'requires_confirmation' || pi.status === 'requires_action') {
      return json({ order_id: open.id, client_secret: pi.client_secret, amount_cents: amount });
    }
  }

  const fee = platformFeeCents(amount, feeBpsFromEnv(Deno.env.get('PLATFORM_FEE_BPS')));
  const { data: order, error } = await admin
    .from('orders')
    .insert({ listing_id: listing.id, buyer_id: user.id, seller_id: listing.seller_id, amount_cents: amount, fee_cents: fee, status: 'awaiting_payment' })
    .select('id')
    .single();
  if (error) throw error;

  const pi = await stripe().paymentIntents.create(
    {
      amount,
      currency: 'usd',
      automatic_payment_methods: { enabled: true },
      description: `Origin Marketplace: ${listing.title}`.slice(0, 500),
      transfer_group: order.id,
      metadata: { order_id: order.id, listing_id: listing.id, buyer_id: user.id, seller_id: listing.seller_id },
    },
    { idempotencyKey: `checkout-${order.id}` },
  );
  await admin.from('orders').update({ stripe_payment_intent_id: pi.id }).eq('id', order.id);

  return json({ order_id: order.id, client_secret: pi.client_secret, amount_cents: amount });
});
