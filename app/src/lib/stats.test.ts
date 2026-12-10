import { STARTER_GEAR, heroStats, type HeroGear } from '@chore-legends/engine';
import { describe, expect, it } from 'vitest';

import { classPower, gearBonusLabel, petLine, statRows, tierStars } from './stats';

const fullGear: HeroGear = { weapon: 3, armor: 3, helm: 3, charm: 3 };

describe('stats page helpers', () => {
  it('stat rows match the engine and show what gear adds', () => {
    const rows = statRows('knight', 10, fullGear);
    const s = heroStats(10, 'knight', fullGear);
    expect(rows.map((r) => r.value)).toEqual([String(s.maxHp), String(s.attack), String(s.defense), String(s.skill), '10%']);
    expect(rows.find((r) => r.key === 'attack')!.fromGear).toBe(12);
    expect(rows.find((r) => r.key === 'defense')!.fromGear).toBe(9);
    expect(statRows('knight', 10, STARTER_GEAR).every((r) => r.fromGear === 0)).toBe(true);
    expect(statRows('rogue', 1, STARTER_GEAR).find((r) => r.key === 'crit')!.value).toBe('25%');
  });

  it('every class has a power line; the healer shows its heal', () => {
    for (const c of ['knight', 'mage', 'ranger', 'rogue', 'healer'] as const) expect(classPower(c, 5, STARTER_GEAR).length).toBeGreaterThan(10);
    expect(classPower('healer', 10, STARTER_GEAR)).toContain(String(heroStats(10, 'healer', STARTER_GEAR).skillHeal));
  });

  it('gear labels, stars and pet lines', () => {
    expect(gearBonusLabel('weapon', 0)).toBe('Starter gear');
    expect(gearBonusLabel('weapon', 2)).toBe('+7 attack');
    expect(gearBonusLabel('helm', 3)).toBe('+45 health');
    expect(gearBonusLabel('charm', 1)).toBe('+5% skill');
    expect(tierStars(0)).toBe('☆☆☆');
    expect(tierStars(2)).toBe('★★☆');
    expect(petLine(0)).toContain('egg');
    expect(petLine(2)).toContain('10 damage');
  });
});
