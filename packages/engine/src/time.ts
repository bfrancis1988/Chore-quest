import type { Weekday } from './types';

export interface LocalDate {
  readonly year: number;
  /** 1-12 */
  readonly month: number;
  /** 1-31 */
  readonly day: number;
  readonly weekday: Weekday;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let f = formatterCache.get(timeZone);
  if (!f) {
    // Throws RangeError for an unknown time zone.
    f = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' });
    formatterCache.set(timeZone, f);
  }
  return f;
}

/** True if the runtime knows this IANA time zone. */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    formatterFor(timeZone);
    return true;
  } catch {
    return false;
  }
}

/** Calendar date of an instant in a time zone (via Intl). */
export function localDate(date: Date | number, timeZone: string): LocalDate {
  const d = typeof date === 'number' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) throw new RangeError('invalid date');
  let year = 0;
  let month = 0;
  let day = 0;
  for (const part of formatterFor(timeZone).formatToParts(d)) {
    if (part.type === 'year') year = Number(part.value);
    else if (part.type === 'month') month = Number(part.value);
    else if (part.type === 'day') day = Number(part.value);
  }
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay() as Weekday;
  return { year, month, day, weekday };
}

function pad(n: number, width: number): string {
  return String(n).padStart(width, '0');
}

/** Local day id 'YYYY-MM-DD' (completions period for daily chores, lastPatrolDay). */
export function localDayId(date: Date | number, timeZone: string): string {
  const { year, month, day } = localDate(date, timeZone);
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

/** Local weekday, 0 = Sunday ... 6 = Saturday. */
export function localWeekday(date: Date | number, timeZone: string): Weekday {
  return localDate(date, timeZone).weekday;
}

/** ISO 8601 week of a calendar date: weeks start Monday; week 1 contains the year's first Thursday. */
export function isoWeekOfDate(year: number, month: number, day: number): { readonly isoYear: number; readonly week: number } {
  const utc = new Date(Date.UTC(year, month - 1, day));
  const isoDay = utc.getUTCDay() === 0 ? 7 : utc.getUTCDay(); // Mon=1..Sun=7
  // Thursday of this week decides the ISO year.
  utc.setUTCDate(utc.getUTCDate() + 4 - isoDay);
  const isoYear = utc.getUTCFullYear();
  const yearStart = Date.UTC(isoYear, 0, 1);
  const week = Math.ceil(((utc.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return { isoYear, week };
}

/** ISO week id 'YYYY-Www' for an instant in the family's time zone (raid doc id, weekly chore period). */
export function isoWeekId(date: Date | number, timeZone: string): string {
  const { year, month, day } = localDate(date, timeZone);
  const { isoYear, week } = isoWeekOfDate(year, month, day);
  return `${pad(isoYear, 4)}-W${pad(week, 2)}`;
}
