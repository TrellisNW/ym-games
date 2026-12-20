// =====================================================================
//  SLED RUSH: race down a snowy hill, seen from behind your sled.
//  Portrait screen. Plain JavaScript, one <canvas>, no build step.
//
//  Controls: swipe left / right (or arrow keys) = change lanes
//            tap / Space / Up = jump        swipe down / Down = duck
//
//  Want to tweak it? Everything you might change is in the three boxes
//  below: SCORE_URL, ASSETS (sprite files) and TUNE (speeds, points).
// =====================================================================

// ---------------------------------------------------------------------
// 1. HIGH SCORES: your Google Apps Script web app URL (ends in /exec).
//    Set it to "PASTE_URL_HERE" and the game keeps scores on this device only.
// ---------------------------------------------------------------------
const SCORE_URL = "https://script.google.com/macros/s/AKfycbzQT-mIk1TMoI3UUQTxJ4S5POD3aK046h1SO9Oi3iTtUT0OMKUj4gJBOs15k4TWYJr4/exec";
const GAME_ID = "sled-rush";

// ---------------------------------------------------------------------
// 2. SPRITES: PNG files in the assets folder. w/h are the size in game
//    pixels up close; things farther down the hill are drawn smaller.
//    color is the placeholder box drawn if a file is missing.
// ---------------------------------------------------------------------
const KID_NAMES = [
  "zack", "haily", "cj", "micah", "abbey", "lainey", "jude", "kasra", "jacob", "ruth",
  "quinn", "vivian", "kelsey", "greg", "kayl", "mathis", "emma", "dylan", "killian", "orion", "joseph",
];
const ASSETS = {
  folder: "assets/",
  // front view (character select, snowball throwers) and back view (riding)
  kids: KID_NAMES.map(n => ({ name: n.toUpperCase(), file: "kids/" + n + ".png", back: "kids-back/" + n + ".png", w: 24, h: 34, color: "#f878f8" })),
  kidSeatH: 22,       // how much of the kid shows above the sled (head and shirt)
  kidDuckH: 12,       // how much shows while ducking (just the head)
  sled:     { file: "sledback.png", w: 32, h: 10, color: "#d82800" },
  snowman:  { file: "snowman.png", w: 24, h: 34, color: "#fcfcfc" },
  rock:     { file: "rock.png", w: 28, h: 14, color: "#7c7c7c" },
  present:  { file: "present.png", w: 18, h: 16, color: "#00a800" },
  golden:   { file: "golden.png", w: 18, h: 16, color: "#f8b800" },
  snowball: { file: "snowball.png", w: 8, h: 8, color: "#fcfcfc" },
};

// ---------------------------------------------------------------------
// 3. TUNING. Distances are "hill units": things appear 600 away and
//    reach you at 0. Speeds are hill units per second.
// ---------------------------------------------------------------------
const TUNE = {
  startSpeed: 230,        // how fast you go at the start
  maxSpeed: 520,          // top speed
  speedUpPerSec: 2.6,     // how much faster it gets every second
  laneSwitch: 9,          // how quickly the sled slides to a new lane (higher = snappier)

  jumpPower: 250,         // how hard a jump pushes up (screen pixels per second)
  rampPower: 360,         // how hard a ramp launches you
  gravity: 720,           // how fast you fall
  duckFall: 2.2,          // ducking in the air pulls you down this many times faster

  // How high you must be to clear things (screen pixels above the snow)
  clearSnowman: 26, clearRock: 10, clearLowBall: 8,

  // Points
  pointsPerMeter: 1,      // distance: 1 point for every 40 hill units
  present: 10, golden: 100,
  goldenChance: 0.06,     // chance a present is golden
  bigAirTime: 0.75,       // seconds in the air off a ramp that count as a big jump
  bigAirPoints: 50,       // bonus for landing a big jump...
  bigAirPerSec: 50,       // ...plus this much per extra second of air

  // How often things show up (seconds between them; shrinks as you speed up)
  gapStart: 1.25, gapMin: 0.55,
  rampChance: 0.18,       // chance the next thing is a ramp
  doubleChance: 0.35,     // chance of two obstacles side by side (later on)
  throwerGap: 5,          // seconds between snowball throwers (first one after 7 s)
  snowballSpeed: 260,     // snowballs fly toward you this much faster than the hill
  presentGap: 1.0,        // seconds between presents
};

// =====================================================================
//  Below here is the game itself. You shouldn't need to change it,
//  but it's commented if you're curious.
// =====================================================================

const W = 192, H = 320;                  // portrait screen
const HORIZON = 92;                      // where the hill meets the sky
const PY = 292;                          // where your sled sits on the screen
const DEPTH = 90;                        // perspective strength (smaller = more 3D)
const FAR = 600;                         // how far ahead things appear
const LANE = 54;                         // lane spacing up close
const TRACK = 86;                        // half the track width up close
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;

// perspective: z (distance ahead) -> size multiplier and screen y
const sizeAt = z => DEPTH / (DEPTH + Math.max(z, -DEPTH * 0.5));
const yAt = z => HORIZON + (PY - HORIZON) * sizeAt(z);
const laneX = (lane, z) => W / 2 + lane * LANE * sizeAt(z);


// --- load images; anything missing falls back to a colored box ---
const IMG = {};
function load(key, file) {
  const img = new Image();
  img.onload = () => { img.ok = true; };
  img.src = ASSETS.folder + file;
  IMG[key] = img;
}
ASSETS.kids.forEach((k, i) => { load("kid" + i, k.file); load("back" + i, k.back); });
for (const k of ["sled", "snowman", "rock", "present", "golden", "snowball"]) load(k, ASSETS[k].file);

// draw an image centered at x with its bottom at y, scaled by s
function spriteAt(key, a, x, y, s = 1) {
  const w = Math.max(1, Math.round(a.w * s)), h = Math.max(1, Math.round(a.h * s));
  const img = IMG[key], dx = Math.round(x - w / 2), dy = Math.round(y - h);
  if (img && img.ok) ctx.drawImage(img, dx, dy, w, h);
  else { ctx.fillStyle = a.color; ctx.fillRect(dx, dy, w, h); }
}
function kidWhole(i, x, footY, s = 1) {
  const k = ASSETS.kids[i], img = IMG["kid" + i];
  const h = (img && img.ok ? img.height : k.h) * s, w = k.w * s;
  if (img && img.ok) ctx.drawImage(img, Math.round(x - w / 2), Math.round(footY - h), Math.round(w), Math.round(h));
  else rect(x - w / 2, footY - h, w, h, k.color);
}

// --- palette and pixel font (5x7 letters, NES style) ---
const C = { black: "#000000", white: "#fcfcfc", gray: "#7c7c7c", light: "#bcbcbc", red: "#d82800", gold: "#f8b800",
  sky: "#3cbcfc", sky2: "#a4e4fc", snow: "#fcfcfc", band: "#e4f0fc", edge: "#a4e4fc", deep: "#bcd8f0", mtn: "#6888fc", mtn2: "#f0f0ff",
  pine: "#005800", pine2: "#00a800", wood: "#9c4a00", wood2: "#503000", blue: "#0058f8", navy: "#000058" };
const FONT = {A:[14,17,17,31,17,17,17],B:[30,17,17,30,17,17,30],C:[14,17,16,16,16,17,14],D:[28,18,17,17,17,18,28],E:[31,16,16,30,16,16,31],F:[31,16,16,30,16,16,16],G:[14,17,16,23,17,17,15],H:[17,17,17,31,17,17,17],I:[14,4,4,4,4,4,14],J:[7,2,2,2,2,18,12],K:[17,18,20,24,20,18,17],L:[16,16,16,16,16,16,31],M:[17,27,21,21,17,17,17],N:[17,17,25,21,19,17,17],O:[14,17,17,17,17,17,14],P:[30,17,17,30,16,16,16],Q:[14,17,17,17,21,18,13],R:[30,17,17,30,20,18,17],S:[15,16,16,14,1,1,30],T:[31,4,4,4,4,4,4],U:[17,17,17,17,17,17,14],V:[17,17,17,17,17,10,4],W:[17,17,17,21,21,21,10],X:[17,17,10,4,10,17,17],Y:[17,17,17,10,4,4,4],Z:[31,1,2,4,8,16,31],
  "0":[14,17,19,21,25,17,14],"1":[4,12,4,4,4,4,14],"2":[14,17,1,2,4,8,31],"3":[31,2,4,2,1,17,14],"4":[2,6,10,18,31,2,2],"5":[31,16,30,1,1,17,14],"6":[6,8,16,30,17,17,14],"7":[31,1,2,4,8,8,8],"8":[14,17,17,14,17,17,14],"9":[14,17,17,15,1,2,12],
  " ":[0,0,0,0,0,0,0],".":[0,0,0,0,0,12,12],",":[0,0,0,0,6,6,12],"!":[4,4,4,4,4,0,4],"?":[14,17,1,2,4,0,4],"'":[4,4,8,0,0,0,0],"-":[0,0,0,14,0,0,0],"+":[0,4,4,31,4,4,0],":":[0,12,12,0,12,12,0],"/":[0,1,2,4,8,16,0],">":[8,4,2,1,2,4,8],"<":[2,4,8,16,8,4,2],"(":[2,4,8,8,8,4,2],")":[8,4,2,2,2,4,8]};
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
function otext(s, x, y, color, size = 1, align = "c", edge = C.navy) {
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) text(s, x + dx * size, y + dy * size, edge, size, align);
  text(s, x, y, color, size, align);
}
function rect(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }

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
  ramp: () => beep(200, 0.35, "square", 0.07, 700),
  land: () => noise(0.08, 0.06),
  steer: () => noise(0.05, 0.05),
  bigair: () => [523, 784, 1047].forEach((f, i) => beep(f, 0.1, "square", 0.08, 0, i * 0.08)),
  coin: () => { beep(988, 0.06); beep(1319, 0.12, "square", 0.08, 0, 0.06); },
  gold: () => [523, 659, 784, 1047, 1319].forEach((f, i) => beep(f, 0.1, "square", 0.08, 0, i * 0.07)),
  duck: () => beep(180, 0.06, "square", 0.05, -60),
  throw: () => beep(700, 0.12, "triangle", 0.1, -400),
  crash: () => { noise(0.5, 0.18); beep(220, 0.5, "square", 0.08, -180); },
  pick: () => beep(660, 0.08),
  over: () => [392, 330, 262, 196].forEach((f, i) => beep(f, 0.22, "triangle", 0.15, 0, i * 0.2)),
};

// --- the song: "Jingle Bells" (James Lord Pierpont, 1857), verse and chorus, with sleigh bells. One step = an eighth note. ---
const OOMPAH = { C: "C3:2 G2:2 C3:2 G2:2", F: "F2:2 C3:2 F2:2 C3:2", D: "D3:2 A2:2 D3:2 A2:2", G: "G2:2 D3:2 G2:2 D3:2" };
const SONG = {
  step: 0.15, melWave: "square", melVol: 0.035, bassVol: 0.09, bells: 0.05,
  mel: `
    G4:2 E5:2 D5:2 C5:2 G4:6 G4:1 G4:1
    G4:2 E5:2 D5:2 C5:2 A4:8
    A4:2 F5:2 E5:2 D5:2 B4:8
    G5:2 G5:2 F5:2 D5:2 E5:8
    G4:2 E5:2 D5:2 C5:2 G4:8
    G4:2 E5:2 D5:2 C5:2 A4:6 A4:2
    A4:2 F5:2 E5:2 D5:2 G5:2 G5:2 G5:2 G5:2
    A5:2 G5:2 F5:2 D5:2 C5:4 G5:4
    E5:2 E5:2 E5:4 E5:2 E5:2 E5:4
    E5:2 G5:2 C5:3 D5:1 E5:8
    F5:2 F5:2 F5:3 F5:1 F5:2 E5:2 E5:2 E5:1 E5:1
    E5:2 D5:2 D5:2 E5:2 D5:4 G5:4
    E5:2 E5:2 E5:4 E5:2 E5:2 E5:4
    E5:2 G5:2 C5:3 D5:1 E5:8
    F5:2 F5:2 F5:3 F5:1 F5:2 E5:2 E5:2 E5:1 E5:1
    G5:2 G5:2 F5:2 D5:2 C5:8`,
  // oom-pah bass, one chord per bar (8 steps)
  bass: "C C C F D G G C C C C F D G G C  C C C C F C D G C C C C F C G C".split(/\s+/).map(c => OOMPAH[c]).join(" "),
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
//  INPUT
//  Keyboard: Left/Right = lanes, Space/Up = jump, Down = duck.
//  Touch: swipe sideways = lanes, swipe down = duck (while you hold),
//         tap = jump. Mouse click = jump.
// =====================================================================
const input = { keys: {}, tapped: null, steer: 0, jump: false, duckHeld: false };
const SWIPE = 12;           // game pixels a finger must move to count as a swipe
const TAP_HOLD = 0.12;      // a finger held still this long jumps without waiting for release
const touches = {};         // finger id -> { x0, y0, age, done, duck }

function toGame(cx, cy) { const r = canvas.getBoundingClientRect(); return { x: (cx - r.left) / r.width * W, y: (cy - r.top) / r.height * H }; }
function updateDuck() { input.duckHeld = Object.values(touches).some(f => f.duck) || !!input.keys.ArrowDown || !!input.keys.KeyS || !!pad.duck; }

addEventListener("keydown", e => {
  if (document.activeElement === nameInput) return;
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter"].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  unlockAudio();
  input.keys[e.code] = true; input.keyPressed = e.code;
  if (e.code === "ArrowLeft" || e.code === "KeyA") input.steer = -1;
  if (e.code === "ArrowRight" || e.code === "KeyD") input.steer = 1;
  if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") input.jump = true;
  updateDuck();
});
addEventListener("keyup", e => { input.keys[e.code] = false; updateDuck(); });
canvas.addEventListener("touchstart", e => {
  e.preventDefault(); unlockAudio();
  for (const t of e.changedTouches) { const p = toGame(t.clientX, t.clientY); input.tapped = p; touches[t.identifier] = { x0: p.x, y0: p.y, age: 0, done: false, duck: false }; }
}, { passive: false });
canvas.addEventListener("touchmove", e => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    const f = touches[t.identifier]; if (!f) continue;
    const p = toGame(t.clientX, t.clientY), dx = p.x - f.x0, dy = p.y - f.y0;
    if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy)) { input.steer = dx > 0 ? 1 : -1; f.x0 = p.x; f.y0 = p.y; f.done = true; }
    else if (dy > SWIPE && !f.duck) { f.duck = true; f.done = true; }
  }
  updateDuck();
}, { passive: false });
const endTouch = e => {
  e.preventDefault();
  for (const t of e.changedTouches) { const f = touches[t.identifier]; if (f && !f.done) input.jump = true; delete touches[t.identifier]; }
  updateDuck();
};
canvas.addEventListener("touchend", endTouch, { passive: false });
canvas.addEventListener("touchcancel", endTouch, { passive: false });
canvas.addEventListener("mousedown", e => { unlockAudio(); input.tapped = toGame(e.clientX, e.clientY); if (state === "play") input.jump = true; });
function ageTouches(dt) { for (const f of Object.values(touches)) if (!f.done && (f.age += dt) >= TAP_HOLD) { f.done = true; input.jump = true; } }
function takeTap() { const t = input.tapped; input.tapped = null; return t; }
function takeKey() { const k = input.keyPressed; input.keyPressed = null; return k; }

// phone buttons: arrows change lanes, JUMP jumps, hold DUCK to duck
const PAD_BUTTONS = [
  { k: "left", label: "<span style='font-size:1.6em'>&#9664;</span>", press: () => { input.steer = -1; } },
  { k: "right", label: "<span style='font-size:1.6em'>&#9654;</span>", press: () => { input.steer = 1; } },
  { k: "duck", label: "DUCK", flex: 1.3, side: "right" },
  { k: "jump", label: "JUMP", flex: 1.3, side: "right", press: () => { input.jump = true; } },
];
function padChanged() { updateDuck(); }
function afterResume() { input.jump = false; input.steer = 0; }
const drawKidAt = (i, x, footY, s) => kidWhole(i, x, footY, s);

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
let g = null;
let time = 0, travel = 0;  // travel: total hill scrolled (for the snow stripes)

function newGame() {
  g = {
    t: 0, speed: TUNE.startSpeed, dist: 0, bonus: 0,
    lane: 0, x: W / 2,                       // lane -1/0/1 and the sled's screen x
    y: 0, vy: 0, onGround: true, air: 0, fromRamp: false, ducking: false,
    things: [], scenery: [], nextObs: 1.4, nextPresent: 0.8, nextThrower: 7, nextTree: 0,
    pops: [], crash: null,
  };
  input.steer = 0; input.jump = false;
}
const score = () => Math.floor(g.dist / 40) * TUNE.pointsPerMeter + g.bonus;

// =====================================================================
//  DRAWING THE HILL
// =====================================================================
function drawSky() {
  rect(0, 0, W, HORIZON, C.sky);
  rect(0, HORIZON - 34, W, 34, C.sky2);
  ctx.fillStyle = C.mtn;   // mountains on the horizon
  ctx.beginPath(); ctx.moveTo(0, HORIZON);
  [[0, 70], [30, 48], [58, 66], [92, 38], [128, 64], [156, 50], [192, 72], [192, HORIZON]].forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.fill();
  ctx.fillStyle = C.mtn2;
  for (const [x, y] of [[30, 48], [92, 38], [156, 50]]) { ctx.beginPath(); ctx.moveTo(x - 9, y + 8); ctx.lineTo(x, y); ctx.lineTo(x + 9, y + 8); ctx.fill(); }
}
function drawHill() {
  for (let y = HORIZON; y < H; y++) {
    const s = (y - HORIZON + 0.5) / (PY - HORIZON), z = DEPTH / s - DEPTH;
    const half = TRACK * s, stripe = Math.floor((z + travel) / 50) % 2 === 0;
    rect(0, y, W, 1, C.deep);                                       // deep snow beside the track
    rect(W / 2 - half, y, half * 2, 1, stripe ? C.snow : C.band);   // the packed track
    rect(W / 2 - half - Math.max(1, 3 * s), y, Math.max(1, 3 * s), 1, C.edge);
    rect(W / 2 + half, y, Math.max(1, 3 * s), 1, C.edge);
    if (s > 0.25) for (const l of [-0.5, 0.5]) if (Math.floor((z + travel) / 25) % 2) rect(W / 2 + l * LANE * s, y, 1, 1, C.edge);   // lane marks
  }
}
function pine(x, y, s) {   // a pine tree, x center, y base, s scale
  const h = 46 * s, step = Math.max(1, 3 * s);
  for (let i = 0; i < h; i += step) {
    const w = Math.max(1, 2 * s + i * 0.5);
    rect(x - w, y - h + i, w * 2 + 1, step, Math.floor(i / step) % 2 ? C.pine : C.pine2);
  }
  rect(x - 1.5 * s, y, 3 * s + 1, 4 * s, C.wood2);
  rect(x - 2 * s, y - h + 2 * s, 4 * s, 2 * s, C.snow);
}
function drawRamp(o, s, y) {
  const w = 44 * s, h = 18 * s, x = laneX(o.lane, o.z);
  for (let i = 0; i < h; i++) rect(x - w / 2 + i * 0.3, y - i, w - i * 0.6, 1, i % 3 ? C.wood : "#c86c14");
  rect(x - w / 2 + h * 0.3, y - h, w - h * 0.6, Math.max(1, 2 * s), C.snow);
}

// the rider from behind: sled, kid (lower when ducking), shadow on the snow
function drawRider(x, lift, kid, ducking, lean = 0) {
  const s = ASSETS.sled, foot = PY - lift;
  if (lift > 1) { ctx.globalAlpha = 0.25; rect(x - 14, PY - 2, 28, 3, C.navy); ctx.globalAlpha = 1; }
  const sh = ducking ? ASSETS.kidDuckH : ASSETS.kidSeatH, k = ASSETS.kids[kid], img = IMG["back" + kid];
  ctx.save();
  if (lean) { ctx.translate(x, foot); ctx.rotate(lean); ctx.translate(-x, -foot); }
  const kx = Math.round(x - k.w / 2), ky = Math.round(foot - s.h - sh + 3);
  if (img && img.ok) ctx.drawImage(img, 0, 0, k.w, sh, kx, ky, k.w, sh); else rect(kx, ky, k.w, sh, k.color);
  spriteAt("sled", s, x, foot);
  ctx.restore();
}

// =====================================================================
//  PLAYING
// =====================================================================
const LANES = [-1, 0, 1];
const pickLane = () => LANES[Math.floor(Math.random() * 3)];
function spawnThing() {
  const k = Math.min(1, g.t / 100);
  if (Math.random() < TUNE.rampChance) {
    const lane = pickLane();
    g.things.push({ type: "ramp", lane, z: FAR });
    for (let i = 0; i < 3; i++) addPresent(lane, FAR + 120 + i * 50, 60 + Math.sin(i * 1.4) * 10);
    return;
  }
  const lane = pickLane();
  g.things.push({ type: Math.random() < 0.55 ? "snowman" : "rock", lane, z: FAR, obstacle: true });
  // later on: a second one in another lane, so you have to pick the gap
  if (Math.random() < TUNE.doubleChance * k) {
    const other = LANES.filter(l => l !== lane)[Math.floor(Math.random() * 2)];
    g.things.push({ type: Math.random() < 0.5 ? "snowman" : "rock", lane: other, z: FAR, obstacle: true });
  }
}
function addPresent(lane, z, h = 0) {
  const gold = Math.random() < TUNE.goldenChance;
  g.things.push({ type: gold ? "golden" : "present", lane, z, h, points: gold ? TUNE.golden : TUNE.present });
}
// a kid beside the track who throws one snowball down your lane
function spawnThrower() {
  let who; do { who = Math.floor(Math.random() * ASSETS.kids.length); } while (who === kidIndex && ASSETS.kids.length > 1);
  const side = Math.random() < 0.5 ? -1 : 1;
  g.things.push({ type: "thrower", who, side, z: FAR, high: Math.random() < 0.55 });
}

function updatePlay(dt) {
  ageTouches(dt);
  g.t += dt;
  if (g.crash) {
    g.crash.t += dt; g.crash.vy -= TUNE.gravity * 0.7 * dt; g.crash.y += g.crash.vy * dt;
    if (g.crash.t > 1.5) gameOver();
    return;
  }
  g.speed = Math.min(TUNE.maxSpeed, TUNE.startSpeed + TUNE.speedUpPerSec * g.t);
  const move = g.speed * dt;
  g.dist += move; travel += move;

  // steer between the three lanes
  if (input.steer) { const nl = Math.max(-1, Math.min(1, g.lane + input.steer)); if (nl !== g.lane) { g.lane = nl; SFX.steer(); } input.steer = 0; }
  const tx = W / 2 + g.lane * LANE;
  g.x += (tx - g.x) * Math.min(1, TUNE.laneSwitch * dt);

  // duck and jump
  const was = g.ducking; g.ducking = input.duckHeld;
  if (g.ducking && !was) SFX.duck();
  if (input.jump && g.onGround && !g.ducking) { launch(TUNE.jumpPower, false); SFX.jump(); }
  input.jump = false;
  if (!g.onGround) {
    g.air += dt;
    g.vy -= TUNE.gravity * (g.ducking ? TUNE.duckFall : 1) * dt;
    g.y += g.vy * dt;
    if (g.y <= 0) land();
  }

  // spawn
  const gap = Math.max(TUNE.gapMin, TUNE.gapStart - g.t / 80);
  if ((g.nextObs -= dt) <= 0) { spawnThing(); g.nextObs = gap * (0.8 + Math.random() * 0.5); }
  if ((g.nextPresent -= dt) <= 0) { addPresent(pickLane(), FAR, Math.random() < 0.3 ? 40 : 0); g.nextPresent = TUNE.presentGap * (0.7 + Math.random() * 0.8); }
  if ((g.nextThrower -= dt) <= 0) { spawnThrower(); g.nextThrower = Math.max(2, TUNE.throwerGap - g.t / 30) * (0.8 + Math.random() * 0.5); }
  if ((g.nextTree -= dt) <= 0) { g.scenery.push({ side: Math.random() < 0.5 ? -1 : 1, off: 108 + Math.random() * 40, z: FAR }); g.nextTree = 0.12 + Math.random() * 0.2; }
  for (const t of g.scenery) t.z -= move;
  g.scenery = g.scenery.filter(t => t.z > -60);

  // which lane the sled is in right now (it can be between lanes while sliding)
  const myLane = (g.x - W / 2) / LANE;
  const inLane = lane => Math.abs(myLane - lane) < 0.55;

  for (const o of g.things) {
    const z0 = o.z;
    o.z -= move + (o.type === "ball" ? TUNE.snowballSpeed * dt : 0);
    if (o.type === "thrower" && !o.thrown && o.z < 260) {   // throw!
      o.thrown = true; SFX.throw();
      g.things.push({ type: "ball", lane: g.lane, z: o.z, z0: o.z, side: o.side, high: o.high });
    }
    if (o.gone || o.type === "thrower" || !(z0 > 0 && o.z <= 0)) continue;   // only check things passing you right now
    if (!inLane(o.lane)) continue;
    if (o.type === "ramp") { if (g.onGround) { launch(TUNE.rampPower, true); SFX.ramp(); } continue; }
    if (o.type === "ball") {
      if (o.high ? !g.ducking : g.y < TUNE.clearLowBall) return crash(true);
      continue;
    }
    if (o.obstacle) {
      if (g.y < (o.type === "snowman" ? TUNE.clearSnowman : TUNE.clearRock)) return crash(false);
      continue;
    }
    if (Math.abs(g.y - (o.h || 0)) < 28) {   // a present
      o.gone = true; g.bonus += o.points;
      o.type === "golden" ? SFX.gold() : SFX.coin();
      g.pops.push({ x: g.x, y: PY - 50 - g.y, s: "+" + o.points, c: o.type === "golden" ? C.gold : C.white, t: 0 });
    }
  }
  g.things = g.things.filter(o => o.z > -80 && !o.gone);
  for (const p of g.pops) { p.t += dt; p.y -= 20 * dt; }
  g.pops = g.pops.filter(p => p.t < 0.9);
}
function launch(v, ramp) { g.vy = v; g.onGround = false; g.air = 0; g.fromRamp = ramp; }
function land() {
  g.y = 0; g.vy = 0; g.onGround = true; SFX.land();
  if (g.fromRamp && g.air >= TUNE.bigAirTime) {
    const pts = Math.round(TUNE.bigAirPoints + (g.air - TUNE.bigAirTime) * TUNE.bigAirPerSec);
    g.bonus += pts; SFX.bigair();
    g.pops.push({ x: g.x, y: PY - 70, s: "BIG AIR +" + pts, c: C.gold, t: 0 });
  }
  g.air = 0; g.fromRamp = false;
}
function crash(snowball) { SFX.crash(); g.crash = { t: 0, y: g.y + 20, vy: 200, snowball, x: g.x }; }

// draw everything on the hill, farthest first
function drawWorld() {
  drawSky(); drawHill();
  const all = g.scenery.map(t => ({ type: "tree", ...t })).concat(g.things).sort((a, b) => b.z - a.z);
  for (const o of all) {
    if (o.z > FAR || o.z < -40) continue;
    const s = sizeAt(o.z), y = yAt(o.z);
    if (o.type === "tree") { pine(W / 2 + o.side * o.off * s, y, s); continue; }
    if (o.type === "thrower") {
      const x = W / 2 + o.side * (TRACK + 16) * s;
      kidWhole(o.who, x, y, s);
      if (!o.thrown) {
        rect(x - o.side * 10 * s, y - 24 * s, Math.max(2, 4 * s), Math.max(2, 4 * s), C.white);
        if (o.z < 520 && Math.sin(time * 14) > 0) otext(o.high ? "DUCK!" : "JUMP!", x, y - 38 * s - 10, C.red, 1, "c", C.white);
      }
      continue;
    }
    if (o.type === "ball") {
      const k = Math.min(1, 1 - o.z / o.z0 + 0.25);   // flies in from the side toward its lane
      const side = W / 2 + o.side * (TRACK + 16) * s, lane = laneX(o.lane, o.z);
      const x = side + (lane - side) * k, lift = (o.high ? 24 : 4) * s;
      ctx.globalAlpha = 0.25; rect(x - 3 * s, y - 1, 6 * s, 2, C.navy); ctx.globalAlpha = 1;
      spriteAt("snowball", ASSETS.snowball, x, y - lift, Math.max(0.5, s * 1.4));
      continue;
    }
    if (o.type === "ramp") { drawRamp(o, s, y); continue; }
    const a = ASSETS[o.type], x = laneX(o.lane, o.z);
    if (!o.obstacle) {   // presents bob, golden ones sparkle
      const bob = Math.sin(time * 6 + o.z / 30) * 2 * s, yy = y - (o.h || 0) * s + bob;
      if (o.h) { ctx.globalAlpha = 0.2; rect(x - 6 * s, y - 1, 12 * s, 2, C.navy); ctx.globalAlpha = 1; }
      spriteAt(o.type, a, x, yy, s);
      if (o.type === "golden" && Math.sin(time * 10) > 0) rect(x + 10 * s, yy - 14 * s, 2, 2, C.white);
    } else spriteAt(o.type, a, x, y, s);
  }
}

function drawPlay() {
  drawWorld();
  if (g.crash) {
    const c = g.crash;
    spriteAt("sled", ASSETS.sled, c.x + c.t * 20, PY);
    ctx.save(); ctx.translate(c.x, PY - c.y); ctx.rotate(c.t * 8);
    const img = IMG["back" + kidIndex];
    if (img && img.ok) ctx.drawImage(img, 0, 0, 24, ASSETS.kidSeatH, -12, -11, 24, ASSETS.kidSeatH);
    ctx.restore();
    otext(c.snowball ? "SPLAT!" : "WIPEOUT!", W / 2, 130, C.red, 2, "c", C.white);
  } else {
    const lean = (W / 2 + g.lane * LANE - g.x) * -0.006 + (g.onGround ? 0 : -g.vy / 3000);
    drawRider(g.x, g.y, kidIndex, g.ducking, lean);
  }
  for (const p of g.pops) otext(p.s, p.x, p.y, p.c, 1, "c");
  drawSnow();
  rect(0, 0, W, 13, "rgba(0,0,88,.55)");
  text("SCORE " + score(), 4, 3, C.white);
  text(Math.floor(g.speed / 6) + " MPH", W - 36, 3, C.sky2, 1, "r");
  if (g.t < 5 && !paused) {
    if (TOUCH) {
      otext("< > BUTTONS: STEER", W / 2, 104, C.white, 1, "c");
      otext("JUMP AND DUCK BUTTONS", W / 2, 116, C.white, 1, "c");
      text("(SWIPING WORKS TOO)", W / 2, 130, C.navy, 1, "c");
    } else {
      otext("LEFT/RIGHT: STEER", W / 2, 104, C.white, 1, "c");
      otext("SPACE: JUMP", W / 2, 116, C.white, 1, "c");
      otext("DOWN: DUCK", W / 2, 128, C.white, 1, "c");
    }
  }
}

// falling snow over everything
const FLAKES = Array.from({ length: 70 }, () => ({ x: Math.random() * W, y: Math.random() * H, s: 12 + Math.random() * 25, d: Math.random() * 6 }));
let lastSnow = 0;
function drawSnow() {
  const dt = Math.min(0.05, time - lastSnow); lastSnow = time;
  for (const f of FLAKES) {
    f.y += (f.s + (g && state === "play" ? g.speed * 0.08 : 0)) * dt;
    if (f.y > H) { f.y = -2; f.x = Math.random() * W; }
    rect(f.x + Math.sin(time + f.d) * 3, f.y, f.d > 4 ? 2 : 1, f.d > 4 ? 2 : 1, C.white);
  }
}

// =====================================================================
//  TITLE and CHARACTER SELECT
// =====================================================================
// three rows of kids on the snow, smaller farther back
const CROWD_ROWS = [{ y: 236, s: 0.6 }, { y: 264, s: 0.8 }, { y: 306, s: 1 }];
function drawTitle(dt) {
  travel += 60 * dt;
  drawSky(); drawHill();
  otext("SLED", W / 2, 108, C.red, 4, "c", C.white);
  otext("RUSH", W / 2, 142, C.red, 4, "c", C.white);
  if (Math.sin(time * 4) > -0.3) otext("TAP TO START", W / 2, 184, C.white, 1, "c");
  drawCrowd(dt, CROWD_ROWS);
  drawSnow();
  const tap = takeTap(), key = takeKey();
  if (tap || key) { SFX.pick(); state = "select"; }
}

const COLS = 5, CELL_W = 37, CELL_H = 50, GRID_X = (W - COLS * CELL_W) / 2, GRID_Y = 44;
function cellAt(i) { return { x: GRID_X + (i % COLS) * CELL_W, y: GRID_Y + Math.floor(i / COLS) * CELL_H }; }
function drawSelect(dt) {
  travel += 60 * dt;
  drawSky(); drawHill();
  rect(0, 0, W, 38, "rgba(0,0,88,.4)");
  otext("PICK YOUR RIDER", W / 2, 10, C.gold, 1, "c");
  otext("TAP YOURSELF", W / 2, 24, C.white, 1, "c");
  ASSETS.kids.forEach((k, i) => {
    const c = cellAt(i);
    if (i === kidIndex) { rect(c.x, c.y, CELL_W - 2, CELL_H - 2, C.red); rect(c.x + 2, c.y + 2, CELL_W - 6, CELL_H - 6, C.sky2); }
    const bob = i === kidIndex ? Math.abs(Math.sin(time * 6)) * 5 : (Math.floor(time * 3 + i * 0.7) % 2);   // the picked kid hops
    kidWhole(i, c.x + (CELL_W - 2) / 2, c.y + CELL_H - 6 - bob);
  });
  if (!TOUCH) text("ARROWS + ENTER ALSO WORK", W / 2, 308, C.blue, 1, "c");
  drawSnow();
  const key = takeKey(), tap = takeTap();
  const n = ASSETS.kids.length;
  if (key === "ArrowRight") kidIndex = (kidIndex + 1) % n;
  if (key === "ArrowLeft") kidIndex = (kidIndex + n - 1) % n;
  if (key === "ArrowDown") kidIndex = Math.min(n - 1, kidIndex + COLS);
  if (key === "ArrowUp") kidIndex = Math.max(0, kidIndex - COLS);
  if (key && key.startsWith("Arrow")) SFX.pick();
  let go = key === "Enter" || key === "Space";
  if (tap) ASSETS.kids.forEach((k, i) => { const c = cellAt(i); if (tap.x >= c.x && tap.x < c.x + CELL_W && tap.y >= c.y && tap.y < c.y + CELL_H) { kidIndex = i; go = true; } });
  if (go) { localStorage.setItem(GAME_ID + "-kid", kidIndex); SFX.gold(); newGame(); state = "play"; }
}

// =====================================================================
//  GAME OVER and HIGH SCORES
// =====================================================================
const nameForm = document.getElementById("nameForm"), nameInput = document.getElementById("nameInput");
let over = null;

function gameOver() {
  SFX.over();
  const s = score();
  const best = Math.max(s, Number(localStorage.getItem(GAME_ID + "-best")) || 0);
  localStorage.setItem(GAME_ID + "-best", best);
  over = { score: s, phase: "name", board: null, offline: false, best, wait: 0.8 };
  state = "over";
  nameInput.value = localStorage.getItem(GAME_ID + "-name") || "";
  showNameForm(true);
}
function showNameForm(on) {
  nameForm.style.display = on ? "flex" : "none";
  placeNameForm();
  if (on && !("ontouchstart" in window)) setTimeout(() => nameInput.focus(), 50);
}
function placeNameForm() {
  const r = canvas.getBoundingClientRect();
  nameForm.style.left = r.left + "px"; nameForm.style.width = r.width + "px";
  nameForm.style.top = r.top + r.height * 0.38 + "px";
  const fs = Math.max(12, Math.min(22, r.width / 16));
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
function localBoard(add) {
  let b = [];
  try { b = JSON.parse(localStorage.getItem(GAME_ID + "-board")) || []; } catch (e) {}
  if (add) { b.push(add); b.sort((a, c) => c.score - a.score); b = b.slice(0, 10); localStorage.setItem(GAME_ID + "-board", JSON.stringify(b)); }
  return b;
}
// POST the score, then GET the top 10. Any failure shows the local board instead.
async function submitScore(name, s) {
  const mine = { name, score: s };
  over.mine = mine;
  const local = localBoard(mine);
  if (!SCORE_URL || SCORE_URL === "PASTE_URL_HERE") { over.board = local; over.offline = true; over.phase = "board"; return; }
  try {
    const timeout = ms => new Promise((_, no) => setTimeout(() => no(new Error("timeout")), ms));
    await Promise.race([fetch(SCORE_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ game: GAME_ID, name, score: s }) }), timeout(10000)]);
    const res = await Promise.race([fetch(SCORE_URL + "?game=" + encodeURIComponent(GAME_ID)), timeout(10000)]);
    const data = await res.json();
    const top = Array.isArray(data) ? data : data.top;
    if (!Array.isArray(top)) throw new Error("bad reply");
    over.board = top.slice(0, 10);
  } catch (e) { over.board = local; over.offline = true; }
  over.phase = "board";
}
function drawOver(dt) {
  drawSky(); drawHill();
  rect(8, 14, W - 16, H - 28, "rgba(0,0,60,.8)");
  otext("GAME", W / 2, 24, C.red, 2, "c", C.white);
  otext("OVER", W / 2, 44, C.red, 2, "c", C.white);
  otext("SCORE " + over.score, W / 2, 68, C.gold, 1, "c");
  text("YOUR BEST " + over.best, W / 2, 80, C.light, 1, "c");
  over.wait -= dt;
  if (over.phase === "name") {
    text("TYPE YOUR NAME FOR", W / 2, 98, C.white, 1, "c");
    text("THE HIGH SCORES", W / 2, 108, C.white, 1, "c");
    drawRider(W / 2, 0, kidIndex, false);
    text("OR TAP HERE TO SKIP", W / 2, 300, C.light, 1, "c");
    const tap = takeTap(); takeKey();
    if (tap && tap.y > 292 && over.wait < 0) { showNameForm(false); over.phase = "board"; over.board = localBoard(); over.offline = SCORE_URL === "PASTE_URL_HERE"; over.skipped = true; }
  } else if (over.phase === "saving") {
    if (Math.sin(time * 8) > 0) text("SAVING...", W / 2, 150, C.white, 1, "c");
    takeTap(); takeKey();
  } else {
    text(over.offline ? "TOP 10 (THIS DEVICE)" : "TOP 10", W / 2, 100, C.gold, 1, "c");
    (over.board || []).forEach((r, i) => {
      const y = 116 + i * 14, me = over.mine && r.name === over.mine.name && Number(r.score) === over.mine.score;
      const c = me ? C.gold : C.white;
      text(String(i + 1).padStart(2, " ") + ".", 16, y, c);
      text(String(r.name).slice(0, 10), 40, y, c);
      text(String(r.score), W - 16, y, c, 1, "r");
    });
    if (!over.board || !over.board.length) text("NO SCORES YET", W / 2, 150, C.white, 1, "c");
    if (over.offline && SCORE_URL !== "PASTE_URL_HERE" && !over.skipped) text("SCOREBOARD OFFLINE", W / 2, 268, C.red, 1, "c");
    if (Math.sin(time * 4) > -0.3) otext("TAP TO PLAY AGAIN", W / 2, 290, C.white, 1, "c");
    const tap = takeTap(), key = takeKey();
    if ((tap || key === "Enter" || key === "Space") && over.wait < -0.6) { SFX.pick(); state = "select"; }
  }
  drawSnow();
}

// =====================================================================
//  MAIN LOOP
// =====================================================================
let last = performance.now();
function frame(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now; time += dt;
  if (state === "title") drawTitle(dt);
  else if (state === "select") drawSelect(dt);
  else if (state === "play" && paused) { drawPlay(); drawPause(); }
  else if (state === "play") { updatePlay(dt); if (state === "play") drawPlay(); takeTap(); takeKey(); }
  else if (state === "over") drawOver(dt);
  syncUI();
  requestAnimationFrame(frame);
}
fit();
requestAnimationFrame(frame);
