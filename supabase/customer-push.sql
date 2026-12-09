-- Spinning Top — phone notifications for CUSTOMERS (order and booking updates).
-- Run in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
-- Needs push.sql (team notifications) and payments.sql first.
--
-- How it works
--   • A signed-in customer taps "Turn on" on the website's own "Get order updates"
--     card, then allows notifications; their device's push address is saved here.
--   • When their order or booking changes (confirmed, ready, out for delivery,
--     delivered…), order-mail.php on cPanel emails them as before AND pings their
--     phone. Customers only ever get notifications about their own orders.
--   Separate from the team's devices (push_subscriptions), so a customer never
--   receives admin alerts.

create table if not exists public.customer_push (
  id          bigserial primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  user_agent  text not null default '',
  created_at  timestamptz not null default now()
);
create index if not exists customer_push_user_idx on public.customer_push (user_id);
alter table public.customer_push enable row level security;   -- only through the functions below

-- Save this device for the signed-in customer.
create or replace function public.customer_push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'Sign in to get order updates.'; end if;
  if coalesce(p_endpoint, '') !~ '^https://' or length(p_endpoint) > 1000 then raise exception 'Invalid push address.'; end if;
  insert into public.customer_push (user_id, endpoint, p256dh, auth, user_agent)
  values ((select auth.uid()), p_endpoint, left(coalesce(p_p256dh, ''), 200), left(coalesce(p_auth, ''), 100), left(coalesce(p_user_agent, ''), 300))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent;
end;
$$;

-- Is this device saved for me? (so the website shows the right switch position)
create or replace function public.customer_push_has(p_endpoint text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.customer_push where endpoint = p_endpoint and user_id = (select auth.uid()));
$$;

-- Turn updates off for this device.
create or replace function public.customer_push_unsubscribe(p_endpoint text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.customer_push where endpoint = p_endpoint and user_id = (select auth.uid());
$$;

-- Devices of the customer who owns an order / booking (cPanel only).
create or replace function public.customer_push_targets(p_secret text, p_kind text, p_id text)
returns table (endpoint text, p256dh text, auth text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner uuid;
begin
  if not public.payments_secret_ok(p_secret) then raise exception 'Forbidden'; end if;
  if p_kind = 'order' then
    select o.user_id into owner from public.orders o where o.id = p_id;
  elsif p_kind = 'booking' then
    select b.user_id into owner from public.bookings b where b.id = p_id;
  end if;
  if owner is null then return; end if;
  return query select s.endpoint, s.p256dh, s.auth from public.customer_push s where s.user_id = owner;
end;
$$;

-- Remove a device the push service says no longer exists (cPanel only).
create or replace function public.customer_push_forget(p_secret text, p_endpoint text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.payments_secret_ok(p_secret) then raise exception 'Forbidden'; end if;
  delete from public.customer_push where endpoint = p_endpoint;
end;
$$;

revoke all on function public.customer_push_subscribe(text, text, text, text) from public, anon;
revoke all on function public.customer_push_has(text) from public, anon;
revoke all on function public.customer_push_unsubscribe(text) from public, anon;
revoke all on function public.customer_push_targets(text, text, text) from public;
revoke all on function public.customer_push_forget(text, text) from public;
grant execute on function public.customer_push_subscribe(text, text, text, text) to authenticated;
grant execute on function public.customer_push_has(text) to authenticated;
grant execute on function public.customer_push_unsubscribe(text) to authenticated;
-- cPanel calls these with the publishable key; the shared secret protects them.
grant execute on function public.customer_push_targets(text, text, text) to anon, authenticated;
grant execute on function public.customer_push_forget(text, text) to anon, authenticated;
