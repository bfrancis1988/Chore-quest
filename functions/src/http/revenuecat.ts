// HTTP endpoint: revenuecatWebhook (Family Pass purchases).
// NOT exported from index.ts yet. Importing this file declares the REVENUECAT_WEBHOOK_SECRET secret,
// and Firebase refuses any deploy while a declared secret is missing. When the Family Pass goes in:
// create the secret (firebase functions:secrets:set REVENUECAT_WEBHOOK_SECRET), add the export
// back to index.ts and deploy with WITH_REVENUECAT=1 bash tools/deploy/deploy.sh.
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { onRequest } from 'firebase-functions/https';
import * as logger from 'firebase-functions/logger';
import { defineSecret } from 'firebase-functions/params';
import { REGION, db } from '../admin';
import { authorizationMatches, decideRcEvent, parseRcBody } from '../logic/revenuecat';
import { asData, parseFamily } from '../model';
import { familyRef } from '../store';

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
