import { feeBpsFromEnv, orderAmountCents, platformFeeCents, releaseHoursFromEnv, sellerPayoutCents } from './fees.ts';

function eq(a: unknown, b: unknown, msg: string) {
  if (a !== b) throw new Error(`${msg}: expected ${b}, got ${a}`);
}

Deno.test('order amount', () => {
  eq(orderAmountCents(215000, 'each', 12), 2580000, 'each × head');
  eq(orderAmountCents(450000, 'lot', 12), 450000, 'lot price is the total');
  eq(orderAmountCents(310, 'per_lb', 30), null, 'per lb is unknown up front');
});

Deno.test('platform fee', () => {
  eq(platformFeeCents(2580000, 500), 129000, '5%');
  eq(platformFeeCents(1999, 500), 100, 'rounds to nearest cent');
  eq(platformFeeCents(1000, 0), 0, 'no fee');
  eq(platformFeeCents(1000, 20000), 1000, 'never more than the amount');
  eq(sellerPayoutCents(2580000, 129000), 2451000, 'payout');
});

Deno.test('env parsing', () => {
  eq(feeBpsFromEnv(undefined), 500, 'default 5%');
  eq(feeBpsFromEnv('250'), 250, 'custom');
  eq(feeBpsFromEnv('nonsense'), 500, 'bad value falls back');
  eq(feeBpsFromEnv('9000'), 500, 'over 50% refused');
  eq(releaseHoursFromEnv(undefined), 72, 'default 72h');
  eq(releaseHoursFromEnv('48'), 48, 'custom hours');
});
