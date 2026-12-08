-- Spinning Top — store switches on Admin → Settings.
-- Run in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
-- Needs admin-access.sql (site_settings table) and payments.sql first.
--
-- The switches live in site_settings, key "store":
--   onlinePayment  Paystack at checkout. Off → new website orders are "pay on pickup /
--                  delivery" (enforced below, in the database).
--   whatsappCart   "Order on WhatsApp" button in the cart.
--   wishlist       ♡ save-for-later on products and the Wishlist pages.
--   maintenance    whole website shows "We'll be back soon" (admin keeps working).
--   academy        /academy shows the courses from Admin → Academy (academy.sql). Off = "Coming soon".
-- Only the Owner and roles with "settings.manage" can change them (site_settings policy).

insert into public.site_settings (key, value)
values ('store', '{"onlinePayment": true, "whatsappCart": true, "wishlist": true, "maintenance": false}')
on conflict (key) do nothing;

-- Online payment switched off → new website orders are paid at pickup / on delivery.
-- (They aren't sent to Paystack and aren't auto-cancelled; the team marks them paid.)
create or replace function public.orders_payment_mode()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.channel = 'Website' and new.payment_method = 'paystack'
     and coalesce((select (value ->> 'onlinePayment')::boolean from public.site_settings where key = 'store'), true) = false then
    new.payment_method := 'pay_on_collection';
  end if;
  return new;
end;
$$;

drop trigger if exists orders_payment_mode on public.orders;
create trigger orders_payment_mode
  before insert on public.orders
  for each row execute function public.orders_payment_mode();
