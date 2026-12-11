// Live events: switched on from the config/app document in Firestore (field `event`), so a
// seasonal event needs no app update. Server and app read it with the same parser.

import { STORY } from './content/storyTree';
import { findRaidBoss } from './map';

export interface LiveEvent {
  /** Slug, e.g. 'winter-frost-festival'. */
  readonly id: string;
  /** Shown to kids, e.g. 'Winter Frost Festival'. */
  readonly name: string;
  /** Event window in ms since epoch: active when startsAt <= now < endsAt. */
  readonly startsAt: number;
  readonly endsAt: number;
  /** Optional one-line banner for the kid quest board. */
  readonly message: string | null;
  /** Optional raid boss for weeks whose raid is created during the event. Must be a boss in the content pack. */
  readonly raidBossId: string | null;
  /** Optional story event branch to open on the map during the event. Must be an event in the story tree. */
  readonly storyId: string | null;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Longest event allowed, so a typo in the end date can't leave an event on for years. */
export const MAX_EVENT_DAYS = 62;

function toMillis(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const t = Date.parse(v);
    return Number.isFinite(t) ? t : null;
  }
  // Firestore Timestamp (admin and client SDKs both have toMillis()).
  if (v !== null && typeof v === 'object' && 'toMillis' in v && typeof (v as { toMillis: unknown }).toMillis === 'function') {
    const t = (v as { toMillis: () => unknown }).toMillis();
    return typeof t === 'number' && Number.isFinite(t) ? t : null;
  }
  return null;
}

function cleanText(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  const s = v.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return s.length > 0 && s.length <= max ? s : null;
}

/** Parse config/app.event. Anything malformed means "no event" (never throws). */
export function parseLiveEvent(raw: unknown): LiveEvent | null {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const id = typeof o['id'] === 'string' && SLUG.test(o['id']) ? o['id'] : null;
  const name = cleanText(o['name'], 40);
  const startsAt = toMillis(o['startsAt']);
  const endsAt = toMillis(o['endsAt']);
  if (!id || !name || startsAt === null || endsAt === null) return null;
  if (endsAt <= startsAt || endsAt - startsAt > MAX_EVENT_DAYS * 86_400_000) return null;
  const bossId = typeof o['raidBossId'] === 'string' ? o['raidBossId'] : null;
  // A pack boss or an island boss (map-<island>-<bossStop>), as the weekly raid uses.
  const boss = bossId ? findRaidBoss(STORY, bossId) : undefined;
  return {
    id,
    name,
    startsAt,
    endsAt,
    message: cleanText(o['message'], 120),
    raidBossId: boss ? boss.id : null,
    storyId: typeof o['storyId'] === 'string' && STORY.events.some((e) => e.id === o['storyId']) ? o['storyId'] : null,
  };
}

export function isEventActive(event: LiveEvent | null, now: number): event is LiveEvent {
  return event !== null && event.startsAt <= now && now < event.endsAt;
}
