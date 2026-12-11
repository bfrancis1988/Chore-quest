import { CHAPTER_RECOMMENDED_LEVEL, type MonsterDef } from '../monsters';
import type { MonsterTier } from '../types';
import { validatePack } from './pack';
import { CORE_PACK } from './pack.generated';

export interface Realm {
  readonly id: number;
  readonly name: string;
}

export interface Chapter {
  /** 1, 2, 3... */
  readonly id: number;
  readonly name: string;
  /** One kid-friendly sentence for the chapter map. */
  readonly blurb: string;
  /** The chapter's realms, in play order. */
  readonly realms: readonly Realm[];
  /** Hero level the chapter is designed for. */
  readonly recommendedLevel: number;
  /** The chapter's monsters in content-pack order (each realm's regulars, then its boss). */
  readonly monsters: readonly MonsterDef[];
  /** Family Raid boss = the chapter's last boss. */
  readonly raidBossId: string;
}

/** Realm names by id, from the content pack. */
export const REALM_NAMES: Readonly<Record<number, string>> = Object.fromEntries(CORE_PACK.realms.map((r) => [r.id, r.name]));

/** URL-safe stable id from a monster name, e.g. "The Frost Giant" -> "the-frost-giant". New pack ids should follow this. */
export function monsterIdFromName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function toTier(n: number): MonsterTier {
  if (n === 1 || n === 2 || n === 3 || n === 4 || n === 5) return n;
  throw new RangeError(`chapter ${n} has no difficulty tier (tiers run 1-5)`);
}

const PACK_ERRORS = validatePack(CORE_PACK);
if (PACK_ERRORS.length > 0) throw new Error(`content pack "${CORE_PACK.id}" is invalid:\n${PACK_ERRORS.join('\n')}`);

const CHAPTER_OF_REALM: ReadonlyMap<number, number> = new Map(CORE_PACK.chapters.flatMap((c) => c.realms.map((r) => [r, c.id] as const)));

/** Every monster in the content pack. tier = its chapter. */
export const MONSTERS: readonly MonsterDef[] = CORE_PACK.monsters.map((m) => {
  const chapter = CHAPTER_OF_REALM.get(m.realm);
  if (chapter === undefined) throw new Error(`monster ${m.id}: realm ${m.realm} is in no chapter`);
  return { id: m.id, name: m.name, emoji: m.emoji, realm: m.realm, chapter, tier: toTier(chapter), boss: m.boss, ...(m.islandOnly ? { islandOnly: true } : {}) };
});

export const CHAPTERS: readonly Chapter[] = CORE_PACK.chapters.map((c) => {
  const tier = toTier(c.id);
  const monsters = MONSTERS.filter((m) => m.chapter === c.id && !m.islandOnly);
  const raidBoss = monsters.filter((m) => m.boss).at(-1);
  if (!raidBoss) throw new Error(`chapter ${c.id} needs a boss`);
  return {
    id: c.id,
    name: c.name,
    blurb: c.blurb,
    realms: c.realms.map((id) => ({ id, name: REALM_NAMES[id] ?? `Realm ${id}` })),
    recommendedLevel: CHAPTER_RECOMMENDED_LEVEL[tier],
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
