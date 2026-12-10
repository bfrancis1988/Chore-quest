// buyGear, requestReward, decideRedemption.
import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/https';
import { REGION, db } from '../admin';
import { requireFamily } from '../claims';
import { parseBuyGear, parseDecideRedemption, parseRequestReward } from '../inputs';
import { buyGearFor, refundStars, spendStars } from '../logic/economy';
import { asData, parseRedemption, parseReward } from '../model';
import { requireParentOrPin } from '../pinStore';
import { ledgerData, readHeroTx, readKidTx, subCol, subDoc, touchFamily, writeHero, writeLedger } from '../store';

const GEAR_MESSAGES: Readonly<Record<string, string>> = {
  'already-owned': 'already owned',
  'tier-out-of-order': 'buy the tier before this one first',
  'not-enough-gold': 'not enough Gold',
  'invalid-slot': 'unknown gear slot',
  'invalid-tier': 'unknown gear tier',
};

/** buyGear { memberId, slot, tier } -> { gear, gold } */
export const buyGear = onCall({ region: REGION }, async (req) => {
  const caller = requireFamily(req);
  const input = parseBuyGear(req.data);
  const result = await db().runTransaction(async (tx) => {
    await readKidTx(tx, caller.fid, input.memberId);
    const heroRead = await readHeroTx(tx, caller.fid, input.memberId);
    const out = buyGearFor(heroRead.hero, input.slot, input.tier);
    if (!out.ok) throw new HttpsError('failed-precondition', GEAR_MESSAGES[out.reason] ?? out.reason, { reason: out.reason });
    writeHero(tx, caller.fid, input.memberId, heroRead, out.hero);
    writeLedger(
      tx,
      caller.fid,
      `gear_${input.memberId}_${input.slot}_${input.tier}`,
      ledgerData(input.memberId, 'gear', out.delta, `${input.slot}:${input.tier}`, { slot: input.slot, tier: input.tier, price: out.price }),
    );
    return { gear: { ...out.hero.gear }, gold: out.hero.gold };
  });
  await touchFamily(caller.fid);
  return result;
});

/** requestReward { memberId, rewardId } -> { redemptionId, stars }. Stars are held now and refunded if declined. */
export const requestReward = onCall({ region: REGION }, async (req) => {
  const caller = requireFamily(req);
  const input = parseRequestReward(req.data);
  const redemptionRef = subCol(caller.fid, 'redemptions').doc();
  const result = await db().runTransaction(async (tx) => {
    await readKidTx(tx, caller.fid, input.memberId);
    const rewardSnap = await tx.get(subDoc(caller.fid, 'rewards', input.rewardId));
    if (!rewardSnap.exists) throw new HttpsError('not-found', 'reward not found', { reason: 'no-reward' });
    const reward = parseReward(asData(rewardSnap.data()));
    if (!reward.active) throw new HttpsError('failed-precondition', 'reward is not available', { reason: 'reward-inactive' });
    const heroRead = await readHeroTx(tx, caller.fid, input.memberId);
    const out = spendStars(heroRead.hero, reward.starCost);
    if (!out.ok) throw new HttpsError('failed-precondition', 'not enough Stars', { reason: out.reason });
    writeHero(tx, caller.fid, input.memberId, heroRead, out.hero);
    tx.create(redemptionRef, {
      rewardId: input.rewardId,
      memberId: input.memberId,
      starCost: reward.starCost,
      title: reward.title,
      kind: reward.kind,
      status: 'requested',
      createdAt: FieldValue.serverTimestamp(),
    });
    writeLedger(tx, caller.fid, `redeem_${redemptionRef.id}`, ledgerData(input.memberId, 'redeem', out.delta, redemptionRef.id, { rewardId: input.rewardId }));
    return { redemptionId: redemptionRef.id, stars: out.hero.stars };
  });
  await touchFamily(caller.fid);
  return result;
});

/** decideRedemption { id, decision: 'grant' | 'decline', pin? } -> { status, alreadyDecided } */
export const decideRedemption = onCall({ region: REGION }, async (req) => {
  const caller = requireFamily(req);
  const input = parseDecideRedemption(req.data);
  await requireParentOrPin(caller, input.pin);
  const ref = subDoc(caller.fid, 'redemptions', input.id);
  const result = await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError('not-found', 'redemption not found', { reason: 'no-redemption' });
    const r = parseRedemption(asData(snap.data()));
    if (r.status !== 'requested') return { status: r.status, alreadyDecided: true };
    const decided = { decidedAt: FieldValue.serverTimestamp(), decidedBy: caller.uid };
    if (input.decision === 'grant') {
      tx.update(ref, { status: 'granted', ...decided });
      return { status: 'granted' as const, alreadyDecided: false };
    }
    const heroRead = await readHeroTx(tx, caller.fid, r.memberId);
    const refund = refundStars(heroRead.hero, r.starCost);
    writeHero(tx, caller.fid, r.memberId, heroRead, refund.hero);
    writeLedger(tx, caller.fid, `redeem_refund_${input.id}`, ledgerData(r.memberId, 'redeem', refund.delta, input.id, { refund: true }));
    tx.update(ref, { status: 'declined', ...decided });
    return { status: 'declined' as const, alreadyDecided: false };
  });
  await touchFamily(caller.fid);
  return result;
});
