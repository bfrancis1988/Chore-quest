import type { ConfigContext, ExpoConfig } from 'expo/config';

// Chore Legends 2.0 app config. Identity and ad ids come from docs/CONTRACT.md.
//
// Firebase config files are git-ignored. Put them next to this file, or point EAS file
// environment variables at them (GOOGLE_SERVICES_JSON / GOOGLE_SERVICE_INFO_PLIST).

const APP_ID = 'com.base6997781ab84ba845360278dd.app';

// AdMob app ids (not secrets). Ads stay OFF unless config/app.adsEnabled is true, Android only.
const ADMOB_ANDROID_APP_ID = 'ca-app-pub-4913659728698968~6084920014';
const ADMOB_IOS_APP_ID = 'ca-app-pub-4913659728698968~4892304028';

const androidGoogleServices = process.env.GOOGLE_SERVICES_JSON ?? './google-services.json';
const iosGoogleServices = process.env.GOOGLE_SERVICE_INFO_PLIST ?? './GoogleService-Info.plist';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Chore Legends',
  slug: 'chore-legends',
  version: '3.0.0',
  platforms: ['ios', 'android'],
  scheme: 'chorelegends',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  runtimeVersion: { policy: 'appVersion' },
  // Over-the-air updates (expo-updates): JS-only fixes ship with `eas update --channel production`
  // without store review. Builds only accept updates made for the same app version (runtimeVersion).
  // Needs EAS_PROJECT_ID (set by `eas init`); without it updates stay off.
  updates: (process.env.EAS_PROJECT_ID ?? '2ec12b55-6248-42da-9642-e398310a9293')
    ? { url: `https://u.expo.dev/${(process.env.EAS_PROJECT_ID ?? '2ec12b55-6248-42da-9642-e398310a9293')}`, checkAutomatically: 'ON_LOAD', fallbackToCacheTimeout: 0 }
    : { enabled: false },
  ios: {
    bundleIdentifier: APP_ID,
    supportsTablet: true,
    usesAppleSignIn: true,
    googleServicesFile: iosGoogleServices,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: APP_ID,
    googleServicesFile: androidGoogleServices,
    adaptiveIcon: {
      backgroundColor: '#FFF4D6',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    // Google Play Families policy: kid-directed apps must not request the advertising ID.
    blockedPermissions: ['com.google.android.gms.permission.AD_ID', 'android.permission.RECORD_AUDIO'],
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-router',
    // Sound effects only: no microphone and no background audio (keeps Play's foreground-service form away).
    ['expo-audio', { microphonePermission: false, recordAudioAndroid: false, enableBackgroundPlayback: false }],
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 200,
        resizeMode: 'contain',
        backgroundColor: '#FFF4D6',
      },
    ],
    'expo-font',
    '@react-native-firebase/app',
    '@react-native-firebase/auth',
    '@react-native-firebase/crashlytics',
    [
      'expo-build-properties',
      {
        // React Native Firebase 27 (Firebase Apple SDK 13+, SPM only) needs dynamic frameworks.
        // Static linkage fails pod install. See node_modules/@react-native-firebase/app/README.md.
        ios: { useFrameworks: 'dynamic' },
        // Firebase Android SDK 25 (BoM 35.2 via React Native Firebase 27.2) is compiled with Kotlin 2.4;
        // React Native 0.88 defaults to Kotlin 2.2, which can't read it ("incompatible version of Kotlin").
        android: { kotlinVersion: '2.4.0' },
      },
    ],
    [
      'react-native-google-mobile-ads',
      {
        androidAppId: ADMOB_ANDROID_APP_ID,
        iosAppId: ADMOB_IOS_APP_ID,
        // No measurement until we explicitly initialize (and we only do that on Android when ads are on).
        delayAppMeasurementInit: true,
      },
    ],
    'expo-apple-authentication',
    // Firebase mode: reads the reversed client id from GoogleService-Info.plist.
    '@react-native-google-signin/google-signin',
  ],
  experiments: {
    typedRoutes: false,
  },
  extra: {
    eas: (process.env.EAS_PROJECT_ID ?? '2ec12b55-6248-42da-9642-e398310a9293') ? { projectId: (process.env.EAS_PROJECT_ID ?? '2ec12b55-6248-42da-9642-e398310a9293') } : undefined,
  },
});
