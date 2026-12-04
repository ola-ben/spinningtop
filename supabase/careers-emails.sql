-- Careers emails.
-- When someone sends a CV from /careers, Supabase posts it to
-- https://www.spinningtop.ng/api/order-mail.php (same mailer as orders and bookings),
-- which emails admin@spinningtop.ng (admin_email in order-mail-config.php) and
-- sends the applicant a "we've received your application" email.
--
-- Run once in Supabase > SQL Editor (after careers.sql). Safe to run again.
-- The secret must match $config['secret'] in order-mail-config.php.

create extension if not exists pg_net with schema extensions;

create or replace function public.notify_application_email()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform net.http_post(
    url     := 'https://www.spinningtop.ng/api/order-mail.php',
    body    := jsonb_build_object(
                 'type', 'application',
                 'id', 'CV-' || new.id,
                 'status', 'New',
                 'customer_name', new.first_name || ' ' || new.last_name,
                 'email', new.email,
                 'phone', new.phone,
                 'address', new.address,
                 'department', new.department,
                 'experience', new.experience,
                 'has_cv', new.cv_path <> ''),
    headers := jsonb_build_object(
                 'Content-Type', 'application/json',
                 'X-Order-Mail-Secret', '1583453f919db1fc3138a32c130e9b344c10548891b894f3')
  );
  return null;
end;
$$;

revoke all on function public.notify_application_email() from public, anon, authenticated;

drop trigger if exists application_email_trigger on public.job_applications;
create trigger application_email_trigger
  after insert on public.job_applications
  for each row execute function public.notify_application_email();
