import { describe, expect, it } from "vitest";
import { RepeatOrder } from "../src/repeat-order.js";
import type { StoredSession } from "../src/session-store.js";
import { ShopApiClient } from "../src/shop-api-client.js";
import { withFakeFetchByEndpoint } from "./fake-fetch.js";

const session: StoredSession = {
  userToken: "tok",
  phone: "+37443071831",
  name: "A",
  surname: "B",
  addressId: null,
  lat: null,
  lng: null,
};

const envelope = (data: unknown) => ({
  success: true,
  data,
  messages: [] as { key: number; value: string }[],
});

const onlineDetails = {
  orderId: 77,
  orderItems: [
    {
      id: 1,
      name: "Помидоры розовые кг",
      quantity: 0,
      weight: 814,
      isKilogram: true,
      isBag: false,
    },
    {
      id: 2,
      name: 'Творог "Марианна" 9% 180г',
      quantity: 1,
      weight: 0,
      isKilogram: false,
      isBag: false,
    },
    {
      id: 3,
      name: "Пакет",
      quantity: 0,
      weight: 0,
      isKilogram: false,
      isBag: true,
    },
  ],
};

const cartWithMissing = {
  totalPrice: 1701.26,
  deliveryFee: 700,
  items: [
    {
      id: 1,
      name: "Помидоры розовые кг",
      price: 1701.26,
      count: 0,
      weight: 814,
      isKilogram: true,
      isBag: false,
      isMissing: false,
      stockDetails: { availableCount: 0, availableWeight: 5000 },
    },
    {
      id: 2,
      name: 'Творог "Марианна" 9% 180г',
      price: 640,
      count: 1,
      weight: 0,
      isKilogram: false,
      isBag: false,
      isMissing: true,
      stockDetails: null,
    },
  ],
  cartUserAddress: null,
};

function responder(url: string): unknown {
  if (url.includes("/api/Order/GetById/")) return envelope(onlineDetails);
  if (url.includes("/api/Order/GetOfflineOrderById"))
    return envelope({ ...onlineDetails, orderId: "RO0000802857" });
  if (url.includes("/api/Cart/GetCartItems")) return envelope(cartWithMissing);
  if (url.includes("/api/Cart/UpdateItems")) return envelope(true);
  throw new Error(`unexpected url: ${url}`);
}

describe("RepeatOrder", () => {
  it("re-adds items by weight/count, skips bags and removes missing ones", async () => {
    await withFakeFetchByEndpoint(responder, async (requests) => {
      const result = await new RepeatOrder(
        new ShopApiClient("tok"),
        session,
      ).run({ orderId: 77, addressId: 139530 });

      expect(result.source.onlineOrderId).toBe(77);
      expect(result.added).toEqual([
        { id: 1, name: "Помидоры розовые кг", grams: 814 },
        { id: 2, name: 'Творог "Марианна" 9% 180г', count: 1 },
      ]);
      expect(result.removedMissing).toEqual([2]);
      expect(result.cartTotalPrice).toBe(1701.26);
      expect(result.cartDeliveryFee).toBe(700);

      const updates = requests.filter((r) =>
        r.url.includes("/api/Cart/UpdateItems"),
      );
      expect(updates).toHaveLength(3); // two adds + one removal
      const kgAdd = updates.find((r) => (r.body as { id?: number }).id === 1);
      expect(kgAdd?.body).toMatchObject({ weight: 814, quantity: 814 });
      const removal = updates.find(
        (r) =>
          (r.body as { id?: number }).id === 2 &&
          (r.body as { quantity?: number }).quantity === 0 &&
          (r.body as { weight?: number }).weight === 0,
      );
      expect(removal).toBeDefined();
    });
  });

  it("fetches offline orders by RO-number and creation date", async () => {
    await withFakeFetchByEndpoint(responder, async (requests) => {
      const result = await new RepeatOrder(
        new ShopApiClient("tok"),
        session,
      ).run({
        offlineOrderId: "RO0000802857",
        createdOn: "2026-11-22",
        addressId: 139530,
      });
      const detailsCall = requests.find((r) =>
        r.url.includes("/api/Order/GetOfflineOrderById"),
      );
      expect(detailsCall?.body).toMatchObject({
        orderId: "RO0000802857",
        createdOn: "2026-11-22",
      });
      expect(result.source.offlineOrderId).toBe("RO0000802857");
      expect(result.source.onlineOrderId).toBeNull();
    });
  });

  it("refuses ambiguous or empty selectors", async () => {
    const repeat = new RepeatOrder(new ShopApiClient("tok"), session);
    await expect(repeat.run({ addressId: 1 })).rejects.toThrow(
      /Either orderId or offlineOrderId/,
    );
    await expect(
      repeat.run({ orderId: 1, offlineOrderId: "RO1", addressId: 1 }),
    ).rejects.toThrow(/not both/);
  });
});
