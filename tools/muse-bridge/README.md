# Muse bridge

Lets the portrait pass questions to your own Muse. "Lady Ruby, ask Muse what's on my calendar tomorrow."
She only does it for people listed in her settings, and only while she can see their face. Everyone else,
the kids included, gets a polite no.

```
tablet  ->  Cloudflare worker (/api/muse)  ->  this bridge on a Linux box at home  ->  Meta's Muse gadget service  ->  your Muse
```

Questions go to a side chat called `lady-ruby`, so they stay out of your main Muse chat.

## What you need

- A Linux computer with Bluetooth that stays on at home, like a Raspberry Pi (a Zero 2 W is enough).
- A Muse SDK token from gadgets.muse.ai (Account > SDK tokens).
- The Muse app on your phone.
- A free Tailscale account (gives the bridge a private https address the worker can reach).

## Setup, about 20 minutes

1. **Muse gadget.** On the box, install Meta's Linux kit and pair it with your phone, following
   `linux/README.md` in facebookincubator/muse-gadget-sdk. Paste your SDK token into the install
   command over SSH; it stays on the box.
2. **Tailscale.** `curl -fsSL https://tailscale.com/install.sh | sh`, then `sudo tailscale up` and sign in.
   Turn on Funnel for your tailnet when it asks.
3. **Bridge.** Copy this folder to the box, then from the account the Muse gadget runs as:
   `sudo bash setup.sh`. It installs the bridge as a service, shares it over Funnel, and prints one line.
4. **Cloudflare.** Worker `talking-portrait` > Settings > Variables and secrets > Add > type Secret,
   name `MUSE_BRIDGES`, value: the line `setup.sh` printed. Deploy.
5. **Portrait.** In her settings, "Who may ask Muse": `Boris=boris` (the name she knows you by = the
   name in that line). Save.

Adding Hillary later: a second box (or a second gadget pairing) for her Muse, run `setup.sh` there, and
merge its entry into the same `MUSE_BRIDGES` value: `{"boris": {...}, "hillary": {...}}`. Then set
`Boris=boris, Hillary=hillary` in her settings.

## Safety

- Secrets live only on the box (`/etc/muse-bridge/secret`, readable by the gadget account only) and in
  Cloudflare's encrypted secrets. `tools/check-secrets.mjs` blocks commits that contain anything token-shaped.
- The bridge listens only on 127.0.0.1; Funnel is the only way in, and every request needs the secret.
  At most 6 questions a minute. It never logs questions or answers.
- Face recognition is a convenience lock, not a vault: a good photo of you might fool it. Don't connect a
  Muse that can do things you'd mind a houseguest triggering.
- To switch it off: delete `MUSE_BRIDGES` in Cloudflare. She stops offering it on the next conversation.
  New secret: `sudo bash setup.sh --new-secret`, then update Cloudflare.
