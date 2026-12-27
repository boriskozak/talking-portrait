#!/usr/bin/env bash
# Sets up the Muse bridge on the Linux box that already runs Meta's Muse gadget service.
#   sudo bash setup.sh            install or update the bridge and share it over Tailscale Funnel
#   sudo bash setup.sh --new-secret   also replace the secret (then update Cloudflare too)
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run with sudo: sudo bash setup.sh"; exit 1; }
WHO="${SUDO_USER:-}"; [ -n "$WHO" ] && [ "$WHO" != root ] || { echo "Run it with sudo from the account the Muse gadget runs commands as."; exit 1; }
HERE="$(cd "$(dirname "$0")" && pwd)"
[ -S /run/musegadget/musegadget.sock ] || echo "Note: the Muse gadget service isn't running yet. Install and pair it first (see README)."
install -d -m 755 /opt/muse-bridge && install -m 755 "$HERE/muse_bridge.py" /opt/muse-bridge/muse_bridge.py
install -m 755 "$HERE/muse-bridge-config" /usr/local/bin/muse-bridge-config
install -m 755 "$HERE/muse-bridge-test" /usr/local/bin/muse-bridge-test
install -d -m 750 -o "$WHO" /etc/muse-bridge
if [ "${1:-}" = "--new-secret" ] || [ ! -s /etc/muse-bridge/secret ]; then
  sudo -u "$WHO" env MUSE_BRIDGE_SECRET_FILE=/etc/muse-bridge/secret python3 /opt/muse-bridge/muse_bridge.py --new-secret >/dev/null
fi
sed "s/__USER__/$WHO/" "$HERE/muse-bridge.service" > /etc/systemd/system/muse-bridge.service
systemctl daemon-reload && systemctl enable --now muse-bridge && systemctl restart muse-bridge
sleep 1; curl -fsS http://127.0.0.1:8790/health >/dev/null && echo "Bridge is running."
command -v tailscale >/dev/null && tailscale status >/dev/null 2>&1 || {
  echo "Tailscale isn't set up. Install it (curl -fsSL https://tailscale.com/install.sh | sh), run 'sudo tailscale up', then run this again."; exit 1; }
# The first time, Tailscale may print a link to turn Funnel on for your tailnet and wait until you do.
tailscale funnel --bg 8790 && echo "Shared over Tailscale Funnel."
HOST="$(tailscale status --json | python3 -c 'import json,sys; print(json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))')"
echo
echo "Bridge address: https://$HOST"
echo "Send it to Cloudflare from your computer (nothing to copy by hand):"
echo "  ssh $(hostname).local muse-bridge-config boris | npx wrangler secret put MUSE_BRIDGES --name talking-portrait"
echo "(Or print the value here with: muse-bridge-config boris)"
