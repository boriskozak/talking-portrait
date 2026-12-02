// Cloudflare Worker entry. Static files come from ./public (see wrangler.toml).
import { handleApi } from "./core.mjs";
export default {
  async fetch(request, env) {
    const e = { ...env, STORE: env.MEMORY ? { get: () => env.MEMORY.get("memory"), put: (text) => env.MEMORY.put("memory", text) } : null };
    const api = await handleApi(request, e);
    return api || env.ASSETS.fetch(request);
  },
};
