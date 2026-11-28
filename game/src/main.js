// Boot and the one loop: input is read every frame, the game advances in fixed 1/60 s steps and the
// view paints what is there. Title, play, paused, won and lost screens, a full systems HUD with live
// counters, a shard compass, the isle's integrity and Wren's comms, plus floating event callouts.
//
// ?seed=N fixes the world. ?shot=start|play|end (with &seed=N) stages that scene instead of running
// the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, BLOCKS, ERODE_EVERY, HOTBAR, SHARD_TOTAL, STEP } from './config.js';
import { createRandom } from './random.js';
import { createGame, MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { createInput } from './input.js';
import { createView } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const game = createGame(createRandom(seed));
const view = createView(canvas);
const audio = createAudio();
// A small handle for debugging from the console; the game itself never reads it.
window.__skyfall = { game, view };

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

let best = readBest();

const ui = {
  title: document.getElementById('title'),
  hud: document.getElementById('hud'),
  shardNum: document.getElementById('shard-num'),
  placed: document.getElementById('placed'),
  time: document.getElementById('time'),
  compassArrow: document.getElementById('compass-arrow'),
  compassDist: document.getElementById('compass-dist'),
  integrityPct: document.getElementById('integrity-pct'),
  integrityFill: document.getElementById('integrity-fill'),
  rim: document.getElementById('rim'),
  rimFill: document.getElementById('rim-fill'),
  rimTime: document.getElementById('rim-time'),
  commsLine: document.getElementById('comms-line'),
  callouts: document.getElementById('callouts'),
  sound: document.getElementById('sound'),
  musicState: document.getElementById('music-state'),
  soundState: document.getElementById('sound-state'),
  hotbar: document.getElementById('hotbar'),
  pause: document.getElementById('pause'),
  won: document.getElementById('won'),
  wonShards: document.getElementById('won-shards'),
  wonTime: document.getElementById('won-time'),
  wonPlaced: document.getElementById('won-placed'),
  wonBest: document.getElementById('won-best'),
  lost: document.getElementById('lost'),
  lostCause: document.getElementById('lost-cause'),
  lostShards: document.getElementById('lost-shards'),
  lostTime: document.getElementById('lost-time'),
  lostPlaced: document.getElementById('lost-placed'),
  lostBest: document.getElementById('lost-best'),
};

const slots = HOTBAR.map((id, index) => {
  const root = document.createElement('div');
  root.className = 'slot';
  const key = document.createElement('span');
  key.className = 'key';
  key.textContent = String(index + 1);
  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = BLOCKS[id].name;
  const count = document.createElement('span');
  count.className = 'count';
  count.textContent = '0';
  root.append(key, name, count);
  ui.hotbar.append(root);
  return { root, count };
});

const TOAST_SECONDS = 3.2;
const CALLOUT_SECONDS = 3.1;

/** Wren's radio lines: the isle keeper keeps talking while the rim comes apart. */
const WREN_LINES = [
  "Rim's going on the west side — move, keeper!",
  'The shards sing louder when you are close. Follow the light.',
  'Cut the wrong block and the isle remembers. Build outward, not down.',
  'Twelve shards. The sky keeps count even when you do not.',
  'Clouds below you now. Lovely view. Do not get a closer one.',
  'I can see your beacon from the far isle. Keep it burning.',
  'Integrity is slipping. So is my patience — move, keeper.',
  'The keel is the spine of this place. Mind what you take from it.',
];

function wrenLine(run) {
  const remaining = ERODE_EVERY - run.erodeClock;
  if (run.mode === MODE_PLAY && remaining < 0.7) return "Rim's going on the west side — move, keeper!";
  if (run.shards > 0 && run.shards % 4 === 0 && run.time - run.messageAt < 2) return 'That is another one banked. The rim felt that.';
  const index = Math.floor(run.time / 6.5) % WREN_LINES.length;
  return WREN_LINES[index];
}

function formatTime(seconds) {
  const total = Math.max(0, seconds);
  const minutes = Math.floor(total / 60);
  return `${minutes}:${(total - minutes * 60).toFixed(1).padStart(4, '0')}`;
}

const calloutEls = new Map();

/** Float each live callout above the world point it belongs to. */
function updateCallouts(run) {
  const list = run.callouts ?? [];
  const active = new Set(list);
  for (const [callout, el] of calloutEls) {
    if (!active.has(callout) || run.time - callout.at > CALLOUT_SECONDS) {
      el.remove();
      calloutEls.delete(callout);
    }
  }
  for (const callout of list) {
    const age = run.time - callout.at;
    if (age < 0 || age > CALLOUT_SECONDS) continue;
    let el = calloutEls.get(callout);
    if (!el) {
      el = document.createElement('div');
      el.className = `callout ${callout.kind ?? 'event'}`;
      el.textContent = callout.text;
      ui.callouts.append(el);
      calloutEls.set(callout, el);
    }
    const point = view.project(callout.x, callout.y, callout.z);
    if (!point) {
      el.style.display = 'none';
      continue;
    }
    el.style.display = '';
    const rise = Math.min(age, 1) * 24;
    const fade = age > CALLOUT_SECONDS - 0.7 ? (CALLOUT_SECONDS - age) / 0.7 : 1;
    el.style.transform = `translate(-50%, -50%) translate(${point.x.toFixed(1)}px, ${(point.y - rise).toFixed(1)}px)`;
    el.style.opacity = Math.max(0, fade).toFixed(2);
  }
}

/** Paint the DOM overlay from the run: title, HUD, hotbar, toast, pause, win and loss. */
function updateOverlay() {
  const { run, player } = game;
  const playing = run.mode === MODE_PLAY;
  const paused = run.mode === MODE_PAUSED;
  const ended = run.mode === MODE_WON || run.mode === MODE_LOST;
  ui.title.classList.toggle('hidden', run.mode !== MODE_TITLE);
  ui.pause.classList.toggle('hidden', !paused);
  ui.won.classList.toggle('hidden', run.mode !== MODE_WON);
  ui.lost.classList.toggle('hidden', run.mode !== MODE_LOST);
  ui.hud.classList.toggle('hidden', !(playing || paused));

  // Mission counters.
  ui.shardNum.textContent = String(run.shards);
  ui.placed.textContent = String(run.placed);
  ui.time.textContent = formatTime(run.time);

  // The shard compass: an arrow turned toward the nearest shard, and its distance.
  let bearing = 0;
  if (run.nearestPos) {
    const dx = run.nearestPos.x + 0.5 - player.body.x;
    const dz = run.nearestPos.z + 0.5 - player.body.z;
    const wanted = Math.atan2(-dx, -dz);
    let relative = wanted - player.look.yaw;
    while (relative > Math.PI) relative -= Math.PI * 2;
    while (relative < -Math.PI) relative += Math.PI * 2;
    bearing = -relative;
  }
  ui.compassArrow.style.transform = `rotate(${(bearing * 180 / Math.PI).toFixed(1)}deg)`;
  ui.compassDist.textContent = Number.isFinite(run.nearest) ? `${Math.round(run.nearest)} m` : 'ALL FOUND';
  ui.compassDist.style.color = Number.isFinite(run.nearest) && run.nearest < 9 ? '#ffd479' : '#c8f6ff';

  // Isle integrity.
  const integrity = Math.max(0, Math.min(100, playing || paused ? currentIntegrity() : run.integrity));
  ui.integrityPct.textContent = `${integrity.toFixed(1)}%`;
  ui.integrityFill.style.width = `${integrity.toFixed(1)}%`;
  ui.integrityFill.classList.toggle('low', integrity < 60);

  // The rim meter: how long until the next shed.
  const progress = Math.max(0, Math.min(1, game.world.erodeClock / ERODE_EVERY));
  ui.rimFill.style.right = `${(100 - progress * 100).toFixed(1)}%`;
  ui.rimTime.textContent = `${Math.max(0, ERODE_EVERY - game.world.erodeClock).toFixed(1)}s`;
  ui.rim.classList.toggle('soon', progress > 0.72);

  // Wren, and the sound toggle.
  const line = wrenLine(run);
  if (ui.commsLine.textContent !== line) ui.commsLine.textContent = line;
  ui.musicState.textContent = audio.musicOn ? 'on' : 'off';
  ui.soundState.textContent = audio.muted ? 'off' : 'on';
  ui.sound.classList.toggle('off', audio.muted);

  for (let i = 0; i < slots.length; i += 1) {
    const count = run.inventory[HOTBAR[i]] ?? 0;
    slots[i].count.textContent = String(count);
    slots[i].root.classList.toggle('selected', i === run.slot);
    slots[i].root.classList.toggle('empty', count <= 0);
  }

  updateCallouts(run);

  if (run.mode === MODE_WON) {
    ui.wonShards.textContent = `${run.shards} / ${SHARD_TOTAL}`;
    ui.wonTime.textContent = formatTime(run.time);
    ui.wonPlaced.textContent = String(run.placed);
    ui.wonBest.textContent = best > 0 ? formatTime(best) : '—';
  }
  if (run.mode === MODE_LOST) {
    ui.lostCause.textContent = run.cause || 'You fell into the void';
    ui.lostShards.textContent = `${run.shards} / ${SHARD_TOTAL}`;
    ui.lostTime.textContent = formatTime(run.time);
    ui.lostPlaced.textContent = String(run.placed);
    ui.lostBest.textContent = best > 0 ? formatTime(best) : '—';
  }
  if (ended && run.best > 0) best = Math.max(best, Math.floor(run.best));
}

/** The isle's live integrity, refreshed on a slow clock so the panel does not scan every frame. */
let integrityAt = -1;
function currentIntegrity() {
  const { run } = game;
  if (run.tick !== integrityAt) {
    integrityAt = run.tick ?? 0;
    run.integrity = game.world.integrity();
  }
  return run.integrity;
}

function runShot(name) {
  stageShot(name, game);
  let painted = 0;
  function paint() {
    while (game.events.length > 0) {
      const b = game.events.shift();
      view.burst(b.x, b.y, b.z, b.id);
    }
    view.draw(game, STEP);
    updateOverlay();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let accumulator = 0;
  let last = performance.now();
  let wasLocked = input.locked;

  function finish() {
    const { run } = game;
    if (run.mode === MODE_WON && (best === 0 || run.time < best)) {
      best = Math.floor(run.time);
      try {
        window.localStorage.setItem(BEST_KEY, String(best));
      } catch {
        // Storage can be off: the best time then lasts this visit only.
      }
    }
  }

  function startRun() {
    game.reset();
    game.run.mode = MODE_PLAY;
  }

  canvas.addEventListener('click', () => {
    audio.unlock();
    audio.startMusic();
    if (!input.locked) {
      input.requestLock();
      return;
    }
    if (game.run.mode === MODE_WON || game.run.mode === MODE_LOST) startRun();
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (event.code === 'KeyM') audio.toggleMute();
    else if (event.code === 'KeyB') audio.toggleMusic();
  });

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += elapsed;

    // The title screen is not idle: the isle keeps shedding its rim behind the name.
    if (game.run.mode === MODE_TITLE && game.world.sheds < 26) {
      const erosion = game.world.erode(elapsed);
      if (erosion) for (const b of erosion.removed) view.burst(b.x + 0.5, b.y + 0.5, b.z + 0.5, b.id);
    }

    // The pointer lock is the run's start and pause button: taking it starts a fresh run from the
    // title or ends a pause, and losing it pauses a run in progress.
    if (input.locked !== wasLocked) {
      if (input.locked) {
        if (game.run.mode === MODE_TITLE || game.run.mode === MODE_WON || game.run.mode === MODE_LOST) startRun();
        else if (game.run.mode === MODE_PAUSED) game.run.mode = MODE_PLAY;
      } else if (game.run.mode === MODE_PLAY) {
        game.run.mode = MODE_PAUSED;
      }
      wasLocked = input.locked;
    }

    const look = input.takeLook();
    let looked = false;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      const move = input.move();
      const run = game.run;
      const before = {
        mode: run.mode,
        mined: run.mined,
        placed: run.placed,
        shards: run.shards,
        crumbled: run.crumbled,
        shed: run.shed,
      };
      game.step(STEP, {
        lookX: looked ? 0 : look.x,
        lookY: looked ? 0 : look.y,
        forward: move.forward,
        strafe: move.strafe,
        jump: move.jump,
        sprint: move.sprint,
        slot: input.takeSlot(),
        dig: move.dig,
        place: move.place,
      });
      looked = true;
      if (run.mined > before.mined) audio.dig();
      if (run.placed > before.placed) audio.place();
      if (run.shards > before.shards) audio.shard();
      if (run.crumbled > before.crumbled || run.shed > before.shed) audio.rumble();
      if (before.mode === MODE_PLAY && run.mode !== MODE_PLAY && run.mode !== MODE_PAUSED) {
        if (run.mode === MODE_WON) audio.win();
        else if (run.mode === MODE_LOST) audio.lose();
        finish();
      }
    }

    while (game.events.length > 0) {
      const b = game.events.shift();
      view.burst(b.x, b.y, b.z, b.id);
    }
    view.draw(game, elapsed);
    updateOverlay();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.run.mode === MODE_PLAY) game.run.mode = MODE_PAUSED;
  });
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
