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

### On Windows

- **`ruby-muse.local` not found:** Windows often can't look up `.local` names. Run `ping -4 ruby-muse.local` (that sometimes works when ssh doesn't) or find the Pi in your router's app, and use its IP address everywhere instead: `ssh YOURNAME@192.168.x.x`.
- **"Connection refused" on ssh:** the Pi is up but SSH isn't. Wait 2 minutes after the first boot (it restarts once). Still refused: put the card back in the PC and, in PowerShell, `New-Item E:\ssh -ItemType File` (your card's `bootfs` drive letter), then boot the Pi again.
- **"running scripts is disabled" for `npx`:** use `npx.cmd` instead of `npx` in PowerShell.
- **"Not logged in" from wrangler inside the pipe:** run `npx.cmd wrangler login` on its own first. It can't open the browser sign-in in the middle of a pipe.
- **Run the wrangler step on the PC, not on the Pi.** The Pi has no `npx`. The `ssh ... muse-bridge-config` at the start of that command is what fetches the details from the Pi.
- **If the first Muse you set up isn't yours,** name it in step 3: `muse-bridge-config hillary`, and in the portrait use `Hillary=hillary`.

**Something not working?** Run `muse-bridge-test` on the Pi. It checks each hop in order (Meta's gadget service, the bridge, the
Funnel address, then one short question to each Muse) and says which one is broken and what to try. `muse-bridge-test --quick`
skips the questions, so nothing shows up in anyone's Muse chat.

## Troubleshooting

Start with `muse-bridge-test` on the Pi. It checks, in order, that Meta's gadget service is running and which Muse it's linked to, that the bridge answers, that the Funnel address answers from the internet, and then asks each Muse one short question the same way the portrait does. It names the first broken hop and what to try. `muse-bridge-test --quick` skips the questions.

| What you see | What it means | What to do |
| --- | --- | --- |
| She says "let me ask Squireel", then can't reach it; the log says `Muse failed: ...` | the frame and Cloudflare are fine, something past them isn't | `muse-bridge-test` on the Pi |
| `bad secret` | Cloudflare's copy of the secret doesn't match the Pi | rerun step 3 from the PC |
| `the Muse gadget service is not reachable` | Meta's service on the Pi is down | `sudo systemctl restart musegadget`, then `journalctl -u musegadget -n 40 --no-pager` |
| `could not follow Muse's replies (HTTP 400)` | the side-chat ID was rejected. Real Muse wants a UUID; older versions of this bridge used the name `lady-ruby`, which only Meta's test Muse accepts | `git pull` in `talking-portrait`, then `sudo bash talking-portrait/tools/muse-bridge/setup.sh` |
| Paired, doctor says OK, but questions still fail | the gadget service started before pairing finished | `sudo systemctl restart musegadget muse-bridge`; the journal should then say `registered with the Muse` and `the Muse is called ...` |
| She says she can't ask Muse for that person | she didn't recognize them, or they aren't in "Who may ask Muse" | check the `face:` lines in her log; have them say "learn my face" |

To test Meta's side without the bridge at all: `musegadget send-user-msg --session-id 8e8dcdc7-c87e-5ee2-b085-9b976d7c16b0 --wait 60 "Say hello in five words."` (that's the portrait's own side chat).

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
