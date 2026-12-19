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

-- Push notifications: link each device subscription to the signed-in user's email
create table if not exists push_subscriptions (
  id            uuid primary key default gen_random_uuid(),
  endpoint      text,
  subscription  jsonb,
  created_at    timestamptz default now()
);
-- remove duplicate devices so the unique index can be created
delete from push_subscriptions a using push_subscriptions b where a.ctid < b.ctid and a.endpoint = b.endpoint;
alter table push_subscriptions add column if not exists email text;
create unique index if not exists idx_push_subscriptions_endpoint on push_subscriptions(endpoint);
create index if not exists idx_push_subscriptions_email on push_subscriptions(email);
notify pgrst, 'reload schema';
