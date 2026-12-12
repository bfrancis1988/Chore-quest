// Battle animation timing and effect rules. Plain data (no Reanimated) so tests can check the
// sequence without a device. Ported in spirit from Emerald Crown's combatAnimations.ts, sized for
// a kid's phone screen: short, bright, never gory.

import type { BattleAction, HeroClass } from '@chore-legends/engine';

export interface BattleTiming {
  readonly lungeMs: number;
  readonly lungePx: number;
  readonly impactAtMs: number;
  readonly hitFlashMs: number;
  readonly hitFlashOpacity: number;
  readonly knockbackPx: number;
  readonly idleMs: number;
  readonly idleBobPx: number;
  readonly damageFloatMs: number;
  readonly damageRisePx: number;
  readonly burstMs: number;
  readonly burstTravelPx: number;
  readonly critZoom: number;
  readonly monsterTurnAtMs: number;
  readonly defeatMs: number;
  readonly resultAtMs: number;
  readonly bannerMs: number;
  readonly shakePx: number;
}

export const BATTLE_TIMING: BattleTiming = {
  /** Attacker dashes toward the target. */
  lungeMs: 200,
  lungePx: 44,
  /** The hit lands this long after the lunge starts. */
  impactAtMs: 150,
  hitFlashMs: 200,
  hitFlashOpacity: 0.7,
  knockbackPx: 16,
  /** Waiting fighters gently bob. */
  idleMs: 1500,
  idleBobPx: 5,
  damageFloatMs: 850,
  damageRisePx: 48,
  burstMs: 560,
  burstTravelPx: 72,
  critZoom: 1.14,
  /** The monster answers after the hero's hit has played out. */
  monsterTurnAtMs: 760,
  /** Monster defeat poof, or its hop away when the hero loses. */
  defeatMs: 560,
  /** Result card appears once the ending has played. */
  resultAtMs: 700,
  bannerMs: 2000,
  shakePx: 6,
};

/** Timings with motion turned down (the phone's Reduce Motion setting): no travel, quicker. */
export function battleTiming(reduceMotion: boolean): BattleTiming {
  if (!reduceMotion) return BATTLE_TIMING;
  return {
    ...BATTLE_TIMING,
    lungePx: 0,
    knockbackPx: 0,
    idleBobPx: 0,
    damageRisePx: 16,
    burstTravelPx: 0,
    critZoom: 1,
    shakePx: 0,
    monsterTurnAtMs: 520,
    resultAtMs: 300,
  };
}

/** Hero class colors for the Skill glow. */
export const CLASS_GLOW: Record<HeroClass, string> = {
  knight: '#5B8CFF',
  mage: '#A46BFF',
  ranger: '#3CC46B',
  rogue: '#5E6B8C',
  healer: '#FFC93C',
};

export interface MoveFx {
  /** Particle color. */
  readonly color: string;
  /** Emoji particles, or null for plain sparks. */
  readonly glyph: string | null;
  readonly count: number;
}

/** What each move throws at the monster. */
export function moveFx(action: BattleAction, heroClass: HeroClass): MoveFx {
  switch (action) {
    case 'strike':
      return { color: '#FFD166', glyph: null, count: 12 };
    case 'skill':
      return { color: CLASS_GLOW[heroClass], glyph: '✨', count: 10 };
    case 'companion':
      return { color: '#FF9EC7', glyph: '🐾', count: 8 };
  }
}

/** The monster's hit on the hero. */
export const MONSTER_FX: MoveFx = { color: '#FF6B6B', glyph: null, count: 10 };
/** The poof when a monster is beaten. */
export const VICTORY_FX: MoveFx = { color: '#FFE066', glyph: '⭐', count: 14 };

/** Where particle i of n flies: an even ring with a little fixed wobble (no randomness, so renders match). */
export function burstVector(i: number, n: number, travel: number): { readonly dx: number; readonly dy: number } {
  const wobble = ((i * 37) % 11) / 11 - 0.5; // -0.5..0.5, fixed per particle
  const angle = (i / Math.max(1, n)) * Math.PI * 2 + wobble * 0.5;
  const reach = travel * (0.75 + ((i * 53) % 7) / 24);
  return { dx: Math.cos(angle) * reach, dy: Math.sin(angle) * reach };
}
