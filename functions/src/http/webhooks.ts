// HTTP endpoints: revenuecatWebhook (Family Pass) and admobSsv (rewarded ad callback).
import { localDayId } from '@chore-legends/engine';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { onRequest } from 'firebase-functions/https';
import * as logger from 'firebase-functions/logger';
import { defineSecret } from 'firebase-functions/params';
import { REGION, db } from '../admin';
import { SSV_MAX_AGE_MS, createKeyCache, fetchVerifierKeys, verifySsv, type SsvParams } from '../logic/admob';
import { grantCourage } from '../logic/economy';
import { authorizationMatches, decideRcEvent, parseRcBody } from '../logic/revenuecat';
import { asData, parseFamily } from '../model';
import { familyRef, familyTimeZone, ledgerData, loadAppConfig, readHeroTx, readKidsTx, subDoc, writeHero, writeLedger, type HeroRead } from '../store';

export const REVENUECAT_WEBHOOK_SECRET = defineSecret('REVENUECAT_WEBHOOK_SECRET');

/** POST, Authorization: <secret>. Body: RevenueCat webhook { api_version, event }. app_user_id = fid. */
export const revenuecatWebhook = onRequest({ region: REGION, secrets: [REVENUECAT_WEBHOOK_SECRET] }, async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' });
    return;
  }
  if (!authorizationMatches(req.get('authorization'), REVENUECAT_WEBHOOK_SECRET.value())) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  const body: unknown = req.body;
  const event = parseRcBody(body);
  if (!event) {
    res.status(400).json({ error: 'not a RevenueCat event' });
    return;
  }
  const now = Date.now();
  const first = decideRcEvent(event, null, now);
  if (first.kind === 'ignore') {
    res.status(200).json({ ok: true, ignored: first.reason });
    return;
  }
  const ref = familyRef(first.fid);
  const outcome = await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    // Unknown family: answer 200 so RevenueCat doesn't retry forever.
    if (!snap.exists) return 'unknown family';
    const decision = decideRcEvent(event, parseFamily(asData(snap.data())).premium, now);
    if (decision.kind === 'ignore') return decision.reason;
    const p = decision.premium;
    tx.update(ref, {
      premium: {
        active: p.active,
        plan: p.plan,
        expiresAt: p.expiresAtMs === null ? null : Timestamp.fromMillis(p.expiresAtMs),
        productId: p.productId,
        willRenew: p.willRenew,
        billingIssue: p.billingIssue,
        periodType: p.periodType,
        store: p.store,
        environment: p.environment,
        lastEventId: p.lastEventId,
        lastEventType: p.lastEventType,
        lastEventAtMs: p.lastEventAtMs,
        updatedAt: FieldValue.serverTimestamp(),
      },
    });
    return 'updated';
  });
  logger.info('revenuecat event', { type: event.type, fid: first.fid, outcome });
  res.status(200).json({ ok: true, result: outcome });
});

const getAdmobKey = createKeyCache(fetchVerifierKeys);
const FID_RE = /^[A-Za-z0-9_-]{1,128}$/;

/** +1 Courage per kid (cap respected, overflow to Gold), once per family per local day. */
export async function grantAdReward(fid: string, params: SsvParams, nowMs: number): Promise<string> {
  return db().runTransaction(async (tx) => {
    const famSnap = await tx.get(familyRef(fid));
    if (!famSnap.exists) return 'unknown family';
    // The day of the ad itself, so a replayed callback always lands on the same day doc.
    const dayId = localDayId(params.timestampMs ?? nowMs, familyTimeZone(parseFamily(asData(famSnap.data()))));
    const dayRef = subDoc(fid, 'adRewards', dayId);
    if ((await tx.get(dayRef)).exists) return 'already rewarded today';
    const kids = await readKidsTx(tx, fid);
    const heroes: { memberId: string; read: HeroRead }[] = [];
    for (const k of kids) heroes.push({ memberId: k.memberId, read: await readHeroTx(tx, fid, k.memberId) });
    for (const h of heroes) {
      const g = grantCourage(h.read.hero, 1);
      writeHero(tx, fid, h.memberId, h.read, g.hero);
      writeLedger(tx, fid, `ad_${dayId}_${h.memberId}`, ledgerData(h.memberId, 'ad', g.delta, params.transactionId, { dayId }));
    }
    tx.create(dayRef, { transactionId: params.transactionId, adUnit: params.adUnit, kids: kids.length, at: FieldValue.serverTimestamp() });
    return 'rewarded';
  });
}

/** GET from Google: AdMob SSV query, custom_data = fid. */
export const admobSsv = onRequest({ region: REGION }, async (req, res) => {
  if (req.method !== 'GET') {
    res.status(405).send('method not allowed');
    return;
  }
  const url = req.originalUrl;
  const q = url.indexOf('?');
  const verdict = await verifySsv(q >= 0 ? url.slice(q + 1) : '', getAdmobKey);
  if (!verdict.ok) {
    logger.warn('admob ssv rejected', { reason: verdict.reason });
    res.status(verdict.status).send(verdict.reason);
    return;
  }
  const p = verdict.params;
  const now = Date.now();
  // Ignored callbacks still answer 200: the signature was good, so there is nothing for Google to retry.
  let result: string;
  if (!FID_RE.test(p.customData)) result = 'no family in custom_data';
  else if (!(await loadAppConfig()).adsEnabled) result = 'ads disabled';
  else if (p.timestampMs !== null && now - p.timestampMs > SSV_MAX_AGE_MS) result = 'stale callback';
  else result = await grantAdReward(p.customData, p, now);
  logger.info('admob ssv', { fid: p.customData, result });
  res.status(200).json({ ok: true, result });
});
