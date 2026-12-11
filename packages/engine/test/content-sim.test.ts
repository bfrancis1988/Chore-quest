import { describe, expect, it } from 'vitest';
import {
  CHAPTERS,
  LEGACY_MONSTERS,
  MONSTERS,
  REALM_NAMES,
  STARTER_CHORES,
  chapterForLevel,
  getMonster,
  isDifficulty,
  simulate,
  starterChoresFor,
  type AgeBand,
  type HeroClass,
} from '../src';

describe('chapters', () => {
  it('5 chapters x 2 realms, 10 monsters each: 8 regulars + 2 bosses', () => {
    expect(CHAPTERS).toHaveLength(5);
    CHAPTERS.forEach((c, i) => {
      expect(c.id).toBe(i + 1);
      expect(c.realms.map((r) => r.id)).toEqual([i * 2 + 1, i * 2 + 2]);
      expect(c.monsters).toHaveLength(10);
      expect(c.monsters.filter((m) => m.boss)).toHaveLength(2);
      expect(c.monsters.filter((m) => !m.boss)).toHaveLength(8);
      for (const m of c.monsters) {
        expect(m.chapter).toBe(c.id);
        expect(m.tier).toBe(c.id);
        expect(c.realms.map((r) => r.id)).toContain(m.realm);
      }
    });
  });

  it('raid boss is the chapter second boss', () => {
    for (const c of CHAPTERS) {
      const bosses = c.monsters.filter((m) => m.boss);
      expect(c.raidBossId).toBe(bosses[1]!.id);
      expect(getMonster(c.raidBossId)?.realm).toBe(c.realms[1]!.id);
    }
    expect(CHAPTERS[0]!.raidBossId).toBe('scorpion-king');
    expect(CHAPTERS[4]!.raidBossId).toBe('void-monarch');
  });

  it('every chapter has a kid-friendly name and a one-sentence blurb', () => {
    const names = new Set<string>();
    for (const c of CHAPTERS) {
      expect(c.name.length).toBeGreaterThan(3);
      names.add(c.name);
      expect(c.blurb).toMatch(/[.!]$/);
      expect(c.blurb.slice(0, -1)).not.toMatch(/[.!?]\s/);
    }
    expect(names.size).toBe(5);
  });

  it('uses all 50 1.x monsters with unique ids; all 10 realms named', () => {
    expect(LEGACY_MONSTERS).toHaveLength(50);
    expect(MONSTERS.filter((m) => !m.islandOnly)).toHaveLength(50);
    // Plus 30 island-only monsters from the island rosters (story.json), never in a chapter list.
    expect(MONSTERS.filter((m) => m.islandOnly)).toHaveLength(30);
    expect(new Set(MONSTERS.map((m) => m.id)).size).toBe(80);
    expect(CHAPTERS.flatMap((c) => c.monsters)).toHaveLength(50);
    for (const m of MONSTERS) expect(m.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    for (let r = 1; r <= 10; r += 1) expect(REALM_NAMES[r]).toBeTruthy();
    expect(REALM_NAMES[1]).toBe('Forest of Chores');
    expect(getMonster('dust-bunny')?.name).toBe('Dust Bunny');
  });

  it('recommended levels rise and chapterForLevel picks the right one', () => {
    const levels = CHAPTERS.map((c) => c.recommendedLevel);
    expect([...levels].sort((a, b) => a - b)).toEqual(levels);
    expect(chapterForLevel(1).id).toBe(1);
    expect(chapterForLevel(6).id).toBe(2);
    expect(chapterForLevel(99).id).toBe(5);
  });
});

describe('starter chores', () => {
  it('8-10 per age band, valid fields', () => {
    for (const band of ['5-6', '7-9', '10-12'] as AgeBand[]) {
      const list = starterChoresFor(band);
      expect(list.length).toBeGreaterThanOrEqual(8);
      expect(list.length).toBeLessThanOrEqual(10);
      expect(new Set(list.map((c) => c.title)).size).toBe(list.length);
      for (const c of list) {
        expect(c.title.length).toBeGreaterThan(2);
        expect(c.icon.length).toBeGreaterThan(0);
        expect(/\p{Extended_Pictographic}/u.test(c.icon)).toBe(true);
        expect(isDifficulty(c.difficulty)).toBe(true);
        expect(['daily', 'weekly', 'once']).toContain(c.schedule.type);
        for (const d of c.schedule.days ?? []) expect(d >= 0 && d <= 6).toBe(true);
      }
    }
    expect(STARTER_CHORES.length).toBe(
      starterChoresFor('5-6').length + starterChoresFor('7-9').length + starterChoresFor('10-12').length,
    );
  });
});

describe('economy simulation', () => {
  const typical = { days: 90, choresPerDay: 4, avgDifficulty: 2, battlesPerDay: 2 } as const;

  it('typical kid (4 chores/day at d=2) reaches level 10 between day 18 and 26', () => {
    const r = simulate(typical);
    const day = r.levelReachedDay[10];
    expect(day).toBeDefined();
    expect(day!).toBeGreaterThanOrEqual(18);
    expect(day!).toBeLessThanOrEqual(26);
  });

  it('typical kid has a full Common set within 10 days and a full Rare set between day 25 and 45', () => {
    const r = simulate(typical);
    expect(r.gearSetDay[1]!).toBeLessThanOrEqual(10);
    expect(r.gearSetDay[3]!).toBeGreaterThanOrEqual(25);
    expect(r.gearSetDay[3]!).toBeLessThanOrEqual(45);
    // A kid who never combines or levels (items still auto-equip) is slower.
    const lazy = simulate({ ...typical, manageGear: false });
    expect(lazy.gearSetDay[3] ?? Infinity).toBeGreaterThan(r.gearSetDay[3]!);
  });

  it('targets hold for every class, both play styles and 1-5 battles a day', () => {
    for (const heroClass of ['knight', 'mage', 'ranger', 'rogue', 'healer'] as HeroClass[]) {
      for (const policy of ['smart', 'strike'] as const) {
        for (const battlesPerDay of [1, 2, 3, 4, 5]) {
          const r = simulate({ ...typical, battlesPerDay, heroClass, policy });
          const lvl10 = r.levelReachedDay[10]!;
          expect(lvl10, `${heroClass}/${policy}/${battlesPerDay} level 10`).toBeGreaterThanOrEqual(17);
          expect(lvl10, `${heroClass}/${policy}/${battlesPerDay} level 10`).toBeLessThanOrEqual(26);
          expect(r.gearSetDay[3]!, `${heroClass}/${policy}/${battlesPerDay} rare set`).toBeGreaterThanOrEqual(20);
          expect(r.gearSetDay[3]!, `${heroClass}/${policy}/${battlesPerDay} rare set`).toBeLessThanOrEqual(50);
        }
      }
    }
  });

  it('is deterministic and keeps wallets valid', () => {
    const a = simulate(typical);
    const b = simulate(typical);
    expect(a).toEqual(b);
    expect(a.days).toHaveLength(90);
    for (const d of a.days) {
      for (const v of [d.xp, d.gold, d.stars, d.courage, d.shards]) {
        expect(Number.isInteger(v)).toBe(true);
        expect(v).toBeGreaterThanOrEqual(0);
      }
      expect(d.courage).toBeLessThanOrEqual(10);
      expect(d.goldEarned - d.goldSpent).toBe(d.gold);
    }
    const last = a.days[a.days.length - 1]!;
    expect(last.petStage).toBe(3); // 360 chores
    expect(last.goldSpent).toBeGreaterThan(0);
    expect(last.itemsFound).toBeGreaterThanOrEqual(72); // at least the 72 chests from 360 chores
  });

  it('supports fractional rates', () => {
    const r = simulate({ days: 10, choresPerDay: 2.5, avgDifficulty: 2.5, battlesPerDay: 1.5 });
    expect(r.days[9]!.lifetimeChores).toBe(25);
    expect(r.days[9]!.stars).toBe(25 + Math.floor(25 * 1.5)); // difficulties alternate 2,3 with running average 2.5
  });
});
