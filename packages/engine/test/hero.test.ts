import { describe, expect, it } from 'vitest';
import {
  STARTER_GEAR,
  companionDamage,
  heroStats,
  petStage,
  type GearPiece,
  type HeroGear,
} from '../src';

const all = (piece: GearPiece): HeroGear => ({ helmet: piece, weapon: piece, shield: piece, chest: piece, boots: piece, charm: piece });

describe('heroStats', () => {
  it('base stats with starter gear (no class bonus)', () => {
    expect(heroStats(1, 'rogue', STARTER_GEAR)).toEqual({ maxHp: 72, attack: 9, defense: 3, skill: 16, critChance: 0.25, skillHeal: 0 });
    expect(heroStats(10, 'healer', STARTER_GEAR)).toEqual({ maxHp: 198, attack: 36, defense: 12, skill: 65, critChance: 0.1, skillHeal: 40 });
  });

  it('knight: +20% hp, +2 def', () => {
    expect(heroStats(10, 'knight', STARTER_GEAR)).toEqual({ maxHp: 216, attack: 36, defense: 14, skill: 65, critChance: 0.1, skillHeal: 0 });
  });

  it('mage: +15% skill damage', () => {
    // skill = round(36 x 1.8 x 1.15) = 75
    expect(heroStats(10, 'mage', STARTER_GEAR)).toEqual({ maxHp: 180, attack: 36, defense: 12, skill: 75, critChance: 0.1, skillHeal: 0 });
  });

  it('ranger: +10% attack and 15% crit', () => {
    // attack = round(36 x 1.1) = 40, skill = round(40 x 1.8) = 72
    expect(heroStats(10, 'ranger', STARTER_GEAR)).toEqual({ maxHp: 180, attack: 40, defense: 12, skill: 72, critChance: 0.15, skillHeal: 0 });
  });

  it('gear: weapon attack, shield defense, chest and helmet health, boots crit, charm skill', () => {
    // level 10 base: hp 180, atk 36, def 12. Common level 1: chest 12, helmet 6, weapon 3, shield 2, boots +1%, charm +3%.
    expect(heroStats(10, 'rogue', all({ tier: 1, level: 1 }))).toEqual({
      maxHp: 198,
      attack: 39,
      defense: 14,
      skill: Math.round(39 * 1.8 * 1.03),
      critChance: 0.26,
      skillHeal: 0,
    });
    // Rare level 6 (cap 6) = base x 1.5: chest 66, helmet 33, weapon 15, shield 10.5 -> 11, boots 4.5%, charm 12%.
    expect(heroStats(10, 'rogue', all({ tier: 3, level: 6 }))).toEqual({
      maxHp: 279,
      attack: 51,
      defense: 23,
      skill: Math.round(51 * 1.8 * 1.12),
      critChance: 0.295,
      skillHeal: 0,
    });
    // Levels above the tier's cap don't count: Common caps at level 2.
    expect(heroStats(10, 'rogue', all({ tier: 1, level: 9 }))).toEqual(heroStats(10, 'rogue', all({ tier: 1, level: 2 })));
    // class bonuses apply on top of gear
    expect(heroStats(10, 'knight', all({ tier: 3, level: 6 }))).toMatchObject({ maxHp: Math.round(279 * 1.2), defense: 25 });
  });

  it('rejects bad level or gear', () => {
    expect(() => heroStats(0, 'knight', STARTER_GEAR)).toThrow(RangeError);
    expect(() => heroStats(1, 'knight', { ...STARTER_GEAR, weapon: { tier: 6 as 5, level: 1 } })).toThrow(RangeError);
    expect(() => heroStats(1, 'knight', { ...STARTER_GEAR, weapon: { tier: 1, level: 11 } })).toThrow(RangeError);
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
