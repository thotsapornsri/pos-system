-- Payment-receiving details for the bank-transfer step: a PromptPay ID
-- (phone or national ID linked to the shop's account) used to generate a
-- PromptPay QR with the order amount, plus the bank / account number /
-- account name shown beside it.
--
-- Deliberately NOT columns on `stores`: 0007 made `stores` readable by
-- anyone (for the login-page branding), and a national-ID PromptPay number
-- must not be. Only signed-in staff of the same store can read this row;
-- only `settings` holders can change it. Additive only.
-- Run in the Supabase SQL editor after 0013_sale_customer_note.sql.

create table if not exists public.store_payment (
  store_id uuid primary key references public.stores (id) default public.current_store_id(),
  promptpay_id text not null default '',
  bank_name text not null default '',
  account_no text not null default '',
  account_name text not null default ''
);

alter table public.store_payment enable row level security;

drop policy if exists store_payment_select on public.store_payment;
create policy store_payment_select on public.store_payment for select
  using (store_id = public.current_store_id());

drop policy if exists store_payment_write on public.store_payment;
create policy store_payment_write on public.store_payment for all
  using (store_id = public.current_store_id() and public.has_perm('settings'))
  with check (store_id = public.current_store_id() and public.has_perm('settings'));
