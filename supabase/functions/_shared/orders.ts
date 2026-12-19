import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

import { sellerPayoutCents } from './fees.ts';
import { HttpError } from './http.ts';
import { pushToUser } from './push.ts';
import { stripe } from './stripe.ts';

export type Order = {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  amount_cents: number;
  fee_cents: number;
  status: 'awaiting_payment' | 'paid' | 'picked_up' | 'released' | 'disputed' | 'refunded' | 'canceled';
  stripe_payment_intent_id: string | null;
  stripe_charge_id: string | null;
  release_after: string | null;
};

export async function loadOrder(admin: SupabaseClient, id: string): Promise<Order> {
  const { data, error } = await admin.from('orders').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, 'not_found', 'Order not found.');
  return data as Order;
}

export async function listingTitle(admin: SupabaseClient, listingId: string): Promise<string> {
  const { data } = await admin.from('listings').select('title').eq('id', listingId).maybeSingle();
  return data?.title ?? 'your listing';
}

/**
 * Change an order's status only if it is still in one of the expected states, so two
 * requests racing each other can't both act. Returns false when someone else got there first.
 */
export async function claim(
  admin: SupabaseClient,
  id: string,
  from: Order['status'][],
  patch: Record<string, unknown>,
): Promise<boolean> {
  const { data, error } = await admin.from('orders').update(patch).eq('id', id).in('status', from).select('id');
  if (error) throw error;
  return (data?.length ?? 0) > 0;
}

/** Pay the seller: transfer the held money minus the platform fee to their connected account. */
export async function releaseToSeller(admin: SupabaseClient, order: Order): Promise<void> {
  const { data: seller } = await admin.from('profiles').select('stripe_account_id').eq('id', order.seller_id).single();
  if (!seller?.stripe_account_id) throw new HttpError(409, 'seller_not_connected', 'The seller has not set up payouts.');
  if (!order.stripe_charge_id) throw new HttpError(409, 'not_paid', 'This order has no payment to release.');

  const transfer = await stripe().transfers.create(
    {
      amount: sellerPayoutCents(order.amount_cents, order.fee_cents),
      currency: 'usd',
      destination: seller.stripe_account_id,
      source_transaction: order.stripe_charge_id,
      transfer_group: order.id,
      metadata: { order_id: order.id },
    },
    { idempotencyKey: `release-${order.id}` },
  );

  await claim(admin, order.id, ['paid', 'picked_up', 'disputed'], {
    status: 'released',
    released_at: new Date().toISOString(),
    stripe_transfer_id: transfer.id,
  });
  await admin.from('listings').update({ status: 'sold' }).eq('id', order.listing_id);

  const title = await listingTitle(admin, order.listing_id);
  await pushToUser(admin, order.seller_id, {
    title: 'Payment released',
    body: `The money for ${title} is on its way to your bank.`,
    url: `/order/${order.id}`,
  });
}

/** Give the buyer their money back and put the listing back on sale. */
export async function refundBuyer(admin: SupabaseClient, order: Order, reason: string): Promise<void> {
  if (!order.stripe_payment_intent_id) throw new HttpError(409, 'not_paid', 'This order has no payment to refund.');
  const refund = await stripe().refunds.create(
    { payment_intent: order.stripe_payment_intent_id, metadata: { order_id: order.id, reason } },
    { idempotencyKey: `refund-${order.id}` },
  );
  await claim(admin, order.id, ['paid', 'picked_up', 'disputed'], {
    status: 'refunded',
    refunded_at: new Date().toISOString(),
    stripe_refund_id: refund.id,
  });
  await admin.from('listings').update({ status: 'active' }).eq('id', order.listing_id).eq('status', 'pending');

  const title = await listingTitle(admin, order.listing_id);
  await pushToUser(admin, order.buyer_id, {
    title: 'Refund on the way',
    body: `Your payment for ${title} has been refunded.`,
    url: `/order/${order.id}`,
  });
}
