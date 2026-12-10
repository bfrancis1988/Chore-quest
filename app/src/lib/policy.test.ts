import { describe, expect, it } from 'vitest';

import {
  ANDROID_TEST_REWARDED_UNIT,
  PARENT_UNLOCK_MS,
  canShowPaywall,
  canShowSupportAd,
  isParentModeActive,
  isValidPairingCode,
  isValidPin,
  normalizePairingCode,
  pinForCallable,
  rewardedAdUnitId,
  shouldInitializeAds,
  type ParentAccess,
} from './policy';

const NOW = 1_800_000_000_000;

const parentPhone: ParentAccess = { mode: 'parent', role: 'parent', parentUnlockedUntil: null };
const parentPhoneInKidMode: ParentAccess = { mode: 'kid', role: 'parent', parentUnlockedUntil: null };
const kidDevice: ParentAccess = { mode: 'kid', role: 'device', parentUnlockedUntil: null };
const unlockedDevice: ParentAccess = { mode: 'parent', role: 'device', parentUnlockedUntil: NOW + PARENT_UNLOCK_MS };
const expiredDevice: ParentAccess = { mode: 'parent', role: 'device', parentUnlockedUntil: NOW - 1 };

describe('parent mode', () => {
  it('is active for a parent in parent mode or a PIN-unlocked device', () => {
    expect(isParentModeActive(parentPhone, NOW)).toBe(true);
    expect(isParentModeActive(unlockedDevice, NOW)).toBe(true);
  });

  it('is off in kid mode and after a device unlock expires', () => {
    expect(isParentModeActive(parentPhoneInKidMode, NOW)).toBe(false);
    expect(isParentModeActive(kidDevice, NOW)).toBe(false);
    expect(isParentModeActive(expiredDevice, NOW)).toBe(false);
    expect(isParentModeActive({ mode: 'parent', role: null, parentUnlockedUntil: null }, NOW)).toBe(false);
  });
});

describe('paywall', () => {
  it('is hidden in kid mode, always', () => {
    expect(canShowPaywall(parentPhoneInKidMode, NOW)).toBe(false);
    expect(canShowPaywall(kidDevice, NOW)).toBe(false);
    expect(canShowPaywall({ ...kidDevice, parentUnlockedUntil: NOW + 1000 }, NOW)).toBe(false);
  });

  it('is hidden on a shared device unless unlocked by PIN', () => {
    expect(canShowPaywall(expiredDevice, NOW)).toBe(false);
    expect(canShowPaywall(unlockedDevice, NOW)).toBe(true);
  });

  it('shows for a parent in parent mode', () => {
    expect(canShowPaywall(parentPhone, NOW)).toBe(true);
  });
});

describe('ads', () => {
  it('never initialize on iOS, even when the remote switch is on', () => {
    expect(shouldInitializeAds('ios', true)).toBe(false);
    expect(shouldInitializeAds('ios', false)).toBe(false);
  });

  it('initialize on Android only when adsEnabled is true (default off)', () => {
    expect(shouldInitializeAds('android', false)).toBe(false);
    expect(shouldInitializeAds('android', true)).toBe(true);
    expect(shouldInitializeAds('web', true)).toBe(false);
  });

  it('the support button never shows on iOS', () => {
    const ctx = { os: 'ios', adsEnabled: true, access: parentPhone, lastSupportAdDay: null, today: '2026-12-09' };
    expect(canShowSupportAd(ctx, NOW)).toBe(false);
  });

  it('the support button never shows in kid mode', () => {
    const base = { os: 'android', adsEnabled: true, lastSupportAdDay: null, today: '2026-12-09' };
    expect(canShowSupportAd({ ...base, access: kidDevice }, NOW)).toBe(false);
    expect(canShowSupportAd({ ...base, access: parentPhoneInKidMode }, NOW)).toBe(false);
    expect(canShowSupportAd({ ...base, access: expiredDevice }, NOW)).toBe(false);
  });

  it('the support button shows on Android in parent mode, at most once a day', () => {
    const base = { os: 'android', adsEnabled: true, access: unlockedDevice, today: '2026-12-09' };
    expect(canShowSupportAd({ ...base, lastSupportAdDay: null }, NOW)).toBe(true);
    expect(canShowSupportAd({ ...base, lastSupportAdDay: '2026-12-08' }, NOW)).toBe(true);
    expect(canShowSupportAd({ ...base, lastSupportAdDay: '2026-12-09' }, NOW)).toBe(false);
    expect(canShowSupportAd({ ...base, adsEnabled: false, lastSupportAdDay: null }, NOW)).toBe(false);
  });

  it('uses test units in development, the env unit in production, and nothing on iOS', () => {
    expect(rewardedAdUnitId('ios', true, 'ca-app-pub-x/1')).toBeNull();
    expect(rewardedAdUnitId('ios', false, 'ca-app-pub-x/1')).toBeNull();
    expect(rewardedAdUnitId('android', true, 'ca-app-pub-x/1')).toBe(ANDROID_TEST_REWARDED_UNIT);
    expect(rewardedAdUnitId('android', false, 'ca-app-pub-x/1')).toBe('ca-app-pub-x/1');
    expect(rewardedAdUnitId('android', false, undefined)).toBeNull();
  });
});

describe('PIN and pairing helpers', () => {
  it('passes the PIN to callables only from shared devices', () => {
    expect(pinForCallable('device', '1234')).toBe('1234');
    expect(pinForCallable('parent', '1234')).toBeUndefined();
    expect(pinForCallable('device', null)).toBeUndefined();
  });

  it('validates PINs and pairing codes', () => {
    expect(isValidPin('1234')).toBe(true);
    expect(isValidPin('123')).toBe(false);
    expect(isValidPin('12a4')).toBe(false);
    expect(normalizePairingCode(' ab-c 12 3 ')).toBe('ABC123');
    expect(isValidPairingCode('ABC123')).toBe(true);
    expect(isValidPairingCode('ABC12')).toBe(false);
  });
});
