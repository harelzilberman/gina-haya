/**
 * Dodo Payments webhook: verification, idempotency and event handling.
 *
 * Flow per delivery:
 *   1. verify (Standard Webhooks via the SDK: signature + timestamp within 5 min) → 401 on failure
 *   2. claim webhook-id in dodo_webhook_events → already there = duplicate → 200, no effect
 *   3. handle the event (DB writes only, except the rare local-pending downgrade)
 *   4. 200. If handling throws, the claim is released and 500 is returned so Dodo retries.
 *
 * The user is resolved from metadata.user_id (set at checkout), falling back to
 * the Dodo customer id. Unknown / ignored event types are acknowledged with 200.
 */
import {
  webProductByKey,
  webProductForPackId,
  subscriptionKey,
  type WebProductKey,
} from '@gina-haya/shared';
import { isPendingDue } from '../planChange';
import type { CatalogLookup } from './catalog';
import type { BillingStore, DodoSubRow, DodoSubUpsert } from './store';
import { dodoGrantsAccess, tierOnGrant, tierOnLoss } from './access';

export interface WebhookDeps {
  store:   BillingStore;
  /** Null when the product map could not be loaded. */
  catalog: CatalogLookup | null;
  /** Applies a locally stored downgrade at renewal (Dodo API call). */
  applyLocalPending?: (subscriptionId: string, productId: string) => Promise<void>;
  /** Operator alert for things that need a human (refunds, unknown products). */
  alert?: (subject: string, detail: Record<string, unknown>) => Promise<void>;
  now?: () => Date;
}

export interface DodoEvent {
  type: string;
  data: any;
  timestamp?: string;
}

export type EventOutcome =
  | 'pack_granted' | 'pack_duplicate' | 'payment_ignored' | 'payment_failed_logged'
  | 'subscription_synced' | 'tier_granted' | 'tier_kept' | 'tier_dropped'
  | 'refund_credits_removed' | 'refund_manual_review' | 'refund_duplicate'
  | 'user_unresolved' | 'unknown_product' | 'ignored';

const SUBSCRIPTION_EVENTS = new Set([
  'subscription.active',
  'subscription.renewed',
  'subscription.plan_changed',
  'subscription.updated',
  'subscription.on_hold',
  'subscription.failed',
  'subscription.past_due',
  'subscription.paused',
  'subscription.cancelled',
  'subscription.expired',
]);

/** Events that (re)grant access to the subscription's current plan. */
const GRANTING = new Set(['subscription.active', 'subscription.renewed', 'subscription.plan_changed']);
/** Events that flag a problem but keep access until the period ends. */
const KEEP_UNTIL_PERIOD_END = new Set([
  'subscription.on_hold', 'subscription.failed', 'subscription.past_due', 'subscription.paused', 'subscription.cancelled',
]);

const NO_PENDING = {
  pending_tier: null, pending_interval: null, pending_effective_at: null, pending_in_provider: false,
} as { pending_tier: string | null; pending_interval: string | null; pending_effective_at: string | null; pending_in_provider: boolean };

async function resolveUser(store: BillingStore, data: any): Promise<string | null> {
  const metaUser = data?.metadata?.user_id;
  if (typeof metaUser === 'string' && metaUser && await store.userExists(metaUser)) return metaUser;
  const customerId = data?.customer?.customer_id;
  if (typeof customerId === 'string' && customerId) return store.findUserByDodoCustomer(customerId);
  return null;
}

/** Handles one verified, not-yet-seen event. Throws on infrastructure errors (→ retry). */
export async function processDodoEvent(event: DodoEvent, deps: WebhookDeps): Promise<EventOutcome> {
  const { type, data } = event;

  if (type === 'payment.succeeded') return handlePaymentSucceeded(data, deps);
  if (type === 'payment.failed') {
    console.warn(
      `[dodo/webhook] payment.failed payment=${data?.payment_id} ` +
      `subs=${(data?.subscription_ids ?? []).join(',') || '-'} code=${data?.error_code ?? '-'}`,
    );
    return 'payment_failed_logged';
  }
  if (type === 'refund.succeeded') return handleRefund(data, deps);
  if (SUBSCRIPTION_EVENTS.has(type)) return handleSubscription(type, data, deps);

  console.log(`[dodo/webhook] ignored event type=${type}`);
  return 'ignored';
}

// ── one-time packs ───────────────────────────────────────────────────────────

async function handlePaymentSucceeded(p: any, deps: WebhookDeps): Promise<EventOutcome> {
  const { store, catalog } = deps;

  // Subscription payments (first charge, renewals, plan changes) are handled by
  // the subscription.* events. A one-time payment has no subscription ids.
  if (Array.isArray(p?.subscription_ids) && p.subscription_ids.length > 0) {
    return 'payment_ignored';
  }

  let key: WebProductKey | undefined =
    p?.metadata?.kind === 'pack' ? webProductByKey(p?.metadata?.key)?.key : undefined;
  if (!key) key = catalog?.keyForProductId(p?.product_cart?.[0]?.product_id);
  const product = webProductByKey(key);
  if (!product || product.entitlement.kind !== 'pack') {
    console.log(`[dodo/webhook] payment.succeeded payment=${p?.payment_id} is not a known pack — ignored`);
    return 'payment_ignored';
  }

  const userId = await resolveUser(store, p);
  if (!userId) {
    console.error(`[dodo/webhook] payment.succeeded payment=${p?.payment_id}: user not resolved`);
    await deps.alert?.('dodo_pack_user_unresolved', { paymentId: p?.payment_id, key });
    return 'user_unresolved';
  }

  const paymentId = String(p.payment_id);
  const { productId, packType, credits } = product.entitlement;
  // One transaction: the purchase row (unique on the payment id) is inserted and
  // the credits added only if that insert happened. A repeat delivery or a retry
  // after a failure can therefore never grant the same payment twice.
  const granted = await store.grantPackPurchase({
    userId,
    productId,
    creditType: packType,
    credits,
    paymentId,
    // total_amount is in the currency's smallest unit (agorot for ILS)
    amount:   typeof p.total_amount === 'number' ? p.total_amount / 100 : 0,
    currency: p.currency ?? 'ILS',
  });
  if (p?.customer?.customer_id) await store.rememberDodoCustomer(userId, p.customer.customer_id);
  if (!granted) {
    console.log(`[dodo/webhook] pack payment=${paymentId} already recorded — no credits added`);
    return 'pack_duplicate';
  }

  console.log(`[dodo/webhook] pack granted user=${userId} product=${productId} payment=${paymentId}`);
  return 'pack_granted';
}

// ── refunds ──────────────────────────────────────────────────────────────────

async function handleRefund(r: any, deps: WebhookDeps): Promise<EventOutcome> {
  const { store } = deps;
  const paymentId = String(r?.payment_id ?? '');
  const purchase = paymentId ? await store.getPurchaseByPayment(paymentId) : null;

  if (!purchase) {
    // Not a pack we sold (a subscription charge, or unknown): a person decides.
    console.warn(`[dodo/webhook] refund.succeeded refund=${r?.refund_id} payment=${paymentId} — not a pack purchase, manual review`);
    await deps.alert?.('dodo_refund_review', { refundId: r?.refund_id, paymentId, amount: r?.amount, reason: r?.reason });
    return 'refund_manual_review';
  }
  if (purchase.status === 'refunded') return 'refund_duplicate';

  const pack = webProductForPackId(purchase.product_id);
  if (!pack || pack.entitlement.kind !== 'pack' || r?.is_partial) {
    console.warn(`[dodo/webhook] refund payment=${paymentId} partial=${!!r?.is_partial} — manual review`);
    await deps.alert?.('dodo_refund_review', { refundId: r?.refund_id, paymentId, partial: !!r?.is_partial });
    return 'refund_manual_review';
  }

  const { packType, credits } = pack.entitlement;
  const removed = await store.revokeUnusedCredits(purchase.user_id, packType, credits);
  await store.markPurchaseRefunded(paymentId);
  if (removed < credits) {
    console.warn(
      `[dodo/webhook] refund payment=${paymentId}: removed ${removed}/${credits} ${packType} credits ` +
      `(the rest were already used) — manual review`,
    );
    await deps.alert?.('dodo_refund_partial_revoke', { paymentId, userId: purchase.user_id, removed, credits });
  } else {
    console.log(`[dodo/webhook] refund payment=${paymentId}: removed ${removed} ${packType} credits`);
  }
  return 'refund_credits_removed';
}

// ── subscriptions ────────────────────────────────────────────────────────────

async function handleSubscription(type: string, s: any, deps: WebhookDeps): Promise<EventOutcome> {
  const { store, catalog } = deps;
  const now = deps.now?.() ?? new Date();
  const subId = String(s?.subscription_id ?? '');

  const userId = await resolveUser(store, s);
  if (!userId) {
    console.error(`[dodo/webhook] ${type} sub=${subId}: user not resolved`);
    await deps.alert?.('dodo_subscription_user_unresolved', { type, subscriptionId: subId });
    return 'user_unresolved';
  }

  // Tier/interval from the subscription's CURRENT product (metadata.key is frozen at checkout).
  const key = catalog?.keyForProductId(s?.product_id);
  const product = webProductByKey(key);
  if (!product || product.entitlement.kind !== 'subscription') {
    console.error(`[dodo/webhook] ${type} sub=${subId}: unknown product ${s?.product_id}`);
    await deps.alert?.('dodo_unknown_product', { type, subscriptionId: subId, productId: s?.product_id });
    return 'unknown_product';
  }
  let { tier, interval } = product.entitlement;
  let dodoProductId: string = s.product_id;

  const existing: DodoSubRow | null = await store.getDodoSubscription(subId);
  let pending = {
    pending_tier:         existing?.pending_tier ?? null,
    pending_interval:     existing?.pending_interval ?? null,
    pending_effective_at: existing?.pending_effective_at ?? null,
    pending_in_provider:  existing?.pending_in_provider ?? false,
  };

  // A pending downgrade that Dodo could not schedule is applied at renewal.
  if (
    type === 'subscription.renewed' && pending.pending_tier && !pending.pending_in_provider &&
    isPendingDue(pending.pending_effective_at, now) && deps.applyLocalPending
  ) {
    const pendingKey = subscriptionKey(pending.pending_tier as any, pending.pending_interval === 'yearly' ? 'yearly' : 'monthly');
    const pendingProductId = catalog?.productIdForKey(pendingKey);
    if (pendingProductId) {
      await deps.applyLocalPending(subId, pendingProductId);
      const applied = webProductByKey(pendingKey)!.entitlement as { tier: any; interval: any };
      tier = applied.tier;
      interval = applied.interval;
      dodoProductId = pendingProductId;
      console.log(`[dodo/webhook] sub=${subId}: local pending downgrade applied → ${tier}/${interval}`);
    }
  }

  // Dodo is the source of truth for a change IT holds: a customer can schedule,
  // replace or cancel one in the Dodo customer portal, so mirror what the payload
  // reports (only when the payload carries the field at all).
  if (s && Object.prototype.hasOwnProperty.call(s, 'scheduled_change')) {
    const sc = s.scheduled_change;
    if (sc?.product_id) {
      const scProduct = webProductByKey(catalog?.keyForProductId(sc.product_id));
      if (scProduct && scProduct.entitlement.kind === 'subscription') {
        pending = {
          pending_tier:         scProduct.entitlement.tier,
          pending_interval:     scProduct.entitlement.interval,
          pending_effective_at: sc.effective_at ?? s?.next_billing_date ?? null,
          pending_in_provider:  true,
        };
      } else {
        console.warn(`[dodo/webhook] ${type} sub=${subId}: scheduled change to unknown product ${sc.product_id} — ignored`);
      }
    } else if (pending.pending_in_provider) {
      // Dodo no longer holds the change we recorded (cancelled in the portal, or replaced).
      pending = { ...NO_PENDING };
    }
  }

  // A subscription that ends at the period end has no plan change after it.
  if (s?.cancel_at_next_billing_date) pending = { ...NO_PENDING };

  // Once the subscription is on the pending plan, the pending change is done.
  if (pending.pending_tier && pending.pending_tier === tier && (pending.pending_interval ?? interval) === interval) {
    pending = { ...NO_PENDING };
  }

  const status: string = s?.status ?? 'unknown';
  const periodEnd: string | null = s?.next_billing_date ?? existing?.expires_at ?? null;

  const row: DodoSubUpsert = {
    user_id:              userId,
    purchase_token:       subId,
    dodo_subscription_id: subId,
    dodo_customer_id:     s?.customer?.customer_id ?? existing?.dodo_customer_id ?? null,
    dodo_product_id:      dodoProductId,
    product_id:           tier,
    base_plan_id:         interval,
    status:               type === 'subscription.expired' ? 'expired' : status,
    expires_at:           periodEnd,
    cancel_at_period_end: !!s?.cancel_at_next_billing_date,
    ...pending,
  };
  await store.upsertDodoSubscription(row);
  if (row.dodo_customer_id) await store.rememberDodoCustomer(userId, row.dodo_customer_id);

  // ── tier decision ──
  const [current, playTier] = await Promise.all([store.getUserTier(userId), store.getActivePlayTier(userId)]);
  const stillHasAccess = dodoGrantsAccess({ status: row.status ?? null, expires_at: periodEnd }, now);

  let decision: 'grant' | 'keep' | 'drop';
  if (type === 'subscription.expired') decision = 'drop';
  else if (GRANTING.has(type)) decision = status === 'active' ? 'grant' : (stillHasAccess ? 'keep' : 'drop');
  else if (KEEP_UNTIL_PERIOD_END.has(type)) decision = stillHasAccess ? 'keep' : 'drop';
  else decision = status === 'active' ? 'grant' : (stillHasAccess ? 'keep' : 'drop'); // subscription.updated

  if (decision === 'grant') {
    const next = tierOnGrant(current, tier, playTier);
    if (next !== current) await store.setUserTier(userId, next);
    console.log(`[dodo/webhook] ${type} user=${userId} sub=${subId} status=${status} → tier=${next}`);
    return 'tier_granted';
  }
  if (decision === 'drop') {
    // Only take away what Dodo gave: if the user's tier is not the Dodo tier
    // (e.g. it came from Google Play), it is left alone.
    if (current === tier) {
      const next = tierOnLoss(current, playTier);
      if (next !== current) await store.setUserTier(userId, next);
      console.log(`[dodo/webhook] ${type} user=${userId} sub=${subId} ended → tier=${next}`);
    } else {
      console.log(`[dodo/webhook] ${type} user=${userId} sub=${subId} ended; tier ${current} not from Dodo — unchanged`);
    }
    return 'tier_dropped';
  }
  console.log(`[dodo/webhook] ${type} user=${userId} sub=${subId} status=${status} — access kept until ${periodEnd}`);
  return 'tier_kept';
}

// ── HTTP-level handler ───────────────────────────────────────────────────────

export interface WebhookRequest {
  rawBody: string;
  headers: Record<string, string | string[] | undefined>;
}

export interface WebhookResponse {
  status: number;
  body:   Record<string, unknown>;
}

export type VerifyFn = (rawBody: string, headers: Record<string, string>, secret: string) => { type: string; data: any };

function pickHeaders(h: WebhookRequest['headers']): Record<string, string> {
  const get = (k: string) => {
    const v = h[k];
    return Array.isArray(v) ? v[0] : (v ?? '');
  };
  return {
    'webhook-id':        get('webhook-id'),
    'webhook-signature': get('webhook-signature'),
    'webhook-timestamp': get('webhook-timestamp'),
  };
}

export async function handleDodoWebhook(
  req: WebhookRequest,
  deps: WebhookDeps & { secret: string | null; verify: VerifyFn },
): Promise<WebhookResponse> {
  if (!deps.secret) {
    console.error('[dodo/webhook] DODO_PAYMENTS_WEBHOOK_SECRET is not set — refusing delivery (Dodo will retry)');
    return { status: 503, body: { error: 'webhook_not_configured' } };
  }

  const headers = pickHeaders(req.headers);
  let event: { type: string; data: any };
  try {
    event = deps.verify(req.rawBody, headers, deps.secret);
  } catch (err: any) {
    console.warn(`[dodo/webhook] verification failed: ${err?.message ?? String(err)}`);
    return { status: 401, body: { error: 'invalid_signature' } };
  }

  const webhookId = headers['webhook-id'];
  if (!webhookId) return { status: 401, body: { error: 'missing_webhook_id' } };

  const claimed = await deps.store.claimWebhook(webhookId, event.type);
  if (!claimed) {
    console.log(`[dodo/webhook] duplicate webhook-id=${webhookId} type=${event.type} — skipped`);
    return { status: 200, body: { received: true, duplicate: true } };
  }

  try {
    const outcome = await processDodoEvent(event, deps);
    await deps.store.markWebhookProcessed(webhookId);
    return { status: 200, body: { received: true, outcome } };
  } catch (err: any) {
    console.error(`[dodo/webhook] handling ${event.type} webhook-id=${webhookId} failed:`, err?.message ?? err);
    await deps.store.releaseWebhook(webhookId).catch(e =>
      console.error('[dodo/webhook] could not release claim:', e?.message ?? e));
    return { status: 500, body: { error: 'processing_failed' } };
  }
}
