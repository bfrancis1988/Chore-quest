import { describe, expect, it } from 'vitest';
import {
  BattleError,
  CHAPTERS,
  expectedGearPiece,
  MAX_BATTLE_ACTIONS,
  STARTER_GEAR,
  applyAction,
  autoBattle,
  availableActions,
  battleRewards,
  checkBattleStart,
  createBattle,
  getChapter,
  mulberry32,
  replayBattle,
  scaleMonster,
  smartAction,
  type BattleAction,
  type BattleState,
  type HeroClass,
  type HeroSnapshot,
  type MonsterDef,
} from '../src';

const chapter1 = getChapter(1)!;
const dustBunny = chapter1.monsters[0]!;
const knight1: HeroSnapshot = { level: 1, heroClass: 'knight', gear: STARTER_GEAR, petStage: 0 };

function strikeOnly(): BattleAction {
  return 'strike';
}

describe('mulberry32', () => {
  it('is deterministic and in [0, 1)', () => {
    const a = mulberry32(12345);
    const b = mulberry32(12345);
    const xs = Array.from({ length: 1000 }, () => a());
    const ys = Array.from({ length: 1000 }, () => b());
    expect(xs).toEqual(ys);
    for (const x of xs) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });

  it('known first values (pins the algorithm so server and app agree)', () => {
    const r = mulberry32(42);
    expect([r(), r(), r()].map((x) => x.toFixed(8))).toEqual(['0.60110375', '0.44829056', '0.85246579']);
  });
});

describe('deterministic battles', () => {
  it('same seed + same actions = same result', () => {
    const actions: BattleAction[] = ['skill', 'strike', 'strike'];
    const boss = chapter1.monsters.find((m) => m.boss)!;
    const hero: HeroSnapshot = { level: 4, heroClass: 'ranger', gear: STARTER_GEAR, petStage: 0 };
    const a = replayBattle(987654, hero, boss, actions);
    const b = replayBattle(987654, hero, boss, actions);
    expect(a).toEqual(b);
    expect(JSON.parse(JSON.stringify(a.state))).toEqual(a.state); // state is plain JSON
  });

  it('different seeds can give different crits', () => {
    const logs = new Set<string>();
    for (let seed = 0; seed < 50; seed += 1) {
      const r = autoBattle({ seed, hero: knight1, monster: dustBunny }, strikeOnly);
      logs.add(r.log.map((e) => (e.crit ? 'C' : '-')).join(''));
    }
    expect(logs.size).toBeGreaterThan(1);
  });

  it('replay matches step-by-step play', () => {
    let state = createBattle({ seed: 7, hero: knight1, monster: dustBunny });
    const actions: BattleAction[] = [];
    while (state.status === 'open') {
      const a = smartAction(state);
      actions.push(a);
      state = applyAction(state, a);
    }
    const replay = replayBattle(7, knight1, dustBunny, actions);
    expect(replay.state).toEqual(state);
    expect(replay.won).toBe(state.status === 'won');
    expect(replay.turns).toBe(actions.length);
  });

  it('applyAction does not mutate the input state', () => {
    const s0 = createBattle({ seed: 1, hero: knight1, monster: dustBunny });
    const copy = JSON.parse(JSON.stringify(s0)) as BattleState;
    applyAction(s0, 'strike');
    expect(s0).toEqual(copy);
  });
});

describe('battle rules', () => {
  it('damage = max(1, atk - def), crits double, monster hits back', () => {
    const s0 = createBattle({ seed: 3, hero: knight1, monster: dustBunny });
    const s1 = applyAction(s0, 'strike');
    const [heroMove, monsterMove] = s1.log;
    const base = Math.max(1, s0.heroStats.attack - s0.monster.defense);
    expect(heroMove!.damage).toBe(heroMove!.crit ? base * 2 : base);
    expect(monsterMove!.damage).toBe(Math.max(1, s0.monster.attack - s0.heroStats.defense));
    expect(s1.heroHp).toBe(s0.heroHp - monsterMove!.damage);
  });

  it('minimum damage is 1', () => {
    const s0 = createBattle({ seed: 3, hero: knight1, monster: dustBunny });
    const tough: BattleState = { ...s0, monster: { ...s0.monster, defense: 999 } };
    const s1 = applyAction(tough, 'strike');
    expect([1, 2]).toContain(s1.log[0]!.damage);
  });

  it('skill has a 2-turn cooldown', () => {
    let s = createBattle({ seed: 5, hero: { ...knight1, level: 20 }, monster: chapter1.monsters[4]! });
    s = { ...s, monsterHp: 1_000_000, heroHp: 1_000_000 };
    s = applyAction(s, 'skill');
    expect(availableActions(s)).not.toContain('skill');
    expect(() => applyAction(s, 'skill')).toThrow(BattleError);
    s = applyAction(s, 'strike');
    expect(() => applyAction(s, 'skill')).toThrow(/cooldown|ready/);
    s = applyAction(s, 'strike');
    expect(availableActions(s)).toContain('skill');
    s = applyAction(s, 'skill');
    expect(s.log.filter((e) => e.move === 'skill')).toHaveLength(2);
  });

  it('companion needs pet stage >= 1 and works once per battle', () => {
    const noPet = createBattle({ seed: 1, hero: knight1, monster: dustBunny });
    expect(() => applyAction(noPet, 'companion')).toThrow(BattleError);
    let s = createBattle({ seed: 1, hero: { ...knight1, petStage: 2 }, monster: dustBunny });
    s = applyAction(s, 'companion');
    expect(s.log[0]).toMatchObject({ move: 'companion', damage: 10, crit: false });
    expect(availableActions(s)).not.toContain('companion');
    expect(() => applyAction(s, 'companion')).toThrow(BattleError);
  });

  it('ranger crits ~15%, others ~10%', () => {
    function critRate(heroClass: HeroClass): number {
      let crits = 0;
      let hits = 0;
      for (let seed = 0; seed < 400; seed += 1) {
        let s = createBattle({ seed, hero: { ...knight1, heroClass, level: 5 }, monster: dustBunny });
        s = { ...s, monsterHp: 1_000_000, heroHp: 1_000_000 };
        for (let i = 0; i < 10; i += 1) s = applyAction(s, 'strike');
        for (const e of s.log) if (e.actor === 'hero') { hits += 1; if (e.crit) crits += 1; }
      }
      return crits / hits;
    }
    expect(critRate('knight')).toBeGreaterThan(0.08);
    expect(critRate('knight')).toBeLessThan(0.12);
    expect(critRate('ranger')).toBeGreaterThan(0.13);
    expect(critRate('ranger')).toBeLessThan(0.17);
  });

  it('acting after the battle ended throws', () => {
    const r = autoBattle({ seed: 1, hero: knight1, monster: dustBunny });
    expect(r.won).toBe(true);
    expect(() => applyAction(r.state, 'strike')).toThrow(BattleError);
    expect(() => replayBattle(1, knight1, dustBunny, [...r.state.log.filter((e) => e.actor === 'hero').map((e) => e.move as BattleAction), 'strike'])).toThrow(BattleError);
  });

  it('battle is lost after 30 actions without a winner', () => {
    let s = createBattle({ seed: 1, hero: knight1, monster: dustBunny });
    s = { ...s, monsterHp: 1_000_000, heroHp: 1_000_000 };
    for (let i = 0; i < MAX_BATTLE_ACTIONS; i += 1) s = applyAction(s, 'strike');
    expect(s.status).toBe('lost');
    expect(s.endReason).toBe('out-of-actions');
    expect(() => applyAction(s, 'strike')).toThrow(BattleError);
  });

  it('replay rejects more than 30 actions', () => {
    const actions: BattleAction[] = Array.from({ length: 31 }, () => 'strike');
    expect(() => replayBattle(1, knight1, dustBunny, actions)).toThrow(BattleError);
    try {
      replayBattle(1, knight1, dustBunny, actions);
    } catch (e) {
      expect(e).toBeInstanceOf(BattleError);
      expect((e as BattleError).code).toBe('too-many-actions');
    }
  });

  it('replay reports an unfinished battle as not won', () => {
    const r = replayBattle(1, knight1, dustBunny, ['strike']);
    expect(r.status).toBe('open');
    expect(r.won).toBe(false);
  });

  it('battle start: patrol once per day, otherwise 1 courage', () => {
    expect(checkBattleStart({ courage: 0, lastPatrolDay: '2026-12-08' }, '2026-12-09', true)).toEqual({ ok: true, courageCost: 0, usesPatrol: true });
    expect(checkBattleStart({ courage: 5, lastPatrolDay: '2026-12-09' }, '2026-12-09', true)).toEqual({ ok: false, reason: 'patrol-used-today' });
    expect(checkBattleStart({ courage: 1 }, '2026-12-09', false)).toEqual({ ok: true, courageCost: 1, usesPatrol: false });
    expect(checkBattleStart({ courage: 0 }, '2026-12-09', false)).toEqual({ ok: false, reason: 'not-enough-courage' });
  });
});

describe('battle rewards', () => {
  it('a win pays xp, gold and shards; bosses pay 3x', () => {
    expect(battleRewards({ tier: 1, boss: false }, true)).toEqual({ xp: 6, gold: 8, shards: 1 });
    expect(battleRewards({ tier: 1, boss: true }, true)).toEqual({ xp: 18, gold: 24, shards: 3 });
    expect(battleRewards({ tier: 5, boss: false }, true)).toEqual({ xp: 18, gold: 20, shards: 1 });
  });

  it('a loss pays 50% gold, 25% xp, no shards', () => {
    for (const m of CHAPTERS.flatMap((c) => c.monsters)) {
      const win = battleRewards(m, true);
      const loss = battleRewards(m, false);
      expect(loss.gold).toBe(Math.floor(win.gold * 0.5));
      expect(loss.xp).toBe(Math.floor(win.xp * 0.25));
      expect(loss.shards).toBe(0);
      expect(loss.gold).toBeGreaterThan(0);
    }
  });

  it('a real lost battle pays half gold', () => {
    const finalBoss = getChapter(5)!.monsters.find((m) => m.boss && m.realm === 10)!;
    const r = autoBattle({ seed: 11, hero: knight1, monster: finalBoss }, strikeOnly);
    expect(r.won).toBe(false);
    const reward = battleRewards(finalBoss, r.won);
    expect(reward.gold).toBe(battleRewards(finalBoss, true).gold / 2);
    expect(reward.shards).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Balance: scaleMonster keeps fights short and winnable for the expected hero
// ---------------------------------------------------------------------------

const CLASSES: readonly HeroClass[] = ['knight', 'mage', 'ranger'];
const SEEDS = 120;

interface Outcome { winRate: number; avgTurns: number; maxTurns: number }

function run(monsters: readonly MonsterDef[], hero: HeroSnapshot, policy: (s: BattleState) => BattleAction): Outcome {
  let wins = 0;
  let turns = 0;
  let maxTurns = 0;
  for (let i = 0; i < SEEDS; i += 1) {
    const monster = monsters[i % monsters.length]!;
    const r = autoBattle({ seed: 1000 + i * 31, hero, monster }, policy);
    if (r.won) {
      wins += 1;
      turns += r.turns;
      maxTurns = Math.max(maxTurns, r.turns);
    }
  }
  return { winRate: wins / SEEDS, avgTurns: wins ? turns / wins : Infinity, maxTurns };
}

describe('balance (scaleMonster)', () => {
  it('ignores 1.x raw stats: the Void Monarch is not 15,000 hp', () => {
    const monarch = CHAPTERS[4]!.monsters.find((m) => m.id === 'void-monarch')!;
    expect(scaleMonster(monarch, 21).maxHp).toBeLessThan(1000);
  });

  it('later tiers are tougher at the same hero level', () => {
    for (const lvl of [1, 5, 10, 15, 20, 25, 30]) {
      const ms = CHAPTERS.map((c) => scaleMonster(c.monsters[0]!, lvl));
      // strikes a gearless, classless hero of this level needs
      const strikes = ms.map((m) => m.maxHp / Math.max(1, 6 + 3 * lvl - m.defense));
      for (let i = 1; i < ms.length; i += 1) {
        expect(ms[i]!.maxHp).toBeGreaterThanOrEqual(ms[i - 1]!.maxHp);
        expect(ms[i]!.attack).toBeGreaterThan(ms[i - 1]!.attack);
        expect(ms[i]!.defense).toBeGreaterThanOrEqual(ms[i - 1]!.defense);
        expect(strikes[i]!).toBeGreaterThan(strikes[i - 1]!);
      }
    }
  });

  it('a fresh level-1 hero beats Chapter 1 regulars with strike-spam most of the time', () => {
    const regulars = chapter1.monsters.filter((m) => !m.boss);
    for (const heroClass of CLASSES) {
      const o = run(regulars, { level: 1, heroClass, gear: STARTER_GEAR, petStage: 0 }, strikeOnly);
      expect(o.winRate).toBeGreaterThanOrEqual(0.8);
      expect(o.avgTurns).toBeGreaterThanOrEqual(3);
      expect(o.avgTurns).toBeLessThanOrEqual(6);
    }
  });

  for (const chapter of CHAPTERS) {
    const tier = chapter.id as 1 | 2 | 3 | 4 | 5;
    const g = expectedGearPiece(chapter.recommendedLevel, tier);
    const gear = { helmet: g, weapon: g, shield: g, chest: g, boots: g, charm: g };
    const regulars = chapter.monsters.filter((m) => !m.boss);
    const bosses = chapter.monsters.filter((m) => m.boss);

    for (const level of [chapter.recommendedLevel, chapter.recommendedLevel + 4]) {
      it(`chapter ${chapter.id}, level ${level}, gear tier ${g.tier}: regulars in ~3-6 actions, bosses in ~6-10`, () => {
        for (const heroClass of CLASSES) {
          const hero: HeroSnapshot = { level, heroClass, gear, petStage: 1 };
          const regStrike = run(regulars, hero, strikeOnly);
          const regSmart = run(regulars, hero, smartAction);
          expect(regStrike.winRate).toBe(1);
          expect(regSmart.winRate).toBe(1);
          for (const o of [regStrike, regSmart]) {
            expect(o.avgTurns).toBeGreaterThanOrEqual(3);
            expect(o.avgTurns).toBeLessThanOrEqual(6);
            expect(o.maxTurns).toBeLessThanOrEqual(6);
          }
          const bossStrike = run(bosses, hero, strikeOnly);
          const bossSmart = run(bosses, hero, smartAction);
          expect(bossSmart.winRate).toBe(1);
          expect(bossStrike.winRate).toBeGreaterThanOrEqual(0.9);
          for (const o of [bossStrike, bossSmart]) {
            expect(o.avgTurns).toBeGreaterThanOrEqual(6);
            expect(o.avgTurns).toBeLessThanOrEqual(10);
            expect(o.maxTurns).toBeLessThanOrEqual(10);
          }
        }
      });
    }
  }
});

describe('rogue and healer (playable from 2.0)', () => {
  const monster = getChapter(1)!.monsters[0]!;

  it('healer skill heals 20% of max HP, never past max', () => {
    const hero = { level: 5, heroClass: 'healer' as const, gear: STARTER_GEAR, petStage: 0 as const };
    let s: BattleState = createBattle({ seed: 7, hero, monster });
    expect(s.heroStats.skillHeal).toBe(Math.round(s.heroStats.maxHp * 0.2));
    // First move at full HP: skill heals 0, so no heal field.
    s = applyAction(s, 'skill');
    const first = s.log.find((e) => e.actor === 'hero');
    expect(first?.heal).toBeUndefined();
    // Strike until hurt and the skill is ready, then the skill heals.
    while (s.status === 'open' && (s.skillCooldown > 0 || s.heroHp === s.heroStats.maxHp)) s = applyAction(s, 'strike');
    if (s.status === 'open') {
      const before = s.heroHp;
      s = applyAction(s, 'skill');
      const entry = s.log.filter((e) => e.actor === 'hero').at(-1)!;
      expect(entry.heal).toBe(Math.min(s.heroStats.skillHeal, s.heroStats.maxHp - before));
      expect(entry.heroHp).toBe(before + entry.heal!);
    }
  });

  it('other classes never heal', () => {
    for (const heroClass of ['knight', 'mage', 'ranger', 'rogue'] as const) {
      const r = autoBattle({ seed: 3, hero: { level: 5, heroClass, gear: STARTER_GEAR, petStage: 0 }, monster });
      expect(r.log.some((e) => e.heal !== undefined)).toBe(false);
    }
  });

  it('rogue crits more often than a knight over many battles', () => {
    let rogueCrits = 0;
    let knightCrits = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const r = autoBattle({ seed, hero: { level: 5, heroClass: 'rogue', gear: STARTER_GEAR, petStage: 0 }, monster });
      const k = autoBattle({ seed, hero: { level: 5, heroClass: 'knight', gear: STARTER_GEAR, petStage: 0 }, monster });
      rogueCrits += r.log.filter((e) => e.actor === 'hero' && e.crit).length;
      knightCrits += k.log.filter((e) => e.actor === 'hero' && e.crit).length;
    }
    expect(rogueCrits).toBeGreaterThan(knightCrits * 1.5);
  });

  it('replay with a healer matches the live battle', () => {
    const hero = { level: 8, heroClass: 'healer' as const, gear: STARTER_GEAR, petStage: 1 as const };
    const live = autoBattle({ seed: 11, hero, monster });
    const actions = live.log.filter((e) => e.actor === 'hero').map((e) => e.move as BattleAction);
    expect(replayBattle(11, hero, monster, actions)).toEqual(live);
  });
});
