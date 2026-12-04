-- Products get a full (list) price and a discount amount (baht). The
-- existing `price` column keeps its meaning as the price actually charged
-- — now the net price, full_price - discount, computed by the app on save
-- — so the cart, sales records, receipts, sales orders and reports all keep
-- reading `price` unchanged and automatically use the net price.
--
-- Additive only: no table is dropped. Existing products are backfilled to
-- full_price = price, discount = 0, so nothing they sell for changes.
-- Run in the Supabase SQL editor after 0010_repair_helper_functions.sql.

alter table public.products add column if not exists full_price numeric not null default 0;
alter table public.products add column if not exists discount numeric not null default 0;

update public.products set full_price = price where full_price = 0 and discount = 0;

alter table public.products drop constraint if exists products_discount_nonneg;
alter table public.products add constraint products_discount_nonneg check (discount >= 0);
