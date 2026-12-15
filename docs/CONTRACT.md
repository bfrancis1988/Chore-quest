# Chore Legends 2.0 — build contract

This file is the single source of truth that the engine, Cloud Functions and app are built against. If code and this file disagree, fix one of them in the same change.

Product plan: "Chore Legends 2.0 master plan" (Claude Doc). Owner: Brad Francis. Solo dev; Claude writes the code, Brad runs builds and store uploads.

## Ground rules (from the council)

- One app, two modes: **parent mode** (signed-in parent, or PIN on a shared kid device) and **kid mode**.
- Child-directed (COPPA). Kids give no email, photos, free text or precise birthdate. Kid profile = nickname + preset avatar (class + gender) + age band (`5-6`, `7-9`, `10-12`).
- No ads, prices, purchase buttons or strangers in kid mode. Ever.
- No punishment: nothing decays, no HP loss outside a battle, a lost battle still pays 50% Gold.
- **Only the server changes currency.** Clients never write gold, xp, stars, courage, gear, pet or raid fields. Every change is an append-only ledger entry written by a Cloud Function.
- TypeScript strict everywhere, no `any`. Server timestamps (`FieldValue.serverTimestamp()`), never client clocks, for anything that matters.
- No Firebase Analytics, no tracking SDKs, no ATT prompt. Crashlytics only.
- Ads: built in, OFF by default via remote setting `config/app.adsEnabled` (default false). Android only, parent-started rewarded video behind the PIN, max 1/day per family, CHILD age treatment + max rating G, AD_ID permission blocked. Never on iOS.

## Repo layout

```
packages/engine/   pure TypeScript rules (no React, no Firebase). Used by app AND functions.
functions/         Firebase Cloud Functions v2 (Node 22, TS), firestore.rules, rules tests.
app/               Expo SDK 58 app (expo-router, TS strict).
content/           Raw content data (1.x monsters).
docs/              This contract, release guide.
```
npm workspaces at the root. Engine package name: `@chore-legends/engine`, built to `dist/` with `tsc`, consumed as a workspace dependency.

## Engine API (`@chore-legends/engine`)

Types
- `Difficulty = 1|2|3|4|5`
- `HeroClass = 'knight'|'mage'|'ranger'` (`'rogue'|'healer'` reserved for later chapters, typed but locked)
- `Gender = 'boy'|'girl'`, `AgeBand = '5-6'|'7-9'|'10-12'`
- `GearSlot = 'weapon'|'armor'|'helm'|'charm'`, `GearTier = 0|1|2|3` (0 = starter)
- `Wallet = { xp, gold, stars, courage }` (integers, never negative)

Rewards and progression
- `choreReward(d, opts?: { masteryMultiplier?: number })` → `{ xp: 20d, gold: round(10d × mult), stars: d, courage: d>=4 ? 2 : 1, raidDamage: 10d }`
- `COURAGE_CAP = 10`; `addCourage(current, amount)` → `{ courage, overflowGold }` (each courage over the cap converts to 5 Gold)
- `xpToNext(level) = 150 + 50 × level`; `levelForXp(totalXp)` → `{ level, intoLevel, toNext }` (level starts at 1)
- `heroStats(level, heroClass, gear)` → `{ maxHp, attack, defense, skill }`
  - base: maxHp 60 + 12×level; attack 6 + 3×level; defense 2 + level
  - class: knight +20% hp, +2 def; mage +15% skill dmg (was +25%, lowered Dec 10, 2026 so the mage can't win in one move; skill = 1.8× attack); ranger +10% attack, 15% crit instead of 10%; rogue 25% crit; healer +10% hp and the skill heals 20% of max hp
  - gear tier adds: weapon +3/+7/+12 attack, armor +2/+5/+9 defense, helm +10/+25/+45 hp, charm +5%/+10%/+15% skill
- `GEAR_PRICES = { 1: 150, 2: 400, 3: 900 }` Gold per slot per tier (full set of 4 slots × 3 tiers = 5,800)
- Pet: `petStage(lifetimeApprovedChores)` → 0 egg, 1 hatchling (≥25), 2 companion (≥75), 3 guardian (≥150). Pet never decays. Companion move damage = 4 + 3 × stage.

Battles (deterministic)
- `mulberry32(seed)` PRNG.
- `createBattle({ seed, hero: HeroSnapshot, monster: MonsterDef })` → `BattleState`
- `applyAction(state, action: 'strike'|'skill'|'companion')` → `BattleState` (hero acts, then monster acts if alive). Skill has a 2-turn cooldown. Companion usable once per battle if pet stage ≥ 1. Crit 10% (ranger 15%) doubles damage. Damage = max(1, atk − def). Monster stats come from `scaleMonster(monster, heroLevel)` so a battle is always winnable in ~3-6 actions.
- `replayBattle(seed, hero, monster, actions[])` → `{ won, turns, log }`; server uses this to verify. Max 30 actions.
- `battleRewards(monster, won)` → `{ xp, gold, shards }`; a loss pays 50% gold, no shards, xp 25%.
- Battle costs 1 Courage. One free "Patrol" battle per kid per day (no Courage).

Family Raid (weekly co-op boss)
- `raidTarget(ageBand)` → weekly chore target 10 / 15 / 20 (parent can override).
- `raidHp(targets[])` = Σ target × 20.
- `raidDamageCap(target)` = round(target × 20 × 1.2) per kid per week.
- `applyRaidDamage(raid, memberId, dmg)` respects each kid's cap; boss defeated when hp ≤ 0.
- Week id: ISO week in the family's time zone, `YYYY-Www`.

Weekly goal and mastery
- `weeklyGoalMet(daysWithApprovedChore)` = days ≥ 5 of 7. Parent rest days count as met days.
- Mastery: a chore assigned to a kid becomes **Mastered** after 4 consecutive weeks where every scheduled occurrence was approved. Mastered chores pay Gold × 0.5 (`masteryMultiplier`), still pay XP/Stars/Courage, and award a permanent title once.

Content
- `CHAPTERS: Chapter[]` built from `content/legacy-monsters-1x.json` (50 monsters, 10 realms). 5 chapters × 2 realms. Chapter 1 = realms 1-2, Chapter 2 = realms 3-4, etc. Each chapter: id, name, story blurb, monsters[] (8 regular + 2 bosses), raid boss = the chapter's second boss.
- Monster stats in 1.x explode (Void Monarch 15,000 hp). 2.0 ignores raw 1.x stats and uses `scaleMonster` (difficulty tier 1-5 per realm order) so later chapters feel harder but stay winnable for the expected hero level.
- `STARTER_CHORES: { ageBand, title, icon, difficulty, schedule }[]` — 8-10 per age band (make bed, feed pet, set table, laundry, homework, dishes, trash, tidy room, etc.).

Economy simulation (tests)
- `simulate({ days, choresPerDay, avgDifficulty, battlesPerDay })` → daily wallet/level/gear timeline. Tests must assert: a typical kid (4 chores/day, d=2) reaches level 10 between day 18 and 26 and can afford the full gear set between day 35 and 55.

## Firestore data model

All family data lives under `families/{fid}`.

| Path | Fields | Who writes |
| --- | --- | --- |
| `families/{fid}` | name, parentUids[], premium {active, plan, expiresAt}, settings {timeZone, pinHash, pinSalt, autoApproveDefault}, createdAt | functions (create), parents (name/settings except pin) |
| `families/{fid}/members/{mid}` | role 'parent'\|'kid', nickname, heroClass, gender, ageBand, avatar, weeklyTarget, restDays[], createdAt | parents (create/update kid profile fields); functions |
| `families/{fid}/heroes/{mid}` | level, xp, gold, stars, courage, gear {weapon,armor,helm,charm: tier}, lifetimeChores, petStage, titles[], lastPatrolDay | functions only |
| `families/{fid}/chores/{cid}` | title, icon, difficulty, assignees[mid], schedule {type:'daily'\|'weekly'\|'once', days?:number[]}, autoApprove, active, createdAt | parents |
| `families/{fid}/completions/{choreId_memberId_period}` | choreId, memberId, period ('YYYY-MM-DD' or 'YYYY-Www'), status 'pending'\|'approved'\|'rejected', submittedAt, decidedAt, decidedBy | kids/devices create pending only; functions decide |
| `families/{fid}/rewards/{rid}` | title, icon, starCost, kind 'treat'\|'screenTime'\|'allowance'\|'outing'\|'other', minutes?, cents?, active | parents |
| `families/{fid}/redemptions/{id}` | rewardId, memberId, starCost, status 'requested'\|'granted'\|'declined', createdAt | functions |
| `families/{fid}/battles/{bid}` | memberId, monsterId, seed, status 'open'\|'won'\|'lost', actions[], createdAt | functions |
| `families/{fid}/raids/{weekId}` | bossId, hp, maxHp, damageBy {mid: n}, caps {mid: n}, defeatedAt | functions |
| `families/{fid}/ledger/{entryId}` | memberId, reason ('chore'\|'battle'\|'gear'\|'redeem'\|'raid'\|'ad'\|'legacy'\|'adjust'), delta {xp,gold,stars,courage}, refId, at | functions only, never updated |
| `pairingCodes/{code}` | fid, createdBy, expiresAt (10 min), usedBy | functions |
| `legacyImports/{emailLower}` | kids: [{nickname, heroClass, gender, level, gold}], claimedAt | admin script, functions |
| `config/app` | adsEnabled (false), minVersion, currentChapter | console only |

Custom claims on Firebase Auth users (set by functions): `{ fid, role: 'parent'|'device', mid? }`. Parents have `role:'parent'` and `mid`. Paired kid devices are anonymous users with `role:'device'` (a shared device can act for any kid in its family; kid identity is chosen on device by tapping a hero).

Security rules: deny by default; a user may read only their own family (`request.auth.token.fid == fid`); only parents write chores/rewards/member profile fields; devices may only **create** `completions` docs with status 'pending' whose id equals `${choreId}_${memberId}_${period}` for a kid in the family and an assigned chore; nobody writes heroes/ledger/raids/battles/redemptions/pairingCodes from the client.

## Cloud Functions (callable, region us-central1, all check claims)

| Name | Input | Does |
| --- | --- | --- |
| `createFamily` | familyName, parentNickname, pin (4 digits), timeZone | creates family + parent member, hashes PIN (scrypt + salt), sets claims |
| `addKid` | nickname, heroClass, gender, ageBand | parent only; creates member + hero doc with starter wallet (courage 3) |
| `createPairingCode` | — | parent only; 6-char code, 10-min expiry |
| `redeemPairingCode` | code | anonymous user; sets claims {fid, role:'device'} |
| `verifyPin` | pin | returns {ok}; 5 failures → 10-minute lockout per family |
| `decideCompletions` | ids[], decision 'approve'\|'reject', pin? | parent, or device + correct PIN. Approve: transaction per completion → chore reward, courage overflow, raid damage, lifetimeChores/pet, mastery check, ledger entry with id `completion_{id}` (idempotent) |
| `startBattle` | memberId, monsterId, patrol? | spends courage (or daily patrol), returns {battleId, seed, monster, hero snapshot} |
| `finishBattle` | battleId, actions[] | replays with engine; grants rewards once |
| `buyGear` | memberId, slot, tier | checks gold & tier order; ledger |
| `requestReward` | memberId, rewardId | checks stars; creates redemption 'requested' and deducts stars (refunded if declined) |
| `decideRedemption` | id, decision, pin? | parent or device+PIN |
| `setPin` | oldPin, newPin | parent only |
| `claimLegacy` | — | parent with verified email; restores kids from `legacyImports` + Founder's Crest title |
| `deleteFamily` | confirm: family name | parent only; deletes all family data and auth users (devices) |
| HTTP `revenuecatWebhook` | RevenueCat event (Authorization header = secret) | app_user_id = fid → updates `families/{fid}.premium` |
| HTTP `admobSsv` | AdMob SSV query | verifies Google signature, custom_data = fid; if adsEnabled and under 1/day → +1 courage per kid (ledger reason 'ad') |
| scheduled `cleanupInactiveFamilies` | daily | deletes families inactive > 12 months + 30 days |
| scheduled `rollWeek` | hourly | creates next raid doc per family when its local week starts |

Errors: throw `HttpsError` with codes `permission-denied`, `failed-precondition`, `resource-exhausted`, `invalid-argument`, `not-found`.

## App (Expo SDK 58)

- expo-router, TypeScript strict, Zustand for UI state, `@react-native-firebase/{app,auth,firestore,functions,crashlytics}`, `react-native-purchases` (RevenueCat), `react-native-google-mobile-ads` (configured, ads gated), Reanimated 4 + `@shopify/react-native-skia` for battle effects, `lottie-react-native` for celebrations, `expo-speech` for read-aloud, `expo-camera` NOT used.
- Identity: `ios.bundleIdentifier` and `android.package` = `com.base6997781ab84ba845360278dd.app`. Name "Chore Legends". Version 3.0.0 (the App Store already has a 2.x version, so this release is 3.0).
- Routes
  - `(onboarding)`: welcome → "I'm a parent" (Google / Apple / email sign-in) or "Join my family" (enter/scan pairing code) → create family (name, PIN, time zone) → add kids → pick starter chores by age band → done (first chore assigned in under 5 minutes).
  - `(parent)`: Today (pending approvals with Approve all, daily summary), Chores (list, add from starter packs or custom, difficulty, schedule, assignees, auto-approve), Rewards (Stars vault, redemption requests), Family (kids, weekly targets, rest days, pair device QR), Settings (PIN, Family Pass, ads switch info, privacy, delete family).
  - `(kid)`: Pick your hero (tap face) → Quest board (today's chores as big icon cards, read-aloud button, "I did it!") → Hero (level, gear, shop) → Adventure (chapter map, monsters, battle) → Family Raid (boss hp, each kid's contribution, no rankings) → Pet. A lock icon opens parent PIN entry.
- Paywall (parent mode only, behind PIN on shared devices): Family Pass $4.99/mo, $29.99/yr (14-day trial, default), $49.99 lifetime. RevenueCat app_user_id = fid. Entitlement `family_pass`. Free tier: Chapter 1, up to 5 rewards, unlimited kids. Pass: Chapter 2+, Family Raid, unlimited rewards, screen-time/allowance tracking, co-parents.
- Kid UI: large touch targets, icons + read-aloud for pre-readers, bright cartoon style matching 1.x art (castle, green hills, gold shield). Never show prices or ads.
- Art: hero portraits are Brad's 1.x art (5 classes × 2 genders × 3 looks) in `app/assets/heroes/{class}_{gender}_{stage}.webp`, built by `tools/art/build_hero_art.py`. Stage 0 base, 1 armored, 2 fully equipped. Gear, pets and monsters are still placeholders.

## Engine notes for builders (from the engine build, commit bb1ca90)

- `finishBattle`: replay with `replayBattle(seed, storedSnapshot, getMonster(monsterId), actions)` using the HeroSnapshot saved by `startBattle`, not current stats. Map `BattleError` to `invalid-argument`. Replay throws on >30 actions and on any action after the battle ended, so the app stops sending actions once `status !== 'open'`. A replay still open counts as a loss.
- Start a battle with `checkBattleStart(hero, localDayId(now, tz), patrol)`.
- Approving: `choreReward(d, { masteryMultiplier })` → `addCourage` (overflow to gold) → `applyRaidDamage` (store `applied`, set `defeatedAt` server timestamp when `defeatedNow`) → `updateMastery`; add `masteryTitle` only when `newlyMastered` and not already present.
- Raid: a kid with no entry in `caps` deals 0; when a kid joins mid-week add `caps[mid] = raidDamageCap(target)`.
- **Shards (3.0):** battle wins, chore chests and salvage give Monster Shards (hero field `shards`); gear levels cost Gold and shards.
- Weekdays 0 = Sunday. `levelForXp().toNext` is the size of the current level. Use `countMetDays(approvedDays, restDays)` then `weeklyGoalMet`. Validate time zones with `isValidTimeZone`.
- Engine installs: inside the monorepo, use `npm install` at the repo root (workspaces). The engine must be built (`npm run -w @chore-legends/engine build`) before functions/app import it.

## Backend notes (from the functions build, merged at cae8b92)

- The PIN hash, salt and lockout counters live in server-only `families/{fid}/private/pin`, not in `settings` (kid devices can read the family doc).
- Extra server-only collections: `families/{fid}/devices/{uid}`, `families/{fid}/mastery/{choreId_memberId}`, `families/{fid}/adRewards/{dayId}`. Extra family fields: `lastActiveAt`, `raidWeekId`. `premium` also carries productId, willRenew, billingIssue, periodType, store, environment, lastEvent*.
- Parents may also create pending completions (one-phone families).
- A rejected completion may be overwritten by the client with a fresh pending one (full `set`, same id). Pending and approved ones can't be changed from the client. Auto-approve only runs on first creation.
- Raid boss rotates weekly through released chapters' bosses. Raid damage applies for all families; the app hides the raid for free families.
- Mastery: a week with no approvals breaks the streak. Legacy kids default to age band 7-9, capped at level 30.
- `decideRedemption` decisions are `'grant' | 'decline'`. Callables that change claims return `refreshToken: true`; the app must call `getIdToken(true)` before reading Firestore.
- Chapter 2+ monsters need an active Family Pass and `config/app.currentChapter` allowing them.
- Not built yet: co-parent invites, removing a kid, server-side 5-reward free limit, App Check, weekly-goal payouts.

## App notes (from the app build, merged at 5bca821)

- iOS uses `useFrameworks: 'dynamic'` (React Native Firebase 27 fails pod install with static).
- Callable outputs the app relies on are listed in `functions/README.md` and `app/README.md`.
- "Once" chores use the local day the chore was created as their period.
- A shared kid device in parent mode (after the PIN) can approve chores and grant rewards only; editing chores, rewards, kids, pairing, PIN and deleting the family need a parent's signed-in phone.
- `heroes.xp` is lifetime total XP (`levelForXp(hero.xp)`).
- Skia and Lottie are not installed yet; Reanimated covers battle effects. Add them when final art and celebration files exist.
- Kids redo a rejected chore with "I did it now!", which overwrites the rejected doc with a fresh pending one.

## Foundation notes (2.0 Foundation release, Dec 2026)

- **All five classes are playable.** Rogue: 25% crit. Healer: +10% max HP, and the skill also heals 20% of max HP (capped; the battle log entry carries `heal`). `PlayableHeroClass` now equals `HeroClass`. Firestore rules accept all five. 1.x imports map warrior to knight and cleric to healer.
- **Content pack.** `content/packs/core/*.json` (realms, chapters, monsters, gear names and icons, pets, starter chores) is the source of truth. `npm run content:build` writes `packages/engine/src/content/pack.generated.ts`; `npm run content:check` (and an engine test) fails if they drift. `validatePack()` checks ids and cross-references, and the engine refuses to load an invalid pack. Balance numbers (prices, bonuses, monster scaling) stay in code. Never change a shipped monster id: saved battles and raids store it.
- **Balance guard.** `packages/engine/test/balance.test.ts` runs real battles for every class against every monster at each chapter's recommended level, and the economy simulation at 1-8 chores a day. It fails the build if a realm drops below a 95% win rate (90% for strike-only play), a boss can be beaten in one move, one-move wins pass 10%, or gear pacing leaves its measured bands.
- **Live events.** `config/app.event = { id, name, startsAt, endsAt, message?, raidBossId? }` (dates as ISO strings or Firestore timestamps, at most 62 days long). While active, kids see a banner on the quest board, and raids created during the event use `raidBossId` if it is a boss in the pack. Malformed events are ignored. Server raid code takes a `RaidPlan { maxChapter, eventBossId }` built by `raidPlan(config, now)`.
- **Cost limits.** `functions/src/globalOptions.ts` caps every function at 5 instances, 256 MiB, concurrency 40. A unit test checks every exported function.
- **Read budget.** Kid and parent screens listen only to small collections (family, members, heroes, chores, rewards), today's or this week's completions (by period), open reward requests (`status == 'requested'`), the current raid and config. Ledger, battles and history are never listened to. Rough cost per device per app open: about 20 + 2 per kid + chores due today. Identical listeners share one watch in the Firestore SDK.
- **Over-the-air updates.** `expo-updates` is installed; `updates.url` is set from `EAS_PROJECT_ID`. Build profiles use channels development, preview and production. `runtimeVersion` follows the app version, so an update only reaches builds of the same version.

## Gear 3.0 notes (Dec 10, 2026)

- **Slots:** helmet, weapon, shield, chest, boots, charm. Weapon +attack, shield +defense, chest and helmet +health, boots +lucky-hit chance, charm +skill. Pre-3.0 `armor` reads as chest and `helm` as helmet.
- **Tiers:** 1 Common, 2 Uncommon, 3 Rare, 4 Epic, 5 Legendary (0 = starter, nothing found). Three spare items of a tier combine into one of the next.
- **Levels:** each slot has a level 1-10 that stays when a better item is equipped. Only levels up to `levelCap(tier)` = 2 × tier count. Each level adds 10% to the item's bonus. Level L to L+1 costs 40 × L Gold and 4 × L Monster Shards.
- **Sources:** Gold shop sells Common items (120 Gold, any slot). Battle wins drop an item from the battle seed (bosses always: Common in chapters 1-2, Uncommon in 3-4, Rare in 5; regular monsters 30%, Common). Every 5th approved chore opens a treasure chest: one Common item plus 2 shards. Salvage turns a spare into shards (2, 6, 18, 54, 162 by tier). New items auto-equip when better than the slot's item.
- **Hero doc:** `gear: {slot: {tier, level}}`, `bag: {slot: [c1..c5]}`, `shards`. Read with `parseHeroGear` / `parseGearBag`; write with `gearFields` / `bagFields` (engine).
- **Callable:** `gearAction { memberId, action: 'buy'|'equip'|'combine'|'levelUp'|'salvage', slot, tier?, count? }` replaces `buyGear`. `finishBattle` returns and stores `rewards.shards` and `drop`. Approved completions store `chest`.
- **Monster scaling:** the reference hero has `expectedGearPiece(level, chapterTier)` in every slot: a level curve (`EXPECTED_GEAR_BY_LEVEL`) or the chapter floor (`CHAPTER_GEAR_FLOOR`), whichever is stronger. Monster HP allows for half the expected boots crit.
- **Measured pacing** (keen kid, difficulty 2, 2 battles a day): at 4 chores a day, full Common set day 4, Uncommon 13, Rare 33, Epic 77, Legendary 163; at 1 chore a day, Rare 70 and Legendary 263. Keen kids lose under 2% of fights; kids who never manage gear lose at most 25% over a year (balance guard).
- **Version:** 3.0.0. App Store Connect already holds 2.x builds.

## Story tree notes (Dec 10, 2026)

The map's story lives in `content/packs/core/story.json`, built into the content pack as `CORE_PACK.story`
(`STORY` in the engine). Engine code: `packages/engine/src/content/story.ts`. The map screens and per-kid map
progress are not built yet; this is the data and the rules they will use.

- **Shape.** Trunk = `arcs` (each a run of seas; a new arc continues the story after the last one). Branch = an
  island with a `stops` trail. Sub-branch = a stop: `arrive`, then any mix of `level` and `mini-boss`, then
  `boss`, then `farewell`. Every stop carries its read-aloud `card`. `events` are side branches with their own
  trail, opened by the live event config.
- **Ids are forever.** Island, event and stop ids are slugs stored in saved progress. Never rename or reuse one;
  add a new id instead. Island and event ids share one namespace.
- **Saved progress** = a set of cleared stop keys, `stopKey(branchId, stopId)` = `"<island or event>:<stop>"`.
- **Growing without breaking saves.** Trails can have 3 to 30 stops. `pathStates` gives each stop `cleared`,
  `current`, `bonus` or `locked`: a stop added behind a kid's furthest cleared stop is a `bonus` (playable, never
  blocking), and one added ahead is just the next stop. Islands follow the same rule along the trunk. An island
  stays beaten once its boss is cleared, even if levels are added later.
- **Events.** Add the branch to `story.json` `events` (with `opensAfter` = an island id, or null), ship it with an
  OTA update, then set `storyId` on `config/app.event` to switch it on for the event window. `parseLiveEvent`
  drops a `storyId` that isn't in the story tree. `openStoryEvents` decides who sees it. Event progress never
  touches the trunk.
- **Checks.** `validateStory` runs with the pack: trail order, unique ids, every island in exactly one sea and every
  sea in exactly one arc, text lengths (cards up to 320 characters), and optional `monster` ids on stops.

## Island map notes (Dec 10, 2026)

The Adventure tab is now the island map (`app/src/app/(kid)/(play)/adventure.tsx`), on the story tree above.

- **Progress doc** `families/{fid}/maps/{memberId}` = `{ island, cleared[], wind }` (engine `MapProgress`,
  `parseMapProgress`). Server-written, family-readable. A kid without one starts on the first island.
- **Rules** (engine `map.ts`): islands up to the ship's are open; within an island the trail rule applies
  (`stopAccess`). Level stops fight a regular monster of the island's tier (the sea number, capped at 5);
  mini bosses and bosses are the stop's own villain (`stopFight`, `miniBoss` scaling sits between regular and
  boss). After the island boss, every approved chore adds one puff of wind up to `SAIL_SIZE` by age band
  (5/7/10); a full sail lets the kid sail on (`setSail`), which clears the farewell stop.
- **Callables**: `startBattle { memberId, island, stop, patrol? }` (the server picks the monster and checks
  access; free play with `monsterId` still works for older apps). `finishBattle` clears the stop on a win; the
  first clear adds 1 + tier bonus shards and returns `firstClear`. `mapAction { memberId, action: 'read',
  island, stop }` clears the arrival card; `{ memberId, action: 'sail' }` sails. Chore approval adds wind.
- **Sea gate**: `config/app.currentChapter` is the last sea that is out; seas after the first need the Family
  Pass, the same switches chapters used.
- **Art**: placeholder sea colours and emoji until the island paintings exist.

## Island monster rosters (Dec 11, 2026)

- Each island lists its own regular monsters in `story.json` (`"monsters": [ids]`, 1 to 6, no bosses, no repeats; events may too). Its level stops take them in turn: first level the first monster, and so on, scaled to the island's sea tier. An island without a list falls back to a regular monster of its tier picked from the stop key.
- The roster Brad approved Dec 11: 3 per island, 15 kept monsters and 30 new ones (doc "Island monster roster"). New monsters carry `"islandOnly": true` in `monsters.json`: they are in `MONSTERS` (so battles and `getMonster` find them) but never in a chapter's list, so raids, the economy simulation and the fallback pool still see only the original 50. Their `realm` (2 x sea - 1) only sets their chapter.
- Mini-boss Kelp Horror (Sunken Ruins) renamed Kelp Grump; its stop id is unchanged.
- The server's `stopFight` must match the app's: redeploy functions whenever a roster changes.

## One world: Family Raid uses the island bosses (Dec 11, 2026)

- A new week's raid boss rotates through the island bosses of the seas that are out (`raidBossPool(STORY, currentChapter)`, trunk order, by ISO week number). Raid ids are the same as the boss's battle id, `map-<islandId>-<bossStopId>`; the raid screen shows that boss's map-art portrait.
- `findRaidBoss(STORY, id)` names a raid boss from either kind of id, so raids that started before the change (old pack boss ids such as `scorpion-king`) still show. A live event's `raidBossId` may be either kind too; a mini boss or regular monster is rejected.
- The old realms and chapters stay as internal data only (monster tiers, raid and drop tables, the economy simulation, 1.x import). No kid- or parent-facing text uses realm or chapter names; server messages say "sea".


## Event loops (Dec 14, 2026)

Seven daily events (one per weekday) and four weekly events that take turns, then repeat forever,
plus a season goal. Content is `content/packs/core/events.json` (pack key `loops`, validated by
`validateEventLoops`); rules are `packages/engine/src/eventLoops.ts`.

- **Switch:** `config/app.eventLoops = { daily: true|false, weekly: true|false }`. Missing or
  malformed = both off. The season runs with the weekly loop. No app update needed to turn on.
- **Calendar:** family time zone. Loop weeks run Monday-Sunday and count from Monday 2024-01-01,
  so the rotation doesn't reset at New Year. A season = one turn of the weekly loop (4 weeks).
- **Goals fit each kid:** `dailyTarget` / `weeklyTarget` shrink a goal to what the kid's own
  schedule can hold; a rest day rests the daily event (target 0); rest days count as met days for
  Every Day Hero.
- **Counting (server only):** an approved chore counts on the day the kid did it (completion
  period, else `submittedAt`); a won battle counts on the day it was won. Progress lives in
  `families/{fid}/eventProgress/{memberId}` (family-readable, server-written).
- **Bonuses:** paid once, in the same transaction, when the goal is met: Gold, Shards, chests
  (items auto-equip when better) and season titles. One ledger entry each:
  `event_{memberId}_{daily_YYYY-MM-DD | weekly_w<index> | season_s<index>}`, reason `event`.
  Never Stars (Stars buy the parents' real rewards).
- **Season:** finish `season.needed` (3) of the 4 weekly events: a tier-2 chest plus a badge;
  titles at 3, 6 and 13 badges.
- **Balance:** `simulate({ events: true })`; the balance test keeps every band with events on.

## Family goals (Dec 14, 2026)

A parent's own long-term goal ("New game console") counted by the game. Rules are
`packages/engine/src/familyGoals.ts`.

- **Kinds:** `chores` (optionally level N+), `stars` (earned since the goal started),
  `choreDays` (days of one chore, in total or in a row) and `choreTimes`. Several kids on one goal
  add up together. Counting starts the day the goal is made and stops after `endsOn`.
- **Days in a row:** daily chores step over due days, weekly chores week by week; rest days and
  days the chore isn't due never break it. `missRule`: `reset`, or `forgiveOne` (one missed day
  per Monday-Sunday week). `goalProgressNow` re-checks a run for days missed since.
- **Parent control:** change target, wording, kids or what it counts (the number reached so far
  is kept as a hand change); add or take away by hand (`adjustFamilyGoal`, never below 0; a hand
  change on a days-in-a-row goal drops when the streak breaks after it); mark given or reopen.
- **Privacy:** `families/{fid}/familyGoals/{gid}` is readable by parents only and written by the
  server only. On a shared kid device parents use `listFamilyGoals` with the PIN.
  `families/{fid}/goalBars/{gid}` (family-readable) holds numbers only and exists only while the
  parent turns on "Mystery goal" for kids. Both go with `deleteFamily` (recursive delete).
- **Callables (parent, or device + PIN):** `saveFamilyGoal`, `adjustFamilyGoal`,
  `setFamilyGoalGiven`, `deleteFamilyGoal`, `listFamilyGoals`. At most 10 goals going at once;
  title up to 60 characters, note up to 300 (one paragraph).
- **Counting:** on chore approval, in the same transaction as the reward.
