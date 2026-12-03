import { Router, type IRouter } from 'express';
import { db } from '../db/client';
import { verifyToken } from '../middleware/auth';
import { PRODUCTS, type ProductId } from '../config/products';
import { webProductForPackId } from '@gina-haya/shared';
import { isWebCheckoutEnabled, sendWebCheckoutDisabled } from '../config/webCheckout';
import { dodoReady, sendPaymentsUnavailable, createDodoCheckout, webBaseUrl } from '../services/dodo/checkout';
import { supabaseBillingStore } from '../services/dodo/store';

export const shopRouter: IRouter = Router();

// ── Shared helpers ────────────────────────────────────────────────────────────

async function fetchCredits(userId: string) {
  const { data } = await db
    .from('user_credits')
    .select('credit_type, total, used')
    .eq('user_id', userId);

  const rows = data ?? [];
  function row(type: string) {
    const r = rows.find((x: any) => x.credit_type === type);
    const total = r?.total ?? 0;
    const used  = r?.used  ?? 0;
    return { total, used, available: Math.max(0, total - used) };
  }
  return {
    analysis: row('analysis'),
    tracker:  row('tracker'),
    garden:   row('garden'),
  };
}

// Grants credits to a user for a given product and quantity multiplier.
// Exported so the Dodo webhook (services/dodo/store.ts) can call it directly.
export async function grantCredits(userId: string, productId: ProductId, quantity: number): Promise<void> {
  const product = PRODUCTS[productId];
  if (!product) throw new Error(`Unknown productId: ${productId}`);

  const creditsToAdd = product.quantity * quantity;

  const { error: rpcError } = await db.rpc('upsert_user_credits', {
    p_user_id:     userId,
    p_credit_type: product.type,
    p_quantity:    creditsToAdd,
  });

  if (!rpcError) return;

  // Fallback: manual upsert
  const { data: existing } = await db
    .from('user_credits')
    .select('id, total')
    .eq('user_id', userId)
    .eq('credit_type', product.type)
    .single();

  if (existing) {
    const { error: updateError } = await db
      .from('user_credits')
      .update({ total: existing.total + creditsToAdd, updated_at: new Date().toISOString() })
      .eq('id', existing.id);
    if (updateError) throw new Error(`user_credits UPDATE failed: ${updateError.message}`);
  } else {
    const { error: insertError } = await db
      .from('user_credits')
      .insert({ user_id: userId, credit_type: product.type, total: creditsToAdd, used: 0 });
    if (insertError) throw new Error(`user_credits INSERT failed: ${insertError.message}`);
  }
}

// ── GET /api/shop/products ─────────────────────────────────────────────────────
// Public — no auth needed
shopRouter.get('/products', (_req, res) => {
  res.json({ products: Object.values(PRODUCTS) });
});

// ── All routes below require auth ─────────────────────────────────────────────
shopRouter.use(verifyToken);

// ── GET /api/shop/credits ──────────────────────────────────────────────────────
shopRouter.get('/credits', async (req: any, res) => {
  try {
    const credits = await fetchCredits(req.user.id);
    res.json(credits);
  } catch (err: any) {
    console.error('[GET /api/shop/credits]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/shop/checkout ────────────────────────────────────────────────────
// Creates a Dodo checkout for ONE credit pack → { checkoutUrl }.
// Credits are granted by the payment.succeeded webhook, never here.
shopRouter.post('/checkout', async (req: any, res) => {
  if (!isWebCheckoutEnabled()) {
    sendWebCheckoutDisabled(res);
    return;
  }
  try {
    const { productId } = req.body as { productId?: string };
    const product = webProductForPackId(productId);
    if (!product || !PRODUCTS[productId as ProductId]) {
      res.status(400).json({ error: 'Invalid productId' });
      return;
    }

    const ready = await dodoReady();
    if (!ready) {
      sendPaymentsUnavailable(res);
      return;
    }

    const userId: string = req.user.id;
    const checkoutUrl = await createDodoCheckout(ready.client, {
      productId:  ready.catalog.productIdForKey(product.key)!,
      userId,
      email:      req.user.email,
      customerId: await supabaseBillingStore.getUserDodoCustomer(userId),
      kind:       'pack',
      key:        product.key,
      // Dodo replaces our query string with ?payment_id=…; the page asks
      // GET /api/billing/payment-status/:paymentId for the real outcome.
      returnUrl:  `${webBaseUrl()}/shop`,
    });
    res.json({ checkoutUrl });
  } catch (err: any) {
    console.error('[POST /api/shop/checkout]', err?.message ?? err);
    res.status(502).json({ error: 'checkout_failed' });
  }
});
