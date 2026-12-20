import { CHAPTERS, raidDamageCap, totalXpForLevel } from '@chore-legends/engine';
import { describe, expect, it } from 'vitest';
import { FOUNDERS_CREST, legacyHero, parseLegacyKids } from '../../src/logic/legacy';
import { kidTarget, newRaid, raidBossFor, syncRaidCaps, type RaidKid } from '../../src/logic/raid';
import { addWeeks, mondayOfWeek, weekIdForPeriod, weekIdsBetween } from '../../src/logic/weeks';
import { hasPassContent, parseAppConfig, parseHero, parseMember, premiumActive, type KidMember } from '../../src/model';

describe('week ids', () => {
  it('maps periods to ISO weeks', () => {
    expect(weekIdForPeriod('2026-12-09')).toBe('2026-W50');
    expect(weekIdForPeriod('2027-01-01')).toBe('2026-W53');
    expect(weekIdForPeriod('2026-W05')).toBe('2026-W05');
    expect(weekIdForPeriod('garbage')).toBeNull();
  });

  it('steps weeks across year ends', () => {
    expect(mondayOfWeek('2026-W01').toISOString().slice(0, 10)).toBe('2025-12-29');
    expect(addWeeks('2026-W53', 1)).toBe('2027-W01');
    expect(addWeeks('2027-W01', -1)).toBe('2026-W53');
    expect(weekIdsBetween('2026-W52', '2027-W02')).toEqual(['2026-W52', '2026-W53', '2027-W01', '2027-W02']);
    expect(weekIdsBetween('2027-W02', '2026-W52')).toEqual([]);
  });
});

const kid = (over: Partial<KidMember> = {}): KidMember => ({
  role: 'kid',
  grownUp: false,
  nickname: 'Mia',
  heroClass: 'mage',
  gender: 'girl',
  ageBand: '7-9',
  weeklyTarget: null,
  restDays: [],
  ...over,
});

describe('raid planning', () => {
  it('uses the parent override, else the age-band target', () => {
    expect(kidTarget(kid())).toBe(15);
    expect(kidTarget(kid({ weeklyTarget: 4 }))).toBe(4);
  });

  it('rotates through the island bosses of the seas that are out', () => {
    const plan = (maxChapter: number) => ({ maxChapter, eventBossId: null });
    // Sea 1: Hearthhaven, Mossbrook Glen, Crumbcove, then round again.
    expect(raidBossFor('2026-W01', plan(1))).toBe('map-hearthhaven-dust-witch');
    expect(raidBossFor('2026-W02', plan(1))).toBe('map-mossbrook-glen-laundry-monster');
    expect(raidBossFor('2026-W03', plan(1))).toBe('map-crumbcove-captain-crumbbeard');
    expect(raidBossFor('2026-W04', plan(1))).toBe('map-hearthhaven-dust-witch');
    // Seas 1 and 2 out: six bosses, week 4 reaches the Scorpion King.
    expect(raidBossFor('2026-W04', plan(2))).toBe('map-dune-wastes-scorpion-king');
    expect(raidBossFor('2026-W07', plan(2))).toBe('map-hearthhaven-dust-witch');
    expect(raidBossFor('2026-W15', plan(5))).toBe('map-dragonspire-lord-clutterbane');
    // An active event's boss wins over the rotation.
    expect(raidBossFor('2026-W02', { maxChapter: 5, eventBossId: CHAPTERS[3]!.raidBossId })).toBe(CHAPTERS[3]?.raidBossId);
  });

  it('builds a raid from kids and adds a kid who joins mid-week', () => {
    const kids: RaidKid[] = [
      { memberId: 'a', member: kid({ ageBand: '5-6' }) },
      { memberId: 'b', member: kid({ ageBand: '10-12' }) },
    ];
    const raid = newRaid('2026-W50', kids, { maxChapter: 5, eventBossId: null });
    expect(raid.maxHp).toBe((10 + 20) * 20);
    expect(raid.caps).toEqual({ a: raidDamageCap(10), b: raidDamageCap(20) });
    expect(syncRaidCaps(raid, kids)).toBeNull();
    const synced = syncRaidCaps({ ...raid, damageBy: { ...raid.damageBy, a: 30 } }, [...kids, { memberId: 'c', member: kid() }]);
    expect(synced?.caps['c']).toBe(raidDamageCap(15));
    expect(synced?.damageBy).toEqual({ a: 30, b: 0, c: 0 });
    expect(synced?.maxHp).toBe(raid.maxHp);
  });
});

describe('legacy import', () => {
  it('parses messy 1.x kids', () => {
    const kids = parseLegacyKids([
      { nickname: ' Sam ', heroClass: 'Ranger', gender: 'boy', level: 7.9, gold: 1234 },
      { nickname: '', heroClass: 'paladin', level: 999, gold: -5 },
      'junk',
    ]);
    expect(kids[0]).toEqual({ nickname: 'Sam', heroClass: 'ranger', gender: 'boy', level: 7, gold: 1234 });
    expect(kids[1]).toEqual({ nickname: 'Hero 2', heroClass: 'knight', gender: 'boy', level: 30, gold: 0 });
    expect(kids[2]?.level).toBe(1);
    expect(parseLegacyKids('nope')).toEqual([]);
  });

  it('restores level as total XP, gold, and the Founder\'s Crest', () => {
    expect(parseLegacyKids([{ heroClass: 'Warrior' }, { heroClass: 'cleric' }, { heroClass: 'rogue' }]).map((k) => k.heroClass)).toEqual(['knight', 'healer', 'rogue']);
    const h = legacyHero({ nickname: 'Sam', heroClass: 'ranger', gender: 'boy', level: 7, gold: 50 });
    expect(h).toMatchObject({ level: 7, xp: totalXpForLevel(7), gold: 50, courage: 3, titles: [FOUNDERS_CREST] });
  });
});

describe('document parsers', () => {
  it('hero level is always derived from xp', () => {
    const h = parseHero({ xp: 200, level: 99, gear: { weapon: 2, armor: 9 }, shards: -5 });
    expect(h.level).toBe(2);
    // Pre-3.0 gear: bare tiers, armor maps to chest; a bad tier becomes starter gear.
    expect(h.gear.weapon).toEqual({ tier: 2, level: 1 });
    expect(h.gear.chest).toEqual({ tier: 0, level: 1 });
    expect(h.shards).toBe(0);
    expect(h.bag.weapon).toEqual([0, 0, 0, 0, 0]);
  });

  it('members', () => {
    expect(parseMember({ role: 'parent', nickname: 'Dad' })).toEqual({ role: 'parent', nickname: 'Dad' });
    expect(parseMember({ role: 'kid', nickname: 'A', heroClass: 'rogue', restDays: [0, 9, 'x'] })).toMatchObject({ heroClass: 'rogue', restDays: [0] });
    expect(parseMember({ role: 'kid', nickname: 'A', heroClass: 'paladin' })).toMatchObject({ heroClass: 'knight' });
  });

  it('premium and config', () => {
    expect(premiumActive({ active: true, plan: 'annual', expiresAtMs: 10, lastEventId: null, lastEventAtMs: null }, 5)).toBe(true);
    expect(premiumActive({ active: true, plan: 'annual', expiresAtMs: 10, lastEventId: null, lastEventAtMs: null }, 11)).toBe(false);
    // While the Family Pass is off, every family gets Pass content; once it is on, only payers do.
    const none = { active: false, plan: null, expiresAtMs: null, lastEventId: null, lastEventAtMs: null } as const;
    expect(hasPassContent({ familyPass: false }, none, 5)).toBe(true);
    expect(hasPassContent({ familyPass: true }, none, 5)).toBe(false);
    expect(hasPassContent({ familyPass: true }, { ...none, active: true, plan: 'annual', expiresAtMs: 10 }, 5)).toBe(true);
    expect(premiumActive({ active: true, plan: 'lifetime', expiresAtMs: null, lastEventId: null, lastEventAtMs: null }, 11)).toBe(true);
    expect(parseAppConfig({})).toEqual({
      adsEnabled: false,
      minVersion: null,
      currentChapter: CHAPTERS.length,
      event: null,
      eventLoops: { daily: false, weekly: false },
      familyPass: false,
    });
    expect(parseAppConfig({ familyPass: true }).familyPass).toBe(true);
    expect(parseAppConfig({ familyPass: 'yes' }).familyPass).toBe(false);
    expect(parseAppConfig({ eventLoops: { daily: true, weekly: true } }).eventLoops).toEqual({ daily: true, weekly: true });
    expect(parseAppConfig({ adsEnabled: 'true', currentChapter: 9 })).toMatchObject({ adsEnabled: false, currentChapter: CHAPTERS.length });
  });
});

describe('raid plan from config/app', () => {
  it('uses the event boss only while the event is running', async () => {
    const { raidPlan } = await import('../../src/logic/raid.js');
    const { parseAppConfig } = await import('../../src/model.js');
    const config = parseAppConfig({
      currentChapter: 3,
      event: { id: 'frost-fest', name: 'Frost Fest', startsAt: '2026-12-20T00:00:00Z', endsAt: '2027-01-03T00:00:00Z', raidBossId: CHAPTERS[4]!.raidBossId },
    });
    expect(config.event?.id).toBe('frost-fest');
    expect(raidPlan(config, Date.parse('2026-12-25T00:00:00Z'))).toEqual({ maxChapter: 3, eventBossId: CHAPTERS[4]!.raidBossId });
    expect(raidPlan(config, Date.parse('2027-01-05T00:00:00Z'))).toEqual({ maxChapter: 3, eventBossId: null });
    expect(parseAppConfig({ event: { id: 'oops' } }).event).toBeNull();
  });
});

describe('grown-up players', () => {
  it('a grown-up becomes a player only after making a hero', async () => {
    const { parsePlayer, GROWN_UP_RAID_TARGET } = await import('../../src/model');
    expect(parsePlayer({ role: 'parent', nickname: 'Dad' })).toBeNull();
    const p = parsePlayer({ role: 'parent', nickname: 'Dad', player: true, heroClass: 'ranger', gender: 'boy' });
    expect(p).toMatchObject({ role: 'kid', grownUp: true, nickname: 'Dad', heroClass: 'ranger', gender: 'boy', ageBand: '10-12' });
    expect(p?.weeklyTarget).toBe(GROWN_UP_RAID_TARGET);
    expect(kidTarget(p!)).toBe(GROWN_UP_RAID_TARGET);
  });

  it('kids stay kids', async () => {
    const { parsePlayer } = await import('../../src/model');
    expect(parsePlayer({ role: 'kid', nickname: 'Mia', heroClass: 'mage', gender: 'girl', ageBand: '5-6' })).toMatchObject({ grownUp: false, ageBand: '5-6' });
  });
});
