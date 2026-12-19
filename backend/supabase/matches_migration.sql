-- Confirmed matches: a result only counts after the opponent confirms it.
-- Run once in the Supabase SQL editor.

alter table match_history
  add column if not exists status       text not null default 'confirmed',
  add column if not exists logged_by    uuid references sparring_profiles(id) on delete set null,
  add column if not exists opponent_name text,
  add column if not exists claim_token  text,
  add column if not exists winner_side  text,
  add column if not exists confirmed_at timestamptz;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'match_history_status_chk') then
    alter table match_history add constraint match_history_status_chk check (status in ('pending','confirmed','disputed'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'match_history_side_chk') then
    alter table match_history add constraint match_history_side_chk check (winner_side is null or winner_side in ('p1','p2'));
  end if;
end $$;

create unique index if not exists idx_match_claim_token on match_history(claim_token) where claim_token is not null;
create index if not exists idx_match_status_played on match_history(status, played_at desc);
create index if not exists idx_match_p1 on match_history(player1_profile_id);
create index if not exists idx_match_p2 on match_history(player2_profile_id);

alter table match_history enable row level security;   -- backend (service role) only

notify pgrst, 'reload schema';
