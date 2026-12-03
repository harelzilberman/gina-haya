/**
 * The ONE place that says what each paid product grants.
 *
 *   - Google Play subscription SKUs (Android app) → tier
 *   - Dodo Payments products (website)            → tier + interval, or report-pack credits
 *
 * Internal tier keys stay as they are in TIER_LIMITS (gardener_pro / advanced /
 * professional). Their customer-facing names are Grower / Gardener / Professional
 * (he: גנן ביתי / גנן מתקדם / גנן מקצועי), and the Dodo product names use those.
 */

export type PaidTier = 'gardener_pro' | 'advanced' | 'professional';
export type BillingInterval = 'monthly' | 'yearly';
export type PackType = 'analysis' | 'tracker';
export type PackSize = 3 | 6 | 12;

export const PAID_TIERS: readonly PaidTier[] = ['gardener_pro', 'advanced', 'professional'];
export const BILLING_INTERVALS: readonly BillingInterval[] = ['monthly', 'yearly'];
export const PACK_TYPES: readonly PackType[] = ['analysis', 'tracker'];
export const PACK_SIZES: readonly PackSize[] = [3, 6, 12];

/** English plan names, as sold in stores and shown on the English site. */
export const PAID_TIER_NAME_EN: Record<PaidTier, string> = {
  gardener_pro: 'Grower',
  advanced:     'Gardener',
  professional: 'Professional',
};

/** Hebrew plan names (same values as TIER_LIMITS[*].displayNameHe). */
export const PAID_TIER_NAME_HE: Record<PaidTier, string> = {
  gardener_pro: 'גנן ביתי',
  advanced:     'גנן מתקדם',
  professional: 'גנן מקצועי',
};

const TIER_NAME: Record<'he' | 'en', Record<string, string>> = {
  en: { free: 'Free', ...PAID_TIER_NAME_EN, owner: 'Owner' },
  he: { free: 'גנן', ...PAID_TIER_NAME_HE, owner: 'בעלים' },
};

/**
 * THE customer-facing name of an internal tier key, for every screen:
 *   gardener_pro → Grower / גנן ביתי, advanced → Gardener / גנן מתקדם,
 *   professional → Professional / גנן מקצועי (plus free and owner).
 * `lang` is an i18n language code; anything that is not Hebrew gets English.
 */
export function tierDisplayName(tier: string | null | undefined, lang: string | null | undefined): string {
  const names = (lang ?? '').toLowerCase().startsWith('he') ? TIER_NAME.he : TIER_NAME.en;
  const key = tier ?? 'free';
  return names[key] ?? key;
}

/**
 * Google Play subscription product IDs (Play Console) → tier.
 * The Android app and the API's Play verification both read this.
 */
export const PLAY_SUBSCRIPTION_SKUS: Record<string, PaidTier> = {
  gardener_pro_sub: 'gardener_pro',
  advanced_sub:     'advanced',
  professional_sub: 'professional',
};

/** Report-pack product ids used by the shop and user_purchases.product_id. */
export type PackProductId = `${PackType}_pack_${PackSize}`;

export function packProductId(type: PackType, size: PackSize): PackProductId {
  return `${type}_pack_${size}` as PackProductId;
}

/** Internal key of a web (Dodo) product. */
export type WebProductKey =
  | `sub:${PaidTier}:${BillingInterval}`
  | `pack:${PackType}:${PackSize}`;

export type WebEntitlement =
  | { kind: 'subscription'; tier: PaidTier; interval: BillingInterval }
  | { kind: 'pack'; packType: PackType; credits: PackSize; productId: PackProductId };

export interface WebProduct {
  key:         WebProductKey;
  /** Exact product name in the Dodo dashboard (matched leniently, see normalizeProductName). */
  dodoName:    string;
  entitlement: WebEntitlement;
}

const PACK_NAME_EN: Record<PackType, string> = {
  analysis: 'Analysis And Full Report',
  tracker:  'Tracker Report',
};

export function subscriptionKey(tier: PaidTier, interval: BillingInterval): WebProductKey {
  return `sub:${tier}:${interval}`;
}

export function packKey(type: PackType, size: PackSize): WebProductKey {
  return `pack:${type}:${size}`;
}

/** The 12 products sold on the website (6 subscriptions + 6 one-time packs). */
export const WEB_PRODUCTS: readonly WebProduct[] = [
  ...PAID_TIERS.flatMap(tier => BILLING_INTERVALS.map((interval): WebProduct => ({
    key:         subscriptionKey(tier, interval),
    dodoName:    `${PAID_TIER_NAME_EN[tier]} – ${interval === 'monthly' ? 'Monthly' : 'Yearly'}`,
    entitlement: { kind: 'subscription', tier, interval },
  }))),
  ...PACK_TYPES.flatMap(type => PACK_SIZES.map((size): WebProduct => ({
    key:         packKey(type, size),
    dodoName:    `${PACK_NAME_EN[type]} – ${size} Pack`,
    entitlement: { kind: 'pack', packType: type, credits: size, productId: packProductId(type, size) },
  }))),
];

const WEB_PRODUCT_BY_KEY: Record<string, WebProduct> =
  Object.fromEntries(WEB_PRODUCTS.map(p => [p.key, p]));

export function webProductByKey(key: string | null | undefined): WebProduct | undefined {
  return key ? WEB_PRODUCT_BY_KEY[key] : undefined;
}

/** Web product for a shop product id such as 'analysis_pack_6'. */
export function webProductForPackId(productId: string | null | undefined): WebProduct | undefined {
  const m = /^(analysis|tracker)_pack_(3|6|12)$/.exec(productId ?? '');
  return m ? WEB_PRODUCT_BY_KEY[packKey(m[1] as PackType, Number(m[2]) as PackSize)] : undefined;
}

/**
 * Normalises a product name for matching: case, every dash variant
 * (hyphen, en/em dash, minus…), spacing around dashes and repeated whitespace.
 *   "Grower – Monthly" ≡ "grower-monthly" ≡ "GROWER —  monthly"
 */
export function normalizeProductName(name: string | null | undefined): string {
  return (name ?? '')
    .normalize('NFKC')
    .replace(/[-‐-―−﹘﹣－]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/\s*-\s*/g, '-')
    .trim()
    .toLowerCase();
}

/** Rank of a tier for upgrade/downgrade comparisons (free / unknown = 0). */
export function paidTierRank(tier: string | null | undefined): number {
  const i = PAID_TIERS.indexOf(tier as PaidTier);
  return i === -1 ? 0 : i + 1;
}
