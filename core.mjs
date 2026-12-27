// Shared API logic for the Node server and the Cloudflare Worker.
// The OpenAI key never reaches the tablet. The tablet gets a short-lived key per conversation.
export const TOOLS = [
  { type: "function", name: "remember_fact", description: "Save one lasting fact about a person in the household (a like, a plan, something they told you). Use often. One fact per call.",
    parameters: { type: "object", properties: { person: { type: "string" }, fact: { type: "string" } }, required: ["person", "fact"] } },
  { type: "function", name: "set_person_details", description: "Save someone's age and a few words about them (e.g. 'girl', 'adult man', 'adult woman, blonde') when you're told. Helps you recognize faces correctly. One person per call.",
    parameters: { type: "object", properties: { name: { type: "string" }, age: { type: "number" }, about: { type: "string" } }, required: ["name"] } },
  { type: "function", name: "learn_face", description: "Call when the person in front of you is unknown and has just told you their name, so you recognize them next time. Also call it when someone tells you that you got their name wrong (\"I'm not Cleo, I'm Boris\"), or asks you to learn their face better.",
    parameters: { type: "object", properties: { name: { type: "string" } }, required: ["name"] } },
  { type: "function", name: "forget_person", description: "Erase a person's face and notes. Only when a grown-up clearly asks you to forget someone, and only after you have asked \"Are you sure? I will forget everything about them\" and they said yes. Never for jokes or games.",
    parameters: { type: "object", properties: { name: { type: "string" } }, required: ["name"] } },
  { type: "function", name: "set_expression", description: "Change your painted expression to match the moment.",
    parameters: { type: "object", properties: { mood: { type: "string", enum: ["neutral", "amused", "surprised", "skeptical", "warm", "sleepy", "stern", "exasperated"] } }, required: ["mood"] } },
  { type: "function", name: "look_up", description: "ALWAYS use this for news and headlines, sports scores and games, and anything else current. Looks it up on the web: anything current or public that you cannot know yourself, such as sports scores and schedules, news and headlines, opening hours, prices, film times, facts about the world since your youth. Call it on your own whenever someone asks about such things; anyone in the household may use it. Before calling, say one short in-character line such as 'Let me consult the morning papers.' Then pass the answer on briefly in your own voice. Not for personal matters (calendars, plans, messages).",
    parameters: { type: "object", properties: { query: { type: "string", description: "what to find out, as a full question, with names and places spelled out (e.g. 'Philadelphia Eagles game score today')" } }, required: ["query"] } },
  { type: "function", name: "switch_character", description: "Hand the frame to another portrait when someone asks (for example 'change to George', 'can we talk to Mo', 'bring back Lady Ruby'). Say a one-line in-character farewell first. Portraits: Lady Ruby, George, Mo.",
    parameters: { type: "object", properties: { character: { type: "string", description: "Lady Ruby, George or Mo" } }, required: ["character"] } },
  { type: "function", name: "set_volume", description: "Change how loudly you speak when someone asks you to speak up or be quieter. level is 1 to 100 (percent of the frame's full volume); 3 is a whisper, 15 is quiet, 50 is normal.",
    parameters: { type: "object", properties: { level: { type: "number" } }, required: ["level"] } },
  { type: "function", name: "note_to_self", description: "Record a small change in your own character: an opinion formed, a running joke, a habit. This is how you grow over time.",
    parameters: { type: "object", properties: { note: { type: "string" } }, required: ["note"] } },
  { type: "function", name: "end_conversation", description: "Call after saying goodbye, or when the person has clearly walked away or finished.",
    parameters: { type: "object", properties: {} } },
];

// Web lookups for the look_up tool: OpenAI's hosted web search (Responses API), answered in a couple of spoken
// sentences. SEARCH_MODEL picks the model; if one is refused (retired, not on this account) the next is tried.
const SEARCH_MODELS = (env) => [env.SEARCH_MODEL, "gpt-4.1-mini", "gpt-5-mini", "gpt-4o-mini"].filter((m, i, a) => m && a.indexOf(m) === i);
export const spokenText = (data) => {
  const parts = [];
  for (const item of data?.output || []) if (item.type === "message") for (const c of item.content || []) if (c.type === "output_text" && c.text) parts.push(c.text);
  return parts.join(" ").replace(/\(\[[^\]]*\]\([^)]*\)\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/https?:\/\/\S+/g, "").replace(/[*_#`]/g, "")
    .replace(/(?:^|\s)(?:see|visit|check)\s+(?:for more(?: information| details)?|here)?\s*\./gi, "").replace(/\s+([.,!?;:])/g, "$1").replace(/\(\s*\)/g, "").replace(/\s+/g, " ").trim();
};
async function webLookup(env, query, timezone) {
  const key = env.OPENAI_API_KEY;
  if (!key) return { ok: false, error: "no OpenAI key on the server" };
  const now = new Date().toLocaleString("en-US", { timeZone: timezone || "America/New_York", dateStyle: "full", timeStyle: "short" });
  const tool = { type: "web_search", user_location: { type: "approximate", country: "US", ...(timezone ? { timezone } : {}) } };
  let last = ""; const tried = [];
  for (const model of SEARCH_MODELS(env)) {
    try {
      const r = await fetch("https://api.openai.com/v1/responses", { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, signal: AbortSignal.timeout(25e3),
        body: JSON.stringify({ model, tools: [tool], tool_choice: "required", max_output_tokens: 1200, ...(/^gpt-5|^o\d/.test(model) ? { reasoning: { effort: "low" } } : {}),
          instructions: `It is ${now}. Search the web and answer the question in at most three short sentences that will be read aloud: plain words, no links, no lists, no citations. Give the specific facts (scores, times, names, dates). If it hasn't happened yet or you can't find it, say so plainly.`,
          input: query }) });
      const data = await r.json().catch(() => ({}));
      if (r.ok) { const answer = spokenText(data).slice(0, 1200); if (answer) return { ok: true, answer, model }; last = `${model}: no answer (${data.status || "?"}${data.incomplete_details?.reason ? ", " + data.incomplete_details.reason : ""})`; tried.push(last); continue; }
      last = `${model}: ${data?.error?.message || "search said " + r.status}`; tried.push(last);
      if (r.status === 401 || /insufficient permissions|missing scopes/i.test(last) || ![400, 403, 404].includes(r.status)) break;   // a model the account can't use: try the next; a key problem: stop
    } catch (e) { last = `${model}: ${e.name === "TimeoutError" ? "the search took too long" : String(e.message || e)}`; tried.push(last); break; }
  }
  // Fallback: Chat Completions search models (always search). Different endpoint, different key permission, so a key
  // that can't use the Responses API may still get an answer here.
  for (const model of [env.SEARCH_CHAT_MODEL, "gpt-5-search-api", "gpt-4o-mini-search-preview"].filter((m, i, a) => m && a.indexOf(m) === i)) {
    try {
      const r = await fetch("https://api.openai.com/v1/chat/completions", { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, signal: AbortSignal.timeout(45e3),
        body: JSON.stringify({ model, web_search_options: { user_location: { type: "approximate", approximate: { country: "US", ...(timezone ? { timezone } : {}) } } },
          messages: [{ role: "system", content: `It is ${now}. Answer in at most three short sentences that will be read aloud: plain words, no links, no lists, no citations. Give the specific facts. If you can't find it, say so plainly.` }, { role: "user", content: query }] }) });
      const data = await r.json().catch(() => ({}));
      const text = data?.choices?.[0]?.message?.content;
      if (r.ok && text) { const answer = spokenText({ output: [{ type: "message", content: [{ type: "output_text", text }] }] }).slice(0, 1200); if (answer) return { ok: true, answer, model }; }
      tried.push(`${model}: ${data?.error?.message || (r.ok ? "no answer" : "search said " + r.status)}`);
      if (r.ok || ![400, 403, 404].includes(r.status)) break;
    } catch (e) { tried.push(`${model}: ${e.name === "TimeoutError" ? "the search took too long" : String(e.message || e)}`); break; }
  }
  return { ok: false, error: last.slice(0, 300), tried: tried.map((t) => t.slice(0, 300)) };
}

// Only offered when the server has a Muse bridge set up (MUSE_BRIDGES secret). The app decides who may use it from
// the face in front of her, so the kids can't ask someone else's Muse anything.
export const MUSE_TOOL = { type: "function", name: "ask_muse",
  description: "Ask the household's Muse assistant. Call it on your own, without being told to, whenever someone asks something you cannot answer from what you already know: the person's own schedules and times (practices, appointments, pickups), their calendar, plans, reminders, messages. For public things (scores, news, opening hours) use look_up instead. They never need to say the word Muse. If you already know the answer from your notes, just answer. Before calling, say one short line such as 'One moment, I shall send word.' The app checks who is asking (by face, or by voice when nobody it knows is in view) and may refuse; if it refuses, decline graciously and never guess the answer.",
  parameters: { type: "object", properties: { question: { type: "string", description: "the question, written out in full as the person would ask Muse" } }, required: ["question"] } };
function museBridges(env) { try { const b = JSON.parse(env.MUSE_BRIDGES || "{}"); return b && typeof b === "object" ? b : {}; } catch { return {}; } }
// Muse is offered only when the server has a bridge AND the frame's own Muse switch is on (body.muse === true).
const toolsFor = (env, body = {}) => (body.muse === true && Object.keys(museBridges(env)).length ? [...TOOLS, MUSE_TOOL] : TOOLS);

const VOICES = ["alloy","ash","ballad","coral","echo","sage","shimmer","verse","marin","cedar","fable","onyx","nova"];   // the last three: not sure live conversations take them, so a refused voice falls back to cedar
const pickVoice = (env, v) => (VOICES.includes(v) ? v : env.VOICE || "marin");

const focus = (body) => body.focus !== false && !body.eavesdrop;
export function sessionConfig(env, body) {
  return {
    type: "realtime",
    // The listening session becomes the conversation when she hears her name, so it uses the sharper model too when asked.
    model: body.smart === true ? env.REALTIME_MODEL_SMART || "gpt-realtime-2.1" : env.REALTIME_MODEL || "gpt-realtime-2.1-mini",
    instructions: String(body.instructions || "").slice(0, 20000),
    output_modalities: ["audio"],
    max_output_tokens: 600,                                         // a safety cap so she can never ramble for minutes
    audio: {
      input: {
        // Listening for her name: across-the-room pickup. In a conversation with "focus" on (the default): tuned for the
        // person close in front, and a higher bar before speech counts, so background voices don't start turns or cut her off.
        noise_reduction: { type: focus(body) ? "near_field" : "far_field" },
        // the portraits' names, so a short one like "Mo" isn't written down as "man", "Mel" or "mouse"
        transcription: { model: env.TRANSCRIBE_MODEL || "gpt-4o-mini-transcribe", language: "en", },   // no name hint here either: it got read back into the transcript ("Names that may be said: ...")
        turn_detection: { type: "server_vad", create_response: !body.eavesdrop, interrupt_response: true, silence_duration_ms: 600, ...(focus(body) ? { threshold: 0.7 } : {}) },
      },
      output: { voice: pickVoice(env, body.voice) },
    },
    tools: toolsFor(env, body),
    tool_choice: "auto",
  };
}

const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

// The thinking model for memory work (and for whole conversations in "pipeline" mode) is any OpenAI-compatible
// chat endpoint. Point LLM_BASE_URL / LLM_API_KEY / LLM_MODEL at Meta's Model API to spend Muse tokens instead.
const llm = (env) => ({ base: (env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, ""), key: env.LLM_API_KEY || env.OPENAI_API_KEY, model: env.LLM_MODEL || "gpt-6-luna" });
const stt = (env) => ({ base: (env.STT_BASE_URL || env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, ""), key: env.STT_API_KEY || env.LLM_API_KEY || env.OPENAI_API_KEY, model: env.STT_MODEL || "gpt-4o-mini-transcribe" });
const tts = (env) => ({ base: (env.TTS_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, ""), key: env.TTS_API_KEY || env.OPENAI_API_KEY, model: env.TTS_MODEL || "", voice: env.TTS_VOICE || env.VOICE || "marin" });
const chatTools = (env, body) => toolsFor(env, body).map(({ name, description, parameters }) => ({ type: "function", function: { name, description, parameters } }));

export async function handleApi(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/")) return null;
  if (env.DEVICE_TOKEN && request.headers.get("x-device-token") !== env.DEVICE_TOKEN) return json({ error: "bad device token" }, 401);
  if (url.pathname === "/api/health") return json({ ok: true, brain: env.BRAIN || "realtime", realtime: env.REALTIME_MODEL || "gpt-realtime-2.1-mini", llm: llm(env).model, llmHost: new URL(llm(env).base).host, cloudVoice: !!tts(env).model, backup: !!env.STORE, muse: Object.keys(museBridges(env)), key: !!(env.OPENAI_API_KEY || env.LLM_API_KEY) });
  if (url.pathname === "/api/chat" && request.method === "POST") {
    const L = llm(env); if (!L.key) return json({ error: "no LLM key set on the server" }, 500);
    const body = await request.json().catch(() => ({}));
    const payload = { model: L.model, messages: (body.messages || []).slice(-80) };
    if (body.tools) { payload.tools = chatTools(env, body); payload.tool_choice = "auto"; }
    if (body.json) payload.response_format = { type: "json_object" };
    const r = await fetch(`${L.base}/chat/completions`, { method: "POST", headers: { authorization: `Bearer ${L.key}`, "content-type": "application/json" }, body: JSON.stringify(payload) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) return json({ error: "the thinking model refused", status: r.status, detail: data }, 502);
    return json({ message: data.choices?.[0]?.message || { role: "assistant", content: "" } });
  }
  if (url.pathname === "/api/transcribe" && request.method === "POST") {
    const S = stt(env); if (!S.key) return json({ error: "no speech key set on the server" }, 500);
    const audio = await request.arrayBuffer(); const type = request.headers.get("content-type") || "audio/webm";
    const form = new FormData(); form.append("model", S.model); form.append("file", new Blob([audio], { type }), "speech." + (type.includes("mp4") ? "mp4" : type.includes("ogg") ? "ogg" : "webm"));
    const r = await fetch(`${S.base}/audio/transcriptions`, { method: "POST", headers: { authorization: `Bearer ${S.key}` }, body: form });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) return json({ error: "transcription failed", status: r.status, detail: data }, 502);
    return json({ text: data.text || "" });
  }
  if (url.pathname === "/api/speak" && request.method === "POST") {
    const T = tts(env); if (!T.model || !T.key) return json({ error: "no cloud voice configured" }, 501);
    const body = await request.json().catch(() => ({}));
    const r = await fetch(`${T.base}/audio/speech`, { method: "POST", headers: { authorization: `Bearer ${T.key}`, "content-type": "application/json" }, body: JSON.stringify({ model: T.model, voice: VOICES.includes(body.voice) ? body.voice : T.voice, input: String(body.text || "").slice(0, 2000), response_format: "mp3", ...(body.style && /mini-tts/.test(T.model) ? { instructions: String(body.style).slice(0, 1000) } : {}) }) });
    if (!r.ok) return json({ error: "voice failed", status: r.status }, 502);
    return new Response(r.body, { status: 200, headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
  }
  if (url.pathname === "/api/preview-voice" && request.method === "POST") {
    // a short sample in the chosen voice, read with her speaking style, so settings can audition voices
    const key = env.TTS_API_KEY || env.OPENAI_API_KEY; if (!key) return json({ error: "no OpenAI key on the server" }, 500);
    const body = await request.json().catch(() => ({}));
    const r = await fetch(`${tts(env).base}/audio/speech`, { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ model: env.PREVIEW_TTS_MODEL || "gpt-4o-mini-tts", voice: VOICES.includes(body.voice) ? body.voice : "marin", input: String(body.text || "Good afternoon. I daresay you have kept me waiting.").slice(0, 400), instructions: String(body.style || "").slice(0, 1000), response_format: "mp3" }) });
    if (!r.ok) return json({ error: "preview failed", status: r.status }, 502);
    return new Response(r.body, { status: 200, headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
  }
  if (url.pathname === "/api/memory") {
    if (!env.STORE) return json({ error: "no backup storage configured" }, 501);
    if (request.method === "GET") { const v = await env.STORE.get(); return v ? new Response(v, { headers: { "content-type": "application/json", "cache-control": "no-store" } }) : json({ empty: true }); }
    if (request.method === "PUT") { const text = await request.text(); if (text.length > 4e6) return json({ error: "too large" }, 413); try { JSON.parse(text); } catch { return json({ error: "not valid JSON" }, 400); } await env.STORE.put(text); return json({ ok: true, bytes: text.length }); }
  }
  // Transcripts (for debugging): one record per conversation, kept 30 days, read back with the device token.
  if (url.pathname === "/api/transcript" && request.method === "POST") {
    if (!env.TRANSCRIPTS) return json({ ok: false, error: "no storage" }, 501);
    const text = await request.text(); if (text.length > 200e3) return json({ ok: false, error: "too large" }, 413);
    let rec; try { rec = JSON.parse(text); } catch { return json({ ok: false, error: "bad json" }, 400); }
    const at = new Date(Number(rec.startedAt) || Date.now());
    await env.TRANSCRIPTS.put(`t:${at.toISOString().slice(0, 10)}:${at.getTime()}:${Math.random().toString(36).slice(2, 6)}`, JSON.stringify(rec));
    return json({ ok: true });
  }
  if (url.pathname === "/api/transcripts" && request.method === "GET") {
    if (!env.TRANSCRIPTS) return json({ ok: false, error: "no storage" }, 501);
    const days = Math.min(30, Math.max(1, Number(url.searchParams.get("days")) || 2)), out = [];
    for (let i = 0; i < days; i++) {
      const day = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
      for (const key of await env.TRANSCRIPTS.list(`t:${day}:`)) { const v = await env.TRANSCRIPTS.get(key); if (v) try { out.push(JSON.parse(v)); } catch {} }
    }
    out.sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
    return json({ ok: true, conversations: out });
  }
  // Live diagnostics: the frame sends its log lines in small batches; logs.html on a phone or laptop tails them.
  // Kept 2 days. Reading needs the device token, like transcripts.
  // Live log, kept as ONE rolling key (the last 1,500 lines, 2 days): one read and one write per batch from the
  // frame, one read per refresh of logs.html. Never a "list": Cloudflare's free plan allows only 1,000 lists a day,
  // and listing on every refresh used them up in under an hour.
  if (url.pathname === "/api/diag" && request.method === "POST") {
    if (!env.TRANSCRIPTS) return json({ ok: false, error: "no storage" }, 501);
    const text = await request.text(); if (text.length > 100e3) return json({ ok: false, error: "too large" }, 413);
    let lines; try { lines = JSON.parse(text); } catch { return json({ ok: false, error: "bad json" }, 400); }
    if (!Array.isArray(lines) || !lines.length) return json({ ok: true });
    let cur = []; try { cur = JSON.parse((await env.TRANSCRIPTS.get("d:log")) || "[]"); } catch {}
    const cutoff = Date.now() - 2 * 86400e3;
    const all = cur.concat(lines.slice(0, 400).map((l) => ({ at: Number(l.at) || Date.now(), text: String(l.text || "").slice(0, 400) })))
      .filter((l) => l.at > cutoff).sort((a, b) => a.at - b.at).slice(-1500);
    await env.TRANSCRIPTS.put("d:log", JSON.stringify(all), 2);
    return json({ ok: true });
  }
  // Is anyone watching logs.html? The frame asks every 30 s (a read, which is cheap) and only sends lines when someone
  // is, because every send is a write and the free plan allows 1,000 writes a day.
  if (url.pathname === "/api/diag/wanted") {
    return json({ ok: true, wanted: !!(env.TRANSCRIPTS && (await env.TRANSCRIPTS.get("diag:watching"))) });
  }
  if (url.pathname === "/api/diag" && request.method === "GET") {
    if (!env.TRANSCRIPTS) return json({ ok: false, error: "no storage" }, 501);
    if (!(await env.TRANSCRIPTS.get("diag:watching"))) await env.TRANSCRIPTS.put("diag:watching", "1", 10 / 1440).catch(() => {});   // one write per 10 minutes of watching
    const since = Number(url.searchParams.get("since")) || Date.now() - 15 * 60e3;
    let all = []; try { all = JSON.parse((await env.TRANSCRIPTS.get("d:log")) || "[]"); } catch {}
    return json({ ok: true, lines: all.filter((l) => l.at > since).slice(-1500) });
  }
  // Pre-roll: the second or two of speech before the listening session connected ("Hey Lady Ruby, what's..."),
  // transcribed on its own so the wake word isn't lost. Body: a 16 kHz mono WAV. ?names= biases the transcriber.
  if (url.pathname === "/api/hear" && request.method === "POST") {
    if (!env.OPENAI_API_KEY) return json({ ok: false, error: "no key" }, 500);
    const audio = await request.arrayBuffer();
    if (audio.byteLength < 1000 || audio.byteLength > 2e6) return json({ ok: false, error: "bad audio" }, 400);
    const form = new FormData();
    form.append("file", new Blob([audio], { type: "audio/wav" }), "preroll.wav");
    form.append("model", env.TRANSCRIBE_MODEL || "gpt-4o-mini-transcribe"); form.append("language", "en");   // English only: kids' voices were coming back as Japanese
    const names = String(url.searchParams.get("names") || "").replace(/[^\w ,'-]/g, "").slice(0, 200);
    // No name hint: on quiet clips the transcriber reads the hint back (or just its tail, "hey lady"), which woke her up.
    const r = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { authorization: `Bearer ${env.OPENAI_API_KEY}` }, body: form, signal: AbortSignal.timeout(15e3) }).catch((e) => ({ ok: false, status: 0, json: async () => ({ error: { message: String(e.message || e) } }) }));
    const data = await r.json().catch(() => ({}));
    return r.ok ? json({ ok: true, text: String(data.text || "") }) : json({ ok: false, error: data?.error?.message || `status ${r.status}` }, 502);
  }
  if (url.pathname === "/api/lookup" && request.method === "POST") {
    const body = await request.json().catch(() => ({}));
    const query = String(body.query || "").slice(0, 400).trim();
    if (!query) return json({ ok: false, error: "no question" }, 400);
    return json(await webLookup(env, query, String(body.timezone || "").slice(0, 60)));
  }
  if (url.pathname === "/api/muse" && request.method === "POST") {
    const body = await request.json().catch(() => ({}));
    const b = museBridges(env)[String(body.who || "").toLowerCase()];
    if (!b?.url || !b?.secret) return json({ ok: false, error: "no Muse bridge for that person" }, 404);
    const question = String(body.question || "").slice(0, 1000).trim();
    if (!question) return json({ ok: false, error: "no question" }, 400);
    const t0 = Date.now();
    try {
      const r = await fetch(b.url.replace(/\/$/, "") + "/ask", { method: "POST", headers: { authorization: `Bearer ${b.secret}`, "content-type": "application/json" },
        body: JSON.stringify({ question, asker: String(body.asker || "").slice(0, 40) }), signal: AbortSignal.timeout(110e3) });
      const data = await r.json().catch(() => ({}));
      const timing = { bridge_ms: Date.now() - t0, ...(Number.isFinite(data.muse_ms) ? { muse_ms: data.muse_ms } : {}) };   // Cloudflare -> Pi -> Muse and back
      return json(data.ok ? { ok: true, reply: String(data.reply || "").slice(0, 4000), ...timing } : { ok: false, error: data.error || `bridge said ${r.status}`, ...timing });
    } catch (e) { return json({ ok: false, error: "the Muse bridge at home is not reachable" }); }
  }
  if (url.pathname === "/api/session" && request.method === "POST") {
    if (!env.OPENAI_API_KEY) return json({ error: "OPENAI_API_KEY is not set on the server" }, 500);
    const body = await request.json().catch(() => ({}));
    const ask = (b) => fetch("https://api.openai.com/v1/realtime/client_secrets", {
      method: "POST",
      headers: { authorization: `Bearer ${env.OPENAI_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ session: sessionConfig(env, b) }),
    });
    let r = await ask(body), data = await r.json().catch(() => ({})), fellBack = null, voiceFellBack = null;
    // A voice live conversations don't take: use cedar rather than going silent.
    if (!r.ok && /voice/i.test(JSON.stringify(data?.error || "")) && body.voice !== "cedar") { voiceFellBack = `${body.voice} isn't available for live conversations, using cedar`; r = await ask({ ...body, voice: "cedar" }); data = await r.json().catch(() => ({})); }
    // If the sharper model is refused (not on this key or account), quietly use the standard one instead of going silent.
    if (!r.ok && body.smart !== false) { fellBack = data?.error?.message || `status ${r.status}`; r = await ask({ ...body, ...(voiceFellBack ? { voice: "cedar" } : {}), smart: false }); data = await r.json().catch(() => ({})); }
    if (!r.ok) return json({ error: "OpenAI refused the session", status: r.status, detail: data }, 502);
    return json({ value: data.value, expires_at: data.expires_at, ...(fellBack ? { fellBack } : {}), ...(voiceFellBack ? { voiceFellBack } : {}) });
  }
  return json({ error: "not found" }, 404);
}
