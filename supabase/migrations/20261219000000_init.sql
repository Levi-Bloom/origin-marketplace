-- Origin Marketplace: initial schema (milestone 1)
-- Tables for later milestones are created now so the data model is settled early.
-- Locations are plain latitude/longitude; distance search uses the haversine formula
-- (see search_listings), which is plenty for this scale and needs no extension.

-- Enums ---------------------------------------------------------------------

create type public.species as enum (
  'cattle', 'bison', 'sheep', 'goats', 'swine', 'horses', 'poultry', 'rabbits', 'alpacas_llamas', 'other'
);
create type public.animal_sex as enum ('male', 'female', 'castrated', 'mixed', 'unknown');
create type public.price_type as enum ('each', 'per_lb', 'lot');
create type public.listing_status as enum ('draft', 'active', 'pending', 'sold', 'removed');
create type public.listing_doc_type as enum ('health_certificate', 'registration', 'test_results', 'other');
create type public.order_status as enum ('paid', 'picked_up', 'released', 'disputed', 'refunded');

-- Profiles ------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  farm_name text,
  phone text,
  city text,
  state text,
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  verified boolean not null default false,
  stripe_account_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Create a profile row for each new auth user.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Listings ------------------------------------------------------------------

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  species public.species not null,
  breed text,
  sex public.animal_sex not null default 'unknown',
  age_months integer check (age_months >= 0),
  weight_lbs numeric(8, 1) check (weight_lbs > 0),
  head_count integer not null default 1 check (head_count > 0),
  price_cents bigint not null check (price_cents >= 0),
  price_type public.price_type not null default 'each',
  official_ids text[] not null default '{}',
  description text,
  city text,
  state text,
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  status public.listing_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index listings_status_created_idx on public.listings (status, created_at desc);
create index listings_species_idx on public.listings (species) where status = 'active';
create index listings_lat_lng_idx on public.listings (latitude, longitude) where status = 'active';
create index listings_seller_idx on public.listings (seller_id);

create table public.listing_photos (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  storage_path text not null,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now()
);
create index listing_photos_listing_idx on public.listing_photos (listing_id, sort_order);

create table public.listing_docs (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  doc_type public.listing_doc_type not null,
  storage_path text not null,
  created_at timestamptz not null default now()
);
create index listing_docs_listing_idx on public.listing_docs (listing_id);

-- Messaging -----------------------------------------------------------------

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  seller_id uuid not null references public.profiles (id) on delete cascade,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (listing_id, buyer_id),
  check (buyer_id <> seller_id)
);
create index conversations_buyer_idx on public.conversations (buyer_id, last_message_at desc);
create index conversations_seller_idx on public.conversations (seller_id, last_message_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text check (char_length(body) <= 4000),
  image_path text,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check (body is not null or image_path is not null)
);
create index messages_conversation_idx on public.messages (conversation_id, created_at);

-- Orders (payments land in milestone 5; rows are written by Edge Functions) ---

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete restrict,
  buyer_id uuid not null references public.profiles (id) on delete restrict,
  seller_id uuid not null references public.profiles (id) on delete restrict,
  amount_cents bigint not null check (amount_cents >= 0),
  fee_cents bigint not null default 0 check (fee_cents >= 0),
  stripe_payment_intent_id text unique,
  status public.order_status not null default 'paid',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Reports -------------------------------------------------------------------

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  listing_id uuid references public.listings (id) on delete cascade,
  reported_user_id uuid references public.profiles (id) on delete cascade,
  reason text not null check (char_length(reason) between 3 and 2000),
  created_at timestamptz not null default now(),
  check (listing_id is not null or reported_user_id is not null)
);

-- updated_at ----------------------------------------------------------------

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger listings_updated_at before update on public.listings
  for each row execute function public.set_updated_at();
create trigger orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

-- Bump conversations.last_message_at on each new message.
create function public.touch_conversation()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  return new;
end;
$$;

create trigger messages_touch_conversation after insert on public.messages
  for each row execute function public.touch_conversation();

-- Row-level security --------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.listings enable row level security;
alter table public.listing_photos enable row level security;
alter table public.listing_docs enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.orders enable row level security;
alter table public.reports enable row level security;

-- Profiles: public read, owner update. Sensitive columns are hidden via column grants below.
create policy "profiles are viewable by everyone" on public.profiles
  for select using (true);
create policy "users update own profile" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Users must not set their own verified flag or Stripe account.
revoke update on public.profiles from authenticated;
grant update (display_name, farm_name, phone, city, state, latitude, longitude) on public.profiles to authenticated;
-- Phone and Stripe id are private: read them only through the owner's session via a view later.
revoke select on public.profiles from anon, authenticated;
grant select (id, display_name, farm_name, city, state, verified, created_at) on public.profiles to anon, authenticated;

-- The signed-in user's full profile, private columns included.
create function public.get_my_profile()
returns setof public.profiles
language sql
stable
security definer set search_path = ''
as $$
  select * from public.profiles where id = (select auth.uid());
$$;
revoke execute on function public.get_my_profile() from public, anon;
grant execute on function public.get_my_profile() to authenticated;

-- Listings: anyone sees active/pending/sold; sellers see and manage their own.
create policy "public listings are viewable" on public.listings
  for select using (status in ('active', 'pending', 'sold') or (select auth.uid()) = seller_id);
create policy "sellers insert own listings" on public.listings
  for insert to authenticated with check ((select auth.uid()) = seller_id);
create policy "sellers update own listings" on public.listings
  for update to authenticated using ((select auth.uid()) = seller_id) with check ((select auth.uid()) = seller_id);
create policy "sellers delete own listings" on public.listings
  for delete to authenticated using ((select auth.uid()) = seller_id);

-- Photos and docs follow their listing.
create policy "listing photos viewable with listing" on public.listing_photos
  for select using (exists (select 1 from public.listings l where l.id = listing_id));
create policy "sellers manage own listing photos" on public.listing_photos
  for all to authenticated
  using (exists (select 1 from public.listings l where l.id = listing_id and l.seller_id = (select auth.uid())))
  with check (exists (select 1 from public.listings l where l.id = listing_id and l.seller_id = (select auth.uid())));

create policy "listing docs viewable with listing" on public.listing_docs
  for select using (exists (select 1 from public.listings l where l.id = listing_id));
create policy "sellers manage own listing docs" on public.listing_docs
  for all to authenticated
  using (exists (select 1 from public.listings l where l.id = listing_id and l.seller_id = (select auth.uid())))
  with check (exists (select 1 from public.listings l where l.id = listing_id and l.seller_id = (select auth.uid())));

-- Conversations: only participants. Buyers start them on an active listing.
create policy "participants view conversations" on public.conversations
  for select to authenticated using ((select auth.uid()) in (buyer_id, seller_id));
create policy "buyers start conversations" on public.conversations
  for insert to authenticated with check (
    (select auth.uid()) = buyer_id
    and exists (
      select 1 from public.listings l
      where l.id = listing_id and l.seller_id = conversations.seller_id and l.status = 'active'
    )
  );

-- Messages: only participants read and send.
create policy "participants read messages" on public.messages
  for select to authenticated using (
    exists (select 1 from public.conversations c
            where c.id = conversation_id and (select auth.uid()) in (c.buyer_id, c.seller_id))
  );
create policy "participants send messages" on public.messages
  for insert to authenticated with check (
    (select auth.uid()) = sender_id
    and exists (select 1 from public.conversations c
                where c.id = conversation_id and (select auth.uid()) in (c.buyer_id, c.seller_id))
  );
create policy "recipients mark messages read" on public.messages
  for update to authenticated using (
    sender_id <> (select auth.uid())
    and exists (select 1 from public.conversations c
                where c.id = conversation_id and (select auth.uid()) in (c.buyer_id, c.seller_id))
  );
revoke update on public.messages from authenticated;
grant update (read_at) on public.messages to authenticated;

-- Orders: parties read; writes only from server (service role).
create policy "parties view orders" on public.orders
  for select to authenticated using ((select auth.uid()) in (buyer_id, seller_id));

-- Reports: users file reports; nobody reads them from the app (admin only).
create policy "users file reports" on public.reports
  for insert to authenticated with check ((select auth.uid()) = reporter_id);

-- Realtime for chat ---------------------------------------------------------

alter publication supabase_realtime add table public.messages;

-- Storage buckets -----------------------------------------------------------
-- Paths are "<user_id>/<listing_id>/<file>" so ownership is checked from the first folder.

insert into storage.buckets (id, name, public) values
  ('listing-photos', 'listing-photos', true),
  ('listing-docs', 'listing-docs', false)
on conflict (id) do nothing;

create policy "anyone views listing photos" on storage.objects
  for select using (bucket_id = 'listing-photos');
create policy "users upload own listing photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "users delete own listing photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "signed-in users view listing docs" on storage.objects
  for select to authenticated using (bucket_id = 'listing-docs');
create policy "users upload own listing docs" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'listing-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "users delete own listing docs" on storage.objects
  for delete to authenticated
  using (bucket_id = 'listing-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);
