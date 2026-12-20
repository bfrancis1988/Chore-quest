// Firestore document models (docs/CONTRACT.md "Firestore data model") and pure parsers.
// No React Native or Firebase imports here, so the parsers are unit-testable in Node.
// Server timestamps are exposed to the app as epoch milliseconds (null while pending).

import {
  isDifficulty,
  isGearSlot,
  isItemTier,
  parseGearBag,
  parseHeroGear,
  parseLiveEvent,
  parseLoopSwitches,
  type LoopSwitches,
  type AgeBand,
  type ChoreSchedule,
  type Difficulty,
  type Gender,
  type GearBag,
  type HeroClass,
  type HeroGear,
  type ItemDrop,
  type LiveEvent,
  type PetStage,
  type Weekday,
} from '@chore-legends/engine';

export type Role = 'parent' | 'device';
export type MemberRole = 'parent' | 'kid';
export type CompletionStatus = 'pending' | 'approved' | 'rejected';
export type RewardKind = 'treat' | 'screenTime' | 'allowance' | 'outing' | 'other';
export type RedemptionStatus = 'requested' | 'granted' | 'declined';
export type BattleDocStatus = 'open' | 'won' | 'lost';
export type LedgerReason = 'chore' | 'battle' | 'gear' | 'redeem' | 'raid' | 'ad' | 'legacy' | 'adjust';
export type PremiumPlan = 'monthly' | 'annual' | 'lifetime';

export interface Premium {
  readonly active: boolean;
  readonly plan: PremiumPlan | null;
  /** Epoch ms; null = never expires (lifetime) or unknown. */
  readonly expiresAt: number | null;
}

export interface FamilySettings {
  readonly timeZone: string;
  readonly autoApproveDefault: boolean;
}

export interface Family {
  readonly id: string;
  readonly name: string;
  readonly parentUids: readonly string[];
  readonly premium: Premium;
  readonly settings: FamilySettings;
  readonly createdAt: number | null;
}

export interface Member {
  readonly id: string;
  readonly role: MemberRole;
  /** Plays the game: every kid, and a grown-up once they made a hero ("Be a hero too"). */
  readonly player: boolean;
  readonly nickname: string;
  readonly heroClass: HeroClass;
  readonly gender: Gender;
  readonly ageBand: AgeBand;
  readonly avatar: string;
  readonly weeklyTarget: number;
  readonly restDays: readonly Weekday[];
  readonly createdAt: number | null;
}

export interface Hero {
  readonly id: string;
  readonly level: number;
  readonly xp: number;
  readonly gold: number;
  readonly stars: number;
  readonly courage: number;
  readonly gear: HeroGear;
  /** Spare items per slot (counts for tiers 1-5). */
  readonly bag: GearBag;
  /** Monster Shards: pay for gear levels. */
  readonly shards: number;
  readonly lifetimeChores: number;
  readonly petStage: PetStage;
  readonly titles: readonly string[];
  readonly lastPatrolDay: string | null;
}

export interface Chore {
  readonly id: string;
  readonly title: string;
  readonly icon: string;
  readonly difficulty: Difficulty;
  readonly assignees: readonly string[];
  readonly schedule: ChoreSchedule;
  readonly autoApprove: boolean;
  readonly active: boolean;
  readonly createdAt: number | null;
}

export interface Completion {
  readonly id: string;
  readonly choreId: string;
  readonly memberId: string;
  readonly period: string;
  readonly status: CompletionStatus;
  readonly submittedAt: number | null;
  readonly decidedAt: number | null;
  readonly decidedBy: string | null;
  /** Treasure chest this approved chore opened (every 5th), else null. */
  readonly chest: ItemDrop | null;
}

export interface Reward {
  readonly id: string;
  readonly title: string;
  readonly icon: string;
  readonly starCost: number;
  readonly kind: RewardKind;
  readonly minutes: number | null;
  readonly cents: number | null;
  readonly active: boolean;
}

export interface Redemption {
  readonly id: string;
  readonly rewardId: string;
  readonly memberId: string;
  readonly starCost: number;
  readonly status: RedemptionStatus;
  readonly createdAt: number | null;
}

export interface Raid {
  readonly id: string;
  readonly bossId: string;
  readonly hp: number;
  readonly maxHp: number;
  readonly damageBy: Readonly<Record<string, number>>;
  readonly caps: Readonly<Record<string, number>>;
  readonly defeatedAt: number | null;
}

export interface LedgerEntry {
  readonly id: string;
  readonly memberId: string;
  readonly reason: LedgerReason;
  readonly delta: { readonly xp: number; readonly gold: number; readonly stars: number; readonly courage: number };
  readonly refId: string | null;
  readonly at: number | null;
}

export interface AppConfig {
  readonly adsEnabled: boolean;
  readonly minVersion: string | null;
  readonly currentChapter: number;
  /** Seasonal event switched on from the console (null = none or malformed). */
  readonly event: LiveEvent | null;
  /** Daily and weekly event loops; both off unless switched on. */
  readonly eventLoops: LoopSwitches;
  /** Family Pass on sale? Off (default) = every family gets everything; ads pay. */
  readonly familyPass: boolean;
}

export type DocData = Readonly<Record<string, unknown>>;

// ---------- field readers ----------

function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

function num(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function bool(v: unknown, fallback = false): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function obj(v: unknown): DocData {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as DocData) : {};
}

function strArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

function numRecord(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, val] of Object.entries(obj(v))) {
    if (typeof val === 'number' && Number.isFinite(val)) out[k] = val;
  }
  return out;
}

function oneOf<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

/** Firestore Timestamp (or anything with toMillis), Date, or number -> epoch ms. */
export function toMillis(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (v instanceof Date) return v.getTime();
  if (typeof v === 'object' && v !== null && 'toMillis' in v) {
    const fn = (v as { toMillis: unknown }).toMillis;
    if (typeof fn === 'function') {
      const ms: unknown = fn.call(v);
      return typeof ms === 'number' ? ms : null;
    }
  }
  return null;
}

function weekdays(v: unknown): Weekday[] {
  if (!Array.isArray(v)) return [];
  return v.filter((d): d is Weekday => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6);
}


function petStageOf(v: unknown): PetStage {
  return v === 1 || v === 2 || v === 3 ? v : 0;
}

const AGE_BANDS: readonly AgeBand[] = ['5-6', '7-9', '10-12'];
const HERO_CLASS_VALUES: readonly HeroClass[] = ['knight', 'mage', 'ranger', 'rogue', 'healer'];
const PLANS: readonly PremiumPlan[] = ['monthly', 'annual', 'lifetime'];
export const REWARD_KINDS: readonly RewardKind[] = ['treat', 'screenTime', 'allowance', 'outing', 'other'];
const LEDGER_REASONS: readonly LedgerReason[] = ['chore', 'battle', 'gear', 'redeem', 'raid', 'ad', 'legacy', 'adjust'];

export function parseSchedule(v: unknown): ChoreSchedule {
  const o = obj(v);
  const type = oneOf(o.type, ['daily', 'weekly', 'once'] as const, 'daily');
  const days = weekdays(o.days);
  return o.days === undefined ? { type } : { type, days };
}

// ---------- parsers (one per collection) ----------

export function parseFamily(id: string, d: DocData): Family {
  const premium = obj(d.premium);
  const settings = obj(d.settings);
  const plan = premium.plan;
  return {
    id,
    name: str(d.name),
    parentUids: strArray(d.parentUids),
    premium: {
      active: bool(premium.active),
      plan: typeof plan === 'string' && (PLANS as readonly string[]).includes(plan) ? (plan as PremiumPlan) : null,
      expiresAt: toMillis(premium.expiresAt),
    },
    settings: {
      timeZone: str(settings.timeZone, 'UTC'),
      autoApproveDefault: bool(settings.autoApproveDefault),
    },
    createdAt: toMillis(d.createdAt),
  };
}

export function parseMember(id: string, d: DocData): Member {
  const role = oneOf(d.role, ['parent', 'kid'] as const, 'kid');
  return {
    id,
    role,
    player: role === 'kid' || d.player === true,
    nickname: str(d.nickname, 'Hero'),
    heroClass: oneOf(d.heroClass, HERO_CLASS_VALUES, 'knight'),
    gender: oneOf(d.gender, ['boy', 'girl'] as const, 'boy'),
    ageBand: oneOf(d.ageBand, AGE_BANDS, '7-9'),
    avatar: str(d.avatar),
    weeklyTarget: num(d.weeklyTarget, 0),
    restDays: weekdays(d.restDays),
    createdAt: toMillis(d.createdAt),
  };
}

export function parseHero(id: string, d: DocData): Hero {
  return {
    id,
    level: Math.max(1, num(d.level, 1)),
    xp: num(d.xp),
    gold: num(d.gold),
    stars: num(d.stars),
    courage: num(d.courage),
    gear: parseHeroGear(d.gear),
    bag: parseGearBag(d.bag),
    shards: num(d.shards),
    lifetimeChores: num(d.lifetimeChores),
    petStage: petStageOf(d.petStage),
    titles: strArray(d.titles),
    lastPatrolDay: typeof d.lastPatrolDay === 'string' ? d.lastPatrolDay : null,
  };
}

export function parseChore(id: string, d: DocData): Chore {
  return {
    id,
    title: str(d.title),
    icon: str(d.icon, '⭐'),
    difficulty: isDifficulty(d.difficulty) ? d.difficulty : 1,
    assignees: strArray(d.assignees),
    schedule: parseSchedule(d.schedule),
    autoApprove: bool(d.autoApprove),
    active: bool(d.active, true),
    createdAt: toMillis(d.createdAt),
  };
}

export function parseCompletion(id: string, d: DocData): Completion {
  return {
    id,
    choreId: str(d.choreId),
    memberId: str(d.memberId),
    period: str(d.period),
    status: oneOf(d.status, ['pending', 'approved', 'rejected'] as const, 'pending'),
    submittedAt: toMillis(d.submittedAt),
    decidedAt: toMillis(d.decidedAt),
    decidedBy: typeof d.decidedBy === 'string' ? d.decidedBy : null,
    chest: parseChest(d.chest),
  };
}

function parseChest(v: unknown): ItemDrop | null {
  const o = obj(v);
  return isGearSlot(o.slot) && isItemTier(o.tier) ? { slot: o.slot, tier: o.tier } : null;
}

export function parseReward(id: string, d: DocData): Reward {
  return {
    id,
    title: str(d.title),
    icon: str(d.icon, '🎁'),
    starCost: num(d.starCost),
    kind: oneOf(d.kind, REWARD_KINDS, 'other'),
    minutes: typeof d.minutes === 'number' ? d.minutes : null,
    cents: typeof d.cents === 'number' ? d.cents : null,
    active: bool(d.active, true),
  };
}

export function parseRedemption(id: string, d: DocData): Redemption {
  return {
    id,
    rewardId: str(d.rewardId),
    memberId: str(d.memberId),
    starCost: num(d.starCost),
    status: oneOf(d.status, ['requested', 'granted', 'declined'] as const, 'requested'),
    createdAt: toMillis(d.createdAt),
  };
}

export function parseRaid(id: string, d: DocData): Raid {
  return {
    id,
    bossId: str(d.bossId),
    hp: num(d.hp),
    maxHp: num(d.maxHp),
    damageBy: numRecord(d.damageBy),
    caps: numRecord(d.caps),
    defeatedAt: toMillis(d.defeatedAt),
  };
}

export function parseLedgerEntry(id: string, d: DocData): LedgerEntry {
  const delta = obj(d.delta);
  return {
    id,
    memberId: str(d.memberId),
    reason: oneOf(d.reason, LEDGER_REASONS, 'adjust'),
    delta: { xp: num(delta.xp), gold: num(delta.gold), stars: num(delta.stars), courage: num(delta.courage) },
    refId: typeof d.refId === 'string' ? d.refId : null,
    at: toMillis(d.at),
  };
}

export function parseAppConfig(d: DocData | undefined): AppConfig {
  const o = d ?? {};
  return {
    // Ads are OFF unless the console explicitly sets adsEnabled === true.
    adsEnabled: o.adsEnabled === true,
    minVersion: typeof o.minVersion === 'string' ? o.minVersion : null,
    currentChapter: num(o.currentChapter, 1),
    event: parseLiveEvent(o.event),
    eventLoops: parseLoopSwitches(o.eventLoops),
    familyPass: o.familyPass === true,
  };
}

export const DEFAULT_APP_CONFIG: AppConfig = parseAppConfig(undefined);

/** Kid-only guard used when picking a hero. */
export function isKid(m: Member): boolean {
  return m.role === 'kid';
}

