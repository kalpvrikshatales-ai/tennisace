-- Profile media gallery: photos + short videos on a profile
-- Run in Supabase SQL Editor: https://supabase.com/dashboard/project/wffxyjuecritbiyfdane/sql
-- Photos/videos are stored in the existing public bucket "sparring-photos" under media/<profile_id>/...

create table if not exists profile_media (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references sparring_profiles(id) on delete cascade,
  kind        text not null check (kind in ('image','video')),
  url         text not null,
  path        text not null,
  caption     text,
  created_at  timestamptz default now()
);

create index if not exists idx_profile_media_profile on profile_media(profile_id, created_at desc);

alter table profile_media enable row level security;

-- Same open model as follows/sparring_profiles (identity is client-side today).
create policy "public_read_profile_media"   on profile_media for select using (true);
create policy "public_insert_profile_media" on profile_media for insert with check (true);
create policy "public_delete_profile_media" on profile_media for delete using (true);

-- make the API see the new table immediately
notify pgrst, 'reload schema';
