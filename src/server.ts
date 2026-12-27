import { createRequire } from "node:module";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { Addresses } from "./addresses.js";
import { Auth } from "./auth.js";
import { AuthenticatedClient } from "./authenticated-client.js";
import { BonusCard } from "./bonus-card.js";
import { ShopCart } from "./cart.js";
import { Favorites } from "./favorites.js";
import { ProductSearch } from "./products.js";
import { RepeatOrder } from "./repeat-order.js";
import { SavedBaskets } from "./saved-baskets.js";
import { SessionStore } from "./session-store.js";
import { StorePayments } from "./store-payments.js";

const manifest = createRequire(import.meta.url)("../package.json") as {
  readonly version: string;
};

/**
 * Builds the yerevan-city.am MCP server: registers every tool against a
 * single shared SessionStore so login persists across tool calls and
 * process restarts.
 */
export function buildServer(): McpServer {
  const sessions = new SessionStore();
  const auth = new Auth(sessions);
  const authenticated = new AuthenticatedClient(sessions);

  const server = new McpServer({
    name: "yerevan-city-mcp",
    version: manifest.version,
  });

  server.registerTool(
    "request_login_code",
    {
      description:
        "Send a login SMS code to a phone number on yerevan-city.am. Call confirm_login_code next with the code the user receives.",
      inputSchema: {
        phone: z.string().describe("Armenian phone number, e.g. +37441234567"),
      },
    },
    async ({ phone }) => {
      await auth.requestCode(phone);
      return textResult(
        `SMS code sent to ${phone}, ask the user for the code and call confirm_login_code`,
      );
    },
  );

  server.registerTool(
    "confirm_login_code",
    {
      description:
        "Complete login with the SMS code received after request_login_code.",
      inputSchema: {
        phone: z
          .string()
          .describe("Same Armenian phone number passed to request_login_code"),
        code: z.string().describe("Numeric code received by SMS"),
      },
    },
    async ({ phone, code }) => {
      await auth.confirmCode(phone, code);
      return textResult("Logged in, session saved for future tool calls");
    },
  );

  server.registerTool(
    "search_products",
    {
      description:
        "Search the yerevan-city.am product catalogue by free-text query. Requires login.",
      inputSchema: {
        query: z.string().describe("Search text, e.g. a product name"),
        page: z.number().int().min(1).default(1),
      },
    },
    async ({ query, page }) => {
      const client = await authenticated.client();
      const result = await new ProductSearch(client).run(query, page);
      return textResult(JSON.stringify(result, null, 2));
    },
  );

  server.registerTool(
    "list_addresses",
    {
      description:
        "List the delivery addresses saved on the logged-in user's account. Needed to pick an addressId for add_to_cart.",
      inputSchema: {},
    },
    async () => {
      const client = await authenticated.client();
      const addresses = await new Addresses(client).all();
      return textResult(JSON.stringify(addresses, null, 2));
    },
  );

  server.registerTool(
    "add_to_cart",
    {
      description:
        "Add a product to the yerevan-city.am cart, either by piece count or by weight in grams. Never places an order or pays — only builds the cart for the user to check out themselves. " +
        "After adding, always check the returned addedItem: yerevan-city.am accepts the add call even for products that are out of stock at the delivery address, and only reports that via isMissing/availableCount/availableWeight on the item that comes back. " +
        "If isMissing is true, the product was NOT actually added despite the successful call — immediately call remove_from_cart for this productId so it doesn't sit in the cart unusable, then tell the user it's unavailable (mention availableCount/availableWeight if partial stock exists) and, if there's an obvious alternative from search_products, ask whether to add that instead. Do not leave an out-of-stock item in the cart and move on silently. " +
        "Also report totalPrice and deliveryFee from the response to the user as the current cart total including delivery — don't just say the item was added without stating the running total.",
      inputSchema: {
        productId: z.number().int().describe("Product id from search_products"),
        count: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe("Number of pieces, for piece-counted products"),
        grams: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe("Weight in grams, for weight-based products"),
        addressId: z
          .number()
          .int()
          .optional()
          .describe(
            "Delivery address id from list_addresses, defaults to the account's default address",
          ),
      },
    },
    async ({ productId, count, grams, addressId }) => {
      const client = await authenticated.client();
      const session = await authenticated.session();
      const cart = new ShopCart(client, session);
      if (grams !== undefined)
        await cart.addByWeight(productId, grams, addressId);
      else if (count !== undefined)
        await cart.addByCount(productId, count, addressId);
      else throw new Error("Either count or grams must be provided");
      const contents = await cart.contents(addressId);
      const addedItem = contents.items.find((entry) => entry.id === productId);
      return textResult(
        JSON.stringify(
          {
            addedItem: addedItem ?? { id: productId, isMissing: true },
            totalPrice: contents.totalPrice,
            deliveryFee: contents.deliveryFee,
          },
          null,
          2,
        ),
      );
    },
  );

  server.registerTool(
    "remove_from_cart",
    {
      description:
        "Remove a product from the yerevan-city.am cart. Also use this to clean up any item that get_cart or add_to_cart reported as isMissing (out of stock) — a missing item never gets delivered, so it should not be left sitting in the cart.",
      inputSchema: {
        productId: z.number().int().describe("Product id to remove"),
        addressId: z
          .number()
          .int()
          .optional()
          .describe(
            "Delivery address id, defaults to the account's default address",
          ),
      },
    },
    async ({ productId, addressId }) => {
      const client = await authenticated.client();
      const session = await authenticated.session();
      await new ShopCart(client, session).remove(productId, addressId);
      return textResult("Removed from cart");
    },
  );

  server.registerTool(
    "get_cart",
    {
      description:
        "Show the current yerevan-city.am cart contents and total price. Does not place an order. " +
        "Check each item's isMissing field before telling the user their cart is ready — a missing item stays in the cart but cannot actually be delivered (see availableCount/availableWeight for what's actually in stock). " +
        "If any item has isMissing true, call remove_from_cart for it before reporting the cart as done — don't just mention it and leave it there. " +
        "Always state totalPrice and deliveryFee together as the full amount the user will pay, including delivery.",
      inputSchema: {
        addressId: z
          .number()
          .int()
          .optional()
          .describe(
            "Delivery address id from list_addresses, defaults to the account's default address",
          ),
      },
    },
    async ({ addressId }) => {
      const client = await authenticated.client();
      const session = await authenticated.session();
      const cart = await new ShopCart(client, session).contents(addressId);
      return textResult(JSON.stringify(cart, null, 2));
    },
  );

  server.registerTool(
    "list_favorites",
    {
      description:
        "List the user's favorite products on yerevan-city.am, one page at a time. Favorites are a strong signal of what the user actually buys — prefer them when choosing between alternatives.",
      inputSchema: {
        page: z.number().int().min(1).default(1),
      },
    },
    async ({ page }) => {
      const client = await authenticated.client();
      const result = await new Favorites(client).page(page);
      return textResult(JSON.stringify(result, null, 2));
    },
  );

  server.registerTool(
    "add_favorite",
    {
      description: "Add a product to the user's favorites on yerevan-city.am.",
      inputSchema: {
        productId: z.number().int(),
      },
    },
    async ({ productId }) => {
      const client = await authenticated.client();
      await new Favorites(client).add(productId);
      return textResult(`Product ${productId} added to favorites`);
    },
  );

  server.registerTool(
    "remove_favorite",
    {
      description:
        "Remove a product from the user's favorites on yerevan-city.am.",
      inputSchema: {
        productId: z.number().int(),
      },
    },
    async ({ productId }) => {
      const client = await authenticated.client();
      await new Favorites(client).remove(productId);
      return textResult(`Product ${productId} removed from favorites`);
    },
  );

  server.registerTool(
    "get_bonus_info",
    {
      description:
        "Show the loyalty card's bonus balance, this month's spending and loyalty level on yerevan-city.am. Read-only.",
      inputSchema: {},
    },
    async () => {
      const client = await authenticated.client();
      const info = await new BonusCard(client).info();
      return textResult(JSON.stringify(info, null, 2));
    },
  );

  server.registerTool(
    "get_payment_methods",
    {
      description:
        "List the payment methods yerevan-city.am currently accepts, optionally filtered by scenario (all orders, in-store offline, marketplace, tickets). Informational only — this server never takes payments; checkout and payment always stay with the user.",
      inputSchema: {
        scenario: z
          .enum(["all", "offline", "marketplace", "tickets"])
          .default("all"),
      },
    },
    async ({ scenario }) => {
      const client = await authenticated.client();
      const methods = await new StorePayments(client).list(scenario);
      return textResult(JSON.stringify(methods, null, 2));
    },
  );

  server.registerTool(
    "repeat_order",
    {
      description:
        "Refill the current cart with the items of one of the user's past orders — an online delivery order by its numeric orderId, or an in-store/pickup order by its offlineOrderId (RO-number) plus the createdOn date it was placed with. Adds every item through the same path as add_to_cart, then removes anything the API flags as missing so unusable items don't sit in the cart. Never places an order and never pays — building the cart is the whole job; report totalPrice/deliveryFee and any removedMissing ids to the user afterwards.",
      inputSchema: {
        orderId: z.number().int().optional(),
        offlineOrderId: z.string().optional(),
        createdOn: z
          .string()
          .optional()
          .describe("Creation date YYYY-MM-DD of the offline order"),
        addressId: z
          .number()
          .int()
          .optional()
          .describe(
            "Delivery address id from list_addresses, defaults to the account's default address",
          ),
      },
    },
    async ({ orderId, offlineOrderId, createdOn, addressId }) => {
      const client = await authenticated.client();
      const session = await authenticated.session();
      const result = await new RepeatOrder(client, session).run({
        orderId,
        offlineOrderId,
        createdOn,
        addressId,
      });
      return textResult(JSON.stringify(result, null, 2));
    },
  );

  server.registerTool(
    "list_saved_baskets",
    {
      description:
        "List the shopping baskets saved on the user's yerevan-city.am account (envelope-level information). Creating and loading saved baskets isn't exposed yet — their request shapes haven't been confirmed against real data.",
      inputSchema: {
        page: z.number().int().min(1).default(1),
      },
    },
    async ({ page }) => {
      const client = await authenticated.client();
      const result = await new SavedBaskets(client).page(page);
      return textResult(JSON.stringify(result, null, 2));
    },
  );

  return server;
}

function textResult(text: string) {
  return { content: [{ type: "text" as const, text }] };
}
