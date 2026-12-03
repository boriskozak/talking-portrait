// A real painting that moves. Takes any portrait image plus a "rig" (where the eyes, mouth and head are)
// and animates it on the GPU: blinks, eyes that follow you, a mouth that opens when she talks,
// brows and smile for moods, breathing and a slight head turn. Same methods as the old SVG portrait,
// so app.js does not care which one it gets.

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// lift: brows up (+) or down (-), in eye heights. tilt: extra lift for her left brow (skeptical).
// smile: mouth corners up. lid: how closed the eyes rest. open: mouth open at rest.
const MOODS = {
  neutral:   { lift: 0,    tilt: 0,    smile: 0.1,  lid: 0.08, open: 0 },
  amused:    { lift: 0.15, tilt: 0,    smile: 0.9,  lid: 0.28, open: 0 },
  surprised: { lift: 0.9,  tilt: 0,    smile: 0,    lid: 0,    open: 0.35 },
  skeptical: { lift: 0.1,  tilt: 0.55, smile: -0.2, lid: 0.3,  open: 0 },
  warm:      { lift: 0.2,  tilt: 0,    smile: 0.55, lid: 0.16, open: 0 },
  sleepy:    { lift: -0.2, tilt: 0,    smile: 0,    lid: 0.62, open: 0 },
  stern:     { lift: -0.45, tilt: 0,   smile: -0.25, lid: 0.25, open: 0 },
  exasperated: { lift: 0.3, tilt: 0,   smile: -0.1, lid: 0.1,  open: 0 },
};

// How long each mood lasts before she relaxes back to neutral (seconds). Sleepy is held by the app while the room is dark.
const MOOD_SECS = { surprised: 1.6, exasperated: 2.2, amused: 4, skeptical: 3, stern: 3, warm: 6, sleepy: Infinity, neutral: Infinity };

const VERT = `attribute vec2 pos; varying vec2 vUv;
void main(){ vUv = vec2(pos.x*0.5+0.5, 0.5-pos.y*0.5); gl_Position = vec4(pos,0.,1.); }`;

const FRAG = `precision highp float;
varying vec2 vUv;
uniform sampler2D img, imgEyes, imgMouth;
uniform float hasEyes, hasMouth;
#define SLOTS 14
uniform sampler2D atlas;
uniform float hasAtlas, gazeWarp;
uniform vec4 faceBox;                  // x, y, width, height of the head area, in image pixels
uniform vec2 atlasGrid;                // columns, rows
uniform vec2 slotCell[SLOTS];          // which atlas cell each layer uses
uniform float slotA[SLOTS];            // how strongly each layer is mixed in, in order
uniform float slotJaw[SLOTS];          // for mouth layers: how far to raise the painted lower jaw, in image pixels
uniform float slotShut[SLOTS];         // ...as a share of that painting's opening (0 = as painted, 1 = closed)
uniform float slotNarrow[SLOTS];       // ...and how much to narrow the mouth while doing it
uniform vec2 imgSize, viewSize, gaze, headOff;
uniform float fitWhole;                 // 1 = show the whole painting (wide windows), 0 = fill the screen (the tablet)
uniform vec4 eyeA, eyeB, mouth, head;          // eyes: cx cy rx ry. mouth: cx cy halfWidth lipHeight. head: cx cy radius chinY
uniform float openAmt, smileAmt, liftA, liftB, closeA, closeB, blinkAmt, breath, dim, warmth;

float g(vec2 p, vec2 c, vec2 r){ vec2 d=(p-c)/r; return exp(-dot(d,d)); }

vec2 toImg(vec2 uv){
  float s = mix(max(viewSize.x/imgSize.x, viewSize.y/imgSize.y), min(viewSize.x/imgSize.x, viewSize.y/imgSize.y), fitWhole);
  vec2 off = (viewSize - imgSize*s)*0.5;
  return (uv*viewSize - off)/s;
}
vec3 tex(vec2 p){ return texture2D(img, clamp(p/imgSize, vec2(0.001), vec2(0.999))).rgb; }
vec3 texE(vec2 p){ return texture2D(imgEyes, clamp(p/imgSize, vec2(0.001), vec2(0.999))).rgb; }
vec3 texM(vec2 p){ return texture2D(imgMouth, clamp(p/imgSize, vec2(0.001), vec2(0.999))).rgb; }

vec2 browWarp(vec2 p, vec4 e, float lift){
  float w = g(p, vec2(e.x, e.y - e.w*2.4), vec2(e.z*1.7, e.w*1.9));
  return vec2(0., -lift*e.w*0.85*w);
}
vec2 gazeShift(vec2 s, vec4 e){
  vec2 q = (s - e.xy)/e.zw;
  float m = 1.0 - smoothstep(0.35, 0.95, length(q));
  return vec2(gaze.x*e.z*0.24, gaze.y*e.w*0.2) * m;
}
// eyelid as a warp: the real skin above the eye stretches down over it and the eye squashes beneath.
// Returns the new sample position in .xy and how much lash-line shadow to add in .z.
vec3 lidWarp(vec2 s, vec4 e, float close){
  vec2 q = (s - e.xy)/e.zw;
  float side = 1.0 - smoothstep(1.0, 1.45, abs(q.x));
  float vert = 1.0 - smoothstep(1.0, 1.6, abs(q.y + 0.3));
  float m = side*vert;
  if (m <= 0.0 || close <= 0.001) return vec3(s, 0.0);
  float shape = sqrt(max(0.0, 1.0 - q.x*q.x*0.85));          // lids follow the almond, not a straight line
  float top = -1.9, lidTop = -1.0*shape - 0.08;
  float lidY = mix(lidTop, 0.95*shape, close);
  float qy;
  if (q.y < lidY) qy = top + (q.y - top)*((lidTop - top)/max(lidY - top, 0.001));
  else qy = mix(lidTop, 1.0, (q.y - lidY)/max(1.0 - lidY, 0.001));
  qy = clamp(qy, -3.0, 3.0);
  vec2 ns = vec2(s.x, e.y + mix(q.y, qy, m)*e.w);
  float lash = m*smoothstep(0.15, 0.5, close)*(1.0 - smoothstep(0.0, 0.18, abs(q.y - lidY)))*(1.0 - smoothstep(0.75, 1.15, abs(q.x)));
  return vec3(ns, lash);
}
vec4 lid(vec2 s, vec4 e, float close){
  vec2 q = (s - e.xy)/e.zw;
  float inEye = 1.0 - smoothstep(0.95, 1.25, length(vec2(q.x, q.y*0.9)));
  float lidY = -1.12 + close*2.25;
  float mask = (1.0 - smoothstep(lidY - 0.1, lidY + 0.04, q.y)) * inEye * smoothstep(0.0, 0.04, close);
  vec3 skin = tex(vec2(s.x, e.y - e.w*1.55));
  skin = mix(skin, tex(vec2(s.x, e.y - e.w*1.9)), 0.4);
  skin *= 1.0 - 0.28*smoothstep(lidY - 0.45, lidY, q.y);          // the lid edge rolls into shadow
  float lash = smoothstep(0.3, 0.6, close) * (1.0 - smoothstep(0.0, 0.14, abs(q.y - lidY))) * inEye;
  skin = mix(skin, skin*0.35, lash);
  return vec4(skin, mask);
}

void main(){
  vec2 p = toImg(vUv);
  if (p.x < 0.0 || p.y < 0.0 || p.x > imgSize.x || p.y > imgSize.y) { gl_FragColor = vec4(0.043, 0.027, 0.02, 1.0); return; }
  vec2 d = vec2(0.);

  // breathing: the body below the chin rises and falls, the head rides along a little less
  float body = smoothstep(head.w - head.z*0.3, head.w + head.z*0.7, p.y);
  float headW = g(p, head.xy, vec2(head.z*1.2, head.z*1.45));
  d.y += breath*head.z*0.010*body + breath*head.z*0.004*headW;
  // the head turns a touch toward whoever she is looking at
  d += headOff*headW;
  // brows
  d += browWarp(p, eyeA, liftA) + browWarp(p, eyeB, liftB);
  // smile: lift the mouth corners
  float mw = mouth.z;
  float cl = g(p, vec2(mouth.x - mw, mouth.y), vec2(mw*0.5, mw*0.45));
  float cr = g(p, vec2(mouth.x + mw, mouth.y), vec2(mw*0.5, mw*0.45));
  d.y -= smileAmt*mouth.w*0.45*(cl + cr);
  d.x += smileAmt*mw*0.07*(cr - cl);
  // jaw: everything under the lip seam drops, fading out below the chin
  float gap = openAmt*mouth.w*0.95*(1.0 - hasMouth);
  float cornerT = smoothstep(0.65*mw, 1.25*mw, abs(p.x - mouth.x));
  float tw = mix(mouth.w*0.16, mouth.w*1.8, cornerT);
  float below = smoothstep(mouth.y - tw, mouth.y + tw, p.y);
  float jawX = exp(-pow((p.x - mouth.x)/(mw*1.7), 2.0));
  float chinFade = 1.0 - smoothstep(head.w, head.w + head.z*0.45, p.y);
  d.y += gap*below*jawX*mix(0.35, 1.0, chinFade);
  d.y -= gap*0.12*(1.0 - below)*g(p, mouth.xy, vec2(mw*1.15, mouth.w*1.3));

  vec2 s0 = p - d;
  float lashA = 0.0, lashB = 0.0;
  vec2 sl = s0;
  // resting lids (sleepy, skeptical) always use the squash. Blinks use the painted closed eyes when there are some.
  float bl = hasEyes > 0.5 ? 0.0 : blinkAmt;
  vec3 wa = lidWarp(sl, eyeA, max(closeA, bl)); sl = wa.xy; lashA = wa.z;
  vec3 wb = lidWarp(sl, eyeB, max(closeB, bl)); sl = wb.xy; lashB = wb.z;
  vec2 s = sl - (gazeShift(sl, eyeA)*(1.0 - closeA) + gazeShift(sl, eyeB)*(1.0 - closeB))*gazeWarp;
  vec3 col = tex(s);
  col *= 1.0 - 0.4*clamp(lashA + lashB, 0.0, 1.0);

  if (hasEyes > 0.5) {
    // crossfade to the painted closed-eye version, only around each eye
    float ma = 1.0 - smoothstep(1.2, 1.7, length((s0 - eyeA.xy)/eyeA.zw*vec2(1.0, 0.7)));
    float mb = 1.0 - smoothstep(1.2, 1.7, length((s0 - eyeB.xy)/eyeB.zw*vec2(1.0, 0.7)));
    col = mix(col, texE(s0), clamp((ma + mb)*smoothstep(0.15, 0.85, blinkAmt), 0.0, 1.0));
  }
  if (hasMouth > 0.5) {
    // crossfade to the painted open-mouth version, from the lips down to the chin
    vec2 mq = (s0 - vec2(mouth.x, mouth.y + mouth.w*0.6)) / vec2(mw*1.5, mouth.w*2.6 + (head.w - mouth.y)*0.6);
    float mm = 1.0 - smoothstep(0.6, 1.0, length(mq));
    col = mix(col, texM(s0), mm*smoothstep(0.05, 0.75, openAmt));
  }

  // painted face frames (glances, expressions, blinks, mouth shapes), layered in order
  if (hasAtlas > 0.5) {
    vec2 fb = (s0 - faceBox.xy) / faceBox.zw;
    if (fb.x > 0.0 && fb.y > 0.0 && fb.x < 1.0 && fb.y < 1.0) {
      for (int i = 0; i < SLOTS; i++) {
        if (slotA[i] > 0.002) {
          vec2 q = s0;
          float keepUpper = 1.0;
          if (slotJaw[i] > 0.0) {
            // partly closing the painted open mouth: the lower jaw rises, and the mouth narrows toward the middle
            float shut = slotShut[i];
            float under = smoothstep(mouth.y - mouth.w*0.15, mouth.y + mouth.w*0.45, s0.y);
            float fade = 1.0 - smoothstep(head.w + mouth.w*0.6, head.w + mouth.w*3.5, s0.y);
            float across = exp(-pow((s0.x - mouth.x)/(mouth.z*2.2), 2.0));
            float band = across * (1.0 - smoothstep(head.w, head.w + mouth.w*3.0, s0.y)) * smoothstep(mouth.y - mouth.w*2.0, mouth.y - mouth.w*0.5, s0.y);
            q.x = mouth.x + (s0.x - mouth.x) * (1.0 + slotNarrow[i]*band);
            q.y += slotJaw[i]*under*fade*across;
            keepUpper = mix(1.0 - smoothstep(0.1, 0.45, shut), 1.0, under);  // partly closed: her own closed upper lip comes back quickly, so the open painting never shows as a half-transparent smudge
          }
          vec2 fq = (q - faceBox.xy) / faceBox.zw;
          vec4 t = texture2D(atlas, (slotCell[i] + clamp(fq, 0.002, 0.998)) / atlasGrid);
          t.a *= keepUpper;
          col = mix(col, t.rgb, t.a * slotA[i]);
        }
      }
    }
  }
  // inside of the mouth, filling the gap the jaw opened
  if (gap > 0.6) {
    float dx = (p.x - mouth.x)/(mw*0.82);
    float lens = max(0.0, 1.0 - dx*dx);
    vec2 cq = vec2(dx, (p.y - (mouth.y + gap*0.42)) / max(gap*0.55*lens, 0.6));
    float cav = (1.0 - smoothstep(0.75, 1.0, abs(cq.y))) * (1.0 - smoothstep(0.85, 1.0, abs(dx))) * smoothstep(1.5, 4.0, gap);
    vec3 lipTone = tex(vec2(mouth.x, mouth.y + mouth.w*0.3));
    vec3 cavCol = mix(vec3(0.16, 0.05, 0.04), lipTone*0.45, smoothstep(0.3, 1.0, abs(cq.y)));
    float teeth = smoothstep(0.32, 0.5, openAmt) * smoothstep(-1.0, -0.72, cq.y) * (1.0 - smoothstep(-0.62, -0.38, cq.y)) * (1.0 - smoothstep(0.45, 0.8, abs(cq.x)));
    cavCol = mix(cavCol, vec3(0.80, 0.74, 0.64)*mix(vec3(1.), tex(head.xy)*1.2, 0.25), teeth*0.85);
    col = mix(col, cavCol, cav*0.9);
  }

  // candle warmth, a soft vignette, and dimming for night
  col *= mix(vec3(1.0), vec3(1.04, 1.0, 0.93), warmth);
  vec2 v = vUv - 0.5; col *= 1.0 - 0.38*smoothstep(0.35, 0.85, length(v*vec2(1.0, 0.8)));
  col *= 1.0 - dim;
  gl_FragColor = vec4(col, 1.0);
}`;

export class PaintedPortrait {
  // canvas: a <canvas>. image: a loaded HTMLImageElement. rig: { eyes: [{cx,cy,rx,ry},{...}], mouth: {cx,cy,w,h}, head: {cx,cy,r,chin} } in image pixels.
  constructor(canvas, image, rig, extras = {}) {
    this.canvas = canvas; this.image = image; this.rig = rig; this.extras = extras;
    this.s = { gx: 0, gy: 0.05, mouth: 0, blink: 0, ...MOODS.neutral };
    this.t = { gx: 0, gy: 0.05, mouth: 0, ...MOODS.neutral };
    this.mood = "neutral"; this.awake = false; this.nextBlink = 2; this.blinkT = -1; this.idleT = 0;
    this.time = 0; this.dimNow = 0; this.dimTarget = 0; this.talkPhase = 0;
    this.rand = mulberry(1642);
    this.initGL();
    addEventListener("resize", () => this.resize()); this.resize();
  }

  initGL() {
    const gl = this.gl = this.canvas.getContext("webgl", { antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error("This browser has no WebGL, so the painting can't move.");
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const prog = this.prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "pos"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = {};
    for (const n of ["fitWhole", "atlas", "hasAtlas", "gazeWarp", "faceBox", "atlasGrid", "imgEyes", "imgMouth", "hasEyes", "hasMouth", "img", "imgSize", "viewSize", "gaze", "headOff", "eyeA", "eyeB", "mouth", "head", "openAmt", "smileAmt", "liftA", "liftB", "closeA", "closeB", "blinkAmt", "breath", "dim", "warmth"]) this.u[n] = gl.getUniformLocation(prog, n);
    this.setImage(this.image, this.rig, this.extras);
    this.u.slotCell = gl.getUniformLocation(prog, "slotCell"); this.u.slotA = gl.getUniformLocation(prog, "slotA"); this.u.slotJaw = gl.getUniformLocation(prog, "slotJaw"); this.u.slotShut = gl.getUniformLocation(prog, "slotShut"); this.u.slotNarrow = gl.getUniformLocation(prog, "slotNarrow");
    gl.uniform1f(this.u.hasAtlas, 0); gl.uniform1f(this.u.gazeWarp, 1);
  }

  // extras: { eyesClosed: img, mouthOpen: img }, optional. They must be the same size and pose as the main painting.
  setImage(image, rig, extras = {}) {
    const gl = this.gl; this.image = image; this.rig = rig;
    this.texs = this.texs || [gl.createTexture(), gl.createTexture(), gl.createTexture()];
    const load = (unit, im) => {
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, this.texs[unit]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    };
    load(0, image); load(1, extras.eyesClosed || image); load(2, extras.mouthOpen || image);
    gl.uniform1i(this.u.img, 0); gl.uniform1i(this.u.imgEyes, 1); gl.uniform1i(this.u.imgMouth, 2);
    gl.uniform1f(this.u.hasEyes, extras.eyesClosed ? 1 : 0); gl.uniform1f(this.u.hasMouth, extras.mouthOpen ? 1 : 0);
    gl.uniform2f(this.u.imgSize, image.naturalWidth || image.width, image.naturalHeight || image.height);
    const [a, b] = rig.eyes;
    gl.uniform4f(this.u.eyeA, a.cx, a.cy, a.rx, a.ry); gl.uniform4f(this.u.eyeB, b.cx, b.cy, b.rx, b.ry);
    gl.uniform4f(this.u.mouth, rig.mouth.cx, rig.mouth.cy, rig.mouth.w / 2, rig.mouth.h);
    gl.uniform4f(this.u.head, rig.head.cx, rig.head.cy, rig.head.r, rig.head.chin);
  }

  // Face frames: { box: [x, y, w, h], grid: [cols, rows], cells: { label: [col, row] } } plus the packed atlas image.
  setFaceFrames(atlasImg, face) {
    const gl = this.gl;
    if (!atlasImg || !face) { this.face = null; gl.uniform1f(this.u.hasAtlas, 0); return; }
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    if (atlasImg.naturalWidth > max || atlasImg.naturalHeight > max) { console.warn(`face frames are ${atlasImg.naturalWidth}x${atlasImg.naturalHeight}, this screen allows ${max}`); return; }
    this.atlasTex = this.atlasTex || gl.createTexture();
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlasImg);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(this.u.atlas, 3); gl.uniform1f(this.u.hasAtlas, 1);
    gl.uniform4f(this.u.faceBox, ...face.box); gl.uniform2f(this.u.atlasGrid, ...face.grid);
    this.face = face; this.has = (k) => !!face.cells[k];
    // painted blinks and mouths replace the older two-picture versions
    if (this.has("blink")) gl.uniform1f(this.u.hasEyes, 1);
    if (["mouth-slight", "mouth-mid", "mouth-wide", "mouth-round", "mouth-ee", "mouth-open"].some(this.has)) gl.uniform1f(this.u.hasMouth, 1);
    this.fw = this.fw || {};
  }

  // Mouth shape from her voice: { slight, wide, round, ee } each 0..1, already scaled by how open she is.
  setViseme(v) { this.t.vis = v; }

  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.canvas.clientWidth * dpr) || 1200;
    this.canvas.height = Math.round(this.canvas.clientHeight * dpr) || 1920;
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  // where a tap on the screen lands on the painting, in image pixels
  screenToImage(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect(), iw = this.image.naturalWidth, ih = this.image.naturalHeight;
    const va = r.width / r.height, ia = iw / ih, whole = va > ia * 1.15 || va < ia / 1.15;
    const sc = whole ? Math.min(r.width / iw, r.height / ih) : Math.max(r.width / iw, r.height / ih), ox = (r.width - iw * sc) / 2, oy = (r.height - ih * sc) / 2;
    return { x: (clientX - r.left - ox) / sc, y: (clientY - r.top - oy) / sc };
  }

  setGaze(nx, ny) { this.t.gx = clamp(nx, -1, 1); this.t.gy = clamp(ny, -1, 1); }
  setMouth(level) { this.t.mouth = clamp(level, 0, 1); }
  setExpression(mood) {
    this.mood = MOODS[mood] ? mood : "neutral";
    this.moodLeft = MOOD_SECS[this.mood] ?? 4;
    // a painted expression replaces the warp version of that mood
    const painted = this.face && (this.has(this.mood) || (this.mood === "exasperated" && this.has("look-up")));
    Object.assign(this.t, painted ? { ...MOODS.neutral, open: 0 } : MOODS[this.mood]);
  }
  setAwake(on) { this.awake = on; if (!on) { this.t.gx = 0; this.t.gy = 0.05; this.t.mouth = 0; } }   // rest looking straight out, no side bias
  setDim(v) { this.dimTarget = clamp(v, 0, 0.92); }

  tick(time, dt) {
    const s = this.s, t = this.t, k = 1 - Math.exp(-dt * 9), slow = 1 - Math.exp(-dt * 3.5);
    this.time = time;
    if (this.moodLeft !== undefined && this.moodLeft !== Infinity) { this.moodLeft -= dt; if (this.moodLeft <= 0) this.setExpression("neutral"); }
    if (!this.awake) {            // a painting that is only almost still: her eyes drift now and then
      this.idleT -= dt;
      // idle drift goes either way, evenly
      if (this.idleT <= 0) { this.idleT = 5 + this.rand() * 9; t.gx = (this.rand() - 0.5) * 0.6; t.gy = (this.rand() - 0.5) * 0.2; }
    }
    s.gx = lerp(s.gx, t.gx, this.awake ? k : slow * 0.4); s.gy = lerp(s.gy, t.gy, this.awake ? k : slow * 0.4);
    // mouth: open fast, close a little slower, so syllables read as movement instead of flicker
    // syllable envelope: opens in about 50 ms, relaxes over about 110 ms, so the mouth moves at speech pace, not sound-wave pace
    const mk = t.mouth > s.mouth ? 18 : 9; s.mouth = lerp(s.mouth, t.mouth, 1 - Math.exp(-dt * mk));
    for (const key of ["lift", "tilt", "smile", "lid", "open"]) s[key] = lerp(s[key], t[key], slow);
    this.nextBlink -= dt;
    if (this.nextBlink <= 0 && this.blinkT < 0) { this.blinkT = 0; this.nextBlink = (this.awake ? 2.4 : 6) + this.rand() * 4; if (this.rand() < 0.15) this.nextBlink = 0.35; }
    if (this.blinkT >= 0) { this.blinkT += dt; const p = this.blinkT / 0.17; s.blink = p < 1 ? Math.sin(p * Math.PI) : 0; if (p >= 1) this.blinkT = -1; }
    this.talkPhase += dt * (s.mouth > 0.05 ? 1 : 0);
    this.dimNow = lerp(this.dimNow, this.dimTarget, slow * 0.5);
    if (this.face) this.faceWeights(dt);
    this.draw();
  }

  faceWeights(dt) {
    const s = this.s, fw = this.fw, has = this.has, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const want = {};
    for (const m of ["amused", "surprised", "skeptical", "stern", "sleepy"]) want[m] = this.mood === m ? 1 : 0;
    const roll = this.mood === "exasperated" ? 1 : 0;
    // eyes slide smoothly with the warp; past halfway they dart to the painted side glance (with a little slack so they don't flicker)
    const side = this.side = s.gx < -0.5 ? "left" : s.gx > 0.5 ? "right" : Math.abs(s.gx) < 0.35 ? "" : this.side || "";
    want["look-left"] = side === "left" ? 1 - roll : 0; want["look-right"] = side === "right" ? 1 - roll : 0;
    want["look-up"] = Math.max(roll, ss(0.4, 0.95, -s.gy));
    want.blink = ss(0.1, 0.8, s.blink);
    // Mouth: one painted shape at a time. Pick it from how open she is and the vowel color, hold it at least
    // 120 ms (real syllables last 150 to 250 ms), then swap quickly. Half-faded shapes look like ghosts.
    const { shape, open: o } = this.pickMouth(dt);
    this.jawOpen = o;
    for (const k of ["mouth-slight", "mouth-mid", "mouth-wide", "mouth-round", "mouth-ee", "mouth-open"]) if (has(k)) want[k] = k === shape ? (this.rig.mouth.travel?.[k] || k === "mouth-wide" ? ss(0.0, 0.06, o) : 1) : 0;
    // smooth: moods and glances ease in, mouths snap
    for (const k of Object.keys(want)) {
      // mouths swap in about 40 ms; blinks are quick; moods and glances ease in over about a quarter second
      const rate = k.startsWith("mouth") ? 26 : k === "blink" ? 60 : k.startsWith("look") ? 16 : 4;
      fw[k] = lerp(fw[k] || 0, want[k], 1 - Math.exp(-dt * rate));
    }
    // with painted glances, the warp only adds a little in-between motion
    this.gl.uniform1f(this.u.gazeWarp, 1);
  }

  // How open her mouth is, 0..1, from the smoothed loudness. Measured on her voice: speech mostly sits at 0.17 to 0.45,
  // so normal syllables land at a third to two thirds open and only loud emphasis reaches the full "ah".
  // The open mouth is the "mouth-wide" painting with its jaw raised by however much she is NOT open.
  // Clear "oo" and "ee" vowels switch to their own paintings, held at least 120 ms so they never flicker.
  pickMouth(dt) {
    const has = this.has, e = this.s.mouth, v = this.t.vis || {};
    const o = Math.pow(clamp((e - 0.09) / 0.5, 0, 1), 0.8);
    const tr = this.rig.mouth.travel || { "mouth-wide": this.rig.mouth.h * 3.0 };
    const sizes = Object.entries(tr).filter(([k]) => has(k)).sort((a, b) => a[1] - b[1]);
    // Opening she needs, in pixels. Most of the loudness range goes to the smaller paintings, so normal talking
    // uses the slight and mid mouths and the big "ah" only shows on her loudest tenth.
    const breaks = sizes.length >= 3 ? [0.15, 0.6, 1] : sizes.length === 2 ? [0.6, 1] : [1];
    let need = 0, lo = 0, prev = 0;
    for (let i = 0; i < sizes.length; i++) { const hi = breaks[Math.min(i, breaks.length - 1)]; if (o <= hi || i === sizes.length - 1) { need = prev + (sizes[i][1] - prev) * clamp((o - lo) / Math.max(1e-6, hi - lo), 0, 1); break; } lo = hi; prev = sizes[i][1]; }
    // per-character: some paintings have bigger mouths than others, so "openScale" in the rig turns the whole range down (Ruby is 1)
    need *= this.rig.mouth.openScale ?? 1;
    const m = this.ms = this.ms || { shape: "", held: 1 };
    m.held += dt;
    let want = "";
    if (o > 0.01 && sizes.length) {
      // smallest painting that opens at least that far; a little slack keeps it from flipping at the boundary
      const cur = sizes.find(([k]) => k === m.shape);
      if (cur && need <= cur[1] && need > cur[1] * 0.55) want = m.shape;
      else want = (sizes.find(([, t]) => need <= t) || sizes[sizes.length - 1])[0];
    }
    const tot = (v.slight || 0) + (v.wide || 0) + (v.round || 0) + (v.ee || 0) + 1e-6;
    if (o > 0.35 && (v.round || 0) / tot > 0.6 && has("mouth-round")) want = "mouth-round";
    else if (o > 0.35 && (v.ee || 0) / tot > 0.6 && has("mouth-ee")) want = "mouth-ee";
    const vowel = (k) => k === "mouth-round" || k === "mouth-ee";
    if (want !== m.shape && (m.held >= 0.12 || !vowel(want) && !vowel(m.shape))) { m.shape = want; m.held = 0; }
    this.need = need; this.travel = tr;
    return { shape: m.shape, open: o };
  }

  // Order matters: later layers sit on top. Each group is turned into exact weighted averages.
  faceLayers() {
    const groups = [["amused", "surprised", "skeptical", "stern", "sleepy"], ["look-left", "look-right", "look-up"], ["blink"], ["mouth-slight", "mouth-mid", "mouth-wide", "mouth-round", "mouth-ee", "mouth-open"]];
    const cells = [], alphas = [], jaws = [], shuts = [], narrows = [];
    const tr = this.travel || {}, biggest = Math.max(1, ...Object.values(tr));
    for (const g of groups) {
      const ks = g.filter((k) => this.face.cells[k] && (this.fw[k] || 0) > 0.002);
      const total = ks.reduce((a, k) => a + this.fw[k], 0), scale = total > 1 ? 1 / total : 1;
      let acc = 1 - Math.min(1, total);
      for (const k of ks) { const w = this.fw[k] * scale; acc += w; cells.push(...this.face.cells[k]); alphas.push(acc > 0 ? w / acc : 0); const t = tr[k]; if (t) { const jaw = Math.max(0, t - (this.need || 0)), shut = jaw / t; jaws.push(jaw); shuts.push(shut); narrows.push(0.6 * shut * t / biggest); } else { jaws.push(0); shuts.push(0); narrows.push(0); } }
    }
    while (alphas.length < 14) { cells.push(0, 0); alphas.push(0); jaws.push(0); shuts.push(0); narrows.push(0); }
    const f = (a) => new Float32Array(a.slice(0, 14));
    return { cells: new Float32Array(cells.slice(0, 28)), alphas: f(alphas), jaws: f(jaws), shuts: f(shuts), narrows: f(narrows) };
  }

  draw() {
    if (this.face) { const L = this.faceLayers(); this.gl.uniform2fv(this.u.slotCell, L.cells); this.gl.uniform1fv(this.u.slotA, L.alphas); this.gl.uniform1fv(this.u.slotJaw, L.jaws); this.gl.uniform1fv(this.u.slotShut, L.shuts); this.gl.uniform1fv(this.u.slotNarrow, L.narrows); }
    const gl = this.gl, u = this.u, s = this.s, r = this.rig;
    gl.uniform2f(u.viewSize, this.canvas.width, this.canvas.height);
    // fill the screen when its shape is close to the painting's (the tablet), otherwise show all of her
    const va = this.canvas.width / this.canvas.height, ia = this.image.naturalWidth / this.image.naturalHeight;
    gl.uniform1f(u.fitWhole, va > ia * 1.15 || va < ia / 1.15 ? 1 : 0);
    gl.uniform2f(u.gaze, s.gx, s.gy);
    // head follows the eyes a little, and nods slightly while she talks
    const nod = Math.sin(this.talkPhase * 5.1) * 0.5 + Math.sin(this.talkPhase * 2.3) * 0.5;
    gl.uniform2f(u.headOff, s.gx * r.head.r * 0.05, s.gy * r.head.r * 0.02 + nod * s.mouth * r.head.r * 0.012);
    const open = clamp(s.open + s.mouth * 0.85, 0, 1);
    gl.uniform1f(u.openAmt, open);
    gl.uniform1f(u.smileAmt, s.smile);
    // eyeA is on the left of the picture, which is her right side; tilt raises her left brow (picture right)
    gl.uniform1f(u.liftA, s.lift); gl.uniform1f(u.liftB, s.lift + s.tilt);
    gl.uniform1f(u.closeA, clamp(s.lid, 0, 1)); gl.uniform1f(u.closeB, clamp(s.lid + s.tilt * 0.15, 0, 1));
    gl.uniform1f(u.blinkAmt, clamp(s.blink, 0, 1));
    gl.uniform1f(u.breath, Math.sin(this.time * 1.25));
    gl.uniform1f(u.dim, this.dimNow);
    gl.uniform1f(u.warmth, 0.6);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

// Turn face-api's 68 points (in image pixels) into a rig.
export function rigFromLandmarks(pts) {
  const P = (i) => pts[i], avg = (ids) => ids.reduce((a, i) => ({ x: a.x + P(i).x / ids.length, y: a.y + P(i).y / ids.length }), { x: 0, y: 0 });
  const eye = (ids) => {
    const xs = ids.map((i) => P(i).x), ys = ids.map((i) => P(i).y), c = avg(ids);
    const rx = (Math.max(...xs) - Math.min(...xs)) / 2 * 1.1;
    return { cx: c.x, cy: c.y, rx, ry: Math.max(rx * 0.48, (Math.max(...ys) - Math.min(...ys)) / 2 * 1.35) };
  };
  const eyes = [eye([36, 37, 38, 39, 40, 41]), eye([42, 43, 44, 45, 46, 47])];
  const seam = avg([60, 61, 62, 63, 64, 65, 66, 67]);
  const mouth = { cx: (P(48).x + P(54).x) / 2, cy: seam.y, w: Math.hypot(P(54).x - P(48).x, P(54).y - P(48).y), h: Math.max(P(57).y - P(51).y, 4) };
  const jaw = [...Array(17).keys()].map(P), jx = jaw.map((p) => p.x);
  const head = { cx: (Math.min(...jx) + Math.max(...jx)) / 2, cy: (eyes[0].cy + eyes[1].cy) / 2 + (P(8).y - (eyes[0].cy + eyes[1].cy) / 2) * 0.25, r: (Math.max(...jx) - Math.min(...jx)) / 2 * 1.15, chin: P(8).y };
  return { eyes, mouth, head };
}

// A rig from six taps, for animals and anything face-api can't read: each eye's two corners
// (left eye in the picture first), then the two corners of the mouth. All in image pixels.
export function rigFromTaps([a1, a2, b1, b2, m1, m2]) {
  const eye = (p, q) => { const w = Math.hypot(q.x - p.x, q.y - p.y); return { cx: (p.x + q.x) / 2, cy: (p.y + q.y) / 2, rx: w * 0.55, ry: w * 0.3 }; };
  const eyes = [eye(a1, a2), eye(b1, b2)];
  const d = Math.hypot(eyes[1].cx - eyes[0].cx, eyes[1].cy - eyes[0].cy), eyesY = (eyes[0].cy + eyes[1].cy) / 2;
  const mw = Math.hypot(m2.x - m1.x, m2.y - m1.y), my = (m1.y + m2.y) / 2;
  return {
    eyes,
    mouth: { cx: (m1.x + m2.x) / 2, cy: my, w: mw, h: Math.max(mw * 0.3, d * 0.12) },
    head: { cx: (eyes[0].cx + eyes[1].cx) / 2, cy: eyesY + (my - eyesY) * 0.4, r: Math.max(d * 1.25, mw), chin: my + Math.max(d * 0.45, mw * 0.4) },
  };
}

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
