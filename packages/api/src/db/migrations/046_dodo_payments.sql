-- 046_dodo_payments.sql
-- Run manually in the Supabase SQL Editor BEFORE deploying the Dodo Payments code.
-- Safe to re-run: every statement is IF NOT EXISTS / idempotent.
--
-- PURPOSE: website payments move from Lemon Squeezy to Dodo Payments (Merchant of
-- Record). Google Play billing is unchanged.
--
-- Reuses the existing subscription structure (033 / 042):
--   user_subscriptions.platform       = the provider: 'google_play' | 'dodo'
--                                        (historic 'lemonsqueezy' rows are left as they are
--                                        and ignored by the code)
--   user_subscriptions.purchase_token = Play purchase token | Dodo subscription_id
--   user_subscriptions.product_id     = Play SKU | internal tier the customer has access to (Dodo)
--   user_subscriptions.base_plan_id   = 'monthly' | 'yearly'
--   user_subscriptions.status         = provider status
--   user_subscriptions.expires_at     = current period end (Dodo next_billing_date)
--   user_subscriptions.pending_tier / pending_interval / pending_effective_at
--                                      = scheduled downgrade (042)
-- and adds what Dodo needs on top.

-- ── user_subscriptions: Dodo columns ─────────────────────────────────────────
ALTER TABLE public.user_subscriptions
  ADD COLUMN IF NOT EXISTS dodo_customer_id     text,
  ADD COLUMN IF NOT EXISTS dodo_subscription_id text,
  ADD COLUMN IF NOT EXISTS dodo_product_id      text,
  ADD COLUMN IF NOT EXISTS cancel_at_period_end boolean NOT NULL DEFAULT false,
  -- true  = the pending downgrade is scheduled inside Dodo (effective_at next_billing_date)
  -- false = Dodo could not schedule it; the API applies it on the renewal webhook
  ADD COLUMN IF NOT EXISTS pending_in_provider  boolean NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS user_subscriptions_dodo_subscription_id_uq
  ON public.user_subscriptions (dodo_subscription_id)
  WHERE dodo_subscription_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS user_subscriptions_dodo_customer_id_idx
  ON public.user_subscriptions (dodo_customer_id)
  WHERE dodo_customer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS user_subscriptions_user_platform_idx
  ON public.user_subscriptions (user_id, platform);

-- ── users: Dodo customer (fallback user resolution, customer portal) ──────────
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS dodo_customer_id text;

CREATE INDEX IF NOT EXISTS users_dodo_customer_id_idx
  ON public.users (dodo_customer_id)
  WHERE dodo_customer_id IS NOT NULL;

-- ── user_purchases: refunds of one-time packs ────────────────────────────────
ALTER TABLE public.user_purchases
  ADD COLUMN IF NOT EXISTS refunded_at timestamptz;

-- ── dodo_webhook_events: idempotency (one row per webhook-id) ─────────────────
CREATE TABLE IF NOT EXISTS public.dodo_webhook_events (
  webhook_id   text        PRIMARY KEY,
  type         text        NOT NULL,
  received_at  timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);

-- Billing data is written only by the API (service role, which bypasses RLS).
-- RLS on with no policies = no access at all for anon / authenticated clients.
ALTER TABLE public.dodo_webhook_events ENABLE ROW LEVEL SECURITY;

-- ── Verification ─────────────────────────────────────────────────────────────
-- Expect 5 rows:
SELECT column_name, data_type
FROM   information_schema.columns
WHERE  table_schema = 'public'
  AND  table_name   = 'user_subscriptions'
  AND  column_name IN ('dodo_customer_id', 'dodo_subscription_id', 'dodo_product_id',
                       'cancel_at_period_end', 'pending_in_provider');

-- Expect relrowsecurity = true:
SELECT relname, relrowsecurity FROM pg_class WHERE relname = 'dodo_webhook_events';

-- If a CHECK constraint on user_subscriptions.platform or .status exists, it must
-- allow platform 'dodo' and the Dodo statuses (active, on_hold, past_due, failed,
-- cancelled, expired, paused, pending). List them with:
SELECT conname, pg_get_constraintdef(oid)
FROM   pg_constraint
WHERE  conrelid = 'public.user_subscriptions'::regclass AND contype = 'c';
