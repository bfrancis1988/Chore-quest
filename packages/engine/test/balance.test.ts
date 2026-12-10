// Balance guard: runs real engine battles and the economy simulation over the whole content pack.
// If new monsters, classes or gear make a realm unwinnable, make fights trivial, or hand out gear
// too fast, these tests fail the build. Numbers below were measured on Dec 10, 2026 (pack core v1).
import { describe, expect, it } from 'vitest';
import {
  CHAPTERS,
  EXPECTED_GEAR_TIER,
  HERO_CLASSES,
  autoBattle,
  simulate,
  smartAction,
  type BattleAction,
  type HeroGear,
  type MonsterTier,
} from '../src';

const SEEDS = 20;
const strikeOnly = (): BattleAction => 'strike';

function gearFor(chapter: number): HeroGear {
  const t = EXPECTED_GEAR_TIER[chapter as MonsterTier];
  return { weapon: t, armor: t, helm: t, charm: t };
}

describe('every realm is winnable by every class', () => {
  for (const chapter of CHAPTERS) {
    it(`chapter ${chapter.id} (${chapter.name}) at level ${chapter.recommendedLevel}`, () => {
      for (const heroClass of HERO_CLASSES) {
        for (const [policyName, policy] of [['smart', smartAction], ['strike only', strikeOnly]] as const) {
          let wins = 0;
          let fights = 0;
          for (const monster of chapter.monsters) {
            for (let s = 1; s <= SEEDS; s++) {
              const r = autoBattle(
                { seed: s * 7919 + chapter.id, hero: { level: chapter.recommendedLevel, heroClass, gear: gearFor(chapter.id), petStage: 1 }, monster },
                policy,
              );
              fights += 1;
              if (r.won) wins += 1;
            }
          }
          // A kid who just taps Strike should still win almost every fight at the right level.
          const floor = policyName === 'smart' ? 0.95 : 0.9;
          expect(wins / fights, `${heroClass}, ${policyName}, chapter ${chapter.id}`).toBeGreaterThanOrEqual(floor);
        }
      }
    });
  }
});

describe('fights are not trivial', () => {
  it('no class beats a boss in one move, and one-move wins on regular monsters stay under 2%', () => {
    for (const chapter of CHAPTERS) {
      for (const heroClass of HERO_CLASSES) {
        let oneMove = 0;
        let fights = 0;
        for (const monster of chapter.monsters) {
          for (let s = 1; s <= 100; s++) {
            const r = autoBattle({ seed: s * 31 + 7, hero: { level: chapter.recommendedLevel, heroClass, gear: gearFor(chapter.id), petStage: 1 }, monster });
            fights += 1;
            if (r.won && r.turns === 1) {
              oneMove += 1;
              expect(monster.boss, `${heroClass} one-shot boss ${monster.id}`).toBe(false);
            }
          }
        }
        // Measured: 0% for every class (mage skill bonus lowered from +25% to +15% on Dec 10, 2026).
        expect(oneMove / fights, `${heroClass} chapter ${chapter.id} one-move wins`).toBeLessThanOrEqual(0.02);
      }
    }
  });
});

describe('pacing by chores per day (difficulty 2, 2 battles a day)', () => {
  // [chores per day, level-10 day range, full-gear day range]. Measured: 59/112, 36/75, 26/57, 20/46.
  const bands: readonly [number, readonly [number, number], readonly [number, number]][] = [
    [1, [50, 70], [95, 130]],
    [2, [30, 42], [64, 86]],
    [3, [22, 30], [48, 66]],
    [4, [17, 24], [40, 55]],
  ];

  for (const [choresPerDay, [l10Min, l10Max], [gearMin, gearMax]] of bands) {
    it(`${choresPerDay} chore(s) a day`, () => {
      for (const heroClass of HERO_CLASSES) {
        const r = simulate({ days: 200, choresPerDay, avgDifficulty: 2, battlesPerDay: 2, heroClass });
        const l10 = r.levelReachedDay[10];
        expect(l10, `${heroClass} level 10`).toBeGreaterThanOrEqual(l10Min);
        expect(l10, `${heroClass} level 10`).toBeLessThanOrEqual(l10Max);
        expect(r.fullGearDay, `${heroClass} full gear`).not.toBeNull();
        expect(r.fullGearDay!, `${heroClass} full gear`).toBeGreaterThanOrEqual(gearMin);
        expect(r.fullGearDay!, `${heroClass} full gear`).toBeLessThanOrEqual(gearMax);
        const last = r.days.at(-1)!;
        expect(last.battlesLost / Math.max(1, last.battlesWon + last.battlesLost), `${heroClass} loss rate`).toBeLessThan(0.05);
      }
    });
  }

  it('more chores always means faster progress', () => {
    let prev = { l10: Infinity, gear: Infinity };
    for (const choresPerDay of [1, 2, 3, 4, 5, 6]) {
      const r = simulate({ days: 200, choresPerDay, avgDifficulty: 2, battlesPerDay: 2 });
      const now = { l10: r.levelReachedDay[10]!, gear: r.fullGearDay! };
      expect(now.l10).toBeLessThanOrEqual(prev.l10);
      expect(now.gear).toBeLessThanOrEqual(prev.gear);
      prev = now;
    }
  });

  it('even a very busy kid (8 chores a day at difficulty 3) needs over two weeks for full gear', () => {
    // Measured: day 19. Guards against content that makes gear pour in.
    const r = simulate({ days: 120, choresPerDay: 8, avgDifficulty: 3, battlesPerDay: 3 });
    expect(r.fullGearDay!).toBeGreaterThanOrEqual(15);
  });
});
