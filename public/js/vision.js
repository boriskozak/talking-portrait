// Eyes. Finds faces and recognizes people entirely on the tablet. No image ever leaves the device.
import * as faceapi from "../vendor/face-api.esm.js";
import { matchFace, addFace } from "./memory.js";

export class Vision {
  constructor(video) { this.video = video; this.main = null; this.name = null; this.lastDescriptor = null; this.lastDescriptorAt = 0; this.light = 0.5; this.ready = false; this.onUpdate = () => {}; }

  async start(stream) {
    this.video.srcObject = stream; await this.video.play().catch(() => {});
    await faceapi.nets.tinyFaceDetector.loadFromUri("vendor/model");
    await faceapi.nets.faceLandmark68TinyNet.loadFromUri("vendor/model");
    await faceapi.nets.faceRecognitionNet.loadFromUri("vendor/model");
    this.opts = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.45 });   // 320 spots smaller, farther faces than 224
    this.canvas = document.createElement("canvas"); this.canvas.width = 32; this.canvas.height = 20;
    this.ctx = this.canvas.getContext("2d", { willReadFrequently: true });
    // motion: compare small grayscale frames to notice anyone moving anywhere in view, even side-on
    this.mcanvas = document.createElement("canvas"); this.mcanvas.width = 64; this.mcanvas.height = 48;
    this.mctx = this.mcanvas.getContext("2d", { willReadFrequently: true }); this.prevGray = null; this.motion = null;
    this.ready = true; this.loop();
  }

  async loop() {
    let n = 0;
    while (this.ready) {
      const t0 = performance.now();
      try {
        const v = this.video;
        if (v.readyState >= 2 && v.videoWidth) {
          this.ctx.drawImage(v, 0, 0, 32, 20);
          const px = this.ctx.getImageData(0, 0, 32, 20).data; let sum = 0;
          for (let i = 0; i < px.length; i += 4) sum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
          this.light = this.light * 0.8 + (sum / (px.length / 4) / 255) * 0.2;
          this.mctx.drawImage(v, 0, 0, 64, 48);
          const mp = this.mctx.getImageData(0, 0, 64, 48).data, gray = new Float32Array(64 * 48);
          for (let i = 0; i < gray.length; i++) gray[i] = 0.3 * mp[i * 4] + 0.59 * mp[i * 4 + 1] + 0.11 * mp[i * 4 + 2];
          if (this.prevGray) {
            let cnt = 0, sx = 0, sy = 0;
            for (let y = 0; y < 48; y++) for (let x = 0; x < 64; x++) { const i = y * 64 + x; if (Math.abs(gray[i] - this.prevGray[i]) > 22) { cnt++; sx += x; sy += y; } }
            const frac = cnt / gray.length;
            // ignore tiny flicker and whole-frame changes (lights switching, camera exposure jumps)
            if (frac > 0.012 && frac < 0.5) this.motion = { x: 1 - 2 * (sx / cnt / 64), y: 2 * (sy / cnt / 48) - 1, amount: frac, at: Date.now() };
          }
          this.prevGray = gray;
          const identify = n++ % 4 === 0;            // recognizing is the slow part, so do it on every fourth pass
          let faces;
          if (identify) faces = (await faceapi.detectAllFaces(v, this.opts).withFaceLandmarks(true).withFaceDescriptors()).map((f) => ({ box: f.detection.box, descriptor: f.descriptor }));
          else faces = (await faceapi.detectAllFaces(v, this.opts)).map((f) => ({ box: f.box }));
          faces.sort((a, b) => b.box.width - a.box.width);
          const f = faces[0];
          if (f) {
            this.main = { x: 1 - 2 * ((f.box.x + f.box.width / 2) / v.videoWidth), y: 2 * ((f.box.y + f.box.height / 2) / v.videoHeight) - 1, size: f.box.width / v.videoWidth, at: Date.now() };
            if (f.descriptor) { this.lastDescriptor = f.descriptor; this.lastDescriptorAt = Date.now(); this.name = matchFace(f.descriptor); }
          } else if (this.main && Date.now() - this.main.at > 1500) { this.main = null; this.name = null; }
          this.count = faces.length; this.lastFaces = faces;
          if (this.debugCanvas) this.drawDebug(v, faces);
          this.onUpdate(this);
        }
      } catch (e) { console.warn("vision", e); }
      await new Promise((r) => setTimeout(r, Math.max(80, 220 - (performance.now() - t0))));   // about 4 to 5 looks a second
    }
  }

  // "Show what she sees": a small mirrored camera view with the face box, motion spot and where she's looking.
  drawDebug(v, faces) {
    const c = this.debugCanvas, x = c.getContext("2d"), w = c.width, h = c.height;
    x.save(); x.translate(w, 0); x.scale(-1, 1); x.drawImage(v, 0, 0, w, h); x.restore();     // mirrored, like a selfie
    x.lineWidth = 2;
    for (const f of faces) { const b = f.box, sx = w / v.videoWidth, sy = h / v.videoHeight; x.strokeStyle = f === faces[0] ? "#4f4" : "#ff4"; x.strokeRect(w - (b.x + b.width) * sx, b.y * sy, b.width * sx, b.height * sy); }
    if (this.motion && Date.now() - this.motion.at < 1500) { x.fillStyle = "#f44"; x.beginPath(); x.arc((1 - (1 - this.motion.x) / 2) * w, (this.motion.y + 1) / 2 * h, 6, 0, 7); x.fill(); }
    x.fillStyle = "rgba(0,0,0,.6)"; x.fillRect(0, h - 18, w, 18); x.fillStyle = "#fff"; x.font = "12px monospace";
    x.fillText(this.main ? `face x ${this.main.x.toFixed(2)} size ${this.main.size.toFixed(2)}${this.name ? " " + this.name : ""}` : this.motion && Date.now() - this.motion.at < 1500 ? `motion x ${this.motion.x.toFixed(2)}` : "nobody", 4, h - 5);
  }

  // Called by the learn_face tool while the person is still standing there.
  learn(name) {
    if (!this.lastDescriptor || Date.now() - this.lastDescriptorAt > 4000) return "I cannot see a face clearly right now. Ask them to stand in front of you.";
    addFace(name, this.lastDescriptor); this.name = name; return `learned ${name}'s face`;
  }
  stop() { this.ready = false; }
}
