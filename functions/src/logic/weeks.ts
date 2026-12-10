// Week id helpers on top of the engine's isoWeekOfDate. Pure.
import { isoWeekOfDate } from '@chore-legends/engine';

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const WEEK_RE = /^(\d{4})-W(\d{2})$/;

function pad(n: number, width: number): string {
  return String(n).padStart(width, '0');
}

export function isDayId(s: string): boolean {
  return DAY_RE.test(s);
}

export function isWeekId(s: string): boolean {
  return WEEK_RE.test(s);
}

/** ISO week id of a completion period ('YYYY-MM-DD' or 'YYYY-Www'); null for anything else. */
export function weekIdForPeriod(period: string): string | null {
  const d = DAY_RE.exec(period);
  if (d) {
    const { isoYear, week } = isoWeekOfDate(Number(d[1]), Number(d[2]), Number(d[3]));
    return `${pad(isoYear, 4)}-W${pad(week, 2)}`;
  }
  return WEEK_RE.test(period) ? period : null;
}

/** UTC midnight of the Monday that starts an ISO week. */
export function mondayOfWeek(weekId: string): Date {
  const m = WEEK_RE.exec(weekId);
  if (!m) throw new RangeError(`bad week id ${weekId}`);
  const year = Number(m[1]);
  const week = Number(m[2]);
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const isoDay = jan4.getUTCDay() === 0 ? 7 : jan4.getUTCDay();
  return new Date(Date.UTC(year, 0, 4 - (isoDay - 1) + (week - 1) * 7));
}

export function addWeeks(weekId: string, n: number): string {
  const monday = mondayOfWeek(weekId);
  monday.setUTCDate(monday.getUTCDate() + 7 * n);
  const { isoYear, week } = isoWeekOfDate(monday.getUTCFullYear(), monday.getUTCMonth() + 1, monday.getUTCDate());
  return `${pad(isoYear, 4)}-W${pad(week, 2)}`;
}

/** ISO week number (1-53) of a week id. */
export function weekNumber(weekId: string): number {
  const m = WEEK_RE.exec(weekId);
  if (!m) throw new RangeError(`bad week id ${weekId}`);
  return Number(m[2]);
}

/** Every week id from `from` to `to`, inclusive (empty if from > to). Capped at `max` entries, keeping the latest. */
export function weekIdsBetween(from: string, to: string, max = 60): string[] {
  if (from > to) return [];
  const out: string[] = [];
  let w = from;
  // Guard: at most ~10 years of weeks.
  for (let i = 0; i < 600 && w <= to; i += 1) {
    out.push(w);
    w = addWeeks(w, 1);
  }
  return out.slice(-max);
}
