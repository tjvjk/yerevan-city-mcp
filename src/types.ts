export interface Product {
  id: number;
  nameEn: string;
  nameRu: string;
  nameArm: string;
  price: number;
  isKilogram: boolean;
  minimumWeight: number | null;
  weightStep: number | null;
  discountPercent: number;
  photo: string;
}

export interface ProductSearchResult {
  pageCount: number;
  itemCount: number;
  products: Product[];
}

export interface Address {
  id: number;
  lat: number;
  lng: number;
  street: string;
  city: string;
  title: string;
  isDefault: boolean;
}

/**
 * `isMissing` and the available stock numbers are only populated by the
 * yerevan-city.am API when the cart is read with an explicit delivery
 * address — see ShopCart.contents. A missing item stays in the cart but
 * cannot actually be delivered, similar to the site's own "Out of Stock"
 * label.
 */
export interface CartItem {
  id: number;
  name: string;
  price: number;
  count: number;
  weight: number;
  isKilogram: boolean;
  isBag: boolean;
  isMissing: boolean;
  availableCount: number;
  availableWeight: number;
}

export interface CartAddress {
  id: number;
  lat: number;
  lng: number;
  street: string;
  city: string;
}

export interface Cart {
  totalPrice: number;
  deliveryFee: number;
  items: CartItem[];
  address: CartAddress | null;
}

export interface FavoriteProduct {
  id: number;
  name: string;
  price: number;
  discountedPrice: number;
  discountPercent: number;
  isKilogram: boolean;
  minimumWeight: number | null;
  weightStep: number | null;
  categoryName: string | null;
  photo: string;
}

export interface FavoritesPage {
  pageCount: number;
  items: FavoriteProduct[];
}

export interface BonusCardInfo {
  cardNumber: string;
  balance: number;
  monthAmount: number;
  loyaltyLevel: number;
  loyaltyStep: number;
  bonusCardType: number;
  status: number;
  ownerCardNumber: string | null;
  cardNumberPrefix: string | null;
  isBonusActive: boolean;
}

export type PaymentScenario = "all" | "offline" | "marketplace" | "tickets";

export interface PaymentMethodSetting {
  id: number;
  name: string;
  isActive: boolean;
  position: number;
  logo: string;
  alertText: string;
  paymentMethod: number | null;
}

export interface SavedBasketsPage {
  pageCount: number;
  itemCount: number;
  baskets: Record<string, unknown>[];
}

export interface RepeatOrderAddedItem {
  id: number;
  name: string;
  count?: number;
  grams?: number;
}

export interface RepeatOrderResult {
  source: { onlineOrderId: number | null; offlineOrderId: string | null };
  added: RepeatOrderAddedItem[];
  removedMissing: number[];
  cartTotalPrice: number;
  cartDeliveryFee: number;
}
