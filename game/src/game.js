// The rules of a run: the isle, the skydiver, the twelve sky shards, the blocks carried, the clock, and
// how a run ends: every shard recovered (the isle holds), or a fall into the void below it. One step
// turns the head, walks the body, lets the isle shed its rim and answers the dig or place held.
import {
  AIR, BLOCKS, CORE, DIRT, HOTBAR, LEAVES, SAND, SHARD, SHARD_TOTAL, START_INVENTORY,
  STONE, VOID_Y, WOOD,
} from './config.js';
import { createWorld } from './world.js';
import { createPlayer } from './player.js';
import { pickCell } from './raycast.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

/** How long a toast stays up, in seconds of play. */
const TOAST_TIME = 3.2;

export function createGame(random) {
  const world = createWorld(random);
  const player = createPlayer(world);
  const events = [];
  const run = {
    mode: MODE_TITLE, time: 0, shards: 0, mined: 0, placed: 0, shed: 0, crumbled: 0,
    slot: 0, inventory: { ...START_INVENTORY }, message: '', messageAt: -10,
    target: null, digReady: 0, placeReady: 0, nearest: Infinity, nearestPos: null,
    best: 0, cause: '', callouts: [], integrity: 100, erodeClock: 0,
  };

  /** The highest grassy column near the middle: the isle's vantage point. */
  function spawnSpot() {
    const c = world.size >> 1;
    let best = { x: c, z: c, y: -1 };
    for (let r = 0; r <= 14; r += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        for (let dz = -r; dz <= r; dz += 1) {
          const x = c + dx;
          const z = c + dz;
          const y = world.topY(x, z);
          if (y > best.y && world.get(x, y, z) === 1) best = { x, z, y };
        }
      }
    }
    if (best.y >= 0) return best;
    const x = c;
    const z = c;
    return { x, z, y: Math.max(0, world.topY(x, z)) };
  }

  function reset() {
    world.generate();
    const spot = spawnSpot();
    player.spawn(spot.x + 0.5, spot.y + 1.04, spot.z + 0.5);
    const c = world.size / 2;
    player.look.yaw = Math.atan2(-(c - player.body.x), -(c - player.body.z)) + Math.PI;
    player.look.pitch = -0.14;
    Object.assign(run, {
      time: 0, shards: 0, mined: 0, placed: 0, shed: 0, crumbled: 0, slot: 0,
      inventory: { ...START_INVENTORY }, message: '', messageAt: -10, target: null,
      digReady: 0, placeReady: 0, nearest: Infinity, nearestPos: null, cause: '',
      callouts: [], integrity: 100, erodeClock: 0,
    });
    events.length = 0;
  }

  /** A short label that floats above a place on the isle for a moment. */
  function callout(text, x, y, z, kind = 'event') {
    run.callouts.push({ text, x, y, z, at: run.time, kind });
    if (run.callouts.length > 8) run.callouts.shift();
  }

  function toast(text) {
    run.message = text;
    run.messageAt = run.time;
  }

  /** Dust for a block that just left the isle. */
  function burst(x, y, z, id) {
    events.push({ x: x + 0.5, y: y + 0.5, z: z + 0.5, id });
  }

  /** Credit a shard that the isle itself let go of. */
  function collectShard(x, y, z) {
    run.shards += 1;
    toast(run.shards < SHARD_TOTAL ? `A shard tumbled free — ${run.shards} of ${SHARD_TOTAL}` : 'The last shard is yours');
    callout('+1 SHARD BANKED', x + 0.5, y + 1.6, z + 0.5, 'shard');
    callout(`SHARD ${run.shards}/${SHARD_TOTAL}`, x + 0.5, y + 2.8, z + 0.5, 'shard');
  }

  /** Blocks lost because their chain to the core broke. */
  function collapse(crumbled) {
    if (!crumbled || crumbled.length === 0) return 0;
    for (let i = 0; i < crumbled.length; i += 1) {
      const b = crumbled[i];
      if (i % 2 === 0) burst(b.x, b.y, b.z, b.id);
      if (b.id === SHARD) collectShard(b.x, b.y, b.z);
    }
    run.crumbled += crumbled.length;
    return crumbled.length;
  }

  /** Break the aimed block. */
  function dig() {
    const target = run.target;
    if (!target) return false;
    const result = world.mine(target.x, target.y, target.z);
    if (!result) return false;
    burst(target.x, target.y, target.z, result.id);
    run.mined += 1;
    if (result.id === SHARD) {
      run.shards += 1;
      if (run.shards < SHARD_TOTAL) toast(`Sky shard ${run.shards} of ${SHARD_TOTAL}`);
      callout('+1 SHARD BANKED', target.x + 0.5, target.y + 1.6, target.z + 0.5, 'shard');
      callout(`SHARD ${run.shards}/${SHARD_TOTAL}`, target.x + 0.5, target.y + 2.8, target.z + 0.5, 'shard');
    } else if (result.id in run.inventory) {
      run.inventory[result.id] += 1;
    }
    const lost = collapse(result.crumbled);
    if (lost > 0) toast(`The isle gives way — ${lost} blocks fall`);
    return true;
  }

  /** Place the carried block against the aimed face. */
  function place() {
    const target = run.target;
    if (!target) return false;
    const id = HOTBAR[run.slot];
    if ((run.inventory[id] ?? 0) <= 0) {
      toast(`No ${BLOCKS[id].name.toLowerCase()} left`);
      return false;
    }
    const x = target.x + target.face.x;
    const y = target.y + target.face.y;
    const z = target.z + target.face.z;
    if (player.overlaps(x, y, z)) return false;
    if (!world.place(x, y, z, id)) return false;
    run.inventory[id] -= 1;
    run.placed += 1;
    return true;
  }

  function nearestShard() {
    const eye = player.eye();
    let best = Infinity;
    let at = null;
    for (const p of world.pendingShards()) {
      const d = Math.hypot(p.x + 0.5 - eye.x, p.y + 0.5 - eye.y, p.z + 0.5 - eye.z);
      if (d < best) {
        best = d;
        at = p;
      }
    }
    run.nearest = best;
    run.nearestPos = at;
  }

  function endRun(mode, cause) {
    run.mode = mode;
    run.cause = cause;
    if (mode === MODE_WON) {
      const seconds = Math.round(run.time * 10) / 10;
      if (run.best === 0 || seconds < run.best) run.best = seconds;
    }
  }

  /** One fixed step of play. */
  function step(dt, controls) {
    if (run.mode !== MODE_PLAY) return;
    run.time += dt;
    player.lookBy(controls.lookX ?? 0, controls.lookY ?? 0);
    player.update(dt, controls);

    const target = pickCell(world, player.eye(), player.direction(), 6.5);
    run.target = target && player.reaches(target.x, target.y, target.z) ? target : null;

    run.digReady -= dt;
    run.placeReady -= dt;
    if (controls.slot >= 0) run.slot = controls.slot;
    if (controls.dig && run.digReady <= 0) {
      if (dig()) run.digReady = 0.22;
    }
    if (controls.place && run.placeReady <= 0) {
      if (place()) run.placeReady = 0.2;
    }

    const erosion = world.erode(dt);
    if (erosion) {
      for (const b of erosion.removed) burst(b.x, b.y, b.z, b.id);
      run.shed += erosion.removed.length;
      const first = erosion.removed[0];
      if (first) callout('RIM SHED!', first.x + 0.5, first.y + 1.4, first.z + 0.5, 'rim');
      collapse(erosion.crumbled);
    }

    nearestShard();

    if (player.body.y < VOID_Y) endRun(MODE_LOST, 'You fell into the void');
    else if (run.shards >= SHARD_TOTAL) endRun(MODE_WON, 'THE ISLE IS WHOLE AGAIN');

    run.erodeClock = world.erodeClock;
    if (run.tick === undefined) run.tick = 0;
    run.tick += 1;
    if (run.tick % 12 === 0) run.integrity = world.integrity();
  }

  reset();
  return { world, player, run, events, reset, step, dig, place, endRun, toast };
}
