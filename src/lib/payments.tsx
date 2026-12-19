// Web build: Stripe's PaymentSheet is native-only, so payments happen in the iOS and Android apps.
// The native implementation is payments.native.tsx; Metro picks it automatically on phones.
import type { PropsWithChildren } from 'react';

export type PayResult = { status: 'paid' } | { status: 'canceled' } | { status: 'failed'; message: string };

export const paymentsAvailable = false;
export const paymentsUnavailableReason = 'Paying in the app works in the iPhone and Android apps.';

export function PaymentsProvider({ children }: PropsWithChildren) {
  return <>{children}</>;
}

export function usePayment() {
  return {
    pay: async (_clientSecret: string): Promise<PayResult> => ({ status: 'failed', message: paymentsUnavailableReason }),
  };
}
