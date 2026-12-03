// Character packs live in public/characters/<id>/character.json, next to their paintings:
// {
//   "name": "Lord Pemberton",
//   "wakeNames": ["pemberton", "lord pemberton"],
//   "persona": "Who he is, in a paragraph.",
//   "image": "portrait.jpg",            the painting, ideally 1200 x 1920
//   "eyesClosed": "eyes-closed.jpg",    optional, same picture with the eyes shut
//   "mouthOpen": "mouth-open.jpg",      optional, same picture mid-word
//   "rig": null                         where the eyes and mouth are. null = find it automatically or mark it by tapping
// }
import * as faceapi from "../vendor/face-api.esm.js";
import { rigFromLandmarks } from "./painted.js";

const loadImg = (src) => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error("could not load " + src)); i.src = src; });
const RIG_KEY = (id) => `portrait.rig.${id}`;

// Outfits: a character can list several, each the same painting with different clothes and the head untouched:
// "outfits": [{ "id": "plum", "name": "Plum silk gown", "desc": "what she is wearing, for her to mention", "image": "...", "eyesClosed": "...", "mouthOpen": "..." }]
// The choice is remembered per character. "daily" picks a different one each day.
const OUTFIT_KEY = (id) => `portrait.outfit.${id}`;
export const savedOutfit = (id) => localStorage.getItem(OUTFIT_KEY(id));
export const saveOutfit = (id, outfitId) => localStorage.setItem(OUTFIT_KEY(id), outfitId);
export function pickOutfit(meta, choice) {
  const list = meta.outfits || [];
  if (!list.length) return { id: "", name: "", desc: "", image: meta.image, eyesClosed: meta.eyesClosed, mouthOpen: meta.mouthOpen };
  if (choice === "daily") { const day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60e3) / 864e5); return list[day % list.length]; }
  return list.find((o) => o.id === choice) || list.find((o) => o.id === meta.outfit) || list[0];
}
export async function loadOutfitImages(id, outfit) {
  const base = `characters/${id}/`;
  const [image, eyesClosed, mouthOpen] = await Promise.all([
    loadImg(base + outfit.image),
    outfit.eyesClosed ? loadImg(base + outfit.eyesClosed).catch(() => null) : null,
    outfit.mouthOpen ? loadImg(base + outfit.mouthOpen).catch(() => null) : null,
  ]);
  return { image, extras: { eyesClosed: eyesClosed || undefined, mouthOpen: mouthOpen || undefined } };
}

export async function loadCharacter(id) {
  const base = `characters/${id}/`;
  const meta = await fetch(base + "character.json").then((r) => { if (!r.ok) throw new Error(`no character called "${id}"`); return r.json(); });
  const outfitChoice = savedOutfit(id) || meta.outfit || "";
  const outfit = pickOutfit(meta, outfitChoice);
  const { image, extras } = await loadOutfitImages(id, outfit);
  // Marks made on this device win, unless the character file's face settings changed since they were made
  // (an update from GitHub should never be hidden by old marks).
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(RIG_KEY(id)) || "null"); } catch {}
  if (saved && meta.rig) {
    const fileNow = JSON.stringify(meta.rig);
    if (!saved.fileRig || saved.fileRig !== fileNow) { saved = null; localStorage.removeItem(RIG_KEY(id)); }
  }
  let rig = saved ? saved.rig : meta.rig || null, rigSource = saved ? "marked on this tablet" : meta.rig ? "character file" : "";
  if (!rig) { rig = await findFace(image).catch(() => null); if (rig) rigSource = "found automatically"; }
  let face = null;
  if (meta.face) {   // "face": "face/face.json", with atlas.png next to it
    try { const f = await fetch(base + meta.face).then((r) => r.json()); const dir = base + meta.face.replace(/[^/]*$/, ""); face = { json: f, atlas: await loadImg(dir + (f.atlas || "atlas.png")) }; }
    catch (e) { console.warn("face frames failed to load", e); }
  }
  return { id, meta, image, extras, rig, rigSource, outfit, outfitChoice, face };
}

export function saveRig(id, rig, meta) { localStorage.setItem(RIG_KEY(id), JSON.stringify({ rig, fileRig: meta?.rig ? JSON.stringify(meta.rig) : null })); }
export function clearRig(id) { localStorage.removeItem(RIG_KEY(id)); }

// Human faces only. Animals need marking by hand (settings, "Mark the face").
let netsReady = null;
export async function findFace(image) {
  netsReady ??= Promise.all([faceapi.nets.tinyFaceDetector.loadFromUri("vendor/model"), faceapi.nets.faceLandmark68TinyNet.loadFromUri("vendor/model")]);
  await netsReady;
  const det = await faceapi.detectSingleFace(image, new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.3 })).withFaceLandmarks(true);
  return det ? rigFromLandmarks(det.landmarks.positions) : null;
}

// A placeholder rig so the app still runs before anyone has marked the face: a centered head.
export function guessRig(image) {
  const w = image.naturalWidth, h = image.naturalHeight, d = w * 0.22;
  return {
    eyes: [{ cx: w / 2 - d / 2, cy: h * 0.32, rx: d * 0.2, ry: d * 0.11 }, { cx: w / 2 + d / 2, cy: h * 0.32, rx: d * 0.2, ry: d * 0.11 }],
    mouth: { cx: w / 2, cy: h * 0.32 + d * 0.95, w: d * 0.75, h: d * 0.22 },
    head: { cx: w / 2, cy: h * 0.32 + d * 0.38, r: d * 1.25, chin: h * 0.32 + d * 1.4 },
  };
}
