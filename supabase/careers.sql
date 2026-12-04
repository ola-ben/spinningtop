-- Spinning Top — Careers: CV submissions from /careers.
-- Run in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
-- Needs admin-access.sql (admin_can) first.
--
-- How it works
--   • Anyone can send an application from /careers (no sign-in needed). The CV
--     (PDF or Word, max 1 MB) goes to a PRIVATE storage bucket.
--   • Only team members whose role has "customers.view" can see applications and
--     download CVs (Admin → Careers), and change their status.

create table if not exists public.job_applications (
  id          bigserial primary key,
  first_name  text not null check (length(trim(first_name)) between 1 and 80),
  last_name   text not null check (length(trim(last_name)) between 1 and 80),
  phone       text not null check (length(trim(phone)) between 7 and 40),
  email       text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 200),
  address     text not null default '' check (length(address) <= 500),
  department  text not null default '' check (length(department) <= 80),
  experience  text not null default '' check (length(experience) <= 200),
  cv_path     text not null default '',
  status      text not null default 'New' check (status in ('New', 'Reviewed', 'Shortlisted', 'Not suitable')),
  created_at  timestamptz not null default now()
);

create index if not exists job_applications_created_idx on public.job_applications (created_at desc);

alter table public.job_applications enable row level security;

drop policy if exists "Team reads applications" on public.job_applications;
create policy "Team reads applications" on public.job_applications
  for select to authenticated using ((select public.admin_can('customers.view')));

drop policy if exists "Team updates applications" on public.job_applications;
create policy "Team updates applications" on public.job_applications
  for update to authenticated
  using ((select public.admin_can('customers.view'))) with check ((select public.admin_can('customers.view')));

drop policy if exists "Team deletes applications" on public.job_applications;
create policy "Team deletes applications" on public.job_applications
  for delete to authenticated using ((select public.admin_can('customers.view')));

revoke all on public.job_applications from anon, authenticated;
grant select, delete on public.job_applications to authenticated;
grant update (status) on public.job_applications to authenticated;

-- ───────────────────────── public: send an application ─────────────────────────
create or replace function public.submit_application(
  p_first_name text,
  p_last_name  text,
  p_phone      text,
  p_email      text,
  p_address    text,
  p_department text,
  p_experience text,
  p_cv_path    text
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
begin
  if coalesce(trim(p_first_name), '') = '' or coalesce(trim(p_last_name), '') = '' then
    raise exception 'Enter your first and last name.';
  end if;
  if length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) < 10 then
    raise exception 'Enter a phone number we can call.';
  end if;
  if coalesce(trim(p_email), '') !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email address.';
  end if;
  -- CVs may only point at the private "pending" upload folder.
  if coalesce(p_cv_path, '') <> '' and p_cv_path !~ '^pending/[0-9a-f-]{36}/cv-[a-z0-9]+\.(pdf|docx|doc)$' then
    raise exception 'Upload your CV again.';
  end if;

  insert into public.job_applications (first_name, last_name, phone, email, address, department, experience, cv_path)
  values (
    left(trim(p_first_name), 80), left(trim(p_last_name), 80), left(trim(p_phone), 40), lower(left(trim(p_email), 200)),
    left(trim(coalesce(p_address, '')), 500), left(trim(coalesce(p_department, '')), 80),
    left(trim(coalesce(p_experience, '')), 200), coalesce(p_cv_path, '')
  )
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.submit_application(text, text, text, text, text, text, text, text) from public;
grant execute on function public.submit_application(text, text, text, text, text, text, text, text) to anon, authenticated;

-- ───────────────────────── private CV storage ─────────────────────────
-- Anyone may upload a CV (PDF / Word, 1 MB max); only the team may open them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cvs', 'cvs', false, 1048576,
        array['application/pdf',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              'application/msword'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "cvs: anyone uploads" on storage.objects;
create policy "cvs: anyone uploads" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'cvs' and (storage.foldername(name))[1] = 'pending');

drop policy if exists "cvs: team reads" on storage.objects;
create policy "cvs: team reads" on storage.objects
  for select to authenticated
  using (bucket_id = 'cvs' and (select public.admin_can('customers.view')));

drop policy if exists "cvs: team deletes" on storage.objects;
create policy "cvs: team deletes" on storage.objects
  for delete to authenticated
  using (bucket_id = 'cvs' and (select public.admin_can('customers.view')));
