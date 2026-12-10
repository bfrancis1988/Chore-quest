import { generateKeyPairSync, sign } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createKeyCache, parseSsvQuery, parseVerifierKeys, verifySsv, verifySsvSignature } from '../../src/logic/admob';

// A locally generated P-256 key pair stands in for Google's AdMob key.
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const PEM = publicKey.export({ type: 'spki', format: 'pem' }).toString();
const KEY_ID = '3335741209';

function signedQuery(params: string, keyId = KEY_ID): string {
  const sig = sign('sha256', Buffer.from(params, 'utf8'), { key: privateKey, dsaEncoding: 'der' });
  return `${params}&signature=${sig.toString('base64url')}&key_id=${keyId}`;
}

const PARAMS =
  'ad_network=5450213213286189855&ad_unit=1234567890&custom_data=fam123&reward_amount=1&reward_item=Courage&timestamp=1800000000000&transaction_id=123456789abcdef&user_id=';

const keys = async (id: string) => (id === KEY_ID ? PEM : null);

describe('AdMob SSV verification', () => {
  it('accepts a correctly signed callback and parses it', async () => {
    const v = await verifySsv(signedQuery(PARAMS), keys);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.params).toMatchObject({ customData: 'fam123', transactionId: '123456789abcdef', timestampMs: 1_800_000_000_000, rewardAmount: 1, adUnit: '1234567890' });
  });

  it('accepts a leading "?"', async () => {
    expect((await verifySsv(`?${signedQuery(PARAMS)}`, keys)).ok).toBe(true);
  });

  it('rejects tampered content', async () => {
    const q = signedQuery(PARAMS).replace('custom_data=fam123', 'custom_data=fam999');
    expect(await verifySsv(q, keys)).toEqual({ ok: false, status: 403, reason: 'bad signature' });
  });

  it('rejects a signature from another key', async () => {
    const other = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const sig = sign('sha256', Buffer.from(PARAMS), { key: other.privateKey, dsaEncoding: 'der' }).toString('base64url');
    expect((await verifySsv(`${PARAMS}&signature=${sig}&key_id=${KEY_ID}`, keys)).ok).toBe(false);
  });

  it('rejects unknown keys and malformed queries', async () => {
    expect(await verifySsv(signedQuery(PARAMS, '42'), keys)).toEqual({ ok: false, status: 403, reason: 'unknown key_id' });
    expect((await verifySsv(PARAMS, keys)).ok).toBe(false);
    expect(parseSsvQuery(`${PARAMS}&signature=abc`)).toEqual({ ok: false, reason: 'missing signature or key_id' });
  });

  it('never throws on a garbage key or signature', () => {
    expect(verifySsvSignature('x', Buffer.from('nope'), PEM)).toBe(false);
    expect(verifySsvSignature('x', Buffer.from('nope'), 'not a pem')).toBe(false);
  });

  it('parses verifier-keys.json', () => {
    const m = parseVerifierKeys({ keys: [{ keyId: 3335741209, pem: PEM, base64: 'x' }, { keyId: 'bad' }] });
    expect(m.get(KEY_ID)).toBe(PEM);
    expect(m.size).toBe(1);
    expect(parseVerifierKeys(null).size).toBe(0);
  });
});

describe('verifier key cache', () => {
  it('fetches once, refetches after the TTL or for an unknown key (rate limited)', async () => {
    let now = 0;
    let fetches = 0;
    const get = createKeyCache(
      async () => {
        fetches += 1;
        return new Map([[KEY_ID, PEM]]);
      },
      { ttlMs: 1000, minRefetchMs: 100, now: () => now },
    );
    now = 1;
    expect(await get(KEY_ID)).toBe(PEM);
    expect(await get(KEY_ID)).toBe(PEM);
    expect(fetches).toBe(1);
    expect(await get('other')).toBeNull(); // within minRefetch: no refetch
    expect(fetches).toBe(1);
    now = 500;
    expect(await get('other')).toBeNull(); // unknown key -> one refetch
    expect(fetches).toBe(2);
    now = 2000;
    await get(KEY_ID); // TTL passed
    expect(fetches).toBe(3);
  });
});
