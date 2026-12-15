import { describe, expect, it } from 'vitest';
import {
  adjustFamilyGoal,
  applyGoalApproval,
  editFamilyGoal,
  goalBar,
  goalCountsText,
  goalProgress,
  goalProgressNow,
  newFamilyGoal,
  parseFamilyGoal,
  setGoalGiven,
  validateGoalSettings,
  type FamilyGoal,
  type FamilyGoalSettings,
  type GoalApproval,
  type GoalContext,
} from '../src';

const base: FamilyGoalSettings = {
  title: 'New game console',
  note: 'Big one for summer',
  memberIds: ['kid1'],
  counts: 'chores',
  minDifficulty: 4,
  choreId: null,
  daysMode: 'total',
  missRule: 'reset',
  target: 3,
  endsOn: null,
  showKid: true,
};
const ctx = (today: string, over: Partial<GoalContext> = {}): GoalContext => ({ schedule: { type: 'daily' }, restDays: [], today, ...over });
const chore = (dayId: string, over: Partial<GoalApproval> = {}): GoalApproval => ({ memberId: 'kid1', choreId: 'run', difficulty: 4, stars: 4, dayId, ...over });

function feed(goal: FamilyGoal, days: string[], over: Partial<GoalApproval> = {}, c: Partial<GoalContext> = {}): FamilyGoal {
  let g = goal;
  for (const d of days) g = applyGoalApproval(g, chore(d, over), ctx(d, c), 1) ?? g;
  return g;
}

describe('family goal settings', () => {
  it('accepts a parent goal and catches bad ones', () => {
    expect(validateGoalSettings(base)).toEqual([]);
    expect(validateGoalSettings({ ...base, title: ' ', memberIds: [], target: 0 })).toHaveLength(3);
    expect(validateGoalSettings({ ...base, counts: 'choreDays' })).toContain('pick the chore that counts');
  });

  it('describes the goal for parents', () => {
    expect(goalCountsText({ ...base, target: 100 }, null)).toBe('100 chores of level 4 or higher');
    expect(goalCountsText({ ...base, counts: 'choreDays', daysMode: 'streak', target: 30 }, '15-minute run')).toBe('30 days in a row of "15-minute run"');
  });
});

describe('counting', () => {
  it('counts big chores for the chosen kid, from the day the goal was made', () => {
    let g = newFamilyGoal(base, '2026-12-14');
    expect(applyGoalApproval(g, chore('2026-12-13'), ctx('2026-12-14'), 1)).toBeNull();
    expect(applyGoalApproval(g, chore('2026-12-14', { difficulty: 3 }), ctx('2026-12-14'), 1)).toBeNull();
    expect(applyGoalApproval(g, chore('2026-12-14', { memberId: 'kid2' }), ctx('2026-12-14'), 1)).toBeNull();
    g = feed(g, ['2026-12-14', '2026-12-15', '2026-12-16']);
    expect(goalProgress(g)).toBe(3);
    expect(g.status).toBe('reached');
    expect(applyGoalApproval(g, chore('2026-12-17'), ctx('2026-12-17'), 1)).toBeNull();
  });

  it('counts Stars earned', () => {
    const g = feed(newFamilyGoal({ ...base, counts: 'stars', target: 300 }, '2026-12-14'), ['2026-12-14', '2026-12-14']);
    expect(goalProgress(g)).toBe(8);
  });

  it('stops counting after the end date', () => {
    const g = newFamilyGoal({ ...base, endsOn: '2026-12-15' }, '2026-12-14');
    expect(applyGoalApproval(g, chore('2026-12-16'), ctx('2026-12-16'), 1)).toBeNull();
  });

  it('counts days of a chore once each day, across kids', () => {
    const settings = { ...base, counts: 'choreDays' as const, choreId: 'run', memberIds: ['kid1', 'kid2'], target: 30 };
    let g = feed(newFamilyGoal(settings, '2026-12-14'), ['2026-12-14', '2026-12-14', '2026-12-16']);
    g = applyGoalApproval(g, chore('2026-12-16', { memberId: 'kid2' }), ctx('2026-12-16'), 1) ?? g;
    expect(goalProgress(g)).toBe(2);
  });
});

describe('days in a row', () => {
  const streak = { ...base, counts: 'choreDays' as const, choreId: 'run', daysMode: 'streak' as const, target: 30 };

  it('runs over due days and starts over after a miss', () => {
    let g = feed(newFamilyGoal(streak, '2026-12-14'), ['2026-12-14', '2026-12-15', '2026-12-16']);
    expect(goalProgress(g)).toBe(3);
    // Today not done yet is not a miss.
    expect(goalProgressNow(g, ctx('2026-12-17'))).toBe(3);
    // The 17th was missed.
    expect(goalProgressNow(g, ctx('2026-12-18'))).toBe(0);
    g = feed(g, ['2026-12-18']);
    expect(goalProgress(g)).toBe(1);
  });

  it('skips days the chore is not due and rest days', () => {
    const c = { schedule: { type: 'daily' as const, days: [1, 3, 5] as (1 | 3 | 5)[] } };
    // Mon 14, Wed 16, Fri 18: Tue and Thu are not due.
    const g = feed(newFamilyGoal(streak, '2026-12-14'), ['2026-12-14', '2026-12-16', '2026-12-18'], {}, c);
    expect(goalProgress(g)).toBe(3);
    const rest = feed(newFamilyGoal(streak, '2026-12-14'), ['2026-12-14', '2026-12-16'], {}, { restDays: [2] });
    expect(goalProgress(rest)).toBe(2);
  });

  it('forgives one missed day a week when the parent picks that', () => {
    const g = feed(newFamilyGoal({ ...streak, missRule: 'forgiveOne' }, '2026-12-14'), ['2026-12-14', '2026-12-16', '2026-12-17']);
    expect(goalProgress(g)).toBe(3);
    // A second miss in the same week breaks it.
    expect(goalProgressNow(g, ctx('2026-12-20'))).toBe(0);
  });

  it('counts weekly chores week by week', () => {
    const g = feed(newFamilyGoal(streak, '2026-12-14'), ['2026-12-15', '2026-12-23'], {}, { schedule: { type: 'weekly' } });
    expect(goalProgress(g)).toBe(2);
  });

  it('keeps a hand change until the streak breaks after it', () => {
    let g = adjustFamilyGoal(newFamilyGoal(streak, '2026-12-14'), 10, '2026-12-14', 1);
    g = feed(g, ['2026-12-14', '2026-12-15']);
    expect(goalProgress(g)).toBe(12);
    g = feed(g, ['2026-12-17']);
    expect(goalProgress(g)).toBe(1);
  });
});

describe('parent control', () => {
  it('adds and takes away by hand, never below 0, and reopens when the target rises', () => {
    let g = feed(newFamilyGoal(base, '2026-12-14'), ['2026-12-14']);
    g = adjustFamilyGoal(g, 5, '2026-12-14', 1);
    expect(goalProgress(g)).toBe(6);
    expect(g.status).toBe('reached');
    g = editFamilyGoal(g, { ...base, target: 10 }, '2026-12-15', 2);
    expect(g.status).toBe('active');
    g = adjustFamilyGoal(g, -50, '2026-12-15', 3);
    expect(goalProgress(g)).toBe(0);
  });

  it('keeps the number when the parent changes what it counts', () => {
    let g = feed(newFamilyGoal({ ...base, target: 100 }, '2026-12-14'), ['2026-12-14', '2026-12-15']);
    g = editFamilyGoal(g, { ...base, target: 100, counts: 'stars' }, '2026-12-16', 1);
    expect(goalProgress(g)).toBe(2);
    g = feed(g, ['2026-12-16']);
    expect(goalProgress(g)).toBe(6);
  });

  it('marks a reached goal as given, and can reopen it', () => {
    const g = feed(newFamilyGoal(base, '2026-12-14'), ['2026-12-14', '2026-12-15', '2026-12-16']);
    const given = setGoalGiven(g, true, 5);
    expect(given).toMatchObject({ status: 'given', givenAtMs: 5 });
    expect(setGoalGiven(given, false, 6).status).toBe('reached');
  });

  it('shows kids numbers only', () => {
    const g = feed(newFamilyGoal(base, '2026-12-14'), ['2026-12-14']);
    const bar = goalBar(g);
    expect(bar).toEqual({ memberIds: ['kid1'], progress: 1, target: 3, status: 'active' });
    expect(JSON.stringify(bar)).not.toContain('console');
  });

  it('reads a saved goal back', () => {
    const g = feed(newFamilyGoal(base, '2026-12-14'), ['2026-12-14']);
    expect(parseFamilyGoal(JSON.parse(JSON.stringify(g)))).toEqual(g);
  });
});
