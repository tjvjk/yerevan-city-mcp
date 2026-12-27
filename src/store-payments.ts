import type { ShopApiClient } from "./shop-api-client.js";
import type { PaymentMethodSetting, PaymentScenario } from "./types.js";

interface RawPaymentMethod {
  id: number;
  name: string;
  isActive: boolean;
  position: number;
  logo: string;
  alertText: string;
  paymentMethod: number | null;
}

interface RawPaymentSettings {
  paymentSettingsDtos: RawPaymentMethod[];
}

const ENDPOINTS: Record<PaymentScenario, string> = {
  all: "/api/Store/GetAllActivePayments",
  offline: "/api/Store/GetPaymentMethodsForOffline",
  marketplace: "/api/Store/GetPaymentMethodsForMarketPlace",
  tickets: "/api/Store/GetPaymentMethodsForTickets",
};

/**
 * Lists the payment methods yerevan-city.am currently accepts, per scenario.
 * Purely informational: this server never charges anything and never checks
 * out — payment always stays with the user.
 */
export class StorePayments {
  constructor(private readonly client: ShopApiClient) {}

  async list(
    scenario: PaymentScenario = "all",
  ): Promise<PaymentMethodSetting[]> {
    const raw = await this.client.get<RawPaymentSettings>(ENDPOINTS[scenario]);
    return (raw.paymentSettingsDtos ?? []).map((method) => ({
      id: method.id,
      name: method.name,
      isActive: method.isActive,
      position: method.position,
      logo: method.logo,
      alertText: method.alertText ?? "",
      paymentMethod: method.paymentMethod ?? null,
    }));
  }
}
