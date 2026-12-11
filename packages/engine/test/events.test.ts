import { describe, expect, it } from 'vitest';
import { CHAPTERS, MAX_EVENT_DAYS, isEventActive, parseLiveEvent } from '../src';

const day = 86_400_000;
const base = { id: 'winter-frost-festival', name: 'Winter Frost Festival', startsAt: '2026-12-20T00:00:00Z', endsAt: '2027-01-03T00:00:00Z' };

describe('live events', () => {
  it('parses a valid event, with ISO dates, numbers or Firestore timestamps', () => {
    const e = parseLiveEvent({ ...base, message: 'Snow monsters are here!', raidBossId: CHAPTERS[1]!.raidBossId });
    expect(e).toMatchObject({ id: base.id, name: base.name, message: 'Snow monsters are here!', raidBossId: CHAPTERS[1]!.raidBossId });
    expect(e!.startsAt).toBe(Date.parse(base.startsAt));
    const ts = { toMillis: () => Date.parse(base.endsAt) };
    expect(parseLiveEvent({ ...base, startsAt: Date.parse(base.startsAt), endsAt: ts })?.endsAt).toBe(Date.parse(base.endsAt));
  });

  it('is active only inside its window', () => {
    const e = parseLiveEvent(base);
    expect(isEventActive(e, Date.parse('2026-12-19T23:59:59Z'))).toBe(false);
    expect(isEventActive(e, Date.parse('2026-12-25T12:00:00Z'))).toBe(true);
    expect(isEventActive(e, Date.parse(base.endsAt))).toBe(false);
    expect(isEventActive(null, Date.now())).toBe(false);
  });

  it('treats anything malformed as no event', () => {
    expect(parseLiveEvent(undefined)).toBeNull();
    expect(parseLiveEvent('event')).toBeNull();
    expect(parseLiveEvent({ ...base, id: 'Bad Id' })).toBeNull();
    expect(parseLiveEvent({ ...base, name: '' })).toBeNull();
    expect(parseLiveEvent({ ...base, endsAt: base.startsAt })).toBeNull();
    expect(parseLiveEvent({ ...base, startsAt: 'soon' })).toBeNull();
    expect(parseLiveEvent({ ...base, endsAt: Date.parse(base.startsAt) + (MAX_EVENT_DAYS + 1) * day })).toBeNull();
  });

  it('ignores a raid boss that is unknown or not a boss', () => {
    const regular = CHAPTERS[0]!.monsters.find((m) => !m.boss)!.id;
    expect(parseLiveEvent({ ...base, raidBossId: 'no-such-monster' })?.raidBossId).toBeNull();
    expect(parseLiveEvent({ ...base, raidBossId: regular })?.raidBossId).toBeNull();
    expect(parseLiveEvent({ ...base, raidBossId: 'map-frostpeak-hold-frost-giant' })?.raidBossId).toBe('map-frostpeak-hold-frost-giant');
    expect(parseLiveEvent({ ...base, raidBossId: 'map-frostpeak-hold-snow-golem' })?.raidBossId).toBeNull();
    expect(parseLiveEvent({ ...base, message: 'x'.repeat(121) })?.message).toBeNull();
  });
});
