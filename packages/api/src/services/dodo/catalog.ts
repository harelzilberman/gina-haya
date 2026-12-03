/**
 * Maps our 12 web products (shared WEB_PRODUCTS) to Dodo product IDs by NAME.
 * No product ID is hard-coded: on startup, and every 6 hours, the product list is
 * read from Dodo and matched with normalizeProductName (case, dash type, spacing).
 *
 * If any of the 12 is missing, the error lists the missing names and the Dodo
 * checkout endpoints answer 503; the rest of the API keeps working.
 */
import {
  WEB_PRODUCTS,
  normalizeProductName,
  type WebProductKey,
} from '@gina-haya/shared';
import { getDodoClient, isDodoConfigured, dodoEnvironment, type DodoClient } from './client';

export const CATALOG_REFRESH_MS = 6 * 60 * 60 * 1000;

export interface Catalog {
  /** our key → Dodo product_id */
  byKey:       Partial<Record<WebProductKey, string>>;
  /** Dodo product_id → our key */
  byProductId: Record<string, WebProductKey>;
  /** Dodo names of our products that were not found */
  missing:     string[];
  loadedAt:    number;
}

export interface CatalogLookup {
  keyForProductId(productId: string | null | undefined): WebProductKey | undefined;
  productIdForKey(key: WebProductKey): string | undefined;
}

export function lookup(catalog: Catalog): CatalogLookup {
  return {
    keyForProductId: id => (id ? catalog.byProductId[id] : undefined),
    productIdForKey: key => catalog.byKey[key],
  };
}

/** Pure: builds the map from a Dodo product listing. */
export function buildCatalog(
  products: ReadonlyArray<{ product_id: string; name?: string | null }>,
  now: number = Date.now(),
): Catalog {
  const byName = new Map<string, string>();
  for (const p of products) {
    const n = normalizeProductName(p.name);
    if (!n) continue;
    if (byName.has(n)) {
      console.warn(`[dodo/catalog] duplicate product name "${p.name}" — using ${byName.get(n)}, ignoring ${p.product_id}`);
      continue;
    }
    byName.set(n, p.product_id);
  }

  const catalog: Catalog = { byKey: {}, byProductId: {}, missing: [], loadedAt: now };
  for (const wp of WEB_PRODUCTS) {
    const id = byName.get(normalizeProductName(wp.dodoName));
    if (!id) {
      catalog.missing.push(wp.dodoName);
      continue;
    }
    catalog.byKey[wp.key] = id;
    catalog.byProductId[id] = wp.key;
  }
  return catalog;
}

export function isCatalogComplete(c: Catalog | null): boolean {
  return !!c && c.missing.length === 0;
}

let current: Catalog | null = null;
let inFlight: Promise<Catalog> | null = null;

/** Reads every (non-archived) product from Dodo and rebuilds the map. */
/** Page size requested from GET /products (the API may return fewer per page). */
export const PRODUCT_PAGE_SIZE = 100;
/** Safety stop for the page loop. */
const MAX_PRODUCT_PAGES = 50;

/**
 * Lists ALL non-archived products, page by page.
 *
 * The SDK's auto-pagination (`for await … of products.list()`) is NOT used: its
 * DefaultPageNumberPagination treats the first (unnumbered) request as page 1 and
 * asks for page_number 2 next, while Dodo numbers pages from 0 — so page 1 (the
 * 11th product onwards at the default size of 10) was silently skipped.
 *
 * Pages are requested explicitly from page_number 0 and the loop stops on a page
 * that is empty or adds no new product id, so it neither depends on the page
 * size the API actually honours nor double-counts a repeated page.
 */
export async function listAllProducts(
  client: Pick<DodoClient, 'products'>,
): Promise<Array<{ product_id: string; name?: string | null }>> {
  const seen = new Map<string, { product_id: string; name?: string | null }>();
  for (let pageNumber = 0; pageNumber < MAX_PRODUCT_PAGES; pageNumber++) {
    const page = await client.products.list({
      archived:    false,
      page_number: pageNumber,
      page_size:   PRODUCT_PAGE_SIZE,
    });
    const items = page.items ?? [];
    let added = 0;
    for (const p of items) {
      if (!seen.has(p.product_id)) {
        seen.set(p.product_id, { product_id: p.product_id, name: p.name });
        added++;
      }
    }
    if (items.length === 0 || added === 0) break;
    if (pageNumber === MAX_PRODUCT_PAGES - 1) {
      console.warn(`[dodo/catalog] stopped after ${MAX_PRODUCT_PAGES} pages of products`);
    }
  }
  return [...seen.values()];
}

export async function refreshCatalog(client: Pick<DodoClient, 'products'> = getDodoClient()): Promise<Catalog> {
  const products = await listAllProducts(client);
  const next = buildCatalog(products);
  if (next.missing.length > 0) {
    console.error(
      `[dodo/catalog] ${next.missing.length} of ${WEB_PRODUCTS.length} products are MISSING in Dodo ` +
      `(${dodoEnvironment()}): ${next.missing.map(n => `"${n}"`).join(', ')} — ` +
      `Dodo checkout endpoints return 503 until they exist.`,
    );
  } else {
    console.log(`[dodo/catalog] ${WEB_PRODUCTS.length}/${WEB_PRODUCTS.length} products mapped (${dodoEnvironment()})`);
  }
  current = next;
  return next;
}

/** Cached catalog; refreshed when older than 6 h. Null when Dodo is unreachable or unconfigured. */
export async function getCatalog(): Promise<Catalog | null> {
  if (current && Date.now() - current.loadedAt < CATALOG_REFRESH_MS) return current;
  if (!isDodoConfigured()) return null;
  if (!inFlight) {
    inFlight = refreshCatalog().finally(() => { inFlight = null; });
  }
  try {
    return await inFlight;
  } catch (err: any) {
    console.error('[dodo/catalog] refresh failed:', err?.message ?? String(err));
    return current; // keep serving the previous map if there is one
  }
}

/** Startup hook: load now, then every 6 h. No-op (logged) when Dodo is not configured. */
export function startCatalogRefresh(): void {
  if (!isDodoConfigured()) {
    console.log('[dodo/catalog] Dodo Payments not configured — product map not loaded');
    return;
  }
  void getCatalog();
  const timer = setInterval(() => {
    refreshCatalog().catch(err => console.error('[dodo/catalog] scheduled refresh failed:', err?.message ?? String(err)));
  }, CATALOG_REFRESH_MS);
  timer.unref?.();
}

/** Test hook. */
export function setCatalogForTests(c: Catalog | null): void {
  current = c;
}
