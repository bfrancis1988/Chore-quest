import { BattleError, CHAPTERS, autoBattle, getMonster, type BattleAction } from '@chore-legends/engine';
import { describe, expect, it } from 'vitest';
import { applyXpGold, gearActionFor, grantCourage, grantLoot, heroSnapshot, refundStars, settleBattle, spendStars, startBattleFor } from '../../src/logic/economy';
import { starterHero } from '../../src/model';

const monster = CHAPTERS[0]?.monsters[0];
if (!monster) throw new Error('no monster');

describe('battles', () => {
  it('patrol is free once per local day, otherwise 1 courage', () => {
    const hero = starterHero();
    const p = startBattleFor(hero, '2026-12-09', true);
    expect(p.ok && p.hero.lastPatrolDay).toBe('2026-12-09');
    expect(p.ok && p.hero.courage).toBe(hero.courage);
    if (!p.ok) throw new Error('patrol should start');
    expect(startBattleFor(p.hero, '2026-12-09', true)).toEqual({ ok: false, reason: 'patrol-used-today' });
    const c = startBattleFor(p.hero, '2026-12-09', false);
    expect(c.ok && c.delta.courage).toBe(-1);
    expect(startBattleFor({ ...hero, courage: 0 }, '2026-12-09', false)).toEqual({ ok: false, reason: 'not-enough-courage' });
  });

  it('settles with the stored snapshot: a won replay pays win rewards once computed', () => {
    const snap = heroSnapshot(starterHero(), 'knight');
    const played = autoBattle({ seed: 42, hero: snap, monster });
    const actions: BattleAction[] = played.log.filter((l) => l.actor === 'hero').map((l) => (l.move === 'attack' ? 'strike' : l.move));
    const s = settleBattle(42, snap, monster, actions);
    expect(s.won).toBe(true);
    expect(s.status).toBe('won');
    expect(s.rewards).toEqual({ xp: 6, gold: 8, shards: 1 });
    // The drop comes from the battle seed, so the server and a replay always agree.
    expect(s.drop).toEqual(settleBattle(42, snap, monster, actions).drop);
  });

  it('an unfinished replay counts as a loss with half gold', () => {
    const s = settleBattle(42, heroSnapshot(starterHero(), 'mage'), monster, ['strike']);
    expect(s.status).toBe('lost');
    expect(s.rewards).toEqual({ xp: 1, gold: 4, shards: 0 });
    expect(s.drop).toBeNull();
  });

  it('illegal action lists throw BattleError', () => {
    const snap = heroSnapshot(starterHero(), 'ranger');
    expect(() => settleBattle(1, snap, monster, ['companion'])).toThrow(BattleError); // pet is an egg
    expect(() => settleBattle(1, snap, monster, ['skill', 'skill'])).toThrow(BattleError);
    expect(() => settleBattle(1, snap, monster, Array.from({ length: 31 }, (): BattleAction => 'strike'))).toThrow(BattleError);
  });

  it('applyXpGold recomputes the level', () => {
    expect(applyXpGold(starterHero(), 200, 8)).toMatchObject({ xp: 200, level: 2, gold: 8 });
  });

  it('monster ids round-trip through getMonster', () => {
    expect(getMonster(monster.id)).toEqual(monster);
  });
});

describe('gear and stars', () => {
  it('gear actions: buy, combine, equip, level up, salvage', () => {
    let hero = { ...starterHero(), gold: 1000, shards: 0 };
    // Buy three Common boots: the first one equips itself, two stay spare.
    for (let i = 0; i < 3; i++) {
      const r = gearActionFor(hero, 'buy', 'boots', null, 1);
      if (!r.ok) throw new Error(r.reason);
      expect(r.delta.gold).toBe(-120);
      hero = r.hero;
    }
    expect(hero.gold).toBe(1000 - 360);
    expect(hero.gear.boots).toEqual({ tier: 1, level: 1 });
    expect(hero.bag.boots[0]).toBe(2);
    expect(gearActionFor(hero, 'combine', 'boots', 1, 1)).toEqual({ ok: false, reason: 'not-enough-items' });
    hero = { ...hero, bag: { ...hero.bag, boots: [3, 0, 0, 0, 0] } };
    const c = gearActionFor(hero, 'combine', 'boots', 1, 1);
    if (!c.ok) throw new Error(c.reason);
    expect(c.hero.bag.boots).toEqual([0, 1, 0, 0, 0]);
    const e = gearActionFor(c.hero, 'equip', 'boots', 2, 1);
    if (!e.ok) throw new Error(e.reason);
    expect(e.hero.gear.boots.tier).toBe(2);
    expect(e.hero.bag.boots).toEqual([1, 0, 0, 0, 0]);
    expect(gearActionFor(e.hero, 'levelUp', 'boots', null, 1)).toEqual({ ok: false, reason: 'not-enough-shards' });
    const sv = gearActionFor(e.hero, 'salvage', 'boots', 1, 1);
    if (!sv.ok) throw new Error(sv.reason);
    expect(sv.shardsDelta).toBe(2);
    const lv = gearActionFor({ ...sv.hero, shards: 10 }, 'levelUp', 'boots', null, 1);
    if (!lv.ok) throw new Error(lv.reason);
    expect(lv.hero.gear.boots.level).toBe(2);
    expect(lv.delta.gold).toBe(-40);
    expect(lv.shardsDelta).toBe(-4);
    expect(gearActionFor(hero, 'equip', 'boots', null, 1)).toEqual({ ok: false, reason: 'missing-tier' });
  });

  it('loot adds shards and auto-equips better items', () => {
    const h = grantLoot(starterHero(), 3, { slot: 'shield', tier: 2 });
    expect(h.shards).toBe(3);
    expect(h.gear.shield.tier).toBe(2);
    expect(grantLoot(h, 0, { slot: 'shield', tier: 1 }).bag.shield[0]).toBe(1);
  });

  it('spends and refunds stars', () => {
    const h = { ...starterHero(), stars: 10 };
    const s = spendStars(h, 7);
    expect(s.ok && s.hero.stars).toBe(3);
    expect(spendStars(h, 11)).toEqual({ ok: false, reason: 'not-enough-stars' });
    if (!s.ok) throw new Error('should spend');
    expect(refundStars(s.hero, 7).hero.stars).toBe(10);
  });

  it('ad courage respects the cap and overflows to gold', () => {
    expect(grantCourage({ ...starterHero(), courage: 3 }, 1).delta).toEqual({ xp: 0, gold: 0, stars: 0, courage: 1 });
    const full = grantCourage({ ...starterHero(), courage: 10, gold: 1 }, 1);
    expect(full.delta).toEqual({ xp: 0, gold: 5, stars: 0, courage: 0 });
    expect(full.hero).toMatchObject({ courage: 10, gold: 6 });
  });
});
