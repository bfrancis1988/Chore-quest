// Chore approval: the reward pipeline from docs/CONTRACT.md "Engine notes for builders", as a pure function.
// choreReward (mastery multiplier) -> addCourage (overflow to gold) -> applyRaidDamage -> lifetimeChores + petStage
// -> updateMastery (+ title once). The Firestore handler only reads docs, calls this, and writes the result.
import {
  MASTERY_WEEKS,
  addCourage,
  applyRaidDamage,
  choreReward,
  levelForXp,
  masteryMultiplier,
  masteryTitle,
  occurrencesPerWeek,
  petStage,
  updateMastery,
  type ChoreReward,
  type MasteryResult,
  type MasteryWeek,
  type PetStage,
  type RaidDamageResult,
  type RaidState,
  choreChest,
  type ChoreChest,
} from '@chore-legends/engine';
import { grantLoot } from './economy';
import { asData, bool, nat, type ChoreDoc, type Data, type HeroDoc } from '../model';
import { weekIdForPeriod, weekIdsBetween } from './weeks';

/** Signed wallet change, as stored in a ledger entry. */
export interface WalletDelta {
  readonly xp: number;
  readonly gold: number;
  readonly stars: number;
  readonly courage: number;
}

export const ZERO_DELTA: WalletDelta = { xp: 0, gold: 0, stars: 0, courage: 0 };

// ---------------------------------------------------------------------------
// Mastery record: families/{fid}/mastery/{choreId}_{memberId} (server-only)
// ---------------------------------------------------------------------------

export interface MasteryRecord {
  readonly mastered: boolean;
  /** weekId -> occurrences scheduled / approved that week. */
  readonly weeks: Readonly<Record<string, { readonly scheduled: number; readonly approved: number }>>;
}

/** Weeks of history kept on the record (older weeks can't change the result once mastery is stored). */
export const MASTERY_HISTORY_WEEKS = MASTERY_WEEKS * 2;

export function parseMastery(data: Data | undefined): MasteryRecord {
  if (!data) return { mastered: false, weeks: {} };
  const weeks: Record<string, { scheduled: number; approved: number }> = {};
  for (const [weekId, v] of Object.entries(asData(data['weeks']))) {
    const w = asData(v);
    weeks[weekId] = { scheduled: nat(w['scheduled']), approved: nat(w['approved']) };
  }
  return { mastered: bool(data['mastered']), weeks };
}

export function masteryId(choreId: string, memberId: string): string {
  return `${choreId}_${memberId}`;
}

/**
 * Record one approval in `weekId` and evaluate mastery. Weeks between the first recorded week and `weekId`
 * with no approvals are filled in as missed (scheduled, 0 approved): the engine skips missing weeks,
 * but a week with nothing approved must break a streak.
 */
export function recordMastery(
  prior: MasteryRecord,
  weekId: string,
  scheduledPerWeek: number,
): { readonly record: MasteryRecord; readonly result: MasteryResult } {
  const weeks: Record<string, { scheduled: number; approved: number }> = {};
  for (const [k, v] of Object.entries(prior.weeks)) weeks[k] = { ...v };
  const current = weeks[weekId] ?? { scheduled: scheduledPerWeek, approved: 0 };
  weeks[weekId] = { scheduled: Math.max(current.scheduled, scheduledPerWeek), approved: current.approved + 1 };

  const keys = Object.keys(weeks).sort();
  const first = keys[0] ?? weekId;
  const last = keys[keys.length - 1] ?? weekId;
  for (const w of weekIdsBetween(first, last, MASTERY_HISTORY_WEEKS * 4)) {
    if (!weeks[w]) weeks[w] = { scheduled: scheduledPerWeek, approved: 0 };
  }

  const history: MasteryWeek[] = Object.keys(weeks)
    .sort()
    .map((w) => ({ weekId: w, scheduled: weeks[w]?.scheduled ?? 0, approved: weeks[w]?.approved ?? 0 }));
  const result = updateMastery(history, prior.mastered);

  const kept: Record<string, { scheduled: number; approved: number }> = {};
  for (const h of history.slice(-MASTERY_HISTORY_WEEKS)) kept[h.weekId] = { scheduled: h.scheduled, approved: h.approved };
  return { record: { mastered: result.mastered, weeks: kept }, result };
}

// ---------------------------------------------------------------------------
// Approval
// ---------------------------------------------------------------------------

export interface ApprovalInput {
  readonly hero: HeroDoc;
  readonly chore: Pick<ChoreDoc, 'difficulty' | 'title' | 'schedule'>;
  readonly memberId: string;
  /** Completion period, used for the mastery week. */
  readonly period: string;
  /** This week's raid (already synced so the kid has a cap), or null for no raid. */
  readonly raid: RaidState | null;
  readonly mastery: MasteryRecord;
  /** Week to use when the period is not a day or week id. */
  readonly fallbackWeekId: string;
}

export interface ApprovalOutcome {
  readonly hero: HeroDoc;
  /** What the ledger records: chore reward + courage overflow gold; courage = points actually kept. */
  readonly delta: WalletDelta;
  readonly reward: ChoreReward;
  readonly overflowGold: number;
  readonly raid: RaidDamageResult | null;
  /** Updated mastery record, or null when the chore can't be mastered (schedule 'once'). */
  readonly mastery: MasteryRecord | null;
  readonly masteryResult: MasteryResult | null;
  readonly titleAdded: string | null;
  readonly leveledUp: boolean;
  readonly petStageUp: boolean;
  /** Treasure chest earned by this chore (every 5th approved chore), else null. */
  readonly chest: ChoreChest | null;
}

export function applyChoreApproval(input: ApprovalInput): ApprovalOutcome {
  const { hero, chore } = input;
  const reward = choreReward(chore.difficulty, { masteryMultiplier: masteryMultiplier(input.mastery.mastered) });
  const courage = addCourage(hero.courage, reward.courage);
  const raid = input.raid ? applyRaidDamage(input.raid, input.memberId, reward.raidDamage) : null;

  const lifetimeChores = hero.lifetimeChores + 1;
  const stage = petStage(lifetimeChores);
  const newStage: PetStage = stage > hero.petStage ? stage : hero.petStage;

  let mastery: MasteryRecord | null = null;
  let masteryResult: MasteryResult | null = null;
  let titleAdded: string | null = null;
  const perWeek = occurrencesPerWeek(chore.schedule);
  if (perWeek > 0) {
    const weekId = weekIdForPeriod(input.period) ?? input.fallbackWeekId;
    const m = recordMastery(input.mastery, weekId, perWeek);
    mastery = m.record;
    masteryResult = m.result;
    const title = masteryTitle(chore.title);
    if (m.result.newlyMastered && !hero.titles.includes(title)) titleAdded = title;
  }

  const gold = reward.gold + courage.overflowGold;
  const xp = hero.xp + reward.xp;
  const level = levelForXp(xp).level;
  const chest = choreChest(input.memberId, lifetimeChores);
  const base: HeroDoc = {
    ...hero,
    xp,
    level,
    gold: hero.gold + gold,
    stars: hero.stars + reward.stars,
    courage: courage.courage,
    lifetimeChores,
    petStage: newStage,
    titles: titleAdded ? [...hero.titles, titleAdded] : hero.titles,
  };
  const next = chest ? grantLoot(base, chest.shards, chest.item) : base;

  return {
    hero: next,
    delta: { xp: reward.xp, gold, stars: reward.stars, courage: courage.courage - hero.courage },
    reward,
    overflowGold: courage.overflowGold,
    raid,
    mastery,
    masteryResult,
    titleAdded,
    leveledUp: level > hero.level,
    petStageUp: newStage > hero.petStage,
    chest,
  };
}
