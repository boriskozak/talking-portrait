# Muse bridge

Lets the portrait pass questions to your own Muse. "Lady Ruby, ask Muse what's on my calendar tomorrow."
She only does it for people listed in her settings, and only while she can see their face. Everyone else,
the kids included, gets a polite no.

```
tablet  ->  Cloudflare worker (/api/muse)  ->  this bridge on a Linux box at home  ->  Meta's Muse gadget service  ->  your Muse
```

Questions go to their own side chat (a fixed ID made from the portrait's name), so they stay out of your main Muse chat.

## What you need

- A Raspberry Pi Zero 2 W (or a 3B+, 4 or 5), its power supply, and a microSD card (16 GB or more).
- A Muse SDK token from gadgets.muse.ai (Account > SDK tokens).
- The Muse app on your phone, with Settings > Devices > Developer mode > Allow community devices on.
- A free Tailscale account (gives the bridge a private https address the worker can reach).
- On your computer (Mac or Windows): Node from nodejs.org (for `npx wrangler`), and a microSD card reader.

The Pi can live anywhere with power and Wi-Fi. Bluetooth is only used once, to pair it with your phone.

## Setup, about 30 minutes

1. **Flash the card (Mac or Windows).** Raspberry Pi Imager > device Raspberry Pi Zero 2 W > OS Raspberry Pi OS Lite
   (64-bit). Edit settings: hostname `ruby-muse`, a username and password, your Wi-Fi, and on the Services
   tab turn on SSH with password login. Write, put the card in the Pi, plug it in, wait 3 minutes.
2. **Run the setup (Pi, over SSH from your computer; on Windows use PowerShell, ssh is built in).**

   ```
   ssh YOURNAME@ruby-muse.local
   git clone --depth 1 https://github.com/boriskozak/talking-portrait && bash talking-portrait/tools/muse-bridge/pi-setup.sh
   ```

   It installs Tailscale (open the link it prints and sign in), then Meta's Muse kit (paste your SDK token
   when it asks; it stays hidden and stays on the Pi), then pairing: in the Muse app, Settings > Devices >
   Add Device, pick `MuseGadgetXXXXXX`, keep your phone near the Pi. Then it installs the bridge and shares
   it over Tailscale Funnel (the first time, Tailscale prints a link to turn Funnel on; open it).
3. **Send the address and secret to Cloudflare (your computer, in a new terminal or PowerShell window).** Nothing to copy by hand:

   ```
   npx wrangler login
   ssh YOURNAME@ruby-muse.local muse-bridge-config boris | npx wrangler secret put MUSE_BRIDGES --name talking-portrait
   ```

4. **Portrait.** In her settings, "Who may ask Muse": `Boris=boris` (the name she knows you by = the
   name in that command). Save.

If `ruby-muse.local` doesn't resolve (some Windows setups), use the Pi's IP address from your router's app instead.

**Something not working?** Run `muse-bridge-test` on the Pi. It checks each hop in order (Meta's gadget service, the bridge, the
Funnel address, then one short question to each Muse) and says which one is broken and what to try. `muse-bridge-test --quick`
skips the questions, so nothing shows up in anyone's Muse chat.

Running `pi-setup.sh` again is safe: finished steps skip themselves. `sudo musegadget pair` reopens pairing,
`sudo musegadget doctor` checks the Muse side, `systemctl status muse-bridge` checks the bridge.

Muse runs commands on the Pi as the account you set up. If that account can use sudo (the default on
Raspberry Pi OS), so can Muse. That's handy ("Muse, install Pi-hole on the Pi") and fine for a box that only
does this; make a separate account without sudo if you'd rather Muse couldn't.

## A second Muse on the same Pi (for example Hillary's)

One Pi can carry two gadgets, one per Muse. Yours stays as it is; on the Pi:

```
sudo bash talking-portrait/tools/muse-bridge/add-gadget.sh hillary
```

It runs a second copy of Meta's gadget service with its own folder, identity and socket (Meta's software reads
both from `MUSEGADGET_STATE_DIR` and `MUSEGADGET_SOCKET`), adds a `/hillary/ask` door to the bridge with its own
secret, and opens pairing: Hillary picks the new MuseGadget in the Muse app on her phone. It reuses your maker SDK
token; `add-gadget.sh hillary --token` asks for a different one. Then resend both entries from your computer:

```
ssh YOURNAME@ruby-muse.local muse-bridge-config | npx wrangler secret put MUSE_BRIDGES --name talking-portrait
```

and set "Who may ask Muse" to `Hillary=hillary, Boris=boris`. The order is the priority: if both voices match a
question equally, the one listed first gets it. Meta documents one gadget per machine, so this is unofficial; it
was tested with two of Meta's real gadget services and their test Muse, each secret opening only its own door.

## Voice unlock (optional)

With Muse on, she can also know an allowed person by voice when nobody she recognizes is in view, so Hillary can
ask from the kitchen. Face OR voice, never both: a face she recognizes always decides (so a child standing in front
of her can't be overruled by a voice), and only when no recognized face is in view does the voice decide.

Set up: settings > type the name she knows the person by > Record voice > they read the card out loud for 25
seconds. Record a second time from across the room for better recognition there (she keeps up to 3 recordings).
The voiceprint is a list of 512 numbers kept with her other memories; the recording itself is never kept or sent.

It runs on the tablet: a 30 MB CAM++ speaker model (VoxCeleb, Apache 2.0) on ONNX Runtime Web, served from her own
Cloudflare and cached after the first use. Measured on LibriSpeech speakers through Chrome's microphone processing:
the enrolled speaker scored 0.60 to 0.80 on 2.5-second questions, other speakers 0.18 or lower; she accepts at 0.45.
In a simulated noisy, echoey room it turned away about 1 in 10 genuine questions and let in nobody else.
A recording of the person's voice would probably fool it, just as a photo might fool the face check.

## Safety

- Secrets live only on the box (`/etc/muse-bridge/secret`, readable by the gadget account only) and in
  Cloudflare's encrypted secrets. `tools/check-secrets.mjs` blocks commits that contain anything token-shaped.
- The bridge listens only on 127.0.0.1; Funnel is the only way in, and every request needs the secret.
  At most 6 questions a minute. It never logs questions or answers.
- Face recognition is a convenience lock, not a vault: a good photo of you might fool it. Don't connect a
  Muse that can do things you'd mind a houseguest triggering.
- To switch it off: delete `MUSE_BRIDGES` in Cloudflare. She stops offering it on the next conversation.
  New secret: `sudo bash setup.sh --new-secret`, then rerun step 3.
