import { companionDamage, heroStats, type HeroStats } from './hero';
import { scaleMonster, type MonsterDef, type ScaledMonster } from './monsters';
import { mulberry32Step, normalizeSeed } from './random';
import type { HeroClass, HeroGear, PetStage } from './types';

export type BattleAction = 'strike' | 'skill' | 'companion';
export const BATTLE_ACTIONS: readonly BattleAction[] = ['strike', 'skill', 'companion'];

/** Max hero actions in one battle. If the monster still stands after this many, the battle is lost. */
export const MAX_BATTLE_ACTIONS = 30;
/** After a skill, the hero must take this many other actions before the skill is ready again. */
export const SKILL_COOLDOWN = 2;
/** Courage spent to start a battle (the daily Patrol is free). */
export const BATTLE_COURAGE_COST = 1;

/** What the server knows about the hero when a battle starts. Stats are derived from it. */
export interface HeroSnapshot {
  readonly level: number;
  readonly heroClass: HeroClass;
  readonly gear: HeroGear;
  readonly petStage: PetStage;
}

export type BattleStatus = 'open' | 'won' | 'lost';
export type BattleEndReason = 'monster-defeated' | 'hero-defeated' | 'out-of-actions';

export interface BattleLogEntry {
  /** Hero action number this entry belongs to (1-based). */
  readonly turn: number;
  readonly actor: 'hero' | 'monster';
  readonly move: BattleAction | 'attack';
  readonly damage: number;
  readonly crit: boolean;
  /** HP the hero got back from this move (healer skill). Absent when 0. */
  readonly heal?: number;
  readonly heroHp: number;
  readonly monsterHp: number;
}

/** Plain, JSON-serializable battle state. Never mutated: applyAction returns a new state. */
export interface BattleState {
  readonly seed: number;
  /** Current mulberry32 state. */
  readonly rng: number;
  readonly hero: HeroSnapshot;
  readonly heroStats: HeroStats;
  readonly heroHp: number;
  readonly monster: ScaledMonster;
  readonly monsterHp: number;
  /** Hero actions taken so far. */
  readonly turn: number;
  /** Hero actions still to wait before the skill is ready (0 = ready). */
  readonly skillCooldown: number;
  readonly companionUsed: boolean;
  readonly status: BattleStatus;
  readonly endReason: BattleEndReason | null;
  readonly log: readonly BattleLogEntry[];
}

export type BattleErrorCode = 'battle-over' | 'invalid-action' | 'skill-on-cooldown' | 'companion-unavailable' | 'too-many-actions';

export class BattleError extends Error {
  readonly code: BattleErrorCode;
  constructor(code: BattleErrorCode, message: string) {
    super(message);
    this.name = 'BattleError';
    this.code = code;
  }
}

export interface CreateBattleInput {
  readonly seed: number;
  readonly hero: HeroSnapshot;
  readonly monster: MonsterDef;
}

export function createBattle({ seed, hero, monster }: CreateBattleInput): BattleState {
  const s = normalizeSeed(seed);
  const stats = heroStats(hero.level, hero.heroClass, hero.gear);
  const scaled = scaleMonster(monster, hero.level);
  return {
    seed: s,
    rng: s,
    hero,
    heroStats: stats,
    heroHp: stats.maxHp,
    monster: scaled,
    monsterHp: scaled.maxHp,
    turn: 0,
    skillCooldown: 0,
    companionUsed: false,
    status: 'open',
    endReason: null,
    log: [],
  };
}

export function canUseSkill(state: BattleState): boolean {
  return state.status === 'open' && state.skillCooldown === 0;
}

export function canUseCompanion(state: BattleState): boolean {
  return state.status === 'open' && state.hero.petStage >= 1 && !state.companionUsed;
}

/** Actions the hero may take right now (empty when the battle is over). */
export function availableActions(state: BattleState): BattleAction[] {
  if (state.status !== 'open') return [];
  const out: BattleAction[] = ['strike'];
  if (canUseSkill(state)) out.push('skill');
  if (canUseCompanion(state)) out.push('companion');
  return out;
}

/**
 * The hero acts, then the monster attacks if it is still standing.
 * Throws BattleError for an action that is not allowed (battle over, skill cooling down, no companion).
 */
export function applyAction(state: BattleState, action: BattleAction): BattleState {
  if (state.status !== 'open') throw new BattleError('battle-over', `battle is already ${state.status}`);
  if (state.turn >= MAX_BATTLE_ACTIONS) throw new BattleError('too-many-actions', `max ${MAX_BATTLE_ACTIONS} actions`);
  if (action !== 'strike' && action !== 'skill' && action !== 'companion') {
    throw new BattleError('invalid-action', `unknown action ${String(action)}`);
  }
  if (action === 'skill' && !canUseSkill(state)) {
    throw new BattleError('skill-on-cooldown', `skill ready in ${state.skillCooldown} action(s)`);
  }
  if (action === 'companion' && !canUseCompanion(state)) {
    throw new BattleError('companion-unavailable', state.companionUsed ? 'companion already used this battle' : 'pet must be a hatchling (stage 1) or older');
  }

  const turn = state.turn + 1;
  const log: BattleLogEntry[] = [...state.log];
  let rng = state.rng;
  let monsterHp = state.monsterHp;
  let heroHp = state.heroHp;

  // Hero's move.
  let damage: number;
  let crit = false;
  if (action === 'companion') {
    damage = companionDamage(state.hero.petStage);
  } else {
    const power = action === 'skill' ? state.heroStats.skill : state.heroStats.attack;
    damage = Math.max(1, power - state.monster.defense);
    const roll = mulberry32Step(rng);
    rng = roll.state;
    crit = roll.value < state.heroStats.critChance;
    if (crit) damage *= 2;
  }
  monsterHp = Math.max(0, monsterHp - damage);
  // Healer: the skill also restores HP (capped at max). Older snapshots have no skillHeal.
  const healPower = action === 'skill' ? (state.heroStats.skillHeal ?? 0) : 0;
  const heal = Math.min(healPower, state.heroStats.maxHp - heroHp);
  if (heal > 0) heroHp += heal;
  log.push(heal > 0 ? { turn, actor: 'hero', move: action, damage, crit, heal, heroHp, monsterHp } : { turn, actor: 'hero', move: action, damage, crit, heroHp, monsterHp });

  const skillCooldown = action === 'skill' ? SKILL_COOLDOWN : Math.max(0, state.skillCooldown - 1);
  const companionUsed = state.companionUsed || action === 'companion';

  let status: BattleStatus = 'open';
  let endReason: BattleEndReason | null = null;
  if (monsterHp <= 0) {
    status = 'won';
    endReason = 'monster-defeated';
  } else {
    // Monster's move.
    const hit = Math.max(1, state.monster.attack - state.heroStats.defense);
    heroHp = Math.max(0, heroHp - hit);
    log.push({ turn, actor: 'monster', move: 'attack', damage: hit, crit: false, heroHp, monsterHp });
    if (heroHp <= 0) {
      status = 'lost';
      endReason = 'hero-defeated';
    } else if (turn >= MAX_BATTLE_ACTIONS) {
      status = 'lost';
      endReason = 'out-of-actions';
    }
  }

  return { ...state, rng, heroHp, monsterHp, turn, skillCooldown, companionUsed, status, endReason, log };
}

export interface ReplayResult {
  readonly won: boolean;
  /** 'open' when the actions ran out before the battle ended (treat as not won). */
  readonly status: BattleStatus;
  /** Hero actions applied. */
  readonly turns: number;
  readonly log: readonly BattleLogEntry[];
  readonly state: BattleState;
}

/**
 * Re-run a battle from its seed and the client's action list. The server uses this to verify a result.
 * Throws BattleError if there are more than MAX_BATTLE_ACTIONS actions, an action is not allowed,
 * or actions continue after the battle ended.
 */
export function replayBattle(seed: number, hero: HeroSnapshot, monster: MonsterDef, actions: readonly BattleAction[]): ReplayResult {
  if (actions.length > MAX_BATTLE_ACTIONS) {
    throw new BattleError('too-many-actions', `got ${actions.length} actions, max ${MAX_BATTLE_ACTIONS}`);
  }
  let state = createBattle({ seed, hero, monster });
  for (const action of actions) state = applyAction(state, action);
  return { won: state.status === 'won', status: state.status, turns: state.turn, log: state.log, state };
}

/** Simple auto-play policy: skill when ready, then the companion once, otherwise strike. */
export function smartAction(state: BattleState): BattleAction {
  if (canUseSkill(state)) return 'skill';
  if (canUseCompanion(state)) return 'companion';
  return 'strike';
}

/** Play a battle to the end with a policy (default smartAction). Useful for tests, simulation and "auto battle". */
export function autoBattle(input: CreateBattleInput, policy: (state: BattleState) => BattleAction = smartAction): ReplayResult {
  let state = createBattle(input);
  const actions: BattleAction[] = [];
  while (state.status === 'open') {
    const a = policy(state);
    actions.push(a);
    state = applyAction(state, a);
  }
  return { won: state.status === 'won', status: state.status, turns: state.turn, log: state.log, state };
}

// ---------------------------------------------------------------------------
// Starting a battle: Courage or the daily Patrol
// ---------------------------------------------------------------------------

export type BattleStartCheck =
  | { readonly ok: true; readonly courageCost: 0 | 1; readonly usesPatrol: boolean }
  | { readonly ok: false; readonly reason: 'patrol-used-today' | 'not-enough-courage' };

/**
 * Can the kid start a battle? `today` and `lastPatrolDay` are local day ids ('YYYY-MM-DD', see localDayId).
 * A patrol is free once per local day; any other battle costs 1 Courage.
 */
export function checkBattleStart(
  hero: { readonly courage: number; readonly lastPatrolDay?: string | null },
  today: string,
  patrol: boolean,
): BattleStartCheck {
  if (patrol) {
    if (hero.lastPatrolDay === today) return { ok: false, reason: 'patrol-used-today' };
    return { ok: true, courageCost: 0, usesPatrol: true };
  }
  if (hero.courage < BATTLE_COURAGE_COST) return { ok: false, reason: 'not-enough-courage' };
  return { ok: true, courageCost: 1, usesPatrol: false };
}
