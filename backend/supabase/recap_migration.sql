-- One row per ISO week so the weekly recap push is only ever sent once.
create table if not exists recap_runs (
  week_key  text primary key,
  ran_at    timestamptz default now(),
  sent      integer default 0
);
alter table recap_runs enable row level security;
notify pgrst, 'reload schema';
