import { describe, expect, it } from 'vitest';
import {
  CORE_PACK,
  MONSTERS,
  STORY,
  isBranchBeaten,
  islandStates,
  openStoryEvents,
  parseLiveEvent,
  pathStates,
  stopKey,
  trailStates,
  trunkIslands,
  validateStory,
  type StoryEvent,
  type StoryIsland,
  type StoryPack,
  type StoryStop,
} from '../src';

const monsterIds = new Set(MONSTERS.map((m) => m.id));
const bossIds = new Set(MONSTERS.filter((m) => m.boss).map((m) => m.id));
const hearthhaven = (): StoryIsland => STORY.islands.find((i) => i.id === 'hearthhaven')!;
const clearUpTo = (isl: StoryIsland, stopId: string): Set<string> => {
  const out = new Set<string>();
  for (const s of isl.stops) {
    out.add(stopKey(isl.id, s.id));
    if (s.id === stopId) break;
  }
  return out;
};
const level = (id: string): StoryStop => ({ id, kind: 'level', name: 'New Level', card: 'A brand new level. Go, hero!' });

describe('story tree content', () => {
  it('core story is valid: 1 arc, 5 seas, 15 islands, 10 cards per island', () => {
    expect(validateStory(STORY, monsterIds, bossIds)).toEqual([]);
    expect(STORY.arcs).toHaveLength(1);
    expect(STORY.seas).toHaveLength(5);
    expect(trunkIslands(STORY).map((i) => i.id)).toEqual(STORY.seas.flatMap((s) => s.islands));
    expect(trunkIslands(STORY)).toHaveLength(15);
    for (const isl of STORY.islands) {
      expect(isl.stops.map((s) => s.kind)).toEqual(['arrive', 'level', 'level', 'mini-boss', 'level', 'level', 'mini-boss', 'level', 'boss', 'farewell']);
    }
    expect(CORE_PACK.story).toBe(STORY);
  });

  it('catches broken trees', () => {
    const isl = hearthhaven();
    const bad: StoryPack = {
      ...STORY,
      islands: [
        ...STORY.islands.filter((i) => i.id !== 'hearthhaven'),
        { ...isl, sea: 'frostbite-sea', stops: [isl.stops[1]!, isl.stops[0]!, ...isl.stops.slice(2), { ...level('harbor') }] },
      ],
      events: [{ id: 'crumbcove', name: 'Clash', place: 'x', branch: 'x', opensAfter: 'atlantis', stops: [isl.stops[0]!, { ...isl.stops[8]!, monster: 'nobody' }, isl.stops[9]!] }],
    };
    const errors = validateStory(bad, monsterIds).join('\n');
    expect(errors).toContain('island hearthhaven: its sea frostbite-sea does not list it');
    expect(errors).toContain('island hearthhaven: stop 1 must be the arrive');
    expect(errors).toContain('island hearthhaven: duplicate stop harbor');
    expect(errors).toContain('island hearthhaven: stop 11 must be the farewell');
    expect(errors).toContain('event crumbcove: duplicate id crumbcove');
    expect(errors).toContain('event crumbcove: opensAfter unknown island atlantis');
    expect(errors).toContain('event crumbcove stop dust-witch: unknown monster nobody');
    expect(errors).toContain('event crumbcove: trail needs at least one level');
  });
});

describe('progress survives expansion', () => {
  it('a fresh island: the arrive stop is current, the rest locked', () => {
    const states = trailStates(hearthhaven(), new Set());
    expect(states[0]).toBe('current');
    expect(states.slice(1).every((s) => s === 'locked')).toBe(true);
  });

  it('a level added BEHIND a kid becomes a bonus stop and never re-locks their trail', () => {
    const isl = hearthhaven();
    const cleared = clearUpTo(isl, 'market-street'); // played through Level 3
    const grown: StoryIsland = { ...isl, stops: [...isl.stops.slice(0, 2), level('fish-market'), ...isl.stops.slice(2)] };
    expect(validateStory({ ...STORY, islands: STORY.islands.map((i) => (i.id === isl.id ? grown : i)) }, monsterIds)).toEqual([]);
    const byId = Object.fromEntries(grown.stops.map((s, i) => [s.id, trailStates(grown, cleared).at(i)]));
    expect(byId['fish-market']).toBe('bonus');
    expect(byId['market-street']).toBe('cleared');
    expect(byId['old-well']).toBe('current');
  });

  it('a level added AHEAD of a kid is just the next stop', () => {
    const isl = hearthhaven();
    const cleared = clearUpTo(isl, 'bakery');
    const grown: StoryIsland = { ...isl, stops: [...isl.stops.slice(0, 3), level('fish-market'), ...isl.stops.slice(3)] };
    const byId = Object.fromEntries(grown.stops.map((s, i) => [s.id, trailStates(grown, cleared).at(i)]));
    expect(byId['fish-market']).toBe('current');
    expect(byId['dust-devil']).toBe('locked');
  });

  it('levels added to a beaten island do not un-beat it', () => {
    const isl = hearthhaven();
    const cleared = clearUpTo(isl, 'set-sail');
    const grown: StoryIsland = { ...isl, stops: [...isl.stops.slice(0, 8), level('rooftops'), ...isl.stops.slice(8)] };
    expect(isBranchBeaten(grown, cleared)).toBe(true);
    expect(trailStates(grown, cleared).filter((s) => s === 'bonus')).toHaveLength(1);
  });

  it('islands: the next island is current after a boss; a new island added behind is a bonus', () => {
    const [first, second] = trunkIslands(STORY);
    const cleared = clearUpTo(first!, 'dust-witch');
    const states = islandStates(STORY, cleared);
    expect(states.at(0)?.state).toBe('cleared');
    expect(states.at(1)).toEqual({ island: second, state: 'current' });

    const extra: StoryIsland = { ...hearthhaven(), id: 'pebble-isle', name: 'Pebble Isle', sea: 'hearth-sea' };
    const grown: StoryPack = {
      ...STORY,
      islands: [...STORY.islands, extra],
      seas: STORY.seas.map((s) => (s.id === 'hearth-sea' ? { ...s, islands: ['pebble-isle', ...s.islands] } : s)),
    };
    expect(validateStory(grown, monsterIds)).toEqual([]);
    const grownStates = islandStates(grown, cleared);
    expect(grownStates.at(0)).toEqual({ island: extra, state: 'bonus' });
    expect(grownStates.at(2)?.state).toBe('current');
  });

  it('a new arc continues the trunk after the last island', () => {
    const extra: StoryIsland = { ...hearthhaven(), id: 'starfall-bay', name: 'Starfall Bay', sea: 'star-sea' };
    const grown: StoryPack = {
      ...STORY,
      arcs: [...STORY.arcs, { id: 'book-two', name: 'Book Two', seas: ['star-sea'], ending: 'The end, for now!' }],
      seas: [...STORY.seas, { id: 'star-sea', name: 'The Star Sea', opening: 'Twinkle, twinkle! A new sea.', islands: ['starfall-bay'] }],
      islands: [...STORY.islands, extra],
    };
    expect(validateStory(grown, monsterIds)).toEqual([]);
    expect(trunkIslands(grown).at(-1)?.id).toBe('starfall-bay');
  });
});

describe('event branches', () => {
  const event: StoryEvent = {
    id: 'frost-festival',
    name: 'Frost Festival',
    place: 'A snowy fair on the ice',
    branch: 'Jack Frost hid every mitten. Find them before the fair ends.',
    opensAfter: 'hearthhaven',
    stops: [
      { id: 'arrive', kind: 'arrive', name: 'Arrive', card: 'Welcome to the Frost Festival!' },
      level('ice-rink'),
      { id: 'jack-frost', kind: 'boss', name: 'Jack Frost', card: 'Jack Frost hid the mittens!' },
      { id: 'set-sail', kind: 'farewell', name: 'Set sail', card: 'Warm hands for everyone!' },
    ],
  };
  const withEvent: StoryPack = { ...STORY, events: [event] };

  it('an event trail validates and opens only while its live event points at it', () => {
    expect(validateStory(withEvent, monsterIds)).toEqual([]);
    const beatFirst = clearUpTo(hearthhaven(), 'dust-witch');
    expect(openStoryEvents(withEvent, 'frost-festival', beatFirst)).toEqual([event]);
    expect(openStoryEvents(withEvent, null, beatFirst)).toEqual([]);
    expect(openStoryEvents(withEvent, 'frost-festival', new Set())).toEqual([]);
  });

  it('event progress is its own branch and never touches the trunk', () => {
    const cleared = new Set([stopKey('frost-festival', 'arrive'), stopKey('frost-festival', 'ice-rink')]);
    expect(trailStates(event, cleared)).toEqual(['cleared', 'cleared', 'current', 'locked']);
    expect(islandStates(withEvent, cleared).at(0)?.state).toBe('current');
  });

  it('live event config only keeps a storyId that exists in the story tree', () => {
    const base = { id: 'winter', name: 'Winter', startsAt: '2026-12-20', endsAt: '2027-01-05' };
    expect(parseLiveEvent({ ...base, storyId: 'not-a-branch' })?.storyId).toBeNull();
    expect(parseLiveEvent(base)?.storyId).toBeNull();
  });
});

describe('path states', () => {
  it('marks gaps behind progress as bonus', () => {
    const cleared = new Set(['a', 'c']);
    expect(pathStates(['a', 'b', 'c', 'd', 'e'], (id) => cleared.has(id))).toEqual(['cleared', 'bonus', 'cleared', 'current', 'locked']);
  });
});

describe('island monster lists', () => {
  it('reject unknown monsters, bosses, repeats and empty lists', () => {
    const boss = MONSTERS.find((m) => m.boss)!.id;
    const isl = hearthhaven();
    const bad = (monsters: readonly string[]) =>
      validateStory({ ...STORY, islands: STORY.islands.map((i) => (i.id === isl.id ? { ...isl, monsters } : i)) }, monsterIds, bossIds).join('\n');
    expect(bad(['no-such-monster'])).toMatch(/unknown monster no-such-monster/);
    expect(bad([boss])).toMatch(/is a boss/);
    expect(bad(['dust-bunny', 'dust-bunny'])).toMatch(/listed twice/);
    expect(bad([])).toMatch(/monsters needs 1 to/);
  });
});
