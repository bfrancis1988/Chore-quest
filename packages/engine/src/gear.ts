// Gear (3.0): 6 slots, 5 item tiers, combine 3 of a tier into 1 of the next, slot levels paid with
// Gold and Monster Shards, salvage spare items for shards. Items come from monster drops, the Gold
// shop (Common only) and chore treasure chests. All rules are pure; the server applies them.

import { mulberry32 } from './random';
import type { GearBag, GearPiece, GearSlot, GearTier, HeroGear, ItemTier } from './types';

export const GEAR_SLOTS: readonly GearSlot[] = ['helmet', 'weapon', 'shield', 'chest', 'boots', 'charm'];
export const ITEM_TIERS: readonly ItemTier[] = [1, 2, 3, 4, 5];
export const TIER_NAMES: Readonly<Record<GearTier, string>> = { 0: 'Starter', 1: 'Common', 2: 'Uncommon', 3: 'Rare', 4: 'Epic', 5: 'Legendary' };

/** Items of one tier needed to make one item of the next tier. */
export const COMBINE_COUNT = 3;
export const MAX_GEAR_LEVEL = 10;

/**
 * Bonus by tier (index 0 = starter) at slot level 1. Each level above 1 adds 10%.
 * weapon +attack, shield +defense, chest and helmet +health, boots +lucky-hit chance, charm +skill (fractions).
 */
export const GEAR_BONUSES = {
  helmet: [0, 6, 13, 22, 33, 46],
  weapon: [0, 3, 6, 10, 15, 21],
  shield: [0, 2, 4, 7, 10, 14],
  chest: [0, 12, 26, 44, 66, 92],
  boots: [0, 0.01, 0.02, 0.03, 0.04, 0.05],
  charm: [0, 0.03, 0.06, 0.08, 0.1, 0.12],
} as const satisfies Record<GearSlot, readonly [number, number, number, number, number, number]>;

export const LEVEL_BONUS_STEP = 0.1;

/** Gold price of one Common item in the shop. Only Common items are sold. */
export const SHOP_PRICE = 120;

/** Level-up cost from level L to L+1: Gold and Monster Shards. */
export const LEVEL_UP_COST = { goldPerLevel: 40, shardsPerLevel: 4 } as const;

/** Monster Shards from salvaging one item, by tier (index 0 unused). Matches the 3-to-1 combine value. */
export const SALVAGE_SHARDS: readonly [0, number, number, number, number, number] = [0, 2, 6, 18, 54, 162];

/** A treasure chest every this many approved chores: one Common item plus some shards. */
export const CHEST_EVERY = 5;
export const CHEST_SHARDS = 2;

/** Chance a regular monster drops an item on a win. Bosses always drop one. */
export const REGULAR_DROP_CHANCE = 0.3;
/** Island-map mini bosses drop a Common item this often. */
export const MINI_BOSS_DROP_CHANCE = 0.6;

export const STARTER_PIECE: GearPiece = { tier: 0, level: 1 };
export const STARTER_GEAR: HeroGear = {
  helmet: STARTER_PIECE,
  weapon: STARTER_PIECE,
  shield: STARTER_PIECE,
  chest: STARTER_PIECE,
  boots: STARTER_PIECE,
  charm: STARTER_PIECE,
};
const EMPTY: readonly [number, number, number, number, number] = [0, 0, 0, 0, 0];
export const EMPTY_BAG: GearBag = { helmet: EMPTY, weapon: EMPTY, shield: EMPTY, chest: EMPTY, boots: EMPTY, charm: EMPTY };

export function isGearSlot(v: unknown): v is GearSlot {
  return typeof v === 'string' && (GEAR_SLOTS as readonly string[]).includes(v);
}
export function isItemTier(v: unknown): v is ItemTier {
  return v === 1 || v === 2 || v === 3 || v === 4 || v === 5;
}
export function isGearTier(v: unknown): v is GearTier {
  return v === 0 || isItemTier(v);
}

/** Highest slot level a tier allows: Starter 1, Common 2, Uncommon 4, Rare 6, Epic 8, Legendary 10. */
export function levelCap(tier: GearTier): number {
  return tier === 0 ? 1 : Math.min(MAX_GEAR_LEVEL, 2 * tier);
}

/** The level that counts: the slot level, capped by the equipped tier. */
export function effectiveLevel(piece: GearPiece): number {
  return Math.max(1, Math.min(piece.level, levelCap(piece.tier)));
}

/** A piece's bonus (attack, defense or health points; or a fraction for boots and charm). */
export function gearBonus(slot: GearSlot, piece: GearPiece): number {
  const base = GEAR_BONUSES[slot][piece.tier];
  const mult = 1 + LEVEL_BONUS_STEP * (effectiveLevel(piece) - 1);
  const v = base * mult;
  return slot === 'boots' || slot === 'charm' ? Math.round(v * 1000) / 1000 : Math.round(v);
}

/** Throws RangeError for a malformed gear object (bad tier or level). */
export function assertGear(gear: HeroGear): void {
  for (const s of GEAR_SLOTS) {
    const p = gear[s];
    if (!p || !isGearTier(p.tier)) throw new RangeError(`gear.${s}.tier must be 0-5`);
    if (!Number.isInteger(p.level) || p.level < 1 || p.level > MAX_GEAR_LEVEL) throw new RangeError(`gear.${s}.level must be 1-${MAX_GEAR_LEVEL}`);
  }
}

// ---------------------------------------------------------------------------
// Bag helpers
// ---------------------------------------------------------------------------

export function bagCount(bag: GearBag, slot: GearSlot, tier: ItemTier): number {
  return bag[slot][tier - 1] ?? 0;
}

function withCount(bag: GearBag, slot: GearSlot, tier: ItemTier, delta: number): GearBag {
  const counts = [...bag[slot]] as [number, number, number, number, number];
  counts[tier - 1] = (counts[tier - 1] ?? 0) + delta;
  if (counts[tier - 1]! < 0) throw new RangeError('bag count below zero');
  return { ...bag, [slot]: counts };
}

/** Add one item to the bag. */
export function addToBag(bag: GearBag, slot: GearSlot, tier: ItemTier, count = 1): GearBag {
  return withCount(bag, slot, tier, count);
}

// ---------------------------------------------------------------------------
// Actions. Each returns the new state or a reason it can't happen.
// ---------------------------------------------------------------------------

export interface GearState {
  readonly gear: HeroGear;
  readonly bag: GearBag;
  readonly gold: number;
  readonly shards: number;
}

export type GearFailure =
  | 'not-enough-items'
  | 'max-tier'
  | 'not-enough-gold'
  | 'not-enough-shards'
  | 'level-capped'
  | 'max-level'
  | 'bad-count';

export type GearResult = { readonly ok: true; readonly state: GearState } | { readonly ok: false; readonly reason: GearFailure };

/** Combine 3 spare items of one slot and tier into 1 of the next tier. */
export function combineItems(s: GearState, slot: GearSlot, tier: ItemTier): GearResult {
  if (tier === 5) return { ok: false, reason: 'max-tier' };
  if (bagCount(s.bag, slot, tier) < COMBINE_COUNT) return { ok: false, reason: 'not-enough-items' };
  const next = (tier + 1) as ItemTier;
  return { ok: true, state: { ...s, bag: addToBag(withCount(s.bag, slot, tier, -COMBINE_COUNT), slot, next) } };
}

/** Equip a spare item. The item that was equipped goes back to the bag. The slot keeps its level. */
export function equipItem(s: GearState, slot: GearSlot, tier: ItemTier): GearResult {
  if (bagCount(s.bag, slot, tier) < 1) return { ok: false, reason: 'not-enough-items' };
  const old = s.gear[slot];
  let bag = withCount(s.bag, slot, tier, -1);
  if (isItemTier(old.tier)) bag = addToBag(bag, slot, old.tier);
  return { ok: true, state: { ...s, bag, gear: { ...s.gear, [slot]: { tier, level: old.level } } } };
}

export function levelUpCost(level: number): { readonly gold: number; readonly shards: number } {
  return { gold: LEVEL_UP_COST.goldPerLevel * level, shards: LEVEL_UP_COST.shardsPerLevel * level };
}

/** Raise a slot's level by 1, paying Gold and shards. Allowed up to the equipped tier's cap. */
export function levelUpSlot(s: GearState, slot: GearSlot): GearResult {
  const piece = s.gear[slot];
  if (piece.level >= MAX_GEAR_LEVEL) return { ok: false, reason: 'max-level' };
  if (piece.level >= levelCap(piece.tier)) return { ok: false, reason: 'level-capped' };
  const cost = levelUpCost(piece.level);
  if (s.gold < cost.gold) return { ok: false, reason: 'not-enough-gold' };
  if (s.shards < cost.shards) return { ok: false, reason: 'not-enough-shards' };
  return {
    ok: true,
    state: { ...s, gold: s.gold - cost.gold, shards: s.shards - cost.shards, gear: { ...s.gear, [slot]: { ...piece, level: piece.level + 1 } } },
  };
}

/** Break spare items into Monster Shards. */
export function salvageItems(s: GearState, slot: GearSlot, tier: ItemTier, count: number): GearResult {
  if (!Number.isInteger(count) || count < 1 || count > 99) return { ok: false, reason: 'bad-count' };
  if (bagCount(s.bag, slot, tier) < count) return { ok: false, reason: 'not-enough-items' };
  return { ok: true, state: { ...s, bag: withCount(s.bag, slot, tier, -count), shards: s.shards + SALVAGE_SHARDS[tier] * count } };
}

/** Buy one Common item for the slot with Gold (equipped at once if the slot had only starter gear). */
export function buyCommonItem(s: GearState, slot: GearSlot): GearResult {
  if (s.gold < SHOP_PRICE) return { ok: false, reason: 'not-enough-gold' };
  return { ok: true, state: receiveItem({ ...s, gold: s.gold - SHOP_PRICE }, { slot, tier: 1 }) };
}

/**
 * Receive an item (chest, drop or shop): it goes in the bag, and is equipped at once if it is a
 * higher tier than what the slot has, so kids who never open the gear page still get stronger.
 */
export function receiveItem(s: GearState, item: { readonly slot: GearSlot; readonly tier: ItemTier }): GearState {
  const withItem = { ...s, bag: addToBag(s.bag, item.slot, item.tier) };
  if (item.tier <= s.gear[item.slot].tier) return withItem;
  const r = equipItem(withItem, item.slot, item.tier);
  return r.ok ? r.state : withItem;
}

// ---------------------------------------------------------------------------
// Item sources (deterministic, so the server and tests agree)
// ---------------------------------------------------------------------------

export interface ItemDrop {
  readonly slot: GearSlot;
  readonly tier: ItemTier;
}

/** Boss drop tier by chapter (difficulty tier 1-5). */
export const BOSS_DROP_TIER: Readonly<Record<1 | 2 | 3 | 4 | 5, ItemTier>> = { 1: 1, 2: 1, 3: 2, 4: 2, 5: 3 };

/**
 * Item dropped by a won battle, from the battle seed: bosses always drop (tier by chapter), regular
 * monsters drop a Common item 30% of the time and mini bosses 60%. Losses drop nothing.
 */
export function battleDrop(
  seed: number,
  monster: { readonly boss: boolean; readonly miniBoss?: boolean; readonly tier: 1 | 2 | 3 | 4 | 5 },
  won: boolean,
): ItemDrop | null {
  if (!won) return null;
  const rng = mulberry32((seed ^ 0x5eed_d201) >>> 0);
  const roll = rng();
  const slot = GEAR_SLOTS[Math.floor(rng() * GEAR_SLOTS.length)] ?? 'weapon';
  if (monster.boss) return { slot, tier: BOSS_DROP_TIER[monster.tier] };
  return roll < (monster.miniBoss ? MINI_BOSS_DROP_CHANCE : REGULAR_DROP_CHANCE) ? { slot, tier: 1 } : null;
}

/** Small stable string hash (FNV-1a) for picking a chest's slot. */
function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export interface ChoreChest {
  readonly item: ItemDrop;
  readonly shards: number;
}

/**
 * Treasure chest earned by the chore that brings lifetime approved chores to `lifetimeChores`:
 * one Common item and some shards on every 5th chore, else null. The slot comes from the kid and
 * the count, so it is the same every time it is computed.
 */
export function choreChest(memberId: string, lifetimeChores: number): ChoreChest | null {
  if (!Number.isInteger(lifetimeChores) || lifetimeChores <= 0 || lifetimeChores % CHEST_EVERY !== 0) return null;
  const slot = GEAR_SLOTS[hashString(`${memberId}:${lifetimeChores}`) % GEAR_SLOTS.length] ?? 'weapon';
  return { item: { slot, tier: 1 }, shards: CHEST_SHARDS };
}

/** Gear slot for a chest identified by `key` (an event bonus, say): the same key always picks the same slot. */
export function chestSlot(key: string): GearSlot {
  return GEAR_SLOTS[hashString(key) % GEAR_SLOTS.length] ?? 'weapon';
}

// ---------------------------------------------------------------------------
// Reading saved data (Firestore). Tolerant: anything malformed becomes starter gear or an empty count.
// ---------------------------------------------------------------------------

function asRecord(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function parsePiece(v: unknown): GearPiece {
  // Pre-3.0 data stored a bare tier number (0-3).
  if (isGearTier(v)) return { tier: v, level: 1 };
  const o = asRecord(v);
  const tier = isGearTier(o['tier']) ? o['tier'] : 0;
  const lv = o['level'];
  const level = typeof lv === 'number' && Number.isInteger(lv) ? Math.min(MAX_GEAR_LEVEL, Math.max(1, lv)) : 1;
  return { tier, level };
}

/** Equipped gear from Firestore. Pre-3.0 slots map over: armor to chest, helm to helmet. */
export function parseHeroGear(raw: unknown): HeroGear {
  const o = asRecord(raw);
  const pick = (slot: GearSlot, legacy?: string): GearPiece => parsePiece(o[slot] ?? (legacy ? o[legacy] : undefined));
  return {
    helmet: pick('helmet', 'helm'),
    weapon: pick('weapon'),
    shield: pick('shield'),
    chest: pick('chest', 'armor'),
    boots: pick('boots'),
    charm: pick('charm'),
  };
}

/** Spare items from Firestore: per slot, an array of 5 non-negative whole counts. */
export function parseGearBag(raw: unknown): GearBag {
  const o = asRecord(raw);
  const counts = (v: unknown): readonly [number, number, number, number, number] => {
    const a = Array.isArray(v) ? v : [];
    const n = (i: number): number => {
      const x = a[i];
      return typeof x === 'number' && Number.isInteger(x) && x > 0 ? Math.min(x, 9999) : 0;
    };
    return [n(0), n(1), n(2), n(3), n(4)];
  };
  return {
    helmet: counts(o['helmet']),
    weapon: counts(o['weapon']),
    shield: counts(o['shield']),
    chest: counts(o['chest']),
    boots: counts(o['boots']),
    charm: counts(o['charm']),
  };
}

/** Plain objects for writing gear and bag back to Firestore. */
export function gearFields(gear: HeroGear): Record<GearSlot, { tier: GearTier; level: number }> {
  const out = {} as Record<GearSlot, { tier: GearTier; level: number }>;
  for (const s of GEAR_SLOTS) out[s] = { tier: gear[s].tier, level: gear[s].level };
  return out;
}
export function bagFields(bag: GearBag): Record<GearSlot, number[]> {
  const out = {} as Record<GearSlot, number[]>;
  for (const s of GEAR_SLOTS) out[s] = [...bag[s]];
  return out;
}
