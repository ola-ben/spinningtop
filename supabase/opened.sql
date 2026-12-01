-- Spinning Top — "opened" marker on orders and bookings, shared by the whole team.
-- Run in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
-- Needs orders.sql, bookings.sql and admin-access.sql first.
--
-- When a team member clicks an order or booking in Admin → Orders, it is marked
-- opened (time + who) for everyone, on every device. Emails and push
-- notifications are NOT triggered by this (they only fire on status changes).

alter table public.orders   add column if not exists opened_at timestamptz;
alter table public.orders   add column if not exists opened_by text not null default '';
alter table public.bookings add column if not exists opened_at timestamptz;
alter table public.bookings add column if not exists opened_by text not null default '';

-- Mark one or more orders / bookings as opened (only the first opening is kept).
create or replace function public.admin_mark_opened(p_kind text, p_ids text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_who text;
begin
  if not public.admin_can('orders.view') then raise exception 'Your role can''t view orders.'; end if;
  select coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), nullif(trim(u.raw_user_meta_data ->> 'name'), ''), u.email, '')
    into v_who
    from auth.users u where u.id = auth.uid();

  if p_kind = 'orders' then
    update public.orders set opened_at = now(), opened_by = left(coalesce(v_who, ''), 120)
     where id = any (p_ids) and opened_at is null;
  elsif p_kind = 'bookings' then
    update public.bookings set opened_at = now(), opened_by = left(coalesce(v_who, ''), 120)
     where id = any (p_ids) and opened_at is null;
  else
    raise exception 'Unknown list.';
  end if;
end;
$$;

-- Put one back to "not opened" (e.g. to remind the team to look at it again).
create or replace function public.admin_mark_unopened(p_kind text, p_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.admin_can('orders.view') then raise exception 'Your role can''t view orders.'; end if;
  if p_kind = 'orders' then
    update public.orders set opened_at = null, opened_by = '' where id = p_id;
  elsif p_kind = 'bookings' then
    update public.bookings set opened_at = null, opened_by = '' where id = p_id;
  else
    raise exception 'Unknown list.';
  end if;
end;
$$;

revoke all on function public.admin_mark_opened(text, text[]) from public, anon;
revoke all on function public.admin_mark_unopened(text, text) from public, anon;
grant execute on function public.admin_mark_opened(text, text[]) to authenticated;
grant execute on function public.admin_mark_unopened(text, text) to authenticated;
