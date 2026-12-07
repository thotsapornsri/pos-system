-- Each POS order can carry a customer name and a free-text note, entered
-- on the Selling page and shown in the daily sales report's order
-- drill-down and on the receipt. Additive only — existing sales get ''.
-- Run in the Supabase SQL editor after 0012_product_discount_type.sql.

alter table public.sales add column if not exists customer_name text not null default '';
alter table public.sales add column if not exists note text not null default '';
