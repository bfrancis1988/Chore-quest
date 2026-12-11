import { describe, expect, it } from 'vitest';

import { parseAppConfig, parseChore, parseCompletion, parseFamily, parseHero, parseRaid, toMillis } from './models';

const ts = (ms: number) => ({ toMillis: () => ms });

describe('parsers', () => {
  it('ads default to OFF unless config/app.adsEnabled is exactly true', () => {
    expect(parseAppConfig(undefined).adsEnabled).toBe(false);
    expect(parseAppConfig({}).adsEnabled).toBe(false);
    expect(parseAppConfig({ adsEnabled: 'true' }).adsEnabled).toBe(false);
    expect(parseAppConfig({ adsEnabled: true }).adsEnabled).toBe(true);
  });

  it('reads Firestore timestamps as epoch ms', () => {
    expect(toMillis(ts(42))).toBe(42);
    expect(toMillis(null)).toBeNull();
    const fam = parseFamily('f1', {
      name: 'Rivera',
      premium: { active: true, plan: 'annual', expiresAt: ts(1000) },
      settings: { timeZone: 'America/Chicago' },
    });
    expect(fam.premium).toEqual({ active: true, plan: 'annual', expiresAt: 1000 });
    expect(fam.settings.timeZone).toBe('America/Chicago');
  });

  it('sanitizes chores and hero docs', () => {
    const chore = parseChore('c1', { title: 'Make bed', difficulty: 9, schedule: { type: 'daily', days: [1, 9, 'x'] } });
    expect(chore.difficulty).toBe(1);
    expect(chore.schedule).toEqual({ type: 'daily', days: [1] });
    expect(chore.active).toBe(true);

    const hero = parseHero('m1', { level: 3, gold: 120, gear: { weapon: 2, armor: 7 } });
    // Pre-3.0 gear is read through the engine: bare tiers, armor maps to chest, a bad tier is starter gear.
    expect(hero.gear.weapon).toEqual({ tier: 2, level: 1 });
    expect(hero.gear.chest).toEqual({ tier: 0, level: 1 });
    expect(hero.bag.boots).toEqual([0, 0, 0, 0, 0]);
    expect(hero.shards).toBe(0);
    expect(parseCompletion('c1', { status: 'approved', chest: { slot: 'boots', tier: 1 } }).chest).toEqual({ slot: 'boots', tier: 1 });
    expect(parseCompletion('c2', { status: 'approved', chest: { slot: 'helm', tier: 1 } }).chest).toBeNull();
    expect(hero.lastPatrolDay).toBeNull();
  });

  it('keeps only numeric raid damage entries', () => {
    const raid = parseRaid('2026-W50', { bossId: 'b', hp: 10, maxHp: 20, damageBy: { a: 5, b: 'x' }, caps: { a: 24 } });
    expect(raid.damageBy).toEqual({ a: 5 });
    expect(raid.caps).toEqual({ a: 24 });
    expect(raid.defeatedAt).toBeNull();
  });
});
