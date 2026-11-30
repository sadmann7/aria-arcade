import type { TreeItemData, TreeReorderRow } from "@ui-sdk/core";

export const TOTAL_ROOMS = 500;
export const STRATA_COUNT = 10;
export const ROOMS_PER_STRATUM = 50;
export const MAX_HP = 100;
export const MIMIC_DAMAGE = 20;
export const CURSED_BITE_DAMAGE = 15;
export const HEAL_AMOUNT = 25;

export const BRANCH_ROOM_LOOT = "branch:room-loot";
export const BRANCH_SATCHEL = "branch:satchel";
export const STARTER_ITEM_ID = "item:brass-lantern";

export const REQUIRED_KEY_IDS = [
  "item:obsidian-key",
  "item:brass-sigil",
  "item:starlight-key",
] as const;

export const GREEDY_WORDS = [
  "gold",
  "diamond",
  "sword",
  "treasure",
  "crown",
] as const;

export type RoomKind =
  | "entry"
  | "key"
  | "stairs"
  | "healing"
  | "mimic"
  | "lore"
  | "chamber";

export type LootKind = "starter" | "key" | "healing" | "cursed";

export interface LootItem {
  id: string;
  name: string;
  kind: LootKind;
  description: string;
  roomId: string;
  healAmount?: number;
  biteDamage?: number;
}

export interface DungeonRoom {
  id: string;
  number: number;
  stratumId: string;
  stratumIndex: number;
  sealedLabel: string;
  name: string;
  kind: RoomKind;
  text: string;
  keyword?: string;
  damage?: number;
  loot?: LootItem;
}

export interface DungeonStratum {
  id: string;
  index: number;
  code: string;
  name: string;
  subtitle: string;
  startRoom: number;
  endRoom: number;
  rooms: DungeonRoom[];
}

export interface DungeonMap {
  strata: DungeonStratum[];
  rooms: DungeonRoom[];
  roomById: Record<string, DungeonRoom>;
  lootById: Record<string, LootItem>;
  requiredKeyIds: readonly string[];
  stairsRoomId: string;
}

const STRATA_META: { name: string; subtitle: string }[] = [
  { name: "Threshold Halls", subtitle: "Entry vestibule and slate landings" },
  { name: "Ash Scriptorium", subtitle: "Charred folios and volcanic ledges" },
  { name: "Sunken Foundry", subtitle: "Cold crucibles and iron grates" },
  { name: "Whispering Reliquary", subtitle: "Dusty alcoves and bone arches" },
  { name: "Brimstone Cistern", subtitle: "Sulfur channels and mossy masonry" },
  { name: "Clockwork Ossuary", subtitle: "Ticking plinths and copper vaults" },
  { name: "Velvet Catacombs", subtitle: "Damp crypts and silent colonnades" },
  {
    name: "Shattered Observatory",
    subtitle: "Fallen lenses and celestial stone",
  },
  { name: "Gilded Trapworks", subtitle: "Decoy alcoves and weighted tiles" },
  { name: "Abyssal Sanctum", subtitle: "Basalt nave and the sealed descent" },
];

const CHAMBER_ADJECTIVES = [
  "Quiet",
  "Damp",
  "Hollow",
  "Sooty",
  "Narrow",
  "Sunken",
  "Mossy",
  "Drafty",
  "Silent",
  "Weathered",
  "Chilled",
  "Crumbling",
  "Vaulted",
  "Cracked",
  "Ashen",
  "Low",
];

const CHAMBER_NOUNS = [
  "Alcove",
  "Gallery",
  "Cistern",
  "Corridor",
  "Cellar",
  "Landing",
  "Vestibule",
  "Pantry",
  "Niche",
  "Undercroft",
  "Archway",
  "Antechamber",
  "Passage",
  "Cloister",
  "Crypt",
  "Storehouse",
];

const CHAMBER_DETAILS = [
  "Cold basalt flagstones slope toward a dry drainage grate lined with grey mortar.",
  "Thin cobwebs sway beneath a low stone lintel while distant droplets echo across the slate.",
  "Soot streaks climb a narrow flue above empty masonry shelves and stacked clay tiles.",
  "Damp lichen clings to a cracked pillar beside a rusted hinge and shattered pottery.",
  "A shallow plinth holds only drifting dust, chalk tally marks, and chipped limestone.",
  "Weathered stonework curves overhead in a tight barrel arch smelling faintly of wet chalk.",
  "Iron brackets jut from dark brickwork where wall sconces burned out centuries ago.",
  "Splintered cedar crates sit collapsed against a sweating slab of quarried granite.",
  "Pale roots thread through a hairline seam in the ceiling above silent pebbled gravel.",
  "Carved relief bands ring the wainscoting, worn smooth by subterranean drafts and silt.",
];

const HEALING_SLOTS: {
  roomNumber: number;
  keyword: string;
  itemName: string;
  roomName: string;
  text: string;
}[] = [
  {
    roomNumber: 18,
    keyword: "ember flask",
    itemName: "Ember Flask",
    roomName: "Apothecary Shelf",
    text: "Behind a loose slate tile rests a stoppered ember flask radiating hearth warmth. Move it into your Satchel to mend wounds.",
  },
  {
    roomNumber: 44,
    keyword: "moonpetal herb",
    itemName: "Moonpetal Herb",
    roomName: "Seeping Planter",
    text: "Pale silver leaves curl beside a trickling conduit: a fresh bundle of moonpetal herb ready for your Satchel.",
  },
  {
    roomNumber: 88,
    keyword: "amber tonic",
    itemName: "Amber Tonic",
    roomName: "Scribe's Washroom",
    text: "A dusty apothecary bottle of amber tonic gleams between burnt ledgers, its restorative seal still intact.",
  },
  {
    roomNumber: 127,
    keyword: "ember flask",
    itemName: "Ember Flask",
    roomName: "Bellows Recess",
    text: "Tucked near an extinct kiln lies a warm ember flask that restores vitality once packed in your Satchel.",
  },
  {
    roomNumber: 174,
    keyword: "moonpetal herb",
    itemName: "Moonpetal Herb",
    roomName: "Reliquary Planter",
    text: "Dry moonpetal herb sprigs rest inside a cedar vial on the stone sill, fragrant with restorative spice.",
  },
  {
    roomNumber: 219,
    keyword: "amber tonic",
    itemName: "Amber Tonic",
    roomName: "Cistern Ledge",
    text: "An untouched phial of amber tonic balances on the masonry lip above clear subterranean spring water.",
  },
  {
    roomNumber: 281,
    keyword: "ember flask",
    itemName: "Ember Flask",
    roomName: "Pendulum Closet",
    text: "Coiled springs cradle a glowing ember flask preserved in beeswax for weary archivists.",
  },
  {
    roomNumber: 326,
    keyword: "moonpetal herb",
    itemName: "Moonpetal Herb",
    roomName: "Catacomb Bower",
    text: "Luminous roots nourish a neat sprig of moonpetal herb beneath an overturned stone urn.",
  },
  {
    roomNumber: 369,
    keyword: "amber tonic",
    itemName: "Amber Tonic",
    roomName: "Optician's Bench",
    text: "Beside ground quartz lenses sits a measured draft of amber tonic labelled for emergency field recovery.",
  },
  {
    roomNumber: 412,
    keyword: "ember flask",
    itemName: "Ember Flask",
    roomName: "Sapper's Stash",
    text: "A cautious delver left an ember flask hidden inside an iron toolbox away from the decoy triggers.",
  },
  {
    roomNumber: 447,
    keyword: "moonpetal herb",
    itemName: "Moonpetal Herb",
    roomName: "Watchman's Niche",
    text: "Wrapped in waxed linen, a bundle of moonpetal herb lingers beside a cracked mortar bowl.",
  },
  {
    roomNumber: 476,
    keyword: "amber tonic",
    itemName: "Amber Tonic",
    roomName: "Sanctum Vestry",
    text: "One final crystal decanter of amber tonic awaits on the vestry rail before the deep vault.",
  },
];

const MIMIC_ROOMS: {
  roomNumber: number;
  word: (typeof GREEDY_WORDS)[number];
  roomName: string;
  cursedName: string;
  text: string;
}[] = [
  {
    roomNumber: 7,
    word: "gold",
    roomName: "Gilded Mimic Den",
    cursedName: "Cursed Gold Fang",
    text: "A glittering stack of gold coins splits open along serrated hinges! A lurking Mimic lunges out of the dark.",
  },
  {
    roomNumber: 23,
    word: "sword",
    roomName: "False Armory",
    cursedName: "Mimic Hilt",
    text: "The ornate sword mounted on the wall uncurls into a snapping tongue! A hungry Mimic strikes before you recoil.",
  },
  {
    roomNumber: 39,
    word: "treasure",
    roomName: "Bait Chest Alcove",
    cursedName: "Biting Latch",
    text: "A lacquered treasure coffer clicks shut on air and lunges forward on iron claws! Greedy light woke a Mimic.",
  },
  {
    roomNumber: 61,
    word: "diamond",
    roomName: "Faceted Snare",
    cursedName: "Jagged Mimic Shard",
    text: "A fist-sized diamond gleams inside a velvet maw that snaps shut with splintering force! Mimic ambush.",
  },
  {
    roomNumber: 79,
    word: "crown",
    roomName: "Hollow Dais",
    cursedName: "Toothed Circlet",
    text: "The jewelled crown perched on the lectern sprouts spiny teeth and whips across your wrist! Mimic ambush.",
  },
  {
    roomNumber: 94,
    word: "gold",
    roomName: "Bullion Trap",
    cursedName: "Cursed Bullion Bar",
    text: "Bars of stamped gold peel upward like ribs as a crouching Mimic bursts from the masonry floor.",
  },
  {
    roomNumber: 112,
    word: "sword",
    roomName: "Foundry Decoy",
    cursedName: "Snapping Pommel",
    text: "An untouched broad sword resting over the anvil shudders into a roaring Mimic of molten iron teeth.",
  },
  {
    roomNumber: 135,
    word: "diamond",
    roomName: "Slag Maw",
    cursedName: "Cursed Facet",
    text: "A bright diamond glint inside the slag chute turns out to be the staring eye of a lunging Mimic.",
  },
  {
    roomNumber: 146,
    word: "treasure",
    roomName: "Smelter's Bait",
    cursedName: "Rusted Mimic Clasp",
    text: "A bound treasure strongbox unfolds spiked lids and charges straight through the torchlight.",
  },
  {
    roomNumber: 162,
    word: "crown",
    roomName: "Reliquary Snare",
    cursedName: "Spiked Diadem",
    text: "A funerary crown beneath glass shatters its case and bites down like a spring-loaded Mimic trap.",
  },
  {
    roomNumber: 183,
    word: "gold",
    roomName: "Tarnished Hoard",
    cursedName: "Biting Ducat",
    text: "Spilled gold chalices fuse into a snapping carapace as a Mimic springs from the reliquary niche.",
  },
  {
    roomNumber: 196,
    word: "treasure",
    roomName: "Votive Snare",
    cursedName: "Cursed Reliquary Lid",
    text: "An engraved treasure urn cracks down the middle into rows of pale Mimic fangs.",
  },
  {
    roomNumber: 211,
    word: "diamond",
    roomName: "Cistern Lure",
    cursedName: "Wet Mimic Prism",
    text: "Beneath shallow water a brilliant diamond lure snaps upward on the jaws of an aquatic Mimic.",
  },
  {
    roomNumber: 228,
    word: "sword",
    roomName: "Drowned Rack",
    cursedName: "Barbed Crossguard",
    text: "A gleaming sword leaning on the wet stone turns liquid and lashes out—a cistern Mimic strikes.",
  },
  {
    roomNumber: 243,
    word: "crown",
    roomName: "Sunken Throne",
    cursedName: "Barnacled Crown Tooth",
    text: "A tilted crown on a moss plinth reveals a gaping Mimic hinge snapping in the torch beam.",
  },
  {
    roomNumber: 259,
    word: "gold",
    roomName: "Gilded Gearpit",
    cursedName: "Cursed Cog Coin",
    text: "Spun gold weights swing down like jaws as a clockwork Mimic uncoils from the pendulum housing.",
  },
  {
    roomNumber: 277,
    word: "treasure",
    roomName: "Spring-Loaded Vault",
    cursedName: "Wound Mimic Spring",
    text: "A brass-bound treasure chest winds itself upright and snaps its lid with bone-rattling speed.",
  },
  {
    roomNumber: 292,
    word: "diamond",
    roomName: "Escapement Snare",
    cursedName: "Razor Jewel",
    text: "A ticking diamond bearing pops free and unfolds serrated Mimic mandibles across the bench.",
  },
  {
    roomNumber: 309,
    word: "sword",
    roomName: "Velvet Scabbard",
    cursedName: "Cursed Scabbard Fang",
    text: "A ceremonial sword laid on crimson cloth splits lengthwise into a snapping catacomb Mimic.",
  },
  {
    roomNumber: 334,
    word: "crown",
    roomName: "Crypt Effigy",
    cursedName: "Hollow Crown Jaw",
    text: "The velvet-lined crown atop the sarcophagus flips open, releasing a lunging Mimic from the dark.",
  },
  {
    roomNumber: 348,
    word: "gold",
    roomName: "Offerings Alcove",
    cursedName: "Mimic Medallion",
    text: "Piled gold medallions scatter across the floor as the stone dish beneath them rears up with teeth.",
  },
  {
    roomNumber: 362,
    word: "treasure",
    roomName: "Star Chart Chest",
    cursedName: "Cursed Astrolabe Box",
    text: "A celestial treasure case bursts open into an ambush of hinged oak jaws and iron clasps.",
  },
  {
    roomNumber: 376,
    word: "diamond",
    roomName: "Refraction Trap",
    cursedName: "Mimic Lens Shard",
    text: "A suspended diamond prism refracts your torchlight right into the waking eye of a ceiling Mimic.",
  },
  {
    roomNumber: 393,
    word: "sword",
    roomName: "Meteor Blade Decoy",
    cursedName: "Cursed Blade Fragment",
    text: "A star-etched sword suspended in wire whips free as an articulated Mimic ambush.",
  },
  {
    roomNumber: 405,
    word: "gold",
    roomName: "Decoy Treasury",
    cursedName: "Snapping Ingot",
    text: "Rows of polished gold bars ripple like scales as a massive trapworks Mimic lunges forward.",
  },
  {
    roomNumber: 421,
    word: "crown",
    roomName: "Sovereign Bait",
    cursedName: "Cursed Scepter Tooth",
    text: "A spotlighted crown on a weighted pedestal drops its counterweight and triggers a biting Mimic.",
  },
  {
    roomNumber: 438,
    word: "diamond",
    roomName: "Vault Showcase",
    cursedName: "Mimic Solitaire",
    text: "The lone diamond inside the display frame shatters outward as hidden Mimic jaws clamp shut.",
  },
  {
    roomNumber: 456,
    word: "treasure",
    roomName: "Abyssal Decoy",
    cursedName: "Abyssal Mimic Clasp",
    text: "A false sanctum treasure trunk drags itself across the basalt tiles on jagged iron feet.",
  },
  {
    roomNumber: 471,
    word: "sword",
    roomName: "Guardian Effigy",
    cursedName: "Biting Greatsword",
    text: "A dark ceremonial sword leaning beside the nave snaps awake as an abyssal Mimic.",
  },
  {
    roomNumber: 495,
    word: "crown",
    roomName: "False Finale",
    cursedName: "Cursed Finale Crown",
    text: "A solitary crown resting past the sanctum door splits into a roaring Mimic waiting for greedy searchers.",
  },
];

const LORE_ROOMS: {
  roomNumber: number;
  keyword: string;
  roomName: string;
  text: string;
}[] = [
  {
    roomNumber: 12,
    keyword: "archive",
    roomName: "Surveyor's Desk",
    text: "An index slip from the archive notes that the volcanic glass vault key was filed somewhere inside Stratum 02, the Ash Scriptorium.",
  },
  {
    roomNumber: 31,
    keyword: "lantern",
    roomName: "Wick Closet",
    text: "Margin note beside spare lantern wicks: greedy search words trigger Mimics in every single stratum.",
  },
  {
    roomNumber: 58,
    keyword: "scroll",
    roomName: "Scorched Cubby",
    text: "A soot-edged scroll confirms three seals unlock the deep exit: volcanic glass, clockwork metal, and fallen starlight.",
  },
  {
    roomNumber: 91,
    keyword: "whisper",
    roomName: "Draft Shaft",
    text: "An old chalk whisper along the vent warns: never drag a cursed Mimic relic into your Satchel.",
  },
  {
    roomNumber: 118,
    keyword: "rune",
    roomName: "Crucible Wall",
    text: "An etched foundry rune points toward Stratum 06 where clockwork artisans stamped the second vault seal.",
  },
  {
    roomNumber: 141,
    keyword: "compass",
    roomName: "Drafting Niche",
    text: "A frozen survey compass points straight downward toward the tenth stratum, far below the cisterns.",
  },
  {
    roomNumber: 168,
    keyword: "tablet",
    roomName: "Bone Lectern",
    text: "A limestone tablet lists emergency remedies cached across the strata: hearth flasks, pale herbs, and apothecary drafts.",
  },
  {
    roomNumber: 189,
    keyword: "echo",
    roomName: "Resonance Well",
    text: "A clear acoustic echo rises from below: the shattered lenses of Stratum 08 guard the meteoric third key.",
  },
  {
    roomNumber: 215,
    keyword: "journal",
    roomName: "Keeper's Alcove",
    text: "Waterlogged journal entry: clicks cannot force sealed latches; only search light opens an unseen panel.",
  },
  {
    roomNumber: 240,
    keyword: "glyph",
    roomName: "Masonry Seal",
    text: "A weathered glyph notes that any illuminated chamber stays unlatched for the rest of your descent.",
  },
  {
    roomNumber: 263,
    keyword: "prism",
    roomName: "Clockmaker's Drawer",
    text: "A crystal prism reflects faint constellations toward Stratum 08, the Shattered Observatory.",
  },
  {
    roomNumber: 289,
    keyword: "archive",
    roomName: "Ledger Vault",
    text: "Ledger stamp from the deep archive: inspect the Abyssal Sanctum in Stratum 10 for the spiral exit.",
  },
  {
    roomNumber: 317,
    keyword: "scroll",
    roomName: "Velvet Drawer",
    text: "A rolled parchment scroll reminds delvers: keys only unlock the lower door once carried inside the Satchel.",
  },
  {
    roomNumber: 342,
    keyword: "whisper",
    roomName: "Catacomb Grate",
    text: "Faint drafts carry a whispered inventory: five decoy words hide thirty hungry Mimics across the halls.",
  },
  {
    roomNumber: 365,
    keyword: "compass",
    roomName: "Transit Pillar",
    text: "A sidereal compass engraved into marble aligns directly with the celestial vault chamber nearby.",
  },
  {
    roomNumber: 391,
    keyword: "rune",
    roomName: "Broken Dome",
    text: "A glowing rune cut into the dome frame marks the final descent in Stratum 10.",
  },
  {
    roomNumber: 416,
    keyword: "journal",
    roomName: "Trapmaker's Bench",
    text: "The trapmaker's journal boasts that Stratum 09 holds nothing but decoys for impatient hunters.",
  },
  {
    roomNumber: 439,
    keyword: "tablet",
    roomName: "Counterweight Room",
    text: "A slate tablet lists safe remedies for anyone bruised by Mimic jaws during the search.",
  },
  {
    roomNumber: 463,
    keyword: "echo",
    roomName: "Nave Colonnade",
    text: "A low harmonic echo thrums from Room 489 where the spiral exit awaits three keys.",
  },
  {
    roomNumber: 482,
    keyword: "glyph",
    roomName: "Sanctum Threshold",
    text: "The final basalt glyph reads: carry obsidian, stamped copper, and meteoric crystal inside your Satchel to step downward.",
  },
];

function createPrng(seed: number) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function formatRoomNumber(roomNumber: number) {
  return String(roomNumber).padStart(3, "0");
}

export function createDungeon(seed = 5001337): DungeonMap {
  const random = createPrng(seed);

  const starterItem: LootItem = {
    id: STARTER_ITEM_ID,
    name: "Brass Lantern",
    kind: "starter",
    description: "Steady subterranean flame. Always stays in your Satchel.",
    roomId: "room-001",
  };

  const keySpecs: Record<
    number,
    { roomName: string; keyword: string; text: string; loot: LootItem }
  > = {
    73: {
      roomName: "Volcanic Folio Vault",
      keyword: "obsidian key",
      text: "Cradled inside a hollowed ash ledger lies the obsidian key, cold and sharp as volcanic glass. Move it into your Satchel, then explore the Clockwork Ossuary for the second seal.",
      loot: {
        id: "item:obsidian-key",
        name: "Obsidian Key",
        kind: "key",
        description: "Key 1 of 3. Carved from volcanic archive glass.",
        roomId: "room-073",
      },
    },
    268: {
      roomName: "Alchemist's Escapement",
      keyword: "brass sigil",
      text: "Suspended between halted copper gears hangs the stamped brass sigil. Drag it into your Satchel, then seek the meteoric seal inside the Shattered Observatory.",
      loot: {
        id: "item:brass-sigil",
        name: "Brass Sigil",
        kind: "key",
        description: "Key 2 of 3. Stamped with the clockmaker's crest.",
        roomId: "room-268",
      },
    },
    384: {
      roomName: "Celestial Orrery Niche",
      keyword: "starlight key",
      text: "Caught in a beam of cracked quartz lies the luminous starlight key. Pack it into your Satchel, then locate the spiral exit inside the Abyssal Sanctum.",
      loot: {
        id: "item:starlight-key",
        name: "Starlight Key",
        kind: "key",
        description: "Key 3 of 3. Forged from fallen meteoric crystal.",
        roomId: "room-384",
      },
    },
  };

  const healingByRoom = new Map(
    HEALING_SLOTS.map((entry, index) => [
      entry.roomNumber,
      { ...entry, id: `item:heal-${index + 1}` },
    ]),
  );
  const mimicByRoom = new Map(
    MIMIC_ROOMS.map((entry, index) => [
      entry.roomNumber,
      { ...entry, id: `item:cursed-${index + 1}` },
    ]),
  );
  const loreByRoom = new Map(
    LORE_ROOMS.map((entry) => [entry.roomNumber, entry]),
  );

  const lootById: Record<string, LootItem> = {
    [STARTER_ITEM_ID]: starterItem,
  };
  const roomById: Record<string, DungeonRoom> = {};
  const rooms: DungeonRoom[] = [];
  const strata: DungeonStratum[] = [];

  for (let stratumIndex = 0; stratumIndex < STRATA_COUNT; stratumIndex++) {
    const code = String(stratumIndex + 1).padStart(2, "0");
    const stratumId = `stratum-${code}`;
    const meta = STRATA_META[stratumIndex] ?? {
      name: `Stratum ${code}`,
      subtitle: "Subterranean halls",
    };
    const startRoom = stratumIndex * ROOMS_PER_STRATUM + 1;
    const endRoom = startRoom + ROOMS_PER_STRATUM - 1;
    const stratumRooms: DungeonRoom[] = [];

    for (let roomNumber = startRoom; roomNumber <= endRoom; roomNumber++) {
      const padded = formatRoomNumber(roomNumber);
      const id = `room-${padded}`;
      const sealedLabel = `Sealed Chamber ${padded}`;
      let room: DungeonRoom;

      const healingSpec = healingByRoom.get(roomNumber);
      const mimicSpec = mimicByRoom.get(roomNumber);
      const loreSpec = loreByRoom.get(roomNumber);
      const keySpec = keySpecs[roomNumber];

      if (roomNumber === 1) {
        room = {
          id,
          number: roomNumber,
          stratumId,
          stratumIndex,
          sealedLabel: "Entry Hall 001",
          name: "Entry Hall",
          kind: "entry",
          text: "500 sealed stone chambers stretch downward beneath the archive. Clicks bounce off locked latches—press Ctrl+F (or use Torch Search /) to illuminate hidden chambers by keyword. Seek the three keys: obsidian key, brass sigil, and starlight key. Pack them into your Satchel, recover wounds with an ember flask, moonpetal herb, or amber tonic, and locate the descending stairs to escape. Beware greedy decoys—searching for riches wakes sleeping Mimics.",
        };
      } else if (roomNumber === 489) {
        room = {
          id,
          number: roomNumber,
          stratumId,
          stratumIndex,
          sealedLabel,
          name: "Descending Stairs · Sanctum Gate",
          kind: "stairs",
          keyword: "descending stairs",
          text: "Carved spiral descending stairs plunge past the iron sanctum gate toward daylight beyond the archive. Three recessed keyholes await the volcanic, clockwork, and celestial keys carried inside your Satchel.",
        };
      } else if (keySpec) {
        lootById[keySpec.loot.id] = keySpec.loot;
        room = {
          id,
          number: roomNumber,
          stratumId,
          stratumIndex,
          sealedLabel,
          name: keySpec.roomName,
          kind: "key",
          keyword: keySpec.keyword,
          text: keySpec.text,
          loot: keySpec.loot,
        };
      } else if (healingSpec) {
        const loot: LootItem = {
          id: healingSpec.id,
          name: healingSpec.itemName,
          kind: "healing",
          description: `Restores +${HEAL_AMOUNT} HP when looted or drunk.`,
          roomId: id,
          healAmount: HEAL_AMOUNT,
        };
        lootById[loot.id] = loot;
        room = {
          id,
          number: roomNumber,
          stratumId,
          stratumIndex,
          sealedLabel,
          name: healingSpec.roomName,
          kind: "healing",
          keyword: healingSpec.keyword,
          text: healingSpec.text,
          loot,
        };
      } else if (mimicSpec) {
        const loot: LootItem = {
          id: mimicSpec.id,
          name: mimicSpec.cursedName,
          kind: "cursed",
          description: `Cursed Mimic bait. Bites for -${CURSED_BITE_DAMAGE} HP if placed in your Satchel.`,
          roomId: id,
          biteDamage: CURSED_BITE_DAMAGE,
        };
        lootById[loot.id] = loot;
        room = {
          id,
          number: roomNumber,
          stratumId,
          stratumIndex,
          sealedLabel,
          name: mimicSpec.roomName,
          kind: "mimic",
          keyword: mimicSpec.word,
          damage: MIMIC_DAMAGE,
          text: mimicSpec.text,
          loot,
        };
      } else if (loreSpec) {
        room = {
          id,
          number: roomNumber,
          stratumId,
          stratumIndex,
          sealedLabel,
          name: loreSpec.roomName,
          kind: "lore",
          keyword: loreSpec.keyword,
          text: loreSpec.text,
        };
      } else {
        const adjective =
          CHAMBER_ADJECTIVES[
            Math.floor(random() * CHAMBER_ADJECTIVES.length)
          ] ?? "Quiet";
        const noun =
          CHAMBER_NOUNS[Math.floor(random() * CHAMBER_NOUNS.length)] ??
          "Alcove";
        const detail =
          CHAMBER_DETAILS[Math.floor(random() * CHAMBER_DETAILS.length)] ??
          "Cold basalt flagstones slope toward a dry drainage grate lined with grey mortar.";
        room = {
          id,
          number: roomNumber,
          stratumId,
          stratumIndex,
          sealedLabel,
          name: `${adjective} ${noun}`,
          kind: "chamber",
          text: `Chamber ${padded} in the ${meta.name}. ${detail}`,
        };
      }

      stratumRooms.push(room);
      rooms.push(room);
      roomById[id] = room;
    }

    strata.push({
      id: stratumId,
      index: stratumIndex,
      code,
      name: meta.name,
      subtitle: meta.subtitle,
      startRoom,
      endRoom,
      rooms: stratumRooms,
    });
  }

  return {
    strata,
    rooms,
    roomById,
    lootById,
    requiredKeyIds: REQUIRED_KEY_IDS,
    stairsRoomId: "room-489",
  };
}

export function createInitialLootRows(): TreeReorderRow[] {
  return [
    { key: BRANCH_ROOM_LOOT, depth: 0 },
    { key: BRANCH_SATCHEL, depth: 0 },
    { key: STARTER_ITEM_ID, depth: 1 },
  ];
}

export function normalizeLootRows(
  rows: readonly TreeReorderRow[],
): TreeReorderRow[] {
  const roomLootItems: string[] = [];
  const satchelItems: string[] = [];
  let currentBranch: string = BRANCH_ROOM_LOOT;
  const seen = new Set<string>();

  for (const row of rows) {
    if (row.key === BRANCH_ROOM_LOOT) {
      currentBranch = BRANCH_ROOM_LOOT;
      continue;
    }
    if (row.key === BRANCH_SATCHEL) {
      currentBranch = BRANCH_SATCHEL;
      continue;
    }
    if (seen.has(row.key)) continue;
    seen.add(row.key);
    if (row.key === STARTER_ITEM_ID || currentBranch === BRANCH_SATCHEL) {
      satchelItems.push(row.key);
    } else {
      roomLootItems.push(row.key);
    }
  }

  if (!seen.has(STARTER_ITEM_ID)) {
    satchelItems.unshift(STARTER_ITEM_ID);
  }

  return [
    { key: BRANCH_ROOM_LOOT, depth: 0 },
    ...roomLootItems.map((key) => ({ key, depth: 1 })),
    { key: BRANCH_SATCHEL, depth: 0 },
    ...satchelItems.map((key) => ({ key, depth: 1 })),
  ];
}

export function appendRoomLootRow(
  rows: readonly TreeReorderRow[],
  itemId: string,
): TreeReorderRow[] {
  if (rows.some((row) => row.key === itemId)) {
    return [...rows];
  }
  const satchelIndex = rows.findIndex((row) => row.key === BRANCH_SATCHEL);
  if (satchelIndex === -1) {
    return normalizeLootRows([...rows, { key: itemId, depth: 1 }]);
  }
  const next = [...rows];
  next.splice(satchelIndex, 0, { key: itemId, depth: 1 });
  return next;
}

export function removeLootRow(
  rows: readonly TreeReorderRow[],
  itemId: string,
): TreeReorderRow[] {
  return rows.filter((row) => row.key !== itemId);
}

export function getLootParent(
  rows: readonly TreeReorderRow[],
  itemId: string,
): string | null {
  let parent: string | null = null;
  for (const row of rows) {
    if (row.key === BRANCH_ROOM_LOOT || row.key === BRANCH_SATCHEL) {
      parent = row.key;
      continue;
    }
    if (row.key === itemId) {
      return parent;
    }
  }
  return null;
}

export function getRoomLootItemIds(rows: readonly TreeReorderRow[]): string[] {
  const normalized = normalizeLootRows(rows);
  const satchelIndex = normalized.findIndex(
    (row) => row.key === BRANCH_SATCHEL,
  );
  return normalized
    .slice(1, satchelIndex === -1 ? normalized.length : satchelIndex)
    .map((row) => row.key);
}

export function getSatchelItemIds(rows: readonly TreeReorderRow[]): string[] {
  const normalized = normalizeLootRows(rows);
  const satchelIndex = normalized.findIndex(
    (row) => row.key === BRANCH_SATCHEL,
  );
  if (satchelIndex === -1) return [];
  return normalized.slice(satchelIndex + 1).map((row) => row.key);
}

export function lootRowsToTreeData(
  rows: readonly TreeReorderRow[],
  lootById: Record<string, LootItem>,
): TreeItemData[] {
  const roomLootIds = getRoomLootItemIds(rows);
  const satchelIds = getSatchelItemIds(rows);
  return [
    {
      value: BRANCH_ROOM_LOOT,
      label: "Discovered Room Loot",
      children: roomLootIds.map((id) => ({
        value: id,
        label: lootById[id]?.name ?? id,
      })),
    },
    {
      value: BRANCH_SATCHEL,
      label: "Satchel",
      children: satchelIds.map((id) => ({
        value: id,
        label: lootById[id]?.name ?? id,
      })),
    },
  ];
}
