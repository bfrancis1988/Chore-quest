import { describe, expect, it } from 'vitest';
import {
  applyRaidDamage,
  countMetDays,
  createRaid,
  isValidTimeZone,
  isoWeekId,
  isoWeekOfDate,
  localDayId,
  localWeekday,
  masteryMultiplier,
  masteryTitle,
  occurrencesPerWeek,
  raidDamageCap,
  raidHp,
  raidTarget,
  updateMastery,
  weeklyGoalMet,
  type MasteryWeek,
} from '../src';

describe('family raid', () => {
  it('weekly targets by age band', () => {
    expect(raidTarget('5-6')).toBe(10);
    expect(raidTarget('7-9')).toBe(15);
    expect(raidTarget('10-12')).toBe(20);
  });

  it('hp = sum(target x 20), cap = round(target x 20 x 1.2)', () => {
    expect(raidHp([10, 15, 20])).toBe(900);
    expect(raidHp([])).toBe(0);
    expect(raidDamageCap(10)).toBe(240);
    expect(raidDamageCap(15)).toBe(360);
    expect(raidDamageCap(7)).toBe(168);
    expect(raidDamageCap(3)).toBe(72);
  });

  it('respects each kid cap', () => {
    let raid = createRaid({ weekId: '2026-W50', bossId: 'scorpion-king', targets: { a: 10, b: 20 } });
    expect(raid.maxHp).toBe(600);
    expect(raid.caps).toEqual({ a: 240, b: 480 });
    // kid a does 30 chores at d=1 (10 dmg each) = 300 attempted, capped at 240
    let total = 0;
    for (let i = 0; i < 30; i += 1) {
      const r = applyRaidDamage(raid, 'a', 10);
      raid = r.raid;
      total += r.applied;
    }
    expect(total).toBe(240);
    expect(raid.damageBy.a).toBe(240);
    expect(raid.hp).toBe(360);
    const capped = applyRaidDamage(raid, 'a', 50);
    expect(capped.applied).toBe(0);
    // partial hit up to the cap
    const partial = applyRaidDamage(createRaid({ weekId: 'w', bossId: 'x', targets: { a: 10 } }), 'a', 1000);
    expect(partial.applied).toBe(200); // boss hp 200 < cap 240
    expect(partial.defeatedNow).toBe(true);
  });

  it('defeats the boss at hp <= 0 exactly once and ignores unknown kids', () => {
    let raid = createRaid({ weekId: '2026-W50', bossId: 'scorpion-king', targets: { a: 10, b: 10 } });
    expect(applyRaidDamage(raid, 'stranger', 100).applied).toBe(0);
    let r = applyRaidDamage(raid, 'a', 200);
    raid = r.raid;
    expect(r.defeatedNow).toBe(false);
    r = applyRaidDamage(raid, 'b', 240);
    expect(r.applied).toBe(200);
    expect(r.raid.hp).toBe(0);
    expect(r.raid.defeated).toBe(true);
    expect(r.defeatedNow).toBe(true);
    const after = applyRaidDamage(r.raid, 'a', 20);
    expect(after.applied).toBe(0);
    expect(after.defeatedNow).toBe(false);
    expect(() => applyRaidDamage(raid, 'a', -5)).toThrow(RangeError);
  });
});

describe('ISO week id', () => {
  const at = (iso: string) => new Date(iso);

  it('handles the 2026/2027 year boundary (2026 has 53 weeks)', () => {
    expect(isoWeekId(at('2026-12-31T12:00:00Z'), 'UTC')).toBe('2026-W53');
    expect(isoWeekId(at('2027-01-01T12:00:00Z'), 'UTC')).toBe('2026-W53');
    expect(isoWeekId(at('2027-01-03T12:00:00Z'), 'UTC')).toBe('2026-W53');
    expect(isoWeekId(at('2027-01-04T12:00:00Z'), 'UTC')).toBe('2027-W01');
  });

  it('handles other boundaries', () => {
    expect(isoWeekOfDate(2024, 12, 30)).toEqual({ isoYear: 2025, week: 1 });
    expect(isoWeekOfDate(2021, 1, 1)).toEqual({ isoYear: 2020, week: 53 });
    expect(isoWeekOfDate(2026, 1, 1)).toEqual({ isoYear: 2026, week: 1 });
    expect(isoWeekOfDate(2026, 6, 15)).toEqual({ isoYear: 2026, week: 25 });
  });

  it('uses the family time zone, not UTC', () => {
    const instant = at('2027-01-04T03:00:00Z'); // Monday in UTC, still Sunday evening in Chicago
    expect(isoWeekId(instant, 'UTC')).toBe('2027-W01');
    expect(isoWeekId(instant, 'America/Chicago')).toBe('2026-W53');
    expect(isoWeekId(instant, 'Asia/Tokyo')).toBe('2027-W01');
    const instant2 = at('2024-12-29T16:00:00Z'); // Sunday in UTC/Chicago, Monday in Tokyo
    expect(isoWeekId(instant2, 'America/Chicago')).toBe('2024-W52');
    expect(isoWeekId(instant2, 'Asia/Tokyo')).toBe('2025-W01');
  });

  it('local day id and weekday', () => {
    const instant = at('2027-01-04T03:00:00Z');
    expect(localDayId(instant, 'America/Chicago')).toBe('2027-01-03');
    expect(localDayId(instant, 'UTC')).toBe('2027-01-04');
    expect(localWeekday(instant, 'America/Chicago')).toBe(0);
    expect(localWeekday(instant, 'UTC')).toBe(1);
    expect(localDayId(instant.getTime(), 'UTC')).toBe('2027-01-04');
  });

  it('rejects unknown time zones', () => {
    expect(isValidTimeZone('America/Chicago')).toBe(true);
    expect(isValidTimeZone('Not/AZone')).toBe(false);
    expect(() => isoWeekId(new Date(), 'Not/AZone')).toThrow(RangeError);
  });
});

describe('weekly goal', () => {
  it('needs at least 5 of 7 days', () => {
    expect(weeklyGoalMet(4)).toBe(false);
    expect(weeklyGoalMet(5)).toBe(true);
    expect(weeklyGoalMet(7)).toBe(true);
  });

  it('rest days count as met days, without double counting', () => {
    expect(countMetDays([1, 2, 3], [0, 6])).toBe(5);
    expect(weeklyGoalMet(countMetDays([1, 2, 3], [0, 6]))).toBe(true);
    expect(countMetDays([1, 2, 3, 6], [6])).toBe(4);
    expect(weeklyGoalMet(countMetDays([1, 2, 3, 6], [6]))).toBe(false);
  });
});

describe('mastery', () => {
  const wk = (n: number, scheduled: number, approved: number): MasteryWeek => ({
    weekId: `2026-W${String(n).padStart(2, '0')}`,
    scheduled,
    approved,
  });

  it('3 perfect weeks is not enough', () => {
    expect(updateMastery([wk(1, 7, 7), wk(2, 7, 7), wk(3, 7, 7)])).toEqual({ mastered: false, newlyMastered: false, streak: 3 });
  });

  it('4 consecutive perfect weeks masters the chore, newly only once', () => {
    const four = [wk(1, 7, 7), wk(2, 7, 7), wk(3, 7, 7), wk(4, 7, 7)];
    expect(updateMastery(four)).toEqual({ mastered: true, newlyMastered: true, streak: 4 });
    expect(updateMastery([...four, wk(5, 7, 7)])).toEqual({ mastered: true, newlyMastered: false, streak: 5 });
  });

  it('a missed occurrence breaks the streak', () => {
    const h = [wk(1, 7, 7), wk(2, 7, 7), wk(3, 7, 6), wk(4, 7, 7), wk(5, 7, 7), wk(6, 7, 7)];
    expect(updateMastery(h)).toEqual({ mastered: false, newlyMastered: false, streak: 3 });
    expect(updateMastery([...h, wk(7, 1, 1)]).newlyMastered).toBe(true);
  });

  it('mastery is permanent', () => {
    const h = [wk(1, 1, 1), wk(2, 1, 1), wk(3, 1, 1), wk(4, 1, 1), wk(5, 1, 0), wk(6, 1, 0)];
    expect(updateMastery(h)).toEqual({ mastered: true, newlyMastered: false, streak: 0 });
    expect(updateMastery([wk(9, 1, 0)], true)).toEqual({ mastered: true, newlyMastered: false, streak: 0 });
  });

  it('weeks with nothing scheduled neither count nor break; input order does not matter', () => {
    const h = [wk(5, 1, 1), wk(1, 1, 1), wk(3, 0, 0), wk(2, 1, 1), wk(4, 1, 1)];
    expect(updateMastery(h)).toEqual({ mastered: true, newlyMastered: true, streak: 4 });
  });

  it('mastered chores pay half gold; titles; occurrences per week', () => {
    expect(masteryMultiplier(true)).toBe(0.5);
    expect(masteryMultiplier(false)).toBe(1);
    expect(masteryTitle('Make my bed')).toBe('Make my bed Master');
    expect(occurrencesPerWeek({ type: 'daily' })).toBe(7);
    expect(occurrencesPerWeek({ type: 'daily', days: [1, 2, 3, 4, 5] })).toBe(5);
    expect(occurrencesPerWeek({ type: 'weekly', days: [6] })).toBe(1);
    expect(occurrencesPerWeek({ type: 'once' })).toBe(0);
  });
});
