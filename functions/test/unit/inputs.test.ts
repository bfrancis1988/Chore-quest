import { HttpsError } from 'firebase-functions/https';
import { describe, expect, it } from 'vitest';
import {
  confirmMatches,
  parseRemoveKid,
  parseRedeemGrownUpInvite,
  parseAddKid,
  parseGearAction,
  parseCreateFamily,
  parseDecideCompletions,
  parseDecideRedemption,
  parseFinishBattle,
  parseRedeemPairingCode,
  parseSetPin,
  parseStartBattle,
  parseUpdateKid,
  parseVerifyPin,
} from '../../src/inputs';

function invalidArg(fn: () => unknown): string {
  try {
    fn();
  } catch (err) {
    expect(err).toBeInstanceOf(HttpsError);
    if (err instanceof HttpsError) {
      expect(err.code).toBe('invalid-argument');
      return err.message;
    }
  }
  throw new Error('expected invalid-argument');
}

describe('createFamily input', () => {
  const ok = { familyName: '  The Francis Crew ', parentNickname: 'Dad', pin: '1234', timeZone: 'America/Chicago' };

  it('accepts and trims valid input', () => {
    expect(parseCreateFamily(ok)).toEqual({ familyName: 'The Francis Crew', parentNickname: 'Dad', pin: '1234', timeZone: 'America/Chicago' });
  });

  it('rejects bad PINs', () => {
    for (const pin of ['123', '12345', 'abcd', 1234, ' 123', '12 4']) invalidArg(() => parseCreateFamily({ ...ok, pin }));
  });

  it('rejects unknown time zones and missing fields', () => {
    expect(invalidArg(() => parseCreateFamily({ ...ok, timeZone: 'Mars/Olympus' }))).toMatch(/time zone/);
    invalidArg(() => parseCreateFamily({ ...ok, familyName: '' }));
    invalidArg(() => parseCreateFamily({ ...ok, familyName: 'x'.repeat(41) }));
    invalidArg(() => parseCreateFamily({ ...ok, parentNickname: 'bad\u0007name' }));
    invalidArg(() => parseCreateFamily(null));
    invalidArg(() => parseCreateFamily('nope'));
    invalidArg(() => parseCreateFamily([1, 2]));
  });
});

describe('kid inputs', () => {
  it('addKid accepts all five classes and nothing else', () => {
    expect(parseAddKid({ nickname: 'Mia', heroClass: 'mage', gender: 'girl', ageBand: '7-9' })).toEqual({ nickname: 'Mia', heroClass: 'mage', gender: 'girl', ageBand: '7-9' });
    for (const heroClass of ['knight', 'mage', 'ranger', 'rogue', 'healer']) {
      expect(parseAddKid({ nickname: 'Mia', heroClass, gender: 'girl', ageBand: '7-9' }).heroClass).toBe(heroClass);
    }
    invalidArg(() => parseAddKid({ nickname: 'Mia', heroClass: 'paladin', gender: 'girl', ageBand: '7-9' }));
    invalidArg(() => parseAddKid({ nickname: 'Mia', heroClass: 'mage', gender: 'other', ageBand: '7-9' }));
    invalidArg(() => parseAddKid({ nickname: 'Mia', heroClass: 'mage', gender: 'girl', ageBand: '13-15' }));
  });

  it('updateKid needs at least one field and validates each', () => {
    expect(parseUpdateKid({ memberId: 'k1', weeklyTarget: 12, restDays: [6, 0] })).toEqual({ memberId: 'k1', weeklyTarget: 12, restDays: [0, 6] });
    expect(parseUpdateKid({ memberId: 'k1', weeklyTarget: null })).toEqual({ memberId: 'k1', weeklyTarget: null });
    invalidArg(() => parseUpdateKid({ memberId: 'k1' }));
    invalidArg(() => parseUpdateKid({ memberId: 'k1', weeklyTarget: 0 }));
    invalidArg(() => parseUpdateKid({ memberId: 'k1', restDays: [7] }));
    invalidArg(() => parseUpdateKid({ memberId: 'k1', restDays: [1, 1] }));
    invalidArg(() => parseUpdateKid({ memberId: '../x', nickname: 'A' }));
  });
});

describe('pairing, pin, decisions', () => {
  it('normalizes pairing codes', () => {
    expect(parseRedeemPairingCode({ code: 'abc-def' })).toEqual({ code: 'ABCDEF' });
    invalidArg(() => parseRedeemPairingCode({ code: 'ABC0EF' })); // 0 is not in the alphabet
    invalidArg(() => parseRedeemPairingCode({ code: 'ABCDE' }));
  });

  it('verifyPin / setPin', () => {
    expect(parseVerifyPin({ pin: '0000' })).toEqual({ pin: '0000' });
    expect(parseSetPin({ oldPin: '1111', newPin: '2222' })).toEqual({ oldPin: '1111', newPin: '2222' });
    invalidArg(() => parseSetPin({ oldPin: '1111' }));
  });

  it('decideCompletions', () => {
    expect(parseDecideCompletions({ ids: ['c_k_2026-12-09'], decision: 'approve' })).toEqual({ ids: ['c_k_2026-12-09'], decision: 'approve' });
    expect(parseDecideCompletions({ ids: ['a'], decision: 'reject', pin: '1234' })).toEqual({ ids: ['a'], decision: 'reject', pin: '1234' });
    invalidArg(() => parseDecideCompletions({ ids: [], decision: 'approve' }));
    invalidArg(() => parseDecideCompletions({ ids: ['a', 'a'], decision: 'approve' }));
    invalidArg(() => parseDecideCompletions({ ids: Array.from({ length: 51 }, (_, i) => `id${i}`), decision: 'approve' }));
    invalidArg(() => parseDecideCompletions({ ids: ['a/b'], decision: 'approve' }));
    invalidArg(() => parseDecideCompletions({ ids: ['a'], decision: 'maybe' }));
  });

  it('decideRedemption', () => {
    expect(parseDecideRedemption({ id: 'r1', decision: 'decline' })).toEqual({ id: 'r1', decision: 'decline' });
    invalidArg(() => parseDecideRedemption({ id: 'r1', decision: 'approve' }));
  });
});

describe('battle and shop inputs', () => {
  it('startBattle', () => {
    expect(parseStartBattle({ memberId: 'k1', monsterId: 'dust-bunny' })).toEqual({ memberId: 'k1', monsterId: 'dust-bunny', stop: null, patrol: false });
    expect(parseStartBattle({ memberId: 'k1', monsterId: 'dust-bunny', patrol: true }).patrol).toBe(true);
    invalidArg(() => parseStartBattle({ memberId: 'k1', monsterId: 'Dust Bunny' }));
    invalidArg(() => parseStartBattle({ memberId: 'k1', monsterId: 'x', patrol: 'yes' }));
  });

  it('finishBattle caps actions at 30 and checks each', () => {
    expect(parseFinishBattle({ battleId: 'b1', actions: ['strike', 'skill', 'companion'] }).actions).toHaveLength(3);
    expect(parseFinishBattle({ battleId: 'b1', actions: [] }).actions).toEqual([]);
    invalidArg(() => parseFinishBattle({ battleId: 'b1', actions: Array.from({ length: 31 }, () => 'strike') }));
    invalidArg(() => parseFinishBattle({ battleId: 'b1', actions: ['strike', 'flee'] }));
  });

  it('gearAction', () => {
    expect(parseGearAction({ memberId: 'k1', action: 'buy', slot: 'boots' })).toEqual({ memberId: 'k1', action: 'buy', slot: 'boots', tier: null, count: 1 });
    expect(parseGearAction({ memberId: 'k1', action: 'combine', slot: 'helmet', tier: 4 })).toMatchObject({ tier: 4 });
    expect(parseGearAction({ memberId: 'k1', action: 'salvage', slot: 'charm', tier: 1, count: 5 })).toMatchObject({ count: 5 });
    invalidArg(() => parseGearAction({ memberId: 'k1', action: 'buy', slot: 'helm' }));
    invalidArg(() => parseGearAction({ memberId: 'k1', action: 'steal', slot: 'boots' }));
    invalidArg(() => parseGearAction({ memberId: 'k1', action: 'equip', slot: 'boots' }));
    invalidArg(() => parseGearAction({ memberId: 'k1', action: 'equip', slot: 'boots', tier: 6 }));
    invalidArg(() => parseGearAction({ memberId: 'k1', action: 'salvage', slot: 'boots', tier: 1, count: 0 }));
  });
});

describe('deleteFamily confirmation', () => {
  it('matches the family name ignoring case and outer spaces', () => {
    expect(confirmMatches('  the francis crew ', 'The Francis Crew')).toBe(true);
    expect(confirmMatches('Francis', 'The Francis Crew')).toBe(false);
  });
});

describe('family goal inputs', () => {
  const good = { title: 'New game console', memberIds: ['kid1'], counts: 'chores', minDifficulty: 4, target: 100, showKid: true };

  it('accepts a parent goal with defaults filled in', async () => {
    const { parseSaveFamilyGoal } = await import('../../src/inputs.js');
    expect(parseSaveFamilyGoal(good).settings).toMatchObject({ note: '', choreId: null, daysMode: 'total', missRule: 'reset', endsOn: null, showKid: true });
  });

  it('rejects goals that cannot count', async () => {
    const { parseSaveFamilyGoal, parseAdjustFamilyGoal } = await import('../../src/inputs.js');
    expect(() => parseSaveFamilyGoal({ ...good, counts: 'choreDays' })).toThrow();
    expect(() => parseSaveFamilyGoal({ ...good, target: 0 })).toThrow();
    expect(() => parseSaveFamilyGoal({ ...good, memberIds: [] })).toThrow();
    expect(() => parseSaveFamilyGoal({ ...good, endsOn: 'soon' })).toThrow();
    expect(() => parseAdjustFamilyGoal({ goalId: 'g1', delta: 0 })).toThrow();
    expect(parseAdjustFamilyGoal({ goalId: 'g1', delta: -3, pin: '1234' })).toEqual({ goalId: 'g1', delta: -3, pin: '1234' });
  });
});

describe('parseRemoveKid', () => {
  it('needs the kid id and the typed name', () => {
    expect(parseRemoveKid({ memberId: 'kid1', confirm: 'Mia' })).toEqual({ memberId: 'kid1', confirm: 'Mia' });
    expect(() => parseRemoveKid({ memberId: 'kid1' })).toThrow();
    expect(() => parseRemoveKid({ confirm: 'Mia' })).toThrow();
  });
});

describe('parseRedeemGrownUpInvite', () => {
  it('normalizes the code and needs a nickname', () => {
    expect(parseRedeemGrownUpInvite({ code: 'abc-234', nickname: 'Mom' })).toEqual({ code: 'ABC234', nickname: 'Mom' });
    expect(() => parseRedeemGrownUpInvite({ code: 'ABC234' })).toThrow();
    expect(() => parseRedeemGrownUpInvite({ code: 'nope', nickname: 'Mom' })).toThrow();
  });
});
