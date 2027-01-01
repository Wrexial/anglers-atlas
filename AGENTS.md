# AGENTS.md

Working notes for AI coding agents on **Angler's Atlas** — a 2D fishing RPG built with PixiJS 8, procedural painted raster sprites, WebAudio-synthesized music/SFX, and a full catch-everything Compendium. No bundler, no framework, no runtime npm dependencies (PixiJS is vendored). Deployed to Netlify.

## Commands

```bash
npm start        # tiny static server on http://localhost:5173 (scripts/serve.js)
npm run build    # copies index.html, css/, js/, vendor/ into dist/ (scripts/build.js)
npm test         # headless smoke test via puppeteer-core + local Chrome/Edge (scripts/smoke.js)
npm run sheet    # renders shots/contact.png with 12 showcase fish (scripts/contact.js)
```

CI (`.github/workflows/ci.yml`) runs `npm ci`, `npm run build`, `npm test` on Node 20 (ubuntu-latest, uses preinstalled Google Chrome; `smoke.js` also honours `$CHROME_PATH`). Keep it green.

## Repo map

- `index.html` — `#stage` (1280×720 fixed, scaled to viewport), Pixi `<canvas id="game">`, HUD (top bar, toasts, bait rail), modal shell (`#modalRoot > #sheet`). Scripts load in order: `vendor/pixi.min.js`, `js/data.js`, `js/audio.js`, `js/art.js`, `js/minigames.js`, `js/game.js`.
- `css/style.css` — all HUD/modals styling. `.sheet-<id>` widths per modal (`result`, `help`, atlas/compendium/shop use 1120px). HUD is DOM over the Pixi canvas.
- `js/data.js` — `GAME_DATA`: `TIERS` (5 tiers with weight/offset/glow), `STYLES` (7 minigame styles, `level` = unlock level), `RODS` (5), `BAITS` (12), `REALMS` (9, `level`, `baits:[primary, secondary]`, `pal`, `weather`, `motif`), `SPECIES` (63, 7 per realm, via `S(...)` helper), `DEPTHS`, `QUALITIES` (5), `VARIANTS` (5), `SHAPE_WEIGHT_K`, `minLevelOf(sp) = max(realm.level + tier.offset, style.level)`, `xpNeed(level) = floor(35 + 14*level^1.45)`.
  - Per-realm bait pattern: common A = primary, common B = secondary, uncommon C = primary, uncommon D = secondary, rare = secondary, legendary = primary, mythic = `spirit`.
  - Tier offsets: `[0, 0, 1, 4, 7]`; tier weights `[56, 27, 12, 0.5, 0.3]`.
- `js/art.js` — `window.Art`: procedural canvas painting cached per id. `makeCanvas`, color utils (`rgba`, `mix`), fish painter (`paintFishLike`, `paintWhale`, `paintWavy` for eel/serpent, `paintRay`, `paintJelly`, `paintSquid`, `paintComet`, shared `paintPatterns` / `paintSheen` / `paintExtras`), `makeFishCanvas` (360×200), silhouettes, `makeBackground(realm)` (1280×720 painted scene per motif), Pixi texture bridge (`new PIXI.Texture({ source: new PIXI.CanvasSource({ resource: canvas }) })`), `drawFishInto(ctx, sp, ...)` and `drawBackgroundInto` for DOM canvases. `Art.HAND` is the angler's hand/rod pivot; `Art.ROD_LEN = 172`.
  - Supported species feature flags: `scales stripes spots spinyFin spikes finCrest barbels moss teeth runes crown glow lure wings stars flame magma crystals horns icicles transparent ghost tentacles`.
  - Shapes in use: `fish longfish eel serpent ray jelly squid whale comet`.
- `js/audio.js` — `window.Sound`: WebAudio synth, zero audio files. `Sound.play(name)` (sfx: click cast splash plop nibble bite hook hit miss snap win lose levelup coin reel rare unlock), `startMusic(realmId)` (generative per-realm scale/tempo loop via `MUSIC`), `stopMusic`, `resume`, `setMuted`, `isMuted`. `play()` and `beat()` are no-ops unless `ctx.state === 'running'`; audio starts on the first user gesture via `ensureAudio()` in game.js.
- `js/minigames.js` — `window.Minigames.create(style, cfg)` with cfg `{d, tier, sp}`. All minigames draw into a fixed inner area `512×188` via their own `view` (PIXI.Container) and expose `view, update(dt), pointer(type,x,y), key(code,down), progress (0..1), finished, won`. Classes: `TapMini` (need = tier≥2 ? 4 : 3, 3 misses fail), `MashMini` (haul to 1, snap to 1 fails; calm/warn/thrash cycle; 26s limit), `BarMini` (zone follows pointer x on a 452px track, progress 0.4 start, +0.36/s in / −0.19/s out), `TensionMini` (hold to raise t, snap at t≥1.0, progress only when holding inside band), `RhythmMini` (N = 6/8/10 beats; keys ←/A, →/D, SPACE; 3 misses fail; requires keyboard), `TraceMini` (orb follows mouse, bead oscillates along animated sine path, R = clamp(40−9d, 22, 37), progress 0.3 start, ±rates 0.30/0.16), `DuelMini` (2 phases legendary / 3 phases mythic, styles picked deterministically by `Art.mulberry32(hash(sp.id+'-duel'))`, each sub at `d*0.92`; exposes `.sub` for tests). `finish()` only sets flags; game.js polls `mini.finished`.
- `js/game.js` — everything else: state/save (`localStorage` key `anglers-atlas-save-v1`), Pixi layers (`bgSprite, ambLayer, partLayer, fxLayer, hudGfx, fightLayer, textLayer`), room/tween constants `BOX {360,428,560,272}`, `INNER {384,478,512,188}`, `X_DIV1 = 250+0.34*850`, `X_DIV2 = 250+0.67*850`, casting (`startCharge → doCast → landCast → startBite → hookBite → startFight → resolveFight`), modes `idle|charge|cast|wait|bite|fight|result|after`, encounter weights in `pickFish` (depth match 1 / adjacent 0.04 / far 0.006; bait match 1 / mismatch 0.18; tier≥2 × `1 + rod.luck*0.75 + level*0.008`), `difficultyOf(sp) = clamp((0.80 + tier*0.24 + realm.index*0.02) / (1 + level*0.008 + rod.ease*0.28), 0.55, 1.75)`, `computeCatch` (size skew `max(1.15, 1.85 − quality*0.5)`, 5 quality & 5 variant weight tables, discovery bonus +150 XP), `addXp`/`onLevelUp`, HUD updates, modals (atlas, compendium, shop, help, result), debug/automation handle `window.AA` (`state, mode, mini, pending, realm, skipWait(), winFight(), loseFight(), openModal(id), closeModal(), debugFight(spId), addCoins(n), forceRealm(id), forceLevel(n), save()`).
- `scripts/build.js` — assembles `dist/` from `index.html`, `css`, `js`, `vendor` (Netlify publish dir).
- `scripts/smoke.js` — headless Chrome/Edge smoke test: boot, generate all 63 sprites + 9 backgrounds, bot-win all 7 minigames + random-input robustness, real cast→hook→win→result flow, defeat flow, all modals, per-style fight screenshots and all realm screenshots into `shots/`. On failure exits non-zero (CI uses this).
- `scripts/contact.js` — renders 12 showcase sprites to `shots/contact.png`.
- `shots/` — curated screenshots used by README (kept in git, regenerated by smoke test).
- `vendor/pixi.min.js` — PixiJS 8.24 IIFE build (global `PIXI`), copied from `node_modules/pixi.js/dist/`.

## Conventions and invariants

- **Runs from `file://`.** No ES modules, no fetch of local assets, no build step for development. Scripts are plain classic `<script>` IIFEs that attach globals (`GAME_DATA`, `Sound`, `Art`, `Minigames`, `AA`). Keep it that way so `index.html` opens directly.
- **All art is generated at runtime.** No image/audio assets exist. Fish use `sp.pal = [dark, mid, light, accent]` and `sp.feats`; adding a species means adding an `S(...)` row in `data.js` and ensuring any new feature flag is handled in `art.js` (unhandled flags simply don't draw). Species id = unique key for caches, duel phase seeds and save data — don't rename existing ids.
- **Pixi v8 API specifics:** `g.clear()` then shape+`.fill({color, alpha})` / `.stroke({width, color, alpha, cap})`; text via `new PIXI.Text({ text, style:{...} })`; textures from canvas via `CanvasSource`; `sprite.blendMode = 'add'`; destroy sprites with `{ texture: false, textureSource: false }` (textures are shared caches!). `fightLayer.removeChildren()` is used without destroying.
- **Layout constants** `BOX/INNER` in `game.js` must stay 512×188 for inner because every minigame draws at that size. Minigames' own `view` is positioned at `INNER.x, INNER.y`; pointer coords are forwarded relative to INNER.
- **Save shape** (`anglers-atlas-save-v1`): `{level, xp, coins, rod (index), baits:[ids], bait, realm, comp:{ [spId]: {count, maxSize, maxWeight, bestQuality, variants:{[variantId]:true}} }, stats:{casts,catches,missed,lost}, muted, introSeen}`. Loaded via `loadState()` merging defaults; bump key or migrate if you change shape.
- **Minigame contract:** call `finish(self, win)` (never throw); `progress` must stay in 0..1; `game.js` calls `mini.update(dt)` and on `mini.finished` calls `resolveFight()`. `resolveFight` reads `mini.won` before `cleanupFight()` nulls `mini`. `debugFight(spId)` and `winFight()` in `window.AA` depend on `bobber` existing when `startFight` is called.
- **Difficulty tuning:** minigame tuning is a function of `cfg.d` (0.55–1.75) and `cfg.tier`; verified by bot-win + random-input robustness in `scripts/smoke.js`. If you change a minigame's fields/mechanics, update the `stepInput()` bot in `smoke.js` (it touches `ringR/targetR/win`, `phase/press()`, `track/fx`, `t/lo/hi/pointer()`, `gap/TT/tol/beats/pressKey()`, `bead/pointer()`, `sub/transT`).
- **Encounter odds** were tuned so targeted casts yield ≈ 83–85% for the realm's commons (shallow), ≈ 78% uncommons (mid), ≈ 88% rare (deep + secondary bait), ≈ 12% legendary (deep + primary), ≈ 10% mythic (deep + spirit). If you change `TIERS[].weight`, `pickFish` factors or bait assignments, re-check those odds.
- **Bait rail** shows only owned baits; compendium reveals preferred bait/depth/min-level even for uncaught species (deliberate — it's the targeting UI).
- **UI/DOM conventions:** modal HTML is built in `game.js` (`openAtlas/openCompendium/openShop/openHelp/showResult`) and decorated after insertion (canvases drawn, listeners attached). `openModal(id, html, locked)` sets `sheet.className = 'sheet sheet-'+id`; `closeModal()` handles post-result transitions. The `[data-close]` delegation on `#sheet` handles ✕ buttons. Keep `#errbox` for boot errors.
- **Smoke test needs a prior `npm test`-visible Chrome/Edge** (`$CHROME_PATH` or common paths); it writes screenshots into `shots/` (tracked — the curated set is referenced by README). CI runs it on ubuntu with preinstalled Chrome + SwiftShader flags.

## Deployment

- GitHub remote: `origin https://github.com/Wrexial/anglers-atlas.git` (branch `main`); CI workflow `.github/workflows/ci.yml` (Node 20: `npm ci`, `npm run build`, `npm test`).
- Netlify site: `anglers-atlas` → <https://anglers-atlas.netlify.app> (site id `9b3c5fa7-f3aa-479b-ad99-99c410a9270e`, linked via git-ignored `.netlify/state.json`). `netlify.toml`: build `node scripts/build.js`, publish `dist`, Node 20, immutable cache for `/vendor/*`.
- Continuous deployment is linked: the site has a GitHub deploy key and the repo webhook `https://api.netlify.com/hooks/github`, plus Netlify `github_commit_status` notification hooks, so pushing to `main` automatically builds and deploys. Manual deploy: `npm run build && netlify deploy --prod --dir=dist`.
- Never commit `dist/`, `node_modules/`, `.netlify/`, `smoke-out/`, or `.env*`.

## Auto-commit & push to GitHub

- After completing any task or change in this repo, automatically commit your work and push it to GitHub (`origin`, current branch, normally `main`).
- Before committing, run the relevant tests/build checks (`npm run build`, `npm test`) and make sure they pass.
- Stage only the files you changed. Never commit ignored/generated output, `.env*` or secrets.
- Use a clear, concise commit message describing the change.
- If the push fails (credentials, network, rejected branch), leave the commit in place and report the failure so the user can resolve it.
