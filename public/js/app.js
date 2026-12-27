import { setupSettings } from "./settings-ui.js";
import { config, saveConfig, resetConfig, applyCharacter } from "./config.js";
import { PaintedPortrait, rigFromTaps } from "./painted.js";
import { loadCharacter, saveRig, clearRig, guessRig, pickOutfit, loadOutfitImages, saveOutfit } from "./characters.js";
import { Vision } from "./vision.js";
import { Voice } from "./voice.js";
import { Cascade } from "./cascade.js";
import * as memory from "./memory.js";
import * as voiceid from "./voiceid.js";

const $ = (id) => document.getElementById(id);
const settingsUI = setupSettings();
// Load the painting before anything else. If the face hasn't been found or marked yet, she still shows,
// with a guessed face, and settings offers "Mark the face".
let character;
try { character = await loadCharacter(config.character); }
catch (e) { if (config.character !== "ruby") { saveConfig({ character: "ruby" }); character = await loadCharacter("ruby"); } else throw e; }
applyCharacter(character.meta);
config.outfitDesc = character.outfit?.desc || "";
const portrait = new PaintedPortrait($("painting"), character.image, character.rig || guessRig(character.image), character.extras);
if (character.face) portrait.setFaceFrames(character.face.atlas, character.face.json);
if (!character.rig) setTimeout(() => flash(pr("{His} face hasn't been marked yet. Press and hold anywhere (or press S), then tap Mark the face.")), 1500);
// Every log line also goes to the server in small batches (when transcripts are on), so logs.html can show it live.
const logq = (() => { try { const t = JSON.parse(localStorage.getItem("portrait.logtail") || "[]"); localStorage.removeItem("portrait.logtail"); return Array.isArray(t) ? t.slice(-400) : []; } catch { return []; } })();
// Lines not sent yet are also kept in this browser, so a reload (or her reloading herself) doesn't lose the last
// half-minute before it, which is exactly the part you want when something went wrong.
setInterval(() => { try { localStorage.setItem("portrait.logtail", JSON.stringify(logq)); } catch {} }, 2000);
addEventListener("pagehide", () => { try { localStorage.setItem("portrait.logtail", JSON.stringify(logq)); } catch {} });
const log = (...a) => { console.log(...a); if (logq.length >= 400) logq.shift(); logq.push({ at: Date.now(), text: a.map((x) => (typeof x === "string" ? x : x?.message || JSON.stringify(x))).join(" ").slice(0, 400) }); if (config.debug) { const d = $("debug"); d.hidden = false; d.textContent = (a.join(" ") + "\n" + d.textContent).slice(0, 1800); } };
// Bump on every change, so you can tell from her settings which build the tablet is running.
const BUILD = "2026-12-26 v42 (faster Muse: asks early, times each hop)";
// Lines are kept on the tablet (the last 400) and sent only while someone has logs.html open, every 30 s.
setInterval(async () => {
  if (!logq.length || config.transcripts === false || !navigator.onLine) return;
  const h = { "content-type": "application/json", "x-device-token": config.deviceToken || "" };
  const w = await fetch("api/diag/wanted", { headers: h }).then((r) => r.json()).catch(() => null);
  if (!w?.wanted) return;
  const batch = logq.splice(0, logq.length); try { localStorage.removeItem("portrait.logtail"); } catch {}
  fetch("api/diag", { method: "POST", headers: h, body: JSON.stringify(batch) }).catch(() => {});
}, 30e3);
log("app started:", BUILD);
const S = { lines: [], who: new Set(), health: {}, muted: false, weather: "", lastGreet: {}, lastSeen: {}, fresh: {}, faceSince: 0, speechMs: 0, floor: 0.01, busy: false, lastConvoEnd: 0, vision: null, voice: null, micLevel: 0 };

// Words for the character's pronoun. Templates use {she} {her} (object) {his} (possessive) {is} {has} {s} (verb ending).
const PRON = { she: { she: "she", her: "her", his: "her", is: "is", has: "has", s: "s" }, he: { she: "he", her: "him", his: "his", is: "is", has: "has", s: "s" }, they: { she: "they", her: "them", his: "their", is: "are", has: "have", s: "" } };
function pr(t) {
  const w = PRON[config.pronoun] || PRON.she;
  return t.replace(/\{(she|She|her|Her|his|His|is|has|s)\}/g, (_, k) => { const v = w[k.toLowerCase()]; return k[0] === k[0].toUpperCase() && k !== "s" ? v[0].toUpperCase() + v.slice(1) : v; });
}
// The page's own text is written with the same {she}/{his} markers; fill them in for whoever is in the frame.
const pageTemplates = new Map();
function applyPronouns() {
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode()); ) { if (!pageTemplates.has(n) && /\{(she|She|her|Her|his|His|is|has|s)\}/.test(n.nodeValue)) pageTemplates.set(n, n.nodeValue); }
  for (const [n, t] of pageTemplates) n.nodeValue = pr(t);
}
applyPronouns();

const inQuietHours = () => {
  const now = new Date(), m = now.getHours() * 60 + now.getMinutes(), p = (s) => { const [h, mi] = s.split(":").map(Number); return h * 60 + mi; };
  const a = p(config.quietStart), b = p(config.quietEnd); return a > b ? m >= a || m < b : m >= a && m < b;
};
const overBudget = () => memory.minutesToday() >= config.dailyMinutes;

async function refreshWeather() {
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${config.lat}&longitude=${config.lon}&current=temperature_2m,weather_code&temperature_unit=fahrenheit`);
    const c = (await r.json()).current, code = c.weather_code;
    const sky = code === 0 ? "clear" : code <= 3 ? "cloudy" : code <= 48 ? "foggy" : code <= 67 ? "raining" : code <= 77 ? "snowing" : code <= 82 ? "showery" : code <= 86 ? "snowing" : "stormy";
    S.weather = `${Math.round(c.temperature_2m)} degrees Fahrenheit and ${sky}`;
  } catch { /* weather is a nicety */ }
}

// ---- Muse: only for the people listed in settings (first listed has priority), known by face or, failing that, voice
function museAccess() {
  const map = {};
  for (const part of String(config.museAccess || "").split(",")) { const [n, k] = part.split("=").map((x) => x && x.trim()); if (n && k) map[n.toLowerCase()] = k.toLowerCase(); }
  return map;
}
// Who is asking? A face she recognizes decides. Only when no recognized face is in view does the voice decide.
// Never both, and a recognized face always wins (a child in front of her can't be overruled by a voice).
async function whoIsAsking() {
  const v = S.vision, face = v?.main && Date.now() - v.main.at < 4000 ? v.name : null;
  if (face) return { who: face, how: "face", others: (v.count || 1) > 1 };
  const voices = memory.mem.voices || {};
  if (!config.voiceUnlock || !Object.keys(voices).length || !S.tape) return { who: null, how: "none" };
  const { samples, rate } = S.tape.lastUtterance();
  const r = await voiceid.identify(await voiceid.to16k(samples, rate), voices);
  log("voice check:", r.why, r.key || "", r.score != null ? r.score.toFixed(2) : "", (r.seconds || 0).toFixed(1) + "s");
  let key = r.key;
  // Two allowed voices both match (they can sound alike): the one listed first in "Who may ask Muse" goes first.
  if (!key && r.close) { const order = Object.keys(museAccess()); key = r.close.map((k) => [k, order.indexOf(memory.voiceName(k).toLowerCase())]).filter(([, i]) => i >= 0).sort((a, b) => a[1] - b[1])[0]?.[0] || null; }
  return { who: key ? memory.voiceName(key) : null, how: "voice", why: key ? "match" : r.why, others: (v?.count || 0) > 0 };
}
const MN = () => config.museName || "Muse";   // what she calls the Muse out loud (Hillary's is Squireel)
// Send the question to Muse the moment the words "ask Squireel" show up in what she heard, instead of waiting for her
// to decide to use the tool and say "one moment" first. When the tool call then comes, it picks up the request that's
// already on its way (within 30 s). Same permission checks as the tool: only someone allowed, recognized right now.
const lev2 = (a, b) => { const d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return d[b.length]; };
const mentionsMuse = (t) => { const n = MN().toLowerCase(); return String(t).toLowerCase().split(/[^a-z']+/).some((w) => w === "muse" || (n.length >= 4 && w.length >= 4 && lev2(w, n) <= 2)); };
async function museRequest(key, seen, question) {
  const t0 = performance.now();
  const r = await fetch("api/muse", { method: "POST", headers: { "content-type": "application/json", "x-device-token": config.deviceToken || "" }, body: JSON.stringify({ who: key, asker: seen, question: String(question || "").slice(0, 1000) }) });
  const d = await r.json().catch(() => ({}));
  d.total_ms = performance.now() - t0; d.startedAt = t0; return d;
}
async function maybeAskMuseEarly(text) {
  if (!config.museOn || S.voice.mode !== "talk" || !mentionsMuse(text) || (S.museEarly && performance.now() - S.museEarly.at < 30e3)) return;
  const seen = S.vision?.name, key = seen ? museAccess()[seen.toLowerCase()] : null;
  if (!key) return;   // not someone allowed, in view: leave it to the tool, which explains why not
  log("asking Muse early (heard", MN() + "):", text.slice(0, 80));
  S.museEarly = { at: performance.now(), seen, key, promise: museRequest(key, seen, text).catch(() => ({ ok: false, error: "network" })) };
}

async function askMuse({ question }) {
  if (!config.museOn) return `REFUSED: the Muse upgrade is switched off in settings. Say you cannot consult ${MN()} right now, and answer only from what you already know.`;
  let asker;
  try { asker = await whoIsAsking(); } catch (e) { log("voice check failed:", e.message); asker = { who: null, how: "voice", why: "error" }; }
  const seen = asker.who, key = seen ? museAccess()[seen.toLowerCase()] : null;
  if (!seen && asker.how === "none") return `REFUSED: you cannot see a face you recognize right now. Say, in character, that you can only consult ${MN()} for the master or the lady of the house while you can see them, and ask them to step in front of you. Do not guess an answer.`;
  if (!seen && asker.why === "too short") return "REFUSED: you could not hear them clearly enough to know their voice. Ask them, in character, to say it again a little closer, or to step in front of you. Do not guess an answer.";
  if (!seen) return `REFUSED: you cannot see the speaker and you do not know their voice as someone allowed to consult ${MN()}. Decline graciously in character, without hinting at any answer; if it is the master or the lady of the house, they may step in front of you. Do not guess an answer.`;
  if (!key) return `REFUSED: ${seen} is not allowed to consult ${MN()}. Decline graciously in character without saying why in detail, and do not guess or hint at the answer. Do not offer to ask anyone else.`;
  const others = asker.others;
  log("asking Muse for", seen, "by", asker.how);
  const keepAlive = setInterval(() => { if (S.voice) S.voice.lastActivity = Date.now(); }, 3000);   // don't hang up while Muse thinks
  try {
    const early = S.museEarly && S.museEarly.key === key && performance.now() - S.museEarly.at < 30e3 ? S.museEarly : null; S.museEarly = null;
    const t0 = performance.now();
    const d = early ? await early.promise : await museRequest(key, seen, question);
    const s = (ms) => (ms / 1000).toFixed(1) + "s";
    log(`Muse answered in ${s(performance.now() - t0)}${early ? ` (started early, ${s(t0 - early.at)} before she asked)` : ""}: Squireel ${d.muse_ms != null ? s(d.muse_ms) : "?"}, Cloudflare to the Pi and back ${d.bridge_ms != null && d.muse_ms != null ? s(d.bridge_ms - d.muse_ms) : "?"}, tablet to Cloudflare and back ${d.bridge_ms != null ? s(d.total_ms - d.bridge_ms) : "?"}${S.lastMuseAt ? `, last question ${Math.round((Date.now() - S.lastMuseAt) / 60e3)} min ago` : ", first question since loading"}`.replace("Squireel", MN()));
    S.lastMuseAt = Date.now();
    if (!d.ok) { log("Muse failed:", d.error); return `FAILED: ${MN()} could not be reached (${d.error || "no answer"}). Say briefly, in character, that you can't reach ${MN()} right now, and suggest trying again later.`; }
    return `MUSE REPLIED (for ${seen}${asker.how === "voice" ? ", known by voice, not in view" : ""}): ${d.reply}\n\nPass this on in your own voice and manner, briefly.` + (others ? " Other people are in view, so leave out anything private or that would spoil a surprise, and offer to tell them later." : "");
  } catch (e) { return `FAILED: ${MN()} could not be reached. Say briefly, in character, that you can't reach ${MN()} right now.`; }
  finally { clearInterval(keepAlive); }
}

// ---- web lookups (scores, news, hours): for everyone, done by the server with OpenAI's web search
async function lookUp({ query }) {
  const q = String(query || "");
  if (/\b(time|date)\b|\bwhat day\b|\bday is it\b/i.test(q) && !/headline|weather|forecast|temperature/i.test(q) && !/\b(in|at) (?!the house|here|home)[a-z]/i.test(q.replace(/local|current|right now/gi, "")) && !/open|close|game|kick|start|news|score/i.test(q)) {
    log("look up:", q, "(answered from the clock)");
    return `It is ${new Date().toLocaleString("en-US", { weekday: "long", hour: "numeric", minute: "2-digit", month: "long", day: "numeric" })} here right now. Answer from that; no need to look it up next time.`;
  }
  const keepAlive = setInterval(() => { if (S.voice) S.voice.lastActivity = Date.now(); }, 3000);
  try {
    const r = await fetch("api/lookup", { method: "POST", headers: { "content-type": "application/json", "x-device-token": config.deviceToken || "" },
      body: JSON.stringify({ query: String(query || "").slice(0, 400), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }) });
    const d = await r.json().catch(() => ({}));
    log("look up:", query, d.ok ? "ok" : d.error);
    if (!d.ok) return `FAILED: the lookup didn't work (${d.error || r.status}). Say briefly, in character, that the papers have nothing on it just now. Don't guess.`;
    return `FOUND ON THE WEB just now: ${d.answer}\n\nPass this on briefly in your own voice and manner. Don't mention websites.`;
  } catch (e) { return "FAILED: the lookup didn't work. Say so briefly in character. Don't guess."; }
  finally { clearInterval(keepAlive); }
}

const tools = {
  look_up: (args) => lookUp(args),
  remember_fact: ({ person, fact }) => memory.rememberFact(person, fact),
  learn_face: ({ name }) => { S.who.add(name); return S.vision?.learn(name) ?? "the camera is off"; },
  set_person_details: ({ name, age, about }) => memory.setPersonDetails(name, { age, about }),
  ask_muse: (args) => askMuse(args),
  // Only a grown-up can wipe someone (a kid said "forget Boris" and he was gone).
  forget_person: ({ name }) => { const a = S.vision?.age?.(); if (a != null && a < 16) return "Refused: only a grown-up standing in front of you can ask you to forget someone. Say so kindly."; log("forgetting:", name); return memory.forgetPerson(name); },
  set_expression: ({ mood }) => { portrait.setExpression(mood); return "ok"; },
  note_to_self: ({ note }) => memory.noteToSelf(note),
  switch_character: ({ character }) => {
    const want = String(character || "").toLowerCase(), id = /george/.test(want) ? "george" : /\bmo\b|momo|moe/.test(want) ? "mo" : /ruby|lady/.test(want) ? "ruby" : null;
    if (!id) return "UNKNOWN: the portraits are Lady Ruby, George and Mo. Ask which one they meant.";
    if (id === config.character) return "You are already that portrait. Say so, charmingly.";
    setTimeout(() => switchTo(id), 300);
    return "ok: say your one-line farewell now; the frame changes as soon as you finish.";
  },
  set_volume: ({ level }) => { const v = Math.round(Math.min(100, Math.max(1, +level || 100))); saveConfig({ volume: v }); applyVolume(); return `volume is now ${v}%`; },
  end_conversation: () => { S.byeAt = Date.now(); setTimeout(() => endWhenQuiet(), 300); return "ok"; },
};
function switchTo(id, tries = 0) {
  if (S.voice?.botSpeaking && tries < 40) return setTimeout(() => switchTo(id, tries + 1), 250);
  try { sessionStorage.setItem("portrait.switched", "1"); } catch {}
  saveConfig({ character: id, characterName: undefined, wakeNames: undefined, persona: undefined });
  const u = new URL(location.href); u.searchParams.set("autostart", "1"); location.href = u.toString();
}
function endWhenQuiet(tries = 0, pc = S.voice.pc) {
  if (S.voice.pc !== pc || !pc) return;   // that conversation already ended (another tap, a goodbye): never hang up the next one
  if (S.voice.botSpeaking && tries < 40) return setTimeout(() => endWhenQuiet(tries + 1, pc), 250);
  S.voice.stop("goodbye");
}

// ---- transcripts for debugging: what was said and which tools ran, per conversation (viewable at /transcripts.html)
function sendTranscript(lines, who, why, secs) {
  if (config.transcripts === false || !lines.some((l) => l.who === "them" || l.who === "her")) return;
  const rec = { startedAt: S.convoStart || Date.now() - secs * 1000, seconds: Math.round(secs), character: config.characterName, reason: S.convoReason, ended: why, who,
    model: config.smart !== false ? "smart" : "standard", version: BUILD, lines };
  fetch("api/transcript", { method: "POST", headers: { "content-type": "application/json", "x-device-token": config.deviceToken || "" }, body: JSON.stringify(rec) }).catch(() => {});
}
async function converse(reason) {
  if (S.busy || S.muted) return;
  S.convoStart = Date.now(); S.convoReason = reason;
  if (overBudget()) { log("daily talk limit reached"); portrait.setExpression("sleepy"); return; }
  S.busy = true;
  try {
    const present = S.vision?.name || null;
    S.lines = []; S.who = new Set(present ? [present] : []);
    if (present) { memory.sawPerson(present); S.lastGreet[present] = Date.now(); S.fresh[present] = false; }
    S.lastGreet._any = Date.now(); S.fresh._any = false;
    portrait.setAwake(true); portrait.setExpression(reason === "tap" ? "surprised" : "warm");
    await S.voice.start({ instructions: memory.buildInstructions({ present, looks: present ? null : S.vision?.looks?.(), maybe: present ? null : S.vision?.maybe, reason, weather: S.weather, dark: S.vision && S.vision.light < 0.08 }) });
    log("conversation started:", reason, present || "unknown");
  } catch (e) { log("could not start:", e.message); flash(e.message); portrait.setAwake(false); portrait.setExpression("neutral"); }
  S.busy = false;
}

// Her name in a transcript: punctuation ignored ("Hey, Mo." counts) and whole words only ("hey mom" is not "hey mo").
const words = (s) => ` ${String(s).toLowerCase().replace(/[^a-z0-9']+/g, " ").trim()} `;
// The transcriber sometimes "hears" its own hint (the list of her names) in a quiet clip, which used to wake her
// right after a goodbye. Real people don't rattle off two of her name variants, or the hint's own wording.
const echoOfHint = (t) => /addressing a talking portrait|names that may be said/i.test(t) || ((m) => m.filter((n) => !m.some((o) => o !== n && words(o).includes(words(n)))).length >= 2)(config.wakeNames.filter((n) => words(n).trim() && words(t).includes(words(n))));   // "lady" inside "lady ruby" counts once
const heardName = (t) => { if (echoOfHint(t)) { log("ignored (transcriber echo):", t.slice(0, 80)); return false; } return config.wakeNames.some((n) => words(n).trim() && words(t).includes(words(n))); };
// She heard her name (in the listening session, or in the pre-roll clip): perk up and answer.
function wake(t, early = false) {
  if (S.voice.mode !== "eavesdrop") return early && justTapped() && askedBeforeTap(t);
  portrait.setExpression("surprised"); setTimeout(() => portrait.setExpression("warm"), 900);
  S.lines.push({ who: "them", text: t, at: Date.now() });
  S.voice.engage(early ? `Just before you were fully listening, they said: "${t}". Answer what they asked, directly.` : null);
}
// Tapped while a question was still in the air: the tap already turned her round, so pass the question on once she's free.
const justTapped = () => S.voice.mode === "talk" && S.convoReason === "tap" && Date.now() - S.convoStart < 9000;
function askedBeforeTap(t) {
  if (String(t).replace(/\[.*?\]/g, "").trim().split(/\s+/).length < 3 || S.askedBefore === S.convoStart) return;
  S.askedBefore = S.convoStart; S.lines.push({ who: "them", text: t, at: Date.now() });
  const pc = S.voice.pc, t0 = Date.now(), go = () => {
    if (S.voice.pc !== pc || Date.now() - t0 > 10e3) return;
    if (S.voice.responding || S.voice.botSpeaking) return setTimeout(go, 250);
    S.voice.nudge(`Right before they tapped, they said: "${t}". If that was a question for you, answer it now, directly.`);
  };
  go();
}
// The listening session takes a second or two to connect, so "Hey Lady Ruby, what's..." loses its start. The mic tape
// still has it: when they stop talking, transcribe the whole utterance from the tape and check that for her name.
async function hearPreroll() {
  if (!S.tape || S.voice.mode !== "eavesdrop") return;
  const to = performance.now(), { samples, rate } = S.tape.since(Math.max(S.listenFrom, to - 6000));   // the last 6 seconds at most
  if (samples.length < rate * 0.6) return log("pre-roll skipped: too short");
  // Nobody actually spoke in this clip: don't send it (quiet clips are where the transcriber makes things up).
  const bar = Math.max(S.floor * 2.4, 0.005), step = Math.round(rate * 0.1); let loud = 0;
  for (let i = 0; i + step <= samples.length; i += step) { let e = 0; for (let j = i; j < i + step; j++) e += samples[j] * samples[j]; if (Math.sqrt(e / step) > bar) loud++; }
  if (loud < 3) { S.heardUpTo = to; return; }
  S.heardUpTo = to;
  S.prerollBusy = true;
  try {
    const wav = voiceid.encodeWav(await voiceid.to16k(samples, rate));
    const r = await fetch("api/hear", { method: "POST", headers: { "content-type": "audio/wav", "x-device-token": config.deviceToken || "" }, body: wav });
    const d = await r.json().catch(() => ({}));
    if (!d.ok) return log("pre-roll failed:", d.error || r.status);
    log("heard (pre-roll):", d.text);
    if (heardName(d.text)) wake(d.text, true);
    else if (justTapped()) askedBeforeTap(d.text);
  } catch (e) { log("pre-roll failed:", e.message); }
  finally { S.prerollBusy = false; }
}
async function eavesdrop() {
  if (S.busy || S.muted || S.voice.open || overBudget()) return;
  S.busy = true; S.prerollBusy = false;
  // Look back over anything said since the last check (the gap between two listening sessions included), but never
  // into a conversation that just ended, and at most 6 seconds.
  const t = performance.now(); S.listenFrom = Math.min(t - 1800, Math.max(t - 6000, S.heardUpTo || 0, S.talkEnded || 0)); S.prerollNext = t - S.listenFrom > 3000 ? 0 : 4300;
  try { S.lines = []; S.who = new Set(S.vision?.name ? [S.vision.name] : []); await S.voice.start({ instructions: memory.buildInstructions({ present: S.vision?.name || null, looks: S.vision?.looks?.(), maybe: S.vision?.name ? null : S.vision?.maybe, reason: "name", weather: S.weather }), eavesdrop: true }); log("listening for her name"); }
  catch (e) { log("could not listen:", e.message); S.lastConvoEnd = Date.now() + 30e3; }
  S.busy = false;
}

function flash(text) { const f = $("flash"); f.textContent = text; f.hidden = false; clearTimeout(flash.t); flash.t = setTimeout(() => (f.hidden = true), 6000); }

async function boot() {
  $("splash").hidden = true;
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)(); await audioCtx.resume();
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 960 }, frameRate: { ideal: 10 } } });
  } catch (e) {
    flash("Camera or microphone was blocked: " + e.message);
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return; }
  }
  const mic = new MediaStream(stream.getAudioTracks());
  // Phones pause or end the microphone when the screen turns off or you switch apps, and it doesn't always come back:
  // every conversation after that is silent until a reload. So notice, and reload by ourselves.
  const micLost = (why) => { if (S.micLost) return; S.micLost = true; log("microphone lost (" + why + "); reloading to get it back"); S.voice?.stop?.("mic lost"); setTimeout(() => location.reload(), 800); };
  S.micLost = false; S.micLostFn = micLost;
  for (const t of mic.getAudioTracks()) {
    t.addEventListener("ended", () => micLost("it was switched off"));
    // muted = the system stopped giving us sound; if it's still muted 5 s later while she's on screen, get it back
    t.addEventListener("mute", () => setTimeout(() => { if (t.muted && !document.hidden) micLost("the system muted it"); }, 5000));
  }
  let hiddenAt = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    audioCtx.resume?.().catch(() => {});
    const t = mic.getAudioTracks()[0];
    if (hiddenAt && Date.now() - hiddenAt > 5000 && (!t || t.readyState === "ended" || t.muted)) micLost("the screen was off or another app was open");
  });
  const micAn = audioCtx.createAnalyser(); micAn.fftSize = 1024; audioCtx.createMediaStreamSource(mic).connect(micAn); const mbuf = new Uint8Array(512);

  S.health = await fetch("api/health", { headers: { "x-device-token": config.deviceToken || "" } }).then((r) => r.json()).catch(() => ({}));
  const brain = config.brain === "auto" ? S.health.brain || "realtime" : config.brain;
  log("brain:", brain, "| memory model:", S.health.llm, "at", S.health.llmHost, "| backup:", S.health.backup ? "on" : "off");
  if (await memory.restore({ onlyIfEmpty: true })) log("memory restored from backup");
  // A short memory of the microphone: catches the wake word said before listening connects, and serves voice unlock.
  S.startTape = () => { if (!S.tape) try { S.tape = new voiceid.MicTape(audioCtx, mic, 30); } catch (e) { log("mic tape failed:", e.message); } return S.tape; };
  S.startTape();
  // warm up the voice model in the background, so the first voice check isn't slow
  if (config.museOn && config.voiceUnlock && Object.keys(memory.mem.voices || {}).length) setTimeout(() => voiceid.load().then(() => log("voice model ready")).catch((e) => log("voice model failed:", e.message)), 20000);
  applyVolume(); setTimeout(() => applyVolume(), 0);   // again once S.voice exists, so the first call is already at the saved level
  S.voice = new (brain === "pipeline" ? Cascade : Voice)({ mic, audioEl: $("voice"), audioCtx, tools, on: {
    userSpeaking: (on) => S.tape?.mark(on ? "start" : "stop"),
    state: (m) => { $("dot-mic").className = "dot " + (m === "talk" ? "live" : "warm"); if (m === "talk") portrait.setAwake(true); },
    userText: (t) => { log("heard:", t); maybeAskMuseEarly(t); if (S.voice.mode === "talk") S.lines.push({ who: "them", text: t, at: Date.now() });
      // "Bye", "thanks, that's all", "good night": hang up once she's said her goodbye, even if she forgets to.
      const bye = t.split(/\s+/).length <= 7 && /\b(bye|goodbye|good ?night|see (you|ya)|that'?s all|that'?s it|talk later|nevermind|never mind)\b/i.test(t);
      if (bye) S.byeAt = Date.now();   // they said goodbye (even while she was only listening): no walk-up greeting for a while
      if (S.voice.mode === "talk" && bye) { const pc = S.voice.pc; setTimeout(() => { if (S.voice.pc === pc && S.voice.open) { log("hanging up: they said goodbye"); endWhenQuiet(); } }, 2500); } if (S.voice.mode === "eavesdrop" && heardName(t)) wake(t); },
    botText: (t) => { log("said:", t); S.lines.push({ who: "her", text: t, at: Date.now() }); },
    tool: (name, args, out) => { if (name !== "look_up") log("tool:", name, JSON.stringify(args || {}), "->", String(out ?? "").slice(0, 120)); if (S.voice.mode === "talk") S.lines.push({ who: "tool", text: `${name}(${JSON.stringify(args)}) -> ${String(out ?? "").slice(0, 600)}`, at: Date.now() }); },
    error: (m) => log("error:", m),
    closed: (why, secs, mode) => {
      if (mode === "eavesdrop") { S.lastConvoEnd = Date.now() - 2000; $("dot-mic").className = "dot"; S.lines = []; return; }   // just listening for her name: not a conversation, and reopen right away
      memory.addSeconds(secs); S.lastConvoEnd = Date.now(); S.talkEnded = performance.now(); $("dot-mic").className = "dot"; portrait.setAwake(false); portrait.setMouth(0); portrait.setExpression("neutral"); log("conversation ended:", why || "", Math.round(secs) + "s");
      const lines = S.lines, who = [...S.who]; S.lines = [];
      sendTranscript(lines, who, why, secs);
      memory.reflect(lines.filter((l) => l.who !== "tool"), who).then((d) => d && log("diary:", d.diary)).catch((e) => log("diary failed:", e.message)); },
  } });

  if (stream.getVideoTracks().length) {
    S.vision = new Vision($("cam"));
    S.vision.start(new MediaStream(stream.getVideoTracks())).then(() => { $("dot-cam").className = "dot warm"; log("eyes ready"); applyDebugCam(); applyCamera(); }).catch((e) => log("vision failed:", e.message));
  }
  refreshWeather(); setInterval(refreshWeather, 30 * 60e3);
  // just switched portraits by voice: the new one announces itself
  try { if (sessionStorage.getItem("portrait.switched")) { sessionStorage.removeItem("portrait.switched"); setTimeout(() => converse("switched"), 2500); } } catch {}
  setInterval(() => { if (!S.voice.open) memory.tidy().then((did) => did && log("memory tidied")).catch((e) => log("tidy failed:", e.message)); }, 20 * 60e3);

  let last = performance.now(); S.loopRunning = true;
  const frame = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (S.demo) { demoStep(dt); portrait.tick(now / 1000, dt); requestAnimationFrame(frame); return; }
    // her mouth follows her voice
    portrait.setMouth(S.voice.open ? S.voice.level() : 0);
    portrait.setViseme(S.voice.open && S.voice.viseme ? S.voice.viseme() : null);
    // her eyes follow the nearest face
    const v = S.vision;
    if (v?.name && S.voice.mode === "talk" && !S.who.has(v.name)) {
      // recognized someone after the conversation started (she was woken from across the room, then they walked up)
      S.who.add(v.name); log("recognized mid-conversation:", v.name);
      S.voice.tell(`You now see and recognize ${v.name} in front of you. If you were unsure who you were talking to, it is ${v.name}; greet them by name naturally, no fuss.`);
    }
    if (v?.main && v.best?.length && Date.now() - (S.faceLogAt || 0) > 6000) { S.faceLogAt = Date.now(); log("face:", v.best.map((b) => `${b.name} ${b.d.toFixed(2)}`).join(" / "), v.age?.() != null ? `age ~${Math.round(v.age())}` : "", "->", v.name || (v.maybe ? v.maybe.join(" or ") + "?" : "unsure")); }
    if (v?.main && (S.voice.mode === "talk" || v.main.size > 0.12)) { portrait.setAwake(true); portrait.setGaze(v.main.x * 1.7, v.main.y * 0.8 - 0.1); }
    else if (v?.motion && Date.now() - v.motion.at < 2500 && !S.voice.open) {
      // someone moving through the room: she follows them with her eyes, but doesn't start talking
      portrait.setAwake(true); portrait.setGaze(v.motion.x * 1.7, v.motion.y * 0.6 - 0.1);
    }
    else if (!S.voice.open) portrait.setAwake(false);
    // dark room: she dozes and the screen dims
    const dark = v ? v.light < 0.06 : false;
    portrait.setDim(S.muted ? 0.35 : dark && !S.voice.open ? 0.8 : 0);
    if (dark && !S.voice.open && portrait.mood !== "sleepy") portrait.setExpression("sleepy");
    if (!dark && !S.voice.open && portrait.mood === "sleepy") portrait.setExpression("neutral");

    // local loudness check, used only to decide when to open a short listening window
    micAn.getByteTimeDomainData(mbuf); let s = 0; for (let i = 0; i < mbuf.length; i++) { const x = (mbuf[i] - 128) / 128; s += x * x; }
    const rms = Math.sqrt(s / mbuf.length); S.micLevel = rms;
    if (rms < S.floor * 2) S.floor = S.floor * 0.995 + rms * 0.005;
    S.speechMs = rms > Math.max(S.floor * 2.4, 0.005) ? S.speechMs + dt * 1000 : Math.max(0, S.speechMs - dt * 500);   // low bar: across-the-room voices count

    // Greet people whenever they stop by: someone who has been out of view for 30 seconds or more counts as arriving.
    const seenNow = v?.main && Date.now() - (v.main.at || 0) < 1500;
    if (seenNow) { const k = v.name || "_any"; if (Date.now() - (S.lastSeen[k] || 0) > 30e3) S.fresh[k] = true; S.lastSeen[k] = Date.now(); }
    if (!S.voice.open && !S.busy && !S.muted) {
      const facing = v?.main && v.main.size > 0.16;
      S.faceSince = facing ? S.faceSince || Date.now() : 0;
      const who = v?.name || "_any";
      if (config.greetOnFace && facing && Date.now() - S.faceSince > 1200 && S.fresh[who] && Date.now() - S.lastConvoEnd > 15e3 && Date.now() - (S.byeAt || 0) > 180e3 && !inQuietHours()) converse("face");   // 3 minutes of peace after a goodbye
      else if (config.wakeMode === "name" && !S.voice.connecting && S.speechMs > 280 && Date.now() - S.lastConvoEnd > 2500) eavesdrop();
    }
    // while listening: once they've stopped talking, check the whole utterance (pre-roll included) for her name
    // In a noisy room there's never a pause, so don't wait for one: check every couple of seconds while listening.
    if (S.voice.connecting && Date.now() - S.voice.connectingSince > 10e3) { log("listening never connected; trying again"); S.voice.stop("connect timeout"); }
    if (S.voice.mode === "eavesdrop" && S.voice.open && !S.prerollBusy && performance.now() - S.listenFrom > S.prerollNext) { S.prerollNext = performance.now() - S.listenFrom + 2600; hearPreroll(); }
    if (S.voice.mode === "eavesdrop" && S.speechMs > 0) S.voice.lastActivity = Date.now();
    if (S.tapPending && S.voice.mode === "eavesdrop" && S.voice.open) { S.tapPending = 0; S.voice.engage("They just tapped your canvas to talk to you. Greet them in a few words and ask what they'd like."); }
    else if (S.tapPending && (!S.voice.mode || Date.now() - S.tapPending > 10e3)) { const t = S.tapPending; S.tapPending = 0; if (!S.voice.open && !S.busy && Date.now() - t < 10e3) converse("tap"); }   // keep listening while the room is talking
    // hang up when the room goes quiet
    if (S.voice.open && !S.voice.botSpeaking) {
      // In a conversation: 30 s of nobody talking to her with someone in front, 12 s once they've walked off. Chatter
      // elsewhere in the room doesn't count, only turns she actually heard and answered.
      const idle = Date.now() - S.voice.lastActivity, limit = S.voice.mode === "eavesdrop" ? 9000 : v?.main ? 30000 : 12000;
      if (S.voice.mode === "talk" && S.voice.userTalking && v?.main && Date.now() - (S.voice.talkingSince || 0) < 20e3) S.voice.lastActivity = Date.now();   // someone in front, mid-sentence (but 20 s of nonstop "talking" is room noise)
      else if (idle > limit || Date.now() - S.voice.startedAt > 12 * 60e3) { log("hanging up:", v?.main ? "quiet" : "nobody in front"); S.voice.stop("quiet"); }
    }
    portrait.tick(now / 1000, dt);
    // Power saver: full speed while someone's around or she's talking, 20 frames a second in an empty room
    // (her slow breathing and blinks look the same, and the tablet stays cooler and charges).
    const empty = !S.voice.open && !S.voice.connecting && Date.now() - (S.vision?.lastFaceAt || 0) > 60e3 && Date.now() - (S.vision?.motion?.at || 0) > 5000;
    if (empty) setTimeout(() => requestAnimationFrame(frame), 40); else requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// ---- touch: tap her to wake her, press and hold anywhere (or the gear) for settings, tap the dots to mute
let holdTimer, held = false, gearTimer;
function showGear(ms = 4000) { $("gear").classList.add("show"); clearTimeout(gearTimer); gearTimer = setTimeout(() => $("gear").classList.remove("show"), ms); }
$("gear").onclick = (e) => { e.stopPropagation(); openSettings(); };
// on a laptop the gear appears whenever the mouse moves; on the tablet it appears for a few seconds after any tap
addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") showGear(2500); });
$("painting").addEventListener("pointerdown", () => {
  held = false; showGear();
  holdTimer = setTimeout(() => { held = true; if ($("settings").hidden && !S.marking) openSettings(); }, 1000);
});
$("painting").addEventListener("pointerleave", () => clearTimeout(holdTimer));
$("painting").addEventListener("contextmenu", (e) => { e.preventDefault(); openSettings(); });   // right-click / two-finger click on a Mac
$("painting").addEventListener("pointerup", (e) => {
  clearTimeout(holdTimer);
  if (held) return;                       // that was a hold for settings, not a tap
  if (S.demo) { stopDemo(); return; }
  if (!$("settings").hidden || !S.voice || S.marking) return;
  // Already listening for her name (or about to be): don't hang up and redial, just have her turn and talk.
  if (S.voice.mode === "eavesdrop") { S.tapPending = Date.now(); S.convoStart = Date.now(); S.convoReason = "tap"; }
  else if (!S.voice.open) converse("tap");
  else if (Date.now() - (S.lastTapEnd || 0) > 1500) { S.lastTapEnd = Date.now(); log("hanging up: tapped"); endWhenQuiet(); }   // tap while she's talking with you: hang up
});
$("dots").addEventListener("click", () => {
  S.muted = !S.muted; $("dots").classList.toggle("muted", S.muted); log(S.muted ? "muted (the dots were tapped)" : "unmuted");
  S.voice?.mic.getAudioTracks().forEach((t) => (t.enabled = !S.muted));
  if (S.muted) S.voice?.stop("muted"); flash(S.muted ? pr("Not listening. Tap the dots to turn {his} ears back on.") : "Listening again.");
});

// The installed characters are listed in characters/index.json (the client cannot list folders).
// If that fetch fails, the dropdown just holds whoever is in the frame now.
let characterList = null;
function fillCharacterList() {
  const sel = $("set-character");
  const put = (list) => {
    if (!list.some((c) => c.id === config.character)) list = [{ id: config.character, name: config.character }, ...list];
    sel.innerHTML = list.map((c) => `<option value="${c.id}"></option>`).join("");
    [...sel.options].forEach((op, i) => (op.textContent = list[i].name));
    sel.value = config.character;
  };
  if (characterList) return put(characterList);
  fetch("characters/index.json").then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((list) => { characterList = list; put(list); })
    .catch(() => put([]));
}

function openSettings() {
  applyPronouns();
  const p = $("settings"); p.hidden = false;
  $("set-name").value = config.characterName; $("set-wake").value = config.wakeMode; $("set-names").value = config.wakeNames.join(", ");
  $("set-musename").value = config.museName || "Muse"; $("set-smart").checked = config.smart !== false; $("set-focus").checked = config.focus !== false; $("set-transcripts").checked = config.transcripts !== false; $("set-token").value = config.deviceToken; $("set-lat").value = config.lat; $("set-lon").value = config.lon; $("set-min").value = config.dailyMinutes; $("set-quiet-start").value = config.quietStart; $("set-muse").value = config.museAccess || ""; $("set-museon").checked = !!config.museOn; $("set-volume").value = config.volume ?? 100; $("volume-val").textContent = `${config.volume ?? 100}%`; $("set-voiceunlock").checked = !!config.voiceUnlock; showVoices(); $("muse-status").textContent = (S.health?.muse || []).length ? `Muse bridges on the server: ${S.health.muse.join(", ")}.` : "No Muse bridge set up on the server yet."; $("set-quiet-end").value = config.quietEnd; $("set-debug").checked = config.debug; $("set-debugcam").checked = !!config.debugCam; $("set-camrot").value = String(config.camRotate ?? "auto"); $("set-camflip").checked = !!config.camFlip;
  $("set-persona").value = config.persona; $("set-brain").value = config.brain; fillCharacterList();
  // labels from measuring each voice's pitch: some read clearly female, some male, two depend on her speaking style
  // OpenAI doesn't publish descriptions of its voices; these are by ear. Use "Hear it" with the portrait's style to judge.
  const VOICES = [["coral", "female, warm and friendly"], ["marin", "female, clear and natural"], ["sage", "female, calm and breathy"], ["ballad", "low and expressive, takes a woman's style well"], ["shimmer", "low and clear, often sounds male"],
    ["alloy", "neutral, even"], ["ash", "male, clear, a little rasp"], ["cedar", "male, natural and warm"], ["echo", "male, soft and warm"], ["verse", "male, bright and expressive"],
    ["onyx", "male, the deepest (untested live, falls back to cedar)"], ["fable", "male, British storyteller (untested live, falls back to cedar)"], ["nova", "female, bright and young (untested live, falls back to cedar)"]];
  $("set-voice").innerHTML = VOICES.map(([v, d]) => `<option value="${v}">${v}: ${d}${v === (character.meta.voice || "marin") ? pr(" ({his} default)") : ""}</option>`).join("");
  $("set-voice").value = config.voice || character.meta.voice || "marin";
  const outfits = character.meta.outfits || [];
  $("set-outfit").innerHTML = outfits.map((o) => `<option value="${o.id}"></option>`).join("") + (outfits.length > 1 ? `<option value="daily">A different one each day</option>` : "");
  [...$("set-outfit").options].forEach((op, i) => { if (outfits[i]) op.textContent = outfits[i].name; });
  $("set-outfit").disabled = outfits.length < 2; $("set-outfit").value = character.outfitChoice && [...$("set-outfit").options].some((o) => o.value === character.outfitChoice) ? character.outfitChoice : character.outfit?.id || "";
  $("rig-info").textContent = character.rig ? `Face: ${character.rigSource}.` : pr("Face: not marked yet, so {she} {is} guessing where {his} eyes are.");
  $("usage").textContent = "";
  const people = Object.values(memory.mem.people);
  $("people").innerHTML = people.length ? "" : "<i>Nobody yet. Walk up and introduce yourself.</i>";
  for (const person of people) {
    const row = document.createElement("div"); row.className = "row";
    row.innerHTML = `<b></b><span></span><button>Forget</button>`;
    row.children[0].textContent = person.name; row.children[1].textContent = `${person.facts.length} notes, ${(memory.mem.faces[person.name.toLowerCase()] || []).length} face samples`;
    row.children[2].onclick = () => { if (confirm(`Forget ${person.name} and their saved notes and face?`)) { memory.forgetPerson(person.name); openSettings(); } };
    $("people").appendChild(row);
  }
  $("usage").textContent = `${memory.minutesToday().toFixed(1)} of ${config.dailyMinutes} minutes used today · ${memory.mem.diary.length} diary entries`;
  settingsUI.open(BUILD, `Thinking model: ${S.health.llm || "not connected"}. Backup: ${S.health.backup ? "on" : "off"}.`);
  $("sheet").textContent = memory.mem.sheet || pr("Nothing yet. This fills in after {his} first nightly tidy.");
  $("diary").textContent = memory.mem.diary.slice(-6).reverse().map((d) => `${new Date(d.t).toLocaleDateString()} with ${d.who.join(", ") || "someone"}: ${d.text}`).join("\n") || "No conversations yet.";
}
$("set-save").onclick = () => {
  if (!settingsUI.validate()) return;
  settingsUI.saved();
  const newChar = $("set-character").value.trim() || "ruby";
  if (newChar !== config.character) {        // a new character brings its own name, wake names and persona
    saveConfig({ character: newChar, characterName: undefined, wakeNames: undefined, persona: undefined }); location.reload(); return;
  }
  const m = character.meta, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const names = $("set-names").value.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  saveConfig({ voice: undefined, voices: { ...(config.voices || {}), [config.character]: $("set-voice").value === (m.voice || "marin") ? undefined : $("set-voice").value }, characterName: $("set-name").value.trim() === m.name ? undefined : $("set-name").value.trim(),
    wakeNames: same(names, m.wakeNames) ? undefined : names, persona: $("set-persona").value === m.persona ? undefined : $("set-persona").value });
  applyCharacter(m); applyPronouns();
  saveConfig({ focus: $("set-focus").checked, smart: $("set-smart").checked, transcripts: $("set-transcripts").checked, museName: $("set-musename").value.trim() || "Muse", wakeMode: $("set-wake").value, deviceToken: $("set-token").value.trim(), lat: +$("set-lat").value, lon: +$("set-lon").value, dailyMinutes: +$("set-min").value, quietStart: $("set-quiet-start").value || "00:00", museAccess: $("set-muse").value.trim(), volume: +$("set-volume").value || 100, museOn: $("set-museon").checked, voiceUnlock: $("set-voiceunlock").checked, quietEnd: $("set-quiet-end").value || "06:30", debug: $("set-debug").checked, debugCam: $("set-debugcam").checked, camRotate: $("set-camrot").value, camFlip: $("set-camflip").checked, brain: $("set-brain").value });
  if (config.museOn) S.startTape?.();
  applyDebugCam(); applyCamera();
  $("settings").hidden = true; $("debug").hidden = !config.debug; refreshWeather();
};
// Reload without restarting the tablet: picks up the newest build in a few seconds (unsaved settings changes are lost).
$("set-reload").onclick = () => { if (settingsUI.close()) { $("settings").hidden = true; location.reload(); } };
// Settings > Setup > Troubleshooting: run one web lookup and show exactly what came back.
$("set-testlookup").onclick = async () => {
  const q = prompt("What should I look up?", "today's top news headlines"); if (!q) return;
  const msg = $("testlookup-msg"), t0 = Date.now(); msg.textContent = `Looking up: ${q}...`;
  try {
    const r = await fetch("api/lookup", { method: "POST", headers: { "content-type": "application/json", "x-device-token": config.deviceToken || "" },
      body: JSON.stringify({ query: q, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }) });
    const d = await r.json().catch(() => ({})), secs = ((Date.now() - t0) / 1000).toFixed(1);
    msg.textContent = d.ok ? `Works (${d.model}, ${secs}s): ${d.answer}` : `Failed (${r.status}, ${secs}s): ${(d.tried?.length ? d.tried.join(" | ") : d.error) || "no details"}`;
  } catch (e) { msg.textContent = "Failed: " + e.message; }
};
$("set-close").onclick = () => { if (!settingsUI.close()) return; $("settings").hidden = true; applyVolume(); };
function applyDebugCam() { $("debugcam").hidden = !config.debugCam; if (S.vision) S.vision.debugCanvas = config.debugCam ? $("debugcam") : null; }
function applyCamera() { if (S.vision) S.vision.setRotate(config.camRotate, config.camFlip, config.camCenter); }
$("set-camcenter").onclick = () => {
  const c = S.vision?.centerOnMe();
  if (c == null) { $("camcenter-msg").textContent = pr("I can't see your face. Step in front of {her} and try again."); return; }
  saveConfig({ camCenter: c }); $("camcenter-msg").textContent = pr(`Done. Straight ahead is now ${c.toFixed(2)} in {his} camera.`);
};
$("set-camreset").onclick = () => { S.vision?.forgetAutoRotation(); $("set-camrot").value = "auto"; };

// ---- Silent demo: loops through every glance, mood, mouth shape and outfit. No mic, camera or talking.
// Settings > "Silent demo", or press D. Tap the painting (or press D again) to stop.
const DEMO = [
  ["Glancing left", 1.6, { gaze: [-1, 0] }], ["Glancing right", 1.6, { gaze: [1, 0] }], [pr("Rolling {his} eyes"), 1.8, { mood: "exasperated", gaze: [0, 0] }],
  ["Blinking", 1.4, { mood: "neutral", blink: true }],
  ["Amused", 2, { mood: "amused" }], ["Surprised", 2, { mood: "surprised" }], ["Skeptical", 2, { mood: "skeptical" }],
  ["Stern", 2, { mood: "stern" }], ["Sleepy", 2, { mood: "sleepy" }], ["Warm", 1.6, { mood: "warm" }],
  ["Mouth: slightly open", 1.3, { mood: "neutral", vis: { slight: 0.8 } }], ["Mouth: ah", 1.3, { vis: { wide: 0.9 } }],
  ["Mouth: oo", 1.3, { vis: { round: 0.85 } }], ["Mouth: ee", 1.3, { vis: { ee: 0.85 } }],
  ["Talking", 5, { talk: true, mood: "warm" }], ["Talking and glancing", 4, { talk: true, mood: "amused", sweep: true }],
  ["Outfits", 0, { outfits: true }],
];
let demoI = 0, demoT = 0, demoOutfit = 0, syll = { t: 0, v: {} };
function startDemo() {
  $("settings").hidden = true; $("splash").hidden = true;
  if (!S.loopRunning) {      // demo before she was woken up: run just the painting, no camera or mic
    S.loopRunning = true; let last = performance.now();
    const loop = (now) => { const dt = Math.min(0.1, (now - last) / 1000); last = now; if (S.demo) demoStep(dt); portrait.tick(now / 1000, dt); if (!booted) requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  } S.voice?.stop("demo"); S.demo = true; demoI = 0; demoT = 0; demoOutfit = 0;
  S.demoStartOutfit = character.outfitChoice || character.outfit?.id || "";
  portrait.setAwake(true); $("demo-label").hidden = false;
}
function stopDemo() {
  S.demo = false; $("demo-label").hidden = true; portrait.setViseme(null); portrait.setMouth(0); portrait.setExpression("neutral"); portrait.setAwake(false);
  if (S.demoStartOutfit !== undefined && character.meta.outfits?.length) { $("set-outfit").value = S.demoStartOutfit || character.meta.outfit; $("set-outfit").onchange(); }
}
function demoStep(dt) {
  const [label, secs, d] = DEMO[demoI];
  if (d.outfits) {            // walk through every outfit, 1.8 seconds each, talking a little
    const list = character.meta.outfits || [];
    if (!list.length) { demoI = 0; demoT = 0; return; }
    if (demoT === 0) { $("set-outfit").value = list[demoOutfit].id; $("set-outfit").onchange(); }
    $("demo-label").textContent = `Outfit: ${list[demoOutfit].name}  (tap to stop)`;
    demoT += dt; talk(dt, 0.5);
    if (demoT > 1.8) { demoT = 0; demoOutfit++; if (demoOutfit >= list.length) { demoOutfit = 0; demoI = 0; } }
    return;
  }
  if (demoT === 0) {
    $("demo-label").textContent = label + "  (tap to stop)";
    if (d.mood) portrait.setExpression(d.mood);
    if (d.gaze) portrait.setGaze(...d.gaze);
    if (d.blink) { portrait.blinkT = 0; portrait.nextBlink = 99; }
    if (!d.vis && !d.talk) { portrait.setViseme(null); portrait.setMouth(0); }
  }
  if (d.vis) { const v = { slight: 0, wide: 0, round: 0, ee: 0, ...d.vis }; portrait.setViseme(v); portrait.setMouth(Math.max(...Object.values(v))); }
  if (d.talk) talk(dt, 1);
  if (d.sweep) portrait.setGaze(Math.sin(demoT * 1.3), 0);
  portrait.nextBlink = d.blink ? 99 : Math.min(portrait.nextBlink, 4);
  demoT += dt;
  if (demoT >= secs) { demoT = 0; demoI = (demoI + 1) % DEMO.length; }
}
// fake syllables: a new mouth shape every 90 to 200 ms, with little pauses
function talk(dt, amount) {
  syll.t -= dt;
  if (syll.t <= 0) {
    const pause = Math.random() < 0.18, r = Math.random(), big = Math.random() < 0.2;
    const open = pause ? 0 : (big ? 0.78 + Math.random() * 0.2 : 0.2 + Math.random() * 0.45) * amount;
    syll.v = { slight: 0, wide: 0, round: 0, ee: 0 }; syll.v[r < 0.7 ? "slight" : r < 0.85 ? "round" : "ee"] = open;
    syll.t = pause ? 0.2 + Math.random() * 0.25 : 0.15 + Math.random() * 0.13;
  }
  portrait.setViseme(syll.v); portrait.setMouth(Math.max(...Object.values(syll.v)));
}
$("set-demo").onclick = startDemo;
// laptop shortcuts: S opens settings, D toggles the silent demo
addEventListener("keydown", (e) => {
  if (!$("settings").hidden || e.target.matches?.("input, textarea, select")) return;
  if (e.key === "s" || e.key === "S") openSettings();
  if (e.key === "d" || e.key === "D") S.demo ? stopDemo() : startDemo();
});

// ---- outfits switch live, voices can be auditioned
$("set-outfit").onchange = async () => {
  const choice = $("set-outfit").value, outfit = pickOutfit(character.meta, choice);
  try {
    const { image, extras } = await loadOutfitImages(character.id, outfit);
    Object.assign(character, { image, extras, outfit, outfitChoice: choice });
    portrait.setImage(image, character.rig || guessRig(image), extras);
    saveOutfit(character.id, choice); config.outfitDesc = outfit.desc || "";
  } catch (e) { flash("Could not load that outfit: " + e.message); }
};
$("set-hear").onclick = async () => {
  const btn = $("set-hear"); btn.disabled = true; btn.textContent = "...";
  try {
    const r = await fetch("api/preview-voice", { method: "POST", headers: { "content-type": "application/json", "x-device-token": config.deviceToken || "" },
      body: JSON.stringify({ voice: $("set-voice").value, style: config.voiceStyle, text: `Good afternoon. I am ${config.characterName}, and I daresay you have kept me waiting.` }) });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.status);
    const a = new Audio(URL.createObjectURL(await r.blob())); a.volume = (+$("set-volume").value || 100) / 100; await a.play(); a.onended = () => { btn.disabled = false; btn.textContent = "Hear it"; };
  } catch (e) { flash("Couldn't play a sample: " + e.message); btn.disabled = false; btn.textContent = "Hear it"; }
};

// ---- Mark the face: six taps on the painting. Needed for animals; also fixes a bad automatic guess.
const MARK_STEPS = ["the outer corner of the eye on the LEFT of the picture", "the inner corner of that same eye", "the inner corner of the eye on the RIGHT of the picture", "the outer corner of that eye", "the LEFT corner of the mouth", "the RIGHT corner of the mouth"];
let marking = null;
function startMarking() { $("settings").hidden = true; marking = []; S.marking = true; portrait.setAwake(false); showMarkStep(); }
function showMarkStep() { $("mark").hidden = false; $("mark-text").textContent = `Tap ${MARK_STEPS[marking.length]} (${marking.length + 1} of 6)`; }
$("mark").addEventListener("pointerup", (e) => {
  if (!marking) return;
  if (e.target.id === "mark-cancel") { marking = null; S.marking = false; $("mark").hidden = true; $("mark").querySelectorAll(".markdot").forEach((d) => d.remove()); return; }
  if (e.target.closest("#mark-bar")) return;
  marking.push(portrait.screenToImage(e.clientX, e.clientY));
  const dot = document.createElement("div"); dot.className = "markdot"; dot.style.left = e.clientX + "px"; dot.style.top = e.clientY + "px"; $("mark").appendChild(dot);
  if (marking.length < 6) return showMarkStep();
  const rig = rigFromTaps(marking); marking = null; S.marking = false;
  $("mark").hidden = true; $("mark").querySelectorAll(".markdot").forEach((d) => d.remove());
  saveRig(character.id, rig, character.meta); character.rig = rig; character.rigSource = "marked on this tablet";
  portrait.setImage(character.image, rig, character.extras);
  log("rig for", character.id, JSON.stringify(rig));
  flash(pr("Face marked. Watch {her} blink and talk. If it looks off, mark it again."));
  portrait.setExpression("surprised"); setTimeout(() => portrait.setExpression("neutral"), 1200);
});
$("set-mark").onclick = startMarking;
$("set-unmark").onclick = async () => { clearRig(character.id); flash("Cleared. Reloading to look for the face again."); setTimeout(() => location.reload(), 800); };
$("set-export").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([memory.exportMemory()], { type: "application/json" })); a.download = "portrait-memory.json"; a.click(); };
$("set-wipe").onclick = () => { if (confirm("Erase every face and memory?")) { memory.wipeMemory(); openSettings(); } };
// ---- volume: software only (the hardware buttons are sealed in the frame). Her voice plays through the <audio>
// element (OpenAI voice) or a gain node (pipeline voice); the mouth reads the sound before the volume, so it doesn't shrink.
// In Fully Kiosk with its JavaScript interface on, set the tablet's real volume instead: on Android a live voice call
// (which is what her voice is) plays on the "call" audio stream, which the page's own volume may not touch.
function applyVolume(v = (config.volume ?? 100) / 100) {
  v = Math.min(1, Math.max(0, v));
  const fully = window.fully;
  // Above FLOOR the tablet's own volume does the work. Below it (a whisper), the tablet stays at FLOOR and her voice is
  // turned down digitally on top, on a curve, since hearing is logarithmic: 5% on the slider is about 1/40 of FLOOR.
  const FLOOR = 0.3, quiet = v < FLOOR, digital = quiet ? (v / FLOOR) ** 2 : 1;
  if (fully?.setAudioVolume) {
    try { for (const stream of [0, 3]) fully.setAudioVolume(Math.round((quiet ? FLOOR : v) * 100), stream); $("voice").volume = 1; S.voice?.setVolume?.(digital, quiet); return quiet ? "tablet+digital" : "tablet"; }   // 0 = call, 3 = media
    catch (e) { log("Fully volume failed:", e.message); }
  }
  $("voice").volume = v; S.voice?.setVolume?.(quiet ? digital : v, quiet); return "page";
}
$("set-volume").oninput = () => { $("volume-val").textContent = `${$("set-volume").value}%`; applyVolume(+$("set-volume").value / 100); };
// ---- voice unlock: record a voiceprint (about 25 seconds of reading out loud)
function showVoices() {
  const v = memory.mem.voices || {}, names = Object.entries(v).map(([k, l]) => `${memory.voiceName(k)} (${l.length} recording${l.length > 1 ? "s" : ""})`);
  $("voice-status").textContent = names.length ? "Voices " + pr("{she} know{s}") + ": " + names.join(", ") + ". Record again from across the room for better recognition there." : "No voices recorded yet.";
}
$("set-voicerec").onclick = async () => {
  const name = $("set-voicename").value.trim();
  if (!name) return flash("Type whose voice it is first (the name " + pr("{she} know{s}") + " them by).");
  if (!S.startTape?.()) return flash("Wake " + pr("{her}") + " first (tap the painting), then record.");
  if (S.voice?.open) await S.voice.stop("recording a voice");
  const wasMuted = S.muted; S.muted = true; $("voicerec").hidden = false; $("voicerec-title").textContent = `${name}: read this out loud, at a normal volume`;
  let cancelled = false; $("voicerec-cancel").onclick = () => { cancelled = true; };
  const t0 = performance.now(), secs = 25;
  voiceid.load().catch(() => {});                       // fetch the model while they read
  for (let left = secs; left > 0 && !cancelled; left--) { $("voicerec-count").textContent = `Listening... ${left}`; await new Promise((r) => setTimeout(r, 1000)); }
  try {
    if (cancelled) return;
    $("voicerec-count").textContent = "Learning the voice...";
    const { samples, rate } = S.tape.since(t0);
    const print = await voiceid.enroll(await voiceid.to16k(samples, rate));
    memory.addVoice(name, print); saveConfig({ voiceUnlock: true }); $("set-voiceunlock").checked = true;
    flash(`Learned ${name}'s voice.`); log("voice learned:", name);
  } catch (e) { flash("Couldn't learn the voice: " + e.message); log("voice learn failed:", e.message); }
  finally { $("voicerec").hidden = true; S.muted = wasMuted; showVoices(); }
};
$("set-voiceforget").onclick = () => { if (confirm("Forget every recorded voice?")) { memory.forgetVoices(); showVoices(); } };
$("set-restore").onclick = async () => { flash((await memory.restore()) ? "Memory restored from backup." : "No backup found."); openSettings(); };
$("set-tidy").onclick = async () => { flash("Tidying..."); try { flash((await memory.tidy(true)) ? "Memory tidied." : "Nothing to tidy yet."); } catch (e) { flash("Tidy failed: " + e.message); } openSettings(); };
$("set-reset").onclick = () => { if (confirm("Reset device settings to their defaults?")) { resetConfig(); openSettings(); } };

// Browsers need one touch before they allow sound and the microphone. Kiosk browsers can skip this.
let booted = false;
$("splash").addEventListener("click", () => { if (!booted) { booted = true; boot(); } });
if (new URLSearchParams(location.search).has("autostart")) { booted = true; boot(); }
if (new URLSearchParams(location.search).has("demo")) startDemo();
if (new URLSearchParams(location.search).has("settings")) openSettings();   // localhost:8787/?settings   // localhost:8787/?demo
window.portraitDebug = { S, portrait, memory, config, tools };

// ---- updates: every few minutes, check whether a new version was deployed; reload when nobody is talking to her
const UPDATE_EVERY = 5 * 60e3;
let appSig = null, updatePending = false;
async function versionSignature() {
  const base = `characters/${character.id}/`;
  const files = ["index.html", "settings.css", "js/settings-ui.js", ...["app", "painted", "vision", "voice", "memory", "config", "characters", "cascade"].map((m) => `js/${m}.js`),
    base + "character.json", character.meta.face ? base + character.meta.face : null, character.meta.face ? base + character.meta.face.replace(/[^/]*$/, "atlas.png") : null,
    character.outfit?.image ? base + character.outfit.image : null].filter(Boolean);
  const parts = await Promise.all(files.map(async (f) => {
    const bin = f.endsWith(".png") || f.endsWith(".jpg");
    const r = await fetch(f + (f.includes("?") ? "&" : "?") + "v=" + Date.now(), { method: bin ? "HEAD" : "GET", cache: "no-store" });
    if (!r.ok) return f + ":missing";
    const tag = r.headers.get("etag");
    if (tag) return f + ":" + tag;
    if (bin) return f + ":" + (r.headers.get("last-modified") || r.headers.get("content-length") || "");
    const t = await r.text(); let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;   // small text file: hash it
    return f + ":" + t.length + ":" + h;
  }));
  return parts.join("|");
}
async function checkForUpdate() {
  try {
    const sig = await versionSignature();
    if (appSig === null) { appSig = sig; return; }
    if (sig !== appSig && !updatePending) { updatePending = true; log("new version found, will reload when she is free"); }
  } catch (e) { /* offline: try again next time */ }
}
function reloadIfFree() {
  if (!updatePending) return;
  const v = S.vision, someoneThere = v?.main && Date.now() - v.main.at < 60e3;
  if (S.voice?.open || S.busy || S.demo || S.marking || !$("settings").hidden || someoneThere) return;
  location.reload();
}
setTimeout(checkForUpdate, 20e3);
window.portraitUpdate = { check: checkForUpdate, reloadIfFree, get pending() { return updatePending; } };
setInterval(checkForUpdate, UPDATE_EVERY);
setInterval(reloadIfFree, 30e3);
