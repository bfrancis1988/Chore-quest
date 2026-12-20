// Client writes the security rules allow. Everything that changes currency goes through
// Cloud Functions (api.ts); nothing here touches heroes, ledger, raids, battles or redemptions.

import type { AgeBand, ChoreSchedule, Difficulty, Weekday } from '@chore-legends/engine';
import {
  deleteDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  doc,
  addDoc,
} from '@react-native-firebase/firestore';

import { completionId } from './completion';
import { db, raw } from './firebase';
import type { RewardKind } from './models';

// ---------- completions (kids / devices: create pending, or redo a rejected one) ----------

/** "I did it!": creates the pending completion doc with the deterministic id. */
export async function submitCompletion(fid: string, choreId: string, memberId: string, period: string): Promise<string> {
  const id = completionId(choreId, memberId, period);
  await setDoc(raw.completion(fid, id), {
    choreId,
    memberId,
    period,
    status: 'pending',
    submittedAt: serverTimestamp(),
  });
  return id;
}

// ---------- chores (parents) ----------

export interface ChoreInput {
  readonly title: string;
  readonly icon: string;
  readonly difficulty: Difficulty;
  readonly assignees: readonly string[];
  readonly schedule: ChoreSchedule;
  readonly autoApprove: boolean;
}

function choreData(c: ChoreInput) {
  const schedule: { type: ChoreSchedule['type']; days?: Weekday[] } = { type: c.schedule.type };
  if (c.schedule.days && c.schedule.days.length > 0) schedule.days = [...c.schedule.days];
  return {
    title: c.title.trim(),
    icon: c.icon,
    difficulty: c.difficulty,
    assignees: [...c.assignees],
    schedule,
    autoApprove: c.autoApprove,
  };
}

export async function addChore(fid: string, chore: ChoreInput): Promise<void> {
  await addDoc(raw.chores(fid), { ...choreData(chore), active: true, createdAt: serverTimestamp() });
}

/** Adds several chores at once (starter packs). */
export async function addChores(fid: string, chores: readonly ChoreInput[]): Promise<void> {
  const batch = writeBatch(db());
  for (const c of chores) {
    batch.set(doc(raw.chores(fid)), { ...choreData(c), active: true, createdAt: serverTimestamp() });
  }
  await batch.commit();
}

export async function updateChore(fid: string, cid: string, chore: ChoreInput): Promise<void> {
  await updateDoc(raw.chore(fid, cid), choreData(chore));
}

export async function setChoreActive(fid: string, cid: string, active: boolean): Promise<void> {
  await updateDoc(raw.chore(fid, cid), { active });
}

export async function deleteChore(fid: string, cid: string): Promise<void> {
  await deleteDoc(raw.chore(fid, cid));
}

// ---------- rewards (parents) ----------

export interface RewardInput {
  readonly title: string;
  readonly icon: string;
  readonly starCost: number;
  readonly kind: RewardKind;
  readonly minutes?: number;
  readonly cents?: number;
}

export async function addReward(fid: string, r: RewardInput): Promise<void> {
  const data: Record<string, unknown> = {
    title: r.title.trim(),
    icon: r.icon,
    starCost: Math.max(1, Math.round(r.starCost)),
    kind: r.kind,
    active: true,
    // Firestore rules require createdAt == request.time on create (was missing: permission-denied).
    createdAt: serverTimestamp(),
  };
  if (r.kind === 'screenTime' && r.minutes !== undefined) data.minutes = Math.round(r.minutes);
  if (r.kind === 'allowance' && r.cents !== undefined) data.cents = Math.round(r.cents);
  await addDoc(raw.rewards(fid), data);
}

export async function setRewardActive(fid: string, rid: string, active: boolean): Promise<void> {
  await updateDoc(raw.reward(fid, rid), { active });
}

// ---------- kid profile fields (parents) ----------

export interface KidProfilePatch {
  readonly nickname?: string;
  readonly ageBand?: AgeBand;
  readonly weeklyTarget?: number;
  readonly restDays?: readonly Weekday[];
}

export async function updateKidProfile(fid: string, mid: string, patch: KidProfilePatch): Promise<void> {
  const data: Record<string, unknown> = {};
  if (patch.nickname !== undefined) data.nickname = patch.nickname.trim();
  if (patch.ageBand !== undefined) data.ageBand = patch.ageBand;
  if (patch.weeklyTarget !== undefined) data.weeklyTarget = Math.max(1, Math.round(patch.weeklyTarget));
  if (patch.restDays !== undefined) data.restDays = [...patch.restDays].sort((a, b) => a - b);
  await updateDoc(raw.member(fid, mid), data);
}

// ---------- family (parents: name/settings except PIN) ----------

export async function updateFamilyName(fid: string, name: string): Promise<void> {
  await updateDoc(raw.family(fid), { name: name.trim() });
}
