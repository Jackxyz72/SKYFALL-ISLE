// The screenshot scenes behind ?shot=start|play|end. Each one starts a fresh world from the seed
// and plays the real rules forward: the digger walks to the nearest sky shard, digs a shaft down,
// builds a couple of blocks on the surface (the isle sheds its rim as it goes), then mines the shard.
// The end scene keeps digging until the isle lets the digger fall into the void below it, so the same
// seed always gives the same frame.
//
// The play frame is then restaged as a vantage on the rim looking across the isle, and the end frame
// as one hanging just under the rim looking along the underside, so both read as the isle rather
// than as a hole or a black screen.
import { AIR, GRASS, SAND, SHARD, SHARD_TOTAL, STEP } from './config.js';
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
 * Every column where the isle ends: a grass or sand top with open sky beside it, the direction the
 * drop faces, and the bottom of the column (the underside of the rim).
 */
function rimSpots(game) {
  const world = game.world;
  const spots = [];
  for (let x = 1; x < world.size - 1; x += 1) {
    for (let z = 1; z < world.size - 1; z += 1) {
      const y = world.topY(x, z);
      if (y < 0) continue;
      const id = world.get(x, y, z);
      if (id !== GRASS && id !== SAND) continue;
      let outX = 0;
      let outZ = 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (world.topY(x + dx, z + dz) < 0) {
          outX += dx;
          outZ += dz;
        }
      }
      if (outX === 0 && outZ === 0) continue;
      const len = Math.hypot(outX, outZ);
      let bottom = y;
      while (bottom > 0 && world.solid(x, bottom - 1, z)) bottom -= 1;
      spots.push({ x, y, z, bottom, outX: outX / len, outZ: outZ / len });
    }
  }
  return spots;
}

/** Point the head along (ux, uz) with a pitch, the way a mouse would. */
function face(game, ux, uz, pitch) {
  game.player.look.yaw = Math.atan2(-ux, -uz);
  game.player.look.pitch = pitch;
}

/** Turn a flat direction by `angle` radians (positive turns it to the left in world space). */
function turn(ux, uz, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [ux * cos - uz * sin, ux * sin + uz * cos];
}

/** The play frame: stand on the rim and look across the isle, the drop running off the frame side. */
function stageRimView(game, spot) {
  game.player.spawn(spot.x + 0.5, spot.y + 1.04, spot.z + 0.5);
  const half = game.world.size / 2;
  const dx = half - (spot.x + 0.5);
  const dz = half - (spot.z + 0.5);
  const len = Math.hypot(dx, dz) || 1;
  // Face inland, then swing the view along the rim: terrain and trees fill one side, void the other.
  const [ux, uz] = turn(dx / len, dz / len, 1.05);
  face(game, ux, uz, -0.12);
  game.player.body.walked = 0;

  const eye = game.player.eye();
  let nearest = Infinity;
  for (const p of game.world.pendingShards()) {
    nearest = Math.min(nearest, Math.hypot(p.x + 0.5 - eye.x, p.y + 0.5 - eye.y, p.z + 0.5 - eye.z));
  }
  game.run.nearest = nearest;
}

/**
 * The end frame: hang in the void a few blocks off the rim, just under its lip, looking along the
 * underside as it steps away into the keel.
 */
function stageUnderside(game, spot) {
  const eyeY = spot.bottom - 1.3;
  game.player.spawn(
    spot.x + 0.5 + spot.outX * 4,
    eyeY - 1.6,
    spot.z + 0.5 + spot.outZ * 4,
  );
  const half = game.world.size / 2;
  const dx = half - (spot.x + 0.5);
  const dz = half - (spot.z + 0.5);
  const len = Math.hypot(dx, dz) || 1;
  const [ux, uz] = turn(dx / len, dz / len, 1.2);
  face(game, ux, uz, -0.05);
  game.player.body.walked = 0;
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
  }

  if (name === 'end' && game.run.mode === MODE_PLAY) {
    dropToVoid(game);
    game.run.time += 40;
  }

  // The highest stretch of rim, and the highest stretch away from it, so the two frames differ.
  const rim = rimSpots(game).sort((p, q) => q.y - p.y || q.bottom - p.bottom);
  const playSpot = rim[0];
  const endSpot = rim.find((s) => Math.hypot(s.x - playSpot.x, s.z - playSpot.z) > 14) ?? playSpot;

  if (name === 'play') stageRimView(game, playSpot);
  else if (game.run.mode !== MODE_PLAY) stageUnderside(game, endSpot);
  return 0;
}
