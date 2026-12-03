/**
 * Plan changes for existing Dodo subscribers. Policy:
 *   upgrade   (higher tier, or monthly → yearly): applied now, the prorated
 *             difference is charged now (proration 'prorated_immediately').
 *   downgrade (lower tier, or yearly → monthly): the customer keeps the current
 *             plan until the paid period ends, then it switches. Scheduled in Dodo
 *             with effective_at 'next_billing_date'; the renewal then bills the new
 *             plan. If Dodo refuses to schedule it, the change is stored locally
 *             (pending_in_provider = false) and applied when the renewal webhook arrives.
 *   same plan with a downgrade pending: the scheduled downgrade is cancelled.
 */
import { subscriptionKey, type PaidTier } from '@gina-haya/shared';
import { classifyPlanChange, type BillingInterval } from '../planChange';
import type { DodoClient } from './client';
import { isDodoClientError } from './client';
import type { CatalogLookup } from './catalog';
import type { BillingStore, DodoSubRow } from './store';
import { tierOnGrant } from './access';

export interface ChangePlanDeps {
  client:  Pick<DodoClient, 'subscriptions'>;
  store:   BillingStore;
  catalog: CatalogLookup;
}

export interface ChangePlanResult {
  status: number;
  body:   Record<string, unknown>;
}

const CLEAR_PENDING = {
  pending_tier: null, pending_interval: null, pending_effective_at: null, pending_in_provider: false,
};

export async function changeDodoPlan(
  deps: ChangePlanDeps,
  userId: string,
  sub: DodoSubRow,
  newTier: PaidTier,
  newInterval: BillingInterval,
): Promise<ChangePlanResult> {
  const { client, store, catalog } = deps;
  const subId = sub.purchase_token;
  const newProductId = catalog.productIdForKey(subscriptionKey(newTier, newInterval));
  if (!newProductId) return { status: 503, body: { error: 'payments_unavailable' } };

  const curTier = sub.product_id ?? 'free';
  const curInterval: BillingInterval = sub.base_plan_id === 'yearly' ? 'yearly' : 'monthly';
  const kind = classifyPlanChange(curTier, curInterval, newTier, newInterval);

  console.log(
    `[dodo/change-plan] user=${userId} sub=${subId} ${curTier}/${curInterval} → ` +
    `${newTier}/${newInterval} (${kind}) pending=${sub.pending_tier ?? 'none'}`,
  );

  // ── same plan ──
  if (kind === 'same') {
    if (!sub.pending_tier) return { status: 400, body: { error: 'already_on_plan' } };
    if (sub.pending_in_provider) await client.subscriptions.cancelChangePlan(subId);
    await store.upsertDodoSubscription({ purchase_token: subId, ...CLEAR_PENDING });
    return { status: 200, body: { changed: true, effective: 'now', tier: newTier } };
  }

  // ── upgrade: now, prorated difference charged now ──
  if (kind === 'upgrade') {
    await client.subscriptions.changePlan(subId, {
      product_id:                   newProductId,
      quantity:                     1,
      proration_billing_mode:       'prorated_immediately',
      effective_at:                 'immediately',
      // No payment, no upgrade: stay on the current plan if the charge fails.
      on_payment_failure:           'prevent_change',
      // An upgrade replaces any downgrade that was scheduled before it.
      cancel_scheduled_change_plan: true,
    });

    const fresh = await client.subscriptions.retrieve(subId);
    if (fresh.product_id === newProductId) {
      await store.upsertDodoSubscription({
        purchase_token:  subId,
        product_id:      newTier,
        base_plan_id:    newInterval,
        dodo_product_id: newProductId,
        status:          fresh.status,
        expires_at:      fresh.next_billing_date ?? sub.expires_at,
        ...CLEAR_PENDING,
      });
      const [current, playTier] = await Promise.all([store.getUserTier(userId), store.getActivePlayTier(userId)]);
      await store.setUserTier(userId, tierOnGrant(current, newTier, playTier));
      return { status: 200, body: { changed: true, effective: 'now', tier: newTier } };
    }
    // Charge still settling: the subscription.plan_changed webhook applies the tier.
    return { status: 202, body: { changed: true, effective: 'now', tier: newTier, settling: true } };
  }

  // ── downgrade: keep the current plan until the period ends ──
  if (!sub.expires_at) return { status: 409, body: { error: 'no_period_end' } };

  let inProvider = true;
  let effectiveAt: string = sub.expires_at;
  try {
    await client.subscriptions.changePlan(subId, {
      product_id:                   newProductId,
      quantity:                     1,
      // The plan-change payment replaces the renewal payment at next_billing_date,
      // so the full new price is billed then — no refund, no charge now.
      proration_billing_mode:       'full_immediately',
      effective_at:                 'next_billing_date',
      cancel_scheduled_change_plan: true,
    });
    const fresh = await client.subscriptions.retrieve(subId);
    effectiveAt = fresh.scheduled_change?.effective_at ?? fresh.next_billing_date ?? sub.expires_at;
  } catch (err) {
    if (!isDodoClientError(err)) throw err;
    // Dodo refused to schedule it: keep it ourselves, apply on the renewal webhook.
    inProvider = false;
    console.warn(
      `[dodo/change-plan] Dodo could not schedule the downgrade for sub=${subId} ` +
      `(${(err as any)?.status}) — stored as a local pending change`,
    );
  }

  await store.upsertDodoSubscription({
    purchase_token:       subId,
    pending_tier:         newTier,
    pending_interval:     newInterval,
    pending_effective_at: effectiveAt,
    pending_in_provider:  inProvider,
  });

  return { status: 200, body: { changed: true, effective: 'period_end', tier: newTier, effectiveAt } };
}

/**
 * Applies a locally stored downgrade (one Dodo would not schedule) once the
 * renewal has happened. The renewal just billed the old price for the new
 * period, so the switch is prorated (credit for the difference).
 */
export async function applyLocalPendingChange(
  client: Pick<DodoClient, 'subscriptions'>,
  subscriptionId: string,
  productId: string,
): Promise<void> {
  await client.subscriptions.changePlan(subscriptionId, {
    product_id:             productId,
    quantity:               1,
    proration_billing_mode: 'prorated_immediately',
    effective_at:           'immediately',
  });
}
