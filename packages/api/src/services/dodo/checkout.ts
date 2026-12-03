/**
 * Shared pieces for the two Dodo checkout endpoints
 * (POST /api/billing/checkout and POST /api/shop/checkout).
 */
import type { Response } from 'express';
import type { WebProductKey } from '@gina-haya/shared';
import { getDodoClient, isDodoConfigured, type DodoClient } from './client';
import { getCatalog, isCatalogComplete, lookup, type CatalogLookup } from './catalog';

/** Base URL of the website for Dodo return URLs. */
export function webBaseUrl(): string {
  return (process.env.WEB_BASE_URL || 'https://www.gina-haya.com').replace(/\/+$/, '');
}

export interface DodoReady {
  client:  DodoClient;
  catalog: CatalogLookup;
}

/** Dodo client + a COMPLETE product map, or null (→ 503) when either is missing. */
export async function dodoReady(): Promise<DodoReady | null> {
  if (!isDodoConfigured()) {
    console.error('[dodo] checkout requested but Dodo Payments is not configured');
    return null;
  }
  const catalog = await getCatalog();
  if (!catalog || !isCatalogComplete(catalog)) {
    console.error(
      `[dodo] checkout refused — product map incomplete` +
      (catalog ? `; missing: ${catalog.missing.map(n => `"${n}"`).join(', ')}` : ' (not loaded)'),
    );
    return null;
  }
  return { client: getDodoClient(), catalog: lookup(catalog) };
}

export function sendPaymentsUnavailable(res: Response): void {
  res.status(503).json({ error: 'payments_unavailable' });
}

/** Creates a hosted checkout for ONE product and returns its URL. */
export async function createDodoCheckout(
  client: Pick<DodoClient, 'checkoutSessions'>,
  opts: {
    productId:  string;
    userId:     string;
    email:      string;
    customerId: string | null;
    kind:       'subscription' | 'pack';
    key:        WebProductKey;
    returnUrl:  string;
  },
): Promise<string> {
  const session = await client.checkoutSessions.create({
    product_cart: [{ product_id: opts.productId, quantity: 1 }],
    customer:     opts.customerId ? { customer_id: opts.customerId } : { email: opts.email },
    metadata:     { user_id: opts.userId, kind: opts.kind, key: opts.key },
    return_url:   opts.returnUrl,
    // Ask for as little address as Dodo allows: only the postal code is required
    // (country is always collected for tax); street / city / state stay optional.
    minimal_address: true,
  });
  if (!session.checkout_url) throw new Error(`Dodo checkout session ${session.session_id} has no checkout_url`);
  return session.checkout_url;
}
