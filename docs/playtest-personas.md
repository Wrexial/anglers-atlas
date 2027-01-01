# Playtest Report — Three Player Personas (Round 2)

Re-run on the post-fix build (commit `cd8c0ea`): early pacing, one unlock per level through
Lv 42, Mastery ranks past 42, next-unlock HUD hint, actionable realm unlocks, comfort
settings, scaled rewards, pity counters, claim-all, and trimmed shop.

## How this was tested

- **Automated new-player run (same protocol as Round 1):** fresh browser profile, dismissed the
  welcome card, cast at shallow power (`0.22`) with the starting Earthworm bait, waited real
  bite timers, hooked manually (including double bites), won fights instantly via the
  automation hook, clicked **Sell** on every result card, and dismissed level-up popups.
  35 catches were played.
- **Guided follow-up:** followed the new Lv 3 Coralwake unlock via **World Atlas → Travel**,
  using the automatically granted Reef Shrimp bait, then played 10 more real-timer catches.
- **Progression data audit:** catchable species, minigame style fallbacks, XP curve, XP
  totals, reward scaling, mastery needs, variant odds/pity, and coin sinks.
- **UI/flow inspection:** Lv 1 HUD, next-unlock hint, Lv 1 shop, Lv 2/3/4 level-up popups,
  Travel shortcut, starter bait grant, Journal settings at Lv 5.

---

## Round 1 vs Round 2 — identical 35-catch new-player run

| Metric | Round 1 | Round 2 |
| --- | --- | --- |
| Catches played | 35 | 35 |
| Time (instant fight wins) | 183.2s (~5.2s/catch) | 219.5s (~6.3s/catch; bite RNG) |
| Level reached | Lv 3 (209 / 270) | **Lv 4 (223 / 280)** |
| Level-up timings | Catch 4 → Lv 2, Catch 16 → Lv 3 | Catch 5 → Lv 2, Catch 6 → Lv 3, **Catch 16 → Lv 4** |
| Species discovered | **2 / 96** (minnow, bluegill) | **4 / 96** (minnow, bluegill, dace, amberfin) |
| Coins earned | 284 | **627** (including 225 level-up coins) |
| Fish catchable at Lv 1–2 | 2 | **5 at Lv 1, 6 at Lv 2** |
| Fish catchable at Lv 4–6 | 5 total | **12 / 13 / 13** |
| Level-up rewards | None | **+50 / +75 / +100 coins**, starter bait at Lv 3 |
| Lv 1 shop | 7 rods, 15 baits | **2 rods, 2 baits** + "more unlock" notes |
| Lv 1 snags | Possible | **0** (snags start at Lv 3) |
| Next unlock visible | No | **Yes** (`Next Lv 2: World Atlas`, etc.) |
| Realm unlock action | Atlas only | **Travel now button + free Reef Shrimp** |

### Baseline run detail

- Species visits: Pond Minnow 15, Bluegill Bully 18, Reedwhisker Dace 1, Amberfin Roach 1.
- Minigames: Tap 17, Mash 18 (all six levels still fall back to basics until Lv 7).
- Tangles/cast failures: **0 / 0**.
- First result card (Lv 1): XP 92, 11 coins, **Sell only** — Keep/Release/Postcard/Remember
  remain hidden until Creel (Lv 6) / Journal (Lv 4).
- Level-up popups:
  - Lv 2: `World Atlas` + **50 coins**
  - Lv 3: `New realm: Coralwake Shallows` + **Starter bait: Reef Shrimp** + **Travel now** + **75 coins**;
    bait auto-switched to Reef Shrimp.
  - Lv 4: `Angler's Journal + daily goals` + **100 coins**
- Next-unlock labels observed: `Next Lv 2: World Atlas` → `Next Lv 3: Coralwake Shallows` →
  `Next Lv 4: Angler's Journal + daily goals` → `Next Lv 5: Lure twitching...` →
  `Next Lv 6: Creel, Keep/Release & Postcards`.

### Guided Coralwake probe

- After Lv 4, opened Atlas → selected Coralwake → **Travel** button worked; arrived in Coralwake
  with Reef Shrimp already owned/equipped.
- 10 real-timer catches with Reef Shrimp: **Dart 8, Wrasse 1, Goby 1** (3 new species,
  compendium 4 → 7), levelled to **Lv 5 (311 XP)**.
- Minigames: Tap 9, Mash 1. Next unlock shown: `Next Lv 6: Creel, Keep/Release & Postcards`.
- Snags: 0 tangles; 4 snags active once Lv ≥ 3.

---

## Progression data audit (current build)

- **XP curve:** Lv 1–6 = `140 / 160 / 220 / 280 / 320 / 350`; from Lv 7
  `floor(270 + 10·level^1.35)` (Lv 7 408, Lv 8 435, Lv 20 840, Lv 30 1,256, Lv 39 1,675, Lv 42 1,823).
- **Total XP to Lv 42:** **37,557** (down from 37,786).
- **First-catch XP across all 96 species:** **22,659** raw base + 80 discovery
  (~25,458 at average quality), leaving **~12,100 repeat XP** (down from ~15,100).
- **Coin sinks:** **88,280** total (baits 29,450 + rods 58,830); level-up rewards add
  22,550 coins across Lv 2–42, plus realm milestones 9,000 and scaled dailies.
- **Catchable species by level:** Lv 1 = 5, Lv 2 = 6, Lv 3 = 11, Lv 4 = 12, Lv 5–6 = 13,
  Lv 7 = 14, Lv 8 = 20, Lv 9 = 21, Lv 10 = 22.
- **Played minigame pool by level:** Lv 1–6 = Tap + Mash only (locked styles fall back to
  basics); Lv 7 adds Bar, Lv 9 Aim, Lv 11 Tension, Lv 13 Rhythm, Lv 14 Duel, Lv 16 Tug, Lv 19 Trace.
- **Daily/reward scaling:** `1 + 5% × (level − 1)` — Lv 30 = 2.45× (goal 294c/196 XP,
  order 466c/257 XP, derby 735c/392 XP estimated; nursery roe 72c/18 XP per egg).
- **Derby:** up to **3 scored runs/day**, best score submitted to the shared leaderboard.
- **Mastery past Lv 42:** need `500 + 280 × rank` (rank 1 780, rank 2 1,060, rank 5 1,900).
- **Pity:** Mythic drought counter raises tier-4 odds by up to 3× at 100 non-mythic catches;
  Shadow drought counter raises Shadow weight by up to 3× at 200 non-Shadow catches.
  Base variant odds with Bamboo Rod: Normal 92.46%, Iridescent 3.22%, Golden 2.81%,
  Albino 1.11%, Shadow **0.40%** (max-pity Shadow ~1.20%).
- **Unlock schedule:** still exactly one shown unlock per level from Lv 2 to Lv 42 (41 total).

---

## Persona 1 — Casual / short attention span

**Updated likely stop point: Lv 4–5, roughly 4–8 minutes in (about 35–50 catches, or ~8–11
minutes with real minigames).**

**What improved**

- Lv 1 has **5 catchable species** instead of 2; the baseline shallow-cast run still discovered
  4 species (Dace/Amberfin appeared as rare off-depth catches).
- The silent Lv 2 → 3 wall is gone: the XP bar always names the next unlock, and Lv 3 arrives
  on catch 6 in this run thanks to new-species XP.
- Lv 3 unlock is now **actionable**: free Reef Shrimp, auto-equipped bait, and a **Travel now**
  button. The Coralwake probe immediately caught 3 new species and reached Lv 5.
- **+50/+75/+100 coin** level rewards make early shop purchases feel reachable; shop at Lv 1
  no longer shows 7 rods and 15 baits.
- **No Lv 1 snags**, so the first casts cannot tangle.

**What still stops them**

1. **Only Tap and Mash for the first six levels.** More species are catchable, but every one
   still plays as basics until Starweave Bar at Lv 7 — 35–60 repeats of the same two inputs.
2. **Lv 1 result card is still sell-only** and lacks the postcard/remember-choice payoff; first
   catches pay 6–15 coins, so the 60-coin Red Grub is a few catches away, not immediate.
3. **Lv 2 → 7 is still a long wait for a third minigame** unless the player self-motivates with
   Atlas/Journal/Creel.

**Best next lever:** move one early style unlock (e.g. Starweave Bar to Lv 4–5) or let some
Lv 1–6 fish use an early simplified Bar/Aim variant so the played minigame pool grows before Lv 7.

---

## Persona 2 — Hardcore / completionist grinder

**Updated likely stop point: after finishing the 96-species / Lv 42 / achievement list; early
game is no longer the main quit point.**

**What improved**

- Lv 4–6 now offers 12–13 catchable species across two realms, and Lv 7–8 jumps to 14–20.
- Daily/quest/order/derby rewards scale to **2.45× at Lv 30**; nursery roe scales with level.
- **Mastery ranks** exist past Lv 42, and the HUD swaps to `Mastery N · xp / need XP`.
- **Comfort settings**: remember result choice, auto-sell repeated Commons, Quick Fishing
  (−35% bite wait), and **Claim all ready** for daily goals.
- **3 Derby runs/day**, best score counts; **pity counters** visible in the Journal Log and
  actually improve Mythic/Shadow odds.
- Starter bait is free for every newly unlocked realm, removing a hidden coin tax on progress.
- Level-up coins (22,550 total) + milestones trim the 88,280 coin sink.

**What still stops them**

1. **Manual loop friction remains** for hundreds of catches: Quick Fishing shortens waits but
   fights/results still need input; auto-sell only skips *repeated* catches, and there are no
   bulk Creel/crafting/selling filters.
2. **Pity is narrow:** only Mythic and Shadow have drought protection; Golden (2.81%) and
   Albino (1.11%) have none, and Shadow base odds are only 0.40% (~1.2% at max pity).
3. **Mastery has no rewards** beyond the bar and toast — no titles, cosmetics, rods, or
   visible lifetime rank; endgame still rests mainly on 3 Derby runs and completion records.
4. **Long-tail repeat XP is still ~12,100** after first catches, though down from ~15,100.

**Best next lever:** give Mastery ranks small cosmetic/title rewards (and maybe permanent luck
or coin bonuses) and add a bulk-creel action; extend pity to Golden/Albino or show a
"next variant" milestone.

---

## Persona 3 — Regular Joe / plays until it feels like a chore

**Updated likely stop point: Lv 5–7 (minigame repetition) or Lv 10–17 (optional-system sprawl).**

**What improved**

- The old **Lv 4–6 content drought is gone**: every level adds species (12 / 13 / 13), and
  Lv 3 already opens a second realm with 5 catchable fish and a free primary bait.
- Unlock cadence remains strictly one item per level; the HUD says exactly what is next, so
  utility unlocks no longer feel like a surprise panel dump.
- Travel is one click from the Lv 3 popup; the shop only shows owned/next rod and unlocked
  baits (2 rods + 2 baits at Lv 1, with clear "more unlock" notes).
- Decision fatigue is lower: Settings at Lv 4 offers repeat-catch preference, auto-sell
  Commons and Quick Fishing; **Claim all ready** batches daily rewards; snags wait until Lv 3.
- New realms grant their primary bait for free (e.g. Reef Shrimp at Lv 3 instead of 180 coins).

**What still stops them**

1. **Lv 4–6 adds panels, not new minigames:** Journal, Lure, Creel — then Bar only at Lv 7.
   The species variety is real, but the moment-to-moment fight still repeats Tap/Mash.
2. **Optional systems still pile up from Lv 17 onward:** goals (2–3), Inn Orders, Derby
   (3 runs), crab pots, nursery roe, seasons/festivals, cooking, crafting, techniques, rumor
   board — all visible, with no "hide optional activities" or compact mode.
3. **Secondary realm bait remains a coin gate** (Glowbug 420c, etc.), and off-bait catches in
   a new realm still feel diluted.

**Best next lever:** add an "Optional" / compact toggle for later systems and move one new
minigame to Lv 4–6; consider discounting a realm's secondary bait for a few casts after unlock.

---

## Shared priority fixes after Round 2

1. **Early minigame variety** — Lv 1–6 still plays only Tap/Mash; unlock one more style earlier
   or vary early fish mechanics.
2. **Mastery rewards** — give post-42 ranks a tangible title/cosmetic/permanent bonus.
3. **Pity coverage** — extend to Golden/Albino or add a visible variant-milestone track.
4. **Bulk creel / optional-system controls** — bulk sell/cook/craft, and a way to declutter
   Journal/Daily checklist for players who want a calmer loop.
5. **Secondary bait access** — cheap/free sample of a new realm's secondary bait on unlock, or
   a short discount window.

---

## Stop-point summary

| Persona | Round 1 stop point | Round 2 stop point |
| --- | --- | --- |
| Casual | Lv 1–2 (~3–8 min, 5–12 catches) | **Lv 4–5 (~4–11 min, 35–50 catches)** |
| Hardcore | Lv 4–6 drought / endgame | **After full completion (96 species / Lv 42)** |
| Regular Joe | Lv 4–6 drought / Lv 10–14 sprawl | **Lv 5–7 repetition / Lv 10–17 sprawl** |

The biggest drop-off has shifted from "nothing new to catch" to "same two minigames until
Lv 7" and "optional systems stack up later" — both narrower, later problems than Round 1.
