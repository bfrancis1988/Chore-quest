import { STARTER_GEAR, heroStats, type GearPiece, type HeroGear } from '@chore-legends/engine';
import { describe, expect, it } from 'vitest';

import { classPower, gearBonusLabel, petLine, pieceLine, statRows } from './stats';

const all = (p: GearPiece): HeroGear => ({ helmet: p, weapon: p, shield: p, chest: p, boots: p, charm: p });

describe('stats page helpers', () => {
  it('stat rows match the engine and show what gear adds', () => {
    const gear = all({ tier: 3, level: 6 });
    const rows = statRows('knight', 10, gear);
    const s = heroStats(10, 'knight', gear);
    expect(rows.map((r) => r.value)).toEqual([String(s.maxHp), String(s.attack), String(s.defense), String(s.skill), '14.5%']);
    expect(rows.find((r) => r.key === 'attack')!.fromGear).toBe('+15');
    expect(rows.find((r) => r.key === 'crit')!.fromGear).toBe('+4.5%');
    expect(statRows('knight', 10, STARTER_GEAR).every((r) => r.fromGear === null)).toBe(true);
    expect(statRows('rogue', 1, STARTER_GEAR).find((r) => r.key === 'crit')!.value).toBe('25%');
  });

  it('every class has a power line; the healer shows its heal', () => {
    for (const c of ['knight', 'mage', 'ranger', 'rogue', 'healer'] as const) expect(classPower(c, 5, STARTER_GEAR).length).toBeGreaterThan(10);
    expect(classPower('healer', 10, STARTER_GEAR)).toContain(String(heroStats(10, 'healer', STARTER_GEAR).skillHeal));
  });

  it('gear labels, piece lines and pet lines', () => {
    expect(gearBonusLabel('weapon', { tier: 0, level: 1 })).toBe('No bonus yet');
    expect(gearBonusLabel('weapon', { tier: 2, level: 1 })).toBe('+6 attack');
    expect(gearBonusLabel('chest', { tier: 1, level: 2 })).toBe('+13 health');
    expect(gearBonusLabel('boots', { tier: 1, level: 1 })).toBe('+1% lucky hits');
    expect(pieceLine({ tier: 0, level: 1 })).toBe('Starter');
    expect(pieceLine({ tier: 2, level: 7 })).toBe('Uncommon · Lv 4/4');
    expect(petLine(0)).toContain('egg');
    expect(petLine(2)).toContain('10 damage');
  });
});
