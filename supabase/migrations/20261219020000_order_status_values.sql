-- New order states for in-app payments. Kept in their own migration because Postgres
-- can't use a new enum value in the same transaction that adds it.
alter type public.order_status add value if not exists 'awaiting_payment' before 'paid';
alter type public.order_status add value if not exists 'canceled';
