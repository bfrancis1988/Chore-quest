import { describe, expect, it } from 'vitest';
import {
  COURAGE_CAP,
  addCourage,
  choreReward,
  levelForXp,
  totalXpForLevel,
  xpToNext,
  type Difficulty,
} from '../src';

describe('choreReward', () => {
  it('matches the contract reward table for every difficulty', () => {
    const table: Record<Difficulty, { xp: number; gold: number; stars: number; courage: number; raidDamage: number }> = {
      1: { xp: 20, gold: 10, stars: 1, courage: 1, raidDamage: 10 },
      2: { xp: 40, gold: 20, stars: 2, courage: 1, raidDamage: 20 },
      3: { xp: 60, gold: 30, stars: 3, courage: 1, raidDamage: 30 },
      4: { xp: 80, gold: 40, stars: 4, courage: 2, raidDamage: 40 },
      5: { xp: 100, gold: 50, stars: 5, courage: 2, raidDamage: 50 },
    };
    for (const d of [1, 2, 3, 4, 5] as const) expect(choreReward(d)).toEqual(table[d]);
  });

  it('applies the mastery multiplier to gold only, rounded', () => {
    expect(choreReward(3, { masteryMultiplier: 0.5 })).toEqual({ xp: 60, gold: 15, stars: 3, courage: 1, raidDamage: 30 });
    expect(choreReward(1, { masteryMultiplier: 0.5 }).gold).toBe(5);
    expect(choreReward(5, { masteryMultiplier: 0.33 }).gold).toBe(17); // round(16.5)
  });

  it('rejects invalid difficulty and multipliers', () => {
    expect(() => choreReward(0 as Difficulty)).toThrow(RangeError);
    expect(() => choreReward(6 as Difficulty)).toThrow(RangeError);
    expect(() => choreReward(2.5 as Difficulty)).toThrow(RangeError);
    expect(() => choreReward(2, { masteryMultiplier: -1 })).toThrow(RangeError);
  });
});

describe('addCourage', () => {
  it('caps at 10', () => {
    expect(COURAGE_CAP).toBe(10);
    expect(addCourage(3, 2)).toEqual({ courage: 5, overflowGold: 0 });
    expect(addCourage(9, 1)).toEqual({ courage: 10, overflowGold: 0 });
  });

  it('converts each point over the cap to 5 Gold', () => {
    expect(addCourage(9, 2)).toEqual({ courage: 10, overflowGold: 5 });
    expect(addCourage(10, 2)).toEqual({ courage: 10, overflowGold: 10 });
    expect(addCourage(0, 13)).toEqual({ courage: 10, overflowGold: 15 });
  });

  it('never lowers courage (no decay) and rejects bad input', () => {
    expect(addCourage(12, 1)).toEqual({ courage: 12, overflowGold: 5 });
    expect(() => addCourage(5, -1)).toThrow(RangeError);
    expect(() => addCourage(-1, 1)).toThrow(RangeError);
  });
});

describe('level curve', () => {
  it('xpToNext = 150 + 50 x level', () => {
    expect(xpToNext(1)).toBe(200);
    expect(xpToNext(2)).toBe(250);
    expect(xpToNext(10)).toBe(650);
    expect(() => xpToNext(0)).toThrow(RangeError);
  });

  it('levelForXp starts at level 1 and walks the curve', () => {
    expect(levelForXp(0)).toEqual({ level: 1, intoLevel: 0, toNext: 200 });
    expect(levelForXp(199)).toEqual({ level: 1, intoLevel: 199, toNext: 200 });
    expect(levelForXp(200)).toEqual({ level: 2, intoLevel: 0, toNext: 250 });
    expect(levelForXp(450)).toEqual({ level: 3, intoLevel: 0, toNext: 300 });
    expect(levelForXp(500)).toEqual({ level: 3, intoLevel: 50, toNext: 300 });
  });

  it('totalXpForLevel agrees with levelForXp', () => {
    expect(totalXpForLevel(1)).toBe(0);
    expect(totalXpForLevel(10)).toBe(3600);
    for (let level = 1; level <= 60; level += 1) {
      const total = totalXpForLevel(level);
      expect(levelForXp(total).level).toBe(level);
      expect(levelForXp(total).intoLevel).toBe(0);
      if (total > 0) expect(levelForXp(total - 1).level).toBe(level - 1);
    }
  });

  it('rejects negative or fractional xp', () => {
    expect(() => levelForXp(-1)).toThrow(RangeError);
    expect(() => levelForXp(1.5)).toThrow(RangeError);
  });
});
