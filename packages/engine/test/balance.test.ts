// Balance guard: runs real engine battles and the economy simulation over the whole content pack.
// If new monsters, classes or gear make a realm unwinnable, make fights trivial, or hand out gear
// too fast, these tests fail the build. Numbers below were measured on Dec 10, 2026 (pack core v1).
import { describe, expect, it } from 'vitest';
import {
  CHAPTERS,
  HERO_CLASSES,
  autoBattle,
  expectedGearPiece,
  simulate,
  smartAction,
  type BattleAction,
  type HeroGear,
  type MonsterTier,
} from '../src';

const SEEDS = 20;
const strikeOnly = (): BattleAction => 'strike';

/** The gear monsters in a chapter are built for, at the chapter's recommended level, in every slot. */
function gearFor(chapter: number): HeroGear {
  const c = CHAPTERS.find((x) => x.id === chapter)!;
  const p = expectedGearPiece(c.recommendedLevel, chapter as MonsterTier);
  return { helmet: p, weapon: p, shield: p, chest: p, boots: p, charm: p };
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

describe('pacing by chores per day (difficulty 2, 2 battles a day, a keen kid)', () => {
  // [chores per day, level-10 day range, Rare-set day range, Legendary-set day range].
  // Measured Dec 10, 2026 (gear 3.0): 59/70/263, 36/52/220, 26/43/189, 20/33/163.
  const bands: readonly [number, readonly [number, number], readonly [number, number], readonly [number, number]][] = [
    [1, [50, 70], [60, 85], [230, 300]],
    [2, [30, 42], [44, 62], [190, 250]],
    [3, [22, 30], [36, 52], [160, 215]],
    [4, [17, 24], [27, 40], [140, 190]],
  ];

  for (const [choresPerDay, [l10Min, l10Max], [rareMin, rareMax], [legMin, legMax]] of bands) {
    it(`${choresPerDay} chore(s) a day`, () => {
      for (const heroClass of HERO_CLASSES) {
        const r = simulate({ days: 320, choresPerDay, avgDifficulty: 2, battlesPerDay: 2, heroClass });
        const l10 = r.levelReachedDay[10];
        expect(l10, `${heroClass} level 10`).toBeGreaterThanOrEqual(l10Min);
        expect(l10, `${heroClass} level 10`).toBeLessThanOrEqual(l10Max);
        expect(r.gearSetDay[3], `${heroClass} Rare set`).not.toBeNull();
        expect(r.gearSetDay[3]!, `${heroClass} Rare set`).toBeGreaterThanOrEqual(rareMin);
        expect(r.gearSetDay[3]!, `${heroClass} Rare set`).toBeLessThanOrEqual(rareMax);
        expect(r.gearSetDay[5], `${heroClass} Legendary set`).not.toBeNull();
        expect(r.gearSetDay[5]!, `${heroClass} Legendary set`).toBeGreaterThanOrEqual(legMin);
        expect(r.gearSetDay[5]!, `${heroClass} Legendary set`).toBeLessThanOrEqual(legMax);
        const last = r.days.at(-1)!;
        expect(last.battlesLost / Math.max(1, last.battlesWon + last.battlesLost), `${heroClass} loss rate`).toBeLessThan(0.02);
      }
    });
  }

  it('event loops speed things up a little and stay inside the same bands', () => {
    // Measured Dec 14, 2026 (events.json tuned): Rare 66/44/43/33, Legendary 260/216/178/154 with events on.
    for (const [choresPerDay, , [rareMin, rareMax], [legMin, legMax]] of bands) {
      const off = simulate({ days: 320, choresPerDay, avgDifficulty: 2, battlesPerDay: 2 });
      const on = simulate({ days: 320, choresPerDay, avgDifficulty: 2, battlesPerDay: 2, events: true });
      expect(on.gearSetDay[3]!, `${choresPerDay}/day Rare`).toBeGreaterThanOrEqual(rareMin);
      expect(on.gearSetDay[3]!, `${choresPerDay}/day Rare`).toBeLessThanOrEqual(off.gearSetDay[3]!);
      expect(on.gearSetDay[5]!, `${choresPerDay}/day Legendary`).toBeGreaterThanOrEqual(legMin);
      expect(on.gearSetDay[5]!, `${choresPerDay}/day Legendary`).toBeLessThanOrEqual(Math.min(legMax, off.gearSetDay[5]!));
      expect(on.days.at(-1)!.goldEarned).toBeGreaterThan(off.days.at(-1)!.goldEarned);
    }
  });

  it('more chores always means faster progress', () => {
    let prev = { l10: Infinity, rare: Infinity };
    for (const choresPerDay of [1, 2, 3, 4, 5, 6]) {
      const r = simulate({ days: 120, choresPerDay, avgDifficulty: 2, battlesPerDay: 2 });
      const now = { l10: r.levelReachedDay[10]!, rare: r.gearSetDay[3]! };
      expect(now.l10).toBeLessThanOrEqual(prev.l10);
      expect(now.rare).toBeLessThanOrEqual(prev.rare);
      prev = now;
    }
  });

  it('even a very busy kid (8 chores a day at difficulty 3) needs over two months for Legendary', () => {
    // Measured: Rare day 16, Legendary day 79. Guards against content that makes gear pour in.
    const r = simulate({ days: 200, choresPerDay: 8, avgDifficulty: 3, battlesPerDay: 3 });
    expect(r.gearSetDay[3]!).toBeGreaterThanOrEqual(12);
    expect(r.gearSetDay[5]!).toBeGreaterThanOrEqual(60);
  });
});

describe('kids who never open the gear page', () => {
  it('barely lose early, and lose at most 1 fight in 4 later (new items still auto-equip)', () => {
    // Measured worst case (6 chores a day, strike only): 6% in days 1-60, 17.5% over 400 days.
    for (const choresPerDay of [1, 2, 4, 6]) {
      for (const policy of ['smart', 'strike'] as const) {
        const r = simulate({ days: 400, choresPerDay, avgDifficulty: 2, battlesPerDay: 2, policy, manageGear: false });
        const d60 = r.days[59]!;
        const early = d60.battlesLost / Math.max(1, d60.battlesWon + d60.battlesLost);
        const last = r.days.at(-1)!;
        const year = last.battlesLost / Math.max(1, last.battlesWon + last.battlesLost);
        expect(early, `${choresPerDay}/${policy} days 1-60`).toBeLessThanOrEqual(0.08);
        expect(year, `${choresPerDay}/${policy} 400 days`).toBeLessThanOrEqual(0.25);
      }
    }
  });
});
