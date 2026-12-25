# Room simulator

This runs the real app in headless Chrome against a fake OpenAI and plays it recorded rooms, so the wake-word
and listening logic can be tested without the frame and without spending API credit.

## Run it

```
pip install playwright && python -m playwright install chromium
PORT=8787 node server.mjs          # in one terminal, from the app folder
python3 tools/sim/run.py           # in another: every scene
python3 tools/sim/run.py party_onebreath -v    # one scene, with the full trace
```

Set `CHROME=/path/to/chrome` to use an installed Chrome instead of Playwright's. Set `SIM_URL` to test somewhere
other than localhost:8787.

## What it checks

| Scene | What happens in the room | Pass means |
|---|---|---|
| quiet_pause | "Lady Ruby." then a pause, then "What's the temperature outside?" from across the room | she answers the temperature |
| quiet_onebreath | "Lady Ruby, what's the temperature outside?" in one breath, from across the room | she answers the temperature |
| party_onebreath | the same line, said over nonstop party chatter | she answers the temperature |
| party_chatter_only | party chatter, nobody says her name | she stays quiet |
| quiet_dog_mention | "Did anyone feed Ruby this morning?" | she stays quiet |
| quiet_onebreath_smart401 | one breath, with the smart model refused at connect time (401) | she falls back and answers |
| quiet_onebreath_tap | one breath, with a tap on the painting while she's still connecting | no errors, and she answers |

## How the fake works

`fake_openai.js` is injected before the app loads. It replaces RTCPeerConnection and the OpenAI calls, and it
plays the server's part:

- It only hears audio after a session has connected (connecting takes 1 to 2.5 seconds, like the real thing).
- It ends a turn after 600 ms of silence, so nonstop chatter never ends a turn.
- It transcribes from the scene's timeline. Words said before the session connected are lost.
- `/api/hear` (the name check on the mic tape) gets the words that overlap the clip it was sent.

What it can't tell you: how well the tablet mic picks you up, how accurately OpenAI transcribes over real noise,
or how Fully Kiosk behaves. Use diagnostics on the frame for those.

## The recordings

`rooms/*.wav` are 16 kHz mono. The voices come from LibriSpeech (CC BY 4.0, Panayotov et al.), with room echo
added and party babble mixed from four other speakers. `scenes.json` holds the timeline of who says what, when.
