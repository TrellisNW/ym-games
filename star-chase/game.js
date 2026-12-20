// =====================================================================
//  STAR CHASE: a wise man on a camel follows the Star of Bethlehem.
//  Plain JavaScript, one <canvas>, no build step. Runs on GitHub Pages.
//
//  Controls: tap / Space / Up = jump (hold to jump higher)
//            Right arrow, or hold the right side of the screen = speed up
//
//  Want to tweak it? Everything you might change is in the three boxes
//  below: SCORE_URL, ASSETS (sprite files) and TUNE (speeds, points).
// =====================================================================

// ---------------------------------------------------------------------
// 1. HIGH SCORES: your Google Apps Script web app URL (ends in /exec).
//    Leave it as "PASTE_URL_HERE" and the game keeps scores on this device only.
// ---------------------------------------------------------------------
const SCORE_URL = "https://script.google.com/macros/s/AKfycbzQT-mIk1TMoI3UUQTxJ4S5POD3aK046h1SO9Oi3iTtUT0OMKUj4gJBOs15k4TWYJr4/exec";
const GAME_ID = "star-chase";

// ---------------------------------------------------------------------
// 2. SPRITES: PNG files in the assets folder. w/h are the size in game
//    pixels; color is the placeholder box drawn if a file is missing.
// ---------------------------------------------------------------------
const ASSETS = {
  folder: "assets/",
  // One per kid. name shows under them on the character select screen.
  kids: [
    "zack", "haily", "cj", "micah", "abbey", "lainey", "jude", "kasra", "jacob", "ruth",
    "quinn", "vivian", "kelsey", "greg", "kayl", "mathis", "emma", "dylan", "killian", "orion", "joseph",
  ].map(n => ({ name: n.toUpperCase(), file: "kids/" + n + ".png", w: 24, h: 34, color: "#f878f8" })),
  kidSeatH: 22,       // how much of the kid shows above the camel (head and shirt)
  kidCrown: true,     // draw a little gold crown: every rider is a wise man
  camel:    { files: ["camel1.png", "camel2.png"], w: 48, h: 36, color: "#d8a060" },
  saddle:   { x: 7, y: 15 },  // where the kid's shirt bottom sits on the camel (from its top left)
  // enemies (two frames each). walk = how fast they come at you, on top of the scroll.
  //   Before Herod: wolves, thieves and bandits. After Herod: his soldiers, some of them big and armored.
  wolf:     { files: ["wolf1.png", "wolf2.png"], w: 32, h: 20, walk: 55, color: "#7c7c7c" },
  thief:    { files: ["thief1.png", "thief2.png"], w: 24, h: 30, walk: 35, color: "#3c3c3c" },
  bandit:   { files: ["bandit1.png", "bandit2.png"], w: 24, h: 34, walk: 22, color: "#fca044" },
  soldier:  { files: ["soldier1.png", "soldier2.png"], w: 24, h: 34, walk: 22, color: "#881400" },
  brute:    { files: ["brute1.png", "brute2.png"], w: 26, h: 36, walk: 12, color: "#bcbcbc" },
  cactus:   { file: "cactus.png", w: 24, h: 28, color: "#00a800" },
  rock:     { file: "rock.png", w: 28, h: 14, color: "#7c7c7c" },
  gold:     { file: "gold.png", w: 16, h: 12, color: "#f8b800" },
  frankincense: { file: "frankincense.png", w: 16, h: 16, color: "#fcfcfc" },
  myrrh:    { file: "myrrh.png", w: 16, h: 16, color: "#6844fc" },
  gift:     { file: "gift.png", w: 20, h: 18, color: "#d82800" },
  star:     { file: "star.png", w: 30, h: 26, color: "#f8b800" },
  // story scenes (Jerusalem and Bethlehem)
  herod:    { file: "herod.png", w: 24, h: 36, color: "#6844fc" },
  mary:     { file: "story/mary.png", w: 24, h: 28, color: "#0058f8" },
  joseph:   { file: "story/st_joseph.png", w: 24, h: 30, color: "#9c4a00" },
  baby:     { file: "baby.png", w: 20, h: 14, color: "#fcfcfc" },
};

// ---------------------------------------------------------------------
// 3. TUNING: speeds are game pixels per second (the screen is 256 wide).
// ---------------------------------------------------------------------
const TUNE = {
  startSpeed: 80,         // how fast the desert scrolls at the start
  maxSpeed: 170,          // top scroll speed
  speedUpPerSec: 0.9,     // how much faster it gets every second
  boost: 28,              // extra speed while holding Right / the right side

  jumpPower: 255,         // how hard a jump pushes up
  gravity: 560,           // how fast you fall
  holdGravity: 0.45,      // gravity is multiplied by this while you hold jump on the way up
  holdMax: 0.22,          // seconds a held jump keeps floating

  hearts: 3,              // lives at the start
  hurtTime: 1.4,          // seconds you blink (can't be hit) after losing a heart

  // The star drifts right. Speed up to catch it.
  starStartDrift: 6,      // drift speed at the start
  starMaxDrift: 16,       // drift speed later on
  starCatch: 30,          // how fast you gain on the star while boosting
  starFar: 140,           // if the star is this far ahead of you, the meter drains
  meterDrain: 0.14,       // meter lost per second while too far (1 = full meter)
  meterFill: 0.15,        // meter gained per second while you're close

  // Points
  pointsPerMeter: 1,      // distance: 1 point for every 10 pixels traveled
  gold: 10, frankincense: 25, myrrh: 50, gift: 200,
  giftChance: 0.03,       // chance a collectible is the shining gift

  // Obstacles: seconds between them (it shrinks as the game speeds up)
  gapStart: 2.0, gapMin: 0.9,
  soldierChanceStart: 0.25, soldierChanceMax: 0.6,   // how often an obstacle is an enemy instead of a cactus/rock
  itemGap: 1.3,           // seconds between collectibles
};

// ---------------------------------------------------------------------
// 4. THE JOURNEY: checkpoints from Babylon to Jerusalem (King Herod),
//    on to Bethlehem (Jesus), then home to the East another way.
//    at = how far along it is, in game pixels (about 110 a second).
//    scene: "herod" and "jesus" stop the camel for a short story scene.
//    land: what scrolls past in the background (city, river, oasis, hills, palace, house).
//    After Bethlehem the star is gone and Herod's soldiers chase you home.
// ---------------------------------------------------------------------
const JOURNEY = [
  { at: 0,     place: "BABYLON",         land: "city",   say: ["THE WISE MEN SEE", "A NEW STAR RISE.", "FOLLOW IT WEST!"] },
  { at: 2400,  place: "EUPHRATES RIVER", land: "river",  say: ["WATCH OUT FOR", "WOLVES AND THIEVES!"] },
  { at: 5600,  place: "TADMOR OASIS",    land: "oasis",  say: ["WATER FOR", "THE CAMELS"] },
  { at: 9000,  place: "DAMASCUS",        land: "city",   say: ["BANDITS ON THE ROAD!", "STAY CLOSE TO THE STAR"] },
  { at: 12500, place: "JERUSALEM",       land: "palace", scene: "herod", soldiers: 1.6,
    say: ["KING HEROD:", "GO FIND THE CHILD,", "THEN COME TELL ME."] },
  { at: 14200, place: "BETHLEHEM",       land: "house",  scene: "jesus",
    say: ["THE STAR STOPS!", "THEY FIND JESUS", "AND BOW DOWN."] },
  { at: 15000, place: "ANOTHER WAY",     land: "hills",  turn: true, soldiers: 1.2,
    say: ["WARNED IN A DREAM:", "DON'T GO BACK TO HEROD.", "GO HOME ANOTHER WAY!"] },
  { at: 18200, place: "JORDAN RIVER",    land: "river",  soldiers: 1.4, say: ["CROSS THE JORDAN.", "HEROD'S SOLDIERS", "ARE COMING!"] },
  { at: 21400, place: "HILLS OF MOAB",   land: "hills",  say: ["KEEP AHEAD OF", "THE SOLDIERS"] },
  { at: 25000, place: "HOME IN THE EAST", land: "city",  end: true, say: ["JOURNEY COMPLETE!", "THEY SAW THE KING."] },
];
const JOURNEY_TUNE = {
  checkpointPoints: 100,  // bonus for reaching each place
  jesusPoints: 500,       // bonus for reaching Jesus
  homePoints: 2000,       // bonus for getting all the way home
  sceneTime: 5,           // seconds a story scene lasts (tap to skip after 2)
  bannerTime: 3.5,        // seconds a place name shows
};

// =====================================================================
//  Below here is the game itself. You shouldn't need to change it,
//  but it's commented if you're curious.
// =====================================================================

const W = 256, H = 240, GROUND = 206;      // screen size and where the sand is
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;


// --- load images; anything missing falls back to a colored box ---
const IMG = {};
function load(key, file) {
  const img = new Image();
  img.onload = () => { img.ok = true; };
  img.src = ASSETS.folder + file;
  IMG[key] = img;
}
ASSETS.kids.forEach((k, i) => load("kid" + i, k.file));
ASSETS.camel.files.forEach((f, i) => load("camel" + i, f));
const ENEMIES = ["wolf", "thief", "bandit", "soldier", "brute"];
for (const e of ENEMIES) ASSETS[e].files.forEach((f, i) => load(e + i, f));
// which enemies show up: before Herod's palace, wild animals and robbers; after it, Herod's men
const HEROD_AT = JOURNEY.find(j => j.scene === "herod").at;
const pastHerod = () => g.home || along() >= HEROD_AT;
function pickEnemy() {
  const r = Math.random();
  if (!pastHerod()) return r < 0.4 ? "wolf" : r < 0.7 ? "thief" : "bandit";
  return r < (g.home ? 0.55 : 0.4) ? "brute" : "soldier";   // more big ones on the run home
}
for (const k of ["cactus", "rock", "gold", "frankincense", "myrrh", "gift", "star", "herod", "mary", "joseph", "baby"]) load(k, ASSETS[k].file);

// draw an image by key at (x, y); if it isn't loaded, draw the placeholder box
function sprite(key, x, y, a, flip) {
  const img = IMG[key];
  x = Math.round(x); y = Math.round(y);
  if (img && img.ok) {
    if (flip) { ctx.save(); ctx.translate(x + a.w, y); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0, a.w, a.h); ctx.restore(); }
    else ctx.drawImage(img, x, y, a.w, a.h);
  } else { ctx.fillStyle = a.color; ctx.fillRect(x, y, a.w, a.h); }
}

// --- palette and pixel font (5x7 letters, NES style) ---
const C = { black: "#000000", white: "#fcfcfc", gray: "#7c7c7c", red: "#d82800", gold: "#f8b800",
  sky: "#000058", sky2: "#1c1c78", dune1: "#503000", dune2: "#9c4a00", sand: "#fca044", sand2: "#d8a060", green: "#58d854" };
const FONT = {A:[14,17,17,31,17,17,17],B:[30,17,17,30,17,17,30],C:[14,17,16,16,16,17,14],D:[28,18,17,17,17,18,28],E:[31,16,16,30,16,16,31],F:[31,16,16,30,16,16,16],G:[14,17,16,23,17,17,15],H:[17,17,17,31,17,17,17],I:[14,4,4,4,4,4,14],J:[7,2,2,2,2,18,12],K:[17,18,20,24,20,18,17],L:[16,16,16,16,16,16,31],M:[17,27,21,21,17,17,17],N:[17,17,25,21,19,17,17],O:[14,17,17,17,17,17,14],P:[30,17,17,30,16,16,16],Q:[14,17,17,17,21,18,13],R:[30,17,17,30,20,18,17],S:[15,16,16,14,1,1,30],T:[31,4,4,4,4,4,4],U:[17,17,17,17,17,17,14],V:[17,17,17,17,17,10,4],W:[17,17,17,21,21,21,10],X:[17,17,10,4,10,17,17],Y:[17,17,17,10,4,4,4],Z:[31,1,2,4,8,16,31],
  ",":[0,0,0,0,6,6,12],"0":[14,17,19,21,25,17,14],"1":[4,12,4,4,4,4,14],"2":[14,17,1,2,4,8,31],"3":[31,2,4,2,1,17,14],"4":[2,6,10,18,31,2,2],"5":[31,16,30,1,1,17,14],"6":[6,8,16,30,17,17,14],"7":[31,1,2,4,8,8,8],"8":[14,17,17,14,17,17,14],"9":[14,17,17,15,1,2,12],
  " ":[0,0,0,0,0,0,0],".":[0,0,0,0,0,12,12],"!":[4,4,4,4,4,0,4],"?":[14,17,1,2,4,0,4],"'":[4,4,8,0,0,0,0],"-":[0,0,0,14,0,0,0],"+":[0,4,4,31,4,4,0],":":[0,12,12,0,12,12,0],"/":[0,1,2,4,8,16,0],">":[8,4,2,1,2,4,8],"<":[2,4,8,16,8,4,2],"(":[2,4,8,8,8,4,2],")":[8,4,2,2,2,4,8]};
// text(string, x, y, color, size, align "l" / "c" / "r")
function text(s, x, y, color = C.white, size = 1, align = "l") {
  s = String(s).toUpperCase();
  const w = s.length * 6 * size - size;
  if (align === "c") x -= Math.floor(w / 2); else if (align === "r") x -= w;
  ctx.fillStyle = color;
  for (let i = 0; i < s.length; i++) {
    const g = FONT[s[i]] || FONT["?"];
    for (let r = 0; r < 7; r++) for (let b = 0; b < 5; b++)
      if (g[r] & (16 >> b)) ctx.fillRect(Math.round(x) + i * 6 * size + b * size, Math.round(y) + r * size, size, size);
  }
}
// text with a black outline so it reads on any background
function otext(s, x, y, color, size = 1, align = "c") {
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) text(s, x + dx * size, y + dy * size, C.black, size, align);
  text(s, x, y, color, size, align);
}
function rect(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); }

// --- chiptune sound effects (square and noise waves, no files needed) ---
let audio = null;
function beep(freq, len, type = "square", vol = 0.08, slide = 0, delay = 0) {
  if (!audio) return;
  const t = audio.currentTime + delay, o = audio.createOscillator(), g = audio.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.linearRampToValueAtTime(freq + slide, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.linearRampToValueAtTime(0, t + len);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len);
}
function noise(len, vol = 0.12) {
  if (!audio) return;
  const b = audio.createBuffer(1, audio.sampleRate * len, audio.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = audio.createBufferSource(), g = audio.createGain(); g.gain.value = vol;
  s.buffer = b; s.connect(g).connect(audio.destination); s.start();
}
const SFX = {
  jump: () => beep(300, 0.15, "square", 0.06, 300),
  coin: () => { beep(988, 0.06); beep(1319, 0.12, "square", 0.08, 0, 0.06); },
  gift: () => [523, 659, 784, 1047, 1319].forEach((f, i) => beep(f, 0.1, "square", 0.08, 0, i * 0.07)),
  hit: () => { noise(0.25); beep(200, 0.25, "square", 0.08, -150); },
  pick: () => beep(660, 0.08),
  over: () => [392, 330, 262, 196].forEach((f, i) => beep(f, 0.22, "triangle", 0.15, 0, i * 0.2)),
  warn: () => beep(220, 0.08, "square", 0.04),
};

// --- the song: "We Three Kings" (John H. Hopkins, 1857), in 3/8. One step = an eighth note. ---
const SONG = {
  step: 0.19, melWave: "square", melVol: 0.035, bassVol: 0.09, bells: 0,
  mel: `
    B4:2 A4:1 G4:2 E4:1 F#4:1 G4:1 F#4:1 E4:3
    B4:2 A4:1 G4:2 E4:1 F#4:1 G4:1 F#4:1 E4:3
    G4:2 G4:1 A4:2 B4:1 B4:2 D5:1 C5:1 B4:2
    A4:1 B4:1 A4:1 G4:2 F#4:1 E4:6
    F#4:2 A4:1 G4:2 G4:1 D4:2 G4:1 E4:1 G4:2
    G4:2 G4:1 D4:2 G4:1 E4:2 G4:1 G4:3
    G4:2 G4:1 A4:2 B4:1 C5:2 B4:1 A4:2 B4:1
    G4:2 G4:1 G4:2 D4:1 G4:2 E4:1 G4:3`,
  // one low note per bar (3 steps), following the chords
  bass: ["E2", "E2", "B2", "E2", "E2", "E2", "B2", "E2", "G2", "D3", "G2", "C3", "A2", "B2", "E2", "E2",
         "D3", "G2", "G2", "C3", "G2", "G2", "C3", "G2", "G2", "D3", "C3", "D3", "G2", "G2", "C3", "G2"].map(n => n + ":2 " + n + ":1").join(" "),
};

// =====================================================================
//  MUSIC: a little NES-style loop, played by the browser (no files).
//  SONG.mel and SONG.bass are "note:steps" lists (R = rest). One step lasts
//  SONG.step seconds. Melody and bass must add up to the same number of steps.
//  Music is on by default; the ♪ button, M key or the pause menu turn it off
//  (remembered on this device).
// =====================================================================
const NOTE_FREQ = n => {
  const m = /^([A-G])(#|b)?(\d)$/.exec(n);
  const semi = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
  return 440 * Math.pow(2, (semi + (+m[3] + 1) * 12 - 69) / 12);
};
const parseTune = s => s.trim().split(/\s+/).map(t => { const [n, d] = t.split(":"); return { f: n === "R" ? 0 : NOTE_FREQ(n), d: +d }; });
const music = { on: localStorage.getItem("ym-music") !== "off", playing: false, mel: parseTune(SONG.mel), bass: parseTune(SONG.bass) };
function musicNote(f, len, type, vol, t) {
  const o = audio.createOscillator(), gn = audio.createGain();
  o.type = type; o.frequency.value = f;
  gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(vol, t + 0.01);
  gn.gain.setValueAtTime(vol, t + len * 0.7); gn.gain.linearRampToValueAtTime(0, t + len);
  o.connect(gn).connect(music.out); o.start(t); o.stop(t + len + 0.02);
}
function musicBell(t, vol) {   // a short, high noise "jingle"
  const len = 0.07, b = audio.createBuffer(1, Math.floor(audio.sampleRate * len), audio.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
  const s = audio.createBufferSource(), f = audio.createBiquadFilter(), gn = audio.createGain();
  f.type = "highpass"; f.frequency.value = 7000; gn.gain.value = vol;
  s.buffer = b; s.connect(f).connect(gn).connect(music.out); s.start(t);
}
function musicTick() {
  if (!music.playing) return;
  const until = audio.currentTime + 0.3;
  const voice = (list, key, type, vol) => {
    while (music[key + "T"] < until) {
      const n = list[music[key + "I"]], len = n.d * SONG.step;
      if (n.f) musicNote(n.f, len * 0.92, type, vol, music[key + "T"]);
      music[key + "T"] += len; music[key + "I"] = (music[key + "I"] + 1) % list.length;
    }
  };
  voice(music.mel, "m", SONG.melWave, SONG.melVol);
  voice(music.bass, "b", "triangle", SONG.bassVol);
  if (SONG.bells) while (music.jT < until) { musicBell(music.jT, music.jI % 2 ? SONG.bells * 0.5 : SONG.bells); music.jT += SONG.step * 2; music.jI++; }
}
function musicStart() {
  music.playing = true;
  music.out = audio.createGain(); music.out.connect(audio.destination);
  music.mT = music.bT = music.jT = audio.currentTime + 0.1; music.mI = music.bI = music.jI = 0;
  music.timer = setInterval(musicTick, 60); musicTick();
}
function musicStop() {
  music.playing = false; clearInterval(music.timer);
  const out = music.out, t = audio.currentTime;
  out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + 0.15);
  setTimeout(() => out.disconnect(), 300);
}
// called every frame: play on the title, character and play screens; quiet when paused, hidden or game over
function musicUpdate() {
  const want = music.on && audio && audio.state === "running" && !paused && !document.hidden && state !== "over";
  if (want && !music.playing) musicStart();
  else if (!want && music.playing) musicStop();
}
function toggleMusic() {
  music.on = !music.on; localStorage.setItem("ym-music", music.on ? "on" : "off");
  unlockAudio(); uiKey = ""; SFX.pick();
}

function unlockAudio() {
  if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
  if (audio && audio.state === "suspended") audio.resume();
}

// =====================================================================
//  INPUT: keyboard, mouse and touch all become: jumpHeld, boostHeld, tap
// =====================================================================
const input = { jumpHeld: false, boostHeld: false, tapped: null, keys: {} };
const touches = {};  // finger id -> "jump" or "boost"

function toGame(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  return { x: (clientX - r.left) / r.width * W, y: (clientY - r.top) / r.height * H };
}
function press(x, y, zone) {        // a new tap or click
  unlockAudio();
  input.tapped = { x, y };
  if (zone === "boost") input.boostHeld = true; else { input.jumpHeld = true; input.jumpTap = true; }   // jumpTap: even a very quick tap jumps
}
function updateHeld() {
  const z = Object.values(touches);
  input.jumpHeld = z.includes("jump") || input.keys.Space || input.keys.ArrowUp || input.keys.KeyW || input.mouse === "jump" || !!pad.jump;
  input.boostHeld = z.includes("boost") || input.keys.ArrowRight || input.keys.KeyD || input.mouse === "boost" || !!pad.boost;
}
// While playing, the right fifth of the screen is the speed-up zone.
const zoneOf = p => (state === "play" && p.x > W * 0.8 ? "boost" : "jump");

addEventListener("keydown", e => {
  if (document.activeElement === nameInput) return;  // typing a name
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter"].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  unlockAudio();
  input.keys[e.code] = true;
  input.keyPressed = e.code;
  updateHeld();
});
addEventListener("keyup", e => { input.keys[e.code] = false; updateHeld(); });
canvas.addEventListener("touchstart", e => {
  e.preventDefault();
  for (const t of e.changedTouches) { const p = toGame(t.clientX, t.clientY); touches[t.identifier] = zoneOf(p); press(p.x, p.y, touches[t.identifier]); }
  updateHeld();
}, { passive: false });
const endTouch = e => { e.preventDefault(); for (const t of e.changedTouches) delete touches[t.identifier]; updateHeld(); };
canvas.addEventListener("touchend", endTouch, { passive: false });
canvas.addEventListener("touchcancel", endTouch, { passive: false });
canvas.addEventListener("mousedown", e => { const p = toGame(e.clientX, e.clientY); input.mouse = zoneOf(p); press(p.x, p.y, input.mouse); updateHeld(); });
addEventListener("mouseup", () => { input.mouse = null; updateHeld(); });
// read and clear this frame's tap / key press
function takeTap() { const t = input.tapped; input.tapped = null; return t; }
function takeKey() { const k = input.keyPressed; input.keyPressed = null; return k; }

// phone buttons (k = what they do while held)
const PAD_BUTTONS = [
  { k: "jump", label: "JUMP", flex: 1, press: () => { input.jumpTap = true; } },
  { k: "boost", label: "FASTER &gt;&gt;", flex: 1, side: "right" },
];
function padChanged() { updateHeld(); }
function afterResume() { if (g) g.jumpLatch = true; }
function drawKidAt(i, x, footY, s = 1) {
  const k = ASSETS.kids[i], img = IMG["kid" + i], h = (img && img.ok ? img.height : k.h) * s, w = k.w * s;
  if (img && img.ok) ctx.drawImage(img, Math.round(x - w / 2), Math.round(footY - h), Math.round(w), Math.round(h));
  else rect(x - w / 2, footY - h, w, h, k.color);
}

// =====================================================================
//  PHONE BUTTONS and PAUSE
//  On a touch screen, big buttons show while you play (PAD_BUTTONS).
//  The II button (or Esc / P) pauses; from the pause menu you can quit.
//  On the character screen the same button says BACK.
// =====================================================================
const TOUCH = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
const wrapEl = document.getElementById("wrap"), padEl = document.getElementById("pad"), pauseBtn = document.getElementById("pauseBtn");
const pad = {};          // which pad buttons are held right now
let paused = false, padBelow = false, uiKey = "";
// two groups: left thumb and right thumb
const padL = document.createElement("div"), padR = document.createElement("div");
padL.className = padR.className = "grp"; padEl.append(padL, padR);
PAD_BUTTONS.forEach(b => {
  const el = document.createElement("button");
  el.type = "button"; el.innerHTML = b.label; el.style.flex = b.flex || 1;
  const down = e => { e.preventDefault(); unlockAudio(); el.classList.add("on"); pad[b.k] = true; if (b.press) b.press(); padChanged(); };
  const up = e => { e.preventDefault(); el.classList.remove("on"); pad[b.k] = false; padChanged(); };
  el.addEventListener("pointerdown", e => { try { el.setPointerCapture(e.pointerId); } catch (err) {} down(e); });
  el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up); el.addEventListener("lostpointercapture", up);
  el.addEventListener("contextmenu", e => e.preventDefault());
  (b.side === "right" ? padR : padL).appendChild(el);
});
// fit the game to the window, leaving room for the phone buttons when there is some
// Phone held upright: buttons in a row below the game. Held sideways: buttons in the
// black bars beside the game, under your thumbs. No room either way: see-through, over the game.
function fit() {
  const padH = TOUCH ? Math.round(Math.min(130, Math.max(80, innerHeight * 0.16))) : 0;
  const full = Math.min(innerWidth / W, innerHeight / H), below = Math.min(innerWidth / W, (innerHeight - padH) / H);
  const side = (innerWidth - W * full) / 2;
  const mode = !TOUCH ? "none" : side >= 76 ? "sides" : below >= full * 0.85 ? "below" : "overlay";
  padBelow = mode === "below";
  const s = padBelow ? below : full;
  wrapEl.style.bottom = padBelow ? padH + "px" : "0";
  padEl.className = mode;
  padEl.style.height = mode === "sides" ? "" : (padBelow ? padH : Math.min(padH, 90)) + "px";
  padEl.style.setProperty("--side", Math.max(0, side - 12) + "px");
  canvas.style.width = W * s + "px";
  canvas.style.height = H * s + "px";
  placeNameForm(); placePause();
}
addEventListener("resize", fit);
const cornerEl = document.getElementById("corner"), musicBtn = document.getElementById("musicBtn");
function placePause() {
  const r = canvas.getBoundingClientRect();
  cornerEl.style.top = r.top + 4 + "px";
  cornerEl.style.right = Math.max(4, innerWidth - r.right + 4) + "px";
}
musicBtn.addEventListener("click", toggleMusic);
// show the right buttons for the screen we're on
function syncUI() {
  musicUpdate();
  const label = state === "play" ? (paused ? "" : "II") : state === "select" ? "BACK"
    : state === "title" && !EMBEDDED ? "MENU" : state === "over" && over && over.phase === "board" ? "MENU" : "";
  const key = label + "|" + (TOUCH && state === "play" && !paused) + "|" + state + music.on;
  if (key === uiKey) return;
  uiKey = key;
  pauseBtn.textContent = label; pauseBtn.style.display = label ? "block" : "none";
  musicBtn.style.display = state === "play" ? "none" : "block";   // while playing, it's in the pause menu
  musicBtn.classList.toggle("off", !music.on);
  padEl.style.display = TOUCH && state === "play" && !paused ? "flex" : "none";
  placePause();
}
function releaseAll() {
  for (const k in pad) pad[k] = false;
  for (const el of padEl.children) el.classList.remove("on");
  for (const id in touches) delete touches[id];
  input.keys = {}; padChanged();
}
function pause() { if (state === "play" && !paused) { paused = true; releaseAll(); SFX.pick(); } }
function resume() { paused = false; releaseAll(); afterResume(); }
function quitToTitle() { paused = false; releaseAll(); showNameForm(false); state = "title"; SFX.pick(); }
// The main menu (Trellis YM Christmas Games) is one folder up. When the game is
// embedded in another page (the Squarespace iframe) there's no menu to go to, so
// QUIT and MENU go to this game's own title screen instead.
let EMBEDDED = true;
try { EMBEDDED = window.self !== window.top; } catch (e) {}
function quitToMenu() {
  if (EMBEDDED) return quitToTitle();
  paused = false; releaseAll(); SFX.pick();
  location.href = "../";
}
pauseBtn.addEventListener("click", () => {
  unlockAudio();
  if (state === "play") pause();
  else if (state === "select") quitToTitle();   // BACK: to this game's title
  else quitToMenu();                            // MENU: to the main menu
});
addEventListener("keydown", e => {
  if (document.activeElement === nameInput) return;
  if (e.code === "KeyM" && !e.repeat) toggleMusic();
  if (state === "play" && (e.code === "Escape" || e.code === "KeyP")) { paused ? resume() : pause(); }
  else if (state === "select" && e.code === "Escape") quitToTitle();
  else if (state === "title" && e.code === "Escape") quitToMenu();
});
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
// the pause menu, drawn over the frozen game
const PBOX = { resume: { x: W / 2 - 50, y: H / 2 - 18, w: 100, h: 20 }, quit: { x: W / 2 - 50, y: H / 2 + 10, w: 100, h: 20 }, music: { x: W / 2 - 50, y: H / 2 + 38, w: 100, h: 20 } };
function drawPause() {
  rect(0, 0, W, H, "rgba(0,0,40,.6)");
  otext("PAUSED", W / 2, H / 2 - 46, C.gold, 2, "c");
  for (const [k, label] of [["resume", "RESUME"], ["quit", "QUIT"], ["music", music.on ? "MUSIC: ON" : "MUSIC: OFF"]]) {
    const b = PBOX[k];
    rect(b.x, b.y, b.w, b.h, C.white); rect(b.x + 2, b.y + 2, b.w - 4, b.h - 4, k === "quit" ? "#881400" : k === "music" ? "#000058" : "#005800");
    text(label, W / 2, b.y + 7, C.white, 1, "c");
  }
  const tap = takeTap(), key = takeKey();
  const hit = b => tap && tap.x >= b.x && tap.x < b.x + b.w && tap.y >= b.y && tap.y < b.y + b.h;
  if (hit(PBOX.resume) || key === "Enter" || key === "Space") resume();
  else if (hit(PBOX.quit) || key === "KeyQ") quitToMenu();
  else if (hit(PBOX.music)) toggleMusic();
}

// --- the home screen crowd: a random few kids wander on, hop, stop, and wander off ---
const CROWD_MAX = 6;          // most kids on the screen at once
let crowd = null, crowdNext = 0;
function addKid(rows, x) {
  const free = ASSETS.kids.map((k, i) => i).filter(i => !crowd.some(c => c.i === i));
  const dir = Math.random() < 0.5 ? 1 : -1;
  crowd.push({ i: free[Math.floor(Math.random() * free.length)], dir, row: rows[Math.floor(Math.random() * rows.length)],
    x: x !== undefined ? x : dir > 0 ? -14 : W + 14, sp: 12 + Math.random() * 18, hop: 0, stop: 0, next: 1 + Math.random() * 2 });
  crowd.sort((a, b) => a.row.y - b.row.y);   // back rows first
}
function drawCrowd(dt, rows) {
  if (!crowd) { crowd = []; for (let n = 0; n < 3; n++) addKid(rows, 30 + Math.random() * (W - 60)); }
  if ((crowdNext -= dt) <= 0) { if (crowd.length < CROWD_MAX) addKid(rows); crowdNext = 0.8 + Math.random() * 2; }
  for (const c of crowd) {
    if (c.stop > 0) c.stop -= dt; else c.x += c.dir * c.sp * dt;
    if ((c.next -= dt) <= 0) {                // now and then: hop, stop to look around, or turn back
      c.next = 1 + Math.random() * 2.5;
      const r = Math.random();
      if (r < 0.45) c.hop = 0.01;
      else if (r < 0.7) c.stop = 0.6 + Math.random();
      else if (r < 0.85 && c.x > 20 && c.x < W - 20) c.dir *= -1;
    }
    if (c.hop) { c.hop += dt; if (c.hop > 0.45) c.hop = 0; }
    const lift = c.hop ? Math.sin(c.hop / 0.45 * Math.PI) * 10 : c.stop > 0 ? 0 : (Math.floor(time * 6 + c.i) % 2);
    drawKidAt(c.i, c.x, c.row.y - lift * c.row.s, c.row.s);
  }
  crowd = crowd.filter(c => c.x > -20 && c.x < W + 20);
}

// =====================================================================
//  GAME STATE
// =====================================================================
let state = "title";       // title -> select -> play -> over
let kidIndex = Number(localStorage.getItem(GAME_ID + "-kid")) || 0;
let g = null;              // the current run (reset each game)
let time = 0;              // seconds since the page opened (for twinkles)

function newGame() {
  g = {
    t: 0, speed: TUNE.startSpeed, dist: 0, bonus: 0, hearts: TUNE.hearts, hurt: 0,
    y: 0, vy: 0, onGround: true, holdT: 0,      // y is height above the sand
    starX: 120, meter: 1, warnT: 0,
    things: [], nextObs: 1.5, nextItem: 0.8, pops: [], step: 0,
    leg: 1, tripStart: 0, trip: 1, home: false, reached: JOURNEY[0].place,
    banner: { place: JOURNEY[0].place, say: JOURNEY[0].say, t: 0 }, scene: null, lands: [{ type: JOURNEY[0].land, x: 150 }],
    got: { gold: 0, frankincense: 0, myrrh: 0, gift: 0 },
  };
}
const TRIP = JOURNEY[JOURNEY.length - 1].at;   // length of one full journey
const along = () => g.dist - g.tripStart;      // how far into this journey
const PX = 40;   // the camel's left edge on screen
const score = () => Math.floor(g.dist / 10) * TUNE.pointsPerMeter + g.bonus;

// --- scenery: stars and two layers of dunes that scroll at different speeds ---
const STARS = Array.from({ length: 70 }, () => ({ x: Math.random() * W, y: Math.random() * 150, p: Math.random() * 6 }));
function dune(x, base, amp, len, off) { return base - amp * (0.5 + 0.5 * Math.sin((x + off) / len)) - amp * 0.35 * Math.sin((x + off) / (len * 0.43)); }
let scroll = 0;
function drawBackground() {
  rect(0, 0, W, H, C.sky);
  rect(0, 120, W, 90, C.sky2);
  for (const s of STARS) {
    const on = Math.sin(time * 2 + s.p * 3) > -0.6;
    if (on) rect(s.x, s.y, 1, 1, s.p > 5 ? C.gold : C.white);
  }
  for (let x = 0; x < W; x++) {  // far dunes move slowly, near dunes faster
    const y1 = dune(x, 178, 22, 40, scroll * 0.2), y2 = dune(x, 200, 16, 26, scroll * 0.5 + 300);
    rect(x, y1, 1, GROUND - y1, C.dune1);
    rect(x, y2, 1, GROUND - y2, C.dune2);
  }
  rect(0, GROUND, W, H - GROUND, C.sand);
  for (let i = 0; i < 18; i++) {  // pebbles in the sand
    const x = ((i * 53 - scroll) % W + W) % W;
    rect(x, GROUND + 6 + (i * 7) % 26, 2, 1, C.sand2);
  }
}

// --- landmarks that scroll past at each checkpoint (drawn behind the sand) ---
function drawLand(L) {
  const x = Math.round(L.x), base = GROUND;
  const wall = "#2c1800", lit = "#f8b800";
  if (L.type === "city" || L.type === "palace") {
    const w = L.type === "palace" ? 120 : 96;
    rect(x, base - 30, w, 30, wall);
    for (let i = 0; i <= w - 14; i += 26) { rect(x + i, base - 44, 14, 44, wall); rect(x + i + 5, base - 36, 4, 5, lit); }
    for (let i = 0; i < w; i += 6) rect(x + i, base - 33, 3, 3, wall);
    rect(x + w / 2 - 7, base - 16, 14, 16, "#000000");
    if (L.type === "palace") {   // Herod's palace: gold dome and banners
      rect(x + 40, base - 60, 40, 30, wall);
      ctx.fillStyle = lit; ctx.beginPath(); ctx.arc(x + 60, base - 60, 16, Math.PI, 0); ctx.fill();
      rect(x + 59, base - 82, 2, 6, lit);
      rect(x + 48, base - 52, 5, 6, lit); rect(x + 67, base - 52, 5, 6, lit);
      rect(x + 20, base - 54, 8, 6, "#d82800"); rect(x + 92, base - 54, 8, 6, "#d82800");
    }
  } else if (L.type === "house") {   // the house in Bethlehem
    rect(x, base - 28, 50, 28, "#9c4a00"); rect(x - 4, base - 32, 58, 5, "#503000");
    rect(x + 20, base - 16, 10, 16, "#f8b800"); rect(x + 6, base - 22, 6, 6, "#f8b800"); rect(x + 38, base - 22, 6, 6, "#f8b800");
  } else if (L.type === "river") {
    rect(x, base - 6, 140, 6, "#0058f8"); rect(x + 10, base - 4, 30, 1, "#3cbcfc"); rect(x + 70, base - 3, 40, 1, "#3cbcfc");
    palm(x + 8, base - 6); palm(x + 128, base - 6);
  } else if (L.type === "oasis") {
    rect(x + 10, base - 5, 70, 5, "#0058f8"); rect(x + 20, base - 4, 20, 1, "#3cbcfc");
    palm(x, base - 2); palm(x + 30, base - 4); palm(x + 86, base - 2);
  } else if (L.type === "hills") {
    ctx.fillStyle = "#503000"; ctx.beginPath(); ctx.moveTo(x, base); ctx.lineTo(x + 50, base - 40); ctx.lineTo(x + 90, base - 18); ctx.lineTo(x + 130, base - 46); ctx.lineTo(x + 190, base); ctx.fill();
  }
}
function palm(x, y) {
  rect(x, y - 30, 3, 30, "#503000");
  for (const [dx, dy] of [[-10, 0], [-6, -2], [3, -3], [8, -1], [12, 1]]) rect(x + Math.min(dx, 0) + 1, y - 32 + dy, Math.abs(dx) + 2, 3, "#00a800");
}

// the Star of Bethlehem with a pulsing glow
function drawStar(x, y) {
  const r = 18 + Math.sin(time * 4) * 3;
  ctx.globalAlpha = 0.18; ctx.fillStyle = C.gold;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.globalAlpha = 0.15; ctx.beginPath(); ctx.arc(x, y, r * 0.6, 0, 7); ctx.fill();
  ctx.globalAlpha = 1;
  sprite("star", x - ASSETS.star.w / 2, y - ASSETS.star.h / 2, ASSETS.star);
  if (Math.sin(time * 9) > 0.3) rect(x - 1, y + 14, 2, 30 + Math.sin(time * 3) * 6, "rgba(252,252,252,.35)");  // beam
}

// the rider: camel (2 running frames) with the chosen kid on top
function drawRider(x, footY, kid, frame) {
  const cam = ASSETS.camel, top = footY - cam.h;
  sprite("camel" + (frame % ASSETS.camel.files.length), x, top, cam);
  const k = ASSETS.kids[kid], img = IMG["kid" + kid], sh = ASSETS.kidSeatH;
  const kx = Math.round(x + ASSETS.saddle.x), ky = Math.round(top + ASSETS.saddle.y - sh);
  if (img && img.ok) ctx.drawImage(img, 0, 0, k.w, sh, kx, ky, k.w, sh);
  else rect(kx, ky, k.w, sh, k.color);
  if (ASSETS.kidCrown) {
    rect(kx + 6, ky - 3, 12, 3, C.gold);
    rect(kx + 6, ky - 5, 2, 2, C.gold); rect(kx + 11, ky - 6, 2, 3, C.gold); rect(kx + 16, ky - 5, 2, 2, C.gold);
    rect(kx + 11, ky - 2, 2, 1, C.red);
  }
  return ky - 4;
}

// =====================================================================
//  PLAYING
// =====================================================================
function spawnObstacle() {
  const k = Math.min(1, g.t / 120);  // 0 at the start, 1 after two minutes
  const legSoldiers = (JOURNEY[g.leg] && JOURNEY[g.leg].soldiers) || 1;   // more soldiers near Herod
  const soldierChance = Math.min(0.85, (TUNE.soldierChanceStart + (TUNE.soldierChanceMax - TUNE.soldierChanceStart) * k) * legSoldiers);
  const type = Math.random() < soldierChance ? pickEnemy() : Math.random() < 0.55 ? "cactus" : "rock";
  const a = ASSETS[type];
  g.things.push({ type, x: W + 4, y: GROUND - a.h, w: a.w, h: a.h, a, obstacle: true });
  // sometimes a second one close behind (later in the game)
  if (k > 0.4 && Math.random() < 0.25) g.things.push({ type: "rock", x: W + 4 + 60 + Math.random() * 30, y: GROUND - ASSETS.rock.h, w: ASSETS.rock.w, h: ASSETS.rock.h, a: ASSETS.rock, obstacle: true });
}
function spawnItem() {
  const r = Math.random();
  const type = r < TUNE.giftChance ? "gift" : r < 0.15 ? "myrrh" : r < 0.4 ? "frankincense" : "gold";
  const a = ASSETS[type];
  const high = Math.random() < (type === "gold" ? 0.4 : 0.75);   // the good ones are usually up high
  const n = type === "gold" ? 3 : 1;                               // gold comes in a row of three
  for (let i = 0; i < n; i++)
    g.things.push({ type, x: W + 4 + i * 20, y: (high ? GROUND - 92 : GROUND - 40) - a.h / 2 - (high && n > 1 ? Math.sin(i * 1.5) * 8 : 0), w: a.w, h: a.h, a, points: TUNE[type] });
}

// reaching checkpoints, story scenes, and the trip home
function updateJourney(dt) {
  if (g.banner) { g.banner.t += dt; if (g.banner.t > JOURNEY_TUNE.bannerTime) g.banner = null; }
  for (const L of g.lands) L.x -= g.speed * 0.5 * dt;
  g.lands = g.lands.filter(L => L.x > -220);
  const cp = JOURNEY[g.leg];
  if (!cp) return;
  // the landmark starts scrolling in a little before you get there
  if (!cp.shown && along() >= cp.at - 300) { cp.shown = true; g.lands.push({ type: cp.land, x: W + 20 }); }
  if (along() < cp.at) return;
  g.leg++; g.reached = cp.place;
  g.banner = { place: cp.place, say: cp.say, t: 0 };
  let pts = JOURNEY_TUNE.checkpointPoints;
  if (cp.scene) {
    g.scene = { type: cp.scene, t: 0 }; g.things = [];
    // put the palace / house right behind the scene
    const L = g.lands.find(l => l.type === cp.land) || (g.lands.push({ type: cp.land }), g.lands[g.lands.length - 1]);
    L.x = cp.scene === "herod" ? 104 : 196;
  }
  if (cp.scene === "jesus") { pts += JOURNEY_TUNE.jesusPoints; g.hearts = TUNE.hearts; }
  if (cp.turn) { g.home = true; g.starX = 120; g.meter = 1; }
  if (cp.end) {   // home! start the next trip, a little faster
    pts += JOURNEY_TUNE.homePoints; g.hearts = TUNE.hearts;
    g.home = false; g.trip++; g.tripStart = g.dist; g.leg = 1; g.starX = 120; g.meter = 1;
    JOURNEY.forEach(j => { j.shown = false; });
    g.banner.say = ["JOURNEY " + (g.trip - 1) + " COMPLETE!", "+" + (pts) + " POINTS", "NOW AGAIN, FASTER!"];
  }
  g.bonus += pts; SFX.gift();
}
// a story scene: the camel stops while the story plays
function updateScene(dt) {
  const sc = g.scene;
  sc.t += dt;
  g.speed = Math.max(0, g.speed - 160 * dt);
  for (const L of g.lands) L.x -= g.speed * 0.5 * dt;
  for (const o of g.things) o.x -= g.speed * dt;
  if (g.banner) g.banner.t = Math.min(g.banner.t + dt, 1);   // keep the words up during the scene
  if (!g.onGround) { g.vy -= TUNE.gravity * dt; g.y += g.vy * dt; if (g.y <= 0) { g.y = 0; g.vy = 0; g.onGround = true; } }
  const tap = takeTap(), key = takeKey();
  if (sc.t > JOURNEY_TUNE.sceneTime || (sc.t > 2 && (tap || key))) { g.scene = null; g.banner = null; g.nextObs = 1.2; g.jumpLatch = true; }
}

function updatePlay(dt) {
  g.t += dt;
  if (g.scene) return updateScene(dt);
  updateJourney(dt);
  if (g.scene) return;
  const ramp = Math.min(TUNE.maxSpeed, TUNE.startSpeed + TUNE.speedUpPerSec * g.t + (g.trip - 1) * 20);
  const boosting = input.boostHeld;
  g.speed = ramp + (boosting ? TUNE.boost : 0);
  g.dist += g.speed * dt;
  scroll += g.speed * dt;
  g.step += g.speed * dt;

  // jump: press to start, hold to float a little higher
  if ((input.jumpHeld || input.jumpTap) && g.onGround && !g.jumpLatch) { g.vy = TUNE.jumpPower; g.onGround = false; g.holdT = 0; g.jumpLatch = true; SFX.jump(); }
  if (!input.jumpHeld) g.jumpLatch = false;
  input.jumpTap = false;
  if (!g.onGround) {
    const holding = input.jumpHeld && g.vy > 0 && g.holdT < TUNE.holdMax;
    g.holdT += dt;
    g.vy -= TUNE.gravity * (holding ? TUNE.holdGravity : 1) * dt;
    g.y += g.vy * dt;
    if (g.y <= 0) { g.y = 0; g.vy = 0; g.onGround = true; }
  }

  // the star drifts ahead; boosting catches up to it
  const drift = TUNE.starStartDrift + (TUNE.starMaxDrift - TUNE.starStartDrift) * Math.min(1, g.t / 150);
  g.starX += (drift - (boosting ? TUNE.starCatch : 0)) * dt;
  g.starX = Math.max(PX + 30, g.starX);
  const ahead = g.starX - (PX + 24);
  if (ahead > TUNE.starFar) {
    g.meter -= TUNE.meterDrain * dt * (g.starX > W ? 1.6 : 1);
    g.warnT -= dt; if (g.warnT <= 0) { SFX.warn(); g.warnT = 0.5; }
  } else g.meter = Math.min(1, g.meter + TUNE.meterFill * dt);
  if (g.meter <= 0) return gameOver();

  // spawn things
  const gap = Math.max(TUNE.gapMin, TUNE.gapStart - g.t / 90);
  if ((g.nextObs -= dt) <= 0) { spawnObstacle(); g.nextObs = gap * (0.75 + Math.random() * 0.6); }
  if ((g.nextItem -= dt) <= 0) { spawnItem(); g.nextItem = TUNE.itemGap * (0.7 + Math.random() * 0.8); }

  // move things and check hits (the hit box is a little smaller than the art, to be fair)
  const footY = GROUND - g.y;
  const me = { x: PX + 8, y: footY - ASSETS.camel.h - 14, w: ASSETS.camel.w - 14, h: ASSETS.camel.h + 10 };
  if (g.hurt > 0) g.hurt -= dt;
  for (const o of g.things) {
    o.x -= (g.speed + (o.a.walk || 0)) * dt;
    if (o.gone) continue;
    const pad = o.obstacle ? 4 : 0;
    const hit = me.x < o.x + o.w - pad && me.x + me.w > o.x + pad && me.y < o.y + o.h && me.y + me.h > o.y + pad;
    if (!hit) continue;
    if (o.obstacle) {
      if (g.hurt > 0) continue;
      o.gone = true; g.hearts--; g.hurt = TUNE.hurtTime; SFX.hit();
      g.pops.push({ x: o.x + o.w / 2, y: o.y - 6, s: "OUCH!", c: C.red, t: 0 });
      if (g.hearts <= 0) return gameOver();
    } else {
      o.gone = true; g.bonus += o.points; g.got[o.type]++;
      o.type === "gift" ? SFX.gift() : SFX.coin();
      g.pops.push({ x: o.x + o.w / 2, y: o.y - 4, s: "+" + o.points, c: o.type === "gift" ? C.gold : C.white, t: 0 });
    }
  }
  g.things = g.things.filter(o => o.x > -60 && !(o.gone && !o.obstacle));
  for (const p of g.pops) { p.t += dt; p.y -= 18 * dt; }
  g.pops = g.pops.filter(p => p.t < 0.8);
}

function drawPlay() {
  drawBackground();
  for (const L of g.lands) drawLand(L);
  const starY = 46 + Math.sin(time * 1.3) * 5;
  if (g.scene && g.scene.type === "jesus") drawStar(158, 44 + Math.sin(time * 2) * 2);   // the star stops over the house
  else if (!g.home) {
    drawStar(Math.min(g.starX, W + 30), starY);
    if (g.starX > W) otext(">", W - 8, starY - 3, C.gold, 1, "c");
  } else drawChasers(["brute", "soldier", "brute", "soldier"]);
  if (!pastHerod() && !g.scene) drawChasers(["wolf", "bandit", "thief"]);   // robbers and wolves on your tail
  if (g.scene) drawScene();

  for (const o of g.things) {
    if (o.gone) continue;
    if (o.a.files) sprite(o.type + (Math.floor(time * (o.type === "wolf" ? 10 : 6)) % 2), o.x, o.y, o.a);
    else if (o.type === "gift") {
      sprite("gift", o.x, o.y + Math.sin(time * 6) * 2, o.a);
      if (Math.sin(time * 10) > 0) { rect(o.x - 3, o.y - 2, 2, 2, C.white); rect(o.x + o.w + 1, o.y + 8, 2, 2, C.white); }
    } else sprite(o.type, o.x, o.y + (o.obstacle ? 0 : Math.sin(time * 5 + o.x / 20) * 1.5), o.a);
  }
  // rider (blinks after a hit)
  if (!(g.hurt > 0 && Math.floor(g.hurt * 12) % 2)) drawRider(PX, GROUND - g.y, kidIndex, g.onGround ? Math.floor(g.step / 14) : 1);
  for (const p of g.pops) otext(p.s, p.x, p.y, p.c, 1, "c");

  // top bar: score, hearts, "follow the star" meter (on the way home: "ahead of Herod's army")
  rect(0, 0, W, 25, "rgba(0,0,0,.6)");
  text("SCORE " + score(), 4, 3, C.white);
  for (let i = 0; i < TUNE.hearts; i++) drawHeart(88 + i * 11, 3, i < g.hearts);
  const mw = 64, low = g.meter < 0.3, lab = g.home ? "RUN!" : "STAR";
  text(lab, 124, 3, low && Math.sin(time * 12) > 0 ? C.red : g.home ? C.white : C.gold);
  rect(150, 3, mw + 2, 7, C.white); rect(151, 4, mw, 5, C.black);
  rect(151, 4, Math.max(0, mw * g.meter), 5, low ? C.red : g.home ? C.green : C.gold);
  drawProgress();
  if (!g.scene && !paused && g.starX - (PX + 24) > TUNE.starFar && Math.sin(time * 8) > -0.2)
    otext(g.home ? "HEROD'S SOLDIERS! GO FASTER!" : !pastHerod() ? "BANDITS! FOLLOW THE STAR!" : "FOLLOW THE STAR!", W / 2, 72, g.home || !pastHerod() ? C.red : C.gold, 1, "c");
  if (g.banner) drawBanner();
  else if (g.t < 5 && !paused) {   // short reminder of the controls
    otext(TOUCH ? "JUMP BUTTON: JUMP" : "SPACE: JUMP (HOLD = HIGHER)", W / 2, 80, C.white, 1, "c");
    otext(TOUCH ? "HOLD FASTER: CATCH THE STAR" : "HOLD -> : FASTER", W / 2, 92, C.white, 1, "c");
  }
}
// the journey map: Babylon ... Herod ... Jesus ... home, with a camel marker
function drawProgress() {
  const x0 = 10, x1 = W - 10, y = 18, X = at => x0 + (x1 - x0) * at / TRIP;
  rect(x0, y, x1 - x0, 1, "#7c7c7c");
  rect(x0, y, Math.max(0, X(Math.min(along(), TRIP)) - x0), 1, C.gold);
  for (const j of JOURNEY) {
    const x = Math.round(X(j.at));
    if (j.scene === "herod") { rect(x - 3, y - 3, 7, 3, C.gold); rect(x - 3, y - 5, 1, 2, C.gold); rect(x, y - 5, 1, 2, C.gold); rect(x + 3, y - 5, 1, 2, C.gold); }
    else if (j.scene === "jesus") { rect(x - 2, y - 1, 5, 1, C.white); rect(x, y - 3, 1, 5, C.white); rect(x - 1, y - 2, 3, 3, C.gold); }
    else if (j.at === 0 || j.end) { rect(x - 2, y - 3, 5, 4, "#d8a060"); rect(x - 1, y - 5, 3, 2, "#d8a060"); }
    else rect(x - 1, y - 1, 3, 3, along() >= j.at ? C.gold : "#7c7c7c");
  }
  const m = Math.round(X(Math.min(along(), TRIP)));
  rect(m - 3, y + 2, 7, 3, "#d8a060"); rect(m + 3, y, 2, 3, "#d8a060"); rect(m - 1, y - 1, 3, 3, C.red);
}
// the place name and a line or two of the story
function drawBanner() {
  const b = g.banner, k = Math.min(1, b.t * 4), h = 14 + b.say.length * 10;
  const y = 66 - (1 - k) * 80;
  rect(20, y, W - 40, h, "rgba(0,0,0,.75)"); rect(20, y, W - 40, 1, C.gold); rect(20, y + h - 1, W - 40, 1, C.gold);
  otext(b.place, W / 2, y + 4, C.gold, 1, "c");
  b.say.forEach((line, i) => text(line, W / 2, y + 15 + i * 10, C.white, 1, "c"));
}
// who's chasing you from behind (wolves and robbers, later Herod's soldiers): closer when you fall behind the star
function drawChasers(list) {
  const gap = g.starX - (PX + 24);                    // same number the star uses
  const near = Math.max(0, Math.min(1, (gap - 40) / 200));
  const x = -30 + near * (PX - 4);
  rect(x - 40, GROUND - 14, 70 + list.length * 6 + near * 20, 14, "rgba(156,74,0,.6)");   // dust cloud
  list.forEach((e, i) => {
    const a = ASSETS[e], sx = x - 10 - (list.length - 1 - i) * 16, bob = Math.floor(time * 8 + i) % 2;
    ctx.save(); ctx.translate(Math.round(sx + a.w), 0); ctx.scale(-1, 1);   // facing right, chasing you
    sprite(e + bob, 0, GROUND - a.h, a);
    ctx.restore();
  });
}
// the story scenes at Jerusalem and Bethlehem
function drawScene() {
  const sc = g.scene, x = 150;
  if (sc.type === "herod") {
    sprite("herod", x + 2, GROUND - 36 - 26, ASSETS.herod);
    rect(x - 6, GROUND - 26, 40, 26, "#2c1800"); rect(x - 6, GROUND - 28, 40, 2, C.gold);   // balcony
  } else {
    sprite("joseph", x - 14, GROUND - ASSETS.joseph.h, ASSETS.joseph);
    sprite("mary", x + 12, GROUND - ASSETS.mary.h, ASSETS.mary);
    sprite("baby", x + 14, GROUND - ASSETS.mary.h + 13, ASSETS.baby);
    // the gifts you collected, laid out in front
    const n = g.got, gifts = [["gold", n.gold], ["frankincense", n.frankincense], ["myrrh", n.myrrh]];
    gifts.forEach(([k, c], i) => { if (sc.t > 1 + i * 0.6 && c) { sprite(k, x + 44 + i * 18, GROUND - ASSETS[k].h, ASSETS[k]); text("" + c, x + 52 + i * 18, GROUND + 4, C.white, 1, "c"); } });
    if (sc.t > 3) otext("+" + JOURNEY_TUNE.jesusPoints + " AND HEARTS FILLED", W / 2, 130, C.gold, 1, "c");
  }
  if (sc.t > 2 && Math.sin(time * 5) > 0) text("TAP TO GO ON", W / 2, 228, C.white, 1, "c");
}
function drawHeart(x, y, full) {
  const c = full ? C.red : "#3c3c3c";
  rect(x + 1, y, 2, 1, c); rect(x + 5, y, 2, 1, c); rect(x, y + 1, 8, 3, c); rect(x + 1, y + 4, 6, 1, c); rect(x + 2, y + 5, 4, 1, c); rect(x + 3, y + 6, 2, 1, c);
  if (full) rect(x + 1, y + 1, 1, 1, C.white);
}

// =====================================================================
//  TITLE and CHARACTER SELECT
// =====================================================================
const CROWD_ROWS = [{ y: 222, s: 1 }, { y: 239, s: 1 }];   // two rows of kids on the sand
function drawTitle(dt) {
  scroll += 20 * dt;
  drawBackground();
  drawStar(W / 2, 40 + Math.sin(time * 1.5) * 4);
  otext("STAR", W / 2, 70, C.gold, 4, "c");
  otext("CHASE", W / 2, 104, C.gold, 4, "c");
  text("FOLLOW THE STAR TO BETHLEHEM", W / 2, 140, C.white, 1, "c");
  if (Math.sin(time * 4) > -0.3) otext("TAP TO START", W / 2, 160, C.gold, 1, "c");
  drawCrowd(dt, CROWD_ROWS);
  const tap = takeTap(), key = takeKey();
  if (tap || key) { SFX.pick(); state = "select"; }
}

const COLS = 7, CELL_W = 34, CELL_H = 58, GRID_X = (W - COLS * CELL_W) / 2, GRID_Y = 40;
function cellAt(i) { return { x: GRID_X + (i % COLS) * CELL_W, y: GRID_Y + Math.floor(i / COLS) * CELL_H }; }
function drawSelect() {
  drawBackground();
  otext("PICK YOUR RIDER", W / 2, 14, C.gold, 1, "c");
  otext("TAP YOURSELF", W / 2, 26, C.white, 1, "c");
  ASSETS.kids.forEach((k, i) => {
    const c = cellAt(i), sel = i === kidIndex;
    if (sel) { rect(c.x, c.y, CELL_W - 2, CELL_H - 4, C.gold); rect(c.x + 1, c.y + 1, CELL_W - 4, CELL_H - 6, C.sky); }
    const bob = sel ? Math.abs(Math.sin(time * 6)) * 5 : (Math.floor(time * 3 + i * 0.7) % 2);   // the picked kid hops
    drawKidAt(i, c.x + (CELL_W - 2) / 2, c.y + CELL_H - 14 - bob);
  });
  if (!TOUCH) text("ARROWS + ENTER ALSO WORK", W / 2, 226, C.gray, 1, "c");
  const key = takeKey(), tap = takeTap();
  if (key === "ArrowRight") kidIndex = (kidIndex + 1) % ASSETS.kids.length;
  if (key === "ArrowLeft") kidIndex = (kidIndex + ASSETS.kids.length - 1) % ASSETS.kids.length;
  if (key === "ArrowDown") kidIndex = Math.min(ASSETS.kids.length - 1, kidIndex + COLS);
  if (key === "ArrowUp") kidIndex = Math.max(0, kidIndex - COLS);
  if (key && key.startsWith("Arrow")) SFX.pick();
  let go = key === "Enter" || key === "Space";
  if (tap) {
    ASSETS.kids.forEach((k, i) => { const c = cellAt(i); if (tap.x >= c.x && tap.x < c.x + CELL_W && tap.y >= c.y && tap.y < c.y + CELL_H) { kidIndex = i; go = true; } });
  }
  if (go) { localStorage.setItem(GAME_ID + "-kid", kidIndex); SFX.gift(); newGame(); state = "play"; input.jumpHeld = false; g.jumpLatch = true; }
}

// =====================================================================
//  GAME OVER and HIGH SCORES
// =====================================================================
const nameForm = document.getElementById("nameForm"), nameInput = document.getElementById("nameInput");
let over = null;   // { score, phase: "name" | "saving" | "board", board, offline, best }

function gameOver() {
  SFX.over();
  const s = score();
  const best = Math.max(s, Number(localStorage.getItem(GAME_ID + "-best")) || 0);
  localStorage.setItem(GAME_ID + "-best", best);
  over = { score: s, phase: "name", board: null, offline: false, best, wait: 0.8, reached: g.reached + (g.trip > 1 ? " (TRIP " + g.trip + ")" : "") };
  state = "over";
  nameInput.value = localStorage.getItem(GAME_ID + "-name") || "";
  showNameForm(true);
}
function showNameForm(on) {
  nameForm.style.display = on ? "flex" : "none";
  placeNameForm();
  if (on && !("ontouchstart" in window)) setTimeout(() => nameInput.focus(), 50);
}
// put the name box over the canvas, about two thirds down
function placeNameForm() {
  const r = canvas.getBoundingClientRect();
  nameForm.style.left = r.left + "px"; nameForm.style.width = r.width + "px";
  nameForm.style.top = r.top + r.height * 0.45 + "px";
  const fs = Math.max(12, Math.min(22, r.width / 22));
  for (const el of nameForm.children) el.style.fontSize = fs + "px";
}
nameInput.addEventListener("input", () => { nameInput.value = nameInput.value.replace(/[^A-Za-z0-9 ]/g, "").slice(0, 10).toUpperCase(); });
nameForm.addEventListener("submit", e => {
  e.preventDefault();
  const name = nameInput.value.trim();
  if (!name) { nameInput.focus(); return; }
  localStorage.setItem(GAME_ID + "-name", name);
  nameInput.blur(); showNameForm(false);
  over.phase = "saving";
  submitScore(name, over.score);
});

// Local top 10 on this device: used when the online board can't be reached.
function localBoard(add) {
  let b = [];
  try { b = JSON.parse(localStorage.getItem(GAME_ID + "-board")) || []; } catch (e) {}
  if (add) { b.push(add); b.sort((a, c) => c.score - a.score); b = b.slice(0, 10); localStorage.setItem(GAME_ID + "-board", JSON.stringify(b)); }
  return b;
}
// POST the score, then GET the top 10. Any failure shows the local board instead.
async function submitScore(name, s) {
  const mine = { name, score: s };
  const local = localBoard(mine);
  if (!SCORE_URL || SCORE_URL === "PASTE_URL_HERE") { over.board = local; over.offline = true; over.phase = "board"; return; }
  try {
    const timeout = ms => new Promise((_, no) => setTimeout(() => no(new Error("timeout")), ms));
    // text/plain keeps this a "simple" request, so Apps Script accepts it from any website
    await Promise.race([fetch(SCORE_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ game: GAME_ID, name, score: s }) }), timeout(10000)]);
    const res = await Promise.race([fetch(SCORE_URL + "?game=" + encodeURIComponent(GAME_ID)), timeout(10000)]);
    const data = await res.json();
    const top = Array.isArray(data) ? data : data.top;
    if (!Array.isArray(top)) throw new Error("bad reply");
    over.board = top.slice(0, 10);
  } catch (e) {
    over.board = local; over.offline = true;
  }
  over.phase = "board";
  over.mine = mine;
}

function drawOver(dt) {
  drawBackground();
  rect(16, 14, W - 32, H - 28, "rgba(0,0,0,.72)");
  otext("GAME OVER", W / 2, 22, C.red, 2, "c");
  otext("SCORE " + over.score, W / 2, 42, C.gold, 1, "c");
  text("REACHED " + over.reached, W / 2, 52, C.white, 1, "c");
  text("YOUR BEST " + over.best, W / 2, 62, C.gray, 1, "c");
  over.wait -= dt;
  if (over.phase === "name") {
    text("TYPE YOUR NAME FOR", W / 2, 82 + 4, C.white, 1, "c");
    text("THE HIGH SCORES", W / 2, 92 + 4, C.white, 1, "c");
    drawRider(W / 2 - 24, 196, kidIndex, Math.floor(time * 6));
    text("OR TAP HERE TO SKIP", W / 2, 211, C.gray, 1, "c");
    const tap = takeTap(); takeKey();
    if (tap && tap.y > 200 && over.wait < 0) { showNameForm(false); over.phase = "board"; over.board = localBoard(); over.offline = SCORE_URL === "PASTE_URL_HERE"; over.skipped = true; }
    return;
  }
  if (over.phase === "saving") { if (Math.sin(time * 8) > 0) text("SAVING...", W / 2, 120, C.white, 1, "c"); takeTap(); takeKey(); return; }
  text(over.offline ? "TOP 10 (THIS DEVICE)" : "TOP 10", W / 2, 74, C.gold, 1, "c");
  (over.board || []).forEach((r, i) => {
    const y = 88 + i * 11, me = over.mine && r.name === over.mine.name && Number(r.score) === over.mine.score;
    const c = me ? C.gold : C.white;
    text(String(i + 1).padStart(2, " ") + ".", 40, y, c);
    text(String(r.name).slice(0, 10), 64, y, c);
    text(String(r.score), 216, y, c, 1, "r");
  });
  if (!over.board || !over.board.length) text("NO SCORES YET", W / 2, 120, C.white, 1, "c");
  if (over.offline && SCORE_URL !== "PASTE_URL_HERE" && !over.skipped) text("SCOREBOARD OFFLINE", W / 2, 206, C.red, 1, "c");
  if (Math.sin(time * 4) > -0.3) otext("TAP TO PLAY AGAIN", W / 2, 216, C.white, 1, "c");
  const tap = takeTap(), key = takeKey();
  if ((tap || key === "Enter" || key === "Space") && over.wait < -0.6) { SFX.pick(); state = "select"; }
}

// =====================================================================
//  MAIN LOOP
// =====================================================================
let last = performance.now();
function frame(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));  // cap the step so a hidden tab doesn't jump ahead
  last = now; time += dt;
  if (state === "title") drawTitle(dt);
  else if (state === "select") drawSelect();
  else if (state === "play" && paused) { drawPlay(); drawPause(); }
  else if (state === "play") { updatePlay(dt); if (state === "play") drawPlay(); takeTap(); takeKey(); }
  else if (state === "over") drawOver(dt);
  syncUI();
  requestAnimationFrame(frame);
}
fit();
requestAnimationFrame(frame);
