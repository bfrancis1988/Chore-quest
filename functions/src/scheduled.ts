// Scheduled jobs: cleanupInactiveFamilies (daily) and rollWeek (hourly).
import { isoWeekId } from '@chore-legends/engine';
import { FieldPath, Timestamp, type QueryDocumentSnapshot } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { onSchedule } from 'firebase-functions/scheduler';
import { REGION, db } from './admin';
import { deleteFamilyData } from './familyData';
import { raidPlan, type RaidPlan } from './logic/raid';
import { asData, parseFamily } from './model';
import { familyRef, familyTimeZone, loadAppConfig, readRaidTx, writeRaid } from './store';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Families untouched for 12 months + 30 days are deleted. */
export const INACTIVE_MS = (365 + 30) * DAY_MS;

export const cleanupInactiveFamilies = onSchedule({ schedule: '17 3 * * *', timeZone: 'Etc/UTC', region: REGION, timeoutSeconds: 540 }, async () => {
  const now = Date.now();
  const cutoff = Timestamp.fromMillis(now - INACTIVE_MS);
  let deleted = 0;
  for (let page = 0; page < 20; page += 1) {
    const snap = await db().collection('families').where('lastActiveAt', '<', cutoff).limit(50).get();
    for (const doc of snap.docs) {
      await deleteFamilyData(doc.id);
      deleted += 1;
    }
    if (snap.size < 50) break;
  }
  // Expired pairing codes (kept a day for support questions).
  const codes = await db().collection('pairingCodes').where('expiresAt', '<', Timestamp.fromMillis(now - DAY_MS)).limit(500).get();
  if (!codes.empty) {
    const batch = db().batch();
    for (const c of codes.docs) batch.delete(c.ref);
    await batch.commit();
  }
  logger.info('cleanupInactiveFamilies', { deleted, expiredCodes: codes.size });
});

async function rollFamily(fid: string, weekId: string, plan: RaidPlan): Promise<boolean> {
  return db().runTransaction(async (tx) => {
    const ref = familyRef(fid);
    const snap = await tx.get(ref);
    if (!snap.exists || parseFamily(asData(snap.data())).raidWeekId === weekId) return false;
    const raidRead = await readRaidTx(tx, fid, weekId, plan);
    if (raidRead.raid && raidRead.dirty) writeRaid(tx, raidRead, raidRead.raid, false);
    tx.update(ref, { raidWeekId: weekId });
    return raidRead.created;
  });
}

async function inBatches<T>(items: readonly T[], size: number, fn: (item: T) => Promise<void>): Promise<void> {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn));
}

/** Creates each family's raid doc for its new local ISO week (families in every time zone, so it runs hourly). */
export const rollWeek = onSchedule({ schedule: '5 * * * *', timeZone: 'Etc/UTC', region: REGION, timeoutSeconds: 540 }, async () => {
  const now = Date.now();
  const config = await loadAppConfig();
  const plan = raidPlan(config, now);
  let last: QueryDocumentSnapshot | null = null;
  let created = 0;
  let checked = 0;
  for (;;) {
    let q = db().collection('families').orderBy(FieldPath.documentId()).select('settings', 'raidWeekId').limit(300);
    if (last) q = q.startAfter(last);
    const snap = await q.get();
    const due: { fid: string; weekId: string }[] = [];
    for (const doc of snap.docs) {
      const fam = parseFamily(asData(doc.data()));
      const weekId = isoWeekId(now, familyTimeZone(fam));
      if (fam.raidWeekId !== weekId) due.push({ fid: doc.id, weekId });
    }
    await inBatches(due, 10, async ({ fid, weekId }) => {
      try {
        if (await rollFamily(fid, weekId, plan)) created += 1;
      } catch (err) {
        logger.error('rollWeek failed for family', { fid, err: String(err) });
      }
    });
    checked += snap.size;
    if (snap.size < 300) break;
    last = snap.docs[snap.docs.length - 1] ?? null;
  }
  logger.info('rollWeek', { checked, created });
});
