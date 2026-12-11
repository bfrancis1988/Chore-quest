// Free tier vs Family Pass (CONTRACT "Paywall"). Pure, unit-tested.
// Free: Sea 1 (seas reuse the chapter numbers), up to 5 rewards, unlimited kids.
// Pass: Sea 2+, Family Raid, unlimited rewards, screen-time/allowance tracking, co-parents.

import type { Premium, RewardKind } from './models';

export const FAMILY_PASS_ENTITLEMENT = 'family_pass';

export const FREE_TIER = {
  maxChapter: 1,
  maxRewards: 5,
} as const;

/** Premium comes from families/{fid}.premium (written by the RevenueCat webhook). */
export function isPremiumActive(premium: Premium | null | undefined, now: number): boolean {
  if (!premium || !premium.active) return false;
  return premium.expiresAt === null || premium.expiresAt > now;
}

export function isChapterUnlocked(chapterId: number, premium: boolean): boolean {
  if (!Number.isInteger(chapterId) || chapterId < 1) return false;
  return premium || chapterId <= FREE_TIER.maxChapter;
}

/** Can the family add one more active reward? */
export function canAddReward(activeRewardCount: number, premium: boolean): boolean {
  return premium || activeRewardCount < FREE_TIER.maxRewards;
}

/** Rewards left on the free tier (Infinity with the Pass). */
export function rewardsLeft(activeRewardCount: number, premium: boolean): number {
  return premium ? Number.POSITIVE_INFINITY : Math.max(0, FREE_TIER.maxRewards - activeRewardCount);
}

const PASS_ONLY_KINDS: readonly RewardKind[] = ['screenTime', 'allowance'];

/** Screen-time and allowance tracking are Family Pass features. */
export function isRewardKindAvailable(kind: RewardKind, premium: boolean): boolean {
  return premium || !PASS_ONLY_KINDS.includes(kind);
}

export function isRaidUnlocked(premium: boolean): boolean {
  return premium;
}
