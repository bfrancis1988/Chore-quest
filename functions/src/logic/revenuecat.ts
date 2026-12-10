// RevenueCat webhook -> families/{fid}.premium. Pure mapping; the HTTP handler does auth and the write.
// app_user_id = fid, entitlement `family_pass`.
import { timingSafeEqual } from 'node:crypto';
import { asData, strArray, strOrNull, type Premium } from '../model';

export const ENTITLEMENT_ID = 'family_pass';

export type RcEventType =
  | 'INITIAL_PURCHASE'
  | 'RENEWAL'
  | 'NON_RENEWING_PURCHASE'
  | 'PRODUCT_CHANGE'
  | 'UNCANCELLATION'
  | 'CANCELLATION'
  | 'EXPIRATION'
  | 'BILLING_ISSUE';

const HANDLED: readonly RcEventType[] = [
  'INITIAL_PURCHASE',
  'RENEWAL',
  'NON_RENEWING_PURCHASE',
  'PRODUCT_CHANGE',
  'UNCANCELLATION',
  'CANCELLATION',
  'EXPIRATION',
  'BILLING_ISSUE',
];

export interface RcEvent {
  readonly id: string;
  readonly type: string;
  readonly appUserId: string;
  readonly entitlementIds: string[];
  readonly productId: string | null;
  readonly newProductId: string | null;
  readonly expirationAtMs: number | null;
  readonly eventTimestampMs: number;
  readonly periodType: string | null;
  readonly store: string | null;
  readonly environment: string | null;
}

function msOrNull(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** Parse the webhook body ({ api_version, event: {...} }). Returns null when it isn't an event. */
export function parseRcBody(body: unknown): RcEvent | null {
  const event = asData(asData(body)['event']);
  const type = event['type'];
  const appUserId = event['app_user_id'];
  if (typeof type !== 'string' || typeof appUserId !== 'string') return null;
  const ids = strArray(event['entitlement_ids']);
  const single = strOrNull(event['entitlement_id']);
  return {
    id: strOrNull(event['id']) ?? '',
    type,
    appUserId,
    entitlementIds: single && !ids.includes(single) ? [...ids, single] : ids,
    productId: strOrNull(event['product_id']),
    newProductId: strOrNull(event['new_product_id']),
    expirationAtMs: msOrNull(event['expiration_at_ms']),
    eventTimestampMs: msOrNull(event['event_timestamp_ms']) ?? 0,
    periodType: strOrNull(event['period_type']),
    store: strOrNull(event['store']),
    environment: strOrNull(event['environment']),
  };
}

/** 'monthly' | 'annual' | 'lifetime' from a store product id, else the product id itself. */
export function planForProduct(productId: string | null, type: string): string | null {
  if (type === 'NON_RENEWING_PURCHASE') return 'lifetime';
  if (!productId) return null;
  const p = productId.toLowerCase();
  if (p.includes('lifetime')) return 'lifetime';
  if (/(annual|year|yearly|12m|p1y)/.test(p)) return 'annual';
  if (/(month|monthly|1m|p1m)/.test(p)) return 'monthly';
  return productId;
}

/** Fields written to families/{fid}.premium (expiresAt in ms; the handler converts it to a Timestamp). */
export interface PremiumUpdate {
  readonly active: boolean;
  readonly plan: string | null;
  readonly expiresAtMs: number | null;
  readonly productId: string | null;
  readonly willRenew: boolean;
  readonly billingIssue: boolean;
  readonly periodType: string | null;
  readonly store: string | null;
  readonly environment: string | null;
  readonly lastEventId: string;
  readonly lastEventType: RcEventType;
  readonly lastEventAtMs: number;
}

export type RcDecision =
  | { readonly kind: 'ignore'; readonly reason: string }
  | { readonly kind: 'update'; readonly fid: string; readonly premium: PremiumUpdate };

const FID_RE = /^[A-Za-z0-9_-]{1,128}$/;

function isHandled(type: string): type is RcEventType {
  return HANDLED.some((t) => t === type);
}

/**
 * Decide what an event does to the family's premium state.
 * - purchase / renewal / uncancellation / product change: active until expiration (null expiration = lifetime)
 * - CANCELLATION: auto-renew off; stays active until expiration (a refund comes with a past or null expiration)
 * - BILLING_ISSUE: stays active through the grace period (expiration), flagged
 * - EXPIRATION: inactive
 * Events older than the last applied one, repeats and other entitlements are ignored.
 */
export function decideRcEvent(event: RcEvent, current: Pick<Premium, 'lastEventId' | 'lastEventAtMs'> | null, nowMs: number): RcDecision {
  if (event.type === 'TEST') return { kind: 'ignore', reason: 'test event' };
  if (!isHandled(event.type)) return { kind: 'ignore', reason: `unhandled type ${event.type}` };
  if (!event.entitlementIds.includes(ENTITLEMENT_ID)) return { kind: 'ignore', reason: 'other entitlement' };
  if (event.appUserId.startsWith('$RCAnonymousID') || !FID_RE.test(event.appUserId)) return { kind: 'ignore', reason: 'app_user_id is not a family id' };
  if (current) {
    if (event.id && current.lastEventId === event.id) return { kind: 'ignore', reason: 'duplicate event' };
    if (current.lastEventAtMs !== null && event.eventTimestampMs < current.lastEventAtMs) return { kind: 'ignore', reason: 'stale event' };
  }

  const exp = event.expirationAtMs;
  const notExpired = exp === null || exp > nowMs;
  const productId = event.type === 'PRODUCT_CHANGE' ? (event.newProductId ?? event.productId) : event.productId;
  let active: boolean;
  let willRenew: boolean;
  let billingIssue = false;
  switch (event.type) {
    case 'INITIAL_PURCHASE':
    case 'RENEWAL':
    case 'UNCANCELLATION':
    case 'PRODUCT_CHANGE':
      active = notExpired;
      willRenew = true;
      break;
    case 'NON_RENEWING_PURCHASE':
      active = notExpired;
      willRenew = false;
      break;
    case 'CANCELLATION':
      active = exp !== null && exp > nowMs;
      willRenew = false;
      break;
    case 'BILLING_ISSUE':
      active = notExpired;
      willRenew = true;
      billingIssue = true;
      break;
    case 'EXPIRATION':
      active = false;
      willRenew = false;
      break;
  }
  return {
    kind: 'update',
    fid: event.appUserId,
    premium: {
      active,
      plan: planForProduct(productId, event.type),
      expiresAtMs: exp,
      productId,
      willRenew,
      billingIssue,
      periodType: event.periodType,
      store: event.store,
      environment: event.environment,
      lastEventId: event.id,
      lastEventType: event.type,
      lastEventAtMs: event.eventTimestampMs,
    },
  };
}

/** Constant-time check of the Authorization header ("<secret>" or "Bearer <secret>"). */
export function authorizationMatches(header: string | undefined, secret: string): boolean {
  if (!header || !secret) return false;
  const value = header.startsWith('Bearer ') ? header.slice('Bearer '.length) : header;
  const a = Buffer.from(value, 'utf8');
  const b = Buffer.from(secret, 'utf8');
  if (a.length !== b.length) {
    // Compare anyway so timing doesn't reveal the length check path.
    timingSafeEqual(b, b);
    return false;
  }
  return timingSafeEqual(a, b);
}
