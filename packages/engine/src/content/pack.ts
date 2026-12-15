// Content pack: the game's data (realms, chapters, monsters, gear names, pets, starter chores, story tree, event loops).
// Source of truth = content/packs/core/*.json; tools/content/build-pack.mjs turns it into
// pack.generated.ts. Balance numbers (prices, stat bonuses, scaling) stay in code.

import type { AgeBand, ChoreSchedule, Difficulty, GearSlot, GearTier, PetStage } from '../types';
import { validateEventLoops, type EventLoops } from '../eventLoops';
import { validateStory, type StoryPack } from './story';

export interface PackRealm {
  readonly id: number;
  readonly name: string;
}

export interface PackChapter {
  readonly id: number;
  readonly name: string;
  /** One kid-friendly sentence for the chapter map. */
  readonly blurb: string;
  /** Realm ids, in play order. */
  readonly realms: readonly number[];
}

export interface PackMonster {
  /** Stable slug stored in battles and raids. Never change an id once shipped. */
  readonly id: string;
  readonly name: string;
  readonly emoji: string;
  readonly realm: number;
  readonly boss: boolean;
  /**
   * Made for an island's own roster (story.json "monsters"). Kept out of the chapter lists, so raids,
   * the economy simulation and islands without a roster see only the original 50. realm sets its tier.
   */
  readonly islandOnly?: boolean;
}

export interface PackGearItem {
  readonly tier: GearTier;
  readonly name: string;
  readonly icon: string;
}

export interface PackPet {
  readonly stage: PetStage;
  readonly name: string;
  readonly emoji: string;
}

export interface PackStarterChore {
  readonly ageBand: AgeBand;
  readonly title: string;
  readonly icon: string;
  readonly difficulty: Difficulty;
  readonly schedule: ChoreSchedule;
}

export interface ContentPack {
  readonly id: string;
  readonly version: number;
  readonly realms: readonly PackRealm[];
  readonly chapters: readonly PackChapter[];
  readonly monsters: readonly PackMonster[];
  readonly gear: Readonly<Record<GearSlot, readonly PackGearItem[]>>;
  readonly pets: readonly PackPet[];
  readonly starterChores: readonly PackStarterChore[];
  /** The map's story tree: trunk arcs, seas, islands with their trails and cards, event branches. */
  readonly story: StoryPack;
  /** Daily and weekly events that loop forever, and the season goal (events.json). */
  readonly loops: EventLoops;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Checks a pack's ids and cross-references. Returns a list of problems (empty = valid).
 * Shapes and enum values are already checked by TypeScript on the generated file.
 */
export function validatePack(pack: ContentPack): string[] {
  const errors: string[] = [];
  const dupes = (label: string, ids: readonly (string | number)[]): void => {
    const seen = new Set<string | number>();
    for (const id of ids) {
      if (seen.has(id)) errors.push(`${label}: duplicate id ${String(id)}`);
      seen.add(id);
    }
  };
  const text = (label: string, v: string, max: number): void => {
    if (v.trim().length === 0) errors.push(`${label}: empty text`);
    if (v.length > max) errors.push(`${label}: longer than ${max} characters`);
  };

  dupes('realms', pack.realms.map((r) => r.id));
  dupes('chapters', pack.chapters.map((c) => c.id));
  dupes('monsters', pack.monsters.map((m) => m.id));
  dupes('monster names', pack.monsters.map((m) => m.name));

  const realmIds = new Set(pack.realms.map((r) => r.id));
  for (const r of pack.realms) text(`realm ${r.id} name`, r.name, 40);

  const realmsInChapters = new Map<number, number>();
  pack.chapters.forEach((c, i) => {
    if (c.id !== i + 1) errors.push(`chapter ${c.id}: chapters must be numbered 1, 2, 3... in order`);
    text(`chapter ${c.id} name`, c.name, 40);
    text(`chapter ${c.id} blurb`, c.blurb, 240);
    if (c.realms.length === 0) errors.push(`chapter ${c.id}: has no realms`);
    for (const r of c.realms) {
      if (!realmIds.has(r)) errors.push(`chapter ${c.id}: unknown realm ${r}`);
      if (realmsInChapters.has(r)) errors.push(`realm ${r}: in chapters ${realmsInChapters.get(r)} and ${c.id}`);
      realmsInChapters.set(r, c.id);
    }
  });
  for (const r of pack.realms) if (!realmsInChapters.has(r.id)) errors.push(`realm ${r.id}: not in any chapter`);

  for (const m of pack.monsters) {
    if (!SLUG.test(m.id)) errors.push(`monster ${m.id}: id must be lowercase-with-dashes`);
    text(`monster ${m.id} name`, m.name, 32);
    if (m.emoji.length === 0) errors.push(`monster ${m.id}: missing emoji`);
    if (!realmIds.has(m.realm)) errors.push(`monster ${m.id}: unknown realm ${m.realm}`);
    if (m.islandOnly && m.boss) errors.push(`monster ${m.id}: an island-only monster cannot be a boss`);
  }
  for (const r of pack.realms) {
    const inRealm = pack.monsters.filter((m) => m.realm === r.id);
    if (inRealm.filter((m) => !m.boss).length < 1) errors.push(`realm ${r.id}: needs at least one regular monster`);
    if (inRealm.filter((m) => m.boss).length !== 1) errors.push(`realm ${r.id}: needs exactly one boss`);
  }

  for (const [slot, items] of Object.entries(pack.gear)) {
    if (items.length !== 6) errors.push(`gear ${slot}: needs 6 entries (starter + 5 tiers)`);
    items.forEach((g, i) => {
      if (g.tier !== i) errors.push(`gear ${slot}: tiers must run 0, 1, 2... in order`);
      text(`gear ${slot} tier ${g.tier} name`, g.name, 24);
    });
  }
  pack.pets.forEach((p, i) => {
    if (p.stage !== i) errors.push('pets: stages must run 0, 1, 2... in order');
    text(`pet stage ${p.stage} name`, p.name, 20);
  });
  for (const c of pack.starterChores) text(`starter chore "${c.title}"`, c.title, 40);
  errors.push(...validateEventLoops(pack.loops));
  errors.push(...validateStory(pack.story, new Set(pack.monsters.map((m) => m.id)), new Set(pack.monsters.filter((m) => m.boss).map((m) => m.id))));
  return errors;
}
