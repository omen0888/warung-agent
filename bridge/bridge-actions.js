// Actions shared with other agent websites through the action bridge.
// Only the public catalog read is shared, to every caller origin: it
// returns exactly what the public page shows. Negotiation, cart and
// checkout stay on this site's own page, where the visitor confirms.
import { App } from "../script.js";

class BridgeActions {
  static registerActions(actions) {
    actions.register({
      name: "get_store_state",
      description: "Read the public WarungAgent catalog (ids, rupiah prices, stock, sizes) and store facts. Changes nothing. Call before answering about products or prices. Cart and negotiation are not shared; they happen on the WarungAgent page.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => {
        const s = App.page.getState();
        return { store: s.store, currency: s.currency, catalog: s.catalog,
                 negotiation: s.negotiation, facts: s.facts };
      },
    });
  }
}

export const registerActions = BridgeActions.registerActions;
