/**
 * Pure access rules shared by the Dodo webhook, the billing endpoints, the
 * attachTier safety net and the Google Play paths. No I/O.
 *
 * Isolation rule: each provider only ever writes its own user_subscriptions rows
 * (platform = 'dodo' | 'google_play'). When a provider takes access away, the user
 * falls back to whatever the OTHER provider still grants — never straight to free.
 */
import { paidTierRank } from '@gina-haya/shared';

export const DODO_PLATFORM = 'dodo';
export const PLAY_PLATFORM = 'google_play';

/** Dodo statuses that grant access with no conditions. */
const DODO_ACTIVE = new Set(['active']);
/** Dodo statuses that keep access until the paid period ends. */
const DODO_UNTIL_PERIOD_END = new Set(['on_hold', 'past_due', 'failed', 'cancelled', 'paused']);

export interface AccessRow {
  status:     string | null;
  expires_at: string | null;
}

/** Does this Dodo subscription row still grant its tier? */
export function dodoGrantsAccess(row: AccessRow | null | undefined, now: Date = new Date()): boolean {
  if (!row?.status) return false;
  if (DODO_ACTIVE.has(row.status)) return true;
  if (DODO_UNTIL_PERIOD_END.has(row.status)) {
    return !!row.expires_at && new Date(row.expires_at).getTime() > now.getTime();
  }
  return false; // expired, pending, unknown
}

/** Does this Google Play row grant its tier? (Same rule the Play code uses.) */
export function playGrantsAccess(row: AccessRow | null | undefined, now: Date = new Date()): boolean {
  if (!row) return false;
  if (row.status !== 'active' && row.status !== 'grace_period') return false;
  return !row.expires_at || new Date(row.expires_at).getTime() > now.getTime();
}

/** The higher of two tiers (null / unknown rank as free). */
export function higherTier(a: string | null | undefined, b: string | null | undefined): string {
  const ta = a ?? 'free';
  const tb = b ?? 'free';
  return paidTierRank(ta) >= paidTierRank(tb) ? ta : tb;
}

/**
 * Tier to write when a provider grants `granted` while the other provider grants
 * `other` (or nothing). Owner is never changed by billing.
 */
export function tierOnGrant(current: string | null | undefined, granted: string, other: string | null): string {
  if (current === 'owner') return 'owner';
  return higherTier(granted, other);
}

/** Tier to write when a provider's access ends: the other provider's tier, else free. */
export function tierOnLoss(current: string | null | undefined, other: string | null): string {
  if (current === 'owner') return 'owner';
  return other ?? 'free';
}
