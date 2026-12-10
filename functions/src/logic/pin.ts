// Parent PIN: scrypt hash with a random salt, constant-time compare, and the per-family lockout rule
// (5 failures -> 10 minutes). No Firestore here; see ../pinStore.ts for persistence.
import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto';

export const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1, keyLength: 32 } as const;
export const MAX_PIN_FAILURES = 5;
export const PIN_LOCKOUT_MS = 10 * 60 * 1000;

export interface PinHash {
  /** base64 */
  readonly hash: string;
  /** base64 */
  readonly salt: string;
}

function scrypt(password: string, salt: Buffer, keyLength: number, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCb(password, salt, keyLength, options, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

function derive(pin: string, salt: Buffer): Promise<Buffer> {
  const { N, r, p, keyLength } = SCRYPT_PARAMS;
  return scrypt(pin, salt, keyLength, { N, r, p, maxmem: 64 * 1024 * 1024 });
}

export async function hashPin(pin: string): Promise<PinHash> {
  const salt = randomBytes(16);
  const key = await derive(pin, salt);
  return { hash: key.toString('base64'), salt: salt.toString('base64') };
}

export async function verifyPinHash(pin: string, stored: PinHash): Promise<boolean> {
  const expected = Buffer.from(stored.hash, 'base64');
  const salt = Buffer.from(stored.salt, 'base64');
  if (expected.length !== SCRYPT_PARAMS.keyLength || salt.length === 0) return false;
  const actual = await derive(pin, salt);
  return timingSafeEqual(actual, expected);
}

// ---------------------------------------------------------------------------
// Lockout
// ---------------------------------------------------------------------------

export interface PinGuard {
  /** Consecutive failures since the last success or lockout. */
  readonly failures: number;
  /** Epoch ms until which PIN checks are refused (0 = not locked). */
  readonly lockedUntilMs: number;
}

export const OPEN_GUARD: PinGuard = { failures: 0, lockedUntilMs: 0 };

export function isLocked(guard: PinGuard, nowMs: number): boolean {
  return guard.lockedUntilMs > nowMs;
}

/** New guard state after an attempt. The 5th consecutive failure locks the family for 10 minutes. */
export function afterAttempt(guard: PinGuard, ok: boolean, nowMs: number): PinGuard {
  if (ok) return OPEN_GUARD;
  // A lock that has run out starts a fresh count.
  const failures = (guard.lockedUntilMs > 0 && guard.lockedUntilMs <= nowMs ? 0 : guard.failures) + 1;
  if (failures >= MAX_PIN_FAILURES) return { failures: 0, lockedUntilMs: nowMs + PIN_LOCKOUT_MS };
  return { failures, lockedUntilMs: 0 };
}

export function attemptsLeft(guard: PinGuard): number {
  return Math.max(0, MAX_PIN_FAILURES - guard.failures);
}
