import { describe, expect, it } from "vitest";
import {
  NoDefaultAddressError,
  NoDeliveryAddressError,
  ShopCart,
} from "../src/cart.js";
import type { StoredSession } from "../src/session-store.js";
import { ShopApiClient } from "../src/shop-api-client.js";
import { withFakeFetch, withFakeFetchByEndpoint } from "./fake-fetch.js";

function randomSession(overrides: Partial<StoredSession> = {}): StoredSession {
  return {
    userToken: `token-${Math.random().toString(36).slice(2)}`,
    phone: "+37499900011",
    name: "Testuser",
    surname: "Testovich",
    addressId: Math.floor(Math.random() * 1000000),
    lat: 40.1,
    lng: 44.4,
    ...overrides,
  };
}

function randomAddress(overrides: Record<string, unknown> = {}) {
  return {
    id: Math.floor(Math.random() * 1000000),
    lat: 40.1 + Math.random() / 10,
    lng: 44.4 + Math.random() / 10,
    street: "Երևան, Զաքյան 3",
    city: "Երևան",
    title: "տուն",
    isDefault: true,
    ...overrides,
  };
}

describe("ShopCart.addByWeight", () => {
  it("sends the gram amount as both weight and quantity", async () => {
    const productId = Math.floor(Math.random() * 1000000);
    const grams = Math.floor(500 + Math.random() * 2000);
    const requests = await withFakeFetch(
      { success: true, data: true, messages: [] },
      async (requests) => {
        const cart = new ShopCart(new ShopApiClient(null), randomSession());
        await cart.addByWeight(productId, grams);
        return requests;
      },
    );
    expect(requests[0]?.body).toMatchObject({
      id: productId,
      weight: grams,
      quantity: grams,
    });
  });
});

describe("ShopCart.addByCount", () => {
  it("sends the piece count as quantity with weight at zero", async () => {
    const productId = Math.floor(Math.random() * 1000000);
    const count = Math.floor(1 + Math.random() * 10);
    const requests = await withFakeFetch(
      { success: true, data: true, messages: [] },
      async (requests) => {
        const cart = new ShopCart(new ShopApiClient(null), randomSession());
        await cart.addByCount(productId, count);
        return requests;
      },
    );
    expect(requests[0]?.body).toMatchObject({
      id: productId,
      weight: 0,
      quantity: count,
    });
  });

  it("uses the explicitly given addressId over the session default", async () => {
    const explicitAddressId = Math.floor(Math.random() * 1000000);
    const requests = await withFakeFetch(
      { success: true, data: true, messages: [] },
      async (requests) => {
        const cart = new ShopCart(new ShopApiClient(null), randomSession());
        await cart.addByCount(1, 1, explicitAddressId);
        return requests;
      },
    );
    expect(requests[0]?.body).toMatchObject({ addressId: explicitAddressId });
  });

  it("falls back to the account default address when none is given", async () => {
    const defaultAddressId = Math.floor(Math.random() * 1000000);
    const requests = await withFakeFetchByEndpoint(
      (url) =>
        url.endsWith("/api/Address/GetAll")
          ? {
              success: true,
              data: {
                addresses: [
                  randomAddress({ id: defaultAddressId + 1, isDefault: false }),
                  randomAddress({ id: defaultAddressId, isDefault: true }),
                ],
              },
              messages: [],
            }
          : { success: true, data: true, messages: [] },
      async (requests) => {
        const cart = new ShopCart(
          new ShopApiClient(null),
          randomSession({ addressId: null }),
        );
        await cart.addByCount(1, 1);
        return requests;
      },
    );
    expect(
      requests.find((request) => request.url.endsWith("/api/Cart/UpdateItems"))
        ?.body,
      "the cart update was not sent to the account default address",
    ).toMatchObject({ addressId: defaultAddressId });
  });

  it("throws NoDeliveryAddressError when the account has no saved addresses", async () => {
    const outcome = withFakeFetch(
      { success: true, data: { addresses: [] }, messages: [] },
      () =>
        new ShopCart(
          new ShopApiClient(null),
          randomSession({ addressId: null }),
        ).addByCount(1, 1),
    );
    await expect(
      outcome,
      "an account without addresses did not fail with NoDeliveryAddressError",
    ).rejects.toThrow(NoDeliveryAddressError);
  });

  it("throws NoDefaultAddressError when no saved address is marked default", async () => {
    const outcome = withFakeFetch(
      {
        success: true,
        data: { addresses: [randomAddress({ isDefault: false })] },
        messages: [],
      },
      () =>
        new ShopCart(
          new ShopApiClient(null),
          randomSession({ addressId: null }),
        ).addByCount(1, 1),
    );
    await expect(
      outcome,
      "an account without a default address did not fail with NoDefaultAddressError",
    ).rejects.toThrow(NoDefaultAddressError);
  });
});

describe("ShopCart.remove", () => {
  it("sends zero for both weight and quantity", async () => {
    const productId = Math.floor(Math.random() * 1000000);
    const requests = await withFakeFetch(
      { success: true, data: true, messages: [] },
      async (requests) => {
        const cart = new ShopCart(new ShopApiClient(null), randomSession());
        await cart.remove(productId);
        return requests;
      },
    );
    expect(requests[0]?.body).toMatchObject({
      id: productId,
      weight: 0,
      quantity: 0,
    });
  });
});

describe("ShopCart.contents", () => {
  it("passes the resolved address and coordinates in the request body", async () => {
    const addressId = Math.floor(Math.random() * 1000000);
    const session = randomSession();
    const requests = await withFakeFetch(
      {
        success: true,
        data: {
          totalPrice: 0,
          deliveryFee: 0,
          items: null,
          cartUserAddress: null,
        },
        messages: [],
      },
      async (requests) => {
        await new ShopCart(new ShopApiClient(null), session).contents(
          addressId,
        );
        return requests;
      },
    );
    expect(requests[0]?.body).toEqual({
      addressId,
      lat: session.lat,
      lng: session.lng,
    });
  });

  it("excludes auto-added packaging bag line items", async () => {
    const raw = {
      totalPrice: 802.5,
      deliveryFee: 0,
      items: [
        {
          id: 1,
          name: "Banana Sabrostar kg",
          price: 802.5,
          count: 0,
          weight: 1500,
          isKilogram: true,
          isBag: false,
          isMissing: false,
          stockDetails: { availableCount: 50, availableWeight: 0 },
        },
        {
          id: 2,
          name: 'Polyethylene pack "Yerevan City"',
          price: 50,
          count: 1,
          weight: 0,
          isKilogram: false,
          isBag: true,
          isMissing: false,
          stockDetails: null,
        },
      ],
      cartUserAddress: null,
    };
    const cart = await withFakeFetch(
      { success: true, data: raw, messages: [] },
      () => new ShopCart(new ShopApiClient(null), randomSession()).contents(),
    );
    expect(cart.items).toEqual([
      {
        id: 1,
        name: "Banana Sabrostar kg",
        price: 802.5,
        count: 0,
        weight: 1500,
        isKilogram: true,
        isBag: false,
        isMissing: false,
        availableCount: 50,
        availableWeight: 0,
      },
    ]);
  });

  it("surfaces isMissing and available stock for an out-of-stock item", async () => {
    const raw = {
      totalPrice: 265,
      deliveryFee: 700,
      items: [
        {
          id: 69658,
          name: "Potato (armenian) kg",
          price: 265,
          count: 0,
          weight: 1000,
          isKilogram: true,
          isBag: false,
          isMissing: true,
          stockDetails: { availableCount: 0, availableWeight: 0 },
        },
      ],
      cartUserAddress: null,
    };
    const cart = await withFakeFetch(
      { success: true, data: raw, messages: [] },
      () => new ShopCart(new ShopApiClient(null), randomSession()).contents(),
    );
    expect(cart.items[0]).toMatchObject({
      isMissing: true,
      availableCount: 0,
      availableWeight: 0,
    });
  });

  it("defaults missing stock details to zero availability", async () => {
    const raw = {
      totalPrice: 0,
      deliveryFee: 0,
      items: [
        {
          id: 1,
          name: "Item without stock details",
          price: 100,
          count: 1,
          weight: 0,
          isKilogram: false,
          isBag: false,
          isMissing: false,
          stockDetails: null,
        },
      ],
      cartUserAddress: null,
    };
    const cart = await withFakeFetch(
      { success: true, data: raw, messages: [] },
      () => new ShopCart(new ShopApiClient(null), randomSession()).contents(),
    );
    expect(cart.items[0]).toMatchObject({
      availableCount: 0,
      availableWeight: 0,
    });
  });

  it("returns an empty item list when the cart has no items yet", async () => {
    const raw = {
      totalPrice: 0,
      deliveryFee: 0,
      items: null,
      cartUserAddress: null,
    };
    const cart = await withFakeFetch(
      { success: true, data: raw, messages: [] },
      () => new ShopCart(new ShopApiClient(null), randomSession()).contents(),
    );
    expect(cart.items).toEqual([]);
  });
});
