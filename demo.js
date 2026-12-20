// Zero-key demo of the same agent network. The official assistant below
// runs the published network with the visitor's own LLM key (BYOK). This
// panel runs the identical workflow deterministically, with no key and no
// network call, so judges and shoppers can see the agents negotiate,
// fill the real cart and check out. Every step calls the same App.page
// methods the agent actions wrap, and the trace shows agent-to-agent
// delegation exactly as the network definition declares it.
import { App } from "./script.js";

const rp = (n) => `Rp${n.toLocaleString("id-ID")}`;

export function runDemoScenario(log) {
  const say = (who, text) => log.push({ who, text });
  // 1. Front agent delegates catalog lookup.
  say("warung_assistant", "Pembeli mau 3 jaket parka, minta Rp240.000/pcs. katalog_agent, cek stok dan harga.");
  const state = App.page.getState();
  const parka = state.catalog.find((i) => i.id === "jaket-parka");
  say("katalog_agent", `${parka.name}: ${rp(parka.priceIdr)}/pcs, stok ${parka.stock}, size ${parka.sizes.join("/")}.`);
  // 2. Negotiation agent makes the offer; site mandate arbitrates.
  say("warung_assistant", "nego_agent, ajukan tawaran pembeli ke mandat penjual.");
  let offer = App.page.makeOffer("jaket-parka", 3, 240000);
  say("nego_agent", `Tawaran ${rp(240000)} x3 → ${offer.verdict}. ${offer.message}`);
  if (offer.verdict !== "accepted") {
    const counter = offer.counterUnitPriceIdr;
    say("nego_agent", `Saya terima counter penjual dan ajukan ${rp(counter)}/pcs.`);
    offer = App.page.makeOffer("jaket-parka", 3, counter);
    say("nego_agent", `Tawaran ${rp(counter)} x3 → ${offer.verdict}. ${offer.message}`);
  }
  // 3. Checkout agent fills the real cart at the agreed price.
  say("warung_assistant", "checkout_agent, masukkan ke keranjang dengan harga deal.");
  const added = App.page.addAgreedToCart("jaket-parka", 3, offer.agreedUnitPriceIdr);
  say("checkout_agent", added.ok
    ? `Keranjang terisi. Total ${rp(added.cartTotalIdr)} (versi ${added.version}).`
    : `Ditolak situs: ${added.reason}`);
  say("warung_assistant", "Deal selesai tanpa API key. Untuk checkout, pembeli konfirmasi nama lalu pesanan demo dibuat — tombol di bawah, atau lewat asisten BYOK.");
  return { offer, cartTotalIdr: added.cartTotalIdr, version: added.version };
}

if (typeof document !== "undefined") {
  const btn = document.querySelector("#demo-run");
  const trace = document.querySelector("#demo-trace");
  btn?.addEventListener("click", () => {
    const log = [];
    runDemoScenario(log);
    trace.textContent = log.map((l) => `🤖 ${l.who}: ${l.text}`).join("\n");
  });
  const orderBtn = document.querySelector("#demo-order");
  orderBtn?.addEventListener("click", () => {
    const name = document.querySelector("#demo-name")?.value?.trim() || "Pembeli Demo";
    const s = App.page.getState();
    if (!confirm(`Buat pesanan demo total ${rp(s.cartTotalIdr)} atas nama ${name}? Tidak ada pembayaran.`)) return;
    const r = App.page.placeDemoOrder({ customerName: name, expectedVersion: s.version });
    trace.textContent += `\n🧾 checkout_agent: ${r.ok ? `Pesanan ${r.orderId} tercatat, total ${rp(r.totalIdr)}. ${r.status}.` : r.reason}`;
  });
}
