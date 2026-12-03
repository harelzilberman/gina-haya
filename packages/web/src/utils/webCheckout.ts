/**
 * Website checkout (Dodo Payments) — used only while WEB_CHECKOUT_ENABLED is on.
 * One product = one checkout: the API returns a hosted checkout URL and the
 * browser is sent there. Dodo sends the customer back with ?payment_id=…
 * (and subscription_id for subscriptions); the page then asks the API for the
 * REAL status of that payment and waits until our DB has recorded it.
 */
import { api } from '../api/client';

const PENDING_KEY = 'gina-haya-pending-checkout';

export interface PendingCheckout {
  kind:      'subscription' | 'pack';
  /** tier for a subscription, product id for a pack */
  target:    string;
  /** subscriptions only — lets "try again" restart the same plan */
  interval?: 'monthly' | 'yearly';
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
  canResume?:           boolean;
}

export type CheckoutErrorCode = 'has_play_subscription' | 'unavailable' | 'already_on_plan' | 'generic';

export interface CheckoutError {
  code:     CheckoutErrorCode;
  /** The API's / payment provider's own reason, when it gave one. */
  message?: string;
}

export type CheckoutResult =
  | { type: 'redirect' }
  | { type: 'changed'; effective: 'now' | 'period_end'; settling?: boolean }
  | ({ type: 'error' } & CheckoutError);

/** Maps an api-client error to a code plus the real reason the API returned. */
export function toCheckoutError(err: any): CheckoutError {
  const apiCode: string | undefined = err?.errorCode;
  const reason: string | undefined =
    typeof err?.errorData?.message === 'string' && err.errorData.message ? err.errorData.message
    : typeof err?.message === 'string' && err.message && !/^HTTP \d+$/.test(err.message) && err.message !== 'Unknown error'
      ? err.message
      : undefined;
  if (apiCode === 'has_play_subscription') return { code: 'has_play_subscription' };
  if (apiCode === 'payments_unavailable' || apiCode === 'web_checkout_disabled') return { code: 'unavailable' };
  if (apiCode === 'already_on_plan') return { code: 'already_on_plan' };
  return { code: 'generic', message: reason ?? (apiCode && apiCode !== reason ? apiCode : undefined) };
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
      rememberPending({ kind: 'subscription', target: tier, interval });
      window.location.href = data.checkoutUrl;
      return { type: 'redirect' };
    }
    if (data.changed) return { type: 'changed', effective: data.effective ?? 'now', settling: data.settling };
    return { type: 'error', code: 'generic' };
  } catch (err) {
    return { type: 'error', ...toCheckoutError(err) };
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
    return { type: 'error', ...toCheckoutError(err) };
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
  timeoutMs: number = POLL_TIMEOUT_MS,
): Promise<BillingStatus | null> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline && !isCancelled()) {
    try {
      const s = await api.get<BillingStatus>('/api/billing/status', token);
      if (done(s)) return s;
    } catch { /* keep polling */ }
    await new Promise(r => setTimeout(r, POLL_INTERVAL_MS));
  }
  return null;
}

// ── back from the hosted checkout ────────────────────────────────────────────

export interface CheckoutReturn {
  paymentId:      string | null;
  subscriptionId: string | null;
}

/** Query params Dodo (or an older return URL) puts on the page after checkout. */
const RETURN_PARAMS = ['payment_id', 'subscription_id', 'email', 'status'];

/** The checkout return info in the URL, or null when this is a normal page visit. */
export function readCheckoutReturn(params: URLSearchParams): CheckoutReturn | null {
  const paymentId      = params.get('payment_id');
  const subscriptionId = params.get('subscription_id');
  // Older return URLs carried ?status=success (Dodo drops it); keep handling it.
  if (!paymentId && !subscriptionId && params.get('status') !== 'success') return null;
  return { paymentId, subscriptionId };
}

/** Removes the checkout return params from the address bar (no navigation). */
export function clearCheckoutReturnParams(): void {
  const url = new URL(window.location.href);
  RETURN_PARAMS.forEach(p => url.searchParams.delete(p));
  window.history.replaceState({}, '', url.toString());
}

export interface PaymentStatus {
  paymentId:      string;
  status:         'succeeded' | 'failed' | 'cancelled' | 'processing';
  kind:           'subscription' | 'pack';
  subscriptionId: string | null;
  /** Our DB has the purchase / subscription for this payment (webhook processed). */
  recorded:       boolean;
}

/**
 *   succeeded     paid AND recorded in our DB
 *   failed        payment failed / cancelled → show the failure and "try again"
 *   unconfirmed   paid but not recorded yet, or still processing, when time ran out
 */
export type CheckoutOutcome =
  | { result: 'succeeded'; kind: 'subscription' | 'pack' | null; status?: BillingStatus }
  | { result: 'failed'; reason: 'failed' | 'cancelled' }
  | { result: 'unconfirmed'; paid: boolean };

export const RESULT_POLL_TIMEOUT_MS = 60000;

/**
 * Waits for the real outcome of the checkout the customer just returned from.
 * With a payment id: GET /api/billing/payment-status/:id until it is final and
 * recorded. Without one: our own records via /api/billing/status (a Dodo
 * subscription row, or a pack purchase newer than the checkout start).
 * Never decides by comparing tiers.
 */
export async function waitForCheckoutResult(
  token: string,
  ret: CheckoutReturn,
  isCancelled: () => boolean = () => false,
  onProcessing?: (paid: boolean) => void,
): Promise<CheckoutOutcome> {
  const deadline = Date.now() + RESULT_POLL_TIMEOUT_MS;

  if (ret.paymentId) {
    let paid = false;
    while (Date.now() < deadline && !isCancelled()) {
      try {
        const s = await api.get<PaymentStatus>(`/api/billing/payment-status/${encodeURIComponent(ret.paymentId)}`, token);
        if (s.status === 'failed' || s.status === 'cancelled') return { result: 'failed', reason: s.status };
        if (s.status === 'succeeded' && s.recorded) return { result: 'succeeded', kind: s.kind };
        paid = s.status === 'succeeded';
        onProcessing?.(paid);
      } catch (err: any) {
        // Not this user's payment / unknown id: nothing to confirm.
        if (err?.errorCode === 'payment_not_found' || err?.errorCode === 'invalid_payment_id') {
          return { result: 'unconfirmed', paid: false };
        }
        /* network / 5xx: keep polling */
      }
      await new Promise(r => setTimeout(r, POLL_INTERVAL_MS));
    }
    return { result: 'unconfirmed', paid };
  }

  // No payment id: confirm from our own records.
  const pending = readPendingCheckout();
  const startedAt = pending?.startedAt ? new Date(pending.startedAt).getTime() - 60000 : null;
  const confirmed = await pollBillingStatus(token, s => {
    if (pending?.kind === 'pack') {
      return !!s.latestPackPurchaseAt && startedAt !== null && new Date(s.latestPackPurchaseAt).getTime() >= startedAt;
    }
    return s.provider === 'dodo';
  }, isCancelled, RESULT_POLL_TIMEOUT_MS);
  return confirmed
    ? { result: 'succeeded', kind: pending?.kind ?? null, status: confirmed }
    : { result: 'unconfirmed', paid: false };
}

// ── subscription actions on /billing ─────────────────────────────────────────

export async function keepCurrentPlan(token: string): Promise<{ ok: true } | ({ ok: false } & CheckoutError)> {
  try {
    await api.post('/api/billing/cancel-pending-change', {}, token);
    return { ok: true };
  } catch (err) {
    return { ok: false, ...toCheckoutError(err) };
  }
}

export async function resumeSubscription(token: string): Promise<{ ok: true; renewsAt: string | null } | ({ ok: false } & CheckoutError)> {
  try {
    const data = await api.post<{ renewsAt?: string | null }>('/api/billing/resume', {}, token);
    return { ok: true, renewsAt: data.renewsAt ?? null };
  } catch (err) {
    return { ok: false, ...toCheckoutError(err) };
  }
}
