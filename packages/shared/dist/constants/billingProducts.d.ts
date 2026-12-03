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
export declare const PAID_TIERS: readonly PaidTier[];
export declare const BILLING_INTERVALS: readonly BillingInterval[];
export declare const PACK_TYPES: readonly PackType[];
export declare const PACK_SIZES: readonly PackSize[];
/** English plan names, as sold in stores and shown on the English site. */
export declare const PAID_TIER_NAME_EN: Record<PaidTier, string>;
/** Hebrew plan names (same values as TIER_LIMITS[*].displayNameHe). */
export declare const PAID_TIER_NAME_HE: Record<PaidTier, string>;
/**
 * THE customer-facing name of an internal tier key, for every screen:
 *   gardener_pro → Grower / גנן ביתי, advanced → Gardener / גנן מתקדם,
 *   professional → Professional / גנן מקצועי (plus free and owner).
 * `lang` is an i18n language code; anything that is not Hebrew gets English.
 */
export declare function tierDisplayName(tier: string | null | undefined, lang: string | null | undefined): string;
/**
 * Google Play subscription product IDs (Play Console) → tier.
 * The Android app and the API's Play verification both read this.
 */
export declare const PLAY_SUBSCRIPTION_SKUS: Record<string, PaidTier>;
/** Report-pack product ids used by the shop and user_purchases.product_id. */
export type PackProductId = `${PackType}_pack_${PackSize}`;
export declare function packProductId(type: PackType, size: PackSize): PackProductId;
/** Internal key of a web (Dodo) product. */
export type WebProductKey = `sub:${PaidTier}:${BillingInterval}` | `pack:${PackType}:${PackSize}`;
export type WebEntitlement = {
    kind: 'subscription';
    tier: PaidTier;
    interval: BillingInterval;
} | {
    kind: 'pack';
    packType: PackType;
    credits: PackSize;
    productId: PackProductId;
};
export interface WebProduct {
    key: WebProductKey;
    /** Exact product name in the Dodo dashboard (matched leniently, see normalizeProductName). */
    dodoName: string;
    entitlement: WebEntitlement;
}
export declare function subscriptionKey(tier: PaidTier, interval: BillingInterval): WebProductKey;
export declare function packKey(type: PackType, size: PackSize): WebProductKey;
/** The 12 products sold on the website (6 subscriptions + 6 one-time packs). */
export declare const WEB_PRODUCTS: readonly WebProduct[];
export declare function webProductByKey(key: string | null | undefined): WebProduct | undefined;
/** Web product for a shop product id such as 'analysis_pack_6'. */
export declare function webProductForPackId(productId: string | null | undefined): WebProduct | undefined;
/**
 * Normalises a product name for matching: case, every dash variant
 * (hyphen, en/em dash, minus…), spacing around dashes and repeated whitespace.
 *   "Grower – Monthly" ≡ "grower-monthly" ≡ "GROWER —  monthly"
 */
export declare function normalizeProductName(name: string | null | undefined): string;
/** Rank of a tier for upgrade/downgrade comparisons (free / unknown = 0). */
export declare function paidTierRank(tier: string | null | undefined): number;
//# sourceMappingURL=billingProducts.d.ts.map