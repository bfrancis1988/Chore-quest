// PIN persistence: families/{fid}/private/pin = { hash, salt, algo, failures, lockedUntil } (no client access).
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/https';
import { db } from './admin';
import type { FamilyCaller } from './claims';
import { afterAttempt, attemptsLeft, hashPin, isLocked, verifyPinHash, type PinGuard, type PinHash } from './logic/pin';
import { asData, millis, nat, str } from './model';
import { pinRef } from './store';

export interface PinCheck {
  readonly ok: boolean;
  readonly attemptsLeft: number;
  /** Epoch ms the family is locked until, or null. */
  readonly lockedUntilMs: number | null;
  /** True when the family was already locked, so the PIN was not checked. */
  readonly refused: boolean;
}

export async function pinDocFields(pin: string): Promise<Record<string, unknown>> {
  const h = await hashPin(pin);
  return { hash: h.hash, salt: h.salt, algo: 'scrypt', failures: 0, lockedUntil: null, updatedAt: FieldValue.serverTimestamp() };
}

/** Check a PIN and update the family's lockout counters in one transaction. */
export async function checkFamilyPin(fid: string, pin: string): Promise<PinCheck> {
  const ref = pinRef(fid);
  return db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError('failed-precondition', 'no PIN set for this family', { reason: 'no-pin' });
    const d = asData(snap.data());
    const guard: PinGuard = { failures: nat(d['failures']), lockedUntilMs: millis(d['lockedUntil']) ?? 0 };
    const now = Date.now();
    if (isLocked(guard, now)) return { ok: false, attemptsLeft: 0, lockedUntilMs: guard.lockedUntilMs, refused: true };
    const stored: PinHash = { hash: str(d['hash']), salt: str(d['salt']) };
    const ok = await verifyPinHash(pin, stored);
    const next = afterAttempt(guard, ok, now);
    tx.update(ref, { failures: next.failures, lockedUntil: next.lockedUntilMs > 0 ? Timestamp.fromMillis(next.lockedUntilMs) : null });
    const locked = isLocked(next, now);
    return { ok, attemptsLeft: locked ? 0 : attemptsLeft(next), lockedUntilMs: locked ? next.lockedUntilMs : null, refused: false };
  });
}

export function lockedError(lockedUntilMs: number | null): HttpsError {
  return new HttpsError('resource-exhausted', 'too many wrong PINs, try again later', {
    reason: 'pin-locked',
    lockedUntil: lockedUntilMs,
    retryAfterMs: lockedUntilMs === null ? null : Math.max(0, lockedUntilMs - Date.now()),
  });
}

/** Throw unless the PIN is right (lockout counted). */
export async function requirePin(fid: string, pin: string): Promise<void> {
  const r = await checkFamilyPin(fid, pin);
  if (r.refused) throw lockedError(r.lockedUntilMs);
  if (!r.ok) {
    if (r.lockedUntilMs !== null) throw lockedError(r.lockedUntilMs);
    throw new HttpsError('permission-denied', 'wrong PIN', { reason: 'wrong-pin', attemptsLeft: r.attemptsLeft });
  }
}

/** Parent accounts act freely; a paired device must also send the correct parent PIN. */
export async function requireParentOrPin(caller: FamilyCaller, pin: string | undefined): Promise<void> {
  if (caller.role === 'parent') return;
  if (pin === undefined) throw new HttpsError('permission-denied', 'parent PIN required', { reason: 'pin-required' });
  await requirePin(caller.fid, pin);
}
