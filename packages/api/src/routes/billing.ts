import 'dotenv/config';
import { Router, type IRouter, type Request } from 'express';
import { OAuth2Client } from 'google-auth-library';
import {
  TIER_PRICING,
  PAID_TIERS,
  BILLING_INTERVALS,
  subscriptionKey,
  type PaidTier,
  type BillingInterval,
} from '@gina-haya/shared';
import { db } from '../db/client';
import { verifyToken } from '../middleware/auth';
import { sendGrantFailureAlert } from '../services/email';
import { getAndroidPublisherClient } from '../services/googlePlay';
import {
  PLAY_PRODUCT_TO_TIER,
  PLAY_PACKAGE_NAME,
  TIER_LABEL_HE,
  mapSubscriptionState,
  isActiveState,
  extractBasePlanId,
} from '../config/playProducts';
import { acknowledgeIfNeeded } from '../services/playAck';
import { isWebCheckoutEnabled, sendWebCheckoutDisabled } from '../config/webCheckout';
import { getDodoClient, isDodoConfigured, dodoWebhookSecret, verifyDodoWebhook } from '../services/dodo/client';
import { getCatalog, lookup, type CatalogLookup } from '../services/dodo/catalog';
import { supabaseBillingStore as store } from '../services/dodo/store';
import { changeDodoPlan, applyLocalPendingChange } from '../services/dodo/changePlan';
import { handleDodoWebhook } from '../services/dodo/webhook';
import {
  DODO_CANCELLABLE,
  cancelPendingChange,
  cancelSubscription,
  resumeSubscription,
  getPaymentStatus,
} from '../services/dodo/manage';
import { dodoReady, sendPaymentsUnavailable, createDodoCheckout, webBaseUrl } from '../services/dodo/checkout';
import {
  DODO_PLATFORM,
  PLAY_PLATFORM,
  dodoGrantsAccess,
  playGrantsAccess,
  tierOnGrant,
  tierOnLoss,
} from '../services/dodo/access';

export const billingRouter: IRouter = Router();

const oidcClient = new OAuth2Client();

/** Where Google Play subscribers manage (cancel / change) their plan. */
export const PLAY_MANAGE_SUBSCRIPTIONS_URL = 'https://play.google.com/store/account/subscriptions';

/** Tier granted by the user's live Dodo subscription, or null. Used by the Play paths. */
async function activeDodoTier(userId: string): Promise<string | null> {
  return (await store.getLiveDodoSubscription(userId))?.product_id ?? null;
}

/** Short, user-presentable reason from a Dodo API error (no stack, bounded length). */
function providerMessage(err: any): string | undefined {
  const msg = typeof err?.error?.message === 'string' ? err.error.message
    : typeof err?.message === 'string' ? err.message : undefined;
  return msg ? msg.slice(0, 300) : undefined;
}

async function dodoAlert(subject: string, detail: Record<string, unknown>): Promise<void> {
  try {
    await sendGrantFailureAlert({
      context:       subject,
      userId:        String(detail.userId ?? 'unknown'),
      userEmail:     undefined,
      productOrTier: JSON.stringify(detail),
      transactionId: String(detail.paymentId ?? detail.subscriptionId ?? detail.refundId ?? ''),
      provider:      DODO_PLATFORM,
      errorMessage:  subject,
    });
  } catch (err: any) {
    console.warn('[dodo] alert failed (non-fatal):', err?.message ?? String(err));
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// WEB PAYMENTS — DODO PAYMENTS (checkout behind WEB_CHECKOUT_ENABLED)
// ═══════════════════════════════════════════════════════════════════════════════

// ── POST /api/billing/checkout ────────────────────────────────────────────────
// New subscribers: creates a Dodo checkout session → { checkoutUrl }.
// Existing Dodo subscribers: changes the plan in place (services/dodo/changePlan).
// Users with an active Google Play subscription: 409 has_play_subscription.
billingRouter.post('/checkout', verifyToken, async (req: any, res) => {
  if (!isWebCheckoutEnabled()) {
    sendWebCheckoutDisabled(res);
    return;
  }
  try {
    const { tier, interval = 'monthly' } = req.body as { tier?: string; interval?: string };
    if (!tier || !PAID_TIERS.includes(tier as PaidTier) || !BILLING_INTERVALS.includes(interval as BillingInterval)) {
      res.status(400).json({ error: 'invalid_plan' });
      return;
    }

    const ready = await dodoReady();
    if (!ready) {
      sendPaymentsUnavailable(res);
      return;
    }

    const userId: string = req.user.id;

    // One subscription per person: a Play subscriber manages the plan in Google Play.
    if (await store.getActivePlayTier(userId)) {
      res.status(409).json({ error: 'has_play_subscription' });
      return;
    }

    // Existing website subscriber: change plan, never a second subscription.
    const live = await store.getLiveDodoSubscription(userId);
    if (live) {
      try {
        const result = await changeDodoPlan(
          { client: ready.client, store, catalog: ready.catalog },
          userId, live, tier as PaidTier, interval as BillingInterval,
        );
        res.status(result.status).json(result.body);
      } catch (changeErr: any) {
        console.error('[POST /api/billing/checkout] plan change failed:', changeErr?.message ?? changeErr);
        res.status(502).json({ error: 'plan_change_failed', message: providerMessage(changeErr) });
      }
      return;
    }

    const key = subscriptionKey(tier as PaidTier, interval as BillingInterval);
    const checkoutUrl = await createDodoCheckout(ready.client, {
      productId:  ready.catalog.productIdForKey(key)!,
      userId,
      email:      req.user.email,
      customerId: await store.getUserDodoCustomer(userId),
      kind:       'subscription',
      key,
      // Dodo replaces our query string with ?payment_id=…&subscription_id=…; the
      // page asks GET /api/billing/payment-status/:paymentId for the real outcome.
      returnUrl:  `${webBaseUrl()}/billing`,
    });
    res.json({ checkoutUrl });
  } catch (err: any) {
    console.error('[POST /api/billing/checkout]', err?.message ?? err);
    res.status(502).json({ error: 'checkout_failed' });
  }
});

// ── GET /api/billing/status ───────────────────────────────────────────────────
// Current plan and where it comes from (website / Google Play). Answers from our
// own DB only — never a live Dodo call — so /billing loads fast. Webhooks and the
// user's own actions keep the DB in sync with Dodo.
const SLOW_MS = 500;
billingRouter.get('/status', (req: any, _res, next) => { req.billingT0 = Date.now(); next(); }, verifyToken, async (req: any, res) => {
  const tAuth = Date.now();
  try {
    const userId: string = req.user.id;
    const [userRow, subRows, lastPack] = await Promise.all([
      db.from('users').select('subscription_tier, dodo_customer_id').eq('id', userId).single(),
      db.from('user_subscriptions')
        .select(
          'platform, product_id, base_plan_id, status, expires_at, cancel_at_period_end, ' +
          'dodo_customer_id, pending_tier, pending_interval, pending_effective_at, created_at',
        )
        .eq('user_id', userId)
        .in('platform', [DODO_PLATFORM, PLAY_PLATFORM])
        .order('created_at', { ascending: false })
        .limit(10),
      db.from('user_purchases')
        .select('completed_at')
        .eq('user_id', userId)
        .eq('payment_provider', DODO_PLATFORM)
        .order('completed_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (userRow.error || !userRow.data) throw new Error('User not found');

    const tier: string = userRow.data.subscription_tier ?? 'free';
    const rows = (subRows.data ?? []) as any[];
    const dodoSub = rows.find(r => r.platform === DODO_PLATFORM && dodoGrantsAccess(r)) ?? null;
    const playSub = rows.find(r => r.platform === PLAY_PLATFORM && playGrantsAccess(r)) ?? null;
    const sub = dodoSub ?? playSub;
    const provider: 'dodo' | 'google_play' | null = dodoSub ? 'dodo' : playSub ? 'google_play' : null;

    const cancelAtPeriodEnd = dodoSub ? !!dodoSub.cancel_at_period_end : false;
    // A subscription that is cancelled shows only the cancel note, never a pending change.
    const pendingVisible = !!dodoSub?.pending_tier && !cancelAtPeriodEnd;
    const canResume = cancelAtPeriodEnd && !!dodoSub?.status && DODO_CANCELLABLE.has(dodoSub.status) &&
      !!dodoSub.expires_at && new Date(dodoSub.expires_at).getTime() > Date.now();

    const tEnd = Date.now();
    if (tEnd - req.billingT0 > SLOW_MS) {
      console.warn(
        `[GET /api/billing/status] slow: ${tEnd - req.billingT0}ms ` +
        `(auth ${tAuth - req.billingT0}ms, db ${tEnd - tAuth}ms) user=${userId}`,
      );
    }

    res.json({
      tier,
      monthlyPrice:         TIER_PRICING[tier]?.monthly ?? null,
      isActive:             tier !== 'free',
      provider,
      platform:             provider,
      status:               sub?.status ?? null,
      interval:             sub?.base_plan_id ?? null,
      currentPeriodEnd:     sub?.expires_at ?? null,
      cancelAtPeriodEnd,
      cancelAt:             cancelAtPeriodEnd ? dodoSub.expires_at : null,
      canResume,
      pendingTier:          pendingVisible ? dodoSub.pending_tier : null,
      pendingInterval:      pendingVisible ? dodoSub.pending_interval : null,
      pendingEffectiveAt:   pendingVisible ? dodoSub.pending_effective_at : null,
      hasPlaySubscription:  !!playSub,
      playManageUrl:        PLAY_MANAGE_SUBSCRIPTIONS_URL,
      canManagePayment:     !!(dodoSub?.dodo_customer_id || (userRow.data as any).dodo_customer_id),
      latestPackPurchaseAt: lastPack.data?.completed_at ?? null,
      webCheckoutEnabled:   isWebCheckoutEnabled(),
    });
  } catch (err: any) {
    console.error('[GET /api/billing/status]', err);
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/billing/cancel ──────────────────────────────────────────────────
// Dodo: cancel at period end (access kept until current_period_end). Any
// scheduled plan change is cancelled too, in Dodo and in our DB.
// Google Play: 400 — cancelled in the Play Store.
billingRouter.post('/cancel', verifyToken, async (req: any, res) => {
  const userId: string = req.user.id;
  console.log(`[POST /api/billing/cancel] invoked user=${userId}`);
  try {
    const live = await store.getLiveDodoSubscription(userId);
    if (live && live.status && DODO_CANCELLABLE.has(live.status) && !isDodoConfigured()) {
      sendPaymentsUnavailable(res);
      return;
    }
    const result = live ? await cancelSubscription({ client: getDodoClient(), store }, userId) : null;
    if (result) {
      res.status(result.status).json(result.body);
      return;
    }

    if (await store.getActivePlayTier(userId)) {
      res.status(400).json({
        error:         'Google Play subscriptions must be cancelled through the Play Store',
        playManageUrl: PLAY_MANAGE_SUBSCRIPTIONS_URL,
      });
      return;
    }

    res.status(400).json({ error: 'No active subscription found' });
  } catch (err: any) {
    console.error('[POST /api/billing/cancel]', err?.message ?? err);
    res.status(502).json({ error: 'cancel_failed', message: providerMessage(err) });
  }
});

// ── POST /api/billing/resume ──────────────────────────────────────────────────
// Undo cancel-at-period-end while the paid period is still running.
billingRouter.post('/resume', verifyToken, async (req: any, res) => {
  const userId: string = req.user.id;
  try {
    if (!isDodoConfigured()) {
      sendPaymentsUnavailable(res);
      return;
    }
    const result = await resumeSubscription({ client: getDodoClient(), store }, userId);
    res.status(result.status).json(result.body);
  } catch (err: any) {
    console.error('[POST /api/billing/resume]', err?.message ?? err);
    res.status(502).json({ error: 'resume_failed', message: providerMessage(err) });
  }
});

// ── POST /api/billing/cancel-pending-change ───────────────────────────────────
// "Keep my current plan": drops a scheduled downgrade (in Dodo when Dodo holds it).
billingRouter.post('/cancel-pending-change', verifyToken, async (req: any, res) => {
  const userId: string = req.user.id;
  try {
    if (!isDodoConfigured()) {
      sendPaymentsUnavailable(res);
      return;
    }
    const result = await cancelPendingChange({ client: getDodoClient(), store }, userId);
    res.status(result.status).json(result.body);
  } catch (err: any) {
    console.error('[POST /api/billing/cancel-pending-change]', err?.message ?? err);
    res.status(502).json({ error: 'cancel_pending_failed', message: providerMessage(err) });
  }
});

// ── GET /api/billing/payment-status/:paymentId ────────────────────────────────
// After the hosted checkout: the real status of the user's OWN payment (live
// Dodo lookup) and whether the webhook has recorded it in our DB yet.
billingRouter.get('/payment-status/:paymentId', verifyToken, async (req: any, res) => {
  try {
    if (!isDodoConfigured()) {
      sendPaymentsUnavailable(res);
      return;
    }
    const result = await getPaymentStatus(
      { client: getDodoClient(), store },
      { id: req.user.id, email: req.user.email },
      String(req.params.paymentId ?? ''),
    );
    res.status(result.status).json(result.body);
  } catch (err: any) {
    console.error('[GET /api/billing/payment-status]', err?.message ?? err);
    res.status(502).json({ error: 'payment_status_failed' });
  }
});

// ── GET /api/billing/portal ───────────────────────────────────────────────────
// Dodo customer portal (payment method, invoices) → { url }.
billingRouter.get('/portal', verifyToken, async (req: any, res) => {
  try {
    const userId: string = req.user.id;
    const customerId =
      (await store.getUserDodoCustomer(userId)) ??
      (await store.getLiveDodoSubscription(userId))?.dodo_customer_id ??
      null;
    if (!customerId) {
      res.status(404).json({ error: 'no_dodo_customer' });
      return;
    }
    if (!isDodoConfigured()) {
      sendPaymentsUnavailable(res);
      return;
    }
    const session = await getDodoClient().customers.customerPortal.create(customerId, {
      return_url: `${webBaseUrl()}/billing`,
    });
    res.json({ url: session.link });
  } catch (err: any) {
    console.error('[GET /api/billing/portal]', err?.message ?? err);
    res.status(502).json({ error: 'portal_failed' });
  }
});

// ── POST /api/billing/dodo/webhook ────────────────────────────────────────────
// PUBLIC route — authenticated by the Standard Webhooks signature.
// Mounted with express.raw() in index.ts BEFORE express.json() (raw body needed).
// Processed whenever the secret is set, even with WEB_CHECKOUT_ENABLED off, so
// existing website subscribers keep renewing / cancelling correctly.
billingRouter.post('/dodo/webhook', async (req: Request, res) => {
  const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
  let catalog: CatalogLookup | null = null;
  try {
    const c = await getCatalog();
    catalog = c ? lookup(c) : null;
  } catch {
    catalog = null;
  }
  const result = await handleDodoWebhook(
    { rawBody, headers: req.headers as Record<string, string | string[] | undefined> },
    {
      secret: dodoWebhookSecret(),
      verify: verifyDodoWebhook,
      store,
      catalog,
      applyLocalPending: (subId, productId) => applyLocalPendingChange(getDodoClient(), subId, productId),
      alert: dodoAlert,
    },
  );
  res.status(result.status).json(result.body);
});

// ═══════════════════════════════════════════════════════════════════════════════
// GOOGLE PLAY BILLING
// ═══════════════════════════════════════════════════════════════════════════════

// ── POST /api/billing/play/verify ─────────────────────────────────────────────
// Called by the Flutter app right after a Play purchase completes.
// Verifies the purchase token with Google, updates tier, acknowledges the purchase.
billingRouter.post('/play/verify', verifyToken, async (req: any, res) => {
  try {
    const { purchaseToken, productId } = req.body as {
      purchaseToken?: string;
      productId?: string;
    };

    if (!purchaseToken || !productId) {
      res.status(400).json({ error: 'purchaseToken and productId are required' });
      return;
    }

    const tier = PLAY_PRODUCT_TO_TIER[productId];
    if (!tier) {
      res.status(400).json({ error: `Unknown Play product: ${productId}` });
      return;
    }

    let publisher: ReturnType<typeof getAndroidPublisherClient>;
    try {
      publisher = getAndroidPublisherClient();
    } catch (err: any) {
      res.status(503).json({ error: err.message });
      return;
    }

    // Fetch subscription state from Google (source of truth)
    let sub: any;
    try {
      const resp = await publisher.purchases.subscriptionsv2.get({
        packageName: PLAY_PACKAGE_NAME,
        token: purchaseToken,
      });
      sub = resp.data;
    } catch (err: any) {
      console.error('[play/verify] Google API error:', err.message);
      res.status(502).json({ error: 'Could not verify purchase with Google' });
      return;
    }

    const userId: string = req.user.id;
    const lineItem = sub.lineItems?.[0] ?? {};
    const expiresAt: string | null = lineItem.expiryTime ?? null;
    const status = mapSubscriptionState(sub.subscriptionState);
    const basePlanId = extractBasePlanId(sub);

    // Security: reject token already claimed by a different live user.
    // Three cases — keep them explicit; the distinction is the whole point:
    //   A. existing.user_id === userId     → same user re-registering; fall through (idempotent)
    //   B. existing.user_id !== null/userId → different live user; 409
    //   C. existing.user_id === null        → orphaned row (prior owner deleted their account);
    //                                         adopt it — the upsert below re-associates the row
    //                                         with the new user and repopulates raw_notification.
    const { data: existing } = await db
      .from('user_subscriptions')
      .select('id, user_id')
      .eq('purchase_token', purchaseToken)
      .maybeSingle();

    if (existing) {
      if (existing.user_id === null) {
        // Case C — adopt
        const maskedToken = purchaseToken.slice(0, 12) + '…';
        console.log(
          `[play/verify] adopting orphaned subscription row ` +
          `row=${existing.id} user=${userId} token=${maskedToken}`
        );
        // Fall through to upsert; upsert writes user_id so no separate UPDATE is needed.
      } else if (existing.user_id !== userId) {
        // Case B — real conflict
        res.status(409).json({ error: 'Purchase token already associated with another account' });
        return;
      }
      // Case A — same user, fall through
    }

    if (!isActiveState(sub.subscriptionState)) {
      // Pending payment (slow method). Record the token against this user BEFORE
      // returning 402, so that when the payment settles the RTDN handler (or the
      // reconcile cron) can find the owner, grant the tier and acknowledge —
      // without depending on the user reopening the app within Google's 3-day
      // auto-refund window. No tier is granted here.
      if (status === 'pending') {
        const { error: pendingErr } = await db.from('user_subscriptions').upsert(
          {
            user_id:          userId,
            platform:         'google_play',
            purchase_token:   purchaseToken,
            product_id:       productId,
            base_plan_id:     basePlanId,
            expires_at:       expiresAt,
            status:           'pending',
            acknowledged:     false,
            raw_notification: sub,
            updated_at:       new Date().toISOString(),
          },
          { onConflict: 'purchase_token' }
        );
        if (pendingErr) {
          console.error(
            `[play/verify] pending row upsert FAILED user=${userId} productId=${productId} ` +
            `token=${purchaseToken.slice(0, 20)}:`, pendingErr
          );
          await sendGrantFailureAlert({
            context:       'tier_grant',
            userId,
            userEmail:     undefined,
            productOrTier: `${productId} (${tier}, pending)`,
            transactionId: purchaseToken.slice(0, 20),
            provider:      'google_play',
            errorMessage:  `pending row not recorded: ${pendingErr.message}`,
          });
        } else {
          console.log(`[play/verify] recorded pending purchase user=${userId} productId=${productId}`);
        }
      }
      res.status(402).json({
        error: 'Subscription is not active',
        state: sub.subscriptionState,
      });
      return;
    }

    // Upsert subscription record (idempotent — safe to call twice with same token)
    const { error: upsertSubError } = await db.from('user_subscriptions').upsert(
      {
        user_id:          userId,
        platform:         'google_play',
        purchase_token:   purchaseToken,
        product_id:       productId,
        base_plan_id:     basePlanId,
        expires_at:       expiresAt,
        status,
        acknowledged:     false,
        raw_notification: sub,
        updated_at:       new Date().toISOString(),
      },
      { onConflict: 'purchase_token' }
    );
    if (upsertSubError) {
      const maskedToken = purchaseToken.slice(0, 20);
      console.error(
        `[play/verify] user_subscriptions upsert FAILED user=${userId} productId=${productId} token=${maskedToken}:`,
        upsertSubError
      );
      await sendGrantFailureAlert({
        context:       'tier_grant',
        userId,
        userEmail:     undefined,
        productOrTier: `${productId} (${tier})`,
        transactionId: maskedToken,
        provider:      'google_play',
        errorMessage:  upsertSubError.message,
      });
      res.status(500).json({ error: 'Failed to record subscription' });
      return;
    }

    // Update user's tier. A higher tier from a live website (Dodo) subscription,
    // or the owner tier, is never lowered by a Play purchase.
    const [{ data: tierRow }, dodoTier] = await Promise.all([
      db.from('users').select('subscription_tier').eq('id', userId).maybeSingle(),
      activeDodoTier(userId),
    ]);
    const { error: tierUpdateError } = await db.from('users').update({
      subscription_tier: tierOnGrant(tierRow?.subscription_tier, tier, dodoTier),
      updated_at: new Date().toISOString(),
    }).eq('id', userId);
    if (tierUpdateError) {
      const maskedToken = purchaseToken.slice(0, 20);
      console.error(
        `[play/verify] users.update FAILED user=${userId} productId=${productId} token=${maskedToken}:`,
        tierUpdateError
      );
      await sendGrantFailureAlert({
        context:       'tier_grant',
        userId,
        userEmail:     undefined,
        productOrTier: `${productId} (${tier})`,
        transactionId: maskedToken,
        provider:      'google_play',
        errorMessage:  tierUpdateError.message,
      });
      res.status(500).json({ error: 'Failed to grant subscription tier' });
      return;
    }

    // Acknowledge the purchase (unacknowledged purchases auto-refund after 3 days)
    await acknowledgeIfNeeded(publisher, sub, productId, purchaseToken, '[play/verify]');

    res.json({
      ok:            true,
      tier,
      tier_label_he: TIER_LABEL_HE[tier] ?? tier,
      expires_at:    expiresAt,
    });
  } catch (err: any) {
    console.error('[POST /api/billing/play/verify]', err);
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/billing/play/rtdn ───────────────────────────────────────────────
// Real-time Developer Notifications from Google Cloud Pub/Sub (push subscription).
// PUBLIC route — no Bearer token. Authenticated via OIDC JWT in Authorization header.
billingRouter.post('/play/rtdn', async (req: Request, res) => {
  // 1. Verify OIDC JWT from Google (signature + issuer mandatory)
  const authHeader = req.headers.authorization ?? '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!bearerToken) {
    console.warn('[play/rtdn] Missing Authorization header');
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  try {
    const ticket = await oidcClient.verifyIdToken({ idToken: bearerToken });
    const payload = ticket.getPayload();
    if (!payload || payload.iss !== 'https://accounts.google.com') {
      console.warn('[play/rtdn] Invalid OIDC issuer:', payload?.iss);
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
  } catch (err: any) {
    console.warn('[play/rtdn] OIDC verification failed:', err.message);
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  // 2. Decode Pub/Sub envelope — always return 200 after this point so Pub/Sub doesn't retry
  try {
    const message = req.body?.message;
    if (!message?.data) {
      res.json({ received: true });
      return;
    }

    const decoded = Buffer.from(message.data, 'base64').toString('utf8');
    const envelope = JSON.parse(decoded);
    const notification = envelope.subscriptionNotification;

    if (!notification) {
      // Test notification or voided purchase notification — ack and move on
      console.log('[play/rtdn] Non-subscription notification, acking');
      res.json({ received: true });
      return;
    }

    const { purchaseToken, subscriptionId } = notification as {
      purchaseToken: string;
      subscriptionId: string;
      notificationType: number;
    };

    // 3. Look up token to find user — if unknown, ack and exit (don't error-loop Pub/Sub)
    const { data: subRecord } = await db
      .from('user_subscriptions')
      .select('user_id')
      .eq('purchase_token', purchaseToken)
      .eq('platform', PLAY_PLATFORM)
      .maybeSingle();

    if (!subRecord) {
      console.log('[play/rtdn] Unknown purchase token, acking');
      res.json({ received: true });
      return;
    }

    // Guard: if user_id is null the account was deleted and raw_notification was already
    // redacted. Do NOT overwrite it with a fresh Google payload (which would re-introduce
    // latestOrderId, externalAccountIdentifiers, and other PII fields).
    if (subRecord.user_id === null) {
      console.log('[play/rtdn] Deleted account (user_id=null) — skipping raw_notification write');
      res.json({ received: true });
      return;
    }

    // 4. Fetch current state from Google (source of truth; don't trust notificationType alone)
    let sub: any;
    let publisher: ReturnType<typeof getAndroidPublisherClient>;
    try {
      publisher = getAndroidPublisherClient();
      const resp = await publisher.purchases.subscriptionsv2.get({
        packageName: PLAY_PACKAGE_NAME,
        token:       purchaseToken,
      });
      sub = resp.data;
    } catch (err: any) {
      console.error('[play/rtdn] Google API error:', err.message);
      // Still ack — we'll catch it on the next RTDN
      res.json({ received: true });
      return;
    }

    const status = mapSubscriptionState(sub.subscriptionState);
    const lineItem = sub.lineItems?.[0] ?? {};
    const expiresAt: string | null = lineItem.expiryTime ?? null;
    const active = isActiveState(sub.subscriptionState);

    // Determine tier to apply. null = leave users.subscription_tier untouched.
    // Isolation: a live website (Dodo) subscription is never downgraded by Play —
    // Play grants the higher of the two, and a Play loss falls back to the Dodo tier.
    const productTier = PLAY_PRODUCT_TO_TIER[subscriptionId];
    const [{ data: currentRow }, dodoTier] = await Promise.all([
      db.from('users').select('subscription_tier').eq('id', subRecord.user_id).maybeSingle(),
      activeDodoTier(subRecord.user_id),
    ]);
    const currentTier: string | null = currentRow?.subscription_tier ?? null;
    let newTier: string | null;
    if (active && productTier) {
      // Active or in grace period — keep / restore tier
      newTier = tierOnGrant(currentTier, productTier, dodoTier);
    } else if (status === 'pending' || status === 'unknown') {
      // Payment still pending (or a state we do not recognise): this token never
      // granted anything, so it must not take anything away either — the user
      // may hold a tier from another purchase.
      newTier = null;
    } else if (status === 'cancelled') {
      // Cancelled but not yet expired — keep access until period end
      const { data: userData, error: userReadError } = await db
        .from('users')
        .select('subscription_tier')
        .eq('id', subRecord.user_id)
        .single();
      if (userReadError) {
        console.error(
          `[play/rtdn] users.select FAILED (cancelled branch) user=${subRecord.user_id}:`,
          userReadError
        );
      }
      newTier = userData?.subscription_tier ?? 'free';
    } else {
      // expired / paused / on-hold / revoked → downgrade immediately,
      // to the Dodo tier if the user also has a live website subscription.
      newTier = tierOnLoss(currentTier, dodoTier);
    }

    // 5. Update user_subscriptions and users tables
    const { error: subUpdateError } = await db.from('user_subscriptions').update({
      status,
      expires_at:       expiresAt,
      base_plan_id:     extractBasePlanId(sub),
      raw_notification: sub,
      updated_at:       new Date().toISOString(),
    }).eq('purchase_token', purchaseToken).eq('platform', PLAY_PLATFORM);

    if (subUpdateError) {
      console.error(
        `[play/rtdn] user_subscriptions UPDATE FAILED token=${purchaseToken}:`,
        subUpdateError
      );
    }

    if (newTier === null) {
      console.log(
        `[play/rtdn] user=${subRecord.user_id} state=${sub.subscriptionState} status=${status} — tier unchanged`
      );
      res.json({ received: true });
      return;
    }

    const { data: tierUpdateRows, error: tierUpdateError } = await db.from('users').update({
      subscription_tier: newTier,
      updated_at:        new Date().toISOString(),
    }).eq('id', subRecord.user_id).select('id');

    // A payment that settled after the app's verify call got a 402 (pending) is
    // granted here, and nothing else will acknowledge it — so RTDN must, or Google
    // refunds it after 3 days. Only acknowledge once the tier write succeeded.
    if (active && productTier && !tierUpdateError && tierUpdateRows && tierUpdateRows.length > 0) {
      await acknowledgeIfNeeded(publisher!, sub, subscriptionId, purchaseToken, '[play/rtdn]');
    }

    if (tierUpdateError) {
      console.error(
        `[play/rtdn] users.update FAILED user=${subRecord.user_id} tier=${newTier}:`,
        tierUpdateError
      );
      await sendGrantFailureAlert({
        context:       'tier_grant',
        userId:        subRecord.user_id,
        userEmail:     undefined,
        productOrTier: `${subscriptionId} (${newTier})`,
        transactionId: purchaseToken,
        provider:      'google_play',
        errorMessage:  tierUpdateError.message,
      });
    } else if (!tierUpdateRows || tierUpdateRows.length === 0) {
      console.error(
        `[play/rtdn] users.update ZERO ROWS user=${subRecord.user_id} — user record not found`
      );
      await sendGrantFailureAlert({
        context:       'tier_grant',
        userId:        subRecord.user_id,
        userEmail:     undefined,
        productOrTier: `${subscriptionId} (${newTier})`,
        transactionId: purchaseToken,
        provider:      'google_play',
        errorMessage:  'users.update affected 0 rows — user record not found',
      });
    }

    console.log(
      `[play/rtdn] user=${subRecord.user_id} ` +
      `state=${sub.subscriptionState} status=${status} tier=${newTier}`
    );
  } catch (err: any) {
    console.error('[play/rtdn] handler error:', err);
  }

  // Always ack to Pub/Sub — never 4xx/5xx on a structurally valid message
  res.json({ received: true });
});

// ── GET /api/billing/play/status ──────────────────────────────────────────────
billingRouter.get('/play/status', verifyToken, async (req: any, res) => {
  try {
    const userId: string = req.user.id;

    const [userData, subData] = await Promise.all([
      db.from('users').select('subscription_tier').eq('id', userId).single(),
      db
        .from('user_subscriptions')
        .select('status, expires_at, product_id, base_plan_id')
        .eq('user_id', userId)
        .eq('platform', 'google_play')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    const tier: string = userData.data?.subscription_tier ?? 'free';
    const sub = subData.data;

    res.json({
      platform:      'google_play',
      tier,
      tier_label_he: TIER_LABEL_HE[tier] ?? tier,
      status:        sub?.status ?? null,
      expires_at:    sub?.expires_at ?? null,
      product_id:    sub?.product_id ?? null,
      base_plan_id:  sub?.base_plan_id ?? null,
    });
  } catch (err: any) {
    console.error('[GET /api/billing/play/status]', err);
    res.status(500).json({ error: err.message });
  }
});
