"""Runs the real app in headless Chrome against the fake OpenAI, once per scene, and checks what happened.
python3 tools/sim/run.py [scene ...] [-v]     (start the app first: PORT=8787 node server.mjs)"""
import json, os, sys, time
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
URL = os.environ.get("SIM_URL", "http://localhost:8787/")
CHROME = os.environ.get("CHROME")   # path to Chrome; leave unset to use Playwright's own Chromium
SC = json.load(open(os.path.join(HERE, "scenes.json")))
FAKE = open(os.path.join(HERE, "fake_openai.js")).read()
# scene: (expect a reply about the temperature?, reply must come within N s after the line ends, extra options)
EXPECT = {
    "quiet_pause": (True, 6, {}),
    "quiet_onebreath": (True, 6, {}),
    "party_onebreath": (True, 7, {}),
    "party_chatter_only": (False, 0, {}),
    "quiet_dog_mention": (False, 0, {}),
    "quiet_onebreath_smart401": (True, 8, {"failSmart401": True}),
    "quiet_onebreath_tap": (True, 9, {"tapAt": 7.6, "connectMs": 2500}),
}

def run(name):
    base = name.replace("_smart401", "").replace("_tap", "")
    scene = dict(SC[base]); scene["noise"] = base.startswith("party")
    want, within, opts = EXPECT[name]
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream",
            "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required",
            f"--use-file-for-fake-audio-capture={os.path.join(HERE, 'rooms', base + '.wav')}%noloop"])
        ctx = b.new_context(viewport={"width": 600, "height": 960}, permissions=["camera", "microphone"])
        cfg = {"deviceToken": "tok", "smart": True, "wakeMode": "name"}
        ctx.add_init_script(f"window.__SIM_SCENE={json.dumps(scene)};window.__SIM_OPTS={json.dumps(opts)};"
                            f"if(!sessionStorage.done){{localStorage.clear();localStorage.setItem('portrait.config.v1',JSON.stringify({json.dumps(cfg)}));sessionStorage.done=1}}\n" + FAKE)
        pg = ctx.new_page(); logs, errs = [], []
        pg.on("console", lambda m: logs.append(m.text)); pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(URL + "?autostart")
        if opts.get("tapAt"): pg.wait_for_function("window.__sim.t0!=null"); time.sleep(opts["tapAt"]); pg.mouse.click(300, 480); time.sleep(max(0, scene["secs"] + 2 - opts["tapAt"]))
        else: time.sleep(scene["secs"] + 2)
        sim = pg.evaluate("({replies: __sim.replies, sessions: __sim.sessions.length, hears: __sim.hears, events: __sim.events})")
        applog = pg.evaluate("Array.from(document.querySelectorAll('#log div, #log p, #log span')).map(e=>e.textContent).slice(-60)") or []
        talk = pg.evaluate("portraitDebug.memory.minutesToday()")
        b.close()
    line_end = max([x["end"] for x in scene["timeline"]] or [0])
    temp_replies = [r for r in sim["replies"] if "43 degrees" in r["reply"]]
    other_replies = [r for r in sim["replies"] if "43 degrees" not in r["reply"]]
    if want:
        ok = bool(temp_replies) and temp_replies[0]["t"] - line_end <= within
        detail = f"answered {temp_replies[0]['t'] - line_end:+.1f}s after the line ended" if temp_replies else "NO ANSWER"
    else:
        ok = not sim["replies"]; detail = "stayed quiet" if ok else f"REPLIED to: {sim['replies'][0]['to']!r}"
    print(f"{'PASS' if ok else 'FAIL'}  {name:26s} {detail} | sessions {sim['sessions']}, name checks {len(sim['hears'])}, talk time {talk*60:.0f}s, stray replies {len(other_replies)}")
    if not ok or "-v" in sys.argv:
        for e in sim["events"]: print("      ", e)
        for l in logs[-25:]: print("      log:", l[:160])
    if errs: print("      page errors:", errs[:3])
    bad = [l for l in logs if "could not listen" in l or "signalingState" in l]
    if bad: print("      ERRORS LOGGED:", bad[:3])
    return ok

names = [a for a in sys.argv[1:] if not a.startswith("-")] or list(EXPECT)
res = [run(n) for n in names]
print(f"\n{sum(res)}/{len(res)} passed")
