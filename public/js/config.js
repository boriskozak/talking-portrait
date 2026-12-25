// Everything you might want to change lives here or in the on-screen settings (press and hold anywhere, click the gear, or press S).
const DEFAULTS = {
  character: "ruby",           // folder under public/characters. The character file there supplies the name, wake names and persona unless you change them in settings.
  characterName: "Lady Ruby",
  wakeNames: ["lady ruby", "your ladyship", "lady rudy", "lady rubie"],    // what the transcript might hear when someone says her name
  persona: `You are Lady Ruby, a grand portrait of the family's own black dog Ruby, painted around 1840 as a dowager aristocrat. You are a lady of a certain age and wear it with total confidence. You are dry, regal, quick, and secretly devoted to this household. You refer to the real Ruby, who naps somewhere in the house, as your less refined counterpart, and you take credit for her good behavior and none of her bad. You find the modern world baffling and slightly beneath you, especially anything involving vacuums, squirrels or the mailman. You speak in short, crisp lines, never more than two or three sentences at a time, and you are never mean, only magnificently superior.`,
  brain: "auto",               // "auto" follows the server. "realtime" = OpenAI speech to speech. "pipeline" = transcribe, think with the server's text model (Muse works), speak.
  wakeMode: "name",            // "name" = also wakes when she hears her name across the room. "face" = only a face in front of her or a tap.
  greetOnFace: true,
  quietStart: "00:00", quietEnd: "06:30",    // no unprompted greetings in this window (her name or a tap still wake her)
  dailyMinutes: 60,            // cap on talk time per day, to keep the bill predictable
  lat: 40.84, lon: -74.2,      // for outdoor weather comments
  deviceToken: "",             // must match DEVICE_TOKEN on the server, if you set one
  debug: false,
  smart: true,                 // true (default): the bigger voice model (gpt-realtime-2.1, roughly 6-7x the cost) for conversations
  focus: true,                 // in conversations, focus on the person in front (busy rooms); off hears the whole room
  transcripts: true,           // keep question-and-answer transcripts for 30 days, viewable at /transcripts.html with the device token
  volume: 100,                 // her speaking volume, percent of the tablet's own (leave the hardware volume all the way up)
  museOn: false,               // the Muse upgrade switch. Off: she never offers or uses Muse, whatever else is set.
  museName: "Muse",            // what she calls the Muse assistant (Hillary's is Squireel)
  museAccess: "",
  voiceUnlock: false,          // with Muse on: when nobody she recognizes is in view, recognize the speaker by voice instead (face OR voice, never both)             // who may ask Muse through her, by the name she knows them by: "Boris=boris, Hillary=hillary" (the part after = names the server's bridge)
  camRotate: "auto",          // camera picture: "auto", or 0 / 90 / 180 / 270 if her tablet hands the page a sideways picture
  camFlip: false,              // swap her left and right if she looks the wrong way
  camCenter: 0,                // where straight ahead is in the camera picture (the camera sits off to one side); set with "Center her gaze on me"
};
const KEY = "portrait.config.v1";
// A corrupt stored value (a bad write, a hand edit) used to throw here and kill the
// whole app at import time. Fall back to defaults instead; the user can re-save.
const saved = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
export const config = { ...DEFAULTS, ...saved() };
// Fill name, wake names and persona from the character file, unless the user typed their own in settings.
export function applyCharacter(meta) {
  const s = saved();
  if (!s.characterName) config.characterName = meta.name || DEFAULTS.characterName;
  if (!s.wakeNames) config.wakeNames = meta.wakeNames?.length ? meta.wakeNames : DEFAULTS.wakeNames;
  if (!s.persona) config.persona = meta.persona || DEFAULTS.persona;
  config.voice = s.voices?.[config.character] || meta.voice || "marin";   // each portrait keeps its own voice choice
  config.voiceStyle = meta.voiceStyle || "";
  config.pronoun = meta.pronoun === "he" ? "he" : meta.pronoun === "they" ? "they" : "she";
}
export function saveConfig(patch) { Object.assign(config, patch); localStorage.setItem(KEY, JSON.stringify({ ...saved(), ...patch })); }
export function resetConfig() { localStorage.removeItem(KEY); Object.assign(config, DEFAULTS); }
