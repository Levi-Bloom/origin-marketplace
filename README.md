# Origin Marketplace

A mobile marketplace for buying and selling livestock. Built with Expo (React Native) and Supabase.

## Status

All six milestones from the plan are built:

- **Sign in** with a 6-digit email code
- **Browse:** two-column grid, species chips, breed search, sort, distance from your location, filter sheet
- **Listing detail:** photos, price and lot total, details, health papers, seller, save, share, report
- **Sell:** photos (library or camera), details, health documents and official IDs, price and pickup town
- **Messages:** conversation list with unread counts; live chat with photos and read receipts
- **Payments:** Stripe Connect. Buyers pay in the app, Origin holds the money until pickup, then pays the seller minus the platform fee. Sellers set up payouts with Stripe Express. Pickup confirmation, problem reports, refunds and automatic release after 72 hours.
- **Orders:** purchases and sales with status, timeline and actions
- **Push notifications** for messages, sales, pickup, refunds and payouts
- **Verification:** confirm a phone number by text to earn the Verified seller badge
- **Reports and admin:** report a listing or a member; admins review reports, remove listings and settle disputes in the app
- Light and dark mode, Origin Marketplace branding from the design canvas

Payments and push notifications need the iPhone or Android app (a development build). The web version covers browsing, selling and messaging.

## Getting started

**[docs/SETUP.md](docs/SETUP.md)** walks through Supabase, Stripe, push, SMS and getting the app on your phone.

Quick local run (browsing, selling and chat, no payments):

```bash
npm install
npx supabase start && npx supabase db reset   # needs Docker; loads sample listings
cp .env.example .env                           # use the local URL and key that `supabase start` prints
npx expo start --web
```

## Project layout

```
src/
  app/                  Expo Router screens
    _layout.tsx         Root stack, auth gate (Stack.Protected)
    (auth)/sign-in.tsx  Email code sign-in
    (tabs)/             Browse, Sell, Messages, Account
    listing/[id].tsx    Listing detail
    checkout/[id].tsx   Checkout (payments not live yet)
    chat/[id].tsx       Conversation
    filters.tsx         Filter sheet (modal)
    report.tsx          Report a listing or member (modal)
    order/[id].tsx      Order status, pickup, release, problems
    account/            Profile, saved, orders, payouts, verification, admin
  components/           Shared UI (ui.tsx) and ListingCard
  lib/
    supabase.ts         Supabase client (session stored in AsyncStorage)
    auth.tsx            Session context
    database.types.ts   Table types (regenerate after schema changes)
    theme.ts            Colors, fonts, spacing from the design canvas
    location.tsx        Device location (expo-location) for distance search
    filters.tsx         Browse filters shared by Browse and the filter sheet
    storage.ts          Photo/document upload and URLs
    payments*.tsx       Stripe PaymentSheet (native) / web fallback
    notifications*.tsx  Push registration and tap handling (native) / web no-op
    api.ts              Calling Edge Functions
supabase/
  migrations/           SQL schema, RLS policies, storage buckets, RPCs
  functions/            Edge Functions: checkout, Stripe webhook, payouts, order actions,
                        auto-release, message notifications (Deno)
  seed.sql              Sample listings for local development
docs/SETUP.md           Full setup guide
```

## Data and security notes

- `profiles.phone` and `profiles.stripe_account_id` are hidden from other users by column grants. A user reads their own full profile with `rpc('get_my_profile')`. Select profile columns by name, not `*`.
- Users cannot set `profiles.verified`; that is for admins.
- Orders are written only by server code (service role) once payments land.
- Distance search uses latitude/longitude and the haversine formula in `search_listings` (no PostGIS needed). Profiles' coordinates are private.
- Storage paths are `<user_id>/<listing_id>/<file>`; users can only upload into their own folder.
- Regenerate types after schema changes:

  ```bash
  npx supabase gen types typescript --linked > src/lib/database.types.ts
  ```

## Checks

```bash
npm run typecheck
npm run lint
deno test supabase/functions    # fee and payout math
```
