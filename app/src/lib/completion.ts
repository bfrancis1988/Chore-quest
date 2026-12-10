// Pure helpers for chore periods and completion doc ids (CONTRACT: completions/{choreId_memberId_period}).
// Periods: daily chores use the family-local day id 'YYYY-MM-DD'; weekly chores use the ISO week id
// 'YYYY-Www'. A 'once' chore uses the local day it was created, so it can only ever be done once.

import { isoWeekId, localDayId, localWeekday, type ChoreSchedule, type Weekday } from '@chore-legends/engine';

/** Builds the completion doc id the security rules require: `${choreId}_${memberId}_${period}`. */
export function completionId(choreId: string, memberId: string, period: string): string {
  if (!choreId || !memberId || !period) throw new Error('completionId needs choreId, memberId and period');
  if (choreId.includes('/') || memberId.includes('/')) throw new Error('ids must not contain "/"');
  return `${choreId}_${memberId}_${period}`;
}

export interface ChoreTiming {
  readonly schedule: ChoreSchedule;
  /** Epoch ms the chore was created (server timestamp); null while the write is pending. */
  readonly createdAt: number | null;
}

/** The completion period for a chore at `now` in the family's time zone. null = not available yet. */
export function chorePeriod(chore: ChoreTiming, now: Date | number, timeZone: string): string | null {
  switch (chore.schedule.type) {
    case 'daily':
      return localDayId(now, timeZone);
    case 'weekly':
      return isoWeekId(now, timeZone);
    case 'once':
      return chore.createdAt === null ? null : localDayId(chore.createdAt, timeZone);
  }
}

/** Whether a chore shows on today's quest board (ignores whether it was already done). */
export function isChoreDueToday(chore: ChoreTiming, now: Date | number, timeZone: string): boolean {
  const { schedule } = chore;
  if (schedule.type === 'daily') {
    if (!schedule.days || schedule.days.length === 0) return true;
    return schedule.days.includes(localWeekday(now, timeZone));
  }
  // Weekly chores are open all week; once chores stay until done.
  return chorePeriod(chore, now, timeZone) !== null;
}

/** Completion id for a kid and chore right now, or null if the chore has no period yet. */
export function completionIdFor(
  chore: ChoreTiming & { readonly id: string },
  memberId: string,
  now: Date | number,
  timeZone: string,
): string | null {
  const period = chorePeriod(chore, now, timeZone);
  return period === null ? null : completionId(chore.id, memberId, period);
}

const DAY_MS = 86_400_000;

export interface WeekDay {
  readonly dayId: string;
  readonly weekday: Weekday;
}

/** The local days (so far, oldest first) of the current ISO week in the family's time zone. */
export function daysThisWeekSoFar(now: Date | number, timeZone: string): WeekDay[] {
  const t = typeof now === 'number' ? now : now.getTime();
  const week = isoWeekId(t, timeZone);
  const out: WeekDay[] = [];
  for (let k = 0; k < 7; k += 1) {
    const at = t - k * DAY_MS;
    if (isoWeekId(at, timeZone) !== week) break;
    const dayId = localDayId(at, timeZone);
    if (!out.some((d) => d.dayId === dayId)) out.unshift({ dayId, weekday: localWeekday(at, timeZone) });
  }
  return out;
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function weekdayShort(d: Weekday): string {
  return WEEKDAY_SHORT[d];
}

/** Human text for a schedule, e.g. "Every day", "Mon, Wed", "Once a week (Sat)". */
export function scheduleLabel(schedule: ChoreSchedule): string {
  const days = schedule.days ?? [];
  switch (schedule.type) {
    case 'daily':
      return days.length === 0 || days.length === 7 ? 'Every day' : days.map(weekdayShort).join(', ');
    case 'weekly':
      return days.length === 0 ? 'Once a week' : `Once a week (${days.map(weekdayShort).join(', ')})`;
    case 'once':
      return 'Just once';
  }
}
