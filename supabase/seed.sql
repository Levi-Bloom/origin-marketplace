-- Sample data for local development (`npx supabase db reset` loads it).
-- Two sellers near Amarillo, TX with a handful of active listings. No photos: add some from the app.
-- Sign in with any email; codes arrive in the local inbox at http://127.0.0.1:54324.

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('a0000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'rockingh@example.com', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('a0000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'caprock@example.com', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now());

-- The on_auth_user_created trigger made empty profiles; fill them in.
update public.profiles set display_name = 'Sam Hollis', farm_name = 'Rocking H Ranch', city = 'Canyon', state = 'TX',
  latitude = 34.98, longitude = -101.92, verified = true
where id = 'a0000000-0000-4000-8000-000000000001';
update public.profiles set display_name = 'Dana Moreno', farm_name = 'Caprock Farms', city = 'Hereford', state = 'TX',
  latitude = 34.8151, longitude = -102.3977
where id = 'a0000000-0000-4000-8000-000000000002';

insert into public.listings (seller_id, title, species, breed, sex, age_months, weight_lbs, head_count, price_cents, price_type, description, city, state, latitude, longitude, status, official_ids)
values
  ('a0000000-0000-4000-8000-000000000001', '12 Angus heifers, bred', 'cattle', 'Black Angus', 'female', 19, 1050, 12, 215000, 'each',
   'Gentle, home-raised heifers off native grass. Preg-checked, due in March.', 'Canyon', 'TX', 34.98, -101.92, 'active', '{840003123456789,840003123456790}'),
  ('a0000000-0000-4000-8000-000000000001', 'Quarter horse gelding', 'horses', 'Sorrel', 'castrated', 84, 1100, 1, 650000, 'each',
   'Ranch broke, good in the trailer, used for sorting cattle.', 'Canyon', 'TX', 34.98, -101.92, 'active', '{}'),
  ('a0000000-0000-4000-8000-000000000002', 'Registered Boer doeling', 'goats', 'Boer', 'female', 4, 45, 1, 45000, 'each',
   'ABGA papers transfer with the sale.', 'Hereford', 'TX', 34.8151, -102.3977, 'active', '{}'),
  ('a0000000-0000-4000-8000-000000000002', '30 feeder pigs', 'swine', 'Duroc cross', 'mixed', 2, 50, 30, 310, 'per_lb',
   'Weaned and eating well. Priced by weight at pickup.', 'Hereford', 'TX', 34.8151, -102.3977, 'active', '{}'),
  ('a0000000-0000-4000-8000-000000000002', '25 laying hens', 'poultry', 'Rhode Island Red', 'female', 12, 6, 25, 45000, 'lot',
   'Laying well. Take the whole flock.', 'Hereford', 'TX', 34.8151, -102.3977, 'active', '{}');

-- Make yourself an admin after signing in once (replace the email):
-- insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';
