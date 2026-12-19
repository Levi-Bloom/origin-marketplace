// Seller payouts: create a Stripe Express account, send the seller through Stripe's
// onboarding, report status, and open the Stripe dashboard.
import { adminClient, env, HttpError, json, readJson, requireUser, serve } from '../_shared/http.ts';
import { stripe } from '../_shared/stripe.ts';

type Body = { action?: 'start' | 'status' | 'dashboard' };

serve(async (req) => {
  const user = await requireUser(req);
  const { action = 'start' } = await readJson<Body>(req);
  const admin = adminClient();
  const { data: profile } = await admin.from('profiles').select('stripe_account_id').eq('id', user.id).single();
  let accountId: string | null = profile?.stripe_account_id ?? null;

  if (action === 'status') {
    if (!accountId) return json({ connected: false, payouts_enabled: false, details_submitted: false });
    const account = await stripe().accounts.retrieve(accountId);
    const payoutsEnabled = !!account.payouts_enabled && account.capabilities?.transfers === 'active';
    await admin.from('profiles').update({ payouts_enabled: payoutsEnabled }).eq('id', user.id);
    return json({ connected: true, payouts_enabled: payoutsEnabled, details_submitted: !!account.details_submitted });
  }

  if (action === 'dashboard') {
    if (!accountId) throw new HttpError(409, 'not_connected', 'Set up payouts first.');
    const link = await stripe().accounts.createLoginLink(accountId);
    return json({ url: link.url });
  }

  if (!accountId) {
    const account = await stripe().accounts.create(
      {
        type: 'express',
        country: 'US',
        email: user.email ?? undefined,
        capabilities: { transfers: { requested: true } },
        business_profile: { product_description: 'Livestock sold on Origin Marketplace', mcc: '5999' },
        metadata: { user_id: user.id },
      },
      { idempotencyKey: `connect-account-${user.id}` },
    );
    accountId = account.id;
    await admin.from('profiles').update({ stripe_account_id: accountId }).eq('id', user.id);
  }

  const returnUrl = `${env('SUPABASE_URL')}/functions/v1/stripe-connect-return`;
  const link = await stripe().accountLinks.create({
    account: accountId,
    type: 'account_onboarding',
    refresh_url: `${returnUrl}?refresh=1`,
    return_url: returnUrl,
  });
  return json({ url: link.url });
});
