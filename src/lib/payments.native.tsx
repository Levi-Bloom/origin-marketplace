import { StripeProvider, useStripe } from '@stripe/stripe-react-native';
import type { PropsWithChildren } from 'react';

import type { PayResult } from './payments';

const publishableKey = process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? '';

export type { PayResult };
export const paymentsAvailable = publishableKey.length > 0;
export const paymentsUnavailableReason = 'In-app payments aren\u2019t set up yet.';

export function PaymentsProvider({ children }: PropsWithChildren) {
  if (!paymentsAvailable) return <>{children}</>;
  return (
    <StripeProvider publishableKey={publishableKey} urlScheme="origin" merchantIdentifier="merchant.com.levibloom.originmarketplace">
      <>{children}</>
    </StripeProvider>
  );
}

/** Show Stripe's PaymentSheet for a PaymentIntent created by the create-checkout function. */
export function usePayment() {
  const { initPaymentSheet, presentPaymentSheet } = useStripe();
  return {
    pay: async (clientSecret: string): Promise<PayResult> => {
      const init = await initPaymentSheet({
        paymentIntentClientSecret: clientSecret,
        merchantDisplayName: 'Origin Marketplace',
        returnURL: 'origin://stripe-redirect',
        allowsDelayedPaymentMethods: false,
      });
      if (init.error) return { status: 'failed', message: init.error.message };
      const result = await presentPaymentSheet();
      if (!result.error) return { status: 'paid' };
      if (result.error.code === 'Canceled') return { status: 'canceled' };
      return { status: 'failed', message: result.error.message };
    },
  };
}
