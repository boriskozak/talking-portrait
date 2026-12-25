// Cloudflare Worker entry. Static files come from ./public (see wrangler.toml).
import { handleApi } from "./core.mjs";
export default {
  async fetch(request, env) {
    const kv = env.MEMORY;
    const e = { ...env, STORE: kv ? { get: () => kv.get("memory"), put: (text) => kv.put("memory", text) } : null,
      TRANSCRIPTS: kv ? {
        put: (key, text) => kv.put(key, text, { expirationTtl: 30 * 86400 }),       // gone after 30 days
        get: (key) => kv.get(key),
        list: async (prefix) => { const keys = []; let cursor; do { const r = await kv.list({ prefix, cursor }); keys.push(...r.keys.map((k) => k.name)); cursor = r.list_complete ? null : r.cursor; } while (cursor); return keys; },
      } : null };
    const api = await handleApi(request, e);
    return api || env.ASSETS.fetch(request);
  },
};
