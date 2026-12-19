-- LOCKDOWN: make the public (anon) key read-only where it should be, and blocked everywhere private.
-- Safe to run any time after the backend with owner checks is deployed (commit e7b342c or later).
-- The backend and the Next.js API routes use the service role key, which ignores RLS, so the app keeps working.

-- 1) Gallery and follows: public can read, only the backend can write.
drop policy if exists "public_insert_profile_media" on profile_media;
drop policy if exists "public_delete_profile_media" on profile_media;
drop policy if exists "public_write_follows"        on follows;

-- 2) Private app tables: turn RLS on and remove EVERY existing policy -> anon key can neither read nor write.
do $$
declare t text; p record;
begin
  foreach t in array array[
    'sparring_profiles','sparring_requests','sparring_availability','sparring_otps',
    'play_requests','play_request_joins','match_history','coach_inquiries',
    'referrals','push_subscriptions','messages','waitlist','reports','blocks'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
      for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
        execute format('drop policy %I on public.%I', p.policyname, t);
      end loop;
    end if;
  end loop;
end $$;

-- 3) Storage: only images/videos, max 50 MB per file, in the photos bucket.
update storage.buckets
   set file_size_limit    = 52428800,
       allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif',
                                  'video/mp4','video/quicktime','video/webm']
 where id = 'sparring-photos';

notify pgrst, 'reload schema';
