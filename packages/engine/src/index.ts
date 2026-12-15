// @chore-legends/engine: pure game rules shared by the app and Cloud Functions.
// No React, no Firebase, no runtime dependencies. See README.md and docs/CONTRACT.md "Engine API".

export * from './types';
export * from './rewards';
export * from './hero';
export * from './gear';
export * from './random';
export * from './monsters';
export * from './battle';
export * from './raid';
export * from './time';
export * from './goals';
export * from './simulate';
export * from './content/chapters';
export * from './content/starterChores';
export * from './events';
export { validatePack, type ContentPack, type PackChapter, type PackGearItem, type PackMonster, type PackPet, type PackRealm, type PackStarterChore } from './content/pack';
export { CORE_PACK } from './content/pack.generated';
export * from './content/story';
export { EVENT_LOOPS, STORY } from './content/storyTree';
export { LEGACY_MONSTERS, LEGACY_REALM_NAMES, type LegacyMonster } from './content/legacyMonsters';
export * from './map';
export * from './eventLoops';
export * from './familyGoals';
