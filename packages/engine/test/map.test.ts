import { describe, expect, it } from 'vitest';
import {
  CHAPTER_RECOMMENDED_LEVEL,
  HERO_CLASSES,
  SAIL_SIZE,
  STORY,
  addWind,
  autoBattle,
  clearStop,
  expectedGearPiece,
  islandTier,
  parseMapProgress,
  readStoryStop,
  scaleMonster,
  seaNumber,
  setSail,
  sailState,
  smartAction,
  startingMap,
  stopAccess,
  stopFight,
  findRaidBoss,
  raidBossPool,
  stopKey,
  trunkIslands,
  type HeroGear,
  type MapProgress,
  type StoryIsland,
} from '../src';

const islands = trunkIslands(STORY);
const first = islands[0]!;
const second = islands[1]!;

/** Clear every stop of an island up to and including stopId. */
function playTo(p: MapProgress, isl: StoryIsland, stopId: string): MapProgress {
  let out = p;
  for (const s of isl.stops) {
    out = clearStop(out, isl.id, s.id);
    if (s.id === stopId) break;
  }
  return out;
}
const bossOf = (isl: StoryIsland) => isl.stops.find((s) => s.kind === 'boss')!;

describe('stop fights', () => {
  it('every island has the right fights: levels are regular, then mini bosses and one boss at the sea tier', () => {
    for (const isl of islands) {
      const tier = islandTier(STORY, isl.id);
      expect(tier).toBe(Math.min(5, seaNumber(STORY, isl.id)));
      for (const s of isl.stops) {
        const f = stopFight(STORY, isl.id, s.id);
        if (s.kind === 'arrive' || s.kind === 'farewell') {
          expect(f).toBeNull();
          continue;
        }
        expect(f, `${isl.id}/${s.id}`).not.toBeNull();
        expect(f!.tier).toBe(tier);
        expect(f!.boss).toBe(s.kind === 'boss');
        expect(Boolean(f!.miniBoss)).toBe(s.kind === 'mini-boss');
        if (s.kind !== 'level') expect(f!.name).toBe(s.name);
      }
    }
  });

  it("levels fight the island's own monsters in turn, so every listed monster shows up", () => {
    for (const isl of islands) {
      const own = isl.monsters ?? [];
      expect(own.length, isl.id).toBe(3);
      const met = isl.stops.filter((s) => s.kind === 'level').map((s) => stopFight(STORY, isl.id, s.id)!.id);
      expect(met.slice(0, own.length)).toEqual(own);
      expect(new Set(met)).toEqual(new Set(own));
    }
  });

  it('no monster is shared between two islands', () => {
    const all = islands.flatMap((i) => i.monsters ?? []);
    expect(new Set(all).size).toBe(all.length);
  });

  it('an island without its own list still fights regular monsters of its tier', () => {
    const bare: StoryIsland = { ...first, monsters: undefined };
    const story = { ...STORY, islands: STORY.islands.map((i) => (i.id === first.id ? bare : i)) };
    const lvl = first.stops.find((s) => s.kind === 'level')!;
    const f = stopFight(story, first.id, lvl.id)!;
    expect(f.boss).toBe(false);
    expect(f.tier).toBe(1);
  });

  it('the same stop always fights the same monster', () => {
    expect(stopFight(STORY, 'hearthhaven', 'harbor')).toEqual(stopFight(STORY, 'hearthhaven', 'harbor'));
  });

  it('mini bosses are tougher than regular monsters and easier than bosses', () => {
    for (const tier of [1, 3, 5] as const) {
      const isl = islands.find((i) => islandTier(STORY, i.id) === tier)!;
      const level = CHAPTER_RECOMMENDED_LEVEL[tier];
      const reg = scaleMonster(stopFight(STORY, isl.id, isl.stops.find((s) => s.kind === 'level')!.id)!, level);
      const mini = scaleMonster(stopFight(STORY, isl.id, isl.stops.find((s) => s.kind === 'mini-boss')!.id)!, level);
      const boss = scaleMonster(stopFight(STORY, isl.id, bossOf(isl).id)!, level);
      expect(mini.maxHp).toBeGreaterThan(reg.maxHp);
      expect(mini.maxHp).toBeLessThan(boss.maxHp);
    }
  });

  it('balance: every class wins at least 90% of each island fight at its sea level (smart play)', () => {
    for (const isl of islands) {
      const tier = islandTier(STORY, isl.id);
      const level = CHAPTER_RECOMMENDED_LEVEL[tier];
      const p = expectedGearPiece(level, tier);
      const gear: HeroGear = { helmet: p, weapon: p, shield: p, chest: p, boots: p, charm: p };
      for (const heroClass of HERO_CLASSES) {
        let wins = 0;
        let fights = 0;
        for (const s of isl.stops) {
          const monster = stopFight(STORY, isl.id, s.id);
          if (!monster) continue;
          for (let seed = 1; seed <= 10; seed++) {
            fights += 1;
            if (autoBattle({ seed: seed * 104729, hero: { level, heroClass, gear, petStage: 1 }, monster }, smartAction).won) wins += 1;
          }
        }
        expect(wins / fights, `${isl.id} ${heroClass}`).toBeGreaterThanOrEqual(0.9);
      }
    }
  });
});

describe('where a kid may play', () => {
  it('a new map starts on the first island with only the arrival open', () => {
    const p = startingMap();
    expect(p.island).toBe(first.id);
    expect(stopAccess(STORY, p, first.id, 'arrive')).toBe('ok');
    expect(stopAccess(STORY, p, first.id, 'harbor')).toBe('locked');
    expect(stopAccess(STORY, p, second.id, 'arrive')).toBe('island-ahead');
    expect(stopAccess(STORY, p, first.id, 'nowhere')).toBe('no-stop');
  });

  it('reading the arrival card opens the first level; fights cannot be "read" past', () => {
    const p = readStoryStop(STORY, startingMap(), first.id, 'arrive')!;
    expect(p.cleared).toEqual([stopKey(first.id, 'arrive')]);
    expect(stopAccess(STORY, p, first.id, 'harbor')).toBe('ok');
    expect(readStoryStop(STORY, p, first.id, 'harbor')).toBeNull();
  });

  it('cleared stops stay open for replays', () => {
    const p = playTo(startingMap(), first, 'bakery');
    expect(stopAccess(STORY, p, first.id, 'harbor')).toBe('ok');
  });
});

describe('the sail', () => {
  it('does not fill until the island boss is beaten', () => {
    const p = playTo(startingMap(), first, 'guild-hall-steps');
    expect(sailState(STORY, p, '7-9').filling).toBe(false);
    expect(addWind(STORY, p, '7-9')).toBe(p);
    expect(setSail(STORY, p, '7-9')).toEqual({ ok: false, reason: 'boss-not-beaten' });
  });

  it('fills one puff per chore to the age-band size, then sails to the next island', () => {
    let p = playTo(startingMap(), first, bossOf(first).id);
    expect(setSail(STORY, p, '5-6')).toEqual({ ok: false, reason: 'sail-not-full' });
    for (let i = 0; i < SAIL_SIZE['5-6'] + 3; i++) p = addWind(STORY, p, '5-6');
    expect(p.wind).toBe(SAIL_SIZE['5-6']);
    const r = setSail(STORY, p, '5-6');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.to.id).toBe(second.id);
    expect(r.progress.island).toBe(second.id);
    expect(r.progress.wind).toBe(0);
    expect(r.progress.cleared).toContain(stopKey(first.id, 'set-sail'));
    expect(stopAccess(STORY, r.progress, second.id, 'arrive')).toBe('ok');
    expect(stopAccess(STORY, r.progress, first.id, 'harbor')).toBe('ok');
  });

  it('stops at the end of the map', () => {
    const last = islands.at(-1)!;
    const p = playTo({ island: last.id, cleared: [], wind: 99 }, last, bossOf(last).id);
    expect(sailState(STORY, p, '10-12').next).toBeNull();
    expect(setSail(STORY, p, '10-12')).toEqual({ ok: false, reason: 'end-of-map' });
  });
});

describe('saved progress', () => {
  it('reads tolerantly', () => {
    expect(parseMapProgress(null)).toEqual(startingMap());
    expect(parseMapProgress({ island: 'atlantis', cleared: ['a:b', 'a:b', 3], wind: -2 })).toEqual({ island: first.id, cleared: ['a:b'], wind: 0 });
    expect(parseMapProgress({ island: second.id, cleared: [], wind: 4 })).toEqual({ island: second.id, cleared: [], wind: 4 });
  });
});

describe('Family Raid bosses', () => {
  it('pool = island bosses of the seas that are out, in trunk order', () => {
    expect(raidBossPool(STORY, 1)).toEqual(['map-hearthhaven-dust-witch', 'map-mossbrook-glen-laundry-monster', 'map-crumbcove-captain-crumbbeard']);
    expect(raidBossPool(STORY, 2)).toHaveLength(6);
    expect(raidBossPool(STORY, 5)).toHaveLength(15);
    expect(raidBossPool(STORY, 0)).toHaveLength(3);
  });

  it('every pool id is a boss that battles and raids can name', () => {
    for (const id of raidBossPool(STORY, 5)) {
      const b = findRaidBoss(STORY, id);
      expect(b?.boss, id).toBe(true);
      expect(b?.id).toBe(id);
    }
  });

  it('still names the old pack bosses for raids that started before the change', () => {
    expect(findRaidBoss(STORY, 'scorpion-king')?.name).toBe('Scorpion King');
    expect(findRaidBoss(STORY, 'dust-bunny')).toBeUndefined();
    expect(findRaidBoss(STORY, 'map-hearthhaven-dust-devil')).toBeUndefined();
    expect(findRaidBoss(STORY, 'nope')).toBeUndefined();
  });
});
