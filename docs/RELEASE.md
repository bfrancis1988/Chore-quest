# Chore Legends 2.0 — release guide

These steps need Brad's own accounts (Google, Apple, Expo, Firebase). Claude prepares everything else. Run commands in PowerShell from `C:\Dev\Projects\chore-legends` (clone of github.com/bfrancis1988/chore-quest).

Standing rule: run `git branch --show-current` before every EAS build.

## 0. One-time accounts and admin (do first)

1. **Play Console → trader status.** Declare trader status with a business address and phone before **Feb 1, 2027** (shown publicly from Mar 1, 2027).
2. **Check the iOS bundle ID.** Confirmed from the 1.x IPA: `com.base6997781ab84ba845360278dd.app`. **Also check the version of the live iOS build** (App Store Connect → TestFlight/builds): an early Base44 IPA carried version `2.116621.1`. Apple needs a higher version than any already uploaded, so this release is `3.0.0` (decided Dec 10, 2026). Still confirm in App Store Connect that no build above 3.0.0 exists.
   - Original note: App Store Connect → Chore Legends → App Information → Bundle ID. It should be `com.base6997781ab84ba845360278dd.app`. If it is different, tell Claude before any iOS build; `app/app.config.ts` must match exactly.
3. **Check the highest Android version code.** Play Console → Chore Legends → App bundle explorer. Note the highest versionCode. 2.0 starts above it (EAS sets it, see step 3).
4. **Export 1.x data.** Base44 → Chore Legends → Data → export Family, Profile, Quest and FamilyReward as CSV into `tools/legacy/` (not committed). Claude's import script turns them into `legacyImports`.

## 1. Firebase project

**Done Dec 10, 2026 (by Claude in Brad's Chrome):** project `chore-legends-cbc14` created with Google Analytics and Gemini off; Blaze plan on billing account 01171D-6E6AE4-385EEF (same as Ember Crown); Email/Password, Google, Apple and Anonymous sign-in on (anonymous auto clean-up off); Firestore (Standard, us-central1, production mode); `config/app` = {adsEnabled: false, minVersion: "2.0.0", currentChapter: 1}; Android and iOS apps registered. Still to do from this list: download the two config files (steps 5-6), install `eas-cli` (7), and a budget alert.

**Deployed Dec 10, 2026 (by Claude, from Google Cloud Shell in Brad's Chrome):** Firestore rules and indexes plus 20 functions (everything except `revenuecatWebhook`, parked until the Family Pass; see `functions/src/http/revenuecat.ts`). `config/app.currentChapter` set to 2. To redeploy: open shell.cloud.google.com (project chore-legends-cbc14), then `cd cq && git pull && bash tools/deploy/deploy.sh` (first time: `git clone https://github.com/bfrancis1988/Chore-quest.git cq && cd cq && npm ci`). A first deploy of a Firestore trigger can fail while Google sets up Eventarc permissions; rerun `npx firebase deploy --project chore-legends-cbc14 --only functions:<name>` a minute later.

1. console.firebase.google.com → Add project → name `chore-legends` → **turn Google Analytics OFF** (kids' app).
2. Upgrade to the Blaze (pay-as-you-go) plan; set a **$10/month budget alert** (Google Cloud Billing → Budgets).
3. Build → Authentication → enable **Google**, **Apple**, **Email/Password** and **Anonymous**. Do NOT enable anonymous-account auto-cleanup.
4. Build → Firestore → create database (production mode, `us-central1`).
5. Project settings → add an **Android app** with package `com.base6997781ab84ba845360278dd.app` → download `google-services.json` → put it in `app/` (it is git-ignored).
6. Add an **iOS app** with bundle ID from step 0.2 → download `GoogleService-Info.plist` → put it in `app/`.
7. Install tools once: `npm i -g firebase-tools eas-cli` then `firebase login` and `eas login` (Expo handle `bfracis1988`).
8. From the repo root: `firebase use --add` (pick chore-legends), then `npm ci`, `npm run -w functions deploy` (deploys rules + functions).
9. Firestore → create document `config/app` with `adsEnabled: false`, `minVersion: "2.0.0"`, `currentChapter: 1`.

## 2. Google Play upload key (Base44 holds the old one)

1. `cd app` → `eas credentials -p android` → production → **set up a new keystore** (EAS generates and stores it).
2. In the same menu, **download** the upload certificate (`.pem`) — this is the public certificate, safe to upload.
3. Play Console → Chore Legends → Test and release → App integrity → App signing → **Request upload key reset** → reason "Lost or migrated build system" → upload the `.pem`.
4. Wait for Google's email (usually 2-4 days). After the reset, Base44 can no longer upload Android builds.
5. Add both SHA-256 fingerprints (Play **app signing** key and the new upload key) to Firebase → Project settings → Android app → SHA certificate fingerprints. Google sign-in fails without the app-signing fingerprint.

## 3. Builds

- `cd app`
- Android test build: `eas build -p android --profile preview` → install the APK on a phone.
- Production: `eas build -p android --profile production` and `eas build -p ios --profile production`.
- Versions: `app.config.ts` version `3.0.0` (3.0 because App Store Connect already has 2.x builds, such as `2.116621.1`); EAS remote versioning auto-increments build numbers. First time only: `eas build:version:set -p android` to a number above step 0.3's highest versionCode.

## 4. RevenueCat (Family Pass)

1. Create a RevenueCat project "Chore Legends"; add the App Store and Play apps.
2. In App Store Connect and Play Console create subscriptions in one group: `family_pass_monthly` ($4.99), `family_pass_annual` ($29.99, 14-day free trial), and a non-consumable `family_pass_lifetime` ($49.99).
3. RevenueCat: entitlement `family_pass` attached to all three; offering `default` with the three packages.
4. Put the public SDK keys in `app/.env` as `EXPO_PUBLIC_RC_IOS_KEY` and `EXPO_PUBLIC_RC_ANDROID_KEY` (and in EAS secrets for builds).
5. RevenueCat → Integrations → Webhooks → URL = the deployed `revenuecatWebhook` function URL; set the Authorization header to a long random secret and store the same secret with `firebase functions:secrets:set REVENUECAT_WEBHOOK_SECRET`.

## 5. AdMob (built in, off by default)

- Android uses AdMob app `ca-app-pub-4913659728698968~6084920014` (linked to Google Play on Dec 9, 2026). Create a **Rewarded** ad unit under it named "Parent support video" and give the unit ID to Claude.
- iOS: no ads in 2.0 (Apple 5.1.4). The iOS AdMob app ID is still set in config so the SDK initializes harmlessly; no ad is ever requested on iOS.
- app-ads.txt must sit at the root of the website listed on both stores (step 6).
- To turn ads on later: Firestore `config/app.adsEnabled = true`.

## 6. Website, privacy and stores

1. Landing page at a root domain (a cheap Chore Legends domain, or `bfrancis1988.github.io` user site) with: `/app-ads.txt`, `/privacy` (Termly, COPPA notice + retention policy), `/delete` (account deletion request form), waitlist.
   **Done Dec 11, 2026:** the privacy policy (3.0 text) and a Delete your data page are live on Brad's Google Site: https://sites.google.com/view/chore-legends-privacy-policy/home and /delete-your-data (use the second for Play's account-deletion URL). `eas.json` sets `EXPO_PUBLIC_PRIVACY_POLICY_URL` to the first. The policy has no mailing address yet; Brad will add a business address (not his home) before submission. The Feb 21, 2026 text is saved in Drive.
2. Play Console: Store settings → category **Parenting**; Data safety (no data shared; account info, app activity, crash logs collected); target age groups; ads declaration matches `adsEnabled`.
3. App Store Connect: privacy label, age rating questionnaire, Productivity + Lifestyle, new screenshots.
4. Closed testing: Play closed track + TestFlight with 25-40 beta families. Gate 1 numbers decide the public launch.

## 7. Submit (only after Brad confirms)

- Android: `eas submit -p android --latest` (or upload the AAB in Play Console) to the closed track first, then production.
- iOS: `eas submit -p ios --latest` with an App Store Connect API key; AppUploader is the fallback.


## Running the game after launch

**Ship a JS-only fix without store review.** After the first EAS build, from the `app` folder:
`eas update --channel production --message "what changed"`. It reaches installed copies of the same
app version on their next launch. Anything that changes native code (new libraries, permissions,
app.config plugins) still needs a store build.

**Change game content.** Edit the JSON in `content/packs/core/`, run `npm run content:build`, then
`npm test`. The balance guard fails if the change makes a realm unwinnable or gear too fast.

**Add story: levels, islands, seas or event branches.** Edit `content/packs/core/story.json` the same way. Add new
stops, islands or arcs with new ids, anywhere in a trail or the trunk; never rename or delete a shipped id. Kids
who are already past a new stop see it as a bonus stop, so nobody's progress is lost (see CONTRACT.md, Story tree notes).

**Turn on a seasonal event.** In the Firebase console, Firestore, document `config/app`, add a map field
`event`: `id` (lowercase-with-dashes), `name`, `startsAt` and `endsAt` (timestamps, at most 62 days apart),
optional `message` (one line for kids), optional `raidBossId` (a boss id from monsters.json) and optional
`storyId` (an event branch id from story.json, to open that branch on the map). Kids see
the banner within a minute. Delete the field to end it early.

**Turn on the daily and weekly events.** In `config/app`, add a map field `eventLoops` with
`daily: true` and `weekly: true` (either can be off on its own). Kids see today's event and this
week's event on the quest board within a minute; set a field to false to stop that loop. To change
an event, its goal or its bonus, edit `content/packs/core/events.json`, run `npm run content:build`,
`npm test`, then deploy functions (the server pays bonuses) and ship an app update (the app shows them).

## 3.0 island map deploy (Dec 10, 2026)

Deploy functions and rules together: `firebase deploy --only functions,firestore:rules`. This adds the
`mapAction` callable and read access to `maps/{memberId}`. Kids start on Hearthhaven the first time they
open the Adventure tab. Set `config/app.currentChapter` to the last sea that should be open (2 for a
Seas 1-2 launch).

## Events and family goals deploy (Dec 14, 2026)

Deploy functions and rules together (`bash tools/deploy/deploy.sh` from Cloud Shell). This adds five
family goal callables, event counting on approvals and battle wins, and read rules for
`eventProgress`, `familyGoals` (parents only) and `goalBars`. The event loops stay off until
`config/app.eventLoops` is set (above), so nothing changes for families until you switch them on.
Family goals show up for parents with the next app build.

Privacy policy: done Dec 14, 2026. The live Google Site has a "Family goals" paragraph under
"1. What we collect" (goal text seen only by grown-ups; kids can be shown a progress bar with no
words; deleted with the family's data), and its effective date is now December 14, 2026.

## No Family Pass for now (Dec 20, 2026)

Brad's call: no Family Pass at launch; ads pay the way. `config/app.familyPass` decides it. Missing or
false (the default) = every family gets everything: all seas that are out, the Family Raid, unlimited
rewards, and no Family Pass card in Settings. Set it to `true` only once the Pass is on sale in both stores
(section 4). The server checks it in `startBattle` and `mapAction`, so deploy functions with the app update.

## Storybook look (Dec 20, 2026)

Brad picked the Storybook style: Fredoka for titles and buttons, Nunito for everything else (both from
`@expo-google-fonts`, loaded in `app/_layout.tsx`), berry ribbon titles on kid screens, the painted island
behind the kid header, a royal band on parent screens. Styles set `fontFamily` from `theme.fonts`, never
`fontWeight`: Android drops a custom font when both are set. Mockups: "Chore Legends screen revamp: style
options" (option A).
