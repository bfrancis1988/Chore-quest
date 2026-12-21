// Family setup and membership: createFamily, addKid, updateKid, createPairingCode, redeemPairingCode,
// verifyPin, setPin, claimLegacy, deleteFamily, removeKid, createGrownUpInvite, redeemGrownUpInvite, removeGrownUp.
import { isoWeekId, raidTarget } from '@chore-legends/engine';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/https';
import { randomInt } from 'node:crypto';
import { REGION, adminAuth, db } from '../admin';
import { parseClaims, requireFamily, requireParent, requireSignedIn, signInProvider } from '../claims';
import { deleteFamilyData } from '../familyData';
import {
  PAIRING_ALPHABET,
  PAIRING_CODE_LENGTH,
  confirmMatches,
  parseAddKid,
  parseMakeGrownUpHero,
  parseCreateFamily,
  parseDeleteFamily,
  parseRedeemGrownUpInvite,
  parseRedeemPairingCode,
  parseRemoveKid,
  parseSetPin,
  parseUpdateKid,
  parseVerifyPin,
} from '../inputs';
import { legacyHero, parseLegacyKids } from '../logic/legacy';
import { raidPlan } from '../logic/raid';
import { GROWN_UP_RAID_TARGET, asData, avatarFor, heroFields, millis, parseFamily, parseMember, starterHero, str } from '../model';
import { checkFamilyPin, lockedError, pinDocFields, requirePin } from '../pinStore';
import {
  familyRef,
  familyTimeZone,
  ledgerData,
  loadAppConfig,
  loadFamily,
  pinRef,
  subCol,
  subDoc,
  syncCurrentRaid,
  touchFamily,
  writeHero,
  writeLedger,
} from '../store';

export const PAIRING_TTL_MS = 10 * 60 * 1000;
/** A grown-up invite lasts a day: the other grown-up may need time to install the app and sign in. */
export const GROWN_UP_INVITE_TTL_MS = 24 * 60 * 60 * 1000;

async function syncRaidNow(fid: string): Promise<void> {
  const [family, config] = await Promise.all([loadFamily(fid), loadAppConfig()]);
  await syncCurrentRaid(fid, isoWeekId(Date.now(), familyTimeZone(family)), raidPlan(config, Date.now()));
}

/** createFamily { familyName, parentNickname, pin, timeZone } -> { fid, memberId, refreshToken: true } */
export const createFamily = onCall({ region: REGION }, async (req) => {
  const caller = requireSignedIn(req);
  if (signInProvider(caller.token) === 'anonymous') {
    throw new HttpsError('permission-denied', 'parents sign in with Google, Apple or email first', { reason: 'parent-sign-in-required' });
  }
  const input = parseCreateFamily(req.data);

  // Use the stored claims, not the token: the token may predate a claim change.
  const user = await adminAuth().getUser(caller.uid);
  const existing = parseClaims(user.customClaims ?? {});
  if (existing) {
    const snap = await familyRef(existing.fid).get();
    if (snap.exists) throw new HttpsError('failed-precondition', 'you already belong to a family', { reason: 'already-in-family', fid: existing.fid });
  }

  const fid = db().collection('families').doc().id;
  const batch = db().batch();
  batch.set(familyRef(fid), {
    name: input.familyName,
    parentUids: [caller.uid],
    premium: { active: false, plan: null, expiresAt: null },
    settings: { timeZone: input.timeZone, autoApproveDefault: false },
    raidWeekId: null,
    createdAt: FieldValue.serverTimestamp(),
    lastActiveAt: FieldValue.serverTimestamp(),
  });
  batch.set(subDoc(fid, 'members', caller.uid), { role: 'parent', nickname: input.parentNickname, createdAt: FieldValue.serverTimestamp() });
  batch.set(pinRef(fid), await pinDocFields(input.pin));
  await batch.commit();
  await adminAuth().setCustomUserClaims(caller.uid, { fid, role: 'parent', mid: caller.uid });
  return { fid, memberId: caller.uid, refreshToken: true };
});

/** addKid { nickname, heroClass, gender, ageBand } -> { memberId, hero } */
export const addKid = onCall({ region: REGION }, async (req) => {
  const caller = requireParent(req);
  const input = parseAddKid(req.data);
  const memberId = subCol(caller.fid, 'members').doc().id;
  const hero = starterHero();
  await db().runTransaction(async (tx) => {
    const fam = await tx.get(familyRef(caller.fid));
    if (!fam.exists) throw new HttpsError('not-found', 'family not found', { reason: 'no-family' });
    tx.create(subDoc(caller.fid, 'members', memberId), {
      role: 'kid',
      nickname: input.nickname,
      heroClass: input.heroClass,
      gender: input.gender,
      ageBand: input.ageBand,
      avatar: avatarFor(input.heroClass, input.gender),
      weeklyTarget: raidTarget(input.ageBand),
      restDays: [],
      createdAt: FieldValue.serverTimestamp(),
    });
    writeHero(tx, caller.fid, memberId, { hero, isNew: true }, hero);
  });
  await syncRaidNow(caller.fid);
  await touchFamily(caller.fid);
  return { memberId, hero: heroFields(hero) };
});

/**
 * makeGrownUpHero { heroClass, gender } -> { memberId, hero } ("Be a hero too", Dec 20, 2026).
 * The calling grown-up gets a hero of their own: same game, same gear, own goals they finish with
 * Done. Running it again only changes the look; their hero and progress stay.
 */
export const makeGrownUpHero = onCall({ region: REGION }, async (req) => {
  const caller = requireParent(req);
  const input = parseMakeGrownUpHero(req.data);
  const memberId = caller.uid;
  const hero = starterHero();
  let created = false;
  await db().runTransaction(async (tx) => {
    const ref = subDoc(caller.fid, 'members', memberId);
    const snap = await tx.get(ref);
    if (!snap.exists || parseMember(asData(snap.data())).role !== 'parent') {
      throw new HttpsError('failed-precondition', 'only a grown-up in this family can do this', { reason: 'not-a-parent' });
    }
    const heroRef = subDoc(caller.fid, 'heroes', memberId);
    const heroSnap = await tx.get(heroRef);
    tx.update(ref, {
      player: true,
      heroClass: input.heroClass,
      gender: input.gender,
      avatar: avatarFor(input.heroClass, input.gender),
      ...(snap.get('weeklyTarget') === undefined ? { weeklyTarget: GROWN_UP_RAID_TARGET, restDays: [] } : {}),
    });
    if (!heroSnap.exists) {
      writeHero(tx, caller.fid, memberId, { hero, isNew: true }, hero);
      created = true;
    }
  });
  if (created) await syncRaidNow(caller.fid);
  await touchFamily(caller.fid);
  return { memberId, hero: heroFields(hero) };
});

/** updateKid { memberId, nickname?, heroClass?, gender?, ageBand?, weeklyTarget? (null = age default), restDays? } -> { ok } */
export const updateKid = onCall({ region: REGION }, async (req) => {
  const caller = requireParent(req);
  const input = parseUpdateKid(req.data);
  const raidChanged = await db().runTransaction(async (tx) => {
    const ref = subDoc(caller.fid, 'members', input.memberId);
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError('not-found', 'kid not found', { reason: 'no-member' });
    const m = parseMember(asData(snap.data()));
    if (m.role !== 'kid') throw new HttpsError('failed-precondition', 'member is not a kid', { reason: 'not-a-kid' });
    const heroClass = input.heroClass ?? m.heroClass;
    const gender = input.gender ?? m.gender;
    const ageBand = input.ageBand ?? m.ageBand;
    let weeklyTarget = m.weeklyTarget ?? raidTarget(m.ageBand);
    if (input.weeklyTarget !== undefined) weeklyTarget = input.weeklyTarget ?? raidTarget(ageBand);
    else if (input.ageBand !== undefined && weeklyTarget === raidTarget(m.ageBand)) weeklyTarget = raidTarget(ageBand); // follow the default
    const update: Record<string, unknown> = { heroClass, gender, ageBand, weeklyTarget, avatar: avatarFor(heroClass, gender), updatedAt: FieldValue.serverTimestamp() };
    if (input.nickname !== undefined) update['nickname'] = input.nickname;
    if (input.restDays !== undefined) update['restDays'] = input.restDays;
    tx.update(ref, update);
    return weeklyTarget !== (m.weeklyTarget ?? raidTarget(m.ageBand));
  });
  if (raidChanged) await syncRaidNow(caller.fid);
  await touchFamily(caller.fid);
  return { ok: true };
});

function newPairingCode(): string {
  let code = '';
  for (let i = 0; i < PAIRING_CODE_LENGTH; i += 1) code += PAIRING_ALPHABET[randomInt(PAIRING_ALPHABET.length)];
  return code;
}

function isAlreadyExists(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && (err.code === 6 || err.code === 'already-exists');
}

/** createPairingCode {} -> { code, expiresAt (epoch ms) } */
export const createPairingCode = onCall({ region: REGION }, async (req) => {
  const caller = requireParent(req);
  await loadFamily(caller.fid);
  const expiresAt = Date.now() + PAIRING_TTL_MS;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = newPairingCode();
    try {
      await db().collection('pairingCodes').doc(code).create({
        fid: caller.fid,
        createdBy: caller.uid,
        createdAt: FieldValue.serverTimestamp(),
        expiresAt: Timestamp.fromMillis(expiresAt),
        usedBy: null,
      });
      await touchFamily(caller.fid);
      return { code, expiresAt };
    } catch (err) {
      if (!isAlreadyExists(err)) throw err;
    }
  }
  throw new HttpsError('resource-exhausted', 'could not create a pairing code, try again');
});

/** redeemPairingCode { code } (anonymous user) -> { fid, familyName, refreshToken: true } */
export const redeemPairingCode = onCall({ region: REGION }, async (req) => {
  const caller = requireSignedIn(req);
  if (signInProvider(caller.token) !== 'anonymous') {
    throw new HttpsError('permission-denied', 'pair a kid device with an anonymous sign-in', { reason: 'anonymous-required' });
  }
  const { code } = parseRedeemPairingCode(req.data);
  const user = await adminAuth().getUser(caller.uid);
  const existing = parseClaims(user.customClaims ?? {});
  if (existing?.role === 'parent') throw new HttpsError('failed-precondition', 'parent accounts cannot pair as a device', { reason: 'is-parent' });

  const result = await db().runTransaction(async (tx) => {
    const codeRef = db().collection('pairingCodes').doc(code);
    const snap = await tx.get(codeRef);
    if (!snap.exists) throw new HttpsError('not-found', 'pairing code not found', { reason: 'bad-code' });
    const d = asData(snap.data());
    const fid = str(d['fid']);
    const expiresAt = millis(d['expiresAt']) ?? 0;
    const usedBy = d['usedBy'];
    // A grown-up invite never pairs a kid device (it would hand a tablet parent rights otherwise).
    if (d['kind'] === 'grown-up') throw new HttpsError('not-found', 'pairing code not found', { reason: 'bad-code' });
    if (expiresAt <= Date.now()) throw new HttpsError('failed-precondition', 'pairing code expired', { reason: 'code-expired' });
    if (typeof usedBy === 'string' && usedBy !== caller.uid) throw new HttpsError('failed-precondition', 'pairing code already used', { reason: 'code-used' });
    const famSnap = await tx.get(familyRef(fid));
    if (!famSnap.exists) throw new HttpsError('not-found', 'family not found', { reason: 'no-family' });
    tx.update(codeRef, { usedBy: caller.uid, usedAt: FieldValue.serverTimestamp() });
    tx.set(subDoc(fid, 'devices', caller.uid), { pairedAt: FieldValue.serverTimestamp(), code });
    return { fid, familyName: parseFamily(asData(famSnap.data())).name };
  });
  await adminAuth().setCustomUserClaims(caller.uid, { fid: result.fid, role: 'device' });
  await touchFamily(result.fid);
  return { ...result, refreshToken: true };
});

/** verifyPin { pin } -> { ok, attemptsLeft, lockedUntil (ms | null) }. Throws resource-exhausted while locked. */
export const verifyPin = onCall({ region: REGION }, async (req) => {
  const caller = requireFamily(req);
  const { pin } = parseVerifyPin(req.data);
  const r = await checkFamilyPin(caller.fid, pin);
  if (r.refused) throw lockedError(r.lockedUntilMs);
  return { ok: r.ok, attemptsLeft: r.attemptsLeft, lockedUntil: r.lockedUntilMs };
});

/** setPin { oldPin, newPin } (parent) -> { ok } */
export const setPin = onCall({ region: REGION }, async (req) => {
  const caller = requireParent(req);
  const input = parseSetPin(req.data);
  await requirePin(caller.fid, input.oldPin);
  await pinRef(caller.fid).set(await pinDocFields(input.newPin));
  await touchFamily(caller.fid);
  return { ok: true };
});

/** claimLegacy {} (parent with a verified email) -> { memberIds } */
export const claimLegacy = onCall({ region: REGION }, async (req) => {
  const caller = requireParent(req);
  const email = caller.token['email'];
  if (caller.token['email_verified'] !== true || typeof email !== 'string' || email.length === 0) {
    throw new HttpsError('failed-precondition', 'a verified email is required', { reason: 'email-not-verified' });
  }
  const ref = db().collection('legacyImports').doc(email.trim().toLowerCase());
  const memberIds = await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError('not-found', 'no Chore Legends 1.x data for this email', { reason: 'no-legacy' });
    const d = asData(snap.data());
    if (d['claimedAt'] !== undefined && d['claimedAt'] !== null) throw new HttpsError('failed-precondition', 'already claimed', { reason: 'already-claimed' });
    const famSnap = await tx.get(familyRef(caller.fid));
    if (!famSnap.exists) throw new HttpsError('not-found', 'family not found', { reason: 'no-family' });
    const ids: string[] = [];
    for (const kid of parseLegacyKids(d['kids'])) {
      const mid = subCol(caller.fid, 'members').doc().id;
      const hero = legacyHero(kid);
      tx.create(subDoc(caller.fid, 'members', mid), {
        role: 'kid',
        nickname: kid.nickname,
        heroClass: kid.heroClass,
        gender: kid.gender,
        ageBand: '7-9',
        avatar: avatarFor(kid.heroClass, kid.gender),
        weeklyTarget: raidTarget('7-9'),
        restDays: [],
        legacy: true,
        createdAt: FieldValue.serverTimestamp(),
      });
      // Not a "new" hero: the legacy entry below carries the whole starting wallet.
      writeHero(tx, caller.fid, mid, { hero, isNew: false }, hero);
      writeLedger(tx, caller.fid, `legacy_${mid}`, ledgerData(mid, 'legacy', { xp: hero.xp, gold: hero.gold, stars: 0, courage: hero.courage }, ref.id));
      ids.push(mid);
    }
    tx.update(ref, { claimedAt: FieldValue.serverTimestamp(), claimedByFid: caller.fid, claimedByUid: caller.uid });
    return ids;
  });
  if (memberIds.length > 0) await syncRaidNow(caller.fid);
  await touchFamily(caller.fid);
  return { memberIds };
});

/** deleteFamily { confirm: family name } (parent) -> { deleted: true, refreshToken: true } */
export const deleteFamily = onCall({ region: REGION }, async (req) => {
  const caller = requireParent(req);
  const { confirm } = parseDeleteFamily(req.data);
  const family = await loadFamily(caller.fid);
  if (!confirmMatches(confirm, family.name)) {
    throw new HttpsError('failed-precondition', 'type the family name to confirm', { reason: 'confirm-mismatch' });
  }
  await deleteFamilyData(caller.fid);
  return { deleted: true, refreshToken: true };
});

/** Delete everything that is only this member's and take them off chores and family goals. */
async function deleteMemberData(fid: string, mid: string): Promise<void> {
  const memberRef = subDoc(fid, 'members', mid);
  const writer = db().bulkWriter();
  for (const sub of ['completions', 'redemptions', 'battles', 'ledger'] as const) {
    const docs = await subCol(fid, sub).where('memberId', '==', mid).get();
    for (const d of docs.docs) void writer.delete(d.ref);
  }
  for (const ref of await subCol(fid, 'mastery').listDocuments()) {
    if (ref.id.endsWith(`_${mid}`)) void writer.delete(ref);
  }
  const chores = await subCol(fid, 'chores').where('assignees', 'array-contains', mid).get();
  for (const d of chores.docs) void writer.update(d.ref, { assignees: FieldValue.arrayRemove(mid) });
  const goals = await subCol(fid, 'familyGoals').where('memberIds', 'array-contains', mid).get();
  for (const d of goals.docs) {
    const others = (d.get('memberIds') as unknown[] | undefined ?? []).filter((x) => x !== mid);
    if (others.length > 0) {
      void writer.update(d.ref, { memberIds: FieldValue.arrayRemove(mid) });
    } else {
      // A goal that was only for this member goes too.
      void writer.delete(d.ref);
      void writer.delete(subDoc(fid, 'goalBars', d.id));
    }
  }
  for (const sub of ['heroes', 'maps', 'eventProgress'] as const) void writer.delete(subDoc(fid, sub, mid));
  void writer.delete(memberRef);
  await writer.close();
}

/**
 * removeKid { memberId, confirm } -> { ok } (Dec 21, 2026). A grown-up removes a kid and everything
 * that is only theirs: profile, hero, map, event progress, mastery, quests done, reward requests,
 * battles and ledger lines. Chores and family goals stay; the kid is just taken off them. Cannot be
 * undone, so the grown-up types the kid's nickname to confirm. Parent phones only.
 */
export const removeKid = onCall({ region: REGION }, async (req) => {
  const caller = requireParent(req);
  const input = parseRemoveKid(req.data);
  const fid = caller.fid;
  const memberRef = subDoc(fid, 'members', input.memberId);
  const snap = await memberRef.get();
  if (!snap.exists) throw new HttpsError('not-found', 'kid not found', { reason: 'no-member' });
  const m = parseMember(asData(snap.data()));
  if (m.role !== 'kid') throw new HttpsError('failed-precondition', 'member is not a kid', { reason: 'not-a-kid' });
  if (!confirmMatches(input.confirm, m.nickname)) {
    throw new HttpsError('failed-precondition', "type the kid's name to confirm", { reason: 'confirm-mismatch' });
  }

  await deleteMemberData(fid, input.memberId);

  await syncRaidNow(fid);
  await touchFamily(fid);
  return { ok: true };
});

/** createGrownUpInvite {} -> { code, expiresAt } : a one-time code that makes another grown-up a parent (Dec 21, 2026). */
export const createGrownUpInvite = onCall({ region: REGION }, async (req) => {
  const caller = requireParent(req);
  await loadFamily(caller.fid);
  const expiresAt = Date.now() + GROWN_UP_INVITE_TTL_MS;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = newPairingCode();
    try {
      await db().collection('pairingCodes').doc(code).create({
        fid: caller.fid,
        kind: 'grown-up',
        createdBy: caller.uid,
        createdAt: FieldValue.serverTimestamp(),
        expiresAt: Timestamp.fromMillis(expiresAt),
        usedBy: null,
      });
      await touchFamily(caller.fid);
      return { code, expiresAt };
    } catch (err) {
      if (!isAlreadyExists(err)) throw err;
    }
  }
  throw new HttpsError('resource-exhausted', 'could not create an invite code, try again');
});

/**
 * redeemGrownUpInvite { code, nickname } -> { fid, familyName, refreshToken: true }. The caller signed in
 * with their own Google, Apple or email account and has no family yet; they join as a parent with the
 * same rights as the grown-up who invited them. The family PIN stays the same.
 */
export const redeemGrownUpInvite = onCall({ region: REGION }, async (req) => {
  const caller = requireSignedIn(req);
  if (signInProvider(caller.token) === 'anonymous') {
    throw new HttpsError('permission-denied', 'grown-ups sign in with Google, Apple or email first', { reason: 'parent-sign-in-required' });
  }
  const input = parseRedeemGrownUpInvite(req.data);
  const user = await adminAuth().getUser(caller.uid);
  const existing = parseClaims(user.customClaims ?? {});
  if (existing) {
    const snap = await familyRef(existing.fid).get();
    if (snap.exists) throw new HttpsError('failed-precondition', 'you already belong to a family', { reason: 'already-in-family', fid: existing.fid });
  }

  const result = await db().runTransaction(async (tx) => {
    const codeRef = db().collection('pairingCodes').doc(input.code);
    const snap = await tx.get(codeRef);
    if (!snap.exists) throw new HttpsError('not-found', 'invite code not found', { reason: 'bad-code' });
    const d = asData(snap.data());
    if (d['kind'] !== 'grown-up') throw new HttpsError('not-found', 'invite code not found', { reason: 'bad-code' });
    const fid = str(d['fid']);
    if ((millis(d['expiresAt']) ?? 0) <= Date.now()) throw new HttpsError('failed-precondition', 'invite code expired', { reason: 'code-expired' });
    const usedBy = d['usedBy'];
    if (typeof usedBy === 'string' && usedBy !== caller.uid) throw new HttpsError('failed-precondition', 'invite code already used', { reason: 'code-used' });
    const famSnap = await tx.get(familyRef(fid));
    if (!famSnap.exists) throw new HttpsError('not-found', 'family not found', { reason: 'no-family' });
    tx.update(codeRef, { usedBy: caller.uid, usedAt: FieldValue.serverTimestamp() });
    tx.update(familyRef(fid), { parentUids: FieldValue.arrayUnion(caller.uid) });
    tx.set(subDoc(fid, 'members', caller.uid), { role: 'parent', nickname: input.nickname, createdAt: FieldValue.serverTimestamp() });
    return { fid, familyName: parseFamily(asData(famSnap.data())).name };
  });
  await adminAuth().setCustomUserClaims(caller.uid, { fid: result.fid, role: 'parent', mid: caller.uid });
  await touchFamily(result.fid);
  return { ...result, refreshToken: true };
});

/**
 * removeGrownUp { memberId, confirm } -> { ok } (Dec 21, 2026). A grown-up takes another grown-up out of
 * the family: their parent access ends (claims cleared, sign-ins revoked; a token already issued lasts up to an hour) and their hero, if
 * they made one, is deleted like a removed kid's. Nobody can remove themselves, so a family always
 * keeps at least one grown-up. The grown-up types the other's nickname to confirm.
 */
export const removeGrownUp = onCall({ region: REGION }, async (req) => {
  const caller = requireParent(req);
  const input = parseRemoveKid(req.data);
  const fid = caller.fid;
  if (input.memberId === caller.uid) {
    throw new HttpsError('failed-precondition', 'you cannot remove yourself', { reason: 'self' });
  }
  const snap = await subDoc(fid, 'members', input.memberId).get();
  if (!snap.exists) throw new HttpsError('not-found', 'grown-up not found', { reason: 'no-member' });
  const m = parseMember(asData(snap.data()));
  if (m.role !== 'parent') throw new HttpsError('failed-precondition', 'member is not a grown-up', { reason: 'not-a-parent' });
  if (!confirmMatches(input.confirm, m.nickname)) {
    throw new HttpsError('failed-precondition', "type the grown-up's name to confirm", { reason: 'confirm-mismatch' });
  }

  await familyRef(fid).update({ parentUids: FieldValue.arrayRemove(input.memberId) });
  await deleteMemberData(fid, input.memberId);
  try {
    const user = await adminAuth().getUser(input.memberId);
    const claims = parseClaims(user.customClaims ?? {});
    if (claims?.fid === fid) {
      await adminAuth().setCustomUserClaims(input.memberId, null);
      await adminAuth().revokeRefreshTokens(input.memberId);
    }
  } catch (err) {
    if (!(typeof err === 'object' && err !== null && 'code' in err && err.code === 'auth/user-not-found')) throw err;
  }
  await syncRaidNow(fid);
  await touchFamily(fid);
  return { ok: true };
});
