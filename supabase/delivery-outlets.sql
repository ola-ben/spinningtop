-- Spinning Top — delivery fees per outlet (Oluyole and Dominion University).
-- Run in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
-- Needs delivery.sql and product-sizes.sql first.
--
-- How it works
--   • Admin → Delivery: each area has a fee for each outlet. A blank fee = that outlet
--     does not deliver to the area. Stored in delivery_zones.outlet_prices, keyed by
--     outlet name: {"Oluyole, Ibadan": 600, "Dominion University": 2000}.
--   • The customer picks the outlet (shop header / checkout); place_order() charges
--     that outlet's fee from the database — never a price sent by the browser.
--   • Areas with no per-outlet fees keep using their single fee (delivery_zones.price).
--   • orders.outlet now also records which outlet sends a delivery.

alter table public.delivery_zones add column if not exists outlet_prices jsonb not null default '{}';
alter table public.products add column if not exists sizes text[] not null default '{}';

drop function if exists public.place_order(jsonb, text, text, text, text, text, text);
drop function if exists public.place_order(jsonb, text, text, text, text, text, text, uuid);
create or replace function public.place_order(
  p_items            jsonb,
  p_fulfilment       text,
  p_outlet           text,
  p_delivery_address text,
  p_phone            text,
  p_customer_name    text,
  p_customer_note    text default '',
  p_delivery_zone    uuid default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid       uuid := (select auth.uid());
  new_id    text;
  line      jsonb;
  prod      public.products%rowtype;
  q         integer;
  total     integer := 0;
  n_lines   integer := 0;
  v_courier text := '';
  v_area    text := '';
  v_fee     integer := 0;
  v_prices  jsonb := '{}';
  v_size    text;
begin
  if uid is null then
    raise exception 'Please sign in to place an order.';
  end if;
  if p_fulfilment not in ('pickup', 'delivery') then
    raise exception 'Choose pickup or delivery.';
  end if;
  if coalesce(trim(p_outlet), '') = '' then
    raise exception '%', case when p_fulfilment = 'pickup' then 'Choose a pickup outlet.' else 'Choose the outlet to deliver from.' end;
  end if;
  if p_fulfilment = 'delivery' and coalesce(trim(p_delivery_address), '') = '' then
    raise exception 'Enter a delivery address.';
  end if;
  if p_fulfilment = 'delivery' then
    select courier, area, price, coalesce(outlet_prices, '{}') into v_courier, v_area, v_fee, v_prices
      from public.delivery_zones where id = p_delivery_zone and active;
    if not found then
      raise exception 'Choose your delivery area.';
    end if;
    -- Fees per outlet (delivery-outlets.sql): {"Oluyole, Ibadan": 600, "Dominion University": 2000}.
    -- Areas without per-outlet fees keep their single fee.
    if v_prices <> '{}'::jsonb then
      if not (v_prices ? trim(p_outlet)) then
        raise exception 'We don''t deliver to % from the % outlet. Choose the other outlet or pickup.', v_area, trim(p_outlet);
      end if;
      v_fee := (v_prices ->> trim(p_outlet))::integer;
    end if;
  end if;
  if coalesce(trim(p_phone), '') = '' then
    raise exception 'Enter a phone number so we can reach you.';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Your cart is empty.';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'Too many different items in one order.';
  end if;

  insert into public.orders (user_id, customer_name, email, phone, fulfilment, outlet, delivery_address, customer_note,
                             delivery_courier, delivery_area, delivery_fee)
  values (
    uid,
    left(coalesce(trim(p_customer_name), ''), 120),
    coalesce((select email from auth.users where id = uid), ''),
    left(trim(p_phone), 40),
    p_fulfilment,
    left(trim(p_outlet), 120),  -- pickup outlet, or the outlet delivering
    case when p_fulfilment = 'delivery' then left(trim(p_delivery_address), 500) else '' end,
    left(coalesce(trim(p_customer_note), ''), 1000),
    v_courier,
    v_area,
    v_fee
  )
  returning id into new_id;

  for line in select * from jsonb_array_elements(p_items) loop
    q := coalesce((line ->> 'qty')::integer, 0);
    if q < 1 or q > 99 then
      raise exception 'Invalid quantity.';
    end if;
    select * into prod from public.products
      where id = (line ->> 'product_id') and status = 'published';
    if not found then
      raise exception 'A product in your cart is no longer available. Please refresh and try again.';
    end if;
    if not prod.in_stock then
      raise exception '% is out of stock. Remove it from your cart to continue.', prod.name;
    end if;
    -- Clothing etc.: if the product has sizes (S, M, L…), one must be chosen and valid.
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
    n_lines := n_lines + 1;
  end loop;

  update public.orders set subtotal = total where id = new_id;
  insert into public.order_status_history (order_id, status, note) values (new_id, 'Received', 'Order placed on the website');

  -- Save phone/address to the customer's profile if they hadn't added them yet.
  update public.profiles
     set phone = case when coalesce(phone, '') = '' then left(trim(p_phone), 40) else phone end,
         address = case when coalesce(address, '') = '' and p_fulfilment = 'delivery'
                        then left(trim(p_delivery_address), 500) else address end
   where id = uid;

  return new_id;
end;
$$;

revoke all on function public.place_order(jsonb, text, text, text, text, text, text, uuid) from public, anon;
grant execute on function public.place_order(jsonb, text, text, text, text, text, text, uuid) to authenticated;
