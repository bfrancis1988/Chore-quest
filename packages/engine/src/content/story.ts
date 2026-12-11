// The story tree: the map's islands, their trails and the read-aloud story cards.
// Source of truth = content/packs/core/story.json (built into the content pack).
//
//   trunk   = arcs, each a run of seas. New arcs are added at the end ("Book 2").
//   branch  = an island: a trail of stops, each stop with one story card.
//   sub-branch = a stop on a trail: arrive, levels, mini bosses, the boss, the farewell.
//   events  = side branches with their own trail, switched on by the live event config.
//
// Built to grow without breaking saved progress:
//   - Everything is keyed by stable slug ids, never by position. Progress stores cleared stop keys.
//   - Trails can be any length. A stop added BEHIND a kid's progress opens as a bonus stop, so it
//     never re-locks anything; a stop added AHEAD of them is simply the next one on the trail.
//   - The same rule holds for islands: an island added behind a kid opens as a bonus island.

export type StopKind = 'arrive' | 'level' | 'mini-boss' | 'boss' | 'farewell';

export interface StoryStop {
  /** Slug, unique within its trail. Never change once shipped (saved progress uses it). */
  readonly id: string;
  readonly kind: StopKind;
  /** Short label on the map, e.g. "The Harbor". */
  readonly name: string;
  /** Optional face for the map stop (mini bosses and bosses), until painted art exists. */
  readonly emoji?: string;
  /** Read-aloud story card, about 10 seconds. */
  readonly card: string;
  /** Optional monster id from the pack for this stop's fight. */
  readonly monster?: string;
}

export interface StoryIsland {
  /** Slug, unique across islands and events. Never change once shipped. */
  readonly id: string;
  readonly name: string;
  /** Sea id. */
  readonly sea: string;
  /** One line about the place, for the map. */
  readonly place: string;
  /** One-line summary of the island's story (the branch). */
  readonly branch: string;
  /**
   * The island's own regular monsters (pack ids, not bosses). Its level stops take them in turn.
   * Optional: an island without a list fights regular monsters of its sea's tier.
   */
  readonly monsters?: readonly string[];
  /** The trail, in play order: arrive, levels and mini bosses, boss, farewell. */
  readonly stops: readonly StoryStop[];
}

export interface StorySea {
  readonly id: string;
  readonly name: string;
  /** Story card played when the ship first enters this sea. */
  readonly opening: string;
  /** Island ids, in play order. */
  readonly islands: readonly string[];
}

export interface StoryArc {
  /** A run of the trunk. Later arcs continue the story after the earlier ones. */
  readonly id: string;
  readonly name: string;
  /** Sea ids, in play order. */
  readonly seas: readonly string[];
  /** Story card played after the arc's last boss. */
  readonly ending: string;
}

export interface StoryEvent {
  /** Slug, unique across islands and events. Matched by the live event config's storyId. */
  readonly id: string;
  readonly name: string;
  readonly place: string;
  readonly branch: string;
  /** The event's own regular monsters, as on islands. */
  readonly monsters?: readonly string[];
  /** Island whose boss must be beaten before this event shows; null = open to everyone. */
  readonly opensAfter: string | null;
  readonly stops: readonly StoryStop[];
}

export interface StoryPack {
  readonly arcs: readonly StoryArc[];
  readonly seas: readonly StorySea[];
  readonly islands: readonly StoryIsland[];
  readonly events: readonly StoryEvent[];
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_TRAIL_STOPS = 30;

/** Most regular monsters one island or event may list. */
export const MAX_BRANCH_MONSTERS = 6;

/**
 * Checks the story tree. Returns problems (empty = valid). monsterIds = the pack's monster ids;
 * bossIds = the pack's boss ids (a branch's regular-monster list may not hold a boss).
 */
export function validateStory(story: StoryPack, monsterIds: ReadonlySet<string>, bossIds: ReadonlySet<string> = new Set()): string[] {
  const errors: string[] = [];
  const text = (label: string, v: string, max: number): void => {
    if (v.trim().length === 0) errors.push(`${label}: empty text`);
    if (v.length > max) errors.push(`${label}: longer than ${max} characters`);
  };
  const slug = (label: string, id: string): void => {
    if (!SLUG.test(id)) errors.push(`${label}: id must be lowercase-with-dashes`);
  };

  const trail = (label: string, stops: readonly StoryStop[]): void => {
    if (stops.length < 3 || stops.length > MAX_TRAIL_STOPS) errors.push(`${label}: trail needs 3 to ${MAX_TRAIL_STOPS} stops`);
    const seen = new Set<string>();
    stops.forEach((s, i) => {
      slug(`${label} stop ${s.id}`, s.id);
      if (seen.has(s.id)) errors.push(`${label}: duplicate stop ${s.id}`);
      seen.add(s.id);
      text(`${label} stop ${s.id} name`, s.name, 32);
      text(`${label} stop ${s.id} card`, s.card, 320);
      if (s.emoji !== undefined && s.emoji.trim().length === 0) errors.push(`${label} stop ${s.id}: empty emoji`);
      if (s.monster !== undefined && !monsterIds.has(s.monster)) errors.push(`${label} stop ${s.id}: unknown monster ${s.monster}`);
      const last = stops.length - 1;
      const want: StopKind | null = i === 0 ? 'arrive' : i === last ? 'farewell' : i === last - 1 ? 'boss' : null;
      if (want !== null && s.kind !== want) errors.push(`${label}: stop ${i + 1} must be the ${want}`);
      if (want === null && s.kind !== 'level' && s.kind !== 'mini-boss') errors.push(`${label}: stop ${s.id} must be a level or mini boss`);
    });
    if (!stops.some((s) => s.kind === 'level')) errors.push(`${label}: trail needs at least one level`);
  };

  const roster = (label: string, monsters: readonly string[] | undefined): void => {
    if (monsters === undefined) return;
    if (monsters.length === 0 || monsters.length > MAX_BRANCH_MONSTERS) errors.push(`${label}: monsters needs 1 to ${MAX_BRANCH_MONSTERS} ids`);
    const seen = new Set<string>();
    for (const m of monsters) {
      if (!monsterIds.has(m)) errors.push(`${label}: unknown monster ${m}`);
      if (bossIds.has(m)) errors.push(`${label}: monster ${m} is a boss`);
      if (seen.has(m)) errors.push(`${label}: monster ${m} listed twice`);
      seen.add(m);
    }
  };

  // Ids are shared across islands and events because both key saved progress.
  const branchIds = new Set<string>();
  const branchId = (label: string, id: string): void => {
    slug(label, id);
    if (branchIds.has(id)) errors.push(`${label}: duplicate id ${id}`);
    branchIds.add(id);
  };

  const seaIds = new Set(story.seas.map((s) => s.id));
  const islandIds = new Set(story.islands.map((i) => i.id));

  if (story.arcs.length === 0) errors.push('story: needs at least one arc');
  const seaInArc = new Map<string, string>();
  const arcIds = new Set<string>();
  for (const a of story.arcs) {
    slug(`arc ${a.id}`, a.id);
    if (arcIds.has(a.id)) errors.push(`arcs: duplicate id ${a.id}`);
    arcIds.add(a.id);
    text(`arc ${a.id} name`, a.name, 40);
    text(`arc ${a.id} ending`, a.ending, 360);
    if (a.seas.length === 0) errors.push(`arc ${a.id}: has no seas`);
    for (const s of a.seas) {
      if (!seaIds.has(s)) errors.push(`arc ${a.id}: unknown sea ${s}`);
      if (seaInArc.has(s)) errors.push(`sea ${s}: in arcs ${seaInArc.get(s)} and ${a.id}`);
      seaInArc.set(s, a.id);
    }
  }

  const islandInSea = new Map<string, string>();
  const seenSeas = new Set<string>();
  for (const s of story.seas) {
    slug(`sea ${s.id}`, s.id);
    if (seenSeas.has(s.id)) errors.push(`seas: duplicate id ${s.id}`);
    seenSeas.add(s.id);
    text(`sea ${s.id} name`, s.name, 40);
    text(`sea ${s.id} opening`, s.opening, 360);
    if (!seaInArc.has(s.id)) errors.push(`sea ${s.id}: not in any arc`);
    if (s.islands.length === 0) errors.push(`sea ${s.id}: has no islands`);
    for (const i of s.islands) {
      if (!islandIds.has(i)) errors.push(`sea ${s.id}: unknown island ${i}`);
      if (islandInSea.has(i)) errors.push(`island ${i}: in seas ${islandInSea.get(i)} and ${s.id}`);
      islandInSea.set(i, s.id);
    }
  }

  for (const isl of story.islands) {
    branchId(`island ${isl.id}`, isl.id);
    text(`island ${isl.id} name`, isl.name, 32);
    text(`island ${isl.id} place`, isl.place, 60);
    text(`island ${isl.id} branch`, isl.branch, 200);
    if (islandInSea.get(isl.id) !== isl.sea) errors.push(`island ${isl.id}: its sea ${isl.sea} does not list it`);
    trail(`island ${isl.id}`, isl.stops);
    roster(`island ${isl.id}`, isl.monsters);
  }

  for (const ev of story.events) {
    branchId(`event ${ev.id}`, ev.id);
    text(`event ${ev.id} name`, ev.name, 40);
    text(`event ${ev.id} place`, ev.place, 60);
    text(`event ${ev.id} branch`, ev.branch, 200);
    if (ev.opensAfter !== null && !islandIds.has(ev.opensAfter)) errors.push(`event ${ev.id}: opensAfter unknown island ${ev.opensAfter}`);
    trail(`event ${ev.id}`, ev.stops);
    roster(`event ${ev.id}`, ev.monsters);
  }
  return errors;
}

// ---------------------------------------------------------------------------------------------
// Progress. Saved progress is a set of cleared stop keys, "<island or event id>:<stop id>".

export type PathState = 'cleared' | 'current' | 'bonus' | 'locked';

export function stopKey(branchId: string, stopId: string): string {
  return `${branchId}:${stopId}`;
}

/**
 * States for an ordered path given which entries are cleared.
 * - cleared: done.
 * - current: the next one to play (the first uncleared entry after the furthest cleared one).
 * - bonus:   uncleared but behind the furthest cleared entry, i.e. added after the kid passed it.
 *            Playable, never blocking.
 * - locked:  ahead of current.
 */
export function pathStates(ids: readonly string[], isCleared: (id: string) => boolean): PathState[] {
  let furthest = -1;
  ids.forEach((id, i) => {
    if (isCleared(id)) furthest = i;
  });
  let current = false;
  return ids.map((id, i) => {
    if (isCleared(id)) return 'cleared';
    if (i < furthest) return 'bonus';
    if (!current) {
      current = true;
      return 'current';
    }
    return 'locked';
  });
}

interface Trail {
  readonly id: string;
  readonly stops: readonly StoryStop[];
}

/** Each stop's state on an island or event trail. */
export function trailStates(branch: Trail, cleared: ReadonlySet<string>): PathState[] {
  return pathStates(
    branch.stops.map((s) => s.id),
    (id) => cleared.has(stopKey(branch.id, id)),
  );
}

/** An island or event is beaten once its boss stop is cleared (stops added later stay as bonus). */
export function isBranchBeaten(branch: Trail, cleared: ReadonlySet<string>): boolean {
  const boss = branch.stops.find((s) => s.kind === 'boss');
  return boss !== undefined && cleared.has(stopKey(branch.id, boss.id));
}

/** Islands in trunk order: arcs, then their seas, then each sea's islands. */
export function trunkIslands(story: StoryPack): StoryIsland[] {
  const byId = new Map(story.islands.map((i) => [i.id, i] as const));
  const seas = new Map(story.seas.map((s) => [s.id, s] as const));
  return story.arcs.flatMap((a) => a.seas.flatMap((s) => (seas.get(s)?.islands ?? []).flatMap((i) => byId.get(i) ?? [])));
}

/**
 * Each island's state along the trunk. 'current' is the island being played or sailed to.
 * Whether the ship may sail there yet (sail full) is decided by the server, not here.
 */
export function islandStates(story: StoryPack, cleared: ReadonlySet<string>): { island: StoryIsland; state: PathState }[] {
  const islands = trunkIslands(story);
  const states = pathStates(
    islands.map((i) => i.id),
    (id) => {
      const isl = islands.find((i) => i.id === id);
      return isl !== undefined && isBranchBeaten(isl, cleared);
    },
  );
  return islands.map((island, i) => ({ island, state: states.at(i) ?? 'locked' }));
}

/** Story events open to this kid now: the live event points at them and their opensAfter island is beaten. */
export function openStoryEvents(story: StoryPack, liveStoryId: string | null, cleared: ReadonlySet<string>): StoryEvent[] {
  if (liveStoryId === null) return [];
  const islands = new Map(story.islands.map((i) => [i.id, i] as const));
  return story.events.filter((ev) => {
    if (ev.id !== liveStoryId) return false;
    if (ev.opensAfter === null) return true;
    const isl = islands.get(ev.opensAfter);
    return isl !== undefined && isBranchBeaten(isl, cleared);
  });
}
