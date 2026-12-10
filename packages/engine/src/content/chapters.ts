import { CHAPTER_RECOMMENDED_LEVEL, type MonsterDef } from '../monsters';
import type { MonsterTier } from '../types';
import { LEGACY_MONSTERS, LEGACY_REALM_NAMES } from './legacyMonsters';

export interface Realm {
  /** 1-10 */
  readonly id: number;
  readonly name: string;
}

export interface Chapter {
  /** 1-5 */
  readonly id: number;
  readonly name: string;
  /** One kid-friendly sentence for the chapter map. */
  readonly blurb: string;
  /** The chapter's two realms, in order. */
  readonly realms: readonly [Realm, Realm];
  /** Hero level the chapter is designed for. */
  readonly recommendedLevel: number;
  /** 10 monsters in 1.x order: realm A's 4 regulars + boss, then realm B's 4 regulars + boss. */
  readonly monsters: readonly MonsterDef[];
  /** Family Raid boss = the chapter's second boss. */
  readonly raidBossId: string;
}

/** Realm names: 1-5 from 1.x, 6-10 new for 2.0. */
export const REALM_NAMES: Readonly<Record<number, string>> = {
  ...LEGACY_REALM_NAMES,
  6: 'Bubble Bath Bay',
  7: 'Burnt Toast Volcano',
  8: 'Clothesline Cloud Kingdom',
  9: 'Toy Hoard Mountain',
  10: 'The Lost Sock Void',
};

const CHAPTER_TEXT: Readonly<Record<MonsterTier, { readonly name: string; readonly blurb: string }>> = {
  1: {
    name: 'The Dust Bunny Uprising',
    blurb: 'Dust Bunnies and sneaky Sock Thieves have stormed the Forest of Chores, so grab your broom and chase them all the way to the Scorpion King\'s caverns!',
  },
  2: {
    name: 'The Big Chill Cleanup',
    blurb: 'The Frost Giant froze every dirty dish solid and the Night Stalker hid the laundry in the dark, so warm up your courage and bring back the light!',
  },
  3: {
    name: 'The Soggy Spell',
    blurb: 'The Swamp Hag turned the Homework Citadel into a muddy mess, and the Kraken Lord is hogging every bubble in Bubble Bath Bay!',
  },
  4: {
    name: 'The Sky-High Scramble',
    blurb: 'Cool down the Magma Overlord\'s burnt-toast volcano, then ride the wind to the clouds where the High Aeromancer blows the clean laundry everywhere!',
  },
  5: {
    name: 'Legends of the Lost Socks',
    blurb: 'Dragons are hoarding every lost toy, and past their mountain the Void Monarch has swallowed every missing sock in the world, so this is the final quest for true Legends!',
  },
};

/** URL-safe stable id from a monster name, e.g. "The Frost Giant" -> "the-frost-giant". */
export function monsterIdFromName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function toTier(n: number): MonsterTier {
  if (n === 1 || n === 2 || n === 3 || n === 4 || n === 5) return n;
  throw new RangeError(`chapter ${n} out of range`);
}

/** All 50 monsters as 2.0 MonsterDefs (1.x order). tier = chapter = ceil(realm / 2). */
export const MONSTERS: readonly MonsterDef[] = LEGACY_MONSTERS.map((m) => {
  const chapter = Math.ceil(m.realm / 2);
  return { id: monsterIdFromName(m.name), name: m.name, emoji: m.emoji, realm: m.realm, chapter, tier: toTier(chapter), boss: m.boss };
});

function realm(id: number): Realm {
  const name = REALM_NAMES[id];
  if (!name) throw new Error(`missing realm name ${id}`);
  return { id, name };
}

export const CHAPTERS: readonly Chapter[] = ([1, 2, 3, 4, 5] as const).map((id) => {
  const realmA = id * 2 - 1;
  const realmB = id * 2;
  const monsters = MONSTERS.filter((m) => m.realm === realmA || m.realm === realmB);
  const bosses = monsters.filter((m) => m.boss);
  const raidBoss = bosses[1];
  if (!raidBoss) throw new Error(`chapter ${id} needs two bosses`);
  return {
    id,
    name: CHAPTER_TEXT[id].name,
    blurb: CHAPTER_TEXT[id].blurb,
    realms: [realm(realmA), realm(realmB)],
    recommendedLevel: CHAPTER_RECOMMENDED_LEVEL[id],
    monsters,
    raidBossId: raidBoss.id,
  };
});

const MONSTERS_BY_ID: ReadonlyMap<string, MonsterDef> = new Map(MONSTERS.map((m) => [m.id, m]));

/** Look up a monster by id (undefined if unknown). */
export function getMonster(id: string): MonsterDef | undefined {
  return MONSTERS_BY_ID.get(id);
}

/** Look up a chapter by id 1-5 (undefined if unknown). */
export function getChapter(id: number): Chapter | undefined {
  return CHAPTERS.find((c) => c.id === id);
}

/** Highest chapter whose recommended level the hero has reached. */
export function chapterForLevel(level: number): Chapter {
  let best = CHAPTERS[0];
  for (const c of CHAPTERS) if (level >= c.recommendedLevel) best = c;
  if (!best) throw new Error('no chapters');
  return best;
}
