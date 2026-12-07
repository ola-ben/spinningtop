-- Spinning Top — coupons (discount codes), managed by the admin.
-- Run in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
-- Needs orders.sql, payments.sql, pos.sql, bookings.sql and delivery-outlets.sql first.
--
-- How it works
--   • Admin → Coupons: create a code (e.g. SPIN10), percent or naira off, for
--     products, services or both, with optional minimum spend, dates, usage cap
--     and "once per customer". The On/Off switch takes effect on the live site
--     straight away — no new upload.
--   • A coupon never touches the delivery fee.
--   • Shop checkout: place_order_coupon() places the order and applies the code in
--     one step. The discount is worked out HERE from the database prices, so
--     Paystack always charges the real discounted total.
--   • Service booking form: the code is checked and saved on the booking; staff
--     honour it when they price the job.
--   • Point of sale: admin_pos_sale_coupon() applies the code to the sale.
--   • Uses are counted from orders and bookings that weren't cancelled.
--   • Who manages coupons: the Owner, and roles with "settings.manage".

-- ───────────────────────── table ─────────────────────────
create table if not exists public.coupons (
  id                uuid primary key default gen_random_uuid(),
  code              text not null unique check (code ~ '^[A-Z0-9_-]{3,30}$'),
  description       text not null default '',
  kind              text not null default 'percent' check (kind in ('percent', 'fixed')),
  amount            integer not null check (amount > 0),          -- % (1–100) or naira
  applies_to        text not null default 'products' check (applies_to in ('products', 'services', 'both')),
  min_order         integer not null default 0 check (min_order >= 0),
  starts_on         date,
  ends_on           date,
  max_uses          integer check (max_uses is null or max_uses > 0),
  once_per_customer boolean not null default false,
  active            boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint coupons_percent_max check (kind <> 'percent' or amount <= 100)
);

drop trigger if exists coupons_set_updated_at on public.coupons;
create trigger coupons_set_updated_at
  before update on public.coupons
  for each row execute function public.set_updated_at();

alter table public.coupons enable row level security;

-- Codes are private: only the team reads them. Customers check a code with check_coupon().
drop policy if exists "Team manages coupons" on public.coupons;
create policy "Team manages coupons"
  on public.coupons for all to authenticated
  using ((select public.admin_can('settings.manage'))) with check ((select public.admin_can('settings.manage')));

revoke all on public.coupons from anon;
grant select, insert, update, delete on public.coupons to authenticated;

-- ───────────────────────── where a coupon is recorded ─────────────────────────
alter table public.orders   add column if not exists coupon_code  text not null default '';
alter table public.orders   add column if not exists discount     integer not null default 0 check (discount >= 0);
alter table public.bookings add column if not exists coupon_code  text not null default '';
alter table public.bookings add column if not exists coupon_label text not null default '';   -- e.g. "10% off services"

create index if not exists orders_coupon_idx   on public.orders (coupon_code) where coupon_code <> '';
create index if not exists bookings_coupon_idx on public.bookings (coupon_code) where coupon_code <> '';

-- ───────────────────────── helpers ─────────────────────────
create or replace function public.coupon_phone_key(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select right(regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g'), 10);
$$;

create or replace function public.coupon_label(c public.coupons)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when c.kind = 'percent' then c.amount || '% off' else '₦' || to_char(c.amount, 'FM999,999,999') || ' off' end
         || case c.applies_to when 'products' then ' products' when 'services' then ' services' else '' end;
$$;

-- Uses so far (orders and bookings not cancelled).
create or replace function public.coupon_uses(p_code text)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select (select count(*) from public.orders   where coupon_code = p_code and status <> 'Cancelled')::integer
       + (select count(*) from public.bookings where coupon_code = p_code and status <> 'Cancelled')::integer;
$$;
revoke all on function public.coupon_uses(text) from public, anon, authenticated;

-- Works out a coupon. p_services = -1 means "service booking, price not known yet".
-- Returns { ok, message } or { ok, code, discount, label, applies_to }.
create or replace function public.coupon_quote(
  p_code     text,
  p_products integer,
  p_services integer,
  p_user     uuid,
  p_email    text,
  p_phone    text,
  p_lock     boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c        public.coupons%rowtype;
  v_code   text := upper(trim(coalesce(p_code, '')));
  v_today  date := (now() at time zone 'Africa/Lagos')::date;
  v_booking boolean := p_services < 0;
  v_base   integer;
  v_disc   integer := 0;
  v_email  text := lower(trim(coalesce(p_email, '')));
  v_phone  text := public.coupon_phone_key(p_phone);
  what     text;
begin
  if v_code = '' then
    return jsonb_build_object('ok', false, 'message', 'Enter a coupon code.');
  end if;
  if p_lock then
    select * into c from public.coupons where code = v_code for update;
  else
    select * into c from public.coupons where code = v_code;
  end if;
  if not found or not c.active then
    return jsonb_build_object('ok', false, 'message', 'That coupon code isn''t valid.');
  end if;
  if c.starts_on is not null and v_today < c.starts_on then
    return jsonb_build_object('ok', false, 'message', 'That coupon isn''t active yet.');
  end if;
  if c.ends_on is not null and v_today > c.ends_on then
    return jsonb_build_object('ok', false, 'message', 'That coupon has expired.');
  end if;

  what := case c.applies_to when 'products' then 'shop products' when 'services' then 'services' else 'products and services' end;
  if v_booking then
    if c.applies_to = 'products' then
      return jsonb_build_object('ok', false, 'message', 'That coupon is for shop products only.');
    end if;
  else
    v_base := case c.applies_to when 'products' then greatest(p_products, 0)
                                when 'services' then greatest(p_services, 0)
                                else greatest(p_products, 0) + greatest(p_services, 0) end;
    if v_base = 0 then
      return jsonb_build_object('ok', false, 'message', 'That coupon is for ' || what || ' only.');
    end if;
    if c.min_order > 0 and v_base < c.min_order then
      return jsonb_build_object('ok', false, 'message',
        'Spend at least ₦' || to_char(c.min_order, 'FM999,999,999') || ' on ' || what || ' to use this coupon.');
    end if;
    v_disc := case when c.kind = 'percent' then floor(v_base * c.amount / 100.0)::integer else least(c.amount, v_base) end;
  end if;

  if c.max_uses is not null and public.coupon_uses(c.code) >= c.max_uses then
    return jsonb_build_object('ok', false, 'message', 'That coupon has been fully used.');
  end if;

  if c.once_per_customer then
    if p_user is null and v_email = '' and v_phone = '' then
      return jsonb_build_object('ok', false, 'message', 'Add the customer''s phone number to use this coupon (once per customer).');
    end if;
    if exists (select 1 from public.orders o
                where o.coupon_code = c.code and o.status <> 'Cancelled'
                  and ((p_user is not null and o.user_id = p_user)
                    or (v_email <> '' and lower(o.email) = v_email)
                    or (length(v_phone) = 10 and public.coupon_phone_key(o.phone) = v_phone)))
       or exists (select 1 from public.bookings b
                where b.coupon_code = c.code and b.status <> 'Cancelled'
                  and ((p_user is not null and b.user_id = p_user)
                    or (v_email <> '' and lower(b.email) = v_email)
                    or (length(v_phone) = 10 and public.coupon_phone_key(b.phone) = v_phone))) then
      return jsonb_build_object('ok', false, 'message', 'You''ve already used this coupon.');
    end if;
  end if;

  return jsonb_build_object('ok', true, 'code', c.code, 'discount', v_disc,
                            'label', public.coupon_label(c), 'applies_to', c.applies_to);
end;
$$;
revoke all on function public.coupon_quote(text, integer, integer, uuid, text, text, boolean) from public, anon, authenticated;

-- ───────────────────────── check a code (preview only) ─────────────────────────
-- p_scope: 'shop' (p_amount = cart subtotal), 'booking', or 'pos' (front desk:
-- p_amount = products, p_services = services). The real discount is worked out
-- again when the order / sale is saved.
drop function if exists public.check_coupon(text, text, integer, text, text);
create or replace function public.check_coupon(
  p_code     text,
  p_scope    text,
  p_amount   integer default 0,
  p_email    text default '',
  p_phone    text default '',
  p_services integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if p_scope = 'booking' then
    return public.coupon_quote(p_code, 0, -1, uid, p_email, p_phone);
  end if;
  if p_scope = 'pos' then
    if not public.admin_can('orders.update') then
      return jsonb_build_object('ok', false, 'message', 'Your role can''t record sales.');
    end if;
    return public.coupon_quote(p_code, greatest(coalesce(p_amount, 0), 0), greatest(coalesce(p_services, 0), 0), null, '', p_phone);
  end if;
  return public.coupon_quote(p_code, greatest(coalesce(p_amount, 0), 0), 0, uid,
                             coalesce((select email from auth.users where id = uid), ''), p_phone);
end;
$$;
revoke all on function public.check_coupon(text, text, integer, text, text, integer) from public;
grant execute on function public.check_coupon(text, text, integer, text, text, integer) to anon, authenticated;

-- ───────────────────────── shop checkout with a coupon ─────────────────────────
create or replace function public.place_order_coupon(
  p_items            jsonb,
  p_fulfilment       text,
  p_outlet           text,
  p_delivery_address text,
  p_phone            text,
  p_customer_name    text,
  p_customer_note    text default '',
  p_delivery_zone    uuid default null,
  p_coupon           text default ''
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id text;
  o      public.orders%rowtype;
  q      jsonb;
begin
  new_id := public.place_order(p_items, p_fulfilment, p_outlet, p_delivery_address, p_phone,
                               p_customer_name, p_customer_note, p_delivery_zone);
  if coalesce(trim(p_coupon), '') = '' then
    return new_id;
  end if;
  select * into o from public.orders where id = new_id;
  q := public.coupon_quote(p_coupon, o.subtotal, 0, o.user_id, o.email, o.phone, true);
  if not (q ->> 'ok')::boolean then
    raise exception '%', q ->> 'message';   -- cancels the whole order
  end if;
  update public.orders set coupon_code = q ->> 'code', discount = (q ->> 'discount')::integer where id = new_id;
  insert into public.order_status_history (order_id, status, note)
  values (new_id, 'Received', 'Coupon ' || (q ->> 'code') || ' applied (' || (q ->> 'label') || ')');
  return new_id;
end;
$$;
revoke all on function public.place_order_coupon(jsonb, text, text, text, text, text, text, uuid, text) from public, anon;
grant execute on function public.place_order_coupon(jsonb, text, text, text, text, text, text, uuid, text) to authenticated;

-- ───────────────────────── service booking with a coupon ─────────────────────────
create or replace function public.create_booking_coupon(
  p_full_name text,
  p_phone     text,
  p_email     text,
  p_area      text,
  p_services  text[],
  p_logistics text,
  p_notes     text default '',
  p_photos    text[] default '{}',
  p_outlet    text default '',
  p_coupon    text default ''
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id text;
  q      jsonb;
begin
  if coalesce(trim(p_coupon), '') <> '' then
    q := public.coupon_quote(p_coupon, 0, -1, (select auth.uid()), p_email, p_phone, true);
    if not (q ->> 'ok')::boolean then
      raise exception '%', q ->> 'message';
    end if;
  end if;
  new_id := public.create_booking(p_full_name, p_phone, p_email, p_area, p_services, p_logistics, p_notes, p_photos, p_outlet);
  if q is not null then
    update public.bookings set coupon_code = q ->> 'code', coupon_label = q ->> 'label' where id = new_id;
  end if;
  return new_id;
end;
$$;
revoke all on function public.create_booking_coupon(text, text, text, text, text[], text, text, text[], text, text) from public;
grant execute on function public.create_booking_coupon(text, text, text, text, text[], text, text, text[], text, text) to anon, authenticated;

-- ───────────────────────── point of sale with a coupon ─────────────────────────
create or replace function public.admin_pos_sale_coupon(
  p_items          jsonb,
  p_payment_method text,
  p_outlet         text,
  p_customer_name  text default '',
  p_phone          text default '',
  p_note           text default '',
  p_coupon         text default ''
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id     text;
  v_products integer;
  v_services integer;
  v_disc     integer;
  q          jsonb;
begin
  new_id := public.admin_pos_sale(p_items, p_payment_method, p_outlet, p_customer_name, p_phone, p_note);
  if coalesce(trim(p_coupon), '') = '' then
    return new_id;
  end if;
  select coalesce(sum(unit_price * qty) filter (where product_id is not null), 0)::integer,
         coalesce(sum(unit_price * qty) filter (where product_id is null), 0)::integer
    into v_products, v_services
    from public.order_items where order_id = new_id;
  q := public.coupon_quote(p_coupon, v_products, v_services, null, '', p_phone, true);
  if not (q ->> 'ok')::boolean then
    raise exception '%', q ->> 'message';
  end if;
  v_disc := (q ->> 'discount')::integer;
  update public.orders
     set coupon_code = q ->> 'code', discount = v_disc, paid_amount = subtotal - v_disc
   where id = new_id;
  return new_id;
end;
$$;
revoke all on function public.admin_pos_sale_coupon(jsonb, text, text, text, text, text, text) from public, anon;
grant execute on function public.admin_pos_sale_coupon(jsonb, text, text, text, text, text, text) to authenticated;

-- ───────────────────────── admin: coupons with their use counts ─────────────────────────
create or replace function public.admin_coupons()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.admin_can('settings.manage') then
    raise exception 'Your role can''t manage coupons.';
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(c) || jsonb_build_object(
             'uses', public.coupon_uses(c.code),
             'discount_given', (select coalesce(sum(discount), 0) from public.orders
                                 where coupon_code = c.code and status <> 'Cancelled' and payment_status = 'paid'))
           order by c.created_at desc)
    from public.coupons c), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_coupons() from public, anon;
grant execute on function public.admin_coupons() to authenticated;

-- ───────────────────────── payments: charge the discounted total ─────────────────────────
-- Same as payments.sql, with "- discount" (the delivery fee is never discounted).
create or replace function public.payment_order_details(p_secret text, p_order_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  o public.orders%rowtype;
begin
  if not public.payments_secret_ok(p_secret) then raise exception 'Forbidden'; end if;
  select * into o from public.orders where id = p_order_id;
  if not found then return null; end if;
  return jsonb_build_object(
    'id', o.id,
    'email', o.email,
    'customer_name', o.customer_name,
    'phone', o.phone,
    'status', o.status,
    'payment_status', o.payment_status,
    'total', o.subtotal - o.discount + o.delivery_fee
  );
end;
$$;

create or replace function public.payment_confirm(p_secret text, p_order_id text, p_reference text, p_amount_kobo bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o        public.orders%rowtype;
  v_total  integer;
  reopened boolean := false;
begin
  if not public.payments_secret_ok(p_secret) then raise exception 'Forbidden'; end if;

  select * into o from public.orders where id = p_order_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'Order not found');
  end if;
  if o.payment_status = 'paid' then
    return jsonb_build_object('ok', true, 'already', true, 'status', o.status);
  end if;

  v_total := o.subtotal - o.discount + o.delivery_fee;
  if coalesce(p_amount_kobo, 0) < v_total::bigint * 100 then
    insert into public.order_status_history (order_id, status, note)
    values (o.id, o.status, 'Payment amount did not match the order total (reference ' || left(coalesce(p_reference, ''), 80) || '). Please check Paystack.');
    return jsonb_build_object('ok', false, 'message', 'Amount does not match the order total');
  end if;

  reopened := o.status = 'Cancelled' and o.auto_cancelled_at is not null;

  update public.orders
     set payment_status    = 'paid',
         paid_at           = now(),
         paid_amount       = (p_amount_kobo / 100)::integer,
         payment_reference = left(coalesce(p_reference, ''), 120),
         status            = case when reopened then 'Received' else status end,
         auto_cancelled_at = case when reopened then null else auto_cancelled_at end
   where id = o.id;

  insert into public.order_status_history (order_id, status, note)
  values (o.id, case when reopened then 'Received' else o.status end,
          case when reopened then 'Payment received online. Order re-opened.' else 'Payment received online' end);

  return jsonb_build_object('ok', true, 'status', case when reopened then 'Received' else o.status end, 'reopened', reopened);
end;
$$;

revoke all on function public.payment_order_details(text, text) from public;
revoke all on function public.payment_confirm(text, text, text, bigint) from public;
grant execute on function public.payment_order_details(text, text) to anon, authenticated;
grant execute on function public.payment_confirm(text, text, text, bigint) to anon, authenticated;
