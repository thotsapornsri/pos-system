-- Lets the Owner correct a recorded sale (date, customer, note, payment,
-- and the items/qty/prices) from the daily sales report. Done as one
-- SECURITY DEFINER function so the item rows, the header, and the
-- recomputed total/subtotal/tax change together in a single transaction —
-- a half-applied edit can't leave a sale whose total disagrees with its
-- items. Owner-only, same as the existing sales_delete policy.
-- Requires 0013 (customer_name / note). Run after 0014_store_payment.sql.

create or replace function public.update_sale(
  p_sale_id uuid,
  p_customer_name text,
  p_note text,
  p_payment_method text,
  p_created_at timestamptz,
  p_items jsonb
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store uuid := public.current_store_id();
  v_total numeric;
  v_rate numeric;
  v_sub numeric;
begin
  if public.app_role() is distinct from 'Owner' then
    raise exception 'Only the Owner can edit sales';
  end if;
  if not exists (select 1 from public.sales where id = p_sale_id and store_id = v_store) then
    raise exception 'Sale not found';
  end if;
  if p_payment_method not in ('cash', 'card', 'bank') then
    raise exception 'Invalid payment method';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'A sale needs at least one item';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) i
    where coalesce((i ->> 'qty')::numeric, 0) <= 0
       or coalesce((i ->> 'unitPrice')::numeric, -1) < 0
       or coalesce(i ->> 'productName', '') = ''
  ) then
    raise exception 'Each item needs a name, qty > 0 and price >= 0';
  end if;

  delete from public.sale_items where sale_id = p_sale_id;

  insert into public.sale_items (sale_id, product_id, product_name, qty, unit_price, line_total)
  select p_sale_id,
         nullif(i ->> 'productId', '')::bigint,
         i ->> 'productName',
         (i ->> 'qty')::numeric,
         (i ->> 'unitPrice')::numeric,
         round((i ->> 'qty')::numeric * (i ->> 'unitPrice')::numeric, 2)
  from jsonb_array_elements(p_items) i;

  select coalesce(sum(line_total), 0) into v_total from public.sale_items where sale_id = p_sale_id;
  select tax_rate into v_rate from public.stores where id = v_store;
  v_sub := v_total / (1 + coalesce(v_rate, 0) / 100);

  update public.sales
     set customer_name = coalesce(p_customer_name, ''),
         note = coalesce(p_note, ''),
         payment_method = p_payment_method,
         created_at = p_created_at,
         total = v_total,
         subtotal = v_sub,
         tax = v_total - v_sub
   where id = p_sale_id;
end;
$$;
