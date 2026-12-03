/**
 * Dodo Payments client (website payments only — Google Play is separate).
 *
 * Env (Railway; values are secrets and are never logged):
 *   DODO_PAYMENTS_API_KEY         API key
 *   DODO_PAYMENTS_WEBHOOK_SECRET  Standard Webhooks signing secret (whsec_…)
 *   DODO_PAYMENTS_ENVIRONMENT     test_mode | live_mode
 */
import DodoPayments from 'dodopayments';

export type DodoEnvironment = 'test_mode' | 'live_mode';

/** The configured environment, or null when unset / not one of the two valid values. */
export function dodoEnvironment(): DodoEnvironment | null {
  const env = process.env.DODO_PAYMENTS_ENVIRONMENT;
  return env === 'test_mode' || env === 'live_mode' ? env : null;
}

/** True when the API key and a valid environment are set. */
export function isDodoConfigured(): boolean {
  return !!process.env.DODO_PAYMENTS_API_KEY && dodoEnvironment() !== null;
}

export function dodoWebhookSecret(): string | null {
  return process.env.DODO_PAYMENTS_WEBHOOK_SECRET || null;
}

/** The subset of the SDK this codebase uses — lets tests pass a mock. */
export type DodoClient = Pick<DodoPayments, 'subscriptions' | 'checkoutSessions' | 'customers' | 'products' | 'webhooks' | 'payments'>;

let client: DodoClient | null = null;

/** Lazily constructed SDK client. Throws when Dodo is not configured. */
export function getDodoClient(): DodoClient {
  if (client) return client;
  const environment = dodoEnvironment();
  if (!process.env.DODO_PAYMENTS_API_KEY || !environment) {
    throw new Error('Dodo Payments is not configured (DODO_PAYMENTS_API_KEY / DODO_PAYMENTS_ENVIRONMENT)');
  }
  client = new DodoPayments({
    bearerToken: process.env.DODO_PAYMENTS_API_KEY,
    environment,
    webhookKey:  dodoWebhookSecret(),
  });
  return client;
}

/** Test hook: replace (or clear with null) the cached client. */
export function setDodoClientForTests(mock: DodoClient | null): void {
  client = mock;
}

/**
 * Verifies a webhook with the SDK's Standard Webhooks check (`webhooks.unwrap`):
 * HMAC signature over `id.timestamp.body`, and a timestamp no more than 5 minutes
 * away from now. Throws on any failure; returns the parsed event on success.
 * Needs only the secret — not the API key — so verification works on its own.
 */
export function verifyDodoWebhook(
  rawBody: string,
  headers: Record<string, string>,
  secret: string,
): { type: string; data: any; timestamp?: string; business_id?: string } {
  const verifier = new DodoPayments({
    bearerToken: process.env.DODO_PAYMENTS_API_KEY || 'webhook-verification-only',
    environment: dodoEnvironment() ?? 'test_mode',
    webhookKey:  secret,
  });
  return verifier.webhooks.unwrap(rawBody, { headers, key: secret }) as any;
}

/** True for a Dodo API error with a 4xx status (the request was refused, not a network fault). */
export function isDodoClientError(err: unknown): boolean {
  return err instanceof DodoPayments.APIError
    && typeof err.status === 'number' && err.status >= 400 && err.status < 500;
}
