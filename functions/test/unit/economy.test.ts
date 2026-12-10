import { BattleError, CHAPTERS, autoBattle, getMonster, type BattleAction } from '@chore-legends/engine';
import { describe, expect, it } from 'vitest';
import { applyXpGold, buyGearFor, grantCourage, heroSnapshot, refundStars, settleBattle, spendStars, startBattleFor } from '../../src/logic/economy';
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
    expect(s.rewards).toEqual({ xp: 6, gold: 8 });
  });

  it('an unfinished replay counts as a loss with half gold', () => {
    const s = settleBattle(42, heroSnapshot(starterHero(), 'mage'), monster, ['strike']);
    expect(s.status).toBe('lost');
    expect(s.rewards).toEqual({ xp: 1, gold: 4 });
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
  it('buys tiers in order with gold', () => {
    const rich = { ...starterHero(), gold: 600 };
    const t1 = buyGearFor(rich, 'weapon', 1);
    expect(t1.ok && t1.hero.gear.weapon).toBe(1);
    expect(t1.ok && t1.hero.gold).toBe(450);
    expect(buyGearFor(rich, 'weapon', 2)).toEqual({ ok: false, reason: 'tier-out-of-order' });
    expect(buyGearFor({ ...starterHero(), gold: 10 }, 'helm', 1)).toEqual({ ok: false, reason: 'not-enough-gold' });
    if (!t1.ok) throw new Error('should buy');
    expect(buyGearFor(t1.hero, 'weapon', 1)).toEqual({ ok: false, reason: 'already-owned' });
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
