#!/usr/bin/env bash
# Run once after Pi-hole's own installer, on the same Pi as the Muse bridge:
#   sudo bash ~/talking-portrait/tools/pi-hole/after-install.sh
# It keeps Pi-hole out of the bridge's way and tells you what to set on the router.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run it with sudo."; exit 1; }
command -v pihole-FTL >/dev/null || { echo "Pi-hole isn't installed yet. Run: curl -sSL https://install.pi-hole.net | bash"; exit 1; }

# 1. Pi-hole's dashboard off ports 80/443. Tailscale Funnel (the bridge's public address) uses 443 on this Pi.
pihole-FTL --config webserver.port '8080o,[::]:8080o' >/dev/null
echo "Dashboard moved to port 8080 (no HTTPS), so it can't collide with the Muse bridge's Funnel on 443."

# 2. Let Pi-hole be this Pi's own DNS, instead of Tailscale's.
if command -v tailscale >/dev/null; then tailscale set --accept-dns=false && echo "Tailscale no longer overrides this Pi's DNS."; fi

systemctl restart pihole-FTL; sleep 3

# 3. Check that blocking works and the bridge is still fine.
IP="$(hostname -I | awk '{print $1}')"
if dig +short @127.0.0.1 doubleclick.net | grep -qE '^0\.0\.0\.0$|^$'; then echo "Blocking works: doubleclick.net comes back as nothing."; else echo "WARNING: doubleclick.net still resolves. Check the dashboard's Adlists page."; fi
if dig +short @127.0.0.1 github.com | grep -qE '^[0-9]'; then echo "Normal sites resolve: github.com works."; else echo "WARNING: github.com didn't resolve. Check Settings > DNS upstreams in the dashboard."; fi
command -v muse-bridge-test >/dev/null && sudo -u "${SUDO_USER:-root}" muse-bridge-test --quick || true

cat <<MSG

Dashboard: http://$IP:8080/admin   (set its password with: sudo pihole setpassword)

Last two steps, in the Google Home app:
  1. Give this Pi a fixed address: Wi-Fi > Devices > ruby-muse > reserve IP (so it stays $IP).
  2. Point the house at it: Wi-Fi > Network settings > Advanced networking > DNS > Custom,
     primary $IP. Leave secondary empty if it lets you; a public secondary lets ads leak past Pi-hole.

If the internet ever stops working for everyone: set DNS back to Automatic in that same screen.
MSG
