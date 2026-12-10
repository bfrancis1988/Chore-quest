# Chore Legends 2.0 app

Expo SDK 58 (React Native 0.88, React 19.3), expo-router, TypeScript strict. The build contract is `../docs/CONTRACT.md`; game rules come from `@chore-legends/engine` (`../packages/engine`), never duplicated here.

## Run it

React Native Firebase, RevenueCat, Google Mobile Ads and Google Sign-In are native modules, so **Expo Go will not work**. Use an EAS development build.

```sh
# from the repo root (npm workspaces)
npm install
npm run -w @chore-legends/engine build   # the app imports the built engine

cd app
# put google-services.json and GoogleService-Info.plist here (git-ignored), see docs/RELEASE.md
eas build -p android --profile development   # or -p ios
# install the dev client on the phone, then:
npx expo start --dev-client
```

Other profiles (`eas.json`): `preview` (internal APK for testers) and `production` (store builds, auto-incremented build numbers, `appVersionSource: remote`).

Checks:

```sh
npm run -w app typecheck   # tsc --noEmit (strict, no any, no unused)
npm run -w app test        # vitest: pure helpers (completion ids, free tier, paywall/ads policy, parsers)
cd app && npx expo-doctor
cd app && npx expo config --type public
```

## Environment

Put these in `app/.env` for local builds and in EAS environment variables for cloud builds. `EXPO_PUBLIC_*` values are bundled into the app, so only public keys go here.

| Variable | Used for |
| --- | --- |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Google Sign-In `webClientId` (the Web OAuth client from the Firebase project). Needed for a Firebase ID token. |
| `EXPO_PUBLIC_RC_IOS_KEY` / `EXPO_PUBLIC_RC_ANDROID_KEY` | RevenueCat public SDK keys. Without them the paywall says the store is not set up. |
| `EXPO_PUBLIC_ADMOB_ANDROID_REWARDED` | Production rewarded unit ("Parent support video"). Debug builds always use Google's test unit. |
| `EXPO_PUBLIC_PRIVACY_POLICY_URL` | Privacy policy link in Settings (hidden if unset). |
| `GOOGLE_SERVICES_JSON` / `GOOGLE_SERVICE_INFO_PLIST` | Optional paths to the Firebase config files (EAS file variables). Default `./google-services.json` and `./GoogleService-Info.plist`. |
| `EAS_PROJECT_ID` | Optional; written to `extra.eas.projectId`. |

## Screen map

```
src/app
├── index.tsx                 routes by auth state, claims and mode
├── unlock.tsx                parent PIN pad (verifyPin), opened by the 🔒 in kid mode
├── (onboarding)/             welcome → sign-in (Google / Apple / email) or join (pairing code)
│                             → create-family (name, PIN, time zone) → add-kids → starter-chores → done
├── (parent)/                 guarded: parent, or a shared device unlocked by PIN (5 minutes)
│   ├── (tabs)/today          pending approvals + Approve all, daily summary, weekly goal
│   ├── (tabs)/chores         list, pause, edit, delete
│   ├── (tabs)/rewards        requests (grant / decline), Stars vault, rewards (5 on free)
│   ├── (tabs)/family         kids, weekly targets, rest days, add kid, pair device (code + QR), restore 1.x
│   ├── (tabs)/settings       Family Pass, support video (Android, if enabled), PIN, privacy, sign out, delete
│   ├── chore-new             starter packs by age band, or a custom chore (difficulty, schedule, assignees, auto-approve)
│   └── paywall               RevenueCat `default` offering; "Continue free" as big as the trial button
└── (kid)/                    no prices, ads or strangers
    ├── pick-hero             "Who's playing?" tap a face
    ├── (play)/quests         Quest board ("I did it!") + Star Chest (requestReward)
    ├── (play)/hero           level bar, stats, gear shop (Gold only, buyGear), titles
    ├── (play)/adventure      parchment map, 5 chapters (locked = fog, no price), monsters, Patrol / Courage
    ├── (play)/raid           Family Raid boss HP and each kid's part (no rankings)
    ├── (play)/pet            pet stage from the engine
    └── battle                startBattle → local engine → finishBattle; Strike / Skill / Companion
```

`src/lib`: `firebase.ts` (instances, typed refs, converters), `models.ts` (doc types + parsers), `api.ts` (one typed wrapper per callable), `auth.ts`, `data.ts` (client writes the rules allow), `hooks.ts` (snapshot hooks), `session.ts` (Zustand), `policy.ts` / `freeTier.ts` / `completion.ts` (pure, tested), `ads.ts`, `purchases.ts`, `crash.ts`, `speech.ts`, `heroArt.ts`.

## Rules the app follows

- Clients never write currency. The only client writes are chores, rewards, kid profile fields, and pending completions with id `${choreId}_${memberId}_${period}` (period = family-local `YYYY-MM-DD` for daily chores, ISO week `YYYY-Www` for weekly chores, and the local day the chore was created for `once` chores).
- Parent actions taken on a shared device pass the PIN to `decideCompletions` / `decideRedemption`. Parent-only callables (`addKid`, `createPairingCode`, `setPin`, `deleteFamily`) and chore/reward edits need a parent account, so a PIN-unlocked device shows "use a parent's phone" for those.
- After a callable answers `refreshToken: true` the ID token is force-refreshed so new custom claims apply.
- Ads: Android only, only if `config/app.adsEnabled` is true, only the parent-started support video in Settings, request configuration (max rating G, CHILD age treatment) set before `initialize()`, server-side verification custom data = fid. `AD_ID` is blocked in `app.config.ts`. Nothing ad-related renders on iOS.
- No Firebase Analytics or tracking. Crashlytics only, through `recordError()` in `src/lib/crash.ts` (no user ids).

## Art

Final hero art goes in `assets/heroes/{class}_{gender}_{stage}.png`; wire each file into `HERO_IMAGES` in `src/lib/heroArt.ts` (Metro needs static `require`). Until then `HeroAvatar` shows emoji placeholders with gear layered on top.

## Callable outputs the app assumes

The contract defines inputs only. The app reads these outputs defensively and treats Firestore as the source of truth:

- `createFamily` → `{ fid, mid?, refreshToken: true }`; `addKid` → `{ mid, refreshToken? }`; `redeemPairingCode` → `{ fid, refreshToken: true }`
- `createPairingCode` → `{ code, expiresAt? }` (epoch ms or ISO; defaults to 10 minutes)
- `verifyPin` → `{ ok }`
- `startBattle` → `{ battleId, seed, monster, hero }` (hero = the stored `HeroSnapshot`)
- `finishBattle` → `{ won, rewards? }`; `claimLegacy` → `{ restored? }`
- `decideRedemption` input `decision` is `'grant' | 'decline'`
