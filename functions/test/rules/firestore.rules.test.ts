// Security rules tests. Run with `npm run test:rules` (starts the Firestore emulator via firebase emulators:exec).
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestContext, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc, type Firestore } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const PROJECT_ID = 'demo-chore-legends';
const FID = 'famA';
const OTHER = 'famB';
const DAY = '2026-12-09';
const WEEK = '2026-W50';

let env: RulesTestEnvironment;

function hostPort(): { host: string; port: number } {
  const [host, port] = (process.env['FIRESTORE_EMULATOR_HOST'] ?? '127.0.0.1:8080').split(':');
  return { host: host ?? '127.0.0.1', port: Number(port ?? 8080) };
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { ...hostPort(), rules: readFileSync(join(process.cwd(), '..', 'firestore.rules'), 'utf8') },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

// rules-unit-testing hands back a compat Firestore; the modular API accepts it at runtime (documented usage).
const modular = (ctx: RulesTestContext): Firestore => ctx.firestore() as unknown as Firestore;
const parent = (fid = FID): Firestore => modular(env.authenticatedContext('parent1', { fid, role: 'parent', mid: 'parent1' }));
const device = (fid = FID): Firestore => modular(env.authenticatedContext('device1', { fid, role: 'device' }));
const stranger = (): Firestore => modular(env.authenticatedContext('nobody', {}));
const anon = (): Firestore => modular(env.unauthenticatedContext());

const choreData = (over: Record<string, unknown> = {}) => ({
  title: 'Make my bed',
  icon: '🛏️',
  difficulty: 1,
  assignees: ['kid1'],
  schedule: { type: 'daily' },
  autoApprove: false,
  active: true,
  createdAt: serverTimestamp(),
  ...over,
});

const rewardData = (over: Record<string, unknown> = {}) => ({
  title: 'Ice cream',
  icon: '🍦',
  starCost: 20,
  kind: 'treat',
  active: true,
  createdAt: serverTimestamp(),
  ...over,
});

const completion = (choreId: string, memberId: string, period: string, over: Record<string, unknown> = {}) => ({
  choreId,
  memberId,
  period,
  status: 'pending',
  submittedAt: serverTimestamp(),
  ...over,
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx: RulesTestContext) => {
    const db = modular(ctx);
    for (const fid of [FID, OTHER]) {
      await setDoc(doc(db, `families/${fid}`), {
        name: 'Fam',
        parentUids: ['parent1'],
        premium: { active: false, plan: null, expiresAt: null },
        settings: { timeZone: 'America/Chicago', autoApproveDefault: false },
      });
      await setDoc(doc(db, `families/${fid}/members/parent1`), { role: 'parent', nickname: 'Dad' });
      await setDoc(doc(db, `families/${fid}/members/kid1`), { role: 'kid', nickname: 'Mia', heroClass: 'mage', gender: 'girl', ageBand: '7-9', weeklyTarget: 15, restDays: [] });
      await setDoc(doc(db, `families/${fid}/members/kid2`), { role: 'kid', nickname: 'Sam', heroClass: 'knight', gender: 'boy', ageBand: '5-6', weeklyTarget: 10, restDays: [] });
      await setDoc(doc(db, `families/${fid}/heroes/kid1`), { level: 1, xp: 0, gold: 0, stars: 0, courage: 3 });
      await setDoc(doc(db, `families/${fid}/maps/kid1`), { island: 'hearthhaven', cleared: [], wind: 0 });
      await setDoc(doc(db, `families/${fid}/chores/bed`), { ...choreData(), createdAt: new Date() });
      await setDoc(doc(db, `families/${fid}/chores/trash`), { ...choreData({ title: 'Trash', assignees: ['kid1'], schedule: { type: 'weekly', days: [1] } }), createdAt: new Date() });
      await setDoc(doc(db, `families/${fid}/chores/off`), { ...choreData({ title: 'Old', active: false }), createdAt: new Date() });
      await setDoc(doc(db, `families/${fid}/rewards/icecream`), { ...rewardData(), createdAt: new Date() });
      await setDoc(doc(db, `families/${fid}/ledger/e1`), { memberId: 'kid1', reason: 'chore', delta: { xp: 1, gold: 1, stars: 1, courage: 1 } });
      await setDoc(doc(db, `families/${fid}/private/pin`), { hash: 'h', salt: 's', failures: 0 });
      await setDoc(doc(db, `families/${fid}/devices/device1`), { code: 'ABCDEF' });
    }
    await setDoc(doc(db, 'pairingCodes/ABCDEF'), { fid: FID, usedBy: null });
    await setDoc(doc(db, 'legacyImports/a@b.com'), { kids: [] });
    await setDoc(doc(db, 'config/app'), { adsEnabled: false, currentChapter: 1 });
  });
});

describe('family isolation', () => {
  it('members of a family can read it; others cannot', async () => {
    await assertSucceeds(getDoc(doc(parent(), `families/${FID}`)));
    await assertSucceeds(getDoc(doc(device(), `families/${FID}/heroes/kid1`)));
    await assertSucceeds(getDoc(doc(device(), `families/${FID}/ledger/e1`)));
    await assertSucceeds(getDoc(doc(device(), `families/${FID}/maps/kid1`)));
    await assertFails(getDoc(doc(device(OTHER), `families/${FID}/maps/kid1`)));
    await assertFails(getDoc(doc(parent(OTHER), `families/${FID}`)));
    await assertFails(getDoc(doc(device(OTHER), `families/${FID}/chores/bed`)));
    await assertFails(getDoc(doc(stranger(), `families/${FID}`)));
    await assertFails(getDoc(doc(anon(), `families/${FID}/members/kid1`)));
  });

  it('nobody reads the PIN doc, pairing codes or legacy imports', async () => {
    await assertFails(getDoc(doc(parent(), `families/${FID}/private/pin`)));
    await assertFails(getDoc(doc(device(), `families/${FID}/private/pin`)));
    await assertFails(getDoc(doc(parent(), 'pairingCodes/ABCDEF')));
    await assertFails(getDoc(doc(parent(), 'legacyImports/a@b.com')));
  });

  it('family goals are parent-only; event progress and goal bars are family-readable; none are client-writable', async () => {
    await assertSucceeds(getDoc(doc(parent(), `families/${FID}/familyGoals/g1`)));
    await assertFails(getDoc(doc(device(), `families/${FID}/familyGoals/g1`)));
    await assertFails(getDoc(doc(parent(OTHER), `families/${FID}/familyGoals/g1`)));
    await assertSucceeds(getDoc(doc(device(), `families/${FID}/goalBars/g1`)));
    await assertSucceeds(getDoc(doc(device(), `families/${FID}/eventProgress/kid1`)));
    await assertFails(getDoc(doc(device(OTHER), `families/${FID}/eventProgress/kid1`)));
    await assertFails(setDoc(doc(parent(), `families/${FID}/familyGoals/g1`), { title: 'Console' }));
    await assertFails(setDoc(doc(device(), `families/${FID}/eventProgress/kid1`), { badges: 99 }));
    await assertFails(setDoc(doc(parent(), `families/${FID}/goalBars/g1`), { current: 99 }));
  });

  it('device list is parent-only', async () => {
    await assertSucceeds(getDoc(doc(parent(), `families/${FID}/devices/device1`)));
    await assertFails(getDoc(doc(device(), `families/${FID}/devices/device1`)));
  });

  it('config/app is readable by any signed-in user, writable by none', async () => {
    await assertSucceeds(getDoc(doc(stranger(), 'config/app')));
    await assertSucceeds(getDoc(doc(device(), 'config/app')));
    await assertFails(getDoc(doc(anon(), 'config/app')));
    await assertFails(setDoc(doc(parent(), 'config/app'), { adsEnabled: true }));
  });
});

describe('family doc', () => {
  it('parents rename and change settings', async () => {
    await assertSucceeds(updateDoc(doc(parent(), `families/${FID}`), { name: 'New name' }));
    await assertSucceeds(updateDoc(doc(parent(), `families/${FID}`), { settings: { timeZone: 'Europe/London', autoApproveDefault: true } }));
  });

  it('nobody writes premium, parentUids, the PIN, or creates/deletes families', async () => {
    await assertFails(updateDoc(doc(parent(), `families/${FID}`), { 'premium.active': true }));
    await assertFails(updateDoc(doc(parent(), `families/${FID}`), { parentUids: ['parent1', 'evil'] }));
    await assertFails(updateDoc(doc(parent(), `families/${FID}`), { 'settings.pinHash': 'x' }));
    await assertFails(updateDoc(doc(parent(), `families/${FID}`), { name: '' }));
    await assertFails(updateDoc(doc(device(), `families/${FID}`), { name: 'Hacked' }));
    await assertFails(setDoc(doc(parent(), 'families/newFam'), { name: 'x' }));
    await assertFails(deleteDoc(doc(parent(), `families/${FID}`)));
  });
});

describe('members', () => {
  it('parents create kids and edit profile fields', async () => {
    await assertSucceeds(
      setDoc(doc(parent(), `families/${FID}/members/kid3`), { role: 'kid', nickname: 'Zoe', heroClass: 'ranger', gender: 'girl', ageBand: '10-12', createdAt: serverTimestamp() }),
    );
    await assertSucceeds(updateDoc(doc(parent(), `families/${FID}/members/kid1`), { nickname: 'Mimi', weeklyTarget: 12, restDays: [0, 6] }));
  });

  it('rejects bad profiles, role changes and device writes', async () => {
    await assertFails(updateDoc(doc(parent(), `families/${FID}/members/kid1`), { role: 'parent' }));
    await assertSucceeds(updateDoc(doc(parent(), `families/${FID}/members/kid1`), { heroClass: 'rogue' }));
    await assertFails(updateDoc(doc(parent(), `families/${FID}/members/kid1`), { heroClass: 'paladin' }));
    await assertFails(updateDoc(doc(parent(), `families/${FID}/members/kid1`), { restDays: [7] }));
    await assertFails(updateDoc(doc(parent(), `families/${FID}/members/kid1`), { nickname: 'x'.repeat(21) }));
    await assertFails(updateDoc(doc(parent(), `families/${FID}/members/kid1`), { email: 'kid@example.com' }));
    await assertFails(updateDoc(doc(device(), `families/${FID}/members/kid1`), { nickname: 'Hacker' }));
    await assertFails(
      setDoc(doc(parent(), `families/${FID}/members/p2`), { role: 'parent', nickname: 'Mom', heroClass: 'mage', gender: 'girl', ageBand: '7-9', createdAt: serverTimestamp() }),
    );
    await assertFails(deleteDoc(doc(parent(), `families/${FID}/members/kid1`)));
  });
});

describe('chores and rewards', () => {
  it('parents write valid chores and rewards', async () => {
    await assertSucceeds(setDoc(doc(parent(), `families/${FID}/chores/dishes`), choreData({ title: 'Dishes', difficulty: 3 })));
    await assertSucceeds(updateDoc(doc(parent(), `families/${FID}/chores/bed`), { autoApprove: true }));
    await assertSucceeds(deleteDoc(doc(parent(), `families/${FID}/chores/bed`)));
    await assertSucceeds(setDoc(doc(parent(), `families/${FID}/rewards/tv`), rewardData({ kind: 'screenTime', minutes: 30 })));
    await assertSucceeds(updateDoc(doc(parent(), `families/${FID}/rewards/icecream`), { starCost: 25 }));
  });

  it('rejects invalid chores/rewards and device writes', async () => {
    await assertFails(setDoc(doc(parent(), `families/${FID}/chores/x`), choreData({ difficulty: 6 })));
    await assertFails(setDoc(doc(parent(), `families/${FID}/chores/x`), choreData({ schedule: { type: 'hourly' } })));
    await assertFails(setDoc(doc(parent(), `families/${FID}/chores/x`), choreData({ gold: 1000 })));
    await assertFails(setDoc(doc(device(), `families/${FID}/chores/x`), choreData()));
    await assertFails(setDoc(doc(parent(), `families/${FID}/rewards/x`), rewardData({ starCost: 0 })));
    await assertFails(setDoc(doc(parent(), `families/${FID}/rewards/x`), rewardData({ kind: 'cash' })));
    await assertFails(setDoc(doc(device(), `families/${FID}/rewards/x`), rewardData()));
    await assertFails(setDoc(doc(parent(OTHER), `families/${FID}/chores/x`), choreData()));
  });
});

describe('completions', () => {
  it('a device creates a pending completion with the canonical id', async () => {
    await assertSucceeds(setDoc(doc(device(), `families/${FID}/completions/bed_kid1_${DAY}`), completion('bed', 'kid1', DAY)));
    await assertSucceeds(setDoc(doc(device(), `families/${FID}/completions/trash_kid1_${WEEK}`), completion('trash', 'kid1', WEEK)));
  });

  it('parents may also log a pending completion (one-phone families)', async () => {
    await assertSucceeds(setDoc(doc(parent(), `families/${FID}/completions/bed_kid1_${DAY}`), completion('bed', 'kid1', DAY)));
  });

  it('rejects anything but a fresh pending completion for an assigned kid', async () => {
    const d = device();
    await assertFails(setDoc(doc(d, `families/${FID}/completions/bed_kid1_${DAY}`), completion('bed', 'kid1', DAY, { status: 'approved' })));
    await assertFails(setDoc(doc(d, `families/${FID}/completions/wrong-id`), completion('bed', 'kid1', DAY)));
    await assertFails(setDoc(doc(d, `families/${FID}/completions/bed_kid2_${DAY}`), completion('bed', 'kid2', DAY))); // not assigned
    await assertFails(setDoc(doc(d, `families/${FID}/completions/bed_parent1_${DAY}`), completion('bed', 'parent1', DAY))); // not a kid
    await assertFails(setDoc(doc(d, `families/${FID}/completions/nope_kid1_${DAY}`), completion('nope', 'kid1', DAY))); // no chore
    await assertFails(setDoc(doc(d, `families/${FID}/completions/off_kid1_${DAY}`), completion('off', 'kid1', DAY))); // inactive
    await assertFails(setDoc(doc(d, `families/${FID}/completions/bed_kid1_${WEEK}`), completion('bed', 'kid1', WEEK))); // daily needs a day
    await assertFails(setDoc(doc(d, `families/${FID}/completions/trash_kid1_${DAY}`), completion('trash', 'kid1', DAY))); // weekly needs a week
    await assertFails(setDoc(doc(d, `families/${FID}/completions/bed_kid1_2026-1-9`), completion('bed', 'kid1', '2026-1-9')));
    await assertFails(setDoc(doc(d, `families/${FID}/completions/bed_kid1_${DAY}`), completion('bed', 'kid1', DAY, { submittedAt: new Date(0) })));
    await assertFails(setDoc(doc(d, `families/${FID}/completions/bed_kid1_${DAY}`), completion('bed', 'kid1', DAY, { reward: { gold: 999 } })));
    await assertFails(setDoc(doc(device(OTHER), `families/${FID}/completions/bed_kid1_${DAY}`), completion('bed', 'kid1', DAY)));
    await assertFails(setDoc(doc(stranger(), `families/${FID}/completions/bed_kid1_${DAY}`), completion('bed', 'kid1', DAY)));
  });

  it('completions cannot be updated or deleted from the client', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(modular(ctx), `families/${FID}/completions/bed_kid1_${DAY}`), { ...completion('bed', 'kid1', DAY), submittedAt: new Date() });
    });
    await assertFails(updateDoc(doc(device(), `families/${FID}/completions/bed_kid1_${DAY}`), { status: 'approved' }));
    await assertFails(updateDoc(doc(parent(), `families/${FID}/completions/bed_kid1_${DAY}`), { status: 'approved' }));
    await assertFails(deleteDoc(doc(device(), `families/${FID}/completions/bed_kid1_${DAY}`)));
    // Re-creating an existing id is an update, so it is denied too.
    await assertFails(setDoc(doc(device(), `families/${FID}/completions/bed_kid1_${DAY}`), completion('bed', 'kid1', DAY)));
  });

  it('a rejected completion can be resubmitted as a fresh pending one, nothing else', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(modular(ctx), `families/${FID}/completions/bed_kid1_${DAY}`), {
        ...completion('bed', 'kid1', DAY), status: 'rejected', submittedAt: new Date(), decidedAt: new Date(), decidedBy: 'parent1',
      });
    });
    await assertFails(setDoc(doc(device(), `families/${FID}/completions/bed_kid1_${DAY}`), completion('bed', 'kid1', DAY, { status: 'approved' })));
    await assertFails(updateDoc(doc(device(), `families/${FID}/completions/bed_kid1_${DAY}`), { status: 'pending' }));
    await assertSucceeds(setDoc(doc(device(), `families/${FID}/completions/bed_kid1_${DAY}`), completion('bed', 'kid1', DAY)));
    // Now pending again: a second overwrite is denied.
    await assertFails(setDoc(doc(device(), `families/${FID}/completions/bed_kid1_${DAY}`), completion('bed', 'kid1', DAY)));
  });
});

describe('server-only collections', () => {
  const serverOnly = ['heroes/kid1', 'maps/kid1', 'ledger/e2', 'raids/2026-W50', 'battles/b1', 'redemptions/r1', 'mastery/bed_kid1', 'adRewards/2026-12-09', 'devices/x', 'private/pin'];

  it('no client writes, parent or device', async () => {
    for (const p of serverOnly) {
      await assertFails(setDoc(doc(parent(), `families/${FID}/${p}`), { gold: 9999 }));
      await assertFails(setDoc(doc(device(), `families/${FID}/${p}`), { gold: 9999 }));
    }
    await assertFails(updateDoc(doc(parent(), `families/${FID}/heroes/kid1`), { gold: 9999 }));
    await assertFails(deleteDoc(doc(parent(), `families/${FID}/ledger/e1`)));
    await assertFails(setDoc(doc(device(), 'pairingCodes/ZZZZZZ'), { fid: FID }));
    await assertFails(setDoc(doc(parent(), 'legacyImports/x@y.com'), { kids: [] }));
  });
});
