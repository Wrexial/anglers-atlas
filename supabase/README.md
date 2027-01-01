# Supabase

This directory holds the SQL for Angler's Atlas's optional cloud save sync.
The game reuses the shared **Wrexial Game Cloud** Supabase project and Auth
accounts (originally created for Raidbound TCG), but stores its saves in a
separate `public.anglers_atlas_saves` table so games never overwrite each other,
plus a public-read `public.anglers_atlas_derby` table for the shared Daily Fishing
Derby leaderboard.

- `schema.sql` — run once in the Supabase SQL editor (or `supabase db push`) to
  create the table, RLS policies, updated_at trigger and grants.
- `migrations/20261231120000_init_anglers_atlas_saves.sql` — the same schema as
  a CLI migration.

In Supabase → Authentication → URL Configuration, make sure the Site URL and
Redirect URLs allow the Angler's Atlas deployment:

- `https://anglers-atlas.netlify.app/**`
- `http://localhost:5173/**`
- `http://127.0.0.1:5173/**`

Cloud sync is client-side configured in `js/cloud.js` (public project URL +
publishable key). Nothing here is secret; do not commit service-role keys.
