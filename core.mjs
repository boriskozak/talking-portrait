// Shared API logic for the Node server and the Cloudflare Worker.
// The OpenAI key never reaches the tablet. The tablet gets a short-lived key per conversation.
export const TOOLS = [
  { type: "function", name: "remember_fact", description: "Save one lasting fact about a person in the household (a like, a plan, something they told you). Use often. One fact per call.",
    parameters: { type: "object", properties: { person: { type: "string" }, fact: { type: "string" } }, required: ["person", "fact"] } },
  { type: "function", name: "learn_face", description: "Call when the person in front of you is unknown and has just told you their name, so you recognize them next time.",
    parameters: { type: "object", properties: { name: { type: "string" } }, required: ["name"] } },
  { type: "function", name: "forget_person", description: "Erase a person's face and notes when asked to forget them.",
    parameters: { type: "object", properties: { name: { type: "string" } }, required: ["name"] } },
  { type: "function", name: "set_expression", description: "Change your painted expression to match the moment.",
    parameters: { type: "object", properties: { mood: { type: "string", enum: ["neutral", "amused", "surprised", "skeptical", "warm", "sleepy", "stern", "exasperated"] } }, required: ["mood"] } },
  { type: "function", name: "set_volume", description: "Change how loudly you speak when someone asks you to speak up or be quieter. level is 5 to 100 (percent of the frame's full volume).",
    parameters: { type: "object", properties: { level: { type: "number" } }, required: ["level"] } },
  { type: "function", name: "note_to_self", description: "Record a small change in your own character: an opinion formed, a running joke, a habit. This is how you grow over time.",
    parameters: { type: "object", properties: { note: { type: "string" } }, required: ["note"] } },
  { type: "function", name: "end_conversation", description: "Call after saying goodbye, or when the person has clearly walked away or finished.",
    parameters: { type: "object", properties: {} } },
];

// Only offered when the server has a Muse bridge set up (MUSE_BRIDGES secret). The app decides who may use it from
// the face in front of her, so the kids can't ask someone else's Muse anything.
export const MUSE_TOOL = { type: "function", name: "ask_muse",
  description: "Ask the household's Muse assistant. Call it on your own, without being told to, whenever someone asks something you cannot answer from what you already know: schedules and times (practices, appointments, pickups), the calendar, plans, reminders, messages, the weather, the news, facts. They never need to say the word Muse. If you already know the answer from your notes, just answer. Before calling, say one short line such as 'One moment, I shall send word.' The app checks who is asking (by face, or by voice when nobody it knows is in view) and may refuse; if it refuses, decline graciously and never guess the answer.",
  parameters: { type: "object", properties: { question: { type: "string", description: "the question, written out in full as the person would ask Muse" } }, required: ["question"] } };
function museBridges(env) { try { const b = JSON.parse(env.MUSE_BRIDGES || "{}"); return b && typeof b === "object" ? b : {}; } catch { return {}; } }
// Muse is offered only when the server has a bridge AND the frame's own Muse switch is on (body.muse === true).
const toolsFor = (env, body = {}) => (body.muse === true && Object.keys(museBridges(env)).length ? [...TOOLS, MUSE_TOOL] : TOOLS);

const VOICES = ["alloy","ash","ballad","coral","echo","sage","shimmer","verse","marin","cedar"];
const pickVoice = (env, v) => (VOICES.includes(v) ? v : env.VOICE || "marin");

export function sessionConfig(env, body) {
  return {
    type: "realtime",
    model: env.REALTIME_MODEL || "gpt-realtime-2.1-mini",
    instructions: String(body.instructions || "").slice(0, 20000),
    output_modalities: ["audio"],
    max_output_tokens: 600,                                         // a safety cap so she can never ramble for minutes
    audio: {
      input: {
        noise_reduction: { type: "far_field" },                       // across-the-room pickup
        transcription: { model: env.TRANSCRIBE_MODEL || "gpt-4o-mini-transcribe" },
        turn_detection: { type: "server_vad", create_response: !body.eavesdrop, interrupt_response: true, silence_duration_ms: 600 },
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
  if (url.pathname === "/api/muse" && request.method === "POST") {
    const body = await request.json().catch(() => ({}));
    const b = museBridges(env)[String(body.who || "").toLowerCase()];
    if (!b?.url || !b?.secret) return json({ ok: false, error: "no Muse bridge for that person" }, 404);
    const question = String(body.question || "").slice(0, 1000).trim();
    if (!question) return json({ ok: false, error: "no question" }, 400);
    try {
      const r = await fetch(b.url.replace(/\/$/, "") + "/ask", { method: "POST", headers: { authorization: `Bearer ${b.secret}`, "content-type": "application/json" },
        body: JSON.stringify({ question, asker: String(body.asker || "").slice(0, 40) }), signal: AbortSignal.timeout(110e3) });
      const data = await r.json().catch(() => ({}));
      return json(data.ok ? { ok: true, reply: String(data.reply || "").slice(0, 4000) } : { ok: false, error: data.error || `bridge said ${r.status}` });
    } catch (e) { return json({ ok: false, error: "the Muse bridge at home is not reachable" }); }
  }
  if (url.pathname === "/api/session" && request.method === "POST") {
    if (!env.OPENAI_API_KEY) return json({ error: "OPENAI_API_KEY is not set on the server" }, 500);
    const body = await request.json().catch(() => ({}));
    const r = await fetch("https://api.openai.com/v1/realtime/client_secrets", {
      method: "POST",
      headers: { authorization: `Bearer ${env.OPENAI_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ session: sessionConfig(env, body) }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) return json({ error: "OpenAI refused the session", status: r.status, detail: data }, 502);
    return json({ value: data.value, expires_at: data.expires_at });
  }
  return json({ error: "not found" }, 404);
}
