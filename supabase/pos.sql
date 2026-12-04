-- Spinning Top — Point of sale (front desk / walk-in sales).
-- Run in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
-- Needs orders.sql, payments.sql and product-sizes.sql first.
--
-- How it works
--   • Front desk staff (role with "orders.update") ring up a sale on Admin → Point of sale.
--   • admin_pos_sale() saves it as a normal order with channel "Walk-in", already paid
--     and completed ("Delivered"), so it shows in Admin → Orders, the Dashboard and
--     Reports straight away, next to online orders.
--   • Service prices live in service_prices (Admin → Price list, CSV upload/export).
--   • Product and price-list prices come from the database (never the browser). Staff can also
--     add a service / custom line with their own name and price (e.g. "Laundry — 5 shirts").
--   • Sizes are checked like
--     online orders. No customer email is stored, so no emails are sent for walk-in sales.

-- ───────────────────────── service price list ─────────────────────────
-- Services sold at the front desk with a fixed price (e.g. "2 pieces Suit — Complete
-- Service, Coloured" ₦3,000). Managed on Admin → Price list; tapped in the till.
create table if not exists public.service_prices (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) between 1 and 120),
  description text not null default '' check (length(description) <= 300),
  category    text not null default '' check (length(category) <= 60),
  price       integer not null check (price >= 0 and price <= 100000000),
  active      boolean not null default true,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists service_prices_name_idx on public.service_prices (lower(name));

drop trigger if exists service_prices_set_updated_at on public.service_prices;
create trigger service_prices_set_updated_at
  before update on public.service_prices
  for each row execute function public.set_updated_at();

alter table public.service_prices enable row level security;

-- Front desk (orders.update) and product editors can see the list; product editors change it.
drop policy if exists "Team reads service prices" on public.service_prices;
create policy "Team reads service prices" on public.service_prices
  for select to authenticated
  using ((select public.admin_can('orders.update')) or (select public.admin_can('products.edit')));

drop policy if exists "Team manages service prices" on public.service_prices;
create policy "Team manages service prices" on public.service_prices
  for all to authenticated
  using ((select public.admin_can('products.edit'))) with check ((select public.admin_can('products.edit')));

revoke all on public.service_prices from anon;
grant select, insert, update, delete on public.service_prices to authenticated;

-- ───────────────────────── record a sale ─────────────────────────
create or replace function public.admin_pos_sale(
  p_items          jsonb,          -- [{ "product_id": "...", "qty": 2, "size": "M" }] or a service / custom line:
                                   -- [{ "custom_name": "Laundry — 5 shirts", "custom_price": 3500, "qty": 1 }]
                                   -- or a price-list service: [{ "service_id": "<uuid>", "qty": 1 }]
  p_payment_method text,           -- 'cash' | 'transfer' | 'card'
  p_outlet         text,
  p_customer_name  text default '',
  p_phone          text default '',
  p_note           text default ''
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid     uuid := (select auth.uid());
  v_staff text;
  new_id  text;
  line    jsonb;
  prod    public.products%rowtype;
  q       integer;
  v_size  text;
  v_name  text;
  v_price integer;
  total   integer := 0;
begin
  if not public.admin_can('orders.update') then
    raise exception 'Your role can''t record sales.';
  end if;
  if p_payment_method not in ('cash', 'transfer', 'card') then
    raise exception 'Choose how the customer paid.';
  end if;
  if coalesce(trim(p_outlet), '') = '' then
    raise exception 'Choose the outlet.';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one product.';
  end if;
  if jsonb_array_length(p_items) > 100 then
    raise exception 'Too many lines in one sale.';
  end if;

  select coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), u.email, 'staff')
    into v_staff from auth.users u where u.id = uid;

  insert into public.orders (user_id, customer_name, email, phone, fulfilment, outlet, customer_note,
                             status, payment_status, payment_method, channel, paid_at, admin_note)
  values (
    null,
    left(coalesce(nullif(trim(p_customer_name), ''), 'Walk-in customer'), 120),
    '',
    left(coalesce(trim(p_phone), ''), 40),
    'pickup',
    left(trim(p_outlet), 120),
    left(coalesce(trim(p_note), ''), 1000),
    'Delivered',
    'paid',
    p_payment_method,
    'Walk-in',
    now(),
    'Sold at the front desk by ' || coalesce(v_staff, 'staff')
  )
  returning id into new_id;

  for line in select * from jsonb_array_elements(p_items) loop
    q := coalesce((line ->> 'qty')::integer, 0);
    if q < 1 or q > 999 then
      raise exception 'Invalid quantity.';
    end if;
    -- Service from the price list: name and price come from the database.
    if coalesce(line ->> 'service_id', '') <> '' then
      select left(sp.name || case when sp.description <> '' then ' — ' || sp.description else '' end, 200), sp.price
        into v_name, v_price
        from public.service_prices sp
       where sp.id = (line ->> 'service_id')::uuid and sp.active;
      if not found then
        raise exception 'A service in this sale is no longer on the price list. Refresh and try again.';
      end if;
      insert into public.order_items (order_id, product_id, name, size, image_url, unit_price, qty)
      values (new_id, null, v_name, '', null, v_price, q);
      total := total + v_price * q;
      continue;
    end if;

    -- Service / custom line typed in at the front desk (e.g. laundry, dry cleaning, repairs).
    if coalesce(trim(line ->> 'custom_name'), '') <> '' then
      v_name := left(trim(line ->> 'custom_name'), 120);
      v_price := coalesce((line ->> 'custom_price')::integer, -1);
      if v_price < 0 or v_price > 100000000 then
        raise exception 'Enter a valid price for %.', v_name;
      end if;
      insert into public.order_items (order_id, product_id, name, size, image_url, unit_price, qty)
      values (new_id, null, v_name, '', null, v_price, q);
      total := total + v_price * q;
      continue;
    end if;

    select * into prod from public.products where id = (line ->> 'product_id');
    if not found then
      raise exception 'A product in this sale no longer exists. Refresh and try again.';
    end if;
    v_size := left(trim(coalesce(line ->> 'size', '')), 20);
    if coalesce(array_length(prod.sizes, 1), 0) > 0 then
      if v_size = '' or not (v_size = any (prod.sizes)) then
        raise exception 'Choose a size for %.', prod.name;
      end if;
    else
      v_size := '';
    end if;
    insert into public.order_items (order_id, product_id, name, size, image_url, unit_price, qty)
    values (new_id, prod.id,
            prod.name || case when v_size <> '' then ' — Size ' || v_size else '' end,
            prod.size, prod.image_url, prod.price, q);
    total := total + prod.price * q;
  end loop;

  update public.orders set subtotal = total, paid_amount = total where id = new_id;
  insert into public.order_status_history (order_id, status, note)
  values (new_id, 'Delivered', 'Walk-in sale at ' || left(trim(p_outlet), 120) || ' (' || p_payment_method || ')');

  return new_id;
end;
$$;

revoke all on function public.admin_pos_sale(jsonb, text, text, text, text, text) from public, anon;
grant execute on function public.admin_pos_sale(jsonb, text, text, text, text, text) to authenticated;
