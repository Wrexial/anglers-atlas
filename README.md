# Angler's Atlas

**Play online:** <https://anglers-atlas.netlify.app>

A 2D fishing RPG rendered with **PixiJS 8**, with procedurally painted raster artwork and a procedural WebAudio soundtrack. Progress from a sunset millpond to the Dreamlock — catch all **96 species** across **12 realms** and complete the Compendium.

![Idle — Mossbank Millpond](shots/01-idle.png)

## Play

No build step. Either:

- **Play online** at <https://anglers-atlas.netlify.app>, or
- **open `index.html`** in a modern browser (Chrome / Edge / Firefox / Safari), or
- run `npm start` and open <http://localhost:5173>.

PixiJS is vendored at `vendor/pixi.min.js`, so the game runs offline with no install. Sound effects and music are synthesized at runtime and start after your first click/key press. Progress auto-saves to `localStorage`; an optional **Cloud Sync** in the Journal backs it up across devices using a shared Wrexial Game Cloud account.

## Controls

| Action | Input |
| --- | --- |
| Charge / cast | Hold mouse (or SPACE) on the water, then release inside the safe range (red ends underthrow / overthrow) |
| Hook the fish | Click (or SPACE) when the **!** appears — click twice on a **double bite** |
| Snap Strike | Click / SPACE when the ring meets the core |
| The Haul | Mash SPACE / click — **stop** while it thrashes |
| Starweave Bar | Move the mouse to keep the fish in your glowing zone |
| Harpoon Mark | Aim and click / tap the darting fish for clean strikes |
| Line Tension | Hold to reel inside the green band; release before the red snaps the line |
| Song of the Catch | Tap / click the on-screen ◀ ▶ ● buttons (or ← / A, → / D, SPACE) on the beat |
| Line Tug | Move the pointer left / right to keep the fish inside the centre zone |
| Current Trace | Move the mouse to stay on the glowing bead |
| Legendary Duel | 2–3 of the above in a row |
| Menus | ESC closes unlocked menus; `♪` toggles sound |

**Mouse / touch only?** Everything is playable without a keyboard. The stage fills the viewport on every aspect ratio — ultra-wide desktops extend the painted scene sideways, taller windows extend the water, and phones get a dedicated portrait layout with the HUD, fight card, cast controls and modals reflowed for a tall screen. Song of the Catch has on-screen ◀ ▶ ● buttons, and every other minigame uses tap, hold or drag.

## What's in it

- **12 realms**: Mossbank Millpond, Coralwake Shallows, Brackwater Marsh, Emberfall Caldera, Mycelium Deeps, Hoarfrost Reach, Whisperwood Fen, Skyward Reach, Clockwork Foundry, The Styx, Astral Expanse, The Dreamlock — each with its own painted scene, weather particles, generative music and 8 species.
- **5 tiers**: Common, Uncommon, Rare, Legendary, Mythic. New realms, techniques and rods unlock as you level; higher-tier fish also have minimum levels.
- **96 hand-written species** across 10 body plans (fish, longfish, eel, serpent, ray, jelly, squid, whale, comet, crab) and 20+ traits (scales, stripes, bioluminescence, magma veining, stars, runes, crystals, crowns, wings, icicles, flames, moss, tentacles, ghost trails…). Every sprite is painted to an offscreen canvas once and uploaded as a Pixi texture.
- **Casting & hooking**: charging has a sweet spot — releasing too early **underthrows**, holding too long **overthrows** (both fail, shown as red ends on the power bar). Bites take a few seconds of waiting (with nibbles), and rarer fish can **double-bite**: the first click only baits a second, faster strike, so you must set the hook twice.
- **Targeting system**: cast distance picks depth (Shallows / Midwater / Deep) and bait picks affinity. Check the Compendium — it lists each fish's realm, depth, preferred bait, technique, size range and min level even before you catch it.
- **9 minigame styles** whose difficulty scales with fish tier, realm, your level and your rod: Snap Strike, The Haul, Starweave Bar, Harpoon Mark, Line Tension, Song of the Catch, Line Tug, Current Trace and the multi-phase Legendary Duel.
- **Size, weight, quality & variants**: 5 quality grades (Worn → Flawless) and 5 variants (Iridescent, Golden, Albino, Shadow). Every catch rolls length, weight, quality, variant, coin value and XP; personal records are tracked per species.
- **7 rods** (fight ease, quality, luck — up to the Lv 42 Dreamweaver Rod) and **15 permanent bait unlocks** (including Mire Leech, Glowcap Spore, Oil Beetle and Spirit Bait, required by all mythics).
- **Compendium** with progress bar, realm filters, silhouettes for uncaught fish, lore, hotspots and records, ordered by realm progression then rarity. **World Atlas** with a lore entry for every zone, roster and bait info, and a cinematic **zone-travel transition** (veil, spinning gateway rings, sparks, camera push, arrival caption). **Tackle Shop** and **Help** included.
- **Gentle pacing**: a concise 3-step welcome replaces the full manual; the HUD starts with just the cast bar, coins/progress chips, Compendium, Tackle and Help. **Every level from 2 to 42 unlocks exactly one thing** — a system, a realm, a fishing technique or a rod — and a dedicated **Level Up** popup after the catch result lists it — each entry explains what it does and where to find it (new baits and journal tabs appear too). Lv 1 is only Mossbank Millpond; **Lv 2 unlocks the World Atlas**, **Lv 3 opens Coralwake Shallows**, Lv 4 the Journal + daily goals, Lv 5 lure/shadows/feeding rings, Lv 6 Creel/Keep/Release/Postcards, Lv 7 Starweave Bar, Lv 8 Brackwater Marsh, Lv 9 Harpoon Mark, Lv 10 Inn Orders, Lv 11 Line Tension, Lv 12 weather/time info, Lv 13 Song of the Catch, Lv 14 Legendary Duel, Lv 15 Emberfall Caldera, Lv 16 Line Tug, Lv 17 Fishing Spots, Lv 18 Runewood Rod, Lv 19 Current Trace, Lv 20 Seasons, Lv 21 Fish Tank, Lv 22 Mycelium Deeps, Lv 23 Rod Upgrades, Lv 24 Hoarfrost Reach, Lv 25 Techniques, Lv 26 Whisperwood Fen, Lv 27 Bait Crafting, Lv 28 Abyssal Rod, Lv 29 Cook Dishes, Lv 30 Skyward Reach, Lv 31 Daily Derby, Lv 32 Crab Pots, Lv 33 Tank nursery roe, Lv 34 Clockwork Foundry, Lv 35 Trawl schools, Lv 36 Celestial Rod, Lv 37 Rumor Board, Lv 38 The Styx, Lv 39 Astral Expanse, Lv 40 Aeon Rod, Lv 41 The Dreamlock, Lv 42 Dreamweaver Rod. Early XP is stretched (Lv 1–6 = 140 / 160 / 220 / 280 / 320 / 350 XP; the first catch stays Lv 1, a second new species reaches Lv 2), then the curve flattens out (`270 + 10·level^1.35` from Lv 7; Lv 20 = 840, Lv 30 = 1,256, Lv 39 = 1,675) so the late game is faster, not grindy. The XP bar always names the next unlock; each level also pays out coins, grants the new realm's starter bait and offers a **Travel now** button, and overflow XP past Lv 42 feeds **Mastery ranks**. Locked techniques fall back to Tap/Mash **basics** so early waters stay varied.
- **Living world + active water**: work the lure during the wait — tap/SPACE to **twitch** it, read fish shadows (bigger/rarer shadows are telegraphed), and pull **trawl schools** from deep casts for bonus fish. **Seasons** advance every 3 in-game days and **festival tides** follow the real calendar — both shift species preferences, rare odds and XP. In Hoarfrost Reach, a third spot adds **ice fishing** at a Cut Ice Hole (fast bites, 18-second freeze timer).
- **Living world (environment)**: a 10-minute **dawn → day → dusk → night** cycle plus per-realm **weather** (clear skies, drizzle, embers, snowfall, storms, dream fog…) affect bite speed, rare-fish odds, visuals and difficulty. Every fish lists a **best time of day**, a **best weather** and a **best season** in the Compendium; matching a favourite gives better bite odds and **+12% XP** (shown on the catch result). Click the **time & weather chip** in the top bar to rest until the next phase. Each realm has two **fishing spots** (balanced dock vs. wilder deep water) switched from the SPOT chip — swapping repaints the water and sky, adds a wild shoreline of reeds, lily pads, fireflies and mist (or returns to the calm dock), and changes the snag layout; active **feeding rings** (hotspots) boost rare odds and bite speed, and visible **snags** (lily pads, rocks, kelp, driftwood, starting at Lv 3) can tangle a cast until you tap / press SPACE to free the line.
- **Journal, goals & progression**: top-bar **Journal** with **daily goals** (10 goal templates incl. wild-spot and rare-variant challenges; **Claim all ready** button; coins + XP scale with level), **21 achievements**, **realm completion milestones** (+750 coins, +500 XP per realm), **Inn Orders** + a **Rumor Board**, a **Daily Fishing Derby** (three scored runs per day, best counts) with a shared async leaderboard, a **Creel** inventory, **crab pots** for passive catches, postcard album, full fishing log, favourite fish, tank decorations and Settings. Every catch lets you **Sell**, **Keep** in the Creel or **Release** for bonus XP — or tick **Remember choice** / enable auto-sell Commons and **Quick Fishing** in Settings. The Tackle Shop trims its list to your next rod and unlocked baits. Tackle Shop adds **rod upgrades** (Tough Line / Keen Hook / Light Float, 2 tiers each), **bait crafting** (Chum Bucket, Shimmer Paste, Calm Balm), **Cook Dishes** using kept fish, and four playstyle **Techniques** (Balanced, Steady Reel, Snap Hook, Drift Cast). The Fish Tank breeds **nursery roe** each day cycle to collect (coins/XP scale with level). Journal Log shows mythic/Shadow drought counters that gently improve odds. Completing all 96 species triggers an **endgame celebration**.
- **Settings & save tools**: separate master / music / SFX volumes, reduced motion, larger text, high contrast, fullscreen, rest-until-next-phase, save export/import and reset. A guided **First Steps** tutorial walks new players through cast → hook → landing.
- **Cloud Sync (optional)**: sign in from **Journal → Cloud** with an email magic link or Discord using the shared **Wrexial Game Cloud** Supabase account (the same account as Raidbound TCG). Local saves stay primary offline; while signed in, changes upload automatically after a short delay, sign-in reconciles newer cloud saves, and conflicting saves prompt **Use Cloud Save** or **Upload This Device**. Angler's Atlas uses its own RLS-protected `anglers_atlas_saves` table, so it never overwrites other games' saves.
- **Chill corners**: a **Fish Tank** where up to 6 caught species glide around a live, realm-tinted aquarium (new species slip in automatically, with Kelp/Ruins/Lantern decorations); **Save Postcard** on every catch result card (archived in the Journal album); occasional wild fish leaping in the background; and a soft looping water/breeze bed under the generative music.

![Compendium](shots/03-compendium.png)
![Snap Strike](shots/06-fight-tap.png)
![Result card](shots/15-result.png)
![World Atlas with zone lore](shots/02-atlas.png)
![The Fish Tank](shots/18-tank.png)
![Zone travel transition](shots/travel.png)
![Song of the Catch on a phone](shots/mobile-rhythm.png)
![Portrait phone layout](shots/mobile-portrait.png)
![Angler's Journal goals](shots/19-journal.png)
![Endgame celebration](shots/20-endgame.png)
![Cloud Sync in the Journal](shots/21-cloud.png)
![Level Up unlock popup](shots/23-levelup.png)
![Wilder spot with reeds, lily pads and fireflies](shots/22-wild-spot.png)

## Project layout

```
index.html            stage, HUD and modal shells
css/style.css         HUD, modals, shop, compendium, atlas styling
vendor/pixi.min.js    PixiJS 8.24 (IIFE build, offline)
js/data.js            realms, 96 species, rods, baits, tiers, styles
docs/                 design reference notes (fishing comparison, playtest personas)
js/audio.js           WebAudio synth: SFX + generative realm music
js/art.js             procedural painted fish sprites, silhouettes, realm backgrounds
js/minigames.js       the 9 minigame state machines, drawn with Pixi Graphics
js/cloud.js           optional Supabase Auth + PostgREST cloud save client (zero deps)
js/game.js            casting, bite, fight flow, catches, save, cloud sync UI, UI
supabase/             SQL schema + migration for the anglers_atlas_saves table
scripts/              dev helpers: static server, smoke test, contact sheet
shots/                screenshots captured by the smoke test
```

## Dev scripts

```bash
npm start        # optional static server on :5173
npm run build    # assemble static site into dist/ (used by Netlify)
npm test         # headless smoke test (needs Chrome or Edge; uses puppeteer-core)
npm run sheet    # writes shots/contact.png with 12 showcase sprites
```

`npm test` boots the real game headlessly, verifies every fish texture and realm background builds, plays all 9 minigames to a win with a pointer-only bot plus a random-input robustness pass, runs a full cast → bite → fight → catch flow and a defeat flow, opens every modal, and verifies cloud sync decision/meta helpers plus a mocked local-first sign-in, debounce push, conflict pull/upload and sign-out flow. Screenshots land in `shots/`.

## Deployment

- **GitHub:** <https://github.com/Wrexial/anglers-atlas> (branch `main`). CI in `.github/workflows/ci.yml` runs `npm ci`, `npm run build`, `npm test` on Node 20.
- **Netlify:** site `anglers-atlas` → <https://anglers-atlas.netlify.app>, linked via `.netlify/state.json` (git-ignored). `netlify.toml`: build `node scripts/build.js`, publish `dist`, long-lived cache headers for `/vendor/*`.
- **Continuous deployment** is linked (GitHub deploy key + repo webhook + commit-status hooks): pushing to `main` automatically builds and deploys. For a manual deploy: `npm run build && netlify deploy --prod --dir=dist`.
- Never commit `dist/`, `node_modules/`, `.netlify/`, `smoke-out/`, or `.env*`.

## Optional Cloud Sync (Supabase)

Cloud sync is optional and uses the shared **Wrexial Game Cloud** Supabase project and Auth accounts (the same project as Raidbound TCG), with dedicated `public.anglers_atlas_saves` and `public.anglers_atlas_derby` tables (RLS: saves are private per user; derby scores are public high-score rows with own-row writes). The public project URL and publishable key are baked into `js/cloud.js` (safe in the browser); override with `window.ANGLERS_SUPABASE = { url, anonKey }` before loading the script if needed.

- Schema: `supabase/schema.sql` (mirrored in `supabase/migrations/20261231120000_init_anglers_atlas_saves.sql` and `20261231130000_anglers_atlas_derby.sql`). Both tables are already applied to the shared project.
- Auth redirect URLs allow `https://anglers-atlas.netlify.app/**`, `http://localhost:5173/**` and `http://127.0.0.1:5173/**`; the Discord provider is shared across all games in the project.
- Sign in at **Journal → Cloud**, or **Settings → Save data → Open Cloud Sync**. Magic-link / Discord redirects require an http(s) URL (deployed site or `npm start`), not `file://`.
- Sync semantics match Raidbound: local-first, 1.6s debounce upload, conflict prompts if both copies changed, sign-out leaves the local save untouched.
