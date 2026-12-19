import Stripe from 'npm:stripe@23';

import { env } from './http.ts';

let client: Stripe | null = null;

export function stripe(): Stripe {
  client ??= new Stripe(env('STRIPE_SECRET_KEY'), { httpClient: Stripe.createFetchHttpClient() });
  return client;
}

export const cryptoProvider = Stripe.createSubtleCryptoProvider();

export type { Stripe };
