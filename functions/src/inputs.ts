// Input parsers for every callable. Pure: request.data (unknown) -> typed input, or HttpsError('invalid-argument').
import {
  BATTLE_ACTIONS,
  GEAR_SLOTS,
  MAX_BATTLE_ACTIONS,
  PLAYABLE_CLASSES,
  isItemTier,
  isValidTimeZone,
  type AgeBand,
  type BattleAction,
  type Gender,
  type GearSlot,
  type ItemTier,
  type PlayableHeroClass,
  GOAL_COUNTS,
  GOAL_LIMITS,
  validateGoalSettings,
  type Difficulty,
  type FamilyGoalSettings,
} from '@chore-legends/engine';
import {
  FAMILY_NAME_OPTS,
  ID_OPTS,
  NICKNAME_OPTS,
  PIN_OPTS,
  asObject,
  invalid,
  optBool,
  optEnum,
  optInt,
  optIntArray,
  optString,
  reqEnum,
  reqEnumArray,
  reqInt,
  reqString,
  reqStringArray,
} from './validate';

export const GENDERS: readonly Gender[] = ['boy', 'girl'];
export const AGE_BANDS: readonly AgeBand[] = ['5-6', '7-9', '10-12'];
export const MAX_WEEKLY_TARGET = 100;
/** Most ids one decideCompletions call may carry. */
export const MAX_DECIDE_IDS = 50;

export interface CreateFamilyInput {
  readonly familyName: string;
  readonly parentNickname: string;
  readonly pin: string;
  readonly timeZone: string;
}

export function parseCreateFamily(data: unknown): CreateFamilyInput {
  const o = asObject(data);
  const timeZone = reqString(o, 'timeZone', { min: 1, max: 64 });
  if (!isValidTimeZone(timeZone)) invalid('timeZone must be a valid IANA time zone');
  return {
    familyName: reqString(o, 'familyName', FAMILY_NAME_OPTS),
    parentNickname: reqString(o, 'parentNickname', NICKNAME_OPTS),
    pin: reqString(o, 'pin', PIN_OPTS),
    timeZone,
  };
}

export interface AddKidInput {
  readonly nickname: string;
  readonly heroClass: PlayableHeroClass;
  readonly gender: Gender;
  readonly ageBand: AgeBand;
}

export function parseAddKid(data: unknown): AddKidInput {
  const o = asObject(data);
  return {
    nickname: reqString(o, 'nickname', NICKNAME_OPTS),
    heroClass: reqEnum(o, 'heroClass', PLAYABLE_CLASSES),
    gender: reqEnum(o, 'gender', GENDERS),
    ageBand: reqEnum(o, 'ageBand', AGE_BANDS),
  };
}

export interface MakeGrownUpHeroInput {
  readonly heroClass: PlayableHeroClass;
  readonly gender: Gender;
}

/** makeGrownUpHero { heroClass, gender } (a grown-up picks a hero for themselves). */
export function parseMakeGrownUpHero(data: unknown): MakeGrownUpHeroInput {
  const o = asObject(data);
  return { heroClass: reqEnum(o, 'heroClass', PLAYABLE_CLASSES), gender: reqEnum(o, 'gender', GENDERS) };
}

export interface UpdateKidInput {
  readonly memberId: string;
  readonly nickname?: string;
  readonly heroClass?: PlayableHeroClass;
  readonly gender?: Gender;
  readonly ageBand?: AgeBand;
  /** null resets to the age-band default. */
  readonly weeklyTarget?: number | null;
  readonly restDays?: number[];
}

export function parseUpdateKid(data: unknown): UpdateKidInput {
  const o = asObject(data);
  const memberId = reqString(o, 'memberId', ID_OPTS);
  const nickname = optString(o, 'nickname', NICKNAME_OPTS);
  const heroClass = optEnum(o, 'heroClass', PLAYABLE_CLASSES);
  const gender = optEnum(o, 'gender', GENDERS);
  const ageBand = optEnum(o, 'ageBand', AGE_BANDS);
  const weeklyTarget = o['weeklyTarget'] === null ? null : optInt(o, 'weeklyTarget', { min: 1, max: MAX_WEEKLY_TARGET });
  const restDays = optIntArray(o, 'restDays', { max: 7, item: { min: 0, max: 6 }, unique: true });
  const out: UpdateKidInput = {
    memberId,
    ...(nickname !== undefined ? { nickname } : {}),
    ...(heroClass !== undefined ? { heroClass } : {}),
    ...(gender !== undefined ? { gender } : {}),
    ...(ageBand !== undefined ? { ageBand } : {}),
    ...(weeklyTarget !== undefined ? { weeklyTarget } : {}),
    ...(restDays !== undefined ? { restDays: [...restDays].sort((a, b) => a - b) } : {}),
  };
  if (Object.keys(out).length === 1) invalid('nothing to update');
  return out;
}

export interface CodeInput {
  readonly code: string;
}

/** Pairing code alphabet: no 0/O/1/I/L to keep codes easy to read aloud. */
export const PAIRING_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const PAIRING_CODE_LENGTH = 6;
const PAIRING_PATTERN = new RegExp(`^[${PAIRING_ALPHABET}]{${PAIRING_CODE_LENGTH}}$`);

export function parseRedeemPairingCode(data: unknown): CodeInput {
  const o = asObject(data);
  const raw = reqString(o, 'code', { min: PAIRING_CODE_LENGTH, max: PAIRING_CODE_LENGTH + 4 });
  const code = raw.replace(/[\s-]/g, '').toUpperCase();
  if (!PAIRING_PATTERN.test(code)) invalid('code has an invalid format');
  return { code };
}

export interface GrownUpInviteInput {
  readonly code: string;
  readonly nickname: string;
}

/** redeemGrownUpInvite { code, nickname }: same code format as device pairing. */
export function parseRedeemGrownUpInvite(data: unknown): GrownUpInviteInput {
  const o = asObject(data);
  const { code } = parseRedeemPairingCode({ code: o['code'] });
  return { code, nickname: reqString(o, 'nickname', NICKNAME_OPTS) };
}

export interface PinInput {
  readonly pin: string;
}

export function parseVerifyPin(data: unknown): PinInput {
  return { pin: reqString(asObject(data), 'pin', PIN_OPTS) };
}

export type CompletionDecision = 'approve' | 'reject';

export interface DecideCompletionsInput {
  readonly ids: string[];
  readonly decision: CompletionDecision;
  readonly pin?: string;
}

export function parseDecideCompletions(data: unknown): DecideCompletionsInput {
  const o = asObject(data);
  const pin = optString(o, 'pin', PIN_OPTS);
  return {
    ids: reqStringArray(o, 'ids', { min: 1, max: MAX_DECIDE_IDS, item: { min: 1, max: 300, pattern: /^[A-Za-z0-9_-]+$/ }, unique: true }),
    decision: reqEnum(o, 'decision', ['approve', 'reject'] as const),
    ...(pin !== undefined ? { pin } : {}),
  };
}

export interface StartBattleInput {
  readonly memberId: string;
  /** Free-play monster (pre-3.0 apps). Ignored when the battle names a map stop. */
  readonly monsterId: string | null;
  /** 3.0 island map: the stop being fought; the server picks its monster. */
  readonly stop: { readonly island: string; readonly stop: string } | null;
  readonly patrol: boolean;
}

const SLUG_OPTS = { min: 1, max: 64, pattern: /^[a-z0-9-]+$/ };

export function parseStartBattle(data: unknown): StartBattleInput {
  const o = asObject(data);
  const island = optString(o, 'island', SLUG_OPTS);
  const stopId = optString(o, 'stop', SLUG_OPTS);
  const stop = island !== undefined && stopId !== undefined ? { island, stop: stopId } : null;
  return {
    memberId: reqString(o, 'memberId', ID_OPTS),
    monsterId: stop ? null : reqString(o, 'monsterId', SLUG_OPTS),
    stop,
    patrol: optBool(o, 'patrol') ?? false,
  };
}

export type MapActionInput =
  | { readonly memberId: string; readonly action: 'read'; readonly island: string; readonly stop: string }
  | { readonly memberId: string; readonly action: 'sail' };

export function parseMapAction(data: unknown): MapActionInput {
  const o = asObject(data);
  const memberId = reqString(o, 'memberId', ID_OPTS);
  const action = reqEnum(o, 'action', ['read', 'sail'] as const);
  if (action === 'sail') return { memberId, action };
  return { memberId, action, island: reqString(o, 'island', SLUG_OPTS), stop: reqString(o, 'stop', SLUG_OPTS) };
}

export interface FinishBattleInput {
  readonly battleId: string;
  readonly actions: BattleAction[];
}

export function parseFinishBattle(data: unknown): FinishBattleInput {
  const o = asObject(data);
  return {
    battleId: reqString(o, 'battleId', ID_OPTS),
    actions: reqEnumArray(o, 'actions', BATTLE_ACTIONS, { min: 0, max: MAX_BATTLE_ACTIONS }),
  };
}

export const GEAR_ACTIONS = ['buy', 'equip', 'combine', 'levelUp', 'salvage'] as const;
export type GearActionKind = (typeof GEAR_ACTIONS)[number];

/** gearAction { memberId, action, slot, tier?, count? }. tier is required for equip, combine and salvage. */
export interface GearActionInput {
  readonly memberId: string;
  readonly action: GearActionKind;
  readonly slot: GearSlot;
  readonly tier: ItemTier | null;
  readonly count: number;
}

export function parseGearAction(data: unknown): GearActionInput {
  const o = asObject(data);
  const action = reqEnum(o, 'action', GEAR_ACTIONS);
  const needsTier = action === 'equip' || action === 'combine' || action === 'salvage';
  const tierRaw = needsTier ? reqInt(o, 'tier', { min: 1, max: 5 }) : null;
  const tier: ItemTier | null = tierRaw === null ? null : isItemTier(tierRaw) ? tierRaw : null;
  const count = action === 'salvage' ? reqInt(o, 'count', { min: 1, max: 99 }) : 1;
  return {
    memberId: reqString(o, 'memberId', ID_OPTS),
    action,
    slot: reqEnum(o, 'slot', GEAR_SLOTS),
    tier,
    count,
  };
}

export interface RequestRewardInput {
  readonly memberId: string;
  readonly rewardId: string;
}

export function parseRequestReward(data: unknown): RequestRewardInput {
  const o = asObject(data);
  return { memberId: reqString(o, 'memberId', ID_OPTS), rewardId: reqString(o, 'rewardId', ID_OPTS) };
}

export type RedemptionDecision = 'grant' | 'decline';

export interface DecideRedemptionInput {
  readonly id: string;
  readonly decision: RedemptionDecision;
  readonly pin?: string;
}

export function parseDecideRedemption(data: unknown): DecideRedemptionInput {
  const o = asObject(data);
  const pin = optString(o, 'pin', PIN_OPTS);
  return {
    id: reqString(o, 'id', ID_OPTS),
    decision: reqEnum(o, 'decision', ['grant', 'decline'] as const),
    ...(pin !== undefined ? { pin } : {}),
  };
}

export interface SetPinInput {
  readonly oldPin: string;
  readonly newPin: string;
}

export function parseSetPin(data: unknown): SetPinInput {
  const o = asObject(data);
  return { oldPin: reqString(o, 'oldPin', PIN_OPTS), newPin: reqString(o, 'newPin', PIN_OPTS) };
}

export interface DeleteFamilyInput {
  readonly confirm: string;
}

export function parseDeleteFamily(data: unknown): DeleteFamilyInput {
  return { confirm: reqString(asObject(data), 'confirm', { min: 1, max: 100 }) };
}

export interface RemoveKidInput {
  readonly memberId: string;
  /** The kid's nickname, typed to confirm (case and surrounding spaces ignored). */
  readonly confirm: string;
}

export function parseRemoveKid(data: unknown): RemoveKidInput {
  const o = asObject(data);
  return { memberId: reqString(o, 'memberId', ID_OPTS), confirm: reqString(o, 'confirm', { min: 1, max: 100 }) };
}

/** deleteFamily confirmation: the family name, ignoring case and surrounding spaces. */
export function confirmMatches(confirm: string, familyName: string): boolean {
  return confirm.trim().toLocaleLowerCase('en-US') === familyName.trim().toLocaleLowerCase('en-US');
}

// ---------- family goals (parent or PIN) ----------

const GOAL_ID_OPTS = ID_OPTS;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export interface GoalRefInput {
  readonly goalId: string;
  readonly pin?: string;
}

export interface SaveFamilyGoalInput {
  /** Omit to create a new goal. */
  readonly goalId?: string;
  readonly settings: FamilyGoalSettings;
  readonly pin?: string;
}

export function parseSaveFamilyGoal(data: unknown): SaveFamilyGoalInput {
  const o = asObject(data);
  const pin = optString(o, 'pin', PIN_OPTS);
  const goalId = optString(o, 'goalId', GOAL_ID_OPTS);
  const counts = reqEnum(o, 'counts', GOAL_COUNTS);
  const choreId = optString(o, 'choreId', ID_OPTS) ?? null;
  const endsOn = optString(o, 'endsOn', { min: 10, max: 10, pattern: DAY_PATTERN }) ?? null;
  const settings: FamilyGoalSettings = {
    title: reqString(o, 'title', { min: 1, max: GOAL_LIMITS.title }),
    note: optString(o, 'note', { min: 0, max: GOAL_LIMITS.note }) ?? '',
    memberIds: reqStringArray(o, 'memberIds', { min: 1, max: GOAL_LIMITS.kids, item: ID_OPTS, unique: true }),
    counts,
    minDifficulty: (optInt(o, 'minDifficulty', { min: 1, max: 5 }) ?? 1) as Difficulty,
    choreId,
    daysMode: optEnum(o, 'daysMode', ['total', 'streak'] as const) ?? 'total',
    missRule: optEnum(o, 'missRule', ['reset', 'forgiveOne'] as const) ?? 'reset',
    target: reqInt(o, 'target', { min: 1, max: GOAL_LIMITS.target }),
    endsOn,
    showKid: optBool(o, 'showKid') ?? false,
  };
  const errors = validateGoalSettings(settings);
  if (errors.length > 0) invalid(errors.join('; '));
  return { ...(goalId !== undefined ? { goalId } : {}), settings, ...(pin !== undefined ? { pin } : {}) };
}

export function parseGoalRef(data: unknown): GoalRefInput {
  const o = asObject(data);
  const pin = optString(o, 'pin', PIN_OPTS);
  return { goalId: reqString(o, 'goalId', GOAL_ID_OPTS), ...(pin !== undefined ? { pin } : {}) };
}

export interface AdjustFamilyGoalInput extends GoalRefInput {
  readonly delta: number;
}

export function parseAdjustFamilyGoal(data: unknown): AdjustFamilyGoalInput {
  const o = asObject(data);
  const delta = reqInt(o, 'delta', { min: -GOAL_LIMITS.adjust, max: GOAL_LIMITS.adjust });
  if (delta === 0) invalid('delta must not be 0');
  return { ...parseGoalRef(data), delta };
}

export interface SetGoalGivenInput extends GoalRefInput {
  readonly given: boolean;
}

export function parseSetGoalGiven(data: unknown): SetGoalGivenInput {
  const o = asObject(data);
  const given = optBool(o, 'given');
  if (given === undefined) invalid('given is required');
  return { ...parseGoalRef(data), given };
}

export function parsePinOnly(data: unknown): { readonly pin?: string } {
  const o = asObject(data ?? {});
  const pin = optString(o, 'pin', PIN_OPTS);
  return pin !== undefined ? { pin } : {};
}
