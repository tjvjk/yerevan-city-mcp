import { ShopCart } from "./cart.js";
import type { StoredSession } from "./session-store.js";
import type { ShopApiClient } from "./shop-api-client.js";
import type { RepeatOrderResult } from "./types.js";

interface RawOrderItem {
  id: number;
  name: string;
  quantity: number;
  weight: number;
  isKilogram: boolean;
  isBag: boolean;
}

interface RawOrderDetails {
  orderId?: number | string;
  orderItems: RawOrderItem[] | null;
}

/**
 * Rebuilds one of the user's past orders into the current cart. An online
 * order is addressed by its numeric orderId; an in-store/pickup order by its
 * RO-number (offlineOrderId) plus the createdOn date it was placed with.
 * Items are re-added through the same audited cart path add_to_cart uses,
 * and anything the API reports back as missing is removed right away so
 * unusable items don't sit in the cart. Never places an order and never pays.
 */
export class RepeatOrder {
  constructor(
    private readonly client: ShopApiClient,
    private readonly session: StoredSession,
  ) {}

  async run(options: {
    orderId?: number;
    offlineOrderId?: string;
    createdOn?: string;
    addressId?: number;
  }): Promise<RepeatOrderResult> {
    if (options.orderId === undefined && options.offlineOrderId === undefined)
      throw new Error("Either orderId or offlineOrderId must be provided");
    if (options.orderId !== undefined && options.offlineOrderId !== undefined)
      throw new Error("Provide either orderId or offlineOrderId, not both");

    const details: RawOrderDetails =
      options.orderId !== undefined
        ? await this.client.get<RawOrderDetails>(
            `/api/Order/GetById/${options.orderId}`,
          )
        : await this.client.post<RawOrderDetails>(
            "/api/Order/GetOfflineOrderById",
            { orderId: options.offlineOrderId, createdOn: options.createdOn },
          );

    const cart = new ShopCart(this.client, this.session);
    const added: RepeatOrderResult["added"] = [];
    for (const item of details.orderItems ?? []) {
      if (item.isBag) continue;
      if (item.isKilogram) {
        const grams = Math.round(item.weight);
        await cart.addByWeight(item.id, grams, options.addressId);
        added.push({ id: item.id, name: item.name, grams });
      } else {
        const count = item.quantity || 1;
        await cart.addByCount(item.id, count, options.addressId);
        added.push({ id: item.id, name: item.name, count });
      }
    }

    const contents = await cart.contents(options.addressId);
    const removedMissing: number[] = [];
    for (const entry of contents.items) {
      if (entry.isMissing) {
        await cart.remove(entry.id, options.addressId);
        removedMissing.push(entry.id);
      }
    }

    return {
      source: {
        onlineOrderId:
          typeof details.orderId === "number" ? details.orderId : null,
        offlineOrderId:
          typeof details.orderId === "string" ? details.orderId : null,
      },
      added,
      removedMissing,
      cartTotalPrice: contents.totalPrice,
      cartDeliveryFee: contents.deliveryFee,
    };
  }
}
