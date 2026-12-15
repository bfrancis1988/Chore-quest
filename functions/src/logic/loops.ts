// Event loops on the server: count an approved chore or a won battle toward the kid's daily and
// weekly events, and pay any bonus it finishes. Pure apart from the transaction helpers at the end.
import {
  EVENT_LOOPS,
  applyLoopActivity,
  parseLoopProgress,
  type KidSchedule,
  type LoopActivity,
  type LoopDay,
  type LoopGrant,
  type LoopProgress,
  type LoopSwitches,
} from '@chore-legends/engine';
import { FieldValue, type Transaction } from 'firebase-admin/firestore';
import { asData, parseChore, type HeroDoc, type KidMember } from '../model';
import { ledgerData, subCol, subDoc, writeLedger } from '../store';
import { grantLoot } from './economy';

/** Add a bonus to a hero: Gold, Shards, chests (items auto-equipped when better) and a title. */
export function applyLoopGrant(hero: HeroDoc, grant: LoopGrant): HeroDoc {
  let h: HeroDoc = { ...hero, gold: hero.gold + grant.gold };
  if (grant.shards > 0) h = grantLoot(h, grant.shards, null);
  for (const c of grant.chests) h = grantLoot(h, c.shards, { slot: c.slot, tier: c.tier });
  if (grant.title && !h.titles.includes(grant.title)) h = { ...h, titles: [...h.titles, grant.title] };
  return h;
}

export function eventLedgerId(memberId: string, grant: LoopGrant): string {
  return `event_${memberId}_${grant.key}`;
}

export interface LoopRead {
  readonly progress: LoopProgress;
  readonly schedule: KidSchedule;
}

/** Read what event counting needs. Call before any transaction write. */
export async function readLoopsTx(tx: Transaction, fid: string, memberId: string, kid: KidMember): Promise<LoopRead> {
  const [pSnap, choresSnap] = await Promise.all([
    tx.get(subDoc(fid, 'eventProgress', memberId)),
    tx.get(subCol(fid, 'chores').where('assignees', 'array-contains', memberId)),
  ]);
  const chores = choresSnap.docs.flatMap((d) => {
    const c = parseChore(asData(d.data()));
    return c && c.active ? [{ difficulty: c.difficulty, schedule: c.schedule }] : [];
  });
  return { progress: parseLoopProgress(pSnap.exists ? pSnap.data() : undefined), schedule: { chores, restDays: kid.restDays } };
}

export interface LoopOutcome {
  readonly hero: HeroDoc;
  readonly progress: LoopProgress;
  readonly grants: readonly LoopGrant[];
  readonly changed: boolean;
}

/** Count one activity; returns the hero with any bonuses added. */
export function countLoopActivity(
  hero: HeroDoc,
  read: LoopRead,
  switches: LoopSwitches,
  memberId: string,
  activity: LoopActivity,
  today: LoopDay,
): LoopOutcome {
  if (!switches.daily && !switches.weekly) return { hero, progress: read.progress, grants: [], changed: false };
  const r = applyLoopActivity({ loops: EVENT_LOOPS, switches, progress: read.progress, activity, schedule: read.schedule, memberId, today });
  let h = hero;
  for (const g of r.grants) h = applyLoopGrant(h, g);
  return { hero: h, progress: r.progress, grants: r.grants, changed: r.changed };
}

/** Save progress and one ledger entry per bonus (the entry id makes each bonus pay once). */
export function writeLoopsTx(tx: Transaction, fid: string, memberId: string, out: LoopOutcome, refId: string): void {
  if (!out.changed) return;
  tx.set(subDoc(fid, 'eventProgress', memberId), { ...out.progress, memberId, updatedAt: FieldValue.serverTimestamp() });
  for (const g of out.grants) {
    writeLedger(
      tx,
      fid,
      eventLedgerId(memberId, g),
      ledgerData(memberId, 'event', { xp: 0, gold: g.gold, stars: 0, courage: 0 }, refId, {
        event: { source: g.source, id: g.eventId, name: g.name, key: g.key },
        shards: g.shards + g.chests.reduce((s, c) => s + c.shards, 0),
        chests: g.chests.map((c) => ({ ...c })),
        ...(g.title ? { title: g.title } : {}),
      }),
    );
  }
}
