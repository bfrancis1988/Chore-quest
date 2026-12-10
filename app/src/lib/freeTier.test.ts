import { CHAPTERS } from '@chore-legends/engine';
import { describe, expect, it } from 'vitest';

import {
  FREE_TIER,
  canAddReward,
  isChapterUnlocked,
  isPremiumActive,
  isRaidUnlocked,
  isRewardKindAvailable,
  rewardsLeft,
} from './freeTier';

const NOW = Date.UTC(2026, 11, 9);

describe('isPremiumActive', () => {
  it('is false without an active premium', () => {
    expect(isPremiumActive(null, NOW)).toBe(false);
    expect(isPremiumActive({ active: false, plan: 'annual', expiresAt: NOW + 1000 }, NOW)).toBe(false);
  });

  it('respects expiry; lifetime (null expiry) never expires', () => {
    expect(isPremiumActive({ active: true, plan: 'monthly', expiresAt: NOW + 1000 }, NOW)).toBe(true);
    expect(isPremiumActive({ active: true, plan: 'monthly', expiresAt: NOW - 1000 }, NOW)).toBe(false);
    expect(isPremiumActive({ active: true, plan: 'lifetime', expiresAt: null }, NOW)).toBe(true);
  });
});

describe('chapters', () => {
  it('free families get Chapter 1 only', () => {
    expect(FREE_TIER.maxChapter).toBe(1);
    const open = CHAPTERS.filter((c) => isChapterUnlocked(c.id, false)).map((c) => c.id);
    expect(open).toEqual([1]);
  });

  it('Family Pass opens all 5 chapters', () => {
    expect(CHAPTERS.every((c) => isChapterUnlocked(c.id, true))).toBe(true);
    expect(CHAPTERS).toHaveLength(5);
  });

  it('rejects nonsense chapter ids', () => {
    expect(isChapterUnlocked(0, true)).toBe(false);
    expect(isChapterUnlocked(1.5, true)).toBe(false);
  });
});

describe('rewards', () => {
  it('free families can have up to 5 active rewards', () => {
    expect(canAddReward(0, false)).toBe(true);
    expect(canAddReward(4, false)).toBe(true);
    expect(canAddReward(5, false)).toBe(false);
    expect(rewardsLeft(3, false)).toBe(2);
    expect(rewardsLeft(7, false)).toBe(0);
  });

  it('Family Pass has unlimited rewards', () => {
    expect(canAddReward(50, true)).toBe(true);
    expect(rewardsLeft(50, true)).toBe(Number.POSITIVE_INFINITY);
  });

  it('screen-time and allowance tracking need the Pass', () => {
    expect(isRewardKindAvailable('treat', false)).toBe(true);
    expect(isRewardKindAvailable('screenTime', false)).toBe(false);
    expect(isRewardKindAvailable('allowance', false)).toBe(false);
    expect(isRewardKindAvailable('allowance', true)).toBe(true);
  });
});

describe('raid', () => {
  it('Family Raid is a Pass feature', () => {
    expect(isRaidUnlocked(false)).toBe(false);
    expect(isRaidUnlocked(true)).toBe(true);
  });
});
