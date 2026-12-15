// Family goals: a long-term target a parent writes in their own words ("New game console") and
// ties to something the game counts. Only parents see the text; a goal can show kids a
// "Mystery goal" bar with numbers only. Parents have full control: they change the target or what
// it counts, add to or take away from the count by hand, and choose what a missed day does.
// Pure rules shared by the server (which counts on chore approval) and the app (which shows it).

import { isoWeekOfDate } from './time';
import type { ChoreSchedule, Difficulty, Weekday } from './types';

export type GoalCounts = 'chores' | 'stars' | 'choreDays' | 'choreTimes';
export type GoalDaysMode = 'total' | 'streak';
export type GoalMissRule = 'reset' | 'forgiveOne';
export type GoalStatus = 'active' | 'reached' | 'given';

export const GOAL_COUNTS: readonly GoalCounts[] = ['chores', 'stars', 'choreDays', 'choreTimes'];
export const GOAL_LIMITS = { title: 60, note: 300, target: 100_000, adjust: 100_000, active: 10, kids: 10, days: 400 } as const;

/** What a parent sets. */
export interface FamilyGoalSettings {
  readonly title: string;
  readonly note: string;
  readonly memberIds: readonly string[];
  readonly counts: GoalCounts;
  /** 'chores': count chores of this level or higher. */
  readonly minDifficulty: Difficulty;
  /** 'choreDays' and 'choreTimes': the chore that counts. */
  readonly choreId: string | null;
  /** 'choreDays': days in total, or days in a row (each day the chore is due). */
  readonly daysMode: GoalDaysMode;
  /** Days in a row: a missed due day starts over, or one missed day a week (Monday-Sunday) is forgiven. */
  readonly missRule: GoalMissRule;
  readonly target: number;
  /** Last day that counts ('YYYY-MM-DD'), or null for no end. */
  readonly endsOn: string | null;
  /** Show kids a "Mystery goal" bar (numbers only, never the parent's text). */
  readonly showKid: boolean;
}

export interface FamilyGoal extends FamilyGoalSettings {
  /** Day counting starts ('YYYY-MM-DD', the day the goal was made). */
  readonly startDay: string;
  /** What the game counted (for days in a row: the current run). */
  readonly counted: number;
  /** The parent's hand changes, added to what the game counted. */
  readonly adjust: number;
  /** Day of the last hand change. A days-in-a-row run that breaks after it drops the hand change. */
  readonly adjustDay: string | null;
  /** 'choreDays': counted days (or weeks, for a weekly chore in a row), newest kept. */
  readonly days: readonly string[];
  /** Days in a row: the missed day (or week) that ended the last run, or null if it never broke. */
  readonly breakAt: string | null;
  readonly status: GoalStatus;
  readonly reachedAtMs: number | null;
  readonly givenAtMs: number | null;
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

const DAY_ID = /^\d{4}-\d{2}-\d{2}$/;

/** Problems with a parent's settings; empty when good. Kid and chore ids are checked by the caller. */
export function validateGoalSettings(s: FamilyGoalSettings): string[] {
  const errors: string[] = [];
  const title = s.title.trim();
  if (title.length < 1 || title.length > GOAL_LIMITS.title) errors.push(`title must be 1-${GOAL_LIMITS.title} characters`);
  if (s.note.length > GOAL_LIMITS.note) errors.push(`note must be at most ${GOAL_LIMITS.note} characters`);
  if (s.memberIds.length < 1 || s.memberIds.length > GOAL_LIMITS.kids) errors.push('pick at least one kid');
  if (!GOAL_COUNTS.includes(s.counts)) errors.push('unknown goal kind');
  if ((s.counts === 'choreDays' || s.counts === 'choreTimes') && !s.choreId) errors.push('pick the chore that counts');
  if (!Number.isInteger(s.target) || s.target < 1 || s.target > GOAL_LIMITS.target) errors.push(`target must be 1-${GOAL_LIMITS.target}`);
  if (s.endsOn !== null && !DAY_ID.test(s.endsOn)) errors.push('end date must be YYYY-MM-DD');
  return errors;
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

function parts(dayId: string): [number, number, number] {
  const [y, m, d] = dayId.split('-').map(Number) as [number, number, number];
  return [y, m, d];
}

function addDays(dayId: string, n: number): string {
  const [y, m, d] = parts(dayId);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${String(t.getUTCFullYear()).padStart(4, '0')}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

function weekdayOf(dayId: string): Weekday {
  const [y, m, d] = parts(dayId);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() as Weekday;
}

function weekIdOf(dayId: string): string {
  const { isoYear, week } = isoWeekOfDate(...parts(dayId));
  return `${isoYear}-W${String(week).padStart(2, '0')}`;
}

/** The streak unit for a chore: each due day for a daily chore, each week for a weekly or one-off chore. */
function isDaily(schedule: ChoreSchedule | null): boolean {
  return schedule === null || schedule.type === 'daily';
}

function dueOn(schedule: ChoreSchedule | null, weekday: Weekday): boolean {
  if (!schedule || schedule.type !== 'daily') return true;
  return !schedule.days || schedule.days.length === 0 || schedule.days.includes(weekday);
}

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------

export interface GoalContext {
  /** The counted chore's schedule ('choreDays' in a row), or null. */
  readonly schedule: ChoreSchedule | null;
  /** Rest days of the goal's kids: a rest day is never a miss. */
  readonly restDays: readonly Weekday[];
  /** Today, 'YYYY-MM-DD' in the family time zone. */
  readonly today: string;
}

/**
 * Length of the days-in-a-row run as of `today`, and the miss that ended the run before it.
 * Today not done yet is not a miss. Daily chores step day by day over due days; weekly chores
 * step week by week.
 */
export function streakRun(goal: Pick<FamilyGoal, 'days' | 'missRule' | 'startDay'>, ctx: GoalContext): { readonly length: number; readonly breakAt: string | null } {
  const have = new Set(goal.days);
  let length = 0;
  let breakAt: string | null = null;
  const forgiven = new Set<string>();
  if (isDaily(ctx.schedule)) {
    let day = ctx.today;
    for (let i = 0; i < GOAL_LIMITS.days + 7 && day >= goal.startDay; i++, day = addDays(day, -1)) {
      const wd = weekdayOf(day);
      if (have.has(day)) {
        length += 1;
        continue;
      }
      if (day === ctx.today || !dueOn(ctx.schedule, wd) || ctx.restDays.includes(wd)) continue;
      const wk = weekIdOf(day);
      if (goal.missRule === 'forgiveOne' && !forgiven.has(wk)) {
        forgiven.add(wk);
        continue;
      }
      breakAt = day;
      break;
    }
  } else {
    let day = ctx.today;
    const thisWeek = weekIdOf(day);
    const weeks = new Set(goal.days);
    for (let i = 0; i < 120 && day >= addDays(goal.startDay, -6); i++, day = addDays(day, -7)) {
      const wk = weekIdOf(day);
      if (weeks.has(wk)) {
        length += 1;
        continue;
      }
      if (wk === thisWeek) continue;
      breakAt = wk;
      break;
    }
  }
  return { length, breakAt };
}

function adjustApplies(goal: FamilyGoal): boolean {
  if (goal.counts !== 'choreDays' || goal.daysMode !== 'streak') return true;
  if (goal.adjustDay === null || goal.breakAt === null) return true;
  // A miss after the hand change broke the streak, so the change no longer applies.
  const adjustUnit = goal.breakAt.includes('W') ? weekIdOf(goal.adjustDay) : goal.adjustDay;
  return goal.breakAt < adjustUnit;
}

/** Where the goal stands, as stored (the server refreshes days in a row on each approval). */
export function goalProgress(goal: FamilyGoal): number {
  return Math.max(0, goal.counted + (adjustApplies(goal) ? goal.adjust : 0));
}

/** Where the goal stands today, re-checking a days-in-a-row run for days missed since. */
export function goalProgressNow(goal: FamilyGoal, ctx: GoalContext): number {
  if (goal.counts !== 'choreDays' || goal.daysMode !== 'streak' || goal.status !== 'active') return goalProgress(goal);
  const run = streakRun(goal, ctx);
  return goalProgress({ ...goal, counted: run.length, breakAt: run.breakAt });
}

function settle(goal: FamilyGoal, nowMs: number): FamilyGoal {
  const p = goalProgress(goal);
  if (goal.status === 'active' && p >= goal.target) return { ...goal, status: 'reached', reachedAtMs: nowMs };
  if (goal.status === 'reached' && p < goal.target) return { ...goal, status: 'active', reachedAtMs: null };
  return goal;
}

/** One approved chore. */
export interface GoalApproval {
  readonly memberId: string;
  readonly choreId: string;
  readonly difficulty: Difficulty;
  readonly stars: number;
  /** Day the kid did it. */
  readonly dayId: string;
}

/** Count one approved chore toward a goal; null when it doesn't count. */
export function applyGoalApproval(goal: FamilyGoal, a: GoalApproval, ctx: GoalContext, nowMs: number): FamilyGoal | null {
  if (goal.status !== 'active' || !goal.memberIds.includes(a.memberId)) return null;
  if (a.dayId < goal.startDay || (goal.endsOn !== null && a.dayId > goal.endsOn)) return null;
  let next: FamilyGoal;
  switch (goal.counts) {
    case 'chores':
      if (a.difficulty < goal.minDifficulty) return null;
      next = { ...goal, counted: goal.counted + 1 };
      break;
    case 'stars':
      if (a.stars <= 0) return null;
      next = { ...goal, counted: goal.counted + a.stars };
      break;
    case 'choreTimes':
      if (a.choreId !== goal.choreId) return null;
      next = { ...goal, counted: goal.counted + 1 };
      break;
    case 'choreDays': {
      if (a.choreId !== goal.choreId) return null;
      const streak = goal.daysMode === 'streak';
      const unit = streak && !isDaily(ctx.schedule) ? weekIdOf(a.dayId) : a.dayId;
      if (goal.days.includes(unit)) return null;
      const days = [...goal.days, unit].sort().slice(-GOAL_LIMITS.days);
      if (streak) {
        const run = streakRun({ ...goal, days }, ctx);
        next = { ...goal, days, counted: run.length, breakAt: run.breakAt };
      } else {
        next = { ...goal, days, counted: goal.counted + 1 };
      }
      break;
    }
  }
  return settle(next, nowMs);
}

/** A new goal from a parent's settings. */
export function newFamilyGoal(s: FamilyGoalSettings, today: string): FamilyGoal {
  return {
    ...s,
    title: s.title.trim(),
    note: s.note.trim(),
    startDay: today,
    counted: 0,
    adjust: 0,
    adjustDay: null,
    days: [],
    breakAt: null,
    status: 'active',
    reachedAtMs: null,
    givenAtMs: null,
  };
}

/**
 * A parent's edit. Changing what the goal counts keeps the number reached so far (as a hand change)
 * and starts the game's own count over from today.
 */
export function editFamilyGoal(goal: FamilyGoal, s: FamilyGoalSettings, today: string, nowMs: number): FamilyGoal {
  const recount = s.counts !== goal.counts || s.choreId !== goal.choreId || s.daysMode !== goal.daysMode || s.minDifficulty !== goal.minDifficulty;
  let next: FamilyGoal = { ...goal, ...s, title: s.title.trim(), note: s.note.trim() };
  if (recount) next = { ...next, adjust: goalProgress(goal), adjustDay: today, counted: 0, days: [], breakAt: null, startDay: today };
  return settle(next, nowMs);
}

/** A parent adds to (or takes away from) the count by hand. The count never goes below 0. */
export function adjustFamilyGoal(goal: FamilyGoal, delta: number, today: string, nowMs: number): FamilyGoal {
  const current = goalProgress(goal);
  const d = Math.max(-current, Math.trunc(delta));
  const base = adjustApplies(goal) ? goal.adjust : 0;
  return settle({ ...goal, adjust: base + d, adjustDay: today }, nowMs);
}

/** Mark a reached goal as given (the real-world reward was handed over), or reopen it. */
export function setGoalGiven(goal: FamilyGoal, given: boolean, nowMs: number): FamilyGoal {
  if (given) return { ...goal, status: 'given', givenAtMs: nowMs };
  return settle({ ...goal, status: 'active', givenAtMs: null, reachedAtMs: null }, nowMs);
}

/** What kids may see of a goal: numbers only. */
export interface GoalBar {
  readonly memberIds: readonly string[];
  readonly progress: number;
  readonly target: number;
  readonly status: GoalStatus;
}

export function goalBar(goal: FamilyGoal): GoalBar {
  return { memberIds: [...goal.memberIds], progress: Math.min(goalProgress(goal), goal.target), target: goal.target, status: goal.status };
}

/** Plain-words summary for the parent list, e.g. "100 chores of level 4 or higher". */
export function goalCountsText(goal: Pick<FamilyGoal, 'counts' | 'minDifficulty' | 'daysMode' | 'target'>, choreTitle: string | null): string {
  const n = goal.target;
  const chore = choreTitle ? `"${choreTitle}"` : 'the chosen chore';
  switch (goal.counts) {
    case 'chores':
      return goal.minDifficulty > 1 ? `${n} chores of level ${goal.minDifficulty} or higher` : `${n} chores`;
    case 'stars':
      return `${n} Stars earned`;
    case 'choreTimes':
      return `${n} times doing ${chore}`;
    case 'choreDays':
      return goal.daysMode === 'streak' ? `${n} days in a row of ${chore}` : `${n} days of ${chore}`;
  }
}

// ---------------------------------------------------------------------------
// Reading saved goals (tolerant)
// ---------------------------------------------------------------------------

function rec(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}
const int = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : d);
const strOr = (v: unknown, d: string): string => (typeof v === 'string' ? v : d);
const strOrNull = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);

export function parseFamilyGoal(raw: unknown): FamilyGoal {
  const o = rec(raw);
  const counts = GOAL_COUNTS.includes(o['counts'] as GoalCounts) ? (o['counts'] as GoalCounts) : 'chores';
  const md = int(o['minDifficulty'], 1);
  const status = o['status'] === 'reached' || o['status'] === 'given' ? o['status'] : 'active';
  return {
    title: strOr(o['title'], 'Goal'),
    note: strOr(o['note'], ''),
    memberIds: Array.isArray(o['memberIds']) ? o['memberIds'].filter((m): m is string => typeof m === 'string') : [],
    counts,
    minDifficulty: (md >= 1 && md <= 5 ? md : 1) as Difficulty,
    choreId: strOrNull(o['choreId']),
    daysMode: o['daysMode'] === 'streak' ? 'streak' : 'total',
    missRule: o['missRule'] === 'forgiveOne' ? 'forgiveOne' : 'reset',
    target: Math.max(1, int(o['target'], 1)),
    endsOn: strOrNull(o['endsOn']),
    showKid: o['showKid'] === true,
    startDay: strOr(o['startDay'], '1970-01-01'),
    counted: Math.max(0, int(o['counted'])),
    adjust: int(o['adjust']),
    adjustDay: strOrNull(o['adjustDay']),
    days: Array.isArray(o['days']) ? o['days'].filter((d): d is string => typeof d === 'string') : [],
    breakAt: strOrNull(o['breakAt']),
    status,
    reachedAtMs: typeof o['reachedAtMs'] === 'number' ? o['reachedAtMs'] : null,
    givenAtMs: typeof o['givenAtMs'] === 'number' ? o['givenAtMs'] : null,
  };
}

export function parseGoalBar(raw: unknown): GoalBar {
  const o = rec(raw);
  const status = o['status'] === 'reached' || o['status'] === 'given' ? o['status'] : 'active';
  return {
    memberIds: Array.isArray(o['memberIds']) ? o['memberIds'].filter((m): m is string => typeof m === 'string') : [],
    progress: Math.max(0, int(o['progress'])),
    target: Math.max(1, int(o['target'], 1)),
    status,
  };
}
