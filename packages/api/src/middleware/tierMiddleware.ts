import type { Request, Response, NextFunction } from 'express';
import { db } from '../db/client';
import { getLimits, TIER_LIMITS, type TierLimits } from '../config/tiers';
import { sendGrantFailureAlert } from '../services/email';
import { DODO_PLATFORM, PLAY_PLATFORM, dodoGrantsAccess } from '../services/dodo/access';

declare global {
  namespace Express {
    interface Request {
      tier?: string;
      limits?: TierLimits;
    }
  }
}

const FREE_TIERS = new Set(['free', 'owner']);
export const MS_24H = 24 * 60 * 60 * 1000;

// In-memory rate-limit: at most one stale-active alert per user per 24 h.
// Resets on deploy; not shared across instances — a rolling deploy may send a
// duplicate alert for the same user. Acceptable: a DB-backed limiter would be
// disproportionate for a low-frequency alert path.
export const staleAlertSent = new Map<string, number>();

/**
 * Fires a grant-failure alert when a Play subscription appears stale-active.
 * Rate-limited to one alert per user per 24 h. Never throws — a mail error must not
 * interrupt the request.
 */
async function alertStaleActive(
  userId: string,
  platform: string,
  status: string,
  expiresAt: string,
  daysPastDue: number,
): Promise<void> {
  const lastSent = staleAlertSent.get(userId) ?? 0;
  if (Date.now() - lastSent < MS_24H) return;
  staleAlertSent.set(userId, Date.now());
  try {
    await sendGrantFailureAlert({
      context:       'stale_subscription',
      userId,
      userEmail:     undefined,
      productOrTier: `${platform} (stale-active, ${daysPastDue}d past due)`,
      transactionId: undefined,
      provider:      platform,
      errorMessage:  `status=${status} expires_at=${expiresAt} — RTDN or webhook may have been missed`,
    });
  } catch (alertErr: any) {
    // Alert failures must never break the request. Log and carry on.
    console.warn('[attachTier] stale-active alert failed (non-fatal):', alertErr?.message ?? String(alertErr));
  }
}

export async function attachTier(req: Request, res: Response, next: NextFunction): Promise<void> {
  const userId = (req as any).user?.id;
  if (!userId) { next(); return; }

  try {
    const { data } = await db
      .from('users')
      .select('subscription_tier')
      .eq('id', userId)
      .single();

    let tier: string = data?.subscription_tier ?? 'free';

    // Safety net: check Google Play and website (Dodo) subscriptions for silent expiry.
    // Each check only acts on its own provider's rows, and never removes a tier the
    // other provider still grants.
    // Only runs for paid tiers.
    if (!FREE_TIERS.has(tier)) {
      try {
        // Fetch both platform subscriptions in parallel (one query each).
        const [{ data: playSub }, { data: dodoSub }] = await Promise.all([
          db.from('user_subscriptions')
            .select('expires_at, status')
            .eq('user_id', userId)
            .eq('platform', PLAY_PLATFORM)
            // A pending (unsettled) purchase never granted a tier, so it must not
            // drive the expiry safety net for a tier held via an earlier purchase.
            .neq('status', 'pending')
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
          db.from('user_subscriptions')
            .select('expires_at, status, product_id')
            .eq('user_id', userId)
            .eq('platform', DODO_PLATFORM)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);

        const now = new Date();

        // Dodo counts as valid access when status is active, or on_hold / past_due /
        // failed / cancelled while the paid period has not ended (see access.ts).
        const hasActiveDodo = dodoGrantsAccess(dodoSub, now);

        // ── 1. Google Play expiry check ──────────────────────────────────────
        if (playSub?.expires_at) {
          const expiredMoreThan24hAgo =
            Date.now() - new Date(playSub.expires_at).getTime() > MS_24H;
          const notActive =
            playSub.status !== 'active' && playSub.status !== 'grace_period';

          if (expiredMoreThan24hAgo && notActive) {
            if (hasActiveDodo) {
              // User's paid tier is valid via the website (Dodo) — don't downgrade based on
              // a stale google_play row (e.g. an old test subscription).
              console.warn(
                `[attachTier] safety-net: skipping google_play downgrade for user=${userId} ` +
                `— active Dodo subscription found (expires_at=${dodoSub?.expires_at ?? 'null'})`
              );
            } else {
              // Row status is already terminal (expired/cancelled/paused); the tier column
              // was not updated — inline downgrade to recover from the missed write.
              console.warn(
                `[attachTier] safety-net: downgrading user=${userId} to free ` +
                `— google_play sub expired+inactive, no active Dodo sub`
              );
              await db.from('users').update({
                subscription_tier: 'free',
                updated_at: new Date().toISOString(),
              }).eq('id', userId);
              tier = 'free';
            }
          } else if (expiredMoreThan24hAgo && !notActive) {
            // Stale-active: expires_at is > 24 h in the past but status is still
            // active or grace_period. Cannot determine whether the subscription
            // renewed (and we missed the RTDN) or lapsed (and we missed the RTDN).
            // Tier is intentionally left unchanged — changing it risks locking out
            // a paying subscriber whose renewal notification was simply delayed.
            const daysPastDue = Math.floor(
              (Date.now() - new Date(playSub.expires_at).getTime()) / MS_24H
            );
            console.warn(
              `[attachTier] stale-active: user=${userId} platform=google_play ` +
              `status=${playSub.status} expires_at=${playSub.expires_at} ` +
              `days_past_due=${daysPastDue} — RTDN may have been missed; tier unchanged`
            );
            await alertStaleActive(userId, 'google_play', playSub.status, playSub.expires_at, daysPastDue);
          }
        }

        // ── 2. Dodo (website) expiry downgrade ───────────────────────────────
        // If the most recent Dodo row no longer grants access (expired, or cancelled /
        // on_hold past its period end), the tier came from it, and there is no valid
        // Play sub, downgrade to free. Missed-webhook recovery only.
        if (!FREE_TIERS.has(tier)) {
          const dodoEnded = dodoSub !== null && !hasActiveDodo;

          const hasActivePlay = playSub !== null && (
            playSub.status === 'active' || playSub.status === 'grace_period'
          ) && (
            !playSub.expires_at || new Date(playSub.expires_at) > now
          );

          if (dodoEnded && dodoSub!.product_id === tier && !hasActivePlay) {
            console.warn(
              `[attachTier] safety-net: downgrading user=${userId} to free ` +
              `— Dodo subscription ended (status=${dodoSub!.status} expires_at=${dodoSub!.expires_at})`
            );
            await db.from('users').update({
              subscription_tier: 'free',
              updated_at: new Date().toISOString(),
            }).eq('id', userId);
            tier = 'free';
          }
        }
      } catch (safetyErr) {
        // Fail-open: keep current tier if the check errors
        console.warn('[attachTier] safety-net check failed (non-fatal):', safetyErr);
      }
    }

    if (!(tier in TIER_LIMITS)) {
      console.warn(`[attachTier] unknown tier="${tier}" for user=${userId} — falling back to free limits`);
    }
    req.tier = tier;
    req.limits = getLimits(tier);
  } catch {
    req.tier = 'free';
    req.limits = getLimits('free');
  }

  next();
}
