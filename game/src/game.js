// Ember Ridge GP — game: state machine, rendering, HUD, input, screenshots.
// Top-down time-trial racer: 3 laps of the Ember Ridge Circuit.
// Keyboard: arrows / WASD to drive, Enter to start, R to restart.
// Mouse: click the on-screen buttons. ?shot=start|play|end&seed=N for renders.

import { mulberry32, seedFromQuery } from './rng.js';
import { buildTrack, nearestIndex, gateIndices, progressDelta, TRACK_HALF, WORLD_W, WORLD_H } from './track.js';
import { makeCar, stepCar, kmh, CAR_LENGTH, CAR_WIDTH } from './car.js';

export const TOTAL_LAPS = 3;
const VIEW_W = 1240;
const VIEW_H = 760;

const $ = (id) => document.getElementById(id);

function fmtTime(t) {
  if (t === null || t === undefined) return '--:--.-';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function createGame(canvas, hud) {
  const ctx = canvas.getContext('2d');
  const seed = seedFromQuery(window.location.search);
  const rng = mulberry32(seed);
  const track = buildTrack(480);
  const gates = gateIndices(track);

  // Decorative trees: seeded, kept off the asphalt.
  const trees = [];
  for (let i = 0; i < 170; i++) {
    const x = rng() * WORLD_W;
    const y = rng() * WORLD_H;
    if (nearestIndex(track, x, y).dist > TRACK_HALF + 26) {
      trees.push({ x, y, r: 9 + rng() * 13, shade: rng() });
    }
  }
  // Patches of lighter grass for texture.
  const patches = [];
  for (let i = 0; i < 44; i++) {
    patches.push({ x: rng() * WORLD_W, y: rng() * WORLD_H, r: 40 + rng() * 90, a: 0.05 + rng() * 0.06 });
  }

  const startIdx = track.length - 24;
  const start = track[startIdx];

  const state = {
    mode: 'menu', // menu | racing | paused | finished
    car: makeCar(start.x, start.y, start.angle),
    lap: 1,
    raceTime: 0,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    totalProgress: 0,
    prevIndex: startIdx,
    keys: {},
    message: '',
    messageUntil: 0,
    goFlashUntil: 0,
    camX: 0,
    camY: 0,
    camSnap: true,
  };

  function reset() {
    state.car = makeCar(start.x, start.y, start.angle);
    state.lap = 1;
    state.raceTime = 0;
    state.lapStart = 0;
    state.lapTimes = [];
    state.bestLap = null;
    state.totalProgress = 0;
    state.prevIndex = startIdx;
    state.message = '';
    state.camSnap = true;
  }

  function startRace() {
    reset();
    state.mode = 'racing';
    state.goFlashUntil = performance.now() + 900;
    ensureAudio();
    hud.menu.style.display = 'none';
    hud.end.style.display = 'none';
    hud.banner.textContent = 'GO!';
    hud.banner.style.display = 'block';
    setTimeout(() => { hud.banner.style.display = 'none'; }, 900);
  }

  function finishRace() {
    state.mode = 'finished';
    stopHum();
    const total = state.raceTime;
    hud.endTitle.textContent = 'FINISH — 3 laps done!';
    hud.endStats.innerHTML =
      `Total time <b>${fmtTime(total)}</b><br>` +
      `Best lap <b>${fmtTime(state.bestLap)}</b><br>` +
      `Laps: ${state.lapTimes.map((t) => fmtTime(t)).join(' · ')}`;
    hud.end.style.display = 'block';
  }

  function lapComplete() {
    const lapTime = state.raceTime - state.lapStart;
    state.lapTimes.push(lapTime);
    if (state.bestLap === null || lapTime < state.bestLap) state.bestLap = lapTime;
    state.lapStart = state.raceTime;
    if (state.lap >= TOTAL_LAPS) {
      finishRace();
    } else {
      state.lap += 1;
      state.message = `Lap ${state.lap} — ${fmtTime(lapTime)}`;
      state.messageUntil = performance.now() + 1600;
      lapBeep();
    }
  }

  function update(dt) {
    if (state.mode !== 'racing') return;
    state.raceTime += dt;
    const on = nearestIndex(track, state.car.x, state.car.y).dist <= TRACK_HALF;
    stepCar(state.car, {
      up: state.keys.ArrowUp || state.keys.KeyW,
      down: state.keys.ArrowDown || state.keys.KeyS,
      left: state.keys.ArrowLeft || state.keys.KeyA,
      right: state.keys.ArrowRight || state.keys.KeyD,
    }, dt, on);
    engineHum(state.car.speed);

    // Lap progress: accumulate forward movement along the spline.
    const idx = nearestIndex(track, state.car.x, state.car.y).index;
    const d = progressDelta(track, state.prevIndex, idx);
    if (Math.abs(d) <= 14) state.totalProgress += d;
    state.prevIndex = idx;
    if (state.totalProgress >= track.length) {
      state.totalProgress -= track.length;
      lapComplete();
    }
  }

  // ---- drawing -------------------------------------------------------------
  function drawTrack() {
    // Grass.
    ctx.fillStyle = '#3f9142';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    for (const p of patches) {
      ctx.fillStyle = `rgba(255,255,255,${p.a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Trees (behind the asphalt).
    for (const t of trees) {
      ctx.fillStyle = t.shade > 0.5 ? '#1f6b2a' : '#2a7d33';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(track[0].x, track[0].y);
      for (let i = 1; i < track.length; i++) ctx.lineTo(track[i].x, track[i].y);
      ctx.closePath();
    };
    // Edge, asphalt, centre dashes.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    path();
    ctx.strokeStyle = '#f2f2f2';
    ctx.lineWidth = TRACK_HALF * 2 + 10;
    ctx.stroke();
    path();
    ctx.strokeStyle = '#3a3d42';
    ctx.lineWidth = TRACK_HALF * 2;
    ctx.stroke();
    path();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([22, 26]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Start / finish: checkered strip across the track at gate 0.
    const g0 = track[gates[0]];
    ctx.save();
    ctx.translate(g0.x, g0.y);
    ctx.rotate(g0.angle + Math.PI / 2);
    const sq = 11.5;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 8; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
        ctx.fillRect(-TRACK_HALF + c * sq, -sq + r * sq, sq, sq);
      }
    }
    ctx.restore();
  }

  function drawCar() {
    const c = state.car;
    const L = CAR_LENGTH;
    const W = CAR_WIDTH;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(-L / 2 + 2, -W / 2 + 2, L, W + 1);
    // Body.
    ctx.fillStyle = '#d92b2b';
    ctx.beginPath();
    ctx.roundRect(-L / 2, -W / 2, L, W, 6);
    ctx.fill();
    ctx.strokeStyle = '#7d1010';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Cockpit + nose stripe.
    ctx.fillStyle = '#20242a';
    ctx.beginPath();
    ctx.roundRect(-5, -W / 2 + 2, 10, W - 4, 3);
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(L / 2 - 4, -2, 4, 4);
    // Headlights.
    ctx.fillStyle = '#fff8c0';
    ctx.fillRect(L / 2 - 2, -W / 2 + 1, 2, 3);
    ctx.fillRect(L / 2 - 2, W / 2 - 4, 2, 3);
    ctx.restore();
  }

  function drawMinimap() {
    const m = hud.map.getContext('2d');
    const mw = hud.map.width;
    const mh = hud.map.height;
    const sx = mw / WORLD_W;
    const sy = mh / WORLD_H;
    m.clearRect(0, 0, mw, mh);
    m.fillStyle = 'rgba(0,0,0,0.35)';
    m.fillRect(0, 0, mw, mh);
    m.beginPath();
    m.moveTo(track[0].x * sx, track[0].y * sy);
    for (let i = 1; i < track.length; i++) m.lineTo(track[i].x * sx, track[i].y * sy);
    m.closePath();
    m.strokeStyle = '#eee';
    m.lineWidth = 5;
    m.stroke();
    m.fillStyle = '#ffd23e';
    m.beginPath();
    m.arc(state.car.x * sx, state.car.y * sy, 4, 0, Math.PI * 2);
    m.fill();
  }

  function draw() {
    // Camera follows the car, clamped to the world.
    const tx = Math.max(0, Math.min(WORLD_W - VIEW_W, state.car.x - VIEW_W / 2));
    const ty = Math.max(0, Math.min(WORLD_H - VIEW_H, state.car.y - VIEW_H / 2));
    if (state.camSnap) {
      state.camX = tx;
      state.camY = ty;
      state.camSnap = false;
    } else {
      state.camX += (tx - state.camX) * 0.12;
      state.camY += (ty - state.camY) * 0.12;
    }
    ctx.save();
    ctx.translate(-state.camX, -state.camY);
    drawTrack();
    drawCar();
    ctx.restore();
    // Off-track warning tint (screen space).
    if (state.mode === 'racing') {
      const on = nearestIndex(track, state.car.x, state.car.y).dist <= TRACK_HALF;
      if (!on) {
        ctx.fillStyle = 'rgba(255,80,0,0.10)';
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      }
    }
    // HUD text.
    hud.lap.textContent = state.mode === 'finished' ? `FINISH` : `LAP ${Math.min(state.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`;
    hud.speed.textContent = `${kmh(state.car.speed)} km/h`;
    hud.time.textContent = fmtTime(state.raceTime);
    hud.best.textContent = `Best ${fmtTime(state.bestLap)}`;
    hud.msg.textContent = performance.now() < state.messageUntil ? state.message : '';
    if (state.mode === 'paused') {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = '#fff';
      ctx.font = '900 54px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED — press P to resume', VIEW_W / 2, VIEW_H / 2);
    }
    drawMinimap();
  }

  // ---- sound (tiny WebAudio engine hum + lap beep, all guarded) ----------
  let audioCtx = null;
  let humOsc = null;
  let humGain = null;
  function ensureAudio() {
    try {
      if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        humOsc = audioCtx.createOscillator();
        humGain = audioCtx.createGain();
        humOsc.type = 'sawtooth';
        humOsc.frequency.value = 55;
        humGain.gain.value = 0;
        humOsc.connect(humGain);
        humGain.connect(audioCtx.destination);
        humOsc.start();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
    } catch (err) { /* sound is optional; the game plays fine silent */ }
  }
  function engineHum(speed) {
    try {
      ensureAudio();
      if (!audioCtx || !humOsc) return;
      humOsc.frequency.value = 55 + Math.abs(speed) * 0.35;
      humGain.gain.value = Math.abs(speed) > 5 ? 0.03 : 0;
    } catch (err) { /* ignore */ }
  }
  function stopHum() {
    try { if (humGain) humGain.gain.value = 0; } catch (err) { /* ignore */ }
  }
  function lapBeep() {
    try {
      ensureAudio();
      if (!audioCtx) return;
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = 'sine';
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.08, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.25);
      o.connect(g);
      g.connect(audioCtx.destination);
      o.start();
      o.stop(audioCtx.currentTime + 0.3);
    } catch (err) { /* ignore */ }
  }

  // ---- input ---------------------------------------------------------------
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    state.keys[e.code] = true;
    if (e.code === 'Enter') {
      if (state.mode === 'menu' || state.mode === 'finished') startRace();
    }
    if (e.code === 'KeyR') startRace();
    if (e.code === 'KeyP') {
      if (state.mode === 'racing') { state.mode = 'paused'; stopHum(); }
      else if (state.mode === 'paused') { state.mode = 'racing'; }
    }
  });
  window.addEventListener('keyup', (e) => { state.keys[e.code] = false; });
  hud.startBtn.addEventListener('click', startRace);
  hud.againBtn.addEventListener('click', startRace);

  // ---- shot presets (deterministic renders for screenshots) ----------------
  function applyShot() {
    const q = new URLSearchParams(window.location.search);
    const shot = q.get('shot');
    if (!shot) return;
    if (shot === 'play') {
      startRace();
      // Park the car mid-race: 35% around the loop, lap 2, at speed.
      const idx = Math.floor(track.length * 0.35);
      const p = track[idx];
      state.car.x = p.x;
      state.car.y = p.y;
      state.car.angle = p.angle;
      state.car.speed = 330;
      state.lap = 2;
      state.raceTime = 84.3;
      state.lapStart = 42.1;
      state.bestLap = 42.1;
      state.totalProgress = idx;
      state.prevIndex = idx;
      state.camSnap = true;
    } else if (shot === 'end') {
      startRace();
      state.raceTime = 161.7;
      state.lapTimes = [54.2, 51.2, 56.3];
      state.bestLap = 51.2;
      state.lap = TOTAL_LAPS;
      finishRace();
    }
    // 'start' leaves the menu up.
  }

  // ---- main loop -----------------------------------------------------------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  applyShot();
  requestAnimationFrame(frame);
  return { state, startRace, reset };
}
