import { describe, expect, it } from 'vitest';
import {
  EMPTY_LOOP_PROGRESS,
  EVENT_LOOPS,
  applyLoopActivity,
  dailyEventFor,
  dailyTarget,
  loopDayAt,
  loopDayForCompletion,
  loopDayOf,
  loopGoalText,
  loopStatus,
  parseLoopProgress,
  parseLoopSwitches,
  seasonOf,
  validateEventLoops,
  weeklyEventFor,
  weeklyTarget,
  type KidSchedule,
  type LoopDay,
  type LoopProgress,
  type LoopSwitches,
} from '../src';

const ON: LoopSwitches = { daily: true, weekly: true };
const busyKid: KidSchedule = {
  chores: [
    { difficulty: 2, schedule: { type: 'daily' } },
    { difficulty: 3, schedule: { type: 'daily' } },
    { difficulty: 4, schedule: { type: 'daily', days: [1, 3, 5, 6] } },
    { difficulty: 5, schedule: { type: 'weekly' } },
  ],
  restDays: [],
};

function run(progress: LoopProgress, day: LoopDay, chore?: { difficulty: 1 | 2 | 3 | 4 | 5 }, battleWon = false, schedule = busyKid) {
  return applyLoopActivity({
    loops: EVENT_LOOPS,
    switches: ON,
    progress,
    activity: { day, ...(chore ? { chore: { difficulty: chore.difficulty, stars: chore.difficulty } } : {}), battleWon },
    schedule,
    memberId: 'kid1',
    today: day,
  });
}

describe('event loop content', () => {
  it('ships valid: 7 daily events, one per weekday, and 4 weekly events', () => {
    expect(validateEventLoops(EVENT_LOOPS)).toEqual([]);
    expect(EVENT_LOOPS.daily).toHaveLength(7);
    expect(new Set(EVENT_LOOPS.daily.map((e) => e.weekday)).size).toBe(7);
    expect(EVENT_LOOPS.weekly).toHaveLength(4);
  });

  it('catches bad content', () => {
    const bad = { ...EVENT_LOOPS, daily: [{ ...EVENT_LOOPS.daily[0]!, bonus: { gold: 9999 } }, { ...EVENT_LOOPS.daily[0]! }] };
    const errors = validateEventLoops(bad);
    expect(errors.some((e) => e.includes('gold'))).toBe(true);
    expect(errors.some((e) => e.includes('unique'))).toBe(true);
  });

  it('is off unless switched on', () => {
    expect(parseLoopSwitches(undefined)).toEqual({ daily: false, weekly: false });
    expect(parseLoopSwitches({ daily: true, weekly: 'yes' })).toEqual({ daily: true, weekly: false });
  });
});

describe('event calendar', () => {
  it('counts loop weeks from Monday so the rotation runs through New Year', () => {
    const sun = loopDayOf(2026, 12, 27);
    const mon = loopDayOf(2026, 12, 28);
    const nextMon = loopDayOf(2027, 1, 4);
    expect(mon.weekday).toBe(1);
    expect(mon.weekIndex).toBe(sun.weekIndex + 1);
    expect(nextMon.weekIndex).toBe(mon.weekIndex + 1);
    expect(weeklyEventFor(EVENT_LOOPS, nextMon.weekIndex)).not.toBe(weeklyEventFor(EVENT_LOOPS, mon.weekIndex));
    expect(weeklyEventFor(EVENT_LOOPS, mon.weekIndex + 4)).toBe(weeklyEventFor(EVENT_LOOPS, mon.weekIndex));
  });

  it('uses the family time zone', () => {
    const at = Date.UTC(2026, 11, 15, 3, 0); // Tue 03:00 UTC = Mon 21:00 in Chicago
    expect(loopDayAt(at, 'America/Chicago').weekday).toBe(1);
    expect(loopDayAt(at, 'UTC').weekday).toBe(2);
  });

  it('puts a chore on the day it was done, not the day it was approved', () => {
    expect(loopDayForCompletion('2026-12-14', Date.UTC(2026, 11, 16), 'UTC').dayId).toBe('2026-12-14');
    expect(loopDayForCompletion('2026-W51', Date.UTC(2026, 11, 16, 12), 'UTC').dayId).toBe('2026-12-16');
  });

  it('groups weeks into seasons of four', () => {
    expect(seasonOf(EVENT_LOOPS, 9)).toEqual({ season: 2, position: 1 });
  });
});

describe('targets fit each kid', () => {
  const monday = dailyEventFor(EVENT_LOOPS, 1)!; // Finish 2 chores
  const saturday = dailyEventFor(EVENT_LOOPS, 6)!; // a level 4+ chore

  it('shrinks to the chores a kid has that day', () => {
    const oneChore: KidSchedule = { chores: [{ difficulty: 1, schedule: { type: 'daily' } }], restDays: [] };
    expect(dailyTarget(monday, busyKid, 1)).toBe(2);
    expect(dailyTarget(monday, oneChore, 1)).toBe(1);
    expect(dailyTarget(saturday, oneChore, 6)).toBe(0);
  });

  it('rests on a rest day', () => {
    expect(dailyTarget(monday, { ...busyKid, restDays: [1] }, 1)).toBe(0);
  });

  it('shrinks weekly goals too', () => {
    const bigJobs = EVENT_LOOPS.weekly.find((e) => e.id === 'big-job-week')!;
    const twoBig: KidSchedule = { chores: [{ difficulty: 4, schedule: { type: 'daily', days: [2, 4] } }], restDays: [] };
    expect(weeklyTarget(bigJobs, busyKid)).toBe(4);
    expect(weeklyTarget(bigJobs, twoBig)).toBe(2);
    const everyDay = EVENT_LOOPS.weekly.find((e) => e.goal.kind === 'days')!;
    expect(weeklyTarget(everyDay, twoBig)).toBe(2);
    expect(weeklyTarget(everyDay, { ...twoBig, restDays: [0, 6] })).toBe(4);
  });

  it('writes the goal for the kid', () => {
    expect(loopGoalText(monday.goal, 1)).toBe('Finish 1 chore');
    expect(loopGoalText(saturday.goal, 1)).toBe('Finish 1 level 4+ chore');
  });
});

describe('counting and bonuses', () => {
  // Monday 2026-12-14; the weekly event that week depends on the epoch.
  const mon = loopDayOf(2026, 12, 14);

  it('pays the daily bonus once when the goal is met', () => {
    let p = EMPTY_LOOP_PROGRESS;
    let r = run(p, mon, { difficulty: 2 });
    expect(r.grants.filter((g) => g.source === 'daily')).toHaveLength(0);
    p = r.progress;
    r = run(p, mon, { difficulty: 3 });
    const daily = r.grants.filter((g) => g.source === 'daily');
    expect(daily).toHaveLength(1);
    expect(daily[0]).toMatchObject({ key: 'daily_2026-12-14', gold: 25, eventId: 'monday-kickoff' });
    p = r.progress;
    r = run(p, mon, { difficulty: 3 });
    expect(r.grants.filter((g) => g.source === 'daily')).toHaveLength(0);
  });

  it('ignores activity that does not fit the goal', () => {
    const r = run(EMPTY_LOOP_PROGRESS, mon, undefined, true);
    expect(r.progress.daily['2026-12-14']).toBeUndefined();
  });

  it('finishes a weekly event and, after 3 in a season, the season goal', () => {
    // Find a Monday at the start of a season.
    let start = mon;
    while (seasonOf(EVENT_LOOPS, start.weekIndex).position !== 0) start = loopDayOf(...shift(start.dayId, 7));
    let p = EMPTY_LOOP_PROGRESS;
    const seasonGrants = [];
    for (let w = 0; w < 3; w++) {
      const weekMon = loopDayOf(...shift(start.dayId, 7 * w));
      const event = weeklyEventFor(EVENT_LOOPS, weekMon.weekIndex)!;
      let finished = false;
      for (let i = 0; i < 7 && !finished; i++) {
        const d = loopDayOf(...shift(weekMon.dayId, i));
        for (let k = 0; k < 5 && !finished; k++) {
          const r = run(p, d, { difficulty: 5 }, event.goal.kind === 'battles');
          p = r.progress;
          if (r.grants.some((g) => g.source === 'weekly')) finished = true;
          seasonGrants.push(...r.grants.filter((g) => g.source === 'season'));
        }
      }
      expect(finished).toBe(true);
    }
    expect(seasonGrants).toHaveLength(1);
    expect(seasonGrants[0]!.chests[0]!.tier).toBe(EVENT_LOOPS.season.chestTier);
    expect(p.badges).toBe(1);
  });

  it('awards a season title at 3 badges', () => {
    const p: LoopProgress = { ...EMPTY_LOOP_PROGRESS, badges: 2 };
    let start = mon;
    while (seasonOf(EVENT_LOOPS, start.weekIndex).position !== 0) start = loopDayOf(...shift(start.dayId, 7));
    const { season } = seasonOf(EVENT_LOOPS, start.weekIndex);
    const pre: LoopProgress = { ...p, seasons: { [`s${season}`]: { weeksDone: [1, 2], done: false } } };
    const event = weeklyEventFor(EVENT_LOOPS, start.weekIndex)!;
    let q = pre;
    let title: string | null = null;
    for (let i = 0; i < 7 && !title; i++) {
      for (let k = 0; k < 5 && !title; k++) {
        const r = run(q, loopDayOf(...shift(start.dayId, i)), { difficulty: 5 }, event.goal.kind === 'battles');
        q = r.progress;
        title = r.grants.find((g) => g.source === 'season')?.title ?? null;
      }
    }
    expect(title).toBe('Steady Hero');
  });

  it('reads saved progress back and shows the kid where they stand', () => {
    const r = run(EMPTY_LOOP_PROGRESS, mon, { difficulty: 2 });
    const back = parseLoopProgress(JSON.parse(JSON.stringify(r.progress)));
    expect(back).toEqual(r.progress);
    const status = loopStatus(EVENT_LOOPS, ON, back, busyKid, mon);
    expect(status.daily).toMatchObject({ name: 'Monday Kickoff', target: 2, count: 1, done: false });
    expect(status.weekly?.target).toBeGreaterThan(0);
    expect(status.season?.weeks).toBe(4);
    expect(loopStatus(EVENT_LOOPS, { daily: false, weekly: false }, back, busyKid, mon)).toEqual({ daily: null, weekly: null, season: null });
    expect(parseLoopProgress('junk')).toEqual(EMPTY_LOOP_PROGRESS);
  });
});

function shift(dayId: string, days: number): [number, number, number] {
  const [y, m, d] = dayId.split('-').map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()];
}
