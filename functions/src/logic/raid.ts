// Family Raid bookkeeping on top of the engine's createRaid / raidDamageCap. Pure.
import { STORY, createRaid, isEventActive, raidBossPool, raidDamageCap, raidTarget, type RaidState } from '@chore-legends/engine';
import type { AppConfig, KidMember } from '../model';
import { weekNumber } from './weeks';

export interface RaidKid {
  readonly memberId: string;
  readonly member: KidMember;
}

/** A kid's weekly chore target: the parent's override, else the age-band default. */
export function kidTarget(member: Pick<KidMember, 'weeklyTarget' | 'ageBand'>): number {
  return member.weeklyTarget ?? raidTarget(member.ageBand);
}

/** What decides a new raid's boss: the released chapters, and a live event's boss if one is running. */
export interface RaidPlan {
  /** config/app.currentChapter */
  readonly maxChapter: number;
  /** Boss from an active event in config/app, else null. */
  readonly eventBossId: string | null;
}

export function raidPlan(config: Pick<AppConfig, 'currentChapter' | 'event'>, now: number): RaidPlan {
  const event = config.event;
  return { maxChapter: config.currentChapter, eventBossId: isEventActive(event, now) ? event.raidBossId : null };
}

/**
 * Raid boss for a week: an active event's boss if it names one, otherwise a rotation through the
 * island bosses of the seas that are out (config currentChapter = last sea out), by ISO week number,
 * so families meet a different island boss each week. Ids look like `map-<island>-<bossStop>`.
 */
export function raidBossFor(weekId: string, plan: RaidPlan): string {
  if (plan.eventBossId) return plan.eventBossId;
  const pool = raidBossPool(STORY, plan.maxChapter);
  const boss = pool.at((weekNumber(weekId) - 1) % Math.max(1, pool.length));
  if (!boss) throw new Error('no island bosses');
  return boss;
}

export function newRaid(weekId: string, kids: readonly RaidKid[], plan: RaidPlan): RaidState {
  const targets: Record<string, number> = {};
  for (const k of kids) targets[k.memberId] = kidTarget(k.member);
  return createRaid({ weekId, bossId: raidBossFor(weekId, plan), targets });
}

/**
 * Bring an existing raid in line with the family's kids: a kid without a cap (joined mid-week) gets
 * caps[mid] = raidDamageCap(target) and damageBy[mid] = 0; a changed target updates the cap.
 * Boss HP is fixed for the week. Returns null when nothing changed.
 */
export function syncRaidCaps(raid: RaidState, kids: readonly RaidKid[]): RaidState | null {
  let changed = false;
  const caps: Record<string, number> = { ...raid.caps };
  const damageBy: Record<string, number> = { ...raid.damageBy };
  for (const k of kids) {
    const cap = raidDamageCap(kidTarget(k.member));
    if (caps[k.memberId] !== cap) {
      caps[k.memberId] = cap;
      changed = true;
    }
    if (damageBy[k.memberId] === undefined) {
      damageBy[k.memberId] = 0;
      changed = true;
    }
  }
  return changed ? { ...raid, caps, damageBy } : null;
}
