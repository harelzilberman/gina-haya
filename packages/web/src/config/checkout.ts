/**
 * Web checkout switch. Build-time flag: set VITE_WEB_CHECKOUT_ENABLED=true
 * to turn the web payment provider back on. Default (unset) is OFF — every
 * purchase entry point then sends the visitor to the Android app on Google Play.
 */
export const WEB_CHECKOUT_ENABLED = import.meta.env.VITE_WEB_CHECKOUT_ENABLED === 'true';

/**
 * Physical-products switch. Build-time flag: set VITE_SHOW_PHYSICAL_PRODUCTS=true
 * to show the wood workshop items, the Vitalis biodynamic products, the physical
 * "coming soon" items and their waitlist on /shop. Default (unset) is OFF — none of
 * them is rendered or linked, and the data is tree-shaken out of the build.
 */
export const SHOW_PHYSICAL_PRODUCTS = import.meta.env.VITE_SHOW_PHYSICAL_PRODUCTS === 'true';
