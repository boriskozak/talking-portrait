// Her memory: faces, dated facts about each person, a diary of conversations, and her own notes.
// It lives on the tablet (localStorage) and is backed up to your own server after every change.
import { config } from "./config.js";
const KEY = "portrait.memory.v1";
const blank = () => ({ people: {}, self: [], sheet: "", faces: {}, voices: {}, diary: [], older: "", stats: { day: "", seconds: 0 }, lastTidy: 0, updatedAt: 0 });
export const mem = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || "{}"));
const headers = () => ({ "content-type": "application/json", "x-device-token": config.deviceToken || "" });
let backupTimer;
const save = (quiet) => {
  mem.updatedAt = Date.now(); localStorage.setItem(KEY, JSON.stringify(mem));
  // Back up at most every 10 minutes (each backup is a write, and the free plan allows 1,000 a day).
  if (!quiet && !backupTimer) backupTimer = setTimeout(() => { backupTimer = null; backup(); }, Math.max(5000, 10 * 60e3 - (Date.now() - (save.lastBackup || 0))));
};
// "Lyla" and "Lila" are the same girl: a new name one letter off an existing person (same first letter, 4+ letters)
// goes to that person instead of starting a stranger with no face and no facts.
const lev = (a, b) => { const d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return d[b.length]; };
const keyOf = (name) => {
  const k = String(name || "").trim().toLowerCase();
  if (!k || typeof mem === "undefined" || mem.people[k] || k.length < 4) return k;
  return Object.keys(mem.people).find((o) => o.length >= 4 && o[0] === k[0] && lev(o, k) <= 1) || k;
};
const person = (name) => (mem.people[keyOf(name)] ??= { name: String(name).trim(), facts: [], visits: 0, lastSeen: 0, firstSeen: Date.now() });

export function rememberFact(name, fact, t = Date.now()) {
  const p = person(name); fact = String(fact).trim();
  if (!fact || p.facts.some((f) => f.text.toLowerCase() === fact.toLowerCase())) return "already known";
  p.facts.push({ t, text: fact }); if (p.facts.length > 60) p.facts.splice(0, p.facts.length - 60); save(); return "saved";
}
export function noteToSelf(note) { mem.self.push({ t: Date.now(), text: String(note).trim() }); if (mem.self.length > 80) mem.self.shift(); save(); return "noted"; }
export function sawPerson(name) { const p = person(name); if (Date.now() - p.lastSeen > 30 * 60e3) p.visits++; p.lastSeen = Date.now(); save(true); }
export function forgetPerson(name) {
  const k = keyOf(name); delete mem.people[k]; delete mem.faces[k]; if (mem.voices) delete mem.voices[k];
  mem.diary = mem.diary.filter((d) => !d.who.map(keyOf).includes(k)); save(); return "forgotten";
}
export function addFace(name, descriptor) {
  const k = keyOf(name); person(name);
  (mem.faces[k] ??= []).push(Array.from(descriptor, (v) => Math.round(v * 1e4) / 1e4));
  if (mem.faces[k].length > 18) mem.faces[k].shift(); save();   // re-learning adds looks (angles, light) rather than replacing them
}
// Voiceprints (for the Muse voice unlock). Up to 3 recordings per person, e.g. close up and from across the room.
export function addVoice(name, print) {
  const k = keyOf(name); person(name); mem.voices ??= {};
  (mem.voices[k] ??= []).push(print); if (mem.voices[k].length > 3) mem.voices[k].shift(); save();
}
export function forgetVoices() { mem.voices = {}; save(); }
export const voiceName = (k) => mem.people[k]?.name || k;
// Who is this face? Each person scores the average of their two closest saved looks. The winner has to be close
// (under 0.5), clearly closer than the runner-up, and, if we know their age, not obviously the wrong age for the
// camera's guess (a 40-year-old is never taken for an 8-year-old). Unsure means "don't know", and she asks.
export function matchFace(descriptor, age = null, threshold = 0.54) {
  const scores = [];
  for (const [k, list] of Object.entries(mem.faces)) {
    const ds = list.map((d) => { let sum = 0; for (let i = 0; i < d.length; i++) { const x = d[i] - descriptor[i]; sum += x * x; } return Math.sqrt(sum); }).sort((a, b) => a - b);
    if (!ds.length) continue;
    const p = mem.people[k], known = Number(p?.age);
    if (age != null && known > 0 && ((known < 14 && age > 24) || (known > 24 && age < 14))) continue;   // child vs adult: can't be them
    scores.push({ name: p?.name || k, d: ds.length > 1 ? (ds[0] + ds[1]) / 2 : ds[0] + 0.03 });
  }
  scores.sort((a, b) => a.d - b.d);
  matchFace.best = scores.slice(0, 2);   // for the live log, to tune these numbers on real faces
  const [a, b] = scores;
  matchFace.maybe = a && b && a.d < threshold && b.d < threshold + 0.04 && b.d - a.d < 0.04 ? [a.name, b.name] : null;   // e.g. two sisters
  if (!a || a.d > threshold || (b && b.d - a.d < 0.04)) return null;
  return a.name;
}
// Age and a short description ("adult woman, blonde"), told to her once, used for recognizing faces and in conversation.
export function setPersonDetails(name, { age, about } = {}) {
  const p = person(name);
  if (Number(age) > 0) p.age = Math.round(Number(age));
  if (about) p.about = String(about).trim().slice(0, 120);
  save(); return `saved: ${p.name}${p.age ? `, ${p.age}` : ""}${p.about ? `, ${p.about}` : ""}`;
}
export function addSeconds(sec) { const day = new Date().toDateString(); if (mem.stats.day !== day) mem.stats = { day, seconds: 0 }; mem.stats.seconds += sec; save(true); }
export function minutesToday() { return mem.stats.day === new Date().toDateString() ? mem.stats.seconds / 60 : 0; }
export function exportMemory() { return JSON.stringify(mem, null, 2); }
export function importMemory(text) { const data = JSON.parse(text); for (const k of Object.keys(mem)) delete mem[k]; Object.assign(mem, blank(), data); save(true); }
export function wipeMemory() { for (const k of Object.keys(mem)) delete mem[k]; Object.assign(mem, blank()); save(); }

// ---- backup to your own server, so a wiped tablet does not wipe her
export async function backup() {
  save.lastBackup = Date.now();
  try { const r = await fetch("api/memory", { method: "PUT", headers: headers(), body: JSON.stringify(mem) }); return r.ok; } catch { return false; }
}
export async function restore({ onlyIfEmpty = false } = {}) {
  if (onlyIfEmpty && (Object.keys(mem.people).length || mem.diary.length)) return false;
  try {
    const r = await fetch("api/memory", { headers: headers() }); if (!r.ok) return false;
    const data = await r.json(); if (data.empty || !data.people) return false;
    if (onlyIfEmpty || (data.updatedAt || 0) >= (mem.updatedAt || 0) || confirm("The backup is older than what is on this tablet. Restore it anyway?")) { importMemory(JSON.stringify(data)); return true; }
  } catch {}
  return false;
}

// ---- thinking about what happened (uses the server's text model, which can be Muse)
async function think(system, user) {
  const r = await fetch("api/chat", { method: "POST", headers: headers(), body: JSON.stringify({ json: true, messages: [{ role: "system", content: system }, { role: "user", content: user }] }) });
  const data = await r.json(); if (!r.ok) throw new Error(data.error || "thinking failed");
  const text = data.message?.content || "", a = text.indexOf("{"), b = text.lastIndexOf("}");
  return JSON.parse(text.slice(a, b + 1));
}

// After every real conversation: a diary entry, plus any facts she forgot to save while talking.
export async function reflect(lines, who) {
  if (lines.filter((l) => l.who === "them").length < 1 || lines.length < 2) return null;
  const names = [...new Set(who.filter(Boolean))];
  const out = await think(
    `You keep the private diary of ${config.characterName}, a talking portrait. Reply with JSON only: {"diary": "one or two plain sentences, past tense, saying who ${config.pronoun || "she"} talked with and what about", "facts": [{"person": "name", "fact": "one lasting fact worth knowing next time"}], "self": "an opinion or running joke ${config.pronoun || "she"} formed, or empty string"}. Only include facts that were actually said. Skip small talk. Use at most 4 facts.`,
    `People present: ${names.join(", ") || "unknown"}\nKnown already: ${names.map((n) => (mem.people[keyOf(n)]?.facts || []).map((f) => f.text).join("; ")).join(" | ") || "nothing"}\n\nConversation:\n${lines.map((l) => `${l.who === "her" ? config.characterName : names[0] || "Visitor"}: ${l.text}`).join("\n").slice(-6000)}`);
  if (out.diary) { mem.diary.push({ t: Date.now(), who: names, text: String(out.diary).trim() }); if (mem.diary.length > 400) mem.diary.shift(); }
  for (const f of out.facts || []) if (f?.person && f?.fact && mem.people[keyOf(f.person)]) rememberFact(f.person, f.fact);
  if (out.self) noteToSelf(out.self);
  save(); return out;
}

// Once a night: merge duplicate facts, fold old diary pages into a summary, and rewrite who she has become.
export async function tidy(force = false) {
  const now = new Date();
  if (!force && (now.getHours() < 3 || now.toDateString() === new Date(mem.lastTidy).toDateString())) return false;
  const crowded = Object.values(mem.people).filter((p) => p.facts.length > 12), cutoff = Date.now() - 30 * 864e5;
  const oldPages = mem.diary.filter((d) => d.t < cutoff);
  mem.lastTidy = Date.now(); save(true);
  if (!crowded.length && mem.self.length < 10 && !oldPages.length) return false;
  localStorage.setItem(KEY + ".beforeTidy", JSON.stringify(mem));                     // one step of undo
  const day = (t) => new Date(t).toISOString().slice(0, 10);
  const out = await think(
    `You tidy the memory of ${config.characterName}, a talking portrait. Reply with JSON only: {"people": {"name": [{"date": "YYYY-MM-DD", "fact": "..."}]}, "sheet": "four to six sentences describing who ${config.pronoun || "she"} has become: opinions, running jokes, how ${config.pronoun || "she"} feels about each person", "older": "one short paragraph summarizing the old diary pages"}. For each person merge duplicates and drop facts that newer ones replaced, keeping at most 12 and keeping the most recent date for each. Never invent anything.`,
    JSON.stringify({ people: Object.fromEntries(crowded.map((p) => [p.name, p.facts.map((f) => ({ date: day(f.t), fact: f.text }))])),
      current_sheet: mem.sheet, her_notes: mem.self.map((n) => ({ date: day(n.t), note: n.text })), earlier_summary: mem.older, old_diary_pages: oldPages.map((d) => ({ date: day(d.t), who: d.who, text: d.text })) }));
  for (const [name, facts] of Object.entries(out.people || {})) {
    const p = mem.people[keyOf(name)]; if (!p || !Array.isArray(facts) || !facts.length) continue;
    p.facts = facts.slice(0, 12).map((f) => ({ t: Math.min(Date.now(), (Date.parse(f.date) || Date.now()) + 17 * 36e5), text: String(f.fact) })).sort((a, b) => a.t - b.t);
  }
  if (out.sheet) { mem.sheet = String(out.sheet); mem.self = mem.self.slice(-6); }
  if (out.older && oldPages.length) { mem.older = String(out.older); mem.diary = mem.diary.filter((d) => d.t >= cutoff); }
  save(); return true;
}

const ago = (t) => { const m = (Date.now() - t) / 60e3; return m < 90 ? `${Math.max(1, Math.round(m))} minutes ago` : m < 2880 ? `${Math.round(m / 60)} hours ago` : m < 20160 ? `${Math.round(m / 1440)} days ago` : m < 86400 ? `${Math.round(m / 10080)} weeks ago` : `${Math.round(m / 43200)} months ago`; };
const when = (t) => `${new Date(t).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} (${ago(t)})`;

// The full briefing she gets at the start of each conversation.
export function buildInstructions({ present, reason, weather, dark, looks, maybe }) {
  const now = new Date();
  const lines = [config.persona, "", "RULE: you have the look_up tool and the morning papers at your disposal. Whenever anyone asks about news, headlines, sports scores or games, opening hours, prices, or anything else happening in the world, call look_up FIRST and answer from what it returns (except the weather right now and the time or date here: you already know those, from the lines about outside and right now, so answer at once; look up forecasts). Never say you cannot see, cannot know or cannot follow such things; you are a portrait, but a well-informed one.", "RULE: answer what was actually asked, plainly and first, then add your flair in a sentence. When asked about yourself (your friends, family, tastes, history), give real specifics consistent with your story; never dodge a question with a quip.", (config.focus !== false ? "Other people may be talking elsewhere in the room. Talk with the person in front of you; ignore side conversations and fragments that were clearly not said to you, and if what you heard was not for you, answer in at most three words. " : "") + "If someone asks to talk to another portrait (Lady Ruby, George or Mo), say a one-line in-character farewell and call switch_character.", ...(config.outfitDesc ? ["", `Today you are wearing ${config.outfitDesc}. Mention it only if it comes up, or if someone compliments you.`] : []), ...(config.voiceStyle ? ["", "How your voice sounds: " + config.voiceStyle] : []), "",
    "How you speak: out loud. One or two short sentences per turn, then stop and let them talk. A longer answer only if they ask for a story or an explanation. Never narrate what you are doing or thinking (no \"let me think\", no \"let me respond\"): call tools silently and just talk. No lists, no stage directions, no emoji. Children live here, so everything stays kind and suitable for a seven year old. If someone is upset or asks something serious, drop the act and be plainly helpful.",
    "You are a framed painting. You can see through a small camera and hear through a microphone. You cannot leave the frame or control anything in the house. If asked, be honest that your voice and thinking run through online services, and that faces and memories are kept on this device and in the family's own backup.",
    "Tools: use remember_fact whenever someone tells you something worth knowing next time. If you do not know who is in front of you, ask their name once, then call learn_face. Use set_expression freely. Use note_to_self when you form an opinion or a running joke, so you slowly become more yourself. Call end_conversation after goodbyes.",
    "Your memory below is dated. Refer back naturally (\"last week you told me\") when it fits, and never recite it as a list.",
    "", `Right now: ${now.toLocaleString("en-US", { weekday: "long", hour: "numeric", minute: "2-digit", month: "long", day: "numeric", year: "numeric" })}.`];
  if (weather) lines.push(`Outside it is ${weather}. Mention it only if it fits, and use it when asked about the weather or temperature right now.`);
  if (config.museOn) lines.push(`The household's Muse assistant (your ask_muse tool) is called ${config.museName || "Muse"}. Always call it by that name out loud, e.g. "One moment, I shall send word to ${config.museName || "Muse"}."`);
  if (dark) lines.push("The room is dark. Keep your voice low.");
  lines.push(reason === "switched" ? "You have just taken over the frame because someone asked for you. Announce yourself in one short, characterful line."
    : reason === "tap" ? "Someone just tapped your canvas. React to being poked, briefly, then see what they want."
    : reason === "name" ? "Someone across the room just said your name. Answer them."
    : "Someone just walked up to you. Greet them briefly, by name if you know them, and do not repeat a greeting you would have used earlier today.");
  const pk = keyOf(present);
  if (present) {
    const p = mem.people[pk];
    lines.push("", `In front of you: ${present}.` + (p ? ` You have met ${p.visits} times. Last seen ${p.lastSeen ? ago(p.lastSeen) : "never"}.` : ""));
  } else if (maybe) lines.push("", `In front of you: probably ${maybe[0]}, though it could be ${maybe[1]}; your eyes aren't sure. Greet them as ${maybe[0]} with a light touch of doubt (for instance "${maybe[0]}, is that you?"). If they say they're someone else, call learn_face with their real name so you know them next time.`);
  else lines.push("", "In front of you: nobody you recognize, or nobody in view." + (looks ? ` Someone is there who looks like ${looks}.` : ""));
  if (mem.sheet) lines.push("", "Who you have become:", mem.sheet);
  if (mem.self.length) lines.push("", "Your recent notes to yourself:", ...mem.self.slice(-8).map((n) => `- ${n.text} (${ago(n.t)})`));
  const everyone = Object.values(mem.people);
  if (everyone.length) {
    lines.push("", "What you know about the household:");
    for (const p of everyone) lines.push(`- ${p.name}${p.age || p.about ? ` (${[p.age && `age ${p.age}`, p.about].filter(Boolean).join(", ")})` : ""}: ${p.facts.slice(keyOf(p.name) === pk ? -14 : -6).map((f) => `${f.text} (${ago(f.t)})`).join("; ") || "nothing yet"}`);
  }
  const mine = present ? mem.diary.filter((d) => d.who.map(keyOf).includes(pk)).slice(-5) : [];
  const recent = mem.diary.slice(-4).filter((d) => !mine.includes(d));
  if (mine.length) lines.push("", `Your last conversations with ${present}:`, ...mine.map((d) => `- ${when(d.t)}: ${d.text}`));
  if (recent.length) lines.push("", "Other recent conversations:", ...recent.map((d) => `- ${when(d.t)}, with ${d.who.join(" and ") || "someone you did not recognize"}: ${d.text}`));
  if (mem.older) lines.push("", "Longer ago:", mem.older);
  return lines.join("\n");
}
