// decideCompletions and the autoApproveCompletion trigger. One Firestore transaction per completion;
// the ledger entry id `completion_{id}` makes approval idempotent.
import { STORY, addWind, isoWeekId, loopDayAt, loopDayForCompletion, type LoopSwitches, type PetStage } from '@chore-legends/engine';
import { FieldValue } from 'firebase-admin/firestore';
import { onDocumentCreated } from 'firebase-functions/firestore';
import { HttpsError, onCall } from 'firebase-functions/https';
import * as logger from 'firebase-functions/logger';
import { REGION, db } from '../admin';
import { requireFamily } from '../claims';
import { parseDecideCompletions, type CompletionDecision } from '../inputs';
import { applyChoreApproval, masteryId, parseMastery, type WalletDelta } from '../logic/approval';
import { countGoals, readGoalsTx, writeGoalTx } from '../logic/goals';
import { countLoopActivity, readLoopsTx, writeLoopsTx } from '../logic/loops';
import { raidPlan, type RaidPlan } from '../logic/raid';
import { asData, parseChore, parseCompletion, type CompletionStatus, parsePlayer } from '../model';
import { requireParentOrPin } from '../pinStore';
import {
  familyTimeZone,
  ledgerData,
  loadAppConfig,
  loadFamily,
  readHeroTx,
  readKidTx,
  readMapTx,
  readRaidTx,
  subDoc,
  touchFamily,
  writeHero,
  writeLedger,
  writeMap,
  writeRaid,
} from '../store';

export interface DecideContext {
  readonly fid: string;
  readonly timeZone: string;
  readonly raidPlan: RaidPlan;
  /** uid of the deciding parent/device, or 'auto' for auto-approve. */
  readonly decidedBy: string;
  /** Daily and weekly event loops switched on in config/app. */
  readonly loops: LoopSwitches;
}

export type DecideResult =
  | {
      readonly id: string;
      readonly outcome: 'approved';
      readonly memberId: string;
      readonly reward: WalletDelta;
      readonly raidDamage: number;
      readonly raidDefeated: boolean;
      readonly level: number;
      readonly levelUp: boolean;
      readonly petStage: PetStage;
      readonly petStageUp: boolean;
      readonly newTitle: string | null;
    }
  | { readonly id: string; readonly outcome: 'rejected' }
  | { readonly id: string; readonly outcome: 'already-decided'; readonly status: CompletionStatus }
  | { readonly id: string; readonly outcome: 'not-found' }
  | { readonly id: string; readonly outcome: 'error'; readonly reason: string };

export function completionLedgerId(completionId: string): string {
  return `completion_${completionId}`;
}

export async function decideCompletion(ctx: DecideContext, id: string, decision: CompletionDecision): Promise<DecideResult> {
  const { fid } = ctx;
  try {
    return await db().runTransaction(async (tx): Promise<DecideResult> => {
      const cRef = subDoc(fid, 'completions', id);
      const cSnap = await tx.get(cRef);
      if (!cSnap.exists) return { id, outcome: 'not-found' };
      const c = parseCompletion(asData(cSnap.data()));
      if (c.status !== 'pending') return { id, outcome: 'already-decided', status: c.status };
      const decided = { decidedAt: FieldValue.serverTimestamp(), decidedBy: ctx.decidedBy };

      if (decision === 'reject') {
        tx.update(cRef, { status: 'rejected', ...decided });
        return { id, outcome: 'rejected' };
      }

      const ledgerRef = subDoc(fid, 'ledger', completionLedgerId(id));
      const choreRef = subDoc(fid, 'chores', c.choreId);
      const [ledgerSnap, choreSnap] = await tx.getAll(ledgerRef, choreRef);
      if (ledgerSnap?.exists) {
        // Rewarded already (should not happen): just settle the status.
        tx.update(cRef, { status: 'approved', ...decided });
        return { id, outcome: 'already-decided', status: 'approved' };
      }
      const chore = choreSnap?.exists ? parseChore(asData(choreSnap.data())) : null;
      if (!chore) return { id, outcome: 'error', reason: 'chore-missing' };
      const kid = await readKidTx(tx, fid, c.memberId);
      const heroRead = await readHeroTx(tx, fid, c.memberId);
      const mapBefore = await readMapTx(tx, fid, c.memberId);
      const weekId = isoWeekId(Date.now(), ctx.timeZone);
      const raidRead = await readRaidTx(tx, fid, weekId, ctx.raidPlan, c.memberId);
      const mRef = subDoc(fid, 'mastery', masteryId(c.choreId, c.memberId));
      const mSnap = await tx.get(mRef);
      const loopsOn = ctx.loops.daily || ctx.loops.weekly;
      const loopRead = loopsOn ? await readLoopsTx(tx, fid, c.memberId, kid) : null;
      const goalsRead = await readGoalsTx(tx, fid, c.memberId);

      const out = applyChoreApproval({
        hero: heroRead.hero,
        chore,
        memberId: c.memberId,
        period: c.period,
        raid: raidRead.raid,
        mastery: parseMastery(mSnap.exists ? asData(mSnap.data()) : undefined),
        fallbackWeekId: weekId,
      });

      // Every approved chore (or workout) puffs the ship's sail once the island boss is beaten.
      const mapAfter = addWind(STORY, mapBefore, kid.ageBand);

      // Daily and weekly events and family goals: the chore counts on the day the kid did it.
      const now = Date.now();
      const doneDay = loopDayForCompletion(c.period, c.submittedAtMs ?? now, ctx.timeZone);
      const today = loopDayAt(now, ctx.timeZone);
      const goals = countGoals(
        goalsRead,
        { memberId: c.memberId, choreId: c.choreId, difficulty: chore.difficulty, stars: out.reward.stars, dayId: doneDay.dayId },
        chore.schedule,
        today.dayId,
        now,
      );
      const loops = loopRead
        ? countLoopActivity(
            out.hero,
            loopRead,
            ctx.loops,
            c.memberId,
            { day: doneDay, chore: { difficulty: chore.difficulty, stars: out.reward.stars } },
            today,
          )
        : null;
      const heroAfter = loops ? loops.hero : out.hero;

      // Writes (all reads are done).
      writeHero(tx, fid, c.memberId, heroRead, heroAfter);
      if (loops) writeLoopsTx(tx, fid, c.memberId, loops, id);
      for (const g of goals) writeGoalTx(tx, fid, g.id, g.goal, false);
      if (mapAfter !== mapBefore) writeMap(tx, fid, c.memberId, mapAfter);
      if (out.raid && (raidRead.dirty || out.raid.applied > 0)) writeRaid(tx, raidRead, out.raid.raid, out.raid.defeatedNow);
      if (out.mastery) {
        tx.set(mRef, { choreId: c.choreId, memberId: c.memberId, mastered: out.mastery.mastered, weeks: out.mastery.weeks, updatedAt: FieldValue.serverTimestamp() });
      }
      const raidDamage = out.raid?.applied ?? 0;
      writeLedger(
        tx,
        fid,
        completionLedgerId(id),
        ledgerData(c.memberId, 'chore', out.delta, id, {
          choreId: c.choreId,
          raidWeekId: weekId,
          raidDamage,
          ...(out.titleAdded ? { title: out.titleAdded } : {}),
          ...(out.chest ? { chest: { slot: out.chest.item.slot, tier: out.chest.item.tier, shards: out.chest.shards } } : {}),
        }),
      );
      tx.update(cRef, {
        status: 'approved',
        ...decided,
        reward: { ...out.delta },
        raidDamage,
        chest: out.chest ? { slot: out.chest.item.slot, tier: out.chest.item.tier, shards: out.chest.shards } : null,
      });
      return {
        id,
        outcome: 'approved',
        memberId: c.memberId,
        reward: out.delta,
        raidDamage,
        raidDefeated: out.raid?.defeatedNow ?? false,
        level: heroAfter.level,
        levelUp: out.leveledUp,
        petStage: heroAfter.petStage,
        petStageUp: out.petStageUp,
        newTitle: out.titleAdded,
      };
    });
  } catch (err) {
    if (err instanceof HttpsError) return { id, outcome: 'error', reason: err.message };
    throw err;
  }
}

async function contextFor(fid: string, decidedBy: string): Promise<DecideContext> {
  const [family, config] = await Promise.all([loadFamily(fid), loadAppConfig()]);
  return { fid, timeZone: familyTimeZone(family), raidPlan: raidPlan(config, Date.now()), decidedBy, loops: config.eventLoops };
}

/** decideCompletions { ids[], decision: 'approve' | 'reject', pin? } -> { results: DecideResult[] } */
export const decideCompletions = onCall({ region: REGION }, async (req) => {
  const caller = requireFamily(req);
  const input = parseDecideCompletions(req.data);
  await requireParentOrPin(caller, input.pin);
  const ctx = await contextFor(caller.fid, caller.uid);
  const results: DecideResult[] = [];
  for (const id of input.ids) results.push(await decideCompletion(ctx, id, input.decision));
  await touchFamily(caller.fid);
  return { results };
});

/**
 * Approves a new pending completion at once when its chore has autoApprove, or when a grown-up
 * finished their own goal (Brad, Dec 20: grown-ups' goals are a plain Done, no approval). The rules
 * only let a grown-up create a completion for themselves, so a kid can't mark a grown-up's goal.
 */
export const autoApproveCompletion = onDocumentCreated({ document: 'families/{fid}/completions/{completionId}', region: REGION }, async (event) => {
  const snap = event.data;
  if (!snap) return;
  const { fid, completionId } = event.params;
  const c = parseCompletion(asData(snap.data()));
  if (c.status !== 'pending') return;
  const choreSnap = await subDoc(fid, 'chores', c.choreId).get();
  const chore = choreSnap.exists ? parseChore(asData(choreSnap.data())) : null;
  if (!chore) return;
  let grownUpOwn = false;
  if (!chore.autoApprove) {
    const memberSnap = await subDoc(fid, 'members', c.memberId).get();
    grownUpOwn = memberSnap.exists && parsePlayer(asData(memberSnap.data()))?.grownUp === true;
    if (!grownUpOwn) return;
  }
  const result = await decideCompletion(await contextFor(fid, 'auto'), completionId, 'approve');
  logger.info('auto-approve', { fid, completionId, outcome: result.outcome, grownUpOwn });
  await touchFamily(fid);
});
