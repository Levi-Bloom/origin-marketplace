# Origin Marketplace

A mobile marketplace for buying and selling livestock. Built with Expo (React Native) and Supabase.

## Status

**Built**

- Sign in with a 6-digit email code
- **Browse:** two-column listing grid, species chips, breed search, sort, distance from your location, filter sheet (distance, species, price, health certificate, registered, verified sellers)
- **Listing detail:** photo pager, price and lot total, details, health papers (tap to open), seller, save, share; sellers can mark sold, remove or relist
- **Sell:** 4-step flow — photos (library or camera, pick the cover), details, health documents and official IDs, price and pickup town — uploads photos (resized) and documents, then publishes
- **Messages:** conversation list with unread counts and buying/selling tabs; live chat with read receipts
- **Account:** profile, my listings with status, saved listings, profile editing
- Design: Origin Marketplace brand header, Archivo + Inter type, pasture green, faint Origin symbol watermark, light and dark mode

**Not yet**

- In-app payments and payouts (milestone 5). Checkout explains the protected-payment flow and sends buyers to Messages for now.
- Photos in chat, push notifications, verification, admin tools (milestone 6)

## Getting started

1. **Install**

   ```bash
   npm install
   ```

2. **Create a Supabase project** at [supabase.com](https://supabase.com), then apply the schema:

   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```

   Or paste each file in `supabase/migrations/` into the SQL editor, in order.

3. **Realtime chat** needs no setup: the first migration adds `messages` to Supabase Realtime.

4. **Send codes, not links.** In Supabase → Authentication → Emails → *Magic Link*, put `{{ .Token }}` in the template so the email contains the 6-digit code the app asks for.

5. **Configure the app**

   ```bash
   cp .env.example .env   # then fill in your project URL and publishable key
   ```

6. **Run**

   ```bash
   npx expo start
   ```

   Open in Expo Go, an iOS simulator, an Android emulator, or press `w` for web.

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
    account/            Edit profile, saved listings
  components/           Shared UI (ui.tsx) and ListingCard
  lib/
    supabase.ts         Supabase client (session stored in AsyncStorage)
    auth.tsx            Session context
    database.types.ts   Table types (regenerate after schema changes)
    theme.ts            Colors, fonts, spacing from the design canvas
    location.tsx        Device location (expo-location) for distance search
    filters.tsx         Browse filters shared by Browse and the filter sheet
    storage.ts          Photo/document upload and URLs
supabase/migrations/    SQL schema, RLS policies, storage buckets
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
```
