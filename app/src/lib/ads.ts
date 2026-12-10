// Ads: built in, OFF by default (config/app.adsEnabled), Android only, never on iOS, never in
// kid mode. The only placement is a parent-started rewarded "Support Chore Legends" video in
// parent Settings, at most once a day. Every request is child-directed (CHILD age treatment,
// max rating G, non-personalized). The AD_ID permission is blocked in app.config.ts.

import { Platform } from 'react-native';
import mobileAds, {
  AdEventType,
  AgeRestrictedTreatment,
  MaxAdContentRating,
  RewardedAd,
  RewardedAdEventType,
  TestIds,
} from 'react-native-google-mobile-ads';

import { recordError } from './crash';
import { rewardedAdUnitId, shouldInitializeAds } from './policy';

let initPromise: Promise<boolean> | null = null;

/**
 * Initialize the Google Mobile Ads SDK only on Android and only when adsEnabled is true.
 * Request configuration is set BEFORE initialize so no request goes out without it.
 */
export function initAdsIfEnabled(adsEnabled: boolean): Promise<boolean> {
  if (!shouldInitializeAds(Platform.OS, adsEnabled)) return Promise.resolve(false);
  if (initPromise) return initPromise;
  initPromise = (async () => {
    try {
      await mobileAds().setRequestConfiguration({
        maxAdContentRating: MaxAdContentRating.G,
        ageRestrictedTreatment: AgeRestrictedTreatment.CHILD,
      });
      await mobileAds().initialize();
      return true;
    } catch (e: unknown) {
      recordError(e, 'ads.init');
      initPromise = null;
      return false;
    }
  })();
  return initPromise;
}

/** Test unit in __DEV__, EXPO_PUBLIC_ADMOB_ANDROID_REWARDED in production, null on iOS. */
export function supportAdUnitId(): string | null {
  return rewardedAdUnitId(Platform.OS, __DEV__, process.env.EXPO_PUBLIC_ADMOB_ANDROID_REWARDED, TestIds.REWARDED);
}

export type SupportAdResult = 'earned' | 'closed' | 'unavailable';

/**
 * Load and show one rewarded ad. The reward is granted server-side by AdMob SSV
 * (custom_data = fid), never by the client.
 */
export async function showSupportAd(fid: string, adsEnabled: boolean): Promise<SupportAdResult> {
  const unitId = supportAdUnitId();
  if (!unitId || !(await initAdsIfEnabled(adsEnabled))) return 'unavailable';

  return new Promise<SupportAdResult>((resolve) => {
    let earned = false;
    let settled = false;
    const ad = RewardedAd.createForAdRequest(unitId, {
      requestNonPersonalizedAdsOnly: true,
      serverSideVerificationOptions: { customData: fid },
    });
    const finish = (result: SupportAdResult) => {
      if (settled) return;
      settled = true;
      ad.removeAllListeners();
      resolve(result);
    };
    ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
      ad.show().catch((e: unknown) => {
        recordError(e, 'ads.show');
        finish('unavailable');
      });
    });
    ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
      earned = true;
    });
    ad.addAdEventListener(AdEventType.CLOSED, () => finish(earned ? 'earned' : 'closed'));
    ad.addAdEventListener(AdEventType.ERROR, (error) => {
      recordError(error, 'ads.load');
      finish('unavailable');
    });
    ad.load();
  });
}
