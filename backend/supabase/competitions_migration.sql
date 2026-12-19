-- Doubles + competitions (ladders, leagues, knockout tournaments). Additive and safe to re-run.
-- Backend (service role) only: RLS on, no public policies.

create table if not exists competitions (
  id              uuid primary key default gen_random_uuid(),
  organizer_id    uuid references sparring_profiles(id) on delete set null,
  name            text not null check (char_length(name) between 3 and 80),
  description     text check (description is null or char_length(description) <= 500),
  format          text not null check (format in ('ladder','league','knockout')),
  city            text,
  country         text,
  surface         text,
  max_players     int  not null default 16 check (max_players between 2 and 64),
  status          text not null default 'open' check (status in ('open','active','completed','cancelled')),
  starts_on       date,
  winner_id       uuid references sparring_profiles(id) on delete set null,
  created_at      timestamptz default now(),
  started_at      timestamptz,
  completed_at    timestamptz
);
create index if not exists idx_comp_status  on competitions(status, created_at desc);
create index if not exists idx_comp_city    on competitions(city);
create index if not exists idx_comp_org     on competitions(organizer_id);

create table if not exists competition_players (
  competition_id  uuid not null references competitions(id) on delete cascade,
  profile_id      uuid not null references sparring_profiles(id) on delete cascade,
  seed            int,
  status          text not null default 'joined' check (status in ('joined','withdrawn')),
  joined_at       timestamptz default now(),
  primary key (competition_id, profile_id)
);
create index if not exists idx_comp_players_profile on competition_players(profile_id);

create table if not exists competition_fixtures (
  id              uuid primary key default gen_random_uuid(),
  competition_id  uuid not null references competitions(id) on delete cascade,
  round           int  not null,
  round_name      text,
  slot            int  not null default 0,
  player1_id      uuid references sparring_profiles(id) on delete set null,
  player2_id      uuid references sparring_profiles(id) on delete set null,
  winner_id       uuid references sparring_profiles(id) on delete set null,
  match_id        uuid,
  status          text not null default 'scheduled' check (status in ('scheduled','completed','bye')),
  next_fixture_id uuid,
  next_slot       text check (next_slot is null or next_slot in ('p1','p2')),
  created_at      timestamptz default now()
);
create index if not exists idx_fixtures_comp on competition_fixtures(competition_id, round, slot);

alter table match_history
  add column if not exists format               text not null default 'singles',
  add column if not exists player1b_profile_id  uuid references sparring_profiles(id) on delete set null,
  add column if not exists player2b_profile_id  uuid references sparring_profiles(id) on delete set null,
  add column if not exists partner_name         text,
  add column if not exists opponent2_name       text,
  add column if not exists competition_id       uuid references competitions(id) on delete set null,
  add column if not exists fixture_id           uuid references competition_fixtures(id) on delete set null;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'match_history_format_chk') then
    alter table match_history add constraint match_history_format_chk check (format in ('singles','doubles'));
  end if;
end $$;

create index if not exists idx_match_format   on match_history(format, status);
create index if not exists idx_match_p1b      on match_history(player1b_profile_id);
create index if not exists idx_match_p2b      on match_history(player2b_profile_id);
create index if not exists idx_match_comp     on match_history(competition_id, status);
create index if not exists idx_match_fixture  on match_history(fixture_id);

alter table competitions         enable row level security;
alter table competition_players  enable row level security;
alter table competition_fixtures enable row level security;

notify pgrst, 'reload schema';
