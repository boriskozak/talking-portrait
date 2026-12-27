# Talking portrait

A Galaxy Tab A8 in a shadow-box frame. A real painting that sees you, knows your face, talks, remembers, and changes over time.

Meet Lady Ruby: our black dog Ruby, painted as an 1840s dowager. She hangs on the wall, notices when you walk in, follows you with her eyes, learns your face and name, and talks back in the voice of an elderly Victorian grande dame. She remembers what you tell her and slowly develops opinions of her own.

<p align="center"><img src="docs/talking.gif" width="300" alt="Lady Ruby talking"></p>

With sound (26 seconds):

https://github.com/user-attachments/assets/3173a940-23fe-437d-8123-3d0a6dc99c91

### Assemble the printed frame

[Open the interactive 3D assembly guide](https://lady-ruby-assembly-boris.bkozak.chatgpt.site). Rotate the actual parts, play eight assembly steps, inspect joints and keep a local checklist. [Print files and written instructions](frame/README.md). The same guide is served at `/assembly.html` by this app.

### Expressions and glances

Painted face frames layer over the portrait for blinks, mouth shapes, glances and moods. She picks a mood to suit what she is saying, then drifts back to neutral.

![Expressions](docs/expressions.jpg)

### Ten outfits

Switch her outfit from settings and she knows what she is wearing today. The face frames work across all of them, because the head is identical in every painting.

![Outfits](docs/outfits.jpg)

### Settings

Press and hold anywhere on the tablet (or press S on a laptop). Pick her outfit and voice, run a silent demo of every animation, see who she knows and read her diary.

<p align="center"><img src="docs/settings.jpg" width="420" alt="Settings panel"></p>

## Face frames (lip sync, glances, expressions)

A character can have painted face frames: the same painting with only part of the face changed. They are packed
into one texture with `tools/make_face_atlas.py` and layer over every outfit, because the head is identical in all of them.

    python3 tools/make_face_atlas.py neutral.png public/characters/ruby/face \
      blink=blink.png mouth-slight=... mouth-wide=... mouth-round=... mouth-ee=... \
      look-left=... look-right=... look-up=... amused=... surprised=... skeptical=... stern=... sleepy=...

Any subset works. Missing frames fall back to warping the painting. Mouth shapes are picked from her voice as she
speaks (loud and open for "ah", low and round for "oo", bright and wide for "ee"), tuned on recordings of her real voice.

## Adding a character

Make a folder `public/characters/<name>/` with:

- `portrait.jpg`: the painting, 1200 x 1920, facing forward, eyes open, mouth closed.
- `eyes-closed.jpg` and `mouth-open.jpg` (optional): the exact same painting with the eyes shut, and mid-word. With these, blinks and talking crossfade between real paintings instead of being faked.
- `character.json`:

      { "name": "Lord Pemberton", "pronoun": "he", "wakeNames": ["pemberton", "lord pemberton"],
        "persona": "Who he is, in a paragraph.", "image": "portrait.jpg",
        "eyesClosed": "eyes-closed.jpg", "mouthOpen": "mouth-open.jpg", "rig": null }

Then type the folder name into settings under "Who is in the frame", save, and mark the face if it's an animal: settings > **Mark the face**, then tap six points (each eye's two corners, then the two corners of the mouth). Human faces are found automatically.

You can also switch portraits by voice: "Lady Ruby, can you change to George?" She finishes her sentence, reloads as him, and he introduces himself.

## What to buy

| Part | Price | Notes |
| --- | --- | --- |
| Galaxy Tab A8 10.5 (SM-X200), used | about $100 | 1920 x 1200 screen, 5 MP front camera, Google Play, can cap charging at 85% |
| Bluetooth speakerphone (EMEET M0 Plus class) | about $60 to $70 | For hearing you across the room. Skip it at first and see how the tablet's own mic does. |
| Fully Kiosk Browser Plus license | price not checked | Lets a web page keep the camera and mic and stay on screen forever |
| Frame: 11x14 shadow box, or print one | about $36, or filament | See The frame below |
| Right-angle USB-C cable | price not checked | Keeps the plug flat behind the frame |
| Clip-on wide-angle phone lens | about $7 | Lets her see the whole room |

Use Bluetooth for the speakerphone, so the USB-C port stays free for power.

## Try it tonight on your PC (no tablet needed)

    OPENAI_API_KEY=sk-... node server.mjs

Open http://localhost:8787 in Chrome, touch the painting, allow camera and mic. Walk up and say hello. Tell her your name when she asks. For settings: press S, click the gear that appears top-right when you move the mouse, or right-click. On the tablet, press and hold anywhere for a second. Turn on "Show what she hears and says" in settings to watch what she hears and says.

## Put it on the tablet

1. Host it somewhere with https, because browsers only give camera and mic to secure pages. The included Cloudflare Worker does it for free:
   `npx wrangler secret put OPENAI_API_KEY`, `npx wrangler secret put DEVICE_TOKEN`, `npx wrangler deploy`.
2. On the tablet, install Fully Kiosk Browser from Google Play. Set the start URL to your Worker address. Turn on webcam access, microphone access, keep screen on, autoplay audio, and kiosk mode. Lock rotation to portrait.
3. Open settings in the portrait (press and hold anywhere for a second) and type the same device token.
4. Pair the speakerphone over Bluetooth if you bought one.

## How she works

- **Eyes:** face finding and recognition run on the tablet. No picture leaves it. Faces and memories live in the tablet's browser storage, with a backup on your server (see Memory).
- **Ears and voice:** OpenAI Realtime. The server hands the tablet a short-lived key per conversation, so your real key never sits on the tablet.
- **Volume:** a slider in settings, from full down to a whisper, because the frame covers the tablet's volume buttons. In Fully Kiosk it sets the tablet's own volume; below 30% it also turns her down in software. You can also just ask her to speak up or quiet down.
- **Looking things up:** scores, headlines, prices and anything else current go through a web search on the server. She already knows the time, the date and the weather outside, so she answers those straight away.
- **Mute:** tap the two dots, bottom right. The camera caps cover the lens.
- **Room:** she dozes and dims when the room is dark. Quiet hours (settings) stop her greeting faces at night; her name or a tap still wake her.

### Waking her up

- **Walk up.** She greets anyone she sees, and greets them again if they come back after being away for 30 seconds or more. Not for 3 minutes after someone says goodbye.
- **Tap the painting.**
- **Say her name**, from anywhere in the room: "Lady Ruby", "your ladyship" or just "Lady" (set the names in settings, or `wakeNames` in the character). You can say it in one breath: "Lady Ruby, what's the weather?" works without a pause.

How the name works: the tablet keeps the last few seconds of microphone audio in memory and watches the loudness. When someone talks, it opens a listening session and sends short clips to OpenAI's transcriber every couple of seconds, looking for her name. The red dot means audio is leaving the device. Switch to "face or tap only" if you don't want that.

Two things the name check deliberately ignores: plain "Ruby" in a sentence ("did anyone feed Ruby?"), so talking about the real dog doesn't wake her, and text where the transcriber seems to have made up a list of her names on a silent clip (logged as `ignored (transcriber echo)`).

### Hanging up

She ends the conversation when someone says goodbye ("bye", "good night", "that's all"), 12 seconds after the last person walks off, after 30 seconds of nobody talking to the person in front of her, or on a tap mid-conversation. Background chatter doesn't keep her on the line.

### Faces

- She learns a face from about 6 looks over a couple of seconds and keeps up to 18 per person, so every "learn my face" or correction ("I'm not Cleo, I'm Lila") makes her better at that person.
- Tell her ages and a few words about people ("Cleo is 8, I'm a 40-year-old man"). She uses the camera's rough age guess to never mix up a child and an adult.
- When two people look too alike to call (sisters), she asks "Lila, is that you?" instead of guessing.
- Names one letter apart with the same first letter (Lyla and Lila) are treated as the same person.
- Only a grown-up in front of her can make her forget someone, and she asks "are you sure?" first.

## Memory

- **Facts:** she saves facts about each person as you talk, and notes about herself, and gets all of it back at the start of every conversation.
- **Diary:** after each conversation she writes a one or two sentence entry (who, when, what about) and saves any facts she missed while talking.
- **Dates:** every fact and diary page reaches her with its age, so she can say "last week you told me".
- **Nightly tidy:** once a night after 3 am she merges duplicate facts, folds diary pages older than 30 days into a summary, and rewrites a short description of who she has become. The previous state is kept for one step of undo.
- **Backup:** changes are copied to your server at most every 10 minutes (`data/memory.json` with Node, a KV namespace on Cloudflare, see wrangler.toml). A wiped tablet restores itself on first load. The backup includes face samples. Every device running the app (the frame, your phone) shares the one backup, so the last one to save wins.
- Settings shows her diary and character description, with buttons for "Tidy memory now" and "Restore from backup".

## The Muse upgrade (optional)

"Lady Ruby, ask Squireel what's on my calendar tomorrow." She passes the question to that person's own Muse through a small bridge on a Raspberry Pi at home, and answers in her own voice.

```
frame  ->  Cloudflare worker (/api/muse)  ->  bridge on the Pi (Tailscale Funnel)  ->  Meta's gadget service  ->  that person's Muse
```

- **Who may ask:** only people listed under "Who may ask Muse" in settings, as `Name she knows them by=bridge name` (for example `Hillary=hillary`). The first listed wins a tie. Everyone else, the kids included, gets a polite no.
- **How she knows it's them:** their face. Optionally their voice too, so they can ask from across the room (settings > Record voice). Face OR voice, never both: a face she recognizes always decides.
- **What she calls it:** settings > "What she calls the Muse" (ours is Squireel). The **Muse upgrade on** switch turns the whole thing off without touching the Pi, and she stops offering it on the next conversation.
- **One Pi, more than one Muse:** each person's Muse is its own gadget on the same Pi.
- **Setup and troubleshooting:** [`tools/muse-bridge/README.md`](tools/muse-bridge/README.md). On the Pi, `muse-bridge-test` checks every hop and names the one that's broken.

## Which model she uses

- **Voice:** OpenAI `gpt-realtime-2.1` when "Sharper answers" is on (the default; about 6 to 7 times the cost), otherwise `gpt-realtime-2.1-mini`. If OpenAI refuses the bigger model, she falls back to the mini on her own, and the log says so.
- **Her voice:** each portrait picks its own from settings, with a "Hear it" preview. The preview uses a different voice engine than live conversations, so the real thing sounds a little different. If a voice isn't available for live conversations, she uses cedar.
- **Transcription** (her name, and the log): `gpt-4o-mini-transcribe`, English only.
- **Diary, facts and the nightly tidy:** a text model, OpenAI `gpt-6-luna` unless you set one of your own (below).
- **Web lookups:** OpenAI's web search, with a fallback to its search models.

### Running her on Muse models instead (pipeline mode)

This is a different thing from the Muse upgrade above: it swaps OpenAI out as her brain. Set the Brain in settings to "pipeline", or `BRAIN` on the server. She then transcribes, thinks with any OpenAI-compatible text model, and speaks. That's about a second or two slower per reply, and only a tap interrupts her. To use Meta's models, set on the server:

    LLM_BASE_URL=https://api.meta.ai/v1      # check this against your Meta dashboard
    LLM_API_KEY=your Meta Model API key
    LLM_MODEL=the exact Muse model id from your dashboard
    STT_MODEL=muse-voice-transcribe-1.0       # ears on Muse too
    BRAIN=pipeline                            # whole conversations on Muse

Her voice in pipeline mode is the tablet's built-in voice (free, plainer) unless you set `TTS_MODEL` to a cloud voice. The diary and tidy use the same text model in either mode.

## Running cost

Mini voice model: $10 per million audio tokens in, $20 out, roughly 1 to 3 cents per minute of conversation. Sharper answers costs several times that. The daily cap in settings (60 minutes of conversation) keeps the worst case predictable. Time spent only listening for her name doesn't count against it. Check OpenAI's pricing page for current numbers.

Cloudflare's free plan is enough, but watch one limit: **1,000 storage writes a day**. She uses them for the memory backup (at most every 10 minutes), one transcript per conversation, and the live log, which only writes while someone has the log page open. Go over and Cloudflare blocks writes until midnight UTC: she keeps working, but backups, transcripts and the log pause.

## Debugging

- **Which version is she running?** Settings shows it on the status line (for example `v39`), and it's the first line of her log. She updates herself within about 10 minutes of a push (see Deploys); **Reload app** in settings gets it right now.
- **On the frame:** "Show what she hears and says" prints her log over the painting. "Show what she sees" adds the camera with face boxes.
- **From your phone or laptop:** `/logs.html` shows the same log live, from any device running the app. Enter the device token once (the Paste button helps). Lines start arriving within about 30 seconds of opening it and are kept for 2 days.
- **Transcripts:** `/transcripts.html` shows every conversation from the last 1 to 30 days, with failed tool calls in red. Needs the device token. Not readable on the tablet itself, so the kids can't read Squireel's answers.
- **Test web lookup** in settings checks the search on its own.
- **The simulator** runs the real app in headless Chrome against a fake OpenAI and recorded rooms (quiet, across the room, a noisy party, the TV, a tap while connecting): `python3 tools/sim/run.py`. See [`tools/sim/README.md`](tools/sim/README.md).

What the log lines mean:

| Line | Meaning |
| --- | --- |
| `listening for her name` | someone talked, so she opened a listening session |
| `heard (pre-roll): ...` | a short clip from the tape, checked for her name |
| `ignored (transcriber echo): ...` | the transcriber made something up on a quiet clip, skipped |
| `heard: ...` / `said: ...` | a turn in a conversation |
| `tool: name {...} -> result` | something she did: looked up, learned a face, changed volume |
| `face: Boris 0.31 / Cleo 0.58 age ~40 -> Boris` | her two closest matches (lower is closer, she needs under 0.54 and a clear lead), the camera's age guess, and who she decided it is |
| `recognized mid-conversation: ...` | she placed someone after the conversation had started |
| `hanging up: ...` / `conversation ended: ...` | why the call ended |
| `Muse failed: ...` | the Muse upgrade couldn't get an answer, and why. Run `muse-bridge-test` on the Pi next |
| `new version found, will reload when she is free` | an update is waiting for a quiet moment |

## The frame

Two ways to do it:

- **Store-bought:** an 11x14 shadow box with a mat. Leave the glass out (she needs touch, and glass muffles her voice and mic), cut a small hole in the mat over the front camera, and drill a notch in the back for a right-angle USB-C cable. The charger stays at the outlet.
- **Print it yourself:** the [gilded leaf frame](frame/README.md) uses four gold ornament rails, two lightweight carriers, two snap-in backs and 16 solid press-fit keys. Print details on the P1S with a 0.2 mm nozzle, gold carriers with 0.6 mm, and plain-PLA backs on the K1C with 0.4 mm (or P1S with 0.6 mm). The frame folder includes source, STLs, native Bambu projects, K1C instructions and assembly illustrations.

![Latest frame assembly](frame/previews/Ruby-Assembly-Steps.jpg)

Parts have been printed during the build; complete tablet fit and loaded wall retention still need checking. See the current [assembly, finishing and unmeasured-fit notes](frame/README.md).

## Not tested yet

- Whether a Bluetooth speakerphone's mic reaches the page in Fully Kiosk.
- Real-world numbers for voice unlock across a room, and for two people's Muses on one Pi with real Muse accounts (one Muse is running for real; the two-gadget setup has only run against Meta's test Muse).
- Loaded wall retention of the printed frame; see the frame documentation for remaining checks.

## Deploys

The Cloudflare worker `talking-portrait` is connected to this repo. Every push to `main` builds and deploys automatically (`npx wrangler deploy`). The tablet checks for a new version every 5 minutes and reloads itself once nobody is talking to her or standing in front of her, so updates reach the wall within about 10 minutes (longer when someone's always in front of her; **Reload app** in settings doesn't wait). Secrets (`OPENAI_API_KEY`, `DEVICE_TOKEN`, `MUSE_BRIDGES`) live only in Cloudflare and never go in this repo. More than one agent works on this code, so pull before you change anything.
