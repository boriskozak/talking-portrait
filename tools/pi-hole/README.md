# Pi-hole on the Muse bridge Pi

Network-wide ad and tracker blocking, running on the same Pi Zero 2 W as the Muse bridge.

**How it works:** before any device loads anything, it asks a DNS server "what's the address for ads.example.com?". Point the
house at Pi-hole and it answers those questions. For the ~100,000 domains on its blocklists (ad networks, trackers, telemetry)
it answers "nowhere", so the ad never loads. Everything else it looks up normally. No app or extension on any device.

**What it won't do:** block ads that come from the same place as the content. YouTube serves ads from the same domains as the
videos, and the streamers' ad tiers stitch ads into the stream itself, so DNS can't tell them apart. It does block a lot of
smart-TV and app tracking, ads in free apps, and most website ads.

## Setup (about 20 minutes)

1. **Install** (on the Pi, over ssh): `curl -sSL https://install.pi-hole.net | bash`. Take the defaults: interface `wlan0`, any
   upstream DNS (Quad9 or Cloudflare), the default blocklist, query logging on.
2. **Make it share the Pi nicely:** `sudo bash ~/talking-portrait/tools/pi-hole/after-install.sh`. It moves Pi-hole's dashboard
   to port 8080 (Tailscale Funnel, the bridge's public address, uses 443), stops Tailscale from overriding the Pi's own DNS,
   checks that blocking works, and runs `muse-bridge-test --quick` to make sure the bridge is fine.
3. **Dashboard password:** `sudo pihole setpassword`, then open `http://<pi address>:8080/admin`.
4. **Fixed address for the Pi** (Google Home app): Wi-Fi > Devices > ruby-muse > reserve its IP.
5. **Point the house at it** (Google Home app): Wi-Fi > Network settings > Advanced networking > DNS > Custom, primary = the Pi's
   address. A public secondary (like 8.8.8.8) lets ads leak past Pi-hole; leave it out if the app allows.

**If the internet ever stops working for everyone,** the Pi is probably off. Set DNS back to Automatic in that same screen.

## Good to know

- **Google/Nest Wifi passes everyone's lookups through the router**, so the dashboard shows most traffic as coming from the router,
  not per device. To see (or set rules for) one device, like the kids' iPad, set its Wi-Fi DNS to the Pi's address by hand:
  Settings > Wi-Fi > (i) > Configure DNS > Manual.
- **Something broke** (a store's checkout, a link in an email)? Dashboard > Query Log, find the blocked domain, click Allow.
  Or turn blocking off for 5 minutes from the dashboard.
- It uses well under 100 MB of the Pi's 512 MB, alongside the bridge.
