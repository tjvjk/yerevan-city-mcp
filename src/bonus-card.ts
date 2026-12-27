import type { ShopApiClient } from "./shop-api-client.js";
import type { BonusCardInfo } from "./types.js";

interface RawBonusCardInfo {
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

/**
 * Read-only view of the user's loyalty/bonus card on yerevan-city.am:
 * balance, spending this month and loyalty level. Card management actions
 * (activation, merging, blocking) are deliberately not exposed — money-side
 * operations stay with the user.
 */
export class BonusCard {
  constructor(private readonly client: ShopApiClient) {}

  async info(): Promise<BonusCardInfo> {
    const raw = await this.client.get<RawBonusCardInfo>(
      "/api/BonusCard/GetBonusInfo",
    );
    return {
      cardNumber: raw.cardNumber,
      balance: raw.balance,
      monthAmount: raw.monthAmount,
      loyaltyLevel: raw.loyaltyLevel,
      loyaltyStep: raw.loyaltyStep,
      bonusCardType: raw.bonusCardType,
      status: raw.status,
      ownerCardNumber: raw.ownerCardNumber ?? null,
      cardNumberPrefix: raw.cardNumberPrefix ?? null,
      isBonusActive: raw.isBonusActive,
    };
  }
}
