-- Origin Marketplace: payments (Stripe Connect), chat photos, push tokens,
-- phone verification and admin tools.

-- Profiles: Stripe ids and payout status ------------------------------------

alter table public.profiles
  add column payouts_enabled boolean not null default false;

-- Buyers' checkout needs to know whether a seller can be paid in the app.
grant select (payouts_enabled) on public.profiles to anon, authenticated;
-- stripe_account_id stays private and is written only by Edge Functions.

-- Orders ---------------------------------------------------------------------
-- Money flow: buyer pays the platform (PaymentIntent) -> held -> seller marks the
-- animals picked up -> buyer confirms, or 72 hours pass without a dispute ->
-- transfer to the seller's connected account minus the platform fee.

alter table public.orders
  alter column status set default 'awaiting_payment',
  add column stripe_charge_id text,
  add column stripe_transfer_id text,
  add column stripe_refund_id text,
  add column paid_at timestamptz,
  add column picked_up_at timestamptz,
  add column release_after timestamptz,
  add column released_at timestamptz,
  add column disputed_at timestamptz,
  add column dispute_reason text check (char_length(dispute_reason) <= 2000),
  add column refunded_at timestamptz,
  add column canceled_at timestamptz;

create index orders_buyer_idx on public.orders (buyer_id, created_at desc);
create index orders_seller_idx on public.orders (seller_id, created_at desc);
create index orders_release_due_idx on public.orders (release_after) where status = 'picked_up';

-- A listing can only be sold once.
create unique index orders_one_sale_per_listing on public.orders (listing_id)
  where status in ('paid', 'picked_up', 'disputed', 'released');

-- Orders the signed-in user bought or sold, newest first, with what the list needs.
create function public.my_orders()
returns table (
  id uuid,
  listing_id uuid,
  listing_title text,
  cover_path text,
  i_am_seller boolean,
  other_name text,
  amount_cents bigint,
  fee_cents bigint,
  status public.order_status,
  created_at timestamptz,
  paid_at timestamptz,
  picked_up_at timestamptz,
  release_after timestamptz,
  released_at timestamptz,
  dispute_reason text
)
language sql
stable
set search_path = ''
as $$
  select
    o.id,
    o.listing_id,
    coalesce(l.title, 'Listing removed'),
    (select ph.storage_path from public.listing_photos ph where ph.listing_id = o.listing_id order by ph.sort_order, ph.created_at limit 1),
    o.seller_id = (select auth.uid()),
    coalesce(nullif(p.farm_name, ''), nullif(p.display_name, ''), 'Origin member'),
    o.amount_cents,
    o.fee_cents,
    o.status,
    o.created_at,
    o.paid_at,
    o.picked_up_at,
    o.release_after,
    o.released_at,
    o.dispute_reason
  from public.orders o
  left join public.listings l on l.id = o.listing_id
  left join public.profiles p on p.id = case when o.seller_id = (select auth.uid()) then o.buyer_id else o.seller_id end
  where (select auth.uid()) in (o.buyer_id, o.seller_id)
    and o.status <> 'awaiting_payment'
  order by o.created_at desc;
$$;

revoke execute on function public.my_orders() from public, anon;
grant execute on function public.my_orders() to authenticated;

-- Admins ---------------------------------------------------------------------

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
-- No policies: only the service role and SQL editor manage admins.

create function public.is_admin()
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

create policy "admins see all listings" on public.listings
  for select to authenticated using ((select public.is_admin()));
create policy "admins moderate listings" on public.listings
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admins see all orders" on public.orders
  for select to authenticated using ((select public.is_admin()));

-- Reports ----------------------------------------------------------------------

alter table public.reports
  add column status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  add column resolved_at timestamptz,
  add column resolved_by uuid references public.profiles (id) on delete set null,
  add column resolution_note text;

create index reports_open_idx on public.reports (created_at desc) where status = 'open';

create policy "admins see reports" on public.reports
  for select to authenticated using ((select public.is_admin()));
create policy "admins resolve reports" on public.reports
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- Open reports with names and titles, for the admin screen.
create function public.admin_reports()
returns table (
  id uuid,
  created_at timestamptz,
  reason text,
  reporter_name text,
  listing_id uuid,
  listing_title text,
  listing_status public.listing_status,
  reported_user_id uuid,
  reported_name text
)
language plpgsql
stable
security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  return query
    select r.id, r.created_at, r.reason,
      coalesce(nullif(rp.farm_name, ''), nullif(rp.display_name, ''), 'Member'),
      r.listing_id, l.title, l.status,
      coalesce(r.reported_user_id, l.seller_id),
      coalesce(nullif(up.farm_name, ''), nullif(up.display_name, ''), 'Member')
    from public.reports r
    left join public.profiles rp on rp.id = r.reporter_id
    left join public.listings l on l.id = r.listing_id
    left join public.profiles up on up.id = coalesce(r.reported_user_id, l.seller_id)
    where r.status = 'open'
    order by r.created_at desc;
end;
$$;
revoke execute on function public.admin_reports() from public, anon;
grant execute on function public.admin_reports() to authenticated;

-- Disputed orders, for the admin screen.
create function public.admin_disputes()
returns table (
  id uuid,
  listing_title text,
  buyer_name text,
  seller_name text,
  amount_cents bigint,
  dispute_reason text,
  disputed_at timestamptz
)
language plpgsql
stable
security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  return query
    select o.id, coalesce(l.title, 'Listing removed'),
      coalesce(nullif(b.farm_name, ''), nullif(b.display_name, ''), 'Buyer'),
      coalesce(nullif(s.farm_name, ''), nullif(s.display_name, ''), 'Seller'),
      o.amount_cents, o.dispute_reason, o.disputed_at
    from public.orders o
    left join public.listings l on l.id = o.listing_id
    left join public.profiles b on b.id = o.buyer_id
    left join public.profiles s on s.id = o.seller_id
    where o.status = 'disputed'
    order by o.disputed_at;
end;
$$;
revoke execute on function public.admin_disputes() from public, anon;
grant execute on function public.admin_disputes() to authenticated;

-- Phone verification -------------------------------------------------------------
-- Confirming a phone number through Supabase Auth (SMS code) earns the verified badge.

create function public.handle_phone_confirmed()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if new.phone_confirmed_at is not null
     and (old.phone_confirmed_at is null or old.phone is distinct from new.phone) then
    update public.profiles
      set verified = true,
          phone = case when new.phone is null or new.phone = '' then phone
                       when left(new.phone, 1) = '+' then new.phone
                       else '+' || new.phone end
      where id = new.id;
  end if;
  return new;
end;
$$;

create trigger on_auth_phone_confirmed
  after update of phone_confirmed_at, phone on auth.users
  for each row execute function public.handle_phone_confirmed();

-- Push tokens ------------------------------------------------------------------------

create table public.push_tokens (
  token text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android', 'web')),
  updated_at timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;

create policy "users see own push tokens" on public.push_tokens
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "users remove own push tokens" on public.push_tokens
  for delete to authenticated using ((select auth.uid()) = user_id);

-- A device's token belongs to whoever signed in on it last.
create function public.register_push_token(p_token text, p_platform text)
returns void
language plpgsql
security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  insert into public.push_tokens (token, user_id, platform, updated_at)
  values (p_token, (select auth.uid()), p_platform, now())
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end;
$$;
revoke execute on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;

-- Photos in chat ----------------------------------------------------------------------
-- Private bucket. Paths are "<conversation_id>/<sender_id>/<file>".

insert into storage.buckets (id, name, public) values ('message-photos', 'message-photos', false)
on conflict (id) do nothing;

-- The conversation a storage path belongs to, or null if the path is malformed.
create function public.conversation_from_path(p_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when split_part(p_name, '/', 1) ~ '^[0-9a-fA-F-]{36}$' then split_part(p_name, '/', 1)::uuid
  end;
$$;

create function public.is_conversation_participant(p_conversation uuid)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (
    select 1 from public.conversations c
    where c.id = p_conversation and (select auth.uid()) in (c.buyer_id, c.seller_id)
  );
$$;
revoke execute on function public.is_conversation_participant(uuid) from public, anon;
grant execute on function public.is_conversation_participant(uuid) to authenticated;

create policy "participants view chat photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'message-photos' and public.is_conversation_participant(public.conversation_from_path(name)));
create policy "participants upload chat photos" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'message-photos'
    and split_part(name, '/', 2) = (select auth.uid())::text
    and public.is_conversation_participant(public.conversation_from_path(name))
  );

-- A message's photo must live in that conversation's folder.
drop policy "participants send messages" on public.messages;
create policy "participants send messages" on public.messages
  for insert to authenticated with check (
    (select auth.uid()) = sender_id
    and exists (select 1 from public.conversations c
                where c.id = conversation_id and (select auth.uid()) in (c.buyer_id, c.seller_id))
    and (image_path is null or public.conversation_from_path(image_path) = conversation_id)
  );
