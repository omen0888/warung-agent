// Public runtime entry point. The browser runtime itself lives in
// runtime/ (nsDeploy browser runtime, Apache-2.0, copied unchanged from
// the Open Agentic Web agentify-website skill). This file re-exports its
// boot function so other pages can load one stable URL: /runtime.js
export { boot } from "./runtime/index.js";
