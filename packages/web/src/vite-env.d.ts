/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "true" enables web checkout; anything else (or unset) routes purchases to Google Play. */
  readonly VITE_WEB_CHECKOUT_ENABLED?: string;
  /** "true" shows physical (wood / Vitalis) products on /shop; anything else hides them. */
  readonly VITE_SHOW_PHYSICAL_PRODUCTS?: string;
}
