import type { ChoreSchedule } from './types';

// ---------------------------------------------------------------------------
// Weekly goal
// ---------------------------------------------------------------------------

export const WEEKLY_GOAL_DAYS = 5;

/**
 * Weekly goal: at least 5 of 7 days "met". A met day is a day with an approved chore OR a parent rest day.
 * Pass the count of met days (use countMetDays to merge approved days and rest days without double counting).
 */
export function weeklyGoalMet(daysWithApprovedChore: number): boolean {
  return daysWithApprovedChore >= WEEKLY_GOAL_DAYS;
}

/** Distinct met days in a week: union of days with an approved chore and rest days (any day keys, e.g. weekday numbers or 'YYYY-MM-DD'). */
export function countMetDays<T extends string | number>(approvedDays: Iterable<T>, restDays: Iterable<T> = []): number {
  const set = new Set<T>(approvedDays);
  for (const d of restDays) set.add(d);
  return Math.min(7, set.size);
}

// ---------------------------------------------------------------------------
// Mastery
// ---------------------------------------------------------------------------

/** Consecutive perfect weeks needed to master a chore. */
export const MASTERY_WEEKS = 4;
/** Gold multiplier for a mastered chore (XP, Stars and Courage are unchanged). */
export const MASTERY_GOLD_MULTIPLIER = 0.5;

/** One ISO week of one chore for one kid. */
export interface MasteryWeek {
  /** 'YYYY-Www'. Entries are sorted by this before evaluation. */
  readonly weekId: string;
  /** Occurrences the chore was scheduled that week (0 = not scheduled; the week neither counts nor breaks a streak). */
  readonly scheduled: number;
  /** Occurrences approved that week. */
  readonly approved: number;
}

export interface MasteryResult {
  readonly mastered: boolean;
  /** True only when the latest week completed the streak (award the title now, exactly once). */
  readonly newlyMastered: boolean;
  /** Current run of perfect weeks (counting back from the latest week with something scheduled). */
  readonly streak: number;
}

function masteredIn(weeks: readonly MasteryWeek[]): boolean {
  let run = 0;
  for (const w of weeks) {
    if (w.scheduled <= 0) continue;
    if (w.approved >= w.scheduled) {
      run += 1;
      if (run >= MASTERY_WEEKS) return true;
    } else {
      run = 0;
    }
  }
  return false;
}

/**
 * Evaluate mastery from a chore's weekly history for one kid.
 * Mastered after 4 consecutive weeks where every scheduled occurrence was approved. Mastery is permanent:
 * once any 4-week perfect run exists (or `alreadyMastered` is true) it stays mastered.
 * `newlyMastered` is true when the history without its latest week was not yet mastered.
 */
export function updateMastery(history: readonly MasteryWeek[], alreadyMastered = false): MasteryResult {
  const weeks = [...history].sort((a, b) => (a.weekId < b.weekId ? -1 : a.weekId > b.weekId ? 1 : 0));
  let streak = 0;
  for (let i = weeks.length - 1; i >= 0; i -= 1) {
    const w = weeks[i];
    if (!w || w.scheduled <= 0) continue;
    if (w.approved >= w.scheduled) streak += 1;
    else break;
  }
  if (alreadyMastered) return { mastered: true, newlyMastered: false, streak };
  const mastered = masteredIn(weeks);
  const newlyMastered = mastered && !masteredIn(weeks.slice(0, -1));
  return { mastered, newlyMastered, streak };
}

/** Gold multiplier to pass to choreReward. */
export function masteryMultiplier(mastered: boolean): number {
  return mastered ? MASTERY_GOLD_MULTIPLIER : 1;
}

/** Permanent title awarded once when a chore is mastered, e.g. "Make My Bed Master". */
export function masteryTitle(choreTitle: string): string {
  return `${choreTitle.trim()} Master`;
}

/** How many times a schedule is due in a full week (daily: listed days or 7; weekly: 1; once: 0). */
export function occurrencesPerWeek(schedule: ChoreSchedule): number {
  switch (schedule.type) {
    case 'daily':
      return schedule.days && schedule.days.length > 0 ? new Set(schedule.days).size : 7;
    case 'weekly':
      return 1;
    case 'once':
      return 0;
  }
}
