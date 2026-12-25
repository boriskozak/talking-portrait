// Run: OPENAI_API_KEY=sk-... node server.mjs   then open http://localhost:8787
// Zero dependencies. Node 20+.
import http from "node:http";
import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { handleApi } from "./core.mjs";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "public");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".bin": "application/octet-stream", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".avif": "image/avif", ".ico": "image/x-icon", ".wasm": "application/wasm" };
const PORT = Number(process.env.PORT || 8787);
const DATA = join(fileURLToPath(new URL(".", import.meta.url)), "data");
const env = { ...process.env, STORE: {
  get: async () => readFile(join(DATA, "memory.json"), "utf8").catch(() => null),
  put: async (text) => { await mkdir(DATA, { recursive: true }); await copyFile(join(DATA, "memory.json"), join(DATA, "memory.prev.json")).catch(() => {}); await writeFile(join(DATA, "memory.json"), text); },
},
  TRANSCRIPTS: {
    put: async (key, text) => { await mkdir(join(DATA, "transcripts"), { recursive: true }); await writeFile(join(DATA, "transcripts", key.replace(/[^a-z0-9:._-]/gi, "_") + ".json"), text); },
    get: async (key) => readFile(join(DATA, "transcripts", key.replace(/[^a-z0-9:._-]/gi, "_") + ".json"), "utf8").catch(() => null),
    list: async (prefix) => { const { readdir } = await import("node:fs/promises"); return (await readdir(join(DATA, "transcripts")).catch(() => [])).map((f) => f.replace(/\.json$/, "")).filter((k) => k.startsWith(prefix)); },
  },
};

http.createServer(async (req, res) => {
  try {
    const chunks = []; for await (const c of req) chunks.push(c);
    const request = new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers: req.headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks) });
    const api = await handleApi(request, env);
    if (api) { res.writeHead(api.status, Object.fromEntries(api.headers)); return res.end(Buffer.from(await api.arrayBuffer())); }
    let p = normalize(decodeURIComponent(new URL(request.url).pathname)).replace(/^(\.\.[/\\])+/, "");
    if (p === "/" || p === "\\") p = "/index.html";
    const file = join(ROOT, p);
    if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    const data = await readFile(file);
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "cache-control": p.startsWith("/vendor/") ? "max-age=86400" : "no-cache" });
    res.end(data);
  } catch (e) {
    res.writeHead(e.code === "ENOENT" ? 404 : 500); res.end(e.code === "ENOENT" ? "not found" : String(e));
  }
}).listen(PORT, () => console.log(`Portrait running at http://localhost:${PORT}  (key ${process.env.OPENAI_API_KEY ? "set" : "MISSING"})`));
