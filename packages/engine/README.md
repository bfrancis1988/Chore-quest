# @chore-legends/engine

Pure TypeScript game rules for Chore Legends 2.0: rewards, levels, gear, pet, deterministic battles, Family Raid, week ids, weekly goal, mastery, chapter content, starter chores and an economy simulation. It is used by both the Expo app and the Cloud Functions, so the server can re-check anything the app shows.

- No React, no Firebase, no runtime dependencies. TypeScript strict, no `any`.
- Compiled with `tsc` to `dist/` as CommonJS plus `.d.ts` (`main: dist/index.js`, `types: dist/index.d.ts`). Works from Node 22 (CJS `require` or ESM named imports) and Metro.
- Spec: `docs/CONTRACT.md`, section "Engine API". If this package and the contract disagree, fix one of them in the same change.

```sh
npm run typecheck   # tsc --noEmit (src + tests)
npm test            # vitest run
npm run build       # tsc -p tsconfig.build.json -> dist/
```

Install note: inside this repo, a plain `npm install` in `packages/engine` resolves to the root workspace. To install this package alone, run `npm install --prefix . --no-workspaces` here.

## API

Everything is exported from the package root.

### Types
`Difficulty` (1-5), `HeroClass` (`knight | mage | ranger`, plus locked `rogue | healer`), `PlayableHeroClass`, `Gender`, `AgeBand` (`5-6 | 7-9 | 10-12`), `GearSlot`, `GearTier` (0-3, 0 = starter), `BuyableGearTier`, `HeroGear`, `PetStage` (0-3), `MonsterTier` (1-5), `Wallet { xp, gold, stars, courage }`, `Weekday` (0 = Sunday ... 6 = Saturday), `ChoreSchedule { type: 'daily' | 'weekly' | 'once', days? }`.

### Rewards and progression
| Export | What it does |
| --- | --- |
| `choreReward(d, { masteryMultiplier? })` | `{ xp, gold, stars, courage, raidDamage }`, see the table below. Throws `RangeError` for a bad difficulty. |
| `COURAGE_CAP` (10), `COURAGE_OVERFLOW_GOLD` (5), `addCourage(current, amount)` | `{ courage, overflowGold }`. Each point over 10 becomes 5 Gold. |
| `xpToNext(level)`, `totalXpForLevel(level)`, `levelForXp(totalXp)` | Curve 150 + 50 x level. `levelForXp` returns `{ level, intoLevel, toNext }` where `toNext` is the size of the current level (XP still needed = `toNext - intoLevel`). |
| `heroStats(level, heroClass, gear)` | `{ maxHp, attack, defense, skill, critChance }`. |
| `HERO_CLASSES`, `PLAYABLE_CLASSES`, `isPlayableClass` | Validate `addKid` input with `isPlayableClass`. |
| `GEAR_SLOTS`, `STARTER_GEAR`, `GEAR_PRICES` (150/400/900), `FULL_GEAR_SET_COST` (5,800), `GEAR_BONUSES` | Gear data. |
| `canBuyGear(heroGear, slot, tier, gold)` | `true` if `tier` is the next tier for that slot and gold is enough. |
| `checkGearPurchase(heroGear, slot, tier, gold)` | Same check with a reason: `{ ok: true, price }` or `{ ok: false, reason: 'invalid-slot' | 'invalid-tier' | 'already-owned' | 'tier-out-of-order' | 'not-enough-gold', price }`. |
| `hasFullGear(gear)` | Every slot at tier 3. |
| `petStage(lifetimeApprovedChores)`, `PET_STAGE_THRESHOLDS`, `PET_STAGE_NAMES`, `companionDamage(stage)` | Egg 0, Hatchling 25, Companion 75, Guardian 150. Companion move = 4 + 3 x stage. |

### Battles (deterministic)
| Export | What it does |
| --- | --- |
| `mulberry32(seed)`, `mulberry32Step(state)`, `normalizeSeed(seed)` | PRNG. Battles store the 32-bit state, so `BattleState` is plain JSON. |
| `MonsterDef`, `ScaledMonster`, `scaleMonster(monster, heroLevel)` | Battle stats for a hero level (see balance notes). |
| `HeroSnapshot { level, heroClass, gear, petStage }` | What `startBattle` stores. Stats are derived from it, never sent by the client. |
| `createBattle({ seed, hero, monster })` | New `BattleState`. |
| `applyAction(state, 'strike' | 'skill' | 'companion')` | Hero acts, then the monster if alive. Returns a new state (input not mutated). Throws `BattleError` for a move that is not allowed. |
| `availableActions(state)`, `canUseSkill`, `canUseCompanion` | For the battle UI. |
| `replayBattle(seed, hero, monster, actions)` | `{ won, status, turns, log, state }`. Throws `BattleError('too-many-actions')` above 30 actions and `BattleError` for any illegal move, including any action after the battle ended. |
| `battleRewards(monster, won)` | `{ xp, gold, shards }`. A loss pays 50% gold, 25% xp, no shards. |
| `smartAction`, `autoBattle(input, policy?)` | Auto-play (skill when ready, companion once, else strike). Used by tests and `simulate`. Could back an "auto battle" button. |
| `checkBattleStart({ courage, lastPatrolDay }, today, patrol)` | `{ ok: true, courageCost: 0 | 1, usesPatrol }` or `{ ok: false, reason: 'patrol-used-today' | 'not-enough-courage' }`. |
| Constants | `MAX_BATTLE_ACTIONS` (30), `SKILL_COOLDOWN` (2), `BATTLE_COURAGE_COST` (1), `BASE_CRIT_CHANCE` (0.10), `RANGER_CRIT_CHANCE` (0.15), `SKILL_ATTACK_MULTIPLIER` (1.8), `BATTLE_REWARDS`, `MONSTER_SCALING`, `EXPECTED_GEAR_TIER`, `CHAPTER_RECOMMENDED_LEVEL`. |

`BattleError.code` is one of `battle-over | invalid-action | skill-on-cooldown | companion-unavailable | too-many-actions`.

### Family Raid
`raidTarget(ageBand)` (10/15/20), `raidHp(targets)` (sum x 20), `raidDamageCap(target)` (round(target x 20 x 1.2)), `createRaid({ weekId, bossId, targets })`, `applyRaidDamage(raid, memberId, dmg)` returning `{ raid, applied, defeatedNow }`, `RaidState`, `RAID_HP_PER_TARGET_CHORE`, `RAID_CAP_MULTIPLIER`.

### Time
`isoWeekId(date, timeZone)` gives `'YYYY-Www'` in the family's IANA time zone (via `Intl.DateTimeFormat`). Also `localDayId(date, tz)` (`'YYYY-MM-DD'`), `localWeekday(date, tz)`, `localDate(date, tz)`, `isoWeekOfDate(y, m, d)`, `isValidTimeZone(tz)`. `date` may be a `Date` or epoch milliseconds.

### Weekly goal and mastery
`weeklyGoalMet(metDays)` (>= 5), `countMetDays(approvedDays, restDays)` (union, so a rest day with a chore counts once), `WEEKLY_GOAL_DAYS`, `updateMastery(history, alreadyMastered?)` returning `{ mastered, newlyMastered, streak }`, `MasteryWeek { weekId, scheduled, approved }`, `MASTERY_WEEKS` (4), `MASTERY_GOLD_MULTIPLIER` (0.5), `masteryMultiplier(mastered)`, `masteryTitle(choreTitle)`, `occurrencesPerWeek(schedule)`.

### Content
`CHAPTERS` (5 chapters: `id, name, blurb, realms, recommendedLevel, monsters (10), raidBossId`), `MONSTERS` (all 50 as `MonsterDef`), `REALM_NAMES`, `getMonster(id)`, `getChapter(id)`, `chapterForLevel(level)`, `monsterIdFromName(name)`, `STARTER_CHORES`, `starterChoresFor(ageBand)`, `LEGACY_MONSTERS`, `LEGACY_REALM_NAMES` (raw 1.x data, for reference and legacy import only).

| # | Chapter | Realms | Raid boss |
| --- | --- | --- | --- |
| 1 | The Dust Bunny Uprising | Forest of Chores, Caverns of Tidying | Scorpion King |
| 2 | The Big Chill Cleanup | Volcano of Dishes, Frozen Laundry Peaks | Night Stalker |
| 3 | The Soggy Spell | The Homework Citadel, Bubble Bath Bay | Kraken Lord |
| 4 | The Sky-High Scramble | Burnt Toast Volcano, Clothesline Cloud Kingdom | High Aeromancer |
| 5 | Legends of the Lost Socks | Toy Hoard Mountain, The Lost Sock Void | Void Monarch |

Realms 1-5 keep their 1.x names. Realms 6-10 are new. Note: some 1.x realm names don't match their monsters (realm 2 "Caverns of Tidying" has desert monsters, realm 3 "Volcano of Dishes" has ice monsters). They were kept as they shipped.

### Simulation
`simulate({ days, choresPerDay, avgDifficulty, battlesPerDay, heroClass?, seed?, policy?, buyGear?, masteryMultiplier?, startingCourage? })` returns `{ days: SimDay[], levelReachedDay, fullGearDay }`. It runs real engine battles against the chapter that matches the hero's level, takes the free Patrol plus courage battles, converts courage overflow to gold, and buys the cheapest next gear upgrade as soon as it can afford one. Fractional rates are spread evenly (3.5 chores a day alternates 3 and 4).

## Reward table

Chores (`choreReward`):

| Difficulty | XP | Gold | Gold (mastered x0.5) | Stars | Courage | Raid damage |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 20 | 10 | 5 | 1 | 1 | 10 |
| 2 | 40 | 20 | 10 | 2 | 1 | 20 |
| 3 | 60 | 30 | 15 | 3 | 1 | 30 |
| 4 | 80 | 40 | 20 | 4 | 2 | 40 |
| 5 | 100 | 50 | 25 | 5 | 2 | 50 |

Battles (`battleRewards`, tier = chapter):

| Tier | Regular win (xp / gold / shards) | Boss win | Regular loss | Boss loss |
| --- | --- | --- | --- | --- |
| 1 | 6 / 8 / 1 | 18 / 24 / 3 | 1 / 4 / 0 | 4 / 12 / 0 |
| 2 | 9 / 11 / 1 | 27 / 33 / 3 | 2 / 5 / 0 | 6 / 16 / 0 |
| 3 | 12 / 14 / 1 | 36 / 42 / 3 | 3 / 7 / 0 | 9 / 21 / 0 |
| 4 | 15 / 17 / 1 | 45 / 51 / 3 | 3 / 8 / 0 | 11 / 25 / 0 |
| 5 | 18 / 20 / 1 | 54 / 60 / 3 | 4 / 10 / 0 | 13 / 30 / 0 |

Losses round down.

Gear: 150 / 400 / 900 Gold per slot for tiers 1 / 2 / 3. The full set costs 5,800.
Gear bonuses by tier 1/2/3: weapon +3/+7/+12 attack, armor +2/+5/+9 defense, helm +10/+25/+45 HP, charm +5%/+10%/+15% skill.

## Balance notes

### Hero stats
Base stats at level L: HP 60 + 12L, attack 6 + 3L, defense 2 + L. Gear is added first, then the class bonus: knight x1.2 HP and +2 defense, ranger x1.1 attack (rounded) with 15% crit, mage +25% skill. Skill = round(attack x 1.8 x (1 + mage 0.25 + charm)). Crits double strike and skill damage. The companion does fixed damage, ignores defense and never crits.

### Monster scaling (`scaleMonster`)
The 1.x stats are ignored. Each monster is built against a reference hero of the same level, with no class bonus and the gear tier expected for its chapter (`EXPECTED_GEAR_TIER`: chapter 1 = starter, 2 = tier 1, 3 = tier 2, 4-5 = tier 3):

- defense = ref attack x (0.15 + 0.01 x (tier - 1))
- HP = (ref attack - defense) x strikes, with strikes = 5 + 0.1 x (tier - 1) for regulars and 9.3 + 0.1 x (tier - 1) for bosses
- attack = ref defense + ref HP x hit fraction, with 0.07 + 0.0075 x (tier - 1) for regulars and 0.075 + 0.0075 x (tier - 1) for bosses

Results over 120 seeds per case, all 3 classes, at the recommended level and +4 levels, with tier-matched gear:

| Fight | Strike-spam: average actions | Smart play: average actions | Win rate | Hero HP left |
| --- | --- | --- | --- | --- |
| Regular | 4.5 - 5.6 (max 6) | 3.5 - 3.9 (max 4) | 100% | 54 - 90% |
| Boss | 7.1 - 9.2 (max 10) | 6.0 - 6.8 (max 7) | 100% | 13 - 80% (smart play: 42 - 80%) |

- A fresh level-1 hero with starter gear beats every chapter 1 regular by strike-spam in 3-5 actions.
- A hero whose gear is behind the expected tier slows down. A starter-gear hero in chapter 4-5 still beats regulars, but wins bosses only about 35-60% of the time. Gear is what opens the later chapters.
- Because monsters scale with the hero's level, extra levels alone don't make old chapters trivial. Gear above the expected tier does.
- HP and attack rise with tier at any fixed level. Bosses always hit at least as hard as regulars.
- A rare skill crit can end a regular fight in 1-2 actions (mage or ranger with smart play). That is intended.

### Economy (`simulate`, 4 chores/day at d=2, 1 Patrol + 1 Courage battle = 2 battles/day)
- Level 10 on day 20 (target 18-26). Level 15 on day 40. Level 20 on day 65.
- Full gear set on day 46 (target 35-55).
- Tests also hold the targets for every class, both play styles and 1-5 battles a day: level 10 on days 17-22, full gear on days 36-50. With no battles at all, full gear arrives on day 59. That is outside the target, but such a kid still makes progress.
- Daily income for that kid is about 80 chore Gold, plus about 15 Gold from courage overflow once courage is capped, plus about 25 Gold from battles.

### Tuning log
- **Battle gold and XP (tuned).** The first guess, regular win = 10 + 5/tier XP and 16 + 4/tier Gold, put the typical kid at level 10 on day 19 and full gear on day 38, at the low edge of both targets. With 3+ battles a day it failed both (level 10 on day 17, full gear on day 34). Battle rewards were cut to **6 + 3/tier XP and 8 + 3/tier Gold** (boss x3). Chores stay the main income, and the targets now hold from 1 to 5 battles a day.
- **Boss HP.** Tuned to 9.3 + 0.1/tier strikes. Strike-spam moves in whole strikes, so at 10 or more strikes it averaged above 10 actions in chapters 4-5. Below about 9, smart play dropped under 6 actions.
- **Monster defense ramp.** Lowered from 0.03 to 0.01 per tier, and HP now uses the unrounded reference damage. Before that, tier-5 monsters showed less HP than tier 4, because tiers 4 and 5 share gear tier 3.
- **Monster hit size.** Bosses had a lower hit fraction than regulars, so their attack looked weaker on screen. Bosses now use the higher fraction.

## Choices made where the contract is ambiguous

1. **Monster level = hero level.** `scaleMonster(monster, heroLevel)` scales to the hero's level as passed in. Chapter difficulty comes from the tier (higher defense, HP and hit size) and from the gear tier the scaling assumes. A hero ahead on gear wins faster.
2. **Tier = chapter number** (1-5). Both realms in a chapter share a tier, so the two bosses in a chapter have the same stats.
3. **Skill cooldown**: after a skill, two other actions must come before the next skill (skill, X, X, skill).
4. **Crits** apply to strike and skill. The companion move never crits, ignores defense, and the monster still attacks after it. Monsters never crit, and their attacks have no randomness.
5. **30-action limit**: if the monster is still standing after the 30th hero action, the battle is **lost** (`endReason: 'out-of-actions'`). `replayBattle` throws above 30 actions. It also throws on any action after the battle ended, so clients must stop sending actions once `status` is no longer `'open'`. A replay that ends while still `'open'` returns `won: false`.
6. **Battle rewards** depend only on monster tier and boss flag. Loss amounts round down.
7. **Shards**: regular win 1, boss win 3, loss 0. The contract never says what shards buy, and Firestore has no field for them yet (see below).
8. **`levelForXp().toNext`** is the size of the current level, not the XP remaining.
9. **Gear bonuses are added before class bonuses** (knight's +20% HP includes the helm). Locked classes (rogue, healer) get no class bonus.
10. **Courage above the cap**: a stored value already over 10 is never lowered, and all new courage overflows. Engine math never produces this.
11. **Raid**: a kid with no entry in `caps` deals 0 damage. HP never goes below 0, and damage after a defeat is ignored. `defeatedNow` is true only on the defeating hit.
12. **Weekly goal**: `weeklyGoalMet` takes a count of met days. Use `countMetDays(approvedDays, restDays)` so a rest day that also had a chore is not counted twice.
13. **Mastery**: history is per chore, per kid, one entry per ISO week, sorted by `weekId`. A week with `scheduled: 0` (or a missing week) neither counts toward nor breaks a streak. A week where approved < scheduled resets the streak. Mastery is permanent: any 4-week perfect run, or `alreadyMastered`, keeps it on. `newlyMastered` is true when the latest week finished the first run.
14. **Weekdays** use the JS `getDay` order (0 = Sunday) for `schedule.days` and rest days.
15. **Raw 1.x data**: the monsters and realm names are copied into `src/content/legacyMonsters.ts`. The 1.x AdMob ids in the source JSON are not game content and were not copied.

## Notes for Cloud Functions and app builders

- **Battles**: `startBattle` should save the `HeroSnapshot` (level, class, gear, petStage) with the seed and return it. `finishBattle` should call `replayBattle(seed, snapshot, getMonster(monsterId)!, actions)` with the stored snapshot, not the hero's current values, then grant `battleRewards(monster, won)` once. Map `BattleError` to `invalid-argument`.
- **Patrol and courage**: use `checkBattleStart(hero, localDayId(now, family.settings.timeZone), patrol)`, then set `lastPatrolDay` or spend 1 courage.
- **Chore approval order**: compute `choreReward(d, { masteryMultiplier })`, then `addCourage` (overflow goes into gold), raid damage via `applyRaidDamage` (store `applied`, not the raw amount), lifetime chores and `petStage`, then mastery via `updateMastery` (add `masteryTitle(title)` to `titles[]` only when `newlyMastered` and the title isn't already there).
- **Gear**: `buyGear` should use `checkGearPurchase` and map the reason to `failed-precondition`. Gold is always checked on the server.
- **Raid docs**: `createRaid({ weekId: isoWeekId(now, tz), bossId: chapter.raidBossId, targets })`. Set `defeatedAt` with a server timestamp when `defeatedNow` is true. If a kid joins mid-week, add `caps[mid] = raidDamageCap(target)`. Without that entry their chores won't hurt the boss.
- **Shards** are returned by `battleRewards` but are not in `Wallet` or the `heroes` doc yet. Add a field, or ignore them until a use is decided.
- **Time zones**: always pass `family.settings.timeZone` and validate it with `isValidTimeZone` in `createFamily`. Hermes supports `Intl.DateTimeFormat` with `timeZone`.
- **Determinism**: battle math uses integer HP and `Math.imul`-based PRNG, so app and server get identical results. Pinned first values for seed 42 are tested.
- **App UI**: `availableActions(state)` drives the buttons. The `log` entries (hero then monster, per turn) drive animations. `CHAPTERS[i].recommendedLevel` can label the map.
