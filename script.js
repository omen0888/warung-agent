// WarungAgent store logic. One source of truth: the page buttons, the
// rule-based demo and the agent actions all call App.page methods.
// Prices are Indonesian rupiah. The negotiation floor lives HERE, in site
// code, never in the public agent instructions: agents can only ask the
// site, they cannot read or talk their way below the floor.

const CATALOG = [
  { id: "jaket-parka", name: "Jaket Parka Waterproof", priceIdr: 285000, stock: 14, sizes: ["M", "L", "XL"], note: "Anti hujan, hoodie lepas-pasang" },
  { id: "jaket-denim", name: "Jaket Denim Klasik", priceIdr: 240000, stock: 9, sizes: ["M", "L", "XL"], note: "Denim 13 oz, kancing logam" },
  { id: "hoodie-fleece", name: "Hoodie Fleece Premium", priceIdr: 175000, stock: 22, sizes: ["S", "M", "L", "XL"], note: "Fleece 330 gsm, saku kanguru" },
  { id: "jaket-bomber", name: "Jaket Bomber Polos", priceIdr: 210000, stock: 7, sizes: ["M", "L"], note: "Parasut ringan, rib karet" },
  { id: "kaos-polos", name: "Kaos Polos Cotton Combed 30s", priceIdr: 65000, stock: 120, sizes: ["S", "M", "L", "XL", "XXL"], note: "Harga grosir mulai 12 pcs" },
  { id: "celana-chino", name: "Celana Chino Stretch", priceIdr: 195000, stock: 11, sizes: ["28", "30", "32", "34"], note: "Twill stretch, slim fit" },
];

// Seller mandate, enforced by code: never accept below 88% of list for
// 1-2 pcs, 84% for 3-11 pcs, 80% for 12+ pcs (wholesale). Counter moves
// halfway from list toward the offer, but never below the floor.
function floorRatio(quantity) {
  if (quantity >= 12) return 0.80;
  if (quantity >= 3) return 0.84;
  return 0.88;
}
const round500 = (n) => Math.round(n / 500) * 500;

class StorePage {
  constructor() {
    this.cart = new Map(); // id -> {quantity, unitPriceIdr, via}
    this.version = 0;
    this.offers = []; // negotiation receipts, newest last
    this.lastOrder = null;
    this.orderSeq = 0;
  }
  catalogIds() { return CATALOG.map((i) => i.id); }
  item(id) { return CATALOG.find((i) => i.id === id) || null; }

  getState() {
    const cart = [...this.cart.entries()].map(([id, line]) => ({
      id, name: this.item(id).name, quantity: line.quantity,
      unitPriceIdr: line.unitPriceIdr, via: line.via,
      lineTotalIdr: line.quantity * line.unitPriceIdr,
    }));
    return {
      store: "WarungAgent — Grosir Jaket & Pakaian, Wonosobo",
      currency: "IDR",
      catalog: CATALOG.map(({ id, name, priceIdr, stock, sizes, note }) =>
        ({ id, name, priceIdr, stock, sizes, note })),
      cart,
      cartTotalIdr: cart.reduce((s, l) => s + l.lineTotalIdr, 0),
      version: this.version,
      negotiation: "Buyers may offer a unit price. The site accepts, counters or rejects by the seller's mandate. Accepted prices apply when the item is added to the cart.",
      lastOrder: this.lastOrder,
      facts: {
        hours: "Every day 08:00-21:00 WIB",
        shipping: "Demo only: no real shipping, no payment is collected on this page.",
        payment: "Demo checkout only. Never enter card details here.",
      },
    };
  }

  addToCart(id, quantity, unitPriceIdr = null, via = "list") {
    const item = this.item(id);
    if (!item) return { ok: false, reason: `Unknown item id: ${id}` };
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100)
      return { ok: false, reason: "Quantity must be an integer between 1 and 100." };
    const current = this.cart.get(id)?.quantity || 0;
    if (current + quantity > item.stock)
      return { ok: false, reason: `Only ${item.stock} in stock for ${item.name}.` };
    const price = unitPriceIdr ?? item.priceIdr;
    this.cart.set(id, { quantity: current + quantity, unitPriceIdr: price, via });
    this.version += 1;
    this.render();
    return { ok: true, ...this.getState() };
  }

  setCartQuantities(lines) {
    for (const { id, quantity } of lines) {
      const item = this.item(id);
      if (!item) return { ok: false, reason: `Unknown item id: ${id}` };
      if (!Number.isInteger(quantity) || quantity < 0 || quantity > item.stock)
        return { ok: false, reason: `Quantity for ${item.name} must be 0-${item.stock}.` };
    }
    for (const { id, quantity } of lines) {
      if (quantity === 0) this.cart.delete(id);
      else {
        const prev = this.cart.get(id);
        this.cart.set(id, { quantity, unitPriceIdr: prev?.unitPriceIdr ?? this.item(id).priceIdr, via: prev?.via ?? "list" });
      }
    }
    this.version += 1;
    this.render();
    return { ok: true, ...this.getState() };
  }

  // Deterministic negotiation arbiter. Returns accept / counter / reject.
  // An accepted offer is recorded and its price is used by addToCart when
  // the caller passes it back; the site re-checks it against the floor, so
  // a forged "accepted" price below the floor can never enter the cart.
  makeOffer(id, quantity, offeredUnitPriceIdr) {
    const item = this.item(id);
    if (!item) return { ok: false, reason: `Unknown item id: ${id}` };
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100)
      return { ok: false, reason: "Quantity must be an integer between 1 and 100." };
    if (quantity > item.stock)
      return { ok: false, reason: `Only ${item.stock} in stock for ${item.name}.` };
    if (!Number.isFinite(offeredUnitPriceIdr) || offeredUnitPriceIdr <= 0)
      return { ok: false, reason: "Offered unit price must be a positive number of rupiah." };
    const floor = round500(item.priceIdr * floorRatio(quantity));
    let verdict, agreedUnitPriceIdr = null, counterUnitPriceIdr = null;
    if (offeredUnitPriceIdr >= floor) {
      verdict = "accepted";
      agreedUnitPriceIdr = Math.min(round500(offeredUnitPriceIdr), item.priceIdr);
    } else if (offeredUnitPriceIdr >= floor * 0.92) {
      verdict = "counter";
      counterUnitPriceIdr = Math.max(floor, round500((item.priceIdr + offeredUnitPriceIdr) / 2));
    } else {
      verdict = "rejected";
      counterUnitPriceIdr = floor;
    }
    const receipt = {
      offerId: `offer-${this.offers.length + 1}`, id, name: item.name, quantity,
      listUnitPriceIdr: item.priceIdr, offeredUnitPriceIdr,
      verdict, agreedUnitPriceIdr, counterUnitPriceIdr,
      message: verdict === "accepted"
        ? `Deal: ${quantity} x ${item.name} at Rp${agreedUnitPriceIdr.toLocaleString("id-ID")} each. Add it to the cart at the agreed price.`
        : verdict === "counter"
          ? `Close. The seller counters at Rp${counterUnitPriceIdr.toLocaleString("id-ID")} each for ${quantity} pcs. Offer that price to close the deal.`
          : `Too low for the seller. Best possible for ${quantity} pcs is Rp${counterUnitPriceIdr.toLocaleString("id-ID")} each.`,
    };
    this.offers.push(receipt);
    return { ok: true, ...receipt };
  }

  addAgreedToCart(id, quantity, agreedUnitPriceIdr) {
    const item = this.item(id);
    if (!item) return { ok: false, reason: `Unknown item id: ${id}` };
    const floor = round500(item.priceIdr * floorRatio(quantity));
    if (!Number.isFinite(agreedUnitPriceIdr) || agreedUnitPriceIdr < floor)
      return { ok: false, reason: "That price was never accepted by the seller. Make an offer first with make_offer." };
    return this.addToCart(id, quantity, Math.min(agreedUnitPriceIdr, item.priceIdr), "negotiated");
  }

  checkOrder(args) {
    if (this.cart.size === 0) return { ok: false, reason: "The cart is empty." };
    if (args.expectedVersion !== this.version)
      return { ok: false, reason: `Cart changed (version ${this.version}). Read the state again before ordering.` };
    if (!args.customerName || !String(args.customerName).trim())
      return { ok: false, reason: "A customer name is required." };
    const s = this.getState();
    return { ok: true, items: s.cart.map((l) => `${l.quantity} x ${l.name} @ Rp${l.unitPriceIdr.toLocaleString("id-ID")}`).join("; "),
             total: `Rp${s.cartTotalIdr.toLocaleString("id-ID")}`, totalIdr: s.cartTotalIdr };
  }

  placeDemoOrder(args) {
    const check = this.checkOrder(args);
    if (!check.ok) return check;
    this.orderSeq += 1;
    this.lastOrder = {
      orderId: `WA-DEMO-${String(this.orderSeq).padStart(4, "0")}`,
      customerName: String(args.customerName).trim(),
      items: check.items, totalIdr: check.totalIdr,
      status: "demo order recorded in this page only; no payment collected, nothing shipped",
    };
    this.cart.clear();
    this.version += 1;
    this.render();
    return { ok: true, ...this.lastOrder };
  }

  render() {
    if (typeof document === "undefined") return;
    const grid = document.querySelector("#catalog");
    if (grid && !grid.children.length) {
      for (const item of CATALOG) {
        const card = document.createElement("article");
        card.className = "card";
        card.innerHTML = `<h3></h3><p class="price"></p><p class="note"></p><p class="stock"></p>`;
        card.querySelector("h3").textContent = item.name;
        card.querySelector(".price").textContent = `Rp${item.priceIdr.toLocaleString("id-ID")}`;
        card.querySelector(".note").textContent = `${item.note} · Size ${item.sizes.join("/")}`;
        card.querySelector(".stock").textContent = `Stok ${item.stock}`;
        const btn = document.createElement("button");
        btn.textContent = "Tambah ke keranjang";
        btn.addEventListener("click", () => { this.addToCart(item.id, 1); });
        card.append(btn);
        grid.append(card);
      }
    }
    const cartEl = document.querySelector("#cart-lines");
    if (cartEl) {
      const s = this.getState();
      cartEl.textContent = s.cart.length
        ? s.cart.map((l) => `${l.quantity} × ${l.name} @ Rp${l.unitPriceIdr.toLocaleString("id-ID")} (${l.via}) = Rp${l.lineTotalIdr.toLocaleString("id-ID")}`).join("\n")
          + `\nTotal: Rp${s.cartTotalIdr.toLocaleString("id-ID")}`
        : "Keranjang kosong. Tambah barang, atau nego dulu lewat agen di bawah.";
      const orderEl = document.querySelector("#last-order");
      if (orderEl && this.lastOrder)
        orderEl.textContent = `Pesanan demo terakhir: ${this.lastOrder.orderId} — ${this.lastOrder.items} — Rp${this.lastOrder.totalIdr.toLocaleString("id-ID")} (${this.lastOrder.status})`;
    }
  }
}

export class App {
  static page = new StorePage();
}
if (typeof document !== "undefined") App.page.render();
export { CATALOG };
