// Voice. One WebRTC call to the OpenAI Realtime API per conversation.
// The tablet only ever holds a short-lived key from our own server (/api/session).
import { config } from "./config.js";

export class Voice {
  // Volume. Normally her voice plays through the <audio> element (the phone "call" path, with echo cancellation).
  // For whisper levels below what the tablet's own volume can reach, "digital" routes it through a Web Audio gain
  // instead and mutes the element: any level down to near silence. The mouth reads the stream directly either way.
  setVolume(v, digital = false) { this.vol = v; this.digital = digital; this.routeOut(); }
  routeOut() {
    const v = this.vol ?? 1;
    if (this.digital && this.remote) {
      try {
        if (!this.outGain) { this.outGain = this.audioCtx.createGain(); this.outGain.connect(this.audioCtx.destination); }
        if (this.outSrcStream !== this.remote) { try { this.outSrc?.disconnect(); } catch {} this.outSrc = this.audioCtx.createMediaStreamSource(this.remote); this.outSrc.connect(this.outGain); this.outSrcStream = this.remote; }
        this.outGain.gain.value = v; this.audioEl.muted = true; return;
      } catch { /* fall back to the element */ }
    }
    try { this.outSrc?.disconnect(); } catch {} this.outSrc = null; this.outSrcStream = null;
    this.audioEl.muted = false; this.audioEl.volume = Math.min(1, Math.max(0, v));
  }
  constructor({ mic, audioEl, audioCtx, tools, on }) {
    Object.assign(this, { mic, audioEl, audioCtx, tools, on });
    this.pc = null; this.dc = null; this.open = false; this.mode = null; this.botSpeaking = false; this.lastActivity = 0; this.startedAt = 0;
    this.buf = new Uint8Array(256);
  }

  async start(opts) {
    // A refused sharper model can also show up only here, as "Invalid realtime token": retry once on the standard model.
    try { return await this.startOnce(opts); }
    catch (e) {
      if (/OpenAI call failed: 40[13]/.test(e.message) && config.smart !== false && !Voice.smartRefused) { Voice.smartRefused = true; this.on.error?.("sharper model rejected the call, using the standard one"); return await this.startOnce(opts); }
      throw e;
    }
  }
  async startOnce(opts) {
    // "connecting" covers the second or two between asking for a session and its channel opening, so nobody starts a
    // second session on top of this one (which used to kill it, over and over, while someone was still talking).
    this.connecting = true; this.connectingSince = Date.now();
    try { await this.connect(opts); }
    catch (e) { this.connecting = false; if (!this.open) await this.stop(); throw e; }
  }
  async connect({ instructions, eavesdrop = false, kickoff = true }) {
    await this.stop(); this.connecting = true;
    this.mode = eavesdrop ? "eavesdrop" : "talk"; this.startedAt = this.lastActivity = Date.now();
    const r = await fetch("api/session", { method: "POST", headers: { "content-type": "application/json", "x-device-token": config.deviceToken || "" }, body: JSON.stringify({ instructions, eavesdrop, voice: config.voice, muse: !!config.museOn, smart: config.smart !== false && !Voice.smartRefused, focus: config.focus !== false, names: [...new Set([...(config.wakeNames || []), "Lady Ruby", "George", "Mo", "Momo"])].join(", ") }) });
    const data = await r.json();
    if (!r.ok || !data.value) throw new Error((data.error || "could not get a session key") + (data.detail?.error?.message ? ": " + data.detail.error.message : ""));
    if (data.voiceFellBack) this.on.error?.(data.voiceFellBack);
    if (data.fellBack) { Voice.smartRefused = true; this.on.error?.("sharper model refused, using the standard one: " + data.fellBack); }
    const pc = (this.pc = new RTCPeerConnection());
    pc.ontrack = (e) => {
      this.audioEl.srcObject = e.streams[0]; this.audioEl.play().catch(() => {}); this.remote = e.streams[0]; this.routeOut();
      try { this.analyser = this.audioCtx.createAnalyser(); this.analyser.fftSize = 2048; this.buf = new Uint8Array(2048); this.audioCtx.createMediaStreamSource(e.streams[0]).connect(this.analyser); } catch {}
    };
    for (const track of this.mic.getAudioTracks()) pc.addTrack(track, this.mic);
    const dc = (this.dc = pc.createDataChannel("oai-events"));
    dc.onmessage = (e) => this.handle(JSON.parse(e.data));
    dc.onopen = () => { this.connecting = false; this.open = true; if (kickoff && !eavesdrop) this.send({ type: "response.create" }); this.on.state?.(this.mode); };
    pc.onconnectionstatechange = () => { if (["failed", "closed", "disconnected"].includes(pc.connectionState) && this.pc === pc) this.stop("connection " + pc.connectionState); };
    const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
    const sdp = await fetch("https://api.openai.com/v1/realtime/calls", { method: "POST", body: offer.sdp, headers: { authorization: `Bearer ${data.value}`, "content-type": "application/sdp" } });
    if (!sdp.ok) { await this.stop(); throw new Error("OpenAI call failed: " + sdp.status + " " + (await sdp.text()).slice(0, 200)); }
    const answer = await sdp.text();
    if (this.pc !== pc) return;                     // stopped (a tap, a face) while connecting: leave quietly
    await pc.setRemoteDescription({ type: "answer", sdp: answer });
  }

  send(ev) { if (this.dc?.readyState === "open") this.dc.send(JSON.stringify(ev)); }

  // She heard her name while quietly listening: start answering, including the sentence that woke her.
  engage(note) {
    if (this.mode !== "eavesdrop") return;
    this.mode = "talk";
    const focus = config.focus !== false;   // from now on it's a conversation: focus on the person in front
    this.send({ type: "session.update", session: { type: "realtime", audio: { input: { noise_reduction: { type: focus ? "near_field" : "far_field" }, turn_detection: { type: "server_vad", create_response: true, interrupt_response: true, silence_duration_ms: 600, ...(focus ? { threshold: 0.7 } : {}) } } } } });
    if (note) this.send({ type: "conversation.item.create", item: { type: "message", role: "system", content: [{ type: "input_text", text: note }] } });
    // Still mid-sentence? Then the end of that sentence will get its own answer from the server in a moment, so asking
    // for one now too would make her answer twice. Wait a beat, and ask only if nothing has started (a noisy room).
    if (!this.userTalking) this.send({ type: "response.create" });
    else { const pc = this.pc, at = Date.now(); setTimeout(() => { if (this.pc === pc && !(this.lastResponseAt >= at) && !this.responding && !this.botSpeaking) this.send({ type: "response.create" }); }, 1800); }
    this.on.state?.("talk");
  }

  // a quiet note for her to know, without making her say anything
  tell(text) { this.send({ type: "conversation.item.create", item: { type: "message", role: "system", content: [{ type: "input_text", text }] } }); }
  nudge(text) { this.send({ type: "conversation.item.create", item: { type: "message", role: "system", content: [{ type: "input_text", text }] } }); this.send({ type: "response.create" }); }

  async handle(ev) {
    switch (ev.type) {
      case "input_audio_buffer.speech_started": this.userTalking = true; this.talkingSince = Date.now(); this.on.userSpeaking?.(true); break;
      case "input_audio_buffer.speech_stopped": this.userTalking = false; this.on.userSpeaking?.(false); break;
      case "conversation.item.input_audio_transcription.completed": this.lastActivity = Date.now(); this.on.userText?.(ev.transcript || ""); break;
      case "output_audio_buffer.started": this.botSpeaking = true; break;
      case "output_audio_buffer.stopped": case "output_audio_buffer.cleared": this.botSpeaking = false; this.lastActivity = Date.now(); break;
      case "response.output_audio_transcript.done": case "response.audio_transcript.done": this.lastActivity = Date.now(); this.on.botText?.(ev.transcript || ""); break;
      case "response.created": this.responding = true; this.lastResponseAt = Date.now(); break;
      case "response.function_call_arguments.done": {
        let args = {}; try { args = JSON.parse(ev.arguments || "{}"); } catch {}
        this.toolsRunning = (this.toolsRunning || 0) + 1;
        let out; try { out = await this.tools[ev.name]?.(args); } catch (e) { out = "error: " + e.message; } this.on.tool?.(ev.name, args, out);
        this.toolsRunning--;
        if (!this.open) break;                         // she hung up while the tool was working
        this.send({ type: "conversation.item.create", item: { type: "function_call_output", call_id: ev.call_id, output: String(out ?? "ok") } });
        if (ev.name !== "end_conversation") this.pendingTool = true;
        // a slow tool (asking Muse) can finish after her response already ended: answer now instead of waiting
        if (!this.responding && !this.toolsRunning && this.pendingTool) { this.pendingTool = false; this.send({ type: "response.create" }); }
        break;
      }
      case "response.done":
        this.responding = false;
        if (this.pendingTool && !this.toolsRunning) { this.pendingTool = false; this.send({ type: "response.create" }); }
        break;
      case "error": console.warn("realtime error", ev.error); this.on.error?.(ev.error?.message || "realtime error"); break;
    }
    this.on.event?.(ev);
  }

  // Mouth shape from her voice. Thresholds were tuned on recordings of Lady Ruby's real voice.
  viseme() {
    const lvl = this.level(); if (!this.analyser || lvl <= 0) return null;
    this.fbuf = this.fbuf || new Float32Array(this.analyser.frequencyBinCount);
    this.analyser.getFloatFrequencyData(this.fbuf);
    const hz = this.audioCtx.sampleRate / this.analyser.fftSize, band = (a, b) => { let s = 0; for (let i = Math.floor(a / hz); i < Math.floor(b / hz); i++) s += Math.pow(10, this.fbuf[i] / 20); return s; };
    const low = band(200, 900), mid = band(900, 2200), high = band(2500, 6000);
    const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const open = ss(0.08, 0.45, lvl), ee = ss(0.25, 0.6, high / (low + mid + 1e-9)), round = ss(2.2, 3.6, low / (mid + high + 1e-9)) * (1 - ee);
    const wide = ss(0.25, 0.5, lvl) * (1 - ee) * (1 - round), slight = Math.max(0, 1 - ee - round - wide);
    return { slight: open * slight, wide: open * wide, round: open * round, ee: open * ee };
  }

  // 0..1 loudness of her voice, for the mouth
  level() {
    if (!this.analyser || !this.open) return 0;
    this.analyser.getByteTimeDomainData(this.buf); let s = 0;
    for (let i = 0; i < this.buf.length; i++) { const v = (this.buf[i] - 128) / 128; s += v * v; }
    return Math.min(1, Math.sqrt(s / this.buf.length) * 5.5);
  }

  async stop(why) {
    const was = this.open, mode = this.mode; this.open = false; this.connecting = false; this.userTalking = false; this.mode = null; this.botSpeaking = false; this.pendingTool = false; this.responding = false; this.toolsRunning = 0;
    try { this.dc?.close(); } catch {} try { this.pc?.getSenders().forEach((s) => this.pc.removeTrack(s)); this.pc?.close(); } catch {}
    this.pc = this.dc = this.analyser = null;
    if (was) this.on.closed?.(why, (Date.now() - this.startedAt) / 1000, mode);
  }
}
