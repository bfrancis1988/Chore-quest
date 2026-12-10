// Delete everything a family owns: the families/{fid} tree, its pairing codes, its paired device users,
// and the parents' custom claims. Used by deleteFamily and cleanupInactiveFamilies.
import * as logger from 'firebase-functions/logger';
import { adminAuth, db } from './admin';
import { asData, parseFamily } from './model';
import { familyRef, subCol } from './store';

function isUserNotFound(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === 'auth/user-not-found';
}

export async function deleteFamilyData(fid: string): Promise<{ readonly devices: number; readonly parents: number }> {
  const famSnap = await familyRef(fid).get();
  const parentUids = famSnap.exists ? parseFamily(asData(famSnap.data())).parentUids : [];
  const deviceUids = (await subCol(fid, 'devices').listDocuments()).map((d) => d.id);

  const codes = await db().collection('pairingCodes').where('fid', '==', fid).get();
  if (!codes.empty) {
    const batch = db().batch();
    for (const c of codes.docs) batch.delete(c.ref);
    await batch.commit();
  }

  await db().recursiveDelete(familyRef(fid));

  for (let i = 0; i < deviceUids.length; i += 1000) {
    const res = await adminAuth().deleteUsers(deviceUids.slice(i, i + 1000));
    if (res.failureCount > 0) logger.warn('some device users were not deleted', { fid, failures: res.failureCount });
  }
  for (const uid of parentUids) {
    try {
      await adminAuth().setCustomUserClaims(uid, null);
    } catch (err) {
      if (!isUserNotFound(err)) throw err;
    }
  }
  logger.info('family deleted', { fid, devices: deviceUids.length, parents: parentUids.length });
  return { devices: deviceUids.length, parents: parentUids.length };
}
