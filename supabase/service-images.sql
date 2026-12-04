-- Spinning Top — new staff photos for the 7 care services (Spinning Top blue uniforms).
-- Run in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
-- Points each service at its new picture in /images/services/ (in the site zip).
-- Note: this replaces any photo uploaded for these services in Admin → Services.

update public.services set image_url = '/images/services/staff-laundry.jpg',          image_credit = null, image_position = null where id = 'laundry';
update public.services set image_url = '/images/services/staff-wet-dry-cleaning.jpg', image_credit = null, image_position = null where id = 'cleaning';
update public.services set image_url = '/images/services/staff-tailoring.jpg',        image_credit = null, image_position = null where id = 'tailor';
update public.services set image_url = '/images/services/staff-shoe-repair.jpg',      image_credit = null, image_position = null where id = 'shoe';
update public.services set image_url = '/images/services/staff-upholstery.jpg',       image_credit = null, image_position = null where id = 'upholstery';
update public.services set image_url = '/images/services/staff-janitorial.jpg',       image_credit = null, image_position = null where id = 'janitorial';
update public.services set image_url = '/images/services/staff-pest-control.jpg',     image_credit = null, image_position = null where id = 'pest';
