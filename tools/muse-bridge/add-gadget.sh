#!/usr/bin/env bash
# Adds a second Muse gadget on this Pi, for someone else's Muse (for example Hillary's), next to the first one.
#   sudo bash add-gadget.sh hillary            # reuses the maker's SDK token the first gadget was set up with
#   sudo bash add-gadget.sh hillary --token    # asks for a different SDK token instead (hidden input)
# Then that person pairs it from their phone in the Muse app, and you resend MUSE_BRIDGES to Cloudflare.
#
# How: Meta's gadget service reads where it keeps its state and its socket from MUSEGADGET_STATE_DIR and
# MUSEGADGET_SOCKET, so a second copy of its systemd unit with its own folder gets its own identity, pairing and
# socket. Meta documents one gadget per machine; this is the same software run twice, not a supported setup.
set -euo pipefail
NAME="${1:-}"; [[ "$NAME" =~ ^[a-z0-9_-]{1,32}$ ]] || { echo "Usage: sudo bash add-gadget.sh NAME   (short lowercase, like hillary)"; exit 1; }
[ "$(id -u)" = 0 ] || { echo "Run with sudo: sudo bash add-gadget.sh $NAME"; exit 1; }
WHO="${SUDO_USER:-}"; [ -n "$WHO" ] && [ "$WHO" != root ] || { echo "Run it with sudo from the account the bridge runs as."; exit 1; }
BASE=/etc/systemd/system/musegadget.service
[ -f "$BASE" ] || { echo "Set up the first gadget first (pi-setup.sh)."; exit 1; }
HERE="$(cd "$(dirname "$0")" && pwd)"
STATE="/var/lib/musegadget-$NAME" SOCK="/run/musegadget-$NAME/musegadget.sock" UNIT="/etc/systemd/system/musegadget-$NAME.service"

# 1. Its own folder, marked as the gadget software's own (so unpairing may clean it), with the SDK token.
install -d -m 700 "$STATE"; touch "$STATE/.musegadget-state"; chmod 600 "$STATE/.musegadget-state"
if [ "${2:-}" = "--token" ]; then
  read -r -s -p "SDK token for $NAME (mgst_..., hidden): " TOKEN </dev/tty; echo
  [[ "$TOKEN" =~ ^mgst_[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$ ]] || { echo "That doesn't look like an SDK token."; exit 1; }
  (umask 077; printf '%s\n' "$TOKEN" > "$STATE/sdk_token"); unset TOKEN
elif [ ! -s "$STATE/sdk_token" ]; then
  [ -s /var/lib/musegadget/sdk_token ] || { echo "No SDK token on the first gadget to reuse. Run with --token."; exit 1; }
  install -m 600 /var/lib/musegadget/sdk_token "$STATE/sdk_token"
fi

# 2. Its own copy of the service, pointed at that folder and its own socket.
python3 - "$BASE" "$UNIT" "$NAME" "$STATE" "$SOCK" <<'PY'
import re, sys
base, unit, name, state, sock = sys.argv[1:]
text = open(base).read()
text = re.sub(r"(?m)^Description=(.*)$", rf"Description=\1 ({name})", text, count=1)
text = re.sub(r"(?m)^RuntimeDirectory=.*$", f"RuntimeDirectory=musegadget-{name}", text)
text = re.sub(r"(?m)^StateDirectory=.*$", f"StateDirectory=musegadget-{name}", text)
text = re.sub(r"(?m)^\[Service\]$", f"[Service]\nEnvironment=MUSEGADGET_STATE_DIR={state}\nEnvironment=MUSEGADGET_SOCKET={sock}", text, count=1)
assert f"MUSEGADGET_STATE_DIR={state}" in text and "ExecStart=" in text
open(unit, "w").write(text)
PY
# Proxy settings or other drop-ins of the first gadget apply to the second too.
if [ -d /etc/systemd/system/musegadget.service.d ]; then
  rm -rf "/etc/systemd/system/musegadget-$NAME.service.d"; cp -a /etc/systemd/system/musegadget.service.d "/etc/systemd/system/musegadget-$NAME.service.d"
fi
systemctl daemon-reload && systemctl enable --now "musegadget-$NAME"
for _ in $(seq 1 30); do [ -S "$SOCK" ] && break; sleep 1; done
[ -S "$SOCK" ] || { echo "The second gadget service didn't start. Check: journalctl -u musegadget-$NAME"; exit 1; }
echo "Second gadget running as musegadget-$NAME."

# 3. The bridge learns the new route and secret: /$NAME/ask.
install -m 755 "$HERE/muse_bridge.py" /opt/muse-bridge/muse_bridge.py && install -m 755 "$HERE/muse-bridge-config" /usr/local/bin/muse-bridge-config
sudo -u "$WHO" env MUSE_BRIDGE_SECRET_FILE=/etc/muse-bridge/secret python3 /opt/muse-bridge/muse_bridge.py --add-gadget "$NAME"
systemctl restart muse-bridge

# 4. Pairing, with the other person's phone (the first gadget keeps working meanwhile).
echo
echo "Now pair it: on $NAME's phone, Muse app > Settings > Devices > Add Device, and pick the new MuseGadget."
env MUSEGADGET_STATE_DIR="$STATE" MUSEGADGET_SOCKET="$SOCK" /opt/musegadget/venv/bin/musegadget pair
echo
echo "Then send both entries to Cloudflare from your computer:"
echo "  ssh $(hostname).local muse-bridge-config | npx wrangler secret put MUSE_BRIDGES --name talking-portrait"
echo "and in the portrait's settings, add $NAME to 'Who may ask Muse' (for example: Boris=boris, Hillary=$NAME)."
