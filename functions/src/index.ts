// Chore Legends 2.0 Cloud Functions (2nd gen, us-central1). See README.md and docs/CONTRACT.md.
// globalOptions must load before any function is defined.
import './globalOptions';
export { createFamily, addKid, updateKid, createPairingCode, redeemPairingCode, verifyPin, setPin, claimLegacy, deleteFamily } from './callables/family';
export { decideCompletions, autoApproveCompletion } from './callables/completions';
export { startBattle, finishBattle } from './callables/battles';
export { mapAction } from './callables/map';
export { gearAction, requestReward, decideRedemption } from './callables/shop';
export { revenuecatWebhook, admobSsv } from './http/webhooks';
export { cleanupInactiveFamilies, rollWeek } from './scheduled';
