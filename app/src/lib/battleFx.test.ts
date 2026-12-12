import { describe, expect, it } from 'vitest';

import { BATTLE_TIMING, battleTiming, burstVector, moveFx } from './battleFx';

describe('battle animation timing', () => {
  it('lets the hero hit play out before the monster answers', () => {
    const t = BATTLE_TIMING;
    expect(t.impactAtMs).toBeLessThan(t.lungeMs);
    expect(t.monsterTurnAtMs).toBeGreaterThan(t.impactAtMs + t.hitFlashMs + t.lungeMs);
  });

  it('removes all travel when motion is turned down', () => {
    const t = battleTiming(true);
    expect([t.lungePx, t.knockbackPx, t.idleBobPx, t.burstTravelPx, t.shakePx]).toEqual([0, 0, 0, 0, 0]);
    expect(t.critZoom).toBe(1);
    expect(t.monsterTurnAtMs).toBeLessThan(BATTLE_TIMING.monsterTurnAtMs);
    expect(battleTiming(false)).toBe(BATTLE_TIMING);
  });

  it('gives every move its own look', () => {
    expect(moveFx('strike', 'knight').glyph).toBeNull();
    expect(moveFx('skill', 'mage').color).not.toBe(moveFx('skill', 'knight').color);
    expect(moveFx('companion', 'rogue').glyph).toBe('🐾');
  });

  it('spreads particles all the way round, the same every time', () => {
    const v = Array.from({ length: 12 }, (_, i) => burstVector(i, 12, 70));
    expect(v.some((p) => p.dx > 0) && v.some((p) => p.dx < 0)).toBe(true);
    expect(v.some((p) => p.dy > 0) && v.some((p) => p.dy < 0)).toBe(true);
    expect(burstVector(3, 12, 70)).toEqual(burstVector(3, 12, 70));
    expect(burstVector(0, 12, 0)).toEqual({ dx: 0, dy: -0 });
  });
});
