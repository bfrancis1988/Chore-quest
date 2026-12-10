// Family Pass via RevenueCat. Parent mode only: nothing here is called from kid screens.
// appUserID = fid, so the RevenueCat webhook can update families/{fid}.premium.

import { Platform } from 'react-native';
import Purchases, {
  PURCHASES_ERROR_CODE,
  type CustomerInfo,
  type PurchasesOffering,
  type PurchasesPackage,
} from 'react-native-purchases';

import { recordError } from './crash';
import { FAMILY_PASS_ENTITLEMENT } from './freeTier';

export const DEFAULT_OFFERING_ID = 'default';

let configuredFor: string | null = null;

function apiKey(): string | null {
  const key = Platform.OS === 'ios' ? process.env.EXPO_PUBLIC_RC_IOS_KEY : process.env.EXPO_PUBLIC_RC_ANDROID_KEY;
  return key && key.length > 0 ? key : null;
}

export function isPurchasesAvailable(): boolean {
  return apiKey() !== null;
}

/** Configure (or switch user) for this family. Safe to call repeatedly. */
export async function ensurePurchases(fid: string): Promise<boolean> {
  const key = apiKey();
  if (!key) return false;
  if (configuredFor === fid) return true;
  if (configuredFor === null) {
    Purchases.configure({ apiKey: key, appUserID: fid });
  } else {
    await Purchases.logIn(fid);
  }
  configuredFor = fid;
  return true;
}

/** The `default` offering (monthly, annual with 14-day trial, lifetime). */
export async function getDefaultOffering(fid: string): Promise<PurchasesOffering | null> {
  if (!(await ensurePurchases(fid))) return null;
  const offerings = await Purchases.getOfferings();
  return offerings.all[DEFAULT_OFFERING_ID] ?? offerings.current ?? null;
}

export function hasFamilyPass(info: CustomerInfo): boolean {
  return info.entitlements.active[FAMILY_PASS_ENTITLEMENT] !== undefined;
}

export type PurchaseOutcome = 'purchased' | 'cancelled';

export async function buyPackage(fid: string, pkg: PurchasesPackage): Promise<PurchaseOutcome> {
  await ensurePurchases(fid);
  try {
    await Purchases.purchasePackage(pkg);
    return 'purchased';
  } catch (e: unknown) {
    if (isCancelled(e)) return 'cancelled';
    recordError(e, 'purchases.buy');
    throw e;
  }
}

export async function restorePurchases(fid: string): Promise<boolean> {
  if (!(await ensurePurchases(fid))) return false;
  const info = await Purchases.restorePurchases();
  return hasFamilyPass(info);
}

function isCancelled(e: unknown): boolean {
  return (
    typeof e === 'object' &&
    e !== null &&
    'code' in e &&
    (e as { code: unknown }).code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR
  );
}
