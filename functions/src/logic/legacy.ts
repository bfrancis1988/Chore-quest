// Chore Legends 1.x -> 2.0 import (legacyImports/{emailLower}). Pure.
import { isPlayableClass, totalXpForLevel, type Gender, type PlayableHeroClass } from '@chore-legends/engine';
import { asData, starterHero, type HeroDoc } from '../model';

export const FOUNDERS_CREST = "Founder's Crest";
/** Highest 1.x level carried over (1.x levels can run past what 2.0 chapters need). */
export const MAX_LEGACY_LEVEL = 30;
export const MAX_LEGACY_GOLD = 100_000;
export const MAX_LEGACY_KIDS = 12;

export interface LegacyKid {
  readonly nickname: string;
  readonly heroClass: PlayableHeroClass;
  readonly gender: Gender;
  readonly level: number;
  readonly gold: number;
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(v)));
}

/** Parse the kids[] of a legacy import, tolerating messy 1.x data. */
export function parseLegacyKids(v: unknown): LegacyKid[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, MAX_LEGACY_KIDS).map((raw, i) => {
    const d = asData(raw);
    const name = typeof d['nickname'] === 'string' ? d['nickname'].replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 20) : '';
    const raw1x = typeof d['heroClass'] === 'string' ? d['heroClass'].toLowerCase() : '';
    // 1.x named two classes differently: warrior is now knight, cleric is now healer.
    const cls = raw1x === 'warrior' ? 'knight' : raw1x === 'cleric' ? 'healer' : raw1x;
    return {
      nickname: name.length > 0 ? name : `Hero ${i + 1}`,
      heroClass: isPlayableClass(cls) ? cls : 'knight',
      gender: d['gender'] === 'girl' ? 'girl' : 'boy',
      level: clampInt(d['level'], 1, MAX_LEGACY_LEVEL, 1),
      gold: clampInt(d['gold'], 0, MAX_LEGACY_GOLD, 0),
    };
  });
}

/** 2.0 hero for a legacy kid: same level (as total XP), same gold, starter courage, Founder's Crest. */
export function legacyHero(kid: LegacyKid): HeroDoc {
  const base = starterHero();
  return { ...base, xp: totalXpForLevel(kid.level), level: kid.level, gold: kid.gold, titles: [FOUNDERS_CREST] };
}
