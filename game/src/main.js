// Boot and the one loop: input is read every frame, the game advances in fixed 1/60 s steps and the
// view paints what is there. Title, play, paused, won and lost screens.
//
// ?seed=N fixes the world. ?shot=start|play|end (with &seed=N) stages that scene instead of running
// the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, BLOCKS, HOTBAR, SHARD_TOTAL, STEP } from './config.js';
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
  shards: document.getElementById('shards'),
  nearest: document.getElementById('nearest'),
  sound: document.getElementById('sound'),
  toast: document.getElementById('toast'),
  hotbar: document.getElementById('hotbar'),
  pause: document.getElementById('pause'),
  won: document.getElementById('won'),
  wonTime: document.getElementById('won-time'),
  wonBest: document.getElementById('won-best'),
  lost: document.getElementById('lost'),
  lostCause: document.getElementById('lost-cause'),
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

function formatTime(seconds) {
  const total = Math.max(0, seconds);
  const minutes = Math.floor(total / 60);
  return `${minutes}:${(total - minutes * 60).toFixed(1).padStart(4, '0')}`;
}

/** Paint the DOM overlay from the run: title, HUD, hotbar, toast, pause, win and loss. */
function updateOverlay() {
  const { run } = game;
  const playing = run.mode === MODE_PLAY;
  const paused = run.mode === MODE_PAUSED;
  ui.title.classList.toggle('hidden', run.mode !== MODE_TITLE);
  ui.pause.classList.toggle('hidden', !paused);
  ui.won.classList.toggle('hidden', run.mode !== MODE_WON);
  ui.lost.classList.toggle('hidden', run.mode !== MODE_LOST);
  ui.hud.classList.toggle('hidden', !(playing || paused));

  ui.shards.textContent = `Shards ${run.shards} / ${SHARD_TOTAL}`;
  ui.nearest.textContent = `Nearest shard: ${Number.isFinite(run.nearest) ? `${Math.round(run.nearest)} m` : '—'}`;
  ui.sound.textContent = `Sound ${audio.muted ? 'off' : 'on'} (M)`;

  for (let i = 0; i < slots.length; i += 1) {
    const count = run.inventory[HOTBAR[i]] ?? 0;
    slots[i].count.textContent = String(count);
    slots[i].root.classList.toggle('selected', i === run.slot);
    slots[i].root.classList.toggle('empty', count <= 0);
  }

  const showToast = run.message.length > 0 && run.time - run.messageAt < TOAST_SECONDS;
  ui.toast.textContent = showToast ? run.message : '';
  ui.toast.classList.toggle('hidden', !showToast);

  if (run.mode === MODE_WON) {
    ui.wonTime.textContent = `Time ${formatTime(run.time)}`;
    ui.wonBest.textContent = best > 0 ? `Best ${formatTime(best)}` : 'Best —';
  }
  if (run.mode === MODE_LOST) ui.lostCause.textContent = run.cause || 'You fell into the void';
}

function runShot(name) {
  stageShot(name, game);
  let painted = 0;
  function paint() {
    while (game.events.length > 0) {
      const b = game.events.shift();
      view.burst(b.x, b.y, b.z, b.id);
    }
    updateOverlay();
    view.draw(game, STEP);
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
    if (!input.locked) {
      input.requestLock();
      return;
    }
    if (game.run.mode === MODE_WON || game.run.mode === MODE_LOST) startRun();
  });

  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyM' && !event.repeat) audio.toggleMute();
  });

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += elapsed;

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
    updateOverlay();
    view.draw(game, elapsed);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.run.mode === MODE_PLAY) game.run.mode = MODE_PAUSED;
  });
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
