-- Shared async Daily Fishing Derby leaderboard (Angler's Atlas).
create table if not exists public.anglers_atlas_derby (
  id bigint generated always as identity primary key,
  day date not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  score integer not null default 0,
  fish integer not null default 0,
  updated_at timestamptz not null default now(),
  unique (day, user_id)
);

alter table public.anglers_atlas_derby enable row level security;

drop policy if exists "Anyone can read daily derby scores" on public.anglers_atlas_derby;
create policy "Anyone can read daily derby scores"
  on public.anglers_atlas_derby for select
  using (true);

drop policy if exists "Users can insert own derby score" on public.anglers_atlas_derby;
create policy "Users can insert own derby score"
  on public.anglers_atlas_derby for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own derby score" on public.anglers_atlas_derby;
create policy "Users can update own derby score"
  on public.anglers_atlas_derby for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own derby score" on public.anglers_atlas_derby;
create policy "Users can delete own derby score"
  on public.anglers_atlas_derby for delete
  using (auth.uid() = user_id);

grant select on table public.anglers_atlas_derby to anon, authenticated;
grant insert, update, delete on table public.anglers_atlas_derby to authenticated;
