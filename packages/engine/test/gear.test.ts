import { describe, expect, it } from 'vitest';
import {
  CHEST_EVERY,
  CHEST_SHARDS,
  COMBINE_COUNT,
  EMPTY_BAG,
  GEAR_SLOTS,
  SALVAGE_SHARDS,
  SHOP_PRICE,
  STARTER_GEAR,
  TIER_NAMES,
  addToBag,
  bagCount,
  battleDrop,
  buyCommonItem,
  choreChest,
  combineItems,
  effectiveLevel,
  equipItem,
  gearBonus,
  gearIcon,
  gearName,
  levelCap,
  levelUpCost,
  levelUpSlot,
  receiveItem,
  salvageItems,
  type GearState,
} from '../src';

const start: GearState = { gear: STARTER_GEAR, bag: EMPTY_BAG, gold: 0, shards: 0 };

describe('gear basics', () => {
  it('6 slots, 5 named tiers, names and icons for every slot and tier', () => {
    expect(GEAR_SLOTS).toEqual(['helmet', 'weapon', 'shield', 'chest', 'boots', 'charm']);
    expect(TIER_NAMES).toEqual({ 0: 'Starter', 1: 'Common', 2: 'Uncommon', 3: 'Rare', 4: 'Epic', 5: 'Legendary' });
    for (const slot of GEAR_SLOTS) {
      for (const tier of [0, 1, 2, 3, 4, 5] as const) {
        expect(gearName(slot, tier).length).toBeGreaterThan(2);
        expect(gearIcon(slot, tier).length).toBeGreaterThan(0);
      }
    }
  });

  it('level caps rise with tier and only capped levels count', () => {
    expect([0, 1, 2, 3, 4, 5].map((t) => levelCap(t as 0))).toEqual([1, 2, 4, 6, 8, 10]);
    expect(effectiveLevel({ tier: 1, level: 7 })).toBe(2);
    expect(gearBonus('weapon', { tier: 2, level: 4 })).toBe(Math.round(6 * 1.3));
    expect(gearBonus('weapon', { tier: 0, level: 5 })).toBe(0);
  });
});

describe('gear actions', () => {
  it('combines 3 of a tier into 1 of the next, never past Legendary', () => {
    let s: GearState = { ...start, bag: addToBag(EMPTY_BAG, 'boots', 1, 4) };
    const r = combineItems(s, 'boots', 1);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    s = r.state;
    expect(bagCount(s.bag, 'boots', 1)).toBe(4 - COMBINE_COUNT);
    expect(bagCount(s.bag, 'boots', 2)).toBe(1);
    expect(combineItems(s, 'boots', 1)).toEqual({ ok: false, reason: 'not-enough-items' });
    expect(combineItems({ ...start, bag: addToBag(EMPTY_BAG, 'boots', 5, 3) }, 'boots', 5)).toEqual({ ok: false, reason: 'max-tier' });
  });

  it('equipping swaps with the bag and keeps the slot level', () => {
    let s: GearState = { ...start, gear: { ...STARTER_GEAR, shield: { tier: 1, level: 2 } }, bag: addToBag(EMPTY_BAG, 'shield', 2) };
    const r = equipItem(s, 'shield', 2);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    s = r.state;
    expect(s.gear.shield).toEqual({ tier: 2, level: 2 });
    expect(bagCount(s.bag, 'shield', 2)).toBe(0);
    expect(bagCount(s.bag, 'shield', 1)).toBe(1);
    expect(equipItem(s, 'shield', 3)).toEqual({ ok: false, reason: 'not-enough-items' });
  });

  it('levels cost Gold and shards and stop at the tier cap', () => {
    expect(levelUpCost(1)).toEqual({ gold: 40, shards: 4 });
    expect(levelUpCost(9)).toEqual({ gold: 360, shards: 36 });
    const rich: GearState = { ...start, gold: 10_000, shards: 1000, gear: { ...STARTER_GEAR, chest: { tier: 1, level: 1 } } };
    const r = levelUpSlot(rich, 'chest');
    expect(r.ok && r.state.gear.chest.level).toBe(2);
    expect(r.ok && r.state.gold).toBe(10_000 - 40);
    expect(r.ok && r.state.shards).toBe(1000 - 4);
    if (!r.ok) return;
    expect(levelUpSlot(r.state, 'chest')).toEqual({ ok: false, reason: 'level-capped' });
    expect(levelUpSlot(rich, 'helmet')).toEqual({ ok: false, reason: 'level-capped' }); // starter gear can't level
    expect(levelUpSlot({ ...rich, gold: 39 }, 'chest')).toEqual({ ok: false, reason: 'not-enough-gold' });
    expect(levelUpSlot({ ...rich, shards: 3 }, 'chest')).toEqual({ ok: false, reason: 'not-enough-shards' });
    expect(levelUpSlot({ ...rich, gear: { ...STARTER_GEAR, chest: { tier: 5, level: 10 } } }, 'chest')).toEqual({ ok: false, reason: 'max-level' });
  });

  it('salvage turns spares into shards worth their combine value', () => {
    expect(SALVAGE_SHARDS).toEqual([0, 2, 6, 18, 54, 162]);
    const s: GearState = { ...start, bag: addToBag(EMPTY_BAG, 'charm', 2, 2) };
    const r = salvageItems(s, 'charm', 2, 2);
    expect(r.ok && r.state.shards).toBe(12);
    expect(salvageItems(s, 'charm', 2, 3)).toEqual({ ok: false, reason: 'not-enough-items' });
    expect(salvageItems(s, 'charm', 2, 0)).toEqual({ ok: false, reason: 'bad-count' });
  });

  it('shop sells Common items and equips into an empty slot', () => {
    expect(buyCommonItem({ ...start, gold: SHOP_PRICE - 1 }, 'weapon')).toEqual({ ok: false, reason: 'not-enough-gold' });
    const r = buyCommonItem({ ...start, gold: SHOP_PRICE }, 'weapon');
    expect(r.ok && r.state.gold).toBe(0);
    expect(r.ok && r.state.gear.weapon.tier).toBe(1);
    expect(r.ok && bagCount(r.state.bag, 'weapon', 1)).toBe(0);
  });

  it('received items auto-equip only when better', () => {
    let s = receiveItem(start, { slot: 'helmet', tier: 2 });
    expect(s.gear.helmet.tier).toBe(2);
    s = receiveItem(s, { slot: 'helmet', tier: 1 });
    expect(s.gear.helmet.tier).toBe(2);
    expect(bagCount(s.bag, 'helmet', 1)).toBe(1);
  });
});

describe('item sources', () => {
  it('battle drops are deterministic: bosses always, regulars sometimes, losses never', () => {
    const regular = { boss: false, tier: 1 as const };
    const boss = { boss: true, tier: 5 as const };
    expect(battleDrop(42, regular, true)).toEqual(battleDrop(42, regular, true));
    expect(battleDrop(42, boss, false)).toBeNull();
    let regularDrops = 0;
    for (let seed = 1; seed <= 2000; seed++) {
      const d = battleDrop(seed, regular, true);
      if (d) {
        regularDrops += 1;
        expect(d.tier).toBe(1);
      }
      expect(battleDrop(seed, boss, true)?.tier).toBe(3);
    }
    expect(regularDrops / 2000).toBeGreaterThan(0.25);
    expect(regularDrops / 2000).toBeLessThan(0.35);
  });

  it('a chest every 5th approved chore, same slot every time it is computed', () => {
    expect(CHEST_EVERY).toBe(5);
    expect(choreChest('kid1', 4)).toBeNull();
    const c = choreChest('kid1', 5);
    expect(c).toEqual({ item: { slot: c!.item.slot, tier: 1 }, shards: CHEST_SHARDS });
    expect(choreChest('kid1', 5)).toEqual(c);
    const slots = new Set(Array.from({ length: 60 }, (_, i) => choreChest('kid1', (i + 1) * 5)!.item.slot));
    expect(slots.size).toBe(6);
  });
});

describe('reading saved gear', () => {
  it('reads 3.0 gear and maps pre-3.0 slots and tiers', async () => {
    const { parseHeroGear, parseGearBag, gearFields, bagFields } = await import('../src/gear.js');
    expect(parseHeroGear({ weapon: 2, armor: 3, helm: 1, charm: 0 })).toEqual({
      helmet: { tier: 1, level: 1 },
      weapon: { tier: 2, level: 1 },
      shield: { tier: 0, level: 1 },
      chest: { tier: 3, level: 1 },
      boots: { tier: 0, level: 1 },
      charm: { tier: 0, level: 1 },
    });
    const g = parseHeroGear({ helmet: { tier: 4, level: 7 }, boots: { tier: 9, level: 99 }, shield: 'x' });
    expect(g.helmet).toEqual({ tier: 4, level: 7 });
    expect(g.boots).toEqual({ tier: 0, level: 10 });
    expect(g.shield).toEqual({ tier: 0, level: 1 });
    expect(parseHeroGear(gearFields(g))).toEqual(g);
    const bag = parseGearBag({ weapon: [3, -1, 2.5, 'x', 1e9], charm: 'nope' });
    expect(bag.weapon).toEqual([3, 0, 0, 0, 9999]);
    expect(bag.charm).toEqual([0, 0, 0, 0, 0]);
    expect(parseGearBag(bagFields(bag))).toEqual(bag);
  });
});
