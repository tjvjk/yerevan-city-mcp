import type { ShopApiClient } from "./shop-api-client.js";
import type { FavoriteProduct, FavoritesPage } from "./types.js";

interface RawFavoriteItem {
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

interface RawFavoritesPage {
  list: RawFavoriteItem[] | null;
  pageCount: number;
  itemCount: number;
}

const PAGE_SIZE = 30;

/**
 * Reads and edits the logged-in user's favorite products on yerevan-city.am.
 * The paging endpoint expects the full catalogue-filter model even when no
 * filtering is wanted, so every filter field is sent with its empty default.
 */
export class Favorites {
  constructor(private readonly client: ShopApiClient) {}

  async page(page: number): Promise<FavoritesPage> {
    const raw = await this.client.post<RawFavoritesPage>(
      "/api/Favorites/GetUserFavoritesByPaging",
      {
        count: PAGE_SIZE,
        page,
        priceFrom: null,
        priceTo: null,
        countries: [],
        tags: [],
        categories: [],
        brands: [],
        search: null,
        isDiscounted: false,
        sortBy: 0,
      },
    );
    return {
      pageCount: raw.pageCount ?? 0,
      items: (raw.list ?? []).map(toFavoriteProduct),
    };
  }

  async add(productId: number): Promise<void> {
    await this.client.post<boolean>(
      `/api/Favorites/AddToFavorite?id=${productId}`,
      undefined,
    );
  }

  async remove(productId: number): Promise<void> {
    await this.client.delete<boolean>(
      `/api/Favorites/RemoveFromFavorite?id=${productId}`,
    );
  }
}

function toFavoriteProduct(raw: RawFavoriteItem): FavoriteProduct {
  return {
    id: raw.id,
    name: raw.name,
    price: raw.price,
    discountedPrice: raw.discountedPrice,
    discountPercent: raw.discountPercent,
    isKilogram: raw.isKilogram,
    minimumWeight: raw.minimumWeight,
    weightStep: raw.weightStep,
    categoryName: raw.categoryName,
    photo: raw.photo,
  };
}
