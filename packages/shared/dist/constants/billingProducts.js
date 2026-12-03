"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.WEB_PRODUCTS = exports.PLAY_SUBSCRIPTION_SKUS = exports.PAID_TIER_NAME_HE = exports.PAID_TIER_NAME_EN = exports.PACK_SIZES = exports.PACK_TYPES = exports.BILLING_INTERVALS = exports.PAID_TIERS = void 0;
exports.tierDisplayName = tierDisplayName;
exports.packProductId = packProductId;
exports.subscriptionKey = subscriptionKey;
exports.packKey = packKey;
exports.webProductByKey = webProductByKey;
exports.webProductForPackId = webProductForPackId;
exports.normalizeProductName = normalizeProductName;
exports.paidTierRank = paidTierRank;
exports.PAID_TIERS = ['gardener_pro', 'advanced', 'professional'];
exports.BILLING_INTERVALS = ['monthly', 'yearly'];
exports.PACK_TYPES = ['analysis', 'tracker'];
exports.PACK_SIZES = [3, 6, 12];
/** English plan names, as sold in stores and shown on the English site. */
exports.PAID_TIER_NAME_EN = {
    gardener_pro: 'Grower',
    advanced: 'Gardener',
    professional: 'Professional',
};
/** Hebrew plan names (same values as TIER_LIMITS[*].displayNameHe). */
exports.PAID_TIER_NAME_HE = {
    gardener_pro: 'גנן ביתי',
    advanced: 'גנן מתקדם',
    professional: 'גנן מקצועי',
};
const TIER_NAME = {
    en: { free: 'Free', ...exports.PAID_TIER_NAME_EN, owner: 'Owner' },
    he: { free: 'גנן', ...exports.PAID_TIER_NAME_HE, owner: 'בעלים' },
};
/**
 * THE customer-facing name of an internal tier key, for every screen:
 *   gardener_pro → Grower / גנן ביתי, advanced → Gardener / גנן מתקדם,
 *   professional → Professional / גנן מקצועי (plus free and owner).
 * `lang` is an i18n language code; anything that is not Hebrew gets English.
 */
function tierDisplayName(tier, lang) {
    const names = (lang ?? '').toLowerCase().startsWith('he') ? TIER_NAME.he : TIER_NAME.en;
    const key = tier ?? 'free';
    return names[key] ?? key;
}
/**
 * Google Play subscription product IDs (Play Console) → tier.
 * The Android app and the API's Play verification both read this.
 */
exports.PLAY_SUBSCRIPTION_SKUS = {
    gardener_pro_sub: 'gardener_pro',
    advanced_sub: 'advanced',
    professional_sub: 'professional',
};
function packProductId(type, size) {
    return `${type}_pack_${size}`;
}
const PACK_NAME_EN = {
    analysis: 'Analysis And Full Report',
    tracker: 'Tracker Report',
};
function subscriptionKey(tier, interval) {
    return `sub:${tier}:${interval}`;
}
function packKey(type, size) {
    return `pack:${type}:${size}`;
}
/** The 12 products sold on the website (6 subscriptions + 6 one-time packs). */
exports.WEB_PRODUCTS = [
    ...exports.PAID_TIERS.flatMap(tier => exports.BILLING_INTERVALS.map((interval) => ({
        key: subscriptionKey(tier, interval),
        dodoName: `${exports.PAID_TIER_NAME_EN[tier]} – ${interval === 'monthly' ? 'Monthly' : 'Yearly'}`,
        entitlement: { kind: 'subscription', tier, interval },
    }))),
    ...exports.PACK_TYPES.flatMap(type => exports.PACK_SIZES.map((size) => ({
        key: packKey(type, size),
        dodoName: `${PACK_NAME_EN[type]} – ${size} Pack`,
        entitlement: { kind: 'pack', packType: type, credits: size, productId: packProductId(type, size) },
    }))),
];
const WEB_PRODUCT_BY_KEY = Object.fromEntries(exports.WEB_PRODUCTS.map(p => [p.key, p]));
function webProductByKey(key) {
    return key ? WEB_PRODUCT_BY_KEY[key] : undefined;
}
/** Web product for a shop product id such as 'analysis_pack_6'. */
function webProductForPackId(productId) {
    const m = /^(analysis|tracker)_pack_(3|6|12)$/.exec(productId ?? '');
    return m ? WEB_PRODUCT_BY_KEY[packKey(m[1], Number(m[2]))] : undefined;
}
/**
 * Normalises a product name for matching: case, every dash variant
 * (hyphen, en/em dash, minus…), spacing around dashes and repeated whitespace.
 *   "Grower – Monthly" ≡ "grower-monthly" ≡ "GROWER —  monthly"
 */
function normalizeProductName(name) {
    return (name ?? '')
        .normalize('NFKC')
        .replace(/[-‐-―−﹘﹣－]/g, '-')
        .replace(/\s+/g, ' ')
        .replace(/\s*-\s*/g, '-')
        .trim()
        .toLowerCase();
}
/** Rank of a tier for upgrade/downgrade comparisons (free / unknown = 0). */
function paidTierRank(tier) {
    const i = exports.PAID_TIERS.indexOf(tier);
    return i === -1 ? 0 : i + 1;
}
//# sourceMappingURL=billingProducts.js.map