// Chore Legends 2.0 Cloud Functions (2nd gen, us-central1). See README.md and docs/CONTRACT.md.
// globalOptions must load before any function is defined.
import './globalOptions';
export { createFamily, addKid, makeGrownUpHero, updateKid, createPairingCode, redeemPairingCode, verifyPin, setPin, claimLegacy, deleteFamily, removeKid, createGrownUpInvite, redeemGrownUpInvite, removeGrownUp } from './callables/family';
export { decideCompletions, autoApproveCompletion } from './callables/completions';
export { startBattle, finishBattle } from './callables/battles';
export { mapAction } from './callables/map';
export { gearAction, requestReward, decideRedemption } from './callables/shop';
export { saveFamilyGoal, adjustFamilyGoal, setFamilyGoalGiven, deleteFamilyGoal, listFamilyGoals } from './callables/goals';
export { admobSsv } from './http/webhooks';
// revenuecatWebhook (./http/revenuecat) comes back when the Family Pass is wired; see that file.
export { cleanupInactiveFamilies, rollWeek } from './scheduled';
