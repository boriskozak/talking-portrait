# Talking portrait

A Galaxy Tab A8 in a shadow-box frame. A real painting that sees you, knows your face, talks, remembers, and changes over time.

Meet Lady Ruby: our black dog Ruby, painted as an 1840s dowager. She hangs on the wall, notices when you walk in, follows you with her eyes, learns your face and name, and talks back in the voice of an elderly Victorian grande dame. She remembers what you tell her and slowly develops opinions of her own.

<p align="center"><img src="docs/talking.gif" width="300" alt="Lady Ruby talking"></p>

With sound (26 seconds):

https://github.com/user-attachments/assets/3173a940-23fe-437d-8123-3d0a6dc99c91

### Assemble the printed frame

[Open the interactive 3D assembly guide](https://lady-ruby-assembly-boris.bkozak.chatgpt.site) — rotate the actual parts, play eight assembly steps, inspect joints and keep a local checklist. [Print files and written instructions](frame/README.md). The same guide is served at `/assembly.html` by this app.

### Expressions and glances

Painted face frames layer over the portrait for blinks, mouth shapes, glances and moods. She picks a mood to suit what she is saying, then drifts back to neutral.

![Expressions](docs/expressions.jpg)

### Ten outfits

Switch her outfit from settings and she knows what she is wearing today. The face frames work across all of them, because the head is identical in every painting.

![Outfits](docs/outfits.jpg)

### Settings

Press and hold anywhere on the tablet (or press S on a laptop). Pick her outfit and voice, run a silent demo of every animation, see who she knows and read her diary.

<p align="center"><img src="docs/settings.jpg" width="420" alt="Settings panel"></p>

## What changed in v2

- **A real painting that moves.** The cartoon drawn in code is gone. Any portrait image now blinks, follows you with its eyes, opens its mouth when it talks, raises its brows, smiles, breathes and turns its head slightly. All of it runs on the tablet's graphics chip.
- **Character packs.** Each character is a folder under `public/characters/`. Swap who is in the frame from settings.
- **Mark the face.** Human faces are found automatically. For animals (or a bad guess), press and hold anywhere for settings (on a laptop: the gear in the top-right, right-click, or S), tap **Mark the face**, and tap six points: each eye's two corners, then the two corners of the mouth. Saved on the tablet.
- **Fixed:** the "Touch the painting to wake her" screen never actually went away, so it covered the portrait and every tap restarted the app.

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

Then type the folder name into settings under "Who is in the frame", save, and mark the face if it's an animal.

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

Open http://localhost:8787 in Chrome, touch the painting, allow camera and mic. Walk up and say hello. Tell her your name when she asks. For settings: press S, click the gear that appears top-right when you move the mouse, or right-click. On the tablet, press and hold anywhere for a second. Turn on "Show what she hears and says" to watch the transcript.

## Put it on the tablet

1. Host it somewhere with https, because browsers only give camera and mic to secure pages. The included Cloudflare Worker does it for free:
   `npx wrangler secret put OPENAI_API_KEY`, `npx wrangler secret put DEVICE_TOKEN`, `npx wrangler deploy`.
2. On the tablet, install Fully Kiosk Browser from Google Play. Set the start URL to your Worker address. Turn on webcam access, microphone access, keep screen on, autoplay audio, and kiosk mode. Lock rotation to portrait.
3. Open settings in the portrait (press and hold anywhere for a second) and type the same device token.
4. Pair the speakerphone over Bluetooth if you bought one.

## How she works

- **Eyes:** face finding and recognition run on the tablet. No picture leaves it. Faces and memories live in the tablet's browser storage. Export them from settings.
- **Ears and voice:** OpenAI Realtime (`gpt-realtime-2.1-mini`). The server hands the tablet a short-lived key per conversation, so your real key never sits on the tablet.
- **Waking:** a face in front of her, a tap, or her name from across the room. For the name, the tablet watches loudness locally. When it hears speech it opens a short listening window and reads the transcript for her name ("Lady Ruby" or "your ladyship"; set the names to listen for in settings). That means nearby speech does go to OpenAI for transcription while that window is open. Switch to "face or tap only" in settings if you do not want that. The red dot means audio is leaving the device.
- **Memory:** she saves facts about each person as you talk, and notes about herself, and gets all of it back at the start of every conversation.
- **Room:** she dozes and dims when the room is dark and mentions outdoor weather. There is no room temperature sensor.
- **Mute:** tap the two dots, bottom right. The camera caps cover the lens.

## Memory

- **Diary:** after each conversation she writes a one or two sentence entry (who, when, what about) and saves any facts she missed while talking.
- **Dates:** every fact and diary page reaches her with its age, so she can say "last week you told me".
- **Nightly tidy:** once a night after 3 am she merges duplicate facts, folds diary pages older than 30 days into a summary, and rewrites a short description of who she has become. The previous state is kept for one step of undo.
- **Backup:** every change is copied to your server within 5 seconds (`data/memory.json` with Node, a KV namespace on Cloudflare, see wrangler.toml). A wiped tablet restores itself on first load. The backup includes face samples.
- Settings shows her diary and character description, with buttons for "Tidy memory now" and "Restore from backup".

## Asking your Muse (optional)

"Lady Ruby, ask Muse what's on my calendar tomorrow." She passes the question to your own Muse through a small bridge on a Linux box at home, and answers in her own voice. Only for people listed under "Who may ask Muse" in her settings, and only while she can see their face. Setup: [`tools/muse-bridge/README.md`](tools/muse-bridge/README.md). Until a bridge is set up, she doesn't offer it.

## Which model she uses, and using Muse

Two brains, switchable in settings or with `BRAIN` on the server:

- **realtime** (default): OpenAI `gpt-realtime-2.1-mini` hears and speaks directly. Fastest, and you can interrupt her.
- **pipeline**: transcribe, think with any OpenAI-compatible text model, then speak. This is the one that can run on Muse. About a second or two slower per reply, and only a tap interrupts her.

Memory work (diary, tidy) always uses the text model, in either mode. To spend Muse tokens, set on the server:

    LLM_BASE_URL=https://api.meta.ai/v1      # check this against your Meta dashboard
    LLM_API_KEY=your Meta Model API key
    LLM_MODEL=the exact Muse model id from your dashboard
    STT_MODEL=muse-voice-transcribe-1.0       # ears on Muse too
    BRAIN=pipeline                            # whole conversations on Muse

Her voice in pipeline mode is the tablet's built-in voice (free, plainer) unless you set `TTS_MODEL` to a cloud voice. With no Muse settings, the text model defaults to OpenAI `gpt-6-luna`.

## Running cost

Mini voice model: $10 per million audio tokens in, $20 out. That works out to roughly 1 to 3 cents per minute of conversation. The daily cap in settings (60 minutes) limits the worst case to about $1.80 a day.

## The frame

Two ways to do it:

- **Store-bought:** an 11x14 shadow box with a mat. Leave the glass out (she needs touch, and glass muffles her voice and mic), cut a small hole in the mat over the front camera, and drill a notch in the back for a right-angle USB-C cable. The charger stays at the outlet.
- **Print it yourself:** the [gilded leaf frame](frame/README.md) uses four gold ornament rails, two lightweight carriers, two snap-in backs and 16 solid press-fit keys. Print details on the P1S with a 0.2 mm nozzle, gold carriers with 0.6 mm, and plain-PLA backs on the K1C with 0.4 mm (or P1S with 0.6 mm). The frame folder includes source, STLs, native Bambu projects, K1C instructions and assembly illustrations.

![Latest frame assembly](frame/previews/Ruby-Assembly-Steps.jpg)

Parts have been printed during the build; complete tablet fit and loaded wall retention still need checking. See the current [assembly, finishing and unmeasured-fit notes](frame/README.md).

## Not tested yet

- On the real Tab A8 in Fully Kiosk, including whether Bluetooth mic audio reaches the page.
- Face recognition and tracking on real faces across a real room. So far it has only run against a fake camera.
- Complete assembled tablet fit, snap durability and loaded wall retention. Individual frame parts have been printed; see the frame documentation for remaining checks.

## Deploys

The Cloudflare worker `talking-portrait` is connected to this repo. Every push to `main` builds and deploys automatically (`npx wrangler deploy`). The tablet checks for a new version every 5 minutes and reloads itself once nobody is talking to her or standing in front of her, so updates reach the wall within about 10 minutes. Secrets (`OPENAI_API_KEY`, `DEVICE_TOKEN`) live only in Cloudflare and never go in this repo. More than one agent works on this code, so pull before you change anything.
