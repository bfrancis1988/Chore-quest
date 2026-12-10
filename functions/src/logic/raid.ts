// Family Raid bookkeeping on top of the engine's createRaid / raidDamageCap. Pure.
import { CHAPTERS, createRaid, raidDamageCap, raidTarget, type RaidState } from '@chore-legends/engine';
import type { KidMember } from '../model';
import { weekNumber } from './weeks';

export interface RaidKid {
  readonly memberId: string;
  readonly member: KidMember;
}

/** A kid's weekly chore target: the parent's override, else the age-band default. */
export function kidTarget(member: Pick<KidMember, 'weeklyTarget' | 'ageBand'>): number {
  return member.weeklyTarget ?? raidTarget(member.ageBand);
}

/**
 * Raid boss for a week: rotates through the released chapters' raid bosses by ISO week number,
 * so families meet a different boss each week. `maxChapter` = config/app.currentChapter.
 */
export function raidBossFor(weekId: string, maxChapter: number): string {
  const count = Math.max(1, Math.min(CHAPTERS.length, maxChapter));
  const chapter = CHAPTERS[(weekNumber(weekId) - 1) % count] ?? CHAPTERS[0];
  if (!chapter) throw new Error('no chapters');
  return chapter.raidBossId;
}

export function newRaid(weekId: string, kids: readonly RaidKid[], maxChapter: number): RaidState {
  const targets: Record<string, number> = {};
  for (const k of kids) targets[k.memberId] = kidTarget(k.member);
  return createRaid({ weekId, bossId: raidBossFor(weekId, maxChapter), targets });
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
