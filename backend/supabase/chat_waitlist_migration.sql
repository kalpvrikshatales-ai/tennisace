-- In-app chat (after an invite is accepted) + city waitlist
-- Run in Supabase SQL Editor: https://supabase.com/dashboard/project/wffxyjuecritbiyfdane/sql
-- Both tables are read/written ONLY by the backend (service role); no public policies.

create table if not exists messages (
  id                 uuid primary key default gen_random_uuid(),
  request_id         uuid not null references sparring_requests(id) on delete cascade,
  sender_profile_id  uuid references sparring_profiles(id) on delete set null,
  sender_email       text not null,
  body               text not null check (char_length(body) between 1 and 1000),
  created_at         timestamptz default now()
);
create index if not exists idx_messages_request on messages(request_id, created_at);

create table if not exists waitlist (
  id          uuid primary key default gen_random_uuid(),
  email       text not null,
  city        text not null,
  country     text,
  created_at  timestamptz default now(),
  unique (email, city)
);

alter table messages enable row level security;
alter table waitlist enable row level security;

notify pgrst, 'reload schema';
