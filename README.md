# Angler's Atlas

**Play online:** <https://anglers-atlas.netlify.app>

A 2D fishing RPG rendered with **PixiJS 8**, with procedurally painted raster artwork and a procedural WebAudio soundtrack. Progress from a sunset millpond to the Dreamlock — catch all **84 species** across **12 realms** and complete the Compendium.

![Idle — Mossbank Millpond](shots/01-idle.png)

## Play

No build step. Either:

- **Play online** at <https://anglers-atlas.netlify.app>, or
- **open `index.html`** in a modern browser (Chrome / Edge / Firefox / Safari), or
- run `npm start` and open <http://localhost:5173>.

PixiJS is vendored at `vendor/pixi.min.js`, so the game runs offline with no install. Sound effects and music are synthesized at runtime and start after your first click/key press. Progress auto-saves to `localStorage`.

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

- **12 realms**: Mossbank Millpond, Coralwake Shallows, Brackwater Marsh, Emberfall Caldera, Mycelium Deeps, Hoarfrost Reach, Whisperwood Fen, Skyward Reach, Clockwork Foundry, The Styx, Astral Expanse, The Dreamlock — each with its own painted scene, weather particles, generative music and 7 species.
- **5 tiers**: Common, Uncommon, Rare, Legendary, Mythic. New realms, techniques and rods unlock as you level; higher-tier fish also have minimum levels.
- **84 hand-written species** across 10 body plans (fish, longfish, eel, serpent, ray, jelly, squid, whale, comet, crab) and 20+ traits (scales, stripes, bioluminescence, magma veining, stars, runes, crystals, crowns, wings, icicles, flames, moss, tentacles, ghost trails…). Every sprite is painted to an offscreen canvas once and uploaded as a Pixi texture.
- **Casting & hooking**: charging has a sweet spot — releasing too early **underthrows**, holding too long **overthrows** (both fail, shown as red ends on the power bar). Bites take a few seconds of waiting (with nibbles), and rarer fish can **double-bite**: the first click only baits a second, faster strike, so you must set the hook twice.
- **Targeting system**: cast distance picks depth (Shallows / Midwater / Deep) and bait picks affinity. Check the Compendium — it lists each fish's realm, depth, preferred bait, technique, size range and min level even before you catch it.
- **9 minigame styles** whose difficulty scales with fish tier, realm, your level and your rod: Snap Strike, The Haul, Starweave Bar, Harpoon Mark, Line Tension, Song of the Catch, Line Tug, Current Trace and the multi-phase Legendary Duel.
- **Size, weight, quality & variants**: 5 quality grades (Worn → Flawless) and 5 variants (Iridescent, Golden, Albino, Shadow). Every catch rolls length, weight, quality, variant, coin value and XP; personal records are tracked per species.
- **6 rods** (fight ease, quality, luck) and **15 permanent bait unlocks** (including Mire Leech, Glowcap Spore, Oil Beetle and Spirit Bait, required by all mythics).
- **Compendium** with progress bar, realm filters, silhouettes for uncaught fish, lore, hotspots and records. **World Atlas** with a lore entry for every zone, roster and bait info, and a cinematic **zone-travel transition** (veil, spinning gateway rings, sparks, camera push, arrival caption). **Tackle Shop** and **Help** included.
- **Living world**: a 180-second **dawn → day → dusk → night** cycle plus per-realm **weather** (clear skies, drizzle, embers, snowfall, storms, dream fog…) affect bite speed, rare-fish odds, visuals and difficulty. Every fish lists a **best time of day** in the Compendium. Each realm has two **fishing spots** (balanced dock vs. wilder deep water) switched from the SPOT chip, active **feeding rings** (hotspots) boost rare odds and bite speed, and visible **snags** (lily pads, rocks, kelp, driftwood) can tangle a cast until you tap / press SPACE to free the line.
- **Journal, goals & progression**: top-bar **Journal** with **daily goals** (claim coins + XP), **17 achievements**, **realm completion milestones** (+750 coins, +500 XP per realm), a **Creel** inventory, postcard album, full fishing log, favourite fish, tank decorations and Settings. Every catch lets you **Sell**, **Keep** in the Creel or **Release** for bonus XP. Tackle Shop adds **rod upgrades** (Tough Line / Keen Hook / Light Float, 2 tiers each) and **bait crafting** (Chum Bucket, Shimmer Paste, Calm Balm) using kept fish. Completing all 84 species triggers an **endgame celebration**.
- **Settings & save tools**: separate master / music / SFX volumes, reduced motion, larger text, high contrast, fullscreen, rest-until-next-phase, save export/import and reset. A guided **First Steps** tutorial walks new players through cast → hook → landing.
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

## Project layout

```
index.html            stage, HUD and modal shells
css/style.css         HUD, modals, shop, compendium, atlas styling
vendor/pixi.min.js    PixiJS 8.24 (IIFE build, offline)
js/data.js            realms, 84 species, rods, baits, tiers, styles
js/audio.js           WebAudio synth: SFX + generative realm music
js/art.js             procedural painted fish sprites, silhouettes, realm backgrounds
js/minigames.js       the 9 minigame state machines, drawn with Pixi Graphics
js/game.js            casting, bite, fight flow, catches, save, UI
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

`npm test` boots the real game headlessly, verifies every fish texture and realm background builds, plays all 9 minigames to a win with a pointer-only bot plus a random-input robustness pass, runs a full cast → bite → fight → catch flow and a defeat flow, and opens every modal. Screenshots land in `shots/`.

## Deployment

- **GitHub:** <https://github.com/Wrexial/anglers-atlas> (branch `main`). CI in `.github/workflows/ci.yml` runs `npm ci`, `npm run build`, `npm test` on Node 20.
- **Netlify:** site `anglers-atlas` → <https://anglers-atlas.netlify.app>, linked via `.netlify/state.json` (git-ignored). `netlify.toml`: build `node scripts/build.js`, publish `dist`, long-lived cache headers for `/vendor/*`.
- **Continuous deployment** is linked (GitHub deploy key + repo webhook + commit-status hooks): pushing to `main` automatically builds and deploys. For a manual deploy: `npm run build && netlify deploy --prod --dir=dist`.
- Never commit `dist/`, `node_modules/`, `.netlify/`, `smoke-out/`, or `.env*`.
