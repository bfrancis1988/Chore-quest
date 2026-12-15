// Family goals on the server: count approved chores toward the kid's active goals, and keep each
// goal's kid bar (numbers only) in step with the goal.
import {
  applyGoalApproval,
  goalBar,
  parseFamilyGoal,
  type ChoreSchedule,
  type FamilyGoal,
  type GoalApproval,
  type Weekday,
} from '@chore-legends/engine';
import { FieldValue, type Transaction } from 'firebase-admin/firestore';
import { asData, parseMember } from '../model';
import { subCol, subDoc } from '../store';

/** Save a goal and its kid bar: the bar exists only while the parent shows it to kids. */
export function writeGoalTx(tx: Transaction, fid: string, goalId: string, goal: FamilyGoal, create: boolean): void {
  tx.set(subDoc(fid, 'familyGoals', goalId), {
    ...goal,
    memberIds: [...goal.memberIds],
    days: [...goal.days],
    updatedAt: FieldValue.serverTimestamp(),
    ...(create ? { createdAt: FieldValue.serverTimestamp() } : {}),
  }, create ? {} : { merge: true });
  const barRef = subDoc(fid, 'goalBars', goalId);
  if (goal.showKid) tx.set(barRef, { ...goalBar(goal), updatedAt: FieldValue.serverTimestamp() });
  else tx.delete(barRef);
}

export interface GoalsRead {
  readonly goals: readonly { readonly id: string; readonly goal: FamilyGoal }[];
  /** Rest days of every kid in those goals. */
  readonly restDays: ReadonlyMap<string, readonly Weekday[]>;
}

/** The kid's active goals and their kids' rest days. Call before any transaction write. */
export async function readGoalsTx(tx: Transaction, fid: string, memberId: string): Promise<GoalsRead> {
  const snap = await tx.get(subCol(fid, 'familyGoals').where('memberIds', 'array-contains', memberId));
  const goals = snap.docs.map((d) => ({ id: d.id, goal: parseFamilyGoal(d.data()) })).filter((g) => g.goal.status === 'active');
  const kidIds = [...new Set(goals.flatMap((g) => g.goal.memberIds))];
  const restDays = new Map<string, readonly Weekday[]>();
  if (kidIds.length > 0) {
    const snaps = await tx.getAll(...kidIds.map((m) => subDoc(fid, 'members', m)));
    snaps.forEach((s, i) => {
      const m = s.exists ? parseMember(asData(s.data())) : null;
      restDays.set(kidIds[i] ?? '', m && m.role === 'kid' ? m.restDays : []);
    });
  }
  return { goals, restDays };
}

/** Goals changed by one approved chore (the chore's schedule matters for days-in-a-row goals). */
export function countGoals(read: GoalsRead, approval: GoalApproval, schedule: ChoreSchedule, today: string, nowMs: number): { readonly id: string; readonly goal: FamilyGoal }[] {
  const changed: { id: string; goal: FamilyGoal }[] = [];
  for (const { id, goal } of read.goals) {
    const rest = [...new Set(goal.memberIds.flatMap((m) => read.restDays.get(m) ?? []))];
    const next = applyGoalApproval(goal, approval, { schedule, restDays: rest, today }, nowMs);
    if (next) changed.push({ id, goal: next });
  }
  return changed;
}
