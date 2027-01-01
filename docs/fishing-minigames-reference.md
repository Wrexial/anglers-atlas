# Fishing Minigames — Reference & Gap Analysis for Angler's Atlas

This is a research/reference pass comparing fishing minigame design across games with what
Angler's Atlas currently does. It is not a code contract; use it to choose which mechanics
or content to borrow next.

Angler's Atlas currently has: 96 species across 12 realms, 9 minigame styles
(Snap Strike / tap, The Haul / mash + strain, Starweave Bar, Harpoon Mark, Line Tension,
Song of the Catch, Line Tug, Current Trace, Legendary Duel), cast-power sweet spot
(underthrow/overthrow), single + double bite hooks, time-of-day + per-realm weather,
two fishing spots with different visuals/odds, hot feeding rings, tangling snags, 7 rods,
15 baits, rod upgrades, craftable bait buffs, daily goals, achievements, realm milestones,
Creel/keep/sell/release, Compendium, Journal, Fish Tank, postcards, cloud sync, and an
endgame celebration.

---

## 1. Games referenced earlier (baseline list)

| Genre | Games | Fishing interaction |
| --- | --- | --- |
| Cozy life / farming sims | Stardew Valley, Animal Crossing (New Horizons), Story of Seasons / Harvest Moon | Cast power + bobber wait + timing/hold release bar; Animal Crossing uses shadow reading and reel timing; Stardew has legendary fish with weather/time conditions |
| Open-world RPGs | The Legend of Zelda: Twilight Princess / Breath of the Wild, Red Dead Redemption 2, Final Fantasy XV | Zelda uses lure/retrieve and bite timing; RDR2 has legendary fish mapped to water bodies; FFXV has tension/reel hold |
| MMOs | World of Warcraft, Final Fantasy XIV | WoW has simple cast/bobber/click; FFXIV has hook + reel tension and special ocean-fishing voyages with time/weather fish |
| Survival / crafting | Minecraft, Terraria, Valheim, Rust | Cast/float/hook, rod tiers and bait; Terraria adds crates/fishing quests; Valheim layers stamina/wind and fish type by water |
| Creature collectors | Pokémon, Temtem | Timing/button taps or chain encounters; fishing rods are progression tools |
| Action-adventure / gacha | Genshin Impact, Assassin's Creed IV: Black Flag / Valhalla | Genshin: cast, bite, hold/reel with moving sweet spot and rod stability; AC uses harpoon/spear and cast/reel |
| Sea / pirate adventures | Sea of Thieves, Skull and Bones | Crew fishing, cast/wait/reel; harpoon and ship-based resource gathering |
| Indie / roguelike / cozy | Dredge, Dave the Diver, Hades, Fields of Mistria | Dredge: trawling and collection; Dave: harpoon/spear + sushi economy; Hades: timed fishing-spot button prompt; Fields: Stardew-style bar minigame |
| Fishing-focused | Russian Fishing 4, Fishing Planet, Ridiculous Fishing, Sega Bass Fishing | Sim rigs (line/rod/reel tension and patience), arcade reeling, shoot-the-fish arcade twist |

---

## 2. Expanded games (not covered in the baseline pass)

| Genre | Games | What is notable about their fishing |
| --- | --- | --- |
| Cozy / life sims | Rune Factory 4/5, Coral Island, Sun Haven, My Time at Portia / Sandrock, Palia, Disney Dreamlight Valley, Cozy Grove, Spiritfarer, Roots of Pacha, Dinkum | Rune Factory/Coral/Sun Haven/Dinkum use Stardew-like bars; Palia adds hotspot bubbles and rod/tension pacing; Dreamlight Valley uses timed button prompts; Spiritfarer uses hold/reel tension; Cozy Grove uses light timing |
| RPG / narrative | Persona 4 Golden, Persona 5 Royal, Fire Emblem: Three Houses, NieR Replicant, Suikoden II, Dark Cloud 2 | Persona has bite-timing/reel minigames tied to bait and locations; Fire Emblem uses timed prompts/gauges; NieR uses hook/reel timing; Suikoden/Dark Cloud add rod/lure collection and fish records |
| MMOs / online RPGs | Guild Wars 2, New World, Lost Ark, Old School RuneScape (Tempoross), The Elder Scrolls Online | GW2/New World add hotspot/tension reeling on top of MMO systems; Lost Ark uses timing prompts as a life skill; OSRS Tempoross turns fishing into a cooperative boss activity; ESO uses light timing/skill checks |
| Survival / exploration | The Long Dark, Don't Starve Together, Far Cry 5/New Dawn/6 | The Long Dark has ice fishing (hole, line, strike window, cold timer); DST has ocean cast/hook/reel; Far Cry uses lightweight cast-and-reel while exploring |
| Indie / social / arcade fishing | Webfishing, Cat Goes Fishing, Cast n Chill, Intergalactic Fishing, A Short Hike | Webfishing is cozy multiplayer social fishing; Cat Goes Fishing/Cast n Chill focus on arcade progression and upgrades; Intergalactic Fishing builds lures/records across alien lakes; A Short Hike uses simple cast/wait/reel as a relaxing side activity |

> Note: several of these games include multiple entries or update-specific variants; the
> interaction descriptions are the common pattern rather than an exact frame-by-frame spec.
>
> **Implementation status:** all 12 candidate mechanics from section 4 have since been
> implemented in Angler's Atlas — lure twitching + readable shadows, deep-cast trawl schools,
> Hoarfrost Cut Ice Hole, seasons + festival tides, 4 Technique stances, Inn Orders + Rumor
> Board, Daily Derby + shared Supabase leaderboard, crab pots, Cook Dishes, and tank nursery
> roe. The comparison table below reflects the state at the time of the original research pass.

---

## 3. Mechanics comparison vs Angler's Atlas

| Mechanic archetype | Reference games | Angler's Atlas status |
| --- | --- | --- |
| Cast power / distance sweet spot | Stardew Valley, Animal Crossing, Genshin Impact, Zelda | **Yes** — charge hold, red under/over zones, cast depth zones |
| Bite timing + hook window | Stardew, Animal Crossing, Pokémon, FFXIV | **Yes** — click/space bite window; double-bite second strike; Keen Hook upgrade |
| Hold/reel tension band | Zelda, FFXV, Guild Wars 2, New World, Palia | **Yes** — Line Tension band; calm buff; Tough Line upgrade |
| Mash + line-strain risk | Pokémon, Dave the Diver-style struggle, arcade reeling | **Yes** — The Haul with red strain meter and thrash phases |
| Moving zone / tracking | Genshin, Palia, Dredge, Coral Island | **Yes** — Starweave Bar, Line Tug, Current Trace |
| Aim / harpoon / spearfishing | Dave the Diver, Assassin's Creed, Ridiculous Fishing | **Yes** — Harpoon Mark |
| Rhythm / prompt sequence | FFXIV, Fire Emblem, Hades (timing prompt) | **Yes** — Song of the Catch with touch buttons |
| Multi-phase boss duel | Big-fish hunts in RPGs/MMOs | **Yes** — Legendary Duel (2–3 phases) |
| Lure action / twitching to attract fish | Zelda, Animal Crossing | **Yes** — tap/SPACE during wait twitches the lure and builds heat |
| Fish shadows / size tells | Animal Crossing, Stardew, Hades | **Yes** — lure shadows scale by tier; rarer fish cast bigger shadows |
| Weather / time / depth / bait conditions | Stardew, Animal Crossing, FFXIV, RDR2 | **Yes** — time-of-day, weather, depth, bait, spots, best-time preference |
| Hotspots / bubbles / feeding rings | Genshin, Palia, New World, FFXIV | **Yes** — feeding rings boost rare odds and bite speed |
| Traps / pots / nets / trawling | Stardew crab pots, Terraria, Dredge trawling, FFXIV ocean fishing | **Yes** — crab pots (Creel tab) + deep-cast trawl schools |
| Ice fishing / special environment variant | The Long Dark, Animal Crossing winter | **Yes** — Hoarfrost third spot “Cut Ice Hole” (fast bites, 18s freeze) |
| Tournaments / timed festivals | Animal Crossing Fishing Tourney, Stardew derby-style events, arcade fishing | **Yes** — 60s Daily Derby with shared async leaderboard |
| NPC requests / cooking / recipes from fish | Dave the Diver, Stardew, Disney Dreamlight Valley | **Yes** — daily Inn Orders + Cook Dishes in Tackle Shop |
| Aquarium / collection / museum | Animal Crossing, Stardew fish pond | **Yes** — Fish Tank (up to 6 species, decorations) + Compendium |
| Fish pond / breeding / passive growth | Stardew fish ponds | **Yes** — tank breeds nursery roe each day cycle to collect |
| Co-op / social fishing | Sea of Thieves, Webfishing, Stardew co-op, OSRS Tempoross | **Partial** — async shared Daily Derby leaderboard (no live co-op) |
| Arcade score chase / upgrades | Ridiculous Fishing, Sega Bass Fishing, Cast n Chill | **Partial** — rod tiers and mods, no arcade score/combo mode |
| Environmental hazards / line snapping | Angler's Atlas original | **Yes** — snags/tangle, strain/tension snap, weather difficulty |
| Collection/journal/achievements | Nearly all modern fishing games | **Yes** — Compendium, Journal, goals, achievements, postcards, log |

---

## 4. Biggest gaps / candidate next mechanics for Angler's Atlas

Ordered roughly by fit with the existing cozy, single-player, Pixi/vanilla architecture:

1. **Lure action (cast + twitch/retrieve)** — Zelda/Animal Crossing pattern. Add a short
   post-cast "work the lure" phase: tap to twitch, draw nearby fish silhouettes toward the
   bobber, with each species liking a cadence. Fits existing cast/bobber visuals and sprites.
2. **Readable fish shadows / size tells** — Animal Crossing-style shadows that pass under the
   bobber before biting; rare fish cast larger shadows or glow subtly. Pairs naturally with
   current silhouettes and hotspots.
3. **Timed fishing tournament / festival** — Animal Crossing Fishing Tourney / arcade score
   attack. A 3-minute contest on a random realm with bonus-size fish, a score target, and a
   trophy/rod upgrade reward. Reuses hooks, minigames, and daily-goal reward plumbing.
4. **NPC/kitchen requests or a Rumor Board** — Dave the Diver/Stardew/Dreamlight pattern.
   A board of daily/weekly fish orders ("2 Pristine Carp from the Deep") that consume Creel
   fish or award gear/cosmetics; also gives legendary fish a rumor/map hint instead of
   revealing every condition in the Compendium.
5. **Passive traps / crab pots / nets** — Stardew/Terraria/ Dredge. Place pots at a spot,
   return after a time skip or rest to collect fish/crab; adds a quiet management loop and a
   reason to use the rest/time system.
6. **Ice fishing variant for Hoarfrost Reach** — The Long Dark/Animal Crossing winter. A
   dedicated hole-chopping + shortened strike window + cold timer; can be a third spot or
   event variant rather than a full new realm.
7. **Trawling / multi-catch deep cast** — Dredge/FFXIV ocean fishing. A rare deep-water cast
   starts a "school" minigame with multiple fish at once and a capacity/risk tradeoff.
8. **Co-op / async tournaments** — Sea of Thieves/Webfishing pattern. Cross-device ghost
   scores or a shared daily big-fish leaderboard through the existing Supabase project.
9. **Fish pond / breeding in the tank** — Stardew fish ponds. Tank occupants could generate
   small coin/roe rewards or a daily favourite fish buff.
10. **Cooking/recipes from fish** — Dave the Diver/Dreamlight. Use Creel fish + coins to
    cook temporary buffs (e.g., wider bite window, calmer fish, extra XP) to complement the
    existing rod mods and crafted bait buffs.
11. **Season/calendar events** — Stardew/Animal Crossing real-date fish migrations and rare
    seasonal visitors; already have `todayKey()` and quest scheduling primitives.
12. **Rod/lure playstyle skills** — Genshin rod stability / Stardew tackle. Add two or three
    "technique" toggles (steady reel, snap hook, drift cast) as side-grade loadouts rather
    than only numeric upgrades.

> All 12 items above are implemented in the current build. The next logical step would be
> true real-time co-op / shared trips or expanded seasonal events.

---

## 5. Bottom line

Angler's Atlas already covers most core minigame archetypes: cast power, bite timing,
tension, mash/strain, tracking, rhythm, aiming, and multi-phase boss fights, plus weather,
spots, hotspots, hazards, collection and progression. Its largest missing reference-game
mechanics are **active lure presentation / shadow reading**, **tournaments/festivals**,
**traps/ponds/complementary management loops**, **NPC orders/recipes**, **ice fishing or
other environment variants**, and **co-op/social leaderboards**.
