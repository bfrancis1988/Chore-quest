import { describe, expect, it } from 'vitest';
import {
  FULL_GEAR_SET_COST,
  GEAR_PRICES,
  GEAR_SLOTS,
  STARTER_GEAR,
  canBuyGear,
  checkGearPurchase,
  companionDamage,
  hasFullGear,
  heroStats,
  petStage,
  type HeroGear,
} from '../src';

describe('heroStats', () => {
  it('base stats with starter gear (no class bonus)', () => {
    expect(heroStats(1, 'rogue', STARTER_GEAR)).toEqual({ maxHp: 72, attack: 9, defense: 3, skill: 16, critChance: 0.25, skillHeal: 0 });
    expect(heroStats(10, 'healer', STARTER_GEAR)).toEqual({ maxHp: 198, attack: 36, defense: 12, skill: 65, critChance: 0.1, skillHeal: 40 });
  });

  it('knight: +20% hp, +2 def', () => {
    expect(heroStats(10, 'knight', STARTER_GEAR)).toEqual({ maxHp: 216, attack: 36, defense: 14, skill: 65, critChance: 0.1, skillHeal: 0 });
  });

  it('mage: +25% skill damage', () => {
    // skill = round(36 x 1.8 x 1.25) = 81
    expect(heroStats(10, 'mage', STARTER_GEAR)).toEqual({ maxHp: 180, attack: 36, defense: 12, skill: 75, critChance: 0.1, skillHeal: 0 });
  });

  it('ranger: +10% attack and 15% crit', () => {
    // attack = round(36 x 1.1) = 40, skill = round(40 x 1.8) = 72
    expect(heroStats(10, 'ranger', STARTER_GEAR)).toEqual({ maxHp: 180, attack: 40, defense: 12, skill: 72, critChance: 0.15, skillHeal: 0 });
  });

  it('gear tiers add weapon/armor/helm/charm bonuses', () => {
    const t1: HeroGear = { weapon: 1, armor: 1, helm: 1, charm: 1 };
    const t2: HeroGear = { weapon: 2, armor: 2, helm: 2, charm: 2 };
    const t3: HeroGear = { weapon: 3, armor: 3, helm: 3, charm: 3 };
    // level 10 base: hp 180, atk 36, def 12
    expect(heroStats(10, 'rogue', t1)).toMatchObject({ maxHp: 190, attack: 39, defense: 14, skill: Math.round(39 * 1.8 * 1.05) });
    expect(heroStats(10, 'rogue', t2)).toMatchObject({ maxHp: 205, attack: 43, defense: 17, skill: Math.round(43 * 1.8 * 1.1) });
    expect(heroStats(10, 'rogue', t3)).toMatchObject({ maxHp: 225, attack: 48, defense: 21, skill: Math.round(48 * 1.8 * 1.15) });
    // class bonuses apply on top of gear
    expect(heroStats(10, 'knight', t3)).toMatchObject({ maxHp: 270, defense: 23 });
    expect(heroStats(10, 'mage', t3).skill).toBe(Math.round(48 * 1.8 * 1.3));
  });

  it('rejects bad level or gear', () => {
    expect(() => heroStats(0, 'knight', STARTER_GEAR)).toThrow(RangeError);
    expect(() => heroStats(1, 'knight', { ...STARTER_GEAR, weapon: 4 as 3 })).toThrow(RangeError);
  });
});

describe('gear shop', () => {
  it('prices: 150 / 400 / 900 per slot, full set 5,800', () => {
    expect(GEAR_PRICES).toEqual({ 1: 150, 2: 400, 3: 900 });
    expect(FULL_GEAR_SET_COST).toBe(5800);
    let total = 0;
    for (const _slot of GEAR_SLOTS) for (const t of [1, 2, 3] as const) total += GEAR_PRICES[t];
    expect(total).toBe(5800);
  });

  it('tiers must be bought in order', () => {
    expect(canBuyGear(STARTER_GEAR, 'weapon', 1, 150)).toBe(true);
    expect(canBuyGear(STARTER_GEAR, 'weapon', 2, 10_000)).toBe(false);
    expect(canBuyGear(STARTER_GEAR, 'weapon', 3, 10_000)).toBe(false);
    const g: HeroGear = { ...STARTER_GEAR, weapon: 1 };
    expect(canBuyGear(g, 'weapon', 2, 400)).toBe(true);
    expect(canBuyGear(g, 'weapon', 1, 10_000)).toBe(false);
    expect(checkGearPurchase(g, 'weapon', 1, 10_000)).toEqual({ ok: false, reason: 'already-owned', price: 150 });
    expect(checkGearPurchase(STARTER_GEAR, 'helm', 3, 10_000)).toEqual({ ok: false, reason: 'tier-out-of-order', price: 900 });
  });

  it('needs enough gold', () => {
    expect(canBuyGear(STARTER_GEAR, 'charm', 1, 149)).toBe(false);
    expect(checkGearPurchase(STARTER_GEAR, 'charm', 1, 149)).toEqual({ ok: false, reason: 'not-enough-gold', price: 150 });
    expect(checkGearPurchase(STARTER_GEAR, 'charm', 1, 150)).toEqual({ ok: true, price: 150 });
  });

  it('rejects invalid tiers and slots', () => {
    expect(checkGearPurchase(STARTER_GEAR, 'armor', 0, 10_000)).toMatchObject({ ok: false, reason: 'invalid-tier' });
    expect(checkGearPurchase(STARTER_GEAR, 'armor', 4, 10_000)).toMatchObject({ ok: false, reason: 'invalid-tier' });
    expect(checkGearPurchase(STARTER_GEAR, 'boots' as 'armor', 1, 10_000)).toMatchObject({ ok: false, reason: 'invalid-slot' });
  });

  it('hasFullGear', () => {
    expect(hasFullGear(STARTER_GEAR)).toBe(false);
    expect(hasFullGear({ weapon: 3, armor: 3, helm: 3, charm: 3 })).toBe(true);
  });
});

describe('pet', () => {
  it('stages by lifetime approved chores', () => {
    expect(petStage(0)).toBe(0);
    expect(petStage(24)).toBe(0);
    expect(petStage(25)).toBe(1);
    expect(petStage(74)).toBe(1);
    expect(petStage(75)).toBe(2);
    expect(petStage(149)).toBe(2);
    expect(petStage(150)).toBe(3);
    expect(petStage(10_000)).toBe(3);
  });

  it('companion damage = 4 + 3 x stage', () => {
    expect([0, 1, 2, 3].map((s) => companionDamage(s as 0 | 1 | 2 | 3))).toEqual([4, 7, 10, 13]);
  });
});

describe('all five classes are playable', () => {
  it('PLAYABLE_CLASSES lists all five and isPlayableClass accepts them', async () => {
    const { PLAYABLE_CLASSES, isPlayableClass } = await import('../src/hero.js');
    expect(PLAYABLE_CLASSES).toEqual(['knight', 'mage', 'ranger', 'rogue', 'healer']);
    for (const c of PLAYABLE_CLASSES) expect(isPlayableClass(c)).toBe(true);
    expect(isPlayableClass('paladin')).toBe(false);
    expect(isPlayableClass(3)).toBe(false);
  });
});
