// The screenshot scenes behind ?shot=start|play|end. Each one starts a fresh world from the seed
// and plays the real rules forward: the digger walks to the nearest sky shard, digs a shaft down,
// builds a couple of blocks on the surface (the isle sheds its rim as it goes), then mines the shard.
// The end scene keeps digging until the isle lets the digger fall into the void below it, so the same
// seed always gives the same frame.
import { AIR, SHARD, SHARD_TOTAL, STEP } from './config.js';
import { MODE_PLAY, MODE_TITLE } from './game.js';

/** A full set of controls for one fixed step; each call overrides what it needs. */
const NEUTRAL = {
  lookX: 0, lookY: 0,
  forward: 0, strafe: 0, jump: false, sprint: false,
  slot: -1, dig: false, place: false,
};

/** Hold the controls for `seconds` of play. */
function play(game, seconds, controls) {
  for (let t = 0; t < seconds; t += STEP) game.step(STEP, { ...NEUTRAL, ...controls });
}

/** Point the head at the centre of a cell, for the staged camera. */
function aimAt(game, x, y, z) {
  const eye = game.player.eye();
  const dx = x + 0.5 - eye.x;
  const dy = y + 0.5 - eye.y;
  const dz = z + 0.5 - eye.z;
  game.player.look.yaw = Math.atan2(-dx, -dz);
  game.player.look.pitch = Math.atan2(dy, Math.hypot(dx, dz));
}

/** Break one cell through the real dig rule, without needing the head to be aimed at it. */
function digCell(game, x, y, z) {
  if (!game.world.solid(x, y, z)) return false;
  game.run.target = { x, y, z, face: { x: 0, y: 1, z: 0 } };
  const dug = game.dig();
  game.run.target = null;
  return dug;
}

/** Place the carried block into an empty cell against any solid neighbour within reach. */
function placeAt(game, x, y, z) {
  if (game.world.get(x, y, z) !== AIR) return false;
  const neighbours = [
    { x: x + 1, y, z, face: { x: -1, y: 0, z: 0 } },
    { x: x - 1, y, z, face: { x: 1, y: 0, z: 0 } },
    { x, y: y + 1, z, face: { x: 0, y: -1, z: 0 } },
    { x, y: y - 1, z, face: { x: 0, y: 1, z: 0 } },
    { x, y, z: z + 1, face: { x: 0, y: 0, z: -1 } },
    { x, y, z: z - 1, face: { x: 0, y: 0, z: 1 } },
  ];
  for (const n of neighbours) {
    if (!game.world.solid(n.x, n.y, n.z) || !game.player.reaches(n.x, n.y, n.z)) continue;
    game.run.target = { x: n.x, y: n.y, z: n.z, face: n.face };
    const placed = game.place();
    game.run.target = null;
    if (placed) return true;
  }
  return false;
}

/** Walk toward a column, jumping the one-block steps in the way. */
function walkTo(game, x, z) {
  for (let guard = 0; guard < 300; guard += 1) {
    const b = game.player.body;
    const dx = x + 0.5 - b.x;
    const dz = z + 0.5 - b.z;
    if (Math.hypot(dx, dz) <= 1.4) return;
    game.player.look.yaw = Math.atan2(-dx, -dz);
    game.player.look.pitch = -0.1;
    play(game, 0.05, { forward: 1, sprint: true, jump: true });
  }
}

/** A small dirt-and-sand stair on the surface: the build half of the game in one frame. */
function buildStair(game) {
  const b = game.player.body;
  const x = Math.floor(b.x) + 2;
  const z = Math.floor(b.z);
  const top = game.world.topY(x, z);
  if (top < 0) return;
  game.run.slot = 0;
  placeAt(game, x, top + 1, z);
  game.run.slot = 1;
  placeAt(game, x, top + 2, z);
}

/** Dig the column under the body from the feet down to `toY`, then let the body fall. */
function digShaft(game, toY) {
  const b = game.player.body;
  const x = Math.floor(b.x);
  const z = Math.floor(b.z);
  const feet = Math.floor(b.y + 1e-4) - 1;
  for (let y = feet; y >= toY; y -= 1) digCell(game, x, y, z);
  play(game, 1.2, {});
}

/** Carve a walkable tunnel at the shard's level from the shaft across to the shard column. */
function digTunnel(game, shard) {
  let x = Math.floor(game.player.body.x);
  let z = Math.floor(game.player.body.z);
  const stepX = Math.sign(shard.x - x);
  const stepZ = Math.sign(shard.z - z);
  while (x !== shard.x) {
    x += stepX;
    digCell(game, x, shard.y + 1, z);
    digCell(game, x, shard.y + 2, z);
  }
  while (z !== shard.z) {
    z += stepZ;
    digCell(game, x, shard.y + 1, z);
    digCell(game, x, shard.y + 2, z);
  }
}

/** Keep breaking the floor until the isle ends and the body falls into the void. */
function dropToVoid(game) {
  for (let guard = 0; guard < 200 && game.run.mode === MODE_PLAY; guard += 1) {
    const b = game.player.body;
    const y = Math.floor(b.y + 1e-4) - 1;
    if (y >= 0) {
      // The body is wider than the cell under its centre: take every column it stands on.
      const x0 = Math.floor(b.x - 0.29);
      const x1 = Math.floor(b.x + 0.29);
      const z0 = Math.floor(b.z - 0.29);
      const z1 = Math.floor(b.z + 0.29);
      for (let x = x0; x <= x1; x += 1) {
        for (let z = z0; z <= z1; z += 1) if (game.world.solid(x, y, z)) digCell(game, x, y, z);
      }
    }
    play(game, 0.3, {});
  }
}

/**
 * Set `game` to the named scene (start, play or end; any other name is start), returning the best time
 * the screen shows.
 */
export function stageShot(name, game) {
  game.reset();
  if (name !== 'play' && name !== 'end') {
    game.run.mode = MODE_TITLE;
    return 0;
  }
  game.run.mode = MODE_PLAY;
  play(game, 0.5, {});

  const b = game.player.body;
  const shards = game.world.pendingShards().slice()
    .sort((p, q) => p.y - q.y || Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z));
  const shard = shards[0];

  if (shard) {
    walkTo(game, shard.x, shard.z);
    buildStair(game);
    digShaft(game, shard.y + 1);
    digTunnel(game, shard);
    if (game.world.get(shard.x, shard.y, shard.z) === SHARD) digCell(game, shard.x, shard.y, shard.z);
    play(game, 1.2, {});
    game.run.time += 71;
    game.run.message = `Sky shard ${game.run.shards} of ${SHARD_TOTAL}`;
    aimAt(game, shard.x, shard.y, shard.z);
  }

  if (name === 'end' && game.run.mode === MODE_PLAY) {
    dropToVoid(game);
    game.run.time += 40;
    game.player.look.pitch = -1.2;
  }
  return 0;
}
