import { describe, expect, it } from 'vitest';
import { MAX_PIN_FAILURES, OPEN_GUARD, PIN_LOCKOUT_MS, afterAttempt, attemptsLeft, hashPin, isLocked, verifyPinHash, type PinGuard } from '../../src/logic/pin';

describe('PIN hashing (scrypt)', () => {
  it('verifies the right PIN and rejects others', async () => {
    const h = await hashPin('4821');
    expect(await verifyPinHash('4821', h)).toBe(true);
    expect(await verifyPinHash('4822', h)).toBe(false);
    expect(await verifyPinHash('', h)).toBe(false);
  });

  it('uses a random salt per hash', async () => {
    const a = await hashPin('1234');
    const b = await hashPin('1234');
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
    expect(Buffer.from(a.salt, 'base64')).toHaveLength(16);
    expect(Buffer.from(a.hash, 'base64')).toHaveLength(32);
  });

  it('treats a damaged stored hash as a mismatch', async () => {
    expect(await verifyPinHash('1234', { hash: 'short', salt: 'c2FsdA==' })).toBe(false);
    expect(await verifyPinHash('1234', { hash: Buffer.alloc(32).toString('base64'), salt: '' })).toBe(false);
  });
});

describe('PIN lockout', () => {
  const t0 = 1_800_000_000_000;

  it('locks for 10 minutes on the 5th consecutive failure', () => {
    let g: PinGuard = OPEN_GUARD;
    for (let i = 1; i < MAX_PIN_FAILURES; i += 1) {
      g = afterAttempt(g, false, t0 + i);
      expect(isLocked(g, t0 + i)).toBe(false);
      expect(attemptsLeft(g)).toBe(MAX_PIN_FAILURES - i);
    }
    g = afterAttempt(g, false, t0 + 10);
    expect(isLocked(g, t0 + 10)).toBe(true);
    expect(g.lockedUntilMs).toBe(t0 + 10 + PIN_LOCKOUT_MS);
    expect(isLocked(g, t0 + 10 + PIN_LOCKOUT_MS - 1)).toBe(true);
    expect(isLocked(g, t0 + 10 + PIN_LOCKOUT_MS)).toBe(false);
  });

  it('a success resets the count', () => {
    let g = afterAttempt(afterAttempt(OPEN_GUARD, false, t0), false, t0);
    expect(g.failures).toBe(2);
    g = afterAttempt(g, true, t0);
    expect(g).toEqual(OPEN_GUARD);
  });

  it('after a lock expires the count starts again', () => {
    const locked: PinGuard = { failures: 0, lockedUntilMs: t0 };
    const g = afterAttempt(locked, false, t0 + 1);
    expect(g).toEqual({ failures: 1, lockedUntilMs: 0 });
  });
});
