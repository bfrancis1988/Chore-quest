// Firestore access shared by the handlers: refs, loaders, the ledger, hero docs and the weekly raid doc.
import { isValidTimeZone, parseMapProgress, type MapProgress, type RaidState } from '@chore-legends/engine';
import { FieldValue, type DocumentReference, type Transaction } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/https';
import * as logger from 'firebase-functions/logger';
import { db } from './admin';
import type { WalletDelta } from './logic/approval';
import { newRaid, syncRaidCaps, type RaidKid, type RaidPlan } from './logic/raid';
import {
  STARTER_COURAGE,
  asData,
  heroFields,
  parseAppConfig,
  parseFamily,
  parseHero,
  parseRaid,
  starterHero,
  type AppConfig,
  type FamilyDoc,
  type HeroDoc,
  parsePlayer,
  type KidMember,
} from './model';

export type Sub =
  | 'members'
  | 'heroes'
  | 'chores'
  | 'completions'
  | 'rewards'
  | 'redemptions'
  | 'battles'
  | 'raids'
  | 'ledger'
  | 'mastery'
  | 'devices'
  | 'adRewards'
  | 'maps'
  | 'eventProgress'
  | 'familyGoals'
  | 'goalBars'
  | 'private';

export function familyRef(fid: string): DocumentReference {
  return db().collection('families').doc(fid);
}

export function subDoc(fid: string, sub: Sub, id: string): DocumentReference {
  return familyRef(fid).collection(sub).doc(id);
}

export function subCol(fid: string, sub: Sub) {
  return familyRef(fid).collection(sub);
}

/** Server-only doc holding the PIN hash and the lockout counters. */
export function pinRef(fid: string): DocumentReference {
  return subDoc(fid, 'private', 'pin');
}

// ---------------------------------------------------------------------------
// Family + config
// ---------------------------------------------------------------------------

export async function loadFamily(fid: string): Promise<FamilyDoc> {
  const snap = await familyRef(fid).get();
  if (!snap.exists) throw new HttpsError('not-found', 'family not found', { reason: 'no-family' });
  return parseFamily(asData(snap.data()));
}

/** The family's IANA time zone, falling back to UTC if a bad value slipped in. */
export function familyTimeZone(family: Pick<FamilyDoc, 'timeZone'>): string {
  return isValidTimeZone(family.timeZone) ? family.timeZone : 'UTC';
}

let configCache: { value: AppConfig; at: number } | null = null;
const CONFIG_TTL_MS = 60 * 1000;

/** config/app (console only), cached for a minute per instance. Missing doc = defaults (ads off). */
export async function loadAppConfig(): Promise<AppConfig> {
  const now = Date.now();
  if (configCache && now - configCache.at < CONFIG_TTL_MS) return configCache.value;
  const snap = await db().collection('config').doc('app').get();
  const value = parseAppConfig(asData(snap.data()));
  configCache = { value, at: now };
  return value;
}

const touched = new Map<string, number>();
const TOUCH_EVERY_MS = 60 * 60 * 1000;

/** Keep families/{fid}.lastActiveAt fresh (at most one write per family per hour per instance). Never throws. */
export async function touchFamily(fid: string): Promise<void> {
  const now = Date.now();
  const last = touched.get(fid);
  if (last !== undefined && now - last < TOUCH_EVERY_MS) return;
  touched.set(fid, now);
  try {
    await familyRef(fid).update({ lastActiveAt: FieldValue.serverTimestamp() });
  } catch (err) {
    logger.warn('touchFamily failed', { fid, err: String(err) });
  }
}

// ---------------------------------------------------------------------------
// Ledger
// ---------------------------------------------------------------------------

export type LedgerReason = 'chore' | 'battle' | 'gear' | 'redeem' | 'raid' | 'ad' | 'legacy' | 'adjust' | 'event';

export function ledgerData(memberId: string, reason: LedgerReason, delta: WalletDelta, refId: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    memberId,
    reason,
    delta: { xp: delta.xp, gold: delta.gold, stars: delta.stars, courage: delta.courage },
    refId,
    ...extra,
    at: FieldValue.serverTimestamp(),
  };
}

/** Ledger entries are append-only: create() fails if the id exists, which keeps deterministic ids idempotent. */
export function writeLedger(tx: Transaction, fid: string, entryId: string, data: Record<string, unknown>): void {
  tx.create(subDoc(fid, 'ledger', entryId), data);
}

export function starterLedgerId(memberId: string): string {
  return `starter_${memberId}`;
}

// ---------------------------------------------------------------------------
// Members and heroes
// ---------------------------------------------------------------------------

export async function readKidTx(tx: Transaction, fid: string, memberId: string): Promise<KidMember> {
  const snap = await tx.get(subDoc(fid, 'members', memberId));
  if (!snap.exists) throw new HttpsError('not-found', 'kid not found', { reason: 'no-member' });
  // Kids, and grown-ups who made a hero, play the same game.
  const m = parsePlayer(asData(snap.data()));
  if (!m) throw new HttpsError('failed-precondition', 'member is not a player', { reason: 'not-a-kid' });
  return m;
}

export async function readKidsTx(tx: Transaction, fid: string): Promise<RaidKid[]> {
  // Every player: kids and grown-ups with a hero (they join the Family Raid too). Families are small.
  const snap = await tx.get(subCol(fid, 'members'));
  const kids: RaidKid[] = [];
  for (const d of snap.docs) {
    const m = parsePlayer(asData(d.data()));
    if (m) kids.push({ memberId: d.id, member: m });
  }
  return kids;
}

export interface HeroRead {
  readonly hero: HeroDoc;
  /** No hero doc yet (kid created directly by a parent): it starts from the starter wallet. */
  readonly isNew: boolean;
}

export async function readHeroTx(tx: Transaction, fid: string, memberId: string): Promise<HeroRead> {
  const snap = await tx.get(subDoc(fid, 'heroes', memberId));
  if (!snap.exists) return { hero: starterHero(), isNew: true };
  return { hero: parseHero(asData(snap.data())), isNew: false };
}

/** Write the whole hero doc. A new hero also gets its starter-wallet ledger entry. */
export function writeHero(tx: Transaction, fid: string, memberId: string, read: HeroRead, hero: HeroDoc): void {
  tx.set(subDoc(fid, 'heroes', memberId), { ...heroFields(hero), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  if (read.isNew) {
    tx.set(subDoc(fid, 'ledger', starterLedgerId(memberId)), ledgerData(memberId, 'adjust', { xp: 0, gold: 0, stars: 0, courage: STARTER_COURAGE }, 'starter'));
  }
}

// ---------------------------------------------------------------------------
// Island map progress (one doc per kid: maps/{memberId})
// ---------------------------------------------------------------------------

export async function readMapTx(tx: Transaction, fid: string, memberId: string): Promise<MapProgress> {
  const snap = await tx.get(subDoc(fid, 'maps', memberId));
  return parseMapProgress(snap.exists ? snap.data() : null);
}

export function writeMap(tx: Transaction, fid: string, memberId: string, progress: MapProgress): void {
  tx.set(subDoc(fid, 'maps', memberId), { island: progress.island, cleared: [...progress.cleared], wind: progress.wind, updatedAt: FieldValue.serverTimestamp() });
}

// ---------------------------------------------------------------------------
// Weekly raid
// ---------------------------------------------------------------------------

export interface RaidRead {
  readonly ref: DocumentReference;
  readonly raid: RaidState | null;
  readonly created: boolean;
  /** Needs a write even if no damage is dealt (created, or caps synced). */
  readonly dirty: boolean;
}

/**
 * Read this week's raid inside a transaction, creating it from the family's kids if missing, and syncing caps
 * when `ensureKid` has none (a kid who joined mid-week). Returns raid null when the family has no kids.
 */
export async function readRaidTx(tx: Transaction, fid: string, weekId: string, plan: RaidPlan, ensureKid?: string): Promise<RaidRead> {
  const ref = subDoc(fid, 'raids', weekId);
  const snap = await tx.get(ref);
  if (!snap.exists) {
    const kids = await readKidsTx(tx, fid);
    if (kids.length === 0) return { ref, raid: null, created: false, dirty: false };
    return { ref, raid: newRaid(weekId, kids, plan), created: true, dirty: true };
  }
  const raid = parseRaid(weekId, asData(snap.data()));
  if (ensureKid !== undefined && raid.caps[ensureKid] === undefined) {
    const synced = syncRaidCaps(raid, await readKidsTx(tx, fid));
    if (synced) return { ref, raid: synced, created: false, dirty: true };
  }
  return { ref, raid, created: false, dirty: false };
}

export function writeRaid(tx: Transaction, read: RaidRead, raid: RaidState, defeatedNow: boolean): void {
  const base = {
    weekId: raid.weekId,
    bossId: raid.bossId,
    hp: raid.hp,
    maxHp: raid.maxHp,
    damageBy: { ...raid.damageBy },
    caps: { ...raid.caps },
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (read.created) {
    tx.set(read.ref, { ...base, createdAt: FieldValue.serverTimestamp(), defeatedAt: defeatedNow ? FieldValue.serverTimestamp() : null });
  } else {
    tx.update(read.ref, defeatedNow ? { ...base, defeatedAt: FieldValue.serverTimestamp() } : base);
  }
}

/** Create or re-sync this week's raid for every kid (after addKid / updateKid / claimLegacy). */
export async function syncCurrentRaid(fid: string, weekId: string, plan: RaidPlan): Promise<void> {
  await db().runTransaction(async (tx) => {
    const ref = subDoc(fid, 'raids', weekId);
    const snap = await tx.get(ref);
    const kids = await readKidsTx(tx, fid);
    if (kids.length === 0) return;
    if (!snap.exists) {
      writeRaid(tx, { ref, raid: null, created: true, dirty: true }, newRaid(weekId, kids, plan), false);
      return;
    }
    const synced = syncRaidCaps(parseRaid(weekId, asData(snap.data())), kids);
    if (synced) writeRaid(tx, { ref, raid: synced, created: false, dirty: true }, synced, false);
  });
}
