import { describe, expect, it } from "vitest";
import { BonusCard } from "../src/bonus-card.js";
import { ShopApiClient } from "../src/shop-api-client.js";
import { StorePayments } from "../src/store-payments.js";
import { withFakeFetch } from "./fake-fetch.js";

const envelope = (data: unknown) => ({
  success: true,
  data,
  messages: [] as { key: number; value: string }[],
});

describe("BonusCard", () => {
  it("maps the loyalty card info", async () => {
    await withFakeFetch(
      envelope({
        cardNumber: "BH2126250",
        balance: 290.88,
        monthAmount: 30401,
        loyaltyLevel: 4,
        loyaltyStep: 30000,
        bonusCardType: 1,
        status: 2,
        ownerCardNumber: "BH2126250",
        cardNumberPrefix: "MBV",
        isBonusActive: true,
      }),
      async (requests) => {
        const info = await new BonusCard(new ShopApiClient(null)).info();
        expect(requests[0].url).toBe(
          "https://apishopv2.yerevan-city.am/api/BonusCard/GetBonusInfo",
        );
        expect(info).toMatchObject({
          cardNumber: "BH2126250",
          balance: 290.88,
          loyaltyLevel: 4,
          isBonusActive: true,
        });
      },
    );
  });
});

describe("StorePayments", () => {
  const methodsFixture = {
    paymentSettingsDtos: [
      {
        id: 5,
        name: "PosTerminal",
        isActive: true,
        position: 2,
        logo: "l",
        alertText: "",
        paymentMethod: 4,
      },
    ],
  };

  it("defaults to the all-scenario endpoint", async () => {
    await withFakeFetch(envelope(methodsFixture), async (requests) => {
      const methods = await new StorePayments(new ShopApiClient(null)).list();
      expect(requests[0].url).toBe(
        "https://apishopv2.yerevan-city.am/api/Store/GetAllActivePayments",
      );
      expect(methods[0]).toMatchObject({
        id: 5,
        name: "PosTerminal",
        isActive: true,
        paymentMethod: 4,
      });
    });
  });

  it("routes each scenario to its own endpoint", async () => {
    for (const [scenario, path] of Object.entries({
      offline: "/api/Store/GetPaymentMethodsForOffline",
      marketplace: "/api/Store/GetPaymentMethodsForMarketPlace",
      tickets: "/api/Store/GetPaymentMethodsForTickets",
    })) {
      await withFakeFetch(envelope(methodsFixture), async (requests) => {
        await new StorePayments(new ShopApiClient(null)).list(
          scenario as "offline" | "marketplace" | "tickets",
        );
        expect(requests[0].url).toBe(
          `https://apishopv2.yerevan-city.am${path}`,
        );
      });
    }
  });
});
