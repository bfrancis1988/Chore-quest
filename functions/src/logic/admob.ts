// AdMob rewarded-ad server-side verification (SSV).
// Google signs the callback query string: the signed content is every query parameter before `&signature=`,
// and `signature` (web-safe base64, DER ECDSA over SHA-256) and `key_id` are always the last two parameters.
// Public keys: https://www.gstatic.com/admob/reward/verifier-keys.json -> { keys: [{ keyId, pem, base64 }] }.
import { createPublicKey, verify } from 'node:crypto';
import { asData } from '../model';

export const ADMOB_KEYS_URL = 'https://www.gstatic.com/admob/reward/verifier-keys.json';

export interface SsvParams {
  /** Exact bytes that were signed. */
  readonly message: string;
  readonly signature: Buffer;
  readonly keyId: string;
  readonly customData: string;
  readonly transactionId: string;
  readonly timestampMs: number | null;
  readonly rewardAmount: number | null;
  readonly rewardItem: string;
  readonly adUnit: string;
}

export type SsvParse = { readonly ok: true; readonly params: SsvParams } | { readonly ok: false; readonly reason: string };

/** Parse the raw query string (without the leading '?'). Must be the raw string as received: re-encoding breaks the signature. */
export function parseSsvQuery(rawQuery: string): SsvParse {
  const q = rawQuery.startsWith('?') ? rawQuery.slice(1) : rawQuery;
  const sigAt = q.indexOf('&signature=');
  if (sigAt < 0) return { ok: false, reason: 'missing signature' };
  const message = q.slice(0, sigAt);
  const all = new URLSearchParams(q);
  const tail = new URLSearchParams(q.slice(sigAt + 1));
  const signatureB64 = tail.get('signature');
  const keyId = tail.get('key_id');
  if (!signatureB64 || !keyId) return { ok: false, reason: 'missing signature or key_id' };
  const signature = Buffer.from(signatureB64, 'base64url');
  if (signature.length === 0) return { ok: false, reason: 'empty signature' };
  const ts = Number(all.get('timestamp'));
  const amount = Number(all.get('reward_amount'));
  return {
    ok: true,
    params: {
      message,
      signature,
      keyId,
      customData: all.get('custom_data') ?? '',
      transactionId: all.get('transaction_id') ?? '',
      timestampMs: Number.isFinite(ts) && ts > 0 ? ts : null,
      rewardAmount: Number.isFinite(amount) ? amount : null,
      rewardItem: all.get('reward_item') ?? '',
      adUnit: all.get('ad_unit') ?? '',
    },
  };
}

/** Verify an SSV signature against a PEM public key. */
export function verifySsvSignature(message: string, signature: Buffer, publicKeyPem: string): boolean {
  try {
    const key = createPublicKey(publicKeyPem);
    return verify('sha256', Buffer.from(message, 'utf8'), { key, dsaEncoding: 'der' }, signature);
  } catch {
    return false;
  }
}

/** keyId -> PEM from the verifier-keys.json body. */
export function parseVerifierKeys(body: unknown): Map<string, string> {
  const out = new Map<string, string>();
  const keys = asData(body)['keys'];
  if (!Array.isArray(keys)) return out;
  for (const k of keys) {
    const d = asData(k);
    const id = d['keyId'];
    const pem = d['pem'];
    if ((typeof id === 'number' || typeof id === 'string') && typeof pem === 'string') out.set(String(id), pem);
  }
  return out;
}

export type KeyFetcher = () => Promise<Map<string, string>>;

/**
 * Cached key lookup: keys are kept for `ttlMs` (24 h by default). An unknown key id triggers one refetch,
 * at most once per `minRefetchMs`, to pick up rotated keys.
 */
export function createKeyCache(fetchKeys: KeyFetcher, opts: { readonly ttlMs?: number; readonly minRefetchMs?: number; readonly now?: () => number } = {}) {
  const ttl = opts.ttlMs ?? 24 * 60 * 60 * 1000;
  const minRefetch = opts.minRefetchMs ?? 60 * 1000;
  const now = opts.now ?? Date.now;
  let keys = new Map<string, string>();
  let fetchedAt = 0;
  let inflight: Promise<void> | null = null;

  async function refresh(): Promise<void> {
    if (!inflight) {
      inflight = fetchKeys()
        .then((k) => {
          keys = k;
          fetchedAt = now();
        })
        .finally(() => {
          inflight = null;
        });
    }
    await inflight;
  }

  return async function getKey(keyId: string): Promise<string | null> {
    if (fetchedAt === 0 || now() - fetchedAt > ttl) await refresh();
    let pem = keys.get(keyId);
    if (!pem && now() - fetchedAt > minRefetch) {
      await refresh();
      pem = keys.get(keyId);
    }
    return pem ?? null;
  };
}

export async function fetchVerifierKeys(): Promise<Map<string, string>> {
  const res = await fetch(ADMOB_KEYS_URL);
  if (!res.ok) throw new Error(`verifier keys fetch failed: ${res.status}`);
  const body: unknown = await res.json();
  return parseVerifierKeys(body);
}

export type SsvVerdict = { readonly ok: true; readonly params: SsvParams } | { readonly ok: false; readonly status: 400 | 403; readonly reason: string };

/** Parse + verify. 400 for a malformed query, 403 for an unknown key or bad signature. */
export async function verifySsv(rawQuery: string, getKey: (keyId: string) => Promise<string | null>): Promise<SsvVerdict> {
  const parsed = parseSsvQuery(rawQuery);
  if (!parsed.ok) return { ok: false, status: 400, reason: parsed.reason };
  const pem = await getKey(parsed.params.keyId);
  if (!pem) return { ok: false, status: 403, reason: 'unknown key_id' };
  if (!verifySsvSignature(parsed.params.message, parsed.params.signature, pem)) return { ok: false, status: 403, reason: 'bad signature' };
  return { ok: true, params: parsed.params };
}

/** Max age of an SSV callback we still honor. */
export const SSV_MAX_AGE_MS = 24 * 60 * 60 * 1000;
