// Custom claims { fid, role: 'parent' | 'device', mid? } and the guards every callable uses.
import { HttpsError, type CallableRequest } from 'firebase-functions/https';
import { asData, str } from './model';

export type Role = 'parent' | 'device';

export interface FamilyClaims {
  readonly fid: string;
  readonly role: Role;
  /** Parents only: their member id (= their uid). */
  readonly mid?: string;
}

export interface Caller {
  readonly uid: string;
  readonly token: Readonly<Record<string, unknown>>;
}

export interface FamilyCaller extends Caller {
  readonly fid: string;
  readonly role: Role;
  readonly mid: string | null;
}

/** Read our claims from a decoded ID token; null when the user has none. */
export function parseClaims(token: Readonly<Record<string, unknown>>): FamilyClaims | null {
  const fid = token['fid'];
  const role = token['role'];
  if (typeof fid !== 'string' || fid.length === 0) return null;
  if (role !== 'parent' && role !== 'device') return null;
  const mid = token['mid'];
  return typeof mid === 'string' ? { fid, role, mid } : { fid, role };
}

export function signInProvider(token: Readonly<Record<string, unknown>>): string {
  return str(asData(token['firebase'])['sign_in_provider']);
}

export function requireSignedIn(req: CallableRequest<unknown>): Caller {
  if (!req.auth) throw new HttpsError('unauthenticated', 'sign in first');
  const token: Readonly<Record<string, unknown>> = req.auth.token;
  return { uid: req.auth.uid, token };
}

/** Parent or paired device of a family. */
export function requireFamily(req: CallableRequest<unknown>): FamilyCaller {
  const caller = requireSignedIn(req);
  const claims = parseClaims(caller.token);
  if (!claims) throw new HttpsError('permission-denied', 'not a member of a family', { reason: 'no-family' });
  return { ...caller, fid: claims.fid, role: claims.role, mid: claims.mid ?? null };
}

export function requireParent(req: CallableRequest<unknown>): FamilyCaller & { readonly role: 'parent' } {
  const c = requireFamily(req);
  if (c.role !== 'parent') throw new HttpsError('permission-denied', 'parents only', { reason: 'parent-only' });
  return { ...c, role: 'parent' };
}
