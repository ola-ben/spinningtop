-- Spinning Top — Training Academy: courses managed in Admin → Academy, and enquiries.
-- Run in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
-- Needs admin-access.sql (admin_can, "catalogue" photo bucket) and team-roles.sql first.
--
-- How it works
--   • Courses are added and edited in Admin → Academy (title, category, level, fee,
--     duration, next intake, photo, course link …). Only PUBLISHED courses show on
--     /academy. Changes show on the website straight away — no new upload.
--   • The /academy page itself is switched on/off in Admin → Settings → Store
--     ("Training Academy"). Off = the "Coming soon" page.
--   • Visitors send an enquiry from a course. It is saved here, the team gets an
--     email + push alert, and the visitor gets a "we've received it" email
--     (public/api/order-mail.php, type "academy").
--   • Permissions: "academy.view" = see courses and enquiries, update enquiry status;
--     "academy.edit" = add, edit, publish and delete courses, delete enquiries.
--     The Owner can do everything.

-- ───────────────────────── new permission: academy.edit ─────────────────────────
create or replace function public.admin_permission_list()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'orders.view', 'orders.update', 'orders.cancel', 'orders.payment',
    'customers.view',
    'products.view', 'products.edit', 'products.delete',
    'services.view', 'services.edit', 'services.delete',
    'reviews.view', 'vouchers.view', 'messages.view', 'academy.view', 'academy.edit',
    'dashboard.sales', 'settings.manage', 'delivery.manage'
  ]::text[];
$$;

-- ───────────────────────── courses ─────────────────────────
create table if not exists public.academy_courses (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9-]{2,80}$'),
  title        text not null check (length(trim(title)) between 2 and 120),
  category     text not null default 'Fabric care' check (length(trim(category)) between 1 and 60),
  level        text not null default 'Beginner' check (level in ('Beginner', 'Intermediate', 'Advanced', 'All levels')),
  format       text not null default 'Online' check (format in ('Online', 'In person', 'Online & in person')),
  summary      text not null default '' check (length(summary) <= 200),
  description  text not null default '' check (length(description) <= 4000),
  outcomes     text[] not null default '{}',
  image_url    text check (image_url is null or length(image_url) <= 500),
  fee          integer not null default 0 check (fee >= 0),
  duration     text not null default '' check (length(duration) <= 60),
  next_intake  date,
  link_url     text check (link_url is null or (link_url ~* '^https://' and length(link_url) <= 500)),
  published    boolean not null default false,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists academy_courses_order_idx on public.academy_courses (sort_order, created_at);

create or replace function public.academy_courses_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists academy_courses_touch on public.academy_courses;
create trigger academy_courses_touch
  before update on public.academy_courses
  for each row execute function public.academy_courses_touch();

alter table public.academy_courses enable row level security;

drop policy if exists "Anyone reads published courses" on public.academy_courses;
create policy "Anyone reads published courses" on public.academy_courses
  for select to anon, authenticated using (published);

drop policy if exists "Team reads all courses" on public.academy_courses;
create policy "Team reads all courses" on public.academy_courses
  for select to authenticated using ((select public.admin_can('academy.view')));

drop policy if exists "Team adds courses" on public.academy_courses;
create policy "Team adds courses" on public.academy_courses
  for insert to authenticated with check ((select public.admin_can('academy.edit')));

drop policy if exists "Team edits courses" on public.academy_courses;
create policy "Team edits courses" on public.academy_courses
  for update to authenticated
  using ((select public.admin_can('academy.edit'))) with check ((select public.admin_can('academy.edit')));

drop policy if exists "Team deletes courses" on public.academy_courses;
create policy "Team deletes courses" on public.academy_courses
  for delete to authenticated using ((select public.admin_can('academy.edit')));

revoke all on public.academy_courses from anon, authenticated;
grant select on public.academy_courses to anon, authenticated;
grant insert, update, delete on public.academy_courses to authenticated;

-- Course photos go in the "catalogue" bucket, folder academy/.
drop policy if exists "Academy team uploads course photos" on storage.objects;
create policy "Academy team uploads course photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'catalogue' and (storage.foldername(name))[1] = 'academy' and (select public.admin_can('academy.edit')));

drop policy if exists "Academy team updates course photos" on storage.objects;
create policy "Academy team updates course photos" on storage.objects
  for update to authenticated
  using (bucket_id = 'catalogue' and (storage.foldername(name))[1] = 'academy' and (select public.admin_can('academy.edit')));

drop policy if exists "Academy team deletes course photos" on storage.objects;
create policy "Academy team deletes course photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'catalogue' and (storage.foldername(name))[1] = 'academy' and (select public.admin_can('academy.edit')));

-- ───────────────────────── enquiries ─────────────────────────
create table if not exists public.academy_enquiries (
  id            bigserial primary key,
  course_id     uuid references public.academy_courses (id) on delete set null,
  course_title  text not null default '',
  name          text not null check (length(trim(name)) between 2 and 120),
  phone         text not null check (length(trim(phone)) between 7 and 40),
  email         text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 200),
  message       text not null default '' check (length(message) <= 1000),
  status        text not null default 'New' check (status in ('New', 'Contacted', 'Enrolled', 'Not interested')),
  created_at    timestamptz not null default now()
);

create index if not exists academy_enquiries_created_idx on public.academy_enquiries (created_at desc);

alter table public.academy_enquiries enable row level security;

drop policy if exists "Team reads enquiries" on public.academy_enquiries;
create policy "Team reads enquiries" on public.academy_enquiries
  for select to authenticated using ((select public.admin_can('academy.view')));

drop policy if exists "Team updates enquiries" on public.academy_enquiries;
create policy "Team updates enquiries" on public.academy_enquiries
  for update to authenticated
  using ((select public.admin_can('academy.view'))) with check ((select public.admin_can('academy.view')));

drop policy if exists "Team deletes enquiries" on public.academy_enquiries;
create policy "Team deletes enquiries" on public.academy_enquiries
  for delete to authenticated using ((select public.admin_can('academy.edit')));

revoke all on public.academy_enquiries from anon, authenticated;
grant select, delete on public.academy_enquiries to authenticated;
grant update (status) on public.academy_enquiries to authenticated;

-- Public: send an enquiry (no sign-in needed).
create or replace function public.submit_academy_enquiry(
  p_course  uuid,
  p_name    text,
  p_phone   text,
  p_email   text,
  p_message text
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text := '';
  v_email text := lower(trim(coalesce(p_email, '')));
  v_id    bigint;
begin
  if length(trim(coalesce(p_name, ''))) < 2 then
    raise exception 'Enter your name.';
  end if;
  if length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) < 10 then
    raise exception 'Enter a phone number we can call.';
  end if;
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email address.';
  end if;
  if p_course is not null then
    select title into v_title from public.academy_courses where id = p_course and published;
    if v_title is null then
      raise exception 'This course is no longer available.';
    end if;
  end if;

  -- Pressed "Send" twice? Keep the first one.
  select id into v_id from public.academy_enquiries
   where email = v_email and course_id is not distinct from p_course and created_at > now() - interval '2 minutes'
   limit 1;
  if v_id is not null then
    return v_id;
  end if;

  insert into public.academy_enquiries (course_id, course_title, name, phone, email, message)
  values (p_course, coalesce(v_title, ''), left(trim(p_name), 120), left(trim(p_phone), 40), left(v_email, 200),
          left(trim(coalesce(p_message, '')), 1000))
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.submit_academy_enquiry(uuid, text, text, text, text) from public;
grant execute on function public.submit_academy_enquiry(uuid, text, text, text, text) to anon, authenticated;

-- ───────────────────────── enquiry emails ─────────────────────────
-- Posts each new enquiry to order-mail.php (same mailer as orders, bookings, careers).
-- The secret must match $config['secret'] in order-mail-config.php.
create extension if not exists pg_net with schema extensions;

create or replace function public.notify_academy_enquiry_email()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  c public.academy_courses;
begin
  select * into c from public.academy_courses where id = new.course_id;
  perform net.http_post(
    url     := 'https://www.spinningtop.ng/api/order-mail.php',
    body    := jsonb_build_object(
                 'type', 'academy',
                 'id', 'ACD-' || new.id,
                 'status', 'New',
                 'customer_name', new.name,
                 'email', new.email,
                 'phone', new.phone,
                 'message', new.message,
                 'course', coalesce(nullif(new.course_title, ''), 'General enquiry'),
                 'fee', coalesce(c.fee, 0),
                 'duration', coalesce(c.duration, ''),
                 'format', coalesce(c.format, ''),
                 'next_intake', coalesce(to_char(c.next_intake, 'FMDD Mon YYYY'), ''),
                 'link_url', coalesce(c.link_url, '')),
    headers := jsonb_build_object(
                 'Content-Type', 'application/json',
                 'X-Order-Mail-Secret', '1583453f919db1fc3138a32c130e9b344c10548891b894f3')
  );
  return null;
end;
$$;

revoke all on function public.notify_academy_enquiry_email() from public, anon, authenticated;

drop trigger if exists academy_enquiry_email_trigger on public.academy_enquiries;
create trigger academy_enquiry_email_trigger
  after insert on public.academy_enquiries
  for each row execute function public.notify_academy_enquiry_email();

-- ───────────────────────── starter courses (only if the table is empty) ─────────────────────────
-- The 7 courses from the Academy preview, saved as DRAFTS. Check each one in
-- Admin → Academy, change what you need, then switch "Published" on.
insert into public.academy_courses (slug, title, category, level, format, summary, description, outcomes, image_url, fee, duration, link_url, sort_order)
select * from (values
  ('dry-cleaning-fundamentals', 'Professional Dry Cleaning Fundamentals', 'Cleaning & stains', 'Beginner', 'Online',
   'Clean, press and finish garments to a professional standard.',
   'A complete beginner course on how a professional dry cleaner works: reading care labels, sorting, cleaning methods, pressing and finishing, and handing back a garment the customer is proud of.',
   array['Read any care label with confidence', 'Choose the right cleaning method', 'Press shirts, suits and native wear neatly', 'Run quality checks before hand-back'],
   '/images/photos/garments-rail.jpg', 45000, 'Self-paced', 'https://t.me/c/2670512876/17/46', 1),
  ('stain-removal', 'Stain Removal Masterclass', 'Cleaning & stains', 'Intermediate', 'Online',
   'Remove the stains other cleaners give up on.',
   'Hands-on methods for the stains you see every day — oil, blood, ink, wine, sweat and rust — and how to treat them without damaging the fabric.',
   array['Identify a stain by type', 'Pick the right chemical and method', 'Avoid colour run and fabric damage'],
   '/images/photos/detergent-bubbles.jpg', 25000, 'Self-paced', 'https://t.me/c/2670512876/17/47', 2),
  ('ironing-pressing', 'Ironing & Pressing Essentials', 'Fabric care', 'Beginner', 'Online',
   'Crisp shirts, sharp trousers and neat native wear, every time.',
   'Learn the right heat for each fabric, how to press without shine or scorch marks, and how to finish and fold garments the way professional cleaners do.',
   array['Match iron heat to the fabric', 'Press shirts and trousers neatly', 'Avoid shine, scorch and double creases'],
   '/images/photos/pressing-shirt.jpg', 20000, 'Self-paced', 'https://t.me/c/2670512876/17/46', 3),
  ('laundry-business', 'Starting a Laundry Business', 'Business & service', 'Beginner', 'Online',
   'Plan, price and run a profitable laundry in Nigeria.',
   'From choosing a location and equipment to pricing, staff and getting your first 100 customers. Built from how Spinning Top runs its own outlets.',
   array['Work out your start-up budget', 'Set prices that make a profit', 'Win and keep customers'],
   '/images/photos/laundry-room.jpg', 60000, 'Self-paced', 'https://t.me/c/2670512876/17/47', 4),
  ('workplace-safety', 'Workplace Safety & Chemical Handling', 'Safety', 'Beginner', 'Online',
   'Work safely with cleaning chemicals, steam and machines.',
   'Safe storage and handling of cleaning chemicals, protective equipment, machine and steam safety, and what to do if something goes wrong.',
   array['Read safety labels', 'Store and mix chemicals safely', 'Use protective equipment correctly'],
   '/images/photos/tailor-at-work.jpg', 18000, 'Self-paced', 'https://t.me/c/2670512876/17/46', 5),
  ('digital-marketing', 'Digital Marketing for Small Businesses', 'Digital skills', 'Beginner', 'Online',
   'Get found online and turn followers into paying customers.',
   'Set up a WhatsApp Business catalogue, a Google business profile and Instagram posts that bring real enquiries — with simple weekly routines you can keep up.',
   array['Set up WhatsApp Business and a catalogue', 'Appear on Google Maps', 'Plan a month of posts in an hour'],
   '/images/photos/folded-laundry.jpg', 30000, 'Self-paced', 'https://t.me/c/2670512876/17/47', 6),
  ('ai-for-business', 'AI Tools for Everyday Business', 'AI skills', 'Beginner', 'Online',
   'Use AI assistants to save hours on writing, replies and planning.',
   'A practical, no-jargon introduction to AI assistants: writing captions and price lists, drafting customer replies, planning schedules — and checking the results before you use them.',
   array['Write clear prompts', 'Draft posts and replies faster', 'Check AI answers before using them'],
   '/images/photos/corporate-meeting.jpg', 35000, 'Self-paced', 'https://t.me/c/2670512876/17/46', 7)
) as seed (slug, title, category, level, format, summary, description, outcomes, image_url, fee, duration, link_url, sort_order)
where not exists (select 1 from public.academy_courses);
