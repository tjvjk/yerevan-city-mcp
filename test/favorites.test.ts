import { describe, expect, it } from "vitest";
import { Favorites } from "../src/favorites.js";
import { ShopApiClient } from "../src/shop-api-client.js";
import { withFakeFetch } from "./fake-fetch.js";

const envelope = (data: unknown) => ({
  success: true,
  data,
  messages: [] as { key: number; value: string }[],
});

describe("Favorites", () => {
  it("pages favorites sending the full catalogue-filter model", async () => {
    await withFakeFetch(
      envelope({
        list: [
          {
            id: 42,
            name: "Банан кг",
            price: 630,
            discountedPrice: 0,
            discountPercent: 0,
            isKilogram: true,
            minimumWeight: null,
            weightStep: null,
            categoryName: "Exotic fruits",
            photo: "p",
          },
        ],
        pageCount: 7,
        itemCount: 183,
      }),
      async (requests) => {
        const page = await new Favorites(new ShopApiClient(null)).page(2);
        expect(requests).toHaveLength(1);
        expect(requests[0].url).toBe(
          "https://apishopv2.yerevan-city.am/api/Favorites/GetUserFavoritesByPaging",
        );
        expect(requests[0].body).toMatchObject({
          page: 2,
          count: 30,
          sortBy: 0,
          search: null,
          countries: [],
        });
        expect(page.pageCount).toBe(7);
        expect(page.items[0]).toMatchObject({
          id: 42,
          name: "Банан кг",
          isKilogram: true,
        });
      },
    );
  });

  it("adds by query parameter and carries the bearer token", async () => {
    await withFakeFetch(envelope(true), async (requests) => {
      await new Favorites(new ShopApiClient("tok")).add(178605);
      expect(requests[0].method).toBe("POST");
      expect(requests[0].url).toContain(
        "/api/Favorites/AddToFavorite?id=178605",
      );
      expect(requests[0].headers.authorization).toBe("Bearer tok");
    });
  });

  it("removes with DELETE", async () => {
    await withFakeFetch(envelope(true), async (requests) => {
      await new Favorites(new ShopApiClient(null)).remove(99);
      expect(requests[0].method).toBe("DELETE");
      expect(requests[0].url).toContain(
        "/api/Favorites/RemoveFromFavorite?id=99",
      );
    });
  });
});
