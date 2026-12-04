-- Lets a product's discount be either a fixed amount (baht) or a
-- percentage of the full price. Existing rows default to 'amount', which
-- is how 0011's discount column was already interpreted, so nothing that
-- is currently charged changes. Additive only.
-- Run in the Supabase SQL editor after 0011_product_discount.sql.

alter table public.products add column if not exists discount_type text not null default 'amount';

alter table public.products drop constraint if exists products_discount_type_check;
alter table public.products add constraint products_discount_type_check check (discount_type in ('amount', 'percent'));
