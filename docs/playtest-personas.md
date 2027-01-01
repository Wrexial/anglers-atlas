# Playtest Report — Three Player Personas

Tested on the current build (Lv 1 start after pacing rework: Atlas Lv 2, Coralwake Lv 3,
one unlock per level through Lv 42).

## How this was tested

- **Automated new-player run:** fresh save, closed the welcome card, cast at shallow power with
  the starting Earthworm bait, waited real bite timers, hooked manually, and won fights
  instantly via the automation hook (so real play with minigames is even slower).
- **Progression data audit:** calculated catchable species, unlocked styles/realms/baits,
  XP requirements, expected repeat-catch XP, and total coin sinks per level from `js/data.js`
  and `js/game.js`.
- **UI/flow inspection:** welcome card, Lv 1 HUD, Lv 2 Atlas unlock popup, Lv 4 Journal,
  shop inventory, result card choices, navigation/travel flow.

---

## Raw findings from the new-player run

| Metric | Result |
| --- | --- |
| Catches played | 35 |
| Time (instant fight wins) | 183.2s (~5.2s/catch) |
| Estimated real time with minigames | ~6–9 minutes for those 35 catches |
| Level reached | Lv 3 (XP 209 / 270 toward Lv 4) |
| Species discovered | **2 / 96** (only Pond Minnow + Bluegill Bully) |
| Level-up events | Catch 4 → Lv 2 (World Atlas); Catch 16 → Lv 3 (Coralwake Shallows) |
| Coins earned | 284 |
| Fish catchable in Millpond at Lv 1–2 | **2** (Minnow, Bluegill) |
| Fish catchable at Lv 4–6 | **5 total** (2 Millpond + 3 Coralwake) |

### Availability walls found in data

- **Lv 1–2:** only Pond Minnow + Bluegill Bully exist as catchable fish (Reedwhisker Dace
  needs Starweave Bar at Lv 7; Carp needs Line Tension at Lv 11; Amberfin needs Harpoon Mark
  at Lv 9; legendary/mythic need Legendary Duel at Lv 14).
- **Lv 2 → 3:** 200 XP with only two repeatable fish. Expected repeat XP is ~10.7/catch, so
  about **19 catches** with no new species, no new minigame, no new baits (unless bought).
- **Lv 4 → 7:** no new catchable fish at Lv 4, 5, or 6. XP needs are 350 / 357 / 382 and
  average repeat XP is ~17.3 → roughly **21–23 catches per level**, same 5 fish, same two
  minigames (Snap Strike + The Haul) until Starweave Bar at Lv 7.
- **Coralwake** unlocks at Lv 3, but the run never left Millpond because the game only
  *announces* the realm; the player must remember to open Atlas → click Coralwake → Travel.
  Its primary bait (Reef Shrimp) costs 180 coins, and its secondary bait (Glowbug) is Lv 4.
- **Shop at Lv 1** renders all 7 rods (costs up to 32,000) and all 15 baits (costs up to
  6,200) even though most are locked for many levels.

### Total scale for completionists

- XP to Lv 42: **~37,786**.
- First-catch XP from all 96 species (base + discovery): **~22,659**, leaving ~15,100 repeat XP.
- Coin sinks: **~29,450** for all baits + **~58,830** for all rods = **~88,280 coins**
  (plus rod upgrades, cooking/crafting).

---

## Persona 1 — Casual / short attention span

**Likely stop point: Lv 1–2, roughly 3–8 minutes in, after ~5–12 catches.**

**Why they stop**

1. **The first 5 minutes show only two fish and two minigames.** Minnow and Bluegill are the
   only catchable fish at Lv 1–2, so every catch feels identical; the two available minigames
   (ring click and mash) get stale quickly.
2. **The Lv 2 → 3 wall is invisible.** After the Atlas unlock popup, the XP bar only says
   `0 / 200 XP`; nothing says "Lv 3 unlocks Coralwake" or how many catches remain. At ~10 XP
   per catch, 200 XP is a long silent grind with no new toy.
3. **First-catch payoff is thin.** The Lv 1 result has only Sell (no Keep/Release/Postcard)
   and no fanfare beyond a "new species" badge; getting paid 5–10 coins does not yet buy the
   60-coin Red Grub or 180-coin Fiberglass Rod.
4. **A random Lv 1 snag can tangle the line** while the player is still learning to cast;
   hotspots are gone, but snags still interrupt the first casts.
5. **Shop is a wall of future gear** (7 rods, 15 baits, prices up to 32,000) before the
   player has even caught three fish.

**What would keep them**

- Show **"Next unlock: Coralwake Shallows at Lv 3"** directly on the XP bar or under the
  level badge (plus a progress marker), so the next reward is always visible.
- Make Lv 1–3 denser: at least 3–4 catchable species in Millpond from the start (or decouple
  fish availability from the style-unlock level so Dace/Carp/Amberfin can appear before their
  special minigame unlocks, or give Millpond more tap/mash fish).
- Smooth the Lv 2 → 3 requirement (or boost repeat-catch XP / first-time species XP slightly).
- Give a small **level-up coin reward** or a free sample of the new realm's bait when a realm
  unlocks so the first Coralwake trip can actually target its fish.
- Add a clear **Travel** button to the "New realm" level-up card / toast.
- Disable snags at Lv 1 (or until Fishing Spots/Line Tension) and simplify the early shop to
  owned/next rod + current-realm bait instead of the whole catalogue.

---

## Persona 2 — Hardcore / completionist grinder

**Likely stop point: early commit, then after finishing the 96-species / Lv 42 / achievement
list (or at the Lv 4–6 content drought before committing to the long haul).**

**Why they stop**

1. **The early game doesn't respect their time.** Even a grinder has to push through 19
   repeat catches at Lv 2 and ~65+ repeat catches across Lv 4–6 with only two minigames and
   five fish before the game opens up at Lv 7–8. That is the first real quit point.
2. **Manual loop friction for hundreds of catches.** No auto-cast / repeat-cast / auto-sell
   or faster animation option; every catch needs a hold-release, a 3–6s wait, a hook click,
   a minigame, a result choice and a popup dismissal. At high levels they still need ~15k
   repeat XP plus all 12 mythics, rare variants and 88k coins.
3. **Daily rewards don't scale.** Daily goals, Inn Orders and the Derby give fixed early-game
   coins/XP that are negligible at Lv 30+ (a daily goal gives ~80–220 XP against a 1,500+ XP
   level requirement) — they feel like chores with no reward.
4. **Variant / rare hunts have no bad-luck protection.** Shadow variant is ~1% per catch at
   best (Golden ~4%); mythics are ~10% on a deep Spirit cast, but streaks of 30+ casts are
   normal. There is no pity counter or record of dry streaks.
5. **Nothing after the finish line.** Once Lv 42 and all 96 species (plus 21 achievements)
   are done, the only loop left is one scored Derby per day and cosmetic tank roe. The
   endgame modal says "keep fishing forever", but there is no paragon/mastery track,
   prestiged rod, new game+, or permanent record board to chase.
6. **Creel management gets tedious.** 24 slots + Keep/Sell/Release on every catch + cooking
   and crafting recipes with sub-menus; hardcore wants auto-sell / bulk filters.

**What would keep them**

- Add a **quick/auto mode** (remember last choice for results; auto-sell common fish; faster
  fight animation or "resolve" option) as an unlock/accessibility setting.
- Scale **daily goal / order / Derby XP & coins with level or realm** and add a repeatable
  **endgame mastery bar** (e.g., Angler Rank/paragon after Lv 42 with cosmetic/title rewards).
- Add a **pity counter** for mythics/variants (visible "casts since last mythic") or a
  targeted "legend lure" mechanic.
- Offer **multiple Derby attempts** (best score counts) or a practice mode; add lifetime
  records per species/realm (biggest, most variants, perfect runs).
- Keep early walls short so the grind starts after the game has already shown its variety.

---

## Persona 3 — Regular Joe / plays until it feels like a chore

**Likely stop point: Lv 4–6, or around Lv 10–14 when utility unlocks and dailies pile up.**

**Why they stop**

1. **Same Lv 4–6 drought as the others:** three levels in a row with no new fish, no new
   minigame, and 20+ catches per level. Even if they push past Lv 2 → 3 via Coralwake, the
   game stops giving new toys right after unlocking Journal/Lure/Creel.
2. **Unlock cadence becomes uneven.** Popups at Lv 4 (Journal), Lv 5 (Lure), Lv 6 (Creel)
   are utility/inventory features, while new fish/realm/minigame milestones are what feel
   like rewards. Lv 10 gives an **info chip** (weather/time) and Lv 12 gives **Fishing Spots**
   — useful, but they don't feel like a new experience.
3. **Decision fatigue:** every catch asks Sell / Keep / Release, every level introduces a new
   panel/tab/shop section (cooking, crafting, techniques, traps, orders, derby, tank roe),
   and the Journal gains Goals + Inn Orders + Rumor Board + Derby. By Lv 17+ the game can
   feel like a checklist of dailies rather than fishing.
4. **Daily chores:** 2–3 daily goals, 1–2 Inn Orders, a once-a-day Derby, crab pots, tank roe
   and festival calendars all accumulate. Missing a day loses rewards but the rewards are
   small.
5. **Bait/coin friction:** buying the right bait for a new realm (180 / 420 / 800+ coins) is
   a hidden tax before the new fish feel available; if they wander into Coralwake with
   Worm, most catches are off-bait.

**What would keep them**

- Make Lv 4–6 each add **actual fishing variety** (fish or a new minigame), not only panels.
- Add a **"remember my result choice"** setting / auto-sell common; make Keep/Sell/Release
  optional after the first few catches.
- Auto-claim or one-click **Claim All** for daily goals/orders; scale their rewards with
  level; put optional activities behind a "More" menu so the core loop stays calm.
- Label every level unlock with a clear **next step button** (e.g., "Travel", "Try a cast",
  "Open Journal") so utility unlocks don't feel empty.
- Give a small **level-up coin bonus** or bait discount on realm unlock so the new realm's
  bait is affordable on day one.

---

## Priority fixes (shared pain points)

1. **Fix the Lv 1–6 content desert and XP walls** — biggest drop-off for all three personas.
   Options: decouple fish species from style unlock levels so more fish are catchable in
   Millpond/Coralwake early, move Bar/Aim/Tension earlier, and/or lower early XP (especially
   Lv 2→3 and Lv 4–6) / boost repeat-catch XP.
2. **Make realm unlocks actionable** — add a "Travel now" button on the level-up popup/toast,
   and grant/cheapen the new realm's starter bait (or a level-up coin reward).
3. **Show next unlock on the XP bar** — `Next: Coralwake Shallows · Lv 3` removes the silent
   200 XP wall at Lv 2.
4. **Simplify the early shop** — hide or collapse locked rods/baits beyond the next tier and
   current/next realm; don't show 32,000-coin rods at Lv 1.
5. **Reduce repetitive friction** — remember result choice / auto-sell toggle, quick-claim
   dailies, and no Lv 1 snags.
6. **Give the endgame grinder a track and speed** — post-Lv 42 mastery, scaled daily rewards,
   pity counters, and optional quicker catch resolution.
