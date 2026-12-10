// Generated from content/legacy-monsters-1x.json (Chore Legends 1.x Base44 Monster export, 2026-12-09).
// Copied here so the engine package is self-contained. Raw 1.x stats are kept for reference only:
// 2.0 battles ignore them and use scaleMonster(). The 1.x ad unit ids in that file are not game content and are not copied.

export interface LegacyMonster {
  readonly name: string;
  readonly emoji: string;
  readonly hp: number;
  readonly atk: number;
  readonly def: number;
  readonly xp: number;
  readonly realm: number;
  readonly boss: boolean;
}

/** Realm names that shipped in 1.x (realms 1-5). */
export const LEGACY_REALM_NAMES: Readonly<Record<number, string>> = {
  1: "Forest of Chores",
  2: "Caverns of Tidying",
  3: "Volcano of Dishes",
  4: "Frozen Laundry Peaks",
  5: "The Homework Citadel",
};

export const LEGACY_MONSTERS: readonly LegacyMonster[] = [
  { name: "Dust Bunny", emoji: "🐰", hp: 25, atk: 2, def: 0, xp: 10, realm: 1, boss: false },
  { name: "Laundry Lint", emoji: "🌀", hp: 30, atk: 3, def: 1, xp: 12, realm: 1, boss: false },
  { name: "Dish Ghost", emoji: "👻", hp: 35, atk: 4, def: 1, xp: 15, realm: 1, boss: false },
  { name: "Sock Thief", emoji: "🧦", hp: 40, atk: 4, def: 2, xp: 15, realm: 1, boss: false },
  { name: "Laundry Monster", emoji: "🧺", hp: 100, atk: 10, def: 5, xp: 50, realm: 1, boss: true },
  { name: "Sand Skitter", emoji: "🦗", hp: 60, atk: 8, def: 4, xp: 30, realm: 2, boss: false },
  { name: "Canteen Mimic", emoji: "🫙", hp: 65, atk: 9, def: 5, xp: 35, realm: 2, boss: false },
  { name: "Dust Devil", emoji: "🌪️", hp: 75, atk: 10, def: 6, xp: 40, realm: 2, boss: false },
  { name: "Heat Wraith", emoji: "🔥", hp: 80, atk: 12, def: 4, xp: 45, realm: 2, boss: false },
  { name: "Scorpion King", emoji: "🦂", hp: 200, atk: 20, def: 12, xp: 120, realm: 2, boss: true },
  { name: "Ice Imp", emoji: "🧊", hp: 100, atk: 15, def: 8, xp: 55, realm: 3, boss: false },
  { name: "Frost Biter", emoji: "❄️", hp: 110, atk: 16, def: 10, xp: 65, realm: 3, boss: false },
  { name: "Snow Golem", emoji: "⛄", hp: 120, atk: 18, def: 12, xp: 70, realm: 3, boss: false },
  { name: "Hail Stone", emoji: "🌨️", hp: 130, atk: 20, def: 14, xp: 80, realm: 3, boss: false },
  { name: "The Frost Giant", emoji: "🏔️", hp: 350, atk: 35, def: 25, xp: 250, realm: 3, boss: true },
  { name: "Spore Bat", emoji: "🦇", hp: 150, atk: 25, def: 15, xp: 90, realm: 4, boss: false },
  { name: "Shadow Crow", emoji: "🐦‍⬛", hp: 160, atk: 26, def: 18, xp: 100, realm: 4, boss: false },
  { name: "Briar Wolf", emoji: "🐺", hp: 170, atk: 30, def: 20, xp: 105, realm: 4, boss: false },
  { name: "Gnarled Treant", emoji: "🌳", hp: 180, atk: 28, def: 22, xp: 110, realm: 4, boss: false },
  { name: "Night Stalker", emoji: "🌑", hp: 500, atk: 50, def: 40, xp: 400, realm: 4, boss: true },
  { name: "Mire Leech", emoji: "🪱", hp: 210, atk: 38, def: 28, xp: 140, realm: 5, boss: false },
  { name: "Mud Lurker", emoji: "🟤", hp: 220, atk: 35, def: 25, xp: 130, realm: 5, boss: false },
  { name: "Bog Creeper", emoji: "🦎", hp: 250, atk: 40, def: 32, xp: 150, realm: 5, boss: false },
  { name: "Toad King", emoji: "🐸", hp: 260, atk: 45, def: 35, xp: 165, realm: 5, boss: false },
  { name: "Swamp Hag", emoji: "🧙", hp: 750, atk: 70, def: 60, xp: 650, realm: 5, boss: true },
  { name: "Drowned Guard", emoji: "💀", hp: 350, atk: 55, def: 45, xp: 220, realm: 6, boss: false },
  { name: "Abyssal Eel", emoji: "🐍", hp: 380, atk: 70, def: 50, xp: 240, realm: 6, boss: false },
  { name: "Kelp Horror", emoji: "🌿", hp: 400, atk: 60, def: 55, xp: 260, realm: 6, boss: false },
  { name: "Coral Golem", emoji: "🪸", hp: 450, atk: 65, def: 70, xp: 300, realm: 6, boss: false },
  { name: "Kraken Lord", emoji: "🦑", hp: 1200, atk: 100, def: 90, xp: 1000, realm: 6, boss: true },
  { name: "Fire Bat", emoji: "🦇", hp: 550, atk: 110, def: 70, xp: 420, realm: 7, boss: false },
  { name: "Magma Crab", emoji: "🦀", hp: 600, atk: 100, def: 80, xp: 450, realm: 7, boss: false },
  { name: "Ash Elemental", emoji: "🌋", hp: 650, atk: 120, def: 90, xp: 500, realm: 7, boss: false },
  { name: "Cinder Worm", emoji: "🐛", hp: 700, atk: 130, def: 100, xp: 550, realm: 7, boss: false },
  { name: "Magma Overlord", emoji: "😈", hp: 2500, atk: 180, def: 150, xp: 2500, realm: 7, boss: true },
  { name: "Storm Griffin", emoji: "🦅", hp: 900, atk: 160, def: 120, xp: 800, realm: 8, boss: false },
  { name: "Cloud Wraith", emoji: "☁️", hp: 950, atk: 200, def: 130, xp: 850, realm: 8, boss: false },
  { name: "Gale Hawk", emoji: "🌬️", hp: 1000, atk: 190, def: 140, xp: 900, realm: 8, boss: false },
  { name: "Sky Sentry", emoji: "🗡️", hp: 1100, atk: 180, def: 150, xp: 950, realm: 8, boss: false },
  { name: "High Aeromancer", emoji: "⚡", hp: 4500, atk: 300, def: 250, xp: 4000, realm: 8, boss: true },
  { name: "Frost Drake", emoji: "🐉", hp: 1500, atk: 350, def: 220, xp: 1800, realm: 9, boss: false },
  { name: "Scale Guard", emoji: "🛡️", hp: 1600, atk: 380, def: 240, xp: 2000, realm: 9, boss: false },
  { name: "Flame Talon", emoji: "🔥", hp: 1700, atk: 420, def: 250, xp: 2100, realm: 9, boss: false },
  { name: "Spire Wyvern", emoji: "🐲", hp: 1800, atk: 400, def: 260, xp: 2200, realm: 9, boss: false },
  { name: "The Great Crimson", emoji: "🔴", hp: 8000, atk: 600, def: 500, xp: 7500, realm: 9, boss: true },
  { name: "Void Walker", emoji: "👁️", hp: 3000, atk: 700, def: 400, xp: 4000, realm: 10, boss: false },
  { name: "Shadow Soul", emoji: "🌑", hp: 3500, atk: 800, def: 500, xp: 5000, realm: 10, boss: false },
  { name: "Rift Horror", emoji: "🕳️", hp: 4000, atk: 900, def: 600, xp: 6000, realm: 10, boss: false },
  { name: "Null Knight", emoji: "⚫", hp: 4500, atk: 1000, def: 700, xp: 7000, realm: 10, boss: false },
  { name: "Void Monarch", emoji: "💀", hp: 15000, atk: 1500, def: 1000, xp: 15000, realm: 10, boss: true },
];
