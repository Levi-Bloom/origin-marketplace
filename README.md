# Origin Marketplace

A mobile marketplace for buying and selling livestock. Built with Expo (React Native) and Supabase.

## Status

**Milestone 1 — setup** (this commit)

- Expo SDK 58 app with Expo Router: Browse, Sell, Messages and Account tabs
- Passwordless email sign-in (6-digit code) with Supabase Auth
- Account screen to edit name, farm, phone, city and state
- Browse lists active listings
- Database schema for the whole MVP with row-level security, storage buckets and realtime for chat

Next: listings with photos (2), search and filters (3), messaging (4), payments (5), trust and launch (6).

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

   Or paste `supabase/migrations/20261219000000_init.sql` into the SQL editor.

3. **Send codes, not links.** In Supabase → Authentication → Emails → *Magic Link*, put `{{ .Token }}` in the template so the email contains the 6-digit code the app asks for.

4. **Configure the app**

   ```bash
   cp .env.example .env   # then fill in your project URL and publishable key
   ```

5. **Run**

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
  components/ui.tsx     Screen, Title, Button, Field, EmptyState
  lib/
    supabase.ts         Supabase client (session stored in AsyncStorage)
    auth.tsx            Session context
    database.types.ts   Table types (regenerate after schema changes)
    theme.ts            Light and dark colors, spacing
supabase/migrations/    SQL schema, RLS policies, storage buckets
```

## Data and security notes

- `profiles.phone` and `profiles.stripe_account_id` are hidden from other users by column grants. A user reads their own full profile with `rpc('get_my_profile')`. Select profile columns by name, not `*`.
- Users cannot set `profiles.verified`; that is for admins.
- Orders are written only by server code (service role) once payments land.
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
