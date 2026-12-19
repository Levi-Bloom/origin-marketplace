-- Origin Marketplace: browse search, saved listings and conversation list.

-- Saved listings ------------------------------------------------------------

create table public.saved_listings (
  user_id uuid not null references public.profiles (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);

alter table public.saved_listings enable row level security;

create policy "users see own saved listings" on public.saved_listings
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "users save listings" on public.saved_listings
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "users unsave listings" on public.saved_listings
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Distance in miles between two points (haversine). Null when either point is missing.
create function public.miles_between(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision
language sql
immutable
set search_path = ''
as $$
  select case
    when lat1 is null or lng1 is null or lat2 is null or lng2 is null then null
    else 3958.8 * 2 * asin(sqrt(
      power(sin(radians(lat2 - lat1) / 2), 2)
      + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
    ))
  end;
$$;

-- Browse search -------------------------------------------------------------
-- Runs as the caller, so listing RLS still applies. Only active listings are returned.

create function public.search_listings(
  p_lat double precision default null,
  p_lng double precision default null,
  p_radius_miles double precision default null,
  p_species public.species[] default null,
  p_query text default null,
  p_min_cents bigint default null,
  p_max_cents bigint default null,
  p_health_cert boolean default false,
  p_registered boolean default false,
  p_verified boolean default false,
  p_sort text default 'nearest',
  p_limit integer default 60,
  p_offset integer default 0
)
returns table (
  id uuid,
  title text,
  species public.species,
  breed text,
  sex public.animal_sex,
  age_months integer,
  weight_lbs numeric,
  head_count integer,
  price_cents bigint,
  price_type public.price_type,
  city text,
  state text,
  created_at timestamptz,
  cover_path text,
  has_health_cert boolean,
  is_registered boolean,
  seller_verified boolean,
  distance_miles double precision,
  total_count bigint
)
language sql
stable
set search_path = ''
as $$
  with base as (
    select
      l.*,
      public.miles_between(p_lat, p_lng, l.latitude, l.longitude) as dist,
      exists (select 1 from public.listing_docs d where d.listing_id = l.id and d.doc_type = 'health_certificate') as cert,
      exists (select 1 from public.listing_docs d where d.listing_id = l.id and d.doc_type = 'registration') as reg,
      coalesce((select p.verified from public.profiles p where p.id = l.seller_id), false) as verified
    from public.listings l
    where l.status = 'active'
      and (p_species is null or cardinality(p_species) = 0 or l.species = any (p_species))
      and (p_min_cents is null or l.price_cents >= p_min_cents)
      and (p_max_cents is null or l.price_cents <= p_max_cents)
      and (
        p_query is null or btrim(p_query) = ''
        or l.title ilike '%' || btrim(p_query) || '%'
        or l.breed ilike '%' || btrim(p_query) || '%'
      )
  ),
  filtered as (
    select * from base
    where (p_radius_miles is null or p_lat is null or (dist is not null and dist <= p_radius_miles))
      and (not p_health_cert or cert)
      and (not p_registered or reg)
      and (not p_verified or verified)
  )
  select
    f.id, f.title, f.species, f.breed, f.sex, f.age_months, f.weight_lbs, f.head_count,
    f.price_cents, f.price_type, f.city, f.state, f.created_at,
    (select ph.storage_path from public.listing_photos ph where ph.listing_id = f.id order by ph.sort_order, ph.created_at limit 1),
    f.cert, f.reg, f.verified, f.dist,
    count(*) over ()
  from filtered f
  order by
    case when p_sort = 'nearest' then f.dist end asc nulls last,
    case when p_sort = 'price_low' then f.price_cents end asc,
    case when p_sort = 'price_high' then f.price_cents end desc,
    f.created_at desc
  limit greatest(1, least(p_limit, 100))
  offset greatest(0, p_offset);
$$;

grant execute on function public.search_listings(
  double precision, double precision, double precision, public.species[], text, bigint, bigint,
  boolean, boolean, boolean, text, integer, integer
) to anon, authenticated;

-- Conversation list ---------------------------------------------------------
-- One row per conversation the signed-in user is in, newest first.

create function public.my_conversations()
returns table (
  conversation_id uuid,
  listing_id uuid,
  listing_title text,
  cover_path text,
  other_user_id uuid,
  other_name text,
  i_am_seller boolean,
  last_body text,
  last_has_image boolean,
  last_from_me boolean,
  last_message_at timestamptz,
  unread_count bigint
)
language sql
stable
set search_path = ''
as $$
  select
    c.id,
    c.listing_id,
    coalesce(l.title, 'Listing removed'),
    (select ph.storage_path from public.listing_photos ph where ph.listing_id = c.listing_id order by ph.sort_order, ph.created_at limit 1),
    case when c.seller_id = (select auth.uid()) then c.buyer_id else c.seller_id end,
    coalesce(nullif(o.farm_name, ''), nullif(o.display_name, ''), 'Origin member'),
    c.seller_id = (select auth.uid()),
    m.body,
    m.image_path is not null,
    m.sender_id = (select auth.uid()),
    c.last_message_at,
    (select count(*) from public.messages u
      where u.conversation_id = c.id and u.read_at is null and u.sender_id <> (select auth.uid()))
  from public.conversations c
  left join public.listings l on l.id = c.listing_id
  left join public.profiles o on o.id = case when c.seller_id = (select auth.uid()) then c.buyer_id else c.seller_id end
  left join lateral (
    select mm.body, mm.image_path, mm.sender_id from public.messages mm
    where mm.conversation_id = c.id order by mm.created_at desc limit 1
  ) m on true
  where (select auth.uid()) in (c.buyer_id, c.seller_id)
  order by c.last_message_at desc;
$$;

revoke execute on function public.my_conversations() from public, anon;
grant execute on function public.my_conversations() to authenticated;
