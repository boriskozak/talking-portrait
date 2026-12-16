#!/usr/bin/env bash
# Sets up the Muse bridge on the Linux box that already runs Meta's Muse gadget service.
#   sudo bash setup.sh            install or update, and print what to paste into Cloudflare
#   sudo bash setup.sh --new-secret   also replace the secret (then update Cloudflare too)
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run with sudo: sudo bash setup.sh"; exit 1; }
WHO="${SUDO_USER:-}"; [ -n "$WHO" ] && [ "$WHO" != root ] || { echo "Run it with sudo from the account the Muse gadget runs commands as."; exit 1; }
HERE="$(cd "$(dirname "$0")" && pwd)"
[ -S /run/musegadget/musegadget.sock ] || echo "Note: the Muse gadget service isn't running yet. Install and pair it first (see README)."
install -d -m 755 /opt/muse-bridge && install -m 755 "$HERE/muse_bridge.py" /opt/muse-bridge/muse_bridge.py
install -d -m 750 -o "$WHO" /etc/muse-bridge
if [ "${1:-}" = "--new-secret" ] || [ ! -s /etc/muse-bridge/secret ]; then
  sudo -u "$WHO" env MUSE_BRIDGE_SECRET_FILE=/etc/muse-bridge/secret python3 /opt/muse-bridge/muse_bridge.py --new-secret >/dev/null
fi
sed "s/__USER__/$WHO/" "$HERE/muse-bridge.service" > /etc/systemd/system/muse-bridge.service
systemctl daemon-reload && systemctl enable --now muse-bridge && systemctl restart muse-bridge
sleep 1; curl -fsS http://127.0.0.1:8790/health >/dev/null && echo "Bridge is running."
if command -v tailscale >/dev/null; then
  tailscale funnel --bg 8790 >/dev/null && echo "Shared over Tailscale Funnel."
  HOST="$(tailscale status --json | python3 -c 'import json,sys; print(json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))')"
else
  echo "Tailscale isn't installed. Install it (curl -fsSL https://tailscale.com/install.sh | sh), run 'sudo tailscale up', then run this again."; exit 1
fi
SECRET="$(cat /etc/muse-bridge/secret)"
echo
echo "Paste this as the value of the Cloudflare secret MUSE_BRIDGES (replace 'boris' with whoever this Muse belongs to):"
echo
echo "{\"boris\":{\"url\":\"https://$HOST\",\"secret\":\"$SECRET\"}}"
echo
