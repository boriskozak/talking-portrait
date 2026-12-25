// A fake OpenAI Realtime, injected into the page before the app loads. It replaces RTCPeerConnection and the
// OpenAI/API fetches, and plays the part of the server: it only "hears" audio after a session has connected, runs
// server-style turn detection over the scripted timeline (window.__SIM_SCENE), transcribes, and answers.
(() => {
  const scene = window.__SIM_SCENE, opt = window.__SIM_OPTS || {};
  const sim = (window.__sim = { t0: null, sessions: [], replies: [], hears: [], events: [], opt });
  const now = () => (sim.t0 == null ? -1 : (performance.now() - sim.t0) / 1000);
  const note = (kind, data) => sim.events.push({ t: +now().toFixed(2), kind, ...data });

  // the mic file starts playing when the app opens the microphone
  const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (c) => { const s = await gum(c); if (sim.t0 == null && c?.audio) sim.t0 = performance.now(); return s; };

  const segs = scene.timeline, noisy = !!scene.noise;
  // What's audible at time t: Boris/others from the timeline, plus party chatter if the scene has it.
  const activeAt = (t, focus) => {
    const s = segs.some((x) => t >= x.start && t <= x.end && (!focus || x.who === "boris"));
    return s || (noisy && !focus);   // near-field focus filters out the background chatter, not the person speaking
  };
  // Transcribe [a, b]: segments overlapping it; a segment cut by the window start loses its first words.
  const transcribe = (a, b, focus) => {
    const parts = [];
    for (const x of segs) {
      if (focus && x.who !== "boris") continue;
      const lo = Math.max(a, x.start), hi = Math.min(b, x.end); if (hi - lo < 0.25) continue;
      const words = x.text.split(" "), from = Math.floor(words.length * Math.max(0, (lo - x.start) / (x.end - x.start)));
      parts.push(words.slice(from).join(" "));
    }
    if (noisy && !focus && b - a > 0.5) parts.push("[overlapping chatter]");
    return parts.join(" ").trim();
  };

  let ids = 0;
  const realFetch = window.fetch.bind(window);
  window.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.endsWith("api/session")) {
      const body = JSON.parse(init.body || "{}"), id = ++ids;
      const smart = body.smart === true && !(opt.smartRefusedAtSecret);
      const s = { id, mode: body.eavesdrop ? "eavesdrop" : "talk", smart: body.smart === true, focus: body.focus !== false && !body.eavesdrop, createdAt: now() };
      sim.sessions.push(s); note("session", { id, mode: s.mode, smart: s.smart });
      return new Response(JSON.stringify({ value: `ek_${id}`, expires_at: 0 }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (u.startsWith("https://api.openai.com/v1/realtime/calls")) {
      await new Promise((r) => setTimeout(r, 250));
      const id = +String(init.headers?.authorization || "").split("_")[1], s = sim.sessions.find((x) => x.id === id);
      if (opt.failSmart401 && s?.smart) { note("call401", { id }); return new Response('{"error":{"message":"Invalid realtime token"}}', { status: 401 }); }
      return new Response("v=0 fake answer for " + id, { status: 201 });
    }
    if (u.includes("api/hear")) {
      const wav = await init.body.arrayBuffer(), secs = (wav.byteLength - 44) / 2 / 16000, b = now(), a = b - secs;
      let text = transcribe(a, b, false);
      // like the real transcriber: a clip with no speech in it sometimes comes back as the hint itself
      // a quiet clip comes back as the hint (or its tail) if there is one, else as the classic made-up "Thank you."
      const hint = decodeURIComponent(u.split("names=")[1] || "");
      if (!text && !opt.noEcho) text = hint ? (Math.random() < 0.5 ? "Someone may be addressing a talking portrait by name: " + hint + "." : hint.split(", ").at(-1) + ".") : "Thank you.";
      sim.hears.push({ t: +b.toFixed(2), secs: +secs.toFixed(1), text }); note("hear", { secs: +secs.toFixed(1), text });
      await new Promise((r) => setTimeout(r, opt.hearMs ?? 600));
      return new Response(JSON.stringify({ ok: true, text }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (u.includes("api/lookup")) return new Response(JSON.stringify({ ok: true, answer: "The Eagles won 27 to 17." }), { status: 200 });
    if (u.includes("open-meteo")) return new Response(JSON.stringify({ current: { temperature_2m: 43, weather_code: 0, is_day: 1 } }), { status: 200 });
    return realFetch(url, init);
  };

  class FakeDC { constructor(pc) { this.pc = pc; this.readyState = "connecting"; } send(s) { if (this.readyState === "open") server.client(this.pc, JSON.parse(s)); } close() { this.readyState = "closed"; } }
  class FakePC {
    constructor() { this.connectionState = "new"; this.signalingState = "stable"; this.tracks = []; }
    addTrack(t) { this.tracks.push(t); return {}; }
    getSenders() { return []; } removeTrack() {}
    createDataChannel() { return (this.dc = new FakeDC(this)); }
    async createOffer() { return { type: "offer", sdp: "v=0 fake offer" }; }
    async setLocalDescription() {}
    async setRemoteDescription(d) {
      if (this.signalingState === "closed") throw new DOMException("Failed to execute 'setRemoteDescription' on 'RTCPeerConnection': The RTCPeerConnection's signalingState is 'closed'.", "InvalidStateError");
      this.sessionId = +String(d.sdp).split("for ")[1];
      setTimeout(() => this.connect(), opt.connectMs ?? 1300);   // real connects take a second or two
    }
    connect() {
      if (this.closed) return;
      this.connectionState = "connected";
      const ctx = (sim.actx ||= new AudioContext()), dest = ctx.createMediaStreamDestination(), o = ctx.createOscillator(), g = ctx.createGain(); g.gain.value = 0; o.connect(g).connect(dest); o.start();
      this.ontrack?.({ streams: [dest.stream] });
      this.dc.readyState = "open"; this.dc.onopen?.();
      server.open(this);
    }
    close() { this.closed = true; this.signalingState = "closed"; this.connectionState = "closed"; if (this.dc) this.dc.readyState = "closed"; clearInterval(this.vad); note("closed", { id: this.sessionId }); }
  }
  window.RTCPeerConnection = FakePC;

  const server = {
    emit(pc, ev) { if (!pc.closed && pc.dc?.readyState === "open") pc.dc.onmessage?.({ data: JSON.stringify(ev) }); },
    open(pc) {
      const s = sim.sessions.find((x) => x.id === pc.sessionId); pc.s = s; s.connectedAt = now(); s.createResponse = s.mode !== "eavesdrop"; s.lastUser = ""; s.notes = [];
      note("connected", { id: s.id, mode: s.mode });
      let speaking = false, from = 0, quietSince = null;
      pc.vad = setInterval(() => {   // server VAD: 600 ms of silence ends a turn
        const t = now(), act = activeAt(t, s.focus);
        if (act) { if (!speaking) { speaking = true; from = Math.max(t - 0.3, s.connectedAt); this.emit(pc, { type: "input_audio_buffer.speech_started" }); } quietSince = null; return; }
        if (!speaking) return;
        quietSince ??= t;
        if (t - quietSince < 0.6) return;
        speaking = false; const text = transcribe(from, quietSince, s.focus);
        this.emit(pc, { type: "input_audio_buffer.speech_stopped" });
        if (text) { s.lastUser = text; note("transcript", { id: s.id, text }); this.emit(pc, { type: "conversation.item.input_audio_transcription.completed", transcript: text }); }
        if (s.createResponse && text) this.respond(pc, (s.notes.length && !s.noteUsed ? ((s.noteUsed = true), s.notes.at(-1)) + " " : "") + text);
      }, 50);
    },
    client(pc, ev) {
      const s = pc.s; if (!s) return;
      if (ev.type === "session.update") { const td = ev.session?.audio?.input?.turn_detection; if (td?.create_response) s.createResponse = true; if (ev.session?.audio?.input?.noise_reduction?.type === "near_field") s.focus = true; note("update", { id: s.id, focus: s.focus }); }
      if (ev.type === "conversation.item.create") { const c = ev.item?.content?.[0]?.text; if (c) s.notes.push(c); if (ev.item?.type === "function_call_output") s.toolOut = ev.item.output; }
      if (ev.type === "response.create") (s.noteUsed = true), this.respond(pc, s.toolOut ? "(tool result) " + s.toolOut : s.notes.at(-1) || s.lastUser || "(greeting)");
    },
    respond(pc, about) {
      const s = pc.s, ask = String(about);
      this.emit(pc, { type: "response.created" });
      if (/score|headlines/i.test(ask) && !/tool result/.test(ask)) {
        setTimeout(() => { this.emit(pc, { type: "response.function_call_arguments.done", name: "look_up", call_id: "c1", arguments: JSON.stringify({ query: ask }) }); this.emit(pc, { type: "response.done" }); }, 300);
        return;
      }
      const reply = /temperature|weather/i.test(ask) ? "It is a crisp 43 degrees, darling." : /tool result/.test(ask) ? "The papers say the Eagles won." : /\(greeting\)/.test(ask) ? "Good afternoon." : "Mm, yes?";
      this.emit(pc, { type: "output_audio_buffer.started" });
      setTimeout(() => {
        this.emit(pc, { type: "response.output_audio_transcript.done", transcript: reply });
        this.emit(pc, { type: "output_audio_buffer.stopped" }); this.emit(pc, { type: "response.done" });
        sim.replies.push({ t: +now().toFixed(2), session: s.id, to: ask.slice(0, 80), reply }); note("reply", { id: s.id, reply, to: ask.slice(0, 60) });
      }, 1200);
    },
  };
})();
