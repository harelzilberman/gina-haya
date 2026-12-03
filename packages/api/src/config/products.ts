import { WEB_PRODUCTS, type PackProductId, type PackType } from '@gina-haya/shared';

export type ProductId = PackProductId;
export type ProductType = PackType;

export interface Product {
  id: ProductId;
  name: string;
  price: number;
  quantity: number;
  type: ProductType;
}

/** ILS prices shown in the shop (tax inclusive). Credits come from @gina-haya/shared. */
const PACK_PRICE_ILS: Record<number, number> = { 3: 12, 6: 18, 12: 27 };
const PACK_NAME_HE: Record<ProductType, string> = { analysis: 'ניתוחים', tracker: 'מעקבים' };

export const PRODUCTS = Object.fromEntries(
  WEB_PRODUCTS.flatMap(p => p.entitlement.kind === 'pack'
    ? [[p.entitlement.productId, {
        id:       p.entitlement.productId,
        name:     `חבילת ${p.entitlement.credits} ${PACK_NAME_HE[p.entitlement.packType]}`,
        price:    PACK_PRICE_ILS[p.entitlement.credits],
        quantity: p.entitlement.credits,
        type:     p.entitlement.packType,
      } satisfies Product]]
    : []),
) as Record<ProductId, Product>;
