// Mode, paywall and ads policy. Pure (no React Native imports) so it is unit-tested.
//
// Ground rules: no ads, prices or purchase buttons in kid mode, ever. Ads are Android only,
// off unless config/app.adsEnabled is true, and only ever parent-started in parent mode.

import type { Role } from './models';

export type AppMode = 'parent' | 'kid';

/** How long a PIN unlock lasts on a shared kid device. */
export const PARENT_UNLOCK_MS = 5 * 60 * 1000;

export interface ParentAccess {
  readonly mode: AppMode;
  readonly role: Role | null;
  /** Epoch ms; only used for role 'device'. */
  readonly parentUnlockedUntil: number | null;
}

/** True when parent screens may show: a signed-in parent in parent mode, or a device unlocked by PIN. */
export function isParentModeActive(access: ParentAccess, now: number): boolean {
  if (access.mode !== 'parent') return false;
  if (access.role === 'parent') return true;
  if (access.role === 'device') return access.parentUnlockedUntil !== null && access.parentUnlockedUntil > now;
  return false;
}

/** The Family Pass paywall (prices, purchase buttons) only ever shows in active parent mode. */
export function canShowPaywall(access: ParentAccess, now: number): boolean {
  return isParentModeActive(access, now);
}

/** Initialize the Google Mobile Ads SDK only on Android and only when the remote switch is on. */
export function shouldInitializeAds(os: string, adsEnabled: boolean): boolean {
  return os === 'android' && adsEnabled === true;
}

export interface SupportAdContext {
  readonly os: string;
  readonly adsEnabled: boolean;
  readonly access: ParentAccess;
  /** Family-local day id of the last support ad watched on this device. */
  readonly lastSupportAdDay: string | null;
  /** Family-local day id now. */
  readonly today: string;
}

/** The parent-started "Support Chore Legends" rewarded button: Android, ads on, parent mode, once a day. */
export function canShowSupportAd(ctx: SupportAdContext, now: number): boolean {
  if (!shouldInitializeAds(ctx.os, ctx.adsEnabled)) return false;
  if (!isParentModeActive(ctx.access, now)) return false;
  return ctx.lastSupportAdDay !== ctx.today;
}

/** Google's public sample rewarded unit for Android (safe for development). */
export const ANDROID_TEST_REWARDED_UNIT = 'ca-app-pub-3940256099942544/5224354917';

/** Rewarded unit id: test unit in development, env unit in production, never on iOS. */
export function rewardedAdUnitId(
  os: string,
  isDev: boolean,
  productionUnit: string | undefined,
  testUnit: string = ANDROID_TEST_REWARDED_UNIT,
): string | null {
  if (os !== 'android') return null;
  if (isDev) return testUnit;
  return productionUnit && productionUnit.length > 0 ? productionUnit : null;
}

/** Parent actions taken from a shared device carry the PIN; parents on their own phone do not. */
export function pinForCallable(role: Role | null, devicePin: string | null): string | undefined {
  return role === 'device' && devicePin ? devicePin : undefined;
}

export function isValidPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

/** Pairing codes are 6 characters; we accept letters and digits, any case, and ignore spaces/dashes. */
export function normalizePairingCode(input: string): string {
  return input.replace(/[\s-]/g, '').toUpperCase();
}

export function isValidPairingCode(code: string): boolean {
  return /^[A-Z0-9]{6}$/.test(code);
}
