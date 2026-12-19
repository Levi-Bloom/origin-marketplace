// Pure money helpers, shared by the Edge Functions and their tests.

export type PriceType = 'each' | 'per_lb' | 'lot';

/** What the buyer pays for the whole listing, or null when it can't be known up front (priced by weight). */
export function orderAmountCents(priceCents: number, priceType: PriceType, headCount: number): number | null {
  if (priceType === 'per_lb') return null;
  if (priceType === 'lot') return priceCents;
  return priceCents * headCount;
}

/** Platform fee in cents from basis points (500 = 5%), rounded to the nearest cent and never more than the amount. */
export function platformFeeCents(amountCents: number, feeBps: number): number {
  if (!Number.isFinite(feeBps) || feeBps <= 0) return 0;
  return Math.min(amountCents, Math.round((amountCents * feeBps) / 10_000));
}

export function sellerPayoutCents(amountCents: number, feeCents: number): number {
  return Math.max(0, amountCents - feeCents);
}

/** Stripe's per-charge ceiling for USD card payments. */
export const MAX_CHARGE_CENTS = 99_999_999;

export function feeBpsFromEnv(raw: string | undefined): number {
  const n = Number(raw ?? '500');
  return Number.isFinite(n) && n >= 0 && n <= 5_000 ? Math.round(n) : 500;
}

/** Hours a buyer has after pickup to report a problem before money is released. */
export function releaseHoursFromEnv(raw: string | undefined): number {
  const n = Number(raw ?? '72');
  return Number.isFinite(n) && n >= 1 && n <= 24 * 30 ? n : 72;
}
