import type { ShopApiClient } from "./shop-api-client.js";
import type { SavedBasketsPage } from "./types.js";

const PAGE_SIZE = 30;

/**
 * Lists the shopping baskets saved on the user's yerevan-city.am account.
 * Only the envelope shape (list/pageCount/itemCount/dateFrom) was observed,
 * so individual basket objects pass through untouched instead of being mapped
 * to an invented schema. Creating and loading saved baskets is deliberately
 * not exposed yet: the request bodies of CreateBasket/CreateBasketFromCart/
 * AddToCustomerCart haven't been confirmed against real data.
 */
export class SavedBaskets {
  constructor(private readonly client: ShopApiClient) {}

  async page(page: number): Promise<SavedBasketsPage> {
    const raw = await this.client.post<{
      list: Record<string, unknown>[] | null;
      pageCount: number;
      itemCount: number;
    }>("/api/SavedBasket/GetSavedBaskets", { page, count: PAGE_SIZE });
    return {
      pageCount: raw.pageCount ?? 0,
      itemCount: raw.itemCount ?? 0,
      baskets: raw.list ?? [],
    };
  }
}
