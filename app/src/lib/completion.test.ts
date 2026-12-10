import { describe, expect, it } from 'vitest';

import {
  chorePeriod,
  completionId,
  completionIdFor,
  daysThisWeekSoFar,
  isChoreDueToday,
  scheduleLabel,
} from './completion';

const TZ = 'America/Chicago';
// Wednesday 2026-12-09 15:00 in Chicago (21:00 UTC).
const WED = Date.UTC(2026, 11, 9, 21, 0, 0);
// Monday 2026-12-07 00:30 in Chicago = 06:30 UTC.
const MON_EARLY = Date.UTC(2026, 11, 7, 6, 30, 0);

describe('completionId', () => {
  it('joins choreId, memberId and period with underscores', () => {
    expect(completionId('c1', 'm1', '2026-12-09')).toBe('c1_m1_2026-12-09');
    expect(completionId('c1', 'm1', '2026-W50')).toBe('c1_m1_2026-W50');
  });

  it('rejects empty parts and slashes', () => {
    expect(() => completionId('', 'm1', '2026-12-09')).toThrow();
    expect(() => completionId('c1', 'm1', '')).toThrow();
    expect(() => completionId('c/1', 'm1', '2026-12-09')).toThrow();
  });
});

describe('chorePeriod / completionIdFor', () => {
  it('daily chores use the family-local day id', () => {
    expect(chorePeriod({ schedule: { type: 'daily' }, createdAt: null }, WED, TZ)).toBe('2026-12-09');
    // 03:30 UTC on Dec 10 is still Dec 9 in Chicago.
    expect(chorePeriod({ schedule: { type: 'daily' }, createdAt: null }, Date.UTC(2026, 11, 10, 3, 30), TZ)).toBe(
      '2026-12-09',
    );
  });

  it('weekly chores use the ISO week id in the family time zone', () => {
    expect(chorePeriod({ schedule: { type: 'weekly', days: [6] }, createdAt: null }, WED, TZ)).toBe('2026-W50');
  });

  it('once chores use the local day they were created, and have no period while pending', () => {
    expect(chorePeriod({ schedule: { type: 'once' }, createdAt: MON_EARLY }, WED, TZ)).toBe('2026-12-07');
    expect(chorePeriod({ schedule: { type: 'once' }, createdAt: null }, WED, TZ)).toBeNull();
  });

  it('builds the full id the security rules expect', () => {
    const chore = { id: 'bed', schedule: { type: 'daily' as const }, createdAt: null };
    expect(completionIdFor(chore, 'kid1', WED, TZ)).toBe('bed_kid1_2026-12-09');
    expect(completionIdFor({ ...chore, schedule: { type: 'once' as const } }, 'kid1', WED, TZ)).toBeNull();
  });
});

describe('isChoreDueToday', () => {
  it('daily with no days is due every day; with days only on those weekdays', () => {
    expect(isChoreDueToday({ schedule: { type: 'daily' }, createdAt: null }, WED, TZ)).toBe(true);
    expect(isChoreDueToday({ schedule: { type: 'daily', days: [3] }, createdAt: null }, WED, TZ)).toBe(true);
    expect(isChoreDueToday({ schedule: { type: 'daily', days: [1, 2] }, createdAt: null }, WED, TZ)).toBe(false);
  });

  it('weekly chores are open all week', () => {
    expect(isChoreDueToday({ schedule: { type: 'weekly', days: [6] }, createdAt: null }, WED, TZ)).toBe(true);
  });
});

describe('daysThisWeekSoFar', () => {
  it('lists Monday through today in the family time zone', () => {
    expect(daysThisWeekSoFar(WED, TZ).map((d) => d.dayId)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09']);
    expect(daysThisWeekSoFar(WED, TZ).map((d) => d.weekday)).toEqual([1, 2, 3]);
    expect(daysThisWeekSoFar(MON_EARLY, TZ).map((d) => d.dayId)).toEqual(['2026-12-07']);
  });
});

describe('scheduleLabel', () => {
  it('describes schedules in plain words', () => {
    expect(scheduleLabel({ type: 'daily' })).toBe('Every day');
    expect(scheduleLabel({ type: 'daily', days: [1, 3] })).toBe('Mon, Wed');
    expect(scheduleLabel({ type: 'weekly', days: [6] })).toBe('Once a week (Sat)');
    expect(scheduleLabel({ type: 'once' })).toBe('Just once');
  });
});
