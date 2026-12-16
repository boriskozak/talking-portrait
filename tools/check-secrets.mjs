#!/usr/bin/env node
// Refuses a commit that contains anything shaped like a real key or token. Run by .githooks/pre-commit.
// (git config core.hooksPath .githooks turns the hook on in a clone.)
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
const PATTERNS = [
  [/sk-(proj-|live-)?[A-Za-z0-9_-]{20,}/, "an OpenAI key"],
  [/mgst_[A-Za-z0-9_-]{8,}/, "a Muse SDK token"],
  [/"secret"\s*:\s*"[A-Za-z0-9_-]{24,}"/, "a bridge secret"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "a private key"],
  [/DEVICE_TOKEN\s*=\s*["']?[A-Za-z0-9_-]{16,}/, "a device token"],
];
const files = process.argv.slice(2).length ? process.argv.slice(2)
  : execSync("git diff --cached --name-only --diff-filter=ACM", { encoding: "utf8" }).split("\n").filter(Boolean);
let bad = 0;
for (const f of files) {
  if (/\.(png|jpe?g|gif|webp|stl|bin|mp4|y4m|woff2?)$/i.test(f) || f.includes("vendor/")) continue;
  let text; try { text = readFileSync(f, "utf8"); } catch { continue; }
  for (const [re, what] of PATTERNS) if (re.test(text)) { console.error(`BLOCKED: ${f} looks like it contains ${what}.`); bad++; }
}
if (bad) { console.error("Secrets belong in Cloudflare (or on the bridge box), never in this repo."); process.exit(1); }
