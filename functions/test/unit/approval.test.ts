import { COURAGE_CAP, createRaid, masteryTitle, raidDamageCap } from '@chore-legends/engine';
import { describe, expect, it } from 'vitest';
import { applyChoreApproval, parseMastery, recordMastery, type ApprovalInput, type MasteryRecord } from '../../src/logic/approval';
import { starterHero, type ChoreDoc } from '../../src/model';

const DAILY: ChoreDoc['schedule'] = { type: 'daily' };
const chore = (difficulty: 1 | 2 | 3 | 4 | 5, schedule: ChoreDoc['schedule'] = DAILY) => ({ title: 'Make my bed', difficulty, schedule });
const NO_MASTERY: MasteryRecord = { mastered: false, weeks: {} };

function input(over: Partial<ApprovalInput> = {}): ApprovalInput {
  return {
    hero: starterHero(),
    chore: chore(2),
    memberId: 'kid1',
    period: '2026-12-09',
    raid: null,
    mastery: NO_MASTERY,
    fallbackWeekId: '2026-W50',
    ...over,
  };
}

describe('applyChoreApproval: wallet', () => {
  it('pays the engine chore reward', () => {
    const out = applyChoreApproval(input());
    expect(out.reward).toEqual({ xp: 40, gold: 20, stars: 2, courage: 1, raidDamage: 20 });
    expect(out.delta).toEqual({ xp: 40, gold: 20, stars: 2, courage: 1 });
    expect(out.hero).toMatchObject({ xp: 40, gold: 20, stars: 2, courage: 4, lifetimeChores: 1, level: 1 });
  });

  it('converts courage over the cap into gold', () => {
    const out = applyChoreApproval(input({ hero: { ...starterHero(), courage: COURAGE_CAP, gold: 5 }, chore: chore(4) }));
    expect(out.overflowGold).toBe(10);
    expect(out.delta).toEqual({ xp: 80, gold: 50, stars: 4, courage: 0 });
    expect(out.hero.courage).toBe(COURAGE_CAP);
    expect(out.hero.gold).toBe(55);
  });

  it('levels up from total xp', () => {
    const out = applyChoreApproval(input({ hero: { ...starterHero(), xp: 190 }, chore: chore(1) }));
    expect(out.hero.level).toBe(2);
    expect(out.leveledUp).toBe(true);
  });

  it('hatches the pet at 25 lifetime chores and never lowers it', () => {
    const out = applyChoreApproval(input({ hero: { ...starterHero(), lifetimeChores: 24 } }));
    expect(out.hero.petStage).toBe(1);
    expect(out.petStageUp).toBe(true);
    const kept = applyChoreApproval(input({ hero: { ...starterHero(), lifetimeChores: 3, petStage: 2 } }));
    expect(kept.hero.petStage).toBe(2);
    expect(kept.petStageUp).toBe(false);
  });
});

describe('applyChoreApproval: raid', () => {
  const raid = createRaid({ weekId: '2026-W50', bossId: 'boss', targets: { kid1: 10, kid2: 10 } });

  it('applies damage up to the kid cap and reports what was applied', () => {
    const out = applyChoreApproval(input({ raid, chore: chore(5) }));
    expect(out.raid?.applied).toBe(50);
    expect(out.raid?.raid.hp).toBe(raid.maxHp - 50);
    const nearCap = { ...raid, damageBy: { ...raid.damageBy, kid1: raidDamageCap(10) - 5 } };
    expect(applyChoreApproval(input({ raid: nearCap, chore: chore(5) })).raid?.applied).toBe(5);
  });

  it('a kid without a cap deals no damage', () => {
    expect(applyChoreApproval(input({ raid, memberId: 'kid3' })).raid?.applied).toBe(0);
  });

  it('flags the defeating hit', () => {
    const almost = { ...raid, hp: 10 };
    const out = applyChoreApproval(input({ raid: almost, chore: chore(3) }));
    expect(out.raid?.applied).toBe(10);
    expect(out.raid?.defeatedNow).toBe(true);
    expect(out.raid?.raid.defeated).toBe(true);
  });
});

describe('mastery', () => {
  const perfect = { scheduled: 7, approved: 7 };

  it('masters after 4 perfect weeks, awards the title once, then pays half gold', () => {
    const prior: MasteryRecord = { mastered: false, weeks: { '2026-W47': perfect, '2026-W48': perfect, '2026-W49': perfect, '2026-W50': { scheduled: 7, approved: 6 } } };
    const out = applyChoreApproval(input({ mastery: prior }));
    expect(out.masteryResult?.newlyMastered).toBe(true);
    expect(out.titleAdded).toBe(masteryTitle('Make my bed'));
    expect(out.hero.titles).toEqual(['Make my bed Master']);
    expect(out.reward.gold).toBe(20); // this approval was before mastery

    const next = applyChoreApproval(input({ hero: out.hero, mastery: out.mastery ?? NO_MASTERY, period: '2026-12-14' }));
    expect(next.reward.gold).toBe(10);
    expect(next.reward.xp).toBe(40);
    expect(next.masteryResult?.newlyMastered).toBe(false);
    expect(next.titleAdded).toBeNull();
  });

  it('does not add a title the hero already has', () => {
    const prior: MasteryRecord = { mastered: false, weeks: { '2026-W47': perfect, '2026-W48': perfect, '2026-W49': perfect, '2026-W50': { scheduled: 7, approved: 6 } } };
    const out = applyChoreApproval(input({ mastery: prior, hero: { ...starterHero(), titles: ['Make my bed Master'] } }));
    expect(out.masteryResult?.newlyMastered).toBe(true);
    expect(out.titleAdded).toBeNull();
  });

  it('a week with no approvals breaks the streak (missing weeks are filled in)', () => {
    const r = recordMastery({ mastered: false, weeks: { '2026-W46': perfect, '2026-W48': perfect, '2026-W49': perfect, '2026-W50': { scheduled: 7, approved: 6 } } }, '2026-W50', 7);
    expect(r.result.mastered).toBe(false);
    expect(r.record.weeks['2026-W47']).toEqual({ scheduled: 7, approved: 0 });
  });

  it('fills across a year boundary and keeps 8 weeks of history', () => {
    const r = recordMastery({ mastered: false, weeks: { '2025-W45': perfect } }, '2026-W03', 7);
    expect(Object.keys(r.record.weeks)).toHaveLength(8);
    expect(r.record.weeks['2026-W03']).toEqual({ scheduled: 7, approved: 1 });
    expect(r.record.weeks['2026-W01']).toEqual({ scheduled: 7, approved: 0 });
    expect(Object.keys(r.record.weeks)[0]).toBe('2025-W48');
    expect(r.record.weeks['2025-W45']).toBeUndefined();
  });

  it('weekly chores need one approval a week; once-chores have no mastery', () => {
    const weekly = { type: 'weekly' as const };
    let m: MasteryRecord = NO_MASTERY;
    let newly = false;
    for (const w of ['2026-W47', '2026-W48', '2026-W49', '2026-W50']) {
      const out = applyChoreApproval(input({ chore: chore(2, weekly), mastery: m, period: w }));
      m = out.mastery ?? NO_MASTERY;
      newly = out.masteryResult?.newlyMastered ?? false;
    }
    expect(newly).toBe(true);
    expect(m.mastered).toBe(true);
    const once = applyChoreApproval(input({ chore: chore(2, { type: 'once' }) }));
    expect(once.mastery).toBeNull();
  });

  it('parses stored records tolerantly', () => {
    expect(parseMastery(undefined)).toEqual(NO_MASTERY);
    expect(parseMastery({ mastered: true, weeks: { '2026-W01': { scheduled: 7, approved: 'x' } } })).toEqual({ mastered: true, weeks: { '2026-W01': { scheduled: 7, approved: 0 } } });
  });
});

describe('chore treasure chests', () => {
  it('every 5th approved chore opens a chest: a Common item (auto-equipped into an empty slot) and shards', () => {
    const fourth = applyChoreApproval(input({ hero: { ...starterHero(), lifetimeChores: 3 } }));
    expect(fourth.chest).toBeNull();
    const fifth = applyChoreApproval(input({ hero: { ...starterHero(), lifetimeChores: 4 } }));
    expect(fifth.chest).not.toBeNull();
    const slot = fifth.chest!.item.slot;
    expect(fifth.chest!.item.tier).toBe(1);
    expect(fifth.hero.shards).toBe(fifth.chest!.shards);
    expect(fifth.hero.gear[slot]).toEqual({ tier: 1, level: 1 });
  });
});
