import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { App } from "../script.js";
import { runDemoScenario } from "../demo.js";
import { AgentNetwork, validateNetwork } from "../runtime/kernel.js";
import { ActionRegistry } from "../runtime/actions.js";
import { registerActions } from "../site-actions.js";

test("negotiation: counter then accept, floor enforced", () => {
  const p = App.page;
  const low = p.makeOffer("jaket-parka", 3, 150000);
  assert.equal(low.verdict, "rejected");
  const mid = p.makeOffer("jaket-parka", 3, 240000);
  assert.ok(["counter", "accepted"].includes(mid.verdict), mid.verdict);
  if (mid.verdict === "counter") {
    const deal = p.makeOffer("jaket-parka", 3, mid.counterUnitPriceIdr);
    assert.equal(deal.verdict, "accepted");
    assert.ok(deal.agreedUnitPriceIdr >= 285000 * 0.84 - 500);
  }
  // forged below-floor price can never enter the cart
  const forged = p.addAgreedToCart("jaket-parka", 3, 100000);
  assert.equal(forged.ok, false);
});

test("zero-key demo fills cart at negotiated price and orders", () => {
  const log = [];
  const r = runDemoScenario(log);
  assert.ok(log.length >= 5);
  assert.equal(r.offer.verdict, "accepted");
  assert.equal(r.cartTotalIdr, 3 * r.offer.agreedUnitPriceIdr);
  const s = App.page.getState();
  const stale = App.page.placeDemoOrder({ customerName: "Darus", expectedVersion: s.version - 1 });
  assert.equal(stale.ok, false);
  const order = App.page.placeDemoOrder({ customerName: "Darus", expectedVersion: s.version });
  assert.equal(order.ok, true);
  assert.match(order.orderId, /^WA-DEMO-/);
  assert.equal(App.page.getState().cart.length, 0);
});

test("published network validates and manifest matches", async () => {
  const net = JSON.parse(await readFile(new URL("../warung_agent.network.json", import.meta.url), "utf8"));
  const alias = JSON.parse(await readFile(new URL("../agent-network.json", import.meta.url), "utf8"));
  assert.deepEqual(alias, net);
  const manifest = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));
  assert.equal(manifest.networks[0].name, "warung_agent");
  assert.equal(manifest.networks[0].front_man, "warung_assistant");
  const names = net.tools.map((t) => t.name);
  for (const a of ["warung_assistant", "katalog_agent", "nego_agent", "checkout_agent"])
    assert.ok(names.includes(a), a);
  const network = new AgentNetwork(net, "warung_agent");
  assert.ok(network);
  if (typeof validateNetwork === "function") {
    const v = validateNetwork(network);
    assert.ok(v === true || v?.ok !== false, JSON.stringify(v));
  }
  // every manifest action is registered by site-actions
  const definitions = [];
  registerActions({ register: definitions.push.bind(definitions) });
  // also prove the real registry accepts every definition under a scope
  const reg = new ActionRegistry();
  for (const d of definitions) reg.register({ base: "http://localhost:8080", network: "warung_agent" }, d);
  const registered = definitions.map((d) => d.name);
  for (const a of manifest.actions.agentTools)
    assert.ok(registered.includes(a), `action ${a} in ${registered}`);
});
