// Typed views of the Firestore documents (docs/CONTRACT.md "Firestore data model") and tolerant parsers.
// Pure: no firebase-admin imports, so the logic modules and unit tests can use them.
import {
  CHAPTERS,
  STARTER_GEAR,
  isDifficulty,
  isPlayableClass,
  levelForXp,
  type AgeBand,
  type ChoreSchedule,
  type Difficulty,
  type Gender,
  type HeroGear,
  type HeroSnapshot,
  type PetStage,
  type PlayableHeroClass,
  type RaidState,
  type Weekday,
  parseLiveEvent,
  type LiveEvent,
  parseLoopSwitches,
  type LoopSwitches,
  EMPTY_BAG,
  bagFields,
  gearFields,
  parseGearBag,
  parseHeroGear,
  type GearBag,
  isGearSlot,
  isItemTier,
  type ItemDrop,
} from '@chore-legends/engine';

export type Data = Readonly<Record<string, unknown>>;

export function asData(v: unknown): Data {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Data) : {};
}

export function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

export function strOrNull(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

/** Non-negative integer or fallback. */
export function nat(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : fallback;
}

export function bool(v: unknown, fallback = false): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

export function strArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

function isWeekday(v: unknown): v is Weekday {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 6;
}

/** Anything with toMillis() (Firestore Timestamp) or a number of ms. */
export function millis(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'object' && v !== null && 'toMillis' in v) {
    const fn = (v as { toMillis: unknown }).toMillis;
    if (typeof fn === 'function') {
      const ms: unknown = fn.call(v);
      if (typeof ms === 'number') return ms;
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// families/{fid}
// ---------------------------------------------------------------------------

export interface Premium {
  readonly active: boolean;
  readonly plan: string | null;
  readonly expiresAtMs: number | null;
  readonly lastEventId: string | null;
  readonly lastEventAtMs: number | null;
}

export interface FamilyDoc {
  readonly name: string;
  readonly parentUids: string[];
  readonly premium: Premium;
  readonly timeZone: string;
  readonly autoApproveDefault: boolean;
  /** ISO week of the latest raid rollWeek created (server-only bookkeeping). */
  readonly raidWeekId: string | null;
}

export function parsePremium(v: unknown): Premium {
  const p = asData(v);
  return {
    active: bool(p['active']),
    plan: strOrNull(p['plan']),
    expiresAtMs: millis(p['expiresAt']),
    lastEventId: strOrNull(p['lastEventId']),
    lastEventAtMs: typeof p['lastEventAtMs'] === 'number' ? p['lastEventAtMs'] : null,
  };
}

/** Family Pass is on when active and not past its expiry (null expiry = lifetime). */
export function premiumActive(p: Premium, nowMs: number): boolean {
  return p.active && (p.expiresAtMs === null || p.expiresAtMs > nowMs);
}

export function parseFamily(data: Data): FamilyDoc {
  const settings = asData(data['settings']);
  return {
    name: str(data['name']),
    parentUids: strArray(data['parentUids']),
    premium: parsePremium(data['premium']),
    timeZone: str(settings['timeZone'], 'UTC'),
    autoApproveDefault: bool(settings['autoApproveDefault']),
    raidWeekId: strOrNull(data['raidWeekId']),
  };
}

// ---------------------------------------------------------------------------
// families/{fid}/members/{mid}
// ---------------------------------------------------------------------------

/**
 * A member who plays: a kid, or a grown-up who made a hero ("Be a hero too", Dec 20, 2026).
 * Grown-up players use the same shape so every game rule (battles, map, gear, raid) works unchanged;
 * `grownUp` marks them, and their own goals are approved as soon as they finish them.
 */
export interface KidMember {
  readonly role: 'kid';
  readonly grownUp: boolean;
  readonly nickname: string;
  readonly heroClass: PlayableHeroClass;
  readonly gender: Gender;
  readonly ageBand: AgeBand;
  readonly weeklyTarget: number | null;
  readonly restDays: Weekday[];
}

export interface ParentMember {
  readonly role: 'parent';
  readonly nickname: string;
}

export type MemberDoc = KidMember | ParentMember;

function ageBandOf(v: unknown): AgeBand {
  return v === '5-6' || v === '10-12' ? v : '7-9';
}

export function parseMember(data: Data): MemberDoc {
  if (data['role'] !== 'kid') return { role: 'parent', nickname: str(data['nickname']) };
  const heroClass = data['heroClass'];
  const target = data['weeklyTarget'];
  const restDays = Array.isArray(data['restDays']) ? data['restDays'].filter(isWeekday) : [];
  return {
    role: 'kid',
    grownUp: false,
    nickname: str(data['nickname']),
    heroClass: isPlayableClass(heroClass) ? heroClass : 'knight',
    gender: data['gender'] === 'girl' ? 'girl' : 'boy',
    ageBand: ageBandOf(data['ageBand']),
    weeklyTarget: typeof target === 'number' && Number.isInteger(target) && target > 0 ? target : null,
    restDays,
  };
}

/** Grown-up players' weekly Family Raid target (kids have 10, 15 or 20 by age). */
export const GROWN_UP_RAID_TARGET = 10;
/**
 * Grown-ups play with the oldest kid band's pacing (sail thresholds and the like); their raid target
 * comes from weeklyTarget (GROWN_UP_RAID_TARGET by default).
 */
export const GROWN_UP_AGE_BAND: AgeBand = '10-12';

/** The playing view of a member: kids always, grown-ups once they made a hero; otherwise null. */
export function parsePlayer(data: Data): KidMember | null {
  const m = parseMember(data);
  if (m.role === 'kid') return m;
  if (data['player'] !== true) return null;
  const heroClass = data['heroClass'];
  const target = data['weeklyTarget'];
  return {
    role: 'kid',
    grownUp: true,
    nickname: m.nickname,
    heroClass: isPlayableClass(heroClass) ? heroClass : 'knight',
    gender: data['gender'] === 'girl' ? 'girl' : 'boy',
    ageBand: GROWN_UP_AGE_BAND,
    weeklyTarget: typeof target === 'number' && Number.isInteger(target) && target > 0 ? target : GROWN_UP_RAID_TARGET,
    restDays: Array.isArray(data['restDays']) ? data['restDays'].filter(isWeekday) : [],
  };
}

export function avatarFor(heroClass: PlayableHeroClass, gender: Gender): string {
  return `${heroClass}_${gender}`;
}

// ---------------------------------------------------------------------------
// families/{fid}/heroes/{mid}
// ---------------------------------------------------------------------------

export interface HeroDoc {
  readonly level: number;
  /** Lifetime XP; level is derived from it. */
  readonly xp: number;
  readonly gold: number;
  readonly stars: number;
  readonly courage: number;
  readonly gear: HeroGear;
  /** Spare items (3.0 gear). */
  readonly bag: GearBag;
  /** Monster Shards: pay for gear levels; come from battles, chests and salvage. */
  readonly shards: number;
  readonly lifetimeChores: number;
  readonly petStage: PetStage;
  readonly titles: string[];
  readonly lastPatrolDay: string | null;
}

export const STARTER_COURAGE = 3;

export function starterHero(): HeroDoc {
  return {
    level: 1,
    xp: 0,
    gold: 0,
    stars: 0,
    courage: STARTER_COURAGE,
    gear: STARTER_GEAR,
    bag: EMPTY_BAG,
    shards: 0,
    lifetimeChores: 0,
    petStage: 0,
    titles: [],
    lastPatrolDay: null,
  };
}

function petStageOf(v: unknown): PetStage {
  return v === 1 || v === 2 || v === 3 ? v : 0;
}

export function parseHero(data: Data): HeroDoc {
  const xp = nat(data['xp']);
  return {
    level: levelForXp(xp).level,
    xp,
    gold: nat(data['gold']),
    stars: nat(data['stars']),
    courage: nat(data['courage']),
    gear: parseHeroGear(data['gear']),
    bag: parseGearBag(data['bag']),
    shards: nat(data['shards']),
    lifetimeChores: nat(data['lifetimeChores']),
    petStage: petStageOf(data['petStage']),
    titles: strArray(data['titles']),
    lastPatrolDay: strOrNull(data['lastPatrolDay']),
  };
}

/** Firestore fields for a hero (level always re-derived from xp). */
export function heroFields(h: HeroDoc): Record<string, unknown> {
  return {
    level: levelForXp(h.xp).level,
    xp: h.xp,
    gold: h.gold,
    stars: h.stars,
    courage: h.courage,
    gear: gearFields(h.gear),
    bag: bagFields(h.bag),
    shards: h.shards,
    lifetimeChores: h.lifetimeChores,
    petStage: h.petStage,
    titles: [...h.titles],
    lastPatrolDay: h.lastPatrolDay,
  };
}

// ---------------------------------------------------------------------------
// chores, completions, rewards, redemptions
// ---------------------------------------------------------------------------

export interface ChoreDoc {
  readonly title: string;
  readonly difficulty: Difficulty;
  readonly assignees: string[];
  readonly schedule: ChoreSchedule;
  readonly autoApprove: boolean;
  readonly active: boolean;
}

export function parseChore(data: Data): ChoreDoc | null {
  const d = data['difficulty'];
  if (!isDifficulty(d)) return null;
  const s = asData(data['schedule']);
  const type = s['type'] === 'weekly' || s['type'] === 'once' ? s['type'] : 'daily';
  const days = Array.isArray(s['days']) ? s['days'].filter(isWeekday) : undefined;
  return {
    title: str(data['title'], 'Chore'),
    difficulty: d,
    assignees: strArray(data['assignees']),
    schedule: days && days.length > 0 ? { type, days } : { type },
    autoApprove: bool(data['autoApprove']),
    active: bool(data['active'], true),
  };
}

export type CompletionStatus = 'pending' | 'approved' | 'rejected';

export interface CompletionDoc {
  readonly choreId: string;
  readonly memberId: string;
  readonly period: string;
  readonly status: CompletionStatus;
  /** When the kid marked it done (ms), or null if unknown. */
  readonly submittedAtMs: number | null;
}

export function parseCompletion(data: Data): CompletionDoc {
  const s = data['status'];
  return {
    choreId: str(data['choreId']),
    memberId: str(data['memberId']),
    period: str(data['period']),
    status: s === 'approved' || s === 'rejected' ? s : 'pending',
    submittedAtMs: millis(data['submittedAt']),
  };
}

export interface RewardDoc {
  readonly title: string;
  readonly starCost: number;
  readonly active: boolean;
  readonly kind: string;
}

export function parseReward(data: Data): RewardDoc {
  return { title: str(data['title']), starCost: nat(data['starCost']), active: bool(data['active'], true), kind: str(data['kind'], 'other') };
}

export type RedemptionStatus = 'requested' | 'granted' | 'declined';

export interface RedemptionDoc {
  readonly rewardId: string;
  readonly memberId: string;
  readonly starCost: number;
  readonly status: RedemptionStatus;
}

export function parseRedemption(data: Data): RedemptionDoc {
  const s = data['status'];
  return {
    rewardId: str(data['rewardId']),
    memberId: str(data['memberId']),
    starCost: nat(data['starCost']),
    status: s === 'granted' || s === 'declined' ? s : 'requested',
  };
}

// ---------------------------------------------------------------------------
// raids/{weekId}
// ---------------------------------------------------------------------------

function natMap(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, n] of Object.entries(asData(v))) out[k] = nat(n);
  return out;
}

export function parseRaid(weekId: string, data: Data): RaidState {
  const hp = nat(data['hp']);
  return {
    weekId,
    bossId: str(data['bossId']),
    hp,
    maxHp: nat(data['maxHp']),
    damageBy: natMap(data['damageBy']),
    caps: natMap(data['caps']),
    defeated: hp <= 0 || (data['defeatedAt'] !== undefined && data['defeatedAt'] !== null),
  };
}

/** Raid fields except timestamps (the caller adds createdAt / defeatedAt). */
export function raidFields(r: RaidState): Record<string, unknown> {
  return { weekId: r.weekId, bossId: r.bossId, hp: r.hp, maxHp: r.maxHp, damageBy: { ...r.damageBy }, caps: { ...r.caps } };
}

// ---------------------------------------------------------------------------
// config/app
// ---------------------------------------------------------------------------

export interface AppConfig {
  readonly adsEnabled: boolean;
  readonly minVersion: string | null;
  /** Latest released chapter (1-5). Missing = all chapters. */
  readonly currentChapter: number;
  /** Seasonal event switched on from the console (null = none or malformed). */
  readonly event: LiveEvent | null;
  /** Daily and weekly event loops (events.json); both off unless switched on. */
  readonly eventLoops: LoopSwitches;
  /**
   * Family Pass on sale? Off (the default) = no Pass yet, so every family gets everything
   * (all seas, the Family Raid, unlimited rewards) and ads pay the way. Brad's call, Dec 20, 2026.
   */
  readonly familyPass: boolean;
}

/** Does this family get Pass content? Everyone does while the Pass is off. */
export function hasPassContent(config: Pick<AppConfig, 'familyPass'>, p: Premium, nowMs: number): boolean {
  return !config.familyPass || premiumActive(p, nowMs);
}

export function parseAppConfig(data: Data): AppConfig {
  const c = data['currentChapter'];
  const max = CHAPTERS.length;
  return {
    adsEnabled: data['adsEnabled'] === true,
    minVersion: strOrNull(data['minVersion']),
    currentChapter: typeof c === 'number' && Number.isInteger(c) ? Math.min(max, Math.max(1, c)) : max,
    event: parseLiveEvent(data['event']),
    eventLoops: parseLoopSwitches(data['eventLoops']),
    familyPass: data['familyPass'] === true,
  };
}

// ---------------------------------------------------------------------------
// battles/{bid}
// ---------------------------------------------------------------------------

export interface BattleDoc {
  readonly memberId: string;
  readonly monsterId: string;
  readonly seed: number;
  readonly status: 'open' | 'won' | 'lost';
  /** HeroSnapshot saved by startBattle; finishBattle replays with this, never current stats. */
  readonly hero: HeroSnapshot | null;
  readonly rewards: { readonly xp: number; readonly gold: number; readonly shards: number } | null;
  /** Item found on a win (3.0), else null. */
  readonly drop: ItemDrop | null;
  /** Island map stop this battle was fought at (3.0 map), else null (free play). */
  readonly stop: { readonly island: string; readonly stop: string } | null;
}

function parseDrop(v: unknown): ItemDrop | null {
  const d = asData(v);
  return isGearSlot(d['slot']) && isItemTier(d['tier']) ? { slot: d['slot'], tier: d['tier'] } : null;
}

export function parseHeroSnapshot(v: unknown): HeroSnapshot | null {
  const d = asData(v);
  const level = d['level'];
  const heroClass = d['heroClass'];
  if (typeof level !== 'number' || !Number.isInteger(level) || level < 1 || !isPlayableClass(heroClass)) return null;
  return {
    level,
    heroClass,
    gear: parseHeroGear(d['gear']),
    petStage: petStageOf(d['petStage']),
  };
}

export function parseBattle(data: Data): BattleDoc {
  const s = data['status'];
  const r = data['rewards'];
  const rd = asData(r);
  return {
    memberId: str(data['memberId']),
    monsterId: str(data['monsterId']),
    seed: nat(data['seed']),
    status: s === 'won' || s === 'lost' ? s : 'open',
    hero: parseHeroSnapshot(data['hero']),
    rewards: r === undefined || r === null ? null : { xp: nat(rd['xp']), gold: nat(rd['gold']), shards: nat(rd['shards']) },
    drop: parseDrop(data['drop']),
    stop: parseStop(data['stop']),
  };
}

function parseStop(v: unknown): { island: string; stop: string } | null {
  const d = asData(v);
  return typeof d['island'] === 'string' && typeof d['stop'] === 'string' ? { island: d['island'], stop: d['stop'] } : null;
}
