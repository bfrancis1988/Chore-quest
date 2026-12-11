// Island map rules on top of the story tree (content/story.ts): which monster each stop fights,
// where the ship is, which stops a kid may play, and the sail that chores fill.
//
// Saved progress per kid (MapProgress):
//   island  = the island the ship is at. Islands before it in trunk order stay open for replays.
//   cleared = cleared stop keys, stopKey(island, stop). Never pruned, so ids added later just work.
//   wind    = sail wind toward the next island; only fills once the ship's island boss is beaten.

import { MONSTERS } from './content/chapters';
import { isBranchBeaten, stopKey, trailStates, trunkIslands, type PathState, type StoryIsland, type StoryPack, type StoryStop } from './content/story';
import { STORY } from './content/storyTree';
import type { MonsterDef } from './monsters';
import type { AgeBand, MonsterTier } from './types';

export interface MapProgress {
  readonly island: string;
  readonly cleared: readonly string[];
  readonly wind: number;
}

/** Chores needed to fill the sail: half the weekly chore target for the kid's age band. */
export const SAIL_SIZE: Readonly<Record<AgeBand, number>> = { '5-6': 5, '7-9': 7, '10-12': 10 };

export function startingMap(story: StoryPack = STORY): MapProgress {
  const first = trunkIslands(story).at(0);
  if (!first) throw new Error('story tree has no islands');
  return { island: first.id, cleared: [], wind: 0 };
}

/** Read a saved map record. Anything malformed falls back to the start; unknown cleared keys are kept. */
export function parseMapProgress(raw: unknown, story: StoryPack = STORY): MapProgress {
  const start = startingMap(story);
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return start;
  const o = raw as Record<string, unknown>;
  const island = typeof o['island'] === 'string' && story.islands.some((i) => i.id === o['island']) ? o['island'] : start.island;
  const cleared = Array.isArray(o['cleared']) ? [...new Set(o['cleared'].filter((k): k is string => typeof k === 'string' && k.length <= 120))] : [];
  const wind = typeof o['wind'] === 'number' && Number.isInteger(o['wind']) && o['wind'] > 0 ? o['wind'] : 0;
  return { island, cleared, wind };
}

export function findIsland(story: StoryPack, islandId: string): StoryIsland | undefined {
  return story.islands.find((i) => i.id === islandId);
}

/** 1-based sea number of an island along the trunk (Sea 1 = the first sea of the first arc). */
export function seaNumber(story: StoryPack, islandId: string): number {
  const isl = findIsland(story, islandId);
  if (!isl) return 0;
  const seas = story.arcs.flatMap((a) => a.seas);
  return seas.indexOf(isl.sea) + 1;
}

/** Difficulty tier of an island: its sea number, capped at 5. */
export function islandTier(story: StoryPack, islandId: string): MonsterTier {
  const n = Math.min(5, Math.max(1, seaNumber(story, islandId)));
  return n as MonsterTier;
}

function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/**
 * The fight at a stop, or null for story-only stops (arrive, farewell) and unknown stops.
 * Levels fight the island's own monsters in turn (first level the first monster, and so on), scaled
 * to the island's tier. An island without its own list fights a regular monster of its tier, picked
 * from the stop key so it never changes.
 * Mini bosses and bosses are the stop's own villain, scaled as a mini boss or boss of that tier.
 */
export function stopFight(story: StoryPack, islandId: string, stopId: string): MonsterDef | null {
  const isl = findIsland(story, islandId) ?? story.events.find((e) => e.id === islandId);
  const stop = isl?.stops.find((s) => s.id === stopId);
  if (!isl || !stop || stop.kind === 'arrive' || stop.kind === 'farewell') return null;
  const tier = 'sea' in isl ? islandTier(story, isl.id) : 1;
  const own = (isl.monsters ?? []).map((id) => MONSTERS.find((m) => m.id === id && !m.boss)).filter((m): m is MonsterDef => m !== undefined);
  let base: MonsterDef | undefined;
  if (own.length > 0) {
    const levelNo = isl.stops.filter((s) => s.kind === 'level').findIndex((s) => s.id === stop.id);
    base = own.at((levelNo >= 0 ? levelNo : hash(stopKey(isl.id, stop.id))) % own.length);
  } else {
    const regulars = MONSTERS.filter((m) => !m.boss && !m.islandOnly);
    const pool = regulars.filter((m) => m.chapter === tier);
    const from = pool.length > 0 ? pool : regulars;
    base = from.at(hash(stopKey(isl.id, stop.id)) % from.length);
  }
  if (!base) return null;
  if (stop.kind === 'level') return { ...base, chapter: tier, tier, boss: false };
  return {
    id: `map-${isl.id}-${stop.id}`,
    name: stop.name,
    emoji: stop.emoji ?? base.emoji,
    realm: base.realm,
    chapter: tier,
    tier,
    boss: stop.kind === 'boss',
    miniBoss: stop.kind === 'mini-boss',
  };
}

export type StopAccess = 'ok' | 'no-stop' | 'locked' | 'island-ahead';

/**
 * May the kid play this island stop now? Islands up to the ship's are open; within an island the
 * trail rule applies (current, bonus and cleared stops are playable; cleared ones as replays).
 */
export function stopAccess(story: StoryPack, progress: MapProgress, islandId: string, stopId: string): StopAccess {
  const islands = trunkIslands(story);
  const at = islands.findIndex((i) => i.id === progress.island);
  const idx = islands.findIndex((i) => i.id === islandId);
  const isl = islands.at(idx);
  if (idx < 0 || !isl) return 'no-stop';
  const stopIdx = isl.stops.findIndex((s) => s.id === stopId);
  if (stopIdx < 0) return 'no-stop';
  if (idx > at) return 'island-ahead';
  const state: PathState = trailStates(isl, new Set(progress.cleared)).at(stopIdx) ?? 'locked';
  return state === 'locked' ? 'locked' : 'ok';
}

export function clearStop(progress: MapProgress, islandId: string, stopId: string): MapProgress {
  const key = stopKey(islandId, stopId);
  if (progress.cleared.includes(key)) return progress;
  return { ...progress, cleared: [...progress.cleared, key] };
}

export function isStopCleared(progress: MapProgress, islandId: string, stopId: string): boolean {
  return progress.cleared.includes(stopKey(islandId, stopId));
}

/** Story-only stops a kid clears by reading the card: the arrival card. The farewell clears when the ship sails. */
export function readStoryStop(story: StoryPack, progress: MapProgress, islandId: string, stopId: string): MapProgress | null {
  const stop: StoryStop | undefined = findIsland(story, islandId)?.stops.find((s) => s.id === stopId);
  if (!stop || stop.kind !== 'arrive') return null;
  if (stopAccess(story, progress, islandId, stopId) !== 'ok') return null;
  return clearStop(progress, islandId, stopId);
}

export interface SailState {
  readonly size: number;
  readonly wind: number;
  /** The island the ship sails to next, or null at the end of the map. */
  readonly next: StoryIsland | null;
  /** True once the ship's island boss is beaten and there is somewhere to go: chores now add wind. */
  readonly filling: boolean;
  readonly ready: boolean;
}

export function sailState(story: StoryPack, progress: MapProgress, ageBand: AgeBand): SailState {
  const islands = trunkIslands(story);
  const at = islands.findIndex((i) => i.id === progress.island);
  const here = islands.at(at);
  const next = islands.at(at + 1) ?? null;
  const size = SAIL_SIZE[ageBand];
  const filling = here !== undefined && next !== null && isBranchBeaten(here, new Set(progress.cleared));
  const wind = filling ? Math.min(size, progress.wind) : 0;
  return { size, wind, next, filling, ready: filling && wind >= size };
}

/** An approved chore (or workout) adds wind once the ship's boss is beaten; otherwise nothing changes. */
export function addWind(story: StoryPack, progress: MapProgress, ageBand: AgeBand, puffs = 1): MapProgress {
  const s = sailState(story, progress, ageBand);
  if (!s.filling || s.wind >= s.size) return progress;
  return { ...progress, wind: Math.min(s.size, s.wind + puffs) };
}

export type SetSailResult =
  | { readonly ok: true; readonly progress: MapProgress; readonly from: StoryIsland; readonly to: StoryIsland }
  | { readonly ok: false; readonly reason: 'boss-not-beaten' | 'sail-not-full' | 'end-of-map' };

/** Sail on: clears the farewell stop, moves the ship and empties the sail. */
export function setSail(story: StoryPack, progress: MapProgress, ageBand: AgeBand): SetSailResult {
  const s = sailState(story, progress, ageBand);
  const from = findIsland(story, progress.island);
  if (!from || s.next === null) return { ok: false, reason: 'end-of-map' };
  if (!s.filling) return { ok: false, reason: 'boss-not-beaten' };
  if (!s.ready) return { ok: false, reason: 'sail-not-full' };
  const farewell = from.stops.find((st) => st.kind === 'farewell');
  const cleared = farewell ? clearStop(progress, from.id, farewell.id) : progress;
  return { ok: true, from, to: s.next, progress: { ...cleared, island: s.next.id, wind: 0 } };
}

// ---------- Family Raid bosses (one world: the raid uses the island bosses) ----------

/** Battle id of an island's boss, the same id stopFight gives it: `map-<islandId>-<bossStopId>`. */
export function islandBossId(story: StoryPack, islandId: string): string | null {
  const isl = story.islands.find((i) => i.id === islandId);
  const boss = isl?.stops.find((s) => s.kind === 'boss');
  return isl && boss ? `map-${isl.id}-${boss.id}` : null;
}

/** The island bosses of seas 1..maxSea, in trunk order: the weekly Family Raid rotates through these. */
export function raidBossPool(story: StoryPack, maxSea: number): string[] {
  const seas = story.arcs.flatMap((a) => a.seas);
  return story.islands
    .filter((i) => {
      const n = seas.indexOf(i.sea) + 1;
      return n >= 1 && n <= Math.max(1, maxSea);
    })
    .map((i) => islandBossId(story, i.id))
    .filter((id): id is string => id !== null);
}

/**
 * A raid boss's name and emoji from its id: an island boss (`map-<island>-<stop>`) or a pack boss
 * (older raids and events). undefined when the id matches neither.
 */
export function findRaidBoss(story: StoryPack, id: string): MonsterDef | undefined {
  for (const isl of story.islands) {
    const prefix = `map-${isl.id}-`;
    if (!id.startsWith(prefix)) continue;
    const stop = isl.stops.find((s) => s.id === id.slice(prefix.length) && s.kind === 'boss');
    if (stop) return stopFight(story, isl.id, stop.id) ?? undefined;
  }
  const m = MONSTERS.find((x) => x.id === id);
  return m?.boss ? m : undefined;
}
