/**
 * Unit tests for Dodo Payments (website payments).
 * Self-contained — mocked Dodo SDK, in-memory store, dummy env, no network.
 *
 * Run with:
 *   cd packages/api && npx tsx src/tests/dodo.test.ts
 */

// Dummy env BEFORE any import that reads it (dotenv never overrides set values).
process.env.SUPABASE_URL              = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'dummy-service-role';
process.env.DODO_PAYMENTS_API_KEY     = 'dummy-api-key';
process.env.DODO_PAYMENTS_ENVIRONMENT = 'test_mode';
process.env.DODO_PAYMENTS_WEBHOOK_SECRET = '';
process.env.RESEND_API_KEY            = '';

import crypto from 'crypto';
import DodoPayments from 'dodopayments';
import { WEB_PRODUCTS, normalizeProductName, subscriptionKey, packKey, PLAY_SUBSCRIPTION_SKUS } from '@gina-haya/shared';
import { buildCatalog, isCatalogComplete, lookup, refreshCatalog, listAllProducts, type CatalogLookup } from '../services/dodo/catalog';
import { verifyDodoWebhook } from '../services/dodo/client';
import { handleDodoWebhook, processDodoEvent, type WebhookDeps } from '../services/dodo/webhook';
import { changeDodoPlan } from '../services/dodo/changePlan';
import { cancelPendingChange, cancelSubscription, resumeSubscription, getPaymentStatus, paymentState } from '../services/dodo/manage';
import { createDodoCheckout } from '../services/dodo/checkout';
import { dodoGrantsAccess, tierOnGrant, tierOnLoss, higherTier } from '../services/dodo/access';
import type { BillingStore, DodoSubRow, DodoSubUpsert, PackPurchase } from '../services/dodo/store';
import { classifyPlanChange, isPendingDue, PENDING_DUE_TOLERANCE_MS } from '../services/planChange';
import { PLAY_PRODUCT_TO_TIER } from '../config/playProducts';
import { PRODUCTS } from '../config/products';

// ── harness ──────────────────────────────────────────────────────────────────
let passed = 0;
let failed = 0;
function assert(cond: boolean, label: string): void {
  if (cond) { console.log(`  PASS: ${label}`); passed++; }
  else { console.error(`  FAIL: ${label}`); failed++; }
}
function eq<T>(actual: T, expected: T, label: string): void {
  assert(JSON.stringify(actual) === JSON.stringify(expected),
    `${label} — got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
}
async function section(name: string, fn: () => Promise<void> | void): Promise<void> {
  console.log(`\n${name}`);
  try { await fn(); } catch (err: any) { console.error(`  FAIL: ${name} threw: ${err?.stack ?? err}`); failed++; }
}

// ── fixtures ─────────────────────────────────────────────────────────────────
/** Dodo listing with the dashboard's names (en dash), plus noise. */
function dodoListing(): Array<{ product_id: string; name: string }> {
  return [
    ...WEB_PRODUCTS.map((p, i) => ({ product_id: `pdt_${i}`, name: p.dodoName })),
    { product_id: 'pdt_other', name: 'Some Other Product' },
  ];
}
const CATALOG = buildCatalog(dodoListing());
const LOOKUP: CatalogLookup = lookup(CATALOG);
const pid = (key: Parameters<CatalogLookup['productIdForKey']>[0]) => LOOKUP.productIdForKey(key)!;

const DAY = 24 * 60 * 60 * 1000;
const future = (days = 20) => new Date(Date.now() + days * DAY).toISOString();
const past   = (days = 2)  => new Date(Date.now() - days * DAY).toISOString();

class MemStore implements BillingStore {
  webhooks = new Map<string, { type: string; processed: boolean }>();
  users = new Map<string, { tier: string; dodoCustomer: string | null }>();
  subs = new Map<string, DodoSubRow>();
  playTier = new Map<string, string>();
  purchases = new Map<string, PackPurchase>();
  credits = new Map<string, { total: number; used: number }>();
  tierWrites: Array<[string, string]> = [];

  async claimWebhook(id: string, type: string) {
    if (this.webhooks.has(id)) return false;
    this.webhooks.set(id, { type, processed: false });
    return true;
  }
  async markWebhookProcessed(id: string) { this.webhooks.get(id)!.processed = true; }
  async releaseWebhook(id: string) { this.webhooks.delete(id); }
  async userExists(id: string) { return this.users.has(id); }
  async findUserByDodoCustomer(c: string) {
    for (const [id, u] of this.users) if (u.dodoCustomer === c) return id;
    for (const s of this.subs.values()) if (s.dodo_customer_id === c && s.user_id) return s.user_id;
    return null;
  }
  async rememberDodoCustomer(id: string, c: string) {
    const u = this.users.get(id); if (u && !u.dodoCustomer) u.dodoCustomer = c;
  }
  async getUserDodoCustomer(id: string) { return this.users.get(id)?.dodoCustomer ?? null; }
  async getDodoSubscription(subId: string) { return this.subs.get(subId) ?? null; }
  async getLiveDodoSubscription(userId: string) {
    return [...this.subs.values()].find(s => s.user_id === userId && dodoGrantsAccess(s)) ?? null;
  }
  async upsertDodoSubscription(row: DodoSubUpsert) {
    const prev = this.subs.get(row.purchase_token) ?? {
      user_id: null, purchase_token: row.purchase_token, platform: 'dodo', product_id: null, base_plan_id: null,
      status: null, expires_at: null, cancel_at_period_end: false, dodo_customer_id: null,
      dodo_subscription_id: null, dodo_product_id: null, pending_tier: null, pending_interval: null,
      pending_effective_at: null, pending_in_provider: false,
    };
    this.subs.set(row.purchase_token, { ...prev, ...row, platform: 'dodo' });
  }
  async getActivePlayTier(id: string) { return this.playTier.get(id) ?? null; }
  async getUserTier(id: string) { return this.users.get(id)?.tier ?? null; }
  async setUserTier(id: string, tier: string) { this.users.get(id)!.tier = tier; this.tierWrites.push([id, tier]); }
  async getPurchaseByPayment(p: string) { return this.purchases.get(p) ?? null; }
  /** Mirrors SQL dodo_grant_pack_purchase (047): insert-or-nothing, credits only on insert, all-or-nothing. */
  grantCalls = 0;
  async grantPackPurchase(p: { userId: string; productId: string; creditType: string; credits: number; paymentId: string }) {
    this.grantCalls++;
    if (this.purchases.has(p.paymentId)) return false;          // ON CONFLICT DO NOTHING → no credit change
    const k = `${p.userId}:${p.creditType}`;
    const c = { ...(this.credits.get(k) ?? { total: 0, used: 0 }) };
    c.total += p.credits;
    // commit both writes together
    this.purchases.set(p.paymentId, { user_id: p.userId, product_id: p.productId, status: 'completed' });
    this.credits.set(k, c);
    return true;
  }
  async markPurchaseRefunded(p: string) { this.purchases.get(p)!.status = 'refunded'; }
  async revokeUnusedCredits(userId: string, type: string, qty: number) {
    const c = this.credits.get(`${userId}:${type}`);
    if (!c) return 0;
    const remove = Math.min(qty, Math.max(0, c.total - c.used));
    c.total -= remove;
    return remove;
  }
  credit(userId: string, type: string) { return this.credits.get(`${userId}:${type}`) ?? { total: 0, used: 0 }; }
}

function newStore(): MemStore {
  const s = new MemStore();
  s.users.set('u1', { tier: 'free', dodoCustomer: null });
  s.users.set('u2', { tier: 'free', dodoCustomer: 'cus_2' });
  return s;
}

function deps(store: MemStore, extra: Partial<WebhookDeps> = {}): WebhookDeps {
  return { store, catalog: LOOKUP, ...extra };
}

function subEvent(type: string, over: Record<string, unknown> = {}) {
  return {
    type,
    data: {
      subscription_id: 'sub_1',
      product_id: pid(subscriptionKey('advanced', 'monthly')),
      status: 'active',
      next_billing_date: future(),
      cancel_at_next_billing_date: false,
      customer: { customer_id: 'cus_1', email: 'a@b.c', name: 'A' },
      metadata: { user_id: 'u1', kind: 'subscription', key: subscriptionKey('advanced', 'monthly') },
      ...over,
    },
  };
}

function packPayment(over: Record<string, unknown> = {}) {
  return {
    type: 'payment.succeeded',
    data: {
      payment_id: 'pay_1',
      subscription_ids: [],
      total_amount: 1800,
      currency: 'ILS',
      customer: { customer_id: 'cus_1', email: 'a@b.c', name: 'A' },
      metadata: { user_id: 'u1', kind: 'pack', key: packKey('analysis', 6) },
      product_cart: [{ product_id: pid(packKey('analysis', 6)), quantity: 1 }],
      ...over,
    },
  };
}

// ── Standard Webhooks signing (same scheme the SDK verifies) ─────────────────
const SECRET = 'whsec_' + Buffer.from('test-signing-secret-0123456789abcdef').toString('base64');
function sign(id: string, ts: number, body: string, secret = SECRET): string {
  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  return 'v1,' + crypto.createHmac('sha256', key).update(`${id}.${ts}.${body}`).digest('base64');
}
function signedRequest(event: object, id = 'msg_1', ts = Math.floor(Date.now() / 1000), secret = SECRET) {
  const rawBody = JSON.stringify(event);
  return {
    rawBody,
    headers: { 'webhook-id': id, 'webhook-timestamp': String(ts), 'webhook-signature': sign(id, ts, rawBody, secret) },
  };
}

// ── mocked SDK (subscriptions only) ──────────────────────────────────────────
function mockClient(initial: { product_id: string; next_billing_date: string }, opts: { refuseSchedule?: boolean } = {}) {
  const calls: Array<{ method: string; args: any[] }> = [];
  const state: any = { ...initial, status: 'active', scheduled_change: null };
  const subscriptions = {
    async changePlan(id: string, body: any) {
      calls.push({ method: 'changePlan', args: [id, body] });
      if (body.effective_at === 'next_billing_date') {
        if (opts.refuseSchedule) {
          throw DodoPayments.APIError.generate(422, { message: 'scheduling not supported' }, 'scheduling not supported', new Headers());
        }
        state.scheduled_change = { id: 'sc_1', product_id: body.product_id, effective_at: state.next_billing_date, addons: [], created_at: '' };
      } else {
        state.product_id = body.product_id;
      }
      return {};
    },
    async retrieve(id: string) { calls.push({ method: 'retrieve', args: [id] }); return { ...state }; },
    async cancelChangePlan(id: string) { calls.push({ method: 'cancelChangePlan', args: [id] }); state.scheduled_change = null; },
  };
  return { client: { subscriptions } as any, calls, state };
}

function liveSub(over: Partial<DodoSubRow> = {}): DodoSubRow {
  return {
    user_id: 'u1', purchase_token: 'sub_1', platform: 'dodo', product_id: 'advanced', base_plan_id: 'monthly',
    status: 'active', expires_at: future(), cancel_at_period_end: false, dodo_customer_id: 'cus_1',
    dodo_subscription_id: 'sub_1', dodo_product_id: pid(subscriptionKey('advanced', 'monthly')),
    pending_tier: null, pending_interval: null, pending_effective_at: null, pending_in_provider: false,
    ...over,
  };
}

// ═════════════════════════════════════════════════════════════════════════════
(async () => {

await section('1. Product-name normalisation', () => {
  const target = normalizeProductName('Grower – Monthly');
  eq(normalizeProductName('grower - monthly'), target, 'hyphen + lower case');
  eq(normalizeProductName('GROWER —  Monthly'), target, 'em dash + double space');
  eq(normalizeProductName('  Grower‐Monthly '), target, 'unicode hyphen, no spaces, padding');
  eq(normalizeProductName('Grower − Monthly'), target, 'minus sign');
  assert(normalizeProductName('Grower – Yearly') !== target, 'different interval does not match');
  eq(normalizeProductName('Analysis   And Full Report – 12 Pack'), 'analysis and full report-12 pack', 'inner whitespace collapsed');
});

await section('2. Catalog mapping', () => {
  eq(WEB_PRODUCTS.length, 12, '12 web products defined');
  assert(isCatalogComplete(CATALOG), 'all 12 found with the dashboard names');
  eq(CATALOG.missing, [], 'nothing missing');
  eq(LOOKUP.keyForProductId('pdt_other'), undefined, 'unrelated product ignored');

  // Names typed differently in Dodo still map.
  const sloppy = WEB_PRODUCTS.map((p, i) => ({ product_id: `x_${i}`, name: p.dodoName.replace('–', '-').toUpperCase() }));
  const c2 = buildCatalog(sloppy);
  assert(isCatalogComplete(c2), 'hyphen + upper-case names still map');
  eq(lookup(c2).productIdForKey(subscriptionKey('professional', 'yearly')),
     `x_${WEB_PRODUCTS.findIndex(p => p.key === 'sub:professional:yearly')}`, 'Professional – Yearly id');

  // Missing products are listed by name.
  const partial = dodoListing().filter(p => p.name !== 'Tracker Report – 6 Pack' && p.name !== 'Gardener – Yearly');
  const c3 = buildCatalog(partial);
  assert(!isCatalogComplete(c3), 'incomplete when products are missing');
  eq(c3.missing.sort(), ['Gardener – Yearly', 'Tracker Report – 6 Pack'], 'missing names reported');
  eq(lookup(c3).productIdForKey(packKey('analysis', 3)), pid(packKey('analysis', 3)), 'present products still map');
});

await section('2b. Catalog pagination (all pages are read)', async () => {
  // Mock of GET /products: 0-indexed pages, at most 10 items per page whatever
  // page_size is asked for (Dodo's default), newest first → the two oldest
  // products (Grower – Monthly / Yearly) are only on the second page.
  const all = dodoListing().filter(p => p.product_id !== 'pdt_other').reverse();
  const requests: any[] = [];
  const pagedClient = {
    products: {
      list: async (q: any) => {
        requests.push(q);
        const size = Math.min(q?.page_size ?? 10, 10);
        const n = q?.page_number ?? 0;
        return { items: all.slice(n * size, n * size + size) };
      },
    },
  } as any;

  const items = await listAllProducts(pagedClient);
  eq(items.length, 12, 'page 1 (10) + page 2 (2) = 12 products listed');
  eq(requests.map(r => r.page_number), [0, 1, 2], 'pages 0, 1, 2 requested (stops on the empty page)');
  assert(requests.every(r => r.archived === false), 'non-archived filter kept on every page');
  assert(requests.every(r => r.page_size === 100), 'page_size 100 requested');

  const logs: string[] = [];
  const origLog = console.log;
  console.log = (...a: any[]) => { logs.push(a.join(' ')); };
  let catalog;
  try {
    catalog = await refreshCatalog(pagedClient);
  } finally {
    console.log = origLog;
  }
  assert(isCatalogComplete(catalog!), 'all 12 mapped');
  eq(catalog!.missing, [], 'nothing missing');
  assert(!!catalog!.byKey[subscriptionKey('gardener_pro', 'monthly')], 'Grower – Monthly (page 2) mapped');
  assert(!!catalog!.byKey[subscriptionKey('gardener_pro', 'yearly')], 'Grower – Yearly (page 2) mapped');
  assert(logs.includes('[dodo/catalog] 12/12 products mapped (test_mode)'), 'info line logged');

  // A page that repeats the previous one (no new ids) ends the loop.
  let calls = 0;
  const repeating = { products: { list: async () => { calls++; return { items: all.slice(0, 5) }; } } } as any;
  eq((await listAllProducts(repeating)).length, 5, 'repeated page not double-counted');
  eq(calls, 2, 'loop stops when a page adds nothing new');
});

await section('3. Shared entitlement map', () => {
  eq(PLAY_PRODUCT_TO_TIER, PLAY_SUBSCRIPTION_SKUS, 'Play SKUs come from @gina-haya/shared');
  eq(PRODUCTS.tracker_pack_12.quantity, 12, 'tracker 12-pack = 12 credits');
  eq(PRODUCTS.analysis_pack_3.type, 'analysis', 'analysis 3-pack type');
  const grower = WEB_PRODUCTS.find(p => p.dodoName === 'Grower – Monthly')!;
  eq(grower.entitlement, { kind: 'subscription', tier: 'gardener_pro', interval: 'monthly' }, 'Grower = gardener_pro');
  eq(WEB_PRODUCTS.find(p => p.dodoName === 'Gardener – Yearly')!.entitlement, { kind: 'subscription', tier: 'advanced', interval: 'yearly' }, 'Gardener = advanced');
});

await section('4. Webhook signature (SDK Standard Webhooks)', async () => {
  const store = newStore();
  const d = { ...deps(store), secret: SECRET, verify: verifyDodoWebhook };
  const ok = await handleDodoWebhook(signedRequest(packPayment(), 'msg_ok'), d);
  eq(ok.status, 200, 'valid signature accepted');

  const bad = signedRequest(packPayment(), 'msg_bad');
  bad.headers['webhook-signature'] = sign('msg_bad', Number(bad.headers['webhook-timestamp']), bad.rawBody, 'whsec_' + Buffer.from('wrong-secret').toString('base64'));
  eq((await handleDodoWebhook(bad, d)).status, 401, 'wrong secret → 401');

  const tampered = signedRequest(packPayment(), 'msg_t');
  tampered.rawBody = tampered.rawBody.replace('pay_1', 'pay_X');
  eq((await handleDodoWebhook(tampered, d)).status, 401, 'tampered body → 401');

  const old = signedRequest(packPayment({ payment_id: 'pay_old' }), 'msg_old', Math.floor(Date.now() / 1000) - 6 * 60);
  eq((await handleDodoWebhook(old, d)).status, 401, 'timestamp 6 min old → 401');

  const missing = signedRequest(packPayment(), 'msg_m');
  delete (missing.headers as any)['webhook-signature'];
  eq((await handleDodoWebhook(missing, d)).status, 401, 'missing signature → 401');

  eq((await handleDodoWebhook(signedRequest(packPayment(), 'msg_ns'), { ...d, secret: null })).status, 503, 'no secret configured → 503');
  eq(store.webhooks.size, 1, 'rejected deliveries never claimed');
});

await section('5. Idempotency', async () => {
  const store = newStore();
  const d = { ...deps(store), secret: SECRET, verify: verifyDodoWebhook };
  const req = signedRequest(packPayment(), 'msg_dup');
  const r1 = await handleDodoWebhook(req, d);
  const r2 = await handleDodoWebhook(req, d);
  eq([r1.status, r2.status], [200, 200], 'both deliveries acknowledged');
  eq(r2.body.duplicate, true, 'second marked duplicate');
  eq(store.credit('u1', 'analysis').total, 6, 'credits granted exactly once');
  assert(store.webhooks.get('msg_dup')!.processed, 'webhook marked processed');

  // Same payment under a different webhook-id: still one grant.
  await handleDodoWebhook(signedRequest(packPayment(), 'msg_dup2'), d);
  eq(store.credit('u1', 'analysis').total, 6, 'same payment id never granted twice');

  // A failing handler releases its claim so Dodo's retry is processed.
  const failing = newStore();
  failing.grantPackPurchase = async () => { throw new Error('db down'); };
  const df = { ...deps(failing), secret: SECRET, verify: verifyDodoWebhook };
  const rf = await handleDodoWebhook(signedRequest(packPayment(), 'msg_fail'), df);
  eq(rf.status, 500, 'processing error → 500 (Dodo retries)');
  assert(!failing.webhooks.has('msg_fail'), 'claim released after failure');
});

await section('5b. Atomic pack grant (payment recorded + credits in one transaction)', async () => {
  // Same payment delivered twice (two different webhook ids) → credits added once.
  const store = newStore();
  const d = { ...deps(store), secret: SECRET, verify: verifyDodoWebhook };
  const first  = await handleDodoWebhook(signedRequest(packPayment({ payment_id: 'pay_twice' }), 'msg_a'), d);
  const second = await handleDodoWebhook(signedRequest(packPayment({ payment_id: 'pay_twice' }), 'msg_b'), d);
  eq([first.body.outcome, second.body.outcome], ['pack_granted', 'pack_duplicate'], 'second delivery is a duplicate');
  eq(store.credit('u1', 'analysis').total, 6, 'credits added once');
  eq(store.grantCalls, 2, 'both deliveries went through the single atomic call');

  // Insert conflict: the payment row already exists (e.g. recorded by an earlier
  // attempt whose webhook claim was released) → no credit change at all.
  const conflict = newStore();
  conflict.purchases.set('pay_conflict', { user_id: 'u1', product_id: 'analysis_pack_6', status: 'completed' });
  conflict.credits.set('u1:analysis', { total: 9, used: 2 });
  eq(await processDodoEvent(packPayment({ payment_id: 'pay_conflict' }), deps(conflict)), 'pack_duplicate', 'conflict → pack_duplicate');
  eq(conflict.credit('u1', 'analysis'), { total: 9, used: 2 }, 'credits unchanged on insert conflict');

  // Supabase store: one RPC call with the right arguments; its boolean is passed through.
  const { db } = await import('../db/client');
  const { supabaseBillingStore } = await import('../services/dodo/store');
  const rpcCalls: Array<[string, any]> = [];
  let rpcResult: any = { data: true, error: null };
  const originalRpc = (db as any).rpc;
  const originalFrom = (db as any).from;
  (db as any).rpc = async (fn: string, args: any) => { rpcCalls.push([fn, args]); return rpcResult; };
  (db as any).from = (t: string) => { throw new Error(`unexpected direct table write: ${t}`); };
  try {
    const args = { userId: 'u1', productId: 'tracker_pack_12', creditType: 'tracker', credits: 12, paymentId: 'pay_rpc', amount: 27, currency: 'ILS' };
    eq(await supabaseBillingStore.grantPackPurchase(args), true, 'rpc true → granted');
    rpcResult = { data: false, error: null };
    eq(await supabaseBillingStore.grantPackPurchase(args), false, 'rpc false → not granted (already recorded)');
    rpcResult = { data: null, error: { message: 'boom' } };
    let threw = false;
    try { await supabaseBillingStore.grantPackPurchase(args); } catch { threw = true; }
    assert(threw, 'rpc error throws (→ webhook 500, Dodo retries)');
  } finally {
    (db as any).rpc = originalRpc;
    (db as any).from = originalFrom;
  }
  eq(rpcCalls[0], ['dodo_grant_pack_purchase', {
    p_user_id: 'u1', p_product_id: 'tracker_pack_12', p_credit_type: 'tracker', p_credits: 12,
    p_payment_id: 'pay_rpc', p_amount: 27, p_currency: 'ILS',
  }], 'calls dodo_grant_pack_purchase with all arguments');
});

await section('6. payment.succeeded / payment.failed', async () => {
  const store = newStore();
  eq(await processDodoEvent(packPayment(), deps(store)), 'pack_granted', 'pack granted');
  eq(store.credit('u1', 'analysis').total, 6, '6 analysis credits');
  eq(store.purchases.get('pay_1')!.product_id, 'analysis_pack_6', 'purchase recorded');
  eq(store.users.get('u1')!.dodoCustomer, 'cus_1', 'customer id remembered');

  const viaCart = packPayment({ payment_id: 'pay_2', metadata: {}, product_cart: [{ product_id: pid(packKey('tracker', 3)), quantity: 1 }], customer: { customer_id: 'cus_2' } });
  eq(await processDodoEvent(viaCart, deps(store)), 'pack_granted', 'pack from product_cart + customer fallback');
  eq(store.credit('u2', 'tracker').total, 3, 'u2 got 3 tracker credits');

  eq(await processDodoEvent(packPayment({ payment_id: 'pay_3', subscription_ids: ['sub_1'] }), deps(store)), 'payment_ignored', 'subscription payment ignored');
  eq(await processDodoEvent({ type: 'payment.failed', data: { payment_id: 'pay_f', subscription_ids: [] } }, deps(store)), 'payment_failed_logged', 'payment.failed logged');
  eq(await processDodoEvent({ type: 'dispute.opened', data: {} }, deps(store)), 'ignored', 'unknown event ignored');
  eq(await processDodoEvent(packPayment({ payment_id: 'pay_4', metadata: { user_id: 'nobody' }, customer: { customer_id: 'cus_none' } }), deps(store)), 'user_unresolved', 'unresolvable user');
});

await section('7. subscription.active / renewed / plan_changed', async () => {
  const store = newStore();
  eq(await processDodoEvent(subEvent('subscription.active'), deps(store)), 'tier_granted', 'active grants');
  eq(store.users.get('u1')!.tier, 'advanced', 'tier = advanced (Gardener)');
  const row = store.subs.get('sub_1')!;
  eq([row.platform, row.product_id, row.base_plan_id, row.status, row.dodo_customer_id], ['dodo', 'advanced', 'monthly', 'active', 'cus_1'], 'row stored');

  const nextEnd = future(50);
  await processDodoEvent(subEvent('subscription.renewed', { next_billing_date: nextEnd }), deps(store));
  eq(store.subs.get('sub_1')!.expires_at, nextEnd, 'renewal moves period end');

  await processDodoEvent(subEvent('subscription.plan_changed', { product_id: pid(subscriptionKey('professional', 'yearly')) }), deps(store));
  eq(store.users.get('u1')!.tier, 'professional', 'plan_changed applies the new product (not frozen metadata)');
  eq(store.subs.get('sub_1')!.base_plan_id, 'yearly', 'interval follows product');

  eq(await processDodoEvent(subEvent('subscription.active', { product_id: 'pdt_unknown' }), deps(store)), 'unknown_product', 'unknown product not granted');

  const owner = newStore();
  owner.users.get('u1')!.tier = 'owner';
  await processDodoEvent(subEvent('subscription.active'), deps(owner));
  eq(owner.users.get('u1')!.tier, 'owner', 'owner tier never changed');
});

await section('8. on_hold / failed / cancelled / expired', async () => {
  const store = newStore();
  await processDodoEvent(subEvent('subscription.active'), deps(store));

  eq(await processDodoEvent(subEvent('subscription.on_hold', { status: 'on_hold' }), deps(store)), 'tier_kept', 'on_hold keeps access in period');
  eq([store.users.get('u1')!.tier, store.subs.get('sub_1')!.status], ['advanced', 'on_hold'], 'status flagged, tier kept');

  eq(await processDodoEvent(subEvent('subscription.failed', { status: 'failed' }), deps(store)), 'tier_kept', 'failed keeps access in period');

  eq(await processDodoEvent(subEvent('subscription.on_hold', { status: 'on_hold', next_billing_date: past() }), deps(store)), 'tier_dropped', 'on_hold after period end drops');
  eq(store.users.get('u1')!.tier, 'free', '→ free');

  const c = newStore();
  await processDodoEvent(subEvent('subscription.active'), deps(c));
  eq(await processDodoEvent(subEvent('subscription.cancelled', { status: 'cancelled' }), deps(c)), 'tier_kept', 'cancelled keeps access until period end');
  eq(c.users.get('u1')!.tier, 'advanced', 'still advanced');
  eq(await processDodoEvent(subEvent('subscription.cancelled', { status: 'cancelled', next_billing_date: past() }), deps(c)), 'tier_dropped', 'cancelled past period end drops');
  eq(c.users.get('u1')!.tier, 'free', '→ free');

  const e = newStore();
  await processDodoEvent(subEvent('subscription.active'), deps(e));
  eq(await processDodoEvent(subEvent('subscription.expired', { status: 'expired' }), deps(e)), 'tier_dropped', 'expired drops');
  eq(e.users.get('u1')!.tier, 'free', '→ free');

  const upd = newStore();
  await processDodoEvent(subEvent('subscription.active'), deps(upd));
  await processDodoEvent(subEvent('subscription.updated', { cancel_at_next_billing_date: true }), deps(upd));
  eq(upd.subs.get('sub_1')!.cancel_at_period_end, true, 'subscription.updated syncs cancel_at_period_end');
});

await section('9. refund.succeeded', async () => {
  const store = newStore();
  await processDodoEvent(packPayment(), deps(store));
  eq(await processDodoEvent({ type: 'refund.succeeded', data: { refund_id: 'r1', payment_id: 'pay_1', is_partial: false } }, deps(store)), 'refund_credits_removed', 'pack refund');
  eq(store.credit('u1', 'analysis').total, 0, 'unused credits removed');
  eq(store.purchases.get('pay_1')!.status, 'refunded', 'purchase marked refunded');
  eq(await processDodoEvent({ type: 'refund.succeeded', data: { refund_id: 'r1b', payment_id: 'pay_1', is_partial: false } }, deps(store)), 'refund_duplicate', 'second refund event no effect');

  const used = newStore();
  const alerts: string[] = [];
  await processDodoEvent(packPayment(), deps(used));
  used.credits.get('u1:analysis')!.used = 4;
  await processDodoEvent({ type: 'refund.succeeded', data: { refund_id: 'r2', payment_id: 'pay_1', is_partial: false } }, deps(used, { alert: async s => { alerts.push(s); } }));
  eq(used.credit('u1', 'analysis'), { total: 4, used: 4 }, 'only the 2 unused credits removed');
  eq(alerts, ['dodo_refund_partial_revoke'], 'operator alerted about used credits');

  const subAlerts: string[] = [];
  eq(await processDodoEvent({ type: 'refund.succeeded', data: { refund_id: 'r3', payment_id: 'pay_sub' } }, deps(store, { alert: async s => { subAlerts.push(s); } })), 'refund_manual_review', 'subscription refund → manual review');
  eq(subAlerts, ['dodo_refund_review'], 'alert sent');
});

await section('10. Plan change: upgrade vs downgrade', async () => {
  eq(classifyPlanChange('advanced', 'monthly', 'professional', 'monthly'), 'upgrade', 'higher tier = upgrade');
  eq(classifyPlanChange('advanced', 'monthly', 'advanced', 'yearly'), 'upgrade', 'monthly→yearly = upgrade');
  eq(classifyPlanChange('advanced', 'yearly', 'gardener_pro', 'yearly'), 'downgrade', 'lower tier = downgrade');
  eq(classifyPlanChange('advanced', 'yearly', 'advanced', 'monthly'), 'downgrade', 'yearly→monthly = downgrade');
  eq(classifyPlanChange('advanced', 'monthly', 'advanced', 'monthly'), 'same', 'same plan');

  // Upgrade: immediate, prorated now.
  const store = newStore();
  store.users.get('u1')!.tier = 'advanced';
  const up = mockClient({ product_id: pid(subscriptionKey('advanced', 'monthly')), next_billing_date: future() });
  const r = await changeDodoPlan({ client: up.client, store, catalog: LOOKUP }, 'u1', liveSub(), 'professional', 'monthly');
  eq([r.status, r.body.effective], [200, 'now'], 'upgrade effective now');
  const call = up.calls.find(c => c.method === 'changePlan')!.args[1];
  eq([call.proration_billing_mode, call.effective_at, call.product_id], ['prorated_immediately', 'immediately', pid(subscriptionKey('professional', 'monthly'))], 'Dodo called with prorated_immediately');
  eq(store.users.get('u1')!.tier, 'professional', 'tier upgraded');

  // Downgrade: scheduled in Dodo for period end; access unchanged.
  const ds = newStore();
  ds.users.get('u1')!.tier = 'advanced';
  await ds.upsertDodoSubscription(liveSub());
  const down = mockClient({ product_id: pid(subscriptionKey('advanced', 'monthly')), next_billing_date: liveSub().expires_at! });
  const rd = await changeDodoPlan({ client: down.client, store: ds, catalog: LOOKUP }, 'u1', liveSub(), 'gardener_pro', 'monthly');
  eq([rd.status, rd.body.effective], [200, 'period_end'], 'downgrade at period end');
  const dcall = down.calls.find(c => c.method === 'changePlan')!.args[1];
  eq([dcall.effective_at, dcall.proration_billing_mode], ['next_billing_date', 'full_immediately'], 'scheduled for next_billing_date');
  eq(ds.users.get('u1')!.tier, 'advanced', 'access kept until period end');
  eq([ds.subs.get('sub_1')!.pending_tier, ds.subs.get('sub_1')!.pending_in_provider], ['gardener_pro', true], 'pending stored (scheduled in Dodo)');

  // When Dodo applies it at renewal, the webhook shows the new product → tier switches, pending clears.
  await processDodoEvent(subEvent('subscription.renewed', { product_id: pid(subscriptionKey('gardener_pro', 'monthly')), next_billing_date: future(30) }), deps(ds));
  eq(ds.users.get('u1')!.tier, 'gardener_pro', 'downgrade applied on renewal');
  eq(ds.subs.get('sub_1')!.pending_tier, null, 'pending cleared');

  // Dodo refuses to schedule → local pending, applied on the renewal webhook.
  const ls = newStore();
  ls.users.get('u1')!.tier = 'advanced';
  await ls.upsertDodoSubscription(liveSub());
  const refuse = mockClient({ product_id: pid(subscriptionKey('advanced', 'monthly')), next_billing_date: liveSub().expires_at! }, { refuseSchedule: true });
  const rl = await changeDodoPlan({ client: refuse.client, store: ls, catalog: LOOKUP }, 'u1', liveSub(), 'gardener_pro', 'monthly');
  eq(rl.body.effective, 'period_end', 'still period_end');
  eq(ls.subs.get('sub_1')!.pending_in_provider, false, 'stored as local pending');
  ls.subs.get('sub_1')!.pending_effective_at = past(0.01);
  const applied: string[] = [];
  await processDodoEvent(subEvent('subscription.renewed', { next_billing_date: future(30) }),
    deps(ls, { applyLocalPending: async (_s, p) => { applied.push(p); } }));
  eq(applied, [pid(subscriptionKey('gardener_pro', 'monthly'))], 'local pending applied via Dodo change-plan at renewal');
  eq(ls.users.get('u1')!.tier, 'gardener_pro', 'tier switched at renewal');
  eq(ls.subs.get('sub_1')!.pending_tier, null, 'pending cleared');

  // Same plan with a scheduled downgrade = cancel the downgrade.
  const cs = newStore();
  await cs.upsertDodoSubscription(liveSub({ pending_tier: 'gardener_pro', pending_interval: 'monthly', pending_effective_at: future(), pending_in_provider: true }));
  const cancel = mockClient({ product_id: pid(subscriptionKey('advanced', 'monthly')), next_billing_date: future() });
  const rc = await changeDodoPlan({ client: cancel.client, store: cs, catalog: LOOKUP }, 'u1', cs.subs.get('sub_1')!, 'advanced', 'monthly');
  eq(rc.status, 200, 'same plan with pending → 200');
  assert(cancel.calls.some(c => c.method === 'cancelChangePlan'), 'Dodo scheduled change cancelled');
  eq(cs.subs.get('sub_1')!.pending_tier, null, 'pending cleared');

  eq((await changeDodoPlan({ client: cancel.client, store: cs, catalog: LOOKUP }, 'u1', liveSub(), 'advanced', 'monthly')).status, 400, 'same plan, nothing pending → 400');

  eq(isPendingDue(new Date(Date.now() + PENDING_DUE_TOLERANCE_MS / 2).toISOString()), true, 'pending due within tolerance');
});

await section('11. Play / Dodo isolation', async () => {
  // Pure rules
  eq(higherTier('gardener_pro', 'professional'), 'professional', 'higherTier');
  eq(tierOnGrant('free', 'gardener_pro', 'professional'), 'professional', 'Dodo grant never lowers a higher Play tier');
  eq(tierOnLoss('advanced', 'gardener_pro'), 'gardener_pro', 'Dodo loss falls back to the Play tier');
  eq(tierOnLoss('advanced', null), 'free', 'no other provider → free');
  eq(tierOnLoss('owner', null), 'owner', 'owner never downgraded');
  assert(dodoGrantsAccess({ status: 'cancelled', expires_at: future() }), 'cancelled Dodo row grants until period end');
  assert(!dodoGrantsAccess({ status: 'expired', expires_at: future() }), 'expired Dodo row grants nothing');

  // Dodo expiry with an active Play subscription → Play tier, not free.
  const store = newStore();
  store.playTier.set('u1', 'gardener_pro');
  await processDodoEvent(subEvent('subscription.active'), deps(store));
  eq(store.users.get('u1')!.tier, 'advanced', 'higher Dodo tier granted');
  await processDodoEvent(subEvent('subscription.expired', { status: 'expired' }), deps(store));
  eq(store.users.get('u1')!.tier, 'gardener_pro', 'Dodo expiry keeps the Play tier');

  // Dodo expiry never touches a tier that did not come from Dodo.
  const s2 = newStore();
  await processDodoEvent(subEvent('subscription.active', { product_id: pid(subscriptionKey('gardener_pro', 'monthly')) }), deps(s2));
  s2.users.get('u1')!.tier = 'professional'; // e.g. granted by Play afterwards
  s2.playTier.set('u1', 'professional');
  await processDodoEvent(subEvent('subscription.expired', { status: 'expired', product_id: pid(subscriptionKey('gardener_pro', 'monthly')) }), deps(s2));
  eq(s2.users.get('u1')!.tier, 'professional', 'Play-granted tier untouched by Dodo expiry');

  // Play reconcile only ever selects / updates google_play rows.
  const { db } = await import('../db/client');
  const { reconcilePlaySubs } = await import('../services/reconcilePlaySubs');
  const filters: Array<[string, unknown]> = [];
  const original = db.from.bind(db);
  (db as any).from = (table: string) => {
    const q: any = {
      select: () => q,
      eq: (col: string, val: unknown) => { filters.push([col, val]); return q; },
      or: () => q,
      then: (resolve: any) => resolve({ data: [], error: null }),
    };
    assert(table === 'user_subscriptions', `reconcile reads ${table}`);
    return q;
  };
  try {
    const result = await reconcilePlaySubs({ apply: true, staleOnly: true });
    eq(result.changed, 0, 'no rows → nothing changed');
  } finally {
    (db as any).from = original;
  }
  assert(filters.some(([c, v]) => c === 'platform' && v === 'google_play'), 'reconcile query filtered to platform = google_play');
  assert(!filters.some(([c, v]) => c === 'platform' && v === 'dodo'), 'reconcile never selects dodo rows');
});

// ── mocks for customer actions / payment status ──────────────────────────────
function dodoErr(status: number, message: string) {
  return DodoPayments.APIError.generate(status, { message }, message, new Headers());
}
function manageClient(opts: { cancelChangeError?: number; stillScheduled?: boolean } = {}) {
  const calls: Array<{ method: string; args: any[] }> = [];
  const subscriptions = {
    async cancelChangePlan(id: string) {
      calls.push({ method: 'cancelChangePlan', args: [id] });
      if (opts.cancelChangeError) throw dodoErr(opts.cancelChangeError, 'no scheduled change');
    },
    async retrieve(id: string) {
      calls.push({ method: 'retrieve', args: [id] });
      return { subscription_id: id, scheduled_change: opts.stillScheduled ? { product_id: 'x', effective_at: future() } : null };
    },
    async update(id: string, body: any) { calls.push({ method: 'update', args: [id, body] }); return {}; },
  };
  return { client: { subscriptions } as any, calls };
}
function paymentsClient(payments: Record<string, any>) {
  const calls: string[] = [];
  return {
    calls,
    client: { payments: { async retrieve(id: string) {
      calls.push(id);
      if (!payments[id]) throw dodoErr(404, 'payment not found');
      return payments[id];
    } } } as any,
  };
}
const U1 = { id: 'u1', email: 'a@b.c' };

await section('12. Payment status after checkout (GET /payment-status)', async () => {
  eq(paymentState('succeeded'), 'succeeded', 'succeeded');
  eq(paymentState('failed'), 'failed', 'failed');
  eq(paymentState('cancelled'), 'cancelled', 'cancelled');
  eq(paymentState('requires_customer_action'), 'processing', 'requires_customer_action → processing');
  eq(paymentState(null), 'processing', 'no status → processing');

  const store = newStore();
  const pay = (over: Record<string, unknown>) => ({
    payment_id: 'pay_x', status: 'succeeded', subscription_ids: [],
    customer: { customer_id: 'cus_1', email: 'a@b.c', name: 'A' }, metadata: { user_id: 'u1' }, ...over,
  });
  const { client, calls } = paymentsClient({
    pay_ok:      pay({ payment_id: 'pay_ok' }),
    pay_failed:  pay({ payment_id: 'pay_failed', status: 'failed' }),
    pay_cxl:     pay({ payment_id: 'pay_cxl', status: 'cancelled' }),
    pay_wait:    pay({ payment_id: 'pay_wait', status: 'requires_customer_action' }),
    pay_other:   pay({ payment_id: 'pay_other', metadata: { user_id: 'u2' }, customer: { customer_id: 'cus_2', email: 'x@y.z', name: 'X' } }),
    pay_sub:     pay({ payment_id: 'pay_sub', subscription_ids: ['sub_9'] }),
    pay_nometa:  pay({ payment_id: 'pay_nometa', metadata: {}, customer: { customer_id: 'cus_2', email: 'x@y.z', name: 'X' } }),
  });
  const d = { client, store };

  let r = await getPaymentStatus(d, U1, 'pay_ok');
  eq(r.status, 200, 'own pack payment → 200');
  eq([r.body.status, r.body.kind, r.body.recorded], ['succeeded', 'pack', false], 'succeeded but webhook not landed → recorded false');

  await store.grantPackPurchase({ userId: 'u1', productId: 'analysis_pack_6', creditType: 'analysis', credits: 6, paymentId: 'pay_ok' });
  r = await getPaymentStatus(d, U1, 'pay_ok');
  eq(r.body.recorded, true, 'pack purchase row exists → recorded true (no tier comparison)');

  r = await getPaymentStatus(d, U1, 'pay_failed');
  eq([r.status, r.body.status, r.body.recorded], [200, 'failed', false], 'failed payment → failed, never recorded');
  r = await getPaymentStatus(d, U1, 'pay_cxl');
  eq(r.body.status, 'cancelled', 'cancelled payment → cancelled');
  r = await getPaymentStatus(d, U1, 'pay_wait');
  eq(r.body.status, 'processing', 'pending action → processing (keep polling)');

  r = await getPaymentStatus(d, U1, 'pay_other');
  eq([r.status, r.body.error], [404, 'payment_not_found'], 'another user’s payment → 404');
  r = await getPaymentStatus(d, U1, 'pay_missing');
  eq(r.status, 404, 'unknown payment (Dodo 404) → 404');
  r = await getPaymentStatus(d, U1, '../../etc');
  eq(r.status, 400, 'malformed payment id → 400');
  assert(!calls.includes('../../etc'), 'malformed id never sent to Dodo');

  // Subscription payment: confirmed by OUR subscription row, also for an owner account.
  store.users.get('u1')!.tier = 'owner';
  r = await getPaymentStatus(d, U1, 'pay_sub');
  eq([r.body.kind, r.body.subscriptionId, r.body.recorded], ['subscription', 'sub_9', false], 'sub row missing → not recorded');
  await store.upsertDodoSubscription({ purchase_token: 'sub_9', user_id: 'u1', status: 'active', expires_at: future(), product_id: 'advanced' });
  r = await getPaymentStatus(d, U1, 'pay_sub');
  eq(r.body.recorded, true, 'sub row exists → recorded although the owner tier did not change');
  eq(store.users.get('u1')!.tier, 'owner', 'owner tier untouched');

  // A record that belongs to someone else wins over a matching email.
  await store.upsertDodoSubscription({ purchase_token: 'sub_9', user_id: 'u2' });
  r = await getPaymentStatus(d, U1, 'pay_sub');
  eq(r.status, 404, 'subscription recorded for another user → 404');

  // No metadata: ownership by the user's own Dodo customer id.
  r = await getPaymentStatus(d, { id: 'u2', email: 'other@mail' }, 'pay_nometa');
  eq(r.status, 200, 'owner resolved by Dodo customer id');
});

await section('13. Keep current plan (cancel a scheduled downgrade)', async () => {
  const store = newStore();
  await store.upsertDodoSubscription(liveSub({ pending_tier: 'gardener_pro', pending_interval: 'monthly', pending_effective_at: future(), pending_in_provider: true }));
  let m = manageClient();
  let r = await cancelPendingChange({ client: m.client, store }, 'u1');
  eq([r.status, r.body.tier], [200, 'advanced'], '200, stays on the current tier');
  eq(m.calls.map(c => c.method), ['cancelChangePlan'], 'Dodo scheduled change cancelled');
  eq([store.subs.get('sub_1')!.pending_tier, store.subs.get('sub_1')!.pending_in_provider], [null, false], 'pending columns cleared');

  r = await cancelPendingChange({ client: m.client, store }, 'u1');
  eq([r.status, r.body.error], [400, 'no_pending_change'], 'nothing pending → 400');

  // Local-only pending change: no Dodo call.
  await store.upsertDodoSubscription({ purchase_token: 'sub_1', pending_tier: 'gardener_pro', pending_interval: 'monthly', pending_in_provider: false });
  m = manageClient();
  r = await cancelPendingChange({ client: m.client, store }, 'u1');
  eq([r.status, m.calls.length, store.subs.get('sub_1')!.pending_tier], [200, 0, null], 'local pending cleared without calling Dodo');

  // Dodo says nothing is scheduled any more → still cleared locally.
  await store.upsertDodoSubscription({ purchase_token: 'sub_1', pending_tier: 'gardener_pro', pending_in_provider: true });
  m = manageClient({ cancelChangeError: 404 });
  r = await cancelPendingChange({ client: m.client, store }, 'u1');
  eq([r.status, store.subs.get('sub_1')!.pending_tier], [200, null], 'Dodo 404 + nothing scheduled → cleared');

  // Dodo refuses and the change is still there → error, DB untouched.
  await store.upsertDodoSubscription({ purchase_token: 'sub_1', pending_tier: 'gardener_pro', pending_in_provider: true });
  m = manageClient({ cancelChangeError: 422, stillScheduled: true });
  let threw = false;
  try { await cancelPendingChange({ client: m.client, store }, 'u1'); } catch { threw = true; }
  assert(threw, 'Dodo refusal with change still scheduled → throws (route answers 502)');
  eq(store.subs.get('sub_1')!.pending_tier, 'gardener_pro', 'pending kept when Dodo still has it');

  eq((await cancelPendingChange({ client: m.client, store: newStore() }, 'u1')).status, 404, 'no subscription → 404');
});

await section('14. Cancel clears a pending downgrade; resume undoes the cancel', async () => {
  const store = newStore();
  await store.upsertDodoSubscription(liveSub({ pending_tier: 'gardener_pro', pending_interval: 'monthly', pending_effective_at: future(), pending_in_provider: true }));
  let m = manageClient();
  const r = await cancelSubscription({ client: m.client, store }, 'u1');
  eq(r?.status, 200, 'cancel → 200');
  eq(m.calls.map(c => c.method), ['cancelChangePlan', 'update'], 'scheduled change cancelled in Dodo, then the subscription');
  eq(m.calls[1].args[1], { cancel_at_next_billing_date: true }, 'cancel at next billing date');
  const row = store.subs.get('sub_1')!;
  eq([row.cancel_at_period_end, row.pending_tier, row.pending_in_provider], [true, null, false], 'cancel flag set, pending cleared');

  eq(await cancelSubscription({ client: m.client, store: newStore() }, 'u1'), null, 'no Dodo subscription → null (route checks Play)');

  // Resume while the period runs.
  m = manageClient();
  let rr = await resumeSubscription({ client: m.client, store }, 'u1');
  eq([rr.status, rr.body.success], [200, true], 'resume → 200');
  eq(m.calls.map(c => [c.method, c.args[1]]), [['update', { cancel_at_next_billing_date: false }]], 'Dodo cancel_at_next_billing_date=false');
  eq(store.subs.get('sub_1')!.cancel_at_period_end, false, 'cancel flag cleared in DB');

  rr = await resumeSubscription({ client: m.client, store }, 'u1');
  eq([rr.status, rr.body.error], [400, 'not_cancelled'], 'resume when not cancelled → 400');

  await store.upsertDodoSubscription({ purchase_token: 'sub_1', cancel_at_period_end: true, status: 'cancelled' });
  rr = await resumeSubscription({ client: m.client, store }, 'u1');
  eq([rr.status, rr.body.error], [409, 'cannot_resume'], 'already cancelled by Dodo → 409');

  const s2 = newStore();
  await s2.upsertDodoSubscription(liveSub({ cancel_at_period_end: true }));
  rr = await resumeSubscription({ client: m.client, store: s2, now: () => new Date(Date.now() + 40 * DAY) }, 'u1');
  assert(rr.status === 404 || rr.status === 409, 'period over → cannot resume');
});

await section('15. Webhooks mirror portal changes (scheduled change / cancel)', async () => {
  const store = newStore();
  await store.upsertDodoSubscription(liveSub());
  const growerM = pid(subscriptionKey('gardener_pro', 'monthly'));
  const when = future(15);

  // Customer schedules a downgrade in the portal.
  await processDodoEvent(subEvent('subscription.updated', {
    scheduled_change: { id: 'sc_9', product_id: growerM, effective_at: when, addons: [], quantity: 1, created_at: '' },
  }), deps(store));
  let row = store.subs.get('sub_1')!;
  eq([row.pending_tier, row.pending_interval, row.pending_effective_at, row.pending_in_provider],
     ['gardener_pro', 'monthly', when, true], 'pending downgrade taken from Dodo');

  // Customer removes it in the portal.
  await processDodoEvent(subEvent('subscription.updated', { scheduled_change: null }), deps(store));
  row = store.subs.get('sub_1')!;
  eq([row.pending_tier, row.pending_in_provider], [null, false], 'cleared when Dodo no longer has it');

  // A local-only pending change survives payloads without a scheduled change.
  await store.upsertDodoSubscription({ purchase_token: 'sub_1', pending_tier: 'gardener_pro', pending_interval: 'monthly', pending_effective_at: when, pending_in_provider: false });
  await processDodoEvent(subEvent('subscription.updated', { scheduled_change: null }), deps(store));
  eq(store.subs.get('sub_1')!.pending_tier, 'gardener_pro', 'local pending kept');

  // Payload without the field at all: pending untouched.
  await store.upsertDodoSubscription({ purchase_token: 'sub_1', pending_in_provider: true });
  await processDodoEvent(subEvent('subscription.updated'), deps(store));
  eq(store.subs.get('sub_1')!.pending_tier, 'gardener_pro', 'no scheduled_change field → unchanged');

  // Cancel in the portal: cancel flag set, any pending change dropped.
  await processDodoEvent(subEvent('subscription.updated', {
    cancel_at_next_billing_date: true,
    scheduled_change: { id: 'sc_9', product_id: growerM, effective_at: when, addons: [], quantity: 1, created_at: '' },
  }), deps(store));
  row = store.subs.get('sub_1')!;
  eq([row.cancel_at_period_end, row.pending_tier], [true, null], 'portal cancel → cancel flag, no pending');
  eq(store.users.get('u1')!.tier, 'advanced', 'access kept until the period ends');

  // Resume in the portal.
  await processDodoEvent(subEvent('subscription.updated', { cancel_at_next_billing_date: false, scheduled_change: null }), deps(store));
  eq(store.subs.get('sub_1')!.cancel_at_period_end, false, 'portal resume → cancel flag cleared');

  // subscription.cancelled reports the cancel too.
  await processDodoEvent(subEvent('subscription.cancelled', { status: 'cancelled', cancel_at_next_billing_date: true, scheduled_change: null }), deps(store));
  eq(store.subs.get('sub_1')!.cancel_at_period_end, true, 'subscription.cancelled → cancel flag');

  // plan_changed via the portal: new plan applied, scheduled change gone.
  await store.upsertDodoSubscription({ purchase_token: 'sub_1', status: 'active', cancel_at_period_end: false, pending_tier: 'gardener_pro', pending_in_provider: true });
  await processDodoEvent(subEvent('subscription.plan_changed', { product_id: pid(subscriptionKey('professional', 'monthly')), scheduled_change: null }), deps(store));
  row = store.subs.get('sub_1')!;
  eq([row.product_id, row.pending_tier], ['professional', null], 'portal upgrade → tier synced, pending cleared');
  eq(store.users.get('u1')!.tier, 'professional', 'user tier granted');
});

await section('16. Checkout session asks for a minimal address', async () => {
  let body: any = null;
  const client = { checkoutSessions: { async create(b: any) { body = b; return { session_id: 'cs_1', checkout_url: 'https://pay/x' }; } } } as any;
  const url = await createDodoCheckout(client, {
    productId: 'pdt_1', userId: 'u1', email: 'a@b.c', customerId: null, kind: 'pack', key: packKey('analysis', 6),
    returnUrl: 'https://www.gina-haya.com/shop',
  });
  eq(url, 'https://pay/x', 'checkout url returned');
  eq(body.minimal_address, true, 'minimal_address: true');
  eq(body.return_url, 'https://www.gina-haya.com/shop', 'return url passed through');
  eq(body.metadata, { user_id: 'u1', kind: 'pack', key: packKey('analysis', 6) }, 'metadata kept');
});

await section('17. GET /api/billing/status answers from the DB only (no Dodo call)', async () => {
  process.env.RESEND_API_KEY = 're_test_dummy'; // email module needs a key to load; nothing is sent
  const realFetch = globalThis.fetch;
  const outbound: string[] = [];
  let ownBase = '';
  (globalThis as any).fetch = async (input: any, init?: any) => {
    const url = String(typeof input === 'string' ? input : input?.url ?? input);
    if (ownBase && url.startsWith(ownBase)) return realFetch(input, init);
    if (url.startsWith('http://127.0.0.1:9/auth/v1/user')) {
      return new Response(JSON.stringify({ id: 'u1', email: 'a@b.c', aud: 'authenticated', app_metadata: {}, user_metadata: {} }),
        { status: 200, headers: { 'content-type': 'application/json' } });
    }
    outbound.push(url);
    throw new Error(`network blocked in test: ${url}`);
  };

  const { db } = await import('../db/client');
  const originalFrom = db.from.bind(db);
  const tables: string[] = [];
  const results: Record<string, any> = {
    users: { data: { subscription_tier: 'advanced', dodo_customer_id: 'cus_1' }, error: null },
    user_subscriptions: { data: [{
      platform: 'dodo', product_id: 'advanced', base_plan_id: 'monthly', status: 'active', expires_at: future(),
      cancel_at_period_end: true, dodo_customer_id: 'cus_1', pending_tier: 'gardener_pro', pending_interval: 'monthly',
      pending_effective_at: future(), created_at: past(10),
    }], error: null },
    user_purchases: { data: null, error: null },
  };
  (db as any).from = (table: string) => {
    tables.push(table);
    const res = results[table] ?? { data: null, error: null };
    const q: any = {};
    for (const m of ['select', 'eq', 'in', 'order', 'limit', 'not', 'is']) q[m] = () => q;
    q.single = async () => res;
    q.maybeSingle = async () => res;
    q.then = (resolve: any, reject: any) => Promise.resolve(res).then(resolve, reject);
    return q;
  };

  let server: any;
  try {
    const express = (await import('express')).default;
    const { billingRouter } = await import('../routes/billing');
    const app = express();
    app.use('/api/billing', billingRouter);
    server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    ownBase = `http://127.0.0.1:${server.address().port}/`;
    const resp = await realFetch(`${ownBase}api/billing/status`, { headers: { Authorization: 'Bearer test-token' } });
    const body: any = await resp.json();
    eq(resp.status, 200, 'status 200');
    eq(outbound, [], 'no outbound call besides auth (no Dodo)');
    eq([...new Set(tables)].sort(), ['user_purchases', 'user_subscriptions', 'users'], 'only our own tables read');
    eq([body.tier, body.provider, body.cancelAtPeriodEnd, body.canResume], ['advanced', 'dodo', true, true], 'cancelled sub → canResume');
    eq([body.pendingTier, body.pendingEffectiveAt], [null, null], 'pending downgrade hidden once cancelled');
  } finally {
    server?.close();
    (db as any).from = originalFrom;
    (globalThis as any).fetch = realFetch;
  }
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
})();
