# Setting up Origin Marketplace

This gets the app running on your phone against your own Supabase project, with Stripe payments,
push notifications and phone verification. Budget about an hour the first time.

You need accounts at [Supabase](https://supabase.com), [Stripe](https://stripe.com),
[Expo](https://expo.dev) and, for phone verification, an SMS provider such as [Twilio](https://twilio.com).
Everything below works in test mode; nothing is charged.

## 1. Install

```bash
npm install
cp .env.example .env
cp supabase/functions/.env.example supabase/functions/.env
```

## 2. Supabase project

1. Create a project at supabase.com. Note the project ref (in the URL).
2. Link it and push the database:

   ```bash
   npx supabase login
   npx supabase link --project-ref <ref>
   npx supabase db push
   npx supabase config push      # email template, SMS settings, function settings
   ```

3. In `.env`, set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   (Project settings → API keys).
4. Sign in once from the app, then make yourself an admin in the SQL editor:

   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';
   ```

> Prefer to try it locally first? With Docker running: `npx supabase start`, then
> `npx supabase db reset` loads the schema and sample listings from `supabase/seed.sql`.
> Sign-in codes show up at http://127.0.0.1:54324, and the phone `+1 555 555 0100` always takes code `123456`.

## 3. Stripe (payments and payouts)

1. In the Stripe dashboard, turn on **Connect** (Settings → Connect). Choose **Express** accounts.
   Add your platform's branding so sellers recognize it during onboarding.
2. Developers → API keys:
   - publishable key → `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` in `.env`
   - secret key → `STRIPE_SECRET_KEY` in `supabase/functions/.env`
3. Set `CRON_SECRET` and `WEBHOOK_SECRET` in `supabase/functions/.env` to long random strings
   (`openssl rand -hex 32`). Adjust `PLATFORM_FEE_BPS` (500 = 5%) and `RELEASE_AFTER_HOURS` if you like.
4. Deploy the functions and their secrets:

   ```bash
   npx supabase functions deploy
   npx supabase secrets set --env-file supabase/functions/.env
   ```

5. Developers → Webhooks → **Add endpoint**:
   - URL: `https://<ref>.supabase.co/functions/v1/stripe-webhook`
   - Listen to events on **your account and connected accounts**
   - Events: `payment_intent.succeeded`, `payment_intent.canceled`, `charge.dispute.created`, `account.updated`

   Copy the signing secret into `STRIPE_WEBHOOK_SECRET`, then run `npx supabase secrets set --env-file supabase/functions/.env` again.

**How money moves.** The buyer pays Origin (a Stripe PaymentIntent on your platform account).
The money is held there. The seller marks the animals picked up; the buyer then confirms or has
`RELEASE_AFTER_HOURS` to report a problem. Then `order-action` or the scheduled job transfers the
sale price minus the fee to the seller's Express account. Problems go to Account → Admin.

Test cards: `4242 4242 4242 4242`, any future date, any CVC. For seller onboarding in test mode,
use Stripe's test values (routing `110000000`, account `000123456789`, SSN `000-00-0000`).

## 4. Scheduled payouts

Sellers whose buyers don't respond are paid automatically. In the SQL editor (Database →
Extensions: turn on `pg_cron` and `pg_net` first):

```sql
select cron.schedule(
  'release-due-orders',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://<ref>.supabase.co/functions/v1/release-due-orders',
    headers := jsonb_build_object('x-cron-secret', '<CRON_SECRET>')
  );
  $$
);
```

## 5. Push notifications for messages

Database → Webhooks → **Create a new hook**:

- Table: `public.messages`, events: **Insert**
- Type: **Supabase Edge Functions** → `notify-message`, method POST
- HTTP header: `x-webhook-secret` = your `WEBHOOK_SECRET`

Sale, pickup, refund and payout notifications are sent by the functions themselves.

## 6. Phone verification (verified seller badge)

Authentication → Sign In / Providers → **Phone**: turn it on and enter your SMS provider's
credentials (Twilio, MessageBird, Vonage or TextLocal). Confirming a phone in
Account → Verification sets the badge automatically.

## 7. Sign-in email

Authentication → Emails → **Magic Link** template: include `{{ .Token }}` so the email shows the
6-digit code the app asks for. (`npx supabase config push` in step 2 already set this from
`supabase/templates/magic_link.html`.) For real users, add your own SMTP server under
Authentication → Emails; Supabase's built-in sender is rate limited.

## 8. Run it on your phone

Stripe and push notifications use native code, so the app needs a development build
(Expo Go won't do).

```bash
npm install -g eas-cli          # or use npx eas-cli@latest
eas login
eas init                        # links the project and adds its id to app.json (needed for push)
eas env:push --path .env --environment development   # copy the EXPO_PUBLIC_ values to EAS
eas build --profile development --platform ios       # or android
```

Install the build from the link EAS gives you, then:

```bash
npx expo start --dev-client
```

Scan the QR code with the phone. The web version (`npx expo start --web`) works for browsing,
selling and messaging, but payments and notifications are phone-only.

## 9. Going live

- Swap Stripe test keys for live keys and create a live webhook endpoint.
- `eas build --profile production`, then `eas submit` to the App Store and Google Play.
- Have a lawyer review the terms, the buyer protection promise and your state's livestock sale rules
  before taking real money.

## Troubleshooting

| Symptom | Check |
|---|---|
| "This seller can't take in-app payments yet" | The seller hasn't finished Account → Payouts, or the `account.updated` webhook isn't reaching `stripe-webhook`. |
| Payment succeeds but the order stays "Not paid" | Stripe webhook URL or `STRIPE_WEBHOOK_SECRET` is wrong. See Stripe → Webhooks → recent deliveries. |
| No push notifications | `eas init` not run (no project id), notifications turned off in phone settings, or the database webhook header doesn't match `WEBHOOK_SECRET`. |
| Phone code never arrives | Phone provider not configured in Supabase Auth. |
| Edge Function errors | `npx supabase functions logs <name>` or Dashboard → Edge Functions → Logs. |
