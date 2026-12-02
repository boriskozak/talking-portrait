// Everything you might want to change lives here or in the on-screen settings (press and hold anywhere, click the gear, or press S).
const DEFAULTS = {
  character: "ruby",           // folder under public/characters. The character file there supplies the name, wake names and persona unless you change them in settings.
  characterName: "Dame Ottoline",
  wakeNames: ["ottoline", "otto line", "odoline", "dame"],    // what the transcript might hear when someone says her name
  persona: `You are Dame Ottoline Quillfeather, a portrait painted in 1642 who has hung on walls for nearly four centuries and woke up recently in this family's home. You are dry, quick, fond of the household, a little vain about your ruff collar, and curious about the modern world, which you misunderstand in charming ways. You are never mean.`,
  brain: "auto",               // "auto" follows the server. "realtime" = OpenAI speech to speech. "pipeline" = transcribe, think with the server's text model (Muse works), speak.
  wakeMode: "name",            // "name" = also wakes when she hears her name across the room. "face" = only a face in front of her or a tap.
  greetOnFace: true,
  quietStart: "21:00", quietEnd: "06:30",    // no unprompted greetings in this window
  dailyMinutes: 60,            // cap on talk time per day, to keep the bill predictable
  lat: 40.84, lon: -74.2,      // for outdoor weather comments
  deviceToken: "",             // must match DEVICE_TOKEN on the server, if you set one
  debug: false,
};
const KEY = "portrait.config.v1";
const saved = () => JSON.parse(localStorage.getItem(KEY) || "{}");
export const config = { ...DEFAULTS, ...saved() };
// Fill name, wake names and persona from the character file, unless the user typed their own in settings.
export function applyCharacter(meta) {
  const s = saved();
  if (!s.characterName) config.characterName = meta.name || DEFAULTS.characterName;
  if (!s.wakeNames) config.wakeNames = meta.wakeNames?.length ? meta.wakeNames : DEFAULTS.wakeNames;
  if (!s.persona) config.persona = meta.persona || DEFAULTS.persona;
  if (!s.voice) config.voice = meta.voice || "marin";
  config.voiceStyle = meta.voiceStyle || "";
  config.pronoun = meta.pronoun === "he" ? "he" : meta.pronoun === "they" ? "they" : "she";
}
export function saveConfig(patch) { Object.assign(config, patch); localStorage.setItem(KEY, JSON.stringify({ ...saved(), ...patch })); }
export function resetConfig() { localStorage.removeItem(KEY); Object.assign(config, DEFAULTS); }
