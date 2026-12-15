// Event loops: a daily event for each weekday and a 4-week rotation of weekly events that repeat
// forever, plus a season goal (finish 3 of a season's 4 weekly events). The events live in
// content/packs/core/events.json; config/app.eventLoops switches each loop on or off.
// Pure rules shared by the server (which counts and pays) and the app (which shows progress).

import { chestSlot } from './gear';
import { localDate } from './time';
import type { ChoreSchedule, Difficulty, GearSlot, ItemTier, Weekday } from './types';

// ---------------------------------------------------------------------------
// Content
// ---------------------------------------------------------------------------

export type LoopGoalKind = 'chores' | 'stars' | 'battles' | 'days';

export interface LoopGoal {
  readonly kind: LoopGoalKind;
  readonly target: number;
  /** 'chores' only: count chores of this level or higher. */
  readonly minDifficulty?: Difficulty;
}

export interface LoopBonus {
  readonly gold: number;
  readonly shards?: number;
  /** Number of chore chests (one Common item and CHEST_SHARDS-style shards each). */
  readonly chest?: number;
}

export interface DailyLoopEvent {
  readonly id: string;
  readonly weekday: Weekday;
  readonly name: string;
  readonly goal: LoopGoal;
  readonly bonus: LoopBonus;
}

export interface WeeklyLoopEvent {
  readonly id: string;
  readonly name: string;
  readonly goal: LoopGoal;
  readonly bonus: LoopBonus;
}

export interface SeasonRules {
  /** Weekly events to finish out of the season's weeks (one season = one turn of the weekly loop). */
  readonly needed: number;
  readonly chestTier: ItemTier;
  readonly chestShards: number;
  readonly titles: readonly { readonly badges: number; readonly title: string }[];
}

export interface EventLoops {
  readonly daily: readonly DailyLoopEvent[];
  readonly weekly: readonly WeeklyLoopEvent[];
  readonly season: SeasonRules;
}

/** Shards in each event chest (matches a chore chest). */
export const LOOP_CHEST_SHARDS = 2;
/** Bonus Gold can't exceed this, so a typo in events.json can't flood the economy. */
export const MAX_LOOP_GOLD = 500;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const GOAL_KINDS: readonly LoopGoalKind[] = ['chores', 'stars', 'battles', 'days'];

function goalErrors(where: string, g: LoopGoal, weekly: boolean): string[] {
  const errors: string[] = [];
  if (!GOAL_KINDS.includes(g.kind)) errors.push(`${where}: unknown goal kind ${String(g.kind)}`);
  if (!Number.isInteger(g.target) || g.target < 1) errors.push(`${where}: goal target must be a whole number of at least 1`);
  if (g.kind === 'days' && (!weekly || g.target > 7)) errors.push(`${where}: a days goal is weekly only, at most 7`);
  if (g.minDifficulty !== undefined && (g.kind !== 'chores' || ![1, 2, 3, 4, 5].includes(g.minDifficulty))) {
    errors.push(`${where}: minDifficulty is 1-5 and only for chores goals`);
  }
  return errors;
}

function bonusErrors(where: string, b: LoopBonus): string[] {
  const errors: string[] = [];
  if (!Number.isInteger(b.gold) || b.gold < 0 || b.gold > MAX_LOOP_GOLD) errors.push(`${where}: gold must be 0-${MAX_LOOP_GOLD}`);
  if (b.shards !== undefined && (!Number.isInteger(b.shards) || b.shards < 0 || b.shards > 50)) errors.push(`${where}: shards must be 0-50`);
  if (b.chest !== undefined && (!Number.isInteger(b.chest) || b.chest < 0 || b.chest > 3)) errors.push(`${where}: chest must be 0-3`);
  return errors;
}

/** Problems with events.json; empty when it is good. */
export function validateEventLoops(loops: EventLoops): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  const seenDays = new Set<number>();
  for (const e of loops.daily) {
    const where = `events.daily ${e.id}`;
    if (!SLUG.test(e.id) || ids.has(e.id)) errors.push(`${where}: id must be a unique slug`);
    ids.add(e.id);
    if (![0, 1, 2, 3, 4, 5, 6].includes(e.weekday) || seenDays.has(e.weekday)) errors.push(`${where}: weekday must be 0-6, one event per day`);
    seenDays.add(e.weekday);
    if (!e.name || e.name.length > 30) errors.push(`${where}: name must be 1-30 characters`);
    errors.push(...goalErrors(where, e.goal, false), ...bonusErrors(where, e.bonus));
  }
  if (loops.weekly.length < 1 || loops.weekly.length > 8) errors.push('events.weekly: 1-8 weekly events');
  for (const e of loops.weekly) {
    const where = `events.weekly ${e.id}`;
    if (!SLUG.test(e.id) || ids.has(e.id)) errors.push(`${where}: id must be a unique slug`);
    ids.add(e.id);
    if (!e.name || e.name.length > 30) errors.push(`${where}: name must be 1-30 characters`);
    errors.push(...goalErrors(where, e.goal, true), ...bonusErrors(where, e.bonus));
  }
  const s = loops.season;
  if (!Number.isInteger(s.needed) || s.needed < 1 || s.needed > loops.weekly.length) errors.push('events.season: needed must be 1 to the number of weekly events');
  if (![1, 2, 3, 4, 5].includes(s.chestTier)) errors.push('events.season: chestTier must be 1-5');
  if (!Number.isInteger(s.chestShards) || s.chestShards < 0 || s.chestShards > 50) errors.push('events.season: chestShards must be 0-50');
  let last = 0;
  for (const t of s.titles) {
    if (!Number.isInteger(t.badges) || t.badges <= last) errors.push('events.season: title badge counts must rise');
    if (!t.title || t.title.length > 30) errors.push('events.season: titles must be 1-30 characters');
    last = t.badges;
  }
  return errors;
}

// ---------------------------------------------------------------------------
// Switches (config/app.eventLoops)
// ---------------------------------------------------------------------------

export interface LoopSwitches {
  readonly daily: boolean;
  readonly weekly: boolean;
}

export const LOOPS_OFF: LoopSwitches = { daily: false, weekly: false };

/** Parse config/app.eventLoops. Anything missing or malformed means off. */
export function parseLoopSwitches(raw: unknown): LoopSwitches {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return LOOPS_OFF;
  const o = raw as Record<string, unknown>;
  return { daily: o['daily'] === true, weekly: o['weekly'] === true };
}

// ---------------------------------------------------------------------------
// Calendar: which event is on
// ---------------------------------------------------------------------------

/** Loop weeks count from Monday 1 Jan 2024, so the rotation never resets at New Year. */
const LOOP_EPOCH_UTC = Date.UTC(2024, 0, 1);

export interface LoopDay {
  /** 'YYYY-MM-DD' in the family's time zone. */
  readonly dayId: string;
  readonly weekday: Weekday;
  /** Weeks (Monday-Sunday) since the loop epoch. */
  readonly weekIndex: number;
}

/** Loop day of a calendar date. */
export function loopDayOf(year: number, month: number, day: number): LoopDay {
  // Date.UTC rolls over (Jan 35 = Feb 4), so the day id is built from the normalized date.
  const t = new Date(Date.UTC(year, month - 1, day));
  const utc = t.getTime();
  const weekday = t.getUTCDay() as Weekday;
  const mondayOffset = (weekday + 6) % 7;
  const weekIndex = Math.floor((utc - mondayOffset * 86_400_000 - LOOP_EPOCH_UTC) / (7 * 86_400_000));
  const pad = (n: number, w: number) => String(n).padStart(w, '0');
  return { dayId: `${pad(t.getUTCFullYear(), 4)}-${pad(t.getUTCMonth() + 1, 2)}-${pad(t.getUTCDate(), 2)}`, weekday, weekIndex };
}

/** Loop day of an instant in a time zone. */
export function loopDayAt(at: Date | number, timeZone: string): LoopDay {
  const { year, month, day } = localDate(at, timeZone);
  return loopDayOf(year, month, day);
}

/** Loop day of a day id 'YYYY-MM-DD', or null if it isn't one. */
export function loopDayFromId(dayId: string): LoopDay | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayId);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return loopDayOf(y, mo, d);
}

/** The loop day a completion belongs to: its period when that is a day, else the time it was done. */
export function loopDayForCompletion(period: string, doneAt: number, timeZone: string): LoopDay {
  return loopDayFromId(period) ?? loopDayAt(doneAt, timeZone);
}

export function dailyEventFor(loops: EventLoops, weekday: Weekday): DailyLoopEvent | null {
  return loops.daily.find((e) => e.weekday === weekday) ?? null;
}

export function weeklyEventFor(loops: EventLoops, weekIndex: number): WeeklyLoopEvent | null {
  const n = loops.weekly.length;
  return n > 0 ? (loops.weekly[((weekIndex % n) + n) % n] ?? null) : null;
}

/** Season number and the week's place in it (0-based). One season = one turn of the weekly loop. */
export function seasonOf(loops: EventLoops, weekIndex: number): { readonly season: number; readonly position: number } {
  const n = Math.max(1, loops.weekly.length);
  return { season: Math.floor(weekIndex / n), position: ((weekIndex % n) + n) % n };
}

// ---------------------------------------------------------------------------
// Targets that fit each kid
// ---------------------------------------------------------------------------

export interface KidSchedule {
  /** The kid's active chores. */
  readonly chores: readonly { readonly difficulty: Difficulty; readonly schedule: ChoreSchedule }[];
  readonly restDays: readonly Weekday[];
}

function dueOn(schedule: ChoreSchedule, weekday: Weekday): boolean {
  return schedule.type === 'daily' && (schedule.days === undefined || schedule.days.length === 0 || schedule.days.includes(weekday));
}

/** Chances in a day: daily chores due that day, plus weekly and one-off chores (doable any day). */
function dayChances(s: KidSchedule, weekday: Weekday): { readonly difficulty: Difficulty }[] {
  return s.chores.filter((c) => c.schedule.type !== 'daily' || dueOn(c.schedule, weekday));
}

/** Chances in a week: each daily chore once per due day, weekly and one-off chores once. */
function weekChances(s: KidSchedule): { readonly difficulty: Difficulty }[] {
  const out: { readonly difficulty: Difficulty }[] = [];
  for (const c of s.chores) {
    if (c.schedule.type === 'daily') {
      for (let d = 0 as Weekday; d <= 6; d = (d + 1) as Weekday) if (dueOn(c.schedule, d)) out.push(c);
    } else {
      out.push(c);
    }
  }
  return out;
}

function capacity(goal: LoopGoal, chances: readonly { readonly difficulty: Difficulty }[]): number {
  switch (goal.kind) {
    case 'chores':
      return chances.filter((c) => c.difficulty >= (goal.minDifficulty ?? 1)).length;
    case 'stars':
      // Stars per chore = its difficulty.
      return chances.reduce((sum, c) => sum + c.difficulty, 0);
    case 'battles':
      return goal.target;
    case 'days':
      return 7;
  }
}

/** Target for a daily event: its goal, shrunk to what the kid can do that day; 0 = not on for this kid (rest day, nothing fits). */
export function dailyTarget(event: DailyLoopEvent, s: KidSchedule, weekday: Weekday): number {
  if (s.restDays.includes(weekday)) return 0;
  return Math.min(event.goal.target, capacity(event.goal, dayChances(s, weekday)));
}

/** Target for a weekly event: its goal, shrunk to what the kid's week can hold; 0 = nothing fits. */
export function weeklyTarget(event: WeeklyLoopEvent, s: KidSchedule): number {
  if (event.goal.kind === 'days') {
    const base = new Set<Weekday>(s.restDays);
    for (let d = 0 as Weekday; d <= 6; d = (d + 1) as Weekday) if (s.chores.some((c) => dueOn(c.schedule, d))) base.add(d);
    const flexible = s.chores.filter((c) => c.schedule.type !== 'daily').length;
    return Math.min(event.goal.target, base.size + Math.min(7 - base.size, flexible));
  }
  return Math.min(event.goal.target, capacity(event.goal, weekChances(s)));
}

/** Short kid-facing goal line, e.g. "Finish 2 chores" or "Win 1 battle". */
export function loopGoalText(goal: LoopGoal, target: number): string {
  const n = target;
  switch (goal.kind) {
    case 'chores':
      return goal.minDifficulty && goal.minDifficulty > 1
        ? `Finish ${n} level ${goal.minDifficulty}+ ${n === 1 ? 'chore' : 'chores'}`
        : `Finish ${n} ${n === 1 ? 'chore' : 'chores'}`;
    case 'stars':
      return `Earn ${n} ${n === 1 ? 'Star' : 'Stars'} from chores`;
    case 'battles':
      return `Win ${n} ${n === 1 ? 'battle' : 'battles'}`;
    case 'days':
      return `Do a chore on ${n} ${n === 1 ? 'day' : 'days'}`;
  }
}

// ---------------------------------------------------------------------------
// Progress (families/{fid}/eventProgress/{memberId}) and bonuses
// ---------------------------------------------------------------------------

export interface LoopEntry {
  readonly id: string;
  readonly count: number;
  /** 'days' goals: weekdays with an approved chore. */
  readonly days: readonly Weekday[];
  readonly done: boolean;
}

export interface SeasonEntry {
  /** Week positions (0-based) whose weekly event was finished. */
  readonly weeksDone: readonly number[];
  readonly done: boolean;
}

export interface LoopProgress {
  /** Keyed by day id. */
  readonly daily: Readonly<Record<string, LoopEntry>>;
  /** Keyed by `w<weekIndex>`. */
  readonly weekly: Readonly<Record<string, LoopEntry>>;
  /** Keyed by `s<season>`. */
  readonly seasons: Readonly<Record<string, SeasonEntry>>;
  readonly badges: number;
}

export const EMPTY_LOOP_PROGRESS: LoopProgress = { daily: {}, weekly: {}, seasons: {}, badges: 0 };

export const weekKey = (weekIndex: number): string => `w${weekIndex}`;
export const seasonKey = (season: number): string => `s${season}`;

/** Something a kid did that can count toward events. */
export interface LoopActivity {
  readonly day: LoopDay;
  /** An approved chore: its level and Stars. */
  readonly chore?: { readonly difficulty: Difficulty; readonly stars: number };
  /** A battle won. */
  readonly battleWon?: boolean;
}

export interface LoopChest {
  readonly slot: GearSlot;
  readonly tier: ItemTier;
  readonly shards: number;
}

export interface LoopGrant {
  /** Unique per kid and period: the ledger id suffix, so a bonus is paid once. */
  readonly key: string;
  readonly source: 'daily' | 'weekly' | 'season';
  readonly eventId: string;
  readonly name: string;
  readonly gold: number;
  readonly shards: number;
  readonly chests: readonly LoopChest[];
  readonly title: string | null;
}

function measure(goal: LoopGoal, a: LoopActivity): number {
  switch (goal.kind) {
    case 'chores':
      return a.chore && a.chore.difficulty >= (goal.minDifficulty ?? 1) ? 1 : 0;
    case 'stars':
      return a.chore ? a.chore.stars : 0;
    case 'battles':
      return a.battleWon ? 1 : 0;
    case 'days':
      return 0;
  }
}

function bump(entry: LoopEntry | undefined, id: string, goal: LoopGoal, a: LoopActivity): LoopEntry {
  const e = entry ?? { id, count: 0, days: [], done: false };
  if (goal.kind === 'days') {
    if (!a.chore || e.days.includes(a.day.weekday)) return e;
    return { ...e, days: [...e.days, a.day.weekday].sort() as Weekday[] };
  }
  const add = measure(goal, a);
  return add > 0 ? { ...e, count: e.count + add } : e;
}

function chestsFor(memberId: string, key: string, n: number, tier: ItemTier, shards: number): LoopChest[] {
  return Array.from({ length: n }, (_, i) => ({ slot: chestSlot(`${memberId}:${key}:${i}`), tier, shards }));
}

function prune<T>(rec: Readonly<Record<string, T>>, keep: (k: string) => boolean): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [k, v] of Object.entries(rec)) if (keep(k)) out[k] = v;
  return out;
}

export interface ApplyLoopsInput {
  readonly loops: EventLoops;
  readonly switches: LoopSwitches;
  readonly progress: LoopProgress;
  readonly activity: LoopActivity;
  readonly schedule: KidSchedule;
  readonly memberId: string;
  /** Today, for pruning old entries. */
  readonly today: LoopDay;
}

export interface ApplyLoopsResult {
  readonly progress: LoopProgress;
  readonly grants: readonly LoopGrant[];
  readonly changed: boolean;
}

/** Count one activity toward the daily and weekly events (and the season), returning bonuses newly earned. */
export function applyLoopActivity(input: ApplyLoopsInput): ApplyLoopsResult {
  const { loops, switches, activity: a, schedule: s, memberId } = input;
  let { daily, weekly, seasons, badges } = input.progress;
  const grants: LoopGrant[] = [];
  let changed = false;

  // Daily event of the day the activity belongs to.
  const dEvent = switches.daily ? dailyEventFor(loops, a.day.weekday) : null;
  if (dEvent) {
    const prev = daily[a.day.dayId];
    const target = dailyTarget(dEvent, s, a.day.weekday);
    if (target > 0 && !(prev?.done ?? false)) {
      const next = bump(prev, dEvent.id, dEvent.goal, a);
      if (next.count !== (prev?.count ?? 0)) {
        const done = next.count >= target;
        daily = { ...daily, [a.day.dayId]: { ...next, done } };
        changed = true;
        if (done) {
          const key = `daily_${a.day.dayId}`;
          grants.push({
            key,
            source: 'daily',
            eventId: dEvent.id,
            name: dEvent.name,
            gold: dEvent.bonus.gold,
            shards: dEvent.bonus.shards ?? 0,
            chests: chestsFor(memberId, key, dEvent.bonus.chest ?? 0, 1, LOOP_CHEST_SHARDS),
            title: null,
          });
        }
      }
    }
  }

  // Weekly event of the activity's week, then the season.
  const wEvent = switches.weekly ? weeklyEventFor(loops, a.day.weekIndex) : null;
  if (wEvent) {
    const wk = weekKey(a.day.weekIndex);
    const prev = weekly[wk];
    const target = weeklyTarget(wEvent, s);
    if (target > 0 && !(prev?.done ?? false)) {
      let next = bump(prev, wEvent.id, wEvent.goal, a);
      if (wEvent.goal.kind === 'days') {
        // Rest days count as met days.
        const met = new Set<Weekday>([...next.days, ...s.restDays]);
        next = { ...next, count: met.size };
      }
      const progressed = wEvent.goal.kind === 'days' ? next.days.length !== (prev?.days.length ?? 0) : next.count !== (prev?.count ?? 0);
      if (progressed) {
        const done = next.count >= target;
        weekly = { ...weekly, [wk]: { ...next, done } };
        changed = true;
        if (done) {
          const key = `weekly_${wk}`;
          grants.push({
            key,
            source: 'weekly',
            eventId: wEvent.id,
            name: wEvent.name,
            gold: wEvent.bonus.gold,
            shards: wEvent.bonus.shards ?? 0,
            chests: chestsFor(memberId, key, wEvent.bonus.chest ?? 0, 1, LOOP_CHEST_SHARDS),
            title: null,
          });
          const { season, position } = seasonOf(loops, a.day.weekIndex);
          const sk = seasonKey(season);
          const sPrev = seasons[sk] ?? { weeksDone: [], done: false };
          if (!sPrev.weeksDone.includes(position)) {
            const weeksDone = [...sPrev.weeksDone, position].sort((x, y) => x - y);
            const sDone = sPrev.done || weeksDone.length >= loops.season.needed;
            seasons = { ...seasons, [sk]: { weeksDone, done: sDone } };
            if (sDone && !sPrev.done) {
              badges += 1;
              const title = loops.season.titles.find((t) => t.badges === badges)?.title ?? null;
              const key2 = `season_${sk}`;
              grants.push({
                key: key2,
                source: 'season',
                eventId: sk,
                name: 'Season goal',
                gold: 0,
                shards: 0,
                chests: chestsFor(memberId, key2, 1, loops.season.chestTier, loops.season.chestShards),
                title,
              });
            }
          }
        }
      }
    }
  }

  if (!changed) return { progress: input.progress, grants, changed };

  // Keep two weeks of days, ten weeks and four seasons.
  const today = input.today;
  const minDay = loopDayOf(...dayParts(today.dayId, -14)).dayId;
  const minSeason = seasonOf(loops, today.weekIndex).season - 3;
  return {
    progress: {
      daily: prune(daily, (k) => k >= minDay),
      weekly: prune(weekly, (k) => Number(k.slice(1)) >= today.weekIndex - 10),
      seasons: prune(seasons, (k) => Number(k.slice(1)) >= minSeason),
      badges,
    },
    grants,
    changed,
  };
}

function dayParts(dayId: string, plusDays: number): [number, number, number] {
  const [y, m, d] = dayId.split('-').map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d + plusDays));
  return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()];
}

// ---------------------------------------------------------------------------
// Reading saved progress (tolerant)
// ---------------------------------------------------------------------------

function rec(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function parseEntry(v: unknown): LoopEntry | null {
  const o = rec(v);
  if (typeof o['id'] !== 'string') return null;
  const count = typeof o['count'] === 'number' && Number.isFinite(o['count']) ? Math.max(0, Math.floor(o['count'])) : 0;
  const days = Array.isArray(o['days']) ? (o['days'].filter((d) => [0, 1, 2, 3, 4, 5, 6].includes(d as number)) as Weekday[]) : [];
  return { id: o['id'], count, days, done: o['done'] === true };
}

export function parseLoopProgress(raw: unknown): LoopProgress {
  const o = rec(raw);
  const entries = (v: unknown): Record<string, LoopEntry> => {
    const out: Record<string, LoopEntry> = {};
    for (const [k, e] of Object.entries(rec(v))) {
      const p = parseEntry(e);
      if (p) out[k] = p;
    }
    return out;
  };
  const seasons: Record<string, SeasonEntry> = {};
  for (const [k, v] of Object.entries(rec(o['seasons']))) {
    const s = rec(v);
    const weeksDone = Array.isArray(s['weeksDone']) ? s['weeksDone'].filter((n): n is number => Number.isInteger(n) && (n as number) >= 0) : [];
    seasons[k] = { weeksDone, done: s['done'] === true };
  }
  const badges = typeof o['badges'] === 'number' && Number.isInteger(o['badges']) && o['badges'] >= 0 ? o['badges'] : 0;
  return { daily: entries(o['daily']), weekly: entries(o['weekly']), seasons, badges };
}

// ---------------------------------------------------------------------------
// What the kid sees
// ---------------------------------------------------------------------------

export interface LoopCard {
  readonly id: string;
  readonly name: string;
  readonly goalText: string;
  readonly target: number;
  readonly count: number;
  readonly done: boolean;
  readonly bonus: LoopBonus;
}

export interface LoopStatus {
  /** null = loop off; a card with target 0 = resting today. */
  readonly daily: LoopCard | null;
  readonly weekly: LoopCard | null;
  readonly season: {
    readonly position: number;
    readonly weeks: number;
    readonly needed: number;
    readonly weeksDone: readonly number[];
    readonly done: boolean;
    readonly badges: number;
    readonly nextTitle: { readonly badges: number; readonly title: string } | null;
  } | null;
}

/** Today's event cards for one kid. */
export function loopStatus(loops: EventLoops, switches: LoopSwitches, progress: LoopProgress, schedule: KidSchedule, today: LoopDay): LoopStatus {
  const dEvent = switches.daily ? dailyEventFor(loops, today.weekday) : null;
  const wEvent = switches.weekly ? weeklyEventFor(loops, today.weekIndex) : null;
  let daily: LoopCard | null = null;
  if (dEvent) {
    const target = dailyTarget(dEvent, schedule, today.weekday);
    const e = progress.daily[today.dayId];
    daily = { id: dEvent.id, name: dEvent.name, goalText: loopGoalText(dEvent.goal, Math.max(1, target)), target, count: Math.min(e?.count ?? 0, target), done: e?.done ?? false, bonus: dEvent.bonus };
  }
  let weekly: LoopCard | null = null;
  let season: LoopStatus['season'] = null;
  if (wEvent) {
    const target = weeklyTarget(wEvent, schedule);
    const e = progress.weekly[weekKey(today.weekIndex)];
    const count = wEvent.goal.kind === 'days' ? new Set<Weekday>([...(e?.days ?? []), ...schedule.restDays]).size : (e?.count ?? 0);
    weekly = { id: wEvent.id, name: wEvent.name, goalText: loopGoalText(wEvent.goal, Math.max(1, target)), target, count: Math.min(count, target), done: e?.done ?? false, bonus: wEvent.bonus };
    const { season: n, position } = seasonOf(loops, today.weekIndex);
    const s = progress.seasons[seasonKey(n)];
    season = {
      position,
      weeks: loops.weekly.length,
      needed: loops.season.needed,
      weeksDone: s?.weeksDone ?? [],
      done: s?.done ?? false,
      badges: progress.badges,
      nextTitle: loops.season.titles.find((t) => t.badges > progress.badges) ?? null,
    };
  }
  return { daily, weekly, season };
}

