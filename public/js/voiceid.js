// Voice recognition, on the tablet: who is speaking? Used only to decide whether a question may go to Muse
// when nobody she recognizes is in view (face OR voice, never both).
// Model: CAM++ (3D-Speaker, VoxCeleb), 80 log-mel features like Kaldi, 512-number voiceprint. See vendor/voice/NOTICE.md.

export const RATE = 16000;
export const THRESHOLD = 0.45;      // cosine score needed to accept. Measured on LibriSpeech: 0% wrong-person at 0.45,
                                    // about 10% of real-person questions turned away in a noisy, echoey room.
export const MIN_SPEECH_SEC = 1.2;  // shorter than this and she asks them to say it again, closer

// ---- Kaldi-compatible filterbank (snip_edges=false, povey window, preemph 0.97, 80 bins, 20 Hz to 7600 Hz)
const FRAME = 400, SHIFT = 160, NFFT = 512, BINS = 80;
let MEL = null, WIN = null;
const mel = (f) => 1127 * Math.log(1 + f / 700);
function setup() {
  if (MEL) return;
  WIN = new Float32Array(FRAME);
  for (let i = 0; i < FRAME; i++) WIN[i] = Math.pow(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FRAME - 1)), 0.85);
  const lo = mel(20), hi = mel(RATE / 2 - 400), d = (hi - lo) / (BINS + 1), width = RATE / NFFT;
  MEL = [];
  for (let b = 0; b < BINS; b++) {
    const l = lo + b * d, c = l + d, r = c + d, w = new Float32Array(NFFT / 2);
    let first = -1, last = -1;
    for (let i = 0; i < NFFT / 2; i++) {
      const m = mel(width * i);
      if (m > l && m < r) { w[i] = m <= c ? (m - l) / (c - l) : (r - m) / (r - c); if (first < 0) first = i; last = i; }
    }
    MEL.push({ w, first, last });
  }
}
function fft(re, im) {                       // in-place radix-2
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k], j = i + k + len / 2, vr = re[j] * cr - im[j] * ci, vi = re[j] * ci + im[j] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi; re[j] = ur - vr; im[j] = ui - vi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
// samples: Float32Array at 16 kHz in [-1, 1]. Returns { data: Float32Array(frames*80), frames }, mean-normalized.
export function fbank(samples) {
  setup();
  const n = samples.length, frames = Math.floor((n + SHIFT / 2) / SHIFT);
  const out = new Float32Array(frames * BINS), re = new Float64Array(NFFT), im = new Float64Array(NFFT), mean = new Float64Array(BINS);
  for (let f = 0; f < frames; f++) {
    const start = f * SHIFT + SHIFT / 2 - FRAME / 2;
    let dc = 0;
    for (let i = 0; i < FRAME; i++) { let k = start + i; if (k < 0) k = -k - 1; else if (k >= n) k = 2 * n - 1 - k; re[i] = samples[Math.min(Math.max(k, 0), n - 1)]; dc += re[i]; }
    dc /= FRAME;
    for (let i = 0; i < FRAME; i++) re[i] -= dc;
    for (let i = FRAME - 1; i > 0; i--) re[i] -= 0.97 * re[i - 1];
    re[0] -= 0.97 * re[0];
    for (let i = 0; i < FRAME; i++) re[i] *= WIN[i];
    re.fill(0, FRAME); im.fill(0);
    fft(re, im);
    for (let b = 0; b < BINS; b++) {
      const { w, first, last } = MEL[b]; let e = 0;
      for (let i = first; i <= last; i++) e += w[i] * (re[i] * re[i] + im[i] * im[i]);
      const v = Math.log(Math.max(e, 1.1920929e-7)); out[f * BINS + b] = v; mean[b] += v;
    }
  }
  for (let b = 0; b < BINS; b++) mean[b] /= frames || 1;
  for (let f = 0; f < frames; f++) for (let b = 0; b < BINS; b++) out[f * BINS + b] -= mean[b];
  return { data: out, frames };
}

// ---- the model (downloaded from her own server the first time, then cached by the browser)
let session = null, ortMod = null, loading = null;
export function load(base = "vendor/") {
  if (session) return Promise.resolve(session);
  return (loading ??= (async () => {
    ortMod = await import(new URL(base + "ort/ort.wasm.bundle.min.mjs", document.baseURI).href);
    ortMod.env.wasm.numThreads = 1;
    ortMod.env.wasm.wasmPaths = new URL(base + "ort/", document.baseURI).href;
    const parts = await Promise.all(["campplus.onnx.part0", "campplus.onnx.part1"].map(async (p) => {
      const r = await fetch(base + "voice/" + p, { cache: "force-cache" }); if (!r.ok) throw new Error("voice model: " + r.status); return new Uint8Array(await r.arrayBuffer());
    }));
    const model = new Uint8Array(parts[0].length + parts[1].length); model.set(parts[0]); model.set(parts[1], parts[0].length);
    session = await ortMod.InferenceSession.create(model, { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
    return session;
  })().catch((e) => { loading = null; throw e; }));
}

export async function embed(samples) {
  const s = await load(), { data, frames } = fbank(samples);
  const out = await s.run({ x: new ortMod.Tensor("float32", data, [1, frames, BINS]) });
  return normalize(Array.from(out.embedding.data));
}
export const normalize = (v) => { const n = Math.hypot(...v) || 1; return v.map((x) => x / n); };
export const cosine = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

// ---- speech handling
// Keep only the parts where someone is actually talking (20 ms frames above an adaptive loudness floor).
export function voiced(samples) {
  const hop = RATE / 50, n = Math.floor(samples.length / hop), e = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < hop; j++) { const v = samples[i * hop + j]; s += v * v; } e[i] = s / hop; }
  const sorted = Array.from(e).sort((a, b) => a - b), floor = sorted[Math.floor(n * 0.2)] || 0, peak = sorted[Math.floor(n * 0.95)] || 0;
  const cut = Math.max(floor * 4, peak * 0.02, 1e-7);
  const keep = []; for (let i = 0; i < n; i++) if (e[Math.max(0, i - 1)] > cut || e[i] > cut || e[Math.min(n - 1, i + 1)] > cut) keep.push(samples.subarray(i * hop, (i + 1) * hop));
  const out = new Float32Array(keep.length * hop); keep.forEach((k, i) => out.set(k, i * hop)); return out;
}

// Voiceprint from an enrollment recording: average of 6-second chunks of speech.
export async function enroll(samples) {
  const speech = voiced(samples), chunk = 6 * RATE;
  if (speech.length < 8 * RATE) throw new Error("not enough speech: read the sentences out loud, at a normal volume");
  const prints = [];
  for (let i = 0; i + chunk <= speech.length; i += chunk) prints.push(await embed(speech.subarray(i, i + chunk)));
  if (speech.length % chunk > 3 * RATE) prints.push(await embed(speech.subarray(speech.length - chunk)));
  const avg = prints[0].map((_, k) => prints.reduce((s, p) => s + p[k], 0) / prints.length);
  return normalize(avg).map((x) => Math.round(x * 1e4) / 1e4);
}

// Who is this? voices = { key: [voiceprint, ...] }. Returns { key, score, second, why }.
export async function identify(samples, voices) {
  const speech = voiced(samples);
  if (speech.length < MIN_SPEECH_SEC * RATE) return { key: null, why: "too short", seconds: speech.length / RATE };
  const e = await embed(speech);
  const scores = Object.entries(voices).map(([k, prints]) => [k, Math.max(...prints.map((p) => cosine(e, p)))]).sort((a, b) => b[1] - a[1]);
  const [best, second] = scores;
  if (!best) return { key: null, why: "no voices enrolled" };
  const ok = best[1] >= THRESHOLD && (!second || best[1] - second[1] >= 0.08);
  return { key: ok ? best[0] : null, score: best[1], second: second?.[1] ?? null, why: ok ? "match" : "no match", seconds: speech.length / RATE,
    close: !ok && best[1] >= THRESHOLD && second && second[1] >= THRESHOLD ? [best[0], second[0]] : null };   // two known voices both match
}

// 16-bit mono WAV, for sending a short clip to be transcribed.
export function encodeWav(samples, rate = RATE) {
  const buf = new ArrayBuffer(44 + samples.length * 2), v = new DataView(buf), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + samples.length * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 0x7fff, true);
  return new Blob([buf], { type: "audio/wav" });
}
// Resample whatever the microphone gives (usually 48 kHz) to 16 kHz.
export async function to16k(samples, rate) {
  if (rate === RATE) return samples;
  const ctx = new OfflineAudioContext(1, Math.ceil((samples.length * RATE) / rate), RATE);
  const buf = ctx.createBuffer(1, samples.length, rate); buf.copyToChannel(samples, 0);
  const src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination); src.start();
  return (await ctx.startRendering()).getChannelData(0);
}

// ---- always-on short memory of the microphone (last 15 s), so the question that triggered Muse can be checked.
export class MicTape {
  constructor(audioCtx, stream, seconds = 15) {
    this.ctx = audioCtx; this.rate = audioCtx.sampleRate; this.len = Math.ceil(seconds * this.rate);
    this.buf = new Float32Array(this.len); this.pos = 0; this.filled = 0; this.marks = [];
    const src = audioCtx.createMediaStreamSource(stream);
    const node = audioCtx.createScriptProcessor(4096, 1, 1);           // simple and everywhere; the audio is tiny
    node.onaudioprocess = (e) => { this.push(e.inputBuffer.getChannelData(0)); e.outputBuffer.getChannelData(0).fill(0); };
    const mute = audioCtx.createGain(); mute.gain.value = 0;
    src.connect(node); node.connect(mute); mute.connect(audioCtx.destination);
    this.node = node;
  }
  push(x) {
    for (let i = 0; i < x.length; i++) { this.buf[this.pos] = x[i]; this.pos = (this.pos + 1) % this.len; }
    this.filled = Math.min(this.len, this.filled + x.length); this.t = performance.now();
  }
  // speech start/stop times from the voice service (with its delay), so we can cut out the last thing said
  mark(kind) { this.marks.push([kind, performance.now()]); if (this.marks.length > 20) this.marks.shift(); }
  // everything heard since a moment (performance.now() time), for enrollment
  since(t0) {
    const now = this.t || performance.now(), n = Math.max(0, Math.min(this.filled, Math.round(((now - t0) / 1000) * this.rate))), out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = this.buf[(this.pos - n + i + this.len * 2) % this.len];
    return { samples: out, rate: this.rate };
  }
  // the most recent stretch of the user's speech, or the last `fallback` seconds if we have no marks
  lastUtterance(fallback = 6) {
    const now = this.t || performance.now(), starts = this.marks.filter((m) => m[0] === "start"), stops = this.marks.filter((m) => m[0] === "stop");
    let from = now - fallback * 1000, to = now;
    const s = starts.at(-1), e = stops.at(-1);
    if (s) { from = s[1] - 1200; to = e && e[1] > s[1] ? e[1] + 200 : now; }
    const back = (ms) => Math.max(0, Math.min(this.filled, Math.round(((now - ms) / 1000) * this.rate)));
    const b0 = back(from), b1 = back(to), out = new Float32Array(Math.max(0, b0 - b1));
    for (let i = 0; i < out.length; i++) out[i] = this.buf[(this.pos - b0 + i + this.len * 2) % this.len];
    return { samples: out, rate: this.rate };
  }
}
