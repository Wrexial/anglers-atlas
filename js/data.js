/* ============================================================
   ANGLER'S ATLAS — data.js
   Realms, baits, rods, and 96 fish across 12 worlds.
   ============================================================ */
(function () {
  'use strict';

  const MAX_LEVEL = 42;

  const TIERS = [
    { id: 'common',    name: 'Common',    color: '#a9bccf', weight: 56, offset: 0, glow: 0x9fb3c8 },
    { id: 'uncommon',  name: 'Uncommon',  color: '#5fe08a', weight: 27, offset: 0, glow: 0x5fe08a },
    { id: 'rare',      name: 'Rare',      color: '#4aa8ff', weight: 12, offset: 1, glow: 0x4aa8ff },
    { id: 'legendary', name: 'Legendary', color: '#ffc24a', weight: 0.5, offset: 4, glow: 0xffc24a },
    { id: 'mythic',    name: 'Mythic',    color: '#ff5fd2', weight: 0.3, offset: 7, glow: 0xff5fd2 }
  ];

  // Minigame styles. level = angler level required for the style to appear.
  const STYLES = {
    tap:     { id: 'tap',     name: 'Snap Strike',    level: 1,  blurb: 'Click when the shrinking ring meets the core.' },
    mash:    { id: 'mash',    name: 'The Haul',       level: 1,  blurb: 'Mash to haul it in — stop when it thrashes, or the red line-strain bar fills and snaps.' },
    bar:     { id: 'bar',     name: 'Starweave Bar',  level: 7,  blurb: 'Keep the fish inside your glowing zone.' },
    aim:     { id: 'aim',     name: 'Harpoon Mark',   level: 9,  blurb: 'Aim and tap/click the darting fish for clean strikes. Three misses and it bolsters.' },
    tension: { id: 'tension', name: 'Line Tension',   level: 11,  blurb: 'Hold to reel inside the green band. Snap and it is gone.' },
    rhythm:  { id: 'rhythm',  name: 'Song of the Catch', level: 13, blurb: 'Tap the matching button (or press ← / → / SPACE) as the ring closes on the core.' },
    duel:    { id: 'duel',    name: 'Legendary Duel', level: 14, blurb: 'Several trials in a row. Only for legends.' },
    tug:     { id: 'tug',     name: 'Line Tug',       level: 16, blurb: 'Move left/right to keep the fish inside the centre zone as it pulls.' },
    trace:   { id: 'trace',   name: 'Current Trace',  level: 19, blurb: 'Ride the glowing bead along the living current.' }
  };

  const RODS = [
    { id: 'bamboo',    name: 'Bamboo Rod',    cost: 0,    level: 1,  ease: 0,    quality: 0,    luck: 0,    desc: 'A stick, some string, and stubborn hope.' },
    { id: 'fiber',     name: 'Fiberglass Rod', cost: 180,  level: 1,  ease: 0.25, quality: 0.15, luck: 0.15, desc: 'Forgiving bend. Good for learning the rhythm of a fight.' },
    { id: 'runewood',  name: 'Runewood Rod',  cost: 750,  level: 18, ease: 0.5,  quality: 0.3,  luck: 0.35, desc: 'Carved with patient runes that calm a thrashing line.' },
    { id: 'abyssal',   name: 'Abyssal Rod',   cost: 2400, level: 28, ease: 0.8,  quality: 0.45, luck: 0.6,  desc: 'Pressure-forged in the deep. Bends without breaking.' },
    { id: 'celestial', name: 'Celestial Rod', cost: 7500, level: 36, ease: 1.1,  quality: 0.6,  luck: 1.0,  desc: 'Strung with starlight. Fish seem to want to be caught by it.' },
    { id: 'aeon',      name: 'Aeon Rod',      cost: 16000, level: 40, ease: 1.35, quality: 0.75, luck: 1.25, desc: 'Woven from moments that never happened. The fish practically jump on deck.' },
    { id: 'dreamweaver', name: 'Dreamweaver Rod', cost: 32000, level: 42, ease: 1.55, quality: 0.9, luck: 1.5, desc: 'Braided from patience and possibility. The line knows where the fish will be before you do.' }
  ];

  const BAITS = [
    { id: 'worm',   name: 'Earthworm',   cost: 0,    level: 1,  color: '#c98a5a', desc: 'Wriggly, reliable, beloved by pond fish. Home of the millpond.' },
    { id: 'grub',   name: 'Red Grub',    cost: 60,   level: 1,  color: '#e0605a', desc: 'Fat and juicy. Predators and pond lunkers love it.' },
    { id: 'shrimp', name: 'Reef Shrimp', cost: 180,  level: 3,  color: '#ff9e7a', desc: 'The coral shallows cannot resist a fresh shrimp.' },
    { id: 'mud',    name: 'Mire Leech',  cost: 90,   level: 8,  color: '#9a7a52', desc: 'A wriggling leech from the marsh mud. Brackwater fish cannot say no.' },
    { id: 'glow',   name: 'Glowbug',     cost: 420,  level: 4,  color: '#7ff0d0', desc: 'Bioluminescent. Draws out deep, strange things everywhere.' },
    { id: 'ember',  name: 'Cinderfly',   cost: 800,  level: 15, color: '#ff9a3c', desc: 'Hatches in lava vents. Smells faintly of sulfur.' },
    { id: 'spore',  name: 'Glowcap Spore', cost: 1000, level: 22, color: '#c8ff8a', desc: 'Luminous puffball dust. Lights up the cavern lake.' },
    { id: 'frost',  name: 'Frostmite',   cost: 1200, level: 24, color: '#a8e8ff', desc: 'A snowflake with legs. Chills the water around it.' },
    { id: 'petal',  name: 'Moonpetal',   cost: 1700, level: 26, color: '#ffc8f0', desc: 'Petal of a flower that only blooms in the Whisperwood fen.' },
    { id: 'storm',  name: 'Stormmoth',   cost: 2300, level: 30, color: '#ffe37a', desc: 'Pollen crackles with static between the clouds.' },
    { id: 'oil',    name: 'Oil Beetle',  cost: 2800, level: 34, color: '#ffb347', desc: 'Crunchy, greasy, and irresistible to anything with gears in its blood.' },
    { id: 'soul',   name: 'Soul Mote',   cost: 3200, level: 38, color: '#8ef0ff', desc: 'A memory of warmth. The dead river accepts it.' },
    { id: 'star',   name: 'Star-Crumb',  cost: 4500, level: 39, color: '#ffe066', desc: 'A crumb from a collapsing star. Things from beyond come for it.' },
    { id: 'dream',  name: 'Dreamsilk',   cost: 6200, level: 41, color: '#b9a8ff', desc: 'Spun from a sleeper\'s last thought.' },
    { id: 'spirit', name: 'Spirit Bait', cost: 5000, level: 14, color: '#ffd700', desc: 'Rare and radiant. Calls out to the mythic fish of every world.' }
  ];

  const REALMS = [
    {
      id: 'millpond', name: 'Mossbank Millpond', tag: 'Temperate Freshwater', level: 1, motif: 'pond',
      baits: ['worm', 'grub'],
      desc: 'A slow green pond behind an old mill. Lily pads, warm dusk, and the oldest carp in the valley.',
      lore: "The mill shut its wheel three generations ago, and the pond has been quietly taking the place back ever since. Herons fish here, but the old millers swore the pond keeps its own ledger — one fish for every angler who ever cast a line, and one more waiting for the next.",
      pal: { skyA: '#2c3a5c', skyB: '#f2a862', waterA: '#4d7d86', waterB: '#2c5560', waterC: '#0e2a34', accent: '#ffd58a', glow: '#ffe9b0', far: '#263a42', near: '#17282a' },
      weather: { type: 'drift', area: 'all', colors: ['#ffe9a8', '#d6ffb0', '#ffe0c8'], count: 26 }
    },
    {
      id: 'coralwake', name: 'Coralwake Shallows', tag: 'Sunlit Reef', level: 3, motif: 'coral',
      baits: ['shrimp', 'glow'],
      desc: 'Warm turquoise water over a reef that hums with life. Something bright is always moving.',
      lore: "The reef was never meant to be this loud. Parrotfish crackle through the coral like a market at noon, and somewhere below, the coral itself has begun to grow in the shape of something sleeping. The locals do not fish the far edge after dusk.",
      pal: { skyA: '#1462b8', skyB: '#a8ecff', waterA: '#3fd0d8', waterB: '#1a8fb0', waterC: '#082f4f', accent: '#ffd0a8', glow: '#ff9ad1', far: '#1a5a7a', near: '#0d3346' },
      weather: { type: 'rise', area: 'water', colors: ['#d6fbff', '#ffd0f0', '#ffffff'], count: 30 }
    },
    {
      id: 'brackwater', name: 'Brackwater Marsh', tag: 'Tidal Estuary', level: 8, motif: 'marsh',
      baits: ['mud', 'glow'],
      desc: 'Where the river meets the sea in a tangle of roots and mist. Things here breathe mud and patience.',
      lore: "Twice a day the tide pushes the sea into the marsh and pulls the marsh back out to sea, and nobody agrees on which direction is home. Willow-light hangs over the channels where the water forgets to move. Patient anglers leave a little bait on the bank for whatever is doing the luring.",
      pal: { skyA: '#1f3438', skyB: '#c8bd8e', waterA: '#4d7e62', waterB: '#2b5044', waterC: '#0d1f1a', accent: '#e0f2a8', glow: '#c8ffd4', far: '#263b34', near: '#12211c' },
      weather: { type: 'drift', area: 'all', colors: ['#e0f2a8', '#c8ffd4', '#fff6d8'], count: 28 }
    },
    {
      id: 'emberfall', name: 'Emberfall Caldera', tag: 'Volcanic Rift', level: 15, motif: 'volcano',
      baits: ['ember', 'grub'],
      desc: 'A caldera lake lit from below by slow fire. The water is warm enough to breathe.',
      lore: "The caldera lake is fed by a vent that has never once gone cold. Fish here are born in ash and tempered in mineral water, and their scales hold heat long after they leave the water. The old surveyors measured the lake's depth twice and got two different answers; the second team did not come back up.",
      pal: { skyA: '#180912', skyB: '#7a2418', waterA: '#8a2a14', waterB: '#3a1010', waterC: '#14060a', accent: '#ffb347', glow: '#ff6a2a', far: '#240a0c', near: '#100608' },
      weather: { type: 'rise', area: 'all', colors: ['#ffb347', '#ff5a2a', '#ffe9a8'], count: 40 }
    },
    {
      id: 'mycelium', name: 'Mycelium Deeps', tag: 'Fungal Cavern', level: 22, motif: 'cave',
      baits: ['spore', 'glow'],
      desc: 'A cavern lake lit by a forest of glowing mushrooms. Every drip echoes twice.',
      lore: "No map of the caverns agrees with another, because the caves are still growing. The lakes are lit by fungi that bloom when they hear footsteps, and the water is so clear you can read by it. Something at the bottom has been organising the spores into patterns; the patterns spell words if you float long enough.",
      pal: { skyA: '#070b16', skyB: '#1a2a3e', waterA: '#2b5f6e', waterB: '#132c3c', waterC: '#040a12', accent: '#8affd0', glow: '#c88aff', far: '#141d2e', near: '#080d16' },
      weather: { type: 'drift', area: 'all', colors: ['#8affd0', '#c88aff', '#ffe9a8'], count: 36 }
    },
    {
      id: 'hoarfrost', name: 'Hoarfrost Reach', tag: 'Glacial Fjord', level: 24, motif: 'ice',
      baits: ['frost', 'glow'],
      desc: 'A fjord of blue glass beneath dancing auroras. Sound travels strangely far here.',
      lore: "The glacier calved a fjord so deep its bottom has never seen summer. Sound carries strangely across the blue water — a dropped hook can be heard stirring silt two hundred metres down. The old whalers said the aurora was the ice remembering the sky, and that the fish came up to listen.",
      pal: { skyA: '#0f2a4a', skyB: '#7fd0e8', waterA: '#3a86b0', waterB: '#1a4a70', waterC: '#071a2e', accent: '#bff6ff', glow: '#8effc8', far: '#25506e', near: '#10283a' },
      weather: { type: 'fall', area: 'all', colors: ['#ffffff', '#bff6ff', '#d9e8ff'], count: 46 }
    },
    {
      id: 'whisperwood', name: 'Whisperwood Fen', tag: 'Enchanted Wetland', level: 26, motif: 'fey',
      baits: ['petal', 'glow'],
      desc: 'A fen where the trees lean in to listen. Fireflies spell things when nobody is watching.',
      lore: "The fen is older than the language used to name it, and it listens. Reeds lean toward anyone who speaks a secret, and the fireflies rearrange themselves into constellations that are almost familiar. Do not follow a lantern that blinks twice; it is not a lantern.",
      pal: { skyA: '#1a1436', skyB: '#7a4a8a', waterA: '#2a5a5a', waterB: '#1a3a44', waterC: '#08161e', accent: '#ffd6f5', glow: '#8effd0', far: '#1e2a3a', near: '#0c181a' },
      weather: { type: 'drift', area: 'all', colors: ['#d6ffb0', '#ffd6f5', '#8effd0'], count: 34 }
    },
    {
      id: 'skyward', name: 'Skyward Reach', tag: 'Sea of Clouds', level: 30, motif: 'sky',
      baits: ['storm', 'glow'],
      desc: 'Above the last mountain lies a sea made of clouds. It has tides. And teeth.',
      lore: "Above the last mountain the clouds thicken into something with tides, and an old order of navigators charted islands that drift from season to season. The water there is cloud-melt, and the fish that live in it have learned to prefer the view. Every generation a storm gets lost in the Reach and comes out the other side with a new name.",
      pal: { skyA: '#1a5a9a', skyB: '#ffd9a8', waterA: '#8ad4ee', waterB: '#3a8ab8', waterC: '#16385a', accent: '#ffe37a', glow: '#ffffff', far: '#2a5a7a', near: '#173350' },
      weather: { type: 'drift', area: 'all', colors: ['#ffffff', '#ffe9a8', '#bfe8ff'], count: 22 }
    },
    {
      id: 'foundry', name: 'Clockwork Foundry', tag: 'Flooded Machine-Works', level: 34, motif: 'clockwork',
      baits: ['oil', 'glow'],
      desc: 'A brass foundry built over a flooded machine-works. The water tastes of iron and lightning.',
      lore: "The foundry was built to drain the valley, then to power it, then — after the flood — to keep its own machines dry. Now the waterline sits at the third-floor windows and the gears turn beneath the surface in a rhythm the locals set their clocks by. Somewhere in the flooded works the original Prime Mover still ticks, and the fish have grown used to the sound.",
      pal: { skyA: '#161018', skyB: '#7a3f24', waterA: '#3a5a68', waterB: '#1d3442', waterC: '#081018', accent: '#ffd166', glow: '#ff9a3c', far: '#2a1c16', near: '#120d0b' },
      weather: { type: 'rise', area: 'all', colors: ['#ffb347', '#ffd166', '#8af0ff'], count: 36 }
    },
    {
      id: 'styx', name: 'The Styx', tag: 'Mythic Underworld', level: 38, motif: 'underworld',
      baits: ['soul', 'glow'],
      desc: 'The river beneath the world. It runs slow, and it remembers. Cold light on black water.',
      lore: "The river beneath the world runs slow and cold and remembers everything that has ever been dropped into it. There is no current to speak of, only intent. Those who fish here long enough begin to recognise familiar shapes moving in the dark — and learn that a catch is only a loan.",
      pal: { skyA: '#08060f', skyB: '#3a2a5a', waterA: '#2a3a6a', waterB: '#141a3a', waterC: '#04050c', accent: '#8ef0ff', glow: '#b6a8ff', far: '#141228', near: '#07070e' },
      weather: { type: 'rise', area: 'all', colors: ['#8ef0ff', '#b6a8ff', '#d9f6ff'], count: 30 }
    },
    {
      id: 'astral', name: 'Astral Expanse', tag: 'The Outer Dark', level: 39, motif: 'space',
      baits: ['star', 'glow'],
      desc: 'Open space, if space had a waterline. Nebulae drift like weather fronts. Something huge is dreaming in the dark.',
      lore: "Beyond the last air there is a sea the old astronomers argued about for centuries before one of them accidentally hooked a constellation. Star-light water drifts between the wrecks of dead planets, and the things that swim in it are older than the light they reflect. The constellations move, here. Some of them bite.",
      pal: { skyA: '#05050f', skyB: '#261a5c', waterA: '#2a2a6e', waterB: '#12123a', waterC: '#02020c', accent: '#ffe066', glow: '#ff9ae6', far: '#0e0e2a', near: '#05050e' },
      weather: { type: 'drift', area: 'all', colors: ['#ffffff', '#ffe066', '#b6a8ff', '#ff9ae6'], count: 50 }
    },
    {
      id: 'dreamlock', name: 'The Dreamlock', tag: 'Beyond Waking', level: 41, motif: 'dream',
      baits: ['dream', 'soul'],
      desc: 'The last water. It reflects a sky that has not happened yet. The fish here know your name.',
      lore: "The last water is not on any map because it is not in any place. It reflects a sky that has not happened yet, and the fish in it remember being caught before they are landed. Anglers who reach the Dreamlock report the same thing: the water knows your name, and it has been waiting to be asked.",
      pal: { skyA: '#22103a', skyB: '#f0a8c8', waterA: '#6a5ad0', waterB: '#3a2a8a', waterC: '#100a26', accent: '#ffe8ff', glow: '#8effd0', far: '#281c58', near: '#130d2c' },
      weather: { type: 'drift', area: 'all', colors: ['#ffe8ff', '#8effd0', '#ffd166'], count: 40 }
    }
  ];

  function S(id, name, realm, tier, style, depth, bait, smin, smax, value, xp, shape, pal, feats, desc) {
    return { id, name, realm, tier, style, depth, bait, smin, smax, value, xp, shape, pal, feats, desc };
  }

  const SPECIES = [
    /* ---------------- 1. Mossbank Millpond ---------------- */
    S('minnow', 'Pond Minnow', 'millpond', 0, 'tap', 'shallow', 'worm', 8, 18, 6, 9, 'fish',
      ['#3f6b4a', '#7fb069', '#d8e2a3', '#f2c14e'], ['scales', 'spots'],
      'A quick silver-green flicker below the lily pads. The first fish of every angler.'),
    S('bluegill', 'Bluegill Bully', 'millpond', 0, 'mash', 'shallow', 'grub', 14, 30, 11, 11, 'fish',
      ['#1e3a63', '#3f7fc1', '#ffd08a', '#ff8a3c'], ['stripes', 'spinyFin'],
      'Territorial and stubborn. It thrashes like it has something to prove.'),
    S('dace', 'Reedwhisker Dace', 'millpond', 1, 'bar', 'mid', 'worm', 18, 40, 22, 16, 'fish',
      ['#4a5a2a', '#8a9a3c', '#e6e2a8', '#c99700'], ['barbels', 'stripes'],
      'A whiskered scout that hugs the reed beds and watches the open water nervously.'),
    S('carp', 'Copper Carp', 'millpond', 1, 'tension', 'mid', 'grub', 35, 80, 58, 24, 'fish',
      ['#5b2f14', '#b06a2c', '#f0c27b', '#ffdd99'], ['scales', 'barbels'],
      'A heavy bottom-feeder plated in river-worn copper. Old millers swear they recognise individuals.'),
    S('pickerel', 'Mossback Pickerel', 'millpond', 2, 'rhythm', 'deep', 'grub', 45, 100, 210, 60, 'longfish',
      ['#16301f', '#2f5c34', '#9ec27a', '#ffd23c'], ['spots', 'teeth', 'spinyFin', 'moss'],
      'An ambush predator with moss growing along its spine. It moves in time with the water.'),
    S('grandfather', 'Driftwood Grandfather', 'millpond', 3, 'duel', 'deep', 'worm', 110, 190, 1100, 260, 'fish',
      ['#3b2a18', '#6d5230', '#c9b27c', '#8fd16a'], ['moss', 'barbels', 'crown', 'runes', 'scales'],
      'An ancient carp older than the mill itself. Roots trail from its fins like a borrowed forest.'),
    S('moonveil', 'Moonveil Serpent', 'millpond', 4, 'duel', 'deep', 'spirit', 220, 420, 4200, 420, 'serpent',
      ['#1a1f4a', '#3a3f8a', '#b9c8ff', '#8ef0ff'], ['glow', 'scales', 'horns', 'wings', 'runes', 'stars'],
      'It only surfaces when the pond reflects a sky that is not there.'),
    S('amberfin', 'Amberfin Roach', 'millpond', 1, 'aim', 'mid', 'worm', 20, 46, 28, 18, 'fish',
      ['#5a3a1f', '#c98b3a', '#ffe0a8', '#7fc8b0'], ['scales', 'stripes', 'finCrest'],
      'A bronze-backed roach that leaps for hovering insects. The millpond\'s favourite fair-weather acrobat.'),

    /* ---------------- 2. Coralwake Shallows ---------------- */
    S('dart', 'Clown Dart', 'coralwake', 0, 'tap', 'shallow', 'shrimp', 6, 15, 9, 10, 'fish',
      ['#a8320f', '#f26a1f', '#fff6e8', '#ffd23c'], ['stripes', 'finCrest'],
      'A tiny reef acrobat that darts for cover at the first ripple.'),
    S('wrasse', 'Parrotbeak Wrasse', 'coralwake', 0, 'mash', 'shallow', 'glow', 20, 48, 18, 14, 'fish',
      ['#0b4a4a', '#17a598', '#ff9ad1', '#f4f7a1'], ['scales', 'spinyFin'],
      'Crunches coral with a beak as bright as its temper.'),
    S('goby', 'Lantern Goby', 'coralwake', 1, 'tap', 'mid', 'shrimp', 8, 20, 28, 18, 'fish',
      ['#122033', '#28425e', '#f5d07a', '#8ef0ff'], ['lure', 'glow', 'spots'],
      'Carries its own lantern through the blue gloom.'),
    S('ray', 'Glasswing Ray', 'coralwake', 1, 'bar', 'mid', 'glow', 40, 100, 74, 26, 'ray',
      ['#0f3a44', '#2f8f9e', '#d6fbff', '#ffb3e6'], ['glow', 'wings', 'spots'],
      'Translucent wings that scatter sunlight into little rainbows.'),
    S('barracuda', 'Razorfin Barracuda', 'coralwake', 2, 'tension', 'deep', 'glow', 60, 150, 260, 70, 'longfish',
      ['#26323b', '#7b919c', '#e6f5fb', '#ffd23c'], ['teeth', 'stripes', 'spinyFin'],
      'A silver torpedo with a mouth full of needles and no sense of humour.'),
    S('leviathan', 'Coral Queen Leviathan', 'coralwake', 3, 'duel', 'deep', 'shrimp', 180, 420, 1300, 280, 'serpent',
      ['#5a1040', '#c2328a', '#ffd0e6', '#ffd23c'], ['crown', 'scales', 'spinyFin', 'glow', 'runes'],
      'The reef\'s crowned sovereign, draped in living coral and older than the tide charts.'),
    S('idol', 'Abyssal Idol', 'coralwake', 4, 'duel', 'deep', 'spirit', 260, 520, 5200, 460, 'jelly',
      ['#120a2e', '#3c2a7a', '#c9b3ff', '#7bffdf'], ['glow', 'tentacles', 'runes', 'crown', 'stars'],
      'A sunken god-idol that turned out to be breathing.'),
    S('squidlet', 'Reef Squidlet', 'coralwake', 1, 'tension', 'mid', 'shrimp', 18, 40, 84, 30, 'squid',
      ['#123a4a', '#2f9aa8', '#ffe0c8', '#ff8ad0'], ['tentacles', 'spots', 'glow'],
      'A pocket-sized squid that flashes coral colours when it thinks nobody is looking.'),

    /* ---------------- Brackwater Marsh ---------------- */
    S('mudminnow', 'Mire Minnow', 'brackwater', 0, 'tap', 'shallow', 'mud', 6, 14, 12, 12, 'fish',
      ['#2a3a2a', '#5a7a4a', '#d0e0a0', '#ffd166'], ['scales', 'spots'],
      'Skims the muddy surface in nervous silver-green ripples.'),
    S('mudskipper', 'Mudskipper Bully', 'brackwater', 0, 'mash', 'shallow', 'glow', 12, 28, 18, 14, 'fish',
      ['#3a3a20', '#7a7a3a', '#e0d090', '#ff8a3c'], ['finCrest', 'spots', 'barbels'],
      'Walks on its fins when the water gets boring. Bites anything that moves.'),
    S('gar', 'Brackwater Gar', 'brackwater', 1, 'bar', 'mid', 'mud', 45, 110, 48, 24, 'longfish',
      ['#1e3a2e', '#3f7a5a', '#c8e8b0', '#ffd23c'], ['teeth', 'spots', 'spinyFin'],
      'A patient ambush hunter that hangs motionless among the reeds.'),
    S('mudcrab', 'Snapping Mudcrab', 'brackwater', 1, 'aim', 'mid', 'glow', 15, 35, 60, 28, 'crab',
      ['#3a2a1e', '#8a5a3a', '#e0b080', '#ffd166'], ['spikes', 'glow'],
      'Pinches first and asks questions never.'),
    S('bogserpent', 'Bog Constrictor', 'brackwater', 2, 'tension', 'deep', 'glow', 120, 260, 240, 70, 'serpent',
      ['#1a2e1e', '#3f6a3a', '#b8e08a', '#c8ff8a'], ['scales', 'stripes', 'moss', 'glow', 'teeth'],
      'The marsh\'s oldest knot. It uncoils only for the patient.'),
    S('mireking', 'The Mirefather', 'brackwater', 3, 'tug', 'deep', 'mud', 180, 360, 1250, 270, 'fish',
      ['#2a2418', '#5a4a2a', '#c8a86a', '#b8ff8a'], ['barbels', 'moss', 'crown', 'runes', 'glow', 'scales'],
      'A catfish as old as the tide line, wearing the whole marsh like a crown.'),
    S('willowisp', 'Will-o\'-the-Mire', 'brackwater', 4, 'duel', 'deep', 'spirit', 230, 460, 4600, 440, 'jelly',
      ['#0f1e18', '#2a4a3a', '#c8ffd8', '#ffe066'], ['ghost', 'glow', 'tentacles', 'stars', 'crown', 'runes'],
      'A lantern-light that lures anglers off the path. It is fishing for you.'),
    S('archer', 'Tidepool Archerfish', 'brackwater', 1, 'aim', 'mid', 'mud', 20, 44, 64, 26, 'fish',
      ['#2a3a2a', '#7a8a4a', '#e8f0c0', '#ffb347'], ['stripes', 'spinyFin', 'spots'],
      'Spits a neat bead of water at passing insects, then waits for them to fall. A patient trickster of the tidepools.'),

    /* ---------------- 3. Emberfall Caldera ---------------- */
    S('cinderfry', 'Cinder Fry', 'emberfall', 0, 'tap', 'shallow', 'ember', 6, 16, 22, 16, 'fish',
      ['#2a1410', '#7a2a12', '#ffb347', '#ffe066'], ['magma', 'glow'],
      'A living ember that hatches in cooling lava and drifts upward on the heat.'),
    S('slagperch', 'Slagbelly Perch', 'emberfall', 0, 'mash', 'shallow', 'grub', 16, 40, 32, 20, 'fish',
      ['#2b1b22', '#6e2f33', '#ff7a45', '#ffd23c'], ['magma', 'stripes', 'spinyFin'],
      'Its belly glows like a furnace grate. It has never once been cold.'),
    S('asheneel', 'Ashen Eel', 'emberfall', 1, 'tension', 'mid', 'ember', 50, 130, 90, 34, 'eel',
      ['#221a1a', '#5a4a45', '#ff9a3c', '#ffe9a8'], ['magma', 'spikes'],
      'Sinuous and soot-scaled, it swims through molten seams without flinching.'),
    S('emberray', 'Emberwing Ray', 'emberfall', 1, 'bar', 'mid', 'grub', 45, 110, 110, 38, 'ray',
      ['#3a0d0d', '#a52a1a', '#ffb26b', '#fff0a8'], ['flame', 'wings', 'glow'],
      'Its wings fray into open flame when it is startled.'),
    S('obsidian', 'Obsidian Oracle', 'emberfall', 2, 'trace', 'deep', 'grub', 22, 50, 300, 80, 'fish',
      ['#120e1c', '#2e2340', '#a78bfa', '#ff9f43'], ['crystals', 'runes', 'glow', 'horns'],
      'Reads futures in its mirrored scales. Asks a riddle in return.'),
    S('pyrelord', 'Pyreborn Salamander', 'emberfall', 3, 'duel', 'deep', 'ember', 130, 260, 1600, 300, 'serpent',
      ['#3a0a0a', '#c22a1a', '#ffcf6b', '#fff6c8'], ['flame', 'horns', 'crown', 'runes', 'scales'],
      'Born in the heart of the caldera. It grants one ember to whoever manages to best it.'),
    S('unquenched', 'The Unquenched', 'emberfall', 4, 'duel', 'deep', 'spirit', 240, 480, 5600, 480, 'serpent',
      ['#1a0508', '#6b0f1a', '#ff5a1f', '#ffe9a8'], ['flame', 'horns', 'runes', 'stars', 'crown', 'magma', 'teeth'],
      'A furnace with fins. Scholars believe the caldera is just its open mouth.'),
    S('ashbell', 'Ashbell Jelly', 'emberfall', 1, 'bar', 'mid', 'ember', 26, 58, 120, 40, 'jelly',
      ['#2a1418', '#8a3a3a', '#ffd0a8', '#ff7a3c'], ['glow', 'tentacles', 'magma'],
      'Glows like a cooling coal beside the lava vents. Its trailing tendrils ring softly in the heat.'),

    /* ---------------- Mycelium Deeps ---------------- */
    S('sporefry', 'Sporefry', 'mycelium', 0, 'tap', 'shallow', 'spore', 5, 12, 38, 20, 'fish',
      ['#1a2a3a', '#2a7a6a', '#c8ffe0', '#c88aff'], ['glow', 'spots'],
      'A drifting spore that decided to grow fins.'),
    S('capcrawler', 'Glowcap Snailfish', 'mycelium', 0, 'mash', 'shallow', 'glow', 14, 34, 44, 22, 'fish',
      ['#2a1a3a', '#6a3a8a', '#e0c8ff', '#8affd0'], ['scales', 'spinyFin', 'glow'],
      'Wears a cap of luminous fungus like a tiny hat.'),
    S('caveeel', 'Pale Cave Eel', 'mycelium', 1, 'tension', 'mid', 'spore', 50, 120, 120, 40, 'eel',
      ['#1a2430', '#4a6a8a', '#d0e8ff', '#8affd0'], ['ghost', 'glow', 'teeth'],
      'Eyeless, patient, and very aware of your line.'),
    S('salamander', 'Gloom Salamander', 'mycelium', 1, 'bar', 'mid', 'glow', 22, 52, 135, 44, 'fish',
      ['#2a2a3a', '#5a6a9a', '#c8d8ff', '#c88aff'], ['crystals', 'glow', 'runes'],
      'Its crystal spine refracts lantern light into small constellations.'),
    S('mycolord', 'The Spore-Crowned', 'mycelium', 2, 'rhythm', 'deep', 'glow', 110, 240, 420, 95, 'serpent',
      ['#12231c', '#2e5a3a', '#c8ff9a', '#c88aff'], ['glow', 'moss', 'crown', 'runes', 'spots'],
      'The colony\'s voice. It hums in a key your teeth can feel.'),
    S('mother', 'The Mycelium Mother', 'mycelium', 3, 'tug', 'deep', 'spore', 300, 600, 2200, 360, 'jelly',
      ['#0e1a16', '#2a4a3e', '#c8ffd8', '#ffe066'], ['tentacles', 'glow', 'crown', 'stars', 'runes', 'moss'],
      'A single organism the size of a lake, wearing a mushroom forest as a lure.'),
    S('hollow', 'The Hollow Choir', 'mycelium', 4, 'duel', 'deep', 'spirit', 220, 480, 6500, 540, 'squid',
      ['#0a0c18', '#262a4a', '#c8c8ff', '#8affd0'], ['tentacles', 'glow', 'runes', 'stars', 'teeth', 'crown'],
      'Every drip in the cavern is one of its voices. Listen closely and you will hear your own.'),
    S('sporewing', 'Sporewing Ray', 'mycelium', 1, 'aim', 'mid', 'spore', 30, 70, 140, 46, 'ray',
      ['#162a3a', '#3a7a8a', '#d8ffe8', '#c88aff'], ['wings', 'spots', 'glow'],
      'Its wings are dusted with luminous spores. When it glides past, the water glitters behind it.'),

    /* ---------------- 4. Hoarfrost Reach ---------------- */
    S('icefry', 'Frostmite Smelt', 'hoarfrost', 0, 'tap', 'shallow', 'frost', 7, 18, 34, 20, 'fish',
      ['#0f3a5c', '#4aa8d8', '#e8fbff', '#b9a8ff'], ['icicles', 'scales'],
      'Tiny, translucent, and colder than the water it swims in.'),
    S('snowgill', 'Snowgill Char', 'hoarfrost', 0, 'mash', 'shallow', 'glow', 18, 45, 46, 24, 'fish',
      ['#402a4a', '#8a5a9a', '#ffd6ec', '#8ef0ff'], ['stripes', 'glow', 'spots'],
      'Rose-gold spots shimmer across its snow-pale flank.'),
    S('glasspike', 'Glass Pike', 'hoarfrost', 1, 'tension', 'mid', 'frost', 45, 110, 130, 42, 'longfish',
      ['#0d2a33', '#2f7f8f', '#d9fbff', '#ffffff'], ['teeth', 'icicles', 'transparent', 'spinyFin'],
      'So clear you can watch your bait vanish inside it.'),
    S('pike_eel', 'Permafrost Eel', 'hoarfrost', 1, 'bar', 'mid', 'glow', 60, 140, 150, 46, 'eel',
      ['#16304a', '#357a9c', '#bfe9ff', '#7bffdf'], ['icicles', 'glow', 'scales'],
      'Hibernates for centuries between heartbeats.'),
    S('narwhal', 'Aurora Narwhal', 'hoarfrost', 2, 'rhythm', 'deep', 'glow', 180, 360, 380, 95, 'whale',
      ['#102a4a', '#2f6fa8', '#b8f2ff', '#7bffc8'], ['horns', 'glow', 'stars', 'runes'],
      'Its spiral horn hums with the colours of the aurora.'),
    S('winterwyrm', 'Hoarfrost Wyrm', 'hoarfrost', 3, 'duel', 'deep', 'frost', 200, 420, 1900, 330, 'serpent',
      ['#0a2238', '#3f8fc9', '#e9fdff', '#b9a8ff'], ['icicles', 'horns', 'wings', 'crown', 'runes', 'scales'],
      'The glacier\'s patient tyrant, frozen mid-pounce and still waiting.'),
    S('zeroth', 'The Zeroth', 'hoarfrost', 4, 'duel', 'deep', 'spirit', 280, 560, 6200, 520, 'whale',
      ['#020a16', '#0f3a5c', '#bff6ff', '#ffffff'], ['stars', 'glow', 'crown', 'crystals', 'runes'],
      'A fragment of the first winter, still travelling toward the end of time.'),
    S('rimecrab', 'Rimeback Crab', 'hoarfrost', 1, 'aim', 'mid', 'frost', 16, 42, 155, 48, 'crab',
      ['#123048', '#3a88b0', '#e8fbff', '#b9a8ff'], ['icicles', 'spikes', 'glow'],
      'Its frost-rimed shell clicks like breaking ice as it sidles across the shallows.'),

    /* ---------------- 5. Whisperwood Fen ---------------- */
    S('dewfry', 'Dewfry Spryte', 'whisperwood', 0, 'tap', 'shallow', 'petal', 5, 13, 40, 22, 'fish',
      ['#1f3a4a', '#5fd6a8', '#e8ffe8', '#ffd6f5'], ['wings', 'glow', 'spots'],
      'A fish-shaped dewdrop with wings far too small to explain flight.'),
    S('bogcrawler', 'Bogcrawler Catfish', 'whisperwood', 0, 'mash', 'shallow', 'glow', 25, 60, 52, 26, 'fish',
      ['#2a2418', '#5d5230', '#c9c07a', '#b6ff6a'], ['barbels', 'moss', 'spots', 'scales'],
      'Mutters to itself in the muddy dark. It is not talking to you.'),
    S('prismfin', 'Prismfin Sprite', 'whisperwood', 1, 'bar', 'mid', 'petal', 10, 26, 150, 46, 'fish',
      ['#3a1a5a', '#8a4fd0', '#ffd0ff', '#7bffdf'], ['glow', 'stars', 'wings', 'spots'],
      'Schools scatter like a burst of stained glass when startled.'),
    S('lindwurm', 'Lilypad Lindwurm', 'whisperwood', 1, 'tension', 'mid', 'glow', 50, 120, 170, 50, 'eel',
      ['#1a3a24', '#3f8a4f', '#d9ffb0', '#ff9ae6'], ['moss', 'finCrest', 'glow', 'scales'],
      'Wears a crown of lily pads and guards the fen\'s deepest root.'),
    S('mothray', 'Moonpetal Mothray', 'whisperwood', 2, 'trace', 'deep', 'glow', 55, 130, 420, 100, 'ray',
      ['#1a1235', '#5a4fa0', '#e6dcff', '#ffe066'], ['wings', 'glow', 'stars', 'spots'],
      'Pollen drips from its wings and grants strange, quiet dreams.'),
    S('stagfish', 'The Antlered Stagfish', 'whisperwood', 3, 'duel', 'deep', 'petal', 150, 300, 2300, 360, 'fish',
      ['#1f2a18', '#56803f', '#e6ffb8', '#ffcf4a'], ['horns', 'moss', 'glow', 'runes', 'scales'],
      'The forest\'s keeper, crowned in branching antlers and drifting lanterns.'),
    S('whisper', 'SHE-WHO-WHISPERS', 'whisperwood', 4, 'duel', 'deep', 'spirit', 300, 600, 7200, 560, 'jelly',
      ['#0c1018', '#2a3a4a', '#b6ffdf', '#ff8ae6'], ['tentacles', 'glow', 'runes', 'stars', 'crown'],
      'Every reed is one of her fingers. The fen dreams her dreams.'),
    S('fensquid', 'Fenlight Squid', 'whisperwood', 1, 'rhythm', 'mid', 'petal', 24, 55, 160, 48, 'squid',
      ['#1d2a2a', '#4a8a7a', '#e0ffe8', '#ffc8f0'], ['tentacles', 'glow', 'stars'],
      'A drifting lantern of the reeds. Its arms pulse in time with the fireflies.'),

    /* ---------------- 6. Skyward Reach ---------------- */
    S('zephyr', 'Zephyr Minnow', 'skyward', 0, 'tap', 'shallow', 'storm', 6, 16, 55, 26, 'fish',
      ['#25406b', '#4f9fdb', '#eaf8ff', '#ffe37a'], ['wings', 'glow'],
      'Rides thermals in spiralling schools that look like slow smoke.'),
    S('drizzle', 'Drizzle Marlin', 'skyward', 0, 'mash', 'shallow', 'glow', 20, 50, 66, 30, 'longfish',
      ['#1a2a4a', '#3f7fc1', '#d6f0ff', '#ffd23c'], ['spinyFin', 'stripes', 'glow'],
      'The first cloud to develop teeth.'),
    S('kitefin', 'Kitefin Glider', 'skyward', 1, 'bar', 'mid', 'storm', 30, 70, 190, 54, 'fish',
      ['#213a2a', '#4aa86a', '#e8ffd0', '#ffd6f5'], ['wings', 'finCrest', 'spots', 'glow'],
      'Glides between floating islands on wings made of condensed vapour.'),
    S('thunderhead', 'Thunderhead Coelacanth', 'skyward', 1, 'tension', 'mid', 'glow', 80, 170, 210, 58, 'fish',
      ['#152030', '#37506b', '#b9d6e8', '#ffe066'], ['scales', 'runes', 'glow', 'spinyFin'],
      'Old as the sky. Its scales hold a map of every storm that ever broke.'),
    S('stormcoil', 'Stormcoil Serpent', 'skyward', 2, 'rhythm', 'deep', 'glow', 120, 260, 480, 110, 'serpent',
      ['#0d1a33', '#3a6fc1', '#eaf6ff', '#ffe95a'], ['glow', 'horns', 'spinyFin', 'runes'],
      'A bolt of lightning that learned to swim and decided it liked it.'),
    S('shepherd', 'The Tempest Shepherd', 'skyward', 3, 'duel', 'deep', 'storm', 350, 700, 2700, 400, 'whale',
      ['#12233a', '#3f78a8', '#d6f0ff', '#ffd23c'], ['wings', 'glow', 'horns', 'crown', 'runes', 'stars'],
      'A sky-whale that herds storms like sheep across the ceiling of the world.'),
    S('heaven', 'The Unblinking Eye', 'skyward', 4, 'duel', 'deep', 'spirit', 300, 650, 8200, 600, 'ray',
      ['#1a1025', '#5a2a7a', '#ffd9a8', '#ffe066'], ['wings', 'glow', 'runes', 'crown', 'stars', 'teeth'],
      'An eye in the ceiling of the sky. When it blinks, thunder.'),
    S('skyclaw', 'Skyclaw Drifter', 'skyward', 1, 'aim', 'mid', 'storm', 18, 40, 210, 56, 'crab',
      ['#1a3a5a', '#5a9ac8', '#eaf8ff', '#ffe37a'], ['wings', 'glow', 'spikes'],
      'Drifts on papery wing-fins between the cloud banks, snapping at anything that glints.'),

    /* ---------------- Clockwork Foundry ---------------- */
    S('rivet', 'Rivet Minnow', 'foundry', 0, 'tap', 'shallow', 'oil', 6, 15, 70, 30, 'fish',
      ['#2a2a2e', '#6a6a72', '#d8d8e0', '#ffb347'], ['scales', 'spots', 'runes'],
      'A bolt with ambitions. Schools around the warm outflow pipes.'),
    S('pipefish', 'Pipefish Prowler', 'foundry', 0, 'mash', 'shallow', 'glow', 18, 42, 80, 34, 'longfish',
      ['#2a3036', '#5a7a8a', '#c8e0e8', '#ffb347'], ['stripes', 'spinyFin', 'glow'],
      'Slips through the outflow pipes and steals whatever the machines drop.'),
    S('ironjaw', 'Ironjaw Gar', 'foundry', 1, 'tension', 'mid', 'oil', 60, 140, 210, 56, 'longfish',
      ['#24262c', '#4a5a6a', '#c8d0d8', '#ff8a3c'], ['teeth', 'spikes', 'runes', 'spinyFin'],
      'Its scales ring like struck plate when it thrashes.'),
    S('clockray', 'Clockwork Ray', 'foundry', 1, 'aim', 'mid', 'glow', 40, 95, 240, 60, 'ray',
      ['#2a2018', '#8a6a3a', '#ffe0a8', '#8af0ff'], ['runes', 'stars', 'glow', 'wings'],
      'A brass-and-glass ray that ticks when it turns.'),
    S('coil', 'Coilback Serpent', 'foundry', 2, 'rhythm', 'deep', 'glow', 110, 240, 560, 120, 'serpent',
      ['#1a1c24', '#3a4a6a', '#c8d8ff', '#ffd166'], ['scales', 'runes', 'glow', 'spinyFin', 'horns'],
      'Every scale is a spring; every spring is wound tight.'),
    S('engine', 'The Brass Leviathan', 'foundry', 3, 'tug', 'deep', 'oil', 320, 640, 3100, 420, 'whale',
      ['#241c14', '#6a4a2a', '#e0c088', '#ffb347'], ['runes', 'crown', 'glow', 'scales', 'horns', 'stars'],
      'The foundry\'s first machine, grown too fond of the water to ever stop swimming.'),
    S('prime', 'THE PRIME MOVER', 'foundry', 4, 'duel', 'deep', 'spirit', 260, 560, 9000, 680, 'serpent',
      ['#12100c', '#3a3020', '#ffe8b0', '#8af0ff'], ['runes', 'glow', 'stars', 'crown', 'teeth', 'horns', 'scales'],
      'It turns the gears of the world. Catch it and everything stops for one perfect second.'),
    S('boilercrab', 'Boiler Crab', 'foundry', 1, 'bar', 'mid', 'glow', 20, 44, 230, 58, 'crab',
      ['#2a2018', '#8a5a2a', '#ffe0a8', '#ff9a3c'], ['spikes', 'runes', 'glow'],
      'A brass-shelled crab that rides the warm outflow and ticks like a cooling engine.'),

    /* ---------------- 7. The Styx ---------------- */
    S('shade', 'Pale Shade', 'styx', 0, 'tap', 'shallow', 'soul', 10, 24, 70, 32, 'fish',
      ['#1a2430', '#4a6a80', '#d9ecff', '#8ef0ff'], ['ghost', 'glow'],
      'Not quite a fish. Not quite finished being anything.'),
    S('bonegill', 'Bonegill Marrowfish', 'styx', 0, 'mash', 'shallow', 'glow', 25, 60, 84, 34, 'fish',
      ['#2a2420', '#8a7a6a', '#f0e6d0', '#ff6a5a'], ['teeth', 'spikes', 'ghost', 'runes'],
      'Swims in its own skeleton. A little art project of the river.'),
    S('styxeel', 'Styx Eel', 'styx', 1, 'tension', 'mid', 'soul', 70, 160, 240, 62, 'eel',
      ['#12101c', '#3a2a5a', '#b9a8ff', '#5fffd0'], ['glow', 'spots', 'spikes', 'runes'],
      'Coils around the memory of the dead and holds it very tight.'),
    S('pennyfish', 'Charon\'s Pennyfish', 'styx', 1, 'bar', 'mid', 'glow', 20, 50, 280, 66, 'fish',
      ['#3a2a10', '#a07a2a', '#ffe9a8', '#5fffd0'], ['scales', 'runes', 'glow', 'crown'],
      'It pays its own way. Do not ask where the pennies come from.'),
    S('triune', 'Triune Lamprey', 'styx', 2, 'trace', 'deep', 'glow', 90, 200, 560, 120, 'eel',
      ['#0f1420', '#3a3a5a', '#ff8a5a', '#ffe066'], ['teeth', 'horns', 'ghost', 'glow'],
      'Three heads, one hunger, endless river.'),
    S('ferryman', 'The Ferryman', 'styx', 3, 'duel', 'deep', 'soul', 190, 380, 3200, 440, 'fish',
      ['#0c0c14', '#33304a', '#c9c0e8', '#ffd23c'], ['ghost', 'horns', 'runes', 'crown', 'scales', 'glow'],
      'He collects fares at the end of every line. He is, technically, employed.'),
    S('ouroboros', 'OUROBOROS', 'styx', 4, 'duel', 'deep', 'spirit', 400, 999, 9500, 650, 'serpent',
      ['#05060c', '#25203f', '#b6ffdf', '#ff8ae6'], ['scales', 'runes', 'glow', 'crown', 'stars', 'teeth'],
      'A ring of scale that eats its own tail and calls it a living.'),
    S('wisp', 'Soul Wisp', 'styx', 1, 'tap', 'mid', 'glow', 15, 35, 250, 60, 'jelly',
      ['#14121e', '#3a3a6a', '#d8d0ff', '#5fffd0'], ['ghost', 'glow', 'tentacles', 'stars'],
      'A cluster of pale lights that follows the ferry lanterns home.'),

    /* ---------------- 8. Astral Expanse ---------------- */
    S('mote', 'Stardust Mote', 'astral', 0, 'tap', 'shallow', 'star', 2, 8, 90, 36, 'comet',
      ['#1a1a4a', '#4a4ac1', '#eaf0ff', '#ffe066'], ['stars', 'glow'],
      'A fish only visible at the edge of your vision.'),
    S('meteor', 'Meteor Roach', 'astral', 0, 'mash', 'shallow', 'glow', 15, 40, 104, 38, 'fish',
      ['#2a2030', '#7a5a6a', '#ffd6a8', '#ff7a5a'], ['magma', 'stars', 'scales'],
      'Leaves a small, fish-shaped crater wherever it feeds.'),
    S('nebulawing', 'Nebulawing Angelfish', 'astral', 1, 'bar', 'mid', 'star', 30, 70, 320, 72, 'fish',
      ['#18123a', '#6a3fb0', '#ffd9ff', '#7bffdf'], ['wings', 'glow', 'stars', 'spots'],
      'Its fins hold a nursery of newborn stars.'),
    S('cometjaw', 'Cometjaw Hunter', 'astral', 1, 'tension', 'mid', 'glow', 60, 140, 350, 76, 'longfish',
      ['#0f1a2a', '#3a6fa8', '#eafaff', '#ffe95a'], ['teeth', 'stars', 'glow', 'spinyFin'],
      'Hunts by outrunning light and biting it on the way past.'),
    S('voidray', 'Void Manta', 'astral', 2, 'trace', 'deep', 'glow', 200, 420, 760, 150, 'ray',
      ['#050510', '#1a1a4a', '#b9a8ff', '#7bffdf'], ['wings', 'stars', 'glow', 'teeth'],
      'A hole in space shaped like a hunting animal.'),
    S('constellation', 'The Constellation', 'astral', 3, 'duel', 'deep', 'star', 600, 1200, 4300, 520, 'whale',
      ['#0a1230', '#2a4a8a', '#d6eaff', '#ffe066'], ['stars', 'glow', 'runes', 'crown', 'wings'],
      'Star-charts are just its old x-rays.'),
    S('singularity', 'THE SINGULARITY', 'astral', 4, 'duel', 'deep', 'spirit', 450, 900, 11000, 720, 'serpent',
      ['#000000', '#14142e', '#c9b3ff', '#ff5fd2'], ['stars', 'glow', 'runes', 'teeth', 'crown', 'tentacles'],
      'Everything you have ever caught is inside it somewhere.'),
    S('starsquid', 'Stardust Squid', 'astral', 1, 'aim', 'mid', 'star', 12, 28, 340, 75, 'squid',
      ['#14143a', '#5a4ac8', '#f0e8ff', '#ff9ae6'], ['tentacles', 'glow', 'stars'],
      'Its bell holds a slow constellation. Looking too long makes your line feel heavier.'),

    /* ---------------- 9. The Dreamlock ---------------- */
    S('sleeper', 'Sleeper Minnow', 'dreamlock', 0, 'tap', 'shallow', 'dream', 5, 15, 110, 40, 'fish',
      ['#2a1a4a', '#7a4fd0', '#ffe8ff', '#7bffdf'], ['glow', 'spots'],
      'You have caught this one before, in a dream.'),
    S('nightmare', 'Nightmare Koi', 'dreamlock', 0, 'mash', 'shallow', 'soul', 20, 50, 130, 42, 'fish',
      ['#3a0a1a', '#8a1a3a', '#ffb0c1', '#ffd23c'], ['stripes', 'teeth', 'glow'],
      'A koi with too many eyes if you count properly.'),
    S('lullaby', 'Lullaby Eel', 'dreamlock', 1, 'tension', 'mid', 'dream', 60, 140, 380, 82, 'eel',
      ['#1a2a4a', '#4a7fc1', '#d6f0ff', '#ffd6f5'], ['glow', 'ghost', 'finCrest'],
      'Singing along will put you to sleep. That is the point.'),
    S('paradox', 'Paradox Carp', 'dreamlock', 1, 'bar', 'mid', 'soul', 30, 70, 430, 88, 'fish',
      ['#1f2a2a', '#4a8a8a', '#d0fff8', '#ffe066'], ['scales', 'runes', 'glow', 'crown'],
      'Caught and uncaught at the same time until you look at it.'),
    S('fractal', 'Fractal Coelacanth', 'dreamlock', 2, 'trace', 'deep', 'soul', 120, 260, 900, 170, 'fish',
      ['#0e1a2a', '#2f6fa8', '#b6ffdf', '#ff8ae6'], ['scales', 'runes', 'glow', 'stars'],
      'Zoom in on its scales and you find the whole fish again.'),
    S('dreamer', 'The Dreamer Below', 'dreamlock', 3, 'duel', 'deep', 'dream', 280, 560, 5600, 600, 'squid',
      ['#0a0a1a', '#2a2a5a', '#c9c0ff', '#7bffdf'], ['tentacles', 'glow', 'runes', 'crown', 'stars'],
      'It is dreaming you. Be polite.'),
    S('waking', 'THE WAKING', 'dreamlock', 4, 'duel', 'deep', 'spirit', 500, 1200, 14000, 800, 'serpent',
      ['#101018', '#3a3a6a', '#ffffff', '#ffd23c'], ['scales', 'glow', 'runes', 'crown', 'stars', 'wings', 'teeth'],
      'The last fish. Catch it and the compendium closes its eyes.'),
    S('reverie', 'Reverie Ray', 'dreamlock', 1, 'tug', 'mid', 'dream', 40, 90, 480, 92, 'ray',
      ['#2a1a4a', '#6a5ad0', '#ffe8ff', '#8effd0'], ['wings', 'glow', 'stars', 'runes'],
      'It swims through the shape of a half-remembered afternoon.')
  ];

  const DEPTHS = [
    { id: 'shallow', name: 'Shallows', hint: 'short cast' },
    { id: 'mid', name: 'Midwater', hint: 'medium cast' },
    { id: 'deep', name: 'The Deep', hint: 'long cast' }
  ];

  const QUALITIES = [
    { name: 'Worn',     mult: 0.75, color: '#8a94a6' },
    { name: 'Sturdy',   mult: 1.0,  color: '#c9d4e0' },
    { name: 'Fine',     mult: 1.35, color: '#6fd3ff' },
    { name: 'Pristine', mult: 1.9,  color: '#b69cff' },
    { name: 'Flawless', mult: 2.8,  color: '#ffd166' }
  ];

  const VARIANTS = [
    { id: 'normal',     name: '',           mult: 1, color: '#c9d4e0' },
    { id: 'iridescent', name: 'Iridescent', mult: 2, color: '#7bffdf' },
    { id: 'golden',     name: 'Golden',     mult: 4, color: '#ffd166' },
    { id: 'albino',     name: 'Albino',     mult: 3, color: '#ffffff' },
    { id: 'shadow',     name: 'Shadow',     mult: 6, color: '#b06cff' }
  ];

  const SHAPE_WEIGHT_K = {
    fish: 2.2e-5, longfish: 1.2e-5, eel: 2.5e-5, ray: 3.0e-5, jelly: 1.2e-5,
    squid: 1.6e-5, serpent: 3.5e-5, whale: 4.5e-5, comet: 8.0e-6, crab: 2.8e-5
  };

  const REALM_BY_ID = {};
  REALMS.forEach((r, i) => { r.index = i; REALM_BY_ID[r.id] = r; });
  const SPECIES_BY_ID = {};
  const SPECIES_BY_REALM = {};
  SPECIES.forEach((s) => {
    SPECIES_BY_ID[s.id] = s;
    (SPECIES_BY_REALM[s.realm] = SPECIES_BY_REALM[s.realm] || []).push(s);
  });

  function minLevelOf(sp) {
    const realm = REALM_BY_ID[sp.realm];
    // Availability is gated by realm/tier only: locked minigame styles fall back
    // to the baseline techniques until unlocked, so early waters stay varied.
    return Math.min(MAX_LEVEL, realm.level + TIERS[sp.tier].offset);
  }

  // Early levels (1–4) are deliberately slower; from Lv 5 the curve is smooth
  // and leans gentler than the old endgame so every level can carry one unlock
  // without making the late game a grind.
  const XP_EARLY = { 1: 140, 2: 160, 3: 220, 4: 280, 5: 320, 6: 350 };
  function xpNeed(level) {
    if (XP_EARLY[level]) return XP_EARLY[level];
    return Math.floor(270 + 10 * Math.pow(level, 1.35));
  }

  window.GAME_DATA = {
    TIERS, STYLES, RODS, BAITS, REALMS, SPECIES, DEPTHS,
    QUALITIES, VARIANTS, SHAPE_WEIGHT_K,
    REALM_BY_ID, SPECIES_BY_ID, SPECIES_BY_REALM, MAX_LEVEL,
    minLevelOf, xpNeed
  };
})();
