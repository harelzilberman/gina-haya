/**
 * Data access for Dodo billing, behind an interface so the webhook and
 * plan-change logic can be unit-tested with an in-memory store.
 */
import { webProductForPackId } from '@gina-haya/shared';
import { db } from '../../db/client';
import { PLAY_PRODUCT_TO_TIER } from '../../config/playProducts';
import { grantCredits } from '../../routes/shop';
import { DODO_PLATFORM, PLAY_PLATFORM, dodoGrantsAccess, playGrantsAccess } from './access';

export interface DodoSubRow {
  user_id:              string | null;
  purchase_token:       string;              // = Dodo subscription_id
  platform:             string;              // 'dodo'
  product_id:           string | null;       // tier the customer currently has access to
  base_plan_id:         string | null;       // 'monthly' | 'yearly'
  status:               string | null;       // Dodo subscription status
  expires_at:           string | null;       // current period end (next_billing_date)
  cancel_at_period_end: boolean | null;
  dodo_customer_id:     string | null;
  dodo_subscription_id: string | null;
  dodo_product_id:      string | null;
  pending_tier:         string | null;
  pending_interval:     string | null;
  pending_effective_at: string | null;
  pending_in_provider:  boolean | null;      // true = Dodo itself has the change scheduled
}

export type DodoSubUpsert = Partial<DodoSubRow> & { purchase_token: string };

export interface PackPurchase {
  user_id:    string;
  product_id: string;
  status:     string;
}

export interface BillingStore {
  /** Inserts the webhook id; false when it was already there (duplicate delivery). */
  claimWebhook(webhookId: string, type: string): Promise<boolean>;
  markWebhookProcessed(webhookId: string): Promise<void>;
  /** Forget a claim whose processing failed, so Dodo's retry is processed. */
  releaseWebhook(webhookId: string): Promise<void>;

  userExists(userId: string): Promise<boolean>;
  findUserByDodoCustomer(customerId: string): Promise<string | null>;
  rememberDodoCustomer(userId: string, customerId: string): Promise<void>;
  getUserDodoCustomer(userId: string): Promise<string | null>;

  getDodoSubscription(subscriptionId: string): Promise<DodoSubRow | null>;
  /** Most recent Dodo subscription of the user that still grants access. */
  getLiveDodoSubscription(userId: string): Promise<DodoSubRow | null>;
  upsertDodoSubscription(row: DodoSubUpsert): Promise<void>;

  /** Tier granted by an active Google Play subscription, or null. */
  getActivePlayTier(userId: string): Promise<string | null>;

  getUserTier(userId: string): Promise<string | null>;
  setUserTier(userId: string, tier: string): Promise<void>;

  getPurchaseByPayment(paymentId: string): Promise<PackPurchase | null>;
  /** Records a paid pack. Unique on the Dodo payment id. */
  insertPackPurchase(p: { userId: string; productId: string; paymentId: string; amount: number; currency: string }): Promise<void>;
  markPurchaseRefunded(paymentId: string): Promise<void>;
  grantPackCredits(userId: string, productId: string): Promise<void>;
  /** Removes up to `quantity` UNUSED credits; returns how many were removed. */
  revokeUnusedCredits(userId: string, creditType: string, quantity: number): Promise<number>;
}

const SUB_COLUMNS =
  'user_id, purchase_token, platform, product_id, base_plan_id, status, expires_at, ' +
  'cancel_at_period_end, dodo_customer_id, dodo_subscription_id, dodo_product_id, ' +
  'pending_tier, pending_interval, pending_effective_at, pending_in_provider';

function check(error: { message: string } | null, what: string): void {
  if (error) throw new Error(`${what}: ${error.message}`);
}

/** Supabase implementation (service role). */
export const supabaseBillingStore: BillingStore = {
  async claimWebhook(webhookId, type) {
    const { error } = await db.from('dodo_webhook_events').insert({ webhook_id: webhookId, type });
    if (!error) return true;
    if ((error as any).code === '23505') return false; // unique_violation → duplicate
    throw new Error(`dodo_webhook_events insert: ${error.message}`);
  },

  async markWebhookProcessed(webhookId) {
    const { error } = await db.from('dodo_webhook_events')
      .update({ processed_at: new Date().toISOString() })
      .eq('webhook_id', webhookId);
    check(error, 'dodo_webhook_events update');
  },

  async releaseWebhook(webhookId) {
    const { error } = await db.from('dodo_webhook_events').delete().eq('webhook_id', webhookId);
    check(error, 'dodo_webhook_events delete');
  },

  async userExists(userId) {
    const { data } = await db.from('users').select('id').eq('id', userId).maybeSingle();
    return !!data;
  },

  async findUserByDodoCustomer(customerId) {
    const { data: u } = await db.from('users').select('id').eq('dodo_customer_id', customerId).limit(1).maybeSingle();
    if (u?.id) return u.id;
    const { data: s } = await db.from('user_subscriptions')
      .select('user_id')
      .eq('platform', DODO_PLATFORM)
      .eq('dodo_customer_id', customerId)
      .not('user_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    return s?.user_id ?? null;
  },

  async rememberDodoCustomer(userId, customerId) {
    const { error } = await db.from('users')
      .update({ dodo_customer_id: customerId })
      .eq('id', userId)
      .is('dodo_customer_id', null);
    check(error, 'users.dodo_customer_id update');
  },

  async getUserDodoCustomer(userId) {
    const { data } = await db.from('users').select('dodo_customer_id').eq('id', userId).maybeSingle();
    return (data as any)?.dodo_customer_id ?? null;
  },

  async getDodoSubscription(subscriptionId) {
    const { data, error } = await db.from('user_subscriptions')
      .select(SUB_COLUMNS)
      .eq('platform', DODO_PLATFORM)
      .eq('purchase_token', subscriptionId)
      .maybeSingle();
    check(error, 'user_subscriptions select');
    return (data as unknown as DodoSubRow) ?? null;
  },

  async getLiveDodoSubscription(userId) {
    const { data, error } = await db.from('user_subscriptions')
      .select(SUB_COLUMNS)
      .eq('user_id', userId)
      .eq('platform', DODO_PLATFORM)
      .order('created_at', { ascending: false })
      .limit(5);
    check(error, 'user_subscriptions select');
    return ((data ?? []) as unknown as DodoSubRow[]).find(r => dodoGrantsAccess(r)) ?? null;
  },

  async upsertDodoSubscription(row) {
    const { error } = await db.from('user_subscriptions').upsert(
      { ...row, platform: DODO_PLATFORM, acknowledged: true, updated_at: new Date().toISOString() },
      { onConflict: 'purchase_token' },
    );
    check(error, 'user_subscriptions upsert');
  },

  async getActivePlayTier(userId) {
    const { data, error } = await db.from('user_subscriptions')
      .select('product_id, status, expires_at')
      .eq('user_id', userId)
      .eq('platform', PLAY_PLATFORM)
      .in('status', ['active', 'grace_period'])
      .order('created_at', { ascending: false })
      .limit(5);
    check(error, 'user_subscriptions select (play)');
    const row = (data ?? []).find(r => playGrantsAccess(r));
    return row?.product_id ? (PLAY_PRODUCT_TO_TIER[row.product_id] ?? null) : null;
  },

  async getUserTier(userId) {
    const { data } = await db.from('users').select('subscription_tier').eq('id', userId).maybeSingle();
    return data?.subscription_tier ?? null;
  },

  async setUserTier(userId, tier) {
    const { data, error } = await db.from('users')
      .update({ subscription_tier: tier, updated_at: new Date().toISOString() })
      .eq('id', userId)
      .select('id');
    check(error, 'users.subscription_tier update');
    if (!data || data.length === 0) throw new Error(`users.subscription_tier update: user ${userId} not found`);
  },

  async getPurchaseByPayment(paymentId) {
    const { data, error } = await db.from('user_purchases')
      .select('user_id, product_id, status')
      .eq('payment_provider', DODO_PLATFORM)
      .eq('payment_ref', paymentId)
      .maybeSingle();
    check(error, 'user_purchases select');
    return (data as PackPurchase) ?? null;
  },

  async insertPackPurchase(p) {
    const { error } = await db.from('user_purchases').insert({
      user_id:          p.userId,
      product_id:       p.productId,
      quantity:         1,
      price_paid:       p.amount,
      currency:         p.currency,
      status:           'completed',
      payment_provider: DODO_PLATFORM,
      payment_ref:      p.paymentId,
      purchase_token:   `dodo:${p.paymentId}`,
      completed_at:     new Date().toISOString(),
    });
    check(error, 'user_purchases insert');
  },

  async markPurchaseRefunded(paymentId) {
    const { error } = await db.from('user_purchases')
      .update({ status: 'refunded', refunded_at: new Date().toISOString() })
      .eq('payment_provider', DODO_PLATFORM)
      .eq('payment_ref', paymentId);
    check(error, 'user_purchases refund update');
  },

  async grantPackCredits(userId, productId) {
    if (!webProductForPackId(productId)) throw new Error(`unknown pack ${productId}`);
    await grantCredits(userId, productId as any, 1);
  },

  async revokeUnusedCredits(userId, creditType, quantity) {
    const { data, error } = await db.from('user_credits')
      .select('id, total, used')
      .eq('user_id', userId)
      .eq('credit_type', creditType)
      .maybeSingle();
    check(error, 'user_credits select');
    if (!data) return 0;
    const unused = Math.max(0, (data.total ?? 0) - (data.used ?? 0));
    const remove = Math.min(quantity, unused);
    if (remove === 0) return 0;
    const { data: updated, error: upErr } = await db.from('user_credits')
      .update({ total: data.total - remove, updated_at: new Date().toISOString() })
      .eq('id', data.id)
      .eq('total', data.total) // optimistic: skip if the row changed in between
      .select('id');
    check(upErr, 'user_credits update');
    return updated && updated.length > 0 ? remove : 0;
  },
};
