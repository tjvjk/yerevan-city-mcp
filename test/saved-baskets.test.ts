import { describe, expect, it } from "vitest";
import { SavedBaskets } from "../src/saved-baskets.js";
import { ShopApiClient } from "../src/shop-api-client.js";
import { withFakeFetch } from "./fake-fetch.js";

const envelope = (data: unknown) => ({
  success: true,
  data,
  messages: [] as { key: number; value: string }[],
});

describe("SavedBaskets", () => {
  it("passes basket objects through untouched", async () => {
    await withFakeFetch(
      envelope({
        list: [{ basketId: 7, name: "Weekly", whatever: "shape-unconfirmed" }],
        pageCount: 1,
        itemCount: 1,
        dateFrom: null,
      }),
      async (requests) => {
        const page = await new SavedBaskets(new ShopApiClient(null)).page(1);
        expect(requests[0].url).toBe(
          "https://apishopv2.yerevan-city.am/api/SavedBasket/GetSavedBaskets",
        );
        expect(requests[0].body).toMatchObject({ page: 1, count: 30 });
        expect(page.baskets).toEqual([
          { basketId: 7, name: "Weekly", whatever: "shape-unconfirmed" },
        ]);
        expect(page.itemCount).toBe(1);
      },
    );
  });

  it("tolerates an empty account", async () => {
    await withFakeFetch(
      envelope({ list: [], pageCount: 0, itemCount: 0, dateFrom: null }),
      async () => {
        const page = await new SavedBaskets(new ShopApiClient(null)).page(1);
        expect(page.baskets).toEqual([]);
        expect(page.pageCount).toBe(0);
      },
    );
  });
});
