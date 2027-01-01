-- ---------------------------------------------------------------------------
-- Angler's Atlas — optional cloud save sync (Supabase)
-- Run this in the Supabase SQL editor (or `supabase db push`) once.
-- The table is separate from Raidbound TCG's `user_saves`, so all games can
-- share the "Wrexial Game Cloud" Supabase project and auth accounts without
-- overwriting each other's saves.
-- ---------------------------------------------------------------------------

create table if not exists public.anglers_atlas_saves (
  user_id uuid primary key references auth.users (id) on delete cascade,
  save_data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.anglers_atlas_saves enable row level security;

drop policy if exists "Users can read own anglers atlas save" on public.anglers_atlas_saves;
create policy "Users can read own anglers atlas save"
  on public.anglers_atlas_saves for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own anglers atlas save" on public.anglers_atlas_saves;
create policy "Users can insert own anglers atlas save"
  on public.anglers_atlas_saves for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own anglers atlas save" on public.anglers_atlas_saves;
create policy "Users can update own anglers atlas save"
  on public.anglers_atlas_saves for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own anglers atlas save" on public.anglers_atlas_saves;
create policy "Users can delete own anglers atlas save"
  on public.anglers_atlas_saves for delete
  using (auth.uid() = user_id);

create or replace function public.set_anglers_atlas_saves_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_anglers_atlas_saves_updated_at on public.anglers_atlas_saves;
create trigger set_anglers_atlas_saves_updated_at
  before insert or update on public.anglers_atlas_saves
  for each row
  execute function public.set_anglers_atlas_saves_updated_at();

grant select, insert, update, delete on table public.anglers_atlas_saves to authenticated;

-- ---------------------------------------------------------------------------
-- Shared async Daily Fishing Derby leaderboard (Angler's Atlas)
-- ---------------------------------------------------------------------------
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
