// Eyes. Finds faces and recognizes people entirely on the tablet. No image ever leaves the device.
import * as faceapi from "../vendor/face-api.esm.js";
import { matchFace, addFace } from "./memory.js";

export class Vision {
  constructor(video) { this.video = video; this.rotate = "auto"; this.flip = false; this.center = 0; this.main = null; this.name = null; this.lastDescriptor = null; this.lastDescriptorAt = 0; this.light = 0.5; this.ready = false; this.onUpdate = () => {}; }

  async start(stream) {
    this.video.srcObject = stream; await this.video.play().catch(() => {});
    await faceapi.nets.tinyFaceDetector.loadFromUri("vendor/model");
    await faceapi.nets.faceLandmark68TinyNet.loadFromUri("vendor/model");
    await faceapi.nets.faceRecognitionNet.loadFromUri("vendor/model");
    this.hasAge = await faceapi.nets.ageGenderNet.loadFromUri("vendor/model").then(() => true).catch(() => false);   // a rough age guess, to tell a child from an adult
    this.opts = this.normalOpts = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.45 });   // 320 spots smaller, farther faces than 224
    this.canvas = document.createElement("canvas"); this.canvas.width = 32; this.canvas.height = 20;
    this.ctx = this.canvas.getContext("2d", { willReadFrequently: true });
    // motion: compare small grayscale frames to notice anyone moving anywhere in view, even side-on
    this.mcanvas = document.createElement("canvas"); this.mcanvas.width = 64; this.mcanvas.height = 48;
    this.mctx = this.mcanvas.getContext("2d", { willReadFrequently: true }); this.prevGray = null; this.motion = null;
    // the upright camera picture everything else looks at (some tablets hand the page a sideways picture in portrait)
    this.frame = document.createElement("canvas"); this.fctx = this.frame.getContext("2d", { willReadFrequently: true });
    this.probe = 0; this.sinceFace = 0;
    try { this.autoRot = JSON.parse(localStorage.getItem("portrait.camrot") || "null"); } catch { this.autoRot = null; }
    this.ready = true; this.loop();
  }

  // How far to turn the camera picture: the setting, or in "auto" a guess that is confirmed by finding a face.
  rotation(v) {
    if (this.rotate !== "auto") return +this.rotate || 0;
    const sideways = innerHeight > innerWidth && v.videoWidth > v.videoHeight;   // portrait screen, landscape picture
    if (!sideways) return 0;
    const key = `${v.videoWidth}x${v.videoHeight}`;
    if (this.autoRot && this.autoRot.key === key) return this.autoRot.rot;
    return [0, 90, 270][this.probe % 3];          // not known yet: upright first, then each way until a face turns up
  }
  setRotate(rotate, flip, center) { this.rotate = rotate ?? "auto"; this.flip = !!flip; this.center = +center || 0; this.prevGray = null; }
  // The camera sits off to one side of the screen, so someone straight in front of her shows up off-center. This measures that.
  centerOnMe() { if (!this.main || Date.now() - this.main.at > 1500) return null; this.center = Math.max(-0.8, Math.min(0.8, this.rawX)); return this.center; }
  forgetAutoRotation() { this.autoRot = null; localStorage.removeItem("portrait.camrot"); this.prevGray = null; }

  drawFrame(v, rot) {
    const vw = v.videoWidth, vh = v.videoHeight, k = Math.min(1, 640 / Math.max(vw, vh));
    const w = Math.round(vw * k), h = Math.round(vh * k), turn = rot === 90 || rot === 270;
    const f = this.frame, x = this.fctx;
    if (f.width !== (turn ? h : w) || f.height !== (turn ? w : h)) { f.width = turn ? h : w; f.height = turn ? w : h; }
    x.save();
    if (rot === 90) { x.translate(f.width, 0); x.rotate(Math.PI / 2); }
    else if (rot === 270) { x.translate(0, f.height); x.rotate(-Math.PI / 2); }
    else if (rot === 180) { x.translate(f.width, f.height); x.rotate(Math.PI); }
    x.drawImage(v, 0, 0, w, h); x.restore();
    return f;
  }

  async loop() {
    let n = 0;
    while (this.ready) {
      const t0 = performance.now();
      try {
        const cam = this.video;
        if (cam.readyState >= 2 && cam.videoWidth) {
          const rot = this.rotation(cam), v = this.drawFrame(cam, rot), fw = v.width, fh = v.height;
          this.rot = rot;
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
            if (frac > 0.012 && frac < 0.5) this.motion = { x: Math.max(-1, Math.min(1, (this.flip ? -1 : 1) * (1 - 2 * (sx / cnt / 64)) - this.center)), y: 2 * (sy / cnt / 48) - 1, amount: frac, at: Date.now() };
          }
          this.prevGray = gray;
          const identify = this.learning || n++ % 4 === 0;   // recognizing is the slow part: every fourth pass, or every pass while learning a face
          let faces;
          if (identify) {
            let q = faceapi.detectAllFaces(v, this.opts).withFaceLandmarks(true);
            if (this.hasAge) q = q.withAgeAndGender();
            faces = (await q.withFaceDescriptors()).map((f) => ({ box: f.detection.box, descriptor: f.descriptor, age: f.age, gender: f.gender, genderP: f.genderProbability }));
          }
          else faces = (await faceapi.detectAllFaces(v, this.opts)).map((f) => ({ box: f.box }));
          faces.sort((a, b) => b.box.width - a.box.width);
          const f = faces[0];
          if (f) {
            this.rawX = (this.flip ? -1 : 1) * (1 - 2 * ((f.box.x + f.box.width / 2) / fw));
            this.main = { x: Math.max(-1, Math.min(1, this.rawX - this.center)), y: 2 * ((f.box.y + f.box.height / 2) / fh) - 1, size: f.box.width / fw, at: Date.now() };
            this.sinceFace = 0; this.lastFaceAt = Date.now();
            // auto: the first way round that shows a face is the right one; remember it for this camera
            if (this.rotate === "auto" && innerHeight > innerWidth && cam.videoWidth > cam.videoHeight && !(this.autoRot && this.autoRot.key === `${cam.videoWidth}x${cam.videoHeight}`)) {
              this.autoRot = { key: `${cam.videoWidth}x${cam.videoHeight}`, rot }; localStorage.setItem("portrait.camrot", JSON.stringify(this.autoRot));
            }
            if (f.descriptor) {
              this.lastDescriptor = f.descriptor; this.lastDescriptorAt = Date.now();
              if (this.learning) this.learning.push(f.descriptor);
              if (f.age != null) { (this.ages ??= []).push(f.age); if (this.ages.length > 7) this.ages.shift(); if (f.genderP > 0.75) this.gender = f.gender; }
              this.name = matchFace(f.descriptor, this.age()); this.maybe = matchFace.maybe; this.best = matchFace.best;
            }
          } else {
            if (this.main && Date.now() - this.main.at > 1500) { this.main = null; this.name = null; this.maybe = null; this.ages = []; this.gender = null; }
            if (++this.sinceFace % 3 === 0) { this.probe++; this.prevGray = null; }   // auto, still unsure: try the next way round
          }
          this.count = faces.length; this.lastFaces = faces;
          if (this.debugCanvas) this.drawDebug(v, faces);
          this.onUpdate(this);
        }
      } catch (e) { console.warn("vision", e); }
      // Power saver: nobody seen for a minute and nothing moving, so look about once a second instead of 4 to 5 times.
      // Movement in the room switches straight back to full speed.
      const empty = Date.now() - (this.lastFaceAt || 0) > 60e3 && Date.now() - (this.motion?.at || 0) > 5000;
      await new Promise((r) => setTimeout(r, Math.max(80, (empty ? 1000 : 220) - (performance.now() - t0))));   // about 4 to 5 looks a second
    }
  }

  // "Show what she sees": a small mirrored camera view with the face box, motion spot and where she's looking.
  drawDebug(v, faces) {
    const c = this.debugCanvas, want = Math.round(c.width * v.height / v.width);
    if (c.height !== want) c.height = want;                       // match the picture's shape (portrait or landscape)
    const x = c.getContext("2d"), w = c.width, h = c.height;
    x.save(); x.translate(w, 0); x.scale(-1, 1); x.drawImage(v, 0, 0, w, h); x.restore();     // mirrored, like a selfie (v is the upright picture)
    x.lineWidth = 2;
    for (const f of faces) { const b = f.box, sx = w / v.width, sy = h / v.height; x.strokeStyle = f === faces[0] ? "#4f4" : "#ff4"; x.strokeRect(w - (b.x + b.width) * sx, b.y * sy, b.width * sx, b.height * sy); }
    if (this.motion && Date.now() - this.motion.at < 1500) { x.fillStyle = "#f44"; x.beginPath(); x.arc((1 - (1 - (this.flip ? -1 : 1) * this.motion.x) / 2) * w, (this.motion.y + 1) / 2 * h, 6, 0, 7); x.fill(); }
    x.fillStyle = "rgba(0,0,0,.6)"; x.fillRect(0, h - 18, w, 18); x.fillStyle = "#fff"; x.font = "12px monospace";
    x.fillStyle = "rgba(0,0,0,.6)"; x.fillRect(0, 0, w, 18); x.fillStyle = "#fff";
    x.fillText(`turned ${this.rot || 0}${this.rotate === "auto" ? " auto" : ""}${this.flip ? " flipped" : ""}${this.center ? ` centre ${this.center.toFixed(2)}` : ""}`, 4, 13);
    x.fillText(this.main ? `face x ${this.main.x.toFixed(2)} size ${this.main.size.toFixed(2)}${this.name ? " " + this.name : ""}` : this.motion && Date.now() - this.motion.at < 1500 ? `motion x ${this.motion.x.toFixed(2)}` : "nobody", 4, h - 5);
  }

  // Called by the learn_face tool while the person is still standing there.
  // Takes about 5 looks over a couple of seconds (people move a little, so these are slightly different angles), not one.
  async learn(name) {
    // Don't give up if no face is in view this instant (kids duck, lean in, look away): look hard for up to 6 seconds.
    this.learning = this.lastDescriptor && Date.now() - this.lastDescriptorAt < 2000 ? [this.lastDescriptor] : [];
    this.opts = new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.35 });   // bigger and less picky while learning
    const t0 = Date.now(); while (this.learning.length < 6 && Date.now() - t0 < 6000) await new Promise((r) => setTimeout(r, 150));
    this.opts = this.normalOpts;
    const got = this.learning; this.learning = null;
    if (!got.length) return "I still cannot see their face. Ask them to stand back a step, about an arm's length, look right at your eyes, and say their name again. Small children may need to stand on something.";
    for (const d of got.slice(0, 6)) addFace(name, d);
    this.name = name;
    return `learned ${name}'s face from ${got.length} looks. If they turn their head or come back in different light, you can call learn_face again to add more.`;
  }
  // median of the recent age guesses for the face in front, or null
  age() { const a = [...(this.ages || [])].sort((x, y) => x - y); return a.length >= 2 ? a[a.length >> 1] : null; }
  // "an adult man, roughly 40" / "a child, roughly 7": for people she doesn't recognize
  looks() {
    const a = this.age(); if (a == null || !this.main) return null;
    const kind = a < 14 ? "a child" : a < 19 ? "a teenager" : this.gender === "male" ? "an adult man" : this.gender === "female" ? "an adult woman" : "an adult";
    return `${kind}, roughly ${Math.round(a / 5) * 5 || Math.round(a)} (a guess from the camera; don't mention it unless it helps)`;
  }
  stop() { this.ready = false; }
}
