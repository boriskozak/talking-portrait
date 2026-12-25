// The "pipeline" brain: hear -> transcribe -> think with any text model (for example Muse) -> speak.
// Same interface as voice.js, so the rest of the app does not care which brain is in use.
// Slower than the realtime brain (a second or two per reply) and she cannot be interrupted mid-sentence except by a tap.
import { config } from "./config.js";

export class Cascade {
  constructor({ mic, audioEl, audioCtx, tools, on }) {
    Object.assign(this, { mic, audioEl, audioCtx, tools, on });
    this.open = false; this.mode = null; this.botSpeaking = false; this.lastActivity = 0; this.startedAt = 0; this.cloudVoice = false;
    this.an = audioCtx.createAnalyser(); this.an.fftSize = 1024; audioCtx.createMediaStreamSource(mic).connect(this.an); this.buf = new Uint8Array(512); this.floor = 0.01;
    this.outAn = audioCtx.createAnalyser(); this.outAn.fftSize = 512; this.obuf = new Uint8Array(256);
    this.gain = audioCtx.createGain(); this.gain.gain.value = (config.volume ?? 100) / 100;   // lip sync reads before the volume, so the mouth moves the same at any volume
    try { audioCtx.createMediaElementSource(audioEl).connect(this.outAn); this.outAn.connect(this.gain); this.gain.connect(audioCtx.destination); } catch {}
  }
  setVolume(v) { if (this.gain) this.gain.gain.value = v; }
  headers() { return { "content-type": "application/json", "x-device-token": config.deviceToken || "" }; }

  async start({ instructions, eavesdrop = false, kickoff = true }) {
    await this.stop();
    this.mode = eavesdrop ? "eavesdrop" : "talk"; this.startedAt = this.lastActivity = Date.now(); this.open = true; this.session = Symbol();
    this.messages = [{ role: "system", content: instructions }]; this.pendingText = "";
    this.on.state?.(this.mode); this.listen();
    if (kickoff && !eavesdrop) this.reply("(They have just arrived. Say your opening line.)");
  }

  // record one utterance at a time, cut by a simple loudness check
  listen() {
    const session = this.session; let speech = 0, quiet = 0, heard = false, chunks = [], rec = null, began = 0;
    const begin = () => {
      chunks = []; heard = false; speech = 0; quiet = 0; began = Date.now();
      rec = new MediaRecorder(this.mic); rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => { const had = heard, blob = new Blob(chunks, { type: rec.mimeType }); if (this.session === session && this.open) { begin(); if (had) this.heard(blob); } };
      rec.start();
    };
    begin();
    this.timer = setInterval(() => {
      if (this.session !== session || !this.open) return clearInterval(this.timer);
      this.an.getByteTimeDomainData(this.buf); let s = 0; for (let i = 0; i < this.buf.length; i++) { const x = (this.buf[i] - 128) / 128; s += x * x; }
      const rms = Math.sqrt(s / this.buf.length), loud = rms > Math.max(this.floor * 3.2, 0.012);
      if (rms < this.floor * 2) this.floor = this.floor * 0.99 + rms * 0.01;
      if (this.botSpeaking || this.thinking) { heard = false; speech = 0; return; }       // half duplex: she does not listen to herself
      if (loud) { speech += 50; quiet = 0; if (speech > 200 && !heard) { heard = true; this.lastActivity = Date.now(); this.on.userSpeaking?.(true); } }
      else { quiet += 50; speech = Math.max(0, speech - 25); }
      const long = Date.now() - began;
      if (rec.state === "recording" && ((heard && (quiet > 800 || long > 20000)) || (!heard && long > 8000))) { if (heard) this.on.userSpeaking?.(false); rec.stop(); }
    }, 50);
    this.stopRec = () => { try { rec?.state === "recording" && (rec.onstop = null, rec.stop()); } catch {} };
  }

  async heard(blob) {
    const session = this.session;
    try {
      const r = await fetch("api/transcribe", { method: "POST", headers: { "content-type": blob.type || "audio/webm", "x-device-token": config.deviceToken || "" }, body: blob });
      const text = ((await r.json()).text || "").trim(); if (!text || this.session !== session) return;
      this.lastActivity = Date.now(); this.pendingText = text; this.on.userText?.(text);
      if (this.mode === "talk") this.reply(text);
    } catch (e) { this.on.error?.(e.message); }
  }

  engage() { if (this.mode !== "eavesdrop") return; this.mode = "talk"; this.on.state?.("talk"); if (this.pendingText) this.reply(this.pendingText); }
  nudge(text) { this.hush(); this.reply(`(${text})`); }

  async reply(userText) {
    const session = this.session; if (this.thinking) return; this.thinking = true;
    this.messages.push({ role: "user", content: userText });
    try {
      for (let round = 0; round < 4; round++) {
        const r = await fetch("api/chat", { method: "POST", headers: this.headers(), body: JSON.stringify({ messages: this.messages, tools: true, muse: !!config.museOn }) });
        const data = await r.json(); if (!r.ok) throw new Error(data.error || "thinking failed");
        if (this.session !== session) return;
        const msg = data.message; this.messages.push(msg);
        if (!msg.tool_calls?.length) { if (msg.content) { this.on.botText?.(msg.content); await this.speak(msg.content); } break; }
        let ending = false;
        for (const call of msg.tool_calls) {
          let args = {}; try { args = JSON.parse(call.function.arguments || "{}"); } catch {}
          let out; try { out = await this.tools[call.function.name]?.(args); } catch (e) { out = "error: " + e.message; } this.on.tool?.(call.function.name, args, out);
          if (call.function.name === "end_conversation") ending = true;
          this.messages.push({ role: "tool", tool_call_id: call.id, content: String(out ?? "ok") });
        }
        if (msg.content) { this.on.botText?.(msg.content); await this.speak(msg.content); }
        if (ending) break;
      }
    } catch (e) { this.on.error?.(e.message); }
    finally { if (this.session === session) { this.thinking = false; this.lastActivity = Date.now(); } }
  }

  // Voice: a cloud voice if the server has one, else the tablet's built-in voice (free, plainer).
  async speak(text) {
    this.botSpeaking = true; this.spokeAt = Date.now(); const guess = 600 + text.length * 68;
    try {
      if (this.cloudVoice !== "no") {
        const r = await fetch("api/speak", { method: "POST", headers: this.headers(), body: JSON.stringify({ text, voice: config.voice, style: config.voiceStyle }) });
        if (r.ok) { this.cloudVoice = "yes"; this.audioEl.srcObject = null; this.audioEl.src = URL.createObjectURL(await r.blob()); await this.audioEl.play(); await new Promise((res) => { this.audioEl.onended = this.audioEl.onerror = res; this.cancelSpeech = res; }); return; }
        this.cloudVoice = "no";
      }
      this.fake = true;
      if (window.fully?.textToSpeech) { window.fully.textToSpeech(text); await new Promise((res) => { const t = setTimeout(res, guess); this.cancelSpeech = () => { clearTimeout(t); window.fully.stopTextToSpeech?.(); res(); }; }); }
      else if (window.speechSynthesis) {
        const u = new SpeechSynthesisUtterance(text), voices = speechSynthesis.getVoices();
        u.voice = voices.find((v) => /en-GB/i.test(v.lang) && /female|libby|sonia|serena|kate/i.test(v.name)) || voices.find((v) => /en-GB/i.test(v.lang)) || voices.find((v) => /^en/i.test(v.lang)) || null;
        u.rate = 0.95; u.pitch = 0.9;
        await new Promise((res) => { const t = setTimeout(res, guess + 4000); u.onend = u.onerror = () => { clearTimeout(t); res(); }; this.cancelSpeech = () => { clearTimeout(t); speechSynthesis.cancel(); res(); }; speechSynthesis.speak(u); });
      } else await new Promise((res) => setTimeout(res, guess));
    } catch (e) { this.on.error?.("voice: " + e.message); }
    finally { this.fake = false; this.cancelSpeech = null; setTimeout(() => { this.botSpeaking = false; this.lastActivity = Date.now(); }, 250); }
  }
  hush() { try { this.audioEl.pause(); } catch {} this.cancelSpeech?.(); }

  level() {
    if (!this.botSpeaking) return 0;
    if (this.fake) { const t = (Date.now() - this.spokeAt) / 1000; return Math.max(0, 0.35 + 0.3 * Math.sin(t * 17) + 0.25 * Math.sin(t * 7.3 + 1)); }
    this.outAn.getByteTimeDomainData(this.obuf); let s = 0; for (let i = 0; i < this.obuf.length; i++) { const v = (this.obuf[i] - 128) / 128; s += v * v; }
    return Math.min(1, Math.sqrt(s / this.obuf.length) * 5.5);
  }

  async stop(why) {
    const was = this.open; this.open = false; this.mode = null; this.session = null; this.thinking = false;
    clearInterval(this.timer); this.stopRec?.(); this.hush(); this.botSpeaking = false;
    if (was) this.on.closed?.(why, (Date.now() - this.startedAt) / 1000);
  }
}
