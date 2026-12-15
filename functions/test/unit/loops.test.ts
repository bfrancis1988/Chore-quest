import { EMPTY_LOOP_PROGRESS, loopDayOf, type LoopGrant } from '@chore-legends/engine';
import { describe, expect, it } from 'vitest';
import { applyLoopGrant, countLoopActivity, eventLedgerId } from '../../src/logic/loops';
import { starterHero } from '../../src/model';

const schedule = { chores: [{ difficulty: 2 as const, schedule: { type: 'daily' as const } }, { difficulty: 3 as const, schedule: { type: 'daily' as const } }], restDays: [] };
const monday = loopDayOf(2026, 12, 14);

describe('event loop bonuses on the server', () => {
  it('adds Gold, Shards, chest items and a title once', () => {
    const grant: LoopGrant = {
      key: 'season_s5',
      source: 'season',
      eventId: 's5',
      name: 'Season goal',
      gold: 10,
      shards: 3,
      chests: [{ slot: 'weapon', tier: 2, shards: 5 }],
      title: 'Steady Hero',
    };
    const hero = starterHero();
    const after = applyLoopGrant(hero, grant);
    expect(after.gold).toBe(hero.gold + 10);
    expect(after.shards).toBe(hero.shards + 8);
    expect(after.gear.weapon.tier).toBe(2);
    expect(after.titles).toEqual(['Steady Hero']);
    expect(applyLoopGrant(after, grant).titles).toEqual(['Steady Hero']);
    expect(eventLedgerId('kid1', grant)).toBe('event_kid1_season_s5');
  });

  it('does nothing while both loops are off', () => {
    const hero = starterHero();
    const out = countLoopActivity(hero, { progress: EMPTY_LOOP_PROGRESS, schedule }, { daily: false, weekly: false }, 'kid1', { day: monday, chore: { difficulty: 3, stars: 3 } }, monday);
    expect(out).toMatchObject({ hero, grants: [], changed: false });
  });

  it('pays Monday Kickoff on the second chore', () => {
    const on = { daily: true, weekly: false };
    const first = countLoopActivity(starterHero(), { progress: EMPTY_LOOP_PROGRESS, schedule }, on, 'kid1', { day: monday, chore: { difficulty: 2, stars: 2 } }, monday);
    expect(first.grants).toHaveLength(0);
    const second = countLoopActivity(first.hero, { progress: first.progress, schedule }, on, 'kid1', { day: monday, chore: { difficulty: 3, stars: 3 } }, monday);
    expect(second.grants.map((g) => g.eventId)).toEqual(['monday-kickoff']);
    expect(second.hero.gold).toBe(first.hero.gold + 10);
  });
});
