-- 047_dodo_grant_pack_atomic.sql
-- Run manually in the Supabase SQL Editor BEFORE deploying the matching API code.
-- Requires 036 (user_credits), 037 (user_purchases + purchase_token unique index)
-- and 046 (user_purchases.refunded_at). Safe to re-run (CREATE OR REPLACE).
--
-- PURPOSE: a Dodo one-time pack payment is recorded and its credits granted in ONE
-- transaction. The purchase row is inserted first, relying on the existing partial
-- unique index user_purchases_purchase_token_uq (purchase_token = 'dodo:<payment_id>').
-- Credits are added ONLY if that insert actually happened, so a webhook retry or a
-- duplicate delivery can never grant the same payment twice, and a failure part-way
-- rolls back both writes.
--
-- Returns true when credits were granted, false when the payment was already recorded.

CREATE OR REPLACE FUNCTION public.dodo_grant_pack_purchase(
  p_user_id     uuid,
  p_product_id  text,
  p_credit_type text,
  p_credits     integer,
  p_payment_id  text,
  p_amount      numeric,
  p_currency    text
) RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_purchase_id uuid;
BEGIN
  IF p_credits IS NULL OR p_credits <= 0 THEN
    RAISE EXCEPTION 'dodo_grant_pack_purchase: p_credits must be positive (got %)', p_credits;
  END IF;
  IF p_credit_type NOT IN ('analysis', 'tracker') THEN
    RAISE EXCEPTION 'dodo_grant_pack_purchase: unknown credit type %', p_credit_type;
  END IF;
  IF p_payment_id IS NULL OR p_payment_id = '' THEN
    RAISE EXCEPTION 'dodo_grant_pack_purchase: p_payment_id is required';
  END IF;

  INSERT INTO public.user_purchases (
    user_id, product_id, quantity, price_paid, currency, status,
    payment_provider, payment_ref, purchase_token, completed_at
  ) VALUES (
    p_user_id, p_product_id, 1, coalesce(p_amount, 0), coalesce(p_currency, 'ILS'), 'completed',
    'dodo', p_payment_id, 'dodo:' || p_payment_id, now()
  )
  ON CONFLICT (purchase_token) WHERE purchase_token IS NOT NULL DO NOTHING
  RETURNING id INTO v_purchase_id;

  IF v_purchase_id IS NULL THEN
    RETURN false; -- already recorded → credits were granted then; grant nothing now
  END IF;

  INSERT INTO public.user_credits (user_id, credit_type, total, used)
  VALUES (p_user_id, p_credit_type, p_credits, 0)
  ON CONFLICT (user_id, credit_type)
  DO UPDATE SET total      = public.user_credits.total + EXCLUDED.total,
                updated_at = now();

  RETURN true;
END;
$$;

-- Only the API (service role) may call it.
REVOKE ALL ON FUNCTION public.dodo_grant_pack_purchase(uuid, text, text, integer, text, numeric, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dodo_grant_pack_purchase(uuid, text, text, integer, text, numeric, text)
  TO service_role;

-- ── Verification ─────────────────────────────────────────────────────────────
-- Expect exactly one grantee with EXECUTE: service_role (plus the owner).
SELECT grantee, privilege_type
FROM   information_schema.role_routine_grants
WHERE  routine_schema = 'public' AND routine_name = 'dodo_grant_pack_purchase';
