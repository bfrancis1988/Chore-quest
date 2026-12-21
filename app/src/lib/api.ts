// Typed wrappers for every callable Cloud Function in docs/CONTRACT.md ("Cloud Functions").
// Inputs follow the contract exactly. The contract does not define outputs; the output types
// below are what the app expects (see app/README.md "Callable outputs the app assumes").
// The app treats Firestore snapshots as the source of truth and reads outputs defensively.

import type {
  AgeBand,
  GoalCounts,
  GoalDaysMode,
  GoalMissRule,
  BattleAction,
  Gender,
  GearSlot,
  HeroGear,
  HeroSnapshot,
  ItemDrop,
  ItemTier,
  MapProgress,
  MonsterDef,
  PlayableHeroClass,
} from '@chore-legends/engine';
import { httpsCallable } from '@react-native-firebase/functions';

import { functionsInstance } from './firebase';

// ---------- inputs / outputs ----------

export interface RefreshHint {
  /** When true, custom claims changed: force-refresh the ID token. */
  readonly refreshToken?: boolean;
}

export interface CreateFamilyInput {
  readonly familyName: string;
  readonly parentNickname: string;
  readonly pin: string;
  readonly timeZone: string;
}
export interface CreateFamilyOutput extends RefreshHint {
  readonly fid: string;
  readonly mid?: string;
}

export interface AddKidInput {
  readonly nickname: string;
  readonly heroClass: PlayableHeroClass;
  readonly gender: Gender;
  readonly ageBand: AgeBand;
}
export interface AddKidOutput extends RefreshHint {
  readonly mid: string;
}

export interface UpdateKidInput {
  readonly memberId: string;
  readonly nickname?: string;
  readonly heroClass?: PlayableHeroClass;
  readonly gender?: Gender;
  readonly ageBand?: AgeBand;
  /** null resets to the age-band default. */
  readonly weeklyTarget?: number | null;
  readonly restDays?: readonly number[];
}

export interface RemoveKidInput {
  readonly memberId: string;
  /** The kid's nickname, typed to confirm. */
  readonly confirm: string;
}

export interface RedeemGrownUpInviteInput {
  readonly code: string;
  readonly nickname: string;
}

export interface MakeGrownUpHeroInput {
  readonly heroClass: PlayableHeroClass;
  readonly gender: Gender;
}
export interface MakeGrownUpHeroOutput {
  readonly memberId: string;
}

export interface CreatePairingCodeOutput {
  readonly code: string;
  /** Epoch ms or ISO string. */
  readonly expiresAt?: number | string;
}

export interface RedeemPairingCodeInput {
  readonly code: string;
}
export interface RedeemPairingCodeOutput extends RefreshHint {
  readonly fid: string;
}

export interface VerifyPinInput {
  readonly pin: string;
}
export interface VerifyPinOutput {
  readonly ok: boolean;
}

export type CompletionDecision = 'approve' | 'reject';
export interface DecideCompletionsInput {
  readonly ids: readonly string[];
  readonly decision: CompletionDecision;
  readonly pin?: string;
}
export interface DecideCompletionsOutput {
  readonly decided?: readonly string[];
}

/** A battle at an island-map stop (3.0), or free play against a monster. */
export type StartBattleInput =
  | { readonly memberId: string; readonly island: string; readonly stop: string; readonly patrol?: boolean }
  | { readonly memberId: string; readonly monsterId: string; readonly patrol?: boolean };
export interface StartBattleOutput {
  readonly battleId: string;
  readonly seed: number;
  readonly monster: MonsterDef;
  readonly hero: HeroSnapshot;
}

export interface FinishBattleInput {
  readonly battleId: string;
  readonly actions: readonly BattleAction[];
}
export interface FinishBattleOutput {
  readonly won: boolean;
  readonly rewards?: { readonly xp: number; readonly gold: number; readonly shards?: number };
  readonly drop?: ItemDrop | null;
  /** True the first time this map stop was won (bonus shards are included in rewards). */
  readonly firstClear?: boolean;
}

/** Island map moves: read a story stop (the arrival card) or set sail. */
export type MapActionInput =
  | { readonly memberId: string; readonly action: 'read'; readonly island: string; readonly stop: string }
  | { readonly memberId: string; readonly action: 'sail' };
export interface MapActionOutput {
  readonly map: MapProgress;
}

/** One gear change: buy a Common item, equip, combine 3 into 1, level up a slot, salvage spares. */
export type GearActionInput =
  | { readonly memberId: string; readonly action: 'buy' | 'levelUp'; readonly slot: GearSlot }
  | { readonly memberId: string; readonly action: 'equip' | 'combine'; readonly slot: GearSlot; readonly tier: ItemTier }
  | { readonly memberId: string; readonly action: 'salvage'; readonly slot: GearSlot; readonly tier: ItemTier; readonly count: number };
export interface GearActionOutput {
  readonly gear?: HeroGear;
  readonly gold?: number;
  readonly shards?: number;
}

export interface RequestRewardInput {
  readonly memberId: string;
  readonly rewardId: string;
}
export interface RequestRewardOutput {
  readonly redemptionId?: string;
}

/** The contract leaves the values open; redemption statuses are 'granted' | 'declined'. */
export type RedemptionDecision = 'grant' | 'decline';
export interface DecideRedemptionInput {
  readonly id: string;
  readonly decision: RedemptionDecision;
  readonly pin?: string;
}
export interface OkOutput {
  readonly ok?: boolean;
}

export interface SetPinInput {
  readonly oldPin: string;
  readonly newPin: string;
}

export interface ClaimLegacyOutput extends RefreshHint {
  readonly restored?: number;
}

export interface DeleteFamilyInput {
  /** Must equal the family name. */
  readonly confirm: string;
}

// ---------- family goals (parent or PIN) ----------

export interface SaveFamilyGoalInput {
  readonly goalId?: string;
  readonly title: string;
  readonly note: string;
  readonly memberIds: readonly string[];
  readonly counts: GoalCounts;
  readonly minDifficulty: number;
  readonly choreId: string | null;
  readonly daysMode: GoalDaysMode;
  readonly missRule: GoalMissRule;
  readonly target: number;
  readonly endsOn: string | null;
  readonly showKid: boolean;
  readonly pin?: string;
}
export interface GoalRefInput {
  readonly goalId: string;
  readonly pin?: string;
}
export interface ListFamilyGoalsOutput {
  readonly goals: readonly unknown[];
}

// ---------- plumbing ----------

type TokenRefresher = () => Promise<void>;
let refreshTokenHandler: TokenRefresher | null = null;

/** auth.ts registers this so responses with `refreshToken: true` apply new custom claims. */
export function setTokenRefresher(fn: TokenRefresher): void {
  refreshTokenHandler = fn;
}

function hasRefreshHint(data: unknown): boolean {
  return typeof data === 'object' && data !== null && (data as { refreshToken?: unknown }).refreshToken === true;
}

function callable<I, O>(name: string): (input: I) => Promise<O> {
  return async (input: I) => {
    const fn = httpsCallable<I, O>(functionsInstance(), name);
    const result = await fn(input);
    if (hasRefreshHint(result.data) && refreshTokenHandler) {
      await refreshTokenHandler();
    }
    return result.data;
  };
}

// ---------- callables (names match the contract) ----------

export const api = {
  createFamily: callable<CreateFamilyInput, CreateFamilyOutput>('createFamily'),
  addKid: callable<AddKidInput, AddKidOutput>('addKid'),
  makeGrownUpHero: callable<MakeGrownUpHeroInput, MakeGrownUpHeroOutput>('makeGrownUpHero'),
  updateKid: callable<UpdateKidInput, OkOutput>('updateKid'),
  removeKid: callable<RemoveKidInput, OkOutput>('removeKid'),
  /** Same input as removeKid: the other grown-up's member id and their typed nickname. */
  removeGrownUp: callable<RemoveKidInput, OkOutput>('removeGrownUp'),
  createGrownUpInvite: callable<Record<string, never>, CreatePairingCodeOutput>('createGrownUpInvite'),
  redeemGrownUpInvite: callable<RedeemGrownUpInviteInput, RedeemPairingCodeOutput>('redeemGrownUpInvite'),
  createPairingCode: callable<Record<string, never>, CreatePairingCodeOutput>('createPairingCode'),
  redeemPairingCode: callable<RedeemPairingCodeInput, RedeemPairingCodeOutput>('redeemPairingCode'),
  verifyPin: callable<VerifyPinInput, VerifyPinOutput>('verifyPin'),
  decideCompletions: callable<DecideCompletionsInput, DecideCompletionsOutput>('decideCompletions'),
  startBattle: callable<StartBattleInput, StartBattleOutput>('startBattle'),
  finishBattle: callable<FinishBattleInput, FinishBattleOutput>('finishBattle'),
  mapAction: callable<MapActionInput, MapActionOutput>('mapAction'),
  gearAction: callable<GearActionInput, GearActionOutput>('gearAction'),
  requestReward: callable<RequestRewardInput, RequestRewardOutput>('requestReward'),
  decideRedemption: callable<DecideRedemptionInput, OkOutput>('decideRedemption'),
  setPin: callable<SetPinInput, OkOutput>('setPin'),
  claimLegacy: callable<Record<string, never>, ClaimLegacyOutput>('claimLegacy'),
  deleteFamily: callable<DeleteFamilyInput, OkOutput>('deleteFamily'),
  saveFamilyGoal: callable<SaveFamilyGoalInput, { readonly goalId: string }>('saveFamilyGoal'),
  adjustFamilyGoal: callable<GoalRefInput & { readonly delta: number }, OkOutput>('adjustFamilyGoal'),
  setFamilyGoalGiven: callable<GoalRefInput & { readonly given: boolean }, OkOutput>('setFamilyGoalGiven'),
  deleteFamilyGoal: callable<GoalRefInput, OkOutput>('deleteFamilyGoal'),
  listFamilyGoals: callable<{ readonly pin?: string }, ListFamilyGoalsOutput>('listFamilyGoals'),
} as const;

export type Api = typeof api;

/** Normalizes createPairingCode's expiresAt (ms or ISO); defaults to 10 minutes from now. */
export function pairingExpiry(out: CreatePairingCodeOutput, now: number): number {
  const v = out.expiresAt;
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const ms = Date.parse(v);
    if (Number.isFinite(ms)) return ms;
  }
  return now + 10 * 60 * 1000;
}
