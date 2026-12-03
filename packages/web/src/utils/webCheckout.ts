/**
 * Website checkout (Dodo Payments) — used only while WEB_CHECKOUT_ENABLED is on.
 * One product = one checkout: the API returns a hosted checkout URL and the
 * browser is sent there. The success pages (?status=success) then poll
 * /api/billing/status until the webhook has landed.
 */
import { api } from '../api/client';

const PENDING_KEY = 'gina-haya-pending-checkout';

export interface PendingCheckout {
  kind:      'subscription' | 'pack';
  /** tier for a subscription, product id for a pack */
  target:    string;
  startedAt: string;
}

export interface BillingStatus {
  tier:                 string;
  provider:             'dodo' | 'google_play' | null;
  status:               string | null;
  interval:             string | null;
  currentPeriodEnd:     string | null;
  cancelAtPeriodEnd:    boolean;
  cancelAt:             string | null;
  pendingTier:          string | null;
  pendingInterval:      string | null;
  pendingEffectiveAt:   string | null;
  hasPlaySubscription:  boolean;
  playManageUrl:        string;
  canManagePayment:     boolean;
  latestPackPurchaseAt: string | null;
}

export type CheckoutErrorCode = 'has_play_subscription' | 'unavailable' | 'generic';

export type CheckoutResult =
  | { type: 'redirect' }
  | { type: 'changed'; effective: 'now' | 'period_end'; settling?: boolean }
  | { type: 'error'; code: CheckoutErrorCode };

function errorCode(err: any): CheckoutErrorCode {
  if (err?.errorCode === 'has_play_subscription') return 'has_play_subscription';
  if (err?.errorCode === 'payments_unavailable' || err?.errorCode === 'web_checkout_disabled') return 'unavailable';
  return 'generic';
}

function rememberPending(p: Omit<PendingCheckout, 'startedAt'>): void {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify({ ...p, startedAt: new Date().toISOString() }));
  } catch { /* storage unavailable — polling falls back to the tier check */ }
}

export function readPendingCheckout(): PendingCheckout | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    return raw ? (JSON.parse(raw) as PendingCheckout) : null;
  } catch {
    return null;
  }
}

export function clearPendingCheckout(): void {
  try { localStorage.removeItem(PENDING_KEY); } catch { /* ignore */ }
}

/** New subscription → redirect to Dodo; existing website subscriber → plan changed in place. */
export async function startSubscriptionCheckout(
  token: string,
  tier: string,
  interval: 'monthly' | 'yearly',
): Promise<CheckoutResult> {
  try {
    const data = await api.post<{
      checkoutUrl?: string; changed?: boolean; effective?: 'now' | 'period_end'; settling?: boolean;
    }>('/api/billing/checkout', { tier, interval }, token);
    if (data.checkoutUrl) {
      rememberPending({ kind: 'subscription', target: tier });
      window.location.href = data.checkoutUrl;
      return { type: 'redirect' };
    }
    if (data.changed) return { type: 'changed', effective: data.effective ?? 'now', settling: data.settling };
    return { type: 'error', code: 'generic' };
  } catch (err) {
    return { type: 'error', code: errorCode(err) };
  }
}

/** One report pack → redirect to Dodo. */
export async function startPackCheckout(token: string, productId: string): Promise<CheckoutResult> {
  try {
    const data = await api.post<{ checkoutUrl?: string }>('/api/shop/checkout', { productId }, token);
    if (!data.checkoutUrl) return { type: 'error', code: 'generic' };
    rememberPending({ kind: 'pack', target: productId });
    window.location.href = data.checkoutUrl;
    return { type: 'redirect' };
  } catch (err) {
    return { type: 'error', code: errorCode(err) };
  }
}

export const POLL_INTERVAL_MS = 2000;
export const POLL_TIMEOUT_MS  = 20000;

/**
 * Polls /api/billing/status (every 2 s, up to ~20 s) until `done(status)` is true.
 * Resolves with the confirming status, or null on timeout.
 */
export async function pollBillingStatus(
  token: string,
  done: (s: BillingStatus) => boolean,
  isCancelled: () => boolean = () => false,
): Promise<BillingStatus | null> {
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  while (Date.now() < deadline && !isCancelled()) {
    try {
      const s = await api.get<BillingStatus>('/api/billing/status', token);
      if (done(s)) return s;
    } catch { /* keep polling */ }
    await new Promise(r => setTimeout(r, POLL_INTERVAL_MS));
  }
  return null;
}
