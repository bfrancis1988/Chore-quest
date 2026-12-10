# functions — Chore Legends 2.0 backend

Cloud Functions (2nd gen, Node 22, region `us-central1`), plus the Firestore rules and indexes at the repo root (`firestore.rules`, `firestore.indexes.json`, `firebase.json`). Spec: `docs/CONTRACT.md`. All game math comes from `@chore-legends/engine`. This package only reads documents, calls the engine, and writes the results.

```sh
# from the repo root
npm install
npm run -w @chore-legends/engine build   # the engine must be built first
npm run -w functions typecheck
npm run -w functions build               # tsc -> functions/lib, then stages functions/dist (deploy folder)
npm run -w functions test                # unit tests (vitest, no emulator)
npm run -w functions test:rules          # security rules tests (needs Java + the Firestore emulator)
npm run -w functions emulators           # auth + functions + firestore emulators (demo-chore-legends)
npm run -w functions deploy              # firebase deploy --only functions,firestore
```

## Layout

```
src/index.ts            exports every function
src/callables/          family.ts, completions.ts (+ autoApprove trigger), battles.ts, shop.ts
src/http/webhooks.ts    revenuecatWebhook, admobSsv
src/scheduled.ts        cleanupInactiveFamilies, rollWeek
src/logic/              pure, unit-tested logic: approval (reward pipeline + mastery), economy (battles, gear,
                        stars, ad courage), pin (scrypt + lockout), raid, weeks, revenuecat, admob, legacy
src/inputs.ts           one typed parser per callable (src/validate.ts has the small validators)
src/model.ts            typed Firestore document views and tolerant parsers
src/store.ts            refs, loaders, ledger, hero and raid read/write helpers
src/pinStore.ts         PIN doc + lockout transaction
src/familyData.ts       full family deletion (used by deleteFamily and the cleanup job)
scripts/stage-deploy.mjs  builds the deploy folder functions/dist
test/unit/              vitest unit tests
test/rules/             @firebase/rules-unit-testing tests (Firestore emulator)
```

## Auth and claims

Custom claims: `{ fid, role: 'parent' | 'device', mid? }`.

- Parents sign in with Google, Apple or email, then call `createFamily`. Claims are `{ fid, role: 'parent', mid: <uid> }`. The parent's member id is their uid.
- Kid devices sign in anonymously and call `redeemPairingCode`. Claims are `{ fid, role: 'device' }`. A device can act for any kid in its family.
- **After any call that returns `refreshToken: true`** (`createFamily`, `redeemPairingCode`, `deleteFamily`), the app must force-refresh the ID token (`auth().currentUser.getIdToken(true)`) before it reads Firestore. Until then, the security rules don't see the new claims.

## Callables

Call them with `httpsCallable(functions, name)` (region `us-central1`). Every input is validated. Errors are `HttpsError`s with `details.reason` set when there is a specific cause.

| Function | Who | Input | Returns |
| --- | --- | --- | --- |
| `createFamily` | signed-in, non-anonymous user with no family | `{ familyName (1-40), parentNickname (1-20), pin ('dddd'), timeZone (IANA) }` | `{ fid, memberId, refreshToken: true }` |
| `addKid` | parent | `{ nickname, heroClass: 'knight'\|'mage'\|'ranger', gender: 'boy'\|'girl', ageBand: '5-6'\|'7-9'\|'10-12' }` | `{ memberId, hero }` (starter wallet, courage 3) |
| `updateKid` | parent | `{ memberId, nickname?, heroClass?, gender?, ageBand?, weeklyTarget? (1-100, null = age default), restDays? (0-6, 0 = Sunday) }` | `{ ok: true }` (also updates this week's raid cap) |
| `createPairingCode` | parent | `{}` | `{ code (6 chars), expiresAt (epoch ms, +10 min) }` |
| `redeemPairingCode` | anonymous user | `{ code }` (case and dashes ignored) | `{ fid, familyName, refreshToken: true }` |
| `verifyPin` | parent or device | `{ pin }` | `{ ok, attemptsLeft, lockedUntil (ms or null) }`. Throws `resource-exhausted` (`pin-locked`) while locked |
| `setPin` | parent | `{ oldPin, newPin }` | `{ ok: true }` |
| `decideCompletions` | parent, or device + `pin` | `{ ids: string[] (1-50), decision: 'approve'\|'reject', pin? }` | `{ results: DecideResult[] }` (below) |
| `startBattle` | parent or device | `{ memberId, monsterId, patrol?: boolean }` | `{ battleId, seed, monster (MonsterDef), hero (HeroSnapshot), usesPatrol, courage }` |
| `finishBattle` | parent or device | `{ battleId, actions: ('strike'\|'skill'\|'companion')[] (max 30) }` | `{ won, status: 'won'\|'lost', rewards: { xp, gold }, level, alreadyFinished }` |
| `buyGear` | parent or device | `{ memberId, slot: 'weapon'\|'armor'\|'helm'\|'charm', tier: 1\|2\|3 }` | `{ gear, gold }` |
| `requestReward` | parent or device | `{ memberId, rewardId }` | `{ redemptionId, stars }` (stars are held now) |
| `decideRedemption` | parent, or device + `pin` | `{ id, decision: 'grant'\|'decline', pin? }` | `{ status, alreadyDecided }` (decline refunds the stars) |
| `claimLegacy` | parent with a verified email | `{}` | `{ memberIds }` (kids from `legacyImports/{emailLower}`, Founder's Crest) |
| `deleteFamily` | parent | `{ confirm: <family name> }` (case-insensitive) | `{ deleted: true, refreshToken: true }` |

`DecideResult` is one of:

- `{ id, outcome: 'approved', memberId, reward: { xp, gold, stars, courage }, raidDamage, raidDefeated, level, levelUp, petStage, petStageUp, newTitle }`
- `{ id, outcome: 'rejected' }`
- `{ id, outcome: 'already-decided', status }`
- `{ id, outcome: 'not-found' }`
- `{ id, outcome: 'error', reason }`

Each completion is decided in its own transaction. Approval is idempotent through the ledger id `completion_{id}`.

**Error reasons** (`details.reason`): `no-family`, `parent-only`, `parent-sign-in-required`, `already-in-family`, `anonymous-required`, `is-parent`, `bad-code`, `code-expired`, `code-used`, `no-pin`, `pin-required`, `wrong-pin` (with `attemptsLeft`), `pin-locked` (with `lockedUntil`, `retryAfterMs`), `no-member`, `not-a-kid`, `no-monster`, `chapter-locked`, `family-pass-required`, `patrol-used-today`, `not-enough-courage`, `no-battle`, `bad-battle`, BattleError codes (`battle-over`, `invalid-action`, `skill-on-cooldown`, `companion-unavailable`, `too-many-actions`, all `invalid-argument`), `already-owned`, `tier-out-of-order`, `not-enough-gold`, `no-reward`, `reward-inactive`, `not-enough-stars`, `no-redemption`, `email-not-verified`, `no-legacy`, `already-claimed`, `confirm-mismatch`.

## Triggers, HTTP and schedules

| Function | Kind | What it does |
| --- | --- | --- |
| `autoApproveCompletion` | Firestore onCreate `families/{fid}/completions/{id}` | Approves at once (`decidedBy: 'auto'`) when the chore has `autoApprove: true`. |
| `revenuecatWebhook` | HTTP POST | `Authorization` header must equal the `REVENUECAT_WEBHOOK_SECRET` secret (`Bearer <secret>` also accepted). `app_user_id` = fid. Keeps `families/{fid}.premium` up to date for entitlement `family_pass` (see below). Unknown families and other events get a 200 response with `ignored`. |
| `admobSsv` | HTTP GET | Checks Google's ECDSA signature against keys from `verifier-keys.json` (cached for 24 h; an unknown key id triggers a refetch). `custom_data` = fid. Only works when `config/app.adsEnabled` is true. At most once per family per local day (`families/{fid}/adRewards/{YYYY-MM-DD}`). Gives +1 Courage to every kid (overflow goes to Gold) with ledger reason `ad`. Bad signatures get 403. Ignored callbacks get 200. |
| `cleanupInactiveFamilies` | daily 03:17 UTC | Deletes families whose `lastActiveAt` is more than 395 days old (12 months + 30 days), the same way as `deleteFamily`. Also deletes pairing codes that expired more than a day ago. |
| `rollWeek` | hourly at :05 UTC | For every family whose local ISO week changed (`raidWeekId`), creates the new week's raid doc from its kids' weekly targets. The boss rotates through the raid bosses of released chapters (`config/app.currentChapter`). |

RevenueCat mapping. `INITIAL_PURCHASE`, `RENEWAL`, `UNCANCELLATION` and `PRODUCT_CHANGE` make the Pass active until `expiration_at_ms`. `NON_RENEWING_PURCHASE` is lifetime (no expiry). `CANCELLATION` keeps the Pass active until expiry (a refund has a past or null expiry, so it ends at once). `BILLING_ISSUE` stays active through the grace period with `billingIssue: true`. `EXPIRATION` makes it inactive. Duplicate event ids and events older than the last one applied are ignored. Stored fields: `premium { active, plan ('monthly'|'annual'|'lifetime'|productId), expiresAt (Timestamp|null), productId, willRenew, billingIssue, periodType, store, environment, lastEventId, lastEventType, lastEventAtMs, updatedAt }`. The app should treat the Pass as on when `active && (expiresAt == null || expiresAt > now)`.

## Where the reward math runs

Approving a chore (`src/logic/approval.ts`) follows these steps:

1. `choreReward(d, { masteryMultiplier })`
2. `addCourage` (overflow goes to Gold)
3. `applyRaidDamage` on this week's raid. The raid doc is created if it is missing. A kid with no cap gets one. `applied` is stored, and `defeatedAt` is set when `defeatedNow` is true.
4. `lifetimeChores` + `petStage`
5. mastery via `updateMastery` on `families/{fid}/mastery/{choreId}_{memberId}`. That record holds per-week `{ scheduled, approved }`. Missed weeks are filled in as 0 approved, so a skipped week breaks the streak. 8 weeks are kept. The title is added once.
6. ledger `completion_{id}`

The completion doc also gets `reward` and `raidDamage`. Battles replay with the HeroSnapshot saved by `startBattle`. Shards are ignored.

## Data written beyond the contract table

- `families/{fid}/private/pin`: `{ hash, salt, algo: 'scrypt', failures, lockedUntil }`. The PIN hash lives here, **not** in `settings`, because the family doc can be read by kid devices. No client access.
- `families/{fid}/devices/{uid}`: paired device users, so `deleteFamily` can delete them. Parents can read it.
- `families/{fid}/mastery/{choreId}_{memberId}`: the mastery history. Family-readable.
- `families/{fid}/adRewards/{dayId}`: the daily ad-reward marker. Parents can read it.
- `families/{fid}`: `lastActiveAt` (updated by most callables, at most hourly per instance) and `raidWeekId` (set by `rollWeek`).
- Ledger entries can carry extra context fields (`choreId`, `raidDamage`, `monsterId`, `slot`, ...). Deterministic ids: `starter_{mid}`, `completion_{id}`, `battle_start_{bid}`, `battle_{bid}`, `gear_{mid}_{slot}_{tier}`, `redeem_{rid}`, `redeem_refund_{rid}`, `ad_{day}_{mid}`, `legacy_{mid}`.

## Security rules (`../firestore.rules`)

- Rules deny by default. Users read only their own family (`request.auth.token.fid`).
- Parents can update the family `name` and `settings.{timeZone, autoApproveDefault}`. They write chores and rewards (validated) and create and update kid profile fields: `nickname, heroClass, gender, ageBand, avatar, weeklyTarget, restDays`. Prefer `addKid`/`updateKid`, which also keep the hero and raid docs in sync.
- Completions are create-only, with status `pending`. The id must be `${choreId}_${memberId}_${period}`, the member must be a kid of the family, and the chore must be an active chore assigned to that kid. The period must be `YYYY-MM-DD` for daily chores and `YYYY-Www` for weekly ones, and `submittedAt` must be `serverTimestamp()`. Devices may create them, and so may parents (for one-phone families).
- `heroes`, `ledger`, `raids`, `battles`, `redemptions` and `mastery` are read-only for the family. `private`, `pairingCodes` and `legacyImports` have no client access. `config/app` can be read by any signed-in user.

## Tests

- `npm run -w functions test` runs the unit tests: validators and input parsers, PIN hashing and lockout, the approval pipeline (wallet, courage overflow, raid caps, pet, mastery across weeks and year ends), battles, gear and stars, RevenueCat mapping and auth, AdMob SSV (signature check with a locally generated P-256 key pair, key cache), weeks, raid planning, legacy import and the doc parsers.
- `npm run -w functions test:rules` runs `firebase emulators:exec --only firestore` and then vitest on `test/rules`. It needs Java and downloads the Firestore emulator jar on first run.

## Deploy

- `firebase.json` points functions at `functions/dist`. `npm run build` creates that folder: the compiled `lib/`, a `package.json` without workspace references, and the engine copied into `vendor/engine` as a `file:` dependency. Cloud Build can't see npm workspaces, so the engine has to travel with the code. The `predeploy` hooks rebuild the engine and functions.
- `.firebaserc` default project is `chore-legends`. Change it with `firebase use --add`.
- Secret: `firebase functions:secrets:set REVENUECAT_WEBHOOK_SECRET`. Use the same value as the RevenueCat webhook Authorization header.
- AdMob: set the SSV callback URL of the rewarded ad unit to the deployed `admobSsv` URL. The app must pass the fid as `customData` in its ServerSideVerificationOptions.
- `config/app` (console only): `adsEnabled` (default false), `minVersion`, `currentChapter` (latest released chapter. If it is missing, all 5 chapters are released).
