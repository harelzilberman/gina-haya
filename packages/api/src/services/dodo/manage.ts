/**
 * Customer actions on an existing Dodo (website) subscription, plus the
 * post-checkout payment-status lookup. Each function takes its Dodo client and
 * store as arguments, so the logic can be unit-tested with mocks.
 *
 * Every function returns { status, body } for the route to send as-is.
 */
import type { DodoClient } from './client';
import { isDodoClientError } from './client';
import type { BillingStore, DodoSubRow } from './store';

export interface ActionResult {
  status: number;
  body:   Record<string, unknown>;
}

export interface ManageDeps {
  client: Pick<DodoClient, 'subscriptions'>;
  store:  BillingStore;
  now?:   () => Date;
}

/** Dodo statuses from which the customer can still cancel / resume (renewal not yet stopped by Dodo). */
export const DODO_CANCELLABLE = new Set(['active', 'on_hold', 'past_due']);

export const CLEAR_PENDING = {
  pending_tier: null, pending_interval: null, pending_effective_at: null, pending_in_provider: false,
} as const;

/**
 * Removes the plan change Dodo has scheduled for this subscription. When Dodo
 * answers with a client error (e.g. nothing scheduled any more), the
 * subscription is read back: no scheduled change there = done; otherwise throws.
 */
async function cancelScheduledInDodo(client: Pick<DodoClient, 'subscriptions'>, subId: string): Promise<void> {
  try {
    await client.subscriptions.cancelChangePlan(subId);
  } catch (err) {
    if (!isDodoClientError(err)) throw err;
    const fresh = await client.subscriptions.retrieve(subId);
    if (fresh.scheduled_change) throw err;
    console.log(`[dodo/manage] sub=${subId}: no scheduled change left in Dodo — nothing to cancel`);
  }
}

// ── cancel a scheduled downgrade ("keep my current plan") ────────────────────
export async function cancelPendingChange(deps: ManageDeps, userId: string): Promise<ActionResult> {
  const live = await deps.store.getLiveDodoSubscription(userId);
  if (!live) return { status: 404, body: { error: 'no_subscription' } };
  if (!live.pending_tier) return { status: 400, body: { error: 'no_pending_change' } };

  if (live.pending_in_provider) await cancelScheduledInDodo(deps.client, live.purchase_token);
  await deps.store.upsertDodoSubscription({ purchase_token: live.purchase_token, ...CLEAR_PENDING });
  console.log(
    `[dodo/manage] user=${userId} sub=${live.purchase_token}: pending change to ` +
    `${live.pending_tier}/${live.pending_interval ?? '-'} cancelled (in Dodo: ${!!live.pending_in_provider})`,
  );
  return { status: 200, body: { success: true, tier: live.product_id } };
}

// ── cancel at period end (also drops any scheduled downgrade) ────────────────
/** Returns null when the user has no cancellable Dodo subscription (the route then checks Google Play). */
export async function cancelSubscription(deps: ManageDeps, userId: string): Promise<ActionResult | null> {
  const live = await deps.store.getLiveDodoSubscription(userId);
  if (!live || !live.status || !DODO_CANCELLABLE.has(live.status)) return null;
  const subId = live.purchase_token;

  // A cancelled subscription must not switch plan at the period end either.
  if (live.pending_tier && live.pending_in_provider) await cancelScheduledInDodo(deps.client, subId);
  await deps.client.subscriptions.update(subId, { cancel_at_next_billing_date: true });
  await deps.store.upsertDodoSubscription({ purchase_token: subId, cancel_at_period_end: true, ...CLEAR_PENDING });

  console.log(`[dodo/manage] user=${userId} sub=${subId} cancels at ${live.expires_at} (pending change cleared: ${!!live.pending_tier})`);
  return { status: 200, body: { success: true, cancelAt: live.expires_at } };
}

// ── undo cancel-at-period-end while the period is still running ──────────────
export async function resumeSubscription(deps: ManageDeps, userId: string): Promise<ActionResult> {
  const now = deps.now?.() ?? new Date();
  const live: DodoSubRow | null = await deps.store.getLiveDodoSubscription(userId);
  if (!live) return { status: 404, body: { error: 'no_subscription' } };
  if (!live.cancel_at_period_end) return { status: 400, body: { error: 'not_cancelled' } };
  if (!live.status || !DODO_CANCELLABLE.has(live.status) ||
      !live.expires_at || new Date(live.expires_at).getTime() <= now.getTime()) {
    return { status: 409, body: { error: 'cannot_resume' } };
  }

  await deps.client.subscriptions.update(live.purchase_token, { cancel_at_next_billing_date: false });
  await deps.store.upsertDodoSubscription({ purchase_token: live.purchase_token, cancel_at_period_end: false });
  console.log(`[dodo/manage] user=${userId} sub=${live.purchase_token} resumed — renews ${live.expires_at}`);
  return { status: 200, body: { success: true, renewsAt: live.expires_at } };
}

// ── payment status after returning from the hosted checkout ──────────────────
export type PaymentState = 'succeeded' | 'failed' | 'cancelled' | 'processing';

/** Dodo IntentStatus → what the website shows. Anything not final counts as processing. */
export function paymentState(status: string | null | undefined): PaymentState {
  if (status === 'succeeded') return 'succeeded';
  if (status === 'failed') return 'failed';
  if (status === 'cancelled') return 'cancelled';
  return 'processing';
}

export interface PaymentStatusDeps {
  client: Pick<DodoClient, 'payments'>;
  store:  BillingStore;
}

const PAYMENT_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

/**
 * Real status of one of the user's own payments, and whether our DB already has
 * the matching record (webhook processed): the pack purchase for a one-time
 * payment, the subscription row for a subscription payment. Success is
 * confirmed by that record, never by comparing tiers (owner accounts and packs
 * do not change the tier).
 *
 * A payment that is not the user's own answers 404, exactly like a missing one.
 */
export async function getPaymentStatus(
  deps: PaymentStatusDeps,
  user: { id: string; email: string },
  paymentId: string,
): Promise<ActionResult> {
  if (!PAYMENT_ID_RE.test(paymentId)) return { status: 400, body: { error: 'invalid_payment_id' } };

  let payment: any;
  try {
    payment = await deps.client.payments.retrieve(paymentId);
  } catch (err) {
    if (isDodoClientError(err)) return { status: 404, body: { error: 'payment_not_found' } };
    throw err;
  }

  const subscriptionIds: string[] = Array.isArray(payment?.subscription_ids) ? payment.subscription_ids : [];
  const kind: 'subscription' | 'pack' = subscriptionIds.length > 0 ? 'subscription' : 'pack';

  // Our record for this payment, if the webhook has landed.
  let recorded = false;
  let recordOwner: string | null = null;
  if (kind === 'subscription') {
    for (const id of subscriptionIds) {
      const row = await deps.store.getDodoSubscription(id);
      if (row?.user_id) { recordOwner = row.user_id; recorded = row.user_id === user.id; break; }
    }
  } else {
    const purchase = await deps.store.getPurchaseByPayment(paymentId);
    if (purchase) { recordOwner = purchase.user_id; recorded = purchase.user_id === user.id; }
  }

  // Ownership: checkout metadata, the user's Dodo customer, the customer email, or our own record.
  const customerId: string | undefined = payment?.customer?.customer_id;
  const customerEmail: string | undefined = payment?.customer?.email;
  const owns =
    payment?.metadata?.user_id === user.id ||
    recordOwner === user.id ||
    (!!customerId && customerId === await deps.store.getUserDodoCustomer(user.id)) ||
    (!!customerEmail && !!user.email && customerEmail.toLowerCase() === user.email.toLowerCase());
  if (!owns || (recordOwner !== null && recordOwner !== user.id)) {
    console.warn(`[dodo/payment-status] user=${user.id} asked for payment=${paymentId} that is not theirs`);
    return { status: 404, body: { error: 'payment_not_found' } };
  }

  const state = paymentState(payment?.status);
  return {
    status: 200,
    body: {
      paymentId,
      status:         state,
      kind,
      subscriptionId: subscriptionIds[0] ?? null,
      // Only a succeeded payment can be "done"; the record is what confirms it.
      recorded:       state === 'succeeded' && recorded,
    },
  };
}
