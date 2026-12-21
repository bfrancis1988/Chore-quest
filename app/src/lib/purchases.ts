// Family Pass purchases are OFF for the 3.0 launch (Brad, Dec 20: no Family Pass, ads pay the way).
// RevenueCat (react-native-purchases) was removed on Dec 21: its iOS pod (PurchasesHybridCommon 21.3.0)
// could not be installed and broke the App Store build. These stand-ins keep the parent screens
// compiling and report purchases as unavailable. When the Family Pass comes back, reinstall
// react-native-purchases and restore the RevenueCat version of this file from git history.

export const DEFAULT_OFFERING_ID = 'default';

export const PACKAGE_TYPE = { MONTHLY: 'MONTHLY', ANNUAL: 'ANNUAL', LIFETIME: 'LIFETIME' } as const;

export interface PurchasesProduct {
  readonly title: string;
  readonly priceString: string;
  readonly introPrice: unknown;
}

export interface PurchasesPackage {
  readonly identifier: string;
  readonly packageType: string;
  readonly product: PurchasesProduct;
}

export interface PurchasesOffering {
  readonly monthly: PurchasesPackage | null;
  readonly annual: PurchasesPackage | null;
  readonly lifetime: PurchasesPackage | null;
  readonly availablePackages: readonly PurchasesPackage[];
}

export function isPurchasesAvailable(): boolean {
  return false;
}

export async function ensurePurchases(_fid: string): Promise<boolean> {
  return false;
}

export async function getDefaultOffering(_fid: string): Promise<PurchasesOffering | null> {
  return null;
}

export type PurchaseOutcome = 'purchased' | 'cancelled';

export async function buyPackage(_fid: string, _pkg: PurchasesPackage): Promise<PurchaseOutcome> {
  throw new Error('Purchases are not available in this version.');
}

export async function restorePurchases(_fid: string): Promise<boolean> {
  return false;
}
