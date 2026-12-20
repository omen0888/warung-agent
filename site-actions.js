// Registers WarungAgent operations with the agent runtime. Only names in
// agent-manifest.json actions.agentTools become website_* model tools.
import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getStoreState());
    actions.register(SiteActions.makeOffer());
    actions.register(SiteActions.addToCart());
    actions.register(SiteActions.addAgreedToCart());
    actions.register(SiteActions.setCartQuantities());
    actions.register(SiteActions.placeDemoOrder());
  }

  static getStoreState() {
    return {
      name: "get_store_state",
      description: "Read the live catalog (ids, rupiah prices, stock, sizes), the visible cart with its version, and store facts. Call before answering about products, prices or the cart, and again in each turn that needs it: the visitor can also use the page.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static makeOffer() {
    return {
      name: "make_offer",
      description: "Negotiate: offer a unit price in rupiah for a quantity of one item. The seller's mandate in site code accepts, counters or rejects deterministically; agents cannot go below the seller floor. Returns the verdict and, when accepted, the agreed unit price to pass to website_add_agreed_to_cart. Call only when the visitor names a price or asks for a discount, with an id from website_get_store_state.",
      effect: "write",
      inputSchema: {
        type: "object", additionalProperties: false,
        required: ["id", "quantity", "offeredUnitPriceIdr"],
        properties: {
          id: { type: "string", enum: App.page.catalogIds(), description: "Item id from website_get_store_state." },
          quantity: { type: "integer", minimum: 1, maximum: 100 },
          offeredUnitPriceIdr: { type: "number", minimum: 1000, description: "Offered price per piece, in rupiah." },
        },
      },
      execute: (args) => App.page.makeOffer(args.id, args.quantity, args.offeredUnitPriceIdr),
    };
  }

  static addToCart() {
    return {
      name: "add_to_cart",
      description: "Add a quantity of one item to the visible cart at list price, keeping existing items. Use website_add_agreed_to_cart instead when a negotiated price was accepted. Does not place an order.",
      effect: "write",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["id", "quantity"],
        properties: {
          id: { type: "string", enum: App.page.catalogIds() },
          quantity: { type: "integer", minimum: 1, maximum: 100 },
        },
      },
      execute: (args) => App.page.addToCart(args.id, args.quantity),
    };
  }

  static addAgreedToCart() {
    return {
      name: "add_agreed_to_cart",
      description: "Add an item at a unit price the seller accepted in website_make_offer (agreedUnitPriceIdr). The site re-checks the price against the seller mandate and refuses prices that were never accepted. Does not place an order.",
      effect: "write",
      inputSchema: {
        type: "object", additionalProperties: false,
        required: ["id", "quantity", "agreedUnitPriceIdr"],
        properties: {
          id: { type: "string", enum: App.page.catalogIds() },
          quantity: { type: "integer", minimum: 1, maximum: 100 },
          agreedUnitPriceIdr: { type: "number", minimum: 1000 },
        },
      },
      execute: (args) => App.page.addAgreedToCart(args.id, args.quantity, args.agreedUnitPriceIdr),
    };
  }

  static setCartQuantities() {
    return {
      name: "set_cart_quantities",
      description: "Set exact cart quantities (0 removes a line). Prices already agreed stay on their lines.",
      effect: "write",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["lines"],
        properties: {
          lines: {
            type: "array", minItems: 1, maxItems: 20,
            items: {
              type: "object", additionalProperties: false, required: ["id", "quantity"],
              properties: {
                id: { type: "string", enum: App.page.catalogIds() },
                quantity: { type: "integer", minimum: 0, maximum: 100 },
              },
            },
          },
        },
      },
      execute: (args) => App.page.setCartQuantities(args.lines),
    };
  }

  static placeDemoOrder() {
    return {
      name: "place_demo_order",
      description: "Place the demo order for the current cart. First ask for the customer's name. In the turn you call it, first call website_get_store_state and use its current version as expectedVersion. The browser asks the visitor to confirm. No payment is collected and nothing is shipped; the receipt says so.",
      effect: "irreversible",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["customerName", "expectedVersion"],
        properties: {
          customerName: { type: "string", minLength: 1, maxLength: 80 },
          expectedVersion: { type: "integer", minimum: 0 },
        },
      },
      execute: (args) => App.page.placeDemoOrder(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
