import { describe, expect, it } from 'vitest';
import { authorizationMatches, decideRcEvent, parseRcBody, planForProduct, type RcEvent } from '../../src/logic/revenuecat';

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;

function body(event: Record<string, unknown>): unknown {
  return {
    api_version: '1.0',
    event: {
      id: 'evt1',
      app_user_id: 'fam123',
      entitlement_ids: ['family_pass'],
      product_id: 'chorelegends_annual',
      expiration_at_ms: NOW + 30 * DAY,
      event_timestamp_ms: NOW - 1000,
      period_type: 'TRIAL',
      store: 'APP_STORE',
      environment: 'PRODUCTION',
      ...event,
    },
  };
}

function ev(event: Record<string, unknown>): RcEvent {
  const e = parseRcBody(body(event));
  if (!e) throw new Error('bad event');
  return e;
}

function update(event: Record<string, unknown>) {
  const d = decideRcEvent(ev(event), null, NOW);
  if (d.kind !== 'update') throw new Error(`expected update, got ${d.reason}`);
  return d;
}

describe('RevenueCat event mapping', () => {
  it('purchase-like events activate until expiration', () => {
    for (const type of ['INITIAL_PURCHASE', 'RENEWAL', 'UNCANCELLATION', 'PRODUCT_CHANGE']) {
      const d = update({ type });
      expect(d.fid).toBe('fam123');
      expect(d.premium).toMatchObject({ active: true, plan: 'annual', expiresAtMs: NOW + 30 * DAY, willRenew: true, billingIssue: false });
    }
  });

  it('PRODUCT_CHANGE uses the new product', () => {
    expect(update({ type: 'PRODUCT_CHANGE', new_product_id: 'chorelegends_monthly' }).premium.plan).toBe('monthly');
  });

  it('lifetime purchase never expires', () => {
    const d = update({ type: 'NON_RENEWING_PURCHASE', product_id: 'chorelegends_lifetime', expiration_at_ms: null });
    expect(d.premium).toMatchObject({ active: true, plan: 'lifetime', expiresAtMs: null, willRenew: false });
  });

  it('cancellation keeps access until expiration; a refund (past or null expiration) ends it', () => {
    expect(update({ type: 'CANCELLATION' }).premium).toMatchObject({ active: true, willRenew: false });
    expect(update({ type: 'CANCELLATION', expiration_at_ms: NOW - 1 }).premium.active).toBe(false);
    expect(update({ type: 'CANCELLATION', expiration_at_ms: null, product_id: 'chorelegends_lifetime' }).premium.active).toBe(false);
  });

  it('billing issue keeps the grace period and flags it; expiration ends access', () => {
    expect(update({ type: 'BILLING_ISSUE', expiration_at_ms: NOW + DAY }).premium).toMatchObject({ active: true, billingIssue: true });
    expect(update({ type: 'BILLING_ISSUE', expiration_at_ms: NOW - DAY }).premium.active).toBe(false);
    expect(update({ type: 'EXPIRATION', expiration_at_ms: NOW - 1 }).premium).toMatchObject({ active: false, willRenew: false });
  });

  it('ignores tests, other entitlements, anonymous ids, unknown types, duplicates and stale events', () => {
    expect(decideRcEvent(ev({ type: 'TEST' }), null, NOW).kind).toBe('ignore');
    expect(decideRcEvent(ev({ type: 'RENEWAL', entitlement_ids: ['other'] }), null, NOW).kind).toBe('ignore');
    expect(decideRcEvent(ev({ type: 'RENEWAL', entitlement_ids: null }), null, NOW).kind).toBe('ignore');
    expect(decideRcEvent(ev({ type: 'RENEWAL', app_user_id: '$RCAnonymousID:abc' }), null, NOW).kind).toBe('ignore');
    expect(decideRcEvent(ev({ type: 'TRANSFER' }), null, NOW).kind).toBe('ignore');
    expect(decideRcEvent(ev({ type: 'RENEWAL' }), { lastEventId: 'evt1', lastEventAtMs: 0 }, NOW).kind).toBe('ignore');
    expect(decideRcEvent(ev({ type: 'RENEWAL', id: 'evt2' }), { lastEventId: 'evt9', lastEventAtMs: NOW }, NOW).kind).toBe('ignore');
    expect(decideRcEvent(ev({ type: 'RENEWAL', id: 'evt2' }), { lastEventId: 'evt9', lastEventAtMs: NOW - 5000 }, NOW).kind).toBe('update');
  });

  it('accepts the legacy single entitlement_id field', () => {
    expect(decideRcEvent(ev({ type: 'RENEWAL', entitlement_ids: undefined, entitlement_id: 'family_pass' }), null, NOW).kind).toBe('update');
  });

  it('rejects non-events', () => {
    expect(parseRcBody({})).toBeNull();
    expect(parseRcBody('x')).toBeNull();
    expect(parseRcBody({ event: { type: 'RENEWAL' } })).toBeNull();
  });

  it('maps product ids to plans', () => {
    expect(planForProduct('cl_pass_monthly', 'RENEWAL')).toBe('monthly');
    expect(planForProduct('cl_pass:p1y', 'RENEWAL')).toBe('annual');
    expect(planForProduct('cl_pass_lifetime', 'INITIAL_PURCHASE')).toBe('lifetime');
    expect(planForProduct('weird', 'RENEWAL')).toBe('weird');
    expect(planForProduct(null, 'RENEWAL')).toBeNull();
  });
});

describe('webhook authorization', () => {
  it('compares the header to the secret', () => {
    expect(authorizationMatches('s3cret-value', 's3cret-value')).toBe(true);
    expect(authorizationMatches('Bearer s3cret-value', 's3cret-value')).toBe(true);
    expect(authorizationMatches('s3cret-valuX', 's3cret-value')).toBe(false);
    expect(authorizationMatches('short', 's3cret-value')).toBe(false);
    expect(authorizationMatches(undefined, 's3cret-value')).toBe(false);
    expect(authorizationMatches('anything', '')).toBe(false);
  });
});
