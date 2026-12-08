-- Admin email alerts: a morning summary and reminders for things nobody has dealt with.
--
--   • Morning summary: every day at 8:00am (Lagos). Yesterday's sales (online + walk-in),
--     best sellers, and everything still waiting (orders, bookings, unpaid, enquiries,
--     job applications, reviews).
--   • Reminders: checked every hour. Orders still "Received" and bookings still "New"
--     after X hours (Admin → Settings, default 2), Academy enquiries still "New" after
--     a day. Each item is reminded ONCE, so the inbox doesn't fill up.
--
-- Emails go to the admin address(es) in order-mail-config.php ($config['admin_email']),
-- sent by https://www.spinningtop.ng/api/order-mail.php (upload the new version).
-- Switch each one on/off in Admin → Settings → Email alerts.
--
-- Run once in Supabase > SQL Editor. Safe to run again.
-- The secret below must match $config['secret'] in order-mail-config.php.

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

-- Switches (read by the admin; harmless to be public — no emails or secrets in here).
insert into public.site_settings (key, value)
values ('alerts', '{"summary": true, "reminders": true, "remindHours": 2}')
on conflict (key) do nothing;

-- "Already reminded" markers.
alter table public.orders   add column if not exists reminded_at timestamptz;
alter table public.bookings add column if not exists reminded_at timestamptz;
do $$
begin
  if to_regclass('public.academy_enquiries') is not null then
    alter table public.academy_enquiries add column if not exists reminded_at timestamptz;
  end if;
end $$;

-- Posts one alert to the mailer.
create or replace function public.admin_alert_post(payload jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform net.http_post(
    url     := 'https://www.spinningtop.ng/api/order-mail.php',
    body    := payload,
    headers := jsonb_build_object(
                 'Content-Type', 'application/json',
                 'X-Order-Mail-Secret', '1583453f919db1fc3138a32c130e9b344c10548891b894f3')
  );
end;
$$;
revoke all on function public.admin_alert_post(jsonb) from public, anon, authenticated;

-- ── Morning summary ─────────────────────────────────────────────────────
create or replace function public.admin_daily_summary(p_force boolean default false)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  cfg      jsonb := coalesce((select value from public.site_settings where key = 'alerts'), '{}'::jsonb);
  d        date := (now() at time zone 'Africa/Lagos')::date - 1;          -- yesterday in Lagos
  t0       timestamptz := d::timestamp at time zone 'Africa/Lagos';
  t1       timestamptz := (d + 1)::timestamp at time zone 'Africa/Lagos';
  v_sales    jsonb;
  v_products jsonb;
  v_services jsonb;
  v_waiting  jsonb;
  n_enq      int := 0;
  n_apps     int := 0;
  n_reviews  int := 0;
begin
  if not p_force and coalesce((cfg ->> 'summary')::boolean, true) = false then
    return 'Morning summary is switched off.';
  end if;

  -- Sales = paid and not cancelled (same rule as Reports).
  select jsonb_build_object(
           'total',   coalesce(sum(o.subtotal - o.discount + o.delivery_fee), 0),
           'online',  coalesce(sum(o.subtotal - o.discount + o.delivery_fee) filter (where o.channel = 'Website'), 0),
           'walkin',  coalesce(sum(o.subtotal - o.discount + o.delivery_fee) filter (where o.channel <> 'Website'), 0),
           'count',   count(*),
           'placed',  (select count(*) from public.orders x where x.created_at >= t0 and x.created_at < t1 and x.status <> 'Cancelled'),
           'bookings',(select count(*) from public.bookings b where b.created_at >= t0 and b.created_at < t1))
    into v_sales
    from public.orders o
   where o.created_at >= t0 and o.created_at < t1
     and o.payment_status = 'paid' and o.status <> 'Cancelled';

  select coalesce(jsonb_agg(p order by p.qty desc, p.amount desc), '[]'::jsonb) into v_products
    from (select i.name, sum(i.qty)::int as qty, sum(i.qty * i.unit_price)::int as amount
            from public.order_items i
            join public.orders o on o.id = i.order_id
           where o.created_at >= t0 and o.created_at < t1
             and o.payment_status = 'paid' and o.status <> 'Cancelled'
           group by i.name
           order by 2 desc, 3 desc
           limit 5) p;

  select coalesce(jsonb_agg(s order by s.qty desc), '[]'::jsonb) into v_services
    from (select n as name, count(*)::int as qty
            from public.bookings b, unnest(b.service_names) n
           where b.created_at >= t0 and b.created_at < t1 and b.status <> 'Cancelled'
           group by n
           order by 2 desc
           limit 5) s;

  if to_regclass('public.academy_enquiries') is not null then
    execute 'select count(*) from public.academy_enquiries where status = ''New''' into n_enq;
  end if;
  if to_regclass('public.job_applications') is not null then
    execute 'select count(*) from public.job_applications where status = ''New''' into n_apps;
  end if;
  if to_regclass('public.product_reviews') is not null then
    execute 'select count(*) from public.product_reviews where status = ''Pending''' into n_reviews;
  end if;

  select jsonb_build_object(
           'orders',        (select count(*) from public.orders o where o.status = 'Received'
                               and (o.payment_method <> 'paystack' or o.payment_status = 'paid')),
           'bookings',      (select count(*) from public.bookings b where b.status = 'New'),
           'unpaid',        (select count(*) from public.orders o where o.payment_status = 'unpaid' and o.status <> 'Cancelled'),
           'unpaidAmount',  (select coalesce(sum(o.subtotal - o.discount + o.delivery_fee), 0) from public.orders o
                              where o.payment_status = 'unpaid' and o.status <> 'Cancelled'),
           'enquiries',     n_enq,
           'applications',  n_apps,
           'reviews',       n_reviews)
    into v_waiting;

  perform public.admin_alert_post(jsonb_build_object(
    'type', 'summary', 'id', 'SUM-' || d, 'status', 'summary',
    'day', to_char(d, 'FMDay, FMDD FMMonth YYYY'),
    'sales', v_sales, 'products', v_products, 'services', v_services, 'waiting', v_waiting));
  return 'Morning summary sent for ' || to_char(d, 'FMDD Mon YYYY') || '.';
end;
$$;
revoke all on function public.admin_daily_summary(boolean) from public, anon, authenticated;

-- ── Reminders ───────────────────────────────────────────────────────────
create or replace function public.admin_reminders()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  cfg     jsonb := coalesce((select value from public.site_settings where key = 'alerts'), '{}'::jsonb);
  hrs     int := greatest(1, least(48, coalesce((cfg ->> 'remindHours')::int, 2)));
  cutoff  timestamptz := now() - make_interval(hours => hrs);
  o_ids   text[];
  b_ids   text[];
  e_ids   bigint[] := '{}';
  o_json  jsonb;
  b_json  jsonb;
  e_json  jsonb := '[]'::jsonb;
begin
  if coalesce((cfg ->> 'reminders')::boolean, true) = false then
    return 'Reminders are switched off.';
  end if;

  select coalesce(array_agg(o.id), '{}') into o_ids
    from public.orders o
   where o.status = 'Received' and o.reminded_at is null and o.created_at < cutoff
     and (o.payment_method <> 'paystack' or o.payment_status = 'paid');

  select coalesce(array_agg(b.id), '{}') into b_ids
    from public.bookings b
   where b.status = 'New' and b.reminded_at is null and b.created_at < cutoff;

  if to_regclass('public.academy_enquiries') is not null then
    execute 'select coalesce(array_agg(id), ''{}'') from public.academy_enquiries
              where status = ''New'' and reminded_at is null and created_at < now() - interval ''24 hours'''
      into e_ids;
  end if;

  if cardinality(o_ids) + cardinality(b_ids) + cardinality(e_ids) = 0 then
    return 'Nothing waiting.';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', o.id, 'name', o.customer_name, 'channel', o.channel,
           'total', o.subtotal - o.discount + o.delivery_fee,
           'paid', o.payment_status = 'paid',
           'hours', floor(extract(epoch from now() - o.created_at) / 3600)::int)
         order by o.created_at), '[]'::jsonb)
    into o_json
    from public.orders o where o.id = any(o_ids);

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', b.id, 'name', b.full_name, 'services', array_to_string(b.service_names, ', '),
           'hours', floor(extract(epoch from now() - b.created_at) / 3600)::int)
         order by b.created_at), '[]'::jsonb)
    into b_json
    from public.bookings b where b.id = any(b_ids);

  if cardinality(e_ids) > 0 then
    execute 'select coalesce(jsonb_agg(jsonb_build_object(
               ''id'', e.id, ''name'', e.name, ''course'', coalesce(nullif(e.course_title, ''''), ''General enquiry''),
               ''hours'', floor(extract(epoch from now() - e.created_at) / 3600)::int) order by e.created_at), ''[]''::jsonb)
             from public.academy_enquiries e where e.id = any($1)'
      into e_json using e_ids;
    execute 'update public.academy_enquiries set reminded_at = now() where id = any($1)' using e_ids;
  end if;

  update public.orders   set reminded_at = now() where id = any(o_ids);
  update public.bookings set reminded_at = now() where id = any(b_ids);

  perform public.admin_alert_post(jsonb_build_object(
    'type', 'reminder', 'id', 'REM-' || to_char(now(), 'YYYYMMDDHH24MI'), 'status', 'reminder',
    'hours', hrs, 'orders', o_json, 'bookings', b_json, 'enquiries', e_json));
  return 'Reminder sent.';
end;
$$;
revoke all on function public.admin_reminders() from public, anon, authenticated;

-- ── "Send test now" button in Admin → Settings ──────────────────────────
create or replace function public.send_admin_summary_now()
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.admin_can('settings.manage') then
    raise exception 'Your role can''t change settings.';
  end if;
  return public.admin_daily_summary(true);
end;
$$;
revoke all on function public.send_admin_summary_now() from public, anon;
grant execute on function public.send_admin_summary_now() to authenticated;

-- ── Schedules (times are UTC: 07:00 UTC = 8:00am Lagos) ─────────────────
select cron.unschedule(jobid) from cron.job where jobname in ('admin-daily-summary', 'admin-reminders');
select cron.schedule('admin-daily-summary', '0 7 * * *', 'select public.admin_daily_summary()');
select cron.schedule('admin-reminders', '5 * * * *', 'select public.admin_reminders()');
