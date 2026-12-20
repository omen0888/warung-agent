# WarungAgent — Open Agentic Website

An Indonesian small shop (UMKM) you can **bargain with through agents**.
Built for the Open Agentic Web Challenge (Cognizant AI Lab, MIT NANDA,
Mozilla Otari, AWS), conforming to the Worldwide Agentic Web MVP
Profile 0.3.

## What it does

Four agents run in the visitor's browser:

- `warung_assistant` (front agent) — talks to the visitor, delegates.
- `katalog_agent` — reads the live catalog, stock, sizes, cart.
- `nego_agent` — negotiates a buyer-offered price. The seller's mandate
  (floor price by quantity tier) lives in **site code, not in the public
  agent instructions**, so no prompt can talk the price below the floor.
  The site deterministically accepts, counters or rejects, and re-checks
  any "agreed" price before it enters the cart.
- `checkout_agent` — fills the visible cart and places a demo order
  after the visitor confirms in a dialog. No payment is collected.

Two ways to try it:

1. **Zero-key demo** on the page: one click runs the same workflow
   deterministically with a visible agent-to-agent trace. No API key,
   no network call.
2. **BYOK assistant**: the published network runs with the visitor's own
   LLM key (Otari/OpenRouter/other OpenAI-compatible). The shop pays
   nothing for inference; the key stays in the visitor's browser.

Other agent websites can call this network at `<site>/warung_agent`:
they read `agent-manifest.json`, load `warung_agent.network.json`, and
get the public catalog read shared through `bridge/bridge-actions.js`.
Negotiation and checkout stay on this page, where the visitor confirms.

## Files

| File | Role |
| --- | --- |
| `index.html`, `styles.css` | Store page, zero-key demo, assistant mount |
| `script.js` | Store logic + seller mandate (`App.page`) |
| `demo.js` | Deterministic zero-key agent trace |
| `site-actions.js` | `website_*` actions for the agents |
| `site.js` | Mounts the runtime, confirmation dialog |
| `warung_agent.hocon` | Network source of truth |
| `warung_agent.network.json` | Published resolved network (generated) |
| `agent-network.json` | Byte-identical alias of the network file |
| `agent-manifest.json`, `links.json` | Discovery + peer policy |
| `runtime.js` → `runtime/` | Browser runtime (nsDeploy, Apache-2.0, unchanged) |
| `bridge/` | Shared catalog read for caller sites |
| `vercel.json` | CORS headers for public JSON on Vercel |

## Run locally

```shell
node <agentic-web>/skills/agentify-website/scripts/serve_site.mjs . --host 127.0.0.1 --port 8091
# or any static server; the skill server adds CORS on public files
node --test "tests/warung.test.mjs"
node <agentic-web>/skills/agentify-website/scripts/build_network.mjs warung_agent.hocon --manifest agent-manifest.json --check
node <agentic-web>/conformance/check_site.mjs http://127.0.0.1:8091/ --local-site --scripted-only
```

After editing `warung_agent.hocon` or `agent-manifest.json`, rebuild
(drop `--check`) and re-copy `warung_agent.network.json` to
`agent-network.json`. Never hand-edit generated files.

## License

Site code and network: MIT (see `LICENSE`). `runtime/` is the nsDeploy
browser runtime under Apache-2.0 (`runtime/LICENSE.txt`), copied
unchanged from the Open Agentic Web agentify-website skill.
