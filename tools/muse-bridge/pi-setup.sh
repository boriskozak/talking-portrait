#!/usr/bin/env bash
# One-shot setup for a fresh Raspberry Pi (Zero 2 W or better) running Raspberry Pi OS Lite.
# Run it over SSH as your normal account, not root:
#
#   git clone --depth 1 -b muse-bridge https://github.com/boriskozak/talking-portrait && bash talking-portrait/tools/muse-bridge/pi-setup.sh
#
# Safe to run again: each step skips itself if it's already done.
# It never asks you to type a secret into this script. Meta's installer asks for the Muse SDK token itself,
# with hidden input, and keeps it in a root-only file on the Pi.
set -euo pipefail

# Meta's kit, pinned to the commit the bridge was tested against. Override with MUSE_SDK_REF=main if you
# want their latest.
MUSE_SDK_REF="${MUSE_SDK_REF:-a1e2b4d55bc36787b2a6742215442906615e0fdf}"
HERE="$(cd "$(dirname "$0")" && pwd)"
say() { printf '\n\033[1m== %s\033[0m\n' "$*"; }
die() { printf '\n\033[31m%s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" != 0 ] || die "Run this as your normal account (no sudo). It asks for sudo when it needs it."
command -v apt-get >/dev/null || die "This script is for Raspberry Pi OS or Debian. See README.md for other systems."
[ "$(uname -m)" != armv6l ] || die "This looks like an original Pi Zero W. Use the Zero 2 W, or follow Meta's README by hand."

say "1/4  System packages"
sudo apt-get update -qq
sudo apt-get install -y -qq git curl python3 bluez >/dev/null
echo "OK"

say "2/4  Tailscale (gives the bridge a private https address)"
if ! command -v tailscale >/dev/null; then
  curl -fsSL https://tailscale.com/install.sh | sh
fi
if ! tailscale status >/dev/null 2>&1; then
  echo "Open the link below on your Mac or phone and sign in to Tailscale:"
  sudo tailscale up
fi
echo "Tailscale is up as $(tailscale status --json | python3 -c 'import json,sys; print(json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))')"

say "3/4  Meta's Muse gadget kit"
if [ -S /run/musegadget/musegadget.sock ] && systemctl is-active --quiet musegadget; then
  echo "Already installed and running. (To pair again: sudo musegadget pair)"
else
  work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
  curl -fsSL "https://raw.githubusercontent.com/facebookincubator/muse-gadget-sdk/$MUSE_SDK_REF/linux/install.sh" -o "$work/install.sh"
  echo "Meta's installer is next. When it asks for your SDK token, paste it (it won't show as you paste)."
  echo "Then follow its pairing steps in the Muse app on your phone. Keep the phone near the Pi."
  bash "$work/install.sh" --from "git+https://github.com/facebookincubator/muse-gadget-sdk@$MUSE_SDK_REF#subdirectory=linux"
  for _ in $(seq 1 30); do [ -S /run/musegadget/musegadget.sock ] && break; sleep 2; done
  [ -S /run/musegadget/musegadget.sock ] || die "The Muse gadget service didn't start. Run: sudo musegadget doctor"
fi

say "4/4  Lady Ruby's bridge"
sudo bash "$HERE/setup.sh"

cat <<EOF

All done on the Pi. Two things left:
  1. Finish pairing in the Muse app if you haven't (pairing stays open for 10 minutes; 'sudo musegadget pair' reopens it).
  2. On your computer, send the bridge's address and secret to Cloudflare without copying anything by hand:
       ssh $(hostname).local muse-bridge-config boris | npx wrangler secret put MUSE_BRIDGES --name talking-portrait
EOF
