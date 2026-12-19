-- Safety: user reports + blocks (required for Google Play UGC policy)
-- Run in Supabase SQL Editor: https://supabase.com/dashboard/project/wffxyjuecritbiyfdane/sql
-- Both tables are written ONLY by the backend (service role); no public policies.

create table if not exists reports (
  id                 uuid primary key default gen_random_uuid(),
  reporter_id        uuid references sparring_profiles(id) on delete set null,
  target_profile_id  uuid references sparring_profiles(id) on delete cascade,
  target_media_id    uuid,
  reason             text not null check (reason in ('spam','harassment','inappropriate','fake','underage','other')),
  details            text,
  status             text not null default 'open' check (status in ('open','reviewed','actioned','dismissed')),
  created_at         timestamptz default now()
);
create index if not exists idx_reports_status on reports(status, created_at desc);

create table if not exists blocks (
  blocker_id  uuid references sparring_profiles(id) on delete cascade,
  blocked_id  uuid references sparring_profiles(id) on delete cascade,
  created_at  timestamptz default now(),
  primary key (blocker_id, blocked_id)
);
create index if not exists idx_blocks_blocker on blocks(blocker_id);

alter table reports enable row level security;
alter table blocks  enable row level security;

notify pgrst, 'reload schema';
