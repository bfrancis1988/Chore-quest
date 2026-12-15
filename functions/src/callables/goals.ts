// Family goals: parent-made long-term goals with their own text, seen only by parents.
// saveFamilyGoal, adjustFamilyGoal, setFamilyGoalGiven, deleteFamilyGoal, listFamilyGoals.
// All take a parent, or a kid device unlocked with the parent PIN. Counting happens on chore
// approval (logic/goals.ts).
import {
  GOAL_LIMITS,
  adjustFamilyGoal as adjustGoal,
  editFamilyGoal,
  localDayId,
  newFamilyGoal,
  parseFamilyGoal,
  setGoalGiven,
  type FamilyGoal,
} from '@chore-legends/engine';
import { HttpsError, onCall } from 'firebase-functions/https';
import { REGION, db } from '../admin';
import { requireFamily } from '../claims';
import { parseAdjustFamilyGoal, parseGoalRef, parsePinOnly, parseSaveFamilyGoal, parseSetGoalGiven } from '../inputs';
import { writeGoalTx } from '../logic/goals';
import { asData, parseChore, parseMember } from '../model';
import { requireParentOrPin } from '../pinStore';
import { familyTimeZone, loadFamily, subCol, subDoc, touchFamily } from '../store';

async function today(fid: string): Promise<string> {
  return localDayId(Date.now(), familyTimeZone(await loadFamily(fid)));
}

/** saveFamilyGoal { goalId?, title, note, memberIds, counts, minDifficulty, choreId, daysMode, missRule, target, endsOn, showKid } -> { goalId } */
export const saveFamilyGoal = onCall({ region: REGION }, async (req) => {
  const caller = requireFamily(req);
  const input = parseSaveFamilyGoal(req.data);
  await requireParentOrPin(caller, input.pin);
  const fid = caller.fid;
  const day = await today(fid);
  const s = input.settings;
  const ref = input.goalId ? subDoc(fid, 'familyGoals', input.goalId) : subCol(fid, 'familyGoals').doc();
  await db().runTransaction(async (tx) => {
    const memberSnaps = await tx.getAll(...s.memberIds.map((m) => subDoc(fid, 'members', m)));
    for (const snap of memberSnaps) {
      if (!snap.exists || parseMember(asData(snap.data())).role !== 'kid') {
        throw new HttpsError('invalid-argument', 'pick kids from this family', { reason: 'bad-kid' });
      }
    }
    if (s.choreId && (s.counts === 'choreDays' || s.counts === 'choreTimes')) {
      const c = await tx.get(subDoc(fid, 'chores', s.choreId));
      if (!c.exists || !parseChore(asData(c.data()))) throw new HttpsError('invalid-argument', 'pick a chore from this family', { reason: 'bad-chore' });
    }
    let goal: FamilyGoal;
    if (input.goalId) {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new HttpsError('not-found', 'goal not found', { reason: 'no-goal' });
      goal = editFamilyGoal(parseFamilyGoal(snap.data()), s, day, Date.now());
    } else {
      const open = await tx.get(subCol(fid, 'familyGoals').where('status', 'in', ['active', 'reached']));
      if (open.size >= GOAL_LIMITS.active) {
        throw new HttpsError('resource-exhausted', `a family can have ${GOAL_LIMITS.active} goals going at once`, { reason: 'too-many-goals' });
      }
      goal = newFamilyGoal(s, day);
    }
    writeGoalTx(tx, fid, ref.id, goal, !input.goalId);
  });
  await touchFamily(fid);
  return { goalId: ref.id };
});

async function updateGoal(fid: string, goalId: string, change: (g: FamilyGoal, day: string) => FamilyGoal): Promise<void> {
  const day = await today(fid);
  const ref = subDoc(fid, 'familyGoals', goalId);
  await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError('not-found', 'goal not found', { reason: 'no-goal' });
    writeGoalTx(tx, fid, goalId, change(parseFamilyGoal(snap.data()), day), false);
  });
}

/** adjustFamilyGoal { goalId, delta } -> { ok } : the parent adds to or takes away from the count. */
export const adjustFamilyGoal = onCall({ region: REGION }, async (req) => {
  const caller = requireFamily(req);
  const input = parseAdjustFamilyGoal(req.data);
  await requireParentOrPin(caller, input.pin);
  await updateGoal(caller.fid, input.goalId, (g, day) => adjustGoal(g, input.delta, day, Date.now()));
  return { ok: true };
});

/** setFamilyGoalGiven { goalId, given } -> { ok } : the real-world reward was handed over (or reopen). */
export const setFamilyGoalGiven = onCall({ region: REGION }, async (req) => {
  const caller = requireFamily(req);
  const input = parseSetGoalGiven(req.data);
  await requireParentOrPin(caller, input.pin);
  await updateGoal(caller.fid, input.goalId, (g) => setGoalGiven(g, input.given, Date.now()));
  return { ok: true };
});

/** deleteFamilyGoal { goalId } -> { ok } : removes the goal and its kid bar. */
export const deleteFamilyGoal = onCall({ region: REGION }, async (req) => {
  const caller = requireFamily(req);
  const input = parseGoalRef(req.data);
  await requireParentOrPin(caller, input.pin);
  const batch = db().batch();
  batch.delete(subDoc(caller.fid, 'familyGoals', input.goalId));
  batch.delete(subDoc(caller.fid, 'goalBars', input.goalId));
  await batch.commit();
  return { ok: true };
});

/** listFamilyGoals {} -> { goals: [{ id, ...goal }] } : for parents on a shared kid device (no direct read). */
export const listFamilyGoals = onCall({ region: REGION }, async (req) => {
  const caller = requireFamily(req);
  const input = parsePinOnly(req.data);
  await requireParentOrPin(caller, input.pin);
  const snap = await subCol(caller.fid, 'familyGoals').get();
  return { goals: snap.docs.map((d) => ({ id: d.id, ...parseFamilyGoal(d.data()) })) };
});
